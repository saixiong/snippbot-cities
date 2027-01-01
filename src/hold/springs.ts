/** Hot water, from the rock behind the castle to the snow outside: over arches, down every terrace, and out of the wall. */
import { dice, mix, overlap, reach, type P3 } from "./base";
import type { Kit, V3 } from "./kit";
import { BASE, depth, floorOf, from, mountain, PARAPET, SPOTS } from "./land";
import { GATES, inTheWay, LANDMARKS, LOTS, onRamp, RUNS, type Run } from "./plan";
import { BASALT, column, shade } from "./rock";
import { PLUMES } from "./sky";
import { SLABS } from "./ways";

const WATER = "#7fdcd8";
const PALE = "#98a2ae";
/** What there is under a point: ground, a ramp, or the top of a wall. */
export const under = (x: number, z: number): number => {
  const w = from(x, z);
  if (w.tier < 0) return mountain(x, z);
  if (w.off > depth(w.tier, w.turn)) return BASE[w.tier] + PARAPET[w.tier as 0];
  return onRamp(x, z, 0.4) ?? floorOf(w.tier, x, z);
};
/** May a pier stand here? Not in a street, a house, a place, a gate or a ramp. */
const clear = (x: number, z: number, r = 0.7): boolean => {
  const w = from(x, z);
  if (w.tier < 0) return true;
  if (onRamp(x, z, r) !== null) return false;
  if (w.off > depth(w.tier, w.turn)) return GATES.every((g) => g.tier !== w.tier || Math.abs(g.turn - w.turn) * w.r * 0.0175 > g.wide / 2 + 1);
  if (SPOTS.some((s) => s.room && s.tier === w.tier && Math.hypot(s.x - x, s.z - z) < s.room * 0.72)) return false;
  const b = { x, z, w: r * 2, d: r * 2, face: 0 };
  if (w.tier < 3 && inTheWay(b, w.tier) > -0.1) return false;
  return [...LOTS, ...LANDMARKS].every((l) => l.tier !== w.tier || Math.hypot(l.x - x, l.z - z) > 9 || (reach(l, x, z) > r * 0.7 && overlap(l, b) < 0.05));
};
export interface Pier {
  run: string;
  x: number;
  z: number;
  /** its foot and its head */
  y: number;
  top: number;
}
/** The piers of each aqueduct, about nine units apart, where the ground is free. */
export const PIERS: readonly Pier[] = RUNS.filter((r) => r.kind === "aqueduct").flatMap((r) => {
  const out: Pier[] = [];
  const [a, b] = [r.pts[0], r.pts[r.pts.length - 1]];
  const long = Math.hypot(b[0] - a[0], b[2] - a[2]);
  const want = Math.max(1, Math.round(long / 8));
  let last = -1;
  for (let i = 0; i < want; i++) {
    // As near to its share of the way as may be.
    let best: { t: number; d: number } | null = null;
    for (let s = -0.5; s <= 0.5; s += 0.05) {
      const t = (i + 0.5 + s) / want;
      const [x, z] = [mix(a[0], b[0], t), mix(a[2], b[2], t)];
      if (t * long - last < 2.5 || !clear(x, z)) continue;
      const top = mix(a[1], b[1], t) - 0.75;
      if (top - under(x, z) < 0.6) continue;
      if (!best || Math.abs(s) < best.d) best = { t, d: Math.abs(s) };
    }
    if (!best) continue;
    const [x, z] = [mix(a[0], b[0], best.t), mix(a[2], b[2], best.t)];
    last = best.t * long;
    out.push({ run: r.id, x, z, y: under(x, z), top: mix(a[1], b[1], best.t) - 0.75 });
  }
  return out;
});
/** The longest stretch of an aqueduct with nothing under it. */
export const spans = (r: Run): number => {
  const [a, b] = [r.pts[0], r.pts[r.pts.length - 1]];
  const at = PIERS.filter((p) => p.run === r.id).map((p) => Math.hypot(p.x - a[0], p.z - a[2]));
  // Where it goes through a wall or the rock itself, that carries it.
  for (const p of r.pts) if (under(p[0], p[2]) > p[1] - 1.4) at.push(Math.hypot(p[0] - a[0], p[2] - a[2]));
  const all = [0, ...at, Math.hypot(b[0] - a[0], b[2] - a[2])].sort((p, q) => p - q);
  return Math.max(...all.slice(1).map((s, i) => s - all[i]));
};
/** A band along a line: `side` is how far it reaches to the left and right, `up` its height over the line. */
const band = (k: Kit, stuff: "water" | "stone" | "ice", pts: readonly P3[], l: number, r: number, up: number, col: string, wide?: (i: number) => number) => {
  const rim = pts.map((p, i): [V3, V3] => {
    const [a, b] = [pts[Math.max(0, i - 1)], pts[Math.min(pts.length - 1, i + 1)]];
    const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
    const n = Math.hypot(dx, dz) || 1;
    const f = wide?.(i) ?? 1;
    const at = (s: number): V3 => [p[0] + (dz / n) * s * f, p[1] + up, p[2] - (dx / n) * s * f];
    return [at(l), at(r)];
  });
  for (let i = 0; i < rim.length - 1; i++) k.quad(stuff, [rim[i][0], rim[i][1], rim[i + 1][1], rim[i + 1][0]], shade(col, 0.96 + (i % 2) * 0.06));
};
export function springs(k: Kit) {
  for (const r of RUNS) {
    const { pts, wide } = r;
    const w = wide / 2;
    const end = pts[pts.length - 1];
    if (r.kind === "channel") {
      band(k, "water", pts, w, -w, 0.06, WATER);
      // Kerbs of six-sided stones, no two of one height.
      for (const s of [-1, 1])
        for (let i = 0; i < pts.length - 1; i++)
          for (const f of [0, 0.5]) {
            const [a, b] = [pts[i], pts[i + 1]];
            const n = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
            const [x, z] = [mix(a[0], b[0], f) + ((b[2] - a[2]) / n) * s * (w + 0.2), mix(a[2], b[2], f) - ((b[0] - a[0]) / n) * s * (w + 0.2)];
            const y = mix(a[1], b[1], f);
            column(k, x, z, y - 0.7, y + 0.2 + dice(i * 3 + f * 5 + s) * 0.24, 0.27, i % 5 === 2 ? "#5f7a52" : shade(PALE, 0.86 + dice(i + f) * 0.2), { tilt: 0.05 });
          }
      for (let i = 2; i < pts.length; i += 4) PLUMES.push({ at: [pts[i][0], pts[i][1] + 0.2, pts[i][2]], size: 1.5, alpha: 0.26, kind: 1 });
    } else if (r.kind === "aqueduct") {
      const [a, b] = [pts[0], end];
      const n = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
      const side: [number, number] = [(b[2] - a[2]) / n, -(b[0] - a[0]) / n];
      band(k, "water", pts, w * 0.8, -w * 0.8, 0.02, WATER);
      band(k, "stone", pts, w + 0.24, -w - 0.24, -0.34, shade(PALE, 0.9));
      band(k, "stone", pts, -w - 0.24, w + 0.24, -0.72, shade(PALE, 0.7));
      for (const s of [-1, 1]) {
        const e = (o: number, h: number) => (p: P3): V3 => [p[0] + side[0] * s * o, p[1] + h, p[2] + side[1] * s * o];
        for (let i = 0; i < pts.length - 1; i++) {
          const [p, q] = [pts[i], pts[i + 1]];
          const quad = (o1: number, h1: number, o2: number, h2: number, c: string) => {
            const v: [V3, V3, V3, V3] = [e(o1, h1)(p), e(o1, h1)(q), e(o2, h2)(q), e(o2, h2)(p)];
            k.quad("stone", s < 0 ? v : [v[3], v[2], v[1], v[0]], c);
          };
          quad(w + 0.24, -0.72, w + 0.24, 0.24, shade(PALE, 0.94 + (i % 2) * 0.08));
          quad(w + 0.24, 0.24, w * 0.78, 0.24, shade(PALE, 1.1));
          quad(w * 0.78, 0.24, w * 0.78, -0.1, shade(PALE, 0.8));
        }
      }
      // From pier to pier an arch.
      const all = PIERS.filter((p) => p.run === r.id);
      const yaw = Math.atan2(b[0] - a[0], b[2] - a[2]);
      for (const p of all) {
        k.at(p.x, 0, p.z, yaw, () => {
          const h = p.top - p.y;
          k.box("stone", 0, p.y - 1.2, 0, wide + 0.9, 1.7, 1.5, shade(BASALT[2], 1.05));
          k.box("stone", 0, p.y + 0.4, 0, wide + 0.36, h - 0.4, 0.95, PALE, 0, 0.86);
          k.box("stone", 0, p.top - 0.24, 0, wide + 0.7, 0.26, 1.3, shade(PALE, 1.12));
        });
      }
      const ends = [{ x: a[0], z: a[2], top: a[1] - 0.75 }, ...all, { x: b[0], z: b[2], top: b[1] - 0.75 }];
      for (let i = 0; i < ends.length - 1; i++) {
        const [p, q] = [ends[i], ends[i + 1]];
        const l = Math.hypot(q.x - p.x, q.z - p.z);
        if (l < 2) continue;
        const drop = Math.min(2.6, l * 0.3);
        const N = 8;
        const line = Array.from({ length: N + 1 }, (_, j): [V3, V3] => {
          const t = j / N;
          const y = mix(p.top, q.top, t);
          return [[mix(p.x, q.x, t), y, mix(p.z, q.z, t)], [mix(p.x, q.x, t), y - drop * Math.abs(2 * t - 1) ** 2.4, mix(p.z, q.z, t)]];
        });
        const o = w + 0.1;
        for (let j = 0; j < N; j++) {
          const S = (v: V3, s: number): V3 => [v[0] + side[0] * s * o, v[1], v[2] + side[1] * s * o];
          const [[t0, u0], [t1, u1]] = [line[j], line[j + 1]];
          k.quad("stone", [S(u0, -1), S(u1, -1), S(t1, -1), S(t0, -1)], shade(PALE, 0.95));
          k.quad("stone", [S(u1, 1), S(u0, 1), S(t0, 1), S(t1, 1)], shade(PALE, 0.95));
          k.quad("stone", [S(u0, 1), S(u1, 1), S(u1, -1), S(u0, -1)], shade(PALE, 0.66));
        }
      }
      for (let i = 3; i < pts.length; i += 6) if (under(pts[i][0], pts[i][2]) < pts[i][1]) PLUMES.push({ at: [pts[i][0], pts[i][1] + 0.4, pts[i][2]], size: 1.3, alpha: 0.24, kind: 1 });
    } else {
      // A fall: a sheet that breaks up on the way, and steam where it lands. Beside it the rock is white with what it leaves.
      const n = pts.length - 1;
      band(k, "water", pts, w, -w, 0.05, WATER, (i) => 1 + (i / n) * 0.5);
      band(k, "water", pts.map((p) => [p[0], p[1] + 0.12, p[2]]), w * 0.4, -w * 0.5, 0.1, "#c8f4f0", (i) => 1 + (i / n) * 0.4);
      const y = end[1];
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        column(k, end[0] + Math.sin(a) * (w + 1), end[2] + Math.cos(a) * (w + 1), y - 1, y + 0.16 + dice(i * 7 + end[0]) * 0.35, 0.42, i % 3 ? shade(PALE, 1.1) : "#c8c0a8", { tilt: 0.12 });
      }
      k.lathe("water", end[0], y - 0.3, end[2], [[w + 0.8, 0.3], [0, 0.36]], 10, WATER);
      const mist = r.kind === "out" ? 4 : 2.6;
      for (let i = 0; i < 4; i++) PLUMES.push({ at: [end[0] + (dice(i) - 0.5) * 2, y + 0.4, end[2] + (dice(i + 5) - 0.5) * 2], size: mist, alpha: 0.42, kind: 1 });
      if (r.kind === "spring")
        for (let i = 0; i < pts.length; i++) PLUMES.push({ at: [pts[i][0], pts[i][1] + 0.6, pts[i][2]], size: 3, alpha: 0.4, kind: 1 });
    }
  }
}
/** Where a street crosses the hot stream: a slab of basalt with a hump, worn in the middle. */
export function slabs(k: Kit) {
  for (const s of SLABS)
    k.at(s.x, s.y, s.z, s.yaw, () => {
      const N = 8;
      const h = (i: number) => 0.5 * (1 - (2 * (i / N) - 1) ** 2);
      const z = (i: number) => (2 * (i / N) - 1) * 1.75;
      const w = s.wide / 2;
      for (let i = 0; i < N; i++) {
        const c = shade("#8d8b88", 0.9 + dice(i + s.x) * 0.2);
        k.quad("stone", [[-w, h(i), z(i)], [w, h(i), z(i)], [w, h(i + 1), z(i + 1)], [-w, h(i + 1), z(i + 1)]], c);
        for (const e of [-1, 1]) {
          const q: [V3, V3, V3, V3] = [[e * w, h(i) - 0.3, z(i)], [e * w, h(i + 1) - 0.3, z(i + 1)], [e * w, h(i + 1), z(i + 1)], [e * w, h(i), z(i)]];
          k.quad("stone", e < 0 ? q : [q[3], q[2], q[1], q[0]], shade(c, 0.8));
        }
      }
    });
}
