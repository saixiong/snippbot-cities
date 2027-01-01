/**
 * Leaves for the eye: what a tuft is made of within about 40 units (leaves.ts NEAR). Each leaf is a strip of points bent
 * along its midrib and cupped across it; its outline (pointed, lobed, cut into leaflets) and its veins are drawn by the
 * skin from the leaf's own coordinates (`leaf`: across in shares of its widest half, along 0..1, outline, hue), so a few triangles carry a
 * whole fern frond. From afar the old flat tufts stay as they were.
 */
import type { V3 } from "../base";

/** Outlines the skin knows (skin.ts leafEdge). 0 is no outline: the old flat leaf. */
export const OUTLINE = {
  /** broad, with a long drip tip: the big rainforest leaf */
  drip: 1,
  /** cut into rounded lobes, as a fig's */
  lobed: 2,
  /** long and narrow, hanging */
  lance: 3,
  /** round, with a notch where the stalk meets it */
  round: 4,
  /** heart-shaped, two lobes at the stalk */
  heart: 5,
  /** a fern frond: a stalk with leaflets, each lobed again */
  frond: 6,
  /** a palm's feather: many narrow leaflets */
  feather: 7,
  /** a petal, round at its end */
  petal: 8,
  /** a blade of grass or reed, folded along its middle */
  blade: 9,
  /** hanging moss: a fringe of thin strands of many lengths */
  beard: 10,
  /** a far card's leaf: a lens pointed at both ends that fits inside the card's four sides (no straight edge seen) */
  lens: 11,
} as const;
export type Outline = keyof typeof OUTLINE;

export interface Blade {
  /** where it grows from, in the tuft's own room */
  root: V3;
  dir: V3;
  long: number;
  wide: number;
  /** how far the midrib falls towards the tip, as a share of the length */
  bend: number;
  twist: number;
  /** brightness at its tip, as the old leaves had (`shine`) */
  light: number;
  outline: Outline;
  /** how much it is cupped across (edges up), as a share of its width; below 0 the edges hang */
  cup?: number;
  /** folded along the midrib like a V instead of round */
  fold?: boolean;
  /** -1 bluer and darker, 1 yellower: what makes one leaf differ from the next */
  hue?: number;
  rows?: number;
  cols?: number;
}

/** How wide each outline is at `v` (0 at the stalk, 1 at the tip), as a share of its widest: the strip the skin cuts. */
export const envelope = (o: Outline, v: number) => {
  const s = (x: number) => Math.sin(Math.PI * Math.min(1, Math.max(0, x)));
  switch (o) {
    case "round":
      return Math.max(0, 1 - (2 * v - 1) ** 2) ** 0.4;
    case "heart":
      return Math.max(s(v ** 0.62) ** 0.7, v < 0.3 ? 0.8 : 0);
    case "blade":
      return Math.min(1, (1 - v) * 1.6) ** 0.8 * Math.min(1, 0.35 + v * 6);
    case "petal":
      return s(v ** 0.55) ** 0.6 * Math.min(1, 0.2 + v * 3);
    case "lance":
      return s(v ** 0.6) ** 0.9;
    case "beard":
      return 1;
    case "lens":
      return 0.6 * Math.sin(Math.PI * v);
    case "frond":
    case "feather":
      return Math.max(0.12, s(v ** 0.62) ** 1.1);
    default:
      return Math.max(0.1, s(v ** 0.72) ** 0.75);
  }
};

export interface BladeMesh {
  pos: number[];
  nor: number[];
  shine: number[];
  /** across, along, outline, hue */
  leaf: number[];
  /** the leaf's middle in the tuft's room, and how far it reaches from there: a leaf at the eye draws back into it */
  root: number[];
  idx: number[];
}
export const bladeMesh = (): BladeMesh => ({ pos: [], nor: [], shine: [], leaf: [], root: [], idx: [] });

