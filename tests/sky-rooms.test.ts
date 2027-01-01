/**
 * The rooms of all 770 buildings and places of High Skerry, each opened once, with the people the city's rules
 * put in it at 8, 20 and 3 o'clock (`dev/sky-rooms-folk.py`). What each check caught when a fault was planted is in
 * `src/sky/rooms/README.md`.
 */
import { execFileSync } from "node:child_process";
import { expect, test } from "vitest";
import { sizeOf } from "../src/sky/folk/bodies";
import { lookOf } from "../src/sky/folk/look";
import { BIG, Inside } from "../src/sky/inside";
import { BUILDING } from "../src/sky/register";
import { MOST_EMPTY } from "../src/sky/rooms/fill";
import { emptiest } from "../src/sky/rooms/space";
import { areaOf } from "../src/sky/shape";
import { Life, type Spot } from "../src/sky/life";
import { SIZE } from "../src/sky/rooms/body";
import { KNOWN, type Folk } from "../src/sky/rooms/uses";
import type { SkyTied } from "../src/sky/types";
import { asked, IDS, levels, mats } from "./model";
import { PYTHON } from "./python";

const HOURS = [8, 20, 3] as const;
type Person = SkyTied & { folk?: Folk; floor?: number; asleep?: boolean; kin?: boolean };
/** Everybody in every building at those hours, as the rules have them. */
const books: Record<string, Record<string, Person[]>> = JSON.parse(
  execFileSync(PYTHON, [`${import.meta.dirname}/../dev/sky-rooms-folk.py`, ...HOURS.map(String)], {
    env: { ...process.env, PYTHONPATH: `${import.meta.dirname}/../server` },
    maxBuffer: 1 << 28,
  }).toString(),
);
/** A grown one of each people, of middle height: what the furniture must suit. */
const body = (folk: Folk) => sizeOf(lookOf({ id: `measure ${folk}`, people: folk, life: "grown" }), SIZE);
const BODY: Record<Folk, ReturnType<typeof body>> = { elf: body("elf"), human: body("human"), fairy: body("fairy") };
/** A cot is for a child: a child of the tallest people must fit it. */
const CHILD = sizeOf(lookOf({ id: "measure child", people: "elf", life: "child" }), SIZE);

