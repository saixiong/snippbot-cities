/**
 * What stands in the way of the eye, from the city's own triangles: walls, towers, gates, ramps, the castle's steps,
 * the trolley, the rock. Houses are left out, for they fold down out of the way (`index.ts`). Built once, on the first
 * look into a building, as a grid of cubes three units wide; a line of sight is walked through the cubes it crosses.
 */
import type * as THREE from "three";
import type { Drawn } from "../register";

const SIZE = 3;
const key = (i: number, j: number, k: number) => ((i + 400) * 600 + (j + 200)) * 800 + (k + 400);

/** Triangles of one kind of stone, nine numbers each, and what it is called. */
export interface Source {
  what: string;
  tris: ArrayLike<number>;
}
/** What of the city's own drawing never folds: all that belongs to no house or place. */
export const unowned = (drawn: Drawn): Source[] => {
  const skip = new Map<string, [number, number][]>();
  for (const p of drawn.pieces) if (p.id) for (const r of p.runs) (skip.get(r.stuff) ?? skip.set(r.stuff, []).get(r.stuff)!).push([r.from, r.to]);
  const out: number[] = [];
  for (const [stuff, g] of drawn.geo) {
    if (stuff === "glass" || stuff === "glow" || stuff === "water") continue;
    const pos = g.getAttribute("position").array as ArrayLike<number>;
    const ranges = (skip.get(stuff) ?? []).sort((a, b) => a[0] - b[0]);
    let r = 0;
    for (let v = 0; v + 2 < pos.length / 3; v += 3) {
      while (r < ranges.length && ranges[r][1] <= v) r++;
      if (r < ranges.length && ranges[r][0] <= v) continue;
      for (let n = 0; n < 9; n++) out.push(pos[v * 3 + n]);
    }
  }
  return [{ what: "stone", tris: out }];
};
export class Sight {
  private tris: Float32Array;
  private what: string[] = [];
  /** of every triangle, which source it came from */
  private of: Uint16Array;
  private cells = new Map<number, number[]>();
  /** the triangles too big for the cells: tried on every line (before, they were never tried, so a ramp hid nothing) */
  private big: number[] = [];
  constructor(sources: readonly Source[]) {
    const total = sources.reduce((n, s) => n + s.tris.length, 0);
    this.tris = new Float32Array(total);
    this.of = new Uint16Array(total / 9);
    let at = 0;
    sources.forEach((s, i) => {
      this.what.push(s.what);
      for (let n = 0; n < s.tris.length; n++) this.tris[at + n] = s.tris[n];
      this.of.fill(i, at / 9, (at + s.tris.length) / 9);
      at += s.tris.length;
    });
    const t = this.tris;
    for (let n = 0; n < t.length / 9; n++) {
      const o = n * 9;
      const lo = [0, 1, 2].map((a) => Math.floor(Math.min(t[o + a], t[o + 3 + a], t[o + 6 + a]) / SIZE));
      const hi = [0, 1, 2].map((a) => Math.floor(Math.max(t[o + a], t[o + 3 + a], t[o + 6 + a]) / SIZE));
      // A great face (a ramp's side, the mountain's slope) would fill too many cells: it is tried on every line instead.
      if ((hi[0] - lo[0] + 1) * (hi[1] - lo[1] + 1) * (hi[2] - lo[2] + 1) > 4000) {
        this.big.push(n);
        continue;
      }
      for (let i = lo[0]; i <= hi[0]; i++)
        for (let j = lo[1]; j <= hi[1]; j++)
          for (let k = lo[2]; k <= hi[2]; k++) {
            const c = key(i, j, k);
            const list = this.cells.get(c);
            if (list) list.push(n);
            else this.cells.set(c, [n]);
          }
    }
  }
  /** which source the last line that met something met (for finding why a view was taken) */
  last = "";
  /** Whether something solid is on the line of sight before `far`. */
  // (`keep`, when given, has the last word on each triangle met: which source it is and how far along the line.)
  hit(ray: THREE.Ray, far: number, not = "", keep?: (what: string, t: number) => boolean): boolean {
    const seen = new Set<number>();
    const tested = new Set<number>();
    const { origin: o, direction: d } = ray;
    for (const n of this.big) {
      if (not && (not.endsWith("*") ? this.what[this.of[n]].startsWith(not.slice(0, -1)) : this.what[this.of[n]] === not)) continue;
      const t = this.cross(n, o, d);
      if (t > 0.05 && t < far && (!keep || keep(this.what[this.of[n]], t))) return ((this.last = this.what[this.of[n]]), true);
    }
    for (let s = 0; s < far + SIZE * 0.2; s += SIZE * 0.2) {
      const c = key(Math.floor((o.x + d.x * s) / SIZE), Math.floor((o.y + d.y * s) / SIZE), Math.floor((o.z + d.z * s) / SIZE));
      if (seen.has(c)) continue;
      seen.add(c);
      for (const n of this.cells.get(c) ?? []) {
        if (tested.has(n)) continue;
        tested.add(n);
        if (not && (not.endsWith("*") ? this.what[this.of[n]].startsWith(not.slice(0, -1)) : this.what[this.of[n]] === not)) continue;
        const t = this.cross(n, o, d);
        if (t > 0.05 && t < far && (!keep || keep(this.what[this.of[n]], t))) return ((this.last = this.what[this.of[n]]), true);
      }
    }
    return false;
  }
  /** Where a line meets one triangle (Möller and Trumbore), or -1. */
  private cross(n: number, o: THREE.Vector3, d: THREE.Vector3): number {
    const t = this.tris;
    const i = n * 9;
    const [e1x, e1y, e1z] = [t[i + 3] - t[i], t[i + 4] - t[i + 1], t[i + 5] - t[i + 2]];
    const [e2x, e2y, e2z] = [t[i + 6] - t[i], t[i + 7] - t[i + 1], t[i + 8] - t[i + 2]];
    const [px, py, pz] = [d.y * e2z - d.z * e2y, d.z * e2x - d.x * e2z, d.x * e2y - d.y * e2x];
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-9) return -1;
    const inv = 1 / det;
    const [sx, sy, sz] = [o.x - t[i], o.y - t[i + 1], o.z - t[i + 2]];
    const u = (sx * px + sy * py + sz * pz) * inv;
    if (u < 0 || u > 1) return -1;
    const [qx, qy, qz] = [sy * e1z - sz * e1y, sz * e1x - sx * e1z, sx * e1y - sy * e1x];
    const v = (d.x * qx + d.y * qy + d.z * qz) * inv;
    if (v < 0 || u + v > 1) return -1;
    return (e2x * qx + e2y * qy + e2z * qz) * inv;
  }
}
