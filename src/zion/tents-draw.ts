/**
 * The tent towns drawn (`tents.ts` says where everything stands). Cheap by design:
 *
 * - Near the eye (within NEAR) every tent and yard thing is drawn whole, one instanced mesh per outline and part (its
 *   own colours; the wall cloth; the roof cloth; what glows), so a whole town is a few dozen calls however many tents.
 * - Everything else is one merged mesh for the whole city: each tent a box and a roof in its own two colours, each tall
 *   yard thing a box. Its shader folds away whatever is near the eye, where the whole ones stand instead.
 *
 * Each tent stands on the hide as drawn (`hideAt`) and rides its wind as the hide does (`cloth.ts`'s shader, here at
 * the tent's middle), so neither floats nor sinks when the hide moves. By night the cloth glows from the lamps inside.
 */
import * as THREE from "three";
import { cos, sin } from "./base";
import type { Shine } from "./cloth";
import { Kit, type V3 } from "./kit";
import { signBoard } from "./letters";
import type { Drawn, Lane } from "./lane";
import { lit, type Shared } from "./look";
import { SKINS } from "./plan";
import { PROP_KINDS, PROP_SCALE, PROP_SIZE, propSize, SIZE, TENT_KINDS, TOWNS, type PropKind, type TentKind, type TownProp, type TownTent } from "./tents";

const BONE = "#e9dcc0",
  WOOD = "#8a5a36",
  DARKWOOD = "#5e3c24",
  ROPE = "#c9a56a",
  DARK = "#24160e",
  COPPER = "#b87333",
  HIDE = "#a8774e",
  ROCKRED = "#a9573a",
  IRON = "#3a3633",
  STRAW = "#d8b65a";
/** The wall cloth is drawn white and grey (its stripes) and takes the tent's first colour; the roof its second. */
const A = "#ffffff",
  A2 = "#cfcfcf",
  B = "#ffffff",
  B2 = "#d2d2d2";
type Part = "fixed" | "a" | "b" | "glow";
/** Kit's stuffs stand for the parts: plain is fixed, metal the wall cloth, gold the roof cloth. */
const STUFF: Record<string, Part> = { plain: "fixed", metal: "a", gold: "b", glow: "glow" };

const guy = (k: Kit, from: V3, to: V3) => k.beam("plain", from, to, 0.025, ROPE, 3);
const peg = (k: Kit, x: number, z: number) => k.beam("plain", [x, -0.05, z], [x, 0.25, z], 0.05, DARKWOOD, 3);
const sign = (k: Kit, x: number, y: number, z: number, n: number) => {
  // a sign without letters: a disc on a bracket with the trade's mark, a ring or a bar
  k.beam("plain", [x, y + 0.5, z], [x + 0.7, y + 0.5, z], 0.04, DARKWOOD, 4);
  k.beam("plain", [x + 0.65, y + 0.5, z], [x + 0.65, y + 0.3, z], 0.015, IRON, 3);
  k.pane("gold", x + 0.65, y, z + 0.02, 0.3, B, 10);
  k.pane("gold", x + 0.65, y, z - 0.02, 0.3, B, 10);
  if (n % 2) k.hoop("plain", x + 0.65, y + 0.12, z + 0.04, 0.16, 0.035, DARK, true, 10);
  else k.box("plain", x + 0.65, y, z + 0.03, 0.08, 0.3, 0.04, DARK);
};
/** Hanging lamp: a cord, a cage and its flame. */
const lamp = (k: Kit, x: number, y: number, z: number) => {
  k.beam("plain", [x, y, z], [x, y - 0.35, z], 0.015, IRON, 3);
  k.ball("glow", x, y - 0.5, z, 0.12, "#ffb54a", 6);
  k.hoop("plain", x, y - 0.5, z, 0.14, 0.015, IRON, false, 6);
};

