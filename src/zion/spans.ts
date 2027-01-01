/** Ropes, bridges and the eggline as they are drawn. */
import * as THREE from "three";
import { add, cos, cross, dice, far, hang, lerp3, mix, sin, sub, TAU, unit, type P3 } from "./base";
import { RIBS } from "./guest";
import { COATS, person } from "./skull";
import type { Shine } from "./cloth";
import { Kit, type V3 } from "./kit";
import { ROCK } from "./plan";
import { BRIDGES, deck, MASTED, ropeAt, ROPES, RUNS, STOPS, type Bridge, type Rope } from "./ropes";
import { crownAt, place } from "./stone";
import { GALLERIES, GANGWAYS, RIB_STAIRS, RIB_STREET, STAIRS } from "./ways";
import { signPlane } from "./letters";

const HEMP = ["#c9a56a", "#b98f55", "#d6b67f", "#a87f4c"];
const WOOD = ["#8a5a36", "#a06d42", "#74492e", "#b0814f"];
/**
 * The decks laid in pieces (audit A26): for a kind, how far apart its pieces are and how long each is along the walk, so
 * the gap a walker meets is the one less the other (a bone bridge's hide strip runs whole; a ladder's rungs 0.3 apart,
 * 0.6 m, a step one climbs). Checks read this rather than a copy.
 */
export const DECK: Partial<Record<string, [number, number]>> = { spine: [1.5, 1.5], ladders: [0.3, 0.09] };
/** What feet wear wood towards. */
const WORN = new THREE.Color("#e8cfa0");
const CLOTH = ["#eda323", "#2c3c8c", "#b3214a", "#f3e6cd", "#2f9e8f", "#e07a72", "#6d2c73"];
/** What the shops under the Ribs sell, painted on their boards. */
const TRADES = ["Bread", "Rope", "Lamps", "Spice", "Shells", "Cloth", "Tea", "Knives", "Maps", "Bells", "Feathers", "Soup", "Eggs", "Pots", "Hats", "Salt", "Oil", "Kites", "Charms", "Nets"];
const IVORY = "#f0e2c4";
const pick = (l: string[], n: number) => l[Math.floor(dice(n) * l.length)];

/** The skins' cables; `to` says which kit each goes into (world.ts keeps the fine ones for the near view). */
export function ropes(to: Kit | ((r: Rope) => Kit), small: boolean) {
  for (const r of ROPES) {
    const k = typeof to === "function" ? to(r) : to;
    const c = r.kind === "guy" ? "#e2cfa0" : r.kind === "stay" ? "#9d7a49" : pick(HEMP, r.a[0]);
    k.tube("plain", hang(r.a, r.b, r.sag, small ? 3 : 5), r.r, c, r.kind === "rim" && !small ? 5 : 3);
    if (r.kind === "stay") continue;
    // The ring at the rock's face round the cable, and the bone peg that holds it driven into the rock: only its head
    // shows (stranger, 28 Dec: pegs standing out 1.4 with a ring a unit up the cable read as shafts in the air).
    const d = unit(sub(r.a, r.b));
    const p = add(r.b, d, 0.25);
    const side = unit(Math.abs(d[1]) > 0.9 ? [1, 0, 0] : ([-d[2], 0, d[0]] as P3));
    const up = cross(d, side);
    const R = 0.4 + r.r * 0.5;
    k.tube("plain", Array.from({ length: 9 }, (_, i): P3 => add(add(p, side, R * cos((i / 8) * TAU)), up, R * sin((i / 8) * TAU))), 0.12, "#4a3b3a", 4);
    k.beam("plain", add(r.b, d, -2.2), add(r.b, d, 0.35), 0.3, IVORY, 5);
  }
}

