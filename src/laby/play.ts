/**
 * Tumble's play places in numbers: what stands where (tumble.ts draws it), where one stands and looks on, and the round
 * of each who plays there (life/sites.ts): from basin to basin; from a perch into the net, and up the ladder again; down
 * the slide of the rope maze and up its rungs. All told from the middle of a place: a turn from its door, a distance, and
 * a height over its floor.
 */
import { clamp, mix, TAU, type V3 } from "./base";
import type { Going } from "./spill";
import type { Spot } from "./spots";

type Place = Pick<Spot, "p" | "r" | "door" | "play">;
/** A point of a place. */
export const inPlace = (s: Place, turn: number, d: number, y: number): V3 => {
  const a = s.door.turn + turn;
  return [s.p[0] + Math.sin(a) * d, s.p[1] + y, s.p[2] + Math.cos(a) * d];
};
/** How high its floor lies over its middle. */
const FLOOR = 0.05;

/** Where the seven basins stand, from the door on: a turn from it, and how high. */
export const BASINS: readonly [number, number][] = [[0.78, 0.45], [1.5, 0.7], [2.22, 0.95], [2.94, 0.7], [3.66, 1.05], [4.86, 0.8], [5.5, 0.5]];
export const BASIN_R = 0.82;
export const BASIN_RING = 0.62;
/** How far their water, and their bottom, lie under the lip. */
export const BASIN_WATER = 0.06;
export const BASIN_BOTTOM = 0.28;

/** The great net's height at a share of the way from its middle to its rim. */
export const netY = (v: number) => 1.65 + 1.32 * v ** 2.2;
export const NET_RIM = 0.92;
/** The two masts: a turn from the door; and the perch on each. */
export const MASTS = [1.5, 3.4] as const;
export const PERCH = 5.3;
/** How far outside its mast a ladder hangs. */
export const LADDER = 0.55;

/** The rope maze keeps clear of the door by this much to either side, and its slide has the turns from there on. */
export const FREE = 0.62;
export const RIDE = 2.6;
export const MAZE_PERCH = 3.2;
/** The slide: from the perch, round behind the hall, down to the floor. */
export const mazeRide = (s: Place): V3[] =>
  Array.from({ length: 30 }, (_, i): V3 => {
    const t = i / 29;
    return inPlace(s, FREE + t * RIDE, s.r * mix(0.66, 0.8, t), mix(3.3, 0.32, mix(t, t * t * (3 - 2 * t), 0.5)));
  });

// ── who goes round ───────────────────────────────────────────────────
export interface Playing extends Going {
  /** the feet are on the floor of the place, as it is drawn */
  floor: boolean;
}
interface Leg {
  /** seconds */
  long: number;
  at: (u: number) => V3;
  act: Going["act"];
  /** on the feet, over so many units */
  walks?: number;
  floor?: boolean;
}
const between = (a: V3, b: V3, u: number): V3 => [mix(a[0], b[0], u), mix(a[1], b[1], u), mix(a[2], b[2], u)];
const apart = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const rest = (p: V3, long: number): Leg => ({ long, at: () => p, act: "play" });
/** Through the air, so high over the line from one to the other. */
const leap = (a: V3, b: V3, high: number, long: number): Leg => ({
  long,
  act: "play",
  at: (u) => ((q: V3): V3 => [q[0], q[1] + high * 4 * u * (1 - u), q[2]])(between(a, b, u)),
});
const walk = (pts: V3[], pace: number, floor: boolean, act: Going["act"] = "walk"): Leg => {
  const run = pts.reduce<number[]>((all, p, i) => [...all, i ? all[i - 1] + apart(p, pts[i - 1]) : 0], []);
  const whole = run[run.length - 1];
  return {
    ...{ long: whole / pace, act, floor },
    ...(act === "walk" ? { walks: whole } : {}),
    at: (u) => {
      const d = clamp(u) * whole;
      let k = 1;
      while (k < pts.length - 1 && run[k] < d) k++;
      return between(pts[k - 1], pts[k], clamp((d - run[k - 1]) / (run[k] - run[k - 1] || 1)));
    },
  };
};
const arc = (s: Place, from: number, to: number, d: number, y: number): V3[] => Array.from({ length: 9 }, (_, i) => inPlace(s, mix(from, to, i / 8), d, y));

