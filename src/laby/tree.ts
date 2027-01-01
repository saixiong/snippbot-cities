/** Anwe and the ninety Elders: trunks, boughs, limbs, leaves. */
import { add, clamp, curve, dice, far, lerp, mix, mul, noise, polar, smooth, sub, TAU, turnOf, unit, type V3 } from "./base";
import { GREENS, type Leaves } from "./leaves";
import { blend, frames, type Grow, type RGB, rgb, tone } from "./mesh";
import { ANWE, BOUGHS, crownOf, crownSort, ELDERS, elderMid, elderR, foldAt, girth, LIMBS, type Elder, trunkAt } from "./plan";
import { CUPS } from "./glim";
import { PROPS, rampAt, waysNear } from "./net";
import { inTheWay } from "./street";
import ROUTES from "./life/routes.json";
import { anweLeader, closing, elderTop, FAULT, TOP_ROWS, topOf, trunkY } from "./green/tops";

const BARK = rgb("#7a5a3e");
const PALE = rgb("#a98a63");
export { bracket, BRACKETS };
const DEEP = rgb("#3a2a22");
/** Anwe's own bark: silver-grey ridges of her stems over folds nearly black, unlike any Elder's brown. */
const ANWE_BARK = rgb("#3e3630");
const ANWE_PALE = rgb("#dcd4bf");

/** A limb whose top is worn flat: `pts` is the middle of the top, `half` half its width. */
export const limbBody = (
  g: Grow,
  pts: readonly V3[],
  half: (t: number) => number,
  o: { col?: RGB; sides?: number; every?: number; seed?: number; tip?: boolean } = {},
) => {
  const n = pts.length - 1;
  const mids = pts.map((p, i): V3 => [p[0], p[1] - half(i / n) * 0.62, p[2]]);
  const col = o.col ?? BARK;
  const s = o.seed ?? 0;
  g.tube(
    mids,
    (t, a) => {
      const h = half(t) * (o.tip && t > 0.94 ? 1 - ((t - 0.94) / 0.06) ** 2 * 0.9 : 1);
      // Ridges run along it and are the curbs of the street.
      return h * (1.02 + 0.07 * Math.sin(a * 5 + s + t * 3) + 0.05 * Math.sin(a * 9 + t * 9 + s));
    },
    o.sides ?? 18,
    { kind: "bark", col: (u, v, p) => blend(tone(col, 0.62 + 0.38 * Math.sin(u * TAU) + noise(p[0] * 0.05, p[1] * 0.05, p[2] * 0.05) * 0.2), PALE, 0.12 * v) },
    { every: o.every ?? 1, ends: o.tip, flatTop: (t) => half(t) * 0.62 },
  );
};
/** A bare branch that thins out, for what carries leaves. */
export const twig = (g: Grow, a: V3, b: V3, r0: number, r1: number, bow: number, seed: number, sides = 7, col: RGB = BARK) => {
  const m = add(lerp(a, b, 0.5), [(dice(seed) - 0.5) * bow, bow * 0.5, (dice(seed + 1) - 0.5) * bow]);
  const pts = curve([a, m, b], Math.max(2, far(a, b) / 6));
  g.tube(pts, (t) => mix(r0, r1, t ** 0.8), sides, { kind: "bark", col: tone(col, 0.85) });
  return pts;
};

/** A shelf of living fungus or a burl: what a trunk this old has everywhere. */
const bracket = (g: Grow, p: V3, turn: number, r: number, col: RGB, under: RGB, seed: number) => {
  const at = (u: number, k: number, y: number): V3 => {
    const a = turn + (u - 0.5) * Math.PI * 1.08;
    const q = r * k * (1 + 0.1 * Math.sin(u * 9 + seed) + 0.05 * Math.sin(u * 23 + seed));
    return [p[0] + Math.sin(a) * q, p[1] + y, p[2] + Math.cos(a) * q];
  };
  // a big one (under a place) gets more sides, or its edge is a polygon: small ones on the trees stay as they were
  const nu = Math.max(12, Math.min(48, Math.round(r * 5)));
  const nv = r > 3 ? 5 : 3;
  g.sheet(nu, nv, (u, v) => at(u, v, 0.35 * r * 0.2 - v * v * r * 0.1), { kind: "cap", flip: true, col: (_, v) => blend(col, under, v ** 3 * 0.8) });
  g.sheet(nu, nv, (u, v) => at(u, 1 - v * 0.95, -r * 0.03 - Math.sin((v * Math.PI) / 2) * r * 0.42), { kind: "gill", flip: true, col: (u) => tone(under, Math.round(u * nu) % 2 ? 0.55 : 0.92) });
};
const BRACKETS: [string, string][] = [["#c9803f", "#f0dcb0"], ["#b5553e", "#f2cda8"], ["#dba944", "#f6e8bb"], ["#7f6a92", "#dccbe4"], ["#5f8f7c", "#d3e6d2"], ["#a8894e", "#eadfb9"]];

