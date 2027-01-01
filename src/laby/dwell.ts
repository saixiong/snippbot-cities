/** The homes from outside. Who lives there shows in the outline alone. */
import { add, clamp, curve, dice, lerp, mix, mul, noise, smooth, sub, TAU, unit, type V3 } from "./base";
import { type Hat, hat, hatsOf, stalkR } from "./caps";
import { CAPS, capMid, ELDER, elderR, elderMid } from "./plan";
import { GREENS, type Leaves } from "./leaves";
import { blend, frames, type Grow, type Lamps, type RGB, rgb, tone } from "./mesh";
import { type Home, HOMES } from "./homes";
import { elderBark } from "./tree";

export const AMBER = ["#ffb347", "#ffa04a", "#ffc46b", "#ff8f6a", "#ffb0a0"].map(rgb);
const LIP = rgb("#5b4230");
const TWINE = rgb("#a58d5e");
/** When the light has come down to a height, near enough. */
export const wakesAt = (y: number) => clamp(0.2 + (1 - y / 290) * 0.72, 0, 0.98);

/** Every window and door, as it is drawn: shape.ts reads them, so the rooms inside meet the same holes. */
export interface Opening {
  /** a "thing" stands in the way: a table, a stool, a chimney (w is its radius) */
  kind: "window" | "door" | "band" | "thing";
  p: V3;
  /** looks out this way */
  n: V3;
  w: number;
  h: number;
}
export const OPENINGS: { list: Opening[] | null } = { list: null };
const note = (o: Opening) => OPENINGS.list?.push(o);
/** A knothole: a pane of amber or insect wing in a lip of bark. `n` looks out. */
export const knot = (g: Grow, fine: Grow, p: V3, n: V3, w: number, h: number, seed: number, lip: RGB = LIP) => {
  note({ kind: "window", p, n, w, h });
  const side = unit([n[2], 0, -n[0]]);
  const up = unit([-n[1] * n[0], 1 - n[1] * n[1], -n[1] * n[2]]);
  const tilt = (dice(seed) - 0.5) * 0.5;
  const at = (a: number, k: number, out: number): V3 => {
    const [c, s] = [Math.cos(a + tilt) * w * k, Math.sin(a + tilt) * h * k * (1 + 0.12 * Math.cos(a * 2 + seed))];
    return add(p, add(mul(side, c), add(mul(up, s), mul(n, out))));
  };
  g.sheet(8, 1, (u, v) => at(u * TAU, v, 0.05), { kind: "amber", nor: n, both: true, col: AMBER[Math.floor(dice(seed + 4) * AMBER.length)], far: [2, 1], dim: [2, 1] });
  fine.sheet(8, 2, (u, v) => at(u * TAU, 0.92 + v * 0.42, v === 0.5 ? 0.24 : 0), { kind: "wood", round: true, both: true, col: lip });
};
/** A door: a leaf, a flap of bark or a curtain of seed, in an arch that grew. `turn` looks out. */
export const door = (g: Grow, fine: Grow, lamps: Lamps, p: V3, turn: number, kindred: Home["kindred"], seed: number, big = 1) => {
  const n: V3 = [Math.sin(turn), 0, Math.cos(turn)];
  const side: V3 = [n[2], 0, -n[0]];
  const [w, h] = [0.62 * big, 1.62 * big];
  note({ kind: "door", p, n, w, h });
  const arch = (t: number, k: number): V3 => {
    const a = Math.PI * t;
    const x = Math.cos(a) * w * k;
    const y = Math.sin(a) ** 0.55 * h * (0.96 + 0.04 * k);
    return add(p, add(mul(side, x), [0, y, 0]));
  };
  const cols: Record<Home["kindred"], string> = { bole: "#6e8f3f", cap: "#c25d3f", reed: "#4f7f6a", skein: "#d9a7c0" };
  // the leaf itself hangs a little open, and light falls out beside it
  g.sheet(6, 1, (u, v) => add(arch(u, 0.98), mul(n, 0.06 + v * 0)), { kind: "amber", nor: n, both: true, col: AMBER[seed % AMBER.length], far: [2, 1] });
  g.sheet(
    1,
    6,
    (u, v) => {
      const e = arch(1 - v, 0.92);
      const o = add(p, mul(side, -w * 0.9));
      return add([mix(o[0], e[0], u), mix(p[1] + (v < 0.5 ? 0 : 0), e[1], u), mix(o[2], e[2], u)], mul(n, 0.1 + u * 0.0));
    },
    { kind: "amber", nor: n, both: true, col: AMBER[seed % AMBER.length], far: [0, 0] },
  );
  fine.sheet(
    4,
    4,
    (u, v) => {
      const y = v * h * 0.97;
      const open = 0.75;
      const half = w * Math.sqrt(Math.max(0, 1 - (v * 0.98) ** 5));
      const x = -half + u * half * 1.25;
      return add(p, add(mul(side, x), add([0, y, 0], mul(n, 0.16 + u * open * 0.5 + Math.sin(v * 9 + u * 3) * 0.03))));
    },
    { kind: kindred === "skein" ? "silk" : "leaf", both: true, col: rgb(cols[kindred]), sway: (u) => u * 0.04 },
  );
  const line = Array.from({ length: 9 }, (_, i) => add(arch(i / 8, 1.12), mul(n, 0.1)));
  g.tube(line, (t) => 0.13 + 0.05 * Math.sin(t * 9 + seed), 5, { kind: "bark", col: LIP, far: [0, 0] });
  // A door flower, rose or amber: somebody is at home, come in.
  const f = add(p, add(mul(side, w * 1.55), add([0, h * 1.06, 0], mul(n, 0.42))));
  // one door in eleven sleeps by night or wants no company: its flower is a slow red pulse, and nobody knocks
  const alone = dice(seed + 13.7) < 0.09;
  const rose: RGB = alone ? [0.9, 0.08, 0.06] : blend([1, 0.36, 0.3], [1, 0.62, 0.22], dice(seed + 8));
  fine.tube(curve([add(p, add(mul(side, w * 1.3), [0, 0.2, 0])), add(f, [0, 0.35, 0]), f], 0.5), 0.035, 3, { kind: "wood", col: GREENS[2] });
  g.spun(add(f, [0, -0.34, 0]), (v, a) => [0.24 * Math.sin((0.2 + v * 0.8) * 2.2) * (1 + 0.16 * Math.cos(a * 5) * (1 - v)), v * 0.36], 5, 2, { kind: alone ? "pulse" : "glow", col: rose, far: [2, 2] });
  if (!alone) lamps.put({ p: add(f, mul(n, 0.5)), r: 7.5, col: rose, power: 0.95, when: wakesAt(p[1]), by: `flower-${seed}`, means: "company" });
  else lamps.put({ p: add(f, mul(n, 0.3)), r: 3, col: rose, power: 0.3, when: wakesAt(p[1]), by: `flower-${seed}`, means: "alone" });
  return { n, side, w, h };
};
/** Every rail drawn round an edge (a deck, a terrace, a balcony, a floor): the rails check reads them. */
export const RAILS: { m: V3; r: (t: number) => number; from: number; to: number; high: number }[] = [];
/** A planted fault for the checks: the old rail of straight posts and bars. Never set outside a test. */
export const RAIL_FAULT = { posts: false };
/**
 * A rail grown round an edge, from one turn to another, as the streets' rails are (roads.ts loops): twigs trained in
 * low arches that rise from the edge and go back into it, a second row of arches offset by half so that they cross, and
 * along their tops a tendril twined into a handrail. No post, no sawn bar.
 */
