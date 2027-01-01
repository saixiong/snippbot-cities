/**
 * The creatures: velamoths with gondolas of twenty on fixed routes between bark perches, darts with one messenger,
 * three loftwhales and two ribbonwings in the free air; six Mossbacks on the great roots; barkbacks hauling with a
 * porter beside; and by night chorus frogs, lantern deer and veil jellies. Each moves as a function of the hour, along
 * routes found through free air or along the roads, and nobody rides or pulls under a whip.
 */
import * as THREE from "three";
import { curve, dice, far, flat, mix, TAU, type V3 } from "../base";
import { hollowsOn } from "../hollow";
import { HOMES } from "../homes";
import { capTop, NODES, WAYS, waysNear, type Way } from "../net";
import { ELDERS, elderMid, elderMost, GREAT_CAPS, VALLEY, type Kindred } from "../plan";
import { solidAir, grownAir, isFree, largestPiece, pieceOf, pull, route, seen } from "./airgrid";
import { figure, type Sink, type V } from "./figure";
import { flightFaults } from "./checks";
import ROUTES from "./routes.json";
import BAKED_JELLIES from "./jellies.json";
import { Glows } from "./draw";
import { BODY, BRIGHT, SKINS, WEAR, type Load } from "./kin";
import type { Person } from "./folk";
import { pathFrom, treeTo, walkAt, wayLength, type Path, type Spot } from "./paths";
import { SITE, SITES } from "./sites";

// ── a route in the air, flown to a timetable ─────────────────────────
export interface Flight {
  id: string;
  kind: "velamoth" | "dart" | "loftwhale" | "ribbonwing";
  /** the line it flies, and where along it each stop is */
  pts: V3[];
  cum: Float32Array;
  stops: number[];
  /** units per clock hour, hours at each stop */
  speed: number;
  dwell: number;
  /** how far each of its kind is behind the first, 0 to 1 */
  offsets: number[];
  /** the size it keeps clear of everything, and folded at a perch */
  r: number;
  perches: V3[];
  /** where it rests: the perches are bark on these */
  hosts: string[];
}
const cumOf = (pts: V3[]) => {
  const c = new Float32Array(pts.length);
  for (let i = 1; i < pts.length; i++) c[i] = c[i - 1] + far(pts[i - 1], pts[i]);
  return c;
};
export const pointOn = (pts: V3[], cum: Float32Array, d: number): { p: V3; dir: V3 } => {
  const L = cum[cum.length - 1];
  d = ((d % L) + L) % L;
  let lo = 0;
  let hi = cum.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (cum[m] <= d) lo = m;
    else hi = m;
  }
  const l = cum[hi] - cum[lo] || 1;
  const t = (d - cum[lo]) / l;
  const [a, b] = [pts[lo], pts[hi]];
  return { p: [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)], dir: [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l] };
};
/** Where along its line a flyer is at an hour, and whether it rests. */
export const flightAt = (f: Flight, hour: number, k: number) => {
  const L = f.cum[f.cum.length - 1];
  const legs = f.stops.length;
  const T = L / f.speed + legs * f.dwell;
  let tau = (((hour / T + f.offsets[k]) % 1) + 1) % 1;
  tau *= T;
  for (let i = 0; i < legs; i++) {
    if (tau < f.dwell) return { d: f.stops[i], resting: true, stop: i };
    tau -= f.dwell;
    const next = i + 1 < legs ? f.stops[i + 1] : L;
    const fly = (next - f.stops[i]) / f.speed;
    if (tau < fly) {
      // it eases off a perch and onto the next
      const u = tau / fly;
      const e = u - Math.sin(u * TAU) / TAU;
      return { d: f.stops[i] + (next - f.stops[i]) * e, resting: false, stop: i };
    }
    tau -= fly;
  }
  return { d: 0, resting: true, stop: 0 };
};
/** A perch: bark on an Elder at its top street, on whichever side has open air, and the air beside it to come in by. */
const perchOf = (e: (typeof ELDERS)[number], out: number, g: Uint8Array): { perch: V3; dock: V3 } | null => {
  // the highest street with open air beside it, on whichever side has it, toward the Tree first
  for (const y0 of [...e.decks].reverse()) {
    const y = y0 + 2;
    const m = elderMid(e, y);
    const inward = Math.atan2(-m[0], -m[2]);
    for (const more of [0, 5, 10])
      for (let k = 0; k < 12; k++) {
        const r = elderMost(e, y) + out + more;
        const a = inward + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (TAU / 12);
        const perch: V3 = [m[0] + Math.sin(a) * r, y, m[2] + Math.cos(a) * r];
        const want: V3 = [perch[0] + Math.sin(a) * 10, perch[1] + 5, perch[2] + Math.cos(a) * 10];
        if (isFree(g, want) && isFree(solidAir(), perch)) return { perch, dock: want };
      }
  }
  return null;
};
/** Why routes could not be flown, for whoever looks. */
export const FLY_WHY: string[] = [];
const flyRoute = (id: string, kind: Flight["kind"], hosts: (typeof ELDERS)[number][], speed: number, dwell: number, count: number, cells: number, r: number, free?: { perches: V3[]; docks: V3[] }): Flight | null => {
  const g = grownAir(cells);
  const base = solidAir();
  const perches: V3[] = [];
  const docks: V3[] = [];
  if (free) {
    perches.push(...free.perches);
    docks.push(...free.docks);
  }
  for (const e of free ? [] : hosts) {
    const q = perchOf(e, r + 3, g);
    if (!q) return FLY_WHY.push(`${id}: no free air by any side of ${e.id}`), null;
    perches.push(q.perch);
    docks.push(q.dock);
  }
  const pts: V3[] = [];
  for (let i = 0; i < perches.length; i++) {
    const j = (i + 1) % perches.length;
    const way = route(g, docks[i], docks[j]);
    if (!way) return FLY_WHY.push(`${id}: no way through the air from ${docks[i].map(Math.round)} to ${docks[j].map(Math.round)}`), null;
    const pulled = pull(g, way);
    let line = curve([perches[i], docks[i], ...pulled.slice(1, -1), docks[j], perches[j]], 3);
    // a smoothed line must stay in the air it was found in; else the corners stay
    if (!line.slice(4, -4).every((p) => isFree(g, p))) line = curve([perches[i], docks[i], ...way.slice(1, -1), docks[j], perches[j]], 2.5);
    if (!line.slice(4, -4).every((p) => isFree(base, p))) line = [perches[i], docks[i], ...way.slice(1, -1), docks[j], perches[j]];
    if (pts.length) line = line.slice(1);
    pts.push(...line);
  }
  void seen;
  const cum = cumOf(pts);
  // where each perch is along the line
  const fixed = perches.map((p) => {
    let best = 0;
    let bd = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const d = far(pts[i], p);
      if (d < bd) [bd, best] = [d, i];
    }
    return cum[best];
  });
  const f: Flight = { id, kind, pts, cum, stops: fixed, speed, dwell, offsets: Array.from({ length: count }, (_, k) => k / count), r, perches, hosts: hosts.map((e) => e.id) };
  const bad = flightFaults(f, 2);
  if (bad.length) return FLY_WHY.push(`${id}: ${bad.length} points too near something, first ${bad[0].why}`), null;
  return f;
};

