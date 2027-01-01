/**
 * One home drawn where it stands: its floors, walls with the true openings cut in them, the beds of the rock running
 * through carved walls, stairs, roofs of built homes, and everything the plan puts in its rooms. In the home's own frame;
 * the group is set at `frame` (position and turn), so the same numbers serve drawing, people and checks.
 */
import * as THREE from "three";
import { cos, dice, mix, sin, TAU } from "../base";
import { Kit, type V3 } from "../kit";
import { great, type Floor, type HomeShape, type HomeSpec, type Opening, type XZ } from "./kinds";
import { CATALOG, type Item, type Plan, type Room } from "./layout";
import { drawItem, wedges, type Ctx } from "./furniture";
import type { Household } from "./names";
import { area, depth, floorY, middle, THICK } from "./shape";

/** The rock's colours (look.ts TONES), and what other walls are made of. */
export const TONES = ["#a64a30", "#c26a3d", "#cf9684", "#ecd9b8", "#836658", "#d2a06a", "#b98a7c", "#a99079"];
/** Walls and floors never of one colour (review 15): limewashed or pale walls over darker, cooler floors. */
export const WALL: Record<string, string> = { bone: "#e3d2ae", plank: "#c49a6c", cloth: "#d8a050", clay: "#e2cba4", hide: "#c9a070", shell: "#e8dcc8", rock: "#c26a3d" };
export const FLOOR: Record<string, string> = { bone: "#9c8462", plank: "#6e4a30", cloth: "#7a5a3a", clay: "#7a3e2a", hide: "#7e5a3e", shell: "#9a8c78", rock: "#5a3e34" };

/** Kinds of part for the opening rule (stuff.ts): stays, a wall that sinks, the outside skin that goes. */
export const STAYS = 0,
  WALLS = 1,
  SKIN = 3;

/** Triangles with what the room material needs: a colour, which way a wall faces, the floor under it. */
export class Geo {
  pos: number[] = [];
  nor: number[] = [];
  col: number[] = [];
  away: number[] = [];
  base: number[] = [];
  private c = new THREE.Color();
  tri(a: V3, b: V3, c: V3, col: string, away: [number, number, number, number] = [0, 0, 0, 0], base = 0) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    this.c.set(col);
    for (const p of [a, b, c]) {
      this.pos.push(p[0], p[1], p[2]);
      this.nor.push(n[0] / l, n[1] / l, n[2] / l);
      this.col.push(this.c.r, this.c.g, this.c.b);
      this.away.push(...away);
      this.base.push(base);
    }
  }
  quad(a: V3, b: V3, c: V3, d: V3, col: string, away?: [number, number, number, number], base = 0) {
    this.tri(a, b, c, col, away, base);
    this.tri(a, c, d, col, away, base);
  }
  /** What a Kit drew, as parts that stay (furniture, stairs): glow apart. */
  fromKit(k: Kit, glow: Geo) {
    for (const [stuff, p] of k.parts) {
      const g = stuff === "glow" ? glow : this;
      for (let i = 0; i < p.pos.length / 3; i++) {
        g.pos.push(p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]);
        g.nor.push(p.nor[i * 3], p.nor[i * 3 + 1], p.nor[i * 3 + 2]);
        g.col.push(p.col[i * 3], p.col[i * 3 + 1], p.col[i * 3 + 2]);
        g.away.push(0, 0, 0, 0);
        g.base.push(0);
      }
    }
    k.parts.clear();
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("away", new THREE.Float32BufferAttribute(this.away, 4));
    g.setAttribute("base", new THREE.Float32BufferAttribute(this.base, 1));
    g.computeBoundingSphere();
    return g;
  }
}

const toneCol = (tone: number, hard: number, n: number) => {
  const c = new THREE.Color(TONES[tone % TONES.length]);
  // Dressed by the carvers: smoothed, a little warmer than the weathered face outside, hard beds a touch darker.
  c.lerp(new THREE.Color("#d98a52"), 0.18).multiplyScalar(0.92 + 0.12 * (1 - hard) + 0.05 * dice(n));
  return `#${c.getHexString()}`;
};

