/**
 * Labyrinth, the life outdoors. Each check is shown to fail on a planted fault as well as to pass on the city.
 */
import { describe, expect, test } from "vitest";
import * as THREE from "three";
import { RUNS } from "../src/laby/glim";
import { HOMES } from "../src/laby/homes";
import { NODES, WAYS } from "../src/laby/net";
import { troughHalf, widthOf } from "../src/laby/burls";
import { add, far, mul, type V3 } from "../src/laby/base";
import { BOUGHS } from "../src/laby/plan";
import { LIANAS } from "../src/laby/vines";
import { NAMED, PEOPLE, type Person } from "../src/laby/life/folk";
import { cutOf } from "../src/laby/life/figure";
import { planOf, whereAt } from "../src/laby/life/day";
import { beltFaults, beltInChannel, beltOffStreet, boatFaults, carriedLightFaults, drivenFaults, machineFaults, errandFaults, flightFaults, footingFault, marketLightFaults, rideFaults, runnerFaults, sentenceFaults, type Mover, type Seen } from "../src/laby/life/checks";
import { rides } from "../src/laby/life/rides";
import { bakeGroundFromDrawing } from "../src/laby/life/drawn";
import { allLifts, bakeLifts, groundUnder } from "../src/laby/life/ground";
import { lineAt, wayLength } from "../src/laby/life/paths";
import { Life } from "../src/laby/life/index";
import { BROAD, type Creeper, fed, searchRunners } from "../src/laby/life/machines";
import { closeRuns, openRuns } from "../src/laby/flow";
import { pointOn, searchJellies } from "../src/laby/life/beasts";
import BAKED_RUNNERS from "../src/laby/life/runners.json";
import BAKED_JELLIES from "../src/laby/life/jellies.json";
import { HOLLOWS } from "../src/laby/hollow";
import { LAUGH, laughBlocked } from "../src/laby/laugh";
import { crossLine, seatAt, SWINGS } from "../src/laby/swings";
import { LAUGH_FEED, LAUGH_LENGTH, SLIDE_SPEED, SLIDERS, sliderAt } from "../src/laby/life/sliders";
import { COUNTER, marketLamps, MOONMARKET, STALLS } from "../src/laby/life/market";
import { BODY } from "../src/laby/life/kin";
import { EMBER, GLIM, rgbOf } from "../src/laby/life/colour";
import { swingAt } from "../src/laby/life/swing";
import { type Bearer, CarriedLight, carriedBy, LampLight } from "../src/laby/life/lamplight";
import { Lamps } from "../src/laby/mesh";
import { U } from "../src/laby/skin";
import { capTop } from "../src/laby/net";

const T = { timeout: 600_000 };
const HOURS = [0.5, 3, 5.2, 6.9, 9, 12.2, 15, 17.9, 18.6, 19.4, 21, 23.5];
let life: Life | null = null;
const made = () => {
  if (!life) {
    // the ground as it is drawn, from the drawing's own sums, before anybody is placed
    bakeGroundFromDrawing();
    bakeLifts(lineAt, wayLength);
    allLifts();
    life = new Life(new THREE.Scene());
    life.planAll();
  }
  return life;
};
/** Everybody outdoors at an hour, through a way of asking where they are. */
const outdoors = (hour: number, where = whereAt) =>
  PEOPLE.flatMap((p) => {
    const w = where(p, hour);
    return w ? [{ p, w }] : [];
  });

describe("footing under every walker at every hour", () => {
  test("everyone outdoors stands on an open road or a cap's top, at twelve hours of the day and night", T, () => {
    made();
    const faults = HOURS.flatMap((h) => outdoors(h).flatMap(({ p, w }) => footingFault(`person ${p.id}`, h, w) ?? []));
    const out = HOURS.reduce((s, h) => s + outdoors(h).length, 0);
    expect(out).toBeGreaterThan(3000);
    // the review's measure: fewer than 2 in 100 off the ground as drawn (the drawing still has a few rails and nets
    // over narrow bridges); none off the road's line or on a folded way
    expect(faults.length / out).toBeLessThan(0.02);
    expect(faults.filter((f) => !/ground as drawn/.test(f.why)).slice(0, 8)).toEqual([]);
  });
  test("fails when walkers keep to the day-ways after dusk", T, () => {
    made();
    // planted: a night walk drawn onto whatever day-way is nearest, as if day-ways never folded
    const day = WAYS.filter((w) => w.hours === "day");
    const faults = outdoors(22).slice(0, 200).flatMap(({ p, w }) => {
      const way = day[p.id % day.length];
      const q = way.pts[way.pts.length >> 1];
      return footingFault(`person ${p.id}`, 22, { ...w, p: q, on: { way: way.id } }) ?? [];
    });
    expect(faults.length).toBeGreaterThan(150);
  });
  test("fails when walkers float a step to the side of their road", T, () => {
    made();
    const faults = outdoors(12).slice(0, 300).flatMap(({ p, w }) => ("way" in w.on ? footingFault(`person ${p.id}`, 12, { ...w, p: [w.p[0] + 6, w.p[1] + 1.5, w.p[2]] }) ?? [] : []));
    expect(faults.length).toBeGreaterThan(100);
  });
});

