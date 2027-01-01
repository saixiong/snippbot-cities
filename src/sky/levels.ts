/**
 * Where the floors of every building are, read from how it is drawn: how high each one lies, and the
 * walls round it at that height. Houses and towers follow their own rules; the twenty places are by hand,
 * because each is built in its own way. In the building's own directions, from its foot. Nothing here draws.
 */
import {
  CASTLE,
  CASTLE_HOMES,
  CASTLE_TOWERS,
  courtHigh,
  ISLETS,
  LANDMARKS,
  NINE_HIGH,
  NOBLE_LOTS,
  platform,
  nobleHigh,
  rowsIn,
} from "./plan";
import type { Stuff } from "./kit";
import { BUILDING, type Building } from "./register";
import { areaOf, Body, depth, hull, type Loop, type P2 } from "./shape";

export interface Level {
  y: number;
  h: number;
  /** the walls round it, where one stands */
  loops: Loop[];
  /** and at the height of a head, where they lean in */
  heads: Loop[];
  /** where its walls were read; empty when they are said by hand, for nothing goes all the way round */
  cuts: number[];
  /** under the sky, with no walls */
  open?: boolean;
}
/** One floor before its walls are looked up. */
interface Row {
  y: number;
  h: number;
  /** where to cut, from the floor up; a little over it, when nothing is said */
  at?: number[];
  /** which of them are one room together: the coils of a snail's shell, two platforms and the rails between */
  whole?: (l: Loop) => boolean;
  /** what its walls are made of, where not everything is one */
  of?: Stuff[];
  /** which of the walls that are there count */
  only?: (l: Loop, x: number, z: number) => boolean;
  /** its outline, where nothing that is drawn goes all the way round */
  pts?: P2[];
  open?: boolean;
}
/** So many floors of the same height, one on the other. */
const rows = (y: number, high: number, n: number, more: Partial<Row> = {}) =>
  Array.from(
    { length: n },
    (_, i): Row => ({ y: y + (high * i) / n, h: high / n, ...more }),
  );
/** The floors of a slim tower, for every row of windows one. The rules are those of `towerFloors`. */
const inTower = (y: number, r: number, high: number, foot = 0): Row[] => {
  const top = high - r * 1.5;
  const lots: [to: number, long: number][] = [
    [high * 0.05, high * 0.05],
    [high * 0.09, high * 0.04],
    [top, top - high * 0.09],
  ];
  const out: Row[] = [];
  let from = 0;
  for (const [i, [to, long]] of lots.entries()) {
    if (i < 2 && long <= 1.2) continue; // no row of windows of its own
    out.push(...rows(from, to - from, rowsIn(long)));
    from = to;
  }
  if (high > 7)
    out.push(...rows(top, r * 1.6, rowsIn(r * 1.05), { at: [top + r * 0.7] }));
  return out.map((x) => ({
    ...x,
    y: x.y + y + foot,
    at: x.at?.map((v) => v + y + foot),
  }));
};
const disc = (r: number, x = 0, z = 0, n = 28): P2[] =>
  Array.from({ length: n }, (_, i): P2 => {
    const a = (i / n) * Math.PI * 2;
    return [x + Math.cos(a) * r, z + Math.sin(a) * r];
  });
const rect = (x0: number, x1: number, z0: number, z1: number): P2[] => [
  [x0, z0],
  [x1, z0],
  [x1, z1],
  [x0, z1],
];
const near =
  (...at: [number, number, number][]) =>
  (_: Loop, x: number, z: number) =>
    at.some(([a, b, r]) => Math.hypot(x - a, z - b) < r);
/** The lift hangs before the pier, and isn't a part of it. */
const pier = (_: Loop, __: number, z: number) => z < 12;
const big = (l: Loop) => l.area > 6;
/** The trunk alone, without its roots and the deck round them. */
const trunk = (l: Loop, x: number, z: number) =>
  l.area < 30 && Math.hypot(x, z) < 0.6;
const small = (l: Loop) => l.area < 9;
/** The coils of the shell and its door, and not the clock and the bottles in the yard. */
const coil = (l: Loop) => {
  const [x, z] = middle(l.pts);
  return l.area > 1.2 && Math.hypot(x + 0.4, z + 0.6) < 5.2;
};

