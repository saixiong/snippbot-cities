/**
 * Supper bough, where the city eats together: a long table grown from the bough itself and bent with it, sixty seats
 * of mushroom and knee-root on both sides and one at each end, a bowl at every place and dishes down the middle;
 * across the street a kitchen under a roof of great leaves with three bowls of heat crystals from Northhold (no fire:
 * the design, "no lamps, torches or flames outdoors"); a dais for the music; living crooks
 * that hold lamps over the table, with garlands strung between them. Everything stands on the bough AS DRAWN: each
 * foot is set on the surface tree.ts draws (boughLine + limbBody), read by a ray straight down.
 *
 * The life lane takes `SUPPER.seats` (where one sits, and which way one faces), `SUPPER.work` (where cooks, heat
 * tenders, servers and players stand) and `SUPPER.keep` (what walkers keep out of).
 */
import { add, clamp, curve, dice, lerp, mix, mul, smooth, type V3 } from "../base";
import { AMBER, wakesAt } from "../dwell";
import { GREENS, Leaves } from "../leaves";
import { blend, Grow, type Lamps, rgb, tone } from "../mesh";
import { BOUGHS } from "../plan";
import { WAYS } from "../net";
import { roads } from "../roads";
import { boughLine, limbBody } from "../tree";
import GROUND from "./supper-ground.json";
// the doors and paths on the bough are made as these are read: the bough's surface is read with them in place
import "../spots";
import "../homes";

const BOUGH = BOUGHS.find((b) => b.id === "supper")!;
const K = BOUGHS.indexOf(BOUGH);
const LINE = boughLine(BOUGH);
const N = LINE.pts.length - 1;
/** Distance along the bough (flat), at each point of its line. */
const S: number[] = [0];
for (let i = 1; i <= N; i++) S.push(S[i - 1] + Math.hypot(LINE.pts[i][0] - LINE.pts[i - 1][0], LINE.pts[i][2] - LINE.pts[i - 1][2]));

/** Which way the line runs at each of its points (between its neighbours). */
const DIRS: V3[] = LINE.pts.map((_, i) => {
  const [a, b] = [LINE.pts[Math.max(0, i - 1)], LINE.pts[Math.min(N, i + 1)]];
  const L = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
  return [(b[0] - a[0]) / L, 0, (b[2] - a[2]) / L];
});
/** The middle of the bough's top `s` along it, which way it runs, its side (+ is to the left going out), half its width. */
export const along = (s: number) => {
  let i = 0;
  while (i < N - 1 && S[i + 1] < s) i++;
  const f = clamp((s - S[i]) / (S[i + 1] - S[i] || 1));
  const [a, b] = [LINE.pts[i], LINE.pts[i + 1]];
  const p = lerp(a, b, f);
  // the way it runs turns smoothly from one point of the line to the next, so that a row beside it never folds back
  const d = lerp(DIRS[i], DIRS[i + 1], f);
  const L = Math.hypot(d[0], d[2]) || 1;
  const dir: V3 = [d[0] / L, 0, d[2] / L];
  const side: V3 = [-dir[2], 0, dir[0]];
  return { p, dir, side, half: LINE.half((i + f) / N) };
};
/** A point `s` along the bough and `off` across it (on the line's height, not yet on the bark). */
const spot = (s: number, off: number): V3 => {
  const a = along(s);
  return add(a.p, mul(a.side, off));
};

// ── the bough's top as drawn ─────────────────────────────────────────
const CELL = 2;
const TRIS = new Map<string, number[]>();
let surfaceReady = false;
const POS: number[] = [];
const readySurface = () => {
  if (surfaceReady) return;
  surfaceReady = true;
  // the same call as tree.ts makes for this bough
  const g = new Grow();
  limbBody(g, LINE.pts, LINE.half, { seed: K + 20, sides: 22, tip: true });
  // and what roads.ts lays on it: the worn tread of its streets and the paths to its doors, which lie up to most of a
  // unit over the bark where the street is higher than the bough
  const close = WAYS.filter((w) => w.pts.some((p) => LINE.pts.some((q, i) => S[i] > 8 && S[i] < 80 && Math.hypot(p[0] - q[0], p[2] - q[2]) < 14 && Math.abs(p[1] - q[1]) < 4)));
  // each street by itself: the worn rounds where three meet are left out, since on this falling bough they lie flat
  // at their node's height and float up to two units over the tread downhill (told the lead, 28 Dec)
  const leaves = new Leaves();
  for (const w of close) roads(g, new Grow(62), leaves, [w]);
  for (const c of g.chunks.values()) {
    const [P, I] = [c.pos.a, c.idx.a];
    for (let t = 0; t < c.idx.n; t += 3) {
      // what one stands on: bark and the worn tread
      const kind = Math.floor(c.col.a[I[t] * 4 + 3] / 12);
      if (kind !== 0 && kind !== 8) continue;
      const base = POS.length;
      for (let j = 0; j < 3; j++) POS.push(P[I[t + j] * 3], P[I[t + j] * 3 + 1], P[I[t + j] * 3 + 2]);
      const xs = [POS[base], POS[base + 3], POS[base + 6]];
      const zs = [POS[base + 2], POS[base + 5], POS[base + 8]];
      for (let x = Math.floor(Math.min(...xs) / CELL); x <= Math.floor(Math.max(...xs) / CELL); x++)
        for (let z = Math.floor(Math.min(...zs) / CELL); z <= Math.floor(Math.max(...zs) / CELL); z++) {
          const k = `${x}/${z}`;
          const l = TRIS.get(k);
          if (l) l.push(base);
          else TRIS.set(k, [base]);
        }
    }
  }
};
/**
 * The answers barkAt gave while the city was grown, baked (supper-ground.json, dev/laby-supper-bake.ts): finding them
 * needs the bough and its streets grown once more, a second of the page's start. Any other question is worked out.
 * Keyed by the question to six places, so that the browser's last bit (its sin and cos) asks the same question.
 */
