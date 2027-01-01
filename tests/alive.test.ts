// @vitest-environment jsdom
/** A loop of pictures that breaks says so, and a card that never gives the picture back does, too. */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { alive, Away } from "../src/alive";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
it("a picture that breaks is told once each time, with what was wrong", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const [told, drawn]: [string[], number[]] = [[], []];
  const loop = alive((now: number) => {
    if (now > 1) throw new Error("a wall is missing");
    drawn.push(now);
  }, (why) => told.push(why));
  loop(1);
  expect([drawn, told]).toEqual([[1], []]);
  expect(() => loop(2)).not.toThrow();
  expect(told).toEqual(["Error: a wall is missing"]);
});
it("where nobody is told it isn't hushed up", () => {
  expect(() => alive(() => { throw new Error("a wall is missing"); })()).toThrow("a wall is missing"); // prettier-ignore
});
it("a picture that comes back is no failure, and one that stays away is", () => {
  const never = vi.fn();
  const away = new Away(never);
  const lost = () => {
    const e = new Event("webglcontextlost", { cancelable: true });
    away.lost(e);
    return e.defaultPrevented; // or the browser never gives it back
  };
  expect(lost()).toBe(true);
  expect(away.now).toBe(true);
  vi.advanceTimersByTime(4000);
  away.back();
  expect(away.now).toBe(false);
  vi.advanceTimersByTime(60_000);
  expect(never).not.toHaveBeenCalled();
  lost();
  vi.advanceTimersByTime(3000);
  lost(); // (again, before it was back: the time begins anew)
  vi.advanceTimersByTime(3000);
  expect(never).not.toHaveBeenCalled();
  vi.advanceTimersByTime(3000);
  expect(never).toHaveBeenCalledTimes(1);
});
