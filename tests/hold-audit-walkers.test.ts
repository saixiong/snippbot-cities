/**
 * the indoor walkers (`rooms/walk.ts`) when the hour changes again while somebody is
 * still on the way. One open room, twenty units square, a door on its side; people are followed a thirtieth of a second
 * at a time by their own place (`Walkers.all`), as the drawing shows them.
 * - A1: a walker given a new place mid-walk must not jump there when the old walk ends; a walker sent away mid-walk
 *   (no longer listed) must go out, not stand at the old place for ever.
 * - A2: a leaver listed again while walking out keeps the same body and turns back from where they are: no jump.
 * Planted: a walker moved two units in one step is seen by the same follower.
 */
import { describe, expect, it } from "vitest";
import { Grid } from "../src/hold/layout";
import type { Here } from "../src/hold/rooms/folk";
import { Walkers } from "../src/hold/rooms/walk";

const room = () => {
  const g = new Grid(0, 0, 20, 20);
  g.ok.fill(1);
  return g;
};
const look = { folk: "human", dress: 0, load: 0, tone: 0, pose: 0 } as unknown as Here["look"];
const at = (x: number, z: number, id = "p"): Here => ({ id, look, floor: 0, spot: { x, z, face: 0, act: "stand" } as Here["spot"], does: "" });
/** A walker's fastest pace (1.1 a second) and a little: what one may cover in one picture. */
const STEP = 1.1 / 30 + 0.02;

/** Follows one person for `secs`: every jump (a move further than a step in one picture). */
const follow = (w: Walkers, id: string, t0: number, secs: number, out: string[], what: string) => {
  let t = t0;
  let last = w.all.get(id) ? { ...w.all.get(id)! } : null;
  for (let i = 0; i < secs * 30; i++) {
    t += 1 / 30;
    w.step(t, 1 / 30);
    const now = w.all.get(id);
    if (now && last && now.floor === last.floor) {
      const d = Math.hypot(now.x - last.x, now.z - last.z);
      if (d > STEP) {
        out.push(`${what}: ${d.toFixed(2)} in one picture at ${(t - t0).toFixed(2)} s (${now.state})`);
        break;
      }
    }
    last = now ? { ...now } : null;
  }
  return t;
};
/** Runs until the person is walking (has set off). */
const untilWalking = (w: Walkers, id: string, t: number) => {
  for (let i = 0; i < 30 * 30 && w.all.get(id)?.state !== "walk"; i++) w.step((t += 1 / 30), 1 / 30);
  return t;
};

describe("walkers given a new hour while still on the way", () => {
  it("A1: a new place mid-walk: no jump when the old walk ends, and they end at the new place", () => {
    const w = new Walkers([{ grid: room(), up: [], down: [] }], [[0.4, 10]], () => true);
    w.seat([at(2, 2)], 0, true);
    w.seat([at(18, 18)], 1);
    let t = untilWalking(w, "p", 1);
    for (let i = 0; i < 60; i++) w.step((t += 1 / 30), 1 / 30); // two seconds on the way
    w.seat([at(2, 18)], t);
    const out: string[] = [];
    t = follow(w, "p", t, 40, out, "new place mid-walk");
    const p = w.all.get("p")!;
    if (!out.length && Math.hypot(p.x - 2, p.z - 18) > 0.3) out.push(`ends at ${p.x.toFixed(1)},${p.z.toFixed(1)} (${p.state}), not at the new place 2,18`);
    expect(out).toEqual([]);
  });

  it("A1: sent away mid-walk (no longer listed): they go out, not stand at the old place for ever", () => {
    const w = new Walkers([{ grid: room(), up: [], down: [] }], [[0.4, 10]], () => true);
    w.seat([at(2, 2)], 0, true);
    w.seat([at(18, 18)], 1);
    let t = untilWalking(w, "p", 1);
    for (let i = 0; i < 60; i++) w.step((t += 1 / 30), 1 / 30);
    w.seat([], t);
    const out: string[] = [];
    t = follow(w, "p", t, 60, out, "sent away mid-walk");
    const p = w.all.get("p");
    if (p) out.push(`after a minute still in, ${p.state}${p.leaving ? " and leaving" : ""}, at ${p.x.toFixed(1)},${p.z.toFixed(1)}`);
    expect(out).toEqual([]);
  });

  it("A2: a leaver listed again on the way out keeps the same body and turns back: no jump to the door", () => {
    const w = new Walkers([{ grid: room(), up: [], down: [] }], [[0.4, 10]], () => true);
    w.seat([at(16, 10)], 0, true);
    w.seat([], 1);
    let t = untilWalking(w, "p", 1);
    for (let i = 0; i < 90; i++) w.step((t += 1 / 30), 1 / 30); // three seconds towards the door
    const body = w.all.get("p");
    const before = body ? { x: body.x, z: body.z } : null;
    w.seat([at(10, 4)], t);
    const out: string[] = [];
    const again = w.all.get("p");
    if (body && again !== body) out.push("made anew instead of turning back");
    if (before && again && Math.hypot(again.x - before.x, again.z - before.z) > STEP) out.push(`listed again: put ${Math.hypot(again.x - before.x, again.z - before.z).toFixed(2)} away at once (at ${again.x.toFixed(1)},${again.z.toFixed(1)})`);
    follow(w, "p", t, 40, out, "listed again");
    expect(out).toEqual([]);
  });

  it("planted: a walker moved two units in one step is seen", () => {
    const w = new Walkers([{ grid: room(), up: [], down: [] }], [[0.4, 10]], () => true);
    w.seat([at(2, 2)], 0, true);
    w.seat([at(18, 18)], 1);
    let t = untilWalking(w, "p", 1);
    const step = w.step.bind(w);
    let n = 0;
    w.step = (tt, dt) => {
      step(tt, dt);
      if (++n === 10) w.all.get("p")!.x += 2;
    };
    const out: string[] = [];
    t = follow(w, "p", t, 5, out, "planted");
    expect(out.length).toBe(1);
  });
});
