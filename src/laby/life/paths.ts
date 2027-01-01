/**
 * Ways through the living roads. A walker only sets foot on a day-way or night-way when it stays fully open for the
 * whole time it will be on the trip, so nobody is ever caught on a folding bridge. Routes are read from shortest-way
 * trees grown from each place people go to, one per kind of hour, and kept as lists of ways.
 */
import { along, far, type V3 } from "../base";
import { hollowsOn, roomAt } from "../hollow";
import "../homes"; // the last twigs to every door are roads, too
import "../spots";
import { NODES, openAt, WAYS, type Way } from "../net";
import { drawnGround, liftAt, liftsReady } from "./ground";

/** 0: only what never folds; 1: and the day-ways; 2: and the night-ways */
export type Regime = 0 | 1 | 2;
export const REGIMES: Regime[] = [0, 1, 2];

// ── the hours when each kind of way is fully open, read from openAt, a hundred steps an hour ──
const STEPS = 2400;
const fullyOpen: [Uint8Array, Uint8Array, Uint8Array] = [new Uint8Array(STEPS).fill(1), new Uint8Array(STEPS), new Uint8Array(STEPS)];
{
  const shifts = { day: [Infinity, -Infinity], night: [Infinity, -Infinity] };
  for (const w of WAYS) {
    if (w.hours === "always") continue;
    const s = shifts[w.hours];
    s[0] = Math.min(s[0], w.shift);
    s[1] = Math.max(s[1], w.shift);
  }
  for (const [r, hours] of [[1, "day"], [2, "night"]] as const) {
    const [lo, hi] = shifts[hours];
    for (let i = 0; i < STEPS; i++) {
      const h = i / 100;
      // open is monotone in the shift, so the two ends of the range decide; a guard of a step on both sides
      let ok = true;
      for (const s of Number.isFinite(lo) ? [lo, hi, (lo + hi) / 2] : [0])
        for (const d of [-0.01, 0, 0.01]) if (openAt({ hours, shift: s }, h + d) < 1) ok = false;
      fullyOpen[r][i] = ok ? 1 : 0;
    }
  }
}
/** Whether every way of a kind stays fully open from t0 to t1 (hours, may run past midnight). */
export const openThrough = (r: Regime, t0: number, t1: number) => {
  if (r === 0) return true;
  const a = Math.floor(t0 * 100);
  const b = Math.ceil(t1 * 100);
  if (b - a >= STEPS) return false;
  for (let i = a; i <= b; i++) if (!fullyOpen[r][((i % STEPS) + STEPS) % STEPS]) return false;
  return true;
};

// ── the network as flat lists ────────────────────────────────────────
let built = false;
let start = new Int32Array(0);
/** for each end of each way: the node at its other end, the way, its cost, and its hours (0 always, 1 day, 2 night) */
let nbr = new Int32Array(0);
let wid = new Int32Array(0);
let cost = new Float64Array(0);
let hrs = new Uint8Array(0);
/** for each way, the distance along it at each of its points */
const cum: Float32Array[] = [];
const graph = () => {
  if (built && cum.length === WAYS.length) return;
  const n = NODES.length;
  cum.length = 0;
  for (const w of WAYS) {
    const c = new Float32Array(w.pts.length);
    for (let i = 1; i < w.pts.length; i++) c[i] = c[i - 1] + far(w.pts[i - 1], w.pts[i]);
    cum.push(c);
  }
  const count = new Int32Array(n + 1);
  for (const w of WAYS) {
    count[w.a + 1]++;
    count[w.b + 1]++;
  }
  for (let i = 0; i < n; i++) count[i + 1] += count[i];
  start = count.slice();
  const m = count[n];
  [nbr, wid, cost, hrs] = [new Int32Array(m), new Int32Array(m), new Float64Array(m), new Uint8Array(m)];
  const fill = count.slice();
  for (const w of WAYS) {
    const c = cum[w.id];
    // steps cost a little more than a level way: people take the gentle one when it is not much longer
    const k = c[c.length - 1] * (w.steps ? 1.25 : 1);
    const h = w.hours === "always" ? 0 : w.hours === "day" ? 1 : 2;
    for (const [u, v] of [[w.a, w.b], [w.b, w.a]]) {
      const i = fill[u]++;
      nbr[i] = v;
      wid[i] = w.id;
      cost[i] = k;
      hrs[i] = h;
    }
  }
  built = true;
};
export const wayLength = (id: number) => {
  graph();
  const c = cum[id];
  return c[c.length - 1];
};

