/**
 * Labyrinth, the audit's check on footing as it is drawn. The life lane's footing
 * check measures feet against the walking line of a way (`footing` in reach.ts); this one measures them against the
 * surfaces the city really draws, as the overall lead asked (review 11): "feet within 0.05 of the ground AS DRAWN,
 * everywhere people stand". A check for an open finding is `test.fails`: green while the fault is there.
 */
import { beforeAll, describe, expect, test } from "vitest";
import { Grow, isSoft, Lamps } from "../src/laby/mesh";
import type { Leaves } from "../src/laby/leaves";
import { ground } from "../src/laby/ground";
import { anwe, elders } from "../src/laby/tree";
import { greatCaps, lesserCaps } from "../src/laby/caps";
import { hourWays, roads } from "../src/laby/roads";
import { vines } from "../src/laby/vines";
import { homes } from "../src/laby/dwell";
import { decks } from "../src/laby/decks";
import { places } from "../src/laby/places";
import { PEOPLE } from "../src/laby/life/folk";
import { whereAt } from "../src/laby/life/day";
import { groundUnder } from "../src/laby/life/ground";
import { bakeGroundFromDrawing } from "../src/laby/life/drawn";
import { WAYS } from "../src/laby/net";

const T = { timeout: 1_800_000 };
const stub = new Proxy({ tufts: [], mirror: [] }, { get: (t: Record<string, unknown>, k: string) => (k in t ? t[k] : () => {}) }) as unknown as Leaves;
let grows: Grow[] = [];
beforeAll(() => {
  const [g, fine, hours, lamps] = [new Grow(), new Grow(62), new Grow(125), new Lamps()];
  ground(g, stub);
  anwe(g, stub);
  elders(g, stub);
  greatCaps(g);
  lesserCaps(g);
  roads(g, fine, stub);
  hourWays(hours, lamps);
  vines(g, fine, stub);
  homes(g, fine, stub, lamps);
  decks(g, fine, stub, lamps);
  places(g, fine, stub, lamps);
  grows = [g, fine, hours];
  // the life lane puts every walker on drawnGround, which answers only once its ground is built
  bakeGroundFromDrawing();
}, 1_800_000);

/** For each foot point, the heights of the upward-facing drawn surfaces straight above or below it. */
const surfaces = (feet: readonly number[][]) => {
  const cell = new Map<string, number[]>();
  feet.forEach((p, i) => {
    const k = `${Math.floor(p[0])}/${Math.floor(p[2])}`;
    cell.set(k, [...(cell.get(k) ?? []), i]);
  });
  const out: number[][] = feet.map(() => []);
  for (const gr of grows)
    for (const c of gr.chunks.values()) {
      const [P, I] = [c.pos.a, c.idx.a];
      for (let t = 0; t < c.idx.n; t += 3) {
        const [a, b, d] = [I[t], I[t + 1], I[t + 2]];
        if (isSoft(c.col.a[a * 4 + 3])) continue;
        const [ax, ay, az, bx, by, bz, dx, dy, dz] = [P[a * 3], P[a * 3 + 1], P[a * 3 + 2], P[b * 3], P[b * 3 + 1], P[b * 3 + 2], P[d * 3], P[d * 3 + 1], P[d * 3 + 2]];
        const ny = (bz - az) * (dx - ax) - (bx - ax) * (dz - az);
        const nl = Math.hypot((by - ay) * (dz - az) - (bz - az) * (dy - ay), ny, (bx - ax) * (dy - ay) - (by - ay) * (dx - ax)) || 1;
        if (Math.abs(ny / nl) < 0.6) continue;
        const [x0, x1, z0, z1] = [Math.floor(Math.min(ax, bx, dx)), Math.floor(Math.max(ax, bx, dx)), Math.floor(Math.min(az, bz, dz)), Math.floor(Math.max(az, bz, dz))];
        if ((x1 - x0) * (z1 - z0) > 400) continue;
        for (let i = x0; i <= x1; i++)
          for (let j = z0; j <= z1; j++)
            for (const k of cell.get(`${i}/${j}`) ?? []) {
              const [px, , pz] = feet[k];
              const den = (bz - dz) * (ax - dx) + (dx - bx) * (az - dz);
              if (Math.abs(den) < 1e-12) continue;
              const l1 = ((bz - dz) * (px - dx) + (dx - bx) * (pz - dz)) / den;
              const l2 = ((dz - az) * (px - dx) + (ax - dx) * (pz - dz)) / den;
              if (l1 < 0 || l2 < 0 || 1 - l1 - l2 < 0) continue;
              out[k].push(l1 * ay + l2 * by + (1 - l1 - l2) * dy);
            }
      }
    }
  return out;
};
/**
 * Shares of feet on the drawn ground (within 0.05), sunk into it, floating, and with something drawn through or over
 * the body. Round 20 split the old "sunk" (any upward surface 0.15 to 1.6 over the feet): only a surface 0.15 to 0.6
 * over the feet is ground over the feet (sunk); 0.6 to 1.6 is a table over a seated diner, a rail, a low branch or a
 * bridge overhead, counted apart as `through`. Who swims or bathes is in water, not sunk.
 */
