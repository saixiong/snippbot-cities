/**
 * Hands the way of the lava to the city's rules: `node dev/deep-lava.mjs` writes the rules' `deep_lava.json`, with
 * the nodes, the runs between them, what goes dark for every single node that is shut, and
 * how much each machine still gets. The rules have a
 * `hot_runs` of their own; a test over there holds it to these answers. With `--check` nothing is written, and it
 * ends with 1 when the file is an old one.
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
// The workshops put their taps into the list while the streets are laid out, so that has to happen first.
await vite.ssrLoadModule("/src/deep/register.ts");
const { NODES, RUNS, hotRuns, shares } =
  await vite.ssrLoadModule("/src/deep/lava.ts");
const { CALLS } = await vite.ssrLoadModule("/src/deep/air.ts");
await vite.close();

const list = (rows) =>
  `[\n${rows.map((r) => `  ${JSON.stringify(r)}`).join(",\n")}\n ]`;
const nodes = NODES.map((n) => [n.id, n.kind]);
const runs = RUNS.map((r) => [r.id, r.kind, r.from, r.to, r.of ?? ""]);
/** By what is shut, what is dark then. A node that isn't here changes nothing. */
const dark = NODES.map((n) => {
  const hot = hotRuns(new Set([n.id]));
  return [n.id, RUNS.filter((r) => !hot.has(r.id)).map((r) => r.id)];
}).filter(([, ids]) => ids.length);
/** How much of its lava each machine gets, in hundredths: what is shut, whether the catchers are choked, and who gets it. */
const shutOnce = ["", "highpot", "lip", "dipper-left", "hammers"];
const got = shutOnce.flatMap((id) =>
  [false, true].map((choked) => {
    const share = shares(new Set(id ? [id] : []), choked);
    const into = RUNS.filter((r) => r.kind === "through" && r.of);
    const most = {};
    for (const r of into)
      most[r.of] = Math.max(
        most[r.of] ?? 0,
        Math.round((share.get(r.id) ?? 0) * 100),
      );
    return [id, choked, most];
  }),
);
const text = `{
 "nodes": ${list(nodes)},
 "runs": ${list(runs)},
 "dark": ${list(dark)},
 "got": ${list(got)},
 "calls": ${JSON.stringify(CALLS)}
}
`;
const file = `${root}/server/cities/data/deep_lava.json`;
if (process.argv.includes("--check")) {
  const same = (await readFile(file, "utf8").catch(() => "")) === text;
  console.log(same ? "the same" : "deep_lava.json is an old one");
  process.exit(same ? 0 : 1);
}
await writeFile(file, text);
console.log(`${nodes.length} nodes, ${runs.length} runs`);
