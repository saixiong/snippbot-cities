/**
 * For the life lane: where one may walk, stand and fly, read from the numbers the city is drawn from.
 *
 *   WALKS             every road: points of what one walks on, width, kind, hours (net.ts Way)
 *   openNow(w, hour)  0 folded to 1 open: a day-way or night-way only carries people when it is 1
 *   footing(p)        the road surface under a point within `drop`, or null: what a walker stands on
 *   PLATFORMS         the level places: streets round Elders, cap rims, bough plazas, homes' decks
 *   airFree(p, r)     whether a ball of radius r there touches no trunk, Elder or its head, bough, limb, liana, cap,
 *                     road or home: for flyers
 *   DOORS             every door, with its node on the roads
 */
import { flat, type V3 } from "./base";
import { HOMES } from "./homes";
import { clearOf, NODES, openAt, WAYS, waysNear, type Way } from "./net";
import { BOUGHS, ELDERS, elderMid, elderMost, GREAT_CAPS, LIMBS, trunkAt } from "./plan";
import { GREAT, LIANAS } from "./vines";
import { headOf } from "./measure";
import { Leaves } from "./leaves";
import { Grow } from "./mesh";
import { anwe, elders } from "./tree";
import { SPOTS } from "./spots";

export const WALKS: readonly Way[] = WAYS;
export const NODES_OF_ROADS = NODES;
export const openNow = (w: Way, hour: number) => openAt(w, hour);

/** The surface of the nearest road under (or just over) a point: where its feet go, and the way it is on. */
export const footing = (p: V3, o: { drop?: number; hour?: number } = {}) => {
  const drop = o.drop ?? 3;
  let best: { y: number; way: Way } | null = null;
  for (const w of waysNear(p[0], p[2], 12)) {
    if (o.hour !== undefined && openAt(w, o.hour) < 1) continue;
    for (let i = 1; i < w.pts.length; i++) {
      const [a, b] = [w.pts[i - 1], w.pts[i]];
      const dx = b[0] - a[0];
      const dz = b[2] - a[2];
      const l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[2] - a[2]) * dz) / l2));
      const q: V3 = [a[0] + dx * t, a[1] + (b[1] - a[1]) * t, a[2] + dz * t];
      const half = (w.w[0] + (w.w[1] - w.w[0]) * ((i - 1 + t) / (w.pts.length - 1))) / 2;
      if (flat(q, p) > half) continue;
      if (q[1] > p[1] + 0.6 || q[1] < p[1] - drop) continue;
      if (!best || q[1] > best.y) best = { y: q[1], way: w };
    }
  }
  return best;
};

export interface Platform {
  id: string;
  /** its middle and how far it reaches round */
  p: V3;
  r: number;
  kind: "deck" | "rim" | "plaza" | "terrace";
}
export const PLATFORMS: Platform[] = [
  ...GREAT_CAPS.map((c) => ({ id: `${c.id}/rim`, p: [c.x, c.y, c.z] as V3, r: c.r * 0.9, kind: "rim" as const })),
  ...BOUGHS.map((b) => ({ id: `${b.id}/plaza`, p: b.pts[2], r: b.half(0.05), kind: "plaza" as const })),
  ...HOMES.filter((h) => h.kindred === "cap").map((h) => {
    const top = h.floors[h.floors.length - 1];
    return { id: `${h.id}/terrace`, p: [top.m[0], top.y, top.m[1]] as V3, r: top.r(0), kind: "terrace" as const };
  }),
];

/** Lines of wood a flyer would hit, with their thickness: boughs and limbs, lianas, giants' great limbs. */
const WOOD: { pts: readonly V3[]; r: (t: number) => number }[] = [
  ...[...BOUGHS, ...LIMBS].map((b) => ({ pts: b.pts.map((q, i): V3 => [q[0], q[1] - b.half(i / (b.pts.length - 1)) * 0.62, q[2]]), r: (t: number) => b.half(t) * 1.15 })),
  ...LIANAS.map((l) => ({ pts: l.pts, r: () => l.r + 0.4 })),
  ...GREAT.map((l) => ({ pts: l.pts, r: (t: number) => l.r(t) + 0.4 })),
];
const WOOD_CELL = 24;
const woodCells = new Map<string, number[]>();
let woodReady = false;
/**
 * The wood as it is drawn: every tube thicker than half a unit that Anwe and the Elders grow (great limbs, forks,
 * crown branches, stranglers, stilts), caught by drawing them once into a throwaway. Made the first time it is asked.
 */
