/**
 * The free air of the valley, in cells of 5 units, worked out from the same numbers the city is drawn from: trunks,
 * boughs and limbs, crowns, caps, roads, homes, hanging lianas and the wall. A flyer of a size flies only through
 * cells that stay free when everything is grown by that size, and its route is found through them.
 */
import { clamp, type V3 } from "../base";
import { HOMES } from "../homes";
import { WAYS } from "../net";
import { ANWE, BOUGHS, CAPS, crownOf, ELDERS, elderMid, elderMost, girth, GREAT_CAPS, LIMBS, VALLEY } from "../plan";
import { GREAT, LIANAS } from "../vines";
import { headOf } from "../measure";

export const CELL = 5;
const NX = 132;
const NY = 90;
const NZ = 132;
const OX = -330;
const OZ = -330;
const idx = (i: number, j: number, k: number) => (j * NZ + k) * NX + i;
let solid: Uint8Array | null = null;
const grown = new Map<number, Uint8Array>();

const fill = (g: Uint8Array, c: V3, r: number, ry = r) => {
  const [i0, i1] = [Math.floor((c[0] - r - OX) / CELL), Math.floor((c[0] + r - OX) / CELL)];
  const [k0, k1] = [Math.floor((c[2] - r - OZ) / CELL), Math.floor((c[2] + r - OZ) / CELL)];
  const [j0, j1] = [Math.floor((c[1] - ry) / CELL), Math.floor((c[1] + ry) / CELL)];
  for (let j = Math.max(0, j0); j <= Math.min(NY - 1, j1); j++)
    for (let k = Math.max(0, k0); k <= Math.min(NZ - 1, k1); k++)
      for (let i = Math.max(0, i0); i <= Math.min(NX - 1, i1); i++) {
        // the nearest point of the cell to the middle
        const x = clamp(c[0], OX + i * CELL, OX + (i + 1) * CELL) - c[0];
        const y = (clamp(c[1], j * CELL, (j + 1) * CELL) - c[1]) * (r / ry);
        const z = clamp(c[2], OZ + k * CELL, OZ + (k + 1) * CELL) - c[2];
        if (x * x + y * y + z * z <= r * r) g[idx(i, j, k)] = 1;
      }
};
/** An upright cylinder of cells. */
const fillCyl = (g: Uint8Array, x: number, z: number, r: number, y0: number, y1: number) => {
  const [i0, i1] = [Math.floor((x - r - OX) / CELL), Math.floor((x + r - OX) / CELL)];
  const [k0, k1] = [Math.floor((z - r - OZ) / CELL), Math.floor((z + r - OZ) / CELL)];
  const [j0, j1] = [Math.floor(y0 / CELL), Math.floor(y1 / CELL)];
  for (let j = Math.max(0, j0); j <= Math.min(NY - 1, j1); j++)
    for (let k = Math.max(0, k0); k <= Math.min(NZ - 1, k1); k++)
      for (let i = Math.max(0, i0); i <= Math.min(NX - 1, i1); i++) {
        const dx = clamp(x, OX + i * CELL, OX + (i + 1) * CELL) - x;
        const dz = clamp(z, OZ + k * CELL, OZ + (k + 1) * CELL) - z;
        if (dx * dx + dz * dz <= r * r) g[idx(i, j, k)] = 1;
      }
};
/** Everything there is, as cells. */
export const solidAir = () => {
  if (solid) return solid;
  const g = new Uint8Array(NX * NY * NZ);
  // the ground, the water and the wall
  for (let j = 0; j < NY; j++)
    for (let k = 0; k < NZ; k++)
      for (let i = 0; i < NX; i++) {
        const [x, z] = [OX + (i + 0.5) * CELL, OZ + (k + 0.5) * CELL];
        if (j === 0 || Math.hypot(x, z) > VALLEY - 14) g[idx(i, j, k)] = 1;
      }
  for (let y = 0; y < ANWE.split + 12; y += 3) fill(g, [0, y, 0], girth(y) + 9, 3);
  for (const l of LIMBS) for (let i = 0; i < l.pts.length; i++) fill(g, l.pts[i], l.half(i / l.pts.length) + 11, l.half(i / l.pts.length) + 13);
  // the crown above the limbs
  fill(g, [0, ANWE.top - 40, 0], 150, 60);
  for (const b of BOUGHS) for (let i = 0; i < b.pts.length; i++) fill(g, b.pts[i], b.half(i / b.pts.length) + 3, b.half(i / b.pts.length) + 4);
  // the wood as the flyers' own test sees it: under the top line of boughs and limbs, the giants' great limbs
  for (const b of [...BOUGHS, ...LIMBS])
    for (let i = 0; i < b.pts.length; i++) {
      const h = b.half(i / (b.pts.length - 1));
      fill(g, [b.pts[i][0], b.pts[i][1] - h * 0.62, b.pts[i][2]], h * 1.15 + 1.5);
    }
  for (const l of GREAT) for (let i = 0; i < l.pts.length; i++) fill(g, l.pts[i], l.r(i / (l.pts.length - 1)) + 1.9);
  for (const e of ELDERS) {
    // as thick as the roads' own test takes it (clearOf: 1.1 times its foot, up to its top), or thicker where it is
    for (let y = 0; y < e.h + 5; y += 3) fill(g, elderMid(e, y), Math.max(elderMost(e, Math.min(y, e.h)) + 1.5, e.r * 1.1 + 1), 2.5);
    const C = crownOf(e);
    fill(g, elderMid(e, e.h + C * 0.45), C * 1.05, C * 0.62);
    const head = headOf(e);
    fill(g, head.egg, head.wide + 1.5, head.high + 1.5);
  }
  for (const c of GREAT_CAPS) {
    fillCyl(g, c.x, c.z, c.r + 2, c.y - c.r * 0.5 - 4, c.y + c.dome + 5);
    for (let y = 0; y < c.y; y += 3) fill(g, [c.x, y, c.z], c.stalk * 1.5 + 4, 2);
  }
  for (const c of CAPS) {
    fill(g, [c.x, c.y, c.z], c.r + 1, Math.abs(c.dome) + 3);
    for (let y = c.foot; y < c.y; y += 3) fill(g, [c.x, y, c.z], c.stalk + 1, 2);
  }
  for (const w of WAYS) {
    const r = Math.max(w.w[0], w.w[1]) / 2 + 1.5;
    for (let i = 0; i < w.pts.length; i += 2) fillCyl(g, w.pts[i][0], w.pts[i][2], r, w.pts[i][1] - 4.5, w.pts[i][1] + 4.5);
  }
  for (const h of HOMES) fillCyl(g, h.p[0], h.p[2], h.r * 1.42 + 2, h.p[1] - h.h - 3, h.p[1] + h.h + 3);
  for (const l of LIANAS) for (let i = 0; i < l.pts.length; i += 2) fill(g, l.pts[i], l.r + 1, l.r + 1);
  solid = g;
  return g;
};
/** The same, grown by `cells` on every side: where the middle of a flyer of that size may be. */
export const grownAir = (cells: number) => {
  const had = grown.get(cells);
  if (had) return had;
  // a box grown by `cells` along each axis in turn: every cell within that many in every direction
  let a = Uint8Array.from(solidAir());
  const pass = (step: number, n: number, at: (q: number) => number) => {
    const b = Uint8Array.from(a);
    for (let q = 0; q < (NX * NY * NZ) / n; q++) {
      const base = at(q);
      let run = -1;
      for (let i = 0; i < n; i++) if (a[base + i * step]) run = i;
      void run;
      for (let i = 0; i < n; i++) {
        if (!a[base + i * step]) continue;
        for (let d = -cells; d <= cells; d++) {
          const j = i + d;
          if (j >= 0 && j < n) b[base + j * step] = 1;
        }
      }
    }
    a = b;
  };
  // along x: rows of NX; along z: columns of NZ; along y: pillars of NY
  pass(1, NX, (q) => q * NX);
  pass(NX, NZ, (q) => (Math.floor(q / NX) * NZ) * NX + (q % NX));
  pass(NX * NZ, NY, (q) => q);
  grown.set(cells, a);
  return a;
};
export const cellOf = (p: V3): [number, number, number] => [Math.floor((p[0] - OX) / CELL), Math.floor(p[1] / CELL), Math.floor((p[2] - OZ) / CELL)];
export const centreOf = (i: number, j: number, k: number): V3 => [OX + (i + 0.5) * CELL, (j + 0.5) * CELL, OZ + (k + 0.5) * CELL];
export const isFree = (g: Uint8Array, p: V3) => {
  const [i, j, k] = cellOf(p);
  if (i < 0 || j < 0 || k < 0 || i >= NX || j >= NY || k >= NZ) return false;
  return !g[idx(i, j, k)];
};
/** The nearest free cell to a point, within a few cells. */
export const freeNear = (g: Uint8Array, p: V3, most = 6): V3 | null => {
  const [i0, j0, k0] = cellOf(p);
  let best: V3 | null = null;
  let bd = Infinity;
  for (let dj = -most; dj <= most; dj++)
    for (let dk = -most; dk <= most; dk++)
      for (let di = -most; di <= most; di++) {
        const [i, j, k] = [i0 + di, j0 + dj, k0 + dk];
        if (i < 0 || j < 0 || k < 0 || i >= NX || j >= NY || k >= NZ || g[idx(i, j, k)]) continue;
        const d = di * di + dj * dj * 1.5 + dk * dk;
        if (d < bd) [bd, best] = [d, centreOf(i, j, k)];
      }
  return best;
};

