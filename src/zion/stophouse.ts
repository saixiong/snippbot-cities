/**
 * The outsides of the eggline's stop houses (rules lane, stage 3): each from the materials of this place (hide, bone,
 * rope, red rock, copper, driftwood) and its trade, so that one knows from outside what is done there, and each the
 * same house as inside: its walls stand on the floors of `shapeOf` (rooms/shape.ts, the one true shape), its doors and
 * windows are where that shape puts them.
 *
 * The walls follow each floor's own outline (a kettle kitchen is fattest in its middle floor), clay or red rock banded
 * with rope; over them a hide roof that sags between bone ribs and is sewn along its seams; then the trade: the
 * Kettlery's copper vessels hung over roosts on the roof with coloured steam, the Candling Tower's crystal lens, the
 * Listening House's quilted walls and ear trumpets, the Exchange's bone portico and scales, the Kitchens' many
 * chimneys and heaps of cracked shells, the Slow Pans' great pans on trestles, the Apothecary's shelves of jars and
 * drying herbs, the House of Unfinished Spells' scorched crooked top and the volunteers' ropes, the Shellworks' kiln
 * and its sail wheel, the Wild Ledges' nest crown and perches. Every one has a hoist at its loading door, lamps, and
 * its name on a board.
 *
 * `stopHouse(k, h, glow, lamps, world)` draws in the home's own frame (fronts.ts's `k.at(sill, face)`).
 */
import * as THREE from "three";
import { cos, dice, sin, TAU } from "./base";
import type { Shine } from "./cloth";
import type { HomeSpec } from "./homes";
import { Kit, type V3 } from "./kit";
import { signBoard } from "./letters";
import type { HomeShape } from "./rooms/kinds";
import { shapeOf, THICK } from "./rooms/shape";

const COPPER = "#b87333",
  COPPER_DARK = "#7c4a24",
  BONE = "#e9dcc0",
  HIDE = "#a8774e",
  HIDE_DARK = "#7c5434",
  ROPE = "#c9a56a",
  DRIFT = "#9b8a74",
  DARK = "#24160e",
  ROCKRED = "#a9573a",
  CLAY = "#c98d5e",
  IRON = "#3a3633",
  GLASS = "#cfe6f0";
type W = (x: number, y: number, z: number) => [number, number, number];
const lampAt = (glow: Kit, lamps: Shine[], w: [number, number, number], r: number, col = "#ffb258") => {
  glow.ball("glow", w[0], w[1], w[2], r, col, 6);
  lamps.push({ x: w[0], y: w[1], z: w[2], r: 10, colour: new THREE.Color(col), power: 0.14 });
};

