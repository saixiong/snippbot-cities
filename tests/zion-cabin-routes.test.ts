import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { HOMES } from "../src/zion/homes";
import { decode, errandsKey } from "../src/zion/life/bake";
import type { Walk } from "../src/zion/life/errands";

it("starts and ends each relocated cabin's errands at the new deck attachment", () => {
  const read = (file: string) => JSON.parse(readFileSync(join(__dirname, "../src/zion/life", file), "utf8"));
  const meta = read("baked-life.json");
  const big = read("baked-errands.json");
  expect(big.key).toBe(errandsKey());
  expect(meta.key).toBe(big.key);
  const { errands } = decode({ ...meta, ...big });
  const cabins = HOMES.filter((h) => h.seedSill);
  expect(cabins).toHaveLength(4);
  for (const h of cabins) {
    const routes = errands.filter((e) => e.home === h.id);
    expect(routes.length, h.id).toBeGreaterThan(0);
    for (const e of routes) {
      const walks = e.steps.filter((s): s is Walk => s.kind === "walk");
      expect(walks.length, e.id).toBeGreaterThan(0);
      const last = walks[walks.length - 1].pts;
      // The deck supplies the walking height. Compare the horizontal position at both ends.
      for (const [x, , z] of [walks[0].pts[0], last[last.length - 1]]) {
        expect(Math.hypot(x - h.sill[0], z - h.sill[2]), e.id).toBeLessThan(0.001);
      }
    }
  }
});
