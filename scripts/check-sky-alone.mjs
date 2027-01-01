/**
 * The controls, the view of one building, its inside, the first-person views, the weather and the force field of the
 * floating city, in a real browser: `node scripts/check-sky-alone.mjs http://127.0.0.1:5231/?sky [few]`.
 * It opens every building and place, unless `few` is given. It raises the force field, so give it a city to try
 * things on: `server/skerry_page.py` with a folder of its own.
 */
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

const data = async (name) =>
  JSON.parse(
    await readFile(
      new URL(
        `../server/cities/data/${name}.json`,
        import.meta.url,
      ),
    ),
  );
const floorsOf = Object.fromEntries([
  ...(await data("skerry_houses")).map((r) => [r[0], r[7]]),
  ...Object.entries(await data("skerry_spots")).map(([id, r]) => [id, r[2]]),
]);

const url = process.argv[2] ?? "http://127.0.0.1:5231/?sky";
const few = process.argv[3] === "few";
const api = new URL("/api/skerry/", url).href;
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
      // The page may be shut while it still asks.
      const r = await route.fetch().catch(() => null);
      if (r) await route.fulfill({ json: change(await r.json()) });
    });
  await page.goto(url);
  await page.waitForFunction(() => window.sky, null, { timeout: 60000 });
  await page.waitForTimeout(700);
  return page;
};
/** What is drawn, with every spot on the picture as a spot on the page: the bar is above the picture. */
const see = (page) =>
  page.evaluate(() => {
    const x = window.sky.inspect();
    const { left, top } = document
      .querySelector(".tv-canvas")
      .getBoundingClientRect();
    const by = (p) => [p[0] + left, p[1] + top];
    for (const l of [x.places, x.people, x.named, x.alone?.inside ?? []])
      for (const o of l) o.at = by(o.at);
    if (x.alone) {
      const [a, b, c, d] = x.alone.box;
      x.alone.box = [...by([a, b]), ...by([c, d])];
    }
    return x;
  });
const dist = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const title = (page) => page.locator("h2.tv-h2").first().textContent();
const button = (page, name) =>
  page.locator(".tv-nav").getByRole("button", { name, exact: true });
const height = (x) => x.alone.box[3] - x.alone.box[1];

