/**
 * The places of the city, seen from outside: sixteen machines that live on lava, and nine places that live on the shafts.
 * Each is drawn in its own frame: its middle on the ground, z towards the one who looks. What moves is a `Part`,
 * and a part only knows its phase, which grows while the machine has power. So a machine without lava stands still.
 * What turns is a shaft of a train (`trains.ts`): its first wheel hangs in the lava before the house, and every other one
 * is driven by the one before it.
 * Whatever people go into is made of closed bodies in `stone`; its rooms are cut out of them later. The stone is hewn,
 * piled or poured, never planed: what rocks lie at its foot is `plain`, so that no room is cut out of them.
 */
import type * as THREE from "three";
import { ARMS } from "./air";
import { choose, dice, mix, ROW, smooth, type P3 } from "./base";
import { BARE, Kit, SHOP, TALL, WINDOWS, type Stuff, type V3 } from "./kit";
import { HEART, PORTS, RUNS } from "./lava";
import { blend, shade } from "./rock";
import { hole, SPOT, type Spot } from "./stone";
import { SKINS } from "./homes";
import { barrel, door, loft, NTH, plate, port, SMOKE } from "./town";
import {
  angleOf,
  chainAt,
  drawChain,
  drawHolds,
  drawShaft,
  line,
  type Held,
  type Plan,
  type Shaft,
} from "./trains";
import { BRASS, channel, COPPER, IRON, RUST, truss, VERDIGRIS } from "./works";

export interface Part {
  at: V3;
  yaw?: number;
  /** which way it lies, when it is a shaft: it is drawn along z, and turns about that */
  axis?: V3;
  /** the shaft it is, for whoever asks what turns it */
  shaft?: string;
  draw(k: Kit): void;
  /** `p` grows by one a second at full power; `t` is the time, which runs always */
  move(o: THREE.Object3D, p: number, t: number): void;
}
export interface Machine {
  still(k: Kit): void;
  parts: Part[];
  /** what turns in it, from the lava on */
  shafts: Shaft[];
}
/** A machine as it is written down here: its shafts are drawn and held without a word about it. */
interface Made {
  still(k: Kit): void;
  parts?: Part[];
  shafts?: Shaft[];
  /** pairs of wheels with a chain round them: shaft, wheel, shaft, wheel */
  chains?: [string, number, string, number][];
}
const TAU = Math.PI * 2;
const TUSK = "#eadfc4";
const BONE = "#d8cbae";
const HOT = "#ff7a22";
// What lies about down here, and is built with.
const BASALT = "#4b4a55";
const SLAG = "#4f4a4c";
const ASH = "#8d8078";
const CLINKER = "#7d4f45";
const MOSS = "#6f7a62";

// ── hewn, piled and poured ───────────────────────────────────────────
interface Hew {
  x?: number;
  z?: number;
  y?: number;
  w: number;
  d: number;
  h: number;
  col: string;
  /** what windows it has */
  style?: number;
  stuff?: Stuff;
  /** how many corners, and how square: 2 is round, 6 is nearly a box */
  n?: number;
  sq?: number;
  /** how wide it is on top, beside its foot, and how much it swells between */
  top?: number;
  belly?: number;
  /** how rough it is */
  wild?: number;
  lean?: [number, number];
  seed?: number;
  /** so many layers, one a little beside the other */
  steps?: number;
}
/**
 * A body cut out of the rock: many corners, no two alike, and none of its faces quite upright. It is closed at every
 * height, so rooms can be cut from it. Its front stays nearly flat, for there is a door in it.
 */
const hew = (k: Kit, o: Hew) => {
  const { x = 0, z = 0, y = 0.3, w, d, h, col } = o;
  const { style = BARE, stuff = "stone", n = 12, sq = 4.4 } = o;
  const { top = 0.9, belly = 0, wild = 0.3, lean = [0, 0], seed = 1 } = o;
  const m = o.steps ?? Math.max(2, Math.round(h / 2.4));
  const ring = (i: number): V3[] => {
    const t = i / m;
    const f = mix(1, top, t) * (1 + belly * Math.sin(Math.PI * t));
    return Array.from({ length: n }, (_, j) => {
      const a = ((j + 0.5) / n) * TAU;
      const [c, s] = [Math.sin(a), Math.cos(a)];
      const q = (Math.abs(c) ** sq + Math.abs(s) ** sq) ** (-1 / sq);
      const front = s > 0.5 ? 0.25 : 1;
      const rough =
        ((dice(seed + j * 7.3) - 0.5) * 1.1 +
          (dice(seed + j * 3.1 + i * 11.7) - 0.45) * 0.9) *
        wild *
        front;
      return [
        x + lean[0] * t + c * (q * (w / 2) * f + rough),
        y + h * t,
        z + lean[1] * t + s * (q * (d / 2) * f + rough),
      ];
    });
  };
  const rows = Math.max(1, Math.round(h / ROW));
  let lo = ring(0);
  k.lid(stuff, [...lo].reverse(), shade(col, 0.7));
  for (let i = 0; i < m; i++) {
    const hi = ring(i + 1);
    for (let j = 0; j < n; j++) {
      const e = (j + 1) % n;
      const wide = Math.hypot(lo[e][0] - lo[j][0], lo[e][2] - lo[j][2]);
      const u = Math.max(1, Math.round(wide / 1.35));
      const [v0, v1] = [(rows * i) / m, (rows * (i + 1)) / m];
      k.quad(
        stuff,
        [lo[j], lo[e], hi[e], hi[j]],
        shade(col, 0.86 + dice(seed * 3 + j * 5.7 + i * 2.9) * 0.28),
        undefined,
        [
          [j * 40, v0],
          [j * 40 + u, v0],
          [j * 40 + u, v1],
          [j * 40, v1],
        ],
        // A narrow face has no room for a window.
        wide > 0.8 ? style : BARE,
      );
    }
    lo = hi;
  }
  k.lid(stuff, lo, shade(col, 1.05));
  // It wasn't put here, it was found here: behind it the rock it was cut from still goes up.
  if (stuff === "stone" && y === 0.3)
    for (const e of [-1, 1]) {
      const high = h * (0.5 + 0.42 * dice(seed * 1.7 + e));
      hew(k, {
        ...{ x: x + e * w * (0.3 + 0.12 * dice(seed + e)), z: z - d * 0.43 },
        ...{ y: y - 0.4, w: w * 0.3, d: Math.min(2.9, d * 0.5), h: high },
        ...{ col: blend(col, "#4c4650", 0.55), stuff: "plain", n: 7, sq: 2.4 },
        ...{ top: 0.42, wild: 1, steps: 3, seed: seed * 2 + e },
        lean: [-e * 0.5, 0.5],
      });
    }
};
/** Round, but by hand: a lathe with a shake in it. Points are radius and height, as there. */
const pot = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  pts: [number, number][],
  sides: number,
  col: string,
  style = 0,
  wild = 0.12,
  seed = 1,
  stuff: Stuff = "stone",
) => {
  const R = (i: number, j: number) =>
    pts[i][0] < 0.05
      ? 0
      : pts[i][0] * (1 - wild * 0.5 * (dice(seed + (j % sides) * 5.3) * 0.7 + dice(seed + (j % sides) * 2.1 + i * 7.7) * 0.6)); // prettier-ignore
  const P = (i: number, j: number): V3 => {
    const a = ((j % sides) / sides) * TAU;
    return [
      x + Math.sin(a) * R(i, j),
      y + pts[i][1],
      z + Math.cos(a) * R(i, j),
    ];
  };
  for (let i = 0; i < pts.length - 1; i++) {
    const h = pts[i + 1][1] - pts[i][1];
    const walls = style && h > 1.2;
    const rows = Math.max(1, Math.round(h / ROW));
    for (let j = 0; j < sides; j++) {
      const wide = (Math.max(pts[i][0], pts[i + 1][0]) * TAU) / sides;
      const u = Math.max(1, Math.round(wide / 1.35));
      const c = shade(col, 0.88 + dice(seed + j * 3.7 + i * 5.1) * 0.24);
      if (pts[i + 1][0] < 0.05)
        k.tri(stuff, [P(i, j), P(i, j + 1), P(i + 1, j)], c);
      else
        k.quad(
          stuff,
          [P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j)],
          c,
          undefined,
          walls
            ? [
                [j * 40, 0],
                [j * 40 + u, 0],
                [j * 40 + u, rows],
                [j * 40, rows],
              ]
            : undefined,
          walls ? style : 0,
        );
    }
  }
};
/** A lump of rock, half in the ground. */
const lump = (k: Kit, x: number, y: number, z: number, r: number, col: string, q: number, high = 0.8) => // prettier-ignore
  pot(k, x, y - r * 0.35, z, [[r, 0], [r * 1.02, r * 0.4 * high], [r * 0.62, r * 1.05 * high], [0, r * 1.35 * high]], 7, col, 0, 0.55, q, "plain"); // prettier-ignore
/** Rocks along the foot of a wall, so that it comes out of the ground and doesn't stand on it. Not before the door. */
const roots = (
  k: Kit,
  x: number,
  z: number,
  w: number,
  d: number,
  many: number,
  col: string,
  size = 0.9,
  keep = 1.5,
) => {
  for (let i = 0; i < many; i++) {
    const a = ((i + dice(i * 3.3 + w) * 0.7) / many) * TAU;
    const [c, s] = [Math.sin(a), Math.cos(a)];
    const q = (Math.abs(c) ** 5 + Math.abs(s) ** 5) ** -0.2;
    const [px, pz] = [x + (c * q * w) / 2, z + (s * q * d) / 2];
    if (s > 0 && Math.abs(px) < keep) continue;
    lump(k, px, 0.3, pz, size * (0.6 + dice(i * 7.1 + d) * 0.8), shade(col, 0.8 + dice(i * 5) * 0.4), i + w, 1.3); // prettier-ignore
  }
};
/** Six-sided columns side by side, as basalt grows: no two of one height. */
const columns = (
  k: Kit,
  at: readonly [x: number, z: number, h: number][],
  r: number,
  col = BASALT,
  y = -0.4,
) => {
  for (const [i, [x, z, h]] of at.entries()) {
    const high = h * (0.82 + dice(i * 3.7 + x) * 0.3) - y;
    k.lathe("plain", x, y, z, [[r * 1.04, 0], [r, high], [0, high + r * 0.12]], 6, shade(col, 0.8 + dice(i * 9.1) * 0.45), 0, dice(i) * 0.4); // prettier-ignore
  }
};
/** Crystals in a bunch, leaning out. */
const bunch = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  r: number,
  col: string,
  many = 5,
) => {
  // prettier-ignore
  for (let i = 0; i < many; i++) {
    const a = (i / many) * TAU + x;
    const h = r * (1.6 + dice(i * 3.1 + x) * 1.8) * (i ? 1 : 1.5);
    const out = i ? r * 0.75 : 0;
    const tip: V3 = [
      x + Math.sin(a) * (out + h * 0.35 * (i ? 1 : 0)),
      y + h,
      z + Math.cos(a) * (out + h * 0.35 * (i ? 1 : 0)),
    ];
    const foot: V3 = [x + Math.sin(a) * out, y - 0.2, z + Math.cos(a) * out];
    k.tube("glow", [foot, foot.map((v, n) => mix(v, tip[n], 0.7)) as V3, tip], [r * 0.3, r * 0.26, 0.02], shade(col, i % 2 ? 0.34 : 0.5), 5); // prettier-ignore
  }
};
/** The cap of a mushroom as big as a roof: light under it, spots on it. */
const cap = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  col: string,
  glow: string,
) => {
  pot(k, x, y, z, [[r * 0.4, -0.5], [r, 0], [r * 0.98, h * 0.3], [r * 0.7, h * 0.75], [r * 0.3, h * 0.97], [0, h]], 14, col, 0, 0.1, r, "plain"); // prettier-ignore
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU;
    k.beam("glow", [x + Math.sin(a) * r * 0.45, y - 0.52, z + Math.cos(a) * r * 0.45], [x + Math.sin(a) * r * 0.86, y - 0.16, z + Math.cos(a) * r * 0.86], 0.05, shade(glow, 0.6), 3); // prettier-ignore
  }
  for (let i = 0; i < 8; i++) {
    const [a, f] = [i * 2.4, 0.35 + 0.45 * dice(i * 3.1 + r)];
    const up = h * (1 - f ** 2 * 0.72);
    k.ball("plain", x + Math.sin(a) * r * f, y + up - 0.06, z + Math.cos(a) * r * f, r * (0.07 + dice(i) * 0.05), "#ffe9d8", 6, 0.5); // prettier-ignore
  }
};
/** A way in: two stones and one across them, and the door between. */
const gate = (
  k: Kit,
  x: number,
  z: number,
  folk: Spot["folk"],
  y = 0.3,
  size = 1,
  col = BASALT,
) => {
  // prettier-ignore
  const h = { goblin: 0.92, gnome: 0.98, troll: 1.75, orc: 1.35 }[folk] * size;
  const w = h * 0.36 + 0.28;
  k.at(x, y, z, 0, () => {
    hew(k, { x: -w, y: 0, w: 0.44, d: 0.8, h: h + 0.25, n: 6, sq: 3, col, wild: 0.1, stuff: "plain", seed: x + 2 }); // prettier-ignore
    hew(k, { x: w, y: 0, w: 0.44, d: 0.8, h: h + 0.2, n: 6, sq: 3, col, wild: 0.1, stuff: "plain", seed: x + 5 }); // prettier-ignore
    hew(k, { y: h + 0.12, w: w * 2 + 0.9, d: 0.95, h: 0.42, n: 8, sq: 4, col: shade(col, 1.15), wild: 0.12, stuff: "plain", seed: x + 9, steps: 1 }); // prettier-ignore
  });
  door(k, x, z + 0.02, folk, y, size);
};
/** A plate of stone or slag for a roof: thick, uneven, a little bigger than what is under it. */
const slab = (k: Kit, o: Hew) =>
  hew(k, { top: 0.86, wild: 0.5, stuff: "plain", steps: 1, n: 10, sq: 3.6, ...o }); // prettier-ignore

// ── what turns ───────────────────────────────────────────────────────
const partsOf = (all: readonly Shaft[]): Part[] =>
  all.map((s) => ({
    ...{ at: [...s.at], axis: [...s.axis], shaft: s.id },
    draw: (k) => drawShaft(k, s),
    move: (o, p) => void (o.rotation.z = angleOf(s, p)),
  }));
/** Falls fast and is lifted slowly, once in every turn. */
const fallen = (p: number) => {
  const f = ((p % 1) + 1) % 1;
  return f < 0.72
    ? smooth(0, 0.72, f)
    : f < 0.8
      ? 1 - ((f - 0.72) / 0.08) ** 2
      : 0;
};
/** The middle of the drop before a house, and the wheel that hangs in it. */
const drop = (s: Spot) => {
  const h = HEART[s.id];
  const [hi, lo] = [h.hi - s.y, h.lo - s.y];
  return {
    ...{ hi, lo, z: s.room * 0.42, y: (hi + lo) / 2 },
    r: Math.min(1.5, (hi - lo) / 2 - 0.5),
  };
};
/** On which side lava comes into a place, for whoever looks at its front: 1 is the right. */
const side = (s: Spot) => {
  const [x, , z] = PORTS[s.id].into;
  return (x - s.x) * Math.cos(s.face) - (z - s.z) * Math.sin(s.face) < 0
    ? -1
    : 1;
};
/** The wheel in the lava, on a shaft across the front. It hangs behind the stream, or before it. */
const mill = (
  s: Spot,
  where: "behind" | "before",
  pace: number,
  span: [number, number],
  held: Held[],
  wheels: Plan["wheels"] = [],
): Plan => {
  const d = drop(s);
  return {
    ...{ id: "mill", axis: [1, 0, 0], span, held },
    at: [0, d.y, d.z + (where === "behind" ? -d.r : d.r)],
    wheels: [{ kind: "paddles", on: 0, r: d.r }, ...wheels],
    link: {
      how: "lava",
      run: `in ${s.id}`,
      touch: [0, d.y, d.z],
      push: [0, -1, 0],
      pace,
    },
  };
};
/** Two legs down to the floor, astride. */
const legs = (
  at: number,
  x: number,
  z: number,
  wide = 0.9,
  y = 0.25,
): Held => ({
  on: at,
  to: [
    [x, y, z - wide],
    [x, y, z + wide],
  ],
  r: 0.17,
});
const rateOf = (all: readonly Shaft[], id: string) =>
  all.find((s) => s.id === id)!.rate;
