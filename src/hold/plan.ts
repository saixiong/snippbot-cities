/** Walls, towers, gates, ramps, streets, the trolley, the springs and every house. Numbers only; `land.ts` is the ground. */
import {
  clamp,
  corners,
  dice,
  mix,
  overlap,
  RAD,
  reach,
  ROW,
  toLine,
  type Box,
  type P3,
  type XZ,
} from "./base";
import {
  at,
  BASE,
  BOUNDS,
  C,
  CLIMB,
  depth,
  edge,
  even,
  floorOf,
  FOLKS,
  from,
  HUNDRED_FEET,
  mountain,
  polar,
  radial,
  SPOT,
  SPOTS,
  WALL,
  type Folk,
  type Tier,
} from "./land";

/** Which way is out from the middle of the city. */
export const outward = (turn: number) => turn * RAD;

// ── ramps and stairs from one terrace to the next ────────────────────
export interface Ramp {
  id: string;
  /** from this terrace to the one over it */
  tier: 0 | 1 | 2;
  /** where it leaves the street, and where it comes to its gate */
  from: number;
  to: number;
  wide: number;
  /** mammoths and carts go up a ramp; stairs are steeper, for feet alone */
  kind: "ramp" | "stair";
}
export const RAMPS: readonly Ramp[] = [
  { id: "woolway", tier: 0, from: -88, to: -51, wide: 4.4, kind: "ramp" },
  { id: "broadway", tier: 0, from: 20, to: -11, wide: 4.4, kind: "ramp" },
  { id: "forgeway", tier: 0, from: 89, to: 54, wide: 4.4, kind: "ramp" },
  { id: "guardway", tier: 1, from: -98, to: -51, wide: 4, kind: "ramp" },
  { id: "longstair", tier: 1, from: 15, to: -12, wide: 3.2, kind: "stair" },
  { id: "silkway", tier: 1, from: 94, to: 47, wide: 4, kind: "ramp" },
  { id: "kingsway", tier: 2, from: -107, to: -45, wide: 3.8, kind: "ramp" },
  { id: "hundredsteps", tier: 2, from: -37, to: 3, wide: 3.4, kind: "stair" },
  { id: "stewardstair", tier: 2, from: 101, to: 57, wide: 3.2, kind: "stair" },
];
/** How long the even place before the gate is. */
export const LANDING = 5;
/** Its middle line from the street to the gate, one point for each unit or so, and how far along each is. */
export const rampLine = (r: Ramp): { p: P3; s: number; turn: number }[] => {
  const many = 160;
  const flat: { x: number; z: number; s: number; turn: number }[] = [];
  let s = 0;
  for (let i = 0; i <= many; i++) {
    const turn = mix(r.from, r.to, i / many);
    const [x, z] = at(r.tier, turn, 0.35 + r.wide / 2);
    const was = flat[i - 1];
    if (was) s += Math.hypot(x - was.x, z - was.z);
    flat.push({ x, z, s, turn });
  }
  // Its foot is level with the street beside it, so that one comes onto it from any side.
  const [sx, sz] = at(r.tier, r.from, 0.35 + r.wide + 3);
  // Where its foot is on the even ground of a place (the arena's, at the Steward's Stair), it starts at that ground.
  const place = SPOTS.find((q) => q.room && q.tier === r.tier && Math.hypot(q.x - flat[0].x, q.z - flat[0].z) < q.room + r.wide / 2 + 1.6);
  const foot = place ? place.y : floorOf(r.tier, sx, sz);
  even(r.tier, flat[0].x, flat[0].z, foot, r.wide / 2 + 1.6);
  const top = BASE[r.tier + 1];
  const climb = s - LANDING - 1;
  return flat.map(({ x, z, s: d, turn }) => ({
    ...{ s: d, turn },
    p: [x, mix(foot, top, clamp((d - 1) / climb)), z],
  }));
};
export const RAMP_LINES = new Map(RAMPS.map((r) => [r.id, rampLine(r)]));
/** On a ramp: how high one stands there, or null. */
export const onRamp = (x: number, z: number, slack = 0): number | null => {
  const { turn, r } = polar(x, z);
  for (const q of RAMPS) {
    const [a, b] = [Math.min(q.from, q.to), Math.max(q.from, q.to)];
    if (turn < a || turn > b) continue;
    const off = r - edge(q.tier + 1, turn);
    if (off < -slack || off > 0.5 + q.wide + slack) continue;
    const line = RAMP_LINES.get(q.id)!;
    const f = ((turn - q.from) / (q.to - q.from)) * (line.length - 1);
    const i = Math.min(line.length - 2, Math.floor(f));
    return mix(line[i].p[1], line[i + 1].p[1], f - i);
  }
  return null;
};

