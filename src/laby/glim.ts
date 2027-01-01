/**
 * The way of the glim, and of the clear water beside it: two directed lists of runs in space. A drop can be followed
 * from the Thirst to the crown, down both arms and back. Drawing, light, machines and checks read these lists.
 */
import { add, clamp, curve, dice, far, flat, last as end, lengthOf, mix, mul, nearest, polar, smooth, sub, TAU, turnGap, turnOf, unit, type V3 } from "./base";
import {
  BOUGHS,
  coilNear,
  ELDERS,
  elderMid,
  elderR,
  girth,
  HEART,
  trunkHull,
  GREAT_CAPS,
  LIMBS,
  trunkAt,
  STEMS,
  stemTurn,
  WATER,
  type Elder,
  type GreatCap,
} from "./plan";
import { bathsOn, capTop, clearOf, waysNear, yRange, type Way } from "./net";
import { POOLS, SLIDES } from "./spill";
import { FALLS, notchAt, rimAt, wallAt } from "./ground";

export type RunKind =
  /** drawn up inside living wood: the only way up */
  | "rise"
  /** an open channel of bark, cane or amber */
  | "channel"
  /** free, or down a fold of the bark */
  | "fall"
  /** still, in a basin or the Underglow */
  | "pool";
export interface Joint {
  id: string;
  p: V3;
  what: string;
}
export interface Run {
  id: string;
  from: string;
  to: string;
  kind: RunKind;
  pts: V3[];
  w: number;
  water: boolean;
  /** what carries it */
  on: string;
}
const joints = new Map<string, Joint>();
const runs: Run[] = [];
const joint = (id: string, p: V3, what: string) => {
  joints.set(id, { id, p, what });
  return id;
};
const run = (from: string, to: string, kind: RunKind, pts: V3[], w: number, on: string, water = false) => {
  const line = [...pts];
  line[0] = joints.get(from)!.p;
  line[line.length - 1] = joints.get(to)!.p;
  if (kind === "channel" || kind === "fall") {
    // Never up, and never under the place it goes to.
    const n = line.length - 1;
    const [a, b] = [line[0][1], line[n][1]];
    let y = a;
    for (let i = 1; i < n; i++) {
      const rest = (n - i) / n;
      y = Math.min(y - (a - b) * 1e-4, Math.max(line[i][1], b + (a - b) * 0.02 * rest));
      line[i] = [line[i][0], y, line[i][2]];
    }
  }
  runs.push({ id: `${from}>${to}`, from, to, kind, pts: line, w, water, on });
};
/** Evens out a line so that it never climbs. */
export const down = (pts: V3[]): V3[] => {
  let y = pts[0][1];
  return pts.map((p) => [p[0], (y = Math.min(y - 0.004, p[1])), p[2]] as V3);
};
/** Along the bark from one turn and height to another. */
const bark = (t0: number, y0: number, t1: number, y1: number, out: number, step = 1.2) => {
  const n = Math.max(2, Math.ceil(Math.hypot((t1 - t0) * 30, y1 - y0) / step));
  // how far out it lies follows the bark, but smoothly: a channel bends with the ridges, it doesn't kink at each
  const rs = Array.from({ length: n + 1 }, (_, i) => trunkHull(mix(t0, t1, i / n), mix(y0, y1, i / n)));
  const soft = rs.map((_, i) => {
    let [s, w] = [0, 0];
    for (let k = -2; k <= 2; k++) {
      const j = Math.min(n, Math.max(0, i + k));
      const q = 3 - Math.abs(k);
      // never sunk below the bark under it
      s += rs[j] * q;
      w += q;
    }
    return Math.max(s / w, rs[i]);
  });
  return soft.map((r, i) => {
    const [t, y] = [mix(t0, t1, i / n), mix(y0, y1, i / n)];
    return polar(t, r + out, y);
  });
};

// ── 1. the Thirst ────────────────────────────────────────────────────
joint("underglow", [0, WATER, 78], "The Underglow");
const MOUTHS = 8;
for (let k = 0; k < MOUTHS; k++) {
  const t0 = ((k + 0.5) / MOUTHS) * TAU;
  // each mouth sits at the foot of the stem whose ridge carries its light up
  const stem = STEMS.reduce((a, b) => (Math.abs(turnGap(t0, stemTurn(b, 0))) < Math.abs(turnGap(t0, stemTurn(a, 0))) ? b : a));
  const t = stemTurn(stem, 0);
  const at = polar(t, trunkAt(t, 0) + 1, WATER - 0.6);
  joint(`mouth-${k}`, at, "a root mouth of the Thirst");
  // The pool is one still water: the drop drifts to the mouth, all at one height.
  run("underglow", `mouth-${k}`, "pool", Array.from({ length: 12 }, (_, i) => polar(mix(0, turnGap(0, t), i / 11), mix(78, trunkAt(t, 0) + 1, i / 11), WATER - (0.6 * i) / 11)), 3, "bed");
}
// ── 2. the Thousand Cups ─────────────────────────────────────────────
export interface Cup {
  id: string;
  p: V3;
  r: number;
  limb: string;
}
export const HIGH_CUP: V3 = [0, 401, 0];
/**
 * The stalk a cup of the crown stands on: it grows out of the flank of its limb, under the edge of the street there, and
 * climbs beside it to under the basin. (Straight up from the middle of the limb it stood in the street.)
 */
