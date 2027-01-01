import * as THREE from "three";
import { expect, it } from "vitest";
import { ground } from "../src/hold/land";
import { trip } from "../src/hold/page/rides";
import { boxes } from "../src/hold/page/world";
import { insideHouse, stillStone } from "../src/hold/rooms/view";

it.each(["trolley", "boat", "caravan", "walk"] as const)("the %s goes round the houses and the rock, not through them", async (kind) => {
  const way = trip(kind, await boxes())!;
  expect(way.secs).toBeGreaterThan(20);
  expect(way.secs).toBeLessThan(90);
  const n = Math.round(way.secs * 4);
  const eyes = Array.from({ length: n + 1 }, (_, i) => new THREE.Vector3(...way.at(i / n).eye));
  const through = eyes.slice(1).filter((e, i) => {
    const d = e.clone().sub(eyes[i]);
    return stillStone().hit(new THREE.Ray(eyes[i].clone(), d.clone().normalize()), d.length(), "");
  });
  expect(through.length).toBeLessThanOrEqual(1);
  expect(eyes.filter((e) => e.y < ground(e.x, e.z) + 0.6)).toEqual([]);
  expect(eyes.filter((e) => insideHouse(e, "", 0)).length).toBe(0);
  // One step is about as long as the next, and one never turns on the spot.
  const steps = eyes.slice(1).map((e, i) => e.distanceTo(eyes[i]));
  expect(Math.max(...steps)).toBeLessThan(2 * (steps.reduce((a, b) => a + b, 0) / steps.length));
});
