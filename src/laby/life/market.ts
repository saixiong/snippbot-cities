/**
 * The Moonmarket: four hundred stalls grown on the open cap in rings with aisles between them, of seven kinds, each with
 * its goods, a place for its keeper behind the counter and one lamp-seed of its own on a crook over its front corner.
 * Each lamp lights the stall, the people and the cap near it and fades away from it, so that the market is pools of
 * warm light with dusk between them, as at Supper in the evening.
 *
 * `market(g, fine, leaves, lamps)` grows it into the city like Supper's table (call it before the city's meshes are
 * made, so that the lamps are in the light the cap is drawn with). `STALLS` is where everything is, for the people.
 */
import { add, clamp, curve, dice, mul, TAU, type V3 } from "../base";
import { AMBER, wakesAt } from "../dwell";
import { GREENS, type Leaves } from "../leaves";
import { blend, type Grow, type Lamps, rgb, tone, type RGB } from "../mesh";
import { noise } from "../base";
import { capTop } from "../net";
import { GREAT_CAPS } from "../plan";
import { type Hat, rimAt } from "../caps";

export type StallKind = "honey" | "silk" | "masks" | "tea" | "fruit" | "lampseeds" | "horns";
export const STALL_KINDS: StallKind[] = ["honey", "silk", "masks", "tea", "fruit", "lampseeds", "horns"];
/** What each kind sells, as the keeper would say it. */
export const SELLS: Record<StallKind, string> = {
  honey: "honey in eleven colors, by the spoon or the jar",
  silk: "breathing silk from the looms, by the arm's length",
  masks: "masks that choose their wearer, tried on in the lamp-light",
  tea: "dream-tea in glass cups, drunk standing",
  fruit: "night-fruit that glows when it is ripe, by the basket",
  lampseeds: "lamp-seeds that shine for a year, for the doors of homes",
  horns: "horns and drums picked ripe from the Horn Thicket",
};
export interface Stall {
  i: number;
  kind: StallKind;
  /** the middle of the counter's foot, on the cap */
  p: V3;
  /** which way the keeper looks: out over the counter into the aisle */
  face: number;
  /** where the keeper stands, behind the counter */
  keeper: V3;
  /** where a buyer stands, before it */
  front: V3;
  /** its lamp-seed */
  lamp: V3;
  col: RGB;
}
export const MOONMARKET = GREAT_CAPS.find((c) => c.id === "moonmarket");
/** The cap's top as caps.ts draws it: its rim waves, and the top is stretched to meet it. */
export const marketTop = (x: number, z: number) => {
  const c = MOONMARKET!;
  const a = Math.atan2(x - c.x, z - c.z);
  const d = Math.hypot(x - c.x, z - c.z);
  const rim = rimAt({ r: c.r, skin: 3, seed: GREAT_CAPS.indexOf(c) * 7 + 3 } as Hat, a);
  return capTop(c, Math.min(c.r, (d * c.r) / rim), a);
};
const HALF = 0.72;
const DEEP = 0.5;
export const COUNTER = 0.46;
const KEEPER = 0.75;
const FRONT = 1.0;
/** A stall's lamp hangs over the middle of its counter, as high over its keeper as over its buyers. */
const lampOver = (p: V3, side: V3, i: number, keeper: V3, front: V3): V3 => {
  const q = add(p, mul(side, HALF * 0.3 * (i % 2 ? 1 : -1)));
  return [q[0], (keeper[1] + front[1]) / 2 + 2.0, q[2]];
};
/** The stalls: rings of back-to-back stalls with an aisle between each pair, and eight cross aisles. */
export const STALLS: Stall[] = (() => {
  const c = MOONMARKET;
  if (!c) return [];
  const out: Stall[] = [];
  const on = (d: number, a: number): V3 => {
    const [x, z] = [c.x + Math.sin(a) * d, c.z + Math.cos(a) * d];
    return [x, marketTop(x, z), z];
  };
  // a ring pair: two rings back to back, one facing in and one facing out, then an aisle
  for (let ring = 0, d0 = 3.2; d0 < c.r * 0.84; ring++, d0 += 1.45 + (ring % 2 ? 1.95 : 0)) {
    const outward = ring % 2 === 1;
    const step = (HALF * 2 + 0.12) / d0;
    for (let a = (ring * 0.37) % step; a < TAU - step * 0.5; a += step) {
      // eight cross aisles, so that one can walk in from every side
      const k = (a / TAU) * 8;
      if (Math.abs(k - Math.round(k)) * (TAU / 8) * d0 < 1.3) continue;
      const i = out.length;
      const kind = STALL_KINDS[Math.floor(dice(i * 2.31 + 7) * STALL_KINDS.length)];
      const face = outward ? a : a + Math.PI;
      const dirOut: V3 = [Math.sin(face), 0, Math.cos(face)];
      const p = on(d0, a);
      const keeperAt = add(p, mul(dirOut, -KEEPER));
      const frontAt = add(p, mul(dirOut, FRONT));
      const lift = (q: V3): V3 => [q[0], marketTop(q[0], q[2]), q[2]];
      const side: V3 = [Math.cos(face), 0, -Math.sin(face)];
      out.push({ i, kind, p, face, keeper: lift(keeperAt), front: lift(frontAt), lamp: lampOver(p, side, i, lift(keeperAt), lift(frontAt)), col: AMBER[i % AMBER.length] });
    }
  }
  return out;
})();