const RECORD = (globalThis as { __SUPPER_RECORD?: boolean }).__SUPPER_RECORD === true;
const askKey = (x: number, z: number, under: number) => `${x.toFixed(6)},${z.toFixed(6)},${Number.isFinite(under) ? under.toFixed(6) : "i"}`;
const BAKED = new Map<string, number | null>(RECORD ? [] : (GROUND as { asked: [string, number | null][] }).asked);
/** for the bake and the checks: what was asked and worked out, and how many questions the bake didn't have */
export const SUPPER_GROUND = { asked: new Map<string, number | null>(), seen: new Set<string>(), missed: 0, clashes: 0 };
export const barkAt = (x: number, z: number, under = Infinity): number | null => {
  const key = askKey(x, z, under);
  SUPPER_GROUND.seen.add(key);
  const baked = BAKED.get(key);
  if (baked !== undefined) return baked;
  SUPPER_GROUND.missed++;
  const y = barkNow(x, z, under);
  if (RECORD) {
    // questions alike to six places differ in their answers in the last bit at most (3e-14 seen); more is a clash
    const was = SUPPER_GROUND.asked.get(key);
    if (was === undefined) SUPPER_GROUND.asked.set(key, y);
    else if ((was === null) !== (y === null) || Math.abs((was ?? 0) - (y ?? 0)) > 1e-9) SUPPER_GROUND.clashes++;
  }
  return y;
};
/** The highest point of the drawn bough or the tread on it straight under (x, z) below `under`, or null. */
export const barkNow = (x: number, z: number, under = Infinity): number | null => {
  readySurface();
  let best: number | null = null;
  for (const b of TRIS.get(`${Math.floor(x / CELL)}/${Math.floor(z / CELL)}`) ?? []) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = POS.slice(b, b + 9);
    const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(d) < 1e-9) continue;
    const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d;
    const v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
    if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
    const y = u * ay + v * by + (1 - u - v) * cy;
    if (y < under && (best === null || y > best)) best = y;
  }
  return best;
};
/** How far over the bough's line its ground is looked for: the tread lies up to a unit over it, a street crossing
 * over the bough lies higher and is not its ground. */
const REACH = 1.4;
/** A point `s` along and `off` across, standing on the bark. */
const on = (s: number, off: number, lift = 0): V3 => {
  const p = spot(s, off);
  return [p[0], (barkAt(p[0], p[2], p[1] + REACH) ?? p[1]) + lift, p[2]];
};

// ── the plan ─────────────────────────────────────────────────────────
/** The table: from S0 to S1 along the bough, its middle OFF across it (on the side with no doors there). */
const S0 = 27.8;
const S1 = 46.0;
const OFF = -3.3;
// Sized for the people of this city, who stand from two thirds of a unit (skein) to a unit (reed) tall: the rooms
// lane's tables are 0.38 high. (The review asked for 0.75 and 0.45 "m"; for folk this size that is 0.42 and 0.25.)
const TOP = 0.42;
const WIDE = 0.5;
/** where seats stand from the table's middle, and how high one sits */
const SEAT_OFF = WIDE + 0.3;
const SIT = 0.25;
/** The kitchen across the street, and the dais for the music beyond it. */
const KITCHEN = { s0: 39.5, s1: 46.5, off: 3.3 };
const DAIS = { s: 54.5, off: 3.6, r: 1.3 };
const LAMPS = 5;

export interface Seat {
  id: string;
  /** where one sits: on the seat's top */
  p: V3;
  /** the turn one faces: towards the table */
  face: number;
  kind: "mushroom" | "root";
  /** where it stands on the bark */
  foot: V3;
  /** how far along the bough, and across it */
  s: number;
  off: number;
}
export interface Work {
  id: string;
  p: V3;
  face: number;
  what: "cook" | "heat" | "serve" | "play";
}
const turnTo = (from: V3, to: V3) => Math.atan2(to[0] - from[0], to[2] - from[2]);

