/** The nearest point on any of a few ways. */
import { nearest, type V3 } from "../base";
import type { Way } from "../net";

export const nearestOn = (list: readonly Way[], p: V3, level = false): { w: Way; d: number; off: number; p: V3 } | null => {
  let best: { w: Way; d: number; off: number; p: V3 } | null = null;
  for (const w of list) {
    const n = nearest(w.pts, p, level);
    if (!best || n.off < best.off) best = { w, d: n.d, off: n.off, p: n.p };
  }
  return best;
};