describe("feet on the ground as drawn", () => {
  test("at 10, 14 and 22 fewer than 2 in 100 walkers have nothing drawn under their feet, or stand off it", T, () => {
    made();
    for (const h of [10, 14, 22]) {
      const out = outdoors(h).filter(({ w }) => "way" in w.on && !(w.on as { seat?: boolean }).seat);
      const none = out.filter(({ w }) => Number.isNaN(groundUnder(w.p[0], w.p[2], w.p[1]))).length;
      const off = out.filter(({ w }) => {
        const at = groundUnder(w.p[0], w.p[2], w.p[1], 1, 0.05);
        const over = groundUnder(w.p[0], w.p[2], w.p[1] + 0.05, 0, 0.55);
        return !Number.isNaN(over) || (!Number.isNaN(at) && w.p[1] - at > 0.05);
      }).length;
      expect(none / out.length).toBeLessThan(0.02);
      expect(off / out.length).toBeLessThan(0.02);
    }
  });
  test("fails for walkers put a third of a unit lower, as when the drawing rises over the line", T, () => {
    made();
    const out = outdoors(14).filter(({ w }) => "way" in w.on);
    const sunk = out.filter(({ w }) => {
      const y = w.p[1] - 0.3;
      const g = groundUnder(w.p[0], w.p[2], y);
      return !Number.isNaN(g) && g - y > 0.15;
    }).length;
    expect(sunk).toBeGreaterThan(out.length * 0.5);
  });
});

describe("people told apart within their kindred", () => {
  const groups = () => {
    // ten of one kindred side by side at the long table, on a stall row, anywhere: here, ten in a row of the list
    const out: Person[][] = [];
    for (const kin of ["bole", "cap", "reed", "skein"]) {
      const list = PEOPLE.filter((p) => p.kin === kin && p.age === "grown");
      for (let i = 0; i + 10 <= list.length; i += 10) out.push(list.slice(i, i + 10));
    }
    return out;
  };
  test("in every group of ten of a kindred, at least six cuts and colours", T, () => {
    const worst = Math.min(...groups().map((g) => new Set(g.map((p) => `${cutOf(p)}/${p.look.wear}`)).size));
    expect(worst).toBeGreaterThanOrEqual(6);
  });
  test("fails when everybody of a kindred wears the same", T, () => {
    const g = groups()[0].map((p) => ({ ...p, seed: 7, look: { ...p.look, wear: "#4f6b2e" } }));
    expect(new Set(g.map((p) => `${cutOf(p)}/${p.look.wear}`)).size).toBeLessThan(6);
  });
});

describe("everybody outdoors has an errand", () => {
  const seen = (hour: number): Seen[] => [
    ...outdoors(hour).map(({ p, w }) => ({ who: `person ${p.id}`, why: w.leg.why, from: w.leg.from.name, to: w.leg.site.name, t0: w.leg.t0, until: w.leg.until })),
    ...made().beasts.folk(hour),
    ...made().machines.folk(hour),
  ];
  test("a reason, a beginning and an end, within its hours, at twelve hours", T, () => {
    const faults = HOURS.flatMap((h) => errandFaults(h, seen(h)));
    expect(faults.slice(0, 8)).toEqual([]);
  });
  test("fails on somebody who is out for no reason, and on an errand with no end", T, () => {
    const list = seen(12).slice(0, 50);
    list[3] = { ...list[3], why: "" };
    list[7] = { ...list[7], to: undefined };
    expect(errandFaults(12, list).map((f) => f.who)).toEqual([list[3].who, list[7].who]);
  });
  test("named citizens have a home, a craft, a shift, two friends, a debt and a grudge", T, () => {
    expect(NAMED.length).toBe(48);
    for (const id of NAMED) {
      const p = PEOPLE[id];
      expect(p.home).toBeGreaterThanOrEqual(0);
      expect(HOMES[p.home]).toBeTruthy();
      expect(p.craft.length).toBeGreaterThan(2);
      expect(["day", "night"]).toContain(p.shift);
      expect(p.card!.friends.length).toBe(2);
      expect(p.card!.friends).not.toContain(id);
      expect(p.card!.grudge.with).not.toBe(id);
      expect(p.card!.grudge.why.length).toBeGreaterThan(8);
      expect(p.card!.debt.what.length).toBeGreaterThan(4);
      expect(planOf(p).length).toBeGreaterThan(1);
    }
  });
  test("half the people keep night hours: as many out at midnight as at noon, within a factor of two", T, () => {
    made();
    const [noon, night] = [outdoors(12.5).length, outdoors(0.5).length];
    expect(night).toBeGreaterThan(noon / 2);
    expect(noon).toBeGreaterThan(night / 2);
  });
  test("at the Kindling those outdoors stand and hum until the light reaches them", T, () => {
    made();
    const humming = outdoors(18.8).filter(({ w }) => w.act === "hum").length;
    expect(humming).toBeGreaterThan(200);
    // and an hour after the light has passed everybody, nobody hums
    expect(outdoors(21.2).filter(({ w }) => w.act === "hum").length).toBe(0);
  });
});

describe("the errands of this city", () => {
  test("at least 16 kinds of errand of the table are being done, each sentence true going and coming back", T, () => {
    made();
    const legs = PEOPLE.flatMap((p) => planOf(p));
    const kinds = new Set(legs.filter((l) => l.kind).map((l) => l.kind));
    expect(kinds.size).toBeGreaterThanOrEqual(16);
    expect(legs.some((l) => l.way === "back")).toBe(true);
    expect(sentenceFaults(legs).slice(0, 4)).toEqual([]);
  });
  test("fails when a way back says the way there", T, () => {
    made();
    const legs = PEOPLE.flatMap((p) => planOf(p)).filter((l) => l.kind);
    const back = legs.find((l) => l.way === "back")!;
    const there = legs.find((l) => l.way === "out" && l.kind === back.kind && l.site.id === back.from.id)!;
    expect(sentenceFaults([{ ...back, why: there.why }]).length).toBe(1);
  });
  test("at noon at least 600 outdoors, and at every hour four in five carry or do something", T, () => {
    made();
    expect(outdoors(12.2).length).toBeGreaterThanOrEqual(600);
    for (const h of HOURS) {
      const out = outdoors(h);
      const busy = out.filter(({ w }) => w.load !== "none" || w.act !== "walk").length;
      expect(busy / out.length).toBeGreaterThanOrEqual(0.8);
    }
  });
  test("the share would fail with empty hands", T, () => {
    made();
    const out = outdoors(12.2).map(({ w }) => ({ ...w, load: "none", act: w.moving ? "walk" : w.act }));
    expect(out.filter((w) => w.load !== "none" || w.act !== "walk").length / out.length).toBeLessThan(0.8);
  });
});

