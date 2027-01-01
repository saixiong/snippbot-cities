/**
 * Where people can walk, as numbers: the terraces on the crowns of masses, the stairs between them, the bridges, the
 * skins, the street under the Ribs, the wing bone's boardwalk and the jaw. Routes run over these, and the footing check
 * (`footing`) asks the same surfaces, not the routes, whether there is something under a foot.
 *
 * A **terrace** is the crown of a walkable mass (`ropes.walkable`). People cross it on a ring a little in from its rim,
 * never through another mass that stands on it: ring points with rock over the head are blocked, and an arc that would
 * cross one is not used. A **stair** climbs from a terrace to the crown of the mass above it along the path `spans.ts`
 * draws (same start angle, turn and distance from the face), in treads of at most `RISE`, and its last treads step up
 * onto the crown.
 */
import { add, clamp, dice, far, lerp3, mix, sin, cos, TAU, type P3 } from "../base";
import { near, ROCK, ROCKS, SKINS, fromSkin, onSkin, type Rock, type Skin } from "../plan";
import { BRIDGES, deck, walkable, type Bridge } from "../ropes";
import { RIB_STREET } from "../spans";
import { crownAt, edge, gap, place, reach, type Body } from "../stone";
import { JAW_DECK, WING_BONE, topAt } from "../strewn";
import { arenaFooting } from "./arena";
import { WALKS } from "../ways";
import { swayPhase, windStep } from "../look";

/** The highest a tread may rise: 0.22 units, about 44 cm. */
export const RISE = 0.22;
/** How far in from a crown's rim people walk round it. */
const RING = 0.62;
const AROUND = 40;

/** How far a foot reaches round the middle of a walker: the ground anywhere under it counts. */
export const FOOT = 0.25;
export const terraceId = (rock: string, body: number) => `${rock}:${body}`;
export interface Terrace {
  id: string;
  rock: Rock;
  body: number;
  b: Body;
  /** the ring people walk round, and which of its points have rock over the head or no crown under the foot */
  ring: P3[];
  blocked: boolean[];
}
/** Is there room to stand here on this body: its top is under the foot, and no other mass is in the way of a body? */
const standable = (k: Rock, body: number, p: P3) => {
  const b = k.bodies[body];
  let top = -Infinity;
  for (const [dx, dz] of [[0, 0], [FOOT, 0], [-FOOT, 0], [0, FOOT], [0, -FOOT]]) top = Math.max(top, topAt(b, p[0] + dx, p[2] + dz));
  if (!(Math.abs(top - p[1]) < 0.35)) return false;
  for (const m of [...k.bodies, ...near(p[0], p[2], 30).filter((o) => o !== k).flatMap((o) => o.bodies)]) {
    if (m === b || m.lo > p[1] + 2 || m.top < p[1] - 1 || Math.hypot(p[0] - m.x, p[2] - m.z) > reach(m) + 3) continue;
    if (gap(m, [p[0], p[1] + 0.45, p[2]]) < 0.35 || gap(m, [p[0], p[1] + 1.4, p[2]]) < 0.35) return false;
  }
  return true;
};
export const crownPoint = (b: Body, a: number, f: number): P3 => {
  const R = edge(b, a, Math.min(b.top, crownAt(b, a, 1)));
  return place(b, [sin(a) * R * f, crownAt(b, a, f), cos(a) * R * f]);
};
export const TERRACES = new Map<string, Terrace>();
export const terrace = (rock: string, body: number): Terrace => {
  const id = terraceId(rock, body);
  let t = TERRACES.get(id);
  if (t) return t;
  const k = ROCK[rock];
  const b = k.bodies[body];
  const ring = Array.from({ length: AROUND }, (_, i) => crownPoint(b, (i / AROUND) * TAU, RING));
  t = { id, rock: k, body, b, ring, blocked: ring.map((p) => !standable(k, body, p)) };
  TERRACES.set(id, t);
  return t;
};
/** The ring index nearest an angle. */
const slot = (a: number) => ((Math.round((a / TAU) * AROUND) % AROUND) + AROUND) % AROUND;
const angleOn = (b: Body, p: P3) => Math.atan2(p[0] - b.x, p[2] - b.z);
/** A straight walk on one crown, the height read from the crown at every step; null if any step has no footing. */
const across = (t: Terrace, a: P3, c: P3): P3[] | null => {
  const n = Math.max(2, Math.ceil(far(a, c) / 0.5));
  const out: P3[] = [];
  const [ux, uz] = [(c[0] - a[0]) / (far(a, c) || 1), (c[2] - a[2]) / (far(a, c) || 1)];
  for (let i = 0; i <= n; i++) {
    const q = lerp3(a, c, i / n);
    // A crack narrower than a stride is stepped over: the foot is on the highest ground within reach along the way.
    let y = -Infinity;
    for (const k of [-FOOT, 0, FOOT]) y = Math.max(y, topAt(t.b, q[0] + ux * k, q[2] + uz * k));
    if (!Number.isFinite(y)) return null;
    q[1] = y;
    // A step up or down of more than a metre between two strides is no way to walk.
    if (out.length && Math.abs(y - out[out.length - 1][1]) > 0.5) return null;
    if (i > 0 && i < n && !standable(t.rock, t.body, q)) return null;
    out.push(q);
  }
  return out;
};
/** From one point of a terrace to another: in to the ring, round it the open way, out again. Null if both ways are shut. */
export const crossTerrace = (t: Terrace, a: P3, c: P3): P3[] | null => {
  const [i, j] = [slot(angleOn(t.b, a)), slot(angleOn(t.b, c))];
  const inA = across(t, a, t.ring[i]);
  const outC = across(t, t.ring[j], c);
  if (!inA || !outC || t.blocked[i] || t.blocked[j]) return null;
  for (const dir of [1, -1]) {
    const arc: P3[] = [];
    let ok = true;
    for (let s = i; ; s = (s + dir + AROUND) % AROUND) {
      if (t.blocked[s]) {
        ok = false;
        break;
      }
      arc.push(t.ring[s]);
      if (s === j) break;
    }
    if (!ok) continue;
    // Between ring points the walk follows the crown too.
    const fine: P3[] = [];
    for (let s = 0; s < arc.length - 1; s++) {
      const seg = across(t, arc[s], arc[s + 1]);
      if (!seg) {
        ok = false;
        break;
      }
      fine.push(...seg.slice(0, -1));
    }
    if (!ok) continue;
    return [...inA, ...fine, ...outC.slice(arc.length > 1 ? 0 : 1)];
  }
  return null;
};

