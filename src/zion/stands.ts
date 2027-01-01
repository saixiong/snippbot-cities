/**
 * The stands in the Skull (review 10, 28 Dec: "an arena with a floor, places for spectators and a way in"). The bone's own
 * tiers (dragon.ts `tiers`, 1.5 high and 2.6 deep, that is 3 m by 5 m) are finer than the bowl's surface is sampled and,
 * on its steep sides, stack into a plain lining, so they never read. Here a timber grandstand stands on the bowl's floor
 * instead: rows in a person's measure (a rise of 0.25, half a metre, and a tread of 0.45) from the edge of the fighting
 * skin up and out until they meet the wall. Fourteen aisles cut through it as stairs of half steps; at the back, over the
 * hatch, a gate leaves a passage through the stands to the skin.
 *
 * Everything here is in the arena's own terms (dragon.ts `bowl`: x along the skull, Y up, z across) about the arena's
 * middle `CENTRE`; `toWorld(p, SKULL)` places it. Pure numbers, worked out once: life seats its spectators on
 * `standSeats()` and walks them in by `standAisles()`.
 */
import { cos, dice, sin, TAU, type P3 } from "./base";
import { ARENA, bowl, inHollow, SKULL, toWorld } from "./dragon";
import type { Kit, V3 } from "./kit";
import bakedStands from "./life/baked-stands.json";

export const STAND = { rise: 0.25, tread: 0.45, inset: 11, rows: 34 };
/** The middle the arena is laid out about (the aisles' and the skin's), in the arena's terms. */
export const CENTRE: [number, number] = [-16, 0];
/** Which aisle is the gate: the one towards the hatch at the back (skull.ts, x -34). */
export const GATE_AISLE = 7;

/** One slice of the stands, between two angles about the middle. */
export type Sector = {
  a0: number;
  a1: number;
  aisle: boolean;
  /** No stand here: the passage of the gate. */
  gate: boolean;
  /** Front of the first row, at each edge. */
  front: [number, number];
  /** How many rows it has (0 where there is no stand). */
  rows: number;
};

/** Where the bowl's wall is at a height along an angle, or NaN where it is open (the snout's trough) or not found. */
export function wallAt(a: number, Y: number): number {
  const [ca, sa] = [cos(a), sin(a)];
  const [cx, cz] = CENTRE;
  let r = 4;
  // an opening in the bone (out of the hollow) counts as the wall too, as the skin finds it
  const open = (r: number) => bowl(cx + ca * r, Y, cz + sa * r) > 0 && inHollow(cx + ca * r, Y, cz + sa * r);
  while (r < 95 && open(r)) r += 1.4;
  if (r >= 95) return NaN;
  let lo = r - 1.4;
  for (let s = 0; s < 6; s++) {
    const m = (lo + r) / 2;
    if (open(m)) lo = m;
    else r = m;
  }
  return cx + ca * r < 26 ? r : NaN;
}

/** The top of row i's tread, and its front and back for a stand whose first row starts at `front`. */
export const rowY = (i: number) => ARENA.floor + 0.1 + (i + 1) * STAND.rise;
export const rowFront = (front: number, i: number) => front + i * STAND.tread;

let made: Sector[] | null = null;
/** The sectors round the arena: per aisle one narrow one (a tenth of the turn between aisles), then ten. Read from the
 * life lane's bake (`baked-stands.json`, a second of sampling the bone saved) unless `ZION_NO_LIFE_BAKE` is set;
 * tests/zion-life-bake.test.ts works them out afresh and compares. */
