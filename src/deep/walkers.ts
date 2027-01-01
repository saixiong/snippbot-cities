/**
 * How the six peoples are built, how they stand, sit, lie and work, and how each of them walks. Only sums:
 * nothing here draws. A pose is in the body's own lengths, so a gnome's feet are on the floor where a gnome's
 * legs end. `iso/person` of the Mesh pages knows one body, a human's; what it says can be put on ours with `fit`.
 *
 * Every point is [forward, to the right, up] from the floor under somebody.
 */
import type { Pose as Theirs } from "../figure/person";
import { clamp, mix, smooth } from "./base";
import type { People } from "./types";

export type V = [number, number, number];
const TAU = Math.PI * 2;

/** Lengths, where a human is 1.85 high. How big a people is in the city comes on top: `BODY` in `inside.ts`. */
export interface Build {
  folk: People;
  /** how high the hips are when one stands at ease, and how far they are behind the feet */
  hip: number;
  back: number;
  thigh: number;
  shin: number;
  /** from the floor to the ankle */
  ankle: number;
  /** the foot, from heel to toe, and half as wide; `HEEL` of it is behind the ankle */
  foot: number;
  sole: number;
  /** half as far as the feet, the hip joints and the shoulders are apart */
  track: number;
  hips: number;
  wide: number;
  spine: number;
  /** how far the back is bent forward, in radians */
  lean: number;
  /** how far the arms hang under the end of the back */
  drop: number;
  /** from there to the middle of the head: forward, up */
  neck: [number, number];
  /** half of the head: across, up, forward */
  head: V;
  upper: number;
  fore: number;
  /** half as wide as the belly, and how far it goes forward */
  belly: [number, number];
  /** how thick they are: arm, forearm, thigh, shin, hand */
  thick: [number, number, number, number, number];
}
export const HEEL = 0.28;

const BUILDS: Record<People, Build> = {
  // Bent, thin in the arms, with a head and feet meant for somebody bigger.
  goblin: {
    ...{ folk: "goblin", hip: 0.79, back: 0.13, thigh: 0.4, shin: 0.4 },
    ...{ ankle: 0.07, foot: 0.37, sole: 0.075, track: 0.14, hips: 0.09 },
    ...{ wide: 0.185, spine: 0.48, lean: 0.44, drop: 0.03 },
    ...{ neck: [0.17, 0.17], head: [0.255, 0.215, 0.235] },
    ...{ upper: 0.33, fore: 0.36, belly: [0.18, 0.18] },
    thick: [0.05, 0.044, 0.074, 0.052, 0.062],
  },
  // A barrel on two short legs.
  gnome: {
    ...{ folk: "gnome", hip: 0.52, back: 0, thigh: 0.24, shin: 0.235 },
    ...{ ankle: 0.075, foot: 0.27, sole: 0.075, track: 0.125, hips: 0.12 },
    ...{ wide: 0.235, spine: 0.5, lean: 0, drop: 0.07 },
    ...{ neck: [0.02, 0.25], head: [0.265, 0.245, 0.245] },
    ...{ upper: 0.27, fore: 0.27, belly: [0.285, 0.3] },
    thick: [0.075, 0.062, 0.1, 0.082, 0.064],
  },
  // All shoulders and arms; the head is an afterthought.
  troll: {
    ...{ folk: "troll", hip: 0.8, back: 0.13, thigh: 0.39, shin: 0.37 },
    ...{ ankle: 0.1, foot: 0.44, sole: 0.135, track: 0.22, hips: 0.17 },
    ...{ wide: 0.37, spine: 0.68, lean: 0.3, drop: 0.08 },
    ...{ neck: [0.24, 0.07], head: [0.165, 0.18, 0.175] },
    ...{ upper: 0.51, fore: 0.54, belly: [0.33, 0.31] },
    thick: [0.12, 0.132, 0.155, 0.135, 0.125],
  },
  // As straight as a post, with the chest out.
  orc: {
    ...{ folk: "orc", hip: 0.91, back: 0.02, thigh: 0.42, shin: 0.425 },
    ...{ ankle: 0.085, foot: 0.3, sole: 0.07, track: 0.13, hips: 0.1 },
    ...{ wide: 0.275, spine: 0.52, lean: 0.03, drop: 0.06 },
    ...{ neck: [0.05, 0.235], head: [0.172, 0.2, 0.185] },
    ...{ upper: 0.33, fore: 0.33, belly: [0.21, 0.18] },
    thick: [0.092, 0.078, 0.108, 0.088, 0.078],
  },
  human: {
    ...{ folk: "human", hip: 0.93, back: 0, thigh: 0.44, shin: 0.44 },
    ...{ ankle: 0.07, foot: 0.26, sole: 0.05, track: 0.09, hips: 0.085 },
    ...{ wide: 0.18, spine: 0.46, lean: 0.03, drop: 0.03 },
    ...{ neck: [0.03, 0.275], head: [0.15, 0.185, 0.165] },
    ...{ upper: 0.31, fore: 0.31, belly: [0.155, 0.13] },
    thick: [0.062, 0.05, 0.084, 0.064, 0.052],
  },
  // As wide as a door, and about as easy to push over.
  dwarf: {
    ...{ folk: "dwarf", hip: 0.6, back: 0, thigh: 0.275, shin: 0.27 },
    ...{ ankle: 0.08, foot: 0.29, sole: 0.08, track: 0.15, hips: 0.125 },
    ...{ wide: 0.3, spine: 0.5, lean: 0.04, drop: 0.07 },
    ...{ neck: [0.03, 0.235], head: [0.205, 0.215, 0.205] },
    ...{ upper: 0.29, fore: 0.29, belly: [0.28, 0.26] },
    thick: [0.092, 0.08, 0.112, 0.095, 0.074],
  },
};
/** The body of one of them. `fat`, `lean` and `wide` are what makes them somebody; 1, 0 and 1 is the plain one. */
export const buildOf = (
  folk: People,
  { fat = 1, lean = 0, wide = 1 } = {},
): Build => {
  const b = BUILDS[folk];
  const [t, s] = [Math.sqrt(fat), b.belly];
  return {
    ...{ ...b, lean: b.lean + lean, back: b.back + lean * 0.2 },
    wide: b.wide * wide * mix(1, fat, 0.35),
    belly: [s[0] * fat, s[1] * fat],
    thick: b.thick.map((x) => x * t) as Build["thick"],
  };
};
export const legOf = (b: Build) => b.thigh + b.shin;
export const armOf = (b: Build) => b.upper + b.fore;