// ── stairs ───────────────────────────────────────────────────────────
export interface Stair {
  id: string;
  rock: string;
  /** the terrace it starts on and the one it reaches */
  from: number;
  to: number;
  /** tread tops, bottom to top, each at most RISE above the last */
  treads: P3[];
  wide: number;
}
/**
 * The stair from the terrace under a mass up onto its crown, on the path `spans.ts stairs()` draws. Null where that path
 * starts in the air (no crown under its foot) or the mass has no terrace under it.
 */
export const stairWay = (k: Rock, bi: number): Stair | null => {
  const b = k.bodies[bi];
  if (!walkable(b)) return null;
  const walk = k.bodies.map((o, i) => ({ o, i })).filter(({ o }) => walkable(o));
  const under = walk.filter(({ o }) => o !== b && o.top <= b.lo + 2 && Math.hypot(o.x - b.x, o.z - b.z) < o.r + b.r).sort((p, q) => q.o.top - p.o.top)[0];
  if (!under) return null;
  const y0 = Math.max(under.o.top - 0.5, 10);
  const y1 = b.top - 1;
  if (y1 - y0 < 3) return null;
  const a0 = dice(b.seed + 3.3) * TAU;
  const turn = Math.min(1.6, (y1 - y0) / (b.r * 1.1));
  const out: P3[] = [];
  // Its foot: on the terrace below, at the crown's own height there.
  const foot0 = (() => {
    const r = edge(b, a0, Math.min(y0, b.top - 0.5)) + 1.1;
    return place(b, [sin(a0) * r, y0, cos(a0) * r]);
  })();
  const ground = topAt(under.o, foot0[0], foot0[2]);
  if (!Number.isFinite(ground) || Math.abs(ground - y0) > 1.2) return null;
  const start = ground;
  const n = Math.max(3, Math.ceil((y1 - start) / RISE));
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    const a = a0 + turn * f;
    const y = mix(start, y1, f);
    const r = edge(b, a, Math.min(y, b.top - 0.5)) + 1.1;
    const p = place(b, [sin(a) * r, y, cos(a) * r]);
    p[1] = y;
    out.push(p);
  }
  // The last treads step in over the rim and up onto the crown.
  const a1 = a0 + turn;
  const on = crownPoint(b, a1, 0.86);
  const last = out[out.length - 1];
  const up = Math.max(0, on[1] - last[1]);
  const more = Math.max(2, Math.ceil(up / RISE));
  for (let i = 1; i <= more; i++) out.push([mix(last[0], on[0], i / more), last[1] + up * (i / more), mix(last[2], on[2], i / more)]);
  if (on[1] < last[1] - RISE) return null;
  return { id: `stair-${k.id}-${bi}`, rock: k.id, from: under.i, to: bi, treads: out, wide: 2.4 };
};
const tStairs = performance.now();
export const STAIRS: Stair[] = ROCKS.flatMap((k) => k.bodies.map((_, i) => stairWay(k, i)).filter((s): s is Stair => !!s));
export const ROADS_MS = { stairs: Math.round(performance.now() - tStairs) };