const parts = new Map<Uint8Array, Int32Array>();
/** Which connected piece of free air each cell belongs to, so that a route between two pieces is never searched. */
export const pieceOf = (g: Uint8Array, p: V3) => {
  let lab = parts.get(g);
  if (!lab) {
    const N = NX * NY * NZ;
    lab = new Int32Array(N).fill(-1);
    const q = new Int32Array(N);
    let id = 0;
    for (let s = 0; s < N; s++) {
      if (g[s] || lab[s] >= 0) continue;
      let [head, tail] = [0, 0];
      q[tail++] = s;
      lab[s] = id;
      while (head < tail) {
        const n = q[head++];
        const i = n % NX;
        const k = Math.floor(n / NX) % NZ;
        const j = Math.floor(n / (NX * NZ));
        for (const [x, y, z] of [[i - 1, j, k], [i + 1, j, k], [i, j - 1, k], [i, j + 1, k], [i, j, k - 1], [i, j, k + 1]]) {
          if (x < 0 || y < 0 || z < 0 || x >= NX || y >= NY || z >= NZ) continue;
          const m = idx(x, y, z);
          if (g[m] || lab[m] >= 0) continue;
          lab[m] = id;
          q[tail++] = m;
        }
      }
      id++;
    }
    parts.set(g, lab);
  }
  const [i, j, k] = cellOf(p);
  if (i < 0 || j < 0 || k < 0 || i >= NX || j >= NY || k >= NZ) return -1;
  return lab[idx(i, j, k)];
};
/** The id of the largest connected body of free air. */
export const largestPiece = (g: Uint8Array) => {
  pieceOf(g, [0, 0, 0]);
  const lab = parts.get(g)!;
  const count = new Map<number, number>();
  for (let i = 0; i < lab.length; i++) if (lab[i] >= 0) count.set(lab[i], (count.get(lab[i]) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? -1;
};
let G: Float32Array | null = null;
let FROM: Int32Array | null = null;
let STAMP: Uint32Array | null = null;
let stampNow = 0;
/** A route through free cells, by A*, as cell centres; null if there is none. */
export const route = (g: Uint8Array, a: V3, b: V3, most = 600000): V3[] | null => {
  const N = NX * NY * NZ;
  if (!G) [G, FROM, STAMP] = [new Float32Array(N), new Int32Array(N), new Uint32Array(N)];
  const [gs, from, stamp] = [G, FROM!, STAMP!];
  const now = ++stampNow;
  const s = cellOf(a);
  const e = cellOf(b);
  const S = idx(...s);
  const E = idx(...e);
  if (g[S] || g[E]) return null;
  if (pieceOf(g, a) !== pieceOf(g, b)) return null;
  const heapF: number[] = [0];
  const heapN: number[] = [S];
  stamp[S] = now;
  gs[S] = 0;
  from[S] = -1;
  const h = (i: number, j: number, k: number) => Math.hypot(i - e[0], (j - e[1]) * 1.2, k - e[2]);
  const push = (f: number, n: number) => {
    let i = heapF.length;
    heapF.push(f);
    heapN.push(n);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heapF[p] <= f) break;
      heapF[i] = heapF[p];
      heapN[i] = heapN[p];
      i = p;
    }
    heapF[i] = f;
    heapN[i] = n;
  };
  const pop = () => {
    const n = heapN[0];
    const lf = heapF.pop()!;
    const ln = heapN.pop()!;
    if (heapF.length) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= heapF.length) break;
        if (c + 1 < heapF.length && heapF[c + 1] < heapF[c]) c++;
        if (heapF[c] >= lf) break;
        heapF[i] = heapF[c];
        heapN[i] = heapN[c];
        i = c;
      }
      heapF[i] = lf;
      heapN[i] = ln;
    }
    return n;
  };
  let found = S === E;
  for (let seen = 0; heapF.length && seen < most && !found; seen++) {
    const n = pop();
    if (n === E) {
      found = true;
      break;
    }
    const i = n % NX;
    const k = Math.floor(n / NX) % NZ;
    const j = Math.floor(n / (NX * NZ));
    const gn = gs[n];
    for (let dj = -1; dj <= 1; dj++)
      for (let dk = -1; dk <= 1; dk++)
        for (let di = -1; di <= 1; di++) {
          if (!di && !dj && !dk) continue;
          const [x, y, z] = [i + di, j + dj, k + dk];
          if (x < 0 || y < 0 || z < 0 || x >= NX || y >= NY || z >= NZ) continue;
          const m = idx(x, y, z);
          if (g[m]) continue;
          // climbing costs a little more: flyers rise on warm air, slowly
          const c = gn + Math.hypot(di, dj * 1.3, dk);
          if (stamp[m] !== now || c < gs[m]) {
            stamp[m] = now;
            gs[m] = c;
            from[m] = n;
            push(c + h(x, y, z), m);
          }
        }
  }
  if (!found && !(stamp[E] === now)) return null;
  const out: V3[] = [];
  for (let n = E; n >= 0; n = from[n]) {
    out.push(centreOf(n % NX, Math.floor(n / (NX * NZ)), Math.floor(n / NX) % NZ));
    if (n === S) break;
  }
  return out.reverse();
};
/** Whether the straight line between two points stays in free cells. */
export const seen = (g: Uint8Array, a: V3, b: V3) => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const n = Math.max(1, Math.ceil(l / 1.5));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    if (!isFree(g, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t])) return false;
  }
  return true;
};
/** Fewer corners: from each point, the furthest one still in sight. */
export const pull = (g: Uint8Array, pts: V3[]) => {
  if (pts.length < 3) return pts;
  const out = [pts[0]];
  let i = 0;
  while (i < pts.length - 1) {
    let j = pts.length - 1;
    while (j > i + 1 && !seen(g, pts[i], pts[j])) j--;
    out.push(pts[j]);
    i = j;
  }
  return out;
};
