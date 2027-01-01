/**
 * The Pit's crowd as pure sums: the stone it walks and sits on (read from the arena's own triangles), who comes, which
 * seat each takes and by which way, and where everybody is and what they do at an hour and a moment.
 *
 * - The rows are 0.72 high, far more than a leg, so along the face of every row runs a foot step `FOOT_DROP` under its
 *   edge, and at both ends of the rows by the gatehouse a stair goes from the ground of the gap up to the top row. Both
 *   are read from the stone: where the rows end and their faces are, and only where the stone has none of its own.
 * - Show days: the doors open at 11, the games are from noon to 20 (the rules' `watch_games` tickets, 14 to 20, fall in
 *   them; the streets' errand `games` runs 11 to 23), out by 21. Between shows
 *   about twenty work there: sweepers, sellers, a class with its teacher, trainers, the ice keeper and the watch.
 * - Everybody comes in on foot through the gate, up the stair and along their row; all walk at the stream's pace, one
 *   behind the other at `GAP` seconds, so nobody walks through anybody. They go out the same way, nearest first.
 * - Arrivals and departures run in seconds from the moment the hour changed (`Clock`), so they look the same however
 *   fast the page's hours go.
 */
import { dice } from "../base";
import { BODY, type Dress, type Load, type Look } from "../figure";
import type { Folk } from "../land";
import type { Body } from "../shape";
import { seatsOf, Tops, type Seat } from "./arena";
import { CHEER_WAYS, POINT, type PitLook } from "./cheer";

