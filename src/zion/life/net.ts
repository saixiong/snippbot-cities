/**
 * The ways people walk, as one graph: every walk the lead built (`ways.WALKS`: bridges, stairs, gangways onto the skins,
 * the street under the Ribs, the wing bone, the jaw), the crowns and skins between their ends, and every home's door.
 * Routes run over it from door to door, so nobody steps out of the open air: they come out of a door and go in at one.
 *
 * - A **node** is a walk's end, or a door (a home's sill), or a spot where somebody works. It stands on a **ground**: a
 *   crown (`rock/body`, as ways.ts names it), a skin (`skin <id>`), or a walk itself (a cabin's door on a bridge).
 * - A **leg** joins two nodes: along a walk, across a crown (`roads.crossTerrace`: in to the ring, round the open way, out
 *   again), or straight over a hide (the skins are the city's squares: one walks anywhere on them).
 * - `from(i)` finds the shortest ways from node `i` (Dijkstra, by length, out to `most` units).
 */
import { far, TAU, type P3 } from "../base";
import { HOMES, type HomeSpec } from "../homes";
import { fromSkin, ROCK, ROCKS, SKINS, type Rock, type Skin } from "../plan";
import { gap, type Body } from "../stone";
import { topAt } from "../strewn";
import { footing as groundAt, groundUnder, WALKS, type Walk as WayWalk } from "../ways";
import { toWire } from "../ropes";
import { bodiesAt, crownPoint, FOOT, footing } from "./roads";
import { townWay } from "./townway";

export interface Leg {
  to: number;
  /** from this node to `to`, at the height of the feet */
  pts: P3[];
  /** the skin each point stands on (its hide moves), or null */
  skins: (Skin | null)[];
  /** how far to either side of the line one may walk, at each point */
  room: number[];
  cost: number;
  /** the walk it goes along, if any: `bridge-12`, `drum-3 stair 2`, a gangway */
  walk: string | null;
}
export interface Node {
  id: string;
  at: P3;
  /** what it stands on: `rock/body`, `skin <id>`, or the id of a walk */
  ground: string;
}
const SKIN = new Map(SKINS.map((s) => [`skin ${s.id}`, s]));
export const WALK = new Map<string, WayWalk>(WALKS.map((w) => [w.id, w]));
export const nodes: Node[] = [];
export const adj: Leg[][] = [];
const byId = new Map<string, number>();
const onGround = new Map<string, number[]>();
const add = (id: string, at: P3, ground: string) => {
  const had = byId.get(id);
  if (had !== undefined) return had;
  const i = nodes.length;
  nodes.push({ id, at, ground });
  adj.push([]);
  byId.set(id, i);
  if (!WALK.has(ground)) (onGround.get(ground) ?? onGround.set(ground, []).get(ground)!).push(i);
  return i;
};
const length = (pts: P3[]) => {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += far(pts[i], pts[i - 1]);
  return s;
};
const join = (a: number, b: number, pts: P3[], skins: (Skin | null)[], room: number[], walk: string | null) => {
  const cost = length(pts);
  adj[a].push({ to: b, pts, skins, room, cost, walk });
  adj[b].push({ to: a, pts: [...pts].reverse(), skins: [...skins].reverse(), room: [...room].reverse(), cost, walk });
};
/** Half a walk's width less a body's room: how far off its middle line one may walk. */
const roomOf = (w: WayWalk) => (w.kind === "stair" ? 0.12 : Math.max(0, w.wide / 2 - 0.4));

