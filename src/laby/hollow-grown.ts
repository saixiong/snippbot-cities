/** Grows the hollow limbs and roots of hollow.ts: their wood outside and in, the floor, the light that falls in, and what grows on them. */
import { add, clamp, dice, mix, mul, noise, smooth, unit, type V3 } from "./base";
import { AMBER, wakesAt } from "./dwell";
import { canalAt, EYE, HOLLOWS, type Hollow, inside, outletOf, SPRING, wallAt, wallOver } from "./hollow";
import { GREENS, type Leaves } from "./leaves";
import { blend, type Grow, type Lamps, type RGB, rgb, tone } from "./mesh";
import { WAYS } from "./net";
import { mossOf, ROOT_TOP, widthAt } from "./roads";

const BARK: Record<Hollow["sort"], RGB> = { limb: rgb("#7a5a3e"), root: rgb("#6a5140") };
/** the pith: what the wood is inside, where no rain and no moss come */
const PITH = rgb("#9a7348");
const TREAD = rgb("#6a5140");
/** the floor's own wood, warm where the light falls on it */
const FLOOR = rgb("#b57f45");

/** One knothole in the crown of the wall: how far along the hollow, at which angle, half how long and half how wide. */
export interface Knot {
  s: number;
  a: number;
  long: number;
  wide: number;
}
/** The shape of one hollow: every point of its walls, by how far along it one is, by the angle over the street and by the side of the wall. */
export const shapeOf = (h: Hollow) => {
  const w = WAYS[h.way];
  const L = h.to - h.from;
  const seed = h.way * 1.7 + h.from;
  const half = (s: number) => widthAt(w, clamp((h.from + s) / w.long)) / 2;
  const thick = h.sort === "limb" ? 0.95 : 1;
  // a skylight every seven units or so in a limb; in a root a knothole now and then
  const many = Math.max(1, h.sort === "limb" ? Math.floor(L / 7) : Math.round(L / 13));
  const knots: Knot[] = Array.from({ length: many }, (_, k) => ({
    s: L * ((k + 0.5 + (dice(seed + k) - 0.5) * 0.35) / many),
    a: Math.PI / 2 + (k % 2 ? 1 : -1) * (0.12 + dice(seed + k * 3) * 0.3),
    long: (h.sort === "limb" ? 1.7 : 1.15) * (0.85 + dice(seed + k * 5) * 0.4),
    wide: (h.sort === "limb" ? 1.15 : 0.75) * (0.85 + dice(seed + k * 7) * 0.3),
  }));
  /** where the flank of a root lies below the street, `x` from its middle (roads.ts rootSection) */
  const flank = (x: number, hf: number) => {
    const [A, B, P] = [1.05 * hf, ROOT_TOP * hf, 2.6];
    return x >= A ? -B : B * (1 - (x / A) ** P) ** (1 / P) - B;
  };
  /** the mouths are no clean cuts: the wood reaches farther here and shorter there */
  const mouth = (a: number, end: 0 | 1) => 0.75 * Math.sin(a * 2 + seed + end * 2.3) + 0.45 * Math.sin(a * 5 + seed * 1.3 + end) + (dice(seed + end * 9) < 0.5 ? 1 : -1) * 0.7 * Math.sin(a);
  /** `f` 0 inside the wall to 1 on its bark */
  const at = (s: number, a: number, f: number): V3 => {
    const hf = half(clamp(s, 0, L));
    const c = Math.cos(a);
    const xi = wallAt(h, hf, c < 0 ? -1 : 1, h.from + s);
    const xo = hf * (h.sort === "limb" ? 1.02 : 1.04);
    const foot = [h.sort === "limb" ? -0.15 : flank(xi, hf) - 0.15, h.sort === "limb" ? -0.5 * hf : flank(hf, hf) - 0.4];
    const swell = 1 + 0.05 * Math.sin(s * 0.42 + seed) + 0.03 * Math.sin(s * 0.9 + seed * 2);
    const top = [h.high * swell, (h.high + thick) * swell];
    const u = Math.max(0, Math.sin(a));
    // (below the street the bark of a hollow limb goes on round its flank and into it)
    const tuck = Math.max(0, -Math.sin(a));
    const point = (k: 0 | 1): [number, number] => [Math.sign(c) * Math.abs(c) ** 0.8 * (k ? Math.max(xo, xi + thick * 0.75) : xi), foot[k] + (top[k] - foot[k]) * u ** 0.8];
    const [p, q] = [point(0), point(1)];
    // ridges run along the bark outside, shallow folds inside (as deep on a wide one as on a narrow one: the wall stays whole)
    const bark = 1 + Math.min(1, 3.4 / Math.max(xi, h.high)) * ((0.045 * Math.sin(a * 9 + s * 0.16 + seed) + 0.03 * Math.sin(a * 17 - s * 0.3 + seed * 2)) * f + 0.018 * Math.sin(a * 7 + s * 0.5) * (1 - f) * u);
    const e = mix(mouth(a, 0), mouth(a, 1), clamp(s / L)) * (s < L / 2 ? smooth(4, 0, s) : smooth(L - 4, L, s));
    return inside(w, h.from + s + e, mix(p[0], q[0], f) * bark * (1 - tuck * 0.35), mix(p[1], q[1], f) * bark - tuck * hf * 0.8);
  };
  /** how light it is in there, 0 to 1: from the mouths and under the knotholes */
  const light = (s: number) => clamp(Math.max(Math.exp(-Math.max(0, s) / 3.2), Math.exp(-Math.max(0, L - s) / 3.2)) + knots.reduce((l, k) => l + (h.sort === "limb" ? 0.62 : 0.4) * Math.exp(-(((s - k.s) / (k.long * 1.25)) ** 2)), 0));
  /** the line in the crown where the two halves of the wall meet: it runs through every knothole */
  const seam = (s: number) => {
    if (s <= knots[0].s) return knots[0].a;
    for (let k = 1; k < knots.length; k++) if (s <= knots[k].s) return mix(knots[k - 1].a, knots[k].a, smooth(knots[k - 1].s, knots[k].s, s));
    return knots[knots.length - 1].a;
  };
  /** half how wide, as an angle, the wall is open there */
  const gap = (s: number) => {
    let g = 0;
    for (const k of knots) {
      const t = (s - k.s) / k.long;
      if (Math.abs(t) < 1) g = Math.max(g, (k.wide / Math.max(3, half(s) * 0.95)) * Math.sqrt(1 - t * t));
    }
    return g;
  };
  /** where a canal leaves, the wall begins higher: the angle its foot lies at, on the canal's side */
  const outlet = h.canal ? { s: (h.canal.from === "a" ? L - outletOf(h) : outletOf(h)) + (h.canal.from === "a" ? 0.5 : -0.5), long: h.canal.w * 0.66 + 0.45, high: h.canal.w > 2 ? 0.36 : 0.42 } : null;
  const foot = (s: number) => (outlet && Math.abs(s - outlet.s) < outlet.long ? outlet.high * Math.sqrt(1 - ((s - outlet.s) / outlet.long) ** 2) : 0);
  /** the steps along it: even ones, and finer round each knothole so that its rim is round */
  const steps = () => {
    const out = new Set<number>([0, L]);
    const n = Math.ceil(L / 1.2);
    for (let i = 1; i < n; i++) {
      const s = (i / n) * L;
      if (!knots.some((k) => Math.abs(s - k.s) < k.long + 0.3) && !(outlet && Math.abs(s - outlet.s) < outlet.long + 0.3)) out.add(s);
    }
    if (outlet) for (let i = 0; i <= 8; i++) out.add(clamp(outlet.s - Math.cos((i / 8) * Math.PI) * outlet.long, 0.05, L - 0.05));
    for (const k of knots) for (let i = 0; i <= 8; i++) out.add(clamp(k.s - Math.cos((i / 8) * Math.PI) * k.long, 0.05, L - 0.05));
    return [...out].sort((x, y) => x - y);
  };
  return { w, L, seed, half, knots, at, light, seam, gap, foot, outlet, steps, thick };
};

