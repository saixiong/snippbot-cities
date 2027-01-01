/**
 * AUDIT-37, the lead's half: what the rules close stops what it drives. closeRuns keeps the runs still open (flow.ts
 * openRuns); a lift fed through them gets no glim once the lifts are closed. Planted fault: the whole list (what the
 * machines read before) still feeds them. Opening again gives every run back.
 */
import { afterEach, describe, expect, it } from "vitest";
import { closeRuns, openRuns } from "../src/laby/flow";
import { RUNS } from "../src/laby/glim";
import { fed } from "../src/laby/life/machines";

const lifts = [...new Set(RUNS.filter((r) => r.to.endsWith("-lift")).map((r) => r.to))];
describe("closing the lifts", () => {
  afterEach(() => void closeRuns(new Set()));
  it("leaves no lift any glim in the runs still open", () => {
    expect(lifts.length).toBeGreaterThan(3);
    expect(lifts.filter((l) => fed(l, openRuns()) > 0)).toEqual(lifts);
    closeRuns(new Set(["lift"]));
    expect(lifts.filter((l) => fed(l, openRuns()) > 0)).toEqual([]);
    closeRuns(new Set());
    expect(openRuns()).toBe(RUNS);
  });
  it("planted fault: the whole list of runs still feeds every lift after they are closed", () => {
    closeRuns(new Set(["lift"]));
    expect(lifts.filter((l) => fed(l, RUNS) > 0)).toEqual(lifts);
  });
});