// ── the network ──────────────────────────────────────────────────────
export interface Way {
  id: string;
  kind: "terrace" | "stair" | "bridge";
  /** feet along its middle, close together */
  pts: P3[];
  wide: number;
}
/** A door of a terrace: where a bridge or a stair meets it. */
export interface Door {
  id: string;
  terrace: string;
  at: P3;
}
export interface Link {
  to: string;
  way: Way;
  cost: number;
}
const pathLength = (pts: P3[]) => pts.slice(1).reduce((s, p, i) => s + far(p, pts[i]), 0);
export const DOORS = new Map<string, Door>();
export const LINKS = new Map<string, Link[]>();
const link = (a: string, b: string, way: Way) => {
  const cost = pathLength(way.pts);
  (LINKS.get(a) ?? LINKS.set(a, []).get(a)!).push({ to: b, way, cost });
  (LINKS.get(b) ?? LINKS.set(b, []).get(b)!).push({ to: a, way: { ...way, pts: [...way.pts].reverse() }, cost });
};
const door = (id: string, rock: string, body: number, at: P3) => DOORS.set(id, { id, terrace: terraceId(rock, body), at }).get(id)!;
/** The deck of a bridge, close-set; feet stand on its boards (0.02 over the deck line). */
export const bridgeWay = (b: Bridge): Way => {
  const n = Math.max(6, Math.ceil(far(b.from.at, b.to.at) / 0.9));
  return { id: b.id, kind: "bridge", pts: Array.from({ length: n + 1 }, (_, i) => add(deck(b, i / n), [0, 0.02, 0])), wide: Math.max(0.3, b.wide / 2 - 0.35) };
};
for (const b of BRIDGES) door(`${b.id}:a`, b.from.rock, b.from.body, b.from.at), door(`${b.id}:b`, b.to.rock, b.to.body, b.to.at);
for (const s of STAIRS) door(`${s.id}:lo`, s.rock, s.from, s.treads[0]), door(`${s.id}:hi`, s.rock, s.to, s.treads[s.treads.length - 1]);
let joinedNet: { doors: number; joined: number; shut: number; terraces: number } | null = null;
/**
 * Doors on one terrace joined over it where the ring is open between them: the old network's last step, made only when
 * asked (the errands walk the lead's ways, net.ts; this is kept for its check and for `route`).
 */
export const network = () => {
  if (joinedNet) return joinedNet;
  for (const b of BRIDGES) link(`${b.id}:a`, `${b.id}:b`, bridgeWay(b));
  for (const s of STAIRS) link(`${s.id}:lo`, `${s.id}:hi`, { id: s.id, kind: "stair", pts: s.treads, wide: 0.7 });
  const byTerrace = new Map<string, Door[]>();
  for (const d of DOORS.values()) (byTerrace.get(d.terrace) ?? byTerrace.set(d.terrace, []).get(d.terrace)!).push(d);
  let joined = 0;
  let shut = 0;
  for (const [id, list] of byTerrace) {
    const [rock, body] = id.split(":");
    const t = terrace(rock, +body);
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const pts = crossTerrace(t, list[i].at, list[j].at);
        if (!pts) {
          shut++;
          continue;
        }
        link(list[i].id, list[j].id, { id: `${id}:${list[i].id}>${list[j].id}`, kind: "terrace", pts, wide: 0.5 });
        joined++;
      }
  }
  joinedNet = { doors: DOORS.size, joined, shut, terraces: byTerrace.size };
  return joinedNet;
};
/**
 * Every door one can reach from `from` within `most` ways, with how one gets there: breadth first, so the fewest ways.
 * `path(tree, to)` reads the ways off it.
 */
