/**
 * Everything that pulls: the cables of the skins, the poles of the tents and what holds them, the eggline, and the
 * bridges. Each rope knows what both of its ends are tied to. Numbers only.
 */
import { clamp, cos, dice, far, hang, lerp3, mix, sin, smooth, TAU, toSegment, wrap, type P3 } from "./base";
import { toSkull as boneOfSkull } from "./dragon";
import { BONES } from "./guest";
import { fromSkin, near, onSkin, rimOf, ringOn, ROCKS, SKINS, toRock, type Rock, type Skin } from "./plan";
import { crownAt, edge, gap, home, MIDNIGHT, place, type Body } from "./stone";
import { BAKED, rocksKey } from "./bake";
import { JAW_BONE, WING_BONE } from "./strewn";

/** What an end is tied to: a body of a rock, a skin, a pole, another rope, or a bone of the Guest. */
export type Tie =
  | { rock: string; body: number }
  | { skin: string }
  | { pole: string }
  | { mast: string }
  | { bone: string };
export interface Rope {
  id: string;
  kind: "rim" | "stay" | "guy" | "egg";
  a: P3;
  b: P3;
  /** how far its middle hangs under a straight line */
  sag: number;
  r: number;
  from: Tie;
  to: Tie;
}
export const ropeAt = (r: Pick<Rope, "a" | "b" | "sag">, t: number): P3 => {
  const p = lerp3(r.a, r.b, t);
  p[1] -= r.sag * 4 * t * (1 - t);
  return p;
};

// ── what is in the way ───────────────────────────────────────────────
interface Wire {
  a: P3;
  b: P3;
  r: number;
  id: string;
}
const CELL = 45;
const wires = new Map<string, Wire[]>();
const string = (w: Wire) => {
  const n = Math.max(1, Math.ceil(far(w.a, w.b) / (CELL * 0.5)));
  const seen = new Set<string>();
  for (let i = 0; i <= n; i++) {
    const p = lerp3(w.a, w.b, i / n);
    const key = p.map((v) => Math.floor(v / CELL)).join();
    if (seen.has(key)) continue;
    seen.add(key);
    wires.set(key, [...(wires.get(key) ?? []), w]);
  }
};
export const stringRope = (id: string, pts: P3[], r: number) => {
  for (let i = 0; i < pts.length - 1; i++) string({ a: pts[i], b: pts[i + 1], r, id });
};
/** The nearest thing that is long and thin. */
export const toWire = (p: P3, skip?: (id: string) => boolean): { off: number; id: string } => {
  let best = { off: CELL as number, id: "" };
  const [x, y, z] = p.map((v) => Math.floor(v / CELL));
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++)
      for (let k = -1; k <= 1; k++)
        for (const w of wires.get(`${x + i},${y + j},${z + k}`) ?? []) {
          if (skip?.(w.id)) continue;
          const off = toSegment(p, w.a, w.b)[0] - w.r;
          if (off < best.off) best = { off, id: w.id };
        }
  return best;
};
for (const b of BONES) string({ ...b, id: `guest ${b.id}` });
/** The Skull is no wire: its own solid says how far it is, near it; far off, a ball round it will do. */
export const toSkull = (p: P3) => {
  const ball = Math.hypot(p[0] - SKULL_AT[0], (p[1] - SKULL_AT[1]) * 1.4, p[2] - SKULL_AT[2]) - 120;
  return ball > 12 ? ball : boneOfSkull(p);
};
const SKULL_AT: P3 = [30, 206, -60];

