/** Leaves by the hundred thousand: tufts of six kinds, set by those who grow trees, drawn as instances. */
import * as THREE from "three";
import { clamp, dice, noise, TAU, type V3 } from "./base";
import { rgb, tone, type Lamps, type RGB } from "./mesh";
import { shade, skin, SWAY } from "./skin";
import { blade, bladeMesh, MID_STRIP, OUTLINE, type Blade } from "./green/blade";

export interface Tuft {
  p: V3;
  /** half its width */
  r: number;
  /** out of the crown it belongs to: the light falls on the whole, not on each leaf */
  n: V3;
  col: RGB;
  form: number;
  seed: number;
  sway: number;
  /** hangs or stands along this, else along n */
  up?: V3;
  /** only near the eye (undergrowth, green/undergrowth.ts): it grows in as one comes within NEAR, and is nothing afar */
  near?: boolean;
}
export const FORMS = 9;
/**
 * A far card is cut to a lens, pointed at both ends, that fits inside its four sides (its side corners are at across
 * 1, along 1/2), and is a little wider and longer than the old card, so that the leaf keeps its size: the lens holds
 * about three quarters of the card.
 */
export const CARD = [1.2, 1.1] as const;
/** 0 broad, 1 weeping, 2 round pads, 3 umbrella fern, 4 feathers, 5 blossom, 6 grass and reeds, 7 orchid, 8 hanging moss */
const shapeOf = (form: number, afar = false, grow = 1) => {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  /** across (in shares of the leaf's widest half), along, outline, hue: afar the card is cut to a leaf (skin.ts) */
  const lf: number[] = [];
  const cut = OUTLINE.lens;
  let nth = 0;
  const leaf = (root: V3, dir: V3, long: number, wide: number, bend: number, twist: number, light = 1, steps = 2) => {
    // From afar every other leaf is there, and broader: a card cut to its leaf's outline, a little wider so that the
    // leaf keeps the card's size; its ends stay pointed where the card is narrower than the outline
    if (afar) {
      if (nth++ % 2) return;
      wide *= (form === 1 || form === 4 || form === 6 ? 1.9 : 1.55) * grow * CARD[0];
      long *= 1.06 * Math.sqrt(grow) * CARD[1];
      steps = 2;
    }
    const l = Math.hypot(...dir) || 1;
    const d = dir.map((x) => x / l) as V3;
    let s: V3 = [d[2], 0, -d[0]];
    const sl = Math.hypot(...s) || 1;
    s = Math.abs(d[1]) > 0.98 ? [Math.cos(twist), 0, Math.sin(twist)] : (s.map((x) => x / sl) as V3);
    const u: V3 = [d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0]];
    const c = Math.cos(twist) * 1;
    const q = Math.sin(twist);
    s = [s[0] * c + u[0] * q, s[1] * c + u[1] * q, s[2] * c + u[2] * q];
    const base = pos.length / 3;
    const at = (t: number): V3 => [
      root[0] + d[0] * long * t,
      root[1] + d[1] * long * t - bend * long * t * t,
      root[2] + d[2] * long * t,
    ];
    const hue = (dice(nth * 3.1 + form * 7.7) - 0.5) * 1.2;
    const put = (p: V3, k: number, x = 0, t = 0) => {
      pos.push(...p);
      nor.push(d[0] * 0.4 - s[2] * 0.1, 0.9 - bend * 0.3, d[2] * 0.4);
      col.push(k);
      lf.push(afar ? x : 0, t, afar ? cut : 0, hue);
    };
    put(at(0), light * 0.62);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const w = (wide / 2) * Math.sin(Math.PI * Math.pow(t, 0.75)) ** 0.8;
      const m = at(t);
      // the side corners are at across 1 (the oval's sums count from there)
      put([m[0] + s[0] * w, m[1] + s[1] * w, m[2] + s[2] * w], light * 0.98, 1, t);
      put([m[0] - s[0] * w, m[1] - s[1] * w, m[2] - s[2] * w], light * 0.84, -1, t);
    }
    put(at(1), light * 1.12, 0, 1);
    idx.push(base, base + 1, base + 2);
    for (let i = 1; i < steps - 1; i++) {
      const a = base + 1 + (i - 1) * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
    const e = base + 1 + (steps - 2) * 2;
    idx.push(e, e + 2, e + 1);
  };
  const D = (i: number, k: number) => dice(form * 1000 + i * 7.3 + k * 1.9);
  if (form === 0)
    for (let i = 0; i < 17; i++) {
      const a = i * 2.4;
      const y = -0.35 + D(i, 1) * 1.15;
      leaf([Math.sin(a) * 0.25, y * 0.4, Math.cos(a) * 0.25], [Math.sin(a), y, Math.cos(a)], 0.62 + D(i, 2) * 0.35, 0.4 + D(i, 3) * 0.12, 0.25, (D(i, 4) - 0.5) * 1.2, 0.8 + D(i, 5) * 0.4);
    }
  if (form === 1)
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4;
      const r = 0.2 + D(i, 1) * 0.7;
      leaf([Math.sin(a) * r, 0.35 - r * 0.3, Math.cos(a) * r], [Math.sin(a) * 0.35, -1, Math.cos(a) * 0.35], 1 + D(i, 2) * 1.1, 0.2, -0.08, a, 0.75 + D(i, 5) * 0.45, 3);
    }
  if (form === 2)
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4;
      const r = Math.sqrt(i / 13) * 0.85;
      leaf([Math.sin(a) * r - 0.2, 0.25 - r * r * 0.4 + D(i, 1) * 0.2, Math.cos(a) * r], [Math.sin(a + 1), 0.18, Math.cos(a + 1)], 0.55, 0.62, 0.15, (D(i, 4) - 0.5) * 0.5, 0.78 + D(i, 5) * 0.45, 3);
    }
  if (form === 3)
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * TAU;
      leaf([0, 0.1, 0], [Math.sin(a), 0.55 + D(i, 1) * 0.25, Math.cos(a)], 1.25, 0.34, 0.62, 0, 0.8 + D(i, 5) * 0.4, 4);
    }
  if (form === 4)
    for (let i = 0; i < 15; i++) {
      const a = i * 2.4;
      const y = 0.1 + D(i, 1) * 1.2;
      leaf([0, 0, 0], [Math.sin(a), y, Math.cos(a)], 0.9 + D(i, 2) * 0.4, 0.17, 0.3, a, 0.8 + D(i, 5) * 0.5, 3);
    }
  if (form === 5)
    for (let i = 0; i < 18; i++) {
      const a = i * 2.4;
      const y = -0.2 + D(i, 1) * 1.1;
      leaf([Math.sin(a) * 0.4, y * 0.6, Math.cos(a) * 0.4], [Math.sin(a * 1.7), y, Math.cos(a * 1.7)], 0.34 + D(i, 2) * 0.2, 0.34, 0.1, D(i, 4) * 2, 0.85 + D(i, 5) * 0.4);
    }
  if (form === 6)
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4;
      const r = Math.sqrt(i / 12) * 0.5;
      leaf([Math.sin(a) * r, 0, Math.cos(a) * r], [Math.sin(a) * 0.35, 1, Math.cos(a) * 0.35], 0.8 + D(i, 2) * 0.7, 0.1, 0.12, a, 0.75 + D(i, 5) * 0.5, 3);
    }
  // only ever near the eye: a sketch, for completeness
  if (form === 7) for (let i = 0; i < 6; i++) leaf([0.3 + i * 0.12, 0.6, 0], [Math.sin(i * 2.1), Math.cos(i * 2.1), 0.3], 0.3, 0.2, 0.05, 1.57);
  if (form === 8) for (let i = 0; i < 8; i++) leaf([Math.sin(i * 2.4) * 0.3, 0, Math.cos(i * 2.4) * 0.3], [0.1, -1, 0.1], 1, 0.3, 0, i);
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Float32Array(col), leaf: new Float32Array(lf), idx: new Uint16Array(idx) };
};
/** Within this distance of the eye a tuft is drawn with its near leaves (green/blade.ts), beyond it as before. */
export const NEAR = 42;
/** Within this distance (and beyond NEAR) a tuft is drawn in its leaves cut to their outlines, in three rows. */
export const MID = 110;
/** The mid meshes are filled this far beyond MID, and filled again when the eye has moved so far. */
export const MID_MARGIN = 16;
/** The far tufts' cells, across and up. */
export const CELL = [360, 420] as const;
/** The near meshes are filled for a ball NEAR + REFILL round the eye, and filled again when it has moved this far. */
export const REFILL = 8;
/**
 * A near leaf whose middle is nearer the eye than BACK[1] draws back into it, and is gone at BACK[0]; a long one also
 * draws back so far that it reaches no more than BACK[2] times its distance from its middle (about 48 degrees).
 */