// ── the great roots: Mossbacks, deer and barkbacks walk them ─────────
export interface Walk {
  id: string;
  path: Path;
  /** units per clock hour; hours resting at each end */
  speed: number;
  rest: number;
  offset: number;
}
/** Out along a path and back, resting at both ends. */
export const walkPos = (w: Walk, hour: number, out: Spot, side = 0) => {
  const L = w.path.long;
  const go = L / w.speed;
  const T = 2 * (go + w.rest);
  let tau = ((((hour + w.offset) % T) + T) % T);
  let d = 0;
  let resting = false;
  let back = false;
  if (tau < w.rest) [d, resting] = [0, true];
  else if ((tau -= w.rest) < go) d = tau * w.speed;
  else if ((tau -= go) < w.rest) [d, resting, back] = [L, true, true];
  else {
    tau -= w.rest;
    d = L - tau * w.speed;
    back = true;
  }
  walkAt(w.path, d, back ? -side : side, out);
  if (back) {
    out.dx = -out.dx;
    out.dz = -out.dz;
  }
  // at an end it turns to go back
  return { d, resting, back, walked: back ? 2 * L - d : d };
};
const roadPath = (a: number, b: number, ok: (w: Way) => boolean) => {
  const t = treeTo(b, 0, { keep: false, skip: (w) => !ok(w) });
  return pathFrom(a, t);
};

// ── somebody who walks with a creature ───────────────────────────────
let fakes = 0;
export const helper = (kin: Kindred, craft: string, seed: number): Person => {
  const r = (q: number) => dice(seed * 1.9 + q * 5.3);
  return {
    id: -1 - fakes++,
    kin,
    age: "grown",
    home: -1,
    craft,
    shift: "day",
    speed: BODY[kin].speed,
    side: 0,
    size: 0.95 + r(1) * 0.1,
    look: { skin: SKINS[Math.floor(r(2) * SKINS.length)], wear: WEAR[kin][Math.floor(r(3) * WEAR[kin].length)], bright: BRIGHT[Math.floor(r(4) * BRIGHT.length)], hair: "#2a1a10" },
    seed: Math.floor(seed * 97) % 99991,
  };
};
export interface Errand {
  who: string;
  p: V3;
  why: string;
  from: string;
  to: string;
}

const spot = (): Spot => ({ p: [0, 0, 0], dx: 0, dz: 1, way: -1, half: 1 });
const VELVET = [0x4a2a3a, 0x5a3a24, 0x34402a, 0x3a3050, 0x5e4630, 0x2e3a3e, 0x6a4a5a];

