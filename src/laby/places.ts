/**
 * The places everybody knows by name, drawn from the numbers in spots.ts: the eight stations of the glim, the Still
 * Heart and the Listening Bowl, what stands along the seven boughs, the nine places that make people stop, and what
 * each Great Cap is for. Each has an outline of its own and one thing found nowhere else.
 */
import { add, clamp, curve, dice, lerp, mix, mul, noise, polar, smooth, sub, TAU, turnOf, unit, type V3 } from "./base";
import { FLOAT, JETTY, LAKE, LAKE_R, SEAT, STOOLS } from "./angler";
import { hat } from "./caps";
import { AMBER, door, knot, rail, wakesAt } from "./dwell";
import { glimColour } from "./flow";
import { GREENS, type Leaves } from "./leaves";
import { blend, type Grow, type Lamps, type RGB, rgb, tone } from "./mesh";
import { bed, GREAT_CAPS, girth, HOLLOWS, trunkAt } from "./plan";
import { bathsOn } from "./net";
import { bracket, BRACKETS } from "./tree";
import { spill } from "./spill-grown";
import { SPOTS, type Spot } from "./spots";
import { basins, maze, nets } from "./tumble";

const BARK = rgb("#6e553f");
const PALE = rgb("#c8b48a");
const SILK = rgb("#efe6d0");
const CANE = rgb("#b79a55");
const WATER: RGB = [0.16, 0.5, 0.78];
/** the whole number in the tag of a place's points: homes use 1 to ~1200 */
export const PLACE_WHO = 3000;

/** A body turned round its middle: `prof(v)` gives radius and height from 0 to 1 up. */
const body = (g: Grow, c: V3, prof: (v: number, a: number) => [number, number], col: RGB | ((u: number, v: number) => RGB), kind: "bark" | "skin" | "cap" | "stalk" | "wood" | "silk" | "petal" = "skin", steps = 12, sides = 32) =>
  g.spun(c, prof, sides, steps, { kind, col: typeof col === "function" ? (u, v) => col(u, v) : col });
/** The open end of a hollow limb or pipe: a rolled lip round its last point and a dark throat going in. */
const mouth = (g: Grow, line: readonly V3[], r: number, col: RGB) => {
  const tip = line[line.length - 1];
  const d = unit(sub(tip, line[line.length - 2]));
  const s1 = unit(Math.abs(d[1]) < 0.9 ? [d[2], 0, -d[0]] : [1, 0, 0]);
  const s2: V3 = [d[1] * s1[2] - d[2] * s1[1], d[2] * s1[0] - d[0] * s1[2], d[0] * s1[1] - d[1] * s1[0]];
  const ring = (rr: number, back: number): V3[] =>
    Array.from({ length: 19 }, (_, k): V3 => {
      const q = (k / 18) * TAU;
      return add(add(tip, mul(d, -back)), add(mul(s1, Math.cos(q) * rr), mul(s2, Math.sin(q) * rr)));
    });
  g.tube(ring(r + 0.05, 0), 0.13, 6, { kind: "bark", col }, { round: false });
  const throat = [ring(r, 0), ring(r * 0.8, 0.5), ring(r * 0.4, 1.1)];
  g.sheet(18, 2, (u, v) => throat[Math.round(v * 2)][Math.round(u * 18)], { kind: "bark", both: true, col: tone(col, 0.12) });
};
/** A ring of knotholes round a body at a height. */
const windows = (g: Grow, fine: Grow, c: V3, r: (a: number) => number, y: number, n: number, seed: number, from = 0, to = TAU) => {
  for (let k = 0; k < n; k++) {
    const a = mix(from, to, (k + 0.5) / n);
    knot(g, fine, [c[0] + Math.sin(a) * r(a), c[1] + y, c[2] + Math.cos(a) * r(a)], [Math.sin(a), 0, Math.cos(a)], 0.34 + dice(seed + k) * 0.18, 0.46 + dice(seed + k + 1) * 0.2, seed + k);
  }
};
/** A roof of layered leaves, like the scales of a cone. */
const leafRoof = (g: Grow, c: V3, r: number, high: number, col: RGB, seed: number, layers = 3) => {
  for (let j = 0; j < layers; j++) {
    const rr = r * (1.12 - j * 0.28);
    // real leaves, many and overlapping: each pointed at both ends, with a paler midrib, its tip drooping over the
    // rim; never a few big flat scales (#24)
    const many = 16 + j * 4;
    for (let k = 0; k < many; k++) {
      const a = (k / many) * TAU + j * 0.4 + seed + (dice(seed + k * 3) - 0.5) * 0.12;
      const base = tone(col, 0.8 + j * 0.1 + dice(seed + k) * 0.15);
      g.sheet(4, 6, (u, v) => {
        const wide = Math.sin(Math.PI * (0.06 + 0.9 * v)) ** 0.75;
        const q = a + (u - 0.5) * (TAU / many) * 1.9 * wide * (1 - v * 0.5);
        const d = rr * (1 - v * 0.95) + (1 - v) * 0.25;
        const cup = 0.12 * Math.cos((u - 0.5) * Math.PI) * wide;
        return [c[0] + Math.sin(q) * d, c[1] + j * high * 0.3 + v * high * 0.55 - (1 - v) ** 2 * 0.7 + cup, c[2] + Math.cos(q) * d];
      }, { kind: "leaf", both: true, col: (u) => blend(base, tone(base, 1.3), 1 - smooth(0.02, 0.09, Math.abs(u - 0.5))), far: [3, 3], dim: [0, 0] });
    }
  }
};
/** What a place on a bough or a limb stands on: a great shelf of fungus grown out of the wood behind it. */
const shelfUnder = (g: Grow, c: V3, r: number, back: number, seed: number) => {
  const [col, under] = BRACKETS[seed % BRACKETS.length];
  bracket(g, add(c, [0, -0.2, 0]), back + Math.PI, r * 1.15, rgb(col), rgb(under), seed);
  bracket(g, add(c, [Math.sin(back + Math.PI) * r * 0.3, -1.9, Math.cos(back + Math.PI) * r * 0.3]), back + Math.PI, r * 0.8, rgb(under), rgb(col), seed + 1);
};
const lamp = (g: Grow, lamps: Lamps, p: V3, col: RGB, by: string, means: "company" | "glim" | "water" | "path", r = 8, power = 0.8) => {
  g.spun(add(p, [0, -0.3, 0]), (v, a) => [0.36 * Math.sin((0.15 + v * 0.85) * 2.6) * (1 + 0.15 * Math.cos(a * 5)), v * 0.6], 6, 2, { kind: "glow", col });
  lamps.put({ p, r, col, power, when: wakesAt(p[1]), by, means });
};
const pool = (g: Grow, c: V3, r: number, deep = 0.6) => {
  g.spun(add(c, [0, -deep, 0]), (v) => [r * (0.6 + 0.4 * Math.sin((v * Math.PI) / 2)), v * deep], 18, 2, { kind: "rock", col: tone(PALE, 0.7) });
  g.sheet(16, 1, (u, v) => [c[0] + Math.sin(u * TAU) * r * v * 0.96, c[1] - 0.1, c[2] + Math.cos(u * TAU) * r * v * 0.96], { kind: "cap", flip: true, round: true, col: WATER, nor: [0, 1, 0] });
};
const away = (s: Spot) => s.door.turn + Math.PI;
/**
 * A place's floor, grown and not laid: the wood of what bears it spread flat, worn pale only where feet go, mossed and
 * ragged at its edge, the edge rolled down into a thick rim with roots running down from it. Never a plate.
 */
