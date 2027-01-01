/**
 * `npx vite-node dev/laby-views.ts`: bakes src/laby/page/views.json: for every home and place the page can pick
 * that today's rule doesn't show clearly (dev/laby-views-sight.ts), the nearest view that does; and views-report.json: the
 * ones not clear before, with what each showed, and those that have no clear view at all, with the best there is. Run again
 * when the city changes; tests/laby-views.test.ts fails until then. It takes about a minute.
 */
import { writeFileSync } from "node:fs";
import { clear, nearestClear, pickable, Sight } from "./laby-views-sight";
import { todayView } from "../src/laby/page/views";
import { shapeOf } from "../src/laby/shape";
import { World } from "../src/laby/world";

const t0 = performance.now();
const sight = new Sight(new World());
const views: Record<string, number[]> = {};
const before: { id: string; fine: number }[] = [];
const hard: { id: string; fine: number }[] = [];
for (const b of pickable()) {
  const today = sight.shows(b.id, todayView(b.p, shapeOf(b.id)));
  if (clear(today)) continue;
  before.push({ id: b.id, fine: today.fine });
  const best = nearestClear(sight, b.id, b.p);
  // in full: a view at the edge of clear, rounded, may not be clear any more
  if (best.tried) views[b.id] = [...best.view.e, ...best.view.a];
  if (!clear(best.shown)) hard.push({ id: b.id, fine: best.shown.fine });
  console.log(b.id, shapeOf(b.id)?.form, "shows", today.fine, "->", best.shown.fine, best.shown.need ? `with ${best.shown.open} windows and doors` : "", "after", best.tried, clear(best.shown) ? "" : "NOT CLEAR");
}
const dir = new URL("../src/laby/page/", import.meta.url);
writeFileSync(new URL("views.json", dir), `${JSON.stringify(views)}\n`);
writeFileSync(new URL("views-report.json", dir), `${JSON.stringify({ before, hard }, null, 1)}\n`);
console.log(JSON.stringify({ seconds: Math.round((performance.now() - t0) / 1000), notClearBefore: before.length, baked: Object.keys(views).length, noClearView: hard }));
process.exit(0);