// ── tents ────────────────────────────────────────────────────────────
export interface Pole {
  id: string;
  /** its foot hangs in ropes under the hide; its head lifts the cloth */
  foot: P3;
  top: P3;
  /** how far around it the cloth climbs */
  wide: number;
}
export interface Tent {
  skin: Skin;
  poles: Pole[];
  /** over the hide at its rim, and how many scallops it has */
  eave: number;
  scallops: number;
  /** the share of the hide it covers */
  cover: number;
}
export const TENTS: Tent[] = SKINS.map((s) => {
  const d = (n: number) => dice(s.seed * 2.7 + n);
  const many = s.a > 60 ? 7 : s.a > 44 ? 5 : s.a > 30 ? 3 + Math.floor(d(1) * 2) : 1 + Math.floor(d(1) * 3);
  const high = (13 + s.a * 0.3) * mix(0.85, 1.15, d(2));
  const eave = 6.5 + s.a * 0.04 + d(3) * 1.5;
  const poles = Array.from({ length: many }, (_, i): Pole => {
    const mid = many === 1 || (i === 0 && many > 3);
    const q = d(4) * TAU + ((i - (many > 3 ? 1 : 0)) / Math.max(1, many > 3 ? many - 1 : many)) * TAU + (d(i + 10) - 0.5) * 0.35;
    const p = onSkin(s, q, mid ? 0.06 : 0.5 + d(i + 20) * 0.12);
    const up = (mid ? 1.25 : mix(0.72, 1, d(i + 30))) * high;
    return {
      id: `${s.id} pole ${i + 1}`,
      foot: [p[0], p[1] - 5 - s.a * 0.05, p[2]],
      top: [p[0], s.y + eave + up, p[2]],
      wide: s.a * mix(0.2, 0.3, d(i + 40)) * (many === 1 ? 1.5 : 1),
    };
  });
  return { skin: s, poles, eave, scallops: Math.round((s.a + s.b) / 7) + 3, cover: 0.95 };
});
export const TENT = Object.fromEntries(TENTS.map((t) => [t.skin.id, t]));
/** How far out the cloth goes at an angle, as a share of the hide: in between its tips it is cut back. */
export const hem = (t: Tent, q: number) => t.cover * (1 - 0.075 * Math.abs(sin((q * t.scallops) / 2)));
export const tentAt = (t: Tent, x: number, z: number): { y: number; k: number } => {
  const { q, k } = fromSkin(t.skin, x, z);
  let sum = 0;
  for (const p of t.poles) {
    const v = (p.top[1] - t.skin.y - t.eave) * Math.exp(-Math.hypot(x - p.top[0], z - p.top[2]) / p.wide);
    sum += Math.pow(v, 5);
  }
  const droop = 1.8 * Math.pow(Math.abs(sin((q * t.scallops) / 2)), 1.5) * smooth(0.6, 1, k);
  return { y: t.skin.y + t.eave + Math.pow(sum, 0.2) * (1 - smooth(0.62, 1.02, k)) + 2.2 * (1 - k * k) - droop * 0.5, k };
};
/** Is a point in or near the room of a skin: the hide, its tent and what hangs under it? */
export const inSkins = (p: P3, room: number, skip?: string): Skin | null => {
  for (const s of SKINS) {
    if (s.id === skip) continue;
    const d = Math.hypot(p[0] - s.x, p[2] - s.z);
    if (d > s.a * 1.1 + room) continue;
    if (d > rimOf(s, Math.atan2(p[2] - s.z, p[0] - s.x) - s.face) + room) continue;
    if (p[1] < s.y - 11 - room) continue;
    const t = TENT[s.id];
    if (p[1] < tentAt(t, p[0], p[2]).y + room) return s;
  }
  return null;
};
/** Is a rope or a bridge clear of everything but what it is tied to? */
export const clear = (
  pts: P3[],
  room: number,
  o: { rocks?: (k: Rock) => boolean; skin?: string; wires?: (id: string) => boolean; ends?: number } = {},
) => {
  const n = pts.length - 1;
  const free = o.ends ?? 1;
  for (let i = 0; i <= n; i++) {
    const inner = i >= free && i <= n - free;
    const hit = toRock(pts[i], room + 1, inner ? undefined : o.rocks);
    if (hit.rock && hit.off < (inner && o.rocks?.(hit.rock) ? Math.min(room, 0.4) : room)) return false;
    if (inSkins(pts[i], room, o.skin)) return false;
    if (toSkull(pts[i]) < room) return false;
    if (inner && toWire(pts[i], o.wires).off < room) return false;
  }
  return true;
};

