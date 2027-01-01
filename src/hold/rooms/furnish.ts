/**
 * Furniture of Northhold, in room units (one is a metre), standing on y 0 and looking to +z. Every piece is as big as
 * the people it is made for (`FIT`): a gnome's chair is a child's, an elf's bed is long. What each people makes looks
 * its own: humans join larch and felt, dwarves cut stone and bind it with iron, gnomes bend copper and add a lever to
 * everything, snow elves carve pale wood and set ice in it. Wealth is the terrace's: rough below, painted in the middle,
 * carved, copper and tusk above. Nothing that turns stands without what drives it: a treadle, a crank, a weight.
 */
import { dice } from "../base";
import type { Kit, V3 } from "../kit";
import type { Folk } from "../land";
import { BASALT, BONE, COLD, COPPER, IRON, LARCH, PATINA, shade } from "../rock";

/** How tall each people is next to a human, and so how big what they use is. */
export const FIT: Record<Folk, number> = { human: 1, dwarf: 0.74, gnome: 0.62, elf: 1.16 };
/** Bodies in room units, from the figures (`figure.ts`: a world unit is two metres). */
export const HIGH: Record<Folk, number> = { human: 1.84, dwarf: 1.32, gnome: 1.1, elf: 2.16 };
/** How high one sits, by who sits: the seat of a chair. */
export const SEAT: Record<Folk, number> = { human: 0.46, dwarf: 0.36, gnome: 0.3, elf: 0.54 };

export interface Hand {
  folk: Folk;
  /** 0 Northfoot, 1 Northleg, 2 Northbod, 3 Northhead */
  tier: number;
  seed: number;
}
export const q = (h: Hand, n: number) => dice(h.seed * 1.37 + n * 7.1);
export const pick = <T>(list: readonly T[], h: Hand, n: number) => list[Math.floor(q(h, n) * list.length) % list.length];

/** Wood by people and wealth. */
export const wood = (h: Hand) =>
  h.folk === "elf"
    ? ["#c8c0b0", "#d8d0c4", "#e4dccc", "#eae6dc"][Math.min(3, h.tier)]
    : h.folk === "dwarf"
      ? ["#6a4a34", "#5a3e2c", "#4a3226", "#3e2a20"][Math.min(3, h.tier)]
      : h.folk === "gnome"
        ? ["#9a6a40", "#a8743e", "#b07a40", "#b8823e"][Math.min(3, h.tier)]
        : [LARCH, "#7a5236", "#5e3c2a", "#4a2e22"][Math.min(3, h.tier)];
/** Felt and cloth. */
export const FELT = ["#a8503a", "#3f6a7a", "#c49a4a", "#5a7a4a", "#7a4a6a", "#d8c8a0", "#2f4a7a", "#8a2a3a"];
export const cloth = (h: Hand, n = 0) => shade(pick(FELT, h, 40 + n), h.tier ? 1 : 0.82);
/** Metal fittings: iron below, copper in the middle and above, tusk and copper at the top. */
export const fitting = (h: Hand) => (h.tier === 0 ? IRON : COPPER);
const TUSK = BONE;

/** Draws `draw` at a spot on the floor, sized for the people who use it, and names it. */
export const put = (k: Kit, name: string, x: number, z: number, face: number, s: number, draw: () => void) =>
  k.at(x, 0, z, face, () => k.thing(name, draw), s);

// ── seats and tables ──────────────────────────────────────────────────────
export function chair(k: Kit, h: Hand, x: number, z: number, face: number, folk: Folk = h.folk) {
  const s = FIT[folk];
  const w = wood(h);
  put(k, "chair", x, z, face, s, () => {
    const seat = SEAT.human;
    if (folk === "dwarf") {
      // A block of stone with a fur on it.
      k.box("stone", 0, 0, 0, 0.56, seat, 0.5, shade(BASALT[2], 1.6));
      k.box("plain", 0, seat, 0.02, 0.6, 0.06, 0.52, "#8a6a4a");
      k.box("stone", 0, seat, -0.22, 0.56, 0.5, 0.12, shade(BASALT[2], 1.5));
    } else if (folk === "gnome") {
      // On a spring, with a lever that sets its height.
      k.drum("gold", 0, 0, 0, 0.18, 0.04, 10, COPPER);
      k.lathe("gold", 0, 0.04, 0, [[0.06, 0], [0.06, seat - 0.06]], 7, COPPER);
      k.drum("plain", 0, seat - 0.06, 0, 0.22, 0.07, 12, cloth(h, 2));
      k.beam("gold", [0.06, 0.2, 0], [0.24, 0.32, 0.08], 0.012, COPPER, 4);
      k.ball("plain", 0.24, 0.32, 0.08, 0.03, "#a83a3a", 5);
    } else if (folk === "elf") {
      // Tall and thin, its back a fan of pale wood.
      for (const [a, b] of [[-0.2, -0.18], [0.2, -0.18], [-0.2, 0.18], [0.2, 0.18]]) k.beam("plain", [a, 0, b], [a * 0.9, seat, b * 0.9], 0.02, w, 4);
      k.box("plain", 0, seat, 0, 0.44, 0.04, 0.42, w);
      for (let i = 0; i < 5; i++) k.beam("plain", [-0.16 + i * 0.08, seat, -0.19], [(-0.16 + i * 0.08) * 1.5, seat + 0.62, -0.25], 0.012, w, 3);
      k.box("plain", 0, seat + 0.04, 0, 0.4, 0.03, 0.38, "#dfe8f0");
    } else {
      for (const [a, b] of [[-0.2, -0.18], [0.2, -0.18], [-0.2, 0.18], [0.2, 0.18]]) k.box("plain", a, 0, b, 0.05, seat, 0.05, w);
      k.box("plain", 0, seat, 0, 0.46, 0.05, 0.44, w);
      k.box("plain", 0, seat, -0.2, 0.44, 0.48, 0.04, shade(w, 0.9));
      if (h.tier) k.box("plain", 0, seat + 0.05, 0.01, 0.4, 0.04, 0.38, cloth(h, 3));
    }
  });
}
export function stool(k: Kit, h: Hand, x: number, z: number, folk: Folk = h.folk) {
  put(k, "stool", x, z, 0, FIT[folk], () => {
    const w = wood(h);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      k.beam("plain", [Math.sin(a) * 0.16, 0, Math.cos(a) * 0.16], [Math.sin(a) * 0.1, SEAT.human + 0.12, Math.cos(a) * 0.1], 0.022, w, 4);
    }
    k.drum("plain", 0, SEAT.human + 0.1, 0, 0.17, 0.05, 9, w);
  });
}
export function bench(k: Kit, h: Hand, x: number, z: number, face: number, long: number, folk: Folk = h.folk) {
  put(k, "bench", x, z, face, FIT[folk], () => {
    const w = wood(h);
    if (folk === "dwarf") k.box("stone", 0, 0, 0, long, SEAT.human, 0.42, shade(BASALT[1], 1.5));
    else {
      k.box("plain", 0, SEAT.human - 0.06, 0, long, 0.06, 0.34, w);
      for (const s of [-1, 1]) k.box("plain", s * (long / 2 - 0.12), 0, 0, 0.06, SEAT.human - 0.06, 0.3, shade(w, 0.85));
    }
  });
}
/** A table, long or round, and how high it is for its people. */
export function table(k: Kit, h: Hand, x: number, z: number, face: number, w: number, d: number, round = false, folk: Folk = h.folk) {
  put(k, "table", x, z, face, FIT[folk], () => {
    const top = 0.74;
    const c = wood(h);
    if (round) {
      k.drum("plain", 0, top - 0.05, 0, w / 2, 0.05, 18, c);
      k.lathe("plain", 0, 0, 0, [[0.22, 0], [0.06, 0.1], [0.06, top - 0.05]], 8, shade(c, 0.85));
    } else if (folk === "dwarf") {
      k.box("stone", 0, top - 0.1, 0, w, 0.1, d, shade(BASALT[2], 1.55));
      for (const s of [-1, 1]) k.box("stone", s * (w / 2 - 0.2), 0, 0, 0.26, top - 0.1, d * 0.7, shade(BASALT[2], 1.4));
    } else {
      k.box("plain", 0, top - 0.06, 0, w, 0.06, d, c);
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.box("plain", a * (w / 2 - 0.08), 0, b * (d / 2 - 0.08), 0.07, top - 0.06, 0.07, shade(c, 0.85));
    }
    if (h.tier >= 1 && !round) k.box("plain", 0, top, 0, w * 0.86, 0.008, d * 0.34, h.tier >= 2 ? "#e8e0cc" : cloth(h, 5));
  });
}
/** What lies on a table: bowls, mugs, a loaf, a candle. */
export function laid(k: Kit, h: Hand, x: number, z: number, w: number, d: number, folk: Folk = h.folk) {
  const s = FIT[folk];
  const n = Math.max(2, Math.round(w / 0.6));
  k.at(x, 0.74 * s, z, 0, () => {
    for (let i = 0; i < n; i++) {
      const u = (i - (n - 1) / 2) * (w / n);
      for (const side of [-1, 1]) {
        if (q(h, i * 3 + side) < 0.3) continue;
        k.lathe("plain", u, 0, side * d * 0.3, [[0.04, 0], [0.07, 0.04], [0.08, 0.05]], 7, h.tier >= 2 ? "#e8e4dc" : "#a87850");
        if (q(h, i + 11) > 0.5) k.drum("plain", u + 0.1, 0, side * d * 0.2, 0.035, 0.1, 6, h.tier ? COPPER : "#7a5a3a");
      }
    }
    k.lathe("plain", 0, 0, 0, [[0.03, 0], [0.025, 0.16]], 5, "#efe4c8");
    k.lathe("glow", 0, 0.16, 0, [[0.012, 0], [0, 0.05]], 4, "#ffc070");
  }, s);
}

