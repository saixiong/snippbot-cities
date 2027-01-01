/** The swingvines (swings.ts, life/swing.ts): where they hang, that nothing is in their way, and who swings when. */
import { describe, expect, test } from "vitest";
import * as THREE from "three";
import "../src/laby/homes";
import { far, flat, type V3 } from "../src/laby/base";
import { Machines } from "../src/laby/life/machines";
import { RIDERS, searchSwings, swingAt, swingFaults, swingTime, turnTime } from "../src/laby/life/swing";
import { Leaves } from "../src/laby/leaves";
import { Grow, Lamps } from "../src/laby/mesh";
import { across } from "../src/laby/roads";
import { type Baked, netAt, onShelf, SEAT, SHELF, SWINGS, swingOf } from "../src/laby/swings";
import { swings } from "../src/laby/swings-grown";
import BAKED from "../src/laby/swings.json";

const T = { timeout: 60_000 };
describe("where they hang", () => {
  test("swings.json is where the search hangs them today", T, () => {
    expect(BAKED.length).toBeGreaterThanOrEqual(6);
    expect(searchSwings()).toEqual(BAKED);
  });
  test("each crosses a short gap that is a long way round, clear of everything, over a net", T, () => {
    for (const s of SWINGS) {
      expect(swingFaults(s), s.id).toEqual([]);
      const gap = flat(s.from, s.to);
      expect(gap).toBeGreaterThan(4.5);
      expect(gap).toBeLessThan(13.6);
      expect(s.round).toBeGreaterThan(gap * 2);
      expect(s.dip).toBeGreaterThan(0.4);
    }
  });
  test("fails on one moved into a trunk, one that hangs from nothing, one that climbs, one whose net is too high", T, () => {
    const [s] = BAKED as unknown as Baked[];
    const moved = (b: Baked, d: V3): Baked => ({ ...b, a: { ...b.a, edge: b.a.edge.map((x, i) => x + d[i]) as V3 }, b: { ...b.b, edge: b.b.edge.map((x, i) => x + d[i]) as V3 }, hold: b.hold.map((x, i) => x + d[i]) as V3, cross: undefined });
    const e = s.a.edge;
    const back: V3 = [-s.a.out[0] * 9, 0, -s.a.out[2] * 9];
    expect(swingFaults(swingOf(moved(s, back), 0)).some((f) => /trunk|street/.test(f.why)), `${e}`).toBe(true);
    expect(swingFaults(swingOf({ ...s, cross: undefined, on: s.a.way, hold: [s.hold[0], s.hold[1] + 3, s.hold[2]] }, 0)).some((f) => /nothing holds/.test(f.why))).toBe(true);
    expect(swingFaults(swingOf({ ...s, b: { ...s.b, edge: [s.b.edge[0], s.b.edge[1] - 3, s.b.edge[2]] } }, 0)).some((f) => /no push/.test(f.why))).toBe(true);
    expect(swingFaults({ ...SWINGS[0], dip: -2 }).some((f) => /net is only/.test(f.why))).toBe(true);
  });
});

describe("who swings when", () => {
  test("over and back by turns, four people, nobody ever leaps, and at midnight all are where they were", T, () => {
    for (const s of SWINGS) {
      const dt = 0.1 / 240; // a tenth of a second
      const [start, day] = [swingAt(s, 0), swingAt(s, 24)];
      expect(far(start.seat, day.seat)).toBeLessThan(1e-6);
      let was = start;
      const over = new Set<string>();
      for (let h = dt; h < turnTime(s) * 8.2; h += dt) {
        const now = swingAt(s, h);
        expect(now.people.map((p) => p.who).sort()).toEqual([0, 1, 2, 3]);
        expect(now.people.filter((p) => p.doing === "ride").length).toBe(now.moving ? 1 : 0);
        for (const p of now.people) {
          const q = was.people.find((x) => x.who === p.who)!;
          // the fastest is a seat at the lowest point of a swing; on foot nobody hurries
          const most = p.doing === "ride" || q.doing === "ride" ? 0.95 : 0.22;
          expect(far(p.p, q.p), `${s.id} ${p.who} ${q.doing}>${p.doing} at ${(h * 240).toFixed(1)} s`).toBeLessThan(most);
          if (p.doing === "ride") over.add(`${p.who}${Math.sign(Math.cos(p.face - Math.atan2(s.u[0], s.u[2])))}`);
        }
        // no two of them in one spot
        for (let i = 0; i < RIDERS; i++) for (let j = 0; j < i; j++) expect(far(now.people[i].p, now.people[j].p), `${s.id} at ${(h * 240).toFixed(1)} s`).toBeGreaterThan(0.45);
        was = now;
      }
      expect(over.size).toBe(8);
      expect(swingTime(s) * 240).toBeGreaterThan(3);
      expect(swingTime(s) * 240).toBeLessThan(8);
    }
  });
  test("whoever waits stands on a shelf, and the seat stops where one steps off", () => {
    for (const s of SWINGS)
      for (let i = 0; i < 400; i++) {
        const { people, seat, moving } = swingAt(s, i * 0.0173);
        for (const p of people.filter((x) => x.doing !== "ride")) {
          const on = [s.a, s.b].some((l) => {
            const [x, z] = [p.p[0] - l.edge[0], p.p[2] - l.edge[2]];
            const [out, side] = [x * l.out[0] + z * l.out[2], x * l.out[2] - z * l.out[0]];
            return out > -0.1 && out < SHELF && Math.abs(side) < 1.4 && Math.abs(p.p[1] - onShelf(l, side, out)[1]) < 0.003;
          });
          expect(on, `${s.id} ${p.who} at ${p.p}`).toBe(true);
        }
        if (!moving) expect(Math.min(far(seat, s.from), far(seat, s.to))).toBeLessThan(0.13);
      }
  });
  test("they are among the machines, driven by weight, with an errand each", () => {
    const m = new Machines(new THREE.MeshBasicMaterial());
    m.build();
    expect(m.swings.length).toBe(SWINGS.length);
    expect(m.all().filter((x) => x.id.startsWith("swing")).every((x) => x.driver.engine === "gravity")).toBe(true);
    const folk = m.folk(12).filter((x) => x.who.startsWith("swing"));
    expect(folk.length).toBe(SWINGS.length * RIDERS);
    for (const f of folk) expect(f.from && f.to && f.why.length > 10).toBeTruthy();
  });
});

describe("what is grown for them", () => {
  test("two shelves, a net and a hold each; the streets leave the landings open", T, () => {
    const [g, fine, leaves, lamps] = [new Grow(), new Grow(), new Leaves(), new Lamps()];
    swings(g, fine, leaves, lamps);
    expect(lamps.all.length).toBe(SWINGS.length * 4);
    // the net is drawn where the check looked for it: under the whole of the way over
    for (const s of SWINGS) for (const v of [0.25, 0.5, 0.75]) expect(netAt(s, 0, v)[1]).toBeLessThan(s.to[1] - SEAT - 1);
    // a rail over a landing is refused, and one two units beside it is not refused for that
    for (const s of SWINGS) for (const l of [s.a, s.b]) expect(across([onShelf(l, 0, 0, 0.6)])).toBe(true);
  });
});