describe("no flyer passes through anything", () => {
  test("every velamoth, dart, loftwhale and ribbonwing route keeps clear of wood, caps, roads and homes", T, () => {
    const l = made();
    const count = (k: string) => l.beasts.flights.filter((f) => f.kind === k).length;
    expect(count("velamoth")).toBeGreaterThanOrEqual(3);
    expect(count("dart")).toBeGreaterThanOrEqual(1);
    expect(count("ribbonwing")).toBeGreaterThanOrEqual(2);
    expect(count("loftwhale")).toBeGreaterThanOrEqual(1);
    const faults = l.beasts.flights.flatMap((f) => flightFaults(f));
    expect(faults.slice(0, 6)).toEqual([]);
  });
  test("fails on a flight straight through the Tree", T, () => {
    const pts: [number, number, number][] = Array.from({ length: 60 }, (_, i) => [-150 + i * 5, 120, 4]);
    expect(flightFaults({ id: "planted", pts, r: 4, perches: [] }).length).toBeGreaterThan(5);
  });
  test("fails on a flight across the wood of a bough, and on one through a hanging liana", T, () => {
    // across a bough, through its wood half a width under its top, away from the trunk
    const b = BOUGHS[2];
    const i = Math.floor(b.pts.length * 0.6);
    const q = b.pts[i];
    const h = b.half(i / b.pts.length);
    const side: [number, number, number] = [b.pts[i + 1][2] - b.pts[i - 1][2], 0, b.pts[i - 1][0] - b.pts[i + 1][0]];
    const l = Math.hypot(side[0], side[2]);
    const across: [number, number, number][] = Array.from({ length: 21 }, (_, k) => [q[0] + (side[0] / l) * (k - 10), q[1] - h * 0.62, q[2] + (side[2] / l) * (k - 10)]);
    const bough = flightFaults({ id: "bough", pts: across, r: 2, perches: [] }, 1);
    expect(bough.some((f) => /bough|wood/.test(f.why))).toBe(true);
    // through the middle of a liana that hangs free
    const lia = LIANAS[Math.floor(LIANAS.length / 2)];
    const m = lia.pts[lia.pts.length >> 1];
    const through: [number, number, number][] = Array.from({ length: 11 }, (_, k) => [m[0] + (k - 5) * 0.6, m[1], m[2]]);
    expect(flightFaults({ id: "liana", pts: through, r: 0.8, perches: [] }, 0.5).length).toBeGreaterThan(0);
  });
});

describe("no vehicle passes through anything", () => {
  test("runner lines and gondola loops keep clear", T, () => {
    const m = made().machines;
    expect(m.runners.length).toBeGreaterThanOrEqual(4);
    expect(m.runners.flatMap((r) => runnerFaults(r)).slice(0, 4)).toEqual([]);
    for (const g of m.gondolas) {
      const pts = Array.from({ length: 36 }, (_, i) => m.boatAt(g, (i / 36) * 3).p);
      expect(boatFaults(g.id, pts).slice(0, 3)).toEqual([]);
    }
  });
  test("no Mossback goes into a hollow root, whose roof its garden would not fit under; and nothing that flies meets a swingvine", T, () => {
    const l = made();
    expect(l.beasts.mossbacks.length).toBeGreaterThanOrEqual(4);
    const under = l.beasts.mossbacks.flatMap((m) => m.path.steps.filter((s) => HOLLOWS.some((h) => h.way === s.way)).map(() => m.id));
    expect(under).toEqual([]);
    const meets = (pts: readonly (readonly [number, number, number])[], r: number) =>
      SWINGS.some((s) => {
        const line = Array.from({ length: 9 }, (_, k) => seatAt(s, s.a0 + ((s.a1 - s.a0) * k) / 8));
        const all = [...line, ...line.flatMap((q) => [0.3, 0.6, 0.9].map((t) => [0, 1, 2].map((c) => q[c] + (s.hold[c] - q[c]) * t) as [number, number, number])), ...(s.cross ? crossLine(s) : [])];
        return pts.some((p) => all.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < r + 0.4));
      });
    expect(l.beasts.flights.filter((f) => meets(f.pts, f.r)).map((f) => f.id)).toEqual([]);
    // planted: a dart that flies through the first one
    const h = SWINGS[0].from;
    expect(meets([[h[0], h[1] + 1, h[2]]], 0.8)).toBe(true);
  });
  test("fails on a runner through the Tree and a gondola over a root", T, () => {
    expect(runnerFaults({ id: "planted", a: [-80, 150, 0], b: [80, 120, 0], long: 163 }).length).toBeGreaterThan(5);
    const root = WAYS.find((w) => w.kind === "root" && w.form === "root" && !w.lane)!;
    const q = root.pts[root.pts.length >> 1];
    expect(boatFaults("planted", [[q[0], 0.1, q[2]]]).length).toBe(1);
  });
});

