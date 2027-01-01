/**
 * How many people are drawn on each floor of every building and place, counted on the real page:
 *   node dev/deep-floors.mjs <page url> <out.json> [ids|all] [the fewest on a floor: 2] [hours: 8,20,3]
 * It opens each one, looks at its floors from the ground up, and reads after each picture how many figures the picture
 * was made with. What the rules say about who is in isn't asked: a floor is empty when no figure was drawn for it.
 * Whoever is only shown pale, being out, doesn't count. It is a fault when a floor has
 * fewer than asked for.
 */
import { writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { createServer } from "vite";
import { oneAtATime } from "./deep-lock.mjs";

const [url, out, ids = "all", least = "2", hours = ""] = process.argv.slice(2);
const vite = await createServer({
  ...{ root: `${import.meta.dirname}/..`, configFile: false },
  ...{ logLevel: "error", appType: "custom" },
  server: { middlewareMode: true, hmr: false, ws: false },
});
const { BUILDINGS } = await vite.ssrLoadModule("/src/deep/register.ts");
const { SPOTS } = await vite.ssrLoadModule("/src/deep/stone.ts");
await vite.close();
const all = [...SPOTS, ...BUILDINGS]
  .map((b) => b.id)
  .filter((id) => ids === "all" || ids.split(",").includes(id));

const PART = 100;
async function all_() {
  for (let from = 0; from < all.length; from += PART) {
    // The lock is let go after each part, so that the other cities get their turn.
    const free = await oneAtATime();
    const browser = await chromium.launch({
      args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"],
    });
    const context = await browser.newContext({
      viewport: { width: 1024, height: 768 },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    await page.goto(url);
    await page.waitForFunction(
      () => window.deep && window.deepBuildings,
      null,
      {
        timeout: 90000,
      },
    );
    for (const id of all.slice(from, from + PART)) {
      const row = await page.evaluate(async (id) => {
        const picture = () => new Promise((r) => requestAnimationFrame(r));
        const until = async (ok) => {
          const began = performance.now();
          for (let quiet = 0; quiet < 4; ) {
            await picture();
            quiet = ok(window.deep.inspect()) ? quiet + 1 : 0;
            if (performance.now() - began > 20000) return false;
          }
          return true;
        };
        window.deep.alone(id);
        const open = await until(
          (i) =>
            i.alone?.id === id &&
            i.alone.inside &&
            i.figures.inside &&
            i.blend.inside === 1 &&
            !i.blend.moving,
        );
        const hour = window.deep.inspect().hour;
        if (!open) return { id, hour, floors: 0, each: [], stopped: true };
        const { floors } = window.deep.inspect().alone;
        const upTo = [];
        for (let f = 0; f < floors; f++) {
          window.deep.floor(f);
          await until((i) => i.alone?.floor === f && !i.blend.moving);
          upTo.push(window.deep.inspect().figures.inside.solid);
        }
        const each = upTo.map((n, f) => n - (upTo[f - 1] ?? 0));
        window.deep.alone(null);
        await until((i) => !i.alone && !i.blend.moving);
        return { id, hour, floors, each };
      }, id);
      rows.push(row);
    }
    await browser.close();
    free();
    writeFileSync(out, JSON.stringify(rows));
    console.log(`${rows.length} so far, of ${all.length} at each hour`);
  }
}
const post = async (what, body) =>
  (
    await fetch(new URL(`/api/deep/${what}`, url), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: new URL(url).origin,
      },
      body: JSON.stringify(body),
    })
  ).json();
const state = async () => (await fetch(new URL("/api/deep/state", url))).json();
// Time stands still while they are counted, and goes on afterwards if it did before.
const { running } = await state();
await post("run", { on: false });
const rows = [];
for (const hour of hours ? hours.split(",").map(Number) : [null]) {
  if (hour !== null) {
    const now = (await state()).hour % 24;
    if (now !== hour) await post("wait", { hours: (hour - now + 24) % 24 });
  }
  await all_();
}
if (running) await post("run", { on: true });
const high = rows;
const none = high.filter((r) => r.each.some((n) => !(n >= +least)));
const stopped = rows.filter((r) => r.stopped);
const count = (of, ok) => of.flatMap((r) => r.each).filter(ok).length;
console.log(
  `${high.length} visits to buildings, ${count(high, () => true)} floors, ${count(high, (n) => !(n >= +least))} of them with fewer than ${least} people drawn; ${none.length} visits met such a floor; ${stopped.length} did not open`,
);
for (const r of [...none, ...stopped].slice(0, 20))
  console.log(
    `FAIL ${r.id} at ${r.hour % 24} h: ${r.each.join(" ")}${r.stopped ? "stopped" : ""}`,
  );
process.exit(none.length || stopped.length || !high.length ? 1 : 0);