export const reachable = (from: string, most: number) => {
  network();
  const tree = new Map<string, { n: number; via: Link | null; prev: string | null }>([[from, { n: 0, via: null, prev: null }]]);
  const todo = [from];
  for (let h = 0; h < todo.length; h++) {
    const at = todo[h];
    const n = tree.get(at)!.n;
    if (n >= most) continue;
    for (const l of LINKS.get(at) ?? []) if (!tree.has(l.to)) tree.set(l.to, { n: n + 1, via: l, prev: at }), todo.push(l.to);
  }
  return tree;
};
export const path = (tree: ReturnType<typeof reachable>, to: string): Way[] | null => {
  if (!tree.has(to)) return null;
  const out: Way[] = [];
  for (let at: string | null = to; at && tree.get(at)!.via; at = tree.get(at)!.prev) out.unshift(tree.get(at)!.via!.way);
  return out;
};
/** The way from door to door with the fewest ways in it, or null. */
export const route = (from: string, to: string, most = 400) => path(reachable(from, most), to);

// ── places that are not on the network: skins, the Ribs' street, the wing bone, the jaw ─────
/** How high the hide stands at a point, as the cloth shader moves it (`cloth.ts`: blow 0.12). */
/** `plan.fromSkin` with the engine's trigonometry, for every picture: same rim, same sag. */
const onHide = (s: Skin, x: number, z: number) => {
  const q = Math.atan2(z - s.z, x - s.x) - s.face;
  const [c, d] = [Math.cos(q) / s.a, Math.sin(q) / s.b];
  const rim = (1 - 0.035 + 0.035 * Math.cos(q * 2 + s.seed) + 0.025 * Math.sin(q * 3 + s.seed * 2)) / Math.hypot(c, d);
  const k = Math.hypot(x - s.x, z - s.z) / rim;
  return { k, y: s.y - 0.02 * (s.a + s.b) * (1 - Math.min(1, k) ** 2) };
};
/**
 * The hides' wave as it stands (audit A37, 29 Dec: its phase was the whole elapsed time times the wind, so a change of
 * weather threw it forward by hundreds of radians at once). As the cloth and the tents read it (look.ts): the phase is
 * `swayPhase(time, windT)`, windT the wind added up over time, and the wind eases to the weather's (`windStep`). Life's
 * tick takes both from the world's shared values, or adds them up itself where there is no world (`stepWave`); windT
 * null: nobody drives it (Node checks), and the hide is worked out from the time at a steady wind.
 */
export const WAVE: { windT: number | null; wind: number } = { windT: null, wind: 0.35 };
export const stepWave = (dt: number, to: number) => {
  const d = Math.max(0, Math.min(dt, 0.25));
  ({ wind: WAVE.wind, windT: WAVE.windT } = windStep(WAVE.wind, to, WAVE.windT ?? 0, d));
};
export const skinY = (s: Skin, x: number, z: number, t: number, wind = 0.35) => {
  const { k, y } = onHide(s, x, z);
  if (WAVE.windT !== null) wind = WAVE.wind;
  const w = swayPhase(t, WAVE.windT ?? wind * t) + s.n * 1.7;
  // Drawing only, every picture: the engine's sine is fine here (nothing of the layout hangs on it).
  const b = Math.sin(x * 0.16 + w) * Math.sin(z * 0.13 - w * 0.7) + 0.5 * Math.sin(x * 0.33 - z * 0.29 + w * 1.9);
  return y + b * (1 - clamp(k)) * 0.12 * (0.4 + wind);
};
export const skinPoint = (s: Skin, q: number, k: number) => onSkin(s, q, k);
/** The street under the Ribs: its middle line, and how far to each side one walks between the stalls. */
export const RIBS_WAY: Way = { id: "rib-street", kind: "bridge", pts: RIB_STREET.map((p) => [p[0], p[1], p[2]] as P3), wide: 3.6 };
/** The wing bone's boardwalk, as `bones.ts` lays it: along the bone's back, planks 0.25 thick. */
export const wingAlong = (t: number): P3 => {
  const s = WING_BONE;
  const p = lerp3(s.a, s.b, t);
  return [p[0], p[1] + 1.6 * sin(Math.PI * t) + s.r * 0.97 + 0.25, p[2]];
};
export const WING_WAY: Way = { id: "wing-walk", kind: "bridge", pts: Array.from({ length: 41 }, (_, i) => wingAlong(0.12 + (0.76 * i) / 40)), wide: 1.5 };
/** The jaw's planks, end to end. */
export const JAW_WAY: Way = { id: "jaw-walk", kind: "bridge", pts: JAW_DECK.planks.flatMap((p, i) => (i ? [add(p.b, [0, 0.25, 0])] : [add(p.a, [0, 0.25, 0]), add(p.b, [0, 0.25, 0])])), wide: 0.8 };
export const PLACES_OFF: Way[] = [RIBS_WAY, WING_WAY, JAW_WAY];

