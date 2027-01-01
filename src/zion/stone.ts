/**
 * What the canyon's rock is like, in numbers: one list of layers for all of it, and bodies of rock with one function
 * that says where their surface is. Drawing, ropes, bridges, walkers and checks all ask `edge` and `at`.
 */
import { clamp, cos, dice, mix, noise, sin, smooth, TAU, type P3 } from "./base";

/** Fog at noon, at midnight, and the highest tide ever known (the white line on every tower). */
export const NOON = 0,
  MIDNIGHT = 50,
  MARK = 58;
/** How deep rock is drawn. Nobody ever sees that far down. */
export const DEEP = -92;

export interface Layer {
  y: number;
  high: number;
  /** 0 is soft and worn back, 1 stands out */
  hard: number;
  tone: number;
}
export const LAYERS: Layer[] = (() => {
  const out: Layer[] = [];
  for (let y = DEEP - 40, n = 0; y < 460; n++) {
    // Thick cliffs of one colour, and between them packs of thin beds.
    const pack = dice(Math.floor(n / 4) * 3.1) < 0.45;
    const high = pack ? 3.5 + dice(n + 0.2) * 3.5 : 13 + dice(n + 0.4) * 17;
    // Rust and blood orange everywhere, rose and cream as a line one remembers.
    const q = dice(n * 2.3 + 5);
    const tone = q < 0.24 ? 0 : q < 0.46 ? 1 : q < 0.54 ? 4 : q < 0.68 ? 6 : q < 0.84 ? 2 : 3;
    out.push({ y, high: tone === 3 ? Math.min(high, 8) : high, hard: dice(n * 1.7 + 0.6), tone });
    if (tone === 3) y -= high - Math.min(high, 8);
    y += high;
  }
  return out;
})();
const LOOK = (() => {
  // Which layer is at a height, by the half unit.
  const from = LAYERS[0].y;
  const list: number[] = [];
  let k = 0;
  for (let y = from; y < 459; y += 0.5) {
    while (k < LAYERS.length - 1 && LAYERS[k + 1].y <= y) k++;
    list.push(k);
  }
  return { from, list };
})();
export const layerAt = (y: number) =>
  LOOK.list[clamp(Math.floor((y - LOOK.from) * 2), 0, LOOK.list.length - 1)];
/** The beds aren't level: they tip a little across the canyon. */
export const dip = (x: number, z: number) => 0.022 * x - 0.034 * z + 5 * sin(x * 0.006 + z * 0.009);

