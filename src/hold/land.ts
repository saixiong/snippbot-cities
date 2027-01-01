/**
 * The shape of the mountain and of what was cut from it: four terraces round one point at the back, the walls at their
 * edges, the cliffs between them, and the rock and snow all round. Numbers only: nothing here draws, so it can be tested.
 * One unit is about two metres. +y is up. The city looks along +z.
 *
 * In the city a point is `tier` (0 Northfoot to 3 Northhead), `turn` in degrees round `C` (0 is the front, 90 the
 * right) and `off`: how far it is from the cliff behind it. In Northhead there is no cliff behind, so it is from `C`.
 */
import { clamp, dice, mix, RAD, smooth, type P3, type XZ } from "./base";

export type Folk = "human" | "dwarf" | "gnome" | "elf";
export const FOLKS: readonly Folk[] = ["human", "dwarf", "gnome", "elf"];
export type Tier = 0 | 1 | 2 | 3;
export const TIERS = ["foot", "leg", "bod", "head"] as const;
export type TierId = (typeof TIERS)[number];

/** A hundred feet. */
export const HUNDRED_FEET = 15.24;
/** Everything in the city is measured from here: the middle of the castle. */
export const C: XZ = [0, -70];
/** How high the ground of each terrace is at its wall, and how much it climbs to the cliff behind. */
export const BASE = [0, 26, 51, 75] as const;
export const CLIMB = [6, 4, 3, 1.2] as const;
/** How thick the wall at the edge is, and how high it stands over the ground inside. */
export const WALL = [4.6, 3, 3, 2.6] as const;
export const PARAPET = [5.4, 3, 2.8, 2.6] as const;
/** Ground before the outer wall. */
export const PLAIN = -18;

/** The outer face of each wall, corner by corner: degrees and distance. Between two corners it is straight. */
const EDGES: readonly (readonly [number, number][])[] = [
  [
    ...([[-125, 128], [-102, 143], [-80, 154], [-55, 157], [-33, 166]] as const),
    ...([[-11, 169], [13, 163], [35, 173], [58, 162], [82, 158], [104, 144]] as const),
    [128, 128],
  ],
  [
    ...([[-135, 90], [-104, 105], [-76, 110], [-48, 115], [-26, 127]] as const),
    ...([[2, 119], [25, 128], [47, 116], [76, 113], [106, 102], [135, 90]] as const),
  ],
  [
    ...([[-140, 58], [-108, 70], [-78, 75], [-46, 80], [-20, 89]] as const),
    ...([[8, 82], [33, 90], [60, 81], [92, 78], [118, 67], [140, 58]] as const),
  ],
  [
    ...([[-180, 30], [-140, 33], [-104, 37], [-70, 38], [-38, 44]] as const),
    ...([[-12, 41], [14, 42], [40, 45], [74, 39], [106, 37], [142, 33], [180, 30]] as const),
  ],
].map((e) => e.map(([t, r]) => [t, r] as [number, number]));
/** Where the mountain begins on both sides of a terrace. */
export const BOUNDS: readonly (readonly [number, number])[] = [
  [-97, 94],
  [-103, 101],
  [-110, 111],
  [-137, 137],
];
/** Behind the castle the rock begins this far from its middle. */
export const BACK = 25;
/** Between the two ends of a terrace, going round by the front. The highest goes round behind the castle too. */
export const within = (tier: number, turn: number, r: number) =>
  (turn >= BOUNDS[tier][0] && turn <= BOUNDS[tier][1]) || (tier === 3 && r < BACK);
const cross = (a: XZ, b: XZ) => a[0] * b[1] - a[1] * b[0];
const spoke = (turn: number, r: number): XZ => [
  Math.sin(turn * RAD) * r,
  Math.cos(turn * RAD) * r,
];
/** How far the wall of a terrace is from `C`. Over the last there is none: 0. */
export const edge = (tier: number, turn: number): number => {
  const e = EDGES[tier];
  if (!e) return 0;
  if (turn <= e[0][0]) return e[0][1];
  for (let i = 0; i < e.length - 1; i++) {
    if (turn > e[i + 1][0]) continue;
    const [p, q] = [spoke(...e[i]), spoke(...e[i + 1])];
    const d: XZ = [q[0] - p[0], q[1] - p[1]];
    return cross(p, d) / cross(spoke(turn, 1), d);
  }
  return e[e.length - 1][1];
};
/** From the cliff to the inner face of the wall. */
export const depth = (tier: number, turn: number) =>
  edge(tier, turn) - WALL[tier] - edge(tier + 1, turn);
