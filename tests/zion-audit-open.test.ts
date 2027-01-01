/**
 * Open findings of the audit lane. Each fails on the commit it was found on. They run
 * only with ZION_AUDIT_OPEN=1, so they never break feat/zionnel while the fault is open:
 *   ZION_AUDIT_OPEN=1 npx vitest run tests/zion-audit-open.test.ts --maxWorkers=2 --minWorkers=1
 * When the owner says a finding is fixed and the audit has looked again, its test moves to `zion-audit.test.ts`.
 */
import { describe, expect, it } from "vitest";

/** H_PART=k/n: only every n-th errand from the k-th, so the checks can run in n parts side by side. */
const part = <T,>(list: readonly T[]): T[] => {
  const [k, n] = (process.env.H_PART ?? "1/1").split("/").map(Number);
  return list.filter((_, i) => i % n === k - 1);
};

describe.skipIf(!process.env.ZION_AUDIT_OPEN)("zionnel audit, every errand at every point (Hostile Audit, closed 29 Dec; run on demand, in parts: they take about 11 min whole)", () => {
  it("H1: no walker lacks room at any point of any errand (cables, rock): all errands, every point, none allowed", async () => {
    // On cdfb27c0e the overall lead measured 553 of 6,910 errands without room in 21 places (440 at the cable
    // `egg kitchens-pans 1` near (-51,159,-231)); life's own test looks at every fourth errand and allows 1 %.
    const { ERRANDS } = await import("../src/zion/life/errands");
    const { cramped } = await import("../src/zion/life/checks");
    const bad = cramped(part(ERRANDS), 1);
    console.log("H1", bad.length, "of", ERRANDS.length, JSON.stringify(bad.slice(0, 3)));
    expect(bad.slice(0, 5)).toEqual([]);
  }, 1_200_000);

  it("H2: ground under the feet of every errand at 240 moments of its loop", async () => {
    // On cdfb27c0e: 71 errands in 29 places with nothing under the feet (life's test uses 24 moments).
    const { ERRANDS } = await import("../src/zion/life/errands");
    const { footless } = await import("../src/zion/life/checks");
    const bad = footless(part(ERRANDS), 240);
    console.log("H2", bad.length, JSON.stringify(bad.slice(0, 3)));
    expect(bad.slice(0, 5)).toEqual([]);
  }, 1_200_000);

});
