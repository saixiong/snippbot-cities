/** How long the one interface waits (src/city/wait.ts), and what a drawing that breaks answers (src/city/guard.ts). */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { guarded } from "../src/city/guard";
import type { CityScene } from "../src/city/types";
import { asked, Late } from "../src/city/wait";
import * as deep from "../src/deep/register";
import { PLACE_FLOORS as DEEP_FLOORS } from "../src/deep/floors";
import { SPOTS as DEEP_SPOTS } from "../src/deep/stone";
import { PLACE_FLOORS } from "../src/sky/floors";
import { SPOTS } from "../src/sky/plan";
import * as sky from "../src/sky/register";

describe("what is asked with a limit", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const never = (heard: AbortSignal[]) => (on: AbortSignal) => {
    heard.push(on);
    return new Promise<string>((_, no) => {
      if (on.aborted) no(on.reason);
      on.addEventListener("abort", () => no(on.reason));
    });
  };
  it("is given up after it, and nobody goes on being asked", async () => {
    const heard: AbortSignal[] = [];
    const r = asked(never(heard), 1000, "It took too long.").catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(999);
    expect(heard[0].aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(heard[0].aborted).toBe(true);
    const why = await r;
    expect(why).toBeInstanceOf(Late);
    expect((why as Error).message).toBe("It took too long.");
  });
  it("ends with the page, also with one that is closed already", async () => {
    const [heard, page] = [[] as AbortSignal[], new AbortController()];
    const r = asked(never(heard), 1000, "", page.signal).catch(() => "ended");
    page.abort();
    expect(await r).toBe("ended");
    expect(await asked(never(heard), 1000, "", page.signal).catch(() => "ended")).toBe("ended");
    expect(heard.every((x) => x.aborted)).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });
  it("passes on what comes in time, a fault as well, and leaves no clock running", async () => {
    expect(await asked(async () => "yes", 1000, "")).toBe("yes");
    await expect(asked(() => Promise.reject(new Error("no")), 1000, "")).rejects.toThrow("no");
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("a drawing that breaks", () => {
  it("says so and answers that nothing is there; one that doesn't is as it was", () => {
    const why: unknown[] = [];
    const bad = () => {
      throw new Error("a wall is missing");
    };
    const own = {
      name: "mine",
      ways: 3,
      zoom(by: number) {
        return this.ways * by;
      },
      ...{ at: bad, over: bad, top: bad, middle: bad, eye: bad, open: bad, people: bad, near: bad, edge: bad },
    };
    const s = guarded(own as unknown as CityScene & { ways: number }, (e) => why.push((e as Error).message));
    expect((s.zoom as unknown as (by: number) => number)(2)).toBe(6);
    expect([s.ways, why]).toEqual([3, []]);
    expect(s.at(1, 2, 3)).toBeNull();
    expect(s.top("a")).toBeNull();
    expect(s.middle()).toEqual([0, 0]);
    expect(s.eye!()).toHaveLength(6);
    expect(s.open("a", "all")).toBeUndefined();
    expect([s.people(), s.near(), s.edge(0)]).toEqual([[], [], null]);
    expect(why).toEqual(Array(8).fill("a wall is missing"));
    expect(s.level).toBeUndefined(); // what a drawing doesn't have, it doesn't have now either
  });
});

describe("a place with See Inside has an inside", () => {
  // Only a drawing with `rooms` says otherwise of one: High Skerry's and Lavahold's have none.
  it.each([
    ["High Skerry", sky.BUILDINGS, SPOTS, PLACE_FLOORS],
    ["Lavahold", deep.BUILDINGS, DEEP_SPOTS, DEEP_FLOORS],
  ])("every one of %s", (_, buildings, spots, floors) => {
    expect(buildings.length).toBeGreaterThan(700);
    expect(buildings.filter((b) => !(b.floors >= 1)).map((b) => b.id)).toEqual([]);
    expect(spots.filter((s) => !floors[s.id]?.length).map((s) => s.id)).toEqual([]);
  });
});