export type P3 = [number, number, number];
/** A piece of stone the Pit needs for its people, as a slice of a ring round the sand: a foot step or a stair. */
export interface Sector {
  a0: number;
  a1: number;
  r0: number;
  r1: number;
  y0: number;
  y1: number;
  what: "step" | "stair" | "chair";
}
export interface Row {
  n: number;
  /** the top of its tread */
  y: number;
  /** from the edge towards the sand to the face of the next row */
  r0: number;
  r1: number;
}
export interface Layout {
  cx: number;
  cz: number;
  sandR: number;
  sandY: number;
  rows: Row[];
  /** how far round from the gate the rows begin, on the right (+) and on the left (−) */
  lid: { [side: string]: number };
  seats: Seat[];
  pieces: Sector[];
  /** the way through the gatehouse: from its mouth outside to the bowl, its floor */
  gate: { z0: number; z1: number; y: number };
  tops: Tops;
  /** where torches stand, their feet */
  torches: P3[];
  /** the lord's high chair in the middle of the box's loggia: where it stands, the dais under it, its seat, which way it looks */
  throne: { x: number; z: number; y: number; seat: number; face: number } | null;
}
/** How high the lord's chair's seat is over the dais: where a human's soles are under the hips when one sits (`figure.ts`). */
export const THRONE_SEAT = 0.58 * BODY.human.leg;
/** How far under a row's edge its foot step is: between where a human's and a snow elf's feet are when they sit (`figure.ts`: 0.58 of the leg). */
export const FOOT_DROP = 0.26;
const FOOT_DEEP = 0.2;
const STAIR_W = 0.95;
/** the ground of the arena's place, where the arena has nothing drawn */
const GROUND = 0;
/** the stream's pace, units a second, and the seconds between two in it */
export const PACE = 0.85;
export const GAP = 1;
/** how far behind a row's edge one walks along it: behind the backs of those who sit, before the next foot step */
const WALK = 0.5;
const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)] ?? 0;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Reads everything the crowd needs from the arena's triangles. */
export function layoutOf(body: Body): Layout {
  const tops = new Tops(body);
  const { seats, sand } = seatsOf(body);
  const [cx, cz] = [sand.x, sand.z];
  const P = (r: number, a: number): [number, number] => [cx + Math.sin(a) * r, cz + Math.cos(a) * r];
  const hi = (r: number, a: number, below: number) => tops.at(...P(r, a), below);
  const sandY = tops.at(cx, cz, 1);
  const inRows = seats.filter((s) => s.kind === "row");
  const many = Math.max(...inRows.map((s) => s.row)) + 1;
  const rows: Row[] = [];
  for (let n = 0; n < many; n++) {
    const mine = inRows.filter((s) => s.row === n);
    const y = mine[0].y;
    const some = mine.filter((_, k) => k % Math.max(1, Math.floor(mine.length / 9)) === 0);
    const r0 = median(some.map((s) => {
      const [a, r] = [Math.atan2(s.x - cx, s.z - cz), Math.hypot(s.x - cx, s.z - cz)];
      for (let q = r - 0.6; q < r; q += 0.004) if (Math.abs(hi(q, a, y + 0.3) - y) < 0.02) return q;
      return r - 0.25;
    }));
    const r1 = median(some.map((s) => {
      const a = Math.atan2(s.x - cx, s.z - cz);
      for (let q = r0 + 0.1; q < r0 + 3; q += 0.004) if (Math.abs(hi(q, a, y + 2) - y) > 0.02) return q;
      return r0 + 0.86;
    }));
    rows.push({ n, y, r0, r1 });
  }
  // Where the rows begin beside the gap, on each side: the first angle with row 0's tread under it.
  const lid: Layout["lid"] = {};
  for (const s of [1, -1]) {
    lid[s] = 1;
    for (let a = 0.05; a < 2; a += 0.002)
      if (Math.abs(hi((rows[0].r0 + rows[0].r1) / 2, s * a, rows[0].y + 0.3) - rows[0].y) < 0.02) {
        lid[s] = a;
        break;
      }
  }
  const pieces: Sector[] = [];
  // Foot steps: under the edge of every row where its face goes down a whole row (not at the stair columns, whose half
  // steps are there already, nor where the stone already has a step).
  for (const row of rows) {
    const below = row.n ? rows[row.n - 1].y : -Infinity;
    for (const s of [1, -1]) {
      let run: { a: number; y0: number } | null = null;
      const close = (a: number) => {
        if (run && Math.abs(a - run.a) > 0.015) {
          const [p, q] = [s * run.a, s * a];
          pieces.push({ a0: Math.min(p, q), a1: Math.max(p, q), r0: row.r0 - FOOT_DEEP, r1: row.r0, y0: run.y0, y1: row.y - FOOT_DROP, what: "step" });
        }
        run = null;
      };
      for (let a = lid[s] + 0.004; a < Math.PI + 0.001; a += 0.006) {
        const on = Math.abs(hi(row.r0 + 0.15, s * a, row.y + 0.3) - row.y) < 0.02;
        const front = [0.04, FOOT_DEEP / 2, FOOT_DEEP - 0.02].map((d) => hi(row.r0 - d, s * a, row.y - 0.05));
        const low = Math.max(...front);
        const clear = row.n ? front.every((f) => Math.abs(f - below) < 0.03) : low < row.y - 0.7;
        if (on && clear) run ??= { a, y0: row.n ? below : Math.max(low, sandY - 0.1) };
        else close(a);
      }
      close(Math.PI);
    }
  }
  // The gate: along the middle, the floor that starts beyond the sand and goes out through the gatehouse.
  const gate = { z0: 0, z1: 0, y: GROUND };
  for (let z = cz + sand.r + 0.3, seen = false; z < cz + sand.r + 20; z += 0.05) {
    const y = tops.at(cx, z, 2);
    if (!seen && y > -Infinity) [seen, gate.z0, gate.y] = [true, z, y];
    else if (seen && Math.abs(y - gate.y) > 0.02) {
      gate.z1 = z;
      break;
    }
  }
  // The stairs: beside the end of the rows on each side, two steps a row from row 0 to the top, and below row 0 a
  // flight of four along it from the ground of the gap.
  const top = rows[rows.length - 1];
  for (const s of [1, -1]) {
    for (const row of rows) {
      const next = rows[row.n + 1];
      const mid = (row.r0 + row.r1) / 2;
      const [p, q] = [s * lid[s], s * (lid[s] - STAIR_W / mid)];
      const span = { a0: Math.min(p, q), a1: Math.max(p, q) };
      const back = next ? row.r1 - 0.4 : row.r1;
      pieces.push({ ...span, r0: row.n ? row.r0 : rows[0].r0, r1: back, y0: GROUND, y1: row.y, what: "stair" });
      if (next) pieces.push({ ...span, r0: back, r1: row.r1, y0: GROUND, y1: next.y - 0.36, what: "stair" });
    }
    const r = (rows[0].r0 + rows[0].r1) / 2;
    const edge = lid[s] - STAIR_W / r;
    for (let k = 1; k <= 3; k++) {
      const [p, q] = [s * (edge - ((k - 1) * 0.42) / r), s * (edge - (k * 0.42) / r)];
      pieces.push({ a0: Math.min(p, q), a1: Math.max(p, q), r0: rows[0].r0, r1: rows[0].r1, y0: GROUND, y1: (rows[0].y * (4 - k)) / 4, what: "stair" });
    }
  }
  void top;
  // Torches for the games after dark: round the sand at the foot of its wall, clear of the box and the gap, at the top of
  // each stair and on both sides of the gate's mouth into the bowl.
  const torches: P3[] = [];
  for (let k = 0; k < 14; k++) {
    const a = lid[1] + 0.25 + (k / 13) * (Math.PI * 2 - 2 * lid[1] - 0.5);
    if (Math.abs(wrap(a - Math.PI)) < 0.5) continue;
    torches.push([cx + Math.sin(a) * (sand.r - 0.3), sandY, cz + Math.cos(a) * (sand.r - 0.3)]);
  }
  for (const s of [1, -1]) {
    const r = top.r0 + 0.6;
    const a = s * (lid[s] - STAIR_W / r + 0.12 / r);
    torches.push([cx + Math.sin(a) * r, top.y, cz + Math.cos(a) * r]);
    torches.push([cx + s * 2.1, GROUND, gate.z0 - 0.3]);
  }
  // The lord's chair, on the middle place of the loggia, looking at the sand: its seat is a step one sits on.
  const box = seats.filter((q) => q.kind === "box");
  let throne: Layout["throne"] = null;
  if (box.length) {
    const m = box[box.length >> 1];
    // A little back from the middle of the loggia, its back against the hall, so his feet are on the dais before the rail.
    const [x, z] = [m.x - Math.sin(m.face) * 0.05, m.z - Math.cos(m.face) * 0.05];
    throne = { x, z, y: m.y, seat: m.y + THRONE_SEAT, face: m.face };
    const [r, a] = [Math.hypot(x - cx, z - cz), Math.atan2(x - cx, z - cz)];
    pieces.push({ a0: a - 0.2 / r, a1: a + 0.2 / r, r0: r - 0.13, r1: r + 0.15, y0: m.y, y1: throne.seat, what: "chair" });
  }
  return { cx, cz, sandR: sand.r, sandY, rows, lid, seats, pieces, gate, tops, torches, throne };
}
/** How high the ground is under a point: the arena's stone, the Pit's steps and stairs, or the place's ground. */
export function groundAt(L: Layout, x: number, z: number, below = Infinity): number {
  let g = Math.max(GROUND, L.tops.at(x, z, below));
  const [r, a] = [Math.hypot(x - L.cx, z - L.cz), Math.atan2(x - L.cx, z - L.cz)];
  for (const p of L.pieces) if (r >= p.r0 && r <= p.r1 && a >= p.a0 && a <= p.a1 && p.y1 < below && p.y1 > g) g = p.y1;
  return g;
}