export const cupStalk = (c: { p: V3; r: number; limb: string }): V3[] | null => {
  const l = LIMBS.find((x) => x.id === c.limb);
  if (!l) return null;
  let [best, t] = [l.pts[0], 0];
  l.pts.forEach((q, i) => {
    if (Math.hypot(q[0] - c.p[0], q[2] - c.p[2]) < Math.hypot(best[0] - c.p[0], best[2] - c.p[2])) [best, t] = [q, i / (l.pts.length - 1)];
  });
  const [dx, dz, h] = [c.p[0] - best[0], c.p[2] - best[2], l.half(t)];
  const k = Math.min(1, (h * 0.55) / (Math.hypot(dx, dz) || 1));
  const [foot, top]: [V3, V3] = [[best[0] + dx * k, best[1] - h * 0.66, best[2] + dz * k], [c.p[0], c.p[1] - c.r * 0.42, c.p[2]]];
  return curve([foot, [best[0] + dx * 0.94, mix(foot[1], top[1], 0.12), best[2] + dz * 0.94], top], 2);
};
export const CUPS: Cup[] = [{ id: "cup-high", p: HIGH_CUP, r: 10, limb: "leader" }];
joint("cup-high", HIGH_CUP, "The Highest Cup");
for (const [k, l] of LIMBS.entries()) {
  const list = [0.93, 0.78, 0.62, 0.45, 0.28].map((t, i) => {
    const q = l.pts[Math.round(t * (l.pts.length - 1))];
    const next = l.pts[Math.min(l.pts.length - 1, Math.round(t * (l.pts.length - 1)) + 1)];
    const d = unit(sub(next, q));
    const side: V3 = [d[2], 0, -d[0]];
    const r = 4.4 + dice(k * 5 + i) * 3.6;
    const off = (l.half(t) + r * 0.55) * ((i + k) % 2 ? 1 : -1);
    return { id: `cup-${k}-${i}`, p: add([q[0], q[1] + 1.4, q[2]], mul(side, off)), r, limb: l.id };
  });
  // Glim runs from the outer cups to the inner ones: where a limb droops, the outer cup stands taller on its stalk.
  for (let i = list.length - 2; i >= 0; i--) list[i].p[1] = Math.max(list[i].p[1], list[i + 1].p[1] + 1.2);
  for (const c of list) {
    CUPS.push(c);
    joint(c.id, c.p, "one of the Thousand Cups");
  }
}
{
  const by = Array.from({ length: MOUTHS }, () => 0);
  for (let k = 0; k < MOUTHS; k++) {
    const t = ((k + 0.5) / MOUTHS) * TAU;
    // Behind long windows of amber along the ridge of one stem, which winds up the trunk without a break.
    const stem = STEMS.reduce((a, b) => (Math.abs(turnGap(t, stemTurn(b, 0))) < Math.abs(turnGap(t, stemTurn(a, 0))) ? b : a));
    const head = polar(stemTurn(stem, 290), trunkAt(stemTurn(stem, 290), 290) - 2.5, 290);
    joint(`head-${k}`, head, "where the slow light reaches the crown");
    run(`mouth-${k}`, `head-${k}`, "rise", Array.from({ length: 240 }, (_, i) => {
      const y = mix(WATER - 0.6, 290, i / 239);
      const a = stemTurn(stem, y);
      return polar(a, trunkAt(a, y) + 0.12, y);
    }), 1.7, "anwe");
    void by;
  }
  run("head-0", "cup-high", "rise", curve([polar(0.39, 20, 290), polar(0.4, 9, 312), polar(0.3, 6, 350), HIGH_CUP], 4), 1.4, "leader");
  for (const [k, l] of LIMBS.entries()) {
    // up inside the limb to its outermost cup, then from cup to cup back to the Tree
    const cups = CUPS.filter((c) => c.limb === l.id);
    let m = 0;
    for (let j = 1; j < MOUTHS; j++)
      if (Math.abs(turnGap(((j + 0.5) / MOUTHS) * TAU, l.turn)) < Math.abs(turnGap(((m + 0.5) / MOUTHS) * TAU, l.turn))) m = j;
    const lead = l.pts.filter((p) => flat(p, [0, 0, 0]) > 34).filter((_, i) => i % 4 === 0).map((p): V3 => [p[0], p[1] - 1.2, p[2]]);
    const stop = lead.findIndex((p) => far(p, cups[0].p) < 14);
    // inside the trunk round to the limb's own side, then up into it and out along it
    // and at the end up the stalk of the outermost cup into its basin
    const stalk = cupStalk(cups[0])!;
    const until = lead.findIndex((p) => far(p, stalk[0]) < 6);
    run(`head-${m}`, cups[0].id, "rise", curve([joints.get(`head-${m}`)!.p, polar(l.turn, 14, 287), polar(l.turn, 22, 290), ...lead.slice(0, until < 0 ? (stop < 0 ? lead.length : stop) : until), ...stalk, cups[0].p], 3), 1.1, l.id);
    void k;
  }
}
// ── 3, 4. the Kindling's first fall, and the Listening Bowl ──────────
export const BOWL = { p: polar(0, girth(281, 0) + 13, 281), r: 10.5 };
joint("bowl", BOWL.p, "The Listening Bowl");
run("cup-high", "bowl", "fall", down(curve([HIGH_CUP, [0, 397, 9.5], [0.6, 370, 10], [-1.2, 340, 12], [0.8, 312, 17], polar(0, girth(292, 0) + 3, 293), polar(0, girth(288, 0) + 8, 286.5), BOWL.p], 2.5)), 2.6, "leader");
/** The collar gathers what the limbs bring, and brings it to the bowl. */
{
  const y = (t: number) => 292.4 - Math.cos(t) * 1.6 - 1.6;
  const N = 9;
  const at = LIMBS.map((l) => ({ l, t: turnGap(0, l.turn) })).sort((a, b) => a.t - b.t);
  const collar = (t: number): V3 => polar(t, trunkHull(t, y(t)) + 1.2, y(t));
  for (const { l, t } of at) {
    const cups = CUPS.filter((c) => c.limb === l.id);
    cups.forEach((c, i) => {
      const next = cups[i + 1];
      const q = nearestIndex(l.pts, c.p);
      const to = next ? nearestIndex(l.pts, next.p) : 0;
      const piece = l.pts.slice(Math.min(q, to), Math.max(q, to) + 1).reverse();
      // on the shoulder of the limb, out of the way of the street
      const line = piece.map((p, j): V3 => {
        const a = piece[Math.max(0, j - 1)];
        const b = piece[Math.min(piece.length - 1, j + 1)];
        const d = unit(sub(b, a));
        const f = 1 - (to + ((piece.length - 1 - j) / Math.max(1, piece.length - 1)) * (q - to)) / l.pts.length;
        const o = l.half(1 - f) * 0.86;
        return [p[0] + d[2] * o, p[1] + 0.5, p[2] - d[0] * o];
      });
      if (next) {
        // Where the limb dips and rises again, glim can't follow it uphill: it crosses the dip in a hung flume.
        const laid = down([c.p, ...line.slice(1, -1), next.p]);
        // (a channel never runs below the cup it goes to, so a cup set high on its stalk lifts it too)
        const lifted = laid.some((p, j) => j > 0 && j < laid.length - 1 && Math.max(p[1], next.p[1]) - line[Math.min(j, line.length - 1)][1] > 1.2);
        run(c.id, next.id, "channel", laid, 0.9, lifted ? `flume-${l.id}` : l.id);
      }
      else {
        const id = `collar-${l.id}`;
        joint(id, collar(t), "the collar under the crown");
        run(c.id, id, "channel", down([c.p, ...line.filter((p) => flat(p, [0, 0, 0]) > girth(290) + 6), collar(t)]), 1, l.id);
      }
    });
  }
  for (const side of [1, -1]) {
    const mine = at.filter((a) => (side > 0 ? a.t >= 0 : a.t < 0)).sort((a, b) => Math.abs(b.t) - Math.abs(a.t));
    mine.forEach((a, i) => {
      const b = mine[i + 1];
      const [t0, t1] = [a.t, b ? b.t : 0.09 * side];
      const line = Array.from({ length: 14 }, (_, j) => collar(mix(t0, t1, j / 13)));
      if (b) run(`collar-${a.l.id}`, `collar-${b.l.id}`, "channel", down(line), 1.1, "anwe");
      else run(`collar-${a.l.id}`, "bowl", "channel", down([...line, polar(0.06 * side, girth(288, 0) + 6, 286), BOWL.p]), 1.4, "anwe");
    });
  }
  void N;
}
function nearestIndex(pts: readonly V3[], p: V3) {
  let [b, d] = [0, Infinity];
  pts.forEach((q, i) => {
    const f = flat(q, p);
    if (f < d) [b, d] = [i, f];
  });
  return b;
}
// ── 5, 6. the two arms and their stations ────────────────────────────
export interface Station {
  id: string;
  name: string;
  arm: "dawn" | "dusk";
  turn: number;
  y: number;
  /** its floor: middle and radius */
  p: V3;
  r: number;
  what: string;
}
const WANT: [string, string, "dawn" | "dusk", number, number, number, string][] = [
  ["choir", "The Slow Choir", "dawn", 0.86, 222, 11, "hollow limbs that sing the hours"],
  ["laddering", "The Laddering", "dawn", 1.75, 184, 12, "the great lifts"],
  ["kitchen", "The Kitchen of a Hundred Hands", "dawn", 4.9, 122, 14, "where everyone eats"],
  ["looms", "The Breathing Looms", "dawn", 5.55, 86, 12, "weave silk, rope and sails"],
  ["laugh", "The Long Laugh", "dusk", -0.9, 232, 10, "pumps and gates of the slide that circles the Tree nine times"],
  ["stage", "The Turning Stage", "dusk", -1.8, 186, 13, "a theater whose scenery grows during the play"],
  ["steeps", "The Seven Steeps", "dusk", -4.75, 140, 14, "terraced baths"],
  ["seedhouse", "The Seedhouse", "dusk", -5.6, 82, 12, "a library of seeds, each filed with its story"],
];
export const STATIONS: Station[] = [];
for (const [id, name, arm, turn0, y0, r, what] of WANT) {
  let best = { cost: Infinity, turn: turn0, y: y0 };
  for (let i = -9; i <= 9; i++)
    for (const dy of [-24, -12, 0, 12, 24]) {
      const turn = turn0 + i * 0.045;
      const y = coilNear(turn, y0 + dy);
      const p = polar(turn, girth(y, turn) + 14.2 + r, y);
      let cost = Math.abs(i) * 0.6 + Math.abs(y - y0) * 0.5;
      for (const b of BOUGHS)
        for (const q of b.pts) {
          const f = flat(q, p);
          // neither in a bough, nor close under one
          if (f < r + 13 && Math.abs(q[1] - y) < 21) cost += 40;
        }
      for (const s of STATIONS) if (flat(s.p, p) < s.r + r + 4 && Math.abs(s.y - y) < 30) cost += 400;
      // each station of an arm stands well below the one before: the glim falls from one to the next
      const before = STATIONS.filter((s) => s.arm === arm).pop();
      if (before && y > before.y - 15) cost += 1000;
      // and the last of each stands well above the Still Heart, where both arms end
      if (y < HEART.y + 12) cost += 1000;
      if (cost < best.cost) best = { cost, turn, y };
    }
  STATIONS.push({ id, name, arm, turn: best.turn, y: best.y, r, what, p: polar(best.turn, girth(best.y, best.turn) + 13.4 + r, best.y) });
}
export const STATION = Object.fromEntries(STATIONS.map((s) => [s.id, s]));
export { HEART };
joint("heart", polar(0, girth(HEART.y, 0) + 0.5, HEART.y + 0.35), "The Still Heart");
/** Seven side streams go to the boughs; they leave the arms on their first, gentle turn. */
const feeds: { bough: string; at: string }[] = [];
for (const arm of ["dawn", "dusk"] as const) {
  const sign = arm === "dawn" ? 1 : -1;
  const out = arm === "dawn" ? 0.9 : 1.0;
  const first = arm === "dawn" ? 0 : -3;
  const lead = `${arm}-0`;
  const t0 = 0.12 * sign;
  joint(lead, polar(t0, trunkHull(t0, 278) + out, 278 + first), `the ${arm} arm`);
  // from the bowl to the bark in a trough of cane, hung from a vine (flow.ts draws the vine)
  run("bowl", lead, "channel", down([BOWL.p, polar(t0 * 0.8, girth(279, t0) + 5, 279.6 + first * 0.6), joints.get(lead)!.p]), 1.8, `flume-bowl-${arm}`);
  let [turn, y, last] = [t0, 278 + first, lead];
  // The first turn: gentle, past the boughs that are this arm's to feed.
  const mine = BOUGHS.map((b, k) => ({ b, k, t: (((b.turn * sign) % TAU) + TAU) % TAU }))
    .filter(({ k }) => (k % 2 === 0) === (arm === "dawn"))
    .sort((a, b) => a.t - b.t);
  const fallTo = 266 + first * 0.6;
  const yAt = (t: number) => mix(278 + first, fallTo, clamp((t - 0.12) / (TAU - 0.12)));
  for (const { b, t } of mine) {
    const id = `${arm}-${b.id}`;
    // never below the head of the bough it feeds, so that its share can fall to it
    const ty = Math.min(y - 0.6, Math.max(yAt(t), b.pts[3][1] + 2.9));
    joint(id, polar(t * sign, trunkHull(t * sign, ty) + out, ty), `where ${b.name} takes its share`);
    run(last, id, "channel", down(bark(turn, y, t * sign, ty, out)), 1.5, "anwe");
    [turn, y, last] = [t * sign, ty, id];
    feeds.push({ bough: b.id, at: id });
  }
  const list = STATIONS.filter((s) => s.arm === arm);
  let round = turn; // counts on past the full turn
  for (const s of list) {
    const target = s.turn + TAU * sign;
    const inn = `${s.id}-in`;
    const wheel = `${s.id}`;
    const outn = `${s.id}-out`;
    const top = s.y + 9;
    joint(inn, polar(s.turn, trunkHull(s.turn, top) + out, top), `into ${s.name}`);
    run(last, inn, "channel", down(bark(round, y, target, top, out)), 1.5, "anwe");
    // over the coil on an arch of bark, and down on the machine
    const onto = polar(s.turn, girth(s.y, s.turn) + 15.8, s.y + 5.4);
    joint(wheel, onto, s.name);
    run(inn, wheel, "channel", down(curve([joints.get(inn)!.p, polar(s.turn, girth(s.y, s.turn) + 9.2, s.y + 7.4), onto], 1.5)), 1.4, `arch-${s.id}`);
    // back to the Tree under floor and street
    joint(outn, polar(s.turn + 0.06 * sign, trunkHull(s.turn + 0.06 * sign, s.y - 5) + out, s.y - 5), `out of ${s.name}`);
    run(wheel, outn, "fall", down([onto, polar(s.turn + 0.01 * sign, girth(s.y, s.turn) + 15.8, s.y + 1), polar(s.turn + 0.03 * sign, girth(s.y, s.turn) + 15.7, s.y - 2.6), polar(s.turn + 0.05 * sign, girth(s.y, s.turn) + 9.2, s.y - 4), joints.get(outn)!.p]), 1.3, s.id);
    [round, y, last] = [target + 0.06 * sign, s.y - 5, outn];
  }
  // Beside the mouth of the plaza they come down to its floor, one from each side.
  run(last, "heart", "channel", down([...bark(round, y, (TAU * 2 - 0.52) * sign, HEART.y + 2.2, out), polar(-0.4 * sign, trunkHull(-0.4 * sign, HEART.y + 1.1) + 0.8, HEART.y + 1.1), joints.get("heart")!.p]), 1.5, "anwe");
}
// ── 8. the Giving Back ───────────────────────────────────────────────
joint("lip", polar(0.42, trunkHull(0.42, 24) + 1.2, 24), "The Giving Back");
// out of the plaza and down beside its mouth, on the bark, not across the hollow
run("heart", "lip", "channel", down([joints.get("heart")!.p, ...bark(0.36, HEART.y - 2, 0.42, 24, 0.5)]), 2.6, "anwe");
run("lip", "underglow", "fall", down(curve([joints.get("lip")!.p, polar(0.36, trunkHull(0.36, 15) + 3, 15), polar(0.2, 66, 6), polar(0.08, 72, 1.4), [0, WATER, 78]], 2)), 3.4, "anwe");

