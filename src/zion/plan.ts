/**
 * Where everything stands: the 36 skins, the 340 rocks round them, and which rock holds what. Numbers only, all from
 * constants and `dice`, in the order of who may claim room first (the city's design).
 */
import { clamp, cos, dice, far, mix, noise, sin, smooth, TAU, wrap, type P3, type XZ } from "./base";
import { BONES, bone, CLAW_TOWER, HEAD, JAW, PILLARS, ROW_AT, WING } from "./guest";
import { SPIRE_TOP, skullSpire } from "./spire";
import { mass, on, setUnder, stack, type Recipe } from "./stack";
import { BAKED_ROCKS } from "./bake";
import { unpole } from "./unpole";
import {
  at,
  DEEP,
  edge,
  gap,
  home,
  place,
  reach,
  shape,
  type Body,
  type Family,
} from "./stone";

/** Half the length and half the depth of the city. */
export const WIDE = 720,
  DEPTH = 500;
/** How high rock goes there: low towards the eye, high behind, so that one row shows over the other. */
export const tall = (x: number, z: number) => {
  const back = smooth(DEPTH, -DEPTH * 0.95, z);
  const out = Math.hypot(x / WIDE, z / DEPTH);
  return (112 + 268 * back) * (1 - 0.42 * smooth(0.55, 1.05, out));
};

// ── skins ────────────────────────────────────────────────────────────
export type Use = "trade" | "theatre" | "healing" | "law" | "food" | "flyers" | "children" | "work" | "rest";
export interface Skin {
  id: string;
  n: number;
  /** the dragon who wore it */
  name: string;
  use: Use;
  x: number;
  z: number;
  y: number;
  /** half its length along the spine and half its width */
  a: number;
  b: number;
  /** which way the spine lies */
  face: number;
  seed: number;
}
const GREAT: [string, string, Use, number, number, number, number, number, number][] = [
  // id, name, use, x, z, y, half length, half width, way
  ["vermeil", "Old Vermeil", "trade", 212, 128, 112, 80, 68, 1.35],
  ["bellyful", "Bellyful", "food", -318, 172, 104, 60, 52, 0.3],
  ["cousin", "Third Cousin", "theatre", 92, 300, 84, 64, 50, 1.7],
  ["asa", "The Widow Asa", "law", 262, -188, 196, 56, 50, 0.9],
  ["hush", "The Hush", "healing", -468, -30, 142, 52, 45, 0.1],
  ["apron", "The Apron", "flyers", 462, 4, 158, 68, 54, 0.5],
  ["thunder", "Little Thunder", "children", -196, 338, 82, 36, 31, 1.2],
];
/** 29 more, each named after whoever wore it. */
const OTHERS: [string, Use][] = [
  ["Uncle Brack", "work"], ["Sallowmere", "trade"], ["The Late Orrin", "rest"], ["Pepper", "food"],
  ["Madam Husk", "trade"], ["Longshanks", "work"], ["Ninefold Ida", "rest"], ["Grumbledown", "work"],
  ["The Twins", "theatre"], ["Marrow", "work"], ["Aunt Sirocco", "trade"], ["Tatterjack", "rest"],
  ["Slow Bertrand", "food"], ["The Quarrelsome Ode", "theatre"], ["Whistling Nan", "work"], ["Cinnabar", "trade"],
  ["Halfmoon", "healing"], ["Old Nobody", "rest"], ["Tamsin the Broad", "work"], ["The Duke of Drizzle", "rest"],
  ["Farthing", "trade"], ["Bask", "rest"], ["Hollyhock", "healing"], ["The Unpaid Debt", "law"],
  ["Mumbling Per", "work"], ["Skylark", "flyers"], ["Doublechin", "food"], ["Vesper", "rest"], ["Threadbare", "work"],
];
/** From the Guest, seen from above. */
// The bones above the sand with the box each covers seen from above: one outside the box by more than `r` is farther than
// `r` (the skins' places try thousands of points against all of them: 1.5 s at import, 28 Dec).
const HIGH_BONES = BONES.filter((b) => Math.max(b.a[1], b.b[1]) >= -30).map((b) => ({
  b,
  x0: Math.min(b.a[0], b.b[0]) - b.r,
  x1: Math.max(b.a[0], b.b[0]) + b.r,
  z0: Math.min(b.a[2], b.b[2]) - b.r,
  z1: Math.max(b.a[2], b.b[2]) + b.r,
}));
const guestAt = (x: number, z: number, r: number) => {
  for (const { b, x0, x1, z0, z1 } of HIGH_BONES) {
    if (x < x0 - r || x > x1 + r || z < z0 - r || z > z1 + r) continue;
    const dx = b.b[0] - b.a[0];
    const dz = b.b[2] - b.a[2];
    const l = dx * dx + dz * dz;
    const t = l ? clamp(((x - b.a[0]) * dx + (z - b.a[2]) * dz) / l) : 0;
    if (Math.hypot(b.a[0] + dx * t - x, b.a[2] + dz * t - z) < r + b.r) return true;
  }
  return Math.hypot(x - HEAD[0], z - HEAD[2]) < r + 84;
};
/** Kept empty: here one fell. */
export const FELL = { x: -92, z: 176, r: 30 };

