/**
 * The swingvines at work: where they may hang (searchSwings, baked in ../swings.json), what would be wrong with one
 * (swingFaults), and who swings over when. Four people keep each vine going, over and back by turns: whoever comes over
 * steps off to a place on the shelf, and the next of those who wait there sits down for the way back.
 */
import { add, dice, far, flat, mix, type V3 } from "../base";
import { CANALS } from "../canals";
import { RUNS } from "../glim";
import { HOLLOWS } from "../hollow";
import { HOMES } from "../homes";
import { frames } from "../mesh";
import { clearOf, NODES, WAYS, waysNear, type Way } from "../net";
import { LAUGH } from "../laugh";
import { widthAt } from "../roads";
import { SPOTS } from "../spots";
import { type Baked, crossLine, type Landing, netAt, onShelf, seatAt, SHELF, SHELF_WIDE, type Swing, swingOf } from "../swings";
import { woodNear } from "../reach";
import type { Fault } from "./checks";
import { type Elder, ELDERS, elderMid, elderR } from "../plan";
import RUNNERS from "./runners.json";

// ── where they may hang ──────────────────────────────────────────────
const r3 = (x: number) => Math.round(x * 1000) / 1000;
const v3 = (p: V3): V3 => [r3(p[0]), r3(p[1]), r3(p[2])];
/** Lines that must not be crossed besides wood, homes and streets: glim, water, the slide and the runners' vines. */
let lines: { cells: Map<string, V3[]> } | null = null;
const LINE = 8;
const lineNear = (p: V3, r: number) => {
  if (!lines) {
    const cells = new Map<string, V3[]>();
    const put = (q: V3) => {
      const k = `${Math.floor(q[0] / LINE)}/${Math.floor(q[2] / LINE)}`;
      const c = cells.get(k);
      if (c) c.push(q);
      else cells.set(k, [q]);
    };
    const line = (pts: readonly V3[]) => {
      for (let i = 1; i < pts.length; i++) {
        const n = Math.ceil(far(pts[i - 1], pts[i]) / 0.8);
        for (let k = 0; k <= n; k++) put([0, 1, 2].map((c) => mix(pts[i - 1][c], pts[i][c], k / Math.max(1, n))) as V3);
      }
    };
    for (const r of [...RUNS, ...CANALS]) line(r.pts);
    line(LAUGH.pts);
    for (const r of RUNNERS as { a: number; b: number }[]) if (NODES[r.a] && NODES[r.b]) line([add(NODES[r.a].p, [0, 1.6, 0]), add(NODES[r.b].p, [0, 1.6, 0])]);
    lines = { cells };
  }
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of lines.cells.get(`${Math.floor(p[0] / LINE) + i}/${Math.floor(p[2] / LINE) + j}`) ?? []) if (far(q, p) < r) return true;
  return false;
};
/** The point of a street under or over a point: how far beside its middle, how high it runs there, and half how wide it is. */
const overStreet = (w: Way, i: number, p: V3) => {
  const [a, b] = [w.pts[i - 1], w.pts[i]];
  const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[2] - a[2]) * dz) / (dx * dx + dz * dz || 1)));
  return { off: Math.hypot(a[0] + dx * t - p[0], a[2] + dz * t - p[2]), y: mix(a[1], b[1], t), half: widthAt(w, (i - 1 + t) / (w.pts.length - 1)) / 2 };
};
/** What a ball of that radius would touch there, or null; `not` are the streets it belongs to. */
const touches = (p: V3, r: number, not: readonly number[], trunks: readonly string[] = []): string | null => {
  if (clearOf([p], r * 2, trunks) < 0) return "a trunk";
  if (woodNear(p, r)) return "a branch or liana";
  if (lineNear(p, r + 0.5)) return "glim, water, the slide or a runner's vine";
  for (const h of HOMES) if (Math.hypot(h.p[0] - p[0], h.p[2] - p[2]) < h.r + r + 0.4 && p[1] > h.p[1] - 1.5 - r && p[1] < h.p[1] + h.h + r) return "a home";
  for (const s of SPOTS) if (Math.hypot(s.p[0] - p[0], s.p[2] - p[2]) < s.r + r + 0.4 && p[1] > s.p[1] - 2 - r && p[1] < s.p[1] + 8 + r) return "a place";
  for (const w of waysNear(p[0], p[2], r + 8)) {
    if (not.includes(w.id)) continue;
    for (let i = 1; i < w.pts.length; i++) {
      const o = overStreet(w, i, p);
      if (o.off < o.half + r && p[1] > o.y - o.half * 1.5 - r && p[1] < o.y + 1.4 + r) return "a street";
    }
  }
  return null;
};
/** What is wrong with a swingvine: its seat and rider, its vine, its net and its two shelves keep clear of everything. */
export const swingFaults = (s: Swing): Fault[] => {
  const out: Fault[] = [];
  const bad = (at: number, why: string) => out.push({ who: s.id, at, why });
  const own = [s.a.way, s.b.way];
  const n = 14;
  for (let k = 0; k <= n; k++) {
    const a = mix(s.a0, s.a1, k / n);
    const p = seatAt(s, a);
    // (at its two ends the rider is over the shelf)
    const what = touches(add(p, [0, 0.3, 0]), k < 2 || k > n - 2 ? 0.5 : 0.95, own);
    if (what) bad(k / n, `the rider meets ${what}`);
    for (let q = 0.12; q < 0.92; q += 0.1) {
      const w = touches([mix(s.hold[0], p[0], q), mix(s.hold[1], p[1], q), mix(s.hold[2], p[2], q)], 0.2, own.concat(s.on));
      if (w) bad(k / n, `the vine meets ${w}`);
    }
    if (k > 1 && k < n - 1)
      for (const x of [-1, 0, 1]) {
        const q = netAt(s, x, k / n);
        const w = touches(q, 0.45, own);
        if (w) bad(k / n, `the net meets ${w}`);
        if (!x && p[1] - 0.5 - q[1] < 0.9) bad(k / n, `the net is only ${(p[1] - 0.5 - q[1]).toFixed(2)} under the rider's feet`);
      }
  }
  for (const [l, end] of [[s.a, 0], [s.b, 1]] as const)
    for (const x of [-0.75, 0, 0.75])
      for (const y of [0.5, 1.2, 1.8]) {
        const w = touches(onShelf(l, x * SHELF_WIDE, SHELF * 0.7, y), 0.35, own.concat(s.on));
        if (w) bad(end, `its landing meets ${w}`);
      }
  if (s.cross) {
    const line = crossLine(s, 24);
    const L = line.length - 1;
    const trunks = [WAYS[s.a.way].on ?? "", WAYS[s.b.way].on ?? ""];
    for (let i = 2; i <= L - 2; i++) {
      const w = touches(line[i], 0.4, [], i < 6 || i > L - 6 ? trunks : []);
      if (w) bad(i / L, `the vine it hangs from meets ${w}`);
    }
    for (const [q, t] of [[line[0], trunks[0]], [line[L], trunks[1]]] as const) {
      const e = ELDERS.find((x) => x.id === t);
      const m = e && elderMid(e, q[1]);
      if (!e || !m || Math.hypot(q[0] - m[0], q[2] - m[2]) > elderR(e, Math.atan2(q[0] - m[0], q[2] - m[2]), q[1])) bad(0, "the vine it hangs from has grown out of nothing");
    }
    if (Math.min(...line.map((q) => q[1])) < s.hold[1] - 1.5) bad(0, "the vine it hangs from sags past it");
  }
  // it hangs from wood, and a push is all it needs: it ends no higher than it began, but for the push
  if (Math.abs(s.from[1] - s.to[1]) > 1.45) bad(1, `one end lies ${(Math.abs(s.from[1] - s.to[1])).toFixed(2)} over the other: no push does that`);
  if (Math.abs(far(s.hold, s.from) - far(s.hold, s.to)) > 0.12) bad(1, "the vine would have to stretch");
  const w = WAYS[s.on];
  if (s.cross ? !crossLine(s, 40).some((q) => far(q, s.hold) < 0.8) : !w || !w.pts.some((_, i) => i && ((o) => o.off < o.half * 0.65 && s.hold[1] < o.y && s.hold[1] > o.y - o.half * 1.7)(overStreet(w, i, s.hold)))) bad(0, "nothing holds the vine");
  return out;
};
/** How far it is on foot from one place on the streets to another, no farther than `most`. */
const onFoot = (() => {
  let near: Map<number, { to: number; long: number }[]> | null = null;
  return (A: Pick<Landing, "way" | "d">, B: Pick<Landing, "way" | "d">, most: number) => {
    if (!near) {
      near = new Map();
      for (const w of WAYS) if (w.hours === "always") for (const [x, y] of [[w.a, w.b], [w.b, w.a]]) near.set(x, [...(near.get(x) ?? []), { to: y, long: w.long }]);
    }
    const [wa, wb] = [WAYS[A.way], WAYS[B.way]];
    const dist = new Map<number, number>([[wa.a, A.d], [wa.b, wa.long - A.d]]);
    const done = new Set<number>();
    for (;;) {
      let [n, m] = [-1, Infinity];
      for (const [k, v] of dist) if (!done.has(k) && v < m) [n, m] = [k, v];
      if (n < 0 || m > most) return most;
      if (n === wb.a || n === wb.b) return Math.min(most, m + (n === wb.a ? B.d : wb.long - B.d));
      done.add(n);
      for (const { to, long } of near.get(n) ?? []) if (!done.has(to)) dist.set(to, Math.min(dist.get(to) ?? Infinity, m + long));
    }
  };
})();
/**
 * Every place for a swingvine: two street edges that face each other over 4.6 to 13.5 units, one hardly higher than the
 * other, the way round at least 30, and over the middle the underside of a street to hang from, or two trunks a vine can grow between. Those with the longest
 * way round first, never two near each other.
 */
