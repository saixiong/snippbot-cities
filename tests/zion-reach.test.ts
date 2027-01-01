/**
 * Section 18.4: every home can be reached on foot from the central market (the skin Old Vermeil), at high tide as well
 * as low, by at least one open route. A place is open at an hour if the fog's top stands no higher than one unit over it
 * (MIDNIGHT is the highest tide, NOON the lowest). Shown to fail when the market's gangways are taken away.
 */
import { describe, expect, it } from "vitest";
import { HOMES } from "../src/zion/homes";
import { MIDNIGHT, NOON } from "../src/zion/stone";
import { ROCKS } from "../src/zion/plan";
import { footing, groundUnder, WALKS, type Walk } from "../src/zion/ways";

/** Which terrace or skin a point at a walk's end is on. */
const nodeAt = (p: readonly number[]): string | null => groundUnder([p[0], p[1] + 0.3, p[2]], 1.6, 0.6)?.on ?? null;
/**
 * A walk is open where its points stand no more than 1 under the fog's top, in runs: each open run is a place of its
 * own, joined to the ground at an end of the walk only if the run reaches that end. A home on a walk is reached through
 * the run its sill is on.
 */
const unreached = (walks: readonly Walk[], tide: number) => {
  const open = (y: number) => y >= tide - 1;
  const links = new Map<string, Set<string>>();
  const join = (a: string, b: string) => {
    for (const [p, q] of [[a, b], [b, a]]) links.set(p, (links.get(p) ?? new Set()).add(q));
  };
  const runOf = new Map<string, number[]>();
  for (const w of walks) {
    // the run each point is in (-1: under the fog)
    let run = -1;
    const runs = w.pts.map((p, i) => (open(p[1]) ? (i === 0 || !open(w.pts[i - 1][1]) ? ++run : run) : -1));
    runOf.set(w.id, runs);
    const last = w.pts.length - 1;
    [0, last].forEach((i, end) => {
      if (runs[i] < 0) return;
      // the ground at each end: as the walk was built, else whatever terrace or skin is under the end
      const n = w.on?.[end] ?? nodeAt(w.pts[i]);
      if (n) join(`${w.id}#${runs[i]}`, n);
    });
  }
  const start = "skin vermeil";
  const seen = new Set([start]);
  const todo = [start];
  while (todo.length) for (const n of links.get(todo.pop()!) ?? []) if (!seen.has(n)) seen.add(n), todo.push(n);
  const byId = new Map(walks.map((w) => [w.id, w]));
  return HOMES.filter((h) => {
    const f = footing(h.sill, 1.2, 0.8);
    if (!f || !open(f.y)) return true;
    const w = byId.get(f.on);
    if (!w) return !seen.has(f.on);
    // the walk's point nearest the sill, and its run
    let k = 0;
    w.pts.forEach((p, i) => {
      if (Math.hypot(p[0] - h.sill[0], p[2] - h.sill[2]) < Math.hypot(w.pts[k][0] - h.sill[0], w.pts[k][2] - h.sill[2])) k = i;
    });
    const r = runOf.get(w.id)![k];
    return r < 0 || !seen.has(`${w.id}#${r}`);
  }).map((h) => h.id);
};

describe("zionnel on foot", () => {
  it("reaches every home from the market at low and at high tide", () => {
    expect(unreached(WALKS, NOON)).toEqual([]);
    expect(unreached(WALKS, MIDNIGHT)).toEqual([]);
  });
  it("fails when the market's gangways are taken away", () => {
    const cut = WALKS.filter((w) => !(w.kind === "gangway" && w.ends[1] === "skin vermeil"));
    expect(unreached(cut, NOON).length).toBeGreaterThan(HOMES.length / 2);
    void ROCKS;
  });
});
