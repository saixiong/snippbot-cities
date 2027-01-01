/**
 * Labyrinth: no trunk ends open or cut flat (lane rules, stage 3; audit #17; the user: "Never: stumps"). Every check
 * is paired with a planted fault it must catch.
 */
import { afterEach, describe, expect, test } from "vitest";
import { far, type V3 } from "../src/laby/base";
import { allTops, closing, elderTop, FAULT, forgetTops, topOf } from "../src/laby/green/tops";
import { ground } from "../src/laby/ground";
import type { Leaves } from "../src/laby/leaves";
import { Grow, KIND } from "../src/laby/mesh";
import { ELDER, ELDERS, elderMid, elderMost, elderR, trunkAt } from "../src/laby/plan";
import { WAYS } from "../src/laby/net";
import { inTheWay } from "../src/laby/street";
import { anwe, elder, elders } from "../src/laby/tree";

const T = { timeout: 1_800_000 };
const stub = new Proxy({ tufts: [], mirror: [] }, { get: (t: Record<string, unknown>, k: string) => (k in t ? t[k] : () => {}) }) as unknown as Leaves;
const WOODY = new Set([KIND.bark, KIND.anwe].map((k) => k * 12 + 4));

afterEach(() => {
  FAULT.open = false;
  FAULT.loose = false;
  FAULT.heavy = false;
  FAULT.sawn = false;
  forgetTops();
});

/**
 * Open bark rings wider than 0.8 that end a tube going down, with nothing woody above: where a trunk is cut off. The
 * same rule as the audit's AUDIT-17 (tests/laby-audit-tops.test.ts on its branch), so that both agree.
 */
const openTops = (g: Grow) => {
  const ids = new Map<string, number>();
  const pos: number[][] = [];
  const id = (x: number, y: number, z: number) => {
    const k = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
    let i = ids.get(k);
    if (i === undefined) (i = pos.length), ids.set(k, i), pos.push([x, y, z]);
    return i;
  };
  const edges = new Map<number, number>();
  const nb = new Map<number, Set<number>>();
  for (const c of g.chunks.values()) {
    const [P, I] = [c.pos.a, c.idx.a];
    for (let t = 0; t < c.idx.n; t += 3) {
      if (!WOODY.has(c.col.a[I[t] * 4 + 3])) continue;
      const v = [0, 1, 2].map((j) => id(P[I[t + j] * 3], P[I[t + j] * 3 + 1], P[I[t + j] * 3 + 2]));
      for (let j = 0; j < 3; j++) {
        const [a, b] = [v[j], v[(j + 1) % 3]];
        if (a === b) continue;
        const k = Math.min(a, b) * 2 ** 24 + Math.max(a, b);
        edges.set(k, (edges.get(k) ?? 0) + 1);
        for (const [p, q] of [[a, b], [b, a]]) {
          let s = nb.get(p);
          if (!s) nb.set(p, (s = new Set()));
          s.add(q);
        }
      }
    }
  }
  const open = new Map<number, number[]>();
  for (const [k, n] of edges)
    if (n === 1) {
      const [a, b] = [Math.floor(k / 2 ** 24), k % 2 ** 24];
      for (const [p, q] of [[a, b], [b, a]]) open.set(p, [...(open.get(p) ?? []), q]);
    }
  const seen = new Set<number>();
  const out: { at: number[]; r: number }[] = [];
  for (const s of open.keys()) {
    if (seen.has(s)) continue;
    const loop: number[] = [];
    const todo = [s];
    seen.add(s);
    while (todo.length) {
      const x = todo.pop()!;
      loop.push(x);
      for (const y of open.get(x) ?? []) if (!seen.has(y)) seen.add(y), todo.push(y);
    }
    if (loop.length < 6) continue;
    const m = [0, 1, 2].map((k) => loop.reduce((a, i) => a + pos[i][k], 0) / loop.length);
    const r = loop.reduce((a, i) => a + Math.hypot(pos[i][0] - m[0], pos[i][2] - m[2]), 0) / loop.length;
    if (r < 0.8 || Math.max(...loop.map((i) => Math.abs(pos[i][1] - m[1]))) > r * 0.5) continue;
    const inLoop = new Set(loop);
    let [below, above] = [0, 0];
    for (const i of loop) for (const j of nb.get(i) ?? []) if (!inLoop.has(j)) pos[j][1] < m[1] - 0.05 ? below++ : pos[j][1] > m[1] + 0.05 && above++;
    if (below <= above * 2) continue;
    if (pos.some((q) => q[1] > m[1] + 0.2 && q[1] < m[1] + 4 * r && Math.hypot(q[0] - m[0], q[2] - m[2]) < r * 0.6)) continue;
    out.push({ at: m, r });
  }
  return out;
};
const drawn = (make: (g: Grow, l: Leaves) => void) => {
  const g = new Grow();
  make(g, stub);
  return g;
};
const list = (g: Grow) => openTops(g).map((o) => `r${o.r.toFixed(1)} at ${o.at.map((v) => v.toFixed(0))}`);

