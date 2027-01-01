/** Lane rooms' checks: a stand-in for the World with the city's meshes as it draws them, and no picture. */
import * as THREE from "three";
import { castle, keeps, spires } from "../src/hold/castle";
import { Kit, type Stuff } from "../src/hold/kit";
import { liftFrame } from "../src/hold/lift";
import { mines } from "../src/hold/mines";
import { GATES, TOWERS } from "../src/hold/plan";
import { places } from "../src/hold/places";
import type { Drawn } from "../src/hold/register";
import { crystals, gate, lamps, pines, ramps, roads, tower, walls } from "../src/hold/rock";
import { slabs, springs } from "../src/hold/springs";
import { weather, type Stuffs } from "../src/hold/stuff";
import { city } from "../src/hold/town";
import { track } from "../src/hold/trolley";
import type { World } from "../src/hold/world";

/** The city's meshes as the World draws them (world.ts), with plain materials. */
export const indoorsForChecks = new Proxy({}, { get: () => new THREE.MeshBasicMaterial() }) as Stuffs;
export const makeWorld = () => {
  const k = new Kit();
  walls(k);
  crystals(k);
  ramps(k);
  roads(k);
  lamps(k);
  pines(k);
  mines(k);
  liftFrame(k);
  for (const t of TOWERS) tower(k, t);
  for (const g of GATES) gate(k, g);
  city(k);
  castle(k);
  keeps(k);
  spires(k);
  springs(k);
  slabs(k);
  track(k);
  places(k);
  const big = k.meshes(indoorsForChecks);
  const drawn: Drawn = { pieces: k.pieces, doors: k.doors, geo: new Map(big.children.map((m) => [m.userData.stuff as Stuff, (m as THREE.Mesh).geometry])) };
  const w = weather();
  const world = { drawn, weather: w, stuffs: indoorsForChecks, scene: new THREE.Scene(), machines: new Map(), trolley: { group: new THREE.Group() }, lift: { group: new THREE.Group() } } as unknown as World;
  return world;
};