/** How far the floor goes on beyond the walls, where it frays out over the street outside. */
const SILL = 2;
/** The floor in there: worn wood from wall to wall, dark between the mouths, with pools of light under the knotholes. */
const floor = (g: Grow, h: Hollow, S: ReturnType<typeof shapeOf>) => {
  const n = Math.ceil((S.L + SILL * 2) / 0.8);
  const side = h.canal?.side ?? 0;
  const along = (v: number) => v * (S.L + SILL * 2) - SILL;
  /** how near the fray one is at either end, 0 to 1: its edge is no straight line */
  const fray = (u: number, v: number) => {
    const s = along(v) + 0.7 * Math.sin(u * 8 + S.seed) + 0.45 * Math.sin(u * 19 + S.seed * 2);
    return Math.max(smooth(1.4, -1.3, s), smooth(S.L - 1.4, S.L + 1.3, s));
  };
  g.sheet(
    14,
    n,
    (u, v) => {
      const s = along(v);
      const hf = S.half(clamp(s, 0, S.L));
      const wall = (k: -1 | 1) => (side === k ? canalAt(h, hf).edge : wallAt(h, hf, k, h.from + s)) + 0.05;
      const x = mix(-wall(-1), wall(1), u) * (1 - 0.2 * Math.max(smooth(0.4, -SILL, s), smooth(S.L - 0.4, S.L + SILL, s)));
      return inside(S.w, h.from + s, x, h.floor - 0.05 * Math.min(1, Math.abs(x) / hf) ** 3);
    },
    {
      kind: "worn",
      flip: true,
      nor: [0, 1, 0],
      // whole from wall to wall; its two ends are frayed (as the edges of the streets are)
      sub: (u, v) => 5 + 4 * fray(u, v),
      col: (_, v, p) => {
        const s = along(v);
        const l = S.light(s);
        const end = Math.max(smooth(2.6, -SILL * 0.6, s), smooth(S.L - 2.6, S.L + SILL * 0.6, s));
        return tone(blend(FLOOR, TREAD, end), mix(0.4, 1, l) * (0.92 + noise(p[0] * 0.4, 1, p[2] * 0.4) * 0.16));
      },
    },
  );
};
export const hollows = (g: Grow, fine: Grow, leaves: Leaves, lamps: Lamps, list: readonly Hollow[] = HOLLOWS) => {
  for (const h of list) {
    const S = shapeOf(h);
    const { L, seed, at, seam, gap, light, foot } = S;
    const bark = BARK[h.sort];
    floor(g, h, S);
    const ss = S.steps();
    const nv = ss.length - 1;
    // the wall in two halves, right and left of the seam in its crown, each with its bark and its inside
    for (const right of [true, false]) {
      const edge = (v: number, u: number): [number, number] => {
        const s = ss[Math.round(v * nv)];
        const m = seam(s) + (right ? -1 : 1) * gap(s);
        // (angle 0 is the side of the street that is positive in hollow.ts)
        return [s, right ? mix(h.canal?.side === 1 ? foot(s) : 0, m, u) : mix(m, Math.PI - (h.canal?.side === -1 ? foot(s) : 0), u)];
      };
      // (outside it goes on below the street, round the limb's flank)
      const skin = (v: number, u: number): [number, number] => {
        const [s, a] = edge(v, u);
        const low = h.sort === "limb" ? 0.55 * (1 - (right ? u : 1 - u)) ** 3 : 0;
        return [s, a - (right ? low : -low)];
      };
      g.sheet(h.sort === "limb" ? 10 : 8, nv, (u, v) => at(...skin(v, u), 1), {
        kind: "bark",
        col: (u, v, p) => {
          const [s, a] = skin(v, u);
          const green = smooth(0.5, 1, Math.sin(a) + noise(p[0] * 0.35, p[1] * 0.35, p[2] * 0.35) * 0.5 - 0.2);
          return blend(tone(bark, 0.62 + 0.42 * Math.sin(a) + 0.1 * Math.sin(a * 9 + s * 0.16 + seed) + noise(p[0] * 0.09, 2, p[2] * 0.09) * 0.16), tone(mossOf(p), 0.72), green * 0.75);
        },
      });
      g.sheet(6, nv, (u, v) => at(...edge(v, u), 0), {
        kind: "bark",
        flip: true,
        col: (u, v, p) => {
          const [s, a] = edge(v, u);
          return tone(blend(PITH, bark, 0.35), mix(0.26, 0.9, light(s)) * (0.86 + 0.14 * Math.sin(a * 7 + s * 0.5)) * (0.95 + noise(p[0] * 0.3, p[1] * 0.3, p[2] * 0.3) * 0.15));
        },
      });
    }
    // the mouths: a thick lip, as a tree closes a wound, pale where it is young
    for (const end of [0, 1] as const) {
      const line = Array.from({ length: 23 }, (_, i): V3 => at(end * L, (i / 22) * Math.PI, 0.5));
      const down: V3 = [0, -0.7, 0];
      // (its two feet go down into the wood and thin out there)
      g.tube([add(line[0], down), ...line, add(line[22], down)], (t) => S.thick * (0.62 + 0.1 * Math.sin(t * 21 + seed) + 0.06 * Math.sin(t * 47 + end)) * (0.35 + 0.65 * smooth(0, 0.05, t) * smooth(1, 0.95, t)), 8, {
        kind: "bark",
        col: (u, _, p) => tone(blend(bark, PITH, 0.45), 0.72 + 0.2 * Math.sin(u * Math.PI * 2) + noise(p[0] * 0.5, p[1] * 0.5, p[2] * 0.5) * 0.2),
      });
    }
    // each knothole has a lip of its own
    for (const k of S.knots) {
      const ring = Array.from({ length: 17 }, (_, i): V3 => {
        const t = (i / 16) * Math.PI * 2;
        const s = k.s + Math.cos(t) * k.long * 1.03;
        return at(s, seam(k.s) + ((Math.sin(t) * k.wide) / Math.max(3, S.half(k.s) * 0.95)) * 1.05, 0.6);
      });
      g.tube(ring, (t) => 0.23 + 0.05 * Math.sin(t * 25 + k.s), 6, { kind: "bark", col: tone(blend(bark, PITH, 0.55), 0.95) });
    }
    if (S.outlet) {
      const o = S.outlet;
      const turn = (a: number) => (h.canal!.side === 1 ? a : Math.PI - a);
      const arch = Array.from({ length: 15 }, (_, i): V3 => {
        const s = o.s - Math.cos((i / 14) * Math.PI) * o.long * 1.04;
        return at(s, turn(Math.sin((i / 14) * Math.PI) * o.high * 1.05), 0.55);
      });
      g.tube(arch, (t) => 0.24 + 0.04 * Math.sin(t * 23 + seed), 6, { kind: "bark", col: tone(blend(bark, PITH, 0.55), 0.85) });
    }
    // young roots and vines have grown over it, along it and round it
    for (let k = 0; k < 5; k++) {
      const a0 = 0.35 + (k / 4) * 2.4;
      const r = 0.16 + dice(seed + k * 2) * 0.2;
      const n = Math.ceil(L / 1.3);
      const line = Array.from({ length: n + 1 }, (_, i): V3 => {
        const s = (i / n) * L;
        const wind = (x: number) => a0 + 0.34 * Math.sin(x * (0.2 + dice(k + seed) * 0.12) + k * 2.1);
        let a = wind(s);
        // round a knothole, not over it
        for (const q of S.knots) {
          const t = Math.abs(s - q.s) / (q.long + 1.2);
          const clear = (q.wide + 0.7) / Math.max(3, S.half(s) * 0.95);
          const past = wind(q.s) >= q.a ? 1 : -1;
          if (t < 1 && (a - q.a) * past < clear) a = mix(q.a + past * clear, a, smooth(0.75, 1, t));
        }
        // (on the bark, never through it into the room)
        return at(s, clamp(a, 0.15, 3), 1 + (r * 0.55) / S.thick);
      });
      g.tube(line, (t) => r * (0.4 + 0.6 * smooth(0, 0.12, t) * smooth(1, 0.88, t)) * (1 + 0.2 * Math.sin(t * 19 + k)), 6, { kind: k % 2 ? "wood" : "bark", col: k % 2 ? tone(rgb("#6f7f3e"), 0.8) : tone(bark, 1.05), far: [2, 2], dim: [0, 0] });
    }
    // moss and ferns on its back, and some that hang into the mouths
    for (let i = 0; i * 1.9 < L; i++) {
      const s = i * 1.9 + dice(seed + i) * 1.2;
      const a = 0.75 + dice(seed + i * 3) * 1.65;
      if (s > L || S.knots.some((q) => Math.hypot(s - q.s, (a - q.a) * S.half(s)) < q.long + 1.1)) continue;
      const p = at(s, a, 1);
      const n = unit(add(p, mul(at(s, a, 0), -1)));
      leaves.put({ p, r: 0.9 + dice(seed + i * 5) * 0.9, n, up: [0, 1, 0], col: tone(GREENS[(h.way + i) % GREENS.length], 0.8 + dice(i) * 0.2), form: 3 + (i % 3), seed: h.way * 11 + i, sway: 0.15 });
    }
    for (const end of [0, 1])
      for (let i = 0; i < 4; i++) {
        const a = 0.9 + (i / 3) * 1.35 + dice(seed + i + end * 7) * 0.2;
        const p = at(end * L, a, 0.9);
        leaves.put({ p: add(p, [0, 0.1, 0]), r: 0.7 + dice(seed + i * 4 + end) * 0.5, n: [0, 0.5, 0], up: [0, 1, 0], col: tone(GREENS[(h.way + i * 2) % GREENS.length], 0.75), form: 1, seed: h.way * 17 + i + end * 40, sway: 0.35 });
      }
    // lamp-seeds hang from the wood between the knotholes
    const lit = Math.max(2, Math.round(L / 6));
    for (let i = 0; i < lit; i++) {
      let s = ((i + 0.5) / lit) * L;
      const near = S.knots.find((q) => Math.abs(q.s - s) < q.long + 0.4);
      if (near) s = near.s + (s >= near.s ? 1 : -1) * (near.long + 0.6);
      s = clamp(s, 1, L - 1);
      const a = Math.PI / 2 + (i % 2 ? 1 : -1) * 0.55;
      const from = at(s, a, 0.1);
      const seedAt: V3 = add(from, [0, -1.15, 0]);
      const col = AMBER[(i + h.way) % AMBER.length];
      fine.tube([from, add(seedAt, [0, 0.46, 0])], 0.025, 4, { kind: "stalk", col: tone(rgb("#8a7a48"), 0.8) });
      g.spun(seedAt, (v, t) => [0.24 * Math.sin(v * Math.PI) ** 0.8 * (1 + 0.08 * Math.cos(t * 5)) + 0.01, v * 0.48], 10, 6, { kind: "glow", col });
      lamps.put({ p: seedAt, r: 7.5, col, power: 0.65, when: wakesAt(seedAt[1]), by: h.id, means: "company" });
    }
    // the bed of a root's canal: wet wood, dark under the clear water
    if (h.canal) {
      const { side } = h.canal;
      const [s0, s1] = h.canal.from === "a" ? [SPRING - 0.4, L - outletOf(h) + 0.6] : [outletOf(h) - 0.6, L - SPRING + 0.4];
      g.sheet(
        4,
        Math.ceil((s1 - s0) / 1.2),
        (u, v) => {
          const s = mix(s0, s1, v);
          const hf = S.half(s);
          const [a, b] = [canalAt(h, hf).edge - 0.12, wallAt(h, hf, side, h.from + s) + 0.1];
          return inside(S.w, h.from + s, side * mix(a, b, u), h.floor - 0.17 - 0.08 * Math.sin(u * Math.PI));
        },
        { kind: "wood", both: true, nor: [0, 1, 0], col: (_, v, p) => tone(rgb("#2c4b48"), (0.75 + 0.5 * light(mix(s0, s1, v))) * (0.85 + noise(p[0] * 0.8, 3, p[2] * 0.8) * 0.3)) },
      );
    }
    // where it begins: the knothole its water wells out of
    if (h.canal) {
      const { side, from } = h.canal;
      const up = from === "a" ? 1 : -1;
      const s = from === "a" ? SPRING - 0.2 : L - SPRING + 0.2;
      const d = h.from + s;
      const eye = (r: number, t: number, out: number): V3 => {
        const y = EYE + Math.sin(t) * r;
        return inside(S.w, d + Math.cos(t) * r * 1.15 * up, side * (wallOver(h, S.half(s), side, d, y) - out), y);
      };
      g.sheet(12, 1, (u, v) => eye(0.42 * v, u * Math.PI * 2, 0.24), { kind: "bark", both: true, round: true, col: rgb("#120c08") });
      g.tube(Array.from({ length: 15 }, (_, i) => eye(0.48, (i / 14) * Math.PI * 2, 0.3)), (t) => 0.17 + 0.03 * Math.sin(t * 19 + seed), 7, { kind: "bark", col: tone(blend(bark, PITH, 0.65), 0.95) });
    }
  }
};
