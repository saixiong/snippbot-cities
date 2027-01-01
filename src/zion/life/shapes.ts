/** Small solids with a colour in every corner, for the people and creatures of Zionnel. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type G = THREE.BufferGeometry;
export const painted = (g: G, col = "#fff"): G => {
  const flat = g.index ? g.toNonIndexed() : g;
  const c = new THREE.Color(col);
  const n = flat.getAttribute("position").count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  flat.setAttribute("color", new THREE.BufferAttribute(a, 3));
  flat.deleteAttribute("uv");
  if (!flat.getAttribute("normal")) flat.computeVertexNormals();
  return flat;
};
export const one = (...all: G[]) => mergeGeometries(all)!;
export const ball = (x: number, y: number, z: number, rx: number, ry: number, rz: number, n = 7, col = "#fff") =>
  painted(new THREE.SphereGeometry(1, n, Math.max(4, Math.round(n * 0.7))).scale(rx, ry, rz).translate(x, y, z), col);
export const lathe = (pts: [number, number][], n: number, col = "#fff") =>
  painted(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n), col);
export const box = (w: number, h: number, d: number, x: number, y: number, z: number, col = "#fff") =>
  painted(new THREE.BoxGeometry(w, h, d).translate(x, y, z), col);
export const rod = (a: [number, number, number], b: [number, number, number], r: number, col: string, n = 5) => {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const g = new THREE.CylinderGeometry(r, r, d.length(), n).translate(0, d.length() / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return painted(g.translate(...a), col);
};
export const ring = (r: number, t: number, col: string, n = 9) => painted(new THREE.TorusGeometry(r, t, 4, n).rotateX(Math.PI / 2), col);
