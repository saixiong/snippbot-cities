/**
 * The shape of the world under the mountain: the leaning ring of loadstone, the cavern round it, the parts of the
 * city and its places. Numbers only: nothing here draws, so it can be tested.
 * One unit is about two metres. +y is up. The front looks along +z, and the stone leans down towards it.
 *
 * On the stone a point is `turn` in degrees (0 is the front, 90 the right) and `out`, from 0 at the hole to 1 at the edge.
 */
import { clamp, dice, mix, RAD, smooth, type P3, type XZ } from "./base";

/** Where the lava bed lies, where the fall comes in, and how high the roof is. */
export const BED = -98;
export const ROOF = 146;
export const FALL_TOP = 214;
/** How much higher the ground is for each unit away from the front. */
export const LEAN = 0.22;
export const MID = 18;

/** From the middle to the edge of the hole, and to the edge of the stone, by angle. */
export const hole = (a: number) =>
  33 + 1.5 * Math.sin(3 * a + 1) + 0.8 * Math.sin(5 * a + 0.4);
export const rim = (a: number) =>
  107 +
  4.5 * Math.sin(2 * a + 0.6) +
  2.4 * Math.sin(5 * a + 2) +
  1.1 * Math.sin(11 * a);
export const depth = (a: number) => rim(a) - hole(a);

export const at = (turn: number, out: number): XZ => {
  const a = turn * RAD;
  const d = hole(a) + out * depth(a);
  return [Math.sin(a) * d, Math.cos(a) * d];
};
export const from = (x: number, z: number) => {
  const a = Math.atan2(x, z);
  const d = Math.hypot(x, z);
  return { d, a, turn: a / RAD, out: (d - hole(a)) / depth(a) };
};
/** How high the ground is. */
export const ground = (x: number, z: number): number => {
  const { a, out } = from(x, z);
  const lumps = 1.2 * Math.sin(a * 5 + 1) * Math.sin(out * 5.2);
  const lip = 1.6 * smooth(0.16, 0, out);
  return (
    MID - LEAN * z + lip + lumps * smooth(0.02, 0.2, out) * smooth(1, 0.78, out)
  );
};
/** The underside of the stone, straight under a point of it. */
export const under = (x: number, z: number): number => {
  const { a, out } = from(x, z);
  const u = clamp(out);
  const keel = Math.sin(Math.PI * u ** 0.86) ** 0.72;
  const ribs =
    3.4 * Math.sin(a * 9 + u * 6) +
    2.2 * Math.sin(a * 17 + 2 - u * 9) +
    3 * Math.sin(a * 4 + 1);
  return ground(x, z) - 3.2 - keel * (44 + ribs);
};

// ── the cavern ───────────────────────────────────────────────────────
/** From the middle to its wall, by angle and height. Over `ROOF` it is the shaft up to daylight. */
export const SHAFT = 46;
export const cave = (a: number, y: number): number => {
  const wild =
    10 * Math.sin(3 * a + 0.7) +
    6 * Math.sin(7 * a + 1.9) +
    3 * Math.sin(13 * a + 4);
  const wide = 186 + wild;
  if (y >= ROOF) return SHAFT + 2 * Math.sin(5 * a) + (y - ROOF) * 0.12;
  const belly = 1 - 0.1 * smooth(0, BED, y);
  const t = clamp((y - 34) / (ROOF - 34));
  // A vault: steep at the foot, nearly flat where the hole is.
  const vault = Math.sqrt(Math.max(0, 1 - t ** 2.3));
  return mix(SHAFT, wide * belly, y <= 34 ? 1 : vault);
};
/** How high the roof is over a point. */
export const roofAt = (x: number, z: number): number => {
  const [d, a] = [Math.hypot(x, z), Math.atan2(x, z)];
  if (d <= SHAFT) return FALL_TOP + 20;
  let [lo, hi] = [34, ROOF];
  for (let i = 0; i < 24; i++) {
    const m = (lo + hi) / 2;
    if (cave(a, m) > d) lo = m;
    else hi = m;
  }
  return lo;
};

