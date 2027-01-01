// The hollow limbs and roots of the Labyrinth: covered streets with knothole skylights in the crown, tunnels with a canal
// along the floor over the Underglow (hollow.ts, canals.ts, hollow-grown.ts).
import { describe, expect, it } from "vitest";
import { along, far, flat, sub, unit, type V3 } from "../src/laby/base";
import { CANAL_JOINTS, CANALS } from "../src/laby/canals";
import { uphill } from "../src/laby/checks";
import { flow } from "../src/laby/flow";
import { CUPS, RUNS } from "../src/laby/glim";
import { growPart, PARTS } from "../src/laby/grown";
import { canalAt, GUTTER, gutterAt, halfOf, type Hollow, HOLLOWS, inside, roomAt, wallAt } from "../src/laby/hollow";
import { hollows, shapeOf } from "../src/laby/hollow-grown";
import { HOMES } from "../src/laby/homes";
import { Leaves } from "../src/laby/leaves";
import { wayLength, walkAt, type Path, type Spot } from "../src/laby/life/paths";
import { Grow, Lamps } from "../src/laby/mesh";
import { WAYS, waysNear } from "../src/laby/net";
import { elderMost, ELDERS } from "../src/laby/plan";

const grown = (h: Hollow) => {
  const [g, fine, leaves, lamps] = [new Grow(), new Grow(62), new Leaves(), new Lamps()];
  hollows(g, fine, leaves, lamps, [h]);
  const tris: [V3, V3, V3][] = [];
  for (const c of g.chunks.values()) {
    const [p, idx] = [c.pos.done, c.idx.done];
    const at = (i: number): V3 => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
    for (let i = 0; i < idx.length; i += 3) tris.push([at(idx[i]), at(idx[i + 1]), at(idx[i + 2])]);
  }
  return { tris, lamps };
};
/** How far along a ray the first of these triangles is, seen from its front, its back or either. */
const hit = (tris: readonly [V3, V3, V3][], o: V3, d: V3, face: "front" | "back" | "any" = "any") => {
  let best = Infinity;
  for (const [a, b, c] of tris) {
    const [e1, e2] = [sub(b, a), sub(c, a)];
    const p: V3 = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
    const det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
    if (Math.abs(det) < 1e-9 || (face === "front" && det < 0) || (face === "back" && det > 0)) continue;
    const t = sub(o, a);
    const u = (t[0] * p[0] + t[1] * p[1] + t[2] * p[2]) / det;
    if (u < 0 || u > 1) continue;
    const q: V3 = [t[1] * e1[2] - t[2] * e1[1], t[2] * e1[0] - t[0] * e1[2], t[0] * e1[1] - t[1] * e1[0]];
    const v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det;
    if (v < 0 || u + v > 1) continue;
    const l = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
    if (l > 1e-3 && l < best) best = l;
  }
  return best;
};
/** A line with a point every `step`. */
const dense = (pts: readonly V3[], step: number): V3[] =>
  pts.flatMap((p, i) => {
    if (!i) return [p];
    const a = pts[i - 1];
    const n = Math.max(1, Math.ceil(far(a, p) / step));
    return Array.from({ length: n }, (_, k) => [0, 1, 2].map((q) => a[q] + ((p[q] - a[q]) * (k + 1)) / n) as V3);
  });
