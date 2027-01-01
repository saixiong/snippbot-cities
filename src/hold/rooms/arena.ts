/**
 * The Pit's people: who sits on its rows, who sits in the royal box, who fights on the sand, by the hour. The rows are
 * read from the arena's own triangles (`shapeOf(drawn, "arena")`): a tread is where the top of the stone stays at one
 * height for a stride or more going outwards, so the aisles' half steps and the rim are no seats. The box is the closed
 * hall of stone at the back. In the arena's own frame; `Pit` puts them into the world.
 */
import * as THREE from "three";
import { dice } from "../base";
import { PitCrowd } from "./cheer";
import type { Look } from "../figure";
import { Kit, type V3 } from "../kit";
import { shapeOf, type Drawn } from "../register";
import { IRON, shade, shard } from "../rock";
import { areaOf, depth, type Body, type P2 } from "../shape";
import type { Stuffs, Weather } from "../stuff";
import { bandOf, castOf, layoutOf, stanceOf, type Band, type Clock, type Job, type Layout, type Person, type Stance } from "./pit";

export interface Seat {
  x: number;
  z: number;
  /** the top of the stone under it */
  y: number;
  face: number;
  kind: "row" | "box" | "sand";
  row: number;
}
/** A grid of the arena's upward faces, for asking how high the stone is under a point. */
export class Tops {
  private cells = new Map<string, number[]>();
  private tris: number[] = [];
  constructor(body: Body) {
    for (const { pos, nor } of body.soups)
      for (let t = 0; t < pos.length / 9; t++) {
        // Flat, whichever way it was wound.
        if (Math.abs(nor[t * 9 + 1]) < 0.9) continue;
        const i = this.tris.length;
        for (let n = 0; n < 9; n++) this.tris.push(pos[t * 9 + n]);
        const xs = [pos[t * 9], pos[t * 9 + 3], pos[t * 9 + 6]];
        const zs = [pos[t * 9 + 2], pos[t * 9 + 5], pos[t * 9 + 8]];
        for (let a = Math.floor(Math.min(...xs) * 2); a <= Math.floor(Math.max(...xs) * 2); a++)
          for (let b = Math.floor(Math.min(...zs) * 2); b <= Math.floor(Math.max(...zs) * 2); b++) {
            const k = `${a},${b}`;
            (this.cells.get(k) ?? this.cells.set(k, []).get(k)!).push(i);
          }
      }
  }
  /** The highest upward face over this point and under `below`, or -Infinity. */
  at(x: number, z: number, below = Infinity): number {
    let best = -Infinity;
    const t = this.tris;
    for (const i of this.cells.get(`${Math.floor(x * 2)},${Math.floor(z * 2)}`) ?? []) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = t.slice(i, i + 9);
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(d) < 1e-12) continue;
      const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d;
      const v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
      if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
      const y = u * ay + v * by + (1 - u - v) * cy;
      if (y < below && y > best) best = y;
    }
    return best;
  }
}
/** Where the sand is: the middle of the arena's widest low upward face of cloth. */
export function sandOf(body: Body): { x: number; z: number; r: number } {
  const tris: P2[][] = [];
  for (const { stuff, pos, nor } of body.soups) {
    if (stuff !== "plain") continue;
    for (let t = 0; t < pos.length / 9; t++)
      if (nor[t * 9 + 1] >= 0.9 && pos[t * 9 + 1] <= 0.5) tris.push([0, 1, 2].map((j) => [pos[t * 9 + j * 3], pos[t * 9 + j * 3 + 2]]));
  }
  let [sx, sz, sa] = [0, 0, 0];
  for (const p of tris) {
    const a = Math.abs(areaOf(p));
    [sx, sz, sa] = [sx + ((p[0][0] + p[1][0] + p[2][0]) / 3) * a, sz + ((p[0][1] + p[1][1] + p[2][1]) / 3) * a, sa + a];
  }
  const r = Math.sqrt(sa / Math.PI);
  // Its middle is the middle of its outline, of what lies round that first guess: other low cloth further off (and the
  // worn ring on it) would pull a weighted middle aside.
  const [lo, hi] = [[Infinity, Infinity], [-Infinity, -Infinity]];
  for (const p of tris)
    if (p.every(([x, z]) => Math.hypot(x - sx / sa, z - sz / sa) < r * 1.25))
      for (const [x, z] of p) [lo[0], lo[1], hi[0], hi[1]] = [Math.min(lo[0], x), Math.min(lo[1], z), Math.max(hi[0], x), Math.max(hi[1], z)];
  return { x: (lo[0] + hi[0]) / 2, z: (lo[1] + hi[1]) / 2, r };
}
/** Every seat of the Pit, read from its triangles. */
export function seatsOf(body: Body): { seats: Seat[]; sand: { x: number; z: number; r: number } } {
  const tops = new Tops(body);
  const sand = sandOf(body);
  const seats: Seat[] = [];
  // Rows: going outwards from the sand's edge, a run of one height at least a stride deep is a tread.
  const rows: number[] = [];
  for (let a = 0; a < Math.PI * 2; a += 0.01) {
    const [s, c] = [Math.sin(a), Math.cos(a)];
    let run: { y: number; from: number } | null = null;
    for (let r = sand.r + 0.05; r < sand.r + 12; r += 0.05) {
      const y = tops.at(sand.x + s * r, sand.z + c * r, 12);
      const same = run && Math.abs(y - run.y) < 0.02;
      if (!same) {
        if (run && run.y > 0.6 && r - run.from >= 0.65) {
          // At the front of the tread, so the legs hang over the step below.
          const mid = run.from + 0.25;
          let row = rows.findIndex((h) => Math.abs(h - run!.y) < 0.05);
          if (row < 0) row = rows.push(run.y) - 1;
          seats.push({ x: sand.x + s * mid, z: sand.z + c * mid, y: run.y, face: a + Math.PI, kind: "row", row });
        }
        run = y > -Infinity ? { y, from: r } : null;
      }
    }
  }
  // The box: the closed hall of stone behind the rows, its floor the top of the block it stands on.
  const loops = body.slice(2.6, ["stone"]).filter((l) => l.area > 8 && l.area < 30);
  const back = loops.sort((p, q) => mz(p.pts) - mz(q.pts))[0];
  // A row goes most of the way round: a height with only a few runs is a step, a block or a roof, and no row.
  const count = rows.map((_, i) => seats.filter((q) => q.row === i).length);
  const many = rows.map((h, i) => ({ h, i, r: median(seats.filter((q) => q.row === i).map((q) => Math.hypot(q.x - sand.x, q.z - sand.z))) })).filter(({ i }) => count[i] >= 25).sort((p, q) => p.h - q.h);
  // And each row is higher and further out than the one before: the longest such chain is the rake.
  const chain = many.map(() => 1);
  const prev = many.map(() => -1);
  many.forEach((a, i) => many.slice(0, i).forEach((b, j) => {
    if (b.r < a.r && chain[j] + 1 > chain[i]) [chain[i], prev[i]] = [chain[j] + 1, j];
  }));
  let real: typeof many = [];
  for (let i = chain.indexOf(Math.max(...chain)); i >= 0; i = prev[i]) real.unshift(many[i]);
  // Every row rises over the one before by the same step: what stands on the rim (the feet of its teeth) is no row.
  const rise = median(real.slice(1).map((r, i) => r.h - real[i].h));
  while (real.length > 2 && Math.abs(real[real.length - 1].h - real[real.length - 2].h - rise) > rise * 0.3) real = real.slice(0, -1);
  const kept: Seat[] = [];
  for (const s of seats) {
    const n = real.findIndex((r) => r.i === s.row);
    if (n < 0 || (back && depth(back.pts, s.x, s.z) > -0.5)) continue;
    // Seats along a row a stride apart, not closer.
    if (!kept.some((k) => k.row === n && Math.hypot(k.x - s.x, k.z - s.z) < 0.42)) kept.push({ ...s, row: n });
  }
  if (back) {
    const xs = back.pts.map((p) => p[0]);
    const zs = back.pts.map((p) => p[1]);
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    // The side towards the sand is the front of the box: before the hall, on the block it stands on, a loggia up to
    // its balustrade. They stand there in a row between the hall and the rail, looking over it.
    const towards = Math.sign(sand.z - (z0 + z1) / 2) || 1;
    const face = towards > 0 ? z1 : z0;
    const xm = (x0 + x1) / 2;
    const floor = tops.at(xm, face + towards * 0.12, 2.6);
    let rail = face + towards * 0.12;
    while (Math.abs(rail - face) < 3 && Math.abs(tops.at(xm + 0.05, rail, 2.6) - floor) < 0.03) rail += towards * 0.02;
    const zf = (face + rail) / 2;
    if (floor > 0.5 && Math.abs(rail - face) > 0.3)
      for (const f of [-0.36, -0.18, 0, 0.18, 0.36]) {
        const x = xm + f * (x1 - x0);
        const y = tops.at(x, zf, 2.6);
        if (Math.abs(y - floor) < 0.03) kept.push({ x, z: zf, y, face: towards > 0 ? 0 : Math.PI, kind: "box", row: -1 });
      }
  }
  // Two on the sand, facing each other, and one who judges.
  for (const [u, face] of [[-1.1, Math.PI / 2], [1.1, -Math.PI / 2], [0, Math.PI]] as const)
    kept.push({ x: sand.x + u, z: sand.z + (u ? 0 : 2.2), y: tops.at(sand.x + u, sand.z + (u ? 0 : 2.2), 1), face, kind: "sand", row: -1 });
  return { seats: kept, sand };
}
/** What is wrong with the seats: one not on the stone it says, one not on a tread, two in one place. */
export function seatFaults(body: Body, seats: readonly Seat[]): string[] {
  const tops = new Tops(body);
  const out: string[] = [];
  seats.forEach((s, i) => {
    const y = tops.at(s.x, s.z, s.y + 0.5);
    if (Math.abs(y - s.y) > 0.03) out.push(`${s.kind} seat ${i} at ${s.x.toFixed(2)},${s.z.toFixed(2)} says ${s.y.toFixed(2)}, the stone is at ${y.toFixed(2)}`);
    if (s.kind === "row") {
      // The tread goes on behind the one who sits there.
      const [bx, bz] = [s.x - Math.sin(s.face) * 0.35, s.z - Math.cos(s.face) * 0.35];
      if (Math.abs(tops.at(bx, bz, s.y + 0.5) - s.y) > 0.03) out.push(`row seat ${i} at ${s.x.toFixed(2)},${s.z.toFixed(2)} is on no tread`);
    }
    for (let j = 0; j < i; j++)
      if (s.kind !== "sand" && Math.hypot(seats[j].x - s.x, seats[j].z - s.z) < 0.38 && Math.abs(seats[j].y - s.y) < 0.3) out.push(`seats ${j} and ${i} in one place`);
  });
  return out;
}
const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)] ?? 0;
const mz = (p: readonly P2[]) => p.reduce((a, q) => a + q[1], 0) / p.length;

