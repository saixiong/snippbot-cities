/**
 * The goods lift from Northbod up the cliff to Northhead. A cage and a water tank hang on the two ends of one rope over a
 * pulley at the top. A pipe from Northhead's hot water fills the tank while it is up; full, it outweighs the loaded cage,
 * goes down the cliff and pulls the cage up. At the bottom the tank is let out into the drain, and the cage, now the
 * heavier, goes down again with the empty boxes, braked at the pulley. So the cage, the tank and the pulley are one
 * number, the cage's height, and nothing else moves them.
 */
import * as THREE from "three";
import { clamp, mix, type P3 } from "./base";
import type { Kit, V3 } from "./kit";
import { BASE, edge, floorOf, radial, WALL } from "./land";
import { LIFT, outward } from "./plan";
import { BASALT, column, COPPER, IRON, LARCH, PATINA, shade } from "./rock";
import { barrel, crate, type Make } from "./works";

const T = LIFT.turn;
const FACE = outward(T);
/** Out from the cliff face: where the cage and, beside it along the cliff, the tank hang. The pulley's two rims are over them. */
const OUT = { cage: 1.55 };
const TANK_X = 1.56;
const R = TANK_X / 2;
const at = (out: number): [number, number] => radial(T, edge(LIFT.tier + 1, T) + out);
/** The cage's floor at the bottom and at the top, and where the pulley turns. */
export const BOTTOM = floorOf(LIFT.tier, ...at(OUT.cage));
export const TOP = BASE[LIFT.tier + 1];
const AXLE = TOP + 3.4;
const RISE = TOP - BOTTOM;
const WAIT = 18;
const GO = 22;
export const LIFT_ROUND = 2 * (WAIT + GO);
/** How high the cage's floor is at a moment, and how fast it goes. */
export const cageAt = (t: number): { y: number; v: number; full: number } => {
  const u = ((t % LIFT_ROUND) + LIFT_ROUND) % LIFT_ROUND;
  const ease = (f: number) => f * f * (3 - 2 * f);
  if (u < WAIT) return { y: BOTTOM, v: 0, full: clamp(u / (WAIT - 4)) };
  if (u < WAIT + GO) {
    const f = (u - WAIT) / GO;
    return { y: mix(BOTTOM, TOP, ease(f)), v: (6 * f * (1 - f) * RISE) / GO, full: 1 };
  }
  if (u < 2 * WAIT + GO) return { y: TOP, v: 0, full: 1 - clamp((u - WAIT - GO) / (WAIT - 4)) };
  const f = (u - 2 * WAIT - GO) / GO;
  return { y: mix(TOP, BOTTOM, ease(f)), v: (-6 * f * (1 - f) * RISE) / GO, full: 0 };
};
/** A point of the lift's own frame in the world, and the way its z looks. */
export const liftSpot = (x: number, y: number, z: number): { p: P3; face: number } => {
  const [x0, z0] = at(0);
  const [c, n] = [Math.cos(FACE), Math.sin(FACE)];
  return { p: [x0 + x * c + z * n, y, z0 - x * n + z * c], face: FACE };
};
/** In the lift's own frame: x along the cliff, z out from it, y up. */
const own = (x: number, y: number, z: number): V3 => [x, y, z];

/** What stands still: rails on brackets in the rock, the head frame, the pipe, the deck through the wall, the foot. */
export function liftFrame(k: Kit) {
  const [x0, z0] = at(0);
  k.at(x0, 0, z0, FACE, () => {
    // Rails each side of the cage and of the tank, from the foot to the pulley, held to the cliff every four units.
    for (const x of [-0.95, 0.95, TANK_X + 0.5]) {
      for (const e of [-0.12, 0.12]) k.beam("metal", own(x, BOTTOM - 0.4, OUT.cage + e), own(x, AXLE + 0.4, OUT.cage + e), 0.05, IRON, 4);
      for (let y = BOTTOM + 1.5; y < AXLE; y += 4) k.beam("metal", own(x, y, OUT.cage), own(x, y + 0.4, -0.5), 0.06, IRON, 4);
    }
    // The head frame: a beam on each side of the pulley along the cliff, each on two posts that stand at the wall's foot.
    for (const e of [-0.6, 0.6]) {
      k.beam("metal", own(-1.2, AXLE, OUT.cage + e), own(TANK_X + 0.75, AXLE, OUT.cage + e), 0.09, IRON, 5);
      k.box("metal", R, AXLE - 0.16, OUT.cage + e, 0.26, 0.32, 0.12, IRON);
    }
    for (const x of [-1.2, TANK_X + 0.75]) {
      k.beam("metal", own(x, TOP - 0.2, -0.7), own(x, AXLE, OUT.cage - 0.6), 0.11, IRON, 5);
      k.beam("metal", own(x, AXLE, OUT.cage - 0.6), own(x, AXLE, OUT.cage + 0.6), 0.08, IRON, 4);
    }
    // The pipe from the hot water of Northhead, along the deck and out over the tank, with a valve at its end.
    k.tube("gold", [own(0.85, TOP + 0.3, -WALL[LIFT.tier + 1] - 1), own(0.85, TOP + 0.3, 0.5), own(1.0, TOP + 2.1, 0.9), own(TANK_X, TOP + 2.1, OUT.cage - 0.2), own(TANK_X, TOP + 1.95, OUT.cage)], 0.08, COPPER, 6);
    k.lathe("gold", TANK_X, TOP + 1.7, OUT.cage, [[0.06, 0], [0.12, 0.12], [0.08, 0.26]], 6, PATINA);
    // The deck: from inside the wall out to the cage, a rail along both sides.
    const inner = -WALL[LIFT.tier + 1] - 0.3;
    k.box("stone", 0, TOP - 0.5, (inner + OUT.cage - 0.85) / 2, 2, 0.5, OUT.cage - 0.85 - inner, shade("#9aa2ae", 1));
    for (const s of [-1, 1]) {
      for (let z = inner + 0.2; z < OUT.cage - 0.8; z += 0.9) k.beam("metal", own(s * 0.95, TOP, z), own(s * 0.95, TOP + 0.9, z), 0.03, IRON, 4);
      k.beam("metal", own(s * 0.95, TOP + 0.9, inner + 0.2), own(s * 0.95, TOP + 0.9, OUT.cage - 0.85), 0.03, IRON, 4);
    }
    // The foot: a plinth of the columns the cage stands on, and a drain for the tank's water.
    column(k, 0, OUT.cage, BOTTOM - 1.2, BOTTOM - 0.05, 1.15, shade(BASALT[2], 1.1), { turn: 0 });
    k.box("stone", TANK_X, BOTTOM - 0.4, OUT.cage, 1.1, 0.4, 1.1, BASALT[1]);
    k.box("water", TANK_X, BOTTOM - 0.06, OUT.cage, 0.8, 0.04, 0.8, "#7fc8d0");
  });
}