export const SKINS: Skin[] = (() => {
  const out: Skin[] = GREAT.map(([id, name, use, x, z, y, a, b, face], n) => ({
    ...{ id, name, use, x, z, y, a, b, face, n, seed: n * 13 + 5 },
  }));
  for (let i = 0; i < OTHERS.length; i++) {
    const [name, use] = OTHERS[i];
    const seed = 100 + i * 13;
    // Large ones first, or no room is left for them.
    const a = mix(50, 20.5, Math.pow(i / 28, 0.7));
    const b = a * mix(0.76, 0.98, dice(seed + 1));
    let best: { x: number; z: number; far: number } | null = null;
    for (let k = 0; k < 900; k++) {
      const q = dice(seed * 3 + k * 1.7) * TAU;
      const o = Math.sqrt(dice(seed * 5 + k * 2.3)) * 0.9;
      const [x, z] = [sin(q) * o * WIDE, cos(q) * o * DEPTH];
      if (guestAt(x, z, a + 20)) continue;
      if (Math.hypot(x - FELL.x, z - FELL.z) < a + FELL.r + 22) continue;
      const near = Math.min(...out.map((s) => Math.hypot(s.x - x, s.z - z) - s.a - a));
      if (near < 34) continue;
      // Neither far out nor in a heap: a third of the tries is enough to choose from.
      const cost = Math.abs(near - 46) + o * 20;
      if (!best || cost < best.far) best = { x, z, far: cost };
      if (k > 300 && best) break;
    }
    if (!best) throw new Error(`no room for ${name}`);
    const { x, z } = best;
    out.push({
      ...{ id: name.toLowerCase().replace(/[^a-z]+/g, "-"), n: out.length, name, use, x, z, a, b, seed },
      y: Math.max(66, tall(x, z) * mix(0.42, 0.68, dice(seed + 2))),
      face: dice(seed + 3) * Math.PI,
    });
  }
  return out;
})();
/** The outline of a hide: long, with a wavy rim that is drawn in between the places where it is pulled. */
export const rimOf = (s: Skin, q: number) => {
  const [c, d] = [cos(q) / s.a, sin(q) / s.b];
  const wave = 1 - 0.035 + 0.035 * cos(q * 2 + s.seed) + 0.025 * sin(q * 3 + s.seed * 2);
  return wave / Math.hypot(c, d);
};
/** A point on a skin: `q` round it from the spine, `k` from 0 in the middle to 1 at the rim. */
export const onSkin = (s: Skin, q: number, k: number): P3 => {
  const r = rimOf(s, q) * k;
  const w = q + s.face;
  return [s.x + cos(w) * r, s.y - dipOf(s) * (1 - k * k), s.z + sin(w) * r];
};
/** A hide hangs a little in its middle, whatever the Tuners say. */
export const dipOf = (s: Skin) => 0.02 * (s.a + s.b);
/** Where a point is on a skin: `q`, `k`, and how high the hide is there. */
export const fromSkin = (s: Skin, x: number, z: number) => {
  const q = Math.atan2(z - s.z, x - s.x) - s.face;
  const k = Math.hypot(x - s.x, z - s.z) / rimOf(s, q);
  return { q, k, y: s.y - dipOf(s) * (1 - Math.min(1, k) ** 2) };
};