export type Family = "needle" | "drum" | "table" | "broken" | "nod" | "leaner";
export interface Street {
  /** how much it climbs in one turn, how wide it is, how much room there is over it */
  pitch: number;
  wide: number;
  high: number;
  /** 1 climbs against the clock seen from above, -1 with it */
  way: 1 | -1;
}
export interface Body {
  x: number;
  z: number;
  r: number;
  lo: number;
  top: number;
  /** where its profile starts to count: 0 for what rises out of the fog, `lo` for what stands on a foot */
  from: number;
  seed: number;
  /** how wide it is at a share of its height, as shares of `r` */
  prof: [number, number][];
  lobes: [number, number, number][];
  /** 0 is round, 1 is a block */
  box: number;
  rough: number;
  bend?: { a: number; by: number; pow: number };
  /** leans towards `a` by so many radians, turned round its axis at height `y` */
  tilt?: { a: number; by: number; y: number };
  /** split along a face that looks to `a`, so far from the axis */
  cut?: { a: number; at: number };
  /** shoulders: over a height, one side of it is worn back to a terrace. So much of the radius is gone, to `wide` on both sides. */
  steps?: { a: number; wide: number; y: number; by: number }[];
  /** a shallow arched hollow in one side */
  hollow?: { a: number; wide: number; lo: number; hi: number; deep: number };
  street?: Street;
  /** a plan broken into flat faces: radii (shares of `r`) at angles evenly round from `at`, turned by `twist` a unit up */
  facets?: { r: number[]; at: number; twist: number; k: number };
  /** beds of its own: a height is read as `y * k + at`, so its beds are thinner or thicker and have other colours */
  bands?: { k: number; at: number; tone?: number; show?: number };
  /** the crown: how much it domes and how far it slopes (shares of `r`), to where it is highest, how ragged its rim is */
  crown?: { dome: number; slope: number; to: number; rag: number };
  /** under a mass that stands on another: how far its sole bulges down, as a share of `r` */
  sole?: number;
  /** weathered lumps and hollows: how far they go in and out (a share of the radius), and how big they are */
  lumps?: { amp: number; size: number };
  /** how far hard beds stand out and soft ones are worn back, and how deep its three chimney cracks are: 1 as before */
  ledges?: number;
  cracks?: number;
  /** deep cracks of its own, through several beds */
  splits?: { a: number; wide: number; deep: number; lo: number; hi: number }[];
  /**
   * One side unlike the other: towards `a`, over `wide` radians, the radius is so many times what it is elsewhere,
   * by height (shares of the mass's height): a bulge, or a side that has broken away.
   */
  skews?: { a: number; wide: number; by: [number, number][] }[];
  /** Flat faces: towards `a`, nothing is farther out than `at` (a share of `r`), from `lo` to `hi`. Sharp corners. */
  planes?: { a: number; at: number; lo: number; hi: number }[];
  /** A few hard beds standing out as thin shelves, each its own depth, and soft ones worn back into notches. */
  shelves?: { y: number; thick: number; out: number }[];
  notches?: { y: number; thick: number; deep: number }[];
  /** it lies beside the tower, not in it: an apron of rubble, a block that fell or leans against the foot */
  aside?: boolean;
}
/** Every height where a mass's outline breaks: drawing puts rows there, so the corners stay sharp. */
export const breaks = (b: Body): number[] => {
  const out: number[] = [];
  for (const s of b.shelves ?? []) out.push(s.y - s.thick / 2 - 0.9, s.y - s.thick / 2 - 0.05, s.y - s.thick / 2 + 0.05, s.y + s.thick / 2 - 0.05, s.y + s.thick / 2 + 0.05);
  for (const n of b.notches ?? []) out.push(n.y - n.thick / 2, n.y, n.y + n.thick / 2);
  for (const p of b.planes ?? []) out.push(p.lo - 0.05, p.lo + 0.05, p.hi - 0.05, p.hi + 0.05);
  return out;
};
const angleOff = (a: number, to: number) => Math.abs(((a - to + Math.PI * 9) % TAU) - Math.PI);
/** The height a body's beds are read at. */
export const bandY = (b: Body, y: number) => (b.bands ? y * b.bands.k + b.bands.at : y + dip(b.x, b.z));
/** A plan of flat faces: how far out it is at an angle, from a polygon of radii evenly round. */
const polygon = (rs: number[], a: number) => {
  const n = rs.length;
  const step = TAU / n;
  const t = (((a % TAU) + TAU) % TAU) / step;
  const i = Math.floor(t) % n;
  const [r0, r1] = [rs[i], rs[(i + 1) % n]];
  const u = (t - Math.floor(t)) * step;
  return (r0 * r1 * sin(step)) / (r0 * sin(u) + r1 * sin(step - u));
};
/** The top of a body at an angle, `f` from 0 in its middle to 1 at its rim. */
export const crownAt = (b: Body, a: number, f: number) => {
  const c = b.crown;
  if (!c) return b.top;
  let y = b.top - (c.slope * b.r * (1 - f * cos(a - c.to))) / 2 + c.dome * b.r * (1 - f * f);
  if (c.rag) {
    const n = sin(a * 3 + b.seed) * 0.5 + sin(a * 7.3 + b.seed * 2.1) * 0.3 + sin(a * 13.1 - b.seed) * 0.2;
    y -= c.rag * b.r * smooth(0.55, 1, f) * Math.max(0, n + 0.15);
  }
  return y;
};