/** Where the body is. */
export interface Pose {
  hip: V;
  chest: V;
  head: V;
  /** left, right */
  hands: [V, V];
  /** the ankles */
  feet: [V, V];
  /** how far each foot is tipped, in radians: above 0 the heel is up, below 0 the toes are */
  tip: [number, number];
  /** how far the left shoulder is ahead of the right one */
  twist: number;
  /** how far the left hip is ahead of the right one */
  hips: number;
  /** how far the elbows point away from the body */
  elbows: number;
  /** how far the head looks down, in radians, and how far body and head tip to the right */
  nod: number;
  roll: number;
  /** the way what is held points: 0 is forward, a quarter turn is up */
  tool: [number, number];
  /** 1 with the eyes shut */
  shut: number;
  /** it is a pose of this file, and not one of the Mesh pages */
  own: true;
}
/** What is done standing, and what is done sitting or lying. */
export type Stands =
  | "stand"
  | "idle"
  | "scratch"
  | "akimbo"
  | "talk"
  | "laugh"
  | "wave"
  | "point"
  | "drink"
  | "give"
  | "take"
  | "heave"
  | "hammer"
  | "pick"
  | "swing"
  | "stoke"
  | "stir"
  | "crank"
  | "polish"
  | "grind"
  | "drum"
  | "pull"
  | "gong"
  | "peer"
  | "write"
  | "wash"
  | "weave"
  | "warm"
  | "pluck"
  | "admire"
  // out in the streets
  | "shovel"
  | "brush"
  | "hawk"
  | "argue";
export type Sits = "lounge" | "tankard" | "eat" | "tinker" | "doze" | "chuckle";
export type Lies = "sleep" | "sway" | "soak";
export type Act = Stands | Sits | Lies;

const mixV = (a: V, b: V, t: number): V => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
];
export const blend = (a: Pose, b: Pose, t: number): Pose => {
  const two = (p: [number, number], q: [number, number]): [number, number] => [
    mix(p[0], q[0], t),
    mix(p[1], q[1], t),
  ];
  return {
    ...{ hip: mixV(a.hip, b.hip, t), chest: mixV(a.chest, b.chest, t) },
    head: mixV(a.head, b.head, t),
    hands: [mixV(a.hands[0], b.hands[0], t), mixV(a.hands[1], b.hands[1], t)],
    feet: [mixV(a.feet[0], b.feet[0], t), mixV(a.feet[1], b.feet[1], t)],
    tip: two(a.tip, b.tip),
    tool: two(a.tool, b.tool),
    twist: mix(a.twist, b.twist, t),
    hips: mix(a.hips, b.hips, t),
    elbows: mix(a.elbows, b.elbows, t),
    nod: mix(a.nod, b.nod, t),
    roll: mix(a.roll, b.roll, t),
    shut: mix(a.shut, b.shut, t),
    own: true,
  };
};

/** How high the ankle is when the lowest part of the foot is `over` the floor. */
export const footing = (b: Build, tip: number, over = 0) => {
  const [s, c] = [Math.sin(tip), Math.cos(tip)];
  const out = tip > 0 ? b.foot * (1 - HEEL) : -b.foot * HEEL;
  return over + out * s + b.ankle * c;
};
/** The lowest point of a foot in a pose, over the floor. */
export const lowest = (b: Build, p: Pose, i: 0 | 1) =>
  p.feet[i][2] - footing(b, p.tip[i]);
/** Where the ankle is when a flat foot at `x` rolls over its toe or its heel, and the rest of it stays put. */
const rolled = (b: Build, x: number, tip: number): [number, number] => {
  const out = tip > 0 ? b.foot * (1 - HEEL) : -b.foot * HEEL;
  return [
    x + out - (out * Math.cos(tip) - b.ankle * Math.sin(tip)),
    footing(b, tip),
  ];
};

const add = (a: V, b: V, k = 1): V => [
  a[0] + b[0] * k,
  a[1] + b[1] * k,
  a[2] + b[2] * k,
];
/** The shoulder, 0 is the left one. */
export const shoulder = (b: Build, p: Pose, i: 0 | 1): V => {
  const side = i ? 1 : -1;
  const d = add(p.chest, p.hip, -1);
  const l = Math.hypot(...d) || 1;
  return [
    p.chest[0] - side * p.twist - (d[0] / l) * b.drop,
    p.chest[1] + side * b.wide - (d[1] / l) * b.drop,
    p.chest[2] - side * p.roll * b.wide - (d[2] / l) * b.drop,
  ];
};
/** The joint between two ends, bent towards `way`. */
const joint = (a: V, c: V, l0: number, l1: number, way: V): V => {
  const d = add(c, a, -1);
  const len = Math.max(0.001, Math.hypot(...d));
  const along = clamp(
    (len * len + l0 * l0 - l1 * l1) / (2 * len),
    0,
    Math.min(l0, len),
  );
  const out = len >= l0 + l1 ? 0 : Math.sqrt(Math.max(0, l0 * l0 - along ** 2));
  const k = (way[0] * d[0] + way[1] * d[1] + way[2] * d[2]) / (len * len);
  const w = add(way, d, -k);
  const wl = Math.hypot(...w) || 1;
  const at = len >= l0 + l1 ? l0 / (l0 + l1) : along / len;
  return add(add(a, d, at), w, out / wl);
};
/** Every joint of one side: shoulder, elbow, hand; hip, knee, ankle. Elbows go back and out, knees forward. */
export function limbs(
  b: Build,
  p: Pose,
  i: 0 | 1,
): { arm: [V, V, V]; leg: [V, V, V] } {
  const side = i ? 1 : -1;
  const s = shoulder(b, p, i);
  const r = add(p.hands[i], s, -1);
  const far = Math.hypot(...r);
  // Nobody's arm grows because the shelf is high.
  const most = armOf(b) * 0.985;
  const hand = far > most ? add(s, r, most / far) : p.hands[i];
  const elbow = joint(s, hand, b.upper, b.fore, [
    r[2] - 0.12,
    side * p.elbows * Math.hypot(r[0], r[2]),
    -r[0] - 0.05,
  ]);
  const hip: V = [p.hip[0] - side * p.hips, p.hip[1] + side * b.hips, p.hip[2]];
  const foot = p.feet[i];
  const knee = joint(hip, foot, b.thigh, b.shin, [
    hip[2] - foot[2] + 0.02,
    side * 0.12,
    foot[0] - hip[0] + 0.02,
  ]);
  return { arm: [s, elbow, hand], leg: [hip, knee, foot] };
}

