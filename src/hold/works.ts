/** Parts that more than one place uses: halls whose rooms can be opened, sacks on a rope, hammers, barrels, pools. */
import * as THREE from "three";
import { dice, mix, type P3 } from "./base";
import { BARE, Kit, WINDOWS, type Stuff, type V3 } from "./kit";
import { BASALT, BONE, column, COPPER, IRON, LARCH, shade, shard } from "./rock";
import { loft, plate } from "./town";
import { type Train, type Wheel } from "./train";

export type Make = (draw: (k: Kit) => void) => THREE.Object3D;
export interface Moves {
  group: THREE.Object3D;
  /** `on` is how well the machine runs, 0 to 1; `t` is seconds */
  move(train: Train, t: number, on: number, dt: number): void;
}
export interface Place {
  draw(k: Kit): void;
  wheels?: readonly Wheel[];
  moves?(make: Make, train: Train): Moves;
}
/** Four walls, whole all round, that rooms are cut from. */
export const hall = (k: Kit, x: number, y: number, z: number, w: number, h: number, d: number, col: string, style = WINDOWS, top = 1) =>
  k.box("stone", x, y, z, w, h, d, col, style, top);
/** The same with many sides. */
export const round = (k: Kit, x: number, y: number, z: number, r: number, h: number, sides: number, col: string, style = WINDOWS, top = 1, turn = 0) => {
  k.lathe("stone", x, y, z, [[0, 0], [r, 0]], sides, shade(col, 0.8), BARE, turn);
  k.lathe("stone", x, y, z, [[r, 0], [r * top, h], [0, h]], sides, col, style, turn);
};
/** Paving or a platform with an edge. */
export const stage = (k: Kit, x: number, y: number, z: number, r: number, h: number, sides: number, col: string) =>
  k.lathe("stone", x, y - h, z, [[r * 1.02, 0], [r * 1.02, h - 0.08], [r * 0.98, h], [0, h]], sides, col);
