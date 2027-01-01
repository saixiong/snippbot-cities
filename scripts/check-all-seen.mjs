/**
 * Every building of Labyrinth or Zionnel, one after another: gone to from the list, is it in the picture, and does the page
 * name it where one sees it? `node scripts/check-all-seen.mjs <labyrinth|zionnel> <url> [folder for pictures of the faults] [one]`,
 * `one` for a page with the interface of all cities: there each is opened as from the list and then shown by "Exterior".
 * On a net of points over the free part of the picture the page is asked what it shows there, by the rule that its pointer and
 * a press ask. Nothing is pressed here: that a real press opens what is named, check-city-controls.mjs tries on some buildings.
 * A building that is named nowhere is hidden from its own view. In Zionnel one may stand open at once: that it opened is all
 * that is known of it then, and those are counted apart. Two lists more are told, and are no faults: buildings at one or two
 * points only, and those that aren't in the middle of the picture, where one looks for them.
 * Ends with 1 when a building is hidden or wasn't gone to, when the list is shorter than the city, or when the page has an
 * error. It takes five to twenty minutes.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(process.cwd() + "/package.json")(
  "playwright",
);
const args = process.argv.slice(2);
const one = args.includes("one");
const [city, url, out = ""] = args.filter((a) => a !== "one");
if (!["labyrinth", "zionnel"].includes(city) || !url) {
  console.log(
    "node scripts/check-all-seen.mjs <labyrinth|zionnel> <url> [folder] [one]",
  );
  process.exit(2);
}
/** The city has more buildings than this (30 December 2026: Labyrinth 826): a shorter list says nothing about the rest. */
const LEAST = { labyrinth: 800, zionnel: 750 };
if (out) mkdirSync(out, { recursive: true });
const b = await chromium.launch({
  args: [
    process.platform === "darwin" ? "--use-angle=metal" : "--use-angle=d3d11",
    "--enable-gpu",
    "--ignore-gpu-blocklist",
  ],
});
const p = await b.newPage({
  viewport: { width: 1280, height: 800 },
  reducedMotion: "reduce",
});
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
await p.goto(url);
/** What each page is asked by. `middle`: of the part of the picture that no panel covers. */
const PAGES = {
  labyrinth: () => ({
    ready: () => window.laby?.camera().eye[2] > 0,
    // Labyrinth's rooms come in after its first picture; while their programs are compiled, 8 s at most, it names nothing.
    names: () =>
      !!window.labyRooms &&
      !!window.laby.point(window.innerWidth / 2, window.innerHeight / 2),
    canvas: ".laby-canvas",
    ids: () =>
      window.laby
        .names()
        .filter((n) => n.kind !== "loop")
        .map((n) => n.id),
    go: (id) => window.laby.fly(id),
    eye: () => window.laby.camera().eye,
    seen: () => window.laby.seen(),
    named: (x, y) => window.laby.named(x, y),
    middle: (w, h) => [0.337 * w, 0.511 * h],
  }),
  zionnel: () => ({
    ready: () => !!window.zion?.scene.ready,
    names: () => true,
    canvas: ".zion-canvas",
    ids: () =>
      window.zion.scene.homes.map(
        (h) => window.zion.scene.buildingId?.(h.id) ?? h.id,
      ),
    go: (id) => window.zion.pick(id),
    eye: () => window.zion.scene.camera.position.toArray(),
    seen: () => window.zion.seen(),
    named: (x, y) => window.zion.scene.pick(x, y),
    middle: (w, h) => [0.337 * w, 0.511 * h],
  }),
  one: () => ({
    ready: () => !!window.city && !window.city.scene.waits?.(),
    names: () =>
      !window.city.scene.laby ||
      (!!window.labyRooms && !window.city.scene.waits()),
    canvas: ".cv-canvas",
    ids: () => {
      const { laby, canyon } = window.city.scene;
      return laby
        ? laby
            .names()
            .filter((n) => n.kind !== "loop")
            .map((n) => n.id)
        : canyon.homes.map((h) => canyon.buildingId?.(h.id) ?? h.id);
    },
    // (both at once: it never begins to open, so nothing of it is still closing in the picture)
    go: (id) => {
      window.city.desk.open(id);
      window.city.desk.exterior();
    },
    eye: () => window.city.scene.eye(),
    seen: () => window.city.desk.view,
    named: (x, y) =>
      ((h) => (h?.kind === "building" ? h.id : null))(
        window.city.scene.at(x, y, 0),
      ),
    middle: () => window.city.scene.middle(),
  }),
};
await p.evaluate(`window.asked = (${PAGES[one ? "one" : city]})(); 0`);
for (const what of ["ready", "names"])
  await p.waitForFunction((what) => window.asked[what](), what, {
    timeout: 180000,
  });