// ── standing, sitting, lying ─────────────────────────────────────────
/** What one needs to know of the thing before somebody, in their own lengths. */
export interface About {
  /** how high it is where one works at it, and how far off that is */
  high?: number;
  far?: number;
  /** how high the seat is, or the bed */
  seat?: number;
}
/** A body on its feet. `down` is how far it goes into its knees, `lean` how much more it bends forward. */
function bent(
  b: Build,
  {
    lean = 0,
    down = 0,
    side = 0,
    twist = 0,
    nod = 0,
    breath = 0,
    step = 0,
  }: Partial<
    Record<
      "lean" | "down" | "side" | "twist" | "nod" | "breath" | "step",
      number
    >
  >,
): Pose {
  const a = b.lean + lean;
  // Whoever bends forward puts the hips back, or they would fall on their nose.
  const hip: V = [-b.back - Math.max(0, lean) * b.spine * 0.45, side, b.hip];
  hip[2] -= down;
  const chest: V = [
    hip[0] + Math.sin(a) * b.spine,
    side * 1.2,
    hip[2] + Math.cos(a) * b.spine + breath,
  ];
  const [f, u] = b.neck;
  const [s, c] = [Math.sin(lean * 0.7), Math.cos(lean * 0.7)];
  const at = b.belly[0] + b.thick[4];
  const low = armOf(b) * 0.93;
  const p: Pose = {
    ...{ hip, chest, nod, twist, hips: 0, elbows: 0.35, roll: 0, shut: 0 },
    head: [chest[0] + f * c + u * s, side, chest[2] + u * c - f * s],
    hands: [
      [0, 0, 0],
      [0, 0, 0],
    ],
    feet: [
      [step + 0.02, -b.track, b.ankle],
      [-step - 0.02, b.track, b.ankle],
    ],
    ...{ tip: [0, 0], tool: [0, 0], own: true },
  };
  for (const i of [0, 1] as const) {
    const k = i ? 1 : -1;
    const from = shoulder(b, p, i);
    const y = Math.max(b.wide + 0.05, at) + 0.01;
    p.hands[i] = [
      from[0] + low * 0.14,
      k * y + side,
      Math.max(b.thick[4] + 0.05, from[2] - low * 0.97),
    ];
  }
  return p;
}
/** On a seat: the feet on the floor, or in the air when the legs end before it. */
function seated(b: Build, seat: number, lean: number, t: number): Pose {
  const p = bent(b, {});
  const H = seat + b.thick[2] + 0.03;
  const leg = legOf(b);
  const hang = H - b.shin * 0.97;
  const a = b.lean * 0.5 + lean;
  p.hip = [0, 0, H];
  p.chest = [Math.sin(a) * b.spine, 0, H + Math.cos(a) * b.spine];
  p.head = [
    p.chest[0] + b.neck[0] * 0.8 + Math.sin(lean) * b.neck[1],
    0,
    p.chest[2] + b.neck[1],
  ];
  for (const i of [0, 1] as const) {
    const side = i ? 1 : -1;
    const y = side * (b.track + 0.03);
    if (hang > b.ankle + 0.015) {
      // Too short for this chair: they dangle, and swing a little.
      const by = Math.sin(t * 2.1 + i * 2.6) * 0.09 * b.shin;
      p.feet[i] = [b.thigh * 0.97 + by, y, hang + Math.abs(by) * 0.1];
      p.tip[i] = 0.2;
      continue;
    }
    const down = H - b.ankle;
    const most = Math.sqrt(Math.max(0.01, (leg * 0.95) ** 2 - down * down));
    p.feet[i] = [
      Math.min(most, b.thigh * 1.02 + (i ? -0.04 : 0.05)),
      y,
      b.ankle,
    ];
  }
  return p;
}
/** On the back. The head is behind, where the pillow is, and the toes look up. */
function lying(b: Build, y: number, sag: number): Pose {
  const p = bent(b, {});
  const back = b.belly[1] * 0.55;
  const at = (x: number) => y + back + sag * x * x;
  const leg = legOf(b) * 0.97;
  // The middle of the body is over the middle of the bed.
  const mid = (leg - b.spine - b.neck[1]) / 2 - 0.02;
  const hip = -mid;
  p.hip = [hip, 0, at(hip)];
  p.chest = [hip - b.spine, 0, at(hip - b.spine) + 0.03];
  const x = p.chest[0] - b.neck[1] * 0.95;
  p.head = [x, 0, at(x) + b.neck[0] * 0.5 + 0.07];
  for (const i of [0, 1] as const) {
    const side = i ? 1 : -1;
    p.feet[i] = [hip + leg, side * b.track * 0.8, at(hip + leg) - back * 0.2];
    p.tip[i] = -1.35;
  }
  p.nod = -1.35;
  return p;
}
const swing = (t: number, p = 0) => Math.sin(t + p);

