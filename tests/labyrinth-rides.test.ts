/** The rides of Labyrinth's page as numbers: smooth, even, ending where they end, and the wick never repeats a place. */
import { expect, test } from "vitest";
import { evenOut, laughPath, longestStep, type P, rideAt, type Ride, seconds, sharpest, wickTo } from "../src/laby/page/rides";

const square: P[] = [
  [0, 0, 0],
  [40, 0, 0],
  [40, 0, 40],
  [0, 10, 40],
];

test("a path is evened out to steps of the same length, through its ends", () => {
  const pts = evenOut(square, 2);
  expect(pts[0]).toEqual([0, 0, 0]);
  expect(pts[pts.length - 1]).toEqual([0, 10, 40]);
  expect(longestStep(pts)).toBeLessThanOrEqual(2.001);
  for (let i = 1; i < pts.length - 2; i++) {
    const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
    expect(d).toBeGreaterThan(1.99);
  }
  // the corners are rounded: no turn of a step is sharp
  expect(sharpest(pts)).toBeLessThan(0.5);
  expect(sharpest(square)).toBeGreaterThan(1.4);
});

test("the Long Laugh goes round the Tree nine times, always down, never inside the bark", () => {
  const girth = (y: number) => 30 - y * 0.05;
  const pts = laughPath(232, 60, (y) => girth(y) + 19, 0.3);
  let turns = 0;
  for (let i = 1; i < pts.length; i++) {
    expect(pts[i][1]).toBeLessThanOrEqual(pts[i - 1][1] + 1e-6);
    const a = Math.atan2(pts[i - 1][0], pts[i - 1][2]);
    const b = Math.atan2(pts[i][0], pts[i][2]);
    let d = b - a;
    if (d > Math.PI) d -= 2 * Math.PI;
    if (d < -Math.PI) d += 2 * Math.PI;
    turns += d;
    expect(Math.hypot(pts[i][0], pts[i][2])).toBeGreaterThan(girth(pts[i][1]) + 15);
  }
  expect(Math.abs(turns) / (2 * Math.PI)).toBeCloseTo(9, 1);
  expect(pts[0][1]).toBeCloseTo(232, 0);
  expect(pts[pts.length - 1][1]).toBeCloseTo(60, 0);
  expect(sharpest(pts)).toBeLessThan(0.2);
});

test("a ride starts at its first point, looks ahead, and ends when its path does", () => {
  const ride: Ride = { id: "x", pts: evenOut(square, 2), speed: 10, ahead: 5, lift: 1.5 };
  const start = rideAt(ride, 0);
  expect(start.eye).toEqual([0, 1.5, 0]);
  expect(start.at[0]).toBeGreaterThan(start.eye[0]);
  expect(start.done).toBe(false);
  const mid = rideAt(ride, seconds(ride) / 2);
  expect(mid.done).toBe(false);
  const end = rideAt(ride, seconds(ride) + 1);
  expect(end.done).toBe(true);
  expect(end.eye).toEqual([0, 11.5, 40]);
  // no jump from one moment to the next
  let was = rideAt(ride, 0).eye;
  for (let t = 0.05; t < seconds(ride); t += 0.05) {
    const now = rideAt(ride, t).eye;
    expect(Math.hypot(now[0] - was[0], now[1] - was[1], now[2] - was[2])).toBeLessThan(ride.speed * 0.05 + 0.01);
    was = now;
  }
});

test("a ride that looks at one point keeps looking at it", () => {
  const ride: Ride = { id: "lift", pts: evenOut([[0, 0, 0], [0, 40, 0]], 1), speed: 3, ahead: 0, lookAt: [0, 60, 0], lift: 1 };
  for (const t of [0, 3, 9]) expect(rideAt(ride, t).at).toEqual([0, 60, 0]);
});

test("the wick leads to a place not seen yet, and nowhere once all are seen", () => {
  const all = ["a", "b", "c", "d"];
  const seen = new Set<string>();
  for (let n = 0; n < 4; n++) {
    const to = wickTo(all, seen, n)!;
    expect(seen.has(to)).toBe(false);
    seen.add(to);
  }
  expect(wickTo(all, seen, 9)).toBeNull();
  expect(wickTo(all, new Set(), 3)).toBe(wickTo(all, new Set(), 3));
});