const grownFloor = (g: Grow, c: V3, r: number, seed: number, y = 0) => {
  const R = (a: number) => r * (1 + 0.07 * Math.sin(a * 3 + seed) + 0.04 * Math.sin(a * 7 + seed * 2));
  const WORN_WOOD = rgb("#9a7d5a");
  const MOSS = rgb("#4f6a32");
  g.sheet(48, 4, (u, v) => {
    const a = u * TAU;
    return [c[0] + Math.sin(a) * R(a) * v, c[1] + y + 0.02 * (1 - v), c[2] + Math.cos(a) * R(a) * v];
  }, {
    kind: "bark",
    flip: true,
    round: true,
    nor: [0, 1, 0],
    col: (_, v, p) => blend(tone(WORN_WOOD, 0.85 + noise(p[0] * 0.4, 1, p[2] * 0.4) * 0.15), MOSS, smooth(0.45, 0.95, v + noise(p[0] * 0.25, 2, p[2] * 0.25) * 0.35)),
  });
  // the rim: rolled down and in, thick, its moss hanging over
  g.sheet(48, 3, (u, v) => {
    const a = u * TAU;
    const k = Math.sin((v * Math.PI) / 2);
    const d = R(a) * (1 + 0.04 * Math.sin(v * Math.PI)) - k * 0.6;
    return [c[0] + Math.sin(a) * d, c[1] + y - k * 1.3 - v * v * 0.3, c[2] + Math.cos(a) * d];
  }, { kind: "bark", round: true, col: (_, v) => blend(MOSS, tone(BARK, 0.8), smooth(0.2, 0.9, v)) });
  // roots from under the rim, down and in
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU + seed;
    const top: V3 = [c[0] + Math.sin(a) * R(a) * 0.9, c[1] + y - 1.2, c[2] + Math.cos(a) * R(a) * 0.9];
    const end: V3 = [c[0] + Math.sin(a + 0.3) * R(a) * 0.35, c[1] + y - 3.2 - (k % 3), c[2] + Math.cos(a + 0.3) * R(a) * 0.35];
    g.tube(curve([top, add(lerp(top, end, 0.5), [0, -0.4, 0]), end], 1), (t) => 0.5 * (1 - t * 0.8), 5, { kind: "bark", col: tone(BARK, 0.85) });
  }
};