/** The colour of a wall at a height: for rock, the bed it is cut through. */
function wallColour(f: Floor, y: number) {
  if (f.stuff !== "rock") return WALL[f.stuff];
  let bed = f.beds[0];
  for (const b of f.beds) if (b.y <= y) bed = b;
  return bed ? toneCol(bed.tone, bed.hard, Math.round(bed.y * 3)) : WALL.rock;
}

/** Openings in one wall: where along it (0..length), how wide, from what height to what height over the floor. */
function holesIn(f: Floor, a: XZ, b: XZ, list: Opening[], lean: XZ) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [ux, uz] = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  const out: { u0: number; u1: number; y0: number; y1: number; o: Opening }[] = [];
  for (const o of list) {
    if (o.floor !== f.n) continue;
    // A hatch in the roof or a door at another height isn't in these walls.
    if (o.at[1] < f.y - 0.2 || o.at[1] > f.y + f.h + 0.1 || Math.abs(o.out[1]) > 0.5) continue;
    // Its point brought back to the floor's own height, to find the wall it is in.
    const off = (o.at[1] - f.y) * 1;
    const px = o.at[0] - lean[0] * off;
    const pz = o.at[2] - lean[1] * off;
    const u = (px - a[0]) * ux + (pz - a[1]) * uz;
    const n = Math.abs((px - a[0]) * -uz + (pz - a[1]) * ux);
    if (n > f.wall + 0.45 || u < -0.1 || u > L + 0.1) continue;
    // A window looks out of the wall it is in: its outward way along this wall's normal.
    const along = Math.abs(o.out[0] * -uz + o.out[2] * ux);
    if (along < 0.5) continue;
    const fy = floorY(f, o.at[0], o.at[2]);
    const isDoor = o.at[1] - fy < 0.15;
    const y0 = isDoor ? 0 : Math.max(0.15, o.at[1] - fy - o.h / 2);
    const y1 = Math.min(f.h - 0.08, isDoor ? o.h : o.at[1] - fy + o.h / 2);
    out.push({ u0: Math.max(0.05, u - o.w / 2), u1: Math.min(L - 0.05, u + o.w / 2), y0, y1, o });
  }
  return out.sort((p, q) => p.u0 - q.u0);
}

