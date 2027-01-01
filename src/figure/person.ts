/**
 * How a body stands, sits and walks. A pose only says where the hips, the chest, the head, the hands and the feet are;
 * elbows and knees follow from that (`limbs`).
 */

/** forward, to the right, up; in metres for a grown-up */
type L = [number, number, number];
export interface Pose {
  hip: L;
  chest: L;
  head: L;
  /** left, right */
  hands: [L, L];
  feet: [L, L];
  /** how far each foot is tipped, in radians: above 0 the heel is up, below 0 the toes are */
  tip?: [number, number];
  /** how far the left shoulder is ahead of the right one */
  twist?: number;
  /** how far the left hip is ahead of the right one */
  hips?: number;
  /** how far the elbows point away from the body; arms that swing keep them in */
  elbows?: number;
}
export type Act =
  | "stand"
  | "type"
  | "sofa"
  | "draw"
  | "watch"
  | "phone"
  | "tap"
  | "press"
  | "reach"
  | "mug"
  | "carry"
  | "point"
  | "wave"
  | "give"
  | "wait"
  | "play"
  | "talk";

const mixL = (a: L, b: L, t: number): L => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const mix1 = (a: number, b: number, t: number) => a + (b - a) * t;
const ELBOWS = 0.35;
export const blend = (a: Pose, b: Pose, t: number): Pose => ({
  hip: mixL(a.hip, b.hip, t),
  chest: mixL(a.chest, b.chest, t),
  head: mixL(a.head, b.head, t),
  hands: [mixL(a.hands[0], b.hands[0], t), mixL(a.hands[1], b.hands[1], t)],
  feet: [mixL(a.feet[0], b.feet[0], t), mixL(a.feet[1], b.feet[1], t)],
  tip: [
    mix1(a.tip?.[0] ?? 0, b.tip?.[0] ?? 0, t),
    mix1(a.tip?.[1] ?? 0, b.tip?.[1] ?? 0, t),
  ],
  twist: mix1(a.twist ?? 0, b.twist ?? 0, t),
  hips: mix1(a.hips ?? 0, b.hips ?? 0, t),
  elbows: mix1(a.elbows ?? ELBOWS, b.elbows ?? ELBOWS, t),
});

const STAND: Pose = {
  hip: [0, 0, 0.94],
  chest: [0.01, 0, 1.38],
  head: [0.03, 0, 1.66],
  hands: [
    [0.06, -0.25, 0.8],
    [0.06, 0.25, 0.8],
  ],
  feet: [
    [0.03, -0.1, 0],
    [-0.02, 0.1, 0],
  ],
};
const SIT: Pose = {
  hip: [0, 0, 0.52],
  chest: [0.02, 0, 1],
  head: [0.06, 0, 1.28],
  hands: [
    [0.42, -0.13, 0.8],
    [0.42, 0.13, 0.8],
  ],
  feet: [
    [0.46, -0.13, 0],
    [0.4, 0.13, 0],
  ],
};

const s1 = Math.sin;