// ── beds ──────────────────────────────────────────────────────────────────
/** A bed for one of a people, its head against the wall behind (-z). Its middle is where the sleeper lies. */
export function bed(k: Kit, h: Hand, x: number, z: number, face: number, folk: Folk = h.folk, two = false) {
  const s = FIT[folk];
  const quilt = cloth(h, 7);
  put(k, "bed", x, z, face, s, () => {
    const W = two ? 1.5 : 0.95;
    const L = 2.05;
    const c = wood(h);
    if (folk === "dwarf") {
      // In a niche of stone, short and very wide, under furs.
      k.box("stone", 0, 0, 0, W + 0.5, 0.42, L, shade(BASALT[2], 1.4));
      k.box("stone", 0, 0, -L / 2 - 0.15, W + 0.7, 1.4, 0.3, shade(BASALT[2], 1.3));
      k.box("plain", 0, 0.42, 0.05, W + 0.3, 0.16, L - 0.2, "#7a5a40");
      k.box("plain", 0, 0.58, 0.25, W + 0.36, 0.06, L * 0.6, shade(quilt, 0.9));
      k.box("plain", 0, 0.58, -L / 2 + 0.3, W * 0.8, 0.12, 0.3, BONE);
    } else if (folk === "gnome") {
      // A box with a lid that opens, up a ladder, so the floor stays free.
      k.box("plain", 0, 0, 0, W, 0.9, L, c);
      k.box("plain", 0, 0.9, 0.05, W - 0.08, 0.12, L - 0.15, quilt);
      k.box("plain", 0, 0.9, -L / 2 + 0.25, W * 0.7, 0.14, 0.28, BONE);
      for (let i = 0; i < 4; i++) k.beam("gold", [W / 2 + 0.05, i * 0.24 + 0.1, L / 2 - 0.1], [W / 2 + 0.05, i * 0.24 + 0.1, L / 2 - 0.4], 0.02, COPPER, 4);
      k.beam("gold", [-W / 2, 0.92, -L / 2], [-W / 2, 1.5, -L / 2 + 0.3], 0.02, COPPER, 4);
    } else if (folk === "elf") {
      // Low and long, of pale wood, under white fur, with a crystal at its head.
      k.box("plain", 0, 0, 0, W, 0.28, L + 0.2, c);
      k.box("plain", 0, 0.28, 0, W - 0.04, 0.12, L + 0.1, "#eef2f6");
      k.box("plain", 0, 0.4, 0.2, W + 0.06, 0.05, L * 0.62, shade(quilt, 1.15));
      k.box("plain", 0, 0, -L / 2 - 0.12, W + 0.1, 0.9, 0.06, c);
      k.tube("ice", [[0, 0.9, -L / 2 - 0.1], [0, 1.15, -L / 2 - 0.1], [0, 1.3, -L / 2 - 0.08]], [0.05, 0.04, 0.005], COLD, 5);
    } else {
      k.box("plain", 0, 0, 0, W + 0.1, 0.34, L + 0.1, c);
      k.box("plain", 0, 0.34, 0, W, 0.16, L, "#e8dcc4");
      k.box("plain", 0, 0.5, 0.25, W + 0.04, 0.06, L * 0.62, quilt);
      k.box("plain", 0, 0.5, -L / 2 + 0.26, W * 0.75, 0.1, 0.3, "#f0e8d8");
      k.box("plain", 0, 0, -L / 2 - 0.04, W + 0.14, h.tier ? 1.2 : 0.9, 0.08, shade(c, 0.9));
      if (h.tier >= 2)
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.beam("plain", [sx * (W / 2 + 0.03), 0, sz * (L / 2 + 0.03)], [sx * (W / 2 + 0.03), 1.9, sz * (L / 2 + 0.03)], 0.03, shade(c, 0.85), 5);
    }
  });
}
/** Two beds one over the other, for labourers, guards and miners. */
export function bunk(k: Kit, h: Hand, x: number, z: number, face: number, folk: Folk = h.folk) {
  put(k, "bunk", x, z, face, FIT[folk], () => {
    const c = h.folk === "dwarf" ? IRON : wood(h);
    for (const [a, b] of [[-0.48, -1], [0.48, -1], [0.48, 1], [-0.48, 1]]) k.box(h.folk === "dwarf" ? "metal" : "plain", a, 0, b, 0.06, 1.75, 0.06, c);
    for (const y of [0.3, 1.2]) {
      k.box("plain", 0, y, 0, 0.96, 0.06, 2, shade(c, 0.9));
      k.box("plain", 0, y + 0.06, 0, 0.9, 0.12, 1.94, "#c8b898");
      k.box("plain", 0, y + 0.18, 0.3, 0.92, 0.04, 1.2, cloth(h, Math.round(y * 10)));
    }
  });
}

