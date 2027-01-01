/**
 * The things in a room, drawn as what grew there or was carved from fallen wood: tables that are toadstools or burls,
 * beds of moss in a cradle of root, silk hammocks, pots on a stone warmed by glim, shelves of bracket fungus, looms of
 * bent cane. Every thing stands on the floor, against the wall, or hangs from the ceiling on a cord.
 */
import { add, clamp, curve, dice, mix, mul, TAU, type V3 } from "../base";
import { blend, type Grow, type RGB, rgb, tone } from "../mesh";
import type { Kindred } from "../plan";
import type { Thing } from "./plan";

export interface Look {
  kindred: Kindred | null;
  wealth: number;
  /** 0 young and green to 1 dark and polished */
  age: number;
  col: RGB;
  under: RGB;
  seed: number;
}
type Draw = (g: Grow, t: Thing, k: Look) => void;
/** A point in the thing's own frame: forward (the way it faces), to its right, and up. */
const P = (t: Thing, f: number, s: number, u: number): V3 => {
  const [a, b] = [Math.sin(t.turn), Math.cos(t.turn)];
  return [t.x + a * f + b * s, t.y + u, t.z + b * f - a * s];
};
const WOODS: Record<string, RGB> = { bole: rgb("#8a5a36"), cap: rgb("#c9a27a"), reed: rgb("#a8944e"), skein: rgb("#b49470"), place: rgb("#9a6a42") };
const wood = (k: Look, d = 0) => tone(blend(WOODS[k.kindred ?? "place"], rgb("#4a2e1c"), k.age * 0.45), 0.85 + d + dice(k.seed) * 0.15);
const CLAY = rgb("#b5683e");
const MOSS = rgb("#5f8a36");
const SILK = (k: Look) => blend(k.col, rgb("#f3ead8"), 0.4);
const GLIM = rgb("#ffe9a6");
const BEETLE = rgb("#ffb35a");

/** Something turned on a lathe of growth: profile of radius at each height. */
const lathe = (g: Grow, c: V3, prof: (v: number) => [number, number], col: RGB | ((v: number) => RGB), kind: Parameters<Grow["sheet"]>[3]["kind"] = "wood", sides = 10, steps = 6) =>
  g.spun(c, (v) => prof(v), sides, steps, { kind, col: typeof col === "function" ? (_u, v) => col(v) : col });
const stem = (g: Grow, a: V3, b: V3, r: number, col: RGB, kind: Parameters<Grow["sheet"]>[3]["kind"] = "wood") => g.tube([a, b], r, 5, { kind, col, far: [0, 0] });

