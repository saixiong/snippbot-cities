import { expect, it } from "vitest";
import { fronts } from "../src/zion/fronts";
import { HOMES, type HomeSpec } from "../src/zion/homes";
import { Kit } from "../src/zion/kit";
import { toRock } from "../src/zion/plan";
import { shapeOf, toWorld } from "../src/zion/rooms/shape";
import { footing } from "../src/zion/ways";

function clearance(h: HomeSpec) {
  const outside = new Kit(),
    lamps = new Kit();
  fronts(outside, lamps, [], [h]);
  let nearest = 4;
  for (const part of [...outside.parts.values(), ...lamps.parts.values()]) {
    for (let i = 0; i < part.pos.length; i += 3) {
      nearest = Math.min(nearest, toRock([part.pos[i], part.pos[i + 1], part.pos[i + 2]], 4).off);
    }
  }
  const sh = shapeOf(h);
  for (const f of sh.floors) {
    for (const [x, z] of f.pts) {
      for (const y of [f.y, f.y + f.h]) nearest = Math.min(nearest, toRock(toWorld(sh.frame, [x, y, z]), 4).off);
    }
  }
  return nearest;
}

it("keeps hanging cabins clear of rock and attached to their original bridge", () => {
  const cabins = HOMES.filter((h) => h.build === "hung" && h.id.startsWith("home:bridge-"));
  expect(cabins).toHaveLength(271);
  for (const h of cabins) {
    expect(footing(h.sill, 1.2, 0.8)?.on, h.id).toBe(h.id.slice(5).split("/")[0]);
    expect(clearance(h), h.id).toBeGreaterThan(0);
    if (h.seedSill) expect(clearance({ ...h, sill: h.seedSill }), h.id).toBeLessThan(0);
  }
  expect(cabins.filter((h) => h.seedSill)).toHaveLength(4);
}, 120000);