export function sectors(): Sector[] {
  if (made) return made;
  const baked = bakedStands as unknown as { sectors?: Sector[] };
  if (!(globalThis as { ZION_NO_LIFE_BAKE?: boolean }).ZION_NO_LIFE_BAKE && baked.sectors?.length) return (made = baked.sectors.map((s) => ({ ...s, front: s.front.map((v) => (v === null ? NaN : v)) as [number, number] })));
  return (made = workSectors());
}
/** The sectors worked out from the bone (about a second). */
export function workSectors(): Sector[] {
  const turns: { t: number; aisle: boolean; m: number }[] = [];
  for (let m = 0; m < ARENA.aisles; m++) {
    turns.push({ t: m - 0.05, aisle: true, m });
    for (let q = 0; q < 10; q++) turns.push({ t: m + 0.05 + q * 0.09, aisle: false, m });
  }
  const ang = turns.map((u) => (u.t / ARENA.aisles) * TAU);
  // Per edge: the first row's front, and how many rows fit before the wall (the wall a little over each row's tread).
  const edge = ang.map((a) => {
    const foot = wallAt(a, ARENA.floor + 0.4);
    if (!Number.isFinite(foot)) return { front: NaN, rows: 0 };
    const front = foot - Math.min(STAND.inset, foot * 0.35);
    // the wall each metre up, read in between
    const H = Math.ceil(STAND.rows * STAND.rise) + 2;
    const w = Array.from({ length: H + 1 }, (_, h) => wallAt(a, ARENA.floor + 0.4 + h));
    const wall = (Y: number) => {
      const h = Math.max(0, Math.min(H - 1, Math.floor(Y - ARENA.floor - 0.4)));
      const f = Math.max(0, Math.min(1, Y - ARENA.floor - 0.4 - h));
      return w[h] + (w[h + 1] - w[h]) * f;
    };
    let rows = 0;
    while (rows < STAND.rows && rowFront(front, rows + 1) <= wall(rowY(rows) + 0.9) - 0.2) rows++;
    // read between metres the wall can be a little nearer (it bulges here and there): every row checked against the wall
    for (let i = 0; i < rows; i++) if (rowFront(front, i + 1) > wallAt(a, rowY(i) + 0.9)) rows = i;
    return { front, rows };
  });
  return turns.map((u, j) => {
    const k = (j + 1) % turns.length;
    const [e0, e1] = [edge[j], edge[k]];
    const gate = (u.m === GATE_AISLE && u.aisle) || (!u.aisle && ((u.m === GATE_AISLE && u.t < u.m + 0.25) || (u.m === GATE_AISLE - 1 && u.t > u.m + 0.75)));
    const rows = gate || !Number.isFinite(e0.front + e1.front) ? 0 : Math.min(e0.rows, e1.rows);
    return { a0: ang[j], a1: k ? ang[k] : ang[0] + TAU, aisle: u.aisle, gate, front: [e0.front, e1.front], rows };
  });
}

/** A point of the stands in the arena's terms: angle a, distance r from the middle, height Y. */
export const at = (a: number, r: number, Y: number): P3 => [CENTRE[0] + cos(a) * r, Y, CENTRE[1] + sin(a) * r];

/**
 * The seats, in the world: the middle of each tread, about 0.4 apart along the rows (0.8 m to a person), facing the
 * middle. Aisles and the gate have none.
 */
export function standSeats(): { at: P3; face: P3 }[] {
  const out: { at: P3; face: P3 }[] = [];
  for (const s of sectors()) {
    if (s.aisle || !s.rows) continue;
    for (let i = 0; i < s.rows; i++) {
      const r = (rowFront(s.front[0], i) + rowFront(s.front[1], i)) / 2 + STAND.tread * 0.55;
      const n = Math.max(1, Math.floor(((s.a1 - s.a0) * r) / 0.4));
      for (let q = 0; q < n; q++) {
        const a = s.a0 + ((q + 0.5) / n) * (s.a1 - s.a0);
        const p = toWorld(at(a, r, rowY(i)), SKULL) as P3;
        const c = toWorld(at(a, r - 5, rowY(i)), SKULL);
        out.push({ at: p, face: [c[0] - p[0], 0, c[2] - p[2]] });
      }
    }
  }
  return out;
}