// 1. Space and drag.
let page = await open({});
const mid = [430, 420];
const drag = async (dx, dy) => {
  await page.mouse.move(...mid);
  await page.mouse.down();
  await page.mouse.move(mid[0] + dx, mid[1] + dy, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(1200);
};
let was = await see(page);
await page.mouse.move(...mid);
await page.keyboard.down("Space");
await drag(180, 60);
await page.keyboard.up("Space");
let now = await see(page);
check(
  "1 space and drag moves the picture",
  dist(was.aim, now.aim) > 20 && !now.alone,
  dist(was.aim, now.aim).toFixed(1),
);
const flat = (x) => Math.atan2(x.eye[0] - x.aim[0], x.eye[2] - x.aim[2]);
check(
  "1 and does not turn it",
  Math.abs(flat(was) - flat(now)) < 0.02,
  (flat(was) - flat(now)).toFixed(3),
);
was = now;
await drag(180, 0);
now = await see(page);
check(
  "1 a drag without space still turns it",
  dist(was.aim, now.aim) < 1 && Math.abs(flat(was) - flat(now)) > 0.3,
  (flat(was) - flat(now)).toFixed(2),
);
// The bar is let go with another key down, or while the window is away: neither may leave it stuck.
for (const [what, letGo] of [
  [
    "let go with Control down",
    async () => {
      await page.keyboard.down("Control");
      await page.keyboard.up("Space");
      await page.keyboard.up("Control");
    },
  ],
  [
    "let go under Command, as a Mac tells it",
    async () => {
      await page.keyboard.down("Meta");
      await page.keyboard.up("Meta");
    },
  ],
  [
    "let go in another window",
    async () => {
      await page.evaluate(() => window.dispatchEvent(new Event("blur")));
      await page.keyboard.up("Space");
    },
  ],
]) {
  await page.mouse.move(...mid);
  await page.keyboard.down("Space");
  await letGo();
  was = await see(page);
  await drag(120, 0);
  now = await see(page);
  await page.keyboard.up("Space");
  check(
    `1 the space bar, ${what}, isn't stuck`,
    dist(was.aim, now.aim) < 1 && Math.abs(flat(was) - flat(now)) > 0.2,
  );
}
await page.getByRole("tab", { name: "Buildings" }).click();
await page.getByLabel("Find a building").fill("");
await page.getByLabel("Find a building").pressSequentially("pigeon post");
check(
  "1 space still types a space",
  (await page.getByLabel("Find a building").inputValue()) === "pigeon post",
);

// 2 and 3. What is pressed becomes the middle of the zoom; a building is shown alone.
await page.getByRole("button", { name: "Whole city" }).click();
await page.evaluate(() => window.sky.setNames(false));
await page.waitForTimeout(1600);
was = await see(page);
await page.mouse.click(120, 560); // the sky beside the city, or its rock
await page.waitForTimeout(600);
for (const [what, at] of [
  ["the street or whatever is there", null],
  ["a place", "teapot"],
]) {
  await page.evaluate(() => window.sky.alone(null));
  await page.getByRole("button", { name: "Whole city" }).click();
  await page.waitForTimeout(1600);
  was = await see(page);
  const p = at
    ? was.places.find((x) => x.id === at).at
    : [was.places.find((x) => x.id === "tree").at[0] + 40, 0];
  if (!at) p[1] = was.places.find((x) => x.id === "tree").at[1] + 60;
  await page.mouse.click(...p);
  await page.waitForTimeout(1300);
  const got = await see(page);
  if (got.alone) await button(page, "Back to the city").click();
  await page.waitForTimeout(1300);
  now = await see(page);
  check(
    `2 a press on ${what} is the new middle of the zoom`,
    dist(was.aim, now.aim) > 5,
    now.aim.map((v) => v.toFixed(0)).join(),
  );
  const eye = now.eye;
  await page.mouse.move(...mid);
  await page.mouse.wheel(0, -400);
  await page.waitForTimeout(1200);
  const nearer = await see(page);
  check(
    "2 and the wheel goes to it",
    dist(nearer.eye, now.aim) < dist(eye, now.aim) * 0.9 &&
      dist(nearer.aim, now.aim) < 0.5,
    `${dist(eye, now.aim).toFixed(0)} to ${dist(nearer.eye, now.aim).toFixed(0)}`,
  );
}
await page.getByRole("button", { name: "Whole city" }).click();
await page.waitForTimeout(1600);
was = await see(page);
await page.mouse.click(...was.places.find((x) => x.id === "teapot").at);
await page.waitForTimeout(1300);
await page.waitForFunction(() => !window.sky.inspect().blend.moving);
now = await see(page);
check(
  "3 a press on a building shows it alone",
  now.alone?.id === "teapot",
  await title(page),
);
check(
  "3 and opens it, with all its floors",
  now.blend.inside === 1 && now.alone.floor === "all" && now.alone.floors === 3,
);
const free = 800 - 105;
check(
  "3 and large",
  height(now) > free * 0.4 && now.alone.box[0] > 0 && now.alone.box[2] < 860,
  now.alone.box.map(Math.round).join(),
);
await page.mouse.move(...mid);
await page.mouse.wheel(0, -300);
await page.waitForTimeout(1000);
let big = await see(page);
check(
  "3 the wheel brings it nearer",
  height(big) > height(now) * 1.1,
  `${height(now).toFixed(0)} to ${height(big).toFixed(0)}`,
);
await page.mouse.wheel(0, 900);
await page.waitForTimeout(1000);
let small = await see(page);
check(
  "3 and farther",
  height(small) < height(big) * 0.8,
  height(small).toFixed(0),
);
await drag(150, 0);
now = await see(page);
check(
  "3 the mouse turns it",
  Math.abs(now.alone.turn - small.alone.turn) > 0.4,
  (now.alone.turn - small.alone.turn).toFixed(2),
);

// 4. Outside and inside.
await button(page, "Exterior").click();
await page.waitForTimeout(1500);
check("4 Exterior closes it", !(await see(page)).alone.inside);
await button(page, "See Inside").click();
await page.waitForFunction(() => window.sky.inspect().alone?.inside);
now = await see(page);
check(
  "4 the inside has its people",
  now.alone.inside.length > 0,
  now.alone.inside.map((x) => `${x.name} ${x.tie}`).join(),
);
await button(page, "Exterior").click();
await page.waitForTimeout(1500);
check("4 and back outside", !(await see(page)).alone.inside);
await page.keyboard.press("Escape");
await page.waitForTimeout(300);
check("4 Escape goes back to the city", !(await see(page)).alone);

// 4. Floors: as many as the city's register says, each to be looked at by itself.
await page.evaluate(() => window.sky.alone("the-left-glove"));
await page.waitForFunction(() => window.sky.inspect().blend.inside === 1);
const list = page.getByRole("group", { name: "Floors" }).getByRole("button");
now = await see(page);
check(
  "4 all its floors are there, and a button for each",
  now.alone.floors === floorsOf["the-left-glove"] &&
    (await list.count()) === now.alone.floors + 1,
  `${now.alone.floors} floors`,
);
await list.filter({ hasText: "3rd floor" }).click();
await page.waitForTimeout(1500);
let third = await see(page);
check(
  "4 a floor by itself is larger",
  third.alone.floor === 2 && third.far < now.far * 0.9,
  `from ${now.far.toFixed(0)} to ${third.far.toFixed(0)} off`,
);
await page.locator("canvas").first().focus();
await page.keyboard.press("PageUp");
check("4 Page Up goes up a floor", (await see(page)).alone.floor === 3);
await page.keyboard.press("PageDown");
await page.keyboard.press("PageDown");
check("4 Page Down goes down", (await see(page)).alone.floor === 1);
await list.first().click();
await page.waitForTimeout(1500);
now = await see(page);
await page.mouse.click(
  (now.alone.box[0] + now.alone.box[2]) / 2,
  now.alone.box[1] + (now.alone.box[3] - now.alone.box[1]) * 0.12,
);
third = (await see(page)).alone.floor;
check("4 a press on a floor of the house goes to it", third >= 4, third);

// Presses while something is still on its way.
const middle = (x, y = 0.5) => [
  (x.alone.box[0] + x.alone.box[2]) / 2,
  x.alone.box[1] + (x.alone.box[3] - x.alone.box[1]) * y,
];
await page.evaluate(() => window.sky.floor("all"));
await page.waitForTimeout(2000);
await page.mouse.click(...middle(now, 0.3));
const upper = (await see(page)).alone.floor;
await page.evaluate(() => window.sky.floor("all"));
await page.waitForTimeout(2000);
await page.evaluate(() => window.sky.floor(0));
await page.waitForTimeout(250);
await page.mouse.click(...middle(now, 0.3)); // where a floor lifts off
await page.waitForTimeout(1800);
let low = await see(page);
check(
  "4 a floor that lifts off can't be pressed",
  upper > 1 && low.alone.floor === 0 && low.aim[1] < now.aim[1],
  `floor ${upper} was there; floor ${low.alone.floor}, ${low.aim[1].toFixed(1)} high, the house ${now.aim[1].toFixed(1)}`,
);
await page.evaluate(() => window.sky.setNames(true));
const flight = async (press) => {
  await page.evaluate(() => window.sky.look([-60, 3, 50], 45, 0.4, 0.5));
  await page.waitForTimeout(400);
  const seen = (await see(page)).named.filter(
    (x) => x.at[0] > 60 && x.at[0] < 800 && x.at[1] > 130 && x.at[1] < 620,
  );
  await press(seen);
  await page.waitForTimeout(4500);
  return [await see(page), seen];
};
let [once, names_] = await flight((s) => page.mouse.click(...s[0].at));
const [twice] = await flight((s) =>
  page.mouse.click(...s[0].at, { clickCount: 2, delay: 40 }),
);
check(
  "3 a double click does what a click does",
  twice.alone?.id === names_[0].id &&
    dist(once.aim, twice.aim) < 0.05 &&
    Math.abs(once.alone.turn - twice.alone.turn) < 0.02,
  `${twice.alone?.id}, ${dist(once.aim, twice.aim).toFixed(2)} off, turned ${(once.alone.turn - twice.alone.turn).toFixed(2)} more`,
);
let other;
const [then] = await flight(async (s) => {
  await page.mouse.click(...s[0].at);
  await page.waitForTimeout(200);
  other = (await see(page)).named.find(
    (x) => x.id !== s[0].id && x.at[0] > 60 && x.at[0] < 800 && x.at[1] > 130,
  );
  if (other) await page.mouse.click(...other.at);
});
check(
  "3 on the flight to one building another can be pressed",
  other && then.alone?.id === other.id && !then.blend.moving,
  `${other?.id}: ${then.alone?.id}`,
);
const [held] = await flight(async (s) => {
  await page.mouse.click(...s[0].at);
  await page.mouse.move(430, 420);
  await page.mouse.down();
  await page.mouse.move(530, 420, { steps: 5 });
  await page.waitForTimeout(3000);
  await page.mouse.up();
});
check(
  "3 turned by hand on the flight, it stays as it was turned",
  Math.abs(held.alone.turn - once.alone.turn) > 0.1,
  (held.alone.turn - once.alone.turn).toFixed(2),
);
await page.mouse.move(430, 200);
await page.mouse.down();
await page.mouse.move(430, 760, { steps: 6 });
await page.mouse.up();
await page.waitForTimeout(2500);
check(
  "3 seen from straight above it comes to rest",
  !(await see(page)).blend.moving,
);
await page.evaluate(() => window.sky.alone("the-left-glove"));
await page.waitForTimeout(3500);
await button(page, "Exterior").click();
await page.waitForTimeout(2500);
await button(page, "See Inside").click();
let mids = 0;
for (let i = 0; i < 400 && !mids; i++) {
  const x = await see(page);
  if (x.blend.inside > 0.6 && x.blend.inside < 0.8) {
    await page.mouse.click(...middle(x, 0.9));
    mids = x.blend.inside;
  }
}
now = await see(page);
check(
  "4 a floor can be pressed while the house still opens",
  mids > 0 && now.alone.floor !== "all",
  `${(mids * 100).toFixed(0)}% open, floor ${now.alone.floor}`,
);
await page.evaluate(() => window.sky.floor("all"));
await page.waitForTimeout(2000);

// The moves between them: from picture to picture nothing jumps, also when one changes one's mind.
const film = async (what, ms, ...acts) => {
  const all = await page.evaluate(
    async ([ms, acts]) => {
      const all = [];
      let on = true;
      const each = (t) => {
        const x = window.sky.inspect();
        all.push({ t, eye: x.eye, to: x.to, far: x.far, ...x.blend });
        if (on) requestAnimationFrame(each);
      };
      requestAnimationFrame(each);
      for (const [wait, code] of acts) {
        await new Promise((r) => setTimeout(r, wait));
        new Function(code)();
      }
      await new Promise((r) => setTimeout(r, ms));
      on = false;
      return all;
    },
    [ms, acts],
  );
  // From one shown picture to the next, however long it took: how far the eye goes, against how far off
  // what it looks at is, how much it turns, and how much of a picture gives way to another.
  let [eye, turn, pic, wait] = [0, 0, 0, 0];
  for (let i = 1; i < all.length; i++) {
    const [a, b] = [all[i - 1], all[i]];
    wait = Math.max(wait, b.t - a.t);
    eye = Math.max(eye, dist(a.eye, b.eye) / Math.max(a.far, b.far));
    turn = Math.max(turn, dist(a.to, b.to) * 57.3);
    pic = Math.max(
      pic,
      Math.abs(a.alone - b.alone),
      // With the city there alone, what the building looked like doesn't matter.
      a.alone && b.alone ? Math.abs(a.inside - b.inside) : 0,
    );
  }
  const last = all.at(-1);
  check(
    `4 smooth: ${what}`,
    eye < 0.15 && turn < 6 && pic < 0.1 && !last.moving,
    `from picture to picture at most: the eye goes ${(eye * 100).toFixed(1)}% of its distance and turns ${turn.toFixed(1)} degrees, ${(pic * 100).toFixed(0)}% gives way; ${all.length} pictures, the longest ${wait.toFixed(0)} ms`,
  );
};
const click = (name) =>
  `[...document.querySelectorAll("button")].find((b) => b.textContent.trim() === ${JSON.stringify(name)}).click()`;
await page.evaluate(() => window.sky.setNames(false));
await film("out of the house to the city", 3500, [
  0,
  click("Back to the city"),
]);
await film("the whole city", 3500, [0, click("Whole city")]);
await film("from the city into a building", 6500, [
  0,
  'window.sky.alone("the-red-lantern")',
]);
await film("out of it", 3500, [0, click("Exterior")]);
await film("into it", 3500, [0, click("See Inside")]);
await film(
  "to a floor and to another",
  3000,
  [0, "window.sky.floor(2)"],
  [300, "window.sky.floor(0)"],
);
await film(
  "in, out and in again before it is done",
  4000,
  [0, click("Exterior")],
  [350, click("See Inside")],
  [350, click("Exterior")],
);
await film(
  "to another, and back to the city on the way",
  4500,
  [0, 'window.sky.alone("cogworks")'],
  [600, 'window.sky.alone("the-needle")'],
  [700, "window.sky.alone(null)"],
);
await page.keyboard.press("Escape");

// From one building to another, and back: to the city near the second.
const cityAt = async (id) => {
  await page.evaluate((id) => {
    window.sky.alone(id);
    window.sky.alone(null);
    window.sky.step(4);
  }, id);
  return (await see(page)).aim;
};
const [one, two] = [await cityAt("teapot"), await cityAt("landing")];
await page.evaluate(() => {
  window.sky.alone("teapot");
  window.sky.focus({ kind: "place", id: "landing" });
  window.sky.alone(null);
  window.sky.step(4);
});
const back = (await see(page)).aim;
check(
  "3 back from the second of two buildings one is near the second",
  dist(one, two) > 5 && dist(back, two) < 0.5,
  back.map((v) => v.toFixed(0)).join(),
);
check("3 every building has a model of its own", !now.missing.length);

const state = await (await fetch(api + "state")).json();
const ids = [
  ...new Set([
    ...state.places.map((p) => p.id),
    ...(await page.evaluate(() => window.skyBuildings)),
  ]),
];
check("there are 770 of them", ids.length === 770, ids.length);
const some = few ? ids.filter((_, i) => i % 26 === 0) : ids;
const wrong = [];
let least = [1e9, ""];
let folk = 0;
for (const id of some) {
  // The page and the drawing do it, as a press on it does; the people are compared with the city's own answer.
  await page.evaluate((id) => window.sky.alone(id), id);
  await page.evaluate(() => window.sky.step(2));
  const out = (await see(page)).alone;
  if (out?.id !== id) {
    wrong.push(`${id}: not shown`);
    continue;
  }
  const [x0, y0, x1, y1] = out.box;
  const size = Math.max((x1 - x0) / 833, (y1 - y0) / 580);
  if (size < least[0]) least = [size, id];
  if (size < 0.45) wrong.push(`${id}: small, ${size.toFixed(2)}`);
  if (out.triangles < 20) wrong.push(`${id}: ${out.triangles} triangles`);
  const inside = await page
    .waitForFunction(
      (id) => {
        const a = window.sky.inspect().alone;
        return a?.id === id && a.inside;
      },
      id,
      { timeout: 9000 },
    )
    .then(() => page.evaluate(() => window.sky.step(2))) // the eye is on its way in
    .then(async () => (await see(page)).alone.inside)
    .catch(() => null);
  const drawn = await see(page);
  const many = drawn.alone?.floors;
  if (drawn.alone?.floor !== "all") wrong.push(`${id}: not all its floors`);
  const f = drawn.figures.inside;
  if (f?.faces !== f?.many || f?.many !== inside?.length)
    wrong.push(`${id}: ${f?.faces} faces on ${f?.many} of ${inside?.length}`);
  if (many !== floorsOf[id])
    wrong.push(`${id}: ${many} floors, not ${floorsOf[id]}`);
  const books = await (await fetch(`${api}inside?of=${id}`)).json();
  const list = (l) =>
    l
      .map((x) => `${x.name}/${x.tie}`)
      .sort()
      .join();
  if (!inside?.length) wrong.push(`${id}: nobody inside`);
  // A visitor can have come or gone since; who owns, keeps, works or lives there can't.
  else if (
    list(inside.filter((x) => x.tie !== "visits")) !==
    list(books.people.filter((x) => x.tie !== "visits"))
  )
    wrong.push(`${id}: ${list(inside)} is not ${list(books.people)}`);
  else {
    folk += inside.length;
    const off = inside.filter(
      (x) => x.at[0] < 0 || x.at[0] > 860 || x.at[1] < 60 || x.at[1] > 800,
    );
    if (off.length) wrong.push(`${id}: ${off[0].name} is off the picture`);
  }
}
check(
  `3, 4 ${some.length} buildings and places: a model, large, and inside whoever the city's books tie to it`,
  !wrong.length,
  `${folk} people; the smallest takes ${(least[0] * 100).toFixed(0)}% (${least[1]}) ${wrong.slice(0, 6).join(" | ")}`,
);
await page.evaluate(() => window.sky.alone(null));

// 5. The currency.
const said = [];
for (const tab of ["Places", "Buildings", "Citizens", "Agents", "Record"]) {
  await page.getByRole("tab", { name: tab }).click();
  said.push(await page.locator("body").innerText());
}
await page.getByRole("tab", { name: "Citizens" }).click();
await page.getByRole("button", { name: /^Mott/ }).click();
said.push(await page.locator("body").innerText());
said.push(JSON.stringify(state));
check("5 nothing says silver bit", !/silver[ _-]?bit/i.test(said.join()));
check("5 and snippbits are there", /snippbit/i.test(said.join()));

// 6. First-person views.
for (const [name, view] of [
  ["Balloon ride", "balloon"],
  ["Observatory", "observatory"],
]) {
  await page.getByRole("button", { name }).first().click();
  await page.waitForTimeout(500);
  was = await see(page);
  await page.evaluate(() => window.sky.step(12));
  now = await see(page);
  check(
    `6 ${name}: with one's own eyes`,
    now.view === view,
    now.eye.map(Math.round).join(),
  );
  if (view === "balloon")
    check(
      "6 and the balloon flies",
      dist(was.eye, now.eye) > 5,
      dist(was.eye, now.eye).toFixed(1),
    );
  await page.mouse.move(...mid);
  await page.mouse.wheel(0, -400);
  await page.waitForTimeout(900);
  const near = await see(page);
  check(
    "6 the wheel looks closer",
    near.fov < now.fov * 0.9,
    `${now.fov.toFixed(0)} to ${near.fov.toFixed(0)}`,
  );
  await button(page, "Back to the city").click();
  check("6 and back", (await see(page)).view === null);
}
await page.context().close();

// 7. Weather, as the city says it.
const sky =
  (weather, on = false) =>
  (s) => ({ ...s, weather, field: { ...s.field, on } });
for (const [weather, on] of [
  ["clear", false],
  ["cloud", false],
  ["rain", false],
  ["snow", false],
  ["storm", false],
  ["storm", true],
]) {
  page = await open({}, sky(weather, on));
  await page.evaluate(() => window.sky.step(14));
  const w = (await see(page)).weather;
  check(
    `7 ${weather}${on ? " under the force field" : ""}`,
    (weather === "rain" || weather === "storm") === w.rain > 0.3 &&
      (weather === "snow") === w.snow > 0.5 &&
      (weather === "storm") === w.bolts > 0 &&
      on === w.field > 0.5,
    JSON.stringify(w),
  );
  await page.context().close();
}

// 8. The device itself, through the page.
page = await open({});
await page.getByRole("button", { name: /Force field/ }).click();
check("8 the header opens the device", (await title(page)) === "Wind House");
const on = async () => (await (await fetch(api + "state")).json()).field.on;
if (await on()) {
  await page.getByRole("button", { name: /Lower the force field/ }).click();
  await page.waitForTimeout(900);
}
await page.getByRole("button", { name: /Raise the force field/ }).click();
await page.waitForTimeout(3000);
now = await see(page);
check(
  "8 the crystal raises the force field",
  (await on()) && now.weather.field > 0.9,
  await page
    .locator(".tv-toast")
    .first()
    .innerText()
    .catch(() => ""),
);
await page.getByRole("button", { name: /Lower the force field/ }).click();
await page.waitForTimeout(3000);
now = await see(page);
check(
  "8 and lowers it",
  !(await on()) && now.weather.field < 0.1,
  now.weather.field,
);
await page.context().close();

// A phone.
page = await open({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 2,
});
const at = (await see(page)).places.find((p) => p.id === "castle").at;
await page.touchscreen.tap(...at);
await page.waitForTimeout(1300);
now = await see(page);
check("on a phone a tap shows a building alone", now.alone?.id === "castle");
await page.evaluate(() => {
  window.sky.alone(null);
  window.sky.view("observatory");
  window.sky.step(3);
});
const cdp = await page.context().newCDPSession(page);
const two_ = (gap) => [
  { x: 195 - gap, y: 330, id: 1 },
  { x: 195 + gap, y: 330, id: 2 },
];
const wide = await see(page);
await cdp.send("Input.dispatchTouchEvent", {
  type: "touchStart",
  touchPoints: two_(40),
});
for (let gap = 42; gap <= 60; gap += 2)
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: two_(gap),
  });
