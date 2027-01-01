/**
 * The errands baked to a file (`baked-errands.json`, written by dev/zion-life-bake.ts), so that life is ready at once
 * instead of after the twenty seconds that making them takes (the walking graph, every route, the footing of every loop).
 * The file is used only while it was made from the same homes, walks and skins (`errandsKey`); otherwise the errands are
 * made afresh. tests/zion-life-bake.test.ts makes them afresh and fails when the file says otherwise. Set
 * `globalThis.ZION_NO_LIFE_BAKE = true` before the first import to ignore the file (the bake script and that test do).
 *
 * How it is kept small: every point a walk passes is written once (with the room beside it and the skin under it) in one
 * table of float32s, in the order first met; a walk is then a few runs through that table, forwards or backwards (most of
 * a walk follows a leg of the graph that other walks follow too, and the way back is the way out read backwards).
 */
import type { P3 } from "../base";
import { HOMES } from "../homes";
import { SKINS, type Skin } from "../plan";
import { WALKS } from "../ways";
import type { Act } from "./acts";
import type { Citizen, Do, Errand, Step, Walk } from "./errands";
import type { Role } from "./arena";
import type { BeastsPlan } from "./beasts";
import { loopOf, type Loop } from "./flight";
import { lookFor, type Calling, type Load } from "./folk";
import bakedMeta from "./baked-life.json";
import { errandsBig } from "./early";

/** Raise when the making changes in a way the key can't see; the test against a fresh run says when. */
export const VERSION = 1;
/** A short key of what the errands are made from: the homes, the walks and the skins, rounded. */
export const errandsKey = () => {
  let h = 2166136261;
  const mix = (s: string) => {
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  };
  const r = (p: readonly number[]) => p.map((v) => v.toFixed(2)).join(",");
  mix(`v${VERSION}`);
  for (const x of HOMES) mix(`${x.id} ${x.build} ${x.skin ?? ""} ${x.place ?? ""} ${r(x.sill)}`);
  for (const w of WALKS) mix(`${w.id} ${w.pts.length} ${r(w.pts[0])} ${r(w.pts[w.pts.length - 1])} ${w.wide}`);
  for (const s of SKINS) mix(`${s.id} ${r([s.x, s.y, s.z, s.a, s.b])}`);
  return `${HOMES.length}/${WALKS.length}:${h.toString(16)}`;
};

// ── the file ─────────────────────────────────────────────────────────
type WalkRow = [0, number[], number, Load | null, Walk["hold"], number, number, number];
type DoRow = [1, Act, number, number, number, number, number, Load | null, number, number, number, string?, number?, number?, number?];
type InRow = [2, number, number, number, number];
type StepRow = WalkRow | DoRow | InRow;
interface ErrandRow {
  id: string;
  c: Calling;
  ch?: 1;
  name?: string;
  kind: string;
  reason: string;
  back: string;
  from: string;
  to: string;
  steps: StepRow[];
  period: number;
  offset: number;
  hours: [number, number];
  home?: string;
  walks?: string[];
  group?: Errand["group"];
  turn?: number;
  evening?: 1;
  post?: Errand["post"];
}
export interface BakedErrands {
  key: string;
  /** every point: x, y, z, room (NaN: the walk has no room list) */
  pts: string;
  /** the skin under each point: its index in SKINS plus one, 0 for none, 255 for a walk without a skin list */
  skins: string;
  errands: ErrandRow[];
  citizens: (Omit<Citizen, "errand"> & { errand: number })[];
  well: string[];
  made: Record<string, unknown>;
  posts: string[];
  ferries: string[];
  /** the creatures' plan (beasts.ts planBeasts(false)): loops as rounded points, the clingers' faces, the perches */
  beasts?: BakedBeasts;
}
export interface BakedBeasts {
  loops: Record<string, { id: string; pts: number[]; room: number }[]>;
  walls: BeastsPlan["walls"];
  perched: { at: P3; dragon: boolean }[];
}
/** The creatures' plan as the file holds it. */
export const encodeBeasts = (b: BeastsPlan): BakedBeasts => ({
  loops: Object.fromEntries(Object.entries(b.loops).map(([k, ls]) => [k, ls.map((l) => ({ id: l.id, pts: l.pts.flatMap((p) => p.map(R)), room: l.room }))])),
  walls: b.walls.map((w) => ({ ...w, a: R(w.a), lo: R(w.lo), hi: R(w.hi) })),
  perched: b.perched.map((p) => ({ at: p.at.map(R) as P3, dragon: p.dragon })),
});
const decodeBeasts = (b: BakedBeasts): BeastsPlan => {
  const ls = (k: string): Loop[] => (b.loops[k] ?? []).map((l) => loopOf(l.id, Array.from({ length: l.pts.length / 3 }, (_, i) => [l.pts[i * 3], l.pts[i * 3 + 1], l.pts[i * 3 + 2]] as P3), l.room));
  return { loops: { courier: ls("courier"), great: ls("great"), dray: ls("dray"), cliff: ls("cliff"), wyrm: ls("wyrm") }, walls: b.walls, perched: b.perched };
};
/** The creatures' plan from the bake, or null (then beasts.ts works it out). */
export const bakedBeasts = (): BeastsPlan | null => (BAKED_META?.beasts ? decodeBeasts(BAKED_META.beasts) : null);
const toB64 = (u: Uint8Array) => {
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};
const fromB64 = (s: string) => {
  const b = atob(s);
  const u = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  return u;
};

