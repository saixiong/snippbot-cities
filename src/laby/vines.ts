/**
 * What fills the air between the roads: lianas that writhe from tree to tree, roots that hang, gardens on every shelf
 * of the Tree. None of it is walked on, and none of it crosses a street at the height of a head.
 */
import { add, clamp, curve, dice, far, last, lerp, mix, mul, noise, polar, smooth, sub, TAU, unit, type V3 } from "./base";
import { GREENS, type Leaves } from "./leaves";
import { frames, type Grow, rgb, tone } from "./mesh";
import { clearOf, WAYS } from "./net";
import { BOUGHS, ELDERS, elderMid, elderR, foldAt, LIMBS, trunkAt } from "./plan";
import { bracket, BRACKETS } from "./tree";
import { taken } from "./room";
import { HOMES } from "./homes";
// the decks take their room before any liana or garden looks for its own
import "./decks";

import { inTheWay } from "./street";
export { inTheWay };
const COLS = ["#6f7f3e", "#7a6040", "#5d7446", "#8a7a4c", "#5b4a38", "#7f8f4a"].map(rgb);
interface Hook {
  p: V3;
  by: string;
}
export interface Liana {
  pts: V3[];
  r: number;
  a: string;
  b: string;
  col: number;
}
export const LIANAS: Liana[] = (() => {
  const hooks: Hook[] = [];
  for (const e of ELDERS)
    for (let k = 0; k < (e.young ? 5 : 11); k++) {
      const y = 9 + dice(e.n * 7 + k) * (e.h - 11);
      const a = dice(e.n * 11 + k * 3) * TAU;
      const m = elderMid(e, y);
      const r = elderR(e, a, y) - 0.2;
      hooks.push({ p: [m[0] + Math.sin(a) * r, y, m[2] + Math.cos(a) * r], by: e.id });
    }
  for (const [k, b] of [...BOUGHS, ...LIMBS].entries())
    for (let i = 3; i < b.pts.length; i += 2) {
      const h = b.half(i / b.pts.length);
      const f = frames(b.pts)[i];
      const s = dice(k * 13 + i) - 0.5;
      hooks.push({ p: add(b.pts[i], add(mul(f.side, s * h * 1.3), [0, -h * 1.25, 0])), by: b.id });
    }
  for (let k = 0; k < 230; k++) {
    const [t, y] = [dice(k * 1.9) * TAU, 14 + dice(k * 2.7 + 1) * 270];
    hooks.push({ p: polar(t, trunkAt(t, y) - 0.4, y), by: "anwe" });
  }
  const out: Liana[] = [];
  for (let k = 0; k < 9000 && out.length < 760; k++) {
    const a = hooks[Math.floor(dice(k * 1.21 + 5) * hooks.length)];
    const b = hooks[Math.floor(dice(k * 3.17 + 8) * hooks.length)];
    const l = far(a.p, b.p);
    const wide = out.length < 260;
    if (l < 11 || l > (wide ? 86 : 48) || (a.by === b.by && a.by !== "anwe")) continue;
    const side = unit([b.p[2] - a.p[2], 0, a.p[0] - b.p[0]]);
    const n = Math.max(6, Math.round(l / 2.6));
    const sag = l * (0.06 + dice(k + 1) ** 2 * 0.42);
    const bend = l * (dice(k + 2) - 0.5) * 0.5;
    const curl = dice(k + 3) < 0.42 ? 0.9 + dice(k + 4) * 2.6 : 0;
    const [turns, ph] = [1 + dice(k + 5) * 3, dice(k + 6) * TAU];
    const r = wide && dice(k + 7) < 0.35 ? 0.85 + dice(k + 8) * 1.1 : 0.2 + dice(k + 8) ** 2 * 0.75;
    const pts = Array.from({ length: n + 1 }, (_, i): V3 => {
      const t = i / n;
      const s = 4 * t * (1 - t);
      const q = lerp(a.p, b.p, t);
      const w = Math.sin(t * 7 + ph) * 0.3 * s + s * 0.7;
      const loop = curl * smooth(0, 0.2, t) * smooth(1, 0.8, t);
      const c = t * turns * TAU + ph;
      return add(q, add(mul(side, bend * w + Math.cos(c) * loop), [noise(t * 5, k, 1) * l * 0.05 * s, -sag * s + Math.sin(c) * loop + noise(t * 6, k, 7) * l * 0.05 * s, noise(t * 5, k, 3) * l * 0.05 * s]));
    });
    if (pts.some((p, i) => i > 1 && i < n - 1 && (p[1] < 1 || inTheWay(p, r)))) continue;
    if (clearOf(pts, r * 2, [a.by, b.by], 0.2) < 0.2) continue;
    if (HOMES.some((h) => Math.abs(h.p[1] - pts[n >> 1][1]) < l && pts.some((p) => Math.hypot(p[0] - h.p[0], p[2] - h.p[2]) < h.r + r && Math.abs(p[1] - h.p[1]) < h.h * 0.7))) continue;
    out.push({ pts, r, a: a.by, b: b.by, col: k % COLS.length });
  }
  return out;
})();
/**
 * The great lianas: thick as a man, they coil round the heads of the Elders above their streets, leap to the next
 * tree in an S, tie a loop or a knot on the way, and often a second winds round the first. Thick and thin by turns.
 */
