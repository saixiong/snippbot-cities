/**
 * How the hills between the streets rise: worked out from the lots alone, for those who draw them (`hills.ts`) and for
 * whoever has to go round them or can't see through them (`camera.ts`, the names in the streets).
 */
import { choose, clamp, dice, mix, RAD, reach, type P3 } from "./base";
import { isDug, MOSS, ROCK, type Manner } from "./homes";
import { troughNear } from "./lava";
import {
  AVENUE,
  BLOCKS,
  houseOn,
  LANDMARKS,
  LOTS,
  PILLARS,
  STREET,
  type Block,
  type Lot,
} from "./plan";
import { BUILDINGS } from "./register";
import { at, depth, GANTRY, ground, SPOTS } from "./stone";

const GUESTS = new Set(
  BUILDINGS.filter((b) => b.role === "bed").map((b) => `${b.x},${b.z}`),
);
export const mannerOf = (
  l: Pick<Lot, "x" | "z" | "folk" | "seed" | "out">,
): Manner =>
  // prettier-ignore
  GUESTS.has(`${l.x},${l.z}`) || (l.out > 0.85 && dice(l.seed * 5.9) < 0.2)
    ? "guest"
    : l.folk;

/** How far a hill stands back from the fronts of its houses, and from a lane. */
const BACK = 1.05;
const SIDE = 0.55;
/** Half of the lane or the avenue at a side of a block. */
const halfOf = (turn: number) => (turn % 45 ? 1.8 : AVENUE) / 2;
/** Where there is no rock its corners are so far under the ground: the face next to them comes up steeply. */
const UNDER = 3;
/** From one corner of its rock to the next. */
const GRAIN = 1.05;
/** How much of a house the hill hides behind it: of a rock all but its top, of a mushroom only its foot. */
const HIDES: Record<Manner, number> = {
  ...{ troll: 1.04, orc: 0.86, goblin: 0.7, gnome: 0.42, guest: 0.6 },
};

/**
 * The great hills, wherever nothing of the machine stands: they go on over several blocks, and the streets between are
 * cuts through them. Each has its middle, how far it reaches, and how much higher than the roofs it is there.
 */
export const MOUNDS: readonly {
  x: number;
  z: number;
  r: number;
  high: number;
}[] = (() => {
  const out: { x: number; z: number; r: number; high: number }[] = [];
  // Three low broad ones in front, where one first looks: never so high that they hide the fall behind them.
  for (const [x, z] of [[-20, 58], [16, 62], [40, 50]]) out.push({ x, z, r: 19, high: 1.5 }); // prettier-ignore
  const all: { x: number; z: number; free: number; good: number }[] = [];
  for (let t = 0; t < 360; t += 6)
    for (let u = 0.12; u < 0.95; u += 0.09) {
      const [x, z] = at(t, u);
      const free = Math.min(
        troughNear(x, z).d,
        ...SPOTS.filter((s) => s.room).map((s) => Math.hypot(s.x - x, s.z - z) - s.room), // prettier-ignore
        ...GANTRY.map((g) => Math.hypot(g[0] - x, g[2] - z) - 3),
      );
      const near = LOTS.filter((l) => Math.hypot(l.x - x, l.z - z) < 12);
      const rock = near.filter((l) => l.folk !== "gnome").length;
      if (free > 2 && near.length > 5)
        all.push({ x, z, free, good: Math.min(free, 13) + (rock / near.length) * 9 }); // prettier-ignore
    }
  all.sort((a, b) => b.good - a.good);
  for (const { x, z, free } of all) {
    if (out.length > 27) break;
    if (out.some((m) => Math.hypot(m.x - x, m.z - z) < 17.5)) continue;
    const q = dice(x * 3.1 + z);
    out.push({ x, z, r: Math.min(27, 17 + free * 0.8), high: 3.5 + q * 3.5 });
  }
  return out;
})();
/** The hill a point is in the middle of, if any. */
const hillAt = (x: number, z: number) =>
  MOUNDS.reduce<{ n: number; f: number }>(
    (a, m, n) => {
      const f = 1 - Math.hypot(m.x - x, m.z - z) / m.r;
      return f > a.f ? { n, f } : a;
    },
    { n: -1, f: 0 },
  );