/** A way on foot: corners, and how far along each is. */
export interface Way {
  pts: P3[];
  at: number[];
  long: number;
}
const wayOf = (pts: P3[]): Way => {
  const at = [0];
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]) + Math.abs(pts[i][1] - pts[i - 1][1]) * 0.5);
  return { pts, at, long: at[at.length - 1] };
};
/** Where on a way one is after `d`, and which way one looks. */
export function along(w: Way, d: number): { p: P3; yaw: number } {
  const { pts, at } = w;
  d = Math.max(0, Math.min(w.long, d));
  let i = 1;
  while (i < at.length - 1 && at[i] < d) i++;
  const t = at[i] > at[i - 1] ? (d - at[i - 1]) / (at[i] - at[i - 1]) : 1;
  const [a, b] = [pts[i - 1], pts[i]];
  // Looks where the way goes a little further on, so corners turn smoothly.
  const look = (e: number) => {
    let j = 1;
    while (j < at.length - 1 && at[j] < e) j++;
    const u = at[j] > at[j - 1] ? (Math.max(0, Math.min(w.long, e)) - at[j - 1]) / (at[j] - at[j - 1]) : 1;
    return [pts[j - 1][0] + (pts[j][0] - pts[j - 1][0]) * u, pts[j - 1][2] + (pts[j][2] - pts[j - 1][2]) * u];
  };
  const [p0, p1] = [look(d - 0.25), look(d + 0.25)];
  return { p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], yaw: Math.atan2(p1[0] - p0[0], p1[1] - p0[1]) };
}
/** Up or down a step: the body rises over a short stretch at the edge, never in the air and never in the stone. */
const stepTo = (out: P3[], to: P3) => {
  const from = out[out.length - 1];
  if (Math.abs(to[1] - from[1]) < 0.01) return void out.push(to);
  out.push(to);
};
/** The way from the gate's mouth to a spot on a row (`r` from the sand's middle, at angle `a`), along the stair. */
export function wayIn(L: Layout, side: 1 | -1, row: number, a: number, r: number): Way {
  const P = (rr: number, aa: number, y: number): P3 => [L.cx + Math.sin(aa) * rr, y, L.cz + Math.cos(aa) * rr];
  const R = L.rows;
  const s = side;
  const lid = L.lid[s];
  const pts: P3[] = [];
  const x = L.cx + s * 0.55;
  pts.push([x, L.gate.y, L.gate.z1 - 0.15], [x, L.gate.y, L.gate.z0 + 0.06], [x, GROUND, L.gate.z0 - 0.06]);
  // To the foot of the flight, then up it along row 0's band.
  const rb = (R[0].r0 + R[0].r1) / 2;
  const edge = lid - STAIR_W / rb;
  pts.push(P(rb, s * (edge - 3 * 0.42 / rb - 0.35 / rb), GROUND));
  for (let k = 3; k >= 1; k--) {
    const ya = (R[0].y * (3 - k)) / 4;
    const yb = (R[0].y * (4 - k)) / 4;
    const e = edge - (k * 0.42) / rb;
    stepTo(pts, P(rb, s * (e - 0.07 / rb), ya));
    pts.push(P(rb, s * (e + 0.07 / rb), yb));
  }
  stepTo(pts, P(rb, s * (edge - 0.07 / rb), R[0].y * 0.75));
  pts.push(P(rb, s * (edge + 0.07 / rb), R[0].y));
  // Up the stair beside the rows' end, on its middle.
  const mid = (rr: number) => s * (lid - STAIR_W / (2 * rr));
  for (let n = 1; n <= row; n++) {
    const [lo, up] = [R[n - 1], R[n]];
    const half = lo.r1 - 0.4;
    pts.push(P(half - 0.07, mid(half), lo.y), P(half + 0.07, mid(half), up.y - 0.36));
    pts.push(P(up.r0 - 0.07, mid(up.r0), up.y - 0.36), P(up.r0 + 0.07, mid(up.r0), up.y));
  }
  // Across the end onto the row, at the front of the stair's tread, then back to walk behind those who sit.
  const me = R[row];
  const front = me.r0 + 0.25;
  pts.push(P(front, mid(front), me.y), P(front, s * (lid + 0.12 / front), me.y), P(me.r0 + WALK, s * (lid + 0.4 / (me.r0 + WALK)), me.y));
  // Along the row: where a stair column cuts the back of the tread, nearer the edge (nobody sits there).
  const rw = me.r0 + WALK;
  const to = Math.abs(a);
  const step = 0.3 / rw;
  for (let b = lid + 0.4 / rw + step; b < to - step * 0.5; b += step) {
    let rr = rw;
    if (Math.abs(groundAt(L, ...xz(P(rw, s * b, 0)), me.y + 0.3) - me.y) > 0.02) rr = me.r0 + 0.3;
    pts.push(P(rr, s * b, me.y));
  }
  pts.push(P(rw, a, me.y), P(r, a, me.y));
  return wayOf(pts);
}
const xz = (p: P3): [number, number] => [p[0], p[2]];

