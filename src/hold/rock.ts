/** What was cut from the mountain and what was left of it: cliffs, walls, towers, gates, ramps, paving; and the land in its snow. */
import * as THREE from "three";
import { choose, clamp, dice, mix, RAD, reach, smooth, toLine, type P3, type XZ } from "./base";
import { BARE, Kit, WINDOWS, type Stuff, type V3 } from "./kit";
import {
  at,
  BASE,
  BOUNDS,
  C,
  depth,
  edge,
  floorOf,
  from,
  mountain,
  PARAPET,
  polar,
  radial,
  RIVER,
  riverAt,
  SPOTS,
  WALL,
  wild,
  type Tier,
} from "./land";
import {
  GATES,
  INCLINES,
  LIFT,
  LOTS,
  LANES,
  LANDING,
  onRamp,
  outward,
  RAMP_LINES,
  RAMPS,
  ROADS,
  STREAMS,
  STREET,
  STREET_LINES,
  STREETS,
  streetOff,
  TOWERS,
  TRACK,
  WALKED,
  type Gate,
  type Lot,
  type Tower,
  SNOWWAY,
} from "./plan";
import { CHART, CHART_HIGH, chartUniforms, HASH, holed, SPAN, wintry, type Weather } from "./stuff";

export const shade = (c: string, by: number) =>
  `#${new THREE.Color(c).multiplyScalar(by).getHexString()}`;
