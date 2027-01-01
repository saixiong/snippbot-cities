/** Everything of the city that stands still, as triangles one can ask: what is under this point, what is between these two? */
import * as THREE from "three";
import { Kit } from "../src/hold/kit";
import { castle, keeps, spires } from "../src/hold/castle";
import { mines } from "../src/hold/mines";
import { liftFrame } from "../src/hold/lift";
import { floorOf, from, mountain } from "../src/hold/land";
import { places } from "../src/hold/places";
import { GATES, TOWERS } from "../src/hold/plan";
import { crystals, gate, lamps, ramps, roads, tower, walls } from "../src/hold/rock";
import { slabs, springs } from "../src/hold/springs";
import type { Stuffs } from "../src/hold/stuff";
import { city } from "../src/hold/town";
import { climb } from "../src/hold/ways";
import { track } from "../src/hold/trolley";

export const plain = new Proxy({}, { get: () => new THREE.MeshBasicMaterial() }) as Stuffs;
export interface Hit {
  at: number;
  what: string;
  stuff: string;
}
export class Solid {
  private cells = new Map<string, number[]>();
  private tri: Float64Array[] = [];
  private what: string[] = [];
  private stuff: string[] = [];
  static size = 2;
  add(what: string, draw: (k: Kit) => void) {
    const k = new Kit();
    draw(k);
    this.addGroup(what, k.meshes(plain));
  }
  /** What stands in a group, where it is at this moment. */
  addGroup(what: string, group: THREE.Object3D) {
    group.updateMatrixWorld(true);
    const v = new THREE.Vector3();
    group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const p = m.geometry.getAttribute("position");
      const ix = m.geometry.index;
      const n = ix ? ix.count : p.count;
      for (let i = 0; i < n; i += 3) {
        const t = new Float64Array(9);
        for (let j = 0; j < 3; j++) t.set(v.fromBufferAttribute(p, ix ? ix.getX(i + j) : i + j).applyMatrix4(m.matrixWorld).toArray(), j * 3);
        const id = this.tri.push(t) - 1;
        this.what.push(what);
        this.stuff.push(m.userData.stuff);
        const [x0, x1] = [Math.min(t[0], t[3], t[6]), Math.max(t[0], t[3], t[6])];
        const [z0, z1] = [Math.min(t[2], t[5], t[8]), Math.max(t[2], t[5], t[8])];
        for (let a = Math.floor(x0 / Solid.size); a <= Math.floor(x1 / Solid.size); a++)
          for (let b = Math.floor(z0 / Solid.size); b <= Math.floor(z1 / Solid.size); b++) {
            const c = `${a},${b}`;
            const l = this.cells.get(c);
            if (l) l.push(id);
            else this.cells.set(c, [id]);
          }
      }
    });
  }
  /** What a straight line meets, as shares of its length. */
  meets(a: readonly number[], b: readonly number[]): Hit[] {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const seen = new Set<number>();
    const out: Hit[] = [];
    const n = Math.max(1, Math.ceil((Math.hypot(d[0], d[2]) / Solid.size) * 4));
    for (let s = 0; s <= n; s++)
      for (const id of this.cells.get(`${Math.floor((a[0] + (d[0] * s) / n) / Solid.size)},${Math.floor((a[2] + (d[2] * s) / n) / Solid.size)}`) ?? []) {
        if (seen.has(id)) continue;
        seen.add(id);
        const t = this.tri[id];
        const [e, f] = [[t[3] - t[0], t[4] - t[1], t[5] - t[2]], [t[6] - t[0], t[7] - t[1], t[8] - t[2]]];
        const p = [d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]];
        const det = e[0] * p[0] + e[1] * p[1] + e[2] * p[2];
        if (Math.abs(det) < 1e-12) continue;
        const o = [a[0] - t[0], a[1] - t[1], a[2] - t[2]];
        const u = (o[0] * p[0] + o[1] * p[1] + o[2] * p[2]) / det;
        if (u < -1e-4 || u > 1 + 1e-4) continue;
        const q = [o[1] * e[2] - o[2] * e[1], o[2] * e[0] - o[0] * e[2], o[0] * e[1] - o[1] * e[0]];
        const v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det;
        if (v < -1e-4 || u + v > 1 + 1e-4) continue;
        const at = (f[0] * q[0] + f[1] * q[1] + f[2] * q[2]) / det;
        if (at >= 0 && at <= 1) out.push({ at, what: this.what[id], stuff: this.stuff[id] });
      }
    return out.sort((p, q) => p.at - q.at);
  }
  /** The highest thing under a point, between two heights; the paving counts. */
  under(x: number, z: number, high: number, low: number): { y: number; what: string } | null {
    const hits = this.meets([x, high, z], [x, low, z]).filter((h) => h.stuff !== "water" && h.stuff !== "glow");
    let best = hits.length ? { y: high + (low - high) * hits[0].at, what: hits[0].what } : null;
    const w = from(x, z);
    if (w.tier >= 0) {
      const y = floorOf(w.tier, x, z);
      if (y <= high && y >= low && (!best || y > best.y)) best = { y, what: "paving" };
    }
    return best;
  }
}
let whole: Solid | null = null;
/** The whole city. Made once for a test file. */
export const solidCity = (): Solid => {
  if (whole) return whole;
  const s = new Solid();
  for (const [name, draw] of Object.entries({ walls, crystals, ramps, roads, lamps, city, castle, keeps, spires, springs, slabs, track, places, mines, liftFrame })) s.add(name, draw as (k: Kit) => void);
  s.add("towers", (k) => TOWERS.forEach((t) => tower(k, t)));
  s.add("gates", (k) => GATES.forEach((g) => gate(k, g)));
  return (whole = s);
};
type P = readonly [number, number, number] | readonly number[];
/** Room for a body: nothing within reach of its shoulders. */
export const bodyFree = (city: Solid, p: P, r = 0.24): boolean =>
  [0.5, 0.9].every((h) =>
    [0, 1, 2, 3].every((i) => {
      const [c, s] = [Math.cos(i * 0.785) * r, Math.sin(i * 0.785) * r];
      return !city.meets([p[0] - c, p[1] + h, p[2] - s], [p[0] + c, p[1] + h, p[2] + s]).length;
    }),
  );
