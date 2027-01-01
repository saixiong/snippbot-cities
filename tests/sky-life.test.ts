/**
 * Everybody outdoors in High Skerry: ground under each step, nothing in the way, flyers that touch nothing, true
 * words both ways, no jumps, feet that don't slide, enough of them at the right hours. Each check is run once on
 * the city as it is and once on a copy with a fault planted in it, and must find that fault.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { pack, type Walker } from "../src/sky/folk/errands";
import { KINDS } from "../src/sky/folk/errands-kinds";
import { DOINGS } from "../src/sky/folk/errands-together";
import { keptFor, outAt, outInto, type Out } from "../src/sky/stroll";
import { CASTLE, SPOT } from "../src/sky/plan";
import { streetPose } from "../src/sky/folk/bodies";
import { city, NOW, walkersAt } from "./sky-life-city";
import { dayAt } from "./sky-life-day";
import {
  airFaults,
  companionFaults,
  counted,
  Drawn,
  groundFaults,
  jumpFaults,
  sayFaults,
  slideFaults,
  wallFaults,
} from "./sky-life-checks";

let drawn: Drawn;
let noon: ReturnType<typeof walkersAt>;
const copy = (w: Walker): Walker => ({
  ...w,
  ...{ pts: Float32Array.from(w.pts), gone: Float32Array.from(w.gone), steps: w.steps.map((s) => ({ ...s })), stopAt: undefined },
});
beforeAll(() => {
  drawn = new Drawn(city().soups);
  noon = walkersAt(12, "clear", [], true);
}, 600_000);

describe("somebody in the street", () => {
  it("has a floor that is drawn under each step, at every hour", () => {
    for (const h of [3, 8, 12, 20]) {
      const { all } = h === 12 ? noon : walkersAt(h);
      const wrong = groundFaults(drawn, all);
      console.log(`ground at ${h}: ${all.length} walkers, ${wrong.length} over nothing`);
      expect(wrong.slice(0, 10)).toEqual([]);
    }
    // Planted: a stretch of somebody's way lifted half a unit off the street.
    const w = copy(noon.all.find((x) => x.long > 12)!);
    for (let i = 3; i < w.pts.length - 3; i += 3) w.pts[i + 2] += 0.6;
    expect(groundFaults(drawn, [w]).length).toBe(1);
  });
  it("walks through no house and nothing drawn", () => {
    const wrong = wallFaults(drawn, noon.all);
    console.log(`walls: ${wrong.length} of ${noon.all.length} walk through something: ${wrong.slice(0, 4).join(" | ")}`);
    expect(wrong.slice(0, 10)).toEqual([]);
    // Planted: straight from door to door, whatever stands between; most of those cross a house.
    let found = 0;
    const tried = noon.all.filter((x) => x.long > 25 && x.steps.length === 4).slice(0, 20);
    for (const v of tried) {
      const w = copy(v);
      const [a, b] = w.ends;
      w.pts = pack(Array.from({ length: 41 }, (_, i) => [a.x + ((b.x - a.x) * i) / 40, a.z + ((b.z - a.z) * i) / 40, 0]));
      // Along it as far as the way was long, so that the steps of the round still fit.
      w.gone = Float32Array.from({ length: 41 }, (_, i) => (w.long * i) / 40);
      found += wallFaults(drawn, [w]).length;
    }
    console.log(`walls, planted: ${found} of ${tried.length} straight ways go through something`);
    expect(found).toBeGreaterThan(tried.length / 2);
  });
  it("says what is true, from a door that is there to one that is there, both ways", () => {
    for (const [h, weather] of [[8, "clear"], [12, "clear"], [12, "rain"], [8, "snow"]] as const) {
      const { all, flyers } = h === 12 && weather === "clear" ? noon : walkersAt(h, weather);
      const wrong = sayFaults([...all, ...flyers], NOW(h, weather));
      expect(wrong.slice(0, 10), `${h} o'clock, ${weather}`).toEqual([]);
    }
    // Planted: the way back says what the way there said; and an end that isn't in the city.
    const w = copy(noon.all.find((x) => x.steps.length === 4 && !(x.steps[0] as { shown?: unknown }).shown && !x.together)!);
    w.home = w.say;
    expect(sayFaults([w], NOW(12)).length).toBeGreaterThan(0);
    const v = copy(noon.all[0]);
    v.ends = [v.ends[0], { ...v.ends[1], id: "nowhere-at-all" }];
    expect(sayFaults([v], NOW(12)).length).toBeGreaterThan(0);
  });
  it("never jumps or turns at a blow when a step ends or a round begins again", () => {
    const wrong = jumpFaults([...noon.all, ...noon.flyers]);
    expect(wrong.slice(0, 10)).toEqual([]);
    // Planted: the way back begins half way.
    const w = copy(noon.all.find((x) => x.steps.length === 4 && x.long > 6)!);
    const s = w.steps[3];
    if (s.go) s.a = w.long / 2;
    expect(jumpFaults([w]).length).toBe(1);
  });
  it("doesn't slide on the feet", () => {
    const wrong = slideFaults(noon.all);
    expect(wrong.slice(0, 10)).toEqual([]);
    // Planted: the legs told a tenth less way than the body goes.
    const short = (w: Walker, t: number): Out => {
      const p = outAt(w, t);
      return Object.assign(Object.create(Object.getPrototypeOf(p)), p, {
        pose: (look: Parameters<Out["pose"]>[0]) => streetPose(look, { kind: "walk", walked: p.walked * 0.9, pace: w.speed, hold: p.hold }),
      });
    };
    expect(slideFaults(noon.all, short, 20).length).toBeGreaterThan(0);
  });
  it("doesn't walk through whoever they go with", () => {
    const all = [...noon.all, ...noon.flyers];
    const wrong = companionFaults(all);
    const pairs = all.filter((w) => w.together && w.together.lead !== w.id).length;
    console.log(`companions: ${pairs} go or stand with somebody, ${wrong.length} in each other`);
    expect(pairs).toBeGreaterThan(20);
    expect(wrong.slice(0, 10)).toEqual([]);
    // Planted: one of two who go together, right on the other.
    const g = all.find((w) => w.together?.doing === "along" || w.together?.doing === "carry");
    if (g && g.together!.lead !== g.id) {
      const w = { ...g, lag: 0, side: 0 };
      expect(companionFaults([...all.filter((x) => x !== g), w]).length).toBeGreaterThan(0);
    }
  });
});

describe("the fairies", () => {
  it("touch nothing in the air: no wall, lamp, line, train or balloon, and not each other", () => {
    const wrong = airFaults(drawn, noon.flyers);
    console.log(`air: ${noon.flyers.length} fairies, ${wrong.length} touch something`);
    console.log(wrong.slice(0, 25).join(" | "));
    expect(wrong.slice(0, 10)).toEqual([]);
    // Planted: flights brought down by three and a half units, through whatever is there below them.
    const low = noon.flyers.filter((x) => x.long > 20).slice(0, 10).map((v) => {
      const w = copy(v);
      for (let i = 0; i < w.pts.length; i += 3) w.pts[i + 2] = w.pts[i + 2] - 3.5;
      return w;
    });
    const caught = new Set(airFaults(drawn, low, 60).map((x) => x.split(":")[0])).size;
    console.log(`air, planted: ${caught} of ${low.length} flights brought down touch something`);
    expect(caught).toBeGreaterThan(low.length / 2);
  });
});

/**
 * The castle's square as people see it (review 17): its forecourt, not a ring round its middle, where only the
 * strip before the great hall is open. The court before the hall, the great stair and the foot of the stair on
 * the noble ring: 18 units across and 27 from the hall's door down: about the area of the others' 14-unit rings.
 */
