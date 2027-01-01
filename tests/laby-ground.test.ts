import * as THREE from "three";
import { afterEach, describe, expect, test } from "vitest";
import { Undergrowth } from "../src/laby/green/undergrowth";
import { buildGround, forgetGround, groundOf, groundUnder, type Drawn } from "../src/laby/life/ground";
import { Lamps } from "../src/laby/mesh";
import { WAYS } from "../src/laby/net";
import { World } from "../src/laby/world";

const T = { timeout: 120000 };
afterEach(forgetGround);

/** A level square of two triangles, `half` to each side of the point. */
const slab = (x: number, y: number, z: number, half = 1.5) => {
  const g = new THREE.BufferGeometry();
  const p = [x - half, y, z - half, x - half, y, z + half, x + half, y, z + half, x + half, y, z - half];
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(p), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return new THREE.Mesh(g);
};
const road = WAYS.find((w) => w.hours === "always" && w.pts.length > 4)!;
const [x, y, z] = road.pts[2];

/** The world's own step that puts grown regions among its fine parts, for every region of the city at once. */
const undergrown = () => {
  const world = { fine: new THREE.Group(), lamps: new Lamps(), fineSkin: { mat: new THREE.MeshBasicMaterial(), dark: new THREE.MeshBasicMaterial() }, green: null };
  const grew = (World.prototype as unknown as { grew: (this: typeof world, ...a: unknown[]) => void }).grew;
  const was = Undergrowth.SOON;
  Undergrowth.SOON = Infinity;
  try {
    new Undergrowth().step([0, 0, 0], (f, tufts) => grew.call(world, f, tufts), Infinity);
  } finally {
    Undergrowth.SOON = was;
  }
  return world.fine.children as THREE.Mesh[];
};

describe("the ground is the same whatever has grown before it is asked", () => {
  test("the undergrowth of the whole city is no ground, and is more than the old limit of 1023 pieces had room for", T, () => {
    const green = undergrown();
    expect(green.length).toBeGreaterThan(1023 - 549);
    expect(groundOf([slab(x, y, z), ...green])).toHaveLength(1);
    // a planted fault: undergrowth without its mark would count
    green[0].userData.undergrowth = undefined;
    expect(groundOf([slab(x, y, z), ...green])).toHaveLength(2);
  });
  test("a ground of more than a thousand pieces is measured like any other", () => {
    const many: Drawn[] = Array.from({ length: 1500 }, () => slab(x, y - 40, z));
    many.push(slab(x, y + 0.25, z));
    buildGround(groundOf(many));
    expect(groundUnder(x, z, y)).toBeCloseTo(y + 0.25, 3);
    expect(groundUnder(x, z, y - 40)).toBeCloseTo(y - 40, 3);
  });
  test("a mesh that shows its far form is measured by its near one", () => {
    const m = slab(x, y + 5, z);
    m.userData.near = slab(x, y + 0.25, z).geometry;
    buildGround(groundOf([m]));
    expect(groundUnder(x, z, y)).toBeCloseTo(y + 0.25, 3);
  });
});
