import { describe, expect, it } from "vitest";
import { PLACES } from "../src/hold/places";
import { faults, joined, speeds, type Wheel } from "../src/hold/train";

describe("machines of Northhold", () => {
  for (const [id, p] of Object.entries(PLACES))
    if (p.wheels) it(`${id}: every wheel is driven, rests, and meets the one that drives it`, () => expect(faults(p.wheels!)).toEqual([]));
  const good: Wheel[] = [
    { id: "a", at: [0, 3, 0], axis: "z", r: 2, look: "water", power: { by: "water", at: [2, 3.2, 0] }, rests: [1] },
    { id: "b", at: [0, 3, 1], axis: "z", r: 1, look: "gear", from: { id: "a", how: "shaft" }, rests: [1] },
    { id: "c", at: [1.5, 3, 1], axis: "z", r: 0.5, look: "gear", from: { id: "b", how: "mesh" }, rests: [1] },
  ];
  const but = (i: number, w: Partial<Wheel>) => good.map((q, n) => (n === i ? { ...q, ...w } : q));
  it("turns with its water and against its neighbour", () => {
    const v = speeds(good);
    expect(faults(good)).toEqual([]);
    expect(v.get("a")).toBeLessThan(0);
    expect(v.get("c")! / v.get("b")!).toBeCloseTo(-2);
  });
  it("finds planted faults", () => {
    expect(faults(but(1, { rests: [] })).join()).toContain("rests on nothing");
    expect(faults(but(2, { from: undefined })).join()).toContain("nothing drives it");
    expect(faults(but(2, { at: [2.4, 3, 1] })).join()).toContain("teeth miss");
    expect(faults(but(0, { power: { by: "water", at: [4, 3.2, 0] } })).join()).toContain("misses its rim");
    expect(faults(but(1, { at: [0.4, 3, 1] })).join()).toContain("not on the axle");
    expect(faults(but(1, { from: { id: "c", how: "mesh" } })).join()).toContain("no power");
    // Teeth that don't keep step: a wheel so small it gets the fewest teeth, in mesh with a big one.
    const tiny = [...good.slice(0, 2), { ...good[2], at: [1.1, 3, 1] as [number, number, number], r: 0.1 }];
    expect(faults(tiny).join()).toContain("teeth are");
    expect(faults(good).join()).not.toContain("teeth are");
    // A wheel far along the same axle with nothing between, and the same joined.
    const far = but(1, { at: [0, 3, 2.5] });
    expect(faults(far).join()).toContain("air of");
    expect(faults(joined(far)).join()).not.toContain("air of");
  });
});