export type Job = "watch" | "lord" | "guest" | "guard" | "caller" | "fighter" | "trainer" | "judge" | "ice" | "seller" | "sweeper" | "pupil" | "teacher";
/** Somebody in the Pit: a body, a job, and for those who watch a seat, the way to it and their moments. */
export interface Person {
  id: string;
  job: Job;
  folk: Folk;
  /** a child is smaller */
  size: number;
  /** 0 walking or standing, 1 sitting, 2 standing and cheering (each their own way, `cheer.ts`), 3 lying (fighters) or pointing (watchers) */
  looks: PitLook[];
  /** a watcher's seat and where the hips go on it, and the row's foot step */
  seat?: Seat;
  hip?: P3;
  side: 1 | -1;
  group: number;
  way?: Way;
  /** seconds after the doors open that they come through the gate */
  enter: number;
  /** seconds after the games end that they get up */
  rise: number;
  seed: number;
  /** a watcher's own numbers, worked out once from the seed */
  dice?: number[];
  /** phase a unit walked, and how far the legs swing */
  stride: number;
  amp: number;
  does: string;
}
const FOLKS: readonly Folk[] = ["human", "dwarf", "gnome", "elf"];
/** What each people wears to the games: everyday clothes of their own, so the rows are of every colour. */
const WEARS: Record<Folk, readonly Dress[]> = {
  human: ["coat", "work", "ride"],
  dwarf: ["work", "apron", "coat"],
  gnome: ["work", "coat", "ride"],
  elf: ["coat", "ride", "work"],
};
const strideOf = (folk: Folk, size: number) => {
  const amp = folk === "dwarf" ? 0.62 : 0.85;
  return { amp, stride: Math.PI / (2 * BODY[folk].leg * size * Math.sin(0.62 * amp)) };
};
/** How far behind a row's edge the hips go: the knees just over it, the feet on the foot step or, if short, over it. */
export const hipBack = (folk: Folk, size: number) => Math.max(0.04, Math.min(0.3, 0.6 * BODY[folk].leg * size - 0.13));
/** How far under the hips the soles are when one sits (`figure.ts`). */
export const soleDrop = (folk: Folk, size: number) => 0.58 * BODY[folk].leg * size;
const look = (folk: Folk, dress: Dress, load: Load, tone: number, pose: Look["pose"]): Look => ({ folk, dress, load, tone, pose });
/** Standing to cheer, the way `cheer` (`CHEERS`): faces free, arms up. */
const cheerLook = (folk: Folk, dress: Dress, tone: number, cheer: number): PitLook => ({ folk, dress, load: "none", tone, pose: "stand", cheer });