/** Straight over a hide, pulled in where the line would leave it near the rim. Null if it isn't on that hide. */
export const overSkin = (s: Skin, a: P3, b: P3): P3[] | null => {
  const n = Math.max(2, Math.ceil(far(a, b) / 1.2));
  const out: P3[] = [];
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    let [x, z] = [a[0] + (b[0] - a[0]) * f, a[2] + (b[2] - a[2]) * f];
    const k = fromSkin(s, x, z).k;
    if (i > 0 && i < n && k > 0.93) [x, z] = [s.x + (x - s.x) * (0.93 / k), s.z + (z - s.z) * (0.93 / k)];
    const q = fromSkin(s, x, z);
    if (q.k > 0.99) return null;
    out.push([x, q.y, z]);
  }
  return out;
};
/**
 * A straight walk over one crown, the height read from the crown at every half unit; null where a step would have no
 * crown under it, climb more than half a unit, or go through another mass of the same tower standing on this one.
 */
/** How far a walk across a crown keeps from a cable or bone at the chest. */
export const WIRE_ROOM = 0.3;
export const straight = (k: Rock, bi: number, a: P3, b: P3): P3[] | null => {
  const body = k.bodies[bi];
  const L = far(a, b);
  const n = Math.max(2, Math.ceil(L / 0.7));
  const above = k.bodies.filter((o, i) => i !== bi && !o.aside && o.lo < body.top + 2.5 && o.top > body.top - 0.5);
  const ys: number[] = [];
  for (let i = 1; i < n; i++) {
    const f = i / n;
    const x = a[0] + (b[0] - a[0]) * f;
    const z = a[2] + (b[2] - a[2]) * f;
    // A crack narrower than a stride is stepped over: the highest crown within a foot's reach.
    let y = topAt(body, x, z);
    if (!Number.isFinite(y)) for (const [dx, dz] of [[FOOT, 0], [-FOOT, 0], [0, FOOT], [0, -FOOT]]) y = Math.max(y, topAt(body, x + dx, z + dz));
    // A walk's end lies at the crown's edge (a stair's last tread, a bridge's landing): within a stride of it the
    // walk's own boards are under the foot, so the height runs from the end to the crown.
    if (!Number.isFinite(y) && f * L > 1 && (1 - f) * L > 1) return null;
    ys.push(y);
    // A door is cut in the face of the mass above: next to it the walk starts against that face.
    const nearEnd = f * L < 1.2 || (1 - f) * L < 1.2;
    if (!nearEnd) for (const o of above) if (Number.isFinite(y) && (gap(o, [x, y + 0.5, z]) < 0.35 || gap(o, [x, y + 1.4, z]) < 0.35)) return null;
    // No cable or bone across the way at the chest (Hostile Audit 1: the egg line from table-141's mast crossed its lower
    // crown at the chest, and a rib of the Guest drum-11's, where 483 errands walked): room for one who carries, 0.25,
    // and a little. The ropes of bridges come down beside their landings: theirs is the check of the whole way (room.ts).
    if (Number.isFinite(y) && f * L > 0.5 && (1 - f) * L > 0.5 && toWire([x, y + 0.5, z], (id) => id.startsWith("bridge-")).off < WIRE_ROOM) return null;
  }
  // Fill the stretch next to each end from the end's own height.
  const first = ys.findIndex(Number.isFinite);
  if (first < 0) return null;
  let last = ys.length - 1;
  while (!Number.isFinite(ys[last])) last--;
  for (let i = 0; i < first; i++) ys[i] = a[1] + ((ys[first] - a[1]) * (i + 1)) / (first + 1);
  for (let i = last + 1; i < ys.length; i++) ys[i] = ys[last] + ((b[1] - ys[last]) * (i - last)) / (ys.length - last);
  const out: P3[] = [a];
  for (let i = 0; i < ys.length; i++) {
    if (!Number.isFinite(ys[i])) return null;
    // A step of more than a metre between two strides is no way to walk (at an end, a tread's height is allowed).
    const lim = i <= first || i >= last ? 1.4 : 0.5;
    if (Math.abs(ys[i] - out[out.length - 1][1]) > lim) return null;
    const f = (i + 1) / n;
    out.push([a[0] + (b[0] - a[0]) * f, ys[i], a[2] + (b[2] - a[2]) * f]);
  }
  if (Math.abs(b[1] - out[out.length - 1][1]) > 1.4) return null;
  out.push(b);
  return out;
};
/** Across a crown, from one point of it to another: straight, else by its middle, else round its ring; null if shut. */
const overCrown = (ground: string, a: P3, b: P3): P3[] | null => {
  const [rock, body] = ground.split("/");
  const k = ROCK[rock];
  const bd = k?.bodies[+body];
  if (!bd) return null;
  const s = straight(k, +body, a, b);
  if (s) return s;
  const mid: P3 = [bd.x, topAt(bd, bd.x, bd.z), bd.z];
  if (Number.isFinite(mid[1])) {
    const p = straight(k, +body, a, mid);
    const q = p && straight(k, +body, mid, b);
    if (p && q) return [...p, ...q.slice(1)];
  }
  return ring(k, +body, a, b);
};
/** Round a crown on a ring of 24 points, at one of three distances from its middle: in to it, the open way round, out. */
const ring = (k: Rock, bi: number, a: P3, b: P3): P3[] | null => {
  const body = k.bodies[bi];
  const N = 24;
  const angle = (p: P3) => Math.atan2(p[0] - body.x, p[2] - body.z);
  const slotOf = (p: P3) => ((Math.round((angle(p) / TAU) * N) % N) + N) % N;
  for (const f of [0.82, 0.66, 0.5, 0.92]) {
    const pts = Array.from({ length: N }, (_, i) => crownPoint(body, (i / N) * TAU, f));
    const [i, j] = [slotOf(a), slotOf(b)];
    const inA = straight(k, bi, a, pts[i]);
    const outB = inA && straight(k, bi, pts[j], b);
    if (!inA || !outB) continue;
    for (const dir of [1, -1]) {
      const way: P3[] = [...inA];
      let ok = true;
      for (let s = i; s !== j; s = (s + dir + N) % N) {
        const seg = straight(k, bi, pts[s], pts[(s + dir + N) % N]);
        if (!seg) {
          ok = false;
          break;
        }
        way.push(...seg.slice(1));
      }
      if (ok) return [...way, ...outB.slice(1)];
    }
  }
  return null;
};
/** From one point of a ground to another, with what each point stands on. */
export const over = (ground: string, a: P3, b: P3): { pts: P3[]; skins: (Skin | null)[]; room: number[] } | null => {
  const s = SKIN.get(ground);
  if (s) {
    // Over a skin's tent town (tents.ts): along its lanes and open ground, never through a tent; a skin without a town,
    // straight over the hide.
    const town = townWay(s.id, a, b);
    if (town === null) return null;
    const pts = town ?? overSkin(s, a, b);
    return pts ? { pts, skins: pts.map(() => s), room: pts.map(() => (town ? 0.6 : 2.5)) } : null;
  }
  const pts = overCrown(ground, a, b);
  return pts ? { pts, skins: pts.map(() => null), room: pts.map(() => 0.35) } : null;
};
/** The point of a walk nearest `p` (by its index). */
export const nearestOn = (w: WayWalk, p: P3) => {
  let k = 0;
  let best = Infinity;
  w.pts.forEach((q, i) => {
    const d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    if (d < best) (best = d), (k = i);
  });
  return k;
};
/** Along a walk from point `i` to point `j` (either way). */
const along = (w: WayWalk, i: number, j: number) => {
  const pts = i <= j ? w.pts.slice(i, j + 1) : w.pts.slice(j, i + 1).reverse();
  return { pts: pts.map((p) => [p[0], p[1], p[2]] as P3), skins: pts.map(() => null), room: pts.map(() => roomOf(w)) };
};

