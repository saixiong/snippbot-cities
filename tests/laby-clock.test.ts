/** The hour Labyrinth is lit at between two answers of its server (page/clock.ts): it goes on by itself and never hops. */
import { expect, it } from "vitest";
import { Clock, GLIDE, PACE } from "../src/laby/page/clock";

/** the hours of the pictures from `t` on, one each tenth of a second; and the longest step between two */
const run = (c: Clock, t: number, ms: number) => {
  const hours: number[] = [];
  for (let i = 0; i <= ms; i += 100) hours.push(c.hour(t + i)!);
  const steps = hours.slice(1).map((h, i) => (h - hours[i] + 24) % 24);
  return { last: hours[hours.length - 1], step: Math.max(...steps) };
};

it("knows nothing before the city has said how late it is", () => expect(new Clock().hour(0)).toBeNull());
it("goes on between two hours, never past the next one, and stands while the city's time does", () => {
  const c = new Clock();
  c.told(30, true, 0);
  expect(c.hour(0)).toBe(6);
  expect(run(c, 0, PACE / 2).last).toBeCloseTo(6.5, 2);
  c.told(30, false, PACE / 2);
  expect(run(c, PACE / 2, PACE).last).toBeCloseTo(6.5, 2);
  c.told(30, true, PACE * 1.5);
  expect(run(c, PACE * 1.5, PACE * 3).last).toBeCloseTo(6.999, 3);
});
it("learns the city's own pace from the hours that go by", () => {
  const c = new Clock();
  c.told(30, true, 0);
  run(c, 0, 60_000);
  c.told(31, true, 60_000);
  const { last, step } = run(c, 60_000, 60_000);
  expect(last).toBeCloseTo(7.999, 2);
  expect(step).toBeLessThan(0.01);
});
it("hours that somebody let pass go by in a moment, on and never back, also past midnight", () => {
  const c = new Clock();
  c.told(46, true, 0);
  run(c, 0, 1000);
  c.pass();
  c.told(52, true, 1000);
  const { last, step } = run(c, 1000, GLIDE + 200);
  expect(last).toBeCloseTo(4, 1);
  expect(step).toBeLessThan(0.4);
});
it("with less motion they have passed at once", () => {
  const c = new Clock();
  c.told(30, true, 0);
  c.hour(0);
  c.pass(true);
  c.told(36, true, 100);
  expect(c.hour(200)).toBeCloseTo(12, 2);
});
