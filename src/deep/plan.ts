/** Streets, houses, bridges and all that stands on the stone. Numbers only; `stone.ts` is the ground, `lava.ts` the lava. */
import {
  corners,
  dice,
  mix,
  overlap,
  RAD,
  reach,
  ROW,
  toLine,
  clamp,
  type Box,
  type P3,
  type XZ,
} from "./base";
import { NODES, RUNS, TROUGHS, troughNear, waste } from "./lava";
import {
  at,
  cave,
  depth,
  districtAt,
  FOLKS,
  from,
  GANTRY,
  ground,
  hole,
  rim,
  SPOTS,
  under,
  type Folk,
} from "./stone";

// ── streets ──────────────────────────────────────────────────────────
export const RINGS = [0.05, 0.18, 0.31, 0.44, 0.57, 0.7, 0.83, 0.95] as const;
export const STREET = 2.3;
/** How high a shop front is. */
export const SHOP_HIGH = 1.9;
export const AVENUES = [0, 45, 90, 135, 180, -135, -90, -45] as const;
export const AVENUE = 4.4;
export interface Lane {
  turn: number;
  from: number;
  to: number;
  wide: number;
}
export const LANES: Lane[] = AVENUES.map((turn) => ({
  ...{ turn, from: 0.02, to: 0.985, wide: AVENUE },
}));
export interface Lot extends Box {
  /** any number, for what kind of house it is */
  seed: number;
  turn: number;
  out: number;
  folk: Folk;
  /** a trough goes by, so it stays low */
  low: boolean;
  /** lava comes in from the trough beside it: the id of its node */
  tap?: string;
}
/** One tall thing for every few streets: a stack, a boiler tower, a standing stone, a tusk. */
export interface Landmark extends Box {
  r: number;
  high: number;
  folk: Folk;
  seed: number;
  turn: number;
}
export const LOTS: Lot[] = [];
export const LANDMARKS: Landmark[] = [];
/** The ground between two streets and two lanes, where houses stand back to back. */
export interface Block {
  u0: number;
  u1: number;
  t0: number;
  t1: number;
}
export const BLOCKS: Block[] = [];

/** Which way a house on a ring street looks: straight out from the street, which isn't a circle. */
const outward = (turn: number, out: number) => {
  const [a, b] = [at(turn - 0.4, out), at(turn + 0.4, out)];
  return Math.atan2(a[1] - b[1], b[0] - a[0]);
};
/** How far a building stands on the ring streets. Below 0 it doesn't. */
export const onRings = (b: Box) => {
  const c = corners(b);
  let most = -Infinity;
  for (let i = 0; i < 4; i++)
    for (const f of [0, 0.25, 0.5, 0.75]) {
      const q = c[(i + 1) % 4];
      const p = from(mix(c[i][0], q[0], f), mix(c[i][1], q[1], f));
      for (const r of RINGS)
        most = Math.max(most, STREET / 2 - Math.abs(p.out - r) * depth(p.a));
    }
  return most;
};
/** How far it stands on the lanes and avenues. */
export const onLanes = (b: Box) => {
  const { out } = from(b.x, b.z);
  let most = -Infinity;
  for (const l of LANES) {
    if (out < l.from - 0.08 || out > l.to + 0.08) continue;
    for (let u = l.from; u <= l.to; u += 0.01)
      most = Math.max(most, l.wide / 2 - reach(b, ...at(l.turn, u)));
  }
  return most;
};
/** Where somebody on a ring street walks: along it, and round the edge of any square it crosses. */
export const stroll = (turn: number, out: number): XZ => {
  const [x, z] = at(turn, out);
  for (const s of SPOTS) {
    if (!s.room) continue;
    const [dx, dz] = [x - s.x, z - s.z];
    const R = s.room;
    if (dx * dx + dz * dz >= R * R) continue;
    const [sin, cos] = [Math.sin(s.a), Math.cos(s.a)];
    const along = cos * dx - sin * dz;
    const far = sin * dx + cos * dz;
    const here = from(s.x, s.z);
    const deep = depth(here.a);
    // On the side the street is, unless that is over the edge or in the hole.
    const side =
      here.out + (R + 0.6) / deep > 0.985
        ? -1
        : here.out - (R + 0.6) / deep < 0.012
          ? 1
          : out < here.out
            ? -1
            : 1;
    if (side * (out - here.out) * deep < -R * 0.65) continue;
    const half = Math.sqrt(R * R - far * far);
    const a = (along / half) * Math.acos(clamp((side * far) / R, -1, 1));
    const [r, o] = [Math.sin(a) * R, Math.cos(a) * R * side];
    return [s.x + cos * r + sin * o, s.z - sin * r + cos * o];
  }
  return [x, z];
};

