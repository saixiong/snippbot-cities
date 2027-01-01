/**
 * Measures of the Tree and the density, as pure sums over the numbers the city is drawn from. Each takes its data as
 * arguments, so that a test can hand it a planted fault and see it fail.
 */
import { flat, last, lengthOf, turnGap, turnOf, type V3 } from "./base";
import { bridges, GENTLE, openAt, slopeOf, STEEP, type Way } from "./net";

// ── the trunk: no long bare stretch ──────────────────────────────────
/** Something that dresses the trunk: a home, a garden, a station, the root of a bough. Turn and height. */
export interface Dress {
  turn: number;
  y: number;
  /** how far up and down it covers the bark */
  h: number;
}
/**
 * The longest stretch of bark with nothing on it, looked for up `lines` lines round the trunk between two heights.
 * Each line sees what lies within `wide` of its turn.
 */
export const longestBare = (dress: readonly Dress[], o: { from: number; to: number; lines?: number; wide?: number }) => {
  const lines = o.lines ?? 24;
  const wide = o.wide ?? Math.PI / lines;
  let worst = { gap: 0, turn: 0, y: 0 };
  for (let i = 0; i < lines; i++) {
    const turn = (i / lines) * Math.PI * 2;
    const spans = dress
      .filter((d) => Math.abs(turnGap(turn, d.turn)) <= wide)
      .map((d) => [d.y - d.h / 2, d.y + d.h / 2] as const)
      .sort((a, b) => a[0] - b[0]);
    let y = o.from;
    for (const [lo, hi] of [...spans, [o.to, o.to] as const]) {
      if (lo - y > worst.gap) worst = { gap: lo - y, turn, y };
      y = Math.max(y, hi);
      if (y >= o.to) break;
    }
  }
  return worst;
};

// ── the air between the floor and the crown ──────────────────────────
/** Something that fills space: a ball, or a line of balls. */
export type Body = { at: V3; r: number } | { line: readonly V3[]; r: number } | { egg: V3; wide: number; high: number };
/**
 * The share of cubes of `cell` in a cylinder round the Tree, between two heights, that hold nothing at all: no wood, no
 * leaves, no road, no home. 0 is solid, 1 is empty sky.
 */
export const emptyAir = (bodies: readonly Body[], o: { r: number; from: number; to: number; cell?: number }) => {
  const c = o.cell ?? 10;
  const full = new Set<number>();
  const key = (i: number, j: number, k: number) => (i + 200) * 160000 + (j + 200) * 400 + (k + 200);
  const ball = (p: V3, r: number) => {
    const [i0, i1] = [Math.floor((p[0] - r) / c), Math.floor((p[0] + r) / c)];
    const [j0, j1] = [Math.floor((p[1] - r) / c), Math.floor((p[1] + r) / c)];
    const [k0, k1] = [Math.floor((p[2] - r) / c), Math.floor((p[2] + r) / c)];
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++)
        for (let k = k0; k <= k1; k++) {
          // the nearest point of the cube to the ball's middle
          const q = [Math.max(i * c, Math.min(p[0], (i + 1) * c)), Math.max(j * c, Math.min(p[1], (j + 1) * c)), Math.max(k * c, Math.min(p[2], (k + 1) * c))];
          if (Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) <= r) full.add(key(i, j, k));
        }
  };
  for (const b of bodies) {
    if ("at" in b) ball(b.at, b.r);
    else if ("line" in b) {
      for (let n = 1; n < b.line.length; n++) {
        const [a, z] = [b.line[n - 1], b.line[n]];
        const steps = Math.max(1, Math.ceil(Math.hypot(z[0] - a[0], z[1] - a[1], z[2] - a[2]) / (c * 0.5)));
        for (let s = 0; s <= steps; s++) ball([a[0] + ((z[0] - a[0]) * s) / steps, a[1] + ((z[1] - a[1]) * s) / steps, a[2] + ((z[2] - a[2]) * s) / steps], b.r);
      }
    } else {
      // an egg of leaves: filled where its skin and inside are
      const { egg, wide, high } = b;
      for (let x = -wide; x <= wide; x += c * 0.6)
        for (let y = -high; y <= high; y += c * 0.6)
          for (let z = -wide; z <= wide; z += c * 0.6)
            if ((x * x + z * z) / (wide * wide) + (y * y) / (high * high) <= 1) ball([egg[0] + x, egg[1] + y, egg[2] + z], c * 0.3);
    }
  }
  let [all, empty] = [0, 0];
  for (let i = Math.floor(-o.r / c); i <= Math.floor(o.r / c); i++)
    for (let k = Math.floor(-o.r / c); k <= Math.floor(o.r / c); k++) {
      if (Math.hypot((i + 0.5) * c, (k + 0.5) * c) > o.r) continue;
      for (let j = Math.floor(o.from / c); j < Math.floor(o.to / c); j++) {
        all++;
        if (!full.has(key(i, j, k))) empty++;
      }
    }
  return empty / all;
};