export const BACK = [2.6, 5.5, 0.45] as const;
/** How much of its size a near leaf keeps, its middle `d` from the eye, reaching `reach` (the same sum as the skin's). */
export const drawBack = (d: number, reach: number) => {
  const t = clamp((d - BACK[0]) / (BACK[1] - BACK[0]));
  return t * t * (3 - 2 * t) * Math.min(1, (BACK[2] * d) / Math.max(reach, 0.01));
};
/** How many plants each form stands for near the eye: a broad tuft is a drip-tip leaf or a fig, a pad round or a heart. */
export const VARIANTS = [2, 1, 2, 1, 1, 1, 1, 1, 1] as const;
export const variantOf = (t: { form: number; seed: number }) => (VARIANTS[t.form] > 1 && dice(t.seed * 3.7 + 0.5) < 0.42 ? 1 : 0);
/**
 * The near leaves of a form: the same places, ways and sizes as the old flat ones (so a tuft keeps its outline when the
 * eye comes close), each now a bent leaf of its own plant.
 */
export const nearShape = (form: number, variant = 0, mid = false) => {
  const m = bladeMesh();
  const D = (i: number, k: number) => dice(form * 1000 + i * 7.3 + k * 1.9);
  const hue = (i: number) => (D(i, 6) - 0.5) * 1.4;
  const size = (i: number) => 0.88 + D(i, 7) * 0.24;
  // a little farther off the same leaves with three rows, flat across, in a wider strip
  const put = (b: Blade) => blade(m, mid ? { ...b, rows: Math.min(b.rows ?? 5, 3), cols: 1, cup: 0 } : b, mid ? MID_STRIP : undefined);
  if (form === 0)
    for (let i = 0; i < 17; i++) {
      const a = i * 2.4;
      const y = -0.35 + D(i, 1) * 1.15;
      const k = size(i);
      const lobed = variant === 1;
      put({
        root: [Math.sin(a) * 0.25, y * 0.4, Math.cos(a) * 0.25],
        dir: [Math.sin(a), y, Math.cos(a)],
        long: (0.62 + D(i, 2) * 0.35) * k,
        wide: (0.4 + D(i, 3) * 0.12) * k * (lobed ? 1.3 : 1.12),
        bend: 0.25,
        twist: (D(i, 4) - 0.5) * 1.2,
        light: 0.8 + D(i, 5) * 0.4,
        outline: lobed ? "lobed" : "drip",
        cup: lobed ? 0.1 : 0.2,
        hue: hue(i),
      });
    }
  if (form === 1 && !mid)
    // weeping: up close each long fall is a hanging twig with narrow leaves along it, not one great blade
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4;
      const r = 0.2 + D(i, 1) * 0.7;
      const root: V3 = [Math.sin(a) * r, 0.35 - r * 0.3, Math.cos(a) * r];
      const long = (1 + D(i, 2) * 1.1) * size(i);
      const dir: V3 = [Math.sin(a) * 0.35, -1, Math.cos(a) * 0.35];
      const l = Math.hypot(...dir);
      put({ root, dir, long, wide: 0.045, bend: -0.04, twist: a, light: 0.5, outline: "lance", cup: 0, hue: -0.9, rows: 8, cols: 1 });
      const many = 5 + Math.floor(D(i, 3) * 3);
      for (let k = 0; k < many; k++) {
        const t = (k + 0.6) / (many + 0.2);
        const side = k % 2 ? 1 : -1;
        const at: V3 = [root[0] + (dir[0] / l) * long * t, root[1] + (dir[1] / l) * long * t, root[2] + (dir[2] / l) * long * t];
        const b = a + side * 1.3;
        put({
          root: at,
          dir: [Math.sin(b) * 0.9 + dir[0] * 0.6, -0.55, Math.cos(b) * 0.9 + dir[2] * 0.6],
          long: (0.28 + D(i * 9 + k, 4) * 0.12) * (1.15 - t * 0.4),
          wide: 0.075,
          bend: 0.18,
          twist: b,
          light: 0.75 + D(i * 9 + k, 5) * 0.45,
          outline: "lance",
          cup: 0.2,
          hue: hue(i * 9 + k),
          rows: 8,
          cols: 1,
        });
      }
    }
  if (form === 1 && mid)
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4;
      const r = 0.2 + D(i, 1) * 0.7;
      put({
        root: [Math.sin(a) * r, 0.35 - r * 0.3, Math.cos(a) * r],
        dir: [Math.sin(a) * 0.35, -1, Math.cos(a) * 0.35],
        long: (1 + D(i, 2) * 1.1) * size(i),
        wide: 0.24,
        bend: -0.08,
        twist: a,
        light: 0.75 + D(i, 5) * 0.45,
        outline: "lance",
        cup: 0.22,
        hue: hue(i),
        rows: 8,
        cols: 2,
      });
    }
  if (form === 2)
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4;
      const r = Math.sqrt(i / 13) * 0.85;
      const k = size(i);
      put({
        root: [Math.sin(a) * r - 0.2, 0.25 - r * r * 0.4 + D(i, 1) * 0.2, Math.cos(a) * r],
        dir: [Math.sin(a + 1), 0.18, Math.cos(a + 1)],
        long: 0.55 * k * (variant ? 1.12 : 1),
        wide: 0.62 * k * (variant ? 0.95 : 1.05),
        bend: 0.15,
        twist: (D(i, 4) - 0.5) * 0.5,
        light: 0.78 + D(i, 5) * 0.45,
        outline: variant ? "heart" : "round",
        cup: variant ? 0.12 : 0.16,
        hue: hue(i),
        rows: 6,
        cols: 4,
      });
    }
  if (form === 3)
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * TAU;
      put({
        root: [0, 0.1, 0],
        dir: [Math.sin(a), 0.55 + D(i, 1) * 0.25, Math.cos(a)],
        long: 1.25 * size(i),
        wide: 0.52,
        bend: 0.62,
        twist: 0,
        light: 0.8 + D(i, 5) * 0.4,
        outline: "frond",
        // the leaflets droop from the stalk
        cup: -0.3,
        hue: hue(i),
        rows: 8,
        cols: 2,
      });
    }
  if (form === 4)
    for (let i = 0; i < 15; i++) {
      const a = i * 2.4;
      const y = 0.1 + D(i, 1) * 1.2;
      put({
        root: [0, 0, 0],
        dir: [Math.sin(a), y, Math.cos(a)],
        long: (0.9 + D(i, 2) * 0.4) * size(i),
        wide: 0.36,
        bend: 0.3,
        twist: a,
        light: 0.8 + D(i, 5) * 0.5,
        outline: "feather",
        cup: -0.12,
        hue: hue(i),
        rows: 6,
        cols: 2,
      });
    }
  if (form === 5)
    for (let i = 0; i < 18; i++) {
      const a = i * 2.4;
      const y = -0.2 + D(i, 1) * 1.1;
      put({
        root: [Math.sin(a) * 0.4, y * 0.6, Math.cos(a) * 0.4],
        dir: [Math.sin(a * 1.7), y, Math.cos(a * 1.7)],
        long: (0.34 + D(i, 2) * 0.2) * size(i),
        wide: 0.36,
        bend: 0.1,
        twist: D(i, 4) * 2,
        light: 0.85 + D(i, 5) * 0.4,
        outline: "petal",
        cup: 0.32,
        hue: hue(i),
        rows: 5,
        cols: 2,
      });
    }
  if (form === 6)
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4;
      const r = Math.sqrt(i / 12) * 0.5;
      put({
        root: [Math.sin(a) * r, 0, Math.cos(a) * r],
        dir: [Math.sin(a) * 0.35, 1, Math.cos(a) * 0.35],
        long: (0.8 + D(i, 2) * 0.7) * size(i),
        wide: 0.12,
        bend: 0.12 + D(i, 3) * 0.2,
        twist: a,
        light: 0.75 + D(i, 5) * 0.5,
        outline: "blade",
        cup: 0.3,
        fold: true,
        hue: hue(i),
        rows: 5,
        cols: 2,
      });
    }
  if (form === 7) {
    // an orchid's spray: an arching stalk, and flowers along it, each of five petals round a broad lip
    put({ root: [0, 0, 0], dir: [0.75, 0.7, 0], long: 1.25, wide: 0.05, bend: 0.32, twist: 1.57, light: 0.7, outline: "lance", cup: 0, hue: -1, rows: 8, cols: 2 });
    const many = 3 + Math.floor(D(0, 9) * 3);
    for (let k = 0; k < many; k++) {
      const t = (k + 1) / (many + 0.4);
      const c: V3 = [0.9 * t + 0.05, 0.85 * t - 0.42 * t * t + 0.05, (D(k, 8) - 0.5) * 0.12];
      const big = 0.8 + D(k, 10) * 0.25;
      for (let i = 0; i < 5; i++) {
        const a = 0.2 + (i / 5) * TAU;
        put({ root: c, dir: [Math.cos(a), Math.sin(a), 0.12], long: 0.3 * big, wide: i % 2 ? 0.17 * big : 0.13 * big, bend: 0.06, twist: 1.57, light: 1, outline: "petal", cup: 0.18, hue: (D(k * 5 + i, 11) - 0.5) * 0.6, rows: 5, cols: 2 });
      }
      put({ root: c, dir: [0.05, -1, 0.45], long: 0.26 * big, wide: 0.3 * big, bend: -0.1, twist: 1.57, light: 0.8, outline: "heart", cup: 0.35, hue: 0.9, rows: 6, cols: 4 });
    }
  }
  if (form === 8)
    // hanging moss: a beard of strands from a branch, each tuft of a few fringes of many lengths
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const r = Math.sqrt((i + 0.5) / 9) * 0.45;
      put({
        root: [Math.sin(a) * r, 0, Math.cos(a) * r],
        dir: [Math.sin(a) * 0.12, -1, Math.cos(a) * 0.12],
        long: (0.8 + D(i, 2) * 0.8) * size(i),
        wide: 0.5,
        bend: 0,
        twist: a,
        light: 0.8 + D(i, 5) * 0.4,
        outline: "beard",
        cup: -0.15,
        hue: hue(i),
        rows: 5,
        cols: 2,
      });
    }
  return {
    pos: new Float32Array(m.pos),
    nor: new Float32Array(m.nor),
    col: new Float32Array(m.shine),
    leaf: new Float32Array(m.leaf),
    root: new Float32Array(m.root),
    idx: new Uint16Array(m.idx),
  };
};
const HEAD = /* glsl */ `
attribute float shine;
attribute vec4 iAt;
attribute vec4 iTurn;
attribute vec4 iCol;
attribute vec4 iGlow;
${SWAY.includes("swayed") ? "" : ""}
vec3 turned(vec3 v, vec4 q) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
`;
/**
 * Where each point of a tuft goes. `as` says which set of tufts is drawn: "far" the old flat shapes, beyond MID; "mid"
 * the leaves cut to their outlines in three rows, from NEAR to MID; "near" the full near leaves, within NEAR; "all"
 * everything in the far shapes (shadow, water). Each tuft is in exactly one of the three.
 */
