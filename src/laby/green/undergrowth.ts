/**
 * What grows along the roads at arm's length: ferns on the shoulders of the roots, sprigs of moss, clusters of small
 * mushrooms, orchids on the flanks of roots and limbs, beards of hanging moss under them and vine tendrils that curl
 * up from the edges. Ferns, orchids, moss and beards are tufts only near the eye (leaves.ts `near`), mushrooms and
 * tendrils go into the fine Grow, which is only drawn within about 70 units: the first view costs nothing more.
 */
import { add, dice, mul, nearest, TAU, type V3 } from "../base";
import { type Leaves, type Tuft } from "../leaves";
import { Grow, rgb, tone } from "../mesh";
import { WAYS, type Way } from "../net";

const FERN = ["#2f6b32", "#3d7a2e", "#28603e", "#4a8236"].map(rgb);
const SPRIG = ["#6f8f2e", "#86a03a", "#5d8a3c", "#9aae4a"].map(rgb);
const ORCHID = ["#e070b0", "#f0e4f2", "#a060d8", "#f2c04a", "#e8607a", "#fff0d8"].map(rgb);
const BEARD = ["#8a9a6a", "#7d8f5a", "#9aa57a", "#6f8a58"].map(rgb);
const SHROOM = ["#e8dcc0", "#c8902c", "#b0502a", "#a890c0", "#d8b878", "#f0e8e0"].map(rgb);
const TENDRIL = ["#6f8a3a", "#7f9a44", "#5d7a36"].map(rgb);

/** What one road carries, counted for the checks. */
export interface Growth {
  ferns: number;
  sprigs: number;
  orchids: number;
  beards: number;
  mushrooms: number;
  tendrils: number;
  /** where each thing stands, and of what kind: the checks ask that it is beside the road, not on its middle */
  spots: { p: V3; what: keyof Omit<Growth, "spots">; way: number; off: number }[];
}

const widthAt = (w: Way, t: number) => w.w[0] + (w.w[1] - w.w[0]) * t;
/** Walks a line forward only: each step costs what it passes, not the whole line again (base.ts along does that). */
const walker = (pts: readonly V3[]) => {
  let [i, start] = [1, 0];
  return (d: number) => {
    for (;;) {
      const [a, b] = [pts[i - 1], pts[i]];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      if (d <= start + l || i === pts.length - 1) {
        const t = l ? Math.min(1, Math.max(0, (d - start) / l)) : 0;
        const k = 1 / (l || 1);
        return { p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t] as V3, dir: [(b[0] - a[0]) * k, (b[1] - a[1]) * k, (b[2] - a[2]) * k] as V3 };
      }
      start += l;
      i++;
    }
  };
};

/** A few small mushrooms round a point, each a stalk and a cap with its gills beneath. */
export const mushrooms = (g: Grow, at: V3, seed: number) => {
  const many = 3 + Math.floor(dice(seed) * 4);
  const col = SHROOM[Math.floor(dice(seed * 1.3) * SHROOM.length)];
  for (let i = 0; i < many; i++) {
    const a = dice(seed + i * 3.1) * TAU;
    const r = i ? 0.06 + dice(seed + i * 5.7) * 0.16 : 0;
    const h = 0.07 + dice(seed + i * 2.3) * 0.22 * (i ? 0.7 : 1);
    const cap = 0.045 + h * (0.35 + dice(seed + i * 9.1) * 0.3);
    const lean: V3 = [Math.sin(a) * h * 0.25, 0, Math.cos(a) * h * 0.25];
    const foot: V3 = [at[0] + Math.sin(a) * r, at[1] - 0.03, at[2] + Math.cos(a) * r];
    g.spun(foot, (v) => [cap * 0.22 * (1.1 - v * 0.3), v * h], 5, 2, { kind: "stalk", col: tone(SHROOM[0], 0.85), far: [0, 0], dim: [0, 0] }, (v) => [lean[0] * v * v, lean[2] * v * v]);
    // gills from the stalk out to the rim, then the dome over the top
    const top = add(foot, [lean[0], h, lean[2]]);
    g.spun(
      top,
      (v) => (v < 0.35 ? [cap * 0.2 + (v / 0.35) * cap * 0.8, -cap * 0.15 + (v / 0.35) * cap * 0.1] : [cap * Math.cos(((v - 0.35) / 0.65) * 1.5), -cap * 0.05 + cap * 0.62 * Math.sin(((v - 0.35) / 0.65) * 1.5)]),
      7,
      4,
      { kind: "cap", col: (_, v) => (v < 0.35 ? tone(col, 0.6) : tone(col, 0.9 + dice(seed + i) * 0.2)), far: [0, 0], dim: [0, 0] },
    );
  }
  return many;
};