// ── gates ────────────────────────────────────────────────────────────
export interface Gate {
  id: string;
  /** whose wall it is in */
  tier: Tier;
  turn: number;
  wide: number;
  high: number;
  /** guards at it: more the higher one comes */
  guards: number;
  /** how it is reached from below */
  by: string;
}
export const GATES: readonly Gate[] = [
  ...(
    [
      ["maingate", -4, 5.6, 6.4],
      ["mammothgate", -68, 5, 6],
      ["pinegate", 69, 4.4, 5.4],
    ] as const
  ).map(([id, turn, wide, high]): Gate => ({
    ...{ id, tier: 0, turn, wide, high, guards: 4, by: "road" },
  })),
  ...RAMPS.map((r): Gate => {
    // The middle of the even place before it.
    const line = RAMP_LINES.get(r.id)!;
    const total = line[line.length - 1].s;
    const mid = line.find((q) => q.s >= total - LANDING / 2)!;
    return {
      id: `gate-${r.id}`,
      tier: (r.tier + 1) as Tier,
      turn: mid.turn,
      wide: r.kind === "ramp" ? 3.8 : 3,
      high: r.kind === "ramp" ? 5 : 4,
      guards: [0, 6, 8, 12][r.tier + 1],
      by: r.id,
    };
  }),
];
/** A road from the land up to each outer gate: on a solid bank, over the drop before the wall. */
export interface Road {
  gate: string;
  wide: number;
  pts: P3[];
}
export const ROADS: readonly Road[] = GATES.filter((g) => !g.tier).map(
  (g): Road => {
    const least = g.id === "maingate" ? 118 : 62;
    const r0 = edge(0, g.turn);
    const pts = Array.from({ length: 200 }, (_, i): P3 => {
      // It leaves the wall straight, then bends to the plain.
      const bend = Math.max(0, i - 14) ** 1.35 * (g.turn < -20 ? 0.09 : g.turn > 20 ? -0.09 : 0.035);
      const [x, z] = radial(g.turn + bend, r0 + i);
      const y = Math.max(mountain(x, z) + 0.35, -0.24 * Math.max(0, i - 5));
      return [x, y, z];
    });
    // Never steeper than a loaded beast can climb: where the land drops or rises faster, the bank is higher.
    for (let i = 1; i < pts.length; i++) pts[i][1] = Math.max(pts[i][1], pts[i - 1][1] - 0.3);
    // It goes on until its bank has come down to the snow, so it never ends in a cut face in the air.
    let end = least;
    while (end < pts.length - 1 && pts[end][1] - mountain(pts[end][0], pts[end][2]) > 0.45) end++;
    const out = pts.slice(0, end + 1);
    for (let i = out.length - 2; i > 0; i--) out[i][1] = Math.max(out[i][1], out[i + 1][1] - 0.3);
    return { gate: g.id, wide: g.wide + 0.8, pts: out };
  },
);

/** Where the track over the snow leaves the main road, as a point of it. */
export const FORK = 60;
/** From the end of the road at the Mammoth Gate over the snow to the main road: caravans go in by one and out by the other. */
export const SNOWWAY: readonly P3[] = (() => {
  const main = ROADS.find((r) => r.gate === "maingate")!.pts[FORK];
  const end = ROADS.find((r) => r.gate === "mammothgate")!.pts.slice(-1)[0];
  const [a, b] = [polar(end[0], end[2]), polar(main[0], main[2])];
  const pts = Array.from({ length: 201 }, (_, i): P3 => {
    const t = i / 200;
    const s = Math.sin(t * Math.PI);
    const [x, z] = radial(mix(a.turn, b.turn, t), mix(a.r, b.r, t) - s * 10 + Math.sin(t * 17) * 1.5 * s);
    return [x, mountain(x, z) + 0.12, z];
  });
  pts[0][1] = Math.max(pts[0][1], end[1]);
  // Level with the road where it meets it.
  for (const p of pts) if (Math.hypot(p[0] - main[0], p[2] - main[2]) < 4.8) p[1] = Math.max(p[1], main[1]);
  const flat = (i: number) => Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]) * 0.22;
  for (let i = 1; i < 201; i++) pts[i][1] = Math.max(pts[i][1], pts[i - 1][1] - flat(i));
  for (let i = 200; i > 0; i--) pts[i - 1][1] = Math.max(pts[i - 1][1], pts[i][1] - flat(i));
  return pts;
})();

// ── towers ───────────────────────────────────────────────────────────
export interface Tower {
  id: string;
  tier: Tier;
  turn: number;
  x: number;
  z: number;
  /** along the wall, from its left end */
  s: number;
  r: number;
  /** over the ground of its terrace */
  high: number;
  seed: number;
  /** one of the two beside a gate */
  gate?: string;
}
/** Distance along the outer face of a wall, by its angle. */
const walk = (tier: number) => {
  const [a, b] = BOUNDS[tier];
  const out: { turn: number; s: number }[] = [];
  let s = 0;
  let was: XZ | null = null;
  for (let turn = a; turn <= b + 1e-9; turn += 0.05) {
    const p = radial(turn, edge(tier, turn));
    if (was) s += Math.hypot(p[0] - was[0], p[1] - was[1]);
    was = p;
    out.push({ turn, s });
  }
  return out;
};
export const WALKED = [0, 1, 2, 3].map(walk);
const alongOf = (tier: number, turn: number) =>
  WALKED[tier].reduce((p, q) =>
    Math.abs(q.turn - turn) < Math.abs(p.turn - turn) ? q : p,
  ).s;
const turnOf = (tier: number, s: number) =>
  WALKED[tier].reduce((p, q) => (Math.abs(q.s - s) < Math.abs(p.s - s) ? q : p))
    .turn;