export const PLACE = (normals: boolean, as: "far" | "mid" | "near" | "all" = "all") => /* glsl */ `
  float sw = iCol.a;
  vec3 lp = turned(position, iTurn) * iAt.w;
  ${
    as === "near"
      ? `// a leaf right at the eye draws back into its middle: none ever fills the picture
  vec3 lm = turned(leafMid.xyz, iTurn) * iAt.w;
  float dm = distance(iAt.xyz + lm, cameraPosition);
  lp = lm + (lp - lm) * smoothstep(${BACK[0].toFixed(1)}, ${BACK[1].toFixed(1)}, dm) * min(1., ${BACK[2].toFixed(2)} * dm / max(leafMid.w * iAt.w, .01));`
      : ""
  }
  ${as === "near" ? `// undergrowth grows in as the eye comes near, and is nothing beyond NEAR
  if (iN.w > .5) lp *= smoothstep(${NEAR.toFixed(1)}, ${(NEAR - 10).toFixed(1)}, distance(iAt.xyz, cameraPosition));` : ""}
  transformed = swayed(iAt.xyz, sw * 1.6) + lp;
  transformed += lp.yzx * sin(time * 2.3 + iAt.x * 3. + position.x * 5.) * .035 * wind * sw;
  ${as === "far" ? `if (distance(iAt.xyz, cameraPosition) < ${MID.toFixed(1)}) transformed = iAt.xyz;` : ""}
  ${as === "mid" ? `if (distance(iAt.xyz, cameraPosition) < ${NEAR.toFixed(1)} || distance(iAt.xyz, cameraPosition) >= ${MID.toFixed(1)}) transformed = iAt.xyz;` : ""}
  ${as === "near" ? `if (distance(iAt.xyz, cameraPosition) >= ${NEAR.toFixed(1)}) transformed = iAt.xyz;` : ""}
  ${as !== "all" ? "vLeaf = leaf;" : ""}
  ${
    normals
      ? `vTint = iCol.rgb * sqrt(clamp(shine, 0., 1.4));
  vKind = 4.;
  vGlow = iGlow;
  // one number per tuft, for thinning whole tufts near the eye (skin.ts)
  vTag = fract(sin(dot(iAt.xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  // the light falls on the whole crown, not on each leaf; a near leaf shows its own bend more
  worldN = normalize(mix(turned(normal, iTurn), iTurnN(), ${as === "near" ? ".3" : ".62"}));`
      : ""
  }
`;
/** What each layer's shader is given: every one that writes vLeaf declares the leaf coordinates. */
export const HEADS = {
  far: `${HEAD}\nattribute vec3 iN;\nattribute vec4 leaf;\nvec3 iTurnN() { return iN; }`,
  mid: `${HEAD}\nattribute vec4 iN;\nattribute vec4 leaf;\nvec3 iTurnN() { return iN.xyz; }`,
  near: `${HEAD}\nattribute vec4 iN;\nattribute vec4 leaf;\nattribute vec4 leafMid;\nvec3 iTurnN() { return iN.xyz; }`,
};
export class Leaves {
  tufts: Tuft[] = [];
  readonly group = new THREE.Group();
  /** the same leaves, upside down under the water */
  readonly mirror: THREE.Mesh[] = [];
  private mat = skin({
    leaf: true,
    side: THREE.DoubleSide,
    head: HEADS.far,
    vertex: PLACE(true, "far"),
    // cut to its outline, but lit as one crown: no sides of its own
    near: "cut",
  });
  private midMat = skin({
    leaf: true,
    near: true,
    side: THREE.DoubleSide,
    head: HEADS.mid,
    vertex: PLACE(true, "mid"),
  });
  private nearMat = skin({
    leaf: true,
    near: true,
    side: THREE.DoubleSide,
    head: HEADS.near,
    vertex: PLACE(true, "near"),
  });
  /** the near and mid leaves: one mesh for each kind of plant in each, filled with the tufts round the eye (see) */
  readonly near = new THREE.Group();
  private nearLayer = new Layer(this.near, this.nearMat, (f, v) => nearShape(f, v), 48, NEAR, () => Leaves.margin, true);
  private midLayer = new Layer(this.near, this.midMat, (f) => nearShape(f, 0, true), 110, MID, () => MID_MARGIN, false);
  private below = skin({ leaf: true, mirror: true, side: THREE.DoubleSide, head: `${HEAD}\nattribute vec3 iN;\nvec3 iTurnN() { return iN; }`, vertex: PLACE(true) });
  private dark = shade({ head: HEAD, vertex: PLACE(false) });
  /**
   * One small mesh for each of the leaves' programs (far cells with their shadow, mid, near, the mirror), so that the
   * card can compile them while the city is still being grown (world.ts warm, lens.ts warmUp).
   */
  warmers(geo: THREE.BufferGeometry) {
    const out: THREE.Mesh[] = [];
    const far = new THREE.Mesh(geo, this.mat);
    far.customDepthMaterial = this.dark;
    far.castShadow = far.receiveShadow = true;
    out.push(far);
    for (const m of [this.midMat, this.nearMat]) {
      const x = new THREE.Mesh(geo, m);
      x.receiveShadow = true;
      out.push(x);
    }
    const w = new THREE.Mesh(geo, this.below);
    w.scale.y = -1;
    out.push(w);
    return out;
  }
  put(t: Tuft) {
    this.tufts.push(t);
  }
  /** A round mass of leaves, thick at its skin and thin within. */
  puff(m: V3, r: number, n: number, col: RGB, form: number, seed: number, o: { squash?: number; size?: number; low?: number; sway?: number; second?: RGB } = {}) {
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996 + seed;
      const y = 1 - ((i + 0.5) / n) * (1 + (o.low ?? 0.55));
      const q = Math.sqrt(Math.max(0, 1 - y * y));
      // Never a ball: lobes and bays of its own, and a ragged edge.
      const lobe = noise(Math.sin(a) * q * 1.4 + seed * 0.37, y * 1.4 + 3.1, Math.cos(a) * q * 1.4 - seed * 0.21);
      const k = 0.74 + dice(seed + i * 1.3) * 0.34 + lobe * 0.62 + noise(Math.sin(a) * q * 3 + seed, y * 3, Math.cos(a) * q * 3) * 0.12;
      const d: V3 = [Math.sin(a) * q, y, Math.cos(a) * q];
      const light = 0.42 + 0.58 * clamp(y * 0.62 + 0.55) + (dice(seed * 3 + i) - 0.5) * 0.24;
      const c = o.second && dice(seed + i * 2.7) < 0.24 ? o.second : col;
      this.put({
        ...{ p: [m[0] + d[0] * r * k, m[1] + d[1] * r * k * (o.squash ?? 0.7), m[2] + d[2] * r * k], n: d },
        ...{ r: (o.size ?? 4.2) * (0.75 + dice(seed + i * 4.1) * 0.55), col: tone(c, light), form, seed: seed + i },
        sway: o.sway ?? 0.35,
      });
    }
  }
  build(lamps: Lamps) {
    const cells = new Map<number, Tuft[]>();
    for (const t of this.tufts) {
      if (t.near) continue;
      // big cells: the frame is bound by draw calls (lead, 27 Dec), and each form of each cell is one
      const k = cellKey(t.form, Math.round(t.p[0] / CELL[0]), Math.round(t.p[1] / CELL[1]), Math.round(t.p[2] / CELL[0]));
      const c = cells.get(k);
      if (c) c.push(t);
      else cells.set(k, [t]);
    }
    // within MID the mid and near layers draw a tuft; the cells draw the flat shapes beyond, full or thinned
    const shapes = Array.from({ length: FORMS }, (_, i) => shapeOf(i, true));
    const thin = Array.from({ length: FORMS }, (_, i) => shapeOf(i, true));
    // Right across the valley half the tufts are drawn, each a little bigger: the crown keeps its body.
    const thinner = Array.from({ length: FORMS }, (_, i) => shapeOf(i, true, 1.45));
    const d = new THREE.Vector3();
    for (const [key, list] of cells) {
      const form = formOf(key);
      const s = shapes[form];
      // Shuffled, so that drawing fewer of them thins the crown evenly.
      // (each tuft's place in the shuffle worked out once: a dice in the comparison cost 1.7 s of the start)
      const keyed = list.map((t) => ({ k: dice(t.seed * 1.7), t }));
      keyed.sort((a, b) => a.k - b.k);
      for (let i = 0; i < keyed.length; i++) list[i] = keyed[i].t;
      const n = list.length;
      const at = new Float32Array(n * 4);
      const turn = new Float32Array(n * 4);
      const nn = new Int8Array(n * 4);
      const col = new Uint8Array(n * 4);
      const glow = new Uint8Array(n * 4);
      const box = new THREE.Box3();
      list.forEach((t, i) => {
        packed(t, lamps, at, turn, nn, col, glow, i * 4);
        nn[i * 4 + 3] = 0;
        box.expandByPoint(d.set(t.p[0], t.p[1], t.p[2]));
      });
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(s.pos, 3));
      g.setAttribute("normal", new THREE.BufferAttribute(s.nor, 3));
      g.setAttribute("shine", new THREE.BufferAttribute(s.col, 1));
      g.setAttribute("leaf", new THREE.BufferAttribute(s.leaf, 4));
      g.setIndex(new THREE.BufferAttribute(s.idx, 1));
      g.setAttribute("iAt", new THREE.InstancedBufferAttribute(at, 4));
      g.setAttribute("iTurn", new THREE.InstancedBufferAttribute(turn, 4));
      g.setAttribute("iN", new THREE.InstancedBufferAttribute(nn, 4, true));
      g.setAttribute("iCol", new THREE.InstancedBufferAttribute(col, 4, true));
      g.setAttribute("iGlow", new THREE.InstancedBufferAttribute(glow, 4, true));
      g.instanceCount = n;
      g.boundingSphere = box.expandByScalar(10).getBoundingSphere(new THREE.Sphere());
      const m = new THREE.Mesh(g, this.mat);
      m.customDepthMaterial = this.dark;
      m.castShadow = m.receiveShadow = true;
      const z = thin[form];
      const h = new THREE.InstancedBufferGeometry();
      h.setAttribute("position", new THREE.BufferAttribute(z.pos, 3));
      h.setAttribute("normal", new THREE.BufferAttribute(z.nor, 3));
      h.setAttribute("shine", new THREE.BufferAttribute(z.col, 1));
      h.setAttribute("leaf", new THREE.BufferAttribute(z.leaf, 4));
      h.setIndex(new THREE.BufferAttribute(z.idx, 1));
      for (const k of ["iAt", "iTurn", "iN", "iCol", "iGlow"]) h.setAttribute(k, g.getAttribute(k));
      h.instanceCount = n;
      h.boundingSphere = g.boundingSphere;
      const y = thinner[form];
      const o = new THREE.InstancedBufferGeometry();
      o.setAttribute("position", new THREE.BufferAttribute(y.pos, 3));
      o.setAttribute("normal", new THREE.BufferAttribute(y.nor, 3));
      o.setAttribute("shine", new THREE.BufferAttribute(y.col, 1));
      o.setAttribute("leaf", new THREE.BufferAttribute(y.leaf, 4));
      o.setIndex(new THREE.BufferAttribute(y.idx, 1));
      for (const k of ["iAt", "iTurn", "iN", "iCol", "iGlow"]) o.setAttribute(k, g.getAttribute(k));
      o.instanceCount = Math.ceil(n * 0.5);
      o.boundingSphere = g.boundingSphere;
      Object.assign(m.userData, { near: g, far: h, farther: o });
      this.group.add(m);
      if (g.boundingSphere.center.y - g.boundingSphere.radius < 40) {
        const w = new THREE.Mesh(h, this.below);
        w.scale.y = -1;
        w.userData.of = g.boundingSphere;
        this.mirror.push(w);
      }
    }
    this.addNear(this.tufts, lamps);
    this.midLayer.add(this.tufts.filter((t) => !t.near), lamps);
    this.tufts = [];
    return this.group;
  }
  /** Undergrowth and every tuft for the near leaves (Layer): one mesh for each kind of plant, filled round the eye. */
  addNear(tufts: readonly Tuft[], lamps: Lamps) {
    this.nearLayer.add(tufts, lamps);
  }
  /** How far beyond NEAR the near meshes are filled: the eye may move this far before they are filled again. */
  static margin = REFILL;
  /** For the checks only: fill the layers this far beyond their radius instead of their margin. */
  static pad: number | null = null;
  /** The near and mid leaves round the eye. Gives how many of their meshes are drawn. */
  see(eye: THREE.Vector3) {
    return this.nearLayer.see(eye) + this.midLayer.see(eye);
  }
  /** Where each drawn near tuft is, for the checks. */
  nearAt() {
    return this.nearLayer.at();
  }
  /** Where each drawn mid tuft is, for the checks. */
  midAt() {
    return this.midLayer.at();
  }
}
/**
 * What one tuft gives each instance buffer; its turn, its lamps' light and its colour are worked out once for all layers.
 * They are kept in two shared stores, and the tuft keeps its place in them (`pk`): a small array for each of 330 thousand
 * tufts cost more than half a second of the start, and a map of them a second.
 */
type Packed = Tuft & { pk?: number };
/** the turns, four floats a tuft; and light (4) and colour with sway (4), eight bytes a tuft */
let TURNS = new Float32Array(4 * 65536);
let BYTES = new Uint8Array(8 * 65536);
let stored = 0;
/**
 * A cell's key as a number (a string made for each of 330 thousand tufts, three times, was most of the leaves' start):
 * the form above, then three places, each within 512 cells either side of the middle.
 */
const cellKey = (form: number, x: number, y: number, z: number) => ((form * 1024 + x + 512) * 1024 + y + 512) * 1024 + z + 512;
const formOf = (key: number) => Math.floor(key / 1024 ** 3);
const [mq, mspin, mY, md] = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Vector3(0, 1, 0), new THREE.Vector3()];
const packed = (t: Packed, lamps: Lamps, at: Float32Array, turn: Float32Array, nn: Int8Array, col: Uint8Array, glow: Uint8Array, o: number) => {
  let m = t.pk;
  if (m === undefined) {
    if (stored * 4 >= TURNS.length) {
      const [a, b] = [new Float32Array(TURNS.length * 2), new Uint8Array(BYTES.length * 2)];
      a.set(TURNS);
      b.set(BYTES);
      [TURNS, BYTES] = [a, b];
    }
    m = t.pk = stored++;
    const u = t.up ?? ([t.n[0], t.n[1] + 0.35, t.n[2]] as V3);
    md.set(u[0], u[1], u[2]).normalize();
    mq.setFromUnitVectors(mY, md).multiply(mspin.setFromAxisAngle(mY, t.seed * 2.1));
    TURNS[m * 4] = mq.x;
    TURNS[m * 4 + 1] = mq.y;
    TURNS[m * 4 + 2] = mq.z;
    TURNS[m * 4 + 3] = mq.w;
    lamps.at(t.p[0], t.p[1], t.p[2], t.n[0], t.n[1], t.n[2], BYTES, m * 8);
    for (let k = 0; k < 3; k++) BYTES[m * 8 + 4 + k] = Math.min(255, Math.sqrt(t.col[k]) * 255);
    BYTES[m * 8 + 7] = Math.min(255, t.sway * 255);
  }
  const q = m * 4;
  const b = m * 8;
  at[o] = t.p[0];
  at[o + 1] = t.p[1];
  at[o + 2] = t.p[2];
  at[o + 3] = t.r;
  turn[o] = TURNS[q];
  turn[o + 1] = TURNS[q + 1];
  turn[o + 2] = TURNS[q + 2];
  turn[o + 3] = TURNS[q + 3];
  nn[o] = t.n[0] * 127;
  nn[o + 1] = t.n[1] * 127;
  nn[o + 2] = t.n[2] * 127;
  nn[o + 3] = t.near ? 127 : 0;
  col[o] = BYTES[b + 4];
  col[o + 1] = BYTES[b + 5];
  col[o + 2] = BYTES[b + 6];
  col[o + 3] = BYTES[b + 7];
  glow[o] = BYTES[b];
  glow[o + 1] = BYTES[b + 1];
  glow[o + 2] = BYTES[b + 2];
  glow[o + 3] = BYTES[b + 3];
};
/**
 * Tufts kept by plant and small cell as data; one mesh for each kind of plant is filled from the cells round the eye,
 * as far as `radius` and a margin beyond, and filled again when the eye has moved as far as the margin. So a layer
 * costs one draw call for each kind of plant, wherever one is.
 */