export const at = (tier: number, turn: number, off: number): XZ => {
  const [x, z] = spoke(turn, edge(tier + 1, turn) + off);
  return [C[0] + x, C[1] + z];
};
/** So far from `C`. */
export const radial = (turn: number, r: number): XZ => {
  const [x, z] = spoke(turn, r);
  return [C[0] + x, C[1] + z];
};
export const polar = (x: number, z: number) => {
  const [dx, dz] = [x - C[0], z - C[1]];
  return { r: Math.hypot(dx, dz), turn: Math.atan2(dx, dz) / RAD };
};
export interface Where {
  /** -1 is the mountain or the land outside */
  tier: number;
  turn: number;
  r: number;
  off: number;
}
/** On which terrace a point lies. The wall at its edge counts, the cliff behind it doesn't. */
export const from = (x: number, z: number): Where => {
  const { r, turn } = polar(x, z);
  for (let tier = 3; tier >= 0; tier--)
    if (r <= edge(tier, turn)) {
      const off = r - edge(tier + 1, turn);
      return { tier: within(tier, turn, r) ? tier : -1, turn, r, off };
    }
  return { tier: -1, turn, r, off: r - edge(0, turn) };
};
/** Round ground that was made even for a place to stand on. Filled below, from `SPOTS`. */
const LEVEL: { tier: number; x: number; z: number; y: number; r: number }[] = [];
/** Makes ground even. Before anything is built on it. */
export const even = (tier: number, x: number, z: number, y: number, r: number) => void LEVEL.push({ tier, x, z, y, r });
/** The ground of a terrace, also where another one or the rock is. */
export const floorOf = (tier: number, x: number, z: number): number => {
  const y = slope(tier, x, z);
  for (const l of LEVEL) {
    if (l.tier !== tier) continue;
    const d = Math.hypot(l.x - x, l.z - z);
    if (d < l.r + 3) return mix(l.y, y, smooth(l.r, l.r + 3, d));
  }
  return y;
};
const slope = (tier: number, x: number, z: number): number => {
  const { r, turn } = polar(x, z);
  const inner = edge(tier + 1, turn);
  const u = clamp((r - inner) / (edge(tier, turn) - WALL[tier] - inner));
  const lumps =
    0.5 * Math.sin(turn * 0.21 + tier) * Math.sin(u * 7) +
    0.25 * Math.sin(turn * 0.67) * Math.sin(u * 11);
  // Even at the wall and at the cliff, where gates and stairs come in.
  return (
    BASE[tier] +
    CLIMB[tier] * (1 - smooth(0.02, 0.98, u)) +
    lumps * smooth(0.02, 0.24, u) * smooth(0.98, 0.76, u) * (tier < 3 ? 1 : 0)
  );
};

