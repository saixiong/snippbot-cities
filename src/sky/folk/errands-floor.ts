/**
 * What there is to stand on outdoors, and what stands in the way, worked out from what is really drawn.
 *
 * `floorAt` is the height somebody's feet are at: the ground, but the deck of a bridge over the river, the
 * steps up through a gate in the inner wall, the great stair up to the castle and the castle's court. It is
 * NaN where nobody can stand: water, the castle's rock, beyond the edge.
 *
 * `Taken` is a map of the city in squares of `CELL`: for each square, which bands of height over its floor
 * something drawn passes through. Walkers need the bands from knee to over the head free; a fairy needs the
 * bands round the height it flies at. Nothing here draws.
 */
import { CASTLE, CRAG, edge, GATE_TURNS, ground, RIVER, riverNear, RINGS, SPOT, WALL } from "../plan";

export const CELL = 0.25;
export const HALF = 112;
export const WIDE = Math.round((HALF * 2) / CELL);
export const cellOf = (x: number, z: number) => {
  const [i, j] = [Math.floor((x + HALF) / CELL), Math.floor((z + HALF) / CELL)];
  return i < 0 || j < 0 || i >= WIDE || j >= WIDE ? 0 : j * WIDE + i;
};
export const midOf = (n: number): [number, number] => [
  ((n % WIDE) + 0.5) * CELL - HALF,
  (Math.floor(n / WIDE) + 0.5) * CELL - HALF,
];

// ── what one stands on ───────────────────────────────────────────────
const RAD = Math.PI / 180;
/** The top of the drum that is the castle's court, and of the low rim round it. */
export const COURT = 28.05;
const RIM_TOP = 28.6;
/** The great stair from the noble houses up to the castle: half as wide as one may walk on it. */
export const STAIR_HALF = 2.3;
/** Where the rim round the court ends, and the top step, from the castle's middle towards the front; how much each step goes down. */
const RIM_OUT = 18.25;
const STAIR_TOP = 17.5;
const STEP0 = 28.4;
const STAIR_DROP = 0.48 / 0.55;
/** The steps in a gate: the floor of the gateway, and how far out its first step begins. */
const GATE_HALF = 2.25;
const GATE_FLOOR = 13.05;
/** The bridges over the river, as `city.ts` puts one at every ring street. */
export const BRIDGE_SPAN = 3.2;
export const BRIDGE_HALF = 1.1;
export interface Bridge {
  x: number;
  z: number;
  /** which way the river goes there; the deck goes across it */
  a: number;
  y: number;
}
export const BRIDGES: readonly Bridge[] = RINGS.map((r) => {
  const i = Math.round(r * 40);
  const p = RIVER[Math.min(39, i)];
  const q = RIVER[Math.min(40, i + 1)];
  return { x: p[0], z: p[1], a: Math.atan2(q[0] - p[0], q[1] - p[1]), y: ground(...p) };
});
/** A point in a bridge's own directions: across the river, and along it. */
export const onBridge = (b: Bridge, x: number, z: number) => {
  const [dx, dz] = [x - b.x, z - b.z];
  const [c, s] = [Math.cos(b.a), Math.sin(b.a)];
  return { across: c * dx - s * dz, along: s * dx + c * dz };
};
export const deckAt = (b: Bridge, across: number) =>
  b.y + 0.15 + Math.sin(((across + BRIDGE_SPAN) / (BRIDGE_SPAN * 2)) * Math.PI) * 1.1;
/** Water, where there is no bridge. */
export const WATER = 2.4;

/**
 * The Step Gardens (`wonders.ts`, place "gardens", the lead's of 28 Dec 16:26), in the place's own directions (x
 * across, z out to the street): three terraces, each a box with a lawn on it 0.4 in from its edge, the highest at
 * the back; steps in the middle (|x| < 1.1) from the street up to the lowest lawn (0.36 deep from z 8, as many as
 * it takes, the last at the street) and five from each lawn up to the next (0.32 deep, from z 2.6 and z -2.8, the
 * top one level with the upper lawn); a stair up each side (x 8.4 to 10, nine steps 1.5 deep from z 7.75 back,
 * from the street at its foot to level with the top lawn); and two beds on each terrace, which the page draws
 * apart from the city (so the map of what is drawn never has them) and nobody stands in.
 */