/** Where the wall is open for a track. */
const t_r = (t: Tower) => t.r;
export const TOWERS: readonly Tower[] = [0, 1, 2, 3].flatMap((t) => {
  const tier = t as Tier;
  const all: Tower[] = [];
  const r = [2.7, 2.1, 2, 1.9][tier];
  const put = (s: number, seed: number, gate?: string) => {
    const turn = turnOf(tier, s);
    const [x, z] = radial(turn, edge(tier, turn) - WALL[tier] * 0.42);
    const high =
      [15, 10.5, 10, 10][tier] + dice(seed * 3.1) * [6, 3.5, 3.5, 4][tier];
    all.push({
      ...{ id: `t${tier}-${all.length}`, tier, turn, x, z, s, r, seed, gate },
      high: gate ? high + 2 : high,
    });
  };
  const gates = GATES.filter((g) => g.tier === tier)
    .map((g) => ({ g, s: alongOf(tier, g.turn) }))
    .sort((p, q) => p.s - q.s);
  const end = WALKED[tier][WALKED[tier].length - 1].s;
  let [last, n] = [1.5, tier * 100 + 1];
  put(last, n++);
  // A hundred feet from one to the next, and never more.
  const fill = (to: number) => {
    const many = Math.ceil((to - last) / HUNDRED_FEET);
    for (let i = 1; i < many; i++) put(last + ((to - last) * i) / many, n++);
  };
  for (const { g, s } of gates) {
    const half = g.wide / 2 + r + 0.2;
    if (s - half > last + 1) {
      fill(s - half);
      put(s - half, n++, g.id);
    }
    put(s + half, n++, g.id);
    last = s + half;
  }
  fill(end - 1.5);
  if (end - 1.5 > last + 4) put(end - 1.5, n++);
  return all;
});

// ── trolley ──────────────────────────────────────────────────────────
/** The goods lift from Northbod up the cliff to Northhead: at what angle, and from which terrace. The one place where
 * there was room at both ends (no house, ramp, track, gate, tower or place within reach), clear of the spring that falls
 * down the same cliff at 13 degrees. */
export const LIFT = { tier: 2 as const, turn: 16.5 };
/** Two cars on one cable: one goes up while the other comes down. */
export interface Incline {
  id: string;
  line: "people" | "goods";
  tier: 0 | 1 | 2;
  turn: number;
  /** the middle between its two tracks, at the bottom and at the top */
  a: P3;
  b: P3;
  /** from the lower stop to the upper one, in units along the rails */
  long: number;
}
export const GAUGE = 1.25; // from the middle to each track
export const TRACK = 6; // ground kept for it
const incline = (
  line: Incline["line"],
  tier: 0 | 1 | 2,
  turn: number,
  run: number,
): Incline => {
  const e = edge(tier + 1, turn);
  const [ax, az] = radial(turn, e + run);
  const [bx, bz] = radial(turn, e + 0.6);
  const a: P3 = [ax, floorOf(tier, ax, az) + 0.75, az];
  const b: P3 = [bx, BASE[tier + 1] + 0.75, bz];
  const long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  return { id: `${line}-${tier}`, line, tier, turn, a, b, long };
};
export const INCLINES: readonly Incline[] = [
  incline("people", 0, 31, 0.82 * depth(0, 31) + 1),
  incline("people", 1, 33, 23),
  incline("people", 2, 40, 21),
  incline("goods", 0, -39, 0.82 * depth(0, -39) + 1),
  incline("goods", 1, -41, 22),
];
/** A point over the ground between the rails: `t` 0 at the bottom, 1 at the top, `side` to its right looking out. */
export const onTrack = (q: Incline, t: number, side = 0, up = 0): P3 => {
  const f = outward(q.turn);
  return [
    mix(q.a[0], q.b[0], t) + Math.cos(f) * side,
    mix(q.a[1], q.b[1], t) + up,
    mix(q.a[2], q.b[2], t) - Math.sin(f) * side,
  ];
};

// ── hot springs ──────────────────────────────────────────────────────
export type Flow = "spring" | "channel" | "fall" | "aqueduct" | "pool" | "out";
export interface Run {
  id: string;
  kind: Flow;
  from: string;
  to: string;
  wide: number;
  /** its surface, downhill all the way */
  pts: P3[];
}
// Where the middle stream crosses each terrace, from Northhead down: at the cliff and at the wall.
const MIDDLE = [
  [13, 13],
  [13.4, 20],
  [20.4, 22.5],
  [22.8, 25],
] as const;
const channel = (
  tier: Tier,
  [t0, t1]: readonly [number, number],
  from_: number,
  to: number,
): P3[] => {
  const n = Math.max(3, Math.round(Math.abs(to - from_) / 2));
  let low = Infinity;
  return Array.from({ length: n + 1 }, (_, i): P3 => {
    const [x, z] = at(tier, mix(t0, t1, i / n), mix(from_, to, i / n));
    low = Math.min(low - 0.012, floorOf(tier, x, z) - 0.12);
    return [x, low, z];
  });
};
const fallTo = (a: P3, b: P3): P3[] =>
  Array.from({ length: 9 }, (_, i): P3 => {
    // Over the edge it goes out a little, then straight down.
    const f = i / 8;
    const u = 1 - (1 - f) ** 2.2;
    return [mix(a[0], b[0], u), mix(a[1], b[1], f ** 1.7), mix(a[2], b[2], u)];
  });
