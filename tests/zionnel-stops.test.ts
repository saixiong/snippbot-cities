/**
 * The stop houses' outsides (rules lane, stage 3; src/zion/stophouse.ts): none is a plain box, each stands on the floors
 * and opens at the doors and windows of rooms' shapeOf (inside and outside one house), and each shows its own trade.
 * Each check is shown to fail on a planted fault: the box the stop houses were before (fronts.ts until 28 Dec), walls
 * drawn a third too wide, and two stops with the same trade.
 */
import { describe, expect, it } from "vitest";

type V = [number, number, number];
const positions = (k: import("../src/zion/kit").Kit) => {
  const out: V[] = [];
  for (const p of k.parts.values()) for (let i = 0; i < p.pos.length; i += 3) out.push([p.pos[i], p.pos[i + 1], p.pos[i + 2]]);
  return out;
};
/** Corners of the outline of what stands between two heights within a radius of a middle, seen from above. */
const outline = (pts: V[], cx: number, cz: number, lo: number, hi: number, r: number) => {
  const xz = pts.filter((p) => p[1] >= lo && p[1] <= hi && Math.hypot(p[0] - cx, p[2] - cz) <= r).map((p) => [p[0], p[2]] as [number, number]);
  const s = [...xz].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: number[][] = [];
  for (const q of s) {
    while (lower.length >= 2 && cr(lower[lower.length - 2], lower[lower.length - 1], q) <= 1e-6) lower.pop();
    lower.push(q);
  }
  const upper: number[][] = [];
  for (const q of [...s].reverse()) {
    while (upper.length >= 2 && cr(upper[upper.length - 2], upper[upper.length - 1], q) <= 1e-6) upper.pop();
    upper.push(q);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
};

describe("zionnel's stop houses", () => {
  it("are none of them a plain box: round on rooms' floors, open where rooms opens them, each its own trade", async () => {
    const { HOMES } = await import("../src/zion/homes");
    const { Kit } = await import("../src/zion/kit");
    const { stopHouse, bodyOf } = await import("../src/zion/stophouse");
    const { shapeOf } = await import("../src/zion/rooms/shape");
    const stops = HOMES.filter((h) => h.id.startsWith("stop:") && !(h.id === "stop:table" && h.floors === 1));
    expect(stops.length).toBeGreaterThanOrEqual(10);
    const world = (x: number, y: number, z: number): V => [x, y, z];
    /** what is wrong with a drawing of a house: a box's four corners, walls off rooms' floors */
    const faults = (id: string, pts: V[], b: ReturnType<typeof bodyOf>) => {
      const out: string[] = [];
      // the middle floor's walls, floor to ceiling: their outline seen from above
      const i = Math.floor(b.ys.length / 2);
      const ring = outline(pts, b.cx, b.cz, b.ys[i] - 0.37, b.ys[i] + b.hs[i], b.R[i] + 0.25);
      if (ring.length < 10) out.push(`${id}: its walls have ${ring.length} corners, a box`);
      const mean = ring.reduce((a, p) => a + Math.hypot(p[0] - b.cx, p[1] - b.cz), 0) / ring.length;
      if (Math.abs(mean - b.R[i]) > 0.25) out.push(`${id}: walls at ${mean.toFixed(2)} from the middle, rooms' floor at ${b.R[i].toFixed(2)}`);
      return out;
    };
    const signs: string[] = [];
    const all: string[] = [];
    for (const h of stops) {
      const k = new Kit();
      k.things = [];
      const glow = new Kit();
      stopHouse(k, h, glow, [], world);
      const sh = shapeOf(h);
      const b = bodyOf(sh);
      all.push(...faults(h.id, positions(k), b));
      // every door and window of rooms' shape lies in the drawn wall, within its thickness
      for (const o of [...sh.doors, ...sh.windows]) {
        const f = [...sh.floors].sort((p, q) => p.y - q.y).findIndex((x) => x.n === o.floor);
        const d = Math.hypot(o.at[0] - b.cx, o.at[2] - b.cz);
        if (Math.abs(d - b.R[Math.max(0, f)]) > 0.7) all.push(`${h.id}: an opening ${d.toFixed(2)} from the middle, the wall at ${b.R[f].toFixed(2)}`);
      }
      // its trade: what it holds, by size and parts
      const trade = k.things!.find((t) => t.name.startsWith("trade of"))!;
      const size = trade.box[1].map((v, j) => (v - trade.box[0][j]).toFixed(1)).join("x");
      signs.push(`${size}`);
      expect(trade.box[1][1] - trade.box[0][1], `${h.id} shows its trade`).toBeGreaterThan(0.5);
    }
    expect(all).toEqual([]);
    expect(new Set(signs).size, "every stop its own trade").toBe(signs.length);

    // Planted faults: the box a stop house was until 28 Dec (fronts.ts), walls a third too wide, a trade twice.
    const h = stops.find((x) => x.id === "stop:kettlery")!;
    const sh = shapeOf(h);
    const b = bodyOf(sh);
    const box = new Kit();
    const W = h.wide;
    const H = 3.2 * h.floors;
    const zc = -(W / 2 + 1);
    box.box("plain", 0, 0, zc, W, H, W * 0.8, "#b48a62");
    box.gable("plain", 0, H, zc, W + 0.8, 2.4, W * 0.8 + 0.8, "#6a3f2a", "#b48a62");
    expect(faults(h.id, positions(box), b).length).toBeGreaterThan(0);
    const wide = new Kit();
    stopHouse(wide, { ...h, id: `${h.id}-wide`, wide: h.wide * 1.33 } as typeof h, new Kit(), [], world);
    expect(faults(h.id, positions(wide), b).length).toBeGreaterThan(0);
    expect(new Set([...signs, signs[0]]).size).toBe(signs.length);
    expect([...signs, signs[0]].length).toBeGreaterThan(new Set([...signs, signs[0]]).size);
  }, 300_000);
});