/** Somebody in the Pit now, for the page and the checks. */
export interface Watcher {
  id: string;
  look: Look;
  /** what they do there */
  does: string;
  job: Job;
  /** where, in the world */
  at: [number, number, number];
}
/** The ground of the Pit's foot steps and stairs, drawn as slices of rings round the sand. */
export function drawPieces(k: Kit, L: Layout) {
  const P = (a: number, r: number, y: number): V3 => [L.cx + Math.sin(a) * r, y, L.cz + Math.cos(a) * r];
  for (const [i, p] of L.pieces.entries()) {
    if (p.what === "chair") continue;
    const col = shade(p.what === "stair" ? "#9aa0aa" : "#7d8490", 0.92 + dice(i * 3.1) * 0.12);
    const n = Math.max(1, Math.ceil((p.a1 - p.a0) / 0.05));
    for (let j = 0; j < n; j++) {
      const [a, b] = [p.a0 + ((p.a1 - p.a0) * j) / n, p.a0 + ((p.a1 - p.a0) * (j + 1)) / n];
      k.quad("stone", [P(a, p.r0, p.y1), P(b, p.r0, p.y1), P(b, p.r1, p.y1), P(a, p.r1, p.y1)], col);
      k.quad("stone", [P(b, p.r0, p.y0), P(a, p.r0, p.y0), P(a, p.r0, p.y1), P(b, p.r0, p.y1)], shade(col, 0.74));
      k.quad("stone", [P(a, p.r1, p.y0), P(b, p.r1, p.y0), P(b, p.r1, p.y1), P(a, p.r1, p.y1)], shade(col, 0.8));
    }
    for (const a of [p.a0, p.a1]) {
      const q: [V3, V3, V3, V3] = [P(a, p.r0, p.y0), P(a, p.r1, p.y0), P(a, p.r1, p.y1), P(a, p.r0, p.y1)];
      k.quad("stone", q, shade(col, 0.82));
      k.quad("stone", [q[3], q[2], q[1], q[0]], shade(col, 0.82));
    }
  }
}