/** What someone is busy with, `t` seconds into it. */
export function pose(act: Act, t: number): Pose {
  const br = s1(t * 1.9) * 0.008;
  const up = (p: Pose): Pose => ({
    ...p,
    chest: [p.chest[0], p.chest[1], p.chest[2] + br],
    head: [p.head[0], p.head[1], p.head[2] + br],
  });
  const hands = (a: L, b: L, base = STAND, more: Partial<Pose> = {}): Pose =>
    up({ ...base, hands: [a, b], ...more });
  switch (act) {
    case "type": {
      const k = (p: number) => Math.max(0, s1(t * 11 + p)) * 0.035;
      return hands([0.5, -0.1, 0.79 + k(0)], [0.5, 0.1, 0.79 + k(2.4)], SIT, {
        chest: [0.07, 0, 0.99],
        head: [0.16 + s1(t * 0.7) * 0.012, 0, 1.26],
      });
    }
    case "sofa":
      return hands([0.26, -0.24, 0.56], [0.26, 0.24, 0.56], SIT, {
        chest: [-0.08, 0, 0.98],
        head: [-0.06, 0, 1.27],
      });
    case "watch":
      return hands([0.2, -0.3, 0.62], [0.36, 0.14, 0.78], SIT, {
        chest: [-0.09, 0, 0.98],
        head: [-0.07, s1(t * 0.5) * 0.02, 1.27],
      });
    case "draw":
      return hands(
        [0.34, -0.16, 0.76],
        [0.38 + s1(t * 2.3) * 0.05, 0.06 + s1(t * 3.7) * 0.07, 0.83],
        SIT,
        { chest: [0, 0, 0.98], head: [0.12, 0, 1.24] },
      );
    case "phone":
      return hands([0.3, -0.06, 1.16], [0.31, 0.07, 1.17], STAND, {
        head: [0.1, 0, 1.63],
      });
    case "tap":
      return hands(
        [0.3, -0.07, 1.14],
        [0.35, 0.02, 1.19 + Math.max(0, s1(t * 3.4)) * 0.05],
        STAND,
        { head: [0.1, 0, 1.63] },
      );
    case "press":
      return hands([0.05, -0.25, 0.81], [0.52, 0.06, 1.04], STAND, {
        chest: [0.07, 0, 1.36],
        head: [0.14, 0, 1.63],
      });
    case "reach":
      return hands(
        [0.42, -0.16, 1.02 + s1(t * 2.6) * 0.05],
        [0.44, 0.16, 1.02 - s1(t * 2.6) * 0.05],
        STAND,
        { chest: [0.06, 0, 1.36], head: [0.12, 0, 1.62] },
      );
    case "mug": {
      const sip = Math.max(0, s1(t * 0.9)) ** 3;
      return hands(
        [0.05, -0.25, 0.81],
        [0.28 - sip * 0.06, 0.12, 1.14 + sip * 0.34],
      );
    }
    case "carry":
      return hands([0.36, -0.2, 1.02], [0.36, 0.2, 1.02]);
    case "give":
      return hands(
        [0.05, -0.25, 0.81],
        [0.56, 0.05, 1.14 + s1(t * 2) * 0.02],
        STAND,
        {
          chest: [0.05, 0, 1.37],
        },
      );
    case "point":
      return hands([0.05, -0.25, 0.81], [0.5, 0.12, 1.5 + s1(t * 2.4) * 0.03]);
    case "wave":
      return hands([0.05, -0.25, 0.81], [0.16, 0.36 + s1(t * 7) * 0.09, 1.82]);
    case "wait":
      return hands([0.12, -0.2, 0.98], [0.12, 0.2, 0.98], STAND, {
        head: [0.03, s1(t * 0.8) * 0.03, 1.66],
        feet: [
          [0.03, -0.1, 0],
          [0.02, 0.1, Math.max(0, s1(t * 5)) * 0.04],
        ],
      });
    case "talk":
      return hands(
        [0.2, -0.22, 1.05 + s1(t * 3.1) * 0.06],
        [0.28, 0.2, 1.16 + s1(t * 4.2) * 0.09],
        STAND,
        { head: [0.05, 0, 1.66 + s1(t * 6) * 0.008] },
      );
    case "play":
      return hands(
        [0.46, -0.16 + s1(t * 3) * 0.08, 0.22],
        [0.46, 0.16 + s1(t * 3.6) * 0.08, 0.22],
        SIT,
        {
          hip: [0, 0, 0.16],
          chest: [0.12, 0, 0.62],
          head: [0.22, 0, 0.9],
          feet: [
            [0.5, -0.34, 0],
            [0.5, 0.34, 0],
          ],
        },
      );
    default:
      return up({
        ...STAND,
        head: [0.03, s1(t * 0.6) * 0.02, 1.66],
      });
  }
}

// ------------------------------------------------------------ walking
/** Lengths in metres for a grown-up: each half of an arm, each half of a leg, and the foot. */
export const ARM = 0.31;
export const LEG = 0.44;
const ANKLE = 0.07;
const FOOT: [number, number] = [0.15, -0.04];
const SHOULDER = 0.17;
const HIPS = 0.045;