/** Everybody the Pit can hold on a day: the watchers in their groups on the rows, and those who work there. */
export function castOf(L: Layout): Person[] {
  const out: Person[] = [];
  const P = (r: number, a: number, y: number): P3 => [L.cx + Math.sin(a) * r, y, L.cz + Math.cos(a) * r];
  const P2 = (r: number, a: number): [number, number] => [L.cx + Math.sin(a) * r, L.cz + Math.cos(a) * r];
  // The rows' seats in order round each row, without the first by the stair (that is where one comes onto the row).
  const rows = L.rows.map((row) => {
    const mine = L.seats.filter((s) => s.kind === "row" && s.row === row.n);
    const ang = (s: Seat) => Math.atan2(s.x - L.cx, s.z - L.cz);
    // A seat is sold where its foot step is under it.
    const stepped = (s: Seat) => Math.abs(groundAt(L, ...P2(row.r0 - FOOT_DEEP / 2, ang(s)), row.y - 0.1) - (row.y - FOOT_DROP)) < 0.01;
    // And where nothing hangs over it within a head's height (the box's hall stands over the back of some rows).
    const free = (s: Seat) => [0.02, 0.1, 0.2, 0.3, 0.4, WALK].every((d) => [-1, 0, 1].every((e) => groundAt(L, ...P2(row.r0 + d, ang(s) + (e * 0.25) / row.r0), row.y + 1.6) < row.y + 0.45));
    const kept = mine.filter((s) => Math.abs(ang(s)) > L.lid[Math.sign(ang(s))] + 0.75 / (row.r0 + 0.3) && stepped(s) && free(s));
    // Each side from its stair round to the back, so a group is never split over the gap.
    return [1, -1].map((side) => kept.filter((s) => Math.sign(ang(s)) === side).sort((p, q) => side * (ang(p) - ang(q))));
  });
  let group = 0;
  let n = 0;
  rows.forEach((sides, rn) => sides.forEach((seats, sn) => {
    const row = L.rows[rn];
    let i = 0;
    let prev = "";
    let prevWay = -1;
    while (i < seats.length) {
      const g = group++;
      const q = (k: number) => dice(g * 13.7 + k * 5.3 + 0.5);
      // A gap of one or two now and then: not every seat is sold.
      if (q(1) < 0.16) {
        i += 1 + Math.floor(q(2) * 2);
        continue;
      }
      const family = q(3) < 0.45;
      const size = family ? 3 + Math.floor(q(4) * 3) : 2 + Math.floor(q(4) * 3);
      const folk0 = FOLKS[Math.floor(q(5) * 4) % 4];
      for (let m = 0; m < size && i < seats.length; m++, i++) {
        const s = seats[i];
        const a = Math.atan2(s.x - L.cx, s.z - L.cz);
        // Only seats on one side of the bowl in one group: the stair one comes by is on that side.
        const side = (a >= 0 ? 1 : -1) as 1 | -1;
        const k = (j: number) => dice(n * 7.77 + j * 3.1 + 0.25);
        const child = family && m >= 2;
        const folk = family || k(1) < 0.3 ? folk0 : FOLKS[Math.floor(k(2) * 4) % 4];
        const wears = WEARS[folk];
        let dress = wears[Math.floor(k(3) * 3) % 3];
        let tone = Math.floor(k(4) * 2);
        const sz = child ? 0.6 + k(5) * 0.08 : 0.95 + k(5) * 0.1;
        // Neighbours never look alike.
        for (let t = 0; t < 6 && `${folk} ${dress} ${tone} ${child}` === prev; t++) [dress, tone] = [wears[(wears.indexOf(dress) + 1) % 3], (tone + t) % 2];
        prev = `${folk} ${dress} ${tone} ${child}`;
        const eats = !child && k(6) < 0.18;
        // Each cheers their own way, never as the one beside them. Those of one people, dress and cut share three ways
        // between them (the crowd keeps a body for each), and all the ways are in the rows.
        const C = CHEER_WAYS.length;
        const from = (FOLKS.indexOf(folk) * 5 + WEARS[folk].indexOf(dress) * 3 + tone * 2) % C;
        const mine = [0, 1, 2].map((j) => CHEER_WAYS[(from + j * 2) % C]);
        let way = mine[Math.floor(k(7) * 3) % 3];
        if (way === prevWay) way = mine[(mine.indexOf(way) + 1 + Math.floor(k(8) * 2)) % 3];
        prevWay = way;
        const back = hipBack(folk, sz);
        const r = row.r0 + back;
        const st = strideOf(folk, sz);
        out.push({
          id: `pit.${rn}.${sn}.${i}`,
          job: "watch",
          folk,
          size: sz,
          looks: [look(folk, dress, "none", tone, "stand"), look(folk, dress, eats ? "cup" : "none", tone, "sit"), cheerLook(folk, dress, tone, way), cheerLook(folk, dress, tone, POINT)],
          seat: s,
          hip: P(r, a, s.y),
          side,
          group: g,
          way: wayIn(L, side, rn, a, r),
          enter: 0,
          rise: 0,
          seed: n,
          ...st,
          does: child ? "at the games with the family" : eats ? "watching the games with something to eat" : family ? "watching the games with the family" : "watching the games with friends",
        });
        n++;
      }
    }
  }));
  // Through the gate in groups, one behind the other; each side has its own stream. Out again nearest first.
  for (const side of [1, -1] as const) {
    const mine = out.filter((p) => p.side === side);
    const order = [...new Set(mine.map((p) => p.group))].sort((g, h) => dice(g * 1.37) - dice(h * 1.37));
    let slot = 0;
    for (const g of order) for (const p of mine.filter((q) => q.group === g)) p.enter = (slot++) * GAP;
    const out2 = [...mine].sort((p, q) => p.way!.long - q.way!.long);
    const first = Math.max(...out2.map((p, k) => p.way!.long / PACE - k * GAP));
    out2.forEach((p, k) => (p.rise = 1.5 + k * GAP + first - p.way!.long / PACE));
  }
  // Those who work there.
  const c = (r: number, a: number) => P(r, a, L.sandY);
  const staff = (job: Job, folk: Folk, dress: Dress, load: Load, does: string, extra: Look[] = [], way = CHEER_WAYS[out.length % CHEER_WAYS.length]) => {
    const k = out.length;
    out.push({ id: `pit.${job}.${k}`, job, folk, size: job === "pupil" ? 0.72 + dice(k * 3.3) * 0.1 : 1, looks: [look(folk, dress, load, k % 2, "stand"), look(folk, dress, load, k % 2, "sit"), cheerLook(folk, dress, k % 2, way), ...extra], side: 1, group: -1, enter: 0, rise: 0, seed: k, ...strideOf(folk, 1), does });
    return out[k];
  };
  void c;
  // The box: the lord in the middle, guests beside.
  const box = L.seats.filter((s) => s.kind === "box");
  const guests: [Folk, Dress][] = [["dwarf", "coat"], ["elf", "royal"], ["gnome", "ride"], ["human", "coat"]];
  box.forEach((s, i) => {
    const g = guests[(i > box.length >> 1 ? i - 1 : i) % 4];
    const p = i === box.length >> 1 ? staff("lord", "human", "royal", "none", "the lord, watching the games from his high chair in the box", [], 1) : staff("guest", g[0], g[1], "none", "a guest of the lord in the box");
    p.seat = s;
    p.hip = [s.x, s.y, s.z];
  });
  staff("caller", "human", "coat", "papers", "calls the bouts and the names", [], 2);
  for (const [i, folk] of (["human", "elf", "dwarf"] as const).entries())
    staff("fighter", folk, "fight", "sword", "fights in the games", [look(folk, "fight", "none", i % 2, "lie")], i === 1 ? 1 : 0);
  staff("trainer", "dwarf", "work", "cane", "trains the fighters");
  staff("trainer", "human", "work", "cane", "trains the fighters");
  staff("judge", "dwarf", "guard", "halberd", "judges the bouts");
  staff("ice", "gnome", "work", "rake", "keeps the ice off the sand: rakes and grits it");
  for (const s of [1, -1, 1, -1]) staff("seller", FOLKS[(out.length * 7) % 4], "apron", "tray", "sells hot chestnuts and cider at the foot of the stair").side = s as 1 | -1;
  for (const s of [1, -1]) staff("guard", s > 0 ? "human" : "dwarf", "guard", "halberd", "keeps the gate").side = s as 1 | -1;
  for (let i = 0; i < 4; i++) staff("sweeper", FOLKS[i], "work", "broom", "sweeps the snow and the shells off the rows").side = i % 2 ? -1 : 1;
  staff("teacher", "elf", "fight", "sword", "teaches a class to fence on the sand");
  for (let i = 0; i < 9; i++) staff("pupil", FOLKS[(i * 3 + 1) % 4], "fight", "sword", "learns to fence");
  return out;
}

