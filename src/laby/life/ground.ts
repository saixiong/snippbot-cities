/**
 * The ground as it is drawn: one function, `drawnGround(x, z, nearY)`, gives the height of the highest surface one
 * could stand on at a point, from the city's own triangles (ground, bark, bough tops, braided vines, leaf bridges,
 * moss), near a height one expects it. Everybody outdoors stands on it at every step, and the audit's check asks the
 * same function. Soft things (leaves, petals, light) and what faces sideways are not ground.
 *
 * It is built once from triangles: in the page from the world's own meshes, in a test from the drawing's sums
 * (`drawn.ts`). Only cells near a road keep their triangles, in flat arrays.
 */
import { WAYS } from "../net";
import { isSoft } from "../mesh";
import { GREAT_CAPS } from "../plan";

export interface Tris {
  /** positions, three numbers a corner, in the world */
  pos: ArrayLike<number>;
  /** three corners a triangle; when absent, every three corners in order */
  idx?: ArrayLike<number>;
  count?: number;
  /** four numbers a corner, the fourth saying what the surface is (kind * 12 + 4), as the skin reads it */
  tint?: ArrayLike<number>;
}
/** cells of one unit, over the valley */
const S = 1;
const N = 700;
const O = 350;
let start: Int32Array | null = null;
/** each cell's triangles, as numbers into `tris` */
let refs = new Int32Array(0);
/** every kept triangle once, nine numbers each, those of a cell next to each other */
let tris = new Float32Array(0);
export const groundReady = () => start !== null;
export const forgetGround = () => {
  start = null;
  refs = new Int32Array(0);
  tris = new Float32Array(0);
};
const cellOf = (x: number, z: number) => {
  const i = Math.floor((x + O) / S);
  const j = Math.floor((z + O) / S);
  return i < 0 || j < 0 || i >= N || j >= N ? -1 : i * N + j;
};

/** Furniture that stands on the ground and is not ground: lines with a reach, and how far over the line it begins. */
const furniture: { pts: readonly (readonly number[])[]; r: number; over: number }[] = [];
/** the box round all furniture, so that most triangles are let through without asking each line */
let fbox = [Infinity, Infinity, -Infinity, -Infinity];
export const setFurniture = (list: typeof furniture) => {
  furniture.length = 0;
  furniture.push(...list);
  fbox = [Infinity, Infinity, -Infinity, -Infinity];
  for (const f of furniture)
    for (const p of f.pts) fbox = [Math.min(fbox[0], p[0] - f.r), Math.min(fbox[1], p[2] - f.r), Math.max(fbox[2], p[0] + f.r), Math.max(fbox[3], p[2] + f.r)];
};
const isFurniture = (x: number, y: number, z: number) => {
  if (x < fbox[0] || z < fbox[1] || x > fbox[2] || z > fbox[3]) return false;
  for (const f of furniture)
    for (let i = 1; i < f.pts.length; i++) {
      const [a, b] = [f.pts[i - 1], f.pts[i]];
      const dx = b[0] - a[0];
      const dz = b[2] - a[2];
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1)));
      if (Math.hypot(a[0] + dx * t - x, a[2] + dz * t - z) < f.r && y > a[1] + (b[1] - a[1]) * t + f.over) return true;
    }
  return false;
};
const corner = (src: Tris, t: number, k: number) => (src.idx ? src.idx[t * 3 + k] : t * 3 + k);
const triangles = (src: Tris) => (src.count ?? (src.idx ? src.idx.length : src.pos.length / 3)) / 3;

/** What of a mesh of the world the ground asks for. */
export interface Drawn {
  geometry: unknown;
  userData: Record<string, unknown>;
}
interface Sheets {
  getAttribute(name: string): { array: ArrayLike<number> } | undefined;
  index: { array: ArrayLike<number>; count: number } | null;
}
/**
 * The ground's triangles from the world's meshes, as they are from close by. The undergrowth is left out: it grows
 * where the eye comes, so with it the ground would be another one each time, by what had grown when it was asked.
 */
