/**
 * Where one can walk: every street, lane, ramp, gate, road and court as one net of points, each on something solid. People,
 * mammoths and the check in `hold-walk.test.ts` all use this and nothing else, so nobody walks on air or through a wall.
 */
import { dice, mix, reach, type P3, type XZ } from "./base";
import { BASE, depth, edge, floorOf, from, polar, radial, SPOTS, WALL, at as inTier } from "./land";
import { GATES, INCLINES, LANDMARKS, LANES, LOTS, onRamp, onTrack, RAMP_LINES, RAMPS, ROADS, STREAMS, STREET, STREET_LINES, STREETS, toLine, type Lot } from "./plan";
import { BAKED } from "./ways.data";

export interface Node {
  id: number;
  p: P3;
  /** how much room there is from side to side */
  wide: number;
  tier: number;
  kind: "street" | "lane" | "ramp" | "stair" | "gate" | "road" | "court";
  to: { id: number; d: number }[];
}
// ── footbridges over the streams ─────────────────────────────────────
export interface Slab {
  x: number;
  z: number;
  y: number;
  /** the way one walks over it */
  yaw: number;
  wide: number;
}
const LONG = 1.75; // half of it
const crossing = (a: XZ, b: XZ, c: XZ, d: XZ): number | null => {
  const [r, s] = [[b[0] - a[0], b[1] - a[1]], [d[0] - c[0], d[1] - c[1]]];
  const n = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(n) < 1e-9) return null;
  const [t, u] = [((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / n, ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / n];
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
};
type Line = { tier: number; pts: XZ[]; wide: number; kind: Node["kind"] };
/** Round the castle, and from its three gates to its door. */
const COURT: Line[] = (() => {
  const ring: XZ[] = Array.from({ length: 121 }, (_, i) => radial(-180 + i * 3, 19.6));
  const out: Line[] = [{ tier: 3, pts: ring, wide: 3, kind: "court" }];
  const wide: XZ[] = Array.from({ length: 61 }, (_, i) => {
    const t = -90 + i * 3;
    return radial(t, edge(3, t) - WALL[3] - 2);
  });
  out.push({ tier: 3, pts: wide, wide: 2.6, kind: "court" });
  for (const g of GATES)
    if (g.tier === 3) out.push({ tier: 3, pts: [radial(g.turn, edge(3, g.turn) - WALL[3]), radial(g.turn, 19.6)], wide: 3, kind: "court" });
  for (const s of SPOTS) {
    if (s.tier !== 3 || !s.room) continue;
    const { turn, r } = polar(s.x, s.z);
    out.push({ tier: 3, pts: [radial(turn, 19.6), radial(turn, r)], wide: 2, kind: "court" });
    if (Math.abs(turn) < 100) out.push({ tier: 3, pts: [radial(turn, r), radial(turn, edge(3, turn) - WALL[3] - 2)], wide: 2, kind: "court" });
  }
  // To the great door.
  out.push({ tier: 3, pts: [radial(0, 19.6), radial(0, 15.6)], wide: 3.4, kind: "court" });
  return out;
})();
const LINES: Line[] = [
  ...STREETS.map((s, i): Line => ({ tier: s.tier, pts: STREET_LINES[i], wide: STREET[s.tier], kind: "street" })),
  ...LANES.map((l): Line => ({ tier: l.tier, pts: [inTier(l.tier, l.turn, l.from), inTier(l.tier, l.turn, l.to)], wide: l.wide, kind: "lane" })),
  ...COURT,
];
export const SLABS: readonly Slab[] = STREAMS.flatMap((s) => {
  const pts = s.pts.map((p): XZ => [p[0], p[2]]);
  const { tier } = from(...pts[3]);
  const out: Slab[] = [];
  for (const l of LINES) {
    if (l.tier !== tier) continue;
    for (let i = 0; i < l.pts.length - 1; i++)
      for (let j = 0; j < pts.length - 1; j++) {
        const t = crossing(l.pts[i], l.pts[i + 1], pts[j], pts[j + 1]);
        if (t === null) continue;
        const [x, z] = [mix(l.pts[i][0], l.pts[i + 1][0], t), mix(l.pts[i][1], l.pts[i + 1][1], t)];
        if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 2)) continue;
        // Straight across the water, whatever the street does.
        const flow = Math.atan2(pts[j + 1][0] - pts[j][0], pts[j + 1][1] - pts[j][1]);
        out.push({ x, z, y: floorOf(tier, x, z), yaw: flow + Math.PI / 2, wide: l.wide + 0.5 });
      }
  }
  return out;
});
/** How far a footbridge lifts one at a point, or null beside it. */
const lift = (x: number, z: number): number | null => {
  for (const s of SLABS) {
    const [dx, dz] = [x - s.x, z - s.z];
    const along = dx * Math.sin(s.yaw) + dz * Math.cos(s.yaw);
    const side = dx * Math.cos(s.yaw) - dz * Math.sin(s.yaw);
    if (Math.abs(along) > LONG || Math.abs(side) > s.wide / 2) continue;
    return 0.5 * (1 - (along / LONG) ** 2);
  }
  return null;
};
/** How high one stands out of doors at a point. */
export const stand = (x: number, z: number): number => {
  const w = from(x, z);
  if (w.tier < 0) return roadAt(x, z) ?? -99;
  // Under a wall at a gate: level with its terrace.
  if (w.off > depth(w.tier, w.turn)) return BASE[w.tier] + 0.06;
  const up = onRamp(x, z, 0.3);
  if (up !== null) return up;
  return floorOf(w.tier, x, z) + (lift(x, z) ?? 0);
};
const roadAt = (x: number, z: number): number | null => {
  let best: { d: number; y: number } | null = null;
  for (const r of ROADS)
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [a, b] = [r.pts[i], r.pts[i + 1]];
      const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz)));
      const d = Math.hypot(x - a[0] - dx * t, z - a[2] - dz * t);
      if (d < r.wide / 2 && (!best || d < best.d)) best = { d, y: mix(a[1], b[1], t) };
    }
  return best && best.y;
};
/** Is it free of houses, of what stands in the places, of low rails and of water? */
const free = (x: number, z: number, tier: number, r = 0.3): boolean => {
  if (LOTS.some((l) => l.tier === tier && Math.abs(l.x - x) < 9 && Math.abs(l.z - z) < 9 && reach(l, x, z) < r)) return false;
  if (LANDMARKS.some((l) => l.tier === tier && Math.hypot(l.x - x, l.z - z) < l.r * 1.3 + r)) return false;
  for (const q of INCLINES) {
    if (q.tier !== tier) continue;
    const [dx, dz] = [q.b[0] - q.a[0], q.b[2] - q.a[2]];
    const n = Math.hypot(dx, dz);
    const t = ((x - q.a[0]) * dx + (z - q.a[2]) * dz) / (n * n);
    const side = Math.abs((x - q.a[0]) * dz - (z - q.a[2]) * dx) / n;
    if (side > 3.2 + r || t * n < -3.4 || t > 1) continue;
    const y = onTrack(q, Math.max(0, t))[1] - 0.8;
    if (y - floorOf(tier, x, z) < 1.7) return false;
  }
  // At the top, where the wheel and the tank stand.
  for (const q of INCLINES) {
    if (q.tier + 1 !== tier) continue;
    const [px, pz] = radial(q.turn, edge(tier, q.turn) - 3.4);
    if (Math.hypot(px - x, pz - z) < 3.4) return false;
  }
  if (lift(x, z) === null) for (const s of STREAMS) if (toLine(s.pts.map((p): XZ => [p[0], p[2]]), x, z) < 1.05 + r) return false;
  return true;
};
export const NODES: Node[] = [];
/** The short ways from the foot of a ramp out to its street: for people, too narrow beside the columns for a loaded beast. */
export const FOOTS = new Set<number>();
const link = (a: Node, b: Node) => {
  if (a === b || a.to.some((t) => t.id === b.id)) return;
  const d = Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]);
  a.to.push({ id: b.id, d });
  b.to.push({ id: a.id, d });
};
const cells = new Map<string, Node[]>();
const cellOf = (x: number, z: number) => `${Math.floor(x / 4)},${Math.floor(z / 4)}`;
export const near = (x: number, z: number, r: number): Node[] => {
  const out: Node[] = [];
  for (let i = Math.floor((x - r) / 4); i <= Math.floor((x + r) / 4); i++)
    for (let j = Math.floor((z - r) / 4); j <= Math.floor((z + r) / 4); j++)
      for (const n of cells.get(`${i},${j}`) ?? []) if (Math.hypot(n.p[0] - x, n.p[2] - z) <= r) out.push(n);
  return out;
};
const put = (p: P3, wide: number, tier: number, kind: Node["kind"]): Node => {
  const n: Node = { id: NODES.length, p, wide, tier, kind, to: [] };
  NODES.push(n);
  const c = cellOf(p[0], p[2]);
  cells.set(c, [...(cells.get(c) ?? []), n]);
  return n;
};
/** Is the straight way between two points free all along? */
const through = (a: P3, b: P3, tier: number): boolean => {
  const n = Math.ceil(Math.hypot(a[0] - b[0], a[2] - b[2]) / 0.3);
  for (let i = 1; i < n; i++) if (!free(mix(a[0], b[0], i / n), mix(a[2], b[2], i / n), tier, 0.2)) return false;
  return true;
};
const roomAt = (x: number, z: number, tier: number, slack: number) => SPOTS.find((s) => s.room && s.tier === tier && Math.hypot(s.x - x, s.z - z) < s.room - slack);
(() => {
  /** Lays points along a line and links those that follow one another. */
  const lay = (l: Line, step = 1.25) => {
    let was: Node | null = null;
    for (let i = 0; i < l.pts.length - 1; i++) {
      const [a, b] = [l.pts[i], l.pts[i + 1]];
      const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
      for (let j = i ? 1 : 0; j <= n; j++) {
        const [x, z] = [mix(a[0], b[0], j / n), mix(a[1], b[1], j / n)];
        if (was && Math.hypot(was.p[0] - x, was.p[2] - z) < step * 0.8) continue;
        const w = from(x, z);
        const inWall = w.tier === l.tier && w.off > depth(l.tier, w.turn);
        if (w.tier !== l.tier || roomAt(x, z, l.tier, 0.3) || (!inWall && !free(x, z, l.tier))) {
          was = null;
          continue;
        }
        const q = put([x, stand(x, z), z], l.wide, l.tier, l.kind);
        if (was && through(was.p, q.p, l.tier)) link(was, q);
        was = q;
      }
    }
  };
  for (const l of LINES) lay(l);
  // Round each place, just inside its edge.
  for (const [s, r] of SPOTS.flatMap((o) => (o.room ? ([[o, o.room - 0.55], [o, o.room + 0.4]] as const) : []))) {
    const n = Math.round((r * 2 * Math.PI) / 1.25);
    const all = Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      const [x, z] = [s.x + Math.sin(a) * r, s.z + Math.cos(a) * r];
      const w = from(x, z);
      return w.tier === s.tier && w.off < depth(s.tier, w.turn) - 0.3 && w.off > 0.4 && free(x, z, s.tier) ? put([x, stand(x, z), z], 1.4, s.tier, "court") : null;
    });
    all.forEach((q, i) => {
      const o = all[(i + 1) % n];
      if (q && o && through(q.p, o.p, s.tier)) link(q, o);
    });
  }
  // What lies side by side is joined.
  for (const a of [...NODES])
    for (const b of near(a.p[0], a.p[2], 1.75))
      if (b.id > a.id && b.tier === a.tier && Math.abs(b.p[1] - a.p[1]) < 0.7 && through(a.p, b.p, a.tier)) link(a, b);
  const join = (a: Node, r: number, tier: number, many = 2) => {
    const all = near(a.p[0], a.p[2], r)
      .filter((b) => b !== a && b.tier === tier && b.kind !== "ramp" && b.kind !== "stair" && Math.abs(b.p[1] - a.p[1]) < 1.2)
      .sort((p, q) => Math.hypot(p.p[0] - a.p[0], p.p[2] - a.p[2]) - Math.hypot(q.p[0] - a.p[0], q.p[2] - a.p[2]));
    let n = 0;
    for (const b of all) if (n < many && through(a.p, b.p, tier)) (link(a, b), n++);
    return n;
  };
  // Ramps and stairs, and through the wall at their top.
  for (const r of RAMPS) {
    const line = RAMP_LINES.get(r.id)!;
    const gate = GATES.find((g) => g.by === r.id)!;
    let was: Node | null = null;
    let top: Node | null = null;
    // On a ramp a point every 1.25; on a stair one on the middle of every tread, as high as the tread is drawn
    // (`rock.ts` ramps: a tread from every second point of the line to the next but one, at the higher of the two).
    const spots: { p: P3; y: number }[] = [];
    if (r.kind === "stair")
      for (let i = 1; i < line.length - 1 && line[i].s < line[line.length - 1].s - 0.7; i += 2)
        spots.push({ p: line[i].p, y: Math.max(line[i - 1].p[1], line[i + 1].p[1]) });
    else
      for (let s = 0.4; s < line[line.length - 1].s - 0.7; s += 1.25) {
        const { p } = line[line.findIndex((q) => q.s >= s)];
        spots.push({ p, y: onRamp(p[0], p[2]) ?? p[1] });
      }
    for (const { p, y } of spots) {
      const q = put([p[0], y, p[2]], r.wide - 0.6, r.tier, r.kind);
      if (was) link(was, q);
      else {
        for (const o of [3, 5, 7]) if (join(q, o, r.tier, 3)) break;
        // And from its foot straight out to the street, past the columns on its side, so it is entered from its own street.
        const [fx, fz] = [line[0].p[0], line[0].p[2]];
        const mine = new Set<Node>();
        let f = put([fx, stand(fx, fz), fz], 2, r.tier, "lane");
        mine.add(f);
        FOOTS.add(f.id);
        link(f, q);
        for (let o = 0.35 + r.wide / 2 + 1.25; o < 0.35 + r.wide + 6; o += 1.25) {
          const [x, z] = inTier(r.tier, r.from, o);
          if (!free(x, z, r.tier) || !through(f.p, [x, 0, z], r.tier)) break;
          const g = put([x, stand(x, z), z], 2, r.tier, "lane");
          mine.add(g);
          FOOTS.add(g.id);
          link(f, g);
          f = g;
          const other = near(x, z, 2.2).filter((b) => !mine.has(b) && b.tier === r.tier && b.kind !== "ramp" && b.kind !== "stair" && Math.abs(b.p[1] - g.p[1]) < 1.2 && through(g.p, b.p, r.tier));
          if (other.length) {
            for (const b of other.slice(0, 2)) link(g, b);
            break;
          }
        }
      }
      was = q;
      if (!top || Math.abs(from(p[0], p[2]).turn - gate.turn) < Math.abs(from(top.p[0], top.p[2]).turn - gate.turn)) top = q;
    }
    let g = top!;
    const e = edge(r.tier + 1, gate.turn);
    for (let d = 0.2; d < WALL[r.tier + 1] + 1.3; d += 1) {
      const [x, z] = radial(gate.turn, e - d);
      const q = put([x, BASE[r.tier + 1] + 0.06, z], gate.wide - 0.8, r.tier + 1, "gate");
      link(g, q);
      g = q;
    }
    join(g, 4, r.tier + 1, 3);
  }
  // The land outside.
  for (const r of ROADS) {
    const gate = GATES.find((g) => g.id === r.gate)!;
    let was: Node | null = null;
    for (let i = r.pts.length - 1; i >= 0; i -= 1) {
      const q = put([...r.pts[i]] as P3, r.wide - 1, -1, "road");
      if (was) link(was, q);
      was = q;
    }
    for (let d = 0.6; d < WALL[0] + 1.3; d += 1) {
      const [x, z] = radial(gate.turn, edge(0, gate.turn) - d);
      const q = put([x, 0.06, z], gate.wide - 1, 0, "gate");
      link(was!, q);
      was = q;
    }
    join(was!, 4, 0, 3);
  }
})();
/** The plan's net, held against what is drawn: `BAKE=1 npx vitest run tests/hold-bake.test.ts` writes `ways.data.ts`. */
/** Where on a link there is a step, from its first point. */
export const STEPS = new Map<string, number>();
/** How high one is on a way with a step in it. */
// Up or down a riser in a few hundredths of the way: on a stair the foot goes onto the next tread, not up a slope.
export const climb = (a: number, b: number, step: number, t: number) => mix(a, b, Math.max(0, Math.min(1, (t - step) / 0.06 + 0.5)));
export const RAW = NODES.map((n) => ({ p: [...n.p] as P3, to: n.to.length }));
if (!(globalThis as { HOLD_RAW?: boolean }).HOLD_RAW) {
  for (const [id, up] of BAKED.up) NODES[id].p[1] += up;
  for (const [a, b] of BAKED.cut) {
    NODES[a].to = NODES[a].to.filter((t) => t.id !== b);
    NODES[b].to = NODES[b].to.filter((t) => t.id !== a);
  }
  for (const [a, b] of BAKED.add) link(NODES[a], NODES[b]);
  for (const [a, b, t] of BAKED.step) (STEPS.set(`${a}-${b}`, t), STEPS.set(`${b}-${a}`, 1 - t));
}
/** Points where a beast with a load has room. */
export const BROAD: ReadonlySet<number> = new Set(BAKED.broad ?? []);
/** And where it has room to spare. */
export const AMPLE: ReadonlySet<number> = new Set(BAKED.ample ?? []);
/** Whether each point can be reached from the main gate. */
export const REACHED: ReadonlySet<number> = (() => {
  const start = NODES.find((n) => n.kind === "gate" && n.tier === 0)!;
  const seen = new Set([start.id]);
  const todo = [start.id];
  while (todo.length) for (const t of NODES[todo.pop()!].to) if (!seen.has(t.id)) (seen.add(t.id), todo.push(t.id));
  return seen;
})();
export interface Way {
  /** points from one end to the other */
  ids: number[];
  long: number;
}
/** The shortest way over the net, or null. `may` keeps carts and beasts off stairs and out of narrow lanes. */
export function route(a: number, b: number, may: (n: Node) => boolean = () => true, more: (n: Node) => number = () => 1): Way | null {
  const [cost, by] = [new Map<number, number>([[a, 0]]), new Map<number, number>()];
  const heap: [number, number][] = [[0, a]];
  const goal = NODES[b].p;
  const left = (n: Node) => Math.hypot(n.p[0] - goal[0], n.p[1] - goal[1], n.p[2] - goal[2]);
  const done = new Set<number>();
  while (heap.length) {
    const [, id] = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ; ) {
        let m = i;
        for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c;
        if (m === i) break;
        [heap[i], heap[m]] = [heap[m], heap[i]];
        i = m;
      }
    }
    if (id === b) {
      const ids = [b];
      while (ids[ids.length - 1] !== a) ids.push(by.get(ids[ids.length - 1])!);
      return { ids: ids.reverse(), long: cost.get(b)! };
    }
    if (done.has(id)) continue;
    done.add(id);
    for (const t of NODES[id].to) {
      const n = NODES[t.id];
      if (t.id !== b && !may(n)) continue;
      const c = cost.get(id)! + t.d * more(n);
      if (c >= (cost.get(t.id) ?? Infinity)) continue;
      cost.set(t.id, c);
      by.set(t.id, id);
      heap.push([c + left(n), t.id]);
      for (let i = heap.length - 1; i > 0; ) {
        const p = (i - 1) >> 1;
        if (heap[p][0] <= heap[i][0]) break;
        [heap[i], heap[p]] = [heap[p], heap[i]];
        i = p;
      }
    }
  }
  return null;
}
/** Which point of the net is nearest to somewhere on a level, of those that can be reached. */
export const nearest = (x: number, z: number, tier: number, r = 9): Node | null => {
  let best: Node | null = null;
  let far = Infinity;
  for (const n of near(x, z, r)) {
    const d = Math.hypot(n.p[0] - x, n.p[2] - z);
    if (n.tier !== tier || !REACHED.has(n.id) || d >= far) continue;
    [best, far] = [n, d];
  }
  return best;
};
/** The step before a house's door, and the point of the street it opens on. */
export interface Doorway {
  lot: Lot;
  p: P3;
  /** which way one looks who comes out */
  face: number;
  node: number;
}
/** Before the middle of the door, a step out. */
export const stepOf = (lot: Lot, right = 0, further = 0): P3 => {
  const side = (dice(lot.seed * 3.7 + 40) - 0.5) * lot.w * (lot.row === "cliff" ? 0.4 : 0.36) + right;
  const out = lot.d / 2 + 0.85 + further;
  const [c, s] = [Math.cos(lot.face), Math.sin(lot.face)];
  const [x, z] = [lot.x + c * side + s * out, lot.z - s * side + c * out];
  return [x, floorOf(lot.tier, x, z), z];
};
export const DOORS: readonly Doorway[] = ((globalThis as { HOLD_RAW?: boolean }).HOLD_RAW ? [] : BAKED.doors).map(([i, node, up, right, further]) => {
  const p = stepOf(LOTS[i], right, further);
  return { lot: LOTS[i], p: [p[0], p[1] + up, p[2]], face: LOTS[i].face, node };
});