// ── the cables of the skins ──────────────────────────────────────────
export const ROPES: Rope[] = [];
interface Found {
  k: Rock;
  body: number;
  p: P3;
  cost: number;
}
/** A place for a ring in the rock, out from a point in a direction. */
const hold = (from: P3, way: number, rise: number, most: number, wide: number, skin: string, room = 0.5): Found | null => {
  const all: Found[] = [];
  for (const k of near(from[0], from[2], most)) {
    k.bodies.forEach((b, body) => {
      // The foot of a Nod carries enough, and its slab lies loose.
      if (k.fam === "nod" && body > 0) return;
      const y = from[1] + rise;
      // between the mass's foot and its top, and on its rock (audit A1: rings were set on the outline below a
      // mass's foot, in the air)
      if (b.top < y + 3 || b.lo > y - 1.5 || b.aside) return;
      const { p, out } = ringOn(b, from, y);
      if (Math.abs(gap(b, p)) > 0.8) return;
      const l = far(p, from);
      if (l > most || l < 2) return;
      const off = Math.abs(wrap(Math.atan2(p[2] - from[2], p[0] - from[0]) - way));
      if (off > wide) return;
      const pin: P3 = [p[0] - out[0] * 0.5, p[1], p[2] - out[2] * 0.5];
      all.push({ k, body, p: pin, cost: l + 34 * off * off });
    });
  }
  all.sort((a, b) => a.cost - b.cost);
  for (const f of all.slice(0, 5)) {
    const line = hang(from, f.p, far(from, f.p) * 0.015, 8);
    if (clear(line, room, { rocks: (k) => k === f.k, skin, wires: (id) => !id.startsWith("guest"), ends: 1 })) return f;
  }
  return null;
};
// From the bake when it was made from these rocks (bake.ts), else worked out here.
const BAKE = BAKED && BAKED.key === rocksKey(ROCKS) ? BAKED : null;
if (BAKE) ROPES.push(...BAKE.ropes);
else {
for (const t of TENTS) {
  const s = t.skin;
  const n = Math.round((TAU * Math.sqrt((s.a * s.a + s.b * s.b) / 2)) / (s.a > 50 ? 9 : 7.5));
  for (let i = 0; i < n; i++) {
    const q = (i / n) * TAU;
    const from = onSkin(s, q, 1);
    const f =
      hold(from, q + s.face, i % 2 ? 8 : 3, 78, 0.95, s.id) ??
      hold(from, q + s.face, 14, 130, 1.1, s.id, 0.3) ??
      hold(from, q + s.face, -6, 130, 1.1, s.id, 0.3) ??
      // wider and farther before a side is left without a cable (audit A2: skins held from one side)
      hold(from, q + s.face, 4, 190, 1.7, s.id, 0.25) ??
      hold(from, q + s.face, 28, 210, 1.7, s.id, 0.25) ??
      hold(from, q + s.face, -16, 210, 1.7, s.id, 0.25);
    if (f)
      ROPES.push({
        ...{ id: `${s.id} rim ${i}`, kind: "rim", a: from, b: f.p, sag: far(from, f.p) * 0.015 },
        ...{ r: s.a > 50 ? 0.36 : 0.27, from: { skin: s.id }, to: { rock: f.k.id, body: f.body } },
      });
  }
  for (let i = 0; i < t.scallops; i++) {
    const q = (i / t.scallops) * TAU;
    const p = onSkin(s, q, hem(t, q));
    const from: P3 = [p[0], tentAt(t, p[0], p[2]).y, p[2]];
    const f = hold(from, q + s.face, 7, 84, 1.1, s.id);
    if (f)
      ROPES.push({
        ...{ id: `${s.id} guy ${i}`, kind: "guy", a: from, b: f.p, sag: far(from, f.p) * 0.012, r: 0.13 },
        ...{ from: { skin: s.id }, to: { rock: f.k.id, body: f.body } },
      });
  }
  for (const p of t.poles) {
    for (let j = 0; j < 4; j++) {
      const f = hold(p.foot, dice(s.seed) + (j / 4) * TAU, 5, s.a * 1.7 + 62, 0.75, s.id);
      if (f)
        ROPES.push({
          ...{ id: `${p.id} stay ${j}`, kind: "stay", a: p.foot, b: f.p, sag: far(p.foot, f.p) * 0.02, r: 0.22 },
          ...{ from: { pole: p.id }, to: { rock: f.k.id, body: f.body } },
        });
    }
  }
}
// No side of a skin without a rim cable (section 7 "pulled evenly from all sides"; audit A2): where a side wider than
// 0.85 rad is left, more cables from its middle, reaching farther and wider, at several heights.
for (const t of TENTS) {
  const s = t.skin;
  for (let pass = 0; pass < 6; pass++) {
    const qs = ROPES.filter((r) => r.kind === "rim" && "skin" in r.from && r.from.skin === s.id)
      .map((r) => wrap(Math.atan2(r.a[2] - s.z, r.a[0] - s.x) - s.face))
      .sort((a, b) => a - b);
    let [wide, mid] = [qs.length ? 0 : TAU, 0];
    qs.forEach((q, i) => {
      const next = i + 1 < qs.length ? qs[i + 1] : qs[0] + TAU;
      if (next - q > wide) [wide, mid] = [next - q, (q + next) / 2];
    });
    if (wide <= 0.85) break;
    let added = false;
    for (const f of [0, -0.2, 0.2, -0.35, 0.35]) {
      const q = mid + f * wide;
      const from = onSkin(s, q, 1);
      const found = [4, 12, 24, -8, 40].reduce<Found | null>((got, rise) => got ?? hold(from, q + s.face, rise, 260, 2.4, s.id, 0.2), null);
      if (!found) continue;
      ROPES.push({
        ...{ id: `${s.id} rim gap ${pass} ${f}`, kind: "rim", a: from, b: found.p, sag: far(from, found.p) * 0.015 },
        ...{ r: s.a > 50 ? 0.36 : 0.27, from: { skin: s.id }, to: { rock: found.k.id, body: found.body } },
      });
      added = true;
      break;
    }
    if (!added) break;
  }
}
}
for (const r of ROPES) stringRope(r.id, hang(r.a, r.b, r.sag, 6), r.r);

