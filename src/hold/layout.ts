/**
 * How the rooms lie on a floor of any outline: where the stairs go up, where each room has the most
 * space, and by which way one walks from one thing to another. In room units. Nothing here draws.
 */
import { depth, type P2 } from "./shape";

export const STEP = 0.25;
/** A floor as small squares: where one can stand. */
export class Grid {
  readonly nx: number;
  readonly nz: number;
  readonly ok: Uint8Array;
  constructor(
    readonly x0: number,
    readonly z0: number,
    x1: number,
    z1: number,
  ) {
    this.nx = Math.max(1, Math.ceil((x1 - x0) / STEP));
    this.nz = Math.max(1, Math.ceil((z1 - z0) / STEP));
    this.ok = new Uint8Array(this.nx * this.nz);
  }
  at(i: number, j: number): P2 {
    return [this.x0 + (i + 0.5) * STEP, this.z0 + (j + 0.5) * STEP];
  }
  index(x: number, z: number) {
    const [i, j] = [
      Math.floor((x - this.x0) / STEP),
      Math.floor((z - this.z0) / STEP),
    ];
    return i < 0 || j < 0 || i >= this.nx || j >= this.nz
      ? -1
      : j * this.nx + i;
  }
  free(x: number, z: number) {
    const i = this.index(x, z);
    return i >= 0 && this.ok[i] === 1;
  }
  each(f: (x: number, z: number, n: number) => void) {
    for (let j = 0; j < this.nz; j++)
      for (let i = 0; i < this.nx; i++) f(...this.at(i, j), j * this.nx + i);
  }
  copy() {
    const g = new Grid(this.x0, this.z0, this.x0, this.z0);
    Object.assign(g, { nx: this.nx, nz: this.nz, ok: this.ok.slice() });
    return g;
  }
  /** What is nearer than this to where one can't stand is taken off, too. */
  shrink(by: number) {
    const was = this.ok.slice();
    const r = Math.ceil(by / STEP);
    const near: [number, number][] = [];
    for (let a = -r; a <= r; a++)
      for (let b = -r; b <= r; b++)
        if (Math.hypot(a, b) * STEP <= by + 1e-6) near.push([a, b]);
    for (let j = 0; j < this.nz; j++)
      for (let i = 0; i < this.nx; i++) {
        const n = j * this.nx + i;
        if (!was[n]) continue;
        for (const [a, b] of near) {
          const [p, q] = [i + a, j + b];
          if (
            p < 0 ||
            q < 0 ||
            p >= this.nx ||
            q >= this.nz ||
            !was[q * this.nx + p]
          ) {
            this.ok[n] = 0;
            break;
          }
        }
      }
    return this;
  }
  /** Takes a round spot out of it. */
  without(x: number, z: number, r: number) {
    this.each((a, b, n) => {
      if (Math.hypot(a - x, b - z) < r) this.ok[n] = 0;
    });
    return this;
  }
}
/** The floor inside all of these walls together, in one piece or in several. */
export function gridOf(
  low: readonly P2[][],
  high: readonly P2[][],
  box: readonly [number, number, number, number],
): Grid {
  const g = new Grid(...box);
  const within = (w: readonly P2[][], x: number, z: number) =>
    w.some((pts) => depth(pts, x, z) > -0.01);
  g.each((x, z, n) => {
    g.ok[n] = within(low, x, z) && (low === high || within(high, x, z)) ? 1 : 0;
  });
  return g;
}