/** Where the lamps of the market are, how far each reaches and how strong: put into the city's lamps. */
export const LAMP = { r: 3.4, power: 0.34 };
export const marketLamps = (lamps: Lamps) => {
  for (const s of STALLS)
    lamps.put({ p: s.lamp, r: LAMP.r, col: s.kind === "lampseeds" ? rgb("#ffd890") : s.col, power: s.kind === "lampseeds" ? LAMP.power * 1.3 : LAMP.power, when: wakesAt(s.lamp[1]), by: "moonmarket stall", means: "company" });
};
/** Whether the city's lamps already hold the market's. */
export const hasMarketLamps = (lamps: Lamps) => lamps.all.some((l) => l.by === "moonmarket stall");

const BARK = rgb("#6b4a2e");
const WORN = rgb("#a07a4e");
const HONEY = ["#f4c03a", "#e89a2a", "#c8641e", "#f6dc7a", "#a8461e", "#f0b050", "#d8c04a", "#b87a2a", "#f8e8a0", "#9a3a1a", "#e8a86a"].map(rgb);
const SILK = ["#c83a6a", "#3a6ac8", "#e8c040", "#4ab890", "#a04ac8", "#e8743a", "#f0e6d8"].map(rgb);
const FRUIT = ["#ffb347", "#ff7a6a", "#c8f06a", "#ffd86a", "#f08ad8"].map(rgb);
const MASK = ["#f0e6d8", "#e8b060", "#c84a3a", "#3a8ab0", "#2a2a2a", "#e8d070"].map(rgb);

/** Grows the stalls into the city and puts their lamps in its lamps. */
export const market = (g: Grow, fine: Grow, leaves: Leaves, lamps: Lamps) => {
  for (const _ of marketSteps(g, fine, leaves, lamps)) void _;
};
/** The same in steps: the floor, then the stalls forty at a time. */
export function* marketSteps(g: Grow, fine: Grow, leaves: Leaves, lamps: Lamps): Generator<void> {
  if (!MOONMARKET) return;
  if (!hasMarketLamps(lamps)) marketLamps(lamps);
  floor(g);
  yield;
  for (const [k, s] of STALLS.entries()) {
    stall(g, fine, leaves, s);
    if (k % 40 === 39) yield;
  }
}

/**
 * The trodden floor of the market, a little over the cap and fine enough that each lamp's pool of light shows on it
 * (the cap is drawn in steps of two units, which smear the pools into one even tone).
 */
