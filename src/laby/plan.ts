/**
 * The valley, the Tree of Life, its seven boughs, the Elders and the Great Caps: numbers only, the same each time.
 * One unit is about two metres. The dark water of the Underglow stands at 0. Drawing, roads, glim and checks all read
 * this, so nothing can stand in two places.
 */
import { clamp, curve, dice, fbm, flat, mix, noise, polar, smooth, TAU, turnGap, turnOf, last, type V3 } from "./base";

export const WATER = 0;
/** A line one walks out along never climbs or falls faster than `most`: what would, is eased from its start. */
export const gentle = (pts: V3[], most: number, start = most, over = 0) => {
  let gone = 0;
  for (let i = 1; i < pts.length; i++) {
    const level = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]);
    gone += level;
    const run = level * mix(start, most, clamp(over ? gone / over : 1));
    pts[i][1] = clamp(pts[i][1], pts[i - 1][1] - run, pts[i - 1][1] + run);
  }
  return pts;
};
/** The sinkhole. Its wall rises to the rim, where the mist lies. */
export const VALLEY = 312;
export const RIM = 236;
export const valleyAt = (turn: number, y = 0) =>
  VALLEY +
  Math.sin(turn * 3 + 1) * 13 +
  Math.sin(turn * 5 + 4) * 8 +
  fbm(Math.sin(turn) * 7, y * 0.03, Math.cos(turn) * 7) * 20 +
  y * 0.09;

// ── the ground ───────────────────────────────────────────────────────
/** The bed of the Underglow: moss islands stand over the water, the wall of the valley climbs out of it. */
export const bed = (x: number, z: number) => {
  const r = Math.hypot(x, z);
  const wall = valleyAt(turnOf([x, 0, z]));
  const isle = fbm(x * 0.021 + 3, 7, z * 0.021) * 11 - 5.4;
  return Math.max(-9, Math.min(isle, 2.6)) + smooth(wall - 46, wall + 4, r) * 15 - smooth(90, 50, r) * 3;
};

// ── Anwe ─────────────────────────────────────────────────────────────
export const ANWE = { top: 420, across: 60, split: 292 };
/** Anwe never stood straight: how far its middle lies from the plumb line, east and south. */
export const lean = (y: number): [number, number] => {
  const k = smooth(4, 70, y) * smooth(300, 235, y);
  return [k * (15 * Math.sin(y * 0.0205 - 0.7) + 3 * Math.sin(y * 0.06)), k * 9 * Math.sin(y * 0.024 + 1.9)];
};
/** The body of the trunk: it leans, swells and draws in. Without a turn, how thick it is about there. */
export const girth = (y: number, turn?: number) => {
  // 60 across just under the crown, swelling to about 85 through the middle of the city and more at the foot
  const r = 30 + 16 * (1 - smooth(60, 285, y)) + 10 * Math.exp(-(y + 4) / 18) - 4.5 * smooth(120, 300, y) + 2.6 * Math.sin(y * 0.043 + 0.6) * smooth(20, 60, y) * smooth(300, 250, y);
  if (turn === undefined) return r;
  const [x, z] = lean(y);
  const lobes = 1.9 * Math.sin(turn * 2 + y * 0.02) + 1.3 * Math.sin(turn * 3 - y * 0.031 + 2);
  return r + x * Math.sin(turn) + z * Math.cos(turn) + lobes * smooth(300, 270, y);
};
/** Anwe is many stems grown into one: they wind both ways, cross, swell and sink into each other. */
export const STEMS = Array.from({ length: 19 }, (_, k) => ({
  t: (k / 19) * TAU + dice(k + 0.3) * 0.5,
  // most wind one way, so that the whole trunk is seen to twist; a few against them, crossing
  rate: (k % 4 === 1 ? -0.6 : 1) * (0.014 + dice(k * 3 + 1) * 0.014),
  bend: 0.14 + dice(k + 4) * 0.34,
  phase: dice(k + 9) * TAU,
  r: 3.2 + dice(k * 5 + 2) ** 1.5 * 9,
  high: 3.5 + dice(k * 7 + 3) * 8.5,
}));
export const stemTurn = (s: (typeof STEMS)[number], y: number) => s.t + s.rate * y + s.bend * Math.sin(y * 0.021 + s.phase) + 0.06 * Math.sin(y * 0.07 + s.phase * 2);
const stems = (turn: number, y: number, r: number) => {
  let [top, second] = [0, 0];
  for (const s of STEMS) {
    const w = s.r * (0.72 + 0.4 * Math.sin(y * 0.037 + s.phase * 3)) + 9 * Math.exp(-(y + 4) / 15);
    const d = (turnGap(stemTurn(s, y), turn) * r) / w;
    if (d < -1 || d > 1) continue;
    const h = (s.high * (0.8 + 0.3 * Math.sin(y * 0.029 + s.phase)) + 5 * Math.exp(-(y + 4) / 14)) * Math.pow(1 - d * d, 0.62);
    if (h > top) [top, second] = [h, top];
    else if (h > second) second = h;
  }
  return top + second * 0.12;
};
/** Fins of the trunk that run out along the great roots, the height of a house at the water. */
const FINS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((k) => ({ t: (k / 12) * TAU + 0.13 + (dice(k + 0.6) - 0.5) * 0.06, h: 16 + dice(k + 0.8) * 16, fall: 16 + dice(k + 0.2) * 16 }));
/** Burls: old wounds grown over, as big as rooms. */
export const BURLS = Array.from({ length: 22 }, (_, k) => ({
  t: dice(k * 2.3 + 1) * TAU,
  y: 30 + dice(k * 3.1 + 2) * 245,
  r: 5.5 + dice(k + 0.4) * 7,
  h: 3 + dice(k + 0.7) * 5,
}));
/** Hollows: where stems have parted, deep and dark. The first is the mouth of the Still Heart, to the viewer. */
export const HOLLOWS = [{ t: 0, y: 0, w: 0.3, h: 9, deep: 12 }];
const lumps = (turn: number, y: number, r: number) => {
  let out = 0;
  for (const f of FINS) {
    const d = turnGap(f.t, turn) / (0.08 + 0.05 * Math.exp(-(y + 6) / 9));
    if (d > -3 && d < 3) out += f.h * Math.exp(-(y + 6) / f.fall) * Math.exp(-d * d);
  }
  for (const b of BURLS) {
    const dy = y - b.y;
    if (dy > b.r || dy < -b.r) continue;
    const q = ((turnGap(b.t, turn) * r) ** 2 + dy * dy) / (b.r * b.r);
    if (q < 1) out += b.h * (1 - q) ** 1.5;
  }
  for (const h of HOLLOWS) {
    const ty = h.y || HEART.y + 7;
    const q = (turnGap(h.t, turn) / h.w) ** 2 + ((y - ty) / h.h) ** 2;
    if (q < 1) out -= h.deep * Math.min(1, (1 - q) * 4);
  }
  return out;
};
/** How deep in a fold of the bark a point lies, 0 on a ridge to 1 at the bottom. */
export const foldAt = (turn: number, y: number) => {
  const a = turn * 17 + y * 0.03 + noise(Math.sin(turn) * 2, y * 0.018, Math.cos(turn) * 2) * 3.4;
  return clamp(Math.pow(0.5 - 0.5 * Math.cos(a), 2.4) * 0.3 + (1 - clamp(stems(turn, y, girth(y)) / 7)) * 0.95 + clamp(-lumps(turn, y, girth(y)) / 6));
};
/** The trunk itself: a ridge for every stem, a deep fold between them, fins at its foot, burls and hollows. */
export const trunkAt = (turn: number, y: number) => {
  const r = girth(y, turn);
  return r - 5.2 + stems(turn, y, r) + lumps(turn, y, r) + noise(Math.sin(turn) * 6 + 9, y * 0.09, Math.cos(turn) * 6) * 1.1;
};
/** What runs on the bark runs over its ridges, not down into every fold. */
export const trunkHull = (turn: number, y: number) => {
  let m = 0;
  for (const [a, b] of [[0, 0], [-0.035, 0], [0.035, 0], [0, 2], [0, -2], [-0.05, 1], [0.05, -1]]) m += Math.max(trunkAt(turn + a, y + b), trunkAt(turn, y));
  return m / 7;
};

