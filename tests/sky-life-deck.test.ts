/**
 * Thunderfoot Station's platforms (`errands-deck.ts`): the ways up the round stairs and the places to wait, held
 * against what is drawn; and those who go up, on them. Each check also on a fault planted in it.
 */
import { beforeAll, expect, it } from "vitest";
import { Crowd } from "../src/sky/folk/crowd";
import { deck, DECK, type P3, type Way } from "../src/sky/folk/errands-deck";
import { prepare } from "../src/sky/folk/errands";
import { floorAt } from "../src/sky/folk/errands-floor";
import { city } from "./sky-life-city";
import { Drawn, groundFaults, jumpFaults, slideFaults } from "./sky-life-checks";
import { dayAt } from "./sky-life-day";
import { SPOT } from "../src/sky/plan";

let drawn: Drawn;
/** What is drawn round the station, as points every 0.04 on its triangles, in squares of a quarter. */
const fine = new Map<number, number[]>();
const key = (x: number, z: number) => Math.floor(x / 0.25 + 2000) * 8000 + Math.floor(z / 0.25 + 2000);
beforeAll(() => {
  drawn = new Drawn(city().soups);
  const st = SPOT.station;
  for (const pos of city().soups)
    for (let i = 0; i + 8 < pos.length; i += 9) {
      const t = Array.from({ length: 9 }, (_, k) => pos[i + k]);
      if ([0, 3, 6].every((k) => Math.abs(t[k] - st.x) > 16 || Math.abs(t[k + 2] - st.z) > 16)) continue;
      const long = Math.max(Math.hypot(t[3] - t[0], t[4] - t[1], t[5] - t[2]), Math.hypot(t[6] - t[0], t[7] - t[1], t[8] - t[2]), Math.hypot(t[6] - t[3], t[7] - t[4], t[8] - t[5]));
      const n = Math.max(1, Math.ceil(long / 0.04));
      for (let p = 0; p <= n; p++)
        for (let q = 0; q <= n - p; q++) {
          const [x, y, z] = [0, 1, 2].map((k) => t[k] + ((t[3 + k] - t[k]) * p + (t[6 + k] - t[k]) * q) / n);
          const c = key(x, z);
          const list = fine.get(c) ?? [];
          if (!list.length) fine.set(c, list);
          list.push(x, y, z);
        }
    }
}, 900_000);
/** Whether anything drawn is within `r` of an upright line through x, z between the heights y0 and y1. */
function touches(x: number, z: number, y0: number, y1: number, r: number): boolean {
  return !!touching(x, z, y0, y1, r);
}
function touching(x: number, z: number, y0: number, y1: number, r: number): number[] | null {
  for (let a = -1; a <= 1; a++)
    for (let b = -1; b <= 1; b++) {
      const list = fine.get(key(x + a * 0.25, z + b * 0.25));
      if (!list) continue;
      for (let i = 0; i < list.length; i += 3)
        if (list[i + 1] > y0 && list[i + 1] < y1 && (list[i] - x) ** 2 + (list[i + 2] - z) ** 2 < r * r) return [list[i], list[i + 1], list[i + 2]];
    }
  return null;
}


/** Feet off the drawn floor along a way, every 0.1: the steps, the landing and the platform's top. */
function offFloor(way: P3[]): string[] {
  const out: string[] = [];
  way.forEach(([x, y, z], i) => {
    const off = drawn.off(x, y, z);
    if (!(off <= 0.12)) out.push(`point ${i} at ${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)}: ${off.toFixed(2)} off the floor`);
  });
  return out;
}
/**
 * Something drawn where the body goes, along a way, every 0.1: chest and head everywhere (on a stair the next
 * steps are at the knees), the knees too on the flat.
 */
function inTheWay(way: P3[], seat = 0, stair = false): string[] {
  const out: string[] = [];
  for (let i = 1; i < way.length; i++) {
    const [a, b] = [way[i - 1], way[i]];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.1));
    for (let k = 0; k <= n; k++) {
      const [x, y, z] = [0, 1, 2].map((j) => a[j] + ((b[j] - a[j]) * k) / n);
      const flat = !stair && Math.abs(b[1] - a[1]) < 0.05;
      // The last half step to a bench is sitting down onto it: the legs go before the seat.
      const sits = seat && i === way.length - 1 && (n - k) * 0.1 < 0.55;
      // The body as an upright of 0.2 round its middle: from the knees on the flat, from the chest on a stair (the
      // next steps are at the knees), from the chest sitting down; to the top of the head.
      const from = sits ? 1.0 : flat ? 0.35 : 1.2;
      if (touches(x, z, y + from, y + 2.0, 0.2)) {
        out.push(`${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)}`);
        break;
      }
    }
  }
  return out;
}

const NAMES = ["near", "far"];
it("has each way up on the steps that are drawn, and the places on the platforms' tops", () => {
  for (const [k, w] of deck().ways.entries()) {
    const foot: P3 = [w.foot[0], floorAt(w.foot[0], w.foot[1]), w.foot[1]];
    console.log(`${NAMES[k]}: foot ${foot.map((v) => v.toFixed(1))}, first step ${w.up[0].map((v) => v.toFixed(1))}, top ${w.up[w.up.length - 1].map((v) => v.toFixed(1))}, ${w.places.length} places`);
    expect(offFloor([foot, ...w.up])).toEqual([]);
    expect(offFloor(w.places.map((p) => p.at))).toEqual([]);
    // Planted: the stair turned the other way round its post.
    const n = w.up.length - 4;
    const wrong = w.up.map(([x, y, z], i): P3 => (i < n ? [2 * w.up[0][0] - x, y, 2 * w.up[0][2] - z] : [x, y, z]));
    expect(offFloor(wrong).length).toBeGreaterThan(10);
  }
}, 600_000);

