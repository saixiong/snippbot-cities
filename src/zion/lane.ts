/**
 * How the other lanes draw into the city (the city's design, "What the lanes read"). Each lane gives one
 * function `(l: Lane) => Drawn`: `rooms` from `./rooms/index.ts`, `life` from `./life/index.ts`. `world.ts` calls every
 * function in LANES once, after the rock, the bones, the cloth, the ropes, the bridges and the eggline are made, adds
 * `group` to the scene, calls `tick` every frame and `hour` when the hour is set. The lead adds a lane's function to
 * LANES when it merges the lane; until then a lane tests itself on its own page in dev/.
 */
import type * as THREE from "three";
import type { Shine } from "./cloth";
import type { HomeSpec } from "./homes";
import { life } from "./life/index";
import { rooms } from "./rooms/index";
import { tentTowns } from "./tents-draw";
import { below } from "./below";

export interface Lane {
  small: boolean;
  /** the shared uniforms (time, night, sun, tide, fog) */
  s: Record<string, { value: unknown }>;
  /** the materials the city is drawn with */
  stuff: { rock: THREE.Material; bone: THREE.Material; plain: THREE.Material; glow: THREE.Material; egg: THREE.Material };
  homes: readonly HomeSpec[];
  /** push a light here to have it shine on rock and cloth at night (read once, after all lanes are made) */
  lamps: Shine[];
}
export interface Drawn {
  group: THREE.Object3D;
  /**
   * every frame: seconds since the start, the hour of the day (0 to 24), where the eye is (null: no near detail) and
   * which way it looks (a unit vector; null when the page didn't say)
   */
  tick?(t: number, hour: number, eye: THREE.Vector3 | null, look?: THREE.Vector3 | null): void;
  /** when the hour is set */
  hour?(h: number): void;
  /** rooms: open a home where it stands, one level or all, or close it (null) */
  open?(id: string | null, level?: number | "all"): void;
  /** milliseconds it took to make, by part */
  took?: Record<string, number>;
}
// Merged 27 Dec: rooms (lane/zionnel-rooms 7fc3c7940) and life (lane/zionnel-life 589011e8e).
// rules (stage 3): the tent towns on the skins (tents-draw.ts).
// the lead's own: section 12's evidence, scaffolds, The One That Fell, the Candling yolk (below.ts)
export const LANES: ((l: Lane) => Drawn)[] = [(l) => rooms(l), (l) => life(l), (l) => tentTowns(l), (l) => below(l)];
