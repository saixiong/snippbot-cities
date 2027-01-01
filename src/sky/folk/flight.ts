/**
 * How the fairies get about: in the air, from a sill, a lamp or a ledge to another, at one of three heights
 * over the floor: low over the street (under the washing and the railway, over everybody's heads), between the
 * roofs, and over them. Each height has its own map of free air from what is really drawn (`Taken`), with the
 * railway's train and the lines of washing added, and nothing beyond the edge where the balloon goes.
 *
 * A flight is take-off straight up or down to its height, the way at that height, and down to the other end.
 * Nothing here draws; where a fairy is at a time is `outAt` in `../stroll.ts`, as for those on foot.
 */
import { LAMPS } from "../city";
import { at, CASTLE, dice, ground, RAIL, RAIL_N, railNear, RINGS, SPOT, type XZ } from "../plan";
import { BUILDING } from "../register";
import { bitsOf, CELL, cellOf, COURT, distanceSteps, midOf, piecesOf, WIDE, type Taken } from "./errands-floor";
import type { Baked } from "./errands-baked";
import { Net } from "./errands-net";
import { books, BUSY, hash, kindOf, pack, pointAt, prepare, SQUARES, stays, walkerOf, type Day, type End, type Out, type Step, type Walker, type Ways } from "./errands";
import { ONE_WAY, type Kind, type Now } from "./errands-kinds";
import { FLIGHT } from "./types";

/** The three heights a fairy flies at, over the floor: the middle of its body. */
export const LAYERS = [2.6, 6.2, 15] as const;
/** Half as wide as a fairy with its wings, and how much air it keeps above and below. */
export const WINGS = 0.36;
export const CLEAR = 0.55;
/** Beyond this from the middle of the island, only low: the balloon goes round there from 11 high up. */
export const BALLOON_R = 88;
export const BALLOON_LOW = 7.5;
/** How fast a fairy goes along its way, on the average of flying and climbing. */
export const AIR_SPEED = (FLIGHT.cruise + FLIGHT.climb) / 2;

/** Lines of washing over the ring streets, as `city.ts` hangs them: only the cloths are drawn, the line isn't. */
export const WASHING: readonly { a: XZ; b: XZ; y: number }[] = (() => {
  const out: { a: XZ; b: XZ; y: number }[] = [];
  for (let i = 0; i < 90; i++) {
    const turn = dice(i * 2.7) * 360;
    const ring = RINGS[1 + Math.floor(dice(i * 5.1) * 5)];
    const [a, b] = [at(turn, ring - 0.017), at(turn, ring + 0.017)];
    if (railNear(...a) < 5) continue;
    out.push({ a, b, y: Math.max(ground(...a), ground(...b)) + 4.2 });
  }
  return out;
})();

/** Marks what isn't drawn but is solid all the same for a flyer: the train on its rails, and the lines. */
export function solids(taken: Taken) {
  for (let i = 0; i < RAIL_N; i += 2) {
    const p = RAIL[i];
    taken.stampAt(p.x, p.z, 2.3, p.y - 1.4, p.y + 4);
  }
  for (const { a, b, y } of WASHING) {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.2);
    for (let k = 0; k <= n; k++) {
      const f = k / n;
      const yy = y - Math.sin(f * Math.PI) * 0.6;
      taken.stampAt(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, 0.22, yy - 0.5, yy + 0.12);
    }
  }
}

/** One end of a flight: where the fairy hovers or sits, and what it looks at. */
export interface Perch extends End {
  y: number;
  /** sits on something; otherwise it hovers there */
  sits: boolean;
}

/** Free air at the three heights, and the flights between perches found in it. */
export class Air {
  /** for each height: how far each square is from anything a fairy would touch, up to 4 */
  readonly room: Float32Array[] = [];
  private found = new Map<string, number[][] | null>();
  /** how many hover at one perch: two fairies don't share a sill */
  private used = new Map<string, number>();

