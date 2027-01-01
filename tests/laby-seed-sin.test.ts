import { expect, it } from "vitest";
import { seedSin } from "../src/laby/seed-sin";
import { dice } from "../src/laby/base";

it("keeps exact seed values at the cross-engine rounding cases", () => {
  expect(seedSin(431.12999999999994)).toBe(-0.6682146725852002);
  expect(seedSin(4206)).toBe(0.5584890241955243);
  expect(seedSin(-4206)).toBe(-0.5584890241955243);
  expect(Math.floor(dice(143 * 7 + 133.1117008034198) * 4)).toBe(3);
});

it("tracks sine through the city's seed range and near quadrant boundaries", () => {
  let max = 0;
  for (let i = -25000; i <= 25000; i++) {
    for (const angle of [i * 613.7, i * (Math.PI / 2), i * 0.001]) {
      max = Math.max(max, Math.abs(seedSin(angle) - Math.sin(angle)));
    }
  }
  expect(max).toBeLessThan(1e-15);
});
