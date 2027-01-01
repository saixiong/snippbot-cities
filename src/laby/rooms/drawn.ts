/**
 * What the outside of a home puts into its rooms: the table and pots on a cap's terrace, the lines a nest hangs by,
 * the lid of a pod where it comes low. Read from the drawing itself, drawn once more into a throwaway, so that the
 * rooms keep clear of it without a number copied by hand.
 */
import type { V3 } from "../base";
import { dwell } from "../dwell";
import { HOME } from "../homes";
import { Leaves } from "../leaves";
import { Grow, Lamps } from "../mesh";

const cache = new Map<string, V3[]>();
/** Points of the drawn outside, about one each 0.2 units apart, with the leaves' tufts as their middles. */
export const drawnNear = (id: string): V3[] => {
  const had = cache.get(id);
  if (had) return had;
  const h = HOME[id];
  const out: V3[] = [];
  if (h) {
    // fresh each time: a Grow remembers its last part, even after its parts are cleared
    const quiet = { g: new Grow(), f: new Grow(), l: new Leaves(), m: new Lamps() };
    {
      dwell(quiet.g, quiet.f, quiet.l, quiet.m, h);
      const seen = new Set<string>();
      for (const grow of [quiet.g, quiet.f])
        for (const c of grow.chunks.values()) {
          const p = c.pos.done;
          for (let i = 0; i < p.length; i += 3) {
            const k = `${Math.round(p[i] * 5)}/${Math.round(p[i + 1] * 5)}/${Math.round(p[i + 2] * 5)}`;
            if (seen.has(k)) continue;
            seen.add(k);
            out.push([p[i], p[i + 1], p[i + 2]]);
          }
        }
      for (const t of quiet.l.tufts) out.push([t.p[0], t.p[1], t.p[2]]);
    }
  }
  cache.set(id, out);
  return out;
};