/** Numbers to a thousandth (a millimetre, a millisecond): the file is a third the size, and nobody sees the rest. */
const R = (v: number) => Math.round(v * 1000) / 1000;
/** Times to a ten-thousandth of a second: the loops' offsets and durations add up over hours. */
const T = (v: number) => Math.round(v * 10000) / 10000;
/** The errands and what was made with them, as the file holds them. */
export function encode(errands: Errand[], citizens: Citizen[], well: string[], made: Record<string, unknown>, posts: string[], ferries: string[]): BakedErrands {
  const skinIx = new Map<Skin, number>(SKINS.map((s, i) => [s, i]));
  const table = new Map<string, number>();
  const xyzr: number[] = [];
  const sk: number[] = [];
  const point = (p: P3, room: number, skin: Skin | null | undefined) => {
    const f = Math.fround;
    const key = `${f(p[0])},${f(p[1])},${f(p[2])},${f(room)},${skin === undefined ? 255 : skin ? skinIx.get(skin)! + 1 : 0}`;
    let i = table.get(key);
    if (i === undefined) {
      i = sk.length;
      table.set(key, i);
      xyzr.push(p[0], p[1], p[2], room);
      sk.push(skin === undefined ? 255 : skin ? skinIx.get(skin)! + 1 : 0);
    }
    return i;
  };
  /** Indices as runs: [start, signed length] pairs, a run going up or down the table by one each point. */
  const runs = (ix: number[]) => {
    const out: number[] = [];
    let k = 0;
    while (k < ix.length) {
      let n = 1;
      const dir = k + 1 < ix.length && ix[k + 1] === ix[k] - 1 ? -1 : 1;
      while (k + n < ix.length && ix[k + n] === ix[k] + dir * n) n++;
      out.push(ix[k], dir * n);
      k += n;
    }
    return out;
  };
  const step = (s: Step): StepRow => {
    if (s.kind === "walk") {
      const ix = s.pts.map((p, i) => point(p, s.room ? s.room[i] : NaN, s.skins ? s.skins[i] : undefined));
      return [0, runs(ix), s.speed, s.load, s.hold, R(s.side), T(s.dur), s.skin ? skinIx.get(s.skin)! : -1];
    }
    if (s.kind === "do") {
      const r: DoRow = [1, s.act, R(s.at[0]), R(s.at[1]), R(s.at[2]), R(s.face), T(s.dur), s.load, s.one ? 1 : 0, s.talks ? 1 : 0, s.skin ? skinIx.get(s.skin)! : -1];
      if (s.role || s.watch !== undefined || s.dine !== undefined) r.push(s.role ?? "", s.watch === undefined ? -1 : R(s.watch), s.dine === undefined ? -1 : R(s.dine), R(s.lift ?? 0));
      return r;
    }
    return [2, R(s.at[0]), R(s.at[1]), R(s.at[2]), T(s.dur)];
  };
  const index = new Map(errands.map((e, i) => [e, i]));
  const rows = errands.map((e): ErrandRow => {
    const o: ErrandRow = { id: e.id, c: e.who.calling, kind: e.kind, reason: e.reason, back: e.back, from: e.from, to: e.to, steps: e.steps.map(step), period: T(e.period), offset: T(e.offset), hours: [R(e.hours[0]), R(e.hours[1])] };
    if (e.who.child) o.ch = 1;
    if (e.name) o.name = e.name;
    if (e.home !== undefined) o.home = e.home;
    if (e.walks) o.walks = e.walks;
    if (e.group) o.group = e.group;
    if (e.turn !== undefined) o.turn = e.turn;
    if (e.evening) o.evening = 1;
    if (e.post) o.post = e.post;
    return o;
  });
  return {
    key: errandsKey(),
    pts: toB64(new Uint8Array(new Float32Array(xyzr).buffer)),
    skins: toB64(new Uint8Array(sk)),
    errands: rows,
    citizens: citizens.map(({ errand, ...c }) => ({ ...c, errand: index.get(errand)! })),
    well,
    made,
    posts,
    ferries,
  };
}

