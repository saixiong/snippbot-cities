/** Room to grow in: what is taken, what is clear of the roads, and how a door joins the nearest road. */
import { along, far, flat, mix, type V3 } from "./base";
import { clearOf, grow, slopeOf, waysNear, yRange, type Way } from "./net";
import { GREAT_CAPS } from "./plan";
import { STATIONS } from "./glim";

export interface Level {
  y: number;
  /** its middle, and how far its wall is at each turn */
  m: [number, number];
  r: (turn: number) => number;
  h: number;
  /** a hole in the middle, open to the floor below */
  core: number;
  use: Use;
}
export type Use =
  | "hall" | "kitchen" | "sleep" | "work" | "store" | "terrace" | "deck" | "nursery" | "study" | "bath" | "loft"
  /** what only the city's own places have */
  | "stage" | "seats" | "shop" | "table" | "pool" | "machine" | "seeds" | "heal" | "show" | "still" | "garden" | "council";
export const { nodes, ways } = grow;
export const taken: { p: V3; r: number }[] = [
  ...GREAT_CAPS.map((c) => ({ p: [c.x, c.y, c.z] as V3, r: c.r })),
  ...STATIONS.map((s) => ({ p: s.p, r: s.r })),
];
export const free = (p: V3, r: number) => taken.every((t) => far(t.p, p) > t.r + r);
/** Whether a round thing stands clear of the roads that aren't its own. */
export const clearOfWays = (p: V3, r: number, h: number, own: readonly number[]) => {
  for (const w of waysNear(p[0], p[2], r + 12)) {
    if (own.includes(w.id)) continue;
    const [lo, hi] = yRange(w.pts);
    if (hi < p[1] - h - 1.2 || lo > p[1] + h + 0.4) continue;
    for (const q of w.pts)
      if (q[1] > p[1] - h - 1.2 && q[1] < p[1] + h + 0.4 && flat(q, p) < r + Math.max(w.w[0], w.w[1]) / 2 + 0.3) return false;
  }
  return true;
};
/**
 * A door beside a road, joined to it by two twigs, so that nobody depends on one. Gives the node, or null when the
 * twigs would be too steep or go through something.
 */
export const doorBy = (w: Way, d: number, door: V3, o: { but: string[]; kind?: "vine" | "root" | "branch"; reach?: number; w?: number }): number | null => {
  const reach = o.reach ?? 3.2;
  if (w.long < reach * 2 + 6 || d < reach + 2.8 || d > w.long - reach - 2.8) return null;
  const [a, b] = [along(w.pts, d - reach).p, along(w.pts, d + reach).p];
  const line = (p: V3, q: V3) => {
    const n = Math.max(3, Math.round(far(p, q) / 1.2));
    return Array.from({ length: n + 1 }, (_, i): V3 => {
      const t = i / n;
      return [mix(p[0], q[0], t), mix(p[1], q[1], t * t * (3 - 2 * t) * 0.3 + t * 0.7), mix(p[2], q[2], t)];
    });
  };
  if (Math.max(slopeOf(line(a, door)), slopeOf(line(b, door))) > 0.98) return null;
  if (Math.min(clearOf(line(a, door), 0.6, o.but), clearOf(line(b, door), 0.6, o.but)) < 0) return null;
  const kind = o.kind ?? w.kind;
  const width = o.w ?? 1.3;
  // The far cut first: the near one leaves the first part its number.
  const nb = grow.cut(w.id, d + reach);
  const na = grow.cut(w.id, d - reach);
  const n = grow.node(door, w.on ?? `way-${w.kind}`);
  grow.way(na, n, line(nodes[na].p, door), { kind, w: [width * 1.3, width], form: "twig", lane: true, hours: "always" });
  grow.way(nb, n, line(nodes[nb].p, door), { kind, w: [width * 1.3, width], form: "twig", lane: true, hours: "always" });
  return n;
};

