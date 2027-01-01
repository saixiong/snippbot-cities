/**
 * The way of the lava, as one graph: nodes, and the runs between them with every point they go through.
 * The drawing, the rules and the tests read this one list, so what is drawn is what drives things.
 */
import { curve, dice, type P3 } from "./base";
import {
  at,
  BED,
  FALL_TOP,
  ground,
  round,
  SPOT,
  WHEEL,
  WHEELS,
  type Spot,
} from "./stone";

export type NodeKind =
  /** where it comes from */
  | "fall"
  /** takes it out of the fall */
  | "catch"
  /** a machine on the way */
  | "machine"
  /** a workshop with a hearth of its own */
  | "shop"
  /** where a thin stream leaves the stone */
  | "drain"
  /** the end of all of it */
  | "bed";
export interface LavaNode {
  id: string;
  kind: NodeKind;
}
export type RunKind =
  /** free through the air */
  | "fall"
  /** in a trough on pillars */
  | "trough"
  /** through a machine, where one can see it */
  | "through"
  /** from a trough into a workshop beside it */
  | "tap"
  /** in a pipe through the house and the stone under it */
  | "pipe"
  /** what is left, out of the bottom */
  | "waste";
export interface Run {
  id: string;
  kind: RunKind;
  from: string;
  to: string;
  /** half its width, in units */
  wide: number;
  pts: readonly P3[];
  /** for `through`: which machine it is in. Shutting it leaves the run hot, but the machine still */
  of?: string;
}
export const NODES: LavaNode[] = [
  { id: "fall", kind: "fall" },
  { id: "lip", kind: "catch" },
  { id: "dipper-left", kind: "catch" },
  { id: "dipper-right", kind: "catch" },
  { id: "bed", kind: "bed" },
];
export const RUNS: Run[] = [];

/** How high a run is where it is nearest to a point, seen from above, and how near that is. */
export const nearest = (run: Run, x: number, z: number) => {
  let best = { d: Infinity, at: run.pts[0], i: 0 };
  for (let i = 0; i < run.pts.length - 1; i++) {
    const [p, q] = [run.pts[i], run.pts[i + 1]];
    const l = (q[0] - p[0]) ** 2 + (q[2] - p[2]) ** 2;
    const t = l
      ? Math.max(
          0,
          Math.min(
            1,
            ((x - p[0]) * (q[0] - p[0]) + (z - p[2]) * (q[2] - p[2])) / l,
          ),
        )
      : 0;
    const w = p.map((v, k) => v + (q[k] - v) * t) as P3;
    const d = Math.hypot(w[0] - x, w[2] - z);
    if (d < best.d) best = { d, at: w, i: i + t };
  }
  return best;
};

/** Even steps of about one unit, going down evenly from the first height to the last. */
const falling = (flat: number[][], y0: number, y1: number): P3[] => {
  const long = [0];
  for (let i = 1; i < flat.length; i++)
    long.push(
      long[i - 1] +
        Math.hypot(flat[i][0] - flat[i - 1][0], flat[i][1] - flat[i - 1][1]),
    );
  const all = long[long.length - 1];
  const many = Math.max(2, Math.round(all / 1.1));
  const out: P3[] = [];
  let i = 0;
  for (let n = 0; n <= many; n++) {
    const want = (n / many) * all;
    while (i < long.length - 2 && long[i + 1] < want) i++;
    const f = (want - long[i]) / (long[i + 1] - long[i] || 1);
    out.push([
      flat[i][0] + (flat[i + 1][0] - flat[i][0]) * f,
      y0 + (y1 - y0) * (n / many),
      flat[i][1] + (flat[i + 1][1] - flat[i][1]) * f,
    ]);
  }
  return out;
};