const profile = (b: Body, y: number) => {
  const t = clamp((y - b.from) / (b.top - b.from));
  const p = b.prof;
  let i = 0;
  while (i < p.length - 2 && p[i + 1][0] < t) i++;
  const k = mix(p[i][1], p[i + 1][1], smooth(p[i][0], p[i + 1][0], t));
  // Under the fog everything gets broader, as if it went on for ever.
  return y < b.from && b.from >= 0 && b.lo < 0 ? k * (1 + (b.from - y) * 0.0022) : k;
};
/** The surface without its ledges: what streets are cut from. */
export const plain = (b: Body, a: number, y: number) => {
  let k = 1;
  for (const [n, amp, at] of b.lobes) k += amp * cos(n * a + at + y * 0.004 * n);
  if (b.facets) {
    const f = b.facets;
    k *= mix(1, polygon(f.r, a - f.at - (y - b.lo) * f.twist), f.k);
  }
  if (b.lumps) {
    // Weathered lumps and hollows, big and small, the same all round without a seam.
    const { amp, size } = b.lumps;
    // Long along the beds, short across them.
    const [sx, cz] = [(sin(a) * b.r * 0.75) / size, (cos(a) * b.r * 0.75) / size];
    // Warped, so the lumps never line up into even rows like stacked tyres.
    const v = (y * 1.8) / size + 1.6 * noise(sx * 0.4 + b.seed, (y * 0.35) / size, cz * 0.4);
    k *= 1 + amp * (noise(sx + b.seed * 3.1, v * 1.2, cz) * 0.66 + noise(sx * 2.6, v * 3.1 + b.seed, cz * 2.6) * 0.34);
  }
  if (b.steps)
    for (const s of b.steps) {
      const up = smooth(s.y - 1.2, s.y + 1.2, y);
      if (!up) continue;
      const off = Math.abs(((a - s.a + Math.PI * 9) % TAU) - Math.PI);
      k *= 1 - s.by * up * smooth(s.wide, s.wide * 0.62, off);
    }
  if (b.skews) {
    const t = clamp((y - b.from) / (b.top - b.from));
    for (const s of b.skews) {
      const w = smooth(s.wide, 0, angleOff(a, s.a));
      if (!w) continue;
      let i = 0;
      while (i < s.by.length - 2 && s.by[i + 1][0] < t) i++;
      const f = mix(s.by[i][1], s.by[i + 1][1], smooth(s.by[i][0], s.by[i + 1][0], t));
      k *= mix(1, f, w);
    }
  }
  let r = b.r * profile(b, y) * k;
  if (b.planes)
    for (const p of b.planes) {
      if (y < p.lo || y > p.hi) continue;
      const c = cos(a - p.a);
      if (c > 0.05) r = Math.min(r, (p.at * b.r) / c);
    }
  if (b.box) {
    const q = a + b.seed;
    const e = 1 / Math.pow(Math.abs(cos(q)) ** 5 + Math.abs(sin(q)) ** 5, 0.2);
    r *= mix(1, e * 0.93, b.box);
  }
  if (b.cut) {
    const c = cos(a - b.cut.a);
    if (c > 0.02) r = Math.min(r, b.cut.at / c + 1.2 * sin(y * 0.13 + b.seed));
  }
  if (b.hollow) {
    const { a: at, wide, lo, hi, deep } = b.hollow;
    const u = Math.abs(((a - at + Math.PI * 9) % TAU) - Math.PI) / wide;
    const v = (y - lo) / (hi - lo);
    if (u < 1.15 && v > -0.05 && v < 1.1) {
      const arch = u * u + (v > 0.45 ? ((v - 0.45) / 0.55) ** 2 : 0);
      r -= deep * smooth(1.12, 0.82, arch) * smooth(-0.05, 0.04, v);
    }
  }
  return Math.max(0.25, r);
};
/** How far the layer at a height stands out from the plain surface. */
export const ledge = (b: Body, a: number, y: number) => {
  const h = bandY(b, y);
  const l = layerAt(h);
  const L = LAYERS[l];
  const u = clamp((h - L.y) / L.high);
  const own = dice(b.seed * 0.37 + l * 1.9);
  const round = Math.pow(Math.max(0, sin(Math.PI * clamp(u, 0.04, 0.96))), 0.45);
  const chip = sin(a * 5 + l * 2.1 + b.seed) * 0.35 + sin(a * 11 + l * 4.7) * 0.2;
  const v = (L.hard - 0.45) * 1.3 + (own - 0.5) * 0.8 + (round - 0.8) * 0.8 + chip * 0.5;
  if (!b.ledges) return b.rough * v;
  // A ledge stands out on one side and dies away on another, and the next bed does it elsewhere: no rings.
  const side = 0.35 + 0.9 * clamp(0.5 + 0.9 * noise(sin(a) * 1.3 + l * 0.71, cos(a) * 1.3, b.seed + l * 1.37));
  let out = b.rough * b.ledges * v * side;
  if (b.shelves)
    for (const [i, s] of b.shelves.entries()) {
      const d = y - s.y;
      const h = s.thick / 2;
      if (d < -h - 1 || d > h + 0.1) continue;
      // Each shelf reaches out farther on one side and thins to nothing on another.
      // On part of the way round only: elsewhere the bed is flush with the face.
      const reach = s.out * clamp(1.6 * (0.62 * noise(sin(a) * 1.1 + i * 3.3, cos(a) * 1.1, b.seed * 0.7 + i) + 0.5 * cos(a - b.seed - i * 2.4) - 0.05));
      if (reach <= 0) continue;
      // A shelf: flat on top, its underside sloping back to the face, and a shadowed undercut under it.
      if (d >= -h && d <= h) out += reach * (0.35 + 0.65 * Math.min(1, (d + h) / (h * 1.2)));
      else out -= reach * 0.35 * (1 - (-h - d));
    }
  if (b.notches)
    for (const n of b.notches) {
      const d = Math.abs(y - n.y) / (n.thick / 2);
      if (d < 1) out -= n.deep * (1 - d * d) * (0.6 + 0.4 * sin(a * 2 + n.y));
    }
  return out;
};
/** Cracks from top to bottom, wide enough for a chimney. */
export const crack = (b: Body, a: number, y = b.top) => {
  let c = 0;
  for (let i = 0; i < 3; i++) {
    const at = dice(b.seed + i * 7.7) * TAU;
    const d = Math.abs(((a - at + Math.PI * 9) % TAU) - Math.PI) * b.r;
    c = Math.max(c, 1 - smooth(0.4, 1.8 + dice(b.seed + i) * 1.4, d));
  }
  let deep = c * b.rough * 1.3 * (b.cracks ?? 1);
  if (b.splits)
    for (const s of b.splits) {
      const d = Math.abs(((a - s.a + Math.PI * 9) % TAU) - Math.PI) * b.r;
      const v = smooth(s.lo - 2, s.lo + 3, y) * smooth(s.hi + 2, s.hi - 3, y);
      // A wedge: wide at the face, closing as it goes in, and wavering a little with height.
      const w = s.wide * (1 + 0.35 * sin(y * 0.21 + s.a * 5));
      deep = Math.max(deep, s.deep * b.r * v * (1 - smooth(w * 0.15, w, d)));
    }
  return deep;
};
export const rock = (b: Body, a: number, y: number) =>
  Math.max(0.2, plain(b, a, y) + ledge(b, a, y) - crack(b, a, y));