  /** for each height: the net of points in its free air */
  readonly nets: Net[] = [];
  constructor(readonly taken: Taken) {}
  /** The air as it was worked out before (`errands-baked.ts`): the train and the washing are in its map already. */
  static baked(taken: Taken, b: Baked): Air {
    const air = new Air(taken);
    b.air.forEach((room, i) => {
      air.room.push(room);
      air.nets.push(Net.from(room, WINGS, b.nets[2 + i].cells, b.nets[2 + i].links));
    });
    air.ready = true;
    return air;
  }
  /** for each height, which piece of free air each square is in (`piecesOf`), made when first asked */
  private pieces: Int32Array[] = [];
  /** All of it at once, for checks. */
  static whole(taken: Taken) {
    const air = new Air(taken);
    for (const _ of air.build());
    return air;
  }
  /** The free air of each height and its net, a little at a time; the train and the washing first. */
  *build(): Generator<void> {
    const { taken } = this;
    solids(taken);
    yield;
    for (const [i, h] of LAYERS.entries()) {
      const want = bitsOf(h - CLEAR, h + CLEAR);
      const room = yield* distanceSteps((n) => {
        const f = taken.floor[n];
        if (Number.isNaN(f) || (taken.bits[n] & want) !== 0) return true;
        if (i === 0) return false;
        const [x, z] = midOf(n);
        return Math.hypot(x, z) > BALLOON_R && f + h > BALLOON_LOW;
      });
      this.room.push(room);
      const net = new Net(room, WINGS);
      yield* net.build();
      this.nets.push(net);
    }
    this.ready = true;
  }
  ready = false;
  /** How high the air of a height is over a point. */
  height(layer: number, x: number, z: number) {
    const f = this.taken.floor[cellOf(x, z)];
    return (Number.isNaN(f) ? ground(x, z) : f) + LAYERS[layer];
  }
  /** Whether a fairy can be at a point, as high as that, without touching anything. */
  free(x: number, z: number, y: number, r = WINGS) {
    // Out where the balloon goes round, only low.
    if (Math.hypot(x, z) > BALLOON_R - 1 && y > BALLOON_LOW) return false;
    const k = Math.ceil(r / CELL);
    const n0 = cellOf(x, z);
    for (let q = -k; q <= k; q++)
      for (let p = -k; p <= k; p++) {
        if ((p * p + q * q) * CELL * CELL > r * r + CELL * CELL) continue;
        const n = n0 + p + q * WIDE;
        const f = this.taken.floor[n];
        if (Number.isNaN(f)) return false;
        if ((this.taken.bits[n] & bitsOf(y - f - CLEAR, y - f + CLEAR)) !== 0) return false;
      }
    return true;
  }
  /** Whether the air is free straight up or down from one height to another over a point. */
  column(x: number, z: number, y0: number, y1: number) {
    const [lo, hi] = [Math.min(y0, y1), Math.max(y0, y1)];
    for (let y = lo; y <= hi + 1e-6; y += 0.5) if (!this.free(x, z, y)) return false;
    return this.free(x, z, hi);
  }

