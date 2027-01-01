/**
 * What is solid along a line in Labyrinth: where a click on the ground, a root or a cap lands, what the wheel goes nearer
 * to, and whether the Tree or an Elder stands before what the pointer is on. Numbers only, nothing drawn is asked.
 */
import { bed, ELDERS, elderMid, elderMost, elderR, girth, RIM, valleyAt, WATER } from "../plan";
import { airFree } from "../reach";

type V = { x: number; y: number; z: number };
type V3 = [number, number, number];
const on = (o: V, d: V, t: number): V3 => [o.x + d.x * t, o.y + d.y * t, o.z + d.z * t];
/** in the ground, the water or the valley's wall */
const inLand = (p: V3) =>
  p[1] < Math.max(WATER, bed(p[0], p[2])) || (p[1] < RIM && Math.hypot(p[0], p[2]) > valleyAt(Math.atan2(p[0], p[2]), Math.max(0, p[1])));
/** or in the wood, a cap, a road or a home. (Not in an Elder's head: that is leaves, and one looks between them.) */
const inside = (p: V3) => inLand(p) || !airFree(p, 0, false);
/** The eye may stand right at a home, a road or a cap: what it stands in the edge of isn't before it. */
const EDGE = 6;
/** How far along a line the first solid thing is, or null when there is none so far. `d` has length 1. */
export const solidAlong = (o: V, d: V, far: number): number | null => {
  // (at the ground, the water or the wall it doesn't: that is what is before it)
  const edge = (t: number) => inside(on(o, d, t)) && !inLand(on(o, d, t));
  let was = 0;
  for (const t of [0.6, 1.2, 1.8]) if (t < far && edge(t)) was = t;
  while (was < Math.min(EDGE, far) && edge(was)) was += 0.6;
  for (let t = was + 1.2; ; t += t < 300 ? 1.2 : 2.4) {
    const s = Math.min(t, far);
    if (inside(on(o, d, s))) {
      let [a, b] = [was, s];
      for (let k = 0; k < 5; k++) {
        const m = (a + b) / 2;
        if (inside(on(o, d, m))) b = m;
        else a = m;
      }
      return b;
    }
    if (t >= far) return null;
    was = s;
  }
};
/** For a home of its own trunk: what is before it is only what stands on the way through that trunk's middle. */
const HEART = 0.5;
/** bark is rough: what only grazes a trunk is seen past it */
const CORE = 0.95;
/**
 * Does the Tree or an Elder stand before what is `far` along the line? Quick enough for every move of the pointer: only
 * the trunks the line comes by are walked past. The last `slack` before it doesn't count: homes grow in the bark itself.
 */
export const behindTrunk = (o: V, d: V, far: number, slack = 6): boolean => {
  const flat = Math.hypot(d.x, d.z);
  const goal = on(o, d, far);
  /** along the line, where it is within `near` of an upright axis, whether `hit` says it is in the wood there */
  const past = (x: number, z: number, near: number, hit: (p: V3) => boolean) => {
    const mid = flat > 1e-6 ? ((x - o.x) * d.x + (z - o.z) * d.z) / (flat * flat) : 0;
    const p = on(o, d, mid);
    if (flat > 1e-6 && Math.hypot(p[0] - x, p[2] - z) > near) return false;
    const half = flat > 1e-6 ? near / flat : far;
    for (let t = Math.max(0, mid - half); t < Math.min(far - slack, mid + half); t += 1) if (hit(on(o, d, t))) return true;
    return false;
  };
  if (past(0, 0, 70, (p) => p[1] < 300 && Math.hypot(p[0], p[2]) < girth(p[1], Math.atan2(p[0], p[2])) * CORE)) return true;
  for (const e of ELDERS) {
    const in_ = (p: V3, part: number, more = 0) => {
      const m = elderMid(e, p[1]);
      const [x, z] = [p[0] - m[0], p[2] - m[2]];
      const r = Math.hypot(x, z) - more;
      // as wide as it is drawn on that side; first by its widest, which is known
      return r < elderMost(e, Math.max(0, p[1])) * part && r < elderR(e, Math.atan2(x, z), Math.max(0, p[1])) * part;
    };
    const own = goal[1] < e.h + 4 && in_(goal, 1, 8);
    if (past(e.x, e.z, 60, (p) => p[1] < e.h * 0.95 && in_(p, own ? HEART : CORE))) return true;
  }
  return false;
};

/**
 * Is what is `far` along the line behind a trunk, the ground or the valley's wall? `slack`: that much before it doesn't
 * count. Measured against the city as drawn (tests/laby-clicks.test.ts): of the buildings one sees it takes under one in a
 * hundred for hidden. Boughs, caps and roads are too thin to hide a building and are left out: counted in, with their
 * rough outlines, they hid nine of ten that one sees.
 */
export function blockedPick(o: V, d: V, far: number, slack = 6): boolean {
  if (behindTrunk(o, d, far, slack)) return true;
  for (let t = 1; t < far - Math.min(2, slack); t += 1.2) if (inLand(on(o, d, t))) return true;
  return false;
}