class Layer {
  private plants = new Map<string, Plant>();
  private dirty = true;
  private filledAt = new THREE.Vector3(1e9, 0, 0);
  constructor(
    private group: THREE.Group,
    private mat: THREE.Material,
    private shapeOf: (form: number, variant: number) => ReturnType<typeof nearShape>,
    private cell: number,
    private radius: number,
    private margin: () => number,
    private variants: boolean,
  ) {}
  /**
   * Sorts the tufts into cells; a cell's buffers are packed only when the eye first comes near it (fill), as most never
   * are: packing all of them was a second of the start.
   */
  add(tufts: readonly Tuft[], lamps: Lamps) {
    const cells = new Map<number, Tuft[]>();
    const C = this.cell;
    for (const t of tufts) {
      const k = cellKey(t.form * 2 + (this.variants ? variantOf(t) : 0), Math.round(t.p[0] / C), Math.round(t.p[1] / C), Math.round(t.p[2] / C));
      const c = cells.get(k);
      if (c) c.push(t);
      else cells.set(k, [t]);
    }
    for (const [key, list] of cells) {
      const fv = formOf(key);
      const plant = this.plant(fv >> 1, fv & 1);
      // the same sphere as Box3.expandByPoint and getBoundingSphere give
      let [x0, y0, z0, x1, y1, z1] = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      let reach = 0;
      for (const t of list) {
        const [x, y, z] = t.p;
        if (x < x0) x0 = x;
        if (y < y0) y0 = y;
        if (z < z0) z0 = z;
        if (x > x1) x1 = x;
        if (y > y1) y1 = y;
        if (z > z1) z1 = z;
        reach = Math.max(reach, t.r * 2.6);
      }
      const sphere = new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1)).getBoundingSphere(new THREE.Sphere());
      plant.cells.push({ c: sphere.center, r: sphere.radius, reach, n: list.length, list, lamps });
    }
    this.dirty = true;
  }
  /** A cell's buffers, packed the first time they are needed. */
  private static packed(c: NearCell) {
    if (!c.list) return c as Required<NearCell>;
    const n = c.n;
    const [at, turn, nn, col, glow] = [new Float32Array(n * 4), new Float32Array(n * 4), new Int8Array(n * 4), new Uint8Array(n * 4), new Uint8Array(n * 4)];
    c.list.forEach((t, i) => packed(t, c.lamps!, at, turn, nn, col, glow, i * 4));
    Object.assign(c, { at, turn, nn, col, glow, list: undefined, lamps: undefined });
    return c as Required<NearCell>;
  }
  private plant(form: number, variant: number) {
    const key = `${form}/${variant}`;
    let p = this.plants.get(key);
    if (p) return p;
    const s = this.shapeOf(form, variant);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(s.pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(s.nor, 3));
    g.setAttribute("shine", new THREE.BufferAttribute(s.col, 1));
    g.setAttribute("leaf", new THREE.BufferAttribute(s.leaf, 4));
    g.setAttribute("leafMid", new THREE.BufferAttribute(s.root, 4));
    g.setIndex(new THREE.BufferAttribute(s.idx, 1));
    g.instanceCount = 0;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1);
    const m = new THREE.Mesh(g, this.mat);
    // their shadow is the far tufts' (those cast for every tuft): these only take light
    m.receiveShadow = true;
    m.visible = false;
    this.group.add(m);
    p = { mesh: m, cells: [], room: 0 };
    this.plants.set(key, p);
    return p;
  }
  /** Fills each plant's mesh with the tufts of the cells round `eye`, growing its buffers when they are too small. */
  private fill(eye: THREE.Vector3) {
    const R = this.radius + (Leaves.pad ?? this.margin());
    for (const p of this.plants.values()) {
      const near = p.cells.filter((c) => eye.distanceTo(c.c) - c.r < R);
      const n = near.reduce((a, c) => a + c.n, 0);
      const g = p.mesh.geometry as THREE.InstancedBufferGeometry;
      if (n > p.room) {
        p.room = Math.max(256, Math.ceil(n * 1.5));
        g.setAttribute("iAt", new THREE.InstancedBufferAttribute(new Float32Array(p.room * 4), 4));
        g.setAttribute("iTurn", new THREE.InstancedBufferAttribute(new Float32Array(p.room * 4), 4));
        g.setAttribute("iN", new THREE.InstancedBufferAttribute(new Int8Array(p.room * 4), 4, true));
        g.setAttribute("iCol", new THREE.InstancedBufferAttribute(new Uint8Array(p.room * 4), 4, true));
        g.setAttribute("iGlow", new THREE.InstancedBufferAttribute(new Uint8Array(p.room * 4), 4, true));
        for (const k of ["iAt", "iTurn", "iN", "iCol", "iGlow"]) (g.getAttribute(k) as THREE.InstancedBufferAttribute).setUsage(THREE.DynamicDrawUsage);
      }
      let o = 0;
      let reach = 0;
      for (const cell of near) {
        const c = Layer.packed(cell);
        for (const [k, a] of [["iAt", c.at], ["iTurn", c.turn], ["iN", c.nn], ["iCol", c.col], ["iGlow", c.glow]] as const)
          ((g.getAttribute(k) as THREE.InstancedBufferAttribute).array as Float32Array).set(a as Float32Array, o * 4);
        o += c.n;
        reach = Math.max(reach, c.reach);
      }
      if (n)
        for (const k of ["iAt", "iTurn", "iN", "iCol", "iGlow"]) {
          const at = g.getAttribute(k) as THREE.InstancedBufferAttribute;
          // only what was filled goes up to the card
          at.clearUpdateRanges();
          at.addUpdateRange(0, n * 4);
          at.needsUpdate = true;
        }
      g.instanceCount = n;
      g.boundingSphere!.center.copy(eye);
      g.boundingSphere!.radius = R + reach;
      p.mesh.visible = n > 0;
    }
    this.filledAt.copy(eye);
    this.dirty = false;
  }
  see(eye: THREE.Vector3) {
    if (this.dirty || eye.distanceTo(this.filledAt) > this.margin()) this.fill(eye);
    let n = 0;
    for (const p of this.plants.values()) if (p.mesh.visible) n++;
    return n;
  }
  at() {
    const out: V3[] = [];
    for (const p of this.plants.values()) {
      const g = p.mesh.geometry as THREE.InstancedBufferGeometry;
      const a = g.getAttribute("iAt");
      if (a) for (let i = 0; i < g.instanceCount; i++) out.push([a.getX(i), a.getY(i), a.getZ(i)]);
    }
    return out;
  }
}
interface NearCell {
  c: THREE.Vector3;
  r: number;
  reach: number;
  n: number;
  /** the tufts and lamps until the cell is first packed (Layer.packed), then the buffers */
  list?: readonly Tuft[];
  lamps?: Lamps;
  at?: Float32Array;
  turn?: Float32Array;
  nn?: Int8Array;
  col?: Uint8Array;
  glow?: Uint8Array;
}
interface Plant {
  mesh: THREE.Mesh;
  cells: NearCell[];
  room: number;
}
export const GREENS = ["#3f7a2c", "#5b9134", "#2f6b3a", "#7fa23a", "#4a8a4e", "#92a83c", "#2d7a5c", "#6f8f2e", "#a8b04a", "#38705a"].map(rgb);
