/**
 * The Guest: an elder dragon nobody can name (USER_DIRECTION_DRAGON.md). Its skeleton is not complete and not in a
 * pose: the people moved its bones where the city needed them. Its upturned skull is the arena on its spire (`dragon.ts`);
 * its ribs were set up between two rows of pillars over the grandest covered bridge; its spine is a stair into the fog,
 * blade-spined vertebrae getting smaller towards a tail; a forefoot still grips one tower, three toes and a thumb claw;
 * the long finger bone of a wing is the longest bridge; the lower jaw is a toothed bridge; big bones are hollowed into
 * homes; small ones lie strewn about, stuck in the rock. Every bone could belong to this one animal.
 */
import { add, cos, curve, dice, len, mix, sin, sub, TAU, unit, type P3 } from "./base";
import { toSkull as onSkull, toWorld as skullWorld } from "./dragon";

export const FACING = 1.083;
const F: P3 = [sin(FACING), 0, cos(FACING)];
const R: P3 = [-F[2], 0, F[0]];
/** Where the skull's spire stands. The rest of the bones are laid out from here, as the old city map does. */
export const HEAD: P3 = [30, 206, -60];
/** `back` of the skull, so far to its right, so high. */
export const bone = (back: number, right: number, y: number): P3 => [
  HEAD[0] - F[0] * back + R[0] * right,
  y,
  HEAD[2] - F[2] * back + R[2] * right,
];
export const AHEAD = F,
  RIGHT = R;

// ── the spine: over the ribs, then down into the fog ─────────────────
export const BACK = curve(
  [
    bone(150, 0, 246),
    bone(190, 0, 243),
    bone(230, 0, 236),
    bone(270, 0, 224),
    bone(308, 0, 206),
    bone(340, 0, 178),
    bone(364, 0, 143),
    bone(382, 0, 104),
    bone(395, 0, 62),
    bone(404, 0, 18),
    bone(409, 0, -28),
    bone(411, 0, -80),
  ],
  12,
);
export interface Vertebra {
  at: P3;
  /** the way the back goes on from here */
  to: P3;
  size: number;
  part: "ribs" | "stair";
  /** in the stair: 1 is the uppermost */
  n: number;
}
export const VERTEBRAE: Vertebra[] = (() => {
  const out: Vertebra[] = [];
  let next = 0;
  let gone = 0;
  let n = 0;
  const total = BACK.slice(1).reduce((s, p, i) => s + len(sub(p, BACK[i])), 0);
  for (let i = 0; i < BACK.length - 1; i++) {
    const d = sub(BACK[i + 1], BACK[i]);
    const l = len(d);
    while (next < gone + l) {
      const at = add(BACK[i], d, (next - gone) / l);
      const back = -((at[0] - HEAD[0]) * F[0] + (at[2] - HEAD[2]) * F[2]);
      const part = back < 303 ? "ribs" : "stair";
      // Big where the ribs hung, smaller and smaller towards the tail.
      const size = mix(1.3, 0.62, next / total);
      out.push({ at, to: unit(d), size, part, n: part === "stair" ? ++n : 0 });
      next += 17 * size;
    }
    gone += l;
  }
  return out;
})();
export const RIBBED = VERTEBRAE.filter((v) => v.part === "ribs");

/**
 * The neck: four long, low neck vertebrae people strung on two cables from the first vertebra of the back down to the
 * back of the skull, so that the animal holds together (lead's review, 27 Dec: "the skull seems cut off from the spine").
 * The cables are made fast round the first vertebra and pinned into the skull with iron; the vertebrae hang on them,
 * nearly touching, and riggers walk the planks laid on their backs. `a` and `b` are the cables' two ends on the
 * middle line; the vertebrae lie along the curve between, each turned along it.
 */