// ── rocks ────────────────────────────────────────────────────────────
export interface Rock {
  id: string;
  fam: Family;
  /** its masses, the lowest first; what stands on another is set off it */
  bodies: Body[];
  /** which of them carries the crown people live on */
  crown: number;
  x: number;
  z: number;
  reach: number;
  top: number;
  name?: string;
  /** what a Leaner rests on, by id; what a Nod stands on is its own first body */
  on?: string[];
  why: string;
}
export const ROCKS: Rock[] = [];
export const ROCK: Record<string, Rock> = {};
const CELL = 90;
const cells = new Map<string, Rock[]>();
const keyOf = (x: number, z: number) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
export const near = (x: number, z: number, r: number): Rock[] => {
  const n = Math.ceil((r + 60) / CELL);
  const [i, j] = [Math.floor(x / CELL), Math.floor(z / CELL)];
  const out: Rock[] = [];
  for (let a = -n; a <= n; a++)
    for (let b = -n; b <= n; b++)
      for (const k of cells.get(`${i + a},${j + b}`) ?? [])
        if (Math.hypot(k.x - x, k.z - z) < r + k.reach) out.push(k);
  return out;
};
const put = (fam: Family, bodies: Body[], x: number, z: number, wide: number, why: string, name?: string, crown?: Body): Rock => {
  const top = Math.max(...bodies.map((b) => b.top));
  const k: Rock = {
    ...{ id: `${fam}-${ROCKS.length + 1}`, fam, bodies, x, z, reach: wide, why },
    crown: crown ? bodies.indexOf(crown) : bodies.findIndex((b) => b.top === top),
    top,
    ...(name && { name }),
  };
  ROCKS.push(k);
  ROCK[k.id] = k;
  const key = keyOf(x, z);
  cells.set(key, [...(cells.get(key) ?? []), k]);
  return k;
};
/** Is there room for something round? `under` is how high it is: what is lower than a skin may stand below it. */
const free = (x: number, z: number, r: number, top: number, room = 4) => {
  if (Math.hypot(x - FELL.x, z - FELL.z) < r + FELL.r) return false;
  if (guestAt(x, z, r + 1.5)) return false;
  for (const s of SKINS) {
    const d = Math.hypot(s.x - x, s.z - z);
    if (d > s.a + r + 5) continue;
    if (top < s.y - 22) continue;
    if (d - r - rimOf(s, Math.atan2(z - s.z, x - s.x) - s.face) < 3.5) return false;
  }
  return near(x, z, r + room).length === 0;
};
let count = 7;
const seedOf = () => (count += 1.618);

/** What kind of stack a rock of a family is. Drums are where most of the city lives: broad and terraced. */
const RECIPES_OF: Record<"drum" | "table" | "needle" | "nod", Recipe[]> = {
  drum: ["terraced", "hoodoo", "capped", "terraced", "stubs", "hoodoo", "terraced", "capped"],
  table: ["mushroom", "ball", "mushroom"],
  needle: ["castle", "fin", "stubs", "wall", "castle", "fin"],
  nod: ["point", "wedge", "balanced"],
};
/** About how far out a stack of a kind reaches, as a share of its `r`, for asking quickly whether it has room. */
const BROAD: Record<Recipe, number> = {
  castle: 2.1, fin: 1.7, capped: 1.45, balanced: 1.5, point: 1.4, wedge: 1.35, hoodoo: 1.4, mushroom: 1.5, wall: 2.2, stubs: 1.75, ball: 1.55, terraced: 1.45,
};
const recipeFor = (fam: keyof typeof RECIPES_OF, seed: number) => RECIPES_OF[fam][Math.floor(dice(seed * 0.37 + 1.1) * RECIPES_OF[fam].length)];
/** A tower of a family as a stack: its masses, the one with its crown, and how far out it reaches. */
const tower = (fam: keyof typeof RECIPES_OF, seed: number, x: number, z: number, r: number, top: number, recipe?: Recipe) => {
  const st = stack(recipe ?? recipeFor(fam, seed), seed, x, z, r, top);
  // People live on its crown: broad enough to land a bridge on, and not too steep.
  st.crown.r = Math.max(st.crown.r, 3.6);
  if (st.crown.crown) st.crown.crown.slope = Math.min(st.crown.crown.slope, 0.45);
  return { masses: st.masses, crown: st.crown, wide: spread(st.masses, x, z) };
};
/** The crown mass of a stack made to end at a height exactly, for what must rest on it. */
const capAt = (crown: Body, top: number) => {
  crown.top = Math.max(crown.lo + 3, top);
  crown.crown = { dome: 0, slope: 0.03, to: 0, rag: 0.08 };
};
/** One body of the old kind, weathered like the stacks: lumps, broken faces, its own beds and tone. */
const weather = (b: Body, seed: number) => {
  b.lumps = { amp: 0.14 + dice(seed + 0.5) * 0.08, size: Math.max(3, Math.min(16, b.r * 0.45)) };
  // Few beds stand out; flat faces and a lopsided side, as on the stacks, so no tower is a pile of even rings.
  b.ledges = 0.55;
  b.cracks = 0.5;
  b.planes = [0, 1].map((i) => ({ a: dice(seed + 20 + i) * TAU, at: 0.72 + dice(seed + 22 + i) * 0.16, lo: -40, hi: b.top + 5 }));
  b.skews = [{ a: dice(seed + 25) * TAU, wide: 1.3, by: [[0, 1], [0.5, 1.25], [1, 1]] }];
  b.shelves = [0, 1, 2].map((i) => ({ y: b.top * (0.3 + 0.22 * i + 0.1 * dice(seed + 30 + i)), thick: 1.4 + dice(seed + 33 + i) * 2, out: 0.6 + dice(seed + 36 + i) ** 1.5 * 3 }));
  b.facets = { r: Array.from({ length: 7 }, (_, i) => 0.7 + dice(seed + i * 1.3) * 0.36), at: dice(seed + 9) * TAU, twist: 0, k: 0.45 };
  const q = dice(seed + 4.4);
  b.bands = { k: 0.8 + dice(seed + 2) * 0.4, at: -20 + dice(seed + 3) * 40, tone: q < 0.35 ? 0 : q < 0.6 ? 1 : q < 0.72 ? 2 : q < 0.82 ? 4 : 6, show: 0.35 };
  b.crown = { dome: 0.04, slope: dice(seed + 5) * 0.2, to: dice(seed + 6) * TAU, rag: 0.12 };
  b.street = undefined;
  return b;
};

