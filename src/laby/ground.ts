/** The sinkhole: its bed and islands, its walls and the forest on its rim, and what hangs and falls from them. */
import { add, curve, dice, fbm, mix, noise, polar, smooth, TAU, type V3 } from "./base";
import { GREENS, type Leaves } from "./leaves";
import { blend, type Grow, rgb, tone } from "./mesh";
import { bed, DISTRICTS, districtAt, RIM, VALLEY, valleyAt } from "./plan";

const STONE = rgb("#b9ab8e");
const DAMP = rgb("#6e7a68");
const MUD = rgb("#241f1a");
export const FALLS = Array.from({ length: 9 }, (_, k) => {
  const turn = 0.5 + (k / 9) * (TAU - 0.4) + (dice(k + 60) - 0.5) * 0.4;
  return { turn, w: 2 + dice(k + 61) * 3.6 };
});
/** The rim is never level: it rises in knuckles of rock, sags where water has worn it, and juts out. */
/**
 * Before the first view the rim is broken: an old gorge where a river once fell in comes down to the valley, and through
 * it one looks at the Tree from outside without any wall in the way. 1 in the middle of it, 0 beyond its sides.
 */
export const notchAt = (turn: number) => smooth(0.62, 0.36, Math.abs(((turn + Math.PI) % TAU + TAU) % TAU - Math.PI));
const ragged = (turn: number) => RIM + fbm(Math.sin(turn) * 3 + 7, 1, Math.cos(turn) * 3) * 46 + Math.sin(turn * 5 + 1.3) * 9;
export const rimAt = (turn: number) => mix(ragged(turn), 58 + fbm(turn * 9, 4, 1) * 14, notchAt(turn));
/** The land beyond the rim: a little below it at first, then rolling away. */
export const outerAt = (t: number, r: number, v: number) => {
  const land = mix(ragged(t), RIM - 10, Math.min(1, v * 3)) + noise(Math.sin(t) * 9, v * 5, Math.cos(t) * 9) * 7 * Math.min(1, v * 3) + fbm(r * 0.004 * Math.sin(t) + 3, 2, r * 0.004 * Math.cos(t)) * 40 * smooth(0.1, 0.5, v);
  // the floor of the gorge climbs gently away from the valley, its sides rise to the land
  // (at the rim it starts at the rim's own height there, so that the wall and the land beyond meet without a crack)
  const gorge = mix(58 + fbm(t * 9, 4, 1) * 14, 58 + (r - 330) * 0.06 + fbm(r * 0.02, t * 7, 3) * 8, smooth(0, 0.25, v));
  return mix(land, Math.min(land, gorge), notchAt(t));
};
/**
 * The wall is laid in beds of rock about 30 high, never level all round. Up each bed the face leans out over the valley,
 * so that its top hangs over its foot and throws a shadow; at its top it steps back into a ledge one can stand on.
 * How far differs from bed to bed and along the wall. `f` is how far up its bed a height is, `deep` how far it steps.
 */