/** The way covered in one full cycle, two steps: who walks faster takes longer steps. */
export const stride = (speed: number, slope = 0) =>
  slope ? 0.94 : Math.max(0.9, Math.min(1.22, 0.8 + speed * 0.25));

export interface Gait {
  /** what `stride` gave for this speed */
  stride?: number;
  /** what the hands hold: a box needs both, a mug one */
  hold?: "both" | "one" | null;
  /** how much the floor rises for each metre ahead; below 0 on the way down */
  slope?: number;
}
/** The part of a cycle a foot is on the floor. */
export const STANCE = 0.58;

/**
 * Walking, `cycle` full cycles into it. The left foot lands at 0 and the right one half a cycle
 * later. A foot on the floor goes back exactly as fast as the body goes on, so it never slides,
 * and each arm swings with the leg on the other side.
 */
export function walk(cycle: number, o: Gait = {}): Pose {
  const { stride: len = 1.2, hold = null, slope = 0 } = o;
  const turn = Math.PI * 2;
  const reach = (len * STANCE) / 2;
  // Up the stairs the feet land further ahead of the body, down the stairs closer to it.
  const ahead = Math.max(
    -0.1,
    Math.min(0.05, slope * (slope < 0 ? 0.12 : 0.06)),
  );
  // Heel first on the flat, toes first on the way down.
  const land = -0.3 + 0.65 * Math.max(0, Math.min(1, -slope / 0.6));
  const off = 0.85;
  /** Where an ankle is when the toes stay put and the heel comes up by `a`. */
  const rolled = (x: number, a: number): [number, number] => [
    x + FOOT[0] - (FOOT[0] * Math.cos(a) + FOOT[1] * Math.sin(a)),
    Math.max(0, FOOT[0] * Math.sin(a) - FOOT[1] * (Math.cos(a) - 1)),
  ];
  /** One foot, `c` cycles after it landed. */
  const foot = (c: number, side: number): { at: L; tip: number } => {
    const p = ((c % 1) + 1) % 1;
    const level = (x: number) => slope * x;
    if (p < STANCE) {
      const u = p / STANCE;
      const x = reach + ahead - u * reach * 2;
      if (u < 0.16) {
        const a = land * (1 - u / 0.16);
        const [ax, az] = a > 0 ? rolled(x, a) : [x, 0];
        return { at: [ax, side, level(x) + az], tip: a };
      }
      const k = Math.max(0, (u - 0.62) / 0.38);
      const a = off * k * k;
      const [ax, az] = rolled(x, a);
      return { at: [ax, side, level(x) + az], tip: a };
    }
    const k = (p - STANCE) / (1 - STANCE);
    const from = rolled(ahead - reach, off);
    const e = k * k * (3 - 2 * k);
    const goal = land > 0 ? rolled(reach + ahead, land) : [reach + ahead, 0];
    const x = from[0] + (goal[0] - from[0]) * e;
    const clear = 0.05 + Math.abs(slope) * 0.12;
    const z =
      from[1] * (1 - k) ** 2 + goal[1] * k * k + clear * s1(k * Math.PI);
    const tip = k < 0.5 ? off * (1 - k / 0.5) ** 2 : land * ((k - 0.5) / 0.5);
    // The floor under the foot, from where it left to where it lands. Not under the ankle: that
    // one is already ahead of the toes, and the foot would jump as it leaves a stair.
    const under = ahead - reach + e * reach * 2;
    return { at: [x, side, level(under) + z], tip };
  };
  const l = foot(cycle, -0.085);
  const r = foot(cycle + 0.5, 0.085);
  // Lowest as a foot lands, highest as the other one passes it.
  const rise = 0.023;
  const bob = -Math.cos(turn * 2 * (cycle - 0.04)) * rise;
  // As high as both legs reach while both feet are down, and never higher than the one that
  // carries the weight reaches now.
  const top = (c: number, ahead2: number) => {
    const [x, , z] = foot(c, 0).at;
    return (
      Math.sqrt(Math.max(0, (LEG * 1.985) ** 2 - (x - ahead2) ** 2)) + ANKLE + z
    );
  };
  const both = Math.min(top(0, HIPS), top(0.5, -HIPS));
  const swing = Math.cos(turn * cycle);
  const hip = Math.min(
    both + rise + bob,
    top(cycle, swing * HIPS),
    top(cycle + 0.5, -swing * HIPS),
  );
  const lean = 0.03 + (len - 0.9) * 0.05 + Math.max(0, slope) * 0.05;
  const chest: L = [lean, 0, hip + 0.48];
  const twist = -swing * 0.05 * (hold === "both" ? 0.4 : 1);
  /** `s` is 1 with the arm all the way ahead and -1 with it all the way back */
  const arm = (s: number, side: number): L => {
    const up = 0.05 + s * (0.17 + len * 0.14);
    const bent = 0.34 + (s + 1) * 0.13;
    const out = 0.05;
    return [
      chest[0] + (twist * -side) / SHOULDER + ARM * (s1(up) + s1(up + bent)),
      side + Math.sign(side) * out,
      chest[2] - ARM * (Math.cos(up) + Math.cos(up + bent)),
    ];
  };
  const lh = arm(-swing, -SHOULDER);
  const rh = arm(swing, SHOULDER);
  const give = bob * 0.5;
  return {
    hip: [0, 0, hip],
    chest,
    head: [lean + 0.045, 0, hip + 0.76 - bob * 0.4],
    hands:
      hold === "both"
        ? [
            [0.37, -0.18, chest[2] - 0.34 + give],
            [0.37, 0.18, chest[2] - 0.34 + give],
          ]
        : hold === "one"
          ? [lh, [0.3, 0.15, chest[2] - 0.27 + give]]
          : [lh, rh],
    feet: [l.at, r.at],
    tip: [l.tip, r.tip],
    twist,
    hips: swing * HIPS,
    elbows: hold ? 0.2 : 0.06,
  };
}