/** Where a turn counts from, 0 to 1, the way the street climbs. */
export const round = (s: Street, a: number) => {
  const t = (a / TAU) * s.way;
  return t - Math.floor(t);
};
/** Height of the street at an angle, `n` turns under the crown (n = 1 is the last turn up). */
export const floorAt = (b: Body, a: number, n: number) =>
  b.top - b.street!.pitch * (n - round(b.street!, a));
/** How high a point is over the street under it. */
export const overStreet = (b: Body, a: number, y: number) => {
  const { pitch } = b.street!;
  const w = y - b.top - pitch * round(b.street!, a);
  return w - pitch * Math.floor(w / pitch);
};
export const wallAt = (b: Body, a: number, y: number) =>
  Math.max(0.3, plain(b, a, y) - b.street!.wide * 0.62);
/** Its outer edge was never a line: here it is broad enough for a stall, there two can just pass. */
export const kerbAt = (b: Body, a: number, y: number) => {
  const s = b.seed;
  return plain(b, a, y) + b.street!.wide * (0.3 + 0.17 * sin(a * 3 + s + y * 0.05) + 0.13 * sin(a * 7 - s * 2 + y * 0.09));
};
/** The surface as it is drawn, with the street cut into it. */
export const edge = (b: Body, a: number, y: number) => {
  if (b.street) {
    const w = overStreet(b, a, y);
    if (w < b.street.high) return wallAt(b, a, y - w);
  }
  return rock(b, a, y);
};

/** From a place in the body's own terms to the canyon. */
export const place = (b: Body, p: P3): P3 => {
  let [x, y, z] = p;
  if (b.bend) {
    const s = clamp((y - b.lo) / (b.top - b.lo));
    const o = b.bend.by * Math.pow(s, b.bend.pow);
    x += sin(b.bend.a) * o;
    z += cos(b.bend.a) * o;
  }
  if (b.tilt) {
    const [sa, ca] = [sin(b.tilt.a), cos(b.tilt.a)];
    const [st, ct] = [sin(b.tilt.by), cos(b.tilt.by)];
    const h = x * sa + z * ca;
    const v = y - b.tilt.y;
    const h1 = h * ct + v * st;
    x += (h1 - h) * sa;
    z += (h1 - h) * ca;
    y = b.tilt.y + v * ct - h * st;
  }
  return [b.x + x, y, b.z + z];
};
export const at = (b: Body, a: number, y: number, r = edge(b, a, y)): P3 =>
  place(b, [sin(a) * r, y, cos(a) * r]);
