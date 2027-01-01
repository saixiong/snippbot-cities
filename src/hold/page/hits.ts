/**
 * Which building a line of sight meets, from the very triangles the city is drawn with, as they are now: what is folded
 * down or away for the eye isn't met. A building's box alone would do for the pointer, but a press on the sky beside a
 * steep roof, or on a wall that stands before the house, would open the house.
 */
import * as THREE from "three";
import type { Stuff } from "../kit";
import type { Drawn } from "../register";

interface Skin {
  /** the corners, three numbers each, as the card has them now */
  pos: ArrayLike<number>;
  attr: THREE.BufferAttribute;
  from: number;
  to: number;
  /** seen from both sides */
  both: boolean;
}
interface Walls {
  id: string;
  skins: Skin[];
  /** the box round all of it, as it was drawn */
  low: [number, number, number];
  high: [number, number, number];
}
/** How far along a line of sight enters a box, or null. */
const enter = (o: THREE.Vector3, d: THREE.Vector3, b: Walls): number | null => {
  let [near, far] = [0, Infinity];
  for (let a = 0; a < 3; a++) {
    const [p, v] = [o.getComponent(a), d.getComponent(a)];
    if (Math.abs(v) < 1e-9) {
      if (p < b.low[a] || p > b.high[a]) return null;
      continue;
    }
    const [t, u] = [(b.low[a] - p) / v, (b.high[a] - p) / v];
    near = Math.max(near, Math.min(t, u));
    far = Math.min(far, Math.max(t, u));
    if (near > far) return null;
  }
  return near;
};
/** Calls `met` with how far off each triangle on the line is (Möller and Trumbore), and whether one sees its front. */
const meets = (s: Skin, o: THREE.Vector3, d: THREE.Vector3, met: (far: number, front: boolean) => void) => {
  const p = s.pos;
  for (let v = s.from; v + 2 < s.to; v += 3) {
    const i = v * 3;
    const [ax, ay, az] = [p[i], p[i + 1], p[i + 2]];
    const [ux, uy, uz] = [p[i + 3] - ax, p[i + 4] - ay, p[i + 5] - az];
    const [vx, vy, vz] = [p[i + 6] - ax, p[i + 7] - ay, p[i + 8] - az];
    const [px, py, pz] = [d.y * vz - d.z * vy, d.z * vx - d.x * vz, d.x * vy - d.y * vx];
    const det = ux * px + uy * py + uz * pz;
    if (Math.abs(det) < 1e-10) continue;
    const [sx, sy, sz] = [o.x - ax, o.y - ay, o.z - az];
    const a = (sx * px + sy * py + sz * pz) / det;
    if (a < 0 || a > 1) continue;
    const [qx, qy, qz] = [sy * uz - sz * uy, sz * ux - sx * uz, sx * uy - sy * ux];
    const b = (d.x * qx + d.y * qy + d.z * qz) / det;
    if (b < 0 || a + b > 1) continue;
    const t = (vx * qx + vy * qy + vz * qz) / det;
    if (t > 0.05) met(t, det > 0);
  }
};
export class Hits {
  private all: Walls[] = [];
  /** `both`: which of the stuffs one sees from both sides; `whole`: the corners as they were drawn, before anything was folded */
  constructor(drawn: Drawn, both: (stuff: Stuff) => boolean, private whole: (attr: THREE.BufferAttribute) => ArrayLike<number> = (a) => a.array) {
    const by = new Map<string, Walls>();
    for (const piece of drawn.pieces) {
      if (!piece.id) continue;
      let w = by.get(piece.id);
      if (!w) by.set(piece.id, (w = { id: piece.id, skins: [], low: [Infinity, Infinity, Infinity], high: [-Infinity, -Infinity, -Infinity] }));
      for (const r of piece.runs) {
        const attr = drawn.geo.get(r.stuff)?.getAttribute("position") as THREE.BufferAttribute | undefined;
        if (!attr) continue;
        const pos = attr.array as ArrayLike<number>;
        w.skins.push({ pos, attr, from: r.from, to: r.to, both: both(r.stuff) });
        for (let i = r.from * 3; i < r.to * 3; i++) {
          const a = i % 3;
          if (pos[i] < w.low[a]) w.low[a] = pos[i];
          if (pos[i] > w.high[a]) w.high[a] = pos[i];
        }
      }
    }
    this.all = [...by.values()];
  }
  /** The building met first, and how far off. `closing`: one whose walls are on their way back, met as if they stood. */
  first(ray: THREE.Ray, gone: ReadonlySet<string> = new Set(), closing: string | null = null): { id: string; far: number } | null {
    const { origin: o, direction: d } = ray;
    const on: { w: Walls; t: number }[] = [];
    for (const w of this.all) {
      const t = gone.has(w.id) ? null : enter(o, d, w);
      if (t !== null) on.push({ w, t });
    }
    let [id, best] = ["", Infinity];
    for (const { w, t } of on.sort((p, q) => p.t - q.t)) {
      if (t > best) break;
      for (const s of w.skins)
        meets(w.id === closing ? { ...s, pos: this.whole(s.attr) } : s, o, d, (far, front) => {
          if ((front || s.both) && far < best) [id, best] = [w.id, far];
        });
    }
    return id ? { id, far: best } : null;
  }
  /** Whose wall it is that is drawn so far along the line. */
  of(ray: THREE.Ray, far: number, gone: ReadonlySet<string> = new Set()): string | null {
    const p = ray.at(far, new THREE.Vector3());
    let [best, least]: [string | null, number] = [null, 0.08 + far * 0.002];
    for (const w of this.all) {
      if (gone.has(w.id)) continue;
      if ([0, 1, 2].some((a) => p.getComponent(a) < w.low[a] - 0.3 || p.getComponent(a) > w.high[a] + 0.3)) continue;
      for (const s of w.skins)
        meets(s, ray.origin, ray.direction, (t) => {
          if (Math.abs(t - far) < least) [best, least] = [w.id, Math.abs(t - far)];
        });
    }
    return best;
  }
}
