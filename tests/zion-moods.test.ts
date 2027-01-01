/**
 * The fog's tide on a day of high fog and of the Baring is the same in the World (world.ts MOODS)
 * and in the rules (zionnel_sky.py tide): the World had 62 for high fog where the rules had 60. They also climb at the
 * same hour: the rules once had the fog highest at 3 o'clock, the picture at midnight, so the city said "the lower streets are under it" when they were dry.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { tideAt as drawn } from "../src/zion/air";
import { MOODS, World } from "../src/zion/world";

const rules = readFileSync(join(__dirname, "../server/cities/zionnel_sky.py"), "utf8");
const rulesShift = (kind: string, op: "+" | "-") => {
  const m = rules.match(new RegExp(`kind == "${kind}":\\s*level ${op === "+" ? "\\+" : "-"}= ([0-9.]+)`));
  if (!m) throw new Error(`no ${kind} in zionnel_sky.py`);
  return (op === "+" ? 1 : -1) * Number(m[1]);
};
/** what each of the two raises the fog by, for the World's mood `world` and the rules' `kind` */
const shifts = (world: number, kind: string, op: "+" | "-") => ({ world, rules: rulesShift(kind, op) });
const agree = (s: { world: number; rules: number }) => s.world === s.rules;

/** the hour at which the rules have the fog highest, read from their own formula */
const rulesHigh = (text: string) => {
  const m = text.match(/level = 25\.0 \+ 25\.0 \* math\.cos\(2 \* math\.pi \* (?:\(h - ([0-9.]+)\)|h) \/ 24\)/);
  if (!m) throw new Error("no tide in zionnel_sky.py");
  return Number(m[1] ?? 0);
};

describe("the fog's moods", () => {
  it("the fog climbs and sinks by one clock: highest at midnight and lowest at noon, in the picture and in the rules", () => {
    expect(rulesHigh(rules)).toBe(0);
    // (the rules' own formula, which rulesHigh has just read)
    for (let h = 0; h < 24; h += 0.5) expect(drawn(h), `at ${h}`).toBeCloseTo(25 + 25 * Math.cos((2 * Math.PI * h) / 24), 2);
    expect(drawn(0)).toBeCloseTo(50);
    expect(drawn(12)).toBeCloseTo(0);
    // planted: the rules' old clock, three hours late, is told apart
    expect(rulesHigh("level = 25.0 + 25.0 * math.cos(2 * math.pi * (h - 3) / 24)")).toBe(3);
  });

  it("high fog and the Baring lift and drop the fog alike in the World and the rules", () => {
    const high = shifts(MOODS.high.tide, "high_fog", "+");
    const baring = shifts(MOODS.baring.tide, "baring", "-");
    expect(high).toEqual({ world: 60, rules: 60 });
    expect(agree(high)).toBe(true);
    expect(agree(baring)).toBe(true);
    // planted: the World's old 62 is told apart
    expect(agree(shifts(62, "high_fog", "+"))).toBe(false);
  });
});

it("the fog stands where the city's own hour has it, whatever light was chosen: what swims on it goes by that hour too", () => {
  const some = (): unknown => new Proxy(() => undefined, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : some()), set: () => true, apply: some });
  const tide = { value: 0 };
  const s = new Proxy({}, { get: (_, k) => (k === "tide" ? tide : some()) });
  const world = Object.assign(Object.create(World.prototype), { ...{ s, sun: some(), sky: some(), far: some(), drawn: [], moodNow: "still" } }) as World;
  world.live(12);
  world.hour(0);
  expect(tide.value).toBeCloseTo(drawn(12));
  world.live(23);
  expect(tide.value).toBeCloseTo(drawn(23));
  world.hour(12);
  expect(tide.value).toBeCloseTo(drawn(23));
});