// ── the Elders: how many ways of growing, and how mixed ──────────────
export interface Tree {
  id: string;
  x: number;
  z: number;
  h: number;
  habit: number;
  crown: number;
  /** how wide its head is */
  wide: number;
  lean: number;
}
export const variety = (trees: readonly Tree[]) => {
  const habits = new Set(trees.map((t) => t.habit)).size;
  const crowns = new Set(trees.map((t) => t.crown)).size;
  const kinds = new Set(trees.map((t) => `${t.habit}/${t.crown}`)).size;
  const hs = trees.map((t) => t.h);
  const mean = hs.reduce((a, b) => a + b, 0) / hs.length;
  const spread = Math.sqrt(hs.reduce((a, b) => a + (b - mean) ** 2, 0) / hs.length) / mean;
  const bands = new Set(hs.map((h) => Math.floor(h / 40))).size;
  // next to each tree, the nearest one: how often they are the same shape
  let same = 0;
  let touch = 0;
  for (const t of trees) {
    let best: Tree | null = null;
    let d = Infinity;
    for (const q of trees) {
      if (q === t) continue;
      const l = Math.hypot(q.x - t.x, q.z - t.z);
      if (l < d) [best, d] = [q, l];
    }
    if (best && best.habit === t.habit && best.crown === t.crown) same++;
    // heads that reach into another's
    if (trees.some((q) => q !== t && Math.hypot(q.x - t.x, q.z - t.z) < (q.wide + t.wide) * 0.9 && Math.abs(q.h - t.h) < (q.wide + t.wide) * 0.8)) touch++;
  }
  const leans = new Set(trees.map((t) => Math.min(4, Math.floor(t.lean / 5)))).size;
  return { habits, crowns, kinds, spread, bands, sameAsNeighbour: same / trees.length, interlocked: touch / trees.length, leans };
};

// ── paths that cross behind each other ───────────────────────────────
/**
 * How many pairs of ways pass one over the other, seen from above, counted in the layer of the upper one. Ways that
 * meet at a node, or belong to the same ring or coil, are not crossings.
 */
export const crossings = (ways: readonly Way[], layerOf: (y: number) => string, o: { gap?: number; step?: number } = {}) => {
  const gap = o.gap ?? 2.5;
  const step = o.step ?? 4;
  const CELL = 16;
  const segs: { w: Way; a: V3; b: V3 }[] = [];
  for (const w of ways) {
    const pts: V3[] = [w.pts[0]];
    let run = 0;
    for (let i = 1; i < w.pts.length; i++) {
      run += flat(w.pts[i - 1], w.pts[i]);
      if (run >= step || i === w.pts.length - 1) {
        pts.push(w.pts[i]);
        run = 0;
      }
    }
    for (let i = 1; i < pts.length; i++) segs.push({ w, a: pts[i - 1], b: pts[i] });
  }
  const grid = new Map<number, number[]>();
  segs.forEach((s, n) => {
    const [i0, i1] = [Math.floor(Math.min(s.a[0], s.b[0]) / CELL), Math.floor(Math.max(s.a[0], s.b[0]) / CELL)];
    const [k0, k1] = [Math.floor(Math.min(s.a[2], s.b[2]) / CELL), Math.floor(Math.max(s.a[2], s.b[2]) / CELL)];
    for (let i = i0; i <= i1; i++)
      for (let k = k0; k <= k1; k++) {
        const key = (i + 500) * 1000 + k + 500;
        const l = grid.get(key);
        if (l) l.push(n);
        else grid.set(key, [n]);
      }
  });
  const seen = new Set<string>();
  const out: Record<string, number> = {};
  for (const list of grid.values())
    for (let x = 0; x < list.length; x++)
      for (let y = x + 1; y < list.length; y++) {
        const [s, t] = [segs[list[x]], segs[list[y]]];
        if (s.w === t.w || s.w.a === t.w.a || s.w.a === t.w.b || s.w.b === t.w.a || s.w.b === t.w.b) continue;
        if (s.w.on && s.w.on === t.w.on && (s.w.form === "ring" || s.w.form === "coil") && (t.w.form === "ring" || t.w.form === "coil")) continue;
        const pair = s.w.id < t.w.id ? `${s.w.id}/${t.w.id}` : `${t.w.id}/${s.w.id}`;
        if (seen.has(pair)) continue;
        // where they cross, seen from above
        const [p, r] = [[s.a[0], s.a[2]], [s.b[0] - s.a[0], s.b[2] - s.a[2]]];
        const [q, u] = [[t.a[0], t.a[2]], [t.b[0] - t.a[0], t.b[2] - t.a[2]]];
        const den = r[0] * u[1] - r[1] * u[0];
        if (Math.abs(den) < 1e-9) continue;
        const f = ((q[0] - p[0]) * u[1] - (q[1] - p[1]) * u[0]) / den;
        const g = ((q[0] - p[0]) * r[1] - (q[1] - p[1]) * r[0]) / den;
        if (f < 0 || f > 1 || g < 0 || g > 1) continue;
        const [ys, yt] = [s.a[1] + (s.b[1] - s.a[1]) * f, t.a[1] + (t.b[1] - t.a[1]) * g];
        if (Math.abs(ys - yt) < gap) continue;
        seen.add(pair);
        const layer = layerOf(Math.max(ys, yt));
        out[layer] = (out[layer] ?? 0) + 1;
      }
  return out;
};