// From the bake when there is one (bake.ts, baked-plan.json): the rocks as they were worked out, registered as put()
// registers them; the sections below then make none. tests/zion-bake.test.ts checks the bake against a fresh plan.
if (BAKED_ROCKS)
  for (const k of BAKED_ROCKS as (Rock & { unders?: number[] })[]) {
    // which mass each stands on, as stacking recorded it (stack.ts underOf), then the rock as it was
    k.unders?.forEach((u, i) => u >= 0 && setUnder(k.bodies[i], k.bodies[u]));
    delete k.unders;
    ROCKS.push(k);
    ROCK[k.id] = k;
    const key = keyOf(k.x, k.z);
    cells.set(key, [...(cells.get(key) ?? []), k]);
  }
// 1. What holds the Guest's bones. The people put them where rock could take them.
if (!BAKED_ROCKS) {
  const spire = skullSpire();
  put("drum", spire, HEAD[0], HEAD[2], spread(spire, HEAD[0], HEAD[2]), "carries the Skull", "Headstone", spire[SPIRE_TOP]);
  for (const [i, p] of PILLARS.entries()) {
    const [x, , z] = bone(p.back, p.side * ROW_AT, 0);
    const t = tower(i % 3 ? "needle" : "drum", 60 + i * 2.7, x, z, 13 + dice(i + 3) * 3, p.top, i % 2 ? "hoodoo" : "terraced");
    // A pillar carries a rib: its crown is a broad flat mass at the rib's foot.
    capAt(t.crown, p.top);
    put("drum", t.masses, x, z, t.wide, "carries the Ribs", undefined, t.crown);
  }
  // The claw's tower: a broad base, and a drum the forefoot wraps, as tall as the toes are long.
  {
    const { at: c, r, top } = CLAW_TOWER;
    const base = mass("bulge", 77, c[0], c[2], r * 1.55, DEEP, top - 68);
    const drum = on(base, "drum", 78, r, 70, 0, 0.05, 0, 1);
    drum.prof = [[0, 1.08], [0.5, 1], [0.85, 1], [1, 0.97]];
    drum.lumps = { amp: 0.06, size: 6 };
    capAt(drum, top);
    put("drum", [base, drum], c[0], c[2], spread([base, drum], c[0], c[2]), "what the claw grips", "Fistful", drum);
  }
  // Where the wing bone and the lower jaw rest: a tower at each end, its crown at the bridge's height.
  for (const [ends, h, why, seed] of [[WING, WING.top, "carries the wing bone", 120], [JAW, JAW.top, "carries the lower jaw", 140]] as const)
    for (const [n, p] of [ends.a, ends.b].entries()) {
      const t = tower("drum", seed + n * 3.3, p[0], p[2], 16 + dice(seed + n) * 6, h + 2, "terraced");
      capAt(t.crown, h);
      put("drum", t.masses, p[0], p[2], t.wide, why, undefined, t.crown);
    }
}

