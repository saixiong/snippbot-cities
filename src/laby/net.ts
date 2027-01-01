/**
 * The living roads: one network of branches, vines and roots. Nodes are places where they have grown together, ways
 * run between them. What is drawn, who walks where, what is held up and every check about routes read this list.
 */
import {
  clamp,
  curve,
  dice,
  far,
  flat,
  lengthOf,
  mix,
  mul,
  add,
  nearest,
  noise,
  polar,
  smooth,
  TAU,
  turnGap,
  turnOf,
  last, type V3,
} from "./base";
import {
  ANWE,
  BOUGHS,
  COIL,
  coilAt,
  coilTurn,
  COUNTER,
  counterTurn,
  thirdTurn,
  FOOT,
  ELDERS,
  elderMid,
  elderMost,
  girth,
  GREAT_CAPS,
  HOOPS,
  layerAt,
  LIMBS,
  rootAt,
  ROOTS,
  SPOKES,
  trunkAt,
  type Elder,
  type GreatCap,
} from "./plan";
import { spillTop } from "./spill";

export type Kind = "branch" | "vine" | "root";
export type Hours = "always" | "day" | "night";
export interface Node {
  id: number;
  p: V3;
  /** the living thing it has grown on: anwe, a bough, a limb, an Elder, a cap, a prop, or another way */
  on: string;
  /** what one calls it, when it is more than a fork */
  name?: string;
}
export interface Way {
  id: number;
  kind: Kind;
  a: number;
  b: number;
  /** the middle of what one walks on */
  pts: V3[];
  /** its whole width at both ends */
  w: [number, number];
  hours: Hours;
  /** narrower than the three kinds of road: the last piece to somebody's door */
  lane: boolean;
  steps: boolean;
  /** how it is grown: over a gap, round a trunk, along a bough, round a rim */
  form: "span" | "coil" | "along" | "ring" | "root" | "twig";
  /** what bears it on its way, besides its two ends */
  on: string | null;
  long: number;
  /** a day-way or night-way turns over at its own minute */
  shift: number;
}
/** Steeper than this and it is grown into steps; steeper than the second nobody can walk it. */
export const GENTLE = 0.42;
export const STEEP = 1.05;
/** The steepest stretch of a line, over a few steps at a time. */
export const slopeOf = (pts: readonly V3[]) => {
  let m = 0;
  const whole = lengthOf(pts);
  for (let i = 0, j = 0; i < pts.length; i++) {
    let run = 0;
    for (j = i; j < pts.length - 1 && run < Math.min(3.4, whole); j++) run += far(pts[j], pts[j + 1]);
    if (run < Math.min(3.4, whole) - 0.01) break;
    // a turn on the spot is no slope: the way itself is measured, not the gap from end to end
    let level = 0;
    for (let k = i; k < j; k++) level += flat(pts[k], pts[k + 1]);
    m = Math.max(m, Math.abs(pts[j][1] - pts[i][1]) / (level || 1e-3));
  }
  return m;
};

// ── the hours of the ways ────────────────────────────────────────────
export const DAWN = 5.6;
export const DUSK = 18;
/** How far a way is unfurled, 0 folded to 1 open. It takes about half an hour. */
export const openAt = (w: Pick<Way, "hours" | "shift">, hour: number) => {
  if (w.hours === "always") return 1;
  const h = ((hour % 24) + 24) % 24;
  const day = smooth(DAWN + w.shift, DAWN + 0.45 + w.shift, h) * (1 - smooth(DUSK + w.shift, DUSK + 0.45 + w.shift, h));
  if (w.hours === "day") return day;
  // A night-way waits until the day-ways are safely folded, and is gone before they open.
  const on = Math.max(smooth(DUSK + 1.2 + w.shift, DUSK + 1.7 + w.shift, h), 1 - smooth(DAWN - 1.4 + w.shift, DAWN - 0.9 + w.shift, h));
  return on;
};

const nodes: Node[] = [];
const ways: Way[] = [];
// ── where the ways are: cells of the ground, each listing what passes over it ──
const CELL = 16;
const cells = new Map<number, number[]>();
const cellKey = (i: number, j: number) => (i + 512) * 2048 + j + 512;
const index = (w: Way) => {
  for (const p of w.pts) {
    const k = cellKey(Math.floor(p[0] / CELL), Math.floor(p[2] / CELL));
    const c = cells.get(k);
    if (!c) cells.set(k, [w.id]);
    else if (c[c.length - 1] !== w.id) c.push(w.id);
  }
};
let stamp = 0;
const seen: number[] = [];
/** The ways that may come within `r` of a point, seen from above: a few more than do, never fewer. */
export const waysNear = (x: number, z: number, r: number): Way[] => {
  stamp++;
  const out: Way[] = [];
  const [i0, i1, j0, j1] = [Math.floor((x - r) / CELL) - 1, Math.floor((x + r) / CELL) + 1, Math.floor((z - r) / CELL) - 1, Math.floor((z + r) / CELL) + 1];
  for (let i = i0; i <= i1; i++)
    for (let j = j0; j <= j1; j++)
      for (const id of cells.get(cellKey(i, j)) ?? [])
        if (seen[id] !== stamp) {
          seen[id] = stamp;
          out.push(ways[id]);
        }
  return out;
};
const ELDER_CELL = 32;
const elderCells = new Map<number, Elder[]>();
for (const e of ELDERS) {
  const k = cellKey(Math.floor(e.x / ELDER_CELL), Math.floor(e.z / ELDER_CELL));
  elderCells.set(k, [...(elderCells.get(k) ?? []), e]);
}
const eldersNear = (x: number, z: number) => {
  const out: Elder[] = [];
  const [i, j] = [Math.floor(x / ELDER_CELL), Math.floor(z / ELDER_CELL)];
  // two cells round: a leaning Elder's top can stand forty units from its foot
  for (let a = i - 2; a <= i + 2; a++) for (let b = j - 2; b <= j + 2; b++) for (const e of elderCells.get(cellKey(a, b)) ?? []) out.push(e);
  return out;
};
const node = (p: V3, on: string, name?: string) => {
  nodes.push({ id: nodes.length, p, on, ...(name && { name }) });
  return nodes.length - 1;
};
const way = (
  a: number,
  b: number,
  pts: V3[],
  o: { kind: Kind; w: number | [number, number]; form: Way["form"] } & Partial<Pick<Way, "hours" | "lane" | "on">>,
) => {
  pts[0] = nodes[a].p;
  pts[pts.length - 1] = nodes[b].p;
  const id = ways.length;
  const w: [number, number] = typeof o.w === "number" ? [o.w, o.w] : o.w;
  ways.push({
    ...{ id, kind: o.kind, a, b, pts, w, form: o.form },
    ...{ hours: o.hours ?? "always", lane: o.lane ?? false, on: o.on ?? null },
    ...{ steps: slopeOf(pts) > GENTLE, long: lengthOf(pts), shift: dice(id * 3 + 1) * 0.35 },
  });
  index(ways[id]);
  return id;
};
/** Cuts a way at a distance along it, and gives the fork that grew there. */
const cut = (id: number, d: number): number => {
  const w = ways[id];
  if (d < 2.5) return w.a;
  if (d > w.long - 2.5) return w.b;
  let run = 0;
  let i = 1;
  for (; i < w.pts.length; i++) {
    const l = far(w.pts[i - 1], w.pts[i]);
    if (run + l >= d) break;
    run += l;
  }
  const t = (d - run) / far(w.pts[i - 1], w.pts[i]);
  const p: V3 = [0, 1, 2].map((j) => mix(w.pts[i - 1][j], w.pts[i][j], t)) as V3;
  const n = node(p, w.on ?? `way-${w.kind}`);
  const f = d / w.long;
  const mid = mix(w.w[0], w.w[1], f);
  const rest = [p, ...w.pts.slice(i)];
  const b = w.b;
  const w1 = w.w[1];
  Object.assign(w, { b: n, pts: [...w.pts.slice(0, i), p], w: [w.w[0], mid], long: d });
  way(n, b, rest, { kind: w.kind, w: [mid, w1], form: w.form, hours: w.hours, lane: w.lane, on: w.on });
  return n;
};
/** The nearest point on ways of a sort, cut there. */
const tap = (q: V3, ok: (w: Way) => boolean, most: number): number | null => {
  let best: { id: number; d: number; off: number } | null = null;
  for (const w of waysNear(q[0], q[2], most + 1)) {
    if (!ok(w)) continue;
    const n = nearest(w.pts, q);
    if (n.off < (best?.off ?? most)) best = { id: w.id, d: n.d, off: n.off };
  }
  return best && cut(best.id, best.d);
};