// ── the boughs, and the caps below them ──────────────────────────────
const side = (pts: readonly V3[], i: number, o: number, lift: number): V3 => {
  const d = unit(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]));
  const l = Math.hypot(d[0], d[2]) || 1;
  return [pts[i][0] + (d[2] / l) * o, pts[i][1] + lift, pts[i][2] - (d[0] / l) * o];
};
export const EDGE = 0.8;
/** A flume is too low over a road for those who walk there, or in its wood, from this far under it to this far over it. */
const [UNDER, OVER] = [1.1, 2.5];
/**
 * Where a bough's channel ends: at its tip, or as far back from there along its edge as the road that leaves the tip
 * leaves room beside it, so that nobody walks into the bowl there. (Which point of the bough, and the place beside it.)
 */
const lipOf = (b: (typeof BOUGHS)[number], dir: 1 | -1): [number, V3] => {
  const n = b.pts.length;
  const at = (i: number) => side(b.pts, i, dir * b.half(i / (n - 1)) * EDGE, 0.3);
  for (let i = n - 1; i > n * 0.7; i--) {
    const p = at(i);
    if (waysNear(p[0], p[2], 6).every((w) => {
      if (w.on === b.id) return true;
      const q = nearest(w.pts, p, true);
      return Math.abs(q.p[1] - p[1]) > 2.5 || q.off > Math.min(...w.w) / 2 + 0.6;
    })) return [i, p];
  }
  return [n - 1, at(n - 1)];
};
/** How wide the bowls are that take a bough's glim on its cap (burls.ts), from their middle. */
export const BASIN = 2.1;
for (const [k, b] of BOUGHS.entries()) {
  const f = feeds.find((x) => x.bough === b.id)!;
  const t = turnOf(joints.get(f.at)!.p);
  const start = `${b.id}-head`;
  const tip = `${b.id}-tip`;
  const c = GREAT_CAPS[k];
  const n = b.pts.length;
  joint(start, side(b.pts, 3, b.half(0.03) * EDGE, 1.1), `${b.name} takes the glim`);
  run(f.at, start, "fall", down([...bark(t, joints.get(f.at)!.p[1] - 1.2, t + 0.05, b.y + 6, 0.35), side(b.pts, 2, b.half(0.03) * EDGE, 2.4), joints.get(start)!.p]), 1, "anwe");
  const [upTo, over] = lipOf(b, 1);
  joint(tip, over, `${b.name} spills over`);
  run(start, tip, "channel", down(b.pts.slice(3, upTo + 1).map((_, i) => side(b.pts, i + 3, b.half((i + 3) / n) * EDGE, 0.7))), 0.8, b.id);
  // onto the cap: into a basin a third of the way in, or as near to there as no street and no bath of the cap is in its way
  const past = pastHat(b, over, c, 1);
  const spout = past ? joint(`${b.id}-spout`, end(past), `over the edge of the hat under ${b.name}`) : tip;
  if (past) run(tip, spout, "channel", past, 0.7, `flume-${b.id}`);
  const from = joints.get(spout)!.p;
  const h = Math.atan2(from[0] - c.x, from[2] - c.z);
  const at = (k: number, a: number): V3 => [c.x + Math.sin(a) * c.r * k, capTop(c, c.r * k, a) + 0.9, c.z + Math.cos(a) * c.r * k];
  const tries = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9].flatMap((a) => (a ? [a, -a] : [0])).flatMap((a) => [0.66, 0.6, 0.72, 0.8].map((k) => at(k, h + a)));
  const free = (p: V3) => offStreets(p, BASIN * 1.2) && bathsOn(c).every((b) => Math.hypot(b.x - p[0], b.z - p[2]) > b.r * 1.1 + BASIN * 1.35);
  // (its fall never nearer to an Elder or another cap than the straight one is)
  const room = (p: V3) => Math.min(0, clearOf(drop(from, p), 1.2, [c.id]));
  const basin = tries.find((p, i) => free(p) && (!i || room(p) >= room(tries[0]))) ?? tries[0];
  joint(`${c.id}-basin`, basin, `${c.name} is given its share`);
  run(spout, `${c.id}-basin`, "fall", drop(from, basin), 0.9, "air");
}
// The Moonmarket has no bough. The Mirror and the Quiet Gills each lend it a little.
joint("moonmarket-basin", [GREAT_CAPS[7].x, capTop(GREAT_CAPS[7], 14) + 0.9, GREAT_CAPS[7].z - 14], "The Moonmarket is given its share");
/** Whether something as wide as that stands beside every street that passes at its height. */
function offStreets(p: V3, r: number) {
  return waysNear(p[0], p[2], r + 4).every((w) => {
    const q = nearest(w.pts, p, true);
    return Math.abs(q.p[1] - p[1]) > 2.6 || q.off > r + Math.max(...w.w) / 2;
  });
}
/** Straight from one place to the other, in steps. */
function evenly(a: V3, b: V3): V3[] {
  return Array.from({ length: 13 }, (_, i): V3 => [mix(a[0], b[0], i / 12), mix(a[1], b[1], i / 12), mix(a[2], b[2], i / 12)]);
}
function drop(a: V3, b: V3): V3[] {
  const n = 14;
  return down(Array.from({ length: n + 1 }, (_, i) => {
    const s = i / n;
    // It leaves with some speed and falls as things fall.
    const go = Math.min(1, s * 1.25);
    return [mix(a[0], b[0], go * (2 - go)), mix(a[1], b[1], s * s * 0.75 + s * 0.25), mix(a[2], b[2], go * (2 - go))] as V3;
  }));
}
/**
 * Where a bough's tip hangs over the hat of another great cap than the one it feeds, the fall would go down through
 * that hat. There a flume of cane carries it on over the edge first: gives its line, or null where none is needed.
 */