/** A tree of shortest ways to one node: for every node, the way to take next, or -1. */
export interface Tree {
  to: number;
  r: Regime;
  next: Int32Array;
  dist: Float64Array;
}
const trees = new Map<string, Tree>();
export let treesGrown = 0;
let heapD = new Float64Array(0);
let heapN = new Int32Array(0);
export const treeTo = (to: number, r: Regime, o: { keep?: boolean; skip?: (w: Way) => boolean } = {}): Tree => {
  const key = `${to}/${r}`;
  const had = o.skip ? undefined : trees.get(key);
  if (had) return had;
  graph();
  const n = NODES.length;
  const dist = new Float64Array(n).fill(Infinity);
  const next = new Int32Array(n).fill(-1);
  if (heapD.length < nbr.length + 8) [heapD, heapN] = [new Float64Array(nbr.length + 8), new Int32Array(nbr.length + 8)];
  const [hd, hn] = [heapD, heapN];
  let size = 0;
  const push = (v: number, d: number) => {
    let i = size++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (hd[p] <= d) break;
      hd[i] = hd[p];
      hn[i] = hn[p];
      i = p;
    }
    hd[i] = d;
    hn[i] = v;
  };
  const skip = o.skip;
  dist[to] = 0;
  push(to, 0);
  while (size) {
    const u = hn[0];
    const d = hd[0];
    // take the top off and let the last sink into its place
    size--;
    if (size) {
      const ld = hd[size];
      const ln = hn[size];
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= size) break;
        if (c + 1 < size && hd[c + 1] < hd[c]) c++;
        if (hd[c] >= ld) break;
        hd[i] = hd[c];
        hn[i] = hn[c];
        i = c;
      }
      hd[i] = ld;
      hn[i] = ln;
    }
    if (d > dist[u]) continue;
    for (let k = start[u]; k < start[u + 1]; k++) {
      const h = hrs[k];
      if (h !== 0 && h !== r) continue;
      if (skip && skip(WAYS[wid[k]])) continue;
      const v = nbr[k];
      const nd = d + cost[k];
      if (nd < dist[v]) {
        dist[v] = nd;
        next[v] = wid[k];
        push(v, nd);
      }
    }
  }
  treesGrown++;
  const t = { to, r, next, dist };
  if (o.keep !== false && !skip) trees.set(key, t);
  return t;
};
export const forgetTrees = () => trees.clear();

/** A walk along ways, end to end. */
export interface Path {
  steps: { way: number; fwd: boolean }[];
  /** distance at the start of each step, and the whole */
  at: Float32Array;
  long: number;
  from: number;
  to: number;
  r: Regime;
}
export const pathFrom = (from: number, t: Tree): Path | null => {
  if (from !== t.to && t.next[from] < 0) return null;
  const steps: Path["steps"] = [];
  let u = from;
  let guard = 0;
  while (u !== t.to && guard++ < 100000) {
    const id = t.next[u];
    const w = WAYS[id];
    steps.push({ way: id, fwd: w.a === u });
    u = w.a === u ? w.b : w.a;
  }
  const at = new Float32Array(steps.length + 1);
  for (let i = 0; i < steps.length; i++) at[i + 1] = at[i] + wayLength(steps[i].way);
  return { steps, at, long: at[steps.length], from, to: t.to, r: t.r };
};
/** The same walk the other way. */
export const reverse = (p: Path): Path => {
  const steps = [...p.steps].reverse().map((s) => ({ way: s.way, fwd: !s.fwd }));
  const at = new Float32Array(steps.length + 1);
  for (let i = 0; i < steps.length; i++) at[i + 1] = at[i] + wayLength(steps[i].way);
  return { steps, at, long: p.long, from: p.to, to: p.from, r: p.r };
};

