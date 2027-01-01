/**
 * The Step Gardens as a place to be (`gardenAt` in errands-floor.ts): their terraces and side stairs are floor,
 * at the heights that are drawn; nobody stands in a bed; and those who come to work or pick are on the terraces
 * at the beds. Each check also on a fault planted in it.
 */
import { beforeAll, expect, it } from "vitest";
import { BEDS, fromGardens, gardenAt, inGardens } from "../src/sky/folk/errands-floor";
import { prepare, type Walker } from "../src/sky/folk/errands";
import { SPOT } from "../src/sky/plan";
import { city, walkersAt } from "./sky-life-city";
import { Drawn, groundFaults, wallFaults } from "./sky-life-checks";
import { outAt } from "../src/sky/stroll";

let drawn: Drawn;
beforeAll(() => {
  drawn = new Drawn(city().soups);
}, 600_000);

/** Points of the gardens' floor that are off what is drawn there, with the floor raised by `lift`. */
function offFloor(lift = 0): string[] {
  const s = SPOT.gardens;
  const out: string[] = [];
  let n = 0;
  for (let x = s.x - 13; x <= s.x + 13; x += 0.25)
    for (let z = s.z - 13; z <= s.z + 13; z += 0.25) {
      const y = gardenAt(x, z);
      if (y === undefined || Number.isNaN(y)) continue;
      n++;
      const off = drawn.off(x, y + lift, z);
      // The steps of the side stairs (0.58 each) are taken as one slope: half a step off at most.
      const [lx] = inGardens(x, z);
      if (!(off <= (Math.abs(lx) > 8.4 ? 0.3 : 0.12))) out.push(`${x.toFixed(2)},${z.toFixed(2)} ${off.toFixed(2)}`);
    }
  console.log(`gardens: ${n} points of floor, ${out.length} off what is drawn${lift ? ` (raised ${lift})` : ""}`);
  return out;
}
it("has the gardens' terraces and side stairs as floor at the heights that are drawn", () => {
  expect(offFloor().slice(0, 8)).toEqual([]);
  // Planted: the floor half a unit too high.
  expect(offFloor(0.5).length).toBeGreaterThan(1000);
}, 600_000);

it("has those who work or pick at the gardens on its terraces, at the beds, on what is drawn and through nothing", () => {
  const s = SPOT.gardens;
  for (const hour of [8, 13]) {
    const { all } = walkersAt(hour);
    const there = all.filter((w) => w.ends[1].id === "gardens");
    // On a terrace: higher than the street before the gardens by a terrace's step.
    const up = there.filter((w) => {
      const [x, z, y] = [w.pts[w.pts.length - 3], w.pts[w.pts.length - 2], w.pts[w.pts.length - 1]];
      const [, lz] = inGardens(x, z);
      return Math.abs(x - s.x) < 14 && lz < 7.6 && y > s.y + 1;
    });
    console.log(`gardens at ${hour}: ${there.length} come, ${up.length} on the upper terraces`);
    expect(up.length).toBeGreaterThanOrEqual(15);
    expect(groundFaults(drawn, there)).toEqual([]);
    expect(wallFaults(drawn, there)).toEqual([]);
    // Nobody in a bed, at any moment.
    expect(inBed(there)).toEqual([]);
  }
  // Planted: one of them working in the middle of a bed.
  const { all } = walkersAt(13);
  const w = all.find((x) => x.ends[1].id === "gardens")!;
  const bad = { ...w, pts: Float32Array.from(w.pts) };
  const [bx, bz] = fromGardens(BEDS[2].x, BEDS[2].z);
  bad.pts[bad.pts.length - 3] = bx;
  bad.pts[bad.pts.length - 2] = bz;
  expect(inBed([prepare(bad)])).toEqual([w.book]);
}, 900_000);

/** Who is in a bed at some moment of their round. */
const inBed = (ws: Walker[]) =>
  ws
    .filter((w) =>
      Array.from({ length: 40 }, (_, i) => outAt(w, (i / 40) * w.round + 0.1)).some(
        (p) => p.shown > 0 && Number.isNaN(gardenAt(p.x, p.z) ?? 0),
      ),
    )
    .map((w) => w.book);
