/**
 * No poles (audit A10, USER_DIRECTION_ROCKS "redo them until nobody would call them columns"). A tower reads as a pole
 * from afar where, above the fog, a long stretch of it is even and many times taller than broad, often with a wider mass
 * on top like a plate on a stick. Such a stretch is flared downward here: a broad foot that narrows upward, as the
 * user's pictures show thin fins on wide cones of rubble. Nothing at or above the top of the stretch changes, so crowns,
 * skins, homes and bridge ends stay where they were, and no flared mass comes nearer than `ROOM` to another rock.
 *
 * Kept free of the plan (it is handed the rocks), so plan.ts can call it without a loop of imports.
 */
import { clamp, cos, mix, sin, smooth, TAU } from "./base";
import { offWeight } from "./stack";
import { edge, type Body } from "./stone";

/** Above this the fog doesn't hide a tower (the white line by day). */
export const SEEN_FROM = 56;
/** A stretch at least `long` high, `slender` times its breadth and `even` (narrowest over broadest) reads as a pole. */
export const POLE = { long: 36, slender: 4.6, even: 0.62 };
/** What a flared stretch is brought to, and how far from other rock it must stay. */
export const AIM = 3.6;
export const ROOM = 3;
/** Under this the flare narrows back: deep in the fog nothing changes. */
export const FOG_FLOOR = SEEN_FROM - 16;
/** How much broader the foot of a stretch may become, at most. */
export const MOST = 3.4;

export interface Tower {
  id: string;
  why: string;
  x: number;
  z: number;
  bodies: Body[];
}
export interface PoleMeasure {
  id: string;
  why: string;
  top: number;
  /** the most slender even stretch: its length over its greatest breadth, where it runs, how even it is */
  slender: number;
  from: number;
  to: number;
  broad: number;
  even: number;
  /** how much broader the mass right over that stretch is (a cap) */
  cap: number;
  pole: boolean;
}

/** A tower's breadth (twice its mean reach) at a height: the broadest of its masses there. */
export const breadth = (bodies: readonly Body[], y: number) => {
  let w = 0;
  for (const b of bodies) {
    if (b.aside || y < Math.max(b.lo, b.from) || y > b.top) continue;
    let r = 0;
    for (let i = 0; i < 8; i++) r += edge(b, (i / 8) * TAU, y);
    w = Math.max(w, (2 * r) / 8);
  }
  return w;
};
export function measure(k: Tower, bodies: readonly Body[] = k.bodies): PoleMeasure {
  const top = Math.max(...bodies.map((b) => b.top));
  const step = 2;
  const ys: number[] = [];
  for (let y = SEEN_FROM; y <= top - 1; y += step) ys.push(y);
  const w = ys.map((y) => breadth(bodies, y));
  let best = { slender: 0, from: 0, to: 0, broad: 0, even: 1 };
  for (let i = 0; i < ys.length; i++) {
    let [hi, lo] = [0, Infinity];
    for (let j = i; j < ys.length; j++) {
      if (w[j] <= 0) break;
      hi = Math.max(hi, w[j]);
      lo = Math.min(lo, w[j]);
      const len = ys[j] - ys[i] + step;
      if (len < 24) continue;
      const s = len / hi;
      if (lo / hi >= POLE.even && s > best.slender) best = { slender: s, from: ys[i], to: ys[j], broad: hi, even: lo / hi };
    }
  }
  const over = breadth(bodies, best.to + 4);
  const cap = best.broad > 0 ? over / best.broad : 0;
  const pole = best.to - best.from + step >= POLE.long && best.slender >= POLE.slender;
  return { id: k.id, why: k.why, top, ...best, cap, pole };
}

/** The profile as stone.ts reads it: a share of `r` at a share of the height, eased between the points. */
const profAt = (p: Body["prof"], t: number) => {
  let i = 0;
  while (i < p.length - 2 && p[i + 1][0] < t) i++;
  return mix(p[i][1], p[i + 1][1], smooth(p[i][0], p[i + 1][0], t));
};
/**
 * A body's profile flared by `g` at and under `y0`, easing to nothing at `y1` and above, never more than `MOST` times
 * what it was first (`first`), wherever it is.
 */
/** How much a flare widens at a height: full under the stretch, none over it, back to nothing deep in the fog. */
const flareAt = (y: number, y0: number, y1: number, g: number) =>
  1 + (g - 1) * Math.pow(clamp((y1 - y) / Math.max(1, y1 - y0)), 0.8) * smooth(FOG_FLOOR - 24, FOG_FLOOR, y);
/** A mass's own shape, as far as flaring changes it: its profile, and its flat faces (they cut a mass off at a radius). */
type Shape = Pick<Body, "prof" | "planes">;
/**
 * A body flared by `g` at and under `y0`, easing to nothing at `y1` and above (hidden deep in the fog, where the
 * neighbours' feet, the fog's piles and the skiffs are, it narrows again), never more than `MOST` times what it was
 * first (`first`). Its flat faces move out with it, by the flare at their middle, or they would cut the flare off.
 */
