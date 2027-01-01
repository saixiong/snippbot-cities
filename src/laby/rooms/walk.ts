/**
 * People indoors go from thing to thing: after 5 to 13 seconds at one, each walks to another free spot of use on the
 * same floor, one time in three to somebody else for a talk. Paths are searched on the floor's walking grid (A*,
 * eight ways, no corners cut), at most two searches a picture; those left wait their turn. Who sleeps, sits in a bed or
 * bathes stays. The same building and hour start from the same spots (`people.ts`); the walking is only the picture.
 */
import { dice } from "../base";
import { depthIn, entries, floorAt, grid, inTheWay, standable, type Act, type Inside, type Post, type Room } from "./plan";
import type { Placed } from "./people";

export interface Walker {
  base: Placed;
  room: number;
  x: number;
  z: number;
  y: number;
  turn: number;
  act: Act;
  at?: string;
  on?: boolean;
  /** seconds of the clock when it moves on */
  until: number;
  path: [number, number][];
  /** where it goes, and what it will do there */
  goal: { post: Post | null; act: Act; turn: number; at?: string; on?: boolean; seat: number } | null;
  walked: number;
  /** waiting for a path search */
  asks: boolean;
  /** where the walk now under way began, and the thing it left */
  from: [number, number] | null;
  left?: string;
  /**
   * A way to another place of the hour, walked, never jumped: out to the stair or door of this floor ("out"), then from
   * where that stair comes up on the new floor to the new spot ("in"). `to` null: it leaves and goes out of sight there.
   */
  trip?: { stage: "out" | "stair" | "in"; to: Placed | null; stair?: { from: [number, number, number]; end: [number, number, number]; left: number; all: number } };
  /** gone out of sight at the stair or door: dropped at the next step */
  gone?: boolean;
}
const SPEED = 0.95;
/** a person's width, and a little, from what one passes */
export const WIDE = { wall: 0.2, keep: 0.19, thing: 0.17 };
const SEAT: Partial<Record<Act, number>> = { sit: 0.22, eat: 0.22, talk: 0.22, lie: 0.3, bathe: 0.05, read: 0.22 };
const stays = (w: Walker) => !w.trip && (w.base.asleep || w.act === "lie" || w.act === "bathe" || w.base.mat);

