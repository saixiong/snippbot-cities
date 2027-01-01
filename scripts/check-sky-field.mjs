/**
 * The force field is one clear dome of glass (docs/SPEC_HIGH_SKERRY.md, section 8), nearly invisible: one soft glint
 * down one whole side, no line, no edge, no second stripe, and the city is read through it.
 *
 *   node scripts/check-sky-field.mjs <url of High Skerry's page> [folder for pictures]
 *
 * It opens the page as on a desktop and as on a phone (whose glass has a shader of its own); ONLY=desktop or ONLY=phone
 * does one of the two. It takes about ten minutes. For each view the page draws the same moment without the glass, with
 * it and without it again (`sky.glass`), so what differs is the glass and nothing else, and no part of the picture has to
 * be left out. What is measured and how it is judged is in `sky-field-measure.mjs`; every line says what was measured,
 * from where, and the worst for each direction. tests/sky-field-check.test.ts shows each measure a fault it has to find.
 */
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { changes, judge, judgeChange, judgeRound } from "./sky-field-measure.mjs";
let chromium;
for (const from of [
  process.cwd() + "/package.json",
  new URL("../package.json", import.meta.url).pathname,
]) {
  try {
    ({ chromium } = createRequire(from)("playwright"));
    break;
  } catch {
    /* the next one */
  }
}
const [url, out = ""] = process.argv.slice(2);
if (!url || !chromium) {
  console.log(
    chromium
      ? "node scripts/check-sky-field.mjs <url> [folder]"
      : "Playwright isn't installed here (pnpm install).",
  );
  process.exit(2);
}
if (out) mkdirSync(out, { recursive: true });
const only = process.env.ONLY ?? (process.env.PHONE ? "phone" : "");
if (only && !["phone", "desktop"].includes(only)) {
  console.log("ONLY is phone or desktop");
  process.exit(2);
}
const b = await chromium.launch({
  args: [
    process.platform === "darwin" ? "--use-angle=metal" : "--use-angle=d3d11",
    "--enable-gpu",
    "--ignore-gpu-blocklist",
  ],
});
let [good, bad] = [0, 0];
const say = (all) => {
  for (const { name, ok, more } of all) {
    console.log(`${ok ? "PASS" : "FAIL"}  ${name}  (${more})`);
    if (ok) good++;
    else bad++;
  }
};
/** The measuring functions as they are, for the page: it has the pixels. */
const measures = `window.fieldCheck = (() => {\n${readFileSync(new URL("./sky-field-measure.mjs", import.meta.url), "utf8").replace(/^export /gm, "")}\nreturn { measure, sides };\n})();`;
const errors = [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** A page with the city on it, its field up. `motion`: as for somebody who didn't ask for less of it. */
const open = async (phone, motion) => {
  const p = await b.newPage({
    viewport: phone ? { width: 390, height: 844 } : { width: 1200, height: 800 },
    ...(phone ? { hasTouch: true, isMobile: true } : {}),
    reducedMotion: motion ? "no-preference" : "reduce",
  });
  p.on("pageerror", (e) => errors.push(e.message));
  p.on(
    "console",
    (m) =>
      m.type() === "error" &&
      /shader|webgl/i.test(m.text()) &&
      errors.push(m.text().slice(0, 300)),
  );
  await p.addInitScript({ content: measures });
  await p.goto(url);
  // (the interface of all cities keeps the drawing in its scene)
  await p.waitForFunction("window.sky ??= window.city?.scene.sky", null, { timeout: 180000 });
  if (!(await p.evaluate(() => typeof window.sky.glass === "function")))
    throw new Error("this page is of an older build: its drawing has no glass(on)");
  await p.waitForTimeout(5000);
  await p.evaluate(() => {
    const s = window.sky;
    const set = s.setState.bind(s);
    window.want = {};
    s.setState = (x) => set({ ...(window.last = x), ...window.want });
    s.setNames(false);
  });
  // The page gives its state again when an hour passes.
  if (
    !(await p
      .waitForFunction("window.last", null, { timeout: 4000 })
      .catch(() => null))
  )
    await p.evaluate(() => [...document.querySelectorAll("button")].find((x) => /hour pass/i.test(x.textContent))?.click()); // prettier-ignore
  // (or it is asked for: a city whose hours stand still, or a busy computer, gives it late)
  if (
    !(await p
      .waitForFunction("window.last", null, { timeout: 8000 })
      .catch(() => null))
  )
    await p.evaluate(async () => {
      const x = await (await fetch("/api/skerry/state")).json();
      window.last ??= x.state ?? x;
    });
  await p.waitForTimeout(3000);
  // The part of the picture that neither the bar nor the panel covers, in the drawing's own pixels, just after it was drawn.
  const scale = await p.evaluate(
    (clip) => {
      const canvas = document.querySelector("canvas");
      const c = document.createElement("canvas");
      const g = c.getContext("2d", { willReadFrequently: true });
      window.take = (on, fine = 1) => {
        window.sky.glass(on);
        const r = canvas.getBoundingClientRect();
        const [x, y] = [canvas.width / r.width, canvas.height / r.height];
        const [w, h] = [clip.width * x * fine, clip.height * y * fine].map(Math.round);
        [c.width, c.height] = [w, h];
        g.drawImage(canvas, (clip.x - r.left) * x, (clip.y - r.top) * y, clip.width * x, clip.height * y, 0, 0, w, h);
        return { d: g.getImageData(0, 0, w, h).data, w, h };
      };
      return canvas.width / canvas.getBoundingClientRect().width;
    },
    phone ? { x: 0, y: 110, width: 390, height: 560 } : { x: 0, y: 152, width: 780, height: 646 },
  ); // prettier-ignore
  return { p, scale };
};
const set = async (p, { hour, weather, charge = 64 }) => {
  await p.evaluate(
    ([hour, weather, charge]) => {
      window.want = { weather, field: { ...(window.last.field ?? {}), on: true, charge } };
      window.sky.setHour(hour);
      window.sky.setState(window.last);
    },
    [hour, weather, charge],
  ); // prettier-ignore
  await wait(1200);
};
/** What the glass does to one view. */
const view = (p, v) =>
  p.evaluate((v) => {
    window.sky.look([0, 45, -8], v.far, (v.turn / 8) * Math.PI * 2, v.down);
    const down = window.take(false);
    const up = window.take(true);
    const again = window.take(false);
    const twice = window.take(true);
    const x = window.fieldCheck.measure(up.d, down.d, again.d, up.w, up.h, undefined, twice.d);
    window.sky.glass(true);
    return { ...v, ...x };
  }, v);
/** Only which side is lit, from these directions. */
const around = (p, turns) =>
  p.evaluate(
    (turns) =>
      turns.map((at) => {
        window.sky.look([0, 45, -8], 470, at, 0.1);
        const down = window.take(false, 0.5);
        const up = window.take(true, 0.5);
        return { at, ...window.fieldCheck.sides(up.d, down.d, up.w, up.h) };
      }),
    turns,
  );
/** All the way round, two and a half degrees at a time, and half a degree at a time where it changes sides. */
const round = async (p) => {
  const all = [];
  for (let i = 0; i < 144; i += 12)
    all.push(...(await around(p, Array.from({ length: 12 }, (_, k) => ((i + k) / 144) * Math.PI * 2)))); // prettier-ignore
  const turns = changes(all);
  const close = [];
  for (const t of turns)
    close.push(...(await around(p, Array.from({ length: 41 }, (_, k) => t + ((k - 20) * Math.PI) / 360)))); // prettier-ignore
  return { all, close, turns };
};

const WAYS = {
  desktop: [[470, 0.06], [470, 0.4], [470, 1], [340, 0.15]],
  phone: [[620, 0.1], [430, 0.3]],
}; // prettier-ignore
for (const kind of ["desktop", "phone"].filter((x) => !only || x === only)) {
  const phone = kind === "phone";
  const { p, scale } = await open(phone, false);
  console.log(`\n${kind}: ${WAYS[kind].length * 8} views each by day, at night and in rain; ${scale.toFixed(2)} drawn pixels to one of the page`); // prettier-ignore
  let turns = [];
  for (const [when, hour, weather, brighter] of [["by day", 8.5, "clear", 8], ["at night", 23, "clear", 6], ["in rain", 13, "rain", 9]]) {
    await set(p, { hour, weather });
    const seen = [];
    for (const [far, down] of WAYS[kind])
      for (let turn = 0; turn < 8; turn++) seen.push(await view(p, { far, down, turn }));
    const name = `${kind}, ${when}:`;
    say(judge(name, seen, { phone, night: hour === 23, brighter }));
    if (weather === "clear") {
      const it = await round(p);
      say(judgeRound(name, it.all));
      if (it.close.length) say(judgeRound(`${name} half a degree at a time where it changes,`, it.close).slice(0, 1));
      if (hour === 8.5) turns = it.turns;
    }
  } // prettier-ignore
  // With little charge the glint is amber, and there all the same.
  await set(p, { hour: 8.5, weather: "clear", charge: 6 });
  const little = [];
  for (let turn = 0; turn < 8; turn++) little.push(await view(p, { far: WAYS[kind][0][0], down: 0.1, turn })); // prettier-ignore
  say(
    judge(`${kind}, with little charge:`, little, { phone }).filter((x) =>
      /runs down|in one piece|is there|in the picture|one side only|changes sides/.test(x.name),
    ),
  );
  if (out)
    for (const [name, turn, down, hour, weather] of [["front", 0, 0.1, 15, "rain"], ["above", 0.7, 1.05, 11, "rain"], ["night", 0.6, 0.18, 23, "storm"], ["day", 2.2, 0.1, 8.5, "clear"]]) {
      await set(p, { hour, weather });
      await p.evaluate(([t, d, f]) => (window.sky.look([0, 45, -8], f, t, d), window.sky.glass(true)), [turn, down, phone ? 620 : 470]);
      await wait(500);
      await p.screenshot({ path: `${out}/field-${kind}-${name}.jpg`, type: "jpeg", quality: 88 });
    } // prettier-ignore
  await p.close();

  // With ordinary motion: once the light is clearly on the other side, the glint goes over, and one sees it go.
  const moving = await open(phone, true);
  await set(moving.p, { hour: 8.5, weather: "clear" });
  await wait(5000); // the hour and the field come up little by little
  for (const [i, turn] of turns.entries()) {
    const all = await moving.p.evaluate(async (turn) => {
      const look = (at) => window.sky.look([0, 45, -8], 470, at, 0.1);
      const next = () => new Promise((r) => requestAnimationFrame(r));
      look(turn - 0.6);
      for (const until = performance.now() + 1800; performance.now() < until; ) await next();
      look(turn + 0.6);
      const from = performance.now();
      const all = [];
      while (performance.now() - from < 2400) {
        await next();
        const t = (performance.now() - from) / 1000;
        const up = window.take(true, 0.25);
        const down = window.take(false, 0.25);
        all.push({ t, ...window.fieldCheck.sides(up.d, down.d, up.w, up.h) });
        window.sky.glass(true);
      }
      return all;
    }, turn);
    say(judgeChange(`${kind}, by day, change ${i + 1} of ${turns.length}:`, all));
  }
  if (turns.length !== 2) say([{ name: `${kind}: the change of sides was seen in motion`, ok: false, more: `${turns.length} changes found going round, not 2` }]); // prettier-ignore
  await moving.p.close();
}
say([{ name: "no fault on the page or in the shaders", ok: errors.length === 0, more: errors.slice(0, 2).join(" | ") || "none" }]); // prettier-ignore
console.log(`\n${good} of ${good + bad} passed`);
await b.close();
process.exit(bad ? 1 : 0);
