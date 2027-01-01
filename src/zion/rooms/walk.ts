/**
 * People indoors go about: now and then one who stands leaves their spot, walks to a thing of the room (a shelf, the
 * water jar, the hearth, somebody to talk to), stays there a while and walks back, on the room's walking grid. A pure
 * function of time (as stroll.ts is for the streets of the finished cities), so any moment can be drawn and checked:
 * who sits or lies stays put.
 */
import { cos, dice, sin } from "../base";
import { CATALOG, cornersOf, overlap, type Act, type Room } from "./layout";
import type { Placed } from "./people";

type Pt = [number, number];
/** A* on a room's grid, eight ways, no cutting of corners; then needless turns taken out by line of sight. */
export function way(g: Room["grid"], from: Pt, to: Pt): Pt[] | null {
  const cell = ([x, z]: Pt): Pt => [Math.floor((x - g.x0) / g.step), Math.floor((z - g.z0) / g.step)];
  const ok = (i: number, j: number) => i >= 0 && j >= 0 && i < g.n && j < g.m && !!g.free[i + j * g.n];
  // Start and end may be a little off the free squares: the nearest free one within two squares.
  const snap = (p: Pt): Pt | null => {
    const [i, j] = cell(p);
    let best: Pt | null = null;
    let d = Infinity;
    for (let a = -2; a <= 2; a++)
      for (let b = -2; b <= 2; b++)
        if (ok(i + a, j + b) && a * a + b * b < d) [d, best] = [a * a + b * b, [i + a, j + b]];
    return best;
  };
  const s = snap(from);
  const e = snap(to);
  if (!s || !e) return null;
  const key = (i: number, j: number) => i + j * g.n;
  const cost = new Map<number, number>([[key(...s), 0]]);
  const prev = new Map<number, number>();
  const open: [number, number, number][] = [[0, s[0], s[1]]];
  const h = (i: number, j: number) => Math.hypot(i - e[0], j - e[1]);
  let found = false;
  for (let guard = 0; open.length && guard < 20000; guard++) {
    let bi = 0;
    for (let k = 1; k < open.length; k++) if (open[k][0] < open[bi][0]) bi = k;
    const [, i, j] = open.splice(bi, 1)[0];
    if (i === e[0] && j === e[1]) {
      found = true;
      break;
    }
    const c0 = cost.get(key(i, j))!;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const [ni, nj] = [i + a, j + b];
      if (!ok(ni, nj) || (a && b && (!ok(i + a, j) || !ok(i, j + b)))) continue;
      const c = c0 + (a && b ? 1.414 : 1);
      if (c < (cost.get(key(ni, nj)) ?? Infinity)) {
        cost.set(key(ni, nj), c);
        prev.set(key(ni, nj), key(i, j));
        open.push([c + h(ni, nj), ni, nj]);
      }
    }
  }
  if (!found) return null;
  const cells: Pt[] = [];
  for (let k: number | undefined = key(...e); k !== undefined; k = prev.get(k)) cells.unshift([k % g.n, Math.floor(k / g.n)]);
  const at = ([i, j]: Pt): Pt => [g.x0 + (i + 0.5) * g.step, g.z0 + (j + 0.5) * g.step];
  // Straighten: keep a corner only where the line from the last kept one would cross a blocked square.
  const clear = (p: Pt, q: Pt) => {
    const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) * 2) + 1;
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const [i, j] = [Math.round(p[0] + (q[0] - p[0]) * t), Math.round(p[1] + (q[1] - p[1]) * t)];
      if (!ok(i, j)) return false;
    }
    return true;
  };
  const out: Pt[] = [cells[0]];
  for (let k = 1; k < cells.length; k++) if (k === cells.length - 1 || !clear(out[out.length - 1], cells[k + 1])) out.push(cells[k]);
  return [from, ...out.map(at).slice(1, -1), to];
}