export const groundOf = (meshes: readonly Drawn[]): Tris[] =>
  meshes
    .filter((m) => !m.userData.undergrowth)
    .map((m) => {
      const geo = (m.userData.near ?? m.geometry) as Sheets;
      return { pos: geo.getAttribute("position")!.array, idx: geo.index?.array, count: geo.index?.count, tint: geo.getAttribute("tint")?.array };
    });

/**
 * Keeps the upward surfaces near every road, from these triangles, in steps: `step(ms)` works for about that long and
 * says whether it is done, so that a page can build it between its pictures. Each triangle is kept once, where it
 * lies in the sources; the cells only point at it.
 */
export const groundBuilder = (sources: readonly Tris[]) => {
  // cells near a road: within its half width and two more of its line, and the tops of the Great Caps
  const near = new Uint8Array(N * N);
  for (const w of WAYS) {
    const r = Math.max(w.w[0], w.w[1]) / 2 + 2;
    for (const p of w.pts)
      for (let i = Math.floor((p[0] - r + O) / S); i <= Math.floor((p[0] + r + O) / S); i++)
        for (let j = Math.floor((p[2] - r + O) / S); j <= Math.floor((p[2] + r + O) / S); j++) if (i >= 0 && j >= 0 && i < N && j < N) near[i * N + j] = 1;
  }
  for (const c of GREAT_CAPS)
    for (let i = Math.floor((c.x - c.r - 2 + O) / S); i <= Math.floor((c.x + c.r + 2 + O) / S); i++)
      for (let j = Math.floor((c.z - c.r - 2 + O) / S); j <= Math.floor((c.z + c.r + 2 + O) / S); j++) if (i >= 0 && j >= 0 && i < N && j < N) near[i * N + j] = 1;
  const count = new Int32Array(N * N + 1);
  let fill: Int32Array | null = null;
  let out = new Int32Array(0);
  /** which triangles the first pass kept, a byte each, so that the second looks only at them */
  const mark = sources.map((src) => new Uint8Array(triangles(src)));
  let copy = new Float32Array(0);
  let kept = 0;
  // where a triangle lies, in cells: its first and last row and column
  const box = new Int32Array(4);
  const cells = (P: ArrayLike<number>, a: number, b: number, d: number) => {
    box[0] = Math.floor((Math.min(P[a], P[b], P[d]) + O) / S);
    box[1] = Math.floor((Math.max(P[a], P[b], P[d]) + O) / S);
    box[2] = Math.floor((Math.min(P[a + 2], P[b + 2], P[d + 2]) + O) / S);
    box[3] = Math.floor((Math.max(P[a + 2], P[b + 2], P[d + 2]) + O) / S);
  };
  // first pass: which triangles are kept, and how many in each cell
  const look = (k: number, first: number, last: number) => {
    const src = sources[k];
    const P = src.pos;
    const C = src.tint;
    const m = mark[k];
    const n = Math.min(last, triangles(src));
    for (let t = first; t < n; t++) {
      const a = corner(src, t, 0);
      if (C && isSoft(Math.round(C[a * 4 + 3]))) continue;
      const b = corner(src, t, 1);
      const d = corner(src, t, 2);
      const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2], bx = P[b * 3], by = P[b * 3 + 1], bz = P[b * 3 + 2], dx = P[d * 3], dy = P[d * 3 + 1], dz = P[d * 3 + 2];
      const ny = (bz - az) * (dx - ax) - (bx - ax) * (dz - az);
      const nx = (by - ay) * (dz - az) - (bz - az) * (dy - ay);
      const nz = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
      if (ny * ny < 0.3025 * (nx * nx + ny * ny + nz * nz)) continue;
      cells(P, a * 3, b * 3, d * 3);
      const [x0, x1, z0, z1] = box;
      if ((x1 - x0 + 1) * (z1 - z0 + 1) > 64 || x0 < 0 || z0 < 0 || x1 >= N || z1 >= N) continue;
      let any = 0;
      for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) any += near[i * N + j];
      if (!any) continue;
      if (furniture.length && isFurniture((ax + bx + dx) / 3, (ay + by + dy) / 3, (az + bz + dz) / 3)) continue;
      m[t] = 1;
      kept++;
      for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) if (near[i * N + j]) count[i * N + j + 1]++;
    }
  };
  // second pass: each kept triangle copied once, as it comes (the city's chunks lie by place, so a cell's triangles
  // stay near each other), and its cells pointed at it
  let at = 0;
  const put = (k: number, first: number, last: number) => {
    const src = sources[k];
    const P = src.pos;
    const m = mark[k];
    const n = Math.min(last, triangles(src));
    for (let t = first; t < n; t++) {
      if (!m[t]) continue;
      const a = corner(src, t, 0) * 3, b = corner(src, t, 1) * 3, d = corner(src, t, 2) * 3;
      const o = at * 9;
      copy[o] = P[a]; copy[o + 1] = P[a + 1]; copy[o + 2] = P[a + 2];
      copy[o + 3] = P[b]; copy[o + 4] = P[b + 1]; copy[o + 5] = P[b + 2];
      copy[o + 6] = P[d]; copy[o + 7] = P[d + 1]; copy[o + 8] = P[d + 2];
      cells(P, a, b, d);
      const [x0, x1, z0, z1] = box;
      for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) if (near[i * N + j]) out[fill![i * N + j]++] = at;
      at++;
    }
  };
  let phase = 0;
  let k = 0;
  let from = 0;
  /** triangles looked at in one go: the page may take a picture between two */
  const SLICE = 20000;
  return {
    step(ms = Infinity) {
      const t0 = performance.now();
      while (performance.now() - t0 < ms) {
        if (phase === 0) {
          if (k < sources.length) {
            look(k, from, from + SLICE);
            from += SLICE;
            if (from >= triangles(sources[k])) (k++, (from = 0));
          } else {
            for (let i = 0; i < N * N; i++) count[i + 1] += count[i];
            fill = count.slice();
            out = new Int32Array(count[N * N]);
            copy = new Float32Array(kept * 9);
            (phase = 1), (k = 0);
          }
        } else if (phase === 1) {
          if (k < sources.length) {
            put(k, from, from + SLICE);
            from += SLICE;
            if (from >= triangles(sources[k])) (k++, (from = 0));
          } else {
            start = count;
            refs = out;
            tris = copy;
            phase = 2;
          }
        } else return true;
      }
      return phase === 2;
    },
    get entries() {
      return count[N * N];
    },
    get triangles() {
      return kept;
    },
  };
};
/** The same, all at once. */
export const buildGround = (sources: readonly Tris[]) => {
  const b = groundBuilder(sources);
  b.step();
  return { triangles: b.entries };
};