const overBasins = (s: Place): Leg[] => {
  const ring = s.r * BASIN_RING;
  const feet = BASINS.map(([turn, high]) => inPlace(s, turn, ring, FLOOR + high - BASIN_BOTTOM));
  const legs = feet.flatMap((p, k): Leg[] => {
    const q = feet[k + 1];
    const wait = rest(p, 0.7 + ((k * 0.37) % 1) * 0.9 + (k === 4 ? 1.2 : 0)); // (before the far one one thinks)
    return q ? [wait, leap(p, q, 0.5 + apart(p, q) * 0.12, 0.42 + apart(p, q) * 0.1)] : [wait];
  });
  // down from the last, past the door, and up into the first
  const [a, b] = [inPlace(s, BASINS[6][0] + 0.52, ring, FLOOR), inPlace(s, TAU + BASINS[0][0] - 0.52, ring, FLOOR)];
  return [...legs, leap(feet[6], a, 0.5, 0.6), walk(arc(s, BASINS[6][0] + 0.52, TAU + BASINS[0][0] - 0.52, ring, FLOOR), 1.1, true), rest(b, 0.5), leap(b, feet[0], 0.75, 0.6)];
};
const intoNets = (s: Place, mast: number): Leg[] => {
  const turn = MASTS[mast];
  const [r, out] = [s.r, mast ? 1 : -1];
  const onNet = (t: number, d: number) => inPlace(s, t, d, netY(d / (r * NET_RIM)));
  const perch = inPlace(s, turn, r * 0.72, PERCH);
  // beside the small net, and there three times up again, each less high
  const [a, b, c, e] = [onNet(turn + out * 0.55, r * 0.45), onNet(turn + out * 0.6, r * 0.52), onNet(turn + out * 0.56, r * 0.57), onNet(turn + out * 0.5, r * 0.6)];
  const foot = r * 0.8 + LADDER;
  const [low, top] = [onNet(turn, foot), inPlace(s, turn, r * 0.72 + LADDER, PERCH)];
  const over = Array.from({ length: 9 }, (_, i) => onNet(mix(turn + out * 0.5, turn, i / 8), mix(r * 0.6, foot, i / 8)));
  return [rest(perch, 1.8), leap(perch, a, 0.9, 1), leap(a, b, 1.5, 1), leap(b, c, 0.8, 0.72), leap(c, e, 0.3, 0.46), rest(e, 0.6), walk(over, 0.95, false), walk([low, top], 0.75, false), walk([top, perch], 0.8, false)];
};
const roundMaze = (s: Place): Leg[] => {
  const ride = mazeRide(s);
  const [perch, end] = [inPlace(s, FREE - 0.16, s.r * 0.66, MAZE_PERCH), ride[ride.length - 1]];
  // between the hall and the slide, and under it where it is high
  const back = [end, ...arc(s, FREE + RIDE + 0.1, FREE - 0.3, 2.65 * (s.r / 4.7), FLOOR), inPlace(s, FREE - 0.3, s.r * 0.66, FLOOR)];
  const foot = back[back.length - 1];
  const top: V3 = [foot[0], s.p[1] + MAZE_PERCH, foot[2]];
  return [rest(perch, 1.4), walk([perch, ride[0]], 0.8, false), walk(ride, 3, false, "slide"), walk(back, 1.1, true), walk([foot, top], 0.7, false), walk([top, perch], 0.8, false)];
};
/** What one does who goes round in a place of Tumble: its legs, and how many different rounds there are. */
const legsOf = new Map<string, { legs: Leg[]; round: number }>();
const roundOf = (s: Place & { id: string }, k: number) => {
  const mast = s.play === "nets" ? k % 2 : 0;
  const key = `${s.id}/${mast}`;
  let known = legsOf.get(key);
  if (!known) {
    const legs = s.play === "nets" ? intoNets(s, mast) : s.play === "maze" ? roundMaze(s) : overBasins(s);
    legsOf.set(key, (known = { legs, round: legs.reduce((a, l) => a + l.long, 0) }));
  }
  return known;
};
/** Seconds for once round. */
export const roundLong = (s: Place & { id: string }, k: number) => roundOf(s, k).round;
/** Where the k-th of those who go round is after so many seconds. */
export const playing = (s: Place & { id: string }, k: number, seconds: number): Playing => {
  const { legs, round } = roundOf(s, k);
  let t = ((seconds % round) + round) % round;
  let i = 0;
  while (i < legs.length - 1 && t > legs[i].long) t -= legs[i++].long;
  const l = legs[i];
  const u = clamp(t / l.long);
  // the way one goes; at rest the way one is about to go, and up a ladder with the face to the mast
  const ahead = (x: Leg, v: number): number | null => {
    const [a, b] = [x.at(Math.max(0, v - 0.03)), x.at(Math.min(1, v + 0.03))];
    return Math.hypot(b[0] - a[0], b[2] - a[2]) > 0.004 ? Math.atan2(b[0] - a[0], b[2] - a[2]) : null;
  };
  let face = ahead(l, u);
  for (let j = 1; face === null && j < legs.length; j++) face = ahead(legs[(i + j) % legs.length], 0);
  return { p: l.at(u), face: face ?? 0, act: l.act, moving: l.act === "walk", walked: (l.walks ?? 0) * u, floor: !!l.floor };
};

/** Where the k-th in a place stands on its floor, for a walk from the door that goes through nothing: those who look on,
 *  and from afar those who go round as well. A turn from the door, and how far from the middle. */
export const besides = (s: Place, k: number): [number, number] => {
  const [u, v] = [(k * 0.6180339) % 1, (k * 0.7548777) % 1];
  if (s.play === "nets") return [(u - 0.5) * 2.4, s.r * (0.3 + 0.42 * v)];
  if (s.play === "maze") return [mix(-1.15, 0.16, u), s.r * mix(0.64, u < 0.55 ? 0.78 : 0.92, v)];
  // round the spring in the middle, between the first basin and the last, and before those two by the door
  if (k % 4 === 1) return [(u - 0.5) * 0.5, s.r * mix(0.45, 0.85, v)];
  if (k % 4 === 3) return [u - 0.5, s.r * mix(0.88, 0.98, v)];
  return [(u - 0.5) * 3, s.r * mix(0.3, 0.36, v)];
};
