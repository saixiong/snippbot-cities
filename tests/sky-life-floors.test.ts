/**
 * When the hour changes indoors (A33): nobody on a floor that is seen jumps to another floor or to another place.
 * Who changes floor walks to the stair and comes out of it on the other floor; who finds no way waits and tries
 * again; they set off over the start of the hour. Over every one of the 770 buildings and places, with the rules'
 * people of seed 5, at 21, 22, 5 and 6 o'clock and the hour after; the whole house looked at (all floors seen).
 * Once the walks are over, everybody is on the floor the books say. Also on the old way (`Life.walkFloors`
 * false: everybody put at once), which this check must find.
 */
import { execFileSync } from "node:child_process";
import { expect, test } from "vitest";
import { Inside } from "../src/sky/inside";
import { Life } from "../src/sky/life";
import type { SkyTied } from "../src/sky/types";
import { asked, IDS, levels, mats } from "./model";
import { PYTHON } from "./python";

const HOURS = [21, 22, 5, 6];
const books: Record<string, Record<string, SkyTied[]>> = JSON.parse(
  execFileSync(PYTHON, [`${import.meta.dirname}/../dev/sky-rooms-folk.py`, ...[...HOURS, ...HOURS.map((h) => h + 1)].map(String)], {
    env: { ...process.env, PYTHONPATH: `${import.meta.dirname}/../server` },
    maxBuffer: 1 << 28,
  }).toString(),
);
const ONLY = process.env.SKY_LIFE_FLOORS ? Number(process.env.SKY_LIFE_FLOORS) : IDS.length;
/** PART=n of PARTS: one share of the houses, to run several at once. */
const [PART, PARTS] = [Number(process.env.PART ?? 1), Number(process.env.PARTS ?? 1)];
/** One picture at ten a second: an ease of 0.8 s into or out of a bed is not a jump, a move in one picture is. */
const DT = 0.1;
/** How far one may get in one picture: a fairy's pace and more. */
const STEP = 0.6;
/** Near enough to a stair's middle to step into it or out of it. */
const AT_STAIR = 1.05 + 1.2;

type Look = ReturnType<Life["doing"]>;
/** Who still waits after two minutes, by people, stage and what they do: for the report. */
const WAIT = new Map<string, number>();
/** Jumps between two looks at a house, on seen floors (all of them here). */
function jumps(it: Inside, a: Look, b: Look, id: string, out: string[]) {
  const before = new Map(a.filter((x) => !x.hidden).map((x) => [x.id, x]));
  const after = new Map(b.filter((x) => !x.hidden).map((x) => [x.id, x]));
  const inHouse = new Set([...a, ...b].map((x) => x.id));
  const nearStair = (floor: number, x: number, z: number) =>
    [...(it.stairs[floor] ?? []), ...(it.stairs[floor - 1] ?? [])].some((m) => Math.hypot(m[0] - x, m[1] - z) < AT_STAIR);
  for (const who of inHouse) {
    const [p, q] = [before.get(who), after.get(who)];
    // Who comes in from the street or goes out to it is not this check's (they are only in one look of the two).
    if (!a.some((x) => x.id === who) || !b.some((x) => x.id === who)) continue;
    if (p && q) {
      if (p.floor !== q.floor) out.push(`${id} ${who}: from floor ${p.floor} to ${q.floor} at once`);
      else if (p.at.distanceTo(q.at) > STEP) out.push(`${id} ${who}: ${p.at.distanceTo(q.at).toFixed(2)} in one picture on floor ${p.floor} (${p.does} ${p.kind} ${p.since.toFixed(1)}s -> ${q.does} ${q.kind} ${q.since.toFixed(1)}s, dy ${(q.at.y - p.at.y).toFixed(2)})`);
    } else if (p && !nearStair(p.floor, p.at.x, p.at.z)) out.push(`${id} ${who}: gone from floor ${p.floor}, not at a stair [then ${b.filter((x) => x.id === who).map((x) => `${x.does} hid ${x.hidden} leave ${x.leaving} f${x.floor}`).join("/")}] (${p.does} ${p.kind} at ${p.at.x.toFixed(1)},${p.at.z.toFixed(1)}; stairs ${JSON.stringify([...(it.stairs[p.floor] ?? []), ...(it.stairs[p.floor - 1] ?? [])].map((m) => m.map((v) => +v.toFixed(1))))})`);
    else if (q && !nearStair(q.floor, q.at.x, q.at.z)) out.push(`${id} ${who}: came onto floor ${q.floor}, not out of a stair`);
  }
}
/** One house over one change of the hour: the jumps seen, and who is not on the floor the books say at the end. */
function follow(id: string, hour: number) {
  const a = asked(id);
  const was = books[String(hour)][id] ?? [];
  const now = books[String(hour + 1)][id] ?? [];
  Inside.hour = hour;
  const it = new Inside({ ...a, what: "", now: "", owner: "", people: was }, mats, levels(id));
  while (!it.ready) it.build();
  const life = new Life(it, mats);
  for (let n = 0; n < 100; n++) {
    life.look(99);
    life.move(DT);
  }
  const out: string[] = [];
  let last = life.doing();
  Inside.hour = hour + 1;
  if (it.seat({ ...a, what: "", now: "", owner: "", people: now })) life.sync();
  let moving = 0;
  const trace = process.env.SKY_LIFE_TRACE;
  for (let n = 0; n < 1200; n++) {
    const look = life.doing();
    if (trace) for (const x of look) if (x.id === trace) console.log(`T ${n} f${x.floor} ${x.does} ${x.kind} leave ${x.leaving} hid ${x.hidden} ${x.at.x.toFixed(2)},${x.at.y.toFixed(2)},${x.at.z.toFixed(2)} since ${x.since.toFixed(1)} path ${x.path?.length ?? 0} to ${x.path?.[x.path.length - 1]?.x.toFixed(2)},${x.path?.[x.path.length - 1]?.z.toFixed(2)}`);
    jumps(it, last, look, id, out);
    last = look;
    life.look(99);
    life.move(DT);
    moving = Math.max(moving, look.filter((x) => x.to !== x.floor || x.hidden).length);
  }
  // Whose walk is over is on the floor the books say; who still finds no way waits where they are, seen.
  const books_ = new Map(it.folk.map((f) => [f.id, f.floor]));
  const off = (l: Look) => l.filter((x) => x.leaving === null && books_.get(x.id) !== x.floor);
  const wrong = off(life.doing()).map((x) => `${id} ${x.id}: floor ${x.floor}, the books ${books_.get(x.id)} (${x.does})`);
  const waiters = life.doing().filter((x) => x.leaving !== null);
  const waiting = waiters.length;
  for (const x of waiters) WAIT.set(`${x.folk} stage ${x.leaving} ${x.does}`, (WAIT.get(`${x.folk} stage ${x.leaving} ${x.does}`) ?? 0) + 1);
  // Nobody looks any more: they are all where the books say at once.
  life.look(-1);
  life.move(DT);
  const after = life.doing();
  wrong.push(...after.filter((x) => x.leaving !== null || books_.get(x.id) !== x.floor).map((x) => `${id} ${x.id}: unseen, still floor ${x.floor}, the books ${books_.get(x.id)}`));
  life.destroy();
  return { out, wrong, waiting, changed: now.filter((p) => was.some((q) => q.id === p.id && (q as { floor?: number }).floor !== (p as { floor?: number }).floor)).length, moving };
}