/** The great coil: one street that climbs round the trunk from the roots to the crown, in no hurry and never evenly. */
export const COIL = { from: 14, to: 296, pitch: 43, w: 8, start: 2.18, off: 9.6 };
// never evenly: it hurries round in one stretch and hangs back in the next, so its turns lie close here and far apart there
const windAt = (y: number) => 1.15 * Math.sin(y * 0.026 + 1) + 0.45 * Math.sin(y * 0.071 + 2);
export const coilTurn = (y: number) => COIL.start + ((y - COIL.from) / COIL.pitch) * TAU + (windAt(y) - windAt(COIL.from)) * smooth(292, 250, y);
export const coilAt = (y: number): V3 => polar(coilTurn(y), girth(y, coilTurn(y)) + COIL.off, y);
/** Two lesser vines wind with it: one the same way on the other side, one against both. They are joined where they cross. */
export const COUNTER = { from: 22, to: 288, w: 3.6, start: 0.6, pitch: 66 };
export const counterTurn = (y: number) => COUNTER.start - ((y - COUNTER.from) / COUNTER.pitch) * TAU + 0.45 * Math.sin(y * 0.043);
export const thirdTurn = (y: number) => coilTurn(y) + Math.PI + 1.25 * Math.sin(y * 0.034 + 0.4);
/** The height at which the coil passes a turn, nearest to a wanted height. */
export const coilNear = (turn: number, y: number) => {
  let [best, cost] = [y, Infinity];
  let was = turnGap(turn, coilTurn(COIL.from));
  for (let q = COIL.from + 0.5; q <= COIL.to; q += 0.5) {
    const g = turnGap(turn, coilTurn(q));
    if (was <= 0 && g > 0 && g - was < 1) {
      const at = q - (0.5 * g) / (g - was);
      if (Math.abs(at - y) < cost) [best, cost] = [at, Math.abs(at - y)];
    }
    was = g;
  }
  return best;
};
/** The round plaza inside the trunk. Its mouth looks to the viewer. */
export const HEART = { y: coilNear(0, 58), r: 17 };

