import { describe, expect, it } from "vitest";
import { HUNDRED_FEET } from "../src/hold/land";
import { GATES, RUNS, TOWERS } from "../src/hold/plan";
import { spans } from "../src/hold/springs";

describe("the ground plan of Northhold", () => {
  it("has a tower at least every hundred feet, on all four walls", () => {
    for (const tier of [0, 1, 2, 3]) {
      const s = TOWERS.filter((t) => t.tier === tier).map((t) => t.s).sort((a, b) => a - b);
      expect(Math.max(...s.slice(1).map((v, i) => v - s[i]))).toBeLessThanOrEqual(HUNDRED_FEET + 0.01);
    }
  });
  it("has two or three gates in every wall, with more guards the higher one comes", () => {
    const by = [0, 1, 2, 3].map((t) => GATES.filter((g) => g.tier === t));
    for (const g of by) expect(g.length === 2 || g.length === 3).toBe(true);
    for (let t = 1; t < 4; t++) expect(by[t][0].guards).toBeGreaterThan(by[t - 1][0].guards);
  });
  it("leads water downhill, and every aqueduct has something under it", () => {
    for (const r of RUNS) {
      for (let i = 1; i < r.pts.length; i++) expect(r.pts[i][1], r.id).toBeLessThanOrEqual(r.pts[i - 1][1] + 1e-6);
      if (r.kind === "aqueduct") expect(spans(r), r.id).toBeLessThan(19);
    }
  });
});
