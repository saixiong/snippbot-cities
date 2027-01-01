/** Which way a hand goes, and what it is ahead by (`src/over.ts`): the same for every city whose view a rock or a trunk lifts. */
import { describe, expect, it } from "vitest";
import { Ahead, rim, Way } from "../src/over";

/** The hand goes these steps; after how many pixels of the last run it was told, and what. */
const after = (runs: [number, number, number][]) => {
  const w = new Way();
  let went = 0;
  for (const [dx, dy, n] of runs) {
    went = 0;
    const was = w.told;
    for (let i = 0; i < n; i++) {
      if (w.told === was) went += Math.abs(dx) + Math.abs(dy);
      w.upright(dx, dy);
    }
  }
  return { told: w.told, went };
};

describe("which way a hand goes", () => {
  it("isn't told before it is plain, however it begins", () => {
    expect(after([[1, 1, 3]]).told).toBe(null);
    expect(after([[3, 2, 1]]).told).toBe(null);
    for (const [dx, dy] of [[0, 1], [1, 3], [2, 2], [0, -10], [-1, 9]]) expect(after([[dx, dy, 10]]).told, `${dx} ${dy}`).toBe("up");
    for (const [dx, dy] of [[1, 0], [-3, 1], [-10, 2], [132, 0]]) expect(after([[dx, dy, 10]]).told, `${dx} ${dy}`).toBe("side");
    expect(after([[3, 2, 1], [1, 3, 2]]).told).toBe("up");
  });
  it("is told within a few pixels when it turns a corner, after one long step as after many short ones", () => {
    for (const side of [[-1, 0, 132], [-132, 0, 1], [-12, 0, 11]] as [number, number, number][])
      for (const step of [1, 3]) {
        const up = after([side, [0, step, Math.ceil(20 / step)]]);
        expect(up.told, `${side} ${step}`).toBe("up");
        expect(up.went, `${side} ${step}`).toBeLessThanOrEqual(6);
      }
    // to the side again, and a hand that only slips stays what it was
    expect(after([[0, 3, 20], [3, 0, 4]]).told).toBe("side");
    expect(after([[0, 3, 20], [1, 0, 1], [0, 3, 1], [-1, 0, 1]]).told).toBe("up");
    expect(after([[3, 0, 20], [0, 1, 1], [3, 0, 1], [0, -1, 1]]).told).toBe("side");
  });
  it("says it once, and a rest begins anew, but not for one that goes on in nudges", () => {
    const w = new Way();
    expect([1, 2, 3, 4, 5].map(() => w.upright(0, 3))).toEqual([false, false, true, false, false]);
    w.rest();
    expect(w.told).toBe(null);
    for (let i = 0; i < 3; i++) w.upright(-3, 0), w.rest();
    expect(w.upright(0, 0)).toBe(false);
    const n = new Way();
    n.upright(-4, 0), n.rest(), n.upright(-4, 0);
    expect(n.told).toBe("side");
  });
});

describe("the rim", () => {
  it("lets nothing out, everything back in, and along it a little beyond it, both ways", () => {
    expect(rim([90, 0], [99, 0], 100)).toBe(true);
    expect(rim([100, 0], [101, 0], 100)).toBe(false);
    expect(rim([99, 0], [104, 3], 100)).toBe(false);
    expect(rim([140, 0], [139, 0], 100)).toBe(true);
    for (const z of [-1, 1]) expect(rim([100, 0], [100, z], 100)).toBe(true);
    // on and on along a straight line it ends, and from there back is free
    let z = 0;
    while (rim([100, z], [100, z + 1], 100) && z < 500) z++;
    expect(z).toBeGreaterThan(25);
    expect(z).toBeLessThan(50);
    expect(rim([100, z], [100, z - 1], 100)).toBe(true);
    // as far in one step as in many
    expect(rim([100, 0], [100, z - 1], 100)).toBe(true);
    expect(rim([100, 0], [100, z + 2], 100)).toBe(false);
  });
});

describe("what a hand is ahead by", () => {
  it("is made up for on its way back, and on no other", () => {
    const a = new Ahead();
    expect(a.left(-5)).toBe(-5);
    a.missed(-30);
    expect(a.left(-5)).toBe(-5);
    expect([a.left(10), a.left(15), a.left(15), a.left(15)]).toEqual([0, 0, 10, 15]);
    a.missed(7), a.none();
    expect(a.left(-5)).toBe(-5);
  });
});