// ── pillars under the troughs ────────────────────────────────────────
export interface Pillar {
  x: number;
  z: number;
  /** the ground, and the trough's bottom */
  y: number;
  top: number;
  run: string;
}
const WALKS = RINGS.flatMap((out) =>
  Array.from({ length: 1440 }, (_, i) => stroll(i / 4, out)),
);
const inGround = (x: number, z: number) => {
  const { out } = from(x, z);
  return out > 0.012 && out < 0.988;
};
/** One foot each, beside the streets and not in them. */
export const PILLARS: readonly Pillar[] = (() => {
  const all: Pillar[] = [];
  for (const r of TROUGHS) {
    for (let want = 4; want < r.pts.length - 3; want += 8) {
      const [cx, , cz] = r.pts[want];
      if (!inGround(cx, cz)) continue;
      const by = WALKS.filter(
        ([a, b]) => Math.abs(a - cx) < 8 && Math.abs(b - cz) < 8,
      );
      let best: { x: number; z: number; y: number; room: number } | null = null;
      for (let j = 0; j < 9 && !(best && best.room >= 0); j++) {
        const i = want + (j % 2 ? -1 : 1) * Math.ceil(j / 2);
        const p = r.pts[clamp(i, 0, r.pts.length - 1)];
        if (!inGround(p[0], p[2])) continue;
        const room = Math.min(
          ...SPOTS.filter((s) => s.room).map(
            (s) => Math.hypot(p[0] - s.x, p[2] - s.z) - s.room - 0.3,
          ),
          ...GANTRY.map((g) => Math.hypot(p[0] - g[0], p[2] - g[2]) - 3),
          ...by.map(([a, b]) => Math.hypot(a - p[0], b - p[2]) - 1),
        );
        if (!best || room > best.room)
          best = { x: p[0], z: p[2], y: p[1], room };
      }
      if (best && best.room > -0.3)
        all.push({
          ...{ x: best.x, z: best.z, y: ground(best.x, best.z) },
          ...{ top: best.y - 0.8, run: r.id },
        });
    }
  }
  return all;
})();
export const BERTH = 0.95;
/** Where one of the crowd is: on their way as `stroll` has it, and round any pillar they meet. */
export const walkAt = (turn: number, out: number): XZ => {
  const [x, z] = stroll(turn, out);
  for (const p of PILLARS) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < BERTH && d > 0)
      return [p.x + ((x - p.x) / d) * BERTH, p.z + ((z - p.z) / d) * BERTH];
  }
  return [x, z];
};
/** From the trough to a building's nearest wall, seen from above. */
export const troughTo = (b: Box) => {
  let best = Infinity;
  for (const r of TROUGHS)
    for (const [x, , z] of r.pts)
      if (Math.abs(x - b.x) + Math.abs(z - b.z) < best + b.w + b.d + 1)
        best = Math.min(best, reach(b, x, z));
  return best;
};

// ── bridges ──────────────────────────────────────────────────────────
export type Span =
  | "rope"
  | "truss"
  | "arch"
  | "chain"
  | "rail"
  | "pipe"
  | "plank";
