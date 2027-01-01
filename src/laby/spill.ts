/**
 * The Spill: three pools on the top of its cap, each lower than the one before, joined by two slides. The cap itself is
 * grown to it: a ledge round each pool, and a bed under each slide, so that nothing hangs over the skin or lies in it.
 *
 * Everything is told from the cap's middle, in its own measure (y over the cap's foot). The skin (`capTop` in net.ts),
 * the drawing (places.ts), the water (glim.ts) and those who play there (life/sites.ts) all read these numbers.
 */
import { clamp, far, mix, smooth, type V3 } from "./base";
import { GREAT_CAPS } from "./plan";

export const SPILL = GREAT_CAPS.find((c) => c.form === "steps")!;
/** How far the bottom lies under the water: to a child's hips. */
export const DEEP = 0.3;
/** How high the rolled lip stands over the ledge, and how far under it the water is. */
export const LIP = 0.16;
/** From here outwards the cap is as it was: its street runs round at 0.9 of its rim. */
export const SPILL_ENDS = 19.9;
export interface Pool {
  x: number;
  z: number;
  r: number;
  /** its water, over the cap's foot */
  y: number;
}
const basin = (d: number, turn: number, r: number, y: number): Pool => ({ x: Math.sin(turn) * d, z: Math.cos(turn) * d, r, y });
/** The first takes Tumble's clear water; into the second falls what Barter lets go over it. */
export const POOLS: readonly Pool[] = [basin(6.5, 1.22, 4.6, 8.4), basin(12.4, 2.75, 4.5, 5.6), basin(12.8, -1.6, 4.8, 3.9)];
/** What Barter's glim falls through on its way to the cap below: a hole in the crown, with a lip of its own. */
export const HOLE: Pool = { ...basin(2.5, -2.73, 1, 0), y: 7.9 };
/** The clear water's runs down the slides, by their names in glim.ts. */
export const SLIDE_RUN = /^w-spill-top\d>/;
/** Half a slide's width between its lips. */
export const SLIDE_HALF = 0.78;
const bent = (a: V3, m: V3, b: V3, n = 28): V3[] =>
  Array.from({ length: n + 1 }, (_, i): V3 => {
    const t = i / n;
    const s = 1 - t;
    // flat where one sits down and where one lands, steepest in the middle
    const e = mix(t, smooth(0, 1, t), 0.55);
    return [s * s * a[0] + 2 * s * t * m[0] + t * t * b[0], mix(a[1], b[1], e), s * s * a[2] + 2 * s * t * m[2] + t * t * b[2]];
  });
const edge = (p: Pool, to: [number, number], off: number, y: number): V3 => {
  const l = Math.hypot(...to);
  return [p.x + (to[0] / l) * (p.r + off), y, p.z + (to[1] / l) * (p.r + off)];
};
const [ONE, TWO, THREE] = POOLS;
/** Where one sits in them: from the lip of a pool, in a bend round the cap, to a little over the water of the next. */
export const SLIDES: readonly V3[][] = [
  bent(edge(ONE, [1, -0.3], -0.1, ONE.y + 0.02), [14.4, 0, -5.2], edge(TWO, [0.75, 0.66], -0.9, TWO.y + 0.2)),
  bent(edge(TWO, [-0.85, -0.2], -0.1, TWO.y + 0.02), [-7.4, 0, -14.2], edge(THREE, [0.5, -0.85], -0.9, THREE.y + 0.2)),
];
/** How far a point is from a slide's middle line, and how high the slide is there. */
export const slideNear = (line: readonly V3[], x: number, z: number): [number, number] => {
  let [best, y] = [Infinity, 0];
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]];
    const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
    const t = clamp(((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1));
    const d = Math.hypot(a[0] + dx * t - x, a[2] + dz * t - z);
    if (d < best) [best, y] = [d, mix(a[1], b[1], t)];
  }
  return [best, y];
};
/** How far round a pool the cap slopes from its ledge back to the dome: long towards the crown, where one climbs. */
const BANK = 4.3;
/** The top of the cap at a point, over its foot, grown from the dome it would be. */
export const spillTop = (x: number, z: number, dome: number) => {
  const mid = Math.hypot(x, z);
  if (mid >= SPILL_ENDS) return dome;
  // each ledge pulls the dome to its own height, the nearer the more; between two of them it is a slope
  let [sum, all] = [dome, 1];
  let [wet, dry] = [0, 1];
  for (const p of POOLS) {
    const d = Math.hypot(x - p.x, z - p.z);
    const at = Math.hypot(p.x, p.z);
    const out = Math.min(BANK, SPILL_ENDS - at - p.r - 0.6);
    const inwards = d > 0.01 ? 0.5 - (0.5 * ((x - p.x) * p.x + (z - p.z) * p.z)) / (d * at) : 1;
    const w = 1 - smooth(p.r + 0.6, p.r + 0.6 + mix(out, BANK, smooth(0, 1, inwards)), d);
    const pull = w / (1.0001 - w);
    sum += p.y * pull;
    all += pull;
    wet = Math.max(wet, 1 - smooth(p.r - 0.7, p.r - 0.1, d));
    dry = Math.min(dry, smooth(p.r - 0.6, p.r, d));
  }
  let y = sum / all;
  for (const line of SLIDES) {
    const [d, at] = slideNear(line, x, z);
    if (d < 2.6) y = mix(y, at - 0.35, (1 - smooth(1.05, 2.6, d)) * dry);
  }
  return y - DEEP * wet;
};

