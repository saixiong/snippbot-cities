/**
 * How the eye stays over High Skerry's ground. Numbers only: `mount.ts` draws what this decides, tests drive it directly.
 * A turn or a move at a low angle may bring the eye over the island: the whole view is lifted then, as one, so that it looks
 * the same way from as far off. It begins to rise before the edge and comes down after it, along a slope, never in a jump.
 */
import * as THREE from "three";
import type { Pose } from "./move";
import { from as from_, high } from "./plan";

/** The eye keeps so much over the ground. */
export const OVER = 2.5;
/** For each unit nearer to what is higher it rises by so much. */
const SLOPE = 1.2;
/** Under the island and round it there is only air, as deep as one can look. */
const DEEP = -120;
const [SIDE, STEP] = [160, 1.5];
const at = (i: number) => (i - SIDE / 2 + 0.5) * STEP;
/** Further from the middle than this there is no rock (`plan.ts`, `rim`). */
const ROCK = 114;
/** The last place that has neighbours on all sides. */
const LAST = at(SIDE - 2);

/**
 * The ground and its height over it, with a slope let down from every edge: 25,600 places, worked out once while the city
 * is built (`mount.ts`).
 */
let hill: Float32Array | null = null;
const made = () => {
  if (hill) return hill;
  const h = new Float32Array(SIDE * SIDE).fill(DEEP);
  // Asked every half step, each place once, and only where there can be rock.
  const [wide, half] = [SIDE * 2 + 1, STEP * 0.5];
  const fine = new Float32Array(wide * wide).fill(DEEP);
  const reach = Math.ceil(ROCK / half);
  for (let j = -reach; j <= reach; j++)
    for (let i = -reach; i <= reach; i++) {
      if (i * i + j * j > reach * reach) continue;
      const there = from_(i * half, j * half);
      if (there.out <= 1.02) fine[(j + SIDE) * wide + i + SIDE] = high(there) + OVER;
    }
  // the highest in each place's own square: a wall between two of them must not be cut off its top
  for (let j = 0; j < SIDE; j++)
    for (let i = 0; i < SIDE; i++) {
      let top = DEEP;
      const first = (j * wide + i) * 2;
      for (let b = 0; b < 3; b++) for (let k = first + b * wide, n = 0; n < 3; n++) if (fine[k + n] > top) top = fine[k + n];
      h[j * SIDE + i] = top;
    }
  // twice over it, there and back: each place is at most a slope lower than its neighbours
  const [near, slant] = [SLOPE * STEP, SLOPE * STEP * Math.SQRT2];
  for (let turn = 0; turn < 2; turn++) {
    for (let j = 1; j < SIDE; j++)
      for (let i = 1, k = j * SIDE + 1; i < SIDE - 1; i++, k++) h[k] = Math.max(h[k], h[k - 1] - near, h[k - SIDE] - near, h[k - SIDE - 1] - slant, h[k - SIDE + 1] - slant);
    for (let j = SIDE - 2; j >= 0; j--)
      for (let i = SIDE - 2, k = j * SIDE + i; i > 0; i--, k--) h[k] = Math.max(h[k], h[k + 1] - near, h[k + SIDE] - near, h[k + SIDE + 1] - slant, h[k + SIDE - 1] - slant);
  }
  return (hill = h);
}; // prettier-ignore
/** How high the eye has to be there. Past the table's border the slope goes on down, so that nothing begins there. */
export const clear = (x: number, z: number): number => {
  const h = made();
  const [a, b] = [Math.max(-LAST, Math.min(LAST, x)), Math.max(-LAST, Math.min(LAST, z))];
  const [u, v] = [a / STEP + SIDE / 2 - 0.5, b / STEP + SIDE / 2 - 0.5];
  const [i, j] = [Math.min(SIDE - 3, Math.floor(u)), Math.min(SIDE - 3, Math.floor(v))];
  const [f, g] = [u - i, v - j];
  const H = (a: number, b: number) => h[(j + b) * SIDE + i + a];
  const there = (H(0, 0) * (1 - f) + H(1, 0) * f) * (1 - g) + (H(0, 1) * (1 - f) + H(1, 1) * f) * g;
  return Math.max(DEEP, there - SLOPE * Math.hypot(x - a, z - b));
};
/** By how much the whole view is lifted for an eye there that is held so much over the ground. */
export const lift = (x: number, y: number, z: number, held = 0): number => Math.max(0, clear(x, z) + held - y);

/**
 * What one looks at, from how far and from where. What the hand did up and down and what the ground did stay two things:
 * `at.y` is where the hand has the middle, and past the island the view comes down to it again; `held` is how much
 * higher than it has to be the hand holds the eye while the ground lifts it.
 */
export type View = Required<Pose>;
/** The eye and the middle of the picture as they are drawn: over the island both are lifted by as much (`share` of it). */
export const placed = ({ at, far, yaw, pitch, held }: View, share = 1): { eye: THREE.Vector3; mid: THREE.Vector3; up: number } => {
  const c = Math.cos(pitch);
  const eye = new THREE.Vector3(Math.sin(yaw) * c, Math.sin(pitch), Math.cos(yaw) * c).multiplyScalar(far).add(at);
  const up = share && share * lift(eye.x, eye.y, eye.z, held);
  eye.y += up;
  return { eye, mid: at.clone().setY(at.y + up), up };
};

