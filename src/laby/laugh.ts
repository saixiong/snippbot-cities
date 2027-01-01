/**
 * The Long Laugh: the slide that circles the Tree nine times, from its pumps at the dusk arm's station down to the Still
 * Heart. A trough grown like a cap's rim, held to Anwe by brackets of her own bark every few steps. It keeps out of
 * every bough and limb, Elder, cap, home and street: where one is in the way it swings further out or closer in.
 *
 * `LAUGH` is its middle line (where a rider sits) and its width, for the ride and the sliders of the life lane.
 */
import { far, flat, mix, polar, smooth, TAU, type V3 } from "./base";
import { BOUGHS, girth, HEART, LIMBS, trunkAt } from "./plan";
import { STATION } from "./glim";
import { clearOf } from "./net";
import { inTheWay } from "./street";
import { HOMES } from "./homes";
import { blend, type Grow, rgb, tone } from "./mesh";
import BAKED from "./laugh-line.json";

const TURNS = 9;
// dense enough that what lies between two points is never wider than the slide is kept from it
const STEPS = TURNS * 120;
const WIDE = 2.4;
/** What is in the slide's way at a point: an Elder or cap, a bough or limb, a home, or a street's headroom. */
export const laughBlocked = (p: V3, r = WIDE / 2 + 0.6) => {
  if (clearOf([p], r * 2, ["anwe"]) < 0) return "an Elder or cap";
  for (const b of [...BOUGHS, ...LIMBS])
    for (let i = 0; i < b.pts.length; i += 2) {
      const q = b.pts[i];
      if (Math.abs(q[1] - p[1]) > 30) continue;
      const h = b.half(i / b.pts.length);
      if (far([q[0], q[1] - h * 0.6, q[2]], p) < h * 1.05 + r) return "a bough or limb";
      // and a rider's head, a little over the trough, clear of the wood as the life lane's eye check asks
      if (far([q[0], q[1] - h * 0.9, q[2]], [p[0], p[1] + 1.4, p[2]]) < h * 1.02 + 0.6) return "a bough or limb";
    }
  for (const h of HOMES) if (flat(h.p, p) < h.r + r && p[1] > h.p[1] - 1.5 && p[1] < h.p[1] + h.h + 1) return "a home";
  // the stations' halls, shells and arches, up to the tops of what stands on their floors (the slide went through the
  // Turning Stage's shell and the Seed House's pod: FINISH 7g); its own station is where it starts
  for (const st of Object.values(STATION))
    if (st.id !== "laugh" && flat(st.p, p) < st.r * (st.id === "laddering" ? 1.25 : 0.95) + r && p[1] > st.p[1] - 2 && p[1] < st.p[1] + 17) return "a station";
  if (inTheWay(p, 0.6) || inTheWay([p[0], p[1] + 1.5, p[2]], 0.2)) return "a street";
  return null;
};
/** Points across the trough at a point of its line: where riders sit, from its inner lip to its outer one. */
export const across = (p: V3, d?: readonly number[]): V3[] => {
  // square to the way it runs (d, from one point to the next), else out from the trunk
  const [sx, sz] = d ? [d[2], -d[0]] : [p[0], p[2]];
  const l = Math.hypot(sx, sz) || 1;
  return [-1.2, -0.6, -0.3, 0.3, 0.6, 1.2].map((k): V3 => [p[0] + (sx / l) * k, p[1] + Math.abs(k) * 0.1, p[2] + (sz / l) * k]);
};
/** The same line in steps of half a unit, each with the way it runs there. */
export const fineDir = (pts: readonly V3[]) => {
  const out: [V3, number[]][] = [];
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]];
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const n = Math.max(1, Math.ceil(far(a, b) / 0.5));
    for (let k = 0; k < n; k++) out.push([[mix(a[0], b[0], k / n), mix(a[1], b[1], k / n), mix(a[2], b[2], k / n)], d]);
  }
  return out;
};
/** The line a plain spiral at one distance from the bark would take (what the page drew before): a check's fault. */
export const plainLaugh = (out = 19): V3[] => {
  const s = STATION.laugh;
  const [top, bottom] = [s?.y ?? 232, HEART.y + 2];
  return Array.from({ length: STEPS + 1 }, (_, i) => {
    const t = i / STEPS;
    const turn = (s?.turn ?? 0) - t * TURNS * TAU;
    const y = mix(top, bottom, t);
    return polar(turn, girth(y, turn) + out, y);
  });
};
/** The same line in steps of half a unit, to ask what lies between its points. */
export const fine = (pts: readonly V3[]) => {
  const out: V3[] = [];
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]];
    const n = Math.max(1, Math.ceil(far(a, b) / 0.5));
    for (let k = 0; k < n; k++) out.push([mix(a[0], b[0], k / n), mix(a[1], b[1], k / n), mix(a[2], b[2], k / n)]);
  }
  out.push(pts[pts.length - 1]);
  return out;
};
/**
 * Finds the line (slow: some seconds). The city reads the line baked from it (laugh-line.json, by dev/laby-laugh-bake.ts);
 * a check asks that the baked line is still free, so a changed city shows when it must be baked again.
 */