const seats: Seat[] = (() => {
  const out: Seat[] = [];
  const many = 29;
  for (const side of [1, -1]) {
    // spaced evenly along their own row, which is longer on the outside of a bend than on the inside
    const row: { s: number; d: number }[] = [];
    let d = 0;
    for (let k = 0; k <= 400; k++) {
      const s = mix(S0 + 0.55, S1 - 0.55, k / 400);
      if (k) d += Math.hypot(...([0, 2].map((j) => spot(s, OFF + side * SEAT_OFF)[j] - spot(row[k - 1].s, OFF + side * SEAT_OFF)[j]) as [number, number]));
      row.push({ s, d });
    }
    for (let i = 0; i < many; i++) {
      const want = (d * i) / (many - 1);
      const k = Math.max(1, row.findIndex((r) => r.d >= want - 1e-9));
      const s = k < 0 || k >= row.length ? S1 - 0.55 : mix(row[k - 1].s, row[k].s, clamp((want - row[k - 1].d) / (row[k].d - row[k - 1].d || 1)));
      const foot = on(s, OFF + side * SEAT_OFF);
      const kind = dice(i * 3.1 + side) < 0.62 ? "mushroom" : "root";
      const p: V3 = [foot[0], foot[1] + SIT, foot[2]];
      out.push({ id: `supper-seat-${out.length}`, p, foot, kind, face: turnTo(p, on(s, OFF)), s, off: OFF + side * SEAT_OFF });
    }
  }
  // and two at the head of the table, at its far end (at its near end the street from the trunk comes in)
  for (const [s, k] of [[S1 + 0.75, 1]] as const)
    for (const side of [1, -1]) {
      const off = OFF + side * 0.25;
      const foot = on(s, off);
      const p: V3 = [foot[0], foot[1] + SIT, foot[2]];
      out.push({ id: `supper-seat-${out.length}`, p, foot, kind: k ? "root" : "mushroom", face: turnTo(p, on(k ? S1 : S0, off)), s, off });
    }
  return out;
})();

const work: Work[] = (() => {
  const out: Work[] = [];
  // cooks behind the counter, facing the street; one at each bowl of heat crystals behind them
  for (let i = 0; i < 3; i++) {
    const s = mix(KITCHEN.s0 + 1.2, KITCHEN.s1 - 1.2, i / 2);
    const p = on(s, KITCHEN.off + 0.75);
    out.push({ id: `supper-cook-${i}`, p, face: turnTo(p, on(s, 0)), what: "cook" });
    const f = on(s, KITCHEN.off + 1.45);
    out.push({ id: `supper-heat-${i}`, p: f, face: turnTo(f, on(s, KITCHEN.off + 2.0)), what: "heat" });
  }
  // servers go between the counter and the table: they stand at its inner side between the seats
  for (let i = 0; i < 4; i++) {
    const s = mix(S0 + 3, S1 - 3, i / 3);
    const p = on(s, OFF + WIDE + 1.0);
    out.push({ id: `supper-serve-${i}`, p, face: turnTo(p, on(s, OFF)), what: "serve" });
  }
  // three players on the dais
  for (let i = 0; i < 3; i++) {
    const a = (i - 1) * 0.9;
    const c = on(DAIS.s, DAIS.off);
    const d = along(DAIS.s);
    const out1 = add(mul(d.side, -Math.cos(a)), mul(d.dir, Math.sin(a)));
    const p: V3 = [c[0] - out1[0] * DAIS.r * 0.55, c[1] + 0.2, c[2] - out1[2] * DAIS.r * 0.55];
    out.push({ id: `supper-play-${i}`, p, face: turnTo(p, on(S1 - 4, OFF)), what: "play" });
  }
  return out;
})();

/** What walkers keep out of: the table with its seats, the kitchen, the dais (lines with a radius). */
const keep: { a: V3; b: V3; r: number }[] = [
  { a: on(S0 - 1.2, OFF), b: on(S1 + 1.2, OFF), r: SEAT_OFF + 0.25 },
  { a: on(KITCHEN.s0, KITCHEN.off + 1), b: on(KITCHEN.s1, KITCHEN.off + 1), r: 1.5 },
  { a: on(DAIS.s, DAIS.off), b: on(DAIS.s, DAIS.off), r: DAIS.r + 0.2 },
];

export const SUPPER = { bough: BOUGH.id, seats, work, keep, table: { s0: S0, s1: S1, off: OFF, top: TOP, wide: WIDE } };

// ── drawing ──────────────────────────────────────────────────────────
const BARK = rgb("#7a5a3e");
const POLISH = rgb("#b48a5c");
const DISH = ["#d9b98a", "#c8734a", "#8fb06a", "#e0c25a", "#b8616a", "#7aa0b8"].map(rgb);
const FOOD = ["#e0a040", "#a3c64a", "#d8603a", "#f0d890", "#8a5a3a", "#c84a6a"].map(rgb);
/** A planted fault for the checks: everything lifted off the bark. Never set outside a test. */
export const FAULT = { lift: 0, low: 0, ember: false, short: false };