// ── fire, light and water ─────────────────────────────────────────────────
/** A hearth against the wall behind: stones below, a tiled stove in the middle, a carved fireplace with copper above. */
export function hearth(k: Kit, h: Hand, x: number, z: number, face: number, wide = 1.4, rock = false) {
  put(k, "hearth", x, z, face, 1, () => {
    if (rock || h.folk === "dwarf") {
      // Cut into the rock: an arch, the fire in it, a slab over it.
      k.box("stone", 0, 0, -0.35, wide + 0.6, 1.5, 0.5, shade(BASALT[3], 1.35));
      k.box("stone", 0, 1.5, -0.3, wide + 0.9, 0.2, 0.7, shade(BASALT[2], 1.5));
      k.box("stone", 0, 0, -0.08, wide, 0.9, 0.06, "#1c1614");
    } else if (h.tier === 0) {
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI;
        k.ball("stone", Math.cos(a) * wide * 0.45, 0.1, Math.sin(a) * 0.4 - 0.05, 0.16, shade("#7a7670", 0.9 + q(h, i) * 0.3), 6, 0.7);
      }
      k.lathe("plain", 0, 1.6, -0.3, [[wide * 0.6, 0], [wide * 0.25, 0.9], [wide * 0.2, 1.6]], 6, "#6a5a4a");
    } else if (h.tier === 1) {
      // A stove of painted tiles, big enough to sleep on top of.
      k.box("stone", 0, 0, -0.2, wide, 1.4, 0.8, "#d8cfc0");
      for (let i = 0; i < 4; i++) k.box("plain", 0, 0.2 + i * 0.32, 0.21, wide * 0.96, 0.02, 0.02, pick(["#3f5a86", "#5fa391", "#a8503a"], h, 3));
      k.box("stone", 0, 1.4, -0.2, wide * 1.04, 0.1, 0.84, "#c8bfb0");
      k.box("metal", 0, 0.25, 0.2, 0.42, 0.36, 0.04, IRON);
    } else {
      k.box("stone", 0, 0, -0.3, wide + 0.7, 1.35, 0.55, "#d8d2c4");
      k.box("stone", 0, 1.35, -0.26, wide + 1, 0.14, 0.7, "#e4ded0");
      k.box("stone", 0, 0, -0.04, wide, 0.95, 0.04, "#1c1614");
      k.lathe("gold", 0, 1.5, -0.3, [[wide * 0.5, 0], [wide * 0.18, 0.7], [wide * 0.15, 1.1]], 8, COPPER);
      for (const s of [-1, 1]) k.box("stone", s * (wide / 2 + 0.18), 0, 0, 0.18, 1.35, 0.18, "#cfc8b8");
    }
    // The fire, and logs on it.
    k.lathe("glow", 0, 0.05, 0.02, [[0.32, 0], [0.18, 0.22], [0, 0.42]], 6, "#ff8a3a");
    for (const s of [-1, 1]) k.beam("plain", [s * 0.3, 0.06, 0.1], [-s * 0.1, 0.12, -0.1], 0.06, "#5a3a24", 5);
    k.beam("metal", [-0.4, 0.75, 0], [0.4, 0.75, 0], 0.015, IRON, 4);
    k.lathe("metal", 0, 0.3, 0, [[0.16, 0], [0.2, 0.12], [0.16, 0.26], [0.13, 0.28]], 8, "#3a3634");
  });
}
/** A lamp hung from the ceiling: horn below, painted iron in the middle, crystal above. */
export function lamp(k: Kit, h: Hand, x: number, z: number, ceiling: number) {
  k.at(x, ceiling, z, 0, () => {
    const drop = Math.min(0.7, ceiling * 0.25);
    k.beam("metal", [0, 0, 0], [0, -drop, 0], 0.01, IRON, 3);
    if (h.folk === "elf" || h.tier >= 2) k.tube("ice", [[0, -drop, 0], [0, -drop - 0.18, 0], [0, -drop - 0.32, 0]], [0.04, 0.07, 0.005], h.tier >= 2 ? "#ffe0b0" : COLD, 6);
    else k.lathe("glow", 0, -drop - 0.2, 0, [[0.05, 0], [0.11, 0.06], [0.08, 0.18], [0, 0.2]], 6, "#ffbf72");
  });
}
export function barrel(k: Kit, x: number, z: number, s = 1, col = "#8a6038") {
  put(k, "barrel", x, z, 0, s, () => {
    k.lathe("plain", 0, 0, 0, [[0.26, 0], [0.31, 0.38], [0.26, 0.76], [0, 0.76]], 10, col);
    for (const y of [0.12, 0.64]) k.hoop("metal", 0, y, 0, 0.29, 0.012, IRON, false, 12);
  });
}
export function crate(k: Kit, x: number, z: number, face = 0, s = 1, col = "#a07a50") {
  put(k, "crate", x, z, face, s, () => {
    k.box("plain", 0, 0, 0, 0.6, 0.5, 0.6, col);
    k.box("plain", 0, 0.5, 0, 0.62, 0.02, 0.1, shade(col, 0.8));
  });
}
export function sacks(k: Kit, h: Hand, x: number, z: number, n = 3) {
  put(k, "sacks", x, z, 0, 1, () => {
    for (let i = 0; i < n; i++) k.ball("plain", (i - (n - 1) / 2) * 0.42, 0.24, (q(h, i) - 0.5) * 0.2, 0.26, "#c8b48c", 7, 1.1);
  });
}
/** Shelves on the wall behind, with whatever is sold or kept there. */
export function shelves(k: Kit, h: Hand, x: number, z: number, face: number, w: number, high: number, goods: readonly string[], name = "shelves") {
  put(k, name, x, z, face, 1, () => {
    const c = wood(h);
    k.box("plain", 0, 0, -0.18, w, high, 0.04, shade(c, 0.8));
    for (const s of [-1, 1]) k.box("plain", s * (w / 2 - 0.02), 0, 0, 0.04, high, 0.38, c);
    const rows = Math.max(2, Math.round(high / 0.45));
    for (let r = 0; r < rows; r++) {
      const y = 0.2 + (r * (high - 0.3)) / (rows - 1);
      k.box("plain", 0, y - 0.03, 0, w - 0.06, 0.03, 0.36, c);
      if (r === rows - 1) continue;
      const n = Math.floor(w / 0.18);
      for (let i = 0; i < n; i++) {
        if (q(h, r * 31 + i) < 0.22) continue;
        const col = goods[(r * 7 + i) % goods.length];
        const gx = -w / 2 + 0.12 + i * ((w - 0.24) / Math.max(1, n - 1));
        const kind = Math.floor(q(h, r * 13 + i * 3) * 3);
        if (kind === 0) k.lathe("plain", gx, y, 0, [[0.06, 0], [0.07, 0.12], [0.03, 0.2], [0.03, 0.24]], 6, col);
        else if (kind === 1) k.box("plain", gx, y, 0, 0.12, 0.2 + q(h, i) * 0.1, 0.2, col);
        else k.ball("plain", gx, y + 0.08, 0, 0.08, col, 6);
      }
    }
  });
}
export function counter(k: Kit, h: Hand, x: number, z: number, face: number, w: number) {
  put(k, "counter", x, z, face, 1, () => {
    const c = wood(h);
    k.box(h.folk === "dwarf" ? "stone" : "plain", 0, 0, 0, w, 1.0, 0.6, h.folk === "dwarf" ? shade(BASALT[1], 1.5) : c);
    k.box("plain", 0, 1.0, 0.02, w + 0.08, 0.05, 0.68, shade(c, 1.15));
    if (h.tier >= 1) k.box("gold", 0, 0.5, 0.31, w, 0.04, 0.02, COPPER);
    if (h.folk === "gnome") {
      // A bell on a spring, and a lever that rings it from behind.
      k.lathe("gold", w * 0.35, 1.05, 0.1, [[0.07, 0], [0.06, 0.05], [0, 0.09]], 8, "#e0b060");
      k.beam("gold", [w * 0.35, 1.05, -0.2], [w * 0.35, 1.3, -0.25], 0.012, COPPER, 4);
    }
  });
}
/** Scales on the counter, a strongbox under it, a ledger beside them. */
export function till(k: Kit, _h: Hand, x: number, z: number, face: number) {
  put(k, "scales", x, z, face, 1, () => {
    k.beam("gold", [0, 1.05, 0], [0, 1.45, 0], 0.012, COPPER, 4);
    k.beam("gold", [-0.2, 1.45, 0], [0.2, 1.45, 0], 0.01, COPPER, 4);
    for (const s of [-1, 1]) k.drum("gold", s * 0.2, 1.22, 0, 0.07, 0.02, 8, COPPER);
    k.box("plain", 0.4, 1.05, 0.05, 0.3, 0.05, 0.22, "#7a2a2a");
  });
}
/** Wares on a table, for the market and the shop. `goods` are their colours. */
export function display(k: Kit, h: Hand, x: number, z: number, face: number, w: number, goods: readonly string[]) {
  put(k, "display", x, z, face, 1, () => {
    const c = wood(h);
    k.box("plain", 0, 0, 0, w, 0.82, 0.7, c);
    if (h.tier >= 1) {
      k.box("glass", 0, 0.82, 0, w - 0.05, 0.3, 0.65, "#d8f0ff");
      k.box("gold", 0, 1.12, 0, w, 0.02, 0.7, COPPER);
    }
    const n = Math.max(2, Math.floor(w / 0.22));
    for (let i = 0; i < n; i++) k.ball("plain", -w / 2 + 0.14 + (i * (w - 0.28)) / Math.max(1, n - 1), 0.88, (q(h, i * 3) - 0.5) * 0.3, 0.05 + q(h, i) * 0.03, goods[i % goods.length], 6);
  });
}
/** A rug of felt with a pattern of its people. */
export function rug(k: Kit, h: Hand, x: number, z: number, face: number, w: number, d: number) {
  put(k, "rug", x, z, face, 1, () => {
    k.box("plain", 0, 0.004, 0, w, 0.012, d, cloth(h, 9));
    k.box("plain", 0, 0.008, 0, w * 0.78, 0.012, d * 0.7, cloth(h, 10));
    k.box("plain", 0, 0.012, 0, w * 0.3, 0.012, d * 0.3, h.folk === "elf" ? "#e8f0f8" : TUSK);
  });
}
export function chest(k: Kit, h: Hand, x: number, z: number, face: number) {
  put(k, "chest", x, z, face, FIT[h.folk], () => {
    const c = wood(h);
    k.box("plain", 0, 0, 0, 0.9, 0.5, 0.5, c);
    k.box("plain", 0, 0.5, 0, 0.92, 0.12, 0.52, shade(c, 1.1));
    for (const s of [-0.3, 0.3]) k.box("metal", s, 0, 0.26, 0.05, 0.6, 0.02, fitting(h));
  });
}
export function wardrobe(k: Kit, h: Hand, x: number, z: number, face: number) {
  put(k, "wardrobe", x, z, face, FIT[h.folk], () => {
    const c = wood(h);
    k.box("plain", 0, 0, 0, 1.1, 1.95, 0.55, c);
    k.box("plain", 0, 1.95, 0, 1.2, 0.08, 0.6, shade(c, 1.1));
    k.box("plain", 0, 0.1, 0.28, 0.01, 1.75, 0.01, shade(c, 0.6));
    for (const s of [-1, 1]) k.ball("gold", s * 0.07, 1.0, 0.29, 0.025, fitting(h), 5);
  });
}
export function bookcase(k: Kit, h: Hand, x: number, z: number, face: number, w: number, high = 2.1) {
  shelves(k, h, x, z, face, w, high, ["#7a2a2a", "#2a4a6a", "#4a5a2a", "#6a4a2a", "#3a2a4a", "#a8843a", "#5a2a2a"], "books");
}
export function desk(k: Kit, h: Hand, x: number, z: number, face: number, w = 1.3) {
  put(k, "desk", x, z, face, FIT[h.folk], () => {
    const c = wood(h);
    k.box("plain", 0, 0.72, 0, w, 0.05, 0.7, c);
    for (const s of [-1, 1]) k.box("plain", s * (w / 2 - 0.22), 0, 0, 0.4, 0.72, 0.66, shade(c, 0.9));
    k.box("plain", -0.1, 0.77, 0.05, 0.42, 0.04, 0.3, "#efe4c8");
    k.drum("plain", 0.35, 0.77, -0.1, 0.04, 0.08, 6, "#1c1c24");
    k.beam("plain", [0.35, 0.85, -0.1], [0.4, 1.02, -0.14], 0.006, "#f0f0f0", 3);
  });
}
export function wash(k: Kit, h: Hand, x: number, z: number, face: number) {
  put(k, "washstand", x, z, face, FIT[h.folk], () => {
    k.box("plain", 0, 0, 0, 0.6, 0.8, 0.45, wood(h));
    k.lathe("plain", 0, 0.8, 0, [[0.08, 0], [0.2, 0.08], [0.22, 0.12]], 10, h.tier >= 2 ? "#e8e4dc" : "#a87850");
    k.lathe("plain", 0.18, 0.8, -0.1, [[0.06, 0], [0.08, 0.14], [0.04, 0.26], [0.05, 0.3]], 7, h.tier >= 2 ? "#e8e4dc" : "#a87850");
  });
}
/** A cradle that rocks, for there is a baby, and toys on the floor. */
export function cradle(k: Kit, h: Hand, x: number, z: number, face: number) {
  put(k, "cradle", x, z, face, FIT[h.folk], () => {
    const c = wood(h);
    k.box("plain", 0, 0.12, 0, 0.5, 0.36, 0.9, c);
    k.box("plain", 0, 0.48, 0, 0.44, 0.04, 0.84, cloth(h, 12));
    // Two rockers under it, touching the floor in the middle.
    for (const s of [-1, 1]) k.tube("plain", Array.from({ length: 7 }, (_, i): V3 => {
      const t = (i / 6 - 0.5) * 0.9;
      return [s * 0.2, 0.025 + 0.12 * (t / 0.45) ** 2, t];
    }), 0.025, shade(c, 0.85), 4);
  });
  put(k, "toys", x + 0.7, z + 0.5, 0, FIT[h.folk], () => {
    k.box("plain", 0, 0, 0, 0.18, 0.12, 0.3, "#c8504a");
    k.ball("plain", 0.3, 0.07, 0.1, 0.07, "#3a7a9a", 6);
    k.box("plain", -0.25, 0, 0.2, 0.12, 0.12, 0.12, "#e0b060");
  });
}
/** A wooden mammoth on wheels, for in Northhold every child has one. */
export function toyThrum(k: Kit, x: number, z: number) {
  put(k, "toy thrum", x, z, 0.4, 1, () => {
    k.ball("plain", 0, 0.16, 0, 0.12, "#8a6a4a", 7, 0.8);
    k.ball("plain", 0, 0.2, 0.13, 0.07, "#8a6a4a", 6);
    k.tube("plain", [[0.03, 0.18, 0.18], [0.04, 0.1, 0.24], [0.02, 0.06, 0.2]], 0.012, BONE, 4);
    for (const s of [-1, 1]) for (const t of [-1, 1]) k.drum("plain", s * 0.08, 0.04, t * 0.07, 0.03, 0.02, 6, "#5a3a24");
  });
}