export interface Moving {
  x: number;
  z: number;
  face: number;
  /** walking: how far along the gait (for the pose); null when standing at something */
  stride: number | null;
  act: Act;
}
interface Errand {
  period: number;
  stay: number;
  go: Pt[];
  back: Pt[];
  len: number;
  there: { x: number; z: number; face: number; act: Act };
}
const SPEED = 0.48;
const plans = new WeakMap<Placed, Errand | null>();
const lengthOf = (p: Pt[]) => p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0);
const along = (p: Pt[], d: number): { at: Pt; face: number } => {
  for (let i = 1; i < p.length; i++) {
    const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    if (d <= l || i === p.length - 1) {
      const t = l ? Math.min(1, d / l) : 1;
      return { at: [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t], face: Math.atan2(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) };
    }
    d -= l;
  }
  return { at: p[p.length - 1], face: 0 };
};

/** The errand of one who stands: a thing of the room to go to, the way there and back, or none. */
function errandOf(q: Placed, room: Room, others: Placed[]): Errand | null {
  if (q.seat > 0 || q.act === "lie" || q.act === "fight" || q.act === "cheer") return null;
  const seed = dice(q.x * 13.1 + q.z * 7.7 + q.person.id.length);
  if (seed < 0.35) return null;
  const spots: { x: number; z: number; face: number; act: Act }[] = [];
  for (const it of room.items) {
    for (const u of CATALOG[it.name]?.use ?? []) {
      if ((u.up ?? 0) > 0) continue;
      const [c, s] = [cos(it.face), sin(it.face)];
      const x = it.x + u.at[0] * c + u.at[1] * s;
      const z = it.z - u.at[0] * s + u.at[1] * c;
      if (Math.hypot(x - q.x, z - q.z) < 1) continue;
      if (others.some((o) => o !== q && Math.hypot(o.x - x, o.z - z) < 0.6)) continue;
      spots.push({ x, z, face: Math.atan2(it.x - x, it.z - z), act: u.act === "sell" ? "stand" : u.act });
    }
  }
  if (!spots.length) return null;
  const there = spots[Math.floor(dice(seed * 91) * spots.length)];
  const go = way(room.grid, [q.x, q.z], [there.x, there.z]);
  if (!go || go.length < 2) return null;
  const len = lengthOf(go);
  if (len > 9) return null;
  // The whole way, every tenth of a unit: past every thing (but what one stands at), on a free square.
  const solid = room.items.filter((it) => !CATALOG[it.name]?.flat && it.rest !== "ceiling").map((it) => cornersOf(it));
  const g = room.grid;
  for (let k = 0, n = Math.ceil(len / 0.1); k <= n; k++) {
    const [x, z] = along(go, Math.min(len, k * 0.1)).at;
    const me: [number, number][] = [[x - 0.08, z - 0.08], [x + 0.08, z - 0.08], [x + 0.08, z + 0.08], [x - 0.08, z + 0.08]];
    if (solid.some((c) => overlap(me, c))) return null;
    const [i, j] = [Math.floor((x - g.x0) / g.step), Math.floor((z - g.z0) / g.step)];
    if (!(i >= 0 && j >= 0 && i < g.n && j < g.m && g.free[i + j * g.n])) return null;
  }
  return { period: 26 + dice(seed * 3) * 22, stay: 6 + dice(seed * 5) * 6, go, back: [...go].reverse(), len, there };
}

/** Where a person is at time t, and whether they are walking. */
export function moving(q: Placed, room: Room, others: Placed[], t: number): Moving {
  let e = plans.get(q);
  if (e === undefined) plans.set(q, (e = errandOf(q, room, others)));
  const home = { x: q.x, z: q.z, face: q.face, stride: null, act: q.act };
  if (!e) return home;
  const walkT = e.len / SPEED;
  const phase = (t + dice(q.x * 3.3 + q.z) * e.period) % e.period;
  // At home most of the round; then out, a stay at the thing, and back.
  const leave = e.period - (2 * walkT + e.stay);
  if (phase < leave) return home;
  const p = phase - leave;
  if (p < walkT) {
    const a = along(e.go, p * SPEED);
    return { x: a.at[0], z: a.at[1], face: a.face, stride: p * SPEED, act: "stand" };
  }
  if (p < walkT + e.stay) return { ...e.there, stride: null };
  const a = along(e.back, (p - walkT - e.stay) * SPEED);
  return { x: a.at[0], z: a.at[1], face: a.face, stride: (p - walkT - e.stay) * SPEED, act: "stand" };
}
