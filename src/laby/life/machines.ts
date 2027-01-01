/**
 * What carries people, each driven by something one can see. Only four engines exist: tendon-vines that shorten when
 * fed with glim, bladder-pods, paddle-seeds and counterweights; besides them only weight on a slope and muscle.
 *
 *   stem lifts  a basket on tendon-vines under each Great Cap's hat, fed from the cap's own glim; drained, it sinks
 *   creepers    a looped tendon-vine crawling along the coil of Anwe and along the boughs, broad leaves to stand on
 *   runners     taut slick vines downhill, a seedpod seat, weight and a push
 *   swingvines  a seat on a hanging vine, over a gap from one landing to the next, weight and a push (swing.ts)
 *   gondolas    slim pods on the still water of the Underglow, poled by a Reed ferrier
 *
 * Close the channel that feeds a lift or a creeper, and it stops: `fed()` reads the glim runs it is given.
 */
import * as THREE from "three";
import { add, clamp, dice, dot, far, flat, lerp, mix, mul, sub, TAU, type V3 } from "../base";
import { HOMES } from "../homes";
import { EDGE, JOINTS, reach, RUNS, strengthAt, type Run } from "../glim";
import { troughHalf, widthOf } from "../burls";
import { capTop, NODES, WAYS, waysNear, type Way } from "../net";
import { BOUGHS, CAPS, districtAt, DISTRICTS, ELDERS, elderMost, girth, GREAT_CAPS, VALLEY, type Kindred } from "../plan";
import { solidAir, seen } from "./airgrid";
import { airFree } from "../reach";
import { homeOver, inCrown, lianaGap, runnerFaults, woodGap } from "./checks";
import { pointOn } from "./beasts";
import { helper, type Errand } from "./beasts";
import { figure, type Sink, type V } from "./figure";
import type { Glows } from "./draw";
import type { Person } from "./folk";
import { wayLength } from "./paths";
import { GLIM } from "./colour";
import BAKED_RUNNERS from "./runners.json";
import { openRuns } from "../flow";
import { onShelf, type Swing, SWINGS } from "../swings";
import { RIDERS, swingAt } from "./swing";

export type Engine = "tendon" | "bladder" | "paddle" | "weight" | "gravity" | "muscle";
export interface Driver {
  engine: Engine;
  /** for what glim drives: the joint whose run feeds it */
  feed?: string;
  /** what one sees doing it */
  shows: string;
}
const whenCache = new Map<readonly Run[], Map<string, number>>();
/** How strongly glim reaches a joint through these runs, 0 when no run from the crown arrives there. */
export const fed = (feed: string | undefined, all: readonly Run[] = RUNS) => {
  if (!feed) return 0;
  const runs = all;
  let when = whenCache.get(runs);
  if (!when) whenCache.set(runs, (when = reach(runs)));
  if (!when.has(feed)) return 0;
  return Math.max(0.15, strengthAt(feed));
};

export interface Lift {
  id: string;
  cap: string;
  /** the column it runs in, its two stops, and the hat it hangs from */
  x: number;
  z: number;
  low: number;
  high: number;
  hang: number;
  /** where one steps across at the top */
  landing: V3;
  driver: Driver;
}
/** Half as wide as a creeper's leaf. */
export const BROAD = 0.9;
/** A belt closer to the middle of its street than this would leave no room for those who walk. */
const NARROW = 1.8;
/** Whether a leaf there touches no home and no channel. */
const beltFree = (p: V3) =>
  !homeOver(p, BROAD + 0.3) &&
  !RUNS.some((r) => {
    if (r.kind !== "channel") return false;
    const half = troughHalf(widthOf(r)) * 1.22 + BROAD + 0.1;
    return r.pts.some((b, k) => {
      if (!k) return false;
      const a = r.pts[k - 1];
      const d = [b[0] - a[0], b[2] - a[2]];
      const t = clamp(((p[0] - a[0]) * d[0] + (p[2] - a[2]) * d[1]) / (d[0] * d[0] + d[1] * d[1] || 1));
      const up = mix(a[1], b[1], t) - p[1];
      return up > -1.2 && up < 2.7 && Math.hypot(a[0] + d[0] * t - p[0], a[2] + d[1] * t - p[2]) < half;
    });
  });
export interface Creeper {
  id: string;
  /** the tendon along its outer edge, as points every 3 units, worked out once */
  tendon?: V3[];
  /** where it lies, roughly, for skipping it when far */
  mid?: V3;
  reach?: number;
  /** the middle of its belt, from one end to the other, and how far along it each point is */
  pts: V3[];
  cum: Float32Array;
  /** across the belt at each point, away from those who walk: one long */
  out: V3[];
  driver: Driver;
  speed: number;
}
export interface Runner {
  id: string;
  a: V3;
  b: V3;
  driver: Driver;
  long: number;
}
export interface Gondola {
  id: string;
  c: V3;
  rx: number;
  rz: number;
  turn: number;
  ferrier: Person;
  riders: Person[];
  driver: Driver;
}
const spin = (c: V3, rx: number, rz: number, turn: number, a: number): V3 => {
  const [x, z] = [Math.sin(a) * rx, Math.cos(a) * rz];
  return [c[0] + x * Math.cos(turn) + z * Math.sin(turn), c[1], c[2] - x * Math.sin(turn) + z * Math.cos(turn)];
};