// ── trades ────────────────────────────────────────────────────────────────
/** A forge: hearth of stone, bellows worked by a lever, an anvil before it, a trough to quench in. */
export function forge(k: Kit, _h: Hand, x: number, z: number, face: number) {
  put(k, "forge", x, z, face, 1, () => {
    k.box("stone", 0, 0, -0.2, 1.4, 0.85, 1.0, shade(BASALT[2], 1.4));
    k.lathe("glow", 0, 0.85, -0.2, [[0.35, 0], [0.2, 0.12], [0, 0.18]], 8, "#ff7a30");
    k.lathe("stone", 0, 0.85, -0.2, [[0.75, 0.6], [0.3, 1.5], [0.25, 2.4]], 6, shade(BASALT[3], 1.3));
    // The bellows beside it, and the lever that works them, with a weight on its end.
    k.at(0.95, 0, -0.2, 0, () => {
      k.box("plain", 0, 0.55, 0, 0.5, 0.25, 0.7, "#6a4a30");
      k.box("plain", 0, 0.82, 0, 0.5, 0.04, 0.72, LARCH);
      k.beam("plain", [0, 0, -0.5], [0, 1.6, -0.5], 0.05, LARCH, 5);
      k.beam("plain", [0, 1.5, -0.5], [0, 1.2, 0.9], 0.035, LARCH, 4);
      k.beam("metal", [0, 1.35, 0.1], [0, 0.85, 0.1], 0.01, IRON, 3);
      k.drum("metal", 0, 0.9, 0.9, 0.08, 0.2, 7, IRON);
    });
  });
  put(k, "anvil", x + Math.sin(face) * 1.1, z + Math.cos(face) * 1.1, face, 1, () => {
    k.drum("plain", 0, 0, 0, 0.22, 0.45, 8, "#5a3a24");
    k.box("metal", 0, 0.45, 0, 0.22, 0.25, 0.34, "#3a3c40");
    k.box("metal", 0, 0.7, 0, 0.26, 0.1, 0.6, "#4a4c52");
  });
  put(k, "trough", x - Math.cos(face) * 1.3, z + Math.sin(face) * 1.3 + 0.3, face, 1, () => {
    k.box("stone", 0, 0, 0, 1.0, 0.55, 0.45, shade(BASALT[1], 1.4));
    k.box("water", 0, 0.5, 0, 0.9, 0.02, 0.36, "#2f5a66");
  });
}
/** A loom worked by two treadles under it. */
export function loom(k: Kit, h: Hand, x: number, z: number, face: number) {
  put(k, "loom", x, z, face, FIT[h.folk], () => {
    const c = wood(h);
    for (const s of [-1, 1]) {
      k.box("plain", s * 0.7, 0, -0.5, 0.08, 1.7, 0.08, c);
      k.box("plain", s * 0.7, 0, 0.5, 0.08, 1.0, 0.08, c);
      k.box("plain", s * 0.7, 0.95, 0, 0.08, 0.08, 1.1, c);
    }
    k.beam("plain", [-0.7, 1.65, -0.5], [0.7, 1.65, -0.5], 0.04, c, 5);
    k.quad("plain", [[-0.6, 0.95, 0.2], [0.6, 0.95, 0.2], [0.6, 1.6, -0.48], [-0.6, 1.6, -0.48]], cloth(h, 14));
    for (const s of [-0.15, 0.15]) k.box("plain", s, 0.08, 0.1, 0.1, 0.03, 0.6, shade(c, 0.8));
  });
}
/** A spinning wheel turned by a treadle and a rod. */
export function wheel(k: Kit, h: Hand, x: number, z: number, face: number) {
  put(k, "spinning wheel", x, z, face, FIT[h.folk], () => {
    const c = wood(h);
    k.box("plain", 0, 0.25, 0, 0.18, 0.06, 0.8, c);
    for (const s of [-1, 1]) k.beam("plain", [0, 0.25, s * 0.35], [0, 0, s * 0.42], 0.025, c, 4);
    k.beam("plain", [0, 0.28, -0.2], [0, 0.75, -0.2], 0.03, c, 4);
    k.at(0, 0.75, -0.2, Math.PI / 2, () => k.hoop("plain", 0, 0, 0, 0.32, 0.02, shade(c, 0.9), true, 16));
    k.box("plain", 0, 0.03, 0.25, 0.22, 0.02, 0.3, shade(c, 0.85));
    k.beam("plain", [0, 0.05, 0.25], [0, 0.75, -0.08], 0.008, c, 3);
  });
}
export function oven(k: Kit, _h: Hand, x: number, z: number, face: number) {
  put(k, "oven", x, z, face, 1, () => {
    k.box("stone", 0, 0, -0.3, 1.8, 0.7, 1.4, "#a8988a");
    k.dome("stone", 0, 0.7, -0.3, 0.85, 0.8, "#b8a898", 12);
    k.box("stone", 0, 0.75, 0.38, 0.5, 0.4, 0.06, "#2a1a14");
    k.lathe("glow", 0, 0.76, 0.33, [[0.18, 0], [0, 0.2]], 6, "#ff9a40");
    k.beam("plain", [0.7, 0.9, 0.5], [0.9, 0.05, 1.3], 0.025, LARCH, 4);
    k.box("plain", 0.66, 0.95, 0.45, 0.3, 0.02, 0.3, LARCH);
  });
}
/** A big pot over a fire on a hook that swings out, for a cookshop or a tavern's kitchen. */
export function cauldron(k: Kit, _h: Hand, x: number, z: number) {
  put(k, "cauldron", x, z, 0, 1, () => {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      k.beam("metal", [Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5], [0, 1.4, 0], 0.025, IRON, 4);
    }
    k.beam("metal", [0, 1.4, 0], [0, 0.85, 0], 0.01, IRON, 3);
    k.lathe("metal", 0, 0.45, 0, [[0.1, 0], [0.32, 0.1], [0.34, 0.3], [0.3, 0.4]], 10, "#2a2a2c");
    k.lathe("glow", 0, 0.02, 0, [[0.28, 0], [0.12, 0.2], [0, 0.34]], 6, "#ff8a3a");
  });
}
export function workbench(k: Kit, h: Hand, x: number, z: number, face: number, w = 1.6, tools: "wood" | "fine" | "leather" = "wood") {
  put(k, "workbench", x, z, face, FIT[h.folk], () => {
    const c = wood(h);
    k.box("plain", 0, 0.82, 0, w, 0.08, 0.7, shade(c, 1.1));
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.box("plain", a * (w / 2 - 0.08), 0, b * 0.27, 0.08, 0.82, 0.08, c);
    k.box("plain", 0, 0.15, 0, w - 0.2, 0.03, 0.6, shade(c, 0.9));
    // A board of tools on the wall behind.
    k.box("plain", 0, 1.1, -0.38, w, 0.7, 0.03, shade(c, 0.8));
    for (let i = 0; i < 6; i++) {
      const tx = -w / 2 + 0.2 + (i * (w - 0.4)) / 5;
      if (tools === "fine") k.beam("metal", [tx, 1.55, -0.35], [tx, 1.25, -0.35], 0.008, COPPER, 3);
      else if (tools === "leather") k.box("plain", tx, 1.2, -0.35, 0.12, 0.3, 0.01, "#8a5a34");
      else {
        k.beam("plain", [tx, 1.6, -0.35], [tx, 1.3, -0.35], 0.015, LARCH, 3);
        k.box("metal", tx, 1.58, -0.35, 0.1, 0.04, 0.03, IRON);
      }
    }
    if (tools === "fine") k.tube("gold", [[w * 0.3, 0.9, 0.1], [w * 0.3, 1.25, 0.0], [w * 0.2, 1.3, 0.1]], 0.012, COPPER, 4);
  });
}
/** A treadle wheel for grinding lenses, cutting gems or turning wood: the foot drives it by a rod. */
export function treadleWheel(k: Kit, h: Hand, x: number, z: number, face: number, stone = "#a8a8b0") {
  put(k, "grinding wheel", x, z, face, FIT[h.folk], () => {
    const c = wood(h);
    k.box("plain", 0, 0.8, 0, 1.0, 0.06, 0.6, c);
    for (const s of [-1, 1]) k.box("plain", s * 0.44, 0, 0, 0.06, 0.8, 0.55, c);
    k.at(0, 0.98, 0, Math.PI / 2, () => k.drum("stone", 0, -0.04, 0, 0.16, 0.08, 14, stone));
    k.box("plain", 0, 0.04, 0.2, 0.5, 0.03, 0.25, shade(c, 0.85));
    k.beam("metal", [0, 0.07, 0.2], [0, 0.95, 0.02], 0.008, IRON, 3);
  });
}
export function rack(k: Kit, h: Hand, x: number, z: number, face: number, kind: "spears" | "swords" | "tools" = "spears") {
  put(k, "rack", x, z, face, 1, () => {
    const c = wood(h);
    k.box("plain", 0, 0, -0.1, 1.4, 0.1, 0.4, c);
    k.box("plain", 0, 1.3, -0.2, 1.4, 0.06, 0.15, c);
    for (let i = 0; i < 6; i++) {
      const rx = -0.6 + i * 0.24;
      if (kind === "spears") {
        k.beam("plain", [rx, 0.1, -0.1], [rx, 2.1, -0.22], 0.016, LARCH, 4);
        k.tube("metal", [[rx, 2.1, -0.22], [rx, 2.3, -0.23], [rx, 2.36, -0.235]], [0.03, 0.02, 0.002], "#2a2e36", 4);
      } else if (kind === "swords") {
        k.box("metal", rx, 0.1, -0.15, 0.04, 0.9, 0.01, "#c0c8d2");
        k.box("plain", rx, 1.0, -0.15, 0.16, 0.03, 0.03, COPPER);
      } else k.beam("plain", [rx, 0.1, -0.1], [rx, 1.2, -0.2], 0.02, LARCH, 4);
    }
  });
}
export function armourStand(k: Kit, h: Hand, x: number, z: number, face: number) {
  put(k, "armour stand", x, z, face, 1, () => {
    k.drum("plain", 0, 0, 0, 0.22, 0.05, 8, wood(h));
    k.beam("plain", [0, 0, 0], [0, 1.4, 0], 0.03, wood(h), 4);
    k.box("metal", 0, 0.9, 0, 0.46, 0.55, 0.26, "#8a929e");
    k.ball("metal", 0, 1.6, 0, 0.13, "#8a929e", 8);
    k.box("plain", 0, 0.55, 0, 0.5, 0.35, 0.28, "#8a2a30");
  });
}
/** A vat for dyeing or tanning, and the pole to stir it. */
export function vat(k: Kit, x: number, z: number, liquid: string) {
  put(k, "vat", x, z, 0, 1, () => {
    k.lathe("plain", 0, 0, 0, [[0.55, 0], [0.6, 0.8], [0.56, 0.82]], 12, "#6a4a30");
    k.drum("water", 0, 0.7, 0, 0.54, 0.02, 12, liquid);
    k.beam("plain", [0.2, 0.5, 0], [0.5, 1.8, 0.3], 0.025, LARCH, 4);
    for (const y of [0.15, 0.6]) k.hoop("metal", 0, y, 0, 0.58, 0.012, IRON, false, 14);
  });
}
/** A washtub on a stand, a board, and a line of washing to dry by the stove. */
export function tub(k: Kit, _h: Hand, x: number, z: number, face: number) {
  put(k, "washtub", x, z, face, 1, () => {
    k.lathe("plain", 0, 0.3, 0, [[0.4, 0], [0.46, 0.4], [0.44, 0.42]], 12, "#8a6038");
    k.drum("water", 0, 0.66, 0, 0.42, 0.02, 12, "#9fc8d0");
    for (let i = 0; i < 3; i++) k.beam("plain", [Math.sin(i * 2.1) * 0.35, 0, Math.cos(i * 2.1) * 0.35], [Math.sin(i * 2.1) * 0.3, 0.3, Math.cos(i * 2.1) * 0.3], 0.03, LARCH, 4);
    k.box("plain", 0.15, 0.55, 0.2, 0.3, 0.5, 0.02, LARCH);
  });
}
export function line(k: Kit, h: Hand, x0: number, z0: number, x1: number, z1: number, y: number) {
  k.thing("washing line", () => {
    k.beam("plain", [x0, y, z0], [x1, y, z1], 0.006, BONE, 3);
    for (const [a, b] of [[x0, z0], [x1, z1]]) k.beam("plain", [a, 0, b], [a, y + 0.05, b], 0.025, LARCH, 4);
    const n = Math.max(2, Math.floor(Math.hypot(x1 - x0, z1 - z0) / 0.5));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const [x, z] = [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t];
      const a = Math.atan2(x1 - x0, z1 - z0);
      k.at(x, y - 0.02, z, a + Math.PI / 2, () => k.box("plain", 0, -0.45, 0, 0.36, 0.45, 0.01, cloth(h, 20 + i)));
    }
  });
}
/** A bath of hot spring water, let in by a pipe and out by another. */
export function bath(k: Kit, h: Hand, x: number, z: number, face: number, w: number, d: number) {
  put(k, "bath", x, z, face, 1, () => {
    const c = h.tier >= 2 ? "#d8d2c4" : shade(BASALT[2], 1.5);
    for (const [a, b, ww, dd] of [[0, d / 2, w, 0.2], [0, -d / 2, w, 0.2], [w / 2, 0, 0.2, d], [-w / 2, 0, 0.2, d]] as const) k.box("stone", a, 0, b, ww, 0.6, dd, c);
    k.box("water", 0, 0.45, 0, w - 0.2, 0.02, d - 0.2, "#4fa8b0");
    k.box("stone", 0, 0, 0, w - 0.2, 0.06, d - 0.2, c);
    k.tube("gold", [[-w / 2 - 0.1, 1.1, -d / 2 + 0.2], [-w / 2 + 0.1, 1.1, -d / 2 + 0.2], [-w / 2 + 0.25, 0.8, -d / 2 + 0.2]], 0.05, COPPER, 6);
  });
}
/** A lift: a cage on a rope over a wheel at the top, a counterweight on the other end, a crank below that turns it. */
export function lift(k: Kit, h: Hand, x: number, z: number, face: number, high: number) {
  put(k, "lift", x, z, face, 1, () => {
    for (const [a, b] of [[-0.6, -0.6], [0.6, -0.6], [0.6, 0.6], [-0.6, 0.6]]) k.beam("metal", [a, 0, b], [a, high, b], 0.025, COPPER, 4);
    k.box("plain", 0, 0.02, 0, 1.1, 0.06, 1.1, wood(h));
    k.box("gold", 0, 2.0, 0, 1.12, 0.05, 1.12, COPPER);
    for (let i = 0; i < 6; i++) k.beam("gold", [-0.55 + i * 0.22, 0.08, 0.56], [-0.55 + i * 0.22, 2.0, 0.56], 0.01, COPPER, 3);
    k.beam("metal", [0, 2.0, 0], [0, high - 0.2, 0], 0.008, IRON, 3);
    k.at(0, high - 0.2, -0.3, Math.PI / 2, () => k.hoop("gold", 0, 0, 0, 0.3, 0.025, COPPER, true, 16));
    k.beam("metal", [0, high - 0.2, -0.6], [0, 1.1, -0.6], 0.008, IRON, 3);
    k.box("metal", 0, 0.8, -0.6, 0.3, 0.3, 0.12, IRON);
    // The crank, with its gear on the drum's shaft below.
    k.at(0.75, 0.9, -0.3, Math.PI / 2, () => k.gear("gold", 0.22, 0.04, 12, "#e0b060", 4));
    k.beam("gold", [0.75, 0.9, -0.3], [0.75, 0.9, 0.1], 0.02, COPPER, 4);
    k.beam("gold", [0.75, 0.9, 0.1], [0.75, 0.65, 0.12], 0.015, COPPER, 4);
  });
}
/** A round platform that rises on a screw: a lever beside it sets the screw turning; a table and seats on top. */
export function platform(k: Kit, h: Hand, x: number, z: number, r: number, up: number) {
  put(k, "platform", x, z, 0, 1, () => {
    k.lathe("gold", 0, 0, 0, [[0.18, 0], [0.18, up]], 10, COPPER);
    for (let i = 0; i < Math.floor(up / 0.12); i++) k.hoop("gold", 0, 0.06 + i * 0.12, 0, 0.2, 0.012, "#e0b060", false, 10);
    k.drum("plain", 0, up, 0, r, 0.08, 20, wood(h));
    k.hoop("gold", 0, up + 0.08, 0, r, 0.025, COPPER, false, 24);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      k.beam("gold", [Math.sin(a) * r, up + 0.08, Math.cos(a) * r], [Math.sin(a) * r, up + 0.8, Math.cos(a) * r], 0.012, COPPER, 3);
    }
    k.hoop("gold", 0, up + 0.8, 0, r, 0.018, COPPER, false, 24);
    // The lever, down at the floor, with its rod to the screw.
    k.box("gold", r + 0.25, 0, 0, 0.2, 0.15, 0.2, COPPER);
    k.beam("gold", [r + 0.25, 0.15, 0], [r + 0.4, 1.0, 0.1], 0.02, COPPER, 4);
    k.ball("plain", r + 0.4, 1.0, 0.1, 0.05, "#a83a3a", 6);
    k.beam("gold", [r + 0.25, 0.08, 0], [0.18, 0.08, 0], 0.02, COPPER, 4);
  });
}
/** A dumbwaiter: a box on a rope up a shaft, to send dishes up from the kitchen. */
export function dumbwaiter(k: Kit, h: Hand, x: number, z: number, face: number, high: number) {
  put(k, "dumbwaiter", x, z, face, 1, () => {
    k.box("plain", 0, 0, -0.1, 0.7, high, 0.05, shade(wood(h), 0.8));
    for (const s of [-1, 1]) k.box("plain", s * 0.35, 0, 0.15, 0.05, high, 0.5, wood(h));
    k.box("plain", 0, 0.9, 0.15, 0.6, 0.5, 0.45, shade(wood(h), 1.1));
    k.beam("metal", [0, 1.4, 0.15], [0, high, 0.15], 0.006, BONE, 3);
    k.at(0.42, 1.0, 0.15, Math.PI / 2, () => k.hoop("gold", 0, 0, 0, 0.14, 0.015, COPPER, true, 10));
    k.beam("gold", [0.42, 1.0, 0.15], [0.42, 0.88, 0.3], 0.012, COPPER, 4);
  });
}
/** A still for scents and cures: a copper pot, a coil, a flask, and the small fire under it. */
export function still(k: Kit, h: Hand, x: number, z: number, face: number) {
  put(k, "still", x, z, face, FIT[h.folk], () => {
    k.box("plain", 0, 0, 0, 1.2, 0.8, 0.55, wood(h));
    k.lathe("gold", -0.3, 0.8, 0, [[0.12, 0], [0.2, 0.15], [0.14, 0.32], [0.04, 0.42]], 10, COPPER);
    k.lathe("glow", -0.3, 0.8, 0, [[0.08, 0], [0, 0.06]], 6, "#5ab8ff");
    k.tube("gold", [[-0.3, 1.22, 0], [0, 1.3, 0], [0.2, 1.1, 0], [0.3, 0.95, 0]], 0.012, COPPER, 4);
    k.lathe("glass", 0.3, 0.8, 0, [[0.08, 0], [0.1, 0.08], [0.03, 0.2]], 8, "#cfe8f0");
    for (let i = 0; i < 4; i++) k.lathe("glass", -0.5 + i * 0.12, 0.8, 0.2, [[0.03, 0], [0.035, 0.1], [0.012, 0.15]], 6, pick(["#e0a0c0", "#a0d0a0", "#f0d080", "#a0c0f0"], h, i));
  });
}
/** A clock on the wall, with its weights on chains. */
export function clock(k: Kit, h: Hand, x: number, z: number, face: number, y = 1.6) {
  put(k, "clock", x, z, face, 1, () => {
    // A case from the floor up, with the face at the top and the weights inside behind glass.
    k.box("plain", 0, 0, -0.1, 0.46, y - 0.3, 0.22, shade(wood(h), 0.9));
    k.box("glass", 0, y * 0.25, 0.02, 0.32, y * 0.5, 0.01, "#d8f0ff");
    k.box("plain", 0, y - 0.3, -0.1, 0.4, 0.55, 0.16, wood(h));
    k.pane("plain", 0, y, 0.0, 0.16, "#f4ead0", 16);
    k.beam("metal", [0, y, 0.01], [0.06, y + 0.11, 0.01], 0.008, IRON, 3);
    for (const s of [-0.08, 0.08]) {
      k.beam("metal", [s, y - 0.3, -0.03], [s, y * 0.6, -0.03], 0.004, IRON, 3);
      k.drum("gold", s, y * 0.6 - 0.15, -0.03, 0.03, 0.15, 6, COPPER);
    }
  });
}
export function easel(k: Kit, h: Hand, x: number, z: number, face: number) {
  put(k, "easel", x, z, face, 1, () => {
    for (const s of [-1, 1]) k.beam("plain", [s * 0.3, 0, 0.2], [s * 0.05, 1.8, 0], 0.02, wood(h), 4);
    k.beam("plain", [0, 0, -0.4], [0, 1.6, 0], 0.02, wood(h), 4);
    k.box("plain", 0, 0.8, 0.08, 0.7, 0.8, 0.03, "#e8e0cc");
    k.box("plain", 0, 0.95, 0.1, 0.5, 0.45, 0.01, pick(["#4a6a8a", "#8a5a3a", "#3a6a5a", "#6a3a5a"], h, 2));
  });
}
export function statue(k: Kit, _h: Hand, x: number, z: number, face: number) {
  put(k, "statue", x, z, face, 1, () => {
    k.box("stone", 0, 0, 0, 0.55, 0.9, 0.55, "#d8d2c4");
    k.lathe("stone", 0, 0.9, 0, [[0.16, 0], [0.18, 0.5], [0.12, 0.9], [0.07, 1.0], [0.1, 1.12], [0, 1.22]], 8, "#e8e4dc");
  });
}
/** A plaque of the mountain's own crystal on a stand: it gives warmth, as the ones in the walls do. */
export function crystal(k: Kit, _h: Hand, x: number, z: number, high = 1.2) {
  put(k, "crystal", x, z, 0, 1, () => {
    k.lathe("stone", 0, 0, 0, [[0.3, 0], [0.24, 0.3], [0.18, 0.5]], 6, shade(BASALT[2], 1.5));
    k.tube("ice", [[0, 0.5, 0], [0, 0.5 + high * 0.6, 0], [0, 0.5 + high, 0]], [0.12, 0.1, 0.005], "#ffb0a0", 6);
  });
}
/** A bell on a beam with its rope down to the floor. */
export function bell(k: Kit, _h: Hand, x: number, z: number, high: number) {
  put(k, "bell", x, z, 0, 1, () => {
    k.beam("plain", [-1, high - 0.3, 0], [1, high - 0.3, 0], 0.08, LARCH, 5);
    k.lathe("gold", 0, high - 1.2, 0, [[0.45, 0], [0.36, 0.2], [0.28, 0.75], [0.1, 0.88], [0, 0.9]], 12, "#c8983c");
    k.beam("plain", [0, high - 1.2, 0], [0.05, 0.9, 0.05], 0.012, BONE, 3);
  });
}
/** A telescope on three legs at a window, for the lookout. */
export function glass(k: Kit, h: Hand, x: number, z: number, face: number) {
  put(k, "telescope", x, z, face, 1, () => {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      k.beam("plain", [Math.sin(a) * 0.3, 0, Math.cos(a) * 0.3], [0, 1.2, 0], 0.015, wood(h), 4);
    }
    k.tube("gold", [[0, 1.25, -0.35], [0, 1.35, 0.4]], [0.05, 0.035], COPPER, 8);
  });
}
/** Pots of herbs on a sill, bunches hung from a beam. */
export function herbs(k: Kit, h: Hand, x: number, z: number, face: number, w: number, y: number) {
  put(k, "herbs", x, z, face, 1, () => {
    k.beam("plain", [-w / 2, y, 0], [w / 2, y, 0], 0.03, LARCH, 4);
    // On two posts of its own, so it hangs from something wherever it stands.
    for (const e of [-1, 1]) k.beam("plain", [e * w / 2, 0, 0], [e * w / 2, y + 0.04, 0], 0.03, LARCH, 4);
    const n = Math.floor(w / 0.25);
    for (let i = 0; i < n; i++) {
      const hx = -w / 2 + 0.12 + i * 0.25;
      k.beam("plain", [hx, y, 0], [hx, y - 0.15, 0], 0.004, BONE, 3);
      k.lathe("plain", hx, y - 0.45, 0, [[0, 0], [0.07, 0.15], [0.03, 0.3]], 5, pick(["#6a8a4a", "#8a9a5a", "#a8784a", "#7a6a9a"], h, i));
    }
  });
}
/** A harp, a drum and pipes on the wall, for music. */
export function music(k: Kit, h: Hand, x: number, z: number, face: number) {
  put(k, "harp", x, z, face, FIT[h.folk], () => {
    k.tube("plain", [[0, 0, 0], [0, 0.6, 0.05], [0.1, 1.3, 0.1], [0.5, 1.45, 0.05]], 0.04, h.tier >= 2 ? "#c8983c" : wood(h), 5);
    k.beam("plain", [0.5, 1.45, 0.05], [0.45, 0.2, 0.02], 0.03, wood(h), 4);
    for (let i = 0; i < 8; i++) k.beam("plain", [0.05 + i * 0.05, 0.25 + i * 0.12, 0.03], [0.05 + i * 0.05, 1.35, 0.03], 0.003, BONE, 3);
  });
  put(k, "drum", x + 0.9, z, face, 1, () => {
    k.lathe("plain", 0, 0, 0, [[0.28, 0], [0.3, 0.45], [0.28, 0.5]], 12, cloth(h, 30));
    k.drum("plain", 0, 0.5, 0, 0.28, 0.01, 12, BONE);
  });
}
/** A stage of planks with a curtain on a rope. */
export function stage(k: Kit, h: Hand, x: number, z: number, face: number, w: number) {
  put(k, "stage", x, z, face, 1, () => {
    k.box("plain", 0, 0, 0, w, 0.4, 1.8, wood(h));
    for (const s of [-1, 1]) k.box("plain", s * (w / 2 - 0.1), 0.4, -0.85, 0.08, 2.3, 0.08, wood(h));
    k.beam("plain", [-w / 2, 2.7, -0.85], [w / 2, 2.7, -0.85], 0.03, wood(h), 4);
    for (const s of [-1, 1]) k.box("plain", s * (w / 2 - 0.5), 0.45, -0.8, 0.8, 2.2, 0.04, cloth(h, 31));
  });
}
/** A card table with its four chairs, the cards dealt. */
export function cards(k: Kit, h: Hand, x: number, z: number, folks: readonly Folk[]) {
  table(k, h, x, z, 0, 1.1, 1.1, true, folks[0] ?? h.folk);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    chair(k, h, x + Math.sin(a) * 0.85, z + Math.cos(a) * 0.85, a + Math.PI, folks[i % folks.length]);
  }
  k.thing("cards", () => {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      k.at(x + Math.sin(a) * 0.3, 0.745 * FIT[folks[0] ?? h.folk], z + Math.cos(a) * 0.3, a, () => k.box("plain", 0, 0, 0, 0.18, 0.006, 0.24, "#f0ece0"));
    }
  });
}
/** A ledger table and a map on the wall, for a merchant's room. */
export function mapWall(k: Kit, h: Hand, x: number, z: number, face: number, w: number) {
  put(k, "map", x, z, face, 1, () => {
    // On a board with two feet of its own, so it stands wherever the room puts it.
    for (const s of [-1, 1]) k.box("plain", s * (w / 2 - 0.04), 0, -0.04, 0.06, 2.05, 0.06, wood(h));
    k.box("plain", 0, 1.0, -0.02, w, 1.0, 0.02, "#e0d2a8");
    for (let i = 0; i < 6; i++) k.box("plain", (q(h, i) - 0.5) * w * 0.8, 1.2 + q(h, i + 9) * 0.6, 0.0, 0.08 + q(h, i + 3) * 0.2, 0.05, 0.01, pick(["#6a8a6a", "#4a6a8a", "#8a6a4a"], h, i));
    k.box("plain", 0, 0.98, 0.0, w + 0.06, 0.04, 0.03, wood(h));
  });
}
/** A pallet of straw for whoever sleeps in a loft or beside the bench. */
export function pallet(k: Kit, h: Hand, x: number, z: number, face: number, folk: Folk = h.folk) {
  put(k, "pallet", x, z, face, FIT[folk], () => {
    k.box("plain", 0, 0, 0, 0.9, 0.14, 2.0, "#c8b070");
    k.box("plain", 0, 0.14, 0.3, 0.92, 0.05, 1.2, cloth(h, 33));
  });
}
/** Hides on a frame, being stretched. */
export function hides(k: Kit, _h: Hand, x: number, z: number, face: number) {
  put(k, "hide frame", x, z, face, 1, () => {
    for (const s of [-1, 1]) k.beam("plain", [s * 0.7, 0, 0], [s * 0.7, 1.9, 0], 0.04, LARCH, 4);
    k.beam("plain", [-0.75, 1.85, 0], [0.75, 1.85, 0], 0.04, LARCH, 4);
    k.box("plain", 0, 0.4, 0, 1.2, 1.3, 0.02, "#a87a50");
  });
}
/** Glass and gems behind panes, and a lens on an arm. */
export function cases(k: Kit, h: Hand, x: number, z: number, face: number, w: number) {
  display(k, h, x, z, face, w, ["#bfe8ff", "#e0a0c0", "#a0e0b0", "#f0d080", "#c8a0ff", "#ff9a7a"]);
}
/** A throne of the black rock on three steps, a crystal over its back, under a canopy on four posts. */
export function throne(k: Kit, _h: Hand, x: number, z: number, face: number) {
  put(k, "throne", x, z, face, 1, () => {
    for (let i = 0; i < 3; i++) k.box("stone", 0, i * 0.18, -0.2 + i * -0.15, 3.2 - i * 0.6, 0.18, 2.6 - i * 0.5, shade(BASALT[1], 1.4 + i * 0.1));
    k.box("stone", 0, 0.54, -0.6, 1.0, 0.5, 0.8, shade(BASALT[0], 1.5));
    k.box("stone", 0, 0.54, -0.98, 1.1, 2.4, 0.22, shade(BASALT[0], 1.4));
    k.tube("ice", [[0, 2.9, -0.98], [0, 3.4, -0.98], [0, 3.8, -0.96]], [0.16, 0.12, 0.01], "#bfe6ff", 6);
    k.box("plain", 0, 1.04, -0.55, 0.9, 0.08, 0.7, "#4a3a90");
    for (const s of [-1, 1]) k.box("stone", s * 0.55, 0.54, -0.6, 0.12, 0.85, 0.8, shade(BASALT[0], 1.6));
  });
}
/** A banner of the house on a pole, and the long carpet up to the throne. */
export function banner(k: Kit, _h: Hand, x: number, z: number, face: number, col: string) {
  put(k, "banner", x, z, face, 1, () => {
    k.drum("stone", 0, 0, 0, 0.2, 0.15, 8, shade(BASALT[2], 1.5));
    k.beam("metal", [0, 0, 0], [0, 3.2, 0], 0.03, COPPER, 5);
    k.beam("metal", [-0.45, 3.1, 0], [0.45, 3.1, 0], 0.02, COPPER, 4);
    k.box("plain", 0, 1.4, 0, 0.84, 1.7, 0.02, col);
    k.box("plain", 0, 2.4, 0.015, 0.3, 0.3, 0.01, "#e8e0cc");
  });
}
export function carpet(k: Kit, _h: Hand, x: number, z0: number, z1: number, w: number) {
  k.thing("carpet", () => {
    k.box("plain", x, 0.004, (z0 + z1) / 2, w, 0.014, Math.abs(z1 - z0), "#6a2a3a");
    for (const s of [-1, 1]) k.box("plain", x + (s * w * 0.42), 0.012, (z0 + z1) / 2, w * 0.06, 0.014, Math.abs(z1 - z0), "#d8b468");
  });
}
/** A crown of crystals hung on a copper ring, lit from within, over a ballroom or a hall. */
export function chandelier(k: Kit, _h: Hand, x: number, z: number, ceiling: number, r = 1) {
  k.thing("lamp", () =>
    k.at(x, ceiling, z, 0, () => {
      k.beam("metal", [0, 0, 0], [0, -0.8, 0], 0.012, COPPER, 3);
      k.hoop("gold", 0, -0.8, 0, r, 0.03, COPPER, false, 20);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        k.tube("ice", [[Math.sin(a) * r, -0.8, Math.cos(a) * r], [Math.sin(a) * r, -1.0, Math.cos(a) * r], [Math.sin(a) * r, -1.15, Math.cos(a) * r]], [0.05, 0.04, 0.005], "#ffe8c8", 5);
      }
    }),
  );
}
/** A man of straw on a post, for practice, and a rack of blunt blades. */
export function dummy(k: Kit, _h: Hand, x: number, z: number, face: number) {
  put(k, "dummy", x, z, face, 1, () => {
    k.drum("plain", 0, 0, 0, 0.3, 0.08, 8, LARCH);
    k.beam("plain", [0, 0, 0], [0, 1.6, 0], 0.04, LARCH, 5);
    k.lathe("plain", 0, 0.8, 0, [[0.18, 0], [0.24, 0.3], [0.2, 0.7], [0, 0.72]], 8, "#c8b070");
    k.ball("plain", 0, 1.65, 0, 0.14, "#c8b070", 8);
    k.beam("plain", [-0.45, 1.3, 0], [0.45, 1.3, 0], 0.035, LARCH, 4);
  });
}
/** A great lens on a ring, turned by a crank through gears, under the roof it looks out of; a crystal under it. */
export function lensRig(k: Kit, _h: Hand, x: number, z: number, cold: boolean) {
  put(k, "lens", x, z, 0, 1, () => {
    k.drum("stone", 0, 0, 0, 1.1, 0.3, 12, shade(BASALT[2], 1.5));
    k.hoop("gold", 0, 0.32, 0, 1.0, 0.05, COPPER, false, 28);
    for (const s of [-1, 1]) k.beam("metal", [s * 0.95, 0.3, 0], [s * 0.95, 2.4, 0], 0.05, COPPER, 5);
    k.at(0, 2.2, 0, 0, () => {
      k.hoop("gold", 0, 0, 0, 0.9, 0.06, COPPER, true, 28);
      k.pane("glass", 0, 0, 0, 0.86, cold ? "#cfeaff" : "#ffd8b0", 28);
    });
    k.tube("ice", [[0, 0.3, 0], [0, 0.9, 0], [0, 1.3, 0]], [0.18, 0.14, 0.01], cold ? COLD : "#ffb090", 6);
    // The crank and the gears that turn the ring.
    k.at(1.35, 0.9, 0, Math.PI / 2, () => k.gear("gold", 0.3, 0.05, 12, "#e0b060", 4));
    k.beam("gold", [1.35, 0.9, 0], [1.35, 0.9, 0.35], 0.025, COPPER, 4);
    k.beam("gold", [1.35, 0.9, 0.35], [1.35, 0.6, 0.38], 0.02, COPPER, 4);
    k.beam("metal", [1.35, 0.9, 0], [1.05, 0.32, 0], 0.03, IRON, 4);
  });
}
/** What a trade sells, shaped so a stranger knows it at a glance, on a stand or a rail of its own. */
export type Ware = "boots" | "loaves" | "candles" | "meat" | "cloth" | "furs" | "bottles" | "casks" | "harness" | "iron" | "junk" | "pies";
export function wares(k: Kit, h: Hand, x: number, z: number, face: number, w: number, kind: Ware) {
  put(k, kind, x, z, face, 1, () => {
    const c = wood(h);
    const n = Math.max(2, Math.floor(w / 0.32));
    const xs = Array.from({ length: n }, (_, i) => -w / 2 + 0.16 + (i * (w - 0.32)) / Math.max(1, n - 1));
    const table = () => {
      k.box("plain", 0, 0.78, 0, w, 0.05, 0.6, c);
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.box("plain", a * (w / 2 - 0.05), 0, b * 0.25, 0.05, 0.78, 0.05, shade(c, 0.85));
    };
    const rail = (y: number) => {
      for (const e of [-1, 1]) k.beam("plain", [(e * w) / 2, 0, -0.1], [(e * w) / 2, y + 0.05, -0.1], 0.03, c, 4);
      k.beam("plain", [-w / 2, y, -0.1], [w / 2, y, -0.1], 0.025, c, 4);
    };
    switch (kind) {
      case "boots":
        table();
        for (const [i, bx] of xs.entries())
          for (const e of [-0.06, 0.06]) {
            const col = pick(["#7a4a30", "#5a3a28", "#3a2a24", "#8a5a3a"], h, i);
            k.box("plain", bx + e, 0.83, 0.02, 0.09, 0.26, 0.1, col);
            k.box("plain", bx + e, 0.83, 0.1, 0.09, 0.09, 0.2, col);
          }
        break;
      case "loaves":
        table();
        for (const [i, bx] of xs.entries()) for (const e of [-0.12, 0.12]) k.ball("plain", bx, 0.88, e, 0.1 + q(h, i) * 0.03, pick(["#d09a50", "#b8783a", "#e0b070"], h, i + e * 9), 7, 0.6);
        break;
      case "pies":
        table();
        for (const [i, bx] of xs.entries()) k.drum("plain", bx, 0.83, (q(h, i) - 0.5) * 0.25, 0.11, 0.06, 10, "#c8904a");
        break;
      case "candles":
        rail(1.7);
        for (const [i, bx] of xs.entries())
          for (let j = 0; j < 3; j++) {
            const hx = bx + (j - 1) * 0.05;
            k.beam("plain", [hx, 1.7, -0.1], [hx, 1.55, -0.1], 0.004, BONE, 3);
            k.drum("plain", hx, 1.1 + q(h, i + j) * 0.1, -0.1, 0.018, 0.45, 6, pick(["#f4ecd8", "#e8d8a0", "#c87a4a"], h, i));
          }
        table();
        for (const bx of xs) k.drum("plain", bx, 0.83, 0.1, 0.03, 0.22, 6, "#f4ecd8");
        break;
      case "meat":
        rail(1.9);
        for (const [i, bx] of xs.entries()) {
          k.beam("metal", [bx, 1.9, -0.1], [bx, 1.72, -0.1], 0.01, IRON, 3);
          k.ball("plain", bx, 1.5, -0.1, 0.12, i % 2 ? "#a83a3a" : "#c85a4a", 7, 1.6);
        }
        k.box("plain", 0, 0, 0.3, Math.min(1, w * 0.6), 0.85, 0.6, "#8a6a4a");
        break;
      case "cloth":
        table();
        for (const [i, bx] of xs.entries())
          k.tube("plain", [[bx, 0.92, -0.25], [bx, 0.92, 0.25]], 0.09, pick(["#a8323a", "#2f6a8a", "#d0a040", "#4a7a5a", "#7a4a8a", "#e8dcc0"], h, i), 8);
        break;
      case "furs":
        rail(1.85);
        for (const [i, bx] of xs.entries()) k.box("plain", bx, 0.6, -0.1, 0.26, 1.2, 0.03, pick(["#e8e4dc", "#a8885a", "#6a5a4a", "#c8c0b0", "#3a3430"], h, i));
        break;
      case "bottles":
        table();
        for (const [i, bx] of xs.entries())
          for (const e of [-0.12, 0.08])
            k.lathe("glass", bx, 0.83, e, [[0.04, 0], [0.045, 0.12], [0.015, 0.19], [0.018, 0.23]], 6, pick(["#e0a0c0", "#a0d0a0", "#f0d080", "#a0c0f0", "#c8a0ff"], h, i + e * 5));
        break;
      case "casks":
        for (const [i, bx] of xs.entries()) {
          k.tube("plain", [[bx, 0.2, -0.2], [bx, 0.2, 0.2]], [0.18, 0.18], "#8a6038", 9);
          if (i % 2 === 0) k.hoop("metal", bx, 0.02, 0.4, 0.22, 0.015, IRON, true, 12);
        }
        break;
      case "harness":
        rail(1.75);
        for (const [i, bx] of xs.entries()) {
          k.hoop("plain", bx, 1.45, -0.08, 0.22, 0.04, i % 2 ? "#7a4a30" : "#5a3a28", true, 12);
          k.beam("plain", [bx, 1.6, -0.08], [bx + 0.05, 0.7, -0.06], 0.02, "#7a4a30", 3);
        }
        break;
      case "iron":
        // Bar iron stacked to be worked, and what was made of it on a board: shoes for thrums, hooks, a blade.
        for (let i = 0; i < 9; i++) k.box("metal", (i % 3) * 0.1 - 0.1 - w * 0.25, Math.floor(i / 3) * 0.05, 0, 0.06, 0.05, 1.0, "#4a4c52");
        k.box("plain", w * 0.15, 0.9, -0.12, w * 0.6, 0.9, 0.04, c);
        for (const [i, bx] of xs.slice(0, 4).entries()) k.hoop("metal", w * 0.15 + (bx * 0.5), 1.45 - (i % 2) * 0.35, -0.08, 0.1, 0.02, "#5a5c62", true, 10, 0.75);
        k.box("metal", w * 0.35, 1.05, -0.08, 0.04, 0.6, 0.01, "#c0c8d2");
        break;
      case "junk":
        table();
        for (const [i, bx] of xs.entries()) {
          const v = Math.floor(q(h, i * 3) * 4);
          if (v === 0) k.lathe("metal", bx, 0.83, 0, [[0.08, 0], [0.1, 0.12], [0.03, 0.2]], 7, COPPER);
          else if (v === 1) k.box("plain", bx, 0.83, 0, 0.18, 0.12, 0.14, pick(["#8a7a6a", "#6a8a9a", "#a86a4a"], h, i));
          else if (v === 2) k.hoop("metal", bx, 0.95, 0, 0.1, 0.015, IRON, true, 10);
          else k.lathe("plain", bx, 0.83, 0, [[0.06, 0], [0.04, 0.25], [0.07, 0.3]], 6, "#c8b088");
        }
        break;
    }
  });
}
export { COLD, COPPER, IRON, LARCH, PATINA, TUSK };
export type { V3 };