// ── the mountain and the land ────────────────────────────────────────
const lattice = (i: number, j: number) => dice(i * 57.31 + j * 131.7 + 3.3);
const noise = (x: number, z: number) => {
  const [i, j] = [Math.floor(x), Math.floor(z)];
  const [f, g] = [x - i, z - j].map((t) => t * t * (3 - 2 * t));
  return mix(
    mix(lattice(i, j), lattice(i + 1, j), f),
    mix(lattice(i, j + 1), lattice(i + 1, j + 1), f),
    g,
  );
};
const rough = (x: number, z: number, many = 4) => {
  let [s, k, a] = [0, 1, 0.5];
  for (let o = 0; o < many; o++) {
    s += a * noise(x * k + o * 19, z * k - o * 31);
    k *= 2.07;
    a *= 0.5;
  }
  return s;
};
/** Sharp where two slopes meet. */
const ridged = (x: number, z: number) => {
  let [s, k, a] = [0, 1, 0.55];
  for (let o = 0; o < 4; o++) {
    s += a * (1 - Math.abs(2 * noise(x * k + o * 7, z * k + o * 13) - 1));
    k *= 2.1;
    a *= 0.5;
  }
  return s;
};
/** Where the peaks are, how high, and how steep. The first stands over the castle. */
export const PEAKS: readonly [number, number, number, number][] = [
  [6, -158, 252, 1.45],
  [-74, -150, 196, 1.3],
  [92, -160, 208, 1.32],
  [-150, -110, 128, 1.02],
  [158, -118, 136, 1.0],
  [-40, -235, 210, 1.1],
  [60, -260, 190, 1.05],
];
const massif = (x: number, z: number) => {
  let h = -60;
  const w = 11 * (rough(x * 0.03, z * 0.03) - 0.5);
  for (const [px, pz, top, steep] of PEAKS) {
    const d = Math.hypot(x - px + w, z - pz - w);
    const a = Math.atan2(x - px, z - pz);
    // Buttresses between V-shaped gullies round each peak, not one smooth cone.
    const ribs = 1 + 0.09 * Math.sin(a * 5 + px) + 0.05 * Math.sin(a * 11 + pz) + 0.08 * (Math.abs(Math.sin(a * 7 + px * 0.3)) - 0.6);
    h = Math.max(h, top - steep * d * ribs);
  }
  h += (ridged(x * 0.022, z * 0.022) - 0.62) * 46 * smooth(-40, 60, h);
  // High up and away from the city the faces step back in ledges, about fifteen units apart, wandering a little: snow
  // lies on what is flat, and the rock between hangs over dark. The terraces and their cliffs stay as they are.
  const away = smooth(22, 40, Math.hypot(x - C[0], z - C[1]));
  // Some stretches have ledges, some don't, and they are not equally far apart.
  const shelf = smooth(25, 45, h) * away * smooth(0.15, 0.32, rough(x * 0.012 + 3, z * 0.012 + 8));
  if (shelf > 0) {
    const L = 11 + 10 * rough(x * 0.008 + 1, z * 0.008 + 4);
    const lift = 9 * rough(x * 0.02 + 7, z * 0.02);
    const st = (h + lift) / L;
    const f = st - Math.floor(st);
    const stepped = (Math.floor(st) + smooth(0, 0.78, f)) * L - lift;
    h = mix(h, stepped, shelf * 0.8);
  }
  return h;
};
/** The way to the main gate, and the frozen river it crosses. */
export const riverAt = (x: number) =>
  172 + 14 * Math.sin(x * 0.012 + 0.6) + 6 * Math.sin(x * 0.031);
export const RIVER = 11;
/** The land and the mountain as they are outside the walls. Within them it is the rock over the cut. */
export const wild = (x: number, z: number): number => {
  const far = Math.hypot(x, z - 40);
  const plain =
    PLAIN +
    7 * (rough(x * 0.014 + 5, z * 0.014) - 0.5) * smooth(90, 190, far) +
    34 * (ridged(x * 0.006 + 9, z * 0.006) - 0.35) * smooth(210, 430, far);
  const bed = Math.abs(z - riverAt(x)) - RIVER;
  const land = mix(PLAIN - 3.4, plain, smooth(0, 9, bed));
  const h = massif(x, z);
  const t = clamp(0.5 + (h - land) / 24);
  return mix(land, h, t) + 6 * t * (1 - t);
};
/** The rock at the side of a terrace: how far beyond the cut a point is, in units along the ground. Below 0 it is in the city. */
export const beyond = (x: number, z: number) => {
  const { r, turn } = polar(x, z);
  for (let tier = 3; tier >= 0; tier--)
    if (r <= edge(tier, turn)) {
      const [a, b] = BOUNDS[tier];
      const side = Math.max(a - turn, turn - b) * RAD * Math.max(r, 12);
      return tier === 3 && side > 0 ? Math.min(side, r - BACK) : side;
    }
  return Infinity;
};
/** The shoulder of rock that stands on both sides of a terrace. */
const shoulder = (tier: number, by: number, x: number, z: number) => {
  // It rises back from the terrace in ledges: a face, a shelf where snow lies, the next face, three or four times.
  const rise = 26 * (1 - Math.exp(-Math.max(0, by) / 26));
  const L = 6.5 + 3 * rough(x * 0.03 + 2, z * 0.03);
  const st = rise / L;
  const stepped = (Math.floor(st) + smooth(0, 0.45, st - Math.floor(st))) * L;
  return (
    BASE[tier] +
    CLIMB[tier] +
    13 +
    mix(rise, stepped, smooth(2, 8, by)) +
    30 * (ridged(x * 0.024 + 3, z * 0.024) - 0.6) * smooth(0, 14, by) +
    6 * (rough(x * 0.1, z * 0.1, 3) - 0.5)
  );
};
/**
 * A face that steps back: how high it has risen at `by` units back from its foot. Each step is a face and a shelf;
 * how high and how deep each one is changes along the face, so ledges come together, thin out and part again, one
 * step is three times another, and now and then a shelf is a snow field one could stand on. In a gully the shelf
 * runs out into the face.
 */