export const anwe = (g: Grow, leaves: Leaves) => {
  const [y0, y1] = [-9, ANWE.split + 5];
  const BANDS = 10;
  for (let k = 0; k < BANDS; k++) {
    const [lo, hi] = [mix(y0, y1, k / BANDS), mix(y0, y1, (k + 1) / BANDS)];
    const Q = 6;
    for (let q = 0; q < Q; q++)
      g.sheet(
        34,
        14,
        (u, v) => {
          const t = ((q + u) / Q) * TAU;
          const y = mix(lo, hi, v);
          return polar(t, trunkAt(t, y), y);
        },
        {
          kind: "anwe",
          far: [2, 2],
          dim: [2, 3],
          col: (_, __, p) => {
            const f = foldAt(turnOf(p), p[1]);
            const n = noise(p[0] * 0.07, p[1] * 0.03, p[2] * 0.07);
            // the ridges of her stems pale and silvered, the folds between them nearly black: the twist reads from afar
            return tone(blend(blend(ANWE_BARK, ANWE_PALE, clamp(0.85 - f * 1.3 + n * 0.3)), rgb("#5a5048"), clamp(n * 0.3 + f * 0.4)), mix(1.2, 0.32, f ** 0.8));
          },
        },
      );
  }
  // Strangler roots climb her from the water, some to her shoulders: thick, thin, forking, never evenly wound.
  for (let k = 0; k < 18; k++) {
    const t0 = dice(k * 4.1 + 2) * TAU;
    const top = 60 + dice(k * 2.7 + 3) * 230;
    const wind = (dice(k + 5) - 0.4) * 0.018;
    const thick = 0.9 + dice(k + 7) ** 1.3 * 2.6;
    const line: V3[] = [];
    for (let y = -4; y < top; y += 2.2) {
      const a = t0 + wind * y + 0.25 * Math.sin(y * 0.045 + k * 1.7);
      line.push(polar(a, trunkAt(a, Math.max(0, y)) + thick * 0.55, y));
    }
    g.tube(line, (u) => thick * (1.35 - u * 0.95) * (0.75 + 0.4 * Math.sin(u * (8 + (k % 5)) + k) ** 2), 7, { kind: "bark", col: tone(blend(BARK, rgb("#6f7f3e"), 0.35 + dice(k) * 0.3), 0.85) });
    // a branch of it reaches round sideways and holds on
    const at = line[Math.floor(line.length * (0.3 + dice(k + 9) * 0.4))];
    const a0 = Math.atan2(at[0], at[2]);
    const side: V3[] = Array.from({ length: 12 }, (_, i) => {
      const a = a0 + (k % 2 ? 1 : -1) * i * 0.035;
      const y = at[1] + i * 0.9 - i * i * 0.08;
      return polar(a, trunkAt(a, y) + thick * 0.35, y);
    });
    g.tube(side, (u) => thick * 0.6 * (1 - u * 0.85), 6, { kind: "bark", col: tone(BARK, 0.8) });
  }
  // The leader: straight on up to the highest cup, in three stems that wind about each other (green/tops.ts: it
  // closes round under the basin, and the stems open under it like sepals).
  anweLeader(g, BARK, PALE);
  for (const [k, l] of LIMBS.entries()) {
    const inside = polar(l.turn, 12, ANWE.split - 14);
    const pts = curve([inside, polar(l.turn, 20, ANWE.split - 5), ...l.pts.slice(3).filter((_, i, a) => i % 4 === 0 || i === a.length - 1)], 4);
    limbBody(g, pts, (t) => l.half(clamp(t * 1.12 - 0.12)) * (1 + 0.7 * smooth(0.22, 0, t)), { seed: k, tip: true });
    crown(g, leaves, l.pts, l.half, k);
  }
  for (const [k, b] of BOUGHS.entries()) {
    // through every point of its street, so that its top is where the street is (smoothing past them lifted it
    // over the walkers' feet)
    const { pts, half } = boughLine(b);
    limbBody(g, pts, half, { seed: k + 20, sides: 22, tip: true });
    // It is two limbs grown together: the second winds about the first below its street.
    // Three stems writhe round it below its street, thick and thin by turns; one leaves it in a loop and comes back.
    const fb = frames(b.pts);
    for (const s of [0, 1, 2]) {
      const line = b.pts.slice(2, -3);
      const thick = (t: number) => mix(4.2 - s, 1, t) * (0.7 + 0.45 * Math.sin(t * (13 + s * 5) + s) ** 2);
      g.tube(
        line.map((p, i): V3 => {
          const t = i / b.pts.length;
          const f = fb[i + 2];
          const a = -Math.PI / 2 + (1.2 + s * 0.3) * Math.sin(t * (9 + s * 4) + s * 2.1 + k);
          const h = b.half(t);
          const loop = s === 2 ? 1 + 1.6 * Math.exp(-(((t - 0.45 - k * 0.03) / 0.07) ** 2)) : 1;
          const side = Math.cos(a) * h * loop;
          // under the street it stays below what one walks on: nobody stands in a bulge of wood
          let up = Math.sin(a) * h * 0.95 * loop - h * 0.62;
          if (Math.abs(side) < h + thick(i / (line.length - 1 || 1))) up = Math.min(up, -thick(i / (line.length - 1 || 1)) - 0.6);
          return add(p, add(mul(f.side, side), [0, up, 0]));
        }),
        thick,
        9,
        { kind: "bark", col: s === 1 ? tone(BARK, 0.9) : tone(PALE, 0.72 + s * 0.06) },
      );
    }
    fork(g, leaves, b.pts, b.half, k * 31 + 7, 7, 0);
  }
  for (const p of PROPS)
    g.spun(
      [p.x, p.low - 3, p.z],
      (v, a) => [p.r * (1 + 0.5 * Math.exp(-v * 26) + 0.5 * Math.exp(-(1 - v) * 20) + 0.12 * Math.sin(a * 4 + v * 14)), v * (p.top - p.low + 1)],
      12,
      Math.ceil((p.top - p.low) / 5),
      { kind: "bark", col: tone(PALE, 0.8) },
    );
};
/** A bough as it is drawn: the middle of its top from inside the trunk to its tip, and half its width (green/supper.ts
 * stands what is on Supper bough on this). */
