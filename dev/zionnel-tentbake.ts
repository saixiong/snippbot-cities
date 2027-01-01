/** `node dev/zion-tell.mjs dev/zionnel-tentbake.ts`: lays the tent towns out afresh and bakes them to src/zion/baked-towns.json. */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
export default async () => {
  (globalThis as { ZION_NO_TOWN_BAKE?: boolean }).ZION_NO_TOWN_BAKE = true;
  const m = await import("../src/zion/tents");
  const out = { key: m.townsKey(), towns: m.TOWNS.map(m.bakeTown) };
  const file = join(import.meta.dirname, "../src/zion/baked-towns.json");
  writeFileSync(file, JSON.stringify(out));
  console.log("baked", out.towns.length, "towns,", out.towns.reduce((a, t) => a + t.tents.length, 0), "tents; key", out.key, "in", JSON.stringify(m.TOOK));
};
