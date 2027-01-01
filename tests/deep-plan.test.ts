import { describe, expect, it } from "vitest";
import { overlap, reach } from "../src/deep/base";
import { hotRuns, NODES, PORTS, RUNS, shares, TROUGHS } from "../src/deep/lava";
import { stuffs, weather } from "../src/deep/stuff";
import { Flow, wheels } from "../src/deep/works";
import {
  BRIDGES,
  CLIFFS,
  footOf,
  along,
  LANDMARKS,
  LOTS,
  onLanes,
  onRings,
} from "../src/deep/plan";
import { BED, FALL_TOP, from, ground, SPOTS, FOLKS } from "../src/deep/stone";

const gap = (a: readonly number[], b: readonly number[]) =>
  Math.hypot(...a.map((v, i) => v - b[i]));
const first = (id: string) => RUNS.find((r) => r.id === id)!.pts;
/** How far a point is from a run, anywhere along it. */
const off = (a: readonly number[], pts: (typeof RUNS)[number]["pts"]) =>
  Math.min(
    ...pts.map((p, i) => {
      const n = pts[i + 1] ?? p;
      const l = gap(p, n) || 1;
      const on = a.reduce((s, v, k) => s + (v - p[k]) * (n[k] - p[k]), 0);
      const t = Math.max(0, Math.min(1, on / l ** 2));
      return gap(
        a,
        p.map((v, k) => v + (n[k] - v) * t),
      );
    }),
  );
/** As near as two ends have to be to pass for one stream: the thinnest waste is wider. */
const JOIN = 0.05;
/**
 * Follows the lava in space. A run begins on one that leads to where it comes from, or beside its sisters out of the
 * same place; it ends where one begins that goes on from there. Whatever only lies near by doesn't count.
 */
const walk = (runs: typeof RUNS) => {
  const loose: string[] = [];
  for (const r of runs) {
    const [a, b] = [r.pts[0], r.pts[r.pts.length - 1]];
    if (r.id === "the fall") {
      if (a[1] < FALL_TOP || b[1] > BED) loose.push("the fall");
      continue;
    }
    if (
      !runs.some(
        (q) =>
          q !== r &&
          (q.to === r.from || q.from === r.from) &&
          off(a, q.pts) < JOIN,
      )
    )
      loose.push(`${r.id} begins nowhere`);
    if (
      r.to === "bed"
        ? b[1] > BED + 0.01
        : !runs.some((q) => q !== r && q.from === r.to && off(b, q.pts) < JOIN)
    )
      loose.push(`${r.id} ends nowhere`);
  }
  return loose;
};
describe("the lava", () => {
  it("goes without a gap from the fall through every machine to the bed", () => {
    expect(walk(RUNS)).toEqual([]);
  });
  it("is seen to have a gap when one is made", () => {
    const cut = RUNS.map((r) =>
      r.id === "smelter to cutter" ? { ...r, pts: r.pts.slice(0, -3) } : r,
    );
    expect(walk(cut).length).toBeGreaterThan(0);
    expect(
      walk(RUNS.filter((r) => r.id !== "in lungs")).length,
    ).toBeGreaterThan(0);
  });
  it("never runs uphill", () => {
    for (const r of RUNS)
      for (let i = 1; i < r.pts.length; i++)
        expect(r.pts[i][1], `${r.id} ${i}`).toBeLessThanOrEqual(
          r.pts[i - 1][1] + 1e-6,
        );
  });
  it("runs through all sixteen machines that need it, over people's heads", () => {
    for (const s of SPOTS.filter((q) => q.hot))
      expect(
        RUNS.some((r) => r.of === s.id),
        s.id,
      ).toBe(true);
    for (const r of TROUGHS)
      for (const [x, y, z] of r.pts)
        if (Math.abs(from(x, z).out - 0.5) < 0.47)
          expect(y - ground(x, z), r.id).toBeGreaterThan(2);
    expect(first("the fall")[0][1]).toBe(FALL_TOP);
    expect(Object.keys(PORTS).length).toBeGreaterThan(13);
  });
  it("goes dark behind a wheel that stands still, and only there", () => {
    const all = hotRuns();
    expect(all.size).toBe(RUNS.length);
    const less = hotRuns(new Set(["dipper-left"]));
    expect(less.has("in boiler")).toBe(false);
    expect(less.has("in lifts")).toBe(true);
    expect(less.has("in engine")).toBe(true);
    expect(hotRuns(new Set(["lip"])).has("in engine")).toBe(false);
  });
  it("carries less when it is choked or nobody shares it out", () => {
    const less = shares(new Set(["highpot"]), true);
    expect(less.get("the fall")).toBe(1);
    expect(less.get("in boiler")).toBeCloseTo(0.6);
    expect(less.get("in engine")).toBeCloseTo(0.33);
    expect(shares().get("in engine")).toBe(1);
  });
  it("turns its wheel: each stands still by itself when its own lava stops", () => {
    const all = wheels(stuffs(weather()));
    const turn = (n: number) => all[n].group.children[0].rotation.z;
    for (const m of all) m.move(0, 1, [0, 1]);
    expect(turn(0)).toBe(0);
    expect(Math.abs(turn(1))).toBeGreaterThan(0.1);
    // The ring in the hole hangs on both, and goes at half its pace.
    const ring = () => all[2].group.children[0].rotation.y;
    const half = ring();
    for (const m of all) m.move(0, 1, [0, 0]);
    expect(ring()).toBe(half);
    for (const m of all) m.move(0, 1, [1, 1]);
    expect(ring() - half).toBeCloseTo(half * 2);
  });
  it("names what every run comes from and goes to", () => {
    const ids = new Set(NODES.map((n) => n.id));
    for (const r of RUNS)
      for (const id of [r.from, r.to])
        expect(ids.has(id), `${r.id}: ${id}`).toBe(true);
  });
});

