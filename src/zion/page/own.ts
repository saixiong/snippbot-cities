/**
 * What of the picture is a house: its rooms with their walls, and whatever its front draws that stands out past them (an
 * awning, a balcony, a crest, a gable). Bare rock close over, under or before it isn't. Numbers only, as `air.ts`.
 */
import type { P3 } from "../base";
import { fronts } from "../fronts";
import type { HomeSpec } from "../homes";
import { Kit } from "../kit";
import { sizeOf } from "../rooms/move";
import { depth, shapeOf, THICK, toLocal } from "../rooms/shape";

/** How far a front stands out past the corner of its rooms at most, and that of a named place (the Long Table is a street). */
export const REACH = [8, 30] as const;
/** The triangles of the fronts that were asked for, corner by corner: of a hundred homes, more than one points at in a while. */
const made = new Map<string, Float32Array>();
const frontOf = (h: HomeSpec) => {
  let is = made.get(h.id);
  if (!is) {
    const [kit, glow] = [new Kit(), new Kit()];
    fronts(kit, glow, [], [h]);
    is = new Float32Array([...kit.parts.values(), ...glow.parts.values()].flatMap((p) => p.pos));
    if (made.size >= 100) made.delete(made.keys().next().value!);
    made.set(h.id, is);
  }
  return is;
};
/** Does a point lie on a triangle (its corners from `i` on), or no further from it than `by`? */
const onTriangle = (t: Float32Array, i: number, p: P3, by: number) => {
  for (const a of [0, 1, 2]) {
    if (p[a] < Math.min(t[i + a], t[i + 3 + a], t[i + 6 + a]) - by || p[a] > Math.max(t[i + a], t[i + 3 + a], t[i + 6 + a]) + by) return false;
  }
  const at = (k: number): P3 => [t[i + k] - p[0], t[i + k + 1] - p[1], t[i + k + 2] - p[2]];
  const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const less = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const [a, b, c] = [at(0), at(3), at(6)];
  const n = cross(less(b, a), less(c, a));
  const l = Math.sqrt(dot(n, n));
  if (l < 1e-9 || Math.abs(dot(n, a)) / l > by) return false;
  // beside it: no further from its nearest edge than that
  return [[a, b], [b, c], [c, a]].every(([u, v]) => {
    const e = less(v, u);
    const out = cross(e, n);
    return dot(out, u) / Math.sqrt(dot(out, out) || 1) > -by;
  });
};
/** Is the point `p`, which is drawn, this house's own? `by`: how exactly the point is known. */
export const isOwn = (h: HomeSpec, p: P3, by: number): boolean => {
  const sh = shapeOf(h);
  const z = sizeOf(sh);
  const far = Math.hypot(p[0] - z.mid[0], p[1] - z.mid[1], p[2] - z.mid[2]);
  if (far > Math.hypot(z.r, (z.hi - z.lo) / 2) + REACH[h.place ? 1 : 0] + by) return false;
  const [x, y, zz] = toLocal(sh.frame, p);
  // a home in a bone: the bone round it is its wall (bones.ts draws it)
  if (h.bone && far < Math.max(z.r, (z.hi - z.lo) / 2) * 1.1 && y > z.lo - 0.6 && y < z.hi + 2.5) return true;
  if (sh.floors.some((f) => y > f.y - THICK - by && y < f.y + f.h + by && depth(f.pts, x, zz) > -(f.wall + 0.3 + by))) return true;
  const t = frontOf(h);
  for (let i = 0; i < t.length; i += 9) if (onTriangle(t, i, p, by)) return true;
  return false;
};
