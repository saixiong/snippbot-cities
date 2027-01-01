/** The hills between the streets: broad, lived in, and never where somebody walks or the lava runs. */
import { describe, expect, test } from "vitest";
import { clearOf, room } from "../src/deep/camera";
import { RAD, reach } from "../src/deep/base";
import { behindRock, facesOf, MOUNDS, RISES, rockAt } from "../src/deep/crests";
import { hills } from "../src/deep/hills";
import { Kit } from "../src/deep/kit";
import { TROUGHS } from "../src/deep/lava";
import { LANDMARKS, LOTS } from "../src/deep/plan";
import { at, depth, GANTRY, ground, SPOTS } from "../src/deep/stone";

/** Every corner of the rock that is over the ground. */
const ROCK = RISES.flatMap((r) => r.P.flat()).filter(
  ([x, y, z]) => y > ground(x, z) + 0.2,
);
describe("the hills", () => {
  test("they are all over the city, and many are higher than the houses in them", () => {
    expect(ROCK.length).toBeGreaterThan(4000);
    expect(RISES.filter((r) => r.whole).length / RISES.length).toBeGreaterThan(
      0.4,
    );
    expect(MOUNDS.length).toBeGreaterThanOrEqual(12);
    // Each great one is one hill: blocks next to each other, of the same rock, nearly as high as one another.
    for (const m of MOUNDS) {
      const at = RISES.filter((r) => {
        const [x, , z] = r.P[r.P.length >> 1][r.P[0].length >> 1];
        return r.great && Math.hypot(x - m.x, z - m.z) < m.r * 0.7;
      });
      expect(at.length).toBeGreaterThan(1);
    }
  });
  /** How high the drawn faces come over the ground at a point. */
  const over = (x: number, z: number) => rockAt(x, z) - ground(x, z);
  test("what is asked for is what is drawn", () => {
    let [n, same] = [0, 0];
    for (const { P } of RISES)
      for (const [a, b, c] of facesOf(P)) {
        const [x, y, z] = [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3);
        const steep = Math.max(a[1], b[1], c[1]) - Math.min(a[1], b[1], c[1]);
        // Where it is nearly level the table must have that height, on both sides of where the angles start again.
        if (steep > 0.5 || y < ground(x, z)) continue;
        n++;
        if (Math.abs(rockAt(x, z) - y) < 0.1 + steep) same++;
      }
    expect(n).toBeGreaterThan(1000);
    // The table goes in half steps, so right beside a cliff it may have the height of the cliff.
    expect(same / n).toBeGreaterThan(0.93);
  });
  test("no rock before a door, in a street, a lane, a trough, or round what stands there", () => {
    const wrong = new Set<string>();
    for (const l of LOTS) {
      const [s, c] = [Math.sin(l.face), Math.cos(l.face)];
      for (const out of [0.5, 0.9, 1.5])
        for (const side of [-0.6, 0, 0.6]) {
          const d = l.d / 2 + out;
          if (over(l.x + s * d + c * side, l.z + c * d - s * side) > 0.3)
            wrong.add(`door ${l.seed}`);
        }
    }
    for (const { b } of RISES) {
      for (let f = 0; f <= 1; f += 0.02)
        for (const t of [b.t0, b.t1])
          for (const side of [-0.5, 0, 0.5]) {
            const [x, z] = at(t, b.u0 + (b.u1 - b.u0) * f);
            const [s, c] = [Math.sin(t * RAD), Math.cos(t * RAD)];
            if (over(x + c * side, z - s * side) > 0.2) wrong.add(`lane ${t}`);
          }
      for (let t = b.t0; t < b.t1; t += 0.3)
        for (const u of [b.u0, b.u1])
          for (const side of [-0.9, 0, 0.9]) {
            const [x, z] = at(t, u + side / depth(t * RAD));
            if (over(x, z) > 0.2) wrong.add(`street ${u}`);
          }
    }
    for (const [x, y, z] of ROCK) {
      for (const t of TROUGHS)
        for (const [a, b, c] of t.pts)
          if (Math.hypot(a - x, c - z) < 1 && y > b - 1 && b < 60)
            wrong.add(`trough ${t.id}`);
      for (const s of SPOTS)
        if (s.room && Math.hypot(s.x - x, s.z - z) < s.room)
          wrong.add(`place ${s.id}`);
      for (const l of LANDMARKS)
        if (reach(l, x, z) < 1) wrong.add(`landmark ${l.seed}`);
      for (const [a, , c] of GANTRY)
        if (Math.hypot(a - x, c - z) < 2.5) wrong.add("gantry");
    }
    expect([...wrong]).toEqual([]);
  });
  test("nobody is seen through one, and nobody in the open is hidden by one", () => {
    // From right over a street everybody in it is in sight; from the other side of a hill nobody is.
    let [open, all, shut, behind] = [0, 0, 0, 0];
    for (const { b, great, P } of RISES) {
      for (let f = 0.1; f < 1; f += 0.2) {
        const t = b.t0 + (b.t1 - b.t0) * f;
        const [x, z] = at(t, b.u1);
        const y = ground(x, z) + 1.5;
        all++;
        if (!behindRock([x, y + 40, z], [x, y, z])) open++;
        const [a, c] = [Math.sin(t * RAD), Math.cos(t * RAD)];
        const by = 1.3;
        if (!behindRock([x + c * by, y + 1, z - a * by], [x, y, z])) open++;
      }
      if (!great) continue;
      const [x, top, z] = P[P.length >> 1][P[0].length >> 1];
      const y = ground(x, z) + 1.5;
      if (top < y + 3) continue;
      const [t, u] = [(b.t0 + b.t1) / 2, 0.8 / depth(b.t0 * RAD)];
      const [near, far] = [at(t, b.u0 - u), at(t, b.u1 + u)];
      behind++;
      if (behindRock([near[0], y, near[1]], [far[0], y, far[1]])) shut++;
    }
    expect(open).toBe(all * 2);
    expect(behind).toBeGreaterThan(30);
    expect(shut).toBe(behind);
    expect(clearOf([0, 95, 0], [3, 94, 0])).toBe(true);
  });
  test("the camera keeps out of every hill, and is let into every lane", () => {
    for (const [x, y, z] of ROCK)
      if (y > ground(x, z) + 2) expect(room(x, y - 1, z).off).toBeLessThan(0.1);
    // Nor is there a gap between two corners to slip in by.
    for (const { P } of RISES)
      for (const [a, b, c] of facesOf(P)) {
        const [x, y, z] = [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3);
        const low = Math.min(
          ...[a, b, c].map((p) => p[1] - ground(p[0], p[2])),
        );
        if (low > 2) expect(room(x, y - 1.5, z).off).toBeLessThan(0.25);
      }
    const shut = RISES.flatMap(({ b }) =>
      [0.2, 0.5, 0.8].filter((f) => {
        const [x, z] = at(b.t0, b.u0 + (b.u1 - b.u0) * f);
        const { off, id } = room(x, ground(x, z) + 2, z);
        return id === "a hill" && off < 0.3;
      }),
    );
    expect(shut).toEqual([]);
  });
  test("somebody lives in them: their windows are lit", () => {
    const k = new Kit();
    hills(k);
    const glow = k.parts.get("glow");
    expect((glow?.pos.length ?? 0) / 9).toBeGreaterThan(3000);
    for (const { pos } of k.parts.values())
      expect(pos.every(Number.isFinite)).toBe(true);
  });
});
