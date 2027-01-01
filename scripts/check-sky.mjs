/**
 * The drawing of the floating city in a real browser: `node scripts/check-sky.mjs http://127.0.0.1:5231/?sky`
 * needs the page of server/skerry_page.py. It only looks, and changes nothing in the city.
 */
import { chromium } from "playwright";

const url = process.argv[2] ?? "http://127.0.0.1:5231/?sky";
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
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    ...options,
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  if (change)
    await page.route("**/api/skerry/state", async (route) => {
      const r = await route.fetch();
      await route.fulfill({ json: change(await r.json()) });
    });
  await page.goto(url);
  await page.waitForFunction(() => window.sky, null, { timeout: 60000 });
  await page.waitForTimeout(500);
  return page;
};
/** What is drawn, with every spot on the picture as a spot on the page: the bar is above the picture. */
const see = (page) =>
  page.evaluate(() => {
    const x = window.sky.inspect();
    const { left, top } = document
      .querySelector(".tv-canvas")
      .getBoundingClientRect();
    for (const l of [x.places, x.people, x.named])
      for (const o of l) o.at = [o.at[0] + left, o.at[1] + top];
    return x;
  });
const far = (a, b) => Math.hypot(a.train.x - b.train.x, a.train.z - b.train.z);
const storm = (n) => (s) => ({ ...s, city: { ...s.city, storm: n } });

let page = await open({}, storm(45));
let was = await see(page);
await page.waitForTimeout(2500);
let now = await see(page);
check("the train moves by itself", far(was, now) > 3, far(was, now).toFixed(1));
check(
  "and is over the street",
  now.train.y - now.train.street > 9,
  (now.train.y - now.train.street).toFixed(1),
);
for (const [name, hour] of [
  ["day", 14.5],
  ["dusk", 18.7],
  ["night", 23],
]) {
  await page.evaluate((h) => window.sky.setHour(h), hour);
  await page.evaluate(() => window.sky.step(7));
  const { crown } = await see(page);
  const [foot, tip] = crown.tower;
  check(
    `the cloud is round the tallest tower by ${name}`,
    crown.off < 3 &&
      crown.wide < 40 &&
      crown.low > foot - 16 &&
      crown.high < tip,
    JSON.stringify(crown),
  );
}
// Up and down again: each drawing gives its context back.
const kept = [];
for (let i = 0; i < 6; i++) {
  kept.push(
    await page.evaluateHandle(() =>
      document.querySelector(".tv-canvas").getContext("webgl2"),
    ),
  );
  await page.getByRole("button", { name: "Down to Snippville" }).click();
  await page.waitForFunction(() => !window.sky);
  await page
    .getByRole("button", { name: /High Skerry|floating city/i })
    .first()
    .click();
  await page.waitForFunction(() => window.sky, null, { timeout: 60000 });
}
const gone = await Promise.all(
  kept.map((x) => x.evaluate((gl) => gl.isContextLost())),
);
check(
  "a closed drawing gives its context back",
  gone.every(Boolean),
  gone.join(),
);
await page.getByRole("button", { name: /^Ride the train/ }).click();
check(
  "Names is away while riding, since it would do nothing",
  (await page.getByRole("button", { name: "Names" }).count()) === 0,
);
await page.context().close();