/** How high the roofs are over the ground in each: the same all over it, or it would not be one hill. */
const CROWN = MOUNDS.map((m) => {
  const over = LOTS.filter((l) => Math.hypot(l.x - m.x, l.z - m.z) < m.r)
    .map((l) => houseOn(l).y + houseOn(l).high - ground(l.x, l.z))
    .sort((a, b) => a - b);
  return over[Math.floor(over.length * 0.8)] ?? 0;
});
const mound = (x: number, z: number) =>
  Math.max(
    0,
    ...MOUNDS.map(({ x: a, z: b, r, high }) => {
      const f = 1 - (Math.hypot(a - x, b - z) / r) ** 2;
      return f > 0 ? high * f ** 0.8 : 0;
    }),
  );

export interface Dweller {
  l: Lot;
  m: Manner;
  top: number;
}
export interface Rise {
  b: Block;
  seed: number;
  mine: readonly Dweller[];
  /** higher than the houses in it, whose roofs are then the rock itself */
  whole: boolean;
  great: boolean;
  /** from one side street to the other, and the colours of its rock */
  wide: number;
  one: number;
  own: string;
  moss: string;
  highAt(t: number, u: number): number;
  /** the corners of its rock: along the street, then away from the middle */
  P: P3[][];
}
function rise(b: Block, seed: number, all: readonly Dweller[]): Rise | null {
  const [tm, um] = [(b.t0 + b.t1) / 2, (b.u0 + b.u1) / 2];
  const [cx, cz] = at(tm, um);
  const size = Math.hypot(cx, cz);
  const mine = all.filter(
    ({ l }) => l.turn > b.t0 && l.turn < b.t1 && l.out > b.u0 && l.out < b.u1,
  );
  if (mine.length < 2) return null;
  const wide = (b.t1 - b.t0) * RAD * size;
  const deep = (b.u1 - b.u0) * depth(tm * RAD);
  const [nt, nu] = [wide, deep].map((v) => Math.max(4, Math.round(v / GRAIN)));
  const near = [...LANDMARKS].filter((l) => Math.hypot(l.x - cx, l.z - cz) < wide + 6); // prettier-ignore
  // Most of them are whole hills, higher than the houses in their sides, whose roofs are then the rock itself. The rest
  // were cut down by those who build upwards.
  const digs = mine.filter(({ l, m }) => m !== "gnome" && m !== "guest" && !l.tap); // prettier-ignore
  const of = hillAt(cx, cz);
  const great = of.f > 0.12;
  const crown = great ? CROWN[of.n] : 0;
  const whole = great || (digs.length >= 2 && digs.length / mine.length > 0.45); // prettier-ignore
  const roofs = (digs.length ? digs : mine).map((x) => x.l).map((l) => houseOn(l).y + houseOn(l).high).sort((a, c) => a - c); // prettier-ignore
  const over_ = 0.8 + dice(seed + 1) * 1.6;
  const [pt, pu] = [0.3 + dice(seed + 2) * 0.4, 0.35 + dice(seed + 3) * 0.3];
  const step = 1.9 + dice(seed) * 0.9;
  /** How high the rock is there, over nothing: the ground's own height is where there is none. */
  const highAt = (t: number, u: number): number => {
    const [x, z] = at(t, u);
    const foot = ground(x, z);
    const d = depth(t * RAD);
    const edge = Math.min(
      Math.min(u - b.u0, b.u1 - u) * d - STREET / 2 - BACK,
      Math.min(
        (t - b.t0) * RAD * Math.hypot(x, z) - halfOf(b.t0),
        (b.t1 - t) * RAD * Math.hypot(x, z) - halfOf(b.t1),
      ) - SIDE,
    );
    const rough = dice(Math.round(x * 1.3) * 7.7 + Math.round(z * 1.3) * 3.1);
    if (edge < rough * 0.3) return foot - UNDER;
    // As high as the rooms in it need, and the nearer a house the more it counts.
    let [sum, weight, most] = [0, 0, Infinity];
    for (const { l, m, top } of mine) {
      const by = reach(l, x, z);
      const w = 1 / (0.6 + by * by);
      sum += w * top;
      weight += w;
      if (by < 0.7 && (m === "gnome" || (m === "guest" && !great) || l.tap))
        most = Math.min(most, l.tap ? top - 1.2 : great ? mix(top, houseOn(l).y + houseOn(l).high, 0.6) : top); // prettier-ignore
    }
    let y = Math.min(sum / weight, most);
    if (whole && y < most) {
      // And its own top over that, somewhere near its middle.
      const off = Math.hypot(((t - b.t0) / (b.t1 - b.t0) - pt) * 1.9, ((u - b.u0) / (b.u1 - b.u0) - pu) * 1.5); // prettier-ignore
      const roof = roofs[Math.floor((roofs.length - 1) * 0.8)] + 1.1;
      if (great)
        y = Math.min(
          most,
          foot +
            crown * (0.72 + 0.28 * clamp(hillAt(x, z).f * 2.4, 0, 1)) +
            mound(x, z) +
            (rough - 0.5) * 0.5,
        );
      else
        y = Math.min(
          most,
          roof + over_ * clamp(1.25 - off * 0.9, 0, 1) + (rough - 0.5) * 0.4,
        );
    }
    const trough = troughNear(x, z);
    if (trough.d < 2.8) y = Math.min(y, trough.at[1] - 2.1);
    for (const l of near) if (reach(l, x, z) < 1.4) y = Math.min(y, foot);
    for (const s of SPOTS)
      if (s.room) y = Math.min(y, foot + (Math.hypot(s.x - x, s.z - z) - s.room - 1.2) * 1.5); // prettier-ignore
    for (const [gx, , gz] of GANTRY)
      y = Math.min(y, foot + (Math.hypot(gx - x, gz - z) - 4) * 1.5);
    for (const p of PILLARS)
      if (Math.hypot(p.x - x, p.z - z) < 1.3) y = Math.min(y, foot + 0.4);
    // In steps, each as far behind the one below as one can stand on.
    const steps = Math.ceil((y - foot) / step);
    // The sides of a whole hill are steep: the fronts are in them.
    const run = great
      ? 0.95 / Math.max(2, steps - 1)
      : whole
        ? 1.2 / Math.max(2, steps - 1)
        : 1.45;
    const nth = Math.min(steps, 1 + Math.floor((edge + rough * 0.5) / run));
    const up = Math.min(y - foot, nth * step);
    return up < 0.5 ? foot - UNDER : foot + up + (rough - 0.5) * 0.24;
  };
  const P: P3[][] = Array.from({ length: nt + 1 }, (_, i) =>
    Array.from({ length: nu + 1 }, (_, j) => {
      const shake = (n: number) => (dice(seed + i * 13.7 + j * 5.9 + n) - 0.5) * 0.62; // prettier-ignore
      const inner = i && j && i < nt && j < nu ? 1 : 0;
      const t = mix(b.t0, b.t1, (i + shake(1) * inner) / nt);
      const u = mix(b.u0, b.u1, (j + shake(2) * inner) / nu);
      const [x, z] = at(t, u);
      return [x, highAt(t, u), z];
    }),
  );
  const one = great ? of.n * 5.3 + 1 : seed;
  return {
    ...{ b, seed, mine, whole, great, wide, one, highAt, P },
    own: choose(ROCK, one * 0.77),
    moss: choose(MOSS, one),
  };
}
export const RISES: readonly Rise[] = (() => {
  const all = LOTS.map((l) => {
    const m = mannerOf(l);
    const { high, y } = houseOn(l);
    return { l, m, top: y + high * (isDug(m, l.seed) ? HIDES.troll : HIDES[m]) }; // prettier-ignore
  });
  return BLOCKS.flatMap((b, n) => rise(b, n * 7.31 + 3, all) ?? []);
})();

