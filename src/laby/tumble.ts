/**
 * The play places of Tumble, as their own lines tell them: seven basins one jumps between, the sixth farther than it
 * looks; a rope maze one climbs, with a slide down from its top; and a field of nets to fall into. Each stands on the
 * floor its place has (places.ts), and leaves the way in from its door free.
 */
import { add, curve, dice, mix, TAU, type V3 } from "./base";
import { wakesAt } from "./dwell";
import { GREENS } from "./leaves";
import { blend, type Grow, type Lamps, type RGB, rgb, tone, WADED } from "./mesh";
import { BASIN_BOTTOM, BASIN_R, BASIN_RING, BASIN_WATER, BASINS, FREE, LADDER, MASTS, MAZE_PERCH, mazeRide, NET_RIM, netY, PERCH, RIDE } from "./play";
import { RIDES, trough } from "./spill-grown";
import type { Spot } from "./spots";

const PALE = rgb("#c8b48a");
const ROPE = rgb("#b99a63");
const BARK = rgb("#6e553f");
const CLEAR: RGB = [0.16, 0.5, 0.78];
const SHALLOW = rgb("#7fd0d6");
const round = (c: V3, a: number, d: number, y: number): V3 => [c[0] + Math.sin(a) * d, c[1] + y, c[2] + Math.cos(a) * d];
const knotAt = (g: Grow, p: V3, r: number, col: RGB) => g.spun(add(p, [0, -r, 0]), (v) => [r * Math.sin(v * Math.PI), v * r * 2], 7, 4, { kind: "wood", col, far: [0, 0], dim: [0, 0] });
/** A rope from one point to another, hanging a little. */
const rope = (g: Grow, a: V3, b: V3, sag: number, r = 0.045, col = ROPE) => {
  const n = 7;
  g.tube(Array.from({ length: n + 1 }, (_, i): V3 => {
    const t = i / n;
    return [mix(a[0], b[0], t), mix(a[1], b[1], t) - sag * 4 * t * (1 - t), mix(a[2], b[2], t)];
  }), r, 4, { kind: "wood", col });
};

export const basins = (g: Grow, fine: Grow, lamps: Lamps, s: Spot) => {
  const { p: c, r } = s;
  const col = rgb(s.col);
  const ring = r * BASIN_RING;
  for (const [k, [turn, high]] of BASINS.entries()) {
    const p = round(c, s.door.turn + turn, ring, 0.05);
    const own = blend(col, rgb(["#f0b54a", "#e8765a", "#b98ad0"][k % 3]), 0.18 + (k % 3) * 0.12);
    // a cap grown upside down on a stalk: thick, and its lip rolled
    g.spun(p, (v) => [v < 0.3 ? mix(0.42, 0.26, v / 0.3) : mix(0.26, BASIN_R + 0.12, ((v - 0.3) / 0.7) ** 0.6), v * high], 20, 8, { kind: "cap", col: (_, v) => blend(tone(PALE, 0.8), own, v) });
    g.tube(Array.from({ length: 21 }, (_, i) => round(p, (i / 20) * TAU, BASIN_R + 0.06, high)), 0.09, 6, { kind: "cap", col: tone(own, 1.15) }, { round: false });
    g.sheet(20, 2, (u, v) => round(p, u * TAU, BASIN_R * v, high - BASIN_WATER), { kind: "cap", sub: () => WADED, flip: true, round: true, nor: [0, 1, 0], col: (_, v) => blend(CLEAR, SHALLOW, v * v * 0.8) });
    // its bottom, for the feet of whoever has leapt in
    g.sheet(12, 1, (u, v) => round(p, u * TAU, BASIN_R * v, high - BASIN_BOTTOM), { kind: "cap", flip: true, round: true, nor: [0, 1, 0], col: SHALLOW });
  }
  // in the middle the water leaps up, plaited, out of a low bed of stones
  g.spun(add(c, [0, 0.05, 0]), (v) => [1.05 - v * 0.2, v * 0.32], 18, 2, { kind: "rock", col: tone(PALE, 0.8) });
  g.sheet(18, 1, (u, v) => round(c, u * TAU, 0.84 * v, 0.34), { kind: "cap", sub: () => WADED, flip: true, round: true, nor: [0, 1, 0], col: CLEAR });
  for (let k = 0; k < 3; k++)
    fine.tube(Array.from({ length: 14 }, (_, i) => round(c, (k / 3) * TAU + i * 0.5, 0.34 * Math.sin(Math.min(1, i / 4) * 1.5), 0.34 + i * 0.26)), (t) => 0.1 * (1 - t * 0.6), 5, { kind: "amber", col: CLEAR });
  lamps.put({ p: add(c, [0, 1.8, 0]), r: 9, col: [0.1, 0.42, 1], power: 0.5, when: wakesAt(c[1]), by: s.id, means: "water" });
};

