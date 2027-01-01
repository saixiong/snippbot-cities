/**
 * Grown shapes. Everything is a surface: a sheet of points that bends as something living does, never a box from a
 * kit. Light at night is laid into the points once, with the moment at which the glim reaches it, so that the
 * Kindling costs nothing while it runs.
 */
import * as THREE from "three";
import { add, clamp, cross, mul, sub, TAU, unit, type V3 } from "./base";

/** What a surface is made of; the skin draws each in its own way. */
export const KIND = {
  bark: 0,
  moss: 1,
  cap: 2,
  gill: 3,
  leaf: 4,
  silk: 5,
  /** a window: amber or insect wing */
  amber: 6,
  rock: 7,
  /** wood that many feet have worn */
  worn: 8,
  petal: 9,
  stalk: 10,
  skin: 11,
  /** gives its own light at night, in its own colour */
  glow: 12,
  wood: 13,
  /** Anwe's own bark: dusk moss in its folds shines after the Kindling */
  anwe: 14,
  /** a slow red pulse: something that wishes to be left alone */
  pulse: 15,
  /** a net of cord: the skin leaves only its cords and knots */
  net: 16,
} as const;
export type Kind = keyof typeof KIND;
/** The small number (Sheet.sub) of water one wades in: it is drawn, but nobody stands on it. */
export const WADED = 5;
/** Whether nobody stands on a surface, by the number in its colour: leaves, petals, light, and water one wades in. */
export const isSoft = (n: number) => SOFT.has(n);
const SOFT = new Set([KIND.leaf * 12 + 4, KIND.petal * 12 + 4, KIND.glow * 12 + 4, KIND.cap * 12 + WADED]);
export type RGB = [number, number, number];
const C = new THREE.Color();
const hexes = new Map<string, RGB>();
/** A colour as the light sees it. */
export const rgb = (hex: string): RGB => {
  let c = hexes.get(hex);
  if (!c) {
    C.set(hex);
    hexes.set(hex, (c = [C.r, C.g, C.b]));
  }
  return c;
};
export const blend = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
export const tone = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];

/** A light of the night. `when` is how far into the Kindling it wakes, or a time of its own. */
export interface Lamp {
  p: V3;
  r: number;
  col: RGB;
  power: number;
  when: number;
  /** what it is: the light language and the checks ask */
  by: string;
  means: "glim" | "water" | "company" | "path" | "alone";
}

class Buf<T extends Float32Array | Uint8Array | Int8Array | Uint32Array> {
  n = 0;
  constructor(
    public a: T,
    private make: (n: number) => T,
  ) {}
  room(k: number) {
    if (this.n + k > this.a.length) {
      const b = this.make(Math.max(this.a.length * 2, this.n + k));
      b.set(this.a as never);
      this.a = b;
    }
  }
  get done() {
    return this.a.subarray(0, this.n) as T;
  }
  /** adds `b` at the end, each value plus `plus` (indices into points already there) */
  append(b: ArrayLike<number>, plus = 0) {
    this.room(b.length);
    if (plus) for (let i = 0; i < b.length; i++) this.a[this.n + i] = b[i] + plus;
    else this.a.set(b as never, this.n);
    this.n += b.length;
  }
}
/** A chunk's arrays as they stand, to be sent from a worker (world.ts `grown`, grown.ts) */
export interface ChunkData {
  pos: Float32Array;
  nor: Int8Array;
  col: Uint8Array;
  tag: Float32Array;
  fold: Float32Array;
  idx: Uint32Array;
  far: Uint32Array;
  dim: Uint32Array;
}
const f32 = (n: number) => new Buf(new Float32Array(n), (k) => new Float32Array(k));
const u8 = (n: number) => new Buf(new Uint8Array(n), (k) => new Uint8Array(k));
const i8 = (n: number) => new Buf(new Int8Array(n), (k) => new Int8Array(k));
const u32 = (n: number) => new Buf(new Uint32Array(n), (k) => new Uint32Array(k));

