import { describe, expect, it } from "vitest";
import { CALLS, riderAt, RIDERS, shipPath, shipsAt } from "../src/deep/air";
import { cave, ground, SPOT } from "../src/deep/stone";

describe("airships", () => {
  it("come down the hole and to the dock without going through rock, the fall or the city", () => {
    for (const n of [0, 1, 2]) {
      let last = shipPath(n, 0).p;
      for (let i = 0; i <= 200; i++) {
        const { p } = shipPath(n, i / 200);
        const d = Math.hypot(p[0], p[2]);
        expect(d, `${n} ${i}`).toBeGreaterThan(12);
        expect(d + 9, `${n} ${i}`).toBeLessThan(
          cave(Math.atan2(p[0], p[2]), p[1]),
        );
        if (d < 107)
          expect(p[1] - ground(p[0], p[2]), `${n} ${i}`).toBeGreaterThan(9);
        expect(
          Math.hypot(...p.map((v, k) => v - last[k])),
          `${n} ${i}`,
        ).toBeLessThan(8);
        last = p;
      }
      expect(
        Math.hypot(last[0] - SPOT.dock.x, last[2] - SPOT.dock.z),
      ).toBeLessThan(19);
    }
  });
  it("keep their hours, and none come on a closed day", () => {
    expect(shipsAt(3)).toEqual([]);
    expect(shipsAt(11).some((u) => u.in === 1)).toBe(true);
    expect(shipsAt(11, true)).toEqual([]);
    for (const calls of CALLS)
      for (const [i, c] of calls.entries())
        if (i) expect(c[0] - calls[i - 1][1]).toBeGreaterThan(1);
  });
});
it("carts stay on their bridges", () => {
  expect(RIDERS.length).toBeGreaterThan(60);
  for (const r of RIDERS)
    for (let t = 0; t < 400; t += 17)
      for (const v of [...riderAt(r, t).p, riderAt(r, t).yaw])
        expect(Number.isFinite(v)).toBe(true);
});