/** The aisles' stairs in the world, from the skin up to the top row: the middle of each half step's tread. */
export function standAisles(): P3[][] {
  return sectors()
    .filter((s) => s.aisle && !s.gate && s.rows > 0)
    .map((s) => {
      const a = (s.a0 + s.a1) / 2;
      const front = (s.front[0] + s.front[1]) / 2;
      const pts: P3[] = [toWorld(at(a, front - 0.6, ARENA.floor + 0.1), SKULL) as P3];
      for (let i = 0; i < s.rows; i++)
        for (const h of [0, 1]) pts.push(toWorld(at(a, rowFront(front, i) + STAND.tread * (h * 0.5 + 0.25), rowY(i) - STAND.rise * (1 - h) * 0.5), SKULL) as P3);
      return pts;
    });
}

// ── for the crowd (life lane, stage 3): the floor of the stands, the seats one sits on, the ways to them ─────────
/** An angle into [a0, a0 + TAU) of the first sector. */
const wrap = (a: number) => {
  const a0 = sectors()[0].a0;
  return ((((a - a0) % TAU) + TAU) % TAU) + a0;
};
/** The sector an angle (about the middle) lies in, by index. */
export function sectorAt(a: number): number {
  const S = sectors();
  const w = wrap(a);
  let lo = 0;
  let hi = S.length - 1;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (S[m].a0 <= w) lo = m;
    else hi = m - 1;
  }
  return lo;
}
/** The front of row 0 at an angle within its sector: the edges' fronts, read in between (the treads are chords). */
export const frontAt = (s: Sector, a: number) => s.front[0] + (s.front[1] - s.front[0]) * Math.max(0, Math.min(1, (wrap(a) - s.a0) / (s.a1 - s.a0)));
/** Polar terms of a point of the arena's terms about the middle. */
export const polar = (x: number, z: number) => ({ a: Math.atan2(z - CENTRE[1], x - CENTRE[0]), r: Math.hypot(x - CENTRE[0], z - CENTRE[1]) });
/**
 * The floor of the stands under a point of the arena's terms: the top of the tread of a row, or of an aisle's half step;
 * the walkway's boards in front of the first row; null on the skin, behind the last (the wall's) and where there is no stand (the gate).
 */
export function standFloor(x: number, z: number): { y: number; sector: number; row: number; aisle: boolean } | null {
  const { a, r } = polar(x, z);
  const j = sectorAt(a);
  const s = sectors()[j];
  if (!s.rows) return null;
  const f = frontAt(s, a);
  const u = (r - f) / STAND.tread;
  if (u < 0 && r >= f - WALKWAY.wide) return { y: WALKWAY.y, sector: j, row: -1, aisle: s.aisle };
  if (u < 0 || u >= s.rows) return null;
  const i = Math.floor(u);
  const y = s.aisle && u - i < 0.5 ? rowY(i) - STAND.rise / 2 : rowY(i);
  return { y, sector: j, row: i, aisle: s.aisle };
}
/** One seat: sat on the edge of row `row`, the feet on the tread below. */
export interface Seat {
  /** sector, row, place along the row in that sector */
  j: number;
  row: number;
  q: number;
  /** the angle about the middle, and the hip's distance from it (arena's terms) */
  a: number;
  r: number;
  /** the hip, in the world, at the tread's height; facing the middle (round from +z) */
  hip: P3;
  face: number;
  /** the aisle sector it is reached from, and on which side of the seat that aisle lies (-1: lower angles) */
  aisle: number;
  side: -1 | 1;
  /** which half of a block (between an aisle and the block's middle): seats of one half fill and empty in turn */
  bay: number;
  /** how far along the row from the aisle's edge, as an angle */
  along: number;
}
/** How far apart along a row (0.8 m), and how far behind the row's front edge the hip sits. */
export const SEAT = { every: 0.4, back: 0.1, strip: 0.22 };
let seatsMade: Seat[] | null = null;
/**
 * Every seat the crowd uses: on rows from 1 up (row 0's front is the parapet over the skin), each reached from the
 * nearer aisle of its block that climbs high enough; a seat no aisle reaches is left out.
 */