  // ── perches ──
  /** Where a fairy hovers or sits at a building or a place, on the side towards `to`. */
  perch(id: string, to: XZ, nth: number, sits = false): Perch | null {
    return this.perches(id, to, nth, sits, 1)[0] ?? null;
  }
  /** Marks a spot as somebody's: nobody else is sent there this hour. */
  take(p: Perch, flight?: number[][]) {
    const key = `${p.x.toFixed(1)},${p.z.toFixed(1)},${p.y.toFixed(1)}`;
    this.used.set(key, (this.used.get(key) ?? 0) + 1);
    const k = this.near(p.x, p.z);
    const list = this.taken_.get(k);
    if (list) list.push(p.x, p.y, p.z);
    else this.taken_.set(k, [p.x, p.y, p.z]);
    void flight;
  }
  /** the places taken this hour, by squares of 0.75 (`near`): x, y, z one after the other */
  private taken_ = new Map<number, number[]>();
  private near = (x: number, z: number) => Math.floor(x / 0.75 + 1000) * 4096 + Math.floor(z / 0.75 + 1000);
  /** Whether somebody already has a place within 0.75 of a point (A24: was a look at every place taken). */
  private besideTaken(x: number, y: number, z: number) {
    const [i, j] = [Math.floor(x / 0.75 + 1000), Math.floor(z / 0.75 + 1000)];
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) {
        const list = this.taken_.get((i + a) * 4096 + j + b);
        if (!list) continue;
        for (let q = 0; q < list.length; q += 3) if (Math.hypot(list[q] - x, list[q + 1] - y, list[q + 2] - z) < 0.75) return true;
      }
    return this.still.some(([sx, sy, sz]) => Math.hypot(sx - x, sy - y, sz - z) < 0.75);
  }
  /** Forgets who was sent where: a new hour. */
  clear() {
    this.used.clear();
    this.taken_.clear();
  }
  /** Somebody standing there the whole time, from their feet to over their head: no fairy hovers in them. */
  keepClear(points: readonly [number, number, number][]) {
    this.still = points.flatMap(([x, y, z]) => [0.4, 1.1, 1.8, 2.5].map((up): [number, number, number] => [x, y + up, z]));
  }
  private still: [number, number, number][] = [];
  /** Up to `most` places to hover or sit at, the best first. */
  perches(id: string, to: XZ, nth: number, sits = false, most = 4): Perch[] {
    const found: Perch[] = [];
    const s = SPOT[id];
    const tries: { x: number; z: number; y: number; look: XZ; sits: boolean }[] = [];
    if (id === "castle") {
      // Over the court, between the towers.
      const a0 = Math.atan2(to[0] - s.x, to[1] - s.z);
      for (const r of [8, 10.5, 12.5])
        for (let k = 0; k < 18; k++) {
          const a = a0 + ((k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI) / 9;
          const [x, z] = [s.x + Math.sin(a) * r, s.z + Math.cos(a) * r];
          for (const up of [3, 5.5]) tries.push({ x, z, y: COURT + up, look: [s.x, s.z], sits: false });
        }
    } else if (s) {
      const a0 = Math.atan2(to[0] - s.x, to[1] - s.z);
      for (const by of [0, 0.5, -0.5, 1.1, -1.1, 1.8, -1.8, 2.6, -2.6])
        for (const out of [1, 2]) {
          const [x, z] = [s.x + Math.sin(a0 + by) * (s.room + out), s.z + Math.cos(a0 + by) * (s.room + out)];
          tries.push({ x, z, y: this.height(0, x, z), look: [s.x, s.z], sits: false });
        }
    } else {
      const b = BUILDING[id];
      if (!b) return [];
      const c = b.part === "castle" ? CASTLE : null;
      for (const turn of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
        const f = b.face + turn;
        const [sin, cos] = [Math.sin(f), Math.cos(f)];
        const deep = (turn % Math.PI ? b.w : b.d) / 2;
        const across = (turn % Math.PI ? b.d : b.w) / 2;
        const top = b.house ? (b.house.shop ? 1.9 : 0.3) + b.house.walls[0] : b.tall * 0.7;
        for (const right of [0, -0.3, 0.3, -0.6, 0.6].map((f) => f * across))
          for (const out of [0.55, 0.95]) {
            // A sill high up, then lower; or the ledge under the eaves, to sit on.
            const [x, z] = [b.x + cos * right + sin * (deep + out), b.z - sin * right + cos * (deep + out)];
            const look: XZ = [b.x + cos * right, b.z - sin * right];
            if (sits && b.house && out < 0.6) {
              const [px, pz] = [b.x + cos * right + sin * (deep + 0.06), b.z - sin * right + cos * (deep + 0.06)];
              tries.push({ x: px, z: pz, y: b.y + top + 0.14, look, sits: true });
            }
            for (const up of [top - 1.0, top - 2.2, top - 3.4, top - 4.6, 3.2, 2.4])
              if (up > 2.2 && up < b.tall - 0.6) tries.push({ x, z, y: b.y + up, look, sits: false });
          }
        if (c) break;
      }
    }
    let n = 0;
    for (const t of tries) {
      const key = `${t.x.toFixed(1)},${t.z.toFixed(1)},${t.y.toFixed(1)}`;
      // One fairy to a spot, and not right beside another: two at one sill would be in each other.
      if ((this.used.get(key) ?? 0) > 0 || this.besideTaken(t.x, t.y, t.z)) continue;
      const clear = t.sits ? this.free(t.x, t.z, t.y + 0.4, 0.2) : this.free(t.x, t.z, t.y);
      if (!clear) continue;
      // Somewhere near to rise from or come down to, clear of the eaves: the low air is enough to know.
      const p = { id, kind: "window" as const, x: t.x, z: t.z, y: t.y, look: t.look, sits: t.sits };
      if (!this.takeoff(p, 0) && !this.takeoff(p, 1)) continue;
      if (n++ < nth % 2) continue;
      found.push({ id, kind: t.sits ? "perch" : s ? "place" : "window", x: t.x, z: t.z, y: t.y, look: t.look, sits: t.sits });
      if (found.length >= most) break;
    }
    return found;
  }
  /**
   * Where a fairy rises from a perch to a height: straight up if it can, else a little way out from the wall
   * first, at the perch's height, so that it doesn't rise into the eaves.
   */
  takeoff(p: Perch, layer: number): [number, number] | null {
    let [dx, dz] = [p.x - p.look[0], p.z - p.look[1]];
    const l = Math.hypot(dx, dz);
    [dx, dz] = l > 1e-3 ? [dx / l, dz / l] : [0, 0];
    const y0 = p.y + (p.sits ? 0.45 : 0);
    for (const d of l > 1e-3 ? [0.6, 1.1, 1.7, 2.4, 3.2] : [0]) {
      const [x, z] = [p.x + dx * d, p.z + dz * d];
      let ok = true;
      for (let f = 0.2; f <= d + 1e-6 && ok; f += 0.2) ok = this.free(p.x + dx * f, p.z + dz * f, y0);
      if (ok && this.column(x, z, y0, this.height(layer, x, z))) return [x, z];
    }
    return null;
  }
  /** The street lamps near a way, in the order one meets them: the lamplighter's stops. */
  lampsAlong(pts: number[][], most = 6): Perch[] {
    const out: Perch[] = [];
    let last = -99;
    for (let i = 0; i < pts.length; i++) {
      const [x, z] = pts[i];
      for (const [n, l] of LAMPS.entries()) {
        if (Math.abs(l[0] - x) > 1.6 || Math.abs(l[2] - z) > 1.6) continue;
        if (Math.hypot(l[0] - x, l[2] - z) > 1.6 || out.some((o) => o.id === `lamp ${n}`)) continue;
        if (i - last < 4) continue;
        const y = l[1] + 2.75;
        if (!this.free(l[0], l[2], y)) continue;
        out.push({ id: `lamp ${n}`, kind: "lamp", x: l[0], z: l[2], y, look: [l[0], l[2]], sits: false });
        last = i;
        if (out.length >= most) return out;
      }
    }
    return out;
  }

  // ── ways in the air ──
  /** Fewer corners, where the air between two points is free. */
  private straighten(layer: number, pts: XZ[]): XZ[] {
    const room = this.room[layer];
    const clear = (a: XZ, b: XZ) => {
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (CELL * 0.5));
      for (let i = 0; i <= n; i++)
        if (!(room[cellOf(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n)] >= WINGS + 0.05))
          return false;
      return true;
    };
    const out: XZ[] = [pts[0]];
    for (let i = 0; i < pts.length - 1; ) {
      let j = Math.min(pts.length - 1, i + 40);
      while (j > i + 1 && !clear(pts[i], pts[j])) j--;
      out.push(pts[j]);
      i = j;
    }
    return out;
  }
  /**
   * A flight from one perch to another: up or down to a height, along it, and down or up to the other.
   * Points are x, z, y; null where none is found.
   */
  flight(a: Perch, b: Perch): number[][] | null {
    const key = `${a.x.toFixed(2)},${a.z.toFixed(2)},${a.y.toFixed(2)}>${b.x.toFixed(2)},${b.z.toFixed(2)},${b.y.toFixed(2)}`;
    const rev = `${b.x.toFixed(2)},${b.z.toFixed(2)},${b.y.toFixed(2)}>${a.x.toFixed(2)},${a.z.toFixed(2)},${a.y.toFixed(2)}`;
    if (this.found.has(key)) return this.found.get(key)!;
    if (this.found.has(rev)) {
      const r = this.found.get(rev);
      return r ? [...r].reverse() : null;
    }
    let best: number[][] | null = null;
    const crow = Math.hypot(b.x - a.x, b.z - a.z);
    for (let layer = 0; layer < LAYERS.length && !best; layer++) {
      const [ta, tb] = [this.takeoff(a, layer), this.takeoff(b, layer)];
      if (!ta || !tb) continue;
      // Two pieces of air that don't hang together have no way between them: not even looked for (A24).
      const piece = (this.pieces[layer] ??= piecesOf(this.room[layer], WINGS));
      if (!piece[cellOf(...ta)] || piece[cellOf(...ta)] !== piece[cellOf(...tb)]) continue;
      const cells = this.nets[layer].way(ta, tb);
      if (!cells) continue;
      let way = 0;
      for (let i = 1; i < cells.length; i++) way += Math.hypot(cells[i][0] - cells[i - 1][0], cells[i][1] - cells[i - 1][1]);
      if (layer < 2 && way > crow * 1.7 + 8) continue;
      const line = this.straighten(layer, cells);
      // Over the way, at the height of that layer over each point, with no step steeper than a climb.
      const fine: number[][] = [];
      for (let i = 1; i < line.length; i++) {
        const [p, q] = [line[i - 1], line[i]];
        const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.5));
        for (let m = i === 1 ? 0 : 1; m <= n; m++) {
          const [x, z] = [p[0] + ((q[0] - p[0]) * m) / n, p[1] + ((q[1] - p[1]) * m) / n];
          fine.push([x, z, this.height(layer, x, z)]);
        }
      }
      // The air of a layer follows the floor; where the floor steps, the flight eases over it.
      for (let pass = 0; pass < 2; pass++)
        for (let i = 1; i < fine.length; i++) {
          const run = Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]);
          fine[i][2] = Math.max(fine[i][2], fine[i - 1][2] - run * 0.8);
          const j = fine.length - 1 - i;
          fine[j][2] = Math.max(fine[j][2], fine[j + 1][2] - run * 0.8);
        }
      if (!fine.every(([x, z, y]) => this.free(x, z, y, WINGS))) continue;
      const [ya, yb] = [a.y + (a.sits ? 0.45 : 0), b.y + (b.sits ? 0.45 : 0)];
      best = [
        [a.x, a.z, ya],
        ...(Math.hypot(ta[0] - a.x, ta[1] - a.z) > 0.05 ? [[ta[0], ta[1], ya]] : []),
        [ta[0], ta[1], fine[0][2]],
        ...fine.slice(1, -1),
        [tb[0], tb[1], fine[fine.length - 1][2]],
        ...(Math.hypot(tb[0] - b.x, tb[1] - b.z) > 0.05 ? [[tb[0], tb[1], yb]] : []),
        [b.x, b.z, yb],
      ];
    }
    this.found.set(key, best);
    return best;
  }
}

