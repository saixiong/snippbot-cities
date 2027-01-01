/**
 * `node dev/zion-tell.mjs dev/zion-bake.ts`: works out the slow parts of the plan afresh and writes them to
 * src/zion/baked.json (bake.ts). Run it after changing rocks, cables, the eggline or bridges; tests/zion-bake.test.ts
 * fails while the file is out of date.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";

export default async () => {
  (globalThis as { ZION_NO_BAKE?: boolean }).ZION_NO_BAKE = true;
  const t = performance.now();
  const { ROCKS } = await import("../src/zion/plan");
  const { ROPES, RUNS, FALLBACKS, BRIDGES } = await import("../src/zion/ropes");
  const { rocksKey } = await import("../src/zion/bake");
  const { STUCK } = await import("../src/zion/strewn");
  const { STAIRS, GANGWAYS } = await import("../src/zion/ways");
  const { HOMES } = await import("../src/zion/homes");
  const out = { key: rocksKey(ROCKS), ropes: ROPES, runs: RUNS, fallbacks: FALLBACKS, bridges: BRIDGES, stuck: STUCK, ways: { stairs: STAIRS, gangways: GANGWAYS }, homes: HOMES };
  const file = join(import.meta.dirname, "../src/zion/baked.json");
  writeFileSync(file, JSON.stringify(out));
  const { underOf } = await import("../src/zion/stack");
  // each rock with the index of the mass each of its masses stands on (-1: none), for stack.ts underOf
  writeFileSync(join(import.meta.dirname, "../src/zion/baked-plan.json"), JSON.stringify(ROCKS.map((k) => ({ ...k, unders: k.bodies.map((b) => (underOf(b) ? k.bodies.indexOf(underOf(b)!) : -1)) }))));
  // the surfaces worked out from distance functions: the skull and the four kinds of vertebra, large and small
  const { skullSolid } = await import("../src/zion/skull");
  const { vertebraSolids } = await import("../src/zion/bones");
  const { toB64 } = await import("../src/zion/bake");
  const solids: Record<string, { pos: string; idx: string }> = {};
  const keep = (name: string, g: import("three").BufferGeometry) => (solids[name] = { pos: toB64(new Float32Array(g.getAttribute("position").array)), idx: toB64(new Uint32Array(g.getIndex()!.array)) });
  for (const small of [false, true]) {
    keep(small ? "skull-small" : "skull", skullSolid(small));
    vertebraSolids(small).forEach((g, n) => keep(`vertebra-${n}${small ? "-small" : ""}`, g));
  }
  writeFileSync(join(import.meta.dirname, "../src/zion/baked-solids.json"), JSON.stringify(solids));
  const { noiseBytes } = await import("../src/zion/look");
  writeFileSync(join(import.meta.dirname, "../src/zion/baked-noise.json"), JSON.stringify({ bytes: toB64(noiseBytes()) }));
  console.log(`baked ${Object.keys(solids).length} surfaces, ${ROCKS.length} rocks, ${ROPES.length} ropes, ${RUNS.length} runs, ${BRIDGES.length} bridges in ${Math.round(performance.now() - t)} ms, key ${out.key}`);
};
