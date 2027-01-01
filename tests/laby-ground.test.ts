import * as THREE from "three";
import { afterEach, describe, expect, test } from "vitest";
import { Undergrowth } from "../src/laby/green/undergrowth";
import { Life } from "../src/laby/life";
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

/** The page's own step: Life measures the ground of this world. What it makes before that is left out, and it is stopped after it. */
const measured = (solid: THREE.Mesh[], fine: THREE.Mesh[], market: THREE.Mesh[] = []) => {
  forgetGround();
  const none = { *steps() {}, *make() {} };
  const enough = new Error("measured");
  const life = {
    beasts: none,
    machines: none,
    small: none,
    *growMarket() {},
    marketMeshes: market,
    ground: { samples: 0 },
    /** the first thing asked for after the ground */
    get eyeAt(): never {
      throw enough;
    },
  };
  const make = (Life.prototype as unknown as { make: (this: typeof life, w: unknown) => Generator<void> }).make;
  const steps = make.call(life, { solid, fine: { children: fine }, lamps: new Lamps() });
  expect(() => {
    while (!steps.next().done);
  }).toThrow(enough);
  return life.ground.samples;
};

describe("the ground is the same whatever has grown before it is asked", () => {
  const green = undergrown();
  const [solid, fine, market] = [[slab(x, y - 20, z)], [slab(x, y, z)], [slab(x, y + 20, z)]];
  test("the page measures solid pieces, fine parts and the market, and none of the undergrowth of the whole city", T, () => {
    // alone it is more than the 1023 pieces at which the ground once gave up
    expect(green.length).toBeGreaterThan(1023);
    const bare = measured(solid, fine, market);
    const at = () => [y - 20, y, y + 20].map((h) => groundUnder(x, z, h));
    const was = at();
    was.forEach((h, i) => expect(h).toBeCloseTo(y - 20 + 20 * i, 3));
    expect(measured(solid, [...fine, ...green], market)).toBe(bare);
    expect(at()).toEqual(was);
  });
  test("fails when the undergrowth comes without its mark", T, () => {
    const bare = measured(solid, fine);
    for (const m of green) m.userData.undergrowth = false;
    try {
      expect(measured(solid, [...fine, ...green])).toBeGreaterThan(bare + 1000);
    } finally {
      for (const m of green) m.userData.undergrowth = true;
    }
  });
});

describe("the ground has no limit of pieces or triangles", () => {
  test("more than a thousand pieces are measured like any other", () => {
    const many: Drawn[] = Array.from({ length: 1500 }, () => slab(x, y - 40, z));
    many.push(slab(x, y + 0.25, z));
    buildGround(groundOf(many));
    expect(groundUnder(x, z, y)).toBeCloseTo(y + 0.25, 3);
    expect(groundUnder(x, z, y - 40)).toBeCloseTo(y - 40, 3);
  });
  test("so is a piece of more than two million triangles, to its last one", T, () => {
    // all but the last two are of no width
    const big = slab(x, y + 0.25, z);
    const idx = new Uint32Array(3 * ((1 << 21) + 2));
    idx.set([0, 1, 2, 0, 2, 3], idx.length - 6);
    big.geometry.setIndex(new THREE.BufferAttribute(idx, 1));
    expect(buildGround(groundOf([big])).triangles).toBeGreaterThan(0);
    expect(groundUnder(x - 0.5, z + 0.5, y)).toBeCloseTo(y + 0.25, 3);
    expect(groundUnder(x + 0.5, z - 0.5, y)).toBeCloseTo(y + 0.25, 3);
  });
});

test("a mesh that shows its far form is measured by its near one", () => {
  const m = slab(x, y + 5, z);
  m.userData.near = slab(x, y + 0.25, z).geometry;
  buildGround(groundOf([m]));
  expect(groundUnder(x, z, y)).toBeCloseTo(y + 0.25, 3);
});