const TERRACES = [0, 1, 2].map((k) => ({ half: 9.5 - k, z: -5.6 + k * 5.4, top: 2.9 - k * 1.45 }));
export const BEDS = [0, 1, 2].flatMap((k) => [-1, 1].map((sx) => ({ x: sx * 3.9, z: -5.4 + k * 5.4 })));
/** A point of the gardens' own directions in the city's. */
export const fromGardens = (lx: number, lz: number): [number, number] => {
  const s = SPOT.gardens;
  const [c, n] = [Math.cos(s.face), Math.sin(s.face)];
  return [s.x + c * lx + n * lz, s.z - n * lx + c * lz];
};
/** A point in the gardens' own directions. */
export const inGardens = (x: number, z: number): [number, number] => {
  const s = SPOT.gardens;
  const [dx, dz] = [x - s.x, z - s.z];
  const [c, n] = [Math.cos(s.face), Math.sin(s.face)];
  return [c * dx - n * dz, n * dx + c * dz];
};
/** The ground at a point of the gardens' own directions, over the place's foot. */
const groundIn = (lx: number, lz: number) => ground(...fromGardens(lx, lz)) - SPOT.gardens.y;
let feet: { street: number; n: number; side: [number, number] } | null = null;
/** Where the middle steps and the side stairs begin: as `wonders.ts` works them out. */
const footing = () => {
  if (feet) return feet;
  const street = Math.min(-0.3, groundIn(0, 8.4));
  feet = { street, n: Math.ceil((0.16 - street) / 0.3), side: [Math.min(0, groundIn(-9.2, 7)), Math.min(0, groundIn(9.2, 7))] };
  return feet;
};
/** The floor in the gardens over the place's own foot, NaN in a bed, undefined outside the gardens. */
export function gardenAt(x: number, z: number): number | undefined {
  const s = SPOT.gardens;
  if (Math.abs(x - s.x) > 16 || Math.abs(z - s.z) > 16) return undefined;
  const [lx, lz] = inGardens(x, z);
  const ax = Math.abs(lx);
  const f = footing();
  const front = 8 + f.n * 0.36;
  if (ax > 10 || lz < -8.4 || lz > (ax < 1.1 ? front : 8.2)) return undefined;
  // Who stands at a bed stands before it: its box and the earth on it are 0.5 high.
  if (BEDS.some((b) => Math.abs(lx - b.x) < 2.7 + 0.05 && Math.abs(lz - b.z) < 1.6 + 0.05)) return NaN;
  let top = -Infinity;
  for (const t of TERRACES)
    if (ax < t.half && Math.abs(lz - t.z) < 2.8) {
      // The lawn, 0.16 thick, 0.4 in from the box's edge; the box's own top round it.
      const lawn = ax < t.half - 0.4 && Math.abs(lz - t.z) < 2.4;
      top = Math.max(top, t.top + (lawn ? 0.16 : 0));
    }
  if (ax < 1.1) {
    // The middle steps: up from the street, and between the lawns.
    if (lz >= 8 && lz < front) top = Math.max(top, 0.16 - ((Math.floor((lz - 8) / 0.36) + 1) * (0.16 - f.street)) / f.n);
    for (const [from, low] of [[2.6, 0.16], [-2.8, 1.61]] as const)
      if (lz >= from && lz < from + 1.6) top = Math.max(top, low + 1.45 - Math.floor((lz - from) / 0.32) * 0.29);
  }
  // The side stairs: their steps' tops (0.4 or more each) taken as one slope through their middles.
  if (ax > 8.4 && lz > -5.75 && lz < 7.75) {
    const foot = f.side[lx < 0 ? 0 : 1];
    const i = Math.max(0, Math.min(8, (7 - lz) / 1.5));
    top = Math.max(top, foot + ((i + 1) * (3.06 - foot)) / 9);
  }
  return top === -Infinity ? undefined : s.y + top;
}