/**
 * Fairies don't fly into each other. Every round in the air is made to last 120 or 240 seconds (a longer
 * wait at the start), so that all of them together begin again every 240 seconds; then, one after the other,
 * each is given a time to set off at which, over those 240 seconds, it comes near no fairy given one before
 * it. Who flies with somebody keeps their time and is given theirs first.
 */
export const AIR_ROUND = 240;
const DT = 0.2;
/** Two fairies a fifth of a second apart may close by 0.6 between two looks: so this much apart at each look. */
const NEAR = 0.8;
export function apart(flyers: Walker[], at: (w: Walker, t: number) => { x: number; y: number; z: number; shown: number }) {
  const spacer = new Spacer(at);
  for (const w of [...flyers].sort((a, b) => b.round - a.round)) if (!w.together) spacer.add(w) || (w.steps = w.steps);
}
/** Gives fairies their times one at a time, as they are sent out: each meets none given one before it. */
export class Spacer {
  private seen = new Map<number, number[]>();
  private many = Math.round((AIR_ROUND * 2) / DT);
  constructor(
    private at: (w: Walker, t: number) => { x: number; y: number; z: number; shown: number },
    /** raises or lowers the middle of a flight by so much, if the air there is free; false if not */
    private lift?: (w: Walker, dy: number) => boolean,
  ) {}
  private key = (i: number, k: number) => ((i * 73856093) ^ (k * 83492791)) >>> 0;
  /** Somebody at a point from moment `n` for `b` moments: a fairy that hovers stays put for hundreds of them. */
  private keep(x: number, y: number, z: number, n: number, b: number) {
    const id = this.key(Math.floor(x / NEAR), Math.floor(z / NEAR));
    const list = this.seen.get(id);
    if (list) list.push(x, y, z, n, b);
    else this.seen.set(id, [x, y, z, n, b]);
  }
  /** Runs of moments at one point, as start and length: `at(i)` is where moment i is in `pts`, or -1 if not out. */
  private static runs(pts: Float32Array, count: number, at: (i: number) => number): number[] {
    const out: number[] = [];
    for (let u = 0; u < count; ) {
      const m = at(u);
      if (m < 0) {
        u++;
        continue;
      }
      let e = u + 1;
      for (; e < count; e++) {
        const q = at(e);
        if (q < 0 || pts[q] !== pts[m] || pts[q + 1] !== pts[m + 1] || pts[q + 2] !== pts[m + 2]) break;
      }
      out.push(u, e - u);
      u = e;
    }
    return out;
  }
  /** One round of somebody, from time 0 as they are now, in steps of DT: x, y, z, and whether out. */
  private track(w: Walker, len: number) {
    const pts = new Float32Array(len * 4);
    for (let n = 0; n < len; n++) {
      const p = this.at(w, n * DT);
      pts[n * 4] = p.x;
      pts[n * 4 + 1] = p.y;
      pts[n * 4 + 2] = p.z;
      pts[n * 4 + 3] = p.shown > 0 ? 1 : 0;
    }
    return pts;
  }
  /**
   * Into `bad`: for each way of setting off `s` steps later, how often the round in `pts` would come near a
   * fairy given its time before. Setting off `s` later puts its step m at the moments n with (n + s) % len = m.
   */
  private count(pts: Float32Array, len: number, bad: Uint16Array) {
    // Its step m near somebody there at moment n meets them for the shift (m - n) mod len. A run of A steps at one
    // point near a run of B moments adds a trapezoid over the shifts: four marks, summed twice (A24: the same
    // counts as step by step, which were half of all the crowd's work, 12.7 of 24.6 s at one o'clock).
    const many = this.many;
    const L = many + 2 * len + 4;
    const dd = new Float64Array(L + 2);
    const own = Spacer.runs(pts, len, (m) => (pts[m * 4 + 3] ? m * 4 : -1));
    for (let j = 0; j < own.length; j += 2) {
      const [m0, A] = [own[j], own[j + 1]];
      const [x, y, z] = [pts[m0 * 4], pts[m0 * 4 + 1], pts[m0 * 4 + 2]];
      const [i, k] = [Math.floor(x / NEAR), Math.floor(z / NEAR)];
      for (let a = -1; a <= 1; a++)
        for (let c = -1; c <= 1; c++) {
          const list = this.seen.get(this.key(i + a, k + c));
          if (!list) continue;
          for (let q = 0; q < list.length; q += 5) {
            const dy = list[q + 1] - y;
            if (dy > NEAR || dy < -NEAR) continue;
            if (Math.hypot(list[q] - x, dy, list[q + 2] - z) >= NEAR) continue;
            const B = list[q + 4];
            const base = m0 - list[q + 3] - B + 1 + many;
            dd[base] += 1;
            dd[base + A] -= 1;
            dd[base + B] -= 1;
            dd[base + A + B] += 1;
          }
        }
    }
    let [d1, v] = [0, 0];
    for (let i = 0; i < L; i++) {
      d1 += dd[i];
      v += d1;
      if (v) {
        const s = (((i - many) % len) + len) % len;
        bad[s] = Math.min(65535, bad[s] + v);
      }
    }
  }
  /** The way of setting off nearest to its own that meets nobody; else the one that meets fewest. */
  private choose(bad: Uint16Array, len: number) {
    let best = 0;
    for (let d = 0; d < len; d++) {
      const s = d % 2 ? (d + 1) / 2 : (len - d / 2) % len;
      if (bad[s] < bad[best]) best = s;
      if (!bad[best]) break;
    }
    return best;
  }
  private put(pts: Float32Array, len: number, s: number) {
    const at = (n: number) => {
      const m = ((n + s) % len) * 4;
      return pts[m + 3] ? m : -1;
    };
    const r = Spacer.runs(pts, this.many, at);
    for (let j = 0; j < r.length; j += 2) {
      const m = at(r[j]);
      this.keep(pts[m], pts[m + 1], pts[m + 2], r[j], r[j + 1]);
    }
  }
  /**
   * One more fairy: its round made 120, 240 or 480 seconds long, and the time it sets off at chosen. False, and
   * nothing kept, if there is no time at which it meets nobody.
   */
  add(w: Walker): boolean {
    // A round longer than the longest of the air waits less at its stops, so that it fits in.
    if (w.round > AIR_ROUND * 2) {
      const stops = w.steps.filter((x) => !x.go);
      const still = stops.reduce((a, x) => a + x.secs, 0);
      const k = Math.max(0, still - (w.round - AIR_ROUND * 2)) / (still || 1);
      for (const x of stops) x.secs = Math.max(4, x.secs * k);
      w.round = w.steps.reduce((a, x) => a + x.secs, 0);
    }
    if (w.round > AIR_ROUND * 2) {
      // So long a way keeps its time.
      const len = Math.round((AIR_ROUND * 2) / DT);
      const pts = this.track(w, len);
      const bad = new Uint16Array(len);
      this.count(pts, len, bad);
      if (bad[0]) return false;
      this.put(pts, len, 0);
      return true;
    }
    let want = (AIR_ROUND / 2) * 2 ** Math.max(0, Math.ceil(Math.log2(w.round / (AIR_ROUND / 2))));
    const tried = [0.55, -1.0, 1.6];
    for (;;) {
      w.steps[0].secs += want - w.round;
      w.round = want;
      const len = Math.round(w.round / DT);
      const pts = this.track(w, len);
      const bad = new Uint16Array(len);
      this.count(pts, len, bad);
      const s = this.choose(bad, len);
      // No free moment in so short a round: a longer wait at the start gives more of them; then a little
      // higher or lower in the air than the others.
      if (bad[s] && want < AIR_ROUND) {
        want *= 2;
        continue;
      }
      if (bad[s] && this.lift && tried.length) {
        const dy = tried.shift()!;
        if (this.lift(w, dy)) continue;
      }
      if (bad[s]) return false;
      w.phase = (w.phase + s / len) % 1;
      this.put(pts, len, s);
      return true;
    }
  }
  /** A group with fairies in it: all of them set off later together, so that its fairies meet no other. */
  addGroup(members: Walker[]) {
    const flyers = members.filter((w) => w.flies);
    if (!flyers.length) return;
    const R = Math.max(...members.map((w) => w.round));
    const len = Math.round(Math.min(R, AIR_ROUND * 2) / DT);
    const tracks = flyers.map((w) => this.track(w, len));
    const bad = new Uint16Array(len);
    for (const pts of tracks) this.count(pts, len, bad);
    const s = this.choose(bad, len);
    for (const w of members) w.phase = (w.phase + (s * DT) / w.round) % 1;
    for (const pts of tracks) this.put(pts, len, s);
  }
}
/** The middle of a flight raised by `dy` (back again if negative), where the air there is free: not its two perches. */
export function lifter(air: Air) {
  return (w: Walker, dy: number) => {
    const n = w.pts.length / 3;
    for (let i = 1; i < n - 1; i++) if (!air.free(w.pts[i * 3], w.pts[i * 3 + 1], w.pts[i * 3 + 2] + dy)) return false;
    for (let i = 1; i < n - 1; i++) w.pts[i * 3 + 2] += dy;
    // The way is a little longer up and down: the steps of the round are stretched to it.
    const was = w.long;
    w.gone = lengths3(w.pts);
    w.long = w.gone[n - 1];
    const k = w.long / (was || 1);
    for (const s of w.steps)
      if (s.go) [s.a, s.b] = [s.a * k, s.b * k];
      else s.s *= k;
    prepare(w);
    return true;
  };
}
/**
 * A fairy that finds no way through the air between two doors near each other walks it: they walk short ways.
 * Its words say so.
 */
