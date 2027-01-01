/**
 * Where the floors of every building are, read from how it is drawn: how high each lies, and the walls round it at that
 * height. Houses and the tall ones take their rows from the numbers that draw their windows; places from the walls that
 * go round them, or by hand where they are built in their own way. In the building's own frame. Nothing here draws.
 */
import type { Stuff } from "../kit";
import { rowsIn, SHOP_HIGH } from "../plan";
import type { Building } from "../register";
import { areaOf, Body, depth, hull, type Loop, type P2 } from "../shape";
import { sandOf } from "./arena";

export interface Level {
  y: number;
  h: number;
  /** the walls round it, where one stands */
  loops: Loop[];
  /** and at the height of a head, where they lean in */
  heads: Loop[];
  /** where its walls were read; empty when they are said by hand */
  cuts: number[];
  /** under the sky, with no walls */
  open?: boolean;
}
export interface Row {
  y: number;
  h: number;
  /** where to cut, from the floor up; a little over it, when nothing is said */
  at?: number[];
  of?: Stuff[];
  /** which of the walls that are there count */
  only?: (l: Loop, x: number, z: number) => boolean;
  /** its outline, where nothing drawn goes all the way round */
  pts?: P2[];
  open?: boolean;
}
export const rows = (y: number, high: number, n: number, more: Partial<Row> = {}) =>
  Array.from({ length: n }, (_, i): Row => ({ y: y + (high * i) / n, h: high / n, ...more }));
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
/** Places by hand, where the general reading of their walls would be wrong. Filled in as each is looked at. */
export const PLACE_ROWS: Record<string, (body: Body) => Row[]> = {
  // The Pit is open to the sky: its one floor is the sand, round, read from the sand itself; the rows are its walls.
  arena: (body) => {
    const s = sandOf(body);
    return [{ y: 0.12, h: 4, open: true, pts: disc(s.r * 0.97, s.x, s.z) }];
  },
};

const LEAST = 1.15; // no room is smaller; chimneys and posts are
const WALLED: readonly Stuff[] = ["stone"];

/** A place's floors, read from its walls: the biggest closed wall near its middle, and how high it goes. */
function placeRows(body: Body): Row[] {
  let best: { l: Loop; y: number } | null = null;
  for (const y of [0.9, 1.6, 2.6, 4]) {
    for (const l of body.slice(y, WALLED)) {
      if (l.area <= 6) continue;
      const [x, z] = middle(l.pts);
      if (Math.hypot(x, z) > 9) continue;
      if (!best || l.area > best.l.area) best = { l, y };
    }
    if (best) break;
  }
  if (!best) return [{ y: 0.3, h: 3, pts: disc(3) }];
  const top = body.tops[best.l.of] ?? 4;
  const high = Math.max(2.4, top - 0.4);
  const n = Math.max(1, Math.min(8, Math.round(high / 3.4)));
  return rows(0.3, high - 0.3, n, { of: [...WALLED] });
}
/** What isn't a place: houses and the tall ones. */
const rowsOf = (b: Building): Row[] => {
  const h = b.house;
  if (h) {
    const y0 = h.shop ? SHOP_HIGH : 0.3;
    const [low, up] = h.walls;
    return [
      ...(h.shop ? [{ y: 0.3, h: SHOP_HIGH - 0.3 }] : []),
      ...rows(y0, low, rowsIn(low)),
      ...(up > 0 ? rows(y0 + low, up, rowsIn(up)) : []),
    ];
  }
  return rows(0.3, b.high * 0.82 - 0.3, b.floors);
};

function middle(p: readonly P2[]): P2 {
  const s = p.reduce((a, q) => [a[0] + q[0], a[1] + q[1]] as P2, [0, 0]);
  return [s[0] / p.length, s[1] / p.length];
}
/** The middle of its area. */
export function heart(p: readonly P2[]): P2 {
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

/** The rows a building is read at, before its walls are looked up. */
export const rowsFor = (b: Building, body: Body): Row[] =>
  b.kind === "place" ? (PLACE_ROWS[b.id] ?? placeRows)(body) : rowsOf(b);

/** All its floors with the walls round them, from the lowest up. */
export function levelsOf(b: Building, body: Body): Level[] {
  const all = rowsFor(b, body);
  const stuffs: readonly Stuff[] = b.kind === "place" ? ["stone", "metal", "plain", "glass"] : WALLED;
  const cut = (row: Row, at: number[]): Loop[] => {
    if (row.pts) return [{ pts: row.pts, of: -1, area: areaOf(row.pts) }];
    const found = at
      .flatMap((y) => body.slice(y, row.of ?? stuffs))
      .filter((l) => l.area > LEAST)
      .filter((l) => !row.only || row.only(l, ...heart(l.pts)));
    // What lies wholly in another is a wall or a table in the room, not a room.
    const out: Loop[] = [];
    for (const l of found.sort((p, q) => q.area - p.area))
      if (!out.some((o) => l.pts.every(([x, z]) => depth(o.pts, x, z) > -0.03))) out.push(l);
    if (!out.length) return out;
    // And what isn't joined to the rest is another thing in the garden.
    const joined = [out[0]];
    for (let more = true; more; ) {
      more = false;
      for (const l of out)
        if (!joined.includes(l) && joined.some((o) => meet(o.pts, l.pts))) {
          joined.push(l);
          more = true;
        }
    }
    // A door frame or a step that touches the wall is no part of the room: what is much smaller than the room goes.
    return joined.filter((l) => l === joined[0] || l.area > joined[0].area * 0.2);
  };
  return all.map((row): Level => {
    const low = row.at ?? [row.y + row.h * 0.2];
    let loops = cut(row, low);
    // A step, a balcony or a roof that goes on a little over this floor is no part of it.
    const tall = loops.filter((l) => l.of < 0 || (body.tops[l.of] ?? Infinity) > row.y + row.h * 0.5);
    if (!row.at && tall.length) loops = tall;
    const up = row.at || row.pts ? [] : cut(row, [row.y + row.h * 0.72]);
    const size = (all: Loop[]) => all.reduce((a, l) => a + l.area, 0);
    const heads = size(up) > size(loops) * 0.3 ? up : loops;
    return { y: row.y, h: row.h, loops, heads, cuts: row.pts ? [] : low, open: row.open };
  });
}
export { hull };
