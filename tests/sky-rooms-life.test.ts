/**
 * The people in High Skerry's rooms while time goes by: each of their own people in their own way, sitting on
 * what they sit on, flying over what stands, walking to bed, and doing things together. A sample of buildings of
 * every trade, with the rules' own people in them (`dev/sky-rooms-folk.py`).
 */
import { execFileSync } from "node:child_process";
import { beforeAll, expect, test } from "vitest";
import { lowest } from "../src/sky/folk/body";
import { Inside } from "../src/sky/inside";
import { way } from "../src/sky/layout";
import { Life } from "../src/sky/life";

import type { Folk, Scene } from "../src/sky/rooms/uses";
import type { SkyTied } from "../src/sky/types";
import { asked, IDS, levels, mats, ROLE } from "./model";
import { BUILDINGS } from "../src/sky/register";
import { PYTHON } from "./python";

type Person = SkyTied & { folk?: Folk; doing?: string };
const books: Record<string, Record<string, Person[]>> = JSON.parse(
  execFileSync(PYTHON, [`${import.meta.dirname}/../dev/sky-rooms-folk.py`, "11", "13", "23"], {
    env: { ...process.env, PYTHONPATH: `${import.meta.dirname}/../server` },
    maxBuffer: 1 << 28,
  }).toString(),
);
/** Of every trade the first three houses, and every place. */
const SOME = (() => {
  const by = new Map<string, string[]>();
  for (const b of BUILDINGS) {
    const r = ROLE[b.kind];
    by.set(r, [...(by.get(r) ?? []), b.id]);
  }
  return [...IDS.filter((id) => !ROLE[asked(id).kind]), ...[...by.values()].flatMap((l) => l.slice(0, 3))];
})();
/** Each house with its people, as time goes by: what each does at every look. */
type Seen = { id: string; life: Life; it: Inside; looks: ReturnType<Life["doing"]>[] };
const seen: Seen[] = [];
beforeAll(() => {
  Inside.hour = 11;
  for (const id of SOME) {
    const a = asked(id);
    const it = new Inside({ ...a, what: "", now: "", owner: "", people: books["11"][id] }, mats, levels(id));
    while (!it.ready) it.build();
    const life = new Life(it, mats);
    const looks: Seen["looks"] = [];
    for (let n = 0; n < 1200; n++) {
      life.move(0.1);
      if (n % 10 === 0) looks.push(life.doing());
    }
    seen.push({ id, life, it, looks });
  }
}, 900_000);

test("each people in its own way: elves at the high desks, fairies up on things, nobody at what isn't theirs", () => {
  const at: Record<Folk, Map<string, number>> = { elf: new Map(), human: new Map(), fairy: new Map() };
  const bad: string[] = [];
  for (const { id, looks } of seen)
    for (const look of looks)
      for (const x of look) {
        if (!x.spot) continue;
        const k = `${x.kind} ${x.thing ?? ""}`;
        at[x.folk].set(k, (at[x.folk].get(k) ?? 0) + 1);
        if (x.spot.use?.who && !x.spot.use.who.includes(x.folk)) bad.push(`${id}: ${x.folk} at ${x.thing}`);
        if (x.folk === "fairy" && (x.kind === "seat" || x.kind === "bed")) bad.push(`${id}: a fairy in a ${x.thing}`);
        if (x.folk !== "fairy" && (x.kind === "perch" || x.kind === "air" || x.kind === "nest"))
          bad.push(`${id}: ${x.folk} ${x.kind} at ${x.thing}`);
      }
  const share = (f: Folk, test: (k: string) => boolean) => {
    const all = [...at[f].values()].reduce((a, b) => a + b, 0);
    return [...at[f]].filter(([k]) => test(k)).reduce((a, [, n]) => a + n, 0) / Math.max(1, all);
  };
  console.log(Object.fromEntries((["elf", "human", "fairy"] as const).map((f) => [f, [...at[f]].sort((a, b) => b[1] - a[1]).slice(0, 12)])));
  expect(bad.slice(0, 10)).toEqual([]);
  // Elves write at high desks, fairies are up on tops, shelves and in the air most of the time.
  expect(at.elf.get("stand high desk") ?? 0).toBeGreaterThan(20);
  expect(at.human.get("stand high desk") ?? 0).toBe(0);
  expect(share("fairy", (k) => /^(perch|air|nest)/.test(k))).toBeGreaterThan(0.6);
  expect(at.fairy.get("perch fairy shelf") ?? 0).toBeGreaterThan(20);
  expect(share("human", (k) => /stove|oven|kneading/.test(k))).toBeGreaterThan(share("fairy", (k) => /stove|oven/.test(k)));
});