/** Each stop's colours and trade. */
interface Look {
  wall: string;
  band: string;
  roof: string;
  /** the board's colour */
  board: string;
  /** the roof's height as a share of the house's width (0.75 if not said) */
  high?: number;
  trade: (k: Kit, sh: HomeShape, b: Body, glow: Kit, lamps: Shine[], world: W, s: number) => void;
}
/** The body of a house: its middle, its outer radius at each floor, and its foot and top in the home's frame. */
interface Body {
  cx: number;
  cz: number;
  R: number[];
  ys: number[];
  hs: number[];
  lo: number;
  top: number;
  /** the widest radius */
  most: number;
  /** how high the roof stands over the walls' top at a distance from the middle (set when the roof is made) */
  roof: (r: number) => number;
}
export const bodyOf = (sh: HomeShape): Body => {
  const fl = [...sh.floors].sort((a, b) => a.y - b.y);
  const all = fl.flatMap((f) => f.pts);
  const cx = all.reduce((a: number, p) => a + p[0], 0) / all.length;
  const cz = all.reduce((a, p) => a + p[1], 0) / all.length;
  const R = fl.map((f) => f.pts.reduce((a, p) => a + Math.hypot(p[0] - cx, p[1] - cz), 0) / f.pts.length + f.wall);
  const top = fl[fl.length - 1].y + fl[fl.length - 1].h + THICK;
  return { cx, cz, R, ys: fl.map((f) => f.y), hs: fl.map((f) => f.h), lo: fl[0].y - THICK, top, most: Math.max(...R), roof: () => top };
};
/** The walls: a pot that follows each floor's outline, with rope bands at the floors. */
const walls = (k: Kit, b: Body, wall: string, band: string, sides = 16) => {
  const prof: [number, number][] = [];
  b.ys.forEach((y, i) => {
    prof.push([b.R[i], (i ? y - THICK : b.lo) - 0.0], [b.R[i], y + b.hs[i] * 0.98]);
  });
  prof.push([b.R[b.R.length - 1] * 0.96, b.top]);
  k.lathe("plain", b.cx, 0, b.cz, prof, sides, wall);
  for (let i = 0; i < b.ys.length; i++) k.hoop("plain", b.cx, b.ys[i] - THICK / 2, b.cz, b.R[i] + 0.05, 0.09, band, false, sides);
  k.hoop("plain", b.cx, b.top - 0.1, b.cz, b.R[b.R.length - 1] * 0.96 + 0.05, 0.1, band, false, sides);
  // ribs of bone up the wall, lashed at every floor, holding the clay in
  const at = (i: number, a: number, more = 0): V3 => [b.cx + sin(a) * (b.R[i] + more), 0, b.cz + cos(a) * (b.R[i] + more)];
  for (let n = 0; n < 6; n++) {
    const a = (n / 6) * TAU + 0.26;
    const pts: V3[] = [];
    b.ys.forEach((y, i) => {
      const p = at(i, a, 0.1);
      pts.push([p[0], (i ? y - THICK : b.lo) + 0.05, p[2]], [p[0], y + b.hs[i] * 0.95, p[2]]);
    });
    k.tube("plain", pts, 0.11, BONE, 5);
    b.ys.forEach((y, i) => {
      const p = at(i, a, 0.18);
      k.hoop("plain", p[0], y - THICK / 2, p[2], 0.14, 0.03, ROPE, false, 6);
    });
  }
  // mended in view: patches of other clay or hide on the wall, and the stains of what runs down it
  for (let n = 0; n < 9; n++) {
    const i = n % b.ys.length;
    const a = dice(n * 3.1 + b.cx) * TAU;
    const y = b.ys[i] + 0.3 + dice(n * 1.7) * (b.hs[i] - 0.9);
    const p = at(i, a, 0.03);
    const [tx, tz] = [cos(a), -sin(a)];
    const w = 0.4 + dice(n) * 0.5;
    const h = 0.35 + dice(n + 1) * 0.4;
    k.quad("plain", [[p[0] - tx * w, y, p[2] - tz * w], [p[0] + tx * w, y, p[2] + tz * w], [p[0] + tx * w, y + h, p[2] + tz * w], [p[0] - tx * w, y + h, p[2] - tz * w]], n % 3 ? shade(wall, 0.82) : shade(band, 1.2));
  }
  // a balcony round the top floor on brackets, with a rope railing
  const top = b.ys.length - 1;
  const R = b.R[top] + 0.9;
  const y = b.ys[top] - THICK / 2;
  k.lathe("plain", b.cx, y - 0.12, b.cz, [[b.R[top] - 0.1, 0], [R, 0], [R, 0.12], [b.R[top] - 0.1, 0.12]], sides, DRIFT, 1);
  for (let n = 0; n < sides; n += 2) {
    const a = (n / sides) * TAU;
    const [px, pz] = [b.cx + sin(a) * R, b.cz + cos(a) * R];
    k.beam("plain", [px, y, pz], [px, y + 0.85, pz], 0.035, DRIFT, 4);
    const q = at(top, a, -0.05);
    k.beam("plain", [q[0], y - 0.9, q[2]], [px * 0.7 + q[0] * 0.3, y - 0.1, pz * 0.7 + q[2] * 0.3], 0.05, DRIFT, 4);
  }
  for (const yy of [y + 0.45, y + 0.85]) k.hoop("plain", b.cx, yy, b.cz, R, 0.025, ROPE, false, sides);
};
/** A hide roof over bone ribs, sagging between them, sewn along its seams. */
const roof = (k: Kit, b: Body, col: string, high: number, ribs = 8, over = 0.5) => {
  const R = b.R[b.R.length - 1] * 0.96 + over;
  b.roof = (r: number) => b.top - 0.15 + high * Math.max(0, 1 - r / R);
  const top: V3 = [b.cx, b.top + high, b.cz];
  for (let i = 0; i < ribs; i++) {
    const [a0, a1] = [(i / ribs) * TAU, ((i + 1) / ribs) * TAU];
    const P = (a: number, t: number, sag = 0): V3 => [b.cx + sin(a) * R * (1 - t), b.top - 0.15 + high * t - sag, b.cz + cos(a) * R * (1 - t)];
    // each panel of hide in three strips, the middle one sagging
    for (let j = 0; j < 3; j++) {
      const [t0, t1] = [j / 3, (j + 1) / 3];
      const sg = (t: number) => 0.22 * sin(t * Math.PI);
      const am = (a0 + a1) / 2;
      k.tri("plain", [P(a0, t0), P(a1, t0), P(am, (t0 + t1) / 2, sg((t0 + t1) / 2))], j % 2 ? col : shade(col, 0.88));
      k.tri("plain", [P(a1, t0), P(a1, t1), P(am, (t0 + t1) / 2, sg((t0 + t1) / 2))], shade(col, 0.94));
      k.tri("plain", [P(a1, t1), P(a0, t1), P(am, (t0 + t1) / 2, sg((t0 + t1) / 2))], col);
      k.tri("plain", [P(a0, t1), P(a0, t0), P(am, (t0 + t1) / 2, sg((t0 + t1) / 2))], shade(col, 0.9));
    }
    // the bone rib, and pale stitches along the seam
    k.tube("plain", [P(a0, -0.04), P(a0, 0.5), P(a0, 0.97)].map((p): V3 => [p[0], p[1] + 0.06, p[2]]), 0.08, BONE, 5);
    for (let t = 0.1; t < 0.9; t += 0.16) {
      const p = P(a0 + 0.05, t);
      k.beam("plain", [p[0], p[1] + 0.07, p[2]], [p[0] + cos(a0) * 0.12, p[1] + 0.07, p[2] - sin(a0) * 0.12], 0.015, "#efe4cc", 3);
    }
  }
  k.ball("plain", top[0], top[1] + 0.1, top[2], 0.22, BONE, 6);
  // the hem scalloped, with a tassel at each rib
  for (let i = 0; i < ribs; i++) {
    const a = (i / ribs) * TAU;
    const p: V3 = [b.cx + sin(a) * R, b.top - 0.15, b.cz + cos(a) * R];
    k.beam("plain", p, [p[0], p[1] - 0.45, p[2]], 0.02, ROPE, 3);
    k.ball("plain", p[0], p[1] - 0.55, p[2], 0.1, shade(col, 0.7), 5, 1.4);
    const am = a + Math.PI / ribs;
    k.tri("plain", [p, [b.cx + sin(a + (2 * Math.PI) / ribs) * R, p[1], b.cz + cos(a + (2 * Math.PI) / ribs) * R], [b.cx + sin(am) * R * 1.01, p[1] - 0.35, b.cz + cos(am) * R * 1.01]], shade(col, 0.8));
  }
};
const shade = (c: string, k: number) => "#" + new THREE.Color(c).multiplyScalar(k).getHexString();
/** Doors and windows where the shape puts them: a frame standing out of the wall and the dark opening. */
const openings = (k: Kit, sh: HomeShape, frame: string) => {
  for (const o of [...sh.doors, ...sh.windows]) {
    const isDoor = sh.doors.includes(o);
    const [ox, oz] = [o.out[0], o.out[2]];
    const yaw = Math.atan2(ox, oz);
    const y = isDoor ? o.at[1] : o.at[1] - o.h / 2;
    k.at(o.at[0] + ox * 0.04, y, o.at[2] + oz * 0.04, yaw, () => {
      k.box("plain", 0, 0, 0, o.w, o.h, 0.08, isDoor ? DARK : o.glazed === "shutter" ? HIDE_DARK : "#2a1a10");
      k.box("plain", -o.w / 2 - 0.06, 0, 0.03, 0.12, o.h + 0.1, 0.14, frame);
      k.box("plain", o.w / 2 + 0.06, 0, 0.03, 0.12, o.h + 0.1, 0.14, frame);
      k.box("plain", 0, o.h, 0.03, o.w + 0.36, 0.14, 0.16, frame);
      if (!isDoor) k.box("plain", 0, -0.08, 0.06, o.w + 0.2, 0.08, 0.2, frame);
    });
  }
};
/** A hoist over the loading door: a driftwood boom, a pulley, a rope and a crate or basket on it. */
const hoist = (k: Kit, sh: HomeShape, b: Body, load: string) => {
  const d = sh.doors[0];
  const [ox, oz] = [d.out[0], d.out[2]];
  const y = Math.min(b.top - 0.4, d.at[1] + 3.6);
  const base: V3 = [d.at[0] + 0.9 * oz + ox * 0.1, y, d.at[2] - 0.9 * ox + oz * 0.1];
  const end: V3 = [base[0] + ox * 1.6, y + 0.3, base[2] + oz * 1.6];
  k.beam("plain", base, end, 0.11, DRIFT, 5);
  k.beam("plain", [base[0], y - 1.0, base[2]], [end[0] - ox * 0.6, y + 0.2, end[2] - oz * 0.6], 0.06, DRIFT, 4);
  k.hoop("plain", end[0], end[1] - 0.15, end[2], 0.14, 0.04, IRON, true, 8);
  const hang = d.at[1] + 1.2;
  k.beam("plain", [end[0], end[1] - 0.2, end[2]], [end[0], hang + 0.5, end[2]], 0.02, ROPE, 3);
  k.box("plain", end[0], hang, end[2], 0.55, 0.45, 0.55, load);
};
/** Its name on a board, hung from a bracket beside the door, read from both sides. */
const board = (k: Kit, sh: HomeShape, name: string, col: string) => {
  const d = sh.doors[0];
  const [ox, oz] = [d.out[0], d.out[2]];
  const side = -1;
  const [x, z] = [d.at[0] + side * (d.w / 2 + 1.9) * oz + ox * 1.9, d.at[2] - side * (d.w / 2 + 1.9) * ox + oz * 1.9];
  k.at(x, 0, z, Math.atan2(ox, oz), () => {
    // two posts and the board between them, its face to the street
    for (const u of [-1.05, 1.05]) k.beam("plain", [u, 0, 0], [u, 3.1, 0], 0.06, DRIFT, 4);
    signBoard(k, name, 0, 3.0, 0.02, 2.0, 0.62, col, "#2a1a10", false, true);
  });
};
/** Coloured steam: a few puffs one over the other, thinning. */
const steam = (k: Kit, x: number, y: number, z: number, col: string) => {
  // the potion's colour in the first puff, fading to white
  const c = new THREE.Color(col);
  for (let i = 0; i < 4; i++) k.ball("plain", x + i * 0.18, y + 0.25 + i * 0.5, z - i * 0.12, 0.2 + i * 0.1, "#" + c.clone().lerp(new THREE.Color("#f4f0ea"), 0.35 + i * 0.2).getHexString(), 6, 0.8);
};