// 2. Leaners: one leans, and the other is turned until they touch.
/** The least room between two bodies: from the points of one that face the other. */
export const between = (a: Body, b: Body) => {
  let least = Infinity;
  for (const [p, q] of [[a, b], [b, a]] as const) {
    const way = Math.atan2(q.x - p.x, q.z - p.z);
    for (let y = p.top; y > 0; y -= 3)
      for (let i = -7; i <= 7; i++) least = Math.min(least, gap(q, at(p, way + i * 0.2, y)));
  }
  return least;
};
const lean = (b: Body, onto: Body, most = 0.62): boolean => {
  const a = Math.atan2(onto.x - b.x, onto.z - b.z);
  b.tilt = { a, by: 0.02, y: -60 };
  // Too near to have fallen at all: its foot stands a little farther off.
  for (let i = 0; between(b, onto) < 0.6; i++) {
    if (i > 30) return false;
    b.x -= sin(a) * b.r * 0.08;
    b.z -= cos(a) * b.r * 0.08;
  }
  let [lo, hi] = [0.02, 0.02];
  while (between(b, onto) > -0.4) {
    lo = hi;
    hi += 0.03;
    b.tilt.by = hi;
    if (hi > most) return false;
  }
  for (let i = 0; i < 14; i++) {
    const m = (lo + hi) / 2;
    b.tilt.by = m;
    if (between(b, onto) > -0.4) lo = m;
    else hi = m;
  }
  b.tilt.by = hi;
  return true;
};
/** How far out a tilted or bent body gets, from a point, over the fog. */
function spread(bodies: Body[], x: number, z: number) {
  let m = 0;
  for (const b of bodies)
    for (let y = -20; y <= b.top; y += 12)
      for (let i = 0; i < 12; i++) {
        const p = at(b, (i / 12) * TAU, y);
        m = Math.max(m, Math.hypot(p[0] - x, p[2] - z));
      }
  return m + 1.5;
}
/** Move a stack made at 0,0 to its place. */
const moveTo = (masses: Body[], x: number, z: number) => {
  for (const b of masses) (b.x += x), (b.z += z);
  return masses;
};
const seek = (seed: number, r: number, top: (x: number, z: number) => number, want?: XZ, room = 5): XZ | null => {
  for (let k = 0; k < 700; k++) {
    const q = dice(seed + k * 1.3) * TAU;
    const o = want ? k * 0.35 : Math.sqrt(dice(seed * 2 + k * 2.9)) * 0.98;
    const [x, z] = want
      ? [want[0] + sin(q) * o, want[1] + cos(q) * o]
      : [sin(q) * o * WIDE, cos(q) * o * DEPTH];
    if (Math.hypot(x / WIDE, z / DEPTH) < 1 && free(x, z, r, top(x, z), room)) return [x, z];
  }
  return null;
};
if (!BAKED_ROCKS) {
  const NAMED: Record<number, [string, XZ]> = { 0: ["The Argument", [-128, 262]] };
  for (let i = 0; i < 14; i++) {
    const seed = 300 + i * 11;
    const three = i === 5 || i === 9;
    const r = i === 0 ? 19 : span2(seed, 9, 16);
    const wide = r * (three ? 3.6 : 3);
    const spot = seek(seed, wide, tall, NAMED[i]?.[1]);
    if (!spot) throw new Error(`no room for leaners ${i}`);
    const [x, z] = spot;
    // lower than they were (0.55 to 0.85 of the height there): from afar they read as pegs (lead's review 27 Dec)
    const high = Math.max(72, tall(x, z) * mix(0.4, 0.66, dice(seed + 1)));
    const way = i === 0 ? 1.35 : dice(seed + 2) * TAU;
    const off = r * (1.75 + dice(seed + 3) * 0.3);
    const legs = [0, 1, ...(three ? [2] : [])].map((n) => {
      const q = way + (three ? (n * TAU) / 3 : n * Math.PI);
      const h = high * (n === 0 ? 1 : i === 0 ? 0.97 : mix(0.62, 0.95, dice(seed + n + 5)));
      const b = shape(dice(seed + n) < 0.7 ? "drum" : "table", seed + n * 2.2, x + sin(q) * off, z + cos(q) * off, r * mix(0.85, 1.08, dice(seed + n + 8)), h);
      // each leg its own outline: a spreading foot, a waist, a brow
      b.prof = outline(seed + n * 2.2);
      return weather(b, seed + n * 2.2);
    });
    // The first fell a little way, the others until they were caught.
    legs[0].tilt = { a: Math.atan2(legs[1].x - legs[0].x, legs[1].z - legs[0].z), by: i === 0 ? 0.14 : mix(0.04, 0.12, dice(seed + 4)), y: -60 };
    if (three) legs[0].tilt.a = Math.atan2(x - legs[0].x, z - legs[0].z);
    for (const b of legs.slice(1)) if (!lean(b, legs[0])) throw new Error(`leaner ${i} never touched`);
    const made = legs.map((b, n) => put("leaner", [b, foot(b.x, b.z, b.r, b.top, seed + n * 3.1 + 0.5)], b.x, b.z, spread([b], b.x, b.z), "fell, and was caught", i === 0 ? `The Argument, ${n ? "her" : "his"} half` : undefined));
    made[0].on = [made[1].id];
    for (const m of made.slice(1)) m.on = [made[0].id];
  }
}
function span2(n: number, a: number, b: number) {
  return mix(a, b, dice(n));
}
/**
 * A spreading foot of fallen stone round the base of a tower of the old kind (a Leaner's leg, an arch, a split
 * pillar), as in the user's pictures 1a, 1b, 1c and 1k: wide, low, rough, beside the tower and not part of its street
 * (`aside`). From afar a tower is then a cone with a stack rising out of it, not a peg (lead's review 27 Dec 12:15).
 */