export class Chunk {
  pos = f32(3072);
  nor = i8(4096);
  col = u8(4096);
  tag = f32(2048);
  /** for what folds by the hour: the point it folds to, and its kind and minute (Grow.foldOf) */
  fold = f32(0);
  idx = u32(6144);
  /** the same shapes with a quarter of the triangles, for afar */
  far = u32(2048);
  /** and with a sixteenth, for the far side of the valley and for its picture in the water */
  dim = u32(1024);
  get count() {
    return this.pos.n / 3;
  }
  /** a copy of what it holds, exactly as long as that; with `copy` false, views of it (to be read here at once) */
  data(copy = true): ChunkData {
    const [pos, nor, col, tag, fold, idx, far, dim] = [this.pos, this.nor, this.col, this.tag, this.fold, this.idx, this.far, this.dim].map((b) => (copy ? b.done.slice() : b.done));
    return { pos, nor, col, tag, fold, idx, far, dim } as ChunkData;
  }
  /** what another chunk held, after what this one holds: the same arrays as if it had been grown here after it */
  append(d: ChunkData) {
    const base = this.count;
    this.pos.append(d.pos);
    this.nor.append(d.nor);
    this.col.append(d.col);
    this.tag.append(d.tag);
    this.fold.append(d.fold);
    this.idx.append(d.idx, base);
    this.far.append(d.far, base);
    this.dim.append(d.dim, base);
  }
}
export interface Sheet {
  kind: Kind;
  col: RGB | ((u: number, v: number, p: V3, n: V3) => RGB);
  /** the sheet meets itself across u */
  round?: boolean;
  /** seen from the other side */
  flip?: boolean;
  /** how much the wind moves it, 0 to 0.99 */
  sway?: number | ((u: number, v: number) => number);
  /** how many steps are taken at once from afar; [0, 0] leaves it out there */
  far?: [number, number];
  /** the same from right across the valley */
  dim?: [number, number];
  /** which way all of it looks, for what is too small to have a shape */
  nor?: V3;
  /** seen from both sides, for what is thin */
  both?: boolean;
  /**
   * A small whole number 0 to 9 per point, 4 if not given, laid beside its kind for the skin: a road's tread says with
   * 5 to 9 how near its edge a point is (skin.ts kind 8), so that the edge can fray into the moss below.
   */
  sub?: (u: number, v: number) => number;
}
/** A tube end thicker than this would show a cut. */
export const THICK = 0.8;
/** an end left open and thicker than this is noted by Grow.stubs: thinner is a twig's or a cord's */
export const STUB = 0.25;
/** The city is cut into parts of this size, so that what is out of sight costs nothing. */
export class Grow {
  chunks = new Map<string, Chunk>();
  /** whose it is: 0 the city's, else a home or place with an inside */
  who = 0;
  /** goes into a part of its own, e.g. what folds or sways as a whole */
  apart: string | null = null;
  /** thick tubes left open at an end on purpose (round: false): a check counts them */
  open = 0;
  /**
   * when set, every tube end that is left as it is (not rounded off) and is thicker than a twig is noted here: an end
   * like that reads as a cut pole up close (audit #42); a check grows a builder with it set
   */
  stubs: { p: V3; r: number }[] | null = null;
  /** when set, every tube drawn is also noted here as a line with its thickness (reach.ts reads the wood this way) */
  capture: { pts: readonly V3[]; r: (t: number) => number }[] | null = null;
  /** for a day-way or night-way: where each point folds to, and 1 + minute (day) or 2 + minute (night) */
  foldOf: ((p: V3) => [number, number, number, number]) | null = null;
  private last: { key: string; c: Chunk } | null = null;
  constructor(private cell = 170) {}
  chunk(p: V3) {
    const key = this.apart ?? `${Math.round(p[0] / this.cell)}/${Math.round(p[1] / this.cell)}/${Math.round(p[2] / this.cell)}`;
    if (this.last?.key === key) return this.last.c;
    let c = this.chunks.get(key);
    if (!c) this.chunks.set(key, (c = new Chunk()));
    this.last = { key, c };
    return c;
  }
  /**
   * When set, sheets are not made at once but kept here, each with the state it was asked in, and made by `grow()`
   * later: the page draws its first picture without what is too small to be seen from afar (world.ts `fine`), and
   * grows it afterwards in short slices.
   */
  later: (() => void)[] | null = null;
  sheet(nu: number, nv: number, at: (u: number, v: number) => V3, s: Sheet) {
    if (this.later) {
      const [who, apart, foldOf] = [this.who, this.apart, this.foldOf];
      this.later.push(() => {
        const was = [this.who, this.apart, this.foldOf] as const;
        [this.who, this.apart, this.foldOf] = [who, apart, foldOf];
        this.sheetNow(nu, nv, at, s);
        [this.who, this.apart, this.foldOf] = was;
      });
      return this;
    }
    return this.sheetNow(nu, nv, at, s);
  }
  /** Makes the sheets kept in `later`, for at most `ms` milliseconds; true when none are left. */
  grow(ms = Infinity) {
    const list = this.later;
    if (!list) return true;
    const t = performance.now();
    let i = 0;
    this.later = null;
    while (i < list.length && performance.now() - t < ms) list[i++]();
    list.splice(0, i);
    this.later = list;
    return list.length === 0;
  }
  private sheetNow(nu: number, nv: number, at: (u: number, v: number) => V3, s: Sheet) {
    const pts: V3[] = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pts.push(at(i / nu, j / nv));
    const c = this.chunk(pts[(nv >> 1) * (nu + 1) + (nu >> 1)]);
    const base = c.count;
    const n = pts.length;
    c.pos.room(n * 3);
    c.nor.room(n * 4);
    c.col.room(n * 4);
    c.tag.room(n);
    if (this.foldOf) c.fold.room(n * 4);
    const w = nu + 1;
    const kind = KIND[s.kind] * 12 + 4;
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const k = j * w + i;
        const p = pts[k];
        const l = i ? pts[k - 1] : s.round ? pts[k + nu - 1] : p;
        const r = i < nu ? pts[k + 1] : s.round ? pts[k - nu + 1] : p;
        const d = j ? pts[k - w] : p;
        const u = j < nv ? pts[k + w] : p;
        // the cross product of (r - l) and (u - d), without making arrays: this runs for every point of the city
        const ax = r[0] - l[0], ay = r[1] - l[1], az = r[2] - l[2];
        const bx = u[0] - d[0], by = u[1] - d[1], bz = u[2] - d[2];
        let q: V3 = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
        if (Math.abs(q[0]) + Math.abs(q[1]) + Math.abs(q[2]) < 1e-9) {
          // at a tip, where the sheet closes to a point
          const o = pts[(j < nv / 2 ? j + 1 : j - 1) * w + i];
          const m = pts[(j < nv / 2 ? j + 1 : j - 1) * w + ((i + (nu >> 1)) % nu)];
          const mid: V3 = [(o[0] + m[0]) / 2, (o[1] + m[1]) / 2, (o[2] + m[2]) / 2];
          q = sub(p, mid);
          // the tip of a round sheet (a hat's crown, a spun top): every column meets there, so it takes the normal
          // of the whole ring round it, the same for all; from two points only, a waving rim tilts each column its own
          // way and the crown shows a pinwheel (audit #27)
          if (s.round && (j === 0 || j === nv) && nu > 2) {
            const jj = j === 0 ? 1 : nv - 1;
            let fx = 0, fy = 0, fz = 0;
            for (let x = 0; x < nu; x++) {
              const e = pts[jj * w + x], f = pts[jj * w + x + 1];
              const ex = e[0] - p[0], ey = e[1] - p[1], ez = e[2] - p[2];
              const gx = f[0] - p[0], gy = f[1] - p[1], gz = f[2] - p[2];
              fx += ey * gz - ez * gy;
              fy += ez * gx - ex * gz;
              fz += ex * gy - ey * gx;
            }
            const fl = Math.abs(fx) + Math.abs(fy) + Math.abs(fz);
            if (fl > 1e-9) q = fx * q[0] + fy * q[1] + fz * q[2] < 0 ? [-fx, -fy, -fz] : [fx, fy, fz];
          }
          if (s.flip) q = mul(q, -1);
          // the middle of a flat disc: its normal is that of the ring next to it, not nothing (it drew black)
          if (Math.abs(q[0]) + Math.abs(q[1]) + Math.abs(q[2]) < 1e-6) {
            const jj = j < nv / 2 ? j + 1 : j - 1;
            const row = (x: number) => pts[jj * w + ((x % nu) + nu) % nu];
            const out = j < nv / 2 ? sub(pts[Math.min(nv, jj + 1) * w + i], row(i)) : sub(row(i), pts[Math.max(0, jj - 1) * w + i]);
            q = cross(sub(row(i + 1), row(i - 1)), Math.abs(out[0]) + Math.abs(out[1]) + Math.abs(out[2]) < 1e-9 ? sub(row(i), p) : out);
          }
        }
        const ql = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2]) || 1;
        const sg = s.flip ? -1 / ql : 1 / ql;
        let nn: V3 = [q[0] * sg, q[1] * sg, q[2] * sg];
        if (s.nor) nn = s.nor;
        const t = (typeof s.col === "function" ? s.col(i / nu, j / nv, p, nn) : s.col) as RGB;
        const g = c.pos.n;
        c.pos.a[g] = p[0];
        c.pos.a[g + 1] = p[1];
        c.pos.a[g + 2] = p[2];
        c.pos.n += 3;
        const h = c.nor.n;
        c.nor.a[h] = nn[0] * 127;
        c.nor.a[h + 1] = nn[1] * 127;
        c.nor.a[h + 2] = nn[2] * 127;
        c.nor.n += 4;
        c.col.a[h] = clamp(Math.sqrt(t[0])) * 255;
        c.col.a[h + 1] = clamp(Math.sqrt(t[1])) * 255;
        c.col.a[h + 2] = clamp(Math.sqrt(t[2])) * 255;
        c.col.a[h + 3] = s.sub ? kind - 4 + Math.max(0, Math.min(9, Math.round(s.sub(i / nu, j / nv)))) : kind;
        c.col.n += 4;
        const sw = typeof s.sway === "function" ? s.sway(i / nu, j / nv) : (s.sway ?? 0);
        c.tag.a[c.tag.n++] = this.who + clamp(sw, 0, 0.99);
        if (this.foldOf) {
          const f = this.foldOf(p);
          c.fold.a.set(f, c.fold.n);
          c.fold.n += 4;
        }
      }
    const lay = (x: typeof c.idx, si: number, sj: number) => {
      x.room(Math.ceil(nu / si) * Math.ceil(nv / sj) * 12);
      for (let j = 0; j < nv; j += sj)
        for (let i = 0; i < nu; i += si) {
          const i1 = Math.min(nu, i + si), j1 = Math.min(nv, j + sj);
          const a = base + j * w + i, b = base + j * w + i1, d = base + j1 * w + i, e = base + j1 * w + i1;
          const o = x.a, n0 = x.n;
          if (s.flip) (o[n0] = a), (o[n0 + 1] = d), (o[n0 + 2] = b), (o[n0 + 3] = b), (o[n0 + 4] = d), (o[n0 + 5] = e);
          else (o[n0] = a), (o[n0 + 1] = b), (o[n0 + 2] = d), (o[n0 + 3] = b), (o[n0 + 4] = e), (o[n0 + 5] = d);
          x.n += 6;
          // seen from both sides: the same six again, the other way round
          if (s.both) for (let k = 5; k >= 0; k--) o[x.n++] = o[n0 + k];
        }
    };
    lay(c.idx, 1, 1);
    const [fi, fj] = s.far ?? [nu > 5 ? 2 : 1, nv > 3 ? (nv > 24 ? 3 : 2) : 1];
    if (fi) lay(c.far, fi, fj);
    const [di, dj] = s.dim ?? (fi ? [clamp(fi * 2, 1, Math.max(fi, Math.floor(nu / 5))), clamp(fj * 2, 1, Math.max(fj, Math.ceil(nv / 3)))] : [0, 0]);
    if (di) lay(c.dim, di, dj);
    return this;
  }
  /**
   * Round a line, thick or thin as `r` says. `sides` start at its left. A thick end is never cut flat: it is rounded off
   * beyond its last point, as wood grows (`round: false` keeps it open, for what goes on inside something else).
   */
  tube(
    pts: readonly V3[],
    r: number | ((t: number, a: number) => number),
    sides: number,
    s: Sheet,
    o: { flatTop?: (t: number) => number; every?: number; ends?: boolean; round?: boolean } = {},
  ) {
    const n0 = pts.length - 1;
    const step = o.every ?? 1;
    const R = (t: number, a: number) => (typeof r === "number" ? r : r(t, a));
    this.capture?.push({ pts, r: (t: number) => R(t, 0) });
    // the ends, and whether they are thick enough to show a cut
    const [r0, r1] = [R(0, 0), R(1, 0)];
    const blunt = !o.ends && o.round !== false;
    const [cap0, cap1] = [blunt && r0 > THICK, blunt && r1 > THICK];
    if (!o.ends && o.round === false && Math.max(r0, r1) > THICK) this.open++;
    if (this.stubs && !o.ends) {
      if (!cap0 && r0 > STUB) this.stubs.push({ p: pts[0], r: r0 });
      if (!cap1 && r1 > STUB) this.stubs.push({ p: pts[n0], r: r1 });
    }
    const line: V3[] = [];
    const ts: number[] = [];
    const shrink: number[] = [];
    const d0 = unit(sub(pts[0], pts[Math.min(1, n0)]));
    const d1 = unit(sub(pts[n0], pts[Math.max(0, n0 - 1)]));
    if (cap0) for (const [k, q] of [[0.8, 0.12], [0.5, 0.72]] as const) (line.push(add(pts[0], mul(d0, r0 * k))), ts.push(0), shrink.push(q));
    const nv = Math.max(1, Math.floor(n0 / step));
    for (let j = 0; j <= nv; j++) {
      const i = Math.min(n0, j === nv ? n0 : j * step);
      line.push(pts[i]);
      ts.push(i / n0);
      shrink.push(1);
    }
    if (cap1) for (const [k, q] of [[0.5, 0.72], [0.8, 0.12]] as const) (line.push(add(pts[n0], mul(d1, r1 * k))), ts.push(1), shrink.push(q));
    const f = frames(line);
    const n = line.length - 1;
    const ends = o.ends ?? false;
    return this.sheet(
      sides,
      n + (ends ? 2 : 0),
      (u, v) => {
        let j = Math.round(v * (n + (ends ? 2 : 0)));
        let shut = false;
        if (ends) {
          if (j === 0 || j === n + 2) shut = true;
          j = clamp(j - 1, 0, n);
        }
        const a = u * TAU;
        const rr = shut ? 0 : R(ts[j], a) * shrink[j];
        const { side, up } = f[j];
        let h = Math.sin(a) * rr;
        if (o.flatTop && shrink[j] === 1) h = Math.min(h, o.flatTop(ts[j]));
        const c = Math.cos(a) * rr;
        const q = line[j];
        return [q[0] + side[0] * c + up[0] * h, q[1] + side[1] * c + up[1] * h, q[2] + side[2] * c + up[2] * h];
      },
      { ...s, round: true },
    );
  }
  /** Turned round a standing line: r and y for each step up, bent by turn if it likes. */
  spun(m: V3, prof: (v: number, turn: number) => [number, number], sides: number, steps: number, s: Sheet, lean?: (v: number) => [number, number]) {
    return this.sheet(
      sides,
      steps,
      (u, v) => {
        const a = u * TAU;
        const [r, y] = prof(v, a);
        const [x, z] = lean ? lean(v) : [0, 0];
        return [m[0] + x + Math.sin(a) * r, m[1] + y, m[2] + z + Math.cos(a) * r];
      },
      { ...s, round: true },
    );
  }
  get triangles() {
    let n = 0;
    for (const c of this.chunks.values()) n += c.idx.n / 3;
    return n;
  }
  /** what was grown here, to be sent from a worker; `take` adds it to another Grow after what that one holds */
  data(copy = true) {
    return { open: this.open, chunks: [...this.chunks].map(([k, c]) => [k, c.data(copy)] as [string, ChunkData]) };
  }
  take(d: ReturnType<Grow["data"]>) {
    this.open += d.open;
    for (const [k, c] of d.chunks) {
      let mine = this.chunks.get(k);
      if (!mine) this.chunks.set(k, (mine = new Chunk()));
      mine.append(c);
    }
    this.last = null;
  }
}
/** At each point of a line: ahead, to the side, and up as far as that goes. */
export const frames = (pts: readonly V3[]) =>
  pts.map((_, i) => {
    const d = unit(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]));
    let side = cross([0, 1, 0], d);
    if (Math.hypot(...side) < 0.05) side = [1, 0, 0];
    side = unit(side);
    return { dir: d, side, up: unit(cross(d, side)) };
  });