export const searchSwings = (why: Record<string, number> = {}, most = 8): Baked[] => {
  const no = (k: string) => (why[k] = (why[k] ?? 0) + 1);
  type Edge = Landing & { rim: V3 };
  const edges: Edge[] = [];
  for (const w of WAYS) {
    if (w.hours !== "always" || w.kind === "root" || w.lane || Math.min(...w.w) < 1.7 || w.long < 6) continue;
    const f = frames(w.pts);
    let [d, last] = [0, -9];
    for (let i = 0; i < w.pts.length; i++) {
      if (i) d += far(w.pts[i - 1], w.pts[i]);
      if (d < 3 || d > w.long - 3 || d - last < 1.6) continue;
      if (HOLLOWS.some((h) => h.way === w.id && d > h.from - 3 && d < h.to + 3)) continue;
      last = d;
      const half = widthAt(w, d / w.long) / 2;
      const [p, q] = [w.pts[Math.max(0, i - 1)], w.pts[Math.min(w.pts.length - 1, i + 1)]];
      const climb = (q[1] - p[1]) / (flat(p, q) || 1);
      if (Math.abs(climb) > 0.46) continue;
      const l = Math.hypot(f[i].side[0], f[i].side[2]) || 1;
      for (const side of [-1, 1] as const) {
        const out: V3 = [(f[i].side[0] / l) * side, 0, (f[i].side[2] / l) * side];
        // (alongOf(out) runs with the street on one side of it and against it on the other)
        const ahead = (q[0] - p[0]) * out[2] - (q[2] - p[2]) * out[0] > 0 ? 1 : -1;
        const at: Landing = { way: w.id, d: r3(d), side, edge: v3(add(w.pts[i], [out[0] * half, 0, out[2] * half])), out: v3(out), slope: r3(climb * ahead) };
        edges.push({ ...at, rim: onShelf(at, 0, SHELF) });
      }
    }
  }
  const CELL = 13.5;
  const cells = new Map<string, Edge[]>();
  const key = (x: number, z: number) => `${Math.floor(x / CELL)}/${Math.floor(z / CELL)}`;
  for (const e of edges) cells.set(key(e.rim[0], e.rim[2]), [...(cells.get(key(e.rim[0], e.rim[2])) ?? []), e]);
  const found: Baked[] = [];
  for (const A of edges)
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (const B of cells.get(key(A.rim[0] + i * CELL, A.rim[2] + j * CELL)) ?? []) {
          const dy = A.rim[1] - B.rim[1];
          const D = flat(A.rim, B.rim);
          if (B.way === A.way || dy < 0 || dy > 1.4 || D < 4.6 || D > 13.5) continue;
          const u: V3 = [(B.rim[0] - A.rim[0]) / D, 0, (B.rim[2] - A.rim[2]) / D];
          if (A.out[0] * u[0] + A.out[2] * u[2] < 0.7 || B.out[0] * u[0] + B.out[2] * u[2] > -0.7) {
            no("they do not face each other");
            continue;
          }
          const { rim: _a, ...a } = A;
          const { rim: _b, ...b } = B;
          const hold = holdOver(A.rim, u, D, dy);
          const tries: Baked[] = hold ? [{ a, b, hold: v3(hold.at), on: hold.on, round: 0 }] : [];
          for (const high of [10, 12.5, 15]) {
            const c = crossOver(A, B, u, D, dy, high);
            if (c) tries.push({ a, b, ...c, on: -1, round: 0 });
          }
          if (!tries.length) {
            no("nothing over it to hang from");
            continue;
          }
          let baked: Baked | null = null;
          for (const t of tries) {
            const f = swingFaults(swingOf(t, 0));
            if (f.length) no(f[0].why);
            else {
              baked = t;
              break;
            }
          }
          if (!baked) continue;
          const round = onFoot(a, b, 400);
          if (round < 30) no("the way round is short");
          else found.push({ ...baked, round: Math.round(round) });
        }
  const out: Baked[] = [];
  for (const f of found.sort((x, y) => y.round - x.round || x.a.way - y.a.way || x.a.d - y.a.d || x.b.d - y.b.d)) if (out.length < most && !out.some((q) => far(q.hold, f.hold) < 25)) out.push(f);
  return out;
};
/** Between two Elders: a vine from trunk to trunk over the gap, that sags to where a swing must hold on. */
const crossOver = (A: Landing & { rim: V3 }, B: Landing & { rim: V3 }, u: V3, D: number, dy: number, high: number): { hold: V3; cross: [V3, V3] } | null => {
  const x = D / 2 + (2 * high * dy + dy * dy) / (2 * D);
  if (x > D - 1.2) return null;
  const hold: V3 = [A.rim[0] + u[0] * x, A.rim[1] + 0.52 + high, A.rim[2] + u[2] * x];
  const y = hold[1] + 2.2;
  const [e, f] = [A, B].map((l) => ELDERS.find((q) => q.id === WAYS[l.way].on));
  if (!e || !f || e === f || y > Math.min(e.h, f.h) * 0.86) return null;
  const [m, n] = [elderMid(e, y), elderMid(f, y)];
  const L = flat(m, n) || 1;
  const d: V3 = [(n[0] - m[0]) / L, 0, (n[2] - m[2]) / L];
  // it runs beside the line from the middle of one trunk to that of the other, over the swing's own hold
  const off = (hold[0] - m[0]) * d[2] - (hold[2] - m[2]) * d[0];
  const end = (q: Elder, c: V3, way: 1 | -1): V3 | null => {
    const r = elderR(q, Math.atan2(hold[0] - c[0], hold[2] - c[2]), y) * 0.82;
    if (Math.abs(off) > r * 0.85) return null;
    const on = Math.sqrt(r * r - off * off) * way;
    return v3([c[0] + d[2] * off + d[0] * on, y, c[2] - d[0] * off + d[2] * on]);
  };
  const [a, b] = [end(e, m, 1), end(f, n, -1)];
  return a && b ? { hold: v3(hold), cross: [a, b] } : null;
};
/** Where over a gap a vine can hold on so that a swing from the one rim comes out at the other: the underside of a street there. */
const holdOver = (A: V3, u: V3, D: number, dy: number): { at: V3; on: number } | null => {
  /** how far from A it must hang when it holds on that high */
  const reach = (h: number) => D / 2 + (2 * h * dy + dy * dy) / (2 * D);
  for (const h0 of [8, 11, 14, 17, 20]) {
    const x = reach(h0);
    const p: V3 = [A[0] + u[0] * x, A[1], A[2] + u[2] * x];
    let best: { y: number; on: number } | null = null;
    for (const w of waysNear(p[0], p[2], 8)) {
      if (w.hours !== "always") continue;
      for (let i = 1; i < w.pts.length; i++) {
        const o = overStreet(w, i, p);
        if (o.off > o.half * 0.6) continue;
        const y = o.y - o.half * (w.kind === "branch" ? 1.45 : 1);
        if (y > A[1] + 4 && (!best || y < best.y)) best = { y, on: w.id };
      }
    }
    if (!best) continue;
    const h = best.y - A[1] - 0.52;
    const x2 = reach(h);
    if (h < 7 || h > 22 || Math.abs(x2 - x) > 0.5 || x2 > D - 1.2) continue;
    return { at: [A[0] + u[0] * x2, best.y, A[2] + u[2] * x2], on: best.on };
  }
  return null;
};