export interface Spot {
  p: V3;
  /** which way along the level the walker faces, as x and z */
  dx: number;
  dz: number;
  way: number;
  /** half the width of the way there */
  half: number;
  /** how far along its way, from its end a */
  d?: number;
}
/** The point `d` along one way, measured from its end `a`. */
export const onWay = (id: number, d: number, out: Spot): Spot => {
  graph();
  const w = WAYS[id];
  const c = cum[id];
  const n = c.length;
  let lo = 0;
  let hi = n - 1;
  d = Math.max(0, Math.min(c[n - 1], d));
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (c[m] <= d) lo = m;
    else hi = m;
  }
  const l = c[hi] - c[lo] || 1;
  const t = (d - c[lo]) / l;
  const [a, b] = [w.pts[lo], w.pts[hi]];
  out.p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const fl = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
  out.dx = (b[0] - a[0]) / fl;
  out.dz = (b[2] - a[2]) / fl;
  out.way = id;
  const f = c[n - 1] ? d / c[n - 1] : 0;
  out.half = (w.w[0] + (w.w[1] - w.w[0]) * f) / 2;
  out.d = d;
  return out;
};
/** Where one is `d` along a walk, keeping to one side of the way by `side` (-1 to 1) of what is safe. */
export const walkAt = (p: Path, d: number, side: number, out: Spot): Spot => {
  d = Math.max(0, Math.min(p.long, d));
  let lo = 0;
  let hi = p.steps.length;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (p.at[m] <= d) lo = m;
    else hi = m;
  }
  const s = p.steps[lo];
  if (!s) {
    // a walk of no steps: one stands at the node
    const q = NODES[p.from].p;
    Object.assign(out, { p: [...q], dx: 0, dz: 1, way: -1, half: 0.6 });
    return out;
  }
  const local = d - p.at[lo];
  const L = wayLength(s.way);
  onWay(s.way, s.fwd ? local : L - local, out);
  if (!s.fwd) {
    out.dx = -out.dx;
    out.dz = -out.dz;
  }
  sideStep(out, side);
  return out;
};
/** Moves a point across its way, never nearer the edge than a hand's width. */
/** Where walkers may not put their feet across a way (a table grown on a bough): they keep to the other side. */
let keepOut: ((x: number, z: number) => boolean) | null = null;
/** Set while placing what is drawn only as a far outline. */
let roughly = false;
export const setRough = (on: boolean) => (roughly = on);
export const setKeepOut = (fn: typeof keepOut) => (keepOut = fn);
/** How far to its side one walks: the street's width less a hand, and in a hollow less its wall and its canal (hollow.ts). */
const offAt = (s: Spot, side: number) => {
  if (s.way < 0 || s.d === undefined || !hollowsOn(s.way).length) return side * Math.max(0, s.half - 0.42);
  const [lo, hi] = roomAt(s.way, s.d, s.half);
  // (one who comes the other way has the canal on the other hand)
  const { dir } = along(WAYS[s.way].pts, s.d);
  const back = dir[0] * s.dx + dir[2] * s.dz < 0;
  const [l, r] = back ? [-hi, -lo] : [lo, hi];
  return side < 0 ? -side * l : side * r;
};
export const sideStep = (out: Spot, side: number) => {
  let off = offAt(out, side);
  let x = out.p[0] + out.dz * off;
  let z = out.p[2] - out.dx * off;
  if (keepOut && off !== 0 && keepOut(x, z)) {
    off = -off;
    x = out.p[0] + out.dz * off;
    z = out.p[2] - out.dx * off;
  }
  // on the ground as it is drawn, right under the feet: a bough's top may rise well over its street, other ways'
  // surfaces lie close to their line (higher up there are rails, nets and arches, not floor)
  const up = out.way >= 0 && WAYS[out.way].form === "along" ? 1.9 : 0.8;
  // afar, where a person is a few pixels, the table baked from the same ground does
  const quick = roughly && out.way >= 0 && out.d !== undefined && liftsReady();
  out.p = [x, quick ? out.p[1] + liftAt(out.way, out.d!, off === 0 ? 0 : Math.sign(off) * Math.min(1, Math.abs(side))) : drawnGround(x, z, out.p[1], up), z];
  return out;
};
/** The point on a way's line, a share across, without what the drawing adds: where the ground is sampled. */
export const lineAt = (way: number, d: number, side: number): [number, number, number] => {
  const s = onWay(way, d, { p: [0, 0, 0], dx: 0, dz: 1, way, half: 1 });
  const off = offAt(s, side);
  return [s.p[0] + s.dz * off, s.p[1], s.p[2] - s.dx * off];
};
export const nodeCount = () => NODES.length;
export const nodeAt = (n: number) => NODES[n].p;