export interface Bridge {
  n: number;
  turn: number;
  span: Span;
  wide: number;
  /** where it leaves the stone, and where it comes to the mountain */
  a: P3;
  b: P3;
  /** how much it hangs down in the middle, or up */
  sag: number;
  /** a hole in the wall, or a shelf before a cliff with dwellings on it */
  end: "tunnel" | "ledge";
  long: number;
}
export const LEDGE = 7.4; // how far a shelf reaches from the wall
const NO_BRIDGE: [number, number][] = [
  // the sluice, the dangle and the dock need the edge for themselves
  [-7, 15],
  [-41.5, -32.5],
  [64.5, 75.5],
];
export const BRIDGES: readonly Bridge[] = (() => {
  const all: Bridge[] = [];
  const spans: Span[] = [
    ...(["rope", "truss", "chain", "arch", "plank", "rail", "pipe"] as const),
  ];
  const many = 40;
  for (let i = 0; i < many; i++) {
    const turn = -180 + ((i + 0.5 + (dice(i * 5.1) - 0.5) * 0.36) / many) * 360;
    if (NO_BRIDGE.some(([a, b]) => turn > a && turn < b)) continue;
    const n = all.length;
    const span = spans[(i * 3 + Math.floor(dice(i * 2.3) * 2)) % spans.length];
    const [x, z] = at(turn, 0.992);
    const a: P3 = [x, ground(x, z) + 0.12, z];
    // Up or down to whatever level the mountain has there; what is stiff stays nearly level.
    const free = span === "rope" || span === "chain" || span === "plank";
    const y = a[1] + (dice(i * 7.7) - 0.45) * (free ? 26 : 12);
    const t = turn * RAD + (dice(i * 9.1) - 0.5) * 0.05;
    const d = cave(t, y) - LEDGE + 1;
    const b: P3 = [Math.sin(t) * d, y, Math.cos(t) * d];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    all.push({
      ...{ n, turn, span, a, b, long },
      wide: {
        rope: 1.5,
        chain: 2.2,
        plank: 1.3,
        truss: 2.6,
        arch: 2.8,
        rail: 2.4,
        pipe: 1.8,
      }[span],
      sag:
        {
          rope: 0.085,
          chain: 0.05,
          plank: 0.1,
          truss: 0,
          arch: -0.05,
          rail: 0,
          pipe: 0.012,
        }[span] * long,
      end: dice(i * 4.4 + 2) > 0.42 ? "ledge" : "tunnel",
    });
  }
  return all;
})();
/** A point of a bridge: 0 at the stone, 1 at the mountain; and to the side. */
export const along = (b: Bridge, t: number, side = 0): P3 => {
  const [dx, dz] = [b.b[0] - b.a[0], b.b[2] - b.a[2]];
  const l = Math.hypot(dx, dz) || 1;
  return [
    b.a[0] + dx * t + (dz / l) * side,
    mix(b.a[1], b.b[1], t) - b.sag * 4 * t * (1 - t),
    b.a[2] + dz * t - (dx / l) * side,
  ];
};
/** The dwellings where a bridge ends: cut into the cliff or on the shelf before it. */
export interface Cliff extends Box {
  y: number;
  high: number;
  bridge: number;
  seed: number;
  folk: Folk;
}
export const CLIFFS: readonly Cliff[] = BRIDGES.flatMap((b) => {
  const a = Math.atan2(b.b[0], b.b[2]);
  const d = Math.hypot(b.b[0], b.b[2]) + LEDGE - 3.1;
  const many = b.end === "ledge" ? 2 : 1;
  return Array.from({ length: many }, (_, i): Cliff => {
    const seed = b.n * 10 + i;
    const w = 3.2 + dice(seed * 1.9) * 1.2;
    const side = (i ? -1 : 1) * (2.2 + w / 2 + 0.3);
    return {
      x: Math.sin(a) * d + Math.cos(a) * side,
      z: Math.cos(a) * d - Math.sin(a) * side,
      face: a + Math.PI,
      ...{ w, d: 3.2, y: b.b[1], high: 3.6 + dice(seed * 3.3) * 4.4 },
      ...{
        bridge: b.n,
        seed,
        folk: FOLKS[Math.floor(dice(seed * 7.9) * 4) % 4],
      },
    };
  });
});