export const boughLine = (b: (typeof BOUGHS)[number]) => {
  const n = b.pts[0];
  const inside = polar(turnOf(n), girth(b.y, turnOf(n)) - 12, b.y - 13);
  // never above a street that lies on it: nobody stands sunk in its wood
  const pts = curve([inside, polar(turnOf(n), girth(b.y, turnOf(n)) - 1, b.y - 5.5), ...b.pts.slice(2)], 3.4).map((p): V3 => {
    let y = p[1];
    for (const w of waysNear(p[0], p[2], 6))
      for (const q of w.pts) if (Math.abs(q[1] - p[1]) < 2.5 && Math.hypot(q[0] - p[0], q[2] - p[2]) < 3) y = Math.min(y, q[1] - 0.05);
    return [p[0], y, p[2]];
  });
  return { pts, half: (t: number) => b.half(clamp(t * 1.1 - 0.1)) * (1 + 0.75 * smooth(0.2, 0, t)) };
};
/** Real forking: a limb gives branches, each gives twigs, and only those hold leaves. No two alike. */
const fork = (g: Grow, leaves: Leaves, pts: readonly V3[], half: (t: number) => number, seed: number, many: number, up: number) => {
  const f = frames(pts);
  for (let i = 0; i < many; i++) {
    // the first third of a bough is bare wood and street: its leaves are further out
    const t = clamp(0.36 + ((i + dice(seed + i) * 0.8) / many) * 0.62, 0, 0.97);
    const j = Math.round(t * (pts.length - 1));
    const at = pts[j];
    const h = half(t);
    const s = dice(seed + i * 3.3) < 0.5 ? 1 : -1;
    const long = 13 + dice(seed + i * 5) * 24;
    const rise = up + (dice(seed + i * 7) - 0.3) * 26;
    const a = add(at, add(mul(f[j].side, s * h * 0.75), [0, -h * 0.55, 0]));
    const go = add(mul(f[j].side, s), mul(f[j].dir, 0.2 + dice(seed + i) * 1.1));
    const elbow = add(a, add(mul(go, long * 0.45), [0, rise * 0.2 - 2, 0]));
    const end = add(a, add(mul(go, long), [0, rise, 0]));
    const line = curve([a, elbow, end], 4.5);
    g.tube(line, (q) => mix(h * 0.34, 0.5, q ** 0.8) * (1 + 0.12 * Math.sin(q * 14 + i)), 8, { kind: "bark", col: tone(BARK, 0.86) });
    for (let k = 0; k < 3; k++) {
      const from = line[Math.floor(line.length * (0.45 + k * 0.22))];
      if (!from) continue;
      const w = Math.atan2(go[0], go[2]) + (k - 1) * 1.25 + dice(seed + i * 9 + k) * 0.8;
      const r = 6 + dice(seed + i * 11 + k) * 9;
      const to = add(from, [Math.sin(w) * r, 2 + (dice(seed + k * 13 + i) - 0.35) * 11, Math.cos(w) * r]);
      twig(g, from, to, h * 0.12 + 0.2, 0.22, 2.4, seed + i * 17 + k, 5);
      const c = GREENS[Math.floor(dice(seed + i + k * 4) * GREENS.length)];
      const big = 4.4 + dice(seed + k * 19 + i) * 4.4;
      leaves.puff(to, big, 16, c, [0, 0, 2, 5, 1][Math.floor(dice(seed + i * 2 + k) * 5)], seed * 70 + i * 60 + k * 20, { size: 3.1, sway: 0.45, squash: 0.62, low: 0.35 });
    }
  }
};
/** Whether a branch runs through the bowl of a cup. */
export const inACup = (line: readonly V3[]) =>
  CUPS.some((c) => line.some((p) => Math.hypot(p[0] - c.p[0], p[2] - c.p[2]) < c.r + 0.8 && p[1] > c.p[1] - c.r * 0.5 && p[1] < c.p[1] + c.r * 0.9));