/** And back: angle, distance from the axis, height. */
export const home = (b: Body, p: P3): { a: number; r: number; y: number } => {
  let [x, y, z] = [p[0] - b.x, p[1], p[2] - b.z];
  if (b.tilt) {
    const [sa, ca] = [sin(b.tilt.a), cos(b.tilt.a)];
    const [st, ct] = [sin(b.tilt.by), cos(b.tilt.by)];
    const h = x * sa + z * ca;
    const v = y - b.tilt.y;
    const h1 = h * ct - v * st;
    x += (h1 - h) * sa;
    z += (h1 - h) * ca;
    y = b.tilt.y + v * ct + h * st;
  }
  if (b.bend) {
    const s = clamp((y - b.lo) / (b.top - b.lo));
    const o = b.bend.by * Math.pow(s, b.bend.pow);
    x -= sin(b.bend.a) * o;
    z -= cos(b.bend.a) * o;
  }
  return { a: Math.atan2(x, z), r: Math.hypot(x, z), y };
};
/** How far a point is from a body. In it that is under 0. Near enough for finding room, exact at the surface. */
export const gap = (b: Body, p: P3) => {
  const q = home(b, p);
  const r = rock(b, q.a, clamp(q.y, b.lo, b.top));
  const side = q.r - r;
  const up = Math.max(q.y - crownAt(b, q.a, clamp(q.r / r)), b.lo - q.y);
  if (up <= 0) return side;
  return side <= 0 ? up : Math.hypot(side, up);
};
/** The widest it gets, for finding out quickly that something is far off. */
export const reach = (b: Body) => {
  let m = 0;
  for (const [, k] of b.prof) m = Math.max(m, k);
  const l = b.lobes.reduce((s, [, amp]) => s + Math.abs(amp), 1);
  const f = (b.facets ? mix(1, Math.max(...b.facets.r) * 1.1, b.facets.k) : 1) * (1 + (b.lumps?.amp ?? 0) * 0.8);
  return b.r * m * l * f * (1 + 0.12 * b.box) + b.rough * 1.6 + (b.street ? b.street.wide * 0.4 : 0);
};

const LOBES = (seed: number, amp: number): Body["lobes"] =>
  [2, 3, 5, 8].map((n, i) => [
    n,
    ((amp * (0.5 + dice(seed + i * 1.3))) / (1 + i * 0.55)) * (dice(seed + i) < 0.15 ? 0.2 : 1),
    dice(seed + i * 3.7) * TAU,
  ]);
/** The ways a drum goes up: straight, in steps with shoulders to live on, waisted, or broad on top. */
const DRUMS: ((d: (n: number) => number) => Body["prof"])[] = [
  (d) => [[0, 1.12], [0.25 + d(1) * 0.15, 0.95], [0.6, 0.86 + d(2) * 0.1], [0.92, 0.92 + d(3) * 0.1], [1, 0.84 + d(4) * 0.1]],
  (d) => {
    const [t, k] = [0.42 + d(1) * 0.25, 0.6 + d(2) * 0.16];
    return [[0, 1.15], [t - 0.12, 1.02], [t, 0.98], [t + 0.025, k], [0.93, k * 1.08], [1, k]];
  },
  (d) => {
    const [t, u] = [0.3 + d(1) * 0.12, 0.62 + d(2) * 0.12];
    return [[0, 1.18], [t, 1.06], [t + 0.025, 0.84], [u, 0.8], [u + 0.025, 0.58 + d(3) * 0.08], [1, 0.52]];
  },
  (d) => [[0, 1.05], [0.34 + d(1) * 0.2, 0.7 + d(2) * 0.1], [0.72, 0.8 + d(3) * 0.1], [0.88, 1.1], [1, 1.04]],
  (d) => [[0, 1.25], [0.4, 0.98], [0.75 + d(1) * 0.1, 0.72 + d(2) * 0.1], [1, 0.5 + d(3) * 0.15]],
];
/** One rock of a family. No two get the same numbers, so no two have the same outline. */
const shoulders = (d: (n: number) => number, top: number, many: number, most: number): Body["steps"] =>
  Array.from({ length: many }, (_, i) => ({
    a: d(60 + i) * TAU,
    wide: 0.7 + d(64 + i) * 1.1,
    y: top * (0.36 + 0.55 * d(68 + i)),
    by: most * (0.45 + 0.55 * d(72 + i)),
  }));