/** What somebody is busy with, `t` seconds into it. */
export function poseOf(b: Build, act: Act, t: number, o: About = {}): Pose {
  const R = armOf(b);
  const breath = swing(t * 1.9) * 0.008;
  const high = o.high ?? b.hip + b.spine * 0.3;
  const far = o.far ?? R * 0.8;
  const slow = swing(t * 0.7);
  const stand = (m: Parameters<typeof bent>[1] = {}) =>
    bent(b, { breath, side: slow * 0.012, ...m });
  /** Puts a hand somewhere, but never into one's own belly. */
  const hold = (p: Pose, i: 0 | 1, x: number, y: number, z: number) => {
    const f = clamp(
      (z - p.hip[2]) / Math.max(0.1, p.chest[2] - p.hip[2]),
      0,
      1,
    );
    const mid = mix(p.hip[0], p.chest[0], f);
    const [w, d] = b.belly;
    const in_ = Math.abs(y) < w && z > p.hip[2] - 0.15 && z < p.head[2] - 0.1;
    const least = mid + d * Math.sqrt(Math.max(0, 1 - (y / w) ** 2)) * 0.9;
    p.hands[i] = [in_ ? Math.max(x, least + b.thick[4]) : x, y, z];
    return p;
  };
  /** From the shoulder, as parts of the arm's length. */
  const arm = (p: Pose, i: 0 | 1, x: number, out: number, up: number) => {
    const s = shoulder(b, p, i);
    const side = i ? 1 : -1;
    return hold(p, i, s[0] + x * R, s[1] + side * out * R, s[2] + up * R);
  };
  const upTo = (p: Pose) => Math.min(far, p.chest[0] + R * 0.86);

  switch (act) {
    case "idle": {
      const p = stand({ side: slow * 0.03, nod: swing(t * 0.43) * 0.06 });
      p.roll = slow * 0.04;
      return p;
    }
    case "scratch": {
      const p = stand({ nod: 0.12 });
      const [w, h] = b.head;
      return hold(
        p,
        1,
        p.head[0] - 0.02,
        w * 1.05,
        p.head[2] + h * 0.5 + swing(t * 13) * 0.025 * smooth(-0.2, 0.4, slow),
      );
    }
    case "akimbo": {
      const p = stand({ nod: -0.04 });
      for (const i of [0, 1] as const)
        hold(
          p,
          i,
          p.hip[0] + 0.05,
          (i ? 1 : -1) * (b.belly[0] + 0.03),
          b.hip + 0.06,
        );
      p.elbows = 1.6;
      // One foot says what the mouth doesn't.
      p.tip[1] =
        -Math.max(0, swing(t * 6)) * 0.22 * smooth(0, 0.5, swing(t * 0.8));
      p.feet[1][2] = footing(b, p.tip[1]);
      return p;
    }
    case "talk": {
      const p = stand({
        twist: swing(t * 1.3) * 0.03,
        nod: swing(t * 2.9) * 0.05,
      });
      arm(p, 0, 0.45, 0.02, -0.5 + swing(t * 3.1) * 0.1);
      return arm(p, 1, 0.52, 0.12, -0.28 + swing(t * 4.2) * 0.15);
    }
    case "laugh": {
      // Bent back with a hand on the belly, and all of it shakes.
      const roar = smooth(-0.5, 0.3, swing(t * 1.1));
      const ha = Math.abs(swing(t * 11)) * 0.022 * roar;
      const p = stand({
        ...{ lean: mix(0.16, -0.2, roar), nod: mix(0.15, -0.42, roar) },
        breath: ha,
      });
      p.head[2] += ha;
      hold(p, 0, p.hip[0] + b.belly[1], -0.05, b.hip + b.spine * 0.4 + ha);
      if (roar > 0.5)
        return hold(p, 1, p.hip[0] + b.belly[1], 0.1, b.hip + b.spine * 0.3);
      return arm(p, 1, 0.3, 0.1, -0.75 + ha * 4);
    }
    case "wave":
      return arm(stand(), 1, 0.2, 0.2 + swing(t * 7) * 0.14, 0.82);
    case "point":
      return arm(
        stand({ twist: -0.04 }),
        1,
        0.84,
        0.05,
        0.12 + swing(t * 2) * 0.05,
      );
    case "drink": {
      const sip = Math.max(0, swing(t * 0.9)) ** 3;
      const p = stand({ nod: -sip * 0.25 });
      p.tool = [0, 1.57 + sip * 0.7];
      const at = p.head[0] + b.head[2] + 0.09;
      return hold(
        p,
        1,
        mix(p.chest[0] + R * 0.42, at, sip),
        mix(b.wide * 0.8, 0.02, sip),
        mix(p.chest[2] - R * 0.35, p.head[2] - b.head[1] * 0.62, sip),
      );
    }
    case "give": {
      const p = stand({ lean: 0.06, nod: 0.05 });
      return arm(p, 1, 0.78, -0.1, -0.3 + swing(t * 2) * 0.03);
    }
    case "take": {
      const p = stand({
        lean: 0.06,
        nod: clamp((p0(b) - high) * 0.5, -0.4, 0.4),
      });
      const x = upTo(p);
      hold(p, 0, x, -b.wide * 0.8, high + swing(t * 2.2) * 0.05);
      return hold(p, 1, x, b.wide * 0.8, high - swing(t * 2.2) * 0.05);
    }
    case "heave": {
      // Down to it, a grip, and up again.
      const up = smooth(-0.6, 0.7, swing(t * 1.4));
      const p = stand({
        lean: mix(0.75, 0.05, up),
        down: mix(b.hip * 0.3, 0.02, up),
      });
      p.nod = mix(0.4, 0, up);
      const z = mix(Math.max(0.2, high * 0.5), p.hip[2] + b.spine * 0.3, up);
      hold(p, 0, p.chest[0] + 0.2, -b.belly[0] * 0.95, z);
      return hold(p, 1, p.chest[0] + 0.2, b.belly[0] * 0.95, z);
    }
    case "hammer": {
      // Slow up, quick down, and a rest on the iron.
      const u = (t * 0.95) % 1;
      const up =
        u < 0.55 ? smooth(0, 0.5, u) : 1 - clamp((u - 0.55) / 0.11) ** 2;
      const p = stand({
        lean: mix(0.22, -0.04, up),
        twist: mix(-0.03, 0.07, up),
        step: 0.09,
      });
      p.nod = 0.25;
      const x = upTo(p);
      hold(p, 0, Math.min(x, p.chest[0] + R * 0.6), -0.1, high + 0.1);
      const down: V = [
        Math.min(x - 0.26, p.chest[0] + R * 0.5),
        0.1,
        high + 0.12,
      ];
      const top = add(shoulder(b, p, 1), [R * 0.12, R * 0.2, R * 0.52]);
      const at = mixV(down, top, up);
      p.tool = [0.05, mix(-0.12, 2.1, up)];
      return hold(p, 1, ...at);
    }
    case "pick": {
      // Both hands, from over the head to the heap.
      const u = (t * 0.6) % 1;
      const up =
        u < 0.6 ? smooth(0, 0.52, u) : 1 - clamp((u - 0.6) / 0.12) ** 2;
      const p = stand({
        lean: mix(0.55, -0.12, up),
        down: mix(0.1, 0, up) * b.hip,
        step: 0.14,
      });
      p.nod = mix(0.4, 0.05, up);
      const s = p.chest;
      const x = mix(s[0] + R * 0.6, p.head[0] + 0.1, up);
      const z = mix(Math.max(0.35, high), p.head[2] + R * 0.25, up);
      p.tool = [0, mix(-0.35, 2.2, up)];
      hold(
        p,
        0,
        x - 0.14 * Math.cos(p.tool[1]),
        -0.05,
        z - 0.14 * Math.sin(p.tool[1]),
      );
      return hold(p, 1, x, 0.05, z);
    }
    case "swing": {
      // Somebody shows an empty suit of armour what they think of it.
      const u = (t * 0.7) % 1;
      const up = u < 0.6 ? smooth(0, 0.5, u) : 1 - clamp((u - 0.6) / 0.14) ** 2;
      const p = stand({ twist: mix(-0.07, 0.09, up), step: 0.16, down: 0.04 });
      arm(p, 0, 0.35, 0.1, -0.35);
      p.tool = [0, mix(0.1, 1.9, up)];
      return arm(
        p,
        1,
        mix(0.62, 0.05, up),
        mix(-0.12, 0.25, up),
        mix(-0.2, 0.5, up),
      );
    }
    case "stoke": {
      const push = smooth(-0.8, 0.8, swing(t * 2.4));
      const p = stand({
        lean: mix(0.22, 0.42, push),
        down: b.hip * 0.07,
        step: 0.13,
      });
      p.nod = 0.2;
      const x = p.chest[0] + mix(R * 0.28, R * 0.62, push);
      const z = Math.max(high + 0.12, p.hip[2] - 0.05);
      p.tool = [0, -0.22];
      hold(p, 0, x + 0.05, -0.02, z);
      return hold(p, 1, x - 0.24, 0.12, z + 0.08);
    }
    case "stir": {
      const a = t * 2.6;
      const p = stand({ lean: 0.14, twist: swing(a) * 0.03 });
      p.nod = 0.3;
      p.tool = [0, -1.35 + Math.cos(a) * 0.16];
      const x = Math.min(far, p.chest[0] + R * 0.55) + Math.cos(a) * 0.06;
      const z = Math.max(high + 0.3, p.hip[2] + 0.04);
      hold(p, 0, x - 0.03, -0.04 + swing(a) * 0.07, z + 0.13);
      return hold(p, 1, x, 0.04 + swing(a) * 0.07, z);
    }
    case "crank": {
      const a = t * 3;
      const p = stand({
        lean: 0.1 + Math.cos(a) * 0.07,
        down: 0.03 + swing(a) * 0.03,
        step: 0.1,
      });
      const x = Math.min(far, p.chest[0] + R * 0.6);
      const z = Math.min(high, p.chest[2] - 0.05);
      const r = R * 0.2;
      hold(p, 0, x + Math.cos(a) * r, -0.1, z - swing(a) * r);
      return hold(p, 1, x + Math.cos(a) * r, 0.12, z - swing(a) * r);
    }
    case "polish": {
      const a = t * 5;
      const p = stand({ lean: 0.1 });
      p.nod = clamp((p0(b) - high) * 0.4, -0.25, 0.35);
      const x = Math.min(far, p.chest[0] + R * 0.72);
      const z = clamp(high, p.hip[2], p.head[2] + 0.1) + swing(t * 0.8) * 0.1;
      hold(p, 0, x - 0.02, -b.wide * 0.9, z - 0.05);
      return hold(p, 1, x, 0.08 + Math.cos(a) * 0.09, z + swing(a) * 0.08);
    }
    case "grind": {
      const p = stand({ lean: 0.2 + swing(t * 1.6) * 0.04, step: 0.08 });
      p.nod = 0.3;
      const x = Math.min(far, p.chest[0] + R * 0.62);
      const shake = swing(t * 31) * 0.006;
      p.tool = [0, -0.1];
      hold(p, 0, x + 0.06, -0.1, high + shake);
      return hold(
        p,
        1,
        x - 0.1 + swing(t * 1.6) * 0.04,
        0.1,
        high + 0.04 + shake,
      );
    }
    case "drum": {
      const p = stand({ lean: 0.12, down: Math.abs(swing(t * 4.7)) * 0.025 });
      p.nod = 0.1 + swing(t * 9.4) * 0.07;
      for (const i of [0, 1] as const) {
        const up = Math.max(0, swing(t * 9.4, i * Math.PI));
        const x = Math.min(far - 0.18, p.chest[0] + R * 0.5);
        hold(p, i, x, (i ? 1 : -1) * 0.17, high + 0.14 + up * 0.26);
        p.tool[i] = -0.15 + up * 0.9;
      }
      return p;
    }
    case "pull": {
      const down = smooth(-0.7, 0.7, swing(t * 1.7));
      const p = stand({ lean: down * 0.2, down: down * b.hip * 0.09 });
      p.nod = mix(-0.35, 0, down);
      const z = mix(p.head[2] + R * 0.42, p.chest[2] - 0.05, down);
      const x = p.head[0] + b.head[2] + 0.12;
      hold(p, 0, x, -0.03, z + 0.1);
      return hold(p, 1, x, 0.03, z);
    }
    case "gong": {
      const u = (t * 0.32) % 1;
      const back =
        u < 0.75 ? smooth(0.1, 0.65, u) : 1 - clamp((u - 0.75) / 0.06) ** 2;
      const p = stand({ twist: mix(-0.06, 0.1, back), step: 0.12 });
      p.tool = [0, mix(0.35, 1.5, back)];
      const z = Math.min(high, p.chest[2] + 0.1) - 0.15;
      return hold(
        p,
        1,
        mix(p.chest[0] + R * 0.6, p.chest[0] - 0.05, back),
        mix(0.05, b.wide + 0.16, back),
        z,
      );
    }
    case "peer": {
      const p = stand({
        lean: 0.22,
        down: clamp(b.hip * 0.04 + p0(b) - high, 0, b.hip * 0.18),
      });
      p.nod = -0.12;
      p.twist = swing(t * 0.5) * 0.03;
      const z = p.head[2] - 0.02;
      hold(p, 0, p.head[0] + b.head[2] + 0.2, -0.05, z);
      return hold(p, 1, p.head[0] + b.head[2] + 0.07, 0.05, z - 0.02);
    }
    case "write": {
      const p = stand({ nod: -0.05 });
      const x = Math.min(far, p.chest[0] + R * 0.8);
      const z = Math.min(high, p.chest[2] + R * 0.4);
      p.tool = [0, 0.7];
      return hold(
        p,
        1,
        x,
        0.1 + swing(t * 0.9) * 0.16,
        z + swing(t * 6.3) * 0.03,
      );
    }
    case "wash": {
      const p = stand({ lean: 0.3 });
      p.nod = 0.35;
      const x = Math.min(far, p.chest[0] + R * 0.55);
      hold(p, 0, x + swing(t * 8) * 0.03, -0.05, high + 0.06);
      return hold(p, 1, x - swing(t * 8) * 0.03, 0.05, high + 0.08);
    }
    case "weave": {
      const go = swing(t * 2);
      const p = stand({ lean: 0.1, twist: go * 0.05, side: go * 0.02 });
      const x = Math.min(far, p.chest[0] + R * 0.7);
      hold(p, 0, x, -0.22 + go * 0.1, high + Math.max(0, go) * 0.1);
      return hold(p, 1, x, 0.22 + go * 0.1, high + Math.max(0, -go) * 0.1);
    }
    case "warm": {
      const p = stand({ lean: 0.06 });
      const rub = smooth(0.2, 0.6, swing(t * 0.6));
      for (const i of [0, 1] as const) {
        const side = i ? 1 : -1;
        const y = mix(0.62, 0.12, rub) * side * b.wide;
        const by = rub * swing(t * 9) * 0.035 * side;
        hold(p, i, p.chest[0] + R * 0.62 + by, y, p.chest[2] - R * 0.42);
      }
      return p;
    }
    case "pluck": {
      const p = stand({ lean: 0.62, down: b.hip * 0.2, step: 0.08 });
      p.nod = 0.25;
      const z = Math.max(0.12, Math.min(high, p.chest[2] - 0.2));
      const x = Math.min(far + 0.1, p.chest[0] + R * 0.6);
      for (const i of [0, 1] as const)
        hold(
          p,
          i,
          x,
          (i ? 1 : -1) * 0.14,
          z + Math.max(0, swing(t * 2.6, i * Math.PI)) * 0.2,
        );
      return p;
    }
    case "admire": {
      // Hands behind the back, on the toes now and then.
      const on = smooth(0.55, 0.95, swing(t * 0.8)) * 0.3;
      const p = stand({ nod: -0.12 });
      const up = footing(b, on) - b.ankle;
      for (const v of [p.hip, p.chest, p.head]) v[2] += up;
      for (const i of [0, 1] as const) {
        p.tip[i] = on;
        const [x, z] = rolled(b, p.feet[i][0], on);
        p.feet[i] = [x, p.feet[i][1], z];
        p.hands[i] = [
          p.hip[0] - b.belly[1] - 0.06,
          (i ? 1 : -1) * 0.06,
          p.hip[2] + 0.1,
        ];
      }
      p.elbows = 1.2;
      return p;
    }
    case "shovel": {
      // Into the heap, up, and over into whatever stands beside it.
      const u = (t * 0.42) % 1;
      const low = 1 - smooth(0.12, 0.4, u) + smooth(0.85, 1, u);
      const out = smooth(0.38, 0.55, u) * (1 - smooth(0.62, 0.85, u));
      const p = stand({
        ...{ lean: mix(0.1, 0.5, low), down: low * b.hip * 0.14 },
        ...{ step: 0.13, twist: -out * 0.09 },
      });
      p.nod = 0.25 * low;
      const x = p.chest[0] + R * 0.45;
      const z = mix(p.hip[2] + 0.2, p.hip[2] - 0.12, low);
      p.tool = [0, mix(0.32, -0.75, low)];
      hold(p, 0, x + 0.12, -0.05 - out * 0.3, z);
      return hold(p, 1, x - 0.2, 0.12 - out * 0.3, z + 0.1);
    }
    case "brush": {
      // Up the flue and down again; what comes out stays in the hair.
      const up = smooth(-0.7, 0.7, swing(t * 3.2));
      const p = stand({ lean: -0.04, step: 0.1, down: (1 - up) * 0.05 });
      p.nod = -0.5;
      p.tool = [0, 1.36];
      const x = p.head[0] + b.head[2] + 0.12;
      const z = mix(p.chest[2] - 0.05, p.head[2] + R * 0.25, up);
      hold(p, 0, x + 0.03, -0.04, z + 0.16);
      return hold(p, 1, x, 0.04, z);
    }
    case "hawk": {
      // One hand by the mouth, and the other shows what there is.
      const p = stand({ lean: 0.08, twist: swing(t * 0.9) * 0.05 });
      p.nod = -0.12;
      const loud = smooth(-0.2, 0.3, swing(t * 1.3));
      hold(
        ...([p, 0] as const),
        p.head[0] + b.head[2] * mix(1.9, 1.1, loud),
        mix(-b.wide * 1.4, -b.head[0] * 0.8, loud),
        mix(p.chest[2] - R * 0.4, p.head[2] - b.head[1] * 0.4, loud),
      );
      return arm(p, 1, 0.5, 0.42 + swing(t * 1.7) * 0.3, -0.12);
    }
    case "argue": {
      // Arms up, a step forward, and a finger that counts.
      const mad = smooth(-0.1, 0.5, swing(t * 0.8));
      const p = stand({
        ...{ lean: mix(0.02, 0.2, mad), twist: swing(t * 2.1) * 0.04 },
        nod: swing(t * 6) * 0.06 * mad,
      });
      arm(
        p,
        0,
        mix(0.35, 0.3, mad),
        mix(0.1, 0.55, mad),
        mix(-0.6, 0.1 + swing(t * 7) * 0.12, mad),
      );
      return arm(
        p,
        1,
        0.6,
        mix(0.1, 0.3, mad),
        mix(-0.35 + swing(t * 5) * 0.12, 0.15 - swing(t * 7) * 0.12, mad),
      );
    }
    // ── off their feet ──
    case "lounge":
    case "chuckle":
    case "doze":
    case "tankard":
    case "eat":
    case "tinker": {
      const seat = o.seat ?? 0.5;
      const at = {
        lounge: -0.1,
        chuckle: -0.05,
        doze: 0.02,
        tankard: 0,
        eat: 0.14,
        tinker: 0.16,
      }[act];
      const p = seated(b, seat, at, t);
      p.chest[2] += breath;
      p.head[2] += breath;
      const knee = p.hip[2] + b.thick[2] + b.thick[4] * 0.6;
      for (const i of [0, 1] as const)
        hold(p, i, b.thigh * 0.62, (i ? 1 : -1) * (b.hips + 0.05), knee);
      const top = Math.max(o.high ?? 0, knee) + 0.04;
      const before = p.chest[0] + Math.min(R * 0.7, b.belly[1] + 0.26);
      if (act === "doze") {
        // The head sinks, and comes up with a start.
        const u = (t * 0.17) % 1;
        const sunk = smooth(0, 0.8, u) * (1 - smooth(0.93, 0.97, u));
        p.nod = 0.1 + sunk * 0.55;
        p.head[0] += sunk * 0.07;
        p.head[2] -= sunk * 0.05;
        p.shut = 1 - smooth(0.93, 0.95, u);
        hold(p, 0, p.hip[0] + b.belly[1], -0.05, p.hip[2] + b.spine * 0.3);
        hold(p, 1, p.hip[0] + b.belly[1], 0.05, p.hip[2] + b.spine * 0.33);
      } else if (act === "chuckle") {
        const ha = Math.abs(swing(t * 10)) * 0.02;
        p.nod = -0.25;
        p.chest[2] += ha;
        p.head[2] += ha * 1.4;
        arm(p, 1, 0.35, 0.15, -0.35 + ha * 3);
      } else if (act === "tankard") {
        const sip = Math.max(0, swing(t * 0.8)) ** 3;
        p.nod = -sip * 0.3;
        p.tool = [0, 1.57 + sip * 0.7];
        const x = p.head[0] + b.head[2] + 0.08;
        hold(
          p,
          1,
          mix(before, x, sip),
          mix(0.14, 0.02, sip),
          mix(top + 0.06, p.head[2] - b.head[1] * 0.62, sip),
        );
      } else if (act === "eat") {
        const up = Math.max(0, swing(t * 1.7)) ** 2;
        p.nod = 0.18 - up * 0.1;
        hold(p, 0, before, -0.15, top);
        const x = p.head[0] + b.head[2] + 0.05;
        hold(
          p,
          1,
          mix(before, x, up),
          mix(0.1, 0.01, up),
          mix(top, p.head[2] - b.head[1] * 0.6, up),
        );
      } else if (act === "tinker") {
        p.nod = 0.32;
        hold(p, 0, before, -0.1, top);
        hold(
          p,
          1,
          before + swing(t * 3.1) * 0.03,
          0.06 + swing(t * 4.3) * 0.05,
          top + 0.05,
        );
        p.tool = [0, -0.6];
      } else p.nod = slow * 0.05;
      return p;
    }
    case "sleep":
    case "sway": {
      const p = lying(b, o.seat ?? 0.45, act === "sway" ? 0.3 : 0);
      const up = swing(t * 1.1) * 0.014;
      p.chest[2] += up;
      p.shut = 1;
      p.elbows = 1;
      const on = p.hip[2] + b.belly[1] + b.thick[4] * 0.6 + up;
      const x = p.hip[0] - b.spine * 0.22;
      p.hands = [
        [x, -b.belly[0] * 0.35, on],
        [x - 0.06, b.belly[0] * 0.35, on + 0.01],
      ];
      return p;
    }
    case "soak": {
      const p = seated(b, (o.seat ?? 0.05) - b.thick[2] * 0.2, -0.22, t);
      // All of them is in the tub, toes too, and the hands are on its rim.
      const wide = (o.far ?? 0.85) * 0.8;
      const x = -Math.max(0, Math.min(b.spine * 0.5, wide - b.belly[1]));
      const toes = wide - b.foot * (1 - HEEL) * 0.9;
      for (const v of [p.hip, p.chest, p.head]) v[0] += x;
      for (const i of [0, 1] as const) {
        p.feet[i] = [
          Math.min(b.thigh * 0.62, toes),
          (i ? 1 : -1) * Math.min(b.track, 0.13),
          p.hip[2],
        ];
        p.tip[i] = -0.5;
        p.hands[i] = [
          p.chest[0] + R * 0.25,
          (i ? 1 : -1) * Math.min(wide * 1.12, b.wide + R * 0.6),
          Math.max(o.high ?? 0, p.hip[2] + 0.1) + b.thick[4] * 0.6,
        ];
      }
      p.nod = -0.2 + slow * 0.05;
      p.elbows = 0.6;
      p.shut = Number(swing(t * 0.31) > 0.2);
      return p;
    }
    default:
      return stand();
  }
}
/** How high the chest is of somebody who stands. */
const p0 = (b: Build) => b.hip + Math.cos(b.lean) * b.spine;

