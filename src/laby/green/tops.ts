/**
 * How every trunk ends (audit #17; the user: "Never: stumps", and no living wood is ever cut). An Elder's trunk is
 * never left open or cut flat: above its highest gallery it draws in to a closed, rounded crotch and goes on as wood,
 * one of three ways, by its own seed, no two alike:
 *  - fork: it divides into three to five limbs that rise, lean out and carry its crown;
 *  - lean: it bends over and grows into a neighbour's trunk, a graft with a collar where they meet;
 *  - fig: a strangler fig has wrapped it to the tip and goes on upwards as a stem of its own that forks.
 * Anwe's leader ends under the Highest Cup, its three stems opening round the basin like sepals.
 *
 * tree.ts draws the trunk up to `topOf(e).tip` with `closing` (so its last ring is a point) and calls `elderTop`.
 */
import { add, clamp, curve, dice, far, flat, lerp, mix, mul, polar, smooth, sub, TAU, unit, type V3 } from "../base";
import type { Leaves } from "../leaves";
import { blend, type Grow, type RGB, rgb, tone } from "../mesh";
import { BOUGHS, CAPS, crownOf, ELDERS, elderMid, elderMost, elderR, girth, GREAT_CAPS, LIMBS, SLOTS, type Elder } from "../plan";
import { inTheWay } from "../street";

export type Way = "fork" | "lean" | "fig";
/** A piece of wood the top grows, as a line with its thickness: what it grows out of says `from`. */
export interface Wood {
  pts: V3[];
  r: (t: number) => number;
  /** "trunk": out of its own trunk; a number: out of that piece of this top; "fig": climbs the trunk's bark */
  from: "trunk" | "fig" | number;
  /** leaves it carries at its end */
  leaf?: { r: number; n: number };
}
export interface Top {
  way: Way;
  /** where the trunk begins to draw in, and where it is closed */
  neck: number;
  tip: number;
  dome: number;
  /** how thick the trunk is at its neck */
  R: number;
  wood: Wood[];
  /** the Elder it has grown into */
  into: string | null;
}

/** Planted faults for the checks: an open top, a limb that starts in the air, a top of four times the triangles, a great limb that ends as if sawn off. Never set outside a test. */
export const FAULT = { open: false, loose: false, heavy: false, sawn: false };

const tops = new Map<number, Top>();
/** Forget what was worked out (a check that plants a fault calls it before and after). */
export const forgetTops = () => tops.clear();
const roll = (e: Elder, k: number) => dice(e.n * 17.3 + 900 + k * 1.91);
/** Rows the trunk's sheet gets for its closing crown. */
export const TOP_ROWS = 9;

const lastDeck = (e: Elder) => e.decks[e.decks.length - 1] ?? 0;

/** Why the last piece of wood was refused, for a check that wants to know. */
export const refused: string[] = [];
const no = (why: string, p: V3) => (refused.push(`${why} at ${p.map((v) => v.toFixed(0))}`), false);
/** Anwe's boughs and the limbs of her crown, each with a box round it, so that most points need not look closer. */
const GREAT_WOOD = [...BOUGHS, ...LIMBS].map((b) => {
  const lo: V3 = [Infinity, Infinity, Infinity];
  const hi: V3 = [-Infinity, -Infinity, -Infinity];
  for (const p of b.pts) for (let k = 0; k < 3; k++) (lo[k] = Math.min(lo[k], p[k] - 40)), (hi[k] = Math.max(hi[k], p[k] + 40));
  return { b, lo, hi };
});
/** Whether a piece of wood passes clear of everything it must not grow through (what lies inside its own trunk is in wood). */
const clearPath = (pts: readonly V3[], r: (t: number) => number, own: readonly Elder[], from = 0.12, to = 1) => {
  const n = pts.length - 1;
  const me = own[0];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    if (t < from || t > to) continue;
    const p = pts[i];
    const rr = r(t);
    if (p[1] < topOf(me).tip) {
      const m = elderMid(me, p[1]);
      if (Math.hypot(p[0] - m[0], p[2] - m[2]) < elderMost(me, p[1]) * closing(me, p[1])) continue;
    }
    // its underside clear over the heads of those who walk
    if (inTheWay(p, rr)) return no("street", p);
    // Anwe's trunk, her boughs and the limbs of her crown
    if (p[1] < 300 && Math.hypot(p[0], p[2]) < girth(p[1]) + 12 + rr) return no("anwe", p);
    for (const { b, lo, hi } of GREAT_WOOD) {
      if (p[0] < lo[0] || p[0] > hi[0] || p[1] < lo[1] || p[1] > hi[1] || p[2] < lo[2] || p[2] > hi[2]) continue;
      for (let j = 0; j < b.pts.length; j += 2) if (far(p, b.pts[j]) < b.half(j / (b.pts.length - 1)) * 1.4 + rr + 2) return no(`wood ${b.id}`, p);
    }
    for (const c of GREAT_CAPS) if (Math.hypot(p[0] - c.x, p[2] - c.z) < c.r + rr + 3 && p[1] > c.y - 10 && p[1] < c.y + c.dome + 5) return no(`great cap ${c.id}`, p);
    for (const c of CAPS) if (Math.hypot(p[0] - c.x, p[2] - c.z) < c.r + rr + 1.5 && p[1] > c.foot - 1 && p[1] < c.y + c.dome + 3) return no(`cap ${c.id}`, p);
    // other Elders' trunks
    for (const o of ELDERS) {
      if (own.includes(o) || Math.abs(o.x - p[0]) > 70 || Math.abs(o.z - p[2]) > 70 || p[1] > o.h + 2) continue;
      const m = elderMid(o, p[1]);
      if (Math.hypot(p[0] - m[0], p[2] - m[2]) < elderMost(o, Math.max(0, p[1])) + rr + 1) return no(`trunk ${o.id}`, p);
    }
  }
  return true;
};

