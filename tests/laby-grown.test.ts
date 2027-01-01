/**
 * Labyrinth: the city grown in parts (grown.ts; trees and roads in workers on the page, the homes there meanwhile, every
 * part's fine parts after the first picture) is the city grown in one thread: every mesh's arrays and indices in scene
 * order, the lamps and the counts. Shown to fail with two parts swapped.
 */
import { createHash } from "node:crypto";
import * as THREE from "three";
import { describe, expect, test } from "vitest";
import { type FineData, growPart, type Grown, PARTS } from "../src/laby/grown";
import { World } from "../src/laby/world";

const T = { timeout: 600_000 };
const digest = (w: World) => {
  const h = createHash("sha256");
  const bytes = (a: ArrayBufferView) => h.update(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
  w.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    for (const [k, a] of Object.entries(m.geometry.attributes)) h.update(k), bytes((a as THREE.BufferAttribute).array as ArrayBufferView);
    if (m.geometry.index) bytes(m.geometry.index.array as ArrayBufferView);
    for (const k of ["far", "dim", "farther"]) {
      const x = m.userData[k] as THREE.BufferGeometry | undefined;
      if (x?.index) bytes(x.index.array as ArrayBufferView);
    }
  });
  h.update(JSON.stringify(w.lamps.all));
  return `${w.stats.triangles}/${w.stats.fine}/${w.stats.tufts}/${w.lamps.all.length}/${h.digest("hex").slice(0, 16)}`;
};
/** as the page grows it: parts with their fine parts kept, taken after the first picture */
const inParts = async (order: (parts: Grown[]) => Grown[] = (p) => p) => {
  const rests: ((ms?: number) => FineData | null)[] = [];
  // the first two as a worker sends them (copied, tufts packed), the others as grown on the page itself
  const parts = PARTS.map((p, i) => growPart(p, { later: true, here: i >= 2, rest: (f) => rests.push(f) }));
  const w = new World({ grown: order(parts), lanesLater: true, fineLater: async () => rests.map((f) => f()!) });
  await w.bringLanes();
  return digest(w);
};

describe("the city grown in parts", () => {
  test("is the city grown in one thread, to the byte; two parts swapped is not", T, async () => {
    const one = digest(new World());
    expect(await inParts()).toBe(one);
    const swapped = await inParts((p) => [{ ...p[1], part: p[0].part }, { ...p[0], part: p[1].part }, ...p.slice(2)]);
    expect(swapped).not.toBe(one);
  });
});
