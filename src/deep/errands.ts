/**
 * What everybody in the streets is out for: who fetches what from where, and the way there on foot.
 * The ways are looked up on what is really drawn (`Streets` is given the triangles of the city), so a house that
 * grows a step or a crate that is put down is walked round without anybody having to say so. Nothing here draws.
 */
import { clamp, dice, reach, type XZ } from "./base";
import type { Prop } from "./figure";
import { BODY } from "./inside";
import {
  along,
  BRIDGES,
  CLIFFS,
  LANDMARKS,
  LOTS,
  PILLARS,
  RINGS,
} from "./plan";
import { BUILDING, BUILDINGS } from "./register";
import { LAMPS } from "./rock";
import {
  at as onStone,
  from,
  GANTRY,
  ground,
  LEAN,
  MID,
  SPOT,
  SPOTS,
} from "./stone";
import type { People } from "./types";
import { STEPS, type Act } from "./walkers";

/** How big somebody is in the streets, where a human is 1.85 high in their own lengths. */
export const SIZE = 0.8;

// ── what is free ─────────────────────────────────────────────────────
export const CELL = 0.25;
const HALF = 114;
export const WIDE = Math.round((HALF * 2) / CELL);
/** Half as wide as somebody with something in their arms, and as a cart. */
export const BODY_WIDE = 0.32;
export const CART_WIDE = 0.5;
/** And for whoever has a yoke or a barrow. */
export const LOAD_WIDE = 0.42;
const cellOf = (x: number, z: number) => {
  const [i, j] = [Math.floor((x + HALF) / CELL), Math.floor((z + HALF) / CELL)];
  return i < 0 || j < 0 || i >= WIDE || j >= WIDE ? 0 : j * WIDE + i;
};
const midOf = (n: number): XZ => [
  ((n % WIDE) + 0.5) * CELL - HALF,
  (Math.floor(n / WIDE) + 0.5) * CELL - HALF,
];
/** Which cells are taken, and where in them: 25 squares to a cell, for the carts, who have no room to spare. */
interface Taken {
  cell: Uint8Array;
  fine: Uint32Array;
}
const FINE = CELL / 5;
const hit = (t: Taken, x: number, z: number) => {
  const n = cellOf(x, z);
  t.cell[n] = 1;
  const p = Math.floor((x + HALF) / FINE) % 5;
  t.fine[n] |= 1 << (p + 5 * (Math.floor((z + HALF) / FINE) % 5));
};
/** How far each cell is from the nearest one that is taken, in units, up to 4. */
const distances = (taken: Uint8Array): Float32Array => {
  const d = new Float32Array(taken.length);
  const [a, b] = [CELL, CELL * Math.SQRT2];
  for (let n = 0; n < d.length; n++) d[n] = taken[n] ? 0 : 4;
  for (let j = 1; j < WIDE - 1; j++)
    for (let i = 1; i < WIDE - 1; i++) {
      const n = j * WIDE + i;
      if (d[n])
        d[n] = Math.min(
          d[n],
          d[n - 1] + a,
          d[n - WIDE] + a,
          d[n - WIDE - 1] + b,
          d[n - WIDE + 1] + b,
        );
    }
  for (let j = WIDE - 2; j > 0; j--)
    for (let i = WIDE - 2; i > 0; i--) {
      const n = j * WIDE + i;
      if (d[n])
        d[n] = Math.min(
          d[n],
          d[n + 1] + a,
          d[n + WIDE] + a,
          d[n + WIDE + 1] + b,
          d[n + WIDE - 1] + b,
        );
    }
  return d;
};
/** Where a wall, a step or a crate is as high as a knee, a hip or a chest. */
const drawn = (soups: Iterable<ArrayLike<number>>, taken: Taken) => {
  for (const pos of soups)
    for (let i = 0; i < pos.length; i += 9) {
      const [ax, ay, az] = [pos[i], pos[i + 1], pos[i + 2]];
      const [bx, by, bz] = [pos[i + 3], pos[i + 4], pos[i + 5]];
      const [cx, cy, cz] = [pos[i + 6], pos[i + 7], pos[i + 8]];
      const about = MID - LEAN * az;
      if (Math.min(ay, by, cy) > about + 6 || Math.max(ay, by, cy) < about - 6)
        continue;
      if (Math.abs(ax) > HALF - 4 || Math.abs(az) > HALF - 4) continue;
      const [u, v, w] = [
        ay - ground(ax, az),
        by - ground(bx, bz),
        cy - ground(cx, cz),
      ];
      const [lo, hi] = [Math.min(u, v, w), Math.max(u, v, w)];
      // The tip of a rock may end between two of the heights below.
      if (u > 0.26 && u < 1.3) hit(taken, ax, az);
      if (v > 0.26 && v < 1.3) hit(taken, bx, bz);
      if (w > 0.26 && w < 1.3) hit(taken, cx, cz);
      let met = false;
      for (const h of [0.28, 0.44, 0.65, 0.95, 1.3]) {
        if (lo > h || hi < h) continue;
        const cut: number[] = [];
        for (const [p, q, x0, z0, x1, z1] of [
          [u, v, ax, az, bx, bz],
          [v, w, bx, bz, cx, cz],
          [w, u, cx, cz, ax, az],
        ]) {
          if (p > h === q > h) continue;
          const f = (h - p) / (q - p);
          cut.push(x0 + (x1 - x0) * f, z0 + (z1 - z0) * f);
        }
        if (cut.length < 4) continue;
        met = true;
        const n =
          Math.ceil(
            Math.hypot(cut[2] - cut[0], cut[3] - cut[1]) / (CELL * 0.7),
          ) || 1;
        for (let k = 0; k <= n; k++)
          hit(
            taken,
            cut[0] + ((cut[2] - cut[0]) * k) / n,
            cut[1] + ((cut[3] - cut[1]) * k) / n,
          );
      }
      // A shelf that lies between two of these heights, or a slope that is long between them.
      if (lo > 1.3 || hi < 0.26) continue;
      const flat = Math.abs((bx - ax) * (cz - az) - (cx - ax) * (bz - az));
      const long = Math.max(
        Math.hypot(bx - ax, bz - az),
        Math.hypot(cx - ax, cz - az),
        Math.hypot(cx - bx, cz - bz),
      );
      if (met && (flat < 0.1 || flat < (hi - lo) * long)) continue;
      const n = Math.ceil(long / (CELL * 0.7)) || 1;
      for (let p = 0; p <= n; p++)
        for (let q = 0; q <= n - p; q++) {
          const up = u + ((v - u) * p + (w - u) * q) / n;
          if (up > 0.26 && up < 1.3)
            hit(
              taken,
              ax + ((bx - ax) * p + (cx - ax) * q) / n,
              az + ((bz - az) * p + (cz - az) * q) / n,
            );
        }
    }
};
/** What is known without a drawing: the edge, the walls of houses, the squares of the places, what stands on legs. */
const known = (): Taken => {
  const taken = new Uint8Array(WIDE * WIDE);
  const fine = new Uint32Array(WIDE * WIDE);
  for (let n = 0; n < taken.length; n++) {
    const [x, z] = midOf(n);
    const d2 = x * x + z * z;
    if (d2 < 900 || d2 > 13000) {
      taken[n] = 1;
      continue;
    }
    // An arm's length from the hole and from the rim, whatever one carries.
    const { out } = from(x, z);
    if (out < 0.009 || out > 0.989) taken[n] = 1;
  }
  const fill = (
    x: number,
    z: number,
    r: number,
    inside: (a: number, b: number) => boolean,
  ) => {
    for (let a = x - r; a <= x + r; a += CELL)
      for (let b = z - r; b <= z + r; b += CELL) {
        const n = cellOf(a, b);
        if (inside(...midOf(n))) taken[n] = 1;
      }
  };
  for (const s of SPOTS)
    if (s.room)
      fill(
        s.x,
        s.z,
        s.room + 0.3,
        (a, b) => Math.hypot(a - s.x, b - s.z) < s.room,
      );
  for (const p of PILLARS)
    fill(p.x, p.z, 1, (a, b) => Math.hypot(a - p.x, b - p.z) < 0.55);
  for (const [x, , z] of GANTRY)
    fill(x, z, 2.6, (a, b) => Math.hypot(a - x, b - z) < 2);
  for (const [x, , z] of LAMPS) taken[cellOf(x, z)] = 1;
  // All of such a cell counts; but of a house only the walls, or they would be a cell too thick.
  for (let n = 0; n < fine.length; n++) if (taken[n]) fine[n] = 0x1ffffff;
  for (const l of [...LOTS, ...LANDMARKS])
    fill(
      l.x,
      l.z,
      Math.hypot(l.w, l.d) / 2 + 0.3,
      (a, b) => reach(l, a, b) < 0.05,
    );
  const t = { cell: taken, fine };
  for (const l of [...LOTS, ...LANDMARKS]) {
    const [c, s] = [Math.cos(l.face), Math.sin(l.face)];
    const put = (r: number, o: number) =>
      hit(t, l.x + c * r + s * o, l.z - s * r + c * o);
    for (let r = -l.w / 2; r <= l.w / 2; r += 0.1)
      for (const o of [-l.d / 2, l.d / 2]) put(r, o);
    for (let o = -l.d / 2; o <= l.d / 2; o += 0.1)
      for (const r of [-l.w / 2, l.w / 2]) put(r, o);
  }
  return t;
};