/**
 * Where runner vines may hang: from an Elder's high street down to a lower one or a cap, a good slope, and the very
 * way the pods ride clear of everything (runnerFaults). The answer, as pairs of node ids, is baked in runners.json.
 */
export const searchRunners = (why: Record<string, number> = {}) => {
  const out: { a: number; b: number }[] = [];
  const highs = NODES.filter((n) => n.on.startsWith("elder") && n.p[1] > 40);
  const lows = NODES.filter((n) => (n.on.startsWith("elder") || GREAT_CAPS.some((c) => c.id === n.on)) && n.p[1] > 15);
  const used = new Set<string>();
  for (let k = 0; out.length < 12 && k < Math.min(highs.length, 1500); k++) {
    const A = highs[Math.floor(dice(k * 1.3 + 200) * highs.length)];
    if (!A || used.has(A.on)) continue;
    // lows that make a good slope from here, nearest first
    const cands = lows
      .filter((B) => {
        if (B.on === A.on) return false;
        const drop = A.p[1] - B.p[1];
        const run = flat(A.p, B.p);
        return drop >= 10 && run >= 30 && run <= 170 && drop / run >= 0.12 && drop / run <= 0.6;
      })
      .sort((x, y) => flat(A.p, x.p) - flat(A.p, y.p))
      .slice(0, 10);
    if (!cands.length) why.shape = (why.shape ?? 0) + 1;
    for (const B of cands) {
      // anchored a little above each street, on its own bark
      const a: V3 = [A.p[0], A.p[1] + 2.4, A.p[2]];
      const b: V3 = [B.p[0], B.p[1] + 2.4, B.p[2]];
      if (runnerFaults({ id: "", a, b, long: far(a, b) }).length) {
        why.blocked = (why.blocked ?? 0) + 1;
        continue;
      }
      used.add(A.on);
      out.push({ a: A.id, b: B.id });
      break;
    }
  }
  return out;
};

