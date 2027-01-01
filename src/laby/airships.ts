/**
 * Airships from the four other cities (section 7 of the city's text): they may not enter the canopy, so they lie moored
 * at the rim, each at a mast grown for it, its nose to the mast, its cabin lit after dusk, and the velamoths fetch the
 * passengers. Each wears its own city's colours.
 */
import { add, curve, mix, polar, smooth, TAU, type V3 } from "./base";
import { AMBER, wakesAt } from "./dwell";
import { rimAt, wallAt } from "./ground";
import { blend, type Grow, type Lamps, type RGB, rgb, tone } from "./mesh";

export interface Airship {
  from: string;
  /** where on the rim, by its turn round the Tree: never before the first view (turn 0) or behind the Tree (half a turn) */
  turn: number;
  /** which way round its nose points */
  way: 1 | -1;
  long: number;
  /** envelope, band and trim */
  cols: [string, string, string];
}
export const AIRSHIPS: Airship[] = [
  { from: "High Skerry", turn: 1.72, way: 1, long: 58, cols: ["#f2ead6", "#3f86b8", "#d9a63c"] },
  { from: "Lavahold", turn: 2.36, way: -1, long: 50, cols: ["#4a3a3a", "#e2632a", "#f0b04a"] },
  { from: "Northhold", turn: -2.3, way: 1, long: 54, cols: ["#e6eef4", "#2f4f86", "#4fc3a1"] },
  { from: "Zionnel", turn: -1.68, way: -1, long: 62, cols: ["#e9b7c4", "#7a4aa0", "#f3d27a"] },
];
/** Where a ship hangs: its middle, the way its nose points, and the mast it lies at. */
export const mooring = (s: Airship) => {
  const r = wallAt(s.turn, rimAt(s.turn)) + 2;
  // over the highest crag of the rim along its length, so that no keel touches rock
  let crag = 0;
  for (let k = -8; k <= 8; k++) crag = Math.max(crag, rimAt(s.turn + ((k / 8) * s.long * 0.62) / r));
  const y = crag + s.long * 0.135 * 1.9 + 9;
  const mid = polar(s.turn, r, y);
  const ahead: V3 = [Math.cos(s.turn) * s.way, 0, -Math.sin(s.turn) * s.way];
  const nose = add(mid, [ahead[0] * s.long * 0.5, 0.6, ahead[2] * s.long * 0.5]);
  const top = add(nose, [ahead[0] * 3.4, 0.4, ahead[2] * 3.4]);
  const t = Math.atan2(top[0], top[2]);
  const foot: V3 = polar(t, wallAt(t, rimAt(t)) + 5, rimAt(t) - 2);
  return { mid, ahead, nose, top, foot };
};
export const airships = (g: Grow, lamps: Lamps) => {
  for (const s of AIRSHIPS) {
    const { mid, ahead, nose, top, foot } = mooring(s);
    const side: V3 = [ahead[2], 0, -ahead[0]];
    const [hull, band, trim] = s.cols.map(rgb) as [RGB, RGB, RGB];
    const R = s.long * 0.135;
    /** along from the tail (-1) to the nose (1), across, and up */
    const at = (x: number, z: number, y: number): V3 => [mid[0] + ahead[0] * x * s.long * 0.5 + side[0] * z, mid[1] + y, mid[2] + ahead[2] * x * s.long * 0.5 + side[2] * z];
    // fullest a little before its middle, blunt at the nose and drawn out to the tail
    const wide = (x: number) => R * Math.sqrt(Math.max(0, 1 - Math.abs(x) ** (x > 0 ? 2.6 : 1.7)));
    const GORES = 14;
    g.sheet(GORES * 2, 22, (u, v) => {
      const x = Math.sin((v - 0.5) * Math.PI);
      const a = u * TAU;
      // between its seams the cloth bellies out
      const w = wide(x) * (Math.round(u * GORES * 2) % 2 ? 1.035 : 1);
      return at(x, Math.sin(a) * w, Math.cos(a) * w);
    }, {
      kind: "silk",
      round: true,
      flip: s.way > 0,
      col: (u, v) => {
        const up = Math.cos(u * TAU);
        const c = Math.abs(up + 0.12) < 0.24 ? band : v > 0.93 || v < 0.06 ? trim : hull;
        return tone(c, 0.82 + 0.16 * up + (Math.round(u * GORES * 2) % 2 ? 0.05 : -0.03));
      },
    });
    // a ring of trim where the nose is strengthened, and the tail's four fins
    for (const x of [0.86, -0.7]) g.tube(Array.from({ length: 25 }, (_, i) => at(x, Math.sin((i / 24) * TAU) * wide(x) * 1.03, Math.cos((i / 24) * TAU) * wide(x) * 1.03)), 0.16, 5, { kind: "wood", col: trim });
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU;
      g.sheet(5, 3, (u, v) => {
        const x = mix(-0.62, -1.04, u) - v * 0.05;
        const d = mix(wide(Math.max(-0.97, x)) * 0.9, R * (0.75 + 0.75 * smooth(0, 0.7, u)), v);
        return at(x, Math.sin(a) * d, Math.cos(a) * d);
      }, { kind: "silk", both: true, col: (u, v) => tone(v > 0.8 ? trim : band, 0.8 + 0.2 * u) });
    }
    // the cabin: a boat of wood slung under it, windows all along, a rail on its deck
    const [L, W, H] = [s.long * 0.3, R * 0.42, R * 0.42];
    const y0 = -R - H * 1.5;
    const boat = (u: number) => W * Math.sqrt(Math.max(0, 1 - Math.abs(u * 2 - 1) ** 3));
    const deck = (u: number, z: number, y: number) => at(((u * 2 - 1) * L) / s.long, z, y);
    g.sheet(14, 8, (u, v) => {
      const a = (v - 0.5) * Math.PI;
      return deck(u, Math.sin(a) * boat(u), y0 + H - Math.cos(a) * H * (0.6 + 0.4 * (boat(u) / W)));
    }, { kind: "wood", both: true, col: (_, v) => tone(blend(rgb("#8a5a34"), band, v < 0.12 || v > 0.88 ? 0.7 : 0.1), 0.75 + 0.2 * Math.abs(Math.sin(v * 26))) });
    g.sheet(14, 2, (u, v) => deck(u, (v * 2 - 1) * boat(u) * 0.98, y0 + H), { kind: "wood", both: true, col: rgb("#a87a4a") });
    // the cabin on it, with its roof, one warm pane after another
    const cabin = (u: number, z: number, y: number) => deck(0.16 + u * 0.62, z * W * 0.62, y0 + H + y);
    for (const z of [-1, 1]) {
      g.sheet(9, 1, (u, v) => cabin(u, z, v * H * 0.85), { kind: "wood", both: true, col: rgb("#7a4e2c") });
      for (let k = 0; k < 9; k++)
        g.sheet(1, 1, (u, v) => cabin((k + 0.2 + u * 0.6) / 9, z * 1.03, (0.22 + v * 0.45) * H), { kind: "amber", both: true, nor: [side[0] * z, 0, side[2] * z], col: AMBER[k % 3] });
    }
    for (const u0 of [0, 1]) g.sheet(1, 1, (u, v) => cabin(u0, u * 2 - 1, v * H * 0.85), { kind: "wood", both: true, col: rgb("#7a4e2c") });
    g.sheet(9, 4, (u, v) => cabin(u * 1.06 - 0.03, (v * 2 - 1) * 1.12, H * (0.83 + 0.16 * Math.sin(v * Math.PI))), { kind: "wood", both: true, col: tone(trim, 0.85) });
    // what it hangs by, and its two screws
    for (let k = 0; k < 6; k++)
      for (const z of [-1, 1]) {
        const u = 0.06 + (k / 5) * 0.88;
        g.tube([deck(u, z * boat(u), y0 + H), at(((u * 2 - 1) * L * 1.35) / s.long, z * R * 0.72, -R * 0.68)], 0.07, 4, { kind: "wood", col: rgb("#b89a62") });
      }
    for (const z of [-1, 1]) {
      const hub = deck(0.04, z * W * 1.35, y0 + H * 0.9);
      g.tube([deck(0.1, z * W * 0.5, y0 + H * 0.9), hub], 0.14, 5, { kind: "wood", col: trim });
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * TAU + z;
        g.sheet(3, 1, (u, v) => add(hub, [side[0] * Math.sin(a) * u * 2.3 + ahead[0] * (v - 0.5) * 0.4, Math.cos(a) * u * 2.3 + (v - 0.5) * 0.5, side[2] * Math.sin(a) * u * 2.3 + ahead[2] * (v - 0.5) * 0.4]), { kind: "wood", both: true, col: rgb("#c8a468") });
      }
    }
    // its mast, grown from the rim: a slender tree that forks round a landing, a line from the nose to its head
    g.tube(curve([foot, [mix(foot[0], top[0], 0.2), mix(foot[1], top[1], 0.45), mix(foot[2], top[2], 0.2)], [top[0], top[1] - 6, top[2]], add(top, [0, 1.2, 0])], 1.2), (t) => mix(1.5, 0.35, t) + 0.9 * Math.exp(-t * 14), 9, { kind: "bark", col: (u, v) => tone(rgb("#7a5a3a"), 0.75 + 0.2 * Math.sin(u * TAU * 4 + v * 8)) });
    const land = add(top, [0, -7.2, 0]);
    g.spun(land, (v) => [v < 0.5 ? mix(0.4, 3.2, v * 2) : mix(3.2, 0.3, v * 2 - 1), v < 0.5 ? v * 1.6 : 0.8 + 0.05 * v], 20, 4, { kind: "wood", col: (_, v) => tone(rgb("#9a7448"), v < 0.5 ? 0.6 : 1) });
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU;
      const p = add(land, [Math.sin(a) * 3, 0.8, Math.cos(a) * 3]);
      g.tube([p, add(p, [0, 1.1, 0])], 0.07, 4, { kind: "wood", col: rgb("#8a6a40") });
    }
    g.tube(Array.from({ length: 21 }, (_, i) => add(land, [Math.sin((i / 20) * TAU) * 3, 1.9, Math.cos((i / 20) * TAU) * 3])), 0.07, 4, { kind: "wood", col: rgb("#b89a62") });
    g.tube([nose, add(top, [0, 0.6, 0])], 0.12, 5, { kind: "wood", col: rgb("#c8b078") });
    // a second line from the tail to the ground, so that it doesn't swing
    const t = Math.atan2(at(-0.8, 0, 0)[0], at(-0.8, 0, 0)[2]);
    g.tube([at(-0.8, 0, -wide(-0.8)), polar(t, wallAt(t, rimAt(t)) + 6, rimAt(t) - 1)], 0.09, 4, { kind: "wood", col: rgb("#c8b078") });
    lamps.put({ p: at(0, 0, y0 + H * 1.4), r: s.long * 0.36, col: AMBER[0], power: 0.55, when: wakesAt(200), by: `the airship from ${s.from}`, means: "company" });
    lamps.put({ p: add(land, [0, 2.4, 0]), r: 11, col: AMBER[2], power: 0.8, when: wakesAt(200), by: `the mast of the airship from ${s.from}`, means: "company" });
  }
};