// Every building has a name, and a pointer finds the right one.
page = await open({});
await page.getByRole("tab", { name: "Buildings" }).click();
await page.getByLabel("Find a building").fill("pigeon post");
await page.getByRole("button", { name: /The Pigeon Post/ }).click();
await page.evaluate(() => window.sky.step(3));
await page.waitForTimeout(2500);
const names = (await see(page)).named;
check(
  "a building found in the panel is shown in the city, with its neighbours' names",
  names.some((x) => x.id === "the-pigeon-post") && names.length > 3,
  names.map((x) => x.id).join(),
);
const other = names.find(
  (x) => x.id !== "the-pigeon-post" && x.at[0] < 860 && x.at[1] > 120,
);
await page.mouse.click(...other.at);
await page.waitForTimeout(300);
check(
  "and a press on a name opens that building",
  (
    await page
      .locator("h2.tv-h2")
      .first()
      .evaluate((e) => e.firstChild.data)
  )
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") === other.id,
  other.id,
);
// Now on the walls themselves: whatever is in the middle of its own picture.
for (const [name, id] of [
  ["a shop", "the-tiny-theatre"],
  ["a noble house", "house-calloway"],
  ["a tower of the wall", "the-pepperpot"],
  ["a lighthouse on its rock", "the-outer-light"],
  ["a tower of the castle", "the-treasury"],
]) {
  // A press on a building shows it alone; from there one goes back to the city first.
  await page.evaluate(() => window.sky.alone(null));
  await page.getByRole("button", { name: "Whole city" }).click();
  await page.evaluate((id) => {
    window.sky.select(null);
    window.sky.setNames(false);
    window.sky.focus({ kind: "building", id });
  }, id);
  await page.waitForTimeout(2600);
  // The middle of what the header, the panel and the buttons leave free.
  const panel = await page.locator(".tv-panel").boundingBox();
  const stage = await page.locator(".tv-stage").boundingBox();
  await page.mouse.click(panel.x / 2, stage.y + stage.height / 2);
  await page.waitForTimeout(300);
  const got = await page.locator("h2.tv-h2").first().textContent();
  check(
    `a press on ${name} opens it`,
    got
      .toLowerCase()
      .replace(/[^a-z]+/g, "-")
      .startsWith(id),
    got,
  );
}
check(
  "and no tab of the panel is cut off",
  await page.evaluate(() =>
    [...document.querySelectorAll(".tv-tabs button")].every(
      (e) => e.scrollWidth <= e.clientWidth,
    ),
  ),
);
await page.context().close();

// The city by itself: a citizen who went out is drawn at that door, and its figures fit the panel.
const out = (s) => ({
  ...s,
  names: { ...s.names, "the-tiny-theatre": "The Tiny Theatre" },
  people: s.people.map((p) =>
    p.id === "mott" ? { ...p, at: "the-tiny-theatre" } : p,
  ),
});
for (const [on, options] of [
  ["", {}],
  [" on a phone", { viewport: { width: 390, height: 844 }, isMobile: true }],
]) {
  page = await open(options, out);
  await page.getByRole("tab", { name: "Citizens" }).click();
  await page.getByRole("button", { name: /^Mott/ }).click();
  await page.waitForTimeout(2600);
  const mott = (await see(page)).people.find((p) => p.id === "mott");
  const { width, height } = page.viewportSize();
  check(
    `a citizen at a building is drawn at its door${on}`,
    mott?.place === "the-tiny-theatre" &&
      mott.at[0] > 0 &&
      mott.at[0] < width &&
      mott.at[1] > 0 &&
      mott.at[1] < height,
    JSON.stringify(mott),
  );
  await page.getByRole("button", { name: "The Tiny Theatre" }).first().click();
  check(
    `and is listed in that building${on}`,
    // The register of buildings is fetched the first time it is needed.
    await page
      .getByRole("button", { name: /Mott Darrow/ })
      .waitFor({ timeout: 8000 })
      .then(
        () => true,
        () => false,
      ),
  );
  const fits = () =>
    page.evaluate(() => {
      const b = document.querySelector(".tv-body");
      return b.scrollWidth <= b.clientWidth;
    });
  check(`its business fits the panel${on}`, await fits());
  await page.getByRole("tab", { name: "Places" }).click();
  await page.getByRole("button", { name: /How the city is doing/ }).click();
  check(`how the city is doing fits the panel${on}`, await fits());
  const lines = await page.getByRole("slider").count();
  if (lines) {
    await page.getByText("The same as a table").click();
    check(`and its table scrolls inside it${on}`, await fits());
    const l = page.getByRole("slider").first();
    await l.scrollIntoViewIfNeeded();
    const before = await l.getAttribute("aria-valuetext");
    const r = await l.boundingBox();
    await page.mouse.move(r.x + 6, r.y + r.height / 2);
    check(
      `a pointer on a line reads another day${on}`,
      before !== (await l.getAttribute("aria-valuetext")),
      before,
    );
  } else
    check(`there are days to show${on}`, false, "let the city live 3 days");
  await page.getByRole("tab", { name: "Record" }).click();
  await page.getByRole("button", { name: "The city by itself" }).click();
  check(`what the city did by itself is told${on}`, await fits());
  await page.context().close();
}

page = await open({}, storm(0));
was = await see(page);
await page.waitForTimeout(2000);
now = await see(page);
check("with no storm the train stands still", far(was, now) === 0);
await page.context().close();