const D: Record<string, Draw> = {
  table: (g, t, k) => {
    const h = t.h;
    if (k.kindred === "cap" || k.kindred === null) {
      // a toadstool grown to the height of a table, its cap worn flat
      lathe(g, P(t, 0, 0, 0), (v) => [v < 0.75 ? 0.09 + 0.04 * (1 - v) : mix(0.13, t.r, Math.sin(((v - 0.75) / 0.25) * 1.57)), v < 0.75 ? v * h * 0.95 : h * (0.95 + (v - 0.75) * 0.2)], wood(k), "stalk", 12, 8);
      g.spun(P(t, 0, 0, h * 1.0), (v) => [t.r * (1 - v * v), v * 0.03], 14, 2, { kind: "cap", col: tone(k.col, 0.9) });
    } else if (k.kindred === "reed") {
      // a drum of woven reed
      lathe(g, P(t, 0, 0, 0), (v) => [t.r * (0.82 + 0.1 * Math.sin(v * 3.1)), v * h], (v) => tone(wood(k), 0.8 + 0.25 * (Math.round(v * 8) % 2)), "wood", 14, 8);
      g.spun(P(t, 0, 0, h), (v) => [t.r * 0.9 * (1 - v), 0.01], 14, 1, { kind: "wood", col: wood(k, 0.1) });
    } else if (k.kindred === "skein") {
      // a tray of silk-bound cane, on three bent legs
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU + t.turn;
        g.tube(curve([P(t, Math.sin(a) * t.r * 0.8, Math.cos(a) * t.r * 0.8, 0), P(t, Math.sin(a) * t.r * 0.5, Math.cos(a) * t.r * 0.5, h * 0.6), P(t, Math.sin(a) * t.r * 0.7, Math.cos(a) * t.r * 0.7, h)], 0.1), 0.025, 4, { kind: "wood", col: wood(k) });
      }
      g.spun(P(t, 0, 0, h), (v) => [t.r * (0.95 - v * 0.1), v * 0.04], 12, 2, { kind: "silk", col: SILK(k) });
    } else {
      // a burl the floor grew, polished on top by elbows
      lathe(g, P(t, 0, 0, 0), (v) => [mix(t.r * 0.7, t.r * 0.35, Math.sin(v * 2.6)) + (v > 0.85 ? (v - 0.85) * t.r * 4 : 0), v * h], (v) => tone(wood(k), 0.75 + v * 0.3), "bark", 11, 7);
      g.spun(P(t, 0, 0, h), (v) => [t.r * (1 - v * v) * (1 + 0.06 * Math.sin(v * 9)), 0.02 - v * 0.02], 13, 2, { kind: "worn", col: tone(wood(k), 1.15) });
    }
  },
  stool: (g, t, k) => {
    lathe(g, P(t, 0, 0, 0), (v) => [v < 0.7 ? 0.05 + 0.03 * (1 - v) : t.r * Math.sin(((v - 0.7) / 0.3) * 1.57) + 0.05, v * t.h], k.kindred === "cap" ? tone(k.col, 0.95) : wood(k), k.kindred === "cap" ? "cap" : "wood", 8, 5);
  },
  bench: (g, t, k) => {
    // a root that grew out of the wall and was taught to be a seat
    const n = 6;
    const pts = Array.from({ length: n }, (_, i): V3 => P(t, 0.05 * Math.sin(i * 1.3), (i / (n - 1) - 0.5) * t.r * 2.6, t.h - 0.03 * Math.sin((i / (n - 1)) * Math.PI)));
    g.tube(pts, (u) => 0.1 + 0.02 * Math.sin(u * 7), 6, { kind: "bark", col: wood(k, -0.05) }, { flatTop: () => 0.04 });
    for (const s of [-1, 1]) stem(g, P(t, 0, s * t.r * 1.1, 0), P(t, 0, s * t.r * 1.15, t.h), 0.06, wood(k, -0.1), "bark");
  },
  cushion: (g, t, k) => {
    // a puffball, or a pad of moss
    const c = k.kindred === "cap" ? rgb("#efe2c8") : k.kindred === "skein" ? SILK(k) : MOSS;
    g.spun(P(t, 0, 0, 0), (v) => [t.r * Math.sin(Math.min(1, v * 1.2 + 0.1) * 2.6) * 0.95 + 0.01, v * t.h], 10, 4, { kind: k.kindred === "skein" ? "silk" : "moss", col: c });
  },
  mat: (g, t, k) => {
    g.sheet(16, 2, (u, v) => { const a = u * TAU; const d = t.r * v; return P(t, Math.sin(a) * d, Math.cos(a) * d * 0.8, 0.015); }, { kind: "wood", round: true, flip: true, col: (u, v) => tone(blend(wood(k, 0.15), k.col, 0.3), 0.8 + 0.25 * (Math.round(u * 24 + v * 2) % 2)) });
  },
  bed: (g, t, k) => {
    // lengthwise across the facing: a cradle of root, filled with moss, a pillow of seed fluff
    const L = t.r * 0.95;
    const W = t.r * 0.48;
    const shell = k.kindred === "reed" ? rgb("#5f8f4a") : k.kindred === "cap" ? rgb("#e9dcc2") : wood(k, -0.05);
    g.sheet(14, 4, (u, v) => { const a = u * TAU; const e = 1 - v * v * 0.25; return P(t, Math.cos(a) * W * e, Math.sin(a) * L * e, t.h * (1 - (1 - v) ** 2) - 0.02); }, { kind: k.kindred === "reed" ? "leaf" : k.kindred === "cap" ? "cap" : "bark", round: true, col: shell });
    g.spun(P(t, 0, 0, t.h * 0.7), (v, a) => [Math.min(W, L) * 0.95 * Math.sqrt(1 - v * v) * (1 + 0.85 * Math.abs(Math.sin(a + t.turn)) * 0), v * 0.06], 10, 2, { kind: "moss", col: blend(MOSS, k.col, 0.2) });
    g.sheet(10, 3, (u, v) => { const a = u * TAU; return P(t, Math.cos(a) * W * 0.85, Math.sin(a) * L * 0.92, t.h * 0.72 + 0.02 * Math.sin(v * 3)); }, { kind: k.kindred === "skein" ? "silk" : "moss", round: true, col: blend(MOSS, rgb("#7fa04a"), 0.4) });
    lathe(g, P(t, 0, -L * 0.62, t.h * 0.72), (v) => [0.13 * Math.sin(v * Math.PI) + 0.01, v * 0.1], rgb("#efe6d0"), "silk", 8, 3);
  },
  hammock: (g, t, k) => {
    // slung between two hooks at the wall and the beam, deepest in the middle
    const L = t.r * 1.05;
    const top = 0.62;
    const sag = (s: number) => top - 0.3 * (1 - s * s);
    g.sheet(10, 4, (u, v) => { const s = u * 2 - 1; const w = 0.24 * Math.sqrt(1 - s * s * 0.9); return P(t, (v - 0.5) * 2 * w, s * L, sag(s) + 0.08 * (2 * v - 1) ** 2); }, { kind: "silk", both: true, col: (u, v) => blend(SILK(k), k.under, 0.3 * (Math.round(u * 10 + v * 3) % 2)), sway: 0.05 });
    for (const s of [-1, 1]) {
      stem(g, P(t, 0, s * L, top), P(t, 0, s * (L + 0.2), 1.25), 0.012, SILK(k), "silk");
      stem(g, P(t, 0, s * (L + 0.2), 1.25), P(t, 0, s * (L + 0.2), 1.45), 0.04, wood(k), "bark");
    }
  },
  cradle: (g, t, k) => {
    // a woven pod on a bent stem, rocked by a foot
    g.tube(curve([P(t, -0.2, 0, 0), P(t, -0.25, 0, 0.6), P(t, 0, 0, 0.75)], 0.1), 0.03, 4, { kind: "wood", col: wood(k) });
    g.spun(P(t, 0, 0, 0.18), (v, a) => [0.2 * Math.sin(Math.min(1, v * 1.25) * 2.4) * (1 + 0.04 * Math.sin(a * 9)), v * 0.25], 12, 5, { kind: "wood", col: (u, v) => tone(blend(wood(k, 0.2), k.col, 0.25), 0.8 + 0.25 * ((Math.round(u * 18 + v * 5) % 2))) });
    stem(g, P(t, 0, 0, 0.75), P(t, 0, 0, 0.43), 0.01, SILK(k), "silk");
  },
  pot: (g, t, k) => {
    // a stone with a run of glim beneath it: warm enough, and no flame indoors either
    g.spun(P(t, 0, 0, 0), (v) => [t.r * (1.05 - 0.15 * v), v * 0.16], 10, 2, { kind: "rock", col: rgb("#7c7468") });
    g.spun(P(t, 0, 0, 0.13), (v) => [t.r * 0.55 * (1 - v), 0.02], 8, 1, { kind: "glow", col: tone(GLIM, 0.9) });
    lathe(g, P(t, 0, 0, 0.16), (v) => [t.r * (0.55 + 0.45 * Math.sin(v * 2.6)) * (v > 0.92 ? 1.06 : 1), v * (t.h - 0.16)], (v) => tone(CLAY, 0.7 + 0.3 * v), "rock", 14, 7);
    // steam that is soup
    g.spun(P(t, 0, 0, t.h + 0.02), (v) => [t.r * 0.7 * (1 - v), 0.0], 10, 1, { kind: "petal", col: rgb("#d8a052") });
    g.tube(curve([P(t, 0.1, 0, t.h - 0.1), P(t, 0.18, 0.1, t.h + 0.3), P(t, 0.3, 0.08, t.h + 0.45)], 0.1), 0.02, 4, { kind: "wood", col: wood(k, 0.15) });
  },
  board: (g, t, k) => {
    // a ledge grown from the wall for chopping, roots and leaves on it
    g.sheet(8, 2, (u, v) => { const a = (u - 0.5) * 2.4; return P(t, Math.cos(a) * t.r * v * 0.9 - t.r * 0.35, Math.sin(a) * t.r * 1.2 * v, t.h - v * v * 0.03); }, { kind: "worn", col: tone(wood(k), 1.1) });
    g.sheet(8, 2, (u, v) => { const a = (u - 0.5) * 2.4; return P(t, Math.cos(a) * t.r * (1 - v) * 0.9 - t.r * 0.35, Math.sin(a) * t.r * 1.2 * (1 - v), t.h - 0.06 - v * t.h * 0.5); }, { kind: "bark", col: wood(k, -0.1) });
    for (let i = 0; i < 4; i++) lathe(g, P(t, -0.05 + dice(k.seed + i) * 0.15, (i - 1.5) * 0.12, t.h), (v) => [0.035 * Math.sin(v * 3), v * 0.06], [rgb("#c84a3a"), rgb("#e0b040"), rgb("#6aa04a"), rgb("#8a4ab0")][i], "petal", 5, 2);
  },
  shelf: (g, t, k) => {
    // three brackets of fungus, one above the other, with jars and bundles
    for (let i = 0; i < 3; i++) {
      const y = 0.25 + i * 0.3;
      g.sheet(8, 2, (u, v) => { const a = (u - 0.5) * 2.6; return P(t, -t.r + Math.cos(a) * t.r * 1.4 * v, Math.sin(a) * t.r * 1.6 * v, y - v * v * 0.04); }, { kind: "cap", col: blend(rgb("#c98a4a"), wood(k), 0.3) });
      for (let j = 0; j < 3; j++) {
        const s = (j - 1) * t.r * 0.7;
        lathe(g, P(t, -t.r * 0.45, s, y), (v) => [0.05 + 0.03 * Math.sin(v * 3), v * (0.1 + dice(k.seed + i * 3 + j) * 0.08)], [CLAY, rgb("#d9c08a"), rgb("#6a8f9a")][(i + j) % 3], "rock", 6, 3);
      }
    }
  },
  jars: (g, t, k) => {
    for (let j = 0; j < 4; j++) {
      const a = j * 1.9 + k.seed;
      const r = 0.07 + dice(k.seed + j) * 0.05;
      lathe(g, P(t, Math.sin(a) * t.r * 0.5, Math.cos(a) * t.r * 0.55, 0), (v) => [r * (0.6 + 0.5 * Math.sin(v * 2.8)) + (v > 0.9 ? 0.01 : 0), v * (0.14 + r * 1.6)], tone(j % 2 ? CLAY : rgb("#a87850"), 0.85 + dice(j) * 0.2), "rock", 8, 4);
    }
  },
  baskets: (g, t, k) => {
    for (let j = 0; j < 3; j++) {
      const a = j * 2.2 + k.seed;
      const r = 0.1 + dice(k.seed + j + 3) * 0.05;
      const c = P(t, Math.sin(a) * t.r * 0.5, Math.cos(a) * t.r * 0.5, 0);
      g.spun(c, (v) => [r * (0.8 + 0.3 * v), v * r * 1.4], 10, 3, { kind: "wood", col: (u, v) => tone(rgb("#b39255"), 0.75 + 0.3 * (Math.round(u * 16 + v * 4) % 2)) });
      g.spun(add(c, [0, r * 1.3, 0]), (v) => [r * 1.05 * (1 - v), 0.02], 8, 1, { kind: "petal", col: [rgb("#d84a4a"), rgb("#e8c04a"), rgb("#8ab04a")][(j + k.seed) % 3] });
    }
  },
  sacks: (g, t) => {
    for (let j = 0; j < 3; j++) {
      const s = (j - 1) * 0.2;
      lathe(g, P(t, 0, s, 0), (v) => [0.1 * Math.sin(Math.min(1, v * 1.15) * 2.7) + 0.02, v * 0.3], rgb(["#c9b080", "#b8a070", "#d8c49a"][j]), "skin", 8, 4);
    }
  },
  gourds: (g, t) => {
    for (let j = 0; j < 3; j++) {
      const a = j * 2.1;
      const o = P(t, Math.sin(a) * 0.14, Math.cos(a) * 0.14, 0);
      const drop = 0.2 + j * 0.08;
      stem(g, o, add(o, [0, -drop, 0]), 0.008, rgb("#a58d5e"), "wood");
      lathe(g, add(o, [0, -drop - 0.24, 0]), (v) => [0.09 * (0.55 + 0.6 * Math.sin(v * 3.1 + 0.3)) * (v < 0.6 ? 1.2 : 0.7), v * 0.24], rgb(["#c9a03a", "#8aa04a", "#d8843a"][j]), "skin", 8, 5);
    }
  },
  herbs: (g, t) => {
    for (let j = 0; j < 5; j++) {
      const o = P(t, (j - 2) * 0.1, 0, 0);
      stem(g, o, add(o, [0, -0.12, 0]), 0.006, rgb("#a58d5e"), "wood");
      g.spun(add(o, [0, -0.42, 0]), (v) => [0.05 * Math.sin(v * 2.4) + 0.01, v * 0.3], 6, 3, { kind: "leaf", col: blend(MOSS, rgb("#9a8a4a"), dice(j) * 0.6) });
    }
  },
  rope: (g, t) => {
    for (let j = 0; j < 4; j++) g.spun(P(t, 0, 0, 0.02 + j * 0.035), (v, a) => [t.r * (0.95 - j * 0.04) + 0.035 * Math.cos(v * TAU), 0.035 * Math.sin(v * TAU) + a * 0], 14, 4, { kind: "wood", col: rgb("#a58d5e") });
  },
  chest: (g, t, k) => {
    // carved from a fallen limb; the rich have one iron hinge from Lavahold, worn like a jewel
    g.sheet(12, 4, (u, v) => { const a = u * TAU; const sq = (x: number) => Math.sign(x) * Math.abs(x) ** 0.6; return P(t, sq(Math.cos(a)) * t.r * 0.6, sq(Math.sin(a)) * t.r, Math.min(t.h, v * t.h * 1.1)); }, { kind: "wood", round: true, col: (u) => tone(wood(k, 0.1), 0.8 + 0.15 * Math.sin(u * 30)) });
    g.sheet(12, 2, (u, v) => { const a = u * TAU; const sq = (x: number) => Math.sign(x) * Math.abs(x) ** 0.6; return P(t, sq(Math.cos(a)) * t.r * 0.6 * (1 - v * 0.3), sq(Math.sin(a)) * t.r * (1 - v * 0.15), t.h + v * 0.06); }, { kind: "worn", round: true, col: tone(wood(k), 1.1) });
    if (k.wealth > 0.55) stem(g, P(t, t.r * 0.62, -0.08, t.h * 0.85), P(t, t.r * 0.62, 0.08, t.h * 0.85), 0.025, rgb("#5a5e66"), "rock");
  },
  cords: (g, t, k) => {
    // the debt-cords of the house on a peg: long and knotted where they are trusted
    stem(g, P(t, 0, 0, 0.9), P(t, 0.12, 0, 0.92), 0.025, wood(k), "bark");
    const many = 2 + Math.round(k.wealth * 4);
    for (let j = 0; j < many; j++) {
      const s = (j - many / 2) * 0.025;
      const long = 0.35 + k.wealth * 0.5 + dice(k.seed + j) * 0.15;
      g.tube([P(t, 0.1, s, 0.9), P(t, 0.11, s, 0.9 - long)], 0.008, 3, { kind: "wood", col: rgb(["#c84a3a", "#e0b040", "#3a7ab0", "#6aa04a", "#e8e0d0", "#8a4ab0"][j % 6]), far: [0, 0] });
      for (let q = 0; q < Math.round(long * 8 * k.wealth); q++) lathe(g, P(t, 0.11, s, 0.86 - q * 0.08), (v) => [0.016 * Math.sin(v * 3), v * 0.025], rgb("#4a3020"), "wood", 4, 2);
    }
  },
  loom: (g, t, k) => {
    // bent cane, the warp drawn by a tendon-vine that breathes
    for (const s of [-1, 1]) g.tube(curve([P(t, 0, s * t.r, 0), P(t, 0.05, s * t.r * 1.02, t.h * 0.6), P(t, 0, s * t.r * 0.95, t.h)], 0.15), 0.035, 5, { kind: "wood", col: wood(k) });
    stem(g, P(t, 0, -t.r, t.h), P(t, 0, t.r, t.h), 0.03, wood(k), "wood");
    stem(g, P(t, 0.02, -t.r, 0.3), P(t, 0.02, t.r, 0.3), 0.035, wood(k, -0.1), "wood");
    g.sheet(16, 2, (u, v) => P(t, 0.02, (u - 0.5) * 2 * t.r * 0.92, mix(0.3, t.h - 0.02, v)), { kind: "silk", both: true, col: (u, v) => blend(k.col, k.under, (Math.round(u * 16) % 2) * 0.5 + v * 0.2) });
    g.tube(curve([P(t, -0.05, t.r, t.h), P(t, -0.2, t.r * 1.2, t.h * 0.7), P(t, -0.05, t.r * 1.05, 0.2)], 0.1), 0.02, 4, { kind: "glow", col: tone(GLIM, 0.55) });
    lathe(g, P(t, 0.42, 0, 0), (v) => [v < 0.7 ? 0.04 : 0.14 * Math.sin(((v - 0.7) / 0.3) * 1.57) + 0.04, v * 0.2], wood(k), "wood", 7, 3);
  },
  carving: (g, t, k) => {
    // a block of a fallen limb on two stumps of root, shavings, and a half-made bowl
    for (const s of [-1, 1]) lathe(g, P(t, 0, s * t.r * 0.6, 0), (v) => [0.08, v * 0.2], wood(k, -0.15), "bark", 6, 1);
    g.tube([P(t, 0, -t.r, 0.26), P(t, 0, t.r, 0.26)], 0.11, 8, { kind: "wood", col: rgb("#c9a070") });
    lathe(g, P(t, 0, 0.1, 0.37), (v) => [0.1 * Math.sin(v * 1.8) + 0.02, v * 0.08], rgb("#e0c090"), "wood", 9, 3);
    for (let j = 0; j < 6; j++) g.spun(P(t, 0.25 + dice(j) * 0.2, (dice(j + 3) - 0.5) * 0.6, 0.01), (v) => [0.035 * (1 - v), 0.01], 5, 1, { kind: "wood", col: rgb("#e8d0a0") });
  },
  saplings: (g, t, k) => {
    // a grower's pots: the houses of grandchildren, being asked for
    for (let j = 0; j < 3; j++) {
      const c = P(t, -0.05, (j - 1) * 0.2, 0);
      lathe(g, c, (v) => [0.07 + 0.02 * v, v * 0.14], CLAY, "rock", 7, 2);
      const top = add(c, [0, 0.14 + 0.25 + j * 0.06, 0]);
      g.tube(curve([add(c, [0, 0.12, 0]), add(c, [0.03, 0.25, 0.02]), top], 0.08), 0.012, 3, { kind: "bark", col: wood(k) });
      g.spun(top, (v) => [0.09 * Math.sin(v * 3), v * 0.12 - 0.03], 6, 2, { kind: "leaf", col: blend(MOSS, rgb("#9fc860"), 0.4) });
    }
  },
  birthseed: (g, t, k) => {
    // a child's seed, planted at the birth: their first room, as old as they are
    lathe(g, P(t, 0, 0, 0), (v) => [0.1 + 0.03 * Math.sin(v * 3), v * 0.12], tone(CLAY, 1.1), "rock", 8, 2);
    g.tube(curve([P(t, 0, 0, 0.1), P(t, 0.03, 0.02, 0.28), P(t, 0, 0, t.h)], 0.06), (u) => 0.02 * (1 - u * 0.6), 4, { kind: "bark", col: rgb("#7a9a4a") });
    g.spun(P(t, 0, 0, t.h), (v, a) => [0.12 * Math.sin(v * 2.8) * (1 + 0.3 * Math.cos(a * 3)), v * 0.12 - 0.05], 8, 2, { kind: "leaf", col: rgb("#9fd060") });
    void k;
  },
  nets: (g, t) => {
    // hung on pegs to dry, with float-gourds; mended where the otters read them
    for (const s of [-1, 1]) stem(g, P(t, 0, s * t.r * 0.9, 0.95), P(t, 0.15, s * t.r * 0.9, 0.98), 0.02, rgb("#7a5a3a"), "bark");
    g.sheet(10, 6, (u, v) => P(t, 0.05 + 0.04 * Math.sin(u * 8), (u - 0.5) * 2 * t.r * 0.9 * (1 - 0.15 * v), 0.95 - v * 0.75 - 0.08 * Math.sin(u * Math.PI)), { kind: "wood", both: true, col: (u, v) => (Math.round(u * 20) % 3 && Math.round(v * 12) % 3 ? rgb("#6a6450") : rgb("#a89870")), sway: 0.08 });
    for (let j = 0; j < 3; j++) lathe(g, P(t, 0.07, (j - 1) * 0.25, 0.25), (v) => [0.04 * Math.sin(v * 3) + 0.005, v * 0.06], rgb("#d8a040"), "skin", 6, 2);
  },
  vats: (g, t, k) => {
    // a gourd vat, half sunk, its brew turning slowly, a paddle in it
    lathe(g, P(t, 0, 0, 0), (v) => [t.r * (0.8 + 0.25 * Math.sin(v * 2.6)), v * t.h], (v) => tone(rgb("#a8783a"), 0.65 + v * 0.35), "skin", 14, 6);
    g.spun(P(t, 0, 0, t.h - 0.04), (v) => [t.r * 0.95 * (1 - v), 0], 12, 1, { kind: "glow", col: blend(k.col, rgb("#5a6ab8"), 0.5) });
    stem(g, P(t, 0, 0, t.h - 0.1), P(t, 0.25, 0.1, t.h + 0.45), 0.025, wood(k, 0.1), "wood");
  },
  spindle: (g, t, k) => {
    stem(g, P(t, 0, 0, 0), P(t, 0, 0, t.h), 0.025, wood(k), "wood");
    g.spun(P(t, 0, 0, 0.12), (v) => [0.14 * Math.sin(v * Math.PI) + 0.02, v * 0.06], 10, 3, { kind: "wood", col: wood(k, 0.2) });
    g.spun(P(t, 0, 0, t.h * 0.55), (v) => [0.06 * Math.sin(v * Math.PI) + 0.02, v * 0.18], 8, 4, { kind: "silk", col: SILK(k) });
  },
  slab: (g, t, k) => {
    // a lectern of bark on a root, a leaf-book open on it, a script snail's lines along the edge
    g.tube(curve([P(t, 0, 0, 0), P(t, 0.03, 0, t.h * 0.5), P(t, 0, 0, t.h)], 0.1), 0.05, 5, { kind: "bark", col: wood(k, -0.1) });
    g.sheet(4, 2, (u, v) => P(t, (v - 0.5) * 0.36 * 0.8 - 0.02, (u - 0.5) * 0.5, t.h + 0.03 + (v - 0.5) * 0.12), { kind: "worn", both: true, col: tone(wood(k), 1.15) });
    g.sheet(4, 1, (u, v) => P(t, (v - 0.5) * 0.24 - 0.02, (u - 0.5) * 0.34, t.h + 0.065 + (v - 0.5) * 0.09 + Math.sin(u * Math.PI) * 0.02), { kind: "leaf", both: true, col: rgb("#e8dcb0") });
    g.tube([P(t, 0.17, -0.22, t.h + 0.09), P(t, 0.17, 0.05, t.h + 0.09), P(t, 0.17, 0.2, t.h + 0.1)], 0.006, 3, { kind: "glow", col: rgb("#7fd0b0"), far: [0, 0] });
  },
  scrolls: (g, t, k) => {
    for (let i = 0; i < 3; i++) {
      const y = 0.15 + i * 0.25;
      g.sheet(6, 1, (u, v) => { const a = (u - 0.5) * 2.6; return P(t, -t.r + Math.cos(a) * t.r * 1.3 * v, Math.sin(a) * t.r * 1.5 * v, y); }, { kind: "cap", col: wood(k, 0.05) });
      for (let j = 0; j < 4; j++) g.tube([P(t, -t.r * 0.5, (j - 1.5) * 0.1 - 0.08, y + 0.04), P(t, -t.r * 0.5, (j - 1.5) * 0.1 + 0.08, y + 0.04)], 0.035, 5, { kind: "leaf", col: rgb(["#e8dcb0", "#d8c890", "#c8d8a0", "#e0c8a0"][j]) });
    }
  },
  tub: (g, t, k) => {
    // half a great seed shell, full of warm water from the spring channel
    g.spun(P(t, 0, 0, 0), (v) => [t.r * Math.sin(0.3 + v * 1.2), (1 - Math.cos(0.3 + v * 1.2)) * t.h * 1.6 - 0.05], 16, 5, { kind: "wood", col: (_, v) => tone(rgb("#c8a060"), 0.7 + v * 0.3) });
    g.spun(P(t, 0, 0, t.h * 0.8), (v) => [t.r * 0.9 * (1 - v), 0], 14, 1, { kind: "amber", col: rgb("#5aa0c0") });
    void k;
  },
  plants: (g, t, k) => {
    // a striped pitcher, a fern in a pot, or a trumpet flower that carries whispers
    const sort = Math.floor(t.s * 3);
    lathe(g, P(t, 0, 0, 0), (v) => [0.13 + 0.03 * v, v * 0.16], CLAY, "rock", 8, 2);
    if (sort === 0) g.spun(P(t, 0, 0, 0.16), (v) => [0.1 * Math.sin(v * 2.5) + 0.03 + (v > 0.85 ? 0.03 : 0), v * 0.35], 9, 5, { kind: "leaf", col: (u, v) => blend(rgb("#7aa04a"), rgb("#a03a4a"), (Math.round(u * 9) % 2) * 0.6 * v) });
    else for (let j = 0; j < 6; j++) {
      const a = j * 1.05 + t.s * 9;
      g.tube(curve([P(t, 0, 0, 0.14), P(t, Math.sin(a) * 0.15, Math.cos(a) * 0.15, 0.4), P(t, Math.sin(a) * 0.3, Math.cos(a) * 0.3, 0.3 + sort * 0.08)], 0.08), (u) => 0.03 * Math.sin(u * 3) + 0.005, 3, { kind: "leaf", col: blend(MOSS, rgb("#9fc860"), dice(j + k.seed) * 0.5) }, { flatTop: () => 0.004 });
    }
  },
  orchids: (g, t) => {
    // a hanging garden of orchids on a cord
    const o = P(t, 0, 0, 0);
    stem(g, o, add(o, [0, -0.25, 0]), 0.008, rgb("#a58d5e"), "wood");
    g.spun(add(o, [0, -0.38, 0]), (v) => [0.14 * Math.sin(v * 2.8) + 0.02, v * 0.14], 9, 3, { kind: "moss", col: MOSS });
    for (let j = 0; j < 5; j++) {
      const a = j * 1.26;
      g.spun(add(o, [Math.sin(a) * 0.12, -0.3 + dice(j) * 0.05, Math.cos(a) * 0.12]), (v) => [0.05 * Math.sin(v * 3), v * 0.04], 5, 2, { kind: "petal", col: rgb(["#f0c0e0", "#ffffff", "#e8a0d0", "#f8e0a0", "#d0a0f0"][j]) });
    }
  },
  finches: (g, t) => {
    // a bare branch planted in a jar, and the finches on it
    lathe(g, P(t, 0, 0, 0), (v) => [0.12, v * 0.15], CLAY, "rock", 7, 1);
    for (let j = 0; j < 4; j++) {
      const a = j * 1.6;
      g.tube(curve([P(t, 0, 0, 0.15), P(t, Math.sin(a) * 0.12, Math.cos(a) * 0.12, 0.5 + j * 0.1), P(t, Math.sin(a) * 0.25, Math.cos(a) * 0.25, 0.7 + j * 0.06)], 0.08), 0.012, 3, { kind: "bark", col: rgb("#6a5040") });
      for (let b = 0; b < 3; b++) {
        const f = P(t, Math.sin(a) * (0.1 + b * 0.07), Math.cos(a) * (0.1 + b * 0.07), 0.48 + j * 0.09 + b * 0.05);
        g.spun(f, (v) => [0.03 * Math.sin(v * 3), v * 0.05], 5, 2, { kind: "skin", col: rgb(["#e8c040", "#d86040", "#8ab0d0"][(j + b) % 3]) });
      }
    }
  },
  hearthcap: (g, t) => {
    // a ring of squat caps, their gills glowing ember-orange, on a bed of grown wood
    lathe(g, P(t, 0, 0, 0), (v) => [t.r * (1 - 0.15 * v), v * 0.06], rgb("#5a3a22"), "wood", 12, 2);
    for (let j = 0; j < 5; j++) {
      const a = j * 1.26;
      const [f, sd] = [Math.sin(a) * t.r * 0.5, Math.cos(a) * t.r * 0.5];
      const hh = 0.18 + (j % 3) * 0.06;
      lathe(g, P(t, f, sd, 0.05), (v) => [0.035, v * hh], rgb("#e8d0a0"), "stalk", 6, 2);
      g.spun(P(t, f, sd, 0.05 + hh), (v) => [0.11 * Math.cos(v * 1.4), 0.05 * Math.sin(v * 1.4)], 10, 3, { kind: "cap", col: rgb("#c8642e") });
      g.spun(P(t, f, sd, 0.045 + hh), (v) => [0.1 * (1 - v), 0], 10, 1, { kind: "glow", col: rgb("#ffa040") });
    }
    lathe(g, P(t, 0, 0, 0.05), (v) => [0.06, v * 0.32], rgb("#e8d0a0"), "stalk", 6, 2);
    g.spun(P(t, 0, 0, 0.37), (v) => [0.15 * Math.cos(v * 1.4), 0.07 * Math.sin(v * 1.4)], 12, 3, { kind: "cap", col: rgb("#d8743a") });
    g.spun(P(t, 0, 0, 0.365), (v) => [0.14 * (1 - v), 0], 12, 1, { kind: "glow", col: rgb("#ffb050") });
  },
  sewing: (g, t, k) => {
    // a low basket, a cloth being mended over its rim, a spool of silk and a bone needle
    const c = P(t, 0, 0, 0);
    g.spun(c, (v) => [t.r * (0.85 + 0.2 * v), v * 0.13], 12, 3, { kind: "wood", col: (u, v) => tone(rgb("#b39255"), 0.75 + 0.3 * (Math.round(u * 18 + v * 4) % 2)) });
    const cloth = blend(k.col, rgb("#e8dcc4"), 0.35);
    g.sheet(6, 4, (u, v) => {
      const s = (u - 0.5) * t.r * 2.2;
      const f = (v - 0.5) * t.r * 1.6;
      const sag = 0.06 * Math.max(0, Math.abs(s) / t.r - 0.6) * 4;
      return P(t, f, s, 0.15 - sag * (1 - Math.abs(v - 0.5)));
    }, { kind: "silk", both: true, col: (u) => tone(cloth, 0.85 + 0.15 * Math.sin(u * 9)) });
    g.spun(P(t, t.r * 0.35, -t.r * 0.4, 0.13), (v) => [0.035, v * 0.06], 8, 1, { kind: "silk", col: rgb(["#d84a4a", "#4a7ad8", "#e8c04a"][k.seed % 3]) });
    g.tube([P(t, -t.r * 0.2, t.r * 0.1, 0.17), P(t, t.r * 0.25, t.r * 0.3, 0.16)], 0.006, 3, { kind: "wood", col: rgb("#efe6d0") });
  },
  drum: (g, t) => {
    lathe(g, P(t, 0, 0, 0), (v) => [t.r * (0.75 + 0.25 * Math.sin(v * 3)), v * t.h], rgb("#8a5a36"), "wood", 10, 4);
    g.spun(P(t, 0, 0, t.h), (v) => [t.r * 0.95 * (1 - v), 0], 10, 1, { kind: "skin", col: rgb("#e8d8b0") });
  },
  toys: (g, t, k) => {
    // a seedpod ball that wants to float off, tied down; carved animals; a wick beetle in a cup
    g.spun(P(t, 0.1, 0.05, 0.04), (v) => [0.06 * Math.sin(v * Math.PI) + 0.003, v * 0.12], 7, 3, { kind: "skin", col: rgb("#d8b040") });
    for (let j = 0; j < 3; j++) lathe(g, P(t, -0.1 + j * 0.08, -0.12, 0), (v) => [0.025 * Math.sin(v * 3) + 0.01, v * 0.06], wood(k, 0.2), "wood", 5, 2);
    g.spun(P(t, 0, 0.15, 0), (v) => [0.04, v * 0.04], 6, 1, { kind: "wood", col: wood(k) });
    g.spun(P(t, 0, 0.15, 0.04), (v) => [0.015 * Math.sin(v * 3), v * 0.02], 5, 1, { kind: "glow", col: rgb("#a0ff80") });
  },
  masks: (g, t) => {
    for (let j = 0; j < 3; j++) {
      const y = 0.35 + j * 0.18;
      const s = (j - 1) * 0.2;
      g.sheet(6, 4, (u, v) => { const a = (u - 0.5) * 2.4; const b = (v - 0.5) * 2.6; return P(t, -0.02 + Math.cos(a) * 0.06 * Math.cos(b), s + Math.sin(a) * 0.08, y + Math.sin(b) * 0.09); }, { kind: "petal", col: rgb(["#d06a5a", "#e8c050", "#7aa0c0"][j]) });
    }
  },
  longtable: (g, t, k) => {
    // its length runs across its facing; a slab of fallen wood on three root legs, a bench along each side
    const L = t.r * 0.95;
    const W = 0.28;
    g.sheet(8, 2, (u, v) => P(t, (v - 0.5) * 2 * W, (u - 0.5) * 2 * L, t.h + 0.03 * Math.sin(v * Math.PI)), { kind: "worn", both: true, col: (u) => tone(wood(k, 0.15), 0.85 + 0.1 * Math.sin(u * 40)) });
    g.sheet(8, 1, (u, v) => P(t, -W + v * 0.0, (u - 0.5) * 2 * L, t.h - v * 0.08), { kind: "wood", both: true, col: wood(k, -0.1) });
    g.sheet(8, 1, (u, v) => P(t, W, (u - 0.5) * 2 * L, t.h - v * 0.08), { kind: "wood", both: true, col: wood(k, -0.1) });
    for (const sv of [-0.7, 0, 0.7]) g.tube(curve([P(t, 0, sv * L, 0), P(t, 0.04, sv * L, t.h * 0.5), P(t, 0, sv * L, t.h)], 0.1), (u) => 0.07 * (1.3 - u * 0.4), 5, { kind: "bark", col: wood(k, -0.2) });
    for (const sd of [-1, 1]) {
      g.tube([P(t, sd * 0.5, -L, 0.2), P(t, sd * 0.5, L, 0.2)], 0.09, 6, { kind: "bark", col: wood(k, -0.05) }, { flatTop: () => 0.04 });
      for (const sv of [-0.85, 0, 0.85]) g.tube([P(t, sd * 0.5, sv * L, 0), P(t, sd * 0.5, sv * L, 0.18)], 0.05, 4, { kind: "bark", col: wood(k, -0.2) });
    }
    // bowls and a gourd of soup along it
    for (let i = 0; i < 5; i++) g.spun(P(t, (dice(k.seed + i) - 0.5) * 0.25, (i / 4 - 0.5) * 1.6 * L, t.h + 0.03), (v) => [0.07 * Math.sin(0.4 + v * 1.1), v * 0.05], 7, 2, { kind: "wood", col: tone(rgb("#8f5a3a"), 0.9 + i * 0.04) });
  },
  hearth: (g, t, k) => {
    // a ring of river stones round a bed of glim, warm enough without a flame; three pots as tall as a child
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU;
      g.spun(P(t, Math.sin(a) * t.r * 0.88, Math.cos(a) * t.r * 0.88, 0), (v) => [0.14 * Math.sin(v * Math.PI) + 0.03, v * 0.2], 6, 2, { kind: "rock", col: tone(rgb("#7c7468"), 0.8 + dice(i) * 0.3) });
    }
    g.spun(P(t, 0, 0, 0.05), (v) => [t.r * 0.8 * (1 - v), 0], 14, 2, { kind: "glow", col: tone(GLIM, 0.8) });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.4;
      const c = P(t, Math.sin(a) * t.r * 0.42, Math.cos(a) * t.r * 0.42, 0.08);
      const r = 0.26 + 0.05 * i;
      lathe(g, c, (v) => [r * (0.55 + 0.45 * Math.sin(v * 2.6)) * (v > 0.92 ? 1.06 : 1), v * (0.45 + 0.1 * i)], (v) => tone(CLAY, 0.7 + 0.3 * v), "rock", 12, 6);
      g.spun(add(c, [0, 0.46 + 0.1 * i, 0]), (v) => [r * 0.7 * (1 - v), 0], 10, 1, { kind: "petal", col: rgb(["#d8a052", "#c8b060", "#b86a3a"][i]) });
      g.tube(curve([add(c, [0.05, 0.4, 0]), add(c, [0.12, 0.75, 0.08]), add(c, [0.2, 0.9, 0.05])], 0.1), 0.02, 4, { kind: "wood", col: wood(k, 0.15) });
    }
  },
  stacks: (g, t, k) => {
    // a long cabinet across its facing: five rows of little shell drawers on each face, a story tied to each
    const L = t.r * 0.95;
    g.sheet(8, 2, (u, v) => P(t, (v - 0.5) * 0.5, (u - 0.5) * 2 * L, t.h), { kind: "worn", both: true, col: wood(k, 0.1) });
    for (const sd of [-1, 1]) {
      g.sheet(8, 4, (u, v) => P(t, sd * 0.25, (u - 0.5) * 2 * L, v * t.h), { kind: "wood", both: true, col: (u, v) => tone(wood(k), 0.75 + 0.25 * ((Math.round(u * 14) + Math.round(v * 5)) % 2)) });
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < 7; j++) {
          if ((i * 7 + j + (sd > 0 ? 3 : 0)) % 4 !== 0) continue;
          g.spun(P(t, sd * 0.27, (j / 6 - 0.5) * 1.7 * L, 0.15 + i * 0.22), (v) => [0.012, -v * 0.06], 4, 1, { kind: "petal", col: rgb("#e8dcb0") });
        }
    }
  },
  greatshell: (g, t, k) => {
    // a seat as big as a small room, ribbed like a tortoise's shell, moss on its floor
    g.sheet(14, 6, (u, v) => { const a = (u - 0.5) * Math.PI * 1.4; const k2 = 0.55 + v * 0.45; return P(t, -Math.cos(a) * t.r * 0.85 * k2, Math.sin(a) * t.r * k2, v * t.h); }, { kind: "wood", both: true, col: (u, v) => tone(rgb("#7f9a5a"), 0.65 + 0.35 * Math.abs(Math.cos(u * 14 + v * 4))) });
    g.spun(P(t, 0, 0, 0), (v) => [t.r * 0.7 * (1 - v * 0.15), v * 0.3], 14, 2, { kind: "moss", col: MOSS });
    void k;
  },
  rack: (g, t, k) => {
    // cane uprights against the wall and shelves of split cane, full
    for (const sd of [-1, 1]) g.tube([P(t, -0.15, sd * 0.42, 0), P(t, -0.15, sd * 0.42, t.h)], 0.03, 4, { kind: "wood", col: wood(k) });
    for (let i = 0; i < 4; i++) {
      const y = 0.15 + i * 0.32;
      g.sheet(4, 1, (u, v) => P(t, -0.32 + v * 0.34, (u - 0.5) * 0.9, y), { kind: "wood", both: true, col: wood(k, 0.1) });
      for (let j = 0; j < 4; j++) {
        const c = P(t, -0.16, (j - 1.5) * 0.2, y);
        if ((i + j) % 3 === 0) g.spun(c, (v) => [0.07 * Math.sin(Math.min(1, v * 1.1) * 2.7) + 0.01, v * 0.2], 6, 3, { kind: "skin", col: rgb(["#c9b080", "#b8a070", "#d8c49a"][j % 3]) });
        else lathe(g, c, (v) => [0.06 * (0.6 + 0.5 * Math.sin(v * 2.8)), v * 0.18], [CLAY, rgb("#a87850"), rgb("#6a8f9a")][(i + j) % 3], "rock", 6, 3);
      }
    }
  },
  beans: (g, t, k) => {
    // a round tray of split cane on three short legs, beans and seeds spread on it in their colours
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU;
      g.tube([P(t, Math.sin(a) * t.r * 0.7, Math.cos(a) * t.r * 0.7, 0), P(t, Math.sin(a) * t.r * 0.7, Math.cos(a) * t.r * 0.7, t.h)], 0.02, 3, { kind: "wood", col: wood(k) });
    }
    g.spun(P(t, 0, 0, t.h), (v) => [t.r * (1 - v * v * 0.1), v * 0.04], 12, 2, { kind: "wood", col: (u, v) => tone(rgb("#b39255"), 0.8 + 0.2 * (Math.round(u * 20 + v * 2) % 2)) });
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const d = t.r * 0.7 * Math.sqrt((i + 0.5) / 9);
      g.spun(P(t, Math.sin(a) * d, Math.cos(a) * d, t.h + 0.03), (v) => [0.05 * (1 - v), 0.015], 6, 1, { kind: "skin", col: rgb(["#c84a3a", "#e0b040", "#6a8a3a", "#f0e0c0", "#5a3a2a"][i % 5]) });
    }
  },
  hanging: (g, t, k) => {
    // a rod of cane on two pegs, and a woven or dyed cloth from it, in the household's colours
    const w = 0.35 + t.s * 0.35;
    const top = 1.25 + t.s * 0.4;
    const drop = 0.7 + t.s * 0.5;
    g.tube([P(t, 0.06, -w - 0.06, top + 0.03), P(t, 0.06, w + 0.06, top + 0.03)], 0.02, 4, { kind: "wood", col: wood(k) });
    const kind2 = Math.floor(t.s * 7) % 3;
    const c1 = kind2 === 0 ? k.col : kind2 === 1 ? k.under : rgb(["#c84a3a", "#3a6ab0", "#e0b040", "#5a8a3a"][Math.floor(t.s * 40) % 4]);
    const c2 = blend(c1, rgb("#2a1a10"), 0.45);
    g.sheet(6, 6, (u, v) => P(t, 0.04 + 0.015 * Math.sin(u * 9), (u - 0.5) * 2 * w, top - v * drop), { kind: k.kindred === "skein" ? "silk" : "wood", both: true, col: (u, v) => ((Math.round(u * 6 + v * 6 * (kind2 === 2 ? 1 : 0)) % 2) ^ (Math.round(v * 8) % 3 === 0 ? 1 : 0) ? c1 : c2), sway: 0 });
  },
  awning: (g, t, k) => {
    // two bent canes from the rail, and a sheet of leaf between them, sloping in
    for (const sd of [-1, 1]) g.tube(curve([P(t, 0, sd * 0.7, 0), P(t, 0.05, sd * 0.72, 0.8), P(t, 0.45, sd * 0.7, 1.3)], 0.2), 0.03, 4, { kind: "wood", col: wood(k) });
    g.sheet(6, 4, (u, v) => P(t, mix(0.02, 0.9, v), (u - 0.5) * 1.6, mix(1.28, 1.0, v) + 0.06 * Math.sin(u * Math.PI)), { kind: k.kindred === "skein" ? "silk" : "leaf", both: true, col: (u) => (Math.round(u * 6) % 2 ? k.col : blend(k.col, rgb("#f4ead4"), 0.5)), sway: (_, v) => v * 0.06 });
  },
  beetles: (g, t) => {
    // a jar of resting beetles on a cord: they glow when they like, which is most of the night
    const o = P(t, 0, 0, 0);
    stem(g, o, add(o, [0, -0.12, 0]), 0.007, rgb("#a58d5e"), "wood");
    g.spun(add(o, [0, -0.32, 0]), (v) => [0.08 * Math.sin(v * 2.8) + 0.02, v * 0.2], 8, 4, { kind: "amber", col: BEETLE });
    for (let j = 0; j < 5; j++) g.spun(add(o, [Math.sin(j * 1.3) * 0.04, -0.27 + j * 0.022, Math.cos(j * 1.3) * 0.04]), (v) => [0.014 * Math.sin(v * 3), v * 0.02], 4, 1, { kind: "glow", col: rgb("#ffd070") });
  },
  glimrun: (g, t) => {
    // glim in a groove of the wall: in at the ceiling, out at the floor, always downhill
    const pts = Array.from({ length: 9 }, (_, i): V3 => P(t, -0.02, 0.06 * Math.sin(i * 0.9), 1.4 - (i / 8) * 1.4));
    g.tube(pts, 0.045, 5, { kind: "bark", col: rgb("#5a3a22") });
    g.tube(pts.map((p) => add(p, mul([Math.sin(t.turn), 0, Math.cos(t.turn)], 0.025))), 0.03, 5, { kind: "glow", col: GLIM });
  },
  stage: (g, t, k) => {
    // a floor of drumskin leaf, stretched on a ring of root
    g.spun(P(t, 0, 0, 0), (v) => [t.r * (1 - 0.02 * v), v * t.h], 24, 2, { kind: "bark", col: wood(k, -0.1) });
    g.spun(P(t, 0, 0, t.h), (v) => [t.r * 0.98 * (1 - v), 0.0], 24, 2, { kind: "leaf", col: (u, v) => tone(rgb("#d8c070"), 0.85 + 0.15 * Math.sin(v * 20 + u * 6)) });
  },
  tiers: (g, t, k) => {
    // two rows of seats grown up from the floor, one above the other
    for (let i = 0; i < 2; i++) g.tube(Array.from({ length: 6 }, (_, j): V3 => P(t, -i * 0.25, (j / 5 - 0.5) * t.r * 2.4, 0.2 + i * 0.22)), 0.12, 6, { kind: "bark", col: wood(k, i * 0.05) }, { flatTop: () => 0.05 });
  },
  counter: (g, t, k) => {
    // a split seedpod laid on its side: the shutter is its lid
    g.sheet(12, 4, (u, v) => { const a = u * Math.PI; return P(t, -Math.cos(a) * t.r * 0.45, (v - 0.5) * t.r * 2, Math.sin(a) * t.h); }, { kind: "wood", both: true, col: (u) => tone(k.col, 0.7 + 0.3 * Math.abs(Math.cos(u * 12))) });
    g.sheet(4, 4, (u, v) => P(t, (u - 0.5) * t.r * 0.9, (v - 0.5) * t.r * 2, t.h + 0.01), { kind: "worn", col: tone(wood(k), 1.1) });
  },
  basin: (g, t, k) => {
    g.spun(P(t, 0, 0, 0), (v) => [t.r * (1 - 0.1 * v), v * t.h], 22, 2, { kind: "rock", col: rgb("#8a8478") });
    g.spun(P(t, 0, 0, t.h * 0.85), (v) => [t.r * 0.95 * (1 - v), 0], 22, 1, { kind: "amber", col: rgb("#4a9ab8") });
    void k;
  },
  engine: (g, t, k) => {
    // the four engines, all alive or simple: a tendon-vine, a bladder-pod, a paddle-seed on its pin, a basket of stones
    g.tube(curve([P(t, 0, -t.r * 0.6, 0), P(t, 0.1, -t.r * 0.5, t.h * 0.5), P(t, 0, -t.r * 0.6, t.h)], 0.2), (u) => 0.08 + 0.03 * Math.sin(u * 9), 6, { kind: "skin", col: rgb("#a85a4a") });
    lathe(g, P(t, 0, t.r * 0.4, 0), (v) => [0.3 * Math.sin(v * Math.PI) + 0.03, v * 0.7], rgb("#9ab060"), "skin", 10, 5);
    stem(g, P(t, -t.r * 0.5, 0, 0.75), P(t, t.r * 0.5, 0, 0.75), 0.04, wood(k), "wood");
    for (let j = 0; j < 6; j++) {
      const a = (j / 6) * TAU;
      g.sheet(2, 1, (u, v) => P(t, Math.sin(a) * mix(0.05, 0.45, v), (u - 0.5) * 0.1, 0.75 + Math.cos(a) * mix(0.05, 0.45, v)), { kind: "wood", both: true, col: wood(k, 0.15) });
    }
    g.tube([P(t, 0.2, 0, 0.75), P(t, 0.4, 0, 0.75), P(t, 0.6, 0, t.h * 0.95)], 0.025, 4, { kind: "glow", col: GLIM });
    g.spun(P(t, -0.45, -0.35, 0), (v) => [0.18 * (0.8 + 0.3 * v), v * 0.25], 9, 2, { kind: "wood", col: rgb("#a89060") });
  },
  drawers: (g, t, k) => {
    // a wall of seed drawers, each a little shell, each with its story tied on
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 4; j++) {
        const c = P(t, -t.r * 0.5, (j - 1.5) * 0.15, 0.12 + i * 0.2);
        g.spun(c, (v) => [0.06 * (1 - v * 0.3), v * 0.15], 6, 1, { kind: "wood", col: tone(wood(k, 0.1), 0.85 + 0.2 * dice(i * 4 + j)) });
        g.spun(add(c, mul([Math.sin(t.turn), 0, Math.cos(t.turn)], 0.07)), (v) => [0.012, v * 0.03], 4, 1, { kind: "petal", col: rgb("#e8dcb0") });
      }
  },
  mendbed: (g, t, k) => {
    // the tree closes round whoever is hurt: ribs of living wood curled over a bed of moss
    D.bed(g, t, k);
    for (let j = 0; j < 5; j++) {
      const s = (j / 4 - 0.5) * t.r * 1.6;
      g.tube(curve([P(t, -t.r * 0.45, s, 0), P(t, -t.r * 0.3, s, 0.8), P(t, t.r * 0.15, s, 0.95), P(t, t.r * 0.4, s, 0.7)], 0.12), (u) => 0.05 * (1 - u * 0.6), 5, { kind: "bark", col: blend(wood(k), rgb("#7a9a4a"), 0.3) });
    }
  },
  plinth: (g, t, k) => {
    // a stump? never: a tall stone from the river, and on it a foreign thing with straight sides, very funny
    lathe(g, P(t, 0, 0, 0), (v) => [t.r * (0.9 - 0.15 * v), v * t.h], rgb("#8a8478"), "rock", 9, 2);
    const which = Math.floor(t.s * 3);
    if (which === 0) g.tube([P(t, 0, -0.25, t.h + 0.03), P(t, 0, 0.25, t.h + 0.03)], 0.025, 4, { kind: "rock", col: rgb("#c0b8a0") });
    else if (which === 1) g.sheet(4, 1, (u, v) => { const a = u * TAU + 0.785; return P(t, Math.cos(a) * 0.12, Math.sin(a) * 0.08, t.h + v * 0.08); }, { kind: "rock", round: true, col: rgb("#a84a3a") });
    else g.sheet(4, 1, (u, v) => P(t, 0, (u - 0.5) * 0.28, t.h + v * 0.5), { kind: "wood", both: true, col: rgb("#7a6a5a") });
    void k;
  },
  shellseat: (g, t, k) => {
    // the Court sits in shells, a ring of six, each grown to a sitter that takes a day for a sentence
    g.sheet(10, 4, (u, v) => { const a = (u - 0.5) * Math.PI * 1.3; return P(t, -Math.cos(a) * t.r * 0.8 * (0.5 + v * 0.5), Math.sin(a) * t.r * (0.5 + v * 0.5), v * t.h * 1.6); }, { kind: "wood", both: true, col: (u, v) => tone(rgb("#7f9a5a"), 0.7 + 0.3 * Math.abs(Math.cos(u * 10 + v * 3))) });
    g.spun(P(t, 0, 0, 0), (v) => [t.r * 0.55 * (1 - v * 0.2), v * 0.22], 10, 1, { kind: "moss", col: MOSS });
    void k;
  },
  doorgrew: (g, t) => {
    // the Door That Grew: no handle, warm to the touch, a finger wider every year
    g.sheet(8, 6, (u, v) => { const a = Math.PI * u; return P(t, -0.02, Math.cos(a) * 0.62 * (0.4 + 0.6 * Math.sin(v * 1.57)), v * 1.9 * Math.sin(a) ** 0.25); }, { kind: "wood", both: true, col: (u, v) => tone(rgb("#8a5a30"), 0.75 + 0.3 * Math.sin(u * 14 + v * 3)) });
    g.tube(Array.from({ length: 13 }, (_, i): V3 => { const a = (Math.PI * i) / 12; return P(t, 0, Math.cos(a) * 0.72, Math.sin(a) ** 0.25 * 2.0); }), 0.09, 6, { kind: "bark", col: rgb("#5a3a22") });
    g.tube(Array.from({ length: 13 }, (_, i): V3 => { const a = (Math.PI * i) / 12; return P(t, 0.03, Math.cos(a) * 0.55, Math.sin(a) ** 0.25 * 1.75); }), 0.012, 3, { kind: "glow", col: rgb("#ffb070") });
  },
  cloudbed: (g, t) => {
    // the storm sleeps on a bed of moss between performances
    for (let j = 0; j < 7; j++) {
      const a = j * 0.9;
      g.spun(P(t, Math.sin(a) * t.r * 0.5, Math.cos(a) * t.r * 0.5, 0.6 + dice(j) * 0.4), (v) => [0.4 * Math.sin(v * Math.PI) + 0.02, v * 0.45 - 0.2], 9, 4, { kind: "silk", col: rgb("#9aa8c0") });
    }
    g.spun(P(t, 0, 0, 0), (v) => [t.r * (1 - v * 0.1), v * 0.1], 16, 1, { kind: "moss", col: MOSS });
  },
  flowers: (g, t) => {
    // speak into one; a bee waits on the rim to carry it
    g.tube(curve([P(t, 0, 0, 0), P(t, 0.05, 0, t.h * 0.6), P(t, 0.12, 0, t.h)], 0.1), 0.02, 4, { kind: "leaf", col: MOSS });
    g.spun(P(t, 0.12, 0, t.h - 0.1), (v) => [0.03 + 0.13 * v * v, v * 0.22], 9, 3, { kind: "petal", col: (_, v) => blend(rgb("#e8b33e"), rgb("#fff0c0"), v) });
    g.spun(P(t, 0.24, 0.05, t.h + 0.12), (v) => [0.025 * Math.sin(v * 3), v * 0.04], 5, 1, { kind: "skin", col: rgb("#302010") });
  },
  banners: (g, t) => {
    // the army's banners, now tablecloths and curtains, three hundred years faded
    for (let j = 0; j < 3; j++) g.sheet(3, 5, (u, v) => P(t, (u - 0.5) * 0.4, (j - 1) * 0.45, -v * 0.55 - 0.05), { kind: "silk", both: true, col: rgb(["#c94f3a", "#e8c050", "#3a5a8a"][j]), sway: (_, v) => v * 0.1 });
  },
  fishhole: (g, t) => {
    // a round of the floor left open to the water, with a line in it
    g.spun(P(t, 0, 0, 0), (v) => [t.r * (1 + 0.15 * v), v * 0.06], 14, 1, { kind: "wood", col: rgb("#8a7a4a") });
    stem(g, P(t, 0.5, 0, 0.25), P(t, 0.05, 0, 0.9), 0.012, rgb("#a8944e"), "wood");
    stem(g, P(t, 0.05, 0, 0.9), P(t, 0.03, 0, -0.3), 0.003, rgb("#e8e0d0"), "silk");
  },
  bowls: (g, t, k) => {
    for (let j = 0; j < 4; j++) g.spun(P(t, Math.sin(j * 1.6) * 0.14, Math.cos(j * 1.6) * 0.14, 0), (v) => [0.08 * Math.sin(0.4 + v * 1.1), v * 0.05], 8, 2, { kind: "wood", col: tone(wood(k, 0.15), 0.9 + j * 0.05) });
  },
};
export const drawThing = (g: Grow, t: Thing, k: Look) => {
  if (t.outside) return;
  const d = D[t.kind];
  if (d) d(g, t, { ...k, seed: k.seed + Math.round(t.s * 100) });
};
export const KINDS = Object.keys(D);
void clamp;