/** One bough of a limb of the crown: its line, how thick it begins, where its leaves are and which sort it is. None where a street or a cup is in its way. */
export const crownBough = (pts: readonly V3[], half: (t: number) => number, k: number, i: number) => {
  const t = clamp(0.12 + ((i + dice(k * 9 + i) * 0.7) / CROWN_BOUGHS) * 0.9, 0, 1);
  const j = Math.min(pts.length - 1, Math.round(t * (pts.length - 1)));
  const at = pts[j];
  const fr = frames(pts);
  const f = fr[j];
  const s = dice(k * 21 + i * 1.7) < 0.5 ? 1 : -1;
  const wide = 9 + dice(k * 11 + i) * 36;
  // Of every four one hangs, one lies flat and two rise.
  const sort = Math.floor(dice(k * 5 + i * 2.1) * 4);
  const rise = sort === 0 ? -17 - dice(i + k) * 16 : sort === 1 ? 8 + dice(i + k) * 6 : 19 + dice(k * 7 + i) * 24 + (1 - t) * 30;
  const go = add(mul(f.side, s), mul(f.dir, dice(k + i * 6) * 0.9 - 0.1));
  const end = add(at, add(mul(go, wide), [0, rise, 0]));
  const middle = add(at, add(mul(go, wide * 0.5), [0, sort === 0 ? 3 : rise * 0.35, 0]));
  // it leaves the limb through its flank, under the edge of the street on it, and only then climbs
  const from = (n: number, w: number, up = 0) => {
    const flank = add(pts[n], add(mul(fr[n].side, s * w * 1.05), add(mul(fr[n].dir, w * 0.25), [0, -w * 0.62, 0])));
    return curve([add(pts[n], [0, -w * 0.5, 0]), flank, add(middle, [0, up, 0]), end], 5);
  };
  // none reaches into a street: nothing hangs in the way of those who walk
  const barred = (l: readonly V3[]) => l.some((p, q) => q > l.length * 0.2 && inTheWay(p, 1.2));
  const h = half(t);
  const line = from(j, h);
  // and none grows out of the middle of a cup, or through a street: it leaves the limb beside it, for the same leaves
  const cup = inACup(line);
  if (cup || barred(line)) {
    const near = pts.map((_, n) => n).filter((n) => n > 2 && (cup || Math.abs(n - j) < 5)).sort((a, b) => Math.abs(a - j) - Math.abs(b - j));
    for (const up of cup ? [0, 7, 13] : [0])
      for (const n of near) {
        const w = half(n / (pts.length - 1));
        const l = from(n, w, up);
        if (!inACup(l) && !barred(l)) return { line: l, thick: w, end, sort };
      }
    // (its leaves themselves would lie in the bowl or hang in the way)
    return null;
  }
  return { line, thick: h, end, sort };
};
export const CROWN_BOUGHS = 18;
/** What one limb of the crown bears: layers of it, some lifted clear of the streets, some hanging into the forest. */
const crown = (g: Grow, leaves: Leaves, pts: readonly V3[], half: (t: number) => number, k: number) => {
  for (let i = 0; i < CROWN_BOUGHS; i++) {
    const b = crownBough(pts, half, k, i);
    if (!b) continue;
    const { line, thick, end, sort } = b;
    g.tube(line, (q) => mix(thick * 0.4, 0.6, q ** 0.8) * (1 + 0.1 * Math.sin(q * 15 + i)), 8, { kind: "bark", col: tone(BARK, 0.85) });
    const c = GREENS[[1, 3, 0, 7, 4, 1, 5, 3, 0, 8][(k * 3 + i) % 10]];
    const r = [12, 17, 18, 24][sort] + dice(k * 5 + i) * 10;
    leaves.puff(end, r, Math.round(r * 5.6), c, sort === 0 ? 1 : 0, k * 1000 + i * 131, { size: 3.9, squash: [1.05, 0.34, 0.6, 0.68][sort], low: sort === 0 ? 0.9 : 0.35, second: GREENS[8], sway: sort === 0 ? 0.6 : 0.35 });
    // and smaller clouds on the way out
    for (let q = 0; q < 2; q++) {
      const m = line[Math.floor(line.length * (0.45 + q * 0.3))];
      const a = dice(k * 17 + i + q) * TAU;
      const to = add(m, [Math.sin(a) * 9, 3 + dice(i + q) * 7, Math.cos(a) * 9]);
      twig(g, m, to, 0.7, 0.25, 2, k * 41 + i * 3 + q, 5);
      leaves.puff(to, 5 + dice(i * 3 + q + k) * 4, 14, tone(c, 0.92), 0, k * 2000 + i * 77 + q * 30, { size: 3.6, squash: 0.6, low: 0.4 });
    }
  }
};