export const RUNS: readonly Run[] = (() => {
  const all: Run[] = [];
  const add = (
    id: string,
    kind: Flow,
    from_: string,
    to: string,
    wide: number,
    pts: P3[],
  ) => {
    all.push({ id, kind, from: from_, to, wide, pts });
    return pts[pts.length - 1];
  };
  const castle = SPOT.castle;
  const [sx, sz] = radial(151, 25);
  const spring: P3 = [sx, castle.y + 20, sz];
  // Out of the rock behind the castle, and into the cistern under it.
  const [cx, cz] = radial(66, 13);
  const cistern: P3 = [cx, castle.y + 5.6, cz];
  add("the spring", "spring", "mountain", "cistern", 1.6, [
    spring,
    [spring[0] * 0.8 + cx * 0.2, castle.y + 13, spring[2] * 0.8 + cz * 0.2],
    [cx + 9, castle.y + 8.4, cz - 9],
    cistern,
  ]);
  const duct = (
    id: string,
    from_: string,
    to: string,
    a: P3,
    b: P3,
    wide = 0.9,
  ) =>
    add(
      id,
      "aqueduct",
      from_,
      to,
      wide,
      Array.from({ length: 25 }, (_, i): P3 => {
        const t = i / 24;
        return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
      }),
    );
  const head = (id: string, up: number, out: number, right = 0): P3 => {
    const s = SPOT[id];
    return [
      s.x + Math.cos(s.face) * right + Math.sin(s.face) * out,
      s.y + up,
      s.z - Math.sin(s.face) * right + Math.cos(s.face) * out,
    ];
  };
  duct("to the royal baths", "cistern", "royalbaths", cistern, head("royalbaths", 4, -5.4));
  // The middle stream: down through every terrace and out of the wall.
  const start = at(3, MIDDLE[0][0], 15);
  const s0: P3 = [start[0], castle.y + 3.6, start[1]];
  duct("under the ramparts", "cistern", "headfall", cistern, s0, 1);
  let last = s0;
  let node = "headfall";
  for (let i = 0; i < 4; i++) {
    const tier = (3 - i) as Tier;
    const turn = MIDDLE[i];
    const d = tier === 3 ? edge(3, turn[1]) : depth(tier, turn[1]) + WALL[tier];
    const pts = channel(tier, turn, tier === 3 ? 16.4 : 2.2, d);
    if (i) last = add(`fall ${i}`, "fall", node, `${node}+`, 1.5, fallTo(last, pts[0]));
    else last = add("into the court", "fall", node, `${node}+`, 1.2, fallTo(last, pts[0]));
    const next = tier ? `lip ${tier}` : "spout";
    last = add(`stream ${tier}`, "channel", `${node}+`, next, 1.3, [last, ...pts.slice(1)]);
    node = next;
  }
  const [ox, oz] = radial(MIDDLE[3][1], edge(0, MIDDLE[3][1]) + 5);
  add("the spout", "out", "spout", "land", 1.5, fallTo(last, [ox, mountain(ox, oz) + 0.3, oz]));
  // To the baths of Northbod on arches, and what they are done with goes on to the Warmhouse.
  const [bx, bz] = radial(-58, 36.5);
  const b0: P3 = [bx, BASE[3] + 3.8, bz];
  duct("across the ballroom court", "cistern", "west arch", [cistern[0], cistern[1], cistern[2]], b0, 0.8);
  duct("the high arches", "west arch", "baths", b0, head("baths", 10.4, -6.4));
  duct("the low arches", "baths", "warmhouse", head("baths", -0.1, 8.6), head("warmhouse", 7.4, -4.4));
  // And to the winter garden.
  const g0 = head("royalbaths", 3.6, 6.6, 3);
  duct("to the glass", "royalbaths", "glasshouse", g0, head("glasshouse", 9.4, -4.6), 0.7);
  return all;
})();
export const STREAMS = RUNS.filter((r) => r.kind === "channel");

// ── streets ──────────────────────────────────────────────────────────
export const STREET = [2.7, 3.1, 3, 0] as const;
const MANY = [4, 3, 3, 0] as const;
/** Between the cliff and the first street is room for a ramp or for dwellings in the rock. */
const FIRST = [7.7, 7.4, 7.2] as const;
const LAST = [6.6, 5.2, 4.4] as const;
/** How far from the cliff a street runs. It wanders a little, as streets do that nobody drew. */
export const streetOff = (tier: number, i: number, turn: number): number => {
  const [a, b] = [FIRST[tier], depth(tier, turn) - LAST[tier]];
  const n = MANY[tier] - 1;
  const wander =
    i > 0 && i < n
      ? 0.9 * Math.sin(turn * 0.13 + i * 2 + tier) + 0.4 * Math.sin(turn * 0.31)
      : 0;
  return mix(a, b, i / n) + wander;
};
export interface Street {
  tier: 0 | 1 | 2;
  nth: number;
  from: number;
  to: number;
}
export const STREETS: readonly Street[] = ([0, 1, 2] as const).flatMap((tier) =>
  Array.from({ length: MANY[tier] }, (_, nth) => ({
    ...{ tier, nth, from: BOUNDS[tier][0] + 1.5, to: BOUNDS[tier][1] - 1.5 },
  })),
);
export const STREET_LINES = STREETS.map((s) => {
  const n = Math.round((s.to - s.from) * 2);
  return Array.from({ length: n + 1 }, (_, i): XZ => {
    const turn = mix(s.from, s.to, i / n);
    return at(s.tier, turn, streetOff(s.tier, s.nth, turn));
  });
});
/** Across the streets: straight up from the wall to the cliff. */
export interface Lane {
  tier: 0 | 1 | 2;
  turn: number;
  from: number;
  to: number;
  wide: number;
}
export const LANES: Lane[] = GATES.filter((g) => g.tier < 3).map((g) => {
  const tier = g.tier as 0 | 1 | 2;
  // The way in from a gate goes on over at least the next street.
  const main = g.id === "maingate";
  const to = depth(tier, g.turn);
  return {
    ...{ tier, turn: g.turn, to, wide: main ? 6.2 : g.tier ? 3.4 : 4.4 },
    from: main || tier ? FIRST[tier] : streetOff(tier, 1, g.turn),
  };
});
const laneEnds = (l: Lane): [XZ, XZ] => [
  at(l.tier, l.turn, l.from),
  at(l.tier, l.turn, l.to),
];

