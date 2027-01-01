/**
 * The Guest is an elder dragon nobody can name (USER_DIRECTION_DRAGON.md). Its landmark is the top half of its skull:
 * cranium, snout and upper jaw, no lower jaw, turned upside down so that the roof of the mouth and the hollow of the
 * braincase open to the sky as a long bowl. That bowl is the arena: a fighting skin low in it, tiers cut in the bone all
 * round, the fangs on the rim as private boxes, the eye sockets as flyers' gates and the crack in the crown, now at the
 * bottom, as the way in from the spire it is set into. Its horns grip that spire like roots; one curls out free.
 *
 * Numbers first: the skull as a solid (`skull`), where it is (`toWorld`), its arena (`ARENA`), its fangs (`FANGS`).
 */
import { add, clamp, cos, curve, dice, mix, sin, smooth, TAU, type P3 } from "./base";

// ── small solids ─────────────────────────────────────────────────────
const ell = (x: number, y: number, z: number, a: number, b: number, c: number) => {
  const k = Math.hypot(x / a, y / b, z / c);
  return (k - 1) * Math.min(a, b, c) * (k < 1 ? 1 : 0.9 + 0.1 * k);
};
/** A rod from a to b, ra thick at a and rb at b. */
const rod = (p: P3, a: P3, b: P3, ra: number, rb = ra) => {
  const d: P3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const q: P3 = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const l2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
  const t = clamp((q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / l2);
  return Math.hypot(q[0] - d[0] * t, q[1] - d[1] * t, q[2] - d[2] * t) - mix(ra, rb, t);
};
const melt = (a: number, b: number, k: number) => {
  const h = Math.max(0, k - Math.abs(a - b)) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const cutOut = (a: number, b: number, k: number) => -melt(-a, b, k);
/** A bent rod through points, thinning from r0 to r1. */
const horn = (p: P3, pts: P3[], r0: number, r1: number) => {
  // Each piece's bounding sphere (its middle, half its length plus its thicker end), kept per horn: a piece whose sphere
  // lies farther than the nearest found so far cannot be nearer, so it is not worked out (the same result, faster; the
  // skull took 15 to 30 s to build on 27 Dec, most of it here).
  let s = SPHERES.get(pts);
  if (!s || s.r0 !== r0 || s.r1 !== r1) {
    const n = pts.length - 1;
    const rr = (i: number) => mix(r0, r1, (i / n) ** 0.85);
    s = {
      r0,
      r1,
      list: pts.slice(0, -1).map((a, i) => {
        const b = pts[i + 1];
        const m: P3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
        return { m, r: Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 2 + Math.max(rr(i), rr(i + 1)), ra: rr(i), rb: rr(i + 1) };
      }),
    };
    SPHERES.set(pts, s);
  }
  let d = Infinity;
  for (let i = 0; i < s.list.length; i++) {
    const q = s.list[i];
    if (Math.hypot(p[0] - q.m[0], p[1] - q.m[1], p[2] - q.m[2]) - q.r > d) continue;
    d = Math.min(d, rod(p, pts[i], pts[i + 1], q.ra, q.rb));
  }
  return d;
};
const SPHERES = new WeakMap<P3[], { r0: number; r1: number; list: { m: P3; r: number; ra: number; rb: number }[] }>();
/** A horn's line made smooth: a soft curve through its points, in short pieces, so no corner shows in its outline. */
const smoothly = (pts: P3[]) => curve(pts, 8);
const near = (p: P3, lo: P3, hi: P3, m: number) =>
  p[0] > lo[0] - m && p[0] < hi[0] + m && p[1] > lo[1] - m && p[1] < hi[1] + m && p[2] > lo[2] - m && p[2] < hi[2] + m;

// ── the skull as it was in life: x to the snout, y up, z to the side ──
/** The thickness of its bone. */
export const BONE = 4.6;
/** Where the mouth's edge is: under this the skull is open, as the top half of a skull is. */
export const RIM = -9;
/** Its two great horns: the one that grips the spire, swept back, and the one that curls out free. */
const GRIP: P3[] = smoothly([[-50, 16, 21], [-76, 28, 29], [-100, 40, 34], [-120, 56, 36], [-131, 75, 34], [-134, 92, 30]]);
// It goes back, then (upside down) up into the sky and over forward like a scythe: seen from far away.
export const FREE: P3[] = smoothly([[-50, 16, -21], [-80, 22, -34], [-106, 12, -45], [-120, -12, -51], [-118, -40, -52], [-104, -62, -48], [-84, -74, -42], [-64, -76, -38]]);
/** Windows along both sides of the free horn, where it is broad enough to live in. */
export const HORN_WINDOWS: P3[] = (() => {
  const out: P3[] = [];
  const n = FREE.length - 1;
  for (let i = 3; i < n * 0.62; i += 3) {
    const r = mix(13, 1.6, (i / n) ** 0.85);
    const [a, b] = [FREE[i - 1], FREE[i + 1]];
    const t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    // Across the horn and as level as can be.
    const l = Math.hypot(t[0], t[2]) || 1;
    const s: P3 = [-t[2] / l, 0, t[0] / l];
    for (const k of [1, -1]) out.push([FREE[i][0] + s[0] * r * k, FREE[i][1], FREE[i][2] + s[2] * r * k]);
  }
  return out;
})();
const SMALL_HORNS: [P3[], number][] = [
  [smoothly([[-42, 26, 11], [-64, 40, 15], [-86, 50, 15], [-104, 52, 12]]), 6],
  [smoothly([[-42, 26, -11], [-64, 40, -15], [-86, 50, -15], [-104, 52, -12]]), 6],
  [smoothly([[-56, 18, 4], [-76, 26, 5], [-94, 30, 4]]), 4],
  [smoothly([[-56, 18, -4], [-76, 26, -5], [-94, 30, -4]]), 4],
];
/** The head without its holes: a deep cranium and a long snout grown together, the brows, the nose. */
export const head = (x: number, y: number, z: number) => {
  const p: P3 = [x, y, z];
  let d = ell(x + 32, y - 6, z, 32, 27, 31);
  // The snout: long and narrowing, deep at the back, a little flatter than it is wide.
  d = melt(d, rod([x, y * 1.05, z / 1.15], [-12, 2, 0], [72, -6, 0], 23, 8.5), 22);
  // The bump of the nose, near the tip.
  d = melt(d, ell(x - 62, y - 3, z, 9, 6, 9), 6);
  // A ridge down the middle of the crown to the back of the head.
  d = melt(d, rod(p, [-10, 28, 0], [-62, 22, 0], 4.5, 3.5), 8);
  // Heavy brows over the eyes, and a spike forward and up from each.
  d = melt(d, rod(p, [2, 18, 16], [-30, 25, 26], 7.5, 6.5), 7);
  d = melt(d, rod(p, [0, 20, 17], [12, 30, 20], 3.6, 0.8), 3);
  return d;
};
/** The eye socket's own terms: it slants, low at the front. */
const SLANT = [cos(0.4), sin(0.4)];
const eyeAt = (x: number, y: number) => [(x + 10) * SLANT[0] + (y - 9) * SLANT[1], -(x + 10) * SLANT[1] + (y - 9) * SLANT[0]];
/** Openings: eye sockets, the windows in front of them, nostrils, and the crack in the crown. */
const holes = (d: number, x: number, y: number, z: number) => {
  // Rows of windows cut along the walls of the snout, where no tiers are: homes in the bone.
  if (x > 28 && x < 66 && y > -8 && y < 10) {
    const k = Math.round((x - 28) / 6.5);
    const xr = 28 + k * 6.5;
    for (const yr of [-3.5, 4.5]) d = cutOut(d, ell(x - xr - (yr > 0 ? 2 : 0), y - yr, z - 20, 1.5, 2.1, 14), 0.5);
  }
  // The eye: large, slanted, low at the front.
  const [ex, ey] = eyeAt(x, y);
  d = cutOut(d, ell(ex, ey, z - 27, 16, 10, 16), 2.5);
  // The window before the eye, as in the skulls of the great reptiles.
  d = cutOut(d, ell(x - 26, y - 3, z - 19, 14, 6.5, 12), 2);
  // Nostrils on the bump of the nose.
  d = cutOut(d, ell(x - 64, y - 6, z - 6, 5.5, 3.6, 4.5), 1.5);
  return d;
};
/** The crack in the crown runs from between the eyes to the back and forks: it is the way in. */
const crack = (x: number, y: number, z0: number) => {
  const at = z0 - 3 * sin(x * 0.11) - 2 * sin(x * 0.37);
  const wide = 5.2 * smooth(-2, -16, x) * smooth(-66, -48, x) + 0.3;
  return y > 12 ? wide - Math.abs(at) : -1;
};
/** The skull as it was in life, a shell of bone open below the mouth's edge, with its horns and spikes. */
export const upright = (x: number, y: number, z0: number) => {
  const z = Math.abs(z0);
  const p: P3 = [x, y, z0];
  const grip = near(p, [-140, 10, 14], [-44, 100, 42], 12);
  const free = near(p, [-126, -80, -56], [-44, 26, -14], 14);
  const small = near(p, [-110, 14, -20], [-36, 58, 20], 8);
  // Far from the head and its horns, nothing need be worked out.
  const bound = ell(x - 6, y + 4, z, 86, 46, 52);
  if (bound > 3 && !grip && !free && !small) return bound;
  const outer = head(x, y, z);
  // Hollow: the braincase and the inside of the snout.
  let d = Math.max(outer, -(outer + BONE));
  d = holes(d, x, y, z);
  d = Math.max(d, crack(x, y, z0) * 0.8);
  // Only the top half: open below the edge of the mouth (but the cheek bones and spikes go on lower).
  d = Math.max(d, RIM - y);
  const q: P3 = [x, y, z];
  // The cheek bone along the side, under the eye, to the hinge at the back.
  d = melt(d, rod(q, [16, -10, 20], [-40, -9, 32], 4.8, 5.8), 4);
  // A frill of spikes along the cheek, back and down, the dragon's own.
  d = melt(d, rod(q, [-34, -12, 32], [-62, -34, 44], 5.5, 0.8), 3);
  d = melt(d, rod(q, [-16, -12, 28], [-30, -34, 36], 4, 0.6), 2);
  d = melt(d, rod(q, [2, -11, 24], [-6, -27, 30], 3, 0.5), 2);
  d = melt(d, rod(q, [-46, -4, 31], [-80, -16, 42], 4.4, 0.7), 2);
  // Horns.
  if (grip) d = melt(d, horn(p, GRIP, 12, 1.8), 5);
  if (free) {
    // The free horn is hollow, lived in, with windows cut along both its sides.
    const h = horn(p, FREE, 13, 1.6);
    let hd = Math.max(h, -(h + 2.2));
    for (const w of HORN_WINDOWS) hd = cutOut(hd, ell(p[0] - w[0], p[1] - w[1], p[2] - w[2], 2.4, 3.2, 2.4), 0.6);
    d = melt(d, hd, 5);
  }
  if (small) for (const [pts, r] of SMALL_HORNS) d = melt(d, horn(p, pts, r, 0.9), 3);
  return d;
};

// ── upside down, in its bowl's own terms ─────────────────────────────
/** Turned over its long axis: what was up is down. */
export const flip = ([x, y, z]: P3): P3 => [x, -y, -z];
/** The arena floor: a fighting skin stretched low in the bowl, and the tiers from it up to the rim. */
export const ARENA = { floor: -16, step: 1.5, seat: 2.6, top: -RIM, aisles: 14 };
/** The tiers cut in the bone of the inside, from the floor up to the rim: a flight of terraces hugging the wall. */
const tiers = (x: number, Y: number, z: number) => {
  // The front of the snout stays an open trough, where the fangs with the boxes are thickest.
  if (Y < ARENA.floor - 2 || Y > ARENA.top - 1 || x > 26) return Infinity;
  // Aisles: every so often round the arena a gap through all the tiers, with a stair of half steps in it.
  const turn = (Math.atan2(z, x + 16) / TAU) * ARENA.aisles;
  const inAisle = Math.abs(turn - Math.round(turn)) < 0.05;
  const step = inAisle ? ARENA.step / 2 : ARENA.step;
  const k = Math.ceil((Y - ARENA.floor) / step);
  const top = ARENA.floor + k * step;
  // Near the wall as it is at the height of this step's tread.
  const inner = head(x, -top, Math.abs(z)) + BONE;
  return Math.max(-ARENA.seat - inner, Y - top, ARENA.floor - 2 - Y, head(x, -Y, Math.abs(z)));
};
/** The bowl as it lies in the arena's own terms: Y is up. */
export const bowl = (x: number, Y: number, z: number) => {
  const [ux, uy, uz] = flip([x, Y, z]);
  let d = upright(ux, uy, uz);
  // Tiers stop where the eyes are open: those are the gates.
  const t = tiers(x, Y, z);
  if (t < d) {
    const [ex, ey] = eyeAt(x, -Y);
    const gate = ell(ex, ey, Math.abs(z) - 27, 17, 11, 24);
    d = Math.min(d, Math.max(t, -gate));
  }
  return d;
};
/** How far the bowl reaches, in its own terms, horns and all. */
export const BOWL_BOX: [P3, P3] = [[-148, -106, -48], [84, 94, 72]];
/** Is a point (bowl's terms) in the hollow of the skull, not in its bone? For the skin: where the walls are. */
export const inHollow = (x: number, Y: number, z: number) => head(x, -Y, Math.abs(z)) + BONE < 0;

// ── where it is ──────────────────────────────────────────────────────
export interface Place {
  at: P3;
  /** which way the snout points, round from +z towards +x */
  yaw: number;
}
/** Where the skull is in the canyon: set by the plan, read by drawing and checks. */
export const SKULL: Place = { at: [30, 206, -60], yaw: 1.083 };
export const toWorld = (p: P3, s: Place = SKULL): P3 => {
  const [c, n] = [cos(s.yaw), sin(s.yaw)];
  // Local x runs along the snout, z to its left.
  return [s.at[0] + p[0] * n + p[2] * c, s.at[1] + p[1], s.at[2] + p[0] * c - p[2] * n];
};
export const toLocal = (w: P3, s: Place = SKULL): P3 => {
  const [c, n] = [cos(s.yaw), sin(s.yaw)];
  const [dx, dz] = [w[0] - s.at[0], w[2] - s.at[2]];
  return [dx * n + dz * c, w[1] - s.at[1], dx * c - dz * n];
};
/** How far a point of the canyon is from the bone of the skull. */
export const toSkull = (w: P3, s: Place = SKULL) => {
  const [x, y, z] = toLocal(w, s);
  return bowl(x, y, z);
};

// ── fangs, boxes and the gap ─────────────────────────────────────────
export interface Fang {
  /** its root on the rim, in the bowl's terms, and its tip */
  root: P3;
  tip: P3;
  wide: number;
  /** a private box with a door and a curtain; the gap is the children's */
  box: boolean;
  gap?: boolean;
}
/** How broad the snout is at the rim, at a point along it. */
const rimWidth = (x: number) => {
  let lo = 0;
  let hi = 60;
  for (let i = 0; i < 24; i++) {
    const m = (lo + hi) / 2;
    if (head(x, RIM + 0.5, m) < 0) lo = m;
    else hi = m;
  }
  return lo;
};
export const FANGS: Fang[] = (() => {
  const out: Fang[] = [];
  for (const side of [1, -1])
    for (let i = 0; i < 12; i++) {
      const x = 72 - i * 7.2;
      const w = rimWidth(x);
      if (w < 3) continue;
      const big = i === 1 || i === 5 || i === 9;
      const long = (big ? 21 : 10 + dice(i * 3 + side) * 5) * (i > 9 ? 0.75 : 1);
      const root: P3 = [x, -RIM - 0.5, side * (w - 1.6)];
      // They curve back and a little out, as a dragon's do.
      const tip: P3 = [x - long * 0.22, -RIM + long, side * (w + long * 0.12)];
      out.push({ root, tip, wide: big ? 7.2 : 4.4 + dice(i + side * 5) * 1.2, box: big || i % 2 === 0, gap: side > 0 && i === 7 });
    }
  return out;
})();

// ── the spire it is set into ─────────────────────────────────────────
/** The low points of the bowl's outside, where it rests on rock: its crown, at the bottom now. */
export const SEAT = { x: -32, z: 0, deep: -33 };
/** Where the gripping horn goes into rock: a buttress behind the spire takes it. */
export const BUTTRESS = { x: -118, z: -26, top: -44 };
export { add, TAU };
