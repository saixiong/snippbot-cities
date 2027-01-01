/**
 * The leaves as the page draws them near the eye, asked in Node (dev/laby-views-sight.ts): each tuft's own blades
 * (leaves.ts nearShape), cut to their outline, thinned near the eye and drawn back from it by the skin's rules, the
 * undergrowth along the roads with them. The numbers are the shader's (skin.ts LEAF_EDGE and LOOK, leaves.ts PLACE); the
 * wind isn't asked: it moves a tuft by less than its size.
 */
import * as THREE from "three";
import { drawBack, MID, NEAR, nearShape } from "../src/laby/leaves";
import type { World } from "../src/laby/world";
import { Grid, type V3 } from "./laby-views-grid";

const clamp = (x: number) => Math.min(1, Math.max(0, x));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const S = (x: number) => Math.sin(Math.PI * clamp(x));
const fract = (x: number) => x - Math.floor(x);
/** skin.ts leafIn: above 0 is leaf. `v` from stalk to tip, `a` from the midrib in shares of the widest half. */
export const leafIn = (k: number, v: number, a: number): number => {
  switch (k) {
    case 3:
      return S(v ** 0.6) ** 0.9 - a;
    case 4: {
      const e = Math.sqrt(Math.max(0, 1 - (2 * v - 1) ** 2));
      return v > 0.3 ? e - a : Math.min(e - a, a - (0.3 - v) * 0.75);
    }
    case 5: {
      const e = Math.max(S(v ** 0.62) ** 0.7, 0.8 * Math.sqrt(Math.max(0, 1 - ((v - 0.12) / 0.2) ** 2)));
      return v > 0.2 ? e - a : Math.min(e - a, a - (0.2 - v) * 1.1);
    }
    case 6:
    case 7: {
      const env = S(v ** 0.62) ** 1.25 * smooth(0.04, 0.16, v);
      const x = fract(v * (k === 6 ? 15 : 24) - a * (k === 6 ? 1.3 + a * 2.2 : 2.4)) - 0.5;
      const pw = (k === 6 ? 0.38 * (0.86 + 0.14 * Math.sin(a * 40)) : 0.22) * (1 - (0.7 * a) / Math.max(env, 0.05));
      return Math.max(0.045 - a, Math.min(env - a, pw - Math.abs(x)));
    }
    case 8: {
      const e = S(v ** 0.55) ** 0.6 * Math.min(1, 0.2 + v * 3);
      return v < 0.92 ? e - a : Math.min(e - a, a - (v - 0.92) * 1.2);
    }
    case 9:
      return Math.min(1, (1 - v) * 1.6) ** 0.8 * Math.min(1, 0.35 + v * 6) - a;
    case 10: {
      const x = a * 6 + Math.sin(v * 7 + Math.floor(a * 6) * 1.7) * 0.15;
      const end = 0.5 + 0.5 * fract(Math.sin(Math.floor(x) * 78.233) * 43758.5453);
      return Math.min(1 - a, end - v, 0.24 * (1 - (0.6 * v) / end) - Math.abs(fract(x) - 0.5));
    }
    case 11:
      return 0.6 * S(v) - a;
    default: {
      let env = S(v ** (k === 2 ? 0.8 : 0.72)) ** (k === 2 ? 0.7 : 0.75);
      if (k === 2) return env * (0.4 + 0.6 * smooth(0.15, 0.85, 0.5 + 0.5 * Math.cos(v * 15.7 - 0.6))) - a;
      env *= 1 + (env - 1) * smooth(0.55, 1, v);
      return env * (1 + 0.025 * Math.sin(v * 47)) - a;
    }
  }
};

/** one leaf of a tuft: its triangles from `from` to `to`, and the ball they lie in, in the tuft's own room */
interface Leaf {
  from: number;
  to: number;
  mid: V3;
  reach: number;
}
interface Shape {
  s: ReturnType<typeof nearShape>;
  leaves: Leaf[];
  /** as far as any of it reaches from the tuft's place */
  reach: number;
}
const shapeFor = (form: number, variant: number, mid: boolean): Shape => {
  const s = nearShape(form, variant, mid);
  const leaves: Leaf[] = [];
  let reach = 0;
  for (let i = 0; i < s.idx.length; i += 3) {
    const r = s.idx[i] * 4;
    const m: V3 = [s.root[r], s.root[r + 1], s.root[r + 2]];
    const last = leaves[leaves.length - 1];
    if (last && last.mid.every((x, k) => x === m[k])) last.to = i + 3;
    else leaves.push({ from: i, to: i + 3, mid: m, reach: 0 });
    // the strip is wider than the leaf in it: the ball round the strip itself
    const l = leaves[leaves.length - 1];
    for (let j = 0; j < 3; j++) {
      const q = s.idx[i + j] * 3;
      const p = [s.pos[q], s.pos[q + 1], s.pos[q + 2]];
      l.reach = Math.max(l.reach, Math.hypot(p[0] - m[0], p[1] - m[1], p[2] - m[2]));
      reach = Math.max(reach, Math.hypot(p[0], p[1], p[2]));
    }
  }
  return { s, leaves, reach };
};