/** The joint between two ends, bent towards `way`. */
function joint(a: L, b: L, l: number, way: L): L {
  const d: L = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len = Math.hypot(...d) || 0.001;
  const out = Math.sqrt(Math.max(0, l * l - (len / 2) ** 2));
  // Only the part of `way` that stands square to the limb bends it.
  const k = (way[0] * d[0] + way[1] * d[1] + way[2] * d[2]) / (len * len);
  const w: L = [way[0] - d[0] * k, way[1] - d[1] * k, way[2] - d[2] * k];
  const wl = Math.hypot(...w) || 1;
  return [
    a[0] + d[0] / 2 + (w[0] / wl) * out,
    a[1] + d[1] / 2 + (w[1] / wl) * out,
    a[2] + d[2] / 2 + (w[2] / wl) * out,
  ];
}

/**
 * Every joint of one side, 0 for the left. An elbow only bends so that the forearm comes forward,
 * and a knee so that the shin goes back, wherever the hand or the foot is.
 */
export function limbs(p: Pose, i: 0 | 1): { arm: L[]; leg: L[] } {
  const side = i ? 1 : -1;
  const shoulder: L = [
    p.chest[0] - side * (p.twist ?? 0),
    p.chest[1] + side * SHOULDER,
    p.chest[2],
  ];
  const hand = p.hands[i];
  const [hx, , hz] = hand.map((v, n) => v - shoulder[n]);
  const elbow = joint(shoulder, hand, ARM, [
    hz,
    side * (p.elbows ?? ELBOWS) * Math.hypot(hx, hz),
    -hx,
  ]);
  const hip: L = [
    p.hip[0] - side * (p.hips ?? 0),
    p.hip[1] + side * 0.085,
    p.hip[2],
  ];
  const [x, y, z] = p.feet[i];
  const ankle: L = [x, y, z + ANKLE];
  const knee = joint(hip, ankle, LEG, [hip[2] - ankle[2], 0, x - hip[0]]);
  const a = p.tip?.[i] ?? 0;
  const toe: L = [
    x + FOOT[0] * Math.cos(a) + FOOT[1] * Math.sin(a),
    y,
    ankle[2] + FOOT[1] * Math.cos(a) - FOOT[0] * Math.sin(a),
  ];
  return { arm: [shoulder, elbow, hand], leg: [hip, knee, ankle, toe] };
}