/** A line that leaves `a` going `go`, bends, and ends at `b`. */
const bent = (pts: V3[], step = 3) => curve(pts, step);

/** What the top of an Elder is: worked out once. */
export const topOf = (e: Elder): Top => {
  const had = tops.get(e.n);
  if (had) return had;
  const top = e.h * 0.93;
  const R = elderMost(e, top) * 0.92;
  // it draws in over two and a half times its width, as a trunk narrows into what it carries
  const dome = 2.4 * R;
  const tip = Math.max(top + 0.3 * R, lastDeck(e) + 2 + dome);
  const neck = tip - dome;
  const C = crownOf(e);
  const giant = e.h > 165;
  const wood: Wood[] = [];
  const base = elderMid(e, neck - 0.35 * R);
  const at = (y: number) => elderMid(e, y);
  const t: Top = { way: "fork", neck, tip, dome, R, wood, into: null };
  tops.set(e.n, t);

  // ── grown together: where a neighbour's trunk already touches it at its neck, the two are one wood there ──
  const own: Elder[] = [e];
  for (const o of ELDERS) {
    if (o === e || Math.abs(o.x - e.x) > 40 || Math.abs(o.z - e.z) > 40 || neck > o.h * 0.9) continue;
    if (flat(at(neck), elderMid(o, neck)) < elderMost(e, neck) + elderMost(o, neck) + 1.5) {
      t.way = "lean";
      t.into = o.id;
      own.push(o);
      break;
    }
  }
  // ── lean: about one in four grows into a neighbour, where one stands at the right distance and height ──
  const leaning = t.way === "fork" && !e.young && e.habit !== 7 && roll(e, 1) < 0.3;
  if (leaning) {
    const from = at(neck);
    const list: { o: Elder; y: number; d: number; score: number }[] = [];
    for (const o of ELDERS) {
      if (o === e || o.young || flat(from, [o.x, 0, o.z]) > 90) continue;
      if (tops.get(o.n)?.into === e.id) continue;
      for (let dy = -6; dy <= 22; dy += 4) {
        const y = tip + dy;
        if (y > o.h * 0.8 || y < 24) continue;
        if (o.decks.some((d) => Math.abs(d - y) < 6)) continue;
        if (SLOTS[o.n].some((s) => y > s.y - 4 && y < s.y + s.h + 4)) continue;
        const d = flat(from, elderMid(o, y));
        if (d < 16 || d > 62) continue;
        list.push({ o, y, d, score: Math.abs(d - 34) + Math.abs(dy - 6) * 0.5 });
      }
    }
    list.sort((a, b) => a.score - b.score);
    for (const { o, y, d } of list.slice(0, 24)) {
      const end = elderMid(o, y);
      const oR = elderMost(o, y) * 0.62;
      const go = unit([end[0] - from[0], 0, end[2] - from[2]]);
      const r0 = R * (0.5 + roll(e, 2) * 0.12);
      const r1 = Math.min(r0 * 0.72, oR);
      if (r1 < 1.2) continue;
      const p1 = add(at(neck + dome * 0.6), mul(go, R * 0.4));
      const arch = d * (0.08 + roll(e, 3) * 0.08) + 3;
      const mid = add(lerp(p1, end, 0.45), [go[2] * d * 0.06 * (roll(e, 4) - 0.5), arch, -go[0] * d * 0.06 * (roll(e, 4) - 0.5)]);
      const pts = bent([base, p1, mid, end], 3.2);
      // a collar swells where the two have grown together
      const r = (q: number) => mix(r0, r1, q ** 0.9) * (1 + 0.38 * smooth(0.82, 1, q)) * (1 + 0.06 * Math.sin(q * 13 + e.n));
      if (!clearPath(pts, r, [e, o], 0.12, 0.9)) continue;
      t.way = "lean";
      t.into = o.id;
      own.push(o);
      wood.push({ pts, r, from: "trunk" });
      break;
    }
  }
  const fig = t.way === "fork" && (e.habit === 7 || (!e.young && roll(e, 5) < 0.3));

  // ── the limbs that carry the crown ──
  const many = t.way === "lean" ? 2 : 3 + Math.floor(roll(e, 6) * 3);
  const a0 = roll(e, 7) * TAU;
  // a fig's own stem goes on up out of the closed tip; the limbs fork from it
  let foot = base;
  let lift = 0;
  const rise0 = e.h * (0.05 + roll(e, 8) * 0.05) + 5;
  const sway = roll(e, 9) * TAU;
  const end0 = add(at(tip), [Math.sin(sway) * rise0 * 0.25, rise0, Math.cos(sway) * rise0 * 0.25]);
  const stem = bent([at(tip - dome * 0.55), at(tip + rise0 * 0.15), lerp(at(tip), end0, 0.6), end0], 2.5);
  const sr = (q: number) => mix(R * 0.64, 0.4, q ** 0.8) * (1 + 0.1 * Math.sin(q * 17 + e.n));
  // a fig needs free air over the tip for its stem
  if (fig && clearPath(stem, sr, own, 0.3)) t.way = "fig";
  if (t.way === "fig") {
    const rise = rise0;
    wood.push({ pts: stem, r: sr, from: "fig", leaf: { r: C * 0.12 + 2.5, n: 14 } });
    // its roots wrap the trunk to the tip and on to the stem: three to five, both ways round
    const roots = 3 + Math.floor(roll(e, 10) * 3);
    // from above its highest gallery, so that none crosses a street
    const y0 = Math.max(lastDeck(e) + 3, neck - e.h * (0.2 + roll(e, 11) * 0.25));
    for (let k = 0; k < roots; k++) {
      const turn = (k / roots) * TAU + roll(e, 12 + k) * 0.9;
      const dir = k % 2 ? -1 : 1;
      const pitch = 0.03 + roll(e, 20 + k) * 0.05;
      const thick = (0.8 + roll(e, 30 + k) * 0.9) * mix(0.7, 1.4, smooth(4, 10, e.r));
      const pts: V3[] = [];
      for (let y = y0; y <= tip + rise * 0.3; y += 2.2) {
        const a = turn + dir * (y - y0) * pitch + 0.4 * Math.sin(y * 0.11 + k * 2 + e.n);
        let rr: number;
        let c = at(y);
        if (y <= stem[0][1]) rr = elderR(e, a, Math.max(-1, y)) * closing(e, y) + thick * 0.4;
        else {
          // where the trunk has narrowed into the fig's own stem it holds on round that
          let j = 0;
          while (j < stem.length - 1 && stem[j + 1][1] < y) j++;
          c = stem[j];
          rr = sr(j / (stem.length - 1)) + thick * 0.3;
        }
        pts.push([c[0] + Math.sin(a) * rr, y, c[2] + Math.cos(a) * rr]);
      }
      const rr = (q: number) => thick * (1.25 - 0.55 * q) * (1 + 0.18 * Math.sin(q * 21 + k));
      if (clearPath(pts, rr, own, 0)) wood.push({ pts, r: rr, from: "fig" });
    }
    foot = stem[Math.floor(stem.length * 0.55)];
    lift = rise * 0.55;
  }
  for (let k = 0; k < many; k++) {
    const spread = TAU / many;
    let a = a0 + k * spread + (roll(e, 40 + k) - 0.5) * spread * 0.6;
    // a leaning tree's two limbs stand away from the side it leans to
    if (t.way === "lean" && t.into) {
      const o = ELDERS.find((x) => x.id === t.into)!;
      a = Math.atan2(o.x - e.x, o.z - e.z) + Math.PI + (k ? 1 : -1) * (0.7 + roll(e, 40 + k) * 0.6);
    }
    // they spread like a vase and reach well out, so that the wood is seen to divide before the leaves begin
    const out0 = C * (giant ? 0.34 + roll(e, 50 + k) * 0.26 : 0.36 + roll(e, 50 + k) * 0.3);
    const rise0 = e.h * (0.07 + roll(e, 60 + k) * 0.08) + 5;
    // a fork's first limb is its leader, going on up out of the narrowed trunk; the others leave its sides
    const leader = t.way === "fork" && k === 0;
    const r0 = (t.way === "fig" ? R * 0.32 : leader ? R * 0.62 : R * [0, 0, 0.5, 0.5, 0.46, 0.42][many]) * (0.88 + roll(e, 70 + k) * 0.24);
    const from = t.way === "fig" ? foot : at(neck - 0.35 * R + dome * 0.3 * (k / many));
    // round the tip first, then shorter and lower where a street or a neighbour is in the way
    for (let tries = 0; tries < 24; tries++, a += 0.785) {
      const out = out0 * [1, 0.7, 1.2][Math.floor(tries / 8)] * (leader ? 0.3 : 1);
      const rise = (tries < 8 ? rise0 : tries < 16 ? rise0 * 0.45 : 1.5) * (leader ? 1.6 : 1);
      const dir: V3 = [Math.sin(a), 0, Math.cos(a)];
      const p0 = FAULT.loose ? add(from, mul(dir, R * 3)) : from;
      const p1 = t.way === "fig" ? add(foot, add(mul(dir, R * 0.4), [0, 2.5, 0])) : leader ? add(at(neck + dome * 0.6), mul(dir, R * 0.08)) : add(at(neck + dome * (0.2 + (0.3 * k) / many)), mul(dir, R * 0.5));
      const head = add(at(tip), [0, lift, 0]);
      const bow = (roll(e, 80 + k) - 0.5) * 0.8;
      const side: V3 = [dir[2] * bow, 0, -dir[0] * bow];
      const p3 = add(head, add(mul(dir, out), [0, rise, 0]));
      // a gentle bow from where it leaves the trunk to its tip: a sharp turn in wood this thick folds its skin
      const p2 = add(lerp(p1, p3, 0.5), add(mul(side, out * 0.3), [0, rise * 0.12, 0]));
      const pts = bent([p0, p1, p2, p3], 2);
      // thick where it leaves the trunk, as wood grows round a fork
      // it narrows all the way, to a hand's width at its tip
      const r = (q: number) => mix(r0, 0.3, q ** 0.55) * (1 + 0.08 * Math.sin(q * 11 + k + e.n)) * (1 + 0.25 * smooth(0.3, 0, q));
      if (!clearPath(pts, r, own)) continue;
      const me = wood.length;
      wood.push({ pts, r, from: t.way === "fig" ? 0 : "trunk", leaf: { r: C * (giant ? 0.09 : 0.11) + 2, n: giant ? 20 : 11 } });
      // and each gives one or two branches of its own
      const sub2 = 2 + Math.floor(roll(e, 90 + k) * 2);
      for (let q = 0; q < sub2; q++) {
        const s = 0.28 + q * 0.2 + roll(e, 100 + k * 3 + q) * 0.08;
        const j = Math.round(s * (pts.length - 1));
        const from = pts[j];
        const w = a + (q % 2 ? 1 : -1) * (0.6 + roll(e, 110 + k * 3 + q) * 0.6);
        const long = out * (0.4 + roll(e, 120 + k * 3 + q) * 0.25);
        const to = add(from, [Math.sin(w) * long, long * (0.3 + roll(e, 130 + k + q) * 0.5), Math.cos(w) * long]);
        const bp = bent([from, add(lerp(from, to, 0.5), [0, long * 0.08, 0]), to], 2.5);
        const pr = r(s);
        const br = (u: number) => mix(pr * 0.55, 0.26, u ** 0.8);
        if (!clearPath(bp, br, own, 0.3)) continue;
        wood.push({ pts: bp, r: br, from: me, leaf: { r: C * 0.08 + 1.6, n: giant ? 14 : 8 } });
      }
      break;
    }
  }
  return t;
};