/** The errands back from the file; their looks are made again from each id, as when they were made. */
/** A property made when first read, then kept as a plain value. */
const lazy = <T>(o: object, key: string, make: () => T) =>
  Object.defineProperty(o, key, {
    configurable: true,
    enumerable: true,
    get() {
      const value = make();
      Object.defineProperty(o, key, { value, writable: true, enumerable: true, configurable: true });
      return value;
    },
    set(value: T) {
      Object.defineProperty(o, key, { value, writable: true, enumerable: true, configurable: true });
    },
  });
export function decode(b: BakedErrands): { errands: Errand[]; citizens: Citizen[] } {
  const f = new Float32Array(fromB64(b.pts).buffer);
  const sk = fromB64(b.skins);
  const P: P3[] = [];
  for (let i = 0; i < sk.length; i++) P.push([f[i * 4], f[i * 4 + 1], f[i * 4 + 2]]);
  const step = (r: StepRow): Step => {
    if (r[0] === 0) {
      const [, rs, speed, load, hold, side, dur, skin] = r;
      // The points of a walk are unrolled when first asked for (where() of somebody on it), not all 2.7 million at the
      // start (0.85 s on the page, lead 18:35): `pts`, `cum`, `skins` and `room` are filled on first reading.
      let ixs: number[] | null = null;
      const ix = () => {
        if (ixs) return ixs;
        ixs = [];
        for (let k = 0; k < rs.length; k += 2) {
          const n = Math.abs(rs[k + 1]);
          const d = Math.sign(rs[k + 1]);
          for (let j = 0; j < n; j++) ixs.push(rs[k] + d * j);
        }
        return ixs;
      };
      const w = { kind: "walk", speed, load, hold, side, dur } as Walk;
      lazy(w, "pts", () => ix().map((i) => P[i]));
      lazy(w, "cum", () => {
        const pts = w.pts;
        const cum = [0];
        for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
        return cum;
      });
      // the first point of a walk is the first of its first run
      if (rs.length && sk[rs[0]] !== 255) lazy(w, "skins", () => ix().map((i) => (sk[i] ? SKINS[sk[i] - 1] : null)));
      if (rs.length && !Number.isNaN(f[rs[0] * 4 + 3])) lazy(w, "room", () => ix().map((i) => f[i * 4 + 3]));
      if (skin >= 0) w.skin = SKINS[skin];
      return w;
    }
    if (r[0] === 1) {
      const [, act, x, y, z, face, dur, load, one, talks, skin, role, watch, dine, lift] = r;
      const d: Do = { kind: "do", act, at: [x, y, z], face, dur, load, one: !!one, talks: !!talks, ...(skin >= 0 ? { skin: SKINS[skin] } : {}) };
      if (role) d.role = role as Role;
      if (watch !== undefined && watch >= 0) d.watch = watch;
      if (dine !== undefined && dine >= 0) (d.dine = dine), (d.lift = lift ?? 0);
      return d;
    }
    return { kind: "in", at: [r[1], r[2], r[3]], dur: r[4] };
  };
  const errands = b.errands.map((o): Errand => {
    const e: Errand = {
      id: o.id, who: lookFor(o.id, o.c, !!o.ch), name: o.name ?? null, kind: o.kind as Errand["kind"], reason: o.reason, back: o.back, from: o.from, to: o.to,
      steps: o.steps.map(step), period: o.period, offset: o.offset, hours: o.hours,
    };
    if (o.home !== undefined) e.home = o.home;
    if (o.walks) e.walks = o.walks;
    if (o.group) e.group = o.group;
    if (o.turn !== undefined) e.turn = o.turn;
    if (o.evening) e.evening = true;
    if (o.post) e.post = o.post;
    return e;
  });
  const citizens = b.citizens.map((c) => ({ ...c, errand: errands[c.errand] }));
  return { errands, citizens };
}