/** Sacks, buckets or whatever `draw` makes, going round on a rope over two wheels of one size. */
export const chain = (a: Wheel, b: Wheel, many: number, draw: (k: Kit, i: number) => void) => (make: Make): Moves => {
  const group = new THREE.Group();
  const all = Array.from({ length: many }, (_, i) => {
    const o = make((k) => draw(k, i));
    group.add(o);
    return o;
  });
  const d = new THREE.Vector3(b.at[0] - a.at[0], b.at[1] - a.at[1], b.at[2] - a.at[2]);
  const l = d.length();
  d.normalize();
  const n = new THREE.Vector3(...({ x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[a.axis] as P3));
  // The side that a wheel turning forward pulls towards `b`.
  const side = new THREE.Vector3().crossVectors(d, n).multiplyScalar(a.r);
  const whole = 2 * l + 2 * Math.PI * a.r;
  let gone = 0;
  return {
    group,
    move(train, _t, _on, dt) {
      gone += dt * train.speed.get(a.id)! * a.r * train.pace;
      all.forEach((o, i) => {
        let s = (((gone + (i * whole) / many) % whole) + whole) % whole;
        o.position.set(...a.at);
        const arc = Math.PI * a.r;
        if (s < l) o.position.add(side).addScaledVector(d, s);
        else if ((s -= l) < arc) {
          const q = s / a.r;
          o.position.set(...b.at).addScaledVector(side, Math.cos(q)).addScaledVector(d, Math.sin(q) * a.r);
        } else if ((s -= arc) < l) o.position.addScaledVector(side, -1).addScaledVector(d, l - s);
        else {
          const q = (s - l) / a.r;
          o.position.addScaledVector(side, -Math.cos(q)).addScaledVector(d, -Math.sin(q) * a.r);
        }
      });
    },
  };
};
/** Hammers on arms that the noses of a turning shaft lift and let fall. The shaft lies along x. */
export const hammers = (shaft: Wheel, at: readonly number[], arm: number, head: string) => (make: Make): Moves => {
  const group = new THREE.Group();
  const all = at.map((x) => {
    const o = make((k) => {
      k.beam("plain", [0, 0, 0.4], [0, 0, -arm], 0.11, LARCH, 5);
      k.box("metal", 0, -0.42, -arm + 0.1, 0.46, 0.7, 0.46, head);
      k.box("metal", 0, -0.1, 0.3, 0.2, 0.2, 0.3, IRON);
    });
    o.position.set(x, shaft.at[1], shaft.at[2] - shaft.r - 0.55);
    group.add(o);
    return o;
  });
  return {
    group,
    move(train) {
      const a = Math.abs(train.at(shaft.id));
      all.forEach((o, i) => {
        // Three noses a turn: up slowly, down at once.
        const f = ((a * 3) / (Math.PI * 2) + i / at.length) % 1;
        o.rotation.x = f < 0.82 ? (f / 0.82) * 0.42 : 0.42 * (1 - ((f - 0.82) / 0.18) ** 2);
      });
    },
  };
};
export const together = (...all: ((make: Make, train: Train) => Moves)[]) => (make: Make, train: Train): Moves => {
  const made = all.map((f) => f(make, train));
  const group = new THREE.Group();
  for (const m of made) group.add(m.group);
  return { group, move: (...a) => made.forEach((m) => m.move(...a)) };
};
// ── small things ─────────────────────────────────────────────────────
export const barrel = (k: Kit, x: number, y: number, z: number, r = 0.24, h = 0.62, col = "#8a6038") => {
  k.lathe("plain", x, y, z, [[r * 0.8, 0], [r, h * 0.5], [r * 0.8, h], [0, h]], 9, col);
  for (const f of [0.2, 0.8]) k.hoop("metal", x, y + h * f, z, r * 0.9, 0.025, IRON, false, 9);
};
export const crate = (k: Kit, x: number, y: number, z: number, s = 0.5, col = "#a07a50") => {
  k.box("plain", x, y, z, s, s * 0.8, s, col);
  k.box("plain", x, y + s * 0.3, z, s * 1.04, s * 0.12, s * 1.04, shade(col, 0.7));
};
export const sack = (k: Kit, x: number, y: number, z: number, s = 0.3, col = "#c8b48c") =>
  k.lathe("plain", x, y, z, [[s * 0.8, 0], [s, s * 0.5], [s * 0.7, s * 1.2], [s * 0.2, s * 1.45], [s * 0.3, s * 1.65], [0, s * 1.65]], 7, col);
export const heap = (k: Kit, x: number, y: number, z: number, r: number, col: string, seed = 1, stuff: Stuff = "stone") => {
  k.lathe(stuff, x, y, z, [[r, 0], [r * 0.62, r * 0.36], [r * 0.2, r * 0.62], [0, r * 0.66]], 8, shade(col, 0.85));
  for (let i = 0; i < 12; i++) {
    const a = dice(seed * 3 + i) * 6.28;
    const q = dice(seed * 5 + i) * 0.8;
    k.at(x + Math.sin(a) * r * q, y + (1 - q) * r * 0.55, z + Math.cos(a) * r * q, a, () => k.lathe(stuff, 0, 0, 0, [[r * 0.13, 0], [r * 0.1, r * 0.14], [0, r * 0.17]], 5, shade(col, 0.9 + dice(i + seed) * 0.4)));
  }
};
export const post = (k: Kit, x: number, y0: number, z: number, y1: number, r = 0.1, col = LARCH, stuff: Stuff = "plain") => k.beam(stuff, [x, y0, z], [x, y1, z], r, col, 5);
export const bench = (k: Kit, x: number, y: number, z: number, w: number, yaw = 0, col = LARCH) =>
  k.at(x, y, z, yaw, () => {
    k.box("plain", 0, 0.2, 0, w, 0.06, 0.24, col);
    for (const s of [-1, 1]) k.box("plain", s * w * 0.4, 0, 0, 0.08, 0.2, 0.2, shade(col, 0.8));
  });
export const rail = (k: Kit, pts: readonly V3[], col = COPPER, h = 0.52, stuff: Stuff = "gold") => {
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    k.beam(stuff, p, [p[0], p[1] + h, p[2]], 0.035, col, 4);
    if (i) k.beam(stuff, [pts[i - 1][0], pts[i - 1][1] + h, pts[i - 1][2]], [p[0], p[1] + h, p[2]], 0.04, col, 4);
  }
};
export const ring = (r: number, y: number, n: number, x = 0, z = 0, from = 0, to = Math.PI * 2): V3[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = mix(from, to, i / n);
    return [x + Math.sin(a) * r, y, z + Math.cos(a) * r];
  });
/** Hot water in a rim of stone. */
export const pool = (k: Kit, x: number, y: number, z: number, r: number, rim: string, sides = 16, deep = 0.4) => {
  k.lathe("stone", x, y, z, [[r + 0.34, 0], [r + 0.34, deep], [r, deep], [r, deep * 0.4]], sides, rim);
  k.lathe("water", x, y + deep * 0.72, z, [[r, 0], [0, 0.001]], sides, "#6fd0cc");
};
/**
 * What a banner shows, on both faces, in bone or gilt: a mammoth, crossed hammers, a crown, the six-sided crystal, a tower,
 * or a snowflake. Which one comes from where it hangs, so the same place always flies the same sign.
 */