/** Which zone a point is in: for the checks, which allow a step's height on stairs. */
export type Zone = "ground" | "court" | "stair" | "gate" | "bridge" | "garden";
export function zoneAt(x: number, z: number): Zone | null {
  const [cx, cz] = CASTLE;
  const d = Math.hypot(x - cx, z - cz);
  if (d < 16.4) return "court";
  if (Math.abs(x - cx) < STAIR_HALF && z - cz > 16.4 && z - cz < 33) return "stair";
  if (d < CRAG + 1.8) return null;
  for (const b of BRIDGES) {
    if (Math.abs(x - b.x) > 4 || Math.abs(z - b.z) > 4) continue;
    const { across, along } = onBridge(b, x, z);
    if (Math.abs(across) <= BRIDGE_SPAN && Math.abs(along) < BRIDGE_HALF) return "bridge";
  }
  if (gardenAt(x, z) !== undefined) {
    // The gardens' side stairs are walked as a slope, like the great stair: a step's height off at most.
    const [lx] = inGardens(x, z);
    return Math.abs(lx) > 8.4 ? "stair" : "garden";
  }
  if (Math.abs(d - WALL) < 5.5)
    for (const g of GATE_TURNS) {
      const a = g * RAD;
      const lx = Math.cos(a) * (x - cx) - Math.sin(a) * (z - cz);
      const lz = Math.sin(a) * (x - cx) + Math.cos(a) * (z - cz);
      if (lz > 0 && Math.abs(lx) < GATE_HALF) return "gate";
    }
  return "ground";
}
/** Whether a point may be near the river at all: it runs between these turns. */
const nearRiver = (x: number, z: number) => {
  const t = Math.atan2(x - CASTLE[0], z - CASTLE[1]) / RAD;
  return t > -37 && t < -14;
};
/** How high the floor is where somebody stands there, or NaN where nobody can. */
export function floorAt(x: number, z: number): number {
  const [cx, cz] = CASTLE;
  const d = Math.hypot(x - cx, z - cz);
  const zone = zoneAt(x, z);
  if (zone === null) return NaN;
  if (zone === "court") return COURT;
  const garden = gardenAt(x, z);
  if (garden !== undefined) return garden;
  if (zone === "stair") {
    const u = z - cz;
    if (u < 17) return COURT + ((RIM_TOP - COURT) * (u - 16.4)) / 0.6;
    // Over the rim; then down onto the noses of the steps, whose tops lie on one line.
    const tops = STEP0 - STAIR_DROP * (u - STAIR_TOP);
    if (u < RIM_OUT) return RIM_TOP;
    if (u < RIM_OUT + 0.6) {
      const f = (u - RIM_OUT) / 0.6;
      return RIM_TOP + (STEP0 - STAIR_DROP * (RIM_OUT + 0.6 - STAIR_TOP) - RIM_TOP) * f;
    }
    return Math.max(ground(x, z), tops);
  }
  if (zone === "bridge")
    for (const b of BRIDGES) {
      if (Math.abs(x - b.x) > 4 || Math.abs(z - b.z) > 4) continue;
      const { across, along } = onBridge(b, x, z);
      if (Math.abs(across) <= BRIDGE_SPAN && Math.abs(along) < BRIDGE_HALF)
        return deckAt(b, across);
    }
  if (zone === "gate") {
    const out = d - WALL;
    // The gateway is level with the ground inside; outwards its steps go down to the street.
    return Math.max(ground(x, z), Math.min(GATE_FLOOR, 14.6 - out));
  }
  if (nearRiver(x, z) && riverNear(x, z) < WATER) return NaN;
  if (d > edge(Math.atan2(x - cx, z - cz)) - 0.6) return NaN;
  if (d < WALL && d > WALL - 1.6) return NaN; // the foot of the wall, inside
  return ground(x, z);
}