// ── the graph ────────────────────────────────────────────────────────
// Made the first time a way is asked for (`ensureNet`), not at import: with the errands baked (bake.ts) nothing asks.
const CELL = 16;
const wcells = new Map<string, { w: WayWalk; i: number }[]>();
let BODY_ID = new Map<Body, string>();
/** For probes: some crossings that found no way. */
export const SHUT: [string, P3, P3, string, string][] = [];
export const NET = { nodes: 0, walks: 0, doors: 0, crossed: 0, shut: 0, junctions: 0, ms: 0, why: {} as Record<string, number> };
let built = false;
/** Makes the graph if it isn't made yet: every function here that reads it calls this first. */
export const ensureNet = () => {
  if (built) return;
  built = true;
  build();
};
/** Which crown, walk or skin is under a point, as ways.footing says it (highest within `drop` under and `step` over). */
export const groundOf = (p: P3, drop = 1.2, step = 0.8): { y: number; on: string } | null => {
  ensureNet();
  let out: { y: number; on: string } | null = null;
  const ok = (y: number) => y <= p[1] + step && y >= p[1] - drop && (!out || y > out.y);
  for (const b of bodiesAt(p[0], p[2])) {
    const y = topAt(b, p[0], p[2]);
    const id = BODY_ID.get(b);
    if (id && Number.isFinite(y) && ok(y)) out = { y, on: id };
  }
  for (const { w, i } of wcells.get(`${Math.floor(p[0] / CELL)},${Math.floor(p[2] / CELL)}`) ?? []) {
    const [a, b] = [w.pts[i], w.pts[i + 1]];
    const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
    const l = dx * dx + dz * dz;
    const u = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[2] - a[2]) * dz) / l)) : 0;
    const off = Math.hypot(a[0] + dx * u - p[0], a[2] + dz * u - p[2]);
    const y = a[1] + (b[1] - a[1]) * u;
    if (off <= w.wide / 2 && ok(y)) out = { y, on: w.id };
  }
  for (const s of SKINS) {
    if (Math.abs(p[0] - s.x) > s.a * 1.15 || Math.abs(p[2] - s.z) > s.a * 1.15) continue;
    const f = fromSkin(s, p[0], p[2]);
    if (f.k <= 0.98 && ok(f.y)) out = { y: f.y, on: `skin ${s.id}` };
  }
  return out;
};
/** The door of each home: its node, and what it stands on. */
export const DOOR = new Map<string, number>();
/**
 * Puts a point on the graph: on a walk it joins the walk's two ends along it; on a crown or a skin it joins the others
 * on that ground (`link` says whether to join it now; homes are joined after all are placed).
 */