// ── walking ──────────────────────────────────────────────────────────
interface Step {
  /** the way covered in two steps, and how much of it a second, in their own lengths */
  stride: number;
  pace: number;
  /** the part of a cycle a foot is on the floor */
  duty: number;
  /** how high a foot comes, and how the body goes up and down, from side to side, and rolls */
  lift: number;
  bob: number;
  sway: number;
  roll: number;
  lean: number;
  /** how far the arms swing, how much they are bent, and how far ahead of the body they are */
  arms: number;
  bend: number;
  fore: number;
  /** how far the heel is up as the foot leaves, and the toe as it lands */
  off: number;
  land: number;
  /** how deep one goes into the knees */
  knees: number;
}
export const STEPS: Record<People, Step> = {
  // Quick and short, on the toes, with the hands before the belly: somebody may be after them.
  goblin: {
    ...{ stride: 0.74, pace: 1.24, duty: 0.52, lift: 0.1, bob: 0.04 },
    ...{ sway: 0.012, roll: 0.03, lean: 0.1, arms: 0.42, bend: 1.25 },
    ...{ fore: 0.2, off: 0.75, land: -0.08, knees: 0.94 },
  },
  // Upright, and from one foot to the other, like a bottle that nearly falls.
  gnome: {
    ...{ stride: 0.5, pace: 0.72, duty: 0.62, lift: 0.045, bob: 0.018 },
    ...{ sway: 0.05, roll: 0.17, lean: -0.02, arms: 0.5, bend: 0.35 },
    ...{ fore: 0.05, off: 0.4, land: -0.2, knees: 0.995 },
  },
  // One leg, the shoulder over it, then the other one. The hands are nearly on the floor.
  troll: {
    ...{ stride: 1, pace: 0.66, duty: 0.66, lift: 0.06, bob: 0.03 },
    ...{ sway: 0.075, roll: 0.13, lean: 0.08, arms: 0.5, bend: 0.22 },
    ...{ fore: 0.05, off: 0.5, land: -0.18, knees: 0.96 },
  },
  // Knees up, arms straight, and nobody told them to.
  orc: {
    ...{ stride: 1.06, pace: 1.02, duty: 0.57, lift: 0.13, bob: 0.022 },
    ...{ sway: 0.008, roll: 0.015, lean: -0.03, arms: 0.68, bend: 0.16 },
    ...{ fore: 0, off: 0.6, land: -0.34, knees: 0.995 },
  },
  human: {
    ...{ stride: 1.08, pace: 0.96, duty: 0.59, lift: 0.05, bob: 0.022 },
    ...{ sway: 0.014, roll: 0.02, lean: 0.03, arms: 0.36, bend: 0.35 },
    ...{ fore: 0.03, off: 0.75, land: -0.28, knees: 0.99 },
  },
  // Heavy on the heel, with the elbows out.
  dwarf: {
    ...{ stride: 0.72, pace: 0.8, duty: 0.61, lift: 0.055, bob: 0.018 },
    ...{ sway: 0.03, roll: 0.07, lean: 0.03, arms: 0.44, bend: 0.5 },
    ...{ fore: 0.08, off: 0.5, land: -0.28, knees: 0.99 },
  },
};
/** The way covered in two steps at some pace: whoever is late takes longer ones. */
export const strideOf = (b: Build, pace = STEPS[b.folk].pace) => {
  const s = STEPS[b.folk];
  return s.stride * clamp(0.62 + (0.38 * pace) / s.pace, 0.7, 1.12);
};
export type Hold =
  | "arms"
  | "shoulder"
  | "one"
  | "head"
  | "yoke"
  | "push"
  | "up"
  | null;