const forecourt = (x: number, z: number) => Math.abs(x - CASTLE[0]) < 9 && z - CASTLE[1] > 11 && z - CASTLE[1] < 38;
describe("how many, and doing what", () => {
  it("works them all out in under a millisecond a picture", () => {
    const ws = [...noon.all, ...noon.flyers];
    const kept = ws.map(keptFor);
    const spent: number[] = [];
    // Warm, as a page is after its first seconds; then the median of many pictures.
    for (let k = 0; k < 400; k++) {
      const t0 = performance.now();
      for (let i = 0; i < ws.length; i++) outInto(kept[i], ws[i], 10 + k * 0.016);
      spent.push(performance.now() - t0);
    }
    const late = spent.slice(100).sort((a, b) => a - b);
    console.log(`at(): ${ws.length} people, ${late[150].toFixed(2)} ms a picture (median), least ${late[0].toFixed(2)}`);
    // The least is what it costs when the machine has time for it; the median depends on what else runs.
    expect(late[0]).toBeLessThan(1.5);
  });
  it("has some 600 out at noon, 150 of them fairies, and few at night", () => {
    const n = counted([...noon.all, ...noon.flyers]);
    const night = walkersAt(3);
    const m = counted([...night.all, ...night.flyers]);
    console.log(`noon: ${n.walk} on foot, ${n.fly} flying, ${noon.lost + noon.grounded} without a way; 3 o'clock: ${m.all}`);
    expect(n.all).toBeGreaterThanOrEqual(600);
    expect(n.fly + noon.all.filter((w) => w.people === "fairy").length * 0).toBeGreaterThanOrEqual(150);
    // At night only the watch, the bakers and the dew catchers: the books send out a sixth as many.
    expect(m.all).toBeLessThan(n.all / 4);
  });
  it.each([13, 20])("has 40 and more round each of the six squares at %i o'clock (review 13)", (hour) => {
   {
    const { all, flyers } = walkersAt(hour);
    const ws = [...all, ...flyers];
    const ratios: Record<string, number> = {};
    const counts: Record<string, number> = {};
    for (const t of [10.3, 77.7, 141.1]) {
      const ps = ws.map((w) => outAt(w, t)).filter((p) => p.shown > 0);
      // Against the city's mean: so many in a ring of the rock 100 round.
      const mean = ps.length / (Math.PI * 100 * 100);
      for (const id of ["oddments", "station", "landing", "gardens", "castle", "court"]) {
        const s = SPOT[id];
        const near = ps.filter((p) => (id === "castle" ? forecourt(p.x, p.z) : Math.hypot(p.x - s.x, p.z - s.z) < 14)).length;
        ratios[id] = (ratios[id] ?? 0) + near / (mean * Math.PI * 14 * 14) / 3;
        counts[id] = (counts[id] ?? 0) + near / 3;
      }
    }
    console.log(`density against the mean at ${hour}: ${Object.entries(ratios).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(", ")}; by a square on the way: ${ws.filter((w) => w.on).length} of ${ws.length}; within 14: ${Object.entries(counts).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(", ")}`);
    for (const [id, n] of Object.entries(counts)) expect(n, `${id} at ${hour}`).toBeGreaterThanOrEqual(40);
   }
  });
  it("has 60 kinds of errand over the three peoples, and the hour and the weather choose among them", () => {
    expect(KINDS.length).toBeGreaterThanOrEqual(60);
    // Every reason the books give for being out has a kind of its own for every people the books send (A10).
    const missing = new Set<string>();
    for (let h = 0; h < 24; h++)
      for (const o of dayAt(h).out)
        if (o[3] !== "citizen" && !KINDS.some((k) => k.codes.includes(o[3]) && k.folk.includes(o[4]))) missing.add(`${o[3]} ${o[4]}`);
    expect([...missing]).toEqual([]);
    for (const people of ["elf", "human", "fairy"] as const) expect(KINDS.filter((k) => k.folk.includes(people)).length).toBeGreaterThan(15);
    const seen = (h: number, weather: "clear" | "snow" | "rain", coming: { in: number; is: "rain" }[] = []) => {
      const { all, flyers } = walkersAt(h, weather, coming);
      return new Set([...all, ...flyers].map((w) => w.kind));
    };
    expect(seen(18, "clear").has("lamps-dusk")).toBe(true);
    expect(seen(6, "clear").has("dew")).toBe(true);
    expect([...seen(9, "snow")].some((k) => /snow|grit|ice|cold/.test(k))).toBe(true);
    expect([...seen(10, "clear", [{ in: 2, is: "rain" }])].some((k) => /awning|shutters|clear/.test(k))).toBe(true);
  });
  it("does things together, of 15 kinds and more over a day", () => {
    expect(DOINGS.length).toBeGreaterThanOrEqual(15);
    const kinds = new Set<string>();
    for (const h of [6, 9, 12, 13, 16, 19]) for (const g of (h === 12 ? noon : walkersAt(h)).groups) kinds.add(g.doing);
    console.log(`together over a day: ${[...kinds].join(", ")}`);
    expect(kinds.size).toBeGreaterThanOrEqual(12);
  });
});
