/** What Northhold's drawing works out for the one interface of all cities, without a canvas: how far off a point is, a view
 * that holds the whole city in any picture, and whose wall a line of sight meets. */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { fitted, hasRooms, MINES } from "../src/hold/page/desk";
import { Hits } from "../src/hold/page/hits";
import { bytesOf, depthOf } from "../src/hold/page/probe";
import { groundAlong, MIDDLE, OVERVIEW } from "../src/hold/page/world";
import type { Drawn } from "../src/hold/register";
import { kindOf, whoSays } from "../src/hold/words";

describe("a depth in four bytes", () => {
  it("comes back as it was, near and far", () => {
    for (const d of [0, 0.1, 0.5, 0.9, 0.99, 0.999, 0.9999, 0.99999]) expect(depthOf(...bytesOf(d))).toBeCloseTo(d, 7);
    for (let i = 0; i < 500; i++) {
      const d = 1 - Math.exp(-i / 40);
      expect(Math.abs(depthOf(...bytesOf(d)) - d)).toBeLessThan(1e-7);
    }
  });
});

describe("a view that holds all of it", () => {
  const box = [-150, 150].flatMap((x) => [0, 170].flatMap((y) => [-90, 90].map((z) => new THREE.Vector3(x, y, z))));
  const seen = (aspect: number, axis?: readonly number[]) => {
    const { eye, to } = fitted(box, { eye: OVERVIEW, to: MIDDLE }, aspect, axis);
    const cam = new THREE.PerspectiveCamera(40, aspect, 0.5, 5000);
    cam.position.set(...eye);
    cam.lookAt(...to);
    cam.updateMatrixWorld(true);
    const at = box.map((p) => p.clone().project(cam));
    const [xs, ys] = [at.map((p) => p.x), at.map((p) => p.y)];
    return { eye, to, x: [Math.min(...xs), Math.max(...xs)], y: [Math.min(...ys), Math.max(...ys)] };
  };
  it.each([0.45, 0.8, 1, 1.5, 2.4])("in a picture %s times as wide as high: in the middle, and as big as it can be", (aspect) => {
    const { x, y } = seen(aspect);
    expect(Math.abs(x[0] + x[1])).toBeLessThan(0.02);
    expect(Math.abs(y[0] + y[1])).toBeLessThan(0.02);
    expect(Math.max(x[1] - x[0], y[1] - y[0]) / 2).toBeCloseTo(0.93, 2);
  });
  it("looks at the city's axis when it is told where that is, so that a turn goes round it: the same picture", () => {
    const [a, b] = [seen(1.5), seen(1.5, MIDDLE)];
    b.x.forEach((v, i) => expect(v).toBeCloseTo(a.x[i], 3));
    // as near to the axis as the line of sight comes
    const way = new THREE.Vector2(b.eye[0] - b.to[0], b.eye[2] - b.to[2]).normalize();
    expect(way.dot(new THREE.Vector2(b.to[0] - MIDDLE[0], b.to[2] - MIDDLE[2]))).toBeCloseTo(0, 6);
  });
});

describe("the ground before a house", () => {
  const along = (o: number[], d: number[], end = 900, ground = (_x: number, z: number) => (Math.abs(z) < 2 ? 12 : 0)) =>
    groundAlong(ground, new THREE.Vector3(...o), new THREE.Vector3(...d).normalize(), end);
  it("begins where a slope or a street stands in the line of sight", () => {
    expect(along([0, 10, 40], [0, 0, -1])).toBeCloseTo(38, 0); // a ridge four wide, forty off
    expect(along([0, 30, 30], [0, -1, 0])).toBeCloseTo(30, 0);
    expect(along([0, 10, 700], [0, 0, -1])).toBeCloseTo(698, 0);
    // also a bank no thicker than one step, however far off
    for (let z = 600; z < 603; z += 0.5) expect(along([0, 10, z], [0, 0, -1], 900, (_x, z) => (Math.abs(z) < 0.3 ? 12 : 0))).toBeCloseTo(z, -0.5);
  });
  it("isn't there over it, short of it, nor in the sky", () => {
    expect(along([0, 13, 40], [0, 0, -1])).toBeNull();
    expect(along([0, 10, 40], [0, 0, -1], 30)).toBeNull();
    expect(along([0, 10, 40], [0, 1, 1])).toBeNull();
  });
});