type Grid = ReturnType<typeof grid>;
/** A path on a floor's grid from one point to another, as points; null if there is none. */
export const pathOn = (g: Grid, from: [number, number], to: [number, number], clear?: (x: number, z: number) => boolean): [number, number][] | null => {
  const { n, x0, z0, step, free, part, size } = g;
  /** a straight step from a point to a square passes nothing (`clear` says what is free for a person's middle) */
  const straight = (p: [number, number], q: [number, number]) => {
    if (!clear) return true;
    const k = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.05);
    for (let s = 1; s < k; s++) if (!clear(p[0] + ((q[0] - p[0]) * s) / k, p[1] + ((q[1] - p[1]) * s) / k)) return false;
    return true;
  };
  const cell = ([x, z]: [number, number]) => {
    // the nearest free square of a piece of floor big enough to walk on, reached in a straight line
    let best = -1;
    let bd = 1.2;
    const [ci, cj] = [Math.round((x - x0) / step), Math.round((z - z0) / step)];
    const s = Math.ceil(1.2 / step);
    for (let i = ci - s; i <= ci + s; i++)
      for (let j = cj - s; j <= cj + s; j++) {
        if (i < 0 || j < 0 || i >= n || j >= n || !free[i * n + j] || size[part[i * n + j]] < 4) continue;
        const d = Math.hypot(x0 + i * step - x, z0 + j * step - z);
        if (d < bd && straight([x, z], [x0 + i * step, z0 + j * step])) [bd, best] = [d, i * n + j];
      }
    return best;
  };
  const [a, b] = [cell(from), cell(to)];
  if (a < 0 || b < 0 || part[a] !== part[b]) return null;
  const g2 = new Float32Array(n * n).fill(Infinity);
  const prev = new Int32Array(n * n).fill(-1);
  const shut = new Uint8Array(n * n);
  const h = (k: number) => {
    const [di, dj] = [Math.abs(Math.floor(k / n) - Math.floor(b / n)), Math.abs((k % n) - (b % n))];
    return Math.max(di, dj) + 0.414 * Math.min(di, dj);
  };
  // a small heap of [f, cell]
  const heap: [number, number][] = [[h(a), a]];
  g2[a] = 0;
  const push = (e: [number, number]) => {
    heap.push(e);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const [l, r] = [i * 2 + 1, i * 2 + 2];
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  while (heap.length) {
    const [, c] = pop();
    if (c === b) break;
    if (shut[c]) continue;
    shut[c] = 1;
    const [ci, cj] = [Math.floor(c / n), c % n];
    for (let di = -1; di <= 1; di++)
      for (let dj = -1; dj <= 1; dj++) {
        if (!di && !dj) continue;
        const [i, j] = [ci + di, cj + dj];
        if (i < 0 || j < 0 || i >= n || j >= n) continue;
        const k = i * n + j;
        if (!free[k] || shut[k]) continue;
        // no corner cut: a step aslant needs both squares beside it free
        if (di && dj && (!free[ci * n + j] || !free[i * n + cj])) continue;
        const ng = g2[c] + (di && dj ? 1.414 : 1);
        if (ng < g2[k]) {
          g2[k] = ng;
          prev[k] = c;
          push([ng + h(k), k]);
        }
      }
  }
  if (prev[b] < 0 && a !== b) return null;
  const cells: number[] = [];
  for (let c = b; c >= 0 && c !== a; c = prev[c]) cells.push(c);
  cells.reverse();
  const pts: [number, number][] = cells.map((c) => [x0 + Math.floor(c / n) * step, z0 + (c % n) * step]);
  // needless turns out: keep a point only where the line of sight from the last kept one is broken
  const sees = (p: [number, number], q: [number, number]) => {
    const steps = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / (step * 0.25));
    for (let s = 1; s < steps; s++) {
      const [x, z] = [p[0] + ((q[0] - p[0]) * s) / steps, p[1] + ((q[1] - p[1]) * s) / steps];
      // all four squares round the point are free, so the line passes nothing between two of them
      const [fi, fj] = [Math.floor((x - x0) / step), Math.floor((z - z0) / step)];
      for (const [i, j] of [[fi, fj], [fi + 1, fj], [fi, fj + 1], [fi + 1, fj + 1]])
        if (i < 0 || j < 0 || i >= n || j >= n || !free[i * n + j]) return false;
    }
    return true;
  };
  const out: [number, number][] = [];
  let last: [number, number] = from;
  for (let i = 0; i < pts.length; i++) {
    const next = pts[i + 1] ?? to;
    if (!sees(last, next)) {
      out.push(pts[i]);
      last = pts[i];
    }
  }
  out.push(to);
  // the whole way, step by step, by the same test: a walk that would pass anything is not walked
  let p0 = from;
  for (const q of out) {
    if (!straight(p0, q)) return null;
    p0 = q;
  }
  return out;
};