/** Lamps by cell, so that each point asks only those near it. */
export class Lamps {
  private cells = new Map<number, Lamp[]>();
  readonly all: Lamp[] = [];
  private static SIZE = 8;
  private key(x: number, y: number, z: number) {
    return (x + 512) * 1048576 + (y + 512) * 1024 + z + 512;
  }
  put(l: Lamp) {
    this.all.push(l);
    this.lastKey = NaN;
    const S = Lamps.SIZE;
    const lo = l.p.map((x) => Math.floor((x - l.r) / S));
    const hi = l.p.map((x) => Math.floor((x + l.r) / S));
    for (let x = lo[0]; x <= hi[0]; x++)
      for (let y = lo[1]; y <= hi[1]; y++)
        for (let z = lo[2]; z <= hi[2]; z++) {
          const k = this.key(x, y, z);
          const c = this.cells.get(k);
          if (c) c.push(l);
          else this.cells.set(k, [l]);
        }
  }
  /** the last cell asked for and its lamps: the points of a sheet lie mostly in the cell of the one before (start-up) */
  private lastKey = NaN;
  private lastList: Lamp[] | undefined = undefined;
  /** What falls on a point: colour, and when it does. */
  at(x: number, y: number, z: number, nx: number, ny: number, nz: number, out: Uint8Array, o: number) {
    const S = Lamps.SIZE;
    const k = this.key(Math.floor(x / S), Math.floor(y / S), Math.floor(z / S));
    if (k !== this.lastKey) [this.lastKey, this.lastList] = [k, this.cells.get(k)];
    const list = this.lastList;
    let r = 0, g = 0, b = 0, w = 0, t = 0;
    if (list)
      for (const l of list) {
        const dx = l.p[0] - x, dy = l.p[1] - y, dz = l.p[2] - z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > l.r * l.r) continue;
        const d = Math.sqrt(d2) + 1e-4;
        const f = 1 - d / l.r;
        // Light wraps round what is soft: half of it comes from everywhere.
        const face = 0.5 + 0.5 * ((dx * nx + dy * ny + dz * nz) / d);
        const k = l.power * f * f * face;
        r += l.col[0] * k;
        g += l.col[1] * k;
        b += l.col[2] * k;
        w += k;
        t += k * l.when;
      }
    // (brighter than can be kept, it keeps its color, not its white)
    const over = Math.max(1, r * 0.5, g * 0.5, b * 0.5);
    [r, g, b] = [r / over, g / over, b / over];
    out[o] = Math.min(255, Math.sqrt(r * 0.5) * 255);
    out[o + 1] = Math.min(255, Math.sqrt(g * 0.5) * 255);
    out[o + 2] = Math.min(255, Math.sqrt(b * 0.5) * 255);
    out[o + 3] = w > 0 ? (t / w) * 255 : 0;
  }
}
/**
 * The lamps' light on every point (`glow`): what lights it at night and at the Kindling. With `later`, it is left dark
 * and the work kept there, to be done after the first picture (by day nothing of it shows: `glowing` is 0).
 */
