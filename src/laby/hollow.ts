/**
 * Hollow limbs and hollow roots one walks through. A stretch of a crown limb that age has hollowed is a covered street
 * with knotholes for skylights, and the glim channel that runs along the limb lies in there as a gutter along one wall.
 * A hollow root is a tunnel, and along its floor runs a canal of clear water: what the root has drunk wells out of its
 * wall, and at the lower mouth it falls back into the Underglow. This file says where they are and what they leave free
 * for the walkers and the water; hollow-grown.ts grows their wood.
 *
 * Nothing here reads the streets themselves: roads.ts asks it, and is loaded before the last of them have grown (homes.ts).
 * Every stretch was chosen where nothing drawn stands in the room inside (tests/laby-hollow.test.ts asks the drawing again).
 */
import { along, clamp, mix, smooth, type V3 } from "./base";
import type { Way } from "./net";

export interface Hollow {
  id: string;
  sort: "limb" | "root";
  /** the street through it, and from where to where along that, in units from its end a */
  way: number;
  from: number;
  to: number;
  /** how high the room inside is over the street */
  high: number;
  /** how high its floor lies over the line of the street: over the limb's own back, which swells above it near the trunk */
  floor: number;
  /** a root's canal: along which side of the floor, and from which mouth it runs */
  canal?: { side: -1 | 1; from: "a" | "b"; w: number };
  /** a limb's gutter: along which side the limb's glim channel runs, and how far from the street's middle at `from` and `to` (glim.ts laid it) */
  gutter?: { side: -1 | 1; at: [number, number] };
}
const limb = (k: number, way: number, from: number, to: number, high: number, floor: number, at?: [number, number]): Hollow => ({
  id: `hollow-limb-${k}`,
  sort: "limb",
  way,
  from,
  to,
  high,
  floor,
  gutter: at && { side: -1, at },
});
const root = (k: number, way: number, from: number, to: number, side: -1 | 1, start: "a" | "b" = "a", high = 4.6, w = 1.5): Hollow => ({
  id: `hollow-root-${k}`,
  sort: "root",
  way,
  from,
  to,
  high,
  floor: 0.1,
  canal: { side, from: start, w },
});
export const HOLLOWS: readonly Hollow[] = [
  // the stretches of the crown's streets that no cup overhangs and no channel crosses
  limb(0, 8202, 1.5, 14.7, 5.6, 0.38, [6.22, 5.52]),
  limb(1, 8030, 1.5, 11.5, 5.4, 0.38, [5.57, 5.12]),
  limb(2, 168, 1.5, 10.6, 4.9, 0.17, [4.7, 4.45]),
  limb(3, 8134, 1.5, 13.9, 4.2, 0.16),
  limb(4, 8174, 1.5, 12.1, 4.1, 0.16),
  // (each ends where its water, falling out beside its lower mouth, meets nothing but the still water)
  root(0, 3071, 5, 22.6, -1),
  root(1, 936, 3, 28, 1),
  root(2, 6544, 3, 30.8, 1),
  root(3, 3031, 2.5, 18.1, -1),
  root(4, 87, 6.4, 25, 1, "b"),
  root(5, 479, 6, 23.5, -1, "b", 6.2, 2.6),
  root(6, 61, 27, 49.6, 1),
];
const byWay = new Map<number, Hollow[]>();
for (const h of HOLLOWS) byWay.set(h.way, [...(byWay.get(h.way) ?? []), h]);
const NONE: readonly Hollow[] = [];
export const hollowsOn = (way: number): readonly Hollow[] => byWay.get(way) ?? NONE;

/** Half as wide as the groove a limb's glim channel lies in (burls.ts troughHalf). */
export const GUTTER = 0.85;
/** How far from the street's middle the glim in a hollow limb runs, `d` along the street. */
export const gutterAt = (h: Hollow, d: number) => mix(h.gutter!.at[0], h.gutter!.at[1], clamp((d - h.from) / (h.to - h.from)));
/** How far to a side of the street's middle the inside of the wall stands on the ground, by half the street's width: beyond the gutter where there is one. */
export const wallAt = (h: Hollow, half: number, side: number, d: number) => {
  if (!h.gutter) return half * (h.sort === "limb" ? 0.84 : 0.9);
  return side === h.gutter.side ? gutterAt(h, d) + GUTTER + 0.15 : half * 0.98;
};
/** The same at a height over the street: the wall leans in as it rises (hollow-grown.ts draws it so). */
export const wallOver = (h: Hollow, half: number, side: number, d: number, y: number) => {
  const up = clamp((y + 0.15) / (h.high + 0.15), 0, 0.98) ** 1.25;
  return wallAt(h, half, side, d) * Math.sqrt(1 - up * up) ** 0.8;
};
/** How high in the wall the knothole is out of which a root's canal wells. */
export const EYE = 1.8;
/** How far inside the two mouths a canal begins, and leaves through the foot of the wall: well behind their ragged edges. */
export const SPRING = 3.4;
export const outletOf = (h: Hollow) => 1.1 + h.canal!.w;
/** The canal's middle, to its side of the street's middle, and where the dry floor ends beside it. */
export const canalAt = (h: Hollow, half: number) => {
  const c = h.canal!;
  const trough = c.w * 0.66 + 0.1;
  const middle = wallAt(h, half, c.side, h.from) - trough - 0.12;
  return { middle, edge: middle - trough };
};
export const halfOf = (w: Way, d: number) => mix(w.w[0], w.w[1], w.long ? d / w.long : 0) / 2;

/**
 * Where walkers may put their feet across a street, `d` along it from its end a: how far to its two sides, in the way's
 * own direction. Out in the open that is the street's width less a hand; in a hollow the wall and the canal take their
 * share, and it narrows over the last steps before the mouth, so that nobody jumps aside.
 */
export const roomAt = (way: number, d: number, half: number): [number, number] => {
  const open = Math.max(0, half - 0.42);
  let [lo, hi] = [-open, open];
  for (const h of hollowsOn(way)) {
    const inside = smooth(h.from - 5.5, h.from - 0.8, d) * smooth(h.to + 5.5, h.to + 0.8, d);
    if (inside <= 0) continue;
    const free = (side: -1 | 1) => {
      const wall = h.gutter?.side === side ? gutterAt(h, d) - GUTTER - 0.35 : h.canal?.side === side ? canalAt(h, half).edge - 0.45 : wallAt(h, half, side, d) - 0.85;
      return Math.min(open, Math.max(0.2, wall));
    };
    lo = mix(lo, -free(-1), inside);
    hi = mix(hi, free(1), inside);
  }
  return [lo, hi];
};

/**
 * A point of a street: `d` along it, `x` to its side and `y` up. A street's line has corners; what stands beside it goes
 * round them evenly, or a wall would fold over itself on the inner side and gape on the outer one.
 */
export const inside = (w: Way, d: number, x: number, y: number): V3 => {
  const { p } = along(w.pts, d);
  const [a, b] = [along(w.pts, Math.max(0, d - 2.5)).p, along(w.pts, Math.min(w.long, d + 2.5)).p];
  const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
  const l = Math.hypot(dx, dz) || 1;
  return [p[0] + (dz / l) * x, p[1] + y, p[2] - (dx / l) * x];
};
