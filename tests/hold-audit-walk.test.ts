/**
 * Audit (lane audit): feet on the ground, measured finer than `hold-walk` does. `stepWrong` looks every 0.4 along a link;
 * a step edge or a gap shorter than that slips between two looks. Here every 0.1, against the same solid city, with the
 * same height a walker has (`climb` where a link holds one step).
 */
import { describe, expect, it } from "vitest";
import type { P3 } from "../src/hold/base";
import { climb, NODES, REACHED, STEPS } from "../src/hold/ways";
import { type Solid, solidCity } from "./hold-solid";

/** The farthest a walker's feet are from what is under them along a link, looking every `every`. */
export const worstGap = (city: Solid, a: P3, b: P3, step: number | undefined, every = 0.1): number => {
  const long = Math.hypot(b[0] - a[0], b[2] - a[2]);
  const n = Math.max(1, Math.ceil(long / every));
  let worst = 0;
  for (let i = 0; i <= n; i++) {
    const [x, y0, z] = [0, 1, 2].map((j) => a[j] + ((b[j] - a[j]) * i) / n);
    const y = step === undefined ? y0 : climb(a[1], b[1], step, i / n);
    const g = city.under(x, z, y + 0.5, y - 1);
    worst = Math.max(worst, g ? Math.abs(g.y - y) : 1.5);
  }
  return worst;
};
const links = () =>
  NODES.flatMap((a) =>
    REACHED.has(a.id) ? a.to.filter((t) => t.id > a.id).map((t) => ({ a, b: NODES[t.id], step: STEPS.get(`${a.id}-${t.id}`) })) : [],
  );

describe("audit: feet on the ground, every 0.1", () => {
  const city = solidCity();
  const all = links();
  it("there are links", () => expect(all.length).toBeGreaterThan(10000));
  it("no link leaves the feet more than hold-walk's own 0.26 off the ground", () => {
    const bad = all
      .map((l) => ({ l, g: worstGap(city, l.a.p, l.b.p, l.step) }))
      .filter(({ g }) => g > 0.26)
      .map(({ l, g }) => `${l.a.kind}-${l.b.kind} ${l.a.id}-${l.b.id} at ${l.a.p.map((v) => v.toFixed(1)).join(",")}: ${g.toFixed(2)}`);
    expect(bad.length, bad.slice(0, 25).join("\n")).toBe(0);
  }, 300000);
  it("on stairs the feet are on the steps, not a slope through them", () => {
    const stairs = all.filter((l) => l.a.kind === "stair" && l.b.kind === "stair").map((l) => worstGap(city, l.a.p, l.b.p, l.step));
    expect(stairs.length).toBeGreaterThan(50);
    const sorted = [...stairs].sort((p, q) => p - q);
    const median = sorted[sorted.length >> 1];
    expect(median, `stair links ${stairs.length}, over 0.15: ${stairs.filter((g) => g > 0.15).length}`).toBeLessThan(0.12);
  }, 300000);
  it("planted: a link lifted half a unit off the street is seen, the street itself is not", () => {
    const l = all.find((q) => q.a.kind === "street" && q.b.kind === "street" && worstGap(city, q.a.p, q.b.p, q.step) < 0.05)!;
    expect(worstGap(city, l.a.p, l.b.p, l.step)).toBeLessThan(0.26);
    const up = (p: P3): P3 => [p[0], p[1] + 0.5, p[2]];
    expect(worstGap(city, up(l.a.p), up(l.b.p), l.step)).toBeGreaterThan(0.26);
  });
});
