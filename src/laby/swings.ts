/**
 * Swingvines: where two streets come near each other and the way round on foot is long, a vine hangs from the wood above
 * and carries whoever sits on its seat from one landing to the other, over a net. It needs only weight and a push.
 *
 * Where they hang is found by life/swing.ts (searchSwings) and baked in swings.json (dev/laby-life-bake.ts); this file
 * tells their shape, for what is grown (swings-grown.ts), for the rails that leave the landings open (roads.ts) and for
 * the riders (life/machines.ts). It reads no street itself: roads.ts asks it.
 */
import { add, far, flat, mix, mul, type V3 } from "./base";
import BAKED from "./swings.json";

/** One end: a shelf grown out of a street's edge, from whose rim one swings off. */
export interface Landing {
  way: number;
  /** where along the street, and on which side of it */
  d: number;
  side: -1 | 1;
  /** the street's edge there, and which way is out */
  edge: V3;
  out: V3;
  /** how the street climbs there, along `ahead` */
  slope: number;
}
export interface Baked {
  a: Landing;
  b: Landing;
  /** where the vine holds on to the wood above, and which street's wood that is: -1 for a vine of its own from trunk to trunk */
  hold: V3;
  on: number;
  /** where that vine has grown out of the two trunks */
  cross?: [V3, V3];
  /** how far it is round on foot */
  round: number;
}
/** How far a shelf stands out from the street's edge to where the seat comes in, and half how wide it is along the street. */
export const SHELF = 1.75;
export const SHELF_WIDE = 1.9;
/** How high the seat hangs over the shelf it stops at. */
export const SEAT = 0.52;
export interface Swing extends Baked {
  id: string;
  /** where the seat stops at both ends */
  from: V3;
  to: V3;
  /** from a to b, on the level */
  u: V3;
  long: number;
  /** the vine's angle from straight down at a (below 0) and at b */
  a0: number;
  a1: number;
  /** how far below its two ends the seat dips */
  dip: number;
}
/** Along the street at a landing: level, to the right of whoever looks out over the gap. */
export const alongOf = (l: Pick<Landing, "out">): V3 => [l.out[2], 0, -l.out[0]];
/** A point of a landing's shelf: `x` along the street, `z` out from its edge, `y` over it. */
export const onShelf = (l: Landing, x: number, z: number, y = 0): V3 => {
  // (near the street it lies in the street's slope, at its rim it is level)
  const lean = l.slope * x * Math.max(0, 1 - Math.max(0, z) / SHELF);
  return add(l.edge, add(mul(alongOf(l), x), add(mul(l.out, z), [0, y + lean, 0])));
};
export const swingOf = (b: Baked, k: number): Swing => {
  const [from, to] = [onShelf(b.a, 0, SHELF, SEAT), onShelf(b.b, 0, SHELF, SEAT)];
  const D = flat(from, to);
  const u: V3 = [(to[0] - from[0]) / D, 0, (to[2] - from[2]) / D];
  const long = far(b.hold, from);
  const x = (b.hold[0] - from[0]) * u[0] + (b.hold[2] - from[2]) * u[2];
  const [a0, a1] = [-Math.asin(x / long), Math.asin((D - x) / long)];
  return { ...b, id: `swing-${k}`, from, to, u, long, a0, a1, dip: long - (b.hold[1] - Math.max(from[1], to[1])) };
};
/** Where the seat is with the vine at an angle. */
export const seatAt = (s: Swing, a: number): V3 => add(s.hold, [s.u[0] * Math.sin(a) * s.long, -Math.cos(a) * s.long, s.u[2] * Math.sin(a) * s.long]);
/** The vine from trunk to trunk that some hang from: it sags to where the swing holds on. */
export const crossLine = (s: Pick<Baked, "cross" | "hold">, n = 16): V3[] => {
  const [p, q] = s.cross!;
  const top: V3 = add(s.hold, [0, 0.3, 0]);
  const D = flat(p, q) || 1;
  const m = Math.max(0.1, Math.min(0.9, ((top[0] - p[0]) * (q[0] - p[0]) + (top[2] - p[2]) * (q[2] - p[2])) / (D * D)));
  // a parabola through its two ends and that point
  return Array.from({ length: n + 1 }, (_, i): V3 => {
    const t = i / n;
    const dip = (mix(p[1], q[1], m) - top[1]) / (4 * m * (1 - m));
    return [mix(p[0], q[0], t), mix(p[1], q[1], t) - dip * 4 * t * (1 - t), mix(p[2], q[2], t)];
  });
};
/** The net under it: `v` from landing a to landing b, `x` -1 to 1 across. It hangs from the undersides of both shelves. */
export const NET_WIDE = 2.7;
export const netAt = (s: Swing, x: number, v: number): V3 => {
  const [p, q] = [onShelf(s.a, 0, SHELF * 0.8, -0.75), onShelf(s.b, 0, SHELF * 0.8, -0.75)];
  const across: V3 = [s.u[2], 0, -s.u[0]];
  const sag = 4 * v * (1 - v);
  const wide = NET_WIDE * (0.62 + 0.38 * Math.sqrt(sag));
  return [
    mix(p[0], q[0], v) + across[0] * x * wide,
    mix(p[1], q[1], v) - (s.dip + 2.1) * sag + x * x * 1.1 * Math.sqrt(sag),
    mix(p[2], q[2], v) + across[2] * x * wide,
  ];
};
export const SWINGS: readonly Swing[] = (BAKED as unknown as Baked[]).map(swingOf);
/** Whether a point lies in the opening of a landing, where a street has no rail. */
export const atLanding = (p: V3, list: readonly Pick<Swing, "a" | "b">[] = SWINGS) =>
  list.some((s) =>
    [s.a, s.b].some((l) => {
      const [x, y, z] = [p[0] - l.edge[0], p[1] - l.edge[1], p[2] - l.edge[2]];
      if (Math.abs(x) > 4 || Math.abs(z) > 4 || y < -0.4 || y > 1.6) return false;
      const [o, a] = [x * l.out[0] + z * l.out[2], x * l.out[2] - z * l.out[0]];
      return Math.abs(a) < SHELF_WIDE * 0.8 && o > -0.9 && o < SHELF + 0.6;
    }),
  );