// ── what one must not grow through ───────────────────────────────────
/**
 * How near a line comes to the trunks, apart from those it belongs to. Below 0 it runs through one. With `below`, it
 * stops as soon as the line comes nearer than that (the answer is then some value under it): for callers that only
 * compare with it, the same yes or no, sooner.
 */
/**
 * How far an Elder's middle leans from its foot at most, either way, up to four over its top (sampled every unit, with a
 * unit to spare): clearOf passes by an Elder whose foot is farther than that beyond its 30-unit box without asking its
 * middle, which the box would have refused anyway.
 */
const leanOf = new Map<Elder, number>();
const leanMost = (e: Elder) => {
  let l = leanOf.get(e);
  if (l === undefined) {
    l = 0;
    for (let y = -10; y <= e.h + 5; y += 1) {
      const m = elderMid(e, y);
      l = Math.max(l, Math.abs(m[0] - e.x), Math.abs(m[2] - e.z));
    }
    leanOf.set(e, (l += 1));
  }
  return l;
};
export const clearOf = (pts: readonly V3[], w: number, but: readonly string[], below = -Infinity) => {
  let least = Infinity;
  const anwe = !but.includes("anwe");
  for (const p of pts) {
    if (least < below) return least;
    if (anwe && p[1] < ANWE.split) least = Math.min(least, Math.hypot(p[0], p[2]) - girth(p[1], turnOf(p)) - 3 - w / 2);
    for (const e of eldersNear(p[0], p[2])) {
      if (but.includes(e.id) || p[1] > e.h + 4) continue;
      const lean = 30 + leanMost(e);
      if (Math.abs(p[0] - e.x) > lean || Math.abs(p[2] - e.z) > lean) continue;
      const m = elderMid(e, p[1]);
      if (Math.abs(p[0] - m[0]) > 30 || Math.abs(p[2] - m[2]) > 30) continue;
      // the bark's own width at that height: it flares at the foot and swells round homes
      least = Math.min(least, Math.hypot(p[0] - m[0], p[2] - m[2]) - elderMost(e, Math.max(0, p[1])) - w / 2);
    }
    for (const c of GREAT_CAPS) {
      if (but.includes(c.id)) continue;
      const d = Math.hypot(p[0] - c.x, p[2] - c.z);
      least = Math.min(least, p[1] > c.y - c.r * 0.34 - 3 && p[1] < c.y + c.dome + 4 ? d - c.r - w / 2 : d - c.stalk * 1.4 - w / 2);
    }
  }
  return least;
};
/** Whether a line keeps its headroom over and under the roads there are. */
let blocker: Way | null = null;
/** The lowest and highest point of a line, kept as long as the line is the same array. */
const spans = new WeakMap<readonly V3[], [number, number]>();
export const yRange = (pts: readonly V3[]) => {
  let r = spans.get(pts);
  if (!r) {
    r = [Infinity, -Infinity];
    for (const p of pts) (r[0] = Math.min(r[0], p[1])), (r[1] = Math.max(r[1], p[1]));
    spans.set(pts, r);
  }
  return r;
};
const headroom = (pts: readonly V3[], own: readonly number[], need = 4.6, hosts: readonly string[] = []) => {
  for (let i = 1; i < pts.length - 1; i += 2)
    for (const w of waysNear(pts[i][0], pts[i][2], 14)) {
      const [lo, hi] = yRange(w.pts);
      if (pts[i][1] < lo - need || pts[i][1] > hi + need) continue;
      if (own.includes(w.a) || own.includes(w.b) || (w.on !== null && hosts.includes(w.on))) continue;
      const reach = Math.max(w.w[0], w.w[1]) / 2 + 2.4;
      for (const q of w.pts) if (Math.abs(q[1] - pts[i][1]) < need && flat(q, pts[i]) < reach) return (blocker = w), false;
    }
  return true;
};
/** Over a gap: a branch arches a little, a vine hangs. */
const span = (a: V3, b: V3, bow: number, sway = 0): V3[] => {
  const l = flat(a, b) || 1;
  const side: V3 = [(b[2] - a[2]) / l, 0, -(b[0] - a[0]) / l];
  const n = Math.max(4, Math.round(l / 3));
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const s = 4 * t * (1 - t);
    // The ends lie level on what they grow from.
    const y = mix(a[1], b[1], mix(t, smooth(0, 1, t), 0.35)) + bow * s;
    return add([mix(a[0], b[0], t), y, mix(a[2], b[2], t)], mul(side, sway * Math.sin(t * Math.PI * 2) + sway * 0.5 * s));
  });
};

// ── Anwe: roots, the coil, the boughs, the crown ─────────────────────
const crossing = new Map<string, number>();
for (let k = 0; k < SPOKES; k++)
  for (let h = 0; h < HOOPS.length; h++) crossing.set(`${k}/${h}`, node(rootAt(k, HOOPS[h]), h ? "way-root" : "anwe"));
