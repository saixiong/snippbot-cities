/**
 * The page asks for the lamps' light before the night's first picture (World litFirst, asked for first): at a dark hour
 * (the Kindling begun, or before morning) and not by day. Shown to fail on a rule that reads the afternoon's glowing.
 */
import { expect, test } from "vitest";
import { kindling } from "../src/laby/air";
import { darkFirst } from "../src/laby/page/scene";

test("dark hours ask for the light first, day hours don't (planted: glowing alone, which is 1 all afternoon)", () => {
  const dark = [19, 21, 23.5, 0, 3, 5];
  const day = [8, 10, 12, 14, 16, 17.5];
  expect(dark.filter((h) => !darkFirst(h, kindling))).toEqual([]);
  expect(day.filter((h) => darkFirst(h, kindling))).toEqual([]);
  const glowingAlone = (h: number) => kindling(h).glowing > 0 || kindling(h).front > 0;
  expect(day.filter(glowingAlone).length).toBeGreaterThan(0);
});
