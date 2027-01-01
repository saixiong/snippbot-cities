/**
 * How a turn goes over what is in the eye's way, the same in every city that has rock, towers or trunks round what one
 * looks at. The eye stays as far off as it was and looks down more steeply where it has to. It begins to rise before the
 * obstacle and comes down after it, never in a jump, and all the way round one is back where one began.
 */
import * as THREE from "three";

/** By no more than so many radians up or down for each radian it turns: or the picture jumps where a tower begins. */
const SLOPE = 1.5;
/** It is up there so much of a turn before the obstacle: the picture comes after the hand by about that. */
const LEAD = 0.12;
/** ... and gets back to that line, after a move or from where the turn began, no faster than this. */
const EASE = 2.5;

/** How much more steeply than `pitch` one has to look down for the eye to be out in the open; `most` at the steepest. */
export const needed = (free: (pitch: number) => boolean, pitch: number, most: number): number => {
  if (free(pitch)) return 0;
  let [low, high] = [pitch, pitch];
  while (high < most && !free(high)) [low, high] = [high, Math.min(most, high + 0.05)];
  for (let i = 0; i < 6; i++) {
    const mid = (low + high) / 2;
    if (free(mid)) high = mid;
    else low = mid;
  }
  return high - pitch;
};

export interface Rise {
  /** the side the turn has come to, in radians, how far this step of it went, and the side it began from */
  yaw: number;
  by: number;
  from: number;
  /** how steeply one asked to look down, how much steeper it was before this step, and the steepest there is */
  pitch: number;
  up: number;
  most: number;
  /** the eye is in something already (a view that begins close against a neighbour): it comes out step by step, not at once */
  inside?: boolean;
  /** whether the eye is out in the open on that side, looking down so steeply */
  free(yaw: number, pitch: number): boolean;
}
/**
 * How much more steeply than asked one looks down at the end of this step of the turn. Where a second obstacle stands over
 * the first, the way down between two steps may lie in it: the city says what then (a nudge aside, or down at once).
 */
export const rise = ({ yaw, by, from, pitch, up, most, inside, free }: Rise): number => {
  const need = (y: number) => needed((q) => free(y, q), pitch, most);
  const here = need(yaw);
  const room = most - pitch;
  let ahead = here;
  const look = (k: number) => {
    const less = Math.max(0, Math.abs(k) - LEAD) * SLOPE;
    if (ahead < room - less) ahead = Math.max(ahead, need(yaw + k) - less);
  };
  // where the next step goes and where this one came from, whichever way the hand goes on; then all round as far as it counts
  look(by);
  look(-by);
  for (let k = 0.04; (k - LEAD) * SLOPE < room; k += 0.04) {
    look(k);
    look(-k);
  }
  // where the turn began nothing is raised
  const round = Math.abs(Math.atan2(Math.sin(yaw - from), Math.cos(yaw - from)));
  const goal = Math.max(inside ? here : 0, Math.min(ahead, round * EASE));
  const step = Math.abs(by) * EASE;
  return Math.max(inside ? 0 : here, Math.min(up + step, Math.max(up - step, goal)));
};

/** Within so many pixels it can't be told yet which way a hand means to go, and by the last so many it is told from then on. */
const [TELLS, LAST] = [8, 5];
/**
 * Whether a hand goes up or down, or to the side: by the last few pixels it went, so also when it slips, begins slantwise or turns
 * a corner. What had lifted the picture on its way to the side is none of the concern of a hand that goes up or down: it goes from
 * where one sees it, and stays where the hand leaves it. Else it would sink back, by itself or with the next pixel to the side.
 */