for (const r of ROOTS) {
  const [a, b] = r.ends.map(([k, h]) => crossing.get(`${k}/${h}`)!);
  way(a, b, [...r.pts], { kind: "root", w: r.w, form: "root", on: r.id.startsWith("hoop-0") ? "anwe" : null });
}
/** Round a trunk from one height to another. */
const coil = (from: number, to: number, at: (y: number) => V3, step = 2.6) => {
  const n = Math.max(3, Math.ceil(Math.abs(to - from) / step));
  return Array.from({ length: n + 1 }, (_, i) => at(mix(from, to, i / n)));
};
export const NODE: Record<string, number> = {};
{
  const foot = tap(coilAt(COIL.from), (w) => w.on === "anwe", 60)!;
  const start = node(coilAt(COIL.from), "anwe", "The Foot of the Coil");
  way(foot, start, span(nodes[foot].p, nodes[start].p, 0), { kind: "root", w: 9, form: "root", on: "anwe" });
  const stops = [
    ...BOUGHS.map((b) => ({ y: b.y, id: b.id, name: `${b.name} Plaza` })),
    { y: COIL.to, id: "top", name: "The Head of the Coil" },
  ].sort((a, b) => a.y - b.y);
  let last = start;
  let y = COIL.from;
  for (const s of stops) {
    const n = node(coilAt(s.y), "anwe", s.name);
    way(last, n, coil(y, s.y, coilAt, 0.55), { kind: "vine", w: COIL.w, form: "coil", on: "anwe" });
    NODE[s.id] = last = n;
    y = s.y;
  }
}
// The lattice round the trunk: a lesser vine on the far side of the coil, and one that winds against both.
{
  const wind = (from: number, to: number, w: number, turn: (y: number) => number, name: string) => {
    const at = (y: number): V3 => polar(turn(y), girth(y, turn(y)) + COIL.off + 0.4, y);
    /** where it meets what winds there already */
    const meet: { y: number; n: number }[] = [];
    const with_ = [coilTurn, ...(name === "counter" ? [thirdTurn] : [])];
    for (const other of with_) {
      let was = turnGap(turn(from), other(from));
      for (let y = from + 0.25; y <= to; y += 0.25) {
        const g = turnGap(turn(y), other(y));
        if (was * g < 0 && Math.abs(g - was) < 1) {
          const p = at(y);
          const n = tap(p, (x) => x.on === "anwe" && x.form === "coil", 3);
          if (n !== null && !meet.some((m) => Math.abs(m.y - y) < 3)) meet.push({ y, n });
        }
        was = g;
      }
    }
    if (name === "third") {
      const [lo, hi] = [tap(at(from), (x) => x.on === "anwe", 60)!, tap(at(to), (x) => x.on === "anwe", 60)!];
      meet.push({ y: from, n: lo }, { y: to, n: hi });
    }
    meet.sort((a, b) => a.y - b.y);
    for (let i = 1; i < meet.length; i++) {
      const [a, b] = [meet[i - 1], meet[i]];
      if (a.n === b.n) continue;
      const pts = coil(nodes[a.n].p[1], nodes[b.n].p[1], at, 0.6);
      way(a.n, b.n, pts, { kind: "vine", w, form: "coil", on: "anwe" });
    }
  };
  wind(26, 284, 3.2, thirdTurn, "third");
  wind(COUNTER.from, COUNTER.to, COUNTER.w, counterTurn, "counter");
}
for (const b of BOUGHS) {
  // along the bough, in two parts, so that one can meet others halfway
  const half = Math.floor(b.pts.length * 0.52);
  const mid = node(b.pts[half], b.id);
  const tip = node(last(b.pts), b.id, `${b.name} Tip`);
  const from = nodes[NODE[b.id]].p;
  way(NODE[b.id], mid, curve([from, ...b.pts.slice(3, half - 1).filter((_, i) => i % 3 === 0), b.pts[half]], 3), {
    ...{ kind: "branch", w: [15.5, 12], form: "along", on: b.id },
  });
  way(mid, tip, b.pts.slice(half), { kind: "branch", w: [12, 7], form: "along", on: b.id });
  NODE[`${b.id}/mid`] = mid;
  NODE[`${b.id}/tip`] = tip;
}
// The crown: nine streets from the head of the coil, joined by hanging vines into two rings.
{
  const ends: number[] = [];
  const mids: number[] = [];
  const headRing: number[] = [];
  for (const [k, l] of LIMBS.entries()) {
    const h = Math.floor(l.pts.length * 0.5);
    const at = polar(l.turn, girth(ANWE.split) + 7.2, COIL.to);
    const root = k ? node(at, "anwe") : NODE.top;
    headRing.push(root);
    const mid = node(l.pts[h], l.id);
    const end = node(last(l.pts), l.id);
    way(root, mid, curve([nodes[root].p, ...l.pts.slice(7, h - 1).filter((_, i) => i % 3 === 0), l.pts[h]], 3), {
      ...{ kind: "branch", w: [11, 9], form: "along", on: l.id },
    });
    way(mid, end, l.pts.slice(h), { kind: "branch", w: [9, 6], form: "along", on: l.id });
    ends.push(end);
    mids.push(mid);
    NODE[`${l.id}/tip`] = end;
  }
  for (let k = 0; k < 9; k++) {
    const j = (k + 1) % 9;
    const [a, b] = [nodes[headRing[k]].p, nodes[headRing[j]].p];
    const ta = turnOf(a);
    const arc = Array.from({ length: 7 }, (_, i) =>
      polar(ta + turnGap(ta, turnOf(b)) * (i / 6), girth(ANWE.split) + 7.6, mix(a[1], b[1], i / 6)),
    );
    way(headRing[k], headRing[j], arc, { kind: "branch", w: 7, form: "ring", on: "anwe" });
    const hang = (p: number, q: number, w: number, hours: Hours) =>
      way(p, q, span(nodes[p].p, nodes[q].p, -flat(nodes[p].p, nodes[q].p) * 0.07), { kind: "vine", w, form: "span", hours });
    hang(mids[k], mids[j], 4, "always");
    hang(ends[k], ends[j], 3, k % 2 === 0 ? "always" : k % 4 === 1 ? "day" : "night");
    // Rungs across, by day or by night only.
    if (k % 2) hang(mids[k], ends[j], 3, "day");
    else if (k < 8) hang(ends[k], mids[j], 3, "night");
  }
  NODE.ends0 = ends[0];
}
/** Roots of the crown that hang down to a bough and have grown thick: the way up beside the coil. */
export interface Prop {
  id: string;
  x: number;
  z: number;
  low: number;
  top: number;
  r: number;
}
export const PROPS: Prop[] = [];
for (const [i, bough] of ["firstwater", "tumble", "song"].entries()) {
  const b = BOUGHS.find((x) => x.id === bough)!;
  const at = b.pts[Math.floor(b.pts.length * (0.34 + i * 0.05))];
  // the limb that runs over it
  let best = { off: Infinity, p: at, k: 0, d: 0 };
  for (const [k, l] of LIMBS.entries()) {
    const n = nearest(l.pts, at, true);
    if (n.off < best.off) best = { off: n.off, p: n.p, k, d: n.d };
  }
  const id = `prop-${i}`;
  const r = 2.6;
  const [x, z] = [best.p[0], best.p[2]];
  const low = at[1];
  const top = best.p[1];
  PROPS.push({ id, x, z, low, top, r });
  const lo = tap([x, low, z], (w) => w.on === b.id, 60)!;
  const hi = tap(best.p, (w) => w.on === LIMBS[best.k].id, 30)!;
  const t0 = turnOf([nodes[lo].p[0] - x, 0, nodes[lo].p[2] - z]);
  const ring = r + 2;
  const y0 = nodes[lo].p[1] + 0.4;
  const y1 = nodes[hi].p[1] - 0.6;
  const turns = (y1 - y0) / (TAU * ring * 0.78);
  const pts = coil(y0, y1, (y) => {
    const p = polar(t0 + ((y - y0) / (y1 - y0)) * turns * TAU, ring, y);
    return [p[0] + x, y, p[2] + z];
  }, 0.7);
  const a = node(pts[0], id);
  const c = node(last(pts), id, i ? undefined : "The Last Stair");
  way(a, c, pts, { kind: "vine", w: 2.2, form: "coil", on: id });
  way(lo, a, span(nodes[lo].p, pts[0], 0), { kind: "vine", w: 2.6, form: "span" });
  way(c, hi, span(last(pts), nodes[hi].p, 0), { kind: "vine", w: 2.6, form: "span" });
}