const readyWood = () => {
  if (woodReady) return;
  woodReady = true;
  const g = new Grow();
  g.capture = [];
  const l = new Leaves();
  anwe(g, l);
  elders(g, l);
  for (const t of g.capture) {
    const thick = Math.max(t.r(0), t.r(0.5), t.r(1));
    if (thick > 0.5) WOOD.push({ pts: t.pts, r: t.r });
  }
  WOOD.forEach((w, n) =>
    w.pts.forEach((q) => {
      const k = `${Math.floor(q[0] / WOOD_CELL)}/${Math.floor(q[2] / WOOD_CELL)}`;
      const c = woodCells.get(k);
      if (!c) woodCells.set(k, [n]);
      else if (c[c.length - 1] !== n) c.push(n);
    }),
  );
};
/** Whether wood as it is drawn (a bough, a limb, a liana, an Elder's branch or strangler) comes nearer to a point than r. */
export const woodNear = (p: V3, r: number) => {
  readyWood();
  const seen = new Set<number>();
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++)
      for (const n of woodCells.get(`${Math.floor(p[0] / WOOD_CELL) + i}/${Math.floor(p[2] / WOOD_CELL) + j}`) ?? []) {
        if (seen.has(n)) continue;
        seen.add(n);
        const w = WOOD[n];
        const last = w.pts.length - 1;
        for (let k = 0; k < last || k === 0; k++) {
          // the nearest point of each piece of the line, not only its corners
          const [a, b] = [w.pts[k], w.pts[Math.min(last, k + 1)]];
          const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
          const l2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1;
          const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / l2));
          const q = [a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t];
          if (Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < w.r((k + t) / Math.max(1, last)) + r) return true;
          if (last === 0) break;
        }
      }
  return false;
};
/** Free air for a flyer: no trunk, Elder, crown, bough, limb, liana, cap, road or home within r. */
/** `heads`: whether an Elder's head counts, which is leaves with air between them: for flyers it does, for one's sight it doesn't. */
export const airFree = (p: V3, r: number, heads = true) => {
  if (clearOf([p], r * 2, []) < 0) return false;
  // Anwe's bark as drawn: ridges, fins and burls stand out past her girth
  if (p[1] < 300 && Math.hypot(p[0], p[2]) < trunkAt(Math.atan2(p[0], p[2]), Math.max(-8, p[1])) + r + 0.5) return false;
  // an Elder is wood all the way up to its head, and its head is leaves and branches
  for (const e of ELDERS) {
    if (Math.abs(e.x - p[0]) > 90 || Math.abs(e.z - p[2]) > 90) continue;
    if (p[1] < e.h * 0.95) {
      const m = elderMid(e, p[1]);
      if (Math.hypot(p[0] - m[0], p[2] - m[2]) < elderMost(e, Math.max(0, p[1])) + r) return false;
    }
    if (!heads) continue;
    const h = headOf(e);
    const q = [(p[0] - h.egg[0]) / (h.wide + r), (p[1] - h.egg[1]) / (h.high + r), (p[2] - h.egg[2]) / (h.wide + r)];
    if (q[0] * q[0] + q[1] * q[1] + q[2] * q[2] < 1) return false;
  }
  if (woodNear(p, r)) return false;
  for (const w of waysNear(p[0], p[2], r + 12))
    for (const q of w.pts) if (Math.abs(q[1] - p[1]) < r + 1.5 && flat(q, p) < r + Math.max(w.w[0], w.w[1]) / 2) return false;
  for (const h of HOMES) if (Math.abs(h.p[0] - p[0]) < h.r + r + 1 && Math.abs(h.p[2] - p[2]) < h.r + r + 1 && Math.abs(h.p[1] - p[1]) < h.h + r) return false;
  return true;
};

export const DOORS = [
  ...HOMES.map((h) => ({ id: h.id, node: h.door.node, p: h.door.p, turn: h.door.turn })),
  ...SPOTS.map((s) => ({ id: s.id, node: s.door.node, p: s.door.p, turn: s.door.turn })),
];