export const planLaugh = () => {
  const s = STATION.laugh;
  const [top, bottom] = [s?.y ?? 232, HEART.y + 2];
  const start = s?.turn ?? 0;
  const turnAt = (i: number) => start - (i / STEPS) * TURNS * TAU;
  const at = (i: number, out: number, y: number): V3 => polar(turnAt(i), girth(y, turnAt(i)) + out, y);
  const planned = Array.from({ length: STEPS + 1 }, (_, i) => mix(top, bottom, i / STEPS));
  // 1. Which distances from the bark are free at each step, on the planned slope
  const LO = 11;
  const HI = 40;
  // a step is free if the whole width of the trough is: its middle and both lips (which lie out and in from the bark)
  const wideBlocked = (i: number, o: number, y: number) => laughBlocked(at(i, o, y)) || laughBlocked(at(i, o - WIDE / 2, y), 0.5) || laughBlocked(at(i, o + WIDE / 2, y), 0.5);
  const free = planned.map((y, i) => Array.from({ length: HI - LO + 1 }, (_, k) => !wideBlocked(i, LO + k, y)));
  // 2. The way through them that is blocked least, keeps near 19 and swings at most one unit a step (dynamic programming)
  const W = HI - LO + 1;
  let cost = free[0].map((f, k) => (f ? 0 : 10) + 0.01 * Math.abs(LO + k - 19));
  const from: number[][] = [];
  for (let i = 1; i <= STEPS; i++) {
    const next: number[] = [];
    const back: number[] = [];
    for (let k = 0; k < W; k++) {
      let best = Infinity;
      let arg = k;
      for (const d of [-1, 0, 1]) {
        const q = k + d;
        if (q < 0 || q >= W) continue;
        const c = cost[q] + Math.abs(d) * 0.05;
        if (c < best) (best = c), (arg = q);
      }
      next.push(best + (free[i][k] ? 0 : 10) + 0.01 * Math.abs(LO + k - 19));
      back.push(arg);
    }
    cost = next;
    from.push(back);
  }
  let k = cost.indexOf(Math.min(...cost));
  const raw: number[] = new Array(STEPS + 1);
  for (let i = STEPS; i >= 0; i--) {
    raw[i] = LO + k;
    if (i) k = from[i - 1][k];
  }
  // 3. Where something stands across the whole way round (a bough, a street), the slide drops under it
  const ys = planned.map((y, i) => {
    if (free[i][raw[i] - LO]) return y;
    for (let dy = 1; dy <= 34; dy++) if (!wideBlocked(i, raw[i], y - dy)) return y - dy;
    return y;
  });
  // 4. downhill all the way: it stays low after a drop until its slope catches up, and a drop begins early enough
  //    that it is never steeper than 0.6. Where that moved it into something, it swings out or in, or drops more;
  //    a few rounds until nothing is in its way.
  for (let round = 0; round < 60; round++) {
    for (let i = 1; i <= STEPS; i++) ys[i] = Math.min(ys[i], ys[i - 1]);
    for (let i = STEPS - 1; i >= 0; i--) {
      const [a, b] = [at(i, raw[i], ys[i]), at(i + 1, raw[i + 1], ys[i + 1])];
      ys[i] = Math.min(ys[i], ys[i + 1] + Math.hypot(a[0] - b[0], a[2] - b[2]) * 0.6);
    }
    let left = 0;
    // a step is in the way if its point is, or anything on the stretch from the step before
    const between = (i: number, o: number, y: number) => {
      if (wideBlocked(i, o, y)) return true;
      if (!i) return false;
      const [a, b] = [at(i - 1, raw[i - 1], ys[i - 1]), at(i, o, y)];
      return fineDir([a, b]).some(([p, d]) => laughBlocked(p) || across(p, d).some((q) => laughBlocked(q, 0.5)));
    };
    for (let i = 0; i <= STEPS; i++) {
      if (!between(i, raw[i], ys[i])) continue;
      left++;
      const swing = [1, -1, 2, -2].map((d) => raw[i] + d).find((o) => o >= LO && o <= HI && !between(i, o, ys[i]));
      // or the stretch round it swings together, easing in and out over a few steps
      const wide = swing === undefined
        ? [3, -3, 5, -5, 7, -7, 10, -10, 13, -13].find((d) => [-3, -2, -1, 0, 1, 2, 3].every((k) => {
            const j = i + k;
            if (j < 0 || j > STEPS) return true;
            const o = raw[j] + Math.round(d * (1 - Math.abs(k) / 4));
            return o >= LO && o <= HI && !wideBlocked(j, o, ys[j]);
          }))
        : undefined;
      if (swing !== undefined) raw[i] = swing;
      else if (wide !== undefined) for (let k = -3; k <= 3; k++) {
        const j = i + k;
        if (j >= 0 && j <= STEPS) raw[j] += Math.round(wide * (1 - Math.abs(k) / 4));
      }
      else {
        // over it if the step before is high enough (never uphill), else under it
        const up = Array.from({ length: 16 }, (_, k) => Math.min(i ? ys[i - 1] : top, ys[i] + k + 1)).find((y) => !between(i, raw[i], y));
        if (up !== undefined) ys[i] = up;
        else for (let dy = 1; dy <= 24; dy++) if (!between(i, raw[i], ys[i] - dy)) {
          ys[i] -= dy;
          break;
        }
      }
    }
    if (!left) break;
    if (round === 59) (globalThis as { laughLeft?: number }).laughLeft = left;
  }
  // 5. eased: each step moves towards the mean of its neighbours wherever that keeps it and its stretches free
  const outs = [...raw];
  const clear = (i: number, o: number) => {
    const p = at(i, o, ys[i]);
    if (wideBlocked(i, o, ys[i])) return false;
    // never steeper than the slope allows
    for (const j of [i - 1, i + 1]) {
      if (j < 0 || j > STEPS) continue;
      const q = at(j, outs[j], ys[j]);
      if (Math.abs(q[1] - p[1]) > Math.hypot(q[0] - p[0], q[2] - p[2]) * 0.66) return false;
    }
    for (const j of [i - 1, i + 1]) if (j >= 0 && j <= STEPS && fineDir([p, at(j, outs[j], ys[j])]).some(([q, d]) => laughBlocked(q) || across(q, d).some((x) => laughBlocked(x, 0.5)))) return false;
    return true;
  };
  for (let pass = 0; pass < 6; pass++)
    for (let i = 1; i < STEPS; i++) {
      let m = 0;
      let n = 0;
      for (let k = -6; k <= 6; k++) {
        const j = Math.max(0, Math.min(STEPS, i + k));
        m += outs[j];
        n++;
      }
      const o = m / n;
      if (Math.abs(o - outs[i]) > 0.05 && clear(i, o)) outs[i] = o;
    }
  const pts = outs.map((o, i) => at(i, o, ys[i]));
  return { pts, wide: WIDE, outs };
};
export const LAUGH: { pts: V3[]; wide: number; outs: number[] } = { pts: BAKED.pts as V3[], wide: WIDE, outs: BAKED.outs };