await p.waitForTimeout(8000);
/** Goes to each of these and tells where that led, at how many points it is named, and what is named most instead. */
const look = (ids) =>
  p.evaluate(async (ids) => {
    const { canvas: which, go, eye, seen, named, middle } = window.asked;
    const picture = () =>
      new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const canvas = document.querySelector(which);
    const all = [];
    for (const id of ids) {
      go(id);
      const t0 = performance.now();
      // until the view stands still
      let was = "";
      for (let same = 0; same < 3 && performance.now() - t0 < 4000; ) {
        await picture();
        const now = eye().join();
        same = now === was ? same + 1 : 0;
        was = now;
      }
      const { what, id: is } = seen();
      const [mx, my] = middle(canvas.clientWidth, canvas.clientHeight);
      const names = {};
      for (let i = 0; i < 12; i++)
        for (let j = 0; j < 10; j++) {
          const n = named(
            mx * (0.12 + i * 0.16),
            my + canvas.clientHeight * (j - 4.5) * 0.078,
          );
          if (n) names[n] = (names[n] ?? 0) + 1;
        }
      let mid = 0;
      for (const dx of [-24, 0, 24])
        for (const dy of [-24, 0, 24]) mid += named(mx + dx, my + dy) === id;
      const rest = Object.entries(names)
        .filter(([n]) => n !== id)
        .sort((a, z) => z[1] - a[1])[0];
      all.push({
        id,
        what,
        is,
        own: names[id] ?? 0,
        mid,
        other: rest?.join(" "),
      });
    }
    return all;
  }, ids);
const ids = await p.evaluate(() => window.asked.ids());
const every = [...new Set(ids)];
const all = [];
for (let i = 0; i < every.length; i += 20)
  all.push(...(await look(every.slice(i, i + 20))));
/** it is the one that was asked for, and seen from outside, or open where a city opens it at once */
const there = (x) =>
  x.is === x.id &&
  (x.what === "outside" || (city === "zionnel" && x.what === "inside"));
const lost = all.filter((x) => !there(x));
const opened = all.filter((x) => there(x) && x.what === "inside").length;
const outside = all.filter((x) => there(x) && x.what === "outside");
// (a small one may stand between the points of the net: the nine in the middle find it)
const hidden = outside.filter((x) => !x.own && !x.mid);
for (const x of lost.slice(0, 40))
  console.log("NOT GONE TO", JSON.stringify(x));
const few = outside.filter((x) => (x.own || x.mid) && x.own < 3 && x.mid < 5);
const aside = outside.filter((x) => x.own >= 3 && !x.mid);
for (const [says, list] of [
  ["HIDDEN", hidden],
  ["LITTLE", few],
  ["ASIDE", aside],
])
  for (const x of list.slice(0, 40)) {
    console.log(says, JSON.stringify(x));
    if (!out) continue;
    await look([x.id]);
    await p.screenshot({
      path: `${out}/${says.toLowerCase()}-${x.id.replace(/\W+/g, "-")}.jpg`,
      type: "jpeg",
      quality: 80,
    });
  }
if (out) writeFileSync(`${out}/all.json`, JSON.stringify(all));
const short = all.length < LEAST[city];
if (short)
  console.log(`ONLY ${all.length} buildings in the list, not ${LEAST[city]}`);
console.log(
  `${city}: ${all.length} buildings asked for; ${outside.length - hidden.length} seen from outside (${few.length} at one or two points only, ${aside.length} not in the middle), ${opened} opened at once, ${hidden.length} hidden, ${lost.length} not gone to; page errors: ${errors.length}`,
);
await b.close();
process.exit(short || lost.length || hidden.length || errors.length ? 1 : 0);
