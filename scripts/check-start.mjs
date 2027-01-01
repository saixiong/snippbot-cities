/**
 * Does every city start from an empty folder on this computer? `node scripts/check-start.mjs`. Each is started as
 * `pnpm city` does, and has to give out its page, the page's script as a script, and how the city stands. No browser.
 */
import { spawn } from "node:child_process";
import { rmSync } from "node:fs";

const root = `${import.meta.dirname}/..`;
const API = { "high-skerry": "skerry", lavahold: "deep", northhold: "northhold", zionnel: "zionnel", labyrinth: "labyrinth" };
let port = 5391;
let bad = 0;
for (const [city, api] of Object.entries(API)) {
  rmSync(`${root}/run/${api}`, { recursive: true, force: true });
  const at = `http://127.0.0.1:${++port}`;
  const it = spawn(process.execPath, [`${root}/scripts/city.mjs`, city, String(port)], { stdio: ["ignore", "pipe", "pipe"] });
  let said = "";
  for (const s of [it.stdout, it.stderr]) s.on("data", (d) => (said += d));
  const over = new Promise((done) => it.on("exit", done));
  try {
    let html = "";
    for (let n = 0; !html; n++) {
      html = await fetch(at).then((r) => r.text().then((x) => (r.ok ? x : "")), () => "");
      if (html) break;
      if (n > 180 || it.exitCode !== null) throw new Error("it never came");
      await new Promise((r) => setTimeout(r, 1000));
    }
    const script = /<script[^>]+src="([^"]+)"/.exec(html)?.[1];
    const js = await fetch(new URL(script, at));
    await js.arrayBuffer(); // to the end: a connection left half read breaks when the server stops
    const type = js.headers.get("content-type") ?? "";
    if (!js.ok || !/javascript/.test(type)) throw new Error(`its script comes as ${js.status} ${type}`);
    const state = await fetch(`${at}/api/${api}/state`).then((r) => r.json());
    if (!state.name) throw new Error("it doesn't say how the city stands");
    console.log(`PASS  ${city}: ${state.name}`);
  } catch (e) {
    bad++;
    console.log(`FAIL  ${city}: ${e.message}\n${said}`);
  }
  it.kill();
  await over;
}
process.exit(bad ? 1 : 0);
