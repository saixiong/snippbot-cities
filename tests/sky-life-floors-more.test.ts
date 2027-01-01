import { expect, test } from "vitest";
import { Inside } from "../src/sky/inside";
import { Life } from "../src/sky/life";
// the overall lead, 29 Dec: findings of the Hostile Audit r25, all red on ac4e4aaff
import { asked, IDS, levels, mats } from "./model";
const D = 0.1;
function house() {
  for (const id of IDS) {
    if (levels(id).length < 2) continue;
    const a = asked(id);
    const p = (floor: number) => [{ id: "probe-a", name: "A", tie: "lives", folk: "human", floor, here: true }] as any;
    Inside.hour = 13;
    const it = new Inside({ ...a, what: "", now: "", owner: "", people: p(0) } as any, mats, levels(id));
    while (!it.ready) it.build();
    const life = new Life(it, mats);
    const seat = (f: number) => { it.seat({ ...a, what: "", now: "", owner: "", people: p(f) } as any); life.sync(); };
    const run = (s: number, stop?: () => boolean) => { for (let n = 0; n < s / D; n++) { life.look(99); life.move(D); if (stop?.()) return true; } return false; };
    const me = () => life.doing().find((x) => x.id === "probe-a");
    run(5);
    if (!me() || !it.stairs[0]?.length) continue;
    return { id, it, life, seat, run, me };
  }
  throw new Error("no house");
}
for (const at of [1, 2])
  test(`A1 back to the ground floor at stage ${at}`, () => {
    const h = house();
    h.seat(1);
    const got = h.run(120, () => h.me()!.leaving === at);
    console.log(h.id, "reached stage", at, got);
    h.seat(0);
    h.run(180);
    const m = h.me()!;
    console.log("after 180 s:", m.floor, "hidden", m.hidden, "leaving", m.leaving);
    expect(m.hidden).toBe(false);
  });
test("reduced motion: only drawn, never moved", () => {
  const h = house();
  h.life.look(99);
  h.seat(1);
  for (let n = 0; n < 600; n++) h.life.look(99);
  console.log("still:", h.me()!.floor, "leaving", h.me()!.leaving);
  expect(h.me()!.floor).toBe(1);
});
// (life, 29 Dec: "closed" is two seconds by the clock with neither a picture nor a step; the hour changes then.
// A picture right before the change is what the page does every frame, where the walk is wanted.)
test("A7 closed (neither moved nor drawn), the hour changes, opened again", () => {
  const h = house();
  const real = Life.clock;
  const t0 = real();
  Life.clock = () => t0 + 2000;
  try {
    h.seat(1);
    console.log("closed:", h.me()!.floor, "leaving", h.me()!.leaving, "seen", h.life.seen(0));
    expect(h.me()!.floor).toBe(1);
    h.life.look(99);
    expect(h.me()!.floor).toBe(1);
  } finally {
    Life.clock = real;
  }
});

/** Frames of one person on seen floors: any move over 0.6 in one picture, or a floor changed in one picture. */
function watch(h: ReturnType<typeof house>, s: number) {
  const out: string[] = [];
  let was = h.me()!;
  for (let n = 0; n < s / D; n++) {
    h.life.look(99);
    h.life.move(D);
    const now = h.me()!;
    if (!was.hidden && !now.hidden && (was.floor !== now.floor || was.at.distanceTo(now.at) > 0.6)) out.push(`${n}: ${was.floor}->${now.floor} ${was.at.distanceTo(now.at).toFixed(2)}`);
    was = now;
  }
  return out;
}
test("a second change in the middle of the walk: on to the floor now asked, no jump", () => {
  const h = house();
  h.seat(1);
  h.run(60, () => h.me()!.leaving === 1);
  h.seat(0);
  h.run(3);
  h.seat(1);
  const jumps = watch(h, 180);
  const m = h.me()!;
  console.log(h.id, "after a second change:", m.floor, "hidden", m.hidden, "leaving", m.leaving, jumps.slice(0, 3));
  expect(jumps).toEqual([]);
  expect([m.floor, m.hidden, m.leaving]).toEqual([1, false, null]);
});
test("the clock jumps six hours: on to the new floor all the same, no jump", () => {
  const h = house();
  Inside.hour = 19;
  h.seat(1);
  const jumps = watch(h, 180);
  const m = h.me()!;
  console.log(h.id, "six hours on:", m.floor, "hidden", m.hidden, "leaving", m.leaving);
  expect(jumps).toEqual([]);
  expect([m.floor, m.hidden, m.leaving]).toEqual([1, false, null]);
});

/**
 * A slow picture is still a picture (lead, 29 Dec 11:19: under load the whole run found jumps at 21->22 that
 * parts never did): while one step or one change of the hour takes long by the clock, those in it are seen
 * all the same. A clock that goes on 0.4 s each time it is read stands for a busy machine.
 */
test("a slow step or change under load: still seen, nobody put at the new floor at once", () => {
  for (const id of IDS) {
    if (levels(id).length < 2) continue;
    const a = asked(id);
    const p = (floor: number) => Array.from({ length: 6 }, (_, i) => ({ id: `probe-${i}`, name: `P${i}`, tie: "lives", folk: "human", floor, here: true })) as any;
    Inside.hour = 13;
    const it = new Inside({ ...a, what: "", now: "", owner: "", people: p(0) } as any, mats, levels(id));
    while (!it.ready) it.build();
    if (!it.stairs[0]?.length) continue;
    const life = new Life(it, mats);
    for (let n = 0; n < 50; n++) {
      life.move(D);
      life.look(99);
    }
    const real = Life.clock;
    let now = real();
    Life.clock = () => (now += 400);
    try {
      it.seat({ ...a, what: "", now: "", owner: "", people: p(1) } as any);
      life.sync();
      const at0 = life.doing().filter((x) => x.floor === 1 && x.leaving === null).map((x) => x.id);
      life.move(D);
      life.look(99);
      const at1 = life.doing().filter((x) => x.floor === 1 && x.leaving === null).map((x) => x.id);
      console.log(id, "on floor 1 at once:", at0.length, "after one slow step:", at1.length);
      expect([at0, at1]).toEqual([[], []]);
    } finally {
      Life.clock = real;
    }
    return;
  }
});
