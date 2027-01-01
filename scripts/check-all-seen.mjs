/**
 * Every building of a city, one after another: gone to from the city's own lists, is it in the picture, and does the page name it
 * where one sees it? `node scripts/check-all-seen.mjs <city> <url> [folder for pictures of the faults] [inside]`.
 * Each is opened as from the list and then shown by "Exterior". On a net of points over the free part of the picture the page
 * is asked what it shows there, by the rule that its pointer and a press ask. Nothing is pressed here: that a real press opens
 * what is named, check-city-controls.mjs tries on some buildings. A building that is named nowhere is hidden from its own view.
 * Two lists more are told, and are no faults: buildings at one or two points only, and those that aren't in the middle of the
 * picture, where one looks for them. In Zionnel a stall without walls is looked at from outside and may stand open at once: those
 * are counted apart.
 * With `inside` each is opened instead, and waited for until its floors are listed: a fault is one that the drawing says has rooms
 * and that lists none within ten seconds. How many floors it should have, each city's own tests say.
 * Ends with 1 when there is a fault, when the lists lead to another number of buildings than the city has (CITIES), or when the page
 * has an error. It takes from ten minutes to an hour.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(process.cwd() + "/package.json")(
  "playwright",
);
/** How many buildings and places each city has: a shorter list says nothing about the rest. */
const CITIES = {
  skerry: 770,
  lavahold: 773,
  northhold: 758,
  zionnel: 854,
  labyrinth: 826,
};
// (older notes end with the word `one`, for the one interface: there is no other any more)
const words = process.argv.slice(2).filter((a) => a !== "one");
const within = words.includes("inside");
const [city, url, out = ""] = words.filter((a) => a !== "inside");
if (!CITIES[city] || !url) {
  console.log(
    `node scripts/check-all-seen.mjs <${Object.keys(CITIES).join("|")}> <url> [folder] [inside]`,
  );
  process.exit(2);
}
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
/** What the page is asked by. `middle`: of the part of the picture that no panel covers. */
const PAGE = () => ({
  ready: () => !!window.city && !window.city.scene.waits?.(),
  names: () =>
    !window.city.scene.laby ||
    (!!window.labyRooms && !window.city.scene.waits()),
  canvas: ".cv-canvas",
  // every building and place that the city's own lists lead to
  ids: async () => {
    const { client, content } = window.plug;
    const s = await client.state();
    const [found, parts] = [new Set(), new Set()];
    const read = (x) => {
      if (!x || typeof x !== "object") return;
      if (Array.isArray(x)) return x.forEach(read);
      if (x.go?.to === "place") found.add(x.go.id);
      if (x.go?.to === "part" && !parts.has(x.go.id)) {
        parts.add(x.go.id);
        read(content.part(s, x.go.id));
      }
      Object.values(x).forEach(read);
    };
    read(content.places(s));
    return [...found];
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
});
await p.evaluate(`window.asked = (${PAGE})(); 0`);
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
/** Whether the lists lead to another number than the city has, said aloud. */
const tell = (n) => {
  if (n === CITIES[city]) return false;
  console.log(
    `${n < CITIES[city] ? "ONLY " : ""}${n} buildings in the lists, not ${CITIES[city]}`,
  );
  return true;
};
if (within) {
  const faults = [];
  let [open, none] = [0, 0];
  for (const id of new Set(ids)) {
    const x = await p.evaluate(async (id) => {
      const { desk, scene } = window.city;
      desk.open(id);
      const t0 = performance.now();
      const there = () =>
        desk.view.id === id && desk.view.what === "inside" && desk.floors.length;
      while (!there() && performance.now() - t0 < 10000) {
        if (scene.rooms?.(id) === false && desk.view.what === "outside") return { id, none: true };
        await new Promise((r) => setTimeout(r, 30));
      }
      return { id, ...desk.view, floors: desk.floors.length, ok: !!there() };
    }, id); // prettier-ignore
    if (x.ok) open++;
    else if (x.none) none++;
    else {
      faults.push(x);
      console.log("DOESN'T OPEN", JSON.stringify(x));
      if (out) await p.screenshot({ path: `${out}/shut-${id.replace(/\W+/g, "-")}.jpg`, type: "jpeg", quality: 80 }); // prettier-ignore
    }
  }
  const all = new Set(ids).size;
  const short = tell(all);
  console.log(
    `${city}: ${all} buildings asked for; ${open} opened, ${none} have no rooms, ${faults.length} didn't open; page errors: ${errors.length}`,
  );
  await b.close();
  process.exit(short || faults.length || errors.length ? 1 : 0);
}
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
const short = tell(all.length);
console.log(
  `${city}: ${all.length} buildings asked for; ${outside.length - hidden.length} seen from outside (${few.length} at one or two points only, ${aside.length} not in the middle), ${opened} opened at once, ${hidden.length} hidden, ${lost.length} not gone to; page errors: ${errors.length}`,
);
await b.close();
process.exit(short || lost.length || hidden.length || errors.length ? 1 : 0);