test("all 770 buildings: a use for every thing, places for every people, two on every floor, beds that fit", () => {
  const bad: Record<string, string[]> = {
    unused: [],
    noPlace: [],
    noFairyPlace: [],
    goesNowhere: [],
    tooBig: [],
    onNothing: [],
    standsInIt: [],
    empty: [],
    notInBooks: [],
    otherPeople: [],
    notInBed: [],
    sharedBed: [],
    wrongBed: [],
    bare: [],
    corner: [],
    court: [],
  };
  let floors = 0;
  expect(IDS).toHaveLength(770);
  // For showing that a check fails on a planted fault: every so many buildings only.
  const some = Number(process.env.SKY_ROOMS_EVERY ?? 1);
  const only = process.env.SKY_ROOMS_ONLY?.split(",");
  for (const id of IDS.filter((x, i) => (only ? only.includes(x) : i % some === 0))) {
    const a = asked(id);
    const first = books["8"][id];
    const it = new Inside({ ...a, what: "", now: "", owner: "", people: first }, mats, levels(id));
    while (!it.ready) it.build();
    const life = new Life(it, mats);
    it.storeys.forEach((s, i) => {
      floors++;
      const at = `${id} ${i} ${s.kind}`;
      // Each thing says what one does with it.
      for (const t of s.things) if (!KNOWN(t.name)) bad.unused.push(`${at}: ${t.name}`);
      const spots = life.spotsOf(i);
      const walk = spots.filter((x) => x.kind === "stand" || x.kind === "seat");
      if (walk.length < 2) bad.noPlace.push(at);
      if (!s.open && !spots.some((x) => x.who.includes("fairy"))) bad.noFairyPlace.push(at);
      // What one carries away from a thing has somewhere to go on that floor.
      for (const x of spots) {
        const to = x.use?.gives && x.use.to;
        if (to && !to.some((n) => spots.some((y) => y.thing === n)))
          bad.goesNowhere.push(`${at}: ${x.thing} -> ${to.join("/")}`);
      }
      for (const x of spots) bad.tooBig.push(...fits(life, s, x).map((w) => `${at}: ${w}`));
      for (const x of spots)
        if (x.kind === "perch" && life.topAt(s, x.at, x.y) < x.y - 0.03)
          bad.onNothing.push(`${at}: ${x.key} at ${x.y.toFixed(2)}`);
      for (const x of spots)
        if ((x.kind === "stand" || x.kind === "seat" || x.kind === "bed") && !s.grid.free(...x.stand))
          bad.standsInIt.push(`${at}: ${x.key}`);
      // No round spot wider than six metres where nothing stands (the floor's grid leaves 0.18 by each thing).
      const e = s.open ? null : emptiest(s.grid);
      if (e && e.r + 0.18 > MOST_EMPTY) bad.bare.push(`${at}: ${((e.r + 0.18) * 2).toFixed(1)} m empty at ${e.at.map((v) => v.toFixed(1))}`);
    });
    // Before a noble house, its forecourt is flagged, not a bare slab of the plinth.
    if (BUILDING[id]?.part === "noble" && it.paved < 20) bad.court.push(`${id}: ${it.paved} flags`);
    for (const hour of HOURS) {
      Inside.hour = hour;
      const people = books[String(hour)][id];
      it.seat({ ...a, what: "", now: "", owner: "", people });
      life.sync();
      // Who goes to bed walks or flies there, which takes a while.
      for (let n = 0; n < 480; n++) life.move(0.25);
      const now = life.doing();
      // Nobody but those the books know, and each of their own people.
      const ids = new Set(people.map((p) => p.id));
      if (now.length !== people.length || now.some((x) => !ids.has(x.id)))
        bad.notInBooks.push(`${id} ${hour}: ${now.length} drawn, ${people.length} in the books`);
      for (const x of now) {
        const p = people.find((q) => q.id === x.id);
        if (p?.folk && p.folk !== x.folk) bad.otherPeople.push(`${id} ${hour}: ${x.id} is ${p.folk}, drawn ${x.folk}`);
      }
      // Unless a rule says the building is shut then (PEOPLE.md 6; `inside().shut`).
      const shut = people.some((p) => (p as { shut?: boolean }).shut);
      it.storeys.forEach((s, i) => {
        const here = it.folk.filter((f) => f.floor === i && f.here);
        if (here.length < 2 && !shut) bad.empty.push(`${id} ${i} at ${hour}: ${here.length}`);
        // On a big floor three or more awake are not all in one corner: two of them six metres apart, or on a floor
        // under 200 square metres 0.42 of its width (5.3 m on 160).
        const up = here.filter((f) => !f.asleep);
        const area = s.outline.reduce((a, pts) => a + Math.abs(areaOf(pts)), 0);
        if (area >= BIG && up.length >= 3) {
          const far = Math.max(...up.flatMap((a) => up.map((b) => Math.hypot(a.at.x - b.at.x, a.at.z - b.at.z))));
          if (far < Math.min(6, 0.42 * Math.sqrt(area))) bad.corner.push(`${id} ${i} at ${hour}: ${up.length} within ${far.toFixed(1)} m on ${area.toFixed(0)}`);
        }
      });
      // Who sleeps lies in a bed or a nest that fits, and alone.
      const beds = new Map<string, string>();
      for (const x of now) {
        const p = it.folk.find((f) => f.id === x.id)!;
        if (!p.asleep) continue;
        if (!x.sleeps || (x.kind !== "bed" && x.kind !== "nest")) {
          bad.notInBed.push(`${id} ${hour}: ${x.id}`);
          continue;
        }
        const key = `${x.floor} ${x.spot!.key}`;
        if (beds.has(key)) bad.sharedBed.push(`${id} ${hour}: ${x.id} and ${beds.get(key)}`);
        beds.set(key, x.id);
        // Judged here, not by the rooms' own rule: made for their people, and as long as they are.
        const o = x.spot!;
        const long = (o.room ?? 0) * 2 + 0.02;
        if (!o.who.includes(x.folk) || (o.kind === "nest") !== (x.folk === "fairy") || x.tall * 0.95 > long)
          bad.wrongBed.push(`${id} ${hour}: ${x.folk} ${x.tall.toFixed(2)} in ${o.thing} ${long.toFixed(2)}`);
      }
    }
    life.destroy();
    it.destroy();
  }
  console.log(`${floors} floors`, Object.fromEntries(Object.entries(bad).map(([k, v]) => [k, v.length])));
  for (const [k, v] of Object.entries(bad)) bad[k] = v.slice(0, 12).concat(v.length > 12 ? [`... ${v.length}`] : []);
  expect(bad).toEqual(Object.fromEntries(Object.keys(bad).map((k) => [k, []])));
}, 1_800_000);

/** Whether every people that may use a spot fits it: a seat for its knees, a bed for its length, a perch under the ceiling. */
function fits(life: Life, s: Inside["storeys"][number], x: Spot): string[] {
  const out: string[] = [];
  for (const folk of x.who) {
    const b = BODY[folk];
    if (x.kind === "seat" && (x.y > b.seat * 1.35 || x.y < b.seat * 0.45))
      out.push(`${folk} on ${x.thing}: seat ${x.y.toFixed(2)}, knees ${b.seat.toFixed(2)}`);
    const long = x.thing === "cot" ? CHILD.tall : b.tall;
    if (x.kind === "bed" && long * 0.95 > (x.room ?? 0) * 2 + 0.02)
      out.push(`${folk} in ${x.thing}: ${((x.room ?? 0) * 2).toFixed(2)} long for ${b.tall.toFixed(2)}`);
    if (x.kind === "nest" && folk !== "fairy") out.push(`${folk} in a nest`);
    if ((x.kind === "perch" || x.kind === "air") && x.y + b.tall > life.roofAt(s, x.at, x.y + 0.02) + 0.02)
      out.push(`${folk} ${x.kind} at ${x.key}: head in the ceiling`);
    if (x.kind === "air" && x.y < life.topAt(s, x.at) - 0.02) out.push(`${folk} in the ${x.thing}`);
  }
  // Nobody may use what is only for others.
  const only = x.use?.who;
  if (only && x.who.some((f) => !only.includes(f))) out.push(`${x.who} at ${x.thing}, only for ${only}`);
  return out;
}