const KEEP = near([0, -3, 0.6]);
const HALL = near(
  [0, -3, 0.6],
  [0, 6.5, 0.6],
  [-5.4, 6.5, 0.6],
  [5.4, 6.5, 0.6],
);
/** Where on its floor an added room stands, at the places whose highest floor lies under the sky. */
export const HUTS: Record<string, [x: number, z: number]> = {
  ...{ orrery: [0, 0], gardens: [0, -6] },
};
/** From the lowest up, as many as `PLACE_FLOORS` has. */
const PLACES: Record<string, () => Row[]> = {
  castle: () => [
    { y: 1.05, h: 5.9, only: HALL },
    { y: 6.95, h: 5.05, only: HALL },
    ...rows(12, 17, 4, { only: KEEP }),
    { y: 29, h: 4, at: [29.8, 31], only: KEEP },
    ...rows(33, 19, 5, { only: KEEP }),
    { y: 52, h: 3.6, at: [53, 54.4], only: KEEP },
    ...rows(55.6, 8, 2, { only: KEEP }),
  ],
  court: () => rows(0.35, nobleHigh(4) * 1.18, 3, { of: ["stone"] }),
  orrery: () => [{ y: 1.1, h: 4.4, at: [0.95], open: true }],
  station: () => {
    const y = platform().y;
    const inside = (l: Loop) => l.area > 4.5;
    return [
      ...rows(0.05, y - 0.45, 4, { only: inside }),
      { y: y + 0.36, h: 4.4, at: [y, y + 2], whole: (l) => l.area > 20 },
      { y: y + 4.76, h: 2.2, only: inside },
    ];
  },
  teapot: () => [
    { y: 0.55, h: 2.1, only: near([0, -0.6, 1]) },
    { y: 2.65, h: 2.5, only: near([0, -0.6, 1]) },
    { y: 5.15, h: 2, only: near([0, -0.6, 1]) },
  ],
  oddments: () => [
    // The mouth of the shell and the coil behind it, and not the snail that lies there.
    { y: 0.45, h: 2.3, at: [1.3], whole: coil, only: small },
    { y: 2.85, h: 2.3, whole: coil, of: ["metal"] },
    { y: 5.15, h: 2.3, whole: coil, of: ["metal"] },
  ],
  ninefold: () =>
    Array.from({ length: 9 }, (_, i) => ({
      y: 0.9 + i * NINE_HIGH,
      h: NINE_HIGH - 0.3,
    })),
  chandelier: () => [
    ...Array.from({ length: 6 }, (_, n): Row => {
      const y = -1.4 - (5 - n) * 3.1 - 2.7;
      return { y, h: 2.7 };
    }),
    { y: 0.05, h: 4.1 },
  ],
  baths: () => [
    { y: 0.5, h: 4.4, at: [1.2, 2.2] },
    { y: 4.9, h: 4, at: [5.2], only: near([0, -5.4, 0.6]) },
  ],
  steamhouse: () => rows(0.35, 5.2, 3),
  landing: () => [
    { y: 0.12, h: 2.5, at: [-0.2, 1.2], only: pier },
    { y: 2.62, h: 2.3, only: pier },
  ],
  kitchen: () => [
    { y: 0.32, h: 3.9, only: big },
    { y: 4.32, h: 2.7, pts: rect(-4.7, 4.7, -4.5, 0.5) },
  ],
  cogworks: () => rows(0.32, 5.1, 3),
  engine: () => [
    ...rows(0.32, 6, 2, { only: big }),
    { y: 6.5, h: 3, only: big },
    { y: 9.5, h: 3.2, only: big },
  ],
  steps: () => [
    ...rows(0, 12.5, 5).map((x) => ({
      ...{ ...x, at: [x.y + 1.9] },
      only: (l: Loop, _: number, z: number) => l.area > 5.5 || z < -6,
    })),
    { y: 12.5, h: 3.7, at: [13, 14.4] },
  ],
  windhouse: () => [
    ...rows(0.32, 20.9, 10),
    { y: 22.62, h: 2.7 },
    { y: 25.32, h: 1.7, pts: disc(2.35) },
  ],
  seedhouse: () => [
    { y: 0.32, h: 3.35, only: big },
    { y: 3.72, h: 4.4, pts: disc(3.5) },
  ],
  gardens: () => [
    { y: -2.4, h: 2.2, at: [-1.12] },
    { y: -0.35, h: 1.95, at: [0.9, 1.1] },
    { y: 3.06, h: 4.4, at: [2.6], only: near([0, -5.6, 1]), open: true },
  ],
  tree: () => rows(0.3, 11.6, 4, { of: ["plain"], only: trunk }),
  cistern: () => [{ y: -2.9, h: 4.5, only: (l) => l.area > 6 && l.area < 140 }],
};

/** What isn't a house or a place, by which part of the city it is in. */
const rowsOf = (b: Building): Row[] => {
  const h = b.house;
  if (h) {
    const y0 = h.shop ? 1.9 : 0.3;
    const [low, up] = h.walls;
    return [
      ...(h.shop ? [{ y: 0.3, h: 1.6 }] : []),
      ...rows(y0, low, rowsIn(low)),
      ...(up > 0 ? rows(y0 + low + 0.14, up, rowsIn(up)) : []),
    ];
  }
  const at = <T extends { x: number; z: number }>(all: readonly T[]) =>
    all.find((l) => Math.hypot(l.x - b.x, l.z - b.z) < 0.01);
  const lot = at(LANDMARKS);
  if (lot) return [{ y: 0, h: 2.7 }, ...inTower(2.7, lot.r, lot.high)];
  const great = at(NOBLE_LOTS);
  if (great) {
    const high = nobleHigh(great.seed);
    return rows(0.3 * 0.92, high * 0.92, rowsIn(high));
  }
  if (b.part === "wall")
    return b.w > 9 ? inTower(0, 2.4, 23) : inTower(0, 2, 17.5);
  if (b.part === "edge") return rows(0, 7.4, 4);
  if (b.part === "castle") {
    const [x, z] = [b.x - CASTLE[0], b.z - CASTLE[1]];
    const nth = CASTLE_HOMES.findIndex(
      (o) => Math.hypot(o.x - x, o.z - z) < 0.01,
    );
    if (nth >= 0) return rows(0.02, courtHigh(nth), rowsIn(courtHigh(nth)));
    const t = CASTLE_TOWERS.find((o) => Math.hypot(o[0] - x, o[1] - z) < 0.01)!;
    return inTower(0, t[2], t[3]);
  }
  // On the small rocks: two mills, a lighthouse with its cottages, and the observatory.
  const isle = ISLETS.findIndex((o) => Math.hypot(o.x - b.x, o.z - b.z) < 0.01);
  if (isle === 0 || isle === 1) return rows(0.1, 8.9, 5);
  if (isle === 2) return inTower(0, 1.8, 15);
  if (isle === 3)
    return [
      { y: 0.1, h: 2.9 },
      { y: 3.02, h: 2.9, pts: disc(3.3) },
    ];
  return [{ y: 0.05, h: 2.15 }];
};