/** The near shapes, in their own frame: x across, z out of the door, y up, standing on 0, at their SIZE. */
const TENTS_NEAR: Record<TentKind, (k: Kit) => void> = {
  peak(k) {
    const [w, , h] = SIZE.peak;
    const r = w / 2;
    k.lathe("metal", 0, 0, 0, [[r, -0.1], [r * 0.97, 1.05]], 12, [A, A2]);
    k.lathe("gold", 0, 0, 0, [[r * 1.08, 1.0], [r * 0.62, 1.75], [0.07, h]], 12, [B, B2]);
    // the scalloped hem of the roof
    for (let i = 0; i < 12; i++) {
      const a = ((i + 0.5) / 12) * Math.PI * 2;
      const [x, z] = [sin(a) * r * 1.08, cos(a) * r * 1.08];
      const [x1, z1] = [sin(a - 0.26) * r * 1.08, cos(a - 0.26) * r * 1.08];
      const [x2, z2] = [sin(a + 0.26) * r * 1.08, cos(a + 0.26) * r * 1.08];
      k.tri("gold", [[x1, 1.0, z1], [x2, 1.0, z2], [x, 0.72, z]], B2);
    }
    k.beam("plain", [0, h - 0.1, 0], [0, h + 0.6, 0], 0.05, BONE, 4);
    k.tri("metal", [[0, h + 0.6, 0], [0.55, h + 0.48, 0.05], [0, h + 0.32, 0]], A);
    // the door, its flaps tied back
    k.quad("plain", [[-0.35, 0, r * 0.985], [0.35, 0, r * 0.985], [0.3, 1.25, r * 0.985], [-0.3, 1.25, r * 0.985]], DARK);
    for (const s of [-1, 1]) k.tri("metal", [[s * 0.3, 1.3, r + 0.01], [s * 0.75, 0.2, r * 0.9], [s * 0.4, 0.1, r + 0.03]], A2);
    for (let i = 0; i < 4; i++) {
      const a = ((i + 0.5) / 4) * Math.PI * 2;
      const [x, z] = [sin(a), cos(a)];
      guy(k, [x * r * 1.05, 1.0, z * r * 1.05], [x * (r + 0.9), 0.1, z * (r + 0.9)]);
      peg(k, x * (r + 0.9), z * (r + 0.9));
    }
  },
  ridge(k) {
    const [w, d, h] = SIZE.ridge;
    const [a, b] = [w / 2, d / 2];
    const eave = 0.75;
    // low side walls, the roof in three stripes a side, the gable ends
    k.quad("metal", [[-a, 0, b], [-a, 0, -b], [-a, eave, -b], [-a, eave, b]], A2);
    k.quad("metal", [[a, 0, -b], [a, 0, b], [a, eave, b], [a, eave, -b]], A2);
    for (const s of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const [t0, t1] = [i / 3, (i + 1) / 3];
        const P = (t: number, z: number): V3 => [s * (a + 0.12) * (1 - t), eave - 0.08 + (h - eave + 0.08) * t, z];
        k.quad("gold", s > 0 ? [P(t0, b + 0.2), P(t0, -b - 0.2), P(t1, -b - 0.2), P(t1, b + 0.2)] : [P(t0, -b - 0.2), P(t0, b + 0.2), P(t1, b + 0.2), P(t1, -b - 0.2)], i % 2 ? B2 : B);
      }
    for (const z of [b, -b]) {
      k.quad("metal", z > 0 ? [[-a, 0, z], [a, 0, z], [a, eave, z], [-a, eave, z]] : [[a, 0, z], [-a, 0, z], [-a, eave, z], [a, eave, z]], A);
      k.tri("metal", z > 0 ? [[-a, eave, z], [a, eave, z], [0, h, z]] : [[a, eave, z], [-a, eave, z], [0, h, z]], A);
    }
    k.quad("plain", [[-0.4, 0, b + 0.01], [0.4, 0, b + 0.01], [0.15, 1.6, b + 0.01], [-0.15, 1.6, b + 0.01]], DARK);
    for (const s of [-1, 1]) k.tri("metal", [[s * 0.15, 1.65, b + 0.02], [s * 0.85, 0.25, b + 0.25], [s * 0.45, 0.1, b + 0.03]], A2);
    k.beam("plain", [0, h + 0.05, -b - 0.45], [0, h + 0.05, b + 0.45], 0.06, BONE, 4);
    for (const z of [-b - 0.45, b + 0.45]) k.beam("plain", [0, 0, z], [0, h + 0.05, z], 0.05, BONE, 4);
    for (const z of [-b - 0.45, b + 0.45]) {
      guy(k, [0, h + 0.05, z], [0, 0.05, z + Math.sign(z) * 1.0]);
      peg(k, 0, z + Math.sign(z) * 1.0);
    }
  },
  vault(k) {
    const [w, d, h] = SIZE.vault;
    const [a, b] = [w / 2, d / 2];
    const ring = (z: number) => Array.from({ length: 11 }, (_, i): V3 => {
      const t = (i / 10) * Math.PI;
      return [-cos(t) * a, sin(t) * h, z];
    });
    const n = 4;
    for (let j = 0; j < n; j++) {
      const [r0, r1] = [ring(-b + (j * d) / n), ring(-b + ((j + 1) * d) / n)];
      for (let i = 0; i < 10; i++) k.quad("metal", [r0[i + 1], r0[i], r1[i], r1[i + 1]], j % 2 ? A : A2);
    }
    for (let j = 0; j <= n; j++) k.tube("plain", ring(-b + (j * d) / n).map((p): V3 => [p[0] * 1.02, p[1] * 1.02, p[2]]), 0.05, BONE, 4);
    for (const z of [b, -b]) {
      const r = ring(z);
      for (let i = 0; i < 10; i++) k.tri("gold", z > 0 ? [[0, 0, z], r[i], r[i + 1]] : [[0, 0, z], r[i + 1], r[i]], i % 2 ? B : B2);
    }
    k.lathe("plain", 0, 0, b + 0.02, [[0.001, 0], [0.45, 0.02], [0.45, 1.2], [0.001, 1.6]], 8, DARK, 0, 0);
    k.ball("plain", 0, h + 0.1, 0, 0.12, BONE, 5);
  },
  pavilion(k) {
    const [w, d, h] = SIZE.pavilion;
    const [a, b] = [w / 2, d / 2];
    const wall = 2.0;
    for (const [x, z] of [[-a, -b], [a, -b], [a, b], [-a, b]]) k.beam("plain", [x, 0, z], [x, wall + 0.1, z], 0.07, WOOD, 5);
    // back and sides of cloth, the front open to the street
    k.quad("metal", [[a, 0, -b], [-a, 0, -b], [-a, wall, -b], [a, wall, -b]], A);
    k.quad("metal", [[-a, 0, -b], [-a, 0, b], [-a, wall, b], [-a, wall, -b]], A2);
    k.quad("metal", [[a, 0, b], [a, 0, -b], [a, wall, -b], [a, wall, b]], A2);
    k.quad("metal", [[-a, 0, -b + 0.02], [a, 0, -b + 0.02], [a, wall, -b + 0.02], [-a, wall, -b + 0.02]], A2);
    const top: V3 = [0, h, 0];
    const C: V3[] = [[-a - 0.15, wall, b + 0.15], [a + 0.15, wall, b + 0.15], [a + 0.15, wall, -b - 0.15], [-a - 0.15, wall, -b - 0.15]];
    for (let i = 0; i < 4; i++) k.tri("gold", [C[i], C[(i + 1) % 4], top], i % 2 ? B2 : B);
    // the valance, scalloped
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 5; j++) {
        const [p, q] = [C[i], C[(i + 1) % 4]];
        const t0 = j / 5, t1 = (j + 1) / 5;
        const L = (t: number): V3 => [p[0] + (q[0] - p[0]) * t, wall, p[2] + (q[2] - p[2]) * t];
        const m = L((t0 + t1) / 2);
        k.tri("gold", [L(t0), L(t1), [m[0], wall - 0.32, m[2]]], B2);
      }
    // the work: a bench across the front with the trade's things on it, a lamp under the roof
    k.box("plain", 0, 0.75, b - 0.45, w * 0.8, 0.08, 0.6, WOOD);
    for (const x of [-w * 0.36, w * 0.36]) k.box("plain", x, 0, b - 0.45, 0.08, 0.75, 0.5, DARKWOOD);
    for (let i = 0; i < 5; i++) {
      const x = -w * 0.32 + i * w * 0.16;
      if (i % 2) k.lathe("plain", x, 0.83, b - 0.45, [[0.001, 0], [0.12, 0.02], [0.15, 0.15], [0.09, 0.3]], 7, [COPPER, "#d8a060", "#8a6a9a"][i % 3]);
      else k.box("plain", x, 0.83, b - 0.45, 0.28, 0.18, 0.28, ["#c08b45", "#6b7d4d", "#9c4636"][i % 3]);
    }
    k.box("plain", 0, 0, -b + 0.5, w * 0.6, 0.9, 0.5, DARKWOOD);
    lamp(k, 0, wall - 0.05, 0);
    sign(k, a + 0.05, 1.7, b + 0.1, 1);
  },
  lean(k) {
    const [w, d, h] = SIZE.lean;
    const [a, b] = [w / 2, d / 2];
    const back = 1.7;
    k.quad("metal", [[a, 0, -b], [-a, 0, -b], [-a, back, -b], [a, back, -b]], A);
    for (const s of [-1, 1]) k.quad("metal", s < 0 ? [[-a, 0, -b], [-a, 0, b - 0.8], [-a, h - 0.3, b - 0.8], [-a, back, -b]] : [[a, 0, b - 0.8], [a, 0, -b], [a, back, -b], [a, h - 0.3, b - 0.8]], A2);
    for (const x of [-a, -a / 3, a / 3, a]) k.beam("plain", [x, 0, b], [x, h, b], 0.06, WOOD, 5);
    // the canopy in stripes, sloping back, with a fringe at the front
    for (let i = 0; i < 6; i++) {
      const [x0, x1] = [-a - 0.2 + (i * (w + 0.4)) / 6, -a - 0.2 + ((i + 1) * (w + 0.4)) / 6];
      k.quad("gold", [[x0, h, b + 0.3], [x1, h, b + 0.3], [x1, back, -b - 0.1], [x0, back, -b - 0.1]], i % 2 ? B2 : B);
    }
    for (let i = 0; i < 14; i++) {
      const x = -a - 0.2 + ((i + 0.5) * (w + 0.4)) / 14;
      k.tri("gold", [[x - 0.14, h, b + 0.3], [x + 0.14, h, b + 0.3], [x, h - 0.28, b + 0.32]], i % 2 ? B : B2);
    }
    // benches and a low table under it
    k.box("plain", 0, 0, 0, w * 0.55, 0.45, 0.7, WOOD);
    for (const z of [-0.65, 0.65]) k.box("plain", 0, 0, z, w * 0.55, 0.28, 0.25, DARKWOOD);
    lamp(k, 0, h - 0.1, b - 0.2);
  },
  dome(k) {
    const [w, , h] = SIZE.dome;
    const r = w / 2;
    const prof: [number, number][] = Array.from({ length: 8 }, (_, i) => {
      const t = (i / 7) * (Math.PI / 2);
      return [cos(t) * r + (i === 7 ? 0 : 0), sin(t) * h * 0.92 - 0.05];
    });
    prof[7][0] = 0.32;
    k.lathe("metal", 0, 0, 0, prof, 14, [A, A2, A, A2, A, A2, A]);
    // seams of hide over it, a roof ring and a chimney of copper with smoke
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      k.tube("gold", prof.map(([pr, py]): V3 => [sin(a) * (pr + 0.03), py, cos(a) * (pr + 0.03)]), 0.07, B, 4);
    }
    k.hoop("gold", 0, h * 0.92 - 0.05, 0, 0.36, 0.08, B, false, 10);
    k.tube("plain", [[0.2, h * 0.8, -0.1], [0.2, h + 0.7, -0.1]], [0.12, 0.1], COPPER, 6);
    k.ball("plain", 0.2, h + 1.0, -0.1, 0.2, "#e9e4dc", 5);
    k.quad("plain", [[-0.4, 0, r * 0.995], [0.4, 0, r * 0.995], [0.32, 1.3, r * 0.92], [-0.32, 1.3, r * 0.92]], DARK);
    k.box("gold", 0, 1.35, r * 0.95, 1.1, 0.12, 0.35, B2);
    k.box("metal", 0, 0, r + 0.6, 1.2, 0.03, 0.8, A2);
  },
  tower(k) {
    const [w, , h] = SIZE.tower;
    const a = w / 2;
    const floor = 2.4;
    // the hide-walled ground floor in a frame of poles
    k.quad("metal", [[-a, 0, a], [a, 0, a], [a, floor, a], [-a, floor, a]], A);
    k.quad("metal", [[a, 0, -a], [-a, 0, -a], [-a, floor, -a], [a, floor, -a]], A);
    k.quad("metal", [[-a, 0, -a], [-a, 0, a], [-a, floor, a], [-a, floor, -a]], A2);
    k.quad("metal", [[a, 0, a], [a, 0, -a], [a, floor, -a], [a, floor, a]], A2);
    for (const [x, z] of [[-a, -a], [a, -a], [a, a], [-a, a]]) k.beam("plain", [x, 0, z], [x, floor + 1.1, z], 0.08, WOOD, 5);
    k.quad("plain", [[-0.4, 0, a + 0.01], [0.4, 0, a + 0.01], [0.4, 1.55, a + 0.01], [-0.4, 1.55, a + 0.01]], DARK);
    // the floor above, wider than the walls: a balcony with a railing of rope
    k.box("plain", 0, floor, 0, w + 1.0, 0.14, w + 1.0, WOOD);
    const e = a + 0.5;
    for (const [x, z] of [[-e, -e], [e, -e], [e, e], [-e, e], [0, e], [0, -e], [e, 0], [-e, 0]]) k.beam("plain", [x, floor, z], [x, floor + 0.85, z], 0.035, BONE, 4);
    for (const y of [floor + 0.45, floor + 0.85]) k.tube("plain", [[-e, y, -e], [e, y, -e], [e, y, e], [-e, y, e], [-e, y, -e]], 0.025, ROPE, 3);
    // the upper tent
    k.lathe("gold", 0, floor + 0.14, 0, [[a * 0.85, 0], [a * 0.82, 1.0], [a * 0.95, 1.1], [0.06, h - floor - 0.1]], 10, [B, B2, B]);
    k.quad("plain", [[-0.3, floor + 0.15, a * 0.84], [0.3, floor + 0.15, a * 0.84], [0.25, floor + 1.15, a * 0.8], [-0.25, floor + 1.15, a * 0.8]], DARK);
    k.beam("plain", [0, h - 0.2, 0], [0, h + 0.5, 0], 0.04, BONE, 4);
    k.tri("metal", [[0, h + 0.5, 0], [0.5, h + 0.4, 0], [0, h + 0.25, 0]], A);
    // the bone stair up the right side, from the front to the balcony
    const steps = 8;
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      k.box("plain", a + 0.35, t * floor - 0.06, a + 1.6 - t * 2.4, 0.6, 0.08, 0.32, BONE);
    }
    for (const x of [a + 0.06, a + 0.64]) k.beam("plain", [x, 0, a + 1.6], [x, floor, a - 0.8], 0.06, "#d9c9a6", 4);
    lamp(k, e, floor + 0.9, e);
  },
  hall(k) {
    const [w, d, h] = SIZE.hall;
    const [a, b] = [w / 2, d / 2];
    const wall = 1.7;
    k.quad("metal", [[a, 0, -b], [-a, 0, -b], [-a, wall, -b], [a, wall, -b]], A);
    k.quad("metal", [[-a, 0, -b], [-a, 0, b], [-a, wall, b], [-a, wall, -b]], A2);
    k.quad("metal", [[a, 0, b], [a, 0, -b], [a, wall, -b], [a, wall, b]], A2);
    k.quad("metal", [[-a, 0, b], [-0.9, 0, b], [-0.9, wall, b], [-a, wall, b]], A);
    k.quad("metal", [[0.9, 0, b], [a, 0, b], [a, wall, b], [0.9, wall, b]], A);
    k.quad("plain", [[-0.9, 0, b - 0.02], [0.9, 0, b - 0.02], [0.9, wall, b - 0.02], [-0.9, wall, b - 0.02]], DARK);
    // the door's flap lifted on two poles as an awning
    k.quad("metal", [[-1.0, wall, b], [1.0, wall, b], [1.0, wall - 0.25, b + 1.3], [-1.0, wall - 0.25, b + 1.3]], A2);
    for (const x of [-1.0, 1.0]) k.beam("plain", [x, 0, b + 1.3], [x, wall - 0.2, b + 1.3], 0.04, WOOD, 4);
    // two peaks over one long roof
    for (const px of [-a / 2, a / 2]) {
      const top: V3 = [px, h, 0];
      const C: V3[] = [[px - a / 2 - 0.15, wall, b + 0.15], [px + a / 2 + 0.15, wall, b + 0.15], [px + a / 2 + 0.15, wall, -b - 0.15], [px - a / 2 - 0.15, wall, -b - 0.15]];
      for (let i = 0; i < 4; i++) k.tri("gold", [C[i], C[(i + 1) % 4], top], i % 2 ? B2 : B);
      k.beam("plain", [px, h - 0.1, 0], [px, h + 0.55, 0], 0.05, BONE, 4);
      k.tri("metal", [[px, h + 0.55, 0], [px + 0.55, h + 0.45, 0], [px, h + 0.3, 0]], A);
    }
    for (const x of [-a - 0.6, a + 0.6]) {
      guy(k, [Math.sign(x) * a, wall, 0], [x, 0.05, 0]);
      peg(k, x, 0);
    }
    sign(k, a + 0.05, 1.5, b + 0.1, 2);
  },
};