/**
 * The lord's high chair: dark wood, a red cushion, arms, and a back that stands over his head when he sits, with gilt
 * knobs; it looks at the sand from the middle of the loggia (the box faces along z, so it stands square).
 */
export function drawThrone(k: Kit, L: Layout) {
  const t = L.throne;
  if (!t) return;
  const f = Math.cos(t.face) >= 0 ? 1 : -1;
  const [W, D, s] = [0.44, 0.3, t.seat - t.y];
  const WOOD = "#4e2c1c";
  for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box("plain", t.x + u * (W / 2 - 0.03), t.y, t.z + v * (D / 2 - 0.03), 0.05, s - 0.04, 0.05, WOOD);
  k.box("plain", t.x, t.y + s - 0.05, t.z + f * 0.01, W, 0.05, D, WOOD);
  k.box("plain", t.x, t.y + s, t.z + f * 0.02, W - 0.06, 0.035, D - 0.06, "#9a2430");
  for (const u of [-1, 1]) {
    k.box("plain", t.x + u * (W / 2 - 0.02), t.y + s, t.z, 0.04, 0.2, D, WOOD);
    k.box("plain", t.x + u * (W / 2 - 0.02), t.y + s + 0.2, t.z, 0.06, 0.03, D + 0.02, WOOD);
  }
  // The back, behind the hips, higher than a seated head.
  const back = t.z - f * (D / 2 - 0.01);
  k.box("plain", t.x, t.y, back, W, 1.12, 0.05, WOOD);
  k.box("plain", t.x, t.y + s + 0.1, back + f * 0.03, W - 0.1, 0.62, 0.02, "#9a2430");
  k.box("gold", t.x, t.y + 1.12, back, W + 0.04, 0.05, 0.07, "#d8a24e");
  for (const u of [-1, 1]) k.ball("gold", t.x + u * (W / 2), t.y + 1.2, back, 0.04, "#d8a24e", 6);
}