/** The highest ground under a counter's width `s` along, and so how high its top lies: smooth along its length. */
const topLine = (s0: number, s1: number, off: number, wide: number, top: number) => {
  const step = 0.25;
  const n = Math.ceil((s1 - s0) / step);
  const raw = Array.from({ length: n + 1 }, (_, i) => {
    const s = s0 + i * step;
    let most = -Infinity;
    for (const x of [-1, -0.5, 0, 0.5, 1]) {
      const p = spot(s, off + x * wide);
      most = Math.max(most, barkAt(p[0], p[2], p[1] + REACH) ?? p[1]);
    }
    return most;
  });
  // the highest within a step either way, then evened out, so that the top never dips into the ground nor jumps
  const held = raw.map((_, i) => Math.max(...raw.slice(Math.max(0, i - 3), i + 4)));
  const even = held.map((_, i) => {
    const w = held.slice(Math.max(0, i - 4), i + 5);
    return Math.max(held[i] - 0.06, w.reduce((a, b) => a + b, 0) / w.length);
  });
  return (s: number) => {
    const f = clamp((s - s0) / step, 0, n);
    const i = Math.min(n - 1, Math.floor(f));
    return mix(even[i], even[i + 1], f - i) + top;
  };
};
/** Where the long table's top is, `s` along the bough (the checks ask). */
export const tableTop = topLine(S0, S1, OFF, WIDE, TOP);
/** A grown counter along the bough: a ridge of its bark with a polished top. */
const ridge = (g: Grow, s0: number, s1: number, off: number, wide: number, seed: number, T: (s: number) => number) => {
  const L = s1 - s0;
  // a waist grown up out of the bough, flaring under the top to hold it
  const prof: [number, number][] = [[-0.55, -0.25], [-0.38, 0.1], [-0.34, 0.5], [-0.62, 0.8], [-0.96, 0.93], [-1, 0.97]];
  const end = (u: number) => Math.sqrt(clamp(Math.min(u * L, (1 - u) * L) / 1.1));
  const at = (u: number, x: number, y: number): V3 => {
    const s = mix(s0, s1, u);
    const e = end(u);
    const a = along(s);
    const c = spot(s, off);
    const q = add(c, mul(a.side, x * wide * e));
    // its foot follows the ground under it; its top lies level across and runs smooth along it
    const ground = (barkAt(q[0], q[2], c[1] + REACH) ?? c[1]) + FAULT.lift;
    // and at both ends it grows back down into the bough, a rounded root, never a cut face
    const high = mix(ground + 0.15, T(s) + FAULT.lift - FAULT.low, Math.sqrt(e));
    return [q[0], y < 0.2 ? ground + y : mix(ground, high, y), q[2]];
  };
  const n = Math.max(8, Math.round(L / 0.5));
  // the top as drawn, every half unit along and at both edges and the middle (the checks read it)
  // (away from the ends, where it grows back down into the bough)
  const tops = T === tableTop ? TABLE : COUNTER;
  for (let k = 0; k <= n * 2; k++) {
    const u = k / (n * 2);
    if (Math.min(u * L, (1 - u) * L) < 1.1) continue;
    for (const x of [-0.9, 0, 0.9]) tops.push(at(u, x, 1));
  }
  for (let k = 0; k <= n; k++) for (const x of [-0.55, 0.55]) {
    const q = at(k / n, x, 0.1);
    foot([q[0], q[1] - 0.1, q[2]]);
  }
  for (const side of [1, -1])
    g.sheet(n, prof.length - 1, (u, v) => {
      const [x, y] = prof[Math.round(v * (prof.length - 1))];
      return at(u, side * -x, y);
    }, { kind: "bark", both: true, col: (u, v, p) => tone(BARK, 0.7 + 0.25 * v + 0.08 * Math.sin(p[1] * 9 + u * 40 + seed)) });
  // the top, worn smooth by elbows and dishes
  g.sheet(n, 4, (u, v) => {
    const x = mix(-1, 1, v);
    return at(u, x, 0.97 + 0.03 * Math.sqrt(Math.max(0, 1 - x * x)));
  }, { kind: "worn", both: true, col: (u, v) => tone(POLISH, 0.86 + 0.12 * Math.sin(u * 60 + seed) * Math.sin(v * 3.1)) });
  // roots where it grew from the bough: every step or two a buttress flows from its waist down into the bark
  for (let s = s0 + 0.8; s < s1 - 0.6; s += 1.3 + dice(s + seed) * 0.9)
    for (const side of [1, -1]) {
      const u = (s - s0) / L;
      const hi = at(u, side * 0.36, 0.45);
      const lo = foot(on(s + (dice(s * 3 + side) - 0.5) * 0.7, off + side * (wide * 0.38 + 0.55 + dice(s + side) * 0.3), FAULT.lift - 0.05));
      const mid = lerp(hi, lo, 0.55);
      mid[1] = mix(lo[1], hi[1], 0.25);
      g.tube(curve([hi, mid, lo], 0.25), (t) => mix(0.16, 0.06, t), 6, { kind: "bark", col: tone(BARK, 0.72 + dice(s) * 0.1) });
    }
};

