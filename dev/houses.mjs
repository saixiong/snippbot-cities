/**
 * Hands the register of buildings to the city's rules: `node dev/houses.mjs` writes
 * the rules' `skerry_houses.json`, and where the places stand to `skerry_spots.json`. A test fails when
 * they differ.
 */
import { writeFile } from "node:fs/promises";
import { createServer } from "vite";

const root = `${import.meta.dirname}/..`;
const vite = await createServer({
  root,
  configFile: false,
  logLevel: "error",
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: "custom",
});
const { asData, spotsAsData } = await vite.ssrLoadModule(
  "/src/sky/register.ts",
);
const data = `${root}/server/cities/data`;
const rows = asData().map((r) => `  ${JSON.stringify(r)}`);
await writeFile(`${data}/skerry_houses.json`, `[\n${rows.join(",\n")}\n]\n`);
await writeFile(
  `${data}/skerry_spots.json`,
  `${JSON.stringify(spotsAsData(), null, 1)}\n`,
);
console.log(`${rows.length} buildings`);
await vite.close();
