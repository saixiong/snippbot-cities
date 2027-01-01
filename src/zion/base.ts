/** Small sums that know no city. */
export type P3 = [number, number, number];
export type XZ = [number, number];
export const TAU = Math.PI * 2;
/**
 * Sine and cosine made of + − × ÷ only, so every engine gets the same bits: Node and Chromium disagree in the last bit of
 * Math.sin and Math.cos about one time in thirty, and that once laid the city out differently in the browser than in the
 * tests. The kernels are fdlibm's; arguments are brought near zero by subtracting π/2 in three parts.
 */
const PIO2 = [1.5707963267341256, 6.077100506303966e-11, 2.0222662487111665e-21];
const kSin = (x: number) => {
  const z = x * x;
  return x + x * z * (-1.66666666666666324348e-1 + z * (8.33333333332248946124e-3 + z * (-1.98412698298579493134e-4 + z * (2.75573137070700676789e-6 + z * (-2.50507602534068634195e-8 + z * 1.58969099521155010221e-10)))));
};
const kCos = (x: number) => {
  const z = x * x;
  return 1 - 0.5 * z + z * z * (4.16666666666666019037e-2 + z * (-1.38888888888741095749e-3 + z * (2.48015872894767294178e-5 + z * (-2.75573143513906633035e-7 + z * (2.08757232129817482790e-9 + z * -1.13596475577881948265e-11)))));
};
const quarter = (x: number): [number, number] => {
  const n = Math.round(x * 0.6366197723675814);
  return [((x - n * PIO2[0]) - n * PIO2[1]) - n * PIO2[2], ((n % 4) + 4) % 4];
};
export const sin = (x: number) => {
  const [r, q] = quarter(x);
  return q === 0 ? kSin(r) : q === 1 ? kCos(r) : q === 2 ? -kSin(r) : -kCos(r);
};
export const cos = (x: number) => {
  const [r, q] = quarter(x);
  return q === 0 ? kCos(r) : q === 1 ? -kSin(r) : q === 2 ? -kCos(r) : kSin(r);
};
/** The same number for the same question, from 0 to 1. */
export const dice = (n: number) => {
  const x = sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const span = (n: number, a: number, b: number) => a + (b - a) * dice(n);
export const choose = <T>(list: readonly T[], n: number) =>
  list[Math.floor(dice(n) * list.length) % list.length];
export const add = (a: P3, b: P3, k = 1): P3 => [
  a[0] + b[0] * k,
  a[1] + b[1] * k,
  a[2] + b[2] * k,
];
export const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: P3, b: P3): P3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const len = (a: P3) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: P3): P3 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const lerp3 = (a: P3, b: P3, t: number): P3 => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
];
export const far = (a: P3, b: P3) => len(sub(a, b));
/** An angle brought between -pi and pi. */
export const wrap = (a: number) => a - TAU * Math.round(a / TAU);
/** A rope between two points: `sag` is how far its middle hangs under the straight line. */
export const hang = (a: P3, b: P3, sag: number, n = 8): P3[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const p = lerp3(a, b, t);
    p[1] -= sag * 4 * t * (1 - t);
    return p;
  });
/** A soft line through points, `many` steps between two. */
export const curve = (pts: readonly P3[], many: number): P3[] => {
  const out: P3[] = [];
  const P = (i: number) => pts[clamp(i, 0, pts.length - 1)];
  for (let i = 0; i < pts.length - 1; i++)
    for (let s = 0; s < many; s++) {
      const t = s / many;
      const [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)];
      out.push(
        [0, 1, 2].map(
          (k) =>
            0.5 *
            (2 * b[k] +
              (c[k] - a[k]) * t +
              (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
              (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3),
        ) as P3,
      );
    }
  out.push([...pts[pts.length - 1]] as P3);
  return out;
};
/** Nearest distance from a point to a piece of a line, and where on it. */
export const toSegment = (p: P3, a: P3, b: P3): [number, number] => {
  const d = sub(b, a);
  const l = dot(d, d);
  const t = l ? clamp(dot(sub(p, a), d) / l) : 0;
  return [far(p, add(a, d, t)), t];
};
/** Soft noise in two and three directions, from -1 to 1. */
const lattice = (x: number, y: number, z: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1;
};
export const noise = (x: number, y: number, z = 0) => {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const s = (t: number) => t * t * (3 - 2 * t);
  const [u, v, w] = [s(x - i), s(y - j), s(z - k)];
  const L = (a: number, b: number, c: number) => lattice(i + a, j + b, k + c);
  return mix(
    mix(mix(L(0, 0, 0), L(1, 0, 0), u), mix(L(0, 1, 0), L(1, 1, 0), u), v),
    mix(mix(L(0, 0, 1), L(1, 0, 1), u), mix(L(0, 1, 1), L(1, 1, 1), u), v),
    w,
  );
};