describe("everything that moves traces back to what drives it", () => {
  const movers = (runs = RUNS): Mover[] => {
    const m = made().machines;
    m.runs = runs;
    const out: Mover[] = [
      ...m.lifts.map((x) => ({ id: x.id, driver: x.driver, at: (h: number) => [x.x, m.liftAt(x, h).y, x.z] as [number, number, number], glim: () => fed(x.driver.feed, runs) })),
      ...m.creepers.map((x) => ({ id: x.id, driver: x.driver, at: (h: number) => [m.creeperShift(x, h), 0, 0] as [number, number, number], glim: () => fed(x.driver.feed, runs) })),
      ...m.runners.map((x) => ({ id: x.id, driver: x.driver, at: (h: number) => m.podAt(x, h, 0) ?? x.a, from: x.a, to: x.b })),
      // (over and back: the push does what the height of the one end over the other doesn't)
      ...m.swings.map((x) => ({ id: x.id, driver: x.driver, at: (h: number) => swingAt(x, h).seat, from: x.from, to: seatAt(x, 0) })),
      ...m.gondolas.map((x) => ({ id: x.id, driver: x.driver, at: (h: number) => m.boatAt(x, h).p })),
    ];
    return out;
  };
  test("lifts and creepers are fed by a glim run from the crown, runners go down, gondolas are poled", T, () => {
    const list = movers();
    const m = made().machines;
    expect(m.lifts.length).toBeGreaterThanOrEqual(6);
    expect(m.creepers.length).toBeGreaterThanOrEqual(4);
    expect(m.gondolas.length).toBeGreaterThanOrEqual(5);
    for (const l of m.lifts) expect(fed(l.driver.feed)).toBeGreaterThan(0);
    expect(drivenFaults(list)).toEqual([]);
    m.runs = RUNS;
  });
  test("close the channel that feeds a lift, and it stops; a check that ignored that would fail", T, () => {
    const m = made().machines;
    const l = m.lifts[0];
    const cut = RUNS.filter((r) => r.to !== l.driver.feed);
    const list = movers(cut);
    expect(drivenFaults(list)).toEqual([]);
    const ys = Array.from({ length: 30 }, (_, i) => m.liftAt(l, i * 0.37).y);
    expect(Math.max(...ys) - Math.min(...ys)).toBe(0);
    // planted: a lift that keeps moving with its channel closed
    const bad = list.map((x) => (x.id === l.id ? { ...x, at: (h: number) => [0, Math.sin(h), 0] as [number, number, number] } : x));
    expect(drivenFaults(bad).map((f) => f.why)[0]).toMatch(/moves without glim/);
    m.runs = RUNS;
  });
});

describe("the rides pass through nothing", () => {
  test("velamoth, stem lift, creeper, runner pod, gondola, the Long Laugh and the drop of glim: the eye never enters wood, cap or home", T, () => {
    const l = made();
    const list = rides(l.beasts, l.machines);
    expect(list.map((r) => r.id).sort()).toEqual(["creeper", "drop", "gondola", "laugh", "lift", "runner", "velamoth"]);
    for (const r of list) expect(rideFaults(r.id, (f) => r.at(f)).slice(0, 4)).toEqual([]);
  });
  test("fails on a ride that climbs straight up through the trunk", T, () => {
    expect(rideFaults("planted", (f) => ({ eye: [5, 20 + f * 200, 5] })).length).toBeGreaterThan(300);
  });
});

describe("the Long Laugh's sliders", () => {
  /** What is wrong with a slider at a point: off the trough, or where the trough's own check finds something in the way. */
  const sliderFault = (p: readonly number[]) => {
    let best = Infinity;
    for (let i = 1; i < LAUGH.pts.length; i++) {
      const [a, b] = [LAUGH.pts[i - 1], LAUGH.pts[i]];
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy + (p[2] - a[2]) * dz) / (dx * dx + dy * dy + dz * dz || 1)));
      best = Math.min(best, Math.hypot(a[0] + dx * t - p[0], a[1] + dy * t - p[1], a[2] + dz * t - p[2]));
    }
    if (best > LAUGH.wide / 2) return `off the trough by ${(best - LAUGH.wide / 2).toFixed(1)}`;
    return laughBlocked(p as [number, number, number], 0.5);
  };
  test("by day there are sliders in the trough, each with a reason, all of them on it and in nothing", T, () => {
    let most = 0;
    const faults: string[] = [];
    for (let h = 7; h <= 21; h += 0.05) {
      let n = 0;
      for (const s of SLIDERS) {
        const w = sliderAt(s, h);
        if (!w) continue;
        n++;
        const f = sliderFault(w.p);
        if (f) faults.push(`${s.who.id} at ${h.toFixed(2)}: ${f}`);
      }
      most = Math.max(most, n);
    }
    expect(most).toBeGreaterThanOrEqual(6);
    expect(SLIDERS.every((s) => s.why.length > 20)).toBe(true);
    expect(faults.slice(0, 4)).toEqual([]);
    // nobody slides at night
    expect(SLIDERS.filter((s) => sliderAt(s, 23)).length).toBe(0);
  });
  test("fails on a slider moved off the trough", T, () => {
    const w = sliderAt(SLIDERS[0], SLIDERS[0].at + 0.2)!;
    expect(sliderFault([w.p[0] + 6, w.p[1], w.p[2]])).toMatch(/off the trough/);
  });
});

