/**
 * The homes of Zionnel (section 10 and 16): about 850 homes and places, all five callings, about one in four lived in by
 * somebody of another calling, and every door on ground people walk on (ways.ts `footing`). Each check also runs on a
 * planted fault and must fail there.
 */
import { describe, expect, it } from "vitest";
import { HOMES, type HomeSpec } from "../src/zion/homes";
import { footing } from "../src/zion/ways";

const doorless = (hs: readonly HomeSpec[]) => hs.filter((h) => !footing(h.sill, 1.2, 0.8)).map((h) => h.id);
const crowded = (hs: readonly HomeSpec[]) => {
  const bad: string[] = [];
  const by = new Map<string, HomeSpec[]>();
  for (const h of hs) if (h.body !== undefined) by.set(`${h.rock}/${h.body}`, [...(by.get(`${h.rock}/${h.body}`) ?? []), h]);
  for (const l of by.values())
    for (let i = 0; i < l.length; i++)
      for (let j = i + 1; j < l.length; j++) {
        const [a, b] = [l[i], l[j]];
        if (Math.abs(a.sill[1] - b.sill[1]) > 2) continue;
        if (Math.hypot(a.sill[0] - b.sill[0], a.sill[2] - b.sill[2]) < (a.wide + b.wide) * 0.35) bad.push(`${a.id} ${b.id}`);
      }
  return bad;
};

describe("zionnel homes", () => {
  it("are about 850, of all five callings, about one in four lived in by another calling", () => {
    expect(HOMES.length).toBeGreaterThan(750);
    expect(HOMES.length).toBeLessThan(950);
    expect(new Set(HOMES.map((h) => h.id)).size).toBe(HOMES.length);
    for (const c of ["carver", "rigger", "wingfolk", "kettler", "fogfolk"] as const) expect(HOMES.filter((h) => h.calling === c).length, c).toBeGreaterThan(HOMES.length * 0.05);
    const other = HOMES.filter((h) => h.owner !== h.calling).length / HOMES.length;
    expect(other).toBeGreaterThan(0.17);
    expect(other).toBeLessThan(0.33);
  });
  it("each have a door on ground people walk on", () => {
    expect(doorless(HOMES)).toEqual([]);
    // Planted fault: the same homes with their sills lifted 4 into the air.
    expect(doorless(HOMES.slice(0, 40).map((h) => ({ ...h, sill: [h.sill[0], h.sill[1] + 4, h.sill[2]] })))).toHaveLength(40);
  });
  it("don't stand in one another on a terrace", () => {
    expect(crowded(HOMES)).toEqual([]);
    // Planted fault: a second home put on the first one's sill.
    const h = HOMES.find((x) => x.body !== undefined)!;
    expect(crowded([h, { ...h, id: "twin" }])).toHaveLength(1);
  });
});
