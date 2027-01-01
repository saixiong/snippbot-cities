/**
 * How High Elves, Humans and Fairies are built, how they stand, sit, lie, work, walk and fly. Only sums:
 * nothing here draws. A pose is in the body's own lengths, so a fairy's feet are on the floor where a fairy's
 * legs end. The pose sums are Lavahold's (`deep/walkers.ts`); the bones and gaits are High Skerry's own.
 * `iso/person` of the Mesh pages knows one body, a human's; what it says can be put on ours with `fit`.
 *
 * Every point is [forward, to the right, up] from the floor under somebody.
 */
import type { Pose as Theirs } from "../../figure/person";
import type { Act, Hold, People } from "./types";

export type V = [number, number, number];
const TAU = Math.PI * 2;
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Lengths, where a human is 1.85 high. */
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
  // A head taller than a human, long in the leg and the neck, narrow, and straight as a candle.
  elf: {
    ...{ folk: "elf", hip: 1.2, back: -0.01, thigh: 0.57, shin: 0.56 },
    ...{ ankle: 0.072, foot: 0.275, sole: 0.048, track: 0.08, hips: 0.078 },
    ...{ wide: 0.17, spine: 0.54, lean: -0.025, drop: 0.03 },
    ...{ neck: [0.025, 0.265], head: [0.128, 0.165, 0.15] },
    ...{ upper: 0.375, fore: 0.36, belly: [0.13, 0.105] },
    thick: [0.054, 0.044, 0.078, 0.057, 0.047],
  },
  human: {
    ...{ folk: "human", hip: 0.93, back: 0, thigh: 0.44, shin: 0.44 },
    ...{ ankle: 0.07, foot: 0.26, sole: 0.05, track: 0.09, hips: 0.085 },
    ...{ wide: 0.18, spine: 0.46, lean: 0.03, drop: 0.03 },
    ...{ neck: [0.03, 0.275], head: [0.15, 0.185, 0.165] },
    ...{ upper: 0.31, fore: 0.31, belly: [0.155, 0.13] },
    thick: [0.062, 0.05, 0.084, 0.064, 0.052],
  },
  // Less than half a human, light-boned, with a head a little big for the body and eyes bigger still.
  fairy: {
    ...{ folk: "fairy", hip: 0.41, back: 0, thigh: 0.195, shin: 0.19 },
    ...{ ankle: 0.028, foot: 0.1, sole: 0.02, track: 0.036, hips: 0.036 },
    ...{ wide: 0.072, spine: 0.205, lean: -0.02, drop: 0.012 },
    ...{ neck: [0.012, 0.112], head: [0.066, 0.083, 0.072] },
    ...{ upper: 0.142, fore: 0.135, belly: [0.052, 0.044] },
    thick: [0.017, 0.014, 0.025, 0.018, 0.017],
  },
};
/** How high each stands, from the bones. */
export const heightOf = (b: Build) => b.hip + Math.cos(b.lean) * b.spine + b.neck[1] + b.head[1];
/**
 * The body of one of them. `fat`, `lean` and `wide` are what makes them somebody; 1, 0 and 1 is the plain one.
 * `head` grows the head against the body (children); how big the whole of them is, is `Look.tall`.
 */