export const rail = (fine: Grow, m: V3, r: (t: number) => number, from: number, to: number, col: RGB, high = 0.62) => {
  RAILS.push({ m, r, from, to, high });
  const long = Math.abs(to - from) * r(from);
  const n = Math.max(4, Math.ceil(long / 1.1));
  const at = (i: number, y: number, out = 0): V3 => {
    const t = mix(from, to, i / n);
    return [m[0] + Math.sin(t) * (r(t) + out), m[1] + y, m[2] + Math.cos(t) * (r(t) + out)];
  };
  if (RAIL_FAULT.posts) {
    for (const y of [high, high * 0.5]) fine.tube(Array.from({ length: n + 1 }, (_, i) => at(i, y + (i % 2) * 0.05)), 0.045, 3, { kind: "wood", col });
    for (let i = 0; i <= n; i++) fine.tube([at(i, -0.1), at(i, high + 0.06)], 0.05, 3, { kind: "wood", col });
    return;
  }
  const seed = m[0] * 3.1 + m[2] * 1.7;
  // arches of twig, each from one point of the edge to the next but one, and a second row between them
  for (const shift of [0, 1])
    for (let i = shift; i + 2 <= n; i += 2) {
      const top = high * (0.82 + dice(seed + i) * 0.22);
      const arc = curve([at(i, -0.12), at(i + 0.5, top * 0.8, 0.02), at(i + 1, top, 0.03), at(i + 1.5, top * 0.8, 0.02), at(i + 2, -0.12)], 0.3);
      fine.tube(arc, (t) => (0.04 + 0.02 * Math.sin(t * Math.PI)) * (shift ? 0.8 : 1), 3, { kind: "wood", col: tone(col, 0.88 + dice(seed + i * 3 + shift) * 0.24) });
    }
  // the handrail: a tendril twined along the arches' tops, wavering a little, thinning towards its tip
  const steps = n * 3;
  const hand = Array.from({ length: steps + 1 }, (_, j) => {
    const i = j / 3;
    return at(i, high * 0.95 + 0.04 * Math.sin(j * 1.3 + seed), 0.03 + 0.02 * Math.sin(j * 0.7));
  });
  fine.tube(hand, (t) => 0.035 * (1 - 0.4 * t), 3, { kind: "wood", col: tone(col, 0.8) });
};
/** Chimneys are hollow twigs. */
const chimney = (g: Grow, p: V3, high: number, r: number, seed: number) =>
  g.tube(curve([p, add(p, [(dice(seed) - 0.5) * 0.7, high * 0.6, (dice(seed + 1) - 0.5) * 0.7]), add(p, [(dice(seed) - 0.5) * 0.4, high, 0.2])], 0.7), (t) => r * (1.2 - 0.35 * t + (t > 0.9 ? 0.35 : 0)), 6, { kind: "bark", col: rgb("#4c382b") });

/** A shelf of living fungus: a balcony that carries. */
const shelf = (g: Grow, fine: Grow, p: V3, turn: number, r: number, col: RGB, under: RGB, railed = true) => {
  const at = (u: number, d: number, y: number): V3 => {
    const a = turn + (u - 0.5) * Math.PI * 1.06;
    const k = r * d * (1 + 0.06 * Math.sin(u * 11 + r * 5));
    return [p[0] + Math.sin(a) * k, p[1] + y, p[2] + Math.cos(a) * k];
  };
  g.sheet(9, 2, (u, v) => at(u, v, 0.02 - v * v * 0.08), { kind: "cap", flip: true, col: (_, v) => blend(col, under, v ** 3 * 0.7), far: [3, 2] });
  g.sheet(9, 2, (u, v) => at(u, 1 - v * 0.92, -0.06 - v * r * 0.42), { kind: "gill", flip: true, col: (u) => tone(under, Math.round(u * 9) % 2 ? 0.55 : 0.9), far: [3, 2] });
  if (railed) rail(fine, p, () => r * 0.93, turn - 1.5, turn + 1.5, tone(TWINE, 0.8), 0.6);
};