export const attach = (id: string, at: P3, ground: string): number | null => {
  ensureNet();
  const w = WALK.get(ground);
  if (w) {
    const i = add(id, at, ground);
    const k = nearestOn(w, at);
    for (const [end, idx] of [[0, 0], [1, w.pts.length - 1]] as const) {
      const e = byId.get(`${w.id}@${end}`);
      if (e === undefined) continue;
      const l = along(w, k, idx);
      // The walk's end node may stand a step in on its crown.
      if (far(l.pts[l.pts.length - 1], nodes[e].at) > 0.05) l.pts.push(nodes[e].at), l.skins.push(null), l.room.push(0.3);
      // A step from the door onto the walk.
      join(i, e, [at, ...l.pts], [null, ...l.skins], [0, ...l.room], w.id);
    }
    return i;
  }
  if (!SKIN.has(ground) && !ground.includes("/")) return null;
  return add(id, at, ground);
};
function build() {
  const t0 = performance.now();
  BODY_ID = new Map(ROCKS.flatMap((k) => k.bodies.map((b, i) => [b, `${k.id}/${i}`] as const)));
  const NEAR = 8;
  let crossed = 0;
  let shut = 0;
  let junctions = 0;
  const why: Record<string, number> = {};
  /**
   * Where a walk's end steps onto its crown: the end itself if the crown is under it, else the first point on the crown
   * going in towards the crown's middle (a stair's last tread and a bridge's landing lie at the crown's edge).
   */
  const ontoCrown = (ground: string, p: P3): P3 | null => {
    const [rock, bi] = ground.split("/");
    const b = ROCK[rock]?.bodies[+bi];
    if (!b) return null;
    const l = Math.hypot(b.x - p[0], b.z - p[2]) || 1;
    for (let d = 0; d <= 2.5; d += 0.25) {
      const [x, z] = [p[0] + ((b.x - p[0]) / l) * d, p[2] + ((b.z - p[2]) / l) * d];
      const y = topAt(b, x, z);
      if (Number.isFinite(y) && Math.abs(y - p[1]) < 1.4) return d < 0.05 ? p : [x, y, z];
    }
    return null;
  };
  /**
   * From a walk's end onto the crown point `to`, a step at a time (Hostile Audit 2: the end and the crown were joined by
   * one straight step of up to 2.5 units through the air, or a metre over the crown): points a quarter unit apart, each
   * on what is under it (the walk's own boards near its end, then the crown); a step down or up of more than 0.3 is taken
   * on the spot, and none of more than 0.8 (1.6 m). Null where that can't be done: the end then has no way onto it.
   */
  const stepOnto = (from: P3, to: P3): P3[] | null => {
    const n = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[2] - from[2]) / 0.25));
    const out: P3[] = [];
    let y = from[1];
    for (let i = 1; i <= n; i++) {
      const f = i / n;
      const [x, z] = [from[0] + (to[0] - from[0]) * f, from[2] + (to[2] - from[2]) * f];
      const g = i === n ? to[1] : footing([x, y, z], 0, 0.8, 0.8);
      if (g === null || Math.abs(g - y) > 0.8) return null;
      if (Math.abs(g - y) > 0.3) out.push([x, y, z]);
      out.push([x, g, z]);
      y = g;
    }
    return out;
  };
  for (const w of WALKS) {
    if (w.pts.length < 2) continue;
    const ends = [0, w.pts.length - 1].map((k, e) => w.on?.[e] ?? groundUnder([w.pts[k][0], w.pts[k][1] + 0.3, w.pts[k][2]], 1.6, 0.6)?.on ?? "");
    const l = along(w, 0, w.pts.length - 1);
    // Onto the crown at each end, if the walk stops at its edge.
    const at = [l.pts[0], l.pts[l.pts.length - 1]];
    ends.forEach((g, e) => {
      if (!g.includes("/")) return;
      const q = ontoCrown(g, at[e]);
      if (!q || q === at[e]) return;
      const steps = stepOnto(at[e], q);
      if (!steps) {
        why["end off its crown"] = (why["end off its crown"] ?? 0) + 1;
        ends[e] = "";
        return;
      }
      // the steps run from the end to the crown; at the walk's start they are taken the other way
      if (e === 0) {
        const pts = [...steps].reverse();
        l.pts.unshift(...pts), l.skins.unshift(...pts.map(() => null)), l.room.unshift(...pts.map(() => 0.3));
      } else l.pts.push(...steps), l.skins.push(...steps.map(() => null)), l.room.push(...steps.map(() => 0.3));
      at[e] = q;
    });
    const a = add(`${w.id}@0`, at[0], ends[0] || `${w.id}@0`);
    const b = add(`${w.id}@1`, at[1], ends[1] || `${w.id}@1`);
    join(a, b, l.pts, l.skins, l.room, w.id);
  }
  for (const w of WALKS)
    for (let i = 0; i < w.pts.length - 1; i++) {
      const [a, b] = [w.pts[i], w.pts[i + 1]];
      const r = w.wide / 2;
      for (let x = Math.floor((Math.min(a[0], b[0]) - r) / CELL); x <= Math.floor((Math.max(a[0], b[0]) + r) / CELL); x++)
        for (let z = Math.floor((Math.min(a[2], b[2]) - r) / CELL); z <= Math.floor((Math.max(a[2], b[2]) + r) / CELL); z++)
          (wcells.get(`${x},${z}`) ?? wcells.set(`${x},${z}`, []).get(`${x},${z}`)!).push({ w, i });
    }
  /**
   * Where a walk ends on another walk (a bridge landing on the street under the Ribs, on a stair, on the jaw): the end
   * joins the other walk's two ends along it.
   */
  for (const w of WALKS) {
    if (w.pts.length < 2) continue;
    for (const e of [0, 1]) {
      const i = byId.get(`${w.id}@${e}`);
      if (i === undefined) continue;
      const p = nodes[i].at;
      const seen = new Set<string>([w.id]);
      for (const { w: o, i: si } of wcells.get(`${Math.floor(p[0] / CELL)},${Math.floor(p[2] / CELL)}`) ?? []) {
        if (seen.has(o.id)) continue;
        const [a, b] = [o.pts[si], o.pts[si + 1]];
        const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
        const l = dx * dx + dz * dz;
        const u = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[2] - a[2]) * dz) / l)) : 0;
        const off = Math.hypot(a[0] + dx * u - p[0], a[2] + dz * u - p[2]);
        const y = a[1] + (b[1] - a[1]) * u;
        if (off > o.wide / 2 + 0.3 || Math.abs(y - p[1]) > 1.0) continue;
        seen.add(o.id);
        const k = nearestOn(o, p);
        for (const [end, idx] of [[0, 0], [1, o.pts.length - 1]] as const) {
          const j = byId.get(`${o.id}@${end}`);
          if (j === undefined || j === i || adj[i].some((x) => x.to === j)) continue;
          const run = along(o, k, idx);
          if (far(run.pts[run.pts.length - 1], nodes[j].at) > 0.05) run.pts.push(nodes[j].at), run.skins.push(null), run.room.push(0.3);
          join(i, j, [p, ...run.pts], [null, ...run.skins], [0, ...run.room], o.id);
          junctions++;
        }
      }
    }
  }
  for (const h of HOMES) {
    let f = groundOf(h.sill, 1.2, 0.8);
    // Where nothing else stands on that ground, ask ways.ts as the lead's reach check does.
    if (!f || (!WALK.has(f.on) && !onGround.has(f.on))) f = groundAt(h.sill, 1.2, 0.8) ?? f;
    if (!f) continue;
    const i = attach(`home ${h.id}`, [h.sill[0], f.y, h.sill[2]], f.on);
    if (i !== null) DOOR.set(h.id, i);
  }
  // Across each crown and each skin: every two nodes on it, the nearest first, at most `NEAR` from each.
  for (const [ground, list] of onGround) {
    for (const i of list) {
      const near = list.filter((j) => j !== i).sort((p, q) => far(nodes[p].at, nodes[i].at) - far(nodes[q].at, nodes[i].at)).slice(0, NEAR);
      for (const j of near) {
        if (j < i && near.includes(j) && adj[i].some((l) => l.to === j)) continue;
        if (adj[i].some((l) => l.to === j)) continue;
        const c0 = performance.now();
        const o = over(ground, nodes[i].at, nodes[j].at);
        const kind = ground.startsWith("skin") ? "skin" : "crown";
        why[`${kind} ms`] = (why[`${kind} ms`] ?? 0) + performance.now() - c0;
        if (!o) {
          shut++;
          why[`${kind} shut`] = (why[`${kind} shut`] ?? 0) + 1;
          if (SHUT.length < 60) SHUT.push([ground, nodes[i].at, nodes[j].at, nodes[i].id, nodes[j].id]);
          continue;
        }
        join(i, j, o.pts, o.skins, o.room, null);
        crossed++;
      }
    }
  }
  Object.assign(NET, { nodes: nodes.length, walks: WALKS.length, doors: DOOR.size, crossed, shut, junctions, ms: Math.round(performance.now() - t0), why });
  dist = new Float64Array(nodes.length).fill(Infinity);
  prev = new Int32Array(nodes.length).fill(-1);
  via = new Array<Leg | null>(nodes.length).fill(null);
}