/** A tendril: up and out from where it grows, then curled into a spiral at its tip, as a vine feels for a hold. */
export const tendril = (g: Grow, from: V3, out: V3, seed: number) => {
  const long = 0.6 + dice(seed) * 0.8;
  const up: V3 = [0, 1, 0];
  const pts: V3[] = [];
  const turn = dice(seed * 2.1) > 0.5 ? 1 : -1;
  const n = 15;
  // the side the curl turns about
  const side: V3 = [out[2], 0, -out[0]];
  let p = from;
  let c: V3 | undefined;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    if (t < 0.6) {
      const k = t / 0.6;
      p = add(from, add(mul(up, long * 0.75 * k), add(mul(out, long * 0.35 * Math.sin(k * 1.6)), mul(side, 0.08 * Math.sin(k * 4 + seed)))));
      pts.push(p);
    } else {
      // the curl: round and round, tighter towards its end
      const k = (t - 0.6) / 0.4;
      const a = k * TAU * 1.6;
      const r = 0.13 * (1 - k * 0.7);
      c ??= add(pts[pts.length - 1], mul(out, 0.13));
      pts.push(add(c, add(mul(out, -Math.cos(a) * r), add(mul(up, Math.sin(a) * r * turn), mul(side, k * 0.05)))));
    }
  }
  g.tube(pts, (t) => 0.032 * (1 - t * 0.65), 3, { kind: "wood", col: TENDRIL[seed % TENDRIL.length], far: [0, 0], dim: [0, 0], sway: 0.25 }, { ends: true });
};

