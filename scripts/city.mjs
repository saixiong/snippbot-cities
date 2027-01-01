/**
 * Starts one city on this computer: `pnpm city labyrinth [port]`. It builds the pages first when there are none or when
 * something they are made of has changed, and keeps the city in `run/<city>`. Delete that folder for a new city.
 * What comes after goes on to the city's server: `pnpm city zionnel 5201 --model-url http://127.0.0.1:8080/v1`. What a
 * server takes: `python server/<city>_page.py --help`. A city of your own needs no line here: `server/<name>_page.py` and
 * `dev/city/<name>.html` are found by their name.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { createServer } from "node:net";

const CITIES = {
  "high-skerry": ["skerry", "sky"],
  lavahold: ["deep", "deep"],
  northhold: ["northhold", "northhold", "--pretend"],
  zionnel: ["zionnel", "zionnel"],
  labyrinth: ["labyrinth", "labyrinth"],
};
const root = `${import.meta.dirname}/..`;
const args = process.argv.slice(2).filter((a) => a !== "--");
const name = (args.shift() ?? "").toLowerCase().replace(/\s+/g, "-");
const wanted = /^\d+$/.test(args[0] ?? "") ? args.shift() : "";
const own =
  /^[a-z][a-z0-9_]*$/.test(name) &&
  existsSync(`${root}/server/${name}_page.py`) &&
  existsSync(`${root}/dev/city/${name}.html`);
const city = CITIES[name] ?? (own ? [name, name] : null);
if (!city) {
  console.log(`Which city? pnpm city <${Object.keys(CITIES).join(" | ")}> [port]`);
  process.exit(2);
}
const python = [process.env.PYTHON, "python3", "python", "py"].find(
  (p) =>
    p &&
    spawnSync(p, ["-c", "import sys; sys.exit(sys.version_info < (3, 12))"]).status === 0,
);
if (!python) {
  console.log("Python 3.12 or newer is needed: python.org/downloads. If you have it, set PYTHON to its path.");
  process.exit(1);
}
/** A free port, so that a second city can run beside the first. */
const free = (port) =>
  new Promise((done) => {
    const s = createServer();
    s.once("error", () => done(false));
    s.listen(port, "127.0.0.1", () => s.close(() => done(true)));
  });
let port = Number(wanted) || 5201;
while (!wanted && port < 5260 && !(await free(port))) port++;
/** When the youngest of these files was last changed. */
const youngest = (...paths) =>
  Math.max(
    ...paths.map((p) => {
      const s = statSync(p);
      return s.isDirectory() ? Math.max(0, ...readdirSync(p).map((f) => youngest(`${p}/${f}`))) : s.mtimeMs;
    }),
  );
const page = `${root}/dist/${city[1]}.html`;
if (
  !existsSync(page) ||
  statSync(page).mtimeMs < youngest(...["src", "dev/city", "package.json", "pnpm-lock.yaml"].map((f) => `${root}/${f}`))
) {
  console.log("Building the pages.");
  const vite = `${root}/node_modules/vite/bin/vite.js`;
  const built = spawnSync(
    process.execPath,
    [vite, "build", "--config", "dev/city/vite.config.ts", "--outDir", "../../dist"],
    { cwd: root, stdio: "inherit" },
  );
  if (built.status !== 0) process.exit(built.status ?? 1);
}
console.log(`Open http://127.0.0.1:${port}/ in a browser. Ctrl-C ends the city; it goes on from there next time.`);
const server = spawn(
  python,
  [`${root}/server/${city[0]}_page.py`, "--page", `${root}/dist`, "--run", `${root}/run/${city[0]}`, "--port", String(port), ...city.slice(2), ...args],
  { stdio: "inherit" },
);
server.on("exit", (code) => process.exit(code ?? 0));
for (const stop of ["SIGINT", "SIGTERM"]) process.on(stop, () => server.kill(stop));