// ── the seven boughs ─────────────────────────────────────────────────
export interface Bough {
  id: string;
  name: string;
  what: string;
  y: number;
  turn: number;
  /** the middle of its top, from the trunk to the tip */
  pts: V3[];
  /** half its width there */
  half: (t: number) => number;
  long: number;
}
const BOUGH_NAMES: [string, string, string][] = [
  ["firstwater", "Firstwater", "springs and fountains"],
  ["song", "Song", "stages, storytelling hollows and dance floors"],
  ["elsewhere", "Elsewhere", "arrivals, guest houses and the cheerfully collected lost"],
  ["tumble", "Tumble", "slides, swings and net-fields"],
  ["barter", "Barter", "shops in seedpods that open like shutters"],
  ["supper", "Supper", "restaurants in flower cups, nests and gourds"],
  ["hands", "Hands", "workshops of weavers, dyers, carvers and mask-growers"],
];
export const BOUGHS: Bough[] = BOUGH_NAMES.map(([id, name, what], k) => {
  // At no regular height, and to no regular side.
  const turn = [2.35, -0.95, 1.02, -2.2, -3.05, 0.62, -1.45][k];
  const y = coilNear(turn, [258, 236, 208, 186, 152, 136, 108][k]);
  const long = [118, 96, 124, 104, 116, 92, 112][k];
  const bend = [0.34, -0.3, 0.22, -0.42, 0.3, 0.3, -0.36][k];
  const pts = curve(
    Array.from({ length: 9 }, (_, i) => {
      const t = i / 8;
      return polar(
        turn + bend * t * t + Math.sin(t * 6.5 + k * 1.7) * 0.075 * t,
        girth(y, turn) + 8 + long * t,
        y - 1 - 6 * t - [31, 22, 40, 26, 34, 24, 30][k] * t ** 2.1 + Math.sin(t * 7 + k) * 2.2 * t * (1 - t) * 2,
      );
    }),
    3,
  );
  return { id, name, what, y, turn, pts, half: (t) => mix(8.8, 3.5, t ** 1.2) * (1 + 0.07 * Math.sin(t * 17 + k)), long };
});

// ── the crown ────────────────────────────────────────────────────────
export interface Limb {
  id: string;
  pts: V3[];
  half: (t: number) => number;
  turn: number;
}
/** Nine limbs carry the crown, none like the next, and streets run along them. */
export const LIMBS: Limb[] = Array.from({ length: 9 }, (_, k) => {
  const turn = coilTurn(COIL.to) + (k / 9) * TAU + (dice(k + 33) - 0.5) * 0.34;
  const long = [168, 118, 150, 104, 176, 126, 158, 98, 140][k] * 1.15;
  const up = [38, 58, 22, 50, 31, 62, 18, 46, 40][k];
  const pts = gentle(
    curve(
      Array.from({ length: 9 }, (_, i) => {
        const t = i / 8;
        return polar(
          turn + Math.sin(t * 5 + k * 2) * 0.13 * t,
          girth(ANWE.split) - 1 + long * t,
          COIL.to - 1 + up * Math.sin(t * (up < 35 ? 2.5 : 1.7)) * (1 - 0.35 * Math.exp(-t * 9)) + Math.sin(t * 9 + k) * 2.4 * t * (1 - t) * 2,
        );
      }),
      3,
    ),
    0.62,
    0.3,
    40,
  );
  return { id: `limb-${k}`, pts, half: (t) => mix(8, 2.4, t) * (1 + 0.08 * Math.sin(t * 15 + k)), turn };
});

// ── the Great Caps ───────────────────────────────────────────────────
export interface GreatCap {
  id: string;
  name: string;
  x: number;
  z: number;
  /** height of the rim, of the cap over it, and its radius */
  y: number;
  dome: number;
  r: number;
  stalk: number;
  /** how the top runs: a dome, a drum skin, a bowl */
  form: "drum" | "deep" | "bowl" | "petals" | "saucer" | "steps" | "tent" | "nursery";
  col: string;
  under: string;
}
/** How high the canopy's streets run over a point of the valley: low in front, high behind. */
export const canopy = (x: number, z: number) =>
  40 + 62 * smooth(190, -200, z) + noise(x * 0.013 + 5, 0, z * 0.013) * 17;
const CAP_FORMS: [string, string, GreatCap["form"], number, number, string, string][] = [
  // the cap under the tip of each bough, and one of its own
  ["mirror", "The Mirror", "bowl", 27, 5, "#6a3f7e", "#b796c9"],
  ["drumcap", "The Drumcap", "drum", 35, 3.5, "#d8614c", "#f2c3a4"],
  ["gills", "The Quiet Gills", "deep", 31, 13, "#e9e2cf", "#cfd9d2"],
  ["spill", "The Spill", "steps", 24, 8, "#9c3f6b", "#f0cfe0"],
  ["steeping", "The Steeping Ring", "petals", 26, 4, "#e2a33a", "#f4dba6"],
  ["saucer", "The Angler's Saucer", "saucer", 30, 3, "#3f7f92", "#a9cfc9"],
  ["ward", "The Seedling Ward", "nursery", 25, 5, "#c77f9a", "#f0d3d8"],
];
export const GREAT_CAPS: GreatCap[] = CAP_FORMS.map(([id, name, form, r, dome, col, under], k) => {
  const tip = last(BOUGHS[k].pts);
  const turn = turnOf(tip);
  const out = Math.min(Math.hypot(tip[0], tip[2]) + r * 0.34, VALLEY - r - 22);
  const [x, , z] = polar(turn, out, 0);
  return { id, name, x, z, r, dome, col, under, form, y: Math.min(canopy(x, z) + 4, tip[1] - 26), stalk: r * 0.2 };
});
GREAT_CAPS.push({
  id: "moonmarket",
  name: "The Moonmarket",
  ...{ x: 12, z: 232, y: 27, dome: 12, r: 30, stalk: 6, form: "tent" },
  ...{ col: "#3d3566", under: "#d9b8e8" },
});