export function seats(): Seat[] {
  if (seatsMade) return seatsMade;
  const S = sectors();
  const out: Seat[] = [];
  const n = S.length;
  for (const [j, s] of S.entries()) {
    if (s.aisle || !s.rows) continue;
    // the aisles on either side of this sector, and how far (in sectors) to each
    const find = (dir: -1 | 1) => {
      for (let k = 1; k < n; k++) {
        const o = S[(j + dir * k + n) % n];
        if (o.aisle) return { o, k, idx: (j + dir * k + n) % n };
        if (!o.rows) return null;
      }
      return null;
    };
    const sides = ([-1, 1] as const).map((d) => ({ d, x: find(d) }));
    for (let i = 1; i < s.rows; i++) {
      const rMid = (rowFront(s.front[0], i) + rowFront(s.front[1], i)) / 2 + SEAT.back;
      const m = Math.max(1, Math.floor(((s.a1 - s.a0) * rMid) / SEAT.every));
      for (let q = 0; q < m; q++) {
        const a = s.a0 + ((q + 0.5) / m) * (s.a1 - s.a0);
        // the row's front where this seat is (the tread is drawn between its edges' fronts), the hip a little behind it
        const r = rowFront(frontAt(s, a), i) + SEAT.back;
        // the nearer aisle that reaches row i - 1's tread (the strip one walks along to this seat)
        const can = sides.filter((x) => x.x && x.x.o.rows >= i && !x.x.o.gate);
        if (!can.length) continue;
        const best = can.sort((p, o) => p.x!.k - o.x!.k)[0];
        const hip = toWorld(at(a, r, rowY(i)), SKULL) as P3;
        const c = toWorld(at(a, r - 5, rowY(i)), SKULL);
        const al = best.x!.o;
        const along = best.d === -1 ? (((a - al.a1) % TAU) + TAU) % TAU : (((al.a0 - a) % TAU) + TAU) % TAU;
        out.push({ j, row: i, q, a, r, hip, face: Math.atan2(c[0] - hip[0], c[2] - hip[2]), aisle: best.x!.idx, side: best.d === -1 ? -1 : 1, bay: best.x!.idx * 2 + (best.d === -1 ? 1 : 0), along });
      }
    }
  }
  seatsMade = out;
  return out;
}
/**
 * The way from the skin to a seat, in the world: up its aisle's half steps to the tread below the seat's row, then along
 * that tread (between the backs of the row below and the feet of the row above) to the seat. The first point is the
 * aisle's foot on the walkway between the rope and the stands' front wall.
 */
export function wayToSeat(seat: Seat): P3[] {
  const S = sectors();
  const al = S[seat.aisle];
  const aA = (al.a0 + al.a1) / 2;
  const fA = (al.front[0] + al.front[1]) / 2;
  const W = (a: number, r: number, Y: number) => toWorld(at(a, r, Y), SKULL) as P3;
  const pts: P3[] = [W(aA, fA - WALKWAY.wide / 2, WALKWAY.y)];
  const k = seat.row - 1;
  // each half step walked from its front edge to its back edge at its height, so the feet climb or drop at the risers
  for (let i = 0; i <= k; i++)
    for (const h of [0, 1])
      for (const e of [0.02, STAND.tread / 2 - 0.02]) pts.push(W(aA, rowFront(fA, i) + STAND.tread * h * 0.5 + e, rowY(i) - STAND.rise * (1 - h) * 0.5));
  // Along the strip of row k: from the aisle's edge to the seat's angle, with a point at each sector edge between.
  const edge = seat.side < 0 ? al.a1 : al.a0;
  const dir = seat.side < 0 ? 1 : -1;
  const mod = (v: number) => ((v % TAU) + TAU) % TAU;
  const d = mod(dir * (seat.a - edge));
  const strip = (a: number) => W(a, rowFront(frontAt(S[sectorAt(a)], a), k) + SEAT.strip, rowY(k));
  const steps = S.map((o) => mod(dir * (o.a0 - edge))).filter((t) => t > 1e-9 && t < d).sort((p, q) => p - q);
  for (const t of [0, ...steps, d]) pts.push(strip(edge + dir * t));
  return pts;
}