// ── the way of the egg ───────────────────────────────────────────────
/** What travels on a run: eggs of any kind, still ones only, shells, or dust. */
export type Load = "eggs" | "still" | "shell" | "dust";
export interface Stop {
  id: string;
  name: string;
  rock: string;
  /** the top of its mast */
  at: P3;
}
const STOPS_AT: [string, string, number, number][] = [
  ["ledges", "The Wild Ledges", 610, -40],
  ["listening", "The Listening House", 520, -230],
  ["candling", "The Candling Tower", 340, -330],
  ["exchange", "The Shell Exchange", 165, -255],
  ["kitchens", "The Thousand-Crack Kitchens", -20, -310],
  ["pans", "The Slow Pans", -190, -330],
  ["table", "The Long Table", -250, -110],
  ["kettlery", "The Kettlery", 130, 40],
  ["steps", "The Apothecary Steps", -10, 225],
  ["spells", "The House of Unfinished Spells", 165, 380],
  ["shellworks", "The Shellworks", 330, 300],
];
const MAST = 9;
export const mastOf = (k: Rock): P3 => {
  const b = k.bodies[k.crown];
  const p = place(b, [0, crownAt(b, 0, 0), 0]);
  return [p[0], p[1] + MAST, p[2]];
};
const canHold = (k: Rock) =>
  (k.fam === "drum" || k.fam === "table" || k.fam === "needle") &&
  k.id !== "drum-1" &&
  !k.why.startsWith("carries") &&
  k.top > 48 &&
  !inSkins(mastOf(k), 4) &&
  !inSkins([k.x, k.top + 1, k.z], 4) &&
  toWire(mastOf(k)).off > 2.5 &&
  toWire([k.x, k.top + 2, k.z]).off > 2.5;
