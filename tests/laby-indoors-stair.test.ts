/**
 * R32 (rooms' two small points, taken by the lead): who changes floor is on the stair about two seconds a floor, never on
 * the next floor in the same picture; who arrives asleep walks in and lies down, never appears in bed. Planted faults:
 * the old ways (Indoors' quickStair and bedAtOnce).
 */
import { describe, expect, test } from "vitest";
import { placeAt } from "../src/laby/rooms/people";
import { insideOf, type Inside } from "../src/laby/rooms/plan";
import { Indoors } from "../src/laby/rooms/walk";

const T = { timeout: 600_000 };
const SOME = ["home-3", "home-0", "home-584", "kitchen", "seedhouse", "looms", "choir"];
/** A building through the day in pictures of half a second: every change of floor with the seconds spent on the stair
 *  before it, and every newcomer who is asleep with whether it is walking when it comes. */
const live = (s: Inside, o: { quickStair?: boolean; bedAtOnce?: boolean } = {}) => {
  const ind = new Indoors(o);
  let t = 0;
  ind.sync(s, placeAt(s, 7), t);
  // by walker, not by name: one who went out of sight and comes back later is a new walker (came in, not a change)
  const was = new Map<object, number>();
  const onStair = new Map<object, number>();
  const changes: { who: string; floors: number; seconds: number }[] = [];
  const sleepers: { who: string; walking: boolean }[] = [];
  const seen = new Set(ind.list().map((w) => w.base.folk.id));
  const look = () => {
    for (const w of ind.list()) {
      const id = w.base.folk.id;
      if (w.trip?.stage === "stair") onStair.set(w, (onStair.get(w) ?? 0) + 0.5);
      const before = was.get(w);
      if (before !== undefined && before !== w.room) {
        changes.push({ who: `${s.id} ${id}`, floors: Math.abs(w.room - before), seconds: onStair.get(w) ?? 0 });
        onStair.delete(w);
      }
      was.set(w, w.room);
    }
  };
  for (let h = 7 + 1 / 12; h < 23.5; h += 1 / 12) {
    ind.sync(s, placeAt(s, h), t);
    for (const w of ind.list()) {
      const id = w.base.folk.id;
      if (!seen.has(id)) {
        seen.add(id);
        if (w.base.asleep) sleepers.push({ who: `${s.id} ${id}`, walking: w.act === "walk" && !!w.trip });
      }
    }
    look();
    for (let k = 0; k < 8; k++) {
      ind.step(0.5, (t += 0.5));
      look();
    }
  }
  return { changes, sleepers };
};
/** Newcomers who are asleep come when the hour jumps (the page's slider): a building at noon (day workers out), then at 23 and at 3. */
const jumpToNight = (s: Inside, o: { bedAtOnce?: boolean } = {}) => {
  const out: { who: string; walking: boolean }[] = [];
  for (const h of [23, 3]) {
    const ind = new Indoors(o);
    ind.sync(s, placeAt(s, 12), 0);
    const there = new Set(ind.list().map((w) => w.base.folk.id));
    ind.sync(s, placeAt(s, h), 1);
    for (const w of ind.list()) if (!there.has(w.base.folk.id) && w.base.asleep) out.push({ who: `${s.id} ${w.base.folk.id} at ${h}`, walking: w.act === "walk" && !!w.trip });
  }
  return out;
};
describe("on the stair, and to bed on foot", () => {
  const now = SOME.map((id) => live(insideOf(id)!));
  test("who changes floor is on the stair at least a second and a half a floor", T, () => {
    const all = now.flatMap((r) => r.changes);
    expect(all.length).toBeGreaterThan(3);
    const quick = all.filter((c) => c.seconds < 1.5 * c.floors);
    expect(quick.map((c) => `${c.who} ${c.seconds}s for ${c.floors}`).slice(0, 5)).toEqual([]);
  });
  test("who arrives asleep walks in", T, () => {
    const all = [...now.flatMap((r) => r.sleepers), ...SOME.flatMap((id) => jumpToNight(insideOf(id)!))];
    expect(all.length).toBeGreaterThan(0);
    expect(all.filter((x) => !x.walking).map((x) => x.who).slice(0, 5)).toEqual([]);
  });
  test("planted faults: the old ways are told apart", T, () => {
    const old = SOME.map((id) => live(insideOf(id)!, { quickStair: true, bedAtOnce: true }));
    expect(old.flatMap((r) => r.changes).filter((c) => c.seconds < 1.5 * c.floors).length).toBeGreaterThan(0);
    const sl = [...old.flatMap((r) => r.sleepers), ...SOME.flatMap((id) => jumpToNight(insideOf(id)!, { bedAtOnce: true }))];
    expect(sl.filter((x) => !x.walking).length).toBeGreaterThan(0);
  });
});