await cdp.send("Input.dispatchTouchEvent", {
  type: "touchEnd",
  touchPoints: [],
});
await page.evaluate(() => window.sky.step(3));
const close_ = await see(page);
check(
  "6 a pinch looks closer by as much as the fingers part",
  Math.abs(close_.fov / wide.fov - 40 / 60) < 0.05,
  `${wide.fov.toFixed(1)} to ${close_.fov.toFixed(1)}`,
);
await page.evaluate(() => {
  window.sky.view(null);
  window.sky.alone("castle");
});

await button(page, "Exterior").tap();
await page.waitForFunction(() => !window.sky.inspect().alone?.inside);
await button(page, "See Inside").tap();
await page.waitForFunction(() => window.sky.inspect().alone?.inside);
const boxes = await page.evaluate(() =>
  [".tv-head", ".tv-strip", ".tv-floors", ".tv-stage", ".tv-panel"].map((x) => {
    const r = document.querySelector(x).getBoundingClientRect();
    return [r.left, r.top, r.right, r.bottom].map(Math.round);
  }),
);
check(
  // The panel is a sheet at the foot of the picture, and the building is drawn above it.
  "and header, buttons, floors and picture are one under the other, the panel at the picture's foot",
  boxes.every(
    ([l, t, r], i) =>
      l >= 0 && r <= 390 && (!i || i === 4 || t >= boxes[i - 1][3]),
  ) &&
    boxes[4][3] === boxes[3][3] &&
    boxes[4][1] - boxes[3][1] > (boxes[3][3] - boxes[3][1]) * 0.6,
  JSON.stringify(boxes),
);
await page.context().close();
check("no page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
process.exit(bad ? 1 : 0);