/** What part of the day it is in the Pit. */
export type Band = "night" | "early" | "day" | "in" | "show" | "out" | "late";
export const bandOf = (hour: number): Band => {
  const h = ((hour % 24) + 24) % 24;
  return h < 6 ? "night" : h < 8 ? "early" : h < 11 ? "day" : h < 12 ? "in" : h < 20 ? "show" : h < 21 ? "out" : h < 22 ? "late" : "night";
};
/** When the doors opened and when the games ended, in the page's seconds; `null` when they haven't today. */
export interface Clock {
  hour: number;
  opened: number | null;
  ended: number | null;
}
/** One bout lasts `BOUT` seconds: they walk in, fight, one goes down, the crowd stands and cheers, the caller calls. */
export const BOUT = 46;
const FIGHT = [5, 36] as const;
/** Where somebody is and what they do: in the arena's frame. */
export interface Stance {
  look: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  phase: number;
  step: number;
  work: number;
  bow: number;
  size: number;
}
const still = (look: number, p: P3, yaw: number, phase: number, work = 0, bow = 0, size = 1): Stance => ({ look, x: p[0], y: p[1], z: p[2], yaw, phase, step: 0, work, bow, size });

type Fight = { at: P3[]; yaw: number[]; down: number; up: number; u: number };
const fights = new Map<number, Fight>();
/** The two in the ring at a moment, and who waits: by the bout, the three take turns. Kept for a twentieth of a second. */
export function fightersAt(L: Layout, t: number): Fight {
  const key = Math.round(t * 20);
  let f = fights.get(key);
  if (!f) {
    if (fights.size > 256) fights.clear();
    fights.set(key, (f = fightAt(L, key / 20)));
  }
  return f;
}
function fightAt(L: Layout, t: number): Fight {
  const k = Math.floor(t / BOUT);
  const u = t - k * BOUT;
  const ring = (i: number, kk: number, uu: number): P3 => {
    const th = kk * 2.1 + (uu - FIGHT[0]) * 0.32 + Math.sin(uu * 0.7) * 0.4;
    const rho = 1.05 + 0.25 * Math.sin(uu * 1.3 + kk);
    const s = i ? -1 : 1;
    return [L.cx + Math.sin(th) * rho * s, L.sandY, L.cz + Math.cos(th) * rho * s];
  };
  const wait = (f: number): P3 => [L.cx + (f % 2 ? -1.3 : 1.3), L.sandY, L.cz - L.sandR + 0.9];
  const at: P3[] = [];
  const m3 = (n: number) => ((n % 3) + 3) % 3;
  const pair = [m3(k), m3(k + 1)];
  for (let f = 0; f < 3; f++) {
    const i = pair.indexOf(f);
    if (i < 0) at[f] = wait(f);
    else {
      const start = ring(i, k, FIGHT[0]);
      const end = ring(i, k, Math.min(u, FIGHT[1]));
      if (u < FIGHT[0]) {
        // Walking in: the one who waited comes from the gate under the box, the other from where the last bout ended.
        const from = f === m3(k + 1) ? wait(f) : ring(1, k - 1, FIGHT[1]);
        const t2 = u / FIGHT[0];
        at[f] = [from[0] + (start[0] - from[0]) * t2, L.sandY, from[2] + (start[2] - from[2]) * t2];
      } else at[f] = end;
    }
  }
  // Last bout's loser walks back to wait while the next pair comes in.
  const gone = m3(k + 2);
  if (u < FIGHT[0]) {
    const from = ring(0, k - 1, FIGHT[1]);
    const to = wait(gone);
    const t2 = u / FIGHT[0];
    at[gone] = [from[0] + (to[0] - from[0]) * t2, L.sandY, from[2] + (to[2] - from[2]) * t2];
  }
  const yaw = at.map((p, f) => {
    const o = pair.indexOf(f) >= 0 ? at[pair[1 - pair.indexOf(f)]] : [L.cx, 0, L.cz];
    return Math.atan2(o[0] - p[0], o[2] - p[2]);
  });
  return { at, yaw, down: m3(k), up: m3(k + 1), u };
}