describe("the Moonmarket at night", () => {
  const at = (h: number) => PEOPLE.flatMap((p) => {
    const w = whereAt(p, h);
    return w && !w.moving && w.leg.site.id === "moonmarket" ? [{ p: w.p, act: w.act, why: w.leg.why }] : [];
  });
  const counters = () => STALLS.map((s) => [s.p[0], s.p[1] + 0.9, s.p[2]]);
  const ground = () => {
    const c = MOONMARKET!;
    const out: number[][] = [];
    for (let x = -c.r * 0.8; x <= c.r * 0.8; x += 0.7)
      for (let z = -c.r * 0.8; z <= c.r * 0.8; z += 0.7) {
        const d = Math.hypot(x, z);
        if (d < c.r * 0.8) out.push([c.x + x, capTop(c, d, Math.atan2(x, z)), c.z + z]);
      }
    return out;
  };
  test("a dense market of seven kinds of stall, each with its keeper behind the counter and buyers before it", T, () => {
    expect(STALLS.length).toBeGreaterThanOrEqual(350);
    expect(new Set(STALLS.map((s) => s.kind)).size).toBe(7);
    // at half past midnight, when it is fullest
    const there = at(24.5);
    const keepers = there.filter((x) => /keep a stall/.test(x.why));
    expect(keepers.every((k) => k.act === "sell")).toBe(true);
    // each keeper stands where a stall's keeper stands, and nearly every stall has one
    const kept = new Set<number>();
    for (const k of keepers) {
      const s = STALLS.find((s) => Math.hypot(s.keeper[0] - k.p[0], s.keeper[2] - k.p[2]) < 0.2);
      expect(s).toBeDefined();
      if (s) kept.add(s.i);
    }
    expect(kept.size).toBeGreaterThanOrEqual(STALLS.length * 0.95);
    expect(there.length - keepers.length).toBeGreaterThanOrEqual(120);
    // and a keeper shows over the counter: every keeper's head is above it
    const short = keepers.map((k) => PEOPLE.find((p) => whereAt(p, 24.5)?.p === k.p)!).filter((p) => p && BODY[p.kin].tall * p.size < COUNTER + 0.1);
    expect(short.length).toBe(0);
  });
  test("each lamp lights the people, stalls and cap near it and fades away from it: nothing in one flat tone", T, () => {
    const lamps = new Lamps();
    marketLamps(lamps);
    const light = new LampLight(lamps.all);
    expect(marketLightFaults(light, at(24.5).map((x) => x.p), counters(), ground()).slice(0, 4)).toEqual([]);
  });
  test("fails on today's build (no lamps of its own) and on one light over all of it", T, () => {
    const none = new LampLight([]);
    expect(marketLightFaults(none, at(24.5).map((x) => x.p), counters(), ground()).length).toBeGreaterThan(100);
    const c = MOONMARKET!;
    const flat = new LampLight([{ p: [c.x, c.y + 60, c.z], r: 120, col: [1, 0.78, 0.55], power: 4, when: 0.5, by: "planted", means: "company" }]);
    expect(marketLightFaults(flat, at(24.5).map((x) => x.p), counters(), ground()).join(" ")).toMatch(/one tone|no dusk/);
  });
});

describe("the Kindling at seven: the crowd lit by what it carries", () => {
  // the overall lead's eye among the humming crowd (FINISH 7g)
  const eye = [-51.0, 167.4, -44.5];
  const crowd = () =>
    PEOPLE.flatMap((p) => {
      const w = whereAt(p, 19.02);
      return w ? [{ p, w, d: Math.hypot(w.p[0] - eye[0], w.p[1] - eye[1], w.p[2] - eye[2]) }] : [];
    }).sort((a, b) => a.d - b.d);
  const bearers = (list: ReturnType<typeof crowd>, on = true): Bearer[] =>
    list.map(({ p, w }) => ({ x: w.p[0], y: w.p[1], z: w.p[2], size: p.size, face: w.face, hands: on ? rgbOf(GLIM[p.id % 3]) : [0, 0, 0], embers: on && w.act === "hum" ? rgbOf(EMBER[p.id % 3]) : undefined, wick: on && !!p.lost }));
  test("each of the nearest twenty can be read: lit by the hands, emberwings and wicks round them, from one side", T, () => {
    const all = crowd();
    expect(all.filter((x) => x.d < 25 && x.w.act === "hum").length).toBeGreaterThanOrEqual(20);
    const light = new CarriedLight();
    light.set(carriedBy(bearers(all.slice(0, 300))));
    expect(carriedLightFaults(light, all.slice(0, 20).map((x) => [...x.w.p, x.p.size])).slice(0, 4)).toEqual([]);
  });
  test("fails with the carried lights off: the crowd in one dark tone", T, () => {
    const all = crowd();
    const light = new CarriedLight();
    light.set(carriedBy(bearers(all.slice(0, 300), false)));
    expect(carriedLightFaults(light, all.slice(0, 20).map((x) => [...x.w.p, x.p.size])).length).toBe(20);
  });
});

describe("what the rules close stands still (audit #37)", () => {
  test("close the lifts' glim the city's own way (closeRuns): every lift stands, its basket empty; open again and they move", T, () => {
    const l = made();
    const moving = () =>
      l.machines.lifts.filter((x) => {
        const ys = Array.from({ length: 12 }, (_, i) => l.machines.liftAt(x, 9 + i * 0.37).y);
        return Math.max(...ys) - Math.min(...ys) > 0.01;
      }).length;
    expect(moving()).toBe(l.machines.lifts.length);
    try {
      closeRuns(new Set(["lift"]));
      expect(moving()).toBe(0);
      expect(l.machines.folk(10).filter((e) => e.who.startsWith("lift-")).length).toBe(0);
    } finally {
      closeRuns(new Set());
    }
    expect(moving()).toBe(l.machines.lifts.length);
  });
  test("close the Long Laugh's station: nobody slides; open again and they do", T, () => {
    made();
    const on = (h: number) => SLIDERS.filter((s) => sliderAt(s, h, fed(LAUGH_FEED, openRuns()) > 0)).length;
    expect(fed(LAUGH_FEED, openRuns())).toBeGreaterThan(0);
    expect(on(12)).toBeGreaterThan(0);
    try {
      closeRuns(new Set(["laugh"]));
      expect(on(12)).toBe(0);
    } finally {
      closeRuns(new Set());
    }
    expect(on(12)).toBeGreaterThan(0);
  });
  test("gondolas are poled from dusk to past midnight and lie moored by day, their ferriers gone", T, () => {
    const l = made();
    for (const g of l.machines.gondolas) {
      const day = [10, 11.5, 13, 14.5].map((h) => l.machines.boatAt(g, h).p);
      expect(Math.max(...day.map((p) => Math.hypot(p[0] - day[0][0], p[2] - day[0][2])))).toBeLessThan(1e-6);
      const night = [20, 20.5].map((h) => l.machines.boatAt(g, h).p);
      expect(Math.hypot(night[0][0] - night[1][0], night[0][2] - night[1][2])).toBeGreaterThan(1);
    }
    expect(l.machines.folk(12).filter((e) => e.who.includes("ferrier")).length).toBe(0);
    expect(l.machines.folk(21).filter((e) => e.who.includes("ferrier")).length).toBe(l.machines.gondolas.length);
  });
});