/** The kitchen roof's great leaves: where each lies, its blade at (u from the ridge to the tip, x across), its midrib. */
const ROOF = Array.from({ length: 6 }, (_, k) => {
  const sm = mix(KITCHEN.s0 - 0.9, KITCHEN.s1 + 0.9, k / 5) + (dice(k + 71) - 0.5) * 0.4;
  const long = 3.4 + dice(k + 72) * 0.6;
  const wide = 1.05 + dice(k + 73) * 0.3;
  const tilt = (dice(k + 74) - 0.5) * 0.25;
  let base = NaN;
  const at = (u: number, x: number): V3 => {
    if (Number.isNaN(base)) base = on(sm, KITCHEN.off + 1.4)[1];
    const w = wide * Math.sin(Math.PI * Math.min(1, u ** 0.8)) ** 0.75;
    const p = spot(sm + x * w + tilt * u * long, KITCHEN.off + 0.4 + u * long);
    // the midrib arches from the ridge and the tip hangs; across, the blade dips from the rib to its edges
    return [p[0], base + FAULT.lift + 2.45 + 0.25 * Math.sin(u * 2.2) - 0.8 * u * u - 0.12 * x * x + k * 0.03, p[2]];
  };
  return { sm, at, rib: (u: number) => at(u, 0) };
});
/** The roof's stems as drawn (the checks ask whether each runs into a rib). */
export const STEMS: V3[][] = [];
/** The ribs of the roof's leaves, for the checks. */
export const ribs = () => ROOF.map((l) => Array.from({ length: 21 }, (_, i) => l.rib(i / 20)));
/** A lamp-seed: a ribbed pod of light half held in a husk of four bracts that curl back from it. */
const lampSeed = (g: Grow, fine: Grow, p: V3, k: number) => {
  const col = AMBER[k % AMBER.length];
  fine.spun(add(p, [0, -0.14, 0]), (v, a) => [0.075 * Math.sin(v * Math.PI) ** 0.8 * (1 + 0.18 * Math.cos(a * 5 + k)), v * 0.2], 10, 5, { kind: "glow", col });
  for (let q = 0; q < 4; q++) {
    const a0 = (q / 4) * Math.PI * 2 + k;
    fine.sheet(3, 4, (u, v) => {
      const a = a0 + (u - 0.5) * 1.1 * Math.sin(v * Math.PI * 0.9 + 0.2);
      const r = 0.05 + v * 0.07 + v * v * 0.05;
      return [p[0] + Math.sin(a) * r, p[1] + 0.04 - v * 0.17 + v * v * 0.1, p[2] + Math.cos(a) * r];
    }, { kind: "petal", both: true, col: (_, v) => blend(rgb("#6f8a3a"), rgb("#c8a05a"), v * 0.6) });
  }
  void g;
};
/** Where each thing that stands on the bough was set down as drawn (the checks read it). */
export const FEET: V3[] = [];
/** The long table's top as drawn. */
export const TABLE: V3[] = [];
/** The kitchen counter's top as drawn. */
export const COUNTER: V3[] = [];
const foot = (p: V3) => (FEET.push(p), p);
/** What stands on the bough and takes room there, as drawn: lines with a radius (a point when a is b). */
export const BLOCKS: { a: V3; b: V3; r: number; what: string }[] = [];
const block = (a: V3, b: V3, r: number, what: string) => BLOCKS.push({ a, b, r, what });
/** What Supper bough holds: called after decks() (world.ts). */
export const supper = (g: Grow, fine: Grow, leaves: Leaves, lamps: Lamps) => {
  FEET.length = 0;
  STEMS.length = 0;
  TABLE.length = 0;
  COUNTER.length = 0;
  BLOCKS.length = 0;
  block(on(S0, OFF), on(S1, OFF), WIDE, "table");
  block(on(KITCHEN.s0, KITCHEN.off), on(KITCHEN.s1, KITCHEN.off), 0.35, "counter");
  block(on(DAIS.s, DAIS.off), on(DAIS.s, DAIS.off), DAIS.r, "dais");
  for (const s of seats) block(s.foot, s.foot, 0.2, s.id);
  const when = wakesAt(BOUGH.y);
  // ── the long table ──
  ridge(g, S0, S1, OFF, WIDE, 3, tableTop);
  // ── the seats ──
  for (const [i, s] of seats.entries()) {
    const f = foot([s.foot[0], s.foot[1] + FAULT.lift, s.foot[2]]);
    if (s.kind === "mushroom") {
      const col = rgb(["#e8d8c0", "#d9805a", "#c9a64a", "#b8a0c8", "#e0b0a0"][i % 5]);
      // a stool mushroom: a short stalk swelling at its foot, a domed cap a little sat flat on top
      g.spun([f[0], f[1] - 0.06, f[2]], (v, a) => [0.065 * (1 + 0.7 * Math.exp(-v * 7)) * (1 + 0.06 * Math.sin(a * 3 + i)), v * 0.2], 8, 4, { kind: "stalk", col: rgb("#efe6d2") });
      g.spun([f[0], f[1] + 0.15, f[2]], (v, a) => {
        const t = v * 1.5708;
        return [0.19 * Math.sin(t) * (1 + 0.05 * Math.sin(a * 5 + i)) + 0.001, 0.1 * Math.cos(t) - 0.02 * v];
      }, 12, 5, { kind: "cap", flip: true, col: (_, v) => blend(col, rgb("#f6ead8"), 0.35 * (1 - v)) });
      g.sheet(12, 2, (u, v) => {
        const a = u * Math.PI * 2;
        return [f[0] + Math.sin(a) * 0.19 * (1 - v * 0.6), f[1] + 0.15 - 0.02 - v * 0.03, f[2] + Math.cos(a) * 0.19 * (1 - v * 0.6)];
      }, { kind: "gill", round: true, col: (u) => tone(rgb("#e8d2b0"), Math.round(u * 24) % 2 ? 0.7 : 0.95) });
    } else {
      // a root that has risen out of the bough in a low arch and gone back in: two strands side by side, worn smooth
      // on top where people sit
      const d = along(s.s);
      for (const k of [-1, 1]) {
        const side = add(f, mul(d.side, k * 0.07));
        const a0 = add(side, add(mul(d.dir, -0.22), [0, -0.08, 0]));
        const a1 = add(side, add(mul(d.dir, 0.22), [0, -0.08, 0]));
        const top0 = add(side, add(mul(d.dir, -0.12), [0, 0.22, 0]));
        const top1 = add(side, add(mul(d.dir, 0.12), [0, 0.22, 0]));
        g.tube(curve([a0, top0, top1, a1], 0.1), (t) => 0.055 * (1 + 0.25 * Math.abs(t - 0.5) * 2), 7, { kind: "bark", col: tone(BARK, 0.78 + k * 0.06) });
      }
    }
  }
  // ── a bowl at every place, dishes and pots down the middle ──
  for (const [i, s] of seats.entries()) {
    const head = s.s < S0 || s.s > S1;
    const at = clamp(s.s, S0 + 0.3, S1 - 0.3);
    const c = spot(at, head ? s.off : OFF);
    const q = lerp([s.p[0], c[1], s.p[2]], c, head ? 0.75 : 0.55);
    const y = tableTop(at) + FAULT.lift - FAULT.low + 0.02;
    fine.spun([q[0], y, q[2]], (v) => [0.13 * Math.sin(0.3 + v * 1.25), 0.07 * v], 8, 2, { kind: "skin", col: DISH[i % DISH.length] });
    fine.spun([q[0], y + 0.035, q[2]], (v) => [0.09 * (1 - v * v), 0.03 * v], 6, 1, { kind: "skin", col: FOOD[(i * 7) % FOOD.length] });
  }
  for (let s = S0 + 1; s < S1 - 0.5; s += 1.6) {
    const c = spot(s, OFF + (dice(s) - 0.5) * 0.2);
    const y = tableTop(s) + FAULT.lift - FAULT.low + 0.02;
    const big = dice(s * 1.7) < 0.4;
    if (big)
      // a pot with a lid of leaf
      fine.spun([c[0], y, c[2]], (v) => [0.2 * Math.sin(0.4 + v * 2.2) + 0.04, 0.32 * v], 9, 3, { kind: "skin", col: tone(DISH[Math.floor(s) % DISH.length], 0.8) });
    else {
      fine.spun([c[0], y, c[2]], (v) => [0.3 * Math.min(1, v * 3), 0.05 * v * v], 10, 2, { kind: "skin", col: DISH[(Math.floor(s) + 2) % DISH.length] });
      for (let k = 0; k < 4; k++) {
        const a = k * 1.7 + s;
        fine.spun([c[0] + Math.sin(a) * 0.12, y + 0.03, c[2] + Math.cos(a) * 0.12], (v) => [0.07 * Math.sin(v * 3.1) + 0.001, 0.12 * v], 6, 2, { kind: "skin", col: FOOD[(k + Math.floor(s)) % FOOD.length] });
      }
    }
  }
  // ── living crooks hold lamps over the table, garlands between them ──
  const tips: V3[] = [];
  for (let k = 0; k < LAMPS; k++) {
    const s = mix(S0 + 1.4, S1 - 1.4, k / (LAMPS - 1));
    const base = foot(on(s, OFF - WIDE - 1.1, FAULT.lift));
    block(base, base, 0.18, "lamp crook");
    const top = add(base, [0, 2.15, 0]);
    const over = on(s, OFF, FAULT.lift);
    over[1] = base[1] + 1.95;
    const bend = lerp(top, over, 0.55);
    bend[1] += 0.35;
    // over the table it does not stop: it droops on into a twig that thins to nothing
    const d0 = along(s);
    const twigEnd = add(over, add(mul(d0.side, 0.55), [0, -0.45, 0]));
    const droop = add(over, add(mul(d0.side, 0.3), [0, -0.05, 0]));
    const crook = curve([[base[0], base[1] - 0.2, base[2]], lerp(base, top, 0.5), top, bend, over, droop, twigEnd], 0.25);
    g.tube(crook, (t) => mix(0.17, 0.012, t ** 1.4) * (1 + 0.12 * Math.sin(t * 19 + k)), 8, { kind: "bark", col: tone(BARK, 0.85) });
    // it is a living bough: leaves along it, more towards its tip
    for (let j = 4; j < crook.length; j += 2) {
      const q = crook[j];
      const a = j * 2.1 + k;
      leaves.put({ p: [q[0] + Math.sin(a) * 0.18, q[1] + 0.05, q[2] + Math.cos(a) * 0.18], r: 0.32 + dice(k * 9 + j) * 0.18, n: [Math.sin(a), 0.5, Math.cos(a)], up: [Math.sin(a) * 0.5, 1, Math.cos(a) * 0.5], col: GREENS[(k + j) % GREENS.length], form: [0, 2, 1][j % 3], seed: 7300 + k * 40 + j, sway: 0.4 });
    }
    tips.push(over);
    // two lamp-seeds hang from it, one over each row of seats: small and warm, each lighting its own few places,
    // dark between them
    for (const side of [-1, 1]) {
      const from = add(spot(s, OFF + side * 0.35), [0, over[1] - spot(s, OFF)[1] - 0.02, 0]);
      const lamp: V3 = add(from, [0, -0.5 - (side > 0 ? 0.08 : 0), 0]);
      fine.tube([from, lamp], 0.01, 3, { kind: "silk", col: rgb("#a58d5e") });
      lampSeed(g, fine, lamp, k * 2 + (side > 0 ? 1 : 0));
      lamps.put({ p: add(lamp, [0, -0.1, 0]), r: 2.4, col: AMBER[(k * 2 + side + 2) % AMBER.length], power: 0.45, when, by: "supper", means: "company" });
    }
  }
  for (let k = 0; k + 1 < tips.length; k++) {
    const [a, b] = [tips[k], tips[k + 1]];
    const n = 12;
    for (let j = 1; j < n; j++) {
      const t = j / n;
      const p: V3 = [mix(a[0], b[0], t), mix(a[1], b[1], t) - 0.4 * Math.sin(t * Math.PI), mix(a[2], b[2], t)];
      leaves.put({ p, r: 0.16 + dice(k * 13 + j) * 0.08, n: [0, -0.4, 1], up: [0, -1, 0], col: j % 3 ? GREENS[(k + j) % GREENS.length] : rgb(["#f0a0b8", "#f6d070", "#e88050", "#c8a0f0"][(k + j) % 4]), form: j % 3 ? 1 : 5, seed: 7000 + k * 30 + j, sway: 0.5 });
    }
    fine.tube(Array.from({ length: 9 }, (_, j): V3 => { const t = j / 8; return [mix(a[0], b[0], t), mix(a[1], b[1], t) - 0.4 * Math.sin(t * Math.PI), mix(a[2], b[2], t)]; }), 0.02, 3, { kind: "silk", col: rgb("#7f8f4a") });
  }
  // ── the kitchen: a counter grown from the bough, bowls of heat crystals behind it, a roof of great leaves ──
  ridge(g, KITCHEN.s0, KITCHEN.s1, KITCHEN.off, 0.35, 11, topLine(KITCHEN.s0, KITCHEN.s1, KITCHEN.off, 0.35, 0.52));
  for (let i = 0; i < 3; i++) {
    const s = mix(KITCHEN.s0 + 1.2, KITCHEN.s1 - 1.2, i / 2);
    const c = foot(on(s, KITCHEN.off + 2.0, FAULT.lift));
    block(c, c, 0.36, "heat bowl");
    // a bowl of fired clay on three short legs of root; in it heat crystals from Northhold: clear faceted stones that
    // give warmth and only a faint light, no glow of embers, no flame
    g.spun([c[0], c[1] + 0.12, c[2]], (v) => [0.36 * Math.sin(0.25 + v * 1.3), 0.22 * v * v], 12, 3, { kind: "rock", col: rgb("#8a6a52") });
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + i;
      g.tube([[c[0] + Math.sin(a) * 0.15, c[1] + 0.16, c[2] + Math.cos(a) * 0.15], [c[0] + Math.sin(a) * 0.28, c[1] - 0.05, c[2] + Math.cos(a) * 0.28]], 0.045, 5, { kind: "bark", col: tone(BARK, 0.7) });
    }
    const heart: V3 = [c[0], c[1] + 0.3, c[2]];
    if (FAULT.ember) {
      fine.spun(heart, (v, a) => [0.26 * (1 - v) * (1 + 0.15 * Math.sin(a * 7 + i)), 0.08 * v], 10, 2, { kind: "glow", col: rgb("#ff7a2a") });
      lamps.put({ p: add(heart, [0, 0.5, 0]), r: 6, col: rgb("#ff8a3a"), power: 0.9, when: 0.05, by: "supper ember", means: "company" });
    } else {
      for (let q = 0; q < 6; q++) {
        const a = q * 2.4 + i;
        const rr = q ? 0.13 : 0;
        const size = 0.06 + dice(i * 7 + q) * 0.04;
        const at: V3 = [heart[0] + Math.sin(a) * rr, heart[1] + (q ? 0 : 0.04), heart[2] + Math.cos(a) * rr];
        // six facets round, pointed at both ends, leaning a little: a crystal, not a ball
        const lean: [number, number] = [(dice(q + i) - 0.5) * 0.4, (dice(q + i + 3) - 0.5) * 0.4];
        g.spun(at, (v, t) => [size * Math.sin(v * Math.PI) ** 0.6 * (1 + 0.15 * Math.cos(t * 3 + q)), (v - 0.3) * size * 2.6], 6, 3, { kind: "amber", col: rgb(["#e8f4f0", "#f4eee0", "#dff0f4"][q % 3]) }, (v) => [lean[0] * v * size * 2, lean[1] * v * size * 2]);
      }
      // the warmth makes the air over the bowl a little bright, no more
      lamps.put({ p: add(heart, [0, 0.2, 0]), r: 1.4, col: rgb("#ffc890"), power: 0.15, when, by: "supper heat crystals", means: "company" });
    }
    // and a pot hanging over it from the roof's beam
    const pot: V3 = add(heart, [0, 0.45, 0]);
    fine.spun(pot, (v) => [0.18 * Math.sin(0.5 + v * 2.2) + 0.02, 0.28 * v], 9, 3, { kind: "rock", col: rgb("#4a4a48") });
    fine.tube([add(pot, [0, 0.28, 0]), add(pot, [0, 1.25, 0])], 0.015, 3, { kind: "silk", col: rgb("#7a6a4a") });
  }
  // three stems carry the roof: they grow out of the bough beyond the bowls, lean over the counter and run on under
  // the midribs of the leaves they hold, as a leaf's stalk runs into its rib
  for (const [k, leafK] of [0, Math.round((ROOF.length - 1) / 2), ROOF.length - 1].entries()) {
    const leaf = ROOF[leafK];
    const base = foot(on(leaf.sm, KITCHEN.off + 2.5, FAULT.lift));
    block(base, base, 0.24, "roof stem");
    const up: V3 = add(base, [0, 1.5, 0]);
    const rib = [0.5, 0.38, 0.26, 0.14].map((u) => leaf.rib(u));
    const under = rib.map((q): V3 => [q[0], q[1] - 0.06 - (FAULT.short ? 0.35 : 0), q[2]]);
    const line = [[base[0], base[1] - 0.2, base[2]] as V3, lerp(base, up, 0.5), up, ...under];
    STEMS.push(line);
    g.tube(curve(line, 0.3), (t) => mix(0.2, 0.05, t), 7, { kind: "bark", col: tone(BARK, 0.8 + k * 0.05) });
  }
  // great single leaves laid from the ridge to the eaves like thatch, each with its pale midrib and veins, drooping
  // and curling at the tip, overlapping along the counter
  for (const [k, leaf] of ROOF.entries()) {
    g.sheet(12, 6, (u, v) => leaf.at(u, mix(-1, 1, v)), {
      kind: "petal",
      both: true,
      col: (u, v) => {
        const x = Math.abs(v * 2 - 1);
        const rib = 1 - smooth(0.0, 0.08, x);
        const vein = 1 - smooth(0.0, 0.12, Math.abs(((u * 7 - x * 1.3) % 1 + 1) % 1 - 0.5) * 2) ;
        const green = blend(rgb("#3f7a2c"), rgb("#7aa83c"), 0.35 + 0.3 * (1 - x) + dice(k) * 0.2);
        return blend(green, rgb("#c8d890"), Math.max(rib * 0.8, vein * 0.35 * (1 - x * 0.6)));
      },
    });
  }
  // ── the dais for the music: a burl of the bough, a gourd drum, a stool ──
  const c = foot(on(DAIS.s, DAIS.off, FAULT.lift));
  g.spun([c[0], c[1] - 0.2, c[2]], (v, a) => [DAIS.r * (1 + 0.06 * Math.sin(a * 5) + 0.04 * Math.sin(a * 9)) * (v > 0.8 ? Math.sqrt((1 - v) / 0.2) * 0.85 + 0.15 : 1), v * 0.42], 18, 5, { kind: "bark", col: (_, v) => tone(BARK, 0.72 + v * 0.3) });
  const d = along(DAIS.s);
  const drum = add(c, add(mul(d.side, 0.4), [0, 0.2, 0]));
  g.spun(drum, (v, a) => [0.28 * Math.sin(0.35 + v * 2.4) * (1 + 0.04 * Math.sin(a * 8)), 0.45 * v], 12, 4, { kind: "skin", col: rgb("#c8903a") });
  fine.spun(add(drum, [0, 0.44, 0]), (v) => [0.2 * (1 - v), 0.001], 12, 1, { kind: "skin", col: rgb("#efe0b8") });
  // a harp of bent cane with strings
  const hb = add(c, add(mul(d.dir, 0.6), [0, 0.2, 0]));
  const harp = [hb, add(hb, [0, 0.65, 0]), add(hb, add(mul(d.dir, 0.3), [0, 0.8, 0])), add(hb, add(mul(d.dir, 0.4), [0, 0.13, 0]))];
  g.tube(harp, 0.04, 5, { kind: "wood", col: rgb("#a07a4a") });
  for (let k = 1; k < 6; k++) fine.tube([add(hb, add(mul(d.dir, k * 0.065), [0, 0.07, 0])), add(hb, add(mul(d.dir, k * 0.05), [0, 0.65 + k * 0.025, 0]))], 0.006, 3, { kind: "silk", col: rgb("#f0e8d0") });
  // a garland round the dais and lamps on it
  for (let k = 0; k < 18; k++) {
    const a = (k / 18) * Math.PI * 2;
    leaves.put({ p: [c[0] + Math.sin(a) * DAIS.r * 0.98, c[1] + 0.32, c[2] + Math.cos(a) * DAIS.r * 0.98], r: 0.22, n: [Math.sin(a), 0.3, Math.cos(a)], up: [0, -1, 0], col: k % 2 ? GREENS[k % GREENS.length] : rgb(["#f0a0b8", "#f6d070", "#e88050"][k % 3]), form: k % 2 ? 1 : 5, seed: 7600 + k, sway: 0.3 });
  }
  lamps.put({ p: add(c, [0, 1.5, 0]), r: 6, col: AMBER[2], power: 0.6, when, by: "supper", means: "company" });
};
