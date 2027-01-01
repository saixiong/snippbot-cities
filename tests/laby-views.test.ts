/**
 * a picked home or place is seen, not the bark, bough or leaf before it. Over all homes and places the page can pick:
 * from its own view (page/views.ts: today's rule, or the baked one in views.json) every one is what one sees at enough points
 * of the picture (dev/laby-views-sight.ts), or it is one of the named few of views-report.json `hard`, each with the best
 * view there is; and every view that isn't baked is today's to the bit.
 *
 * Round 60: the browser check (scripts/check-all-seen.mjs) found 32 of 826 hidden from their own view that this test had
 * called clear. Those views, with the forest parted as it was, are the planted fault: not one of them passes now (but the
 * Still Heart's: it was hidden because its hall was built inside out, and has a test of its own).
 * Bake again with `npx vite-node dev/laby-views.ts` when the city changes.
 */
import { describe, expect, test } from "vitest";
import { clear, pickable, Sight, THIN } from "../dev/laby-views-sight";
import REPORT from "../src/laby/page/views-report.json";
import { bakedViews, todayView, viewFor } from "../src/laby/page/views";
import { insideOf } from "../src/laby/rooms/plan";
import { shapeOf } from "../src/laby/shape";
import { World } from "../src/laby/world";
import R60 from "./laby-views-r60.json";

const T = { timeout: 900_000 };
type V3 = [number, number, number];

describe("a picked building is seen", () => {
  const sight = new Sight(new World());
  test("from its own view, but for the named few; what isn't baked is today's view", T, () => {
    const baked = new Set(bakedViews());
    const hidden: string[] = [];
    const unclear: string[] = [];
    const moved: string[] = [];
    for (const b of pickable()) {
      const s = shapeOf(b.id);
      const now = viewFor(b.id, b.p, s);
      const shown = sight.shows(b.id, now);
      if (!shown.points) hidden.push(b.id);
      if (!clear(shown)) unclear.push(b.id);
      if (!baked.has(b.id) && JSON.stringify(now) !== JSON.stringify(todayView(b.p, s))) moved.push(b.id);
    }
    expect(hidden).toEqual([]);
    expect(unclear.sort()).toEqual((REPORT.hard as { id: string }[]).map((h) => h.id).sort());
    expect(moved).toEqual([]);
  });
  test("the views that the browser showed to be of leaves, bark and the dark are not clear (planted)", T, () => {
    const old = Object.entries(R60.views as Record<string, number[]>);
    expect(old).toHaveLength(32);
    const passed = old.filter(([id, v]) => clear(sight.shows(id, { e: v.slice(0, 3) as V3, a: v.slice(3) as V3 }, THIN)));
    expect(passed.map(([id]) => id).filter((id) => id !== "heart")).toEqual([]);
  });
  test("the Still Heart's hall is turned to those who look in: one sees its floor from above and its wall from the front", T, () => {
    const { p } = shapeOf("heart")!;
    const { who } = pickable().find((b) => b.id === "heart")!;
    const y = p[1];
    // the kerb that an open building is cut from (rooms/index.ts): what lies lower stays and would hang beside the open hall
    const kerb = insideOf("heart")!.round.foot + 0.05;
    for (const z of [25, 30, 35]) {
      const floor = y + 8 - sight.hit([p[0] + 2, y + 8, p[2] + z], [0, -1, 0], 20, who).own;
      expect(floor).toBeGreaterThan(kerb + 0.1);
      expect(floor).toBeLessThan(y + 1.2);
    }
    for (const x of [-6, 6]) for (const h of [3, 8]) expect(sight.hit([p[0] + x, y + h, p[2] + 33], [0, 0, -1], 40, who).own).toBeLessThan(25);
  });
});