// ── errands ──────────────────────────────────────────────────────────
export interface Kind {
  id: string;
  /** what is seen of it, in a short plain line; {a} and {b} are where it begins and ends */
  say: string;
  from: readonly string[];
  to: readonly string[];
  /** what is said of them on the way back, when `say` is no longer true */
  home?: string;
  /** what is carried there, and back */
  out: Prop | null;
  back: Prop | null;
  /** what is done here, and there, and with what in the hand */
  here: Act;
  there: Act;
  tool?: Prop;
  hers?: Prop;
  /** at most so many of them */
  most: number;
  folk?: readonly People[];
  /** in a hurry */
  fast?: number;
  small?: boolean;
  /** who goes along */
  with?: {
    lag: number;
    side: number;
    folk?: readonly People[];
    prop?: Prop | null;
    act?: Act;
  }[];
  night?: boolean;
}
const HOT = ["smelt", "forge", "smelter", "foundry"] as const;
export const KINDS: readonly Kind[] = [
  {
    ...{ id: "ore", say: "Wheels ore from {a} to {b}", most: 34 },
    ...{ from: ["mine", "hoist"], to: ["crusher", "mill", "smelt", "smelter"] },
    ...{
      out: "barrow",
      back: "barrow",
      here: "shovel",
      there: "heave",
      tool: "shovel",
    },
    night: true,
  },
  {
    ...{ id: "metal", say: "Takes new metal from {a} to {b}", most: 30 },
    ...{
      from: ["smelt", "smelter", "foundry"],
      to: ["hammers", "forge", "arms", "gizmo", "cutter"],
    },
    ...{ out: "ingots", back: null, here: "take", there: "give", night: true },
  },
  {
    ...{ id: "coal", say: "Takes coal from {a} to the fires of {b}", most: 32 },
    ...{
      from: ["mine", "store", "port"],
      to: [...HOT, "kiln", "glass", "cook", "boiler"],
    },
    ...{
      out: "coal",
      back: null,
      here: "shovel",
      there: "heave",
      tool: "shovel",
      night: true,
    },
  },
  {
    ...{
      id: "ash",
      say: "Takes ash from {a} to {b}, where mushrooms like it",
      most: 24,
    },
    ...{ from: [...HOT, "kiln", "arms"], to: ["farm", "mushrooms"] },
    ...{
      out: "ashes",
      back: "basket",
      here: "shovel",
      there: "shovel",
      tool: "shovel",
      hers: "shovel",
    },
  },
  {
    ...{ id: "water", say: "Carries water from {a} to {b}", most: 44 },
    ...{
      from: ["pump", "bath", "lifts"],
      to: ["home", "cook", "brew", "heal", "bed", "forge"],
    },
    ...{ out: "yoke", back: "yoke", here: "crank", there: "heave" },
  },
  {
    ...{ id: "bread", say: "Brings fresh loaves from {a} to {b}", most: 36 },
    ...{
      from: ["cook", "spit"],
      to: ["home", "bed", "watch", "guild", "school", "helm", "mine"],
    },
    ...{ out: "tray", back: null, here: "take", there: "give" },
  },
  {
    ...{
      id: "caps",
      say: "Picked glow-caps at {a}, and takes them to {b}",
      most: 30,
    },
    ...{
      from: ["farm", "mushrooms"],
      to: ["cook", "bazaar", "store", "heal", "home"],
    },
    ...{ out: "basket", back: null, here: "pluck", there: "give" },
  },
  {
    ...{
      id: "beer",
      say: "Carries a keg from {a} to {b}, without tasting it",
      most: 24,
    },
    ...{
      from: ["brew"],
      to: ["helm", "bed", "cook", "show", "guild", "home", "bath"],
    },
    ...{ out: "keg", back: null, here: "heave", there: "heave", night: true },
  },
  {
    ...{ id: "blades", say: "Takes new blades from {a} to {b}", most: 26 },
    ...{
      from: ["arms", "forge"],
      to: ["edges", "watch", "store", "port", "arms"],
    },
    ...{ out: "blades", back: null, here: "take", there: "give" },
  },
  {
    ...{ id: "cloth", say: "Brings a roll of cloth from {a} to {b}", most: 22 },
    ...{
      from: ["cloth"],
      to: ["home", "bed", "heal", "show", "store", "cloth"],
    },
    ...{ out: "roll", back: null, here: "take", there: "give" },
  },
  {
    ...{ id: "gears", say: "Takes a gear wheel from {a} to {b}", most: 26 },
    ...{
      from: ["gizmo", "cutter"],
      to: ["pump", "clock", "engine", "mill", "gizmo", "lifts", "lungs"],
    },
    ...{
      out: "wheel",
      back: null,
      here: "take",
      there: "crank",
      hers: "spanner",
    },
  },
  {
    ...{
      id: "word",
      say: "Runs with a letter from {a} to {b}",
      most: 20,
      fast: 1.55,
    },
    ...{
      from: ["guild", "port", "watch", "clock", "scales"],
      to: ["home", "guild", "store", "smelt", "patent", "mine", "craft"],
    },
    ...{ out: "letter", back: null, here: "take", there: "give" },
    ...{ folk: ["goblin", "goblin", "gnome"], night: true },
  },
  {
    ...{ id: "goods", say: "Delivers a box from {a} to {b}", most: 34 },
    ...{
      from: ["store", "port", "craft", "gem", "glass", "kiln", "dock"],
      to: ["home", "store", "show", "school", "bazaar", "patent", "scales"],
    },
    ...{ out: "box", back: null, here: "take", there: "give" },
  },
  {
    ...{
      id: "doctor",
      say: "Hurries from {a} to somebody ill at {b}",
      home: "Comes back to {a} from somebody ill at {b}",
      most: 10,
      fast: 1.2,
    },
    ...{ from: ["heal"], to: ["home", "bed", "mine", "forge"] },
    ...{ out: "bag", back: "bag", here: "wash", there: "take", night: true },
  },
  {
    ...{
      id: "soot",
      say: "Sweeps chimneys. Comes from {a}, and does {b} now",
      home: "Swept the chimneys of {b}. Goes back to {a}, black to the ears",
      most: 16,
    },
    ...{
      from: ["home", "craft"],
      to: ["home", "cook", "kiln", "bath", "brew"],
    },
    ...{
      out: "brush",
      back: "brush",
      here: "polish",
      there: "brush",
      tool: "rag",
      hers: "brush",
    },
    folk: ["goblin", "gnome"],
  },
  {
    ...{
      id: "ladder",
      say: "Two with one ladder, from {a} to {b}. Neither can see the other's face",
      home: "Two with one ladder, on the way back from {b} to {a}",
      most: 10,
    },
    ...{
      from: ["craft", "store", "port"],
      to: ["home", "show", "store", "guild", "pump"],
    },
    ...{
      out: "ladder",
      back: "ladder",
      here: "heave",
      there: "hammer",
      tool: "climb",
      hers: "climb",
    },
    with: [{ lag: 2.3, side: 0, act: "point" }],
  },
  {
    ...{
      id: "guard",
      say: "On guard, from {a} round by {b} and back",
      home: "On guard, from {a} round by {b} and back",
      most: 12,
    },
    ...{
      from: ["watch", "helm", "edges"],
      to: ["guild", "gem", "scales", "store", "bazaar", "lifts"],
    },
    ...{
      out: "spear",
      back: "spear",
      here: "peer",
      there: "peer",
      tool: "spear",
      hers: "spear",
    },
    ...{
      folk: ["orc", "orc", "troll"],
      night: true,
      with: [{ lag: 0.95, side: 0, prop: "spear", act: "peer" }],
    },
  },
  {
    ...{
      id: "young",
      say: "Sent from {a} to {b} for bread. The bread will be shorter when it gets home",
      home: "Sent from {a} to {b} for bread. The bread gets shorter on the way home",
      most: 12,
    },
    ...{ from: ["home", "school"], to: ["cook", "stall"] },
    ...{
      out: "basket",
      back: "bread",
      here: "laugh",
      there: "take",
      small: true,
      folk: ["goblin", "gnome"],
      fast: 1.35,
    },
    with: [
      { lag: 0.8, side: 0.26, prop: null, act: "laugh" },
      { lag: 1.5, side: -0.26, prop: "mug", act: "wave" },
    ],
  },
  {
    ...{
      id: "tour",
      say: "Guests from above, shown the way from {a} to {b} by somebody with an umbrella",
      home: "Guests from above, on the way back from {b} to {a}. The umbrella counts them",
      most: 8,
    },
    ...{
      from: ["dock", "port", "lifts", "bed"],
      to: [
        "clock",
        "engine",
        "patent",
        "edges",
        "helm",
        "bazaar",
        "show",
        "glass",
      ],
    },
    ...{
      out: "brolly",
      back: "brolly",
      here: "point",
      there: "point",
      tool: "brolly",
      hers: "brolly",
    },
    folk: ["goblin", "gnome"],
    with: [
      {
        lag: 1.2,
        side: 0.2,
        folk: ["human", "dwarf"],
        prop: "map",
        act: "admire",
      },
      { lag: 2.1, side: -0.2, folk: ["human"], prop: "bag", act: "admire" },
      {
        lag: 3,
        side: 0.1,
        folk: ["dwarf", "human"],
        prop: "mug",
        act: "scratch",
      },
    ],
  },
  {
    ...{
      id: "buys",
      say: "Lives at {a}. Thinks everything at the stall costs too much, and buys it",
      home: "Lives at {a}. Was at the stall, and tells everybody what it cost",
      most: 40,
    },
    ...{
      from: ["home"],
      to: ["stall"],
      out: "bag",
      back: "sack",
      here: "akimbo",
      there: "argue",
    },
  },
];
const KIND = new Map(KINDS.map((k) => [k.id, k]));
/** On the way back most have nothing, or the empty thing they brought it in. */
const homeOf = (k: Kind) =>
  k.home ??
  `Comes back from {b} to {a}, ${
    {
      barrow: "with the barrow",
      yoke: "with empty buckets",
      basket: "with a basket of glow-caps",
    }[k.back as string] ?? "with empty hands"
  }`;