function pastHat(b: (typeof BOUGHS)[number], tip: V3, c: GreatCap, turn: 1 | -1): V3[] | null {
  const o = GREAT_CAPS.find((x) => x.id !== c.id && x.y > c.y && Math.hypot(tip[0] - x.x, tip[2] - x.z) < x.r + 1.5);
  if (!o) return null;
  const h = Math.atan2(tip[0] - o.x, tip[2] - o.z);
  // away from the bough's street first
  const out = side([...b.pts.slice(-3, -1), tip], 2, turn * 2.8, -0.3);
  // then to the nearest place beside the hat's edge that is over the lower cap and clear of the roads, best on this
  // side, to where the flume keeps off the heads of those who walk between
  let best: { faults: number; line: V3[] } | null = null;
  for (const a of [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1.05, -0.15, -0.3, -0.45]) {
    const r = o.r + 2.6;
    const at: V3 = [o.x + Math.sin(h + a * turn) * r, 0, o.z + Math.cos(h + a * turn) * r];
    if (Math.hypot(at[0] - c.x, at[2] - c.z) > c.r * 0.92) continue;
    at[1] = tip[1] - 0.12 * Math.hypot(at[0] - tip[0], at[2] - tip[2]) - 0.3;
    if (!offStreets(at, 1.6)) continue;
    const line = overRoads(evenly(out, at));
    const faults = roadsAt(line, at[1] - 3, tip[1] + 2).filter((l, i) => l.some((y) => line[i][1] - y > -UNDER && line[i][1] - y < OVER)).length;
    if (faults < (best?.faults ?? Infinity)) best = { faults, line: [tip, ...line] };
  }
  return best && best.line;
}
/**
 * How high the roads lie that a line crosses, at each of its points. Seen from above the line is straight and its steps
 * are even. (Asked for hundreds of lines while the city starts: the roads near it are looked up once, and each piece of
 * them only meets the few points beside it.)
 */