const hollow = (g: Grow, fine: Grow, leaves: Leaves, lamps: Lamps, h: Home) => {
  const e = ELDER[h.host];
  const bark = tone(elderBark(e), 0.72);
  const at = (turn: number, y: number, out = 0): V3 => {
    const m = elderMid(e, y);
    const r = elderR(e, turn, y) + out;
    return [m[0] + Math.sin(turn) * r, y, m[2] + Math.cos(turn) * r];
  };
  const t0 = h.door.turn;
  door(g, fine, lamps, at(t0, h.floors[0].y + 0.02, 0.06), t0, "bole", h.seed, 1.12);
  for (const [i, f] of h.floors.entries()) {
    const many = 6 + ((h.seed + i) % 3);
    for (let k = 0; k < many; k++) {
      const t = t0 + ((k + 0.5) / many) * TAU + (i % 2) * 0.35 + (dice(h.seed + k * 3 + i) - 0.5) * 0.25;
      const y = f.y + 1.25 + (dice(h.seed * 3 + k + i) - 0.5) * 0.5;
      const big = 0.5 + dice(h.seed + k + i * 7) * 0.45;
      knot(g, fine, at(t, y, 0.03), [Math.sin(t), 0, Math.cos(t)], big, big * (0.9 + dice(k + h.seed) * 0.5), h.seed + k * 5 + i, bark);
      if (k % 2 === 0) lamps.put({ p: at(t, y, 1.3), r: 6.5, col: AMBER[k % AMBER.length], power: 0.5, when: wakesAt(y), by: h.id, means: "company" });
    }
    if (i) {
      // Galleries climb round the trunk, a shelf at a time.
      const list = 2 + ((h.seed + i) % 2);
      for (let k = 0; k < list; k++) {
        const t = t0 + 1.0 + i * 1.7 + k * 0.62;
        // small fungus shelves at staggered heights, their gills the trunk's own brown: a wide pale one at the top of
        // the home's swelling read from afar as the plate on a sawn-off trunk (the valley wall view)
        const [c, u] = [blend(rgb(["#c98a4a", "#b96a4f", "#d8b46a", "#8a7f9a"][h.seed % 4]), bark, 0.35), blend(rgb("#c9b08a"), bark, 0.35)];
        shelf(g, fine, at(t, f.y + k * 0.8 - 0.4, -0.5), t, 1.6 + dice(h.seed + k) * 0.6, c, u);
      }
      for (let k = 0; k < 3; k++) {
        const t = t0 + 1.2 + i * 1.7 + k * 0.6;
        leaves.put({ p: at(t, f.y + 2.5, 0.5), r: 1.7, n: [Math.sin(t) * 0.5, 0.9, Math.cos(t) * 0.5], col: tone(GREENS[(h.seed + k) % GREENS.length], 0.95), form: 3, seed: h.seed * 7 + k, sway: 0.12 });
      }
    }
  }
  const t = t0 + 2.6;
  const y = h.floors[h.floors.length - 1].y + 1.4;
  chimney(g, at(t, y, -0.2), 2.6, 0.26, h.seed);
};