export const NECK = (() => {
  const v = VERTEBRAE[0];
  const a = add(v.at, v.to, -15 * v.size);
  // The back of the skull: the first bone met going forward a little to the side away from the free horn (which curls
  // up on +z of the bowl), a little under its rim, so the neck doesn't cross the horn (review 9).
  const SIDE = -14;
  let b: P3 = a;
  for (let x = -150; x < 0; x += 0.5) {
    const w = skullWorld([x, 2, SIDE]);
    if (onSkull(w) < 0.5) {
      b = skullWorld([x - 0.5, 2, SIDE]);
      break;
    }
  }
  const sag = 0.03 * Math.hypot(b[0] - a[0], b[2] - a[2]);
  const at = (t: number): P3 => add(add(a, sub(b, a), t), [0, -1, 0], sag * 4 * t * (1 - t));
  const n = 4;
  const bones = Array.from({ length: n }, (_, i) => {
    const t = (i + 0.5) / n;
    const to = unit(sub(at(t + 0.02), at(t - 0.02)));
    return { at: at(t), to, size: mix(1.15, 1.0, i / (n - 1)), t };
  });
  return { a, b, sag, at, bones, long: len(sub(b, a)) };
})();

/** Where the pillars under the ribs stand: two rows of five. People set the ribs up between them. */
export const PILLARS: { back: number; side: 1 | -1; top: number }[] = [0, 1, 2, 3, 4].flatMap((i) =>
  ([1, -1] as const).map((side) => ({ back: 160 + i * 30, side, top: 138 - i * 3 + (side > 0 ? -7 : 5) })),
);
export const ROW_AT = 66;
/** Every rib: deep, curved and keeled as a dragon's, from the spine down to the head of the pillar that holds it. */
export const RIBS: { side: 1 | -1; n: number; pts: P3[]; thick: number[] }[] = RIBBED.flatMap((v, n) =>
  ([1, -1] as const).map((side) => {
    const back = -((v.at[0] - HEAD[0]) * F[0] + (v.at[2] - HEAD[2]) * F[2]);
    const mine = PILLARS.filter((p) => p.side === side).sort(
      (a, b) => Math.abs(a.back - back - 6) - Math.abs(b.back - back - 6),
    )[0];
    // The middle ribs are the longest; they sweep back as they go down, as a dragon's do.
    const wide = 1 - 0.18 * Math.abs(n / Math.max(1, RIBBED.length - 1) - 0.4);
    const foot = mine.back + (back + 6 - mine.back) * 0.3;
    const pts = curve(
      [
        add(add(v.at, R, side * 6), [0, 1, 0], -2),
        bone(back + 4, side * 40 * wide, v.at[1] + 8),
        bone(back + 10, side * 76 * wide, v.at[1] - 14),
        bone(back + 16, side * 90 * wide, v.at[1] - 52),
        bone(back + 14, side * 84 * wide, v.at[1] - 84),
        bone(foot, side * ROW_AT, mine.top - 1),
      ],
      6,
    );
    const last = pts.length - 1;
    // Flat and broad near the spine, thinner along the curve, a knob where it sits on the pillar.
    return { side, n, pts, thick: pts.map((_, i) => 3.6 - 1.3 * sin((i / last) * Math.PI) + (i > last - 3 ? 1 : 0)) };
  }),
);

// ── the claw ─────────────────────────────────────────────────────────
/** The tower the forefoot grips. */
export const CLAW_TOWER = { at: bone(-92, 398, 0), r: 20, top: 150 };
export interface Toe {
  /** from the wrist to the tip of the talon, which is in the rock */
  pts: P3[];
  knuckles: P3[];
  thick: number;
  thumb: boolean;
}
/** Three toes over the crown and down the sides, a thumb claw the other way, the talons sunk in the rock. */
export const CLAW: { wrist: P3; toes: Toe[] } = (() => {
  const { at, r, top } = CLAW_TOWER;
  const wrist: P3 = [at[0] - F[0] * 8, top + 20, at[2] - F[2] * 8];
  const heading = Math.atan2(F[0], F[2]);
  const toes = [-1.3, 0, 1.3, Math.PI].map((da, i): Toe => {
    const thumb = i === 3;
    const a = heading + da;
    const o = (k: number, y: number): P3 => [at[0] + sin(a) * (r + k), top + y, at[2] + cos(a) * (r + k)];
    const long = thumb ? 0.62 : i === 1 ? 1.12 : 1;
    // Over the rim, bowed out, curling round the tower as they go down, the talon hooked into the rock.
    const o2 = (k: number, y: number, turn: number): P3 => [at[0] + sin(a + turn) * (r + k), top + y, at[2] + cos(a + turn) * (r + k)];
    const knuckles = [o(-r * 0.3, 10), o(4, 5.5), o2(10, -8 * long, 0.12), o2(9.5, -22 * long, 0.26)];
    const talon = [o2(5.5, -31 * long, 0.36), o2(-3.5, -36 * long, 0.42)];
    return { pts: [wrist, ...knuckles, ...talon], knuckles, thick: thumb ? 2.6 : 3.3, thumb };
  });
  return { wrist, toes };
})();