// ── the stations ────────────────────────────────────────────────────
const station = (g: Grow, fine: Grow, leaves: Leaves, lamps: Lamps, s: Spot) => {
  const c = s.p;
  const t = turnOf(c);
  const col = rgb(s.col);
  const under = rgb(s.under);
  const r = s.r;
  // A limb of its own from the trunk carries its floor, and a shelf of the Tree's wood lies under that.
  const root = polar(t, girth(c[1] - 6, t) - 3, c[1] - 8);
  const mid = polar(t, girth(c[1], t) + 13.4 + r * 0.4, c[1] - 3);
  g.tube(curve([root, lerp(root, mid, 0.5), mid], 3), (u) => mix(4.6, 2.4, u), 12, { kind: "bark", col: BARK });
  grownFloor(g, c, r, s.seed, -0.05);
  g.spun(add(c, [0, -2.4, 0]), (v) => [r * (0.25 + 0.75 * Math.sin((v * Math.PI) / 2)), v * 2.35], 26, 3, { kind: "bark", col: (_, v) => tone(BARK, 0.6 + v * 0.3) });
  rail(fine, c, () => r * 0.97, away(s) - 2.4, away(s) + 2.4, tone(CANE, 0.8));
  const glim = glimColour(0.6);
  const n = s.seed;
  if (s.shape === "choir") {
    // seven hollow limbs that sing the hours, over pods that breathe them
    for (let k = 0; k < 7; k++) {
      const a = away(s) + (k - 3) * 0.42;
      const f: V3 = [c[0] + Math.sin(a) * r * 0.55, c[1], c[2] + Math.cos(a) * r * 0.55];
      const tall = 7 + Math.abs(k - 3) * -1.2 + 5;
      const pipe = curve([f, add(f, [Math.sin(a) * 1.5, tall * 0.6, Math.cos(a) * 1.5]), add(f, [Math.sin(a) * 3.5, tall, Math.cos(a) * 3.5])], 1);
      g.tube(pipe, (u) => 0.9 - u * 0.2, 9, { kind: "bark", col: tone(col, 0.85) });
      // an open, singing mouth with a rolled lip and a dark throat, and a foot that spreads into the floor (#30): never a
      // pipe sliced off on the bias
      mouth(g, pipe, 0.7, tone(col, 0.95));
      g.spun(add(f, [0, -0.1, 0]), (v) => [mix(1.55, 0.92, smooth(0, 1, v)), v * 0.8], 14, 3, { kind: "bark", col: tone(col, 0.75) });
      body(g, add(f, [0, 0.1, 0]), (v) => [1.4 * Math.sin(v * Math.PI) ** 0.6, v * 1.8], tone(under, 0.9), "skin", 5, 10);
      knot(g, fine, add(f, [Math.sin(a) * 0.9, tall * 0.5, Math.cos(a) * 0.9]), [Math.sin(a), 0, Math.cos(a)], 0.3, 0.5, n + k);
    }
  } else if (s.shape === "laddering") {
    // an arch of living wood over the edge, and four baskets on vines, two up and two down
    const a = away(s);
    const out = (d: number, y: number): V3 => [c[0] + Math.sin(a) * d, c[1] + y, c[2] + Math.cos(a) * d];
    const side: V3 = [Math.cos(a), 0, -Math.sin(a)];
    for (const sd of [-1, 1]) g.tube(curve([add(out(r * 0.4, 0), mul(side, sd * r * 0.7)), add(out(r * 0.9, 12), mul(side, sd * r * 0.5)), add(out(r * 1.15, 16), mul(side, sd * 0.6))], 1.5), (u) => 1.3 - u * 0.5, 9, { kind: "bark", col: BARK });
    for (let k = 0; k < 4; k++) {
      const x = (k - 1.5) * 1.8;
      const y = [3, -6, 9, -12][k];
      const top = add(out(r * 1.15, 15.6), mul(side, x * 0.3));
      const b = add(out(r * 1.15, y), mul(side, x));
      fine.tube([top, b], 0.12, 4, { kind: "wood", col: GREENS[2] });
      body(g, b, (v, q) => [1.3 * Math.sin(0.4 + v * 2.2) * (1 + 0.06 * Math.cos(q * 9)), v * 1.6 - 1.6], tone(CANE, 0.9), "wood", 4, 12);
    }
  } else if (s.shape === "kitchen") {
    // a hall like an open flower, with a hundred hands of chimneys
    body(g, c, (v, q) => [r * (0.55 + 0.32 * Math.sin(v * 2.4)) * (1 + 0.05 * Math.sin(q * 8)), v * 6], (_, v) => blend(tone(col, 0.8), under, v * 0.4), "skin", 6, 28);
    windows(g, fine, c, () => r * 0.84, 2.6, 9, n);
    // The chimneys grow out of the hall's upper wall like the fingers of hands spread from a palm: each swells out of
    // the hall's own skin, leans outwards, turns up and opens in a flared, sooty mouth. Never posts with sawn tops
    // stood in the roof (#28).
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU + dice(n + k) * 0.3;
      if (Math.abs(((a - s.door.turn + Math.PI * 3) % TAU) - Math.PI) < 0.4) continue;
      const out = (d: number, y: number): V3 => [c[0] + Math.sin(a) * d, c[1] + y, c[2] + Math.cos(a) * d];
      const tall = 3 + dice(k + 1) * 3.5;
      const w0 = r * 0.8;
      const line = curve([out(w0 - 0.6, 4.3), out(w0 + 1.2, 5.6), out(w0 + 2.6, 7.4 + tall * 0.4), out(w0 + 3.1, 8 + tall)], 0.4);
      g.tube(line, (u) => mix(1.35, 0.5, smooth(0, 0.45, u)) + 0.08 * smooth(0.8, 1, u), 10, {
        kind: "skin",
        col: (_, v) => blend(blend(tone(col, 0.85), under, v * 0.3), tone(BARK, 0.3), smooth(0.75, 1, v) * 0.7),
      });
      const top = line[line.length - 1];
      g.spun(add(top, [0, -0.1, 0]), (v) => {
        // up the dark throat, out over a flared lip like a trumpet flower's, and a little way down its outside
        const w = v * Math.PI * 1.3;
        const up = Math.min(w, Math.PI / 2);
        return [0.36 + 0.62 * (1 - Math.cos(up)) + (w > Math.PI / 2 ? 0.1 * Math.sin(w - Math.PI / 2) : 0), w <= Math.PI / 2 ? -0.7 + Math.sin(up) * 1.15 : 0.45 - (w - Math.PI / 2) * 0.16];
      }, 12, 6, { kind: "skin", both: true, col: (_, v) => blend(tone(BARK, 0.12), blend(tone(col, 0.8), tone(BARK, 0.4), 0.5), smooth(0.25, 0.7, v)) });
    }
    hat(g, { x: c[0], y: c[1] + 6.2, z: c[2], r: r * 0.7, dome: 1.6, deep: 0.6, stalk: 1, col: tone(col, 1.05), under, skin: 3, seed: n }, 0.6);
  } else if (s.shape === "looms") {
    // frames that breathe under a roof of leaves, silk drawn between them
    for (let k = 0; k < 5; k++) {
      const a = away(s) + (k - 2) * 0.55;
      const f: V3 = [c[0] + Math.sin(a) * r * 0.55, c[1], c[2] + Math.cos(a) * r * 0.55];
      const side: V3 = [Math.cos(a) * 1.8, 0, -Math.sin(a) * 1.8];
      for (const sd of [-1, 1]) g.tube([add(f, mul(side, sd)), add(f, add(mul(side, sd), [0, 5, 0]))], 0.25, 6, { kind: "wood", col: CANE });
      fine.sheet(6, 6, (u, v) => add(add(f, mul(side, u * 2 - 1)), [0, 0.6 + v * 4, Math.sin(v * 3 + u) * 0.15]), { kind: "silk", both: true, col: blend(SILK, col, (k % 3) * 0.3), sway: () => 0.02 });
    }
    leafRoof(g, add(c, [0, 6, 0]), r * 0.95, 4, GREENS[3], n);
  } else if (s.shape === "laugh") {
    // the pump house: bladder pods that push water up to the mouth of the slide, and the slide's first turn
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU + 0.4;
      body(g, [c[0] + Math.sin(a) * r * 0.45, c[1], c[2] + Math.cos(a) * r * 0.45], (v, q) => [2 * Math.sin(v * Math.PI) ** 0.7 * (1 + 0.08 * Math.cos(q * 6)), v * 4.5], tone(col, 0.9 + k * 0.05), "skin", 6, 14);
    }
    body(g, add(c, [0, 0, 0]), (v) => [1.6 - v * 0.5, v * 11], tone(BARK, 0.9), "bark", 6, 12);
    const a0 = away(s);
    const sl = Array.from({ length: 40 }, (_, i) => {
      const a = a0 + (i / 39) * TAU * 0.9;
      const d = r * 0.9 + i * 0.12;
      return [c[0] + Math.sin(a) * d, c[1] + 10.5 - i * 0.34, c[2] + Math.cos(a) * d] as V3;
    });
    g.sheet(5, sl.length - 1, (u, v) => {
      const i = Math.round(v * (sl.length - 1));
      const p = sl[i];
      const o = unit([p[0] - c[0], 0, p[2] - c[2]]);
      const w = Math.PI + u * Math.PI;
      return add(p, add(mul(o, -Math.cos(w) * 1.3), [0, Math.sin(w) * 0.9, 0]));
    }, { kind: "cap", both: true, col: tone(col, 1.05) });
  } else if (s.shape === "stage") {
    // a shell of a theatre, open to the seats, and the scenery growing on it
    const a = away(s);
    g.sheet(18, 8, (u, v) => {
      const q = a + Math.PI + (u - 0.5) * 2.6;
      const d = r * (0.9 - v * 0.35);
      return [c[0] + Math.sin(q) * d, c[1] + Math.sin(v * Math.PI * 0.55) * 11, c[2] + Math.cos(q) * d];
    }, { kind: "cap", both: true, col: (u, v) => blend(tone(col, 0.9), under, (Math.round(u * 18) % 2) * 0.3 + v * 0.2) });
    for (let k = 0; k < 4; k++)
      g.sheet(20, 1, (u, v) => {
        const q = a + (u - 0.5) * 2.4;
        const d = r * (0.25 + k * 0.17 + v * 0.1);
        return [c[0] + Math.sin(q) * d, c[1] + k * 0.45 + 0.45, c[2] + Math.cos(q) * d];
      }, { kind: "worn", flip: true, col: tone(PALE, 0.8) });
    for (let k = 0; k < 5; k++) leaves.puff([c[0] + Math.sin(a + Math.PI + (k - 2) * 0.5) * r * 0.6, c[1] + 2 + dice(n + k) * 2, c[2] + Math.cos(a + Math.PI + (k - 2) * 0.5) * r * 0.6], 1.8, 10, GREENS[(k * 3) % GREENS.length], 5, n * 40 + k, { size: 1.6 });
  } else if (s.shape === "steeps") {
    // seven round pools, each a step below the last, round the edge
    for (let k = 0; k < 7; k++) {
      const a = away(s) + (k - 3) * 0.6;
      const d = r * (0.3 + (k % 2) * 0.32);
      const p: V3 = [c[0] + Math.sin(a) * d, c[1] + 2.6 - k * 0.55, c[2] + Math.cos(a) * d];
      g.spun(add(p, [0, -2.6 + k * 0.55, 0]), (v) => [2.4 + v * 0.3, v * (2.65 - k * 0.55)], 16, 2, { kind: "cap", col: tone(col, 0.85 + k * 0.03) });
      pool(g, p, 2.3, 0.5);
    }
  } else if (s.shape === "seedhouse") {
    // a tall seedpod, drawers all round it in rows
    body(g, c, (v, q) => [r * 0.6 * Math.sin(0.25 + v * 2.6) ** 0.8 * (1 + 0.06 * Math.cos(q * 10)), v * 15], (u, v) => blend(tone(col, 0.85), under, ((Math.round(u * 20) + Math.round(v * 12)) % 2) * 0.25), "skin", 12, 24);
    for (let j = 0; j < 4; j++) windows(g, fine, c, () => r * 0.6 * Math.sin(0.25 + ((j * 3 + 2) / 15) * 2.6) ** 0.8 + 0.05, j * 3 + 2, 8, n + j * 10);
  }
  // the rooms among them have a door that looks to the coil; the rest are open floors
  const skin = s.shape === "kitchen" ? r * 0.84 : s.shape === "seedhouse" ? r * 0.6 * Math.sin(0.25 + 0.05 * 2.6) ** 0.8 + 0.3 : 0;
  if (skin) door(g, fine, lamps, [c[0] + Math.sin(s.door.turn) * skin, c[1], c[2] + Math.cos(s.door.turn) * skin], s.door.turn, "bole", n, 1.25);
  lamp(g, lamps, add(c, [Math.sin(away(s)) * r * 0.9, 1.6, Math.cos(away(s)) * r * 0.9]), glim, s.id, "glim", 14, 1.1);
};

