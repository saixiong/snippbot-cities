/**
 * A walk over a skin's tent town (tents.ts) that keeps to the open ground the whole way: A* over the town's grid (lanes,
 * squares and the market first, other open hide at a cost), then pulled straight wherever the straight line still runs
 * over open ground only, and set every unit on the hide as drawn. (tents.ts `townRoute` smooths its line by averaging
 * the cells, which cuts corners through the tents beside a bend.)
 */
import type { P3 } from "../base";
import { hideAt, LANE, LOW, MARKET, SQUARE, TOWN, walkableLabel, type Grid } from "../tents";

const LANE_LIKE = new Set([LANE, SQUARE, MARKET]);
/** Per grid, buffers kept between searches (a stamp says which search wrote them). */
const work = new Map<Grid, { best: Float64Array; prev: Int32Array; seen: Uint32Array; stamp: number }>();
class Heap {
  c: number[] = [];
  v: number[] = [];
  push(cost: number, v: number) {
    const { c, v: vs } = this;
    let i = c.length;
    c.push(cost);
    vs.push(v);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (c[p] <= c[i]) break;
      [c[p], c[i]] = [c[i], c[p]];
      [vs[p], vs[i]] = [vs[i], vs[p]];
      i = p;
    }
  }
  pop(): number {
    const { c, v } = this;
    const top = v[0];
    const lc = c.pop()!;
    const lv = v.pop()!;
    if (c.length) {
      c[0] = lc;
      v[0] = lv;
      let i = 0;
      for (;;) {
        const [l, r] = [i * 2 + 1, i * 2 + 2];
        let m = i;
        if (l < c.length && c[l] < c[m]) m = l;
        if (r < c.length && c[r] < c[m]) m = r;
        if (m === i) break;
        [c[m], c[i]] = [c[i], c[m]];
        [v[m], v[i]] = [v[i], v[m]];
        i = m;
      }
    }
    return top;
  }
  get size() {
    return this.c.length;
  }
}
/** Open ground at a point of the town (or the cells of the two ends, which may stand at a yard thing). */
const openAt = (g: Grid, x: number, z: number, ends: Set<number>, near?: (c: number) => boolean) => {
  const [i, j] = g.ij(x, z);
  if (i < 0 || j < 0 || i >= g.n || j >= g.n) return false;
  const c = j * g.n + i;
  return ends.has(c) || walkableLabel(g.l[c]) || (g.l[c] === LOW && !!near?.(c));
};
/** Does the straight line from a to b run over open ground only? */
const clearLine = (g: Grid, a: [number, number], b: [number, number], ends: Set<number>, near?: (c: number) => boolean) => {
  // every cell the line touches, and a body's half width to either side of it
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const n = Math.max(1, Math.ceil(L / 0.1));
  const [px, pz] = L ? [-(b[1] - a[1]) / L, (b[0] - a[0]) / L] : [0, 0];
  for (let k = 0; k <= n; k++) {
    const [x, z] = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
    for (const o of [0, -0.18, 0.18]) if (!openAt(g, x + px * o, z + pz * o, ends, near)) return false;
  }
  return true;
};
/** From a to b over the skin's town; null if no open way joins them (or the skin has no town: then undefined). */
export function townWay(skin: string, a: P3, b: P3): P3[] | null | undefined {
  const t = TOWN[skin];
  if (!t) return undefined;
  const g = t.grid;
  const N = g.n * g.n;
  let w = work.get(g);
  if (!w) work.set(g, (w = { best: new Float64Array(N), prev: new Int32Array(N), seen: new Uint32Array(N), stamp: 0 }));
  const stamp = ++w.stamp;
  const [ai, aj] = g.ij(a[0], a[2]);
  const [bi, bj] = g.ij(b[0], b[2]);
  if (ai < 0 || aj < 0 || bi < 0 || bj < 0 || ai >= g.n || aj >= g.n || bi >= g.n || bj >= g.n) return null;
  // An end in a closed cell (a door's sill against its tent, a work at its yard thing) starts from the open cell
  // nearest it, a step away.
  const open = (i: number, j: number) => {
    let best = -1;
    let bd = Infinity;
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        const [x, y] = [i + di, j + dj];
        if (x < 0 || y < 0 || x >= g.n || y >= g.n) continue;
        const c = y * g.n + x;
        if (walkableLabel(g.l[c]) && di * di + dj * dj < bd) (bd = di * di + dj * dj), (best = c);
      }
    return best >= 0 ? best : j * g.n + i;
  };
  const start = open(ai, aj);
  const goal = open(bi, bj);
  const ends = new Set([start, goal]);
  // Next to either end (a door with its yard things before it, a work at its kettles) one steps between the low
  // things of the yard; nowhere else.
  const nearEnd = (c: number) => {
    const [i, j] = [c % g.n, Math.floor(c / g.n)];
    return Math.max(Math.abs(i - (start % g.n)), Math.abs(j - Math.floor(start / g.n))) <= 3 || Math.max(Math.abs(i - (goal % g.n)), Math.abs(j - Math.floor(goal / g.n))) <= 3;
  };
  const cost = (c: number) => (ends.has(c) || LANE_LIKE.has(g.l[c]) ? 1 : walkableLabel(g.l[c]) ? 2.5 : g.l[c] === LOW && nearEnd(c) ? 6 : Infinity);
  const h = new Heap();
  w.seen[start] = stamp;
  w.best[start] = 0;
  w.prev[start] = -1;
  h.push(0, start);
  const [gi, gj] = [goal % g.n, Math.floor(goal / g.n)];
  const guess = (c: number) => Math.hypot((c % g.n) - gi, Math.floor(c / g.n) - gj);
  let found = false;
  while (h.size) {
    const c = h.pop();
    if (c === goal) {
      found = true;
      break;
    }
    const [ci, cj] = [c % g.n, Math.floor(c / g.n)];
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      const [ni, nj] = [ci + di, cj + dj];
      if (ni < 0 || nj < 0 || ni >= g.n || nj >= g.n) continue;
      const nc = nj * g.n + ni;
      const step = cost(nc);
      if (step === Infinity) continue;
      // no corner cut between two closed cells
      if (di && dj && (cost(cj * g.n + ni) === Infinity || cost(nj * g.n + ci) === Infinity)) continue;
      const nb = w.best[c] + step * (di && dj ? Math.SQRT2 : 1);
      if (w.seen[nc] === stamp && nb >= w.best[nc]) continue;
      w.seen[nc] = stamp;
      w.best[nc] = nb;
      w.prev[nc] = c;
      h.push(nb + guess(nc), nc);
    }
  }
  if (!found) return null;
  const cells: number[] = [];
  for (let c = goal; c !== -1; c = w.prev[c]) cells.push(c);
  cells.reverse();
  const xz = cells.map((c) => g.xz(c % g.n, Math.floor(c / g.n)));
  xz[0] = [a[0], a[2]];
  xz[xz.length - 1] = [b[0], b[2]];
  // Pulled straight: from each corner to the farthest cell still in sight over open ground.
  const corners: [number, number][] = [xz[0]];
  let i = 0;
  while (i < xz.length - 1) {
    let j = xz.length - 1;
    while (j > i + 1 && !clearLine(g, xz[i], xz[j], ends, nearEnd)) j--;
    corners.push(xz[j]);
    i = j;
  }
  if (corners.length < 2) corners.push([b[0], b[2]]);
  // A point every unit, on the hide as drawn.
  const out: P3[] = [a];
  for (let k = 1; k < corners.length; k++) {
    const [p, q] = [corners[k - 1], corners[k]];
    const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1])));
    for (let m = 1; m <= n; m++) {
      const [x, z] = [p[0] + ((q[0] - p[0]) * m) / n, p[1] + ((q[1] - p[1]) * m) / n];
      out.push(k === corners.length - 1 && m === n ? b : [x, hideAt(t.skin, x, z), z]);
    }
  }
  return out;
}