const COLS = ["#e8a55a", "#d96a4a", "#f2c36b"].map(rgb);
/**
 * The deepest the drawn bark goes round a point: its sheet has points about 0.03 of a turn and 2.2 high apart over
 * folds and hollows several deep, so between them it lies below trunkAt of the point itself (a root 1.5 inside that
 * still stood 1.6 out of the bark there).
 */
export const barkBelow = (turn: number, y: number) => {
  let m = Infinity;
  for (const a of [-0.06, -0.03, 0, 0.03, 0.06]) for (const b of [-2.4, -1.2, 0, 1.2, 2.4]) m = Math.min(m, trunkAt(turn + a, y + b));
  return m;
};
/**
 * How thick a bracket is from the trunk (0) to the trough (1): it swells where it grows out of the bark, as a root does,
 * and narrows to a tip. Of even thickness, the pale pole met the dark bark in a hard slanted line that read as a cut
 * (audit #42).
 */
export const BRACKET_R = (t: number, out = 0) => mix(1.1, 0.12, t ** 1.4) + 1.2 * (1 - smooth(out, out + 0.18, t));
/** and its colour: Anwe's own dark bark where it leaves the trunk (at `out`), paling outwards */
const BRACKET_COL = (v: number, out = 0) => tone(blend(rgb("#4c463c"), rgb("#a8a294"), smooth(out + 0.02, out + 0.24, v)), 0.85);
/**
 * The brackets of Anwe's bark under the trough, every few steps: each grows out of the bark as drawn (below the deepest
 * bark round it, barkBelow: they began at the outer hull, girth, up to 4.7 outside the folds, and their thick ends hung in the
 * air before the trunk) and narrows to a tip inside the trough's shell (its end, as thick as it was, stood out below
 * the shell as a slanted flat face). Both were audit #42.
 */