/** A trunk's last ring: how wide it is, as drawn (the sheet's top row). */
const lastRing = (e: (typeof ELDERS)[number]) => {
  const t = topOf(e);
  let most = 0;
  for (let k = 0; k < 24; k++) most = Math.max(most, elderR(e, (k / 24) * Math.PI * 2, t.tip) * closing(e, t.tip));
  return most;
};

describe("every trunk ends as a living tree does", () => {
  test("no open ring wider than 0.8 at the top of any trunk: Anwe, the Elders, the forest beyond the rim", T, () => {
    expect([...list(drawn(ground)), ...list(drawn(anwe)), ...list(drawn(elders))]).toEqual([]);
    // and the trunk's last ring is a point, not a plate
    expect(ELDERS.filter((e) => lastRing(e) > 0.01).map((e) => e.id)).toEqual([]);
  });
  test("planted fault: trunks left open at the top are found, each Elder and Anwe's leader", T, () => {
    FAULT.open = true;
    forgetTops();
    expect(list(drawn(anwe)).length).toBeGreaterThan(0);
    // the open-ring rule sees an open trunk where no limb rises through it; the last ring sees every one
    expect(openTops(drawn(elders)).length).toBeGreaterThan(5);
    expect(ELDERS.filter((e) => lastRing(e) > 0.01).length).toBe(ELDERS.length);
  });
  test("each ends one of three ways, no two alike: forks into three to five limbs, grows into a neighbour, or a fig goes on up", T, () => {
    const tops = allTops();
    const ways = { fork: 0, lean: 0, fig: 0 };
    for (const { top } of tops) ways[top.way]++;
    expect(ways.fork).toBeGreaterThan(ELDERS.length * 0.4);
    expect(ways.lean).toBeGreaterThanOrEqual(10);
    expect(ways.fig).toBeGreaterThanOrEqual(20);
    // every fork carries its head on three to five limbs
    const limbs = (top: (typeof tops)[number]["top"]) => top.wood.filter((w) => w.from === (top.way === "fig" ? 0 : "trunk") && w.leaf).length;
    expect(tops.filter(({ top }) => top.way === "fork" && (limbs(top) < 3 || limbs(top) > 5)).map(({ e, top }) => `${e.id} ${limbs(top)}`)).toEqual([]);
    // a leaning one carries two of its own and grows into its neighbour; a fig's stem forks again
    expect(tops.filter(({ top }) => top.way === "lean" && (limbs(top) < 1 || !top.into)).map(({ e }) => e.id)).toEqual([]);
    expect(tops.filter(({ top }) => top.way === "fig" && limbs(top) < 2).map(({ e }) => e.id)).toEqual([]);
    // no two alike: the way, how many limbs, and where each limb ends from its trunk's top
    const sign = tops.map(({ e, top }) => {
      const head = elderMid(e, top.tip);
      return [top.way, top.wood.length, ...top.wood.map((w) => far(w.pts[w.pts.length - 1], head).toFixed(0))].join(" ");
    });
    expect(new Set(sign).size).toBe(sign.length);
  });
});