/** One floor: slab, walls with their openings and beds, and what each opening holds. */
function floorShell(g: Geo, f: Floor, shape: HomeShape, s: HomeSpec, room: Room, panes: Geo, worldY: number) {
  const fs = shape.floors;
  const fcol = FLOOR[f.stuff];
  // The slab, in squares, with a hole where stairs come up from below.
  const holes = room.stairs.filter((q) => q.to < f.n);
  const xs = f.pts.map((p) => p[0]);
  const zs = f.pts.map((p) => p[1]);
  const big = area(f.pts) > 400;
  const cell = big ? 4 : 0.5;
  const lift = (x: number, z: number) => floorY(f, x, z);
  for (let x = Math.min(...xs); x < Math.max(...xs); x += cell)
    for (let z = Math.min(...zs); z < Math.max(...zs); z += cell) {
      const c: XZ[] = [[x, z], [x + cell, z], [x + cell, z + cell], [x, z + cell]];
      const inn = c.map(([cx, cz]) => depth(f.pts, cx, cz) >= -0.02);
      if (!inn.some(Boolean)) continue;
      // Clip a square at the edge to the outline: pull its outside corners in to the wall.
      const q = c.map(([cx, cz], i) => {
        if (inn[i]) return [cx, cz] as XZ;
        const [mx, mz] = middle(f.pts);
        let [lo, hi] = [0, 1];
        for (let k = 0; k < 14; k++) {
          const t = (lo + hi) / 2;
          if (depth(f.pts, mx + (cx - mx) * t, mz + (cz - mz) * t) >= 0) lo = t;
          else hi = t;
        }
        return [mx + (cx - mx) * lo, mz + (cz - mz) * lo] as XZ;
      });
      const mid: XZ = [x + cell / 2, z + cell / 2];
      if (holes.some((h) => Math.hypot(mid[0] - h.x, mid[1] - h.z) < h.r + 0.15)) continue;
      const tone = f.stuff === "rock" || f.stuff === "plank" ? (dice(x * 3.1 + z * 7.7 + f.n) - 0.5) * 0.12 : 0;
      const col = new THREE.Color(fcol).multiplyScalar(1 + tone);
      const hex = `#${col.getHexString()}`;
      const P = (p: XZ, dy = 0): V3 => [p[0], lift(p[0], p[1]) + dy, p[1]];
      g.quad(P(q[0]), P(q[3]), P(q[2]), P(q[1]), hex);
      g.quad(P(q[0], -THICK), P(q[1], -THICK), P(q[2], -THICK), P(q[3], -THICK), wallColour(f, f.y - 0.2));
    }
  // Walls: each side of the outline, its openings cut out, its beds as bands, leaning with a Leaner.
  const n = f.pts.length;
  // Under the sky only a parapet goes round.
  const top = f.open ? Math.min(f.h, 0.55) : f.h;
  const lean = f.lean;
  const ccw = f.pts.reduce((a, p, i) => a + p[0] * f.pts[(i + 1) % n][1] - f.pts[(i + 1) % n][0] * p[1], 0) > 0;
  const openings = [...shape.windows, ...shape.doors];
  for (let i = 0; i < n; i++) {
    const [a, b] = [f.pts[i], f.pts[(i + 1) % n]];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 0.02) continue;
    const [ux, uz] = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    // outward normal: the one pointing away from the middle
    let [nx, nz] = ccw ? [uz, -ux] : [-uz, ux];
    const [mx, mz] = middle(f.pts);
    if ((a[0] - mx) * nx + (a[1] - mz) * nz < 0) [nx, nz] = [-nx, -nz];
    const W = f.wall;
    if (f.tube && Math.abs(ux * (f.tube.b[0] - f.tube.a[0]) + uz * (f.tube.b[1] - f.tube.a[1])) > 0.7 * Math.hypot(f.tube.b[0] - f.tube.a[0], f.tube.b[1] - f.tube.a[1])) {
      tubeWall(g, f, a, b, [nx, nz], openings, worldY);
      continue;
    }
    const holes2 = holesIn(f, a, b, openings, lean);
    // Bands: split the wall where beds cross it, so carved walls show the strata.
    const cuts = [0, ...f.beds.map((q) => q.y - f.y).filter((y) => y > 0.05 && y < top - 0.05), top].sort((p, q) => p - q);
    const at = (u: number, y: number, out: number): V3 => {
      const x = a[0] + ux * u + nx * out + lean[0] * y;
      const z = a[1] + uz * u + nz * out + lean[1] * y;
      return [x, lift(a[0] + ux * u, a[1] + uz * u) + y, z];
    };
    const away = (k: number): [number, number, number, number] => [nx, nz, k, top];
    const baseAt = worldY + f.y;
    const piece = (u0: number, u1: number, y0: number, y1: number) => {
      if (u1 - u0 < 0.01 || y1 - y0 < 0.01) return;
      for (let j = 0; j < cuts.length - 1; j++) {
        const [c0, c1] = [Math.max(y0, cuts[j]), Math.min(y1, cuts[j + 1])];
        if (c1 - c0 < 0.005) continue;
        const col = wallColour(f, f.y + (c0 + c1) / 2);
        // the inner face, looking in
        g.quad(at(u0, c0, 0), at(u0, c1, 0), at(u1, c1, 0), at(u1, c0, 0), col, away(WALLS), baseAt);
        // the outer face, looking out: a built home's skin; a carved room's is the rock itself (the backdrop shows it)
        if (f.stuff !== "rock") g.quad(at(u0, c0, W), at(u1, c0, W), at(u1, c1, W), at(u0, c1, W), col, away(SKIN), baseAt);
      }
      // the top of a cut wall shows how thick it is
      g.quad(at(u0, y1, 0), at(u0, y1, W), at(u1, y1, W), at(u1, y1, 0), wallColour(f, f.y + y1), away(WALLS), baseAt);
    };
    let u = 0;
    for (const h of holes2) {
      piece(u, h.u0, 0, top);
      piece(h.u0, h.u1, 0, h.y0);
      piece(h.u0, h.u1, h.y1, top);
      // reveals: the opening's sides, sill and head show the thickness of the wall
      const rev = wallColour(f, f.y + h.y0);
      g.quad(at(h.u0, h.y0, 0), at(h.u0, h.y0, W), at(h.u0, h.y1, W), at(h.u0, h.y1, 0), rev, away(WALLS), baseAt);
      g.quad(at(h.u1, h.y0, 0), at(h.u1, h.y1, 0), at(h.u1, h.y1, W), at(h.u1, h.y0, W), rev, away(WALLS), baseAt);
      if (h.y0 > 0.01) g.quad(at(h.u0, h.y0, 0), at(h.u1, h.y0, 0), at(h.u1, h.y0, W), at(h.u0, h.y0, W), rev, away(WALLS), baseAt);
      g.quad(at(h.u0, h.y1, 0), at(h.u0, h.y1, W), at(h.u1, h.y1, W), at(h.u1, h.y1, 0), rev, away(WALLS), baseAt);
      // what fills it: a pane of eggshell, a skin, or a shutter standing open
      const mid = (h.u0 + h.u1) / 2;
      if (h.o.glazed === "shell" || h.o.glazed === "skin") {
        const inset = W * 0.6;
        const tint = h.o.glazed === "shell" ? "#fff0d8" : "#f0b878";
        panes.quad(at(h.u0, h.y0, inset), at(h.u1, h.y0, inset), at(h.u1, h.y1, inset), at(h.u0, h.y1, inset), tint, away(WALLS), baseAt);
        // the frame: horn or copper, with a cross bar
        g.quad(at(mid - 0.02, h.y0, inset - 0.02), at(mid + 0.02, h.y0, inset - 0.02), at(mid + 0.02, h.y1, inset - 0.02), at(mid - 0.02, h.y1, inset - 0.02), "#5a3a22", away(WALLS), baseAt);
      } else if (h.o.glazed === "shutter") {
        // shutters folded back inside, against the wall beside the opening
        const sw = (h.u1 - h.u0) / 2;
        for (const [u1, sd] of [[h.u0, -1], [h.u1, 1]] as const)
          g.quad(at(u1, h.y0, -0.02), at(u1, h.y1, -0.02), at(u1 + sd * sw, h.y1, -0.06), at(u1 + sd * sw, h.y0, -0.06), "#7a4a2a", away(WALLS), baseAt);
      }
      u = h.u1;
    }
    piece(u, L, 0, top);
  }
  // The ceiling of the top floor: rock overhead, or the underside of a roof.
  if (f.n === fs.length - 1 && !f.open) {
    const yC = f.h;
    const R = (p: XZ): V3 => [p[0] + lean[0] * yC, lift(p[0], p[1]) + yC, p[1] + lean[1] * yC];
    const c = middle(f.pts);
    for (let i = 0; i < n; i++) {
      const [a, b] = [f.pts[i], f.pts[(i + 1) % n]];
      g.tri(R(c), R(b), R(a), f.stuff === "rock" ? wallColour(f, f.y + yC - 0.1) : WALL[f.stuff], [0, 0, s.build === "carved" || s.build === "leaner" || s.build === "nod" || s.build === "bone" ? STAYS : SKIN, 0], worldY + f.y);
    }
  }
}