/** Everything that grows along the roads that are always there. */
export const undergrowth = (fine: Grow, leaves: Pick<Leaves, "put">, all: readonly Way[] = WAYS): Growth => {
  const got: Growth = { ferns: 0, sprigs: 0, orchids: 0, beards: 0, mushrooms: 0, tendrils: 0, spots: [] };
  const note = (what: keyof Omit<Growth, "spots">, p: V3, w: Way, off: number) => {
    got[what]++;
    got.spots.push({ p, what, way: w.id, off });
  };
  // at a sharp bend of a wide root the outside of one stretch lies on the next: nothing grows where feet go
  const clear = (w: Way, p: V3, half: number) => nearest(w.pts, p).off >= half * 0.76;
  for (const w of all) {
    if (w.hours !== "always" || w.pts.length < 2 || w.long < 3) continue;
    // a street round an Elder is its gallery: what grows there grows in its planters
    if (w.form === "ring") continue;
    const root = w.kind === "root";
    const limb = w.kind === "branch";
    const every = w.lane ? 2.6 : 1.5;
    const go = walker(w.pts);
    for (let d = 0.9; d < w.long - 0.9; d += every * (0.7 + dice(w.id * 3 + d) * 0.6)) {
      const { p, dir } = go(d);
      const l = Math.hypot(dir[0], dir[2]) || 1;
      const side: V3 = [dir[2] / l, 0, -dir[0] / l];
      const half = widthAt(w, d / w.long) / 2;
      for (const s of [-1, 1]) {
        const roll = dice(w.id * 131.7 + d * 7.1 + s * 3.3);
        const seed = Math.floor(w.id * 977 + d * 31 + (s + 1) * 7);
        const out = mul(side, s);
        // on the shoulder, outside what is trodden (tread covers 72 % of the width) and inside the rails
        const edge = (k: number, y: number): V3 => add(p, add(mul(out, half * k), [0, y, 0]));
        if ((root || w.form === "coil") && (!clear(w, edge(0.78, 0), half) || !clear(w, edge(1, -half * 0.45), half))) continue;
        if (root) {
          if (roll < 0.26) {
            const at = edge(0.86 + dice(seed) * 0.1, -0.1);
            leaves.put({ p: at, r: 0.45 + dice(seed * 1.7) * 0.45, n: [out[0], 0.8, out[2]], up: [out[0] * 0.35, 1, out[2] * 0.35], col: tone(FERN[seed % FERN.length], 0.75 + dice(seed) * 0.3), form: 3, seed, sway: 0.25, near: true });
            note("ferns", at, w, 0.86);
          } else if (roll < 0.42) {
            const at = edge(0.8 + dice(seed) * 0.12, -0.03);
            leaves.put({ p: at, r: 0.22 + dice(seed * 1.3) * 0.18, n: [0, 1, 0], up: [0, 1, 0], col: tone(SPRIG[seed % SPRIG.length], 0.8), form: 6, seed, sway: 0.15, near: true });
            note("sprigs", at, w, 0.8);
          } else if (roll < 0.49) {
            const at = edge(0.84 + dice(seed) * 0.1, -0.06);
            got.mushrooms += mushrooms(fine, at, seed) - 1;
            note("mushrooms", at, w, 0.84);
          } else if (roll < 0.58) {
            // on the flank of the root, facing out
            const at = edge(1.02, -half * 0.45);
            leaves.put({ p: at, r: 0.42 + dice(seed) * 0.2, n: [out[0], 0.3, out[2]], up: [out[0] * 0.6, 1, out[2] * 0.6], col: ORCHID[seed % ORCHID.length], form: 7, seed, sway: 0.3, near: true });
            note("orchids", at, w, 1.02);
          } else if (roll < 0.62) {
            const at = edge(0.9, -0.12);
            tendril(fine, at, out, seed);
            note("tendrils", at, w, 0.9);
          } else if (roll < 0.74) {
            // under the arch of the root, a beard of moss
            const at = edge(0.98, -half * 0.75);
            leaves.put({ p: at, r: 0.7 + dice(seed) * 0.6, n: [out[0], 0, out[2]], up: [0, 1, 0], col: tone(BEARD[seed % BEARD.length], 0.8 + dice(seed) * 0.3), form: 8, seed, sway: 0.4, near: true });
            note("beards", at, w, 0.98);
          } else {
            // and moss sprigs wherever nothing else is
            const at = edge(0.8 + dice(seed) * 0.15, -0.04);
            leaves.put({ p: at, r: 0.18 + dice(seed * 1.3) * 0.16, n: [0, 1, 0], up: [0, 1, 0], col: tone(SPRIG[(seed + 1) % SPRIG.length], 0.7 + dice(seed) * 0.2), form: 6, seed, sway: 0.12, near: true });
            note("sprigs", at, w, 0.8);
          }
          continue;
        }
        // limbs and vines: little on the walked top, epiphytes on the flanks, beards beneath
        if (roll < 0.14 && limb) {
          const at = edge(0.84, -0.05);
          leaves.put({ p: at, r: 0.2 + dice(seed) * 0.15, n: [0, 1, 0], up: [0, 1, 0], col: tone(SPRIG[seed % SPRIG.length], 0.8), form: 6, seed, sway: 0.15, near: true });
          note("sprigs", at, w, 0.84);
        } else if (roll < 0.3) {
          const at = edge(1.05, -half * 0.5);
          leaves.put({ p: at, r: 0.5 + dice(seed) * 0.45, n: [out[0], 0.6, out[2]], up: [out[0] * 0.8, 1, out[2] * 0.8], col: tone(FERN[seed % FERN.length], 0.8), form: 3, seed, sway: 0.3, near: true });
          note("ferns", at, w, 1.05);
        } else if (roll < 0.38) {
          const at = edge(1.05, -half * 0.4);
          leaves.put({ p: at, r: 0.4 + dice(seed) * 0.2, n: [out[0], 0.3, out[2]], up: [out[0] * 0.7, 1, out[2] * 0.7], col: ORCHID[seed % ORCHID.length], form: 7, seed, sway: 0.3, near: true });
          note("orchids", at, w, 1.05);
        } else if (roll < 0.58) {
          const at = edge(0.7 + dice(seed) * 0.3, -half * (limb ? 0.95 : 0.85) - 0.1);
          leaves.put({ p: at, r: 0.7 + dice(seed) * 0.8, n: [out[0], 0, out[2]], up: [0, 1, 0], col: tone(BEARD[seed % BEARD.length], 0.8 + dice(seed) * 0.3), form: 8, seed, sway: 0.45, near: true });
          note("beards", at, w, 0.7);
        } else if (roll < 0.63) {
          const at = edge(0.97, 0.05);
          tendril(fine, at, out, seed);
          note("tendrils", at, w, 0.97);
        } else if (roll < 0.67 && limb) {
          const at = edge(0.86, -0.06);
          got.mushrooms += mushrooms(fine, at, seed) - 1;
          note("mushrooms", at, w, 0.86);
        } else if (limb) {
          const at = edge(0.8 + dice(seed) * 0.12, -0.04);
          leaves.put({ p: at, r: 0.18 + dice(seed) * 0.15, n: [0, 1, 0], up: [0, 1, 0], col: tone(SPRIG[(seed + 2) % SPRIG.length], 0.75), form: 6, seed, sway: 0.12, near: true });
          note("sprigs", at, w, 0.8);
        } else if (roll < 0.85) {
          const at = edge(0.75 + dice(seed) * 0.25, -half * 0.85 - 0.1);
          leaves.put({ p: at, r: 0.5 + dice(seed) * 0.5, n: [out[0], 0, out[2]], up: [0, 1, 0], col: tone(BEARD[(seed + 1) % BEARD.length], 0.75 + dice(seed) * 0.3), form: 8, seed, sway: 0.45, near: true });
          note("beards", at, w, 0.75);
        }
      }
    }
  }
  return got;
};

