/**
 * The trolley. Two cars hang on one rope over a wheel at the top: the upper one fills its tank from the hot stream, is the
 * heavier one, and goes down; the lower one, with its tank emptied, comes up. So the rope, the wheel and both cars are one
 * number, `shift`, and nothing else moves them.
 */
import * as THREE from "three";
import { clamp, mix, type P3 } from "./base";
import type { Kit, V3 } from "./kit";
import { GAUGE, INCLINES, LANES, onTrack, outward, STREET, STREET_LINES, STREETS, toLine, type Incline } from "./plan";
import { at } from "./land";
import { BASALT, BONE, column, COPPER, IRON, LARCH, PATINA, shade } from "./rock";
import { under } from "./springs";
import { barrel, crate, sack, type Make } from "./works";

const DWELL = 11;
const GO = 15;
/** Where the car on the left track is, 0 at the bottom and 1 at the top, and the one on the right the other way about. */
export const shift = (q: Incline, t: number): { s: number; v: number; tank: number } => {
  const n = INCLINES.indexOf(q);
  const p = (((t + n * 7.3) / (DWELL + GO)) % 2 + 2) % 2;
  const f = p % 1;
  const g = clamp((f * (DWELL + GO) - DWELL) / GO);
  const e = g * g * g * (g * (6 * g - 15) + 10);
  const v = 30 * g * g * (1 - g) * (1 - g) / GO;
  const down = p < 1;
  return { s: down ? 1 - e : e, v: down ? -v : v, tank: clamp((f * (DWELL + GO)) / (DWELL - 2)) };
};
/** How steep it is, as an angle. */
export const pitch = (q: Incline) => Math.asin((q.b[1] - q.a[1]) / q.long);
/** The wheel at the top: as wide as the tracks are apart, so the rope runs straight off its rim. */
const over = (q: Incline) => 1 + 3.4 / q.long;
export interface Bent {
  t: number;
  /** ground on its left and right, and the track */
  y: [number, number];
  top: number;
}
/** What carries the track: pairs of columns, not in a street. */
export const BENTS = new Map(
  INCLINES.map((q) => {
    const free = (t: number) =>
      [-1, 1].every((s) => {
        const [x, , z] = onTrack(q, t, s * 2.3);
        return (
          STREETS.every((o, i) => o.tier !== q.tier || toLine(STREET_LINES[i], x, z) > STREET[o.tier] / 2 + 0.45) &&
          LANES.every((l) => l.tier !== q.tier || toLine([at(l.tier, l.turn, l.from), at(l.tier, l.turn, l.to)], x, z) > l.wide / 2 + 0.45)
        );
      });
    const all: Bent[] = [];
    let last = 0;
    for (let d = 1.4; d < q.long - 1; d += 0.35) {
      const t = d / q.long;
      const top = onTrack(q, t)[1] - 0.6;
      const y = [-1, 1].map((s) => {
        const [x, , z] = onTrack(q, t, s * 2.3);
        return under(x, z);
      }) as [number, number];
      if (d - last < 3.4 || !free(t) || top - Math.max(...y) < 0.4) continue;
      all.push({ t, y, top });
      last = d;
    }
    return [q.id, all];
  }),
);
/** Rails, girders, columns, and the two stops. Nothing here moves. */
export function track(k: Kit) {
  for (const q of INCLINES) {
    const face = outward(q.turn);
    const run = (side: number, up: number, stuff: "metal" | "gold" | "plain", r: number, col: string, a = -0.02, b = over(q)) =>
      k.beam(stuff, onTrack(q, a, side, up) as V3, onTrack(q, b, side, up) as V3, r, col, 5);
    for (const s of [-1, 1]) {
      run(s * 2.3, -0.42, "metal", 0.2, "#4a525e");
      for (const e of [-0.46, 0.46]) run(s * GAUGE + e, 0.02, "metal", 0.07, "#a8b2bc");
      run(s * GAUGE, 0.08, "plain", 0.03, "#2a2420", 0, over(q));
    }
    const many = Math.round(q.long / 0.72);
    for (let i = 0; i <= many; i++) {
      const [x, y, z] = onTrack(q, i / many, 0, -0.16);
      k.at(x, y, z, face, () => k.box("plain", 0, -0.08, 0, 4.8, 0.14, 0.24, i % 2 ? LARCH : shade(LARCH, 0.8)));
    }
    for (const [n, b] of BENTS.get(q.id)!.entries()) {
      for (const [i, s] of [-1, 1].entries()) {
        const [x, , z] = onTrack(q, b.t, s * 2.3);
        column(k, x, z, b.y[i] - 1, b.top + 0.1, 0.42, shade(BASALT[(n + i) % 5], 1.05), { turn: face });
      }
      const [l, r] = [onTrack(q, b.t, -2.3, -0.7), onTrack(q, b.t, 2.3, -0.7)] as [V3, V3];
      k.beam("metal", l, r, 0.16, IRON, 5);
      const h = Math.min(4, b.top - Math.max(...b.y) - 0.3);
      if (h > 1.4) {
        k.beam("metal", l, [r[0], r[1] - h, r[2]], 0.07, IRON, 4);
        k.beam("metal", r, [l[0], l[1] - h, l[2]], 0.07, IRON, 4);
      }
    }
    // The upper stop: the wheel's frame, a tank that a pipe out of the rock fills, a clock-like gauge on it, and steps to the cars.
    const e = over(q);
    for (const s of [-1, 1]) {
      const p = onTrack(q, e, s * 1.75, 0);
      k.beam("metal", [p[0], under(p[0], p[2]) - 0.4, p[2]], [p[0], p[1] + 0.5, p[2]], 0.17, IRON, 6);
    }
    k.beam("metal", onTrack(q, e, -1.75, 0.45) as V3, onTrack(q, e, 1.75, 0.45) as V3, 0.13, IRON, 5);
    const [tx, , tz] = onTrack(q, 1 + 4.2 / q.long, 3.6);
    const ty = under(tx, tz);
    k.at(tx, ty, tz, face, () => {
      for (const x of [-0.7, 0.7]) for (const z of [-0.7, 0.7]) k.beam("metal", [x, -0.4, z], [x * 0.9, 3, z * 0.9], 0.08, IRON, 5);
      k.lathe("gold", 0, 3, 0, [[1.05, 0], [1.15, 0.1], [1.15, 1.7], [0.7, 2.3], [0, 2.5]], 12, COPPER);
      for (const y of [3.4, 4.4]) k.hoop("metal", 0, y, 0, 1.17, 0.05, PATINA, false, 14);
      // The gauge of the tank: a face with its marks and a needle at how full it stands.
      k.at(0, 3.9, 1.18, 0, () => {
        k.pane("plain", 0, 0, 0, 0.3, "#f4ead0", 12);
        for (let i = 0; i < 5; i++) {
          const a = -2.2 + i * 1.1;
          k.beam("plain", [Math.sin(a) * 0.22, Math.cos(a) * 0.22, 0.015], [Math.sin(a) * 0.27, Math.cos(a) * 0.27, 0.015], 0.012, "#3a2a1e", 3);
        }
        k.beam("metal", [0, 0, 0.025], [0.15, 0.12, 0.025], 0.016, IRON, 3);
      });
      k.tube("gold", [[-0.9, 3.3, 0.5], [-1.7, 3.6, 1.2], [-2.3, 3.5, 2.4], [-2.35, 2.6, 2.9]], 0.13, COPPER, 6);
      k.tube("gold", [[0.6, 4.8, 0], [1.6, 5, -0.4], [2, 4.4, -1.4], [2, -0.4, -1.8]], 0.14, COPPER, 6);
    });
    // Steps between the tracks and beside them at both stops: a car stands level with one of them at every door.
    for (const [a, b] of [[-0.03, 3.4 / q.long], [1 - 3.2 / q.long, 1]] as const)
      for (let i = 0; i < 8; i++)
        for (const s of q.line === "people" ? [-2.62, 2.62] : [2.62]) {
          const [x, y, z] = onTrack(q, mix(a, b, i / 7), s, -0.1);
          const g = Math.max(under(x, z), y - 3);
          k.at(x, 0, z, face, () => {
            k.box("stone", 0, Math.min(g, y) - 0.5, 0, 0.9, y - Math.min(g, y) + 0.5, 0.56, shade("#98a2ae", 0.9 + (i % 2) * 0.1));
            if (i % 2) k.beam("gold", [Math.sign(s) * 0.42, y, 0], [Math.sign(s) * 0.42, y + 0.9, 0], 0.035, PATINA, 4);
          });
        }
  }
}
/** One car: level rooms one over the other like stairs, on a slanting frame with a tank in it. Its middle is on the rail. */
const car = (q: Incline, left: boolean) => (k: Kit) => {
  const run = Math.cos(pitch(q));
  const rise = Math.sin(pitch(q));
  const col = q.line === "goods" ? "#7a6248" : left ? "#2f7f86" : "#a83f3a";
  const L = 1.32;
  const step = (L * rise) / run;
  // Its frame lies along the rail: down is +z.
  const on = (d: number, up: number, side = 0): V3 => [side, up - d * rise, d * run];
  for (const s of [-0.62, 0.62]) k.beam("metal", on(-2.5, 0.3, s), on(2.5, 0.3, s), 0.1, IRON, 5);
  k.beam("metal", on(-2, 0.24), on(2, 0.24), 0.27, "#4a525e", 6);
  for (const d of [-1.8, 1.8])
    for (const s of [-0.46, 0.46]) k.at(0, 0, 0, 0, () => k.tube("metal", [on(d, 0.24, s - 0.05), on(d, 0.24, s + 0.05)], 0.24, "#8a929c", 10));
  for (let i = -1; i <= 1; i++) {
    const z = i * L;
    const y = 0.62 - i * step;
    // What stands between floor and frame.
    for (const s of [-0.6, 0.6]) k.beam("metal", [s, y - step * 0.9, z + L * 0.42], [s, y, z + L * 0.42], 0.07, IRON, 4);
    k.box("plain", 0, y, z, 1.74, 0.12, L, shade(LARCH, 1.1));
    if (q.line === "goods") {
      for (const s of [-1, 1]) k.box("plain", s * 0.84, y + 0.12, z, 0.07, 0.42, L, col);
      if (i < 0) for (let j = 0; j < 4; j++) crate(k, -0.4 + (j % 2) * 0.6, y + 0.12 + Math.floor(j / 3) * 0.5, z - 0.25 + (j % 3) * 0.3, 0.46);
      else if (i > 0) for (let j = 0; j < 3; j++) barrel(k, -0.5 + j * 0.5, y + 0.12, z, 0.22, 0.6);
      else for (let j = 0; j < 4; j++) sack(k, -0.45 + (j % 2) * 0.8, y + 0.12, z - 0.3 + Math.floor(j / 2) * 0.55, 0.24);
      continue;
    }
    k.box("plain", 0, y + 0.12, z, 1.74, 0.5, L - 0.03, col);
    k.box("plain", 0, y + 0.6, z, 1.8, 0.07, L, "#e8dcc0");
    for (const s of [-0.84, 0.84]) for (const e of [-1, 1]) k.beam("gold", [s, y + 0.62, z + e * (L / 2 - 0.05)], [s, y + 1.42, z + e * (L / 2 - 0.05)], 0.04, COPPER, 4);
    k.box("glass", 0, y + 0.66, z, 1.66, 0.74, L - 0.08, "#cfeef4");
    // A roof that bends down at its edge, and a lamp.
    for (let j = 0; j < 4; j++) {
      const [a, b] = [mix(-1, 1, j / 4), mix(-1, 1, (j + 1) / 4)];
      const h = (u: number) => y + 1.42 + 0.26 * (1 - u * u);
      k.quad("metal", [[a, h(a), z + L / 2 + 0.05], [b, h(b), z + L / 2 + 0.05], [b, h(b), z - L / 2 - 0.05], [a, h(a), z - L / 2 - 0.05]], j % 2 ? PATINA : shade(PATINA, 1.12));
      k.quad("plain", [[a, y + 1.4, z + L / 2], [b, y + 1.4, z + L / 2], [b, h(b), z + L / 2], [a, h(a), z + L / 2]], "#e8dcc0");
      k.quad("plain", [[b, y + 1.4, z - L / 2], [a, y + 1.4, z - L / 2], [a, h(a), z - L / 2], [b, h(b), z - L / 2]], "#e8dcc0");
    }
    k.ball("glow", 0, y + 1.5, z + L / 2 + 0.1, 0.09, "#ffcf88", 6);
    k.box("plain", 0, y + 0.3, z - 0.2, 1.3, 0.1, 0.4, "#8a3a4a");
  }
  k.beam("metal", on(-2.5, 0.3), on(-3.1, 0.12), 0.06, BONE, 4);
};
export class Trolley {
  group = new THREE.Group();
  private cars: { q: Incline; l: THREE.Object3D; r: THREE.Object3D; wheel: THREE.Object3D }[] = [];
  t = 0;
  /** 1 when it runs */
  pace = 1;
  constructor(make: Make) {
    for (const q of INCLINES) {
      const [l, r] = [make(car(q, true)), make(car(q, false))];
      const seat = new THREE.Group();
      seat.position.set(...onTrack(q, over(q), 0, 0.08));
      seat.rotation.set(0, outward(q.turn), 0);
      const tilt = new THREE.Group();
      tilt.rotation.x = pitch(q);
      const wheel = make((k) => {
        k.hoop("gold", 0, 0, 0, GAUGE, 0.12, COPPER, false, 28);
        k.drum("metal", 0, -0.16, 0, 0.26, 0.5, 8, IRON);
        for (let i = 0; i < 6; i++) k.beam("gold", [0, 0, 0], [Math.sin(i * 1.047) * GAUGE, 0, Math.cos(i * 1.047) * GAUGE], 0.06, COPPER, 4);
      });
      tilt.add(wheel);
      seat.add(tilt);
      for (const o of [l, r]) o.rotation.y = outward(q.turn);
      this.group.add(l, r, seat);
      this.cars.push({ q, l, r, wheel });
    }
    this.move(0);
  }
  /** Where the middle of a car is. */
  at(id: string, left: boolean): P3 {
    const q = INCLINES.find((i) => i.id === id)!;
    const { s } = shift(q, this.t);
    return onTrack(q, left ? s : 1 - s, left ? -GAUGE : GAUGE);
  }
  move(dt: number) {
    this.t += dt * this.pace;
    for (const c of this.cars) {
      const { s } = shift(c.q, this.t);
      c.l.position.set(...onTrack(c.q, s, -GAUGE));
      c.r.position.set(...onTrack(c.q, 1 - s, GAUGE));
      // The rope runs off the left rim down to the left car: when that comes up, the rim there goes away from the plain.
      c.wheel.rotation.y = (-s * c.q.long) / GAUGE;
    }
  }
}