function roadsAt(line: readonly V3[], from: number, to: number): number[][] {
  const n = line.length - 1;
  const [x0, z0] = [line[0][0], line[0][2]];
  const long = Math.hypot(line[n][0] - x0, line[n][2] - z0) || 1e-6;
  const [ux, uz] = [(line[n][0] - x0) / long, (line[n][2] - z0) / long];
  const out: number[][] = line.map(() => []);
  const near = new Set<Way>();
  for (let d = 0; ; d += 14) {
    const at = Math.min(d, long);
    for (const w of waysNear(x0 + ux * at, z0 + uz * at, 10)) near.add(w);
    if (d >= long) break;
  }
  for (const { pts, w } of near) {
    const [low, high] = yRange(pts);
    if (high < from || low > to) continue;
    const wide = Math.min(w[0], w[1]) / 2 + 0.3;
    /** the nearest place of this road to each point it comes near to */
    const got = new Map<number, [number, number]>();
    let [u0, v0] = [(pts[0][0] - x0) * ux + (pts[0][2] - z0) * uz, (pts[0][0] - x0) * uz - (pts[0][2] - z0) * ux];
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]];
      const u1 = (b[0] - x0) * ux + (b[2] - z0) * uz;
      const v1 = (b[0] - x0) * uz - (b[2] - z0) * ux;
      const [ua, va] = [u0, v0];
      [u0, v0] = [u1, v1];
      if ((va > wide && v1 > wide) || (va < -wide && v1 < -wide)) continue;
      const k1 = Math.min(n, Math.floor(((Math.max(ua, u1) + wide) / long) * n));
      for (let k = Math.max(0, Math.ceil(((Math.min(ua, u1) - wide) / long) * n)); k <= k1; k++) {
        const u = (k / n) * long;
        const [du, dv] = [u1 - ua, v1 - va];
        const t = Math.max(0, Math.min(1, (du * (u - ua) - dv * va) / (du * du + dv * dv || 1)));
        const off = Math.hypot(ua + du * t - u, va + dv * t);
        const h = a[1] + (b[1] - a[1]) * t;
        if (off < wide && h > from && h < to && off < (got.get(k)?.[0] ?? Infinity)) got.set(k, [off, h]);
      }
    }
    for (const [k, [, h]] of got) out[k].push(h);
  }
  return out;
}
/**
 * A flume hangs over the heads of a road or under its wood, never through those who walk there: along the line, each
 * road it crosses is a gate to pass above or below. Of the ways down that keep out of all of them (or of as many as can
 * be) the one nearest to the line is taken, and then drawn as taut as the gates let it.
 */