/**
 * A long side of a deck in a lying bone: the bone's own inner curve from the floor up to the ceiling, its windows cut
 * through it with the thickness of the bone showing round them.
 */
function tubeWall(g: Geo, f: Floor, a: XZ, b: XZ, out: XZ, openings: Opening[], worldY: number) {
  const t = f.tube!;
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [ux, uz] = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  // Where the axis is under this side: the side's distance from the axis line at the floor is its half chord.
  const [ax, az] = [t.a[0], t.a[1]];
  const [dx, dz] = [t.b[0] - ax, t.b[1] - az];
  const dl = Math.hypot(dx, dz) || 1;
  const side = (a[0] - ax) * (-dz / dl) + (a[1] - az) * (dx / dl) > 0 ? 1 : -1;
  const nrm: XZ = [(-dz / dl) * side, (dx / dl) * side];
  const half = (y: number) => Math.sqrt(Math.max(0.01, t.r * t.r - (y - t.y) ** 2));
  const rows = 7;
  const cols = Math.max(2, Math.round(L / 0.6));
  const wins = openings.filter((o) => o.floor === f.n && o.out[0] * nrm[0] + o.out[2] * nrm[1] > 0.4);
  const P = (u: number, y: number, thick: number): V3 => {
    // a point of the curve: along the side, at a height, out from the axis by the half chord (and the bone's wall)
    const mx = a[0] + ux * u;
    const mz = a[1] + uz * u;
    const along = (mx - ax) * (dx / dl) + (mz - az) * (dz / dl);
    const cx = ax + (dx / dl) * along;
    const cz = az + (dz / dl) * along;
    const r = half(y) + thick;
    return [cx + nrm[0] * r, y, cz + nrm[1] * r];
  };
  const y0 = f.y;
  const y1 = f.y + f.h;
  const hole = (u: number, y: number) =>
    wins.some((o) => {
      const along = (o.at[0] - a[0]) * ux + (o.at[2] - a[1]) * uz;
      return Math.abs(u - along) < o.w / 2 && Math.abs(y - o.at[1]) < o.h / 2;
    });
  const aw: [number, number, number, number] = [out[0], out[1], WALLS, f.h];
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      const [u0, u1] = [(i / cols) * L, ((i + 1) / cols) * L];
      const [v0, v1] = [mix(y0, y1, j / rows), mix(y0, y1, (j + 1) / rows)];
      const open = hole((u0 + u1) / 2, (v0 + v1) / 2);
      const col = (i + j) % 5 === 0 ? "#d8c49c" : WALL.bone;
      if (!open) {
        g.quad(P(u0, v0, 0), P(u0, v1, 0), P(u1, v1, 0), P(u1, v0, 0), col, aw, worldY + f.y);
        g.quad(P(u0, v0, f.wall), P(u1, v0, f.wall), P(u1, v1, f.wall), P(u0, v1, f.wall), "#cdb890", aw, worldY + f.y);
      } else {
        // the cut through the bone: its edges show how thick it is
        for (const [p0, p1] of [[P(u0, v0, 0), P(u0, v0, f.wall)], [P(u1, v0, 0), P(u1, v0, f.wall)]] as const)
          if (!hole(u0 - 0.3, (v0 + v1) / 2) || !hole(u1 + 0.3, (v0 + v1) / 2)) g.quad(p0, p1, [p1[0], v1, p1[2]], [p0[0], v1, p0[2]], "#bfa77c", aw, worldY + f.y);
        if (!hole((u0 + u1) / 2, v0 - 0.2)) g.quad(P(u0, v0, 0), P(u1, v0, 0), P(u1, v0, f.wall), P(u0, v0, f.wall), "#bfa77c", aw, worldY + f.y);
        if (!hole((u0 + u1) / 2, v1 + 0.2)) g.quad(P(u0, v1, 0), P(u0, v1, f.wall), P(u1, v1, f.wall), P(u1, v1, 0), "#bfa77c", aw, worldY + f.y);
      }
    }
}