const hips = new WeakMap<Build, { len: number; z: number }>();

/**
 * Walking, `cycle` times two steps into it. The left foot lands at 0, the right one half a cycle later. A foot
 * on the floor goes back exactly as fast as the body goes on, so it never slides.
 */
export function walkOf(
  b: Build,
  cycle: number,
  { stride = strideOf(b), hold = null }: { stride?: number; hold?: Hold } = {},
): Pose {
  const s = STEPS[b.folk];
  const reach = (stride * s.duty) / 2;
  const ahead = -b.back * 0.35;
  const foot = (c: number, side: number): { at: V; tip: number } => {
    const u = ((c % 1) + 1) % 1;
    const y = side * b.track * 0.9;
    if (u < s.duty) {
      const f = u / s.duty;
      const flat = ahead + reach - f * reach * 2;
      const k = clamp((f - 0.6) / 0.4);
      const tip = f < 0.18 ? s.land * (1 - f / 0.18) : s.off * k * k;
      const [x, z] = rolled(b, flat, tip);
      return { at: [x, y, z], tip };
    }
    const k = (u - s.duty) / (1 - s.duty);
    const [from] = rolled(b, ahead - reach, s.off);
    const [to] = rolled(b, ahead + reach, s.land);
    const tip = mix(s.off, s.land, smooth(0, 0.8, k));
    const over = s.lift * Math.sin(k * Math.PI) ** 1.2;
    return {
      at: [mix(from, to, smooth(0, 1, k)), y, footing(b, tip, over)],
      tip,
    };
  };
  const [l, r] = [foot(cycle, -1), foot(cycle + 0.5, 1)];
  const x0 = -b.back * 0.9;
  /** As high as a leg lets the hips be. */
  const top = (f: V) =>
    f[2] +
    Math.sqrt(Math.max(0.01, (legOf(b) * 0.992) ** 2 - (f[0] - x0) ** 2));
  let known = hips.get(b);
  if (!known || known.len !== stride) {
    let z = b.hip;
    for (let i = 0; i < 24; i++) z = Math.min(z, top(foot(i / 24, 0).at));
    hips.set(b, (known = { len: stride, z }));
  }
  const a = cycle * TAU;
  // Over the foot that carries: the left one from 0 on.
  const over = Math.cos(a - (s.duty / 2) * TAU);
  const bob = -Math.cos(2 * (a - 0.3)) * s.bob;
  const z = Math.min(known.z * s.knees + bob, top(l.at), top(r.at));
  const hip: V = [x0, -s.sway * over, z];
  const lean = b.lean + s.lean + (hold === "shoulder" ? 0.12 : 0);
  const chest: V = [
    x0 + Math.sin(lean) * b.spine,
    hip[1] - Math.sin(s.roll) * over * b.spine,
    z + Math.cos(lean) * b.spine,
  ];
  const go = Math.cos(a);
  const p: Pose = {
    ...{ hip, chest, feet: [l.at, r.at], tip: [l.tip, r.tip] },
    head: [
      chest[0] + b.neck[0],
      chest[1] * 1.15,
      chest[2] + b.neck[1] - bob * 0.4,
    ],
    hands: [
      [0, 0, 0],
      [0, 0, 0],
    ],
    ...{ twist: -go * b.wide * 0.2, hips: go * b.hips * 0.35 },
    ...{ elbows: b.folk === "dwarf" ? 0.6 : 0.15, nod: 0 },
    ...{ roll: -s.roll * over, tool: [0, 0], shut: 0, own: true },
  };
  for (const i of [0, 1] as const) {
    const side = i ? 1 : -1;
    const at = shoulder(b, p, i);
    const up = s.fore + side * go * s.arms;
    const in_ = up + s.bend + Math.max(0, side * go) * 0.25;
    const y = Math.max(b.wide + 0.04, b.belly[0] + b.thick[4]);
    p.hands[i] = [
      at[0] + b.upper * Math.sin(up) + b.fore * Math.sin(in_),
      chest[1] + side * y,
      at[2] - b.upper * Math.cos(up) * 0.98 - b.fore * Math.cos(in_) * 0.98,
    ];
  }
  const R = armOf(b);
  if (hold === "arms") {
    const x = chest[0] + b.belly[1] + 0.14;
    const z = Math.max(hip[2] + 0.08, chest[2] - R * 0.5);
    p.hands = [
      [x, chest[1] - b.belly[0] * 0.8, z],
      [x, chest[1] + b.belly[0] * 0.8, z],
    ];
  } else if (hold === "shoulder") {
    const t = shoulder(b, p, 1);
    p.hands[1] = [t[0] + 0.14, t[1] + 0.02, t[2] + b.thick[0] + 0.06];
    p.elbows = 0.5;
  } else if (hold === "head") {
    // One hand keeps it there, and the head doesn't move.
    p.head[1] = chest[1] * 0.6;
    p.hands[1] = [
      p.head[0] + 0.05,
      b.head[0] * 1.25,
      p.head[2] + b.head[1] * 1.05,
    ];
    p.elbows = 0.9;
  } else if (hold === "yoke") {
    for (const i of [0, 1] as const) {
      const t = shoulder(b, p, i);
      p.hands[i] = [
        t[0] + 0.1,
        t[1] + (i ? 1 : -1) * R * 0.28,
        t[2] + b.thick[0] + 0.03,
      ];
    }
    p.elbows = 0.7;
  } else if (hold === "push") {
    const t = Math.max(hip[2] * 0.72, chest[2] - R * 0.86);
    p.hands = [
      [chest[0] + R * 0.38, -Math.max(0.2, b.wide), t],
      [chest[0] + R * 0.38, Math.max(0.2, b.wide), t],
    ];
  } else if (hold === "up") {
    p.hands[1] = [chest[0] + R * 0.35, b.wide * 1.1, chest[2] + R * 0.25];
    p.tool = [0, 1.5];
  } else if (hold === "one")
    p.hands[1] = [chest[0] + R * 0.5, b.wide, chest[2] - R * 0.4];
  return p;
}

