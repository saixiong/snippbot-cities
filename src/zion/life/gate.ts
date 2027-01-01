/**
 * The door of the Skull's stairwell (errands.ts `stairwell`): a small stone house on the highest crown of the spire the
 * city's walks reach, its door towards the bridge, with a lamp and the Skull's sign. Inside, the stairwell climbs in the
 * rock to the hatch in the arena floor. Drawn where the errands say (`MADE.doors`, kept in the bake).
 */
import * as THREE from "three";
import { MADE } from "./errands";
import { ball, box, one, rod } from "./shapes";

export function stairDoor(plain: THREE.Material, glow: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  g.name = "skull stairwell door";
  for (const d of MADE.doors) one_(g, d, plain, glow);
  return g;
}
function one_(g: THREE.Group, d: [number, number, number, number], plain: THREE.Material, glow: THREE.Material) {
  const [x, y, z, face] = d;
  // In the house's own frame: +z out of the door (towards whoever comes), the threshold at the origin.
  const walls = one(
    box(2.6, 2.4, 1.8, 0, 1.2, -0.95, "#a8644a"),
    box(2.9, 0.22, 2.1, 0, 2.5, -0.95, "#5b3b22"),
    box(0.95, 1.7, 0.06, 0, 0.85, 0.0, "#120a07"),
    rod([-0.58, 0, 0.04], [-0.58, 1.9, 0.04], 0.07, "#7a5232"),
    rod([0.58, 0, 0.04], [0.58, 1.9, 0.04], 0.07, "#7a5232"),
    box(1.4, 0.16, 0.14, 0, 1.94, 0.04, "#7a5232"),
    // the Skull's sign over the door: a pale skull-round on a board
    box(0.7, 0.42, 0.05, 0, 2.2, 0.06, "#3a2a1e"),
    ball(0, 2.22, 0.1, 0.13, 0.11, 0.05, 6, "#efe3c8"),
    rod([0.85, 0, 0.3], [0.85, 1.6, 0.3], 0.04, "#3a3430"),
  );
  const m = new THREE.Mesh(walls, plain);
  const lamp = new THREE.Mesh(ball(0.85, 1.72, 0.3, 0.14, 0.17, 0.14, 6, "#ffb258"), glow);
  for (const o of [m, lamp]) {
    o.position.set(x, y, z);
    o.rotation.y = face;
    g.add(o);
  }
}