describe("a creeper's belt is one vine, from its foot to its head", () => {
  test("no belt leaps or turns back where two ways meet, and every belt on a bough goes in toward the trunk", T, () => {
    const all = made().machines.creepers;
    expect(all.map((c) => c.id).sort()).toEqual(["creeper-coil", ...new Set(WAYS.filter((w) => w.form === "along" && w.on && !w.on.startsWith("limb")).map((w) => `creeper-${w.on}`))].sort());
    expect(beltFaults(all)).toEqual([]);
    const from = (p: readonly number[]) => Math.hypot(p[0], p[2]);
    expect(all.filter((c) => c.id !== "creeper-coil" && from(c.pts[0]) < from(c.pts[c.pts.length - 1])).map((c) => c.id)).toEqual([]);
  });
  /** How much further than its pace a leaf goes in one picture, at worst, in an hour at 30 a second and four minutes an hour. */
  const hop = (m: Life["machines"], c: Creeper, at = (d: number) => m.leafAt(c, d).p) => {
    const dt = 1 / (30 * 240);
    let most = 0;
    let was = new Map<number, { d: number; p: V3 }>();
    for (let h = 12; h < 13; h += dt) {
      const now = new Map(m.creeperLeaves(c, h).filter((l) => l.shown).map((l) => [l.j, { d: l.d, p: at(l.d) }]));
      for (const [j, { d, p }] of now) {
        const b = was.get(j);
        if (b && d > b.d) most = Math.max(most, far(p, b.p) - (d - b.d));
      }
      was = now;
    }
    return most;
  };
  test("a leaf, and whoever rides it, goes no further in one picture than the belt does", T, () => {
    const { machines: m } = made();
    for (const c of m.creepers) {
      expect(hop(m, c), c.id).toBeLessThan(0.01);
      // planted, as it was: on the street's line, and from there to the side as the nearest point of it says, by count
      const jerky = (d: number): V3 => {
        const street = add(m.leafAt(c, d).p, mul(pointOn(c.out, c.cum, d).p, -4));
        return add(street, mul(c.out[Math.round((d / c.cum[c.cum.length - 1]) * (c.pts.length - 1))], 4));
      };
      expect(hop(m, c, jerky), c.id).toBeGreaterThan(0.05);
    }
  });
  const channels = RUNS.filter((r) => r.kind === "channel").map((r) => ({ ...r, half: troughHalf(widthOf(r)) * 1.22 }));
  const aside = (c: Creeper, by: number) => ({ id: c.id, out: c.out, pts: c.pts.map((p, i) => add(p, mul(c.out[i], by))) });
  test("no leaf of a belt lies over a channel", T, () => {
    const belts = made().machines.creepers;
    expect(beltInChannel(belts, channels, BROAD)).toEqual([]);
    // planted: out to where the channel along the edge lies
    for (const c of belts.filter((x) => x.id !== "creeper-coil")) expect(beltInChannel([aside(c, 1.6)], channels, BROAD).length, c.id).toBeGreaterThan(c.pts.length / 2);
  });
  test("a belt lies on the street all along, and goes through no home", T, () => {
    const belts = made().machines.creepers;
    const under = (x: number, z: number, y: number) => groundUnder(x, z, y, 1, 0.6);
    expect(beltOffStreet(belts, under, BROAD)).toEqual([]);
    // planted: six further out, in the air beside it
    for (const c of belts) expect(beltOffStreet([aside(c, 6)], under, BROAD).length, c.id).toBeGreaterThan(c.pts.length / 2);
  });
  test("fails on ways put end to end from the wrong end, as they were", T, () => {
    for (const c of made().machines.creepers) {
      const pieces = [];
      for (let i = 0; i < c.pts.length; i += 5) pieces.unshift(c.pts.slice(i, i + 5));
      const faults = beltFaults([{ id: c.id, pts: pieces.flat() }]);
      expect(faults.some((f) => f.includes("leaps")), c.id).toBe(true);
      expect(faults.some((f) => f.includes("turns back")), c.id).toBe(true);
    }
  });
});

