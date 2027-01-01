/**
 * Labyrinth, the audit's check on trunks that end open. The lead's check counts tubes left open on purpose; a trunk drawn as a sheet is not counted there. This one
 * looks at what is drawn: wide open rings in the bark at the top of a tube that goes down, with no wood above them.
 */
import { describe, expect, test } from "vitest";
import { Grow, KIND } from "../src/laby/mesh";
import type { Leaves } from "../src/laby/leaves";
import { ground } from "../src/laby/ground";
import { anwe, elders } from "../src/laby/tree";

const T = { timeout: 1_800_000 };
const stub = new Proxy({ tufts: [], mirror: [] }, { get: (t: Record<string, unknown>, k: string) => (k in t ? t[k] : () => {}) }) as unknown as Leaves;
const WOODY = new Set([KIND.bark, KIND.anwe].map((k) => k * 12 + 4));

/** Open bark rings wider than 0.8 that end a tube going down, with nothing woody above: where a trunk is cut off. */
export const openTops = (g: Grow) => {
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

describe("AUDIT-17: no trunk ends open or cut off flat", () => {
  test("Anwe, the Elders and the forest beyond the rim end in no open ring wider than 0.8 (closed r18 with rules d61a1f33a: trunks taper into leader and limbs)", T, () => {
    const list = (make: (g: Grow, l: Leaves) => void) => {
      const g = new Grow();
      make(g, stub);
      return openTops(g).map((o) => `r${o.r.toFixed(1)} at ${o.at.map((v) => v.toFixed(0))}`);
    };
    const all = [...list(ground), ...list(anwe), ...list(elders)];
    console.log(`AUDIT-17: ${all.length} open trunk tops: ${all.slice(0, 6).join(" | ")}`);
    expect(all).toEqual([]);
  });
  test("the check sees a standing trunk left open at its top, and not one that is rounded off", T, () => {
    const [open, round] = [new Grow(), new Grow()];
    open.tube([[0, 0, 0], [0, 10, 0], [0, 20, 0]], 3, 12, { kind: "bark", col: [0.5, 0.4, 0.3] }, { round: false });
    round.tube([[0, 0, 0], [0, 10, 0], [0, 20, 0]], 3, 12, { kind: "bark", col: [0.5, 0.4, 0.3] });
    expect(openTops(open).length).toBe(1);
    expect(openTops(round).length).toBe(0);
  });
});
