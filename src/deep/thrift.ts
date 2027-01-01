/**
 * What of the city's big meshes is drawn, and what isn't: corners that are the same are worked out once, and what is
 * inside the rock of a hill never is. The corners themselves stay as they are and where they are: a building that is
 * opened or grows finds its own there, and has a mesh of its own from then on.
 */
import * as THREE from "three";
import { rockAt } from "./crests";

/** How deep in the rock a point has to be on all sides, so that it is surely never seen. */
const DEEP = 0.7;
const under = (x: number, y: number, z: number) => {
  for (const a of [-DEEP, 0, DEEP])
    for (const c of [-DEEP, 0, DEEP])
      if (rockAt(x + a, z + c) < y + DEEP) return false;
  return true;
};
/** Whether all of a triangle is in the rock, not only its corners: between two hills there is a lane. */
export const buried = (p: ArrayLike<number>, i: number) => {
  const [a, b, c] = [i * 3, i * 3 + 3, i * 3 + 6];
  if (!under(p[a], p[a + 1], p[a + 2])) return false;
  const long = Math.max(
    Math.hypot(p[a] - p[b], p[a + 2] - p[b + 2]),
    Math.hypot(p[b] - p[c], p[b + 2] - p[c + 2]),
    Math.hypot(p[c] - p[a], p[c + 2] - p[a + 2]),
  );
  const n = Math.max(1, Math.ceil(long / 0.6));
  for (let u = 0; u <= n; u++)
    for (let v = 0; v <= n - u; v++) {
      const [f, g] = [u / n, v / n];
      const at = (k: number) =>
        p[a + k] + (p[b + k] - p[a + k]) * f + (p[c + k] - p[a + k]) * g;
      if (!under(at(0), at(1), at(2))) return false;
    }
  return true;
};
/** Gives a mesh the list of the corners to draw. */
export function thrifty(g: THREE.BufferGeometry) {
  const p = g.getAttribute("position").array;
  const rest = ["normal", "color", "win"].flatMap((n) => {
    const a = g.getAttribute(n);
    return a ? [{ a: a.array, n: a.itemSize }] : [];
  });
  const same = (i: number, j: number) => {
    for (let k = 0; k < 3; k++) if (p[i * 3 + k] !== p[j * 3 + k]) return false;
    for (const { a, n } of rest)
      for (let k = 0; k < n; k++)
        if (a[i * n + k] !== a[j * n + k]) return false;
    return true;
  };
  const many = p.length / 3;
  const index = new Uint32Array(many);
  const first = new Uint32Array(many);
  let to = 0;
  for (let i = 0; i < many; i++) {
    // A face of four corners is two triangles one after the other, with two corners in common.
    const own = i - (i % 3);
    first[i] = i;
    for (let j = own - 1; j >= Math.max(0, own - 3); j--)
      if (same(i, j)) {
        first[i] = first[j];
        break;
      }
    if (i % 3 < 2 || buried(p, own)) continue;
    index.set([first[own], first[own + 1], first[i]], to);
    to += 3;
  }
  g.setIndex(new THREE.BufferAttribute(index.slice(0, to), 1));
}