/**
 * The undergrowth is grown where the eye comes, not all at once: 150,000 units of road would take seconds before the
 * first picture. The roads are parted into regions; `step` grows at once every region the eye is within NOW of
 * (so a jump in time or place never shows bare roads), and those within SOON while time is left this picture.
 */
export class Undergrowth {
  static NOW = 80;
  static SOON = 150;
  readonly regions: { c: V3; r: number; ways: Way[]; done: boolean }[] = [];
  grown = 0;
  constructor(all: readonly Way[] = WAYS, cell = 70) {
    const by = new Map<string, Way[]>();
    for (const w of all) {
      if (w.hours !== "always" || w.pts.length < 2 || w.long < 3 || w.form === "ring") continue;
      const m = w.pts[w.pts.length >> 1];
      const k = `${Math.round(m[0] / cell)}/${Math.round(m[1] / cell)}/${Math.round(m[2] / cell)}`;
      (by.get(k) ?? by.set(k, []).get(k)!).push(w);
    }
    for (const ways of by.values()) {
      const c: V3 = [0, 0, 0];
      let n = 0;
      for (const w of ways) for (const p of w.pts) (c[0] += p[0], c[1] += p[1], c[2] += p[2], n++);
      const mid: V3 = [c[0] / n, c[1] / n, c[2] / n];
      let r = 0;
      for (const w of ways) for (const p of w.pts) r = Math.max(r, Math.hypot(p[0] - mid[0], p[1] - mid[1], p[2] - mid[2]));
      this.regions.push({ c: mid, r: r + 3, ways, done: false });
    }
  }
  /** Grows what the eye is near; `made` gets each region's fine Grow and its tufts. Gives how many regions grew. */
  step(eye: V3, made: (fine: Grow, tufts: Tuft[]) => void, ms = 3) {
    const t0 = performance.now();
    let n = 0;
    for (const g of this.regions) {
      if (g.done) continue;
      const d = Math.hypot(eye[0] - g.c[0], eye[1] - g.c[1], eye[2] - g.c[2]) - g.r;
      if (d > Undergrowth.SOON || (d > Undergrowth.NOW && performance.now() - t0 > ms)) continue;
      const [fine, tufts] = [new Grow(62), [] as Tuft[]];
      this.grown += undergrowth(fine, { put: (t) => tufts.push(t) }, g.ways).spots.length;
      g.done = true;
      n++;
      made(fine, tufts);
    }
    return n;
  }
}
