/**
 * Hands Labyrinth's homes, places and stations to its rules: `node dev/labyrinth-register.mjs` writes the rules'
 * `labyrinth_homes.json`, `labyrinth_spots.json` and `labyrinth_stations.json`, so the rules know the same homes, by the
 * same ids, names and kindreds, as the drawing. With `--check` nothing is written, and it ends with 1 when a file is
 * an old one. A test over there reads the files; the drawing stays the only list.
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
const { HOMES } = await vite.ssrLoadModule("/src/laby/homes.ts");
const { SPOTS } = await vite.ssrLoadModule("/src/laby/spots.ts");
const { STATIONS, HEART } = await vite.ssrLoadModule("/src/laby/glim.ts");
const { DISTRICTS } = await vite.ssrLoadModule("/src/laby/plan.ts");
const { KINDLING } = await vite.ssrLoadModule("/src/laby/air.ts");
await vite.close();

const r1 = (x) => Math.round(x * 10) / 10;
const homes = HOMES.map((h) => [
  h.id, h.name, h.kindred, h.form, h.district, r1(h.p[0]), r1(h.p[1]), r1(h.p[2]),
  h.floors.map((f) => f.use), h.line, h.age,
]);
const spots = SPOTS.map((s) => [
  s.id, s.name, s.sort, s.of, s.district, r1(s.p[0]), r1(s.p[1]), r1(s.p[2]),
  s.floors.map((f) => f.use), s.line ?? "",
]);
const stations = {
  stations: STATIONS.map((s) => [s.id, s.name, s.arm, r1(s.y), s.what]),
  heart: r1(HEART.y),
  districts: DISTRICTS.map((d) => [d.id, d.name, d.moss, d.scent, d.note, d.most]),
  kindling: KINDLING,
};

const list = (rows) => `[\n${rows.map((r) => `  ${JSON.stringify(r)}`).join(",\n")}\n]\n`;
const data = `${root}/server/cities/data`;
const files = {
  "labyrinth_homes.json": list(homes),
  "labyrinth_spots.json": list(spots),
  "labyrinth_stations.json": `${JSON.stringify(stations, null, 1)}\n`,
};
if (process.argv.includes("--check")) {
  let old = 0;
  for (const [name, text] of Object.entries(files)) {
    const was = await readFile(`${data}/${name}`, "utf8").catch(() => "");
    if (was !== text) {
      console.log(`${name} is old: run node dev/labyrinth-register.mjs`);
      old++;
    }
  }
  process.exit(old ? 1 : 0);
}
for (const [name, text] of Object.entries(files)) await writeFile(`${data}/${name}`, text);
// the panel of the page names every building from the same lists (src/laby/register.ts)
for (const name of ["labyrinth_homes.json", "labyrinth_spots.json"]) await writeFile(`${root}/src/data/${name}`, files[name]);
console.log(`${homes.length} homes, ${spots.length} places, ${stations.stations.length} stations`);