/** Where a point is in a hollow: how far along its street, to its side and over it. Nothing where it is not beside it at all. */
const locate = (h: Hollow, side = 0) => {
  const w = WAYS[h.way];
  const N = Math.round((h.to - h.from) / 0.2);
  const line = Array.from({ length: N + 1 }, (_, i) => {
    const d = h.from + ((h.to - h.from) * i) / N;
    const [m, x] = [inside(w, d, side, 0), inside(w, d, side + 1, 0)];
    return { d, m, sx: x[0] - m[0], sz: x[2] - m[2], half: halfOf(w, d) };
  });
  const [lo, hi] = [0, 1, 2].map((k) => [Math.min(...line.map((l) => l.m[k])), Math.max(...line.map((l) => l.m[k]))]).reduce<[V3, V3]>(([a, b], [x, y], k) => ((a[k] = x - 9), (b[k] = y + 9), [a, b]), [[0, 0, 0], [0, 0, 0]]);
  return (p: V3, about = 0) => {
    if (p[0] < lo[0] - about || p[0] > hi[0] + about || p[1] < lo[1] || p[1] > hi[1] || p[2] < lo[2] - about || p[2] > hi[2] + about) return null;
    let best = line[0];
    let bd = Infinity;
    for (let i = 0; i <= N; i += about ? 5 : 1) {
      const l = line[i];
      const d = (p[0] - l.m[0]) ** 2 + (p[2] - l.m[2]) ** 2;
      if (d < bd) [bd, best] = [d, l];
    }
    const [dx, dz] = [p[0] - best.m[0], p[2] - best.m[2]];
    const x = dx * best.sx + dz * best.sz;
    if (!about && Math.abs(dx * best.sz - dz * best.sx) > 0.25) return null;
    if (about && bd > about * about * 4) return null;
    return { d: best.d, x, y: p[1] - best.m[1], half: best.half };
  };
};
/** The walk along one street from end to end, as somebody walks it. */
const walk = (way: number, fwd: boolean): Path => {
  const long = wayLength(way);
  const w = WAYS[way];
  return { steps: [{ way, fwd }], at: new Float32Array([0, long]), long, from: fwd ? w.a : w.b, to: fwd ? w.b : w.a, r: 0 };
};
/** Those who would walk in a wall or in a canal, on every side of the street and both ways through. */
const inTheWood = (h: Hollow, room = (d: number, half: number) => roomAt(h.way, d, half)) => {
  const w = WAYS[h.way];
  const bad: string[] = [];
  for (let d = h.from; d <= h.to; d += 0.5) {
    const half = halfOf(w, d);
    for (const x of room(d, half)) {
      const side = Math.sign(x);
      const wet = h.canal?.side === side ? canalAt(h, half).edge : h.gutter?.side === side ? gutterAt(h, d) - GUTTER : Infinity;
      if (Math.abs(x) > Math.min(wallAt(h, half, side, d) - 0.5, wet - 0.25)) bad.push(`${h.id} at ${d}: ${x.toFixed(1)}`);
    }
  }
  return bad;
};