const off = (globalThis as { ZION_NO_LIFE_BAKE?: boolean }).ZION_NO_LIFE_BAKE === true;
/** The bake's two files: the small one (made, the posts, the creatures' plan) read with the page; the big one (the
 * errands and their ways, 11 MB) fetched apart in the browser (`loadBigAsync`), read at once in Node (`loadBigSync`). */
export type BakedMeta = Pick<BakedErrands, "key" | "made" | "well" | "posts" | "ferries" | "beasts">;
export type BakedBig = Pick<BakedErrands, "key" | "pts" | "skins" | "errands" | "citizens">;
export const splitBake = (b: BakedErrands): { meta: BakedMeta; big: BakedBig } => ({
  meta: { key: b.key, made: b.made, well: b.well, posts: b.posts, ferries: b.ferries, beasts: b.beasts },
  big: { key: b.key, pts: b.pts, skins: b.skins, errands: b.errands, citizens: b.citizens },
});
const rawMeta = bakedMeta as unknown as Partial<BakedMeta>;
/** The small bake, if there is one and it was made from what the city is now; else null (make them afresh). */
export const BAKED_META: BakedMeta | null = (() => {
  if (off || !rawMeta.key) return null;
  const key = errandsKey();
  if (rawMeta.key !== key) {
    console.warn(`life: the baked errands were made from other homes or walks (${rawMeta.key}, now ${key}): making them afresh; run dev/zion-life-bake.ts`);
    return null;
  }
  return rawMeta as BakedMeta;
})();
/** For the creatures (beasts.ts), as before. */
export const BAKED_ERRANDS = BAKED_META;
/** In Node (tests, scripts) the big file is read from disk at once: no transform of an 11 MB module. */
export const inNode = typeof window === "undefined" && typeof process !== "undefined";
export function loadBigSync(): BakedBig | null {
  const fs = (process as unknown as { getBuiltinModule?: (m: string) => { readFileSync(u: URL, e: string): string } }).getBuiltinModule?.("node:fs");
  if (!fs) return null;
  try {
    return JSON.parse(fs.readFileSync(new URL("./baked-errands.json", import.meta.url), "utf8")) as BakedBig;
  } catch {
    return null;
  }
}
/** In the browser the big file is fetched beside the page (early.ts, started by the page's first module if it imports it). */
export function loadBigAsync(): Promise<BakedBig | null> {
  return errandsBig() as Promise<BakedBig | null>;
}