export class Machines {
  readonly group = new THREE.Group();
  lifts: Lift[] = [];
  creepers: Creeper[] = [];
  runners: Runner[] = [];
  gondolas: Gondola[] = [];
  swings: (Swing & { driver: Driver })[] = [];
  /** who rides, by machine */
  private riders = new Map<string, Person[]>();
  private built = false;
  /** how long each part of the building took, ms */
  times: Record<string, number> = {};
  /** why runners were not grown, by reason */
  why: Record<string, number> = {};
  /** the glim runs the machines read: a check may hand in a cut list */
  private own: readonly Run[] | null = null;
  /** The glim runs the machines read: the city's as the rules leave them open (flow.ts openRuns), unless a check hands
   * in a list of its own. */
  get runs(): readonly Run[] {
    return this.own ?? openRuns();
  }
  set runs(list: readonly Run[]) {
    this.own = list === RUNS ? null : list;
  }
  constructor(mat: THREE.Material) {
    void mat;
  }
  /** Everything at once: for tests and the bake. */
  build() {
    for (const _ of this.steps()) void _;
  }
  /** The same in steps short enough to come between a page's pictures. */
  *steps(): Generator<void> {
    if (this.built) return;
    this.built = true;
    const T0 = performance.now();
    // ── stem lifts ──
    for (const c of GREAT_CAPS) {
      const top = c.y - c.r * 0.3;
      const coilTop = NODES.filter((n) => n.on === c.id && Math.abs(n.p[1] - top) < 1).sort((a, b) => Math.abs(a.p[1] - top) - Math.abs(b.p[1] - top))[0];
      if (!coilTop) continue;
      const p = coilTop.p;
      const l = Math.hypot(p[0] - c.x, p[2] - c.z) || 1;
      // outside the ramp that winds round the stalk, all the way down
      const r = c.stalk * 1.45 + 2 + 1.4 + 2.2;
      const [x, z] = [c.x + ((p[0] - c.x) / l) * r, c.z + ((p[2] - c.z) / l) * r];
      // the gills hang lower toward the stalk: the basket stops with room under them, and a leaf stair goes up
      const hang = gillsAt(c, r);
      this.lifts.push({
        id: `lift-${c.id}`,
        cap: c.id,
        x,
        z,
        low: 0.7,
        high: Math.min(p[1], hang - 2.8),
        hang,
        landing: p,
        driver: { engine: "tendon", feed: `${c.id}-lift`, shows: "tendon-vines from the gills shorten as the cap's glim runs into them" },
      });
      this.riders.set(`lift-${c.id}`, [0, 1, 2].map((k) => helper((["cap", "reed", "bole", "skein"] as Kindred[])[(k + c.id.length) % 4], "rider", c.id.length * 11 + k)));
    }
    this.times.lifts = Math.round(performance.now() - T0);
    yield;
    // ── creepers: the coil of Anwe from root to crown, and each bough ──
    const coil = WAYS.filter((w) => w.on === "anwe" && w.form === "coil" && w.w[0] >= 7).sort((a, b) => Math.min(a.pts[0][1], a.pts[a.pts.length - 1][1]) - Math.min(b.pts[0][1], b.pts[b.pts.length - 1][1]));
    /** A belt beside ways that lie end to end, from the first one's foot: `beside` says how far from a way's middle it runs at a point. */
    const chain = (list: Way[], outward: (p: V3) => V3, beside: (p: V3, w: Way) => number) => {
      // the street first, as one line: two points of it that all but touch have no direction, and so no side
      const street: { p: V3; w: Way }[] = [];
      for (const w of list)
        for (const p of w.pts[0][1] <= w.pts[w.pts.length - 1][1] ? w.pts : [...w.pts].reverse()) if (!street.length || far(p, street[street.length - 1].p) > 0.5) street.push({ p, w });
      const sides = street.map(({ p }, i): V3 => {
        const [m, n] = [street[Math.max(0, i - 1)].p, street[Math.min(street.length - 1, i + 1)].p];
        const d = [n[0] - m[0], n[2] - m[2]];
        const dl = Math.hypot(d[0], d[1]) || 1;
        const away = outward(p);
        const s = d[1] * away[0] - d[0] * away[2] < 0 ? -1 : 1;
        return [(s * d[1]) / dl, 0, (-s * d[0]) / dl];
      });
      const at = (i: number, o: number) => add(street[i].p, mul(sides[i], o));
      // as far out as it may, but round whatever home or channel is in its way, and it begins to bend well before that
      const far0 = street.map(({ p, w }, i) => {
        let o = beside(p, w);
        while (o >= NARROW && !beltFree(at(i, o))) o -= 0.1;
        return o;
      });
      const room = street.map(({ p }, i) => far0.reduce((least, x, j) => (x < NARROW ? least : Math.min(least, x + far(street[j].p, p) * 0.3)), far0[i]));
      // where there is none, those who walk have the street to themselves, and the belt is the longer stretch beside it
      let [from, to] = [0, 0];
      for (let i = 0, start = 0; i <= street.length; i++)
        if (i === street.length || room[i] < NARROW) {
          if (i - start > to - from) [from, to] = [start, i];
          start = i + 1;
        }
      const pts = street.slice(from, to).map((_, k) => at(from + k, room[from + k]));
      const out = sides.slice(from, to);
      const cum = new Float32Array(pts.length);
      for (let i = 1; i < pts.length; i++) cum[i] = cum[i - 1] + far(pts[i - 1], pts[i]);
      return { pts, out, cum };
    };
    if (coil.length) {
      const c = chain(coil, (p) => [p[0], 0, p[2]], (_, w) => Math.min(...w.w) / 2 - BROAD - 0.2);
      const top = c.pts[c.pts.length - 1];
      const feed = nearestFed(top, (r) => r.on === "anwe" && !r.water);
      this.creepers.push({ id: "creeper-coil", ...c, speed: 300, driver: { engine: "tendon", feed, shows: "a looped tendon-vine along the outer edge of the coil, pulsing as glim feeds it from the arm above" } });
    }
    for (const b of new Set(WAYS.filter((w) => w.form === "along" && w.on && !w.on.startsWith("limb")).map((w) => w.on!))) {
      const list = WAYS.filter((w) => w.on === b && w.form === "along").sort((x, y) => Math.hypot(y.pts[0][0], y.pts[0][2]) - Math.hypot(x.pts[0][0], x.pts[0][2]));
      const bough = BOUGHS.find((x) => x.id === b)!;
      const n = bough.pts.length - 1;
      // the channels along both edges, as broad as they are drawn
      const trough = Math.max(...RUNS.filter((r) => r.on === b && r.kind === "channel").map((r) => troughHalf(widthOf(r)) * 1.22));
      /** How far along its bough a point is, from 0 to 1: between its points too, or the belt would go out in steps. */
      const along = (p: V3) => {
        let [best, at] = [Infinity, 0];
        for (let i = 0; i < n; i++) {
          const [q, r] = [bough.pts[i], bough.pts[i + 1]];
          const d = sub(r, q);
          const t = clamp(dot(sub(p, q), d) / dot(d, d));
          const gap = far(p, lerp(q, r, t));
          if (gap < best) [best, at] = [gap, i + t];
        }
        return at / n;
      };
      // from near the tip in toward the trunk, so it climbs as the bough droops; at the edge of the street, close to the
      // channel (glim.ts EDGE): one steps onto a leaf from the road, and nobody rides in the water
      const c = chain(list, (p) => [-p[2], 0, p[0]], (p) => bough.half(along(p)) * EDGE - trough - BROAD - 0.3);
      yield;
      this.creepers.push({ id: `creeper-${b}`, ...c, speed: 220, driver: { engine: "tendon", feed: `${b}-head`, shows: "a tendon-vine down the side of the bough, fed where the bough takes its glim" } });
    }
    for (const cr of this.creepers) this.riders.set(cr.id, [0, 1, 2, 3, 4, 5].map((k) => helper((["skein", "bole", "cap", "reed"] as Kindred[])[k % 4], "rider", cr.id.length * 7 + k * 3)));
    this.times.creepers = Math.round(performance.now() - T0);
    yield;
    // ── runners: from an Elder's high street down to a lower one or a cap ──
    // The search (searchRunners) gives the same answer every time and takes most of a minute, so its answer is baked
    // in runners.json (dev/laby-life-bake.ts); a test asks that the bake is today's answer.
    void solidAir;
    void seen;
    for (const [k, pair] of (BAKED_RUNNERS as { a: number; b: number }[]).entries()) {
      const A = NODES[pair.a];
      const B = NODES[pair.b];
      if (!A || !B) continue;
      const a: V3 = [A.p[0], A.p[1] + 2.4, A.p[2]];
      const b: V3 = [B.p[0], B.p[1] + 2.4, B.p[2]];
      const id = `runner-${this.runners.length}`;
      this.runners.push({ id, a, b, long: far(a, b), driver: { engine: "gravity", shows: "weight and a push: the start is higher than the end" } });
      this.riders.set(id, [0, 1, 2, 3].map((j) => helper((["skein", "cap", "bole", "reed"] as Kindred[])[(j + k) % 4], "rider", k * 5 + j)));
    }
    // ── swingvines: from one street over a gap to another, with a net below (swings.json, by the same bake) ──
    for (const [k, s] of SWINGS.entries()) {
      this.swings.push({ ...s, driver: { engine: "gravity", shows: "weight and a push: the seat hangs from the wood above, falls from the one landing and comes up at the other" } });
      this.riders.set(s.id, Array.from({ length: RIDERS }, (_, j) => helper((["skein", "cap", "skein", "bole", "reed"] as Kindred[])[(j + k) % 5], "rider", k * 9 + j + 700)));
    }
    this.times.runners = Math.round(performance.now() - T0);
    yield;
    // ── gondolas on the still water ──
    const feet = ELDERS.map((e) => ({ x: e.x, z: e.z, r: elderMost(e, 1) + 2.8 }));
    const lowCaps = CAPS.filter((c) => c.foot < 3);
    const lowHomes = HOMES.filter((h) => h.p[1] < 8);
    const wet = (x: number, z: number) => {
      const r = Math.hypot(x, z);
      if (r < girth(0) + 8 || r > VALLEY - 18) return false;
      for (const e of feet) if (Math.abs(e.x - x) < e.r && Math.abs(e.z - z) < e.r && Math.hypot(e.x - x, e.z - z) < e.r) return false;
      for (const c of GREAT_CAPS) if (Math.hypot(c.x - x, c.z - z) < c.stalk * 1.5 + 3) return false;
      for (const c of lowCaps) if (Math.hypot(c.x - x, c.z - z) < c.stalk + 2.5) return false;
      for (const h of lowHomes) if (Math.hypot(h.p[0] - x, h.p[2] - z) < h.r + 2.5) return false;
      // under a root or vine only where its underside clears a pole and a head
      for (const w of waysNear(x, z, 16)) {
        const half = Math.max(w.w[0], w.w[1]) / 2;
        const below = w.kind === "root" && w.form !== "ring" ? half * 1.9 : 1.2;
        for (const q of w.pts)
          if (q[1] - below < 3.2 && Math.abs(q[0] - x) < 14 && Math.abs(q[2] - z) < 14 && Math.hypot(q[0] - x, q[2] - z) < half * 1.25 + 2.2) return false;
      }
      return true;
    };
    for (let k = 0; this.gondolas.length < 12 && k < 2500; k++) {
      yield;
      const a = dice(k * 3.7 + 300) * TAU;
      const r = mix(80, VALLEY - 40, dice(k * 1.3 + 301));
      const c: V3 = [Math.sin(a) * r, 0.12, Math.cos(a) * r];
      const rx = 3.5 + dice(k + 0.2) * 5;
      const rz = 5 + dice(k + 0.4) * 9;
      const turn = dice(k + 0.6) * TAU;
      let ok = true;
      for (let i = 0; i < 40 && ok; i++) {
        const q = spin(c, rx, rz, turn, (i / 40) * TAU);
        ok = wet(q[0], q[2]);
      }
      if (!ok || this.gondolas.some((g) => flat(g.c, c) < g.rz + rz + 4)) continue;
      const n = this.gondolas.length;
      this.gondolas.push({
        id: `gondola-${n}`,
        c,
        rx,
        rz,
        turn,
        ferrier: helper("reed", "ferrier", n * 3 + 400),
        riders: [0, 1, 2].slice(0, 1 + (n % 3)).map((j) => helper((["cap", "bole", "skein"] as Kindred[])[j], "rider", n * 7 + j + 410)),
        driver: { engine: "muscle", shows: "a Reed ferrier at the stern, poling" },
      });
    }
  }
  // ── where each is ──
  // Every course is a function of the hour that goes on through midnight without a leap: each machine's period divides
  // the day a whole number of times. What the rules close is seen by tick(), so that a ride can end where it ends.
  /** when each machine's glim went off, and how strong it was before; when it came back */
  private shut = new Map<string, { at: number; s: number }>();
  private opened = new Map<string, number>();
  private lastFed = new Map<string, number>();
  /** Notes what the rules opened or closed since the last picture (a page calls this every picture, through draw). */
  tick(hour: number) {
    const watch = (id: string, feed: string | undefined) => {
      const s = fed(feed, this.runs);
      const was = this.lastFed.get(id);
      if (was !== undefined && was > 0 && s <= 0) this.shut.set(id, { at: hour, s: was });
      if (was !== undefined && was <= 0 && s > 0) this.opened.set(id, hour);
      if (was !== undefined && was > 0 && s <= 0) this.opened.delete(id);
      this.lastFed.set(id, s);
    };
    for (const l of this.lifts) watch(l.id, l.driver.feed);
    for (const c of this.creepers) watch(c.id, c.driver.feed);
    watch("laugh", "laugh");
  }
  /** hours since `then`, going on through midnight */
  private since(hour: number, then: number) {
    return (((hour - then) % 24) + 24) % 24;
  }
  /** A lift's round: rest below, rise, rest above, sink; a whole number of rounds a day. */
  liftRound(l: Lift, s: number) {
    const rise0 = (l.high - l.low) / (380 * s);
    const rest = 0.06;
    const n = Math.max(1, Math.round(24 / (2 * (rise0 + rest))));
    const T = 24 / n;
    return { T, rest, rise: T / 2 - rest, n };
  }
  liftAt(l: Lift, hour: number) {
    const s = fed(l.driver.feed, this.runs);
    const off = l.x * 0.001;
    const phase = (h: number, T: number) => (((h + off) % T) + T) % T;
    const shut = this.shut.get(l.id);
    const o = this.opened.get(l.id);
    // the trip under way when the glim was closed goes on to the bottom stop, whatever came after
    let free = NaN;
    if (shut && (s <= 0 || o !== undefined)) {
      const r = this.liftRound(l, shut.s);
      const left = r.T - phase(shut.at, r.T);
      if (this.since(hour, shut.at) < left) return this.liftRun(l, hour, shut.s, true);
      free = (shut.at + left) % 24;
    }
    // closed (or closed before anybody saw it open): the basket stands at the bottom, empty
    if (s <= 0) return { y: l.low, moving: false, up: false, trip: -1, riding: false };
    // opened again: it waits below for the next round after the glim came back and the last trip ended
    if (o !== undefined) {
      // from whichever came later: the glim back, or the end of the trip that was under way
      const from = Number.isNaN(free) ? o : this.since(free, o) < 12 ? free : o;
      const r = this.liftRound(l, s);
      if (this.since(hour, from) < r.T - phase(from, r.T)) return { y: l.low, moving: false, up: true, trip: -1, riding: false };
    }
    return this.liftRun(l, hour, s, true);
  }
  /** Where a lift's round puts the basket at an hour, its glim of that strength. */
  private liftRun(l: Lift, hour: number, s: number, riding: boolean) {
    const r = this.liftRound(l, s);
    const off = l.x * 0.001;
    const tau = (((hour + off) % r.T) + r.T) % r.T;
    const trip = Math.floor(((((hour + off) % 24) + 24) % 24) / r.T);
    if (tau < r.rest) return { y: l.low, moving: false, up: true, trip, riding };
    if (tau < r.rest + r.rise) return { y: mix(l.low, l.high, ease((tau - r.rest) / r.rise)), moving: true, up: true, trip, riding };
    if (tau < 2 * r.rest + r.rise) return { y: l.high, moving: false, up: false, trip, riding };
    return { y: mix(l.high, l.low, ease((tau - 2 * r.rest - r.rise) / r.rise)), moving: true, up: false, trip, riding };
  }
  /** How many ride a lift's round: the same from the bottom stop to the bottom stop. */
  liftRiders(l: Lift, trip: number) {
    return trip < 0 ? 0 : 1 + Math.floor(dice(trip * 7.3 + l.x) * 3);
  }
  /** a creeper's leaves come every 7 units on a belt that goes up the way and back down unseen */
  static LEAF = 7;
  creeperLoop(c: Creeper) {
    const L = c.cum[c.cum.length - 1];
    const n = Math.ceil(L / Machines.LEAF / 24) * 24;
    return { L, n, loop: n * Machines.LEAF };
  }
  /** Its speed: a whole number of laps a day, and that a multiple of six, the riders who take turns, so that at
   * midnight every leaf and every rider is where they were. */
  creeperSpeed(c: Creeper, s: number) {
    const { loop } = this.creeperLoop(c);
    const laps = Math.max(6, Math.round((24 * c.speed * s) / loop / 6) * 6);
    return (laps * loop) / 24;
  }
  creeperShift(c: Creeper, hour: number) {
    const s = fed(c.driver.feed, this.runs);
    const shut = this.shut.get(c.id);
    const o = this.opened.get(c.id);
    const run = (h: number, strength: number) => (o === undefined ? h : this.since(h, o) + (this.frozen.get(c.id) ?? 0) / Math.max(1e-9, this.creeperSpeed(c, strength))) * this.creeperSpeed(c, strength);
    // closed: it stops where it was
    if (s <= 0) {
      if (!shut) return this.frozen.get(c.id) ?? 0;
      const at = run(shut.at, shut.s);
      this.frozen.set(c.id, at);
      return at;
    }
    return run(hour, s);
  }
  private frozen = new Map<string, number>();
  /** Where the leaves of a creeper are along it, those with riders, and who rides each: a rider keeps to a leaf. */
  creeperLeaves(c: Creeper, hour: number) {
    const step = Machines.LEAF;
    const { L, n, loop } = this.creeperLoop(c);
    const shift = this.creeperShift(c, hour);
    const out: { j: number; d: number; shown: boolean; rider: number }[] = [];
    for (let j = 0; j < n; j++) {
      const at = j * step + shift;
      const d = ((at % loop) + loop) % loop;
      // the belt goes back down unseen: on the way up a leaf shows, and a rider stands on it away from both ends
      const shown = d < L;
      const lap = Math.floor(at / loop);
      const rider = j % 4 === 0 && d > 2 && d < L - 2 ? ((j / 4 + lap) % 6 + 6) % 6 : -1;
      out.push({ j, d, shown, rider });
    }
    return out;
  }
  /** Where a leaf so far along the belt lies, and which way it goes: whoever rides it stands in its middle. */
  leafAt(c: Creeper, d: number) {
    const { p, dir } = pointOn(c.pts, c.cum, d);
    return { p: [p[0], p[1] + 0.12, p[2]] as V3, dir };
  }
  /** a pod leaves every few minutes, a whole number a day, four riders taking turns by the pod's own number */
  static PODS_A_DAY = 268;
  podTime(r: Runner) {
    return r.long / (700 * Math.sqrt((r.a[1] - r.b[1]) / r.long));
  }
  podCourse(r: Runner, hour: number, k: number) {
    const every = 24 / Machines.PODS_A_DAY;
    const T = this.podTime(r);
    const h = ((hour % 24) + 24) % 24;
    const num = Math.floor(h / every) - k;
    const tau = h - num * every;
    if (tau < 0 || tau > T) return null;
    const u = Math.pow(tau / T, 1.35);
    return { u, num: ((num % Machines.PODS_A_DAY) + Machines.PODS_A_DAY) % Machines.PODS_A_DAY };
  }
  podAt(r: Runner, hour: number, k: number) {
    const c = this.podCourse(r, hour, k);
    if (!c) return null;
    const u = c.u;
    return [mix(r.a[0], r.b[0], u), mix(r.a[1], r.b[1], u) - Math.sin(u * Math.PI) * r.long * 0.012 - 0.9, mix(r.a[2], r.b[2], u)] as V3;
  }
  /** Ferriers pole from dusk until past midnight, whole rounds; by day each boat lies moored where its round begins. */
  static FERRY = { from: 16.5, to: 26.5 };
  boatOut(hour: number) {
    const h = ((hour % 24) + 24) % 24;
    return h >= Machines.FERRY.from || h < Machines.FERRY.to - 24;
  }
  /** How far round its loop a boat has come: whole rounds in an evening, so it is home when it moors. */
  boatCourse(g: Gondola, hour: number) {
    const L = TAU * Math.sqrt((g.rx * g.rx + g.rz * g.rz) / 2);
    const span = Machines.FERRY.to - Machines.FERRY.from;
    const rounds = Math.max(1, Math.round((span * 50) / L));
    const served = Math.min(span, this.since(hour, Machines.FERRY.from));
    return { d: (served * rounds * L) / span, L, out: this.boatOut(hour), pace: (rounds * L) / span };
  }
  boatAt(g: Gondola, hour: number) {
    const c = this.boatCourse(g, hour);
    const a = (c.d / c.L) * TAU + g.c[0];
    const p = spin(g.c, g.rx, g.rz, g.turn, a);
    const q = spin(g.c, g.rx, g.rz, g.turn, a + 0.05);
    return { p, face: Math.atan2(q[0] - p[0], q[2] - p[2]) };
  }
  /** Whether a slider who set off then may be on the Long Laugh now: closed, those on it slide down, nobody new. */
  laughLets(started: number, hour: number) {
    const gone = this.since(hour, started);
    const shut = this.shut.get("laugh");
    // let on before the gates were closed: rides to the bottom
    const before = !!shut && gone > this.since(hour, shut.at);
    if (fed("laugh", this.runs) > 0) {
      // open: everybody, or after a closing those let on before it and those since it opened again
      const o = this.opened.get("laugh");
      return o === undefined || before || gone <= this.since(hour, o);
    }
    return before;
  }
  draw(sink: Sink, glows: Glows, hour: number, t: number, eye: THREE.Vector3, night: number) {
    if (!this.built) return;
    this.tick(hour);
    const E: V3 = [eye.x, eye.y, eye.z];
    for (const l of this.lifts) {
      if (flat([l.x, 0, l.z], E) > 400) continue;
      const at = this.liftAt(l, hour);
      const s = fed(l.driver.feed, this.runs);
      // the tendons from the gills to the basket, glowing with what feeds them
      for (const a of [0, 2.1, 4.2]) sink.limb([l.x + Math.sin(a) * 1.2, at.y + 1.1, l.z + Math.cos(a) * 1.2], [l.x + Math.sin(a) * 0.9, l.hang, l.z + Math.cos(a) * 0.9], 0.09, s > 0 ? 0x7a9a3a : 0x5a5a40);
      sink.ball([l.x, at.y + 0.4, l.z], [1.5, 0, 0], [0, 0.55, 0], [0, 0, 1.5], 0xb08a50);
      sink.ball([l.x, at.y + 0.05, l.z], [1.6, 0, 0], [0, 0.12, 0], [0, 0, 1.6], 0x6a4a2a);
      if (night > 0.3 && s > 0) glows.put([l.x, at.y + 1.2, l.z], GLIM[0], 0.9, 0.5 * s * night);
      // leaf steps from the top stop up to where the ramp leaves the stalk
      for (let k = 0; k <= 4; k++) {
        const u = k / 4;
        sink.ball([mix(l.x, l.landing[0], u), mix(l.high, l.landing[1], u) - 0.08, mix(l.z, l.landing[2], u)], [0.9, 0, 0], [0, 0.08, 0], [0, 0, 0.9], 0x5c8a3a);
      }
      // an empty basket where the rules closed its glim: nobody waits in a lift that cannot rise
      if (far([l.x, at.y, l.z], E) < 60 && at.riding)
        this.riders.get(l.id)!.slice(0, this.liftRiders(l, at.trip)).forEach((who, k) => figure(sink, who, { p: [l.x + Math.sin(k * 2.1) * 0.7, at.y + 0.18, l.z + Math.cos(k * 2.1) * 0.7], face: k * 2, act: "watch", load: "none", walked: 0, moving: false }, t, night));
    }
    for (const c of this.creepers) {
      const L = c.cum[c.cum.length - 1];
      if (!c.tendon) {
        c.tendon = [];
        for (let d = 0; d <= L; d += 3) {
          const at = Math.min(d, L * 0.9999);
          // along the outer rim of the leaves
          c.tendon.push(add(add(pointOn(c.pts, c.cum, at).p, mul(pointOn(c.out, c.cum, at).p, BROAD - 0.1)), [0, 0.12, 0]));
        }
        const xs = c.tendon;
        c.mid = [xs.reduce((s, p) => s + p[0], 0) / xs.length, xs.reduce((s, p) => s + p[1], 0) / xs.length, xs.reduce((s, p) => s + p[2], 0) / xs.length];
        c.reach = Math.max(...xs.map((p) => far(p, c.mid!)));
      }
      if (far(c.mid!, E) - c.reach! > 140) continue;
      for (const leaf of this.creeperLeaves(c, hour)) {
        if (!leaf.shown) continue;
        // where this leaf is now, roughly, before working it out
        const rough = c.tendon[Math.min(c.tendon.length - 1, Math.floor(leaf.d / 3))];
        if (far(rough, E) > 145) continue;
        const { p, dir } = this.leafAt(c, leaf.d);
        if (far(p, E) > 140) continue;
        sink.ball(p, [BROAD, 0, 0], [0, 0.07, 0], [0, 0, BROAD], 0x4f8a2e);
        if (leaf.rider >= 0 && far(p, E) < 55) {
          const who = this.riders.get(c.id)![leaf.rider];
          figure(sink, who, { p, face: Math.atan2(dir[0], dir[2]), act: "watch", load: "none", walked: 0, moving: false }, t, night);
        }
      }
      // the tendon itself, along the outer edge, pulsing with the glim that feeds it
      const strength = fed(c.driver.feed, this.runs);
      for (let i = 0; i + 1 < c.tendon.length; i++) {
        const a = c.tendon[i];
        if (far(a, E) > 90) continue;
        sink.limb(a, c.tendon[i + 1], 0.12, 0x6a7a2e);
        if (night > 0.3 && i % 4 === Math.floor(t * 2) % 4) glows.put([a[0], a[1] + 0.15, a[2]], GLIM[0], 0.25, 0.4 * night * strength);
      }
    }
    for (const r of this.runners) {
      if (Math.min(far(r.a, E), far(r.b, E)) > r.long + 300) continue;
      sink.limb(r.a, r.b, 0.08, 0x3a5a2a);
      for (let k = 0; k < 6; k++) {
        const p = this.podAt(r, hour, k);
        if (!p) continue;
        sink.ball(p, [0.45, 0, 0], [0, 0.35, 0], [0, 0, 0.8], 0x9aa85a);
        if (far(p, E) < 50) {
          const who = this.riders.get(r.id)![this.podCourse(r, hour, k)!.num % 4];
          const dir = Math.atan2(r.b[0] - r.a[0], r.b[2] - r.a[2]);
          figure(sink, who, { p: [p[0], p[1] - 0.05, p[2]], face: dir, act: "bathe", load: "none", walked: 0, moving: false }, t, night);
        }
      }
    }
    for (const s of this.swings) {
      const away = far(s.hold, E);
      if (away > 260) continue;
      const { seat, angle, moving, people } = swingAt(s, hour);
      // along the vine, and across it: the seat lies across
      const up: V = [-s.u[0] * Math.sin(angle), Math.cos(angle), -s.u[2] * Math.sin(angle)];
      const R: V = [s.u[2], 0, -s.u[0]];
      const F: V = [s.u[0] * Math.cos(angle), Math.sin(angle), s.u[2] * Math.cos(angle)];
      const on = (x: number, y: number): V => [seat[0] + R[0] * x + up[0] * y, seat[1] + up[1] * y, seat[2] + R[2] * x + up[2] * y];
      const knot = on(0, 2.1);
      sink.limb([s.hold[0], s.hold[1] - 0.4, s.hold[2]], knot, 0.055, 0x6d7f3c);
      sink.ball(on(0, 2.05), [0.13, 0, 0], [0, 0.17, 0], [0, 0, 0.13], 0x8a7a48);
      for (const x of [-0.3, 0.3]) sink.limb(knot, on(x, -0.06), 0.03, 0xb99a63);
      // half a seedpod to sit in
      sink.ball(on(0, -0.1), [R[0] * 0.36, 0, R[2] * 0.36], [up[0] * 0.08, up[1] * 0.08, up[2] * 0.08], [F[0] * 0.24, F[1] * 0.24, F[2] * 0.24], 0xa9743c);
      // between two crossings it is tied to the canes of the shelf it came in at
      if (!moving) for (const x of [-1, 1]) sink.limb(onShelf(angle > 0 ? s.b : s.a, x * 1.54, 1.02, 0.8), on(0, -0.05), 0.018, 0xb99a63);
      if (away > 75) continue;
      const own = this.riders.get(s.id)!;
      for (const q of people)
        figure(sink, own[q.who], { p: q.p, face: q.face, act: q.doing === "ride" ? "slide" : q.doing === "walk" ? "walk" : "watch", load: q.who % 2 && q.doing !== "ride" ? "bundle" : "none", walked: q.walked, moving: q.doing === "walk", tilt: q.tilt }, t, night);
    }
    for (const g of this.gondolas) {
      const { p, face } = this.boatAt(g, hour);
      if (far(p, E) > 300) continue;
      const F: V = [Math.sin(face), 0, Math.cos(face)];
      const R: V = [Math.cos(face), 0, -Math.sin(face)];
      sink.ball([p[0], p[1] + 0.15, p[2]], [R[0] * 0.75, 0, R[2] * 0.75], [0, 0.35, 0], [F[0] * 3.2, 0, F[2] * 3.2], 0x7a5a34);
      if (night > 0.3) glows.put([p[0] + F[0] * 3, p[1] + 0.8, p[2] + F[2] * 3], 0x9cff7a, 0.35, 0.6 * night);
      // moored by day: the boat lies empty at its landing, its ferrier asleep at home
      if (far(p, E) > 70 || !this.boatOut(hour)) continue;
      figure(sink, g.ferrier, { p: [p[0] - F[0] * 2.2, p[1] + 0.35, p[2] - F[2] * 2.2], face, act: "pole", load: "pole-long", walked: 0, moving: false }, t, night);
      g.riders.forEach((who, k) => figure(sink, who, { p: [p[0] + F[0] * (k - 0.5) * 1.1, p[1] + 0.25, p[2] + F[2] * (k - 0.5) * 1.1], face, act: "bathe", load: "none", walked: 0, moving: false }, t, night));
    }
  }
  /** Who rides, and why, for the errand check. */
  folk(hour: number): Errand[] {
    const out: Errand[] = [];
    for (const l of this.lifts) if (fed(l.driver.feed, this.runs) > 0) out.push({ who: `${l.id}/rider`, p: [l.x, this.liftAt(l, hour).y, l.z], why: `riding the stem lift of ${GREAT_CAPS.find((c) => c.id === l.cap)!.name}`, from: "the water", to: "under the hat" });
    for (const g of this.gondolas) {
      if (!this.boatOut(hour)) continue;
      const { p } = this.boatAt(g, hour);
      out.push({ who: `${g.id}/ferrier`, p, why: "ferrying people round the still water of the Underglow", from: "a root landing", to: "the next landing" });
    }
    for (const s of this.swings) {
      const side = (l: { edge: V3 }) => `the street ${Math.round(l.edge[1])} up in ${DISTRICTS.find((d) => d.id === districtAt(l.edge))!.name}`;
      for (const q of swingAt(s, hour).people) out.push({ who: `${s.id}/${q.who}`, p: q.p, why: `crossing by swingvine: it is ${s.round} steps round on foot`, from: side(s.a), to: side(s.b) });
    }
    for (const r of this.runners) out.push({ who: `${r.id}/rider`, p: r.a, why: "gliding home by runner pod, the fastest legal way down but the slides", from: "a high street", to: "a lower street" });
    return out;
  }
  lights(hour: number) {
    const out: { p: V3; by: string; means: "glim" | "water" | "company" | "path" | "alone"; col: number }[] = [];
    for (const l of this.lifts) if (fed(l.driver.feed, this.runs) > 0) out.push({ p: [l.x, this.liftAt(l, hour).y, l.z], by: "glim in a lift's tendons", means: "glim", col: GLIM[0] });
    for (const c of this.creepers) out.push({ p: c.pts[0], by: "glim in a creeper's tendon", means: "glim", col: GLIM[0] });
    for (const g of this.gondolas) out.push({ p: g.c, by: "a wick beetle on a gondola's prow", means: "path", col: 0x9cff7a });
    return out;
  }
  /** Everything that moves, with what drives it. */
  all(): { id: string; driver: Driver }[] {
    return [...this.lifts, ...this.creepers, ...this.runners, ...this.swings, ...this.gondolas].map((m) => ({ id: m.id, driver: m.driver }));
  }
}
const ease = (u: number) => u * u * (3 - 2 * u);
/** A taut line in the open: no wood, road, home, liana or crown within a pod's reach, by the same tests as the flyers. */
export const clearLine = (a: V3, b: V3) => {
  const l = far(a, b);
  const n = Math.ceil(l / 1.5);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p: V3 = [mix(a[0], b[0], t), mix(a[1], b[1], t) - Math.sin(t * Math.PI) * l * 0.012 - 0.9, mix(a[2], b[2], t)];
    if (!airFree(p, 1.1) || woodGap(p) < 1.1 || lianaGap(p) < 1.1 || inCrown(p)) return false;
  }
  return true;
};
/** How low the gills of a Great Cap hang at a distance from its middle, as caps.ts grows them. */
export const gillsAt = (c: (typeof GREAT_CAPS)[number], R: number) => {
  const deep = c.form === "deep" ? c.r * 0.5 : c.r * 0.33;
  const roll = Math.min(1.6, c.r * 0.07) * 1.8;
  const v = Math.max(0, Math.min(1, (c.r - R) / (c.r - c.stalk * 0.9)));
  return capTop(c, c.r, 0) - roll - deep * v * v * (3 - 2 * v) - Math.min(1.5, c.r * 0.055);
};
/** The nearest glim joint the crown's runs reach, among runs of a sort. */
const nearestFed = (p: V3, ok: (r: Run) => boolean) => {
  let best = "";
  let bd = Infinity;
  for (const r of RUNS) {
    if (!ok(r)) continue;
    const j = JOINTS.get(r.to);
    if (!j) continue;
    const d = far(j.p, p);
    if (d < bd && fed(r.to) > 0) [bd, best] = [d, r.to];
  }
  return best;
};
void wayLength;