// ── footing ──────────────────────────────────────────────────────────
/** Every mass that is not lying aside, in cells by how far it reaches (`plan.near` goes by whole rocks, whose middle can
 * be far from a mass of theirs, as on the Skull's spire). */
const BCELL = 30;
const bodies = new Map<string, Body[]>();
for (const k of ROCKS)
  for (const b of k.bodies) {
    if (b.aside) continue;
    const r = reach(b) + 1;
    for (let i = Math.floor((b.x - r) / BCELL); i <= Math.floor((b.x + r) / BCELL); i++)
      for (let j = Math.floor((b.z - r) / BCELL); j <= Math.floor((b.z + r) / BCELL); j++) {
        const key = `${i},${j}`;
        (bodies.get(key) ?? bodies.set(key, []).get(key)!).push(b);
      }
  }
export const bodiesAt = (x: number, z: number) => bodies.get(`${Math.floor(x / BCELL)},${Math.floor(z / BCELL)}`) ?? [];

/** Deck segments of bridges and stairs and the off-network walks, in cells, for asking quickly what is under a point. */
const CELL = 24;
const segs = new Map<string, { a: P3; b: P3; wide: number }[]>();
const addSeg = (a: P3, b: P3, wide: number) => {
  const [x0, x1] = [Math.min(a[0], b[0]) - wide, Math.max(a[0], b[0]) + wide];
  const [z0, z1] = [Math.min(a[2], b[2]) - wide, Math.max(a[2], b[2]) + wide];
  for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
    for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
      const key = `${i},${j}`;
      (segs.get(key) ?? segs.set(key, []).get(key)!).push({ a, b, wide });
    }
};
// Every walk the lead built (ways.ts): its bridges, stairs, gangways onto the skins and the walks on bone, as drawn.
for (const w of WALKS) for (let i = 0; i < w.pts.length - 1; i++) addSeg(w.pts[i], w.pts[i + 1], w.wide / 2);
for (const w of PLACES_OFF) for (let i = 0; i < w.pts.length - 1; i++) addSeg(w.pts[i], w.pts[i + 1], w.id === "rib-street" ? 9 : w.wide + 0.4);
/**
 * Is a point in the room of a walk (a bridge deck, a stair, a jetty) or of whoever is on it: within its width and a
 * little more, from a little under it to a head and a half over it?
 */
export const onWalks = (p: P3, room: number) => {
  for (const s of segs.get(`${Math.floor(p[0] / CELL)},${Math.floor(p[2] / CELL)}`) ?? []) {
    const [dx, dz] = [s.b[0] - s.a[0], s.b[2] - s.a[2]];
    const l = dx * dx + dz * dz;
    const u = l ? clamp(((p[0] - s.a[0]) * dx + (p[2] - s.a[2]) * dz) / l) : 0;
    const q = lerp3(s.a, s.b, u);
    if (Math.hypot(q[0] - p[0], q[2] - p[2]) <= s.wide + room && p[1] > q[1] - 0.6 - room && p[1] < q[1] + 2.2 + room) return true;
  }
  return false;
};
/** A walk made elsewhere (a swing's jetty): its line at foot height and half its width, for the footing. */
export const addWalk = (pts: P3[], wide: number) => {
  for (let i = 0; i < pts.length - 1; i++) addSeg(pts[i], pts[i + 1], wide);
};
/**
 * What is under a foot: the height of the nearest surface at or a little under `p`, or null when there is none within
 * `drop`. Asks crowns of rock, bridge decks and stairs (as their tread lines), the skins and the walks on bone; never a
 * route.
 */
