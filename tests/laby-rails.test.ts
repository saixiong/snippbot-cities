/**
 * Labyrinth: every high edge has a woven rail, a net or ground beside it. In a file of its own: what other checks build
 * at collection time must not change the streets this one reads.
 */
import { describe, expect, test } from "vitest";
import { WAYS } from "../src/laby/net";

describe("every high edge has a woven rail, a net or ground beside it", () => {
  /** High ways (more than 8 over the water) whose edges have no rail or net and no ground going on beside them. */
  const bare = async (railed: Map<number, { railed: number; bare: number }>) => {
    const { covered } = await import("../src/laby/roads");
    const { frames } = await import("../src/laby/mesh");
    const { clearOf } = await import("../src/laby/net");
    return WAYS.filter((w) => w.kind !== "root" && w.form !== "root" && !(w.form === "ring" && w.on?.startsWith("elder")) && w.long > 6 && w.pts[w.pts.length >> 1][1] > 8)
      .filter((w) => {
        if ((railed.get(w.id)?.railed ?? 0) > 0) return false;
        // no rail: then the ground must go on beside it all along
        const f = frames(w.pts);
        const n = w.pts.length - 1;
        for (let i = 1; i < n; i += 2)
          for (const s of [-1, 1]) {
            const half = (w.w[0] + (w.w[1] - w.w[0]) * (i / n)) / 2;
            const p = w.pts[i];
            const q: [number, number, number] = [p[0] + f[i].side[0] * s * (half + 0.5), p[1], p[2] + f[i].side[2] * s * (half + 0.5)];
            // beside it the ground goes on, or a trunk or cap stands there (a wall, no drop)
            if (!covered(q, w.id) && clearOf([q], 0, []) >= 0) return true;
          }
        return false;
      })
      .map((w) => w.id);
  };
  test("none is bare", { timeout: 600_000 }, async () => {
    const { Grow } = await import("../src/laby/mesh");
    const { Leaves } = await import("../src/laby/leaves");
    const { roads, hourWays, RAILED } = await import("../src/laby/roads");
    roads(new Grow(), new Grow(62), new Leaves());
    const kept = new Map(RAILED);
    hourWays(new Grow(), null);
    for (const [k, v] of kept) if (!RAILED.has(k)) RAILED.set(k, v);
    expect(await bare(RAILED)).toEqual([]);
  });
  test("fails when the rails of a high bridge are left out", { timeout: 600_000 }, async () => {
    const { RAILED } = await import("../src/laby/roads");
    const w = WAYS.find((x) => x.form === "span" && x.long > 20 && x.pts[x.pts.length >> 1][1] > 60 && (RAILED.get(x.id)?.railed ?? 0) > 0)!;
    const without = new Map(RAILED);
    without.delete(w.id);
    expect(await bare(without)).toContain(w.id);
  });
});

describe("no rail lies across a street", () => {
  /** Rail pieces (thin tubes of three sides) with two or more points over the walked middle half of a street. */
  const lying = async (edit?: (line: [number, number, number][]) => [number, number, number][]) => {
    const { Grow } = await import("../src/laby/mesh");
    const { Leaves } = await import("../src/laby/leaves");
    const { roads } = await import("../src/laby/roads");
    const cells = new Map<string, [number, number, number, number, number][]>();
    for (const w of WAYS) {
      if (w.hours !== "always") continue;
      const n = w.pts.length - 1;
      for (let i = 0; i < n; i++)
        for (let k = 0; k < 6; k++) {
          const [a, b, t] = [w.pts[i], w.pts[i + 1], k / 6];
          const q = [0, 1, 2].map((j) => a[j] + (b[j] - a[j]) * t);
          const key = `${Math.floor(q[0] / 4)},${Math.floor(q[2] / 4)}`;
          cells.set(key, [...(cells.get(key) ?? []), [q[0], q[1], q[2], (w.w[0] + (w.w[1] - w.w[0]) * ((i + t) / n)) / 4, w.id]]);
        }
    }
    // of each street the spot nearest to the point, seen from above: is it within the middle half, and at its feet
    const over = (p: readonly number[]) => {
      const near = new Map<number, { d: number; up: number; r: number }>();
      for (let i = -1; i < 2; i++)
        for (let j = -1; j < 2; j++)
          for (const [x, y, z, r, id] of cells.get(`${Math.floor(p[0] / 4) + i},${Math.floor(p[2] / 4) + j}`) ?? []) {
            const d = Math.hypot(p[0] - x, p[2] - z);
            const was = near.get(id);
            if (!was || d < was.d) near.set(id, { d, up: p[1] - y, r });
          }
      for (const [id, { d, up, r }] of near) if (d < r && up > -0.02 && up < 1.1) return id;
      return -1;
    };
    const fine = new Grow(62);
    let pieces = 0;
    const found: string[] = [];
    const tube = fine.tube.bind(fine);
    fine.tube = ((line: [number, number, number][], r: unknown, sides: number, look: { kind: string }, ...rest: unknown[]) => {
      if (sides === 3 && look.kind === "wood") {
        pieces++;
        const l = edit ? edit(line) : line;
        if (l.filter((p) => over(p) >= 0).length > 1) found.push(`${l.length} ${l[l.length >> 1].map((v) => v.toFixed(1)).join(",")} ${l.map((p) => over(p)).join(" ")}`);
      }
      return (tube as (...a: unknown[]) => unknown)(line, r, sides, look, ...rest);
    }) as typeof fine.tube;
    roads(new Grow(), fine, new Leaves());
    return { pieces, found };
  };
  test("none of them does", { timeout: 600_000 }, async () => {
    const { pieces, found } = await lying();
    expect(pieces).toBeGreaterThan(10_000);
    expect(found).toEqual([]);
  });
  test("one that does is found", { timeout: 600_000 }, async () => {
    // every rail moved two units to the side: some of them then lie on a street
    const { found } = await lying((line) => line.map(([x, y, z]) => [x + 2, y, z]));
    expect(found.length).toBeGreaterThan(20);
  });
});
