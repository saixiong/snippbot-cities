/**
 * The ways into every building of the floating city, and the people in it, in a real browser:
 * `node scripts/check-sky-ways.mjs http://127.0.0.1:5231/?sky [few | id,id,…]`. A pointer goes over each building and place,
 * "See Inside" appears over it, a click opens it with all its floors, "Exterior" shows its outside and "Back to the
 * city" leaves it. It only looks, and changes nothing in the city.
 */
import { chromium } from "playwright";

const url = process.argv[2] ?? "http://127.0.0.1:5231/?sky";
const few = process.argv[3] === "few";
const browser = await chromium.launch({
  args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"],
});
let bad = 0;
const check = (what, ok, saw = "") => {
  if (!ok) bad++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${what}  ${saw}`);
};
const errors = [];
const open = async (options, change) => {
  const page = await (
    await browser.newContext({
      viewport: { width: 1280, height: 800 },
      ...options,
    })
  ).newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  if (change)
    await page.route("**/api/skerry/state", async (route) => {
      const r = await route.fetch();
      await route.fulfill({ json: change(await r.json()) });
    });
  await page.goto(url);
  await page.waitForFunction(() => window.sky, null, { timeout: 60000 });
  await page.waitForTimeout(700);
  return page;
};

// 1. The bar is above the model and covers none of it, however wide the page is.
for (const [w, h] of [
  [1720, 1000],
  [1280, 800],
  [1024, 768],
  [768, 1024],
  [390, 844],
  [360, 640],
]) {
  const page = await open({ viewport: { width: w, height: h } });
  const rects = () =>
    page.evaluate(() =>
      [".tv-top", ".tv-canvas"].map((x) => {
        const r = document.querySelector(x).getBoundingClientRect();
        return [r.left, r.top, r.right, r.bottom].map(Math.round);
      }),
    );
  const [bar, pic] = await rects();
  await page.evaluate(() => {
    window.sky.alone("teapot");
    window.sky.step(4);
  });
  await page.waitForTimeout(900);
  const [bar2, pic2] = await rects();
  const cut = await page.evaluate(
    () =>
      [...document.querySelectorAll(".tv-top button")]
        .map((b) => b.getBoundingClientRect())
        .filter((r) => r.right > innerWidth + 1 || r.left < -1).length,
  );
  check(
    `1 the bar is above the model at ${w} x ${h}, in the city and at a building`,
    bar[3] <= pic[1] + 1 && bar2[3] <= pic2[1] + 1 && pic2[3] - pic2[1] > 150,
    `bar to ${bar[3]}, model from ${pic[1]}; at a building ${bar2[3]}, ${pic2[1]}; ${cut} buttons to scroll to`,
  );
  await page.context().close();
}

// 2. Over every building there is a button; it and a click on the building lead inside.
let page = await open();
const ids = await page.evaluate(async () => [
  ...new Set([
    ...(await (await fetch("/api/skerry/state")).json()).places.map(
      (p) => p.id,
    ),
    ...window.skyBuildings,
  ]),
]);
const only = few ? "" : (process.argv[3] ?? "");
const some = few
  ? ids.filter((_, i) => i % 26 === 0 || i < 20)
  : only
    ? only.split(",")
    : ids;
const names = await page.evaluate(async () =>
  Object.fromEntries(
    (await (await fetch("/api/skerry/state")).json()).places.map((p) => [
      p.id,
      p.name,
    ]),
  ),
);
const canvas = await page.locator(".tv-canvas").boundingBox();
const wrong = [];
const angles = {};
await page.evaluate(() => window.sky.setNames(false));
const main = page.locator(".tv-nav");
const press = (name) =>
  main.getByRole("button", { name, exact: true }).click({ timeout: 5000 });
const still = () =>
  page.evaluate(() => {
    window.sky.step(3);
    return window.sky.inspect();
  });
const slug = (x) =>
  x
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
let n = 0;
for (const id of some) {
  n++;
  try {
    await page.mouse.move(canvas.x + 3, canvas.y + 3);
    await page.evaluate((id) => {
      window.sky.alone(null);
      window.sky.step(3);
      window.sky.focus({
        kind: window.skyBuildings.includes(id) ? "building" : "place",
        id,
      });
      window.sky.step(3);
    }, id);
    // Somewhere on it, from the way the city shows it, or from the next side if another stands before it.
    let at = null;
    for (let turn = 0; turn < 8 && !at; turn++) {
      if (turn)
        await page.evaluate(() => {
          window.sky.turnBy(Math.PI / 4);
          window.sky.step(2);
        });
      const [cx, cy] = await page.evaluate(() => {
        const r = document.querySelector(".tv-canvas").getBoundingClientRect();
        const p = document.querySelector(".tv-panel").getBoundingClientRect();
        return [(r.left + p.left) / 2, (r.top + r.bottom) / 2];
      });
      for (const [dx, dy] of [
        ...[
          [0, 0],
          [0, 40],
          [0, -40],
          [30, 0],
          [-30, 0],
          [0, -90],
          [0, 80],
          [70, 0],
          [-70, 0],
          [50, -60],
          [-50, -60],
          [0, -140],
          [120, 0],
          [-120, 0],
        ],
      ]) {
        await page.mouse.move(cx + dx, cy + dy);
        await page.evaluate(() => window.sky.step(0.05));
        const said = await page.evaluate(() => {
          const e = document.querySelector(".tv-see.tv-see-on");
          return e && [e.querySelector("b,span")?.textContent, e.innerText];
        });
        if (!said) continue;
        const name = said[0] ?? "";
        const is = names[id] ? name === names[id] : slug(name) === id;
        if (is && said[1].includes("See Inside")) {
          at = [cx + dx, cy + dy];
          angles[turn] = (angles[turn] ?? 0) + 1;
          break;
        }
      }
    }
    if (!at) {
      wrong.push(`${id}: no See Inside over it`);
      continue;
    }
    // The button and the building itself in turn.
    if (n % 2) await page.locator(".tv-see button").click({ timeout: 5000 });
    else await page.mouse.click(...at);
    await page.waitForFunction(
      (id) => window.sky.inspect().alone?.id === id || null,
      id,
      { timeout: 5000 },
    );
    await main
      .getByRole("button", { name: "Exterior", exact: true })
      .waitFor({ timeout: 5000 });
    await page.waitForFunction(() => window.sky.inspect().alone?.inside, null, {
      timeout: 12000,
    });
    let x = await still();
    if (x.blend.inside !== 1 || x.alone.floor !== "all")
      wrong.push(`${id}: a click doesn't open all its floors`);
    if (!x.figures.inside) wrong.push(`${id}: its people aren't there`);
    await press("Exterior");
    x = await still();
    if (x.blend.inside !== 0 || x.alone?.id !== id)
      wrong.push(`${id}: Exterior doesn't show its outside`);
    await press("See Inside");
    x = await still();
    if (x.blend.inside !== 1) wrong.push(`${id}: See Inside doesn't open it`);
    await press("Back to the city");
    x = await still();
    if (x.alone) wrong.push(`${id}: one doesn't come back to the city`);
  } catch (e) {
    wrong.push(`${id}: ${String(e.message).split("\n")[0]}`);
  }
  if (n % 50 === 0) console.log(`      ${n} of ${some.length}`, wrong.length);
}
check(
  `2 ${some.length} buildings and places: hover, See Inside or a click, all floors, Exterior, See Inside, back`,
  !wrong.length,
  `seen from the first side ${angles[0]}, from another ${n - wrong.length - (angles[0] ?? 0)}; ${wrong.slice(0, 40).join(" | ")}`,
);