/** What is wrong with going straight from one point to another: no ground, or something in the way. */
export const stepWrong = (city: Solid, a: P, b: P, step?: number): string | null => {
  const long = Math.hypot(b[0] - a[0], b[2] - a[2]);
  // Every 0.1: a step edge or a gap shorter than that slips between two looks.
  const n = Math.max(1, Math.ceil(long / 0.1));
  for (let i = 0; i <= n; i++) {
    const [x, y0, z] = [0, 1, 2].map((j) => a[j] + ((b[j] - a[j]) * i) / n);
    const y = step === undefined ? y0 : climb(a[1], b[1], step, i / n);
    const g = city.under(x, z, y + 0.5, y - 1);
    if (!g || Math.abs(g.y - y) > 0.26) return `${g ? `${(y - g.y).toFixed(2)} over ${g.what}` : "nothing under"} at ${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(1)}`;
  }
  const [sx, sz] = long ? [((b[2] - a[2]) / long) * 0.17, (-(b[0] - a[0]) / long) * 0.17] : [0, 0];
  for (const h of [0.5, 0.95])
    for (const e of [-1, 1]) {
      const hit = city.meets([a[0] + sx * e, a[1] + h, a[2] + sz * e], [b[0] + sx * e, b[1] + h, b[2] + sz * e])[0];
      if (hit) return `${hit.what} ${hit.stuff} in the way at ${a.map((v) => v.toFixed(1)).join()}`;
    }
  return null;
};
export const stepFree = (city: Solid, a: P, b: P) => !stepWrong(city, a, b);
/** Where on the way from one point to another there is a step up or down, from 0 to 1; or null when it isn't one step. */
export const findStep = (city: Solid, a: P, b: P): number | null => {
  if (Math.abs(a[1] - b[1]) < 0.12 || Math.abs(a[1] - b[1]) > 0.56) return null;
  // Where the riser really is: of all places that pass, the one where the feet stay nearest to what is under them.
  const off = (t: number) => {
    const long = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const n = Math.max(1, Math.ceil(long / 0.05));
    let worst = 0;
    for (let i = 0; i <= n; i++) {
      const [x, z] = [a[0] + ((b[0] - a[0]) * i) / n, a[2] + ((b[2] - a[2]) * i) / n];
      const y = climb(a[1], b[1], t, i / n);
      const g = city.under(x, z, y + 0.5, y - 1);
      worst = Math.max(worst, g ? Math.abs(g.y - y) : 9);
    }
    return worst;
  };
  let best: { t: number; off: number } | null = null;
  for (let t = 0.05; t < 0.97; t += 0.05) {
    if (stepWrong(city, a, b, t)) continue;
    const o = off(t);
    if (!best || o < best.off) best = { t: +t.toFixed(2), off: o };
  }
  return best && best.t;
};
/** What is wrong with a line for a loaded thrum: no ground under it, or something in the way of its flanks and its load. */
/** `side` is half a loaded beast's width; `edge` asks for ground that far round each point too, for a margin. */
export const lineWrong = (city: Solid, pts: readonly P[], side = 0.7, edge = 0): { i: number; why: string }[] => {
  const bad: { i: number; why: string }[] = [];
  const round = edge ? [[0, 0], [edge, 0], [-edge, 0], [0, edge], [0, -edge]] : [[0, 0]];
  pts.forEach((p, i) => {
    const q = pts[Math.min(pts.length - 1, i + 2)];
    const where = p.map((v) => v.toFixed(0)).join();
    for (const [ex, ez] of round) {
      const [x, z] = [p[0] + ex, p[2] + ez];
      const g = city.under(x, z, p[1] + 0.6, p[1] - 1.2) ?? { y: from(x, z).tier < 0 ? mountain(x, z) : -99, what: "snow" };
      if (Math.abs(g.y - p[1]) > 0.35) {
        bad.push({ i, why: `${(p[1] - g.y).toFixed(2)} over ${g.what} at ${where}` });
        break;
      }
    }
    const d = Math.hypot(q[0] - p[0], q[2] - p[2]);
    if (!d) return;
    const [sx, sz] = [((q[2] - p[2]) / d) * side, (-(q[0] - p[0]) / d) * side];
    for (const h of [0.9, 1.7])
      for (const s of [-1, 0, 1]) {
        const hit = city.meets([p[0] + sx * s, p[1] + h, p[2] + sz * s], [q[0] + sx * s, q[1] + h, q[2] + sz * s])[0];
        if (hit) bad.push({ i, why: `through ${hit.what} ${hit.stuff} at ${where}` });
      }
  });
  return bad;
};
