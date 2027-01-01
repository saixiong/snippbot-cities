/**
 * High Skerry's eye in a real browser, with ordinary motion: on the flight to a ride and back, on the way to a building by
 * itself and back, and while zooming it stays over the ground and never leaps. How it does so is in src/sky/clear.ts, and
 * tests/sky-steer.test.ts asks that directly; here the page itself writes down its camera at every picture.
 *
 *   node scripts/check-sky-eye.mjs <url of High Skerry's page>
 *
 * It takes about two minutes.
 */
import { createRequire } from "node:module";
let chromium;
for (const from of [process.cwd() + "/package.json", new URL("../package.json", import.meta.url).pathname]) {
  try {
    ({ chromium } = createRequire(from)("playwright"));
    break;
  } catch {
    /* the next one */
  }
} // prettier-ignore
const [url] = process.argv.slice(2);
if (!url || !chromium) {
  console.log(chromium ? "node scripts/check-sky-eye.mjs <url>" : "Playwright isn't installed here (pnpm install).");
  process.exit(2);
} // prettier-ignore
const b = await chromium.launch({
  args: [process.platform === "darwin" ? "--use-angle=metal" : "--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"],
}); // prettier-ignore
const p = await b.newPage({ viewport: { width: 1200, height: 800 }, reducedMotion: "no-preference" }); // prettier-ignore
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
await p.goto(url);
await p.waitForFunction("window.sky ??= window.city?.scene.sky", null, { timeout: 180000 }); // (the interface of all cities keeps it in its scene)
await p.waitForTimeout(6000);
if (!(await p.evaluate(() => typeof window.sky.inspect().over === "number")))
  throw new Error("this page is of an older build: it doesn't say how high its eye is over the ground"); // prettier-ignore
let bad = 0;
const check = (name, ok, more) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}  (${more})`);
  if (!ok) bad++;
};
/** Does something, and tells the camera of every picture in the time after it. */
const watch = (what, args, ms) =>
  p.evaluate(
    async ([what, args, ms]) => {
      const all = [];
      // At the picture's own time, by which the page moves too: read after the drawing, the time differs by how long that took,
      // and on a busy computer an even way then looks like a leap.
      // (looked at after everybody's turn in that picture, for the page may have its turn after this)
      const picture = () => new Promise((r) => requestAnimationFrame((t) => setTimeout(() => r(t))));
      const note = (t) => {
        const { eye, over, blend, far } = window.sky.inspect();
        all.push({ t: t / 1000, eye, over, alone: blend.alone, far });
      };
      note(await picture());
      if (what) window.sky[what](...args);
      const from = performance.now();
      while (performance.now() - from < ms) {
        note(await picture());
      }
      return all;
    },
    [what, args, ms],
  );
const f = (x) => x.toFixed(1);
/**
 * The lowest it was over the ground while one saw the city, and whether one picture's way stands out from those beside it:
 * more than half as long again as the longer of the two and three units. (A picture may come late; a leap of the lift,
 * which this is for, was up to 74 units.)
 */
const look = (all) => {
  const city = all.filter((x) => x.alone < 0.5);
  const low = Math.min(...city.map((x) => x.over));
  const drawn = all.filter((x, i) => !i || x.eye.some((v, k) => v !== all[i - 1].eye[k])); // only pictures that moved
  const way = drawn.slice(1).map((x, i) => Math.hypot(...x.eye.map((v, k) => v - drawn[i].eye[k])) / Math.max(1, (x.t - drawn[i].t) * 60)); // for each sixtieth of a second
  let [most, at] = [-Infinity, 0];
  for (let i = 1; i < way.length - 1; i++) {
    const by = way[i] - 1.5 * Math.max(way[i - 1], way[i + 1]);
    if (by > most) [most, at] = [by, i];
  }
  const enough = city.length > 10 && drawn.length > 20;
  return [enough && low > -0.1 && most < 3, `${drawn.length} pictures${enough ? "" : ", too few to say anything"}; at least ${f(low)} over what it has to keep; longest way in a sixtieth of a second ${f(Math.max(...way))}, picture ${at} of them ${f(way[at] ?? 0)} between ${f(way[at - 1] ?? 0)} and ${f(way[at + 1] ?? 0)}`];
}; // prettier-ignore
/** The same pictures with a leap in them, half way on: up by 74 from one picture on, as much as the lift once did. It has to be found. */
let [planted, missed] = [0, []];
const judge = (name, all) => {
  const [ok, more] = look(all);
  check(name, ok, more);
  if (!ok) return;
  planted++;
  const city = all.filter((x, i) => i && x.eye.some((v, k) => v !== all[i - 1].eye[k]));
  const from = city[city.length >> 1].t;
  if (look(all.map((x) => (x.t < from ? x : { ...x, eye: [x.eye[0], x.eye[1] + 74, x.eye[2]] })))[0]) missed.push(name);
};
await p.evaluate(() => (window.sky.setNames(false), window.sky.setHour(12)));
// Low over the island, where the ground lifts the view: near and further off, from four sides.
for (const [i, [target, far, turn, down]] of [[[60, -20, 40], 120, 0.8, 0.05], [[-50, -40, 30], 90, 2.6, 0.1], [[0, -45, -12], 60, 4.2, 0.1], [[30, 0, -60], 300, 5.6, 0.03]].entries()) {
  const place = `view ${i + 1}:`;
  const start = async () => {
    await p.evaluate((x) => window.sky.look(...x), [target, far, turn, down]);
    await p.waitForTimeout(700);
  };
  await start();
  judge(`${place} to the train's roof`, await watch("view", ["train"], 2600));
  await p.waitForTimeout(1500 + i * 2500); // it goes on round the city meanwhile
  judge(`${place} from the train's roof back to the city`, await watch("view", [null], 2600));
  await start();
  judge(`${place} to a building by itself`, await watch("alone", ["teapot"], 4500));
  judge(`${place} from the building back to the city`, await watch("alone", [null], 4000));
  await start();
  judge(`${place} nearer`, await watch("zoomBy", [2.5], 1600));
  judge(`${place} further`, await watch("zoomBy", [0.25], 1600));
} // prettier-ignore
check("a leap put into each of these is found", planted > 0 && !missed.length, `${planted} tried, missed: ${missed.join(", ") || "none"}`); // prettier-ignore
check("no fault on the page", errors.length === 0, errors.slice(0, 2).join(" | ") || "none"); // prettier-ignore
await b.close();
process.exit(bad ? 1 : 0);