// 3. Faces, arms and legs that move: everybody in the city, and in houses.
const watch = async (where) => {
  const all = [];
  for (let i = 0; i < 24; i++) {
    all.push((await page.evaluate(() => window.sky.inspect())).figures[where]);
    await page.waitForTimeout(500);
  }
  // Others come and go. Whoever is there for nearly all of the time is looked at.
  const most = new Map();
  const seen = new Map();
  for (let i = 1; i < all.length; i++)
    all[i].who.forEach((who, n) => {
      const was = all[i - 1].who.indexOf(who);
      if (was < 0) return;
      const by = all[i].joints[n].map((v, k) =>
        Math.abs(v - all[i - 1].joints[was][k]),
      );
      most.set(who, Math.max(most.get(who) ?? 0, ...by));
      seen.set(who, (seen.get(who) ?? 0) + 1);
    });
  return {
    ...all[0],
    most: [...most].filter(([who]) => seen.get(who) > 19).map((x) => x[1]),
  };
};
await page.context().close();
// At noon, with everybody out and about.
page = await open({}, (s) => ({
  ...s,
  people: s.people.map((p, i) => ({
    ...p,
    at: s.places[i % s.places.length].id,
  })),
}));
await page.evaluate(() => {
  window.sky.setHour(12);
  window.sky.look([-60, 3, 50], 45, 0.4, 0.5);
  window.sky.step(3);
});
const street = await watch("street");
check(
  "3 whoever passes near by in the street has a face, and moves arms and legs",
  street.many > 5 &&
    street.faces === street.many &&
    street.most.every((m) => m > 0.03),
  `${street.many} people, ${street.most.length} of them all the time, the least moves ${Math.min(...street.most).toFixed(2)}`,
);
const city = await watch("city");
check(
  "3 everybody with a name in the city has a face, and moves arms and legs within 12 seconds",
  city.many > 15 &&
    city.faces === city.many &&
    city.most.every((m) => m > 0.03),
  `${city.many} people, the least moves ${Math.min(...city.most).toFixed(2)}`,
);
for (const id of ["teapot", "castle", "the-left-glove", "gardens"]) {
  await page.evaluate((id) => window.sky.alone(id), id);
  await page.waitForFunction(() => window.sky.inspect().figures.inside);
  await page.waitForTimeout(2500);
  const f = await watch("inside");
  const does = await page.evaluate(() =>
    window.sky.seen().floors.flatMap((x) => x.people.map((p) => p.does)),
  );
  check(
    `3 everybody in ${id} has a face, does something and moves`,
    f.many > 0 &&
      f.faces === f.many &&
      f.most.every((m) => m > 0.01) &&
      does.every(Boolean),
    `${f.many} people, the least moves ${Math.min(...f.most).toFixed(2)}; ${[...new Set(does)].join(", ")}`,
  );
}
await page.context().close();
check("no page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
process.exit(bad ? 1 : 0);
