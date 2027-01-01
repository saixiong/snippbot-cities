/** Small questions about the rock that the register and the shapes both ask. */
import { crownAt, home, place, rock, type Body } from "../stone";

/** People walk on the crown of a mass: the same rule as `ropes.ts walkable`, copied so as not to build every bridge. */
export const walkable = (b: Body) => !b.aside && b.r > 3 && (b.crown?.slope ?? 0) < 0.8 && b.top > 10;
/** The crown's height at a point of a mass seen from above, or -Infinity off it. */
export const crownY = (b: Body, x: number, z: number) => {
  const q = home(b, [x, b.top, z]);
  const R = rock(b, q.a, Math.min(b.top, crownAt(b, q.a, 1)));
  const f = q.r / Math.max(0.5, R);
  return f > 1 ? -Infinity : place(b, [0, crownAt(b, q.a, f), 0])[1];
};