/**
 * The height of the highest drawn surface one could stand on at (x, z), from one under `nearY` to 1.9 over it; when
 * nothing is drawn there, `nearY` itself.
 */
export const drawnGround = (x: number, z: number, nearY: number, above = 1.9): number => {
  const y = groundUnder(x, z, nearY, 1, above);
  return Number.isNaN(y) ? nearY : y;
};
/** The same, but NaN where nothing is drawn near that height: for checks. */
export const groundUnder = (x: number, z: number, nearY: number, below = 1, above = 1.9): number => {
  if (!start) return NaN;
  const k = cellOf(x, z);
  if (k < 0) return NaN;
  let best = -Infinity;
  for (let e = start[k]; e < start[k + 1]; e++) {
    const o = refs[e] * 9;
    const ax = tris[o], ay = tris[o + 1], az = tris[o + 2];
    const bx = tris[o + 3], by = tris[o + 4], bz = tris[o + 5];
    const dx = tris[o + 6], dy = tris[o + 7], dz = tris[o + 8];
    const den = (bz - dz) * (ax - dx) + (dx - bx) * (az - dz);
    if (Math.abs(den) < 1e-12) continue;
    const l1 = ((bz - dz) * (x - dx) + (dx - bx) * (z - dz)) / den;
    const l2 = ((dz - az) * (x - dx) + (ax - dx) * (z - dz)) / den;
    const l3 = 1 - l1 - l2;
    if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
    const y = l1 * ay + l2 * by + l3 * dy;
    if (y > nearY - below && y < nearY + above && y > best) best = y;
  }
  return best === -Infinity ? NaN : best;
};