export function overRoads(line: V3[]): V3[] {
  const n = line.length - 1;
  const [top, foot] = [line[0][1], line[n][1]];
  const STEP = 0.3;
  const levels = Math.floor((top - foot) / STEP) + 1;
  if (levels < 4) return line;
  const shut = roadsAt(line, foot - 3, top + 2).map((l, i) => (!i || i === n ? [] : l.map((h): [number, number] => [h - UNDER, h + OVER])));
  const inside = (i: number, y: number) => shut[i].filter(([a, b]) => y > a && y < b).length;
  if (line.every((p, i) => !inside(i, p[1]))) return line;
  // the cheapest way down, level by level (0 is the top), nowhere much steeper than a flume may be
  const most = Math.ceil((Math.max(0.7 * flat(line[0], line[n]), 1.2 * (top - foot)) / n) / STEP);
  const y = (k: number) => top - k * STEP;
  let cost = new Float64Array(levels).fill(Infinity);
  cost[0] = 0;
  const came: Int32Array[] = [];
  for (let i = 1; i <= n; i++) {
    const next = new Float64Array(levels).fill(Infinity);
    const by = new Int32Array(levels);
    for (let k = 0; k < levels; k++) {
      let [best, at] = [Infinity, k];
      for (let q = k; q >= 0 && q >= k - most; q--) if (cost[q] < best) [best, at] = [cost[q], q];
      next[k] = best + Math.abs(y(k) - line[i][1]) * 0.05 + inside(i, y(k)) * 40;
      by[k] = at;
    }
    came.push(by);
    cost = next;
  }
  const ys = new Float64Array(n + 1);
  let k = levels - 1;
  for (let i = n; i > 0; i--) {
    ys[i] = y(k);
    k = came[i - 1][k];
  }
  [ys[0], ys[n]] = [top, foot];
  // over it or under it, as that way goes: between the gates it hangs as straight as it can
  const [low, high] = [new Float64Array(n + 1).fill(-Infinity), new Float64Array(n + 1).fill(Infinity)];
  for (let i = 1; i < n; i++)
    for (const [a, b] of shut[i]) {
      if (ys[i] >= b - 1e-6) low[i] = Math.max(low[i], b);
      else if (ys[i] <= a + 1e-6) high[i] = Math.min(high[i], a);
    }
  for (let i = 0; i <= n; i++) ys[i] = i && i < n ? Math.min(high[i], Math.max(low[i], line[i][1])) : ys[i];
  for (let r = 0; r < 240; r++) for (let i = 1; i < n; i++) ys[i] = Math.min(high[i], Math.max(low[i], (ys[i - 1] + ys[i + 1]) / 2));
  return line.map((p, i) => [p[0], ys[i], p[2]]);
}
// ── every Elder has its share ────────────────────────────────────────
/** Where the glim comes in, and the spiral it runs down inside the bark's grooves. */
export const INTAKE: Record<string, number> = {};
const groove = (e: Elder, y: number): V3 => {
  const m = elderMid(e, y);
  const t = e.n * 1.7 - (e.n % 2 ? 1 : -1) * y * 0.052;
  const r = elderR(e, t, Math.max(-1, y)) + 0.1;
  return [m[0] + Math.sin(t) * r, y, m[2] + Math.cos(t) * r];
};
{
  const fed: Elder[] = [];
  const take = (e: Elder, y: number, from: string, at: V3, on: string) => {
    INTAKE[e.id] = y;
    joint(`${e.id}-in`, groove(e, y), "an Elder takes its share");
    const a = at;
    const b = joints.get(`${e.id}-in`)!.p;
    const l = flat(a, b);
    run(from, `${e.id}-in`, "channel", down(overRoads(Array.from({ length: Math.max(12, Math.ceil(l / 2.2)) }, (_, i, n = Math.max(12, Math.ceil(l / 2.2)) - 1) => {
      const t = i / n;
      return [mix(a[0], b[0], t), mix(a[1], b[1], t) - Math.sin(t * Math.PI) * Math.min(1.6, l * 0.02, (a[1] - b[1]) * 0.3), mix(a[2], b[2], t) + 0] as V3;
    }))), 0.42, on);
    fed.push(e);
  };
  for (const e of ELDERS.filter((x) => x.bough)) {
    let from = `${e.bough}-tip`;
    let p = joints.get(from)!.p;
    const b = BOUGHS.find((x) => x.id === e.bough)!;
    const d = sub(end(b.pts), b.pts[b.pts.length - 3]);
    if ((e.x - p[0]) * d[2] - (e.z - p[2]) * d[0] < 0) {
      // The Elder stands on the bough's other side: its share falls beside the bough first and crosses under the wood,
      // not over the street at the height of those who walk there.
      const l = Math.hypot(d[0], d[2]);
      const low = joint(`${e.id}-under`, [p[0] + (d[2] / l) * 1.6, p[1] - b.half(1) * 1.62 - 1.4, p[2] - (d[0] / l) * 1.6], `under ${b.name}`);
      run(from, low, "fall", drop(p, joints.get(low)!.p), 0.42, "air");
      [from, p] = [low, joints.get(low)!.p];
    }
    take(e, Math.min(e.high! + 6, p[1] - 1.5), from, p, `flume-${e.id}`);
  }
  /** joints along each spiral, so that a neighbour can be fed from halfway down */
  const forks = new Map<string, number[]>();
  const forkIds = new Map<string, { y: number; id: string }[]>();
  const rest = ELDERS.filter((x) => !x.bough);
  /** pairs whose flume would pass through a third trunk */
  const banned = new Set<string>();
  // What it costs to feed q from e never changes once e is fed (its intake is set then): each Elder still to be fed
  // keeps its cheapest feeder, which only a newly fed Elder or a ban can change. The same choices as asking every pair
  // again each round (first in order wins a tie), without doing so (start-up).
  const costOf = (e: Elder, q: Elder) => {
    const l = Math.hypot(e.x - q.x, e.z - q.z);
    const y = Math.min(end(q.decks) + 6, INTAKE[e.id] - 2 - l * 0.035);
    return { cost: l + Math.max(0, end(q.decks) + 6 - y) * 2.2, e, y };
  };
  const scan = (q: Elder) => {
    let b = { cost: Infinity, e: fed[0], y: 0 };
    for (const e of fed) {
      if (banned.has(`${e.id}>${q.id}`)) continue;
      const c = costOf(e, q);
      if (c.cost < b.cost) b = c;
    }
    return b;
  };
  const cheapest = new Map(rest.map((q) => [q, scan(q)]));
  while (rest.length) {
    let best = { cost: Infinity, i: 0, e: fed[0], y: 0 };
    rest.forEach((q, i) => {
      const c = cheapest.get(q)!;
      if (c.cost < best.cost) best = { ...c, i };
    });
    if (best.cost === Infinity) break;
    {
      const q = rest[best.i];
      const [a, b] = [groove(best.e, best.y + 1), groove(q, best.y)];
      const line = Array.from({ length: 12 }, (_, i): V3 => [mix(a[0], b[0], i / 11), mix(a[1], b[1], i / 11), mix(a[2], b[2], i / 11)]);
      if (clearOf(line, 0.8, [best.e.id, q.id, "anwe"], 0) < 0) {
        banned.add(`${best.e.id}>${q.id}`);
        cheapest.set(q, scan(q));
        continue;
      }
    }
    const [q] = rest.splice(best.i, 1);
    const l = Math.hypot(best.e.x - q.x, best.e.z - q.z);
    const high = INTAKE[best.e.id] - 0.5;
    let steeper = 0;
    {
      // Hung a little higher or lower as a whole, it passes over the heads on the roads between, or under their wood.
      const [a, b] = [groove(best.e, Math.min(high, best.y + 1.5 + l * 0.04)), groove(q, best.y)];
      const m = Math.max(10, Math.ceil(l / 1.6));
      const line = Array.from({ length: m + 1 }, (_, i): V3 => [mix(a[0], b[0], i / m), 0, mix(a[2], b[2], i / m)]);
      const roads = roadsAt(line, best.y - 14, a[1] + 14);
      const fault = (d: number, more: number) => {
        const y1 = best.y + d;
        const y0 = Math.min(high, y1 + 1.5 + l * 0.04 + more);
        if (y0 - y1 < 0.7 + l * 0.012 || y1 < WATER + 5) return Infinity;
        let n = 0;
        roads.forEach((list, i) => {
          const y = mix(y0, y1, i / m) - Math.sin((i / m) * Math.PI) * Math.min(1.6, l * 0.02, (y0 - y1) * 0.3);
          for (const h of list) if (y > h - UNDER && y < h + OVER) n++;
        });
        return n + Math.abs(d) * 0.12 + more * 0.1;
      };
      let least = [0, 0, fault(0, 0)];
      for (let d = 0; d <= 9 && d * 0.12 < least[2]; d += 0.6)
        for (const k of [d, -d])
          for (let more = 0; k > -7 && more <= 6 && d * 0.12 + more * 0.1 < least[2]; more += 1.5) {
            const f = fault(k, more);
            if (f < least[2]) least = [k, more, f];
          }
      best.y += least[0];
      steeper = least[1];
    }
    let y = Math.min(high, best.y + 1.5 + l * 0.04 + steeper);
    // never two forks at one height on one groove
    while ((forkIds.get(best.e.id) ?? []).some((f) => Math.abs(f.y - y) < 0.5) && y - 0.6 > best.y + 0.3) y -= 0.6;
    const id = `${best.e.id}-to-${q.id}`;
    joint(id, groove(best.e, y), "a fork in the groove");
    forkIds.set(best.e.id, [...(forkIds.get(best.e.id) ?? []), { y, id }]);
    forks.set(best.e.id, [...(forks.get(best.e.id) ?? []), y]);
    take(q, best.y, id, joints.get(id)!.p, `flume-${q.id}`);
    // q is fed now: it may be the cheapest feeder for some still waiting
    for (const r of rest) {
      if (banned.has(`${q.id}>${r.id}`)) continue;
      const c = costOf(q, r);
      if (c.cost < cheapest.get(r)!.cost) cheapest.set(r, c);
    }
  }
  for (const e of ELDERS) {
    // every fork by its own name, highest first: two at one height are two forks, one after the other
    const list = [...(forkIds.get(e.id) ?? [])].sort((a, b) => b.y - a.y || (a.id < b.id ? -1 : 1));
    joint(`${e.id}-out`, [groove(e, WATER)[0], WATER, groove(e, WATER)[2]], "an Elder gives back");
    let [last, y] = [`${e.id}-in`, INTAKE[e.id]];
    for (const c of [...list, { y: WATER, id: `${e.id}-out` }]) {
      const n = Math.max(2, Math.ceil((y - c.y) / 1.1));
      run(last, c.id, "channel", down(Array.from({ length: n + 1 }, (_, i) => groove(e, mix(y, c.y, i / n)))), 0.5, e.id);
      [last, y] = [c.id, c.y];
    }
    run(`${e.id}-out`, "underglow", "pool", [joints.get(`${e.id}-out`)!.p, joints.get("underglow")!.p], 1, "bed");
  }
  // The Moonmarket: from the nearest Elder that stands high enough.
  const m = joints.get("moonmarket-basin")!.p;
  const e = [...ELDERS].filter((x) => !x.bough && INTAKE[x.id] > m[1] + 3).sort((a, b) => Math.hypot(a.x - m[0], a.z - m[2]) - Math.hypot(b.x - m[0], b.z - m[2]))[0];
  const p = joints.get(`${e.id}-in`)!.p;
  run(`${e.id}-in`, "moonmarket-basin", "channel", down(Array.from({ length: 24 }, (_, i) => [mix(p[0], m[0], i / 23), mix(p[1], m[1], i / 23), mix(p[2], m[2], i / 23)] as V3)), 0.6, "flume-moonmarket");
}
/** Down inside the stalk, through its lift, and out into the water. */
for (const c of GREAT_CAPS) {
  const b = joints.get(`${c.id}-basin`)!.p;
  const h = Math.atan2(b[0] - c.x, b[2] - c.z);
  const at = (r: number, y: number, d = 0): V3 => [c.x + Math.sin(h + d) * r, y, c.z + Math.cos(h + d) * r];
  joint(`${c.id}-lift`, at(c.stalk + 0.5, c.y - c.r * 0.34), `the stem lift of ${c.name}`);
  // through a hole in the hat, down between the gills
  run(`${c.id}-basin`, `${c.id}-lift`, "fall", down([b, at(c.stalk + 1.2, b[1] - 0.6), at(c.stalk + 0.9, c.y - c.r * 0.2), joints.get(`${c.id}-lift`)!.p]), 0.8, c.id);
  joint(`${c.id}-foot`, at(c.stalk * 1.5 + 0.6, WATER), "a cap gives back");
  const n = 26;
  run(`${c.id}-lift`, `${c.id}-foot`, "channel", down(Array.from({ length: n + 1 }, (_, i) => {
    const y = mix(c.y - c.r * 0.34, WATER, i / n);
    return at(mix(c.stalk * 1.5, c.stalk, smooth(0, 24, y)) + 0.45, y, (i / n) * 2.2);
  })), 0.7, c.id);
  run(`${c.id}-foot`, "underglow", "pool", [joints.get(`${c.id}-foot`)!.p, joints.get("underglow")!.p], 1, "bed");
}