test.skipIf(!process.env.SKY_LIFE_TRACE)("traces one", () => {
  const [id, h] = process.env.SKY_LIFE_HOUSE!.split(":");
  console.log(follow(id, Number(h)).out.join(" || "));
}, 600_000);
test.skipIf(!!process.env.SKY_LIFE_TRACE)("nobody on a seen floor jumps to another floor or place when the hour changes, and all end where the books say", () => {
  const ids = IDS.slice(0, ONLY).filter((_, i) => i % PARTS === PART - 1);
  const jumped: string[] = [];
  const wrong: string[] = [];
  for (const hour of HOURS) {
    let [changed, seenJumps, waiting] = [0, 0, 0];
    for (const id of ids) {
      const r = follow(id, hour);
      changed += r.changed;
      waiting += r.waiting;
      seenJumps += r.out.length;
      jumped.push(...r.out);
      wrong.push(...r.wrong);
    }
    console.log(`${hour} to ${hour + 1}: ${changed} change floor in ${ids.length} houses; ${seenJumps} jumps seen; after two minutes ${waiting} still on their way or waiting for one`);
    // Who still waits for a way after two minutes (fairies with no free flight): at most 9 % (29 Dec 02:25, over
    // all 770 houses in eight parts, at most 48 of 634, 7.6 %, at 5 to 6). It fails when that gets worse.
    if (waiting > Math.max(3, changed * 0.09)) jumped.push(`${hour} to ${hour + 1}: ${waiting} of ${changed} still wait after two minutes`);
  }
  const kinds = new Map<string, number>();
  for (const j of jumped) {
    const k = j.includes("at once") ? "floor at once" : j.includes("gone") ? "gone not at a stair" : j.includes("came") ? "came not out of a stair" : Number(j.split(": ")[1]) > 1.5 ? "far in one picture" : "0.6 to 1.5 in one picture";
    kinds.set(k, (kinds.get(k) ?? 0) + 1);
  }
  console.log(`waiting: ${[...WAIT].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(", ")}`);
  console.log(`not where the books say: ${wrong.slice(0, 6).join(" | ")}`);
  console.log(`kinds: ${[...kinds].map(([k, n]) => `${k} ${n}`).join(", ")}`);
  console.log(`first: ${jumped.slice(0, 8).join(" || ")}`);
  expect(jumped.slice(0, 10), `${jumped.length} jumps`).toEqual([]);
  expect(wrong.slice(0, 10), `${wrong.length} not where the books say`).toEqual([]);
  // Planted: the old way, everybody put where the hour asks at once (in the first part only).
  if (PART !== 1) return;
  Life.walkFloors = false;
  try {
    const old = HOURS.flatMap((h) => ids.slice(0, 60).flatMap((id) => follow(id, h).out));
    console.log(`the old way, 60 houses: ${old.length} jumps`);
    expect(old.length).toBeGreaterThan(50);
  } finally {
    Life.walkFloors = true;
  }
}, 3_600_000);
