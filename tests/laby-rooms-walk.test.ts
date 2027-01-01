/**
 * People indoors walk from thing to thing (NPC guide, section 4): within a minute many have gone somewhere, and nobody
 * walking passes through furniture or a wall. The check is shown to fail on a walker given a grid that knows no things.
 * And nobody jumps (audit #31): from one picture to the next nobody moves farther than a step, also when the hour sends
 * them to another floor, to bed or out; they walk to the stair or door and go out of sight there. Shown to fail on the
 * old way, where they were put at their new spot at once.
 */
import { describe, expect, test } from "vitest";
import { placeAt } from "../src/laby/rooms/people";
import { SHAPES } from "../src/laby/shape";
import { depthIn, grid, insideOf, inTheWay, type Inside } from "../src/laby/rooms/plan";
import { Indoors } from "../src/laby/rooms/walk";

const T = { timeout: 600_000 };
const IDS = ["home-3", "home-0", "home-15", "home-584", "kitchen", "seedhouse"];
/** Walks a building for `secs` seconds; gives how far people went and what they walked through. */
const walk = (s: Inside, secs: number, blind = false, hour = 11) => {
  const ind = new Indoors({ blind });
  if (blind) {
    // the planted fault: a walking grid on which every square inside the walls is free, things or not
    (ind as unknown as { gridOf: (i: number) => ReturnType<typeof grid> }).gridOf = (i: number) => {
      const g = grid(s.rooms[i]);
      const r = s.rooms[i];
      for (let k = 0; k < g.free.length; k++) {
        const [x, z] = [g.x0 + Math.floor(k / g.n) * g.step, g.z0 + (k % g.n) * g.step];
        g.free[k] = depthIn(r, x, z) > 0.15 ? 1 : 0;
        g.part[k] = 0;
      }
      g.size[0] = g.free.length;
      return g;
    };
  }
  ind.sync(s, placeAt(s, hour), 0);
  const start = new Map(ind.list().map((w) => [w.base.folk.id, [w.x, w.z]]));
  const bad: string[] = [];
  for (let t = 0; t < secs; t += 0.1) {
    ind.step(0.1, t);
    for (const w of ind.list()) {
      if (w.act !== "walk") continue;
      const r = s.rooms[w.room];
      // never into a keep-out (the outside's stools, pots, rail; a stair; a hole), never into a wall, at any step
      // what the outside draws on the seat one goes to or leaves (a stool's own points) is that seat
      const mine = r.things.filter((o) => o.key === w.goal?.at || o.key === w.left);
      const keep = r.keep.find((k) => k.why !== "door" && !mine.some((o) => Math.hypot(o.x - k.x, o.z - k.z) < o.r - 0.02) && Math.hypot(k.x - w.x, k.z - w.z) < k.r);
      const wall = depthIn(r, w.x, w.z) < 0.05;
      // and into no thing but the one being left or gone to (a seat at a long table is inside the table's round)
      const end = w.path[w.path.length - 1];
      const ends = (w.from && Math.hypot(w.x - w.from[0], w.z - w.from[1]) < 0.4) || (end && Math.hypot(w.x - end[0], w.z - end[1]) < 0.4);
      const own = [w.goal?.at, w.left];
      const inThing = ends ? undefined : r.things.find((o) => inTheWay(o) && !own.includes(o.key) && Math.hypot(o.x - w.x, o.z - w.z) < o.r);
      if (keep || wall || inThing) {
        const what = inThing?.kind ?? (wall ? "the wall" : `a keep-out (${keep!.why})`);
        bad.push(`${s.id} floor ${r.i}: ${w.base.folk.name} walks through ${what} at ${t.toFixed(1)} s`);
      }
    }
  }
  const went = ind.list().filter((w) => Math.hypot(w.x - start.get(w.base.folk.id)![0], w.z - start.get(w.base.folk.id)![1]) > 0.5).length;
  return { went, all: ind.list().length, bad: [...new Set(bad)] };
};

describe("people indoors walk from thing to thing", () => {
  test("in every building, at 11:00 and 20:00, nobody walks through a keep-out, a wall or a thing", { timeout: 1_800_000 }, () => {
    const bad: string[] = [];
    for (const id of SHAPES) for (const h of [11, 20]) bad.push(...walk(insideOf(id)!, 12, false, h).bad);
    expect(bad, bad.slice(0, 8).join(" | ")).toEqual([]);
  });
  test("within a minute many go somewhere, and nobody walks through a thing or a wall", T, () => {
    for (const id of IDS) {
      const s = insideOf(id)!;
      const r = walk(s, 60);
      expect(r.bad, r.bad.slice(0, 5).join("\n")).toEqual([]);
      expect(r.went, `${id}: ${r.went} of ${r.all} went somewhere`).toBeGreaterThan(Math.min(2, r.all * 0.2));
    }
  });
  test("fails for walkers whose grid knows no things", T, () => {
    const r = walk(insideOf("kitchen")!, 60, true);
    expect(r.bad.length).toBeGreaterThan(0);
  });
});

/** Lives a building through the day in pictures of half a second, the people of each five minutes taken as the page does;
 *  gives who moved farther in one picture than one walks, on the same floor. */
const jumps = (s: Inside, jump = false) => {
  const ind = new Indoors({ jump });
  let t = 0;
  ind.sync(s, placeAt(s, 7), t);
  const out: string[] = [];
  const at = new Map<string, { room: number; x: number; z: number }>();
  const look = (when: string) => {
    for (const w of ind.list()) {
      const b = at.get(w.base.folk.id);
      if (b && b.room === w.room && Math.hypot(b.x - w.x, b.z - w.z) > 0.95 * 0.5 + 0.35) out.push(`${s.id} ${w.base.folk.id} ${when}`);
      at.set(w.base.folk.id, { room: w.room, x: w.x, z: w.z });
    }
  };
  look("start");
  for (let h = 7 + 1 / 12; h < 23; h += 1 / 12) {
    ind.sync(s, placeAt(s, h), t);
    look(`at the hour ${h.toFixed(2)}`);
    for (let k = 0; k < 6; k++) {
      ind.step(0.5, (t += 0.5));
      look(`walking after ${h.toFixed(2)}`);
    }
  }
  return out;
};
describe("nobody indoors jumps (audit #31)", () => {
  const SOME = ["home-3", "home-0", "home-584", "kitchen", "seedhouse", "looms", "choir"];
  test("through the day, from picture to picture, nobody moves farther than a step on the same floor", T, () => {
    const bad = SOME.flatMap((id) => jumps(insideOf(id)!));
    expect(bad, bad.slice(0, 6).join(" | ")).toEqual([]);
  });
  test("fails on the old way, where who goes to another floor or to bed is put there at once", T, () => {
    expect(SOME.flatMap((id) => jumps(insideOf(id)!, true)).length).toBeGreaterThan(0);
  });
});