const MASTS = ROCKS.filter(canHold);
/** A crown broad and level enough to stand a stop's house on (as `walkable` below, which is made later). */
const standOn = (b: Body) => !b.aside && b.r > 6 && (b.crown?.slope ?? 0) < 0.8;
export const STOPS: Stop[] = STOPS_AT.map(([id, name, x, z]) => {
  // a crown people can stand on round the mast (audit A22: the Shell Exchange and the Long Table stood on needles with none)
  const k = MASTS.filter((m) => m.bodies[0].r > (id === "ledges" ? 5 : 9) && (id === "ledges" || standOn(m.bodies[m.crown]))).sort(
    (a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z),
  )[0];
  return { id, name, rock: k.id, at: mastOf(k) };
});
export const STOP = Object.fromEntries(STOPS.map((s) => [s.id, s]));
export interface Run {
  id: string;
  from: string;
  to: string;
  load: Load;
  arm: "all" | "hungry" | "clever";
  /** the rope from mast to mast */
  rope: Rope;
}
/** Which stop hands on to which, and what. The shell dust closes the ring. */
export const LEGS: { from: string; to: string; load: Load; arm: Run["arm"] }[] = [
  { from: "ledges", to: "listening", load: "eggs", arm: "all" },
  { from: "listening", to: "candling", load: "still", arm: "all" },
  { from: "candling", to: "exchange", load: "still", arm: "all" },
  { from: "exchange", to: "kitchens", load: "still", arm: "hungry" },
  { from: "kitchens", to: "pans", load: "still", arm: "hungry" },
  { from: "pans", to: "table", load: "still", arm: "hungry" },
  { from: "table", to: "shellworks", load: "shell", arm: "hungry" },
  { from: "exchange", to: "kettlery", load: "still", arm: "clever" },
  { from: "kettlery", to: "steps", load: "still", arm: "clever" },
  { from: "steps", to: "spells", load: "still", arm: "clever" },
  { from: "spells", to: "shellworks", load: "shell", arm: "clever" },
  { from: "shellworks", to: "ledges", load: "dust", arm: "all" },
];
const sagOf = (l: number) => Math.min(9, l * 0.035);
/** Legs of the eggline that found no clear way and got one straight cable. */
export const FALLBACKS: string[] = [];
/** How far one run may reach and how much room it needs, tried in turn: the city's own, then looser where it must. */
const LIMITS: [number, number][] = [[200, 2.6], [240, 2], [300, 1.4], [420, 0.3]];
export const RUNS: Run[] = BAKE ? (FALLBACKS.push(...BAKE.fallbacks), BAKE.runs) : (() => {
  const out: Run[] = [];
  const line = (a: Rock, b: Rock) => {
    const [p, q] = [mastOf(a), mastOf(b)];
    return hang(p, q, sagOf(far(p, q)), 14);
  };
  const costs = LIMITS.map(() => new Map<string, number>());
  const cost = (a: Rock, b: Rock, n: number) => {
    const [most, room] = LIMITS[n];
    const key = a.id < b.id ? `${a.id} ${b.id}` : `${b.id} ${a.id}`;
    let c = costs[n].get(key);
    if (c === undefined) {
      const l = far(mastOf(a), mastOf(b));
      c = l < 24 || l > most || !clear(line(a, b), room, { rocks: (k) => k === a || k === b, ends: 2 }) ? Infinity : l + 26 + Math.abs(a.top - b.top) * 0.7;
      costs[n].set(key, c);
    }
    return c;
  };
  const used = new Set<string>();
  const search = (from: Rock, to: Rock, n: number) => {
    const best = new Map<Rock, number>([[from, 0]]);
    const came = new Map<Rock, Rock>();
    const open = new Set([from]);
    const done = new Set<Rock>();
    while (open.size) {
      let k: Rock | null = null;
      for (const o of open) if (!k || best.get(o)! < best.get(k)!) k = o;
      if (!k || k === to) break;
      open.delete(k);
      done.add(k);
      for (const m of MASTS) {
        if (done.has(m) || Math.hypot(m.x - k.x, m.z - k.z) > LIMITS[n][0]) continue;
        const key = k.id < m.id ? `${k.id} ${m.id}` : `${m.id} ${k.id}`;
        const c = best.get(k)! + cost(k, m, n) + (used.has(key) ? 400 : 0);
        if (c < (best.get(m) ?? Infinity)) {
          best.set(m, c);
          came.set(m, k);
          open.add(m);
        }
      }
    }
    return came.has(to) ? came : null;
  };
  for (const leg of LEGS) {
    const [from, to] = [ROCKS.find((k) => k.id === STOP[leg.from].rock)!, ROCKS.find((k) => k.id === STOP[leg.to].rock)!];
    let came: Map<Rock, Rock> | null = null;
    for (let n = 0; n < LIMITS.length && !came; n++) came = search(from, to, n);
    if (!came) {
      // Never seen in Node; kept so a slightly different plan still has an unbroken line. The checks report it.
      console.warn(`zion: no clear way for the egg from ${leg.from} to ${leg.to}; one straight cable instead`);
      came = new Map([[to, from]]);
      FALLBACKS.push(`${leg.from}-${leg.to}`);
    }
    const way = [to];
    while (way[0] !== from) way.unshift(came.get(way[0])!);
    for (let i = 0; i < way.length - 1; i++) {
      const [a, b] = [way[i], way[i + 1]];
      used.add(a.id < b.id ? `${a.id} ${b.id}` : `${b.id} ${a.id}`);
      const [p, q] = [mastOf(a), mastOf(b)];
      const id = `egg ${leg.from}-${leg.to} ${i + 1}`;
      out.push({
        ...{ id, from: a.id, to: b.id, load: leg.load, arm: leg.arm },
        rope: { id, kind: "egg", a: p, b: q, sag: sagOf(far(p, q)), r: 0.34, from: { mast: a.id }, to: { mast: b.id } },
      });
    }
  }
  return out;
})();
for (const r of RUNS) stringRope(r.id, hang(r.rope.a, r.rope.b, r.rope.sag, 10), 1.6);
export const MASTED = [...new Set(RUNS.flatMap((r) => [r.from, r.to]))];

// ── bridges ──────────────────────────────────────────────────────────
export const KINDS = [
  "ribs", "jaw", "thigh", "braid", "arch", "stairs", "hide", "nets", "shields", "doors", "bells", "planks", "ladders",
  "wings", "spine", "drums", "barrels", "carpet", "boat", "horns", "plates", "cage", "garden", "kites", "swing", "truss", "covered",
] as const;
export type Kind = (typeof KINDS)[number];
export interface End {
  rock: string;
  body: number;
  /** where on the body's street: angle and turns under the crown */
  a: number;
  n: number;
  at: P3;
}
export interface Bridge {
  id: string;
  n: number;
  kind: Kind;
  from: End;
  to: End;
  sag: number;
  wide: number;
  seed: number;
}
export const deck = (b: Bridge, t: number): P3 => {
  const p = lerp3(b.from.at, b.to.at, t);
  p[1] -= b.sag * 4 * t * (1 - t);
  return p;
};
/** The wing bone (94.8 long) is the longest single bridge and keeps its fame: no other may come near it (audit A17). */
export const LONGEST = 92;
/** Stiff ones go up in the middle or stay straight, slack ones hang. */
const sagFor = (k: Kind, l: number, seed: number) =>
  (({ arch: -0.13, truss: -0.03, covered: -0.05, jaw: -0.1, ribs: -0.07, thigh: -0.02, boat: 0.02, plates: 0.05, wings: 0.05 }) as Partial<Record<Kind, number>>)[k] !== undefined
    ? l * (({ arch: -0.13, truss: -0.03, covered: -0.05, jaw: -0.1, ribs: -0.07, thigh: -0.02, boat: 0.02, plates: 0.05, wings: 0.05 }) as Record<string, number>)[k]
    : l * mix(0.055, 0.11, dice(seed));