/** A stair winding up round a post from one floor to the next, or a ladder where there is little room. */
function stair(k: Kit, a: Floor, b: Floor, at: XZ, ladder: boolean) {
  const y0 = floorY(a, at[0], at[1]);
  const y1 = floorY(b, at[0], at[1]);
  const rise = y1 - y0;
  if (ladder) {
    for (const sd of [-1, 1]) k.beam("plain", [at[0] + sd * 0.16, y0, at[1] - 0.25], [at[0] + sd * 0.16, y1 + 0.5, at[1] + 0.1], 0.025, "#8a5a36", 4);
    for (let y = 0.2; y < rise; y += 0.22) {
      const t = y / (rise + 0.5);
      k.beam("plain", [at[0] - 0.16, y0 + y, at[1] - 0.25 + t * 0.35], [at[0] + 0.16, y0 + y, at[1] - 0.25 + t * 0.35], 0.018, "#a06a40", 4);
    }
    return;
  }
  k.beam("plain", [at[0], y0, at[1]], [at[0], y1 + 0.4, at[1]], 0.06, "#c9b48a", 6);
  const steps = Math.max(5, Math.round(rise / 0.17));
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    const q = t * TAU * 0.9;
    const y = y0 + (i + 1) * (rise / steps) - 0.05;
    k.at(at[0], y, at[1], q, () => k.box("plain", 0.25, 0, 0, 0.42, 0.05, 0.16, i % 2 ? "#b88a60" : "#a87a52"));
  }
}