// ── as drawn ─────────────────────────────────────────────────────────
/** The boards between the skin and the stands' front wall: the corridor the crowd walks round in (life lane). */
export const WALKWAY = { wide: 1.45, y: ARENA.floor + 0.2 };
/**
 * The stands as they are drawn (moved here from skull.ts on 28 Dec, when the stands became the life lane's): per sector
 * and row a plank tread and the kickboard under its front, hide cushions along every other row, the front wall to the
 * walkway with bone posts; in the aisles two half steps a row, open at the foot to the walkway; the walkway of boards on
 * joists round the skin's edge; at the gate, cheek walls closing the stands' ends and a lintel of bone over the passage;
 * a rope round the skin on posts, open at the aisles and the gate.
 */
export function drawStands(k: Kit, W: (p: P3) => V3) {
  const S = sectors();
  const P = (a: number, r: number, Y: number) => W(at(a, r, Y));
  const PLANK = ["#8a5a34", "#9a6a3e", "#7d5230", "#a07246"];
  const HIDE = ["#d8c4a0", "#c6a77a", "#b5833e", "#e2d2b0", "#9c6a3a"];
  const F = (s: Sector, e: number, i: number) => rowFront(s.front[e], i);
  const wy = WALKWAY.y;
  for (const [j, s] of S.entries()) {
    if (!s.rows) continue;
    const { a0, a1 } = s;
    // The walkway: boards from the skin's edge to the front wall, a joist under its inner edge resting on the skin's frame.
    const [w0, w1] = [F(s, 0, 0) - WALKWAY.wide, F(s, 1, 0) - WALKWAY.wide];
    k.quad("plain", [P(a0, w0, wy), P(a1, w1, wy), P(a1, F(s, 1, 0), wy), P(a0, F(s, 0, 0), wy)], j % 2 ? "#9a6a3e" : "#8d6038");
    k.quad("plain", [P(a0, w0, ARENA.floor), P(a1, w1, ARENA.floor), P(a1, w1, wy), P(a0, w0, wy)], "#5e3c22");
    // Front wall from the walkway to the first row (not in an aisle: its steps start from the walkway), bone posts.
    if (!s.aisle) k.quad("plain", [P(a0, F(s, 0, 0), wy), P(a1, F(s, 1, 0), wy), P(a1, F(s, 1, 0), rowY(0) + 0.35), P(a0, F(s, 0, 0), rowY(0) + 0.35)], "#5e3c22");
    if (!s.aisle && j % 3 === 0) k.beam("plain", P(a0, F(s, 0, 0) - 0.1, wy), P(a0, F(s, 0, 0) - 0.1, rowY(0) + 0.6), 0.16, "#e4d6b6", 4);
    for (let i = 0; i < s.rows; i++) {
      const steps = s.aisle ? 2 : 1;
      for (let h = 0; h < steps; h++) {
        const [u0, u1] = [h / steps, (h + 1) / steps];
        const fr = (e: number) => F(s, e, i) + STAND.tread * u0;
        const bk = (e: number) => F(s, e, i) + STAND.tread * u1;
        const yT = rowY(i) - STAND.rise * (1 - u1);
        const c = s.aisle ? "#b08860" : PLANK[(i + j) % PLANK.length];
        k.quad("plain", [P(a0, fr(0), yT), P(a1, fr(1), yT), P(a1, bk(1), yT), P(a0, bk(0), yT)], c);
        // the riser under the tread's front, down to the walkway at the first step of an aisle
        const below = i > 0 || h > 0 ? yT - STAND.rise / steps : s.aisle ? wy : yT;
        if (below < yT) k.quad("plain", [P(a0, fr(0), below), P(a1, fr(1), below), P(a1, fr(1), yT), P(a0, fr(0), yT)], "#5a3920");
      }
      if (!s.aisle && i % 2 === 1 && dice(j * 3.7 + i * 1.3) > 0.12) {
        const [n0, n1] = [F(s, 0, i) + 0.04, F(s, 1, i) + 0.04];
        k.quad("plain", [P(a0, n0, rowY(i) + 0.03), P(a1, n1, rowY(i) + 0.03), P(a1, n1 + 0.2, rowY(i) + 0.03), P(a0, n0 + 0.2, rowY(i) + 0.03)], HIDE[Math.floor(dice(j * 1.9 + i) * HIDE.length)]);
      }
    }
    // The back of the stand (audit A29): a wall of boards from the bowl's floor up past the top row to the rail's height,
    // so the top row ends against it, wherever the bone is; the rail along its top on posts at every edge.
    const top = s.rows - 1;
    const [b0, b1] = [F(s, 0, s.rows), F(s, 1, s.rows)];
    const railY = rowY(top) + 1.05;
    for (const quad of [
      [P(a0, b0, ARENA.floor), P(a1, b1, ARENA.floor), P(a1, b1, railY - 0.05), P(a0, b0, railY - 0.05)],
      [P(a1, b1, ARENA.floor), P(a0, b0, ARENA.floor), P(a0, b0, railY - 0.05), P(a1, b1, railY - 0.05)],
    ] as [V3, V3, V3, V3][])
      k.quad("plain", quad, j % 2 ? "#6e4628" : "#664024");
    k.beam("plain", P(a0, b0 - 0.05, railY), P(a1, b1 - 0.05, railY), 0.06, "#d6b67f", 3);
    k.beam("plain", P(a0, b0 - 0.05, rowY(top)), P(a0, b0 - 0.05, railY + 0.05), 0.07, "#5a3920", 4);
    // Where a neighbour's stand is lower (or there is none: the gate, the trough), close this one's side with a cheek
    // wall stepped like its rows, from the neighbour's top row up, and its back wall's end.
    for (const [nb, edge, e] of [[S[(j + 1) % S.length], a1, 1], [S[(j - 1 + S.length) % S.length], a0, 0]] as const) {
      if (nb.rows >= s.rows) continue;
      for (let i = nb.rows; i < s.rows; i++) {
        const q: [V3, V3, V3, V3] = [P(edge, F(s, e, i), ARENA.floor), P(edge, F(s, e, i + 1), ARENA.floor), P(edge, F(s, e, i + 1), rowY(i)), P(edge, F(s, e, i), rowY(i))];
        k.quad("plain", q, "#6a4426");
        k.quad("plain", [q[1], q[0], q[3], q[2]], "#6a4426");
      }
      if (!nb.rows) k.quad("plain", [P(edge, F(s, e, 0) - WALKWAY.wide, ARENA.floor), P(edge, F(s, e, 0), ARENA.floor), P(edge, F(s, e, 0), wy), P(edge, F(s, e, 0) - WALKWAY.wide, wy)], "#5e3c22");
    }
  }
  // The gate: a lintel of bone over the passage, on two posts at the stands' front.
  const g = S.filter((s) => s.gate);
  const bySide = [S[(S.indexOf(g[0]) - 1 + S.length) % S.length], S[(S.indexOf(g[g.length - 1]) + 1) % S.length]];
  if (g.length && bySide.every((s) => s.rows)) {
    const [p0, p1] = [P(g[0].a0, bySide[0].front[1], ARENA.floor), P(g[g.length - 1].a1, bySide[1].front[0], ARENA.floor)];
    const hgt = rowY(Math.min(bySide[0].rows, bySide[1].rows, 8));
    for (const p of [p0, p1]) k.beam("plain", p, [p[0], p[1] + hgt + 0.4, p[2]], 0.35, "#efe3c8", 6);
    k.beam("plain", [p0[0], p0[1] + hgt + 0.4, p0[2]], [p1[0], p1[1] + hgt + 0.4, p1[2]], 0.4, "#efe3c8", 6);
  }
  // A rope round the skin on posts at the walkway's inner edge, open at the aisles and the gate.
  for (const [j, s] of S.entries()) {
    if (!s.rows || s.aisle) continue;
    const post = (e: number): V3 => P(e ? s.a1 : s.a0, s.front[e] - WALKWAY.wide - 0.05, ARENA.floor + 0.05);
    const p = post(0);
    if (j % 2 === 0) k.beam("plain", p, [p[0], p[1] + 1.0, p[2]], 0.08, "#4a3220", 3);
    const q = post(1);
    for (const h of [0.55, 0.95]) k.beam("plain", [p[0], p[1] + h, p[2]], [q[0], q[1] + h, q[2]], 0.035, "#d6b67f", 3);
  }
}