// ── who swings when ──────────────────────────────────────────────────
/** Seconds of the city's own time in one of its hours (page/clock.ts PACE), and how hard things fall in its units. */
const SECONDS = 240;
const FALL = 5.35;
/** Who rides, in eight turns over and back by turns: after them everybody stands where they stood. */
const TURNS = [0, 1, 2, 3, 1, 0, 3, 2] as const;
export const RIDERS = 4;
/** For each turn, while its rider is under way: on which side each of the others waits. */
const WAITS = TURNS.map((_, k) =>
  Array.from({ length: RIDERS }, (_, who) => {
    if (TURNS[k] === who) return null;
    let n = 1;
    while (TURNS[(k + n) % 8] !== who) n++;
    // (over in even turns, back in odd ones)
    return ((k + n) % 2) as 0 | 1;
  }),
);
/** How long one is under way: half the time a pendulum of that length takes, in hours; and what a turn takes with the change of riders. */
export const swingTime = (s: Pick<Swing, "long">) => (Math.PI * Math.sqrt(s.long / FALL)) / SECONDS;
export const turnTime = (s: Pick<Swing, "long">) => 24 / (Math.round(24 / (swingTime(s) + 6 / SECONDS) / 8) * 8);
export interface Swinger {
  who: number;
  p: V3;
  face: number;
  doing: "ride" | "wait" | "walk";
  walked: number;
  /** how the vine leans, along the way the rider looks */
  tilt: number;
}
/** Each has a place of their own on both shelves, out of the way of whoever goes to the seat or comes from it. */
const PLACES = [[1.08, 0.95], [-1.08, 0.95], [1.2, 0.15], [-1.2, 0.15]] as const;
/** Where one gets off the seat, and the middle of the shelf behind it. */
const [OFF, IN] = [[0, SHELF * 0.92], [0, 0.6]] as const;
/** Where the seat is at an hour, and where its four people are. */
export const swingAt = (s: Swing, hour: number): { angle: number; seat: V3; moving: boolean; people: Swinger[] } => {
  const T = turnTime(s);
  const h = ((((hour + dice(s.a.way) * T * 8) % 24) + 24) % 24) / T;
  const turn = Math.floor(h);
  const k = turn % 8;
  const run = swingTime(s) / T;
  const f = h - turn;
  const over = k % 2 === 0;
  const [a, b] = over ? [s.a0, s.a1] : [s.a1, s.a0];
  const moving = f < run;
  const angle = moving ? mix(a, b, (1 - Math.cos((Math.PI * f) / run)) / 2) : b;
  const seat = seatAt(s, angle);
  const people: Swinger[] = [];
  /** 0 when the vine has come in, 1 when it sets off again */
  const g = moving ? 0 : (f - run) / (1 - run);
  const face = (out: V3, away: 1 | -1) => Math.atan2(out[0] * away, out[2] * away);
  /** Somebody on their way over a shelf, by its own measures (onShelf), between two moments of the change. */
  const step = (who: number, l: Landing, line: readonly (readonly [number, number])[], from: number, to: number, first: 1 | -1) => {
    const t = Math.max(0, Math.min(1, (g - from) / (to - from)));
    const legs = line.slice(1).map((q, i) => Math.hypot(q[0] - line[i][0], q[1] - line[i][1]));
    const walked = legs.reduce((x, y) => x + y, 0) * t;
    let [i, d] = [0, walked];
    while (i < legs.length - 1 && d > legs[i]) d -= legs[i++];
    const at = (e: number) => onShelf(l, mix(line[i][0], line[i + 1][0], e), mix(line[i][1], line[i + 1][1], e));
    const on = t > 0 && t < 1;
    const [p, q] = [at(0), at(1)];
    people.push({ who, p: at(d / legs[i]), face: on ? Math.atan2(q[0] - p[0], q[2] - p[2]) : face(l.out, t <= 0 ? first : 1), doing: on ? "walk" : "wait", walked, tilt: 0 });
  };
  for (let who = 0; who < RIDERS; who++) {
    const now = WAITS[k][who];
    if (now === null) {
      const way = over ? 1 : -1;
      if (moving) {
        people.push({ who, p: seat, face: Math.atan2(s.u[0] * way, s.u[2] * way), doing: "ride", walked: 0, tilt: angle * way });
        continue;
      }
      // off the seat and to their place
      const l = over ? s.b : s.a;
      step(who, l, [OFF, IN, PLACES[who]], 0, 0.46, -1);
      continue;
    }
    const l = now ? s.b : s.a;
    // the next one goes to the seat when it is free
    if (WAITS[(k + 1) % 8][who] === null) step(who, l, [PLACES[who], IN, OFF], 0.5, 0.94, 1);
    else people.push({ who, p: onShelf(l, PLACES[who][0], PLACES[who][1]), face: face(l.out, 1), doing: "wait", walked: 0, tilt: 0 });
  }
  return { angle, seat, moving, people };
};