// ── those who go round: down both slides, and up over the crown again ──
type Doing = "slide" | "walk" | "play";
interface Leg {
  pts: V3[];
  act: Doing;
  /** units a second */
  pace: number;
}
const straight = (a: V3, b: V3, y: number | null): V3[] => {
  const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.5));
  return Array.from({ length: n + 1 }, (_, i): V3 => {
    const [x, z] = [mix(a[0], b[0], i / n), mix(a[2], b[2], i / n)];
    // on the cap as it is grown, where no height is given
    return [x, y ?? spillTop(x, z, domeAt(x, z)), z];
  });
};
const domeAt = (x: number, z: number) => SPILL.dome * (1 - Math.min(1, Math.hypot(x, z) / SPILL.r) ** 2 * 0.9);
const ends = (l: readonly V3[]) => [l[0], l[l.length - 1]] as const;
const [[a0, a1], [b0, b1]] = [ends(SLIDES[0]), ends(SLIDES[1])];
const CROWN: V3 = [-3.4, 0, 2.4];
const LEGS: Leg[] = [
  { pts: [...SLIDES[0]], act: "slide", pace: 3.1 },
  { pts: straight(a1, b0, null), act: "walk", pace: 0.85 },
  { pts: [...SLIDES[1]], act: "slide", pace: 3.1 },
  // out of the last pool, up its bank by the treads, over the crown beside the hole, and through the first pool
  { pts: [...straight(b1, CROWN, null), ...straight(CROWN, a0, null).slice(1)], act: "walk", pace: 1.15 },
];
/** Where the bank is too steep for bare feet: a tread every so often, along the way up. */
export const TREADS: readonly V3[] = (() => {
  const up = LEGS[3].pts;
  const out: V3[] = [];
  for (let i = 1; i < up.length - 1; i++) {
    const rise = (up[i + 1][1] - up[i - 1][1]) / (Math.hypot(up[i + 1][0] - up[i - 1][0], up[i + 1][2] - up[i - 1][2]) || 1);
    if (rise > 0.22 && POOLS.every((p) => Math.hypot(up[i][0] - p.x, up[i][2] - p.z) > p.r + 0.4)) out.push(up[i]);
  }
  return out;
})();
const long = (l: readonly V3[]) => l.reduce((s, p, i) => s + (i ? far(p, l[i - 1]) : 0), 0);
/** a breath at the top, before the first slide */
const BREATH = 2.4;
const TIMES = LEGS.map((l) => long(l.pts) / l.pace);
/** Seconds for once round. */
export const ROUND = BREATH + TIMES.reduce((a, b) => a + b, 0);
export interface Going {
  p: V3;
  face: number;
  act: Doing;
  moving: boolean;
  walked: number;
}
/** Where one who goes round is after so many seconds, in the cap's own measure. */
export const goingRound = (seconds: number): Going => {
  let t = ((seconds % ROUND) + ROUND) % ROUND;
  const [f0, f1] = [a0, SLIDES[0][1]];
  if (t < BREATH) return { p: [...a0], face: Math.atan2(f1[0] - f0[0], f1[2] - f0[2]), act: "play", moving: false, walked: 0 };
  t -= BREATH;
  for (const [i, l] of LEGS.entries()) {
    if (t > TIMES[i] && i < LEGS.length - 1) {
      t -= TIMES[i];
      continue;
    }
    const walked = Math.min(t, TIMES[i]) * l.pace;
    let d = walked;
    let k = 1;
    for (; k < l.pts.length - 1; k++) {
      const s = far(l.pts[k - 1], l.pts[k]);
      if (d <= s) break;
      d -= s;
    }
    const [a, b] = [l.pts[k - 1], l.pts[k]];
    const u = clamp(d / (far(a, b) || 1));
    return { p: [mix(a[0], b[0], u), mix(a[1], b[1], u), mix(a[2], b[2], u)], face: Math.atan2(b[0] - a[0], b[2] - a[2]), act: l.act, moving: l.act === "walk", walked };
  }
  return { p: [...a0], face: 0, act: "play", moving: false, walked: 0 };
};
