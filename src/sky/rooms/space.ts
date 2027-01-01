/** How empty a floor is: the widest round spot on it where nothing stands and nobody is. */
import { STEP, type Grid } from "../layout";
import type { P2 } from "../shape";

/**
 * The middle and the radius of the widest round spot of free squares, in room units: as far as one can get from
 * whatever stands, from the walls and from the edge of the floor. Two passes over the grid, each square taking the
 * nearest taken square of its neighbours (near enough to the true distance for a floor of furniture).
 */
export function emptiest(g: Grid): { at: P2; r: number } {
  const { nx, nz, ok } = g;
  const n = nx * nz;
  // The nearest square that is taken, or the edge just outside the grid.
  const sx = new Float32Array(n);
  const sz = new Float32Array(n);
  const d = new Float32Array(n);
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const c = j * nx + i;
      if (!ok[c]) {
        [sx[c], sz[c], d[c]] = [i, j, 0];
        continue;
      }
      // The edge of the grid counts as a wall.
      const edge = [
        [-1, j],
        [nx, j],
        [i, -1],
        [i, nz],
      ].reduce((b, e) => (Math.hypot(e[0] - i, e[1] - j) < Math.hypot(b[0] - i, b[1] - j) ? e : b));
      [sx[c], sz[c], d[c]] = [edge[0], edge[1], Math.hypot(edge[0] - i, edge[1] - j)];
    }
  const look = (i: number, j: number, a: number, b: number) => {
    const [p, q] = [i + a, j + b];
    if (p < 0 || q < 0 || p >= nx || q >= nz) return;
    const c = j * nx + i;
    const o = q * nx + p;
    const e = Math.hypot(sx[o] - i, sz[o] - j);
    if (e < d[c]) [sx[c], sz[c], d[c]] = [sx[o], sz[o], e];
  };
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      if (!ok[j * nx + i]) continue;
      look(i, j, -1, 0);
      look(i, j, 0, -1);
      look(i, j, -1, -1);
      look(i, j, 1, -1);
    }
  for (let j = nz - 1; j >= 0; j--)
    for (let i = nx - 1; i >= 0; i--) {
      if (!ok[j * nx + i]) continue;
      look(i, j, 1, 0);
      look(i, j, 0, 1);
      look(i, j, 1, 1);
      look(i, j, -1, 1);
    }
  let best = 0;
  let at = 0;
  for (let c = 0; c < n; c++)
    if (ok[c] && d[c] > best) [best, at] = [d[c], c];
  // From the middle of a square to the edge of the taken one.
  return { at: g.at(at % nx, Math.floor(at / nx)), r: Math.max(0, (best - 0.5) * STEP) };
}