// ── the Still Heart and the Listening Bowl ───────────────────────────
const heart = (g: Grow, fine: Grow, _leaves: Leaves, lamps: Lamps, s: Spot) => {
  const h = HOLLOWS[0];
  const y = s.p[1];
  // A round plaza inside the trunk: its floor, a ring of worn seats, and the far wall with the Door That Grew. The floor
  // runs from the front in, so it faces up as it is, and the wall faces the front. It lies a step above the way: over the
  // kerb that an open building is cut from (rooms/index.ts), so it goes with the rest when the hall inside is shown.
  const back = 10;
  const step = y + 0.4;
  g.sheet(28, 3, (u, v) => {
    const a = (u - 0.5) * h.w * 2.4;
    const rr = trunkAt(a, y) + 0.5 - v * (h.deep + back * v);
    return [Math.sin(a) * rr, step, Math.cos(a) * rr];
  }, { kind: "worn", col: tone(PALE, 0.85) });
  const far = trunkAt(0, y) - h.deep - back;
  // the walls of the hollow, ribbed like the inside of a seed
  g.sheet(24, 8, (u, v) => {
    const a = (u - 0.5) * h.w * 2.2;
    const rr = mix(trunkAt(a, y) - h.deep * 0.4, far, Math.abs(u - 0.5) < 0.42 ? 1 - Math.abs(u - 0.5) * 0.4 : 0.7);
    return [Math.sin(a) * rr, y + v * h.h * 1.6, Math.cos(a) * rr];
  }, { kind: "bark", col: (u) => tone(BARK, 0.55 + (Math.round(u * 24) % 2) * 0.1) });
  // the Door That Grew: no handle, warm, a finger wider every year
  const d: V3 = [0, step, far + 0.4];
  door(g, fine, lamps, d, 0, "bole", s.seed, 2.4);
  for (let k = 0; k < 7; k++) {
    const a = (k / 6 - 0.5) * h.w * 1.6;
    g.tube([polar(a, far + 3 + Math.abs(k - 3) * 0.6, step + 0.45), polar(a + 0.02, far + 3.2 + Math.abs(k - 3) * 0.6, step + 0.45)], 0.45, 6, { kind: "wood", col: tone(PALE, 0.75) });
  }
  lamps.put({ p: [0, y + 6, far + 6], r: 18, col: glimColour(0.3), power: 0.7, when: wakesAt(y), by: s.id, means: "glim" });
};
const bowl = (g: Grow, _fine: Grow, _leaves: Leaves, _lamps: Lamps, s: Spot) => {
  const c = s.p;
  const t = turnOf(c);
  // the basin is drawn with the glim (flow.ts); here its petals and the bracket of the Tree that holds it
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * TAU;
    g.sheet(5, 4, (u, v) => {
      const q = a + (u - 0.5) * 0.9 * (1 - v * 0.5);
      const d = s.r * (0.95 + v * 0.45);
      return [c[0] + Math.sin(q) * d, c[1] - 1.4 + v * 3.6 + Math.cos((u - 0.5) * 3) * 0.3, c[2] + Math.cos(q) * d];
    }, { kind: "petal", both: true, col: blend(rgb("#f6e6b4"), rgb("#e8a85a"), k / 9) });
  }
  g.spun(add(c, [0, -6, 0]), (v) => [s.r * (0.3 + 0.7 * v ** 2), v * 4.6], 22, 4, { kind: "bark", col: BARK });
  g.tube(curve([polar(t, girth(c[1] - 12, t) - 2, c[1] - 14), polar(t, girth(c[1] - 6, t) + 6, c[1] - 7), add(c, [0, -5.5, 0])], 2), (u) => 3.4 - u, 10, { kind: "bark", col: BARK });
};