// ── single great bones laid down as bridges ──────────────────────────
/** The long finger bone of a wing: the longest single bridge, polished and terrible in the rain. */
export const WING = { a: bone(40, 210, 0), b: bone(140, 250, 0), top: 176 };
/** The lower jaw: a toothed bridge, its two halves joined at the chin, laid over a gap far from the skull. */
export const JAW = { a: [-430, 0, 250] as P3, b: [-372, 0, 214] as P3, top: 120 };

// ── hollow bones, lived in ───────────────────────────────────────────
export interface Hollow {
  id: string;
  kind: "thigh" | "arm" | "vertebra" | "horn";
  /** where it stands, roughly; the plan sets it on rock */
  at: [number, number];
  long: number;
  r: number;
  /** how it lies: 0 flat across a crown, more and it leans against its rock */
  lean: number;
  turn: number;
}
export const HOLLOWS: Hollow[] = [
  { id: "great thighbone", kind: "thigh", at: [-150, -250], long: 78, r: 7.5, lean: 0, turn: 0.4 },
  { id: "thighbone house", kind: "thigh", at: [300, 160], long: 64, r: 6.5, lean: 0.06, turn: 2.1 },
  { id: "upper arm", kind: "arm", at: [-330, -40], long: 56, r: 6, lean: 0.9, turn: 1.2 },
  { id: "upper arm row", kind: "arm", at: [520, -150], long: 50, r: 5.5, lean: 0.75, turn: 4.4 },
  { id: "big vertebra inn", kind: "vertebra", at: [120, 210], long: 16, r: 13, lean: 0, turn: 0.7 },
  { id: "vertebra hall", kind: "vertebra", at: [-520, 150], long: 14, r: 11, lean: 0, turn: 2.6 },
  { id: "horn tower", kind: "horn", at: [380, -330], long: 60, r: 8, lean: 1.1, turn: 3.6 },
  { id: "horn lofts", kind: "horn", at: [-250, 320], long: 48, r: 6.5, lean: 0.95, turn: 5.2 },
];

// ── strewn about ─────────────────────────────────────────────────────
export interface Loose {
  kind: "tooth" | "claw" | "knuckle" | "rib" | "horn tip" | "tail bone";
  long: number;
  r: number;
  /** how much of its length is in the rock: from a third to nine tenths */
  inRock: number;
  seed: number;
}
const LOOSE_KINDS: Loose["kind"][] = ["tooth", "claw", "knuckle", "rib", "horn tip", "tail bone"];
export const LOOSE: Loose[] = Array.from({ length: 90 }, (_, i) => {
  const kind = LOOSE_KINDS[i % LOOSE_KINDS.length];
  const size = { tooth: [7, 1.6], claw: [10, 2], knuckle: [6, 2.6], rib: [30, 2.2], "horn tip": [16, 2.8], "tail bone": [9, 3] }[kind];
  const s = mix(0.7, 1.5, dice(i * 3.1 + 7));
  return { kind, long: size[0] * s, r: size[1] * s, inRock: mix(0.38, 0.8, dice(i * 1.7 + 2)), seed: 6000 + i * 7.3 };
});

/** All of the big bones as thick lines, for whoever has to keep clear of them. The skull keeps clear by its own solid. */
export const BONES: { id: string; a: P3; b: P3; r: number }[] = [
  ...VERTEBRAE.slice(0, -1).map((v, i) => ({ id: "spine", a: v.at, b: VERTEBRAE[i + 1].at, r: 11 * v.size })),
  ...RIBS.flatMap((r) => r.pts.slice(0, -1).map((p, i) => ({ id: "rib", a: p, b: r.pts[i + 1], r: 4.2 }))),
  ...CLAW.toes.flatMap((t) => t.pts.slice(0, -2).map((p, i) => ({ id: "claw", a: p, b: t.pts[i + 1], r: t.thick + 0.8 }))),
];
export { TAU };
