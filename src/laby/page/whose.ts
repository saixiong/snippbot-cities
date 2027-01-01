/**
 * Whose is what one sees at a point of the city, asked of the very triangles that are on the screen: each carries whose it is
 * (mesh.ts `who`, in its `tag`). The page knows from the card where a pixel's point is (probe.ts); this says which home or place
 * drew what lies there. Bare ground, a bough, a cap, leaves or somebody passing belong to none, however near a house they are.
 */
import type * as THREE from "three";

type V3 = readonly [number, number, number];
/** a chunk's triangles from `from` to `to` in its index are all of `who`, and lie in `box` */
interface Run {
  who: number;
  from: number;
  to: number;
  box: number[];
}
/** The point lies right on what is drawn there: so much off by the numbers alone, and for each unit it is away. */
const [LOOSE, AFAR] = [0.06, 0.0015];
/** What sways (skin.ts swayed: the part of `tag` after the point) may be this much further off. */
const SWAY = 1.4;

const known = new WeakMap<THREE.BufferGeometry, Run[]>();
/** Each home and place is drawn in one go, so that its triangles stand together: found once for each chunk. */
const runsOf = (g: THREE.BufferGeometry): Run[] => {
  let runs = known.get(g);
  if (runs) return runs;
  known.set(g, (runs = []));
  const [tag, pos, idx] = [g.getAttribute("tag")?.array, g.getAttribute("position").array, g.index?.array];
  if (!tag || !idx) return runs;
  let run: Run = { who: 0, from: 0, to: 0, box: [] };
  for (let i = 0; i < idx.length; i += 3) {
    const who = Math.floor(tag[idx[i]] + 1e-4);
    if (who !== run.who) {
      run = { who, from: i, to: i, box: [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity] };
      if (who) runs.push(run);
    }
    if (!who) continue;
    run.to = i + 3;
    for (let j = 0; j < 3; j++)
      for (let k = 0; k < 3; k++) {
        const v = pos[idx[i + j] * 3 + k];
        if (v < run.box[k]) run.box[k] = v;
        if (v > run.box[k + 3]) run.box[k + 3] = v;
      }
  }
  return runs;
};
/** How far a point is from a triangle (Ericson, Real-Time Collision Detection 5.1.5: by its two sides from the first corner). */
const farFrom = (p: V3, a: V3, b: V3, c: V3) => {
  const sub = (x: V3, y: V3) => [x[0] - y[0], x[1] - y[1], x[2] - y[2]] as const;
  const dot = (x: V3, y: V3) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
  const [ab, ac, ap] = [sub(b, a), sub(c, a), sub(p, a)];
  const at = (u: number, v: number) =>
    Math.hypot(ap[0] - ab[0] * u - ac[0] * v, ap[1] - ab[1] * u - ac[1] * v, ap[2] - ab[2] * u - ac[2] * v);
  const [d1, d2, bb, bc, cc] = [dot(ab, ap), dot(ac, ap), dot(ab, ab), dot(ab, ac), dot(ac, ac)];
  if (d1 <= 0 && d2 <= 0) return at(0, 0);
  const [d3, d4] = [d1 - bb, d2 - bc];
  if (d3 >= 0 && d4 <= d3) return at(1, 0);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return at(d1 / (d1 - d3), 0);
  const [d5, d6] = [d1 - bc, d2 - cc];
  if (d6 >= 0 && d5 <= d6) return at(0, 1);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return at(0, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    return at(1 - w, w);
  }
  const sum = va + vb + vc;
  return sum > 0 ? at(vb / sum, vc / sum) : at(0, 0);
};
/** For each point that is seen from `eye`: whose drawing lies there (`who`), 0 for nobody's. `meshes`: what is drawn. */
const whoseAt = (meshes: Iterable<THREE.Mesh>, points: readonly (THREE.Vector3 | null)[], eye: THREE.Vector3): number[] => {
  const out = points.map(() => 0);
  const best = points.map(() => Infinity);
  const loose = points.map((p) => (p ? LOOSE + p.distanceTo(eye) * AFAR : 0));
  const list = points.map((p): V3 | null => p && [p.x, p.y, p.z]);
  for (const m of meshes) {
    const ball = m.geometry.boundingSphere;
    if (!m.visible || (ball && !points.some((p) => p && ball.distanceToPoint(p) < SWAY + 1))) continue;
    const [tag, pos, idx] = [m.geometry.getAttribute("tag")?.array, m.geometry.getAttribute("position").array, m.geometry.index?.array];
    for (const { who, from, to, box } of runsOf(m.geometry)) {
      const near = list.flatMap((p, i) => (p && [0, 1, 2].every((k) => p[k] > box[k] - SWAY && p[k] < box[k + 3] + SWAY) ? [i] : []));
      if (!near.length) continue;
      // the box round these points: most triangles are nowhere near it
      const lo = [0, 1, 2].map((k) => Math.min(...near.map((i) => list[i]![k] - loose[i])));
      const hi = [0, 1, 2].map((k) => Math.max(...near.map((i) => list[i]![k] + loose[i])));
      for (let t = from; t < to; t += 3) {
        const [a, b, c] = [idx![t] * 3, idx![t + 1] * 3, idx![t + 2] * 3];
        const sway = (tag![idx![t]] + 1e-4 - who) * SWAY;
        const beside = (k: number) =>
          Math.max(pos[a + k], pos[b + k], pos[c + k]) + sway < lo[k] || Math.min(pos[a + k], pos[b + k], pos[c + k]) - sway > hi[k];
        if (beside(0) || beside(1) || beside(2)) continue;
        const [A, B, C] = [a, b, c].map((q): V3 => [pos[q], pos[q + 1], pos[q + 2]]);
        for (const i of near) {
          // (what sways may be the one from further off, but doesn't win for it: the wall the point lies on is nearer)
          const off = farFrom(list[i]!, A, B, C);
          if (off - sway < loose[i] && off < best[i]) [best[i], out[i]] = [off, who];
        }
      }
    }
  }
  return out;
};
/** ... and which home or place that is, as the rooms lane tells: null where none is seen. */
export const seenAs = (
  meshes: Iterable<THREE.Mesh>,
  rooms: { drew(who: number): string | null; within(p: V3): string | null },
  points: readonly (THREE.Vector3 | null)[],
  eye: THREE.Vector3,
): (string | null)[] => {
  const who = whoseAt(meshes, points, eye);
  return points.map((p, i) => p && (rooms.drew(who[i]) ?? rooms.within([p.x, p.y, p.z])));
};
