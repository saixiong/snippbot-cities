/**
 * On the page the lamps' light on the city's points is worked out after the first picture (world.ts dark0, mesh.ts
 * geometryOf's `later`): once the page has asked for the lanes, every solid mesh's light must be what a city built at
 * once has. Planted fault: the light never worked out (the page drawn before bringLanes) is told apart.
 */
import { describe, expect, it } from "vitest";
import type * as THREE from "three";
import { U } from "../src/laby/skin";
import { World } from "../src/laby/world";

const lightOf = (w: World) =>
  ((w as unknown as { solid: THREE.Mesh[] }).solid).map((m) => (m.geometry.getAttribute("glow") as THREE.BufferAttribute).array as Uint8Array);
const differ = (a: Uint8Array[], b: Uint8Array[]) => {
  if (a.length !== b.length) return -1;
  let n = 0;
  a.forEach((x, i) => {
    if (x.length !== b[i].length || x.some((v, k) => v !== b[i][k])) n++;
  });
  return n;
};

describe("the lamps' light worked out after the first picture", () => {
  const now = lightOf(new World({ tiny: true }));
  it("is the same as when worked out at once, after the page asks for the lanes", { timeout: 600_000 }, async () => {
    const later = new World({ tiny: true, lanesLater: true });
    // the lamps' light comes up softly only once it is worked out: dark before, risen after a moment
    expect(U.lampsIn.value).toBe(0);
    later.move(2);
    expect(U.lampsIn.value).toBe(0);
    await later.bringLanes();
    later.move(0.5);
    expect(U.lampsIn.value).toBeGreaterThan(0.2);
    expect(U.lampsIn.value).toBeLessThan(1);
    later.move(2);
    expect(U.lampsIn.value).toBe(1);
    expect(now.some((x) => x.some((v) => v > 0))).toBe(true);
    expect(differ(now, lightOf(later))).toBe(0);
  });
  it("a page that knows its first hour is dark has the light before its first picture (litFirst)", { timeout: 600_000 }, () => {
    const lit = new World({ tiny: true, lanesLater: true, litFirst: true });
    expect(U.lampsIn.value).toBe(1);
    expect(differ(now, lightOf(lit))).toBe(0);
  });
  it("planted fault: a page drawn before the light is worked out is told apart", { timeout: 600_000 }, () => {
    const early = new World({ tiny: true, lanesLater: true });
    expect(differ(now, lightOf(early))).toBeGreaterThan(0);
  });
});