/** The hats of a cap home, each with how finely it is drawn: outside, and over its rooms while it stands open. */
export const homeHats = (h: Home): [Hat, number][] => {
  const cap = h.form === "parasol" ? CAPS.find((c) => c.id === h.host) : null;
  if (cap) return hatsOf(cap);
  if (h.form !== "shelf") return [];
  const col = rgb(h.col);
  const under = rgb(h.under);
  const stalk = h.r * 0.3 + 0.5;
  const deep = h.r * 0.24;
  // No two neighbours alike: five outlines of hat, and some lean.
  const kind = Math.floor(dice(h.seed + 0.37) * 5);
  const D = h.r * 0.5;
  const top =
    kind === 1 ? (d: number) => D * 1.5 * (1 - d / h.r) ** 1.15
    : kind === 2 ? (d: number) => D * 0.8 * (1 - (d / h.r) ** 4)
    : kind === 4 ? (d: number) => D * 1.2 * Math.cos(((d / h.r) * Math.PI) / 2) ** 0.55
    : (d: number) => D * (1 - (d / h.r) ** 2 * 0.98) ** 0.8;
  const lean: [number, number] = [(dice(h.seed + 0.5) - 0.5) * h.r * 0.25, (dice(h.seed + 0.6) - 0.5) * h.r * 0.25];
  const out: [Hat, number][] = [[{ x: h.p[0], y: h.p[1], z: h.p[2], r: h.r * (kind === 1 ? 0.85 : 1), dome: D, deep, stalk, col, under, skin: kind === 4 ? 5 : h.seed % 5, seed: h.seed, gills: Math.round(h.r * 2.6), top, lean }, 0.72]];
  if (kind === 3) out.push([{ x: h.p[0] + lean[0] * 0.5, y: h.p[1] + D * 0.62, z: h.p[2] + lean[1] * 0.5, r: h.r * 0.52, dome: D * 0.5, deep: deep * 0.4, stalk: stalk * 0.6, col: tone(col, 0.9), under, skin: (h.seed + 2) % 5, seed: h.seed + 3, gills: Math.round(h.r * 1.4) }, 0.6]);
  return out;
};
/** Stalk, saucer, a ring of windows and the hat above it: what every Cap home is. */
const capHome = (g: Grow, fine: Grow, leaves: Leaves, lamps: Lamps, h: Home) => {
  const col = rgb(h.col);
  const under = rgb(h.under);
  const parasol = h.form === "parasol";
  const hall = h.floors[h.floors.length - 2];
  const deck = h.floors[h.floors.length - 1];
  const y0 = h.door.p[1];
  const cap = parasol ? CAPS.find((c) => c.id === h.host)! : null;
  const stalk = cap ? cap.stalk : h.r * 0.3 + 0.5;
  const mid = (y: number): V3 => (cap ? capMid(cap, y) : [h.p[0], y, h.p[2]]);
  const sr = (y: number) => (cap ? stalkR(cap, y) : stalk * (1 + 0.06 * Math.sin(y * 1.3 + h.seed)));
  const skinCol = tone(blend(under, rgb("#cdb98f"), 0.5), 0.95);
  if (!cap) {
    const deep = h.r * 0.24;
    for (const [k, size] of homeHats(h)) hat(g, k, size);
    // It leans out of the bark, turns up, and thickens where it bears the house.
    const foot = mid(y0 - 0.6);
    const line = curve([h.root, lerp(h.root, [foot[0], h.root[1] + 0.4, foot[2]], 0.62), foot, mid(y0 + 1.2)], 1.1);
    g.tube(line, (t) => stalk * mix(1.25, 1.02, t) * (t < 0.1 ? 1.35 - t * 3.5 : 1), 10, { kind: "stalk", col: tone(skinCol, 0.8) });
    g.spun(mid(y0 + 0.4), (v) => [sr(y0 + v * (hall.y - y0)), v * (h.p[1] - deep - y0 - 0.4)], 12, 4, { kind: "stalk", col: (_, v) => tone(skinCol, 0.75 + v * 0.3) });
    // shelves that grew under it bear it up as well
    shelf(g, fine, lerp(h.root, foot, 0.25), h.door.turn + Math.PI, stalk * 1.5, tone(col, 0.8), under, false);
  }
  // the saucer of the hall and its ring of windows between ribs
  const m = mid(hall.y);
  const R = hall.r(0) + 0.35;
  const [lo, hi] = [hall.y - 0.95, h.p[1] - (parasol ? Math.min(1.6, h.r * 0.07) * 1.8 : 0.42) - (h.r - R) * 0.18];
  g.spun([m[0], lo, m[2]], (v) => [mix(sr(hall.y) * 0.95, R, Math.sin((v * Math.PI) / 2)), v * v * 0.95], 22, 3, { kind: "stalk", flip: false, col: (_, v) => tone(blend(under, col, 0.25), 0.55 + 0.4 * v) });
  const ribs = 11 + (h.seed % 4);
  // a ring of panes all round the hall: one opening, a band
  note({ kind: "band", p: [m[0], hall.y, m[2]], n: [0, 0, 0], w: R, h: hi - hall.y });
  g.sheet(
    ribs * 2,
    2,
    (u, v) => {
      const a = u * TAU;
      const r = R * (1 + (Math.round(u * ribs * 2) % 2 ? 0.0 : 0.045) + v * 0.05);
      return [m[0] + Math.sin(a) * r, mix(hall.y, hi, v), m[2] + Math.cos(a) * r];
    },
    // all pane: the frames between the panes are the ribs below. (Frame-coloured corners on every other column drew
    // pale teeth down from the rim and up from the floor, audit #25.)
    { kind: "amber", round: true, col: (u) => tone(AMBER[(h.seed + 1) % AMBER.length], Math.round(u * ribs * 2) % 2 ? 1 : 0.9), far: [2, 2] },
  );
  // the saucer's own radius at a height, as it is spun above
  const saucerR = (y: number) => mix(sr(hall.y) * 0.95, R, Math.sin((Math.sqrt(clamp((y - lo) / 0.95)) * Math.PI) / 2));
  for (let k = 0; k < ribs; k++) {
    const a = (k / ribs) * TAU;
    const p = (y: number, r: number): V3 => [m[0] + Math.sin(a) * r, y, m[2] + Math.cos(a) * r];
    // each rib grows out of the saucer's skin below the floor, so that no loose end stands under the rim (audit #25)
    const y1 = hall.y - 0.55;
    fine.tube([p(y1, saucerR(y1) - 0.06), p(hall.y - 0.2, saucerR(hall.y - 0.2) + 0.02), p((hall.y + hi) / 2, R + 0.16), p(hi, R + 0.24)], (t) => 0.06 + 0.06 * Math.min(1, t * 3), 6, { kind: "stalk", col: tone(under, 0.8) });
  }
  for (let k = 0; k < 4; k++) {
    const a = h.door.turn + (k / 4) * TAU + 0.4;
    lamps.put({ p: [m[0] + Math.sin(a) * (R + 1.2), hall.y + 0.6, m[2] + Math.cos(a) * (R + 1.2)], r: 6 + h.r * 0.5, col: AMBER[(h.seed + 1) % AMBER.length], power: 0.75, when: wakesAt(hall.y), by: h.id, means: "company" });
  }
  // the rooms in the stalk
  for (const f of h.floors.slice(0, -2))
    for (let k = 0; k < 3; k++) {
      const t = h.door.turn + (f === h.floors[0] ? 1.4 : 0.7) + k * 1.75;
      const c = mid(f.y + 1.1);
      const r = sr(f.y + 1.1) + (cap ? 0.12 : 0.05);
      knot(g, fine, [c[0] + Math.sin(t) * r, f.y + 1.15, c[2] + Math.cos(t) * r], [Math.sin(t), 0, Math.cos(t)], 0.32, 0.36, h.seed + k, tone(skinCol, 0.7));
    }
  const d = mid(y0);
  door(g, fine, lamps, [d[0] + Math.sin(h.door.turn) * (sr(y0) + 0.12), y0 + 0.02, d[2] + Math.cos(h.door.turn) * (sr(y0) + 0.12)], h.door.turn, "cap", h.seed, parasol ? 1.1 : 0.98);
  // the terrace: a rail, a round table, stools, something in pots, and a chimney that is never cold
  const tr = deck.r(0);
  const top: V3 = [deck.m[0], deck.y, deck.m[1]];
  const drops = (r: number) => (parasol && cap!.habit === 3 ? 0 : -(h.r * 0.5) * 0.98 * (r / h.r) ** 2 * 0.8);
  rail(fine, add(top, [0, drops(tr) + 0.1, 0]), () => tr, 0, TAU, tone(TWINE, 0.9));
  fine.spun(add(top, [tr * 0.3, drops(tr * 0.3), 0]), (v) => [v < 0.7 ? 0.1 : 0.62, Math.min(v / 0.7, 1) * 0.42], 8, 4, { kind: "wood", col: rgb("#9a6a40") });
  note({ kind: "thing", p: add(top, [tr * 0.3, drops(tr * 0.3), 0]), n: [0, 1, 0], w: 0.62, h: 0.42 });
  note({ kind: "thing", p: add(top, [-tr * 0.45, drops(tr * 0.45) - 0.2, tr * 0.2]), n: [0, 1, 0], w: 0.4, h: 2.3 });
  for (let k = 0; k < 4; k++) {
    const a = k * 1.57 + h.seed;
    note({ kind: "thing", p: add(top, [tr * 0.3 + Math.sin(a) * 1.05, drops(tr * 0.4), Math.cos(a) * 1.05]), n: [0, 1, 0], w: 0.3, h: 0.3 });
    fine.spun(add(top, [tr * 0.3 + Math.sin(a) * 1.05, drops(tr * 0.4), Math.cos(a) * 1.05]), (v) => [0.24 * Math.sin(0.5 + v * 2.4), v * 0.3], 6, 2, { kind: "cap", col: tone(col, 1.1) });
    leaves.put({ p: add(top, [Math.sin(a + 0.7) * tr * 0.86, drops(tr * 0.86) + 0.1, Math.cos(a + 0.7) * tr * 0.86]), r: 0.85, n: [0, 1, 0], col: GREENS[(h.seed + k) % GREENS.length], form: 3 + (k % 2), seed: h.seed + k, sway: 0.1 });
  }
  chimney(g, add(top, [-tr * 0.45, drops(tr * 0.45) - 0.2, tr * 0.2]), 2.3, 0.3, h.seed);
};