// ── the great roots ──────────────────────────────────────────────────
export interface Root {
  id: string;
  pts: V3[];
  /** its whole width at both ends */
  w: [number, number];
  /** from the Tree outwards, or from one great root to the next */
  kind: "main" | "cross";
  ends: [number, number][];
}
export const SPOKES = 12;
export const HOOPS = [62, 102, 150, 202, 254] as const;
/** The point where a great root meets a hoop. */
export const rootAt = (k: number, r: number): V3 => {
  const turn = (k / SPOKES) * TAU + 0.13 + Math.sin(r * 0.016 + k * 1.9) * 0.1 + r * 0.0007;
  // From the foot of the trunk the roots go down to the water gently, never in a step.
  const y = mix(13, 8.4 + Math.sin(r * 0.05 + k * 2.3) * 2.8 + dice(k * 9 + Math.round(r / 20)) * 1.2, smooth(62, 96, r));
  return polar(turn, r, y);
};
export const ROOTS: Root[] = (() => {
  const out: Root[] = [];
  /** A root pushed round a stalk keeps the rise and fall it had, spread over the way it now takes. */
  const runs = (pts: readonly V3[]) => pts.map((_, i) => (i ? Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]) : 0)).map(((s) => (d: number) => (s += d))(0));
  const clear = (pts: V3[], w: number) => {
    const moved = push(pts, w);
    const [a, b] = [runs(pts), runs(moved)];
    return moved.map((p, i): V3 => {
      const want = (b[i] / (last(b) || 1)) * last(a);
      let j = 1;
      while (j < a.length - 1 && a[j] < want) j++;
      const t = clamp((want - a[j - 1]) / (a[j] - a[j - 1] || 1));
      return [p[0], mix(pts[j - 1][1], pts[j][1], t), p[2]];
    });
  };
  const push = (pts: V3[], w: number) =>
    pts.map((p): V3 => {
      // round a stalk, never through it
      for (const c of GREAT_CAPS) {
        const d = Math.hypot(p[0] - c.x, p[2] - c.z);
        const need = c.stalk * 1.9 + w / 2 + 3;
        if (d < need) {
          const k = need / (d || 1);
          return [c.x + (p[0] - c.x) * k, p[1], c.z + (p[2] - c.z) * k];
        }
      }
      return p;
    });
  for (let k = 0; k < SPOKES; k++)
    for (let h = 0; h < HOOPS.length - 1; h++) {
      const [a, b] = [HOOPS[h], HOOPS[h + 1]];
      const n = 6;
      out.push({
        id: `root-${k}-${h}`,
        pts: clear(curve(Array.from({ length: n + 1 }, (_, i) => rootAt(k, mix(a, b, i / n))), 3), 16),
        w: [mix(21, 11, h / 4), mix(21, 11, (h + 1) / 4)],
        kind: "main",
        ends: [[k, h], [k, h + 1]],
      });
    }
  for (let h = 0; h < HOOPS.length; h++)
    for (let k = 0; k < SPOKES; k++) {
      // Not every pair is joined: a maze, not a wheel.
      if (h > 0 && h < 4 && dice(k * 7 + h * 31) < 0.2) continue;
      const [a, b] = [rootAt(k, HOOPS[h]), rootAt((k + 1) % SPOKES, HOOPS[h])];
      const [ta, tb] = [turnOf(a), turnOf(a) + turnGap(turnOf(a), turnOf(b))];
      const lift = h ? 2 + dice(k + h * 13) * 4 : 0;
      const sway = h ? (dice(k * 3 + h) - 0.5) * 22 : 0;
      const pts = Array.from({ length: 9 }, (_, i): V3 => {
        const t = i / 8;
        return polar(mix(ta, tb, t), HOOPS[h] + sway * Math.sin(t * Math.PI), mix(a[1], b[1], t) + lift * Math.sin(t * Math.PI));
      });
      out.push({
        id: `hoop-${h}-${k}`,
        pts: clear(curve(pts, 3), 9),
        w: h ? [9.5, 9.5] : [12, 12],
        kind: "cross",
        ends: [[k, h], [(k + 1) % SPOKES, h]],
      });
    }
  return out;
})();
/** the roots' points as x, z and half width, made once (offRoots is asked for every place an Elder or cap might stand) */
let rootPts: Float64Array | null = null;
const offRoots = (x: number, z: number) => {
  if (!rootPts) {
    const all: number[] = [];
    for (const r of ROOTS) for (const p of r.pts) all.push(p[0], p[2], r.w[0] / 2);
    rootPts = Float64Array.from(all);
  }
  let d = Infinity;
  const P = rootPts;
  for (let i = 0; i < P.length; i += 3) {
    const [dx, dz, hw] = [P[i] - x, P[i + 1] - z, P[i + 2]];
    // only a point that may come nearer than the best so far is measured, with the same Math.hypot as before
    const m = d + hw;
    if (m > 0 && dx * dx + dz * dz > m * m * 1.0001 + 1e-9) continue;
    d = Math.min(d, Math.hypot(dx, dz) - hw);
  }
  return d;
};