// ── two ways out of every door, at every hour ────────────────────────
/**
 * The doors that do not have two ways to the Tree that share no piece of road: those a single cut way would part from
 * it. Only ways open at that hour count.
 */
export const lonelyDoors = (ways: readonly Way[], count: number, doors: readonly number[], tree: number, hour: number) => {
  const open = (w: Way) => openAt(w, hour) === 1;
  const cut = bridges(ways, count, open);
  // what stays joined without the bridges is one piece that survives any single cut
  const to: number[][] = Array.from({ length: count }, () => []);
  for (const w of ways)
    if (open(w) && !cut.has(w.id)) {
      to[w.a].push(w.b);
      to[w.b].push(w.a);
    }
  const with_ = new Uint8Array(count);
  const stack = [tree];
  with_[tree] = 1;
  while (stack.length) {
    const n = stack.pop()!;
    for (const m of to[n])
      if (!with_[m]) {
        with_[m] = 1;
        stack.push(m);
      }
  }
  return doors.filter((d) => !with_[d]);
};

// ── steepness ────────────────────────────────────────────────────────
/** Ways nobody could walk, and ways steeper than gentle that have no steps. */
export const tooSteep = (ways: readonly Way[]) => ({
  unwalkable: ways.filter((w) => slopeOf(w.pts) > STEEP).map((w) => w.id),
  noSteps: ways.filter((w) => slopeOf(w.pts) > GENTLE && !w.steps).map((w) => w.id),
});

// ── glim and water never run uphill in an open channel ───────────────
export const uphill = (runs: readonly { id: string; kind: string; pts: readonly V3[] }[]) =>
  runs
    .filter((r) => r.kind === "channel" || r.kind === "fall")
    .filter((r) => r.pts.some((p, i) => i > 0 && p[1] > r.pts[i - 1][1] + 1e-6))
    .map((r) => r.id);

export { last, lengthOf, turnOf };

// ── the light language of the night ──────────────────────────────────
const hueOf = ([r, g, b]: readonly number[]) => {
  const [mx, mn] = [Math.max(r, g, b), Math.min(r, g, b)];
  if (mx - mn < 1e-6) return { h: 0, s: 0 };
  let h = mx === r ? (g - b) / (mx - mn) : mx === g ? 2 + (b - r) / (mx - mn) : 4 + (r - g) / (mx - mn);
  h = (h * 60 + 360) % 360;
  return { h, s: (mx - mn) / mx };
};
/** Lights whose colour says something other than what they are: glim must be glim's colour, water blue, company
 *  rose or amber, a safe path green, and what wants to be left alone red. Every light belongs to something. */
export const wrongLights = (
  lamps: readonly { col: readonly number[]; means: string; by: string }[],
  glim: (s: number) => readonly number[],
) => {
  const ramp = Array.from({ length: 101 }, (_, i) => glim(i / 100));
  return lamps.filter((l) => {
    if (!l.by) return true;
    const { h, s } = hueOf(l.col);
    if (l.means === "glim") return !ramp.some((c) => Math.hypot(c[0] - l.col[0], c[1] - l.col[1], c[2] - l.col[2]) < 0.06);
    if (l.means === "water") return !(h >= 185 && h <= 235 && s > 0.4);
    if (l.means === "company") return !((h <= 48 || h >= 330) && s > 0.3);
    if (l.means === "path") return !(h >= 85 && h <= 165 && s > 0.3);
    if (l.means === "alone") return !((h <= 14 || h >= 346) && s > 0.7);
    return true;
  });
};

// ── every road grows out of something and into something ─────────────
/**
 * Ways with an end that is neither on living growth (Anwe, an Elder, a bough or limb, a cap, a prop, a door's
 * stoop) nor a fork where at least two other ways meet it; and ways too narrow to walk.
 */
export const looseRoads = (ways: readonly { id: number; a: number; b: number; w: readonly number[] }[], nodes: readonly { on: string }[]) => {
  const deg = new Map<number, number>();
  for (const w of ways) for (const n of [w.a, w.b]) deg.set(n, (deg.get(n) ?? 0) + 1);
  const living = (on: string) => /^(anwe|elder-|cap-|limb-|prop-|firstwater|song|elsewhere|tumble|barter|supper|hands|mirror|drumcap|gills|spill|steeping|saucer|ward|moonmarket|way-)/.test(on);
  return ways.filter((w) => [w.a, w.b].some((n) => !living(nodes[n].on) && (deg.get(n) ?? 0) < 2) || Math.min(...w.w) < 1).map((w) => w.id);
};