// ── the way in: the hatch, the gate, the walkway ─────────────────────
/** The hatch's edge towards the middle, in the arena's terms (skull.ts draws the hatch at x -34, 4.4 by 3.2 half): one comes up out of it here. */
export const HATCH_DOOR: [number, number] = [-34 + 4.4 + 0.5, 0.5];
/** The sectors of the gate (no stand), and the stands' sectors on either side of it. */
const gateSides = () => {
  const S = sectors();
  const g = S.map((s, j) => (s.gate ? j : -1)).filter((j) => j >= 0);
  const n = S.length;
  return { lo: (g[0] - 1 + n) % n, hi: (g[g.length - 1] + 1) % n, aLo: S[g[0]].a0, aHi: S[g[g.length - 1]].a1 };
};
/** A point on the walkway's middle line at an angle. */
export const walkwayAt = (a: number): P3 => {
  const s = sectors()[sectorAt(a)];
  return toWorld(at(a, frontAt(s, a) - WALKWAY.wide / 2, WALKWAY.y), SKULL) as P3;
};
/**
 * From the hatch to the foot of an aisle, in the world: out of the hatch across the skin of the gate's passage, up onto
 * the walkway at the end of the stands on the nearer side, and round the walkway (a point at each sector edge) to the aisle.
 * `skinY` gives the skin's height at a point of the arena's terms.
 */