export const DISTRICTS = [
  // the seven quarters below the boughs, the water below and the crown above
  { id: "firstwater", name: "Firstwater", moss: "#7fc6a4", scent: "wet stone and mint", note: 293.66, most: "bole" },
  { id: "song", name: "Song", moss: "#c9a83c", scent: "warm resin", note: 329.63, most: "cap" },
  { id: "elsewhere", name: "Elsewhere", moss: "#8fae3f", scent: "far-off smoke and orange peel", note: 392.0, most: "bole" },
  { id: "tumble", name: "Tumble", moss: "#4fae5a", scent: "crushed grass", note: 440.0, most: "cap" },
  { id: "barter", name: "Barter", moss: "#b98f4a", scent: "clove and beeswax", note: 493.88, most: "bole" },
  { id: "supper", name: "Supper", moss: "#a7b84a", scent: "broth and charred lime", note: 246.94, most: "cap" },
  { id: "hands", name: "Hands", moss: "#6f8f52", scent: "dye pots and cut cane", note: 220.0, most: "bole" },
  { id: "underglow", name: "The Underglow", moss: "#2f7d72", scent: "deep water and lilies", note: 146.83, most: "reed" },
  { id: "crown", name: "The Crown", moss: "#cfd766", scent: "sun on nectar", note: 587.33, most: "skein" },
] as const;
export type District = (typeof DISTRICTS)[number]["id"];
export const districtAt = (p: V3): District => {
  if (p[1] < 13) return "underglow";
  if (p[1] > 268) return "crown";
  const turn = turnOf(p);
  let [best, gap]: [District, number] = ["firstwater", 9];
  for (const b of BOUGHS) {
    const g = Math.abs(turnGap(turn, turnOf(last(b.pts))));
    if (g < gap) [best, gap] = [b.id as District, g];
  }
  return best;
};
// ── the Elders ───────────────────────────────────────────────────────
export interface Elder {
  id: string;
  n: number;
  x: number;
  z: number;
  /** radius of the trunk at the height of a man, and where its leaves begin */
  r: number;
  h: number;
  /** which way and how far the top leans */
  lean: [number, number];
  /** the levels where its limbs meet the canopy's streets, from below */
  decks: number[];
  walk: number;
  /** the top one of a pillar beside a bough */
  high: number | null;
  bough: string | null;
  /** a giant beside the tip of a limb of the crown, whose head is one with Anwe's */
  limb: string | null;
  crown: number;
  /** its own way of growing: 0 straight, 1 forked, 2 twisted, 3 bottle, 4 stilted, 5 fluted, 6 leaning, 7 strangled, 8 serpent, 9 hunched */
  habit: number;
  /** a slim tree of a few hundred years, that only holds up others' homes */
  young: boolean;
}
export const HABITS = 10;
export const FOOT = 6.5;
const boughOver = (x: number, z: number, r: number) => {
  let low = Infinity;
  for (const b of BOUGHS)
    for (let i = 0; i < b.pts.length; i++)
      if (Math.hypot(b.pts[i][0] - x, b.pts[i][2] - z) < r + 10) low = Math.min(low, b.pts[i][1] - 9);
  // under a limb of the crown, too: a tree there grows up into its leaves, not through its wood
  for (const l of LIMBS)
    for (let i = 0; i < l.pts.length; i += 2)
      if (Math.hypot(l.pts[i][0] - x, l.pts[i][2] - z) < r + 8) low = Math.min(low, l.pts[i][1] - 4);
  return low;
};
/**
 * How high the forest stands. The Elders nearest the Tree are giants whose heads reach up between the boughs and into
 * the edge of the crown, so that from the floor to the crown the air is full of wood. Before the viewer it is lower,
 * but no clearing.
 */