const floor = (g: Grow) => {
  const c = MOONMARKET!;
  const cap = rgb(c.col);
  const trod = rgb("#5a4638");
  g.sheet(
    220,
    56,
    (u, v) => {
      const a = u * TAU;
      const d = 0.4 + v * (c.r * 0.87 - 0.4);
      const [x, z] = [c.x + Math.sin(a) * d, c.z + Math.cos(a) * d];
      return [x, marketTop(x, z) + 0.03, z];
    },
    { kind: "worn", round: true, flip: true, col: (_u, _v, q) => tone(blend(cap, trod, 0.35 + 0.25 * noise(q[0] * 0.4, 3, q[2] * 0.4)), 0.85 + 0.15 * noise(q[0] * 1.3, 7, q[2] * 1.3)), far: [4, 4], dim: [10, 8] },
  );
};

/** A lamp-seed as at Supper: a glowing seed under four sepals, on a cord from where it hangs. */
const lampSeed = (fine: Grow, from: V3, at: V3, col: RGB, k: number, big = 1) => {
  fine.tube([from, add(at, [0, 0.05 * big, 0])], 0.008, 3, { kind: "silk", col: rgb("#a58d5e") });
  fine.spun(add(at, [0, -0.15 * big, 0]), (v, a) => [0.1 * big * Math.sin(v * Math.PI) ** 0.8 * (1 + 0.16 * Math.cos(a * 5 + k)) + 0.001, v * 0.25 * big], 9, 4, { kind: "glow", col });
  for (let q = 0; q < 4; q++) {
    const a0 = (q / 4) * TAU + k;
    fine.sheet(3, 3, (u, v) => {
      const a = a0 + (u - 0.5) * 1.1 * Math.sin(v * Math.PI * 0.9 + 0.2);
      const r = (0.04 + v * 0.06 + v * v * 0.04) * big;
      return [at[0] + Math.sin(a) * r, at[1] + 0.06 * big - v * 0.15 * big + v * v * 0.08 * big, at[2] + Math.cos(a) * r];
    }, { kind: "petal", both: true, col: (_u, v) => blend(rgb("#6f8a3a"), rgb("#c8a05a"), v * 0.6) });
  }
};