export function hatchToAisle(aisle: number, skinY: (x: number, z: number) => number): P3[] {
  const S = sectors();
  const { aLo, aHi } = gateSides();
  const al = S[aisle];
  const aA = (al.a0 + al.a1) / 2;
  const mod = (v: number) => ((v % TAU) + TAU) % TAU;
  // the shorter way round, from the gate's side nearer the aisle
  const up = mod(aA - aHi) <= mod(aLo - aA);
  const start = up ? aHi : aLo;
  const dir = up ? 1 : -1;
  const d = mod(dir * (aA - start));
  const W = (p: [number, number, number]) => toWorld(p, SKULL) as P3;
  const [hx, hz] = HATCH_DOOR;
  const out: P3[] = [W([hx, skinY(hx, hz), hz])];
  // across the passage's skin to beside the stands' end, then a step up onto the boards
  const s0 = S[sectorAt(start + dir * 1e-4)];
  const r0 = frontAt(s0, start + dir * 1e-4) - WALKWAY.wide / 2;
  const a0 = start - dir * 0.02;
  const [px, pz] = [CENTRE[0] + cos(a0) * (r0 - 0.4), CENTRE[1] + sin(a0) * (r0 - 0.4)];
  out.push(W([px, skinY(px, pz), pz]));
  const steps = S.map((o) => mod(dir * (o.a0 - start))).filter((t) => t > 0.004 && t < d).sort((p, q) => p - q);
  for (const t of [0.004, ...steps, d]) out.push(walkwayAt(start + dir * t));
  return out;
}