describe("the plan", () => {
  it("is as big as the first city", () => {
    const all = LOTS.length + LANDMARKS.length + CLIFFS.length + SPOTS.length;
    expect(all).toBeGreaterThanOrEqual(760);
    expect(all).toBeLessThanOrEqual(790);
    expect(BRIDGES.length).toBeGreaterThanOrEqual(30);
    expect(BRIDGES.length).toBeLessThanOrEqual(40);
    for (const f of FOLKS)
      expect(LOTS.filter((l) => l.folk === f).length, f).toBeGreaterThan(90);
  });
  it("has no two buildings in one place, and none on a street", () => {
    const all = [...LOTS, ...LANDMARKS];
    for (const [i, a] of all.entries()) {
      expect(Math.max(onRings(a), onLanes(a)), `${i} on a street`).toBeLessThan(
        0.03,
      );
      for (const b of all.slice(i + 1))
        if (Math.hypot(a.x - b.x, a.z - b.z) < 14)
          expect(overlap(a, b), `${i}`).toBeLessThan(0.03);
      for (const s of SPOTS)
        if (s.room && s.id !== "dangle")
          expect(reach(a, s.x, s.z), `${i} in ${s.id}`).toBeGreaterThan(
            s.room - 0.6,
          );
      expect(Number.isFinite(footOf(a))).toBe(true);
    }
  });
  it("has bridges that don't cross each other", () => {
    for (const [i, a] of BRIDGES.entries())
      for (const b of BRIDGES.slice(i + 1))
        for (let t = 0; t <= 1; t += 0.05)
          for (let u = 0; u <= 1; u += 0.05)
            expect(
              gap(along(a, t), along(b, u)),
              `${a.n} and ${b.n}`,
            ).toBeGreaterThan((a.wide + b.wide) / 2);
  });
});

describe("what the lava lights", () => {
  it("nobody shares it out, and it is thin only beyond the pot", () => {
    const much = shares(new Set(["highpot"]));
    expect(much.get("fall to lip")).toBe(1);
    expect(much.get("lip to highpot")).toBe(1);
    expect(much.get("highpot to hammers")).toBeCloseTo(0.55);
  });
  it("each lit pit has a run of its own to be lit by", () => {
    const ids = new Set(RUNS.map((r) => r.id));
    for (const s of SPOTS)
      if (s.hot) expect(ids.has(`in ${s.id}`), s.id).toBe(true);
    for (const l of LOTS)
      if (l.tap) expect(ids.has(`tap ${l.tap}`), l.tap).toBe(true);
  });
  it("a change goes along with the lava, and is there at once when asked", () => {
    const flow = new Flow(weather());
    flow.set(shares(new Set(["lip"])));
    flow.move(0.1);
    flow.move(0.1);
    flow.move(0.1);
    expect(flow.heat("fall to lip")).toBeLessThan(0.7);
    expect(flow.heat("engine to sluice")).toBe(1);
    flow.move(0);
    expect(flow.heat("engine to sluice")).toBe(0);
  });
});