/** The k-th try at a jelly: where it hangs, from k alone. */
const jellyOf = (k: number) => {
  const a = dice(k * 1.1 + 90) * TAU;
  const r = mix(60, VALLEY - 30, Math.sqrt(dice(k * 2.2 + 91)));
  const c: V3 = [Math.sin(a) * r, 14 + dice(k * 3.3 + 92) * 60, Math.cos(a) * r];
  return { c, r: 3.5, ph: dice(k) * TAU };
};
/** Which tries at a jelly are in free air, the first ninety: the answer baked in jellies.json. */
export const searchJellies = () => {
  const out: number[] = [];
  const g = grownAir(1);
  for (let k = 0; out.length < 90 && k < 3000; k++) if (isFree(g, jellyOf(k).c)) out.push(k);
  return out;
};
export class Beasts {
  readonly group = new THREE.Group();
  flights: Flight[] = [];
  mossbacks: (Walk & { width: number; host: string })[] = [];
  deer: Walk[] = [];
  haulers: (Walk & { porter: Person; cargo: string; from: string; to: string })[] = [];
  frogs: { p: V3; chorus: number }[] = [];
  private byChorus: { p: V3; chorus: number }[][] = [];
  choruses: { c: V3; period: number; phase: number }[] = [];
  jellies: { c: V3; r: number; ph: number }[] = [];
  private built = false;
  constructor(mat: THREE.Material) {
    void mat;
  }
  /** Finds every route; slow the first time (free air, A*), so it is done once and on purpose. */
  /** how long each part of the building took, ms */
  times: Record<string, number> = {};
  /** Everything at once: for tests and the bake. */
  build() {
    for (const _ of this.steps()) void _;
  }
  /** The same in steps short enough to come between a page's pictures. */
  *steps(): Generator<void> {
    if (this.built) return;
    this.built = true;
    let t = performance.now();
    const lap = (k: string) => {
      const n = performance.now();
      this.times[k] = Math.round(n - t);
      t = n;
    };
    // The routes kept in routes.json are tests' business: tests/laby-life.test.ts asks that each is clear of everything
    // today (flightFaults), so a start that finds them all there flies them as they are, without the air grid.
    const baked = (ROUTES as unknown as Flight[]).map((f) => ({ ...f, cum: cumOf(f.pts) }));
    const wanted = { velamoth: 5, dart: 3, loftwhale: 3, ribbonwing: 2 };
    const enough = (Object.keys(wanted) as (keyof typeof wanted)[]).every((k) => baked.filter((f) => f.kind === k && f.id !== "velamoth-market").length >= wanted[k]);
    if (enough && !this.search) {
      this.flights = baked;
      lap("flights");
    } else this.searchFlights(lap);
    yield;
    yield* this.walkers(lap);
  }
  /** Ask the air again for every route, as at the first start: for the bake and its test. */
  search = false;
  private searchFlights(lap: (k: string) => void) {
    solidAir();
    lap("solid");
    grownAir(1);
    lap("grown1");
    // routes found before that the city still leaves clear are kept; only what is missing is searched for again
    const g1 = grownAir(1);
    const kept = (ROUTES as unknown as Flight[]).map((f) => ({ ...f, cum: cumOf(f.pts) })).filter((f) => f.pts.every((p) => isFree(g1, p) || f.perches.some((q) => far(q, p) < 14)));
    this.flights = kept;
    this.times.kept = kept.length;
    const have = (kind: Flight["kind"]) => this.flights.filter((f) => f.kind === kind && f.id !== "velamoth-market").length;
    const want = { velamoth: 5, dart: 3, loftwhale: 3, ribbonwing: 2 };
    const need = (kind: keyof typeof want) => have(kind) < want[kind];
    const fresh = (kind: string) => {
      for (let n = 0; ; n++) if (!this.flights.some((f) => f.id === `${kind}-${n}`)) return `${kind}-${n}`;
    };
    lap("kept");
    // perches round the valley, on old Elders with high streets and open air beside one of them
    const searching = need("velamoth") || need("dart") || !this.flights.some((f) => f.id === "velamoth-market");
    const tall = !searching ? [] : ELDERS.filter((e) => !e.young && e.decks.length && e.decks[e.decks.length - 1] > 40 && perchOf(e, 7.5, g1)).sort((a, b) => Math.atan2(a.x, a.z) - Math.atan2(b.x, b.z));
    this.times.perches = tall.length;
    // each route a loop of three or four perches near each other, round its own part of the valley
    const used = new Set<string>(this.flights.flatMap((f) => f.hosts));
    for (let i = 0; need("velamoth") && i < tall.length; i++) {
      const a = tall[i];
      if (used.has(a.id)) continue;
      const near = tall.filter((e) => e !== a && !used.has(e.id) && Math.hypot(e.x - a.x, e.z - a.z) > 40 && Math.hypot(e.x - a.x, e.z - a.z) < 170).sort((x, y) => Math.hypot(x.x - a.x, x.z - a.z) - Math.hypot(y.x - a.x, y.z - a.z));
      const hosts = [a, ...near.filter((_, k) => k % 2 === 0).slice(0, i % 2 ? 2 : 3)];
      if (hosts.length < 3) continue;
      const f = flyRoute(fresh("velamoth"), "velamoth", hosts, 280, 0.2, i % 3 === 0 ? 3 : 2, 1, 4.5);
      if (!f) continue;
      for (const h of hosts) used.add(h.id);
      this.flights.push(f);
    }
    const main = largestPiece(g1);
    const inMain = (p: V3) => pieceOf(g1, p) === main;
    // darts: two perches whose air is joined, tried until three fly
    for (let k = 0; need("dart") && k < 400; k++) {
      const a = tall[Math.floor(dice(k * 3.7 + 500) * tall.length)];
      const b = tall[Math.floor(dice(k * 5.1 + 501) * tall.length)];
      if (!a || !b || a === b || Math.hypot(a.x - b.x, a.z - b.z) < 120) continue;
      const [pa, pb] = [perchOf(a, 4.4, g1), perchOf(b, 4.4, g1)];
      if (!pa || !pb || !inMain(pa.dock) || !inMain(pb.dock)) continue;
      const f = flyRoute(fresh("dart"), "dart", [a, b], 900, 0.1, 2, 1, 1.4);
      if (f) this.flights.push(f);
    }
    // loftwhales graze high in the open air round the crown; ribbonwings run round the valley near the rim
    const openAir = (y0: number, y1: number, r0: number, r1: number, seed: number, n: number, span = TAU) => {
      const out: V3[] = [];
      for (let k = 0; out.length < n && k < 4000; k++) {
        const a = (out.length / n) * span + seed + (dice(k * 1.3 + seed) - 0.5) * 0.8 * (span / TAU);
        const r = mix(r0, r1, dice(k * 2.7 + seed));
        const p: V3 = [Math.sin(a) * r, mix(y0, y1, dice(k * 3.9 + seed)), Math.cos(a) * r];
        if (isFree(g1, p) && inMain(p)) out.push(p);
      }
      return out.length === n ? out : null;
    };
    // loftwhales: three waypoints high in the open air, tried until all three fly; each smaller than a house is wide
    for (let k = 0; need("loftwhale") && k < 160; k++) {
      const w = openAir(170 + (k % 4) * 15, 340, 110, 285, k * 2.1 + 1, 3, 1.4);
      const f = w && flyRoute(fresh("loftwhale"), "loftwhale", [], 70, 0.6, 1, 1, 5.5, { perches: w, docks: w });
      if (f) this.flights.push(f);
    }
    for (let k = 0; need("ribbonwing") && k < 80; k++) {
      const w = openAir(80, 220, 200, 290, k * 3.3 + 0.5, 6);
      const f = w && flyRoute(fresh("ribbonwing"), "ribbonwing", [], 600, 0.15, 1, 1, 3.5, { perches: w, docks: w });
      if (f) this.flights.push(f);
    }
    // a velamoth that brings night shoppers to the Moonmarket and lands at its rim
    const mm = GREAT_CAPS.find((c) => c.id === "moonmarket");
    if (mm && !this.flights.some((f) => f.id === "velamoth-market"))
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * TAU;
        const perch: V3 = [mm.x + Math.sin(a) * (mm.r + 7), capTop(mm, mm.r) + 2.5, mm.z + Math.cos(a) * (mm.r + 7)];
        const dock: V3 = [mm.x + Math.sin(a) * (mm.r + 16), perch[1] + 8, mm.z + Math.cos(a) * (mm.r + 16)];
        if (!isFree(g1, dock) || !inMain(dock) || !isFree(solidAir(), perch)) continue;
        const host = [...tall].sort((x, y) => Math.hypot(x.x - mm.x, x.z - mm.z) - Math.hypot(y.x - mm.x, y.z - mm.z)).find((e) => {
          const q = perchOf(e, 7.5, g1);
          return q && inMain(q.dock) && Math.hypot(e.x - mm.x, e.z - mm.z) > 60;
        });
        const q = host && perchOf(host, 7.5, g1);
        const f = q && flyRoute("velamoth-market", "velamoth", [host!], 280, 0.35, 2, 1, 4.5, { perches: [perch, q.perch], docks: [dock, q.dock] });
        if (f) {
          this.flights.push(f);
          break;
        }
      }
    lap("flights");
  }
  private *walkers(lap: (k: string) => void): Generator<void> {
    // Mossbacks on the widest roots, out and back between two wallows
    const wide = (w: Way) => w.kind === "root" && (w.form === "root" || w.form === "ring") && !w.lane && Math.min(w.w[0], w.w[1]) >= 12;
    const ends = [...new Set(WAYS.filter(wide).flatMap((w) => [w.a, w.b]))];
    for (let k = 0; this.mossbacks.length < 6 && k < 60; k++) {
      yield;
      const a = ends[Math.floor(dice(k * 3.1 + 2) * ends.length)];
      const b = ends[Math.floor(dice(k * 5.7 + 9) * ends.length)];
      if (a === b || flat(NODES[a].p, NODES[b].p) < 60) continue;
      // (the garden on a Mossback's back fits under no hollow root)
      const path = roadPath(a, b, (w) => wide(w) && !hollowsOn(w.id).length);
      if (!path || path.long < 60) continue;
      if (this.mossbacks.some((m) => m.path.from === a || m.path.to === b)) continue;
      const width = Math.min(...path.steps.map((s) => Math.min(WAYS[s.way].w[0], WAYS[s.way].w[1]))) * 0.6;
      this.mossbacks.push({ id: `mossback-${this.mossbacks.length}`, path, speed: 26, rest: 1.6, offset: dice(k) * 9, width: Math.min(9, width), host: "the great roots" });
    }
    // lantern deer on the roots at night
    const roots = (w: Way) => w.kind === "root" && !w.lane;
    const rootEnds = [...new Set(WAYS.filter(roots).flatMap((w) => [w.a, w.b]))];
    for (let k = 0; this.deer.length < 10 && k < 80; k++) {
      yield;
      const a = rootEnds[Math.floor(dice(k * 2.3 + 40) * rootEnds.length)];
      const b = rootEnds[Math.floor(dice(k * 4.1 + 41) * rootEnds.length)];
      if (a === b || flat(NODES[a].p, NODES[b].p) < 30) continue;
      const path = roadPath(a, b, roots);
      if (path && path.long > 30) this.deer.push({ id: `deer-${this.deer.length}`, path, speed: 40, rest: 0.5, offset: dice(k + 3) * 5 });
    }
    // barkbacks between the places that trade, with a porter beside
    const trade = SITES.filter((s) => !s.outdoor && s.tags.some((t) => t === "market" || t === "eat" || t === "work"));
    for (let k = 0; this.haulers.length < 24 && k < 200; k++) {
      yield;
      const A = trade[Math.floor(dice(k * 1.7 + 60) * trade.length)];
      // the first three bring goods to the Moonmarket, and wait there while it is unloaded
      const toMarket = this.haulers.length < 3 && SITE.moonmarket;
      const B = toMarket ? SITE.moonmarket : trade[Math.floor(dice(k * 2.9 + 61) * trade.length)];
      if (A === B || far(NODES[A.node].p, NODES[B.node].p) < 30) continue;
      const path = roadPath(A.node, B.node, (w) => w.hours === "always" && Math.min(w.w[0], w.w[1]) >= 1.8);
      if (!path || path.long < 30 || path.long > 700) continue;
      const kin = (["bole", "cap", "reed", "skein"] as Kindred[])[k % 4];
      const cargo = ["dye pots", "fallen wood", "honey in eleven colors", "living rope", "baskets of soup", "seed sacks", "silk bolts"][k % 7];
      this.haulers.push({ id: `barkback-${this.haulers.length}`, path, speed: 140, rest: toMarket ? 1.2 : 0.35, offset: dice(k + 7) * 6, porter: helper(kin, "porter", k + 101), cargo, from: A.name, to: B.name });
    }
    lap("walkers");
    yield;
    // chorus frogs on lily pads over the Underglow, in choruses
    const blocked = (x: number, z: number) => {
      if (Math.hypot(x, z) < 70 || Math.hypot(x, z) > VALLEY - 24) return true;
      for (const e of ELDERS) if (Math.abs(e.x - x) < 40 && Math.abs(e.z - z) < 40 && Math.hypot(e.x - x, e.z - z) < elderMost(e, 1) + 3) return true;
      // not under a root that lies in the water
      for (const w of waysNear(x, z, 16)) {
        const half = Math.max(w.w[0], w.w[1]) / 2;
        for (const q of w.pts) if (q[1] < 16 && Math.hypot(q[0] - x, q[2] - z) < half * 1.3 + 0.8) return true;
      }
      return false;
    };
    for (let c = 0; c < 24; c++) {
      yield;
      const a = dice(c * 3.3 + 70) * TAU;
      const r = mix(80, VALLEY - 40, dice(c * 1.9 + 71));
      const centre: V3 = [Math.sin(a) * r, 0.05, Math.cos(a) * r];
      this.choruses.push({ c: centre, period: 5 + dice(c) * 5, phase: dice(c + 0.5) });
      for (let k = 0, n = 0; n < 40 && k < 300; k++) {
        const b = dice(c * 100 + k * 1.3) * TAU;
        const d = 2 + Math.sqrt(dice(c * 100 + k * 2.7)) * 26;
        const x = centre[0] + Math.sin(b) * d;
        const z = centre[2] + Math.cos(b) * d;
        if (blocked(x, z)) continue;
        this.frogs.push({ p: [x, 0.06, z], chorus: c });
        n++;
      }
    }
    yield;
    // veil jellies drift between the trunks, low over the water: which tries are in free air is baked (jellies.json)
    for (const k of this.search ? searchJellies() : (BAKED_JELLIES as number[])) this.jellies.push(jellyOf(k));
  }
  /** Where a jelly is: a slow loop round its own middle, never further than one free cell. */
  jellyAt(j: { c: V3; r: number; ph: number }, t: number): V3 {
    return [j.c[0] + Math.sin(t * 0.05 + j.ph) * j.r, j.c[1] + Math.sin(t * 0.13 + j.ph * 2) * 1.2, j.c[2] + Math.cos(t * 0.04 + j.ph) * j.r];
  }
  draw(sink: Sink & { glows?: Glows }, glows: Glows, hour: number, t: number, eye: THREE.Vector3, night: number) {
    if (!this.built) return;
    const E: V3 = [eye.x, eye.y, eye.z];
    // ── flyers ──
    for (const f of this.flights)
      f.offsets.forEach((_, k) => {
        const at = flightAt(f, hour, k);
        const { p, dir } = pointOn(f.pts, f.cum, at.d);
        if (far(p, E) > 900) return;
        flyer(sink, glows, f, k, p, dir, at.resting, t, night, far(p, E));
      });
    // ── Mossbacks ──
    const s = spot();
    for (const [i, m] of this.mossbacks.entries()) {
      const w = walkPos(m, hour, s);
      if (far(s.p, E) > 700) continue;
      mossback(sink, s.p, Math.atan2(s.dx, s.dz), m.width, w.resting ? 0 : w.walked, t, i);
    }
    // ── barkbacks and porters ──
    for (const [i, h] of this.haulers.entries()) {
      const w = walkPos(h, hour, s, 0.5);
      if (far(s.p, E) > 160) continue;
      const face = Math.atan2(s.dx, s.dz);
      barkback(sink, s.p, face, w.resting ? 0 : w.walked, i);
      // the porter keeps beside it, on the other side of the way
      const q = spot();
      walkPos(h, hour, q, -0.45);
      if (far(q.p, E) < 55) figure(sink, h.porter, { p: q.p, face, act: w.resting ? "knot" : "walk", load: "rope" as Load, walked: w.walked, moving: !w.resting }, t, night);
    }
    // ── by night ──
    if (night > 0.3) {
      for (const d of this.deer) {
        const w = walkPos(d, hour, s);
        if (far(s.p, E) > 400) continue;
        deer(sink, glows, s.p, Math.atan2(s.dx, s.dz), w.resting ? 0 : w.walked, t, night, far(s.p, E) < 120);
      }
      if (!this.byChorus.length) for (const f of this.frogs) (this.byChorus[f.chorus] ??= []).push(f);
      for (const [ci, c] of this.choruses.entries()) {
        // one starts, and rings of light spread across the water in time with the call
        if (far(c.c, E) > 520) continue;
        const u = ((t / c.period + c.phase) % 1) * 30;
        for (const f of this.byChorus[ci] ?? []) {
          const d = flat(f.p, c.c);
          const k = Math.exp(-((d - u) * (d - u)) / 6) * night;
          if (k > 0.02) glows.put([f.p[0], f.p[1] + 0.25, f.p[2]], 0x6ad8ff, 0.9, k);
          // a dim spark between calls, so that a chorus can be found
          else glows.put([f.p[0], f.p[1] + 0.25, f.p[2]], 0x3a88c0, 0.4, 0.12 * night);
        }
      }
      for (const j of this.jellies) {
        const p = this.jellyAt(j, t);
        if (far(p, E) > 450) continue;
        glows.put(p, 0x5aa8ff, 1.4, 0.8 * night);
        for (let k = 1; k < 5; k++) glows.put([p[0] + Math.sin(t + k) * 0.1, p[1] - k * 0.7, p[2]], 0x3a78e0, 0.5, (0.5 - k * 0.08) * night);
      }
    }
    // frogs and pads by day, near
    for (const [ci, c] of this.choruses.entries()) {
      if (far(c.c, E) > 100) continue;
      for (const f of this.byChorus[ci] ?? []) {
      if (far(f.p, E) > 70) continue;
      sink.ball([f.p[0], f.p[1] - 0.02, f.p[2]], [0.5, 0, 0], [0, 0.03, 0], [0, 0, 0.5], 0x3f7a3a);
      sink.ball([f.p[0], f.p[1] + 0.1, f.p[2]], [0.14, 0, 0], [0, 0.09, 0], [0, 0, 0.17], 0x6a9a3a);
      }
    }
  }
  /** People who walk with a creature, for the errand check. */
  folk(hour: number): Errand[] {
    const s = spot();
    return this.haulers.map((h) => {
      walkPos(h, hour, s, -0.45);
      return { who: h.id, p: s.p, why: `hauling ${h.cargo} with a barkback`, from: h.from, to: h.to };
    });
  }
  lights(hour: number) {
    const out: { p: V3; by: string; means: "glim" | "water" | "company" | "path" | "alone"; col: number }[] = [];
    const s = spot();
    for (const f of this.frogs) out.push({ p: f.p, by: "chorus frog", means: "water", col: 0x6ad8ff });
    for (const j of this.jellies) out.push({ p: j.c, by: "veil jelly", means: "water", col: 0x5aa8ff });
    for (const d of this.deer) {
      walkPos(d, hour, s);
      out.push({ p: s.p, by: "lantern deer", means: "path", col: 0x9cff7a });
    }
    return out;
  }
}