export interface Spot {
  x: number;
  z: number;
  /** quarter turns: 1 has its back wall on the left */
  turn: number;
  w: number;
  d: number;
  /** how much smaller than life its things are */
  size: number;
}
/** The biggest space with four corners that is still free. `most` keeps a hall from being one room. */
export function space(g: Grid, most: [number, number]): Spot | null {
  const { nx, nz, ok } = g;
  const tall = new Int32Array(nx);
  let best: Spot | null = null;
  let most_ = 0;
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) tall[i] = ok[j * nx + i] ? tall[i] + 1 : 0;
    // The biggest under this skyline.
    const heap: [number, number][] = [];
    for (let i = 0; i <= nx; i++) {
      const h = i < nx ? tall[i] : 0;
      let from = i;
      while (heap.length && heap[heap.length - 1][1] >= h) {
        const [a, high] = heap.pop()!;
        const [w, d] = [(i - a) * STEP, high * STEP];
        const [p, q] = w >= d * 0.85 ? most : [most[1], most[0]];
        const [cw, cd] = [Math.min(w, p), Math.min(d, q)];
        // Not too narrow: a corridor isn't a room.
        const worth =
          cw * cd * Math.min(1, (Math.min(cw, cd) / Math.max(cw, cd)) * 1.6);
        if (worth > most_ + 1e-6) {
          most_ = worth;
          best = {
            x: g.x0 + ((a + i) / 2) * STEP,
            // As far back as it goes when it is cut, for the back wall is the one to stand things at.
            z: g.z0 + (j + 1 - high) * STEP + cd / 2,
            ...{ turn: 0, w: cw, d: cd, size: 1 },
          };
        }
        from = a;
      }
      heap.push([from, h]);
    }
  }
  if (best && best.d > best.w * 1.4) {
    // Its long side is its back, but only when it is much the longer: a side wall would show its back to the eye.
    best = {
      ...best,
      turn: best.x > g.x0 + (g.nx * STEP) / 2 ? 3 : 1,
      w: best.d,
      d: best.w,
    };
  }
  return best;
}
/** Where a room of a given size, round or with corners, fits best, and how big it can be there. */
export function fit(
  g: Grid,
  w: number,
  d: number,
  round: boolean,
): Spot | null {
  const edge: P2[] = round
    ? Array.from({ length: 20 }, (_, i): P2 => {
        const a = (i / 20) * Math.PI * 2;
        return [(Math.sin(a) * w) / 2, (Math.cos(a) * d) / 2];
      })
    : [-1, -0.5, 0, 0.5, 1].flatMap((t): P2[] => [
        [(t * w) / 2, -d / 2],
        [(t * w) / 2, d / 2],
        [-w / 2, (t * d) / 2],
        [w / 2, (t * d) / 2],
      ]);
  // Two rings of points further in as well, so that no hole for the stairs is in the middle of it.
  const all = [
    ...edge,
    ...edge.map(([x, z]): P2 => [x * 0.55, z * 0.55]),
    [0, 0] as P2,
  ];
  let best: Spot | null = null;
  const holds = (x: number, z: number, turn: number, s: number) => {
    const [c, n] = [
      Math.cos((turn * Math.PI) / 2),
      Math.sin((turn * Math.PI) / 2),
    ];
    return all.every(([a, b]) =>
      g.free(x + (a * c + b * n) * s, z + (-a * n + b * c) * s),
    );
  };
  for (const turn of round ? [0] : [0, 1, 3])
    for (let x = g.x0 + 0.5; x < g.x0 + g.nx * STEP; x += 0.5)
      for (let z = g.z0 + 0.5; z < g.z0 + g.nz * STEP; z += 0.5) {
        let s: number =
          (best?.size ?? 0.25) + (turn && !best?.turn ? 0.12 : 0.03);
        while (s <= 1.0001 && holds(x, z, turn, s)) {
          best = { x, z, turn, w, d, size: s };
          s += 0.05;
        }
        if (best?.size && best.size > 0.97) {
          // Good enough; the one nearest to the middle and the back of the floor would be no better.
          return { ...best, size: Math.min(1, best.size) };
        }
      }
  return best;
}

const AROUND: [number, number, number][] = [-1, 0, 1].flatMap((a) =>
  [-1, 0, 1]
    .filter((b) => a || b)
    .map((b): [number, number, number] => [a, b, Math.hypot(a, b)]),
);
/** The way on foot from one spot to another, round whatever stands there. Null when there is none. */
export function way(g: Grid, from: P2, to: P2): P2[] | null {
  const near = ([x, z]: P2) => {
    let best = -1;
    let least = 2.4; // so far one may step out of a chair
    g.each((a, b, n) => {
      const d = Math.hypot(a - x, b - z);
      if (g.ok[n] && d < least) [best, least] = [n, d];
    });
    return best;
  };
  const [a, b] = [near(from), near(to)];
  if (a < 0 || b < 0) return null;
  const { nx, nz, ok } = g;
  const [bi, bj] = [b % nx, Math.floor(b / nx)];
  const cost = new Float32Array(nx * nz).fill(Infinity);
  const back = new Int32Array(nx * nz).fill(-1);
  // Few squares and short ways: a list in tenths of a step is as good as a heap.
  const lists: number[][] = [];
  const push = (n: number, c: number) => {
    const i = n % nx;
    const j = Math.floor(n / nx);
    const k = Math.round((c + Math.hypot(i - bi, j - bj)) * 10);
    (lists[k] ??= []).push(n);
  };
  cost[a] = 0;
  push(a, 0);
  for (let k = 0; k < lists.length; k++) {
    while (lists[k]?.length) {
      const n = lists[k].pop()!;
      if (n === b) {
        const out: P2[] = [];
        for (let m = b; m >= 0; m = back[m])
          out.push(g.at(m % nx, Math.floor(m / nx)));
        return straight(g, out.reverse());
      }
      const [i, j] = [n % nx, Math.floor(n / nx)];
      for (const [p, q, l] of AROUND) {
        const [x, z] = [i + p, j + q];
        if (x < 0 || z < 0 || x >= nx || z >= nz) continue;
        const m = z * nx + x;
        if (!ok[m] || (p && q && (!ok[j * nx + x] || !ok[z * nx + i])))
          continue;
        const c = cost[n] + l;
        if (c < cost[m] - 1e-4) {
          cost[m] = c;
          back[m] = n;
          push(m, c);
        }
      }
    }
  }
  return null;
}
/** Without the corners one needn't take. */
function straight(g: Grid, pts: P2[]): P2[] {
  const clear = (a: P2, b: P2) => {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (STEP * 0.5));
    for (let i = 1; i < n; i++)
      if (
        !g.free(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n)
      )
        return false;
    return true;
  };
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1; ) {
    let j = pts.length - 1;
    while (j > i + 1 && !clear(pts[i], pts[j])) j--;
    out.push(pts[j]);
    i = j;
  }
  return out;
}
