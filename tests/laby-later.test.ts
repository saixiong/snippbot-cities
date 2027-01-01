/**
 * The page grows the fine parts after its first picture (world.ts, mesh.ts Grow.later): kept sheets must come out
 * exactly as if they had been made at once, each with the state it was asked in (whose it is, its own part, its fold).
 * Planted fault: a queue that keeps only the call, not that state, must be told apart.
 */
import { describe, expect, it } from "vitest";
import { decks } from "../src/laby/decks";
import { homes } from "../src/laby/dwell";
import { Leaves } from "../src/laby/leaves";
import { Grow, Lamps } from "../src/laby/mesh";
import { places } from "../src/laby/places";
import { hourWays, roads } from "../src/laby/roads";
import { vines } from "../src/laby/vines";
import { supper } from "../src/laby/green/supper";
import { market } from "../src/laby/life/market";

type Mode = "now" | "later" | "fault";
const build = (mode: Mode) => {
  const [g, fine, hours] = [new Grow(), new Grow(62), new Grow(125)];
  const [leaves, lamps] = [new Leaves(), new Lamps()];
  for (const x of [fine, hours]) {
    if (mode === "later") x.later = [];
    if (mode === "fault") {
      // the faulty version: the call is kept, but not whose it is or its fold
      const q: (() => void)[] = [];
      const now = (x as unknown as { sheetNow: Grow["sheet"] }).sheetNow.bind(x);
      x.sheet = (nu, nv, at, s) => (q.push(() => now(nu, nv, at, s)), x);
      x.grow = () => (q.splice(0).forEach((f) => f()), true);
    }
  }
  roads(g, fine, leaves);
  hourWays(hours, lamps);
  vines(g, fine, leaves);
  homes(g, fine, leaves, lamps);
  decks(g, fine, leaves, lamps);
  supper(g, fine, leaves, lamps);
  market(g, fine, leaves, lamps);
  places(g, fine, leaves, lamps);
  for (const x of [fine, hours]) x.grow();
  const out: Record<string, number[]> = {};
  for (const [name, x] of [["fine", fine], ["hours", hours]] as const)
    for (const [k, c] of x.chunks) {
      const tag = Array.from(c.tag.done);
      const fold = Array.from(c.fold.done);
      out[`${name} ${k}`] = [c.pos.done.length, ...Array.from(c.pos.done.slice(0, 600)), ...tag.slice(0, 600), ...fold.slice(0, 600), tag.reduce((a, b) => a + b, 0), fold.reduce((a, b) => a + b, 0)];
    }
  return out;
};
const differ = (a: Record<string, number[]>, b: Record<string, number[]>) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
};

describe("the fine parts grown after the first picture", () => {
  const now = build("now");
  it("come out exactly as when made at once", () => {
    expect(Object.keys(now).length).toBeGreaterThan(10);
    expect(differ(now, build("later"))).toEqual([]);
  });
  it("planted fault: a queue that forgets whose a sheet is and its fold is told apart", () => {
    expect(differ(now, build("fault")).length).toBeGreaterThan(0);
  });
});
