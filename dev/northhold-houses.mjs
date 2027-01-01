/**
 * Hands Northhold's register to its rules: `node dev/northhold-houses.mjs` writes the rules' `northhold_houses.json`
 * (id, kind, tier, folk, floors of every building of `src/hold/register.ts`, and its role and name from
 * `src/hold/rooms/names.ts`). A test fails when they differ.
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
const { BUILDINGS } = await vite.ssrLoadModule("/src/hold/register.ts");
const { nameOf } = await vite.ssrLoadModule("/src/hold/rooms/names.ts");
// The trade of each building and its name come from lane rooms' one table of names (`rooms/names.ts`).
const rows = BUILDINGS.map((b) => {
  const n = nameOf(b.id);
  return `  ${JSON.stringify([b.id, b.kind, b.tier, b.folk, b.floors, n?.role ?? "", n?.name ?? ""])}`;
});
await writeFile(`${root}/server/cities/data/northhold_houses.json`, `[\n${rows.join(",\n")}\n]\n`);
console.log(`${rows.length} buildings`);
await vite.close();