page = await open({ reducedMotion: "reduce" }, storm(45));
await page.evaluate(() => window.sky.setHour(14.5));
await page.waitForTimeout(700);
was = await see(page);
await page.evaluate(() => window.sky.setHour(23));
await page.waitForTimeout(700);
now = await see(page);
check(
  "less motion: night thins the crowd at once",
  now.crowd < was.crowd * 0.7,
  `${was.crowd} to ${now.crowd}`,
);
await page.evaluate(() =>
  window.sky.play("gardens", [{ who: "pim", name: "Pim", text: "Beans!" }]),
);
was = await see(page);
await page.waitForTimeout(1500);
now = await see(page);
check("less motion: a talk moves nothing else", far(was, now) === 0);
await page.waitForTimeout(2500);
check(
  "and it still ends by itself",
  (await page.locator(".tv-bub").evaluate((e) => e.style.opacity)) === "0",
);
await page.context().close();

page = await open({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 2,
});
const at = (await see(page)).places.find((p) => p.id === "castle").at;
await page.touchscreen.tap(...at);
await page.waitForTimeout(600);
check(
  "on a phone a tap on the castle opens it",
  (await page.locator("h2.tv-h2").first().textContent()) ===
    "Cloudcrown Castle",
);
check(
  "and no tab is cut off there either",
  await page.evaluate(() =>
    [...document.querySelectorAll(".tv-tabs button")].every(
      (e) => e.scrollWidth <= e.clientWidth,
    ),
  ),
);
const wide = await page.evaluate(
  () => document.documentElement.scrollWidth <= innerWidth,
);
check("and nothing runs off the side", wide);
const [head, strip] = await page.evaluate(() =>
  [".tv-head", ".tv-strip"].map((x) => {
    const r = document.querySelector(x).getBoundingClientRect();
    return [r.top, r.bottom];
  }),
);
check(
  "and the buttons are under the header",
  strip[0] >= head[1] - 1,
  `${head[1]} ${strip[0]}`,
);
await page.context().close();
// The 3D part doesn't arrive.
const context = await browser.newContext();
page = await context.newPage();
let cut = true;
await page.route(/mount.*\.js/, (r) => (cut ? r.abort() : r.continue()));
await page.goto(url);
await page.getByText("didn't load").waitFor();
check(
  "a drawing that doesn't arrive isn't blamed on the browser",
  (await page.getByText("This browser can't").count()) === 0,
);
cut = false;
await page.getByRole("button", { name: "Load the page again" }).click();
const back = await page
  .waitForFunction(() => window.sky?.inspect().crown, null, { timeout: 30000 })
  .then(
    () => true,
    () => false,
  );
check("and loading the page again brings the city back", back);
page = await open({ viewport: { width: 390, height: 844 } });
await page.getByRole("tab", { name: "Record" }).click();
await page.getByRole("button", { name: "Put the city back" }).click();
const yes = page.getByRole("button", { name: "Yes, erase what I did" });
const keep = page.getByRole("button", { name: "Keep it" });
const [a1, b1] = [await yes.boundingBox(), await keep.boundingBox()];
check(
  "putting the city back asks first, and both answers fit a phone",
  a1.height >= 36 && b1.height >= 36 && b1.x + b1.width <= 390 && a1.x >= 0,
  `${Math.round(a1.width)}x${Math.round(a1.height)}, ${Math.round(b1.width)}x${Math.round(b1.height)}`,
);
await keep.click();
await page.getByRole("tab", { name: "Places" }).click();
const [title, text] = await page
  .getByRole("button", { name: /How the city is doing/ })
  .evaluate((b) =>
    [...b.querySelectorAll(".tv-grow > *")].map((x) =>
      x.getBoundingClientRect().toJSON(),
    ),
  );
check(
  "the way to its figures has its text under its name",
  text.top >= title.bottom - 1,
);
const inside = await browser.newPage();
await inside.setContent(
  `<iframe src="${url}" width="600" height="400"></iframe>`,
);
await inside.waitForTimeout(1500);
const frame = inside.frames().find((f) => f !== inside.mainFrame());
const seen = await frame
  .evaluate(() => document.body?.innerText ?? "")
  .catch(() => "");
check("another page can't show it inside itself", !/High Skerry/.test(seen));
check("no page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
process.exit(bad ? 1 : 0);
