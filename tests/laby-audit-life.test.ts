/**
 * Labyrinth, the audit's checks on the living sky. As in laby-audit.test.ts,
 * a check for an open finding is `test.fails`: green while the fault is there, red once it is fixed.
 */
import { describe, expect, test } from "vitest";
import * as THREE from "three";
import type { V3 } from "../src/laby/base";
import { Grow, KIND } from "../src/laby/mesh";
import type { Leaves } from "../src/laby/leaves";
import { anwe, elders } from "../src/laby/tree";
import { Life } from "../src/laby/life/index";
import type { Flight } from "../src/laby/life/beasts";

/** The kinds of what tree.ts draws as wood: bark, and Anwe's own bark. */
const WOODY = new Set([KIND.bark * 12 + 4, KIND.anwe * 12 + 4]);
const T = { timeout: 600_000 };
const stub = new Proxy({ tufts: [], mirror: [] }, { get: (t: Record<string, unknown>, k: string) => (k in t ? t[k] : () => {}) }) as unknown as Leaves;
let life: Life | null = null;
const flights = () => {
  if (!life) {
    life = new Life(new THREE.Scene());
    life.planAll();
  }
  return life.beasts.flights;
};
/** The bark that tree.ts really draws, as points in cells of 4. */
const C = 4;
let bark: Map<string, number[]> | null = null;
const drawnBark = () => {
  if (bark) return bark;
  const g = new Grow();
  anwe(g, stub);
  elders(g, stub);
  bark = new Map();
  for (const c of g.chunks.values())
    for (let v = 0; v < c.count; v++) {
      if (!WOODY.has(c.col.a[v * 4 + 3])) continue;
      const p = [c.pos.a[v * 3], c.pos.a[v * 3 + 1], c.pos.a[v * 3 + 2]];
      const k = p.map((x) => Math.floor(x / C)).join("/");
      const l = bark.get(k);
      if (l) l.push(...p);
      else bark.set(k, p);
    }
  return bark;
};
/** Where a flight's body, `share` of its size, meets drawn bark, away from its perches. */
export const throughBark = (f: Pick<Flight, "id" | "pts" | "r" | "perches">, share = 0.7) => {
  const grid = drawnBark();
  const out: string[] = [];
  for (let i = 1; i < f.pts.length; i++) {
    const [a, b] = [f.pts[i - 1], f.pts[i]];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])));
    for (let s = 0; s < n; s++) {
      const q = [0, 1, 2].map((k) => a[k] + ((b[k] - a[k]) * s) / n) as V3;
      if (f.perches.some((p) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < f.r * 3)) continue;
      const [i0, j0, k0] = q.map((x) => Math.floor(x / C));
      const span = Math.ceil((f.r * share) / C);
      let hit = false;
      for (let di = -span; di <= span && !hit; di++)
        for (let dj = -span; dj <= span && !hit; dj++)
          for (let dk = -span; dk <= span && !hit; dk++) {
            const l = grid.get(`${i0 + di}/${j0 + dj}/${k0 + dk}`) ?? [];
            for (let m = 0; m < l.length && !hit; m += 3) hit = Math.hypot(l[m] - q[0], l[m + 1] - q[1], l[m + 2] - q[2]) < f.r * share;
          }
      if (hit) out.push(`${f.id} at ${q.map((x) => x.toFixed(0)).join(",")}`);
    }
  }
  return out;
};

describe("AUDIT-6b: no flyer goes through the wood that is drawn", () => {
  test("no route comes within 0.7 of its flyer's size of drawn bark (closed r7)", T, () => {
    expect(flights().flatMap((f) => throughBark(f))).toEqual([]);
  });
  test("the check sees a flight straight through Anwe's trunk", T, () => {
    const pts: V3[] = Array.from({ length: 30 }, (_, i) => [-60 + i * 4, 120, 0]);
    expect(throughBark({ id: "planted", pts, r: 3, perches: [] }).length).toBeGreaterThan(3);
  });
});

describe("AUDIT-11: every kind of flyer of section 10 flies", () => {
  const kinds = () => {
    const by: Record<string, number> = {};
    for (const f of flights()) by[f.kind] = (by[f.kind] ?? 0) + 1;
    return by;
  };
  test("velamoths, two ribbonwings, darts and three loftwhales (closed: life c661d9345, flipped by the lead at the merge)", T, () => {
    const by = kinds();
    expect(by.velamoth ?? 0).toBeGreaterThanOrEqual(3);
    expect(by.ribbonwing ?? 0).toBeGreaterThanOrEqual(2);
    expect(by.dart ?? 0).toBeGreaterThanOrEqual(1);
    expect(by.loftwhale ?? 0).toBe(3);
  });
  test("velamoths do fly, so the count is not of an empty sky", T, () => {
    expect(kinds().velamoth ?? 0).toBeGreaterThanOrEqual(3);
  });
});
