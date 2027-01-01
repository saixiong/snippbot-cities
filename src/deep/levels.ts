/**
 * Where the floors of every building are, read from how it is drawn: how high each one lies, and the
 * walls round it at that height. Houses and towers follow their own rules; the twenty-five places are by hand,
 * because each is built in its own way. In the building's own directions, from its foot. Nothing here draws.
 */
import { CLIFFS, floorsOf, LANDMARKS, rowsIn } from "./plan";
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
export const disc = (r: number, x = 0, z = 0, n = 28): P2[] =>
  Array.from({ length: n }, (_, i): P2 => {
    const a = (i / n) * Math.PI * 2;
    return [x + Math.cos(a) * r, z + Math.sin(a) * r];
  });
export const rect = (x0: number, x1: number, z0: number, z1: number): P2[] => [
  [x0, z0],
  [x1, z0],
  [x1, z1],
  [x0, z1],
];
const near =
  (...at: [number, number, number][]) =>
  (_: Loop, x: number, z: number) =>
    at.some(([a, b, r]) => Math.hypot(x - a, z - b) < r);
/** Where on its floor an added room stands, at the places whose highest floor lies under the sky. */
export const HUTS: Record<string, [x: number, z: number]> = {
  dangle: [0, -1],
};
/** Walls, and not the hearth, the drums and the frames that stand before them. */
const WALLS: Partial<Row> = { of: ["stone"] };
/** Under a roof of tin that is wide enough to stand up in. */
const TIN: Partial<Row> = { of: ["metal"], only: (l) => l.area > 20 };
/** From the lowest up, as many as `PLACE_FLOORS` has. The room a place is known for is the high one. */
const PLACES: Record<string, () => Row[]> = {
  // The two at the wheels stand over a gear room and a room for who has the night.
  dippers: () => [...rows(0.37, 4.6, 2, WALLS), { y: 4.97, h: 2.68, ...WALLS }],
  highpot: () => [
    { y: 0.37, h: 4.2, ...WALLS },
    ...rows(4.57, 8.6, 3, WALLS),
    // A gable is two slopes and two ends, and none of them goes round.
    { y: 13.92, h: 2.6, pts: rect(-5.2, 5.2, -6.3, -2.9) },
  ],
  hammers: () => [
    { y: 0.37, h: 4.1, ...WALLS },
    ...rows(4.47, 5.4, 2, WALLS),
    { y: 9.93, h: 2.6, ...TIN },
  ],
  crusher: () => {
    const hall = { ...WALLS, only: near([0, -4.8, 0.5]) };
    return [{ y: 0.37, h: 3.3, ...hall }, ...rows(3.67, 4.9, 2, hall)];
  },
  // The hall and the furnace are one room twice over; then only the furnace goes on.
  smelter: () => [
    { y: 0.37, h: 4.5, ...WALLS },
    { y: 4.87, h: 2.95, ...WALLS },
    ...rows(7.95, 5.2, 2, WALLS),
  ],
  cutter: () => [
    { y: 0.37, h: 3.6, ...WALLS },
    ...rows(3.97, 5.3, 2, WALLS),
    { y: 9.33, h: 2.8, ...TIN },
  ],
  lungs: () => [
    { y: 0.37, h: 3.9, ...WALLS },
    ...rows(4.27, 10.4, 4, WALLS),
    { y: 14.75, h: 2.6, of: ["metal"], only: near([0, -5.4, 0.5]) },
  ],
  hoist: () => {
    const hall = { ...WALLS, only: near([0, -4.6, 0.5]) };
    return [{ y: 0.37, h: 3.1, ...hall }, ...rows(3.47, 3.8, 2, hall)];
  },
  glass: () => [{ y: 0.37, h: 3.4, ...WALLS }, ...rows(3.77, 5.1, 2, WALLS)],
  // The drops fall on the ground floor; the face looks out of the second box; the last is under the hat.
  clock: () => [
    { y: 0.37, h: 3.6, ...WALLS },
    ...rows(3.97, 5.3, 2, WALLS),
    ...rows(9.35, 8.3, 3, WALLS),
    { y: 17.74, h: 2.6, ...TIN },
  ],
  engine: () => [
    { y: 0.37, h: 4.2, ...WALLS },
    ...rows(4.57, 6.6, 2, WALLS),
    { y: 11.33, h: 2.9, ...TIN },
  ],
  sluice: () => rows(0.37, 4.9, 2, WALLS),
  // Two floors in the house of the stokers, and two in the belly of the boiler over it.
  boiler: () => {
    const belly = { ...WALLS, only: near([0, -0.4, 0.5]) };
    return [
      ...rows(0.37, 6, 2, { ...WALLS, only: near([0, -4.8, 0.5]) }),
      { y: 6.45, h: 3.2, ...belly },
      { y: 9.65, h: 2.4, ...belly },
    ];
  },
  spit: () => rows(0.37, 5.5, 2, WALLS),
  lifts: () => [{ y: 0.37, h: 3.4, ...WALLS }, ...rows(3.77, 17.5, 7, WALLS)],
  foundry: () => [
    { y: 0.37, h: 4, ...WALLS },
    { y: 4.37, h: 2.85, ...WALLS },
    { y: 7.33, h: 2.4, ...TIN },
  ],
  dock: () => [
    { y: 0.37, h: 3.6, ...WALLS },
    ...rows(3.97, 23.3, 9, WALLS),
    { y: 27.8, h: 3.3, ...WALLS },
  ],
  scales: () => [
    { y: 0.37, h: 3.2, ...WALLS },
    ...rows(3.57, 4.3, 2, WALLS),
    ...rows(7.93, 4.3, 2, WALLS),
  ],
  edges: () => [
    { y: 0.37, h: 3.3, ...WALLS },
    ...rows(3.67, 4.6, 2, WALLS),
    { y: 8.32, h: 2.6, pts: rect(-5.9, 5.9, -5.5, -1.3) },
  ],
  helm: () => [
    { y: 0.37, h: 3.6, ...WALLS },
    { y: 3.97, h: 2.7, ...WALLS },
    { y: 6.67, h: 2.1, ...WALLS },
  ],
  // Three boxes on one another, each a little turned.
  patent: () => [
    { y: 0.37, h: 3.1, ...WALLS },
    { y: 3.47, h: 2.35, ...WALLS },
    ...rows(5.95, 4.9, 2, WALLS),
    ...rows(10.95, 4.3, 2, WALLS),
  ],
  bazaar: () => [
    { y: 0.37, h: 2.6, ...WALLS },
    { y: 2.97, h: 2.3, ...WALLS },
    ...rows(5.33, 4.5, 2, WALLS),
  ],
  // The dark beds are inside the second terrace, the house stands on the third, and one sleeps in the cap.
  mushrooms: () => [
    { y: 0.37, h: 2.9, at: [2.6], of: ["stone"], only: (l) => l.area > 90 },
    { y: 4.83, h: 3.4, ...WALLS },
    { y: 8.33, h: 2.6, of: ["plain"] },
  ],
  // It is a long way from the second floor to the third.
  ladder: () => [
    { y: 0.37, h: 3.2, ...WALLS },
    { y: 3.57, h: 2.7, ...WALLS },
    { y: 40.02, h: 2.55, ...WALLS },
  ],
  // From below: two of the lower box, two of the upper one, and the platform on the edge where one gets in.
  dangle: () => [
    ...rows(-17.15, 4.3, 2, WALLS),
    ...rows(-12.72, 5.2, 2, WALLS),
    { y: 0.52, h: 2.4, at: [0.3], ...TIN, open: true },
  ],
};

