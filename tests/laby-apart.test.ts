/**
 * People in Labyrinth stand beside each other, not inside: once 138 of those standing at ten in the morning, one in
 * three, shared their place with somebody. A few remain where a group is larger than the stretch of road it has, and
 * where walkers stop on a narrow way for the Kindling.
 */
import { expect, test } from "vitest";
import { PEOPLE } from "../src/laby/life/folk";
import { whereAt } from "../src/laby/life/day";

test.each([8.5, 10, 13, 16, 19.02, 21.5])("at %s, of those who stand somewhere at most three in a hundred touch another", { timeout: 180_000 }, (h) => {
  const all = PEOPLE.flatMap((p) => {
    const w = whereAt(p, h);
    return w && !w.moving ? [{ id: p.id, p: [...w.p], site: w.leg.site.id }] : [];
  });
  const near = all.filter((a) => all.some((b) => b.id !== a.id && Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]) < 0.35));
  const by: Record<string, number> = {};
  for (const x of near) by[x.site] = (by[x.site] ?? 0) + 1;
  console.log(`${h}: ${all.length} stand, ${near.length} touch another ${JSON.stringify(by)}`);
  expect(all.length).toBeGreaterThan(50);
  expect(near.length / all.length).toBeLessThanOrEqual(0.03);
});