/** Where everybody is now, or null for who isn't there. */
export function stanceOf(L: Layout, p: Person, all: readonly Person[], c: Clock, t: number): Stance | null {
  const band = bandOf(c.hour);
  const q = (k: number) => dice(p.seed * 3.71 + k * 1.93 + 0.5);
  const sway = Math.sin(t * (0.3 + q(1) * 0.3) + q(2) * 6) * 0.06;
  const show = band === "in" || band === "show" || band === "out";
  if (p.job === "watch") return watcherAt(L, p, all, c, t);
  const F = fightersAt(L, t);
  const games = band === "show" || (band === "out" && c.ended !== null && t - c.ended < 30);
  const mid: P3 = [(F.at[F.down][0] + F.at[F.up][0]) / 2, L.sandY, (F.at[F.down][2] + F.at[F.up][2]) / 2];
  const facing = (from: P3, to: P3) => Math.atan2(to[0] - from[0], to[2] - from[2]);
  const cheering = F.u >= FIGHT[1] || F.u < 2;
  switch (p.job) {
    case "lord":
    case "guest": {
      if (!games || !p.seat) return null;
      // In the loggia before the box's hall the guests stand at the balustrade; the lord sits on his high chair between
      // them. At a bout's end he gets up beside it and raises one fist, and some of them cheer with him.
      const up = cheering && F.u >= FIGHT[1] && F.u < FIGHT[1] + 4 && (p.job === "lord" || q(3) < 0.5);
      const th = p.job === "lord" ? L.throne : null;
      if (th && !up) return { ...still(1, [th.x, th.seat - BODY[p.folk].leg, th.z], th.face + Math.sin(t * 0.4) * 0.15, t + p.seed, 0, 0.03 + sway * 0.3) };
      // The loggia is shallow: he stands up beside his chair, between it and the next guest.
      if (th) return still(2, [th.x + Math.cos(th.face) * 0.46, th.y, th.z - Math.sin(th.face) * 0.46 + Math.cos(th.face) * 0.05], th.face, t * 3 + p.seed, 0.3);
      if (up) return still(2, p.hip!, p.seat.face, t * 3 + p.seed, 0.3);
      return still(0, p.hip!, p.seat.face + Math.max(-0.4, Math.min(0.4, wrap(facing(p.hip!, mid) - p.seat.face))) * 0.6, t * 2 + p.seed, 0, 0.04 + sway * 0.5);
    }
    case "fighter": {
      if (!games) return null;
      const f = all.filter((x) => x.job === "fighter").indexOf(p);
      const pos = F.at[f];
      const ring = f === F.down || f === F.up;
      if (ring && F.u >= FIGHT[1]) {
        // The bout is over: one lies on the sand a while, the other raises both arms.
        if (f === F.down) return F.u < FIGHT[1] + 6 ? still(3, pos, F.yaw[f], t, 0, 0) : still(0, pos, F.yaw[f], t, 0, 0.12);
        return still(2, pos, F.yaw[f] + Math.sin(t * 0.8) * 0.8, t * 4, 0.8);
      }
      if (F.u < FIGHT[0] && (f === F.up || f === (F.down + 2) % 3 || ring)) {
        const prev = fightersAt(L, t - 0.2).at[f];
        const moving = Math.hypot(pos[0] - prev[0], pos[2] - prev[2]) > 0.002;
        return { ...still(0, pos, moving ? facing(prev, pos) : F.yaw[f], 0, 0), phase: t * 4.2, step: moving ? 0.8 : 0 };
      }
      if (ring) return { ...still(0, pos, F.yaw[f], t * 3.1 + f, 0.9, 0.08), step: 0.35 };
      return still(0, pos, facing(pos, mid), t * 2 + f, 0, 0.02 + sway * 0.3);
    }
    case "trainer": {
      if (!games) {
        if (band !== "day") return null;
        const pu = all.filter((x) => x.job === "pupil");
        return still(0, [L.cx - 2.6 + (p.seed % 2) * 5.2, L.sandY, L.cz + 1.6], facing([L.cx, 0, L.cz + 1.6], [L.cx, 0, L.cz]) + 0.4, t * 2, 0, 0.03 + sway * 0.4, pu.length ? 1 : 1);
      }
      const k = all.filter((x) => x.job === "trainer").indexOf(p);
      const spot: P3 = [L.cx + (k ? -2.2 : 2.2), L.sandY, L.cz - L.sandR + 1.1];
      return still(0, spot, facing(spot, mid), t * 2 + k, 0, 0.05 + sway);
    }
    case "judge": {
      if (!games) return null;
      const spot: P3 = [L.cx, L.sandY, L.cz + 2.6];
      return still(0, spot, facing(spot, mid), t, 0, 0.02);
    }
    case "caller": {
      if (!show || band === "in") return null;
      if (!games) return null;
      const spot: P3 = [L.cx, L.sandY, L.cz - L.sandR + 0.7];
      // Between bouts the caller calls: arms up, turning to the rows round about.
      if (cheering) return still(2, spot, Math.sin(t * 0.5) * 1.1, t * 3, 0.4);
      return still(0, spot, facing(spot, mid), t, 0, 0.02);
    }
    case "ice": {
      // Rakes the ring between bouts, leans on the rake while they fight; works on the sand all day, and at night.
      const spot = (th: number): P3 => [L.cx + Math.sin(th) * 1.7, L.sandY, L.cz + Math.cos(th) * 1.7];
      if (games && F.u >= FIGHT[0] && F.u < FIGHT[1]) {
        const s: P3 = [L.cx + Math.sin(2.5) * (L.sandR - 0.7), L.sandY, L.cz + Math.cos(2.5) * (L.sandR - 0.7)];
        return still(0, s, facing(s, mid), t, 0, 0.1);
      }
      const th = t * 0.18;
      const s = games ? spot(th) : spot(t * 0.08);
      return { ...still(0, s, th + Math.PI / 2, t * 2.2, 0.8, 0.15), step: 0.35 };
    }
    case "seller": {
      if (band !== "day" && !show) return null;
      const k = all.filter((x) => x.job === "seller").indexOf(p);
      const spot: P3 = [L.cx + p.side * (2.6 + (k >> 1) * 0.9), GROUND, L.gate.z0 - 0.7 - (k >> 1) * 0.5];
      return still(0, spot, facing(spot, [L.cx + p.side * 1.2, 0, L.cz + L.sandR]) + sway * 2, t * 2 + k, 0, 0.04);
    }
    case "guard": {
      const x = L.cx + p.side * 1.45;
      const spot: P3 = [x, L.gate.y, L.gate.z0 + 0.5];
      return still(0, spot, Math.PI + p.side * 0.3 + sway, t + p.seed, 0, 0.01);
    }
    case "sweeper": {
      if (band !== "early" && band !== "day" && band !== "late") return null;
      // Back and forth along a stretch of a row, behind where people sit.
      const k = all.filter((x) => x.job === "sweeper").indexOf(p);
      const row = L.rows[[1, 3, 4, 6][k] % L.rows.length];
      const r = row.r0 + WALK;
      const lid = L.lid[p.side];
      const span = 0.9;
      const a0 = lid + 0.6 + k * 0.35;
      const u = (t * 0.25 / (r * span) + q(4)) % 2;
      const go = u < 1;
      const a = a0 + span * (go ? u : 2 - u);
      const at: P3 = [L.cx + Math.sin(p.side * a) * r, row.y, L.cz + Math.cos(p.side * a) * r];
      if (Math.abs(groundAt(L, at[0], at[2], row.y + 0.3) - row.y) > 0.02) at[0] = L.cx + Math.sin(p.side * a) * (row.r0 + 0.3);
      return { ...still(0, at, p.side * a + (go === p.side > 0 ? Math.PI / 2 : -Math.PI / 2), t * 2.4 + k, 0.8, 0.18), step: 0.3 };
    }
    case "teacher":
    case "pupil": {
      if (band !== "day" || ((c.hour % 24) | 0) < 9) return null;
      const pu = all.filter((x) => x.job === "pupil");
      const front: P3 = [L.cx, L.sandY, L.cz + 2.4];
      if (p.job === "teacher") {
        const at: P3 = [front[0] + Math.sin(t * 0.15) * 1.2, L.sandY, front[2]];
        return { ...still(0, at, Math.PI, t * 2.6, 0.9, 0.06), step: 0 };
      }
      const k = pu.indexOf(p);
      const at: P3 = [L.cx + ((k % 5) - 2) * 0.75, L.sandY, front[2] - 1.4 - Math.floor(k / 5) * 0.8];
      // Each after the teacher, a moment late: a class, not a drill.
      return still(0, at, 0, (t - 0.15 - q(5) * 0.45) * 2.6, 0.8 + q(6) * 0.2, 0.04, p.size);
    }
  }
  return null;
}

