/**
 * The baked plan (src/zion/baked.json, bake.ts) says what working it out afresh says: the same cables, eggline runs and
 * bridges, made from the same rocks. If this fails, run `node dev/zion-tell.mjs dev/zion-bake.ts`. Shown to fail
 * on a bake with one bridge moved.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

(globalThis as { ZION_NO_BAKE?: boolean }).ZION_NO_BAKE = true;

// Mac and PC trig results differ by up to 6e-14 in the plan. Keep the JSON
// shape, identifiers and ordering exact, including every array position.
function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) <= 1e-12;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((v, i) => sameValue(v, b[i]));
  if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(b)) return false;
  const keys = Object.keys(b);
  const entries = Object.entries(a);
  return entries.length === keys.length && entries.every(([k, v], i) => k === keys[i] && sameValue(v, (b as Record<string, unknown>)[k]));
}

// Compare the serialized form, as the bake omits undefined optional fields.
function same(a: unknown, b: unknown): boolean {
  const json = JSON.stringify(b, (_, value) => {
    if (typeof value === "number" && !Number.isFinite(value)) throw new Error("Non-finite plan coordinate");
    return value;
  });
  return sameValue(a, JSON.parse(json));
}

it("allows only roundoff up to 1e-12 in plan numbers", () => {
  expect(same([{ x: 1 }], [{ x: 1 + 6e-14 }])).toBe(true);
  expect(same([{ x: 1 }], [{ x: 1 + 2e-12 }])).toBe(false);
  expect(same([{ x: 1 }], [{ y: 1 }])).toBe(false);
  expect(same([1, 2], [2, 1])).toBe(false);
  expect(same([1], ["1"])).toBe(false);
  expect(same([], {})).toBe(false);
  expect(() => same([null], [NaN])).toThrow("Non-finite");
});

describe("zionnel's baked plan", () => {
  it("is what working it out afresh gives", async () => {
    const { ROCKS } = await import("../src/zion/plan");
    const { ROPES, RUNS, FALLBACKS, BRIDGES } = await import("../src/zion/ropes");
    const { rocksKey } = await import("../src/zion/bake");
    const baked = JSON.parse(readFileSync(join(__dirname, "../src/zion/baked.json"), "utf8"));
    expect(baked.key, "made from other rocks: run dev/zion-bake.ts").toBe(rocksKey(ROCKS));
    const plan = JSON.parse(readFileSync(join(__dirname, "../src/zion/baked-plan.json"), "utf8"));
    expect(
      same(
        plan.map(({ unders: _u, ...k }: { unders: number[] }) => k),
        ROCKS,
      ),
      "rocks differ: run dev/zion-bake.ts",
    ).toBe(true);
    expect(same(baked.ropes, ROPES), "cables differ: run dev/zion-bake.ts").toBe(true);
    expect(same(baked.runs, RUNS), "eggline runs differ: run dev/zion-bake.ts").toBe(true);
    expect(same(baked.fallbacks, FALLBACKS)).toBe(true);
    expect(same(baked.bridges, BRIDGES), "bridges differ: run dev/zion-bake.ts").toBe(true);
    const { STUCK } = await import("../src/zion/strewn");
    expect(same(baked.stuck, STUCK), "loose bones differ: run dev/zion-bake.ts").toBe(true);
    const { STAIRS, GANGWAYS } = await import("../src/zion/ways");
    expect(same(baked.ways, { stairs: STAIRS, gangways: GANGWAYS }), "stairs or gangways differ: run dev/zion-bake.ts").toBe(true);
    const { HOMES } = await import("../src/zion/homes");
    expect(same(baked.homes, HOMES), "homes differ: run dev/zion-bake.ts").toBe(true);
    // Planted fault: the same bake with one bridge's end moved.
    const moved = structuredClone(baked.bridges);
    moved[0].to.at[0] += 3;
    expect(same(moved, BRIDGES)).toBe(false);
  }, 300_000);
});

describe("zionnel's baked surfaces", () => {
  it("are the skull and vertebrae worked out afresh", async () => {
    const { skullSolid } = await import("../src/zion/skull");
    const { vertebraSolids } = await import("../src/zion/bones");
    const { toB64 } = await import("../src/zion/bake");
    const baked = JSON.parse(readFileSync(join(__dirname, "../src/zion/baked-solids.json"), "utf8"));
    const pos = (g: import("three").BufferGeometry) => toB64(new Float32Array(g.getAttribute("position").array));
    for (const small of [false, true]) {
      expect(baked[small ? "skull-small" : "skull"]?.pos, "skull differs: run dev/zion-bake.ts").toBe(pos(skullSolid(small)));
      vertebraSolids(small).forEach((g, n) =>
        expect(baked[`vertebra-${n}${small ? "-small" : ""}`]?.pos, `vertebra ${n} differs`).toBe(pos(g)),
      );
    }
  }, 300_000);
});

describe("zionnel's baked noise picture", () => {
  it("is the one worked out afresh", async () => {
    const { noiseBytes } = await import("../src/zion/look");
    const { toB64 } = await import("../src/zion/bake");
    const baked = JSON.parse(readFileSync(join(__dirname, "../src/zion/baked-noise.json"), "utf8")) as { bytes: string };
    const fresh = noiseBytes();
    expect(baked.bytes, "noise differs: run dev/zion-noisebake.ts").toBe(toB64(fresh));
    // Planted fault: one byte changed.
    const wrong = fresh.slice();
    wrong[1000] ^= 1;
    expect(toB64(wrong)).not.toBe(baked.bytes);
  }, 120_000);
});
