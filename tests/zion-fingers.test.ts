/**
 * The page's fingers (src/zion/page/fingers.ts, R30 A1): from three fingers to two the distance doesn't jump, a third
 * finger turns nothing, and one finger left after a pinch turns nothing until it is set down again; one finger alone
 * still drags.
 */
import { describe, expect, it } from "vitest";
import { Fingers } from "../src/zion/page/fingers";

/** how far the eye's distance went over a gesture: the product of every zoom */
const run = (steps: (() => { zoom: number | null; turn: [number, number] | null } | void)[]) => {
  let [far, turned] = [1, 0];
  for (const s of steps) {
    const r = s();
    if (r?.zoom) far *= r.zoom;
    if (r?.turn) turned += Math.hypot(...r.turn);
  }
  return { far, turned };
};

describe("fingers on the canvas", () => {
  it("three fingers down to two: no jump of the distance, nothing turns", () => {
    const f = new Fingers();
    const { far, turned } = run([
      () => f.down(1, 100, 400), () => f.down(2, 200, 400), () => f.down(3, 400, 400),
      () => f.move(3, 420, 410), () => f.up(1),
      // the two left are 220 apart now; they hold still: the distance must not change
      () => f.move(2, 200, 400), () => f.move(3, 420, 410),
    ]);
    expect(far).toBeCloseTo(1, 6);
    expect(turned).toBe(0);
  });
  it("a pinch still goes nearer, and one finger left after it turns nothing", () => {
    const f = new Fingers();
    const pinch = run([() => f.down(1, 170, 420), () => f.down(2, 220, 420), ...Array.from({ length: 10 }, (_, k) => () => f.move(2, 230 + k * 10, 420))]);
    expect(pinch.far).toBeLessThan(0.5);
    const after = run([() => f.up(2), () => f.move(1, 260, 470), () => f.move(1, 320, 520)]);
    expect(after.turned).toBe(0);
  });
  it("one finger alone drags", () => {
    const f = new Fingers();
    const r = run([() => f.down(7, 100, 100), () => f.move(7, 140, 100), () => f.move(7, 180, 120)]);
    expect(r.turned).toBeGreaterThan(70);
    expect(f.dragged).toBe(true);
  });
  it("planted: the old way, the spread kept, jumps from three fingers to two", () => {
    const f = new Fingers(false);
    const { far } = run([
      () => f.down(1, 100, 400), () => f.down(2, 200, 400), () => f.down(3, 400, 400),
      () => f.move(3, 420, 410), () => f.up(1), () => f.move(2, 200, 400), () => f.move(3, 420, 410),
    ]);
    expect(Math.abs(far - 1)).toBeGreaterThan(0.3);
  });
});