export function onFoot(ways: Ways, o: Out, day: Day, now: Now, n: number): Walker | null {
  const fa = BUILDING[o[1]] ?? SPOT[o[1]];
  const ta = BUILDING[o[2]] ?? SPOT[o[2]];
  if (!fa || !ta || Math.hypot(fa.x - ta.x, fa.z - ta.z) > 18) return null;
  const w = walkerOf(ways, o, day, now, n);
  if (!w) return null;
  const walk = (s: string) => s.replace(/^Flies back/, "Walks back").replace(/^Flies home/, "Walks home").replace(/^Flies/, "Walks with");
  w.say = walk(w.say);
  w.home = walk(w.home);
  return w;
}
/** Lengths along a flight, up and down counted as well as along. */
export const lengths3 = (pts: Float32Array) => {
  const gone = new Float32Array(pts.length / 3);
  for (let i = 1; i < gone.length; i++)
    gone[i] =
      gone[i - 1] +
      Math.hypot(pts[i * 3] - pts[i * 3 - 3], pts[i * 3 + 1] - pts[i * 3 - 2], pts[i * 3 + 2] - pts[i * 3 - 1]);
  return gone;
};
const sitsFor = new Set(["gutters", "seeds", "orrery", "pollen", "blossoms"]);
/** A fairy of the books in the air: its two perches, the flight between, and the steps of its round. */
export function flyerOf(air: Air, ways: Ways, o: Out, day: Day, now: Now, n: number): Walker | null {
  const [key, from, to, code] = o;
  const words = day.kinds[code];
  const k: Kind | null =
    kindOf(o, now, day.who?.[key]?.[4] ?? "") ??
    (words ? books(o, words) : null);
  if (!k) return null;
  const fa = BUILDING[from] ?? SPOT[from];
  const ta = BUILDING[to] ?? SPOT[to];
  if (!fa || !ta) return null;
  const sits = sitsFor.has(code);
  // The first two places at each end that a flight joins.
  let found: [Perch, Perch, number[][]] | null = null;
  const [as, bs] = [air.perches(from, [ta.x, ta.z], n, false, 3), air.perches(to, [fa.x, fa.z], n, sits, 3)];
  for (let i = 0; i < 5 && !found; i++) {
    const [a, b] = [as[[0, 0, 1, 1, 2][i]], bs[[0, 1, 0, 1, 2][i]]];
    if (!a || !b) continue;
    const f = from === to ? [[a.x, a.z, a.y]] : air.flight(a, b);
    if (f) found = [a, b, f];
  }
  if (!found) return null;
  let [a, b, there] = found;
  const both = words ? words.both : !ONE_WAY.has(code);
  // By a square on the way, if it is hardly out of the way: a while there over the crowd.
  let via: { id: string; s: number; p: Perch } | null = null;
  if (both && from !== to && !sits && code !== "lamps" && dice(hash(key) * 0.61) < 0.7) {
    const crow = Math.hypot(b.x - a.x, b.z - a.z);
    let best: { id: string; d: number } | null = null;
    for (const id of BUSY) {
      const q = SPOT[id];
      if (!q || id === from || id === to) continue;
      const out = Math.hypot(q.x - a.x, q.z - a.z) + Math.hypot(b.x - q.x, b.z - q.z);
      const far = id === "landing" || id === "castle" ? 2.4 : 1.8;
      const d = out + (ways.visits.get(id) ?? 0) * 0.35;
      if (out <= crow * far + 20 && (!best || d < best.d)) best = { id, d };
    }
    const mid = best && air.perches(best.id, [(a.x + b.x) / 2, (a.z + b.z) / 2], n + 1, false, 2)[0];
    if (best && mid && Math.hypot(mid.x - SPOT[best.id].x, mid.z - SPOT[best.id].z) < 13.5) {
      const [one, two] = [air.flight(a, mid), air.flight(mid, b)];
      if (one && two) {
        let d = 0;
        for (let i = 1; i < one.length; i++) d += Math.hypot(one[i][0] - one[i - 1][0], one[i][1] - one[i - 1][1], one[i][2] - one[i - 1][2]);
        there = [...one, ...two.slice(1)];
        via = { id: best.id, s: d, p: mid };
        air.take(mid);
        ways.visits.set(best.id, (ways.visits.get(best.id) ?? 0) + 1);
      }
    }
  }
  air.take(a, there.slice(0, 3));
  air.take(b, there.slice(-3));
  // The lamplighter stops at each lamp on the way.
  const lamps = code === "lamps" ? air.lampsAlong(there) : [];
  const pts = pack(there.map(([x, z, y]) => [x, z, y]));
  const gone = lengths3(pts);
  const long = gone[gone.length - 1];
  const speed = AIR_SPEED * (0.9 + dice(hash(key) * 0.29) * 0.2);
  const face = (e: Perch, x: number, z: number) => Math.atan2(e.look[0] - x, e.look[1] - z);
  const fa_ = face(a, a.x, a.z);
  const fb = face(b, b.x, b.z);
  const [t0, t1] = stays(code, long / speed, n).map((x) => x * 0.6);
  const go = (s0: number, s1: number, prop: Step["prop"]): Step => ({ go: true, a: s0, b: s1, secs: Math.max(0.4, Math.abs(s1 - s0) / speed), prop });
  let steps: Step[];
  if (!both) {
    steps = [
      { go: false, s: 0, secs: 2.5, act: k.here, prop: k.out, face: fa_, shown: [0, 1] },
      go(0, long, k.out),
      { go: false, s: long, secs: 2.5, act: k.there, prop: k.out, face: fb, shown: [1, 0] },
      { go: false, s: long, secs: 600 + dice(n * 5.1) * 300, act: "wait", prop: null, face: fb, shown: [0, 0] },
    ];
  } else if (lamps.length) {
    // Along the way, a stop at each lamp nearest to it; then the way back without stopping.
    const near = (p: Perch) => {
      let best = [0, Infinity];
      for (let i = 0; i < gone.length; i++) {
        const d = Math.hypot(pts[i * 3] - p.x, pts[i * 3 + 1] - p.z);
        if (d < best[1]) best = [i, d];
      }
      return gone[best[0]];
    };
    const at_ = lamps.map(near).sort((p, q) => p - q);
    steps = [{ go: false, s: 0, secs: t0, act: k.here, prop: k.tool ?? null, face: fa_ }];
    let s = 0;
    for (const x of at_) {
      if (x - s < 1 || long - x < 1) continue;
      // Facing on along the way while it lights the lamp under it.
      const [p, q] = [pointAt(pts, gone, x - 0.5), pointAt(pts, gone, x + 0.5)];
      steps.push(go(s, x, k.out), { go: false, s: x, secs: 2.6, act: "light", prop: k.out, face: Math.atan2(q[0] - p[0], q[2] - p[2]) });
      s = x;
    }
    steps.push(go(s, long, k.out), { go: false, s: long, secs: t1, act: k.there, prop: k.hers ?? null, face: fb }, go(long, 0, k.home));
  } else if (via) {
    // There by the square, a while over it, on to the far end, and straight back.
    const sq = SQUARES.find((x) => x.id === via!.id)!;
    const stay = 90 + dice(n * 1.3) * 60;
    steps = [
      { go: false, s: 0, secs: Math.max(10, t0 - stay * 0.5), act: k.here, prop: k.tool ?? null, face: fa_ },
      go(0, via.s, k.out),
      { go: false, s: via.s, secs: stay, act: sq.act, prop: k.out, face: face(via.p, via.p.x, via.p.z) },
      go(via.s, long, k.out),
      { go: false, s: long, secs: Math.max(20, t1 * 0.5), act: k.there, prop: k.hers ?? null, face: fb },
      go(long, 0, k.home),
    ];
  } else
    steps = [
      { go: false, s: 0, secs: t0, act: k.here, prop: k.tool ?? null, face: fa_ },
      go(0, long, k.out),
      { go: false, s: long, secs: t1, act: b.sits ? ("perch" as never) : k.there, prop: k.hers ?? null, face: fb },
      go(long, 0, k.home),
    ];
  return prepare({
    id: `out ${key}`,
    book: key,
    who: day.who?.[key],
    people: "fairy",
    child: !!k.child,
    kind: k.id,
    code,
    say: k.say,
    home: k.back,
    ends: [a, b],
    pts,
    gone,
    long,
    steps,
    round: steps.reduce((x, y) => x + y.secs, 0),
    phase: dice(hash(key) * 0.17 + 3),
    lag: 0,
    side: 0,
    speed,
    lead: `out ${key}`,
    flies: true,
    ...(via ? { on: { at: 2, there: 4, back: 5, says: SQUARES.find((x) => x.id === via!.id)!.says.replace("{sq}", `{${via.id}}`).replace(/^On the way/, "Flying") } } : {}),
  });
}
