/** Rock and bone as triangles: strips round a body, and any solid that a function can describe. */
import * as THREE from "three";
import { mix, type P3 } from "./base";
import { bakedSolid } from "./bake";
import type { RockArrays } from "./rockmesh";

export { drawBody, drawMass, Strips, type RockArrays } from "./rockmesh";
export { floorAt, round } from "./stone";

/** A parcel of rock's arrays (rockmesh.ts, perhaps made in a worker) as a geometry. */
export function rockGeometry(a: RockArrays) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(a.pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(a.nor, 4, true));
  g.setAttribute("loc", new THREE.BufferAttribute(a.loc, 4));
  g.setIndex(new THREE.BufferAttribute(a.idx, 1));
  return g;
}

/** Any solid: `f` is under 0 inside. Smooth all over, in squares of `step`. */
/**
 * A surface from a distance function, by surface nets. Only near the surface is it sampled finely: first every
 * `C`-th point, then the fine points of a coarse cell only if a corner of it lies within `C · step · BAND` of the
 * surface; elsewhere the fine points take the value of the cell's nearest corner (same side, far from the surface).
 * The skull's terms are not exact distances, so the band is wide; dev/zion-solid.ts compares it with a full sampling.
 * (Building the skeleton took 21 to 32 s in the browser on 27 Dec, most of it sampling empty space.)
 */
export function solid(f: (x: number, y: number, z: number) => number, lo: P3, hi: P3, step: number, full = false, BAND = 3, normals = true) {
  const n = [0, 1, 2].map((k) => Math.ceil((hi[k] - lo[k]) / step) + 1);
  const val = new Float32Array(n[0] * n[1] * n[2]);
  const id = (i: number, j: number, k: number) => i + n[0] * (j + n[1] * k);
  const at = (i: number, j: number, k: number) => f(lo[0] + i * step, lo[1] + j * step, lo[2] + k * step);
  const C = 4;
  if (full) {
    for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) val[id(i, j, k)] = at(i, j, k);
  } else {
    const nc = n.map((v) => Math.ceil((v - 1) / C) + 1);
    const cid = (I: number, J: number, K: number) => I + nc[0] * (J + nc[1] * K);
    const cv = new Float32Array(nc[0] * nc[1] * nc[2]);
    for (let K = 0; K < nc[2]; K++)
      for (let J = 0; J < nc[1]; J++) for (let I = 0; I < nc[0]; I++) cv[cid(I, J, K)] = at(Math.min(I * C, n[0] - 1), Math.min(J * C, n[1] - 1), Math.min(K * C, n[2] - 1));
    const band = C * step * BAND;
    const exact = new Uint8Array(val.length);
    for (let K = 0; K < nc[2] - 1; K++)
      for (let J = 0; J < nc[1] - 1; J++)
        for (let I = 0; I < nc[0] - 1; I++) {
          let near = false;
          for (let c = 0; c < 8 && !near; c++) near = Math.abs(cv[cid(I + (c & 1), J + ((c >> 1) & 1), K + (c >> 2))]) < band;
          const [i1, j1, k1] = [Math.min((I + 1) * C, n[0] - 1), Math.min((J + 1) * C, n[1] - 1), Math.min((K + 1) * C, n[2] - 1)];
          for (let k = K * C; k <= k1; k++)
            for (let j = J * C; j <= j1; j++)
              for (let i = I * C; i <= i1; i++) {
                const o = id(i, j, k);
                if (exact[o]) continue;
                if (near) (val[o] = at(i, j, k)), (exact[o] = 1);
                else val[o] = cv[cid(Math.round(i / C), Math.round(j / C), Math.round(k / C))];
              }
        }
  }
  const vert = new Int32Array(val.length).fill(-1);
  const pos: number[] = [];
  const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < n[2] - 1; k++)
    for (let j = 0; j < n[1] - 1; j++)
      for (let i = 0; i < n[0] - 1; i++) {
        const v = Array.from({ length: 8 }, (_, c) => val[id(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]);
        let [x, y, z, m] = [0, 0, 0, 0];
        for (const [a, b] of EDGES)
          if (v[a] < 0 !== v[b] < 0) {
            const t = v[a] / (v[a] - v[b]);
            x += mix(a & 1, b & 1, t);
            y += mix((a >> 1) & 1, (b >> 1) & 1, t);
            z += mix(a >> 2, b >> 2, t);
            m++;
          }
        if (!m) continue;
        vert[id(i, j, k)] = pos.length / 3;
        pos.push(lo[0] + (i + x / m) * step, lo[1] + (j + y / m) * step, lo[2] + (k + z / m) * step);
      }
  const idx: number[] = [];
  const quad = (a: number, b: number, c: number, d: number, turned: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (turned) idx.push(a, c, b, a, d, c);
    else idx.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < n[2] - 1; k++)
    for (let j = 1; j < n[1] - 1; j++)
      for (let i = 1; i < n[0] - 1; i++) {
        const v = val[id(i, j, k)] < 0;
        if (v !== val[id(i + 1, j, k)] < 0) quad(vert[id(i, j - 1, k - 1)], vert[id(i, j, k - 1)], vert[id(i, j, k)], vert[id(i, j - 1, k)], !v);
        if (v !== val[id(i, j + 1, k)] < 0) quad(vert[id(i - 1, j, k - 1)], vert[id(i - 1, j, k)], vert[id(i, j, k)], vert[id(i, j, k - 1)], !v);
        if (v !== val[id(i, j, k + 1)] < 0) quad(vert[id(i - 1, j - 1, k)], vert[id(i, j - 1, k)], vert[id(i, j, k)], vert[id(i - 1, j, k)], !v);
      }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const nor = new Float32Array(pos.length);
  const e = step * 0.5;
  for (let i = 0; normals && i < pos.length; i += 3) {
    const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]];
    const d = [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)];
    const l = Math.hypot(d[0], d[1], d[2]) || 1;
    for (let k = 0; k < 3; k++) nor[i + k] = d[k] / l;
  }
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

/**
 * A surface by its name: from the bake when it is there (bake.ts bakedSolid), else made by `make` (and kept, for the bake
 * script to write). Only for surfaces whose normals are made afresh afterwards (computeVertexNormals): a baked one
 * carries none.
 */
export const MADE = new Map<string, THREE.BufferGeometry>();
export function namedSolid(name: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  const b = bakedSolid(name);
  if (b) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(b.pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(b.pos.length), 3));
    g.setIndex(new THREE.BufferAttribute(b.idx, 1));
    return g;
  }
  const g = make();
  MADE.set(name, g);
  return g;
}