/** One stall, in its own frame: x to the side, z out into the aisle, y up from the cap. */
const stall = (g: Grow, fine: Grow, leaves: Leaves, s: Stall) => {
  const [sf, cf] = [Math.sin(s.face), Math.cos(s.face)];
  const W = (x: number, y: number, z: number): V3 => [s.p[0] + cf * x + sf * z, s.p[1] + y, s.p[2] - sf * x + cf * z];
  const k = s.i;
  const own = (q: number) => dice(k * 3.7 + q * 1.9);
  // the counter: a root that rises out of the cap, runs along worn smooth on top where things are handed over, and
  // goes back in; no two alike, thick where it leaves the cap
  if (s.kind !== "tea") {
    const bow = (own(2) - 0.5) * 0.25;
    const out = 0.25 + own(3) * 0.2;
    const line = curve(
      [
        W(-HALF - out, -0.25, bow * 0.5),
        W(-HALF + 0.05, COUNTER * 0.7, bow),
        W(-HALF * 0.4, COUNTER + 0.02 * own(4), bow * 0.6),
        W(HALF * 0.4, COUNTER - 0.02 * own(5), -bow * 0.6),
        W(HALF - 0.05, COUNTER * 0.7, -bow),
        W(HALF + out, -0.25, -bow * 0.5),
      ],
      0.12,
    );
    const thick = DEEP * (0.42 + own(6) * 0.12);
    g.tube(
      line,
      (t, a) => thick * (1 + 0.6 * Math.max(0, 1 - Math.min(t, 1 - t) * 5) ** 2) * (1 + 0.06 * Math.sin(a * 3 + k + t * 9)),
      9,
      { kind: "wood", col: (_u, v, q) => blend(tone(BARK, 0.75 + 0.25 * noise(q[0] * 2, k, q[2] * 2)), WORN, v > 0.55 && q[1] > s.p[1] + COUNTER * 0.8 ? 0.75 : 0.1) },
      { flatTop: (t) => (t > 0.25 && t < 0.75 ? thick * 0.35 : 0) },
    );
  }
  const top = COUNTER + DEEP * 0.2;
  // its crook and lamp-seed over the front corner
  const lampAt: V3 = s.lamp;
  const base = W((k % 2 ? 1 : -1) * HALF, -0.1, DEEP * 0.4);
  const head: V3 = [lampAt[0], lampAt[1] + 0.45, lampAt[2]];
  g.tube(curve([base, add(base, [0, 1.4, 0]), add(head, [0, 0.15, 0]), head], 0.3), (t) => 0.045 * (1 - t * 0.6), 6, { kind: "bark", col: tone(BARK, 0.9) });
  lampSeed(fine, head, lampAt, s.col, k, 1.1);
  leaves.put({ p: add(head, [0.1, 0.05, 0]), r: 0.3, n: [0, 0.6, 1], up: [0, 1, 0], col: GREENS[k % GREENS.length], form: 1, seed: 9100 + k, sway: 0.4 });
  if (s.kind === "honey") {
    // jars of honey in eleven colours in a row, and two more on the cap
    for (let j = 0; j < 7; j++) fine.spun(W(-HALF + 0.18 + j * 0.24, top, -0.05 + (j % 2) * 0.1), (v) => [0.075 * Math.sin(0.5 + v * 2.2) + 0.01, 0.2 * v], 7, 3, { kind: "glow", col: tone(HONEY[(j + k) % HONEY.length], 0.75) });
    for (const x of [-0.5, 0.45]) fine.spun(W(x, 0, DEEP + 0.25), (v) => [0.12 * Math.sin(0.4 + v * 2.3) + 0.02, 0.32 * v], 8, 3, { kind: "skin", col: tone(HONEY[(k + 3) % HONEY.length], 0.6) });
  } else if (s.kind === "silk") {
    // two canes bent over the back, a bar between them, and silk hanging from it in long lengths
    for (const x of [-HALF + 0.05, HALF - 0.05]) g.tube(curve([W(x, -0.1, -DEEP - 0.25), W(x, 1.9, -DEEP - 0.3), W(x * 0.9, 2.25, -DEEP + 0.05)], 0.3), (t) => 0.04 * (1 - t * 0.4), 6, { kind: "bark", col: tone(BARK, 0.95) });
    for (let j = 0; j < 4; j++) {
      const x0 = -HALF + 0.2 + j * 0.42;
      const col = SILK[(j + k) % SILK.length];
      g.sheet(4, 7, (u, v) => W(x0 + u * 0.36, 2.15 - v * 1.7, -DEEP - 0.22 + Math.sin(v * 3 + j) * 0.05 + Math.sin(u * Math.PI * 2) * 0.04), { kind: "silk", col: (u, v) => tone(col, 0.55 + 0.45 * Math.sin(u * Math.PI) * (0.75 + 0.25 * Math.sin(v * 9 + j))), both: true, sway: (_u, v) => v * 0.5 });
    }
    for (let j = 0; j < 3; j++) fine.tube([W(-0.5 + j * 0.45, top + 0.07, -0.12), W(-0.5 + j * 0.45, top + 0.07, 0.12)], 0.07, 7, { kind: "silk", col: SILK[(j + k + 2) % SILK.length] });
  } else if (s.kind === "masks") {
    // a board of woven leaf behind the counter, and masks hung on it, looking out
    g.sheet(14, 9, (u, v) => W(-HALF + u * HALF * 2, top + 0.1 + v * 1.25, -DEEP - 0.1 - Math.sin(u * Math.PI) * 0.12 + Math.sin(u * 44) * 0.01), { kind: "wood", col: (u, v) => tone(blend(rgb("#5f6a2c"), rgb("#9a8a4a"), (Math.floor(u * 14) + Math.floor(v * 9)) % 2 ? 0.7 : 0.15), 0.55 + 0.25 * Math.abs(Math.sin(u * 44)) * Math.abs(Math.sin(v * 28)) + 0.15 * v), both: true });
    for (let j = 0; j < 5; j++) {
      const x = -HALF + 0.25 + (j % 3) * 0.6 + (j > 2 ? 0.3 : 0);
      const y = top + (j > 2 ? 0.45 : 0.95);
      const col = MASK[(j + k) % MASK.length];
      // a face hung upright, bulging a little toward the aisle, with two dark eyes
      fine.sheet(10, 3, (u, v) => {
        const a = u * TAU;
        const r = 0.16 * v;
        return W(x + Math.sin(a) * r * 0.82, y + Math.cos(a) * r, -DEEP - 0.02 + 0.06 * (1 - v * v));
      }, { kind: "skin", col, round: true, both: true });
      for (const e of [-0.055, 0.055])
        fine.sheet(6, 1, (u, v) => {
          const a = u * TAU;
          return W(x + e + Math.sin(a) * 0.028 * v, y + 0.03 + Math.cos(a) * 0.02 * v, -DEEP + 0.045);
        }, { kind: "skin", col: rgb("#1a1410"), round: true, both: true });
    }
  } else if (s.kind === "tea") {
    // a wide mushroom for a table, cups of glass on it, and a gourd kettle
    g.spun(W(0, -0.1, 0), (v, a) => [0.16 * (1 + 0.6 * Math.exp(-v * 5)) * (1 + 0.05 * Math.sin(a * 3 + k)), v * (COUNTER - 0.02)], 8, 3, { kind: "stalk", col: rgb("#e8dcc6") });
    g.spun(W(0, COUNTER - 0.06, 0), (v, a) => {
      const t = v * 1.5708;
      return [0.85 * Math.sin(t) * (1 + 0.04 * Math.sin(a * 5 + k)) + 0.001, 0.12 * Math.cos(t)];
    }, 14, 4, { kind: "cap", flip: true, col: (_u, v) => blend(rgb("#c87a9a"), rgb("#f0d8c8"), 0.5 * (1 - v)) });
    for (let j = 0; j < 6; j++) {
      const a = j * 1.05 + k;
      fine.spun(W(Math.sin(a) * 0.5, COUNTER + 0.07, Math.cos(a) * 0.45), (v) => [0.05 * (0.7 + v * 0.3), 0.09 * v], 6, 2, { kind: "glow", col: tone(rgb(["#9adcc8", "#c8a0f0", "#f0c890"][j % 3]), 0.55) });
    }
    fine.spun(W(0, COUNTER + 0.06, 0), (v) => [0.16 * Math.sin(0.3 + v * 2.6) + 0.02, 0.36 * v], 9, 4, { kind: "skin", col: rgb("#8a6a3a") });
  } else if (s.kind === "fruit") {
    // baskets heaped with night-fruit under an awning of one great petal
    for (let j = 0; j < 3; j++) {
      const x = -HALF + 0.3 + j * 0.55;
      fine.spun(W(x, top, 0), (v) => [0.22 * Math.sin(0.5 + v * 1.1), 0.14 * v], 9, 2, { kind: "wood", col: rgb("#b08a50") });
      for (let q = 0; q < 6; q++) {
        const a = q * 1.3 + j;
        const r = q ? 0.11 : 0;
        fine.spun(W(x + Math.sin(a) * r, top + 0.13 + (q ? 0 : 0.06), Math.cos(a) * r), (v) => [0.07 * Math.sin(v * Math.PI) + 0.001, 0.13 * v], 6, 3, { kind: "glow", col: tone(FRUIT[(j + k) % FRUIT.length], 0.7) });
      }
    }
    for (const x of [-HALF - 0.05, HALF + 0.05]) g.tube([W(x, -0.1, -DEEP - 0.15), W(x, 2.05, -DEEP - 0.1)], 0.035, 5, { kind: "bark", col: BARK });
    const petal = (u: number, v: number) => W((u - 0.5) * (HALF * 2 + 0.5), 2.05 + Math.sin(u * Math.PI) * 0.25 - v * v * 0.35, -DEEP - 0.1 + v * 1.5);
    g.sheet(8, 5, petal, { kind: "petal", both: true, col: (u, v) => tone(blend(rgb("#e88aa8"), rgb("#fff0e0"), 0.45 * v + 0.15 * Math.sin(u * 9)), 0.7 + 0.3 * Math.sin(u * Math.PI)), sway: (_u, v) => v * 0.3 });
    // its edge rolls under, as a petal's does
    g.tube(Array.from({ length: 9 }, (_, q) => add(petal(q / 8, 1), [0, -0.04, 0])), 0.05, 6, { kind: "petal", col: rgb("#f6c8d0") });
  } else if (s.kind === "lampseeds") {
    // a cane tree hung with lamp-seeds for sale, each a small light of its own
    const t0 = W(0, -0.1, -DEEP - 0.15);
    g.tube(curve([t0, add(t0, [0, 1.2, 0]), add(t0, [0.1, 2.1, 0])], 0.3), (t) => 0.06 * (1 - t * 0.5), 6, { kind: "bark", col: BARK });
    for (let j = 0; j < 7; j++) {
      const a = j * 0.9 + k;
      const from = add(t0, [Math.sin(a) * 0.1, 1.4 + (j % 3) * 0.25, Math.cos(a) * 0.1]);
      const to = add(from, [Math.sin(a) * 0.55, 0.15, Math.cos(a) * 0.55]);
      fine.tube([from, to], 0.018, 4, { kind: "bark", col: BARK });
      lampSeed(fine, to, add(to, [0, -0.22, 0]), AMBER[(j + k) % AMBER.length], k + j, 0.7);
    }
    for (let j = 0; j < 5; j++) fine.spun(W(-0.6 + j * 0.3, top, 0.05), (v) => [0.06 * Math.sin(v * Math.PI) + 0.001, 0.14 * v], 6, 2, { kind: "glow", col: AMBER[(j + 2) % AMBER.length] });
  } else {
    // a rack of horns and drums picked ripe
    for (const x of [-HALF + 0.05, HALF - 0.05]) g.tube([W(x, -0.1, -DEEP - 0.15), W(x, 1.95, -DEEP - 0.15)], 0.04, 5, { kind: "bark", col: BARK });
    g.tube(curve([W(-HALF, 1.88, -DEEP - 0.15), W(0, 1.74, -DEEP - 0.12), W(HALF, 1.88, -DEEP - 0.15)], 0.1), (t) => 0.04 - 0.01 * Math.sin(t * Math.PI), 6, { kind: "bark", col: BARK });
    for (let j = 0; j < 3; j++) {
      const x = -0.55 + j * 0.55;
      const hornLine = curve([W(x, 1.8, -DEEP - 0.12), W(x + 0.08, 1.35, -DEEP - 0.05), W(x - 0.05, 1.05, -DEEP + 0.1)], 0.1);
      fine.tube(hornLine, (t) => 0.025 + t * t * 0.09, 7, { kind: "wood", col: tone(rgb("#d8b070"), 0.8 + 0.1 * j) });
    }
    for (let j = 0; j < 2; j++) fine.spun(W(-0.4 + j * 0.8, top, 0.02), (v) => [0.17, 0.22 * v], 10, 2, { kind: "skin", col: (_u, v) => (v > 0.9 ? rgb("#f0e0c0") : tone(rgb("#a05a3a"), 0.8)) });
  }
  void clamp;
};
