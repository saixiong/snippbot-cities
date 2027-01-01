/**
 * AUDIT-36 (lead's half) and AUDIT-35 (lead's half): the forest's mood reaches the drawing (weather.ts: mist, wind,
 * wet and the crown's rain in skin.ts U), going over to it in a few seconds, never in one jump; reduced motion stills
 * the wind and the rain. World holds one Weather and steps it each picture (world.ts move).
 */
import { afterEach, describe, expect, it } from "vitest";
import { U } from "../src/laby/skin";
import { MOODS, Weather } from "../src/laby/weather";

const air = () => ({ mist: U.mistAmount.value, wind: U.wind.value, wet: U.wet.value, rain: U.rain.value });
const reset = () => {
  [U.mistAmount.value, U.wind.value, U.wet.value, U.rain.value] = [1, 1, 0, 1];
};
const run = (w: Weather, seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 60) w.step(1 / 60);
};

describe("the forest's mood in the drawing", () => {
  afterEach(reset);
  it("great rain: wet bark, a downpour, more wind and mist, reached within a few seconds", () => {
    reset();
    const w = new Weather();
    w.set("rain");
    run(w, 6);
    const a = air();
    expect(a.wet).toBeGreaterThan(0.95 * MOODS.rain.wet);
    expect(a.rain).toBeGreaterThan(0.95 * MOODS.rain.rain);
    expect(a.wind).toBeGreaterThan(1.5);
    expect(a.mist).toBeGreaterThan(1.4);
  });
  it("goes over to a mood, never in one jump", () => {
    reset();
    const w = new Weather();
    w.set("mist");
    w.step(1 / 60);
    expect(Math.abs(U.mistAmount.value - 1)).toBeLessThan(0.05);
    run(w, 8);
    expect(U.mistAmount.value).toBeGreaterThan(2.5);
  });
  it("its own (and anything unknown) is the forest as drawn without a mood", () => {
    reset();
    const w = new Weather();
    w.set("no such weather");
    expect(w.mood).toBe("own");
    run(w, 3);
    expect(air()).toEqual({ mist: 1, wind: 1, wet: 0, rain: 1 });
  });
  it("reduced motion stills the wind and the rain at once, whatever the mood", () => {
    reset();
    const w = new Weather();
    w.set("moult");
    w.calm(true);
    expect([U.wind.value, U.rain.value]).toEqual([0, 0]);
    run(w, 2);
    expect([U.wind.value, U.rain.value]).toEqual([0, 0]);
    w.calm(false);
    run(w, 8);
    expect(U.wind.value).toBeGreaterThan(2);
  });
  it("planted fault: a drawing that never steps its weather keeps the dry forest, and the rain check sees it", () => {
    reset();
    const w = new Weather();
    w.step = () => {};
    w.set("rain");
    run(w, 6);
    expect(air().wet).toBeLessThan(0.95 * MOODS.rain.wet);
    expect(air().rain).toBeLessThan(0.95 * MOODS.rain.rain);
  });
});