/** A pose of the Mesh pages on one of our bodies. Their one body is 0.94 to the hips and has arms of 0.62. */
export function fit(b: Build, q: Theirs): Pose {
  const sits = q.hip[2] < 0.7;
  const p = sits
    ? seated(b, Math.max(0, q.hip[2] - 0.1) * (b.hip / 0.94), 0, 0)
    : bent(b, {
        lean: Math.atan2(q.chest[0] - q.hip[0], q.chest[2] - q.hip[2]),
      });
  const k = b.hip / 0.94;
  if (!sits)
    p.feet = q.feet.map(
      ([x, y, z], i): V => [
        x * k,
        Math.sign(y) * b.track,
        footing(b, q.tip?.[i] ?? 0, Math.max(0, z) * k * (q.tip?.[i] ? 0 : 1)),
      ],
    ) as [V, V];
  if (!sits) p.tip = [q.tip?.[0] ?? 0, q.tip?.[1] ?? 0];
  const a = armOf(b) / 0.62;
  for (const i of [0, 1] as const) {
    const side = i ? 1 : -1;
    const s = shoulder(b, p, i);
    const h = q.hands[i];
    const y = s[1] + (h[1] - q.chest[1] - side * 0.17) * a;
    const x = s[0] + (h[0] - q.chest[0]) * a;
    p.hands[i] = [
      Math.abs(y) < b.belly[0] ? Math.max(x, p.chest[0] + b.belly[1]) : x,
      y,
      s[2] + (h[2] - q.chest[2]) * a,
    ];
  }
  p.elbows = q.elbows ?? 0.35;
  return p;
}
