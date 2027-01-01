/**
 * Whether a view of a building from outside is clear: the eye out in the open, not in the rock, a terrace's wall,
 * a wall tower, another house or the trolley's way, not shut in by stone, and fewer than four of nine lines across the
 * picture meeting stone before what is looked at. The tests are lane rooms' (`rooms/view.ts`, the ones `clearAim` uses);
 * this only asks them of a view the page made itself. 0 is clear; the more, the worse.
 */
import * as THREE from "three";
import { insideHouse, insideTower, inTrolleyWay, inWall, lensBlocked, rocky, stillStone, type Aim } from "../rooms/view";
import type { Sight } from "../rooms/sight";
import { BUILDINGS } from "../register";

const PLACE_IDS = new Set(BUILDINGS.filter((b) => b.kind === "place").map((b) => b.id));
/** Which of the still stone is the building's own (as `rooms/view.ts` reckons it): the castle and its towers, a place. */
export const selfOf = (id: string) => (id === "castle" ? "castle*" : id.startsWith("castle-") ? id : id.endsWith("spire") ? "spires" : PLACE_IDS.has(id) ? `place:${id}` : "");
/** Shut in: every line out of the point (four ways round and up) meets stone within a few strides. */
const enclosed = (stone: Sight, p: THREE.Vector3, self: string) => {
  const ray = new THREE.Ray(p.clone());
  for (const d of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]]) {
    ray.direction.set(d[0], d[1], d[2]);
    if (!stone.hit(ray, 14, self)) return false;
  }
  return true;
};
/** How bad a view of a building from outside is: 0 clear, 10 and more with the eye shut in, else the lines blocked. */
export function badness(id: string, eye: readonly number[], to: readonly number[], aspect: number, fov = 40): number {
  const stone = stillStone();
  const e = new THREE.Vector3(eye[0], eye[1], eye[2]);
  const at = new THREE.Vector3(to[0], to[1], to[2]);
  const self = selfOf(id);
  let bad = 0;
  if (insideHouse(e, id) || inWall(e) || insideTower(e) || inTrolleyWay(e) || enclosed(stone, e, self)) bad += 10;
  const d = at.clone().sub(e);
  const far = d.length();
  if (far > 0.5 && rocky(new THREE.Ray(e.clone(), d.clone().normalize()), far)) bad += 5;
  const n = lensBlocked(stone, e, { at } as Aim, fov, aspect, self);
  if (n >= 4) bad += n;
  return bad;
}