// ── shortest ways ────────────────────────────────────────────────────
let dist = new Float64Array(0);
let prev = new Int32Array(0);
let via: (Leg | null)[] = [];
let touched: number[] = [];
/** A small binary heap of (cost, node). */
class Heap {
  private c: number[] = [];
  private n: number[] = [];
  get size() {
    return this.c.length;
  }
  push(cost: number, node: number) {
    const c = this.c;
    const n = this.n;
    let i = c.length;
    c.push(cost);
    n.push(node);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (c[p] <= c[i]) break;
      [c[p], c[i]] = [c[i], c[p]];
      [n[p], n[i]] = [n[i], n[p]];
      i = p;
    }
  }
  pop(): [number, number] {
    const c = this.c;
    const n = this.n;
    const top: [number, number] = [c[0], n[0]];
    const lc = c.pop()!;
    const ln = n.pop()!;
    if (c.length) {
      c[0] = lc;
      n[0] = ln;
      let i = 0;
      for (;;) {
        const [l, r] = [i * 2 + 1, i * 2 + 2];
        let m = i;
        if (l < c.length && c[l] < c[m]) m = l;
        if (r < c.length && c[r] < c[m]) m = r;
        if (m === i) break;
        [c[m], c[i]] = [c[i], c[m]];
        [n[m], n[i]] = [n[i], n[m]];
        i = m;
      }
    }
    return top;
  }
}
/** Every node within `most` units of walking from `src`; read with `reached`, `routeTo`. Overwrites the last search. */
export const from = (src: number, most = 400) => {
  ensureNet();
  for (const i of touched) (dist[i] = Infinity), (prev[i] = -1), (via[i] = null);
  touched = [src];
  dist[src] = 0;
  const h = new Heap();
  h.push(0, src);
  while (h.size) {
    const [d, i] = h.pop();
    if (d > dist[i]) continue;
    for (const l of adj[i]) {
      const nd = d + l.cost;
      if (nd > most || nd >= dist[l.to]) continue;
      if (dist[l.to] === Infinity) touched.push(l.to);
      dist[l.to] = nd;
      prev[l.to] = i;
      via[l.to] = l;
      h.push(nd, l.to);
    }
  }
  return touched;
};
export const distTo = (i: number) => dist[i];
/** The way found by the last `from` to node `to`, as one line with what each point stands on and the walks it uses. */
export const routeTo = (to: number): { pts: P3[]; skins: (Skin | null)[]; room: number[]; walks: string[] } | null => {
  if (dist[to] === Infinity) return null;
  const legs: Leg[] = [];
  for (let i = to; via[i]; i = prev[i]) legs.unshift(via[i]!);
  const out = { pts: [] as P3[], skins: [] as (Skin | null)[], room: [] as number[], walks: [] as string[] };
  out.pts.push(nodes[legs.length ? prev[legs[0].to] : to].at);
  out.skins.push(null);
  out.room.push(0);
  let at = legs.length ? prev[legs[0].to] : to;
  for (const l of legs) {
    void at;
    for (let k = 1; k < l.pts.length; k++) {
      if (far(l.pts[k], out.pts[out.pts.length - 1]) < 0.05) continue;
      out.pts.push(l.pts[k]);
      out.skins.push(l.skins[k]);
      out.room.push(l.room[k]);
    }
    if (l.walk && out.walks[out.walks.length - 1] !== l.walk) out.walks.push(l.walk);
    at = l.to;
  }
  return out;
};
/** The nodes standing on a ground (a crown or a skin). */
export const nodesOn = (ground: string) => (ensureNet(), onGround.get(ground) ?? []);
export const nodeOf = (id: string) => (ensureNet(), byId.get(id));
export const homeOfNode = (i: number): HomeSpec | null => {
  const id = nodes[i].id;
  return id.startsWith("home ") ? (HOMES.find((h) => h.id === id.slice(5)) ?? null) : null;
};