export const forestAt = (x: number, z: number) => {
  const r = Math.hypot(x, z);
  const turn = Math.abs(turnGap(0, turnOf([x, 0, z])));
  // The giants stand beside and behind the Tree; before the viewer the forest is lower, so that the Tree is seen
  // from its roots to its crown, and lowest in the cone through which the visitor first sees the trunk.
  const front = smooth(1.5, 0.7, turn);
  const all = mix(268, 118, smooth(110, 290, r)) + 26 * smooth(60, -200, z);
  const cone = smooth(0.6, 0.3, turn);
  return mix(mix(all, mix(84, 76, smooth(100, 250, r)), front), mix(34, 54, smooth(90, 260, r)), cone);
};
export const OLD = 112;
export const ELDERS: Elder[] = (() => {
  const out: Elder[] = [];
  const free = (x: number, z: number, r: number, gap: number) =>
    out.every((e) => Math.hypot(e.x - x, e.z - z) > e.r + r + gap) &&
    // no trunk where a bough of Anwe runs over: it would grow through it
    BOUGHS.every((b) => b.pts.every((q, i) => Math.hypot(q[0] - x, q[2] - z) > r * 1.6 + b.half(i / (b.pts.length - 1)) + 4)) &&
    GREAT_CAPS.every((c) => Math.hypot(c.x - x, c.z - z) > c.r + r + 5) &&
    offRoots(x, z) > r * 1.35 + 1.8;
  const put = (x: number, z: number, r: number, high: number | null, bough: string | null, young = false, o: { limb?: string; age?: number } = {}) => {
    const n = out.length;
    const s = n * 3.7 + 100;
    const roof = boughOver(x, z, 8);
    // Ages differ: a few are young giants, some old and squat, most anything between.
    const age = o.age ?? dice(s + 1);
    // A giant under a limb of the crown holds it up from below: its head stays under Anwe's.
    const want = o.limb && high ? high + 4 + age * 6 : high ? high + 15 + age * 18 : forestAt(x, z) * (0.46 + age ** 0.8 * 0.72) * (young ? 0.72 : 1);
    const h = high ? want : clamp(want, 34, Math.max(34, roof - 12));
    // A street about every thirty units of height, never at the height of the next tree's.
    const top = high ?? h - 13 - dice(s + 5) * 9;
    const many = Math.max(1, Math.round((top - 14) / (30 + dice(s + 6) * 9)));
    const decks = Array.from({ length: many }, (_, i) => mix(FOOT, top, (i + 1) / many) + (i < many - 1 ? (dice(s + 20 + i) - 0.5) * 9 : 0));
    const habit = Math.floor(dice(s + 8) * HABITS);
    const tilt = habit === 6 ? 0.24 : habit === 9 ? 0.17 : habit === 8 ? 0.12 : 0.07;
    const way = dice(s + 2) * TAU;
    out.push({
      ...{ id: `elder-${n}`, n, x, z, r, decks, walk: decks[0], high, bough, limb: o.limb ?? null, h, habit, young },
      lean: high ? [Math.sin(way) * 5, Math.cos(way) * 5] : [Math.sin(way) * h * tilt * (0.5 + dice(s + 3)), Math.cos(way) * h * tilt * (0.5 + dice(s + 3))],
      crown: (young ? 12 : 19) + dice(s + 4) * 17 + (high ? 4 : 0),
    });
  };
  // Two pillars stand by the tip of each bough: the way down from it.
  for (const b of BOUGHS) {
    const tip = last(b.pts);
    const c = GREAT_CAPS[BOUGHS.indexOf(b)];
    for (const side of [-1, 1]) {
      let best: V3 | null = null;
      for (let k = 0; k < 600 && !best; k++) {
        const q = k % 200;
        const p = polar(turnOf(tip) + side * (0.17 + q * 0.0021), Math.hypot(tip[0], tip[2]) - [34, 60, 14][Math.floor(k / 200)] + dice(k + 7) * 60, 0);
        // never right before the Tree, where they would stand in front of its trunk
        if (Math.abs(turnGap(turnOf(p), 0)) < 0.62) continue;
        if (Math.hypot(p[0], p[2]) > VALLEY - 28) continue;
        if (Math.hypot(p[0] - c.x, p[2] - c.z) > c.r + 13 && free(p[0], p[2], 9.5, 12)) best = p;
      }
      if (best) put(best[0], best[2], 8.5 + dice(out.length + 9) * 2.4, tip[1] - 5 - dice(out.length) * 3, b.id);
    }
  }
  // A giant stands under the tip of each limb of the crown and holds it: the crown comes down to the forest there.
  for (const [k, l] of LIMBS.entries()) {
    const tip = last(l.pts);
    let best: V3 | null = null;
    for (let q = 0; q < 300 && !best; q++) {
      const side = q % 2 ? 1 : -1;
      const p = polar(turnOf(tip) + side * (0.1 + (q >> 1) * 0.004), Math.hypot(tip[0], tip[2]) + 6 + dice(q + k * 7) * 26, 0);
      // none before the viewer, where it would stand as tall as Anwe in the picture
      if (Math.abs(turnGap(turnOf(p), 0)) < 1.4 || Math.hypot(p[0], p[2]) > VALLEY - 30) continue;
      if (boughOver(p[0], p[2], 8) < tip[1] - 60) continue;
      if (free(p[0], p[2], 10, 10)) best = p;
    }
    // its top street lies level with the limb's tip, so that the crown steps straight onto it
    if (best) put(best[0], best[2], 10 + dice(k + 3) * 2.5, tip[1] - 1.2 - dice(k) * 1.5, null, false, { limb: l.id });
  }
  // Giants close about the trunk, between the boughs: their streets meet the coil and the boughs at every height.
  // They stand between the great roots, in the band between the second hoop and the third.
  for (let spoke = 0; spoke < SPOKES; spoke++)
    for (let k = 0; k < 9; k++) {
      const turn = ((spoke + 0.5) / SPOKES) * TAU + 0.13 + (k ? (dice(k * 1.7 + spoke) - 0.5) * 0.3 : 0);
      // where the roots leave it most room
      let [x, z, room] = [0, 0, 0];
      for (let r = 104; r <= 150; r += 2) {
        const [a, , b] = polar(turn, r, 0);
        const left = offRoots(a, b);
        if (left > room) [x, z, room] = [a, b, left];
      }
      // none stands before the Tree in the first view
      if (Math.abs(turnGap(turn, 0)) < 1.4) break;
      const w = Math.min(10.5, (room - 1.9) / 1.35);
      if (w < 5.2 || !free(x, z, w, 5)) continue;
      put(x, z, w, null, null, false, { age: 0.72 + dice(k + spoke + 0.4) * 0.28 });
      break;
    }
  const plant = (many: number, young: boolean, seed: number) => {
    for (let k = 0; out.length < many && k < 14000; k++) {
      const turn = dice(k * 1.31 + seed) * TAU;
      const r = mix(young ? 76 : 88, VALLEY - (young ? 14 : 26), Math.sqrt(dice(k * 2.17 + seed + 3)));
      const [x, , z] = polar(turn, r, 0);
      const w = (young ? 2.8 + dice(k + 0.5) * 1.6 : 5 + dice(k + 0.5) ** 1.6 * 6.4) * mix(1.3, 1, smooth(100, 240, r));
      // The way in for the eye, no wider than it must be: it is a gap between trees, not a clearing.
      if (Math.abs(x + 8 * Math.sin(z * 0.03)) < (young ? 14 : 26) && z > 70) continue;
      // room between two trunks for both their coils to pass
      if (free(x, z, w, young ? 6.4 : k < 6000 ? 10 : 7)) put(x, z, w, null, null, young);
    }
  };
  plant(OLD, false, 2);
  plant(OLD + 84, true, 41);
  return out;
})();
export type Kindred = "bole" | "cap" | "reed" | "skein";
/** The homes up an Elder's trunk: at which height, and whose. About one in four belongs to another kindred. */
export interface Slot {
  y: number;
  kindred: Kindred;
  /** how high the hollow is, for a home in the trunk itself */
  h: number;
  floors: number;
}
export const SLOTS: Slot[][] = ELDERS.map((e) => {
  const out: Slot[] = [];
  const top = last(e.decks) + (e.high ? -6 : 5);
  let y = 11 + dice(e.n + 0.15) * 7;
  for (let k = 0; y < top && k < 14; k++) {
    const most = DISTRICTS.find((d) => d.id === districtAt([e.x, Math.max(y, 14), e.z]))!.most;
    const q = dice(e.n * 13 + k * 3.1);
    let kindred: Kindred =
      most === "bole" ? (q < 0.7 ? "bole" : q < 0.86 ? "cap" : "skein") : q < 0.66 ? "cap" : q < 0.84 ? "bole" : "skein";
    if (e.young) kindred = q < 0.56 ? "cap" : "skein";
    const floors = 2 + (dice(e.n * 5 + k) < 0.45 ? 1 : 0);
    const h = floors * 2.9 + 0.6;
    const near = e.decks.find((d) => y - (kindred === "bole" ? 1 : 4) < d && d < y + (kindred === "bole" ? h + 0.6 : 5));
    if (near) {
      y = near + (kindred === "bole" ? 1.4 : 4.2);
      continue;
    }
    out.push({ y, kindred, h, floors });
    y += (kindred === "bole" ? h + 13 : 22) + dice(e.n * 7 + k) * (e.young ? 26 : 20);
  }
  return out;
});
export const ELDER = Object.fromEntries(ELDERS.map((e) => [e.id, e]));
/** How wide an Elder's head is: a giant's is one with its neighbours' and, under the crown, with Anwe's. */
export const crownOf = (e: Elder) => e.crown * (e.limb ? 1.35 : mix(1, 2.2, smooth(110, 300, e.h)));
/** Which of eight ways it holds its leaves to the light (tree.ts draws them). */
export const crownSort = (e: Elder) => (e.bough ? [0, 5, 6][e.n % 3] : e.young ? [4, 6, 7, 2, 0][e.n % 5] : (e.n * 5 + e.habit) % 8);
/** The middle of an Elder at a height, since none is quite straight. */
export const elderMid = (e: Elder, y: number): V3 => {
  const t = clamp(y / e.h, 0, 1.4);
  // The hunched ones go out and come back; the serpents wander all the way up.
  const go = e.habit === 9 ? Math.sin(Math.min(t, 1) * 2.5) : t * t * (e.habit === 6 ? 0.8 + 0.2 * t : 1);
  const w = (e.habit === 8 ? 5.2 : e.habit === 2 ? 2.6 : e.habit === 7 ? 1.8 : 1.1) * smooth(4, 40, y);
  return [
    e.x + e.lean[0] * go + Math.sin(y * 0.047 + e.n) * w,
    y,
    e.z + e.lean[1] * go + Math.cos(y * 0.041 + e.n * 2) * w,
  ];
};
export const elderR = (e: Elder, turn: number, y: number) => {
  const t = clamp(y / e.h, 0, 1.2);
  const body =
    e.habit === 3 ? 1.12 + 0.3 * Math.sin(clamp(t * 1.3) * Math.PI) - 0.5 * t : 1.08 - (e.habit === 1 ? 0.18 : 0.36) * t;
  const flare = 1.15 * Math.exp(-(y + 2) / (e.habit === 4 ? 14 : 7.5));
  const ribs = e.habit === 5 ? 0.13 : e.habit === 7 ? 0.17 : e.habit === 2 ? 0.12 : 0.055;
  const wind = e.habit === 2 ? 0.1 : e.habit === 7 ? 0.05 : e.habit === 8 ? -0.06 : 0.015;
  // Where somebody lives the trunk has grown round them, and old wounds have grown over.
  let belly = 0;
  for (const s of SLOTS[e.n])
    if (s.kindred === "bole" && y > s.y - 2.5 && y < s.y + s.h + 2.5)
      belly += 0.16 * Math.sin(clamp((y - s.y + 2.5) / (s.h + 5)) * Math.PI) ** 0.8;
  const knob = 0.2 * smooth(0.45, 0.8, noise(Math.sin(turn) * 1.3 + e.n * 3, y * 0.055, Math.cos(turn) * 1.3));
  return (
    e.r *
    (belly +
      knob +
      body +
      flare * (0.7 + 0.5 * Math.max(0, Math.sin(turn * 5 + e.n)) ** 1.5) +
      ribs * Math.sin(turn * (e.habit === 7 ? 4 : 6 + (e.n % 4)) + y * wind) +
      0.07 * noise(Math.sin(turn) * 2 + e.n, y * 0.07, Math.cos(turn) * 2))
  );
};
/** The thickest an Elder is at a height: worked out once every half unit up the trunk, and read between. */
const MOST_STEP = 0.5;
const mostCache = new Map<number, Float32Array>();
const mostAt = (e: Elder, y: number) => {
  let m = 0;
  for (let i = 0; i < 12; i++) m = Math.max(m, elderR(e, (i / 12) * TAU, y));
  return m;
};
export const elderMost = (e: Elder, y: number) => {
  let c = mostCache.get(e.n);
  if (!c) mostCache.set(e.n, (c = new Float32Array(Math.ceil((e.h + 40) / MOST_STEP) + 2).fill(NaN)));
  const f = (y + 10) / MOST_STEP;
  const i = Math.floor(f);
  if (i < 0 || i + 1 >= c.length) return mostAt(e, y);
  if (Number.isNaN(c[i])) c[i] = mostAt(e, i * MOST_STEP - 10);
  if (Number.isNaN(c[i + 1])) c[i + 1] = mostAt(e, (i + 1) * MOST_STEP - 10);
  return c[i] + (c[i + 1] - c[i]) * (f - i);
};

