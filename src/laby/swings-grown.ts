/** Grows what stays where it is of a swingvine (swings.ts): its two shelves, the net under it, and the wood it hangs from. The vine itself, its seat and its riders are drawn each picture (life/machines.ts). */
import { add, clamp, curve, dice, mix, mul, sub, TAU, unit, type V3 } from "./base";
import { AMBER, wakesAt } from "./dwell";
import { GREENS, type Leaves } from "./leaves";
import { blend, frames, type Grow, type Lamps, type RGB, rgb, tone } from "./mesh";
import { crossLine, type Landing, netAt, onShelf, SHELF, SHELF_WIDE, type Swing, SWINGS } from "./swings";

/** What the shelves are grown as: brackets of fungus, each swing's two of one color. */
const BRACKET = ["#d9784f", "#dba04a", "#b8688c", "#5f9c95", "#c98b5e", "#8a7fb8", "#c9b25e", "#cf6f6a"].map(rgb);
const PALE = rgb("#ead9b4");
const ROPE = rgb("#b99a63");
const VINE = rgb("#6d7f3c");
const cord = (g: Grow, pts: V3[], r: number, col: RGB = ROPE) => g.tube(pts, r, 4, { kind: "wood", col, far: [0, 0], dim: [0, 0] });
/** How far into the street's edge a shelf has its root. */
const ROOT = 0.6;

