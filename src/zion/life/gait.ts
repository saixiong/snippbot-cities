/**
 * Each calling walks its own way (section 10, NPC guide section 1): one knows a neighbour by their walk, on the skins
 * by its drumbeat. The plain gait of `../../figure/person` is turned into the calling's: the length of the
 * stride (so the cadence too, at the same pace), how much the body bobs, sways and rolls, where the elbows and hands go,
 * and where the head looks.
 *
 * | | stride | bob | sway | roll | arms | in words |
 * |---|---|---|---|---|---|---|
 * | carver | .9 | 1.4 | .02 | .05 | elbows out | heavy on the heel, proud of the dust, elbows out |
 * | rigger | 1.2 | 1.1 | .01 | .02 | swing wide | loose-limbed, long strides, always looking up |
 * | wingfolk | 1.05 | .7 | .005 | .01 | the gloved arm still | patient and upright, the gloved arm held across |
 * | kettler | .78 | 1.0 | .05 | .12 | elbows out, quick | quick short steps, a waddle, loud |
 * | fogfolk | .86 | .3 | .0 | .0 | hands folded | a glide: hardly a bob, hands folded under the cloak |
 *
 * A foot on the ground still goes back exactly as fast as the body goes on: the stride given to the gait is the one the
 * cycle is counted with (`errands.where`), so changing it changes the cadence, never the slide.
 */
import type { Pose } from "../../figure/person";
import type { Calling } from "./folk";

export interface Gait {
  /** times the plain stride: shorter is quicker steps at the same pace */
  stride: number;
  /** times the plain up-and-down */
  bob: number;
  /** hips side to side, and shoulders against them, in metres */
  sway: number;
  roll: number;
  /** hands out from the body, and how far they swing fore and aft (times the plain) */
  elbow: number;
  swing: number;
  /** the head forward (+) or back (-, looking up), in metres */
  head: number;
  /** hands folded in front instead of swinging */
  folded?: boolean;
  /** the left (gloved) arm held still across the body */
  glove?: boolean;
}
export const GAIT: Record<Calling, Gait> = {
  carver: { stride: 0.9, bob: 1.4, sway: 0.02, roll: 0.05, elbow: 0.07, swing: 0.8, head: 0.03 },
  rigger: { stride: 1.2, bob: 1.1, sway: 0.01, roll: 0.02, elbow: 0.0, swing: 1.45, head: -0.05 },
  wingfolk: { stride: 1.05, bob: 0.7, sway: 0.005, roll: 0.01, elbow: 0.02, swing: 0.7, head: 0.0, glove: true },
  kettler: { stride: 0.78, bob: 1.0, sway: 0.05, roll: 0.12, elbow: 0.08, swing: 1.0, head: 0.02 },
  fogfolk: { stride: 0.86, bob: 0.3, sway: 0, roll: 0, elbow: 0, swing: 0, head: 0.02, folded: true },
};
/** The plain hip height of a standing grown-up, in metres: the bob is scaled about it. */
const HIP = 0.92;
type L = [number, number, number];
/** The plain walking pose, turned into the calling's; `cycle` the gait's count, `free` whether the hands are empty. */
export const styled = (p: Pose, c: Calling, cycle: number, free: boolean): Pose => {
  const g = GAIT[c];
  const turn = Math.sin(cycle * Math.PI * 2);
  const dz = (p.hip[2] - HIP) * (g.bob - 1);
  const sway = g.sway * turn;
  const roll = -g.roll * turn;
  const lift = (q: L, side: number, up: number): L => [q[0], q[1] + side, q[2] + up];
  const hip = lift(p.hip, sway, dz);
  const chest = lift(p.chest, sway * 0.5 + roll, dz);
  const head: L = [p.head[0] + g.head, p.head[1] + sway * 0.4 + roll * 1.2, p.head[2] + dz];
  let hands = p.hands;
  if (free) {
    hands = p.hands.map((h, i) => {
      const side = i ? 1 : -1;
      if (g.folded) return [chest[0] + 0.2, side * 0.07, chest[2] - 0.44] as L;
      if (g.glove && i === 0) return [chest[0] + 0.16, -0.02, chest[2] - 0.28] as L;
      return [chest[0] + (h[0] - p.chest[0]) * g.swing, h[1] + side * g.elbow + sway, h[2] + dz] as L;
    }) as Pose["hands"];
  }
  return { ...p, hip, chest, head, hands };
};