/** One end of an errand: a building, a place, a stall, a lamp, a pillar or a stop, and the spot in front of it. */
export interface End {
  id: string;
  kind: "building" | "place" | "stall" | "lamp" | "pillar" | "stop";
  x: number;
  z: number;
  /** what one looks at there */
  look: XZ;
}
export type Step =
  | { go: true; a: number; b: number; secs: number; prop: Prop | null }
  | {
      go: false;
      s: number;
      secs: number;
      act: Act;
      prop: Prop | null;
      face: number;
      /** on a ladder */
      up?: number;
    };
export interface Walker {
  id: string;
  n: number;
  folk: People;
  /** 0 is out at every hour, 1 only in the middle of the day */
  late: number;
  /** one of `KINDS`, or what somebody does who stays where they are */
  errand: string;
  say: string;
  /** the same for the way back */
  home?: string;
  ends: [End, End];
  /** the way: x, z, and a height where it isn't the ground */
  pts: Float32Array;
  gone: Float32Array;
  long: number;
  steps: Step[];
  round: number;
  /** how far behind whoever goes first, and how far to the side */
  lag: number;
  side: number;
  /** units a second */
  speed: number;
  /** a child */
  small: number;
  /** the group they belong to: who goes first */
  lead: string;
  phase: number;
  /** the second of two with a ladder, who only holds it; and how far its middle is from the first */
  bears?: boolean;
  pair?: number;
}
export interface Stall extends End {
  face: number;
  sort: number;
}
/** A closed way for carts, the same way round for all of them. */
export interface Loop {
  id: string;
  use: string;
  pts: Float32Array;
  gone: Float32Array;
  long: number;
  stops: { s: number; end: End; job: "load" | "unload" | "on" | "off" }[];
}
const lengths = (pts: Float32Array) => {
  const gone = new Float32Array(pts.length / 3);
  for (let i = 1; i < gone.length; i++)
    gone[i] =
      gone[i - 1] +
      Math.hypot(pts[i * 3] - pts[i * 3 - 3], pts[i * 3 + 1] - pts[i * 3 - 2]);
  return gone;
};
const longOf = (pts: Float32Array) => lengths(pts)[pts.length / 3 - 1];
/** A point of a way, and how high the floor is there. */
export const pointAt = (
  pts: Float32Array,
  gone: Float32Array,
  s: number,
): [x: number, y: number, z: number] => {
  let [lo, hi] = [0, gone.length - 1];
  if (hi < 1)
    return [
      pts[0],
      Number.isNaN(pts[2]) ? ground(pts[0], pts[1]) : pts[2],
      pts[1],
    ];
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (gone[m] <= s) lo = m;
    else hi = m;
  }
  const f = clamp((s - gone[lo]) / (gone[hi] - gone[lo] || 1));
  const [a, b] = [lo * 3, hi * 3];
  const x = pts[a] + (pts[b] - pts[a]) * f;
  const z = pts[a + 1] + (pts[b + 1] - pts[a + 1]) * f;
  const [y0, y1] = [pts[a + 2], pts[b + 2]];
  const [p, q] = [Number.isNaN(y0), Number.isNaN(y1)];
  if (p && q) return [x, ground(x, z), z];
  const g0 = p ? ground(pts[a], pts[a + 1]) : y0;
  const g1 = q ? ground(pts[b], pts[b + 1]) : y1;
  return [x, g0 + (g1 - g0) * f, z];
};
const pack = (list: readonly (readonly number[])[]) =>
  new Float32Array(list.flatMap(([x, z, y]) => [x, z, y ?? NaN]));

/** What goes round in the streets: how wide a round it likes, over how many ring streets, and the longest it takes. */
const ROUNDS: readonly (readonly [
  use: string,
  turn: number,
  deep: number,
  most: number,
])[] = [
  ["bus", 34, 2, 150],
  ["ore", 40, 2, 130],
  ["forge", 22, 1, 100],
  ["ore", 34, 1, 120],
  ["snails", 14, 1, 80],
  ["ore", 34, 2, 130],
  ["wheel", 40, 2, 130],
  ["ore", 30, 1, 110],
  ["wheel", 34, 1, 120],
  ["wheel", 30, 2, 120],
  ["wheel", 26, 1, 110],
  ["wheel", 24, 1, 110],
];
/** How far a point is from a line between two others. */
const off = (p: XZ, a: XZ, b: XZ) => {
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
  const f = clamp(
    ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1),
  );
  return Math.hypot(p[0] - a[0] - dx * f, p[1] - a[1] - dz * f);
};
/** Everything that can be known of the streets once the city is drawn. The ways are found a few at a time. */
export class Streets {
  /** from the nearest solid thing */
  near: Float32Array;
  /** and for those on foot also from where carts go */
  foot = new Float32Array(0);
  private taken: Taken;
  readonly loops: Loop[] = [];
  readonly stalls: Stall[] = [];
  readonly walkers: Walker[] = [];
  /** heaps of ore by the road, where carts are filled and emptied */
  readonly heaps: { x: number; z: number; r: number }[] = [];
  private part: Int32Array = new Int32Array(0);
  private cost = new Float32Array(WIDE * WIDE);
  private mark = new Int32Array(WIDE * WIDE);
  private back = new Int32Array(WIDE * WIDE);
  private turn = 0;
  private todo: (() => void)[] = [];
  private count: Record<string, number> = {};
  private ends = new Map<string, number>();

  constructor(soups: Iterable<ArrayLike<number>>) {
    const taken = known();
    drawn(soups, taken);
    this.near = distances(taken.cell);
    this.taken = taken;
    this.markets(taken);
    this.near = distances(taken.cell);
    this.going = this.all();
  }
  /** Finds some more of the ways. True when all are there. */
  work(ms = Infinity): boolean {
    const t = performance.now();
    while (!this.ready && performance.now() - t < ms)
      this.ready = !!this.going.next().done;
    return this.ready;
  }
  ready = false;
  private going: Generator<void>;
  private *all(): Generator<void> {
    yield* this.rounds();
    const carts = new Uint8Array(WIDE * WIDE);
    for (const l of this.loops)
      for (let s = 0; s < l.long; s += CELL * 0.6) {
        const [x, , z] = pointAt(l.pts, l.gone, s);
        carts[cellOf(x, z)] = 1;
      }
    const off = distances(carts);
    this.foot = this.near.map((d, n) => Math.min(d, off[n] - CART_WIDE));
    for (const { x, z, r } of this.heaps) {
      const k = Math.ceil((r + 1) / CELL);
      const n = cellOf(x, z);
      for (let q = -k; q <= k; q++)
        for (let p = -k; p <= k; p++) {
          const m = n + p + q * WIDE;
          this.foot[m] = Math.min(
            this.foot[m],
            Math.max(0, Math.hypot(p, q) * CELL - r),
          );
        }
    }
    yield;
    this.part = this.parts(this.foot, BODY_WIDE)[0];
    this.plan();
    for (const f of this.todo) {
      f();
      yield;
    }
  }