function foot(x: number, z: number, r: number, top: number, seed: number): Body {
  const b = mass("cone", seed, x, z, r * mix(1.6, 2.3, dice(seed + 0.3)), DEEP, clamp(top * mix(0.22, 0.38, dice(seed + 0.6)), 34, 78));
  b.aside = true;
  return b;
}
/** An outline of its own for a single tower: a spreading foot, a waist, and a brow or a cap wider than the waist. */
function outline(seed: number): [number, number][] {
  const d = (n: number) => dice(seed * 1.9 + n);
  const waist = mix(0.62, 0.86, d(1));
  const brow = mix(0.98, 1.3, d(2));
  return [[0, mix(1.2, 1.45, d(3))], [mix(0.12, 0.25, d(4)), 1.02], [mix(0.4, 0.62, d(5)), waist], [mix(0.72, 0.86, d(6)), brow], [1, brow * mix(0.82, 0.97, d(7))]];
}

// 3. The Nods. The largest gets its room before the skins are held.
const standNod = (i: number) => {
  const seed = 700 + i * 7;
  const great = i === 0;
  let r = great ? 31 : span2(seed, 9, 19);
  let spot: XZ | null = null;
  for (let k = 0; k < 6 && !spot; k++) {
    spot = seek(seed + k * 0.77, r * 1.35, tall, great ? [-14, 178] : undefined, 5);
    if (!spot && !great) r *= 0.86;
  }
  if (!spot) throw new Error(`no room for nod ${i}`);
  const [x, z] = spot;
  const env = tall(x, z);
  const high = great ? 56 : r * mix(1.5, 2.1, dice(seed + 1));
  const base = great ? 84 : Math.max(66, env * mix(0.4, 0.75, dice(seed + 2)));
  const t = tower("nod", seed, x, z, r, base + high, great ? "point" : undefined);
  put("nod", t.masses, x, z, t.wide, "nods", great ? "The Hesitation" : undefined, t.crown);
};
if (!BAKED_ROCKS) standNod(0);

// 4. The broken ones: arches, split pillars, hollow shells with the sky inside.
if (!BAKED_ROCKS) for (let i = 0; i < 40; i++) {
  const seed = 900 + i * 5.3;
  const kind = i < 17 ? "arch" : i < 30 ? "split" : "shell";
  let r = kind === "arch" ? span2(seed, 7, 12) : kind === "split" ? span2(seed, 11, 20) : span2(seed, 5, 7);
  const w1 = kind === "arch" ? span2(seed + 1, 2.4, 3.2) : kind === "split" ? 1.2 : 2.7;
  let spot: XZ | null = null;
  for (let k = 0; k < 8 && !spot; k++) {
    spot = seek(seed + k * 0.77, r * (w1 + 1.15), tall);
    if (!spot) r *= 0.88;
  }
  const wide = r * w1;
  if (!spot) throw new Error(`no room for broken ${i}`);
  const [x, z] = spot;
  // arches lower and thicker than they were (to 0.9 of the height there, legs 7 to 12): they read as pegs from afar
  const top = Math.max(60, tall(x, z) * (kind === "arch" ? mix(0.3, 0.56, dice(seed + 2)) : mix(0.42, 0.9, dice(seed + 2))));
  if (kind === "arch") r *= 1.22;
  const way = dice(seed + 3) * TAU;
  const bodies: Body[] = [];
  if (kind === "arch")
    for (const n of [0, 1]) {
      const q = way + n * Math.PI;
      const b = shape("drum", seed + n * 0.9, x + sin(q) * wide * 0.8, z + cos(q) * wide * 0.8, r, n ? top - 0.6 : top);
      b.prof = [[0, 1.1], [0.45, 0.82], [0.75, 0.95], [0.92, 1.25], [1, 1.2]];
      b.bend = { a: q + Math.PI, by: wide * 0.8 - r * 0.55, pow: 4.2 };
      b.street!.wide = 1.6;
      bodies.push(b);
    }
  else if (kind === "split")
    for (const n of [0, 1]) {
      const q = way + n * Math.PI;
      const open = 1.6 + dice(seed + 7) * 2;
      const b = shape("drum", seed + n * 0.9, x + sin(q) * (open + r * 0.12), z + cos(q) * (open + r * 0.12), r, top * (n ? mix(0.62, 0.95, dice(seed + 5)) : 1));
      b.cut = { a: q + Math.PI, at: r * 0.12 + 0.2 };
      b.street!.wide = Math.min(2.2, b.street!.wide);
      bodies.push(b);
    }
  else {
    const legs = 5 + Math.floor(dice(seed + 6) * 2);
    for (let n = 0; n < legs; n++) {
      const q = way + (n / legs) * TAU + (dice(seed + n) - 0.5) * 0.3;
      const o = wide * 0.86;
      const b = shape("needle", seed + n * 0.9, x + sin(q) * o, z + cos(q) * o, r * mix(0.8, 1.15, dice(seed + n + 9)), top * (n ? mix(0.9, 0.985, dice(seed + n + 3)) : 1));
      b.prof = [[0, 1.05], [0.4, 0.7], [0.7, 0.75], [0.9, 1.15], [1, 1.05]];
      b.bend = { a: q + Math.PI, by: o - r * 0.62, pow: 3.4 };
      bodies.push(b);
    }
  }
  bodies.forEach((b, n) => weather(b, seed + n * 0.9));
  // fallen stone round the foot of arches and split pillars (a hollow shell keeps its ring of legs clear)
  if (kind !== "shell") bodies.push(foot(x, z, kind === "arch" ? wide * 0.85 : r * 1.2, top, seed + 0.45));
  put("broken", bodies, x, z, spread(bodies, x, z), kind);
}

