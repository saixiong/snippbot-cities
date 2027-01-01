/**
 * Numbers that keep the towers from sliding back into columns (USER_DIRECTION_ROCKS, "how to judge it"): how far a
 * tower's width goes in and out along its height, how far each mass sits off the middle of the one below, how far its
 * plan is from a circle, and how alike neighbours' outlines are. The pictures decide; these only hold what they showed.
 */
import { cos, sin, TAU, type P3 } from "./base";
import { crownAt, home, place, rock, type Body } from "./stone";

/** Over the fog only: what is under it is never seen. */
const FOG = 0;
const meanR = (b: Body, y: number, n = 24) => {
  let m = 0;
  for (let j = 0; j < n; j++) m += rock(b, (j / n) * TAU, y) / n;
  return m;
};
const topOf = (b: Body) => Math.min(b.top, crownAt(b, 0, 1));
/** The widest mass at each of `n` heights from the fog to the top of the tower. */
export const widths = (bodies: Body[], n = 32): number[] => {
  const hi = Math.max(...bodies.map(topOf));
  return Array.from({ length: n }, (_, i) => {
    const y = FOG + 1 + ((hi - FOG - 2) * i) / (n - 1);
    let w = 0;
    for (const b of bodies) if (!b.aside && y >= b.lo && y <= topOf(b)) w = Math.max(w, meanR(b, y));
    return w;
  });
};
/**
 * How far the outline goes in and out: all the ups and downs of the width along the height, less a plain taper from
 * foot to top, as a share of the mean width. A column, a cone or a bottle with rings scores little.
 */
export const inOut = (bodies: Body[]) => {
  const w = widths(bodies);
  const mean = w.reduce((s, v) => s + v, 0) / w.length;
  let tv = 0;
  for (let i = 1; i < w.length; i++) tv += Math.abs(w[i] - w[i - 1]);
  return (tv - Math.abs(w[w.length - 1] - w[0])) / mean;
};
/** Widest over narrowest, over the fog. */
export const spread = (bodies: Body[]) => {
  const w = widths(bodies).filter((v) => v > 0);
  return Math.max(...w) / Math.min(...w);
};
/**
 * How far each mass that stands on another sits off the middle of the one below, as a share of the crown it stands on.
 * A tower that is one body has nothing standing on anything: 0.
 */
export const offsets = (bodies: Body[]): number[] => {
  const out: number[] = [];
  for (const b of bodies) {
    if (b.lo <= FOG) continue;
    const foot = place(b, [0, b.lo, 0]);
    // What it stands on: the body whose crown is nearest under its foot.
    let best: Body | null = null;
    let gap = Infinity;
    for (const o of bodies) {
      if (o === b) continue;
      const q = home(o, foot);
      const g = b.lo - crownAt(o, q.a, Math.min(1, q.r / rock(o, q.a, Math.min(o.top, crownAt(o, q.a, 1)))));
      if (g > -8 && g < gap && Math.hypot(o.x - foot[0], o.z - foot[2]) < meanR(o, topOf(o)) * 1.4) [best, gap] = [o, g];
    }
    if (!best) continue;
    const mid = place(best, [0, topOf(best), 0]);
    out.push(Math.hypot(foot[0] - mid[0], foot[2] - mid[2]) / Math.max(1, meanR(best, topOf(best))));
  }
  return out;
};
/**
 * How far the plan is from a circle, at a few heights of each mass over the fog: 1 less the plan's area over that of
 * the circle round its farthest point. A circle is 0, a square 0.36, a long oval more.
 */
export const outOfRound = (bodies: Body[]) => {
  const all: number[] = [];
  for (const b of bodies)
    for (const t of [0.3, 0.55, 0.8]) {
      const y = Math.max(b.lo, FOG) + t * (topOf(b) - Math.max(b.lo, FOG));
      if (y <= FOG) continue;
      let [area, most] = [0, 0];
      for (let j = 0; j < 72; j++) {
        const r = rock(b, (j / 72) * TAU, y);
        area += (r * r) / 72;
        most = Math.max(most, r);
      }
      all.push(1 - area / (most * most));
    }
  return all.reduce((s, v) => s + v, 0) / all.length;
};
/**
 * How broken the plan is: how far the surface goes in and out of its own smooth line round the tower (an average over
 * a sixth of a turn), as a share of its radius. A circle and a smooth oval or star score almost nothing; flat faces
 * with corners, lumps and notches score.
 */