export interface Lot extends Box {
  tier: 0 | 1 | 2;
  turn: number;
  off: number;
  seed: number;
  folk: Folk;
  /** in the row between the last street and the wall, or in the cliff */
  row: "street" | "wall" | "cliff";
  /** it stays low: under a track, an aqueduct or a deck */
  low: boolean;
}
export const LOTS: Lot[] = [];
/** One tall thing for every few streets, each people's own. */
export interface Landmark extends Box {
  tier: 0 | 1 | 2;
  r: number;
  high: number;
  folk: Folk;
  seed: number;
  turn: number;
}
export const LANDMARKS: Landmark[] = [];

/** Lines on the ground nothing may stand on, and how far it has to keep off. */
interface Line {
  tier: number;
  pts: XZ[];
  wide: number;
}
const flat = (p: P3): XZ => [p[0], p[2]];
const LINES = (): Line[] => [
  ...STREETS.map((s, i) => ({
    ...{ tier: s.tier, pts: STREET_LINES[i], wide: STREET[s.tier] / 2 },
  })),
  ...LANES.map((l) => ({
    ...{ tier: l.tier, pts: laneEnds(l), wide: l.wide / 2 },
  })),
  ...INCLINES.map((q) => ({
    ...{ tier: q.tier, pts: [flat(q.a), flat(q.b)], wide: TRACK / 2 },
  })),
  // Where the cars stop at the top.
  ...INCLINES.map((q) => {
    const e = edge(q.tier + 1, q.turn);
    return {
      tier: q.tier + 1,
      pts: [radial(q.turn, e), radial(q.turn, e - WALL[q.tier + 1] - 5)],
      wide: TRACK / 2,
    };
  }),
  ...STREAMS.map((r) => ({
    ...{ tier: from(r.pts[3][0], r.pts[3][2]).tier, pts: r.pts.map(flat), wide: 1.3 },
  })),
];
let lines = LINES();
/** How far a building stands in a street, a lane, a track or a stream. Below 0 it doesn't. */
export const inTheWay = (b: Box, tier: number): number => {
  let most = -Infinity;
  const c = corners(b);
  const far = Math.hypot(b.w, b.d) / 2;
  for (const l of lines) {
    if (l.tier !== tier) continue;
    if (toLine(l.pts, b.x, b.z) > far + l.wide + 0.5) continue;
    // Its corners and the middles of its sides against the line, and the line's points against its walls.
    for (let i = 0; i < 4; i++)
      for (const f of [0, 0.25, 0.5, 0.75]) {
        const q = c[(i + 1) % 4];
        const d = toLine(l.pts, mix(c[i][0], q[0], f), mix(c[i][1], q[1], f));
        most = Math.max(most, l.wide - d);
      }
    for (let i = 0; i < l.pts.length - 1; i++) {
      const [p, q] = [l.pts[i], l.pts[i + 1]];
      const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1])));
      for (let k = 0; k <= n; k++)
        most = Math.max(
          most,
          l.wide - reach(b, mix(p[0], q[0], k / n), mix(p[1], q[1], k / n)),
        );
    }
  }
  return most;
};
/** Round ground that is kept: places, and the court inside each gate. */
export const KEEP: readonly { x: number; z: number; r: number; tier: number }[] = [
  ...SPOTS.filter((s) => s.room).map((s) => ({
    ...{ x: s.x, z: s.z, r: s.room, tier: s.tier as number },
  })),
  ...GATES.map((g) => {
    const [x, z] = radial(g.turn, edge(g.tier, g.turn) - WALL[g.tier] - 2.4);
    return { x, z, r: g.wide / 2 + 1.6, tier: g.tier as number };
  }),
];
/** What passes overhead: how high its underside is over a point, or Infinity. */
export const overhead = (x: number, z: number, wide = 2.4): number => {
  let low = Infinity;
  for (const r of RUNS) {
    if (r.kind !== "aqueduct") continue;
    for (const [px, py, pz] of r.pts)
      if (Math.hypot(px - x, pz - z) < wide) low = Math.min(low, py - 1);
  }
  return low;
};
const under = (b: Box) =>
  Math.min(
    overhead(b.x, b.z, 1.6 + Math.hypot(b.w, b.d) / 2),
    ...corners(b).map((c) => overhead(c[0], c[1])),
  );