export const buildOf = (
  folk: People,
  { fat = 1, lean = 0, wide = 1, head = 1, legs = 1 } = {},
): Build => {
  const b = BUILDS[folk];
  const [t, s] = [Math.sqrt(fat), b.belly];
  return {
    ...{ ...b, lean: b.lean + lean, back: b.back + lean * 0.2 },
    hip: b.hip * legs,
    thigh: b.thigh * legs,
    shin: b.shin * legs,
    wide: b.wide * wide * mix(1, fat, 0.35),
    belly: [s[0] * fat, s[1] * fat],
    head: b.head.map((x) => x * head) as V,
    neck: [b.neck[0], b.neck[1] * mix(1, head, 0.4)],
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
  /** the wings: how far they are spread (0 folded down the back, 1 wide), and where in the beat they are, in radians */
  spread: number;
  beat: number;
  /** it is a pose of this file, and not one of the Mesh pages */
  own: true;
}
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
    spread: mix(a.spread, b.spread, t),
    beat: mix(a.beat, b.beat, t),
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
  /** whose habit it is: somebody standing about stands their own way (weight on a leg, a hand on the hip ...) */
  seed?: number;
  /** in a cloak or an over-robe: the hands stay before the body */
  robed?: boolean;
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
    ...{ spread: 0, beat: 0 },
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
  // The thighs may slope down to the knees: only a seat higher than that leaves the feet hanging.
  const hang = H - b.shin * 0.97 - b.thigh * 0.42;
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
/** Acts that look like another one, as far as the body goes. */
const LIKE: Partial<Record<Act, Act>> = {
  ...{ wait: "idle", serve: "give", pack: "heave", stack: "heave", wind: "crank" },
  ...{ play_lute: "play", tune: "play", lounge: "sit" },
};
export function poseOf(b: Build, act: Act, t: number, o: About = {}): Pose {
  const like = LIKE[act];
  if (like) return poseOf(b, like, t, o);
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
    case "stand":
    case "idle": {
      // Nobody stands like a post: each has a way of their own, and shifts now and then.
      let way = Math.floor(((o.seed ?? 0) * 0.618034) % 1 * 6 + Math.floor(t / 23)) % 6;
      if (o.robed && (way === 3 || way <= 1)) way = way === 3 ? 4 : 5;
      const leg = way % 2 ? 1 : -1; // the leg that carries
      // How far before the hips the hands must be to rest on the cloth: robes and skirts stand out from the body.
      const front = b.belly[1] * (o.robed ? 1.9 : 1.35) + b.thick[4] * 1.2;
      const p = stand({ side: leg * 0.035 + slow * 0.01, nod: swing(t * 0.43) * 0.05 });
      p.roll = -leg * 0.05 + slow * 0.02;
      p.hips = leg * 0.02;
      // The free leg a little forward and out, its heel up.
      const free: 0 | 1 = leg > 0 ? 0 : 1;
      p.feet[free][0] += 0.07;
      p.feet[free][1] += (free ? 1 : -1) * 0.03;
      p.tip[free] = 0.12;
      p.feet[free][2] = footing(b, 0.12);
      if (way === 0 || way === 1) {
        // a hand on the hip
        const i: 0 | 1 = way === 0 ? 1 : 0;
        hold(p, i, p.hip[0] + 0.03, (i ? 1 : -1) * (b.belly[0] + b.thick[4] * 0.8), p.hip[2] + b.spine * 0.12);
        p.elbows = 1.3;
      } else if (way === 2) {
        // arms folded: one forearm over the other, not through it
        const z = p.chest[2] - b.spine * 0.28;
        hold(p, 0, p.chest[0] + b.belly[1] + b.thick[1] * 3.2, 0.06, z + b.thick[1] * 2.2);
        hold(p, 1, p.chest[0] + b.belly[1] + b.thick[1] * 1.2, -0.06, z - b.thick[1] * 0.4);
        p.elbows = 0.9;
      } else if (way === 3) {
        // hands together behind the back
        for (const i of [0, 1] as const) hold(p, i, p.hip[0] - b.belly[1] - 0.05, (i ? 1 : -1) * 0.05, p.hip[2] + 0.08);
        p.elbows = 1.1;
      } else if (way === 4) {
        // hands clasped before them, before the cloth and not in it
        for (const i of [0, 1] as const) hold(p, i, p.hip[0] + front, (i ? 1 : -1) * 0.025, p.hip[2] + b.spine * 0.08);
      } else {
        // one hand resting on the other before them, the forearms side by side
        hold(p, 1, p.hip[0] + front, 0.02, p.hip[2] + b.spine * 0.05);
        hold(p, 0, p.hip[0] + front + b.thick[4] * 0.6, -0.01, p.hip[2] + b.spine * 0.05 + b.thick[4] * 0.9);
      }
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
    case "wave": {
      // A greeting to somebody across the way: the hand beside the head, the forearm up, rocking a little; never
      // the arm straight up, which reads as waving at nothing (A28).
      const p = stand({ twist: -0.05 });
      const head = p.head[2] - b.head[1] * 0.3;
      return hold(p, 1, p.chest[0] + R * 0.32, b.wide + R * (0.32 + swing(t * 5) * 0.07), head);
    }
    case "point": {
      // With the left hand: the right holds what they carry (a letter, a scroll), low before the hip, so nothing
      // is held up at the face as if it were looked at (A29).
      const p = stand({ twist: 0.04 });
      hold(p, 1, p.hip[0] + b.belly[1] + 0.06, b.wide * 0.9, p.hip[2] + b.spine * 0.05);
      return arm(p, 0, 0.84, 0.05, 0.12 + swing(t * 2) * 0.05);
    }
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
    case "pull": {
      const down = smooth(-0.7, 0.7, swing(t * 1.7));
      const p = stand({ lean: down * 0.2, down: down * b.hip * 0.09 });
      p.nod = mix(-0.35, 0, down);
      const z = mix(p.head[2] + R * 0.42, p.chest[2] - 0.05, down);
      const x = p.head[0] + b.head[2] + 0.12;
      hold(p, 0, x, -0.03, z + 0.1);
      return hold(p, 1, x, 0.03, z);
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
    case "light": {
      // A pole up to the lamp: up, a moment held there while the wick takes, and down.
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
    case "stoke": {
      const push = smooth(-0.8, 0.8, swing(t * 2.4));
      const p = stand({ lean: mix(0.22, 0.42, push), down: b.hip * 0.07, step: 0.13 });
      p.nod = 0.2;
      const x = p.chest[0] + mix(R * 0.28, R * 0.62, push);
      const z = Math.max(high + 0.12, p.hip[2] - 0.05);
      p.tool = [0, -0.22];
      hold(p, 0, x + 0.05, -0.02, z);
      return hold(p, 1, x - 0.24, 0.12, z + 0.08);
    }
    case "knead": {
      // Both heels of the hands into the dough, a push away, fold back.
      const push = smooth(-0.6, 0.6, swing(t * 2.1));
      const p = stand({ lean: mix(0.18, 0.36, push), step: 0.06 });
      p.nod = 0.42;
      const x = Math.min(far, p.chest[0] + R * mix(0.42, 0.68, push));
      const z = high + 0.04 + (1 - push) * 0.05;
      hold(p, 0, x, -0.08, z);
      return hold(p, 1, x, 0.08, z);
    }
    case "pour": {
      // A jug tipped over a cup or a pot, the other hand steadies it.
      const tip = smooth(-0.3, 0.6, swing(t * 0.7));
      const p = stand({ lean: 0.12, nod: 0.3 });
      p.tool = [0, mix(0.2, -0.9, tip)];
      const x = Math.min(far, p.chest[0] + R * 0.6);
      hold(p, 0, x - 0.04, -0.12, high + 0.06);
      return hold(p, 1, x, 0.06, high + 0.22 + tip * 0.04);
    }
    case "prune": {
      // Shears at a branch at chest height; a snip, a look, the next.
      const p = stand({ lean: 0.06, nod: -0.05 });
      const snip = Math.max(0, swing(t * 3.2)) ** 2;
      const z = Math.max(p.chest[2] - R * 0.1, Math.min(high, p.head[2] + R * 0.2));
      p.tool = [0, 0.6];
      hold(p, 0, p.chest[0] + R * 0.72, -0.1, z + 0.08);
      return hold(p, 1, p.chest[0] + R * 0.6, 0.06 + snip * 0.03, z - 0.02);
    }
    case "kneel":
    case "dig": {
      // Down on one knee at a bed or a parcel, both hands at the ground. To dig is to do it with a trowel.
      const p = stand({});
      const down = b.shin + b.ankle * 0.4;
      p.hip = [-b.thigh * 0.15, 0, b.shin + b.thick[2] * 0.5];
      p.chest = [p.hip[0] + Math.sin(0.4) * b.spine, 0, p.hip[2] + Math.cos(0.4) * b.spine];
      p.head = [p.chest[0] + b.neck[0] + Math.sin(0.5) * b.neck[1], 0, p.chest[2] + Math.cos(0.5) * b.neck[1]];
      // The left foot flat before, the right knee down and its toes behind.
      p.feet[0] = [b.thigh * 0.55, -b.track, b.ankle];
      p.feet[1] = [-b.shin * 0.85, b.track, b.thick[3] + 0.01];
      p.tip = [0, -1.25];
      p.nod = 0.5;
      const go = act === "dig" ? smooth(-0.5, 0.5, swing(t * 2.4)) : swing(t * 0.8) * 0.3;
      const x = p.chest[0] + R * 0.5;
      hold(p, 0, x + 0.04, -0.12, Math.max(0.06, down * 0.25));
      hold(p, 1, x + go * 0.06, 0.12, Math.max(0.05, down * 0.18 + go * 0.08));
      p.tool = [0, -1.2];
      return p;
    }
    case "clap": {
      const p = stand({ nod: -0.05 });
      const shut = Math.abs(swing(t * 6));
      const z = p.chest[2] - R * 0.25;
      hold(p, 0, p.chest[0] + R * 0.5, -0.02 - shut * 0.12, z);
      return hold(p, 1, p.chest[0] + R * 0.5, 0.02 + shut * 0.12, z);
    }
    case "dance": {
      // A slow turn of the hips, the arms open, weight from foot to foot.
      const a = swing(t * 1.6);
      const p = stand({ side: a * 0.04, twist: a * 0.06, nod: -0.05 });
      p.roll = a * 0.06;
      p.tip[a > 0 ? 1 : 0] = Math.abs(a) * 0.4;
      arm(p, 0, 0.3, 0.45 + a * 0.1, -0.2 + a * 0.15);
      return arm(p, 1, 0.3, 0.45 - a * 0.1, -0.2 - a * 0.15);
    }
    case "knock": {
      const p = stand({ nod: 0.05 });
      const rap = Math.max(0, swing(t * 7)) * smooth(0.2, 0.6, swing(t * 0.6));
      arm(p, 0, 0.12, 0.05, -0.92);
      return hold(p, 1, p.chest[0] + R * (0.72 + rap * 0.1), b.wide * 0.4, p.chest[2] + R * 0.05);
    }
    case "catch":
    case "hand_up": {
      // Arms up to somebody above: a fairy who takes a parcel, or something thrown.
      const p = stand({ lean: -0.08, nod: -0.5 });
      const reach = act === "catch" ? swing(t * 1.4) * 0.05 : 0;
      arm(p, 0, 0.35, 0.12, 0.62 + reach);
      return arm(p, 1, 0.35, 0.12, 0.62 - reach);
    }
    case "look_up": {
      // Head back, and one hand flat over the brow against the light (A28); the other rests before the hip.
      const p = stand({ lean: -0.06, nod: -0.55 + swing(t * 0.4) * 0.08 });
      hold(p, 0, p.hip[0] + b.belly[1] + 0.05, -b.wide * 0.8, p.hip[2] + b.spine * 0.12);
      return hold(p, 1, p.head[0] + b.head[2] * 1.35, 0.03, p.head[2] + b.head[1] * 0.42);
    }
    case "play_fiddle": {
      // Under the chin, and the bow across it.
      const p = stand({ nod: 0.18, twist: swing(t * 0.9) * 0.03 });
      p.roll = 0.18;
      const bowing = swing(t * 2.8);
      hold(p, 0, p.head[0] + b.head[2] * 1.3, -b.wide * 1.5, p.chest[2] + R * 0.02);
      p.tool = [0, 0.15];
      return hold(p, 1, p.chest[0] + R * 0.45, -0.02 + bowing * R * 0.3, p.chest[2] + R * 0.02);
    }
    case "play_flute": {
      // Held to the right at the mouth, fingers along it.
      const p = stand({ nod: 0.04, twist: -0.06 });
      const z = p.head[2] - b.head[1] * 0.6;
      p.tool = [0.5, 0];
      hold(p, 0, p.head[0] + b.head[2] + 0.04, -0.04, z);
      return hold(p, 1, p.head[0] + b.head[2] * 0.6, b.wide * 1.4 + swing(t * 6) * 0.004, z - 0.01);
    }
    case "play_harp": {
      // A harp stands before them: both hands on the strings, from the high end to the low.
      const p = stand({ lean: 0.05, twist: swing(t * 0.7) * 0.03 });
      p.nod = 0.15;
      const x = Math.min(far, p.chest[0] + R * 0.5);
      for (const i of [0, 1] as const)
        hold(p, i, x, (i ? 1 : -1) * 0.05, p.chest[2] - R * (0.15 + i * 0.25) + swing(t * 5, i * 2) * 0.04);
      return p;
    }
    case "sweep": {
      // A broom from side to side before the feet, a step on after a few strokes.
      const a = swing(t * 2.2);
      const p = stand({ lean: 0.22, twist: a * 0.06, step: 0.1 });
      p.nod = 0.3;
      const x = p.chest[0] + R * 0.4;
      p.tool = [a * 0.4, -1.1];
      hold(p, 0, x + 0.06, -0.04 + a * 0.12, p.chest[2] - R * 0.25);
      return hold(p, 1, x - 0.08, 0.08 + a * 0.18, p.hip[2] + 0.02);
    }
    case "read": {
      // A book or a letter in both hands, the head over it, and a page turned.
      const p = stand({ nod: 0.32 });
      const x = p.chest[0] + R * 0.52;
      const z = p.chest[2] - R * 0.28;
      const turnPage = smooth(0.88, 1, (t * 0.09) % 1);
      p.tool = [0, 0];
      hold(p, 0, x, -0.1, z);
      return hold(p, 1, x + turnPage * 0.03, 0.1 - turnPage * 0.16, z + turnPage * 0.05);
    }
    case "play": {
      // A pipe or a lute before the chest; the fingers move, the body keeps the time.
      const beat = swing(t * 4.2);
      const p = stand({ twist: swing(t * 0.8) * 0.04, side: beat * 0.006 });
      p.nod = 0.08 + Math.abs(beat) * 0.04;
      p.tool = [0.25, 0.3];
      hold(p, 0, p.chest[0] + R * 0.55, -b.wide * 0.9, p.chest[2] - R * 0.12);
      return hold(p, 1, p.chest[0] + R * 0.3, b.wide * 0.4, p.chest[2] - R * 0.4 + swing(t * 9) * 0.015);
    }
    case "sing": {
      // Head up, chest out, one hand open to whoever listens.
      const p = stand({ lean: -0.05, nod: -0.18 + swing(t * 0.9) * 0.05 });
      arm(p, 0, 0.18, 0.06, -0.85);
      return arm(p, 1, 0.55, 0.28 + swing(t * 0.7) * 0.06, -0.25 + swing(t * 1.1) * 0.08);
    }
    case "water": {
      // A can tipped over the bed, and slowly along it.
      const p = stand({ lean: 0.2, step: 0.08 });
      p.nod = 0.4;
      p.tool = [0, -0.5 - smooth(-0.5, 0.5, swing(t * 0.6)) * 0.45];
      arm(p, 0, 0.25, 0.08, -0.85);
      return hold(p, 1, p.chest[0] + R * 0.6 + swing(t * 0.4) * 0.05, b.wide * 0.9, Math.max(high, p.hip[2]));
    }
    case "bow": {
      // Down from the hips, a hand on the heart, and up again.
      const u = (t * 0.3) % 1;
      const down = smooth(0, 0.25, u) * (1 - smooth(0.45, 0.7, u));
      const p = stand({ lean: down * 0.62, nod: down * 0.3 });
      hold(p, 0, p.chest[0] + b.belly[1] + 0.04, -0.03, p.chest[2] - 0.08);
      return arm(p, 1, 0.1 - down * 0.2, 0.1 + down * 0.3, -0.92);
    }
    case "teach": {
      // Shows something with one hand and says it: a talk that points.
      const p = stand({ twist: swing(t * 0.7) * 0.05, nod: 0.1 + swing(t * 2.3) * 0.05 });
      arm(p, 0, 0.42, 0.04, -0.52);
      return arm(p, 1, 0.75, 0.15, -0.1 + swing(t * 1.3) * 0.12);
    }
    case "listen": {
      // Still, the head a little on one side, the hands folded before them.
      const p = stand({ nod: 0.06 });
      p.roll = 0.08 + swing(t * 0.3) * 0.03;
      const x = p.chest[0] + b.belly[1] + 0.05;
      hold(p, 0, x, -0.03, p.hip[2] + b.spine * 0.15);
      return hold(p, 1, x, 0.03, p.hip[2] + b.spine * 0.18);
    }
    case "weigh": {
      // Holds something up in one hand to judge it, and looks at it.
      const p = stand({ nod: -0.05 });
      const up = smooth(-0.5, 0.5, swing(t * 1.4)) * 0.05;
      arm(p, 0, 0.3, 0.05, -0.8);
      return hold(p, 1, p.chest[0] + R * 0.6, b.wide * 0.5, p.chest[2] - R * 0.15 + up);
    }
    case "perch": {
      // On an edge, wherever it is: the hips at the floor under them, the legs over the edge, swinging.
      const p = seated(b, legOf(b) * 1.3, -0.04, t);
      const down = p.hip[2] - b.thick[2] - 0.01;
      for (const v of [p.hip, p.chest, p.head, ...p.feet]) v[2] -= down;
      for (const v of p.feet) v[0] = Math.min(v[0], b.thigh * 0.92);
      const knee = p.hip[2] + b.thick[2] + b.thick[4] * 0.6;
      for (const i of [0, 1] as const)
        hold(p, i, b.thigh * 0.2, (i ? 1 : -1) * (b.hips + b.thick[2] + 0.02), knee - 0.02);
      p.spread = 0.25 + Math.max(0, swing(t * 0.5)) * 0.25;
      p.beat = swing(t * 1.3) * 0.15;
      p.nod = 0.1 + slow * 0.06;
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
        p.feet[i] = [Math.min(b.thigh * 0.62, toes), (i ? 1 : -1) * Math.min(b.track, 0.13), p.hip[2]];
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
    case "play_keys": {
      // At a keyboard, sitting: both hands over the keys, moving along them.
      const p = seated(b, o.seat ?? 0.5, 0.1, t);
      p.chest[2] += breath;
      const top = (o.high ?? p.hip[2] + b.thick[2] + 0.2) + 0.03;
      const x = p.chest[0] + Math.min(R * 0.7, b.belly[1] + 0.3);
      for (const i of [0, 1] as const)
        hold(p, i, x, (i ? 1 : -1) * (0.12 + swing(t * 0.9, i) * 0.08), top + Math.max(0, swing(t * 7, i * 1.7)) * 0.02);
      p.nod = 0.2 + swing(t * 1.2) * 0.05;
      return p;
    }
    case "hover":
    case "fly":
      return flyOf(b, t, { speed: act === "fly" ? 1 : 0 });
    // ── off their feet ──
    case "sit":
    case "chuckle":
    case "doze":
    case "cup":
    case "eat":
    case "study":
    case "sew":
    case "strum":
    case "tinker": {
      const seat = o.seat ?? 0.5;
      const at = {
        sit: -0.06,
        chuckle: -0.05,
        doze: 0.02,
        cup: 0,
        eat: 0.14,
        study: 0.12,
        sew: 0.18,
        strum: 0.04,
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
      } else if (act === "cup") {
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
      } else if (act === "study") {
        // A book open on the table or the knees; a page now and then.
        const turnPage = smooth(0.9, 1, (t * 0.11) % 1);
        p.nod = 0.38;
        hold(p, 0, before, -0.11, top + 0.02);
        hold(p, 1, before + turnPage * 0.02, 0.11 - turnPage * 0.18, top + 0.02 + turnPage * 0.06);
        p.tool = [0, 0];
      } else if (act === "sew") {
        // Needle in, pulled out to the length of the thread, and in again.
        const u = (t * 0.7) % 1;
        const out = Math.sin(Math.min(1, u / 0.7) * Math.PI);
        p.nod = 0.42;
        hold(p, 0, before - 0.04, -0.06, top);
        hold(p, 1, before - 0.02 + out * 0.04, 0.05 + out * R * 0.35, top + out * R * 0.18);
        p.tool = [0, 0.4];
      } else if (act === "strum") {
        // An instrument across the lap: one hand on the neck, one that plays.
        p.nod = 0.15 + swing(t * 1.1) * 0.05;
        hold(p, 0, before + 0.12, -b.wide * 1.25, top + 0.12);
        hold(p, 1, before - 0.04, 0.06, top + 0.02 + swing(t * 8) * 0.02);
        p.tool = [0.3, 0.35];
      } else p.nod = slow * 0.05;
      return p;
    }
    case "sleep": {
      const p = lying(b, o.seat ?? 0.45, 0);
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
  // Long and slow, hardly a rise or a sway, hands nearly still: they glide. Hair and robe follow late.
  elf: {
    ...{ stride: 1.36, pace: 0.95, duty: 0.62, lift: 0.045, bob: 0.008 },
    ...{ sway: 0.006, roll: 0.008, lean: -0.01, arms: 0.16, bend: 0.22 },
    ...{ fore: 0.02, off: 0.6, land: -0.22, knees: 0.996 },
  },
  // Quick and practical, a little forward, arms that swing: they have somewhere to be.
  human: {
    ...{ stride: 1.0, pace: 1.05, duty: 0.58, lift: 0.06, bob: 0.024 },
    ...{ sway: 0.016, roll: 0.022, lean: 0.045, arms: 0.4, bend: 0.45 },
    ...{ fore: 0.04, off: 0.75, land: -0.28, knees: 0.986 },
  },
  // Short light steps on the toes, for a few paces only; then the wings take over.
  fairy: {
    ...{ stride: 0.42, pace: 0.58, duty: 0.5, lift: 0.045, bob: 0.014 },
    ...{ sway: 0.01, roll: 0.02, lean: 0.03, arms: 0.3, bend: 0.5 },
    ...{ fore: 0.06, off: 0.85, land: -0.12, knees: 0.98 },
  },
};
/** The way covered in two steps at some pace: whoever is late takes longer ones. */
export const strideOf = (b: Build, pace = STEPS[b.folk].pace) => {
  const s = STEPS[b.folk];
  return s.stride * clamp(0.62 + (0.38 * pace) / s.pace, 0.7, 1.12);
};
const hips = new WeakMap<Build, { len: number; z: number }>();

/**
 * Walking, `cycle` times two steps into it. The left foot lands at 0, the right one half a cycle later. A foot
 * on the floor goes back exactly as fast as the body goes on, so it never slides.
 */
export function walkOf(
  b: Build,
  cycle: number,
  {
    stride = strideOf(b),
    hold = null,
  }: { stride?: number; hold?: Hold } = {},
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
    ...{ elbows: b.folk === "human" ? 0.22 : 0.12, nod: 0 },
    ...{ roll: -s.roll * over, tool: [0, 0], shut: 0, own: true },
    ...{ spread: 0, beat: 0 },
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
  } else if (hold === "end") {
    // One end of a plank or a pole, the other in somebody else's hands: both hands under it, before the body.
    for (const i of [0, 1] as const)
      p.hands[i] = [chest[0] + R * 0.42, (i ? 1 : -1) * b.wide * 0.55, chest[2] - R * 0.42];
    p.elbows = 0.5;
  } else if (hold === "hand") {
    // Hand in hand with somebody smaller beside them, on the right: the arm hangs out and a little down.
    p.hands[1] = [chest[0] + R * 0.12, b.wide + R * 0.32, chest[2] - R * 0.8];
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

// ── flying ───────────────────────────────────────────────────────────
/** How often a fairy's wings beat a second, at a hover and in full flight. */
export const BEATS = { hover: 11, cruise: 8 };
/**
 * In the air, `t` seconds into it. `speed` 0 is a hover: upright, legs hanging and a little bent, the wings
 * beating fast; 1 is full flight: the body laid forward along the way, legs trailing, the wings in long strokes.
 * `climb` above 0 points the body up. The hips are at the floor under them plus `HANG`, so that `at` in the
 * world is where the toes would touch down: a flyer at `y` hangs with its toes just over `y`.
 */
export function flyOf(
  b: Build,
  t: number,
  { speed = 0, climb = 0, hold = null }: { speed?: number; climb?: number; hold?: Hold } = {},
): Pose {
  const go = clamp(speed);
  const rate = mix(BEATS.hover, BEATS.cruise, go);
  const beat = Math.sin(t * rate * TAU);
  // Each stroke lifts the body a little.
  const lift = -beat * 0.012 * legOf(b);
  const lean = mix(0.12, 1.15, go) - clamp(climb, -1, 1) * 0.35;
  const hipZ = legOf(b) + b.ankle + 0.04 + lift;
  const hip: V = [-Math.sin(lean) * b.spine * 0.15, 0, hipZ];
  const chest: V = [hip[0] + Math.sin(lean) * b.spine, 0, hip[2] + Math.cos(lean) * b.spine];
  const [f, u] = b.neck;
  // The head stays up to see the way, whatever the body does.
  const head: V = [chest[0] + f + Math.sin(lean) * u * 0.6, 0, chest[2] + u * mix(1, 0.8, go)];
  const swingLeg = (i: 0 | 1) => Math.sin(t * 1.7 + i * 2.1) * 0.04;
  const feet: [V, V] = [0, 1].map((i) => {
    const side = i ? 1 : -1;
    // Legs hang under a hover, a little bent; in flight they trail behind, one a little higher.
    const back = mix(0.04, legOf(b) * 0.92, go) + swingLeg(i as 0 | 1);
    const down = mix(legOf(b) * 0.9, legOf(b) * 0.35, go) - (i ? 0.03 : 0) * go;
    return [hip[0] - back, side * b.track * 0.8, hip[2] - down];
  }) as [V, V];
  const p: Pose = {
    ...{ hip, chest, head, feet, tip: [-0.7 - go * 0.6, -0.8 - go * 0.5] as [number, number] },
    hands: [
      [0, 0, 0],
      [0, 0, 0],
    ],
    ...{ twist: 0, hips: 0, elbows: 0.5, nod: mix(0.05, -0.35, go), roll: 0 },
    ...{ tool: [0, 0] as [number, number], shut: 0, own: true as const },
    ...{ spread: 1, beat: beat * mix(0.9, 1.15, go) },
  };
  const R = armOf(b);
  for (const i of [0, 1] as const) {
    const side = i ? 1 : -1;
    const s = shoulder(b, p, i);
    // Arms a little out and forward, as if on water.
    p.hands[i] = [
      s[0] + R * mix(0.35, 0.15, go),
      s[1] + side * R * mix(0.4, 0.2, go),
      s[2] - R * mix(0.72, 0.5, go) + beat * 0.01,
    ];
  }
  if (hold === "arms" || hold === "end") {
    // Something held before the body in both hands; in flight it hangs under the chest.
    for (const i of [0, 1] as const)
      p.hands[i] = [chest[0] + R * 0.25, (i ? 1 : -1) * b.wide * 0.7, chest[2] - R * 0.65];
  } else if (hold === "one" || hold === "up" || hold === "hand") {
    const s = shoulder(b, p, 1);
    p.hands[1] = hold === "up" ? [s[0] + R * 0.4, s[1] + R * 0.1, s[2] + R * 0.6] : [s[0] + R * 0.1, s[1] + R * 0.12, s[2] - R * 0.9];
    if (hold === "up") p.tool = [0, 1.4];
  } else if (hold === "shoulder") {
    const s = shoulder(b, p, 1);
    p.hands[1] = [s[0] + 0.03, s[1] + 0.01, s[2] + b.thick[0] + 0.02];
  }
  return p;
}
/** How far over the floor under a flyer its hips hang: `flyOf` puts the toes there. */
export const hangOf = (b: Build) => legOf(b) + b.ankle + 0.04;