/** The torches of the games: an iron stand, a cup, a flame that burns brighter after dark (`glow`). */
export function drawTorches(k: Kit, L: Layout) {
  for (const [x, y, z] of L.torches) {
    k.beam("metal", [x, y, z], [x, y + 1.45, z], 0.04, IRON, 5);
    k.lathe("metal", x, y, z, [[0.16, 0], [0.16, 0.05], [0.05, 0.08], [0, 0.08]], 6, IRON);
    k.lathe("metal", x, y + 1.42, z, [[0.04, 0], [0.15, 0.13], [0.13, 0.15], [0, 0.1]], 6, IRON);
    shard(k, [x, y + 1.52, z], [0, 1, 0], 0.5, 0.11, "#ffb060", "glow");
  }
}

/**
 * The Pit's people, drawn in the city: everybody who can be there on a day has a body of their own in one batch, put
 * where `stanceOf` says each moment or hidden. The foot steps and stairs they need are drawn with them.
 */
export class Pit {
  group = new THREE.Group();
  readonly layout: Layout | null = null;
  readonly cast: Person[] = [];
  private crowd: PitCrowd | null = null;
  private members: number[] = [];
  private shapes: number[][] = [];
  private frame = new THREE.Matrix4();
  private back = new THREE.Matrix4();
  private local = new THREE.Vector3();
  readonly clock: Clock = { hour: -1, opened: null, ended: null };
  private band: Band | null = null;
  private now: (Stance | null)[] = [];
  private frames = 0;
  /** For the cost check's planted fault: everybody moved every picture, their numbers worked out again each time. */
  plain = false;
  constructor(drawn: Drawn, w: Weather, stuffs?: Stuffs) {
    const s = shapeOf(drawn, "arena");
    if (!s) return;
    this.layout = layoutOf(s.body);
    this.cast = castOf(this.layout);
    const b = s.building;
    this.frame.makeRotationY(b.face).setPosition(b.x, b.y, b.z);
    this.back.copy(this.frame).invert();
    this.group.matrixAutoUpdate = false;
    this.group.matrix.copy(this.frame);
    if (stuffs) {
      const k = new Kit();
      drawPieces(k, this.layout);
      drawTorches(k, this.layout);
      drawThrone(k, this.layout);
      this.group.add(k.meshes(stuffs));
    }
    // Bodies of the street's kind (`small`): the Pit is mostly seen from afar, and they are many.
    const crowd = new PitCrowd(this.cast.flatMap((p) => p.looks), this.cast.length, w, true);
    this.crowd = crowd;
    this.group.add(crowd.mesh);
    this.members = this.cast.map(() => crowd.join());
    this.shapes = this.cast.map((p) => p.looks.map((l) => crowd.look(l)));
  }
  get all() {
    return this.layout?.seats ?? [];
  }
  /** Who is there now, with what they do and where. */
  get here(): Watcher[] {
    const out: Watcher[] = [];
    const v = new THREE.Vector3();
    this.now.forEach((s, i) => {
      if (!s) return;
      const p = this.cast[i];
      v.set(s.x, s.y, s.z).applyMatrix4(this.frame);
      out.push({ id: p.id, look: p.looks[s.look], does: p.does, job: p.job, at: [v.x, v.y, v.z] });
    });
    return out;
  }
  private pinned = false;
  /** For pictures and checks: when the doors opened and the games ended, fixed; `null` lets the hours decide again. */
  pin(c: { opened: number | null; ended: number | null } | null) {
    this.pinned = !!c;
    if (c) [this.clock.opened, this.clock.ended] = [c.opened, c.ended];
  }
  /** A point of the arena's frame in the world. */
  toWorld(p: readonly number[]) {
    return new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(this.frame);
  }
  /** The doors open at 11 and the games end at 20: the moments are kept, so arrivals and departures run on seconds. */
  private tick(t: number, hour: number) {
    const c = this.clock;
    const band = bandOf(hour);
    const was = this.band;
    c.hour = hour;
    if (this.pinned || band === was) return;
    this.band = band;
    const games = band === "in" || band === "show";
    if (games && c.opened === null) {
      // Seen from the start: they come; the page opened in the middle of the games: they are in their seats already.
      c.opened = was === null ? t - 1e4 : t;
      c.ended = null;
    } else if (!games && c.opened !== null && c.ended === null) c.ended = was === null ? t - 1e4 : t;
    if ((band === "day" || band === "early") && c.ended !== null) [c.opened, c.ended] = [null, null];
    if (band === "out" && c.opened === null) [c.opened, c.ended] = [t - 1e4, t];
  }
  move(t: number, hour: number, eye: THREE.Vector3 | null) {
    const L = this.layout;
    const c = this.crowd;
    if (!L || !c) return;
    this.tick(t, hour);
    const near = eye ? this.local.copy(eye).applyMatrix4(this.back) : null;
    const f = ++this.frames;
    this.cast.forEach((p, i) => {
      // Who sits moves slowly: each of them is moved every other picture, or every third when far from the eye.
      const was = this.now[i];
      if (was && was.look === 1 && !this.plain) {
        const far = near && p.hip ? (p.hip[0] - near.x) ** 2 + (p.hip[2] - near.z) ** 2 > 400 : true;
        if ((i + f) % (far ? 3 : 2)) return;
      }
      if (this.plain) p.dice = undefined;
      const s = stanceOf(L, p, this.cast, this.clock, t);
      this.now[i] = s;
      if (!s) return c.hide(this.members[i]);
      c.put(this.members[i], this.shapes[i][s.look], s.x, s.y, s.z, s.yaw, s.phase, s.step, s.work, s.bow, near, s.size);
    });
  }
}
