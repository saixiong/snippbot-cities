import { expect, it } from "vitest";
import { city, NOW, walkersAt } from "./sky-life-city";
import { walkerOf, whyNot } from "../src/sky/folk/errands";
import { outAt } from "../src/sky/stroll";

it("sends the books' people out on ways", () => {
  let t = performance.now();
  city();
  const built = performance.now() - t;
  t = performance.now();
  const { all, lost, day, flyers, grounded, groups } = walkersAt(12);
  const sent = performance.now() - t;
  t = performance.now();
  walkersAt(12, "clear", [], true);
  console.log(`sent out in ${sent.toFixed(0)} ms, fairies spaced in ${(performance.now() - t).toFixed(0)} ms`);
  const doings: Record<string, number> = {};
  for (const g of groups) doings[g.doing] = (doings[g.doing] ?? 0) + 1;
  console.log(`together: ${groups.length} groups ${JSON.stringify(doings)}`);
  const planned = performance.now() - t;
  const kinds: Record<string, number> = {};
  for (const w of [...all, ...flyers]) kinds[w.kind] = (kinds[w.kind] ?? 0) + 1;
  t = performance.now();
  for (let i = 0; i < 20; i++) for (const w of [...all, ...flyers]) outAt(w, i * 3.1);
  const each = (performance.now() - t) / 20;
  console.log(
    `built ${built.toFixed(0)} ms; ${day.out.length} out, ${all.length} on foot, ${lost} without a way, ${flyers.length} flying, ${grounded} without a flight, planned in ${planned.toFixed(0)} ms; outAt for all ${each.toFixed(2)} ms\n${JSON.stringify(kinds)}`,
  );
  console.log(all.slice(0, 12).map((w) => outAt(w, 40).say()).join("\n"));
  const why: Record<string, number> = {};
  const { ways } = city();
  day.out.forEach((o, n) => {
    if (o[4] === "fairy" || walkerOf(ways, o, day, NOW(12), n)) return;
    const w = whyNot(ways, o).replace(/ \S+-\S+/g, " X");
    why[w] = (why[w] ?? 0) + 1;
  });
  console.log(JSON.stringify(why, null, 1));
  expect(all.length).toBeGreaterThan(100);
}, 600_000);
