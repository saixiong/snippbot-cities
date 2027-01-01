/**
 * the material of an open building's crowd and the depth material of its shadows are given back
 * to the card when the crowd is made anew (other people at another hour) and when the building closes. A dispose
 * listener on each.
 */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { rooms } from "../src/hold/rooms";
import { makeWorld } from "./hold-rooms-world";

const world = makeWorld();
const r = rooms(world);
r.instant = true;
let time = 0;
const frames = (n: number, hour: number) => {
  for (let i = 0; i < n; i++) r.move((time += 1 / 30), hour, 1 / 30);
};
/** The crowds in the scene now (an open building's people are one BatchedMesh each). */
const crowds = () => world.scene.children.filter((o): o is THREE.BatchedMesh => (o as THREE.BatchedMesh).isBatchedMesh);
const watch = (m: THREE.Material) => {
  const seen = { gone: false };
  m.addEventListener("dispose", () => (seen.gone = true));
  return seen;
};

describe("an open building gives its materials back", () => {
  it("the crowd's material when the crowd is made anew, and the crowd's and the shadows' when it closes", () => {
    r.show("market", 0);
    frames(30, 10);
    const first = crowds();
    expect(first.length).toBe(1);
    const old = watch(first[0].material as THREE.Material);
    const depth = new Set<THREE.Material>();
    r.group.traverse((o) => {
      const d = (o as THREE.Mesh).customDepthMaterial;
      if (d) depth.add(d);
    });
    expect(depth.size).toBeGreaterThan(0);
    const shadows = [...depth].map(watch);
    // Another hour, other people: a new crowd.
    frames(30, 22);
    const second = crowds();
    expect(second.length).toBe(1);
    expect(second[0]).not.toBe(first[0]);
    expect(old.gone).toBe(true);
    const now = watch(second[0].material as THREE.Material);
    r.exterior();
    frames(40, 22);
    expect(crowds().length).toBe(0);
    expect(now.gone).toBe(true);
    expect(shadows.every((s) => s.gone)).toBe(true);
  }, 300_000);
});