export const broken = (bodies: Body[]) => {
  const all: number[] = [];
  const n = 72;
  for (const b of bodies)
    for (const t of [0.3, 0.55, 0.8]) {
      const y = Math.max(b.lo, FOG) + t * (topOf(b) - Math.max(b.lo, FOG));
      if (y <= FOG) continue;
      const r = Array.from({ length: n }, (_, j) => rock(b, (j / n) * TAU, y));
      const mean = r.reduce((s, v) => s + v, 0) / n;
      let off = 0;
      for (let j = 0; j < n; j++) {
        let m = 0;
        for (let k = -6; k <= 6; k++) m += r[(j + k + n) % n] / 13;
        off += Math.abs(r[j] - m) / n;
      }
      all.push(off / mean);
    }
  return all.reduce((s, v) => s + v, 0) / all.length;
};
/**
 * How alike the plan is to itself up the tower: the shape of the plan (radius round the tower over its mean) at pairs
 * of heights a fifth of the tower apart, compared; 1 is the same plan all the way up, as in a column with rings.
 */
export const samePlan = (bodies: Body[]) => {
  const hi = Math.max(...bodies.map(topOf));
  const n = 48;
  const plan = (y: number) => {
    // The broadest mass at that height is the one seen.
    let best: Body | null = null;
    let w = 0;
    for (const b of bodies) if (y >= b.lo && y <= topOf(b) && meanR(b, y) > w) [best, w] = [b, meanR(b, y)];
    if (!best) return null;
    const b = best;
    const r = Array.from({ length: n }, (_, j) => rock(b, (j / n) * TAU, y));
    const m = r.reduce((s, v) => s + v, 0) / n;
    return r.map((v) => v / m);
  };
  const out: number[] = [];
  for (let t = 0.05; t + 0.2 <= 0.98; t += 0.1) {
    const [p, q] = [plan(FOG + t * (hi - FOG)), plan(FOG + (t + 0.2) * (hi - FOG))];
    if (p && q) out.push(1 - p.reduce((s, v, i) => s + Math.abs(v - q[i]), 0) / n);
  }
  return out.reduce((s, v) => s + v, 0) / out.length;
};
/**
 * The outline of a tower seen from the side `view` (radians round from +z): at each height over the fog, how far it
 * reaches to the left and to the right, across the line of sight. `step` is the height of one row.
 */
const OUTLINES = new WeakMap<Body[], Map<string, { y: number; l: number; r: number }[]>>();
export const outline = (bodies: Body[], view: number, step = 0.5) => {
  const key = `${view} ${step}`;
  let seen = OUTLINES.get(bodies);
  if (!seen) OUTLINES.set(bodies, (seen = new Map()));
  const was = seen.get(key);
  if (was) return was;
  const rows = drawOutline(bodies, view, step);
  seen.set(key, rows);
  return rows;
};
const drawOutline = (bodies: Body[], view: number, step: number) => {
  const side: P3 = [cos(view), 0, -sin(view)];
  const hi = Math.max(...bodies.map((b) => b.top + b.r * 0.5));
  const n = Math.ceil(hi / step) + 1;
  const left = new Array<number>(n).fill(Infinity);
  const right = new Array<number>(n).fill(-Infinity);
  for (const b of bodies)
    for (let y = Math.max(b.lo, -6); y <= b.top; y += step * 0.5)
      for (let j = 0; j < 72; j++) {
        const a = (j / 72) * TAU;
        const r = rock(b, a, Math.min(y, topOf(b)));
        const p = place(b, [sin(a) * r, Math.min(y, topOf(b)), cos(a) * r]);
        const i = Math.round(p[1] / step);
        if (i < 1 || i >= n) continue;
        const s = p[0] * side[0] + p[2] * side[2];
        if (s < left[i]) left[i] = s;
        if (s > right[i]) right[i] = s;
      }
  const rows: { y: number; l: number; r: number }[] = [];
  for (let i = 1; i < n; i++) if (Number.isFinite(left[i])) rows.push({ y: i * step, l: left[i], r: right[i] });
  return rows;
};
/**
 * How unlike its left and right sides are, seen from `view`: how far the middle of the outline wanders from its usual
 * place, over the mean width. A tower turned on a lathe, however wavy, scores 0, even if it stands off its axis.
 */
export const lopsided = (bodies: Body[], view: number) => {
  const rows = outline(bodies, view, 1);
  const mids = rows.map((q) => (q.l + q.r) / 2).sort((a, b) => a - b);
  const med = mids[Math.floor(mids.length / 2)];
  const w = rows.reduce((s, q) => s + (q.r - q.l), 0) / rows.length;
  return rows.reduce((s, q) => s + Math.abs((q.l + q.r) / 2 - med), 0) / rows.length / w;
};
/**
 * How much the left edge of the outline mirrors the right, seen from `view`: the small ups and downs of each edge
 * (each less its own line smoothed over 16 units), and how alike they are as mirror images, from 1 (turned on a lathe)
 * down to 0 (unrelated) and below.
 */
