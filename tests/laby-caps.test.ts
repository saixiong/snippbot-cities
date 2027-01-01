/** Labyrinth's great caps are places themselves: on the ground of one, one is pressing it (src/laby/caps.ts). */
import { describe, expect, it } from "vitest";
import { greatCapAt } from "../src/laby/caps";
import { GREAT_CAPS } from "../src/laby/plan";
import { capTop } from "../src/laby/net";

describe("on which great cap a point lies", () => {
  it.each(GREAT_CAPS.map((c) => [c.id, c] as const))("%s: on its top, out to near its rim; not over, beside or far under it", (id, c) => {
    for (const [far, a] of [[0, 0], [0.4, 1], [0.8, 3], [0.95, 5]]) {
      const d = c.r * far;
      const y = capTop(c, d, a);
      const [x, z] = [c.x + Math.sin(a) * d, c.z + Math.cos(a) * d];
      expect(greatCapAt([x, y, z])).toBe(id);
      expect(greatCapAt([x, y + 5, z])).not.toBe(id);
    }
    expect(greatCapAt([c.x + c.r * 1.2, c.y, c.z])).not.toBe(id);
    expect(greatCapAt([c.x, c.y - c.r - 5, c.z])).not.toBe(id);
  });
});