/** Where lava comes into a machine and leaves it. `side` is the way round it is going: -1 is the right arm, 1 the left. */
export interface Ports {
  into: P3;
  off: P3;
}
export const PORTS: Record<string, Ports> = {};
const ports = (
  s: Spot,
  into: [number, number],
  off: [number, number],
): Ports => {
  const [hi, lo] = s.hot!;
  const R = s.room * 0.86;
  return (PORTS[s.id] = {
    into: round(s, into[0] * R, hi, into[1] * R),
    off: round(s, off[0] * R, lo, off[1] * R),
  });
};
/** Straight in, down before its front, and out again: that is where each machine takes its power from. */
export const HEART: Record<
  string,
  { x: number; z: number; hi: number; lo: number }
> = {};
const machine = (id: string, into: [number, number], off: [number, number]) => {
  const s = SPOT[id];
  NODES.push({ id, kind: "machine" });
  const p = ports(s, into, off);
  // The drop is on the side one looks from, a little before the middle.
  const f = s.room * 0.42;
  const [x, z] = [s.x + Math.sin(s.face) * f, s.z + Math.cos(s.face) * f];
  const [hi, lo] = [p.into[1] - 0.35, p.off[1] + 0.35];
  HEART[id] = { x, z, hi, lo };
  const to = (a: P3, b: P3) =>
    falling(
      [
        [a[0], a[2]],
        [b[0], b[2]],
      ],
      a[1],
      b[1],
    );
  RUNS.push({
    ...{
      id: `in ${id}`,
      kind: "through",
      from: id,
      to: id,
      of: id,
      wide: 0.62,
    },
    pts: [
      ...to(p.into, [x, hi, z]),
      ...Array.from(
        { length: 5 },
        (_, i): P3 => [x, hi + ((lo - hi) * (i + 1)) / 5, z],
      ),
      ...to([x, lo, z], p.off).slice(1),
    ],
  });
};
/** A trough from one point to another, by way of others on the stone. */
const trough = (
  a: string,
  b: string,
  p: P3,
  q: P3,
  via: [number, number][] = [],
  wide = 0.75,
) =>
  RUNS.push({
    ...{ id: `${a} to ${b}`, kind: "trough", from: a, to: b, wide },
    pts: falling(
      curve([[p[0], p[2]], ...via.map((v) => at(...v)), [q[0], q[2]]], 10),
      p[1],
      q[1],
    ),
  });

// ── out of the fall ──────────────────────────────────────────────────
export const LIP: P3 = [0, 75, -2.6];
const [LEFT, RIGHT] = WHEELS.map((w): P3 => [w.x, w.y - WHEEL - 1.4, w.z]);
const line = (a: P3, b: P3, many: number): P3[] =>
  Array.from(
    { length: many + 1 },
    (_, i) => a.map((v, k) => v + ((b[k] - v) * i) / many) as P3,
  );
RUNS.push(
  {
    ...{ id: "the fall", kind: "fall", from: "fall", to: "bed", wide: 2.5 },
    pts: line([0, FALL_TOP, 0], [0, BED, 0], 60),
  },
  {
    ...{ id: "fall to lip", kind: "fall", from: "fall", to: "lip", wide: 1 },
    pts: line([0, 84, 0], LIP, 6),
  },
  ...(
    [
      ["dipper-left", WHEELS[0], LEFT],
      ["dipper-right", WHEELS[1], RIGHT],
    ] as const
  ).map(([id, w, low]): Run => {
    // In the buckets, a quarter round, from the side of the fall to the bottom of the wheel.
    const s = w.x < 0 ? 1 : -1;
    return {
      ...{
        id: `fall to ${id}`,
        kind: "through",
        from: "fall",
        to: id,
        wide: 0.7,
      },
      of: "dippers",
      pts: [
        [0, w.y + 3, 0],
        ...Array.from({ length: 13 }, (_, i): P3 => {
          const a = (i / 12) * (Math.PI / 2);
          return [w.x + s * Math.cos(a) * WHEEL, w.y - Math.sin(a) * WHEEL, 0];
        }),
        low,
      ],
    };
  }),
);