const ledges = (by: number, x: number, z: number, S: number, H: number, gully: number) => {
  let [b, g] = [0, 0];
  for (let n = 0; n < 40; n++) {
    const deep = rough(x * 0.01 + n * 7.1, z * 0.01 - n * 3.3) > 0.66;
    const s = S * (deep ? 3.4 : 0.55 + 0.9 * rough(x * 0.03 + n * 4.1, z * 0.03 + n * 1.7));
    const hk = H * Math.exp(2.4 * (rough(x * 0.02 + n * 5.3, z * 0.02 - n * 2.9) - 0.47));
    if (by < b + s) return g + smooth(0, mix(Math.min(0.6, 1.6 / s), 1, gully), (by - b) / s) * hk;
    b += s;
    g += hk;
  }
  return g;
};
/** How high the rock or snow is, wherever one is. In the city it is under the paving. */
export const mountain = (x: number, z: number): number => {
  const w = from(x, z);
  if (w.tier >= 0) return BASE[w.tier] - 6;
  const h = wild(x, z);
  const by = beyond(x, z);
  if (by === Infinity) {
    // Outside the wall: the foot of the mountain never climbs over it.
    const out = w.off;
    const { turn, r } = w;
    const side = Math.max(BOUNDS[0][0] - turn, turn - BOUNDS[0][1]);
    if (side > 0) {
      // Beyond the city's sides the massif steps back in the same ledges as the cut beside the terraces, carried round
      // the outer flanks, instead of standing up as one face along the line of the wall.
      const sb = side * RAD * r;
      const gully = smooth(0.5, 0.64, rough(x * 0.035 + 11, z * 0.035 - 4));
      const stepped = Math.min(h, BASE[0] + CLIMB[0] + 13 + ledges(sb, x, z, 5.6, 13, gully));
      const high = shoulder(0, sb, x, z);
      return Math.max(stepped, mix(high, stepped, smooth(0, 74, out + 10 * (rough(x * 0.05, z * 0.05) - 0.5))));
    }
    const near = smooth(34, 0, -side) * 12;
    return Math.min(h, PLAIN + near + out * 0.9 + 0.5);
  }
  // Beside a terrace the rock goes straight up over its wall, and on.
  const tier = [3, 2, 1, 0].find((t) => w.r <= edge(t, w.turn)) ?? 0;
  // Where the cut goes through the massif it doesn't stand as one face: it steps back in ledges as far up as the
  // massif goes. Gullies break them where the face goes straight down.
  const gully = smooth(0.5, 0.64, rough(x * 0.035 + 11, z * 0.035 - 4));
  const cut = BASE[tier] + CLIMB[tier] + 13 + ledges(Math.max(0, by), x, z, 5.6, 13, gully);
  return Math.max(Math.min(h, cut), shoulder(tier, by, x, z));
};
/** What somebody stands on out of doors, but for ramps and bridges (`ways.ts`). */
export const ground = (x: number, z: number): number => {
  const { tier } = from(x, z);
  return tier >= 0 ? floorOf(tier, x, z) : mountain(x, z);
};