test("sizes fit: who sits has the hips on the seat and the feet on the floor; who stands is on the floor; who flies is in the air", () => {
  const bad: string[] = [];
  for (const { id, it, looks } of seen)
    for (const look of looks.slice(-30))
      for (const x of look) {
        // Not while sitting down or getting up.
        if (!x.spot || x.path || x.since < 0.85) continue;
        const s = it.storeys[x.floor];
        const u = x.unit;
        // The lowest point of the feet, toe or heel: on the floor, or they hang.
        const b = x.look.build;
        const feet = Math.min(lowest(b, x.pose, 0), lowest(b, x.pose, 1)) * u + x.at.y - s.y;
        const hip = x.pose.hip[2] * u + x.at.y - s.y;
        if (x.kind === "seat") {
          // A child (or anybody whose knees are lower than the seat) sits with the feet hanging, never through the floor.
          const knee = (b.shin + b.ankle) * u;
          const hangs = x.spot.y > knee + 0.05;
          if (hangs ? feet < -0.1 || feet > x.spot.y - knee + 0.1 : Math.abs(feet) > 0.1)
            bad.push(`${id}: ${x.folk} ${x.does} on ${x.thing} ${x.spot.y.toFixed(2)}, feet at ${feet.toFixed(2)}`);
          if (hip < x.spot.y - 0.05 || hip > x.spot.y + 0.3) bad.push(`${id}: ${x.folk} on ${x.thing} ${x.spot.y.toFixed(2)}, hips at ${hip.toFixed(2)}`);
        }
        if (x.kind === "stand" && Math.abs(feet) > 0.1) bad.push(`${id}: ${x.folk} at ${x.thing}, feet at ${feet.toFixed(2)}`);
        if (x.kind === "perch" && x.does !== "perch" && Math.abs(feet - x.spot.y) > 0.12 && hip < x.spot.y - 0.05)
          bad.push(`${id}: a fairy on ${x.thing} ${x.spot.y.toFixed(2)}, in it to ${hip.toFixed(2)}`);
        if (x.kind === "bed" && (hip < x.spot.y - 0.1 || hip > x.spot.y + 0.45)) bad.push(`${id}: ${x.folk} in ${x.thing}, hips at ${hip.toFixed(2)}`);
      }
  expect(bad.slice(0, 12)).toEqual([]);
});

test("a fairy's flight goes over all that stands and under what hangs, and ends on something", () => {
  const bad: string[] = [];
  let flights = 0;
  for (const { id, it, life, looks } of seen)
    for (const look of looks)
      for (const x of look) {
        if (x.folk !== "fairy" || !x.path) continue;
        flights++;
        const s = it.storeys[x.floor];
        // Between the corners of the way, every fifth of a unit.
        const pts = [x.at, ...x.path];
        for (let i = 1; i < pts.length - 1; i++) {
          const [a, b] = [pts[i - 1], pts[i]];
          const long = Math.hypot(b.x - a.x, b.z - a.z);
          for (let n = 0; n <= long / 0.2; n++) {
            const f = long ? (n * 0.2) / long : 0;
            const p: [number, number] = [a.x + (b.x - a.x) * f, a.z + (b.z - a.z) * f];
            const y = a.y + (b.y - a.y) * f - s.y;
            // A fairy is a tenth of a unit round: what is nearer than that, she touches.
            if (long > 0.3 && y < life.topAt(s, p, 1.2, 0.1) - 0.02) bad.push(`${id}: through what stands at ${y.toFixed(2)}`);
            if (y + x.tall > life.roofAt(s, p, y + 0.02, 0.1) + 0.02)
              bad.push(`${id}: into what hangs at ${y.toFixed(2)}, ${s.things.filter((t) => t.box[0][1] > y && t.box[0][1] < y + x.tall && p[0] > t.box[0][0] - 0.1 && p[0] < t.box[1][0] + 0.1 && p[1] > t.box[0][2] - 0.1 && p[1] < t.box[1][2] + 0.1).map((t) => `${t.key} ${t.box[0][1].toFixed(2)}`)} on ${pts.map((q) => (q.y - s.y).toFixed(2)).join(" ")}`);
          }
        }
      }
  expect(flights).toBeGreaterThan(200);
  expect(bad.slice(0, 10)).toEqual([]);
});

