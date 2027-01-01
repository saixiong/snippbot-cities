/**
 * the walkers on a plain floor, step by step. Nobody moves more than a stride between two
 * steps while seen; a new place given mid-walk is walked to from where one is (A1); a leaver ends gone, never standing
 * for ever (A1); a leaver listed again keeps the same body (A2); newcomers are out of sight till they come in, one
 * after the other, never all on one point (A3).
 */
import { describe, expect, it } from "vitest";
import { Grid } from "../src/hold/layout";
import type { Here } from "../src/hold/rooms/folk";
import { Walkers } from "../src/hold/rooms/walk";

/** Two floors of 12 by 12, all free, a stair at the back, a door at the front of the ground floor. */
const open = () => {
  const g = new Grid(-6, -6, 6, 6);
  g.ok.fill(1);
  return g;
};
const STAIR: [number, number] = [-4, -4];
const DOOR: [number, number] = [0, 5.5];
const make = () => new Walkers([{ grid: open(), up: [STAIR], down: [] }, { grid: open(), up: [], down: [STAIR] }], [DOOR], () => true);
const here = (id: string, floor: number, x: number, z: number): Here => ({
  id,
  floor,
  spot: { x, z, face: 0, act: "stand" },
  does: "stands",
  look: { folk: "human", dress: "work", load: "none", tone: id.length * 7, pose: "stand" },
});
const DT = 1 / 30;
/** Runs `secs` seconds; the biggest step anybody seen took, and who was seen where at the end. */
const run = (w: Walkers, t0: number, secs: number, watch: (t: number) => void = () => {}) => {
  let most = 0;
  let last = new Map([...w.all.values()].filter((x) => x.state !== "stair" && x.state !== ("out" as string)).map((x) => [x.id, [x.floor, x.x, x.z] as const]));
  let t = t0;
  for (let i = 0; i < secs * 30; i++) {
    t += DT;
    w.step(t, DT);
    watch(t);
    const now = new Map([...w.all.values()].filter((x) => x.state !== "stair" && x.state !== ("out" as string)).map((x) => [x.id, [x.floor, x.x, x.z] as const]));
    for (const [id, p] of now) {
      const q = last.get(id);
      if (q && q[0] === p[0]) most = Math.max(most, Math.hypot(p[1] - q[1], p[2] - q[2]));
    }
    last = now;
  }
  return { most, t };
};

/** Steps until `ok` holds (at most a minute): the time then. */
const until = (w: Walkers, t: number, ok: () => boolean) => {
  for (let i = 0; i < 1800 && !ok(); i++) w.step((t += DT), DT);
  return t;
};
/** Mid-walk: walking, and a little way along already. */
const midway = (w: Walkers, id: string) => () => {
  const a = w.all.get(id);
  return !!a && a.state === "walk" && a.gone > 1;
};

describe("the walkers between hours", () => {
  it("A1: a new place given mid-walk is walked to from where one is, no jump at the end", () => {
    const w = make();
    w.seat([here("a", 0, -3, 0)], 0, true);
    w.seat([here("a", 0, 3, 0)], 0);
    const t = until(w, 0, midway(w, "a"));
    expect(w.all.get("a")!.state).toBe("walk");
    // On the way now: the next hour sends them elsewhere.
    w.seat([here("a", 0, 3, 4)], t);
    const r = run(w, t, 30);
    const a = w.all.get("a")!;
    expect(r.most).toBeLessThan(0.1);
    expect([a.state, a.x, a.z]).toEqual(["there", 3, 4]);
  });
  it("A1: told to leave mid-walk, they end gone, not standing for ever", () => {
    const w = make();
    w.seat([here("a", 0, -3, 0)], 0, true);
    w.seat([here("a", 0, 3, 0)], 0);
    const t = until(w, 0, midway(w, "a"));
    expect(w.all.get("a")!.state).toBe("walk");
    w.seat([], t);
    const r = run(w, t, 60);
    expect(r.most).toBeLessThan(0.1);
    expect(w.all.has("a")).toBe(false);
  });
  it("A2: leaving and listed again while seen, they keep the same body and walk on from where they are", () => {
    const w = make();
    w.seat([here("a", 0, -3, -3)], 0, true);
    w.seat([], 0);
    const t = until(w, 0, midway(w, "a"));
    const before = w.all.get("a");
    expect(before).toBeDefined();
    const at = [before!.x, before!.z];
    w.seat([here("a", 0, 2, 2)], t);
    const after = w.all.get("a")!;
    // The same body, where it was: not made anew at the door.
    expect(after).toBe(before);
    expect([after.x, after.z]).toEqual(at);
    const r = run(w, t, 40);
    expect(r.most).toBeLessThan(0.1);
    expect([after.state, after.x, after.z]).toEqual(["there", 2, 2]);
  });
  it("A3: newcomers are out of sight till they come in, one after the other, never all at the door at once", () => {
    const w = make();
    w.seat([], 0, true);
    w.seat(["a", "b", "c", "d", "e", "f"].map((id, i) => here(id, 0, -4 + i * 1.5, -2)), 0);
    const seenAt = new Map<string, number>();
    let most = 0;
    run(w, 0, 60, (t) => {
      const atDoor = [...w.all.values()].filter((x) => x.state !== ("out" as string) && Math.hypot(x.x - DOOR[0], x.z - DOOR[1]) < 0.3);
      most = Math.max(most, atDoor.length);
      for (const x of w.all.values()) if (x.state !== ("out" as string) && !seenAt.has(x.id)) seenAt.set(x.id, t);
    });
    // Nobody drawn at the very start, no two at the door together, each comes in at a time of their own.
    expect([...seenAt.values()].every((t) => t > 0.05)).toBe(true);
    expect(most).toBeLessThanOrEqual(1);
    const times = [...seenAt.values()].sort((a, b) => a - b);
    expect(times.every((t, i) => i === 0 || t - times[i - 1] > 0.5)).toBe(true);
    expect([...w.all.values()].every((x) => x.state === "there")).toBe(true);
  });
  it("asked again and again for the same place while walking (the page may ask twice in a moment), they walk on", () => {
    const w = make();
    w.seat([here("a", 0, -5, 0)], 0, true);
    w.seat([here("a", 0, 5, 0)], 0);
    let t = until(w, 0, midway(w, "a"));
    for (let i = 0; i < 30 * 12; i++) {
      w.seat([here("a", 0, 5, 0)], t);
      w.step((t += DT), DT);
    }
    expect([w.all.get("a")!.state, w.all.get("a")!.x]).toEqual(["there", 5]);
  });
  it("newcomers of a second hour 1.8 s after the first queue behind those still waiting at the door", () => {
    const w = make();
    w.seat([], 0, true);
    w.seat(["a", "b", "c"].map((id, i) => here(id, 0, -4 + i * 1.5, -2)), 0);
    let most = 0;
    let t = 0;
    for (let i = 0; i < 60 * 30; i++) {
      if (i === 54) w.seat(["a", "b", "c", "d", "e", "f"].map((id, k) => here(id, 0, -4 + k * 1.5, -2)), t);
      w.step((t += DT), DT);
      const atDoor = [...w.all.values()].filter((x) => x.state !== "out" && Math.hypot(x.x - DOOR[0], x.z - DOOR[1]) < 0.3);
      most = Math.max(most, atDoor.length);
    }
    expect(most).toBeLessThanOrEqual(1);
    expect([...w.all.values()].every((x) => x.state === "there")).toBe(true);
  });
});