// ── the places ───────────────────────────────────────────────────────
export interface Spot {
  id: string;
  tier: Tier;
  x: number;
  z: number;
  y: number;
  /** its angle round `C` in radians, and which way it looks */
  a: number;
  face: number;
  /** nothing else is built this near */
  room: number;
  tall: number;
  folk: Folk;
  /** where people stand, in its own directions: right, up, out */
  stand: [number, number, number];
  /** how far off the camera is, how much it looks down, from which side, and how much higher */
  view: [number, number, number?, number?];
  colour: string;
}
const spot = (
  id: string,
  folk: Folk,
  tier: Tier,
  turn: number,
  /** a share of the way from the cliff to the wall; in Northhead, units from `C` */
  share: number,
  room: number,
  tall: number,
  colour: string,
  view: Spot["view"],
  more: Partial<Spot> = {},
): Spot => {
  const off = tier === 3 ? share : share * depth(tier, turn);
  const [x, z] = at(tier, turn, off);
  const a = turn * RAD;
  return {
    ...{ id, folk, tier, x, z, y: floorOf(tier, x, z), a, face: a, room, tall },
    ...{ stand: [0, 0, room - 0.6], view, colour },
    ...more,
  };
};
export const SPOTS: readonly Spot[] = [
  // ── Northfoot
  spot("yard", "human", 0, -22, 0.52, 9.6, 12, "#d9a066", [52, 0.42]),
  spot("market", "human", 0, 10, 0.52, 9, 11, "#f0b45a", [50, 0.44]),
  spot("ribhall", "human", 0, -57, 0.5, 8.2, 13, "#ffb066", [48, 0.36]),
  spot("smithy", "dwarf", 0, 57, 0.52, 8.6, 17, "#ff8a4a", [52, 0.36]),
  spot("sorting", "dwarf", 0, -82, 0.5, 9, 14, "#9fc7d8", [54, 0.42]),
  // The mill turns its sails into the wind, which comes down the pass from behind the city (`sky.ts` plumes).
  spot("wool", "human", 0, 80, 0.5, 7.4, 13, "#e8dcc0", [46, 0.4], { face: 260 * RAD }),
  spot("lowstation", "gnome", 0, 31, 0.82, 5.6, 9, "#7fd0b8", [46, 0.36]),
  spot("goods", "gnome", 0, -39, 0.82, 5.8, 9, "#c9a86a", [46, 0.36]),
  // ── Northleg
  spot("barracks", "human", 1, -60, 0.52, 9.4, 14, "#c8584a", [52, 0.42]),
  spot("exchange", "human", 1, 3, 0.53, 8, 19, "#e0b860", [52, 0.34]),
  spot("masters", "dwarf", 1, -22, 0.53, 7.6, 16, "#b98a5a", [48, 0.36]),
  spot("playhouse", "gnome", 1, 60, 0.53, 8, 15, "#e08aa0", [48, 0.4]),
  spot("cutters", "elf", 1, 85, 0.5, 7, 15, "#9fe0ff", [46, 0.38]),
  spot("warmhouse", "dwarf", 1, -85, 0.5, 7.9, 10, "#8fd8d0", [46, 0.42]),
  // ── Northbod
  spot("arena", "human", 2, 99, 0.5, 13.5, 15, "#e8a05a", [62, 0.6], {
    face: 60 * RAD,
  }),
  spot("baths", "elf", 2, -68, 0.52, 10, 15, "#8fe8e0", [54, 0.42]),
  spot("landing", "gnome", 2, 6, 0.66, 7.4, 13, "#ffd37a", [66, 0.36]),
  spot("levers", "gnome", 2, -28, 0.52, 8, 24, "#e8a860", [60, 0.28]),
  spot("vault", "dwarf", 2, 56, 0.52, 7, 13, "#d8c070", [46, 0.38]),
  spot("opera", "elf", 2, -93, 0.5, 8.6, 17, "#c0a8f0", [52, 0.36]),
  spot("glasshouse", "elf", 2, 74, 0.5, 6.4, 12, "#a8e890", [44, 0.42]),
  // ── Northhead
  spot("castle", "human", 3, 0, 0, 0, 96, "#bfe6ff", [150, 0.12, 0.3, 30]),
  spot("ballroom", "elf", 3, -72, 24, 8, 14, "#ffd0e0", [50, 0.36]),
  spot("royalbaths", "elf", 3, 74, 24, 8, 12, "#90e8e0", [50, 0.4]),
  spot("swords", "human", 3, -27, 31, 6.4, 5, "#d0d8e8", [44, 0.5]),
  spot("lances", "dwarf", 3, 28, 30, 5.8, 5, "#e8d0b0", [44, 0.5]),
  spot("frostspire", "elf", 3, -121, 24, 4.2, 62, "#8fd8ff", [110, 0.16]),
  spot("emberspire", "gnome", 3, 121, 24, 4.2, 58, "#ff9ab0", [110, 0.16]),
];
for (const s of SPOTS) if (s.room) LEVEL.push({ tier: s.tier, x: s.x, z: s.z, y: s.y, r: s.room - 0.6 });
export const SPOT: Readonly<Record<string, Spot>> = Object.fromEntries(
  SPOTS.map((s) => [s.id, s]),
);
/** A point of a place, given in its own directions, in the world. */
export const on = (
  s: Pick<Spot, "x" | "y" | "z" | "face">,
  right: number,
  up: number,
  out: number,
): P3 => [
  s.x + Math.cos(s.face) * right + Math.sin(s.face) * out,
  s.y + up,
  s.z - Math.sin(s.face) * right + Math.cos(s.face) * out,
];
