// What crosses what in the Labyrinth: flumes and roads, roads and the hats of the great caps, falls and the hats below
// them, the crown's boughs and the cups (31 Dec 2026: 80 flumes hung at body height over a road, 14 vines led through a
// hat, two falls went down through one, 46 boughs grew out of a cup).
import { describe, expect, it } from "vitest";
import { nearest, type V3 } from "../src/laby/base";
import { overRoads, RUNS, type Run } from "../src/laby/glim";
import { capTop, inFlesh, WAYS, waysNear, type Way } from "../src/laby/net";
import { GREAT_CAPS, LIMBS } from "../src/laby/plan";
import { crownBough, CROWN_BOUGHS, inACup } from "../src/laby/tree";

const flumes = RUNS.filter((r) => r.kind === "channel" && r.on.startsWith("flume"));
/** The flumes that hang where somebody on a road would walk into them (their ends lie on the wood, as they must). */
const inTheFace = (runs: readonly Run[]) =>
  runs.filter((r) =>
    r.pts.some((p, i) => {
      const end = Math.min(Math.hypot(p[0] - r.pts[0][0], p[2] - r.pts[0][2]), Math.hypot(p[0] - r.pts[r.pts.length - 1][0], p[2] - r.pts[r.pts.length - 1][2]));
      if (!i || end < 3) return false;
      return waysNear(p[0], p[2], 7).some((w) => {
        const q = nearest(w.pts, p, true);
        return q.off < Math.min(...w.w) / 2 && p[1] - q.p[1] > 0.3 && p[1] - q.p[1] < 2;
      });
    }),
  );
const vines = (list: readonly Pick<Way, "id" | "form" | "on" | "pts">[]) => list.filter((w) => w.form === "span" && w.on === null && inFlesh(w.pts) > 1).map((w) => w.id);
/** Falls through the hat of a cap that is neither where they begin nor where they end. */
const through = (runs: readonly Pick<Run, "id" | "kind" | "on" | "pts">[]) =>
  runs
    .filter((r) => r.kind === "fall" && r.on === "air")
    .filter((r) =>
      GREAT_CAPS.some((c) =>
        r.pts.slice(1, -1).some((p) => {
          const d = Math.hypot(p[0] - c.x, p[2] - c.z);
          return d < c.r * 0.95 && p[1] < capTop(c, d, Math.atan2(p[0] - c.x, p[2] - c.z)) - 1.5 && p[1] > c.y - c.r * 0.33 * (1 - (d / c.r) ** 2);
        }),
      ),
    )
    .map((r) => r.id);

describe("what crosses what", () => {
  it("flumes hang over the heads on the roads or under their wood", () => {
    expect(flumes.length).toBeGreaterThan(150);
    // where three roads and two trunks stand close there is no way past them all
    expect(inTheFace(flumes).length).toBeLessThanOrEqual(30);
  });
  it("a line through a road is led over it or under it", () => {
    const roads = WAYS.filter((x) => x.form === "span" && x.on === null && x.long > 20).slice(0, 80);
    const [before, after] = [0, 1].map((led) =>
      roads.filter((w) => {
        const m = w.pts[w.pts.length >> 1];
        const [a, b] = [w.pts[0], w.pts[w.pts.length - 1]];
        const l = Math.hypot(b[0] - a[0], b[2] - a[2]);
        const line = Array.from({ length: 21 }, (_, i): V3 => [m[0] + ((b[2] - a[2]) / l) * (i - 10) * 1.6, m[1] + 1.2 - (i - 10) * 0.3, m[2] - ((b[0] - a[0]) / l) * (i - 10) * 1.6]);
        return (led ? overRoads(line) : line).some((p) => {
          const q = nearest(w.pts, p, true);
          return q.off < Math.min(...w.w) / 2 && p[1] - q.p[1] > -0.8 && p[1] - q.p[1] < 2.2;
        });
      }).length,
    );
    expect(before).toBe(roads.length);
    expect(after).toBeLessThan(roads.length * 0.05);
  });
  it("no vine leads through the hat of a great cap", () => {
    expect(vines(WAYS)).toEqual([]);
    const c = GREAT_CAPS[3];
    const y = c.y - 1;
    expect(vines([{ id: 1, form: "span", on: null, pts: [[c.x - c.r, y, c.z], [c.x, y, c.z], [c.x + c.r, y, c.z]] }])).toEqual([1]);
  });
  it("no fall goes down through a hat on its way to another", () => {
    expect(through(RUNS)).toEqual([]);
    const c = GREAT_CAPS[3];
    const pts = Array.from({ length: 12 }, (_, i): V3 => [c.x + c.r * 0.5, c.y + 16 - i * 3, c.z]);
    expect(through([{ id: "planted", kind: "fall", on: "air", pts }])).toEqual(["planted"]);
  });
  it("no bough of the crown grows out of a cup", () => {
    const boughs = LIMBS.flatMap((l, k) => Array.from({ length: CROWN_BOUGHS }, (_, i) => crownBough(l.pts, l.half, k, i))).filter((b) => b !== null);
    expect(boughs.length).toBeGreaterThan(130);
    expect(boughs.filter((b) => inACup(b!.line)).length).toBe(0);
    expect(inACup([LIMBS[0].pts[0], RUNS.find((r) => r.from.startsWith("cup-"))!.pts[0]])).toBe(true);
  });
});