const ELDER_BARKS = ["#7b6a55", "#8a6a4a", "#5d5148", "#93816a", "#6b5a3e", "#84694f", "#6f6a5e", "#9a7f5a"].map(rgb);
export const elderBark = (e: Elder) => ELDER_BARKS[(e.n * 5) % ELDER_BARKS.length];
export const elder = (g: Grow, leaves: Leaves, e: Elder) => {
  const bark = elderBark(e);
  const top = e.h * 0.93;
  // the trunk draws in above its highest gallery and closes round, never open or cut flat (green/tops.ts)
  const skin = (t: number, y: number) => elderR(e, t, y) * closing(e, y);
  const rows = Math.max(8, Math.round((e.h + 8) / (e.young ? 5.5 : 4.2))) + TOP_ROWS;
  // the middle of a row is the same all round it: worked out once a row, not at every point (start-up)
  let rowV = NaN;
  let rowY = 0;
  let m: V3 = [0, 0, 0];
  g.sheet(
    e.young ? 14 : 28,
    rows,
    (u, v) => {
      if (v !== rowV) [rowV, rowY, m] = [v, trunkY(e, v, rows), elderMid(e, trunkY(e, v, rows))];
      const y = rowY;
      const t = u * TAU;
      const r = skin(t, Math.max(-1.5, y));
      return [m[0] + Math.sin(t) * r, y, m[2] + Math.cos(t) * r];
    },
    { kind: "bark", round: true, col: (u, _, p) => tone(blend(bark, DEEP, 0.3 * smooth(30, 0, p[1])), 0.82 + 0.26 * Math.sin(u * TAU * (6 + (e.n % 4)) + p[1] * (e.habit === 2 ? 0.1 : 0.02))) },
  );
  const s = e.n * 31 + 3;
  const roll = (k: number) => dice(s + k * 1.37);
  // Each street round it lies on a gallery the tree has grown: a shelf of its own wood, thick at the trunk.
  for (const [i, y] of e.decks.entries()) {
    const deep = 1.6 + roll(i + 300) * 2.6;
    const rim = (t: number) => {
      const p = rampAt(e, t, y);
      const m = elderMid(e, y);
      const k = 1 + (2.2 + 0.5 * Math.sin(t * 5 + i + e.n) + 0.35 * Math.sin(t * 11 + e.n)) / Math.hypot(p[0] - m[0], p[2] - m[2]);
      return [m[0] + (p[0] - m[0]) * k, m[2] + (p[2] - m[2]) * k] as [number, number];
    };
    const inner = (t: number, yy: number): V3 => {
      const m = elderMid(e, yy);
      const r = elderR(e, t, yy) - 0.6;
      return [m[0] + Math.sin(t) * r, yy, m[2] + Math.cos(t) * r];
    };
    const n = e.young ? 18 : 30;
    g.sheet(n, 2, (u, v) => {
      const t = u * TAU;
      const [x, z] = rim(t);
      const a = inner(t, y - 0.08);
      return [mix(a[0], x, v), y - 0.08 - v * v * 0.15, mix(a[2], z, v)];
    }, { kind: "bark", flip: true, round: true, col: (_, v, p) => blend(tone(blend(bark, rgb("#5f7a3a"), 0.35 + noise(p[0] * 0.25, y, p[2] * 0.25) * 0.25), 0.9), rgb("#4f6a32"), smooth(0.6, 1, v) * 0.6) });
    g.sheet(n, 3, (u, v) => {
      const t = u * TAU;
      const [x, z] = rim(t);
      const a = inner(t, y - deep * (1 + 0.3 * Math.sin(t * 3 + i)));
      const w = Math.sin((v * Math.PI) / 2);
      return [mix(x, a[0], v), mix(y - 0.3, a[1], w), mix(z, a[2], v)];
    }, { kind: "bark", round: true, col: (_, v) => tone(blend(bark, DEEP, 0.25 + v * 0.3), 0.85) });
    // Roots of the stranglers climb on past it, through the shelf and up the bark beyond: under a gallery the trunk is in
    // its shadow and above it in the sun, and without them the line between read from afar as the top of a sawn
    // trunk with a plate on it (the valley wall view)
    for (let q = 0; q < (e.young ? 2 : 4); q++) {
      const a0 = (q / (e.young ? 2 : 4)) * TAU + roll(i * 7 + q + 360) * 1.2;
      const thick = (e.young ? 0.25 : 0.4) + roll(i * 5 + q + 370) * (e.young ? 0.2 : 0.45);
      const lo = y - 8 - roll(q + i + 380) * 6;
      const hi = Math.min(y + 12 + roll(q + i + 390) * 14, topOf(e).neck);
      const n = Math.max(3, Math.ceil((hi - lo) / 2.2));
      g.tube(
        Array.from({ length: n + 1 }, (_, k): V3 => {
          const yy = mix(lo, hi, k / n);
          const a = a0 + 0.25 * Math.sin(yy * 0.13 + q * 2 + e.n);
          const m = elderMid(e, yy);
          const r = skin(a, Math.max(-1, yy)) + thick * 0.35;
          return [m[0] + Math.sin(a) * r, yy, m[2] + Math.cos(a) * r];
        }),
        (t) => thick * (1.15 - 0.5 * Math.abs(t - 0.45)) * (1 + 0.2 * Math.sin(t * 19 + q)),
        6,
        { kind: "bark", col: tone(blend(bark, rgb("#6f7f3e"), 0.45), 0.85) },
      );
    }
    // Ferns and moss hang from its edge: from afar a gallery is a ragged green fringe round the trunk, never a flat cut
    // with a shadow under it
    const fringe = Math.round((e.young ? 10 : 22) * (0.7 + roll(i + 310) * 0.6));
    for (let q = 0; q < fringe; q++) {
      const t = ((q + roll(i * 40 + q + 320) * 0.7) / fringe) * TAU;
      const [x, z] = rim(t);
      const m = elderMid(e, y);
      const out = [x - m[0], z - m[2]];
      const l = Math.hypot(out[0], out[1]) || 1;
      leaves.put({
        p: [x - (out[0] / l) * 0.3, y - 0.9 - roll(q + i + 330) * 1.6, z - (out[1] / l) * 0.3],
        r: 1.6 + roll(q * 3 + i + 340) * 1.8,
        n: [out[0] / l, -0.2, out[1] / l],
        up: [0, 1, 0],
        col: tone(GREENS[(q + e.n + i) % GREENS.length], 0.6 + roll(q + 350) * 0.3),
        form: 1,
        seed: s + i * 97 + q,
        sway: 0.3,
      });
    }
  }
  // Stilts: it stands on its toes over the water.
  if (e.habit === 4 || e.habit === 7)
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * TAU + roll(k);
      const y = 9 + roll(k + 3) * 13;
      const m = elderMid(e, y);
      const r = elderR(e, a, y) * 0.7;
      const out = r + 5 + roll(k + 5) * 5;
      g.tube(curve([[m[0] + Math.sin(a) * r, y, m[2] + Math.cos(a) * r], [m[0] + Math.sin(a) * out * 0.92, y * 0.55, m[2] + Math.cos(a) * out * 0.92], [m[0] + Math.sin(a) * out, -8, m[2] + Math.cos(a) * out]], 3), (t) => mix(0.95, 0.6, t), 7, { kind: "bark", col: tone(bark, 0.8) });
    }
  // Stranglers have taken it in their arms, and it does not seem to mind.
  const wraps = e.young ? 1 : e.habit === 7 ? 6 : 2 + (e.n % 2);
  for (let k = 0; k < wraps; k++) {
    const dir = k % 2 ? -1 : 1;
    const end = top * (0.55 + roll(k + 11) * 0.4);
    const thick = (e.habit === 7 ? 0.9 : 0.4) + roll(k + 12) * (e.young ? 0.3 : 0.8);
    const pitch = 0.05 + roll(k + 13) * 0.07;
    const n = Math.ceil(end / 2.4);
    g.tube(
      Array.from({ length: n + 1 }, (_, i): V3 => {
        const y = mix(-3, end, i / n);
        const a = (k / wraps) * TAU + dir * y * pitch + 0.5 * Math.sin(y * 0.13 + k * 2 + e.n);
        const m = elderMid(e, y);
        const r = skin(a, Math.max(-1, y)) + thick * 0.35;
        return [m[0] + Math.sin(a) * r, y, m[2] + Math.cos(a) * r];
      }),
      (t) => thick * (1.25 - 0.8 * t) * (1 + 0.2 * Math.sin(t * 23 + k)),
      6,
      { kind: "bark", col: tone(blend(bark, rgb("#6f7f3e"), 0.45), 0.9) },
    );
  }
  // ── the head: eight ways to hold leaves to the light ──
  const c0 = GREENS[Math.floor(roll(20) * GREENS.length)];
  const c1 = GREENS[Math.floor(roll(21) * GREENS.length)];
  const head = elderMid(e, top);
  const sort = crownSort(e);
  const form = [0, 2, 1, 0, 2, 0, 5, 4][sort];
  const bloom = roll(23) < 0.2 ? rgb(["#e88fb0", "#f0a04a", "#b98ae0", "#e8c040"][e.n % 4]) : GREENS[8];
  // A giant's head is wide in proportion: it is one with its neighbours' and, under the crown, with Anwe's.
  const C = crownOf(e);
  const giant = e.h > 165;
  const put = (from: V3, to: V3, r: number, many: number, k: number, o: { squash?: number; form?: number; size?: number; low?: number } = {}) => {
    // a branch that would reach down into a street or gallery is not grown: nothing hangs in the way of those who walk
    for (let q = 0.15; q <= 1; q += 0.085) if (inTheWay(lerp(from, to, q), 1.2)) return [from, to];
    const line = twig(g, from, to, e.r * (0.2 + 0.24 * roll(k + 30)), 0.35, far(from, to) * 0.22, s + k * 7, e.young ? 5 : 7, bark);
    // Never one ball: the branch forks at its end into two or three sprays of unequal size, torn at the edge,
    // some lifted, some hanging, with bare twigs showing between.
    const go = unit(sub(to, from));
    const sprays = 2 + Math.floor(roll(k + 33) * 2);
    for (let q = 0; q < sprays; q++) {
      const a = roll(k * 3 + q + 34) * TAU;
      const d = r * (0.35 + roll(k * 3 + q + 35) * 0.55);
      const at: V3 = add(to, add(mul(go, d * (q ? 0.6 : 0.2)), [Math.sin(a) * d, (roll(k + q + 36) - 0.45) * r * 0.7, Math.cos(a) * d]));
      if (q) twig(g, to, at, e.r * 0.08 + 0.2, 0.18, d * 0.3, s + k * 7 + q, 4, bark);
      const rr = r * (q ? 0.42 + roll(k + q + 37) * 0.3 : 0.7);
      leaves.puff(at, rr, Math.max(6, Math.round(many * (rr / r) ** 1.4)), (k + q) % 3 ? c0 : c1, o.form ?? form, e.n * 500 + k * 60 + q * 13, { size: o.size ?? 3.3, squash: Math.min(0.68, o.squash ?? 0.52) * (0.8 + roll(k + q + 38) * 0.5), low: o.low ?? 0.35, second: bloom });
    }
    return line;
  };
  const round = (y: number, a: number, d: number, dy = 0): [V3, V3] => {
    const m = elderMid(e, y);
    return [m, [m[0] + Math.sin(a) * d, y + dy, m[2] + Math.cos(a) * d]];
  };
  const thin = e.young ? 0.55 : 1;
  if (sort === 0)
    // an umbrella: wide, flat and open below
    for (let k = 0; k < 7; k++) put(...round(top * (0.8 + roll(k) * 0.1), k * 0.9 + e.n, C * (0.5 + roll(k + 1) * 0.6), top * 0.12 + 7 + roll(k + 2) * 4), C * 0.36, Math.round(24 * thin), k, { squash: 0.24, low: 0.1 });
  else if (sort === 1)
    // round clouds, each on its own arm
    for (let k = 0; k < 6; k++) {
      const [from, to] = round(top * (0.62 + roll(k) * 0.34), k * 1.05 + e.n, C * (0.45 + roll(k + 1) * 0.6), 4 + roll(k + 2) * 16);
      const r = C * (0.2 + roll(k + 4) * 0.18);
      put(from, to, r, 22, k, { squash: 0.62 });
      // a second, smaller cloud grown into the first, so that none is round
      leaves.puff(add(to, [(roll(k + 40) - 0.5) * r * 1.4, -r * 0.35, (roll(k + 41) - 0.5) * r * 1.4]), r * 0.65, 14, k % 2 ? c1 : c0, form, e.n * 530 + k * 17, { size: 3.1, squash: 0.6, low: 0.5 });
    }
  else if (sort === 2) {
    // it weeps
    for (let k = 0; k < 7; k++) {
      const a = k * 0.9 + e.n;
      const [from, to] = round(top * (0.74 + roll(k) * 0.22), a, C * (0.55 + roll(k + 1) * 0.45), 5 + roll(k + 2) * 8);
      put(from, to, C * 0.24, Math.round(12 * thin), k, { squash: 0.5 });
      for (let q = 0; q < (e.young ? 5 : 11); q++) {
        const w = a + (q / 11 - 0.5) * 0.9;
        const d = C * (0.55 + roll(k + 1) * 0.45) + roll(q + k) * C * 0.2;
        for (let j = 0; j < 3; j++) leaves.put({ p: [from[0] + Math.sin(w) * d, to[1] - 2 - j * 4.6 - roll(q + j) * 2, from[2] + Math.cos(w) * d], r: 3.6 + roll(q * 3 + k) * 1.8, n: [Math.sin(w), 0.2, Math.cos(w)], up: [0, 1, 0], col: tone(j % 2 ? c0 : c1, 0.95 - j * 0.12), form: 1, seed: s + k * 40 + q * 4 + j, sway: 0.4 + j * 0.15 });
      }
    }
  } else if (sort === 3)
    // storeys, like a stair for birds
    for (let j = 0; j < 4; j++)
      for (let k = 0; k < 4; k++) put(...round(top * (0.52 + j * 0.15), k * 1.57 + j * 0.7 + e.n, C * (0.82 - j * 0.16) * (0.7 + roll(k + j) * 0.4), 2), C * (0.3 - j * 0.03), 15, k + j * 4, { squash: 0.2, low: 0.05 });
  else if (sort === 4)
    // a tall flame of leaves
    for (let k = 0; k < 11; k++) put(...round(top * (0.42 + (k / 11) * 0.56), k * 2.4 + e.n, C * (0.42 - (k / 11) * 0.22) * (0.8 + roll(k) * 0.4), 5), C * (0.27 - k * 0.011) * (0.7 + roll(k + 50) * 0.6), Math.round(15 * thin), k, { squash: 0.5 });
  else if (sort === 5)
    // long arms, all reaching one way
    for (let k = 0; k < 7; k++) put(...round(top * (0.55 + roll(k) * 0.4), e.n + (roll(k + 6) - 0.5) * 1.9 + (k > 4 ? Math.PI : 0), C * (k > 4 ? 0.5 : 0.8 + roll(k + 1) * 0.7), (roll(k + 2) - 0.3) * 16), C * (0.2 + roll(k + 4) * 0.15), 20, k, { squash: 0.5 });
  else if (sort === 6)
    // ragged: many small tufts in flower
    for (let k = 0; k < 14; k++) put(...round(top * (0.45 + roll(k) * 0.52), k * 2.4 + e.n, C * (0.25 + roll(k + 1) * 0.72), (roll(k + 2) - 0.2) * 14), C * 0.13 + 1.6, Math.round(9 * thin), k, { squash: 0.75, size: 2.9 });
  // a rosette of leaves as long as boats
  else
    // fronds as long as boats, each a bowed line of leaflets: arching up and out, then hanging at the tip
    for (let k = 0; k < (e.young ? 12 : 22); k++) {
      const a = k * 2.4 + e.n;
      const y = top - (k % 4) * 3.4;
      const m = elderMid(e, y);
      const long = C * (0.55 + roll(k) * 0.3);
      const steps = Math.max(3, Math.round(long / 3.2));
      for (let j = 1; j <= steps; j++) {
        const t = j / steps;
        const p: V3 = [m[0] + Math.sin(a) * long * t, y + long * (0.5 * t - 0.75 * t * t), m[2] + Math.cos(a) * long * t];
        leaves.put({ p, r: 2.6 + (1 - t) * 1.6, n: [Math.sin(a), 0.4 - t * 0.6, Math.cos(a)], up: [Math.sin(a) * (0.3 + t), 1 - t * 0.9, Math.cos(a) * (0.3 + t)], col: tone(k % 2 ? c0 : c1, 0.75 + roll(k + 9) * 0.35 - t * 0.1), form: 4, seed: s + k * 31 + j, sway: 0.3 + t * 0.3 });
      }
    }
  if (giant) {
    // It forks into great limbs, each a tree on its own, that lean out and up into the others' leaves.
    const many = 3 + (e.n % 3);
    for (let k = 0; k < many; k++) {
      const y0 = top * (0.56 + roll(k + 70) * 0.2);
      const a = (k / many) * TAU + e.n * 1.3 + (roll(k + 71) - 0.5) * 1.1;
      const out = C * (0.55 + roll(k + 72) * 0.5);
      const from = elderMid(e, y0);
      const to: V3 = [from[0] + Math.sin(a) * out, y0 + top * (0.12 + roll(k + 73) * 0.2), from[2] + Math.cos(a) * out];
      const elbow = add(lerp(from, to, 0.45), [Math.sin(a + 1.2) * out * 0.15, -out * 0.08, Math.cos(a + 1.2) * out * 0.15]);
      const line = curve([from, elbow, to], 4);
      const big = C * (0.28 + roll(k + 74) * 0.12);
      // it thins away inside its leaves, and forks there: seen from below, a limb that stopped at their edge looks sawn off
      const spray = (q: number, up: number): V3 => [to[0] + Math.sin(a + q) * big * 0.14, to[1] + big * up, to[2] + Math.cos(a + q) * big * 0.14];
      // (the ways of those who fly were worked out beforehand, round what stood here then: where one passes, nothing new grows)
      const flown = ROUTES.flatMap((f) => f.pts.filter((p) => far(p as V3, to) < big * 0.3 + 8).map((p) => ({ p: p as V3, r: 1.6 + (f.perches.some((q) => far(q as V3, p as V3) < 14) ? 1 : f.r) })));
      const clear = (at: V3) => [0.25, 0.5, 0.75, 1].every((q) => ((p) => !inTheWay(p, 1.2) && flown.every((f) => far(f.p, p) > f.r))(lerp(to, at, q)));
      const tip = [spray(0.25, 0.19), spray(-0.5, 0.22), spray(1, 0.25)].find(clear);
      const grown = tip && !FAULT.sawn ? [...line, ...curve([to, lerp(to, tip, 0.5), tip], 2).slice(1)] : line;
      const leafy = tip ? (line.length - 1) / (grown.length - 1) : 0.8;
      const end = e.r * 0.1;
      g.tube(
        grown,
        (t) => (FAULT.sawn ? mix(e.r * 0.42, end, t ** 0.8) : t <= leafy ? mix(e.r * 0.42, end, (t / leafy) ** 0.8) : mix(end, 0.12, (t - leafy) / (1 - leafy))) * (1 + 0.1 * Math.sin(t * 13 + k)),
        9,
        { kind: "bark", col: tone(bark, 0.92) },
      );
      for (const [j, at] of [spray(-1.2, 0.1), spray(1.6, 0.15)].entries()) if (clear(at)) twig(g, to, at, e.r * 0.08, 0.1, big * 0.05, e.n * 31 + k * 5 + j, 5, bark);
      leaves.puff(to, big, Math.round(150 * Math.max(1, big / 22) ** 2), k % 2 ? c0 : c1, form, e.n * 900 + k * 70, { size: 3.8, squash: 0.55, low: 0.45, second: bloom });
      // and on the way out, smaller clouds that hang
      for (let q = 0; q < 2; q++) {
        const m = line[Math.floor(line.length * (0.4 + q * 0.25))];
        leaves.puff(add(m, [(roll(k * 3 + q + 80) - 0.5) * 8, -2 - q * 3, (roll(k * 3 + q + 81) - 0.5) * 8]), C * 0.14 + 2, 16, tone(k % 2 ? c1 : c0, 0.9), q ? 1 : form, e.n * 950 + k * 40 + q, { size: 3.2, squash: 0.8, low: 0.6 });
      }
    }
    leaves.puff([head[0], top + 4, head[2]], C * 0.36, Math.round(130 * Math.max(1, C / 60) ** 2), c0, form, e.n * 700, { size: 3.8, squash: 0.6, second: bloom, low: 0.4 });
  } else {
    if (sort !== 7 && sort !== 0) leaves.puff([head[0], e.h + 6, head[2]], C * 0.34, Math.round(26 * thin), c0, form, e.n * 700, { size: 3.4, squash: 0.62, second: bloom, low: 0.3 });
  }
  // Its trunk goes on as limbs that carry the head, or into a neighbour, or up a strangler fig: never a stump.
  elderTop(g, leaves, e, { bark, c0, c1, form, bloom });
  // Many heads are draped: curtains of moss and vine fall from their edge, one side more than the other.
  if (sort !== 2 && roll(400) < 0.55) {
    const curtains = e.young ? 4 : 9;
    const side = roll(401) * TAU;
    for (let k = 0; k < curtains; k++) {
      const a = side + (roll(k + 402) - 0.5) * 3.4;
      const d = C * (0.4 + roll(k + 403) * 0.45);
      const m = elderMid(e, top * 0.82);
      const long = 3 + Math.floor(roll(k + 404) * (e.young ? 3 : 6));
      for (let j = 0; j < long; j++)
        leaves.put({ p: [m[0] + Math.sin(a) * d, top * 0.82 - j * 3.6 - roll(k + j) * 1.5, m[2] + Math.cos(a) * d], r: 2.6 + roll(k * 3 + j) * 1.4, n: [Math.sin(a), 0.1, Math.cos(a)], up: [0, 1, 0], col: tone(j % 2 ? c0 : GREENS[8], 0.8 - j * 0.04), form: 1, seed: s + 900 + k * 20 + j, sway: 0.5 });
    }
  }
  // What lives on it: ferns in the crooks, orchids, beards of moss.
  const guests = e.young ? 9 : 26;
  for (let k = 0; k < guests; k++) {
    const y = 6 + roll(k + 60) * (top - 8);
    const a = roll(k + 90) * TAU;
    const m = elderMid(e, y);
    const r = skin(a, y);
    const hang = roll(k + 120) < 0.4;
    leaves.put({ p: [m[0] + Math.sin(a) * r, y, m[2] + Math.cos(a) * r], r: 1.7 + roll(k + 150) * 2.1, n: [Math.sin(a), 0.4, Math.cos(a)], up: hang ? [Math.sin(a) * 0.3, 1, Math.cos(a) * 0.3] : [Math.sin(a), 0.7, Math.cos(a)], col: tone(GREENS[(e.n + k) % GREENS.length], 0.85), form: hang ? 1 : [3, 4, 5][k % 3], seed: s + k, sway: 0.25 });
  }
  if (!e.young)
    for (let k = 0; k < 4; k++) {
      const y = 12 + roll(k + 200) * (top - 20);
      const a = roll(k + 210) * TAU;
      const m = elderMid(e, y);
      const r = skin(a, y) - 0.4;
      const [cc, uu] = BRACKETS[(e.n + k) % BRACKETS.length];
      for (let q = 0; q < 3; q++) bracket(g, [m[0] + Math.sin(a + q * 0.16) * r, y - q * 1.5, m[2] + Math.cos(a + q * 0.16) * r], a + q * 0.16, 1.2 + roll(k * 3 + q) * 1.6, rgb(cc), rgb(uu), k + q);
    }
};
export const elders = (g: Grow, leaves: Leaves) => {
  for (const e of ELDERS) elder(g, leaves, e);
};
void unit;
void sub;