export const blend = (a: string, b: string, t: number) =>
  `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;

/** Basalt, from wet to dry. */
export const BASALT = ["#343a47", "#3d4350", "#474d5a", "#2f3541", "#505663"] as const;
export const IRON = "#565c66";
export const COPPER = "#c27a4c";
export const PATINA = "#5fa391";
export const LARCH = "#8a6242";
export const BONE = "#e4d8bd";
export const ROSE = "#ff8f86";
export const COLD = "#7fd2ff";
/** The cloth of the four levels. */
export const COLOURS = ["#b0573a", "#a8323a", "#2f7f86", "#7a5fd0"] as const;

/** One six-sided column of the rock, cut off at the top, straight or at a slant. */
export const column = (
  k: Kit,
  x: number,
  z: number,
  y0: number,
  y1: number,
  r: number,
  col: string,
  { turn = 0, tilt = 0, stuff = "stone" as Stuff, top = 1, cap = "", style = BARE } = {},
) => {
  const P = (i: number, s: number): XZ => {
    const a = turn + (i / 6) * Math.PI * 2;
    return [x + Math.sin(a) * r * s, z + Math.cos(a) * r * s];
  };
  const lean = dice(x * 3.1 + z) * 6;
  const Y = (i: number) => y1 + tilt * Math.sin(turn + (i / 6) * Math.PI * 2 + lean);
  const rim: V3[] = [];
  for (let i = 0; i < 6; i++) {
    const [a, b] = [P(i, 1), P(i + 1, 1)];
    const [c, d] = [P(i, top), P(i + 1, top)];
    const m = Math.max(1, Math.round((y1 - y0) / 1.75));
    k.quad(
      stuff,
      [
        [a[0], y0, a[1]],
        [b[0], y0, b[1]],
        [d[0], Y(i + 1), d[1]],
        [c[0], Y(i), c[1]],
      ],
      col,
      undefined,
      [
        [i, 0],
        [i + 1, 0],
        [i + 1, m],
        [i, m],
      ],
      style,
    );
    rim.push([c[0], Y(i), c[1]]);
  }
  k.lid(stuff, rim, cap || shade(col, 1.12));
  k.lid(stuff, Array.from({ length: 6 }, (_, i): V3 => {
    const p = P(5 - i, 1);
    return [p[0], y0, p[1]];
  }), shade(col, 0.7));
};
/** A crystal: six sides, a waist, and a point that isn't in the middle. */
export const shard = (
  k: Kit,
  p: P3,
  dir: P3,
  long: number,
  r: number,
  col: string,
  stuff: Stuff = "ice",
) => {
  const l = Math.hypot(...dir) || 1;
  const d = dir.map((v) => (v / l) * long);
  const to = (t: number): V3 => [p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t];
  k.tube(stuff, [to(0), to(0.18), to(0.72), to(1)], [r * 0.7, r, r * 0.82, 0.01], [col, col, shade(col, 1.25), shade(col, 1.25)], 6);
};

/** A splinter of the rock that stands on its broad end: six-sided below, and drawn out to an edge that leans over. */
export const horn = (k: Kit, [x, y, z]: P3, face: number, r: number, h: number, lean: number, col: string, stuff: Stuff = "stone") => {
  const ring = (f: number, w: number, d: number): V3[] =>
    [[-1, 0.2], [-0.5, 1], [0.5, 1], [1, 0.2], [0.55, -0.8], [-0.55, -0.8]].map(([u, v]): V3 => [u * r * w, f * h, v * r * d + Math.sin(f * 2.4) * lean * h * 0.4]);
  k.at(x, y, z, face, () => {
    const rings = [ring(0, 1, 1), ring(0.3, 0.78, 0.74), ring(0.66, 0.42, 0.38), ring(1, 0.03, 0.03)];
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 6; j++) {
        const n = (j + 1) % 6;
        k.quad(stuff, [rings[i][n], rings[i][j], rings[i + 1][j], rings[i + 1][n]], j % 2 ? col : shade(col, 1.12));
      }
    k.lid(stuff, rings[0], col);
  });
};

/** Openings in a wall: for gates, tracks and streams. How much of the wall is missing at an angle: from, to, over its ground. */
interface Hole {
  tier: number;
  turn: number;
  half: number;
  low: number;
  high: number;
}
const inDegrees = (tier: number, turn: number, units: number) =>
  units / edge(tier, turn) / RAD;
export const HOLES: readonly Hole[] = [
  // Where the goods lift comes up, the wall of Northhead is open to its deck.
  { tier: LIFT.tier + 1, turn: LIFT.turn, half: inDegrees(LIFT.tier + 1, LIFT.turn, 1.6), low: -0.4, high: 3.6 },
  ...GATES.map((g) => ({
    ...{ tier: g.tier, turn: g.turn, half: inDegrees(g.tier, g.turn, g.wide / 2 + 0.9) },
    ...{ low: -0.4, high: g.high },
  })),
  ...INCLINES.map((q) => ({
    ...{ tier: q.tier + 1, turn: q.turn },
    ...{ half: inDegrees(q.tier + 1, q.turn, TRACK / 2 + 0.3), low: -1.8, high: 4.4 },
  })),
  ...STREAMS.map((r) => {
    const end = r.pts[r.pts.length - 1];
    const { turn } = polar(end[0], end[2]);
    const { tier } = from(...at(from(r.pts[3][0], r.pts[3][2]).tier, turn, 4));
    return { tier, turn, half: inDegrees(tier, turn, 1.7), low: -1, high: 1.6 };
  }),
];
const holeAt = (tier: number, turn: number) =>
  HOLES.find((h) => h.tier === tier && Math.abs(h.turn - turn) < h.half);

/** Over the ground of its terrace: what one walks on along the top of a wall. */
export const WALK = PARAPET.map((p) => p - 1.7);

/** Every wall as a row of columns, a walk behind them, and the cliff under it. */
export function walls(k: Kit) {
  k.folk = 0;
  for (const tier of [0, 1, 2, 3] as const) {
    const line = WALKED[tier];
    const end = line[line.length - 1].s;
    const pace = 1.52;
    let i = 0;
    for (let s = 0; s <= end; s += pace) {
      while (i < line.length - 2 && line[i + 1].s < s) i++;
      const turn = line[i].turn;
      const n = tier * 1000 + Math.round(s / pace);
      const q = (j: number) => dice(n * 2.3 + j);
      const r = edge(tier, turn);
      const base = BASE[tier];
      const hole = holeAt(tier, turn);
      const foot = (x: number, z: number) =>
        tier ? floorOf(tier - 1, x, z) - 1.2 : mountain(x, z) - 3;
      const top = base + PARAPET[tier] + (n % 2 ? 0 : -0.95) + q(1) * 0.3;
      const col = shade(choose(BASALT, n * 1.7), 0.85 + q(2) * 0.35);
      const out = r - 0.72 + (q(3) - 0.5) * 0.36;
      const [x, z] = radial(turn, out);
      const [gx, gz] = radial(turn, r + 0.6);
      const y0 = foot(gx, gz);
      const spin = outward(turn) + (q(4) - 0.5) * 0.5;
      if (hole) {
        column(k, x, z, y0, base + hole.low, 0.98, col, { turn: spin });
        if (hole.high < PARAPET[tier] - 0.5 && hole.high > 2)
          column(k, x, z, base + hole.high, top, 0.98, col, { turn: spin });
      } else column(k, x, z, y0, top, 0.98 + q(5) * 0.12, col, { turn: spin, tilt: 0.05 });
      // A second row, broken off at any height: that is how the rock looks where it was split.
      if (q(6) > 0.34) {
        const [a, b] = radial(turn, r + 0.12 + q(7) * 0.3);
        const cut = mix(y0 + 2, base - 0.6, q(8) ** 0.7);
        const ramp = onRamp(...radial(turn, r + 1));
        // Not before the front of a house cut into the cliff below.
        const house = LOTS.some((l) => l.row === "cliff" && l.tier === tier - 1 && Math.abs(l.x - a) < 6 && Math.abs(l.z - b) < 6 && reach(l, a, b) < 1.6);
        if (!hole && !house && (ramp === null || cut < ramp - 0.4))
          column(k, a, b, y0, cut, 0.8 + q(9) * 0.2, shade(col, 0.9), { turn: spin + 0.4, tilt: 0.22 });
      }
      // The wall itself, and the walk on it.
      const [wx, wz] = radial(turn, r - 0.9 - (WALL[tier] - 0.9) / 2);
      k.at(wx, base, wz, outward(turn), () => {
        const w = pace + 0.35;
        const d = WALL[tier] - 0.9;
        const low = hole ? hole.high : -1.4;
        if (low < WALK[tier] - 0.3)
          k.box("stone", 0, low, 0, w, WALK[tier] - low, d, shade("#59606c", 0.9 + q(10) * 0.2));
      });
    }
    // Behind the columns the rock is whole.
    for (let j = 0; j < line.length - 1; j += 24) {
      const [a, b] = [line[j].turn, line[Math.min(line.length - 1, j + 24)].turn];
      const P = (t: number, y: number): V3 => {
        const [x, z] = radial(t, edge(tier, t) - 0.95);
        return [x, y, z];
      };
      const [lo, hi] = [tier ? BASE[tier - 1] - 1 : BASE[0] - 26, BASE[tier] - 0.4];
      k.quad("stone", [P(a, lo), P(b, lo), P(b, hi), P(a, hi)], "#262b35");
    }
  }
}
/** Crystals that go through the wall: blue where they drink the cold, rose where they give it back as warmth. */
export const CRYSTALS: readonly { tier: Tier; turn: number; seed: number }[] = [0, 1, 2, 3].flatMap((tier) => {
  const line = WALKED[tier];
  const all: { tier: Tier; turn: number; seed: number }[] = [];
  // Not one every so many units, like a fence: in twos and threes, with stretches of bare wall between.
  for (let s = 5, j = 0; s < line[line.length - 1].s - 3; s += 3.4 + dice(tier * 97 + j++ * 1.37) ** 1.6 * 13) {
    const { turn } = line.find((q) => q.s >= s)!;
    // Not where the wall is open for a track, nor so near it that a crystal beside the first would stand in the opening.
    const off = 2.4 / (edge(tier, turn) * RAD);
    if (holeAt(tier, turn) || holeAt(tier, turn - off) || holeAt(tier, turn + off) || TOWERS.some((t) => t.tier === tier && Math.abs(t.s - s) < t.r + 1)) continue;
    // Nor beside a gate, where the wall's face turns into the gatehouse.
    if (GATES.some((g) => g.tier === tier && Math.abs(g.turn - turn) * RAD * edge(tier, turn) < g.wide / 2 + 2.6)) continue;
    all.push({ tier: tier as Tier, turn, seed: tier * 200 + all.length });
  }
  return all;
});
export function crystals(k: Kit) {
  for (const { tier, turn, seed } of CRYSTALS) {
    const a = outward(turn);
    const [ox, oz] = [Math.sin(a), Math.cos(a)];
    const r = edge(tier, turn);
    const q = (j: number) => dice(seed * 3.9 + j);
    for (let i = 0; i < 6; i++) {
      const big = i ? 0.3 + q(i + 9) * 0.34 : 1;
      const up = BASE[tier] - (tier ? 1.4 : 3.4) - (i ? q(i) * 1.3 : 0);
      const side = i ? (q(i + 5) - 0.5) * 1.5 : 0;
      const [x, z] = radial(turn, r - 0.5);
      const p: P3 = [x + oz * side, up, z - ox * side];
      const tilt = (q(i + 13) - 0.5) * (i ? 0.7 : 0.3);
      shard(k, p, [ox * 0.55 + oz * tilt, 1.1 + q(i + 3) * 0.4, oz * 0.55 - ox * tilt], 5 * big, 0.62 * big ** 0.7, blend(COLD, "#e8fbff", q(i + 7) * 0.5));
      // On the inside it stands out of the wall over the street, and glows.
      // Its root is in the middle of the wall, and it is that much longer: it grows out of the stone, wherever the face is.
      const deep = WALL[tier] * 0.45;
      const [u, v] = radial(turn, r - WALL[tier] + deep);
      // Its root under the walk on the wall, however low that is (Northhead's is under a unit).
      const y = BASE[tier] + WALK[tier] * 0.5 + (i ? (q(i + 11) - 0.5) * Math.min(0.8, WALK[tier] * 0.6) : 0);
      // Only where the wall behind this one is whole, not open for a stream or a track.
      const [px, pz] = [u + oz * side * 0.7, v - ox * side * 0.7];
      const own = polar(px, pz).turn;
      const m = 1.1 / (edge(tier, own) * RAD);
      if (holeAt(tier, own) || holeAt(tier, own - m) || holeAt(tier, own + m)) continue;
      shard(k, [px, y, pz], [-ox + oz * side * 0.35, 0.5, -oz - ox * side * 0.35], 2.1 * big + deep, 0.34 * big, ROSE, "glow");
    }
  }
}

/** A bundle of columns: the shaft, a ring of slimmer ones round its head, and a fire of crystal under its roof. */
export function tower(k: Kit, t: Tower) {
  const { tier, x, z, r } = t;
  const base = BASE[tier];
  const q = (j: number) => dice(t.seed * 5.7 + j);
  const top = base + t.high;
  const [fx, fz] = radial(t.turn, edge(tier, t.turn) + r);
  const foot = (tier ? floorOf(tier - 1, fx, fz) : mountain(fx, fz)) - 2.4;
  const col = shade(choose(BASALT, t.seed), 0.95 + q(1) * 0.2);
  k.seed = t.seed;
  k.folk = 5;
  k.own("", [x, base, z], () => {
    const face = outward(t.turn);
    column(k, x, z, foot, top, r * 0.92, col, { turn: face, style: WINDOWS });
    k.folk = 0;
    // Six more round it, each broken off where it likes, the outer ones lowest.
    for (let i = 0; i < 6; i++) {
      const a = face + (i / 6) * Math.PI * 2 + Math.PI / 6;
      const [px, pz] = [x + Math.sin(a) * r * 0.78, z + Math.cos(a) * r * 0.78];
      const out = Math.cos(a - face);
      const h = top - t.high * mix(0.1, 0.55, (out + 1) / 2 + (q(i + 3) - 0.5) * 0.3);
      column(k, px, pz, foot, h, r * 0.5, shade(col, 0.82 + q(i + 9) * 0.3), { turn: face, tilt: r * 0.16 });
    }
    // The head goes out over the shaft and carries a crown of split columns that lean outwards.
    k.lathe("stone", x, top - 1.5, z, [[r * 0.9, 0], [r * 1.34, 1.1], [r * 1.34, 1.7], [0, 1.7]], 6, shade(col, 1.12), BARE, face);
    for (let i = 0; i < 6; i++) {
      const a = face + (i / 6) * Math.PI * 2 + Math.PI / 6;
      const h = 1.8 + q(i + 20) * 1.5 + (i % 2 ? 0 : 1);
      const [dx, dz] = [Math.sin(a), Math.cos(a)];
      // Split along the grain: each a wedge, its flat side in.
      horn(k, [x + dx * r * 1.02, top + 0.1, z + dz * r * 1.02], a, r * 0.3, h + 0.5, 0.3, shade(col, 1.05));
    }
    // What stands on its head differs, as the towers were built in different years: a fire of crystal, a pointed cap
    // with a pennant, a watchman's hut, or a beacon basket.
    const kind = Math.floor(q(30) * 4);
    if (kind === 0) {
      k.drum("metal", x, top + 0.2, z, 0.5, 0.5, 6, IRON);
      shard(k, [x, top + 0.5, z], [0, 1, 0], 1.9, 0.42, t.seed % 3 ? ROSE : "#ffc070", "glow");
    } else if (kind === 1) {
      k.lathe("plain", x, top + 0.2, z, [[r * 0.42, 0], [r * 0.42, 0.5], [0, 2.6 + q(31)]], 6, shade("#4a5468", 0.9 + q(32) * 0.3), BARE, face);
      k.beam("metal", [x, top + 2.6, z], [x, top + 4, z], 0.04, IRON, 4);
      k.quad("plain", [[x, top + 3.95, z], [x + Math.cos(face) * 0.9, top + 3.75, z - Math.sin(face) * 0.9], [x + Math.cos(face) * 0.9, top + 3.6, z - Math.sin(face) * 0.9], [x, top + 3.45, z]], COLOURS[tier]);
    } else if (kind === 2) {
      k.at(x, top + 0.2, z, face, () => {
        k.box("plain", 0, 0, -r * 0.15, 0.9, 1.2, 0.8, shade(LARCH, 0.8));
        k.box("glow", 0, 0.55, -r * 0.15 + 0.41, 0.3, 0.3, 0.02, "#ffc27a");
        k.lathe("plain", 0, 1.2, -r * 0.15, [[0.75, 0], [0, 0.6]], 4, "#5a5048", BARE, Math.PI / 4);
      });
    } else {
      for (let i = 0; i < 3; i++) {
        const a = face + (i / 3) * Math.PI * 2;
        k.beam("metal", [x + Math.sin(a) * 0.5, top + 0.2, z + Math.cos(a) * 0.5], [x + Math.sin(a) * 0.25, top + 1.3, z + Math.cos(a) * 0.25], 0.05, IRON, 4);
      }
      k.lathe("metal", x, top + 1.2, z, [[0.12, 0], [0.42, 0.45], [0.38, 0.5], [0.08, 0.06]], 8, IRON);
      k.ball("glow", x, top + 1.55, z, 0.26, "#ff9a4a", 6, 0.8);
    }
    if (t.gate) {
      // Beside a gate hang the colours of the level one comes to.
      const c = COLOURS[tier];
      for (const [w, o] of [[1, 1], [0.6, -1]] as const) {
        const [bx, bz] = [Math.sin(face) * o, Math.cos(face) * o];
        k.at(x + bx * r * 1.36, top - 1.8, z + bz * r * 1.36, o > 0 ? face : face + Math.PI, () => {
          k.beam("metal", [-0.8 * w, 0, 0], [0.8 * w, 0, 0], 0.07, IRON, 4);
          k.box("plain", 0, -4.6 * w, 0.03, 1.3 * w, 4.6 * w, 0.08, c);
          // The level's mark: the crystal of the walls, six-sided, in bone.
          for (let i = 0; i < 6; i++) {
            const [a, b] = [(i / 6) * Math.PI * 2, ((i + 1) / 6) * Math.PI * 2];
            k.beam("plain", [Math.sin(a) * 0.32 * w, -3.2 * w + Math.cos(a) * 0.5 * w, 0.1], [Math.sin(b) * 0.32 * w, -3.2 * w + Math.cos(b) * 0.5 * w, 0.1], 0.04 * w, BONE, 4);
          }
          k.beam("plain", [0, -3.75 * w, 0.1], [0, -2.65 * w, 0.1], 0.03 * w, BONE, 4);
        });
      }
    }
  });
}
/** Where one comes through a wall: a mouth in the rock with teeth, open by day and night, and a lamp on each side. */
export function gate(k: Kit, g: Gate) {
  const { tier, turn, wide: w, high: h } = g;
  const base = BASE[tier];
  const r = edge(tier, turn);
  const [x, z] = radial(turn, r - WALL[tier] / 2);
  k.seed = turn;
  k.at(x, base, z, outward(turn), () => {
    const d = WALL[tier];
    const col = BASALT[2];
    k.box("stone", 0, -0.5, 0, w + 2, 0.56, d + 1.4, shade(col, 1.05));
    for (const s of [-1, 1]) {
      // Three columns make a jamb, the front one highest.
      column(k, s * (w / 2 + 0.55), d / 2 + 0.2, -0.4, h + 2.2, 0.62, shade(col, 1.1), { tilt: 0.12 });
      column(k, s * (w / 2 + 0.55), -d / 2 - 0.1, -0.4, h + 1, 0.6, shade(col, 1.0), { tilt: 0.12 });
      k.box("stone", s * (w / 2 + 0.55), 0, 0, 0.9, h + 0.2, d, shade(col, 0.9));
      k.beam("metal", [s * (w / 2 + 0.5), h * 0.62, d / 2 + 0.7], [s * (w / 2 + 0.5), h * 0.62, d / 2 + 1.35], 0.07, IRON, 4);
      shard(k, [s * (w / 2 + 0.5), h * 0.62 - 0.7, d / 2 + 1.35], [0, 1, 0], 0.95, 0.24, "#ffb978", "glow");
      // The leaves stand open against the way in: larch with iron over it.
      k.at(s * (w / 2 - 0.12), 0.08, -d / 2 - 0.1, s * -1.36, () => {
        k.box("plain", (-s * w) / 4, 0, 0, w / 2, h * 0.86, 0.24, LARCH);
        for (const y of [0.18, 0.5, 0.8])
          k.box("metal", (-s * w) / 4, h * 0.86 * y - 0.1, 0, w / 2 + 0.04, 0.2, 0.32, IRON);
      });
    }
    // Over it a stone cut like a wedge, and the grille that can fall.
    k.box("stone", 0, h, 0, w + 2.2, 1.7, d + 0.9, shade(col, 1.16), BARE, 0.82);
    const n = Math.round(w / 0.62);
    for (let i = 0; i <= n; i++)
      k.beam("metal", [mix(-w / 2, w / 2, i / n), h + 0.3, d * 0.22], [mix(-w / 2, w / 2, i / n), h - 1.05, d * 0.22], 0.07, IRON, 4);
    k.beam("metal", [-w / 2, h - 0.55, d * 0.22], [w / 2, h - 0.55, d * 0.22], 0.08, IRON, 4);
    // The higher the level, the more it is worth looking at.
    if (tier) {
      k.box("plain", 0, h + 0.35, d / 2 + 0.52, w * 0.62, 1, 0.1, COLOURS[tier]);
      for (const s of [-1, 0, 1]) shard(k, [s * w * 0.3, h + 1.6, d / 2], [s * 0.3, 1, 0.1], 0.9 + tier * 0.4, 0.2 + tier * 0.05, COLD);
    }
  });
}

/** Solid stone up the cliff, with columns for its outer face and, on stairs, a step for every step. */
export function ramps(k: Kit) {
  k.folk = 0;
  for (const r of RAMPS) {
    const line = RAMP_LINES.get(r.id)!;
    const n = r.kind === "stair" ? 2 : 4;
    const P = (turn: number, off: number, y: number): V3 => {
      const [x, z] = at(r.tier, turn, off);
      return [x, y, z];
    };
    const [i0, i1] = [-0.3, 0.35 + r.wide];
    for (let i = 0; i < line.length - 1; i += n) {
      const [p, q] = [line[i], line[Math.min(line.length - 1, i + n)]];
      // Left to right as one looks at it from the city.
      const [l, m] = p.turn < q.turn ? [p, q] : [q, p];
      const flat = r.kind === "stair";
      const [yl, ym] = flat ? [Math.max(p.p[1], q.p[1]), Math.max(p.p[1], q.p[1])] : [l.p[1], m.p[1]];
      const foot = Math.min(floorOf(r.tier, l.p[0], l.p[2]), floorOf(r.tier, m.p[0], m.p[2])) - 1;
      const col = shade("#8d8b88", 0.88 + dice(i * 1.7 + r.from) * 0.24);
      k.quad("stone", [P(l.turn, i1, yl), P(m.turn, i1, ym), P(m.turn, i0, ym), P(l.turn, i0, yl)], col);
      k.quad("stone", [P(l.turn, i1, foot), P(m.turn, i1, foot), P(m.turn, i1, ym), P(l.turn, i1, yl)], shade(col, 0.7));
      // The end one sees: a riser, or the flank at the foot and at the gate.
      const up = p.turn < q.turn ? m : l;
      const lo = p.turn < q.turn ? l : m;
      k.quad("stone", [P(lo.turn, i1, foot), P(lo.turn, i0, foot), P(lo.turn, i0, flat ? yl : lo.p[1]), P(lo.turn, i1, flat ? yl : lo.p[1])], shade(col, 0.86));
      k.quad("stone", [P(up.turn, i1, foot), P(up.turn, i0, foot), P(up.turn, i0, flat ? yl : up.p[1]), P(up.turn, i1, flat ? yl : up.p[1])], shade(col, 0.86));
    }
    // Its outer side: columns to hold on to, higher and lower by turns.
    const total = line[line.length - 1].s;
    for (let s = 1.6, i = 0, j = 0; s < total + 0.2; s += 1.06, j++) {
      while (i < line.length - 2 && line[i + 1].s < s) i++;
      const { turn, p } = line[i];
      const [x, z] = at(r.tier, turn, i1 + 0.12);
      const y = floorOf(r.tier, x, z);
      column(k, x, z, y - 1, p[1] + (j % 2 ? 0.75 : 0.45), 0.62, shade(choose(BASALT, j + r.from), 1.0 + dice(j * 3 + r.to) * 0.25), { turn: outward(turn), tilt: 0.04 });
    }
    // And across the end of the even place before the gate.
    const { turn, p } = line[line.length - 1];
    const way = Math.sign(r.to - r.from);
    for (let o = 0.4; o <= i1; o += 1) {
      const [x, z] = at(r.tier, turn + (way * 0.5) / edge(r.tier + 1, turn) / RAD, o);
      column(k, x, z, floorOf(r.tier, x, z) - 1, p[1] + 1, 0.62, BASALT[1], { turn: outward(turn) });
    }
  }
}
/** The roads from the land to the outer gates, on banks of rubble with a kerb. */
export function roads(k: Kit) {
  k.folk = 0;
  for (const r of ROADS) {
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [p, q] = [r.pts[i], r.pts[i + 1]];
      const a = Math.atan2(q[0] - p[0], q[2] - p[2]);
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const S = ([x, y, z]: P3, side: number, up: number): V3 => [x + c * side, y + up, z - s * side];
      const h = r.wide / 2;
      const low = (p_: P3, side: number) => mountain(...([p_[0] + c * side, p_[2] - s * side] as XZ)) - 1.5 - p_[1];
      const col = shade("#7b7f88", 0.86 + dice(i * 2.3 + r.wide) * 0.26);
      k.quad("stone", [S(p, h, 0), S(q, h, 0), S(q, -h, 0), S(p, -h, 0)].reverse() as [V3, V3, V3, V3], col);
      for (const e of [-1, 1]) {
        const w = h + 0.4;
        const quad: [V3, V3, V3, V3] = [S(p, e * h, 0), S(q, e * h, 0), S(q, e * (w + 1.2), low(q, e * (w + 1.2))), S(p, e * (w + 1.2), low(p, e * (w + 1.2)))];
        k.quad("stone", e > 0 ? quad : (quad.reverse() as typeof quad), BASALT[1]);
        const deep = p[1] - mountain(p[0], p[2]);
        const at_ = S(p, e * (h + 0.1), 0);
        if (i % 2 === 0 && deep > 1.2 && toLine(SNOWWAY, at_[0], at_[2]) > 3.8) {
          column(k, at_[0], at_[2], p[1] - 1, p[1] + (i % 4 ? 0.7 : 1.05), 0.5, BASALT[2], { turn: a });
        }
      }
      // Poles with a lamp show the way when the snow is deep.
      if (i % 12 === 9) {
        const b = S(p, h + 0.7, 0);
        k.beam("plain", [b[0], p[1] - 1.4, b[2]], [b[0], p[1] + 2.6, b[2]], 0.09, LARCH, 5);
        shard(k, [b[0], p[1] + 2.5, b[2]], [0, 1, 0], 0.6, 0.17, "#ffb978", "glow");
      }
    }
  }
  // The caravans' way over the snow, trodden hard, with a cairn here and there.
  for (let i = 0; i < SNOWWAY.length - 1; i++) {
    const [p, q] = [SNOWWAY[i], SNOWWAY[i + 1]];
    const a = Math.atan2(q[0] - p[0], q[2] - p[2]);
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const S = ([x, y, z]: P3, side: number, up = 0): V3 => [x + c * side, y + up, z - s * side];
    const foot = (o: P3, side: number): V3 => ((v) => [v[0], Math.min(o[1] - 0.05, mountain(v[0], v[2]) - 0.6), v[2]] as V3)(S(o, side));
    const cols = ["#c4cbd6", "#a9aeb8", "#c9d0da"];
    const [l, r, n] = [[-1.7, -0.7], [-0.7, 0.7], [0.7, 1.7]];
    for (const [j, [u, v]] of [l, r, n].entries()) k.quad("plain", [S(p, u), S(q, u), S(q, v), S(p, v)], shade(cols[j], 0.94 + dice(i * 3 + j) * 0.12));
    k.quad("plain", [S(p, 1.7), S(q, 1.7), foot(q, 3.6), foot(p, 3.6)], "#dfe6f0");
    k.quad("plain", [foot(p, -3.6), foot(q, -3.6), S(q, -1.7), S(p, -1.7)], "#dfe6f0");
    if (i % 22 === 11) {
      const [x, y, z] = S(p, i % 44 === 11 ? 2.5 : -2.5);
      for (let j = 0; j < 4; j++) k.lathe("stone", x + (dice(i + j) - 0.5) * 0.15, y - 0.7 + j * 0.42, z, [[0.62 - j * 0.12, 0], [0.66 - j * 0.12, 0.2], [0.5 - j * 0.1, 0.44], [0, 0.44]], 7, BASALT[(i + j) % 4]);
    }
  }
}

// ── the land ─────────────────────────────────────────────────────────
/** Pines: where the ground is not too steep, nor a road, nor the ice. */
export const PINES: readonly { at: P3; size: number; seed: number }[] = (() => {
  const all: { at: P3; size: number; seed: number }[] = [];
  for (let i = 0; i < 9000 && all.length < 1700; i++) {
    const a = dice(i * 1.31) * Math.PI * 2;
    const d = 60 + dice(i * 2.77 + 4) ** 0.75 * 340;
    const [x, z] = [Math.sin(a) * d, 30 + Math.cos(a) * d];
    if (from(x, z).tier >= 0 || polar(x, z).r < edge(0, polar(x, z).turn) + 16) continue;
    const y = mountain(x, z);
    if (y > 72 || Math.abs(z - riverAt(x)) < RIVER + 4) continue;
    const steep = Math.hypot(mountain(x + 2, z) - y, mountain(x, z + 2) - y) / 2;
    if (steep > 0.85) continue;
    if (ROADS.some((r) => toLine(r.pts, x, z) < r.wide + 2)) continue;
    if (toLine(SNOWWAY, x, z) < 4.5) continue;
    // They stand in woods, not one by one.
    const wood = Math.sin(x * 0.037 + 1) + Math.sin(z * 0.043) + Math.sin((x + z) * 0.021);
    if (wood < -0.1 + dice(i * 5.1) * 0.9) continue;
    all.push({ at: [x, y - 0.3, z], size: 1.5 + dice(i * 3.3) * 2.1, seed: i });
  }
  return all;
})();
/** The rock and the snow as one skin, with a hole where the city is. */
export function terrain(w: Weather): THREE.Mesh {
  const turns: number[] = [];
  for (let i = 0; i <= 600; i++) turns.push(-180 + (i / 600) * 360);
  const radii: number[] = [];
  for (let r = 14; r < 700; r += r < 186 ? 1.7 : 1.7 + (r - 186) * 0.07) radii.push(r);
  const [M, N] = [turns.length, radii.length];
  const pos = new Float32Array(M * N * 3);
  const inside = new Uint8Array(M * N);
  turns.forEach((t, i) =>
    radii.forEach((r, j) => {
      const [x, z] = radial(t, r);
      const o = i * N + j;
      inside[o] = Number(from(x, z).tier >= 0);
      // A little to and fro, so that no cut is a ruled line.
      const jag = inside[o] ? 0 : (dice(o * 1.3) - 0.5) * Math.min(1.1, r * 0.006);
      pos.set([x + jag, mountain(x, z) + (r > 230 ? 0 : jag * 0.6), z - jag], o * 3);
    }),
  );
  const index: number[] = [];
  for (let i = 0; i < M - 1; i++)
    for (let j = 0; j < N - 1; j++) {
      const [a, b, c, d] = [i * N + j, (i + 1) * N + j, (i + 1) * N + j + 1, i * N + j + 1];
      if (inside[a] && inside[b] && inside[c] && inside[d]) continue;
      if ((i + j) % 2) index.push(a, d, b, b, d, c);
      else index.push(a, d, c, a, c, b);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ color: "#4a505d", roughness: 0.85 });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\n${HASH}`)
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        { // Columns wherever the rock stands upright; strata that lean a little where it doesn't.
          vec3 n=normalize(vUpward); float u=gCol.x;
          float col_=hash21(vec2(floor(u),floor(vWorld.y*.045+hash21(vec2(floor(u),3.))*2.)));
          float far=clamp(fwidth(u)*2.-.25,0.,1.);
          float seam=smoothstep(.34,.5,abs(fract(u)-.5))*(1.-far);
          float wall=gCol.y;
          float big=noise2(vec2(u*.13,vWorld.y*.012+4.));
          // Columns stand only in patches; elsewhere the face is blocks of three sizes between leaning strata and cracks,
          // with snow on broken ledges, so that it doesn't read as one combed fur of stripes.
          gColumns=smoothstep(.48,.62,noise2(vec2(u*.02,vWorld.y*.008)+vWorld.xz*.006));
          float wob=noise2(vWorld.xz*.03)*2.2;
          float layer=vWorld.y*(.08+.05*noise2(vWorld.xz*.01))+wob+dot(vWorld.xz,vec2(.012,.007));
          float band=fract(layer);
          vec2 bk=vec2(u*.38+floor(layer)*.53,floor(layer));
          float blocks=.62+.22*hash21(floor(bk))+.12*hash21(floor(bk*2.7+3.))+.1*hash21(floor(vWorld.xz*.55+vWorld.y*.4));
          float joint=(smoothstep(.06,.0,min(band,1.-band))+smoothstep(.04,.0,min(fract(bk.x),1.-fract(bk.x)))*.7)*smoothstep(.45,.6,noise2(vec2(u*.07,vWorld.y*.05)));
          float cracks=smoothstep(.42,.5,abs(noise2(vec2(u*.6,vWorld.y*.18))-.5))*.6;
          float rocky=(blocks+.35*big)*(1.-.45*joint*(1.-far))*(1.-.3*cracks*(1.-far));
          float columnar=(.68+.3*mix(col_,.5,far)+.5*big)*(1.-.3*seam*(1.-far));
          diffuseColor.rgb*=mix(.8+.4*fbm(vWorld.xz*.12),mix(rocky,columnar,gColumns),wall);
          // No snow is painted on the face: it lies on the real ledges of the land's shape (land.ts), by wintry.
          // Moss and wet rock where the city's warmth comes to.
          vec4 c=chartAt(vWorld.xz); float moss=(1.-coldAt(vWorld,c))*smoothstep(.45,.7,fbm(vWorld.xz*.3+vWorld.y*.11));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.1,.16,.07),moss*.8);
          // The great icefall behind the castle: blue where it is deep, and white where it broke.
          float up=vWorld.y-74.; float half_=30.+up*.3+14.*(noise2(vec2(vWorld.y*.07,2.))-.5);
          gIce=smoothstep(0.,1.6,half_-abs(vWorld.x+4.)+9.*(noise2(vec2(vWorld.y*.21,vWorld.x*.12))-.5)+4.*(noise2(vWorld.xy*.6)-.5))*step(vWorld.z,-82.)*smoothstep(-4.,5.,up)*smoothstep(150.,96.,up+22.*noise2(vWorld.xz*.06));
          float fold=fbm(vec2(vWorld.x*.34+noise2(vWorld.xy*.05)*3.,vWorld.y*.028)); float crack=smoothstep(.36,.3,abs(fract(vWorld.y*.052+fold*1.3+noise2(vWorld.xy*.11))-.5)*2.);
          vec3 iced=mix(vec3(.3,.56,.8),vec3(.78,.87,.95),smoothstep(.3,.66,fold)); iced=mix(iced,vec3(.17,.4,.62),crack*.45*(1.-far*.5));
          diffuseColor.rgb=mix(diffuseColor.rgb,iced,gIce);
        }`,
      )
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.34,gIce);")
      .replace("#include <common>", "#include <common>\nfloat gIce=0.,gColumns=1.; vec2 gCol=vec2(0.);")
      // Columns run in fields that each look their own way, so their seams never bend.
      .replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
        { vec3 n=normalize(vUpward); float a=atan(n.x,n.z); a=floor(a/.7854+.5)*.7854; float along_=dot(vWorld.xz,vec2(cos(a),-sin(a))); gCol=vec2(along_/(3.1+1.6*noise2(vec2(along_*.02,vWorld.y*.01+a))),smoothstep(.72,.4,abs(n.y))); }`,
      )
      // Each column has two faces to the eye, so the light breaks on it.
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        { vec3 n=normalize(vUpward); vec2 along=normalize(vec2(n.z,-n.x)+1e-4); float u=gCol.x;
          float far=clamp(fwidth(u)*2.2-.2,0.,1.); float f=fract(u)-.5;
          vec3 t=(viewMatrix*vec4(along.x,0.,along.y,0.)).xyz; normal=normalize(normal+t*(f>0.?.22:-.22)*(.4+.8*hash21(vec2(floor(u),7.)))*gColumns*gCol.y*(1.-far)*(1.-gSnow)*(1.-gIce*.6)); }`,
      );
  };
  // The ground makes way under an open house too (rooms sets the hole for houses only, never for a place's round).
  const mesh = new THREE.Mesh(g, holed(wintry(m, w, "terrain", 0.1), w));
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
/** The frozen river: a flat ribbon that mirrors the sky, swept bare by the wind here and there. */
export function river(w: Weather): THREE.Mesh {
  const pos: number[] = [];
  const index: number[] = [];
  const many = 120;
  for (let i = 0; i <= many; i++) {
    const x = mix(-330, 330, i / many);
    for (const s of [-1, 1]) pos.push(x, wild(x, riverAt(x)) + 0.5, riverAt(x) + s * (RIVER + 4));
    if (i) index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i, 2 * i - 1, 2 * i + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ color: "#9cc4d8", roughness: 0.12, metalness: 0.1, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uOutdoors = w.out;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vIce;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvIce=position;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vIce;${HASH}`)
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        { float n=fbm(vIce.xz*vec2(.05,.14)); float swept=smoothstep(.42,.6,n);
          float crack=1.-smoothstep(.0,.035,abs(fbm(vIce.xz*.16+9.)-.5));
          diffuseColor.rgb=mix(vec3(.88,.92,.97),diffuseColor.rgb*(.8+.5*n),swept); diffuseColor.rgb+=crack*swept*.18; roughnessFactor=mix(.85,.12,swept); }`,
      );
  };
  const mesh = new THREE.Mesh(g, m);
  mesh.receiveShadow = true;
  return mesh;
}

// ── the ground of the city ───────────────────────────────────────────
/** Lamps along the streets, first on one side and then on the other. */
export const LAMPS: readonly { at: P3; tier: number; face: number }[] = STREETS.flatMap((s, i) => {
  const all: { at: P3; tier: number; face: number }[] = [];
  let gone = 4;
  const line = STREET_LINES[i];
  for (let j = 1; j < line.length; j++) {
    const [a, b] = [line[j - 1], line[j]];
    gone += Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (gone < 8.4) continue;
    gone = 0;
    const face = Math.atan2(b[0] - a[0], b[1] - a[1]);
    const side = (all.length % 2 ? 1 : -1) * (STREET[s.tier] / 2 - 0.12);
    const [x, z] = [b[0] + Math.cos(face) * side, b[1] - Math.sin(face) * side];
    if (from(x, z).tier !== s.tier) continue;
    if (SPOTS.some((q) => q.room && Math.hypot(q.x - x, q.z - z) < q.room + 0.3)) continue;
    if (LANES.some((l) => l.tier === s.tier && l.wide > 3 && toLine([at(l.tier, l.turn, l.from), at(l.tier, l.turn, l.to)], x, z) < l.wide / 2)) continue;
    if (onRamp(x, z, 0.4) !== null) continue;
    all.push({ at: [x, floorOf(s.tier, x, z), z], tier: s.tier, face });
  }
  return all;
});
export function lamps(k: Kit) {
  k.folk = 0;
  for (const { at: [x, y, z], tier } of LAMPS) {
    // A bent larch pole below; a stone post; and higher up copper that holds a crystal.
    if (tier === 0) {
      k.tube("plain", [[x, y - 0.3, z], [x + 0.04, y + 1.5, z], [x + 0.1, y + 2.15, z]], [0.1, 0.075, 0.05], LARCH, 5);
      k.lathe("glow", x + 0.1, y + 1.9, z, [[0.02, 0], [0.17, 0.12], [0.13, 0.38], [0, 0.46]], 6, "#ffb56a");
      k.lathe("metal", x + 0.1, y + 2.32, z, [[0.24, 0], [0, 0.2]], 6, IRON);
    } else if (tier === 1) {
      column(k, x, z, y - 0.3, y + 0.7, 0.18, BASALT[4]);
      k.beam("metal", [x, y + 0.6, z], [x, y + 2.2, z], 0.055, IRON, 5);
      k.lathe("glow", x, y + 2.15, z, [[0.05, 0], [0.18, 0.16], [0.12, 0.42], [0, 0.5]], 6, "#ffc27a");
      k.lathe("metal", x, y + 2.58, z, [[0.26, 0], [0, 0.22]], 6, IRON);
    } else {
      k.tube("gold", [[x, y - 0.2, z], [x, y + 1.7, z], [x + 0.12, y + 2.3, z], [x + 0.42, y + 2.45, z]], [0.1, 0.06, 0.05, 0.04], COPPER, 6);
      shard(k, [x + 0.42, y + 2.5, z], [0, -1, 0], 0.62, 0.16, "#ffd2a0", "glow");
    }
  }
}
/** From above: how warm, how much lamplight, and how high the ground is. The card reads it for every pixel. */
export function chart(small: boolean): THREE.DataTexture {
  const N = small ? 384 : 640;
  const data = new Uint8Array(N * N * 4);
  const light = new Float32Array(N * N);
  const cell = SPAN / N;
  const splat = (x: number, z: number, wide: number, much: number) => {
    const [i, j] = [(x + SPAN / 2) / cell, (z + SPAN / 2) / cell];
    const n = Math.ceil(wide / cell);
    for (let v = Math.max(0, Math.floor(j - n)); v <= Math.min(N - 1, j + n); v++)
      for (let u = Math.max(0, Math.floor(i - n)); u <= Math.min(N - 1, i + n); u++) {
        const d = Math.hypot(u - i, v - j) * (cell / wide);
        if (d < 1) light[v * N + u] += much * (1 - d) ** 2;
      }
  };
  for (const l of LAMPS) splat(l.at[0], l.at[2], 5.4, 0.85);
  for (const s of SPOTS) if (s.room) splat(s.x, s.z, s.room * 1.5, 0.55);
  for (const g of GATES) splat(...radial(g.turn, edge(g.tier, g.turn) + 1), 7, 0.9);
  for (const c of CRYSTALS) splat(...radial(c.turn, edge(c.tier, c.turn) - WALL[c.tier] - 0.8), 3.6, 0.4);
  for (let v = 0; v < N; v++)
    for (let u = 0; u < N; u++) {
      const [x, z] = [(u + 0.5) * cell - SPAN / 2, (v + 0.5) * cell - SPAN / 2];
      const f = from(x, z);
      const o = v * N + u;
      let warm = 0;
      let high = 0;
      if (f.tier >= 0) {
        warm = 1;
        // The outer face of the lowest wall is in the winter.
        if (f.tier === 0) warm = smooth(edge(0, f.turn) - 0.4, edge(0, f.turn) - 3.6, f.r);
        high = onRamp(x, z, 0.8) ?? floorOf(f.tier, x, z);
      } else if (f.off <= 0 || f.r < edge(0, f.turn)) {
        const t = [3, 2, 1, 0].find((q) => f.r <= edge(q, f.turn)) ?? 0;
        const by = Math.max(BOUNDS[t][0] - f.turn, f.turn - BOUNDS[t][1]) * RAD * f.r;
        warm = smooth(9, 0, by);
        high = BASE[t];
      }
      data.set([warm * 255, clamp(light[o] * 0.62) * 255, clamp(high / CHART_HIGH) * 255, 255], o * 4);
    }
  const t = new THREE.DataTexture(data, N, N);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  // Row 0 is the far end; the shader turns it round.
  t.flipY = false;
  t.needsUpdate = true;
  return t;
}
/** Seen from above: earth, moss, streets worn pale down their middle, and the round places. */
function painted(small: boolean): THREE.CanvasTexture {
  const N = small ? 2048 : 4096;
  const c = document.createElement("canvas");
  c.width = c.height = N;
  const g = c.getContext("2d")!;
  const s = N / SPAN;
  g.setTransform(s, 0, 0, s, N / 2, N / 2);
  const outline = (tier: number) => {
    g.beginPath();
    const [a, b] = tier === 3 ? [-172, 172] : BOUNDS[tier];
    for (let t = a - 8; t <= b + 8; t += 0.5) g.lineTo(...radial(t, edge(tier, t) + 1));
    for (let t = b + 8; t >= a - 8; t -= 0.5) g.lineTo(...radial(t, tier < 3 ? edge(tier + 1, t) - 1.5 : 0));
    g.closePath();
  };
  const earth = ["#5c564c", "#64625f", "#6d6b69", "#5d626d"];
  const way = ["#7d7568", "#83827f", "#9a948c", "#868d9c"];
  for (const tier of [0, 1, 2, 3]) {
    g.save();
    outline(tier);
    g.fillStyle = earth[tier];
    g.fill();
    g.clip();
    // Blots of moss, mud and dust.
    for (let i = 0; i < 1500; i++) {
      const t = mix(BOUNDS[tier][0], BOUNDS[tier][1], dice(i * 1.1 + tier));
      const [x, z] = at(tier, t, dice(i * 2.3 + tier) * (tier < 3 ? depth(tier, t) : 44));
      const r = 0.6 + dice(i * 3.7) * 2.6;
      g.globalAlpha = 0.12 + dice(i * 5.3) * 0.2;
      g.fillStyle = choose(["#4f5f38", "#43502f", "#3f3a33", "#8a8274", "#5a6a40"], i + tier * 7);
      g.beginPath();
      g.ellipse(x, z, r, r * (0.5 + dice(i) * 0.5), dice(i * 9) * 3, 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
    g.lineCap = g.lineJoin = "round";
    const stroke = (pts: readonly (readonly number[])[], wide: number, col: string, alpha = 1) => {
      g.beginPath();
      for (const p of pts) g.lineTo(p[0], p[p.length - 1]);
      g.strokeStyle = col;
      g.lineWidth = wide;
      g.globalAlpha = alpha;
      g.stroke();
    };
    const lines = [
      ...STREETS.flatMap((q, i) => (q.tier === tier ? [{ pts: STREET_LINES[i], w: STREET[q.tier] }] : [])),
      ...LANES.filter((l) => l.tier === tier).map((l) => ({ pts: [at(l.tier, l.turn, l.from), at(l.tier, l.turn, l.to)], w: l.wide })),
      ...RAMPS.filter((r) => r.tier === tier).map((r) => ({
        // From the street to the foot of the ramp.
        pts: [at(tier, r.from, 3), at(tier, r.from + Math.sign(r.from - r.to) * 2.5, streetOff(tier, 0, r.from))],
        w: r.wide,
      })),
      ...GATES.filter((q) => q.tier === tier).map((q) => ({ pts: [radial(q.turn, edge(tier, q.turn)), radial(q.turn, edge(tier, q.turn) - WALL[tier] - 5)], w: q.wide })),
    ];
    for (const l of lines) stroke(l.pts, l.w + 0.5, "#37342f", 0.75);
    for (const l of lines) stroke(l.pts, l.w, way[tier]);
    for (const l of lines) stroke(l.pts, l.w * 0.55, "#b5aa98", 0.24);
    // Two ruts where the sledges and carts go.
    if (tier < 2) for (const l of lines) if (l.w > 2.4) stroke(l.pts, 0.16, "#4a443c", 0.35);
    for (const p of SPOTS) {
      if (p.tier !== tier || !p.room) continue;
      g.globalAlpha = 1;
      g.fillStyle = shade(way[tier], 1.02);
      g.beginPath();
      g.arc(p.x, p.z, p.room, 0, 7);
      g.fill();
      g.strokeStyle = "#3b3833";
      g.lineWidth = 0.35;
      g.stroke();
    }
    if (tier === 3) {
      // The court of the castle: six-sided fields, light and dark.
      g.globalAlpha = 0.3;
      g.strokeStyle = "#cfe4ff";
      g.lineWidth = 0.3;
      for (const r of [16, 22, 28, 35]) {
        g.beginPath();
        for (let i = 0; i <= 6; i++) g.lineTo(...radial(i * 60 + 30, r));
        g.stroke();
      }
    }
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.flipY = false;
  return t;
}
export function paving(small: boolean, w: Weather) {
  const pos: number[] = [];
  const drift: number[] = [];
  // The houses near each patch of ground, in cells of eight units.
  const byCell = new Map<string, Lot[]>();
  for (const l of LOTS)
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) {
        const key = `${l.tier},${Math.floor(l.x / 8) + a},${Math.floor(l.z / 8) + b}`;
        byCell.set(key, [...(byCell.get(key) ?? []), l]);
      }
  const index: number[] = [];
  for (const tier of [0, 1, 2, 3]) {
    const [a, b] = tier === 3 ? [-174, 174] : BOUNDS[tier];
    const M = Math.round((b - a + 12) / 0.75);
    const N = tier < 3 ? 34 : 30;
    const first = pos.length / 3;
    for (let i = 0; i <= M; i++) {
      const t = mix(a - 6, b + 6, i / M);
      const [r0, r1] = [tier < 3 ? edge(tier + 1, t) - 1.2 : 0.01, edge(tier, t) - 0.4];
      for (let j = 0; j <= N; j++) {
        const [x, z] = radial(t, mix(r0, r1, j / N));
        pos.push(x, floorOf(tier, x, z), z);
        // Snow drifts against what stands: houses, the wall, the cliff. How near the nearest of them is.
        const rr = mix(r0, r1, j / N);
        let near = Math.min(edge(tier, t) - WALL[tier] - rr, tier < 3 ? rr - edge(tier + 1, t) : 9);
        for (const l of byCell.get(`${tier},${Math.floor(x / 8)},${Math.floor(z / 8)}`) ?? []) near = Math.min(near, reach(l, x, z));
        drift.push(1 - smooth(0.1, 1.6, near));
      }
    }
    for (let i = 0; i < M; i++)
      for (let j = 0; j < N; j++) {
        const [p, q] = [first + i * (N + 1) + j, first + (i + 1) * (N + 1) + j];
        index.push(p, p + 1, q + 1, p, q + 1, q);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("drift", new THREE.Float32BufferAttribute(drift, 1));
  g.setIndex(index);
  g.computeVertexNormals();
  const picture = painted(small);
  const m = new THREE.MeshStandardMaterial({ roughness: 0.78 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uPaint = { value: picture };
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float drift; varying float vDrift;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvDrift=drift;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vDrift;\n#define DRIFT vDrift")
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        uniform sampler2D uPaint;${HASH}
        vec4 hexAt(vec2 p){ vec2 s=vec2(1.,1.7320508); vec4 c=floor(vec4(p,p-vec2(.5,1.))/s.xyxy)+.5;
          vec4 h=vec4(p-c.xy*s,p-(c.zw+.5)*s); return dot(h.xy,h.xy)<dot(h.zw,h.zw)?vec4(h.xy,c.xy):vec4(h.zw,c.zw+.5); }`,
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        vec3 paint=texture2D(uPaint,vWorld.xz/${SPAN.toFixed(1)}+.5).rgb;
        { vec2 p=vWorld.xz/.62+.12*vec2(noise2(vWorld.xz*1.3),noise2(vWorld.zx*1.3)); vec4 h=hexAt(p); vec2 q=abs(h.xy);
          float e=.5-max(dot(q,vec2(.5,.8660254)),q.x), wide=fwidth(p.x)*1.2;
          float far=clamp(wide*2.4-.3,0.,1.);
          float stone=smoothstep(.02,.07+wide,e), tone=hash21(h.zw);
          float green=smoothstep(.0,.05,paint.g-paint.r*.96);
          float laid=(1.-green)*(.5+.5*smoothstep(.12,.3,paint.r));
          vec3 cut=paint*mix(.52,1.,stone)*(.8+.42*tone);
          diffuseColor.rgb=mix(paint*(.85+.3*fbm(vWorld.xz*2.)),mix(cut,paint*.93,far),laid);
        }`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        // Melt water stands where it can.
        `#include <roughnessmap_fragment>
        { float wet=smoothstep(.52,.68,fbm(vWorld.xz*.23)); roughnessFactor=mix(.82,.28,wet); diffuseColor.rgb*=1.-.3*wet; }`,
      );
  };
  const mesh = new THREE.Mesh(g, holed(wintry(m, w, "paving", 0), w));
  mesh.receiveShadow = true;
  return { mesh, pictures: [picture] };
}
export { C, CHART, chartUniforms, LANDING };
/** The woods on the snow: each pine in tiers that droop, snow on the upper side of each, no two alike. */
export function pines(k: Kit) {
  for (const { at: [x, y, z], size, seed } of PINES) {
    const q = (n: number) => dice(seed * 1.7 + n);
    const tiers = 3 + Math.floor(q(1) * 3);
    const lean = (q(2) - 0.5) * 0.05 * size;
    const green = shade(choose(["#24382e", "#2c3f30", "#1f3329", "#33452f"], seed), 0.85 + q(3) * 0.3);
    const snow = shade("#e8eef6", 0.9 + q(4) * 0.1);
    k.beam("plain", [x, y - 0.3, z], [x + lean, y + size * 0.5, z], 0.05 * size, "#4a3a2e", 4);
    const top = size * (2.1 + q(5) * 0.9);
    for (let i = 0; i < tiers; i++) {
      const f = i / tiers;
      const r = size * (0.62 - f * 0.42) * (0.9 + q(6 + i) * 0.25);
      const y0 = y + size * 0.3 + f * (top - size * 0.5);
      const h = (top - size * 0.3) / tiers + size * 0.32;
      const lx = x + lean * (0.3 + f);
      // Dark under each tier; the snow that lies on top is the stuff's own, as on every other thing outside.
      k.lathe("plain", lx, y0, z, [[r * 0.25, -0.02], [r, h * 0.08], [r * 0.55, h * 0.5], [r * 0.08, h]], 7, [shade(green, 0.75), green, blend(green, snow, 0.45)], 0, q(9 + i) * 2);
    }
  }
}