const burl = (g: Grow, fine: Grow, leaves: Leaves, lamps: Lamps, h: Home) => {
  const y0 = h.door.p[1];
  const m: V3 = [h.p[0], y0, h.p[2]];
  const k = h.seed;
  const body = (t: number, y: number) => h.r * (0.98 - 0.12 * ((y - 2.2) / 3) ** 2 + 0.05 * Math.sin(t * 4 + k));
  const bark = rgb(h.col);
  g.spun(
    m,
    (v, a) => {
      const y = mix(-2.6, 6.6, v);
      const shut = Math.sqrt(Math.max(0, 1 - Math.max(0, (y - 4.6) / 2.05) ** 2)) * Math.sqrt(Math.max(0, 1 - Math.max(0, (-0.4 - y) / 2.25) ** 2));
      return [body(a, y) * shut * (1 + 0.05 * Math.sin(a * 9 + y)), y];
    },
    18,
    10,
    { kind: "bark", col: (u, v) => tone(bark, 0.7 + 0.3 * v + 0.1 * Math.sin(u * TAU * 9)) },
  );
  g.tube(curve([h.root, lerp(h.root, m, 0.5), add(m, [0, -0.6, 0])], 1), h.r * 0.5, 8, { kind: "bark", col: tone(bark, 0.7) });
  const t0 = h.door.turn;
  door(g, fine, lamps, [m[0] + Math.sin(t0) * (body(t0, 0.5) + 0.02), y0 + 0.02, m[2] + Math.cos(t0) * (body(t0, 0.5) + 0.02)], t0, "bole", h.seed, 1.05);
  for (const [i, f] of h.floors.entries())
    for (let j = 0; j < 5; j++) {
      const t = t0 + ((j + 0.5 + i * 0.4) / 5) * TAU;
      const y = f.y + 1.3 - y0;
      const r = body(t, y) * (i ? 0.98 : 1) + 0.12;
      knot(g, fine, [m[0] + Math.sin(t) * r, f.y + 1.3, m[2] + Math.cos(t) * r], [Math.sin(t), 0, Math.cos(t)], 0.42, 0.5, h.seed + j + i * 5, tone(bark, 0.6));
    }
  shelf(g, fine, [m[0] + Math.sin(t0 + 2) * h.r * 0.86, y0 + 2.75, m[2] + Math.cos(t0 + 2) * h.r * 0.86], t0 + 2, 1.9, rgb("#c98a4a"), rgb("#ecd9b4"));
  // roofs are layered leaf
  for (let j = 0; j < 16; j++) {
    const a = j * 2.4;
    const d = h.r * 0.95 * Math.sqrt((j + 0.5) / 16);
    leaves.put({ p: add(m, [Math.sin(a) * d, 6.9 - (d / h.r) ** 2 * 1.9, Math.cos(a) * d]), r: 1.7, n: [Math.sin(a) * 0.6, 1, Math.cos(a) * 0.6], col: tone(GREENS[(h.seed + (j % 2)) % GREENS.length], 0.95), form: 0, seed: h.seed + j, sway: 0.08 });
  }
  chimney(g, add(m, [h.r * 0.3, 6, 0]), 2.4, 0.27, h.seed);
  lamps.put({ p: add(m, [0, 2, 0]), r: h.r + 6, col: AMBER[0], power: 0.5, when: wakesAt(y0), by: h.id, means: "company" });
};

