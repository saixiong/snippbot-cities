import { expect, it } from "vitest";
import { occupied } from "../src/zion/rooms/people";
import shared from "../src/zion/rooms/shared-wares.json";

it("keeps the same counter capacity on both sides of a one-bit rounding difference", () => {
  for (const d of [0.5 - Number.EPSILON, 0.5, 0.5 + Number.EPSILON]) {
    for (const [home, keys] of Object.entries(shared)) {
      for (const key of keys) expect(occupied(home, key, key, d, false)).toBe(false);
    }
    expect(occupied("stall:thunder/2", "0/wares/1", "0/wares/1", d, false)).toBe(true);
  }
});

it("keeps the original clearance for different items, beds and distances away from the tie", () => {
  const [home, [key]] = Object.entries(shared)[0];
  expect(occupied(home, key, key, 0.499, false)).toBe(true);
  expect(occupied(home, key, key, 0.501, false)).toBe(false);
  expect(occupied(home, key, "0/counter/0", 0.5 - Number.EPSILON, false)).toBe(true);
  expect(occupied(home, key, key, 0.19, true)).toBe(true);
  expect(occupied(home, key, key, 0.21, true)).toBe(false);
});

it("every shared counter is used by a pair during the day", async () => {
  const { HOMES } = await import("../src/zion/homes");
  const { homesOf } = await import("../src/zion/rooms/index");
  const { planOf } = await import("../src/zion/rooms/layout");
  const { householdOf } = await import("../src/zion/rooms/names");
  const { sceneAt } = await import("../src/zion/rooms/people");
  const { shapeOf } = await import("../src/zion/rooms/shape");
  const all = homesOf({ homes: HOMES });
  const observed: Record<string, string[]> = {};
  for (const home of all) {
    const plan = planOf(home, all, shapeOf, householdOf);
    if (!plan.rooms.some((room) => room.items.some((it) => it.name === "wares"))) continue;
    const shape = shapeOf(home);
    const household = householdOf(home);
    const pairs = new Set<string>();
    for (let i = 0; i < 96; i++) {
      const used = new Map<string, number>();
      for (const { item } of sceneAt(home, shape, plan, household, i / 4).placed) {
        if (!item?.includes("/wares/")) continue;
        const count = (used.get(item) ?? 0) + 1;
        if (count > 2) throw new Error(`${home.id} ${item} has ${count} users at ${i / 4}`);
        if (count === 2) pairs.add(item);
        used.set(item, count);
      }
    }
    if (pairs.size) observed[home.id] = [...pairs].sort();
  }
  expect(observed).toEqual(shared);
}, 900000);
