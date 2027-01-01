/**
 * The nineteen named citizens, each by their own history: a work of their own at their place, and a place to stand
 * on the floor that is drawn, clear of walls, stalls and each other. Each check also on a fault planted in it.
 */
import { beforeAll, expect, it } from "vitest";
import data from "../server/cities/data/skerry.json";
import { AWAY, PLAIN, TABLE, WORK } from "../src/sky/folk/body-nineteen";
import { SITS, type Act } from "../src/sky/folk/types";
import { Crowd } from "../src/sky/folk/crowd";
import { LANDMARKS, LOTS, on, reach, SPOT } from "../src/sky/plan";
import { city } from "./sky-life-city";
import { Drawn } from "./sky-life-checks";
import { dayAt } from "./sky-life-day";
import { outAt } from "../src/sky/stroll";
import { pointAt, type Walker } from "../src/sky/folk/errands";

const PEOPLE = (data as { people: { id: string; work: string; skills: string }[] }).people;
let drawn: Drawn;
beforeAll(() => {
  drawn = new Drawn(city().soups);
}, 600_000);

it("gives each of the nineteen a work of their own, never a wave at nothing or a phone", () => {
  expect(PEOPLE.length).toBe(19);
  const wrong: string[] = [];
  const seen = new Set<string>();
  for (const p of PEOPLE) {
    const work = WORK[p.id];
    if (!work || work.length < 3) wrong.push(`${p.id}: ${work?.length ?? 0} things to do`);
    else if (work.some(([act]) => ["wave", "idle", "stand"].includes(act))) wrong.push(`${p.id}: stands about`);
    else seen.add(work.map(([a, prop]) => `${a}:${prop}`).join());
  }
  expect(wrong).toEqual([]);
  // No two the same: each by their own history.
  expect(seen.size).toBe(19);
});

/** Acts done sitting where there is no seat: the body would sit in the air. */
const sitsOnNothing = (lists: Record<string, readonly (readonly [Act, unknown])[]>) =>
  Object.entries(lists).flatMap(([id, l]) => l.filter(([a]) => (SITS as readonly string[]).includes(a)).map(([a]) => `${id}: ${a}`));
it("has none of the nineteen sit in the air: no act done sitting, at work, at lunch or on an errand", () => {
  expect(sitsOnNothing({ ...WORK, plain: PLAIN, away: AWAY, lunch: TABLE })).toEqual([]);
  // Planted: lunch eaten as at a table, with no table.
  expect(sitsOnNothing({ lunch: [["eat", null], ...TABLE] })).toEqual(["lunch: eat"]);
});

/** What is wrong with where the nineteen stand: off the floor, in a house or something drawn, or in each other. */
function standFaults(points: [string, [number, number, number], boolean][]): string[] {
  const out: string[] = [];
  points.forEach(([id, [x, y, z], street], i) => {
    if (!(drawn.off(x, y, z) <= 0.25)) out.push(`${id}: ${drawn.off(x, y, z).toFixed(2)} off the floor`);
    if ([...LOTS, ...LANDMARKS].some((l) => reach(l, x, z) < 0.05)) out.push(`${id}: in a house`);
    // In the street, nothing between knee and chest; on a place's own deck the deck is what they stand on.
    if (street && drawn.solid[Math.floor((z + 112) / 0.25) * 896 + Math.floor((x + 112) / 0.25)]) out.push(`${id}: in something drawn`);
    for (const [other, q] of points.slice(0, i)) if (Math.hypot(q[0] - x, q[2] - z) < 0.9) out.push(`${id}: in ${other}`);
  });
  return out;
}
it("stands each of the nineteen on the floor at their place, clear of everything and of each other", () => {
  const { ways, air } = city();
  const crowd = Crowd.on(ways, air);
  const taken: [number, number][] = [];
  const points: [string, [number, number, number], boolean][] = [];
  let free = 0;
  for (const p of PEOPLE) {
    const s = SPOT[p.work];
    const want = on(s, ...s.stand);
    // A free place on the street by their place; where their place has a floor of its own there (the landing's
    // deck), they stand on it, as mount.ts does.
    const near = crowd.standBy(s, s.stand, taken);
    if (near) free++;
    const at = near ? near.at : want;
    taken.push([at[0], at[2]]);
    points.push([p.id, at, !!near]);
  }
  if (process.env.SKY_LIFE_WHERE) console.log(points.map(([id, [x, y, z]]) => `${id} ${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(1)}`).join(" | "));
  console.log(`the nineteen: ${free} on a free place in the street, ${19 - free} on their place's own floor`);
  expect(standFaults(points)).toEqual([]);
  expect(free).toBeGreaterThan(9);
  // Planted: Ysolde right on top of Bramwick.
  const raw = [...points];
  raw[1] = ["ysolde", [points[0][1][0] + 0.3, points[0][1][1], points[0][1][2]], points[0][2]];
  expect(standFaults(raw).length).toBeGreaterThan(0);
}, 600_000);

