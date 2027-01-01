/**
 * What the slow parts of the plan worked out, baked to a file (`baked.json`, written by dev/zion-bake.ts), so that
 * building the city takes seconds instead of a minute (the lead's step 4; ropes.ts took 41 s on 27 Dec). A part is used
 * from the file only while the file was made from the same rocks (`key`); otherwise it is worked out afresh.
 * tests/zion-bake.test.ts works everything out afresh and fails when the file says otherwise. Set
 * `globalThis.ZION_NO_BAKE = true` before the first import to ignore the file (the bake script and that test do).
 */
// Read as text and parsed (28 Dec: imported as modules the 9.5 MB of these files took 4.8 s to load; JSON.parse is far
// quicker than a script of the same object)
import baked from "./baked.json?raw";
import type { Bridge, Rope, Run } from "./ropes";

export interface Baked {
  /** made from these rocks: see `rocksKey` */
  key: string;
  ropes: Rope[];
  runs: Run[];
  fallbacks: string[];
  bridges: Bridge[];
  /** the loose bones stuck in rock (strewn.ts STUCK; 2 s at import worked out) */
  stuck?: import("./strewn").Stuck[];
  /** the towers' stairs and the gangways onto the skins (ways.ts) */
  ways?: { stairs: (import("./ways").Walk & { body: number })[]; gangways: import("./ways").Walk[] };
  /** the register of homes and places (homes.ts HOMES) */
  homes?: import("./homes").HomeSpec[];
}
const off = (globalThis as { ZION_NO_BAKE?: boolean }).ZION_NO_BAKE === true;
const raw: unknown = JSON.parse(baked);
export const BAKED: Baked | null = off || !(raw as Partial<Baked>).key ? null : (raw as Baked);
/** A short key of the rocks a bake was made from: every mass's place and size, rounded. */
export const rocksKey = (rocks: readonly { id: string; bodies: readonly { x: number; z: number; r: number; lo: number; top: number }[] }[]) => {
  let h = 2166136261;
  const mix = (s: string) => {
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  };
  for (const k of rocks) {
    mix(k.id);
    for (const b of k.bodies) mix(`${b.x.toFixed(2)},${b.z.toFixed(2)},${b.r.toFixed(2)},${b.lo.toFixed(2)},${b.top.toFixed(2)}`);
  }
  return `${rocks.length}:${h.toString(16)}`;
};

import bakedPlan from "./baked-plan.json?raw";
/** The rocks as plan.ts worked them out (baked-plan.json), or null to work them out afresh. */
const rawPlan: unknown = JSON.parse(bakedPlan);
export const BAKED_ROCKS: unknown[] | null = off || !Array.isArray(rawPlan) || rawPlan.length === 0 ? null : (rawPlan as unknown[]);

import bakedSolids from "./baked-solids.json?raw";
/** Surfaces worked out from distance functions (the skull, the vertebrae), baked as base64 positions and indices. */
// parsed when first asked for (the workers that draw bridges and fronts never do)
let rawSolids: Record<string, { pos: string; idx: string }> | null = null;
const solids = () => (rawSolids ??= JSON.parse(bakedSolids) as Record<string, { pos: string; idx: string }>);
const fromB64 = (s: string) => {
  const b = atob(s);
  const u = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  return u.buffer;
};
/** A surface by its name from the bake (positions and indices), or null to work it out. */
export const bakedSolid = (name: string): { pos: Float32Array; idx: Uint32Array } | null => {
  const s = off ? undefined : solids()[name];
  return s ? { pos: new Float32Array(fromB64(s.pos)), idx: new Uint32Array(fromB64(s.idx)) } : null;
};
/** For the bake script: an array as base64. */
export const toB64 = (a: Float32Array | Uint32Array | Uint8Array) => {
  const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};

// The noise picture all the shaders read (look.ts), 256 by 256 by 4 bytes, base64.
import bakedNoiseText from "./baked-noise.json?raw";
/** The noise picture's bytes from the bake, or null to work them out. */
export const bakedNoise = (): Uint8Array | null => {
  if (off) return null;
  const s = (JSON.parse(bakedNoiseText) as { bytes?: string }).bytes;
  return s ? new Uint8Array(fromB64(s)) : null;
};
