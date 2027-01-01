/**
 * Where the eye may stand: never under the valley's ground or the water, never inside its wall, Anwe's
 * bark or an Elder's trunk. keepOut gives the nearest such place straight out from where it would be (no detour round
 * through the sky); the page asks it every picture, so a flight or a drag slides along what it meets.
 */
import { bed, ELDERS, elderMid, elderMost, RIM, trunkAt, valleyAt, WATER } from "../plan";

type V3 = [number, number, number];
/** how far the eye keeps from what it might stand in */
const KEEP = 1.5;

/** `wood` false: only out of the ground, the water and the wall (an open home may be hollowed out of a trunk). */
export const keepOut = (p: readonly number[], wood = true): V3 => {
  const keep = KEEP;
  let [x, y, z] = p;
  const out = (cx: number, cz: number, r: number) => {
    const d = Math.hypot(x - cx, z - cz);
    if (d >= r) return;
    const [ux, uz] = d > 1e-6 ? [(x - cx) / d, (z - cz) / d] : [0, 1];
    [x, z] = [cx + ux * r, cz + uz * r];
  };
  const turn = Math.atan2(x, z);
  // the valley's wall, and the rim's ground above it
  const wall = valleyAt(turn, Math.min(RIM, Math.max(0, y))) - keep;
  if (y < RIM && Math.hypot(x, z) > wall) {
    const k = wall / Math.hypot(x, z);
    [x, z] = [x * k, z * k];
  }
  if (y >= RIM - keep && Math.hypot(x, z) > valleyAt(turn, RIM) - keep) y = Math.max(y, RIM + keep);
  // the ground and the water
  y = Math.max(y, Math.max(WATER, bed(x, z)) + keep);
  if (!wood) return [x, y, z];
  // Anwe's bark as drawn, below her crown
  if (y < 300) out(0, 0, trunkAt(Math.atan2(x, z), Math.max(-8, y)) + keep + 0.5);
  // the Elders' trunks up to their heads
  for (const e of ELDERS) {
    if (Math.abs(e.x - x) > 90 || Math.abs(e.z - z) > 90 || y >= e.h * 0.95) continue;
    const m = elderMid(e, y);
    out(m[0], m[2], elderMost(e, Math.max(0, y)) + keep);
  }
  return [x, y, z];
};
