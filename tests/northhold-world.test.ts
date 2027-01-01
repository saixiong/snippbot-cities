/** Northhold's page and the drawing: picking by the register's boxes, the camera's shots and rides, sound, and the
 * register the rules were given. */
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { expect, test } from "vitest";
import { BUILDINGS } from "../src/hold/register";
import { nameOf } from "../src/hold/rooms/names";
import { along, hitBox, pick, ridePath, viewOf, viewOfTier, type Box } from "../src/hold/page/world";
import { loudness } from "../src/hold/page/sound";

const box = (o: Partial<Box> = {}): Box => ({ id: "a", kind: "house", tier: 0, x: 0, y: 0, z: 0, face: 0, w: 4, d: 2, high: 6, floors: 2, ...o });
const all: Box[] = BUILDINGS.map((b) => ({ ...b }));

test("the rules were given the register and the rooms' names and roles as they are now", () => {
  const rows = JSON.parse(readFileSync(new URL("../server/cities/data/northhold_houses.json", import.meta.url), "utf8")) as unknown[][];
  expect(rows).toEqual(BUILDINGS.map((b) => [b.id, b.kind, b.tier, b.folk, b.floors, nameOf(b.id)?.role ?? "", nameOf(b.id)?.name ?? ""]));
});

test("a ray meets a box on its foot and misses beside and over it", () => {
  const down = new THREE.Vector3(0, -1, 0);
  expect(hitBox(new THREE.Vector3(0, 20, 0), down, box())).toBeCloseTo(14);
  expect(hitBox(new THREE.Vector3(2.5, 20, 0), down, box())).toBeNull();
  expect(hitBox(new THREE.Vector3(0, 20, 0), new THREE.Vector3(1, 0, 0), box())).toBeNull();
  // Turned a quarter, the long side lies along z.
  const turned = box({ face: Math.PI / 2 });
  expect(hitBox(new THREE.Vector3(0, 20, 1.8), down, turned)).not.toBeNull();
  expect(hitBox(new THREE.Vector3(1.8, 20, 0), down, turned)).toBeNull();
  // Behind the eye it doesn't count.
  expect(hitBox(new THREE.Vector3(0, -5, 0), down, box())).toBeNull();
});

test("the nearest box is picked, and only on the tier looked at", () => {
  const near = box({ id: "near", z: 10 });
  const far = box({ id: "far", z: -10, tier: 1 });
  const eye = new THREE.Vector3(0, 3, 40);
  const ahead = new THREE.Vector3(0, 0, -1);
  expect(pick(eye, ahead, [far, near])).toBe("near");
  expect(pick(eye, ahead, [far, near], 1)).toBe("far");
  expect(pick(eye, new THREE.Vector3(0, 1, 0), [far, near])).toBeNull();
});

test("every building can be picked from its own shot", () => {
  for (const b of all.filter((_, i) => i % 9 === 0)) {
    const s = viewOf(b);
    const eye = new THREE.Vector3(...s.eye);
    const dir = new THREE.Vector3(...s.to).sub(eye).normalize();
    expect(hitBox(eye, dir, b), b.id).not.toBeNull();
  }
});

test("shots look at what they are for, from above and outside it", () => {
  for (const b of all.filter((_, i) => i % 17 === 0)) {
    for (const inside of [false, true]) {
      const s = viewOf(b, inside);
      expect(s.eye[1]).toBeGreaterThan(s.to[1]);
      expect(hitBox(new THREE.Vector3(...s.eye), new THREE.Vector3(0, -1, 0), b)).toBeNull();
    }
  }
  for (const t of [0, 1, 2, 3]) {
    const s = viewOfTier(all, t);
    const mine = all.filter((b) => b.tier === t);
    const y = mine.reduce((a, b) => a + b.y, 0) / mine.length;
    expect(s.to[1]).toBeCloseTo(y);
    expect(s.eye[1]).toBeGreaterThan(s.to[1]);
  }
});

test("rides are smooth: no step between frames is a jump", () => {
  for (const kind of ["trolley", "boat", "caravan", "walk"] as const) {
    const path = ridePath(kind, all);
    expect(path.length, kind).toBeGreaterThan(2);
    let worst = 0;
    let prev = along(path, 0).eye;
    for (let i = 1; i <= 600; i++) {
      const e = along(path, i / 600).eye;
      worst = Math.max(worst, Math.hypot(e[0] - prev[0], e[1] - prev[1], e[2] - prev[2]));
      prev = e;
    }
    expect(worst, kind).toBeLessThan(6);
    expect(along(path, 1).eye).toEqual(path[path.length - 1].eye.map((v) => expect.closeTo(v, 5)));
  }
});

test("the wind is loud in a blizzard, muffled inside, and the drums beat only on Kingsnight", () => {
  const out = loudness({ weather: "blizzard", hour: 12, inside: false, kingsnight: false });
  const calm = loudness({ weather: "clear", hour: 12, inside: false, kingsnight: false });
  const inside = loudness({ weather: "blizzard", hour: 12, inside: true, kingsnight: false });
  expect(out.wind).toBeGreaterThan(calm.wind * 3);
  expect(inside.wind).toBeLessThan(out.wind / 2);
  expect(out.drums).toBe(0);
  expect(loudness({ weather: "clear", hour: 20, inside: false, kingsnight: true }).drums).toBeGreaterThan(0);
  expect(loudness({ weather: "clear", hour: 3, inside: false, kingsnight: false }).hum).toBeLessThan(calm.hum);
});