// ── what is drawn, by bands of height over the floor ─────────────────
/** The edges of the bands, from under the floor up: each square knows which of them something passes through. */
export const BANDS = [
  -0.6, 0.38, 0.6, 1.0, 1.4, 1.75, 2.1, 2.6, 3.1, 3.6, 4.1, 4.6, 5.2, 5.8, 6.4, 7.0, 7.6, 8.3, 9.0,
  9.7, 10.4, 11.1, 11.8, 12.5, 13.2, 14, 15, 16, 17, 18, 19, 20,
] as const;
export const TOP = BANDS[BANDS.length - 1];
/** Which band a height over the floor is in. */
const bandOf = (up: number) => {
  let [lo, hi] = [0, BANDS.length - 2];
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (BANDS[m] <= up) lo = m;
    else hi = m - 1;
  }
  return lo;
};
/** The bits of the bands that cover from `lo` to `hi` over the floor. */
export const bitsOf = (lo: number, hi: number) => {
  if (hi <= BANDS[0] || lo >= TOP) return 0;
  const [a, b] = [bandOf(lo), bandOf(hi - 1e-6)];
  return ((b >= 31 ? 0xffffffff : (1 << (b + 1)) - 1) & ~((1 << a) - 1)) >>> 0;
};
/** Set where the floor breaks off by more than a step to a square beside it. */
export const CLIFF = 1 << 31;
/** From over a step (the front of a stair is 0.35 over the slope one walks it by) to over the head of the tallest. */
export const WALK_BITS = (bitsOf(0.38, 2.05) | CLIFF) >>> 0;