// ── the glass garden ───────────────────────────────────────────────────────
/** A raised bed of earth in a timber frame, with rows of greens in it. */
export function bedRows(k: Kit, h: Hand, x: number, z: number, face: number, w: number, d: number) {
  put(k, "garden bed", x, z, face, 1, () => {
    k.box("plain", 0, 0, 0, w, 0.36, d, LARCH);
    k.box("plain", 0, 0.36, 0, w - 0.08, 0.02, d - 0.08, "#4a3626");
    const rows = Math.max(2, Math.floor(d / 0.32));
    for (let r = 0; r < rows; r++) {
      const zz = -d / 2 + (r + 0.5) * (d / rows);
      const n = Math.max(3, Math.floor(w / 0.22));
      for (let i = 0; i < n; i++)
        k.ball("plain", -w / 2 + (i + 0.5) * (w / n), 0.44, zz, 0.07 + 0.03 * ((i + r) % 3) / 2, pick(["#4f8a3a", "#6aa04a", "#3f7a3a", "#8ab04a"], h, i + r * 7), 5, 0.8);
    }
  });
}
/** A lemon tree in a tub: a trunk, a round green head, yellow fruit. */
export function lemonTree(k: Kit, _h: Hand, x: number, z: number) {
  put(k, "lemon tree", x, z, 0, 1, () => {
    k.lathe("plain", 0, 0, 0, [[0.26, 0], [0.32, 0.42], [0.3, 0.44]], 10, "#7a5034");
    k.box("plain", 0, 0.44, 0, 0.5, 0.02, 0.5, "#4a3626");
    k.beam("plain", [0, 0.44, 0], [0.02, 1.15, 0], 0.035, "#6a4a30", 5);
    k.ball("plain", 0, 1.45, 0, 0.42, "#3f7a3a", 8, 0.9);
    k.ball("plain", 0.18, 1.62, 0.16, 0.26, "#5a9a46", 7, 0.9);
    for (let i = 0; i < 7; i++) {
      const a = i * 2.39;
      k.ball("plain", Math.cos(a) * 0.36, 1.3 + (i % 3) * 0.14, Math.sin(a) * 0.36, 0.05, "#f2d43a", 5);
    }
  });
}
/** Vines on wires along a wall, with grapes. */
export function vines(k: Kit, h: Hand, x: number, z: number, face: number, w: number) {
  put(k, "vines", x, z, face, 1, () => {
    for (const e of [-1, 1]) k.beam("plain", [e * w / 2, 0, 0], [e * w / 2, 2.1, 0], 0.03, LARCH, 4);
    for (const y of [0.8, 1.4, 2.0]) k.beam("metal", [-w / 2, y, 0], [w / 2, y, 0], 0.005, IRON, 3);
    const n = Math.floor(w / 0.3);
    for (let i = 0; i < n; i++) {
      const u = -w / 2 + (i + 0.5) * (w / n);
      k.tube("plain", [[u, 0, 0.04], [u + 0.1, 0.9, 0.05], [u - 0.06, 1.6, 0.05], [u + 0.05, 2.0, 0.04]], 0.015, "#5a4a2a", 4);
      k.ball("plain", u, 1.1 + (i % 3) * 0.3, 0.08, 0.16, pick(["#4f8a3a", "#6aa04a", "#3f7a3a"], h, i), 5, 0.7);
      if (i % 2) k.ball("plain", u + 0.06, 0.95 + (i % 3) * 0.3, 0.12, 0.06, "#6a3a7a", 5);
    }
  });
}
/** The steam pipes that carry the springs' heat along the floor, on little feet. */
export function steamPipes(k: Kit, _h: Hand, x: number, z: number, face: number, w: number) {
  put(k, "steam pipes", x, z, face, 1, () => {
    for (const y of [0.16, 0.34]) k.beam("gold", [-w / 2, y, 0], [w / 2, y, 0], 0.05, COPPER, 8);
    for (let u = -w / 2 + 0.3; u < w / 2; u += 1.2) k.box("metal", u, 0, 0, 0.08, 0.42, 0.14, IRON);
    k.tube("gold", [[w / 2, 0.34, 0], [w / 2 + 0.15, 0.6, 0], [w / 2 + 0.15, 1.0, 0]], 0.05, COPPER, 8);
  });
}