export const laughBrackets = () => {
  const pts = LAUGH.pts;
  const out: { line: V3[]; r: (t: number) => number; col: (t: number) => [number, number, number]; leaves: number }[] = [];
  for (let i = 4; i < pts.length - 1; i += 9) {
    const p = pts[i];
    const turn = Math.atan2(p[0], p[2]) + 0.04;
    const y = p[1] - 5;
    const from = polar(turn, barkBelow(turn, y) - BRACKET_R(0) - 0.6, y);
    const mid: V3 = [(from[0] + p[0]) / 2, p[1] - 3.2, (from[2] + p[2]) / 2];
    const line: V3[] = [from, mid, [p[0], p[1] - 0.72, p[2]]];
    // where its middle line leaves the bark as drawn: it stays swollen up to there and a little beyond
    const at = (t: number) => {
      const [a, b, k] = t < 0.5 ? [line[0], line[1], t * 2] : [line[1], line[2], t * 2 - 1];
      return a.map((x, j) => x + (b[j] - x) * k);
    };
    let leaves = 0;
    for (let t = 0; t <= 1; t += 0.01) {
      const [x, yy, z] = at(t);
      if (Math.hypot(x, z) > trunkAt(Math.atan2(x, z), yy)) break;
      leaves = t;
    }
    // drawn along 25 points, not 3: a tube has rings only at its points, and the swelling and the bark's dark where it
    // leaves the trunk lie between them
    const dense = Array.from({ length: 25 }, (_, j) => at(j / 24) as V3);
    out.push({ line: dense, r: (t: number) => BRACKET_R(t, leaves), col: (t: number) => BRACKET_COL(t, leaves), leaves });
  }
  return out;
};
export const laugh = (g: Grow) => {
  const { pts } = LAUGH;
  const n = pts.length - 1;
  // The trough: half a pipe, open above. Seen from the side a single sheet was a flat tape, and where it turned away it
  // ended like a sawn bough (FINISH 7g). So it has a body: a darker, polished trough inside, a paler shell outside a
  // hand's breadth below it, and a round rim along both lips, so that one sees it is ridden in.
  const sides = (i: number): V3 => {
    const q = pts[Math.min(n, i + 1)];
    const r = pts[Math.max(0, i - 1)];
    const d = [q[0] - r[0], 0, q[2] - r[2]];
    const l = Math.hypot(d[0], d[2]) || 1;
    return [d[2] / l, 0, -d[0] / l];
  };
  const pipe = (k: number, deep: number, lift: number) => (u: number, v: number): V3 => {
    const i = Math.round(v * n);
    const p = pts[i];
    const side = sides(i);
    const a = Math.PI + u * Math.PI;
    return [p[0] + side[0] * -Math.cos(a) * k, p[1] + Math.sin(a) * deep + lift, p[2] + side[2] * -Math.cos(a) * k];
  };
  const turnCol = (v: number) => COLS[Math.floor(v * TURNS) % COLS.length];
  g.sheet(7, n, pipe(WIDE / 2, 0.9, 0.35), { kind: "cap", both: true, col: (u, v) => tone(turnCol(v), 0.62 + 0.12 * Math.sin(u * Math.PI)) });
  g.sheet(7, n, pipe(WIDE / 2 + 0.2, 1.15, 0.3), { kind: "cap", col: (_, v) => tone(turnCol(v), 1.02) });
  for (const sd of [-1, 1]) {
    const lip = pts.map((p, i): V3 => {
      const side = sides(i);
      return [p[0] + side[0] * sd * (WIDE / 2 + 0.1), p[1] + 0.38, p[2] + side[2] * sd * (WIDE / 2 + 0.1)];
    });
    g.tube(lip, 0.2, 6, { kind: "cap", col: (_, v) => tone(turnCol(v), 1.12) }, { every: 2 });
  }
  // bound in hoops of green vine every few steps, lip to lip under the shell: no bough looks like that from below
  const hoop = pipe(WIDE / 2 + 0.3, 1.27, 0.3);
  for (let i = 1; i < n; i += 2) g.tube(Array.from({ length: 9 }, (_, k) => hoop(k / 8, i / n)), 0.11, 5, { kind: "wood", col: rgb("#5d7838") });
  // brackets of Anwe's bark under it, every few steps, from the trunk out to its underside
  for (const b of laughBrackets()) g.tube(b.line, b.r, 7, { kind: "anwe", col: (_, v) => b.col(v) });
  void far;
};
