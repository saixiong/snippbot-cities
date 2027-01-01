/**
 * Tumble's play places: one leaps from basin to basin, falls into the nets, slides through the rope maze. Who goes round is
 * never anywhere but where one can be: no hop from one picture to the next, the feet on the floor where they walk on it,
 * on a basin's bottom, on the net, on a perch; and children are there all through the day.
 */
import { describe, expect, test } from "vitest";
import { PEOPLE } from "../src/laby/life/folk";
import { whereAt } from "../src/laby/life/day";
import { SITE } from "../src/laby/life/sites";
import { BASIN_R, BASIN_RING, BASINS, besides, inPlace, mazeRide, playing, roundLong } from "../src/laby/play";
import { SPOTS } from "../src/laby/spots";

const PLACES = SPOTS.filter((s) => s.play);
const flat = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[2] - b[2]);

describe("the rounds of those who play on Tumble", () => {
  test("there are the three places, and all are in the open", () => {
    expect(PLACES.map((s) => s.name).sort()).toEqual(["Knotwork", "Leaping Pools", "The Net Field"]);
    for (const s of PLACES) expect([SITE[s.id].outdoor, SITE[s.id].act, SITE[s.id].tags]).toEqual([true, "play", ["play"]]);
  });
  test.each(PLACES.flatMap((s) => [0, 1].map((k) => [s.name, k, s] as const)))("in %s, round %i, nobody hops or turns up elsewhere", (_, k, s) => {
    const round = roundLong(s, k);
    expect(round).toBeGreaterThan(9);
    expect(round).toBeLessThan(60);
    let was = playing(s, k, 0);
    const acts = new Set<string>();
    for (let t = 0; t <= round + 0.1; t += 1 / 30) {
      const w = playing(s, k, t);
      acts.add(w.act);
      const far = Math.hypot(...w.p.map((v, i) => v - was.p[i]));
      // the fastest is a fall into the net: about 7 units a second
      expect(far, `at ${t.toFixed(2)}`).toBeLessThan(0.36);
      expect(Math.hypot(w.p[0] - s.p[0], w.p[2] - s.p[2]), `at ${t.toFixed(2)}`).toBeLessThan(s.r + 0.1);
      expect(w.p[1] - s.p[1]).toBeGreaterThanOrEqual(0.049);
      was = { ...w, p: [...w.p] };
    }
    expect([...acts].sort()).toEqual(s.play === "maze" ? ["play", "slide", "walk"] : ["play", "walk"]);
  });
  test("whoever looks on stands in none of the basins, not in the hall of the maze, and has come in through nothing", () => {
    for (const s of PLACES)
      for (let k = 0; k < 40; k++) {
        const [turn, d] = besides(s, k);
        const [door, to] = [inPlace(s, 0, s.r + 0.2, 0), inPlace(s, turn, d, 0)];
        for (let i = 0; i <= 20; i++) {
          const q = door.map((v, j) => v + ((to[j] - v) * i) / 20);
          if (s.play === "basins") for (const [t] of BASINS) expect(flat(q, inPlace(s, t, s.r * BASIN_RING, 0)), `${s.name} ${k}`).toBeGreaterThan(BASIN_R + 0.2);
          if (s.play === "basins") expect(flat(q, s.p), `${s.name} ${k}`).toBeGreaterThan(1.3);
          if (s.play === "maze") expect(flat(q, s.p), `${s.name} ${k}`).toBeGreaterThan(s.r * 0.5 + 0.2);
          if (s.play === "maze") for (const p of mazeRide(s).slice(8)) expect(flat(q, p)).toBeGreaterThan(0.9);
        }
      }
  });
  test.each([10.5, 13, 14.5, 16])("at %s children play in each of them", { timeout: 120_000 }, (h) => {
    const n = Object.fromEntries(PLACES.map((s) => [s.name, 0]));
    for (const p of PEOPLE) {
      const w = whereAt(p, h);
      const s = w && !w.moving && PLACES.find((x) => x.id === w.leg.site.id);
      if (s && p.age === "child") n[s.name]++;
    }
    console.log(h, JSON.stringify(n));
    for (const s of PLACES) expect(n[s.name], s.name).toBeGreaterThanOrEqual(3);
  });
});
