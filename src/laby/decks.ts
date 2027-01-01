/**
 * Platforms: decks of shelf fungus and woven landings that jut out from the boughs, the crown's limbs and the great
 * coil, with a rail round them, seats, and lamps of company at night. They lie level with the street they open off.
 */
import { add, along, curve, dice, mix, mul, type V3 } from "./base";
import { AMBER, rail, wakesAt } from "./dwell";
import { GREENS, type Leaves } from "./leaves";
import { blend, type Grow, type Lamps, rgb, tone } from "./mesh";
import { WAYS } from "./net";
import { clearOfWays, free, taken } from "./room";
import "./homes";

export interface Deck {
  id: string;
  /** its middle, on the level of the street */
  p: V3;
  r: number;
  /** the turn its open side looks to, away from the street */
  turn: number;
  on: string;
  /** a market deck has stalls and more light */
  market: boolean;
  /** where the limb it grew out of bears it, under the street's edge */
  root: V3;
}
export const DECKS: Deck[] = (() => {
  const out: Deck[] = [];
  const streets = WAYS.filter((w) => w.hours === "always" && w.long > 24 && ((w.form === "along" && w.kind === "branch") || (w.form === "coil" && w.on === "anwe")));
  for (const w of streets) {
    const every = w.form === "coil" ? 46 : 30;
    for (let d = 10 + dice(w.id) * 10; d < w.long - 8; d += every * (0.7 + dice(w.id + d) * 0.6)) {
      const { p, dir } = along(w.pts, d);
      const l = Math.hypot(dir[0], dir[2]) || 1;
      let out1: V3 = [dir[2] / l, 0, -dir[0] / l];
      // on the coil the deck goes out from the trunk; on a limb to either side
      if (w.form === "coil") {
        if (out1[0] * p[0] + out1[2] * p[2] < 0) out1 = mul(out1, -1);
      } else if (dice(w.id * 3 + d) < 0.5) out1 = mul(out1, -1);
      const half = mix(w.w[0], w.w[1], d / w.long) / 2;
      const r = 3.6 + dice(w.id + d * 1.3) * 3.2;
      const c = add(p, mul(out1, half + r * 0.72));
      c[1] = p[1] - 0.05;
      if (!free([c[0], c[1] + 1.5, c[2]], r + 0.6)) continue;
      if (!clearOfWays([c[0], c[1] + 1.4, c[2]], r * 0.9, 2.6, [w.id])) continue;
      const root: V3 = add(p, add(mul(out1, half * 0.6), [0, -half * 0.5 - 1.2, 0]));
      const deck = { id: `deck-${out.length}`, p: c, r, turn: Math.atan2(out1[0], out1[2]), on: w.on ?? "", market: dice(w.id + d * 7) < 0.3, root };
      out.push(deck);
      taken.push({ p: c, r });
    }
  }
  return out;
})();