/** Its triangles, as they are drawn, and a number for each. Split the way that keeps an edge an edge. */
export const facesOf = (P: readonly P3[][]) => {
  const out: [P3, P3, P3, number][] = [];
  for (let i = 0; i < P.length - 1; i++)
    for (let j = 0; j < P[0].length - 1; j++) {
      const [a, c, d, e] = [P[i][j], P[i + 1][j], P[i + 1][j + 1], P[i][j + 1]];
      const q = i * 3.3 + j * 8.1;
      if (Math.abs(a[1] - d[1]) < Math.abs(c[1] - e[1]))
        out.push([a, c, d, q], [a, d, e, q + 0.5]);
      else out.push([a, c, e, q], [c, d, e, q + 0.5]);
    }
  return out;
};
/** How high they come at every half step, once and for all: the names in the streets ask for it in every picture. */
const [WIDTH, CELL] = [512, 0.5];
const HEIGHTS = (() => {
  const h = new Float32Array(WIDTH * WIDTH).fill(-400);
  const v = (i: number) => (i - WIDTH / 2 + 0.5) * CELL;
  const cell = (x: number) => x / CELL + WIDTH / 2 - 0.5;
  for (const { P } of RISES)
    for (const [a, b, c] of facesOf(P)) {
      const all = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
      if (Math.abs(all) < 1e-6) continue;
      const [x0, x1] = [Math.min(a[0], b[0], c[0]), Math.max(a[0], b[0], c[0])];
      const [z0, z1] = [Math.min(a[2], b[2], c[2]), Math.max(a[2], b[2], c[2])];
      for (let j = Math.ceil(cell(z0)); j <= cell(z1); j++)
        for (let i = Math.ceil(cell(x0)); i <= cell(x1); i++) {
          const [x, z] = [v(i) - a[0], v(j) - a[2]];
          const f = (x * (c[2] - a[2]) - (c[0] - a[0]) * z) / all;
          const g = ((b[0] - a[0]) * z - x * (b[2] - a[2])) / all;
          if (f < -1e-6 || g < -1e-6 || f + g > 1 + 1e-6) continue;
          const y = a[1] + f * (b[1] - a[1]) + g * (c[1] - a[1]);
          h[j * WIDTH + i] = Math.max(h[j * WIDTH + i], y);
        }
    }
  return h;
})();
/** How high the drawn rock is at a point: under the ground, or far below, where there is none. */
export const rockAt = (x: number, z: number): number => {
  const i = Math.floor(x / CELL + WIDTH / 2);
  const j = Math.floor(z / CELL + WIDTH / 2);
  return i < 0 || j < 0 || i >= WIDTH || j >= WIDTH
    ? -400
    : HEIGHTS[j * WIDTH + i];
};
/** Whether a hill stands between an eye and a point. The last steps before the point don't count: people lean on it. */
export const behindRock = (eye: Readonly<P3>, p: Readonly<P3>) => {
  const v = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]];
  const l = Math.hypot(...v);
  // Over the highest of them there is nothing in the way.
  if (Math.min(eye[1], p[1]) > PEAK) return false;
  const cross = (PEAK - eye[1]) / (v[1] || 1e-9);
  const first = eye[1] > PEAK ? cross : 0;
  const last = p[1] > PEAK ? cross : 1;
  for (let k = first + 1 / l; k < last - 1.2 / l; k += 0.9 / l)
    if (rockAt(eye[0] + v[0] * k, eye[2] + v[2] * k) > eye[1] + v[1] * k + 0.4)
      return true;
  return false;
};
const PEAK = Math.max(...RISES.flatMap((r) => r.P.flat().map((p) => p[1])));