// ── the peoples and the parts of the city ────────────────────────────
export type Folk = "goblin" | "gnome" | "troll" | "orc";
export const FOLKS: readonly Folk[] = ["goblin", "gnome", "troll", "orc"];
export interface District {
  id: string;
  /** whose part it is: three houses in four are theirs */
  folk: Folk;
  /** degrees, from and to */
  span: [number, number];
  /** how tall houses are, least and most */
  high: [number, number];
}
/** Going round from the front, as the degrees do. Names are texts: `names.ts` has them. */
export const DISTRICTS: readonly District[] = [
  { id: "haggle", folk: "goblin", span: [-30, 30], high: [5, 10.5] },
  { id: "ticker", folk: "gnome", span: [30, 74], high: [5.5, 12] },
  { id: "anvil", folk: "orc", span: [74, 136], high: [5, 10] },
  { id: "crown", folk: "gnome", span: [136, 196], high: [6, 13] },
  { id: "slab", folk: "troll", span: [-164, -100], high: [5, 9] },
  { id: "rattle", folk: "goblin", span: [-100, -30], high: [5, 11.5] },
];
export const districtAt = (turn: number): District => {
  const t = ((turn % 360) + 360) % 360;
  return (
    DISTRICTS.find(({ span: [a, b] }) =>
      [t, t - 360].some((x) => x >= a && x < b),
    ) ?? DISTRICTS[0]
  );
};

// ── the places ───────────────────────────────────────────────────────
export interface Spot {
  id: string;
  x: number;
  z: number;
  /** the height of its floor */
  y: number;
  /** its angle from the middle, and which way it looks: far from the front they look to the hole, and so to whoever comes */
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
  /** where lava comes in and goes out, over its floor. Without it, it runs by other means */
  hot?: [number, number];
}
const spot = (
  id: string,
  folk: Folk,
  turn: number,
  out: number,
  room: number,
  tall: number,
  colour: string,
  stand: Spot["stand"],
  view: Spot["view"],
  more: Partial<Spot> = {},
): Spot => {
  const [x, z] = at(turn, out);
  const a = Math.atan2(x, z);
  return {
    ...{ id, x, z, y: ground(x, z), a, folk, room, tall, stand, view, colour },
    face: Math.cos(a) < -0.15 ? a + Math.PI : a,
    ...more,
  };
};
const hot = (into: number, off: number) => ({
  hot: [into, off] as [number, number],
});
export const SPOTS: readonly Spot[] = [
  // the head of it all
  spot(
    "dippers",
    "gnome",
    90,
    0.055,
    4.6,
    46,
    "#ffb347",
    [0, 0, 4.4],
    [92, 0.14, -0.3, 8],
    {
      face: 0,
    },
  ),
  spot(
    "highpot",
    "orc",
    180,
    0.62,
    9.4,
    31,
    "#ff8a3c",
    [0, 0, 8.6],
    [66, 0.26],
    hot(26, 18),
  ),
  // the right arm
  spot(
    "hammers",
    "orc",
    146,
    0.6,
    9,
    22,
    "#ff6b4a",
    [0, 0, 8.4],
    [56, 0.3],
    hot(15, 10),
  ),
  spot(
    "crusher",
    "troll",
    116,
    0.5,
    8.6,
    21,
    "#d9b38c",
    [0, 0, 8.2],
    [54, 0.3],
    hot(13, 8.8),
  ),
  spot(
    "smelter",
    "orc",
    86,
    0.64,
    9.2,
    27,
    "#ff9b45",
    [0, 0, 8.8],
    [58, 0.28],
    hot(12.4, 8.6),
  ),
  spot(
    "cutter",
    "gnome",
    54,
    0.5,
    8.6,
    21,
    "#ffd37a",
    [0, 0, 8.2],
    [54, 0.3],
    hot(12.4, 8.6),
  ),
  // the left arm
  spot(
    "lungs",
    "gnome",
    -150,
    0.6,
    9.4,
    21,
    "#7fe8dc",
    [0, 0, 8.8],
    [58, 0.28],
    hot(15, 10),
  ),
  spot(
    "hoist",
    "troll",
    -120,
    0.46,
    8,
    32,
    "#c9b59a",
    [0, 0, 7.6],
    [64, 0.24],
    hot(13, 8.8),
  ),
  spot(
    "glass",
    "goblin",
    -88,
    0.64,
    8.4,
    19,
    "#8ff0c8",
    [0, 0, 8],
    [54, 0.3],
    hot(12.4, 8.6),
  ),
  spot(
    "clock",
    "goblin",
    -52,
    0.5,
    8,
    27,
    "#c6f06a",
    [0, 0, 7.6],
    [60, 0.26],
    hot(12.4, 8.6),
  ),
  // where both come together, and the end of it
  spot(
    "engine",
    "gnome",
    0,
    0.5,
    10.4,
    23,
    "#ffe08a",
    [0, 0, 9.8],
    [62, 0.3],
    hot(12, 8.4),
  ),
  spot(
    "sluice",
    "goblin",
    4,
    0.895,
    7,
    10,
    "#ff7a3a",
    [-3.4, 0, 5],
    [50, 0.24],
    hot(7.4, 3),
  ),
  // the short ways, from the wheels
  spot(
    "boiler",
    "troll",
    -84,
    0.215,
    7.8,
    19,
    "#ffa07a",
    [0, 0, 7.4],
    [50, 0.34],
    hot(12.4, 8.4),
  ),
  spot(
    "spit",
    "orc",
    -44,
    0.25,
    7.4,
    14,
    "#ffbe6b",
    [0, 0, 7],
    [46, 0.38],
    hot(10.6, 7),
  ),
  spot(
    "lifts",
    "gnome",
    82,
    0.215,
    7.4,
    26,
    "#9ad7ff",
    [0, 0, 7],
    [58, 0.28],
    hot(12.4, 8.4),
  ),
  spot(
    "foundry",
    "orc",
    40,
    0.25,
    7.8,
    16,
    "#ff8456",
    [0, 0, 7.4],
    [48, 0.36],
    hot(10.6, 7),
  ),
  // those without lava of their own
  spot("dock", "gnome", 70, 0.9, 7.4, 37, "#9fc4ff", [0, 0, 6.8], [78, 0.2]),
  spot(
    "scales",
    "goblin",
    -21,
    0.73,
    8.2,
    20,
    "#e8c65a",
    [0, 0, 7.8],
    [54, 0.3],
  ),
  spot("edges", "orc", 25, 0.735, 8.4, 16, "#c8d2e6", [0, 0, 8], [52, 0.32]),
  spot("helm", "orc", 0, 0.135, 6.4, 11, "#ffcf6a", [0, 0, 6.1], [42, 0.36]),
  spot("patent", "gnome", 27, 0.48, 7, 21, "#c9b2ff", [0, 0, 6.6], [52, 0.3]),
  spot(
    "bazaar",
    "goblin",
    -28,
    0.47,
    7.8,
    13,
    "#ff9fd0",
    [0, 0, 7.4],
    [48, 0.38],
  ),
  spot(
    "mushrooms",
    "goblin",
    -119,
    0.86,
    9.6,
    14,
    "#7af0b0",
    [0, 0, 9],
    [52, 0.36],
  ),
  spot("ladder", "gnome", 164, 0.85, 6.4, 47, "#7fd8ff", [0, 0, 6], [84, 0.16]),
  spot(
    "dangle",
    "goblin",
    -37,
    1,
    4.4,
    5,
    "#ffa94d",
    [0, 0, 0.6],
    [70, 0.02, -0.4, -14],
  ),
];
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
/** The same, measured from the middle of the stone: along the way round, up, and away from the hole. */
export const round = (s: Spot, along: number, up: number, off: number): P3 =>
  on({ ...s, face: s.a }, along, up, off);