// ── rings: round an Elder or the rim of a cap ────────────────────────
interface Ring {
  id: string;
  /** node and turn, in order round it */
  at: { n: number; turn: number }[];
  point: (turn: number) => V3;
  host: string;
  kind: Kind;
  w: number;
}
const rings: Ring[] = [];
const ringOf = (id: string, host: string, kind: Kind, w: number, point: (turn: number) => V3): Ring => {
  const r: Ring = { id, at: [], point, host, kind, w };
  rings.push(r);
  return r;
};
/** A place on a ring, or the one that is there already. */
const onto = (r: Ring, turn: number) => {
  const p = r.point(turn);
  const had = r.at.find((a) => far(nodes[a.n].p, p) < 2.4);
  if (had) return had.n;
  const n = node(p, r.host);
  r.at.push({ n, turn: ((turn % TAU) + TAU) % TAU });
  return n;
};
const RAMP = 2.6;
/** The coil round an Elder. */
export const rampAt = (e: Elder, turn: number, y: number): V3 => {
  const m = elderMid(e, y);
  const r = elderMost(e, y) + RAMP / 2 + 0.3;
  return [m[0] + Math.sin(turn) * r, y, m[2] + Math.cos(turn) * r];
};
interface Stand {
  e: Elder;
  foot: Ring;
  decks: Ring[];
}
const stands: Stand[] = ELDERS.map((e) => {
  const ring = (name: string, y: number, kind: Kind) => ringOf(`${e.id}/${name}`, e.id, kind, RAMP, (t) => rampAt(e, t, y));
  return {
    e,
    foot: ring("foot", FOOT, "root"),
    decks: e.decks.map((y, i) => ring(`deck-${i}`, y, "branch")),
  };
});
/** A cap's own street runs round its top, a little in from the rim. */
export const capTop = (c: GreatCap, d: number, turn = 0) => {
  const t = clamp(d / c.r);
  if (c.form === "bowl") return c.y + c.dome * (t < 0.8 ? 0.72 + 0.28 * smooth(0.72, 0.8, t) : 1);
  if (c.form === "drum") return c.y + c.dome * (t > 0.82 ? 1 : 0.8);
  if (c.form === "saucer") return c.y + c.dome * (0.4 + 0.6 * smooth(0.75, 0.88, t));
  if (c.form === "petals") return c.y + c.dome * (1 - 0.35 * t) + Math.sin(turn * 7) * 0;
  const dome = c.dome * (1 - t * t * 0.9);
  if (c.form === "steps") return c.y + spillTop(Math.sin(turn) * d, Math.cos(turn) * d, dome);
  return c.y + dome;
};
/** The seven baths of the Steeping Ring, a ring of them on its cap. */
export const bathsOn = (c: GreatCap) =>
  c.form === "petals" ? Array.from({ length: 7 }, (_, k) => ({ x: c.x + Math.sin((k / 7) * TAU) * c.r * 0.6, z: c.z + Math.cos((k / 7) * TAU) * c.r * 0.6, r: c.r * 0.16 })) : [];
export const CAP_WALK = 0.9;
const capRings = GREAT_CAPS.map((c) =>
  ringOf(`${c.id}/rim`, c.id, "vine", 3, (t) => {
    const r = c.r * CAP_WALK;
    return [c.x + Math.sin(t) * r, capTop(c, r, t) + 0.25, c.z + Math.cos(t) * r];
  }),
);
/** Round the stalk of a cap from the roots to under its hat, and out over the rim. */
const heading = (from: V3, to: V3) => Math.atan2(to[0] - from[0], to[2] - from[2]);