export class Indoors {
  /** `blind`: for the checks only, a walker that trusts its grid and looks at nothing on the way (a planted fault);
   *  `jump`: also for the checks, the old way, where one who moves to another floor or to bed is put there at once */
  constructor(private o: { blind?: boolean; jump?: boolean; quickStair?: boolean; bedAtOnce?: boolean } = {}) {}
  private walkers = new Map<string, Walker>();
  private grids = new Map<number, Grid>();
  private inside: Inside | null = null;
  /**
   * Take the people of a new hour. Who stays on, stays where they are, the same walker. Who is to be on another floor,
   * fall asleep or wake walks there (`trip`); who comes walks in from the stair or door, who goes walks out to it and
   * goes out of sight there. Only the first people of an opening stand at once where they are.
   */
  sync(inside: Inside, placed: Placed[], time: number) {
    const first = this.inside !== inside;
    if (first) {
      this.walkers.clear();
      this.grids.clear();
      this.inside = inside;
    }
    const keep = new Map<string, Walker>();
    for (const p of placed) {
      const had0 = this.walkers.get(p.folk.id);
      const had = this.o.jump && had0 && (had0.room !== p.room || had0.base.asleep !== p.asleep) ? undefined : had0;
      if (had && !had.gone) {
        if (had.trip?.to && had.trip.to.room === p.room && had.trip.to.asleep === p.asleep) {
          // on the way already: on to the new spot
          had.trip.to = p;
        } else if (had.room === p.room && !p.asleep && !had.base.asleep && !had.trip) had.base = p;
        else {
          // to another floor, or to bed, or up from it: walked
          had.trip = { stage: had.room === p.room ? "in" : "out", to: p };
          had.path = [];
          had.goal = null;
          if (had.act === "lie") had.act = "stand";
        }
        keep.set(p.folk.id, had);
        continue;
      }
      const w: Walker = {
        ...{ base: p, room: p.room, x: p.x, z: p.z, y: p.y, turn: p.turn, act: p.act, at: p.at, on: p.on },
        ...{ until: time + 5 + dice(p.folk.seed * 13 + time) * 8, path: [], goal: null, walked: 0, asks: false, from: null },
      };
      // `bedAtOnce` (a planted fault, the old way): one who comes asleep was put in bed at once
      if (!first && (!p.asleep || !this.o.bedAtOnce)) {
        // one who comes in comes up the stair or in at the door of the floor, and walks to the spot (to bed too, and
        // lies down there)
        const [x, z] = this.wayOf(inside.rooms[p.room], p.room > 0 ? p.room - 1 : "door");
        Object.assign(w, { x, z, y: floorAt(inside.rooms[p.room], x, z), act: "walk" as Act, at: undefined, on: false, trip: { stage: "in", to: p } });
      }
      keep.set(p.folk.id, w);
    }
    // who is no longer here walks out (an opening's own people of the last building are dropped with it)
    if (!first)
      for (const [id, w] of this.walkers)
        if (!keep.has(id) && !w.gone) {
          if (!w.trip || w.trip.to) {
            w.trip = { stage: "out", to: null };
            w.path = [];
            w.goal = null;
          }
          keep.set(id, w);
        }
    this.walkers = keep;
  }
  /** Where one comes in or goes out on a floor: the stair toward another floor, or the door (else the way down). */
  private wayOf(room: Room, toward: number | "door"): [number, number] {
    const s = this.inside!;
    if (toward === "door" && (room.door || room.i === 0)) return entries({ stairs: [], door: s.shape.door }, room)[0] ?? [room.mx, room.mz];
    const down = toward === "door" ? true : toward < room.i;
    const st = s.stairs.find((q) => (down ? q.to === room.i && q.from === room.i - 1 : q.from === room.i && q.to === room.i + 1));
    if (!st) return entries({ stairs: [], door: s.shape.door }, room)[0] ?? [room.mx, room.mz];
    const pts = entries({ stairs: [st] }, room);
    return pts[pts.length - 1] ?? [room.mx, room.mz];
  }
  list() {
    return [...this.walkers.values()];
  }
  private gridOf(i: number) {
    let g = this.grids.get(i);
    // a walker keeps a person's width from walls, keep-outs and things
    if (!g && this.inside) this.grids.set(i, (g = grid(this.inside.rooms[i], 0.2, WIDE)));
    return g!;
  }
  step(dt: number, time: number) {
    const s = this.inside;
    if (!s) return;
    let searches = 0;
    for (const [id, w] of this.walkers) if (w.gone) this.walkers.delete(id);
    const all = this.list();
    for (const w of all) {
      if (stays(w)) continue;
      if (w.trip?.stage === "stair" && w.trip.stair) {
        const st = w.trip.stair;
        st.left -= dt;
        const k = Math.min(1, 1 - st.left / st.all);
        const [a, b] = [st.from, st.end];
        w.turn = Math.atan2(b[0] - a[0], b[2] - a[2]);
        if (st.left > 0) Object.assign(w, { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, z: a[2] + (b[2] - a[2]) * k });
        else {
          Object.assign(w, { room: w.trip.to!.room, x: b[0], y: b[1], z: b[2] });
          w.trip = { stage: "in", to: w.trip.to };
          w.path = [];
        }
        continue;
      }
      if (w.trip && !w.path.length) {
        // a trip: out to the way off this floor, then from where it comes up to the new spot
        const room = s.rooms[w.room];
        const to = w.trip.to;
        const aim: [number, number] = w.trip.stage === "out" ? this.wayOf(room, to ? to.room : room.door || room.i === 0 ? "door" : room.i - 1) : [to!.x, to!.z];
        if (Math.hypot(aim[0] - w.x, aim[1] - w.z) < 0.3) {
          if (w.trip.stage === "out") {
            if (!to) {
              // gone out of sight on the stair or through the door
              w.gone = true;
              continue;
            }
            const next = s.rooms[to.room];
            const [x, z] = this.wayOf(next, w.room);
            if (this.o.quickStair) {
              // the planted fault, the old way: on the next floor in the same picture
              Object.assign(w, { room: to.room, x, z, y: floorAt(next, x, z) });
              w.trip = { stage: "in", to };
            } else {
              // on the stair, about two seconds a floor, up or down it
              const all = 2 * Math.max(1, Math.abs(to.room - w.room));
              w.trip = { stage: "stair", to, stair: { from: [w.x, w.y, w.z], end: [x, floorAt(next, x, z), z], left: all, all } };
              w.act = "walk";
            }
          } else {
            // there: does what one does there, asleep if it is the hour to sleep
            Object.assign(w, { base: to!, x: to!.x, z: to!.z, y: to!.y, turn: to!.turn, act: to!.act, at: to!.at, on: to!.on, trip: undefined, until: time + 5 + dice(to!.folk.seed * 7 + time) * 8 });
          }
          continue;
        }
        if (searches >= 2) continue;
        searches++;
        const own = [w.at ?? w.base.at, to?.at];
        const mine = room.things.filter((o) => own.includes(o.key));
        const ownKeep = (k: { x: number; z: number }) => mine.some((o) => Math.hypot(o.x - k.x, o.z - k.z) < o.r - 0.02);
        const clear = (x: number, z: number) => depthIn(room, x, z) > 0.07 && room.keep.every((k) => k.why === "door" || k.why === "stair" || k.why === "hole" || ownKeep(k) || Math.hypot(k.x - x, k.z - z) >= k.r + 0.03) && room.things.every((o) => own.includes(o.key) || !inTheWay(o) || Math.hypot(o.x - x, o.z - z) >= o.r);
        const path = pathOn(this.gridOf(w.room), [w.x, w.z], aim, this.o.blind ? undefined : clear);
        // with no way found it goes straight there, slowly, as one squeezing past (never a jump)
        w.path = path ?? [aim];
        w.from = [w.x, w.z];
        w.left = w.at ?? w.base.at;
        w.at = undefined;
        continue;
      }
      const room = s.rooms[w.room];
      if (w.path.length) {
        // walking: on along the path, turned the way it goes
        let left = SPEED * dt;
        while (left > 0 && w.path.length) {
          const [tx, tz] = w.path[0];
          const d = Math.hypot(tx - w.x, tz - w.z);
          if (d > 1e-4) w.turn = Math.atan2(tx - w.x, tz - w.z);
          const go = Math.min(d, left);
          w.x += ((tx - w.x) / (d || 1)) * go;
          w.z += ((tz - w.z) / (d || 1)) * go;
          w.walked += go;
          left -= go;
          if (go >= d - 1e-4) w.path.shift();
        }
        w.y = floorAt(room, w.x, w.z);
        w.act = "walk";
        w.on = false;
        if (!w.path.length && w.goal) {
          // arrived: does what one does there
          w.act = w.goal.act;
          w.turn = w.goal.turn;
          w.at = w.goal.at;
          w.on = w.goal.on;
          w.y = floorAt(room, w.x, w.z) + (w.goal.on ? w.goal.seat : 0);
          w.goal = null;
          w.until = time + 5 + dice(w.base.folk.seed * 7 + time) * 8;
        }
        continue;
      }
      if (time < w.until || w.goal) continue;
      if (searches >= 2) {
        w.asks = true;
        continue;
      }
      // choose: one time in three somebody to talk to, else a free spot of a thing
      const others = all.filter((o) => o !== w && o.room === w.room);
      const busy = new Set(others.map((o) => o.goal?.post ?? null).concat(others.map((o) => room.posts.find((p) => Math.hypot(p.x - o.x, p.z - o.z) < 0.25) ?? null)));
      let target: { x: number; z: number; goal: NonNullable<Walker["goal"]> } | null = null;
      const r3 = dice(w.base.folk.seed * 3.3 + time * 0.37);
      if (r3 < 0.33) {
        const mate = others.find((o) => !o.path.length && !stays(o) && !o.on && o.act !== "walk" && Math.hypot(o.x - w.x, o.z - w.z) < 4);
        if (mate) {
          const a = Math.atan2(w.x - mate.x, w.z - mate.z);
          const [x, z] = [mate.x + Math.sin(a) * 0.55, mate.z + Math.cos(a) * 0.55];
          // only where one can stand: not over the open core, not in a thing
          if (standable(room, x, z, undefined, 0.13)) {
            target = { x, z, goal: { post: null, act: "talk", turn: a + Math.PI, seat: 0 } };
            mate.act = "talk";
            mate.turn = a;
            mate.until = Math.max(mate.until, time + 6);
          }
        }
      }
      if (!target) {
        const free = room.posts.filter((p) => p.act !== "lie" && p.act !== "bathe" && !busy.has(p) && (p.who !== "child" || w.base.folk.age === "child") && (p.who !== "keeper" || w.base.folk.age !== "child") && Math.hypot(p.x - w.x, p.z - w.z) > 0.3);
        if (free.length) {
          const p = free[Math.floor(dice(w.base.folk.seed * 5.1 + time) * free.length)];
          target = { x: p.x, z: p.z, goal: { post: p, act: p.act, turn: p.turn, at: p.at, on: p.on, seat: SEAT[p.act] ?? 0 } };
        }
      }
      if (!target) {
        w.until = time + 4;
        continue;
      }
      searches++;
      w.asks = false;
      // stepping off and onto a spot: the thing left and the thing gone to may be touched, nothing else
      const own = [w.at ?? w.base.at, target.goal.at];
      // what the outside draws on a seat (a stool's own points) is the seat itself
      const mine = room.things.filter((o) => own.includes(o.key));
      const ownKeep = (k: { x: number; z: number }) => mine.some((o) => Math.hypot(o.x - k.x, o.z - k.z) < o.r - 0.02);
      const clear = (x: number, z: number) => depthIn(room, x, z) > 0.07 && room.keep.every((k) => k.why === "door" || ownKeep(k) || Math.hypot(k.x - x, k.z - z) >= k.r + 0.03) && room.things.every((o) => own.includes(o.key) || !inTheWay(o) || Math.hypot(o.x - x, o.z - z) >= o.r);
      const path = pathOn(this.gridOf(w.room), [w.x, w.z], [target.x, target.z], this.o.blind ? undefined : clear);
      if (!path) {
        w.until = time + 3;
        continue;
      }
      w.path = path;
      w.from = [w.x, w.z];
      w.left = w.at ?? w.base.at;
      w.goal = target.goal;
      w.at = undefined;
    }
  }
}