/** What isn't a place: houses, the tall ones, and the dwellings at the bridges' ends. */
const rowsOf = (b: Building): Row[] => {
  const h = b.house;
  if (h) {
    return floorsOf(h).map(([y, high]) => ({ y, h: high }));
  }
  const at = <T extends { x: number; z: number }>(all: readonly T[]) =>
    all.find((l) => Math.hypot(l.x - b.x, l.z - b.z) < 0.01);
  const tall = at(LANDMARKS);
  if (tall) return rows(0.3, tall.high * 0.82 - 0.3, b.floors);
  const c = at(CLIFFS)!;
  return rows(0.3, c.high - 0.3, rowsIn(c.high - 0.3));
};

function middle(p: readonly P2[]): P2 {
  const s = p.reduce((a, q) => [a[0] + q[0], a[1] + q[1]] as P2, [0, 0]);
  return [s[0] / p.length, s[1] / p.length];
}
/** The middle of its area. A corner more or less along a straight wall, as rounding gives or takes, doesn't move it. */
function heart(p: readonly P2[]): P2 {
  let [x, z, sum] = [0, 0, 0];
  for (let i = 0; i < p.length; i++) {
    const [a, b] = [p[i], p[(i + 1) % p.length]];
    const w = a[0] * b[1] - b[0] * a[1];
    x += (a[0] + b[0]) * w;
    z += (a[1] + b[1]) * w;
    sum += 3 * w;
  }
  return Math.abs(sum) < 1e-9 ? middle(p) : [x / sum, z / sum];
}
/** Whether two outlines lie over one another. */
export const meet = (a: readonly P2[], b: readonly P2[], by = 0.05) =>
  a.some(([x, z]) => depth(b, x, z) > by) ||
  b.some(([x, z]) => depth(a, x, z) > by) ||
  depth(b, ...middle(a)) > by ||
  depth(a, ...middle(b)) > by;

/** What is one building though its parts don't touch. */
const APART = new Set<string>([]);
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
      Object.assign(row, {
        ...{ open: false, of: undefined },
        only: near([...HUTS[id], 0.5]),
      });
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
      .filter((l) => !row.only || row.only(l, ...heart(l.pts)));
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
    if (APART.has(id)) return out;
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