export interface Great {
  pts: V3[];
  /** thickness along it, 0 to 1 */
  r: (t: number) => number;
  a: string;
  b: string;
  col: number;
}
export const GREAT: Great[] = (() => {
  const out: Great[] = [];
  const heads = ELDERS.filter((e) => !e.young && e.h > 70).map((e) => {
    const lo = last(e.decks) + 5;
    return { e, lo, hi: e.h * 0.9 };
  }).filter((h) => h.hi - h.lo > 8);
  const coilOn = (h: (typeof heads)[number], from: number, to: number, a0: number, turns: number, thick: number): V3[] => {
    const n = Math.max(6, Math.ceil(Math.abs(turns) * 22));
    return Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n;
      const y = mix(from, to, t);
      const a = a0 + turns * TAU * t;
      const m = elderMid(h.e, y);
      const r = elderR(h.e, a, y) + thick * 0.7;
      return [m[0] + Math.sin(a) * r, y, m[2] + Math.cos(a) * r] as V3;
    });
  };
  for (let k = 0; k < 4000 && out.length < 230; k++) {
    const A = heads[Math.floor(dice(k * 1.37 + 0.5) * heads.length)];
    const near = heads.filter((h) => h !== A && Math.hypot(h.e.x - A.e.x, h.e.z - A.e.z) > 18 && Math.hypot(h.e.x - A.e.x, h.e.z - A.e.z) < 95);
    if (!near.length) continue;
    const B = near[Math.floor(dice(k * 2.71 + 0.3) * near.length)];
    const thick = 0.7 + dice(k + 0.11) ** 1.4 * 1.5;
    const [ya, yb] = [mix(A.lo, A.hi, 0.2 + dice(k + 0.2) * 0.6), mix(B.lo, B.hi, 0.2 + dice(k + 0.3) * 0.6)];
    const head = (h: (typeof heads)[number], _y: number) => Math.atan2(h.e.x - (h === A ? B : A).e.x, h.e.z - (h === A ? B : A).e.z) + Math.PI;
    // round A, out towards B
    const ta = head(A, ya);
    const ca = coilOn(A, Math.min(A.hi, ya + 7 + dice(k) * 8), ya, ta - TAU * (1.2 + dice(k + 1)), 1.2 + dice(k + 1), thick);
    ca[ca.length - 1] = ca[ca.length - 1];
    const tb = head(B, yb);
    const cb = coilOn(B, yb, Math.max(B.lo, yb - 6 - dice(k + 2) * 9), tb, -(1 + dice(k + 3) * 1.4), thick).slice(0);
    const [p, q] = [last(ca), cb[0]];
    const l = far(p, q);
    const side = unit([q[2] - p[2], 0, p[0] - q[0]]);
    const sag = l * (0.12 + dice(k + 4) * 0.3);
    const bend = l * (dice(k + 5) - 0.5) * 0.55;
    const loops = dice(k + 6) < 0.55 ? 1 : dice(k + 6) < 0.8 ? 2 : 0;
    const n = Math.max(10, Math.round(l / 1.2));
    const span: V3[] = [];
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const s4 = 4 * t * (1 - t);
      const base = add(lerp(p, q, t), add(mul(side, bend * Math.sin(t * TAU) * 0.8), [0, -sag * s4, 0]));
      span.push(base);
    }
    // a loop is a full turn in the air, as wide as a door
    let line: V3[] = span;
    for (let j = 0; j < loops; j++) {
      const at = Math.floor(span.length * (j ? 0.68 : 0.36));
      const c = line[at];
      const d = unit(sub(line[Math.min(line.length - 1, at + 1)], line[at - 1]));
      const up = unit([d[1] * side[2] - d[2] * side[1], d[2] * side[0] - d[0] * side[2], d[0] * side[1] - d[1] * side[0]]);
      const rr = 2 + dice(k + j + 7) * 3.2;
      const ring: V3[] = Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * TAU;
        return add(c, add(mul(up, (1 - Math.cos(a)) * rr), add(mul(side, Math.sin(a) * rr * 0.4), mul(d, Math.sin(a) * rr * 0.9))));
      });
      line = [...line.slice(0, at), ...ring, ...line.slice(at)];
    }
    const pts = [...ca, ...line, ...cb];
    if (pts.some((x) => x[1] < 2)) continue;
    // nothing in the way of walkers and nothing through a trunk, apart from the two it coils round
    if (line.some((x) => inTheWay(x, thick * 1.2))) continue;
    if (clearOf(line, thick * 2, [A.e.id, B.e.id], 0.2) < 0.2) continue;
    if (clearOf(ca, 0.2, [A.e.id], -0.2) < -0.2 && clearOf(cb, 0.2, [B.e.id], -0.2) < -0.2) continue;
    const ph = dice(k + 9) * TAU;
    const many = 2 + dice(k + 10) * 4;
    const r = (t: number) => thick * (0.55 + 0.35 * Math.sin(t * many * Math.PI + ph) ** 2 + 0.25 * Math.exp(-((t - 0.5) ** 2) * 40) + 0.3 * Math.exp(-t * 12));
    out.push({ pts, r, a: A.e.id, b: B.e.id, col: k % 6 });
    // and often a second, thinner one winds round the first
    if (dice(k + 11) < 0.6) {
      const f = frames(pts);
      const wind = 0.35 + dice(k + 12) * 0.4;
      let run = 0;
      const second = pts.map((x, i) => {
        if (i) run += far(x, pts[i - 1]);
        const a = run * wind + ph;
        const o = r(i / (pts.length - 1)) + thick * 0.35;
        return add(x, add(mul(f[i].side, Math.cos(a) * o), mul(f[i].up, Math.sin(a) * o)));
      });
      out.push({ pts: second, r: (t) => thick * 0.32 * (0.7 + 0.5 * Math.sin(t * 9 + ph)), a: A.e.id, b: B.e.id, col: (k + 3) % 6 });
    }
  }
  return out;
})();
/** Hanging gardens on shelves of fungus, all up the trunk, clear of every street. */
export const GARDENS: { t: number; y: number; r: number; k: number }[] = [];
for (let k = 0; k < 900 && GARDENS.length < 150; k++) {
  const [t, y] = [dice(k * 1.7 + 4) * TAU, 16 + dice(k * 2.9 + 6) * 268];
  const r = 2.2 + dice(k + 8) ** 1.6 * 5;
  const mid = polar(t, trunkAt(t, y) + r * 0.6, y);
  if (inTheWay(mid, r * 0.8) || inTheWay(add(mid, [0, -3, 0]), r * 0.8) || taken.some((x) => far(x.p, mid) < x.r + r)) continue;
  GARDENS.push({ t, y, r, k });
}
// Then wherever a stretch of bark still has nothing on it, a garden is asked for there.
{
  const onAnwe = HOMES.filter((h) => h.host === "anwe").map((h) => ({ t: Math.atan2(h.p[0], h.p[2]), y: h.p[1] }));
  const near = (t: number, y: number) =>
    [...onAnwe, ...GARDENS].some((g) => Math.abs(((g.t - t + Math.PI * 3) % TAU) - Math.PI) < 0.1 && Math.abs(g.y - y) < 9);
  for (let i = 0; i < 48; i++)
    for (let y = 22; y < 284; y += 16) {
      const t0 = (i / 48) * TAU;
      if (near(t0, y)) continue;
      for (let k = 0; k < 40; k++) {
        const seed = 5000 + i * 97 + y * 3 + k;
        const [t, yy] = [t0 + (dice(seed) - 0.5) * 0.12, y + (dice(seed + 1) - 0.5) * 12];
        const r = 2.2 + dice(seed + 2) * 3.4;
        const mid = polar(t, trunkAt(t, yy) + r * 0.6, yy);
        if (inTheWay(mid, r * 0.8) || inTheWay(add(mid, [0, -3, 0]), r * 0.8) || taken.some((x) => far(x.p, mid) < x.r + r)) continue;
        GARDENS.push({ t, y: yy, r, k: seed });
        break;
      }
    }
}
export const vines = (g: Grow, fine: Grow, leaves: Leaves) => {
  for (const [k, v] of LIANAS.entries()) {
    const thick = v.r > 0.5;
    const line = v.pts.length > 5 && thick ? curve(v.pts.filter((_, i, a) => i % 2 === 0 || i === a.length - 1), 2) : v.pts;
    (thick || k % 2 ? g : fine).tube(line, (t) => v.r * (1 + 0.28 * Math.sin(t * 17 + k) + 0.7 * Math.exp(-t * 14) + 0.7 * Math.exp(-(1 - t) * 14)), v.r > 0.8 ? 8 : 5, {
      ...{ kind: "bark", col: tone(COLS[v.col], 0.85 + dice(k) * 0.35) },
      ...{ far: thick ? [2, 2] : [5, 3], dim: thick ? [4, 4] : [0, 0], sway: thick ? 0 : (_, t) => 0.28 * Math.sin(t * Math.PI) },
    });
    // Leaves, beards of moss and flowers ride along on them.
    const every = thick ? 2 : 4;
    for (let i = 1 + (k % 2); i < v.pts.length - 1; i += every) {
      if (dice(k * 3 + i) < 0.35) continue;
      const hang = dice(k + i * 5) < 0.6;
      leaves.put({ p: add(v.pts[i], [0, hang ? -v.r : v.r * 0.6, 0]), r: 1.2 + dice(k * 7 + i) * (thick ? 2.4 : 1.5), n: [dice(i + k) - 0.5, 0.7, dice(i * 3 + k) - 0.5], up: hang ? [0, 1, 0] : [dice(i) - 0.5, 1, dice(k) - 0.5], col: tone(GREENS[(k * 3 + (i >> 2)) % GREENS.length], 0.8 + dice(i + k * 2) * 0.35), form: hang ? 1 : [0, 5, 3][k % 3], seed: k * 60 + i, sway: 0.35 });
    }
  }
  for (const [k, v] of GREAT.entries()) {
    g.tube(v.pts, (t) => v.r(t), v.r(0.5) > 0.9 ? 9 : 6, { kind: "bark", col: tone(COLS[v.col], 0.8 + dice(k) * 0.3), far: [2, 2], dim: [3, 3] });
    // moss, ferns and orchids ride the thick ones
    if (v.r(0.5) > 0.6)
      for (let i = 3; i < v.pts.length - 3; i += 5) {
        if (dice(k * 7 + i) < 0.4) continue;
        const hang = dice(k + i * 3) < 0.55;
        leaves.put({ p: add(v.pts[i], [0, hang ? -v.r(i / v.pts.length) : v.r(i / v.pts.length) * 0.7, 0]), r: 1.4 + dice(k + i) * 2.2, n: [dice(i) - 0.5, 0.7, dice(k + i) - 0.5], up: hang ? [0, 1, 0] : [dice(i * 2) - 0.5, 1, dice(k * 2) - 0.5], col: tone(GREENS[(k + i) % GREENS.length], 0.85), form: hang ? 1 : [5, 3, 0][(k + i) % 3], seed: k * 77 + i, sway: 0.35 });
      }
  }
  // Roots that hang from the boughs and limbs, some of them down to the water.
  for (const [k, b] of [...BOUGHS, ...LIMBS].entries()) {
    const crown = k >= BOUGHS.length;
    for (let i = 4; i < b.pts.length; i++)
      for (const s of [-1, 1]) {
        // near the trunk few hang, and short, so that the trunk is seen; out along the limb they fall into the forest
        const out = i / b.pts.length;
        if (dice(k * 41 + i * 2 + s) < (crown ? mix(0.92, 0.45, out) : 0.42)) continue;
        const h = b.half(i / b.pts.length);
        const f = frames(b.pts)[i];
        const p = add(b.pts[i], add(mul(f.side, s * h * (0.4 + dice(i + k) * 0.6)), [0, -h * 0.9, 0]));
        const most = 7 + dice(k * 9 + i + s) ** 2.4 * (crown ? mix(30, 110, out) : 78);
        const line: V3[] = [p];
        // a root that would come down into somebody's way is not grown at all: stopped short above a path it would hang
        // there as a bare spike before the eye
        let over = false;
        while (last(line)[1] > p[1] - most) {
          const q = last(line);
          const m: V3 = [q[0] + noise(q[1] * 0.12, k + i, s) * 0.7, q[1] - 2.6, q[2] + noise(q[1] * 0.12, s, k + i) * 0.7];
          if (inTheWay(m, 1.4)) {
            over = true;
            break;
          }
          if (m[1] < -1 || clearOf([m], 0.6, []) < 0) break;
          line.push(m);
        }
        if (over || line.length < 3) continue;
        const r = 0.14 + dice(i * 7 + k) * 0.3;
        g.tube(line, (t) => r * (1.3 - t), 4, { kind: "bark", col: tone(COLS[(i + k) % COLS.length], 0.8), far: [2, 3], dim: [0, 0], sway: (_, t) => t * 0.5 });
        // leaves along it, and always a tuft at its tip: no root ends as a bare spike
        for (let q = dice(i * 3 + k) < 0.75 ? 1 : line.length - 1; q < line.length; q += 2) leaves.put({ p: line[q], r: 1.4 + dice(q + i) * 1.7, n: [f.side[0] * s, 0.3, f.side[2] * s], up: [0, 1, 0], col: tone(GREENS[(k + i) % GREENS.length], 0.85), form: 1, seed: k * 900 + i * 20 + q, sway: 0.4 });
        if (line.length % 2 === 1) leaves.put({ p: last(line), r: 1.6 + dice(i + k * 3) * 1.4, n: [f.side[0] * s, 0.3, f.side[2] * s], up: [0, 1, 0], col: tone(GREENS[(k + i + 1) % GREENS.length], 0.8), form: 1, seed: k * 900 + i * 20 + 19, sway: 0.4 });
      }
  }
  // The Tree itself is a garden standing on end.
  for (const { t, y, r, k } of GARDENS) {
    const p = polar(t, trunkAt(t, y) - 0.7, y);
    const mid = polar(t, trunkAt(t, y) + r * 0.6, y);
    const [c, u] = BRACKETS[k % BRACKETS.length];
    const many = 1 + (k % 3);
    for (let q = 0; q < many; q++) bracket(g, polar(t + q * 0.09, trunkAt(t + q * 0.09, y - q * 2.6) - 0.6, y - q * 2.6), t + q * 0.09, r * (1 - q * 0.22), rgb(c), rgb(u), k + q);
    leaves.puff(add(mid, [0, 1.2, 0]), r * 0.38, 5, GREENS[k % GREENS.length], [3, 0, 5, 4][k % 4], k * 90, { size: 1.8, squash: 0.6, low: 0.1 });
    for (let q = 0; q < 2; q++) {
      const a = t + (q - 1.5) * 0.6;
      leaves.put({ p: [p[0] + Math.sin(a) * r * 0.9, y - 0.3, p[2] + Math.cos(a) * r * 0.9], r: 2.4 + dice(k + q) * 2.4, n: [Math.sin(a), 0.2, Math.cos(a)], up: [0, 1, 0], col: tone(GREENS[(k + 3) % GREENS.length], 0.9), form: 1, seed: k * 13 + q, sway: 0.4 });
    }
  }
  // Ferns and orchids in the folds of her bark: in patches, so that the bark itself is seen between them.
  for (let k = 0; k < 2300; k++) {
    const [t, y] = [dice(k * 1.11 + 2) * TAU, 3 + dice(k * 2.3 + 9) * 290];
    if (noise(Math.sin(t) * 3, y * 0.035, Math.cos(t) * 3) < 0.35) continue;
    if (foldAt(t, y) < 0.55) continue;
    const p = polar(t, trunkAt(t, y) - 0.1, y);
    const hang = dice(k + 3) < 0.45;
    leaves.put({ p, r: 1.7 + dice(k + 4) * 2.7, n: [Math.sin(t), 0.35, Math.cos(t)], up: hang ? [Math.sin(t) * 0.35, 1, Math.cos(t) * 0.35] : [Math.sin(t), 0.6, Math.cos(t)], col: tone(GREENS[Math.floor(dice(Math.floor(k / 9)) * GREENS.length)], 0.8 + dice(k) * 0.3), form: hang ? 1 : [3, 0, 4, 5, 3][k % 5], seed: k, sway: 0.25 });
  }
  // Under the edge of every coil hang ferns and beards.
  for (const w of WAYS) {
    if (w.hours !== "always" || (w.form !== "coil" && w.form !== "along") || (w.form === "coil" && (w.on === "anwe" ? w.id % 4 : w.id % 2))) continue;
    const f = frames(w.pts);
    const step = Math.max(1, Math.round(2.2 / (w.long / w.pts.length)));
    for (let i = step; i < w.pts.length - 1; i += step) {
      if (dice(w.id + i * 1.7) < 0.3) continue;
      const half = mix(w.w[0], w.w[1], i / w.pts.length) / 2;
      for (const s of w.form === "along" ? [-1, 1] : [Math.sign(f[i].side[0] * w.pts[i][0] + f[i].side[2] * w.pts[i][2]) || 1])
        leaves.put({ p: add(w.pts[i], add(mul(f[i].side, s * half * (w.form === "along" ? 1.12 : 1)), [0, -0.5, 0])), r: 1.3 + dice(i * 3 + w.id) * 1.9, n: [f[i].side[0] * s, 0.3, f[i].side[2] * s], up: [0, 1, 0], col: tone(GREENS[(w.id + (i >> 3)) % GREENS.length], 0.85), form: dice(i + w.id * 2) < 0.75 ? 1 : 5, seed: w.id * 40 + i, sway: 0.3 });
    }
  }
};
void sub;
void clamp;