// ── the clear water ──────────────────────────────────────────────────
// It starts as rain in the pitcher plants of the crown and as springs in the wall, and meets the glim only at the end.
for (const [k, b] of BOUGHS.entries()) {
  const src = `rain-${b.id}`;
  const l = LIMBS[(k * 4) % 9];
  void l;
  const t = b.turn - 0.12;
  const rain = Math.max(262.5, b.pts[3][1] + 7);
  joint(src, polar(t, trunkHull(t, rain - 0.5) + 1.4, rain), "pitcher plants that hold the rain");
  const head = `w-${b.id}-head`;
  joint(head, side(b.pts, 3, -b.half(0.03) * EDGE, 1.1), `${b.name}, the clear side`);
  run(src, head, "fall", down([...bark(t, rain - 1.7, t - 0.03, b.y + 6, 0.35), side(b.pts, 2, -b.half(0.03) * EDGE, 2.4), joints.get(head)!.p]), 1, "anwe", true);
  const n = b.pts.length;
  const tip = `w-${b.id}-tip`;
  const [upTo, over] = lipOf(b, -1);
  joint(tip, over, `${b.name} spills clear water`);
  run(head, tip, "channel", down(b.pts.slice(3, upTo + 1).map((_, i) => side(b.pts, i + 3, -b.half((i + 3) / n) * EDGE, 0.7))), 0.9, b.id, true);
  const c = GREAT_CAPS[k];
  const past = pastHat(b, over, c, -1);
  const spout = past ? joint(`w-${b.id}-spout`, end(past), `over the edge of the hat under ${b.name}`) : tip;
  if (past) run(tip, spout, "channel", past, 0.8, `flume-w-${b.id}`, true);
  const from = joints.get(spout)!.p;
  const h = Math.atan2(from[0] - c.x, from[2] - c.z) + 0.55;
  const pool: V3 = [c.x + Math.sin(h) * c.r * 0.5, Math.max(capTop(c, c.r * 0.5, h) + 0.5, capTop(c, c.r) + 0.3), c.z + Math.cos(h) * c.r * 0.5];
  if (c.form === "steps") [pool[0], pool[1], pool[2]] = [c.x + POOLS[0].x, c.y + POOLS[0].y, c.z + POOLS[0].z];
  joint(`w-${c.id}`, pool, `the pools of ${c.name}`);
  run(spout, `w-${c.id}`, "fall", drop(from, pool), 1, "air", true);
  // it runs over the rim where its fall to the water passes no Elder's bark
  const at = (o: number): [V3, V3] => [[c.x + Math.sin(o) * c.r, capTop(c, c.r, o) - 0.1, c.z + Math.cos(o) * c.r], [c.x + Math.sin(o) * (c.r + 3), WATER, c.z + Math.cos(o) * (c.r + 3)]];
  let o = h + Math.PI * 0.8;
  for (const k of [0.8, 0.7, 0.9, 0.6, 1.0, 0.5, 1.1, 0.4, 1.2]) {
    const [l, f] = at(h + Math.PI * k);
    if (clearOf(drop(l, f), 1.2, [c.id], 0) >= 0) {
      o = h + Math.PI * k;
      break;
    }
  }
  const lip: V3 = at(o)[0];
  joint(`w-${c.id}-lip`, lip, `${c.name} runs over`);
  if (c.form === "steps") {
    // from pool to pool down the slides, and from the last under the street and over the rim
    const on = (p: V3): V3 => [c.x + p[0], c.y + p[1], c.z + p[2]];
    let from = `w-${c.id}`;
    for (const [i, line] of SLIDES.entries()) {
      const [top, foot] = [joint(`w-${c.id}-top${i}`, on(line[0]), `down a slide of ${c.name}`), joint(`w-${c.id}-end${i}`, on(end(line)), `the next pool of ${c.name}`)];
      run(from, top, "pool", [joints.get(from)!.p, joints.get(top)!.p], 1, c.id, true);
      run(top, foot, "channel", down(line.map(on)), 0.8, c.id, true);
      from = foot;
    }
    const q = POOLS[POOLS.length - 1];
    const [x, z] = [lip[0] - c.x - q.x, lip[2] - c.z - q.z];
    const l = Math.hypot(x, z);
    const out = joint(`w-${c.id}-out`, on([q.x + (x / l) * q.r, q.y, q.z + (z / l) * q.r]), `the last pool of ${c.name} is full`);
    run(from, out, "pool", [joints.get(from)!.p, joints.get(out)!.p], 1, c.id, true);
    run(out, `w-${c.id}-lip`, "channel", down([joints.get(out)!.p, ...Array.from({ length: 9 }, (_, i): V3 => {
      const [px, pz] = [mix(q.x + (x / l) * q.r, lip[0] - c.x, (i + 1) / 10), mix(q.z + (z / l) * q.r, lip[2] - c.z, (i + 1) / 10)];
      const r = Math.hypot(px, pz);
      return [c.x + px, capTop(c, r, Math.atan2(px, pz)) + 0.12 - 0.7 * smooth(19, 20.2, r), c.z + pz];
    }), lip]), 0.8, c.id, true);
  } else {
    run(`w-${c.id}`, `w-${c.id}-lip`, "channel", down([pool, ...Array.from({ length: 10 }, (_, i): V3 => {
      const a = mix(h, o, (i + 1) / 11);
      const r = mix(c.r * 0.5, c.r, ((i + 1) / 11) ** 2);
      return [c.x + Math.sin(a) * r, Math.min(pool[1], capTop(c, r, a) + 0.3), c.z + Math.cos(a) * r];
    }), lip]), 0.8, c.id, true);
  }
  const foot: V3 = at(o)[1];
  joint(`w-${c.id}-foot`, foot, "clear water meets the dark");
  run(`w-${c.id}-lip`, `w-${c.id}-foot`, "fall", drop(lip, foot), 0.9, "air", true);
}