// ── how each looks ───────────────────────────────────────────────────
const sideOf = (dir: V3): V => {
  const l = Math.hypot(dir[0], dir[2]) || 1;
  return [dir[2] / l, 0, -dir[0] / l];
};
const lvl = (dir: V3): V => {
  const l = Math.hypot(dir[0], dir[2]) || 1;
  return [dir[0] / l, 0, dir[2] / l];
};
const at = (p: V3, f: V, r: V, x: number, y: number, z: number): V => [p[0] + r[0] * x + f[0] * z, p[1] + y, p[2] + r[2] * x + f[2] * z];
const sc = (v: V, k: number): V => [v[0] * k, v[1] * k, v[2] * k];
const UP: V = [0, 1, 0];

/** A sink that draws everything smaller about a point. */
const scaled = (sink: Sink, o: V3, k: number): Sink => {
  const P = (q: V): V => [o[0] + (q[0] - o[0]) * k, o[1] + (q[1] - o[1]) * k, o[2] + (q[2] - o[2]) * k];
  const A = (q: V): V => [q[0] * k, q[1] * k, q[2] * k];
  return {
    ball: (c, ax, ay, az, col) => sink.ball(P(c), A(ax), A(ay), A(az), col),
    limb: (a, b, r, col) => sink.limb(P(a), P(b), r * k, col),
    cone: (a, b, r, col) => sink.cone(P(a), P(b), r * k, col),
    glow: (c, col, size) => sink.glow(P(c), col, size * k),
  };
};
export const flyer = (sink: Sink, glows: Glows, f: Flight, k: number, p: V3, dir: V3, resting: boolean, t: number, night: number, dist: number) => {
  const F = lvl(dir);
  const R = sideOf(dir);
  const seed = f.id.length * 7 + k * 13 + f.pts.length;
  if (f.kind === "velamoth") {
    // broad as a house, velvet-winged and slow; a woven gondola of twenty hangs below
    const col = VELVET[seed % VELVET.length];
    const beat = resting ? 0.9 : Math.sin(t * 1.3 + k) * 0.45;
    sink.ball(at(p, F, R, 0, 0, 0), sc(R, 0.9), sc(UP, 0.8), sc(F, 2.6), col);
    sink.ball(at(p, F, R, 0, 0.2, 2.5), sc(R, 0.7), sc(UP, 0.6), sc(F, 0.7), col);
    for (const s of [-1, 1])
      for (const [z, span, chord] of [[0.6, 5.2, 2.4], [-1.2, 3.6, 1.8]] as const) {
        const up = Math.sin(beat) * span * 0.6;
        const out = Math.cos(beat) * span * 0.55;
        const c = at(p, F, R, s * (out + 0.6), up * 0.6 + 0.2, z);
        const ax: V = [R[0] * s * out, up, R[2] * s * out];
        sink.ball(c, ax, [0, 0.08, 0], sc(F, chord), shadeOf(col, z > 0 ? 1.15 : 0.9));
        // an eye on each wing
        sink.ball([c[0] + ax[0] * 0.3, c[1] + ax[1] * 0.3 + 0.1, c[2] + ax[2] * 0.3], sc(R, 0.5), [0, 0.04, 0], sc(F, 0.5), 0xe8c060);
      }
    for (const s of [-1, 1]) sink.limb(at(p, F, R, s * 0.25, 0.4, 3), at(p, F, R, s * 0.9, 1.4, 4.2), 0.05, 0x2a1a10);
    // the gondola on four lines
    const g = at(p, F, R, 0, -3.4, 0);
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) sink.limb(at(p, F, R, x * 0.5, -0.5, z * 0.8), at(p, F, R, x * 1.6, -3.0, z * 1.6), 0.03, 0x8a7a50);
    sink.ball(g, sc(R, 2.1), sc(UP, 0.7), sc(F, 2.4), 0xb08a50);
    if (dist < 160)
      for (let i = 0; i < 20; i++) {
        const x = ((i % 5) - 2) * 0.62;
        const z = (Math.floor(i / 5) - 1.5) * 0.85;
        sink.ball(at(g as V3, F, R, x, 0.6, z), [0.14, 0, 0], [0, 0.22, 0], [0, 0, 0.14], [0x8a5638, 0xc08f62, 0x5e3a26, 0x74472e][i % 4]);
      }
    return;
  }
  if (f.kind === "dart") {
    // a jewel-bright bird the size of a pony, and one messenger with strong nerves
    const col = [0x1fa8a0, 0xe0503a, 0x3a6ad8, 0xe8b02a][seed % 4];
    const beat = resting ? 1.2 : Math.sin(t * 9 + k) * 0.8;
    sink.ball(at(p, F, R, 0, 0, 0), sc(R, 0.35), sc(UP, 0.35), sc(F, 0.8), col);
    sink.ball(at(p, F, R, 0, 0.25, 0.75), sc(R, 0.24), sc(UP, 0.24), sc(F, 0.28), col);
    sink.limb(at(p, F, R, 0, 0.22, 0.95), at(p, F, R, 0, 0.18, 1.3), 0.04, 0xe8d070);
    for (const s of [-1, 1]) sink.ball(at(p, F, R, s * 0.9 * Math.cos(beat), Math.sin(beat) * 0.6, 0), [R[0] * s * Math.cos(beat) * 0.9, Math.sin(beat) * 0.5, R[2] * s * Math.cos(beat) * 0.9], [0, 0.04, 0], sc(F, 0.35), shadeOf(col, 1.2));
    sink.ball(at(p, F, R, 0, 0.05, -0.9), sc(R, 0.25), [0, 0.03, 0], sc(F, 0.4), shadeOf(col, 0.8));
    // the rider, low on its back
    sink.ball(at(p, F, R, 0, 0.5, 0.05), sc(R, 0.13), sc(UP, 0.22), sc(F, 0.12), 0xe9d9b8);
    sink.ball(at(p, F, R, 0, 0.78, 0.12), sc(R, 0.08), sc(UP, 0.08), sc(F, 0.08), 0x8a5638);
    return;
  }
  if (f.kind === "loftwhale") {
    // drawn at six tenths, so that all of it stays inside the air its route keeps clear
    const S = scaled(sink, p, 0.6);
    // floats on its own gas and grazes on spores; carries freight, a wedding or a small school
    const roll = Math.sin(t * 0.2 + k) * 0.3;
    S.ball(at(p, F, R, 0, roll, 0), sc(R, 4.6), sc(UP, 4), sc(F, 13), 0xc8c0b0);
    S.ball(at(p, F, R, 0, -2.6 + roll, 0), sc(R, 3.6), sc(UP, 1.6), sc(F, 11), 0xe8e0d0);
    for (const s of [-1, 1]) S.ball(at(p, F, R, s * 5, roll + Math.sin(t * 0.6) * 0.6, 2), [R[0] * s * 3, 0.3, R[2] * s * 3], [0, 0.2, 0], sc(F, 2), 0xb8b0a0);
    S.ball(at(p, F, R, 0, roll + 1.5, -12.5), [R[0] * 3, 0, R[2] * 3], [0, 0.25, 0], sc(F, 1.5), 0xb8b0a0);
    const what = seed % 3;
    const under = at(p, F, R, 0, -6.5, 0);
    for (const [x, z] of [[-2, -6], [2, -6], [-2, 6], [2, 6]]) S.limb(at(p, F, R, x, -3.2, z), at(p, F, R, x * 1.1, -6, z * 0.9), 0.06, 0x8a7a50);
    S.ball(under, sc(R, 2.6), sc(UP, 0.7), sc(F, 6.5), what === 0 ? 0x9a7a4a : what === 1 ? 0xf0b8cf : 0x7fbf6a);
    if (what === 1) for (let i = 0; i < 9; i++) S.ball(at(under as V3, F, R, Math.sin(i) * 2, 0.7, (i - 4) * 1.3), [0.3, 0, 0], [0, 0.3, 0], [0, 0, 0.3], [0xf06a9a, 0xf4f0e0, 0xf2c84b][i % 3]);
    if (what === 2) for (let i = 0; i < 8; i++) S.ball(at(under as V3, F, R, ((i % 2) - 0.5) * 1.4, 0.75, (Math.floor(i / 2) - 1.5) * 1.6), [0.13, 0, 0], [0, 0.2, 0], [0, 0, 0.13], 0xe9d9b8);
    return;
  }
  // a ribbonwing ripples like a scarf in a river; six riders sit in a line
  const segs = 12;
  for (let i = 0; i < segs; i++) {
    const back = i * 1.4;
    const wave = Math.sin(t * 3 - i * 0.6 + k) * 0.6;
    const c: V = [p[0] - F[0] * back + R[0] * wave, p[1] + Math.sin(t * 2 - i * 0.5) * 0.3, p[2] - F[2] * back + R[2] * wave];
    sink.ball(c, sc(R, 0.42), sc(UP, 0.3), sc(F, 0.8), i === 0 ? 0x2a6a8a : 0x3a8aa8);
    const beat = Math.sin(t * 4 - i * 0.7) * 0.7;
    for (const s of [-1, 1]) sink.ball([c[0] + R[0] * s * 1.3, c[1] + Math.sin(beat) * 0.5, c[2] + R[2] * s * 1.3], [R[0] * s * 1.2, Math.sin(beat) * 0.4, R[2] * s * 1.2], [0, 0.03, 0], sc(F, 0.5), 0x7fd0e0);
    if (i >= 2 && i < 8) {
      sink.ball([c[0], c[1] + 0.45, c[2]], sc(R, 0.14), sc(UP, 0.22), sc(F, 0.13), [0xe9d9b8, 0xd6c0e0, 0xbfe0d8][i % 3]);
      sink.ball([c[0], c[1] + 0.75, c[2]], sc(R, 0.09), sc(UP, 0.09), sc(F, 0.09), 0x74472e);
    }
  }
  void glows;
  void night;
};
const shadeOf = (c: number, k: number) => {
  const r = Math.min(255, Math.round(((c >> 16) & 255) * k));
  const g = Math.min(255, Math.round(((c >> 8) & 255) * k));
  const b = Math.min(255, Math.round((c & 255) * k));
  return (r << 16) | (g << 8) | b;
};