// ── over the hole ────────────────────────────────────────────────────
/** The two wheels, both turned by the fall: middle, width, and how far they reach. */
export const WHEEL = 15;
export const WHEELS: readonly {
  x: number;
  y: number;
  z: number;
  way: 1 | -1;
}[] = [
  { x: -(WHEEL + 1.7), y: 53, z: 0, way: -1 },
  { x: WHEEL + 1.7, y: 53, z: 0, way: 1 },
];
/** The feet of the gantry that carries them. */
export const GANTRY: readonly P3[] = [-1, 1].flatMap((i) =>
  [-1, 1].map((j): P3 => {
    const [x, z] = [i * 37.6, j * 5];
    return [x, ground(x, z), z];
  }),
);
/** The ring gear in the hole. */
export const RING = { r: 28.6, y: 12.5 };

/** Crystals in the roof and high on the walls: where, how big, which colour. */
export const CRYSTALS: readonly {
  at: P3;
  size: number;
  tone: number;
  seed: number;
}[] = (() => {
  const all: { at: P3; size: number; tone: number; seed: number }[] = [];
  for (let i = 0; i < 520 && all.length < 128; i++) {
    const a = dice(i * 1.3) * Math.PI * 2;
    const y = mix(52, ROOF - 1, dice(i * 2.9 + 5) ** 0.62);
    const d = cave(a, y);
    if (d < SHAFT + 7) continue;
    const p: P3 = [Math.sin(a) * d, y, Math.cos(a) * d];
    const size = 3.4 + dice(i * 7.7) ** 2.2 * 11;
    if (all.some((c) => Math.hypot(...c.at.map((v, k) => v - p[k])) < 9 + size))
      continue;
    all.push({ at: p, size, tone: Math.floor(dice(i * 3.1) * 4), seed: i });
  }
  return all;
})();