/** A rod from a pin to a pin, drawn one unit long: from where to where, seen in the plane across x. */
const rod = (k: Kit) => k.beam("metal", [0, 0, 0], [0, 1, 0], 0.13, "#a8a0a8", 6); // prettier-ignore
const lay = (
  o: THREE.Object3D,
  x: number,
  y0: number,
  z0: number,
  y1: number,
  z1: number,
) => {
  // prettier-ignore
  o.position.set(x, y0, z0);
  o.rotation.x = Math.atan2(z1 - z0, y1 - y0);
  o.scale.y = Math.hypot(y1 - y0, z1 - z0);
};
const smoke = (
  s: Spot,
  x: number,
  y: number,
  z: number,
  size: number,
  alpha = 0.4,
) => {
  const [c, q] = [Math.cos(s.face), Math.sin(s.face)];
  SMOKE.push({
    of: s.id,
    at: [s.x + c * x + q * z, s.y + y, s.z - q * x + c * z],
    size,
    alpha,
  });
};
/** A chimney, piled up round a fire. It begins in the roof, so none goes through a room. */
const stack = (
  k: Kit,
  s: Spot,
  x: number,
  z: number,
  y: number,
  h: number,
  r: number,
  col: string,
) => {
  pot(k, x, y, z, [[r * 1.2, 0], [r, h * 0.35], [r * 0.82, h * 0.92], [r * 1.12, h * 0.95], [r * 1.02, h], [0, h]], 9, col, 0, 0.16, x + z, "plain"); // prettier-ignore
  k.hoop("metal", x, y + h * 0.6, z, r * 0.92, 0.1, RUST, false, 12);
  k.lathe(
    "glow",
    x,
    y + h + 0.02,
    z,
    [
      [r * 0.72, 0],
      [0, 0.02],
    ],
    10,
    "#c8401a",
  );
  smoke(s, x, y + h + 1, z, r * 2.2);
};
/** The floor every place stands on: a shelf of trodden rock, a step up from the street. */
const base = (k: Kit, s: Spot, col = "#5a5156", sides = 22) => {
  const R = (j: number) =>
    s.room * (0.97 - 0.05 * dice(s.x + (j % sides) * 3.3));
  const P = (j: number, r: number, y: number): V3 => {
    const a = ((j % sides) / sides) * TAU;
    return [Math.sin(a) * r, y, Math.cos(a) * r];
  };
  for (let j = 0; j < sides; j++) {
    const [a, b] = [R(j), R(j + 1)];
    const c = shade(col, 0.85 + dice(j * 5.1 + s.z) * 0.3);
    k.quad("stone", [P(j, a * 1.01, -2.4), P(j + 1, b * 1.01, -2.4), P(j + 1, b, 0.1), P(j, a, 0.1)], shade(c, 0.85)); // prettier-ignore
    k.quad("stone", [P(j, a, 0.1), P(j + 1, b, 0.1), P(j + 1, b * 0.97, 0.35), P(j, a * 0.97, 0.35)], c); // prettier-ignore
    k.tri("stone", [P(j, a * 0.97, 0.35), P(j + 1, b * 0.97, 0.35), [0, 0.35, 0]], shade(c, 1.04)); // prettier-ignore
  }
  k.lid("stone", Array.from({ length: sides }, (_, j) => P(sides - j, R(sides - j) * 1.01, -2.4)), shade(col, 0.6)); // prettier-ignore
};
/** Where lava falls before a house: a lip, a pan that catches it, bars where no wheel turns, and a foot of slag. */
const hearth = (k: Kit, s: Spot, wheel: -1 | 0 | 1 = 0, pan = 1) => {
  const { hi, lo, z } = drop(s);
  k.hoop("metal", 0, hi - 0.1, z, 0.95, 0.13, RUST, false, 12);
  k.lathe(
    "metal",
    0,
    lo - 0.7,
    z,
    [
      [0, -0.2],
      [1.4 * pan, 0],
      [1.6 * pan, 0.9],
      [1.35 * pan, 0.9],
      [1.1 * pan, 0.3],
      [0, 0.3],
    ],
    12,
    RUST,
  );
  k.lathe(
    "glow",
    0,
    lo - 0.1,
    z,
    [
      [1.2 * pan, 0],
      [0, 0.02],
    ],
    12,
    HOT,
  );
  const mid = wheel > 0 ? Math.PI : 0;
  for (const a of wheel
    ? [-1.2, -0.62, 0.62, 1.2]
    : [0, 1.05, 2.1, 3.14, 4.2, 5.25]) {
    // prettier-ignore
    const [c, q] = [Math.sin(a + mid), Math.cos(a + mid)];
    k.beam(
      "metal",
      [c * 1.45 * pan, lo + 0.1, z + q * 1.45 * pan],
      [c * 0.95, hi - 0.1, z + q * 0.95],
      0.09,
      IRON,
      5,
    );
  }
  pot(k, 0, 0.3, z, [[1.6 * pan, 0], [0.95 * pan, 0.8], [0.75 * pan, lo * 0.5], [0.95 * pan, lo - 1.1]], 9, SLAG, 0, 0.2, s.x, "plain"); // prettier-ignore
};

