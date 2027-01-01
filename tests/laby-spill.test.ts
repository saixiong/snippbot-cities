/**
 * The Spill as the user's text has it: "three pools joined by slides, always full of children and at least one dignified
 * elder". Its pools once lay partly in the cap's skin and no slide was drawn; these ask the numbers and the drawing.
 */
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { capTop } from "../src/laby/net";
import { greatCaps } from "../src/laby/caps";
import { JOINTS, RUNS } from "../src/laby/glim";
import { Grow } from "../src/laby/mesh";
import { DEEP, goingRound, LIP, POOLS, ROUND, SLIDE_RUN, slideNear, SLIDES, SPILL, SPILL_ENDS, TREADS } from "../src/laby/spill";
import { spillAt } from "../src/laby/spill-grown";
import { SPOTS } from "../src/laby/spots";
import { PEOPLE } from "../src/laby/life/folk";
import { whereAt } from "../src/laby/life/day";

const T = { timeout: 180_000 };

describe("its shape", () => {
  test("each pool lies lower than the one before, whole on the cap, and none touches another or the street", () => {
    for (const [i, p] of POOLS.entries()) {
      if (i) expect(p.y).toBeLessThan(POOLS[i - 1].y - 1);
      expect(Math.hypot(p.x, p.z) + p.r + 0.4).toBeLessThan(SPILL_ENDS);
      for (const q of POOLS.slice(i + 1)) expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThan(p.r + q.r + 2);
    }
  });
  test("a slide leaves each pool but the last over its lip and ends over the next one's water, downhill all the way", () => {
    expect(SLIDES).toHaveLength(POOLS.length - 1);
    for (const [i, l] of SLIDES.entries()) {
      const [a, b] = [l[0], l[l.length - 1]];
      expect(Math.abs(Math.hypot(a[0] - POOLS[i].x, a[2] - POOLS[i].z) - POOLS[i].r)).toBeLessThan(0.3);
      const q = POOLS[i + 1];
      expect(Math.hypot(b[0] - q.x, b[2] - q.z)).toBeLessThan(q.r - 0.5);
      expect(b[1]).toBeGreaterThan(q.y);
      for (let k = 1; k < l.length; k++) expect(l[k][1]).toBeLessThan(l[k - 1][1]);
    }
  });
  test("the skin as drawn: under every pool's water and every slide, and up to the ledge round them", T, () => {
    const g = new Grow();
    greatCaps(g);
    // the highest of the cap's skin at a point, from its own triangles
    const tris: number[][] = [];
    for (const c of [...g.chunks.values()].map((k) => k.data(false))) {
      const { pos, idx } = c;
      for (let i = 0; i < idx.length; i += 3) {
        const t = [0, 1, 2].flatMap((k) => [0, 1, 2].map((j) => pos[idx[i + k] * 3 + j]));
        if ([0, 3, 6].every((k) => Math.hypot(t[k] - SPILL.x, t[k + 2] - SPILL.z) < 21 && t[k + 1] > SPILL.y - 0.5)) tris.push(t);
      }
    }
    expect(tris.length).toBeGreaterThan(5000);
    const top = (x: number, z: number) => {
      const [X, Z] = [SPILL.x + x, SPILL.z + z];
      let best = -Infinity;
      for (const [ax, ay, az, bx, by, bz, cx, cy, cz] of tris) {
        const den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
        if (Math.abs(den) < 1e-12) continue;
        const u = ((bz - cz) * (X - cx) + (cx - bx) * (Z - cz)) / den;
        const v = ((cz - az) * (X - cx) + (ax - cx) * (Z - cz)) / den;
        if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
        best = Math.max(best, u * ay + v * by + (1 - u - v) * cy - SPILL.y);
      }
      return best;
    };
    for (const p of POOLS)
      for (let a = 0; a < 12; a++) {
        for (const k of [0, 0.4, 0.75]) expect(top(p.x + Math.sin(a) * p.r * k, p.z + Math.cos(a) * p.r * k), `water ${a} ${k}`).toBeLessThan(p.y - 0.12);
        const [x, z] = [p.x + Math.sin((a * Math.PI) / 6) * (p.r + 0.35), p.z + Math.cos((a * Math.PI) / 6) * (p.r + 0.35)];
        if (SLIDES.every((l) => slideNear(l, x, z)[0] > 2.7)) expect(Math.abs(top(x, z) - p.y), `ledge ${a}`).toBeLessThan(0.15);
      }
    for (const [i, l] of SLIDES.entries())
      for (const [k, q] of l.entries()) {
        const under = q[1] - top(q[0], q[2]);
        expect(under, `slide ${i} at ${k}`).toBeGreaterThan(0.12);
        expect(under, `slide ${i} at ${k}`).toBeLessThan(0.75);
      }
  });
  test("its street is as it was, and the clear water goes from pool to pool by the slides", () => {
    for (let a = 0; a < 6.3; a += 0.1) expect(capTop(SPILL, SPILL.r * 0.9, a) - SPILL.y).toBeCloseTo(SPILL.dome * (1 - 0.81 * 0.9), 6);
    expect(RUNS.filter((r) => SLIDE_RUN.test(r.id))).toHaveLength(2);
    const next = (id: string) => RUNS.find((r) => r.from === id && r.water)?.to;
    const way = ["w-spill"];
    for (let i = 0; i < 12 && next(way[way.length - 1]); i++) way.push(next(way[way.length - 1])!);
    expect(way).toEqual(["w-spill", "w-spill-top0", "w-spill-end0", "w-spill-top1", "w-spill-end1", "w-spill-out", "w-spill-lip", "w-spill-foot"]);
    expect(JOINTS.get("w-spill")!.p[1] - SPILL.y).toBeCloseTo(POOLS[0].y, 6);
  });
  test("what one reads of it is what one sees", () => {
    const line = SPOTS.find((s) => s.id === "spill")!.line;
    expect(line).toContain("Three pools joined by two slides");
    const data = readFileSync(new URL("../server/cities/data/labyrinth_spots.json", import.meta.url), "utf8");
    expect(data).toContain(line);
    expect(readFileSync(new URL("../server/cities/labyrinth.py", import.meta.url), "utf8")).not.toContain("three slides");
  });
});