// ── houses ───────────────────────────────────────────────────────────
const KEEP: readonly { x: number; z: number; r: number }[] = [
  ...SPOTS.filter((s) => s.room).map((s) => ({ x: s.x, z: s.z, r: s.room })),
  ...GANTRY.map(([x, , z]) => ({ x, z, r: 2.6 })),
];
const free = (b: Box) =>
  KEEP.every((s) => reach(b, s.x, s.z) > s.r) &&
  PILLARS.every((p) => reach(b, p.x, p.z) > 0.75);
(() => {
  let n = 1;
  const blocks: { u0: number; u1: number; cuts: number[] }[] = [];
  for (let band = 0; band < RINGS.length - 1; band++) {
    const [u0, u1] = [RINGS[band], RINGS[band + 1]];
    for (let k = 0; k < AVENUES.length; k++) {
      const [t0, t1] = [k * 45, k * 45 + 45];
      const [mx, mz] = at(t0 + 22.5, (u0 + u1) / 2);
      const many = Math.max(
        1,
        Math.round((Math.hypot(mx, mz) * 45 * RAD) / 19),
      );
      const cuts = [t0];
      for (let b = 1; b < many; b++) {
        const turn = t0 + ((b + (dice(n++) - 0.5) * 0.35) / many) * 45;
        cuts.push(turn);
        LANES.push({ turn, from: u0, to: u1, wide: 1.8 });
      }
      cuts.push(t1);
      blocks.push({ u0, u1, cuts });
    }
  }
  // The tall ones first, or they would stand in houses.
  for (const [turn, out, r, high] of [
    [13, 0.34, 1.9, 19],
    [-13, 0.62, 1.8, 17],
    [41, 0.8, 1.9, 20],
    [66, 0.44, 1.8, 21],
    [101, 0.33, 2, 18],
    [128, 0.8, 2.1, 20],
    [160, 0.42, 1.9, 24],
    [-172, 0.86, 1.9, 22],
    [-135, 0.34, 2.1, 17],
    [-100, 0.85, 2.1, 18],
    [-70, 0.4, 1.8, 20],
    [-68, 0.82, 1.9, 21],
    [-160, 0.33, 2, 19],
    [108, 0.68, 1.9, 19],
  ]) {
    const want = at(turn, out);
    let best: { b: Box; d: number; t: number } | null = null;
    for (let i = 0; i < 2 * (RINGS.length - 1); i++)
      for (let t = turn - 20; t <= turn + 20; t += 0.5) {
        const j = i % (RINGS.length - 1);
        const foot = r * (i === j ? 2.6 : 2.3);
        const mid = (RINGS[j] + RINGS[j + 1]) / 2;
        const [x, z] = at(t, mid);
        const d = Math.hypot(x - want[0], z - want[1]);
        if (best && d >= best.d) continue;
        const b = { x, z, w: foot, d: foot, face: outward(t, mid) };
        if (
          free(b) &&
          troughTo(b) > 2.4 &&
          onRings(b) < 0 &&
          onLanes(b) < 0 &&
          LANDMARKS.every((l) => Math.hypot(l.x - x, l.z - z) > 13)
        )
          best = { b, d, t };
      }
    if (best)
      LANDMARKS.push({
        ...{ ...best.b, r, high, seed: turn, turn: best.t },
        folk: districtAt(best.t).folk,
      });
  }
  for (const { u0, u1, cuts } of blocks)
    for (let b = 0; b < cuts.length - 1; b++) {
      BLOCKS.push({ u0, u1, t0: cuts[b], t1: cuts[b + 1] });
      const span = depth((cuts[b] + 5) * RAD);
      const deep = (u1 - u0) * span - STREET;
      const rows = deep > 5.2 ? 2 : 1;
      for (let row = 0; row < rows; row++) {
        const back = row === 0 && rows === 2;
        const d = Math.min(5.8, deep / rows);
        const mid = (cuts[b] + cuts[b + 1]) / 2;
        const r =
          hole(mid * RAD) +
          (back ? u0 : u1) * depth(mid * RAD) +
          (back ? d / 2 : -d / 2);
        const gap = (w: number) => (w / 2 + 0.3) / r / RAD;
        const a = cuts[b] + gap(b === 0 ? AVENUE : 1.8);
        const z = cuts[b + 1] - gap(b === cuts.length - 2 ? AVENUE : 1.8);
        const wide = (z - a) * RAD * r;
        const count = Math.max(1, Math.round(wide / 5.2));
        const parts = Array.from(
          { length: count },
          () => 0.72 + dice(n++) * 0.56,
        );
        const sum = parts.reduce((p, q) => p + q, 0);
        let gone = 0;
        for (const part of parts) {
          const turn = a + ((gone + part / 2) / sum) * (z - a);
          gone += part;
          n++;
          const own = depth(turn * RAD);
          // Where the full house doesn't fit, a smaller one does: it keeps its front on the street.
          for (const k of [1, 0.88, 0.76, 0.64, 0.54]) {
            const [w1, d1] = [(part / sum) * wide * k - 0.12, d * k - 0.14];
            const off = (STREET / 2 + 0.1 + d1 / 2) / own;
            const out = back ? u0 + off : u1 - off;
            const [x, zz] = at(turn, out);
            const box: Box = {
              ...{ x, z: zz, w: w1, d: d1 },
              face: outward(turn, out) + (back ? Math.PI : 0),
            };
            if (Math.min(w1, d1) < 1.5) break;
            if (!free(box) || onRings(box) > 0.02 || onLanes(box) > 0.02)
              continue;
            const near = troughTo(box);
            if (near < 1.15) continue; // right under a trough nobody lives
            if (
              [...LOTS, ...LANDMARKS].some(
                (l) =>
                  Math.hypot(l.x - x, l.z - zz) < 9 && overlap(l, box) > 0.02,
              )
            )
              continue;
            const home = districtAt(turn).folk;
            const q = dice(n * 1.77);
            LOTS.push({
              ...{ ...box, seed: n, turn, out, low: near < 3.2 },
              folk:
                q < 0.75
                  ? home
                  : FOLKS.filter((f) => f !== home)[
                      Math.min(2, Math.floor(((q - 0.75) / 0.25) * 3))
                    ],
            });
            break;
          }
        }
      }
    }
  // Workshops beside a trough are fed from it, some way apart, each with a drain of its own.
  let last: P3[] = [];
  for (const l of LOTS) {
    if (!l.low || l.w < 2 || l.d < 2) continue;
    const t = troughNear(l.x, l.z);
    if (
      t.d > 5.4 ||
      last.some((p) => Math.hypot(p[0] - t.at[0], p[2] - t.at[2]) < 5.2)
    )
      continue;
    // Lava doesn't climb: a house as high as the trough gets none.
    if (footOf(l) + houseOn({ ...l, tap: "?" }).high + 2.4 > t.at[1] - 0.7)
      continue;
    last = [...last, t.at];
    const id = `shop ${last.length}`;
    l.tap = id;
    NODES.push({ id, kind: "shop" });
    const y = footOf(l) + tapHigh(l);
    RUNS.push({
      ...{ id: `tap ${id}`, kind: "tap", from: t.run.to, to: id, wide: 0.26 },
      pts: [
        t.at,
        ...Array.from({ length: 5 }, (_, i): P3 => {
          const f = (i + 1) / 5;
          return [
            mix(t.at[0], l.x, f),
            mix(t.at[1], y + 0.9, f) - 0.25 * Math.sin(f * Math.PI),
            mix(t.at[2], l.z, f),
          ];
        }),
        [l.x, y, l.z],
      ],
    });
    const foot = under(l.x, l.z);
    const d = waste(id, [l.x, foot - 0.4, l.z], 0.1 + dice(l.seed * 3) * 0.08);
    RUNS.push({
      ...{ id: `through ${id}`, kind: "pipe", from: id, to: d, wide: 0.2 },
      pts: [
        [l.x, y, l.z],
        [l.x, (y + foot) / 2, l.z],
        [l.x, foot - 0.4, l.z],
      ],
    });
  }
})();
/** The lowest ground under a building. */
export function footOf(b: Box) {
  return Math.min(...corners(b).map((c) => ground(...c)));
}
/** How high the funnel on a tapped workshop's roof is, over its foot. */
export function tapHigh(l: Lot) {
  return houseOn(l).high + 1.5;
}