const PROPS_NEAR: Record<PropKind, (k: Kit) => void> = {
  kettles(k) {
    // a tripod over coals with a copper kettle on its chain, a smaller one beside, a bench
    for (const [cx, s] of [[-0.45, 1], [0.6, 0.75]] as const) {
      const top: V3 = [cx, 2.1 * s, 0];
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        k.beam("plain", [cx + sin(a) * 0.7 * s, 0, cos(a) * 0.7 * s], top, 0.04, DARKWOOD, 4);
      }
      k.beam("plain", top, [cx, 1.1 * s, 0], 0.015, IRON, 3);
      k.lathe("plain", cx, 0.55 * s, 0, [[0.001, 0], [0.3 * s, 0.05], [0.36 * s, 0.3 * s], [0.24 * s, 0.55 * s], [0.12 * s, 0.6 * s]], 9, COPPER);
      k.ball("glow", cx, 0.12, 0, 0.28 * s, "#ff7a2a", 6, 0.45);
      k.ball("plain", cx + 0.1, 1.5 * s, 0.1, 0.22 * s, "#eeeae4", 5);
    }
    k.box("plain", 0, 0, 0.75, 1.6, 0.4, 0.3, WOOD);
  },
  forge(k) {
    k.box("plain", -0.35, 0, -0.2, 1.2, 0.9, 1.0, ROCKRED);
    k.ball("glow", -0.35, 0.95, -0.2, 0.32, "#ff6a1a", 7, 0.4);
    // its hood and chimney of copper, the bellows of hide, the anvil on its stump
    k.lathe("plain", -0.35, 1.5, -0.3, [[0.6, 0], [0.18, 0.5], [0.16, 1.0]], 6, COPPER);
    k.ball("plain", -0.35, 2.75, -0.3, 0.3, "#d8d0c8", 5);
    for (const x of [-0.85, 0.15]) k.beam("plain", [x, 0.9, 0.2], [x, 1.55, -0.1], 0.04, IRON, 3);
    k.ball("plain", -1.05, 0.7, 0.35, 0.28, HIDE, 6, 0.6);
    k.drum("plain", 0.6, 0, 0.3, 0.28, 0.55, 7, DARKWOOD);
    k.box("plain", 0.6, 0.55, 0.3, 0.55, 0.22, 0.24, IRON);
    k.box("plain", 0.95, 0.55, 0.3, 0.2, 0.12, 0.12, IRON);
  },
  dyeframe(k) {
    const [w] = PROP_SIZE.dyeframe;
    const a = w / 2;
    for (const x of [-a, a]) k.beam("plain", [x, 0, 0], [x, 2.6, 0], 0.06, WOOD, 4);
    k.beam("plain", [-a - 0.1, 2.5, 0], [a + 0.1, 2.5, 0], 0.05, WOOD, 4);
    for (let i = 0; i < 6; i++) {
      const x = -a + 0.35 + (i * (w - 0.7)) / 5;
      k.quad(i % 2 ? "gold" : "metal", [[x - 0.2, 0.9 + (i % 3) * 0.15, 0], [x + 0.2, 0.9 + (i % 3) * 0.15, 0], [x + 0.2, 2.5, 0], [x - 0.2, 2.5, 0]], i % 3 === 2 ? A2 : A);
    }
    for (const [x, c] of [[-0.8, "#7a2f6f"], [0.1, "#2c3c8c"], [0.95, "#c0392b"]] as const) {
      k.drum("plain", x, 0, 0.55, 0.32, 0.45, 9, DARKWOOD);
      k.drum("plain", x, 0.42, 0.55, 0.28, 0.02, 9, c);
    }
  },
  nests(k) {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const [x, z] = [sin(a) * 0.7, cos(a) * 0.7];
      k.lathe("plain", x, 0, z, [[0.2, 0], [0.5, 0.15], [0.45, 0.35], [0.3, 0.3]], 9, STRAW);
      for (let e = 0; e < 3; e++) k.ball(e === 0 ? "glow" : "plain", x + (e - 1) * 0.15, 0.35, z, 0.1, ["#ffb060", "#7fa4ff", "#f0d8a0"][e], 6, 1.3);
    }
    k.box("plain", 0, 0, 0, 0.5, 0.6, 0.5, WOOD);
  },
  well(k) {
    // a bulging water skin on a tripod, a cistern barrel under its spout, jugs
    const top: V3 = [0, 2.4, 0];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.3;
      k.beam("plain", [sin(a) * 0.85, 0, cos(a) * 0.85], top, 0.05, BONE, 4);
    }
    k.beam("plain", top, [0, 1.95, 0], 0.02, ROPE, 3);
    k.ball("plain", 0, 1.5, 0, 0.5, HIDE, 9, 1.15);
    k.drum("plain", 0, 0, 0, 0.42, 0.8, 10, DARKWOOD);
    k.drum("plain", 0, 0.79, 0, 0.38, 0.02, 10, "#6f9fb8");
    for (const [x, z] of [[0.65, 0.4], [-0.6, 0.5]]) k.lathe("plain", x, 0, z, [[0.001, 0], [0.12, 0.02], [0.16, 0.2], [0.07, 0.4], [0.08, 0.48]], 7, "#b0623a");
  },
  pen(k) {
    const [w, d] = PROP_SIZE.pen;
    const [a, b] = [w / 2, d / 2];
    const C: [number, number][] = [[-a, -b], [a, -b], [a, b], [-a, b]];
    for (let i = 0; i < 4; i++) {
      const [p, q] = [C[i], C[(i + 1) % 4]];
      for (let j = 0; j <= 3; j++) {
        const t = j / 3;
        k.beam("plain", [p[0] + (q[0] - p[0]) * t, 0, p[1] + (q[1] - p[1]) * t], [p[0] + (q[0] - p[0]) * t, 0.85, p[1] + (q[1] - p[1]) * t], 0.04, DARKWOOD, 4);
      }
      for (const y of [0.4, 0.75]) k.beam("plain", [p[0], y, p[1]], [q[0], y, q[1]], 0.03, WOOD, 3);
    }
    k.box("plain", 0, 0, -b + 0.35, 1.2, 0.3, 0.3, WOOD);
    // three kettle-drakes, round and cross
    for (const [x, z, f] of [[-0.6, 0.2, 0.4], [0.5, -0.3, 2.1], [0.9, 0.6, 4]]) {
      k.ball("plain", x, 0.28, z, 0.26, "#9a6a3a", 7, 0.85);
      k.ball("plain", x + sin(f) * 0.28, 0.45, z + cos(f) * 0.28, 0.12, "#7a4a2a", 6);
    }
  },
  stack(k) {
    // crates, a bale, barrels and baskets of goods, roped down
    k.box("plain", -0.3, 0, -0.2, 0.7, 0.6, 0.6, "#a87a4a");
    k.box("plain", 0.35, 0, -0.15, 0.6, 0.55, 0.65, "#8f6a3e");
    k.box("plain", -0.1, 0.6, -0.2, 0.75, 0.55, 0.55, "#b48a5a");
    k.box("metal", 0.2, 1.15, -0.15, 0.6, 0.45, 0.5, A2);
    k.drum("plain", 0.45, 0, 0.4, 0.26, 0.7, 8, DARKWOOD);
    k.lathe("plain", -0.45, 0, 0.4, [[0.18, 0], [0.26, 0.4], [0.24, 0.5]], 8, STRAW);
    k.ball("gold", -0.1, 1.75, -0.15, 0.28, B, 6, 0.6);
    k.beam("plain", [-0.7, 1.1, 0.12], [0.7, 1.1, 0.12], 0.02, ROPE, 3);
  },
  wash(k) {
    const [w, , h] = PROP_SIZE.wash;
    const a = w / 2;
    for (const x of [-a, a]) k.beam("plain", [x, 0, 0], [x, h + 0.15, 0], 0.05, WOOD, 4);
    k.tube("plain", [[-a, h, 0], [0, h - 0.18, 0], [a, h, 0]], 0.018, ROPE, 3);
    // garments down to under the eye, high enough for anybody to walk under the line
    for (let i = 0; i < 7; i++) {
      const x = -a + 0.3 + (i * (w - 0.6)) / 6;
      const y = h - 0.18 * (1 - Math.abs(x / a) ** 2);
      const long = 0.6 + (i % 3) * 0.2;
      k.quad(i % 2 ? "gold" : "metal", [[x - 0.22, y - long, 0], [x + 0.22, y - long, 0], [x + 0.25, y, 0], [x - 0.25, y, 0]], i % 3 ? A : A2);
    }
  },
  rug(k) {
    const [w, d] = PROP_SIZE.rug;
    k.box("metal", 0, 0, 0, w, 0.03, d, A);
    k.box("gold", 0, 0.005, 0, w * 0.75, 0.03, d * 0.65, B2);
    for (let i = 0; i < 4; i++) k.lathe("plain", -w * 0.3 + i * w * 0.2, 0.03, (i % 2 ? 0.2 : -0.2) * d, [[0.001, 0], [0.1, 0.02], [0.13, 0.14], [0.07, 0.26]], 7, ["#b0623a", COPPER, "#7a5a9a", "#c9a24a"][i]);
  },
  nets(k) {
    const [w] = PROP_SIZE.nets;
    const a = w / 2;
    for (const x of [-a, a]) k.beam("plain", [x, 0, 0], [x, 1.3, 0], 0.05, WOOD, 4);
    const sag = (t: number) => 1.15 - 0.55 * sin(t * Math.PI);
    for (const z of [-0.35, 0.35]) k.tube("plain", Array.from({ length: 7 }, (_, i): V3 => [-a + (i / 6) * w, sag(i / 6), z * sin((i / 6) * Math.PI)]), 0.02, ROPE, 3);
    for (let i = 0; i < 6; i++) {
      const [x0, x1] = [-a + (i / 6) * w, -a + ((i + 1) / 6) * w];
      const [z0, z1] = [0.35 * sin((i / 6) * Math.PI), 0.35 * sin(((i + 1) / 6) * Math.PI)];
      k.quad("metal", [[x0, sag(i / 6), -z0], [x1, sag((i + 1) / 6), -z1], [x1, sag((i + 1) / 6), z1], [x0, sag(i / 6), z0]], i % 2 ? A : A2);
    }
  },
  lamp(k) {
    k.beam("plain", [0, 0, 0], [0, 2.5, 0], 0.05, DARKWOOD, 4);
    k.beam("plain", [0, 2.4, 0], [0.45, 2.4, 0], 0.03, DARKWOOD, 3);
    lamp(k, 0.45, 2.4, 0);
  },
  banner(k) {
    k.beam("plain", [0, 0, 0], [0, 2.8, 0], 0.05, WOOD, 4);
  },
  stage(k) {
    const [w, d, h] = PROP_SIZE.stage;
    const [a, b] = [w / 2, d / 2];
    // the boards on trestles, steps at the front, footlights
    k.box("plain", 0, 0, 0, w, 0.9, d, DARKWOOD);
    k.box("plain", 0, 0.9, 0, w + 0.1, 0.08, d + 0.1, WOOD);
    for (let i = 0; i < 3; i++) k.box("plain", 0, i * 0.3, b + 0.25 + (2 - i) * 0.3, 1.4, 0.3, 0.3, WOOD);
    for (let i = 0; i < 6; i++) k.ball("glow", -a + 0.5 + (i * (w - 1)) / 5, 1.05, b - 0.1, 0.08, "#ffcf6a", 5);
    // the painted backcloth on its frame, held from behind by struts and ropes to pegs
    for (const x of [-a, a]) k.beam("plain", [x, 0.9, -b + 0.2], [x, h, -b + 0.2], 0.07, WOOD, 5);
    k.beam("plain", [-a - 0.1, h, -b + 0.2], [a + 0.1, h, -b + 0.2], 0.07, WOOD, 5);
    k.quad("metal", [[-a + 0.08, 1.0, -b + 0.18], [a - 0.08, 1.0, -b + 0.18], [a - 0.08, h - 0.05, -b + 0.18], [-a + 0.08, h - 0.05, -b + 0.18]], A);
    // its picture: a sun over hills of cloth, on both faces
    for (const z of [-b + 0.16, -b + 0.2]) {
      const f = z > -b + 0.18 ? 1 : -1;
      k.pane("gold", 0, 2.6, z, 0.55, B, 12);
      for (let i = 0; i < 3; i++) {
        const x = -a + 0.8 + i * (w - 1.6) / 2;
        k.tri("gold", f > 0 ? [[x - 1.2, 1.0, z], [x + 1.2, 1.0, z], [x, 1.9 + (i % 2) * 0.4, z]] : [[x + 1.2, 1.0, z], [x - 1.2, 1.0, z], [x, 1.9 + (i % 2) * 0.4, z]], B2);
      }
    }
    for (const x of [-a + 0.3, 0, a - 0.3]) {
      k.beam("plain", [x, h - 0.4, -b + 0.15], [x, 0, -b - 1.3], 0.05, WOOD, 4);
      guy(k, [x, h, -b + 0.15], [x * 1.1, 0.05, -b - 2.0]);
      peg(k, x * 1.1, -b - 2.0);
    }
    // side curtains
    for (const s of [-1, 1]) k.quad("gold", s < 0 ? [[-a, 0.95, -b + 0.2], [-a, 0.95, -b + 1.3], [-a, h, -b + 1.0], [-a, h, -b + 0.2]] : [[a, 0.95, -b + 1.3], [a, 0.95, -b + 0.2], [a, h, -b + 0.2], [a, h, -b + 1.0]], B);
  },
  school(k) {
    const [w, d, h] = PROP_SIZE.school;
    const [a, b] = [w / 2, d / 2];
    for (const [x, z] of [[-a, -b], [a, -b], [a, b], [-a, b]]) k.beam("plain", [x, 0, z], [x, h, z], 0.06, WOOD, 4);
    for (let i = 0; i < 5; i++) {
      const [x0, x1] = [-a - 0.2 + (i * (w + 0.4)) / 5, -a - 0.2 + ((i + 1) * (w + 0.4)) / 5];
      k.quad("gold", [[x0, h, b + 0.2], [x1, h, b + 0.2], [x1, h + 0.5, 0], [x0, h + 0.5, 0]], i % 2 ? B : B2);
      k.quad("gold", [[x0, h + 0.5, 0], [x1, h + 0.5, 0], [x1, h, -b - 0.2], [x0, h, -b - 0.2]], i % 2 ? B2 : B);
    }
    // a board on an easel at the back, rows of low benches facing it, a drum for drum-talk
    // the slate with today's lesson in chalk (audit A28: no blank board)
    signBoard(k, "TWO TUGS MEANS GLAD", 0, 1.4, -b + 0.4, 1.8, 1.0, "#2c3a30", "#e8e4d8", false, true);
    for (const x of [-0.7, 0.7]) k.beam("plain", [x, 0, -b + 0.6], [x * 0.9, 2.0, -b + 0.35], 0.04, WOOD, 3);
    for (let r = 0; r < 3; r++) k.box("plain", 0, 0, -b + 1.5 + r * 0.8, w * 0.7, 0.35, 0.28, WOOD);
    k.drum("plain", a - 0.6, 0, -b + 0.6, 0.3, 0.55, 9, HIDE);
  },
  perch(k) {
    k.beam("plain", [0, 0, 0], [0, 1.3, 0], 0.07, BONE, 4);
    k.beam("plain", [-0.55, 1.3, 0], [0.55, 1.3, 0], 0.06, BONE, 4);
    k.lathe("plain", 0.5, 0, 0.4, [[0.15, 0], [0.24, 0.3], [0.22, 0.35]], 7, STRAW);
  },
};