describe("hollow limbs and roots", () => {
  it("are whole stretches of the crown's streets and of the great roots, several of each", () => {
    expect(HOLLOWS.filter((h) => h.sort === "limb").length).toBeGreaterThanOrEqual(5);
    expect(HOLLOWS.filter((h) => h.canal).length).toBeGreaterThanOrEqual(5);
    for (const h of HOLLOWS) {
      const w = WAYS[h.way];
      expect(h.sort === "limb" ? w.on?.startsWith("limb") && w.form === "along" : w.kind === "root" && w.form === "root", h.id).toBe(true);
      expect(h.from > 1 && h.to < w.long - 1 && h.to - h.from >= 9, `${h.id} ${h.from} ${h.to} of ${w.long}`).toBe(true);
      expect(w.hours, h.id).toBe("always");
    }
  });
  it("keep the glim of their limb in a gutter along one wall, and no cup hangs into them", () => {
    const glim = RUNS.filter((r) => r.kind === "channel" || r.kind === "fall").map((r) => ({ id: r.id, pts: dense(r.pts, 0.3) }));
    /** what runs of glim lie in a hollow without being its gutter */
    const stray = (h: Hollow) => {
      const at = locate(h);
      const bad = new Set<string>();
      let own = 0;
      for (const r of glim)
        for (const p of r.pts) {
          const q = at(p);
          if (!q || q.y < -0.6 || q.y > h.high || Math.abs(q.x) > wallAt(h, q.half, Math.sign(q.x), q.d) + 0.4) continue;
          if (h.gutter?.side === Math.sign(q.x) && Math.abs(Math.abs(q.x) - gutterAt(h, q.d)) < 0.16 && q.y < 0.75) own++;
          else bad.add(r.id);
        }
      return { bad: [...bad], own };
    };
    const limbs = HOLLOWS.filter((h) => h.sort === "limb");
    expect(limbs.filter((h) => h.gutter).length).toBeGreaterThanOrEqual(3);
    for (const h of limbs) {
      const { bad, own } = stray(h);
      expect(bad, h.id).toEqual([]);
      expect(own > (h.to - h.from) * 2, h.id).toBe(!!h.gutter);
      for (let d = h.from; d <= h.to; d += 0.5) {
        const p = inside(WAYS[h.way], d, 0, 0);
        for (const c of CUPS) if (Math.abs(c.p[1] - p[1]) < 8) expect(flat(c.p, p), `${h.id} under ${c.id}`).toBeGreaterThan(c.r + halfOf(WAYS[h.way], d) + 0.8);
      }
    }
    // (the long street up limb 5, where a channel crosses the street under a cup)
    expect(stray({ id: "x", sort: "limb", way: 178, from: 10, to: 30, high: 4.4, floor: 0.1 }).bad.length).toBeGreaterThan(0);
  });
  it("leave the room inside empty: nothing the city draws stands in the way there", () => {
    const [g, lamps] = [new Grow(), new Lamps()];
    flow(g, lamps);
    // (what is still growing has its chunks open, what is grown has them as plain lists)
    const lists = (x: Grow | ReturnType<typeof growPart>["g"] | null) =>
      [...(x?.chunks.values() ?? [])].map((c) => (Array.isArray(c) ? c[1] : { pos: c.pos.done, idx: c.idx.done })).map(({ pos, idx }) => ({ pos, idx }));
    const parts = [...PARTS.flatMap((name) => { const b = growPart(name); return [{ name: name as string, of: lists(b.g) }, { name: `${name} fine`, of: lists(b.fine) }]; }), { name: "flow", of: lists(g) }];
    /** by part, how far along something is in the room between the floor and a person's head */
    const within = (h: Hollow, side = 0) => {
      const at = locate(h, side);
      const found = new Map<string, Set<number>>();
      for (const { name, of } of parts)
        for (const { pos: p, idx } of of) {
          const v = (i: number): V3 => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
          for (let i = 0; i < idx.length; i += 3) {
            const [x, y, z] = [v(idx[i]), v(idx[i + 1]), v(idx[i + 2])];
            if (!at(x, 9) && !at(y, 9) && !at(z, 9)) continue;
            const n = Math.min(16, Math.ceil(Math.max(far(x, y), far(y, z), far(z, x)) / 0.5));
            for (let j = 0; j <= n; j++)
              for (let k = 0; k <= n - j; k++) {
                const [s, t] = [j / n, k / n];
                const q = at([0, 1, 2].map((o) => x[o] * (1 - s - t) + y[o] * s + z[o] * t) as V3);
                if (!q || q.y > 1.8) continue;
                // the wood under it stays under its floor
                if (name === "ground" && Math.abs(q.x) < 2 && q.y > h.floor - 0.03) (found.get("the limb itself") ?? found.set("the limb itself", new Set()).get("the limb itself")!).add(Math.round(q.d));
                if (q.y < 0.55) continue;
                const [lo, hi] = roomAt(h.way, q.d, q.half);
                if (q.x > lo + 0.1 && q.x < hi - 0.1) (found.get(name) ?? found.set(name, new Set()).get(name)!).add(Math.round(q.d));
              }
          }
        }
      return [...found].map(([name, d]) => `${h.id} ${name} at ${[...d].sort((a, b) => a - b)}`);
    };
    expect(HOLLOWS.flatMap((h) => within(h))).toEqual([]);
    // (a room that lay to the side of its street would have the wall in it)
    expect(within(HOLLOWS[0], 3.5).length).toBeGreaterThan(0);
  });
  it("have a roof over the street, and the sky in every knothole", () => {
    for (const h of HOLLOWS) {
      const S = shapeOf(h);
      const { tris } = grown(h);
      const up = (p: V3, to: V3) => hit(tris, p, unit(sub(to, p)));
      for (const k of S.knots) {
        const [eye, hole] = [inside(S.w, h.from + k.s, 0, 1.6), S.at(k.s, k.a, 0.5)];
        expect(up(eye, hole), `${h.id} knothole at ${k.s.toFixed(1)}`).toBe(Infinity);
      }
      // and between them one is under wood, from the middle of the street and from its sides
      let open = 0;
      let all = 0;
      for (let s = 2; s < S.L - 2; s += 0.7) {
        if (S.knots.some((k) => Math.abs(k.s - s) < k.long + 0.9)) continue;
        for (const a of [0.5, 1.1, 1.57, 2.1, 2.7]) {
          all++;
          if (up(inside(S.w, h.from + s, 0, 1.6), S.at(s, a, 0.5)) === Infinity) open++;
        }
      }
      expect(all, h.id).toBeGreaterThan(4);
      expect(open, `${h.id}: rays that find no roof`).toBe(0);
    }
  });
  it("show bark outside and the wood's inside within, never the back of a sheet", () => {
    for (const h of HOLLOWS) {
      const S = shapeOf(h);
      const { tris } = grown(h);
      for (let s = 2.5; s < S.L - 2; s += 2.3)
        for (const a of [0.7, 1.2, 1.9, 2.4]) {
          if (S.knots.some((k) => Math.abs(k.s - s) < k.long + 1)) continue;
          const [wall, eye] = [S.at(s, a, 0.5), inside(S.w, h.from + s, 0, 1.6)];
          const out = unit(sub(wall, eye));
          const outer: V3 = [wall[0] + out[0] * 6, wall[1] + out[1] * 6, wall[2] + out[2] * 6];
          for (const [o, d] of [[eye, out], [outer, [-out[0], -out[1], -out[2]] as V3]] as const)
            expect(hit(tris, o, d, "front"), `${h.id} at ${s} angle ${a}`).toBeLessThanOrEqual(hit(tris, o, d, "back"));
        }
    }
  });
  it("leave the walkers room beside the wall and the water, whichever way they go", () => {
    for (const h of HOLLOWS) {
      expect(inTheWood(h)).toEqual([]);
      const w = WAYS[h.way];
      const out: Spot = { p: [0, 0, 0], dx: 0, dz: 1, way: h.way, half: 1 };
      for (const fwd of [true, false])
        for (const side of [-1, 1]) {
          const path = walk(h.way, fwd);
          let last: number | null = null;
          for (let d = 0.25; d <= path.long - 0.25; d += 0.5) {
            const p = [...walkAt(path, d, side, out).p] as V3;
            const own = fwd ? d : path.long - d;
            const m = along(w.pts, own);
            const x = ((p[0] - m.p[0]) * m.dir[2] - (p[2] - m.p[2]) * m.dir[0]) / Math.hypot(m.dir[0], m.dir[2]);
            const [lo, hi] = roomAt(h.way, own, halfOf(w, own));
            expect(x > lo - 0.05 && x < hi + 0.05, `${h.id} ${fwd} ${side} at ${own.toFixed(1)}: ${x.toFixed(2)} in ${lo.toFixed(2)}..${hi.toFixed(2)}`).toBe(true);
            // nobody jumps aside at the mouth
            if (last !== null) expect(Math.abs(last - x), `${h.id} step at ${own.toFixed(1)}`).toBeLessThan(0.165 * halfOf(w, own));
            last = x;
          }
        }
    }
    // (a street that kept its whole width would lead them through the wall)
    expect(HOLLOWS.every((h) => inTheWood(h, (_, half) => [-half + 0.42, half - 0.42]).length > 0)).toBe(true);
  });
  it("carry their water downhill, inside the tunnel, and let it fall into the still water clear of everything", () => {
    expect(uphill(CANALS)).toEqual([]);
    for (const h of HOLLOWS.filter((x) => x.canal)) {
      const w = WAYS[h.way];
      const mine = CANALS.filter((r) => r.on === h.id);
      expect(mine.map((r) => r.kind)).toEqual(["fall", "channel", "fall"]);
      for (const r of mine) expect(CANAL_JOINTS.has(r.from) && CANAL_JOINTS.has(r.to), r.id).toBe(true);
      const [spring, channel, falls] = mine;
      // it begins at the higher mouth
      expect(channel.pts[0][1]).toBeGreaterThan(channel.pts[channel.pts.length - 1][1]);
      expect(far(spring.pts[spring.pts.length - 1], channel.pts[0])).toBeLessThan(0.01);
      // and lies at most a hand and a half under the floor beside it
      for (const p of channel.pts) {
        let near = Infinity;
        for (let d = h.from - 1; d <= h.to + 1; d += 0.25) {
          const q = inside(w, d, 0, 0);
          if (flat(q, p) < near) near = flat(q, p);
        }
        expect(near, h.id).toBeLessThan(halfOf(w, h.from) * 1.1);
      }
      const foot = falls.pts[falls.pts.length - 1];
      expect(foot[1], h.id).toBeLessThan(0.3);
      for (const e of ELDERS) expect(Math.hypot(e.x - foot[0], e.z - foot[2]), `${h.id} falls on ${e.id}`).toBeGreaterThan(elderMost(e, 1) + 0.5);
      for (const x of HOMES) if (x.p[1] < 12) expect(flat(x.p, foot), `${h.id} falls on ${x.id}`).toBeGreaterThan(x.r + 1);
      for (const x of waysNear(foot[0], foot[2], 8)) for (const p of x.pts) if (x.id !== h.way && p[1] < falls.pts[0][1]) expect(flat(p, foot), `${h.id} falls on way ${x.id}`).toBeGreaterThan(Math.max(...x.w) / 2 + 0.3);
    }
  });
  it("are lit by company at night, all the way through", () => {
    for (const h of HOLLOWS) {
      const { lamps } = grown(h);
      const S = shapeOf(h);
      expect(lamps.all.every((l) => l.means === "company" && l.by === h.id)).toBe(true);
      for (let s = 0; s <= S.L; s += 1) expect(Math.min(...lamps.all.map((l) => far(l.p, inside(S.w, h.from + s, 0, 0.5)))), `${h.id} dark at ${s}`).toBeLessThan(7.5);
    }
  });
});
