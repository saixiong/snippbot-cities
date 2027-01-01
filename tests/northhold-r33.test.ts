/**
 * picking a building shows the building, not rock. For every one of the 755, the view `Steer.focus`
 * flies to is judged as `clear.ts` does (the eye in the open: not in rock, a terrace's wall, a wall tower, another house
 * or the trolley's way, not shut in; fewer than 4 of 9 lines of the lens blocked by stone before the building). Today's
 * view stays where it was clear; the drawing's view (`clearAim`, as the page's `real()` asks it) or the one from over
 * the roof is taken where it wasn't. Run also on the old focus (without the judge) and seen to fail there.
 */
import { expect, it } from "vitest";
import { badness } from "../src/hold/page/clear";
import { Steer, type Drawer } from "../src/hold/page/steer";
import { boxes, type Box, type Shot } from "../src/hold/page/world";
import { BUILDING } from "../src/hold/register";
import { clearAim, eyeOf, WHOLE } from "../src/hold/rooms/view";

it("every building picked from outside is seen from the open, its lens not filled with stone", async () => {
  const all: Box[] = await boxes();
  const aspect = 1440 / 900;
  const aim = (id: string, floor: number | "all" | "out", asp: number): Shot | null => {
    const b = BUILDING.get(id);
    if (!b) return null;
    const a = clearAim(b, null, floor, 40, asp, undefined, WHOLE);
    const e = eyeOf(a);
    return { eye: [e.x, e.y, e.z], to: [a.at.x, a.at.y, a.at.z] };
  };
  const judge = (id: string, s: Shot, asp: number) => badness(id, s.eye, s.to, asp);
  const run = (withJudge: boolean) => {
    const d: Drawer = { open: () => {}, aim, ...(withJudge ? { judge } : {}) };
    const bad: [string, number][] = [];
    let kept = 0;
    for (const b of all) {
      const s = new Steer(all, d, () => {}, { aspect: () => aspect, narrow: () => false });
      s.focus(b.id);
      const n = judge(b.id, s.want, aspect);
      if (n > 0) bad.push([b.id, n]);
      if (withJudge) {
        const plain = new Steer(all, { open: () => {}, aim }, () => {}, { aspect: () => aspect, narrow: () => false });
        plain.focus(b.id);
        if (judge(b.id, plain.want, aspect) === 0 && JSON.stringify(plain.want) === JSON.stringify(s.want)) kept++;
      }
    }
    return { bad, kept };
  };
  const now = run(true);
  const old = run(false);
  console.log("R33 views not clear: now", now.bad.length, JSON.stringify(now.bad.slice(0, 12)), "old", old.bad.length, "clear views kept to the bit", now.kept, "of", all.length - old.bad.length);
  // Every view that was clear before is the same now, to the bit.
  expect(now.kept).toBe(all.length - old.bad.length);
  expect(now.bad.length).toBeLessThan(old.bad.length / 4);
  // Planted (the old focus): the views into the rock are there.
  expect(old.bad.length).toBeGreaterThan(15);
}, 900_000);