/** A piece of a deck: its middle, on along it, to its right and up. */
interface At {
  o: P3;
  f: P3;
  s: P3;
  u: P3;
}
export function bridge(k: Kit, b: Bridge, lamps: Shine[]) {
  const d = (n: number) => dice(b.seed * 1.9 + n);
  const long = Math.hypot(...sub(b.to.at, b.from.at));
  const at = (t: number): At => {
    const o = deck(b, t);
    const f = unit(sub(deck(b, Math.min(1, t + 0.02)), deck(b, Math.max(0, t - 0.02))));
    const s = unit(cross(f, [0, 1, 0]));
    return { o, f, s, u: cross(s, f) };
  };
  const pt = (a: At, right: number, up: number, on = 0): V3 => [
    a.o[0] + a.s[0] * right + a.u[0] * up + a.f[0] * on,
    a.o[1] + a.s[1] * right + a.u[1] * up + a.f[1] * on,
    a.o[2] + a.s[2] * right + a.u[2] * up + a.f[2] * on,
  ];
  const w = b.wide / 2;
  /** a board or slab lying across, `on` long */
  const slab = (a: At, half: number, low: number, high: number, on: number, col: string) => {
    const P = (i: number, j: number, m: number) => pt(a, i * half, j ? high : low, m * on * 0.5);
    k.quad("plain", [P(-1, 1, -1), P(1, 1, -1), P(1, 1, 1), P(-1, 1, 1)], col);
    k.quad("plain", [P(-1, 0, 1), P(1, 0, 1), P(1, 0, -1), P(-1, 0, -1)], col);
    k.quad("plain", [P(-1, 0, -1), P(-1, 1, -1), P(-1, 1, 1), P(-1, 0, 1)], col);
    k.quad("plain", [P(1, 0, 1), P(1, 1, 1), P(1, 1, -1), P(1, 0, -1)], col);
  };
  const line = (right: number, up: number | ((t: number) => number), r: number, col: string, sides = 3, n = Math.max(4, Math.round(long / 6))) =>
    k.tube("plain", Array.from({ length: n + 1 }, (_, i): V3 => pt(at(i / n), right, typeof up === "number" ? up : up(i / n))), r, col, sides);
  const each = (every: number, draw: (a: At, i: number, t: number) => void, from = 0) => {
    const n = Math.max(1, Math.round(long / every));
    for (let i = from; i <= n - from; i++) draw(at(i / n), i, i / n);
  };
  const [rope, wood, cloth] = [pick(HEMP, b.seed), pick(WOOD, b.seed + 1), pick(CLOTH, b.seed + 2)];
  // Near to (review 9), each board shows its grain, a pale worn track down the middle where the feet go, and the
  // lashings that tie it to the two hemp stringers under it.
  const top = (a: At, r0: number, r1: number, o0: number, o1: number, y: number, col: string) =>
    k.quad("plain", [pt(a, r0, y, o0), pt(a, r1, y, o0), pt(a, r1, y, o1), pt(a, r0, y, o1)], col);
  const boards = (col = wood, every = 1.5, share = 0.8) =>
    each(every, (a, i) => {
      const [half, on] = [w * (0.92 + 0.12 * d(i)), every * share];
      const c = d(i + 40) < 0.12 ? pick(WOOD, i) : col;
      slab(a, half, -0.12, 0.02, on, c);
      for (const g of [-0.24, 0.05, 0.3]) top(a, -half * 0.96, half * 0.96, (g - 0.012) * on, (g + 0.012) * on, 0.024, "#4f321e");
      // the wear: the board's own wood a shade paler, a ragged strip
      const pale = `#${new THREE.Color(c).lerp(WORN, 0.14).getHexString()}`;
      for (let q = 0; q < 3; q++) {
        const r = half * (0.12 + 0.12 * d(i * 3 + q));
        const m = (d(i * 5 + q) - 0.5) * half * 0.2;
        top(a, m - r, m + r, (-0.47 + q * 0.32) * on, (-0.17 + q * 0.32) * on, 0.027, pale);
      }
      for (const s of [-1, 1]) top(a, s * w * 0.8 - 0.08, s * w * 0.8 + 0.08, -on * 0.5 - 0.02, on * 0.5 + 0.02, 0.031, rope);
    });
  const under = () => {
    line(-w * 0.8, -0.22, 0.17, rope);
    line(w * 0.8, -0.22, 0.17, rope);
  };
  const rails = (h = 1.05, col = rope) => {
    line(-w, h, 0.09, col);
    line(w, h, 0.09, col);
    each(3.4, (a) => {
      for (const s of [-1, 1]) k.beam("plain", pt(a, s * w, -0.1), pt(a, s * w, h), 0.055, col, 3);
    });
  };
  const bone = (a: V3, c: V3, r: number) => {
    k.tube("plain", [a, lerp3(a, c, 0.08), lerp3(a, c, 0.3), lerp3(a, c, 0.7), lerp3(a, c, 0.92), c], [r * 1.3, r * 1.5, r, r, r * 1.5, r * 1.3], IVORY, 7);
  };
  switch (b.kind) {
    case "ribs":
      boards();
      under();
      each(3.2, (a) => {
        const h = 2.9;
        k.tube("plain", Array.from({ length: 8 }, (_, i): V3 => {
          const q = (i / 7) * Math.PI;
          return pt(a, cos(q) * (w + 0.45), -0.5 + sin(q) * h);
        }), [0.2, 0.24, 0.24, 0.2, 0.2, 0.24, 0.24, 0.2], IVORY, 5);
      });
      line(0, 2.45, 0.18, IVORY, 5);
      break;
    case "jaw":
      boards("#d9c39a", 1.2, 0.9);
      for (const s of [-1, 1]) {
        line(s * (w + 0.2), 0.05, 0.42, IVORY, 7);
        each(1.5, (a, i) => k.beam("plain", pt(a, s * (w + 0.2), 0.3), pt(a, s * (w + 0.1), 1 + 0.5 * d(i)), 0.2, "#fff4da", 4));
      }
      break;
    case "thigh":
      k.tube("plain", Array.from({ length: 13 }, (_, i): V3 => pt(at(i / 12), 0, -0.75)), Array.from({ length: 13 }, (_, i) => 0.75 + (i < 2 || i > 10 ? 0.55 : 0)), IVORY, 9);
      boards("#e8d8b2", 1.1, 0.55);
      rails();
      break;
    case "braid":
      for (let j = 0; j < 3; j++)
        k.tube("plain", Array.from({ length: Math.ceil(long / 1.7) + 1 }, (_, i): V3 => {
          const t = Math.min(1, (i * 1.7) / long);
          const q = t * long * 0.9 + (j * TAU) / 3;
          return pt(at(t), cos(q) * w * 0.55, -0.35 + sin(q) * 0.22);
        }), 0.34, HEMP[(j + b.n) % 4], 4);
      rails(1.1);
      break;
    case "arch":
      each(1.8, (a, _i, t) => {
        const deep = 0.7 + 3.2 * (2 * t - 1) ** 2;
        slab(a, w, -deep, 0, 1.95, ["#b3532f", "#a8452a", "#c26a45"][b.n % 3]);
        for (const s of [-1, 1]) {
          const q = { ...a, o: pt(a, s * (w - 0.15), 0) };
          slab(q, 0.18, 0, 0.75, 1.95, "#c98a64");
        }
      });
      break;
    case "stairs":
      each(0.85, (a, i) => slab({ ...a, f: [a.f[0], 0, a.f[2]], u: [0, 1, 0] }, w * 0.95, -0.1, 0.04, 0.72, i % 6 ? wood : cloth));
      under();
      rails(1.15);
      break;
    case "hide": {
      const n = Math.round(long / 2.6);
      const c2 = pick(["#9c7a4c", "#7d5a3c", "#8a6a55", "#a4885a"], b.seed + 5);
      const ring = (t: number, i: number): V3[] => Array.from({ length: 9 }, (_, j) => {
        const q = -0.25 * Math.PI + (j / 8) * 1.5 * Math.PI;
        const r = (w + 0.55) * (1 + 0.05 * sin(i * 1.9 + j));
        return pt(at(t), cos(q) * r, 0.85 + sin(q) * r);
      });
      boards(wood, 1.8, 0.9);
      let last = ring(0, 0);
      for (let i = 1; i <= n; i++) {
        const now = ring(i / n, i);
        for (let j = 0; j < 8; j++) if (!(j === 4 && i % 3 === 0)) k.quad("plain", [last[j], last[j + 1], now[j + 1], now[j]], (i + j) % 7 ? c2 : cloth);
        if (i % 3 === 0) k.tube("plain", now, 0.13, "#4c2f22", 3);
        last = now;
      }
      break;
    }
    case "nets":
      for (const s of [-1, 1]) {
        line(s * w, 0.5, 0.2, rope, 4);
        line(s * w * 0.5, -0.1, 0.1, rope);
      }
      each(0.9, (a, i) => {
        const on = i % 2 ? 0.45 : -0.45;
        k.tube("plain", [pt(a, -w, 0.5), pt(a, -w * 0.4, -0.12, on), pt(a, w * 0.4, -0.12, -on), pt(a, w, 0.5)], 0.06, rope, 3);
      });
      line(0, -0.15, 0.1, rope);
      break;
    case "shields":
      each(w * 1.9, (a, i) => {
        const c = pick(CLOTH, b.seed + i * 3);
        for (const [r, h, col] of [[1, 0.02, c], [0.72, 0.1, pick(CLOTH, b.seed + i * 5 + 1)], [0.26, 0.26, "#d9a94a"]] as const)
          k.lid("plain", Array.from({ length: 12 }, (_, j): V3 => {
            const q = -(j / 12) * TAU;
            return pt(a, cos(q) * w * r, h, sin(q) * w * r);
          }), col);
      });
      under();
      rails(1);
      break;
    case "doors":
      each(2.5, (a, i) => {
        const c = pick([...CLOTH, ...WOOD], b.seed + i * 2.3);
        slab(a, w, -0.14, 0.02, 2.36, c);
        slab({ ...a, o: pt(a, 0, 0, 0.5) }, w * 0.62, 0.02, 0.07, 0.8, "#4a2f22");
        slab({ ...a, o: pt(a, 0, 0, -0.55) }, w * 0.62, 0.02, 0.07, 0.8, "#4a2f22");
        k.ball("plain", ...pt(a, w * 0.75, 0.1), 0.11, "#e2b04a", 5);
      });
      under();
      rails(1);
      break;
    case "bells":
      boards();
      under();
      rails(1.1);
      each(2.6, (a, i) => {
        for (const s of [-1, 1]) {
          const r = 0.16 + 0.2 * d(i + 9);
          const p = pt(a, s * w, 0.95);
          k.lathe("plain", p[0], p[1] - r * 2.4, p[2], [[r * 1.15, 0], [r * 0.8, r * 0.7], [r * 0.6, r * 1.6], [0.02, r * 2.1]], 7, "#e0a83c");
        }
      });
      break;
    case "ladders":
      line(-w, 0, 0.14, wood, 4);
      line(w, 0, 0.14, wood, 4);
      each(DECK.ladders![0], (a) => k.beam("plain", pt(a, -w, 0), pt(a, w, 0), DECK.ladders![1], "#c49a62", 3));
      rails(1);
      break;
    case "wings":
      boards("#a98b66", 1.4, 0.9);
      under();
      each(7, (a, i) => {
        const s = i % 2 ? 1 : -1;
        const root = pt(a, s * w, 0.2);
        const c = pick(["#a3563f", "#5e6b8c", "#7c4b6e", "#8c7a3e"], b.seed);
        const tips = [[4.6, 2.6, 3], [5.4, 0.7, 1.2], [5, -1, -1], [3.6, -2, -2.8]].map(([r, u, o]) => pt(a, s * (w + r), u, o));
        tips.forEach((p, j) => {
          k.beam("plain", root, p, 0.12, IVORY, 4);
          if (j) k.tri("plain", [root, tips[j - 1], p], c);
        });
      }, 1);
      rails(1);
      break;
    case "spine": {
      // Review 13, audit A26: the vertebrae hung one by one with a 1.1 m gap between, and people walked over the gaps.
      // Now a disc of old gristle between each two, a sinew rope through them all, and a trodden hide strip along the
      // whole top; the bones in four worn shapes, each turned and sized a little its own way.
      const [every] = DECK.spine!;
      const n = Math.max(1, Math.round(long / every));
      each(every, (a, i) => {
        const shape = Math.floor(d(i + 61) * 4);
        const size = 0.85 + 0.3 * d(i + 62);
        const lean = (d(i + 63) - 0.5) * 0.5;
        const bone = ["#efe3c8", "#e6d6b4", "#f2e8d2", "#dccaa4"][shape];
        k.ball("plain", ...pt(a, lean * 0.3, -0.45 - shape * 0.06), 0.62 * size, bone, 7, [0.8, 0.62, 0.95, 0.72][shape]);
        slab(a, w * (0.75 + 0.1 * d(i + 64)), -0.14, -0.02, every * (0.6 + 0.15 * d(i + 65)), i % 2 ? "#e8d8b2" : "#dcc79c");
        for (const s of [-1, 1]) k.beam("plain", pt(a, s * 0.4, -0.4), pt(a, s * (w + 0.25 + 0.2 * d(i + s + 66)), 0.35 + 0.3 * d(i + s + 67), lean), (0.1 + 0.05 * shape) * size, bone, 4);
        if (shape === 2) k.beam("plain", pt(a, 0, -0.8), pt(a, lean, -1.6 - 0.4 * d(i + 68)), 0.12, bone, 4);
        if (i < n) k.ball("plain", ...pt(a, 0, -0.42, every / 2), 0.46, "#c9b48a", 7, 0.42);
      });
      for (let i = 0; i < n; i++) {
        const [a0, a1] = [at(i / n), at((i + 1) / n)];
        const half = w * 0.62;
        k.quad("plain", [pt(a0, -half, 0.03), pt(a0, half, 0.03), pt(a1, half, 0.03), pt(a1, -half, 0.03)], i % 3 ? "#a8865a" : "#9a7a52");
        for (const s of [-1, 1]) k.quad("plain", [pt(a0, s * half - 0.05, 0.035), pt(a0, s * half + 0.05, 0.035), pt(a1, s * half + 0.05, 0.035), pt(a1, s * half - 0.05, 0.035)], "#5e4028");
      }
      line(0, -0.42, 0.11, "#7a4a2e");
      line(-w - 0.35, 0.95, 0.09, rope);
      line(w + 0.35, 0.95, 0.09, rope);
      break;
    }
    case "drums":
      each(w * 2.05, (a, i) => {
        const p = a.o;
        k.lathe("plain", p[0], p[1] - 0.9, p[2], [[w * 0.7, 0], [w * 0.98, 0.85], [w * 0.98, 0.9], [0, 0.92]], 12, [pick(CLOTH, b.seed + i), "#8a5a36", "#f0dfbd"]);
      });
      under();
      rails(1);
      break;
    case "barrels":
      each(1.5, (a, i) => {
        k.tube("plain", [pt(a, -w, -0.55), pt(a, -w * 0.5, -0.55), pt(a, w * 0.5, -0.55), pt(a, w, -0.55)], [0.42, 0.6, 0.6, 0.42], i % 5 ? wood : "#7c3b2b", 8);
      });
      boards("#b98f5a", 1.9, 0.9);
      rails(1);
      break;
    case "carpet": {
      const c = [cloth, pick(CLOTH, b.seed + 8), pick(CLOTH, b.seed + 11)];
      each(1, (a, i) => slab(a, w, -0.1, 0, 1.03, c[[0, 0, 1, 0, 2, 0, 1][i % 7]]));
      each(1.4, (a) => {
        for (const s of [-1, 1]) k.beam("plain", pt(a, s * w, -0.05), pt(a, s * w, -0.7), 0.07, c[2], 3);
      });
      under();
      rails(1);
      break;
    }
    case "boat": {
      const n = 12;
      const half = (t: number) => (w + 0.5) * Math.pow(sin(Math.PI * (0.12 + 0.76 * t)), 0.6);
      const ring = (t: number): V3[] => Array.from({ length: 7 }, (_, j) => {
        const q = Math.PI + (j / 6) * Math.PI;
        return pt(at(t), cos(q) * half(t), 0.55 + sin(q) * 1.9);
      });
      let last = ring(0);
      for (let i = 1; i <= n; i++) {
        const now = ring(i / n);
        for (let j = 0; j < 6; j++) k.quad("plain", [last[j], now[j], now[j + 1], last[j + 1]], j % 2 ? wood : cloth);
        last = now;
      }
      boards("#c49a62", 1.2, 0.9);
      break;
    }
    case "horns":
      for (const s of [-1, 1])
        for (const e of [0, 1])
          k.tube("plain", Array.from({ length: 8 }, (_, i): V3 => {
            const t = e ? 1 - (i / 7) * 0.62 : (i / 7) * 0.62;
            return pt(at(t), s * (w + 0.1 + 0.5 * sin((i / 7) * Math.PI)), -0.3 + (i / 7) ** 2 * 1.8);
          }), Array.from({ length: 8 }, (_, i) => 0.5 * (1 - i / 7.6)), e ? "#4a3a32" : "#6b5340", 7);
      boards("#8c6a48", 1.3, 0.85);
      under();
      break;
    case "plates":
      each(1.1, (a, i) => {
        for (const s of [-0.5, 0.5]) {
          const c = pick(["#7f8f52", "#5f7f86", "#a2703f", "#8c4b3c"], b.seed + (i % 3));
          k.lid("plain", [pt(a, (s - 0.52) * w * 1.05, 0.06, -0.7), pt(a, (s + 0.52) * w * 1.05, 0.06, -0.7), pt(a, (s + 0.45) * w * 1.05, -0.03, 0.5), pt(a, s * w * 1.05, -0.05, 1), pt(a, (s - 0.45) * w * 1.05, -0.03, 0.5)], c);
        }
      });
      under();
      rails(1);
      break;
    case "cage":
      boards();
      under();
      each(2.2, (a) =>
        k.tube("plain", Array.from({ length: 11 }, (_, i): V3 => {
          const q = (i / 10) * TAU;
          return pt(a, cos(q) * (w + 0.35), 0.95 + sin(q) * 1.65);
        }), 0.09, "#b98f55", 3),
      );
      for (const q of [0.15, 0.5, 0.85]) line(cos(q * Math.PI) * (w + 0.35), 0.95 + sin(q * Math.PI) * 1.65, 0.08, cloth);
      break;
    case "garden":
      boards();
      under();
      rails(0.8);
      each(2.4, (a, i) => {
        const s = i % 2 ? 1 : -1;
        slab({ ...a, o: pt(a, s * (w - 0.35), 0) }, 0.34, 0, 0.45, 1.5, "#a2563a");
        for (let j = 0; j < 3; j++) k.ball("plain", ...pt(a, s * (w - 0.35), 0.7 + 0.35 * d(i + j), (j - 1) * 0.45), 0.36 + 0.2 * d(i * 3 + j), ["#6f8a3c", "#8aa04a", "#56763a", "#d0586a"][Math.floor(d(i * 7 + j) * 4)], 6);
      });
      break;
    case "kites":
      boards();
      under();
      rails(1.05);
      each(9, (a, i) => {
        const p = pt(a, w, 1);
        const q: V3 = [p[0] + 2.2 + d(i) * 2, p[1] + 4 + d(i + 1) * 3.5, p[2] - 0.8];
        k.beam("plain", p, q, 0.04, "#e8dcc0", 3);
        const c = pick(CLOTH, b.seed + i);
        k.lid("plain", [[q[0] - 0.9, q[1], q[2]], [q[0], q[1] - 1.5, q[2] + 0.2], [q[0] + 0.9, q[1], q[2]], [q[0], q[1] + 0.9, q[2] - 0.2]], c);
      }, 1);
      break;
    case "swing": {
      // Hangs from a rope of its own, over the heads of those who cross.
      boards();
      under();
      const up = (t: number) => 1.1 + 3.4 * (2 * t - 1) ** 2;
      for (const s of [-1, 1]) line(s * w, up, 0.15, rope, 4, 10);
      each(2.4, (a, _i, t) => {
        for (const s of [-1, 1]) k.beam("plain", pt(a, s * w, -0.1), pt(a, s * w, up(t)), 0.05, rope, 3);
      });
      break;
    }
    case "truss":
      boards();
      for (const s of [-1, 1]) {
        line(s * w, 0, 0.18, wood, 4);
        line(s * w, 2.1, 0.16, wood, 4);
        const n = Math.round(long / 2.6);
        for (let i = 0; i < n; i++) k.beam("plain", pt(at(i / n), s * w, i % 2 ? 2.1 : 0), pt(at((i + 1) / n), s * w, i % 2 ? 0 : 2.1), 0.12, i % 2 ? IVORY : wood, 4);
      }
      break;
    case "covered": {
      boards();
      under();
      rails(1);
      each(3.2, (a) => {
        for (const s of [-1, 1]) k.beam("plain", pt(a, s * w, 0), pt(a, s * w, 2.4), 0.13, wood, 4);
      });
      const n = Math.round(long / 1.6);
      for (let i = 0; i < n; i++) {
        const [a, c] = [at(i / n), at((i + 1) / n)];
        const col = i % 2 ? cloth : pick(["#7f8f52", "#5f7f86", "#a2703f", "#8c4b3c"], b.seed);
        for (const s of [-1, 1]) {
          k.quad("plain", s > 0 ? [pt(a, w + 0.6, 2.2), pt(c, w + 0.6, 2.3), pt(c, 0, 3.6), pt(a, 0, 3.5)] : [pt(c, -w - 0.6, 2.3), pt(a, -w - 0.6, 2.2), pt(a, 0, 3.5), pt(c, 0, 3.6)], col);
        }
      }
      line(0, 3.55, 0.14, IVORY, 4);
      break;
    }
    default:
      boards();
      under();
      rails(1.05);
  }
  if (b.kind === "thigh") bone(pt(at(0), 0, -0.75), pt(at(0.04), 0, -0.75), 0.9);
  // Where it is tied: two posts at each end, and a lamp.
  for (const t of [0, 1]) {
    const a = at(t);
    for (const s of [-1, 1]) k.tube("plain", [pt(a, s * (w + 0.15), -1.2), pt(a, s * (w + 0.15), 1.7)], [0.24, 0.17], t === s ? IVORY : wood, 5);
    const p = pt(a, w + 0.15, 1.95);
    k.ball("glow", ...p, 0.26, "#ffb258", 6);
    lamps.push({ x: p[0], y: p[1], z: p[2], r: 13, colour: new THREE.Color("#ff9a48"), power: 0.16 });
  }
}
/** Every bridge (or every n-th from `from`, for workers that share them out). */
export function bridges(k: Kit, lamps: Shine[], from = 0, every = 1) {
  for (const b of BRIDGES.filter((_, i) => i % every === from)) {
    bridge(k, b, lamps);
    // People crossing, one or two on most bridges.
    for (let i = 0; i < (dice(b.seed + 0.4) < 0.3 ? 0 : dice(b.seed + 0.8) < 0.6 ? 1 : 2); i++) {
      const p = deck(b, 0.25 + 0.5 * dice(b.seed + i * 1.7));
      person(k, [p[0], p[1] + 0.2, p[2]], COATS[Math.floor(dice(b.seed + i * 2.3) * COATS.length)]);
    }
  }
}
/** The covered bridge under the Ribs, with its cloth over the top; its pieces hang from the ribs themselves. */
export { RIB_STREET };
export function ribStreet(k: Kit, lamps: Shine[]) {
  const n = RIB_STREET.length - 1;
  const frame = (i: number) => {
    const j = Math.min(n - 1, Math.floor(i));
    const f = unit(sub(RIB_STREET[Math.min(n, j + 1)], RIB_STREET[Math.max(0, j - 1)]));
    return { o: lerp3(RIB_STREET[j], RIB_STREET[j + 1], i - j), s: unit(cross(f, [0, 1, 0])) };
  };
  const pt = (i: number, r: number, u: number): V3 => {
    const { o, s } = frame(i);
    return [o[0] + s[0] * r, o[1] + u, o[2] + s[2] * r];
  };
  for (let i = 0; i < n; i++) {
    for (const [a, b, c] of [[-9, -3, "#a06d42"], [-3, 3, "#b0814f"], [3, 9, "#8f6038"]] as const) {
      k.quad("plain", [pt(i, a, 0), pt(i, b, 0), pt(i + 1, b, 0), pt(i + 1, a, 0)], c);
      k.quad("plain", [pt(i + 1, a, -0.5), pt(i + 1, b, -0.5), pt(i, b, -0.5), pt(i, a, -0.5)], "#74492e");
    }
    // People along the street, between the stalls.
    for (let j = 0; j < 4; j++) person(k, pt(i + dice(i * 4.1 + j), (dice(i * 2.9 + j * 1.7) - 0.5) * 9, 0.1), COATS[Math.floor(dice(i + j * 7.7) * COATS.length)]);
    // Shops on both sides, no two of one breadth.
    for (const s of [-1, 1]) {
      const c = CLOTH[(i * 3 + (s > 0 ? 1 : 0)) % CLOTH.length];
      const h = 3.4 + dice(i * 2.2 + s) * 2;
      const P = (e: number, r: number, u: number) => pt(i + e, s * r, u);
      const flip = (q: [V3, V3, V3, V3]): [V3, V3, V3, V3] => (s > 0 ? q : [q[1], q[0], q[3], q[2]]);
      // Review 15: not a bare brown plane 60 m long. Each shop its wall with a door, a window in a frame, shelves of
      // jars, vines on some, a counter, a board over it with its trade, and an awning of cloth strips that sag, sewn
      // edge to edge, tied up to the rib above.
      const Q = (e0: number, e1: number, r: number, u0: number, u1: number, col: string) => k.quad("plain", flip([P(e0, r, u0), P(e1, r, u0), P(e1, r, u1), P(e0, r, u1)]), col);
      Q(0, 1, 9, 0, h, i % 3 ? "#c9a878" : "#bf9a6a");
      Q(0, 1, 8.97, 0, 0.35, "#8a6a48");
      const door = 0.12 + 0.2 * dice(i * 3.1 + s);
      Q(door, door + 0.26, 8.95, 0, 2.1, "#3a2414");
      // a curtain drawn half across the doorway, in the house's colour
      Q(door + 0.1, door + 0.26, 8.93, 0.15, 2.05, CLOTH[(i * 5 + (s > 0 ? 2 : 4)) % CLOTH.length]);
      Q(door - 0.03, door + 0.29, 8.93, 2.1, 2.3, "#6b4a2e");
      const win = door > 0.22 ? 0.06 : 0.66;
      // inside the window a lit room: a warm back wall, a lamp, a jar on the sill (review 17: no black holes)
      Q(win, win + 0.22, 8.95, 1.2, 2.1, "#5a3a24");
      k.quad("glow", flip([P(win + 0.08, 8.94, 1.45), P(win + 0.12, 8.94, 1.45), P(win + 0.12, 8.94, 1.75), P(win + 0.08, 8.94, 1.75)]), "#ffcf70");
      k.ball("plain", ...P(win + 0.17, 8.85, 1.3), 0.12, "#b87333", 5);
      for (const [a, b] of [[1.15, 1.2], [2.1, 2.15]] as const) Q(win - 0.02, win + 0.24, 8.92, a, b, "#e8dcc0");
      const shelf = win > 0.5 ? 0.12 : 0.62;
      for (const u of [1.1, 1.7]) {
        k.quad("plain", flip([P(shelf, 8.6, u), P(shelf + 0.3, 8.6, u), P(shelf + 0.3, 8.97, u), P(shelf, 8.97, u)]), "#6b4a2e");
        for (let j = 0; j < 4; j++) k.ball("plain", ...P(shelf + 0.04 + j * 0.075, 8.78, u + 0.13), 0.12, ["#b87333", "#e0a050", "#5a7a8a", "#a8583a"][(i + j) % 4], 5);
      }
      if (dice(i * 5.3 + s) < 0.4) for (let j = 0; j < 5; j++) {
        const e = 0.1 + j * 0.2 + dice(i + j) * 0.05;
        Q(e, e + 0.035, 8.9, h - 0.6 - dice(i * 2 + j) * 1.6, h, j % 2 ? "#3f6b32" : "#5a8a3a");
      }
      Q(0, 1, 5.6, 0, 1, "#8a5a36");
      k.quad("plain", flip([P(0, 5.5, 1), P(1, 5.5, 1), P(1, 6.1, 1), P(0, 6.1, 1)]), "#a8784a");
      // the board over the counter, its trade painted on it
      const trade = TRADES[Math.floor(dice(i * 7.7 + s * 3.3) * TRADES.length)];
      const board: [V3, V3, V3, V3] = flip([P(0.2, 5.4, h - 1.55), P(0.8, 5.4, h - 1.55), P(0.8, 5.4, h - 1.05), P(0.2, 5.4, h - 1.05)]);
      // read from the street: facing a wall on the right, "on along" is to the left, so the words run back along it
      signPlane(k, trade, (u, v) => P(s > 0 ? 0.8 - u * 0.6 : 0.2 + u * 0.6, 5.36, h - 1.55 + v * 0.5), 0.5 / (0.6 * 3.7), board, "#e8d0a0", "#3a2414");
      // The awning: four strips of cloth sewn edge to edge, held up at the seams by cords and sagging between them, a
      // scalloped hem at the front (review 17: not one flat sheet).
      const base = mix(h - 1, h + 0.6, 0.5);
      for (let j = 0; j < 4; j++) {
        const [e0, e1] = [j / 4, (j + 1) / 4];
        const em = (e0 + e1) / 2;
        const col = j % 2 ? CLOTH[(i * 3 + j + 3 + (s > 0 ? 1 : 0)) % CLOTH.length] : c;
        const sag = 0.55 + 0.2 * dice(i * 4.3 + j + s);
        const row = (e: number, d: number) => (Math.abs(e - em) < 1e-6 ? d : 0);
        const fr = (e: number): V3 => P(e, 4.4, h - 1 - row(e, sag * 0.35));
        const md = (e: number): V3 => P(e, 6.85, base - 0.15 - row(e, sag));
        const bk = (e: number): V3 => P(e, 9.3, h + 0.6);
        for (const [a, b] of [[e0, em], [em, e1]] as const) {
          k.quad("plain", flip([fr(a), fr(b), md(b), md(a)]), col);
          k.quad("plain", flip([md(a), md(b), bk(b), bk(a)]), col);
        }
        k.tri("plain", s > 0 ? [fr(e0), fr(e1), P(em, 4.35, h - 1.45)] : [fr(e1), fr(e0), P(em, 4.35, h - 1.45)], col);
        if (j) k.tube("plain", [P(e0, 4.4, h - 0.98), P(e0, 6.85, base - 0.13), P(e0, 9.3, h + 0.62)], 0.025, "#6a4428", 3);
      }
      k.beam("plain", P(0.02, 4.4, h - 1), P(0.02, 6.5, h + 2.4), 0.03, "#c9a56a", 3);
      if (i % 2 === 0 && s > 0) {
        // bunting across the street
        const span = (t: number): V3 => {
          const [a, b] = [pt(i + 0.5, -4.6, h + 1.4), pt(i + 0.5, 4.6, h + 1.4)];
          return [mix(a[0], b[0], t), mix(a[1], b[1], t) - 0.5 * 4 * t * (1 - t), mix(a[2], b[2], t)];
        };
        for (let j = 0; j < 12; j++) k.beam("plain", span(j / 12), span((j + 1) / 12), 0.015, "#e8dcc0", 3);
        for (let j = 1; j < 12; j++) {
          const p = span(j / 12);
          const q = span((j + 0.6) / 12);
          k.tri("plain", [p, q, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 0.45, (p[2] + q[2]) / 2]], CLOTH[(i + j) % CLOTH.length]);
        }
      }
      if (i % 2) {
        const p = P(0.5, 5, h - 1.3);
        k.ball("glow", ...p, 0.3, "#ffb258", 6);
        lamps.push({ x: p[0], y: p[1], z: p[2], r: 16, colour: new THREE.Color("#ff9a48"), power: 0.22 });
      }
    }
  }
  // It hangs from each pair of ribs by six ropes.
  for (let j = 0; j < RIBS.length; j++) {
    const r = RIBS[j];
    const i = Math.min(n, r.n * 3);
    for (const [q, u] of [[8, 13], [9, 8.8], [14, 9.2]] as const) k.beam("plain", r.pts[q], pt(i, r.side * u, -0.2), 0.2, "#c9a56a", 4);
  }
}