const lightUp = (pos: Float32Array, nor: Int8Array, glow: Uint8Array, lamps: Lamps, from = 0, to = glow.length / 4) => {
  for (let i = from; i < to; i++)
    lamps.at(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], nor[i * 4] / 127, nor[i * 4 + 1] / 127, nor[i * 4 + 2] / 127, glow, i * 4);
};
export const geometryOf = (c: Chunk, lamps: Lamps, later?: (() => void)[]) => {
  const g = new THREE.BufferGeometry();
  const pos = c.pos.done;
  const nor = c.nor.done;
  const n = c.count;
  const glow = new Uint8Array(n * 4);
  const lit = new THREE.BufferAttribute(glow, 4, true);
  // kept for later in pieces of 20 000 points, so that no piece holds the page long
  if (later)
    for (let a = 0; a < n; a += 20000) {
      const b = Math.min(n, a + 20000);
      later.push(() => (lightUp(pos, nor, glow, lamps, a, b), b === n && (lit.needsUpdate = true)));
    }
  else lightUp(pos, nor, glow, lamps);
  // the chunk's own arrays, not copies (nothing grows into a chunk once its mesh is made, and nobody writes into these):
  // copying them was a fifth of this at the start
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 4, true));
  g.setAttribute("tint", new THREE.BufferAttribute(c.col.done, 4, true));
  g.setAttribute("glow", lit);
  g.setAttribute("tag", new THREE.BufferAttribute(c.tag.done, 1));
  if (c.fold.n) g.setAttribute("fold", new THREE.BufferAttribute(c.fold.done, 4));
  g.setIndex(new THREE.BufferAttribute(c.idx.done, 1));
  g.computeBoundingSphere();
  // From afar the same points are joined by fewer triangles.
  for (const level of ["far", "dim"] as const) {
    const h = new THREE.BufferGeometry();
    for (const k of ["position", "normal", "tint", "glow", "tag", ...(c.fold.n ? ["fold"] : [])]) h.setAttribute(k, g.getAttribute(k));
    h.setIndex(new THREE.BufferAttribute(c[level].done, 1));
    h.boundingSphere = g.boundingSphere;
    g.userData[level] = h;
  }
  return g;
};
