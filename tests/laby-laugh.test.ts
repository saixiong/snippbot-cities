/**
 * Labyrinth: the Long Laugh. In a file of its own: what other checks build at collection time must not change the
 * streets this one reads.
 */
import { describe, expect, test } from "vitest";

const T = { timeout: 120_000 };

describe("the Long Laugh circles the Tree nine times through nothing", () => {
  test("it goes downhill all the way, keeps out of every bough, Elder, cap, home and street, and never jerks", T, async () => {
    const { across, fine, fineDir, LAUGH, laughBlocked } = await import("../src/laby/laugh");
    const P = LAUGH.pts;
    // asked every half unit, between its points too
    expect(fine(P).filter((p) => laughBlocked(p))).toEqual([]);
    // and across its width, where the riders sit
    expect(fineDir(P).flatMap(([p, d]) => across(p, d)).filter((q) => laughBlocked(q, 0.5))).toEqual([]);
    for (let i = 1; i < P.length; i++) {
      const d = Math.hypot(P[i][0] - P[i - 1][0], P[i][2] - P[i - 1][2]);
      expect(P[i][1]).toBeLessThanOrEqual(P[i - 1][1] + 1e-6);
      expect((P[i - 1][1] - P[i][1]) / d).toBeLessThan(0.7);
      expect(Math.abs(LAUGH.outs[i] - LAUGH.outs[i - 1])).toBeLessThan(8);
    }
    // it swings out and in, a step at a time: only rarely more than two units at once
    expect(LAUGH.outs.filter((o, i) => i && Math.abs(o - LAUGH.outs[i - 1]) > 2).length).toBeLessThan(30);
    expect(LAUGH.outs.filter((o, i) => i && Math.abs(o - LAUGH.outs[i - 1]) > 3).length).toBeLessThanOrEqual(12);
    // nine turns
    let turn = 0;
    for (let i = 1; i < P.length; i++) {
      const a = Math.atan2(P[i][0], P[i][2]) - Math.atan2(P[i - 1][0], P[i - 1][2]);
      turn += Math.atan2(Math.sin(a), Math.cos(a));
    }
    expect(Math.abs(turn) / (2 * Math.PI)).toBeCloseTo(9, 1);
  });
  test("fails on a plain spiral at one distance from the bark, which runs through homes and boughs", T, async () => {
    const { fine, laughBlocked, plainLaugh } = await import("../src/laby/laugh");
    expect(fine(plainLaugh()).filter((p) => laughBlocked(p)).length).toBeGreaterThan(10);
  });
});