const FITS: Record<Kind, [number, number, number]> = {
  // shortest, longest, steepest
  ribs: [14, 60, 0.25], jaw: [10, 34, 0.25], thigh: [12, 46, 0.3], braid: [10, 116, 0.5], arch: [8, 34, 0.2], stairs: [8, 70, 1.1],
  hide: [14, 80, 0.4], nets: [8, 40, 0.5], shields: [10, 60, 0.35], doors: [10, 56, 0.35], bells: [16, 90, 0.4], planks: [8, 100, 0.45],
  ladders: [6, 40, 1.2], wings: [20, 60, 0.3], spine: [14, 80, 0.45], drums: [12, 50, 0.3], barrels: [12, 60, 0.35], carpet: [12, 50, 0.3],
  boat: [12, 36, 0.2], horns: [10, 44, 0.35], plates: [14, 70, 0.35], cage: [12, 60, 0.35], garden: [14, 56, 0.25], kites: [20, 90, 0.4],
  swing: [12, 50, 0.4], truss: [16, 70, 0.3], covered: [14, 58, 0.25],
};
/** Can people walk on the crown of a mass: broad enough and not too steep? */
export const walkable = (b: Body) => !b.aside && b.r > 3 && (b.crown?.slope ?? 0) < 0.8 && b.top > 10;
/**
 * Where a bridge can end on a mass: on its crown where it is open, a terrace, towards the other side. The street of a
 * tower runs over these terraces and up the stairs between them (`stairs`), so an end here is on the street.
 */
