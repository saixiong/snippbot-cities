/** The Spill, drawn from its numbers (spill.ts): the water, the lips round it, two troughs one rides in, and what grows
 *  on the banks between. Its skin is the cap's own (caps.ts), the water that runs down the slides is glim.ts's. */
import { add, dice, mix, noise, TAU, type V3 } from "./base";
import { hat } from "./caps";
import { wakesAt } from "./dwell";
import { GREENS, type Leaves } from "./leaves";
import { blend, type Grow, type Lamps, type RGB, rgb, tone, WADED } from "./mesh";
import { HOLE, LIP, type Pool, POOLS, SLIDE_HALF, slideNear, SLIDES, SPILL, spillTop, TREADS } from "./spill";

const C = SPILL;
const at = (x: number, y: number, z: number): V3 => [C.x + x, C.y + y, C.z + z];
const CLEAR: RGB = [0.16, 0.5, 0.78];
const SHALLOW = rgb("#7fd0d6");
const FOAM = rgb("#eaf7f4");
export const RIDES = ["#e8765a", "#f0b54a"].map(rgb);
const dome = (x: number, z: number) => C.dome * (1 - Math.min(1, Math.hypot(x, z) / C.r) ** 2 * 0.9);
export const spillAt = (x: number, z: number) => spillTop(x, z, dome(x, z));

/** A lip grown up round a pool, open where the water leaves it. */
const lip = (g: Grow, p: Pool, open: number | null, col: RGB) => {
  const gap = open === null ? 0 : (SLIDE_HALF + 0.25) / p.r;
  const n = 44;
  const line = Array.from({ length: n + 1 }, (_, i): V3 => {
    const a = (open ?? 0) + gap + (i / n) * (TAU - gap * 2);
    const r = p.r + 0.12 + 0.07 * Math.sin(a * 5 + p.x);
    return at(p.x + Math.sin(a) * r, p.y + LIP - 0.17, p.z + Math.cos(a) * r);
  });
  g.tube(line, (t) => 0.19 + 0.035 * Math.sin(t * 40), 7, { kind: "stalk", col: (_, v) => tone(col, 0.92 + 0.1 * Math.sin(v * 31)) });
};
/** A trough one sits in along a line: polished inside, a paler shell under it, a round rim along both sides and over
 *  both ends, bound by hoops of vine. */