// ── along the boughs ────────────────────────────────────────────────
const venue = (g: Grow, fine: Grow, _leaves: Leaves, lamps: Lamps, s: Spot) => {
  const c = s.p;
  const col = rgb(s.col);
  const under = rgb(s.under);
  const r = s.r;
  const n = s.seed;
  shelfUnder(g, c, r, s.door.turn, n);
  grownFloor(g, c, r, n, 0.05);
  const lit = AMBER[n % AMBER.length];
  if (s.play === "basins" || s.play === "nets") {
    (s.play === "basins" ? basins : nets)(g, fine, lamps, s);
    if (s.play === "basins") door(g, fine, lamps, s.door.p, s.door.turn, "reed", n, 0.9);
    else lamp(g, lamps, add(c, [0, 6.4, 0]), lit, s.id, "company", 10, 0.7);
    return;
  }
  if (s.shape === "fountain") {
    pool(g, add(c, [0, 0.7, 0]), r * 0.8, 0.7);
    g.spun(add(c, [0, 0.1, 0]), (v) => [r * 0.85 + v * 0.15, v * 0.75], 22, 1, { kind: "rock", col: tone(PALE, 0.75) });
    // jets that plait, as tall stalks of glass-leaved creeper
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU + n;
      fine.tube(Array.from({ length: 12 }, (_, i) => [c[0] + Math.sin(a + i * 0.5) * 0.5, c[1] + 0.7 + i * 0.35, c[2] + Math.cos(a + i * 0.5) * 0.5] as V3), 0.12, 5, { kind: "amber", col: WATER });
    }
    lamps.put({ p: add(c, [0, 1.6, 0]), r: 9, col: [0.1, 0.42, 1], power: 0.5, when: wakesAt(c[1]), by: s.id, means: "water" });
    return door(g, fine, lamps, s.door.p, s.door.turn, "reed", n, 0.9);
  }
  if (s.shape === "drum") {
    // a floor of drumskin leaf stretched on a hoop of living wood
    g.spun(c, (v, a) => [r * 0.92 * (1 + 0.03 * Math.sin(a * 9)), 0.4 + v * 0.8], 26, 1, { kind: "wood", col: tone(BARK, 0.9) });
    g.sheet(26, 3, (u, v) => [c[0] + Math.sin(u * TAU) * r * 0.9 * v, c[1] + 1.15 - v * v * 0.25, c[2] + Math.cos(u * TAU) * r * 0.9 * v], { kind: "petal", flip: true, round: true, col: (_, v) => blend(col, under, v * 0.5) });
    rail(fine, c, () => r * 0.95, 0, TAU, tone(CANE, 0.8), 1.8);
    lamp(g, lamps, add(c, [0, 4, 0]), lit, s.id, "company", 10, 0.7);
    return;
  }
  // everything else is a room: its walls in the shape of its kind
  const roomBody: Record<string, (v: number, a: number) => [number, number]> = {
    cup: (v) => [r * (0.55 + 0.4 * v ** 1.6), v * 4.2],
    gourd: (v) => [r * 0.85 * Math.sin(0.35 + v * 2.5) ** 0.7, v * 6.4],
    shutter: (v, a) => [r * 0.8 * Math.sin(0.3 + v * 2.6) * (1 + 0.1 * Math.abs(Math.sin(a * 3))), v * 5.4],
    shell: (v, a) => [r * 0.9 * (1 - v * 0.8) * (1 + 0.08 * Math.cos(a * 11)), Math.sin(v * Math.PI * 0.5) * 6],
    vats: (v) => [r * 0.78, v * 3.2],
    swing: (v) => [r * 0.5 * (1 - v * 0.4), v * 3],
    guest: (v, a) => [r * 0.82 * (1 - 0.2 * v * v) * (1 + 0.04 * Math.sin(a * 6)), v * 5.8],
    trumpet: (v) => [r * (0.3 + 0.65 * v ** 3), v * 7],
  };
  const prof = roomBody[s.shape] ?? roomBody.guest;
  body(g, c, prof, (u, v) => blend(tone(col, 0.8 + v * 0.2), under, s.shape === "gourd" ? (Math.round(u * 10) % 2) * 0.35 : 0.1), s.shape === "shutter" ? "skin" : s.shape === "shell" ? "cap" : "skin", 8, 22);
  const top = prof(1, 0)[1];
  const at = (v: number) => (a: number) => prof(v, a)[0] + 0.05;
  if (s.shape !== "vats" && s.shape !== "swing") windows(g, fine, c, at(0.45), top * 0.45, 4 + (n % 3), n, s.door.turn + 0.8, s.door.turn + TAU - 0.8);
  if (s.shape === "cup") {
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU + n;
      g.sheet(4, 4, (u, v) => {
        const q = a + (u - 0.5) * 0.85;
        const d = r * (0.92 + v * 0.5);
        return [c[0] + Math.sin(q) * d, c[1] + 3.6 + v * 2.2, c[2] + Math.cos(q) * d];
      }, { kind: "petal", both: true, col: blend(col, rgb("#fff0d8"), v8(k)) });
    }
  } else if (s.shape === "gourd") {
    g.tube(curve([add(c, [0, top - 0.3, 0]), add(c, [0.6, top + 1.4, 0.3]), add(c, [1.6, top + 2, 0.5])], 0.6), (u) => 0.4 - u * 0.25, 6, { kind: "bark", col: GREENS[2] });
  } else if (s.shape === "shutter") {
    // The seedpod opens like shutters: two leaves of its husk propped up on their hinges, each pointed, bulging, ribbed
    // and with a thick rolled edge. Not flat cards (#24).
    for (const sd of [-1, 1]) {
      const a = s.door.turn + sd * 0.9;
      const leaf = (u: number, v: number, lift = 0): V3 => {
        const half = Math.sin(Math.PI * (0.12 + 0.88 * v)) ** 0.7 * (1 - 0.25 * v);
        const q = a + (u - 0.5) * 1.05 * half;
        const d = r * 0.82 + v * 1.6 + 0.4 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v) + lift;
        return [c[0] + Math.sin(q) * d, c[1] + 2.3 + v * 2.7, c[2] + Math.cos(q) * d];
      };
      g.sheet(10, 9, (u, v) => leaf(u, v), {
        kind: "skin",
        both: true,
        col: (u, v) => blend(tone(col, 0.88 - v * 0.1), under, (1 - smooth(0, 0.08, Math.abs(((u * 7) % 1) - 0.5))) * 0.3 * Math.sin(Math.PI * v)),
      });
      const edge = [...Array.from({ length: 10 }, (_, k) => leaf(0, k / 9)), ...Array.from({ length: 10 }, (_, k) => leaf(1, 1 - k / 9))];
      g.tube(edge, 0.09, 5, { kind: "skin", col: tone(col, 0.72) });
      g.tube(Array.from({ length: 6 }, (_, k) => leaf(k / 5, 0, -0.05)), 0.16, 6, { kind: "bark", col: tone(BARK, 0.8) });
    }
  } else if (s.shape === "vats") {
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * TAU + n;
      const p: V3 = [c[0] + Math.sin(a) * r * 0.5, c[1], c[2] + Math.cos(a) * r * 0.5];
      g.spun(p, (v) => [1.1 + v * 0.2, v * 1.8], 12, 2, { kind: "wood", col: tone(CANE, 0.85) });
      g.sheet(10, 1, (u, v) => [p[0] + Math.sin(u * TAU) * 1.1 * v, p[1] + 1.65, p[2] + Math.cos(u * TAU) * 1.1 * v], { kind: "cap", flip: true, round: true, col: blend(col, rgb("#203060"), k * 0.15), nor: [0, 1, 0] });
    }
    leafRoof(g, add(c, [0, 4.5, 0]), r * 0.85, 2.6, GREENS[5], n, 2);
  } else if (s.play === "maze") {
    maze(g, fine, s);
  } else if (s.shape === "swing") {
    const a = away(s);
    const arm = curve([add(c, [0, 3, 0]), add(c, [Math.sin(a) * r, 7, Math.cos(a) * r]), add(c, [Math.sin(a) * r * 1.8, 8, Math.cos(a) * r * 1.8])], 1.2);
    g.tube(arm, (u) => 0.9 - u * 0.5, 8, { kind: "bark", col: BARK });
    for (let k = 0; k < 3; k++) {
      const top2 = arm[Math.floor(arm.length * (0.55 + k * 0.2))];
      if (!top2) continue;
      fine.tube([top2, add(top2, [0, -6, 0])], 0.06, 3, { kind: "wood", col: GREENS[2] });
      g.sheet(2, 1, (u, v) => add(top2, [(u - 0.5) * 1.2, -6, (v - 0.5) * 0.5]), { kind: "wood", both: true, col: CANE });
    }
  } else if (s.shape === "trumpet") {
    // instruments still growing on the branch: trumpet flowers turned to the bough
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU + n;
      const p: V3 = [c[0] + Math.sin(a) * r * 0.6, c[1] + 4 + k, c[2] + Math.cos(a) * r * 0.6];
      g.tube(Array.from({ length: 6 }, (_, i) => add(p, [Math.sin(a) * i * 0.6, i * 0.4, Math.cos(a) * i * 0.6])), (u) => 0.25 + u ** 3 * 1.4, 10, { kind: "petal", col: blend(col, rgb("#fff2c0"), 0.3) });
    }
  }
  if (s.shape !== "cup" && s.shape !== "trumpet" && s.shape !== "vats") {
    if (s.shape === "shell") void 0;
    else leafRoof(g, add(c, [0, top - 0.4, 0]), at(1)(0) + 1.2, 3.4, [GREENS[1], GREENS[3], GREENS[6]][n % 3], n);
  }
  door(g, fine, lamps, s.door.p, s.door.turn, s.shape === "guest" ? "skein" : "cap", n);
  lamp(g, lamps, add(c, [Math.sin(s.door.turn) * (r + 0.6), 2.8, Math.cos(s.door.turn) * (r + 0.6)]), lit, s.id, "company", 9, 0.75);
};
const v8 = (k: number) => (k % 2) * 0.4;