/** How much of its girth the trunk keeps at a height: 1 up to its neck, then a round crown closed to a point. */
export const closing = (e: Elder, y: number) => {
  const t = topOf(e);
  if (y <= t.neck) return 1;
  if (FAULT.open) return y >= t.tip ? 0.6 : 1;
  const s = clamp((y - t.neck) / t.dome);
  return (1 - s) ** 0.75;
};
/** The height of a row of the trunk's sheet with `rows` rows, the last TOP_ROWS of them for the closing crown. */
export const trunkY = (e: Elder, v: number, rows: number) => {
  const t = topOf(e);
  const vb = (rows - TOP_ROWS) / rows;
  if (v <= vb) return mix(-8, t.neck, v / vb);
  return t.neck + t.dome * ((v - vb) / (1 - vb));
};

/** The wood and leaves of an Elder's top. */
export const elderTop = (g: Grow, leaves: Leaves, e: Elder, o: { bark: RGB; c0: RGB; c1: RGB; form: number; bloom: RGB }) => {
  const t = topOf(e);
  const fig = tone(blend(o.bark, rgb("#8d927a"), 0.6), 0.95);
  for (const [i, w] of t.wood.entries()) {
    const own = w.from === "fig" ? fig : typeof w.from === "number" && t.way === "fig" ? fig : o.bark;
    g.tube(w.pts, w.r, Math.max(5, Math.min(12, Math.round(w.r(0) * 2.2))) * (FAULT.heavy ? 4 : 1), { kind: "bark", col: tone(own, 0.86 + (i % 3) * 0.05) });
    if (!w.leaf) continue;
    const end = w.pts[w.pts.length - 1];
    const rr = w.leaf.r * (0.85 + dice(e.n * 7 + i) * 0.3);
    leaves.puff(add(end, [0, rr * 0.25, 0]), rr, w.leaf.n, i % 2 ? o.c0 : o.c1, o.form, e.n * 4100 + i * 37, { size: 3.4, squash: 0.6, low: 0.45, second: o.bloom });
  }
};

