/**
 * The one interface of all cities (docs/SPEC_CITY_INTERFACE.md), tried in a real browser with a real mouse, keys
 * and fingers. The same steps for every city.
 *
 *   node scripts/check-city-controls.mjs <city> <url> [folder for pictures] [one] [only these parts]
 *
 * The last is for work on the check: a piece of a part's name. What such a run says is no proof of a city.
 *
 * With `one` the page is the shared interface (src/city), which is asked the same way in every city. Without it, it is the
 * city's page from before, and how that is asked is in CITIES below. Ends with 1 when any check fails or can't be made.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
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
const [city, url, out = "", one = "", only = ""] = process.argv.slice(2);
/**
 * What the page of each city answers. `cam()`: { eye, way } (where the eye is, and the way it looks). `seen()`: `what`
 * is "city", "outside" or "inside", with the building's `id` and its `floor`. `way`: the words of the hover button.
 * A city that can say it also gives `middle` (where the middle of its picture is on the canvas, when a panel moves it),
 * `point` (what is drawn at a point of the canvas, in the city) and `where` (where on the canvas such a point is now), and
 * `solid`: the same as `point`, but asked of the triangles one by one and not of the picture, so that one can check the other.
 * `most`: what a city's view may do in one picture (LIMITS), where it keeps to less than the others.
 */
const CITIES = {
  skerry: {
    ready: () => !!window.sky && window.skyBuildings?.length > 0,
    canvas: "canvas",
    begin: () => (
      window.sky.setHour?.(12),
      window.sky.setNames?.(false),
      window.sky.focus("city")
    ),
    cam: () => (({ eye, to }) => ({ eye, way: to }))(window.sky.inspect()),
    seen: () => window.sky.seen(),
    way: ".tv-see-on",
    alone: true, // an open or chosen building is shown by itself: there is no other to press
    // It lifts the whole view over the ground, without tilting it, and only where one looks along it from outside the island.
    most: { leap: 3, up: 2 },
    views: [
      [
        5,
        [
          ...Array(14).fill("ArrowRight"),
          "Shift+ArrowDown",
          "Shift+ArrowDown",
          ...Array(11).fill("ArrowDown"),
        ],
      ],
    ],
    ride: () => window.sky.view("train"),
  },
  lavahold: {
    ready: () => !!window.deep && window.deepBuildings?.length > 0,
    canvas: "canvas",
    begin: () => (
      window.deep.setHour?.(12),
      window.deep.setNames?.(false),
      window.deep.focus("city")
    ),
    cam: () => (({ eye, to }) => ({ eye, way: to }))(window.deep.inspect()),
    seen: () => window.deep.seen(),
    way: ".dp-see-on",
    alone: true,
    middle: () => window.deep.inspect().middle,
    ride: () => window.deep.view("cart"),
  },
  northhold: {
    ready: () => !!window.hold?.real,
    canvas: ".hold-canvas",
    walls: true, // its pointer finds nobody through a wall
    begin: () => window.hold.level(null),
    cam: () =>
      (({ eye, to }) => ({ eye, way: to.map((v, i) => v - eye[i]) }))(
        window.hold.camera(),
      ),
    seen: () => window.hold.seen(),
    way: ".hold-way",
    ride: () => window.hold.ride("trolley"),
    // right down between its houses, a quarter turn and more to one side: there they lift the view (from higher up nothing does)
    lifts: ["q", "e"].flatMap((k) =>
      [14, 12].map((closer) => [
        closer,
        [k, k, k, k, "Shift+ArrowDown", "Shift+ArrowDown"],
      ]),
    ),
  },
  zionnel: {
    ready: () => !!window.zion?.scene.ready && !!window.zion.scene.camera,
    canvas: ".zion-canvas",
    walls: true, // its pointer finds nobody through a wall
    begin: () => window.zion.pick(null),
    cam: () => {
      const c = window.zion.scene.camera;
      return {
        eye: c.position.toArray(),
        way: c.getWorldDirection(c.position.clone()).toArray(),
      };
    },
    seen: () => window.zion.seen(),
    way: ".zion-way",
    middle: () => window.zion.scene.middle(),
    point: ([x, y]) => window.zion.scene.pointAt(x, y),
    where: (p) => {
      const c = window.zion.scene.camera;
      const v = c.position
        .clone()
        .set(...p)
        .project(c);
      const r = document.querySelector(".zion-canvas").getBoundingClientRect();
      return [((v.x + 1) / 2) * r.width, ((1 - v.y) / 2) * r.height];
    },
    rocks: true, // in the way of some of these five views: where nothing was, nothing was tried
    // from low between the spires: over what stands to one side of each, and back (more of them, also those in which a roof of rock
    // stops the hand: tests/zion-steer.test.ts)
    close: [
      [
        10,
        [...Array(6).fill("ArrowLeft"), ...Array(4).fill("Shift+ArrowDown")],
      ],
      [
        10,
        [...Array(8).fill("ArrowRight"), ...Array(4).fill("Shift+ArrowDown")],
      ],
      [
        10,
        [
          ...Array(6).fill("ArrowRight"),
          "ArrowDown",
          ...Array(3).fill("Shift+ArrowDown"),
        ],
      ],
    ],
    ride: () => window.zion.scene.ride("phoenix", () => {}),
  },
  labyrinth: {
    // (with its rooms in and their programs compiled: until then it names nothing, and a press waits)
    ready: () =>
      window.laby?.camera().eye[2] > 0 &&
      !!window.labyRooms &&
      !!window.laby.point(window.innerWidth / 2, window.innerHeight / 2),
    canvas: ".laby-canvas",
    walls: true, // its pointer finds nobody through a wall
    // in its places everybody is a stranger, without a name: who has one is at home, and no home is in the list of places
    homes: ["home-7", "home-3", "home-12", "home-33"],
    /** how many are drawn on each floor of the open house */
    drawn: () =>
      window.labyRooms.inside.rooms.map(
        (_, i) => window.labyRooms.people().filter((x) => x.room === i).length,
      ),
    begin: () => (window.laby.ride(null), window.laby.overview()),
    cam: () =>
      (({ eye, to }) => ({ eye, way: to.map((v, i) => v - eye[i]) }))(
        window.laby.camera(),
      ),
    seen: () => window.laby.seen(),
    way: ".laby-way",
    point: ([x, y]) => window.laby.point(x, y),
    where: (p) => window.laby.where(p),
    solid: ([x, y]) => window.laby.solid(x, y),
    most: { long: 3.6 }, // its view climbs by no more in a picture that took long
    rocks: true,
    // its first view looks at the Tree's crown, over all other trunks: down between them first, then nearer
    close: [
      [
        0,
        [
          "ArrowDown",
          "ArrowDown",
          "ArrowLeft",
          "ArrowLeft",
          ...Array(6).fill("+"),
          ...Array(3).fill("Shift+ArrowDown"),
        ],
      ],
      [
        0,
        [
          "ArrowDown",
          "ArrowDown",
          ...Array(11).fill("+"),
          ...Array(2).fill("Shift+ArrowDown"),
        ],
      ],
    ],
    ride: () => window.laby.ride("velamoth"),
    // close beside a trunk, to its left and to its right: there it lifts the view
    lifts: ["ArrowLeft", "ArrowRight"].map((k) => [
      0,
      [
        "ArrowDown",
        "ArrowDown",
        k,
        k,
        k,
        ...Array(6).fill("+"),
        ...Array(2).fill("Shift+ArrowDown"),
      ],
    ]),
  },
};
/**
 * What the view may do from one picture to the next while a hand turns it: `tilt` degrees up or down for each sixtieth of a
 * second that the picture took, up to three of them, and `long` in any picture; the eye `leap` percent of the way across the
 * round, `up` of them up or down (for each sixtieth too).
 */
const LIMITS = { tilt: 3.6, long: 10.8, leap: 6, up: 6 };
/** Moved to the side past something no picture goes further by itself than so many pixels for a sixtieth of a second. */
const LEAP = 30;
/** A leap a tenth longer has to be found, and any of so many pixels: planted, they show that they would be. */
const [PLANTED, SURELY] = [1.1 * LEAP, 150];
/** The shared interface: `window.city` is what `CityView` hands out. */
const ONE = {
  // (a city that is still making parts of itself says nothing of what is where, and keeps a press for later)
  ready: () => !!window.city && !window.city.scene.waits?.(),
  canvas: ".cv-canvas",
  begin: () => (window.city.desk.whole(), window.city.scene.hour(12)),
  cam: () => {
    const e = window.city.scene.eye();
    return { eye: e.slice(0, 3), way: e.slice(3).map((v, i) => v - e[i]) };
  },
  seen: () => {
    const { view, floors } = window.city.desk;
    return { ...view, from: view.ride, floors };
  },
  way: ".cv-tag:not(.cv-who)",
  middle: () => window.city.scene.middle(),
  point: ([x, y]) => window.city.scene.point(x, y),
  where: (p) => window.city.scene.where(p),
  ride: () => {
    document.querySelector('[aria-controls$="-rides"]').click();
    setTimeout(
      () => document.querySelector(".cv-item:not([aria-disabled])").click(),
      300,
    );
  },
};
const c = CITIES[city] && (one ? { ...CITIES[city], ...ONE } : CITIES[city]);
if (one && c) {
  delete c.solid;
  if (city === "labyrinth") {
    c.solid = ([x, y]) => window.city.scene.solid(x, y);
    // (its rooms come after its first picture)
    c.ready = () =>
      !!window.city && !!window.labyRooms && !window.city.scene.waits();
  }
}
if (!c || !url) {
  console.log(
    "node scripts/check-city-controls.mjs <" +
      Object.keys(CITIES).join("|") +
      "> <url> [folder] [one]",
  );
  process.exit(2);
}
if (out) mkdirSync(out, { recursive: true });
const mac = process.platform === "darwin";
const HOW = {
  args: [
    mac ? "--use-angle=metal" : "--use-angle=d3d11",
    "--enable-gpu",
    "--ignore-gpu-blocklist",
  ],
};
let b = await chromium.launch(HOW);
/** A browser holds on to what a page took (a city: up to 5 GB with two of them) until it is closed itself. So each part with a page of
 * its own has a browser of its own, and there is never more than one page. */