// ── the nine ────────────────────────────────────────────────────────
const nine = (g: Grow, fine: Grow, leaves: Leaves, lamps: Lamps, s: Spot) => {
  const c = s.p;
  const col = rgb(s.col);
  const under = rgb(s.under);
  const r = s.r;
  const n = s.seed;
  // stilt roots down to the bed, from under the floor
  for (const h of s.held)
    if (h.by === "stilt-roots") g.tube(curve([add(lerp(c, h.at, 0.25), [0, 0.6 - (c[1] - h.at[1]) * 0.25, 0]), lerp(c, h.at, 0.7), h.at], 1.4), (u) => 1.4 - u * 0.4, 8, { kind: "bark", col: BARK });
  if (s.shape !== "upside" && s.shape !== "stair") grownFloor(g, c, r, n);
  const lit = AMBER[n % AMBER.length];
  if (s.shape === "wrong") {
    // an inn of rooms that lean on each other, every door a little wrong
    for (let k = 0; k < 5; k++) {
      const a = k * 1.9 + n;
      const p: V3 = [c[0] + Math.sin(a) * r * 0.35, c[1] + k * 2.8, c[2] + Math.cos(a) * r * 0.35];
      const rr = r * (0.62 - k * 0.07);
      body(g, p, (v, q) => [rr * Math.sin(0.4 + v * 2.3) ** 0.6 * (1 + 0.08 * Math.sin(q * 3 + k)), v * 3.4], tone(blend(col, under, k * 0.12), 0.9), "skin", 5, 18);
      windows(g, fine, p, () => rr * 0.95, 1.6, 3, n + k * 7, a, a + 4);
      if (k > 0) door(g, fine, lamps, [p[0] + Math.sin(a + 2) * rr, p[1], p[2] + Math.cos(a + 2) * rr], a + 2, "bole", n + k, 0.8);
    }
    leafRoof(g, [c[0], c[1] + 14, c[2]], r * 0.45, 3, GREENS[6], n, 2);
  } else if (s.shape === "noodles") {
    // a long round hall with the old banners as tablecloths, flapping from its eaves
    body(g, c, (v, a) => [r * (0.9 - 0.1 * v) * (1 + 0.04 * Math.sin(a * 7)), v * 5], (_, v) => tone(blend(col, under, 0.3 + v * 0.2), 0.85), "skin", 6, 30);
    windows(g, fine, c, () => r * 0.9, 2.4, 10, n);
    hat(g, { x: c[0], y: c[1] + 5.4, z: c[2], r: r * 1.15, dome: 2.6, deep: 0.8, stalk: 1, col: tone(rgb("#7a3a2a"), 1.1), under, skin: 2, seed: n }, 0.7);
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * TAU;
      fine.sheet(2, 5, (u, v) => [c[0] + Math.sin(a + (u - 0.5) * 0.25) * (r * 1.12), c[1] + 5.2 - v * 2.4, c[2] + Math.cos(a + (u - 0.5) * 0.25) * (r * 1.12)], { kind: "silk", both: true, col: rgb(["#c94f3a", "#e8d4a0", "#3a5a8a", "#d8b040"][k % 4]), sway: (_, v) => v * 0.3 });
    }
    // steam
    lamp(g, lamps, add(c, [0, 8.5, 0]), lit, s.id, "company", 14, 0.9);
  } else if (s.shape === "post") {
    // speaking flowers on tall stems, and the hive of the bees that carry what is said
    body(g, c, (v) => [r * 0.5 * Math.sin(0.3 + v * 2.6) ** 0.8, v * 6], (_, v) => blend(rgb("#d8a040"), rgb("#6a4a20"), ((Math.round(v * 10)) % 2) * 0.5), "skin", 10, 18);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU + n;
      const base: V3 = [c[0] + Math.sin(a) * r * 0.7, c[1], c[2] + Math.cos(a) * r * 0.7];
      const tip = add(base, [Math.sin(a) * 1.5, 4 + (k % 3) * 1.6, Math.cos(a) * 1.5]);
      g.tube(curve([base, add(base, [0, 2, 0]), tip], 0.8), 0.12, 5, { kind: "wood", col: GREENS[2] });
      g.tube(Array.from({ length: 5 }, (_, i) => add(tip, [Math.sin(a) * i * 0.3, i * 0.25, Math.cos(a) * i * 0.3])), (u) => 0.15 + u ** 2.5 * 1.1, 9, { kind: "petal", col: blend(col, rgb("#fff6d0"), (k % 2) * 0.4) });
    }
  } else if (s.shape === "court") {
    // six great shells in a ring, open in the middle, where the Mossbacks sit
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU + n;
      const p: V3 = [c[0] + Math.sin(a) * r * 0.62, c[1], c[2] + Math.cos(a) * r * 0.62];
      g.sheet(14, 7, (u, v) => {
        const q = a + Math.PI + (u - 0.5) * 2.2;
        const d = r * 0.36 * (1 - v * 0.15);
        return [p[0] + Math.sin(q) * d, p[1] + Math.sin(v * Math.PI * 0.6) * 7, p[2] + Math.cos(q) * d];
      }, { kind: "cap", both: true, col: (u) => blend(tone(col, 0.9), under, (Math.round(u * 14) % 2) * 0.4) });
    }
    lamp(g, lamps, add(c, [0, 2.5, 0]), lit, s.id, "company", 16, 0.6);
  } else if (s.shape === "mending") {
    // a tree that closes round whoever is hurt: petals of bark curled round the rooms
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * TAU + n;
      g.sheet(5, 8, (u, v) => {
        const q = a + (u - 0.5) * 1.1;
        const d = r * (0.95 - Math.sin(v * Math.PI) * -0.1 - v * v * 0.55);
        return [c[0] + Math.sin(q) * d, c[1] + v * 11, c[2] + Math.cos(q) * d];
      }, { kind: "bark", both: true, col: (_, v) => tone(blend(BARK, col, 0.35 + v * 0.3), 0.85) });
    }
    windows(g, fine, c, () => r * 0.9, 3.6, 6, n);
    leaves.puff([c[0], c[1] + 12.5, c[2]], r * 0.7, 30, GREENS[4], 0, n * 30, { size: 2.6, squash: 0.6 });
  } else if (s.shape === "museum") {
    // the one straight thing in the city, which they find hilarious: a ruler set up on end before a pod of a hall
    body(g, c, (v, a) => [r * 0.85 * Math.sin(0.3 + v * 2.5) ** 0.6 * (1 + 0.05 * Math.sin(a * 5)), v * 6.5], (_, v) => blend(tone(col, 0.8), under, v * 0.3), "skin", 8, 24);
    windows(g, fine, c, () => r * 0.8, 3, 7, n);
    const a = s.door.turn + 0.6;
    const p: V3 = [c[0] + Math.sin(a) * (r + 2), c[1], c[2] + Math.cos(a) * (r + 2)];
    g.sheet(1, 1, (u, v) => add(p, [(u - 0.5) * 0.6, v * 9, 0]), { kind: "wood", both: true, col: rgb("#d8d0b8") });
    for (let k = 1; k < 9; k++) g.sheet(1, 1, (u, v) => add(p, [-0.3 + u * (k % 3 ? 0.2 : 0.4), k + v * 0.06, 0.02]), { kind: "wood", both: true, col: rgb("#3a3028") });
  } else if (s.shape === "rain") {
    // a bowl of seats round a stage open to the sky, and the cloud that performs
    g.sheet(28, 5, (u, v) => {
      const a = u * TAU;
      const d = r * (0.4 + v * 0.6);
      return [c[0] + Math.sin(a) * d, c[1] + v * v * 4.5, c[2] + Math.cos(a) * d];
    }, { kind: "worn", flip: true, round: true, col: (_, v) => tone(blend(PALE, col, 0.3), 0.7 + (Math.round(v * 5) % 2) * 0.15) });
    leaves.puff([c[0], c[1] + 14, c[2]], r * 0.55, 40, rgb("#c8d4dc"), 2, n * 50, { size: 2.8, squash: 0.45, low: 0.2 });
    for (let k = 0; k < 10; k++) fine.tube([[c[0] + (dice(n + k) - 0.5) * r * 0.8, c[1] + 12, c[2] + (dice(n + k + 1) - 0.5) * r * 0.8], [c[0] + (dice(n + k) - 0.5) * r * 0.8, c[1] + 1, c[2] + (dice(n + k + 1) - 0.5) * r * 0.8]], 0.04, 3, { kind: "amber", col: WATER });
    lamps.put({ p: add(c, [0, 6, 0]), r: 14, col: [0.1, 0.42, 1], power: 0.5, when: wakesAt(c[1]), by: s.id, means: "water" });
  } else if (s.shape === "upside") {
    // a garden that grows downward from a basket hung under the bough, picked by swing
    const top: V3 = add(c, [0, 4, 0]);
    // a round woven basket with a rolled rim and earth in it, not a cut cone with flat faces (#24)
    g.spun(top, (v) => [r * 0.6 * Math.cos(v * Math.PI * 0.5) ** 0.7, -Math.sin(v * Math.PI * 0.5) * 2.2], 30, 9, {
      kind: "wood",
      both: true,
      col: (u, v) => tone(CANE, 0.78 + 0.22 * ((Math.floor(u * 42) + Math.floor(v * 9)) % 2) - v * 0.12),
    });
    g.tube(Array.from({ length: 31 }, (_, i): V3 => [top[0] + Math.sin((i / 30) * TAU) * r * 0.6, top[1] + 0.05, top[2] + Math.cos((i / 30) * TAU) * r * 0.6]), 0.2, 6, { kind: "wood", col: tone(CANE, 0.7) }, { round: false });
    g.spun(add(top, [0, -0.4, 0]), (v) => [r * 0.56 * (1 - v), v * 0.15], 24, 2, { kind: "moss", col: rgb("#4a3a22") });
    fine.tube([top, s.held[0].at], 0.18, 4, { kind: "wood", col: GREENS[2] });
    for (let k = 0; k < 14; k++) {
      const a = dice(n + k) * TAU;
      const d = dice(n + k + 1) * r * 0.55;
      leaves.put({ p: [top[0] + Math.sin(a) * d, top[1] - 1.6 - dice(k) * 3, top[2] + Math.cos(a) * d], r: 1.4 + dice(n * 3 + k) * 1.4, n: [0, -1, 0], up: [0, -1, 0], col: k % 3 ? GREENS[(k * 2) % GREENS.length] : rgb("#f0a0c0"), form: [5, 0, 2][k % 3], seed: n * 20 + k, sway: 0.4 });
    }
    return;
  } else if (s.shape === "stair") {
    // the newest step is still green
    g.sheet(2, 1, (u, v) => add(c, [(u - 0.5) * 2.2, 0.15, (v - 0.5) * 0.7]), { kind: "leaf", both: true, col: GREENS[5] });
    return;
  }
  door(g, fine, lamps, s.door.p, s.door.turn, "bole", n, 1.1);
  if (s.shape !== "noodles" && s.shape !== "court") lamp(g, lamps, add(s.door.p, [Math.sin(s.door.turn + 1.2) * 1.4, 2.6, Math.cos(s.door.turn + 1.2) * 1.4]), lit, s.id, "company", 9, 0.7);
};