// 5. The other Nods.
if (!BAKED_ROCKS) for (let i = 1; i < 22; i++) standNod(i);

// 6. Rock for every skin to hang from: no side of it may be left without.
export const AROUND = 1.02;
if (!BAKED_ROCKS) for (const s of SKINS) {
  const from = (q: number) => rimOf(s, q);
  const held = (): number[] =>
    near(s.x, s.z, s.a + 46)
      .filter((k) => k.fam !== "nod" && k.top > s.y + 9)
      .map((k) => Math.atan2(k.z - s.z, k.x - s.x) - s.face);
  for (let n = 0; n < 14; n++) {
    const qs = held().map((q) => wrap(q)).sort((a, b) => a - b);
    // The widest side without rock gets one, in its middle.
    let [wide, mid] = [TAU, dice(s.seed) * TAU];
    qs.forEach((q, i) => {
      const next = i + 1 < qs.length ? qs[i + 1] : qs[0] + TAU;
      if (i === 0) wide = 0;
      if (next - q > wide) [wide, mid] = [next - q, (q + next) / 2];
    });
    if (qs.length === 1) mid = qs[0] + Math.PI;
    if (wide < AROUND) break;
    let done = false;
    for (let k = 0; k < 60 && !done; k++) {
      const seed = seedOf();
      const q = mid + (dice(seed) - 0.5) * wide * 0.5 * Math.min(1, k / 12);
      const big = dice(seed + 1);
      const fam: Family = big < 0.6 ? "drum" : big < 0.8 ? "table" : "needle";
      const r0 = (fam === "drum" ? span2(seed + 2, 11, 25) : fam === "table" ? span2(seed + 2, 10, 18) : span2(seed + 2, 6, 9.5)) * (k > 25 ? 0.6 : 1);
      const w = q + s.face;
      const env = tall(s.x + cos(w) * s.a, s.z + sin(w) * s.a);
      // A thin one rises only a little over the skin it holds; broad ones may tower.
      const top0 = fam === "needle" ? s.y + 14 + dice(seed + 3) * 22 : Math.max(s.y + 24 + dice(seed + 3) * 40, env * mix(0.6, 1.02, dice(seed + 4)));
      // No pegs in the middle of the city either (lead's review 27 Dec): at most 7.5 times as tall as broad (10 for a
      // needle), but never under 40 over its skin: made shorter, not broader (broader ones found no room and left The
      // Widow Asa without cables, audit A2).
      const k7 = fam === "needle" ? 10 : 7.5;
      const top = Math.min(top0, Math.max(s.y + 40, r0 * k7));
      const r = r0;
      const guess = r * BROAD[recipeFor(fam as "drum", seed)];
      const d0 = from(q) + guess + 5 + dice(seed + 5) * 6 + k * 0.45;
      if (!free(s.x + cos(w) * d0, s.z + sin(w) * d0, guess * 0.85, top, 3)) continue;
      const tw = tower(fam as "drum" | "table" | "needle", seed, 0, 0, r, Math.min(380, top));
      const R = tw.wide;
      const d = from(q) + R + 5 + dice(seed + 5) * 6 + k * 0.45;
      const [x, z] = [s.x + cos(w) * d, s.z + sin(w) * d];
      if (!free(x, z, R, top, 3)) continue;
      put(fam, moveTo(tw.masses, x, z), x, z, R, `holds ${s.name}`, undefined, tw.crown);
      done = true;
    }
    if (!done) break;
  }
}