const LOOKS: Record<string, Look> = {
  // The Kettlery: potions in copper vessels hung over phoenix roosts; the vessels stand on its roof as chimneys.
  kettlery: {
    wall: CLAY, band: COPPER_DARK, roof: HIDE, board: "#d9a35a", high: 0.45,
    trade(k, sh, b, glow, _lamps, world, s) {
      const n = 6;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + 0.3;
        const r = b.R[b.R.length - 1] * 0.62;
        const [x, z] = [b.cx + sin(a) * r, b.cz + cos(a) * r];
        const y = b.roof(r) + 0.25;
        // a copper vessel on a tripod of bone, its roost glowing under it, steam of its potion's colour
        for (let j = 0; j < 3; j++) k.beam("plain", [x + sin(j * 2.1) * 0.45, y - 0.5, z + cos(j * 2.1) * 0.45], [x, y + 0.9, z], 0.04, BONE, 4);
        k.lathe("plain", x, y, z, [[0.001, 0], [0.32, 0.05], [0.42, 0.35], [0.3, 0.7], [0.14, 0.9], [0.18, 1.05]], 10, [COPPER, COPPER, "#d08a48", COPPER]);
        glow.ball("glow", ...world(x, y - 0.18, z), 0.2, "#ff7a2a", 6);
        steam(k, x, y + 1.0, z, ["#d77fae", "#5fb8a8", "#8f7ad1", "#e0b85a", "#7fd07a", "#e07a5a"][(i + Math.floor(s)) % 6]);
      }
      // copper vessels hung on chains from a bone frame at the door, a still beside it
      const d = sh.doors[0];
      const [ox, oz] = [d.out[0], d.out[2]];
      const [fx, fz] = [d.at[0] + ox * 1.2, d.at[2] + oz * 1.2];
      for (const u of [-1.4, 1.4]) k.beam("plain", [fx + oz * u, 0, fz - ox * u], [fx + oz * u, 2.4, fz - ox * u], 0.07, BONE, 5);
      k.beam("plain", [fx + oz * 1.5, 2.4, fz - ox * 1.5], [fx - oz * 1.5, 2.4, fz + ox * 1.5], 0.07, BONE, 5);
      for (const u of [-0.9, -0.3, 0.4, 1.0]) {
        k.beam("plain", [fx + oz * u, 2.4, fz - ox * u], [fx + oz * u, 1.7, fz - ox * u], 0.015, IRON, 3);
        k.lathe("plain", fx + oz * u, 1.25, fz - ox * u, [[0.001, 0], [0.18, 0.04], [0.22, 0.25], [0.12, 0.45]], 8, COPPER);
      }
      const [sx, sz] = [d.at[0] - oz * 2.2 + ox * 0.9, d.at[2] + ox * 2.2 + oz * 0.9];
      k.drum("plain", sx, 0, sz, 0.45, 0.9, 10, COPPER);
      k.tube("plain", [[sx, 0.9, sz], [sx, 1.6, sz], [sx + ox * 0.6, 1.9, sz + oz * 0.6], [sx + ox * 0.9, 1.2, sz + oz * 0.9]], 0.06, COPPER_DARK, 6);
      // a hide awning over the door
      awning(k, sh, "#b3214a", "#f0b23a");
    },
  },
  // The Candling Tower: a phoenix behind a lens of rock crystal, its light thrown on the cliff opposite.
  candling: {
    wall: ROCKRED, band: BONE, roof: "#5a4a6a", board: "#cfe6f0", high: 0.2,
    trade(k, sh, b, glow, lamps, world) {
      const R = b.R[b.R.length - 1] * 0.7;
      // a drum of red rock on the roof, a great round lens on its face, the roost's glow behind it
      k.drum("plain", b.cx, b.top + 0.6, b.cz, R, 1.8, 14, ROCKRED);
      k.at(b.cx, b.top + 1.5, b.cz + R * 0.98, 0, () => {
        k.pane("glass", 0, 0, 0.02, R * 0.62, GLASS, 20);
        k.hoop("plain", 0, 0, 0, R * 0.64, 0.1, COPPER, true, 20);
      });
      glow.ball("glow", ...world(b.cx, b.top + 1.5, b.cz + R * 0.4), R * 0.35, "#ffd070", 8);
      lamps.push({ ...pos(world(b.cx, b.top + 1.5, b.cz + R)), r: 18, colour: new THREE.Color("#ffc060"), power: 0.4 });
      // the turning frame that holds eggs before the lens
      k.beam("plain", [b.cx - R * 0.5, b.top + 0.6, b.cz + R + 0.5], [b.cx - R * 0.5, b.top + 2.6, b.cz + R + 0.5], 0.06, DRIFT, 4);
      k.beam("plain", [b.cx + R * 0.5, b.top + 0.6, b.cz + R + 0.5], [b.cx + R * 0.5, b.top + 2.6, b.cz + R + 0.5], 0.06, DRIFT, 4);
      k.ball("plain", b.cx, b.top + 1.5, b.cz + R + 0.5, 0.26, "#f0d8a0", 8, 1.25);
      awning(k, sh, "#2c3c8c", "#cfe6f0");
    },
  },
  // The Listening House: a silent cave, walls quilted against sound, trumpets of brass to the nests.
  listening: {
    wall: "#b9a58a", band: "#6a5a4a", roof: "#8c8476", board: "#d8d0c0",
    trade(k, sh, b) {
      // the quilting: pads sewn on in rows over the walls
      for (let i = 0; i < b.ys.length; i++)
        for (let a = 0; a < 14; a++) {
          const q = (a / 14) * TAU + (i % 2) * 0.22;
          const r = b.R[i] + 0.06;
          k.ball("plain", b.cx + sin(q) * r, b.ys[i] + b.hs[i] * 0.55, b.cz + cos(q) * r, 0.36, i % 2 ? "#c9b597" : "#a8957a", 6, 1.3);
        }
      // ear trumpets turned to the Wild Ledges, a muffled bell
      for (let i = 0; i < 3; i++) {
        const q = -0.9 + i * 0.9;
        const r = b.R[b.R.length - 1];
        const y = b.top - 0.6 - i * 0.3;
        const [x, z] = [b.cx + sin(q) * r, b.cz + cos(q) * r];
        k.tube("plain", [[x, y, z], [x + sin(q) * 0.8, y + 0.3, z + cos(q) * 0.8], [x + sin(q) * 1.5, y + 0.7, z + cos(q) * 1.5]], [0.12, 0.3, 0.75], "#b08a4a", 10);
      }
      // the bell that is muffled: wrapped in cloth, on a frame at the roof's top
      const y0 = b.roof(0.4) - 0.1;
      for (const u of [-0.7, 0.7]) k.beam("plain", [b.cx + u, y0 - 0.4, b.cz], [b.cx + u, y0 + 1.5, b.cz], 0.05, DRIFT, 4);
      k.beam("plain", [b.cx - 0.8, y0 + 1.5, b.cz], [b.cx + 0.8, y0 + 1.5, b.cz], 0.05, DRIFT, 4);
      k.lathe("plain", b.cx, y0 + 0.4, b.cz, [[0.55, 0], [0.5, 0.2], [0.35, 0.8], [0.001, 0.95]], 10, "#a87a3a");
      k.lathe("plain", b.cx, y0 + 0.45, b.cz, [[0.6, 0], [0.6, 0.5], [0.001, 0.55]], 10, "#e8e0d0");
      awning(k, sh, "#8c8476", "#d8d0c0");
    },
  },
  // The Shell Exchange: an auction in silence; a portico of bone, scales over the door, shell-scaled roof.
  exchange: {
    wall: "#c49a72", band: BONE, roof: "#e8dcc8", board: "#e2b04a",
    trade(k, sh) {
      const d = sh.doors[0];
      const [ox, oz] = [d.out[0], d.out[2]];
      const [px, pz] = [d.at[0] + ox * 1.6, d.at[2] + oz * 1.6];
      for (const u of [-1.9, -0.8, 0.8, 1.9]) {
        const [x, z] = [px + oz * u, pz - ox * u];
        k.lathe("plain", x, 0, z, [[0.26, 0], [0.18, 0.2], [0.14, 1.6], [0.2, 2.9], [0.3, 3.1]], 8, BONE);
      }
      k.box("plain", px, 3.1, pz, 4.8 * Math.abs(oz) + 1.4 * Math.abs(ox), 0.3, 4.8 * Math.abs(ox) + 1.4 * Math.abs(oz), BONE);
      // the scales of the auction, hung over the portico
      const [sx, sz] = [px, pz];
      k.beam("plain", [sx, 3.4, sz], [sx, 4.4, sz], 0.05, COPPER_DARK, 4);
      k.beam("plain", [sx - oz * 0.9, 4.4, sz + ox * 0.9], [sx + oz * 0.9, 4.4, sz - ox * 0.9], 0.05, COPPER_DARK, 4);
      for (const u of [-0.85, 0.85]) {
        k.beam("plain", [sx - oz * u, 4.4, sz + ox * u], [sx - oz * u, 3.75, sz + ox * u], 0.015, COPPER, 3);
        k.lathe("plain", sx - oz * u, 3.7, sz + ox * u, [[0.001, 0], [0.32, 0.06]], 10, COPPER);
      }
      // shell coins on strings at the door, crates of eggs packed in ash
      for (let i = 0; i < 5; i++) k.ball("plain", d.at[0] + oz * (i - 2) * 0.3 + ox * 0.3, 2.0 - (i % 2) * 0.2, d.at[2] - ox * (i - 2) * 0.3 + oz * 0.3, 0.07, ["#e24a3a", "#3a6ad8", "#d8eef4"][i % 3], 6);
      for (const u of [2.8, 3.4]) k.box("plain", d.at[0] + oz * u + ox * 0.8, 0, d.at[2] - ox * u + oz * 0.8, 0.7, 0.55 + u * 0.05, 0.6, "#8a5a36");
    },
  },
  // The Thousand-Crack Kitchens: chimneys all over, heaps of cracked shells, pans hung on the wall.
  kitchens: {
    wall: CLAY, band: "#6b4a3a", roof: "#8a4a2a", board: "#f0b23a",
    trade(k, sh, b, glow, _lamps, world) {
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + dice(i + 3) * 0.3;
        const r = b.R[b.R.length - 1] * (0.35 + dice(i + 7) * 0.45);
        const [x, z] = [b.cx + sin(a) * r, b.cz + cos(a) * r];
        const hgt = 1.2 + dice(i + 1) * 1.6;
        k.tube("plain", [[x, b.roof(r) - 0.4, z], [x, b.roof(r) + hgt, z]], [0.22, 0.17], i % 3 ? ROCKRED : COPPER_DARK, 6);
        steam(k, x, b.roof(r) + hgt, z, "#e9e4dc");
      }
      for (let i = 0; i < 6; i++) {
        const q = (i / 6) * Math.PI - Math.PI / 2;
        const r = b.R[0] + 0.12;
        k.lathe("plain", b.cx + sin(q) * r, 1.6 + (i % 2) * 0.3, b.cz + cos(q) * r, [[0.001, 0], [0.3, 0.02], [0.32, 0.1]], 10, IRON);
      }
      const d = sh.doors[0];
      for (let i = 0; i < 2; i++) {
        const u = i ? -2.2 : 2.4;
        const [x, z] = [d.at[0] + d.out[2] * u + d.out[0] * 1.1, d.at[2] - d.out[0] * u + d.out[2] * 1.1];
        k.lathe("plain", x, 0, z, [[0.8, 0], [0.55, 0.35], [0.15, 0.6]], 9, "#efe6d6");
        for (let j = 0; j < 7; j++) k.tri("plain", [[x + sin(j) * 0.5, 0.42, z + cos(j) * 0.5], [x + sin(j + 0.5) * 0.65, 0.3, z + cos(j + 0.5) * 0.65], [x + sin(j) * 0.4, 0.65, z + cos(j) * 0.4]], "#fff6e6");
      }
      glow.ball("glow", ...world(d.at[0] + d.out[0] * 0.2, 0.6, d.at[2] + d.out[2] * 0.2), 0.25, "#ff8a3a", 6);
      awning(k, sh, "#c0392b", "#f0b23a");
    },
  },
  // The Slow Pans: one omelette lasts from noon to sunset; great flat pans on trestles over coals.
  pans: {
    wall: "#b77a52", band: "#5a3a26", roof: "#6b7d3a", board: "#e8c070",
    trade(k, sh, _b, glow, _lamps, world) {
      const d = sh.doors[0];
      const [ox, oz] = [d.out[0], d.out[2]];
      for (let i = 0; i < 3; i++) {
        const u = (i - 1) * 2.6;
        const [x, z] = [d.at[0] + oz * u + ox * 2.6, d.at[2] - ox * u + oz * 2.6];
        for (const [a, c] of [[-0.8, -0.8], [0.8, -0.8], [0.8, 0.8], [-0.8, 0.8]]) k.beam("plain", [x + a, 0, z + c], [x + a * 0.7, 0.75, z + c * 0.7], 0.05, DRIFT, 4);
        k.lathe("plain", x, 0.75, z, [[0.001, 0], [1.05, 0.02], [1.1, 0.14]], 14, IRON);
        k.lathe("plain", x, 0.79, z, [[0.001, 0], [0.95, 0.02]], 14, "#f2d070");
        glow.ball("glow", ...world(x, 0.25, z), 0.35, "#ff6a1a", 6, 0.4);
        k.beam("plain", [x + 1.1, 0.85, z], [x + 1.9, 0.85, z + 0.3], 0.03, DRIFT, 3);
      }
      // a low wide roof of hide on poles before the door, against the sun
      for (const [u, v] of [[-4, 1], [4, 1], [-4, 4.2], [4, 4.2]]) k.beam("plain", [d.at[0] + oz * u + ox * v, 0, d.at[2] - ox * u + oz * v], [d.at[0] + oz * u + ox * v, 2.3, d.at[2] - ox * u + oz * v], 0.06, DRIFT, 4);
      const P = (u: number, v: number, y: number): V3 => [d.at[0] + oz * u + ox * v, y, d.at[2] - ox * u + oz * v];
      for (let i = 0; i < 4; i++) k.quad("plain", [P(-4.2 + i * 2.1, 0.8, 2.6), P(-2.1 + i * 2.1, 0.8, 2.6), P(-2.1 + i * 2.1, 4.4, 2.25), P(-4.2 + i * 2.1, 4.4, 2.25)], i % 2 ? "#6b7d3a" : "#c9b06a");
    },
  },
  // The Apothecary Steps: shelves of jars round the house, herbs drying on lines, a stair of shelves.
  steps: {
    wall: "#a86a4a", band: "#4a6a3a", roof: "#4a6a3a", board: "#9fc07a",
    trade(k, sh, b) {
      for (let i = 0; i < b.ys.length; i++) {
        const r = b.R[i] + 0.35;
        // a shelf round each floor's outside, with jars of every colour
        k.hoop("plain", b.cx, b.ys[i] + 0.9, b.cz, r, 0.1, DRIFT, false, 18);
        for (let a = 0; a < 22; a++) {
          const q = (a / 22) * TAU;
          if (Math.abs(((q + Math.PI) % TAU) - Math.PI) < 0.45) continue;
          k.lathe("plain", b.cx + sin(q) * r, b.ys[i] + 1.0, b.cz + cos(q) * r, [[0.001, 0], [0.1, 0.02], [0.12, 0.2], [0.05, 0.3], [0.06, 0.36]], 6, ["#7fd07a", "#d77fae", "#5fb8a8", "#e0b85a", "#8f7ad1", "#e07a5a"][a % 6]);
        }
      }
      // herbs hung to dry on lines from the roof's edge
      for (let a = 0; a < 6; a++) {
        const q = (a / 6) * TAU + 0.5;
        const r = b.R[b.R.length - 1] + 0.6;
        const [x, z] = [b.cx + sin(q) * r, b.cz + cos(q) * r];
        for (let j = 0; j < 4; j++) k.lathe("plain", x + cos(q) * (j - 1.5) * 0.3, b.top - 0.9, z - sin(q) * (j - 1.5) * 0.3, [[0.001, 0], [0.12, 0.3], [0.04, 0.6]], 5, j % 2 ? "#6b8a3a" : "#8aa04a");
      }
      awning(k, sh, "#4a6a3a", "#c9d8a0");
    },
  },
  // The House of Unfinished Spells: a scorched, crooked top; volunteers' ropes from a beam; warning flags.
  spells: {
    wall: "#8a6a7a", band: "#3a2a3a", roof: "#5a2a5a", board: "#d8a0e0",
    trade(k, sh, b, glow, _lamps, world) {
      // the crooked top: a smaller drum leaning off the roof, scorched black where spells went wrong
      const R = b.R[b.R.length - 1] * 0.55;
      k.at(b.cx + 0.4, b.roof(R * 0.9) - 0.2, b.cz, 0, () => k.lathe("plain", 0.3, 0, 0, [[R, 0], [R * 0.9, 1.4], [R * 1.05, 1.6], [0.001, 2.8]], 9, ["#6a4a5a", "#2a1a22", "#5a2a5a"]));
      for (let i = 0; i < 7; i++) {
        const q = (i / 7) * TAU;
        const r = b.R[1 % b.R.length] + 0.04;
        k.ball("plain", b.cx + sin(q) * r, b.ys[1 % b.ys.length] + 1 + dice(i) * 1.5, b.cz + cos(q) * r, 0.5, "#1e1418", 6, 0.3);
      }
      // a beam out over the drop with the volunteers' lifelines tied on, sparks round the top
      const d = sh.doors[0];
      const [ox, oz] = [-d.out[0], -d.out[2]];
      const y = b.top - 0.5;
      const base: V3 = [b.cx + ox * b.R[b.R.length - 1], y, b.cz + oz * b.R[b.R.length - 1]];
      const end: V3 = [base[0] + ox * 2.6, y + 0.4, base[2] + oz * 2.6];
      k.beam("plain", base, end, 0.12, DRIFT, 5);
      for (let i = 0; i < 3; i++) {
        const t = 0.4 + i * 0.25;
        const p: V3 = [base[0] + (end[0] - base[0]) * t, y + 0.4 * t, base[2] + (end[2] - base[2]) * t];
        k.beam("plain", p, [p[0], p[1] - 2.5 - i * 0.6, p[2]], 0.025, ROPE, 3);
      }
      for (let i = 0; i < 6; i++) glow.ball("glow", ...world(b.cx + sin(i * 1.1) * R * 1.3, b.roof(R) + 2.2 + dice(i) * 1.2, b.cz + cos(i * 1.1) * R * 1.3), 0.08, ["#ff60ff", "#60f0ff", "#fff060"][i % 3], 5);
      for (const u of [-1.2, 1.2]) {
        const [x, z] = [d.at[0] + d.out[2] * u + d.out[0] * 0.6, d.at[2] - d.out[0] * u + d.out[2] * 0.6];
        k.beam("plain", [x, 0, z], [x, 2.6, z], 0.04, DRIFT, 4);
        k.tri("plain", [[x, 2.6, z], [x + d.out[2] * 0.7, 2.4, z - d.out[0] * 0.7], [x, 2.15, z]], "#f0c030");
        k.tri("plain", [[x, 2.15, z], [x + d.out[2] * 0.7, 2.05, z - d.out[0] * 0.7], [x, 1.7, z]], DARK);
      }
    },
  },
  // The Shellworks: the kiln where shells become coin and glaze, its sail wheel turning the grinder, heaps of dust.
  shellworks: {
    wall: "#d8c8b0", band: "#8a7a6a", roof: "#9a8a7a", board: "#f3e6cd", high: 0.45,
    trade(k, sh, b, glow, _lamps, world) {
      const R = b.R[b.R.length - 1];
      // the kiln: a fat chimney of red rock, glowing at its mouth
      const [kx, kz] = [b.cx + R * 0.45, b.cz - R * 0.2];
      const ky = b.roof(Math.hypot(kx - b.cx, kz - b.cz)) - 0.5;
      k.lathe("plain", kx, ky, kz, [[0.9, 0], [0.75, 1.5], [0.5, 3.4], [0.55, 3.6]], 10, ROCKRED);
      glow.ball("glow", ...world(kx, ky + 3.5, kz), 0.42, "#ff8a3a", 6, 0.5);
      steam(k, kx, ky + 3.9, kz, "#d8d0c8");
      // the sail wheel on a mast, its shaft down to the grinder: wind drives it
      const [mx, mz] = [b.cx - R * 0.5, b.cz + R * 0.1];
      const my = b.roof(Math.hypot(mx - b.cx, mz - b.cz));
      k.beam("plain", [mx, my - 0.3, mz], [mx, my + 3.0, mz], 0.1, DRIFT, 5);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + 0.4;
        k.at(mx, my + 3.0, mz + 0.25, 0, () => {
          k.beam("plain", [0, 0, 0], [cos(a) * 2.2, sin(a) * 2.2, 0], 0.05, DRIFT, 4);
          k.tri("plain", [[cos(a) * 0.5, sin(a) * 0.5, 0], [cos(a) * 2.1, sin(a) * 2.1, 0], [cos(a + 0.35) * 1.9, sin(a + 0.35) * 1.9, 0]], "#efe4d0");
        });
      }
      // heaps of shell dust by the door, white
      const d = sh.doors[0];
      for (const u of [-2.0, 2.2]) {
        const [x, z] = [d.at[0] + d.out[2] * u + d.out[0] * 0.9, d.at[2] - d.out[0] * u + d.out[2] * 0.9];
        k.lathe("plain", x, 0, z, [[0.75, 0], [0.4, 0.4], [0.001, 0.6]], 9, "#f6f0e6");
      }
      // window panes of shell, gleaming
      for (const w of sh.windows.slice(0, 6)) k.at(w.at[0] + w.out[0] * 0.1, w.at[1] - w.h / 2, w.at[2] + w.out[2] * 0.1, Math.atan2(w.out[0], w.out[2]), () => k.box("plain", 0, 0.05, 0, w.w * 0.9, w.h * 0.9, 0.04, "#f3eadc"));
    },
  },
  // The Wild Ledges: a crown of nests, perches out over the drop, a rope ladder, feathers.
  ledges: {
    wall: "#9a6a4a", band: "#5a4a2a", roof: "#c9a85a", board: "#e0b060", high: 0.4,
    trade(k, _sh, b, glow, _lamps, world) {
      const R = b.R[b.R.length - 1];
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU + 0.6;
        const [x, z] = [b.cx + sin(a) * R * 0.55, b.cz + cos(a) * R * 0.55];
        const ny = b.roof(R * 0.55) - 0.1;
        k.lathe("plain", x, ny, z, [[0.3, 0], [0.7, 0.2], [0.62, 0.45], [0.42, 0.4]], 9, "#c9a85a");
        k.ball("plain", x, ny + 0.4, z, 0.17, ["#ffb060", "#7fa4ff", "#e8f0ff"][i % 3], 6, 1.3);
        // perches out over the drop
        k.beam("plain", [b.cx + sin(a) * R, b.top - 0.3, b.cz + cos(a) * R], [b.cx + sin(a) * (R + 1.8), b.top + 0.2, b.cz + cos(a) * (R + 1.8)], 0.07, DRIFT, 4);
      }
      glow.ball("glow", ...world(b.cx, b.roof(0) + 0.4, b.cz), 0.3, "#ff8a2a", 6);
      // the climbers' rope ladder down the side
      const q = Math.PI * 0.75;
      const [x, z] = [b.cx + sin(q) * (R + 0.1), b.cz + cos(q) * (R + 0.1)];
      for (const u of [-0.3, 0.3]) k.beam("plain", [x + cos(q) * u, b.top, z - sin(q) * u], [x + cos(q) * u, 0, z - sin(q) * u], 0.025, ROPE, 3);
      for (let y = 0.4; y < b.top; y += 0.45) k.beam("plain", [x + cos(q) * -0.3, y, z - sin(q) * -0.3], [x + cos(q) * 0.3, y, z - sin(q) * 0.3], 0.03, DRIFT, 3);
    },
  },
  // The Long Table's house when it stands on a crown (homes.ts lays it under the Ribs, drawn by fronts.ts there).
  table: {
    wall: "#b48a62", band: "#6a3f2a", roof: "#8a4a2a", board: "#c9a46a",
    trade(k, sh) {
      awning(k, sh, "#b3214a", "#f3e6cd");
    },
  },
};
const pos = (p: [number, number, number]) => ({ x: p[0], y: p[1], z: p[2] });
/** A hide awning over the door on two poles, in two colours, sagging. */
const awning = (k: Kit, sh: HomeShape, a: string, b: string) => {
  const d = sh.doors[0];
  const [ox, oz] = [d.out[0], d.out[2]];
  const w = d.w + 1.6;
  const y = d.at[1] + d.h + 0.5;
  const P = (u: number, v: number, dy = 0): V3 => [d.at[0] + oz * u + ox * v, y + dy, d.at[2] - ox * u + oz * v];
  for (let i = 0; i < 4; i++) {
    const [u0, u1] = [-w / 2 + (i * w) / 4, -w / 2 + ((i + 1) * w) / 4];
    k.quad("plain", [P(u0, 0.1), P(u1, 0.1), P(u1, 1.5, -0.45), P(u0, 1.5, -0.45)], i % 2 ? a : b);
    k.tri("plain", [P(u0, 1.5, -0.45), P(u1, 1.5, -0.45), P((u0 + u1) / 2, 1.55, -0.75)], i % 2 ? b : a);
  }
  for (const u of [-w / 2, w / 2]) k.beam("plain", P(u, 1.5, -0.45), [P(u, 1.5)[0], d.at[1], P(u, 1.5)[2]], 0.04, DRIFT, 4);
};

