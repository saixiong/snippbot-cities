/**
 * Labyrinth: the rails round decks, terraces and places are grown like the streets' rails (lane rules, FINISH line 2),
 * and every deck and terrace has one on its open side. Each check is paired with a planted fault it must catch.
 */
import { afterEach, describe, expect, test } from "vitest";
import type { V3 } from "../src/laby/base";
import { DECKS, decks } from "../src/laby/decks";
import { homes, rail, RAIL_FAULT, RAILS } from "../src/laby/dwell";
import { HOMES } from "../src/laby/homes";
import { Leaves } from "../src/laby/leaves";
import { Grow, Lamps } from "../src/laby/mesh";
import { places } from "../src/laby/places";

const T = { timeout: 600_000 };
afterEach(() => {
  RAIL_FAULT.posts = false;
});

/** Draw what has rails, once: homes (terraces, balconies), decks, places. */
let drawn = false;
const drawAll = () => {
  if (drawn) return;
  drawn = true;
  const [g, fine, leaves, lamps] = [new Grow(), new Grow(62), new Leaves(), new Lamps()];
  homes(g, fine, leaves, lamps);
  decks(g, fine, leaves, lamps);
  places(g, fine, leaves, lamps);
};
const turnIn = (t: number, from: number, to: number) => {
  const [a, b] = from < to ? [from, to] : [to, from];
  const k = Math.ceil((a - t) / (Math.PI * 2));
  return t + k * Math.PI * 2 <= b;
};
/** Decks and terraces with no rail round their open side. */
const unrailed = (rails: typeof RAILS) => {
  const bad: string[] = [];
  for (const d of DECKS) {
    const ok = rails.some((r) => Math.hypot(r.m[0] - d.p[0], r.m[2] - d.p[2]) < 0.3 && Math.abs(r.m[1] - d.p[1]) < 0.3 && [-1.4, 0, 1.4].every((x) => turnIn(d.turn + x, r.from, r.to)));
    if (!ok) bad.push(d.id);
  }
  for (const h of HOMES) {
    const top = h.floors.find((f) => f.use === "terrace");
    if (!top) continue;
    const ok = rails.some((r) => Math.hypot(r.m[0] - top.m[0], r.m[2] - top.m[1]) < 0.5 && Math.abs(r.m[1] - top.y) < 0.15 * h.r + 0.6 && Math.abs(r.to - r.from) > 6);
    if (!ok) bad.push(`${h.id}/terrace`);
  }
  return bad;
};

describe("decks and terraces are railed", () => {
  test("every deck has a rail round its open side, every terrace one all round", T, () => {
    drawAll();
    expect(DECKS.length).toBeGreaterThan(10);
    expect(HOMES.filter((h) => h.floors.some((f) => f.use === "terrace")).length).toBeGreaterThan(10);
    expect(unrailed(RAILS)).toEqual([]);
  });
  test("planted fault: a deck's rail and a terrace's rail left out are found", T, () => {
    drawAll();
    const d = DECKS[3];
    const h = HOMES.find((x) => x.floors.some((f) => f.use === "terrace"))!;
    const top = h.floors.find((f) => f.use === "terrace")!;
    const without = RAILS.filter((r) => !(Math.hypot(r.m[0] - d.p[0], r.m[2] - d.p[2]) < 0.3) && !(Math.hypot(r.m[0] - top.m[0], r.m[2] - top.m[1]) < 0.5));
    expect(unrailed(without)).toEqual(expect.arrayContaining([d.id, `${h.id}/terrace`]));
  });
});

/** What a rail draws that is not grown: straight posts standing up, or bars that do not rise from and return to the edge. */
const sawn = () => {
  const fine = new Grow(62);
  fine.capture = [];
  const m: V3 = [0, 10, 0];
  rail(fine, m, () => 3, -1.5, 1.5, [0.5, 0.4, 0.3]);
  RAILS.pop();
  const bad: string[] = [];
  for (const t of fine.capture) {
    const [a, b] = [t.pts[0], t.pts[t.pts.length - 1]];
    const flat = Math.hypot(b[0] - a[0], b[2] - a[2]);
    // a post: straight and standing
    if (t.pts.length <= 2 && flat < 0.2 && Math.abs(b[1] - a[1]) > 0.3) bad.push("post");
    // an arch rises from the edge and goes back into it; the handrail runs along the tops of the arches
    const ends = Math.max(a[1], b[1]) - m[1];
    const peak = Math.max(...t.pts.map((p) => p[1])) - m[1];
    const hand = t.pts.every((p) => Math.abs(p[1] - m[1] - 0.6) < 0.1);
    if (!hand && !(ends < 0.05 && peak > 0.4)) bad.push("bar");
  }
  return bad;
};
describe("rails are grown", () => {
  test("a rail is arches of twig with a tendril along their tops: no post, no sawn bar", T, () => {
    expect(sawn()).toEqual([]);
  });
  test("planted fault: the old rail of posts and bars is found", T, () => {
    RAIL_FAULT.posts = true;
    expect(sawn().length).toBeGreaterThan(5);
  });
});