const after = (ms) => new Promise((r) => setTimeout(() => r(null), ms));
const fresh = async () => {
  if (!(await Promise.race([b.close().then(() => true), after(20000)]))) console.log("A browser didn't close within 20 seconds: it goes on beside the next one, so times may be longer than they are."); // prettier-ignore
  b = await chromium.launch(HOW);
};
const results = [];
const check = (name, ok, more = "") => {
  results.push(ok);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${more ? `  (${more})` : ""}`);
};
const errors = [];
/** the page that is open now */
let showing = null;
/** A picture of the page, to be looked at. While a city's programs are compiled the browser may have none to give: then a little later. */
const shot = async (page, name) => {
  for (let tries = 0; out; tries++)
    try {
      return await page.screenshot({
        path: `${out}/${city}-${name}.jpg`,
        type: "jpeg",
        quality: 85,
      });
    } catch (e) {
      if (tries > 3) throw e;
      await page.waitForTimeout(2000);
    }
};
const start = async (o = {}) => {
  const make = () => Promise.race([b.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce", ...o }), after(60000)]); // prettier-ignore
  // (now and then a new browser never opens its first page: then once more with another)
  const p = (await make()) ?? (await fresh(), await make());
  if (!p) throw new Error("the browser opens no page");
  showing = p;
  p.on("pageerror", (e) => errors.push(e.message));
  // Use the real Guide input even on a trial with no model connected.
  // Only the chat availability response is stubbed. No message is sent.
  if (one) {
    await p.route("**/api/*/chat", (route) =>
      route.fulfill({
        json: { on: true, lines: [], busy: false, sees: false },
      }),
    );
  } else if (city === "zionnel") {
    await p.route("**/api/zionnel/chat", (route) =>
      route.fulfill({
        json: { on: true, lines: [], busy: false, sees: false },
      }),
    );
  }
  await p.goto(url);
  p.on("requestfailed", (r) =>
    console.warn(
      "Request failed",
      new URL(r.url()).pathname,
      r.failure()?.errorText,
    ),
  );
  p.on("console", (m) => {
    if (m.type() === "error")
      console.warn("Page error", m.text().slice(0, 300));
  });
  try {
    await p.waitForFunction(c.ready, null, { timeout: 180000 });
  } catch (error) {
    console.warn(
      "Not ready",
      o,
      errors,
      await p
        .locator("body")
        .innerText({ timeout: 3000 })
        .catch(() => "unavailable"),
    );
    if (out)
      await p
        .screenshot({ path: out + "/" + city + "-startup.jpg", timeout: 5000 })
        .catch(() => {});
    await p.close();
    throw error;
  }
  await p.waitForTimeout(4000);
  return p;
};

const len = (v) => Math.hypot(...v);
const unit = (v) => v.map((x) => x / (len(v) || 1));
const sub = (a, b) => a.map((x, i) => x - b[i]);
const dot = (a, b) => a.reduce((n, x, i) => n + x * b[i], 0);
const by = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const f = (n) => n.toFixed(2);
const near = (a, b, slack) => Math.abs(a - b) <= slack;
/** The names that are written on the picture now, and where the middle of each is on the page. */
const written = (p) =>
  p.evaluate(() =>
    [...document.querySelectorAll(".cv-name")]
      .filter((e) => e.style.visibility !== "hidden")
      .map((e) => {
        const r = e.getBoundingClientRect();
        return {
          text: e.textContent,
          at: [r.x + r.width / 2, r.y + r.height / 2],
          box: [r.x, r.y, r.right, r.bottom].map(Math.round),
        };
      }),
  );
/** Those of them that lie one over another. */
const crossed = (all) =>
  all.flatMap(({ text, box: a }, i) =>
    all
      .slice(i + 1)
      .filter(
        ({ box: b }) =>
          a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3],
      )
      .map((x) => `${text} over ${x.text}`),
  );
/** The camera: the way it looks, its turn to the side in radians, and what is right and ahead over the ground. */
const cam = async (p) => {
  const { eye, way } = await p.evaluate(c.cam);
  const w = unit(way);
  return {
    eye,
    w,
    yaw: Math.atan2(-w[0], -w[2]),
    right: unit([-w[2], 0, w[0]]),
    ahead: unit([w[0], 0, w[2]]),
    above: unit([-w[0] * w[1], w[0] * w[0] + w[2] * w[2], -w[2] * w[1]]),
  };
};
/** Two more pictures were drawn: on a busy computer none may come for a second, and then nothing moves though a flight is on. */
const drawn = async (p) => {
  const came = await p.evaluate(
    () =>
      new Promise((r) => {
        setTimeout(() => r(false), 20000);
        requestAnimationFrame(() =>
          requestAnimationFrame(() => setTimeout(() => r(true))),
        );
      }),
  );
  if (!came) throw new Error("the browser drew nothing for 20 seconds");
};
const settle = async (p) => {
  await p.waitForTimeout(450);
  await drawn(p);
};
/** Until the view stands still: a flight takes longer on a busy computer. */
const still = async (p) => {
  await drawn(p);
  let was = await cam(p);
  for (let i = 0, same = 0; i < 60 && same < 3; i++) {
    await p.waitForTimeout(120);
    await drawn(p);
    const now = await cam(p);
    same =
      len(sub(now.eye, was.eye)) < 0.02 && len(sub(now.w, was.w)) < 0.0005
        ? same + 1
        : 0;
    was = now;
  }
  return was;
};
const between = (a, z) => {
  const went = sub(z.eye, a.eye);
  return {
    turned: by(a.yaw, z.yaw),
    tilted: z.w[1] - a.w[1],
    right: dot(went, a.right),
    ahead: dot(went, a.ahead),
    nearer: dot(went, a.w),
    up: dot(went, a.above),
    went: len(went),
  };
};
/** What an act did: how far the view turned (plus: to the left), the eye went to the right, ahead, and nearer. */
const did = async (p, act, wait = settle, from = null) => {
  const a = from ?? (await cam(p));
  await act();
  await wait(p);
  return between(a, await cam(p));
};
/** A part of the check of its own: what throws in it, or finds nothing to try on, is a fault and not left out. */
let stuck = 0;
const part = async (name, run) => {
  if (!name.includes(only)) return;
  try {
    if ((await run()) === null)
      check(name, false, "nothing found to try it on");
  } catch (e) {
    check(name, false, e.message.split("\n")[0]);
    console.log(e.message.split("\n").slice(1, 14).join("\n"));
    if (out && showing && !showing.isClosed())
      await showing
        .screenshot({
          path: `${out}/${city}-stuck-${++stuck}.jpg`,
          type: "jpeg",
        })
        .catch(() => {});
  }
};
const setUp = async (p) => {
  const canvas = p.locator(c.canvas).first();
  const box = await canvas.boundingBox();
  // The free part of the picture: panels lie over its edges.
  const [cx, cy] = [box.x + box.width * 0.36, box.y + box.height * 0.55];
  const seen = () => p.evaluate(c.seen);
  const until = async (test, ms = 7000) => {
    for (const t0 = Date.now(); Date.now() - t0 < ms; ) {
      const s = await seen();
      if (test(s)) return s;
      await p.waitForTimeout(120);
    }
    return seen();
  };
  const begin = async (closer = 0) => {
    await p.evaluate(c.begin);
    await until((s) => s.what === "city" && !s.from, 4000);
    await still(p); // so that each view is the same one every time, however busy the computer is
    await canvas.focus();
    for (let i = 0; i < closer; i++) await p.keyboard.press("+");
    await still(p); // (an arrow key goes by what is drawn: on the way nearer it would go further)
  };
  const drag = async (dx, dy, o = {}) => {
    await p.mouse.move(cx, cy);
    if (o.hold) await p.keyboard.down(o.hold);
    await p.mouse.down({ button: o.button ?? "left" });
    await p.mouse.move(cx + dx / 2, cy + dy / 2);
    await p.mouse.move(cx + dx, cy + dy);
    if (o.keep) return;
    await p.mouse.up({ button: o.button ?? "left" });
    if (o.hold) await p.keyboard.up(o.hold);
  };
  /** The middle of the picture, on the page. */
  const middle = async () => (c.middle ? ((m) => [box.x + m[0], box.y + m[1]])(await p.evaluate(c.middle)) : [box.x + box.width / 2, box.y + box.height / 2]);
  const way = p.locator(c.way);
  /** Where a building's name shows (`true`), or where nothing can be pressed but the ground (`false`). */
  const find = async (building, skip = [], from = 0, more = false) => {
    // `more`: all over the free part of the picture, where the usual spots show nothing
    const spots = more ? Array.from({ length: 96 }, (_, i) => [0.06 + (i % 12) * 0.048, 0.22 + Math.floor(i / 12) * 0.09]) : [[0.36, 0.6], [0.3, 0.55], [0.42, 0.62], [0.25, 0.62], [0.45, 0.5], [0.33, 0.7], [0.4, 0.75], [0.2, 0.55], [0.28, 0.72], [0.48, 0.68], [0.38, 0.5], [0.22, 0.7], [0.44, 0.8], [0.31, 0.64], [0.35, 0.78], [0.26, 0.5], [0.5, 0.58], [0.18, 0.66]];
    for (const [k, [fx, fy]] of spots.entries()) {
      if (k < from) continue;
      const at = [box.x + box.width * fx, box.y + box.height * fy];
      await p.mouse.move(at[0] - 3, at[1]);
      await p.mouse.move(...at);
      await p.waitForTimeout(160);
      const on = (await way.count()) > 0 && (await way.first().isVisible());
      const cursor = await canvas.evaluate((x) => x.style.cursor);
      if (building && on) {
        const name = (await way.first().textContent()) ?? "";
        if (!skip.includes(name)) return { at, name, tag: await way.first().boundingBox(), k };
      }
      if (!building && !on && cursor !== "pointer") return { at, k };
    }
    return null;
  };
  return { canvas, box, cx, cy, seen, until, begin, drag, find, way, middle };
}; // prettier-ignore
/** The first building in the list of places with two to six floors, open with all of them; `folk`: and with somebody in it whose
 * name the city knows (in Labyrinth: the first such home).
 * `most`: the one with the most floors of the first twelve instead, however many that are. */
const storeyed = async (t, until, folk, most = false) => {
  const click = (x) => x.evaluate((e) => e.click());
  let high = null;
  const homes = folk && c.homes;
  await click(t.getByRole("tab", { name: "Places", exact: true }));
  for (let i = 0, id = ""; i < (homes ? homes.length : most ? 12 : 16); i++) {
    if (homes) await t.evaluate((x) => window.city.desk.open(x), homes[i]);
    else {
      const list = t.getByRole("button", { name: "All places", exact: true });
      if (await list.count()) await click(list);
      await click(t.locator(".cv-body .cv-rows button").nth(i));
    }
    const open = (x) => x.what === "inside" && x.id !== id;
    const s = await until((x) => open(x) && x.floors?.length > 0, 6000);
    if (!open(s)) continue;
    id = s.id;
    if (most) {
      if ((s.floors?.length ?? 0) > (high?.floors.length ?? 1)) high = s;
      continue;
    }
    if (!(s.floors?.length > 1 && s.floors.length < 7)) continue;
    // (who is in it is asked of the city, and comes a little later)
    const there = (x) => x.floors?.some((y) => y.people);
    if (!folk || there(await until(there, 4000))) return until(() => true);
  }
  if (!high) return null;
  await t.evaluate((id) => window.city.desk.open(id), high.id);
  return until((x) => x.id === high.id && x.floors?.length > 1, 6000);
};
const inCity = (s) => s.what === "city" && !s.from;

const p = await start();
const { canvas, box, cx, cy, seen, until, begin, drag, find, way, middle } =
  await setUp(p);
const key = (k) => did(p, () => p.keyboard.press(k));

await part("the view with the mouse", async () => {
  await begin();
  let r = await did(p, () => drag(120, 0));
  // The city goes with the hand to the right, so the eye goes round to the left of where it was: the view turns right.
  check("a drag to the right turns the city to the right", near(r.turned, -120 * 0.0055, 0.05), `${f(r.turned)} rad, meant ${f(-120 * 0.0055)}`);
  /** The picture went up or down with the hand, straight across: neither nearer nor further, turned nor tilted. */
  const straight = (x) => Math.abs(x.nearer) < 0.02 * Math.abs(x.up) + 0.05 && near(x.turned, 0, 0.01) && near(x.tilted, 0, 0.01);
  for (const closer of [0, 3]) {
    await begin(closer);
    const first = await did(p, () => drag(0, -60));
    check("up from rest, zoom steps " + closer, first.up < -0.1 && straight(first), JSON.stringify(first));
    await begin(closer);
    const z = await did(p, () => drag(0, 60));
    r = await did(p, () => drag(0, -60));
    check(`a drag down and up moves the city down and up, never nearer${closer ? ", also from close by" : ""}`, z.up > 1 && near(r.up, -z.up, Math.abs(z.up) * 0.1) && straight(z) && straight(r), `eye ${f(z.up)} up, nearer by ${f(z.nearer)}; then ${f(r.up)}, ${f(r.nearer)}`);
  }
  await begin();
  const high = await did(p, () => drag(0, 40, { hold: "Shift" }));
  const low = await did(p, () => drag(0, -40, { hold: "Shift" }));
  check("shift and drag looks from above, up along the ground", high.tilted < -0.05 && low.tilted > 0.05 && near(high.turned, 0, 0.02), `${f(high.tilted)} and ${f(low.tilted)}`);
  for (const [name, o] of [["space and drag", { hold: " " }], ["the right button", { button: "right" }], ["the middle button", { button: "middle" }]]) {
    await begin();
    const a = await did(p, () => drag(120, 0, o));
    const b2 = await did(p, () => drag(-120, 0, o));
    const d = await did(p, () => drag(0, 60, o));
    check(`${name} moves the city with the hand, never nearer`, straight(a) && straight(b2) && near(a.turned, 0, 0.02) && a.right < -1 && near(b2.right, -a.right, Math.abs(a.right) * 0.1) && d.up > 1 && straight(d), `eye ${f(a.right)} and ${f(b2.right)} to the right, ${f(d.up)} up, ${f(d.nearer)} nearer`);
  }
  await begin(2); // from the whole city it may not go much further
  const wheel = (n) => did(p, async () => (await p.mouse.move(cx, cy), await p.mouse.wheel(0, n)));
  const [w1, w3] = [await wheel(-100), await wheel(300)];
  check("the wheel goes nearer and further, by as much as it is turned", w1.nearer > 1 && w3.nearer < -1.8 * w1.nearer, `${f(w1.nearer)} and ${f(w3.nearer)}`);
  await begin();
  const pinch = await did(p, () => canvas.evaluate((x, [cx2, cy2]) => void x.dispatchEvent(new WheelEvent("wheel", { deltaY: -20, ctrlKey: true, clientX: cx2, clientY: cy2, bubbles: true, cancelable: true })), [cx, cy]));
  check("a pinch on a trackpad goes nearer", pinch.nearer > 1 && near(pinch.turned, 0, 0.02), f(pinch.nearer));
}); // prettier-ignore

// A hand never goes straight: on its way to the side it goes up and down by a pixel. Past a trunk, a rock or a tower the
// view may rise over it, but not in a jump, and it comes down again: all the way round one is back where one began.
const deg = (x) => (Math.asin(Math.max(-1, Math.min(1, x))) * 180) / Math.PI;
/** The page itself writes down its camera at every picture: what is only there for one of them can't be seen from outside. */
const write = (q) =>
  q.evaluate((cam) => {
    const now = new Function(`return (${cam})()`);
    window.pictures = [];
    // (and how far to the side the hand is then: in a picture that took long it goes further)
    let hand = 0;
    addEventListener("pointermove", (e) => void (hand = e.clientX), true);
    const look = (t) => {
      const { eye, way } = now();
      window.pictures.push([
        t,
        way[1] / Math.hypot(...way),
        ...eye,
        Math.atan2(-way[0], -way[2]),
        ...way,
        hand,
      ]);
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  }, c.cam.toString());
/** The views a hand is tried in: so many steps nearer, then these keys. */
const VIEWS = [
  [3, []],
  [6, []],
  [5, ["ArrowLeft", "ArrowLeft"]],
  [5, ["ArrowRight", "ArrowDown"]],
  [8, ["ArrowRight", "ArrowRight", "ArrowDown"]],
];
/** From closer by and looking along the ground, for a city with things as tall as its rocks (`rocks`): one after the other until one
 * of them has something in the way, for where nothing was, nothing was tried. */
const [LOWER, LEFT, RIGHT] = ["Shift+ArrowDown", "ArrowLeft", "ArrowRight"];
const CLOSE = [
  [8, [LOWER, LOWER]],
  [9, [LEFT, LEFT, LOWER, LOWER]],
  [9, [RIGHT, RIGHT, LOWER, LOWER]],
  [11, [LOWER, LOWER]],
  [11, [LEFT, LEFT, LEFT, LOWER, LOWER, LOWER]],
  [11, [RIGHT, RIGHT, RIGHT, LOWER, LOWER, LOWER]],
  [13, [LOWER, LOWER, LOWER]],
  [13, [LEFT, LEFT, LOWER, LOWER]],
];
/** The hand goes these ways, 45 thousandths of a second for each, up and down by a pixel on it (`up`: it goes up and down, and
 * slips to one side by `slip` pixels on each, back again on the way back); what was seen at every picture. */
const hands = async (
  q,
  { cx, cy },
  ways,
  button,
  each,
  up = false,
  slip = 1.5,
) => {
  // (the hand is there before anything counts: its way to where it presses is none that the picture goes with)
  await q.mouse.move(cx, cy);
  await drawn(q);
  // The last picture before it stays: the first one of the drag may take long, and what changed in it counts too.
  await q.evaluate(
    () => void window.pictures.splice(0, window.pictures.length - 1),
  );
  const hand = [cx, cy];
  for (const [i, dx] of ways.entries()) {
    if (i % each === 0) {
      if (i) await q.mouse.up({ button });
      [hand[0], hand[1]] = [cx, cy];
      await q.mouse.move(cx, cy);
      await q.mouse.down({ button });
    }
    const shake = i % 2 ? -1 : 1;
    await q.mouse.move(
      (hand[0] += up ? slip * Math.sign(dx) : dx),
      (hand[1] += up ? dx : shake),
    );
    await q.waitForTimeout(45);
  }
  await q.mouse.up({ button });
  const end = await still(q);
  const seen = await q.evaluate(() => window.pictures);
  // so many places of the hand: a browser that stopped drawing the page shows nothing of it
  if (seen.length < ways.length)
    throw new Error(
      `the browser drew only ${seen.length} pictures of ${ways.length}: nothing can be said`,
    );
  return { end, seen };
};
const eyeOf = (picture) => picture.slice(2, 5);
/** For each picture: how long it took in sixtieths of a second (three at most), and what changed in it. */
const steps = (seen) =>
  seen.slice(1).map((z, i) => {
    const w = seen[i];
    return {
      long: Math.max(1, Math.min(3, (z[0] - w[0]) / 16.7)),
      ms: z[0] - w[0],
      tilt: Math.abs(deg(z[1]) - deg(w[1])),
      turned: by(w[5], z[5]),
      way: sub(eyeOf(z), eyeOf(w)),
      went: len(sub(eyeOf(z), eyeOf(w))),
      up: Math.abs(z[3] - w[3]),
      hand: z[9] - w[9],
    };
  });
const most = (all) => Math.max(0, ...all);
/** whether something was in the way of any of these: it had to look from higher, or go over it */
const met = (rose, lifted) => (c.views ? lifted.at(-1) > 10 : most(rose) > 5);
const roundOnce = async (q, u) => {
  const max = { tilt: 0, long: 0, ms: 0, leap: 0, up: 0 };
  const [left, off, round, rose, lifted] = [[], [], [], [], []];
  const usual = [...VIEWS, ...(c.views ?? [])];
  for (const [i, [closer, keys]] of [
    ...usual,
    ...(c.rocks ? CLOSE : []),
  ].entries()) {
    if (i >= usual.length && met(rose, lifted)) break;
    await u.begin(closer);
    for (const k of keys) await q.keyboard.press(k);
    const a = await still(q);
    // round once (1142 pixels), a little further and back again
    const { end, seen } = await hands(
      q,
      u,
      [...Array(104).fill(11.9), ...Array(8).fill(-11.9)],
      "left",
      16,
    );
    const wide = Math.max(1, most(seen.map((x) => len(sub(eyeOf(x), a.eye))))); // how far the eye got from where it began: across the whole round
    const all = steps(seen);
    for (const x of all)
      if (x.tilt > max.long) [max.long, max.ms] = [x.tilt, x.ms];
    max.tilt = Math.max(max.tilt, most(all.map((x) => x.tilt / x.long)));
    max.leap = Math.max(
      max.leap,
      most(all.map((x) => (100 * x.went) / wide / x.long)),
    );
    max.up = Math.max(
      max.up,
      most(all.map((x) => (100 * x.up) / wide / x.long)),
    );
    rose.push(most(seen.map((x) => Math.abs(deg(x[1]) - deg(a.w[1])))));
    lifted.push(most(seen.map((x) => x[3] - a.eye[1])));
    left.push(Math.abs(deg(end.w[1]) - deg(a.w[1])));
    off.push((100 * len(sub(end.eye, a.eye))) / wide);
    round.push(
      Math.abs(all.reduce((n, x) => n + x.turned, 0)) / (96 * 11.9 * 0.0055),
    );
  }
  return { max, left, off, round, rose, lifted };
};
if (!c.alone) await part("from another building's outside", async () => {
  const none = [];
  const names = [];
  let tried = 0;
  for (let closer = 4; closer >= 0 && tried < 4; ) {
    await begin(closer);
    const b1 = await find(true, names);
    if (!b1) {
      closer -= 2;
      continue;
    }
    names.push(b1.name);
    await p.mouse.click(...b1.at);
    if ((await until((x) => x.what === "inside")).what !== "inside") {
      // its name showed, and it didn't open
      tried++;
      none.push(b1.name + " itself");
      continue;
    }
    await p.getByRole("button", { name: "Exterior", exact: true }).first().click();
    await until((x) => x.what === "outside", 4000);
    await p.waitForTimeout(1200);
    tried++;
    // another one, not the one that was chosen: pressed, it opens
    let b2 = await find(true, [b1.name]);
    if (!b2) {
      // it fills the picture: from a little further off
      await canvas.focus();
      for (let i = 0; i < 4; i++) await p.keyboard.press("-");
      await p.waitForTimeout(900);
      b2 = (await find(true, [b1.name])) ?? (await find(true, [b1.name], 0, true));
    }
    const was = (await seen()).id;
    if (b2) await p.mouse.click(...b2.at);
    const then = b2 && (await until((x) => x.what === "inside" && x.id !== was, 4000));
    if (then?.what !== "inside") none.push(`${b1.name.replace(/\s*See Inside.*/i, "")} (${b2 ? `pressed ${b2.name.replace(/\s*See Inside.*/i, "")} at ${b2.at.map(Math.round)}, then ${then.what} ${then.id}` : "none found"})`);
  }
  if (!tried) return null;
  check("other buildings can be pressed from a building's outside view", none.length === 0, `${tried - none.length} of ${tried} views${none.length ? "; none from " + none.join(", ") : ""}`);
}); // prettier-ignore

await part("the view with the keys", async () => {
  await begin();
  const [l, r, u, d] = [await key("ArrowLeft"), await key("ArrowRight"), await key("ArrowUp"), await key("ArrowDown")];
  check("the arrow keys move the view their own way", l.right < -0.5 && r.right > 0.5 && u.up > 0.5 && d.up < -0.5 && Math.abs(u.nearer) < 0.1 && near(l.turned, 0, 0.02) && near(u.turned, 0, 0.02), `left ${f(l.right)}, right ${f(r.right)}, up ${f(u.up)}, down ${f(d.up)}, nearer ${f(u.nearer)}`);
  const [sl, su, sd] = [await key("Shift+ArrowLeft"), await key("Shift+ArrowUp"), await key("Shift+ArrowDown")];
  check("shift and an arrow turns, and looks from higher or lower", near(sl.turned, -0.25, 0.03) && su.tilted < -0.05 && sd.tilted > 0.05, `${f(sl.turned)} rad, ${f(su.tilted)} and ${f(sd.tilted)}`);
  const [q, e] = [await key("q"), await key("e")];
  check("q and e turn it, there and back", near(q.turned, -0.25, 0.03) && near(e.turned, 0.25, 0.03), `${f(q.turned)} and ${f(e.turned)} rad`);
  const [plus, minus] = [await key("+"), await key("-")];
  check("+ goes nearer, - further", plus.nearer > 1 && minus.nearer < -1 && near(plus.turned, 0, 0.02), `${f(plus.nearer)} and ${f(minus.nearer)}`);
  for (const [name, want] of [["Zoom in", (x) => x.nearer > 1], ["Zoom out", (x) => x.nearer < -1], ["Turn left", (x) => near(x.turned, -0.22, 0.04)], ["Turn right", (x) => near(x.turned, 0.22, 0.04)], ["Look from higher", (x) => x.tilted < -0.05], ["Look from lower", (x) => x.tilted > 0.05]]) {
    const button = p.getByRole("button", { name, exact: true });
    if (!(await button.count())) {
      check(`the button "${name}"`, false, "missing");
      continue;
    }
    const x = await did(p, () => button.click());
    check(`the button "${name}"`, want(x), `nearer ${f(x.nearer)}, turned ${f(x.turned)}, tilted ${f(x.tilted)}`);
  }
}); // prettier-ignore

let first = null;
await part("a building opens", async () => {
  await begin(4);
  first = await find(true);
  if (!first) return null;
  check(
    "over a building its name shows, and See Inside",
    /See Inside/i.test(first.name),
    first.name,
  );
  // To the side: high up it may be held at the picture's edge.
  const was = await way.first().boundingBox();
  /** With the shared interface: how far the words stand from the top of the building they name. */
  const beside = () =>
    p.evaluate(() => {
      const { desk, scene } = window.city;
      const top = desk.tag?.id && scene.top(desk.tag.id);
      const r = document.querySelector(".cv-tag")?.getBoundingClientRect();
      const s = document.querySelector(".cv-canvas").getBoundingClientRect();
      if (!top || !r) return { id: "", off: Infinity };
      const at = [r.left + r.width / 2 - s.left, r.bottom - s.top];
      return { id: desk.tag.id, off: Math.hypot(at[0] - top[0], at[1] - top[1]), x: at[0] };
    }); // prettier-ignore
  const old = one && (await beside());
  // Once the view stands, the pointer may be over something else, and then the name has done its work. So what counts is every
  // picture until then, looked at when it is made: a busy computer makes few of them.
  // (With less motion asked for it is there at once, and nothing goes along.)
  if (one) await p.emulateMedia({ reducedMotion: "no-preference" });
  if (one)
    await p.evaluate(() => {
      const { desk, scene } = window.city;
      const [make, seen] = [desk.picture, (window.pictures = [])];
      desk.picture = (...a) => {
        make.apply(desk, a);
        const top = desk.tag?.id && scene.top(desk.tag.id);
        const r = document.querySelector(".cv-tag")?.getBoundingClientRect();
        const s = document.querySelector(".cv-canvas").getBoundingClientRect();
        if (!top || !r) return;
        const x = r.left + r.width / 2 - s.left;
        seen.push({ id: desk.tag.id, x, off: Math.hypot(x - top[0], r.bottom - s.top - top[1]) });
      };
      window.unpicture = () => ((desk.picture = make), seen);
    }); // prettier-ignore
  await p.keyboard.press("ArrowLeft");
  // (while a house is made ready the page may stand still for a moment before it moves)
  if (one)
    await p
      .waitForFunction((n) => window.pictures.length > n, 2, { timeout: 4000 })
      .catch(() => {});
  await settle(p);
  const now =
    (await way.count()) && (await way.first().isVisible())
      ? await way.first().boundingBox()
      : null;
  // The arrow to the left moves the picture 70 pixels to the right, near things more and far ones less.
  const went =
    one &&
    (await p.evaluate(() => window.unpicture())).filter((x) => x.id === old.id);
  if (one) await p.emulateMedia({ reducedMotion: "reduce" });
  if (one)
    check(
      "the name goes with its building when the view moves",
      went.some((x) => x.x - old.x > 15) && went.every((x) => x.off < 3),
      `${old.id}: by ${f(Math.max(...went.map((x) => x.x - old.x)))} pixels, at most ${f(Math.max(...went.map((x) => x.off)))} off its place, in ${went.length} pictures`,
    );
  else
    check(
      "the name goes with its building when the view moves",
      !!now && now.x - was.x > 15,
      now ? `by ${f(now.x - was.x)}, ${f(now.y - was.y)}` : "it is gone",
    );
  await begin(4);
  first = await find(true);
  await p.mouse.click(...first.at, { button: "right" });
  await p.waitForTimeout(900);
  check("the right button never clicks", inCity(await seen()));
  first = await find(true);
  await p.mouse.click(...first.at);
  const s = await until((x) => x.what === "inside");
  check(
    "one click on it opens its inside, with all its floors",
    s.what === "inside" && s.floor === "all",
    `${s.id}, ${s.what}, floor ${s.floor}`,
  );
  await p.waitForTimeout(1500);
  if (out)
    await p.screenshot({
      path: `${out}/${city}-inside.jpg`,
      type: "jpeg",
      quality: 85,
    });
  const m = await did(p, () => drag(60, 0));
  check(
    "a drag turns the open building",
    near(m.turned, -60 * 0.0055, 0.05),
    `${f(m.turned)} rad`,
  );
  const g = await did(p, () => drag(60, 0, { hold: " " }));
  check(
    "space and drag moves it",
    near(g.turned, 0, 0.02) && g.right < -0.2,
    `eye ${f(g.right)}`,
  );
  const after = await seen();
  check(
    "it is still open after that",
    after.what === "inside" && after.id === s.id,
    after.id,
  );
  // A press on its floor, however wide it counts, never means the house next door.
  const pressed = await p.evaluate(
    ([w, h]) => {
      const { desk, scene } = window.city;
      const on = [];
      if (desk.floors.length > 1)
        for (let y = 20; y < h; y += 20)
          for (let x = 20; x < w; x += 20)
            if (scene.at(x, y, 0)?.kind === "floor") on.push([x, y]);
      const some = on.filter((_, i) => i % Math.ceil(on.length / 200) === 0);
      const next = some
        .map((a) => scene.at(...a, 24))
        .filter((x) => x?.kind === "building");
      return {
        floors: desk.floors.length,
        many: some.length,
        next: [...new Set(next.map((x) => x.id))],
      };
    },
    [box.width, box.height],
  );
  if (pressed.floors > 1)
    check(
      "a press on its floors never means the house next door",
      pressed.many > 0 && !pressed.next.length,
      `${pressed.many} places${pressed.next.length ? `; ${pressed.next.join(", ")}` : ""}`,
    );
  await p
    .getByRole("button", { name: "Exterior", exact: true })
    .first()
    .click();
  const ext = await until((x) => x.what === "outside", 4000);
  await p
    .getByRole("button", { name: "See Inside", exact: true })
    .first()
    .click();
  const again = await until((x) => x.what === "inside", 5000);
  check(
    "Exterior shows its outside, See Inside goes back in",
    ext.what === "outside" && ext.id === s.id && again.what === "inside",
    `${ext.what}, ${again.what}`,
  );
  if (one) {
    // Seen from outside it is a building like any other: pressed, one goes in.
    await p
      .getByRole("button", { name: "Exterior", exact: true })
      .first()
      .click();
    await until((x) => x.what === "outside", 4000);
    await still(p);
    const rests = () => p.evaluate(() => window.city.desk.tag?.id);
    const others = [];
    // (it is what the view is of, so the middle of the picture first: from outside a leaf or a branch may hang before the rest)
    const mid = await middle();
    await p.mouse.move(mid[0] - 3, mid[1]);
    await p.mouse.move(...mid);
    await p.waitForTimeout(600);
    let it = (await rests()) === s.id ? { at: mid, name: s.id } : null;
    if (!it) {
      // From the middle outwards, wherever the drawing says it is, with some of it to each side; then the pointer has to say so too.
      const spots = await p.evaluate(
        ([id, mx, my]) => {
          const is = (x, y) => window.city.scene.over(x, y)?.id === id;
          const all = [];
          for (let r = 8; r < 300 && all.length < 6; r += 8) {
            const many = Math.ceil(r / 2);
            for (let i = 0; i < many && all.length < 6; i++) {
              const [x, y] = [
                mx + r * Math.cos((i / many) * 2 * Math.PI),
                my + r * Math.sin((i / many) * 2 * Math.PI),
              ];
              if (
                is(x, y) &&
                is(x - 3, y) &&
                is(x + 3, y) &&
                is(x, y - 3) &&
                is(x, y + 3) &&
                all.every((a) => Math.hypot(a[0] - x, a[1] - y) > 20)
              )
                all.push([x, y]);
            }
          }
          return all;
        },
        [s.id, mid[0] - box.x, mid[1] - box.y],
      );
      for (const [x, y] of spots) {
        if (it) break;
        const at = [x + box.x, y + box.y];
        await p.mouse.move(at[0] - 3, at[1]);
        await p.mouse.move(...at);
        await p.waitForTimeout(600);
        if ((await rests()) === s.id) it = { at, name: s.id };
        else others.push(at.map(Math.round).join());
      }
    }
    if (it) await p.mouse.click(...it.at);
    const into = await until((x) => x.what === "inside", 5000);
    check(
      "the building itself, pressed from outside, goes in as well",
      !!it && into.what === "inside" && into.id === s.id,
      `${it?.name ?? `its name shows nowhere, also not at ${others.join(" or ") || "any place the drawing says it is"}`}: ${into.what} ${into.id}`,
    );
    // And it is one from the first moment: its walls take some forty pictures to close, however long the computer needs for them.
    await p.waitForTimeout(1500);
    const center = await middle();
    await p.evaluate(
      ([id, w, h, mx, my]) => {
        const { desk, scene } = window.city;
        const seen = (window.closing = { pictures: 0, over: 0, at: "", ms: 0 });
        const all = [];
        for (let y = 30; y < h; y += 30)
          for (let x = 30; x < w; x += 30) all.push([x, y]);
        all.sort(
          (a, b) =>
            Math.hypot(a[0] - mx, a[1] - my) - Math.hypot(b[0] - mx, b[1] - my),
        );
        window.closes = new Promise((done) => {
          const look = () => {
            if (desk.view.what === "outside") {
              seen.pictures++;
              const on =
                !seen.over && all.find(([x, y]) => scene.over(x, y)?.id === id);
              if (on) {
                seen.over = seen.pictures;
                seen.spot = on;
                seen.at = scene.at(...on, 0)?.id ?? "nothing";
                const t = performance.now();
                for (let i = 0; i < 5; i++) scene.at(...on, 8);
                seen.ms = (performance.now() - t) / 5;
              }
            }
            if (seen.over || seen.pictures > 90) done({ ...seen });
            if (seen.pictures <= 90) requestAnimationFrame(look);
          };
          look();
        });
      },
      [s.id, box.width, box.height, center[0] - box.x, center[1] - box.y],
    );
    await p
      .getByRole("button", { name: "Exterior", exact: true })
      .first()
      .click();
    const closes = await p.evaluate(() => window.closes);
    check(
      "it is a building again at once, also while its walls still close",
      closes.over > 0 && closes.over <= 3 && closes.at === s.id,
      `pointed at in the ${closes.over || "none"}. picture, pressed there it is ${closes.at || "nothing"}, answered in ${f(closes.ms)} ms`,
    );
    if (closes.spot)
      await p.mouse.click(box.x + closes.spot[0], box.y + closes.spot[1]);
    const by = await p.evaluate(() => window.closing.pictures);
    const went = await until((x) => x.what === "inside", 3000);
    check(
      "and a click on it then goes in",
      went.what === "inside" && went.id === s.id,
      `clicked by the ${by}. picture: ${went.what} ${went.id}`,
    );
    if (went.what !== "inside")
      await p
        .getByRole("button", { name: "See Inside", exact: true })
        .first()
        .click();
    await until((x) => x.what === "inside", 5000);
    await p
      .getByRole("button", { name: "Exterior", exact: true })
      .first()
      .focus();
  }
  // Not the picture has the focus now but the button that was pressed.
  await p.keyboard.press("Escape");
  const back = await until(inCity, 5000);
  check(
    "Escape goes back to the city, also after a button was pressed",
    inCity(back),
    back.what,
  );
});

await part("floors", async () => {
  // A building with more than one floor: the first of a few that has them, from close by or further off.
  for (let from = 0, closer = 4; closer >= 0; ) {
    await begin(closer);
    const b1 = await find(true, [], from);
    if (!b1) {
      [from, closer] = [0, closer - 2];
      continue;
    }
    from = b1.k + 1;
    await p.mouse.click(...b1.at);
    // (its rooms are made when one comes in for the first time: on a busy computer that takes seconds)
    const came = await until((x) => x.what === "inside" && x.floors?.length !== 0, 12000);
    await p.waitForTimeout(1200);
    const many = came.floors?.length ?? 1;
    if (many < 2) continue;
    await canvas.focus();
    await p.keyboard.press("PageUp");
    const lowest = await until((x) => x.floor === 0, 2500);
    await p.keyboard.press("PageDown");
    const whole = await until((x) => x.floor === "all", 2500);
    check("Page Up looks at the lowest floor, Page Down at the whole house again", lowest.floor === 0 && whole.floor === "all", `${b1.name}, ${many} floors: ${lowest.floor}, ${whole.floor}`);
    await p.waitForTimeout(900);
    let floor = "all";
    for (const [fx, fy] of [[0.36, 0.5], [0.36, 0.6], [0.4, 0.45], [0.32, 0.55], [0.36, 0.4], [0.42, 0.6], [0.45, 0.5], [0.5, 0.5]]) {
      const at = [box.x + box.width * fx, box.y + box.height * fy];
      await p.mouse.move(at[0] - 3, at[1]);
      await p.mouse.move(...at);
      await p.waitForTimeout(600);
      if (await way.count()) continue; // between the floors one sees another building, and a press there means that one
      await p.mouse.click(...at);
      floor = (await until((x) => x.floor !== "all", 900)).floor;
      if (floor !== "all") break;
    }
    const s = await seen();
    check("a click in the open house looks at one floor", typeof floor === "number" && s.id === whole.id, `floor ${floor} of ${s.id}`);
    return;
  }
  return null;
}); // prettier-ignore

if (!c.alone) await part("another building while one is open", async () => {
  // Where the city stays in sight round an open building, a click on another one opens that.
  for (let from = 0, tried = 0; from < 18 && tried < 5; tried++) {
    await begin(tried < 3 ? 4 : 2);
    const b1 = await find(true, [], from);
    if (!b1) return null;
    from = b1.k + 2;
    await p.mouse.click(...b1.at);
    const a = await until((x) => x.what === "inside");
    await p.waitForTimeout(1200);
    await canvas.focus();
    for (let i = 0; i < 6; i++) await p.keyboard.press("-");
    await settle(p);
    const b2 = await find(true);
    if (!b2) continue;
    await p.mouse.click(...b2.at);
    const z = await until((x) => x.what === "inside" && x.id !== a.id, 4000);
    check("a click on another building opens that one while one is open", z.what === "inside" && z.floor === "all" && z.id !== a.id, `${a.id}, then ${z.id}`);
    return;
  }
  return null;
}); // prettier-ignore

await part("See Inside over a building", async () => {
  let second = null;
  for (const closer of [4, 2, 0]) {
    if (second) break;
    await begin(closer);
    second = await find(true, [first?.name]);
  }
  if (!second) return null;
  await p.mouse.move(
    second.tag.x + second.tag.width / 2,
    second.tag.y + second.tag.height - 12,
    { steps: 6 },
  );
  await p.waitForTimeout(150);
  await p.mouse.down();
  await p.mouse.up();
  const s = await until((x) => x.what === "inside");
  check(
    "a press on See Inside over a building opens it",
    s.what === "inside",
    `${second.name}: ${s.id}`,
  );
  await p
    .getByRole("button", { name: /back to the city/i })
    .first()
    .click();
  check('"Back to the city" goes back', inCity(await until(inCity, 5000)));
});
await part("a double click", async () => {
  await begin(4);
  const third = await find(true);
  if (!third) return null;
  await p.mouse.dblclick(...third.at);
  await p.waitForTimeout(1500);
  const s = await until((x) => x.what === "inside");
  check(
    "a double click on a building does what a click does",
    s.what === "inside" && s.floor === "all",
    `floor ${s.floor}`,
  );
});
await part("a click on the ground", async () => {
  // What is in the middle now is what was pressed: Enter, which presses the middle, then changes next to nothing.
  let [said, almost] = [null, null];
  let [failed, beside, only] = [0, 0, 0];
  /** the middle and what Enter reaches round it (24 pixels) */
  const around = [[0, 0], ...[[13, 8], [26, 16]].flatMap(([r, n]) => Array.from({ length: n }, (_, i) => [Math.round(r * Math.sin((i * 2 * Math.PI) / n)), Math.round(r * Math.cos((i * 2 * Math.PI) / n))]))]; // prettier-ignore
  const pressable = async (x, y) => {
    await p.mouse.move(x, y);
    await p.waitForTimeout(120); // (a city asks what is under the pointer about twelve times a second)
    await drawn(p);
    return (
      (await canvas.evaluate((el) => el.style.cursor)) === "pointer" ||
      ((await way.count()) > 0 && (await way.first().isVisible()))
    );
  };
  for (const closer of [3, 0, 5, 7])
    for (let row = 0; row < 9 && !said?.ok; row++)
      for (let col = 0; col < 9 && !said?.ok; col++) {
        if (!row && !col) await begin(closer);
        if (!col) console.log("Ground search", { closer, row, failed });
        const at = [box.x + box.width * (0.12 + col * 0.055), box.y + box.height * (0.5 + row * 0.052)];
        // Enter means also what is a little beside the middle (24 pixels): no building may be that near.
        let free = true;
        for (const [dx, dy] of around) if (free && (await pressable(at[0] + dx, at[1] + dy))) free = false;
        if (!free) continue;
        const what = c.point ? await p.evaluate(c.point, [at[0] - box.x, at[1] - box.y]) : null;
        if (c.point && !what) continue; // the sky
        const x = await did(p, () => p.mouse.click(...at));
        let off = 0;
        if (what) {
          const [now, mid] = [await p.evaluate(c.where, what), await middle()];
          off = Math.hypot(now[0] + box.x - mid[0], now[1] + box.y - mid[1]);
        }
        // From the new place a building may stand within Enter's reach of the middle: Enter means that then, and is tried elsewhere.
        const mid2 = await middle();
        let clear = true;
        let ground = true; // the very middle
        for (const [i, [dx, dy]] of around.entries()) if (clear && (await pressable(mid2[0] + dx, mid2[1] + dy))) [clear, ground] = [false, i > 0];
        if (!clear) {
          // A click means only what is right under it, so in the very middle it says as much as Enter: next to nothing may change.
          const twice = ground && !what ? await did(p, () => p.mouse.click(...mid2)) : null;
          console.log("Ground press with a building beside the middle now", JSON.stringify({ closer, at: at.map(Math.round), went: f(x.went), off: f(off), twice: twice && f(twice.went) }));
          if (off < 6 && x.went > 0.5 && near(x.turned, 0, 0.02) && !(twice && twice.went > x.went * 0.2)) {
            beside++;
            if (what) almost ??= { ok: true, more: `eye went ${f(x.went)}; the point is ${f(off)} pixels from the middle; Enter not tried here, for a building stands beside every middle` };
            else if (twice) almost ??= { ok: true, more: `eye went ${f(x.went)}, then with a click in the middle ${f(twice.went)}; Enter not tried here, for a building stands beside every middle` };
          } else failed++;
          await begin(closer);
          continue;
        }
        // Enter alone can't tell a wrong point from the right one: it presses whatever is in the middle now.
        await canvas.focus();
        const again = await did(p, () => p.keyboard.press("Enter"));
        const s = await seen();
        // Enter presses what is there: the point stays about where it is. (The eye may go further, for a clearer look at it.)
        let then = 0;
        if (what) {
          const [now, mid] = [await p.evaluate(c.where, what), await middle()];
          then = Math.hypot(now[0] + box.x - mid[0], now[1] + box.y - mid[1]);
        }
        // Where something would stand before it from every other place, one looks at it from where one saw it: then the eye only
        // turns. That is right, but it isn't all there is to try.
        if (what && x.went < 0.5 && off < 6 && then < 24 && s.what === "city") {
          only++;
          almost ??= { ok: true, more: `the eye only turned, by ${f(x.turned)}; the point is ${f(off)} pixels from the middle, ${f(then)} after Enter` };
          await begin(closer);
          continue;
        }
        said = { ok: x.went > 0.5 && near(x.turned, 0, 0.02) && s.what === "city" && (what ? off < 6 && then < 24 : again.went < x.went * 0.2), more: `eye went ${f(x.went)}, then with Enter ${f(again.went)}${what ? `; the point is ${f(off)} pixels from the middle, ${f(then)} after Enter` : ""}` };
        if (!said.ok) {
          failed++;
          console.log("Ground press that did not", JSON.stringify({ closer, at: at.map(Math.round), turned: f(x.turned), went: f(x.went), again: f(again.went), off: f(off), then: f(then), what: s.what, id: s.id }));
          await begin(closer);
        }
      } // prettier-ignore
  said ??= almost; // (a press after which Enter was wrong stays wrong)
  if (!said) return null;
  check(
    "a click on the ground makes that point the middle; Enter presses the middle",
    said.ok && failed < (c.point ? 1 : 3) && only < 6,
    `${said.more}; ${failed} places where it did not${only ? `, ${only} where the eye only turned to it` : ""}${beside ? `, ${beside} with a building beside the middle afterwards` : ""}`,
  );
});
if (c.solid) await part("what the picture says is there", async () => {
  // A press asks the picture how far off a thing is. The triangles themselves say it too, only far more slowly.
  const all = [];
  for (const closer of [0, 5]) {
    await begin(closer);
    const eye = (await cam(p)).eye;
    // (many of them: how often leaves stand before it is luck for thirty points)
    for (let i = 0; i < 96; i++) {
      const at = [box.width * (0.06 + (i % 12) * 0.045), box.height * (0.16 + Math.floor(i / 12) * 0.1)];
      const [drawn, solid] = [await p.evaluate(c.point, at), await p.evaluate(c.solid, at)];
      if (drawn || solid) all.push([drawn ? len(sub(drawn, eye)) : Infinity, solid ? len(sub(solid, eye)) : Infinity]);
    }
  }
  // (leaves and people stand before it: nearer is right too, further never)
  const same = all.filter(([a, z]) => Math.abs(a - z) < 0.01 * z).length;
  const past = all.filter(([a, z]) => a > 1.01 * z).length;
  check("how far off the picture says a thing is, is how far its triangles are", all.length >= 100 && past <= 0.03 * all.length && same > all.length * 0.4, `${same} of ${all.length} the same to within 1 %, ${all.length - same - past} nearer (leaves), ${past} further off than there is anything`);
}); // prettier-ignore
await part("Enter on a building", async () => {
  // One of the buildings is brought to the middle first, by hand: not every city has one there.
  const [mx, my] = await middle();
  let there = false;
  for (let from = 0; from < 18 && !there; ) {
    await begin(4);
    for (let k = 0; k < 4 && !there; k++) {
      await p.mouse.move(mx - 3, my);
      await p.mouse.move(mx, my);
      await p.waitForTimeout(160);
      there = (await way.count()) > 0 && (await way.first().isVisible());
      if (there) break;
      const b1 = await find(true, [], k ? 0 : from);
      if (!b1) {
        if (!k) from = 18;
        break;
      }
      if (!k) from = b1.k + 1;
      await p.keyboard.down(" ");
      await p.mouse.down();
      await p.mouse.move((b1.at[0] + mx) / 2, (b1.at[1] + my) / 2);
      await p.mouse.move(mx, my);
      await p.mouse.up();
      await p.keyboard.up(" ");
      await settle(p);
    }
    if (!there && from === 0) break;
  }
  if (!there) {
    // or by the city itself: back from a building one is near it, and it is in the middle, or a little beside it (24 pixels)
    await begin(4);
    const b1 = await find(true);
    if (!b1) return null;
    await p.mouse.click(...b1.at);
    await until((x) => x.what === "inside");
    await p.keyboard.press("Escape");
    await until(inCity);
    await p.waitForTimeout(1200);
    const [nx, ny] = await middle();
    for (const [dx, dy] of [
      [0, 0],
      [24, 0],
      [-24, 0],
      [0, 24],
      [0, -24],
    ]) {
      await p.mouse.move(nx + dx - 3, ny + dy);
      await p.mouse.move(nx + dx, ny + dy);
      await p.waitForTimeout(160);
      there ||= (await way.count()) > 0 && (await way.first().isVisible());
    }
  }
  if (!there) return null;
  await canvas.focus();
  await p.keyboard.press("Enter");
  const s = await until((x) => x.what === "inside", 5000);
  check(
    "Enter goes into the building in the middle",
    s.what === "inside",
    s.id,
  );
});
await part("space in a text field", async () => {
  await begin();
  const fields =
    "input[type=text]:visible, input[type=search]:visible, input:not([type]):visible, textarea:visible";
  let field = p.locator(fields).first();
  for (const name of ["Chat", "Guide", "Buildings", "Citizens"]) {
    if (await field.count()) break;
    const tab = p
      .getByRole("tab", { name })
      .or(p.getByRole("button", { name, exact: true }));
    if (await tab.count()) await tab.first().click();
    await settle(p);
    field = p.locator(fields).first();
  }
  if (!(await field.count())) return null;
  await field.click();
  await p.mouse.move(cx, cy); // the pointer over the picture, the focus in the field
  await p.keyboard.type("a b");
  check(
    "space types a space in a text field, also with the pointer over the picture",
    (await field.inputValue()).includes("a b"),
    await field.inputValue(),
  );
});
await part("a ride", async () => {
  await begin();
  await p.evaluate(c.ride);
  await p.waitForTimeout(1500);
  if (!(await seen()).from) return null;
  // The ride turns by itself too: so only the moment of the drag is measured, and the middle one of five.
  const look = async (dx) => {
    const all = [];
    for (let k = 0; k < 5; k++) {
      await p.mouse.move(cx, cy);
      await p.mouse.down();
      await p.mouse.move(cx + Math.sign(dx) * 6, cy);
      await p.waitForTimeout(80);
      all.push(
        (
          await did(
            p,
            () => p.mouse.move(cx + dx, cy),
            (q) => q.waitForTimeout(70),
          )
        ).turned,
      );
      await p.mouse.up();
    }
    return all.sort((a, b) => a - b)[2];
  };
  const [x, z] = [await look(-150), await look(150)];
  check(
    "on a ride a drag looks round with the hand, and the ride goes on",
    x < -0.05 && z > 0.05 && !!(await seen()).from,
    `${f(x)} and ${f(z)} rad`,
  );
  await p.getByRole("button", { name: "Zoom in", exact: true }).click();
  await p.mouse.wheel(0, -100);
  await settle(p);
  check("nor do a button and the wheel end it", !!(await seen()).from);
  await canvas.focus();
  await p.keyboard.press("Escape");
  check("Escape ends it", inCity(await until(inCity, 4000)));
});
if (one) {
  const press = (name) => p.getByRole("button", { name, exact: true }).first();
  const words = (q) => p.locator(q).evaluateAll((all) => all.map((e) => (e.getAttribute("aria-label") ?? e.textContent).replace("▾", "").trim()));
  const picture = async () => {
    await settle(p);
    const [x, y] = [box.x + box.width * 0.2, box.y + box.height * 0.2];
    return p.screenshot({ clip: { x, y, width: box.width * 0.4, height: box.height * 0.6 } });
  };
  /** How light the picture is, 0 to 255, how much of it is another than in the picture before, and how much darker each of
   *  its 48 parts is (8 by 6). */
  const compare = (a, z) =>
    p.evaluate(async (two) => {
      const [d, e] = await Promise.all(two.map(async (b64) => {
        const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
        const g = new OffscreenCanvas(i.width, i.height).getContext("2d");
        g.drawImage(i, 0, 0);
        return Object.assign(g.getImageData(0, 0, i.width, i.height).data, { w: i.width, h: i.height });
      }));
      let [l, m, other] = [0, 0, 0];
      const parts = Array.from({ length: 48 }, () => [0, 0]);
      for (let i = 0; i < d.length; i += 4) {
        const [u, v] = [d[i] + d[i + 1] + d[i + 2], e[i] + e[i + 1] + e[i + 2]];
        [l, m] = [l + u, m + v];
        if (Math.abs(u - v) > 60) other++;
        const n = i / 4;
        const at = parts[Math.floor((6 * Math.floor(n / d.w)) / d.h) * 8 + Math.floor((8 * (n % d.w)) / d.w)];
        at[0] += (u - v) / 3;
        at[1]++;
      }
      return { from: l / d.length / 0.75, to: m / d.length / 0.75, other: (400 * other) / d.length, parts: parts.map(([sum, n]) => sum / n) };
    }, [a, z].map((x) => x.toString("base64")));

  await part("the bar and the panel", async () => {
    await begin();
    const has = await p.evaluate(() => ({ sound: !!window.plug.sound, run: !!window.plug.client.run, rides: !!document.querySelector('[aria-controls$="-rides"]') }));
    const bar = await words(".cv-buttons > button");
    const meant = ["Whole city", ...(has.rides ? ["Rides"] : []), "Light", "Names", ...(has.sound ? ["Sound"] : []), "Let an hour pass", ...(has.run ? ["Time runs by itself"] : [])];
    check("the bar has the buttons of every city, in the same order", bar.map((x) => x.replace(/^Light.*/, "Light")).join() === meant.join(), bar.join(", "));
    const turns = await words(".cv-turns button");
    check("so has the group for the view", turns.join() === "Zoom in,Zoom out,Turn left,Turn right,Look from higher,Look from lower,Full picture", turns.join(", "));
    const tabs = await words('.cv-tabs [role="tab"]');
    check("the panel has the five tabs", tabs.join() === "Places,People,City,News,Chat", tabs.join(", "));
    const thin = [];
    for (const name of tabs) {
      await p.getByRole("tab", { name, exact: true }).click();
      await p.waitForTimeout(150);
      const text = await p.locator(".cv-body").innerText();
      if (text.length < 60) thin.push(`${name}: ${text}`);
    }
    check("there is something under each tab", !thin.length, thin.join(" | "));
    // where every control is on a screen of 1280 x 800, to lay one city's beside another's
    await p.getByRole("tab", { name: "Places", exact: true }).click();
    const at = await p.locator(".cv-turns, .cv-panel, .cv-tabs, .cv-buttons > button:first-child, .cv-stage").evaluateAll((all) => all.map((e) => {
      const b1 = e.getBoundingClientRect();
      return [String(e.className).replace(/cv-glass|tv-btn/g, "").trim() || "first button", ...[b1.x, b1.y, b1.width, b1.height].map(Math.round)];
    }));
    const wide = await p.evaluate(() => {
      const lost = [...document.querySelectorAll(".cv-top button, .cv-top h1, .cv-tabs button, .cv-panel")].filter((e) => {
        const b1 = e.getBoundingClientRect();
        return b1.right > innerWidth + 1 || b1.bottom > innerHeight + 1 || b1.left < -1 || e.scrollWidth > e.clientWidth + 1;
      });
      return lost.map((e) => e.textContent.slice(0, 30));
    });
    check("nothing in the bar or the tabs is cut off", !wide.length, wide.join(" | "));
    if (out) writeFileSync(`${out}/${city}-layout.json`, JSON.stringify({ city, at }, null, 1));
    console.log("LAYOUT", JSON.stringify(at));
  });

  await part("what the buttons do", async () => {
    await begin();
    const names = press("Names");
    const on = await names.getAttribute("aria-pressed");
    const a = await picture();
    await names.click();
    const z = await picture();
    const d = await compare(a, z);
    check("Names shows and hides the names on the picture", on !== (await names.getAttribute("aria-pressed")) && d.other > 0.15, `${f(d.other)} % of the picture is another`);
    // (they stay off while the light is measured: somebody's name goes with them, from one part of the picture to another)
    if (on === "false") await names.click();
    const light = p.locator('[aria-controls$="-light"]');
    const set = async (name) => {
      await light.click();
      await p.locator(".cv-menu").getByRole("button", { name, exact: true }).click();
      await p.keyboard.press("Escape");
      await p.waitForTimeout(2500);
    };
    await set("Day");
    const day = await picture();
    // How much the picture changes by itself meanwhile. A city under a mountain keeps its lamps and its lava, and its lamps
    // burn brighter at night: only where daylight fell in is it darker. So one part of the picture must be a good deal
    // darker, by far more than that part changes by itself.
    await p.waitForTimeout(2500);
    const same = await compare(day, await picture());
    await set("Night");
    const night = await compare(day, await picture());
    const most = night.parts.indexOf(Math.max(...night.parts));
    const [darker, itself] = [night.parts[most], Math.abs(same.parts[most])];
    const said = await light.getAttribute("aria-label");
    check(
      "the Light menu makes it day and night",
      darker > 12 && darker > 3 * itself && night.other > 3 && /Night/.test(said),
      `where it differs most it is ${f(darker)} darker at night (by itself it changes there by ${f(itself)}); in all as light as ${f(night.from)} by day, ${f(night.to)} at night; ${f(night.other)} % of the picture is another; ${said}`,
    );
    await set("City time");
    await names.click();
    const wide = await p.locator(".cv-panel").count();
    await press("Full picture").click();
    const gone = await p.locator(".cv-panel").count();
    await press("Full picture").click();
    check("Full picture puts the panel away and back", wide === 1 && gone === 0 && (await p.locator(".cv-panel").count()) === 1);
    if (await press("Sound").count()) {
      await press("Sound").click();
      const heard = await press("Sound").getAttribute("aria-pressed");
      await press("Sound").click();
      check("Sound is lit while it is on", heard === "true" && (await press("Sound").getAttribute("aria-pressed")) === "false");
    }
    const clock = p.locator(".cv-clock");
    const was = await clock.innerText();
    await press("Let an hour pass").click();
    await p.waitForFunction((x) => document.querySelector(".cv-clock").textContent !== x, was, { timeout: 15000 }).catch(() => {});
    check("Let an hour pass lets the city's clock go on", (await clock.innerText()) !== was, `${was}, then ${await clock.innerText()}`);
  });

  await part("names on the picture", async () => {
    await begin(4);
    await p.waitForTimeout(800);
    const city_ = await written(p);
    await shot(p, "names");
    // a building's name, pressed, opens it as a press on it does
    const known = await p.evaluate((all) => all.map(([x, y]) => ((h) => (h?.kind === "building" ? h.id : null))(window.city.desk.o.named(x, y, 0))), city_.map(({ at }) => [at[0] - box.x, at[1] - box.y]));
    const one_ = city_.find((_, i) => known[i]);
    if (one_) {
      await p.mouse.click(...one_.at);
      const s = await until((x) => x.id !== "", 5000);
      check("a building's name on the picture is the building", s.id === known[city_.indexOf(one_)], `${one_.text}: ${s.what} ${s.id}`);
    } else check("a building's name on the picture is the building", false, `none is written: ${city_.map((x) => x.text).join(", ")}`);
    check("no name lies over another in the city", !crossed(city_).length, `${city_.length} names; ${crossed(city_).join(", ")}`);
    // An open house with a few floors: each says what it is, to the left of it; and whoever is there has their name.
    await begin(4);
    const s = await storeyed(p, until, true);
    if (s) {
      await p.mouse.move(box.x + 4, box.y + box.height - 4);
      await still(p);
      await p.waitForTimeout(900);
      const all = await written(p);
      await shot(p, "names-inside");
      const meant = s.floors.map((x) => `${x.name}: ${x.use}`);
      const lost = meant.filter((x) => !all.some((y) => y.text === x));
      check("in an open house every floor has its name on the picture", !lost.length, `${s.id}: ${meant.join(", ")}${lost.length ? `; missing ${lost.join(", ")}` : ""}`);
      check("no name lies over another there", !crossed(all).length, crossed(all).join(", "));
      const i = s.floors.findIndex((x) => x.people);
      const sign = all.find((x) => x.text === meant[i]);
      if (sign) await p.mouse.click(...sign.at);
      const at = await until((x) => x.floor === i, 3000);
      check("a floor's name leads to that floor", at.floor === i, `${meant[i]}: ${at.floor}`);
      await still(p);
      await p.waitForTimeout(900);
      // Whom the drawing says one can see there, and the names, both at the same moment: whoever has none has no room for it, neither
      // over their head nor a little higher, or 22 have one already. They walk about and turn up from behind things, and are looked at
      // a few at a time: it has to be so once within six seconds. (Whether the drawing is right about whom one sees is tried by the
      // pointer below, and in the tests of each city's desk.)
      let folk = [];
      let [nameless, others, full] = [[], [], []];
      let n = 0;
      let there = 0;
      for (; n < 15 && (!n || nameless.length || others.length || !folk.length); n++) {
        if (n) await p.waitForTimeout(400);
        // (how many are on the floor is asked now as well: the hour may have turned since it was opened, and people come and go)
        const [seen, on] = await p.evaluate(([x0, y0, i]) => [window.city.scene.people().map((x) => ({ name: x.name.split(", ")[0], at: x.over() })).filter((x) => x.at).map((x) => ({ ...x, at: [x.at[0] + x0, x.at[1] + y0] })), window.city.desk.floors[i].people], [box.x, box.y, i]);
        there = on;
        folk = await written(p);
        // (the list of floors and the panel have their sides of the picture for themselves)
        const [left, right] = await p.evaluate(() => [document.querySelector(".cv-steps") ? 200 : 0, document.querySelector(".cv-panel")?.getBoundingClientRect().left ?? innerWidth]);
        const wide = Math.max(...folk.map((x) => (x.box[2] - x.box[0] - 18) / x.text.length), 0);
        const room = ({ name, at: [x, y] }) =>
          [0, 26, 52].some((up) => {
            const half = (name.length * Math.max(wide, 6.8) + 18) / 2;
            const b = [x - half - 12, y - up - 30, x + half + 12, y - up + 9]; // (with the room a name keeps round itself, and four pixels for the measuring)
            const free = b[0] >= box.x + left && b[1] >= box.y && b[2] <= Math.min(box.x + box.width, right - 20) && b[3] <= box.y + box.height;
            return free && folk.every((x) => !crossed([{ text: name, box: b }, x]).length);
          });
        const none = seen.filter((x) => !folk.some((y) => y.text === x.name));
        nameless = folk.length >= 22 ? [] : none.filter(room).map((x) => x.name);
        full = none.map((x) => x.name).filter((x) => !nameless.includes(x));
        others = folk.filter((x) => !seen.some((y) => y.name === x.text)).map((x) => x.text);
      }
      await shot(p, "names-floor");
      const twice = folk.map((x) => x.text).filter((x, k, all) => all.indexOf(x) !== k);
      check("no two of them have one name", !twice.length, twice.join(", "));
      check("whoever is on it has their name there, and nothing else has", folk.length > 0 && folk.length <= there && !others.length && !nameless.length, `${there} there, right at the ${n}. look; ${folk.map((x) => x.text).join(", ") || "none"}${full.length ? `; no room for ${full.join(", ")}` : ""}${nameless.length ? `; without a name ${nameless.join(", ")}` : ""}${others.length ? `; not there ${others.join(", ")}` : ""}`);
      // The pointer finds out by itself who is where: under each name it finds them. And where it knows of walls as well (the drawings
      // that are asked what they show), all over the picture nobody but a few whose head is hidden, or who has no room.
      const now_ = await written(p);
      // (In a great hall somebody far off is three pixels wide: whom steps of four miss is looked for pixel by pixel below their head.)
      const under = await p.evaluate(([all, x0, y0]) => {
        const { scene } = window.city;
        const heads = new Map(scene.people().map((x) => [x.name.split(", ")[0], x.over()]));
        const finds = (text, x1, x2, y1, y2, step) => {
          for (let y = y1; y < y2; y += step) for (let x = x1; x <= x2; x += step) if (((h) => h?.kind === "person" && h.words.includes(text))(scene.at(x, y, 2))) return true;
          return false;
        };
        return all.filter(({ text, box: [l, , r, foot] }) => {
          const x = (l + r) / 2 - x0;
          const head = heads.get(text);
          return !finds(text, x - 16, x + 16, foot - y0, foot - y0 + 80, 4) && !(head && finds(text, head[0] - 6, head[0] + 6, head[1], head[1] + 40, 1));
        }).map((x) => x.text);
      }, [now_, box.x, box.y]);
      check("under a name the pointer finds who it is of", now_.length > 0 && under.length <= now_.length / 10, `${now_.length - under.length} of ${now_.length}${under.length ? `; not ${under.join(", ")}` : ""}`);
      if (c.walls) {
        const met = await p.evaluate(([w, h]) => {
          const all = {};
          for (let y = 40; y < h - 10; y += 10) for (let x = 205; x < w - 10; x += 10) ((h_) => h_?.kind === "person" && (all[h_.words] = (all[h_.words] ?? 0) + 1))(window.city.scene.at(x, y, 0));
          return Object.entries(all).filter(([, times]) => times > 1).map(([words]) => words);
        }, [box.width - 420, box.height]);
        const silent = met.filter((x) => ![...now_.map((y) => y.text), ...full].some((y) => x.includes(y)));
        check("and all over the picture nearly everybody it finds has a name", silent.length <= Math.max(1, met.length / 4), `${met.length - silent.length} of ${met.length}${silent.length ? `; not ${silent.join(" | ")}` : ""}`);
      }
      if (folk.length) {
        await p.mouse.move(...folk[0].at);
        await p.waitForTimeout(200);
        const [now] = (await written(p)).filter((x) => x.text === folk[0].text); // (they walk about)
        await p.mouse.click(...(now ?? folk[0]).at);
        await p.waitForTimeout(300);
        const told = p.locator(".cv-told");
        const text = (await told.count()) ? await told.innerText() : await p.locator(".cv-body h2").first().innerText();
        check("somebody's name tells who they are", text.includes(folk[0].text), `${folk[0].text}: "${text}"`);
      }
      // How many there are is what the list says, and a light that somebody chose moves nobody: it is only the light. (One may be
      // on the stairs just then, so it is looked at up to three times: somebody the light moves would be gone each time.)
      const count = () => p.evaluate(c.drawn ?? (() => window.city.desk.floors.map((x) => x.people)));
      const same = (a, b) => a.length === b.length && a.every((n, k) => n === b[k]);
      const some = (a) => a.some((n) => n > 0);
      let lit = [];
      for (let i = 0; i < 3 && !(some(lit[0] ?? []) && same(lit[0], lit[1])); i++) {
        lit = [];
        for (const h of [12, 0]) {
          await p.evaluate((x) => window.city.scene.hour(x), h);
          await p.waitForTimeout(2500);
          lit.push(await count());
        }
      }
      check("the light of midnight moves nobody in the house", some(lit[0]) && same(lit[0], lit[1]), lit.map((x) => x.join("+")).join(", then "));
      await p.evaluate(() => window.city.scene.hour(12));
      if (c.drawn) {
        const listed = async () => {
          let [told, are] = [[], []];
          for (let i = 0; i < 4 && !(some(are) && same(told, are)); i++) {
            if (i) await p.waitForTimeout(700);
            [told, are] = [(await until(() => true)).floors.map((x) => x.people), await count()];
          }
          return [some(are) && same(told, are), `${told.join("+")} of ${are.join("+")}`];
        };
        check("the list of floors says how many are drawn on each, at home", ...(await listed()));
        // and in a place, where nobody is known by name
        const at = await storeyed(p, until, false);
        await p.waitForTimeout(1200);
        const [right, told] = await listed();
        check("and in a place", right, `${at?.id}: ${told}`);
      }
      const high = await storeyed(p, until, false, true);
      await still(p);
      await p.waitForTimeout(900);
      const every = (await written(p)).map((x) => x.text);
      const gone = (high?.floors ?? []).map((x) => `${x.name}: ${x.use}`).filter((x) => !every.includes(x));
      await shot(p, "names-high");
      check("also where there are many floors, or they lie close together", !!high && !gone.length, `${high?.id}: ${high?.floors.length} floors${gone.length ? `; missing ${gone.join(", ")}` : ""}`);
      await press("Names").click();
      check("and none is there once they are off", (await written(p)).length === 0);
      await press("Names").click();
    } else check("in an open house every floor has its name on the picture", false, "no house of two to six floors with somebody in it was found");
  });

  await part("names in the panel", async () => {
    await begin(4);
    const b1 = first ?? (await find(true));
    if (!b1) return null;
    const name = b1.name.replace(/\s*See Inside.*/i, "").trim();
    await p.getByRole("tab", { name: "Places", exact: true }).click();
    await p.locator(".cv-body input").first().fill(name);
    await p.waitForTimeout(300);
    const row = p.locator(".cv-rows button").filter({ hasText: name }).first();
    await row.click();
    const s = await until((x) => x.what === "inside");
    const title = await p.locator(".cv-body h2").first().innerText();
    check("a building is found by its name, and its name opens it as a press on it does", s.what === "inside" && title.startsWith(name), `${name}: ${s.id}, "${title}"`);
    await p.waitForTimeout(2500);
    await shot(p, "page");
    await canvas.focus();
    await p.keyboard.press("Escape");
    await until(inCity);
    await p.getByRole("tab", { name: "People", exact: true }).click();
    const who = p.locator(".cv-rows button").first();
    const called = (await who.locator("b").innerText()).trim();
    await who.click();
    await p.waitForTimeout(300);
    const page = await p.locator(".cv-body h2").first().innerText();
    check("a person's name leads to their page", page.startsWith(called), `${called}: "${page}"`);
  });

  await part("somebody in the picture", async () => {
    let tried = 0;
    // In the middle of some cities nobody walks (a fall of lava): then in the streets, where one is after leaving a place.
    const leaving = (n) => async () => {
      await begin();
      await p.getByRole("tab", { name: "Places", exact: true }).click();
      const list = p.getByRole("button", { name: "All places", exact: true });
      if (await list.count()) await list.click(); // from the page of the place before
      await p.locator(".cv-body input").first().fill(""); // (what was looked for stays in the list)
      await p.locator(".cv-body .cv-rows button").nth(n).click();
      await p.waitForTimeout(2500);
      await p.getByRole("button", { name: "Back to the city", exact: true }).first().click();
      await still(p);
    };
    for (const go of [...[9, 7, 11, 5].map((x) => () => begin(x)), ...[0, 2, 4, 6, 8].map(leaving)]) {
      await go();
      const people = p.locator(".cv-who:not(.cv-told)");
      for (let i = 0; i < 200; i++) {
        const at = [box.x + box.width * (0.1 + (i % 20) * 0.026), box.y + box.height * (0.2 + Math.floor(i / 20) * 0.07)];
        await p.mouse.move(...at);
        await p.waitForTimeout(90);
        if (!(await people.count())) continue;
        tried++;
        await p.mouse.click(...at);
        await p.waitForTimeout(200);
        const told = p.locator(".cv-told");
        if (!(await told.count())) continue;
        const text = await told.innerText();
        check("a press on somebody tells who they are and what they do", text.length > 12, text);
        return;
      }
    }
    return tried ? check("a press on somebody tells who they are and what they do", false, `${tried} tried`) : null;
  });
} // prettier-ignore
if (out) {
  await begin();
  await p.screenshot({
    path: `${out}/${city}-city.jpg`,
    type: "jpeg",
    quality: 85,
  });
}
await p.close();

await part("a real hand", async () => {
  await fresh();
  // With motion: with less motion asked for the view is there at once, as it should be.
  const q = await start({ reducedMotion: "no-preference" });
  {
    const u = await setUp(q);
    await write(q);
    const { max, left, off, round, rose, lifted } = await roundOnce(q, u);
    const limit = { ...LIMITS, ...c.most };
    check("turned all the way round by a hand that trembles, one is back where one was and looks down no more steeply", round.every((x) => near(x, 1, 0.03)) && most(left) < 2 && most(off) < 3, `turned round ${round.map(f).join(", ")} times; ${left.map(f).join(", ")} degrees left, on the way up to ${f(most(rose))}; the eye is off by ${off.map(f).join(", ")} % of the way across`);
    // where nothing was in the way of any of these, nothing was tried
    const tried = met(rose, lifted);
    check("the view doesn't jump on the way round", tried && max.tilt < limit.tilt && max.long < limit.long && max.leap < limit.leap && max.up < limit.up, `${tried ? "" : "nothing was in the way: nothing was tried; "}up or down by at most ${f(max.tilt)} degrees for a sixtieth of a second, ${f(max.long)} in one picture (it took ${Math.round(max.ms)} ms); the eye went at most ${f(max.leap)} % of the way across, ${f(max.up)} % up or down; it was lifted by up to ${f(most(lifted))}`);

    // The same hand moves the picture to the side, there and back, and to the other side: past what stands in the way.
    const [far, ends, tilts, near2, past, sides, open, stopped, less] = [[], [], [], [], [], [], [], [], []];
    /** The hand goes there, trembling or slipping as it did, and waits until the picture stands before it lets go. */
    const holds = async (n, [dx, dy], button = "right") => {
      await q.mouse.move(u.cx, u.cy);
      await q.mouse.down({ button });
      for (let i = 1; i <= Math.ceil(n); i++) await q.mouse.move(u.cx + (dx ? dx * i : 1.5 * i * Math.sign(dy)), u.cy + (dy ? dy * i : i % 2)), await q.waitForTimeout(45);
      await still(q);
      await q.mouse.up({ button });
    };
    /** How far the picture went by itself in one picture, for each sixtieth of a second it took (three at most), in pixels. */
    const leap = (seen, pixel, right) => {
      let left = 0;
      return most(steps(seen).map((x) => {
        const at = dot(x.way, right) / pixel;
        // The eye goes against the hand, by as much. What the page heard of just before a picture may show only in the next one:
        // so what is left of this picture's way is for the next one, and none of it counts twice.
        const [now, all] = [-x.hand, left - x.hand];
        const own = at - Math.max(Math.min(0, left, all), Math.min(Math.max(0, left, all), at));
        const rest = all - (at - own);
        left = rest * now > 0 ? Math.sign(now) * Math.min(Math.abs(now), Math.abs(rest)) : 0;
        return Math.hypot(own, Math.sqrt(Math.max(0, x.went ** 2 - (at * pixel) ** 2)) / pixel) / x.long;
      }));
    };
    let [found, along] = [0, 0];
    for (const [i, [closer, keys]] of [...VIEWS, ...(c.close ?? []), ...(c.rocks ? CLOSE : [])].entries()) {
      if (i >= VIEWS.length + (c.close ?? []).length && past.length) break;
      const go = async () => {
        await u.begin(closer);
        for (const k of keys) await q.keyboard.press(k);
        return still(q);
      };
      // An arrow key goes 70 pixels: so far does the eye go for one, unless it is held on both sides.
      await go();
      // (A pixel is worth more the further off the middle is, and that may differ from one time to the next: what passes there when
      // one goes nearer is what one goes nearer to.)
      const off = () => q.evaluate(() => Math.hypot(...window.pictures.at(-1).slice(6, 9)));
      let pixel = most([await did(q, () => q.keyboard.press("ArrowRight"), still), await did(q, () => q.keyboard.press("ArrowLeft"), still)].map((x) => Math.abs(x.right))) / 70;
      const each1 = pixel / (await off());
      const again = async () => {
        const v = await go();
        pixel = each1 * (await off());
        return v;
      };
      if (!pixel) throw new Error("the arrow keys move nothing: nothing can be said");
      // It goes with the hand by just as much: 70 pixels, looked at when it stands. Where that is less, something is in the way, and
      // the same arrow key is stopped by it too.
      await again();
      const key70 = Math.abs((await did(q, () => q.keyboard.press("ArrowLeft"), still)).right) / pixel;
      await again();
      const hand70 = Math.abs((await did(q, () => u.drag(70, 0, { button: "right" }), still)).right) / pixel;
      open.push(hand70);
      if (near(hand70, 70, 3.5)) along++;
      else if (!near(hand70, key70, 15)) less.push(`${f(hand70)} for 70 of the hand, ${f(key70)} by the key`);
      const a = await again();
      const ways = [...Array(40).fill(11.9), ...Array(40).fill(-11.9), ...Array(28).fill(-11.9), ...Array(28).fill(11.9)];
      const { end, seen } = await hands(q, u, ways, "right", ways.length);
      const side = most(seen.map((x) => Math.abs(dot(sub(eyeOf(x), a.eye), a.right)))) / pixel;
      sides.push(side);
      // something was in its way there: it had to go up, or didn't get as far as the hand (476 pixels)
      if (side < 0.95 * 476 || most(seen.map((x) => Math.abs(x[3] - a.eye[1]))) / pixel > 5) past.push(1);
      // The hand goes 476 pixels to one side and 333 to the other. Where it got less far the arrow keys have to be stopped there, too.
      for (const [k, way, whole] of [["ArrowLeft", -1, 476], ["ArrowRight", 1, 333]]) {
        const got = most(seen.map((x) => way * dot(sub(eyeOf(x), a.eye), a.right))) / pixel;
        if (got >= 0.95 * whole) continue;
        await again();
        // Over what is in the way the picture goes only as fast as one can follow, and this hand turned back at once. A hand that
        // waits there has the picture with it, as far as it can go: from there the arrow key leads no further either.
        const waits = Math.abs((await did(q, () => holds(whole / 11.9, [-way * 11.9, 0]), still)).right) / pixel;
        const more = Math.min(whole - waits, Math.abs((await did(q, async () => { for (let n = 0; n < whole / 70; n++) await q.keyboard.press(k), await still(q); }, still)).right) / pixel);
        stopped.push(`${f(got)} by the hand and ${f(waits)} when it waits there, ${f(more)} more by the keys`);
        if (more > 15 || waits - got > 80) less.push(stopped.at(-1));
      }
      far.push(leap(seen, pixel, a.right));
      // (planted: the same pictures with a leap from one of them on, a quick one in the middle half in which the hand moved: up, and
      // to the side by what the hand may do there more. Both have to be found.)
      const each = steps(seen);
      const may = (i) => Math.abs(each[i].hand) + Math.abs(each[i - 1].hand);
      const quick = each.map((x, i) => i).slice(each.length >> 2, -(each.length >> 2)).filter((i) => Math.abs(each[i].hand) > 6).sort((i, j) => each[i].long * PLANTED + may(i) - each[j].long * PLANTED - may(j))[0];
      if (quick === undefined) throw new Error("no picture in which the hand moved: nothing can be said");
      const least = PLANTED * each[quick].long;
      const [rise, side2] = [least, Math.min(SURELY, least + may(quick))].map((x) => x * pixel);
      const shifts = [[0, each[quick].way[1] < 0 ? -rise : rise, 0], a.right.map((v) => v * (dot(each[quick].way, a.right) < 0 ? -side2 : side2))];
      if (shifts.every((d) => leap(seen.map((x, i) => (i <= quick ? x : x.map((v, k) => v + (d[k - 2] ?? 0)))), pixel, a.right) >= LEAP)) found++;
      ends.push(len(sub(end.eye, a.eye)) / pixel);
      tilts.push(most(seen.map((x) => Math.abs(deg(x[1]) - deg(a.w[1])))));
      near2.push(most(seen.map((x) => Math.abs(dot(sub(eyeOf(x), a.eye), a.w)))) / pixel);
      // (to try it again without a browser: tests/zion-steer.test.ts and its like take a view)
      if (far.at(-1) >= LEAP || ends.at(-1) >= 5) console.log("Moved to the side that did not", JSON.stringify({ closer, keys, eye: a.eye.map(f), way: a.w.map((x) => x.toFixed(4)), pixel: pixel.toFixed(4), end: sub(end.eye, a.eye).map(f), pictures: seen.length, longest: Math.round(most(steps(seen).map((x) => x.ms))) }));
    }
    check("moved to the side and back by a hand that trembles, it never leaps, tilts or goes nearer, and is back where it was", Math.min(...sides.slice(0, VIEWS.length)) > 100 && most(sides) < 1.05 * 476 && !less.length && most(far) < LEAP && found === sides.length && along > 2 && most(ends) < 5 && most(tilts) < 1 && most(near2) < 6 && (!c.rocks || past.length > 0), `something was in the way in ${past.length} of ${sides.length} views; ${sides.map(f).join(", ")} pixels to the side for 476 of the hand; at most ${far.map(f).join(", ")} pixels in one picture more than the hand; planted leaps found in ${found} of ${sides.length}; for 70 of the hand it goes ${open.map(f).join(", ")}; ${stopped.length ? "stopped by what is in the way: " + stopped.join("; ") + "; " : ""}${less.length ? "WITHOUT anything in the way it went less far: " + less.join("; ") + "; " : ""} ${ends.map(f).join(", ")} pixels off at the end; ${f(most(tilts))} degrees tilted, ${f(most(near2))} pixels nearer`);

    // And up and down, by a hand that slips to the side by up to 30 pixels: the city turns by that little and goes up and down
    // with the hand, both ways. What one looks at stays as far off, and moves straight across the picture.
    const UPRIGHT = [...Array(20).fill(-11.9), ...Array(20).fill(11.9), ...Array(20).fill(11.9), ...Array(20).fill(-11.9)];
    const upright = async ([closer, keys], slip) => {
      await u.begin(closer);
      for (const k of keys) await q.keyboard.press(k);
      const a = await still(q);
      const pixel = Math.abs((await did(q, () => q.keyboard.press("ArrowUp"), still)).up) / 70;
      if (!pixel) throw new Error("the arrow keys move nothing: nothing can be said");
      await q.keyboard.press("ArrowDown");
      await still(q);
      const { seen } = await hands(q, u, UPRIGHT, "left", 80, true, slip);
      const at = (x) => x.slice(6, 9).map((v, k) => v + x[2 + k]);
      const [first, far] = [at(seen[0]), len(seen[0].slice(6, 9))];
      const went = seen.map((x) => sub(at(x), first));
      const rise = went.map((x) => dot(x, a.above) / pixel);
      return {
        // (the hand takes the city along: up with the hand, the eye goes down)
        down: -Math.min(...rise),
        up: Math.max(...rise),
        change: most(seen.map((x) => Math.abs(len(x.slice(6, 9)) / far - 1) * 100)),
        deep: most(went.map((x, k) => Math.abs(dot(x, seen[k].slice(6, 9)) / len(seen[k].slice(6, 9))))) / pixel,
        lean: most(seen.map((x) => Math.abs(deg(x[1]) - deg(seen[0][1])))),
        turn: most(seen.map((x) => Math.abs(x[5] - seen[0][5]) * 57.3)),
        left: Math.abs(deg(seen.at(-1)[1]) - deg(seen[0][1])),
        leftDeep: Math.abs(dot(went.at(-1), seen.at(-1).slice(6, 9)) / len(seen.at(-1).slice(6, 9))) / pixel,
        jump: most(steps(seen).map((x) => x.tilt / x.long)),
      };
    };
    const all = [];
    for (const v of VIEWS) all.push(await upright(v, 1.5));
    const [ups, downs, change, deep, leans, turns] = ["up", "down", "change", "deep", "lean", "turn"].map((k) => all.map((x) => x[k]));
    // The slip turns the city, and a turn goes over what is in its way: it looks from higher there, and comes down again. That is
    // no more than a turn all the way round needs there (above), only in one view, in a city with things as tall as that, without a
    // jump, and gone at the end. Straight up and down the same view doesn't tilt at all.
    const rose2 = VIEWS.filter((_, i) => leans[i] >= 1 || deep[i] >= 8);
    const straight = [];
    for (const v of new Set([VIEWS[0], ...rose2])) straight.push(await upright(v, 0));
    const plain = rose2.length < (c.rocks ? 2 : 1) && most(leans) < most(rose) + 1 && all.every((x) => x.left < 1 && x.leftDeep < 8 && x.jump < limit.tilt) && straight.every((x) => x.lean < 0.2 && x.deep < 2 && x.change < 0.5 && x.turn < 0.1 && x.up + x.down > 60);
    // The hand goes 238 pixels up, twice that down, and up again. Where the city got less far one way a house, a rock or the ground
    // has to be in the way: from there the arrow keys lead no further. It goes back with the hand all the same, never further than that.
    let short = 0;
    const stops = [];
    for (const [i, [closer, keys]] of VIEWS.entries()) {
      if (Math.min(ups[i], downs[i]) >= 0.9 * 238) continue;
      if (ups[i] + downs[i] < 0.9 * 476) short++;
      // (up with the hand the eye goes down: `ups` is how far the eye went up)
      for (const [k, got, name] of [["ArrowUp", ups[i], "up"], ["ArrowDown", downs[i], "down"]]) {
        if (got >= 0.9 * 238) continue;
        await u.begin(closer);
        for (const q2 of keys) await q.keyboard.press(q2);
        await still(q);
        const pixel = Math.abs((await did(q, () => q.keyboard.press("ArrowRight"), still)).right) / 70;
        await q.keyboard.press("ArrowLeft");
        await still(q);
        const down4 = async () => { for (let n = 0; n < 4; n++) await q.keyboard.press(k), await still(q); };
        // (Past the house that stopped it the city comes after a hand that slips to the side only as fast as it slips, or it would
        // leap. So it is enough, too, that from where the hand began the keys get no further straight down or up.)
        const straight4 = Math.abs((await did(q, down4, still)).up) / pixel;
        await u.begin(closer);
        for (const q2 of keys) await q.keyboard.press(q2);
        await still(q);
        const own = Math.abs((await did(q, () => holds(20, [0, k === "ArrowUp" ? 11.9 : -11.9], "left"), still)).up) / pixel;
        const more = Math.min(238 - own, Math.abs((await did(q, down4, still)).up) / pixel);
        stops.push(`${name} ${f(got)}, ${f(own)} by itself, and from there ${f(more)} more by the keys, which get ${f(straight4)} from where it began`);
        // (what only the keys' longer step passes is said, so that one can look there)
        if (more > 30 && straight4 <= got + 15) stops.push("the keys get past what stopped it there");
        if ((more > 30 && straight4 > got + 15) || own - got > 80) short = 9;
      }
    }
    check("moved up and down by a hand that slips to the side, it goes both ways with the hand, and never nearer or further, nor does it tilt", Math.min(...ups, ...downs) > 60 && short < 2 && ups.every((x, i) => x + downs[i] < 1.05 * 476) && most(change) < 0.5 && plain && Math.min(...turns) > 4, `up ${ups.map(f).join(", ")} and down ${downs.map(f).join(", ")} pixels while it turned by ${turns.map(f).join(", ")} degrees; ${stops.length ? "stopped by what is in the way: " + stops.join(", ") + "; " : ""}${change.map(f).join(", ")} % nearer or further, ${deep.map(f).join(", ")} pixels into the picture; ${leans.map(f).join(", ")} degrees tilted${straight.map((x) => `; straight up and down in that view ${f(x.lean)} degrees, ${f(x.deep)} pixels`).join("")}`);
  }
}); // prettier-ignore

// With motion, as most people have it: the city stays with the hand, it doesn't come after it.
// What is in the way of a move to the side lifts the view: a rock, a trunk, a roof, the island's edge. So does an arrow key. Whatever
// it was, the next hand begins from what one sees: up goes up and stays there, and to the side and back is back. Tried where something
// does lift it, which the arrow keys look for along one line after another, and in two views where nothing does.
await part("one hand after another", async () => {
  await fresh();
  const q = await start({ reducedMotion: "no-preference" });
  const u = await setUp(q);
  const hold = async (button) => (await q.mouse.move(u.cx, u.cy), await q.mouse.down({ button }));
  const free = async (button) => {
    await still(q);
    await q.mouse.up({ button });
    // (long enough for it to sink again, if it does)
    await q.waitForTimeout(500);
  };
  /** The hand goes on by so many pixels from `x` to the side in steps of 10. Up it begins slantwise, and slips to the side by one now and then. */
  const on = async (dx, dy, x = 0) => {
    // (as far as the controls take for the slip of a press, and a little more)
    if (dy) await q.mouse.move(u.cx + x + 3, u.cy + 3), await q.waitForTimeout(30);
    const n = Math.round(Math.max(Math.abs(dx), Math.abs(dy)) / 10);
    for (let i = 1; i <= n; i++) await q.mouse.move(u.cx + x + (dx ? (dx * i) / n : i % 3 === 1 && i < n ? 1 : 0), u.cy + (dy ? (dy * i) / n : i % 3 ? 0 : 1)), await q.waitForTimeout(30);
  };
  const goes = async (dx, dy, button = "right") => (await hold(button), await on(dx, dy), await free(button));
  /** One hand there and back again. */
  const returns = async (dx) => (await hold("right"), await on(dx, 0), await on(-dx, 0, dx), await free("right"));
  const other = { ArrowLeft: "ArrowRight", ArrowRight: "ArrowLeft" };
  const o = { lifted: [0, 0], rose: 0, up: [], aside: [], back: [], keys: [], corner: [], edge: [], kept: [] };
  const [bad, stops] = [[], []];
  let [lines, plain] = [0, 0];
  for (const [closer, keys] of [...(c.lifts ?? []), ...(c.views ?? []), ...(c.close ?? []), ...CLOSE, ...VIEWS])
    for (const way of ["ArrowLeft", "ArrowRight"]) {
      if (plain > 1 && o.lifted[1] > 0 && (o.rose > 2 || (o.rose > 0 && lines > 9))) break;
      const at = async (presses) => {
        await u.begin(closer);
        for (const k of [...keys, ...Array(presses).fill(way)]) await q.keyboard.press(k);
        await still(q);
      };
      await at(0);
      lines++;
      // (one of the two goes its whole way, also right at an edge)
      let [pixel, before] = [0, -1];
      for (const k of [way, other[way]]) pixel = Math.max(pixel, Math.abs((await did(q, () => q.keyboard.press(k), still)).right) / 70);
      await at(0);
      for (let n = 0; pixel && n < 14 && before < 0; n++) {
        const x = await did(q, () => q.keyboard.press(way), still);
        if (x.up / pixel > 8) before = n;
        else if (Math.abs(x.right) < pixel * 10) {
          // it goes no further that way: but up or down it does, also where one looks along the edge from above
          if (o.edge.length > 3) break;
          const [up, down] = [await did(q, () => goes(0, 60), still), await did(q, () => goes(0, -60), still)];
          o.edge.push(Math.max(Math.abs(up.up), Math.abs(down.up)) / pixel);
          if (o.edge.at(-1) < 40) bad.push(`at the edge neither up nor down ${JSON.stringify({ closer, keys, way, up: f(up.up / pixel), down: f(down.up / pixel) })}`);
          break;
        }
      }
      if (!pixel || (before < 0 && plain > 1)) continue;
      const go = () => at(Math.max(0, before));
      const aside = (way === "ArrowLeft" ? 1 : -1) * (before < 0 ? 330 : 80);
      const tell = (what, x) => bad.push(`${what} ${JSON.stringify({ closer, keys, way, before, up: f(x.up / pixel), right: f(x.right / pixel), nearer: f(x.nearer / pixel), tilted: x.tilted.toFixed(3) })}`);
      await go();
      const first = await cam(q);
      // (with the slip a hand up begins with: three pixels may be past a trunk, and the picture comes down behind it)
      const over = (await did(q, async () => (await hold("right"), await on(aside, 0), await q.mouse.move(u.cx + aside + 3, u.cy), await q.waitForTimeout(30), await free("right")), still)).up / pixel > 8;
      const there = await cam(q);
      if (over) o.lifted[0]++;
      if (before < 0) plain++;
      /** The city goes 100 pixels down with the hand, so the eye up; by the left button as well as by the right. */
      const rises = async (what, act, from) => {
        const up = await did(q, act, still, from);
        const high = up.up / pixel;
        // (what the rock kept from the hand on its way to the side it has once it is higher, for the city stays under the hand: that far
        // and no further, and nothing where nothing was kept. It is said below how far that was.)
        const ahead = from && up.right * aside < 0 ? Math.max(0, Math.abs(aside) - Math.abs(dot(sub(there.eye, first.eye), there.right)) / pixel) : 0;
        const right = Math.max(0, Math.abs(up.right) / pixel - ahead);
        // (a roof or a bough may stop it: then the next hand goes no further either)
        // (five pixels for the measuring. Round a corner up to eight go to the side before it is plain that it goes up: beside a rock the
        // view may go up by two and a half for each of them, 20 more, and on a roof as many of the way up are under what lifted it, 8
        // less; and to the side it may still be those 8 from where it was. A little less than that is allowed each time.)
        const [least, most_, aside_] = from ? [88, 120, 12] : [95, 105, 5];
        const more = high < least ? Math.abs((await did(q, () => goes(0, 60), still)).up) / pixel : 0;
        if (high < least && more <= 15) stops.push(high);
        o.aside.push(right);
        if (ahead) o.kept.push(Math.min(ahead, Math.abs(up.right) / pixel));
        if ((high < least && more > 15) || high > most_ || right > aside_ || Math.abs(up.nearer) / pixel > 5 || Math.abs(up.tilted) > 0.01) tell(what, up);
        else if (high >= 95 && over && what === "up") o.rose++;
        return high;
      };
      o.up.push(await rises("up", () => goes(0, 100, lines % 2 ? "left" : "right")));
      const back = await did(q, () => returns(60), still);
      o.back.push(back.went / pixel);
      if (back.went / pixel > 5) tell("there and back", back);
      // One hand to the side and then up, without a stop: up from where the same hand to the side had led. (When it turns the corner
      // the picture is still on its way there.)
      await go();
      // (measured from where this one began, should it be a little beside the first)
      const led = { ...there, eye: sub(there.eye, sub(first.eye, (await cam(q)).eye)) };
      o.corner.push(await rises("round a corner, up", async () => (await hold("right"), await on(aside, 0), await on(0, 100, aside), await free("right")), led));
      // lifted by the keys, and then looked at from higher and from lower
      await go();
      if ((await did(q, () => q.keyboard.press(way), still)).up / pixel > 8) o.lifted[1]++;
      for (const k of ["Shift+ArrowUp", "Shift+ArrowDown", "Shift+ArrowDown"]) {
        await q.keyboard.press(k);
        await still(q);
        const x = await did(q, () => returns(way === "ArrowLeft" ? -60 : 60), still);
        o.keys.push(x.went / pixel);
        if (x.went / pixel > 5) tell(`after ${k}, there and back`, x);
      }
    }
  for (const x of bad) console.log("Not where the hand left it:", x);
  // (something has to have lifted it, and it to have gone up from there, or nothing was tried)
  const enough = o.lifted[0] > 0 && o.lifted[1] > 0 && o.rose > 0 && stops.length < o.up.length;
  check("up from where something had lifted the view it goes up and stays, and to the side and back is back", !bad.length && o.up.length > 1 && enough, `along ${lines} lines something lifted it ${o.lifted[0]} times under the hand and ${o.lifted[1]} times with the keys, and it went up from there ${o.rose} times; ${f(Math.min(...o.up))} to ${f(most(o.up))} pixels up for 100 of a new hand, ${f(Math.min(...o.corner))} to ${f(most(o.corner))} for one that turned a corner, and ${f(most(o.aside))} to the side at most${o.kept.length ? ` (${o.kept.length} times it had what a rock had kept from the hand before, up to ${f(most(o.kept))})` : ""}; at the edge ${o.edge.length ? f(Math.min(...o.edge)) : "(not reached)"} of 60; ${stops.length} times stopped by something solid; back to within ${f(most(o.back))} pixels, and ${f(most(o.keys))} after the keys; ${bad.length} went wrong`);
}); // prettier-ignore

await part("the city stays with the hand", async () => {
  await fresh();
  const m = await start({ reducedMotion: "no-preference" });
  const t = await setUp(m);
  await t.begin();
  await m.waitForTimeout(3500);
  // Read from the pictures themselves: how long after the page heard of the hand's last move the first picture shows nine tenths of
  // it. A busy computer makes few pictures, so the third one after it counts as at once, however late it comes.
  await write(m);
  await m.evaluate(() => addEventListener("pointermove", () => void (window.heard = performance.now()), true));
  const late = async (button, what) => {
    await m.evaluate(() => void (window.pictures.length = 0));
    await m.waitForTimeout(400);
    await t.drag(120, 0, { button, keep: true });
    await m.waitForTimeout(2500);
    const [seen, at] = await m.evaluate(() => [window.pictures, window.heard]);
    await m.mouse.up({ button });
    await m.waitForTimeout(1500);
    const end = seen[seen.length - 1];
    const off = (x) => (what === "turned" ? Math.abs(by(end[5], x[5])) : len(sub(eyeOf(x), eyeOf(end))));
    const after = seen.filter((x) => x[0] >= at);
    const n = after.findIndex((x) => off(x) < 0.1 * off(seen[0]));
    return { all: off(seen[0]), n: n + 1, ms: after[n][0] - at };
  };
  const [x, y] = [await late("left", "turned"), await late("right", "moved")];
  check("0.3 seconds after the hand the city is there, turned and moved", near(x.all, 120 * 0.0055, 0.08) && y.all > 1 && [x, y].every((q) => q.ms <= 300 || q.n <= 3), `turned ${f(x.all)} after ${f(x.ms)} ms in picture ${x.n}, moved ${f(y.all)} after ${f(y.ms)} ms in picture ${y.n}`);
  // Back to the whole city, and nearer at once: the flight goes on, and ends that much nearer to where it was going.
  await t.begin(3);
  const rest = await cam(m);
  await t.begin();
  const whole = await cam(m);
  await t.begin(7);
  const close = await cam(m);
  await m.evaluate(c.begin);
  await m.waitForTimeout(150);
  await t.canvas.focus();
  for (let i = 0; i < 3; i++) await m.keyboard.press("+");
  const ended = await still(m);
  const [offBy, wide, back] = [len(sub(ended.eye, rest.eye)), len(sub(whole.eye, rest.eye)), len(sub(close.eye, rest.eye))];
  check("nearer in the middle of the flight back to the whole city: the flight goes on, and ends that much nearer", wide > 1 && back > 1 && offBy < 0.15 * Math.min(wide, back), `${f(offBy)} from where the same three steps lead from rest; the whole city is ${f(wide)} from there, where it set out ${f(back)}`);
  // A hand that takes hold in the middle of that flight has the city from there on: it goes with the hand, as far off as it was, and
  // stays. Where it takes hold nothing leaps: no picture goes further than the flight went just before, and the hand (`may`, as a share
  // of how far off the middle is).
  const taken = async (name, page, v, act, went) => {
    await v.begin();
    const home = await cam(page);
    const homeOff = await page.evaluate(() => Math.hypot(...window.pictures.at(-1).slice(6, 9)));
    await v.begin(7);
    const from = await cam(page);
    const way = len(sub(home.eye, from.eye));
    await page.mouse.move(v.cx, v.cy);
    await page.evaluate(() => {
      window.grip = null;
      if (!window.grips) addEventListener("pointermove", (e) => e.buttons && (window.grip ??= window.pictures.length), true);
      window.grips = true;
      window.pictures.length = 0;
    });
    await page.evaluate(c.begin);
    // (it has set out, and isn't there yet: else no flight would be under the hand)
    await page.waitForFunction(([e, far]) => window.pictures.length > 6 && Math.hypot(...e.map((x, k) => window.pictures.at(-1)[2 + k] - x)) > far, [from.eye, 0.12 * way], { timeout: 5000 });
    await act();
    const stays = await still(page);
    const [shown, grip] = await page.evaluate(() => [window.pictures, window.grip]);
    // (a picture may be written down just before the city draws it: what the hand did is in one of the first two after it)
    const under = shown.slice(grip + 2);
    if (grip === null || grip < 4 || under.length < 5) throw new Error(`${grip} pictures before the hand and ${under.length} under it: nothing can be said`);
    const mid = (x) => x.slice(6, 9).map((d, k) => d + x[2 + k]);
    const off = len(under[0].slice(6, 9));
    const px = (off * 0.9) / v.box.height; // (at most: what a pixel is worth there)
    const leaps = (all) =>
      most([eyeOf, mid].map((at) => {
        const pace = all.slice(1).map((z, k) => len(sub(at(z), at(all[k]))) / Math.max(8, z[0] - all[k][0]));
        const flight = most(pace.slice(Math.max(0, grip - 8), grip - 1));
        return most(pace.slice(grip - 1, grip + 3).map((x, k) => (x * Math.max(8, all[grip + k][0] - all[grip + k - 1][0])) / (1.5 * flight * Math.max(16.7, all[grip + k][0] - all[grip + k - 1][0]) + went.may * off)));
      }));
    const leap = leaps(shown);
    // (planted: the city a quarter of the way off to the side from where the hand takes hold)
    const found = leaps(shown.map((x, k) => (k < grip ? x : x.map((d, n) => (n === 2 ? d + off / 4 : d)))));
    const gone = len(sub(eyeOf(shown[grip - 1]), from.eye)) / way;
    const left = len(sub(stays.eye, home.eye)) / way;
    const w = under[0].slice(6, 9).map((x) => x / off);
    // up and down and round it stays as far off; two fingers may choose another middle, and the eye goes no nearer
    const nearer = 100 * most(under.map((x) => (went.fingers ? Math.abs(dot(sub(eyeOf(x), eyeOf(under[0])), w)) / off : Math.abs(len(x.slice(6, 9)) / off - 1))));
    const by_ = went.how(under[0], shown.at(-1), px);
    check(`${name} in the middle of that flight has the city from there on: no leap, no nearer or further, and there it stays`, gone > 0.1 && left > 0.1 && Math.abs(off / homeOff - 1) > 0.03 && leap < 1 && found > 1 && nearer < 1 && by_ > went.least, `${f(gone * 100)} % of the way done when it took hold, ${f(left * 100)} % left where it stays; ${f(nearer)} % nearer or further under the hand; ${f(leap)} of what a picture may go (${f(found)} with a leap planted); it went with the hand by ${f(by_)}`);
  };
  const pulled = (button, dx, dy) => async () => {
    await m.mouse.down({ button });
    for (let n = 1; n <= 12; n++) await m.mouse.move(t.cx + n * dx, t.cy + n * dy), await m.waitForTimeout(40);
    await m.mouse.up({ button });
  };
  // (by how much it has to go with the hand from the third picture on: 60 of its 120 pixels, or half the turn)
  await taken("a hand that goes down", m, t, pulled("left", 0, 10), { how: (a, z, px) => (z[3] - a[3]) / px, least: 20, may: 0.034 });
  await taken("a hand that goes to the side", m, t, pulled("left", 10, 0), { how: (a, z) => Math.abs(by(a[5], z[5])), least: 0.3, may: 0.08 });
  await taken("a hand that moves the city to the side", m, t, pulled("right", 10, 0), { how: (a, z, px) => len(sub(eyeOf(z), eyeOf(a))) / px, least: 30, may: 0.034 });
  await m.close();
  const phone = await start({ reducedMotion: "no-preference", hasTouch: true });
  const v = await setUp(phone);
  await write(phone);
  const cdp = await phone.context().newCDPSession(phone);
  const two = async (type, dx) => {
    await cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [-40, 40].map((x, id) => ({ x: v.cx + x + dx, y: v.cy, id })) });
    await phone.waitForTimeout(40);
  };
  await taken("two fingers", phone, v, async () => {
    await two("touchStart", 0);
    for (let n = 1; n <= 12; n++) await two("touchMove", n * 10);
    await two("touchEnd", 0);
  }, { fingers: true, how: (a, z, px) => len(sub(eyeOf(z), eyeOf(a))) / px, least: 30, may: 0.034 });
  await phone.close();
}); // prettier-ignore

// At other sizes: the buttons keep to one row, so that the picture stays where it is when a building opens, and no size of the page
// makes its layout go to and fro.
if (one) await part("other sizes of the page", async () => {
  await fresh();
  const p = await start();
  const { begin, until } = await setUp(p);
  const bar = () => p.evaluate(() => {
    const [top, nav, turns] = [".cv-top", ".cv-nav", ".cv-turns"].map((x) => document.querySelector(x).getBoundingClientRect());
    return { top: Math.round(top.height), nav: Math.round(nav.height), turns: Math.round(innerWidth - turns.right), more: document.querySelector(".cv-buttons").dataset.more.trim() };
  });
  for (const width of [764, 900, 1024, 1180, 1280]) {
    await p.setViewportSize({ width, height: 700 }); // (higher than wide it would be laid out as a phone)
    await begin();
    const city_ = await bar();
    await p.getByRole("tab", { name: "Places", exact: true }).click();
    const list = p.getByRole("button", { name: "All places", exact: true });
    if (await list.count()) await list.click();
    await p.locator(".cv-body .cv-rows button").first().click();
    await until((s) => s.what !== "city");
    await settle(p);
    const open = await bar();
    check(`${width} pixels wide the bar is as high with a building open as in the city`, open.top === city_.top && open.nav < 56 && open.turns >= 0 && city_.turns >= 0, `${JSON.stringify(city_)} ${JSON.stringify(open)}`);
    if (width === 1024) await shot(p, "1024");
  }
  const restless = [];
  for (const height of [440, 462, 474, 478, 482, 490, 500, 520]) {
    await p.setViewportSize({ width: 1000, height });
    await p.waitForTimeout(250);
    const n = await p.evaluate(() => new Promise((r) => {
      let changes = 0;
      const o = new MutationObserver(() => changes++);
      o.observe(document.querySelector(".cv-root"), { attributeFilter: ["class"] });
      setTimeout(() => (o.disconnect(), r(changes)), 500);
    }));
    if (n) restless.push(`${height}: ${n}`);
  }
  check("at no height does the page change its layout to and fro", !restless.length, restless.join(", "));
}); // prettier-ignore

// A phone: what goes wrong is told where one sees it, and nothing over the picture is cut off.
if (one) await part("what a phone shows", async () => {
  await fresh();
  const t = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: "reduce" });
  showing = t;
  let shut = true;
  await t.route("**/api/*/state", (r) => (shut ? r.abort() : r.continue()));
  await t.goto(url);
  const again = t.getByRole("button", { name: "Try again", exact: true });
  await again.waitFor({ timeout: 30000 });
  const seen_ = await again.evaluate((e) => {
    const [r, panel] = [e, document.querySelector(".cv-panel")].map((x) => x.getBoundingClientRect());
    return { over: panel.top - r.bottom, hit: e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) };
  });
  check("a phone says over the picture that the city doesn't open", seen_.hit && seen_.over > 0, JSON.stringify(seen_));
  await shot(t, "phone-shut");
  shut = false;
  await again.tap();
  await t.waitForFunction(c.ready, null, { timeout: 180000 });
  await t.waitForTimeout(3000);
  check("and opens it when it is asked again", (await t.locator(".cv-wait").count()) === 0);
  const u = await setUp(t);
  // Wherever somebody stands: at the edges, and right under the bar.
  await t.evaluate(() => {
    window.at = window.city.scene.at;
    window.city.scene.at = () => ({ kind: "person", words: "Somebody with a long name, who takes a rope down to the harbour before it is dark" });
  });
  const cut = [];
  for (const [x, y] of [[5, 300], [385, 300], [195, u.box.y + 6]]) {
    await t.waitForTimeout(700); // (or it is a double tap)
    await t.touchscreen.tap(x, y);
    await t.waitForTimeout(150);
    const r = await t.locator(".cv-told").boundingBox({ timeout: 3000 });
    if (r.x < 0 || r.x + r.width > 390 || r.y < u.box.y || r.width < 120) cut.push(`${x}, ${y}: ${JSON.stringify(r)}`);
  }
  await t.evaluate(() => void (window.city.scene.at = window.at));
  check("who somebody is can be read whole, also at the edge of the screen", !cut.length, cut.join(" | "));
  const row = t.locator(".cv-buttons");
  const more = () => row.evaluate((e) => e.dataset.more.trim());
  const from = await more();
  await shot(t, "phone-row");
  await row.evaluate((e) => (e.scrollLeft = e.scrollWidth));
  await t.waitForTimeout(200);
  check("the row of buttons says on which side it goes on", from === "after" && (await more()) === "before", `${from}, then ${await more()}`);
  await u.begin();
  const closer = t.getByRole("button", { name: "Zoom in", exact: true });
  await closer.scrollIntoViewIfNeeded();
  const a = await did(t, () => closer.tap({ timeout: 4000 }));
  check("a phone has the buttons that zoom and turn", a.nearer > 1 && (await t.locator(".cv-turns button").count()) === 6, f(a.nearer));
  const off = (await written(t)).length;
  // (the sheet is low then, and a finger would have to pull it up first)
  const inside = await storeyed(t, u.until, false, true); // (the most floors: they have the least room)
  await still(t);
  await t.waitForTimeout(900);
  const all = await written(t);
  await shot(t, "phone-names");
  const uses = new Set(inside?.floors.map((x) => x.use.toLowerCase()));
  const said = all.filter((x) => uses.has(x.text.toLowerCase())).length;
  check("a phone has no names in the city, and in an open house every floor's", off === 0 && !!inside && said === inside.floors.length, `${off} in the city; ${inside?.id}: ${said} of ${inside?.floors.length} floors, ${all.map((x) => x.text).join(", ")}`);
  await t.close();
}); // prettier-ignore

// Fingers, on a phone's screen.
await part("fingers", async () => {
  await fresh();
  const t = await start({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const u = await setUp(t);
  const cdp = await t.context().newCDPSession(t);
  const [tx, ty] = [u.box.x + u.box.width / 2, u.box.y + u.box.height * 0.4];
  const touch = async (type, ...pts) => {
    await cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y, id], i) => ({ x, y, id: id ?? i })) });
    await t.waitForTimeout(40);
  };
  await u.begin();
  let a = await did(t, async () => (await touch("touchStart", [tx, ty]), await touch("touchMove", [tx + 40, ty]), await touch("touchMove", [tx + 80, ty]), await touch("touchEnd")));
  check("one finger to the side turns", near(a.turned, -80 * 0.0055, 0.05), `${f(a.turned)} rad`);
  a = await did(t, async () => (await touch("touchStart", [tx, ty]), await touch("touchMove", [tx, ty + 30]), await touch("touchMove", [tx, ty + 60]), await touch("touchEnd")));
  check("one finger down moves the city down, never nearer", a.up > 1 && Math.abs(a.nearer) < 0.02 * a.up + 0.05 && near(a.tilted, 0, 0.01), `eye ${f(a.up)} up, ${f(a.nearer)} nearer`);
  const higher = t.getByRole("button", { name: "Look from higher", exact: true });
  if (await higher.count()) {
    await higher.scrollIntoViewIfNeeded();
    a = await did(t, () => higher.tap({ timeout: 4000 }));
    check("a phone has the button that looks from higher", a.tilted < -0.05, f(a.tilted));
  } else check("a phone has the button that looks from higher", false, "missing");
  a = await did(t, async () => (await touch("touchStart", [tx - 40, ty], [tx + 40, ty]), await touch("touchMove", [tx - 60, ty], [tx + 60, ty]), await touch("touchMove", [tx - 80, ty], [tx + 80, ty]), await touch("touchEnd")));
  check("two fingers apart go nearer", a.nearer > 1 && near(a.turned, 0, 0.02), f(a.nearer));
  a = await did(t, async () => (await touch("touchStart", [tx - 40, ty], [tx + 40, ty]), await touch("touchMove", [tx, ty], [tx + 80, ty]), await touch("touchMove", [tx + 20, ty], [tx + 100, ty]), await touch("touchEnd")));
  check("two fingers together move the city with them", a.right < -0.5 && Math.abs(a.nearer) < 0.05 && near(a.turned, 0, 0.02), `eye ${f(a.right)}, nearer ${f(a.nearer)}`);
  a = await did(t, async () => {
    await touch("touchStart", [tx - 40, ty, 0], [tx + 40, ty, 1]);
    await touch("touchMove", [tx - 41, ty, 0], [tx + 41, ty, 1]);
    await touch("touchEnd", [tx - 41, ty, 0]); // one lifted
    await touch("touchMove", [tx - 90, ty + 40, 0]);
    await touch("touchEnd");
  });
  check("the finger left over after two does nothing", near(a.turned, 0, 0.03) && Math.abs(a.right) < 2, `turned ${f(a.turned)}, eye ${f(a.right)}`);
  await u.begin();
  let tapped = null;
  for (const [dx, dy] of [[0, 60], [40, 90], [-50, 80], [0, 120], [60, 40], [-70, 130], [20, 20]]) {
    await touch("touchStart", [tx + dx, ty + dy]);
    await touch("touchEnd");
    tapped = await u.until((s) => s.what === "inside", 2500);
    if (tapped.what === "inside") break;
  }
  check("a tap on a building goes in", tapped?.what === "inside", tapped?.id);
  await t.waitForTimeout(1500);
  await shot(t, "phone");
  if (city === "zionnel" && !one) {
    for (const folded of [false, true]) {
      if (folded) await t.locator(".zion-fold").tap();
      const gap = await t.evaluate(() => document.querySelector(".zion-panel").getBoundingClientRect().top -
        document.querySelector(".zion-turns").getBoundingClientRect().bottom);
      console.log("Phone panel gap", { folded, gap });
      if (!(gap >= 4)) throw new Error("Zoom or tilt buttons overlap the panel");
    }
  }
  await t.close();
}); // prettier-ignore
check(
  "no errors on the page",
  errors.length === 0,
  errors.slice(0, 3).join(" | "),
);
await b.close();
const bad = results.filter((x) => !x).length;
console.log(`${city}: ${results.length - bad} of ${results.length} passed`);
process.exit(bad ? 1 : 0);