export const mossback = (sink: Sink, p: V3, face: number, width: number, walked: number, t: number, i: number) => {
  // a colossal tortoise with a garden, a pond and a few tenants on its shell; it votes
  const F: V = [Math.sin(face), 0, Math.cos(face)];
  const R: V = [Math.cos(face), 0, -Math.sin(face)];
  const w = width / 2;
  const L = width * 0.8;
  const cycle = width * 0.9;
  const ph = (walked / cycle) * TAU;
  const lift = 0.6;
  const body = at(p, F, R, 0, 2.6, 0);
  for (const [x, z, o] of [[-1, 1, 0], [1, 1, Math.PI], [-1, -1, Math.PI], [1, -1, 0]] as const) {
    const swing = walked ? Math.sin(ph + o) : 0;
    const foot = at(p, F, R, x * w * 0.95, Math.max(0, Math.cos(ph + o)) * lift * (walked ? 1 : 0), z * L * 0.55 + swing * 1.2);
    const hip = at(p, F, R, x * w * 0.7, 2.6, z * L * 0.45);
    sink.limb(foot, hip, 1.1, 0x6a6a52);
    sink.ball(foot, [1.3, 0, 0], [0, 0.5, 0], [0, 0, 1.3], 0x5a5a44);
  }
  sink.ball(body, sc(R, w * 1.05), sc(UP, 3.2), sc(F, L * 0.72), 0x5a6a3a);
  sink.ball(at(p, F, R, 0, 2.2, 0), sc(R, w * 1.15), sc(UP, 1.3), sc(F, L * 0.78), 0x4a4a32);
  const nod = Math.sin(t * 0.3 + i) * 0.4;
  const head = at(p, F, R, 0, 2.6 + nod, L * 0.75);
  sink.limb(at(p, F, R, 0, 2.6, L * 0.4), head, 1.1, 0x6a6a52);
  sink.ball(head, sc(R, 1.4), sc(UP, 1.2), sc(F, 1.8), 0x707256);
  for (const s of [-1, 1]) sink.ball(at(p, F, R, s * 0.9, 3.1 + nod, L * 0.75 + 1.3), [0.22, 0, 0], [0, 0.22, 0], [0, 0, 0.1], 0x1a1208);
  // the garden on its shell
  const top = (x: number, z: number) => at(p, F, R, x * w, 2.6 + 3.1 * Math.sqrt(Math.max(0, 1 - x * x - z * z)) - 0.1, z * L * 0.7);
  sink.ball(top(0.2, -0.1), [1.4, 0, 0], [0, 0.06, 0], [0, 0, 1.1], 0x3a78a8);
  for (let k = 0; k < 7; k++) {
    const x = Math.sin(k * 2.4 + i) * 0.55;
    const z = Math.cos(k * 2.4 + i) * 0.55;
    sink.ball(top(x, z), [0.9, 0, 0], [0, 0.7 + (k % 3) * 0.3, 0], [0, 0, 0.9], [0x4f8a2e, 0x6fa23a, 0x3e6a2a, 0xc05a7a][k % 4]);
  }
  const tree = top(-0.25, 0.3);
  sink.limb(tree, [tree[0], tree[1] + 3, tree[2]], 0.25, 0x5a3a24);
  sink.ball([tree[0], tree[1] + 3.6, tree[2]], [1.6, 0, 0], [0, 1.2, 0], [0, 0, 1.6], 0x4a8a3a);
  const hut = top(0.35, 0.35);
  sink.ball(hut, [0.9, 0, 0], [0, 0.8, 0], [0, 0, 0.9], 0xd8c09a);
  sink.ball([hut[0], hut[1] + 0.8, hut[2]], [1.3, 0, 0], [0, 0.45, 0], [0, 0, 1.3], 0xc2573e);
};