const free = (b: Box, tier: number) =>
  KEEP.every((s) => s.tier !== tier || reach(b, s.x, s.z) > s.r) &&
  corners(b).every(([x, z]) => {
    const w = from(x, z);
    return (
      w.tier === tier &&
      w.off < depth(tier, w.turn) + 0.02 &&
      w.turn > BOUNDS[tier][0] + 1 &&
      w.turn < BOUNDS[tier][1] - 1
    );
  });
/** The four live on every terrace, in shares that differ; next door is often the same people. */
const SHARE: readonly (readonly number[])[] = [
  [0.4, 0.27, 0.2, 0.13],
  [0.36, 0.24, 0.2, 0.2],
  [0.27, 0.2, 0.24, 0.29],
];
const folkAt = (tier: number, turn: number, n: number): Folk => {
  const block = Math.floor((turn + 200) / 9);
  const pick = (q: number) => {
    let left = q;
    for (let i = 0; i < 4; i++) if ((left -= SHARE[tier][i]) < 0) return FOLKS[i];
    return FOLKS[0];
  };
  return dice(n * 7.7 + 5) < 0.5
    ? pick(dice(block * 13.7 + tier * 31))
    : pick(dice(n * 1.77 + 3));
};
const clash = (b: Box, tier: number) =>
  [...LOTS, ...LANDMARKS].some(
    (l) =>
      l.tier === tier &&
      Math.hypot(l.x - b.x, l.z - b.z) < 12 &&
      overlap(l, b) > 0.02,
  );