const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const crossV = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Where the rows of a leaf lie along it: closer together at the stalk and the tip, where the outline turns fast. */
export const rowAt = (j: number, rows: number) => 0.5 - 0.5 * Math.cos((Math.PI * j) / rows);
/** The strip is a little wider than the leaf, so that the skin cuts a smooth outline out of it, never a polygon's. */
export const STRIP = { k: 1.12, add: 0.1 };
/** For the tufts a little farther off (NEAR to about 110 units), whose leaves have only three rows: a wider strip. */
export const MID_STRIP = { k: 1.25, add: 0.3 };
/** One leaf into the mesh. The face that looks up out of the leaf (its upper side) is the front face. */
export const blade = (m: BladeMesh, b: Blade, strip = STRIP) => {
  const d = norm(b.dir);
  // the same frame as the old flat leaves, so that near and far tufts have one outline
  let s: V3 = [d[2], 0, -d[0]];
  const sl = Math.hypot(...s) || 1;
  s = Math.abs(d[1]) > 0.98 ? [Math.cos(b.twist), 0, Math.sin(b.twist)] : (s.map((x) => x / sl) as V3);
  let u = crossV(d, s);
  const [c, q] = [Math.cos(b.twist), Math.sin(b.twist)];
  s = [s[0] * c + u[0] * q, s[1] * c + u[1] * q, s[2] * c + u[2] * q];
  u = norm(crossV(d, s));
  const rows = b.rows ?? 5;
  const cols = b.cols ?? 5;
  const cup = b.cup ?? 0.18;
  const half = b.wide / 2;
  const room = (t: number) => envelope(b.outline, t) * strip.k + strip.add;
  const at = (x: number, t: number): V3 => {
    const w = half * room(t);
    const across = x * w;
    // the midrib falls away towards the tip, and the leaf is cupped (or folded) across it
    const lift = (b.fold ? Math.abs(x) : x * x) * cup * half * 2 - b.bend * b.long * t * t;
    return [
      b.root[0] + d[0] * b.long * t + s[0] * across + u[0] * lift,
      b.root[1] + d[1] * b.long * t + s[1] * across + u[1] * lift,
      b.root[2] + d[2] * b.long * t + s[2] * across + u[2] * lift,
    ];
  };
  const mid = at(0, 0.5);
  const base = m.pos.length / 3;
  const e = 1e-3;
  // as far as the leaf reaches from its middle: one that is long draws back sooner (leaves.ts drawBack)
  let reach = 0;
  for (let j = 0; j <= rows; j++)
    for (const x of [-1, 0, 1]) {
      const p = at(x, rowAt(j, rows));
      reach = Math.max(reach, Math.hypot(p[0] - mid[0], p[1] - mid[1], p[2] - mid[2]));
    }
  for (let j = 0; j <= rows; j++) {
    const t = rowAt(j, rows);
    for (let i = 0; i <= cols; i++) {
      const x = (i / cols) * 2 - 1;
      const p = at(x, t);
      m.pos.push(...p);
      // the normal of the bent surface itself, pointing out of its upper side
      const du = norm([at(x + e, t)[0] - at(x - e, t)[0], at(x + e, t)[1] - at(x - e, t)[1], at(x + e, t)[2] - at(x - e, t)[2]]);
      const t0 = Math.max(0, t - e), t1 = Math.min(1, t + e);
      const dv = norm([at(x, t1)[0] - at(x, t0)[0], at(x, t1)[1] - at(x, t0)[1], at(x, t1)[2] - at(x, t0)[2]]);
      let n = norm(crossV(dv, du));
      if (n[0] * u[0] + n[1] * u[1] + n[2] * u[2] < 0) n = [-n[0], -n[1], -n[2]];
      m.nor.push(...n);
      // as the old leaves: darker at the stalk, brighter at the tip
      m.shine.push(b.light * (0.62 + 0.5 * t));
      // across in shares of the widest half: the skin's outline is measured in these
      m.leaf.push(x * room(t), t, OUTLINE[b.outline], b.hue ?? 0);
      m.root.push(...mid, reach);
    }
  }
  const w = cols + 1;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = base + j * w + i;
      // ordered so that the front face is the upper side
      m.idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
    }
};

/**
 * The outline as the skin cuts it (skin.ts leafIn, the same sums): above 0 is leaf. Kept here for the checks, which
 * ask that every outline lies within its strip and is no strip itself. Change both together.
 */
export const inside = (o: Outline, v: number, a: number): number => {
  const S = (x: number) => Math.sin(3.14159 * Math.min(1, Math.max(0, x)));
  const ss = (e0: number, e1: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  const fract = (x: number) => x - Math.floor(x);
  const k = OUTLINE[o];
  if (k === 4) {
    const e = Math.sqrt(Math.max(0, 1 - (2 * v - 1) ** 2));
    return v > 0.3 ? e - a : Math.min(e - a, a - (0.3 - v) * 0.75);
  }
  if (k === 5) {
    let e = S(v ** 0.62) ** 0.7;
    e = Math.max(e, 0.8 * Math.sqrt(Math.max(0, 1 - ((v - 0.12) / 0.2) ** 2)));
    return v > 0.2 ? e - a : Math.min(e - a, a - (0.2 - v) * 1.1);
  }
  if (k === 3) return S(v ** 0.6) ** 0.9 - a;
  if (k === 8) {
    const e = S(v ** 0.55) ** 0.6 * Math.min(1, 0.2 + v * 3);
    return v < 0.92 ? e - a : Math.min(e - a, a - (v - 0.92) * 1.2);
  }
  if (k === 9) return Math.min(1, (1 - v) * 1.6) ** 0.8 * Math.min(1, 0.35 + v * 6) - a;
  if (k === 11) return 0.6 * Math.sin(3.14159 * Math.min(1, Math.max(0, v))) - a;
  if (k === 10) {
    const x = a * 6 + Math.sin(v * 7 + Math.floor(a * 6) * 1.7) * 0.15;
    const end = 0.5 + 0.5 * fract(Math.sin(Math.floor(x) * 78.233) * 43758.5453);
    return Math.min(1 - a, Math.min(end - v, 0.24 * (1 - (0.6 * v) / end) - Math.abs(fract(x) - 0.5)));
  }
  if (k === 6 || k === 7) {
    const env = S(v ** 0.62) ** 1.25 * ss(0.04, 0.16, v);
    const n = k === 6 ? 15 : 24;
    const x = fract(v * n - a * (k === 6 ? 1.3 + a * 2.2 : 2.4)) - 0.5;
    const pw = (k === 6 ? 0.38 * (0.86 + 0.14 * Math.sin(a * 40)) : 0.22) * (1 - (0.7 * a) / Math.max(env, 0.05));
    return Math.max(0.045 - a, Math.min(env - a, pw - Math.abs(x)));
  }
  let env = S(v ** (k === 2 ? 0.8 : 0.72)) ** (k === 2 ? 0.7 : 0.75);
  if (k === 2) return env * (0.4 + 0.6 * ss(0.15, 0.85, 0.5 + 0.5 * Math.cos(v * 15.7 - 0.6))) - a;
  env *= 1 + (env - 1) * ss(0.55, 1, v);
  return env * (1 + 0.025 * Math.sin(v * 47)) - a;
};