/** How far the floor is open from a point the way one faces, up to 4 units. */
const openRun = (ways: ReturnType<typeof city>["ways"], x: number, z: number, a: number) => {
  let run = 0;
  while (run < 4 && ways.roomAt(x + Math.sin(a) * (run + 0.25), z + Math.cos(a) * (run + 0.25)) >= 0.2) run += 0.25;
  return run;
};
it("turns each of the nineteen in the street to where it is open, not to a house a step away", () => {
  const { ways, air } = city();
  const crowd = Crowd.on(ways, air);
  const taken: [number, number][] = [];
  const faces: [string, number, number, number][] = [];
  for (const p of PEOPLE) {
    const s = SPOT[p.work];
    const near = crowd.standBy(s, s.stand, taken);
    if (!near) continue;
    taken.push([near.at[0], near.at[2]]);
    faces.push([p.id, near.at[0], near.at[2], near.face]);
  }
  const shut = (list: typeof faces) =>
    list.filter(([, x, z, a]) => openRun(ways, x, z, a) < 2).map(([id, x, z, a]) => `${id} ${openRun(ways, x, z, a)}`);
  console.log(`open before them: ${faces.map(([id, x, z, a]) => `${id} ${openRun(ways, x, z, a)}`).join(", ")}`);
  expect(shut(faces)).toEqual([]);
  // Planted: each turned to the nearest wall round them.
  const walled = faces.map(([id, x, z]): [string, number, number, number] => {
    let a = 0;
    for (let k = 0; k < 24; k++) if (openRun(ways, x, z, (k * Math.PI) / 12) < openRun(ways, x, z, a)) a = (k * Math.PI) / 12;
    return [id, x, z, a];
  });
  expect(shut(walled).length).toBeGreaterThan(faces.length / 2);
}, 600_000);

/** Fairies of the street that hover or sit in one of the nineteen, at any of some moments. */
function inThem(flyers: Walker[], points: [number, number, number][]): string[] {
  const out: string[] = [];
  for (const w of flyers)
    for (let t = 0.5; t < w.round; t += 3.1) {
      const p = outAt(w, t);
      if (p.shown <= 0 || p.move === "fly") continue;
      const hit = points.find(([x, y, z]) => Math.hypot(p.x - x, p.z - z) < 0.6 && p.y > y - 0.3 && p.y < y + 2.4);
      if (hit) {
        out.push(`${w.id} hovers in somebody at ${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)}`);
        break;
      }
    }
  return out;
}
it("sends nobody of the street to hover or stop where one of the nineteen stands", () => {
  const { ways, air } = city();
  const crowd = Crowd.on(ways, air);
  const taken: [number, number][] = [];
  const points = PEOPLE.map((p): [number, number, number] => {
    const s = SPOT[p.work];
    const at = crowd.standBy(s, s.stand, taken)?.at ?? on(s, ...s.stand);
    taken.push([at[0], at[2]]);
    return at;
  });
  crowd.keepClear(points);
  crowd.setDay(dayAt(13));
  crowd.sky(13, "clear");
  crowd.work(Infinity);
  const flyers = crowd.walkers.filter((w) => w.flies);
  expect(inThem(flyers, points)).toEqual([]);
  // Nor anybody on foot stops in one of them.
  const feet = crowd.walkers.filter((w) => !w.flies);
  const stopAt = (w: Walker) =>
    w.steps.flatMap((s) => (s.go || (s.shown && Math.max(...s.shown) === 0) ? [] : [pointAt(w.pts, w.gone, s.s)]));
  const stopsIn = (ws: Walker[], pts: [number, number, number][]) =>
    ws.filter((w) => stopAt(w).some(([u, v, z]) => pts.some(([x, y, q]) => Math.hypot(u - x, z - q) < 0.7 && Math.abs(v - y) < 1.5)));
  const inside = stopsIn(feet, points);
  console.log(`on foot: ${feet.length}, stop in one of the nineteen: ${inside.map((w) => w.book).join(", ")}`);
  if (process.env.SKY_LIFE_WHERE)
    for (const w of inside.slice(0, 4))
      console.log(w.book, w.code, w.together ?? "", JSON.stringify(w.steps.map((s) => (s.go ? `go ${s.a.toFixed(1)}-${s.b.toFixed(1)}` : `${s.act} ${s.s.toFixed(1)} ${pointAt(w.pts, w.gone, s.s).map((v) => v.toFixed(1))} ${s.shown ?? ""}`))), points.find(([x, , z]) => stopAt(w).some(([u, , q]) => Math.hypot(u - x, q - z) < 0.7)));
  expect(inside.map((w) => w.book)).toEqual([]);
  // Planted: one of the nineteen where somebody stops.
  const [u, v, z] = stopAt(feet.find((w) => stopAt(w).length)!)[0];
  expect(stopsIn(feet, [...points, [u, v, z]]).length).toBeGreaterThan(0);
  // Planted: one of the nineteen standing right under a fairy that hovers.
  const w = flyers.find((x) => x.steps.some((s) => !s.go))!;
  const p = outAt(w, (1 - w.phase) * w.round + 1);
  expect(inThem([w], [[p.x, p.y - 1.2, p.z]]).length).toBe(1);
  air.keepClear([]);
}, 900_000);
