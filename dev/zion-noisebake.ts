/** `node dev/zion-tell.mjs dev/zion-noisebake.ts`: writes only src/zion/baked-noise.json (dev/zion-bake.ts writes it too). */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
export default async () => {
  const { noiseBytes } = await import("../src/zion/look");
  const { toB64 } = await import("../src/zion/bake");
  writeFileSync(join(import.meta.dirname, "../src/zion/baked-noise.json"), JSON.stringify({ bytes: toB64(noiseBytes()) }));
  console.log("noise baked");
};
