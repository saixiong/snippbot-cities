/** Every place that has a name: drawn where it stands, with what moves in it. */
import * as THREE from "three";
import { SPOTS } from "./land";
import type { Kit } from "./kit";
import { LOWER } from "./lower";
import { joined, Train } from "./train";
import { UPPER } from "./upper";
import type { Make, Moves, Place } from "./works";

/** Every place, its wheels joined on their shafts (`joined`). */
export const PLACES: Readonly<Record<string, Place>> = Object.fromEntries(
  Object.entries({ ...LOWER, ...UPPER }).map(([id, p]) => [id, p.wheels ? { ...p, wheels: joined(p.wheels) } : p]),
);
export const places = (k: Kit) => {
  for (const s of SPOTS) {
    const p = PLACES[s.id];
    if (p) k.own(s.id, [s.x, s.y + s.tall / 2, s.z], () => k.at(s.x, s.y, s.z, s.face, () => p.draw(k)));
  }
};
/** One machine at work. */
export interface Machine {
  id: string;
  group: THREE.Group;
  train: Train;
  moves?: Moves;
  /** how well it runs, 0 to 1, and how well it should */
  on: number;
  want: number;
}
export const machines = (make: Make): Map<string, Machine> => {
  const all = new Map<string, Machine>();
  for (const s of SPOTS) {
    const p = PLACES[s.id];
    if (!p?.wheels && !p?.moves) continue;
    const group = new THREE.Group();
    group.position.set(s.x, s.y, s.z);
    group.rotation.y = s.face;
    const train = new Train(p.wheels ?? [], make);
    const moves = p.moves?.(make, train);
    group.add(train.group);
    if (moves) group.add(moves.group);
    all.set(s.id, { id: s.id, group, train, moves, on: 1, want: 1 });
  }
  return all;
};
export const run = (m: Machine, t: number, dt: number) => {
  // A big wheel takes its time to stop.
  m.on += Math.max(-dt * 0.25, Math.min(dt * 0.25, m.want - m.on));
  m.train.pace = m.on;
  m.train.turn(dt);
  m.moves?.move(m.train, t, m.on, dt);
};