// ── lesser caps ──────────────────────────────────────────────────────
export interface Cap {
  id: string;
  n: number;
  x: number;
  z: number;
  /** the ground its stalk stands on, the height of its rim, and its radius */
  foot: number;
  y: number;
  r: number;
  dome: number;
  stalk: number;
  lean: [number, number];
  skin: number;
  col: string;
  under: string;
  /** 0 parasol, 1 bell, 2 bun, 3 funnel, 4 tiered */
  habit: number;
}
const CAP_COLS: [string, string][] = [
  ["#e0644e", "#f7d3b4"], // coral
  ["#eaa62f", "#fbe6b0"], // saffron
  ["#2ea69f", "#c8eadd"], // turquoise
  ["#7c4390", "#dcbfe6"], // plum
  ["#efe8d6", "#d8c9b4"], // milk-white
  ["#c8456a", "#f5c3c6"],
  ["#d9803a", "#f6dcb8"],
  ["#4c7fb0", "#d3e3ea"],
];
/** Mushrooms from 5 to 30 across that stand between the trunks, on islands and on the great roots. */
export const CAPS: Cap[] = (() => {
  const out: Cap[] = [];
  for (let k = 0; out.length < 150 && k < 30000; k++) {
    const turn = dice(k * 1.71 + 11) * TAU;
    const [x, , z] = polar(turn, mix(74, VALLEY - 26, Math.sqrt(dice(k * 2.93 + 4))), 0);
    const big = out.length < 44;
    const r = big ? 7 + dice(k + 0.2) * 7 : 3.4 + dice(k + 0.2) * 3.6;
    const y = big ? 20 + dice(k + 0.6) * 30 * (z > 120 ? 0.6 : 1.15) : 9 + dice(k + 0.6) * 15;
    const stalk = r * (0.19 + dice(k + 0.8) * 0.07) + 0.5;
    if (Math.abs(x) < 20 && z > 60 && z < 230) continue;
    if (!GREAT_CAPS.every((c) => Math.hypot(c.x - x, c.z - z) > c.r + r * 0.6 + 3)) continue;
    if (!ELDERS.every((e) => Math.hypot(e.x - x, e.z - z) > e.r * 1.5 + r * 0.75 + 1.4)) continue;
    if (!out.every((c) => Math.hypot(c.x - x, c.z - z) > (Math.abs(c.y - y) > 9 ? Math.max(c.r, r) + 2   : (c.r + r) * 0.93 + 0.6))) continue;
    if (offRoots(x, z) < stalk + 1.4) continue;
    const n = out.length;
    const habit = Math.floor(dice(n * 3 + 0.1) * 5);
    const [col, under] = CAP_COLS[Math.floor(dice(n * 5 + 0.3) * CAP_COLS.length)];
    out.push({
      ...{ id: `cap-${n}`, n, x, z, y, r, stalk, col, under, habit },
      foot: bed(x, z) - 1,
      dome: r * [0.42, 0.95, 0.62, -0.18, 0.5][habit],
      lean: [(dice(n + 0.4) - 0.5) * r * 0.5, (dice(n + 0.9) - 0.5) * r * 0.5],
      skin: Math.floor(dice(n * 7 + 0.7) * 6),
    });
  }
  return out;
})();
/** The middle of a cap's stalk at a height. */
export const capMid = (c: Cap, y: number): V3 => {
  const t = clamp((y - c.foot) / (c.y - c.foot), 0, 1.2);
  return [c.x + c.lean[0] * t * t, y, c.z + c.lean[1] * t * t];
};

export const LAYERS = ["Underglow", "Roots", "Walks", "Caps", "Boughs", "Crown"] as const;
export const layerAt = (y: number) => LAYERS[y < 3 ? 0 : y < 18 ? 1 : y < 48 ? 2 : y < 112 ? 3 : y < 268 ? 4 : 5];
export { flat };
