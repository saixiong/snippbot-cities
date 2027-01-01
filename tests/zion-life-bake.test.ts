/**
 * The baked errands (src/zion/life/baked-life.json and baked-errands.json, life/bake.ts) are what making them afresh gives, and come back from
 * the file as they were made. If this fails, run `node dev/zion-tell.mjs dev/zion-life-bake.ts`. Shown to fail on a
 * bake with one walker's way moved and on one with an errand left out.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

(globalThis as { ZION_NO_LIFE_BAKE?: boolean }).ZION_NO_LIFE_BAKE = true;

describe("zionnel's baked stands", () => {
  it("are the sectors worked out afresh from the bone", async () => {
    const { workSectors } = await import("../src/zion/stands");
    const baked = JSON.parse(readFileSync(join(__dirname, "../src/zion/life/baked-stands.json"), "utf8"));
    const fresh = JSON.parse(JSON.stringify({ sectors: workSectors() }));
    expect(JSON.stringify(baked), "stands differ: run dev/zion-life-bake.ts").toBe(JSON.stringify(fresh));
    // Planted: one sector with a row more.
    const more = structuredClone(fresh);
    more.sectors[3].rows++;
    expect(JSON.stringify(more)).not.toBe(JSON.stringify(fresh));
  }, 120_000);
});

describe("zionnel's baked creatures", () => {
  it("are the loops, faces and perches worked out afresh", async () => {
    const { planBeasts } = await import("../src/zion/life/beasts");
    const { encodeBeasts } = await import("../src/zion/life/bake");
    const baked = JSON.parse(readFileSync(join(__dirname, "../src/zion/life/baked-life.json"), "utf8")).beasts;
    const fresh = JSON.parse(JSON.stringify(encodeBeasts(planBeasts(false))));
    expect(JSON.stringify(baked), "creatures differ: run dev/zion-life-bake.ts").toBe(JSON.stringify(fresh));
    // Planted: one courier's loop a unit higher.
    const up = structuredClone(fresh);
    up.loops.courier[0].pts[1] += 1;
    expect(JSON.stringify(up)).not.toBe(JSON.stringify(fresh));
  }, 600_000);
});

describe("zionnel's baked errands", () => {
  it("are what making them afresh gives", async () => {
    const { madeState, where } = await import("../src/zion/life/errands");
    const { encode, decode, errandsKey } = await import("../src/zion/life/bake");
    // the two files of the bake together (bake.ts splitBake)
    const file = JSON.stringify({ ...JSON.parse(readFileSync(join(__dirname, "../src/zion/life/baked-life.json"), "utf8")), ...JSON.parse(readFileSync(join(__dirname, "../src/zion/life/baked-errands.json"), "utf8")) });
    const baked = JSON.parse(file);
    expect(baked.key, "made from other homes or walks: run dev/zion-life-bake.ts").toBe(errandsKey());
    const m = madeState();
    const fresh = encode(m.errands, m.citizens, m.well, m.made, m.posts, m.ferries);
    const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
    expect(baked.errands.length, "errands differ: run dev/zion-life-bake.ts").toBe(fresh.errands.length);
    expect(same(baked.errands, fresh.errands), "errands differ: run dev/zion-life-bake.ts").toBe(true);
    expect(baked.pts === fresh.pts && baked.skins === fresh.skins, "ways differ: run dev/zion-life-bake.ts").toBe(true);
    expect(same([baked.citizens, baked.well, baked.made, baked.posts, baked.ferries], [fresh.citizens, fresh.well, fresh.made, fresh.posts, fresh.ferries])).toBe(true);
    // Read back, everybody is where the fresh errand puts them, at any moment (to a float32's rounding).
    const back = decode(baked);
    let worst = 0;
    for (let i = 0; i < m.errands.length; i += 7)
      for (const t of [0, 333.3, 4321]) {
        const [a, b] = [where(m.errands[i], t, false), where(back.errands[i], t, false)];
        worst = Math.max(worst, Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1], a.at[2] - b.at[2]));
        expect(a.hidden).toBe(b.hidden);
      }
    expect(worst).toBeLessThan(0.01);
    // Planted: one walker's way moved a unit to the side, one errand left out.
    const e0 = m.errands.find((e) => e.steps[0].kind === "walk")!;
    const shifted = { ...e0, steps: e0.steps.map((s) => (s.kind === "walk" ? { ...s, pts: s.pts.map((p) => [p[0] + 1, p[1], p[2]] as [number, number, number]) } : s)) };
    const one = (e: typeof e0) => encode([e], [], [], {}, [], []);
    expect(same(one(shifted), one(e0))).toBe(false);
    expect(same(encode(m.errands.slice(1), [], [], {}, [], []).errands, encode(m.errands, [], [], {}, [], []).errands)).toBe(false);
  }, 600_000);
});