function middle(p: readonly P2[]): P2 {
  const s = p.reduce((a, q) => [a[0] + q[0], a[1] + q[1]] as P2, [0, 0]);
  return [s[0] / p.length, s[1] / p.length];
}
/** Whether two outlines lie over one another. */
export const meet = (a: readonly P2[], b: readonly P2[], by = 0.05) =>
  a.some(([x, z]) => depth(b, x, z) > by) ||
  b.some(([x, z]) => depth(a, x, z) > by) ||
  depth(b, ...middle(a)) > by ||
  depth(a, ...middle(b)) > by;

/** What is one building though its parts don't touch. */
const APART = new Set(["steps", "landing", "gardens"]);
const LEAST = 1.15; // no room is smaller; chimneys and posts are
/** All its floors with the walls that are round them, from the lowest up. */
export function levelsOf(
  id: string,
  body: Body,
  /** rooms that were added at the top, and how high each is */
  more = { many: 0, each: 0 },
): Level[] {
  const place = PLACES[id] as (() => Row[]) | undefined;
  const all = place ? place() : rowsOf(BUILDING[id]);
  const last = all[all.length - 1];
  for (let i = 0; i < more.many; i++) {
    const y = last.y + last.h + i * more.each;
    const row = { ...last, y, h: more.each, at: undefined };
    // Over a place under the sky it is a house of its own.
    if (HUTS[id])
      Object.assign(row, { open: false, only: near([...HUTS[id], 0.5]) });
    all.push(row);
  }
  const stuffs = place
    ? (["stone", "metal", "plain", "glass"] as const)
    : (["stone"] as const);
  const cut = (row: Row, at: number[]): Loop[] => {
    if (row.pts) return [{ pts: row.pts, of: -1, area: areaOf(row.pts) }];
    const found = at
      .flatMap((y) => body.slice(y, row.of ?? stuffs))
      .filter((l) => l.area > LEAST)
      .filter((l) => !row.only || row.only(l, ...middle(l.pts)));
    const one = found.filter((l) => row.whole?.(l));
    if (one.length) {
      const pts = hull(one.flatMap((l) => l.pts));
      const rest = found.filter((l) => !one.includes(l));
      const parts = one.map((l) => l.of);
      found.splice(0, 99, { pts, of: -2, area: areaOf(pts), parts }, ...rest);
    }
    // What lies wholly in another is a wall or a table in the room, not a room.
    const out: Loop[] = [];
    for (const l of found.sort((a, b) => b.area - a.area))
      if (!out.some((o) => l.pts.every(([x, z]) => depth(o.pts, x, z) > -0.03)))
        out.push(l);
    // And what isn't joined to the rest is another thing in the garden.
    if (APART.has(id) || gate(id)) return out;
    const joined = [out[0]];
    for (let more = true; more; ) {
      more = false;
      for (const l of out)
        if (!joined.includes(l) && joined.some((o) => meet(o.pts, l.pts))) {
          joined.push(l);
          more = true;
        }
    }
    return joined.filter(Boolean);
  };
  return all.map((row): Level => {
    const low = row.at ?? [row.y + row.h * 0.2];
    let loops = cut(row, low);
    // A step, a balcony or a roof that goes on a little over this floor is no part of it.
    const tall = loops.filter(
      (l) => l.of < 0 || (body.tops[l.of] ?? Infinity) > row.y + row.h * 0.5,
    );
    if (!row.at && tall.length) loops = tall;
    const up = row.at || row.pts ? [] : cut(row, [row.y + row.h * 0.72]);
    const size = (all: Loop[]) => all.reduce((a, l) => a + l.area, 0);
    const heads = size(up) > size(loops) * 0.3 ? up : loops;
    const cuts = row.pts ? [] : low;
    return { y: row.y, h: row.h, loops, heads, cuts, open: row.open };
  });
}
/** A gate has two towers, and only its highest room goes from one to the other. */
const gate = (id: string) =>
  BUILDING[id]?.part === "wall" && BUILDING[id].w > 9;