export const trough = (g: Grow, line: readonly V3[], col: RGB) => {
  const n = line.length - 1;
  const side = line.map((_, i): V3 => {
    const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(n, i + 1)]];
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    return [(b[2] - a[2]) / l, 0, -(b[0] - a[0]) / l];
  });
  const pipe = (k: number, deep: number, lift: number) => (u: number, v: number): V3 => {
    const i = Math.round(v * n);
    const [p, s] = [line[i], side[i]];
    const a = Math.PI * (1 + u);
    return [p[0] - s[0] * Math.cos(a) * k, p[1] + Math.sin(a) * deep + lift, p[2] - s[2] * Math.cos(a) * k];
  };
  g.sheet(8, n, pipe(SLIDE_HALF, 0.4, 0.3), { kind: "cap", both: true, col: (u) => tone(col, 0.72 + 0.16 * Math.sin(u * Math.PI)) });
  g.sheet(8, n, pipe(SLIDE_HALF + 0.14, 0.54, 0.27), { kind: "cap", both: true, col: tone(col, 1.02) });
  for (const u of [0, 1]) g.tube(line.map((_, i) => pipe(SLIDE_HALF + 0.07, 0.4, 0.31)(u, i / n)), 0.11, 6, { kind: "cap", col: tone(col, 1.14) });
  for (const v of [0, 1]) g.tube(Array.from({ length: 11 }, (_, i) => pipe(SLIDE_HALF + 0.07, 0.47, 0.29)(i / 10, v)), 0.1, 6, { kind: "cap", col: tone(col, 1.14) });
  for (let i = 3; i < n - 2; i += 4) g.tube(Array.from({ length: 9 }, (_, k) => pipe(SLIDE_HALF + 0.2, 0.6, 0.28)(k / 8, i / n)), 0.05, 5, { kind: "wood", col: rgb("#5d7838"), far: [4, 3] });
};
export const spill = (g: Grow, fine: Grow, leaves: Leaves, lamps: Lamps, by: string) => {
  const pale = blend(rgb(C.under), rgb("#f3e2c0"), 0.5);
  for (const [i, p] of POOLS.entries()) {
    g.sheet(
      40,
      4,
      (u, v) => at(p.x + Math.sin(u * TAU) * p.r * v, p.y - 0.03, p.z + Math.cos(u * TAU) * p.r * v),
      // paler where one sees the bottom
      { kind: "cap", sub: () => WADED, flip: true, round: true, nor: [0, 1, 0], col: (_, v, q) => blend(CLEAR, SHALLOW, 0.75 * v ** 3 + 0.12 * noise(q[0] * 0.7, i, q[2] * 0.7)) },
    );
    const start = SLIDES[i]?.[0];
    const out: [number, number] = start ? [start[0] - p.x, start[2] - p.z] : [Math.sin(-1.3) * C.r - p.x, Math.cos(-1.3) * C.r - p.z];
    lip(g, p, Math.atan2(out[0], out[1]), pale);
    lamps.put({ p: at(p.x, p.y + 1.6, p.z), r: p.r * 2.1, col: [0.1, 0.42, 1], power: 0.4, when: wakesAt(C.y), by, means: "water" });
  }
  for (const [i, line] of SLIDES.entries()) {
    trough(g, line.map((p) => at(...p)), RIDES[i % RIDES.length]);
    // white where they land
    const end = line[line.length - 1];
    const q = POOLS[i + 1];
    g.sheet(18, 2, (u, v) => {
      const a = u * TAU;
      const r = v * (0.95 + 0.22 * Math.sin(a * 5 + i) + 0.12 * Math.sin(a * 11));
      const [x, z] = [mix(end[0], q.x, 0.22), mix(end[2], q.z, 0.22)];
      return at(x + Math.sin(a) * r, q.y - 0.015, z + Math.cos(a) * r);
    }, { kind: "cap", sub: () => WADED, flip: true, round: true, nor: [0, 1, 0], col: (_, v) => blend(FOAM, SHALLOW, v ** 2 * 0.8) });
  }
  // the way back up: treads worn into the bank
  for (const [i, p] of TREADS.entries()) fine.spun(at(p[0], p[1] - 0.16, p[2]), (v, a) => [(v < 1 ? 0.46 : 0) * (1 + 0.1 * Math.sin(a * 3 + i)), Math.min(1, v * 1.6) * 0.24], 10, 3, { kind: "worn", col: tone(pale, 0.86 + dice(i) * 0.16) });
  // what Barter lets go passes through the crown here
  lip(g, HOLE, null, tone(pale, 0.9));
  g.sheet(20, 3, (u, v) => {
    const [a, r] = [u * TAU, HOLE.r * (1.05 - v * 0.35)];
    return at(HOLE.x + Math.sin(a) * r, spillAt(HOLE.x, HOLE.z) + 0.14 - v * 0.1, HOLE.z + Math.cos(a) * r * 1);
  }, { kind: "bark", both: true, col: (_, v) => tone(pale, mix(0.6, 0.12, v)) });
  // three small caps to stand on in the last pool, out of the way of whoever lands
  const last = POOLS[2];
  for (const [i, [x, z, r]] of ([[-1.7, 1.3, 0.62], [-2.7, -0.7, 0.5], [-0.5, 2.7, 0.54]] as const).entries()) {
    const foot = at(last.x + x, last.y - 0.4, last.z + z);
    hat(fine, { x: foot[0], y: foot[1] + 0.52, z: foot[2], r, dome: 0.14, deep: 0.12, stalk: 0.14, col: rgb(["#e8765a", "#f0b54a", "#b98ad0"][i]), under: pale, skin: i % 3, seed: 40 + i }, 0.4);
    fine.spun(foot, (v) => [0.15, v * 0.5], 7, 1, { kind: "stalk", col: pale });
  }
  // ferns on the banks, where nobody goes
  for (let k = 0, n = 0; k < 160 && n < 26; k++) {
    const [a, d] = [dice(k * 3.1 + 5) * TAU, 4 + dice(k * 1.7 + 2) * 15];
    const [x, z] = [Math.sin(a) * d, Math.cos(a) * d];
    if (POOLS.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 1.5) || SLIDES.some((l) => slideNear(l, x, z)[0] < 2.1)) continue;
    if (TREADS.some((p) => Math.hypot(x - p[0], z - p[2]) < 1.6) || Math.hypot(x - HOLE.x, z - HOLE.z) < 2.4 || d > 19) continue;
    n++;
    leaves.put({ p: add(at(x, spillAt(x, z), z), [0, 0.15, 0]), r: 0.9 + dice(k) * 0.9, n: [0, 1, 0], up: [0, 1, 0], col: GREENS[(k * 3) % GREENS.length], form: [3, 5, 6][k % 3], seed: k * 9 + 4, sway: 0.2 });
  }
};
