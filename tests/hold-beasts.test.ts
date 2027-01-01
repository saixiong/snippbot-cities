import { describe, expect, it } from "vitest";
import { circuits, driverAt, GREAT, NEAR, roundAt, standAt, type Circuit } from "../src/hold/beasts";
import { DRAWN } from "../src/hold/beasts.data";
import { houseOn, LOTS } from "../src/hold/plan";
import { lineWrong, solidCity } from "./hold-solid";

const all = circuits();
/** The nearest two beasts ever come to each other. */
const nearest = (list: readonly Circuit[]) => {
  let least = Infinity;
  for (let t = 0; t < GREAT; t += 1) {
    const now = list.flatMap((c) => Array.from({ length: c.many }, (_, n) => standAt(c, n, t).p));
    for (let i = 0; i < now.length; i++) for (let j = 0; j < i; j++) if (Math.abs(now[i][1] - now[j][1]) < 3) least = Math.min(least, Math.hypot(now[i][0] - now[j][0], now[i][2] - now[j][2]));
  }
  return least;
};
describe("thrums", () => {
  it("each go round with a load, and leave it where it is wanted", () => {
    console.log(all.map((c) => `${c.id} ${c.long.toFixed(0)} many ${c.many} round ${c.round} stops ${c.stops.map((s) => `${s.pack} ${s.stay.toFixed(0)}s at ${s.at.toFixed(0)}`)}`).join("\n"));
    expect(all.map((c) => c.id)).toEqual(["caravan", "ore", "forge", "leg", "bod"]);
    for (const c of all) {
      expect(c.stops.some((s) => s.pack !== "none")).toBe(true);
      expect(new Set(Array.from({ length: 200 }, (_, i) => roundAt(c, 0, (i / 200) * c.round).pack)).size).toBeGreaterThan(1);
    }
  });
  it("never stand in one another, and never turn round on the spot", () => {
    expect(nearest(all)).toBeGreaterThan(NEAR - 0.4);
    expect(nearest([all[0], { ...all[0], late: all[0].late + 0.02 }])).toBeLessThan(NEAR - 0.4);
    for (const c of all) {
      let was: number | null = null;
      for (let t = 0; t < c.round; t += 0.5) {
        const { yaw } = standAt(c, 0, t);
        const d: number = was === null ? 0 : Math.abs(Math.atan2(Math.sin(yaw - was), Math.cos(yaw - was)));
        expect(d, `${c.id} at ${t} s, ${standAt(c, 0, t).p.map((v) => v.toFixed(0))}`).toBeLessThan(0.5);
        was = yaw;
      }
    }
  });
  it("have ground under them and room for their load all the way", () => {
    const city = solidCity();
    // Leg by leg: at a stop a thrum stands still and turns on the spot, so the line doesn't go on round the corner there.
    const bad = DRAWN.flatMap((c) => c.legs.flatMap((leg) => lineWrong(city, leg).map((w) => `${c.id}: ${w.why}`)));
    expect([...new Set(bad)]).toEqual([]);
    // Where it turns on the spot, a body as long as a thrum has room all round.
    const turn = (p: readonly number[]) =>
      [0, 1, 2, 3].flatMap((i) => {
        const a = (i / 4) * Math.PI;
        const [dx, dz] = [Math.sin(a) * 1.6, Math.cos(a) * 1.6];
        return [0.9, 1.7].flatMap((h) => city.meets([p[0] - dx, p[1] + h, p[2] - dz], [p[0] + dx, p[1] + h, p[2] + dz]).slice(0, 1).map((hit) => `${hit.what} at ${p.map((v) => v.toFixed(0))}`));
      });
    const stuck = all.flatMap((c) => c.stops.flatMap((s) => turn(c.pts[Math.max(0, c.at.findIndex((d) => d >= s.at - 1e-6))]).map((w) => `${c.id}: turns into ${w}`)));
    expect([...new Set(stuck)]).toEqual([]);
    // Planted: a stop in the middle of a house.
    const l = LOTS[10];
    expect(turn([l.x, houseOn(l).y + 0.3, l.z]).length).toBeGreaterThan(0);
    // Planted: a line moved half a street to the side.
    expect(lineWrong(city, all[1].pts.map((p) => [p[0] + 1.6, p[1], p[2] + 1.6])).length).toBeGreaterThan(0);
    expect(Math.hypot(...driverAt(all[0], 0, 5).p)).toBeGreaterThan(1);
  }, 120000);
});