// ── the court and the royal pools ─────────────────────────────────────────
/** A dais of stone a step high, as wide as `w` and deep as `d`. */
export function dais(k: Kit, h: Hand, x: number, z: number, w: number, d: number) {
  put(k, "dais", x, z, 0, 1, () => {
    k.box("stone", 0, 0, 0, w, 0.22, d, h.tier >= 2 ? "#cfc6b4" : shade(BASALT[2], 1.4));
    k.box("stone", 0, 0, d / 2 + 0.18, w * 0.4, 0.11, 0.36, h.tier >= 2 ? "#d8d0c0" : shade(BASALT[2], 1.5));
  });
}
/** A folding screen of painted panels that makes a side room. */
export function screen(k: Kit, h: Hand, x: number, z: number, face: number, w = 2.2) {
  put(k, "screen", x, z, face, 1, () => {
    const n = 4;
    for (let i = 0; i < n; i++) {
      const u = -w / 2 + (i + 0.5) * (w / n);
      k.box("plain", u, 0.05, (i % 2) * 0.12, w / n - 0.04, 1.75, 0.03, pick(["#7a2a3a", "#2f4a78", "#8a6a2a", "#3a5a3a"], h, i));
      k.box("gold", u, 1.8, (i % 2) * 0.12, w / n - 0.02, 0.04, 0.05, "#c8983c");
    }
  });
}
/** A hound lying on the floor, by the fire. */
export function hound(k: Kit, _h: Hand, x: number, z: number, face: number, col = "#8a6a4a") {
  put(k, "hound", x, z, face, 1, () => {
    k.box("plain", 0, 0.02, 0, 0.26, 0.2, 0.7, col);
    k.box("plain", 0, 0.08, 0.42, 0.18, 0.18, 0.24, col);
    k.box("plain", 0, 0.1, 0.58, 0.1, 0.1, 0.14, shade(col, 0.7));
    for (const s of [-1, 1]) k.box("plain", s * 0.08, 0.24, 0.4, 0.05, 0.1, 0.08, shade(col, 0.8));
    k.beam("plain", [0, 0.12, -0.35], [0.12, 0.08, -0.7], 0.025, col, 3);
  });
}
/** A great warm pool: steps down at one end, a rim of mosaic, steam over the water, columns at its corners. */
export function greatPool(k: Kit, h: Hand, x: number, z: number, w: number, d: number) {
  put(k, "bath", x, z, 0, 1, () => {
    const rim = "#e0d8c8";
    for (const [a, b, ww, dd] of [[0, d / 2, w + 0.4, 0.3], [0, -d / 2, w + 0.4, 0.3], [w / 2, 0, 0.3, d], [-w / 2, 0, 0.3, d]] as const) k.box("stone", a, 0, b, ww, 0.5, dd, rim);
    // The mosaic: small tiles of blue, green and gold all round the rim.
    const n = Math.floor((w + d) * 2 / 0.3);
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const per = 2 * (w + d);
      let u = t * per;
      let p: [number, number];
      if (u < w) p = [-w / 2 + u, d / 2];
      else if ((u -= w) < d) p = [w / 2, d / 2 - u];
      else if ((u -= d) < w) p = [w / 2 - u, -d / 2];
      else p = [-w / 2, -d / 2 + (u - w)];
      k.box("stone", p[0], 0.5, p[1], 0.22, 0.02, 0.22, pick(["#2f6aa8", "#3a9a8a", "#d8a840", "#e8e0d0"], h, i));
    }
    k.box("water", 0, 0.38, 0, w - 0.1, 0.02, d - 0.1, "#58b8c4");
    k.box("stone", 0, 0, 0, w - 0.1, 0.05, d - 0.1, "#9ad0d8");
    // Steps down into it at one end.
    for (let i = 0; i < 3; i++) k.box("stone", -w / 2 + 0.35 + i * 0.3, 0, 0, 0.3, 0.42 - i * 0.13, 1.4, rim);
    // Steam over the water.
    for (let i = 0; i < 9; i++) k.ball("ice", -w / 2 + 0.6 + (i % 5) * (w / 5), 0.75 + (i % 3) * 0.18, -d / 4 + Math.floor(i / 5) * (d / 2), 0.32, "#f4f8fc", 6, 0.5);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.lathe("stone", a * (w / 2 + 0.45), 0, b * (d / 2 + 0.45), [[0.22, 0], [0.16, 0.2], [0.15, 2.6], [0.24, 2.8]], 10, "#e8e2d4");
  });
}
/** Towels folded in a stack on a stool. */
export function towels(k: Kit, _h: Hand, x: number, z: number) {
  put(k, "towels", x, z, 0, 1, () => {
    k.box("plain", 0, 0, 0, 0.5, 0.42, 0.4, LARCH);
    for (let i = 0; i < 5; i++) k.box("plain", 0, 0.42 + i * 0.06, 0, 0.44, 0.055, 0.34, i % 2 ? "#f4f0e8" : "#d8ecec");
  });
}
/** A lamp on a tall stand, lit. */
export function standLamp(k: Kit, _h: Hand, x: number, z: number) {
  put(k, "lamp stand", x, z, 0, 1, () => {
    k.lathe("metal", 0, 0, 0, [[0.18, 0], [0.04, 0.1], [0.03, 1.5]], 6, IRON);
    k.lathe("glow", 0, 1.5, 0, [[0.06, 0], [0.12, 0.08], [0.08, 0.22], [0, 0.24]], 6, "#ffcf82");
  });
}