interface Packed {
  n: number;
  at: Float32Array;
  turn: Float32Array;
  nn: Int8Array;
}
/** The tufts' shapes and places, a grid over them, and what a line from the eye meets. */
export class LeafSoup {
  private at: Float32Array;
  private turn: Float32Array;
  /** form * 2 + variant, and whether it is undergrowth (grown in near the eye only) */
  private kind: Uint8Array;
  private low: Uint8Array;
  private tag: Float32Array;
  private grid: Grid;
  private stamp: Int32Array;
  private ray = 0;
  private near: (Shape | undefined)[] = [];
  private mid: (Shape | undefined)[] = [];
  readonly tufts: number;
  constructor(world: World) {
    // every tuft is in the near layer, by plant and cell (leaves.ts Layer)
    const layer = (world as unknown as { green: { nearLayer: { plants: Map<string, { cells: unknown[] }> } } }).green.nearLayer;
    const Layer = layer.constructor as unknown as { packed(c: unknown): Packed };
    const cells = [...layer.plants].flatMap(([key, p]) => {
      const [form, variant] = key.split("/").map(Number);
      return p.cells.map((c) => ({ kind: form * 2 + variant, c: Layer.packed(c) }));
    });
    const n = cells.reduce((a, x) => a + x.c.n, 0);
    this.tufts = n;
    this.at = new Float32Array(n * 4);
    this.turn = new Float32Array(n * 4);
    this.kind = new Uint8Array(n);
    this.low = new Uint8Array(n);
    this.tag = new Float32Array(n);
    const boxes = new Float32Array(n * 6);
    let i = 0;
    for (const { kind, c } of cells) {
      this.at.set(c.at.subarray(0, c.n * 4), i * 4);
      this.turn.set(c.turn.subarray(0, c.n * 4), i * 4);
      const reach = Math.max(this.shape(kind, false).reach, this.shape(kind, true).reach);
      for (let j = 0; j < c.n; j++, i++) {
        this.kind[i] = kind;
        this.low[i] = c.nn[j * 4 + 3] > 63 ? 1 : 0;
        const [x, y, z, r] = this.at.subarray(i * 4, i * 4 + 4);
        this.tag[i] = fract(Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453);
        for (let k = 0; k < 3; k++) {
          boxes[i * 6 + k] = this.at[i * 4 + k] - r * reach;
          boxes[i * 6 + 3 + k] = this.at[i * 4 + k] + r * reach;
        }
      }
    }
    this.grid = new Grid(boxes, n);
    this.stamp = new Int32Array(n);
  }
  private shape(kind: number, mid: boolean): Shape {
    const list = mid ? this.mid : this.near;
    return (list[kind] ??= shapeFor(kind >> 1, mid ? 0 : kind & 1, mid));
  }
  /** how far along the line (`d` has length 1) the first leaf is that is drawn there, within `far`; Infinity for none */
  hit(o: readonly number[], d: readonly number[], far: number, gone: (p: V3) => boolean): number {
    let best = far;
    const stamp = ++this.ray;
    this.grid.walk(o, d, far, (i) => {
      if (this.stamp[i] === stamp) return best;
      this.stamp[i] = stamp;
      const t = this.tuft(i, o, d, best, gone);
      if (t < best) best = t;
      return best;
    });
    return best < far ? best : Infinity;
  }
  private tuft(i: number, o: readonly number[], d: readonly number[], far: number, gone: (p: V3) => boolean): number {
    const A = this.at;
    const [x, y, z, r] = [A[i * 4], A[i * 4 + 1], A[i * 4 + 2], A[i * 4 + 3]];
    const [ox, oy, oz] = [o[0] - x, o[1] - y, o[2] - z];
    const away = Math.hypot(ox, oy, oz);
    if (away >= NEAR && this.low[i]) return Infinity;
    const shape = this.shape(this.kind[i], away >= NEAR);
    if (away > MID + 20) return Infinity;
    // past the ball it lies in
    const along = -(ox * d[0] + oy * d[1] + oz * d[2]);
    const R = shape.reach * r;
    if (away * away - along * along > R * R || along + R < 0 || along - R > far) return Infinity;
    // undergrowth grows in as the eye comes near
    const grown = this.low[i] ? smooth(NEAR, NEAR - 10, away) : 1;
    if (grown < 0.02) return Infinity;
    // into the tuft's own room (its turn undone, its size 1): the same `t` along the line
    const q = this.turn.subarray(i * 4, i * 4 + 4);
    const k = 1 / (r * grown);
    const O = unturned(ox, oy, oz, q).map((v) => v * k) as V3;
    const D = unturned(d[0], d[1], d[2], q).map((v) => v * k) as V3;
    const dd = D[0] * D[0] + D[1] * D[1] + D[2] * D[2];
    const thin = this.tag[i];
    let best = far;
    const { s, leaves } = shape;
    for (const l of leaves) {
      // a leaf right at the eye draws back into its middle
      let size = 1;
      if (away < NEAR) {
        const dm = Math.hypot(l.mid[0] - O[0], l.mid[1] - O[1], l.mid[2] - O[2]) / k;
        size = drawBack(dm, l.reach * r);
        if (size < 0.02) continue;
      }
      const [mx, my, mz] = [O[0] - l.mid[0], O[1] - l.mid[1], O[2] - l.mid[2]];
      const b = (mx * D[0] + my * D[1] + mz * D[2]) / dd;
      const cc = mx * mx + my * my + mz * mz - b * b * dd;
      if (cc > (l.reach * size) ** 2) continue;
      const P: V3 = [l.mid[0] + mx / size, l.mid[1] + my / size, l.mid[2] + mz / size];
      const Q: V3 = [D[0] / size, D[1] / size, D[2] / size];
      for (let t = l.from; t < l.to; t += 3) {
        const at = this.blade(s, t, P, Q);
        if (!at || at.t <= 0.8 || at.t >= best) continue;
        if (leafIn(Math.round(at.kind), at.v, Math.abs(at.a)) < 0) continue;
        if (thin < (1 - smooth(6, 26, at.t)) * 0.45) continue;
        if (gone([o[0] + d[0] * at.t, o[1] + d[1] * at.t, o[2] + d[2] * at.t])) continue;
        best = at.t;
      }
    }
    return best < far ? best : Infinity;
  }
  /** a leaf's triangle, seen from either side: how far along, and where on the leaf */
  private blade(s: Shape["s"], t: number, o: V3, d: V3): { t: number; a: number; v: number; kind: number } | null {
    const [a, b, c] = [s.idx[t], s.idx[t + 1], s.idx[t + 2]];
    const P = s.pos;
    const [ax, ay, az] = [P[a * 3], P[a * 3 + 1], P[a * 3 + 2]];
    const [e1x, e1y, e1z] = [P[b * 3] - ax, P[b * 3 + 1] - ay, P[b * 3 + 2] - az];
    const [e2x, e2y, e2z] = [P[c * 3] - ax, P[c * 3 + 1] - ay, P[c * 3 + 2] - az];
    const [px, py, pz] = [d[1] * e2z - d[2] * e2y, d[2] * e2x - d[0] * e2z, d[0] * e2y - d[1] * e2x];
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-12) return null;
    const [tx, ty, tz] = [o[0] - ax, o[1] - ay, o[2] - az];
    const u = (tx * px + ty * py + tz * pz) / det;
    if (u < 0 || u > 1) return null;
    const [qx, qy, qz] = [ty * e1z - tz * e1y, tz * e1x - tx * e1z, tx * e1y - ty * e1x];
    const v = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
    if (v < 0 || u + v > 1) return null;
    const L = s.leaf;
    const on = (k: number) => L[a * 4 + k] * (1 - u - v) + L[b * 4 + k] * u + L[c * 4 + k] * v;
    return { t: (e2x * qx + e2y * qy + e2z * qz) / det, a: on(0), v: on(1), kind: L[a * 4 + 2] };
  }
}
/** a vector turned back by a quaternion */
const unturned = (x: number, y: number, z: number, q: ArrayLike<number>): V3 => {
  const [a, b, c, w] = [-q[0], -q[1], -q[2], q[3]];
  const [ux, uy, uz] = [b * z - c * y + w * x, c * x - a * z + w * y, a * y - b * x + w * z];
  return [x + 2 * (b * uz - c * uy), y + 2 * (c * ux - a * uz), z + 2 * (a * uy - b * ux)];
};
/** Everything that grows along the roads near an eye, grown at once wherever the eye may go (world.ts see grows it as it comes). */
export const growAll = (world: World) => {
  const w = world as unknown as { undergrowth: { regions: { c: V3 }[] } };
  for (const r of w.undergrowth.regions) world.see(new THREE.Vector3(...r.c));
};