export const footingAsDrawn = (feet: readonly { p: number[]; act?: string }[]) => {
  const ys = surfaces(feet.map((f) => f.p));
  let [on, sunk, float, through] = [0, 0, 0, 0];
  feet.forEach((f, i) => {
    const y = f.p[1];
    const wet = f.act === "swim" || f.act === "bathe";
    const over = ys[i].filter((s) => s > y + 0.15 && s < y + 1.6);
    const ground = over.filter((s) => s < y + 0.6);
    if (ground.length && !wet) sunk++;
    else if (ys[i].some((s) => Math.abs(s - y) <= 0.05)) on++;
    else if (!wet && !ys[i].some((s) => s > y + 0.05 && s < y + 0.6)) float++;
    if (over.length && !ground.length) through++;
  });
  const n = feet.length;
  return { n, on: on / n, sunk: sunk / n, float: float / n, through: through / n };
};
const feetAt = (hour: number) => PEOPLE.flatMap((p) => {
  const w = whereAt(p, hour);
  return w ? [{ p: w.p as number[], act: w.act as string }] : [];
});

describe("AUDIT-16: feet stand on the ground as it is drawn", () => {
  test("at 10, 14 and 22, at least 95% of those outdoors stand within 0.05 of a drawn surface, and at most 1% sink into one (closed r23 with life 89bffd166: 95.0-98.2% on it, 0.3-1.0% sunk)", T, () => {
    const all = [10, 14, 22].map((h) => {
      const r = footingAsDrawn(feetAt(h));
      console.log(`AUDIT-16 ${h}h: ${r.n} outdoors, on the drawn ground ${(r.on * 100).toFixed(1)}%, sunk ${(r.sunk * 100).toFixed(1)}%, floating ${(r.float * 100).toFixed(1)}%; something 0.6-1.6 over the feet ${(r.through * 100).toFixed(1)}%`);
      return { h, ...r };
    });
    for (const r of all) {
      expect(r.n, `${r.h}h`).toBeGreaterThan(500);
      expect(r.sunk, `${r.h}h sunk`).toBeLessThanOrEqual(0.01);
      expect(r.on, `${r.h}h on`).toBeGreaterThanOrEqual(0.95);
    }
  });
  test("the measure sees everybody lifted a unit into the air, and everybody sunk three tenths", T, () => {
    const feet = feetAt(14);
    expect(footingAsDrawn(feet.map((f) => ({ p: [f.p[0], f.p[1] + 1, f.p[2]] }))).float).toBeGreaterThan(0.5);
    expect(footingAsDrawn(feet.map((f) => ({ p: [f.p[0], f.p[1] - 0.3, f.p[2]] }))).sunk).toBeGreaterThan(0.5);
  });
});

describe("AUDIT-16b: the life lane's drawnGround agrees with the audit's own ray (review 13)", () => {
  /** 200 places by lot on the roads, a little off their line; for each, the highest upward surface from 1 under to 1.9 over. */
  const places = () => {
    let seed = 12345;
    const lot = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const out: number[][] = [];
    while (out.length < 200) {
      const w = WAYS[Math.floor(lot() * WAYS.length)];
      if (w.hours !== "always") continue;
      const p = w.pts[Math.floor(lot() * w.pts.length)];
      out.push([p[0] + (lot() - 0.5) * 0.8, p[1], p[2] + (lot() - 0.5) * 0.8]);
    }
    return out;
  };
  const agree = (them: (x: number, z: number, y: number) => number) => {
    const ps = places();
    const mine = surfaces(ps);
    return ps.filter((p, i) => {
      const ys = mine[i].filter((y) => y > p[1] - 1 && y < p[1] + 1.9);
      const [m, t] = [ys.length ? Math.max(...ys) : NaN, them(p[0], p[2], p[1])];
      return (Number.isNaN(m) && Number.isNaN(t)) || Math.abs(m - t) <= 0.02;
    }).length;
  };
  test("at least 195 of 200 places within 0.02 (r15: 197)", T, () => {
    const n = agree((x, z, y) => groundUnder(x, z, y, 1, 1.9));
    console.log(`AUDIT-16b: drawnGround agrees with the ray at ${n} of 200 places`);
    expect(n).toBeGreaterThanOrEqual(195);
  });
  test("the comparison fails on a ground a tenth of a unit too high", T, () => {
    expect(agree((x, z, y) => groundUnder(x, z, y, 1, 1.9) + 0.1)).toBeLessThan(195);
  });
});