describe("what has an inside", () => {
  it("isn't a mine, nor what the city doesn't know", () => {
    expect(hasRooms(MINES[0])).toBe(false);
    expect(hasRooms(undefined)).toBe(false);
    expect(hasRooms({ ...MINES[0], id: "a house" })).toBe(true);
  });
});

describe("whose wall it is", () => {
  /** two walls, one behind the other, each seen from the side that looks at +z */
  const wall = (z: number) => [-5, 0, z, 5, 0, z, 5, 10, z, -5, 0, z, 5, 10, z, -5, 10, z];
  const geo = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array([...wall(0), ...wall(-10)]), 3));
  const drawn = {
    geo: new Map([["stone", geo]]),
    pieces: ["near", "far"].map((id, i) => ({ id, runs: [{ stuff: "stone", from: i * 6, to: i * 6 + 6 }] })),
  } as unknown as Drawn;
  const ray = new THREE.Ray(new THREE.Vector3(0, 5, 20), new THREE.Vector3(0, 0, -1));
  it("is the nearest one's, but not that of a house that is out of the way", () => {
    const hits = new Hits(drawn, () => false);
    expect(hits.first(ray)).toEqual({ id: "near", far: 20 });
    expect(hits.first(ray, new Set(["near"]))).toEqual({ id: "far", far: 30 });
    expect(hits.first(new THREE.Ray(new THREE.Vector3(20, 5, 20), ray.direction))).toBeNull();
    expect(hits.of(ray, 30)).toBe("far");
    expect(hits.of(ray, 25)).toBeNull();
  });
  it("is that of a house one has just left, too, while its walls are still folded away", () => {
    const at = geo.getAttribute("position") as THREE.BufferAttribute;
    const was = at.array.slice();
    const hits = new Hits(drawn, () => false, () => was);
    for (let i = 0; i < 18; i++) at.array[i] = was[i % 3]; // the near one, folded to a point
    try {
      expect(hits.first(ray)).toEqual({ id: "far", far: 30 });
      expect(hits.first(ray, new Set(), "near")).toEqual({ id: "near", far: 20 });
      expect(hits.first(ray, new Set(), "far")).toEqual({ id: "far", far: 30 });
    } finally {
      at.array.set(was);
    }
  });
  it("a wall is not seen from behind, unless its stuff is seen from both sides", () => {
    const behind = new THREE.Ray(new THREE.Vector3(0, 5, -5), new THREE.Vector3(0, 0, 1));
    expect(new Hits(drawn, () => false).first(behind)).toBeNull();
    expect(new Hits(drawn, () => true).first(behind)).toEqual({ id: "near", far: 5 });
  });
});

describe("words of the picture", () => {
  it("say who somebody is and what they do", () => {
    expect(whoSays("Bera Kettle", "human", "stirs the pot")).toBe("Bera Kettle, human. Stirs the pot.");
    expect(whoSays("Bera Kettle, a customer", "elf", "Waits.")).toBe("Bera Kettle, a customer. Waits.");
    expect(whoSays(undefined, "elf", "cheers")).toBe("Snow elf. Cheers.");
  });
  it("know a place, a trade, a home and the court", () => {
    expect(["market", "castle-king", "castle", "foot-m116-m77", "foot-m116-m73"].map(kindOf)).toEqual(["place", "court", "court", "trade", "home"]);
    expect(MINES.map((m) => m.id).sort()).toEqual(["coldvein", "deeplode", "starshaft"]);
  });
});