// ── a quick table of the same, along every way, for what is drawn too small to need the exact height ──
const STEP = 1.5;
const ACROSS = [-1, -0.5, 0, 0.5, 1];
let lifts: (Float32Array | undefined)[] = [];
let liftSpot: ((way: number, d: number, across: number) => [number, number, number]) | null = null;
let liftLength: ((way: number) => number) | null = null;
/**
 * From `drawnGround` itself, every 1.5 along each way and five times across: each way's table is made the first time
 * it is asked for, so that nobody waits for all of them at once.
 */
export const bakeLifts = (spot: (way: number, d: number, across: number) => [number, number, number], length: (way: number) => number) => {
  lifts = [];
  pending.clear();
  liftSpot = spot;
  liftLength = length;
};
export const liftsReady = () => liftSpot !== null;
/** ways whose table was asked for and is not made yet */
const pending = new Set<number>();
/**
 * Makes the tables asked for, for about so many ms: a picture calls this, so that the tables come in a few at a time.
 * Until a way's table is made, those far along it are drawn on its line (they are too far for the lift to show).
 */
export const stepLifts = (ms: number) => {
  const t0 = performance.now();
  for (const w of pending) {
    if (performance.now() - t0 > ms) break;
    pending.delete(w);
    makeLifts(w);
  }
  return pending.size;
};
/** Every way's table at once: for tests that measure a picture's own work. */
export const allLifts = () => {
  for (const w of WAYS) makeLifts(w.id);
  pending.clear();
};
const liftsOf = (way: number) => {
  const had = lifts[way];
  if (had || !liftSpot) return had;
  pending.add(way);
  return undefined;
};
const makeLifts = (way: number) => {
  const had = lifts[way];
  if (had || !liftSpot || !liftLength) return had;
  const w = WAYS[way];
  const L = liftLength(way);
  const n = Math.max(2, Math.ceil(L / STEP) + 1);
  const t = new Float32Array(n * ACROSS.length);
  const up = w.form === "along" ? 1.9 : 0.8;
  for (let r = 0; r < n; r++)
    ACROSS.forEach((c, k) => {
      const p = liftSpot!(way, Math.min(L, r * STEP), c);
      t[r * ACROSS.length + k] = drawnGround(p[0], p[2], p[1], up) - p[1];
    });
  lifts[way] = t;
  return t;
};
/** The table's lift at a distance along a way and a share across (-1 to 1). */
export const liftAt = (way: number, d: number, across: number) => {
  const t = liftsOf(way);
  if (!t) return 0;
  const n = t.length / ACROSS.length;
  const f = Math.max(0, Math.min(n - 1, d / STEP));
  const i = Math.floor(f);
  const j = Math.min(n - 1, i + 1);
  const u = f - i;
  const a = Math.max(0, Math.min(ACROSS.length - 1, ((across + 1) / 2) * (ACROSS.length - 1)));
  const k = Math.floor(a);
  const l = Math.min(ACROSS.length - 1, k + 1);
  const v = a - k;
  const at = (r: number, c: number) => t[r * ACROSS.length + c];
  return (at(i, k) * (1 - v) + at(i, l) * v) * (1 - u) + (at(j, k) * (1 - v) + at(j, l) * v) * u;
};