export const shape = (fam: Family, seed: number, x: number, z: number, r: number, top: number): Body => {
  const d = (n: number) => dice(seed * 1.31 + n * 9.7);
  const base = { x, z, r, top, seed, lo: DEEP, from: 0, box: 0 };
  const way = d(90) < 0.5 ? 1 : (-1 as const);
  if (fam === "needle") {
    const [waist, belly] = [0.55 + d(1) * 0.35, 0.15 + d(2) * 0.3];
    return {
      ...base,
      ...{ rough: 0.35 + r * 0.075, lobes: LOBES(seed, 0.17), steps: shoulders(d, top, 1 + Math.floor(d(50) * 2.4), 0.3) },
      prof: [
        [0, 1.3],
        [belly, waist + 0.22],
        [belly + 0.22 + d(3) * 0.15, waist * (0.8 + d(4) * 0.4)],
        [0.8 + d(5) * 0.1, waist * (0.75 + d(6) * 0.6)],
        [1, 0.32 + d(7) * 0.5],
      ],
      street: { pitch: 11 + d(8) * 9, wide: Math.min(1.7, 0.8 + r * 0.09), high: 3, way },
    };
  }
  if (fam === "table") {
    const neck = 0.55 + d(1) * 0.22;
    return {
      ...base,
      ...{ rough: 0.8 + r * 0.045, lobes: LOBES(seed, 0.15), box: d(9) * 0.6 },
      prof: [
        [0, 0.95],
        [0.3 + d(2) * 0.2, neck],
        [0.72 + d(3) * 0.1, neck * (1 + d(4) * 0.15)],
        [0.9 + d(5) * 0.03, 0.98],
        [1, 1.05],
      ],
      street: { pitch: 13 + d(8) * 9, wide: 1.8 + d(6) * 0.7, high: 3.6, way },
    };
  }
  // Drums, and whatever else is broad.
  return {
    ...base,
    ...{ rough: 0.7 + Math.min(2.2, r * 0.05), lobes: LOBES(seed, 0.1 + d(11) * 0.13), box: d(9) < 0.45 ? 0.3 + d(10) * 0.6 : 0, steps: shoulders(d, top, 1 + Math.floor(d(50) * 3.4), 0.42) },
    prof: DRUMS[Math.floor(d(12) * DRUMS.length)](d),
    street: { pitch: 15 + d(8) * 10, wide: Math.min(3.4, 1.9 + r * 0.045), high: 4.3, way },
  };
};
/** Where the weight of a body is, seen from above, from its axis. */
export const weight = (b: Body): [number, number] => {
  let [m, mx, mz] = [0, 0, 0];
  for (let i = 0; i < 40; i++) {
    const y = mix(b.lo, b.top, (i + 0.5) / 40);
    for (let j = 0; j < 72; j++) {
      const a = (j / 72) * TAU;
      const r = edge(b, a, y);
      const [px, , pz] = place(b, [sin(a) * r * 0.667, y, cos(a) * r * 0.667]);
      m += r * r;
      mx += r * r * (px - b.x);
      mz += r * r * (pz - b.z);
    }
  }
  return [mx / m, mz / m];
};

/**
 * Where a tower's stair from a terrace (`under`) up the face of the mass above it (`b`) may start: an angle round `b`
 * at which the stair's foot, 1.1 out from `b`'s face at the terrace's height, stands on the terrace's crown (well in
 * from its rim), searched round from `from`. Null if there is none: where the mass above overhangs the terrace all
 * round (a table's cap), a stair would start in the air (audit A18, 27 Dec: 222 of 416 did).
 */
export const stairStart = (under: Body, b: Body, from: number): number | null => {
  const y0 = Math.max(under.top - 0.5, 10);
  for (let j = 0; j < 24; j++) {
    const a = from + (j % 2 ? 1 : -1) * Math.ceil(j / 2) * (TAU / 24);
    const r = edge(b, a, Math.min(y0, b.top - 0.5)) + 1.1;
    const p = place(b, [sin(a) * r, y0, cos(a) * r]);
    const q = home(under, [p[0], under.top - 0.5, p[2]]);
    if (q.r <= edge(under, q.a, under.top - 0.5) * 0.9) return a;
  }
  return null;
};