describe("machines and their riders through a whole day, at 30 pictures a second and four minutes an hour (R32 life 2)", () => {
  const sliderOf = (l: Life) => ({
    n: SLIDERS.length,
    at: (k: number, h: number) => sliderAt(SLIDERS[k], h, (started: number) => l.machines.laughLets(started, h))?.d ?? null,
    pace: SLIDE_SPEED * 1.05,
    long: LAUGH_LENGTH,
  });
  test("nothing leaps, at midnight, at dusk or on the way; riders keep to their seats; closing lets rides end", T, () => {
    const l = made();
    try {
      const faults = machineFaults(l.machines as never, {
        close: (ids) => closeRuns(ids),
        // the lifts and the Laugh closed in mid-ride and opened again, at hours that are nobody's stop
        events: [
          { at: 10.37, close: new Set(["lift", "laugh"]) },
          { at: 11.21, close: new Set() },
          { at: 23.93, close: new Set(["lift"]) },
          { at: 0.41, close: new Set() },
        ],
        slider: sliderOf(l),
      });
      expect(faults.slice(0, 6)).toEqual([]);
    } finally {
      closeRuns(new Set());
    }
  });
  test("fails on the machines as they were (periods that don't divide the day, riders by place, a boat moored at another phase)", T, () => {
    const l = made();
    const m = l.machines as unknown as Record<string, unknown>;
    const old = Object.create(l.machines);
    const ease = (u: number) => u * u * (3 - 2 * u);
    old.tick = () => {};
    old.liftAt = (x: { low: number; high: number; x: number }, hour: number) => {
      const rise = (x.high - x.low) / 380;
      const T = 2 * (rise + 0.06);
      const tau = (((hour + x.x * 0.001) % T) + T) % T;
      const y = tau < 0.06 ? x.low : tau < 0.06 + rise ? x.low + (x.high - x.low) * ease((tau - 0.06) / rise) : tau < 0.12 + rise ? x.high : x.high - (x.high - x.low) * ease((tau - 0.12 - rise) / rise);
      return { y, trip: Math.floor(hour * 3), riding: true };
    };
    old.liftRiders = (_: unknown, trip: number) => 1 + (trip % 3);
    old.creeperLeaves = (c: { cum: Float32Array; speed: number }, hour: number) => {
      const L = c.cum[c.cum.length - 1];
      const shift = hour * c.speed;
      const out = [];
      for (let d = 0, j = 0; d < L; d += 7, j++) {
        const k = Math.floor((d + shift) / 7);
        out.push({ j, d: (d + shift) % L, rider: k % 4 === 0 ? (k / 4) % 6 | 0 : -1 });
      }
      return out;
    };
    old.podCourse = (r: { long: number }, hour: number, k: number) => {
      const every = 0.09;
      const T = (m.podTime as (r: unknown) => number).call(l.machines, r);
      const tau = hour - (Math.floor(hour / every) - k) * every;
      return tau < 0 || tau > T ? null : { u: Math.pow(tau / T, 1.35), num: k };
    };
    old.boatCourse = (g: { rx: number; rz: number }, hour: number) => {
      const L = Math.PI * 2 * Math.sqrt((g.rx * g.rx + g.rz * g.rz) / 2);
      const h = ((hour % 24) + 24) % 24;
      const out = h >= 16.5 || h < 2.5;
      return { d: (out ? hour : 2.5) * 50, L, out, pace: 50 };
    };
    const faults = machineFaults(old as never, { fps: 30 });
    const kinds = ["lift", "creeper", "runner", "gondola"].filter((k) => faults.some((f) => f.startsWith(k)));
    expect(kinds).toEqual(["lift", "creeper", "runner", "gondola"]);
  });
});

describe("at four minutes an hour people walk, they don't run (R32 life 1)", () => {
  /** units a second of everybody walking outdoors, an hour lasting so many seconds */
  const speeds = (secondsPerHour: number) => {
    const out: number[] = [];
    const dt = 1 / 3600;
    for (const h of [8.3, 12.1, 17.4, 21.2])
      for (const p of PEOPLE) {
        const a = whereAt(p, h);
        const b = whereAt(p, h + dt);
        if (!a || !b || !a.moving || !b.moving || a.leg !== b.leg) continue;
        out.push(Math.hypot(b.p[0] - a.p[0], b.p[2] - a.p[2]) / (dt * secondsPerHour));
      }
    return out.sort((x, y) => x - y);
  };
  test("the median walker does under 1.2 units a second (a person is about one unit tall), nine in ten under 1.6", T, () => {
    const v = speeds(240);
    expect(v.length).toBeGreaterThan(300);
    expect(v[Math.floor(v.length / 2)]).toBeLessThan(1.2);
    expect(v[Math.floor(v.length * 0.9)]).toBeLessThan(1.6);
  });
  test("fails at an hour a minute, as the page ran: they run", T, () => {
    const v = speeds(60);
    expect(v[Math.floor(v.length / 2)]).toBeGreaterThan(2.5);
  });
});

describe("when the hour goes on by a whole hour, everybody is where that hour puts them (audit #40)", () => {
  test("one picture after the jump, every person outdoors stands where the new hour puts them; none left at the old", T, () => {
    const l = made();
    const eye = new THREE.Vector3(60, 70, 190);
    for (let i = 0; i < 14; i++) l.move(0.016, 10, eye);
    l.move(0.016, 11, eye);
    const L = l as unknown as { x: Float32Array; z: Float32Array; out: Uint8Array };
    let wrong = 0;
    for (const p of PEOPLE) {
      const w = whereAt(p, 11);
      if (!w || !L.out[p.id]) continue;
      if (Math.hypot(L.x[p.id] - w.p[0], L.z[p.id] - w.p[2]) > 0.5) wrong++;
    }
    expect(wrong).toBe(0);
  });
});