// 7. All the rest, until there are 340. Grandmother's Tooth first.
export const HOW_MANY = 340;
if (!BAKED_ROCKS) {
  const spot = seek(1300, 17, () => 170, [372, 236]);
  if (!spot) throw new Error("no room for the tooth");
  const b = shape("needle", 1300, spot[0], spot[1], 15, 172);
  b.prof = [[0, 1.0], [0.3, 0.86], [0.62, 0.98], [0.86, 0.92], [1, 0.5]];
  b.lobes = [[2, 0.16, 0.4], [4, 0.06, 1]];
  b.rough = 0.7;
  weather(b, 1300);
  put("needle", [b], ...spot, reach(b), "a tooth", "Grandmother's Tooth");
}
let great = 0;
if (!BAKED_ROCKS) for (let k = 0; ROCKS.length < HOW_MANY; k++) {
  if (k > 160000) throw new Error(`only ${ROCKS.length} rocks found room`);
  const seed = 1400 + k * 0.731;
  const q = dice(seed) * TAU;
  const o = Math.pow(dice(seed + 1), 0.55);
  const [x, z] = [sin(q) * o * WIDE, cos(q) * o * DEPTH];
  const pick = dice(seed + 2);
  // Broad ones first; the thin ones stand where nothing else would.
  const thin = ROCKS.filter((r) => r.fam === "needle").length < 84;
  const fam: Family = k > 9000 && thin ? "needle" : pick < 0.84 ? "drum" : "table";
  const small = fam === "needle" ? 1 : 1 - 0.6 * Math.min(1, k / 9000);
  const r = (fam === "drum" ? (k < 5000 && great < 18 ? span2(seed + 3, 33, 50) : span2(seed + 3, 15, 27)) : fam === "table" ? span2(seed + 3, 13, 20) : span2(seed + 3, 5.5, 11)) * small;
  const env = tall(x, z);
  const low = dice(seed + 4) < 0.16;
  let top = low ? span2(seed + 5, 40, 64) : Math.max(66, env * (fam === "needle" ? span2(seed + 5, 0.5, 1.0) : span2(seed + 5, 0.42, 0.95)));
  // No pencils: a tower that holds nothing up is at most so many times as tall as it is broad.
  // (lowered 27 Dec from 14, 7 and 9: the field read as pegs from afar)
  const slim = Math.max(40, r * (fam === "needle" ? 10 : fam === "table" ? 6 : 7.5));
  // too slender for the height asked here: a stub, not a pencil
  top = Math.min(top, slim);
  // Groups with wide gaps between them, not an even field: where the gap field is low, most candidates are let go.
  if (noise(x * 0.0055 + 7.3, z * 0.0062 + 1.1, 2.5) < -0.12 && dice(seed + 9.5) < 0.7) continue;
  // First whether there is room at all for a tower of about that breadth, then make it and ask again.
  if (!free(x, z, r * BROAD[recipeFor(fam as "drum", seed)] * 0.85, clamp(top, 40, 380), 4)) continue;
  const tw = tower(fam as "drum" | "table" | "needle", seed, 0, 0, r, clamp(top, 40, 380));
  if (!free(x, z, tw.wide, clamp(top, 40, 380), 4)) continue;
  if (r > 30) great++;
  put(fam, moveTo(tw.masses, x, z), x, z, tw.wide, "stands", undefined, tw.crown);
}
// No poles (audit A10, rules lane): a long even shaft above the fog is flared into a broad foot narrowing upward.
if (!BAKED_ROCKS) unpole(ROCKS, (k) => near(k.x, k.z, (k as Rock).reach + 40));

// ── asking ───────────────────────────────────────────────────────────
/** How far a point is from the nearest rock, and which. */
export const toRock = (p: P3, most = 40, skip?: (k: Rock) => boolean) => {
  let best: { off: number; rock: Rock | null; body: number } = { off: most, rock: null, body: 0 };
  for (const k of near(p[0], p[2], most)) {
    if (skip?.(k)) continue;
    k.bodies.forEach((b, i) => {
      const off = gap(b, p);
      if (off < best.off) best = { off, rock: k, body: i };
    });
  }
  return best;
};
/** Where a line from outside, level, first meets a body: a ring can be set there. */
export const ringOn = (b: Body, from: P3, y: number): { p: P3; a: number; out: P3 } => {
  const q = home(b, [from[0], y, from[2]]);
  const p = at(b, q.a, q.y, edge(b, q.a, q.y));
  const mid = place(b, [0, q.y, 0]);
  const l = far(p, mid) || 1;
  return { p, a: q.a, out: [(p[0] - mid[0]) / l, (p[1] - mid[1]) / l, (p[2] - mid[2]) / l] };
};
