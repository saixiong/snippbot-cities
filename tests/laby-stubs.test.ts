/**
 * Labyrinth: no grey pole that ends in a flat face in the air (audit #42). The Long Laugh's brackets of Anwe's bark,
 * under the Slow Choir and all round the Tree, ended as thick as they were just under the trough's shell and stood out
 * below it as slanted flat faces; they narrow to a tip inside the shell now. Grow.stubs notes every tube end left as it
 * is and thicker than a twig; the Laugh has none. And they began at the trunk's outer hull, up to 4.7 outside the bark
 * as drawn, so that their thick ends hung in the air before it, and where they went into the bark the pale pole of even
 * thickness met the dark bark in a hard slanted line that read as a cut: each grows out of the bark now, swollen there. Shown to fail on a
 * bracket that ends 0.45 thick and on brackets begun outside the bark, as before.
 */
import { describe, expect, test } from "vitest";
import { barkBelow, laugh, laughBrackets } from "../src/laby/laugh";
import { Grow, THICK } from "../src/laby/mesh";
import { trunkAt } from "../src/laby/plan";

/** brackets whose thick end isn't inside the deepest bark drawn round it, by at least its own thickness */
const outside = (list: { line: number[][]; r: (t: number) => number }[]) =>
  list.filter((b) => {
    const [x, y, z] = b.line[0];
    return Math.hypot(x, z) + b.r(0) > barkBelow(Math.atan2(x, z), y);
  }).length;

describe("no tube ends in a flat face in the air", () => {
  test("the Long Laugh leaves no end thicker than a twig as it is", () => {
    const g = new Grow();
    g.stubs = [];
    laugh(g);
    expect(g.stubs.map((s) => `${s.p.map((x) => x.toFixed(1)).join(",")} r ${s.r.toFixed(2)}`)).toEqual([]);
  });
  test("every bracket grows out of the bark as drawn (its thick end inside it); planted: begun at the outer hull", () => {
    const list = laughBrackets();
    expect(list.length).toBeGreaterThan(20);
    expect(outside(list)).toBe(0);
    // as they were: begun 1 inside girth, the hull over the bark's ridges
    const hull = list.map((b) => {
      const [x, y, z] = b.line[0];
      const t = Math.atan2(x, z);
      const r = trunkAt(t, y) + 1.5 + 4;
      return { ...b, line: [[Math.sin(t) * r, y, Math.cos(t) * r], ...b.line.slice(1)] };
    });
    expect(outside(hull)).toBe(list.length);
  });
  test("where each bracket leaves the bark it is swollen, as a root is (planted: of even thickness, as before)", () => {
    /** brackets less than half as thick again where they leave the drawn bark as a little further out */
    const thin = (even?: (t: number) => number) =>
      laughBrackets().filter((b) => {
        const r = even ?? b.r;
        const at = (t: number) => {
          const n = b.line.length - 1;
          const i = Math.min(n - 1, Math.floor(t * n));
          const [p, q, s] = [b.line[i], b.line[i + 1], t * n - i];
          return p.map((x, k) => x + (q[k] - x) * s);
        };
        let out = -1;
        for (let t = 0; t <= 1; t += 0.005) {
          const [x, y, z] = at(t);
          if (Math.hypot(x, z) > trunkAt(Math.atan2(x, z), y)) {
            out = t;
            break;
          }
        }
        // one that never leaves the bark shows nothing; else against its thickness a little further out, past the swelling
        return out >= 0 && r(out) < 1.5 * r(Math.min(1, out + 0.3));
      }).length;
    expect(thin()).toBe(0);
    expect(thin((t) => 1.1 + (0.12 - 1.1) * t ** 1.4)).toBeGreaterThan(20);
  });
  test("planted fault: a bracket that ends as thick as before is noted", () => {
    const g = new Grow();
    g.stubs = [];
    g.tube([[0, 10, 0], [2, 12, 0], [4, 14, 0]], (t) => 1.1 + (0.45 - 1.1) * t, 7, { kind: "anwe", col: [0.5, 0.5, 0.5] });
    expect(g.stubs).toHaveLength(1);
    expect(g.stubs[0].r).toBeLessThan(THICK);
  });
});