/** A roof for a built home: gable for a rookery or cabin, cone for a tent, dome for a kettle or bell. */
function roof(g: Geo, shape: HomeShape, s: HomeSpec, worldY: number) {
  const f = shape.floors[shape.floors.length - 1];
  if (f.open || s.build === "carved" || s.build === "leaner" || s.build === "nod" || s.build === "bone" || s.build === "skull") return;
  const y = f.y + f.h;
  const c = middle(f.pts);
  const R = Math.max(...f.pts.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1])));
  const col = s.build === "tent" ? "#d8783a" : s.build === "kettle" ? "#a8502c" : s.build === "bell" ? "#cfc6b8" : s.build === "hung" ? "#8a6a4a" : "#6a4a3a";
  const sk: [number, number, number, number] = [0, 0, SKIN, 0];
  if (s.build === "tent" || s.build === "kettle" || s.build === "bell") {
    const peak: V3 = [c[0], y + (s.build === "tent" ? R * 0.9 : R * 0.55), c[1]];
    const n = f.pts.length;
    for (let i = 0; i < n; i++) {
      const [a, b] = [f.pts[i], f.pts[(i + 1) % n]];
      g.tri([a[0], y, a[1]], [b[0], y, b[1]], peak, i % 2 && s.build === "tent" ? "#e8c070" : col, sk, worldY + y);
    }
  } else {
    // a gable along the longer side, with its ridge a little over the walls' middle
    const xs = f.pts.map((p) => p[0]);
    const zs = f.pts.map((p) => p[1]);
    const [x0, x1, z0, z1] = [Math.min(...xs) - 0.2, Math.max(...xs) + 0.2, Math.min(...zs) - 0.2, Math.max(...zs) + 0.2];
    const h = Math.min(1.4, (z1 - z0) * 0.35);
    const zm = (z0 + z1) / 2;
    g.quad([x0, y, z1], [x1, y, z1], [x1, y + h, zm], [x0, y + h, zm], col, sk, worldY + y);
    g.quad([x1, y, z0], [x0, y, z0], [x0, y + h, zm], [x1, y + h, zm], col, sk, worldY + y);
    g.tri([x0, y, z0], [x0, y, z1], [x0, y + h, zm], col, sk, worldY + y);
    g.tri([x1, y, z1], [x1, y, z0], [x1, y + h, zm], col, sk, worldY + y);
  }
}