// ── the arms ─────────────────────────────────────────────────────────
machine("highpot", [0, -1], [1, 0.2]);
RUNS.push({
  // It shares out to both sides.
  ...{
    id: "in highpot, left",
    kind: "through",
    from: "highpot",
    to: "highpot",
  },
  ...{ of: "highpot", wide: 0.62 },
  pts: (() => {
    const s = SPOT.highpot;
    const h = HEART.highpot;
    const q = round(s, s.room * 0.86, s.hot![1], s.room * 0.17);
    return falling(
      [
        [h.x, h.z],
        [q[0], q[2]],
      ],
      h.lo,
      q[1],
    );
  })(),
});
for (const id of ["hammers", "crusher", "smelter", "cutter"])
  machine(id, [1, 0], [-1, 0]);
for (const id of ["lungs", "hoist", "glass", "clock"])
  machine(id, [-1, 0], [1, 0]);
machine("engine", [1, -0.25], [0, 1]);
machine("sluice", [0, -1], [0, 1]);
machine("boiler", [0, -1], [1, 0.1]);
machine("spit", [-1, 0], [0.6, -0.8]);
machine("lifts", [0, -1], [-1, 0.1]);
machine("foundry", [1, 0], [-0.6, -0.8]);
// `round` counts along the way round, so highpot's first way out is the one that goes on to the left arm at -180.
const landsAt = (pts: readonly P3[], lo: number) =>
  pts.findIndex((p) => Math.abs(p[1] - lo) < 1e-6);
const pot = SPOT.highpot;
const potRight = round(pot, -pot.room * 0.86, pot.hot![1], pot.room * 0.17);
const potLeft = round(pot, pot.room * 0.86, pot.hot![1], pot.room * 0.17);
{
  // The machine's own way goes to the right arm, the second one to the left.
  const h = HEART.highpot;
  const own = RUNS.find((r) => r.id === "in highpot")!;
  own.pts = [
    // Down to where it lands; what lies nearest to that height is the end of the drop.
    ...own.pts.slice(0, landsAt(own.pts, h.lo) + 1),
    ...falling(
      [
        [h.x, h.z],
        [potRight[0], potRight[2]],
      ],
      h.lo,
      potRight[1],
    ).slice(1),
  ];
  PORTS.highpot.off = potRight;
}
const link = (a: string, b: string, via: [number, number][] = []) =>
  trough(a, b, PORTS[a].off, PORTS[b].into, via);
trough("lip", "highpot", LIP, PORTS.highpot.into, [], 0.8);
link("highpot", "hammers", [[163, 0.62]]);
link("hammers", "crusher", [[131, 0.56]]);
link("crusher", "smelter", [[101, 0.565]]);
link("smelter", "cutter", [[70, 0.585]]);
link("cutter", "engine", [
  [40, 0.6],
  [22, 0.585],
  [12, 0.47],
]);
trough("highpot", "lungs", potLeft, PORTS.lungs.into, [[-165, 0.62]]);
link("lungs", "hoist", [[-135, 0.54]]);
link("hoist", "glass", [[-104, 0.55]]);
link("glass", "clock", [[-70, 0.585]]);
{
  // The left arm comes in at the engine from its other side.
  const s = SPOT.engine;
  const p = round(s, -s.room * 0.86, s.hot![0], -s.room * 0.215);
  const h = HEART.engine;
  RUNS.push({
    ...{ id: "in engine, left", kind: "through", from: "engine", to: "engine" },
    ...{ of: "engine", wide: 0.62 },
    pts: falling(
      [
        [p[0], p[2]],
        [h.x, h.z],
      ],
      p[1],
      h.hi,
    ),
  });
  trough("clock", "engine", PORTS.clock.off, p, [
    [-40, 0.6],
    [-22, 0.6],
    [-12, 0.47],
  ]);
}
link("engine", "sluice");
trough("dipper-left", "boiler", LEFT, PORTS.boiler.into);
link("boiler", "spit", [[-63, 0.2]]);
trough("dipper-right", "lifts", RIGHT, PORTS.lifts.into);
link("lifts", "foundry", [[61, 0.2]]);