const pod = (g: Grow, fine: Grow, leaves: Leaves, lamps: Lamps, h: Home) => {
  const t0 = h.door.turn;
  const [c, s] = [Math.cos(t0), Math.sin(t0)];
  /** along the hull, across it, and up: the door is on its long side */
  const at = (x: number, y: number, z: number): V3 => [h.p[0] + x * c + z * s, y, h.p[2] - x * s + z * c];
  const L = h.r;
  const hull = rgb(h.col);
  const wide = (x: number) => Math.sqrt(Math.max(0, 1 - Math.abs(x) ** 2.3));
  // the hull, ribbed lengthwise, with both ends drawn out to a beak
  g.sheet(
    12,
    14,
    (u, v) => {
      const x = (v * 2 - 1) * 0.999;
      const w = wide(x);
      const a = -0.18 + u * (Math.PI + 0.36);
      const k = 1 + 0.045 * Math.cos(a * 9);
      return at(x * L * 1.05, 1.5 - Math.sin(a) * 1.95 * (0.35 + 0.65 * w) * k + 0.9 * Math.abs(x) ** 3, -Math.cos(a) * L * 0.72 * w * k);
    },
    { kind: "wood", flip: true, col: (u, v) => tone(hull, 0.62 + 0.35 * Math.abs(Math.cos(u * 14)) + 0.1 * Math.sin(v * 30)) },
  );
  // the lid stands open on its long hinge, held by a bladder-pod
  const lift = 0.16 + dice(h.seed) * 0.16;
  g.sheet(
    10,
    14,
    (u, v) => {
      const x = (v * 2 - 1) * 0.985;
      const w = wide(x);
      const a = u * Math.PI;
      const zz = -Math.cos(a) * L * 0.74 * w;
      const yy = Math.sin(a) * 2.9 * (0.25 + 0.75 * w);
      const from = zz + L * 0.74;
      return at(x * L * 1.05, 2.15 + yy + from * lift + 0.7 * Math.abs(x) ** 3, zz);
    },
    { kind: "wood", col: (u, v) => tone(blend(hull, rgb("#e6cf86"), 0.35), 0.72 + 0.3 * Math.abs(Math.cos(u * 14)) + 0.08 * Math.sin(v * 24)) },
  );
  // between the two one sees in: a band of light
  g.sheet(
    18,
    1,
    (u, v) => {
      const x = Math.cos(u * Math.PI);
      return at(x * L * 0.9, 1.7 + v * (0.5 + lift * L * 1.35) * (0.25 + 0.75 * wide(x)), L * 0.66 * wide(x) + 0.02);
    },
    { kind: "amber", flip: false, col: AMBER[h.seed % AMBER.length], far: [3, 1] },
  );
  for (const x of [-0.55, 0.55]) knot(g, fine, at(x * L, 1.35, -L * 0.62), [-s, 0, -c], 0.36, 0.36, h.seed + x * 4);
  door(g, fine, lamps, [h.p[0] + s * L * 0.735, 0.9, h.p[2] + c * L * 0.735], t0, "reed", h.seed, 0.95);
  // a lily leaf for a landing stage
  fine.sheet(12, 1, (u, v) => at(Math.sin(u * TAU) * 1.5 * v, 0.62, L * 0.74 + 0.8 + Math.cos(u * TAU) * 1.1 * v), { kind: "leaf", round: true, flip: true, col: GREENS[2] });
  mooring(g, h, at(L * 1.0, 2.3, 0));
  lamps.put({ p: at(0, 2.4, L * 0.74 + 1.5), r: 9, col: AMBER[h.seed % AMBER.length], power: 0.8, when: wakesAt(2), by: h.id, means: "company" });
  lamps.put({ p: at(0, 1.0, -L * 0.74 - 1), r: 8, col: [0.1, 0.42, 1], power: 0.35, when: wakesAt(2), by: "water", means: "water" });
  for (let k = 0; k < 4; k++) leaves.put({ p: at((k - 1.5) * L * 0.42, 0.25, -L * 0.8 - 0.7), r: 1.2, n: [0, 1, 0], up: [0, 1, 0], col: GREENS[(h.seed + k) % GREENS.length], form: 4, seed: h.seed + k, sway: 0.2 });
};
const mooring = (g: Grow, h: Home, from: V3) => {
  const to = h.root;
  const m = lerp(from, to, 0.5);
  m[1] = Math.min(from[1], to[1]) - 0.5;
  g.tube(curve([from, m, add(to, [0, 0.4, 0])], 1.4), 0.09, 4, { kind: "wood", col: TWINE, far: [0, 0] });
};
const raft = (g: Grow, fine: Grow, _leaves: Leaves, lamps: Lamps, h: Home) => {
  const t0 = h.door.turn;
  // broad lily leaves with turned-up rims, one lapped over the next
  const pads: [number, number, number][] = [[0, 0, h.r], ...[1.9, 3.4, 4.9].map((a, i): [number, number, number] => [Math.sin(t0 + a) * h.r * 1.05, Math.cos(t0 + a) * h.r * 1.05, h.r * (0.34 + dice(h.seed + i) * 0.16)])];
  for (const [i, [x, z, r]] of pads.entries()) {
    g.sheet(
      20,
      3,
      (u, v) => {
        const a = u * TAU + 0.2;
        const notch = 1 - 0.5 * Math.exp(-(((u - 0.5) * 9) ** 2)) * (i ? 1 : 0);
        const k = r * v * notch;
        return [h.p[0] + x + Math.sin(a) * k, 0.34 + (i ? -0.1 : 0) + (v === 1 ? 0.34 : 0.04 * Math.sin(u * TAU * 9) * v), h.p[2] + z + Math.cos(a) * k];
      },
      { kind: "leaf", round: true, flip: true, col: (u, v) => tone(blend(GREENS[(h.seed + i) % GREENS.length], rgb("#a03f52"), v > 0.9 ? 0.6 : 0), 0.75 + 0.3 * Math.abs(Math.cos(u * TAU * 9))) },
    );
    g.sheet(16, 1, (u, v) => [h.p[0] + x + Math.sin(u * TAU) * r * (1 - v * 0.12), 0.62 - v * 0.62, h.p[2] + z + Math.cos(u * TAU) * r * (1 - v * 0.12)], { kind: "leaf", round: true, flip: true, col: rgb("#8a4454"), far: [4, 1] });
  }
  // the house is a great bud: petals that lap over one another and part at the tip
  const col = rgb(["#f3c7cf", "#f2e3b8", "#e7a6b4", "#cfe0d2"][h.seed % 4]);
  const many = 7;
  const R = h.r * 0.74;
  for (let k = 0; k < many; k++)
    for (const ring of [0, 1]) {
      const a0 = t0 + ((k + 0.5 + ring * 0.5) / many) * TAU;
      g.sheet(
        4,
        6,
        (u, v) => {
          const a = a0 + (u - 0.5) * (TAU / many) * 1.5 * Math.sqrt(Math.max(0.02, 1 - v ** 2.4));
          const r = R * (0.72 + 0.38 * Math.sin(v * 2.5 + 0.35) - 0.62 * v * v) * (ring ? 0.94 : 1.03) + (v > 0.85 ? 0.35 : 0);
          return [h.p[0] + Math.sin(a) * r, 0.5 + v * 4.7, h.p[2] + Math.cos(a) * r];
        },
        { kind: "petal", col: (u, v) => blend(blend(col, rgb("#9fb86a"), smooth(0.35, 0, v)), [1, 0.95, 0.88], 0.25 * Math.abs(u - 0.5)), far: [2, 3] },
      );
    }
  for (let k = 0; k < 6; k++) {
    const t = t0 + 0.9 + k * 0.88;
    knot(g, fine, [h.p[0] + Math.sin(t) * R * (k % 2 ? 0.93 : 1.06), 1.9 + (k % 2) * 1.2, h.p[2] + Math.cos(t) * R * (k % 2 ? 0.93 : 1.06)], [Math.sin(t), 0.1, Math.cos(t)], 0.32, 0.4, h.seed + k, rgb("#b98a7a"));
  }
  door(g, fine, lamps, [h.p[0] + Math.sin(t0) * R * 1.14, 0.55, h.p[2] + Math.cos(t0) * R * 1.14], t0, "reed", h.seed, 0.95);
  mooring(g, h, [h.p[0] + Math.sin(t0 + 0.5) * h.r, 0.6, h.p[2] + Math.cos(t0 + 0.5) * h.r]);
  lamps.put({ p: [h.p[0], 2.6, h.p[2]], r: h.r + 6, col: AMBER[(h.seed + 3) % AMBER.length], power: 0.7, when: wakesAt(2), by: h.id, means: "company" });
};