export class Taken {
  /** the floor of each square, NaN where nobody can stand */
  readonly floor = new Float32Array(WIDE * WIDE);
  /** which bands are taken */
  readonly bits = new Uint32Array(WIDE * WIDE);
  /** whether one can stand there; where one can't (water, rock), `floor` is the ground under the air */
  readonly stand = new Uint8Array(WIDE * WIDE);
  /** The floor of rows `j0` to `j1` (not counting `j1`): a few at a time, while the city is already shown. */
  floors(j0: number, j1: number) {
    for (let n = j0 * WIDE; n < Math.min(j1, WIDE) * WIDE; n++) {
      const [x, z] = midOf(n);
      const f = x * x + z * z > 115 * 115 ? NaN : floorAt(x, z);
      this.stand[n] = Number.isNaN(f) ? 0 : 1;
      // Over the river and the castle's rock there is air all the same, measured from the ground.
      const [cx, cz] = CASTLE;
      const over = Math.hypot(x - cx, z - cz) < edge(Math.atan2(x - cx, z - cz)) - 0.6;
      this.floor[n] = Number.isNaN(f) && over ? ground(x, z) : f;
    }
  }
  /** Once all floors are there: where one breaks off by more than a step. */
  cliffs() {
    const { floor, bits } = this;
    for (let n = WIDE; n < floor.length - WIDE; n++)
      for (const m of [n - 1, n + 1, n - WIDE, n + WIDE])
        if (this.stand[m] && Math.abs(floor[n] - floor[m]) > 0.7) bits[n] |= CLIFF;
  }
  /** All of it at once, for checks. */
  static whole(soups: Iterable<ArrayLike<number>>) {
    const t = new Taken();
    t.floors(0, WIDE);
    t.cliffs();
    t.draw(soups);
    return t;
  }
  /** Marks where the triangles pass through. `soups` are flat lists of corners, nine numbers a triangle. */
  draw(soups: Iterable<ArrayLike<number>>) {
    for (const pos of soups) this.drawSome(pos, 0, pos.length);
  }
  /** The triangles of one soup from corner number `from` (a multiple of nine) to `to`. */
  drawSome(pos: ArrayLike<number>, from: number, to: number) {
    const t: number[] = new Array(9);
    for (let i = from; i + 8 < Math.min(to, pos.length); i += 9) {
        for (let k = 0; k < 9; k++) t[k] = pos[i + k];
        if (Math.abs(t[0]) > HALF - 1 || Math.abs(t[2]) > HALF - 1) continue;
        const f0 = this.floor[cellOf(t[0], t[2])];
        const g = Number.isNaN(f0) ? ground(t[0], t[2]) : f0;
        // Far over or under any floor near by: the court is the highest, the edge the lowest.
        if (Math.min(t[1], t[4], t[7]) > g + TOP + 12 || Math.max(t[1], t[4], t[7]) < g - 12)
          continue;
        this.piece(t[0], t[1], t[2], t[3], t[4], t[5], t[6], t[7], t[8]);
      }
  }
  /** Sets the bands from `lo` to `hi` over the floor of one square. */
  private mark(i: number, j: number, lo: number, hi: number) {
    if (i < 0 || j < 0 || i >= WIDE || j >= WIDE) return;
    const n = j * WIDE + i;
    const f = this.floor[n];
    if (Number.isNaN(f) || hi - f < BANDS[0] || lo - f >= TOP) return;
    this.bits[n] |= bitsOf(lo - f, Math.max(hi - f, lo - f + 1e-3));
  }
  /** One triangle, seen from above: a small one on the squares it covers, a wall along its foot, a slope square by square. */
  private piece(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
  ) {
    const lo = Math.min(ay, by, cy);
    const hi = Math.max(ay, by, cy);
    const [i0, i1] = [Math.floor((Math.min(ax, bx, cx) + HALF) / CELL), Math.floor((Math.max(ax, bx, cx) + HALF) / CELL)];
    const [j0, j1] = [Math.floor((Math.min(az, bz, cz) + HALF) / CELL), Math.floor((Math.max(az, bz, cz) + HALF) / CELL)];
    if (i1 - i0 <= 1 && j1 - j0 <= 1) {
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) this.mark(i, j, lo, hi);
      return;
    }
    // Its slope: the normal's parts.
    const [ux, uy, uz] = [bx - ax, by - ay, bz - az];
    const [vx, vy, vz] = [cx - ax, cy - ay, cz - az];
    const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const len = Math.hypot(nx, ny, nz) || 1;
    if (Math.abs(ny) / len < 0.2) {
      // Nearly upright: along the edges of its foot, all its height.
      for (const [px, pz, qx, qz] of [[ax, az, bx, bz], [bx, bz, cx, cz], [cx, cz, ax, az]]) {
        const k = Math.max(1, Math.ceil(Math.hypot(qx - px, qz - pz) / (CELL * 0.5)));
        for (let m = 0; m <= k; m++)
          this.mark(
            Math.floor((px + ((qx - px) * m) / k + HALF) / CELL),
            Math.floor((pz + ((qz - pz) * m) / k + HALF) / CELL),
            lo, hi,
          );
      }
      return;
    }
    // A slope or a floor: its height over each square it covers, and how much that changes across a square.
    const [gx, gz] = [-nx / ny, -nz / ny];
    const spread = (Math.abs(gx) + Math.abs(gz)) * CELL * 0.6 + 0.02;
    const det = ux * vz - uz * vx;
    const pad = CELL * 0.75;
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const x = (i + 0.5) * CELL - HALF;
        const z = (j + 0.5) * CELL - HALF;
        // Inside, or within part of a square of an edge.
        const [px, pz] = [x - ax, z - az];
        const s = (px * vz - pz * vx) / det;
        const t = (ux * pz - uz * px) / det;
        const e = pad / Math.max(1e-3, Math.sqrt(Math.abs(det)));
        if (s < -e || t < -e || s + t > 1 + e) continue;
        const y = ay + gx * px + gz * pz;
        this.mark(i, j, Math.max(lo, y - spread), Math.min(hi, y + spread));
      }
  }
  /** Marks a solid by hand, from `lo` to `hi` over the floor, round a point. */
  stamp(x: number, z: number, r: number, lo: number, hi: number) {
    const k = Math.ceil(r / CELL);
    const b = bitsOf(lo, hi);
    const n0 = cellOf(x, z);
    for (let q = -k; q <= k; q++)
      for (let p = -k; p <= k; p++)
        if ((p * p + q * q) * CELL * CELL <= r * r) {
          const n = n0 + p + q * WIDE;
          if (n >= 0 && n < this.bits.length) this.bits[n] |= b;
        }
  }
  /** Marks a solid by hand from height `y0` to `y1` in the world, round a point. */
  stampAt(x: number, z: number, r: number, y0: number, y1: number) {
    const k = Math.ceil(r / CELL);
    const n0 = cellOf(x, z);
    for (let q = -k; q <= k; q++)
      for (let p = -k; p <= k; p++)
        if ((p * p + q * q) * CELL * CELL <= r * r) {
          const n = n0 + p + q * WIDE;
          const f = this.floor[n];
          if (n >= 0 && n < this.bits.length && !Number.isNaN(f)) this.bits[n] |= bitsOf(y0 - f, y1 - f);
        }
  }
  /** Where a walker can't be: no floor, or something drawn between knee and head. */
  blocked(n: number) {
    return !this.stand[n] || (this.bits[n] & WALK_BITS) !== 0;
  }
}