describe("every limb grows out of wood", () => {
  /** How far a point lies outside the wood it should grow out of (0 or less: inside). */
  const outside = () => {
    const bad: string[] = [];
    for (const { e, top } of allTops())
      top.wood.forEach((w, i) => {
        const p = w.pts[0];
        const m = elderMid(e, Math.min(p[1], top.tip));
        const trunk = elderMost(e, Math.max(0, Math.min(p[1], top.tip))) * closing(e, Math.min(p[1], top.tip));
        let gap: number;
        if (w.from === "trunk") gap = Math.hypot(p[0] - m[0], p[2] - m[2]) - trunk;
        else if (w.from === "fig") gap = Math.hypot(p[0] - m[0], p[2] - m[2]) - trunk - w.r(0) * 1.5;
        else {
          const parent = top.wood[w.from];
          gap = Math.min(...parent.pts.map((q, j) => far(p, q) - parent.r(j / (parent.pts.length - 1))));
        }
        if (gap > 0.05) bad.push(`${e.id}/${i} ${gap.toFixed(1)}`);
        // one that grows into a neighbour ends inside its trunk
        if (top.into && i === 0 && !w.leaf) {
          const o = ELDER[top.into];
          const q = w.pts[w.pts.length - 1];
          const n = elderMid(o, q[1]);
          if (Math.hypot(q[0] - n[0], q[2] - n[2]) + w.r(1) > elderMost(o, q[1]) * 1.02) bad.push(`${e.id} into ${o.id}`);
        }
      });
    return bad;
  };
  test("each limb starts inside its trunk or the limb it branches from; a graft ends inside its neighbour", T, () => {
    expect(outside()).toEqual([]);
  });
  test("planted fault: limbs that start in the air beside the trunk are found", T, () => {
    FAULT.loose = true;
    forgetTops();
    expect(outside().length).toBeGreaterThan(ELDERS.length);
  });
  test("every tube Anwe and the Elders grow starts in wood: a trunk, a limb, a bough or Anwe (or the ground)", T, () => {
    const g = new Grow();
    g.capture = [];
    anwe(g, stub);
    elders(g, stub);
    const tubes = g.capture;
    const inWood = (p: V3, self: number) => {
      if (p[1] < 0.5) return true;
      if (Math.hypot(p[0], p[2]) < trunkAt(Math.atan2(p[0], p[2]), Math.max(-8, Math.min(p[1], 300))) + 3) return true;
      for (const e of ELDERS) {
        if (Math.abs(e.x - p[0]) > 60 || Math.abs(e.z - p[2]) > 60) continue;
        const top = topOf(e);
        if (p[1] > top.tip) continue;
        const m = elderMid(e, p[1]);
        if (Math.hypot(p[0] - m[0], p[2] - m[2]) < elderMost(e, Math.max(0, p[1])) * closing(e, p[1]) + 1.2) return true;
      }
      return tubes.some((t, k) => k !== self && t.pts.some((q, j) => far(p, q) < t.r(j / Math.max(1, t.pts.length - 1)) + 0.6));
    };
    const tops = new Set(allTops().flatMap(({ top }) => top.wood.map((w) => w.pts)));
    const loose = tubes.map((t, k) => ({ t, k })).filter(({ t }) => tops.has(t.pts as V3[])).filter(({ t, k }) => !inWood(t.pts[0], k));
    expect(loose.map(({ t }) => t.pts[0].map((v) => v.toFixed(0)).join(","))).toEqual([]);
    expect(tops.size).toBeGreaterThan(ELDERS.length * 3);
  });
  /** An Elder's branches that end thick in the open, away from its trunk, the ground and the tops (checked above), and its clouds of leaves. */
  const grownOf = (e: (typeof ELDERS)[number]) => {
    const puffs: { p: V3; r: number }[] = [];
    const g = new Grow();
    g.capture = [];
    elder(g, new Proxy({ tufts: [], mirror: [], puff: (p: V3, r: number) => void puffs.push({ p, r }) }, { get: (t: Record<string, unknown>, k: string) => (k in t ? t[k] : () => {}) }) as unknown as Leaves, e);
    return { tubes: g.capture, puffs };
  };
  const sawn = () => {
    const bad: string[] = [];
    const tops = new Set(allTops().flatMap(({ top }) => top.wood.map((w) => w.pts)));
    for (const e of ELDERS)
      for (const t of grownOf(e).tubes) {
        const p = t.pts[t.pts.length - 1];
        if (t.r(1) < 0.4 || p[1] < 0.5 || tops.has(t.pts as V3[])) continue;
        const m = elderMid(e, p[1]);
        if (Math.hypot(p[0] - m[0], p[2] - m[2]) > elderMost(e, Math.max(0, p[1])) + 2.5) bad.push(`${e.id} ${p.map((v) => v.toFixed(0)).join(",")} r${t.r(1).toFixed(2)}`);
      }
    return bad;
  };
  test("no branch ends thick in the open", T, () => {
    expect(sawn()).toEqual([]);
  });
  test("planted fault: great limbs that stop at the edge of their leaves, as if sawn off, are found", T, () => {
    FAULT.sawn = true;
    expect(sawn().length).toBeGreaterThan(20);
  });
  test("a great limb's end and its twigs are in its leaves, and hang in nobody's way", T, () => {
    const [bare, hanging]: string[][] = [[], []];
    let n = 0;
    for (const e of ELDERS.filter((x) => x.h > 165)) {
      const { tubes, puffs } = grownOf(e);
      // (each begins as thick as this, by its number)
      const limbs = Array.from({ length: 3 + (e.n % 3) }, (_, k) => tubes.find((t) => Math.abs(t.r(0) - e.r * 0.42 * (1 + 0.1 * Math.sin(k))) < 1e-9)!);
      expect(limbs, e.id).not.toContain(undefined);
      for (const l of limbs) {
        n++;
        const end = l.pts[l.pts.length - 1];
        const cloud = puffs.reduce((a, b) => (far(b.p, end) / b.r < far(a.p, end) / a.r ? b : a));
        if (far(cloud.p, end) > cloud.r * 0.75) bare.push(`${e.id} ${end.map((v) => v.toFixed(0))}`);
        // what grows on from where its cloud is: its own last stretch, and twigs that begin there
        const from = l.pts.reduce((a, b) => (far(b, cloud.p) < far(a, cloud.p) ? b : a));
        const wood = [l.pts.slice(l.pts.indexOf(from) + 1), ...tubes.filter((t) => t !== l && far(t.pts[0], from) < 0.01).map((t) => t.pts.slice(1))];
        if (wood.some((pts) => pts.some((p) => inTheWay(p as V3, 0.3)))) hanging.push(`${e.id} ${end.map((v) => v.toFixed(0))}`);
      }
    }
    expect(n).toBeGreaterThan(50);
    expect(bare).toEqual([]);
    expect(hanging).toEqual([]);
  });
  /** Limbs of tops that hang where people walk (outside their own trunk). */
  const inStreets = (all: ReturnType<typeof allTops>) => {
    const bad: string[] = [];
    for (const { e, top } of all)
      top.wood.forEach((w, i) => {
        const n = w.pts.length - 1;
        w.pts.forEach((p, j) => {
          if (j / n < 0.15 || (top.into && i === 0 && !w.leaf && j / n > 0.9)) return;
          const m = elderMid(e, Math.min(p[1], top.tip));
          if (p[1] < top.tip && Math.hypot(p[0] - m[0], p[2] - m[2]) < elderMost(e, p[1]) * closing(e, p[1])) return;
          if (inTheWay(p, w.r(j / n))) bad.push(`${e.id}/${i}`);
        });
      });
    return [...new Set(bad)];
  };
  test("no limb of a top hangs where people walk", T, () => {
    expect(inStreets(allTops())).toEqual([]);
  });
  test("planted fault: a limb laid through a street is found", T, () => {
    const all = allTops();
    const e = ELDERS[3];
    const way = WAYS.find((w) => w.long > 20)!;
    const p = way.pts[Math.floor(way.pts.length / 2)];
    const fake = { e, top: { ...topOf(e), into: null, wood: [{ pts: [elderMid(e, topOf(e).neck), [p[0], p[1] + 1.2, p[2]] as V3, [p[0] + 9, p[1] + 1.5, p[2]] as V3], r: () => 0.5, from: "trunk" as const }] } };
    expect(inStreets([...all, fake])).toEqual([`${e.id}/0`]);
  });
});

describe("what the tops cost", () => {
  /** Triangles all the tops' wood adds (draw calls it adds: none, it goes into the same parts of the city). */
  const cost = () => {
    const g = new Grow();
    const c = { bark: [0.5, 0.4, 0.3] as [number, number, number], c0: [0, 0.5, 0] as [number, number, number], c1: [0, 0.4, 0] as [number, number, number], form: 0, bloom: [1, 1, 1] as [number, number, number] };
    for (const e of ELDERS) elderTop(g, stub, e, c);
    return g.triangles;
  };
  // measured 28 Dec (heavy --alone, 1920x1080, first view): lane 17.6 ms median of 4 waiting for the card, feat 18.1 of 3,
  // the same 664 draw calls; the page draws at 16.7 ms (a frame) in both. The frame is bound by draw calls, not
  // triangles, so this holds the triangles to what was measured.
  test("all tops together add at most 300 thousand triangles", T, () => {
    // 245 thousand on 28 Dec
    expect(cost()).toBeLessThan(300_000);
  });
  test("planted fault: tops drawn with four times the sides are caught", T, () => {
    FAULT.heavy = true;
    expect(cost()).toBeGreaterThan(300_000);
  });
});
