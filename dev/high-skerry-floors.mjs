/**
 * Hands what each floor of High Skerry is for to the city's rules: `node dev/high-skerry-floors.mjs` writes
 * the rules' `skerry_floors.json` ({id: [kind of each floor, from the lowest]}) from `floors.ts`, the same that
 * `inside.ts` draws. The rules need it to know which floors have beds, so that nobody is said to sleep where
 * there is no bed. A Python test and a page test fail when they differ.
 */
import { readFile, writeFile } from "node:fs/promises";
import { createServer } from "vite";

const root = `${import.meta.dirname}/..`;
const vite = await createServer({
  root,
  configFile: false,
  logLevel: "error",
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: "custom",
});
const { floorsOf, PLACE_FLOORS } = await vite.ssrLoadModule("/src/sky/floors.ts");
const data = `${root}/server/cities/data`;
const houses = JSON.parse(await readFile(`${data}/skerry_houses.json`, "utf8"));
const roles = JSON.parse(await readFile(`${data}/skerry_trades.json`, "utf8")).roles;
const roleOf = {};
for (const [role, line] of Object.entries(roles))
  for (const entry of line.split("|")) roleOf[entry.split("=")[0]] = role;
const out = {};
for (const [id, name, kind, , , , , floors] of houses)
  out[id] = floorsOf(floors, roleOf[kind], `${kind} ${name}`);
for (const [id, kinds] of Object.entries(PLACE_FLOORS)) out[id] = [...kinds];
const rows = Object.entries(out).map(([id, k]) => `  ${JSON.stringify(id)}: ${JSON.stringify(k)}`);
await writeFile(`${data}/skerry_floors.json`, `{\n${rows.join(",\n")}\n}\n`);
console.log(`${rows.length} buildings and places`);
await vite.close();