(() => {
  let n = 1;
  const blocks: { tier: 0 | 1 | 2; band: number; a: number; b: number }[] = [];
  for (const tier of [0, 1, 2] as const) {
    const [lo, hi] = [BOUNDS[tier][0] + 2.2, BOUNDS[tier][1] - 2.2];
    for (let band = 0; band < MANY[tier] - 1; band++) {
      const mid = (streetOff(tier, band, 0) + streetOff(tier, band + 1, 0)) / 2;
      const r = edge(tier + 1, 0) + mid;
      const many = Math.round(((hi - lo) * RAD * r) / [18, 21, 22][tier]);
      let was = lo;
      for (let i = 1; i <= many; i++) {
        const turn =
          i === many ? hi : lo + ((i + (dice(n++) - 0.5) * 0.4) / many) * (hi - lo);
        blocks.push({ tier, band, a: was, b: turn });
        was = turn;
        if (i === many) continue;
        const l: Lane = {
          ...{ tier, turn, wide: 1.9 },
          from: streetOff(tier, band, turn),
          to: streetOff(tier, band + 1, turn),
        };
        // Not a lane more where one goes already.
        const [p, q] = laneEnds(l);
        const m: XZ = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
        if (
          KEEP.some((s) => s.tier === tier && Math.hypot(s.x - m[0], s.z - m[1]) < s.r + 1) ||
          LINES().some((o) => o.tier === tier && toLine(o.pts, ...m) < o.wide + 1.6)
        )
          continue;
        LANES.push(l);
      }
    }
  }
  lines = LINES();
  // The tall ones first, or they would stand in houses.
  for (const [tier, turn, band, folk, r, high] of [
    [0, -72, 1, "dwarf", 2.1, 15],
    [0, -10, 0, "human", 2, 17],
    [0, 45, 1, "gnome", 1.8, 18],
    [0, 24, 2, "elf", 1.6, 17],
    [0, 70, 0, "dwarf", 2.1, 14],
    [0, -44, 1, "gnome", 1.8, 16],
    [1, -76, 0, "elf", 1.8, 18],
    [1, -36, 1, "human", 2.2, 18],
    [1, 14, 0, "gnome", 2, 19],
    [1, 44, 1, "dwarf", 2.3, 16],
    [1, 74, 0, "human", 2.1, 18],
    [2, -46, 0, "elf", 2, 23],
    [2, -12, 0, "dwarf", 2.5, 18],
    [2, 26, 0, "gnome", 2.2, 22],
    [2, 47, 0, "elf", 2, 24],
    [2, -84, 0, "human", 2.3, 20],
  ] as const) {
    let best: { b: Box; d: number; t: number } | null = null;
    for (let t = turn - 16; t <= turn + 16; t += 0.5)
      for (let j = 0; j < MANY[tier] - 1; j++) {
        const off = (streetOff(tier, j, t) + streetOff(tier, j + 1, t)) / 2;
        const [x, z] = at(tier, t, off);
        const b = { x, z, w: r * 2.5, d: r * 2.5, face: outward(t) };
        const d = Math.abs(t - turn) + Math.abs(j - band) * 9;
        if (best && d >= best.d) continue;
        if (
          free(b, tier) &&
          inTheWay(b, tier) < 0 &&
          under(b) === Infinity &&
          LANDMARKS.every((l) => Math.hypot(l.x - x, l.z - z) > 13)
        )
          best = { b, d, t };
      }
    if (best)
      LANDMARKS.push({
        ...{ ...best.b, tier, r, high, folk, seed: turn * 3 + tier, turn: best.t },
      });
  }
  const put = (
    box: Box,
    tier: 0 | 1 | 2,
    turn: number,
    off: number,
    row: Lot["row"],
  ) => {
    const roof = under(box);
    const y = floorOf(tier, box.x, box.z);
    if (roof - y < 6) return false; // too near under an arch for a house
    LOTS.push({
      ...{ ...box, tier, turn, off, seed: n, row, low: roof - y < 14 },
      folk: folkAt(tier, turn, n),
    });
    return true;
  };
  const wish = [3.7, 4.2, 5] as const;
  const deepest = [4.9, 5.4, 6.4] as const;
  /** A row of houses between two angles, with their fronts on a street. */
  const line = (
    tier: 0 | 1 | 2,
    a: number,
    b: number,
    front: (turn: number) => number,
    /** 1 looks out over the city, -1 to the mountain */
    way: 1 | -1,
    deep: number,
    row: Lot["row"],
  ) => {
    const r = edge(tier + 1, (a + b) / 2) + front((a + b) / 2);
    const wide = (b - a) * RAD * r;
    const count = Math.max(1, Math.round(wide / wish[tier]));
    const parts = Array.from({ length: count }, () => 0.7 + dice(n++) * 0.6);
    const sum = parts.reduce((p, q) => p + q, 0);
    let gone = 0;
    for (const part of parts) {
      const turn = mix(a, b, (gone + part / 2) / sum);
      gone += part;
      n++;
      // Along the street as it runs just there.
      const step = 0.9 / r / RAD;
      const [p, q] = [turn - step, turn + step].map((t) => at(tier, t, front(t)));
      const along = Math.atan2(p[1] - q[1], q[0] - p[0]);
      const [sx, sz] = at(tier, turn, front(turn));
      // Where the full house doesn't fit a smaller one does: it keeps its front on the street.
      for (const k of [1, 0.9, 0.8, 0.7, 0.6, 0.5]) {
        const w = (part / sum) * wide * k - 0.14;
        // Not all go equally far back, nor stand quite in line.
        const d = deep * Math.max(k, 0.66) * (0.88 + dice(n * 2.9) * 0.12) - 0.1;
        if (Math.min(w, d) < 1.8) break;
        const back = 0.06 + dice(n * 5.3) * 0.2;
        const by = -way * (STREET[tier] / 2 + back + d / 2);
        const x = sx + Math.sin(along) * by;
        const z = sz + Math.cos(along) * by;
        const box: Box = { x, z, w, d, face: along + (way < 0 ? Math.PI : 0) };
        if (!free(box, tier) || inTheWay(box, tier) > 0.02 || clash(box, tier))
          continue;
        const here = from(x, z);
        if (put(box, tier, here.turn, here.off, row)) break;
      }
    }
  };
  for (const { tier, band, a, b } of blocks) {
    const mid = (a + b) / 2;
    // Measured straight across, not along the way to the middle.
    const [p, q] = [a, b].map((t) => at(tier, t, streetOff(tier, band, t)));
    const lean = Math.atan2(p[1] - q[1], q[0] - p[0]) - outward(mid);
    const room =
      (streetOff(tier, band + 1, mid) - streetOff(tier, band, mid)) * Math.cos(lean) -
      STREET[tier];
    const two = room > 5.6;
    const deep = Math.min(deepest[tier], two ? room / 2 : room);
    const gap = 1.15 / ((edge(tier + 1, mid) + 20) * RAD);
    line(tier, a + gap, b - gap, (t) => streetOff(tier, band + 1, t), 1, deep, "street");
    if (two)
      line(tier, a + gap, b - gap, (t) => streetOff(tier, band, t), -1, deep, "street");
  }
  // Against the inside of the wall, looking to the mountain.
  for (const tier of [0, 1] as const) {
    const [lo, hi] = [BOUNDS[tier][0] + 3, BOUNDS[tier][1] - 3];
    const last = MANY[tier] - 1;
    line(
      tier, lo, hi, (t) => streetOff(tier, last, t), -1,
      LAST[tier] - STREET[tier] / 2 - 0.35, "wall",
    );
  }
  // In the cliffs: a front, and rooms behind it in the rock.
  for (const tier of [0, 1, 2] as const) {
    const [lo, hi] = [BOUNDS[tier][0] + 3, BOUNDS[tier][1] - 3];
    let turn = lo;
    while (turn < hi) {
      n++;
      const r = edge(tier + 1, turn);
      const w = 3.2 + dice(n * 1.9) * 2.4;
      const half = (w / 2 + 0.5) / r / RAD;
      turn += half;
      const taken =
        RAMPS.some(
          (q) =>
            q.tier === tier &&
            turn > Math.min(q.from, q.to) - half - 2.4 &&
            turn < Math.max(q.from, q.to) + half + 1.2,
        ) ||
        INCLINES.some((q) => q.tier === tier && Math.abs(turn - q.turn) < half + 3.4 / r / RAD) ||

        STREAMS.some((s) => {
          const p = polar(s.pts[0][0], s.pts[0][2]);
          return from(s.pts[2][0], s.pts[2][2]).tier === tier && Math.abs(turn - p.turn) < half + 1.8 / r / RAD;
        });
      // A tower of the wall over it comes down the cliff: the house goes on just past it, in the gap to the next.
      const tower = TOWERS.find((t) => t.tier === tier + 1 && Math.abs(turn - t.turn) < half + (t.r + 0.3) / r / RAD);
      if (tower) {
        turn = tower.turn + (t_r(tower) + 0.3) / r / RAD;
        continue;
      }
      if (!taken) {
        const [p, q] = [turn - 1, turn + 1].map((t) => at(tier, t, 0));
        const face = Math.atan2(p[1] - q[1], q[0] - p[0]);
        const d = 4.2;
        const [x, z] = at(tier, turn, 0.9 - d / 2);
        const front = at(tier, turn, 1.4);
        const roof = overhead(...front, 3);
        const y = floorOf(tier, ...at(tier, turn, 0));
        // Nor where the mountain itself stands out before where its front would be.
        const bulge = [-0.4, 0, 0.4].some((f) => {
          const [fx, fz] = at(tier, turn + (f * w) / r / RAD, 0.9);
          return mountain(fx, fz) > y + 0.6 && from(fx, fz).tier !== tier;
        });
        if (roof - y > 6 && !bulge)
          LOTS.push({
            ...{ x, z, w, d, face, tier, turn, off: 0.9 - d / 2, seed: n },
            ...{ row: "cliff", low: roof - y < 14, folk: folkAt(tier, turn, n + 40) },
          });
      }
      turn += half;
    }
  }
})();

