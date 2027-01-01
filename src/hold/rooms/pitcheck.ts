/**
 * What can be wrong with the Pit's crowd: somebody floating or in the stone, two on one seat, a way in that leaves the
 * ground, two walking through each other. Each returns plain sentences; an empty list is a pass.
 */
import { BODY } from "../figure";
import { along, FOOT_DROP, groundAt, hipBack, soleDrop, stanceOf, type Clock, type Layout, type Person, type Stance, type Way } from "./pit";

/** How far one may float or sink. */
export const TOLERANCE = 0.05;
/** The ground round a point: the lowest and highest top within a foot's reach. */
function reach(L: Layout, x: number, z: number, below: number): [number, number] {
  let [lo, hi] = [Infinity, -Infinity];
  for (let k = 0; k < 9; k++) {
    const [dx, dz] = k ? [Math.sin(k * 0.785) * 0.09, Math.cos(k * 0.785) * 0.09] : [0, 0];
    const g = groundAt(L, x + dx, z + dz, below);
    [lo, hi] = [Math.min(lo, g), Math.max(hi, g)];
  }
  return [lo, hi];
}
/** One standing or walking at `y` over (x, z): on the ground, or on a step's edge between the two heights. */
export function footFault(L: Layout, x: number, y: number, z: number): string | null {
  const [lo, hi] = reach(L, x, z, y + 0.45);
  const flat = hi - lo < 0.03;
  if (flat ? Math.abs(y - hi) > TOLERANCE : y < lo - TOLERANCE || y > hi + TOLERANCE) return `feet at ${y.toFixed(2)}, the ground at ${hi.toFixed(2)}${flat ? "" : `..${lo.toFixed(2)}`}`;
  // Nothing solid from the knees to the head.
  const over = groundAt(L, x, z, y + 1.4);
  if (over > y + 0.45) return `in the stone: a top at ${over.toFixed(2)} over feet at ${y.toFixed(2)}`;
  return null;
}
/** Somebody where `stanceOf` put them: what is wrong, or null. */
export function stanceFault(L: Layout, p: Person, s: Stance): string | null {
  if (s.look !== 1) return footFault(L, s.x, s.y, s.z);
  const hip = s.y + BODY[p.folk].leg * s.size;
  // Seat on the stone.
  const under = groundAt(L, s.x, s.z, hip + 0.3);
  if (Math.abs(under - hip) > TOLERANCE) return `sits at ${hip.toFixed(2)} over stone at ${under.toFixed(2)}`;
  // Feet on the step, or, if the legs are too short to reach it, over it; never in the stone.
  const face = p.seat?.face ?? s.yaw;
  const fwd = 0.6 * BODY[p.folk].leg * s.size;
  const [fx, fz] = [s.x + Math.sin(face) * fwd, s.z + Math.cos(face) * fwd];
  const sole = hip - soleDrop(p.folk, s.size);
  if (groundAt(L, fx, fz, hip + 0.01) > sole + TOLERANCE) return `feet in the stone of the row: soles at ${sole.toFixed(2)} under a top at ${groundAt(L, fx, fz, hip + 0.01).toFixed(2)}`;
  const step = groundAt(L, fx, fz, sole + 0.2);
  if (sole < step - TOLERANCE) return `feet in the step: soles at ${sole.toFixed(2)}, the step at ${step.toFixed(2)}`;
  const reaches = soleDrop(p.folk, s.size) > FOOT_DROP - TOLERANCE;
  if (reaches && sole > step + TOLERANCE) return `feet in the air: soles at ${sole.toFixed(2)}, the step at ${step.toFixed(2)}`;
  return null;
}
/** Two on one seat, among those who sit. */
export function seatFaults(cast: readonly Person[]): string[] {
  const seen = new Map<string, string>();
  const out: string[] = [];
  for (const p of cast) {
    if (!p.seat) continue;
    const k = `${p.seat.x.toFixed(3)},${p.seat.z.toFixed(3)},${p.seat.y.toFixed(2)}`;
    if (seen.has(k)) out.push(`${p.id} and ${seen.get(k)} on one seat`);
    seen.set(k, p.id);
  }
  return out;
}
/** A way in: from the gate's mouth to the seat, on the ground all the way. */
export function wayFaults(L: Layout, p: Person, w: Way = p.way!): string[] {
  const out: string[] = [];
  if (Math.abs(w.pts[0][2] - L.gate.z1) > 0.4) out.push(`${p.id}: the way doesn't start at the gate`);
  const end = w.pts[w.pts.length - 1];
  if (p.hip && Math.hypot(end[0] - p.hip[0], end[2] - p.hip[2]) > 0.01) out.push(`${p.id}: the way doesn't end at the seat`);
  for (let d = 0; d <= w.long; d += 0.08) {
    const { p: at } = along(w, d);
    const f = footFault(L, at[0], at[1], at[2]);
    if (f) {
      out.push(`${p.id} at ${d.toFixed(2)} of ${w.long.toFixed(1)}: ${f}`);
      break;
    }
  }
  return out;
}
/** Everybody at a moment: who floats or sinks, and who walks into somebody else. */
export function momentFaults(L: Layout, cast: readonly Person[], c: Clock, t: number): string[] {
  const out: string[] = [];
  const here: { p: Person; s: Stance }[] = [];
  for (const p of cast) {
    const s = stanceOf(L, p, cast, c, t);
    if (!s) continue;
    here.push({ p, s });
    const f = stanceFault(L, p, s);
    if (f) out.push(`${p.id} (${p.job}, ${p.folk}) at t ${t.toFixed(1)}: ${f}`);
  }
  // Bodies apart: walkers from each other, and from those who sit (their hips, where the body is).
  const spot = ({ p, s }: { p: Person; s: Stance }) => (s.look === 1 && p.hip ? [p.hip[0], p.hip[1], p.hip[2]] : [s.x, s.y, s.z]);
  const moving = here.filter(({ s }) => s.step > 0.5);
  for (const a of moving)
    for (const b of here) {
      if (a === b || (b.s.step > 0.5 && b.p.id < a.p.id)) continue;
      const [pa, pb] = [spot(a), spot(b)];
      // As discs: one who sits reaches back from the hips by the body's depth; one who walks, between depth and width.
      const disc = (q: { p: Person; s: Stance }) => (q.s.look === 1 ? BODY[q.p.folk].deep * q.s.size + 0.02 : ((BODY[q.p.folk].half + BODY[q.p.folk].deep) / 2) * q.s.size + 0.03);
      const room = disc(a) + disc(b);
      if (Math.abs(pa[1] - pb[1]) < 0.5 && Math.hypot(pa[0] - pb[0], pa[2] - pb[2]) < room) out.push(`${a.p.id} walks into ${b.p.id} at t ${t.toFixed(1)}`);
    }
  return out;
}
export { hipBack };