  // ── looking for a way ──
  /** From one cell to another where there is so much room. `own` makes everybody's way a little their own. */
  private way(
    from_: XZ,
    to: XZ,
    room: Float32Array,
    {
      need = BODY_WIDE,
      like = 0.8,
      own = 0,
      most = 90000,
      bar = null as Uint8Array | null,
    } = {},
  ): XZ[] | null {
    const [a, b] = [cellOf(...from_), cellOf(...to)];
    if (room[a] < need || room[b] < need) return null;
    const { cost, mark, back } = this;
    const turn = ++this.turn;
    const [bi, bj] = [b % WIDE, Math.floor(b / WIDE)];
    const lists: number[][] = [];
    const guess = (n: number) =>
      Math.hypot((n % WIDE) - bi, Math.floor(n / WIDE) - bj);
    const push = (n: number, c: number) => {
      const k = Math.floor((c + guess(n)) * 2);
      (lists[k] ??= []).push(n);
    };
    cost[a] = 0;
    mark[a] = turn;
    back[a] = -1;
    push(a, 0);
    let seen = 0;
    for (let k = 0; k < lists.length; k++) {
      const list = lists[k];
      while (list?.length) {
        const n = list.pop()!;
        if (n === b) {
          const out: XZ[] = [];
          for (let m = b; m >= 0; m = back[m]) out.push(midOf(m));
          return out.reverse();
        }
        if (Math.floor((cost[n] + guess(n)) * 2) < k) continue; // found again on a better way
        if (++seen > most) return null;
        for (let d = 0; d < 8; d++) {
          const [p, q] = AROUND[d];
          const m = n + p + q * WIDE;
          const r = room[m];
          if (r < need || bar?.[m]) continue;
          let l = d < 4 ? 1 : Math.SQRT2;
          if (r < like) l *= 1 + ((like - r) / like) * 1.6;
          if (own) {
            const [i, j] = [(m % WIDE) >> 2, Math.floor(m / WIDE) >> 2];
            l *= 1 + 0.55 * (((i * 73 + j * 151 + own * 37) % 17) / 17);
          }
          const c = cost[n] + l;
          if (mark[m] === turn && cost[m] <= c + 1e-3) continue;
          mark[m] = turn;
          cost[m] = c;
          back[m] = n;
          push(m, c);
        }
      }
    }
    return null;
  }
  /** Whether one can't get far from there: quicker to find out than by looking for the way. */
  private shut(from_: XZ, to: XZ, need: number, bar: Uint8Array) {
    const { mark, back } = this;
    const turn = ++this.turn;
    const goal = cellOf(...to);
    let [top, many] = [1, 0];
    back[0] = cellOf(...from_);
    mark[back[0]] = turn;
    while (many < top && top < 5000) {
      const n = back[many++];
      if (n === goal) return false;
      for (const m of [n - 1, n + 1, n - WIDE, n + WIDE])
        if (mark[m] !== turn && this.near[m] >= need && !bar[m]) {
          mark[m] = turn;
          back[top++] = m;
        }
    }
    return top < 5000;
  }
  /** Without the corners of the cells: nobody walks like a rook. */
  private round_(
    pts: XZ[],
    room: Float32Array,
    need: number,
    closed = false,
  ): XZ[] {
    const clear = (a: XZ, b: XZ, by: number) => {
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (CELL * 0.6));
      for (let i = 0; i <= n; i++)
        if (
          room[
            cellOf(
              a[0] + ((b[0] - a[0]) * i) / n,
              a[1] + ((b[1] - a[1]) * i) / n,
            )
          ] < by
        )
          return false;
      return true;
    };
    let out: XZ[] = [pts[0]];
    for (let i = 0; i < pts.length - 1; ) {
      let j = Math.min(pts.length - 1, i + 26);
      while (
        j > i + 1 &&
        !clear(
          pts[i],
          pts[j],
          Math.min(need + 0.18, Math.max(need, room[cellOf(...pts[i])])),
        )
      )
        j--;
      out.push(pts[j]);
      i = j;
    }
    for (let n = 0; n < 3; n++) {
      const next: XZ[] = closed ? [] : [out[0]];
      const many = out.length;
      for (let i = 0; i < many - (closed ? 0 : 1); i++) {
        const [a, b] = [out[i], out[(i + 1) % many]];
        const far = Math.hypot(b[0] - a[0], b[1] - a[1]);
        // A long straight stays one: only so much of it is given to each corner.
        const f = Math.min(0.25, (closed ? 1.5 : 0.9) / (far || 1));
        const P = (t: number): XZ => [
          a[0] + (b[0] - a[0]) * t,
          a[1] + (b[1] - a[1]) * t,
        ];
        next.push(P(f), P(1 - f));
      }
      if (!closed) next.push(out[many - 1]);
      if (next.some((p, i) => i && !clear(next[i - 1], p, need - 0.04))) break;
      out = next;
    }
    return out;
  }
  /** The nearest cell with so much room to where one would like to stand. */
  private spot(
    x: number,
    z: number,
    room: Float32Array,
    need: number,
    far: number,
    ok?: (p: XZ, n: number) => boolean,
  ): XZ | null {
    let best: XZ | null = null;
    let least = far;
    const r = Math.ceil(far / CELL);
    const n0 = cellOf(x, z);
    for (let q = -r; q <= r; q++)
      for (let p = -r; p <= r; p++) {
        const n = n0 + p + q * WIDE;
        if (n < 0 || n >= room.length || room[n] < need) continue;
        const at = midOf(n);
        const d = Math.hypot(at[0] - x, at[1] - z);
        if (d < least && (!ok || ok(at, n))) [best, least] = [at, d];
      }
    return best;
  }

  // ── stalls ──
  private markets(taken: Taken) {
    const put = (x: number, z: number, look: XZ) => {
      const p = this.spot(x, z, this.near, 1.75, 7);
      if (!p || this.stalls.some((s) => Math.hypot(s.x - p[0], s.z - p[1]) < 9))
        return;
      const face = Math.atan2(look[0] - p[0], look[1] - p[1]);
      const n = this.stalls.length;
      this.stalls.push({
        id: `stall ${n}`,
        kind: "stall",
        x: p[0],
        z: p[1],
        look: p,
        face,
        sort: n % 4,
      });
      for (let a = -0.8; a <= 0.8; a += 0.12)
        for (let b = -0.4; b <= 0.4; b += 0.12)
          hit(
            taken,
            p[0] + Math.cos(face) * a + Math.sin(face) * b,
            p[1] - Math.sin(face) * a + Math.cos(face) * b,
          );
    };
    for (const id of [
      "bazaar",
      "scales",
      "helm",
      "edges",
      "clock",
      "patent",
      "engine",
      "lifts",
      "glass",
      "dock",
    ]) {
      const s = SPOT[id];
      for (const by of [0.7, -0.9, 2.4]) {
        const a = s.a + Math.PI + by;
        put(
          s.x + Math.sin(a) * (s.room + 2.4),
          s.z + Math.cos(a) * (s.room + 2.4),
          [s.x, s.z],
        );
      }
    }
    for (const b of BUILDINGS)
      if (
        (b.role === "store" || b.role === "cook") &&
        b.part !== "cliffs" &&
        dice(b.x * 3.1 + b.z) > 0.55 &&
        this.stalls.length < 34
      )
        put(
          b.x + Math.sin(b.face) * (b.d / 2 + 2.6),
          b.z + Math.cos(b.face) * (b.d / 2 + 2.6),
          [b.x, b.z],
        );
  }

  // ── the ways of the carts ──
  /** The parts of the city that hang together where there is so much room, and how large each is. */
  private parts(
    room: Float32Array,
    need: number,
    bar?: Uint8Array,
  ): [Int32Array, number[]] {
    const part = new Int32Array(WIDE * WIDE);
    const heap = new Int32Array(WIDE * WIDE);
    const size = [0];
    let nth = 0;
    for (let a = 0; a < part.length; a++) {
      if (part[a] || room[a] < need || bar?.[a]) continue;
      nth++;
      let [top, many] = [0, 0];
      heap[top++] = a;
      part[a] = nth;
      while (top) {
        const n = heap[--top];
        many++;
        for (const m of [n - 1, n + 1, n - WIDE, n + WIDE])
          if (
            m > 0 &&
            m < part.length &&
            !part[m] &&
            room[m] >= need &&
            !bar?.[m]
          ) {
            part[m] = nth;
            heap[top++] = m;
          }
      }
      size[nth] = many;
    }
    return [part, size];
  }
  /** How far a point is from the middle of a round. */
  private off(l: Loop, x: number, z: number) {
    let best = Infinity;
    for (let i = 0; i < l.pts.length; i += 3)
      best = Math.min(best, Math.hypot(l.pts[i] - x, l.pts[i + 1] - z));
    return best;
  }
  private stamp(bar: Uint8Array, x: number, z: number, r: number, v = 1) {
    const [k, n] = [Math.ceil(r / CELL), cellOf(x, z)];
    for (let q = -k; q <= k; q++)
      for (let p = -k; p <= k; p++)
        if ((p * p + q * q) * CELL * CELL <= r * r) bar[n + p + q * WIDE] = v;
  }
  /** Round some blocks of houses, from one ring street to another. Tried here and there until there are enough. */
  private *rounds(): Generator<void> {
    const need = CART_WIDE;
    const bar = new Uint8Array(WIDE * WIDE);
    // Nobody drives through those who stand at a stall and argue.
    for (const s of this.stalls) this.stamp(bar, s.x, s.z, 2);
    let [part, big] = this.parts(this.near, need, bar);
    let main = 0;
    const want = [...ROUNDS];
    for (let go = 0; go < 2400 && want.length; go++) {
      if (go % 3 === 2) yield;
      const [use, wide, deep, most] = want[go % Math.min(want.length, 4)];
      const i = Math.floor(dice(go * 3.7) * (RINGS.length - deep));
      const [u0, u1] = [RINGS[i], RINGS[i + deep]];
      const t0 = dice(go * 5.9) * 360;
      const turn =
        (wide * (0.75 + dice(go * 7.3) * 0.5)) / (0.6 + (u0 + u1) * 0.9);
      const corners: XZ[] = [onStone(t0, u0), onStone(t0 + turn, u1)];
      if (go % 2) corners.reverse();
      const firm: XZ[] = [];
      for (const [x, z] of corners) {
        const p = this.spot(x, z, this.near, need + 0.06, 9, (_, n) =>
          firm.length ? part[n] === main : big[part[n]] > 1500,
        );
        if (!p) break;
        if (!firm.length) main = part[cellOf(...p)];
        firm.push(p);
      }
      if (firm.length < corners.length) continue;
      // Nowhere twice: where it has been is closed to it, but for the last few steps.
      const all: XZ[] = [];
      const mine = bar.slice();
      let whole = true;
      for (let k = 0; k < firm.length && whole; k++) {
        const end = firm[(k + 1) % firm.length];
        if (k === firm.length - 1) this.stamp(mine, ...end, 3, 0);
        const shut =
          k > 0 &&
          (this.shut(firm[k], end, need, mine) ||
            this.shut(end, firm[k], need, mine));
        const leg = shut
          ? null
          : this.way(firm[k], end, this.near, {
              need,
              like: 1.4,
              bar: mine,
              most: 16000,
            });
        if (!leg) whole = false;
        else {
          all.push(...leg.slice(0, -1));
          for (let m = 0; m < all.length - 14; m += 3)
            this.stamp(mine, ...all[m], 1.5);
          if (k === firm.length - 2)
            for (const o of all.slice(0, 14)) this.stamp(mine, ...o, 1.2, 0);
        }
      }
      const loop = whole && this.trim(all);
      if (!loop) continue;
      const pts = pack([...loop, loop[0]]);
      const gone = lengths(pts);
      const long = gone[gone.length - 1];
      if (long < 30 || long > most || !this.apart(pts, gone, long)) continue;
      want.splice(go % Math.min(want.length, 4), 1);
      const nth = this.loops.filter((l) => l.use === use).length + 1;
      const it: Loop = { id: `${use} ${nth}`, use, pts, gone, long, stops: [] };
      this.stops(it);
      this.loops.push(it);
      if (use === "ore")
        for (const { s, end } of it.stops) {
          const [x, , z] = pointAt(
            pts,
            gone,
            s - 2.3 < 0 ? s - 2.3 + long : s - 2.3,
          );
          const p = this.spot(
            x + (end.look[0] - x) * 0.2,
            z + (end.look[1] - z) * 0.2,
            this.near,
            0.75,
            4,
            ([a, b], n) => !bar[n] && this.off(it, a, b) > 2.1,
          );
          if (p) this.heaps.push({ x: p[0], z: p[1], r: 0.6 });
        }
      for (let s = 0; s < long; s += 0.4) {
        const [x, , z] = pointAt(pts, gone, s);
        this.stamp(bar, x, z, 1.3);
      }
      [part, big] = this.parts(this.near, need, bar);
    }
  }
  /** Takes out spurs, where a way goes in somewhere and comes out again, and makes it round. */
  private trim(all: XZ[]): XZ[] | null {
    let pts = all;
    for (let go = 0; go < 12; go++) {
      let cut = false;
      for (let i = 0; i < pts.length && !cut; i += 2)
        for (
          let j = i + 12;
          j < Math.min(pts.length, i + pts.length * 0.4);
          j += 2
        )
          if (Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]) < 1.5) {
            // The last such pair is where the spur begins.
            let k = j;
            for (let m = j; m < Math.min(pts.length, i + pts.length * 0.4); m++)
              if (
                Math.hypot(pts[i][0] - pts[m][0], pts[i][1] - pts[m][1]) < 1.5
              )
                k = m;
            const straight = Math.abs(k - i) * CELL;
            if (straight < 3.2) continue;
            pts = [...pts.slice(0, i + 1), ...pts.slice(k)];
            cut = true;
            break;
          }
      if (!cut) break;
    }
    if (pts.length < 100) return null;
    return this.centre(this.round_(pts, this.near, CART_WIDE, true));
  }
  /** Moves a round away from walls to the middle of the free ground, where the cells alone are too coarse. */
  private centre(pts: XZ[]): XZ[] | null {
    const {
      near,
      taken: { fine },
    } = this;
    // To the nearest wall, up to 1.1: exact to a hand's breadth.
    const far = (x: number, z: number) => {
      const c = cellOf(x, z);
      if (near[c] > 1.5) return 1.1;
      let best = 1.1;
      for (let q = -4; q <= 4; q++)
        for (let p = -4; p <= 4; p++) {
          const n = c + p + q * WIDE;
          let bits = fine[n];
          if (!bits) continue;
          const [x0, z0] = midOf(n);
          if (Math.hypot(x0 - x, z0 - z) > best + 0.18) continue;
          for (let k = 0; bits; k++, bits >>>= 1)
            if (bits & 1)
              best = Math.min(
                best,
                Math.hypot(
                  x0 + ((k % 5) - 2) * FINE - x,
                  z0 + (Math.floor(k / 5) - 2) * FINE - z,
                ),
              );
        }
      return best;
    };
    const line = pack([...pts, pts[0]]);
    const gone = lengths(line);
    const many = Math.ceil(gone[gone.length - 1] / 0.5);
    let at = Array.from({ length: many }, (_, i): XZ => {
      const [x, , z] = pointAt(line, gone, (i / many) * gone[gone.length - 1]);
      return [x, z];
    });
    for (let go = 0; go < 24; go++) {
      const room = at.map(([x, z]) => far(x, z));
      // Not worth the trouble.
      if (Math.min(...room) < (go > 11 ? 0.42 : 0.2)) return null;
      at = at.map(([x, z], i) => {
        const [a, b] = [at[(i + many - 1) % many], at[(i + 1) % many]];
        const to: XZ = [
          x + ((a[0] + b[0]) / 2 - x) * 0.4,
          z + ((a[1] + b[1]) / 2 - z) * 0.4,
        ];
        if (room[i] >= 1.1) return to;
        const [u, v] = [
          far(x + 0.2, z) - far(x - 0.2, z),
          far(x, z + 0.2) - far(x, z - 0.2),
        ];
        const push = ((1.1 - room[i]) * 0.2) / (Math.hypot(u, v) || 1);
        return [to[0] + u * push, to[1] + v * push];
      });
    }
    // Between two of its points as well, where it cuts a corner; and the middle of free ground may be another round's way.
    const others = this.loops.flatMap((l) => {
      const all: XZ[] = [];
      for (let g = 0; g < l.long; g += 0.4) {
        const [x, , z] = pointAt(l.pts, l.gone, g);
        all.push([x, z]);
      }
      return all;
    });
    return at.every(([x, z], i) => {
      const [u, v] = at[(i + 1) % many];
      const mid: XZ = [(x + u) / 2, (z + v) / 2];
      return (
        far(x, z) > CART_WIDE + 0.02 &&
        far(...mid) > CART_WIDE &&
        others.every(([a, b]) => Math.hypot(a - x, b - z) > 1.1)
      );
    })
      ? at
      : null;
  }
  /** No part of a round is so near to another part of it that two carts would touch. */
  private apart(pts: Float32Array, gone: Float32Array, long: number) {
    const at: [number, number][] = [];
    for (let s = 0; s < long; s += 0.6) {
      const [x, , z] = pointAt(pts, gone, s);
      at.push([x, z]);
    }
    return at.every((a, i) =>
      at.every((b, j) => {
        const by = Math.abs(i - j) * 0.6;
        return (
          Math.min(by, long - by) < 5 ||
          Math.hypot(a[0] - b[0], a[1] - b[1]) > 1.9
        );
      }),
    );
  }
  /** Where a round comes by somebody who needs it. */
  private stops(l: Loop) {
    const [on, off]: [string[], string[]] = {
      ore: [
        ["mine", "hoist", "port", "store"],
        ["crusher", "smelter", "mill", "smelt", "forge", "hammers", "foundry"],
      ],
      wheel: [
        ["gizmo", "home", "clock", "patent", "engine"],
        ["guild", "cook", "store", "bath", "helm", "dock"],
      ],
      bus: [
        ["home", "bed"],
        ["dock", "bazaar", "scales", "guild", "cook"],
      ],
      snails: [["home"], ["home"]],
      forge: [
        ["forge", "arms", "home"],
        ["home", "mine", "store"],
      ],
    }[l.use] as [string[], string[]];
    const find = (roles: string[], but: number | null) => {
      let best: { s: number; end: End; d: number } | null = null;
      for (const b of [...BUILDINGS, ...SPOTS]) {
        const role = "role" in b ? b.role : b.id;
        if (!roles.includes(role) || ("part" in b && b.part === "cliffs"))
          continue;
        const rough = Math.hypot(b.x - l.pts[0], b.z - l.pts[1]);
        if (rough > 80) continue;
        const deep = "room" in b ? b.room : b.d / 2;
        for (let s = 0; s < l.long; s += 1.5) {
          if (but !== null) {
            const by = Math.abs(s - but);
            if (Math.min(by, l.long - by) < l.long * 0.25) continue;
          }
          const [x, , z] = pointAt(l.pts, l.gone, s);
          const d = Math.hypot(b.x - x, b.z - z) - deep + dice(b.x) * 0.5;
          if (!best || d < best.d)
            best = {
              s,
              d,
              end: {
                id: b.id,
                kind: "role" in b ? "building" : "place",
                x,
                z,
                look: [b.x, b.z],
              },
            };
        }
      }
      return best;
    };
    const a = find(on, null);
    if (a)
      l.stops.push({
        s: a.s,
        end: a.end,
        job: l.use === "ore" ? "load" : "on",
      });
    const b = find(off, a?.s ?? 0);
    if (b)
      l.stops.push({
        s: b.s,
        end: b.end,
        job: l.use === "ore" ? "unload" : "off",
      });
    l.stops.sort((p, q) => p.s - q.s);
  }

  // ── who goes where ──
  private endOf(id: string, to?: XZ, need = BODY_WIDE): End | null {
    const stall = this.stalls.find((s) => s.id === id);
    if (stall) return stall;
    const s = SPOT[id];
    if (s) {
      if (!s.room) return null;
      const a = to ? Math.atan2(to[0] - s.x, to[1] - s.z) : s.face;
      for (const by of [0, 0.35, -0.35, 0.8, -0.8, 1.4, -1.4]) {
        const p = this.spot(
          s.x + Math.sin(a + by) * (s.room + 0.5),
          s.z + Math.cos(a + by) * (s.room + 0.5),
          this.foot,
          Math.max(0.4, need),
          1,
        );
        if (p) return { id, kind: "place", x: p[0], z: p[1], look: [s.x, s.z] };
      }
      return null;
    }
    const b = BUILDING[id];
    if (!b || b.part === "cliffs") return null;
    const [sin, cos] = [Math.sin(b.face), Math.cos(b.face)];
    for (const right of [0, 0.7, -0.7]) {
      const [x, z] = [
        b.x + cos * right + sin * (b.d / 2 + 0.55),
        b.z - sin * right + cos * (b.d / 2 + 0.55),
      ];
      // Before its front, and not round the corner.
      const p = this.spot(
        x,
        z,
        this.foot,
        need,
        need > BODY_WIDE ? 1.6 : 1.1,
        ([p0, q0]) => sin * (p0 - b.x) + cos * (q0 - b.z) > b.d / 2,
      );
      if (p)
        return {
          id,
          kind: "building",
          x: p[0],
          z: p[1],
          look: [b.x + cos * right, b.z - sin * right],
        };
    }
    return null;
  }
  private add(
    w: Omit<Walker, "id" | "n" | "gone" | "long" | "round" | "phase"> & {
      phase?: number;
    },
    more: Partial<Walker> = {},
  ): Walker {
    const n = this.walkers.length;
    const gone = lengths(w.pts);
    const it: Walker = {
      ...{
        phase: dice(n * 5.3),
        ...w,
        ...more,
        n,
        id: `walker ${n}`,
        gone,
        long: gone[gone.length - 1],
      },
      round: w.steps.reduce((s, x) => s + x.secs, 0),
    };
    if (!it.lead) it.lead = it.id;
    this.walkers.push(it);
    return it;
  }
  private plan() {
    const { todo } = this;
    // Those who stay where they are: at a stall, at a leg of a trough, by the road where the carts are loaded.
    for (const s of this.stalls) todo.push(() => this.stall(s));
    for (const l of this.loops)
      for (const s of l.stops) todo.push(() => this.hands(l, s));
    for (const [i, p] of PILLARS.entries())
      if (i % 3 === 0) todo.push(() => this.crew(p.x, p.z, i));
    for (let i = 0; i < 9; i++) todo.push(() => this.lamps(i));
    for (const b of BRIDGES)
      if (b.wide >= 2.6 && b.span !== "rail") todo.push(() => this.bridge(b.n));
    // Everybody else has somewhere to go. Each building sends somebody, in an order without a pattern.
    const by = new Map<string, Kind[]>();
    for (const k of KINDS)
      for (const r of k.from) by.set(r, [...(by.get(r) ?? []), k]);
    const all: { id: string; role: string; x: number; z: number }[] = [
      ...BUILDINGS.filter((b) => b.part !== "cliffs"),
      ...SPOTS.filter((s) => s.room).map((s) => ({
        id: s.id,
        role: s.id,
        x: s.x,
        z: s.z,
      })),
    ];
    const order = (salt: number) =>
      [...all].sort(
        (a, b) =>
          dice(a.x * 1.3 + a.z * 2.1 + salt) -
          dice(b.x * 1.3 + b.z * 2.1 + salt),
      );
    for (const salt of [1, 2, 3, 4, 5, 6, 7])
      for (const [i, b] of order(salt).entries())
        todo.push(() => {
          const kinds = (by.get(b.role) ?? []).filter(
            (k) => (this.count[k.id] ?? 0) < k.most,
          );
          if (!kinds.length || this.walkers.length >= CROWD) return;
          // What is rarest so far comes first, more or less.
          const k = kinds
            .map((k, j) => ({
              k,
              v:
                (this.count[k.id] ?? 0) / k.most +
                dice(i * 3.7 + j + salt) * 0.4,
            }))
            .sort((p, q) => p.v - q.v)[0].k;
          this.send(k, b, all, i * 7 + salt);
        });
  }
  private send(
    k: Kind,
    b: { id: string; x: number; z: number },
    all: readonly { id: string; role: string; x: number; z: number }[],
    n: number,
  ) {
    const list: { id: string; role: string; x: number; z: number }[] =
      k.to.includes("stall")
        ? [
            ...all,
            ...this.stalls.map((s) => ({
              id: s.id,
              role: "stall",
              x: s.x,
              z: s.z,
            })),
          ]
        : [...all];
    const load = k.out === "yoke" || k.out === "barrow";
    const to = list
      .filter((o) => o.id !== b.id && k.to.includes(o.role))
      .map((o) => ({ o, d: Math.hypot(o.x - b.x, o.z - b.z) }))
      .filter((x) => x.d > 7 && x.d < 46)
      // Not too near and not too far, and not all of them to the same door.
      .map((x) => ({
        ...x,
        v:
          Math.abs(x.d - 20) / 20 +
          (this.ends.get(x.o.id) ?? 0) * 0.5 +
          dice(x.o.x + n) * 0.6,
      }))
      .sort((p, q) => p.v - q.v)
      // Whoever carries something wide has fewer doors to choose from.
      .slice(0, load ? 24 : 9);
    const own = load ? LOAD_WIDE : BODY_WIDE; // before a door as well as on the way
    const a = to.length ? this.endOf(b.id, [to[0].o.x, to[0].o.z], own) : null;
    if (!a || (this.ends.get(b.id) ?? 0) > 2) return;
    const part = this.part[cellOf(a.x, a.z)];
    for (const { o, d } of to) {
      const e = this.endOf(o.id, [a.x, a.z], own);
      if (!e) continue;
      let goal: XZ = [e.x, e.z];
      if (e.kind === "stall") {
        // On the side where the wares are, next to whoever is there already.
        const { face } = e as Stall;
        const nth = this.ends.get(e.id) ?? 0;
        if (nth > 2) continue;
        const side = [0.75, -0.75, 1.3][nth];
        const p = this.spot(
          ...([
            e.x + Math.sin(face) * 1 + Math.cos(face) * side,
            e.z + Math.cos(face) * 1 - Math.sin(face) * side,
          ] as const),
          ...([this.foot, own, 0.6] as const),
        );
        if (!p) continue;
        goal = p;
      }
      if (this.part[cellOf(...goal)] !== part) continue;
      const wide = load
        ? LOAD_WIDE
        : BODY_WIDE +
          Math.max(0, ...(k.with ?? []).map((x) => Math.abs(x.side)));
      const cells =
        this.way([a.x, a.z], goal, this.foot, {
          need: wide,
          own: n + 1,
          most: 60000,
        }) ??
        // Friends go in a row where it is narrow. A yoke doesn't get narrower.
        (load
          ? null
          : this.way([a.x, a.z], goal, this.foot, { own: n + 1, most: 60000 }));
      if (!cells || cells.length * CELL > d * 2.6 + 6) continue;
      this.ends.set(o.id, (this.ends.get(o.id) ?? 0) + 1);
      this.ends.set(b.id, (this.ends.get(b.id) ?? 0) + 1);
      this.go(
        k,
        a,
        {
          ...e,
          x: goal[0],
          z: goal[1],
          look: e.kind === "stall" ? [e.x, e.z] : e.look,
        },
        pack(this.round_(cells, this.foot, own)),
        n,
      );
      return;
    }
  }
  /** There with it, and back. */
  private go(
    k: Kind,
    a: End,
    b: End,
    pts: Float32Array,
    n: number,
    say = k.say,
  ) {
    const home = BUILDING[a.id]?.folk ?? SPOT[a.id]?.folk ?? "goblin";
    const who = (list?: readonly People[], m = 0): People =>
      list
        ? list[Math.floor(dice(n * 1.9 + m) * list.length) % list.length]
        : dice(n * 4.3 + m) < 0.8
          ? home
          : (["goblin", "gnome", "orc", "troll", "dwarf"] as const)[
              Math.floor(dice(n * 9.7 + m) * 5)
            ];
    const folk = who(k.folk);
    const small = k.small ? 0.66 : 1;
    const slow =
      k.out === "yoke" || k.out === "barrow" || k.out === "ashes" ? 0.88 : 1;
    const speed =
      STEPS[folk].pace *
      SIZE *
      BODY[folk] *
      (0.94 + dice(n * 2.9) * 0.16) *
      (k.fast ?? 1) *
      slow *
      (k.small ? 0.9 : 1);
    const lengths_ = lengths(pts);
    const long = lengths_[lengths_.length - 1];
    const lag = Math.max(0, ...(k.with ?? []).map((x) => x.lag));
    // Those who go together start one behind the other, and go back in that row: so nobody has to get past anybody.
    const ladder = k.id === "ladder";
    const from_ = lag;
    if (long < (ladder ? lag + 5 : Math.max(6, lag * 3.5))) return;
    const secs = (long - from_) / speed;
    let room = 0.4;
    for (let s = 0; s < long && lag; s += 0.4) {
      const [x, , z] = pointAt(pts, lengths_, s);
      room = Math.min(room, this.foot[cellOf(x, z)] - 0.34);
    }
    room = Math.max(0, room);
    const [t0, t1] = [5 + dice(n * 7.7) * 4, 6 + dice(n * 3.3) * 6];
    const face = (e: End, i: number) =>
      Math.atan2(e.look[0] - pts[i], e.look[1] - pts[i + 1]);
    const steps = (
      out: Prop | null,
      back: Prop | null,
      here: Act,
      there: Act,
      tool: Prop | null,
      hers: Prop | null,
    ): Step[] => [
      {
        go: false,
        s: from_,
        secs: t0,
        act: here,
        prop: tool,
        face: face(a, 0),
      },
      { go: true, a: from_, b: long, secs, prop: out },
      {
        go: false,
        s: long,
        secs: t1,
        act: there,
        prop: hers,
        face: face(b, pts.length - 3),
        ...(hers === "climb" ? { up: 0.42 } : {}),
      },
      { go: true, a: long, b: from_, secs, prop: back },
    ];
    const late = k.night ? dice(n * 6.1) * 0.55 : 0.15 + dice(n * 6.1) * 0.85;
    const first = this.add({
      ...{
        folk,
        late,
        errand: k.id,
        say,
        home: homeOf(k),
        ends: [a, b],
        pts,
        lag: 0,
        side: 0,
        speed,
        small,
        lead: "",
        ...(ladder ? { pair: -lag / 2 } : {}),
      },
      steps: steps(
        k.out,
        k.back,
        k.here,
        k.there,
        k.tool ?? null,
        k.hers ?? null,
      ),
    });
    this.count[k.id] = (this.count[k.id] ?? 0) + 1;
    for (const [i, x] of (k.with ?? []).entries()) {
      const act = x.act ?? "idle";
      const prop = x.prop ?? null;
      this.add({
        ...{
          folk: x.folk
            ? who(x.folk, i + 1)
            : k.id === "ladder"
              ? folk
              : who(k.folk, k.small ? i + 1 : 0),
        },
        ...{
          late,
          errand: k.id,
          say,
          home: homeOf(k),
          ends: [a, b],
          pts,
          lag: x.lag,
          side: Math.sign(x.side) * Math.min(Math.abs(x.side), room),
          speed,
          small,
          lead: first.id,
        },
        steps: ladder
          ? steps("ladder", "ladder", act, act, null, null)
          : steps(prop, prop, act, act, prop, prop),
        phase: first.phase,
        ...(ladder ? { bears: true } : {}),
      });
    }
  }
  /** Somebody who does their work on one spot, one thing after the other. */
  private stay(
    folk: People,
    errand: string,
    say: string,
    end: End,
    at: XZ,
    look: XZ,
    does: readonly [Act, Prop | null, number][],
    late: number,
    n: number,
  ) {
    if (this.foot[cellOf(...at)] < 0.2 && this.near[cellOf(...at)] < 0.2)
      return;
    const face = Math.atan2(look[0] - at[0], look[1] - at[1]);
    this.add({
      ...{
        folk,
        late,
        errand,
        say,
        ends: [end, end],
        pts: pack([at]),
        lag: 0,
        side: 0,
        speed: 1,
        small: 1,
        lead: "",
      },
      steps: does.map(([act, prop, secs], i) => ({
        go: false,
        s: 0,
        secs: secs + dice(n * 3 + i) * 3,
        act,
        prop,
        face,
      })),
    });
  }
  private stall(s: Stall) {
    const n = s.x * 3 + s.z;
    const [sin, cos] = [Math.sin(s.face), Math.cos(s.face)];
    const P = (right: number, out: number): XZ => [
      s.x + cos * right + sin * out,
      s.z - sin * right + cos * out,
    ];
    const folk = (["goblin", "goblin", "gnome", "orc"] as const)[
      Math.floor(dice(n) * 4)
    ];
    const wares = [
      "fried newts",
      "gears, hardly used",
      "knives, nearly sharp",
      "glow-caps by the cup",
    ][s.sort];
    this.stay(
      folk,
      "sells",
      `Sells ${wares}, and says it's the last one`,
      s,
      P(0, -0.72),
      P(0, 2),
      [
        ["hawk", null, 7],
        ["give", null, 4],
        ["argue", null, 6],
        ["polish", "rag", 4],
      ],
      dice(n * 2) * 0.6,
      n,
    );
    const at = this.spot(...P(0, 1), this.foot, BODY_WIDE, 0.5);
    if (at)
      this.stay(
        (["troll", "dwarf", "orc", "human"] as const)[
          Math.floor(dice(n * 5) * 4)
        ],
        "argues",
        `Argues about the price of ${wares}. It was lower yesterday`,
        s,
        at,
        [s.x, s.z],
        [
          ["argue", null, 8],
          ["scratch", null, 3],
          ["argue", "bag", 7],
          ["laugh", null, 3],
        ],
        0.2 + dice(n * 3) * 0.5,
        n + 1,
      );
  }
  /** Those who fill a cart, or empty it, and those who wait for one. */
  private hands(l: Loop, s: Loop["stops"][number]) {
    if (l.use === "snails") return;
    const [x, , z] = pointAt(l.pts, l.gone, s.s);
    const [p, , q] = pointAt(l.pts, l.gone, (s.s + 0.6) % l.long);
    const yaw = Math.atan2(p - x, q - z);
    const ore = l.use === "ore";
    const end: End = { ...s.end, kind: "stop" };
    for (const [i, side, behind] of [
      [0, 1, 2.6],
      [1, -1, 2.2],
    ] as const) {
      const want: XZ = [
        x + Math.cos(yaw) * side * 1.35 - Math.sin(yaw) * behind,
        z - Math.sin(yaw) * side * 1.35 - Math.cos(yaw) * behind,
      ];
      const at = this.spot(...want, this.foot, BODY_WIDE, 1.5);
      if (!at) continue;
      const n = s.s * 7 + i + l.long;
      const look: XZ = [x - Math.sin(yaw) * behind, z - Math.cos(yaw) * behind];
      const folk = (
        ore
          ? (["orc", "troll", "goblin"] as const)
          : (["gnome", "goblin", "human"] as const)
      )[Math.floor(dice(n) * 3)];
      if (ore)
        this.stay(
          folk,
          s.job,
          s.job === "load"
            ? "Shovels ore into the beast carts for {a}"
            : "Empties the beast carts for {a}",
          end,
          at,
          look,
          [
            ["shovel", "shovel", 14],
            ["scratch", "shovel", 3],
            ["shovel", "shovel", 12],
            ["drink", "mug", 4],
          ],
          dice(n * 2) * 0.4,
          n,
        );
      else if (l.use === "forge")
        this.stay(
          folk,
          "mended",
          "Waits for the walking forge with a broken pot",
          end,
          at,
          look,
          [
            ["idle", "bag", 6],
            ["peer", "bag", 5],
            ["akimbo", null, 5],
          ],
          0.3,
          n,
        );
      else
        this.stay(
          folk,
          "waits",
          l.use === "bus"
            ? "Waits for the troll with the seats. It stops here, by {a}"
            : "Waits to be picked up by {a}, and waves at every whistle",
          end,
          at,
          look,
          [
            ["wave", "bag", 5],
            ["peer", "bag", 6],
            ["akimbo", null, 5],
          ],
          0.25 + dice(n) * 0.4,
          n,
        );
    }
  }
  /** Three who mend a leg of the lava trough: one hits it, one turns it, and one knows better. */
  private crew(x: number, z: number, n: number) {
    const end: End = { id: `pillar ${n}`, kind: "pillar", x, z, look: [x, z] };
    const jobs: [string, [Act, Prop | null, number][]][] = [
      [
        "Hammers a leg of the lava trough straight",
        [
          ["hammer", "hammer", 14],
          ["scratch", null, 3],
        ],
      ],
      [
        "Tightens a leg of the lava trough",
        [
          ["crank", "spanner", 10],
          ["peer", null, 3],
          ["crank", "spanner", 8],
        ],
      ],
      [
        "Says how the others should mend the trough",
        [
          ["point", null, 6],
          ["argue", null, 6],
          ["akimbo", null, 4],
        ],
      ],
    ];
    const many = 2 + Math.round(dice(n * 1.7));
    const folk = (["orc", "gnome", "goblin"] as const)[n % 3];
    for (let i = 0, a = dice(n) * 6; i < many; i++, a += 2.1) {
      const at = this.spot(
        x + Math.sin(a) * 1.05,
        z + Math.cos(a) * 1.05,
        this.foot,
        BODY_WIDE,
        0.6,
      );
      if (at)
        this.stay(
          i ? (["gnome", "orc", "dwarf"] as const)[(n + i) % 3] : folk,
          "mends",
          jobs[i][0],
          end,
          at,
          [x, z],
          jobs[i][1],
          dice(n * 3) * 0.6,
          n * 3 + i,
        );
    }
  }
  /** From lamp to lamp with a short ladder, and home again. */
  private lamps(i: number) {
    const start = LAMPS[Math.floor(dice(i * 4.1 + 2) * LAMPS.length)];
    const homes = BUILDINGS.filter(
      (b) =>
        b.part !== "cliffs" && Math.hypot(b.x - start[0], b.z - start[2]) < 14,
    );
    const b = homes[Math.floor(dice(i * 7.3) * homes.length)];
    const a = b && this.endOf(b.id);
    if (!a) return;
    const part = this.part[cellOf(a.x, a.z)];
    let here: XZ = [a.x, a.z];
    const cells: XZ[] = [];
    const steps: Step[] = [];
    const seen = new Set<number>();
    const folk: People = i % 2 ? "goblin" : "gnome";
    const speed = STEPS[folk].pace * SIZE * BODY[folk];
    let s = 0;
    let last: End = a;
    const walk = (to: XZ): boolean => {
      const leg = this.way(here, to, this.foot, { most: 30000 });
      if (!leg || leg.length < 3) return false;
      const round = this.round_(leg, this.foot, BODY_WIDE);
      const long = longOf(pack(round));
      steps.push({
        go: true,
        a: s,
        b: s + long,
        secs: long / speed,
        prop: "rungs",
      });
      s += long;
      cells.push(...round.slice(cells.length ? 1 : 0));
      here = to;
      return true;
    };
    for (let k = 0; k < 6; k++) {
      let best: { n: number; at: XZ; d: number } | null = null;
      for (const [n, [x, , z]] of LAMPS.entries()) {
        const d = Math.hypot(x - here[0], z - here[1]);
        if (seen.has(n) || d > 13 || d < 2.5 || (best && d >= best.d)) continue;
        const at = this.spot(x, z, this.foot, BODY_WIDE, 0.75);
        if (at && this.part[cellOf(...at)] === part) best = { n, at, d };
      }
      if (!best) break;
      seen.add(best.n);
      const [x, , z] = LAMPS[best.n];
      if (!walk(best.at)) continue;
      const face = Math.atan2(x - best.at[0], z - best.at[1]);
      steps.push({
        go: false,
        s,
        secs: 6,
        act: "pull",
        prop: "climb",
        face,
        up: 0.42,
      });
      last = {
        id: `lamp ${best.n}`,
        kind: "lamp",
        x: best.at[0],
        z: best.at[1],
        look: [x, z],
      };
    }
    if (seen.size < 3 || !walk([a.x, a.z])) return;
    steps.push({
      go: false,
      s,
      secs: 9,
      act: "drink",
      prop: "mug",
      face: Math.atan2(a.look[0] - a.x, a.look[1] - a.z),
    });
    this.add({
      ...{
        folk,
        late: 0,
        errand: "lamps",
        say: "Lights the lamps with a ladder, one after the other. By the last one the first is out",
      },
      ...{
        ends: [a, last],
        pts: pack(cells),
        steps,
        lag: 0,
        side: 0,
        speed,
        small: 1,
        lead: "",
      },
    });
  }
  /** Over a bridge to the dwellings in the cavern wall. */
  private bridge(nth: number) {
    const b = BRIDGES[nth];
    const middle = along(b, 0);
    const feet = [-1, 1].map((i) => {
      const [x, , z] = along(b, 0, i * (b.wide / 2 - 0.24));
      return this.spot(x, z, this.foot, BODY_WIDE, 2.2, (p) => {
        // Straight up to the deck, and not through the lamp beside it.
        for (let f = 0.2; f < 1; f += 0.1)
          if (
            this.near[cellOf(p[0] + (x - p[0]) * f, p[1] + (z - p[1]) * f)] <
              0.24 &&
            from(p[0] + (x - p[0]) * f, p[1] + (z - p[1]) * f).out < 0.986
          )
            return false;
        return LAMPS.every(([lx, , lz]) => off([lx, lz], p, [x, z]) > 0.3);
      });
    });
    const doors = BUILDINGS.filter(
      (h) => h.part !== "cliffs" && h.role !== "home",
    )
      .map((h) => ({ h, d: Math.hypot(h.x - middle[0], h.z - middle[2]) }))
      .filter((x) => x.d < 26)
      .sort((p, q) => p.d - q.d);
    const cliffs = BUILDINGS.filter(
      (h) =>
        h.part === "cliffs" &&
        CLIFFS.some((c) => c.bridge === nth && c.x === h.x && c.z === h.z),
    );
    for (let i = 0; i < Math.min(4, cliffs.length * 2); i++) {
      const c = cliffs[i % cliffs.length];
      const from_ = doors[(i * 2) % Math.max(1, doors.length)];
      const foot = feet[i % 2];
      if (!foot) continue;
      const a = from_ && this.endOf(from_.h.id, foot);
      if (!a || this.part[cellOf(a.x, a.z)] !== this.part[cellOf(...foot)])
        continue;
      const cells = this.way([a.x, a.z], foot, this.foot, {
        own: nth * 9 + i + 1,
        most: 60000,
      });
      if (!cells) continue;
      const side = (i % 2 ? 1 : -1) * (b.wide / 2 - 0.24);
      const on: [number, number, number][] = [
        0.12 / b.long,
        0.25,
        0.5,
        0.75,
        1,
      ].flatMap((t, j, all) =>
        Array.from(
          { length: j < all.length - 1 ? 8 : 1 },
          (_, m): [number, number, number] => {
            const u = t + ((all[j + 1] ?? t) - t) * (m / 8);
            const [x, y, z] = along(b, u, side);
            return [x, z, y];
          },
        ),
      );
      const door: [number, number, number] = [
        c.x + Math.sin(c.face) * (c.d / 2 + 0.6),
        c.z + Math.cos(c.face) * (c.d / 2 + 0.6),
        b.b[1],
      ];
      const pts = pack([
        ...this.round_(cells, this.foot, BODY_WIDE),
        // On the stone up to its last step, and only then on the deck.
        ...[0.5, 1].map((f): [number, number] => {
          const [x, , z] = along(b, 0.02 / b.long, side);
          return [foot[0] + (x - foot[0]) * f, foot[1] + (z - foot[1]) * f];
        }),
        ...on,
        door,
      ]);
      const k = KIND.get(
        ["goods", "beer", "coal", "caps", "bread", "cloth"][(nth + i) % 6],
      )!;
      const say = `Takes ${{ goods: "a box", beer: "a keg", coal: "coal", caps: "glow-caps", bread: "bread", cloth: "cloth" }[k.id]} over the bridge, from {a} to {b}`;
      this.go(
        { ...k, night: true },
        a,
        {
          id: c.id,
          kind: "building",
          x: door[0],
          z: door[1],
          look: [c.x, c.z],
        },
        pts,
        nth * 11 + i + 5000,
        say,
      );
    }
  }
  /** For checks: how much room somebody has there. */
  room(x: number, z: number, carts = false) {
    return (carts ? this.near : this.foot)[cellOf(x, z)];
  }
}
const AROUND: readonly (readonly [number, number])[] = [
  ...([
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const),
  ...([
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ] as const),
];
/** How many are out in the middle of the day, more or less. */
export const CROWD = 540;
