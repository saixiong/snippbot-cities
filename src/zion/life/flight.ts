/**
 * Ways through the air and over the fog, as closed loops one goes round at an even speed. A loop is only kept if every
 * point of it is clear of rock, skins and tents, the Skull and every cable (`ropes.clear`), by the room the creature or
 * machine needs: so nothing that flies passes through anything (section 18.4).
 */
import { add, clamp, cos, dice, far, mix, sin, TAU, type P3 } from "../base";
import { ROCKS, type Rock } from "../plan";
import { clear } from "../ropes";
import { BONE_LINES } from "../strewn";
import { toSegment } from "../base";
import { crownAt, place } from "../stone";

/**
 * The bones `ropes.clear` doesn't know (it keeps clear of the spine, ribs and claw, and of the skull by its solid): the
 * hollow bones people live in, the loose bones stuck in the rock, the wing bone and the lower jaw. As thick lines in
 * cells, so a point can ask quickly how far the nearest is.
 */
const LINES = BONE_LINES;
const LCELL = 40;
const lineCells = new Map<string, typeof LINES>();
for (const l of LINES) {
  const pad = l.r + 4;
  for (let i = Math.floor((Math.min(l.a[0], l.b[0]) - pad) / LCELL); i <= Math.floor((Math.max(l.a[0], l.b[0]) + pad) / LCELL); i++)
    for (let j = Math.floor((Math.min(l.a[2], l.b[2]) - pad) / LCELL); j <= Math.floor((Math.max(l.a[2], l.b[2]) + pad) / LCELL); j++) {
      const k = `${i},${j}`;
      (lineCells.get(k) ?? lineCells.set(k, []).get(k)!).push(l);
    }
}
/** How far a point is from the nearest of those bones' surfaces (rough: each is a thick line). */
export const toBones = (p: P3) => {
  let best = 99;
  for (const l of lineCells.get(`${Math.floor(p[0] / LCELL)},${Math.floor(p[2] / LCELL)}`) ?? []) best = Math.min(best, toSegment(p, l.a, l.b)[0] - l.r);
  return best;
};
/** `ropes.clear`, and clear of the bones it doesn't know as well. */
export const clearOf = (pts: P3[], room: number, o: Parameters<typeof clear>[2] = {}) => clear(pts, room, o) && pts.every((p) => toBones(p) >= room);
export interface Loop {
  id: string;
  pts: P3[];
  /** distance gone at each point; the last point joins the first */
  cum: number[];
  len: number;
  /** how much room was kept round it */
  room: number;
}
/** A closed Catmull-Rom curve through the points, `per` samples between each two. */
export const smoothLoop = (pts: P3[], per = 8): P3[] => {
  const n = pts.length;
  const out: P3[] = [];
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [pts[(i - 1 + n) % n], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]];
    for (let j = 0; j < per; j++) {
      const t = j / per;
      const [t2, t3] = [t * t, t * t * t];
      out.push([0, 1, 2].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)) as P3);
    }
  }
  return out;
};
export const loopOf = (id: string, pts: P3[], room: number): Loop => {
  const cum = [0];
  for (let i = 1; i <= pts.length; i++) cum.push(cum[i - 1] + far(pts[i % pts.length], pts[i - 1]));
  return { id, pts, cum, len: cum[cum.length - 1], room };
};
/** Where on a loop one is after going `d`, and which way one faces. */
export const onLoop = (l: Loop, d: number): { at: P3; ahead: P3 } => {
  const u = ((d % l.len) + l.len) % l.len;
  let lo = 0;
  let hi = l.cum.length - 1;
  while (lo < hi - 1) {
    const m = (lo + hi) >> 1;
    if (l.cum[m] <= u) lo = m;
    else hi = m;
  }
  const [a, b] = [l.pts[lo % l.pts.length], l.pts[(lo + 1) % l.pts.length]];
  const k = (u - l.cum[lo]) / (l.cum[lo + 1] - l.cum[lo] || 1);
  const at: P3 = [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
  const dl = far(a, b) || 1;
  return { at, ahead: [(b[0] - a[0]) / dl, (b[1] - a[1]) / dl, (b[2] - a[2]) / dl] };
};
/** Is a loop clear of everything by `room`, every two units along it? */
export const densify = (pts: P3[], step = 2) => {
  const fine: P3[] = [];
  for (let i = 0; i < pts.length; i++) {
    const [a, b] = [pts[i], pts[(i + 1) % pts.length]];
    const n = Math.max(1, Math.ceil(far(a, b) / step));
    for (let j = 0; j < n; j++) fine.push([mix(a[0], b[0], j / n), mix(a[1], b[1], j / n), mix(a[2], b[2], j / n)]);
  }
  return fine;
};
export const loopClear = (pts: P3[], room: number) => clearOf(densify(pts), room, { ends: 0 });
/**
 * A wandering loop round `centre`: so many waypoints at about radius `r` and height `h`, each a little in or out and up
 * or down, tried with seeds from `seed` until one is clear by `room`. Null if none in `tries`.
 */
export const findLoop = (id: string, seed: number, centre: [number, number], r: number, h: number, room: number, o: { many?: number; wobble?: number; rise?: number; tries?: number } = {}): Loop | null => {
  const { many = 7, wobble = 0.3, rise = 0.15, tries = 60 } = o;
  for (let k = 0; k < tries; k++) {
    const s = seed + k * 17.3;
    const rr = r * mix(0.7, 1.25, dice(s));
    const hh = h * mix(0.85, 1.15, dice(s + 1));
    const cx = centre[0] + (dice(s + 2) - 0.5) * r * 0.6;
    const cz = centre[1] + (dice(s + 3) - 0.5) * r * 0.6;
    const way = dice(s + 4) < 0.5 ? 1 : -1;
    const wp: P3[] = Array.from({ length: many }, (_, i) => {
      const a = way * (i / many) * TAU + dice(s + 5) * TAU;
      const q = rr * mix(1 - wobble, 1 + wobble, dice(s + i * 3.1 + 6));
      return [cx + sin(a) * q, hh * mix(1 - rise, 1 + rise, dice(s + i * 2.3 + 7)), cz + cos(a) * q];
    });
    const pts = smoothLoop(wp, 10);
    if (loopClear(pts, room)) return loopOf(id, pts, room);
  }
  return null;
};
/** Crowns of rocks over 60 high where a creature can land: the broad ones take a dragon. */
export interface Perch {
  id: string;
  rock: Rock;
  at: P3;
  size: "phoenix" | "dragon";
}
export const PERCHES: Perch[] = ROCKS.filter((k) => k.top > 60).map((k) => {
  const b = k.bodies.reduce((p, q) => (q.top > p.top ? q : p));
  const at = place(b, [0, crownAt(b, 0, 0), 0]);
  return { id: `${k.id} perch`, rock: k, at, size: b.r > 9 ? "dragon" : "phoenix" };
});
/**
 * From a perch up, across and down onto another, and back: a closed loop that is clear by `room` except where it sits
 * on its two perches. Null if the arc between them can't be made clear.
 */
export const hop = (id: string, a: Perch, b: Perch, up: number, room: number): Loop | null => {
  const lift = (p: P3, k: number): P3 => [p[0], p[1] + k, p[2]];
  const mid = (u: number, k: number): P3 => {
    const p: P3 = [mix(a.at[0], b.at[0], u), mix(a.at[1], b.at[1], u), mix(a.at[2], b.at[2], u)];
    return lift(p, up * sin(Math.PI * u) + k);
  };
  const side = (k: number): P3 => {
    const [dx, dz] = [b.at[0] - a.at[0], b.at[2] - a.at[2]];
    const l = Math.hypot(dx, dz) || 1;
    return [(-dz / l) * k, 0, (dx / l) * k];
  };
  const wp: P3[] = [lift(a.at, 0.6), lift(a.at, 8), add(mid(0.5, 0), side(6)), lift(b.at, 8), lift(b.at, 0.6), lift(b.at, 9), add(mid(0.5, 6), side(-6)), lift(a.at, 9)];
  const pts = smoothLoop(wp, 12);
  // The ends sit on the perches: away from the two crowns the whole loop must be clear.
  const away = densify(pts).filter((p) => Math.min(far(p, a.at), far(p, b.at)) > 10);
  if (!loopClearOpen(away, room)) return null;
  return loopOf(id, pts, room);
};
const loopClearOpen = (pts: P3[], room: number) => clearOf(pts, room, { ends: 0 });
export const safeLoop = (l: Loop, room: number) => loopClear(l.pts, room);
export { clamp };