export interface Built {
  geo: Geo;
  glow: Geo;
  panes: Geo;
  fires: { at: V3; colour: string; power: number; lamp?: boolean }[];
  /** for the checks: every thing as the kit recorded it */
  things: NonNullable<Kit["things"]>;
}
/** Everything of a home that doesn't move, in its own frame. */
export function buildHome(s: HomeSpec, shape: HomeShape, plan: Plan, hh: Household): Built {
  const geo = new Geo();
  const glow = new Geo();
  const panes = new Geo();
  const fires: Built["fires"] = [];
  const k = new Kit();
  k.things = [];
  const ctx: Ctx = { calling: s.owner, wealth: s.wealth, seed: dice((s.seedSill ?? s.sill)[0] * 0.7 + (s.seedSill ?? s.sill)[2] * 0.3) * 100, cloth: hh.people.flatMap((p) => p.cloth).concat(["#c8452f", "#f2c14e", "#2f8f83"]), fires };
  const worldY = shape.frame.at[1];
  // A great tent and the arena are the city's own: hide, cloth, bone. Only what stands in them is drawn here.
  const own = !great(s) && s.build !== "skull";
  for (const f of shape.floors) {
    const room = plan.rooms[f.n];
    if (own) floorShell(geo, f, shape, s, room, panes, worldY);
    k.room = `${f.n}`;
    for (const it of room.items) {
      const was = ctx.fires.length;
      k.at(it.x, it.y, it.z, it.face, () => k.thing(it.name, () => drawItem(k, it, ctx)));
      // A thing's lights were said in its own terms: into the home's.
      const [c, sn] = [cos(it.face), sin(it.face)];
      for (const q of ctx.fires.slice(was)) q.at = [it.x + q.at[0] * c + q.at[2] * sn, it.y + q.at[1], it.z - q.at[0] * sn + q.at[2] * c];
      wedges(k, it, (x, z) => floorY(f, x, z));
    }
    // The stair to the floor above starts here.
    const spot = room.stairs.find((q) => q.to === f.n + 1);
    if (spot) {
      const up = shape.floors[f.n + 1];
      const narrow = s.build === "hung" || s.build === "tent" || up.open || Math.min(depth(f.pts, spot.x, spot.z), depth(up.pts, spot.x, spot.z)) < 0.75;
      stair(k, f, up, [spot.x, spot.z], narrow);
    }
  }
  // A hung cabin: its ropes up to the rim, and the ladder down from the street to its door.
  if (s.build === "hung") {
    const top = shape.floors[shape.floors.length - 1];
    const yR = top.y + top.h + 0.1;
    const xs = top.pts.map((p) => p[0]);
    const zs = top.pts.map((p) => p[1]);
    for (const x of [Math.min(...xs) + 0.2, Math.max(...xs) - 0.2])
      for (const z of [Math.min(...zs) + 0.2, Math.max(...zs) - 0.2]) k.beam("plain", [x, yR, z], [x * 0.6, 0.6, 0.15], 0.035, "#c9a56a", 4);
    const d = shape.doors[0].at;
    for (const sd of [-1, 1]) k.beam("plain", [sd * 0.2, 0.05, 0.05], [sd * 0.2, d[1], d[2] + 0.15], 0.025, "#8a5a36", 4);
    for (let y = d[1] + 0.25; y < 0; y += 0.25) {
      const t = (y - d[1]) / -d[1];
      k.beam("plain", [-0.2, y, d[2] + 0.15 + (0.05 - d[2] - 0.15) * t * 0], [0.2, y, d[2] + 0.15], 0.02, "#a06a40", 4);
    }
    k.box("plain", 0, 0, 0.1, 1.0, 0.08, 0.5, "#8a5a36");
  }
  geo.fromKit(k, glow);
  if (own) roof(geo, shape, s, worldY);
  return { geo, glow, panes, fires: ctx.fires.map((q) => ({ ...q })), things: k.things! };
}

/** Where the fires are, out of the plan: every thing that burns or shines, in the home's frame. */
export function firesOf(plan: Plan, built: Built) {
  void plan;
  return built.fires;
}
export const LEAST_PERSON_ROOM = 0.95;
export { CATALOG, mix, cos, sin };
export type { Item };