/** How far each square is from the nearest one `bad` says no to, in units, up to 4. */
export function distances(bad: (n: number) => boolean): Float32Array {
  const g = distanceSteps(bad);
  let r = g.next();
  while (!r.done) r = g.next();
  return r.value;
}
/** The same, some rows at a time. */
export function* distanceSteps(bad: (n: number) => boolean): Generator<void, Float32Array> {
  const d = new Float32Array(WIDE * WIDE);
  const [a, b] = [CELL, CELL * Math.SQRT2];
  for (let j = 0; j < WIDE; j++) {
    for (let n = j * WIDE; n < (j + 1) * WIDE; n++) d[n] = bad(n) ? 0 : 4;
    if (j % 48 === 47) yield;
  }
  for (let j = 1; j < WIDE - 1; j++) {
    for (let i = 1; i < WIDE - 1; i++) {
      const n = j * WIDE + i;
      if (d[n])
        d[n] = Math.min(d[n], d[n - 1] + a, d[n - WIDE] + a, d[n - WIDE - 1] + b, d[n - WIDE + 1] + b);
    }
    if (j % 96 === 95) yield;
  }
  for (let j = WIDE - 2; j > 0; j--) {
    for (let i = WIDE - 2; i > 0; i--) {
      const n = j * WIDE + i;
      if (d[n])
        d[n] = Math.min(d[n], d[n + 1] + a, d[n + WIDE] + a, d[n + WIDE + 1] + b, d[n + WIDE - 1] + b);
    }
    if (j % 96 === 0) yield;
  }
  return d;
}

/**
 * Which piece of free ground (or air) each square is in, where there is `need` room: squares joined side by side
 * are one piece, numbered from 1; 0 where there isn't room. A step aslant needs both squares beside it free, so
 * two squares of different pieces have no way between them, and no search for one need begin (A24).
 */
export function piecesOf(room: Float32Array, need: number): Int32Array {
  const label = new Int32Array(WIDE * WIDE);
  const heap = new Int32Array(WIDE * WIDE);
  let nth = 0;
  for (let a = 0; a < label.length; a++) {
    if (label[a] || !(room[a] >= need)) continue;
    nth++;
    let top = 0;
    heap[top++] = a;
    label[a] = nth;
    while (top) {
      const n = heap[--top];
      for (const m of [n - 1, n + 1, n - WIDE, n + WIDE])
        if (m > 0 && m < label.length && !label[m] && room[m] >= need) {
          label[m] = nth;
          heap[top++] = m;
        }
    }
  }
  return label;
}
