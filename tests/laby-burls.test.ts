// Where a channel begins, ends or turns it ends in something: a burl's bowl, water, or the next channel. Never in a square cut
// (31 Dec 2026: 61 falls came down on the end of a plank, or began at one).
import { describe, expect, it } from "vitest";
import { turnGap, type V3 } from "../src/laby/base";
import { between, burlsOf, fillAt, offRim, rimAt, troughHalf, widthOf, type Burl } from "../src/laby/burls";
import { CUPS, JOINTS, RUNS, type Run } from "../src/laby/glim";
import { WAYS } from "../src/laby/net";
import { POOLS, SPILL } from "../src/laby/spill";

const BURLS = burlsOf();
const level = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const channels = RUNS.filter((r) => r.kind === "channel");
/** What a channel's end at this joint runs into, if anything. */
const meets = (r: Run, id: string, burls: ReadonlyMap<string, Burl>): string | null => {
  const p = JOINTS.get(id)!.p;
  if (burls.has(id)) return "a burl";
  if (p[1] < 1) return "the dark water";
  if (["bowl", "heart"].includes(id) || CUPS.some((c) => c.id === id || level(c.p, p) < c.r)) return "a basin of the Tree";
  if (/^w-spill/.test(id) && (POOLS.some((q) => Math.hypot(SPILL.x + q.x - p[0], SPILL.z + q.z - p[2]) < q.r + 1) || id === "w-spill-lip")) return "a pool of the Spill, or over its edge";
  const lie = (q: Run) => {
    const pts = q.from === id ? q.pts : [...q.pts].reverse();
    const e = pts.find((x) => level(x, p) > 1) ?? pts[pts.length - 1];
    return Math.abs(e[1] - p[1]) > 1.6 * level(e, p) ? null : Math.atan2(e[0] - p[0], e[2] - p[2]);
  };
  const mine = lie(r);
  // (one that goes straight down the bark goes on in one that does as well)
  return channels.some((q) => q !== r && (q.from === id || q.to === id) && (mine === null ? lie(q) === null : lie(q) !== null && Math.abs(turnGap(mine, lie(q)!)) > 2)) ? "the next channel" : null;
};
const square = (burls: ReadonlyMap<string, Burl>) => channels.flatMap((r) => [r.from, r.to].filter((id) => !meets(r, id, burls)).map((id) => `${r.id} at ${id}`));

describe("the ends of the channels", () => {
  const all = new Map(BURLS.map((b) => [b.id, b]));
  it("none ends in a square cut", () => {
    expect(channels.length).toBeGreaterThan(600);
    expect(square(all)).toEqual([]);
    // the check finds them: without the burls every bough begins and ends in one
    const without = square(new Map());
    expect(without.length).toBeGreaterThan(61);
    expect(without.join()).toContain("barter-tip");
    expect(square(new Map([...all].filter(([id]) => id !== "w-supper-head")))).toEqual(["w-supper-head>w-supper-tip at w-supper-head"]);
  });
  it("a groove ends inside the rim of its burl, and what runs in it goes down into the bowl's water", () => {
    let n = 0;
    for (const r of channels) {
      const [a, b] = [all.get(r.from), all.get(r.to)];
      const { groove, runs } = between(r, a, b);
      for (const [x, g, q] of [[a, groove[0], runs[0]], [b, groove[groove.length - 1], runs[runs.length - 1]]] as const) {
        if (!x?.gaps.some((y) => y.run === r.id)) continue;
        n++;
        expect(level(g, x.p), r.id).toBeLessThan(x.r);
        expect(level(g, x.p), r.id).toBeGreaterThan(x.r * 0.6);
        expect(q[1] - x.p[1], r.id).toBeLessThanOrEqual(0.001);
        expect(level(q, x.p), r.id).toBeLessThan(x.r * 0.75);
      }
      expect(groove.length, r.id).toBeGreaterThan(1);
      for (let i = 1; i < runs.length; i++) expect(Math.hypot(...runs[i].map((v, k) => v - runs[i - 1][k])), r.id).toBeLessThan(40);
    }
    expect(n).toBeGreaterThan(300);
  });
  it("the rim stands over the water all round, but where a channel runs through it and where it spills over", () => {
    for (const b of BURLS)
      for (let k = 0; k < 48; k++) {
        const a = (k / 48) * Math.PI * 2;
        const gap = b.gaps.find((g) => Math.abs(turnGap(a, g.turn)) < Math.asin(Math.min(0.95, g.half / b.r)) * 1.3);
        const spout = b.spouts.some((s) => Math.abs(turnGap(a, s)) < 0.6);
        if (!gap && !spout) expect(rimAt(b, a), b.id).toBeGreaterThan(0.1);
        if (gap && Math.abs(turnGap(a, gap.turn)) < 0.05) expect(rimAt(b, a), b.id).toBeLessThanOrEqual(gap.y - 0.119);
        expect(fillAt(b, a), b.id).toBeGreaterThan(b.r * 0.6);
        expect(fillAt(b, a), b.id).toBeLessThan(b.r * 1.5);
      }
  });
  it("what falls on leaves by the spout, never back through the bowl, and comes down where it did", () => {
    const falls = RUNS.filter((r) => r.kind === "fall" && all.has(r.from));
    expect(falls.length).toBeGreaterThan(30);
    for (const r of falls) {
      const b = all.get(r.from)!;
      const pts = offRim(r.pts, b, RUNS.filter((q) => q.kind === "fall" && q.from === r.from).indexOf(r));
      for (const p of pts.slice(2)) if (b.p[1] - p[1] < b.r) expect(level(p, b.p), `${r.id} ${p}`).toBeGreaterThan(b.r);
      const [e, f] = [pts[pts.length - 1], r.pts[r.pts.length - 1]];
      if (b.p[1] - f[1] > 14) expect(Math.hypot(...e.map((v, k) => v - f[k])), r.id).toBeLessThan(0.01);
      for (let i = 1; i < pts.length; i++) expect(pts[i][1], r.id).toBeLessThan(pts[i - 1][1] + 0.001);
    }
  });
  it("the bowl on a cap stands beside its streets", () => {
    const on = BURLS.filter((b) => /-basin$/.test(b.id) && b.r > 2);
    expect(on.length).toBe(7);
    const hits = on.flatMap((b) => WAYS.filter((w) => w.pts.some((p, i) => {
      if (!i) return false;
      const o = w.pts[i - 1];
      for (let k = 0; k <= 8; k++) {
        const q = o.map((v, j) => v + ((p[j] - v) * k) / 8) as V3;
        if (Math.abs(q[1] - b.p[1]) < 2 && level(q, b.p) < b.r * 1.1 + Math.max(...w.w) / 2) return true;
      }
      return false;
    })).map((w) => `${b.id} on way ${w.id}`));
    expect(hits).toEqual([]);
  });
  it("is as wide as what runs into it", () => {
    for (const r of channels) for (const b of [all.get(r.from), all.get(r.to)]) if (b) expect(b.r, r.id).toBeGreaterThan(troughHalf(widthOf(r)) * 1.2);
  });
});