const nest = (g: Grow, fine: Grow, leaves: Leaves, lamps: Lamps, h: Home) => {
  void 0;
  const y0 = h.floors[0].y;
  const m: V3 = [h.p[0], y0, h.p[2]];
  const grip = h.held[0].at;
  const top = h.root;
  const col = rgb(h.col);
  const under = rgb(h.under);
  const t0 = h.door.turn;
  // the crook it hangs from: living wood that reaches out over it and forks
  const out = unit([m[0] - grip[0], 0, m[2] - grip[2]]);
  const reach = add(top, mul(out, 0.6));
  g.tube(curve([grip, add(lerp(grip, top, 0.45), [0, 1.7, 0]), add(top, [0, 0.5, 0]), add(reach, mul(out, h.r * 0.9))], 1.1), (t) => mix(0.62, 0.2, t), 7, { kind: "bark", col: rgb("#6f5338") });
  const lines = 5;
  const ring = h.r * 0.86;
  for (let k = 0; k < lines; k++) {
    const a = t0 + ((k + 0.5) / lines) * TAU;
    const hook = add(top, [Math.sin(a) * 0.35, 0.35, Math.cos(a) * 0.35]);
    g.tube([hook, [m[0] + Math.sin(a) * ring, y0 + (h.form === "tent" ? 0.4 : 3.2), m[2] + Math.cos(a) * ring]], 0.05, 3, { kind: "silk", col: tone(col, 0.9), far: [0, 0] });
  }
  leaves.put({ p: add(reach, mul(out, h.r)), r: 1.9, n: [0, 1, 0], col: GREENS[h.seed % GREENS.length], form: 0, seed: h.seed, sway: 0.4 });
  // the woven bowl
  const weave = (u: number, v: number) => 0.7 + 0.35 * Math.abs(Math.sin(u * TAU * 11 + (Math.round(v * 8) % 2) * 1.57)) * (Math.round(v * 8) % 2 ? 0.75 : 1);
  g.spun(
    [m[0], y0 - 1.6, m[2]],
    (v, a) => [h.r * (0.12 + 0.9 * Math.sin(Math.min(1, v * 1.12) * 1.5)) * (1 + 0.02 * Math.sin(a * 11)), v * (h.form === "tent" ? 2.3 : 3.3)],
    18,
    6,
    { kind: "wood", col: (u, v) => tone(blend(TWINE, under, 0.4), weave(u, v)) },
  );
  if (h.form === "tent") {
    // silk drawn up to one point and tied back at the door
    g.sheet(
      20,
      6,
      (u, v) => {
        const a = t0 + 0.42 + u * (TAU - 0.84);
        const scallop = 1 + 0.07 * Math.cos(u * 40) * (1 - v);
        const r = h.r * (1.2 * (1 - v) ** 1.5 + 0.06) * scallop;
        return [m[0] + Math.sin(a) * r, y0 + 0.5 + v * 6.3, m[2] + Math.cos(a) * r];
      },
      { kind: "silk", col: (u, v) => blend(Math.floor(u * 10) % 2 ? col : under, col, v * 0.4), sway: (_, v) => 0.06 * (1 - v) },
    );
    g.sheet(4, 5, (u, v) => {
      const a = t0 + (u - 0.5) * 0.84;
      const r = h.r * (1.12 * (1 - v) ** 1.5 + 0.05);
      return [m[0] + Math.sin(a) * r, y0 + 0.5 + v * 6.2, m[2] + Math.cos(a) * r];
    }, { kind: "amber", col: AMBER[h.seed % AMBER.length], far: [2, 5] });
  } else {
    // a drop of silk with a long tail to the wood
    g.spun(
      [m[0], y0 + 1.6, m[2]],
      (v, a) => [h.r * (1.0 * Math.cos(v * 1.5) ** 0.8 + 0.05) * (1 + 0.025 * Math.sin(a * 6 + v * 8)), v * 4.4],
      16,
      6,
      { kind: "silk", col: (u, v) => blend(col, under, 0.35 * Math.abs(Math.sin(v * 14 + u * 3))) },
    );
    for (let k = 0; k < 6; k++) {
      const t = t0 + 0.75 + k * 0.95;
      const high = k % 2;
      const r = h.r * (high ? 0.86 : 1.02);
      knot(g, fine, [m[0] + Math.sin(t) * r, y0 + 1.2 + high * 2.0, m[2] + Math.cos(t) * r], [Math.sin(t), high * 0.3, Math.cos(t)], 0.32, 0.38, h.seed + k, tone(under, 0.8));
    }
  }
  door(g, fine, lamps, [m[0] + Math.sin(t0) * h.r * 1.0, y0 + 0.02, m[2] + Math.cos(t0) * h.r * 1.0], t0, "skein", h.seed, 0.88);
  // streamers and spools out in the wind
  for (let k = 0; k < 3; k++) {
    const a = t0 + 2 + k * 0.9;
    const p: V3 = [m[0] + Math.sin(a) * h.r * 0.8, y0 - 0.9, m[2] + Math.cos(a) * h.r * 0.8];
    fine.sheet(1, 5, (u, v) => add(p, [Math.cos(a) * (u - 0.5) * 0.35, -v * (2 + dice(h.seed + k) * 2), -Math.sin(a) * (u - 0.5) * 0.35]), { kind: "silk", col: k % 2 ? under : col, sway: (_, v) => v * 0.5 });
    fine.sheet(1, 5, (u, v) => add(p, [Math.cos(a) * (u - 0.5) * 0.35, -v * (2 + dice(h.seed + k) * 2), -Math.sin(a) * (u - 0.5) * 0.35]), { kind: "silk", flip: true, col: k % 2 ? under : col, sway: (_, v) => v * 0.5 });
  }
  lamps.put({ p: add(m, [0, 1.2, 0]), r: h.r + 5.5, col: AMBER[(h.seed + 2) % AMBER.length], power: 0.75, when: wakesAt(y0), by: h.id, means: "company" });
};

export const dwell = (g: Grow, fine: Grow, leaves: Leaves, lamps: Lamps, h: Home) => {
  g.who = fine.who = h.n + 1;
  if (h.form === "hollow") hollow(g, fine, leaves, lamps, h);
  else if (h.form === "shelf" || h.form === "parasol") capHome(g, fine, leaves, lamps, h);
  else if (h.form === "burl") burl(g, fine, leaves, lamps, h);
  else if (h.form === "pod") pod(g, fine, leaves, lamps, h);
  else if (h.form === "raft") raft(g, fine, leaves, lamps, h);
  else nest(g, fine, leaves, lamps, h);
  g.who = fine.who = 0;
};
export const homes = (g: Grow, fine: Grow, leaves: Leaves, lamps: Lamps) => {
  for (const h of HOMES) dwell(g, fine, leaves, lamps, h);
};
void frames;
void noise;
void sub;