// ── what stands on a lot, for the drawing and for the register ───────
export interface House {
  /** the lowest ground under it */
  y: number;
  high: number;
  folk: Folk;
  /** a shop front, open to the street */
  shop: boolean;
  /** how high its walls are: up to where it steps in or out, and over that, which is 0 for most */
  walls: [number, number];
  /** the upper part is wider than the lower, as goblins build */
  over: boolean;
  /** a chimney stack, a boiler or a turret on a corner of its front: right, left or none */
  stack: -1 | 0 | 1;
}
export const rowsIn = (high: number) => Math.max(1, Math.round(high / ROW));
export function houseOn(l: Lot): House {
  const D = districtAt(l.turn);
  const q = (n: number) => dice(l.seed * 3.7 + n);
  let high = D.high[0] + q(1) ** 1.2 * (D.high[1] - D.high[0]);
  // Trolls build low and heavy, gnomes tall and thin.
  high *= { goblin: 1.04, gnome: 1.12, troll: 0.84, orc: 0.94 }[l.folk];
  if (l.low) high = Math.min(high, 3.9 + q(2) * 1.1);
  const shop = l.out > 0.1 && q(6) > (D.id === "haggle" ? 0.4 : 0.62);
  const h = high - (shop ? SHOP_HIGH : 0.3);
  const two = high > 6.6 && q(8) > (l.folk === "goblin" ? 0.3 : 0.5);
  const first = two ? h * (0.48 + q(9) * 0.18) : h;
  return {
    ...{ y: footOf(l), high, shop, folk: l.folk },
    walls: [first, h - first],
    over: two && l.folk === "goblin",
    stack: !l.low && !l.tap && q(30) > 0.76 ? (q(32) > 0.5 ? 1 : -1) : 0,
  };
}
export const houseFloors = ({ shop, walls: [low, up] }: House) =>
  Number(shop) + rowsIn(low) + (up > 0 ? rowsIn(up) : 0);
/** Where each of its floors begins, and how high it is. */
export const floorsOf = ({
  shop,
  walls: [low, up],
}: House): [y: number, h: number][] => {
  const rows = (y: number, high: number) =>
    Array.from({ length: rowsIn(high) }, (_, i): [number, number] => [
      y + (high * i) / rowsIn(high),
      high / rowsIn(high),
    ]);
  const y0 = shop ? SHOP_HIGH : 0.3;
  return [
    ...(shop ? [[0.3, SHOP_HIGH - 0.3] as [number, number]] : []),
    ...rows(y0, low),
    ...(up > 0 ? rows(y0 + low, up) : []),
  ];
};
/** A tall one's rooms go all the way up its shaft. */
export const landmarkFloors = (l: Landmark) => rowsIn(l.high * 0.82);
export { toLine };
export { rim };