export const bedOf = (turn: number, y: number) => {
  const yy = y + noise(turn * 3, 2, 1) * 22 + noise(turn * 13, 5, 3) * 5;
  const band = Math.floor(yy / 30);
  const f = yy / 30 - band;
  const deep = Math.max(0.5, 3 + 7 * noise(turn * 5 + band * 1.7, band * 0.9, 7));
  return { f, deep, band };
};
/** Caves in the wall's face: dark mouths, some low by the water, some high up; never in the gorge. */
const CAVES = Array.from({ length: 16 }, (_, k) => {
  const turn = 0.75 + (k / 16) * (TAU - 1.5) + (dice(k + 300) - 0.5) * 0.25;
  return { turn, y: 12 + dice(k + 301) ** 1.4 * 170, w: 6 + dice(k + 302) * 9, h: 5 + dice(k + 303) * 8, d: 8 + dice(k + 304) * 9 };
});
/** How deep a point of the wall lies inside a cave's mouth, 0 outside. */
export const caveAt = (turn: number, y: number) => {
  let most = 0;
  for (const c of CAVES) {
    const dt = ((((turn - c.turn) % TAU) + TAU * 1.5) % TAU) - Math.PI;
    const x = (dt * 330) / c.w;
    const z = (y - c.y) / c.h;
    if (Math.abs(x) > 2 || Math.abs(z) > 2) continue;
    most = Math.max(most, c.d * Math.exp(-(x * x * x * x) - z * z * z * z * 1.4));
  }
  return most;
};
/** Shelves and hollows in the wall, ledges and overhangs, caves, and an overhang under the rim. */
export const wallAt = (turn: number, y: number) => {
  const { f, deep } = bedOf(turn, y);
  // up the bed the face leans out by `deep`, at its top it steps back as far: a shelf, and under it a shadow
  const ledge = deep * (1 - smooth(0, 0.86, f)) + deep * smooth(0.87, 0.97, f);
  const top = rimAt(turn);
  const over = -12 * smooth(top - 40, top - 6, y) * (0.5 + 0.5 * noise(turn * 7, 3, 2));
  return valleyAt(turn, y) + ledge + fbm(turn * 9, y * 0.045, 3) * 11 + (y / RIM) * 10 + over + caveAt(turn, y);
};
/** The tops of the emergent giants beyond the rim: crowns there are borne by a trunk (a check asks). */
export const TALL: V3[] = [];
/** each district's moss on the valley floor, worked out once (it was again at every point of the floor) */
const MOSS_OF = new Map(DISTRICTS.map((d) => [d.id, tone(blend(rgb(d.moss), rgb("#3f7a3c"), 0.45), 0.7)] as const));
export const ground = (g: Grow, leaves: Leaves) => {
  TALL.length = 0;
  const N = 12;
  for (let k = 0; k < N; k++) {
    for (const [r0, r1, nv] of [
      [40, 190, 34],
      [190, 372, 40],
    ])
      g.sheet(
        30,
        nv,
        (u, v) => {
          const t = ((k + u) / N) * TAU;
          const r = mix(r0, r1, v);
          const p = polar(t, r, 0);
          return [p[0], bed(p[0], p[2]), p[2]];
        },
        {
          kind: "moss",
          flip: true,
          col: (_, __, p) => blend(MUD, MOSS_OF.get(districtAt([p[0], 30, p[2]]))!, smooth(-1.2, 1.4, p[1])),
        },
      );
    g.sheet(
      34,
      170,
      (u, v) => {
        const t = ((k + u) / N) * TAU;
        const y = mix(-10, rimAt(t), v);
        return polar(t, wallAt(t, y), y);
      },
      {
        kind: "rock",
        flip: true,
        // damp low down, paler up high; dark under each ledge's lip and in caves, earth and moss on the ledges
        col: (_, v, p) => {
          const t = Math.atan2(p[0], p[2]);
          const { f, deep } = bedOf(t, p[1]);
          const rock = blend(DAMP, STONE, smooth(0, 0.7, v) * 0.8 + noise(p[0] * 0.02, p[1] * 0.05, p[2] * 0.02) * 0.3);
          const under = smooth(0.55, 0.86, f) * (1 - smooth(0.86, 0.9, f)) * Math.min(1, deep / 6);
          const shelf = smooth(0.9, 0.95, f) * Math.min(1, deep / 4);
          const cave = Math.min(1, caveAt(t, p[1]) / 6);
          return tone(blend(rock, rgb("#2f3d22"), shelf * 0.8), (0.85 + noise(p[0] * 0.05, p[1] * 0.02, p[2] * 0.05) * 0.2) * (1 - under * 0.45) * (1 - cave * 0.8));
        },
      },
    );
    // over the rim and away: rolling jungle ground to the mist, never an edge (as many steps round as the wall has, so
    // that their edges are the same points)
    g.sheet(
      34,
      12,
      (u, v) => {
        const t = ((k + u) / N) * TAU;
        const r = wallAt(t, rimAt(t)) + v * v * 1500;
        return polar(t, r, outerAt(t, r, v));
      },
      // a forest floor, not a lawn: dark, mottled with litter and fern
      // farther out, beyond the last drawn crowns, it is the canopy seen from afar: mottled greens, lumps of crowns
      {
        kind: "moss",
        flip: true,
        col: (_, v, p) => {
          const floor = tone(blend(rgb("#24421f"), rgb("#4a4a24"), smooth(-0.3, 0.6, noise(p[0] * 0.05, 1, p[2] * 0.05))), 0.8 - v * 0.3);
          const crowns = tone(blend(rgb("#3d6a2c"), rgb("#6c8a3a"), smooth(-0.4, 0.6, noise(p[0] * 0.011, 3, p[2] * 0.011))), 0.75 + 0.25 * noise(p[0] * 0.04, 7, p[2] * 0.04));
          return blend(floor, crowns, smooth(0.15, 0.5, v));
        },
        far: [2, 2],
        dim: [4, 4],
      },
    );
  }
  // The jungle goes on beyond the rim: crowns on crowns to the mist, and here and there an emergent giant.
  for (let i = 0; i < 2400; i++) {
    const t = dice(i * 1.37 + 21) * TAU;
    // the first crowd thick near the rim, the rest evenly out to the haze
    const d = i < 1400 ? 12 + dice(i * 2.11 + 4) ** 1.6 * 820 : 120 + dice(i * 2.11 + 4) * 1180;
    const r = wallAt(t, rimAt(t)) + d;
    // crowns sit on the land, not above it: seen from the side no daylight shows under them
    const y0 = outerAt(t, r, Math.sqrt(d / 1500));
    // the floor of the gorge stays open, its sides are jungle
    if (notchAt(t) > 0.85 && dice(i + 0.5) < 0.8) continue;
    const big = 10 + dice(i + 5) * 14 + d * 0.012;
    const y = y0 + big * 0.3 + dice(i + 3) * 5;
    leaves.puff(polar(t, r, y), big, 10 + Math.round(big * 0.6), tone(GREENS[i % GREENS.length], 0.65 + dice(i + 6) * 0.25), i % 7 === 0 ? 1 : i % 3 ? 0 : 2, 120000 + i * 30, { size: Math.min(8, 4 + big * 0.18), sway: 0.15, low: 0.3, squash: 0.6 });
  }
  // Ferns and saplings thick on the ground of the gorge's sides close before the first view
  for (let i = 0; i < 3000; i++) {
    const t = (dice(i * 1.9 + 3) < 0.5 ? -1 : 1) * (0.15 + dice(i * 2.3 + 1) * 0.6);
    const w0 = wallAt(t, rimAt(t));
    const r = w0 + dice(i * 3.7 + 5) * 260;
    const y = outerAt(t, r, Math.sqrt(Math.max(0, r - w0) / 1500));
    leaves.put({ p: [Math.sin(t) * r, y + 0.5, Math.cos(t) * r], r: 2.5 + dice(i) * 3.5, n: [0, 1, 0], up: [0, 1, 0], col: tone(GREENS[(i * 3) % GREENS.length], 0.6 + dice(i + 1) * 0.35), form: [3, 4, 6, 0][i % 4], seed: 150000 + i, sway: 0.2 });
  }
  // The gorge's slopes are thick with growth: ferns, shrubs and young trees down to the valley
  for (let i = 0; i < 2600; i++) {
    const t = (dice(i * 3.1 + 7) - 0.5) * 1.9;
    const w0 = wallAt(t, rimAt(t));
    const r = w0 - 10 + dice(i * 1.7 + 2) ** 0.8 * 380;
    // on the ground as it is drawn (the same rings as the sheet), so that nothing sinks into it
    const y = outerAt(t, Math.max(r, w0), Math.sqrt(Math.max(0, r - w0) / 1500));
    const big = 4 + dice(i + 4) * 8;
    leaves.puff(polar(t, r, y + big * 0.8), big, 12 + Math.round(big * 1.4), tone(GREENS[(i * 7) % GREENS.length], 0.7 + dice(i) * 0.3), [0, 3, 4, 2, 1][i % 5], 140000 + i * 25, { size: 3.4, sway: 0.25, low: 0.6, squash: 0.7 });
  }
  // The gorge's floor is jungle too, low under the first view's line of sight, and beyond its eye into the haze
  for (let i = 0; i < 1000; i++) {
    const t = (dice(i * 4.3 + 11) - 0.5) * 1.1;
    const w0 = wallAt(t, rimAt(t));
    const r = w0 + 20 + dice(i * 2.9 + 5) * 1450;
    const y = outerAt(t, r, Math.sqrt((r - w0) / 1500));
    const big = r < 640 ? 5 + dice(i + 8) * 8 : 9 + dice(i + 8) * 13;
    leaves.puff(polar(t, r, y + big * 0.7), big, 10 + Math.round(big * 0.7), tone(GREENS[(i * 11) % GREENS.length], 0.65 + dice(i + 3) * 0.3), [0, 2, 1, 0][i % 4], 215000 + i * 23, { size: 5, sway: 0.15, low: 0.4, squash: 0.6 });
  }
  for (let i = 0; i < 120; i++) {
    // the last thirty stand in the gorge far out, behind the first view's eye, so that its horizon is broken by crowns
    const inGorge = i >= 90;
    const t = inGorge ? (dice(i * 5.3 + 2) - 0.5) * 0.8 : dice(i * 5.3 + 2) * TAU;
    const r = inGorge ? 720 + dice(i + 9) * 700 : wallAt(t, rimAt(t)) + 60 + dice(i + 9) * 600;
    if (!inGorge && notchAt(t) > 0.3) continue;
    const y0 = outerAt(t, r, Math.sqrt((r - wallAt(t, rimAt(t))) / 1500));
    const h = 60 + dice(i + 11) * 70;
    const top = polar(t + (dice(i) - 0.5) * 0.02, r + (dice(i + 1) - 0.5) * 8, y0 + h);
    TALL.push(top);
    g.tube([polar(t, r, y0 - 4), polar(t, r, y0 + h * 0.5), top], (u) => 3 - u * 1.8, 6, { kind: "bark", col: tone(rgb("#5a4a3a"), 0.9), far: [2, 1], dim: [3, 1] });
    for (let k = 0; k < 4; k++) leaves.puff(add(top, [Math.sin(k * 1.7 + i) * 12, (dice(i + k) - 0.3) * 8, Math.cos(k * 1.7 + i) * 12]), 13 + dice(i * 3 + k) * 8, 18, tone(GREENS[(i + k) % GREENS.length], 0.75), 0, 130000 + i * 40 + k, { size: 6, squash: 0.55, low: 0.4 });
  }
  // The forest on the rim, and what hangs from it down the wall.
  for (let i = 0; i < 260; i++) {
    const t = (i / 260) * TAU + dice(i) * 0.02;
    const d = 4 + dice(i + 0.4) * 60;
    // on the land at the rim (in the gorge that is its floor, far below the rim's height elsewhere)
    const p = polar(t, wallAt(t, rimAt(t)) + d, outerAt(t, wallAt(t, rimAt(t)) + d, Math.sqrt(d / 1500)) + 3 + dice(i + 9) * 6);
    leaves.puff(p, 9 + dice(i + 3) * 8, 20, tone(GREENS[i % GREENS.length], 0.8), i % 5 === 0 ? 1 : 0, 90000 + i * 40, { size: 5.6, sway: 0.2, low: 0.2 });
  }
  for (let i = 0; i < 300; i++) {
    const t = dice(i * 1.7 + 3) * TAU;
    const y1 = rimAt(t) - 6 - dice(i + 5) ** 2 * 170;
    const long = 18 + dice(i + 8) * 60;
    const n = Math.round(long / 5);
    for (let k = 0; k < n; k++) {
      const y = y1 - k * 5;
      if (y < 6) break;
      const q = t + Math.sin(k * 0.6 + i) * 0.008;
      const at = polar(q, wallAt(q, y) - 1.4, y);
      const nn: V3 = [-Math.sin(q), 0.35, -Math.cos(q)];
      leaves.put({ p: at, r: 3.6 + dice(i + k) * 1.8, n: nn, up: [-Math.sin(q) * 0.4, 1, -Math.cos(q) * 0.4], col: tone(GREENS[(i * 3) % GREENS.length], 0.5 + dice(i * 9 + k) * 0.35), form: 1, seed: i * 50 + k, sway: 0.25 });
    }
  }
  // Roots of the rim forest come down the wall like poured wax, and trees grow out of the rock and lean to the light.
  const BARK = rgb("#6b5644");
  for (let i = 0; i < 70; i++) {
    const t = dice(i * 2.9 + 11) * TAU;
    if (Math.abs(((t + Math.PI) % TAU) - Math.PI) < 1.3) continue;
    const top = rimAt(t) + 2;
    const long = 40 + dice(i + 12) * 130;
    const thick = 1.2 + dice(i + 13) ** 1.5 * 2.8;
    const pts: V3[] = [];
    for (let y = top; y > Math.max(4, top - long); y -= 3) {
      const q = t + Math.sin(y * 0.05 + i) * 0.012 + noise(y * 0.03, i, 1) * 0.02;
      pts.push(polar(q, wallAt(q, y) - thick * 0.4, y));
    }
    if (pts.length > 3) g.tube(pts, (u) => thick * (1.3 - u * 0.9) * (1 + 0.2 * Math.sin(u * 17 + i)), 7, { kind: "bark", col: tone(BARK, 0.8 + dice(i) * 0.3) });
  }
  for (let i = 0; i < 46; i++) {
    const t = dice(i * 3.7 + 5) * TAU;
    if (Math.abs(((t + Math.PI) % TAU) - Math.PI) < 1.3) continue;
    const y = 50 + dice(i + 21) * (rimAt(t) - 80);
    const foot = polar(t, wallAt(t, y) + 1, y);
    const inward: V3 = [-Math.sin(t), 0, -Math.cos(t)];
    const long = 24 + dice(i + 22) * 40;
    const side = (dice(i + 23) - 0.5) * 0.6;
    const bend = add(foot, add([inward[0] * long * 0.55 + inward[2] * side * long, long * 0.25, inward[2] * long * 0.55 - inward[0] * side * long], [0, 0, 0]));
    const head = add(foot, [inward[0] * long * 0.75 + inward[2] * side * long * 1.4, long * 0.8, inward[2] * long * 0.75 - inward[0] * side * long * 1.4]);
    const trunk = curve([foot, bend, head], 3);
    const r0 = 1.6 + dice(i + 24) * 1.8;
    g.tube(trunk, (u) => r0 * (1.25 - u * 0.75), 8, { kind: "bark", col: tone(BARK, 0.9) });
    for (let k = 0; k < 4; k++) {
      const a = dice(i * 5 + k) * TAU;
      const dd = 4 + dice(i + k * 3) * 9;
      const at = add(head, [Math.sin(a) * dd, (dice(i + k) - 0.3) * 6, Math.cos(a) * dd]);
      leaves.puff(at, 5 + dice(i * 3 + k) * 6, 16, tone(GREENS[(i + k) % GREENS.length], 0.85), k === 3 ? 1 : 0, 95000 + i * 50 + k * 9, { size: 3.6, squash: 0.6, low: 0.5 });
    }
    // and its roots grip the rock below it
    for (let k = 0; k < 3; k++) {
      const pts: V3[] = [];
      for (let d = 0; d < 26; d += 3) {
        const q = t + (k - 1) * 0.012 * (1 + d * 0.08);
        pts.push(polar(q, wallAt(q, y - d) - 0.3, y - d));
      }
      g.tube(pts, (u) => r0 * 0.5 * (1 - u * 0.8), 5, { kind: "bark", col: tone(BARK, 0.8) });
    }
  }
  // The wall is never bare rock: shrubs, ferns and young trees sit on its ledges, and roots grip the rock below them.
  /** The height of a bed's shelf at a turn: where `f` is `at` in the band. */
  const shelfY = (t: number, band: number, at: number) => (band + at) * 30 - noise(t * 3, 2, 1) * 22 - noise(t * 13, 5, 3) * 5;
  for (let i = 0; i < 4200; i++) {
    const t = dice(i * 4.3 + 17) * TAU;
    if (notchAt(t) > 0.5) continue;
    const top = rimAt(t) - 8;
    const band = Math.floor(dice(i * 1.9 + 3) * (top / 30 + 1));
    const y = shelfY(t, band, 0.93);
    if (y < 3 || y > top) continue;
    const { deep } = bedOf(t, y);
    if (deep < 2.2) continue;
    // on the shelf, between its lip and the rock behind
    const r = wallAt(t, y) - 0.4 - dice(i + 7) * deep * 0.5;
    const c = tone(GREENS[(i * 5) % GREENS.length], 0.6 + dice(i + 2) * 0.3);
    if (i % 3 === 0) {
      const big = 2.2 + dice(i + 5) * Math.min(6, deep * 0.8);
      leaves.puff(polar(t, r - big * 0.2, y + big * 0.55), big, 8 + Math.round(big * 1.6), c, [0, 1, 4, 3, 1][i % 5], 160000 + i * 21, { size: 2.6, sway: 0.2, low: 0.5, squash: 0.65 });
    } else leaves.put({ p: polar(t, r, y + 0.3), r: 1.6 + dice(i) * 2.4, n: [-Math.sin(t) * 0.5, 1, -Math.cos(t) * 0.5], up: [0, 1, 0], col: c, form: [3, 4, 6, 3][i % 4], seed: 260000 + i, sway: 0.25 });
    // and from some ledges roots grip down the face below, following the rock
    if (i % 23 === 0) {
      const long = 8 + dice(i + 11) * 22;
      const pts: V3[] = [];
      for (let d = 0; d <= long; d += 2) {
        const q = t + Math.sin(d * 0.21 + i) * 0.006;
        pts.push(polar(q, wallAt(q, y - d) - 0.35, y - d));
      }
      if (pts.length > 2) g.tube(pts, (u) => 0.45 * (1 - u * 0.85), 4, { kind: "bark", col: tone(rgb("#5e4a38"), 0.85), far: [2, 2], dim: [0, 0] });
    }
  }
  // and a few ferns in the cracks of the face between, low down where it is wet
  for (let i = 0; i < 1400; i++) {
    const t = dice(i * 2.9 + 61) * TAU;
    if (notchAt(t) > 0.5) continue;
    const y = 4 + dice(i * 1.3 + 9) ** 1.8 * (rimAt(t) - 10);
    if (bedOf(t, y).f > 0.84) continue;
    const r = wallAt(t, y) - 0.5;
    const c = tone(GREENS[(i * 3) % GREENS.length], 0.55 + dice(i + 4) * 0.35);
    leaves.put({ p: polar(t, r, y), r: 1.4 + dice(i) * 2, n: [-Math.sin(t), 0.45 + dice(i + 2) * 0.4, -Math.cos(t)], up: [0, 1, 0], col: c, form: [3, 4, 6, 3][i % 4], seed: 270000 + i, sway: 0.25 });
  }
  // and on the land beyond the rim, ferns and saplings between the great crowns
  for (let i = 0; i < 1800; i++) {
    const t = dice(i * 2.7 + 41) * TAU;
    const w0 = wallAt(t, rimAt(t));
    const d = 10 + dice(i * 3.1 + 7) ** 1.3 * 500;
    const y = outerAt(t, w0 + d, Math.sqrt(d / 1500));
    leaves.puff(polar(t, w0 + d, y + 2), 4 + dice(i) * 5, 12, tone(GREENS[(i * 7) % GREENS.length], 0.6 + dice(i + 9) * 0.3), [3, 0, 4, 2][i % 4], 170000 + i * 19, { size: 3.2, sway: 0.15, low: 0.7, squash: 0.55 });
  }
  // Ferns, reeds and lilies on the islands and at the water's edge.
  for (let i = 0; i < 2600; i++) {
    const t = dice(i * 1.13) * TAU;
    const r = mix(62, VALLEY - 12, Math.sqrt(dice(i * 2.31 + 1)));
    const p = polar(t, r, 0);
    const y = bed(p[0], p[2]);
    if (y < -0.7) continue;
    const wet = y < 0.7;
    const c = GREENS[Math.floor(dice(i + 3) * GREENS.length)];
    leaves.put({ p: [p[0], y - 0.1, p[2]], r: wet ? 2.2 + dice(i) * 1.6 : 1.8 + dice(i) * 2.6, n: [0, 1, 0], up: [0, 1, 0], col: tone(c, 0.7 + dice(i + 7) * 0.4), form: wet ? 6 : i % 3 ? 3 : 4, seed: i, sway: 0.2 });
  }
};
