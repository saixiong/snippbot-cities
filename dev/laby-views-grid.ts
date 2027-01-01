/** A grid of boxes over the city, in cells of 6 units, and the walk of a line through it (dev/laby-views-sight.ts). */
export type V3 = [number, number, number];
export const CELL = 6;
/** `items` of each cell from `start` (CSR) */
export class Grid {
  lo: V3 = [0, 0, 0];
  n: V3 = [1, 1, 1];
  start = new Int32Array(1);
  items = new Int32Array(0);
  /** `boxes`: six numbers each, the low corner and the high one */
  constructor(boxes: Float32Array, count: number) {
    const lo: V3 = [Infinity, Infinity, Infinity];
    const hi: V3 = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < count; i++)
      for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k], boxes[i * 6 + k]);
        hi[k] = Math.max(hi[k], boxes[i * 6 + 3 + k]);
      }
    this.lo = lo;
    this.n = [0, 1, 2].map((k) => Math.max(1, Math.ceil((hi[k] - lo[k]) / CELL) + 1)) as V3;
    const cells = this.n[0] * this.n[1] * this.n[2];
    const cnt = new Int32Array(cells + 1);
    const each = (i: number, f: (c: number) => void) => {
      const a = [0, 1, 2].map((k) => Math.floor((boxes[i * 6 + k] - lo[k]) / CELL));
      const b = [0, 1, 2].map((k) => Math.floor((boxes[i * 6 + 3 + k] - lo[k]) / CELL));
      for (let x = a[0]; x <= b[0]; x++) for (let y = a[1]; y <= b[1]; y++) for (let z = a[2]; z <= b[2]; z++) f((x * this.n[1] + y) * this.n[2] + z);
    };
    for (let i = 0; i < count; i++) each(i, (c) => cnt[c + 1]++);
    for (let c = 0; c < cells; c++) cnt[c + 1] += cnt[c];
    this.start = cnt.slice();
    this.items = new Int32Array(cnt[cells]);
    const fill = cnt.slice();
    for (let i = 0; i < count; i++) each(i, (c) => (this.items[fill[c]++] = i));
  }
  /** Through the cells along a line, one after the other (Amanatides and Woo): `ask` is given each item there, perhaps more
   * than once, and answers how far the walk still has to go. */
  walk(o: readonly number[], d: readonly number[], far: number, ask: (item: number) => number) {
    const p = [0, 1, 2].map((k) => (o[k] - this.lo[k]) / CELL);
    const c = p.map(Math.floor);
    const step = d.map((v) => (v > 0 ? 1 : -1));
    const tD = d.map((v) => (v !== 0 ? Math.abs(CELL / v) : Infinity));
    const tM = d.map((v, k) => (v > 0 ? ((c[k] + 1 - p[k]) * CELL) / v : v < 0 ? ((p[k] - c[k]) * CELL) / -v : Infinity));
    const { n, start, items } = this;
    let until = far;
    let now = 0;
    while (now <= until) {
      if (c[0] >= 0 && c[1] >= 0 && c[2] >= 0 && c[0] < n[0] && c[1] < n[1] && c[2] < n[2]) {
        const cell = (c[0] * n[1] + c[1]) * n[2] + c[2];
        for (let q = start[cell]; q < start[cell + 1]; q++) until = Math.min(far, ask(items[q]));
      } else if (c.some((v, k) => (step[k] > 0 ? v >= n[k] : v < 0))) return;
      const k = tM[0] < tM[1] ? (tM[0] < tM[2] ? 0 : 2) : tM[1] < tM[2] ? 1 : 2;
      now = tM[k];
      tM[k] += tD[k];
      c[k] += step[k];
    }
  }
}