export class Way {
  /** null: not known yet, since it took hold of the picture or went on after a rest. Until then nothing comes down for it. */
  told: "up" | "side" | null = null;
  private went = 0;
  private last: [number, number] = [0, 0];
  /** a hand takes hold of the picture */
  anew() {
    this.told = null;
    this.went = 0;
    this.last = [0, 0];
  }
  /** The picture has come to rest under it: true when it isn't known any more. (One that goes on by a pixel or two at a time has
   * gone those all the same.) */
  rest(): boolean {
    if (!this.told) return false;
    this.anew();
    return true;
  }
  /** The hand goes on by so many pixels. True when it now goes up or down and didn't before. */
  upright(dx: number, dy: number): boolean {
    const long = Math.abs(dx) + Math.abs(dy);
    // (the same for one long step as for as much of the way in many)
    const fade = Math.exp(-long / LAST);
    const add = long ? (1 - fade) / long : 0;
    this.last = [this.last[0] * fade + Math.abs(dx) * add, this.last[1] * fade + Math.abs(dy) * add];
    this.went += long;
    if (this.went < TELLS) return false;
    const was = this.told;
    // (who goes to the side goes on to the side until it is plain that it no longer does)
    if (this.last[1] >= this.last[0] * (was === "side" ? 1.5 : 1)) this.told = "up";
    else if (!was || this.last[0] > this.last[1]) this.told = "side";
    return this.told === "up" && was !== "up";
  }
}

/**
 * What a hand went to the side and the picture couldn't, at the city's edge or before something with no way over or round it. On
 * its way back the hand first makes up for that: so there and back is back.
 */
export class Ahead {
  private px = 0;
  none() {
    this.px = 0;
  }
  /** The hand goes on by so many pixels: what is left of it for the picture. */
  left(dx: number): number {
    if (this.px * dx >= 0) return dx;
    const back = Math.sign(dx) * Math.min(Math.abs(dx), Math.abs(this.px));
    this.px += back;
    return dx - back;
  }
  missed(dx: number) {
    this.px += dx;
  }
}

/**
 * May the middle of the picture go from `was` to `to`, both as seen from the city's middle? As far out as `wide`, and from further
 * out back again. Along the rim it may go a little beyond it: else it could go neither way where the rim lies across its way.
 */
export const rim = (was: [number, number], to: [number, number], wide: number): boolean => {
  const far = Math.hypot(...to);
  if (far <= Math.max(wide, Math.hypot(...was)) + 1e-3) return true;
  const [x, z] = [to[0] - was[0], to[1] - was[1]];
  return far <= wide * BEYOND && x * to[0] + z * to[1] < ALONG * Math.hypot(x, z) * far;
};
const [BEYOND, ALONG] = [1.25, 0.35];

/** How fast the drawn eye goes up or down after the one asked for, in radians a second: beside a rock the turn asks for a
 * great deal at once, and that would be a jump. */
const CLIMB = 2.5;
/**
 * The drawn eye follows the one a hand asked for, by the share `k` of the way: round what it looks at, not straight across,
 * so that it comes no nearer on the way, and up or down no faster than one can follow. Changes `eye` and `to`.
 */
export const follow = (eye: THREE.Vector3, to: THREE.Vector3, want: { eye: THREE.Vector3; to: THREE.Vector3 }, k: number, dt: number) => {
  const side = (v: THREE.Vector3) => ({
    r: v.length(),
    yaw: Math.atan2(v.x, v.z),
    pitch: Math.asin(Math.max(-1, Math.min(1, v.y / Math.max(1e-9, v.length())))),
  });
  const [a, z] = [side(eye.clone().sub(to)), side(want.eye.clone().sub(want.to))];
  const turn = Math.atan2(Math.sin(z.yaw - a.yaw), Math.cos(z.yaw - a.yaw));
  const climb = Math.max(-CLIMB * dt, Math.min(CLIMB * dt, (z.pitch - a.pitch) * k));
  const [r, yaw, pitch] = [a.r + (z.r - a.r) * k, a.yaw + turn * k, a.pitch + climb];
  to.lerp(want.to, k);
  eye
    .set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
    .multiplyScalar(r)
    .add(to);
};
