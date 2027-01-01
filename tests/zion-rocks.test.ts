/**
 * The towers are stacks, not columns (USER_DIRECTION_ROCKS.md, "how to judge it"). Each check is run on the towers as
 * they were before (one body from `shape`) and must fail there, and on the stacks, where it must hold.
 */
import { describe, expect, it } from "vitest";
import { dice } from "../src/zion/base";
import { corners, flatFaces, inOut, likeness, mirrored, offsets, outOfRound } from "../src/zion/measure";
import { offWeight, RECIPES, stack } from "../src/zion/stack";
import { shape, type Body, type Family } from "../src/zion/stone";

const N = 36;
const sizes = (i: number, fam: Family) => ({
  r: fam === "needle" ? 4 + dice(i) * 5 : 15 + dice(i) * 25,
  top: 70 + dice(i + 3) * 250,
});
const OLD: Body[][] = Array.from({ length: N }, (_, i) => {
  const fam = (["drum", "drum", "drum", "table", "needle"] as const)[i % 5];
  const { r, top } = sizes(i, fam);
  return [shape(fam, 1400 + i * 0.731, 0, 0, r, top)];
});
const NOW: Body[][] = Array.from({ length: N }, (_, i) => {
  const { r, top } = sizes(i, (["drum", "drum", "drum", "table", "needle"] as const)[i % 5]);
  return stack(RECIPES[i % RECIPES.length], 1400 + i * 0.731, 0, 0, r, top).masses;
});
const mid = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];
const mean = (v: number[]) => (v.length ? v.reduce((s, x) => s + x, 0) / v.length : 0);

describe("zionnel towers", () => {
  it("go in and out along their height: waists, brows, bulges, not a column or a plain taper", () => {
    const [old, now] = [OLD.map(inOut), NOW.map(inOut)];
    expect(mid(old)).toBeLessThan(1);
    // Aprons and blocks against the foot widen the base, which this count takes off as a plain taper.
    expect(mid(now)).toBeGreaterThan(1.6);
    // A cone with a spire on it is a taper with steps, and may be one of the few that go in and out less.
    // Fins and cones with a spire are tapers with steps; three in four towers must go in and out (of the old, under half).
    expect(now.filter((v) => v > 1).length).toBeGreaterThanOrEqual(N * 0.75);
    expect(old.filter((v) => v > 1).length).toBeLessThan(N * 0.45);
  });
  it("are stacks: every tower has masses set off the middle of the one below", () => {
    const [old, now] = [OLD.map(offsets), NOW.map(offsets)];
    expect(old.every((o) => o.length === 0)).toBe(true);
    for (const o of now) expect(o.length).toBeGreaterThan(0);
    expect(mid(NOW.map((t) => offsets(t).length))).toBeGreaterThanOrEqual(2);
    const off = now.map(mean);
    expect(off.filter((v) => v >= 0.1).length).toBeGreaterThanOrEqual(N * 0.8);
  });
  it("don't look like their neighbours", () => {
    const near = (set: Body[][]) => set.map((t, i) => Math.max(likeness(t, set[(i + 1) % N]), likeness(t, set[(i + 2) % N])));
    expect(mid(near(OLD))).toBeGreaterThan(0.84);
    expect(mid(near(NOW))).toBeLessThan(0.78);
  });
  it("have plans that are not round (today's towers already had square and lobed plans, so this only guards)", () => {
    for (const t of NOW) expect(outOfRound(t)).toBeGreaterThan(0.25);
  });
  // The twelve sample towers as drawn beside the user's pictures. On the towers of commit a3cb4c24c, measured with that
  // commit's own code by dev/zion-compare.ts (27 Dec): fine mirroring median 0.58, mirroring median 0.66, flat faces at
  // most 0.31, ledges per 100 units median 8.8. Each check below fails on those numbers.
  const SAMPLES: [string, number, number][] = [
    ["castle", 22, 230], ["fin", 16, 200], ["capped", 26, 150], ["balanced", 24, 130], ["point", 22, 110], ["wedge", 22, 125],
    ["hoodoo", 24, 190], ["mushroom", 22, 140], ["wall", 24, 210], ["stubs", 24, 125], ["ball", 26, 105], ["terraced", 40, 260],
  ];
  const VIEWS = [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4];
  const SAMPLED = SAMPLES.map(([r, w, h], i) => stack(r as never, 40 + i * 17.3, 0, 0, w, h, Math.PI / 2 + 0.25).masses);
  it("have left and right sides that differ, seen from four sides, near and at the scale of whole masses", () => {
    const fine = SAMPLED.map((t) => mean(VIEWS.map((v) => mirrored(t, v, 5))));
    const coarse = SAMPLED.map((t) => mean(VIEWS.map((v) => mirrored(t, v))));
    expect(mid(fine)).toBeLessThan(0.45);
    expect(Math.max(...fine)).toBeLessThan(0.65);
    expect(mid(coarse)).toBeLessThan(0.58);
  });
  it("have flat faces with corners, and a few ledges rather than rings at every bed", () => {
    for (const t of SAMPLED) expect(flatFaces(t)).toBeGreaterThan(0.32);
    const per100 = SAMPLED.map((t, i) => mean(VIEWS.map((v) => corners(t, v).ledges)) / (SAMPLES[i][2] / 100));
    expect(mid(per100)).toBeLessThan(7.5);
  });
  it("keep the weight of what stands on each mass over where it touches", () => {
    for (const t of NOW) for (const v of offWeight(t)) expect(v).toBeLessThan(0.75);
  });
});
