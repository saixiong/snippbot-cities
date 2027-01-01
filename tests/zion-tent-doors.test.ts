import { expect, it } from "vitest";
import { fronts } from "../src/zion/fronts";
import { HOMES } from "../src/zion/homes";
import { homeView, opened } from "../src/zion/clearview";
import { viewOf } from "../src/zion/rooms/move";
import { shapeOf } from "../src/zion/rooms/shape";
import { Kit } from "../src/zion/kit";

it("draws all four door corners outside the peaked tent cloth, behind the sill", () => {
  const tents = HOMES.filter((h) => h.build === "tent" && !h.place && h.id.startsWith("home:"));
  expect(tents.some((h) => h.id === "home:table-161/2/f1")).toBe(true);
  for (const h of tents) {
    const sh = shapeOf(h);
    const view = homeView(h, sh, viewOf(sh, "exterior"));
    if (h.id === "home:broken-83/3/f0" || h.id === "home:broken-83/5/f1") expect(opened(sh)).toBe(true);
    if (!opened(sh)) expect(Math.cos(view.yaw - h.face), h.id).toBeGreaterThan(0.75);
    const k = new Kit();
    fronts(k, new Kit(), [], [{ ...h, sill: [0, 0, 0], face: 0 }]);
    const pos = k.parts.get("plain")!.pos;
    const corners = new Set<string>();
    // The widest ring sits 0.8 behind the sill. Sample the actual door face.
    for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i],
        y = pos[i + 1],
        z = pos[i + 2];
      if (Math.abs(Math.abs(x) - 0.45) < 0.001 && (y === 0 || Math.abs(y - 1.6) < 0.001) && z > -0.8 && z <= 0)
        corners.add([Math.sign(x), Math.round(y)].join());
    }
    expect(corners.size, h.id).toBe(4);
  }
});
