/** The map of the outdoors, worked out on the drawn city, for `sky-life-ways.mjs` and its test. */
import * as THREE from "three";
import { castle, houses, nobles, rock, streets, wall } from "../src/sky/city";
import { Kit } from "../src/sky/kit";
import type { Stuffs } from "../src/sky/stuff";
import { track } from "../src/sky/train";
import { around, wonders } from "../src/sky/wonders";
import { BODY_WIDE, LOAD_WIDE, Ways } from "../src/sky/folk/errands";
import { bake, drawnSum } from "../src/sky/folk/errands-baked";
import { Air } from "../src/sky/folk/flight";

const mats = new Proxy({} as Stuffs, { get: () => new THREE.MeshBasicMaterial() });
/** The city's triangles, as mount.ts hands them to the crowd. */
export function soups(): Float32Array[] {
  const k = new Kit();
  for (const draw of [rock, houses, wall, nobles, castle, streets, track]) draw(k);
  wonders(k, mats);
  around(k, mats);
  return [...k.parts.values()].map((p) => Float32Array.from(p.pos));
}
/** The bytes of the whole map of a drawing. */
export function make(all = soups()): { sum: number; bytes: Uint8Array } {
  const ways = new Ways(all);
  ways.work();
  const air = Air.whole(ways.taken);
  const sum = drawnSum(all);
  const nets = [ways.nets.get(BODY_WIDE)!, ways.nets.get(LOAD_WIDE)!, ...air.nets];
  const { floor, bits, stand } = ways.taken;
  return { sum, bytes: bake(sum, { bits, stand, floor, room: ways.room, street: ways.street, air: air.room, nets }) };
}