export const maze = (g: Grow, fine: Grow, s: Spot) => {
  const { p: c, r } = s;
  const n = s.seed;
  const from = s.door.turn + FREE;
  // the slide: from a perch at the top, round behind the hall, down to the floor
  const line = mazeRide(s);
  trough(g, line, RIDES[1]);
  const perch = round(c, from - 0.16, r * 0.66, MAZE_PERCH);
  g.spun(add(perch, [0, -0.14, 0]), (v) => [v < 1 ? 0.62 : 0, Math.min(1, v * 1.5) * 0.14], 12, 3, { kind: "worn", col: PALE });
  for (const i of [6, 13, 20]) g.tube([[line[i][0], c[1], line[i][2]], [line[i][0], line[i][1] - 0.2, line[i][2]]], 0.1, 6, { kind: "wood", col: tone(BARK, 1.1) });
  g.tube([[perch[0], c[1], perch[2]], add(perch, [0, 1.5, 0])], (t) => 0.15 - t * 0.05, 7, { kind: "wood", col: BARK });
  // posts of living wood round the other half, each its own height, and ropes from each to each
  const many = 7;
  const span = TAU - FREE * 2 - RIDE - 0.3;
  const posts = Array.from({ length: many }, (_, k) => {
    const a = from + RIDE + 0.3 + (k / (many - 1)) * span;
    const high = 3.1 + dice(n + k * 3) * 1.7;
    const d = r * (0.93 - 0.06 * (k % 2));
    const [foot, head] = [round(c, a, d, 0), round(c, a + 0.05 * (k % 2 ? 1 : -1), d * 0.97, high)];
    g.tube(curve([foot, round(c, a, d * 1.02, high * 0.5), head], 0.8), (t) => 0.17 - t * 0.06, 7, { kind: "bark", col: tone(BARK, 0.9 + dice(k) * 0.25) });
    knotAt(g, head, 0.17, GREENS[k % GREENS.length]);
    return { a, high, at: (y: number): V3 => [mix(foot[0], head[0], y / high), c[1] + y, mix(foot[2], head[2], y / high)] };
  });
  const hub = (a: number, y: number) => round(c, a, r * 0.5 * (1 - (y / 3) * 0.4) + 0.04, y);
  for (const [k, p] of posts.entries()) {
    // spokes to the hall in the middle, at three heights
    for (const [j, y] of [0.9, 1.8, 2.7].entries()) if ((k + j) % 3) rope(fine, p.at(y), hub(p.a + (dice(n + k * 5 + j) - 0.5) * 0.9, Math.min(2.8, y + 0.2)), 0.12);
    const q = posts[k + 1];
    if (!q) continue;
    const hi = Math.min(p.high, q.high) - 0.25;
    if (k % 3 === 1) {
      // a gap one swings through on a knotted rope
      rope(fine, p.at(hi), q.at(hi), 0.1, 0.06);
      const m = add(p.at(hi), [(q.at(hi)[0] - p.at(hi)[0]) / 2, -0.1, (q.at(hi)[2] - p.at(hi)[2]) / 2]);
      const low: V3 = [m[0], c[1] + 0.5, m[2]];
      rope(fine, m, low, 0, 0.05);
      for (const t of [0.35, 0.65, 1]) knotAt(fine, [m[0], mix(m[1], low[1], t), m[2]], 0.11, tone(ROPE, 0.85));
      continue;
    }
    // a climbing net from post to post, knotted where its ropes cross
    const [rows, cols] = [5, 5];
    const net = (i: number, j: number): V3 => {
      const [a, b] = [p.at(0.25 + (hi - 0.25) * (j / rows)), q.at(0.25 + (hi - 0.25) * (j / rows))];
      const t = i / cols;
      const bag = 0.22 * Math.sin(t * Math.PI) * Math.sin((j / rows) * Math.PI);
      const [x, z] = [mix(a[0], b[0], t), mix(a[2], b[2], t)];
      return [x + (c[0] - x) * bag * 0.2, mix(a[1], b[1], t) - 0.1 * Math.sin(t * Math.PI), z + (c[2] - z) * bag * 0.2];
    };
    for (let j = 0; j <= rows; j++) fine.tube(Array.from({ length: cols + 1 }, (_, i) => net(i, j)), j === rows ? 0.06 : 0.035, 4, { kind: "wood", col: ROPE });
    for (let i = 1; i < cols; i++) fine.tube(Array.from({ length: rows + 1 }, (_, j) => net(i, j)), 0.035, 4, { kind: "wood", col: tone(ROPE, 0.9) });
    for (let j = 1; j < rows; j++) for (let i = 1; i < cols; i++) knotAt(fine, net(i, j), 0.06, tone(ROPE, 0.75));
  }
  // rungs up to the perch, beside the door
  const [l, m] = [round(c, from - 0.3, r * 0.6, 0), round(c, from - 0.3, r * 0.74, 0)];
  for (const f of [l, m]) rope(fine, f, add(f, [0, 3.2, 0]), 0, 0.05);
  for (let y = 0.35; y < 3.2; y += 0.38) rope(fine, add(l, [0, y, 0]), add(m, [0, y, 0]), 0.03, 0.045, tone(ROPE, 0.85));
};