/** The stops whose house this draws (fronts.ts calls it for `stop:<id>` homes standing as houses). */
export const STOP_LOOKS = Object.keys(LOOKS);

export function stopHouse(k: Kit, h: HomeSpec, glow: Kit, lamps: Shine[], world: W) {
  const id = h.id.replace("stop:", "");
  const look = LOOKS[id] ?? LOOKS.table;
  const sh = shapeOf(h);
  const b = bodyOf(sh);
  const s = h.sill[0] * 0.37 + h.sill[2] * 0.11;
  k.thing(`stop house ${id}`, () => {
    walls(k, b, look.wall, look.band);
    roof(k, b, look.roof, Math.max(1.2, b.most * (look.high ?? 0.75)), 10, 0.9);
    openings(k, sh, id === "exchange" || id === "candling" ? BONE : DRIFT);
    hoist(k, sh, b, id === "kettlery" || id === "steps" ? COPPER : id === "shellworks" ? "#f3eadc" : "#8a5a36");
    board(k, sh, h.name, look.board);
  });
  k.thing(`trade of ${id}`, () => look.trade(k, sh, b, glow, lamps, world, s));
  const d = sh.doors[0];
  lampAt(glow, lamps, world(d.at[0] + d.out[2] * (d.w / 2 + 0.4) + d.out[0] * 0.3, d.at[1] + 1.9, d.at[2] - d.out[0] * (d.w / 2 + 0.4) + d.out[2] * 0.3), 0.2);
}