test("they do things together: lessons, cooking, music, sales, readings, games, fittings", () => {
  const begun: Record<Scene, number> = { lesson: 0, cooking: 0, music: 0, shop: 0, reading: 0, game: 0, care: 0, fitting: 0 };
  const bad: string[] = [];
  for (const { id, life, looks } of seen) {
    for (const [k, n] of Object.entries(life.begun)) begun[k as Scene] += n;
    for (const look of looks)
      for (const x of look) {
        // Not in the moment they arrive and turn round.
        if (!x.scene || x.path || x.since < 0.8) continue;
        const lead = look.find((y) => y.id === x.scene!.lead)!;
        if (x.id === lead.id) {
          if (!x.spot?.use?.scene) bad.push(`${id}: leads ${x.scene.kind} at ${x.thing}`);
          continue;
        }
        if (lead.path) continue;
        // Who joins is near, and looks at whoever leads, unless a seat or the work turns them.
        const d = Math.hypot(x.at.x - lead.at.x, x.at.z - lead.at.z);
        if (d > 8) bad.push(`${id}: ${x.scene.kind} ${d.toFixed(1)} away`);
        if (x.kind === "stand" || x.kind === "air") {
          const want = Math.atan2(lead.at.x - x.at.x, lead.at.z - x.at.z);
          const off = Math.abs(Math.atan2(Math.sin(want - x.face), Math.cos(want - x.face)));
          if (off > 1.2 && x.scene.kind !== "cooking" && x.scene.kind !== "shop")
            bad.push(`${id}: ${x.scene.kind}, looks away by ${off.toFixed(1)}`);
        }
      }
  }
  console.log(begun);
  expect(bad.slice(0, 10)).toEqual([]);
  for (const k of ["lesson", "cooking", "music", "shop", "reading", "game", "fitting"] as const)
    expect(begun[k], k).toBeGreaterThan(2);
});

test("at night they walk or fly to bed, and lie down where a bed fits them", () => {
  const bad: string[] = [];
  let went = 0;
  for (const { id, it, life } of seen.slice(0, 60)) {
    const before = new Map(life.doing().map((x) => [x.id, x]));
    Inside.hour = 23;
    it.seat({ ...asked(id), what: "", now: "", owner: "", people: books["23"][id] });
    life.sync();
    for (const x of life.doing()) {
      const was = before.get(x.id);
      // Who changes floors is on the other one at once; who stays on it isn't in bed at one blow.
      // On the Steps each home has its own door to the street, and no way inside leads from one to the next.
      if (!x.sleeps || !was || was.floor !== x.floor || id === "steps") continue;
      const by = x.at.distanceTo(was.at);
      // Only where no way leads there, which is looked up here on its own: a step or two, or nothing.
      const s = it.storeys[x.floor];
      const none =
        by < 0.3 ||
        (x.folk === "fairy"
          ? !life.flight(s, was.at, x.at, x.tall)
          : (way(s.grid, [was.at.x, was.at.z], x.spot?.stand ?? [x.at.x, x.at.z])?.length ?? 0) < 2);
      if (by > 0.05 && !none) bad.push(`${id}: ${x.folk} ${x.id} jumped ${by.toFixed(1)}`);
      if (x.path) went++;
    }
    for (let n = 0; n < 600; n++) life.move(0.2);
    for (const x of life.doing()) if (x.sleeps && x.kind !== "bed" && x.kind !== "nest") bad.push(`${id}: ${x.id} never got to bed`);
    Inside.hour = 11;
  }
  expect(went).toBeGreaterThan(30);
  expect(bad.slice(0, 10)).toEqual([]);
});


test("what they do is what the rules say they do: who has lunch eats at a table, who rests sits down", () => {
  let [meal, eating, rest, resting] = [0, 0, 0, 0];
  for (const { id, it, life } of seen.slice(0, 50)) {
    Inside.hour = 13;
    const people = books["13"][id];
    it.seat({ ...asked(id), what: "", now: "", owner: "", people });
    life.sync();
    for (let n = 0; n < 900; n++) life.move(0.2);
    for (const x of life.doing()) {
      const doing = people.find((p) => p.id === x.id)?.doing ?? "";
      if (/lunch/i.test(doing)) {
        meal++;
        if (!x.path && (x.does === "eat" || x.does === "drink" || x.does === "talk")) eating++;
      }
      if (/rest/i.test(doing)) {
        rest++;
        if (!x.path && (x.kind === "seat" || x.kind === "perch")) resting++;
      }
    }
    Inside.hour = 11;
  }
  console.log({ meal, eating, rest, resting });
  expect(meal).toBeGreaterThan(50);
  expect(eating / meal).toBeGreaterThan(0.5);
  if (rest > 20) expect(resting / rest).toBeGreaterThan(0.5);
});

test("fairies spread out over a room: never two within a wing's breadth, unless they talk", () => {
  const bad: string[] = [];
  for (const { id, looks } of seen)
    for (const look of looks.slice(-40)) {
      const still = look.filter((x) => x.folk === "fairy" && !x.path && !x.sleeps);
      for (const [i, a] of still.entries())
        for (const b of still.slice(i + 1)) {
          if (a.floor !== b.floor || a.with === b.id || b.with === a.id) continue;
          const d = a.at.distanceTo(b.at);
          if (d < 0.45)
            bad.push(`${id}: ${a.id} and ${b.id} ${d.toFixed(2)} apart at ${a.spot?.key ?? a.kind} and ${b.spot?.key ?? b.kind}, ${a.does}/${b.does} ${a.since.toFixed(1)}/${b.since.toFixed(1)}`);
        }
    }
  expect([...new Set(bad)].slice(0, 10)).toEqual([]);
});