/** Joins two rings, if nothing is in the way. */
const join = (r: Ring, q: Ring, o: { kind: Kind; w: number; hours: Hours; bow: number }, steep = GENTLE): number | null => {
  const [ma, mb] = [r, q].map((s) => {
    const [a, b] = [s.point(0), s.point(Math.PI)];
    return [(a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2] as V3;
  });
  const h = heading(ma, mb);
  for (const [i, j] of [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4], [0.5, -0.5], [-0.5, 0.5], [0.8, 0.8], [-0.8, -0.8]]) {
    const [a, b] = [r.point(h + i), q.point(h + Math.PI + j)];
    const l = flat(a, b);
    const pts = span(a, b, o.bow * l, (dice(a[0] + b[2]) - 0.5) * (o.kind === "vine" ? 0.24 : 0.13) * l);
    if (slopeOf(pts) > steep) continue;
    if (clearOf(pts, o.w, [r.host, q.host], 0.6) < 0.6) continue;
    const near = [...r.at, ...q.at].filter((x) => far(nodes[x.n].p, a) < 6 || far(nodes[x.n].p, b) < 6).map((x) => x.n);
    if (!headroom(pts, near)) continue;
    const [na, nb] = [onto(r, h + i), onto(q, h + Math.PI + j)];
    // A place already on the ring may stand a step away: the line is grown again to where it really ends.
    const [pa, pb] = [nodes[na].p, nodes[nb].p];
    let line = span(pa, pb, o.bow * flat(pa, pb), (dice(a[0] + b[2]) - 0.5) * (o.kind === "vine" ? 0.24 : 0.13) * flat(pa, pb));
    if (slopeOf(line) > steep) line = span(pa, pb, 0);
    if (slopeOf(line) > steep || clearOf(line, o.w, [r.host, q.host], 0.3) < 0.3) return null;
    return way(na, nb, line, { kind: o.kind, w: o.w, form: "span", hours: o.hours });
  }
  return null;
};
// Each Elder stands on roots of its own that reach the great ones, two ways at least.
for (const s of stands) {
  const { e, foot } = s;
  let got = 0;
  const used = new Set<number>();
  const from = (k: number) => foot.point((k / 8) * TAU + e.n);
  const tries = Array.from({ length: 8 }, (_, k) => k)
    .flatMap((k) =>
      waysNear(from(k)[0], from(k)[2], 64)
        .filter((w) => w.kind === "root" && w.form === "root" && !w.lane)
        .sort((a, b) => a.id - b.id)
        .map((w) => ({ w: w.id, k, n: nearest(w.pts, from(k)) }))
        .filter((c) => c.n.off < 62),
    )
    .sort((a, b) => a.n.off - b.n.off);
  const dirs: number[] = [];
  for (const c of tries) {
    if (got >= 3) break;
    if (used.has(c.w)) continue;
    const a = from(c.k);
    const h = heading([e.x, 0, e.z], c.n.p);
    if (dirs.some((d) => Math.abs(turnGap(d, h)) < 0.9)) continue;
    const pts = span(a, c.n.p, 1.6, 2);
    if (clearOf(pts, 3, [e.id], 0.3) < 0.3 || slopeOf(pts) > 0.8) continue;
    used.add(c.w);
    dirs.push(h);
    const at = nearest(ways[c.w].pts, a);
    // The way may have been cut since it was measured: ask again for the nearest.
    const t = tap(at.p, (w) => w.form === "root" && !w.lane, 50)!;
    const n = onto(foot, (c.k / 8) * TAU + e.n);
    if (nodes[t].p === nodes[n].p || slopeOf(span(nodes[n].p, nodes[t].p, 1.2, 1.5)) > 0.75) continue;
    way(n, t, span(nodes[n].p, nodes[t].p, 1.2, 1.5), { kind: "root", w: [3.6, 5], form: "root", lane: true });
    got++;
  }
}
// The canopy's streets: every Elder to its neighbours. A third of them keep hours.
const tally = { always: 0, day: 0, night: 0 };
const nextHours = (free: boolean): Hours => {
  if (!free) return "always";
  return tally.day <= tally.night ? "day" : "night";
};
const linked = new Set<string>();
const link = (r: Ring, q: Ring, o: { kind: Kind; w: number; hours: Hours; bow: number }, steep?: number) => {
  const key = [r.id, q.id].sort().join("|");
  if (linked.has(key)) return false;
  if (join(r, q, o, steep) === null) return false;
  linked.add(key);
  tally[o.hours]++;
  return true;
};
const decks = [
  ...stands.flatMap((s) => s.decks),
  ...capRings,
].map((r) => {
  const [a, b] = [r.point(0), r.point(Math.PI)];
  return { r, m: [(a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2] as V3 };
});
const pairs = decks
  .flatMap((a, i) => decks.slice(i + 1).map((b) => ({ a, b, l: flat(a.m, b.m) })))
  .filter((p) => p.l < 84 && Math.abs(p.a.m[1] - p.b.m[1]) < p.l * 0.9 && p.a.r.host !== p.b.r.host)
  .sort((p, q) => p.l - q.l);
/** Nobody stands nearer to both than they do to each other. */
const neighbours = ({ a, b, l }: (typeof pairs)[number], by: number) =>
  decks.every((c) => c === a || c === b || Math.abs(c.m[1] - (a.m[1] + b.m[1]) / 2) > 14 || Math.max(flat(c.m, a.m), flat(c.m, b.m)) * by > l);
for (const p of pairs) {
  if (!neighbours(p, 1.12)) continue;
  const vine = p.a.r.kind === "vine" || p.b.r.kind === "vine" || p.l > 60 || Math.abs(p.a.m[1] - p.b.m[1]) > p.l * 0.34 || dice(p.l * 7) < 0.4;
  const w = vine ? 2.6 + dice(p.l) * 2.6 : 6 + dice(p.l + 1) * 3.4;
  link(p.a.r, p.b.r, { kind: vine ? "vine" : "branch", w, hours: "always", bow: vine ? -0.06 : 0.035 }, vine ? 0.95 : GENTLE);
}
// ── the way down from the boughs, and up to the caps ─────────────────
for (const b of BOUGHS) {
  const pillars = stands.filter((x) => x.e.bough === b.id);
  const tipNode = NODE[`${b.id}/tip`];
  const tip = nodes[tipNode].p;
  /** a clear line from a point of the bough to the top street of a pillar, round its trunk; or null */
  const reachFrom = (t: number, s: Stand) => {
    const ring = last(s.decks);
    const h = heading([s.e.x, 0, s.e.z], nodes[t].p);
    for (const k of [0, 0.5, -0.5, 1, -1]) {
      const at = ring.point(h + k);
      if (clearOf(span(nodes[t].p, at, -1.5), 2, [b.id, s.e.id], -1) >= -1) return onto(ring, h + k);
    }
    return null;
  };
  const grow = (t: number, a: number) =>
    way(t, a, span(nodes[t].p, nodes[a].p, slopeOf(span(nodes[t].p, nodes[a].p, 0)) > 0.6 ? 0 : -1.5), { kind: "branch", w: [6.4, 6], form: "span" });
  // The tip goes down to whichever pillar it can reach clear of other trees, so that nobody has to turn back there.
  const order = [...pillars].sort((x, y) => flat([x.e.x, 0, x.e.z], tip) - flat([y.e.x, 0, y.e.z], tip));
  let first: Stand | null = null;
  for (const s of order) {
    const a = reachFrom(tipNode, s);
    if (a !== null) {
      grow(tipNode, a);
      first = s;
      break;
    }
  }
  // no pillar to be had from the tip: the nearest street of any tree that can be reached clear and gently
  if (!first)
    for (const d of decks.filter((x) => x.r.host !== b.id).sort((x, y) => flat(x.m, tip) - flat(y.m, tip)).slice(0, 24)) {
      const h = heading(d.m, tip);
      const at = d.r.point(h);
      const line = span(tip, at, -1.5);
      if (slopeOf(line) > 0.95 || clearOf(line, 2, [b.id, d.r.host], -1) < -1) continue;
      const a = onto(d.r, h);
      way(tipNode, a, span(tip, nodes[a].p, -1.5), { kind: "vine", w: 3.4, form: "span" });
      first = pillars[0] ?? null;
      break;
    }
  // and if nothing at all: a vine hangs from the tip in a loop and grows back into the bough further in, so that
  // whoever walks out to the tip can go on round instead of turning back
  if (!first) {
    const along = ways.find((w) => w.on === b.id && w.form === "along" && w.b === tipNode);
    if (along && along.long > 30) {
      const back = tap(along.pts[Math.floor(along.pts.length * 0.45)], (w) => w.id === along.id, 4);
      if (back !== null) way(tipNode, back, span(tip, nodes[back].p, -6, 9), { kind: "vine", w: 2.6, form: "span" });
    }
  }
  // the other from the last third of the bough, whichever point is nearest and clear
  for (const s of order) {
    if (s === first) continue;
    const q = last(s.decks).point(heading([s.e.x, 0, s.e.z], tip));
    const t = tap(q, (w) => w.on === b.id && w.form === "along", 80);
    if (t === null) continue;
    const a = reachFrom(t, s);
    if (a !== null) grow(t, a);
  }
}
// The giant under each limb's tip holds it, and its top street is where the crown comes down.
for (const l of LIMBS)
  for (const s of stands.filter((x) => x.e.limb === l.id)) {
    const t = NODE[`${l.id}/tip`];
    const ring = last(s.decks);
    const a = onto(ring, heading([s.e.x, 0, s.e.z], nodes[t].p));
    way(t, a, span(nodes[t].p, nodes[a].p, -1.2), { kind: "branch", w: [6, 5.4], form: "span" });
  }
/** Why tries to reach the forest failed, for whoever wants to know. */
export const REACH_WHY: Record<string, Record<string, number>> = {};
// Boughs, trunk and limbs reach into the forest, and it reaches back: the whole canopy is one body.
{
  const reach = (from: (w: Way) => boolean, most: number, near: number, wide: number, key: string) => {
    const got = new Map<string, number>();
    const tries = decks
      .filter((d) => d.r.host.startsWith("elder"))
      .flatMap((d) => {
        let best = { off: Infinity, p: d.m as V3, w: ways[0] };
        for (const w of ways) {
          if (!from(w)) continue;
          const n = nearest(w.pts, d.m);
          const steep = Math.abs(n.p[1] - d.m[1]) / (flat(n.p, d.m) || 1);
          if (steep < 0.72 && n.off < best.off) best = { off: n.off, p: n.p, w };
        }
        return best.off > near && best.off < wide ? [{ d, ...best }] : [];
      })
      .sort((a, b) => a.off - b.off);
    const why: Record<string, number> = { tries: tries.length };
    const no = (k: string) => (why[k] = (why[k] ?? 0) + 1);
    for (const t of tries) {
      const host = t.w.on!;
      const along = nearest(t.w.pts, t.p).d;
      const side = Math.sign((t.d.m[0] - t.p[0]) * (t.w.pts[1][2] - t.w.pts[0][2]) - (t.d.m[2] - t.p[2]) * (t.w.pts[1][0] - t.w.pts[0][0]));
      const slot = host === "anwe" ? `${host}/${Math.round(turnOf(t.p) * 2.2)}/${Math.round(t.p[1] / 24)}` : `${host}/${t.w.id}/${Math.round(along / 18)}/${side}`;
      if ((got.get(slot) ?? 0) >= 1 || (got.get("") ?? 0) >= most) { no("slot"); continue; }
      for (const k of [0, 0.5, -0.5, 1, -1]) {
        const e = t.d.r.point(heading(t.d.m, t.p) + k);
        const l = flat(t.p, e);
        const thick = dice(t.off * 3) < 0.5;
        const kind: Kind = thick && Math.abs(t.p[1] - e[1]) < l * 0.36 ? "branch" : "vine";
        const line = (a: V3, b: V3) => span(a, b, kind === "branch" ? l * 0.05 : -l * 0.05, (dice(t.off) - 0.5) * 0.2 * l);
        const pts = line(t.p, e);
        if (slopeOf(pts) > 0.95) { no("steep"); continue; }
        if (clearOf(pts, 4, [host, t.d.r.host], 0.4) < 0.4) { no("clear"); continue; }
        const now = nearest(ways.find((w) => w.id === t.w.id)!.pts, t.p);
        void now;
        const own = t.d.r.at.filter((x) => far(nodes[x.n].p, e) < 6).map((x) => x.n);
        const mine = ways.filter((w) => from(w) && Math.min(far(w.pts[0], t.p), far(last(w.pts), t.p)) < 1).flatMap((w) => [w.a, w.b]);
        // The coil round the Elder hugs its trunk at the height of the deck: what arrives there meets it, not hits it.
        if (!headroom(pts.slice(3, -1), [...own, ...mine, t.w.a, t.w.b], 4.6, [t.d.r.host])) { no(`head ${blocker?.form}/${blocker?.on}/${blocker?.kind}`); continue; }
        const n = tap(t.p, from, 6);
        if (n === null) continue;
        const m = onto(t.d.r, heading(t.d.m, t.p) + k);
        const w = kind === "branch" ? 5 + dice(t.off) * 3 : 2.6 + dice(t.off) * 2;
        // the fork may have grown a step from where it was measured: the line it really takes must be gentle too
        if (slopeOf(line(nodes[n].p, nodes[m].p)) > 0.98 || clearOf(line(nodes[n].p, nodes[m].p), 3, [host, t.d.r.host], 0.2) < 0.2) { no("steep after"); continue; }
        way(n, m, line(nodes[n].p, nodes[m].p), { kind, w: kind === "branch" ? [w * 1.25, w * 0.8] : w, form: "span" });
        got.set(slot, 1);
        got.set("", (got.get("") ?? 0) + 1);
        break;
      }
    }
    tally[`${key}` as "always"] = got.get("") ?? 0;
    REACH_WHY[key] = why;
  };
  reach((w) => BOUGHS.some((b) => b.id === w.on) && w.form === "along", 34, 12, 92, "boughs");
  reach((w) => w.on === "anwe" && w.form === "coil", 30, 20, 112, "trunk");
  reach((w) => !!w.on?.startsWith("limb") && w.form === "along", 14, 12, 90, "limbs");
}
// ── up and down: the coil round each Elder, and round each stalk ─────
for (const { e, foot, decks } of stands) {
  const up = (r: Ring, q: Ring, y0: number, y1: number, seed: number, by = 0) => {
    const t0 = by + r.at.length ? r.at[Math.floor(dice(seed) * r.at.length)].turn + 0.5 : dice(seed) * TAU;
    const dir = e.n % 2 ? 1 : -1;
    const pts: V3[] = [];
    let turn = t0;
    const n = Math.ceil((y1 - y0) / 0.55);
    for (let i = 0; i <= n; i++) {
      const y = mix(y0, y1, i / n);
      pts.push(rampAt(e, turn, y));
      // never evenly: it climbs steeper and flatter as the bark allows
      // it climbs, steeper and flatter by turns, with steps where it must: no level hoops round the trunk
      if (i < n) turn += (dir * (y1 - y0)) / n / ((elderMost(e, y) + 1.7) * 0.55 * (0.85 + 0.25 * Math.sin(y * 0.061 + e.n * 1.7)));
    }
    const [a, b] = [onto(r, t0), onto(q, turn)];
    way(a, b, pts, { kind: "vine", w: RAMP, form: "coil", on: e.id });
  };
  const all = [foot, ...decks];
  const ys = [FOOT, ...e.decks];
  for (let i = 1; i < all.length; i++) {
    const lonely = all.slice(i).every((r) => r.at.length < 1) || foot.at.length < 1;
    up(all[i - 1], all[i], ys[i - 1], ys[i], e.n + i * 0.3);
    // Where no street comes in from there on up, a second coil: nobody has to turn back.
    if (lonely) up(all[i - 1], all[i], ys[i - 1], ys[i], e.n + i * 0.3, Math.PI);
  }
}
for (const [i, c] of GREAT_CAPS.entries()) {
  const ring = capRings[i];
  const base = c.stalk * 1.45;
  // where a great root passes by the stalk
  const t = tap([c.x, 8, c.z], (w) => w.kind === "root" && w.form === "root", 90)!;
  const h = heading([c.x, 0, c.z], nodes[t].p) + 0.7;
  const y0 = nodes[t].p[1];
  const y1 = c.y - c.r * 0.3;
  const r = (y: number) => mix(base, c.stalk, smooth(0, 24, y)) + 2;
  const turns = (y1 - y0) / (TAU * (c.stalk + 2) * 0.62);
  const spin = (y: number): V3 => {
    const a = h + ((y - y0) / (y1 - y0)) * turns * TAU;
    return [c.x + Math.sin(a) * r(y), y, c.z + Math.cos(a) * r(y)];
  };
  const lo = node(spin(y0), c.id);
  way(t, lo, span(nodes[t].p, nodes[lo].p, 1), { kind: "root", w: [6, 4], form: "root", lane: true });
  const hi = node(spin(y1), c.id);
  way(lo, hi, coil(y0, y1, spin, 0.7), { kind: "vine", w: 2.4, form: "coil", on: c.id });
  // Out from under the hat and over its rim, hanging from the gills.
  const a = h + turns * TAU;
  const rim = onto(ring, a + 0.9);
  const [from, to] = [nodes[hi].p, nodes[rim].p];
  const out = c.r + 2.6;
  const pt = (turn: number, d: number, y: number): V3 => [c.x + Math.sin(turn) * d, y, c.z + Math.cos(turn) * d];
  way(
    hi,
    rim,
    curve([from, pt(a + 0.12, c.r * 0.55, mix(from[1], c.y, 0.3)), pt(a + 0.32, out, mix(from[1], to[1], 0.62)), pt(a + 0.62, out, mix(from[1], to[1], 0.9)), to], 2),
    { kind: "vine", w: 2.4, form: "span", on: c.id },
  );
}

/** The ways of a ring, once all that meets it is known. */
const close = () => {
  for (const r of rings) {
    if (r.at.length < 1) continue;
    // A ring with one or two ways into it still goes all round.
    while (r.at.length < 3) {
      const t = r.at[0].turn + (r.at.length === 1 ? 2.1 : 4.2);
      const was = r.at.length;
      onto(r, t);
      if (r.at.length === was) onto(r, t + 0.5);
      if (r.at.length === was) break;
    }
    r.at.sort((a, b) => a.turn - b.turn);
    r.at.forEach((a, i) => {
      const b = r.at[(i + 1) % r.at.length];
      const gap = (((b.turn - a.turn) % TAU) + TAU) % TAU || TAU;
      const rad = flat(r.point(0), r.point(Math.PI)) / 2;
      const n = Math.max(2, Math.ceil((gap * rad) / 1.5));
      const pts = Array.from({ length: n + 1 }, (_, k) => r.point(a.turn + (gap * k) / n));
      way(a.n, b.n, pts, { kind: r.kind, w: r.w, form: "ring", on: r.host, lane: r.kind !== "vine" });
    });
  }
};

// ── a second look: nobody may depend on one way only ─────────────────
/** Which ways, when cut, part the network. Only those that are open. */
export const bridges = (list: readonly Way[], count: number, open: (w: Way) => boolean) => {
  const to: { n: number; w: number }[][] = Array.from({ length: count }, () => []);
  for (const w of list)
    if (open(w)) {
      to[w.a].push({ n: w.b, w: w.id });
      to[w.b].push({ n: w.a, w: w.id });
    }
  const seen = new Int32Array(count).fill(-1);
  const low = new Int32Array(count);
  const out = new Set<number>();
  let time = 0;
  for (let s = 0; s < count; s++) {
    if (seen[s] >= 0 || !to[s].length) continue;
    const stack = [{ n: s, by: -1, i: 0 }];
    seen[s] = low[s] = time++;
    while (stack.length) {
      const top = stack[stack.length - 1];
      const e = to[top.n][top.i++];
      if (!e) {
        stack.pop();
        const up = stack[stack.length - 1];
        if (up) {
          low[up.n] = Math.min(low[up.n], low[top.n]);
          if (low[top.n] > seen[up.n]) out.add(top.by);
        }
      } else if (e.w === top.by) continue;
      else if (seen[e.n] >= 0) low[top.n] = Math.min(low[top.n], seen[e.n]);
      else {
        seen[e.n] = low[e.n] = time++;
        stack.push({ n: e.n, by: e.w, i: 0 });
      }
    }
  }
  return out;
};
// More streets between neighbours, for the maze. These may keep hours, since the rest holds without them.
// About a third of the streets between trees keep hours (the user's text, section 2).
for (const p of pairs) {
  if (tally.day + tally.night > tally.always * 0.5) break;
  if (!neighbours(p, 2.4)) continue;
  const hours = nextHours(true);
  link(p.a.r, p.b.r, { kind: "vine", w: 2.2 + dice(p.l + 3) * 2, hours, bow: hours === "day" ? 0.03 : -0.08 }, 0.95);
}
// Between the great roots, too, vines go over the water by day or by night.
{
  const mains = ways.filter((w) => w.form === "root" && !w.lane).map((w) => ({ id: w.id, p: w.pts[w.pts.length >> 1] }));
  let n = 0;
  for (const a of mains)
    for (const b of mains) {
      if (b.id <= a.id || n >= 70) continue;
      const l = flat(a.p, b.p);
      if (l < 18 || l > 48 || dice(a.id * 3.3 + b.id) > 0.42) continue;
      const pts = span(a.p, b.p, n % 2 ? -1.2 : 1.4);
      if (clearOf(pts, 2.4, [], 0.5) < 0.5 || !headroom(pts, [ways[a.id].a, ways[a.id].b, ways[b.id].a, ways[b.id].b], 3)) continue;
      const [x, y] = [tap(a.p, (w) => w.form === "root" && !w.lane, 5), tap(b.p, (w) => w.form === "root" && !w.lane, 5)];
      if (x === null || y === null || x === y) continue;
      const hours: Hours = n % 2 ? "night" : "day";
      way(x, y, span(nodes[x].p, nodes[y].p, n % 2 ? -1.2 : 1.4), { kind: "vine", w: 2.4, form: "span", hours });
      tally[hours]++;
      n++;
    }
}
// An Elder that hangs on one way only grows a second: a root from the other side of its foot, or a vine to a
// neighbour. Rings are not closed yet, so each counts as one place: closed, it will be a loop.
{
  const rep = new Map<number, number>();
  for (const r of rings) for (const a of r.at) rep.set(a.n, r.at[0].n);
  const at = (n: number) => rep.get(n) ?? n;
  const list = ways.map((w) => ({ ...w, a: at(w.a), b: at(w.b) }));
  for (const id of bridges(list, nodes.length, (w) => w.hours === "always" && w.a !== w.b)) {
    const w = ways[id];
    const host = [nodes[w.a].on, nodes[w.b].on].find((x) => x.startsWith("elder"));
    const s = stands.find((x) => x.e.id === host);
    if (!s) continue;
    const { e, foot } = s;
    const other = nodes[w.a].on === host ? nodes[w.b].p : nodes[w.a].p;
    const was = heading([e.x, 0, e.z], other);
    let done = false;
    for (let k = 0; k < 12 && !done; k++) {
      const turn = was + Math.PI + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.32;
      const a = foot.point(turn);
      for (const r of waysNear(a[0], a[2], 80)) {
        if (r.form !== "root" || r.lane || r.id === w.id) continue;
        const n = nearest(r.pts, a);
        if (n.off > 80) continue;
        const pts = span(a, n.p, 1.2, 1.5);
        if (slopeOf(pts) > 0.9 || clearOf(pts, 3, [e.id], 0.2) < 0.2) continue;
        const t = tap(n.p, (x) => x.id === r.id, 3);
        if (t === null) continue;
        const f = onto(foot, turn);
        way(f, t, span(nodes[f].p, nodes[t].p, 1.2, 1.5), { kind: "root", w: [3.6, 5], form: "root", lane: true });
        done = true;
        break;
      }
    }
    // else a vine from one of its streets to the nearest street of another tree
    for (const ring of done ? [] : [...s.decks, foot]) {
      const near = decks.filter((d) => d.r.host !== e.id).sort((x, y) => far(x.m, ring.point(0)) - far(y.m, ring.point(0))).slice(0, 8);
      if (near.some((d) => link(ring, d.r, { kind: "vine", w: 2.6, hours: "always", bow: -0.05 }, 0.95))) break;
    }
  }
}
close();
// Where one coil is still the only way between two parts, a second one grows on the other side of the trunk.
for (const id of bridges(ways, nodes.length, (w) => w.hours === "always")) {
  const w = ways[id];
  if (w.form !== "coil" || !w.on?.startsWith("elder")) continue;
  const e = ELDERS.find((x) => x.id === w.on)!;
  const pts = w.pts.map((p): V3 => {
    const m = elderMid(e, p[1]);
    return [2 * m[0] - p[0], p[1], 2 * m[2] - p[2]];
  });
  const on = (r: Way) => r.on === e.id && r.form === "ring";
  const [a, b] = [tap(pts[0], on, 9), tap(last(pts), on, 9)];
  if (a !== null && b !== null) way(a, b, pts, { kind: "vine", w: RAMP, form: "coil", on: e.id });
}

// ── off the hats of the great caps ───────────────────────────────────
/** How deep the flesh of a great cap hangs under its edge. */
const fleshOf = (c: GreatCap) => (c.form === "deep" ? c.r * 0.5 : c.r * 0.33);
/** How much of a line runs through the flesh of a great cap, in quarters of its steps. */
export const inFlesh = (pts: readonly V3[]) => {
  let n = 0;
  for (let i = 1; i < pts.length; i++)
    for (let k = 0; k < 4; k++) {
      const [x, y, z] = [0, 1, 2].map((j) => mix(pts[i - 1][j], pts[i][j], k / 4));
      for (const c of GREAT_CAPS) {
        const d = Math.hypot(x - c.x, z - c.z);
        if (d < c.r * 0.99 && y < capTop(c, d, Math.atan2(x - c.x, z - c.z)) - 0.35 && y > c.y - fleshOf(c) * (1 - (d / c.r) ** 2) - 2.2) n++;
      }
    }
  return n;
};
/** A line that leaves a great cap: over its hat as far as the edge, and only then down, as steep as a vine may be. */
const overHat = (line: readonly V3[], caps: readonly GreatCap[]): V3[] => {
  const n = line.length - 1;
  const at = [0];
  for (let i = 1; i <= n; i++) at.push(at[i - 1] + flat(line[i - 1], line[i]));
  const floor = line.map(([px, , pz]) =>
    Math.max(-Infinity, ...caps.map((c) => {
      const d = Math.hypot(px - c.x, pz - c.z);
      return d < c.r + 0.8 ? capTop(c, Math.min(d, c.r), Math.atan2(px - c.x, pz - c.z)) + 0.25 : -Infinity;
    })),
  );
  return line.map((p, i): V3 => (i && i < n ? [p[0], floor.slice(1, n).reduce((y, f, j) => Math.max(y, f - 0.95 * Math.abs(at[j + 1] - at[i])), p[1]), p[2]] : p));
};
/**
 * A vine between a cap's rim and somewhere lower took the straight line there, and that led some of them through the
 * hat: whoever walked it went into the flesh. Such a vine climbs over the rim first; where that gets too steep, it
 * leaves from, or arrives at, another place of the same two rings.
 */
for (const w of ways) {
  if (w.form !== "span" || w.on !== null || inFlesh(w.pts) < 2) continue;
  const hosts = [nodes[w.a].on, nodes[w.b].on];
  const caps = GREAT_CAPS.filter((c) => hosts.includes(c.id));
  if (!caps.length) continue;
  const ring = (n: number) => {
    const ids = new Set([n]);
    for (const r of waysNear(nodes[n].p[0], nodes[n].p[2], 60))
      if (r.on === nodes[n].on && r.form === "ring") for (const x of [r.a, r.b]) if (Math.abs(nodes[x].p[1] - nodes[n].p[1]) < 3) ids.add(x);
    return [...ids];
  };
  let best: { v: number; a: number; b: number; pts: V3[] } | null = null;
  const [from, to] = [ring(w.a), ring(w.b)];
  for (const a of from)
    for (const b of to) {
      const l = flat(nodes[a].p, nodes[b].p);
      const v = l + (a === w.a ? 0 : 6) + (b === w.b ? 0 : 6);
      if (l < 6 || l > 75 || v >= (best?.v ?? Infinity)) continue;
      for (const sway of [0, 0.15, -0.15]) {
        const raw = span(nodes[a].p, nodes[b].p, -0.05 * l, sway * l);
        const fine = raw.flatMap((p, i): V3[] => (i ? [raw[i - 1].map((q, j) => (q + p[j]) / 2) as V3, p] : [p]));
        const pts = overHat(fine, caps);
        if (slopeOf(pts) > 0.98 || inFlesh(pts) || clearOf(pts, w.w[0], hosts, 0.3) < 0.3) continue;
        if (!headroom(pts.slice(1, -1), [a, b, w.a, w.b], 3.6, hosts)) continue;
        best = { v, a, b, pts };
        break;
      }
    }
  if (!best) continue;
  const { a, b, pts } = best;
  Object.assign(w, { a, b, pts, steps: slopeOf(pts) > GENTLE, long: lengthOf(pts) });
  index(w);
}

export const NODES: readonly Node[] = nodes;
export const WAYS: readonly Way[] = ways;
/** Used by the houses: a last twig to a door, from the nearest road. */
export const grow = { node, way, cut, span, nodes, ways };
export const layerOf = (w: Way) => layerAt(w.pts[w.pts.length >> 1][1]);
export const trunkGap = (p: V3) => Math.hypot(p[0], p[2]) - trunkAt(turnOf(p), p[1]);
void noise;

export const TALLY = tally;
