/**
 * A worker that draws the bridges, stairs, gangways, the street under the Ribs, the eggline's rails and every home's
 * front (world.ts), so that the page makes the cloth, the bones and the lanes meanwhile. It sends back each kit's arrays,
 * their buffers handed over, and the lamps those drew.
 */
import { fronts } from "./fronts";
import { HOMES } from "./homes";
import * as THREE from "three";
import { guest } from "./bones";
import { BRIDGE_PARTS, groupArrays, Kit, type KitArrays, type KitPart, type MeshArrays } from "./kit";
import { bridges, eggline, gangways, ribStreet, stairs } from "./spans";
import type { Shine } from "./cloth";

export interface KitDone {
  kits: KitArrays[];
  lamps: { x: number; y: number; z: number; r: number; c: [number, number, number]; power: number }[];
  ms: number;
  /** when the job came, in the worker's own clock (from its start): how long it spent loading before */
  came: number;
  /** when the worker had loaded its modules, in its own clock */
  loaded: number;
  /** whole meshes (the skeleton), with the material each wears */
  meshes: MeshArrays[];
}
const LOADED = performance.now();
const me = self as unknown as { onmessage: ((e: MessageEvent<unknown>) => void) | null; postMessage: (m: KitDone, t: Transferable[]) => void };
me.onmessage = (e) => {
  const came = performance.now();
  const { part, small } = e.data as { part: KitPart; small: boolean };
  const meshes: MeshArrays[] = [];
  const t0 = performance.now();
  const lamps: Shine[] = [];
  const kits: Kit[] = [];
  const [what, half] = part.split(" ") as [string, string | undefined];
  if (what === "bridges") {
    const b = new Kit();
    bridges(b, lamps, Number(half), BRIDGE_PARTS);
    kits.push(b);
  } else if (what === "ways") {
    const b = new Kit();
    if (half === "0") {
      stairs(b);
      gangways(b);
    } else {
      ribStreet(b, lamps);
      eggline(b, lamps);
    }
    kits.push(b);
  } else if (what === "guest") {
    // the skeleton: built with stand-in materials, sent as arrays by the material each mesh wears
    const mats = { bone: new THREE.MeshBasicMaterial(), plain: new THREE.MeshBasicMaterial(), glow: new THREE.MeshBasicMaterial() };
    meshes.push(...groupArrays(guest(mats.bone, mats.plain, mats.glow, small, lamps), mats));
  } else {
    const [fr, frGlow] = [new Kit(), new Kit()];
    fronts(fr, frGlow, lamps, HOMES.filter((_, i) => i % 2 === Number(half)));
    kits.push(fr, frGlow);
  }
  const arrays = kits.map((k) => k.arrays());
  const out: KitDone = {
    kits: arrays,
    lamps: lamps.map((l) => ({ x: l.x, y: l.y, z: l.z, r: l.r, c: [l.colour.r, l.colour.g, l.colour.b], power: l.power })),
    ms: Math.round(performance.now() - t0),
    came: Math.round(came),
    loaded: Math.round(LOADED),
    meshes,
  };
  me.postMessage(out, [...arrays.flatMap((k) => k.flatMap((p) => [p.pos.buffer, p.nor.buffer, p.col.buffer, ...(p.win ? [p.win.buffer] : [])])), ...meshes.flatMap((m) => [...m.attrs.map((a) => a.array.buffer), ...(m.index ? [m.index.buffer] : [])])]);
};