const shelf = (g: Grow, fine: Grow, lamps: Lamps, s: Swing, l: Landing, k: number) => {
  const col = BRACKET[k % BRACKET.length];
  const seed = l.way * 1.7 + l.d;
  /** a point of the shelf by the angle round its root and how far out one is, 0 to 1 */
  const at = (a: number, v: number, y: number): V3 => {
    const r = v * (1 + 0.035 * Math.sin(a * 7 + seed) * v);
    return onShelf(l, Math.sin(a) * r * SHELF_WIDE, Math.cos(a) * r * (SHELF + 0.16 + ROOT) - ROOT, y);
  };
  const turn = (u: number) => (u - 0.5) * Math.PI;
  // its top: rings of growth, pale at the rim, and trodden where one walks to the seat
  g.sheet(18, 6, (u, v) => at(turn(u), v, -0.015 + 0.05 * clamp((v - 0.93) / 0.07)), {
    kind: "cap",
    both: true,
    nor: [0, 1, 0],
    col: (u, v) => blend(tone(blend(col, PALE, 0.15 + 0.55 * v ** 4), 0.86 + 0.14 * Math.sin(v * 17 + seed)), rgb("#8a6b4a"), 0.4 * Math.exp(-((turn(u) / 0.4) ** 2)) * (1 - v * 0.4)),
  });
  g.tube(Array.from({ length: 23 }, (_, i) => at(turn(i / 22), 1, -0.03)), 0.075, 6, { kind: "cap", col: blend(col, PALE, 0.6) });
  // its gills, down to where it has grown out of the street's flank
  g.sheet(40, 5, (u, v) => at(turn(u), mix(1, 0.2, v), -0.07 - 1.3 * v ** 1.6), { kind: "gill", both: true, col: (u, v) => tone(blend(PALE, col, 0.35), (Math.round(u * 40) % 2 ? 0.62 : 0.95) * mix(1, 0.6, v)) });
  for (const x of [-1, 1]) {
    // a cane at each corner with a lamp-seed on it, and a grown rail from it back to the street
    const foot = onShelf(l, x * 1.5, 1.0, -0.1);
    const crook = curve([foot, onShelf(l, x * 1.56, 1.02, 1.1), onShelf(l, x * 1.5, 1.1, 2.05), onShelf(l, x * 1.24, 1.24, 2.22), onShelf(l, x * 1.06, 1.3, 2.06)], 0.35);
    g.tube(crook, (t) => 0.085 - 0.05 * t, 6, { kind: "wood", col: tone(VINE, 0.8) });
    cord(g, curve([onShelf(l, x * 1.55, 1.02, 0.78), onShelf(l, x * 1.84, 0.4, 0.74), onShelf(l, x * 1.95, -0.2, 0.5), onShelf(l, x * 1.95, -0.45, -0.1)], 0.3), 0.055, tone(VINE, 0.95));
    cord(fine, curve([onShelf(l, x * 1.54, 1.02, 0.42), onShelf(l, x * 1.8, 0.4, 0.36), onShelf(l, x * 1.9, -0.25, 0.1)], 0.3), 0.035, tone(VINE, 1.1));
    const lamp = add(crook[crook.length - 1], [0, -0.42, 0]);
    const glow = AMBER[(k + (x > 0 ? 1 : 0)) % AMBER.length];
    fine.tube([crook[crook.length - 1], add(lamp, [0, 0.34, 0])], 0.02, 4, { kind: "stalk", col: tone(ROPE, 0.8) });
    g.spun(lamp, (v, t) => [0.17 * Math.sin(v * Math.PI) ** 0.8 * (1 + 0.08 * Math.cos(t * 5)) + 0.01, v * 0.35], 9, 5, { kind: "glow", col: glow });
    lamps.put({ p: lamp, r: 6.5, col: glow, power: 0.55, when: wakesAt(lamp[1]), by: s.id, means: "company" });
  }
};
export const swings = (g: Grow, fine: Grow, leaves: Leaves, lamps: Lamps, list: readonly Swing[] = SWINGS) => {
  for (const [k, s] of list.entries()) {
    const seed = k * 7.3 + 1;
    for (const l of [s.a, s.b]) shelf(g, fine, lamps, s, l, k);
    // the net: knotted cord, its four sides roped, its corners tied under the shelves and to the streets beside them
    g.sheet(10, 16, (u, v) => netAt(s, u * 2 - 1, v), { kind: "net", both: true, col: tone(blend(ROPE, PALE, 0.35), 1.05), far: [2, 1], dim: [0, 0] });
    for (const x of [-1, 1]) cord(g, Array.from({ length: 17 }, (_, i) => netAt(s, x, i / 16)), 0.055);
    for (const [v, l] of [[0, s.a], [1, s.b]] as const) {
      cord(g, Array.from({ length: 9 }, (_, i) => netAt(s, i / 4 - 1, v)), 0.05);
      for (const x of [-1, 1]) {
        const corner = netAt(s, x, v);
        // (which side of the shelf that corner is on)
        const side = Math.sign((corner[0] - l.edge[0]) * l.out[2] - (corner[2] - l.edge[2]) * l.out[0]) || 1;
        cord(g, [corner, onShelf(l, side * 1.1, 0.35, -0.7)], 0.045);
        cord(g, [corner, onShelf(l, side * 2.5, -0.15, -0.4)], 0.045);
      }
    }
    // what it hangs from
    if (s.cross) {
      // a vine of its own from trunk to trunk, thick where it has grown out of them
      const line = crossLine(s, 26);
      const L = line.length - 1;
      const round = frames(line);
      g.tube(line, (t) => 0.24 + 0.3 * Math.max(Math.exp(-t * 14), Math.exp(-(1 - t) * 14)) + 0.03 * Math.sin(t * 31 + seed), 7, { kind: "wood", col: tone(VINE, 0.75), far: [2, 2], dim: [2, 3] });
      // and a younger one wound round it
      g.tube(line.map((p, i) => add(p, add(mul(round[i].side, Math.cos(i * 1.1 + seed) * 0.27), mul(round[i].up, Math.sin(i * 1.1 + seed) * 0.27)))), 0.08, 5, { kind: "wood", col: tone(VINE, 1.15), far: [2, 1], dim: [0, 0] });
      for (let i = 2; i < L - 1; i += 2)
        leaves.put({ p: add(line[i], [0, -0.25, 0]), r: 0.7 + dice(seed + i) * 0.6, n: [round[i].side[0] * (i % 4 ? 1 : -1), -0.1, round[i].side[2] * (i % 4 ? 1 : -1)], up: [0, 1, 0], col: tone(GREENS[(k + i) % GREENS.length], 0.8 + dice(i) * 0.2), form: 1, seed: k * 41 + i, sway: 0.35 });
    }
    // the swing's own vine grows out there: roots that hold on to the wood, and a knot
    const top = s.hold;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + seed;
      const d = s.cross ? 0.42 : 0.9;
      const out: V3 = [Math.sin(a) * d, 0, Math.cos(a) * d];
      g.tube(curve([add(top, [0, -0.35, 0]), add(top, add(mul(out, 0.5), [0, -0.05, 0])), add(top, add(out, [0, 0.45, 0]))], 0.3), (t) => 0.13 - 0.07 * t, 5, { kind: "wood", col: tone(VINE, 0.7 + (i % 2) * 0.25), far: [1, 1], dim: [0, 0] });
    }
    g.spun(add(top, [0, -0.62, 0]), (v) => [0.26 * Math.sin(v * Math.PI) ** 0.7 + 0.01, v * 0.55], 9, 5, { kind: "wood", col: tone(VINE, 0.85), far: [1, 1], dim: [0, 0] });
    leaves.put({ p: add(top, [0, -0.3, 0]), r: 0.85, n: unit(sub(s.from, s.to)), up: [0, 1, 0], col: tone(GREENS[k % GREENS.length], 0.9), form: 1, seed: k * 43, sway: 0.3 });
  }
};