const WOOD = rgb("#a98058");
export const decks = (g: Grow, fine: Grow, leaves: Leaves, lamps: Lamps) => {
  for (const [k, d] of DECKS.entries()) {
    const [x, y, z] = d.p;
    // the shelf: level on top, ribbed and fungal below, grown out of the limb behind it
    const R = (a: number) => d.r * (1 + 0.08 * Math.sin(a * 3 + k) + 0.05 * Math.sin(a * 7 + k));
    g.sheet(24, 3, (u, v) => {
      const a = u * Math.PI * 2;
      return [x + Math.sin(a) * R(a) * v, y + 0.02 - v * v * 0.12, z + Math.cos(a) * R(a) * v];
    }, { kind: "worn", flip: true, round: true, nor: [0, 1, 0], col: (_, v, p) => blend(tone(WOOD, 0.85 + dice(Math.round(p[0] * 3 + p[2])) * 0.25), GREENS[4], v > 0.85 ? 0.4 : 0) });
    g.sheet(24, 3, (u, v) => {
      const a = u * Math.PI * 2;
      const w = Math.sin((v * Math.PI) / 2);
      return [x + Math.sin(a) * R(a) * (1 - v * 0.75), y - 0.15 - w * d.r * 0.42, z + Math.cos(a) * R(a) * (1 - v * 0.75)];
    }, { kind: "gill", round: true, col: (u) => tone(rgb("#e8d2a8"), Math.round(u * 24) % 2 ? 0.6 : 0.9) });
    // the shelf grows out of the limb on a thick bracket of its wood, and two lesser ones beside it
    for (const k2 of [0, -1, 1]) {
      const side = (k2 * d.r * 0.45) / Math.max(1, Math.hypot(x - d.root[0], z - d.root[2]));
      const from = add(d.root, [(z - d.root[2]) * side, 0, -(x - d.root[0]) * side]);
      const under: V3 = [mix(x, from[0], 0.15), y - d.r * 0.35, mix(z, from[2], 0.15)];
      g.tube(curve([from, [mix(from[0], under[0], 0.5), from[1] - 1.2, mix(from[2], under[2], 0.5)], under], 1), (t) => (k2 ? 0.7 : 1.3) * (1.2 - t * 0.5), 8, { kind: "bark", col: tone(WOOD, 0.62) });
    }
    // a rail round the open side
    const open = d.turn;
    rail(fine, [x, y, z], (a) => R(a) * 0.96, open - 1.9, open + 1.9, tone(rgb("#7a6a3e"), 0.9));
    // seats of fallen wood and a lamp or three
    const n = d.market ? 3 : 1;
    for (let i = 0; i < n; i++) {
      const a = open + (i - (n - 1) / 2) * 0.9;
      const at: V3 = [x + Math.sin(a) * d.r * 0.62, y, z + Math.cos(a) * d.r * 0.62];
      if (d.market) {
        // a stall: a seedpod that opens like a shutter
        g.spun(at, (v, t) => [0.95 * Math.sin(v * Math.PI) ** 0.7 * (1 + 0.1 * Math.cos(t * 6)), v * 2.1], 8, 4, { kind: "skin", col: tone(rgb(["#c58a4a", "#9a6a3a", "#b0a050"][i % 3]), 0.9) });
        g.sheet(4, 1, (u, v) => add(at, [Math.sin(a + (u - 0.5) * 1.4) * (1 + v * 0.8), 1.8 + v * 0.4, Math.cos(a + (u - 0.5) * 1.4) * (1 + v * 0.8)]), { kind: "petal", both: true, col: rgb(["#e0644e", "#eaa62f", "#2ea69f"][(k + i) % 3]) });
      } else {
        // a seat grown from the deck: one root of round section swelling up out of the shelf, thickest and flattest-topped
        // by its own swell in the middle, and tapering back down into it at both ends (no sawn ends, no upright faces)
        const [cx, cz] = [Math.cos(a), -Math.sin(a)];
        const P = (f: number, h: number): V3 => add(at, [cx * f, h, cz * f]);
        g.tube(Array.from({ length: 11 }, (_, j) => { const f = (j / 10) * 2 - 1; return P(f * 1.15, -0.12 + 0.5 * Math.cos(f * Math.PI / 2) ** 0.7); }), (t) => 0.06 + 0.2 * Math.sin(t * Math.PI) ** 0.8, 12, { kind: "bark", col: tone(WOOD, 0.72) });
      }
      const lamp: V3 = add(at, [0, d.market ? 2.6 : 1.6, 0]);
      // the lamp-seed hangs from a stalk grown from the deck beside the seat: a flared foot, a stalk tapering as it bends
      // smoothly over the seat, and the seed on its own short stem
      if (!d.market) {
        const foot: V3 = add(at, [Math.sin(a) * 0.55 - Math.cos(a) * 1.2, 0, Math.cos(a) * 0.55 + Math.sin(a) * 1.2]);
        const tip: V3 = [lamp[0], lamp[1] + 0.62, lamp[2]];
        const knee: V3 = [foot[0], tip[1] + 0.35, foot[2]];
        const arc = Array.from({ length: 14 }, (_, j): V3 => {
          const u = j / 13;
          const [p0, p1, p2] = [foot, knee, tip];
          return [0, 1, 2].map((c) => (1 - u) ** 2 * p0[c] + 2 * (1 - u) * u * p1[c] + u * u * p2[c]) as V3;
        });
        g.tube(arc, (t) => 0.085 * (1 - t * 0.65), 8, { kind: "stalk", col: tone(rgb("#8a7a48"), 0.9) });
        g.spun(foot, (v) => [0.26 * (1 - v) ** 2 + 0.07, v * 0.22], 10, 3, { kind: "stalk", col: tone(rgb("#7a6a3e"), 0.85) });
        g.tube([tip, [lamp[0], lamp[1] + 0.47, lamp[2]]], 0.018, 5, { kind: "stalk", col: tone(rgb("#8a7a48"), 0.8) });
      }
      g.spun(lamp, (v, t) => [0.26 * Math.sin(v * Math.PI) ** 0.8 * (1 + 0.08 * Math.cos(t * 5)) + 0.01, v * 0.48], 12, 6, { kind: "glow", col: AMBER[(k + i) % AMBER.length] });
      lamps.put({ p: lamp, r: d.market ? 9 : 7, col: AMBER[(k + i) % AMBER.length], power: d.market ? 0.85 : 0.6, when: wakesAt(y), by: d.id, means: "company" });
    }
    // and potted ferns along the edge
    for (let i = 0; i < 3; i++) {
      const a = open + (dice(k + i) - 0.5) * 3.4;
      leaves.put({ p: [x + Math.sin(a) * d.r * 0.88, y + 0.1, z + Math.cos(a) * d.r * 0.88], r: 1.1 + dice(k * 3 + i), n: [0, 1, 0], up: [0, 1, 0], col: tone(GREENS[(k + i) % GREENS.length], 0.85), form: [3, 5, 4][i], seed: k * 31 + i, sway: 0.2 });
    }
  }
};