describe("those who play there", () => {
  test("once round is two slides, two walks and a breath, without a leap, on the skin or in a slide", () => {
    let was = goingRound(0);
    const acts = new Set<string>();
    for (let t = 0; t <= ROUND * 2; t += 1 / 30) {
      const w = goingRound(t);
      acts.add(w.act);
      expect(Math.hypot(w.p[0] - was.p[0], w.p[1] - was.p[1], w.p[2] - was.p[2]), `at ${t.toFixed(2)}`).toBeLessThan(0.6);
      if (w.act === "walk") expect(Math.abs(w.p[1] - spillAt(w.p[0], w.p[2])), `at ${t.toFixed(2)}`).toBeLessThan(0.35);
      was = w;
    }
    expect([...acts].sort()).toEqual(["play", "slide", "walk"]);
    expect(TREADS.length).toBeGreaterThan(3);
  });
  test("children all through its open hours, and an elder; in the water, on a lip or going round, never on the water", T, () => {
    for (const h of [10, 11, 13, 15.5, 17]) {
      const there = PEOPLE.flatMap((p) => {
        const w = whereAt(p, h);
        return w && !w.moving && w.leg.site.id === "spill" ? [{ p, w: { ...w, p: [...w.p] } }] : [];
      });
      const [kids, old] = ["child", "old"].map((a) => there.filter((x) => x.p.age === a).length);
      console.log(`${h}: ${there.length} on the Spill, ${kids} children, ${old} elders`);
      expect(kids, `children at ${h}`).toBeGreaterThanOrEqual(8);
      expect(old, `elders at ${h}`).toBeGreaterThanOrEqual(1);
      for (const { w } of there) {
        const q = [w.p[0] - SPILL.x, w.p[1] - SPILL.y, w.p[2] - SPILL.z];
        const pool = POOLS.find((p) => Math.hypot(q[0] - p.x, q[2] - p.z) < p.r + 1.2)!;
        expect(pool, "in or at a pool").toBeTruthy();
        const over = q[1] - pool.y;
        // on its bottom, on its lip, or on the ledge round it until it goes round
        expect([-DEEP, LIP, 0].some((y) => Math.abs(over - y) < 0.05), `${over} over the ledge`).toBe(true);
        if (Math.abs(over) < 0.05) expect(w.leg.stand?.round).toBeTruthy();
      }
    }
  });
});