const emblem = (k: Kit, w: number, h: number, which: number, ink: string) => {
  const s = Math.min(w * 0.36, h * 0.2);
  const cy = -h * 0.56;
  // The cloth is 0.03 to 0.07 deep: the sign on each face, just out of it.
  for (const z of [0.082, 0.018]) {
    const bar = (a: [number, number], b: [number, number], r = 0.05) => k.beam("plain", [a[0] * s, cy + a[1] * s, z], [b[0] * s, cy + b[1] * s, z], r * s, ink, 4);
    switch (which % 6) {
      case 0: // the mammoth: a body, a head, legs, and the two tusks curling up
        k.box("plain", 0, cy - 0.15 * s, z + (z > 0.05 ? -0.008 : 0.008), 1.3 * s, 0.75 * s, 0.016, ink);
        k.box("plain", -0.78 * s, cy + 0.05 * s, z + (z > 0.05 ? -0.008 : 0.008), 0.5 * s, 0.5 * s, 0.016, ink);
        for (const x of [-0.45, -0.1, 0.25, 0.5]) bar([x, -0.15], [x, -0.75], 0.1);
        bar([-0.95, -0.1], [-1.15, -0.35], 0.06);
        bar([-1.15, -0.35], [-1.05, -0.05], 0.06);
        break;
      case 1: // two hammers crossed
        bar([-0.8, -0.8], [0.7, 0.7], 0.08);
        bar([0.8, -0.8], [-0.7, 0.7], 0.08);
        k.box("plain", 0.62 * s, cy + 0.55 * s, z + (z > 0.05 ? -0.008 : 0.008), 0.5 * s, 0.32 * s, 0.016, ink);
        k.box("plain", -0.62 * s, cy + 0.55 * s, z + (z > 0.05 ? -0.008 : 0.008), 0.5 * s, 0.32 * s, 0.016, ink);
        break;
      case 2: // a crown of five points
        k.box("plain", 0, cy - 0.55 * s, z + (z > 0.05 ? -0.008 : 0.008), 1.6 * s, 0.35 * s, 0.016, ink);
        for (let i = 0; i < 5; i++) {
          const x = -0.7 + i * 0.35;
          bar([x - 0.12, -0.4], [x, 0.4 + (i === 2 ? 0.3 : 0)], 0.07);
          bar([x + 0.12, -0.4], [x, 0.4 + (i === 2 ? 0.3 : 0)], 0.07);
        }
        break;
      case 3: // the crystal of the walls, six-sided, with its light
        for (let i = 0; i < 6; i++) {
          const [a, b] = [(i / 6) * Math.PI * 2, ((i + 1) / 6) * Math.PI * 2];
          bar([Math.sin(a) * 0.55, Math.cos(a) * 0.8], [Math.sin(b) * 0.55, Math.cos(b) * 0.8], 0.07);
          bar([Math.sin(a) * 0.75, Math.cos(a) * 1.05], [Math.sin(a) * 1, Math.cos(a) * 1.35], 0.04);
        }
        break;
      case 4: // a tower with its battlements
        k.box("plain", 0, cy - 0.9 * s, z + (z > 0.05 ? -0.008 : 0.008), 0.7 * s, 1.4 * s, 0.016, ink);
        for (const x of [-0.3, 0, 0.3]) k.box("plain", x * s, cy + 0.5 * s, z + (z > 0.05 ? -0.008 : 0.008), 0.16 * s, 0.25 * s, 0.016, ink);
        break;
      default: // a snowflake
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI;
          const [c, n] = [Math.cos(a), Math.sin(a)];
          bar([-c, -n], [c, n], 0.07);
          for (const e of [-1, 1]) {
            bar([c * 0.6 * e, n * 0.6 * e], [c * 0.6 * e + n * 0.25, n * 0.6 * e - c * 0.25], 0.04);
            bar([c * 0.6 * e, n * 0.6 * e], [c * 0.6 * e - n * 0.25, n * 0.6 * e + c * 0.25], 0.04);
          }
        }
    }
  }
};
export const banner = (k: Kit, x: number, y: number, z: number, w: number, h: number, col: string, yaw = 0) =>
  k.at(x, y, z, yaw, () => {
    k.beam("metal", [-w * 0.6, 0, 0], [w * 0.6, 0, 0], 0.04, IRON, 4);
    loft(k, "plain", plate(w * 0.86, 0.04, -h, 0, 0.05), plate(w, 0.04, 0, 0, 0.05), col);
    const at = k.to([0, 0, 0]);
    const which = Math.floor(Math.abs(at[0] * 3.7 + at[2] * 1.9)) % 6;
    emblem(k, w, h, which, which % 2 ? BONE : "#e0b464");
  });
/** Columns of the rock in a bundle, for whatever has to look grown there. */
export const bundle = (k: Kit, x: number, y: number, z: number, r: number, h: number, seed: number, col = BASALT[2] as string) => {
  column(k, x, z, y, y + h, r * 0.6, col, { tilt: r * 0.2 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 6.28 + seed;
    column(k, x + Math.sin(a) * r * 0.75, z + Math.cos(a) * r * 0.75, y, y + h * mix(0.3, 0.85, dice(seed + i)), r * 0.42, shade(col, 0.85 + dice(seed * 2 + i) * 0.3), { tilt: r * 0.2 });
  }
};
export const lampstand = (k: Kit, x: number, y: number, z: number, col = "#ffc48a", h = 1.4) => {
  k.beam("gold", [x, y, z], [x, y + h, z], 0.05, COPPER, 5);
  shard(k, [x, y + h, z], [0, 1, 0], 0.55, 0.13, col, "glow");
};