/**
 * Fire in the arena (moved from skull.ts on 28 Dec; FINISH line 3: "the big flat lamps round the arena"): braziers on
 * the skin inside the rope, out of the walkway, every so many sectors: three iron legs, a shallow iron bowl, coals in it
 * and a few tongues of flame, and the light they give.
 */
export function drawBraziers(k: Kit, glow: Kit, lamps: { x: number; y: number; z: number; r: number; colour: unknown; power: number }[], W: (p: P3) => V3, colour: (hex: string) => unknown) {
  const S = sectors();
  S.forEach((s, j) => {
    if (s.aisle || !s.rows || j % 11 !== 5) return;
    const a = (s.a0 + s.a1) / 2;
    const r = frontAt(s, a) - WALKWAY.wide - 0.8;
    const y = ARENA.floor + 0.08;
    const p = at(a, r, y);
    const P = (dx: number, dy: number, dz: number) => W([p[0] + dx, p[1] + dy, p[2] + dz]);
    for (let q = 0; q < 3; q++) k.beam("plain", P(cos(q * 2.1) * 0.45, 0, sin(q * 2.1) * 0.45), P(cos(q * 2.1) * 0.22, 1.3, sin(q * 2.1) * 0.22), 0.05, "#2e2a28", 3);
    const bowl = P(0, 1.3, 0);
    k.drum("plain", bowl[0], bowl[1], bowl[2], 0.42, 0.22, 8, "#3a3430");
    glow.drum("glow", bowl[0], bowl[1] + 0.2, bowl[2], 0.36, 0.04, 8, "#ff6a20");
    // flames: tongues of two crossed blades each, narrow at the top, not a ball
    for (let q = 0; q < 5; q++) {
      const [ox, oz] = [cos(q * 1.3 + j) * 0.16 * (q % 3), sin(q * 1.3 + j) * 0.16 * (q % 3)];
      const hgt = 0.35 + (q % 2) * 0.2;
      const wd = 0.12 + (q % 3) * 0.03;
      for (const [cx, cz] of [[1, 0], [0, 1]]) {
        const base0 = P(ox - cx * wd, 1.5, oz - cz * wd);
        const base1 = P(ox + cx * wd, 1.5, oz + cz * wd);
        const tip = P(ox * 1.3, 1.5 + hgt, oz * 1.3);
        glow.tri("glow", [base0, base1, tip], q === 0 ? "#ffd070" : q % 2 ? "#ff8a30" : "#ff6a20");
        glow.tri("glow", [base1, base0, tip], q === 0 ? "#ffd070" : q % 2 ? "#ff8a30" : "#ff6a20");
      }
    }
    const top = P(0, 1.75, 0);
    lamps.push({ x: top[0], y: top[1], z: top[2], r: 22, colour: colour("#ff8a30"), power: 0.45 });
  });
}

/**
 * How each stand's edges are closed (audit A29): every sector with a stand has a back wall up to its rail, so its top
 * row ends against boards wherever the bone is; and on each edge where the neighbour is lower, a cheek wall over the
 * rows the neighbour lacks. Read by the checks; drawStands draws exactly these.
 */
export function standEnds(): { backWall: number[]; cheeks: { sector: number; edge: 0 | 1; from: number; to: number }[] } {
  const S = sectors();
  const backWall: number[] = [];
  const cheeks: { sector: number; edge: 0 | 1; from: number; to: number }[] = [];
  S.forEach((s, j) => {
    if (!s.rows) return;
    backWall.push(j);
    for (const [nb, e] of [[S[(j + 1) % S.length], 1], [S[(j - 1 + S.length) % S.length], 0]] as const) if (nb.rows < s.rows) cheeks.push({ sector: j, edge: e, from: nb.rows, to: s.rows });
  });
  return { backWall, cheeks };
}
