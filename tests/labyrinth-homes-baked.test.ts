/**
 * Labyrinth: the baked answers of homes.ts (homes-gates.json) are the answers homes.ts works out in node today. The
 * page reads them so that a browser, whose Math.sin and Math.cos differ in the last bit, grows the same homes as the
 * rules know (dev/laby-homes-check.mjs checks that in a real browser). When homes.ts changes, bake again with
 * `vite-node dev/laby-homes-bake.ts`; this check fails until then, and is shown to fail on a baked list with one
 * answer turned.
 */
import { describe, expect, test } from "vitest";
import GATES from "../src/laby/homes-gates.json";

(globalThis as { __HOMES_RECORD?: boolean }).__HOMES_RECORD = true;
const worked = await import("../src/laby/homes");

/** Where a baked list and today's answers part. */
const parts = (baked: { bits: string; picks: number[] }) => {
  const bits = worked.HOMES_GATES.asked.join("");
  const out: string[] = [];
  if (bits !== baked.bits) out.push(`answer ${[...bits].findIndex((c, i) => c !== baked.bits[i])} of ${bits.length}`);
  const i = worked.HOMES_GATES.picked.findIndex((n, k) => n !== baked.picks[k]);
  if (i >= 0 || worked.HOMES_GATES.picked.length !== baked.picks.length) out.push(`number ${i} of ${worked.HOMES_GATES.picked.length}`);
  return out;
};
describe("the baked answers of the homes", () => {
  test("are today's answers in node, for all 764 homes", () => {
    expect(worked.HOMES.length).toBe(GATES.homes);
    expect(parts(GATES)).toEqual([]);
  });
  test("planted fault: a baked list with one answer turned is found", () => {
    const k = GATES.bits.indexOf("1", 4000);
    const turned = { ...GATES, bits: `${GATES.bits.slice(0, k)}0${GATES.bits.slice(k + 1)}` };
    expect(parts(turned)).toEqual([`answer ${k} of ${GATES.bits.length}`]);
  });
});
