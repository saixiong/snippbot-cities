/**
 * The Skull's stands and Old Vermeil's things (review 10). The stands: every row stays out of the bone, every aisle is a
 * stair of steps one can walk (no rise over 0.15, half a step of 0.25), from the skin to the top row, and there are seats
 * by the thousand; shown to fail on a row pushed into the wall and on an aisle missing a step. The market: nothing stands
 * in life's ring or lanes, past the rim or on another thing; shown to fail on a stage moved into a lane.
 */
import { describe, expect, it } from "vitest";

describe("the Skull's stands", () => {
  it("keep out of the bone and have stairs one can walk", async () => {
    const { sectors, rowFront, wallAt, rowY, standAisles, standSeats, STAND } = await import("../src/zion/stands");
    const S = sectors();
    const F = (s: (typeof S)[number]) => (e: number, i: number) => rowFront(s.front[e], i);
    const fronts = new Map(S.map((s) => [s, F(s)]));
    const all = (shift: (j: number, i: number) => number) => {
      const bad: string[] = [];
      for (const [j, s] of S.entries())
        for (let i = 0; i < s.rows; i++)
          for (const e of [0, 1]) if (fronts.get(s)!(e, i) + shift(j, i) + STAND.tread > wallAt(e ? s.a1 : s.a0, rowY(i) + 0.9) + 0.05) bad.push(`sector ${j} row ${i}`);
      return bad;
    };
    expect(all(() => 0), "rows into the bone").toEqual([]);
    // Planted fault: the top row nearest the wall pushed two further out.
    const margin = (j: number) => Math.min(...[0, 1].map((e) => wallAt(e ? S[j].a1 : S[j].a0, rowY(S[j].rows - 1) + 0.9) - rowFront(S[j].front[e], S[j].rows)).filter(Number.isFinite));
    const j0 = S.map((_, j) => j).filter((j) => S[j].rows > 5).sort((a, b) => margin(a) - margin(b))[0];
    const ro = S[j0].rows - 1;
    expect(all((j, i) => (j === j0 && i === ro ? 2 : 0)).length).toBeGreaterThan(0);

    const aisles = standAisles();
    expect(aisles.length).toBeGreaterThanOrEqual(10);
    const walkable = (pts: number[][]) =>
      pts.every((p, i) => i === 0 || (p[1] - pts[i - 1][1] <= 0.15 + 1e-6 && p[1] >= pts[i - 1][1] - 1e-6 && Math.hypot(p[0] - pts[i - 1][0], p[2] - pts[i - 1][2]) >= 0.2));
    for (const a of aisles) expect(walkable(a), "an aisle with a step too high").toBe(true);
    // Planted fault: an aisle missing one step.
    const cut = aisles[0].filter((_, i) => i !== 5);
    expect(walkable(cut)).toBe(false);
    expect(standSeats().length).toBeGreaterThan(3000);
  }, 120_000);
});
// Old Vermeil's things (market.ts) gave way to its tent town (tents.ts, rules lane, stage 3), checked in zionnel-tents.test.ts.