const make: Record<string, (s: Spot) => Made> = {
  /** The control house of the two wheels, over the edge of the hole. It hangs on corbels, and the line of the Crown Wheel ends in it. */
  dippers: (s) => ({
    still(k) {
      base(k, s, "#55505a", 18);
      // The edge is under its own floor on that side, so three corbels grow out of the wall of the hole.
      const edge = hole(s.a) - Math.hypot(s.x, s.z);
      for (const z of [-2.5, 0, 2.5])
        loft(
          k,
          "plain",
          plate(1.4, 1.1, -7.2, edge - 0.9, z),
          plate(2.6 - Math.abs(z) * 0.3, 1.7, -0.5, edge + 0.5 + Math.abs(z) * 0.1, z), // prettier-ignore
          z ? "#4a4652" : "#57515c",
        );
      for (let i = 0; i < 7; i++) {
        const a = -Math.PI / 2 + (i - 3) * 0.24;
        const p: V3 = [Math.sin(a) * 4.2, 0.3, Math.cos(a) * 4.2];
        k.beam("metal", p, [p[0], 1.25, p[2]], 0.07, IRON, 4);
        if (i < 6) {
          const b = a + 0.24;
          for (const y of [0.75, 1.25])
            k.beam("metal", [p[0], y, p[2]], [Math.sin(b) * 4.2, y, Math.cos(b) * 4.2], 0.05, RUST, 4); // prettier-ignore
        }
      }
      pot(k, 0, 0.3, 0, [[3.6, 0], [3.52, 2.6], [3.48, 5], [3.3, 7.4], [0, 7.5]], 14, "#8a6a62", TALL, 0.06, 3); // prettier-ignore
      // Basalt grew up round it before it was a house.
      columns(k, [[-2.9, 2.1, 5], [-3.4, 1.1, 6.6], [-3.5, 0, 4.4], [-3.2, -1.3, 7.4], [-2.2, -2.7, 6.2], [-1, -3.4, 7.8], [0.4, -3.5, 5.4], [1.8, -3, 6.8], [2.9, -1.9, 4.8], [3.4, 0.9, 5.8], [2.8, 2.1, 3.6]], 0.62); // prettier-ignore
      cap(k, 0, 8, 0, 4.5, 3.6, "#3f7f86", "#6ff0d8");
      port(k, 0, 5.6, 3.02, 0.9, BRASS);
      gate(k, 0, 3.24, "gnome");
      // Two dials, one for each wheel.
      for (const x of [-1.5, 1.5]) {
        k.at(x, 3.4, 2.92, x * 0.32, () => {
          k.tube("gold", [[0, 0, -0.3], [0, 0, 0.12]], 0.72, BRASS, 14); // prettier-ignore
          k.pane("glow", 0, 0, 0.14, 0.58, "#ffe0a0", 14);
        });
      }
    },
    parts: [-1.5, 1.5].map(
      (x, n): Part => ({
        at: [x + Math.sin(x * 0.32) * 0.17, 3.4, 2.92 + 0.17],
        draw: (k) =>
          k.beam("metal", [0, -0.12, 0], [0, 0.5, 0], 0.05, "#a82a1e", 4),
        move: (o, p) =>
          void (o.rotation.z = -0.7 + Math.sin(p * (1.1 + n * 0.3)) * 0.18),
      }),
    ),
  }),
  /** The first pot: it takes what the lip catches and shares it out to both arms. */
  highpot: (s) => {
    const z = s.room * 0.42;
    // Here lava runs under the wheel and takes it along: it comes in from the front, high over the square.
    const run = RUNS.find((r) => r.id === "in highpot")!;
    const [p, q] = [run.pts[0][1] - s.y, HEART.highpot.hi - s.y];
    const from = s.room * 0.86;
    const w = { z: 6.2, r: 1.45 };
    const lava = mix(p, q, (w.z - from) / (z - from));
    const y = lava + w.r - 0.1;
    const [ring, small] = [4.95, 1];
    const x = Math.sqrt((ring + small) ** 2 - (z - w.z) ** 2);
    const [cone, high] = [0.55, 24.2];
    // Two trestles, taller than the house, outside of the pot.
    const post = 6.5;
    const stand = (e: number): Held => ({
      on: e * post,
      to: [
        [e * (post + 0.3), 0.2, 4.3],
        [e * (post - 0.4), 0.2, 6.8],
      ],
      r: 0.26,
    });
    const shafts = line(
      {
        ...{ id: "mill", at: [0, y, w.z], axis: [1, 0, 0] },
        span: [-post - 0.3, post + 0.3],
        wheels: [
          { kind: "paddles", on: 0, r: w.r },
          { kind: "bevel", on: x - cone, r: cone, teeth: 8 },
        ],
        held: [stand(-1), stand(1)],
        link: {
          ...{ how: "lava", run: run.id, touch: [0, lava, w.z] },
          ...{ push: [0, 0, -1], pace: 1.73 },
        },
      },
      {
        ...{ id: "down", at: [x, y - cone, w.z], axis: [0, 1, 0] },
        span: [high - y + cone - 0.5, 0.2],
        wheels: [
          { kind: "bevel", on: 0, r: cone, teeth: 8 },
          { kind: "gear", on: high - y + cone, r: small, teeth: 8, thick: 0.2 },
        ],
        held: [{ on: -0.9, to: [[post + 0.02, y - 1.6, w.z - 0.1]], r: 0.16 }],
        link: { how: "teeth", by: "mill", its: 1, mine: 0 },
      },
      {
        ...{ id: "pot", at: [0, 17.4, z], axis: [0, 1, 0] },
        ...{ span: [0, 0], thick: 0.9 },
        wheels: [
          { kind: "gear", on: high - 17.4, r: ring, teeth: 40, thick: 0.22, spokes: 0 }, // prettier-ignore
        ],
        held: [{ on: 0.1, to: [[0, 16.4, z]], r: 0.9 }],
        link: { how: "teeth", by: "down", its: 1, mine: 0 },
        more(k) {
          // Drawn along z, like all that turns; its foot is at nought.
          const lathe = (stuff: Stuff, pts: [number, number][], col: string) =>
            k.tube(stuff, pts.map(([, h]) => [0, 0, h]), pts.map(([r]) => r), col, 24); // prettier-ignore
          lathe("metal", [[0.9, 0], [3.2, 1.1], [4.3, 3.6], [4.2, 6.6], [4.7, 7.4], [4.7, 7.9]], "#7d6258"); // prettier-ignore
          k.pane("glow", 0, 0, 7.94, 3.9, HOT, 24);
          k.hoop("metal", 0, 0, 7.9, 4.3, 0.42, "#6b5248", true, 24);
          k.hoop("gold", 0, 0, 3.7, 4.4, 0.18, BRASS, true, 40);
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * TAU;
            const at = (r: number, h: number): V3 => [Math.cos(a) * r, Math.sin(a) * r, h]; // prettier-ignore
            k.tube("plain", [at(4, 3), at(5, 3.4), at(5.5, 4.9)], [0.34, 0.24, 0.02], TUSK, 6); // prettier-ignore
            k.beam("metal", at(3.4, 1.4), at(4.4, 6.4), 0.14, RUST, 4);
          }
        },
      },
    );
    return {
      shafts,
      still(k) {
        base(k, s, "#574a4a");
        // A block of slag, poured where it stands, with fins that hold it.
        hew(k, { z: -4.6, w: 11.4, d: 6.7, h: 13, col: "#75504a", style: TALL, top: 0.93, wild: 0.5, seed: 4, sq: 5 }); // prettier-ignore
        for (const e of [-1, 1])
          for (const f of [-6.6, -3.6])
            loft(k, "plain", plate(2.6, 0.9, 0.2, e * 6, f), plate(0.9, 0.7, 10.6 + f * 0.3, e * 5.2, f), SLAG); // prettier-ignore
        slab(k, { y: 13.1, z: -4.6, w: 12.2, d: 7.4, h: 0.8, col: "#454049", seed: 7 }); // prettier-ignore
        k.at(0, 13.9, -4.6, 0, () =>
          k.gable("metal", 0, 0, 0, 10.6, 4.4, 5.6, "#4d3a40", "#75504a"),
        );
        // Its ridge is the back of something that was caught when they dug the cellar.
        for (let i = 0; i < 7; i++)
          k.tube("plain", [[-4.5 + i * 1.5, 18, -4.6], [-4.6 + i * 1.5, 19 + Math.sin(i * 0.52) * 1.2, -4.8]], [0.42, 0.04], BONE, 6); // prettier-ignore
        roots(k, 0, -4.6, 12, 7, 11, SLAG, 1.1);
        gate(k, 0, -1.25, "orc", 0.3, 1.2, SLAG);
        // Four legs like tusks, and a cradle they hold the pot by.
        for (const a of [0.8, 2.35, 3.93, 5.5]) {
          const P = (r: number, y: number): V3 => [
            Math.sin(a) * r,
            y,
            z + Math.cos(a) * r,
          ];
          k.tube(
            "metal",
            [P(4.6, 0.2), P(5.7, 7), P(5, 14), P(3, 17.9)],
            [0.95, 0.8, 0.62, 0.4],
            ["#5d5054", "#6d5a55", "#8a6a55", TUSK],
            9,
          );
        }
        k.hoop("metal", 0, 17.7, z, 2.9, 0.34, RUST, false, 30);
        for (const a of [0.8, 2.35])
          k.beam("metal", [Math.sin(a) * 3, 17.6, z + Math.cos(a) * 3], [Math.sin(a) * -3, 17.6, z - Math.cos(a) * 3], 0.2, IRON, 5); // prettier-ignore
        pot(k, 0, 0.3, z, [[2.4, 0], [1.2, 1.2], [1, 9], [1.1, 17.1], [0, 17.1]], 9, "#4d4347", 0, 0.16, 5, "plain"); // prettier-ignore
        // The channel over the roof lies on the same posts as the wheel.
        k.beam("metal", [-1.9, lava - 0.75, -1.4], [1.9, lava - 0.75, -1.4], 0.16, RUST, 5); // prettier-ignore
        k.beam("metal", [0, 17.6, -5.6], [0, p - 0.5, -5.6], 0.24, IRON, 5);
        stack(k, s, -4.2, -6, 14, 9, 0.9, "#6a4038");
        stack(k, s, 4.2, -6, 14, 11, 0.9, "#6a4038");
      },
    };
  },
  /** Three trip hammers, lifted by cams on one shaft and dropped on white iron. */
  hammers: (s) => {
    const X = [-5.2, 5.2];
    const d = drop(s);
    const post = (on: number, x: number): Held => ({
      on,
      to: [[x, d.y + 0.2, 1.2]],
      r: 0.18,
    });
    const pace = 0.42 * TAU;
    // A finger on the shaft goes up behind the rod and takes it along by its peg.
    const cam = (n: number) => (k: Kit) => {
      for (const e of [-0.12, 0.12])
        k.at(0, 0, X[n] + e, 0, () => {
          k.tube("metal", [[0, 0, -0.1], [0, 0, 0.1]], 0.62, IRON, 12); // prettier-ignore
          const a = -0.36 * TAU - n * Math.PI;
          k.beam("metal", [0, 0, 0], [Math.cos(a) * 1.15, Math.sin(a) * 1.15, 0], 0.2, n ? BRASS : COPPER, 5); // prettier-ignore
        });
    };
    return {
      shafts: line({
        ...mill(s, "behind", pace, [-7.1, 7.1], [post(-6.5, -6.5), post(-3.9, -3.9), post(3.9, 3.9), post(6.5, 6.5)]), // prettier-ignore
        more(k) {
          cam(0)(k);
          cam(1)(k);
        },
      }),
      still(k) {
        base(k, s, "#4d4346");
        // It has the shape of what they make: narrow in the waist, and wide where one strikes.
        hew(k, { z: -5, w: 12.8, d: 5.9, h: 9.6, col: "#7d5650", style: WINDOWS, top: 1.02, belly: -0.07, wild: 0.4, seed: 9, sq: 6 }); // prettier-ignore
        for (const e of [-1, 1])
          k.tube("plain", [[e * 6, 8.8, -5], [e * 7.6, 9.6, -5], [e * 8.6, 10.7, -5]], [1.2, 0.8, 0.06], "#5a565e", 7); // prettier-ignore
        k.at(0, 0, -5, 0, () =>
          barrel(k, 9.9, 12.4, 3.2, 5.8, "#454852", false, RUST),
        );
        roots(k, 0, -5, 13, 6, 11, SLAG, 1);
        gate(k, 0, -2, "orc", 0.3, 1.2, SLAG);
        hearth(k, s, -1);
        for (const [n, x] of X.entries()) {
          for (const e of [-1.5, 1.5])
            k.beam(
              "metal",
              [x + e, 0.3, 1.2],
              [x + e * 0.86, 17, 1.2],
              0.34,
              RUST,
              6,
            );
          k.box("metal", x, 16.6, 1.2, 4, 0.9, 1.2, IRON);
          pot(k, x, 0.3, 1.2, [[1.8, 0], [1.25, 0.7], [1.1, 1.3], [1.6, 1.8], [0, 1.8]], 8, "#4d4a55", 0, 0.12, n, "metal"); // prettier-ignore
          k.box("glow", x, 2.08, 1.2, 1.7, 0.3, 0.7, "#ffb45a");
          slab(k, { x, y: 17.4, z: 1.2, w: 5, d: 2.8, h: 1, col: "#4a4048", seed: n + 3 }); // prettier-ignore
        }
        stack(k, s, 4.6, -6.2, 12, 9, 0.9, "#5f4a52");
      },
      parts: X.map(
        (x, n): Part => ({
          at: [x, 2.4, 1.2],
          draw(k) {
            k.box("metal", 0, 0, 0, 2, 2.6, 1.7, "#57525e");
            k.box("metal", 0, 0.3, 0, 2.2, 0.4, 1.9, RUST);
            k.box("metal", 0, 2.6, 0, 0.5, 11.4, 0.5, "#8a7f86");
            k.box("metal", 0, d.y - 2.9, 0.45, 0.9, 0.3, 0.6, BRASS);
            for (const e of [-0.7, 0.7])
              k.tube(
                "plain",
                [
                  [e, 1.3, 0.8],
                  [e * 1.5, 1.9, 1.5],
                  [e * 1.3, 2.7, 1.8],
                ],
                [0.2, 0.16, 0.01],
                TUSK,
                5,
              );
          },
          move: (o, p) =>
            void (o.position.y = 2.4 + fallen(p * 0.42 + n * 0.5) * 2.2),
        }),
      ),
    };
  },
  /** Two rolls with teeth. Ore goes up on a belt, falls between them, and is gravel. */
  crusher: (s) => {
    const d = drop(s);
    const [cone, X, R] = [0.8, 2.25, 2.25];
    const front = d.z + d.r;
    const jaw = (on: number, e: number): Held => ({
      on,
      to: [[e * 5.3, d.y - 0.7, on]],
      r: 0.26,
    });
    const teeth = (k: Kit) => {
      k.tube("metal", [[0, 0, -1], [0, 0, 1.15]], 1.7, "#6d6470", 16); // prettier-ignore
      for (let i = 0; i < 12; i++)
        for (const z of [-0.7, 0, 0.75]) {
          const a = ((i + z) / 12) * TAU;
          k.tube(
            "metal",
            [
              [Math.cos(a) * 1.6, Math.sin(a) * 1.6, z],
              [Math.cos(a) * 2.2, Math.sin(a) * 2.2, z],
            ],
            [0.34, 0.05],
            "#a8a0a8",
            4,
          );
        }
    };
    const back = { kind: "gear", on: -1.55, r: R, teeth: 16, thick: 0.2 } as const; // prettier-ignore
    return {
      shafts: line(
        mill(s, "before", 0.9, [-1.6, 3.4], [legs(-1.2, -1.2, front), legs(3.1, 3.1, front)], [{ kind: "bevel", on: X - cone, r: cone, teeth: 10 }]), // prettier-ignore
        {
          ...{ id: "right roll", at: [X, d.y, 0], axis: [0, 0, 1] },
          span: [-1.8, front - cone + 0.1],
          wheels: [{ kind: "bevel", on: front - cone, r: cone, teeth: 10 }, back], // prettier-ignore
          held: [jaw(-1.25, 1), jaw(1.45, 1)],
          link: { how: "teeth", by: "mill", its: 1, mine: 0 },
          more: teeth,
        },
        {
          ...{ id: "left roll", at: [-X, d.y, 0], axis: [0, 0, 1] },
          span: [-1.8, 1.7],
          wheels: [back],
          held: [jaw(-1.25, -1), jaw(1.45, -1)],
          link: { how: "teeth", by: "right roll", its: 1, mine: 0 },
          more: teeth,
        },
      ),
      still(k) {
        base(k, s, "#6a6763");
        // Three stones for walls and one for a roof. Trolls call that a hall, and nobody argues.
        hew(k, { z: -4.8, w: 12.4, d: 6.2, h: 8.4, col: "#8f8b85", style: WINDOWS, n: 9, sq: 3.6, top: 0.88, wild: 0.6, seed: 12, steps: 3 }); // prettier-ignore
        slab(k, { y: 8.6, z: -4.9, w: 14, d: 7.4, h: 1.5, col: "#6b6964", wild: 1, seed: 5 }); // prettier-ignore
        slab(k, { x: -3, y: 10, z: -5.3, w: 5, d: 4, h: 1.1, col: MOSS, wild: 0.9, seed: 8 }); // prettier-ignore
        roots(k, 0, -4.8, 12.6, 6.2, 9, "#7d7a75", 1.4, 2.2);
        gate(k, 0, -1.75, "troll", 0.3, 1, "#87837f");
        hearth(k, s, 1);
        // Two great jaws of rock hold the rolls.
        for (const e of [-1, 1])
          hew(k, { x: e * 6.3, z: 0.4, w: 2.9, d: 4.6, h: 11, col: "#87837f", n: 8, sq: 4, top: 0.84, wild: 0.5, seed: 30 + e }); // prettier-ignore
        loft(
          k,
          "metal",
          plate(4.2, 2.6, 13.3, 0, -0.2),
          plate(8.6, 5, 16, 0, -0.4),
          RUST,
        );
        for (const [x, z] of [
          [-4, 1.6],
          [4, 1.6],
          [-4, -2.4],
          [4, -2.4],
        ])
          k.beam("metal", [x * 1.45, 11, z * 0.7], [x * 0.9, 15.3, z * 0.9], 0.2, IRON, 5); // prettier-ignore
        for (let i = 0; i < 20; i++)
          k.ball(
            "plain",
            (dice(i) - 0.5) * 7,
            15.9 + dice(i * 3) * 0.7,
            -0.4 + (dice(i * 7) - 0.5) * 3.8,
            0.6 + dice(i * 5) * 0.4,
            choose(["#8a6a5a", "#5f6a80", "#a8743c"], i),
            6,
          );
        truss(k, [8.2, 1, -3.4], [3, 17.4, -0.6], 1.6, 0.6, IRON, 2.4, 0.1);
        k.beam("metal", [6, 9, -2.4], [4.2, 13.6, -1.4], 0.24, RUST, 6);
        lump(k, -3.6, 0.3, 5.6, 1.9, "#8a7a70", 3);
        lump(k, -5, 0.3, 4.6, 1.2, "#6f6a78", 4);
      },
      parts: Array.from(
        { length: 7 },
        (_, i): Part => ({
          at: [8.2, 1.8, -3.4],
          draw: (k) =>
            k.ball(
              "plain",
              0,
              0.4,
              0,
              0.62,
              choose(["#8a6a5a", "#5f6a80", "#a8743c"], i),
              6,
            ),
          move(o, p) {
            const f = (p * 0.07 + i / 7) % 1;
            o.position.set(mix(8.2, 3, f), mix(1.7, 18, f), mix(-3.4, -0.6, f));
          },
        }),
      ),
    };
  },
  /** A furnace like a fat bottle; two bellows feed it by turns, and it pours into a ladle. */
  smelter: (s) => {
    const d = drop(s);
    const axle = d.z + d.r;
    const [X, arm] = [7, 0.75];
    const shafts = line(
      mill(
        s,
        "before",
        1.6,
        [-7.2, 7.2],
        [
          legs(-6.1, -6.1, axle, 0.8),
          legs(-1.25, -1.25, axle, 0.8),
          legs(1.25, 1.25, axle, 0.8),
          legs(6.1, 6.1, axle, 0.8),
        ],
        [
          // prettier-ignore
          { kind: "crank", on: X, r: arm, start: 0 },
          { kind: "crank", on: -X, r: arm, start: Math.PI },
        ],
      ),
    );
    const rate = rateOf(shafts, "mill");
    // Where its pin is, and how high the rod holds the lid of the bellows.
    const pin = (p: number, e: number): [y: number, z: number] => {
      const a = p * rate + (e > 0 ? 0 : Math.PI);
      return [d.y + Math.sin(a) * arm, axle - Math.cos(a) * arm];
    };
    const [hinge, long] = [1.1, 7.7];
    const lid = (p: number, e: number) => {
      const [y, z] = pin(p, e);
      return y - Math.sqrt(long ** 2 - (z - hinge) ** 2);
    };
    return {
      shafts,
      still(k) {
        base(k, s, "#4d4346");
        hew(k, { z: -5.4, w: 12.9, d: 5.8, h: 7.6, col: "#6a545a", style: TALL, top: 0.94, wild: 0.45, seed: 15, sq: 5 }); // prettier-ignore
        // Its roof is slag that ran over and was left.
        slab(k, { y: 7.8, z: -5.6, w: 13, d: 5.9, h: 1.3, col: SLAG, wild: 0.8, seed: 6 }); // prettier-ignore
        slab(k, { x: -3.4, y: 8.9, z: -5.8, w: 6, d: 4, h: 1.2, col: "#5a4a4c", wild: 0.8, seed: 16 }); // prettier-ignore
        slab(k, { x: 3.8, y: 8.9, z: -5.8, w: 4.4, d: 3.8, h: 0.9, col: "#4a3f46", wild: 0.7, seed: 26 }); // prettier-ignore
        roots(k, 0, -5.6, 12.6, 5.4, 10, SLAG, 1.1, 6);
        gate(k, -4.4, -2.85, "orc", 0.3, 1.2, SLAG);
        pot(k, 0, 0.3, -1, [[4.7, 0], [5.1, 3.4], [4.7, 8.4], [2.95, 14], [2.4, 21.4], [3, 22], [2.95, 22.8], [0, 22.8]], 16, "#8a5a48", 0, 0.08, 2); // prettier-ignore
        for (const y of [2.6, 6, 9.4, 13])
          k.hoop(
            "metal",
            0,
            y + 0.3,
            -1,
            y < 5 ? 5.02 : mix(4.95, 3.1, (y - 5) / 8),
            0.24,
            "#4a4048",
            false,
            28,
          );
        k.lathe(
          "glow",
          0,
          23.14,
          -1,
          [
            [2.2, 0],
            [0, 0.04],
          ],
          16,
          HOT,
        );
        // Teeth round its mouth.
        for (let i = 0; i < 7; i++)
          k.at(
            0,
            22.9,
            -1,
            (i / 7) * TAU,
            () =>
            k.tube("plain", [[0, -0.6, 2.8], [0, 1.4, 3.2], [0, 2.6, 2.3]], [0.36, 0.26, 0.03], BONE, 5), // prettier-ignore
          );
        smoke(s, 0, 25, -1, 6, 0.55);
        hearth(k, s, 1);
        // Its mouth, and a face of iron about it, because orcs can't leave a furnace without one.
        k.tube(
          "metal",
          Array.from({ length: 13 }, (_, i): V3 => {
            const a = (i / 12) * Math.PI;
            return [Math.cos(a) * 2, 3.4 + Math.sin(a) * 2, 4.1];
          }),
          0.34,
          RUST,
          7,
        );
        k.lid(
          "glow",
          [
            [-1.7, 3.3, 4.2],
            [1.7, 3.3, 4.2],
            ...Array.from({ length: 7 }, (_, i): V3 => {
              const a = ((i + 1) / 8) * Math.PI;
              return [Math.cos(a) * 1.7, 3.4 + Math.sin(a) * 1.7, 4.2];
            }),
          ],
          "#ff9a3a",
        );
        for (const e of [-1, 1]) {
          k.pane("glow", e * 1.7, 9.4, 3.25, 0.62, "#ffb45a", 5);
          k.tube(
            "plain",
            [
              [e * 2.2, 3.4, 3.4],
              [e * 3, 4, 4.6],
              [e * 2.9, 5.6, 5],
            ],
            [0.42, 0.32, 0.02],
            TUSK,
            7,
          );
          hew(k, { x: e * X, z: -0.4, w: 2.8, d: 3.8, h: 1, col: SLAG, stuff: "plain", n: 8, seed: e + 4 }); // prettier-ignore
          k.tube(
            "metal",
            [
              [e * 5.8, 2.2, -0.4],
              [e * 4.4, 2.2, -0.4],
            ],
            [0.5, 0.3],
            RUST,
            8,
          );
        }
      },
      parts: [-1, 1].flatMap((e): Part[] => [
        {
          at: [e * X, 1.3, -0.4],
          draw(k) {
            for (let i = 0; i < 5; i++)
              k.box(
                "plain",
                0,
                i * 0.4,
                0,
                i % 2 ? 2.3 : 1.8,
                0.4,
                i % 2 ? 3.2 : 2.7,
                i % 2 ? "#7a4a34" : "#5a3428",
              );
            k.box("metal", 0, 2, 0, 2.6, 0.3, 3.6, BRASS);
          },
          move: (o, p) => void (o.scale.y = (lid(p, e) - 1.3) / 2.3),
        },
        {
          at: [e * X, d.y, axle],
          draw: rod,
          move: (o, p) => lay(o, e * X + 0.3, lid(p, e), hinge, ...pin(p, e)),
        },
      ]),
    };
  },
  /** Where the gears are cut: the city's biggest wheel, and the train that drives it. */
  cutter: (s) => {
    const d = drop(s);
    const axle = d.z - d.r;
    const i = side(s);
    const [Y, Z, big, own] = [11.4, -1.25, 6.4, 1.1];
    const cone = 0.7;
    const x = Math.sqrt((big + own) ** 2 - (Y - d.y) ** 2);
    // The others lie about it as they fit.
    const near = (
      c: [number, number],
      r: number,
      a: number,
    ): [number, number] => [
      // prettier-ignore
      c[0] + Math.cos(a) * r,
      c[1] + Math.sin(a) * r,
    ];
    const one = near([0, Y], big + 2.5, Math.PI + 0.85);
    const two = near([0, Y], big + 2.2, -0.82);
    const three = near(two, 2.2 + 1.2, -0.72);
    const blade = near([0, Y], big + 1.12, i > 0 ? 0.92 : Math.PI - 0.92);
    const post: [number, number] = [i * 7.95, 1.4];
    const inWall = (c: [number, number]): Held => ({
      on: -0.35,
      to: [
        [c[0] * 0.9, c[1] - 0.8, -2.6],
        [c[0] * 0.9, c[1] + 0.8, -2.6],
      ],
      r: 0.18,
    });
    const small = (
      id: string,
      c: [number, number],
      r: number,
      by: string,
      col: string,
      held: Held[],
    ): Plan => ({
      // prettier-ignore
      ...{ id, at: [c[0], c[1], Z], axis: [0, 0, 1], span: [-0.6, 0.6], held },
      wheels: [{ kind: "gear", on: 0, r, col, thick: 0.2 }],
      link: { how: "teeth", by, its: 0, mine: 0 },
    });
    return {
      shafts: line(
        mill(s, "behind", 1.28, i > 0 ? [-1.6, x - cone + 0.1] : [cone - x - 0.1, 1.6], [legs(-i * 1.2, -i * 1.2, axle, 0.8), legs(i * 1.2, i * 1.2, axle, 0.8), legs(i * 5.9, i * 5.9, axle, 0.8)], [{ kind: "bevel", on: i * (x - cone), r: cone, teeth: 10 }]), // prettier-ignore
        {
          ...{ id: "side", at: [i * x, d.y, 0], axis: [0, 0, 1] },
          span: [-2, axle - cone + 0.1],
          wheels: [
            { kind: "bevel", on: axle - cone, r: cone, teeth: 10 },
            { kind: "gear", on: Z, r: own, col: COPPER, thick: 0.2 },
            { kind: "chain", on: -1.8, r: 1.4, teeth: 14, thick: 0.07 },
          ],
          held: [{ on: 1.35, to: [[post[0], d.y, post[1]], [post[0], d.y - 2.4, post[1]]] }], // prettier-ignore
          link: { how: "teeth", by: "mill", its: 1, mine: 0 },
        },
        {
          ...{ id: "great", at: [0, Y, Z], axis: [0, 0, 1], thick: 0.45 },
          span: [-1.6, 1.1],
          wheels: [
            { kind: "gear", on: 0, r: big, col: "#b8864a", thick: 0.36 },
          ],
          held: [
            { on: -1.3, to: [[0, 9, -2.9], [-1.6, 9, -3.2], [1.6, 9, -3.2]], r: 0.28 }, // prettier-ignore
            {
              on: 0.8,
              to: [
                [-4.6, 0.25, 0],
                [4.6, 0.25, 0],
              ],
              r: 0.3,
            },
          ],
          link: { how: "teeth", by: "side", its: 1, mine: 0 },
        },
        small("low", one, 2.5, "great", BRASS, [inWall(one)]),
        small("lower", two, 2.2, "great", COPPER, [inWall(two)]),
        small("last", three, 1.2, "lower", BRASS, [
          { on: 0.4, to: [[three[0] + 0.5, 0.25, Z + 0.7], [three[0] - 0.6, 0.25, Z + 0.7]] }, // prettier-ignore
        ]),
        {
          ...{ id: "blade", at: [blade[0], blade[1], Z], axis: [0, 0, 1] },
          span: [-0.75, 1],
          wheels: [
            { kind: "chain", on: -0.55, r: 0.2, teeth: 6, thick: 0.07 },
            { kind: "gear", on: 0, r: 1.1, teeth: 18, thick: 0.08, col: "#d8dae6", spokes: 3 }, // prettier-ignore
          ],
          held: [{ on: 0.75, to: [[post[0], 17.4, post[1]], [post[0], 14.6, post[1]]] }], // prettier-ignore
          link: { how: "chain", by: "side", its: 2, mine: 0 },
        },
      ),
      chains: [["side", 2, "blade", 0]],
      still(k) {
        base(k, s, "#5a5b60");
        // A geode somebody opened: grey without, and full of light where it is cracked.
        hew(k, { z: -4.8, w: 13, d: 6.1, h: 9, col: "#75687a", style: TALL, top: 0.95, wild: 0.5, seed: 21, sq: 4.6 }); // prettier-ignore
        k.at(0, 0, -4.8, 0, () =>
          barrel(k, 9.3, 12.4, 3.6, 5.8, VERDIGRIS, false, BRASS),
        );
        for (const [
          x,
          z,
          r,
        ] of [[-6.4, -6.4, 0.8], [6.5, -6.6, 0.9], [-3.4, -8, 0.7], [2.8, -8.1, 0.8]]) // prettier-ignore
          bunch(k, x, 0.4, z, r, x < 0 ? "#b48aff" : "#7fd8ff");
        roots(k, 0, -4.8, 13, 6, 10, "#5d5866", 1);
        for (const x of [-4, 0, 4]) port(k, x, 6.6, -1.7, 0.95, BRASS);
        gate(k, 0, -1.72, "gnome", 0.3, 1.2);
        hearth(k, s, -1);
        // The arm that holds the blade against the great wheel stands on this post.
        k.beam("metal", [post[0], 0.25, post[1]], [post[0], 17.8, post[1]], 0.3, IRON, 6); // prettier-ignore
        k.ball("glow", blade[0], blade[1] - 1, Z, 0.3, "#ffe2a0", 6);
      },
    };
  },
  /** Two chests of leather and copper that breathe for everybody. */
  lungs: (s) => {
    const d = drop(s);
    const axle = d.z - d.r;
    const i = side(s);
    const [X, Z, Y, arm] = [6.3, -2.6, 13.5, 0.95];
    const shafts = line(
      mill(s, "behind", 1.15, i > 0 ? [-1.6, 5] : [-5, 1.6], [legs(-i * 1.25, -i * 1.25, axle, 0.9), legs(i * 1.25, i * 1.25, axle, 0.9), legs(i * 4.3, i * 4.3, axle, 0.9)], [{ kind: "chain", on: i * 4.75, r: 0.8, teeth: 10, thick: 0.08 }]), // prettier-ignore
      {
        ...{ id: "cross", at: [0, Y, Z], axis: [1, 0, 0] },
        span: [-X - 0.1, X + 0.1],
        wheels: [
          { kind: "chain", on: i * 4.75, r: 0.8, teeth: 10, thick: 0.08 },
          { kind: "crank", on: X, r: arm, start: 0 },
          { kind: "crank", on: -X, r: arm, start: Math.PI },
        ],
        held: [-3.4, 3.4].map((x) => ({ on: x, to: [[x, Y - 0.5, -3.6]] })), // prettier-ignore
        link: { how: "chain", by: "mill", its: 1, mine: 0 },
      },
      {
        ...{ id: "fan", at: [0, 20.8, -1.9], axis: [0, 0, 1] },
        span: [-0.3, 0.3],
        wheels: [{ kind: "rim", on: 0, r: 3, thick: 0.2, spokes: 0 }],
        held: [0.5, 2.6, 4.7].map((a) => ({ on: -0.2, to: [[Math.sin(a) * 0.95, 20.8 + Math.cos(a) * 0.95, -2.5]], r: 0.09 })), // prettier-ignore
        link: { how: "air", by: "cross" },
        more(k) {
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * TAU;
            const [c, q] = [Math.cos(a), Math.sin(a)];
            const blade: [V3, V3, V3, V3] = [
              [c * 0.4, q * 0.4, 0.2],
              [c * 2.8 - q * 0.5, q * 2.8 + c * 0.5, 0.3],
              [c * 2.8 + q * 0.7, q * 2.8 - c * 0.7, -0.3],
              [c * 0.4 + q * 0.3, q * 0.4 - c * 0.3, -0.2],
            ];
            k.quad("metal", blade, "#7fd0c0");
            k.quad("metal", [...blade].reverse() as typeof blade, "#5fa898");
          }
          k.ball("metal", 0, 0, 0.1, 0.55, BRASS, 9);
        },
      },
    );
    const rate = rateOf(shafts, "cross");
    const pin = (p: number, e: number): [y: number, z: number] => {
      const a = p * rate + (e > 0 ? 0 : Math.PI);
      return [Y + Math.sin(a) * arm, Z - Math.cos(a) * arm];
    };
    const long = 5.6;
    const lid = (p: number, e: number) => {
      const [y, z] = pin(p, e);
      return y - Math.sqrt(long ** 2 - (z - Z) ** 2);
    };
    return {
      shafts,
      chains: [["mill", 1, "cross", 0]],
      still(k) {
        base(k, s, "#5a5b60");
        // A chest: brick for the flesh, and eleven ribs of something that needs them no more.
        hew(k, { z: -5.45, w: 8.6, d: 5.6, h: 14.4, col: "#7f5a58", style: TALL, top: 0.95, belly: 0.05, wild: 0.3, seed: 25, sq: 4 }); // prettier-ignore
        for (let i = 0; i < 6; i++) {
          const y = 3.4 + i * 1.95;
          const w = 1 + 0.06 * Math.sin((i / 5) * Math.PI);
          for (const e of [-1, 1])
            k.tube("plain", [[e * 0.6, y + 0.9, -8.25], [e * 3.2 * w, y + 0.6, -7.6], [e * 4.35 * w, y, -5.6], [e * 3.9 * w, y - 0.6, -3.4], [e * 2.6, y - 1, -2.7]], [0.3, 0.3, 0.28, 0.22, 0.05], BONE, 6); // prettier-ignore
        }
        // Under the cap there is a lid of tin, and a room under that.
        k.hip("metal", 0, 14.7, -5.4, 7.6, 3.6, 4.9, VERDIGRIS);
        cap(k, 0, 15.2, -5.4, 4.9, 3.6, "#4a8a86", "#7ff0d8");
        roots(k, 0, -5.4, 8.4, 5.4, 9, "#5d5a60", 0.9);
        port(k, 0, 11.6, -2.72, 1.3, BRASS);
        gate(k, 0, -2.75, "gnome", 0.3, 1.2);
        hearth(k, s, -1);
        k.tube(
          "metal",
          [
            [0, 17, -5.4],
            [0, 20.2, -5.4],
            [0, 20.8, -4.6],
            [0, 20.8, -2.4],
          ],
          1,
          VERDIGRIS,
          12,
        );
        for (const e of [-1, 1]) {
          pot(k, e * X, 0.3, Z, [[2.75, 0], [2.7, 1.4], [0, 1.4]], 14, COPPER, 0, 0.05, 3, "metal"); // prettier-ignore
          k.tube(
            "metal",
            [
              [e * (X - 1.2), 1, Z - 1.8],
              [e * 4.6, 1.8, -5.4],
              [e * 3.6, 2.6, -6],
            ],
            0.55,
            BRASS,
            9,
          );
          for (const a of [0.4, 1.6, 2.8, 4, 5.2])
            k.beam(
              "metal",
              [e * X + Math.sin(a) * 2.6, 1.6, Z + Math.cos(a) * 2.6],
              [e * X + Math.sin(a) * 2.6, 9.4, Z + Math.cos(a) * 2.6],
              0.13,
              IRON,
              5,
            );
          k.hoop("metal", e * X, 9.4, Z, 2.6, 0.2, RUST, false, 22);
        }
      },
      parts: [-1, 1].flatMap((e): Part[] => [
        {
          at: [e * X, 1.7, Z],
          draw(k) {
            for (let i = 0; i < 6; i++)
              k.lathe(
                "plain",
                0,
                i,
                0,
                [
                  [1.75, 0],
                  [2.38, 0.5],
                  [1.75, 1],
                ],
                16,
                i % 2 ? "#a3563c" : "#8a4632",
              );
            k.lathe("metal", 0, 6, 0, [[2, 0], [2.2, 0.25], [1.2, 0.8], [0.3, 1.1], [0, 1.1]], 16, COPPER); // prettier-ignore
          },
          move: (o, p) => void (o.scale.y = (lid(p, e) - 1.7) / 7.1),
        },
        {
          at: [e * X, Y, Z],
          draw: rod,
          move: (o, p) => lay(o, e * X + 0.3, lid(p, e), Z, ...pin(p, e)),
        },
      ]),
    };
  },
  /** Up out of the deep comes ore, down goes whoever digs it. */
  hoist: (s) => {
    const d = drop(s);
    const axle = d.z - d.r;
    const [cone, X, Z] = [0.7, 3, 0.75];
    const [top, sheave, way] = [29.2, 1.7, 10.4];
    // The cages hang on the great wheel, and that goes to and fro: the box down here turns the train round.
    const swing = (p: number) => (way / sheave) * 2.4 * Math.cos(p * 0.36);
    return {
      shafts: line(
        mill(s, "behind", 1.4, [-1.7, X - cone + 0.1], [legs(-1.3, -1.3, axle, 0.8), legs(1.3, 1.3, axle, 0.8)], [{ kind: "bevel", on: X - cone, r: cone, teeth: 10 }]), // prettier-ignore
        {
          ...{ id: "winder", at: [X, d.y, Z], axis: [0, 0, 1] },
          span: [-0.3, axle - cone - Z + 0.1],
          wheels: [
            { kind: "bevel", on: axle - cone - Z, r: cone, teeth: 10 },
            { kind: "chain", on: 0, r: 0.5, teeth: 8, thick: 0.08 },
          ],
          held: [{ on: 0.28, to: [[X + 0.9, 0.25, Z + 0.6], [X - 0.5, 0.25, Z + 0.4]] }], // prettier-ignore
          link: { how: "box", by: "mill", swing },
        },
        {
          ...{ id: "head", at: [0, top, -0.8], axis: [0, 0, 1], thick: 0.26 },
          span: [-0.8, 1.7],
          wheels: [
            { kind: "chain", on: Z + 0.8, r: 1.2, teeth: 14, thick: 0.08 },
            { kind: "rim", on: 0, r: sheave, thick: 0.26, spokes: 6, col: "#9a7a5a" }, // prettier-ignore
          ],
          held: [
            {
              on: -0.55,
              to: [
                [-1.6, 28, -1.6],
                [1.6, 28, -1.6],
              ],
              r: 0.2,
            },
            {
              on: 0.6,
              to: [
                [-1.6, 28, -0.6],
                [1.6, 28, -0.6],
              ],
              r: 0.2,
            },
          ],
          link: { how: "chain", by: "winder", its: 1, mine: 0 },
        },
      ),
      chains: [["winder", 1, "head", 0]],
      still(k) {
        base(k, s, "#6a6763");
        // One rock, split along its layers, and the layers used for floors.
        hew(k, { z: -4.6, w: 11.9, d: 6, h: 7, col: "#a09a8f", style: WINDOWS, n: 9, sq: 3.8, top: 0.9, wild: 0.6, seed: 31, steps: 3 }); // prettier-ignore
        for (const [i, [y, w, x]] of (
          [
            [7.4, 12.4, 0.3],
            [8.3, 10.6, -0.5],
            [9.1, 8.2, 0.4],
          ] as const
        ).entries())
          slab(k, { x, y, z: -4.7, w, d: 6.2 - i * 0.9, h: 0.85, col: choose(["#747a62", "#86837b", MOSS], i), wild: 0.9, seed: 40 + i }); // prettier-ignore
        roots(k, 0, -4.6, 11.4, 5.4, 9, "#85817a", 1.4, 5);
        gate(k, 3.4, -1.95, "troll", 0.3, 1, "#8f8b85");
        hearth(k, s, -1);
        k.box("metal", X, d.y - 1, axle - 0.35, 1.9, 1.95, 1.9, "#5a4a46", 0, 0.94); // prettier-ignore
        k.beam("metal", [X, 0.25, axle], [X, d.y - 0.9, axle - 0.2], 0.26, IRON, 6); // prettier-ignore
        for (const i of [-1, 1]) {
          k.beam("metal", [i * 5, 0.3, 1], [i * 1.6, 28, -0.6], 0.42, RUST, 6);
          k.beam(
            "metal",
            [i * 4.4, 0.3, -6.6],
            [i * 1.6, 28, -1.6],
            0.42,
            RUST,
            6,
          );
          for (const y of [7, 14, 21]) {
            const f = y / 28;
            k.beam(
              "metal",
              [i * mix(5, 1.6, f), y, mix(1, -0.6, f)],
              [i * mix(4.4, 1.6, f), y, mix(-6.6, -1.6, f)],
              0.16,
              IRON,
              5,
            );
          }
        }
        for (const y of [14, 21, 28]) {
          const f = y / 28;
          for (const [w, z] of [
            [mix(5, 1.6, f), mix(1, -0.6, f)],
            [mix(4.4, 1.6, f), mix(-6.6, -1.6, f)],
          ])
            k.beam("metal", [-w, y, z], [w, y, z], 0.16, IRON, 5);
        }
        slab(k, { y: 31.4, z: -0.9, w: 6, d: 4, h: 0.9, col: "#68645f", seed: 3 }); // prettier-ignore
        for (const i of [-1, 1])
          for (const z of [-0.7, -1.5])
            k.beam("metal", [i * 1.6, 28, z], [i * 2.3, 31.5, z], 0.24, RUST, 5); // prettier-ignore
        // Two round shafts in the floor, which go through the stone.
        for (const e of [-1, 1]) {
          pot(k, e * 1.7, 0.3, -0.8, [[1.6, 0], [1.5, 1], [1.2, 1], [1.2, 0.1], [0, 0.1]], 10, "#6d6a66", 0, 0.1, e + 3, "plain"); // prettier-ignore
          k.lathe(
            "glow",
            e * 1.7,
            0.45,
            -0.8,
            [
              [1.15, 0],
              [0, 0.01],
            ],
            12,
            "#3a1408",
          );
        }
      },
      parts: [-1, 1].flatMap((e): Part[] => {
        // As much as the wheel over them turns.
        const y = (p: number) => 13 + (e * swing(p) * sheave) / 2.4;
        return [
          {
            at: [e * 1.7, 2, -0.8],
            draw(k) {
              k.box("metal", 0, 0, 0, 1.9, 2.4, 1.7, e > 0 ? RUST : "#5f6a72");
              k.box("metal", 0, 2.4, 0, 2.1, 0.2, 1.9, BRASS);
              for (let i = 0; i < 6; i++)
                k.ball(
                  "plain",
                  (dice(i) - 0.5) * 1.2,
                  2.7,
                  dice(i * 3) - 0.5,
                  0.4,
                  "#8a6a5a",
                  5,
                );
            },
            move: (o, p) => void (o.position.y = y(p)),
          },
          {
            at: [e * 1.7, top, -0.8],
            draw: (k) =>
              k.beam("metal", [0, 0, 0], [0, -1, 0], 0.07, "#c8b8a0", 4),
            move: (o, p) => void (o.scale.y = top - (y(p) + 2.4)),
          },
        ];
      }),
    };
  },
  /** Glass blowers: bubbles swell on six long pipes and go round, high over the heat. */
  glass: (s) => {
    const d = drop(s);
    const axle = d.z - d.r;
    // It goes up on the side where lava leaves, for there the way is free.
    const i = -side(s);
    const [cone, hub, own, Y] = [0.6, 1.55, 0.85, 14.1];
    const x = Math.sqrt((hub + own) ** 2 - d.r ** 2);
    const colours = ["#5fe8c8", "#ff8ac8", "#ffc85a", "#7fb0ff", "#c89aff", "#a8f05a"]; // prettier-ignore
    const pipe = (a: number, r: number): V3 => [Math.cos(a) * r, Math.sin(a) * r, 0.5 + r * 0.14]; // prettier-ignore
    const shafts = line(
      mill(
        s,
        "behind",
        1,
        i > 0 ? [-1.5, x - cone + 0.1] : [cone - x - 0.1, 1.5], // prettier-ignore
        [-1.05, 1.05].map((x) => ({ on: x, to: [[x, 8.4, 0.1], [x, 9.6, -0.3]] })), // prettier-ignore
        [{ kind: "bevel", on: i * (x - cone), r: cone, teeth: 8 }],
      ),
      {
        ...{ id: "up", at: [i * x, d.y + cone, axle], axis: [0, 1, 0] },
        span: [-0.2, Y - d.y - cone + 0.3],
        wheels: [
          { kind: "bevel", on: 0, r: cone, teeth: 8 },
          { kind: "gear", on: Y - d.y - cone, r: own, teeth: 7, thick: 0.18 },
        ],
        held: [
          {
            on: 2.2,
            to: [
              [i * 0.9, 13.4, -2.1],
              [i * 1, 11.6, -1.9],
            ],
          },
        ],
        link: { how: "teeth", by: "mill", its: 1, mine: 0 },
      },
      {
        ...{ id: "ring", at: [0, Y, d.z], axis: [0, 1, 0] },
        span: [-0.3, 3.4],
        wheels: [{ kind: "gear", on: 0, r: hub, teeth: 13, thick: 0.18 }],
        held: [{ on: 3, to: [[-0.7, 16.8, -2.2], [0.7, 16.8, -2.2], [0, 15, -2]], r: 0.19 }], // prettier-ignore
        link: { how: "teeth", by: "up", its: 1, mine: 0 },
        more(k) {
          for (let n = 0; n < 6; n++)
            k.tube("metal", [pipe((n / 6) * TAU, 0.2), pipe((n / 6) * TAU, 4)], 0.09, BRASS, 5); // prettier-ignore
        },
      },
    );
    const rate = rateOf(shafts, "ring");
    return {
      shafts,
      still(k) {
        base(k, s, "#565049");
        // A kiln piled up of slag, with every bottle in it that ever went wrong.
        pot(k, 0, 0.3, -3, [[5, 0], [5.1, 3], [4.25, 7], [2.7, 10.4], [0, 11.6]], 14, "#8a5f4c", 0, 0.07, 6); // prettier-ignore
        pot(k, 0, 9.6, -3, [[1.6, 0], [1.1, 7], [1.45, 7.3], [1.4, 8], [0, 8]], 9, CLINKER, 0, 0.1, 7); // prettier-ignore
        k.lathe(
          "glow",
          0,
          17.64,
          -3,
          [
            [1, 0],
            [0, 0.02],
          ],
          12,
          "#c8401a",
        );
        smoke(s, 0, 19, -3, 3);
        for (let i = 0; i < 11; i++) {
          const a = (i / 11) * TAU + 0.3;
          k.at(Math.sin(a) * 4.3, 5.4, -3 + Math.cos(a) * 4.3, a, () => {
            k.ball(
              "glass",
              0,
              0,
              0.15,
              0.6,
              choose(["#7ff0d8", "#ff9fd0", "#ffd37a", "#8fb8ff"], i),
              9,
            );
            k.ball(
              "glow",
              0,
              0,
              0.1,
              0.24,
              choose(["#58d8b8", "#ff7ab8", "#ffb84a", "#6a9aff"], i),
              6,
            );
          });
        }
        roots(k, 0, -3, 9.6, 9.6, 13, SLAG, 1, 3.4);
        gate(k, 0, 1.8, "goblin", 0.3, 1.3, SLAG);
        // A lump of slag with a room in it, and a plate of iron for a lid.
        hew(k, { x: 5.4, z: -4.4, w: 4.2, d: 4.6, h: 5.4, col: "#6f7566", style: WINDOWS, n: 9, sq: 3, top: 0.85, wild: 0.4, seed: 45, lean: [0.2, 0] }); // prettier-ignore
        slab(k, { x: 5.6, y: 5.6, z: -4.4, w: 4.7, d: 5, h: 0.5, col: RUST, stuff: "metal", wild: 0.4, seed: 5 }); // prettier-ignore
        k.tube("metal", [[6.6, 5.9, -5], [6.6, 7.4, -5], [7.1, 7.9, -5], [7.1, 9, -5]], 0.24, "#5d5560", 7); // prettier-ignore
        hearth(k, s, -1);
      },
      parts: colours.map(
        (c, n): Part => ({
          at: [0, Y, d.z],
          draw(k) {
            k.ball("glass", 0, 0, 0, 1, c, 14);
            k.ball("glow", 0, 0, 0, 0.42, blend(c, "#ff8a2a", 0.55), 8);
          },
          move(o, p) {
            // On the end of its pipe: seen from above, against the clock is from x to -z.
            const a = (n / 6) * TAU + p * rate;
            const f = (p * 0.05 + n / 6) % 1;
            o.position.set(Math.cos(a) * 4.3, Y + 1.12, d.z - Math.sin(a) * 4.3); // prettier-ignore
            o.scale.setScalar(
              0.18 + 0.95 * smooth(0, 0.8, f) * (1 - smooth(0.94, 1, f)),
            );
          },
        }),
      ),
    };
  },
  /** It tells the time by drops of lava, and it is wrong in a way everybody knows. */
  clock: (s) => {
    const d = drop(s);
    const axle = d.z - d.r;
    const cone = 0.6;
    const [cups, wall] = [4.9, -1.5];
    // It waits for its drop, and then it goes on by one blade.
    const tick = (p: number) =>
      (Math.floor(p * 0.5) + smooth(0.7, 1, (p * 0.5) % 1)) * (TAU / 6);
    const own = mill(
      s,
      "behind",
      1,
      [wall - cone - 0.1, cups - cone + 0.1],
      [
        legs(-0.95, -0.95, axle, 0.8),
        legs(1.1, 1.1, axle, 0.8),
        legs(3.7, 3.7, axle, 0.8),
      ],
      [
        // prettier-ignore
        { kind: "bevel", on: cups - cone, r: cone, teeth: 8 },
        { kind: "bevel", on: wall - cone, r: cone, teeth: 8 },
      ],
    );
    return {
      shafts: line(
        { ...own, swing: tick },
        {
          ...{ id: "cups", at: [cups, 0.3, axle], axis: [0, 1, 0] },
          span: [0, d.y - cone - 0.1],
          wheels: [{ kind: "bevel", on: d.y - cone - 0.3, r: cone, teeth: 8 }],
          held: [{ on: 0.15, to: [[cups, 0, axle]], r: 0.4 }],
          link: { how: "teeth", by: "mill", its: 1, mine: 0 },
          more(k) {
            for (let i = 0; i < 6; i++) {
              const a = (i / 6) * TAU;
              const z = 1.2 + i * 1.1;
              const at = (r: number, h: number): V3 => [Math.cos(a) * r, Math.sin(a) * r, h]; // prettier-ignore
              k.beam("metal", at(0, z), at(1.4, z), 0.08, IRON, 4);
              k.tube("metal", [at(1.6, z - 0.2), at(1.6, z + 0.3)], [0.2, 0.45], BRASS, 8); // prettier-ignore
              k.ball("glow", ...at(1.6, z + 0.3), 0.24, HOT, 5);
            }
          },
        },
        {
          ...{ id: "hands", at: [wall, d.y, -0.6], axis: [0, 0, 1] },
          span: [-0.4, axle - cone + 0.7],
          wheels: [{ kind: "bevel", on: axle - cone + 0.6, r: cone, teeth: 8 }],
          held: [{ on: 0.1, to: [[wall, d.y, -1]], r: 0.3 }],
          link: { how: "teeth", by: "mill", its: 2, mine: 0 },
        },
      ),
      still(k) {
        base(k, s, "#575149");
        // Three lumps, each put on the last by somebody else.
        hew(k, { z: -3, w: 6.8, d: 5.8, h: 9, col: "#747b66", style: WINDOWS, n: 10, sq: 3.6, top: 0.96, wild: 0.4, seed: 51 }); // prettier-ignore
        slab(k, { x: 0.2, y: 9.05, z: -3, w: 7.6, d: 6.5, h: 0.35, col: RUST, stuff: "metal", wild: 0.5, seed: 52 }); // prettier-ignore
        hew(k, { x: 0.4, y: 9.3, z: -3, w: 5.4, d: 4.9, h: 8.4, col: "#8a6a5a", style: TALL, n: 10, sq: 4, top: 0.98, wild: 0.3, seed: 53 }); // prettier-ignore
        loft(
          k,
          "metal",
          plate(6.2, 5.8, 17.7, 0.4, -3),
          plate(1, 1, 24.6, 1.3, -3),
          "#5f6a5c",
        );
        // Patches on the hat, and a splinter of ore on its tip.
        for (const [x, y, z] of [[1.6, 19.4, -0.75], [-0.6, 21, -1.4], [1.7, 22.2, -1.9]]) // prettier-ignore
          k.box("metal", x, y, z, 1, 0.8, 0.14, choose([RUST, COPPER, "#8a8470"], y * 5)); // prettier-ignore
        bunch(k, 1.3, 24.5, -3, 0.5, "#c8f05a", 4);
        k.tube(
          "gold",
          [
            [0.4, 13.8, -0.8],
            [0.4, 13.8, -0.36],
          ],
          2.3,
          BRASS,
          28,
        );
        k.pane("glow", 0.4, 13.8, -0.33, 1.95, "#ffe0a0", 28);
        for (let i = 0; i < 13; i++) {
          const a = (i / 13) * TAU;
          k.beam(
            "metal",
            [0.4 + Math.sin(a) * 1.5, 13.8 + Math.cos(a) * 1.5, -0.28],
            [0.4 + Math.sin(a) * 1.85, 13.8 + Math.cos(a) * 1.85, -0.28],
            0.07,
            "#3a2a24",
            4,
          );
        }
        roots(k, 0, -3, 7, 6, 10, SLAG, 1, 2.6);
        gate(k, -1.6, -0.1, "goblin", 0.3, 1.2, SLAG);
        hearth(k, s, -1);
        k.beam("metal", [-4.6, 0.3, -0.7], [-4.6, 18, -0.7], 0.24, RUST, 6);
        k.beam("metal", [-4.8, 17.6, -0.7], [-1.8, 17, -1], 0.2, RUST, 5);
        k.beam("metal", [-4.6, 17.4, -0.8], [-4.6, 17.4, 0.4], 0.16, IRON, 6);
        k.beam("metal", [-4.6, 9.4, -0.7], [-2.8, 9.4, -1.4], 0.16, IRON, 5);
      },
      parts: [
        ...(
          [
            [1.7, 0.09, TAU / 13],
            [1.2, 0.13, TAU / 169],
          ] as const
        ).map(
          ([l, r, w], n): Part => ({
            at: [0.4, 13.8, -0.2 + n * 0.06],
            // The works behind the dial take their turn from the shaft that goes into the wall.
            shaft: "hands",
            draw: (k) =>
              k.beam("metal", [0, -0.3, 0], [0, l, 0], r, "#2a1c18", 5),
            // It moves with a drop, not in between.
            move: (o, p) =>
              void (o.rotation.z =
                -Math.floor(p * 0.5) * w - smooth(0.7, 1, (p * 0.5) % 1) * w),
          }),
        ),
        {
          at: [-4.6, 17.4, 0.2],
          draw(k) {
            // Short enough to pass over the lava that comes in there.
            k.beam("gold", [0, 0, 0], [0, -2.7, 0], 0.1, BRASS, 6);
            k.tube(
              "gold",
              [
                [0, -3.1, -0.2],
                [0, -3.1, 0.2],
              ],
              0.85,
              BRASS,
              18,
            );
            k.pane("glow", 0, -3.1, 0.24, 0.5, HOT, 14);
          },
          move: (o, p) => void (o.rotation.z = 0.32 * Math.sin(p * 2.6)),
        },
      ],
    };
  },
  /** Nobody remembers what it was built for. It turns, so it is oiled. */
  engine: (s) => {
    const d = drop(s);
    const axle = d.z - d.r;
    const [X, Y, Z] = [6.6, 5.6, -0.6];
    const [cone, a, b] = [0.6, 0.5, 1];
    const shafts = line(
      mill(s, "behind", 1.8, [-1.6, X - cone + 0.1], [legs(-1.25, -1.25, axle, 0.8), legs(1.25, 1.25, axle, 0.8), legs(4.7, 4.7, axle, 0.8)], [{ kind: "bevel", on: X - cone, r: cone, teeth: 8 }]), // prettier-ignore
      {
        ...{ id: "governor", at: [X, Y + b, axle], axis: [0, 1, 0] },
        span: [-0.1, d.y - cone - Y - b + 0.1],
        wheels: [
          { kind: "bevel", on: d.y - cone - Y - b, r: cone, teeth: 8 },
          { kind: "bevel", on: 0, r: a, teeth: 8 },
        ],
        held: [
          { on: 0.62, to: [[X - 0.9, 0.25, axle + 0.9], [X + 0.9, 0.25, axle + 0.9]] }, // prettier-ignore
        ],
        link: { how: "teeth", by: "mill", its: 1, mine: 0 },
        more(k) {
          for (const e of [-1, 1]) {
            k.beam("metal", [0, 0, 2.6], [e * 1.2, 0, 1.6], 0.07, BRASS, 4);
            k.ball("metal", e * 1.25, 0, 1.5, 0.4, BRASS, 9);
          }
        },
      },
      {
        ...{ id: "flywheel", at: [X, Y, Z], axis: [0, 0, 1], thick: 0.26 },
        span: [-2, axle - a - Z + 0.1],
        wheels: [
          { kind: "bevel", on: axle - a - Z, r: b, teeth: 16 },
          { kind: "rim", on: 0, r: 4.6, col: "#8a6045", thick: 0.42, spokes: 8 }, // prettier-ignore
          { kind: "crank", on: 0.75, r: 1.7, start: 0 },
        ],
        held: [
          { on: -1.6, to: [[X - 0.8, 0.25, Z - 1.6], [X + 0.8, 0.25, Z - 1.6]], r: 0.26 }, // prettier-ignore
          { on: 2, to: [[X - 0.8, 0.25, Z + 2], [X + 0.8, 0.25, Z + 2]], r: 0.26 }, // prettier-ignore
        ],
        link: { how: "teeth", by: "governor", its: 1, mine: 0 },
      },
    );
    const rate = rateOf(shafts, "flywheel");
    // The beam rocks as the rod from the great wheel lets it.
    const rock = (p: number) => 0.26 * Math.sin(p * rate);
    return {
      shafts,
      still(k) {
        base(k, s, "#5a5b60", 28);
        // Basalt, as it stood: they only cut the windows.
        hew(k, { z: -6.4, w: 14, d: 5.8, h: 11, col: "#6a6470", style: TALL, n: 14, sq: 5, top: 0.95, wild: 0.35, seed: 61 }); // prettier-ignore
        columns(k, Array.from({ length: 9 }, (_, i): [number, number, number] => [-6.4 + i * 1.6, -9.35 + Math.abs(i - 4) * 0.16, 12.5 - Math.abs(i - 5) * 1.1]), 0.86); // prettier-ignore
        columns(k, [[-7.2, -7.8, 9.6], [-7.3, -6.2, 7.4], [-7.1, -4.7, 5], [7.2, -7.8, 8.8], [7.3, -6.3, 6.4], [7.1, -4.8, 4.2]], 0.84); // prettier-ignore
        k.hip("metal", 0, 11.3, -6.4, 14, 4.4, 5.8, "#3f8780");
        for (const x of [-4.6, 0, 4.6]) port(k, x, 8, -3.4, 1.2, BRASS);
        roots(k, 0, -6.4, 13.6, 5.8, 9, BASALT, 0.8);
        gate(k, 0, -3.45, "gnome", 0.3, 1.3);
        hearth(k, s, -1);
        for (const z of [-2, 0.8]) {
          k.beam("metal", [-2.4, 0.3, z], [0, 17, z], 0.36, RUST, 6);
          k.beam("metal", [2.4, 0.3, z], [0, 17, z], 0.36, RUST, 6);
        }
        k.tube(
          "metal",
          [
            [0, 17, -2.6],
            [0, 17, 1.4],
          ],
          0.44,
          IRON,
          10,
        );
        pot(k, -6.4, 0.3, -0.6, [[2, 0], [1.9, 7.4], [2.1, 7.6], [2.1, 8.2], [0, 8.4]], 14, COPPER, 0, 0.06, 4, "metal"); // prettier-ignore
        for (const y of [1.6, 4, 6.4])
          k.hoop("gold", -6.4, y, -0.6, 1.95, 0.14, BRASS, false, 20);
        stack(k, s, -4.8, -7.6, 13.3, 9.7, 0.8, BASALT);
      },
      parts: [
        {
          at: [0, 17, -0.6],
          draw(k) {
            loft(
              k,
              "metal",
              [
                [-7, -0.4, 0.4],
                [7, -0.4, 0.4],
                [7, -0.4, -0.4],
                [-7, -0.4, -0.4],
              ],
              [
                [-7, 0.5, 0.4],
                [7, 0.5, 0.4],
                [7, 0.5, -0.4],
                [-7, 0.5, -0.4],
              ],
              VERDIGRIS,
            );
            k.beam("metal", [-6.8, 0.4, 0], [0, 2, 0], 0.16, RUST, 5);
            k.beam("metal", [6.8, 0.4, 0], [0, 2, 0], 0.16, RUST, 5);
            k.beam("metal", [0, 0, 0], [0, 2, 0], 0.18, RUST, 5);
            k.ball("gold", 0, 0, 0.6, 0.6, BRASS, 9);
          },
          move: (o, p) => void (o.rotation.z = rock(p)),
        },
        {
          at: [-6.4, 8, -0.6],
          draw: (k) => k.beam("gold", [0, 0, 0], [0, 8.4, 0], 0.22, BRASS, 7),
          move: (o, p) => void (o.position.y = 8.6 - 6.4 * Math.sin(rock(p))),
        },
        {
          at: [X, Y, 0.35],
          draw: (k) => k.beam("metal", [0, 0, 0], [0, 1, 0], 0.2, "#a8a0a8", 6),
          move(o, p) {
            const t = p * rate;
            const [x0, y0] = [X + Math.cos(t) * 1.7, Y + Math.sin(t) * 1.7];
            const q = rock(p);
            const [x1, y1] = [Math.cos(q) * 6.6, 17 + Math.sin(q) * 6.6];
            o.position.set(x0, y0, 0.35);
            o.rotation.z = -Math.atan2(x1 - x0, y1 - y0);
            o.scale.y = Math.hypot(x1 - x0, y1 - y0);
          },
        },
      ],
    };
  },
  /** The end of the way: what is left goes out by seven mouths. */
  sluice: (s) => {
    const d = drop(s);
    const r = 1.2;
    const axle = d.z - r;
    const [X, Y, arm] = [-2.65, 9.2, 0.65];
    const own = mill(s, "behind", 1.6, [-4.1, 0.9], [legs(-1.05, -1.05, axle, 0.7), legs(0.75, 0.75, axle, 0.7), legs(-3.4, -3.4, axle, 0.7)], [{ kind: "chain", on: -3.95, r: 0.35, teeth: 6, thick: 0.07 }]); // prettier-ignore
    const shafts = line(
      {
        ...own,
        at: [0, d.y, axle],
        wheels: [{ ...own.wheels[0], r }, own.wheels[1]],
      },
      {
        ...{ id: "winch", at: [0, Y, 0.5], axis: [1, 0, 0] },
        span: [-4.1, -1.7],
        wheels: [
          { kind: "chain", on: -3.95, r: 1.4, teeth: 16, thick: 0.07 },
          { kind: "crank", on: X - 0.2, r: arm, start: 0 },
        ],
        held: [-3.4, -1.9].map((x) => ({ on: x, to: [[x, Y, -0.1]] })), // prettier-ignore
        link: { how: "chain", by: "mill", its: 1, mine: 0 },
      },
    );
    const rate = rateOf(shafts, "winch");
    return {
      shafts,
      chains: [["mill", 1, "winch", 0]],
      still(k) {
        base(k, s, "#575049", 16);
        // The heap where the slag of all the others ends, and somebody moved in.
        hew(k, { x: 3.6, z: -1.4, w: 5.6, d: 5.2, h: 5, col: "#706a62", style: WINDOWS, n: 10, sq: 3.2, top: 0.84, wild: 0.4, seed: 71 }); // prettier-ignore
        slab(k, { x: 3.6, y: 5.2, z: -1.5, w: 5.6, d: 5.2, h: 0.4, col: RUST, stuff: "metal", wild: 0.5, seed: 72 }); // prettier-ignore
        slab(k, { x: 3.2, y: 5.6, z: -1.9, w: 3.6, d: 3.2, h: 1.1, col: SLAG, wild: 0.7, seed: 73 }); // prettier-ignore
        k.tube("metal", [[4.6, 5.5, -2.4], [4.6, 7, -2.4], [5, 7.5, -2.4], [5, 8.8, -2.4]], 0.2, "#5d5560", 7); // prettier-ignore
        roots(k, 3.6, -1.4, 5.4, 5, 8, SLAG, 0.8, 0);
        gate(k, 3.6, 1, "goblin", 0.3, 1.2, SLAG);
        const h = HEART.sluice;
        const z = d.z;
        k.lathe(
          "metal",
          0,
          h.lo - s.y - 0.6,
          z,
          [
            [0, -0.2],
            [1.5, 0],
            [1.7, 0.8],
            [1.4, 0.8],
            [1.2, 0.3],
            [0, 0.3],
          ],
          12,
          RUST,
        );
        pot(k, 0, 0.3, z, [[1.5, 0], [1, 1], [0.9, h.lo - s.y - 1]], 8, SLAG, 0, 0.2, 7, "plain"); // prettier-ignore
        for (const x of [-3.4, -1.9])
          k.beam("metal", [x, 0.3, 0], [x, 9.6, 0], 0.26, IRON, 6);
        k.beam("metal", [-3.8, 9.6, 0], [-1.5, 9.6, 0], 0.2, RUST, 6);
      },
      parts: [
        {
          at: [X, 3, 0],
          draw: (k) => {
            k.box("metal", 0, 0, 0, 1.3, 3, 0.3, RUST);
            k.beam("metal", [0, 3, 0], [0, 6.2, 0], 0.1, BRASS, 5);
            // The pin of the winch goes to and fro in this slot, and the gate goes up and down with it.
            for (const y of [6.2, 6.62])
              k.beam("metal", [0, y, -0.3], [0, y, 1.3], 0.1, BRASS, 5);
          },
          move: (o, p) =>
            void (o.position.y = Y - 6.41 + arm * Math.sin(p * rate)),
        },
      ],
    };
  },
  /** All the hot water there is, and the pipes know it. */
  boiler: (s) => ({
    still(k) {
      base(k, s, "#6a6763");
      // Boulders from the stream that isn't there any more, with a flat one on top.
      hew(k, { z: -4.8, w: 9.2, d: 4.7, h: 6.4, col: "#868a7b", style: WINDOWS, n: 9, sq: 3.4, top: 0.92, belly: 0.05, wild: 0.45, seed: 81, steps: 3 }); // prettier-ignore
      slab(k, { y: 6.55, z: -4.9, w: 10, d: 5.4, h: 0.9, col: "#6f6a5f", wild: 0.8, seed: 82 }); // prettier-ignore
      roots(k, 0, -4.8, 9.4, 4.8, 9, "#7d7f74", 1.3, 4.2);
      gate(k, 2.6, -2.5, "troll", 0.3, 1, "#8a877f");
      // Slim below, or it would hang in the beds of the stokers behind it.
      k.lathe(
        "stone",
        0,
        3.4,
        -0.4,
        [
          [1.2, 0],
          [2.4, 1.6],
          [4, 3],
          [4.5, 4.5],
          [3.9, 7.4],
          [2.2, 9.2],
          [0, 9.9],
        ],
        20,
        COPPER,
      );
      for (const [y, r] of [
        [5, 2.55],
        [7.8, 4.62],
        [10.8, 4],
      ] as const)
        k.hoop("metal", 0, y, -0.4, r, 0.22, RUST, false, 30);
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * TAU;
        k.ball(
          "gold",
          Math.sin(a) * 4.62,
          7.8,
          -0.4 + Math.cos(a) * 4.62,
          0.16,
          BRASS,
          4,
        );
      }
      // It sits on four rocks, and the rocks are what it is afraid of losing.
      for (const a of [0.6, 1.8, 4.48, 5.68]) {
        const [x, z] = [Math.sin(a) * 4, -0.4 + Math.cos(a) * 4];
        pot(k, x, 0.3, z, [[1.3, 0], [0.95, 1.6], [0.8, 3.6], [1.1, 6], [0, 6.2]], 7, "#7a7a72", 0, 0.3, a, "plain"); // prettier-ignore
      }
      k.lathe(
        "gold",
        0,
        13.2,
        -0.4,
        [
          [0.9, 0],
          [0.8, 2.2],
          [1.2, 2.4],
          [1.2, 2.9],
          [0, 3],
        ],
        12,
        BRASS,
      );
      for (const e of [-1, 1])
        k.tube(
          "metal",
          [
            [e * 3.4, 10.4, -1],
            [e * 5.4, 11, -1.6],
            [e * 6.2, 8, -2],
            [e * 6.2, 0, -2.2],
          ],
          0.5,
          e > 0 ? COPPER : VERDIGRIS,
          9,
        );
      smoke(s, 0, 17, -0.4, 3.4, 0.5);
      hearth(k, s, 0);
    },
    parts: [
      {
        at: [0, 16, -0.4],
        draw: (k) =>
          k.lathe(
            "gold",
            0,
            0,
            0,
            [
              [0.9, 0],
              [0.7, 0.5],
              [0.2, 0.7],
              [0.2, 1.3],
              [0, 1.4],
            ],
            10,
            BRASS,
          ),
        move: (o, p) =>
          void (o.position.y =
            16.2 + 0.7 * Math.max(0, Math.sin(p * 2.1)) ** 6),
      },
      ...[-1.7, 0, 1.7].map(
        (x, n): Part => ({
          at: [x, 8.6 - Math.abs(x) * 0.2, 4.15 - Math.abs(x) * 0.22],
          draw: (k) => {
            k.beam("metal", [0, -0.1, 0.2], [0, 0.55, 0.2], 0.06, "#c8342e", 4);
          },
          move: (o, p, t) =>
            void (o.rotation.z =
              Math.sin(t * (1.3 + n * 0.4)) * 0.5 + (p % 3) * 0.05),
        }),
      ),
    ],
  }),
  /** The long kitchen: whatever turns on the spit has turned since morning. */
  spit: (s) => {
    const d = drop(s);
    const axle = d.z - d.r;
    const [X, Y, Z] = [5.7, 5, 1.6];
    return {
      shafts: line(
        mill(s, "behind", 1.4, [-4.7, X + 0.2], [legs(-4.4, -4.4, axle, 1), legs(4.4, 4.4, axle, 1)], [{ kind: "chain", on: X, r: 0.45, teeth: 8, thick: 0.08 }]), // prettier-ignore
        {
          ...{ id: "spit", at: [0, Y, Z], axis: [1, 0, 0], thick: 0.16 },
          span: [-5.2, X + 0.2],
          wheels: [{ kind: "chain", on: X, r: 0.9, teeth: 14, thick: 0.08 }],
          held: [-4.7, 4.9].map((x) => ({ on: x, to: [[x, 0.25, Z - 0.7], [x, 0.25, Z + 0.7]] })), // prettier-ignore
          link: { how: "chain", by: "mill", its: 1, mine: 0 },
          more(k) {
            for (const [z, r, c] of [
              [-2.4, 1, "#a8623a"],
              [0, 1.25, "#b8703a"],
              [2.4, 0.95, "#9a5a34"],
            ] as const) {
              k.tube(
                "plain",
                [
                  [0, 0, z - 1.1],
                  [0, 0, z - 0.6],
                  [0, 0, z + 0.6],
                  [0, 0, z + 1.1],
                ],
                [0.3, r, r * 0.9, 0.3],
                c,
                10,
              );
              k.beam(
                "plain",
                [0, r * 0.7, z],
                [0.3, r * 1.6, z + 0.5],
                0.17,
                TUSK,
                5,
              );
            }
          },
        },
      ),
      chains: [["mill", 1, "spit", 0]],
      still(k) {
        base(k, s, "#4d4346");
        // Ash brick below; over it the hide of something large, on its own ribs.
        hew(k, { z: -4.2, w: 11.2, d: 4.2, h: 5.6, col: ASH, style: WINDOWS, n: 12, sq: 5, top: 0.97, wild: 0.25, seed: 91 }); // prettier-ignore
        const back = (i: number, f: number): V3 => {
          const a = f * Math.PI;
          const w = 2.7 * (1 - Math.abs(i / 6 - 0.5) ** 3 * 2.4);
          const sag = i % 2 ? 0.93 : 1;
          return [-6.2 + (i * 12.4) / 6, 5.7 + Math.sin(a) ** 0.8 * (3.1 - Math.abs(i / 6 - 0.45) * 2.6) * sag, -4.2 + Math.cos(a) * w * sag]; // prettier-ignore
        };
        for (let i = 0; i < 6; i++)
          for (let j = 0; j < 6; j++) {
            const four: [V3, V3, V3, V3] = [back(i, j / 6), back(i + 1, j / 6), back(i + 1, (j + 1) / 6), back(i, (j + 1) / 6)]; // prettier-ignore
            const c = choose(["#8a5a44", "#7a4d3c", "#96664c"], i * 5 + j * 3);
            k.quad("plain", four, c);
            k.quad("plain", [...four].reverse() as typeof four, shade(c, 0.6));
          }
        for (const i of [0, 2, 4, 6])
          k.tube("plain", Array.from({ length: 9 }, (_, j) => back(i, j / 8).map((v, n) => v + (n === 1 ? 0.06 : 0)) as V3), [0.1, 0.24, 0.26, 0.27, 0.28, 0.27, 0.26, 0.24, 0.1], BONE, 6); // prettier-ignore
        for (const e of [-1, 1])
          k.tube("plain", [[e * 6, 0.2, -2], [e * 7, 3, -1.6], [e * 6.6, 6, -1.8], [e * 5.4, 7.6, -2.4]], [0.5, 0.42, 0.28, 0.03], BONE, 7); // prettier-ignore
        roots(k, 0, -4.2, 11.4, 4.2, 9, SLAG, 0.8, 5);
        gate(k, -3.6, -2.05, "orc", 0.3, 1.2, SLAG);
        stack(k, s, 3.6, -5, 7.4, 5.6, 0.9, "#5f4a52");
        hearth(k, s, -1);
        loft(
          k,
          "metal",
          plate(6.4, 3.2, 10, 0, 1.7),
          plate(2, 1.6, 12.6, 0, 0.9),
          "#454852",
        );
        for (const x of [-3.1, 3.1])
          k.beam("metal", [x, 0.3, 0.3], [x, 10.1, 0.4], 0.14, IRON, 5);
        for (const [x, z] of [
          [-4.6, 5],
          [4.6, 5.2],
          [2.6, 6],
        ]) {
          pot(k, x, 0.3, z, [[0.8, 0], [0.7, 0.4], [1.15, 0.6], [1.1, 0.75], [0, 0.75]], 8, "#6d6a70", 0, 0.12, x, "plain"); // prettier-ignore
          for (let i = 0; i < 4; i++)
            lump(k, x + Math.sin(i * 1.6) * 1.6, 0.3, z + Math.cos(i * 1.6) * 1.6, 0.4, "#5d5558", i + x); // prettier-ignore
        }
      },
    };
  },
  /** Cars on an endless chain. One steps in while they move. */
  lifts: (s) => {
    const d = drop(s);
    const axle = d.z + d.r;
    const [H, w, y0, Z] = [16.4, 1.35, 2, 1.5];
    const top = y0 + H;
    const [X, cone, spur] = [2.9, 0.6, 1.45];
    const post = (y: number): P3 => [2.6, y, 1.35];
    const inTower = (y: number) => ({ on: -0.45, to: [[0, y, 0.2]] as P3[], r: 0.3 }); // prettier-ignore
    const shafts = line(
      mill(s, "before", 1.07, [-1.6, X - cone + 0.1], [legs(-1.2, -1.2, axle, 0.8), legs(1.2, 1.2, axle, 0.8)], [{ kind: "bevel", on: X - cone, r: cone, teeth: 8 }]), // prettier-ignore
      {
        ...{ id: "up", at: [X, d.y + cone, axle], axis: [0, 1, 0] },
        span: [-0.2, top - d.y + 0.1],
        wheels: [
          { kind: "bevel", on: 0, r: cone, teeth: 8 },
          { kind: "bevel", on: top - d.y, r: cone, teeth: 8 },
        ],
        held: [1.4, 4.4, top - d.y - 1.6].map((on) => ({ on, to: [post(d.y + cone + on), post(d.y + cone + on - 1)] })), // prettier-ignore
        link: { how: "teeth", by: "mill", its: 1, mine: 0 },
      },
      {
        ...{ id: "across", at: [X, top, axle - cone], axis: [0, 0, 1] },
        span: [-1.35, 0.1],
        wheels: [
          { kind: "bevel", on: 0, r: cone, teeth: 8 },
          { kind: "gear", on: -1.1, r: spur, teeth: 11, thick: 0.14 },
        ],
        held: [{ on: -0.6, to: [post(top + 0.4), post(top - 0.8)] }],
        link: { how: "teeth", by: "up", its: 1, mine: 0 },
      },
      {
        ...{ id: "chain top", at: [0, top, Z], axis: [0, 0, 1] },
        span: [-0.7, axle - cone - 1.1 - Z + 0.2],
        wheels: [
          { kind: "gear", on: axle - cone - 1.1 - Z, r: spur, teeth: 11, thick: 0.14, col: COPPER }, // prettier-ignore
          { kind: "chain", on: 0, r: w, teeth: 14, thick: 0.08 },
        ],
        held: [inTower(top)],
        link: { how: "teeth", by: "across", its: 1, mine: 0 },
      },
      {
        ...{ id: "chain foot", at: [0, y0, Z], axis: [0, 0, 1] },
        span: [-0.7, 0.2],
        wheels: [{ kind: "chain", on: 0, r: w, teeth: 14, thick: 0.08 }],
        held: [inTower(y0)],
        link: { how: "chain", by: "chain top", its: 1, mine: 0 },
      },
    );
    const pace = rateOf(shafts, "chain top") * w;
    return {
      shafts,
      chains: [["chain top", 1, "chain foot", 0]],
      still(k) {
        base(k, s, "#5a5b60");
        // A bundle of basalt as thick as a house. It was hollow, or it is now.
        pot(k, 0, 0.3, -3, [[4.05, 0], [3.95, 7], [3.8, 14], [3.62, 21], [0, 21.1]], 12, "#6f6a78", TALL, 0.06, 8); // prettier-ignore
        columns(k, Array.from({ length: 11 }, (_, i): [number, number, number] => {
          const a = Math.PI + (i - 5) * 0.42;
          return [Math.sin(a) * 4.05, -3 + Math.cos(a) * 4.05, 9 + 11 * dice(i * 3.7) + (i % 3) * 2]; // prettier-ignore
        }), 0.82); // prettier-ignore
        cap(k, 0, 21.7, -3, 5.4, 3.4, "#5a6aa8", "#8fd0ff");
        for (const y of [5.4, 10.6, 15.8])
          k.hoop("gold", 0, y, -3, 4.02, 0.14, BRASS, false, 28);
        gate(k, 3.1, -0.15, "gnome", 0.3, 1.2);
        hearth(k, s, 1, 0.62);
        for (const x of [-2.6, 2.6]) {
          k.beam("metal", [x, 0.3, 1.35], [x, 20.2, 1.35], 0.17, IRON, 5);
          for (const y of [6, 13, 20])
            k.beam("metal", [x, y, 1.35], [x * 0.7, y, -0.4], 0.13, RUST, 5);
        }
      },
      parts: [
        ...Array.from(
          { length: 10 },
          (_, i): Part => ({
            at: [0, 0, Z],
            draw(k) {
              k.box("metal", 0, 0, 0, 1.3, 1.8, 0.95, i % 2 ? COPPER : "#5f8a92"); // prettier-ignore
              k.box("glow", 0, 0.7, 0.05, 1, 0.75, 0.95, "#ffd08a");
              k.box("gold", 0, 1.8, 0, 1.5, 0.18, 1.1, BRASS);
            },
            move(o, p) {
              const round = 2 * (H + Math.PI * w);
              const u = (((p * pace) / round + i / 10) % 1) * round;
              // Up on the right, over the top, down on the left, and round below. It hangs by its lid.
              const at = (x: number, y: number) =>
                o.position.set(x, y - 0.9, Z);
              if (u < H) at(w, y0 + u);
              else if (u < H + Math.PI * w) {
                const a = (u - H) / w;
                at(Math.cos(a) * w, top + Math.sin(a) * w);
              } else if (u < 2 * H + Math.PI * w)
                at(-w, top - (u - H - Math.PI * w));
              else {
                const a = Math.PI + (u - 2 * H - Math.PI * w) / w;
                at(Math.cos(a) * w, y0 + Math.sin(a) * w);
              }
            },
          }),
        ),
      ],
    };
  },
  /** Bells are cast here, and rung once before they are sold. */
  foundry: (s) => ({
    still(k) {
      base(k, s, "#4d4346");
      // Black slag, poured into the shape of an anvil's foot, under a lid of iron.
      hew(k, { z: -4.6, w: 11.6, d: 4.9, h: 7, col: "#5f484c", style: TALL, n: 12, sq: 5, top: 0.96, belly: -0.05, wild: 0.4, seed: 101 }); // prettier-ignore
      k.at(0, 0, -4.6, 0, () =>
        barrel(k, 7.3, 11.2, 3, 4.9, "#3c4650", false, RUST),
      );
      for (const e of [-1, 1]) {
        loft(k, "plain", plate(1.8, 2.6, 0.2, e * 6.2, -4.6), plate(0.5, 1.4, 9.4, e * 5.7, -4.6), SLAG); // prettier-ignore
        k.tube("plain", [[e * 5.6, 9.2, -4.6], [e * 6.8, 11, -4.6], [e * 6.2, 13, -4.6]], [0.42, 0.34, 0.03], TUSK, 7); // prettier-ignore
      }
      roots(k, 0, -4.6, 11.6, 4.8, 9, SLAG, 0.9);
      gate(k, 0, -2.1, "orc", 0.3, 1.3, SLAG);
      hearth(k, s, 0);
      for (const e of [-1, 1])
        for (const z of [-0.6, 1.9])
          k.beam(
            "metal",
            [e * 5.4, 0.3, z],
            [e * 4.4, 13.4, 0.6],
            0.28,
            RUST,
            6,
          );
      k.tube(
        "metal",
        [
          [-4.6, 13.2, 0.6],
          [4.6, 13.2, 0.6],
        ],
        0.3,
        IRON,
        8,
      );
      for (const [i, x] of [-5.2, -3.2, 3.2, 5.2].entries()) {
        k.lathe(
          "metal",
          x,
          0.3,
          5 - Math.abs(x) * 0.28,
          [
            [1, 0],
            [0.86, 0.3],
            [0.62, 1],
            [0.44, 1.5],
            [0, 1.7],
          ],
          12,
          i % 2 ? BRASS : "#8a7f86",
        );
      }
      stack(k, s, -4, -5.6, 9.6, 6.4, 0.8, "#5f4a52");
    },
    parts: [
      {
        at: [-2.9, 13, 0.6],
        draw: (k) => {
          k.lathe(
            "gold",
            0,
            -4.6,
            0,
            [
              [2, 0],
              [1.6, 0.6],
              [1.2, 2],
              [0.9, 3.2],
              [0.3, 3.8],
              [0, 4.4],
            ],
            18,
            BRASS,
          );
          k.ball("metal", 0, -4.8, 0, 0.42, IRON, 8);
        },
        move: (o, p) => void (o.rotation.x = 0.4 * Math.sin(p * 1.5)),
      },
      {
        at: [2.9, 13, 0.6],
        draw: (k) => {
          k.beam("metal", [0, 0, 0], [0, -4.6, 0], 0.1, "#c8b8a0", 4);
          k.lathe(
            "metal",
            0,
            -6.8,
            0,
            [
              [0.7, 0],
              [1.3, 0.6],
              [1.4, 2.2],
              [1.1, 2.2],
              [0, 1.9],
            ],
            12,
            "#6d5a55",
          );
          k.lathe(
            "glow",
            0,
            -4.86,
            0,
            [
              [1.1, 0],
              [0, 0.02],
            ],
            12,
            HOT,
          );
        },
        move: (o, p) => {
          o.rotation.z = 0.12 * Math.sin(p * 0.8);
        },
      },
    ],
  }),

  // ── those that hang on the shafts ──────────────────────────────────
  /** Where airships make fast: a mast with three arms, stairs round it, and a crane. */
  dock: (s) => ({
    still(k) {
      base(k, s, "#5a5b60");
      // A needle of the cavern that fell out of the roof, and was stood up again the other way round.
      pot(k, 0, 0.3, -1, [[4.3, 0], [3.75, 4.5], [3.4, 9], [3.05, 15], [2.9, 21], [2.65, 27], [0, 27.1]], 12, "#7b6a70", TALL, 0.08, 11); // prettier-ignore
      for (const y of [9, 18])
        k.hoop("gold", 0, y, -1, y < 10 ? 3.42 : 3.02, 0.16, BRASS, false, 26);
      columns(k, [[-3.6, 0.6, 5], [-3.9, -0.7, 7.5], [-3.6, -2.2, 10], [-2.7, -3.6, 8], [-1.2, -4.6, 11.5], [0.5, -4.8, 9], [2, -4.2, 12.5], [3.3, -3, 8.5], [3.9, -1.5, 6], [3.8, 0.2, 7.4]], 0.72, "#5f5866"); // prettier-ignore
      roots(k, 0, -1, 8.4, 8.4, 9, "#5f5866", 1, 1.6);
      for (const [i, y] of ARMS.map((q) => q.y).entries()) {
        const a = ARMS[i].turn;
        k.lathe(
          "metal",
          0,
          y,
          -1,
          [
            [2.4, -0.4],
            [5, 0],
            [5, 0.35],
            [0, 0.35],
          ],
          20,
          IRON,
        );
        k.hoop("gold", 0, y + 1.2, -1, 4.9, 0.07, BRASS, false, 26);
        k.at(0, y, -1, a, () => {
          truss(k, [0, 0.2, 4.6], [0, 0.6, 12.4], 1.8, 1.2, RUST, 2, 0.1);
          // It is out over nothing, so it leans on the mast from below and hangs on it from above.
          for (const x of [-0.8, 0.8]) {
            k.beam("metal", [x, -5.6, 2.6], [x, 0.3, 9.6], 0.2, IRON, 6);
            k.beam("metal", [x, 4.6, 2.2], [x, 1.7, 10.4], 0.08, "#c8b8a0", 4);
          }
          k.box("plain", 0, 0.2, 8.4, 1.7, 0.12, 7.8, "#77727c");
          k.ball("glow", 0, 2.4, 12.4, 0.34, i % 2 ? "#ff5a4a" : "#6affc0", 8);
          k.beam("metal", [0, 1.6, 12.4], [0, 2.2, 12.4], 0.07, IRON, 4);
        });
      }
      pot(k, 0, 27.75, -1, [[2.45, 0], [2.3, 3.4], [0, 3.42]], 11, "#7c6570", TALL, 0.06, 12); // prettier-ignore
      cap(k, 0, 31.6, -1, 3.5, 2.6, "#4a8a86", "#8fd0ff");
      k.beam("metal", [0, 33.6, -1], [0, 36.9, -1], 0.2, IRON, 7);
      k.ball("glow", 0, 37.3, -1, 0.5, "#ffe0a0", 8);
      gate(k, 0, 3.05, "gnome", 0.3, 1.2);
    },
    parts: [
      {
        at: [0, 34.9, -1],
        draw: (k) => {
          k.tube("metal", [[0, -0.4, 0], [0, 0.5, 0]], 0.42, RUST, 9); // prettier-ignore
          k.beam("metal", [-3.4, 0, 0], [6.4, 0.6, 0], 0.18, RUST, 5);
          k.beam("metal", [0, 1.6, 0], [6.4, 0.6, 0], 0.08, BRASS, 4);
          k.box("metal", -3.2, -0.7, 0, 1.2, 1.1, 1, IRON);
          k.beam("metal", [6.2, 0.5, 0], [6.2, -7, 0], 0.05, "#c8b8a0", 4);
          k.box("plain", 6.2, -8, 0, 1.4, 1, 1.4, "#6f7a72");
        },
        move: (o, p) => void (o.rotation.y = Math.sin(p * 0.13) * 1.7),
      },
    ],
  }),
  /** Everything is weighed twice: once for you, and once for them. */
  scales: (s) => ({
    still(k) {
      base(k, s, "#5f5850");
      // Lumps of ore that were too good to sell and too heavy to move: green copper below, red iron on it.
      hew(k, { z: -3.6, w: 10.3, d: 5.7, h: 7.6, col: "#6f8576", style: WINDOWS, n: 11, sq: 4.4, top: 0.94, wild: 0.45, seed: 111 }); // prettier-ignore
      hew(k, { x: 0.5, y: 7.9, z: -3.6, w: 7.2, d: 4.6, h: 4.4, col: "#96604c", style: WINDOWS, n: 9, sq: 3.6, top: 0.93, wild: 0.4, seed: 112 }); // prettier-ignore
      slab(k, { y: 7.65, z: -3.6, w: 11, d: 6.4, h: 0.4, col: "#4f6a62", wild: 0.5, seed: 113 }); // prettier-ignore
      slab(k, { x: 0.3, y: 12.3, z: -3.6, w: 8, d: 5.3, h: 0.7, col: SLAG, wild: 0.6, seed: 114 }); // prettier-ignore
      // On top a nugget, gilt. Everybody knows it is gilt.
      pot(k, -0.6, 12.9, -3.6, [[2.1, 0], [2.5, 1.2], [1.6, 2.6], [0, 3.2]], 7, "#d9a24a", 0, 0.4, 5, "gold"); // prettier-ignore
      bunch(k, 3, 12.8, -3.8, 0.6, "#ffd37a", 4);
      roots(k, 0, -3.6, 10.4, 5.6, 10, "#5f7568", 1);
      gate(k, 0, -0.7, "goblin", 0.3, 1.4, "#66705f");
      k.lathe(
        "metal",
        0,
        0.3,
        3,
        [
          [2, 0],
          [1, 0.9],
          [0.5, 2],
          [0.4, 14.2],
          [0.6, 14.4],
          [0, 14.6],
        ],
        12,
        RUST,
      );
    },
    parts: [
      {
        at: [0, 14.6, 3],
        draw: (k) => {
          k.tube(
            "gold",
            [
              [-6.4, -0.5, 0],
              [-3, 0.5, 0],
              [0, 0, 0],
              [3, 0.5, 0],
              [6.4, -0.5, 0],
            ],
            [0.14, 0.24, 0.36, 0.24, 0.14],
            BRASS,
            8,
          );
          k.ball("gold", 0, 0, 0.3, 0.7, BRASS, 10);
          k.beam("metal", [0, 0, 0.5], [0, 2.4, 0.5], 0.08, "#c8342e", 4);
        },
        move: (o, p) => void (o.rotation.z = 0.13 * Math.sin(p * 0.5)),
      },
      ...[-1, 1].map(
        (e): Part => ({
          at: [e * 6.3, 14, 3],
          draw(k) {
            for (let i = 0; i < 3; i++) {
              const a = (i / 3) * TAU;
              k.beam(
                "metal",
                [0, 0, 0],
                [Math.sin(a) * 2, -7, Math.cos(a) * 2],
                0.05,
                BRASS,
                4,
              );
            }
            k.lathe(
              "gold",
              0,
              -7.6,
              0,
              [
                [0, 0],
                [1.6, 0.2],
                [2.3, 0.8],
                [2.1, 0.8],
                [0, 0.45],
              ],
              18,
              BRASS,
            );
            for (let i = 0; i < 7; i++)
              k.ball(
                e > 0 ? "gold" : "plain",
                (dice(i * 3 + e) - 0.5) * 2.2,
                -6.9,
                (dice(i * 5) - 0.5) * 2.2,
                0.55,
                e > 0 ? BRASS : "#6a7088",
                6,
              );
          },
          move: (o, p) => {
            const a = 0.13 * Math.sin(p * 0.5);
            o.position.set(
              Math.cos(a) * 6.3 * e,
              14.1 + Math.sin(a) * 6.3 * e,
              3,
            );
          },
        }),
      ),
    ],
  }),
  /** Blades taller than the house, and a grindstone that is never cold. */
  edges: (s) => ({
    shafts: line({
      ...{ id: "grindstone", at: [0, 2.6, 4.6], axis: [1, 0, 0] },
      ...{ span: [-1, 1.3], thick: 0.2 },
      wheels: [{ kind: "chain", on: 1.15, r: 0.6, teeth: 9, thick: 0.07 }],
      held: [-0.8, 0.8].map((x) => ({ on: x, to: [[x, 0.25, 3.9], [x, 0.25, 5.3]] })), // prettier-ignore
      link: { how: "under", out: [1.15, 0.3, 4.6], pace: 3 },
      more(k) {
        k.tube("plain", [[0, 0, -0.4], [0, 0, 0.4]], 1.95, "#a59d90", 22); // prettier-ignore
        k.ball("glow", 1.5, 1.4, 0, 0.26, "#ffe2a0", 5);
      },
    }),
    still(k) {
      base(k, s, "#574a4a");
      // Black glass of the mountain, broken into the shape of what they sell.
      hew(k, { z: -3.4, w: 12.4, d: 6.3, h: 8, col: "#5a4650", style: WINDOWS, n: 12, sq: 5, top: 0.96, wild: 0.4, seed: 121 }); // prettier-ignore
      k.gable("metal", 0, 8.3, -3.4, 12, 5.2, 6, "#3c3a46", "#5a4650");
      for (const [i, [x, z, h]] of (
        [
          [-6.4, -5, 8.6],
          [-6.7, -3.4, 11],
          [-6.3, -1.8, 7],
          [6.4, -5.2, 10.4],
          [6.7, -3.6, 7.6],
          [6.3, -2, 11.8],
          [-3, -6.9, 9.4],
          [1.4, -7, 12],
          [4.2, -6.8, 8.2],
        ] as const
      ).entries())
        k.tube("plain", [[x, -0.3, z], [x * 1.04, h * 0.6, z], [x * 0.97, h, z]], [0.85, 0.6, 0.02], choose(["#2f2c3a", "#3d3548", "#282a38"], i), 4); // prettier-ignore
      roots(k, 0, -3.4, 12.4, 6.2, 9, SLAG, 0.8, 2);
      gate(k, 0, -0.2, "orc", 0.3, 1.6, "#3a3542");
      // Four swords stand before it with their points in the ground.
      for (const x of [-5.6, -2.6, 2.6, 5.6]) {
        const h = Math.abs(x) > 4 ? 9 : 11.6;
        k.at(x, 0.3, 0.6, 0, () => {
          loft(
            k,
            "metal",
            plate(0.5, 0.12, -0.2),
            plate(1.15, 0.34, h * 0.72),
            "#c8d2e6",
          );
          k.box("gold", 0, h * 0.72, 0, 2.7, 0.42, 0.6, BRASS);
          k.beam(
            "plain",
            [0, h * 0.74, 0],
            [0, h * 0.94, 0],
            0.22,
            "#6a2a2a",
            7,
          );
          k.ball("gold", 0, h, 0, 0.4, BRASS, 8);
        });
      }
      for (const e of [-1, 1])
        k.tube(
          "plain",
          [
            [e * 5, 10.4, -2.4],
            [e * 6.8, 13.6, -1.4],
            [e * 5.9, 16.6, -1.2],
          ],
          [0.5, 0.36, 0.02],
          TUSK,
          7,
        );
      k.at(0, 11, -1.62, 0, () => {
        k.tube("metal", [[0, 0, -0.9], [0, 0, 0]], 1.5, RUST, 6); // prettier-ignore
        for (const a of [0.7, -0.7])
          k.beam(
            "metal",
            [Math.sin(a) * -1.9, Math.cos(a) * -1.9, 0.1],
            [Math.sin(a) * 2.1, Math.cos(a) * 2.1, 0.1],
            0.13,
            "#d8e0f0",
            4,
          );
      });
      chainAt(k, [1.15, 2.6, 4.6], 0.6, [1.15, 0.1, 4.6], 0.6, [1, 0, 0]);
      k.box("metal", 1.15, 0.3, 4.6, 0.6, 0.3, 1.7, IRON);
    },
  }),
  /** A helmet somebody big lost. One goes in under the dent; now and then the visor lifts. */
  helm: (s) => ({
    still(k) {
      base(k, s, "#574a4a");
      k.lathe(
        "stone",
        0,
        0.3,
        -0.6,
        [
          [4.9, 0],
          [5.1, 3],
          [4.6, 5.6],
          [3.2, 8],
          [1.4, 9.2],
          [0, 9.5],
        ],
        18,
        "#7d7a86",
        WINDOWS,
      );
      // It sank in where it fell, and the ground closed round it.
      roots(k, 0, -0.6, 10.2, 10.2, 17, "#5d5254", 1.2, 1.4);
      k.lathe(
        "metal",
        0,
        0.3,
        -0.6,
        [
          [5.4, 0],
          [5.4, 0.9],
          [5, 1],
        ],
        18,
        "#5a5662",
      );
      k.hoop("gold", 0, 3.4, -0.6, 5.12, 0.18, BRASS, false, 30);
      // The dent, and a plate somebody riveted over it.
      k.at(3.4, 6.2, 0.9, 1.1, () => {
        k.box("metal", 0, 0, 0.35, 1.9, 1.7, 0.2, "#6d5a55", 0, 0.8);
        for (const [
          x,
          y,
        ] of [[-0.7, 0.2], [0.7, 0.2], [-0.5, 1.45], [0.5, 1.45]]) // prettier-ignore
          k.ball("gold", x, y, 0.5, 0.1, BRASS, 5);
      });
      k.tube(
        "gold",
        Array.from({ length: 12 }, (_, i): V3 => {
          const a = (i / 11) * Math.PI;
          return [0, 0.6 + Math.sin(a) * 9.4, -0.6 - Math.cos(a) * 5];
        }),
        0.24,
        BRASS,
        7,
      );
      for (const e of [-1, 1])
        k.tube(
          "plain",
          [
            [e * 4.6, 5, -0.6],
            [e * 7, 6.4, -0.8],
            [e * 7.8, 9.6, -0.8],
            [e * 6.8, 12, -0.8],
          ],
          [0.95, 0.8, 0.5, 0.03],
          TUSK,
          9,
        );
      k.tube(
        "plain",
        [
          [0, 9.7, -0.6],
          [0, 12.4, -1.6],
          [0, 12, -4.6],
          [0, 8.6, -6.4],
        ],
        [0.3, 0.9, 1, 0.1],
        "#c8342e",
        9,
      );
      gate(k, 0, 4.42, "orc", 0.3, 1.3, SLAG);
    },
    parts: [
      {
        at: [0, 4.6, -0.6],
        draw: (k) => {
          for (let i = -3; i <= 3; i++)
            k.tube(
              "metal",
              Array.from({ length: 9 }, (_, j): V3 => {
                const a = (j / 8 - 0.5) * 2.2;
                return [Math.sin(a) * 5.2, i * 0.34 + 1, Math.cos(a) * 5.2];
              }),
              0.17,
              i % 2 ? "#a8a4b0" : "#8a8694",
              5,
            );
          // The two plates it is hung by.
          for (const e of [-1, 1])
            k.box("metal", e * 4.7, -0.4, 2.2, 0.3, 2.6, 1.3, "#8a8694");
        },
        move: (o, _p, t) =>
          void (o.rotation.x =
            -0.32 * smooth(0.6, 0.9, Math.sin(t * 0.35)) - 0.1),
      },
    ],
  }),
  /** Every idea has a drawer, and little cars that run between them. */
  patent: (s) => ({
    shafts: line({
      ...{ id: "ideas", at: [0.2, 17.6, -1.6], axis: [0, 1, 0] },
      ...{ span: [0, 2.6], thick: 0.12 },
      wheels: [],
      held: [{ on: 0.2, to: [[0.2, 17, -1.6]], r: 0.26 }],
      link: { how: "under", out: [0.2, 17.4, -1.6], pace: 0.5 },
      more(k) {
        k.ball("glow", 0, 0, 2.8, 0.55, "#ffd58a", 9);
        for (const [a, r, c] of [
          [0, 1.6, "#7fd8ff"],
          [2.2, 2.4, "#ff8a5a"],
          [4, 3.1, "#a8f0a0"],
        ] as const) {
          const [x, y] = [Math.sin(a) * r, Math.cos(a) * r];
          k.beam("metal", [0, 0, 2.4], [x, y, 2.7], 0.05, BRASS, 4);
          k.ball("plain", x, y, 2.8, 0.34, c, 8);
        }
      },
    }),
    still(k) {
      base(k, s, "#5a5b60");
      // Three crystals the size of houses, each put on the last a little askew, and hollowed for paper.
      hew(k, { z: -1.6, w: 8.8, d: 7, h: 5.6, col: "#77687f", style: WINDOWS, n: 8, sq: 4.2, top: 0.96, wild: 0.25, seed: 131 }); // prettier-ignore
      k.at(
        0,
        5.9,
        -1.6,
        0.16,
        () =>
        hew(k, { y: 0, w: 7.3, d: 6.1, h: 5, col: "#8f6a72", style: WINDOWS, n: 8, sq: 4, top: 0.96, wild: 0.22, seed: 132 }), // prettier-ignore
      );
      k.at(
        0.2,
        10.9,
        -1.6,
        -0.14,
        () =>
        hew(k, { y: 0, w: 5.7, d: 5.1, h: 4.4, col: "#6a7288", style: TALL, n: 8, sq: 4, top: 0.94, wild: 0.2, seed: 133 }), // prettier-ignore
      );
      for (const [y, w, d] of [
        [5.8, 8.9, 7.1],
        [10.8, 7.5, 6.3],
        [15.2, 6, 5.4],
      ])
        slab(k, { y: y - 0.14, z: -1.6, w, d, h: 0.34, col: "#a8864a", stuff: "metal", n: 8, wild: 0.2, seed: y }); // prettier-ignore
      cap(k, 0.2, 15.9, -1.6, 3.3, 1.8, "#7a5aa0", "#d8a8ff");
      for (const [x, y] of [
        [-3, 1],
        [3, 1],
        [-2.5, 6.6],
        [2.5, 6.6],
      ])
        for (let i = 0; i < 3; i++) {
          k.box("metal", x, y + i * 1.4, 1.62, 1.3, 1.1, 0.5, choose(["#8a7f6a", "#6f8a86", "#96785a"], i + x + 3)); // prettier-ignore
          k.ball("gold", x, y + 0.5 + i * 1.4, 1.95, 0.12, BRASS, 5);
        }
      for (const [
        x,
        z,
        r,
      ] of [[-4.6, -4.6, 0.7], [4.7, -4.4, 0.8], [0.4, -5.6, 0.7]]) // prettier-ignore
        bunch(k, x, 0.4, z, r, "#b48aff", 5);
      roots(k, 0, -1.6, 9, 7, 8, "#5f5668", 0.8, 1.6);
      gate(k, 0, 1.9, "gnome", 0.3, 1.5);
      for (const e of [-1, 1])
        k.tube(
          "gold",
          [
            [e * 4, 2, -1.4],
            [e * 5.6, 3, -1],
            [e * 5.6, 12, -1.2],
            [e * 2.6, 14, -1.5],
          ],
          0.32,
          BRASS,
          8,
        );
    },
  }),
  /** Forty stalls under one roof that goes round. */
  bazaar: (s) => ({
    shafts: line({
      // It hangs from the top of the post: a room more in the house lifts it with it.
      ...{ id: "roof", at: [0, 10, 0], axis: [0, 1, 0], thick: 0.2 },
      ...{ span: [-0.4, 2.1], wheels: [] },
      held: [{ on: -0.15, to: [[0, 9.6, 0]], r: 0.4 }],
      link: { how: "under", out: [0, 9.8, 0], pace: 0.24 },
      more(k) {
        const [foot, top] = [-2.2, 2];
        const n = 12;
        // Hides, sewn together and dyed, each over a rib.
        const at = (r: number, a: number, h: number): V3 => [Math.cos(a) * r, Math.sin(a) * r, h]; // prettier-ignore
        for (let i = 0; i < n; i++) {
          const [a, b] = [(i / n) * TAU, ((i + 1) / n) * TAU];
          const c = choose(["#c85a86", "#d8c8a4", "#3f9a8c", "#d0964a"], i);
          const deep = 6 + (i % 3) * 0.35;
          k.tri("plain", [at(deep, a, foot), at(deep, b, foot), [0, 0, top]], c); // prettier-ignore
          k.tri("plain", [at(deep, b, foot), at(deep, a, foot), [0, 0, top]], shade(c, 0.6)); // prettier-ignore
          k.beam("plain", at(6.3, a, foot - 0.05), at(0.3, a, top - 0.1), 0.09, BONE, 4); // prettier-ignore
          k.beam("metal", at(5.9, a, foot - 0.1), at(5.9, a, foot - 1.6), 0.04, BRASS, 4); // prettier-ignore
          k.ball("glow", ...at(5.9, a, foot - 1.8), 0.28, choose(["#ff9fd0", "#ffd37a", "#7ff0d8"], i), 7); // prettier-ignore
        }
        k.ball("metal", 0, 0, top + 0.2, 0.5, BRASS, 8);
      },
    }),
    still(k) {
      base(k, s, "#5f5850");
      // The stump of a dripstone as wide as a market, with a thinner one on it.
      pot(k, 0, 0.3, 0, [[4.5, 0], [4.45, 2.6], [4.25, 5], [0, 5.02]], 12, "#7f8069", SHOP, 0.06, 13); // prettier-ignore
      pot(k, 0, 5.3, 0, [[2.45, 0], [2.25, 4.6], [0, 4.62]], 10, "#9a6a55", TALL, 0.06, 14); // prettier-ignore
      // The stores under the tent have a roof of their own. Goblins don't trust tents.
      k.lathe(
        "metal",
        0,
        5.25,
        0,
        [
          [4.35, 0],
          [4.35, 0.14],
          [2.42, 0.48],
        ],
        12,
        VERDIGRIS,
      );
      roots(k, 0, 0, 9.2, 9.2, 12, "#6a6a58", 0.8, 1.6);
      gate(k, 0, 4.3, "goblin", 0.3, 1.3, "#6a6a58");
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + 0.35;
        if (Math.cos(a) > 0.9) continue;
        k.at(Math.sin(a) * 6.1, 0.3, Math.cos(a) * 6.1, a, () => {
          // A flat stone to sell from, two bones, and a hide for the drips.
          slab(k, { y: 0, w: 2.1, d: 0.9, h: 0.9, col: choose(["#77706a", "#6a7568", "#7a625a"], i), n: 7, wild: 0.2, seed: i }); // prettier-ignore
          for (let j = 0; j < 5; j++)
            k.ball(
              j % 2 ? "gold" : "plain",
              -0.8 + j * 0.4,
              1,
              0,
              0.2,
              choose(["#d9508c", BRASS, "#39b8a8", "#f0a93a"], i + j),
              5,
            );
          for (const x of [-1, 1])
            k.tube("plain", [[x, 0, 0.6], [x * 1.06, 1.3, 0.66], [x, 2.35, 0.55]], [0.09, 0.06, 0.08], BONE, 5); // prettier-ignore
          for (const x of [-1, 1])
            k.beam("plain", [x, 0, -0.6], [x, 2.8, -0.6], 0.06, BONE, 4);
          loft(
            k,
            "plain",
            [
              [-1.2, 2.1, 0.8],
              [1.2, 2.1, 0.8],
              [1.2, 2.7, -0.7],
              [-1.2, 2.7, -0.7],
            ],
            [
              [-1.2, 2.2, 0.8],
              [1.2, 2.2, 0.8],
              [1.2, 2.8, -0.7],
              [-1.2, 2.8, -0.7],
            ],
            choose(["#d9508c", "#7ac943", "#f0a93a", "#39b8a8", "#c84a3a"], i),
          );
        });
      }
    },
  }),
  /** Supper grows here, by its own light. */
  mushrooms: (s) => {
    const [X, Y, Z, yaw] = [6.4, 4.4, 3.2, 0.6];
    const axis: P3 = [Math.sin(yaw), 0, Math.cos(yaw)];
    const on = (along: number, over: number, out = 0): P3 => [X + axis[0] * along + axis[2] * out, over, Z + axis[2] * along - axis[0] * out]; // prettier-ignore
    return {
      shafts: line({
        // Water for the beds: it is lifted out of a trough by what hangs on the wheel.
        ...{ id: "dipper", at: [X, Y, Z], axis, span: [-0.9, 1], thick: 0.16 },
        wheels: [
          { kind: "rim", on: 0, r: 2.7, col: "#7d7a72", thick: 0.16, spokes: 6 }, // prettier-ignore
          { kind: "chain", on: 0.85, r: 0.7, teeth: 10, thick: 0.07 },
        ],
        held: [-0.6, 0.55].map((e) => ({ on: e, to: [on(e, 0.25, -1.3), on(e, 0.25, 1.3)], r: 0.14 })), // prettier-ignore
        link: { how: "under", out: on(0.85, 0.3), pace: -0.5 },
        more(k) {
          for (let i = 0; i < 9; i++) {
            const a = (i / 9) * TAU;
            pot(k, Math.cos(a) * 2.75, Math.sin(a) * 2.75 - 0.2, 0.32, [[0.2, 0], [0.34, 0.4]], 6, "#4f6a72", 0, 0, 1, "metal"); // prettier-ignore
            k.ball("plain", Math.cos(a) * 2.75, Math.sin(a) * 2.75, 0.32, 0.27, "#5f8a9a", 5); // prettier-ignore
          }
        },
      }),
      still(k) {
        base(k, s, "#4f4a42");
        // Each step is open to the one over it: under the second one is the room where they grow in the dark.
        for (const [r, y, hole] of [
          [8.4, 0.3, 6.2],
          [6.4, 1.8, 4.3],
          [4.6, 3.3, 0],
        ] as const) {
          k.lathe(
            "stone",
            0,
            y,
            -1.4,
            [
              [r, 0],
              [r, -0.01], // so that it has no bottom
              [r * 0.97, 1.5],
              [hole, 1.5],
            ],
            18,
            "#5f5a52",
          );
          k.lathe(
            "plain",
            0,
            y + 1.5,
            -1.4,
            [
              [r * 0.94, 0],
              [r * 0.94, -0.01],
              [hole, 0.05],
            ],
            18,
            "#3a4a34",
          );
          // The steps are rough at their edge: rocks laid where one gave way.
          for (let i = 0; i < 11; i++) {
            const a = (i / 11) * TAU + r;
            if (Math.cos(a) > 0.86) continue;
            lump(k, Math.sin(a) * r * 0.99, y, -1.4 + Math.cos(a) * r * 0.99, 0.55 + dice(i + r) * 0.4, "#6a645a", i + r, 1.4); // prettier-ignore
          }
        }
        // The house is the oldest one of them. It doesn't mind.
        pot(k, 0, 0.3, -2.2, [[2.75, 0], [2.6, 4.4], [2.3, 5.4], [2.25, 8], [0, 8.02]], 12, "#cfc3a8", WINDOWS, 0.08, 17); // prettier-ignore
        k.lathe(
          "plain",
          0,
          8.3,
          -2.2,
          [
            [1.8, -0.3],
            [4.4, 0],
            [4, 1.5],
            [2.4, 2.9],
            [0, 3.6],
          ],
          18,
          "#d9508c",
        );
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * TAU;
          k.beam("glow", [Math.sin(a) * 2.3, 8.06, -2.2 + Math.cos(a) * 2.3], [Math.sin(a) * 3.9, 8.16, -2.2 + Math.cos(a) * 3.9], 0.05, "#a84a7a", 3); // prettier-ignore
        }
        for (let i = 0; i < 9; i++) {
          const r = 1.5 + (i % 3) * 0.75;
          k.ball(
            "plain",
            Math.sin(i * 2.4) * r,
            11.45 - r * r * 0.145 - r * 0.05,
            -2.2 + Math.cos(i * 2.4) * r,
            0.5,
            "#ffe9d8",
            7,
            0.7,
          );
        }
        gate(k, 0, 0.12, "goblin", 4.75, 1.1, "#a89c84");
        for (let i = 0; i < 46; i++) {
          const a = dice(i * 3.3) * TAU;
          const [r, y] = choose(
            [
              [7.4, 1.8],
              [5.5, 3.3],
              [3.9, 4.8],
            ] as [number, number][],
            i,
          );
          const h = 0.8 + dice(i * 7) * 1.5;
          const c = choose(["#5af0c0", "#7ad8ff", "#c8f05a", "#ff9fd0"], i * 3);
          const [x, z] = [Math.sin(a) * r, -1.4 + Math.cos(a) * r];
          k.beam("plain", [x, y, z], [x, y + h, z], 0.12, "#e8dcc4", 5);
          k.lathe(
            "glow",
            x,
            y + h,
            z,
            [
              [0.2, -0.05],
              [0.62, 0],
              [0.45, 0.32],
              [0, 0.46],
            ],
            8,
            shade(c, 0.62),
          );
        }
        chainAt(k, on(0.85, Y), 0.7, on(0.85, 0.1), 0.7, axis);
        k.at(X, 0.3, Z, yaw, () => {
          k.box("metal", 0, 0, 0.85, 1.8, 0.25, 0.5, IRON);
          slab(k, { y: 0, z: 0.15, w: 5.4, d: 1, h: 0.9, col: "#6a6a66", n: 8, wild: 0.2, seed: 3 }); // prettier-ignore
        });
      },
    };
  },
  /** Somebody climbs it every evening to polish the crystal at the top. */
  ladder: (s) => ({
    shafts: line({
      ...{ id: "gimbal", at: [0, 43.2, 0], axis: [0, 1, 0] },
      ...{ span: [0, 0], thick: 0.45, wheels: [] },
      held: [{ on: 0.2, to: [[0, 42.6, 0]], r: 0.5 }],
      link: { how: "under", out: [0, 43, 0], pace: 0.9 },
      more(k) {
        // Two hoops round the crystal, on arms that go round its foot.
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * TAU;
          k.tube("metal", [[Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.2], [Math.cos(a) * 1.7, Math.sin(a) * 1.7, 0.5], [Math.cos(a) * 2.2, Math.sin(a) * 2.2, 1.9]], 0.08, BRASS, 5); // prettier-ignore
        }
        k.hoop("metal", 0, 0, 0.2, 0.6, 0.14, RUST, true, 12);
        k.hoop("metal", 0, 0, 1.9, 2.2, 0.1, BRASS, true, 26);
        k.tube("metal", Array.from({ length: 27 }, (_, i): V3 => { const a = (i / 26) * TAU; return [Math.cos(a) * 2.35, 0, 1.9 + Math.sin(a) * 2.35]; }), 0.08, COPPER, 6); // prettier-ignore
      },
    }),
    still(k) {
      base(k, s, "#5a5b60", 16);
      // The foot is a tooth of the mountain; over it there is only iron and the wish to see far.
      pot(k, 0, 0.3, 0, [[3.95, 0], [3.7, 3], [3.4, 6], [0, 6.02]], 11, "#7d6a72", TALL, 0.1, 19); // prettier-ignore
      columns(k, [[-3.2, 1.8, 3.6], [-3.7, 0.5, 5.6], [-3.6, -0.9, 7.4], [-2.8, -2.4, 6], [-1.5, -3.5, 8.2], [0, -3.8, 6.4], [1.6, -3.4, 9], [2.9, -2.4, 6.8], [3.7, -0.8, 5], [3.5, 0.9, 6.4], [2.8, 2.3, 3.4]], 0.7); // prettier-ignore
      slab(k, { y: 6.2, w: 8, d: 8, h: 1.1, col: "#5a5662", sq: 2, n: 11, wild: 0.6, seed: 20 }); // prettier-ignore
      gate(k, 0, 3.62, "gnome");
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + 0.785;
        k.beam(
          "metal",
          [Math.sin(a) * 2.2, 7, Math.cos(a) * 2.2],
          [Math.sin(a) * 0.9, 40, Math.cos(a) * 0.9],
          0.2,
          RUST,
          5,
        );
        for (let j = 0; j < 8; j++) {
          const [f, g] = [j / 8, (j + 1) / 8];
          const b = a + TAU / 4;
          const P = (t: number, u: number): V3 => {
            const r = mix(2.2, 0.9, t);
            return [Math.sin(u) * r, mix(7, 40, t), Math.cos(u) * r];
          };
          k.beam("metal", P(f, a), P(g, b), 0.09, IRON, 4);
          k.beam("metal", P(g, a), P(g, b), 0.1, IRON, 4);
        }
      }
      for (let y = 8; y < 40; y += 0.9)
        k.beam(
          "gold",
          [-0.5, y, mix(1.7, 0.75, (y - 7) / 33)],
          [0.5, y, mix(1.7, 0.75, (y - 7) / 33)],
          0.05,
          BRASS,
          4,
        );
      for (const x of [-0.5, 0.5])
        k.beam("gold", [x, 7, 1.7], [x, 40, 0.75], 0.06, BRASS, 4);
      pot(k, 0, 40, 0, [[2.05, 0], [2.05, 2.6], [0, 2.62]], 9, "#6a7288", SHOP, 0.05, 21); // prettier-ignore
      k.lathe(
        "metal",
        0,
        39.4,
        0,
        [
          [0.8, 0],
          [2.3, 0.6],
          [0, 0.6],
        ],
        9,
        IRON,
      );
      slab(k, { y: 42.6, w: 5, d: 5, h: 0.6, col: "#5a5662", sq: 2, n: 9, top: 0.5, wild: 0.3, seed: 22 }); // prettier-ignore
      k.lathe(
        "glow",
        0,
        43.2,
        0,
        [
          [0.2, 0],
          [0.95, 1.4],
          [0.6, 3.2],
          [0, 4.4],
        ],
        6,
        "#5fc8f0",
      );
    },
    parts: [
      {
        at: [0, 9, 1.7],
        draw: (k) => {
          k.box("plain", 0, 0, 0.25, 0.5, 0.8, 0.4, "#4fa8c9");
          k.ball("plain", 0, 1.05, 0.25, 0.28, "#c89a7a", 7);
          k.lathe(
            "plain",
            0,
            1.2,
            0.25,
            [
              [0.32, 0],
              [0, 0.7],
            ],
            7,
            "#c84a3a",
          );
          k.ball("glow", 0.5, 0.6, 0.3, 0.17, "#7fd8ff", 5);
        },
        move: (o, _p, t) => {
          const f = 0.5 - 0.5 * Math.cos(t * 0.05);
          o.position.set(0, mix(8, 38.6, f), mix(1.7, 0.8, f));
        },
      },
    ],
  }),
  /** An inn on chains, under the edge. The view is free, the rail is extra. */
  dangle: () => ({
    still(k) {
      k.box("metal", 0, 0, -1, 7, 0.5, 4, RUST);
      for (const x of [-2.6, 2.6]) {
        k.beam("metal", [x, 0.3, 0], [x, 0.3, 5], 0.24, IRON, 6);
        // What it all hangs on: two struts, let into the rim far below, and a rock at each foot.
        k.beam("metal", [x, 0.2, 4.7], [x, -5.2, -1.6], 0.26, IRON, 6);
        k.beam("metal", [x, 0.2, 2.4], [x, -3.4, -1.4], 0.18, RUST, 5);
      }
      k.beam("metal", [-2.6, 0.25, 4.7], [2.6, 0.25, 4.7], 0.16, IRON, 5);
      // The frame its chains are made fast to. Whoever adds a room puts it on top.
      for (const x of [-2.3, 2.3]) {
        for (const z of [-2.7, 0.7])
          k.beam("metal", [x, 0.5, z], [x * 0.86, 2.9, z], 0.13, IRON, 5);
        k.beam("metal", [x * 0.86, 2.8, -3], [x * 0.86, 2.8, 1], 0.15, RUST, 5);
        k.beam("metal", [x * 0.86, 2.8, 0.8], [x, 0.3, 4.9], 0.08, IRON, 4);
      }
    },
    parts: [
      {
        at: [0, 0.2, 3.4],
        draw(k) {
          for (const x of [-2.4, 2.4])
            for (const z of [-1.6, 1.4])
              for (let i = 0; i < 9; i++)
                k.beam(
                  "metal",
                  [x, -i * 0.8, z],
                  [x, -(i + 1) * 0.8, z],
                  i % 2 ? 0.13 : 0.08,
                  "#8a7a78",
                  4,
                );
          // A dripstone, cut off and hung up again on chains: wide on top, thin below, and lived in.
          hew(k, { y: -13, w: 6.3, d: 4.7, h: 5.4, col: "#77705f", style: WINDOWS, n: 10, sq: 4, top: 1, wild: 0.3, seed: 141 }); // prettier-ignore
          hew(k, { x: 0.3, y: -17.4, w: 4.2, d: 3.2, h: 4.4, col: "#8a6a58", style: TALL, n: 9, sq: 3.6, top: 1.14, wild: 0.25, seed: 142 }); // prettier-ignore
          for (const [x, z, h] of [[0.3, 0, 3.4], [-0.9, 0.6, 1.8], [1.4, -0.6, 2.2]]) // prettier-ignore
            pot(k, x, -17.3 - h, z, [[0.03, 0], [0.34, h * 0.6], [0.8, h]], 7, "#6d6254", 0, 0.2, x, "plain"); // prettier-ignore
          k.box("metal", 0, -13.2, 0.4, 7, 0.3, 5.8, "#66605a");
          slab(k, { y: -7.7, w: 6.8, d: 5.2, h: 0.5, col: RUST, stuff: "metal", wild: 0.3, seed: 143 }); // prettier-ignore
          slab(k, { y: -7.3, x: 0.3, w: 4.4, d: 3, h: 1.2, col: "#6a7060", wild: 0.6, seed: 144 }); // prettier-ignore
          k.at(0, 0, 0, 0, () => gate(k, -1.4, 2.28, "goblin", -12.9, 1.2, "#6a6455")); // prettier-ignore
          for (const x of [-3.3, 0, 3.3])
            k.beam("plain", [x, -12.9, 3.2], [x, -11.9, 3.2], 0.08, BONE, 4);
          k.beam("plain", [-3.4, -11.9, 3.2], [3.4, -11.9, 3.2], 0.07, BONE, 4);
          k.ball("glow", 2, -17.9, 1.2, 0.4, "#ffc36a", 8);
          k.beam("metal", [2, -17.6, 1.2], [1.8, -16.9, 1], 0.06, IRON, 4);
        },
        move: (o, _p, t) => {
          o.rotation.z = 0.035 * Math.sin(t * 0.6);
          o.rotation.x = 0.02 * Math.sin(t * 0.43 + 1);
        },
      },
    ],
  }),
};
/**
 * What walls show close up. Most were never built: they are one rock, and show nothing.
 * The rest is bricks of pressed ash, blocks of slag, or plates.
 */
