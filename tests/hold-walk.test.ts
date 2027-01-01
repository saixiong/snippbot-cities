import { describe, expect, it } from "vitest";
import { GATES, LOTS, RAMP_LINES, RAMPS } from "../src/hold/plan";
import { SPOTS } from "../src/hold/land";
import { DOORS, NODES, REACHED, STEPS } from "../src/hold/ways";
import { type Solid, solidCity, stepWrong } from "./hold-solid";

/** Links with no ground under a foot, or with something in the way of a body. */
const wrong = (city: Solid, nodes = NODES) =>
  nodes.flatMap((a) => (REACHED.has(a.id) ? a.to.filter((t) => t.id > a.id).flatMap((t) => stepWrong(city, a.p, nodes[t.id].p, STEPS.get(`${a.id}-${t.id}`)) ?? []) : []));
describe("walking in Northhold", () => {
  it("reaches every gate, every place and nearly every door from the main gate", () => {
    for (const s of SPOTS) if (s.room) expect(NODES.some((n) => REACHED.has(n.id) && n.tier === s.tier && Math.hypot(n.p[0] - s.x, n.p[2] - s.z) < s.room), s.id).toBe(true);
    expect(NODES.filter((n) => n.kind === "gate" && !REACHED.has(n.id))).toEqual([]);
    expect(GATES.length).toBe(12);
    // Every ramp and every stair can be entered from its own street, not only from above.
    for (const r of RAMPS) {
      const [x, z] = [RAMP_LINES.get(r.id)![0].p[0], RAMP_LINES.get(r.id)![0].p[2]];
      expect(NODES.some((n) => n.kind === r.kind && n.tier === r.tier && Math.hypot(n.p[0] - x, n.p[2] - z) < 3 && n.to.some((t) => NODES[t.id].kind !== r.kind)), r.id).toBe(true);
    }
    expect(LOTS.filter((l) => !DOORS.some((d) => d.lot === l)).length).toBeLessThan(8);
  });
  it("has something under every step and nothing in the way", () => {
    const city = solidCity();
    expect(wrong(city)).toEqual([]);
    expect(DOORS.flatMap((d) => stepWrong(city, d.p, NODES[d.node].p) ?? [])).toEqual([]);
    // Planted: somebody a storey up, and a way straight through a house.
    const up = NODES.map((n) => (n.id === 40 ? { ...n, p: [n.p[0], n.p[1] + 1.6, n.p[2]] as [number, number, number] } : n));
    expect(wrong(city, up).length).toBeGreaterThan(0);
    const l = LOTS[10];
    expect(stepWrong(city, [l.x - l.w, DOORS[10].p[1], l.z], [l.x + l.w, DOORS[10].p[1], l.z])).not.toBeNull();
  }, 120000);
});