/** A market stall: a counter of boards, an awning on four poles in a colour of its own, its goods heaped on the counter. */
export function stall(k: Kit, h: Hand, x: number, z: number, face: number, goods: readonly string[], n: number) {
  put(k, "display", x, z, face, 1, () => {
    const W = 2.0;
    k.box("plain", 0, 0, 0, W, 0.85, 0.7, wood(h));
    k.box("plain", 0, 0.85, 0, W + 0.1, 0.05, 0.8, shade(wood(h), 1.15));
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.beam("plain", [a * (W / 2 + 0.05), 0, b * 0.45], [a * (W / 2 + 0.05), 2.05, b * 0.45], 0.03, LARCH, 4);
    const cloth = pick(["#a8323a", "#2f6a8a", "#d0a040", "#3a7a5a", "#7a3a8a", "#c8743a"], h, n);
    for (let i = 0; i < 5; i++) k.box("plain", -W / 2 - 0.05 + i * ((W + 0.1) / 5) + (W + 0.1) / 10, 2.05 - 0.02, 0.05, (W + 0.1) / 5, 0.04, 1.05, i % 2 ? cloth : "#efe6d4");
    // The goods: heaps in baskets along the counter.
    for (let i = 0; i < 4; i++) {
      const u = -W / 2 + 0.3 + i * ((W - 0.6) / 3);
      k.lathe("plain", u, 0.9, 0.05, [[0.16, 0], [0.22, 0.14], [0.2, 0.15]], 8, "#a87a4a");
      for (let j = 0; j < 5; j++) k.ball("plain", u + Math.sin(j * 1.9) * 0.09, 1.04 + (j % 2) * 0.04, 0.05 + Math.cos(j * 1.9) * 0.08, 0.06, pick(goods, h, i * 5 + j + n), 5);
    }
  });
}