/** Every Elder's top, for the checks. */
export const allTops = () => ELDERS.map((e) => ({ e, top: topOf(e) }));

// ── Anwe's leader ──────────────────────────────────────────────────────
/**
 * Straight on up to the Highest Cup in one spine and three stems that wind about it. Under the basin the spine closes
 * round (the cup's water lies over it), and the three stems open out under the petals and hold the basin like sepals.
 */
export const anweLeader = (g: Grow, bark: RGB, pale: RGB) => {
  const spine = curve([[0, 284, 0], [5, 316, -4], [-4, 352, 4], [2, 380, -2], [0, 396, 0]], 5);
  const n = spine.length - 1;
  const r = (q: number, a: number) => mix(15, 4.2, q ** 0.7) * (1 + 0.12 * Math.sin(a * 5 + q * 9)) + 4 * smooth(0.9, 1, q);
  // closed at both ends (its foot is inside the trunk), and the closed top is rounded over below
  g.tube(spine, r, 20, { kind: "bark", col: bark }, FAULT.open ? { round: false } : { ends: true });
  // the round crown it closes in, under the water of the basin
  const top = spine[n];
  const R = r(1, 0);
  if (!FAULT.open)
    g.spun([top[0], top[1] - 0.05, top[2]], (v) => [(R + 0.7) * Math.cos((v * Math.PI) / 2), R * 0.45 * Math.sin((v * Math.PI) / 2)], 20, 5, { kind: "bark", col: bark });
  for (let k = 0; k < 3; k++) {
    const line = spine.map((p, i): V3 => {
      const q = i / n;
      const a = (k / 3) * TAU + q * 5.5;
      const rr = mix(13.5, 4.6, q ** 0.7);
      return [p[0] + Math.sin(a) * rr, p[1] - 4, p[2] + Math.cos(a) * rr];
    });
    // at the top each opens out under the petals, a sepal round the basin
    const a = (k / 3) * TAU + 5.5;
    const end = line[n];
    const out = [polar(a + 0.25, 8.5, end[1] + 3.2), polar(a + 0.45, 10.5, end[1] + 6.2)].map((p): V3 => [p[0] + top[0], p[1], p[2] + top[2]]);
    g.tube(curve([...line, ...out], 3), (q) => mix(5.5, 0.5, q ** 1.1), 9, { kind: "bark", col: tone(pale, 0.8 + k * 0.1) });
  }
};

void sub;
