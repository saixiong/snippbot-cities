/**
 * The world as the page drives it: the light by its own hour (A12), the weather seen and going over softly
 * (A6), the trolley at rest when the city says it stands (A7), and everything slow when motion is to be reduced (A8).
 * The world is built for real, in Node, with a canvas that draws nothing.
 */
import { beforeAll, describe, expect, it } from "vitest";
import type { World as W } from "../src/hold/world";

const nothing: any = new Proxy(function () {}, {
  get: (_t, k) => (k === "measureText" ? () => ({ width: 1 }) : k === "getImageData" ? () => ({ data: new Uint8ClampedArray(4) }) : nothing),
  apply: () => nothing,
  set: () => true,
});
(globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => nothing, style: {} }) };

let world: W;
const run = (seconds: number, step = 0.1) => {
  for (let s = 0; s < seconds; s += step) world.move(step);
};
beforeAll(async () => {
  const { World } = await import("../src/hold/world");
  world = new World(false);
}, 300000);

describe("the world as the page drives it", () => {
  it("lights by the second number and lets people keep the first (A12)", () => {
    world.hour(15, 22);
    expect(world.at).toBe(15);
    expect(world.weather.night.value).toBeGreaterThan(0.7);
    world.hour(15);
    expect(world.weather.night.value).toBeLessThan(0.2);
  });
  it("shows the weather, going over to it in seconds, not at once (A6)", () => {
    world.setWeather("clear");
    run(12);
    const clear = { gloom: world.gloom, fog: (world.scene.fog as { density: number }).density, snow: world.snowing.much.value };
    expect(clear.snow).toBeLessThan(0.05);
    world.setWeather("blizzard");
    run(0.5);
    expect(world.gloom).toBeGreaterThan(clear.gloom);
    expect(world.gloom).toBeLessThan(0.6);
    run(12);
    expect(world.gloom).toBeGreaterThan(0.75);
    expect(world.snowing.much.value).toBeGreaterThan(0.9);
    expect((world.scene.fog as { density: number }).density).toBeGreaterThan(clear.fog * 2);
  });
  it("brings the trolley to rest when it stands, and starts it again softly (A7)", () => {
    world.trolleyRuns(false);
    run(1);
    expect(world.trolley.pace).toBeGreaterThan(0);
    expect(world.trolley.pace).toBeLessThan(1);
    run(6);
    expect(world.trolley.pace).toBe(0);
    const t = world.trolley.t;
    run(2);
    expect(world.trolley.t).toBe(t);
    world.trolleyRuns(true);
    run(1);
    expect(world.trolley.pace).toBeGreaterThan(0);
    expect(world.trolley.pace).toBeLessThan(1);
    run(6);
    expect(world.trolley.pace).toBe(1);
  });
  it("moves everything slowly when motion is to be reduced, nothing jumps (A8)", () => {
    world.calm(true);
    const [t0, lift0] = [world.t, world.lift.t];
    run(1, 0.05);
    expect(world.t - t0).toBeLessThan(0.4);
    expect(world.t - t0).toBeGreaterThan(0);
    expect(world.lift.t - lift0).toBeLessThan(0.4);
    world.calm(false);
    const t1 = world.t;
    run(1, 0.05);
    expect(world.t - t1).toBeGreaterThan(0.9);
  });
});