/** A watcher: on the way in, in the seat, on the way out, or not there. */
function watcherAt(L: Layout, p: Person, all: readonly Person[], c: Clock, t: number): Stance | null {
  const band = bandOf(c.hour);
  if (c.opened === null || (c.ended === null && band !== "in" && band !== "show" && band !== "out")) return null;
  const w = p.way!;
  const since = t - c.opened;
  const walkIn = since - p.enter;
  if (walkIn < 0) return null;
  let d: number | null = null;
  if (c.ended !== null) {
    const out = t - c.ended - p.rise;
    if (out >= w.long / PACE + 0.4) return null;
    if (out >= 0) d = w.long - out * PACE;
  }
  if (d === null && walkIn * PACE < w.long) d = walkIn * PACE;
  if (d !== null) {
    // At the gate one comes into sight, or goes out of it, as through a door.
    const { p: at, yaw } = along(w, d);
    const leaving = c.ended !== null && t - c.ended - p.rise >= 0;
    const size = p.size * Math.min(1, d / 0.6 + 0.02);
    return { look: 0, x: at[0], y: at[1], z: at[2], yaw: leaving ? yaw + Math.PI : yaw, phase: d * p.stride, step: p.amp, work: 0, bow: 0, size };
  }
  return seated(L, p, all, t);
}
/** In the seat: following the fight with the eyes, leaning in, talking, eating, up on the feet when a bout ends. */
function seated(L: Layout, p: Person, all: readonly Person[], t: number): Stance {
  const s = p.seat!;
  const r = (p.dice ??= Array.from({ length: 20 }, (_, k) => dice(p.seed * 5.13 + k * 2.37 + 0.31)));
  const q = (k: number) => r[k];
  const F = fightersAt(L, t - (0.2 + q(1) * 0.7));
  const mid = [(F.at[F.down][0] + F.at[F.up][0]) / 2, (F.at[F.down][2] + F.at[F.up][2]) / 2];
  const hip = p.hip!;
  const toFight = wrap(Math.atan2(mid[0] - hip[0], mid[1] - hip[2]) - s.face);
  let yaw = s.face + Math.max(-0.6, Math.min(0.6, toFight)) * (0.55 + q(2) * 0.45);
  // Talk to a neighbour in the group now and then: the two turn to each other.
  const slot = Math.floor((t + q(3) * 9) / 9);
  const pair = Math.floor(p.seed / 2);
  if (dice(pair * 3.3 + slot * 7.1) < 0.22 && F.u < FIGHT[1]) yaw = s.face + (p.seed % 2 ? 0.85 : -0.85) + Math.sin(t * 1.3 + q(4) * 6) * 0.1;
  // Leaning in when the two close, sitting back between.
  const clash = Math.pow(Math.max(0, Math.sin(t * 1.7 + q(5) * 0.8)), 4);
  const keen = 0.5 + q(6);
  let bow = -0.02 + q(7) * 0.1 + clash * 0.12 * keen + Math.sin(t * (0.4 + q(8) * 0.3) + q(9) * 6) * 0.03;
  const eats = p.looks[1].load === "cup";
  if (eats) bow += Math.max(0, Math.sin(t * 0.9 + q(10) * 6)) * 0.08;
  // When a bout ends many get up and cheer, each when and as long as they like; children oftenest.
  const end = F.u - FIGHT[1];
  const start = q(11) * 1.8;
  const long = 2 + q(12) * 4.5;
  const cheers = q(13) < (p.size < 0.8 ? 0.8 : 0.5);
  // A few stand to point when the two close hardest.
  const points = q(14) < 0.06 && clash > 0.85 && F.u < FIGHT[1];
  const stood = (cheers && end >= start && end < start + long) || points;
  if (stood) {
    const back = Math.max(0.06, hipBack(p.folk, p.size) - 0.02);
    const edge = [hip[0] + Math.sin(s.face) * hipBack(p.folk, p.size), hip[2] + Math.cos(s.face) * hipBack(p.folk, p.size)];
    return { look: points ? 3 : 2, x: edge[0] - Math.sin(s.face) * back, y: s.y, z: edge[1] - Math.cos(s.face) * back, yaw: s.face + toFight * 0.3, phase: t * (3 + q(15) * 2) + q(16) * 6, step: 0, work: points ? 0.15 : 0.6 + q(17) * 0.4, bow: points ? 0.1 : -0.04, size: p.size };
  }
  void all;
  return { look: 1, x: hip[0], y: hip[1] - BODY[p.folk].leg * p.size, z: hip[2], yaw, phase: t * (1.2 + q(18)) + q(19) * 6, step: 0, work: 0, bow, size: p.size };
}