export const barkback = (sink: Sink, p: V3, face: number, walked: number, i: number) => {
  // a long beetle with a shell like polished bark, six short legs under it whose hooked feet grip even the underside
  // of a limb, feelers forward; on its back a cradle of woven cane, the load lashed in it with rope
  const F: V = [Math.sin(face), 0, Math.cos(face)];
  const R: V = [Math.cos(face), 0, -Math.sin(face)];
  const ph = (walked / 0.7) * TAU;
  const bob = walked ? Math.abs(Math.sin(ph)) * 0.02 : 0;
  const body = at(p, F, R, 0, 0.42 + bob, 0);
  sink.ball(body, sc(R, 0.5), sc(UP, 0.26), sc(F, 1.05), 0x4a2e18);
  // the split of the wing cases down the back, and a lighter rim
  sink.limb(at(p, F, R, 0, 0.66 + bob, -0.95), at(p, F, R, 0, 0.67 + bob, 0.7), 0.025, 0x241408);
  sink.ball(at(p, F, R, 0, 0.36 + bob, 0), sc(R, 0.53), sc(UP, 0.12), sc(F, 1.08), 0x6a4426);
  // head, jaws and feelers
  const head = at(p, F, R, 0, 0.38 + bob, 1.1);
  sink.ball(head, sc(R, 0.26), sc(UP, 0.18), sc(F, 0.22), 0x2a1a0c);
  for (const s of [-1, 1]) {
    sink.limb(at(p, F, R, s * 0.1, 0.32, 1.28), at(p, F, R, s * 0.16, 0.26, 1.42), 0.03, 0x1a1008);
    sink.limb(at(p, F, R, s * 0.12, 0.48, 1.25), at(p, F, R, s * 0.45, 0.85, 1.75), 0.018, 0x1a1008);
  }
  for (let k = 0; k < 6; k++) {
    const s = k % 2 ? 1 : -1;
    const z = (Math.floor(k / 2) - 1) * 0.6;
    const sw = walked ? Math.sin(ph + k * 2.1) * 0.12 : 0;
    const lift = Math.max(0, Math.cos(ph + k * 2.1)) * 0.07 * (walked ? 1 : 0);
    // short legs that bend down from under the shell, the knee just past its edge
    const hip = at(p, F, R, s * 0.32, 0.3, z);
    const knee = at(p, F, R, s * 0.62, 0.36 + lift, z + sw * 0.5);
    const foot = at(p, F, R, s * 0.72, 0.02 + lift, z + sw);
    sink.limb(hip, knee, 0.05, 0x2a1a0c);
    sink.limb(knee, foot, 0.04, 0x2a1a0c);
  }
  // the cradle, and what is in it: logs of fallen wood, or jars, lashed with two ropes
  const top = 0.7 + bob;
  sink.ball(at(p, F, R, 0, top, -0.1), sc(R, 0.48), sc(UP, 0.08), sc(F, 0.75), 0xb88a4e);
  if (i % 2 === 0)
    for (let k = 0; k < 3; k++) {
      const x = (k - 1) * 0.24;
      const y = top + 0.12 + (k === 1 ? 0.2 : 0);
      sink.limb(at(p, F, R, x, y, -0.75), at(p, F, R, x, y, 0.55), 0.11, [0x8a6a44, 0x7a5a34, 0x9a7a54][k]);
    }
  else
    for (let k = 0; k < 4; k++) {
      const c = at(p, F, R, ((k % 2) - 0.5) * 0.42, top + 0.2, (Math.floor(k / 2) - 0.5) * 0.6 - 0.1);
      sink.ball(c, [0.18, 0, 0], [0, 0.2, 0], [0, 0, 0.18], [0xc9a24a, 0xe8c04a, 0xb8603a, 0x9aa85a][k]);
      sink.limb([c[0], c[1] + 0.15, c[2]], [c[0], c[1] + 0.3, c[2]], 0.06, 0x8a5a2a);
    }
  // two ropes over the load and down to the cradle on both sides
  for (const z of [-0.45, 0.25])
    for (const s of [-1, 1]) sink.limb(at(p, F, R, s * 0.47, top, z), at(p, F, R, 0, top + 0.5, z), 0.018, 0xd8c8a0);
};