const flared = (b: Body, now: Shape, first: Shape, y0: number, y1: number, g: number): Shape => {
  const n = 14;
  const prof: Body["prof"] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const y = b.from + t * (b.top - b.from);
    prof.push([t, Math.min(profAt(now.prof, t) * flareAt(y, y0, y1, g), profAt(first.prof, t) * MOST)]);
  }
  const planes = now.planes?.map((p, i) => ({ ...p, at: Math.min(p.at * flareAt((p.lo + p.hi) / 2, y0, y1, g), first.planes![i].at * MOST) }));
  return { prof, planes };
};
const shapeOf = (b: Body): Shape => ({ prof: b.prof, planes: b.planes });
const setShape = (b: Body, s: Shape) => {
  b.prof = s.prof;
  b.planes = s.planes;
};

/**
 * Flare every tower that reads as a pole. `others(k)` gives the rock near a tower, to keep `ROOM` from. Returns what was
 * done, for the checks.
 */
export function unpole(towers: Tower[], others: (k: Tower) => Tower[]): { id: string; before: number; after: number; g: number }[] {
  const done: { id: string; before: number; after: number; g: number }[] = [];
  for (const k of towers) {
    // the dragon's own pillars and spire stay exactly as the lead set them under the bones (review 5: keep the dragon)
    if (/^carries the/.test(k.why)) continue;
    const first = k.bodies.map(shapeOf);
    const before = measure(k);
    if (!before.pole) continue;
    const near = others(k).filter((o) => o !== k);
    let g = 1;
    // Flaring the most slender stretch can leave another one over it: a few rounds, each from where the last left it.
    for (let round = 0; round < 4; round++) {
      const m = measure(k);
      if (!m.pole) break;
      const keep = k.bodies.map(shapeOf);
      // the masses that make the stretch: they reach into it
      const shaft = k.bodies.filter((b) => !b.aside && b.top >= m.from && Math.max(b.lo, b.from) <= m.to);
      // The flare dies out a third of the way below the stretch's top, and never nearer than 16 under the crown: the rim
      // stays a rim (the drop-and-catch falls from one, people stand in rooms under it).
      const crown = Math.max(...k.bodies.map((b) => b.top));
      const upTo = Math.min(m.to - 0.3 * (m.to - m.from), crown - 16);
      if (upTo <= m.from + 8) break;
      let ok = false;
      for (let tries = 0, h = Math.min(MOST, Math.max(1, m.slender / AIM)); tries < 8 && h > 1.05; tries++, h = 1 + (h - 1) * 0.8) {
        for (const [i, b] of k.bodies.entries()) setShape(b, shaft.includes(b) ? flared(b, keep[i], first[i], m.from, upTo, h) : keep[i]);
        // a flared mass is heavier: the weight of all that stands on each mass must stay over where it touches
        // (the audit asks under 0.75 of the contact's radius; 0.68 leaves room)
        const balanced = Math.max(0, ...offWeight(k.bodies)) < 0.68;
        if (balanced && clear(k, near, m.to)) {
          ok = true;
          g = Math.max(g, h);
          break;
        }
        for (const [i, b] of k.bodies.entries()) setShape(b, keep[i]);
      }
      if (!ok) break;
    }
    if (k.bodies.some((b, i) => b.prof !== first[i].prof)) done.push({ id: k.id, before: before.slender, after: measure(k).slender, g });
  }
  return done;
}
/** Why a flare was held back: the last neighbour each tower met, for dev/zionnel-poles.ts. */
export const HELD: Record<string, string> = {};
/** Is every flared mass at least ROOM from the rock of its neighbours, over the stretch and below it? */
function clear(k: Tower, near: Tower[], y1: number) {
  // from where the flare starts, in the fog, up
  for (let y = FOG_FLOOR - 24; y <= y1; y += 4) {
    for (const b of k.bodies) {
      if (b.aside || y < Math.max(b.lo, b.from) || y > b.top) continue;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        const r = edge(b, a, y);
        const [px, pz] = [b.x + sin(a) * r, b.z + cos(a) * r];
        for (const o of near)
          for (const c of o.bodies) {
            if (y < c.lo || y > c.top) continue;
            const d = Math.hypot(px - c.x, pz - c.z);
            if (d > c.r * 3 + ROOM + 20) continue;
            const q = Math.atan2(px - c.x, pz - c.z);
            if (d < edge(c, q, y) + ROOM) {
              HELD[k.id] = `${o.id} at height ${y.toFixed(0)}, ${(d - edge(c, q, y)).toFixed(1)} off it`;
              return false;
            }
          }
      }
    }
  }
  return true;
}