/**
 * The street of each tower: from terrace to terrace, a stair cut up the face of the mass above, turning a quarter of the
 * way round it as it climbs, never round and round. Treads are built out where the face falls back; a rope rail.
 */
export function stairs(k: Kit) {
  // A quad whose face turns towards `want`.
  const face = (q: [V3, V3, V3, V3], want: P3, c: string) => {
    const [a, b, d] = [sub(q[1], q[0]), sub(q[2], q[1]), want];
    const n = cross(a, b);
    k.quad("plain", n[0] * d[0] + n[1] * d[1] + n[2] * d[2] >= 0 ? q : [q[3], q[2], q[1], q[0]], c);
  };
  for (const s of STAIRS) {
    const b = ROCK[s.ends[0]].bodies[s.body];
    // Out from the mass's axis at each tread: the inner edge is cut into the rock, the outer edge is the drop.
    const out = s.pts.map((p): P3 => {
      const c = place(b, [0, p[1], 0]);
      const l = Math.hypot(p[0] - c[0], p[2] - c[2]) || 1;
      return [(p[0] - c[0]) / l, 0, (p[2] - c[2]) / l];
    });
    const side = (i: number, r: number, y: number): V3 => [s.pts[i][0] + out[i][0] * r, y, s.pts[i][2] + out[i][2] * r];
    for (let i = 0; i < s.pts.length - 1; i++) {
      const [y0, y1] = [s.pts[i][1], s.pts[i + 1][1]];
      const ahead = sub(s.pts[i + 1], s.pts[i]);
      const c = i % 9 < 1 ? "#8e5338" : "#a4603f";
      // The riser, facing down the stair, then the tread on top of it.
      face([side(i, -1.8, y0 - 0.05), side(i, 1.2, y0 - 0.05), side(i, 1.2, y1), side(i, -1.8, y1)], [-ahead[0], 0, -ahead[2]], "#7f4a31");
      face([side(i, -1.8, y1), side(i, 1.2, y1), side(i + 1, 1.2, y1), side(i + 1, -1.8, y1)], [0, 1, 0], c);
      // The stair's outer face, down to the rock below it.
      face([side(i, 1.2, y1), side(i + 1, 1.2, y1), side(i + 1, 1.2, y1 - 0.6), side(i, 1.2, y0 - 0.6)], out[i], "#8a5238");
    }
    // A rail post every few steps.
    for (let i = 0; i < s.pts.length; i += 12) {
      const q = side(i, 1.05, s.pts[i][1]) as P3;
      k.beam("plain", q, [q[0], q[1] + 1.4, q[2]], 0.07, "#6b4a2e", 3);
    }
  }
}
/** Mast by mast: a tripod on the crown, its wheel, and the sandbags that pull. */
export function eggline(k: Kit, lamps: Shine[]) {
  for (const id of MASTED) {
    const b = ROCK[id].bodies[ROCK[id].crown];
    const foot = place(b, [0, crownAt(b, 0, 0), 0]);
    const head: P3 = [foot[0], foot[1] + 9, foot[2]];
    for (let i = 0; i < 3; i++) {
      const q = (i / 3) * TAU + b.seed;
      const r = Math.min(3.2, b.r * 0.3);
      k.tube("plain", [[foot[0] + sin(q) * r, foot[1] - 0.5, foot[2] + cos(q) * r], head], [0.45, 0.32], IVORY, 6);
    }
    k.hoop("plain", head[0], head[1], head[2], 1.1, 0.2, "#7a4a2a", false, 14);
    k.beam("plain", [head[0] + 0.9, head[1], head[2]], [head[0] + 0.9, head[1] - 5, head[2]], 0.08, "#c9a56a", 3);
    k.ball("plain", head[0] + 0.9, head[1] - 5.6, head[2], 0.75, "#b08a55", 7, 1.2);
    k.lid("plain", [[head[0], head[1] + 3.6, head[2]], [head[0], head[1] + 2.2, head[2]], [head[0] + 3.2, head[1] + 2.9, head[2]]], "#eda323");
    k.beam("plain", head, [head[0], head[1] + 3.7, head[2]], 0.12, IVORY, 4);
    lamps.push({ x: head[0], y: head[1], z: head[2], r: 20, colour: new THREE.Color("#ffc060"), power: 0.25 });
    k.ball("glow", head[0], head[1] + 0.5, head[2], 0.42, "#ffd070", 7);
  }
  for (const r of RUNS) {
    // Two ropes: the one that carries, and the one that draws.
    k.tube("plain", hang(r.rope.a, r.rope.b, r.rope.sag, 14), 0.3, "#f0d9a0", 5);
    const lower = (p: P3): P3 => [p[0], p[1] - 0.95, p[2]];
    k.tube("plain", hang(lower(r.rope.a), lower(r.rope.b), r.rope.sag * 1.25, 12), 0.13, "#8a5a36", 3);
  }
}
/** What glides on it: the basket at 0,0,0 hangs under the rope. */
export function basket(k: Kit, load: string) {
  k.beam("plain", [0, 0.25, 0], [0, -1.6, 0], 0.09, "#5a3524", 4);
  k.hoop("plain", 0, 0.12, 0, 0.32, 0.1, "#d9a94a", true, 10);
  k.lathe("plain", 0, -3.6, 0, [[0.3, 0], [1.05, 0.5], [1.2, 1.2], [1.02, 1.35], [0.8, 1.1], [0, 1.05]], 12, ["#a06d42", "#c49a62", "#8a5a36", "#f3e6cd", "#f3e6cd"]);
  for (let i = 0; i < 4; i++) {
    const q = (i / 4) * TAU + 0.4;
    k.beam("plain", [cos(q) * 1.1, -2.4, sin(q) * 1.1], [0, -1.2, 0], 0.05, "#5a3524", 3);
  }
  k.lathe("plain", 1.15, -2.95, 0, [[0.26, 0], [0.17, 0.2], [0.12, 0.42], [0.01, 0.5]], 7, "#e0a83c");
  if (load === "shell" || load === "dust") k.dome("plain", 0, -2.6, 0, 0.85, load === "dust" ? 0.9 : 0.55, load === "dust" ? "#f7d9c0" : "#e8855a", 9);
}
export function egg(k: Kit) {
  k.lathe("glow", 0, -2.85, 0, Array.from({ length: 11 }, (_, i): [number, number] => {
    const t = i / 10;
    return [0.72 * sin(Math.PI * Math.pow(t, 0.85)), t * 1.95];
  }), 14, "#ffffff");
}
export { ropeAt, STOPS, mix };
/** The gangways onto the skins: planks across two stringers, a rope rail on posts (ways.ts GANGWAYS). */
export function gangways(k: Kit) {
  for (const g of [...GANGWAYS, ...RIB_STAIRS, ...GALLERIES]) {
    const [a, b] = [g.pts[0], g.pts[g.pts.length - 1]];
    // level, seen from above: treads lie flat, and where it climbs each is one step (0.22) above the last
    const flat = unit([b[0] - a[0], 0, b[2] - a[2]]);
    const s = unit(cross(flat, [0, 1, 0]));
    const along = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const n = Math.max(2, Math.round(along / 0.9), Math.ceil(Math.abs(b[1] - a[1]) / 0.22));
    const run = along / n;
    for (let i = 0; i < n; i++) {
      const m = lerp3(a, b, (i + 0.5) / n);
      const [p, q] = [add(m, s, -1.1), add(m, s, 1.1)];
      const h = run * 0.48;
      k.quad("plain", [add(p, flat, -h), add(q, flat, -h), add(q, flat, h), add(p, flat, h)], i % 5 ? "#9a6a40" : "#7f5532");
      if (i < n - 1) {
        // the riser up (or down) to the next tread
        const y2 = lerp3(a, b, (i + 1.5) / n)[1];
        const [p2, q2] = [add(add(p, flat, h), [0, 0, 0]), add(add(q, flat, h), [0, 0, 0])];
        k.quad("plain", [p2, q2, [q2[0], y2, q2[2]], [p2[0], y2, p2[2]]], "#6b4a2e");
      }
    }
    for (const sd of [1, -1]) {
      k.beam("plain", add(add(a, s, sd * 1.05), [0, -0.15, 0]), add(add(b, s, sd * 1.05), [0, -0.15, 0]), 0.12, "#6b4a2e", 4);
      const np = Math.max(2, Math.ceil(far(a, b) / 4));
      const posts = Array.from({ length: np + 1 }, (_, i) => add(lerp3(a, b, i / np), s, sd * 1.05));
      for (const p of posts) k.beam("plain", p, add(p, [0, 1.2, 0], 1), 0.06, "#6b4a2e", 4);
      k.tube("plain", posts.map((p) => add(p, [0, 1.15, 0])), 0.05, "#c9a56a", 4);
    }
  }
}