export const deer = (sink: Sink, glows: Glows, p: V3, face: number, walked: number, t: number, night: number, near: boolean) => {
  // fireflies live in the antlers; the two have not been apart in living memory
  const F: V = [Math.sin(face), 0, Math.cos(face)];
  const R: V = [Math.cos(face), 0, -Math.sin(face)];
  const crown = at(p, F, R, 0, 1.9, 0.75);
  for (let k = 0; k < 7; k++) {
    const a = t * 0.8 + k * 0.9;
    glows.put([crown[0] + Math.sin(a) * 0.5, crown[1] + Math.sin(a * 1.3) * 0.3 + 0.3, crown[2] + Math.cos(a) * 0.5], 0x9cff7a, 0.35, night * (0.6 + 0.4 * Math.sin(t * 3 + k)));
  }
  if (!near) return;
  const ph = (walked / 1.2) * TAU;
  sink.ball(at(p, F, R, 0, 1.05, 0), sc(R, 0.3), sc(UP, 0.32), sc(F, 0.7), 0x8a6a4a);
  sink.limb(at(p, F, R, 0, 1.2, 0.55), crown, 0.11, 0x8a6a4a);
  sink.ball(crown, sc(R, 0.15), sc(UP, 0.17), sc(F, 0.3), 0x9a7a5a);
  for (const s of [-1, 1]) sink.limb(crown, at(p, F, R, s * 0.45, 2.6, 0.6), 0.03, 0xd8c8a8);
  for (let k = 0; k < 4; k++) {
    const s = k % 2 ? 1 : -1;
    const z = k < 2 ? 0.45 : -0.45;
    const sw = walked ? Math.sin(ph + k * 1.6) * 0.22 : 0;
    sink.limb(at(p, F, R, s * 0.16, 0.95, z), at(p, F, R, s * 0.16, 0, z + sw), 0.05, 0x6a4a34);
  }
};
export { roadPath };
void HOMES;
void wayLength;