// ── thin waterfalls down the valley's wall, from springs under the rim ──
for (const [k, f] of FALLS.entries()) {
  const t = f.turn;
  if (notchAt(t) > 0.2) continue;
  const top = rimAt(t) - 6 - dice(k + 70) * 30;
  // it falls as water does: off each ledge's lip straight down, past the face that leans back under it, until rock
  // that stands out further catches it; never back in towards the rock (that drew lightning)
  const ys: number[] = [];
  for (let y = top; y > WATER; y -= 2) ys.push(y);
  let m = Infinity;
  const pts: V3[] = ys.map((y) => {
    for (let k = 0; k < 4; k++) m = Math.min(m, wallAt(t, y + 1 - k * 0.66));
    return polar(t, m - 1.6, y);
  });
  pts.push(polar(t, wallAt(t, 0) - 3, WATER));
  // none where its fall would pass an Elder's bark
  if (clearOf(pts, 1, [], 0.5) < 0.5) continue;
  joint(`spring-${k}`, pts[0], "a spring under the rim");
  joint(`spring-${k}-foot`, pts[pts.length - 1], "a waterfall meets the dark water");
  run(`spring-${k}`, `spring-${k}-foot`, "fall", down(pts), f.w * 0.45, "wall", true);
}

export const JOINTS: ReadonlyMap<string, Joint> = joints;
export const RUNS: readonly Run[] = runs;
/** How fast it goes, in units a second; what stands still drifts. */
export const PACE: Record<RunKind, number> = { rise: 5, channel: 9, fall: 16, pool: 4 };

// ── when the light comes, and how strong it still is ─────────────────
/** Seconds from the tipping of the highest cup to each joint. */
export const reach = (list: readonly Run[], start = "cup-high") => {
  const t = new Map<string, number>([[start, 0]]);
  const todo = [start];
  while (todo.length) {
    const j = todo.shift()!;
    for (const r of list) {
      if (r.from !== j || r.water || r.kind === "rise" || r.kind === "pool") continue;
      const at = t.get(j)! + lengthOf(r.pts) / PACE[r.kind];
      if (at < (t.get(r.to) ?? Infinity) - 1e-6) {
        t.set(r.to, at);
        todo.push(r.to);
      }
    }
  }
  return t;
};
export const WHEN = reach(runs);
export const LAST = Math.max(...WHEN.values());
/** 0 to 1: how far into the Kindling a joint wakes. The limbs' own cups wake with the first light. */
export const wakes = (id: string) => (WHEN.has(id) ? WHEN.get(id)! / LAST : 0.02);
/** Its strength: fresh from the cups 1, spent at the lip 0. */
export const strengthAt = (id: string): number => {
  const p = joints.get(id)?.p;
  if (!p) return 0.5;
  if (id === "lip") return 0.12;
  // An Elder's share starts strong and is spent on its way down.
  if (/^elder-\d+-(in|out|to)/.test(id)) {
    const e = id.match(/^elder-\d+/)![0];
    return clamp(0.1 + (0.62 * p[1]) / Math.max(60, INTAKE[e]) + (p[1] - 90) * 0.0012, 0.06, 0.86);
  }
  if (id === "underglow" || id.endsWith("-out") || id.endsWith("-foot")) return id.includes("elder") || id.endsWith("-foot") ? 0.06 : clamp(p[1] / 290, 0.1, 1);
  if (id === "heart") return 0.24;
  return clamp(0.08 + (p[1] / 290) * 0.92, 0, 1);
};