export const mirrored = (bodies: Body[], view: number, over = 16) => {
  const rows = outline(bodies, view, 0.5);
  const hp = (e: number[]) =>
    e.map((v, i) => {
      let [s, c] = [0, 0];
      for (let k = Math.max(0, i - over); k <= Math.min(e.length - 1, i + over); k++) (s += e[k]), c++;
      // Clipped, so that the big step where one mass sits on another (the same on both sides, as in the pictures)
      // doesn't decide it: the ledges, faces and breaks do.
      return Math.max(-1.5, Math.min(1.5, v - s / c));
    });
  const [r, l] = [hp(rows.map((q) => q.r)), hp(rows.map((q) => -q.l))];
  let [rl, rr, ll] = [0, 0, 0];
  for (let i = 0; i < r.length; i++) (rl += r[i] * l[i]), (rr += r[i] * r[i]), (ll += l[i] * l[i]);
  return rl / Math.sqrt(rr * ll || 1);
};
/**
 * Corners in the outline and how its ledges go: per 100 units of height, how many sharp steps the right-hand edge
 * makes (more than 0.6 units in half a unit of height), and how uneven the ledges are in spacing and in depth (the
 * spread of each over its mean). Ledges are what stands out of the outline's own smooth line by more than half a unit.
 */
export const corners = (bodies: Body[], view: number) => {
  const rows = outline(bodies, view, 0.5);
  const e = rows.map((q) => q.r);
  let sharp = 0;
  for (let i = 1; i < e.length; i++) if (Math.abs(e[i] - e[i - 1]) > 0.6) sharp++;
  const smoothE = e.map((_, i) => {
    let [s, c] = [0, 0];
    for (let k = Math.max(0, i - 12); k <= Math.min(e.length - 1, i + 12); k++) (s += e[k]), c++;
    return s / c;
  });
  const peaks: { y: number; deep: number }[] = [];
  for (let i = 1; i < e.length - 1; i++) {
    const out = e[i] - smoothE[i];
    if (out > 0.5 && e[i] >= e[i - 1] && e[i] >= e[i + 1] && (!peaks.length || rows[i].y - peaks[peaks.length - 1].y > 1.5)) peaks.push({ y: rows[i].y, deep: out });
  }
  const spread = (v: number[]) => {
    if (v.length < 2) return 0;
    const m = v.reduce((s, x) => s + x, 0) / v.length;
    return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / v.length) / m;
  };
  const gaps = peaks.slice(1).map((p, i) => p.y - peaks[i].y);
  const high = rows.length ? rows[rows.length - 1].y - rows[0].y : 1;
  return { sharp: (sharp / high) * 100, ledges: peaks.length, spacing: spread(gaps), depth: spread(peaks.map((p) => p.deep)) };
};
/**
 * Flat faces: the share of the way round each mass (at two heights over the fog) that runs straight, where three
 * points in a row bend by less than three degrees. Round, lobed and wavy plans run straight almost nowhere.
 */
export const flatFaces = (bodies: Body[]) => {
  let [flat, all] = [0, 0];
  const n = 144;
  for (const b of bodies)
    for (const t of [0.35, 0.7]) {
      const y = Math.max(b.lo, FOG) + t * (topOf(b) - Math.max(b.lo, FOG));
      if (y <= FOG + 1) continue;
      const p = Array.from({ length: n }, (_, j) => {
        const a = (j / n) * TAU;
        const r = rock(b, a, y);
        return [sin(a) * r, cos(a) * r];
      });
      for (let j = 0; j < n; j++) {
        const [a, c, e] = [p[(j + n - 1) % n], p[j], p[(j + 1) % n]];
        const t1 = Math.atan2(c[1] - a[1], c[0] - a[0]);
        const t2 = Math.atan2(e[1] - c[1], e[0] - c[0]);
        const turn = Math.abs(((t2 - t1 + Math.PI * 3) % TAU) - Math.PI);
        if (turn < (3 * Math.PI) / 180) flat++;
        all++;
      }
    }
  return flat / Math.max(1, all);
};
/** How alike two outlines are, from 1 (the same, scaled) down: widths at the same share of height, each over its mean. */
export const likeness = (a: Body[], b: Body[]) => {
  const norm = (w: number[]) => {
    const m = w.reduce((s, v) => s + v, 0) / w.length;
    return w.map((v) => v / m);
  };
  const [p, q] = [norm(widths(a)), norm(widths(b))];
  return 1 - p.reduce((s, v, i) => s + Math.abs(v - q[i]), 0) / p.length;
};