// ── what stands on a lot, for the drawing and for the register ───────
/** How a house is built. Each people has three ways, and every terrace makes more or less of them. */
export type Form =
  | "longhouse" | "jetty" | "gablehouse"
  | "burrow" | "keep" | "vaulthouse"
  | "stack" | "drum" | "crane"
  | "blade" | "lantern" | "veil"
  | "rockface";
export const FORMS: Record<Folk, readonly Form[]> = {
  human: ["longhouse", "jetty", "gablehouse"],
  dwarf: ["burrow", "keep", "vaulthouse"],
  gnome: ["stack", "drum", "crane"],
  elf: ["blade", "lantern", "veil"],
};
export interface House {
  /** the lowest ground under it */
  y: number;
  /** to the top of its walls */
  high: number;
  folk: Folk;
  form: Form;
  shop: boolean;
  /** how high its walls are: up to where it steps in or out, and over that, which is 0 for some */
  walls: [number, number];
  /** what the upper part measures against the lower one */
  upper: number;
}
export const SHOP_HIGH = 1.95;
export const rowsIn = (high: number) => Math.max(1, Math.round(high / ROW));
/** The lowest ground under a building. In the cliff it is the ground before it. */
export const footOf = (l: Box & { tier: number; row?: Lot["row"] }) => {
  if (l.row === "cliff")
    return floorOf(l.tier, l.x + Math.sin(l.face) * l.d * 0.72, l.z + Math.cos(l.face) * l.d * 0.72);
  return Math.min(...corners(l).map(([x, z]) => floorOf(l.tier, x, z)));
};
const HIGH: readonly (readonly [number, number])[] = [
  [3.4, 7.4],
  [5.2, 9.4],
  [7, 12.4],
];
export function houseOn(l: Lot): House {
  const q = (n: number) => dice(l.seed * 3.7 + n);
  const [lo, hi] = HIGH[l.tier];
  // Fewer tall ones, and they stand further back, so one sees over the first to the next.
  let high = lo + q(1) ** 1.25 * (hi - lo);
  high *= { human: 1, dwarf: 0.84, gnome: 1.1, elf: 1.16 }[l.folk];
  if (l.row === "wall") high = Math.min(high, l.tier ? 5.6 : 6.4);
  if (l.row === "cliff") high = 4.6 + q(1) * (l.tier === 2 ? 11 : 9.5);
  if (l.low) high = Math.min(high, 5.2);
  const forms = FORMS[l.folk];
  const slim = Math.min(l.w, l.d);
  let form: Form = forms[Math.floor(q(4) * 3) % 3];
  if (l.row === "cliff") form = "rockface";
  // A round one needs a square lot, and a long one a wide one.
  else if (form === "drum" && slim / Math.max(l.w, l.d) < 0.72) form = "stack";
  else if (form === "longhouse" && high > 6.2) form = "jetty";
  else if (form === "burrow" && l.tier === 2) form = "vaulthouse";
  if (form === "longhouse" || form === "burrow") high = Math.min(high, 4.3);
  const shop =
    high > 3.4 && l.row !== "wall"
      ? q(6) > [0.55, 0.52, 0.66][l.tier] && form !== "burrow"
      : q(6) > 0.8 && high > 3.6;
  const h = high - (shop ? SHOP_HIGH : 0.3);
  const two =
    form === "jetty" || form === "keep" || form === "crane"
      ? h > 3.2
      : form === "stack" || form === "veil"
        ? h > 5
        : false;
  const first = two ? h * (form === "jetty" ? 0.42 + q(9) * 0.1 : 0.5 + q(9) * 0.16) : h;
  return {
    ...{ y: footOf(l), high, folk: l.folk, form, shop },
    walls: [first, h - first],
    upper: { jetty: 1.12, keep: 0.8, crane: 1.1, stack: 0.8, veil: 0.72 }[form as "jetty"] ?? 1,
  };
}
export const houseFloors = ({ shop, walls: [low, up] }: House) =>
  Number(shop) + rowsIn(low) + (up > 0 ? rowsIn(up) : 0);
export const landmarkFloors = (l: Landmark) => rowsIn(l.high * 0.82);
export { C, toLine };
export { CLIMB };