/** What the drawing puts in the way up: a first step too high off the street, and anything where the body goes. */
function blocked(w: Way): string[] {
  const rise = w.up[0][1] - floorAt(w.foot[0], w.foot[1]);
  const out = rise > 0.45 ? [`the first step is ${rise.toFixed(2)} over the street`] : [];
  // On the stair the next steps are at the knees: chest and head there; all of the body from the landing on.
  const top = w.up.findIndex((p, i) => i > 0 && p[1] >= w.up[w.up.length - 1][1] - 0.3);
  out.push(...inTheWay(w.up.slice(0, top), 0, true).map((f) => `on the stair at ${f}`));
  out.push(...inTheWay(w.up.slice(top - 1)).map((f) => `from the landing at ${f}`));
  return out;
}
it("goes up only when nothing drawn is in the way, and has nothing in the way to each place on the platforms", () => {
  for (const [k, w] of deck().ways.entries()) {
    const faults = blocked(w);
    console.log(`in the way up (${NAMES[k]}): ${faults.join(" | ") || "nothing"}`);
    // Up only while nothing is in the way; this fails when that changes, to close or open it (`DECK`).
    expect(DECK.open[k]).toBe(faults.length === 0);
    const places = w.places.flatMap((p, i) => inTheWay([w.up[w.up.length - 1], ...w.to(i)], p.seat).map((f) => `place ${i}: ${f}`));
    expect(places).toEqual([]);
  }
  // Planted: a place moved into the lamp beside the bench at z 0; and the first step lifted off the street.
  const w = deck().ways[0];
  const lamp = w.places.findIndex((p) => p.seat) + 3;
  expect(inTheWay([w.up[w.up.length - 1], ...w.to(lamp), wrongBy(w, lamp)]).length).toBeGreaterThan(0);
  const first = (f: string[]) => f.filter((x) => x.startsWith("the first step")).length;
  expect(first(blocked(w))).toBe(0);
  expect(first(blocked({ ...w, up: [[w.up[0][0], w.up[0][1] + 1, w.up[0][2]], ...w.up.slice(1)] }))).toBe(1);
}, 600_000);

/** The lamp post beside a bench: along the bench past its end (1.6 - 0.45), and 0.4 further out. */
function wrongBy(w: Way, i: number): P3 {
  const [x, y, z] = w.places[i].at;
  const [ox, , oz] = w.places[i - 1].at;
  const [ux, uz] = [(x - ox) / Math.hypot(x - ox, z - oz), (z - oz) / Math.hypot(x - ox, z - oz)];
  const [tx, , tz] = w.to(i)[0];
  const [vx, vz] = [(x - tx) / Math.hypot(x - tx, z - tz), (z - tz) / Math.hypot(x - tx, z - tz)];
  return [x + ux * 1.15 + vx * 0.4, y + 0.01, z + uz * 1.15 + vz * 0.4];
}

// Once the drawing lets them up (`DECK.open`): who goes, and on what.
it.skipIf(!DECK.open.some(Boolean))("sends some who come to see the train up the stairs, each to a place of their own, feet on every step", () => {
  const { ways, air } = city();
  try {
    const crowd = Crowd.on(ways, air);
    crowd.setDay(dayAt(13));
    crowd.sky(13, "clear");
    crowd.work(Infinity);
    const up = crowd.walkers.filter((w) => w.deck);
    const sat = up.filter((w) => w.steps.some((s) => !s.go && s.seat));
    const far = up.filter((w) => w.pts[w.pts.length - 1] > 0 && Math.hypot(w.pts[w.pts.length - 3] - deck().ways[1].places[0].at[0], w.pts[w.pts.length - 2] - deck().ways[1].places[0].at[2]) < 18);
    console.log(`on the platforms at 13: ${up.length}, ${sat.length} on the benches`);
    void far;
    expect(up.length).toBeGreaterThanOrEqual(10);
    expect(sat.length).toBeGreaterThan(0);
    expect(groundFaults(drawn, up)).toEqual([]);
    expect(jumpFaults(up)).toEqual([]);
    expect(slideFaults(up)).toEqual([]);
    // Each to a place of their own.
    const ends = up.map((w) => `${w.pts[w.pts.length - 3].toFixed(2)},${w.pts[w.pts.length - 2].toFixed(2)}`);
    expect(new Set(ends).size).toBe(ends.length);
    // Planted: one of them a step over the stair all the way up.
    const w = up[0];
    const bad = { ...w, pts: Float32Array.from(w.pts) };
    for (let i = 2; i < bad.pts.length; i += 3) if (bad.pts[i] > floorAt(bad.pts[i - 2], bad.pts[i - 1]) + 0.3) bad.pts[i] += 0.6;
    expect(groundFaults(drawn, [prepare(bad)]).length).toBe(1);
  } finally {
    void 0;
  }
}, 900_000);
