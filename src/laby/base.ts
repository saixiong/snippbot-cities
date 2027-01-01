/** Small sums that know no city. Up is y; a turn of 0 looks to the viewer (+z). */
import { seedSin } from "./seed-sin";

export type V3 = [number, number, number];
export const TAU = Math.PI * 2;
/** The same number for the same question, from 0 to 1. */
export const dice = (n: number) => {
  const x = seedSin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const choose = <T>(list: readonly T[], n: number): T =>
  list[Math.floor(dice(n) * list.length) % list.length];
export const last = <T>(list: readonly T[]): T => list[list.length - 1];
export const seedOf = (id: string) => {
  let h = 7;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 99991;
  return h;
};

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: V3): V3 => mul(a, 1 / (len(a) || 1));
export const far = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const flat = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[2] - b[2]);
export const lerp = (a: V3, b: V3, t: number): V3 => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
];
/** Round the Tree: turn, distance and height. */
export const polar = (turn: number, r: number, y: number): V3 => [
  Math.sin(turn) * r,
  y,
  Math.cos(turn) * r,
];
export const turnOf = (p: V3) => Math.atan2(p[0], p[2]);
/** The short way from one turn to another. */
export const turnGap = (a: number, b: number) => {
  const d = (((b - a) % TAU) + TAU * 1.5) % TAU;
  return d - Math.PI;
};

/** Soft noise in space, -1 to 1. */
const hash = (x: number, y: number, z: number) => {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
export const noise = (x: number, y: number, z: number) => {
  // the same sums as ever, in the same order, without making arrays: the city calls this millions of times
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  const tu = x - i, tv = y - j, tw = z - k;
  const u = tu * tu * (3 - 2 * tu), v = tv * tv * (3 - 2 * tv), w = tw * tw * (3 - 2 * tw);
  let s = 0;
  for (let c = 0; c < 8; c++) {
    const a = c & 1, b = (c >> 1) & 1, d = c >> 2;
    s +=
      hash(i + a, j + b, k + d) *
      (a ? u : 1 - u) *
      (b ? v : 1 - v) *
      (d ? w : 1 - w);
  }
  return s * 2 - 1;
};
export const fbm = (x: number, y: number, z: number) =>
  noise(x, y, z) * 0.6 + noise(x * 2.1, y * 2.1, z * 2.1) * 0.28 + noise(x * 4.3, y * 4.3, z * 4.3) * 0.12;

/** A soft line through points, in steps of about `step`. */
export const curve = (pts: readonly V3[], step = 3): V3[] => {
  const out: V3[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [p0, p1, p2, p3] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
    const n = Math.max(1, Math.round(far(p1, p2) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const at = (j: 0 | 1 | 2) =>
        0.5 *
        (2 * p1[j] +
          (p2[j] - p0[j]) * t +
          (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t +
          (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t * t * t);
      out.push([at(0), at(1), at(2)]);
    }
  }
  out.push([...pts[pts.length - 1]] as V3);
  return out;
};
export const lengthOf = (pts: readonly V3[]) => {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += far(pts[i - 1], pts[i]);
  return s;
};
/** The point `d` along a line, and the way it runs there. */
export const along = (pts: readonly V3[], d: number): { p: V3; dir: V3; i: number; t: number } => {
  let left = Math.max(0, d);
  for (let i = 1; i < pts.length; i++) {
    const l = far(pts[i - 1], pts[i]);
    if (left <= l || i === pts.length - 1) {
      const t = l ? Math.min(1, left / l) : 0;
      return { p: lerp(pts[i - 1], pts[i], t), dir: unit(sub(pts[i], pts[i - 1])), i: i - 1, t };
    }
    left -= l;
  }
  return { p: pts[0], dir: [0, 0, 1], i: 0, t: 0 };
};
/** The nearest point of a line, seen from above when `level`. */
export const nearest = (pts: readonly V3[], q: V3, level = false) => {
  let best = { off: Infinity, d: 0, p: pts[0] };
  let run = 0;
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]];
    const d = sub(b, a);
    const e = sub(q, a);
    if (level) d[1] = e[1] = 0;
    const l2 = dot(d, d) || 1;
    const t = clamp(dot(e, d) / l2);
    const p = lerp(a, b, t);
    const off = level ? flat(p, q) : far(p, q);
    const l = far(a, b);
    if (off < best.off) best = { off, d: run + l * t, p };
    run += l;
  }
  return best;
};