const SKIN: Readonly<Record<string, number>> = {
  ...{ highpot: SKINS.orc, cutter: SKINS.goblin, lungs: SKINS.guest },
  ...{ engine: SKINS.goblin, crusher: SKINS.troll, spit: SKINS.troll },
  ...{ clock: SKINS.troll, boiler: SKINS.troll, dippers: SKINS.troll },
  ...{ hammers: SKINS.orc, foundry: SKINS.orc, helm: SKINS.orc },
  ...{ smelter: SKINS.orc, edges: SKINS.orc, sluice: SKINS.troll },
  ...{ hoist: SKINS.troll, glass: SKINS.goblin, scales: SKINS.goblin },
  ...{ patent: SKINS.goblin, bazaar: SKINS.gnome, mushrooms: SKINS.gnome },
  ...{ ladder: SKINS.guest, dock: SKINS.guest, lifts: SKINS.guest },
  dangle: SKINS.goblin,
};
export const MACHINES: Readonly<
  Record<string, { spot: Spot; machine: Machine }>
> = Object.fromEntries(
  Object.entries(make).map(([id, f]) => {
    const { still, parts = [], shafts = [], chains = [] } = f(SPOT[id]);
    const by = (id: string) => shafts.find((x) => x.id === id)!;
    const machine: Machine = {
      shafts,
      parts: [...parts, ...partsOf(shafts)],
      still(k) {
        const was = k.folk;
        k.folk = SKIN[id] ?? 0;
        still(k);
        k.folk = was;
        for (const x of shafts) drawHolds(k, x);
        for (const [a, i, b, j] of chains) drawChain(k, by(a), i, by(b), j);
      },
    };
    return [id, { spot: SPOT[id], machine }];
  }),
);
/** Everything about the places that stands still, and the channels that lead lava through them. */
export function places(k: Kit) {
  for (const { spot: s, machine } of Object.values(MACHINES)) {
    k.seed = s.x * 3 + s.z;
    k.folk = NTH[s.folk];
    k.own(s.id, [s.x, s.y, s.z], () =>
      k.at(s.x, s.y, s.z, s.face, () => machine.still(k)),
    );
  }
  for (const r of RUNS) {
    if (r.kind !== "through" || r.of === "dippers") continue;
    // Its flat pieces, before the drop and after it.
    let piece = [r.pts[0]];
    for (let i = 1; i < r.pts.length; i++) {
      const [p, q] = [r.pts[i - 1], r.pts[i]];
      if (Math.hypot(q[0] - p[0], q[2] - p[2]) > 0.05) piece.push(q);
      else {
        if (piece.length > 1) channel(k, piece, r.wide, IRON, BRASS);
        piece = [q];
      }
    }
    if (piece.length > 1) channel(k, piece, r.wide, IRON, BRASS);
  }
}