/** One instanced mesh per shape and part, filled near the eye. */
interface Batch {
  mesh: THREE.InstancedMesh;
  hide: THREE.InstancedBufferAttribute;
  part: Part;
}
interface Shape {
  size: [number, number, number];
  batches: Batch[];
  /** what stands in this shape: its index in ITEMS */
  items: number[];
}
type Item = (TownTent | TownProp) & { shape: number; n: number };

/** The wind of the hide (cloth.ts: blow 0.12), at a point that rides it; its phase as look.ts swayPhase (A37). */
const WIND = /* glsl */ `
  float hideWind(vec2 o, vec2 h, float t, float windT, float wind){
    float w=t*1.1+windT*1.6+h.y*1.7;
    float b=sin(o.x*.16+w)*sin(o.y*.13-w*.7)+.5*sin(o.x*.33-o.y*.29+w*1.9);
    return b*h.x*.12*(.4+wind);
  }`;
function townStuff(s: Shared, name: string, glowAtNight: boolean, far: boolean) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = (o) => {
    Object.assign(o.uniforms, { uTime: s.time, uWind: s.wind, uWindT: s.windT, uNightT: s.night, uNear: { value: NEAR_AT } });
    o.vertexShader = o.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        ${WIND}
        attribute vec2 aHide; uniform float uTime,uWind,uWindT; uniform vec4 uNear;
        ${far ? "attribute vec3 aMid;" : ""}`,
      )
      .replace(
        "#include <begin_vertex>",
        far
          ? `#include <begin_vertex>
            transformed.y+=hideWind(aMid.xz,aHide,uTime,uWindT,uWind);
            // near the eye the whole shapes stand here instead
            if(uNear.w>0.&&distance(aMid,uNear.xyz)<uNear.w) transformed=aMid;`
          : `#include <begin_vertex>
            { vec3 o_=(instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
              transformed.y+=hideWind(o_.xz,aHide,uTime,uWindT,uWind)/max(instanceMatrix[1][1],.01); }`,
      );
    if (glowAtNight)
      o.fragmentShader = o.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uNightT;").replace(
        "#include <lights_fragment_end>",
        `#include <lights_fragment_end>
        // lamps and roosts inside: the cloth glows warm by night, more where it is pale
        reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(1.,.7,.42)*uNightT*.85;`,
      );
  };
  return lit(m, s, `town ${name}`);
}
/** Where the near shapes are drawn (x, y, z, how far): the far mesh folds away inside it. */
const NEAR_AT = new THREE.Vector4(0, 0, 0, 0);

/** The far shape of a tent or a tall yard thing, in its own colours, straight into the city's one mesh. */
class Far {
  pos: number[] = [];
  nor: number[] = [];
  col: number[] = [];
  mid: number[] = [];
  hide: number[] = [];
  private c = new THREE.Color();
  tri(a: V3, b: V3, c: V3, col: string, mid: V3, hide: [number, number]) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    this.c.set(col);
    for (const p of [a, b, c]) {
      this.pos.push(...p);
      this.nor.push(n[0] / l, n[1] / l, n[2] / l);
      this.col.push(this.c.r, this.c.g, this.c.b);
      this.mid.push(...mid);
      this.hide.push(...hide);
    }
  }
  /** a box of walls `wall` high and a roof over it to `h`: a pyramid, a ridge along its depth, or flat */
  add(it: Item, roof: "peak" | "ridge" | "flat" | "none", wall: number, wallCol: string, roofCol: string) {
    const [c, s] = [cos(it.face), sin(it.face)];
    const P = (x: number, y: number, z: number): V3 => [it.x + x * c + z * s, it.y + y, it.z - x * s + z * c];
    const [a, b] = [it.w / 2, it.d / 2];
    const mid = P(0, Math.min(1, it.h / 2), 0);
    const hide: [number, number] = [it.soft, SKINS.findIndex((k) => k.id === it.skin)];
    const lo = [P(-a, 0, b), P(a, 0, b), P(a, 0, -b), P(-a, 0, -b)];
    const hi = [P(-a, wall, b), P(a, wall, b), P(a, wall, -b), P(-a, wall, -b)];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.tri(lo[i], lo[j], hi[j], wallCol, mid, hide);
      this.tri(lo[i], hi[j], hi[i], wallCol, mid, hide);
    }
    if (roof === "peak") {
      const top = P(0, it.h, 0);
      for (let i = 0; i < 4; i++) this.tri(hi[i], hi[(i + 1) % 4], top, roofCol, mid, hide);
    } else if (roof === "ridge") {
      const [r0, r1] = [P(0, it.h, b), P(0, it.h, -b)];
      this.tri(hi[0], hi[1], r0, roofCol, mid, hide);
      this.tri(hi[2], hi[3], r1, roofCol, mid, hide);
      this.tri(hi[1], hi[2], r1, roofCol, mid, hide);
      this.tri(hi[1], r1, r0, roofCol, mid, hide);
      this.tri(hi[3], hi[0], r0, roofCol, mid, hide);
      this.tri(hi[3], r0, r1, roofCol, mid, hide);
    } else if (roof === "flat") {
      this.tri(hi[0], hi[1], hi[2], roofCol, mid, hide);
      this.tri(hi[0], hi[2], hi[3], roofCol, mid, hide);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("aMid", new THREE.Float32BufferAttribute(this.mid, 3));
    g.setAttribute("aHide", new THREE.Float32BufferAttribute(this.hide, 2));
    return g;
  }
}
const FAR_ROOF: Record<TentKind, ["peak" | "ridge" | "flat", number]> = {
  peak: ["peak", 1.0], ridge: ["ridge", 0.75], vault: ["ridge", 1.2], pavilion: ["peak", 2.0], lean: ["flat", 2.1], dome: ["peak", 1.4], tower: ["peak", 2.4], hall: ["ridge", 1.7],
};

/** How far from the eye the whole shapes are drawn. */
export const NEAR = 150;
export const NEAR_SMALL = 90;

export function tentTowns(l: Lane): Drawn {
  const t0 = performance.now();
  const s = l.s as unknown as Shared;
  const group = new THREE.Group();
  const cloth = townStuff(s, "cloth", true, false);
  const wood = townStuff(s, "wood", false, false);
  const items: Item[] = [];
  const shapes: Shape[] = [];
  const make = (draw: (k: Kit) => void, size: [number, number, number], count: number): Shape => {
    const k = new Kit();
    draw(k);
    const g = k.meshes({ plain: wood, metal: cloth, gold: cloth, glow: l.stuff.glow } as never);
    const batches: Batch[] = [];
    for (const o of g.children as THREE.Mesh[]) {
      const part = STUFF[o.userData.stuff as string] ?? "fixed";
      const geo = o.geometry as THREE.BufferGeometry;
      geo.deleteAttribute("win");
      const hide = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, count) * 2), 2);
      geo.setAttribute("aHide", hide);
      const mesh = new THREE.InstancedMesh(geo, part === "glow" ? l.stuff.glow : part === "fixed" ? wood : cloth, Math.max(1, count));
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.castShadow = part !== "glow";
      mesh.receiveShadow = part !== "glow";
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, count) * 3).fill(1), 3);
      group.add(mesh);
      batches.push({ mesh, hide, part });
    }
    return { size, batches, items: [] };
  };
  const all = TOWNS.flatMap((t) => [...t.tents, ...t.props]);
  const count = (kind: string) => all.filter((x) => x.kind === kind).length;
  const tentShape = Object.fromEntries(TENT_KINDS.map((kd) => [kd, shapes.push(make(TENTS_NEAR[kd], SIZE[kd], count(kd))) - 1])) as Record<TentKind, number>;
  const propShape = Object.fromEntries(PROP_KINDS.map((kd) => [kd, shapes.push(make((k) => k.at(0, 0, 0, 0, () => PROPS_NEAR[kd](k), PROP_SCALE[kd]), propSize(kd), count(kd))) - 1])) as Record<PropKind, number>;
  const far = new Far();
  const skinN = new Map(SKINS.map((k, i) => [k.id, i]));
  for (const t of TOWNS) {
    for (const x of t.tents) {
      const it: Item = { ...x, shape: tentShape[x.kind], n: skinN.get(x.skin)! };
      shapes[it.shape].items.push(items.push(it) - 1);
      const [roof, wall] = FAR_ROOF[x.kind];
      far.add(it, roof, Math.min(wall, x.h * 0.7), x.colours[0], x.colours[1]);
    }
    for (const x of t.props) {
      const it: Item = { ...x, shape: propShape[x.kind], n: skinN.get(x.skin)! };
      shapes[it.shape].items.push(items.push(it) - 1);
      // far off only the big yard things show: a stage, a school's awning, a dye frame
      if (x.kind === "stage" || x.kind === "school" || x.kind === "dyeframe") far.add(it, "flat", x.h * 0.8, x.colours[0], x.colours[1]);
    }
  }
  const farStuff = townStuff(s, "far", true, true);
  const farMesh = new THREE.Mesh(far.geometry(), farStuff);
  // far off a tent's shadow is a few pixels: the whole shapes near the eye cast theirs
  farMesh.castShadow = false;
  farMesh.receiveShadow = true;
  group.add(farMesh);

  // A few lights for the night: one at each square of a town.
  for (const t of TOWNS)
    for (const q of t.squares.slice(0, 6)) l.lamps.push({ x: q.x, y: t.skin.y + 2.5, z: q.z, r: Math.max(8, q.r * 1.6), colour: new THREE.Color("#ffb060"), power: 0.35 } as Shine);

  const M = new THREE.Matrix4();
  const Q = new THREE.Quaternion();
  const Y = new THREE.Vector3(0, 1, 0);
  const V = new THREE.Vector3();
  const S = new THREE.Vector3();
  const col = new THREE.Color();
  const white = new THREE.Color("#ffffff");
  const last = new THREE.Vector3(1e9, 0, 0);
  const radius = l.small ? NEAR_SMALL : NEAR;
  const fill = (eye: THREE.Vector3 | null) => {
    for (const sh of shapes) {
      let n = 0;
      if (eye)
        for (const i of sh.items) {
          const it = items[i];
          if ((it.x - eye.x) ** 2 + (it.z - eye.z) ** 2 + (it.y - eye.y) ** 2 > radius * radius) continue;
          Q.setFromAxisAngle(Y, it.face);
          M.compose(V.set(it.x, it.y, it.z), Q, S.set(it.w / sh.size[0], it.h / sh.size[2], it.d / sh.size[1]));
          for (const b of sh.batches) {
            b.mesh.setMatrixAt(n, M);
            b.mesh.setColorAt(n, b.part === "a" ? col.set(it.colours[0]) : b.part === "b" ? col.set(it.colours[1]) : white);
            b.hide.setXY(n, it.soft, it.n);
          }
          n++;
        }
      for (const b of sh.batches) {
        b.mesh.count = n;
        b.mesh.visible = n > 0;
        b.mesh.instanceMatrix.needsUpdate = true;
        if (b.mesh.instanceColor) b.mesh.instanceColor.needsUpdate = true;
        b.hide.needsUpdate = true;
      }
    }
    NEAR_AT.set(eye?.x ?? 0, eye?.y ?? 0, eye?.z ?? 0, eye ? radius : 0);
  };
  fill(null);
  // The eye is the camera the city is drawn with (not the sun's, which draws the shadows): whoever draws a picture
  // gets the whole shapes near it, page or picture script alike.
  farMesh.onBeforeRender = (_r, _s, camera) => {
    if (!(camera as THREE.PerspectiveCamera).isPerspectiveCamera) return;
    const eye = camera.position;
    if (last.distanceToSquared(eye) < 9) return;
    last.copy(eye);
    fill(eye);
  };
  const took = { made: Math.round(performance.now() - t0) };
  return {
    group,
    took,
    tick(_t, _h, eye) {
      // only when the eye has gone some way: a whole town is put down anew then
      if (!eye || last.distanceToSquared(eye) < 9) return;
      last.copy(eye);
      fill(eye);
    },
  };
}
/** For the checks: how many draw calls the towns take near and far, and how many triangles the far mesh holds. */
export const TOWN_COUNTS = () => ({ tents: TOWNS.reduce((a, t) => a + t.tents.length, 0), props: TOWNS.reduce((a, t) => a + t.props.length, 0) });
