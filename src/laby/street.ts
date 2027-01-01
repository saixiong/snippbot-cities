/** Where people walk, kept in cells, so that what grows can keep out of their way. */
import { mix, type V3 } from "./base";
import { WAYS } from "./net";
import { BOUGHS } from "./plan";

const CELL = 8;
/** what a missing cell gives: one empty list, not a new one at every question */
const NONE: never[] = [];
/** within c of each other seen from above: a squared test first that only rules out what is clearly beyond, then the
 * same Math.hypot as before (so no answer near the edge changes) */
const within = (dx: number, dz: number, c: number) => dx * dx + dz * dz <= c * c * 1.0001 + 1e-9 && Math.hypot(dx, dz) < c;
const streets = new Map<number, { p: V3; w: number; id: number; always: boolean }[]>();
/** a cell's number (no strings made for every question: this is asked hundreds of thousands of times) */
const num = (i: number, j: number, k: number) => ((i + 512) * 1024 + (j + 512)) * 1024 + (k + 512);
const key = (p: V3) => num(Math.floor(p[0] / CELL), Math.floor(p[1] / CELL), Math.floor(p[2] / CELL));
// Homes, places and decks add their ways after net.ts has run: the cells are filled (again) whenever there are more
// ways than when they were last filled, so the answer never depends on which module happened to load first.
let filled = 0;
const fill = () => {
  if (filled === WAYS.length) return;
  for (let n = filled; n < WAYS.length; n++) {
    const w = WAYS[n];
    w.pts.forEach((p, i) => {
      const k = key(p);
      const v = { p, w: mix(w.w[0], w.w[1], i / (w.pts.length - 1)) / 2, id: w.id, always: w.hours === "always" };
      const l = streets.get(k);
      if (l) l.push(v);
      else streets.set(k, [v]);
    });
  }
  filled = WAYS.length;
};
/** Whether something here would hang in the way of those who walk. */
export const inTheWay = (p: V3, r = 0.3) => {
  fill();
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++)
      for (let k = -1; k <= 1; k++)
        for (const s of streets.get(num(Math.floor(p[0] / CELL) + i, Math.floor(p[1] / CELL) + j, Math.floor(p[2] / CELL) + k)) ?? NONE)
          if (p[1] > s.p[1] - r - 0.2 && p[1] < s.p[1] + 2.6 + r && within(p[0] - s.p[0], p[2] - s.p[2], s.w + r + 0.35)) return true;
  return false;
};
/** The broad tops of the boughs, in cells as well: each point with how far its top reaches to the side. */
const TOP = 16;
const tops = new Map<number, { p: V3; r: number }[]>();
for (const b of BOUGHS)
  b.pts.forEach((p, i) => {
    const k = num(Math.floor(p[0] / TOP), Math.floor(p[1] / TOP), Math.floor(p[2] / TOP));
    const v = { p, r: b.half(i / b.pts.length) * 0.78 };
    const l = tops.get(k);
    if (l) l.push(v);
    else tops.set(k, [v]);
  });
/**
 * Whether the ground goes on beside an edge: another street open all day (not `self`), or a bough's broad top, lies at
 * about the same height within a step of this point.
 */
export const groundBeside = (p: V3, self: number) => {
  fill();
  const [ci, cj, ck] = [Math.floor(p[0] / CELL), Math.floor(p[1] / CELL), Math.floor(p[2] / CELL)];
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++)
      for (let k = -1; k <= 1; k++)
        for (const s of streets.get(num(ci + i, cj + j, ck + k)) ?? NONE)
          if (s.id !== self && s.always && Math.abs(s.p[1] - p[1]) < 1.5 && within(p[0] - s.p[0], p[2] - s.p[2], s.w + 0.6)) return true;
  const [ti, tj, tk] = [Math.floor(p[0] / TOP), Math.floor(p[1] / TOP), Math.floor(p[2] / TOP)];
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++)
      for (let k = -1; k <= 1; k++)
        for (const t of tops.get(num(ti + i, tj + j, tk + k)) ?? NONE)
          if (Math.abs(t.p[1] - p[1]) < 2 && within(p[0] - t.p[0], p[2] - t.p[2], t.r)) return true;
  return false;
};