/**
 * How much of the lift there is while a building by itself comes up (`mix`, 0 to 1) or goes: all of it as long as one sees
 * more of the city, none once the building stands alone. In between it goes, for the camera is one and the same.
 */
export const shareOf = (mix: number): number => Math.min(1, 2 - 2 * mix);
/**
 * From one's own eyes to the city's view and back, so much of the way (`f`, 0 to 1): round the city and not through it, and
 * over its ground. Where an end is lower than the eye may be, the way there comes down to it.
 */
export const flight = (a: THREE.Vector3, z: THREE.Vector3, f: number): THREE.Vector3 => {
  const from = Math.atan2(a.x, a.z);
  const turn = Math.atan2(z.x, z.z) - from;
  const by = Math.atan2(Math.sin(turn), Math.cos(turn)); // the short way
  const r = (1 - f) * Math.hypot(a.x, a.z) + f * Math.hypot(z.x, z.z);
  const over = (Math.abs(by) / Math.PI) * 34 * Math.sin(f * Math.PI) ** 2;
  const p = new THREE.Vector3(Math.sin(from + by * f) * r, a.y + (z.y - a.y) * f + over, Math.cos(from + by * f) * r);
  const ends = (1 - f) * lift(a.x, a.y, a.z) + f * lift(z.x, z.y, z.z);
  return p.setY(p.y + Math.max(0, lift(p.x, p.y, p.z) - ends));
};

/** How far from the island's middle the picture's middle goes, how low and how high. */
const [WIDE, LOW, HIGH] = [115, -45, 150];
/**
 * How far the picture goes for a hand that went so far to the right and up on the screen: as far, or at a limit to the
 * nearest place where its middle may be. So for each pixel of the hand it goes a pixel at most, and at the rim along it.
 * `floor`: no further down than so.
 */
const within = ({ at, yaw, pitch }: View, right: number, up: number, floor = -Infinity): [number, number] => {
  const [c, s, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
  // the middle over the ground, to the right and away from the eye
  const [a, b] = [at.x * c - at.z * s, -at.x * s - at.z * c];
  const radius = Math.max(WIDE, Math.hypot(a, b)) + 1e-6;
  const [low, high] = [Math.max(floor, Math.min(LOW - at.y, 0) / cp), Math.max(HIGH - at.y, 0) / cp];
  /** the nearest place to the hand, pulled so hard to the island's middle */
  const near = (pull: number): [number, number] => [(right - pull * a) / (1 + pull), Math.max(low, Math.min(high, (up - pull * b * sp) / (1 + pull * sp * sp)))];
  const inside = ([u, v]: [number, number]) => Math.hypot(a + u, b + v * sp) <= radius;
  if (inside(near(0))) return near(0);
  let [less, more] = [0, 1];
  while (!inside(near(more)) && more < 1e9) more *= 2;
  for (let i = 0; i < 40; i++) {
    const pull = (less + more) / 2;
    if (inside(near(pull))) more = pull;
    else less = pull;
  }
  return near(more);
};
/**
 * The picture goes with the hand, straight across the screen: `dx` and `dy` in the city's own measure, from where the hand
 * began. Never nearer, never tilted, and a function of the hand's place alone that has no leap in it. To the side and up
 * it goes over the ground (`lift`). Down it stops there; the steeper one looks down, the more a way down is one over the
 * city: then it goes on over the ground, and only what that lifts it is taken off the hand's way.
 */
export const across = (view: View, dx: number, dy: number): Pick<View, "at" | "held"> => {
  const { at: from, held, far, yaw, pitch } = view;
  const [c, s, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
  let [right, up] = within(view, -dx, dy);
  const on = (k: number) => new THREE.Vector3(from.x + c * right - s * sp * k, from.y + cp * k, from.z - s * right - c * sp * k);
  /** how high the middle has to be there, or the eye is in the ground */
  const least = (p: THREE.Vector3) => clear(p.x + s * cp * far, p.z + c * cp * far) - sp * far;
  /** so far down and it would be lifted, there to the side; less than nothing: it is, by so much */
  const free = () => from.y - least(on(0)) - held;
  if (up < 0) {
    // Where the ground can't fall away faster than the way down does, it simply stops there. Where it can, a ridge may
    // be passed: stopping before each would be a leap for the pixel beside which there is none.
    const soft = 1.6 * Math.max(0, 0.6 - (cp - SLOPE * sp));
    // It begins from what one sees, which may be lifted already.
    const first = from.y + Math.max(0, -free());
    let [k, most] = [0, 0];
    for (let step = 0.5; k < -up - 1e-9; ) {
      const next = Math.min(-up, k + step);
      // how much the ground would lift it, so far down
      const rose = Math.max(most, least(on(-next)) - (first - cp * next));
      if (rose <= soft * (-up - next) + 1e-6) [k, most] = [next, rose];
      else if ((step /= 2) < 0.001) break;
    }
    // held up before the rim is passed, it isn't let past it to the side either
    if (k < -up - 1e-9) [right, up] = within(view, -dx, dy, -k);
  }
  const at = on(up);
  const was = free();
  // Lifted, it is held where the hand has it now. Else only what went up is, as far as it was about to be lifted.
  const over = Math.max(0, at.y + Math.max(0, -was) - least(at));
  return { at, held: Math.min(over, Math.max(0, held + Math.min(0, cp * up), over - 2 * Math.max(0, was))) };
};