export class Lift {
  group = new THREE.Group();
  private cage: THREE.Object3D;
  private tank: THREE.Object3D;
  private water: THREE.Object3D;
  private pulley: THREE.Object3D;
  private ropes: THREE.Object3D[];
  t = 0;
  constructor(make: Make) {
    const [x0, z0] = at(0);
    this.group.position.set(x0, 0, z0);
    this.group.rotation.y = FACE;
    this.cage = make((k) => {
      k.box("plain", 0, 0, 0, 1.7, 0.14, 1.5, LARCH);
      for (const x of [-0.8, 0.8]) for (const z of [-0.7, 0.7]) k.beam("metal", [x, 0, z], [x, 2.1, z], 0.04, IRON, 4);
      k.box("plain", 0, 2.1, 0, 1.75, 0.1, 1.55, shade(LARCH, 0.8));
      for (const z of [-0.7, 0.7]) k.beam("metal", [-0.8, 0.9, z], [0.8, 0.9, z], 0.03, IRON, 4);
      k.beam("metal", [0.8, 0.9, -0.7], [0.8, 0.9, 0.7], 0.03, IRON, 4);
      k.beam("metal", [0, 2.2, 0], [0, 2.5, 0], 0.05, IRON, 4);
      // What goes up: crates and a barrel for the castle's kitchens.
      for (let i = 0; i < 3; i++) crate(k, -0.45 + i * 0.45, 0.14, -0.3 + (i % 2) * 0.5, 0.42, i % 2 ? "#a07a50" : "#8a6a4a");
      barrel(k, 0.5, 0.14, 0.35, 0.2, 0.55);
    });
    this.tank = make((k) => {
      k.drum("gold", 0, 0, 0, 0.42, 1.3, 10, COPPER);
      k.hoop("metal", 0, 0.3, 0, 0.43, 0.04, IRON, false, 12);
      k.hoop("metal", 0, 1.0, 0, 0.43, 0.04, IRON, false, 12);
      k.beam("metal", [0, 1.3, 0], [0, 1.6, 0], 0.04, IRON, 4);
    });
    this.water = make((k) => k.drum("water", 0, 0, 0, 0.36, 1, 10, "#a8ece8"));
    this.pulley = make((k) => {
      k.hoop("gold", 0, 0, 0, R, 0.08, COPPER, true, 24);
      for (let i = 0; i < 6; i++) k.beam("gold", [0, 0, 0], [Math.sin(i * 1.047) * R, Math.cos(i * 1.047) * R, 0], 0.04, COPPER, 4);
      k.beam("metal", [0, 0, -0.62], [0, 0, 0.62], 0.05, IRON, 5);
    });
    // Its axle points out from the cliff; the rim over the cage is its left, the rim over the tank its right.
    const seat = new THREE.Group();
    seat.position.set(R, AXLE, OUT.cage);
    seat.add(this.pulley);
    this.ropes = [0, 1].map(() => make((k) => k.beam("plain", [0, 0, 0], [0, -1, 0], 0.025, "#d8c090", 4)));
    this.group.add(this.cage, this.tank, this.water, seat, ...this.ropes);
    this.move(0);
  }
  /** Where the cage's floor is in the world, for whoever stands in it. */
  where(): P3 {
    const p = new THREE.Vector3(0, this.cage.position.y, OUT.cage).applyMatrix4(this.group.matrixWorld);
    return [p.x, p.y, p.z];
  }
  move(dt: number) {
    this.t += dt;
    const { y, full } = cageAt(this.t);
    this.cage.position.set(0, y, OUT.cage);
    // The tank is as far under the pulley as the cage is over the foot: the rope has one length.
    const ty = BOTTOM + TOP - y;
    this.tank.position.set(TANK_X, ty, OUT.cage);
    this.water.position.set(TANK_X, ty + 0.1, OUT.cage);
    this.water.scale.y = Math.max(0.02, full * 1.05);
    this.water.visible = full > 0.02;
    // Rope from the rim over the cage down to the cage's hook, and from the rim over the tank down to the tank.
    this.ropes[0].position.set(0, AXLE, OUT.cage);
    this.ropes[0].scale.y = AXLE - (y + 2.5);
    this.ropes[1].position.set(TANK_X, AXLE, OUT.cage);
    this.ropes[1].scale.y = AXLE - (ty + 1.6);
    // The rope runs off the left rim (-R) down to the cage: as the cage rises that rim goes up, which is a turn the
    // other way round from +z, and the right rim, with the tank, goes down.
    this.pulley.rotation.z = -(y - BOTTOM) / R;
  }
}