export const landings = (k: Rock, body: number, to: P3): End[] => {
  const b = k.bodies[body];
  if (!walkable(b)) return [];
  const a = home(b, [to[0], b.top, to[2]]).a;
  const out: End[] = [];
  for (const [off, f] of [[0, 0.82], [0.4, 0.82], [-0.4, 0.82], [0.8, 0.82], [-0.8, 0.82], [0, 0.93], [0.4, 0.93], [-0.4, 0.93]]) {
    // nearer the rim only where nothing was found further in (a ring round a column, audit A4)
    if (f > 0.9 && out.length) break;
    const q = (((a + off) % TAU) + TAU) % TAU;
    const R = edge(b, q, Math.min(b.top, crownAt(b, q, 1)));
    const p = place(b, [sin(q) * R * f, crownAt(b, q, f), cos(q) * R * f]);
    if (p[1] < 10) continue;
    // Not in another mass, and not under one that hangs too low over it.
    const head: P3 = [p[0], p[1] + 2.2, p[2]];
    if (k.bodies.some((m, i) => i !== body && gap(m, head) < 0.8)) continue;
    if (k.bodies.some((m, i) => i !== body && m.lo > p[1] && m.lo - p[1] < 4.5 && gap(m, [p[0], m.lo + 0.2, p[2]]) < 0)) continue;
    out.push({ rock: k.id, body, a: q, n: body, at: p });
  }
  return out;
};
export const HOW_MANY_BRIDGES = 620;
/** Bridges from the bake: each one's room strung again for the clearance checks that come after (as build() does). */
const baked = (list: Bridge[]): Bridge[] => {
  for (const br of list) {
    const l = far(br.from.at, br.to.at);
    const pts = hang(br.from.at, br.to.at, br.sag, Math.max(8, Math.ceil(l / 5)));
    stringRope(br.id, pts.map((p): P3 => [p[0], p[1] + 2.4, p[2]]), br.wide / 2 + 1.2);
  }
  return list;
};
export const BRIDGES: Bridge[] = BAKE ? baked(BAKE.bridges) : (() => {
  const out: Bridge[] = [];
  const taken = new Map<string, P3[]>();
  const kinds: Record<string, number> = {};
  const build = (A: Rock, B: Rock, seed: number, dry: boolean): boolean => {
    // Joining an island in the last pass (seed 20000 and up), a hanging stair or ladder may be longer and steeper than
    // any other bridge: tall towers whose every link is long or steep (audit A4, A5; "hanging stairs", section 8).
    const island = seed >= 20000;
    // (a hanging stair or ladder joining an island is a climb, not a span; ordinary bridges stay under the wing bone)
    const [most, steepest] = island ? [130, 1.7] : [LONGEST, 1.1];
    const climbs = (k: Kind) => island && (k === "stairs" || k === "ladders");
    const pairs: { a: End; b: End; cost: number }[] = [];
    A.bodies.forEach((ba, i) =>
      B.bodies.forEach((bb, j) => {
        if (!walkable(ba) || !walkable(bb)) return;
        const [ea, eb] = [landings(A, i, [bb.x, 0, bb.z]), landings(B, j, [ba.x, 0, ba.z])];
        for (const a of ea)
          for (const b of eb) {
            const [low, l] = [Math.min(a.at[1], b.at[1]), Math.hypot(a.at[0] - b.at[0], a.at[2] - b.at[2])];
            const up = Math.abs(a.at[1] - b.at[1]);
            if (l < 5 || Math.hypot(l, up) > most || up > l * steepest) continue;
            // a dry deck keeps its sagging middle above the night's tide (audit A5: 205 decks dipped under it)
            const wet = low - 0.11 * l < MIDNIGHT + 2;
            if (dry && wet) continue;
            pairs.push({ a, b, cost: up * 1.6 + l * 0.4 + dice(seed + pairs.length * 0.37) * 34 + (low < 58 ? 14 : 0) + (wet ? 30 : 0) });
          }
      }),
    );
    pairs.sort((p, q) => p.cost - q.cost);
    for (const { a, b } of pairs.slice(0, dry && seed < 9000 ? 120 : seed >= 20000 ? 400 : 26)) {
      if ([a, b].some((e) => (taken.get(e.rock) ?? []).some((p) => far(p, e.at) < 5))) continue;
      const l = far(a.at, b.at);
      const steep = Math.abs(a.at[1] - b.at[1]) / Math.hypot(a.at[0] - b.at[0], a.at[2] - b.at[2]);
      // past the ordinary limit only a climb (audit A17: rising at least half its run); a flat one stays under LONGEST
      const fit = KINDS.filter((k) => l >= FITS[k][0] && l <= (climbs(k) && steep >= 0.5 ? most : Math.min(FITS[k][1], LONGEST)) && steep <= (climbs(k) ? steepest : FITS[k][2]));
      // Of those that fit, the one there is least of.
      const kind = fit.sort((p, q) => (kinds[p] ?? 0) + dice(seed + p.length) * 5 - (kinds[q] ?? 0) - dice(seed + q.length) * 5)[0];
      if (!kind) continue;
      const sag = sagFor(kind, l, seed);
      const w = mix(1.3, 2.3, dice(seed + 3)) * (kind === "covered" || kind === "garden" ? 1.5 : kind === "ladders" || kind === "nets" ? 0.75 : 1);
      const pts = hang(a.at, b.at, sag, Math.max(8, Math.ceil(l / 5)));
      const room = w / 2 + 1.3;
      const head = pts.map((p): P3 => [p[0], p[1] + 2.4, p[2]]);
      const mine = (k: Rock) => k === A || k === B;
      if (!clear(head, room, { rocks: mine, ends: 1 })) continue;
      if (!clear(pts, 0.6, { rocks: mine, ends: 1 })) continue;
      const br: Bridge = { id: `bridge-${out.length + 1}`, n: out.length + 1, kind, from: a, to: b, sag, wide: w, seed };
      out.push(br);
      kinds[kind] = (kinds[kind] ?? 0) + 1;
      stringRope(br.id, head, w / 2 + 1.2);
      for (const e of [a, b]) taken.set(e.rock, [...(taken.get(e.rock) ?? []), e.at]);
      return true;
    }
    return false;
  };
  // First so many that everybody can get everywhere with dry feet, the shortest ones, then as many as there shall be.
  const links: { a: Rock; b: Rock; l: number }[] = [];
  ROCKS.forEach((a, i) => {
    for (const b of near(a.x, a.z, a.reach + LONGEST)) if (ROCKS.indexOf(b) > i) links.push({ a, b, l: Math.hypot(a.x - b.x, a.z - b.z) - a.reach - b.reach });
  });
  links.sort((p, q) => p.l - q.l);
  const root = new Map<string, string>();
  const find = (k: string): string => {
    const r = root.get(k) ?? k;
    if (r === k) return k;
    const t = find(r);
    root.set(k, t);
    return t;
  };
  links.forEach(({ a, b }, i) => {
    const dry = a.top > 76 && b.top > 76;
    if (dry ? find(a.id) === find(b.id) : [a, b].every((k) => k.top > 76 || (taken.get(k.id) ?? []).length)) return;
    if (build(a, b, 5000 + i, dry) && dry) root.set(find(a.id), find(b.id));
  });
  for (let round_ = 0; round_ < 6 && out.length < HOW_MANY_BRIDGES; round_++)
    links.forEach(({ a, b }, i) => {
      if (out.length >= HOW_MANY_BRIDGES || dice(i * 1.1 + round_ * 7) > 0.45) return;
      build(a, b, 9000 + i + round_ * 3000, dice(i + round_ * 0.3) < 0.8);
    });
  // Last: no tower people can stand on is left alone, at high tide as well as low (section 18.4; audit A4 and A5). A
  // tower counts if it has a terrace above the night's tide. Islands are found over decks that stay dry at high tide;
  // each is joined to the one the skull's spire is on by its nearest links, dry if it can be, else any.
  const spire = ROCKS.find((k) => k.why === "carries the Skull")!.id;
  const deckLow = (br: Bridge) => Math.min(br.from.at[1], br.to.at[1]) - Math.max(0, br.sag);
  const stands = ROCKS.filter((k) => k.bodies.some((b) => walkable(b) && b.top > MIDNIGHT + 1)).map((k) => k.id);
  const wetDone = new Set<string>();
  for (let pass = 0; pass < 12; pass++) {
    const up = new Map<string, string>();
    const top = (x: string): string => (up.has(x) ? top(up.get(x)!) : x);
    for (const br of out) if (deckLow(br) >= MIDNIGHT + 1 && top(br.from.rock) !== top(br.to.rock)) up.set(top(br.from.rock), top(br.to.rock));
    for (const s of [WING_BONE, JAW_BONE]) if (top(s.rocks[0]) !== top(s.rocks[1])) up.set(top(s.rocks[0]), top(s.rocks[1]));
    const main = top(spire);
    const alone = new Set(stands.filter((id) => top(id) !== main).map(top));
    if (!alone.size) break;
    let joined = false;
    for (const island of alone) {
      // its own links to the main network, nearest first; then to another island, which may be joined in turn (since
      // A17 made long flat climbs spans, some clusters reach the main network only through a neighbour)
      const out_ = (ta: string, tb: string) => (ta === island && tb !== island) || (tb === island && ta !== island);
      const toMain = (ta: string, tb: string) => ta === main || tb === main;
      const tries = [...links.entries()]
        .filter(([, { a, b }]) => out_(top(a.id), top(b.id)))
        .sort(([i, p], [j, q]) => Number(toMain(top(q.a.id), top(q.b.id))) - Number(toMain(top(p.a.id), top(p.b.id))) || i - j)
        .slice(0, 24);
      // dry if it can be; else, once per island, any deck (before, 27 Dec: "any" waited for a pass that never came,
      // audit A4)
      let ok = tries.some(([i, { a, b }]) => build(a, b, 20000 + i + pass * 977, true));
      if (!ok && ![...wetDone].some((id) => top(id) === island)) {
        ok = tries.some(([i, { a, b }]) => build(a, b, 30000 + i + pass * 977, false));
        for (const id of stands) if (top(id) === island) wetDone.add(id);
      }
      joined ||= ok;
    }
    if (!joined) break;
  }
  // An island no bridge can join (every link too long or too steep: on 27 Dec three tall tables whose only terraces
  // lie 60 to 100 above their neighbours', and two low drums among tall towers) keeps no bridges: a road that leads to
  // nowhere else is not a road. Their towers stand without a street, like the other low ones. (Their ropes stay in the
  // clearance list, so later ropes keep clear of some empty air.)
  const up = new Map<string, string>();
  const top = (x: string): string => (up.has(x) ? top(up.get(x)!) : x);
  for (const br of out) if (top(br.from.rock) !== top(br.to.rock)) up.set(top(br.from.rock), top(br.to.rock));
  for (const s of [WING_BONE, JAW_BONE]) if (top(s.rocks[0]) !== top(s.rocks[1])) up.set(top(s.rocks[0]), top(s.rocks[1]));
  const main = top(spire);
  // An end set where the crown is said to be but beside the rock (a crown that falls away under the rim: bridge-440 and
  // bridge-552 at table-156, 2.3 and 4.3 off it, found by section 18's check, 28 Dec): moved to the nearest landing of
  // the same mass that lies on it.
  const kept = out.filter((br) => top(br.from.rock) === main);
  for (const br of kept)
    for (const [e, o] of [[br.from, br.to], [br.to, br.from]] as const) {
      const k = ROCKS.find((r) => r.id === e.rock)!;
      if (gap(k.bodies[e.body], e.at) <= 1) continue;
      const on = landings(k, e.body, o.at).filter((c) => gap(k.bodies[e.body], c.at) <= 0.3).sort((x, y) => far(x.at, e.at) - far(y.at, e.at))[0];
      if (on) Object.assign(e, { a: on.a, at: on.at });
    }
  return kept;
})();
/** For checks: how far a point of a body's surface lies from a place. */
export const offBody = (e: { rock: string; body: number }, p: P3) => gap(ROCKS.find((k) => k.id === e.rock)!.bodies[e.body], p);
export { clamp, edge, type Body };