describe("what the lane bakes is today's answer", () => {
  test("runners.json is where the search hangs runner vines today, and each baked line is clear", T, () => {
    expect(searchRunners()).toEqual(BAKED_RUNNERS);
    for (const r of BAKED_RUNNERS) {
      const [A, B] = [NODES[r.a].p, NODES[r.b].p];
      const a: [number, number, number] = [A[0], A[1] + 2.4, A[2]];
      const b: [number, number, number] = [B[0], B[1] + 2.4, B[2]];
      expect(runnerFaults({ id: "baked", a, b, long: Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) })).toEqual([]);
    }
  });
  test("fails on a stale bake, and on a baked line through the Tree", T, () => {
    const stale = BAKED_RUNNERS.map((r, i) => (i === 0 ? { a: r.b, b: r.a } : r));
    expect(searchRunners()).not.toEqual(stale);
    const high = NODES.find((n) => n.on.startsWith("elder") && n.p[1] > 60 && n.p[0] > 100)!;
    const low = NODES.find((n) => n.on.startsWith("elder") && n.p[1] > 20 && n.p[1] < high.p[1] - 20 && n.p[0] < -100)!;
    const a: [number, number, number] = [high.p[0], high.p[1] + 2.4, high.p[2]];
    const b: [number, number, number] = [low.p[0], low.p[1] + 2.4, low.p[2]];
    expect(runnerFaults({ id: "planted", a, b, long: Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) }).length).toBeGreaterThan(0);
  });
  test("jellies.json is which tries at a jelly are in free air today", T, () => {
    expect(searchJellies()).toEqual(BAKED_JELLIES);
    // planted: a bake that takes a try the air refuses
    const refused = Array.from({ length: Math.max(...BAKED_JELLIES) }, (_, k) => k).find((k) => !BAKED_JELLIES.includes(k));
    expect(refused).toBeDefined();
    expect(searchJellies()).not.toEqual([...BAKED_JELLIES.slice(0, -1), refused!].sort((x, y) => x - y));
  });
});

describe("speed", () => {
  test("the life lane's own work is at most 3 ms a picture in the city, day and night (CPU)", T, () => {
    const l = made();
    const eye = new THREE.Vector3(60, 70, 190);
    let worst = 0;
    const own = process as typeof process & { threadCpuUsage?: typeof process.cpuUsage };
    const used = (own.threadCpuUsage ?? own.cpuUsage).bind(process);
    for (const hour of [12, 18.7, 23]) {
      for (let i = 0; i < 6; i++) l.move(0.016, hour, eye);
      // the processor time this program spent, over a hundred and twenty pictures, the best of three tries: time that
      // other programs on the same computer take is not counted (the wall clock counts it, audit #18), and what is
      // measured is the lane's own work. (The test files run side by side as threads of one program: where Node can say
      // it, only this thread's time, else eight files at once cost eight times as much.)
      let best = Infinity;
      let wall = Infinity;
      for (let run = 0; run < 3; run++) {
        const ms: number[] = [];
        const c0 = used();
        for (let i = 0; i < 120; i++) {
          l.move(0.016, hour + i * 0.001, eye);
          ms.push(l.took);
        }
        const c = used(c0);
        best = Math.min(best, (c.user + c.system) / 1000 / 120);
        ms.sort((a, b) => a - b);
        wall = Math.min(wall, ms[60]);
      }
      worst = Math.max(worst, best);
      if (process.env.LIFE_MS) console.log(hour, "cpu", best.toFixed(2), "wall", wall.toFixed(2), JSON.stringify(l.stats()));
    }
    expect(worst).toBeLessThan(3);
  });
});

describe("after dark the lamps light what moves, not only who walks", () => {
  /** How brightly each part near a lamp of company beside a creeper is lit, at an hour. */
  const lit = (l: Life, night: number) => {
    const c = l.machines.creepers[0];
    const p = c.pts[c.pts.length >> 1];
    const own = l as unknown as { light: LampLight | null };
    const [was, w] = [own.light, [U.night.value, U.kindle.value, U.glowing.value]];
    own.light = new LampLight([{ p: [p[0], p[1] + 3, p[2]], r: 14, col: [1, 0.78, 0.55], power: 1.5, when: 0.5, by: "planted", means: "company" }]);
    [U.night.value, U.kindle.value, U.glowing.value] = [night, 1, 1];
    try {
      l.move(0.1, 20, new THREE.Vector3(p[0] + 6, p[1] + 5, p[2] + 6));
      const out: number[] = [];
      // the creeper's vine: the limbs of its colour within the lamp's reach
      const { mesh, n } = l.parts.limbs;
      const [m, lamp] = [mesh.instanceMatrix.array, mesh.geometry.getAttribute("lamp").array];
      const vine = mesh.instanceColor!.array;
      for (let i = 0; i < n; i++) {
        if (Math.abs(vine[i * 3] - 0x6a / 255) > 0.002 || Math.abs(vine[i * 3 + 1] - 0x7a / 255) > 0.002) continue;
        if (Math.hypot(m[i * 16 + 12] - p[0], m[i * 16 + 13] - p[1], m[i * 16 + 14] - p[2]) < 6) out.push(lamp[i * 3]);
      }
      return out;
    } finally {
      own.light = was;
      [U.night.value, U.kindle.value, U.glowing.value] = w;
    }
  };
  test("a creeper's vine beside a lamp is lit by it at night, and by day the sun has it", T, () => {
    const l = made();
    const night = lit(l, 1);
    expect(night.length).toBeGreaterThan(1);
    expect(Math.min(...night)).toBeGreaterThan(0.1);
    expect(Math.max(...lit(l, 0))).toBe(0);
  });
  test("fails with the light of before (none for creatures and machines: black leaves on a bright street)", T, () => {
    const l = made();
    const ask = l.parts.lampsFor;
    l.parts.lampsFor = () => {};
    try {
      expect(Math.max(...lit(l, 1))).toBe(0);
    } finally {
      l.parts.lampsFor = ask;
    }
  });
});