export const footing = (p: P3, t = 0, drop = 0.4, rise = 0.3): number | null => {
  let best: number | null = null;
  const take = (y: number) => {
    if (y <= p[1] + rise && y >= p[1] - drop && (best === null || Math.abs(y - p[1]) < Math.abs(best - p[1]))) best = y;
  };
  for (const [dx, dz] of [[0, 0], [FOOT, 0], [-FOOT, 0], [0, FOOT], [0, -FOOT]])
    for (const b of bodiesAt(p[0] + dx, p[2] + dz)) {
      const y = topAt(b, p[0] + dx, p[2] + dz);
      if (Number.isFinite(y)) take(y);
    }
  for (const s of segs.get(`${Math.floor(p[0] / CELL)},${Math.floor(p[2] / CELL)}`) ?? []) {
    const [dx, dz] = [s.b[0] - s.a[0], s.b[2] - s.a[2]];
    const l = dx * dx + dz * dz;
    const u = l ? clamp(((p[0] - s.a[0]) * dx + (p[2] - s.a[2]) * dz) / l) : 0;
    const q = lerp3(s.a, s.b, u);
    if (Math.hypot(q[0] - p[0], q[2] - p[2]) <= s.wide) take(q[1]);
  }
  for (const s of SKINS) {
    const { k } = fromSkin(s, p[0], p[2]);
    if (k < 0.985) take(skinY(s, p[0], p[2], t));
  }
  const a = arenaFooting(p, drop, rise);
  if (a !== null) take(a);
  return best;
};
export { pathLength };
/**
 * The same question as `footing`, answered yes or no and quickly: is there a surface between `drop` under and `rise`
 * over the feet? The cheap surfaces first (walks, hides), the crowns of rock last and only those high enough to reach.
 */
export const stands = (p: P3, t = 0, drop = 0.4, rise = 0.3): boolean => {
  const ok = (y: number) => y <= p[1] + rise && y >= p[1] - drop;
  for (const s of segs.get(`${Math.floor(p[0] / CELL)},${Math.floor(p[2] / CELL)}`) ?? []) {
    const [dx, dz] = [s.b[0] - s.a[0], s.b[2] - s.a[2]];
    const l = dx * dx + dz * dz;
    const u = l ? clamp(((p[0] - s.a[0]) * dx + (p[2] - s.a[2]) * dz) / l) : 0;
    const q = lerp3(s.a, s.b, u);
    if (Math.hypot(q[0] - p[0], q[2] - p[2]) <= s.wide && ok(q[1])) return true;
  }
  for (const s of SKINS) {
    if (Math.abs(p[0] - s.x) > s.a * 1.15 || Math.abs(p[2] - s.z) > s.a * 1.15 || Math.abs(p[1] - s.y) > s.a * 0.1 + 2) continue;
    if (fromSkin(s, p[0], p[2]).k < 0.985 && ok(skinY(s, p[0], p[2], t))) return true;
  }
  for (const [dx, dz] of [[0, 0], [FOOT, 0], [-FOOT, 0], [0, FOOT], [0, -FOOT]])
    // (no body is passed over by its `top`: a crown bulges over it, and stands said no where footing found the crown
    // at the feet, Hostile Audit 2)
    for (const b of bodiesAt(p[0] + dx, p[2] + dz)) {
      const y = topAt(b, p[0] + dx, p[2] + dz);
      if (Number.isFinite(y) && ok(y)) return true;
    }
  return arenaFooting(p, drop, rise) !== null;
};
/** For probes: every surface under or over a point within `room` up and down, and what it is. */
export const under = (p: P3, t = 0, room = 3): string[] => {
  const out: string[] = [];
  for (const b of bodiesAt(p[0], p[2])) {
    const y = topAt(b, p[0], p[2]);
    if (Number.isFinite(y) && Math.abs(y - p[1]) < room) out.push(`crown seed ${b.seed} ${y.toFixed(2)}`);
  }
  for (const s of segs.get(`${Math.floor(p[0] / CELL)},${Math.floor(p[2] / CELL)}`) ?? []) {
    const [dx, dz] = [s.b[0] - s.a[0], s.b[2] - s.a[2]];
    const l = dx * dx + dz * dz;
    const u = l ? clamp(((p[0] - s.a[0]) * dx + (p[2] - s.a[2]) * dz) / l) : 0;
    const q = lerp3(s.a, s.b, u);
    const off = Math.hypot(q[0] - p[0], q[2] - p[2]);
    if (Math.abs(q[1] - p[1]) < room && off < s.wide + 2) out.push(`walk off ${off.toFixed(2)}/${s.wide.toFixed(2)} ${q[1].toFixed(2)}`);
  }
  const a = arenaFooting(p, room, room);
  if (a !== null) out.push(`arena ${a.toFixed(2)}`);
  void t;
  return out;
};
