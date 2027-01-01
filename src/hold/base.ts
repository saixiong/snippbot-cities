/** Small sums that know no city: the same number for the same question, and footprints that don't stand in each other. */
export type XZ = [number, number];
export type P3 = [number, number, number];
export const RAD = Math.PI / 180;
/** One row of windows is one floor. */
export const ROW = 1.75;

/** The same number for the same question, from 0 to 1. */
export const dice = (n: number) => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const choose = <T>(list: readonly T[], n: number) =>
  list[Math.floor(dice(n) * list.length) % list.length];

/** What a building covers: `w` across the way it looks, `d` along it. */
export interface Box {
  x: number;
  z: number;
  face: number;
  w: number;
  d: number;
}
export const corners = (b: Box): XZ[] =>
  [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([i, j]) => {
    const [r, o] = [(i * b.w) / 2, (j * b.d) / 2];
    return [
      b.x + Math.cos(b.face) * r + Math.sin(b.face) * o,
      b.z - Math.sin(b.face) * r + Math.cos(b.face) * o,
    ];
  });
/** From a point to the nearest wall. Inside it is 0. */
export const reach = (b: Box, x: number, z: number) => {
  const [dx, dz] = [x - b.x, z - b.z];
  const r = Math.cos(b.face) * dx - Math.sin(b.face) * dz;
  const o = Math.sin(b.face) * dx + Math.cos(b.face) * dz;
  return Math.hypot(
    Math.max(0, Math.abs(r) - b.w / 2),
    Math.max(0, Math.abs(o) - b.d / 2),
  );
};
/** How deep two buildings stand in each other. Below 0 they don't. */
export const overlap = (a: Box, b: Box) => {
  const [A, B] = [corners(a), corners(b)];
  let least = Infinity;
  for (const f of [a.face, b.face])
    for (const [ux, uz] of [
      [Math.cos(f), -Math.sin(f)],
      [Math.sin(f), Math.cos(f)],
    ]) {
      const p = A.map((c) => c[0] * ux + c[1] * uz);
      const q = B.map((c) => c[0] * ux + c[1] * uz);
      least = Math.min(
        least,
        Math.min(Math.max(...p), Math.max(...q)) -
          Math.max(Math.min(...p), Math.min(...q)),
      );
    }
  return least;
};
/** From a point to a line of points, seen from above. */
export const toLine = (
  pts: readonly (readonly number[])[],
  x: number,
  z: number,
) => {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]];
    const [az, bz] = [a[a.length - 1], b[b.length - 1]];
    const l = (b[0] - a[0]) ** 2 + (bz - az) ** 2;
    const t = l
      ? clamp(((x - a[0]) * (b[0] - a[0]) + (z - az) * (bz - az)) / l)
      : 0;
    best = Math.min(
      best,
      (a[0] + (b[0] - a[0]) * t - x) ** 2 + (az + (bz - az) * t - z) ** 2,
    );
  }
  return Math.sqrt(best);
};
/** A soft line through points, `many` steps between two. */
export const curve = (pts: readonly number[][], many: number): number[][] => {
  const out: number[][] = [];
  const P = (i: number) => pts[clamp(i, 0, pts.length - 1)];
  for (let i = 0; i < pts.length - 1; i++)
    for (let s = 0; s < many; s++) {
      const t = s / many;
      const [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)];
      out.push(
        b.map(
          (_, k) =>
            0.5 *
            (2 * b[k] +
              (c[k] - a[k]) * t +
              (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
              (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3),
        ),
      );
    }
  out.push([...pts[pts.length - 1]]);
  return out;
};