// ── and out of it again ──────────────────────────────────────────────
let drains = 0;
/** A thin stream that leaves the stone there and falls into the bed. */
export const waste = (_of: string, p: P3, wide: number) => {
  const id = `drain ${++drains}`;
  NODES.push({ id, kind: "drain" });
  RUNS.push({
    ...{ id: `${id} falls`, kind: "waste", from: id, to: "bed", wide },
    pts: line(p, [p[0], BED, p[2]], 12),
  });
  return id;
};
/** Over the inner edge, past the ring, into the hole. */
for (const [id, turn] of [
  ["spit", -24],
  ["foundry", 24],
] as const) {
  const [x, z] = at(turn, 0);
  const l = Math.hypot(x, z);
  const end: P3 = [(x / l) * 25.6, PORTS[id].off[1] - 1.1, (z / l) * 25.6];
  const d = waste(id, end, 0.55);
  trough(id, d, PORTS[id].off, end, [[turn, 0.03]], 0.6);
}
/** Seven spouts under the front edge, fed by the sluice. */
export const SPOUTS: readonly P3[] = Array.from({ length: 7 }, (_, i): P3 => {
  const turn = 4 + (i - 3) * 3.1;
  const [x, z] = at(turn, 1.035);
  return [x, ground(...at(turn, 1)) - 4.6 - Math.abs(i - 3) * 0.5, z];
});
{
  const off = PORTS.sluice.off;
  for (const [i, p] of SPOUTS.entries()) {
    const d = waste("sluice", p, 0.26 + dice(i * 3) * 0.16);
    const over = at(4, 1.012);
    RUNS.push({
      ...{
        id: `sluice to ${d}`,
        kind: "pipe",
        from: "sluice",
        to: d,
        wide: 0.3,
      },
      pts: [
        off,
        [over[0], off[1] - 1.2, over[1]],
        [
          over[0] + (p[0] - over[0]) * 0.5,
          p[1] + 1.4,
          over[1] + (p[2] - over[1]) * 0.5,
        ],
        p,
      ],
    });
  }
}
/** The troughs of the arms and the short ways: what pillars carry, and what workshops are tapped from. */
export const TROUGHS: readonly Run[] = RUNS.filter((r) => r.kind === "trough");
export const troughNear = (x: number, z: number) => {
  let best = { d: Infinity, at: [0, 0, 0] as P3, run: TROUGHS[0] };
  for (const run of TROUGHS) {
    const n = nearest(run, x, z);
    if (n.d < best.d) best = { d: n.d, at: n.at, run };
  }
  return best;
};
/**
 * Which runs are hot when these are shut. A shut machine lets the lava by; only what takes it out of the fall can
 * stop it, and then all that hangs on that goes dark.
 */
export const hotRuns = (shut: ReadonlySet<string> = new Set()) => {
  const stops = new Set(
    NODES.filter((n) => n.kind === "catch" && shut.has(n.id)).map((n) => n.id),
  );
  const reached = new Set(["fall"]);
  const hot = new Set<string>();
  for (let grew = true; grew; ) {
    grew = false;
    for (const r of RUNS) {
      if (hot.has(r.id) || !reached.has(r.from) || stops.has(r.to)) continue;
      hot.add(r.id);
      reached.add(r.to);
      grew = true;
    }
  }
  return hot;
};
/**
 * How much of its lava each hot run carries, from 0 to 1: less when the catchers are choked, and beyond the pot when
 * nobody shares it out. The same shares as `heat` in `deep_lava.py`.
 */
export const CHOKED = 0.6;
export const UNSPREAD = 0.55;
export const shares = (
  shut: ReadonlySet<string> = new Set(),
  choked = false,
) => {
  const hot = hotRuns(shut);
  const other = shut.has("highpot") ? hotRuns(new Set([...shut, "lip"])) : null;
  return new Map(
    [...hot].map((id) => {
      const run = RUNS.find((r) => r.id === id)!;
      const caught = run.id !== "the fall";
      const before = run.to === "lip" || run.from === "lip";
      const unspread = other && !other.has(id) && !before;
      return [id, (choked && caught ? CHOKED : 1) * (unspread ? UNSPREAD : 1)];
    }),
  );
};