// ── what each Great Cap is for ──────────────────────────────────────
const greatCap = (g: Grow, fine: Grow, leaves: Leaves, lamps: Lamps, s: Spot) => {
  const c = GREAT_CAPS.find((x) => x.id === s.id)!;
  const top = c.y + c.dome;
  const n = s.seed;
  if (c.form === "bowl") {
    // the Mirror: brim-full violet water, swimmers hang in the sky
    g.sheet(32, 2, (u, v) => [c.x + Math.sin(u * TAU) * c.r * 0.78 * v, c.y + c.dome * 0.98, c.z + Math.cos(u * TAU) * c.r * 0.78 * v], { kind: "cap", flip: true, round: true, col: [0.32, 0.3, 0.6], nor: [0, 1, 0] });
    lamps.put({ p: [c.x, top + 2, c.z], r: c.r, col: [0.1, 0.42, 1], power: 0.5, when: wakesAt(top), by: s.id, means: "water" });
  } else if (c.form === "drum") {
    // skirl: posts at both ends, and the springy skin
    for (const sd of [-1, 1]) for (const q of [-1, 1]) g.tube([[c.x + sd * c.r * 0.6, top, c.z + q * 3], [c.x + sd * c.r * 0.6, top + 5, c.z + q * 3]], 0.3, 6, { kind: "wood", col: CANE });
  } else if (c.form === "deep") {
    // the Quiet Gills: rows of silk cells hung between the gills below
    for (let k = 0; k < 30; k++) {
      const a = (k / 30) * TAU;
      const d = c.r * (0.45 + (k % 3) * 0.12);
      fine.sheet(3, 3, (u, v) => [c.x + Math.sin(a + (u - 0.5) * 0.12) * d, c.y - c.r * 0.12 - v * 2.6, c.z + Math.cos(a + (u - 0.5) * 0.12) * d], { kind: "silk", both: true, col: SILK });
    }
    lamps.put({ p: [c.x, c.y - c.r * 0.3, c.z], r: c.r * 0.8, col: AMBER[2], power: 0.5, when: wakesAt(c.y), by: s.id, means: "company" });
    // on top a garden of moss and stones, raked in rings, where those who come out sit
    g.sheet(36, 4, (u, v) => {
      const a = u * TAU;
      const d = c.r * 0.86 * v;
      return [c.x + Math.sin(a) * d, top - c.dome * (d / c.r) ** 2 * 0.98 + 0.15, c.z + Math.cos(a) * d];
    }, { kind: "moss", flip: true, round: true, col: (u, v) => blend(rgb("#6f8f4a"), rgb("#9fae6a"), (Math.round(v * 9) % 2) * 0.5 + 0.1 * Math.sin(u * 40)) });
    for (let k = 0; k < 14; k++) {
      const a = dice(n + k) * TAU;
      const d = c.r * (0.2 + dice(n + k + 1) * 0.6);
      leaves.put({ p: [c.x + Math.sin(a) * d, top - c.dome * (d / c.r) ** 2 + 0.3, c.z + Math.cos(a) * d], r: 1.6 + dice(k) * 1.4, n: [0, 1, 0], up: [0, 1, 0], col: GREENS[(k * 3) % GREENS.length], form: [3, 5, 6][k % 3], seed: n * 9 + k, sway: 0.2 });
    }
  } else if (c.form === "steps") {
    spill(g, fine, leaves, lamps, s.id);
  } else if (c.form === "petals") {
    // the Steeping Ring: hot baths of seven scents, steaming
    for (const b of bathsOn(c)) pool(g, [b.x, top - c.dome * 0.35 + 0.4, b.z], b.r, 0.5);
  } else if (c.form === "saucer") {
    // the Angler's Saucer: a lake on top, reed jetties and floating stools (angler.ts)
    g.sheet(32, 2, (u, v) => [c.x + Math.sin(u * TAU) * LAKE_R * v, LAKE, c.z + Math.cos(u * TAU) * LAKE_R * v], { kind: "cap", flip: true, round: true, col: WATER, nor: [0, 1, 0] });
    const board = (a: number, r: number, x: number, y: number): V3 => [c.x + Math.sin(a) * r + Math.cos(a) * x, y, c.z + Math.cos(a) * r - Math.sin(a) * x];
    for (const a of JETTY.turns) {
      g.sheet(1, 14, (u, v) => board(a, mix(JETTY.near, JETTY.end, v), (u - 0.5) * 2 * JETTY.half, JETTY.y), { kind: "wood", both: true, col: (_, v) => tone(CANE, 0.86 + 0.14 * (Math.floor(v * 28) % 2)) });
      // bundles of reed along its edges, on posts that stand in the lake
      for (const x of [-JETTY.half, JETTY.half]) {
        fine.tube([board(a, JETTY.near, x, JETTY.y - 0.06), board(a, JETTY.end, x, JETTY.y - 0.06)], 0.1, 5, { kind: "wood", col: tone(CANE, 0.75) });
        for (let i = 0; i < 4; i++) fine.tube([board(a, mix(JETTY.near - 1, JETTY.end + 0.1, i / 3), x * 1.08, LAKE - 0.2), board(a, mix(JETTY.near - 1, JETTY.end + 0.1, i / 3), x * 1.08, JETTY.y + 0.42)], 0.07, 5, { kind: "wood", col: (_, v) => (v > 0.82 ? rgb("#e0644e") : tone(BARK, 1.1)) });
      }
    }
    // A stool: a float of corked reed, three legs and a cushion of cap, tied to the boards so that it doesn't wander off.
    for (const [k, q] of STOOLS.entries()) {
      const p = q.p;
      fine.spun(add(p, [0, -0.08, 0]), (v) => [v < 0.75 ? 0.64 * Math.sin(0.6 + v * 1.3) : 0.64 * (1 - (v - 0.75) * 4), Math.min(1, v / 0.75) * (FLOAT + 0.08)], 12, 5, { kind: "wood", col: (u) => tone(rgb("#c9a86a"), 0.75 + 0.25 * Math.abs(Math.sin(u * TAU * 6))) });
      for (let j = 0; j < 3; j++) {
        const a = (j / 3) * TAU + k;
        fine.tube([add(p, [Math.sin(a) * 0.3, FLOAT - 0.02, Math.cos(a) * 0.3]), add(p, [Math.sin(a) * 0.12, SEAT - 0.07, Math.cos(a) * 0.12])], 0.035, 4, { kind: "wood", col: CANE });
      }
      fine.spun(add(p, [0, SEAT - 0.12, 0]), (v) => [0.26 * Math.sin(0.45 + v * 2.69), v * 0.12], 10, 4, { kind: "cap", col: rgb(["#e0644e", "#eaa62f", "#c86a7a", "#efe8d6"][k % 4]) });
      const tie = board(q.turn, q.r + 0.5, q.side * JETTY.half, JETTY.y - 0.05);
      fine.tube([add(p, [(tie[0] - p[0]) * 0.6, FLOAT - 0.04, (tie[2] - p[2]) * 0.6]), add(lerp(p, tie, 0.8), [0, -0.02, 0]), tie], 0.02, 3, { kind: "wood", col: PALE });
    }
  } else if (c.form === "nursery") {
    // the Seedling Ward: knee-high houses in rows
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * TAU * 3;
      const d = c.r * (0.25 + (k % 3) * 0.2);
      const p: V3 = [c.x + Math.sin(a) * d, top - (d / c.r) ** 2 * c.dome * 0.9, c.z + Math.cos(a) * d];
      hat(g, { x: p[0], y: p[1] + 1.2, z: p[2], r: 0.9, dome: 0.6, deep: 0.2, stalk: 0.25, col: rgb(["#e0644e", "#eaa62f", "#2ea69f", "#7c4390"][k % 4]), under: rgb("#f0e0c0"), skin: k % 5, seed: n + k }, 0.4);
      g.spun(p, (v) => [0.3, v * 1.2], 6, 1, { kind: "stalk", col: rgb("#e8dcc0") });
    }
  } else if (c.form === "tent") {
    // the Moonmarket: stalls folded under the brim by day, lit by night
    for (let k = 0; k < 40; k++) {
      const a = (k / 40) * TAU;
      const p: V3 = [c.x + Math.sin(a) * c.r * 0.82, c.y + 0.2, c.z + Math.cos(a) * c.r * 0.82];
      g.spun(p, (v, q) => [0.8 * Math.sin(v * Math.PI) ** 0.6 * (1 + 0.1 * Math.cos(q * 6)), v * 1.9], 6, 3, { kind: "skin", col: tone(rgb(["#c58a4a", "#9a6a3a", "#b0a050", "#c86a7a"][k % 4]), 0.9) });
      if (k % 3 === 0) lamps.put({ p: add(p, [0, 2.2, 0]), r: 7, col: AMBER[k % AMBER.length], power: 0.7, when: 0.98, by: s.id, means: "company" });
    }
  }
  void leaves;
};

/** One place, by its kind. */
export const place = (g: Grow, fine: Grow, leaves: Leaves, lamps: Lamps, s: Spot) => {
  g.who = fine.who = PLACE_WHO + s.n;
  if (s.sort === "station") (s.id === "heart" ? heart : s.id === "bowl" ? bowl : station)(g, fine, leaves, lamps, s);
  else if (s.sort === "venue") venue(g, fine, leaves, lamps, s);
  else if (s.sort === "place") nine(g, fine, leaves, lamps, s);
  else if (s.sort === "cap") greatCap(g, fine, leaves, lamps, s);
  g.who = fine.who = 0;
};
export const places = (g: Grow, fine: Grow, leaves: Leaves, lamps: Lamps) => {
  for (const s of SPOTS) place(g, fine, leaves, lamps, s);
};
void clamp;
void sub;
void bed;