export const nets = (g: Grow, fine: Grow, _lamps: Lamps, s: Spot) => {
  const { p: c, r } = s;
  const n = s.seed;
  const col = rgb(s.col);
  const under = rgb(s.under);
  const many = 9;
  const heads: V3[] = [];
  // a hoop of living posts, bowed outwards by what they hold
  for (let k = 0; k < many; k++) {
    const a = s.door.turn + ((k + 0.5) / many) * TAU;
    const line = curve([round(c, a, r * 0.86, 0), round(c, a, r * 0.98, 1.6), round(c, a, r * 0.93, 3.1)], 0.6);
    g.tube(line, (t) => 0.2 - t * 0.07, 7, { kind: "bark", col: tone(BARK, 0.9 + dice(n + k) * 0.25) });
    knotAt(g, line[line.length - 1], 0.18, GREENS[(n + k) % GREENS.length]);
    heads.push(line[line.length - 1]);
  }
  for (const [k, h] of heads.entries()) rope(g, h, heads[(k + 1) % many], 0.16, 0.08, tone(ROPE, 0.9));
  const edge = (a: number) => r * NET_RIM * (1 - 0.045 * Math.abs(Math.sin(((a - s.door.turn) * many) / 2 + Math.PI / 2)));
  // the great net, and a smaller one over it to fall from into the first
  g.sheet(36, 7, (u, v) => round(c, u * TAU, edge(u * TAU) * v, netY(v)), { kind: "net", both: true, round: true, col: tone(blend(col, ROPE, 0.35), 1.1), far: [2, 1], dim: [0, 0] });
  const up = round(c, s.door.turn + 2.4, r * 0.36, 0);
  g.sheet(24, 5, (u, v) => round(up, u * TAU, r * 0.4 * v, 4.3 + 0.75 * v ** 2), { kind: "net", both: true, round: true, col: tone(blend(under, ROPE, 0.4), 1.05), far: [2, 1], dim: [0, 0] });
  g.tube(Array.from({ length: 25 }, (_, i) => round(up, (i / 24) * TAU, r * 0.4, 5.05)), 0.09, 6, { kind: "wood", col: tone(ROPE, 0.85) }, { round: false });
  // two masts with a perch to jump from, a ladder of rope up each, and what holds the small net
  for (const [k, turn] of MASTS.entries()) {
    const a = s.door.turn + turn;
    const foot = round(c, a, r * 0.8, 0);
    const head = round(c, a, r * 0.74, 6.6);
    g.tube([foot, round(c, a, r * 0.79, 3.4), head], (t) => 0.24 - t * 0.1, 8, { kind: "bark", col: BARK });
    const deck = round(c, a, r * 0.72, PERCH);
    g.spun(add(deck, [0, -0.12, 0]), (v) => [v < 1 ? 0.75 : 0, Math.min(1, v * 1.5) * 0.12], 14, 3, { kind: "worn", col: PALE });
    const side: V3 = [Math.cos(a) * 0.24, 0, -Math.sin(a) * 0.24];
    const out = round([0, 0, 0], a, LADDER, 0);
    for (const sd of [-1, 1]) rope(fine, add(add(foot, out), [side[0] * sd, 0, side[2] * sd]), add(add(deck, out), [side[0] * sd, 0, side[2] * sd]), 0, 0.045);
    for (let y = 0.4; y < 5.2; y += 0.42) {
      const m = add([mix(foot[0], deck[0], y / 5.3), c[1] + y, mix(foot[2], deck[2], y / 5.3)], out);
      fine.tube([add(m, [-side[0], 0, -side[2]]), add(m, side)], 0.045, 4, { kind: "wood", col: tone(ROPE, 0.85) });
    }
    for (const t of [-0.7, 0.7]) rope(fine, head, round(up, a + t, r * 0.4, 5.05), 0.1, 0.05);
    // a pennant, so that one sees from the bough where to fall
    fine.sheet(6, 3, (u, v) => add(head, [Math.sin(a + 0.8) * u * 1.5, -0.1 - v * 0.5 * (1 - u) - u * 0.25, Math.cos(a + 0.8) * u * 1.5]), { kind: "silk", both: true, col: RIDES[k], sway: (u) => u * 0.35 });
  }
};
