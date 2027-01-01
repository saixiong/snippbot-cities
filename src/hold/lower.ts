/** The places of Northfoot and Northleg, each in its own directions: right is x, out to the plain is z. */
import * as THREE from "three";
import { choose, dice, mix } from "./base";
import { BARE, Kit, SHOP, TALL, type V3 } from "./kit";
import { BASALT, BONE, COLD, column, COPPER, horn, IRON, LARCH, PATINA, shade, shard } from "./rock";
import { PLUMES } from "./sky";
import { barrel as vault, CLOTH, door, loft, plate, steep } from "./town";
import { frame, type Wheel } from "./train";
import { banner, barrel, bench, bundle, chain, crate, hall, hammers, heap, lampstand, pool, post, rail, ring, round, sack, stage, together, type Place } from "./works";
import type { P3 } from "./base";

const BLOCK = "#8a857c";
const smoke = (k: Kit, p: V3, size = 1.4, alpha = 0.34, kind: 0 | 1 | 2 = 0) => PLUMES.push({ at: k.to(p) as P3, size, alpha, kind });
const chimney = (k: Kit, x: number, y: number, z: number, h: number, col = "#7f7771") => {
  k.box("stone", x, y, z, 0.8, h, 0.8, col, BARE, 0.85);
  k.box("stone", x, y + h, z, 0.86, 0.18, 0.86, shade(col, 1.2));
  smoke(k, [x, y + h + 0.3, z]);
};

// ── Tusk Yard: mammoths are loaded, fed and brushed here ─────────────
const capstan: Wheel[] = [
  { id: "capstan", at: [2.4, 1.5, 1.2], axis: "y", r: 2.4, look: "capstan", power: { by: "beast", round: 1 }, pace: 0.32, rests: [-1.4, 3.2] },
  { id: "crown", at: [2.4, 4, 1.2], axis: "y", r: 0.95, look: "gear", from: { id: "capstan", how: "shaft" }, rests: [0.7] },
  { id: "pinion", at: [1.45, 4.42, 1.2], axis: "x", r: 0.42, look: "lantern", from: { id: "crown", how: "mesh" }, rests: [-0.4, -4.2] },
  { id: "drum", at: [-3.1, 4.42, 1.2], axis: "x", r: 0.42, look: "drum", thick: 0.3, from: { id: "pinion", how: "shaft" }, rests: [-0.5, 0.5] },
  { id: "low", at: [-3.1, 0.62, 1.2], axis: "x", r: 0.42, look: "drum", thick: 0.3, from: { id: "drum", how: "belt" }, rests: [-0.5, 0.5] },
];
const yard: Place = {
  wheels: capstan,
  draw(k) {
    k.folk = 1;
    const wall = "#b8a078";
    // A long stable: the door of every stall is as high as a mammoth with a load.
    hall(k, 0, 0.3, -6.6, 13.4, 4.4, 3.8, wall);
    k.box("stone", 0, -1.6, -6.6, 13.8, 2, 4.2, shade(BLOCK, 0.8));
    k.at(0, 4.7, -6.6, Math.PI / 2, () => steep(k, "plain", 0, 3.8, 3, 13.4, "#7a8a50", wall, { over: 0.5, boards: LARCH, sway: 0.2 }));
    for (const x of [-4.6, 0, 4.6]) {
      k.box("plain", x, 0.3, -4.66, 2.5, 3.3, 0.14, "#4a3526");
      for (const s of [-1, 1]) k.tube("plain", [[x + s * 1.3, 0.2, -4.5], [x + s * 1.42, 2.4, -4.4], [x + s * 0.5, 4.1, -4.3]], [0.2, 0.16, 0.05], BONE, 6);
    }
    chimney(k, 5.4, 5, -7.2, 3.4);
    // Racks with hay, a trough of melt water, and salt to lick.
    for (const s of [-1, 1])
      k.at(s * 7.4, 0, -1.4, (-s * Math.PI) / 2, () => {
        for (const x of [-1.9, 1.9]) for (const z of [-0.7, 0.8]) post(k, x, 0, z, z < 0 ? 3.3 : 2.7, 0.12);
        loft(k, "plain", [[-2.3, 2.6, 1.2], [2.3, 2.6, 1.2], [2.3, 3.4, -1], [-2.3, 3.4, -1]], [[-2.3, 2.75, 1.2], [2.3, 2.75, 1.2], [2.3, 3.55, -1], [-2.3, 3.55, -1]], "#6e5947");
        k.box("plain", 0, 0.2, -0.2, 3.4, 0.9, 0.9, "#c9a94e");
        for (let i = 0; i < 9; i++) k.beam("plain", [-1.6 + i * 0.4, 0.1, 0.35], [-1.6 + i * 0.4, 1.5, 0.5], 0.04, LARCH, 3);
      });
    k.box("stone", -5.6, 0, 5.4, 3.4, 0.7, 1.1, BLOCK);
    k.box("water", -5.6, 0.62, 5.4, 3, 0.05, 0.8, "#6fb8c0");
    // The frame with the endless rope: sacks go up to the loft on it.
    for (const x of [-3.9, -2.3]) for (const z of [0.2, 2.2]) k.beam("plain", [x, 0, z], [-3.1 + (x + 3.1) * 0.5, 5.4, 1.2], 0.11, LARCH, 5);
    k.beam("plain", [-3.6, 5.3, 1.2], [3.2, 5.3, 1.2], 0.12, LARCH, 5);
    for (const z of [0, 2.4]) k.beam("plain", [3.6, 0, z], [2.7, 5.3, 1.2], 0.12, LARCH, 5);
    k.beam("plain", [2.4, 5.3, 1.2], [2.4, 4.6, 1.2], 0.09, LARCH, 5);
    k.box("plain", -4.9, 3.7, 1.2, 1.8, 0.14, 2.2, LARCH);
    for (const z of [0.3, 2.1]) post(k, -5.6, 0, z, 3.7);
    for (let i = 0; i < 5; i++) sack(k, -5.4 + dice(i) * 0.9, 3.84, 0.5 + i * 0.36, 0.26);
    for (let i = 0; i < 6; i++) sack(k, -2.2 + dice(i * 3) * 0.8, 0, 2.6 + dice(i * 5) * 0.8, 0.28, i % 2 ? "#b89a6a" : "#c8b48c");
    for (const [x, z] of [[6.2, 4.4], [6.9, 4], [6.4, 5.1]]) barrel(k, x, 0, z);
    frame(k, capstan);
  },
  moves: chain(capstan[3], capstan[4], 7, (k) => {
    k.beam("plain", [0, 0, 0], [0.34, -0.1, 0], 0.03, IRON, 3);
    sack(k, 0.44, -0.55, 0, 0.22);
  }),
};

// ── Meltwater Market ─────────────────────────────────────────────────
const market: Place = {
  draw(k) {
    k.folk = 1;
    // The weigh house at the back, where every quarrel ends.
    hall(k, 0, 0.3, -6.2, 5, 6.2, 3.8, "#c0a878");
    k.box("stone", 0, -1.6, -6.2, 5.4, 2, 4.2, BLOCK);
    hall(k, 0, 6.5, -6.2, 3.2, 2.6, 2.8, "#a88a60", TALL);
    k.box("plain", 0, 6.42, -6.2, 5.3, 0.18, 4.1, LARCH);
    k.at(0, 9.1, -6.2, 0, () => steep(k, "plain", 0, 3.2, 2.6, 2.8, "#6e5947", "#a88a60", { boards: LARCH }));
    for (const s of [-1, 1]) k.at(s * 2.1, 6.55, -6.2, 0, () => k.hip("plain", 0, 0, 0, 1.2, 0.9, 4.1, "#6e5947"));
    door(k, 0, -4.3, "human", 0, 0.3, 1.4);
    banner(k, 1.8, 5.6, -4.25, 0.8, 2.6, "#b0573a");
    banner(k, -1.8, 5.6, -4.25, 0.8, 2.6, "#7a8a4a");
    // Its great scales stand outside, so that everybody sees.
    k.beam("plain", [-4.4, 0, -4.4], [-4.4, 3.2, -4.4], 0.14, LARCH, 6);
    k.beam("plain", [-5.7, 3, -4.4], [-3.1, 3.2, -4.4], 0.08, LARCH, 5);
    for (const [x, y] of [[-5.7, 3], [-3.1, 3.2]]) {
      for (const s of [-1, 1]) k.beam("metal", [x, y, -4.4], [x + s * 0.45, y - 1.8, -4.4], 0.02, IRON, 3);
      k.lathe("metal", x, y - 1.95, -4.4, [[0.2, 0], [0.6, 0.14], [0.55, 0.16], [0, 0.05]], 10, COPPER);
    }
    // In the middle melt water comes up in a well with four spouts, warm enough to hold one's hands in.
    pool(k, 0, 0, 0.6, 1.5, "#8f8c88", 8, 0.55);
    bundle(k, 0, 0, 0.6, 0.55, 2, 3);
    shard(k, [0, 1.8, 0.6], [0.1, 1, 0], 1.3, 0.2, COLD);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      k.tube("water", [[Math.sin(a) * 0.4, 1.2, 0.6 + Math.cos(a) * 0.4], [Math.sin(a) * 0.9, 1.1, 0.6 + Math.cos(a) * 0.9], [Math.sin(a) * 1.15, 0.42, 0.6 + Math.cos(a) * 1.15]], 0.06, "#9fe0e0", 5);
    }
    smoke(k, [0, 0.8, 0.6], 1.2, 0.2, 1);
    // Two rings of stalls, each with its own cloth and its own goods.
    for (const [r, n, off] of [[4.6, 7, 0.5], [6.9, 10, 0.2]] as const)
      for (let i = 0; i < n; i++) {
        const a = off + (i / n) * Math.PI * 2;
        const [x, z] = [Math.sin(a) * r, 0.6 + Math.cos(a) * r];
        if (z < -2.6 || (Math.abs(x) < 1.6 && z > 2)) continue;
        k.at(x, 0, z, a + (r < 5 ? 0 : Math.PI), () => stall(k, i * 7 + r));
      }
  },
};
/** One stall: a table, a cloth on four poles, and what lies on it. */
export const stall = (k: Kit, n: number, tier = 0) => {
  const c = choose(CLOTH[tier], n * 1.9);
  k.box("plain", 0, 0.32, 0, 1.7, 0.08, 0.7, LARCH);
  for (const x of [-0.75, 0.75]) for (const z of [-0.28, 0.28]) k.beam("plain", [x, 0, z], [x, z < 0 ? 1.55 : 1.25, z * 1.7], 0.035, LARCH, 4);
  for (let i = 0; i < 4; i++) {
    const [a, b] = [mix(-0.95, 0.95, i / 4), mix(-0.95, 0.95, (i + 1) / 4)];
    k.quad("plain", [[a, 1.22, 0.62], [b, 1.22, 0.62], [b, 1.62, -0.58], [a, 1.62, -0.58]], i % 2 ? c : "#eadfc6");
  }
  const kind = Math.floor(dice(n * 3.1) * 6);
  for (let i = 0; i < 7; i++) {
    const [x, z] = [-0.66 + (i % 4) * 0.42, i < 4 ? 0.12 : -0.16];
    if (kind === 0) k.ball("plain", x, 0.47, z, 0.12, choose(["#c8743a", "#a84a3a", "#7a9a4a"], i + n), 6);
    else if (kind === 1) k.tube("metal", [[x - 0.16, 0.44, z], [x, 0.45, z], [x + 0.17, 0.44, z]], [0.01, 0.07, 0.03], "#94b4c4", 5);
    else if (kind === 2) k.box("plain", x, 0.4, z, 0.3, 0.12 + dice(i) * 0.2, 0.24, choose(CLOTH[1], i + n));
    else if (kind === 3) k.lathe("plain", x, 0.4, z, [[0.08, 0], [0.12, 0.1], [0.06, 0.22], [0.08, 0.26], [0, 0.26]], 7, choose(["#b0683a", "#7a8a8f", "#c8a05a"], i));
    else if (kind === 4) k.ball("plain", x, 0.46, z, 0.13, "#d8a458", 6, 0.6);
    else shard(k, [x, 0.4, z], [dice(i) - 0.5, 1, 0], 0.26, 0.06, choose(["#8fd8ff", "#ff9fae", "#ffd890", "#b0a0f0"], i + n));
  }
};

// ── Ribhall: a tavern in the bones of the first mammoth ──────────────
const ribhall: Place = {
  draw(k) {
    k.folk = 1;
    const bone = BONE;
    k.box("stone", 0, -1.6, -0.6, 8.2, 1.9, 13, shade(BLOCK, 0.85));
    hall(k, 0, 0.3, -0.6, 7.4, 2.5, 12.2, "#a88a62", SHOP);
    hall(k, 0, 2.8, -0.8, 6.4, 2, 11.4, "#94754e");
    hall(k, 0, 4.8, -1.2, 4.2, 1.8, 9.6, "#a88a62", TALL);
    // The hide, tight from rib to rib.
    const Z = [-7, -5.2, -3.4, -1.6, 0.2, 2, 3.8, 5];
    const line = (t: number, s: number): [number, number] => [s * (Math.sin(t * Math.PI * 0.62) * 4.5 + 0.1) * (t > 0.9 ? 0.98 : 1), 7.6 - t * 4.8 - t * t * 1.2];
    const swell = (z: number) => 1 - 0.025 * (z + 1.2) ** 2 * 0.42;
    for (let i = 0; i < Z.length - 1; i++)
      for (const s of [-1, 1])
        for (let j = 0; j < 4; j++) {
          const P = (n: number, m: number): V3 => {
            const [x, y] = line(m / 6, s);
            return [x * swell(Z[n]), y - (1 - swell(Z[n])) * 3, Z[n]];
          };
          const q: [V3, V3, V3, V3] = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)];
          k.quad("plain", s > 0 ? q : (q.reverse() as typeof q), shade("#8a5f42", 0.86 + dice(i * 7 + j + s) * 0.3));
        }
    for (const z of Z)
      for (const s of [-1, 1]) {
        const g = swell(z);
        const pts = Array.from({ length: 9 }, (_, j): V3 => {
          const [x, y] = line(j / 8, s);
          return [x * g * 1.05, y - (1 - g) * 3 + 0.08, z];
        });
        pts.push([s * 4.3 * g, 0, z]);
        k.tube("plain", pts, [0.3, 0.28, 0.26, 0.24, 0.23, 0.22, 0.21, 0.2, 0.19, 0.24], bone, 7);
      }
    // Its back, knuckle by knuckle, and the tail that everybody hangs a hat on.
    for (let i = 0; i < 22; i++) {
      const z = 5.2 - i * 0.62;
      const y = 7.75 - (1 - swell(z)) * 3;
      k.ball("plain", 0, y, z, 0.36, bone, 7, 0.8);
      k.beam("plain", [0, y, z], [0, y + 0.75, z - 0.2], 0.1, bone, 4);
    }
    k.tube("plain", [[0, 5.6, -8], [0, 4, -8.7], [0.3, 2.4, -8.4]], [0.3, 0.2, 0.05], bone, 6);
    // The skull over the door, and the tusks one walks in between.
    k.at(0, 4.9, 5.9, 0, () => {
      k.ball("plain", 0, 1.1, 0, 1.55, bone, 12, 1.02);
      k.box("plain", 0, -1.3, 0.7, 1.7, 2, 1.2, bone, BARE, 1.15);
      for (const s of [-1, 1]) {
        k.ball("plain", s * 0.75, 0.75, 1.05, 0.42, "#3a2c26", 9);
        k.ball("glow", s * 0.75, 0.75, 1.24, 0.2, "#ffb052", 7);
        k.tube("plain", [[s * 0.8, -0.9, 1], [s * 1.7, -2.6, 2], [s * 2.6, -3.6, 3.3], [s * 2.5, -2.6, 4.6], [s * 1.6, -1.2, 5]], [0.34, 0.32, 0.27, 0.18, 0.03], "#f0e4c8", 8);
      }
      k.ball("plain", 0, 0.1, 1.3, 0.34, "#3a2c26", 8);
    });
    door(k, 0, 5.5, "human", 0, 0.3, 1.7);
    chimney(k, -2.4, 5.2, -4.6, 4.2);
    chimney(k, 2.2, 5.2, 0.6, 3.6);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) barrel(k, s * (4.9 + (i % 2) * 0.4), 0, 3.4 - i * 0.7, 0.3, 0.8);
      k.box("plain", s * 5.2, 0.42, -0.6, 0.9, 0.08, 2.2, LARCH);
      for (const o of [-0.8, 0.8]) {
        k.box("plain", s * 5.2, 0, -0.6 + o, 0.5, 0.42, 0.1, LARCH);
        bench(k, s * 5.2 + o, 0, -0.6, 2, Math.PI / 2);
      }
      lampstand(k, s * 3.4, 0, 7.2, "#ffb052", 1.8);
    }
  },
};

// ── The Undersmithy: two in a wheel, three hammers ───────────────────
const forge: Wheel[] = [
  { id: "tread", at: [5.4, 2.4, 2.2], axis: "x", r: 2.05, look: "tread", thick: 0.55, power: { by: "feet", way: [0, 0, 1] }, pace: 0.4, rests: [-0.85, 0.85] },
  { id: "great", at: [4, 2.4, 2.2], axis: "x", r: 1.5, look: "gear", from: { id: "tread", how: "shaft" }, rests: [-0.45] },
  { id: "small", at: [4, 2.4, 0.2], axis: "x", r: 0.5, look: "lantern", from: { id: "great", how: "mesh" }, rests: [0.4] },
  { id: "noses", at: [0, 2.4, 0.2], axis: "x", r: 0.34, look: "drum", thick: 2.6, from: { id: "small", how: "shaft" }, rests: [-3.1, 3] },
];
const smithy: Place = {
  wheels: forge,
  draw(k) {
    k.folk = 2;
    const c = "#85807a";
    k.box("stone", 0, -1.6, -4.6, 12.4, 1.95, 6.2, shade(c, 0.8));
    hall(k, 0, 0.35, -4.8, 11.6, 4.4, 5.4, c, SHOP, 0.96);
    k.box("stone", 0, 4.7, -4.8, 11.8, 0.4, 5.6, shade(c, 1.18));
    hall(k, 0, 5.1, -5, 8.2, 3.2, 4.2, shade(c, 1.06));
    k.box("stone", 0, 8.3, -5, 8.7, 0.4, 4.7, shade(c, 1.2));
    k.at(0, 8.7, -5, Math.PI / 2, () => vault(k, "plain", 0, 4.4, 1.5, 8.2, "#5a5f68", shade(c, 1.1)));
    // Two chimneys that were left standing when the rest was cut away.
    for (const [x, h] of [[-4.9, 15.6], [5, 13.4]] as const) {
      bundle(k, x, 0, -6.2, 1.5, h, x);
      k.lathe("glow", x, h * 0.98, -6.2, [[0.5, 0], [0, 0.05]], 6, "#ff9a50");
      smoke(k, [x, h + 0.6, -6.2], 2.3, 0.44, 2);
    }
    // Three hearths open to the yard.
    for (const x of [-3.6, 0, 3.6]) {
      k.box("stone", x, 0.35, -1.9, 2, 2.1, 0.7, shade(c, 0.9));
      k.lid("glow", [[x - 0.62, 0.5, -1.52], [x + 0.62, 0.5, -1.52], [x + 0.62, 1.3, -1.52], [x + 0.32, 1.75, -1.52], [x - 0.32, 1.75, -1.52], [x - 0.62, 1.3, -1.52]], "#ff8a3a");
      k.box("stone", x, 2.45, -1.9, 2.4, 0.44, 0.9, shade(c, 1.2));
      // An anvil on a stump under every hammer.
      k.lathe("plain", x * 0.45, 0, -1.02 + 0.2, [[0.36, 0], [0.32, 0.9], [0, 0.9]], 9, LARCH);
      k.box("metal", x * 0.45, 0.9, -0.82, 0.6, 0.62, 0.5, IRON);
      k.box("glow", x * 0.45, 1.52, -0.82, 0.5, 0.05, 0.16, "#ffb060");
    }
    k.box("plain", 0, 0, 3.8, 4.4, 0.5, 0.7, LARCH);
    for (let i = 0; i < 6; i++) k.beam("metal", [-1.9 + i * 0.7, 0.55, 3.6], [-1.7 + i * 0.7, 0.55, 4.1], 0.05, i % 2 ? "#aeb6c0" : COPPER, 4);
    k.box("stone", -4.4, 0, 3, 1.7, 0.6, 1, shade(c, 0.9));
    k.box("water", -4.4, 0.54, 3, 1.4, 0.05, 0.7, "#5f9aa8");
    smoke(k, [-4.4, 0.7, 3], 0.9, 0.25, 1);
    heap(k, -6.4, 0, 1.4, 1.3, "#3a3436", 4);
    for (let i = 0; i < 5; i++) k.beam("plain", [-6.9 + i * 0.3, 0, -0.9], [-6.7 + i * 0.3, 1.7, -1.4], 0.04, i % 2 ? "#aeb6c0" : LARCH, 4);
    frame(k, forge, "plain");
  },
  moves: hammers(forge[3], [-1.62, 0, 1.62], 1.05, "#6a717c"),
};

// ── The Sorting House: what comes out of the mines is told apart ─────
const sift: Wheel[] = [
  { id: "wheel", at: [6.4, 3, -2.4], axis: "x", r: 2.6, look: "water", thick: 0.5, power: { by: "water", at: [6.4, 5.5, -1.7] }, pace: 0.5, rests: [-0.85, 0.85] },
  { id: "bull", at: [4.9, 3, -2.4], axis: "x", r: 1.3, look: "gear", from: { id: "wheel", how: "shaft" }, rests: [-0.4] },
  { id: "lay", at: [4.9, 3, -0.4], axis: "x", r: 0.7, look: "gear", from: { id: "bull", how: "mesh" }, rests: [0.4] },
  { id: "top", at: [2.3, 3, -0.4], axis: "x", r: 0.55, look: "drum", thick: 0.4, from: { id: "lay", how: "shaft" }, rests: [-0.7, 0.7] },
  { id: "foot", at: [2.3, 0.7, 3.6], axis: "x", r: 0.55, look: "drum", thick: 0.4, from: { id: "top", how: "belt" }, rests: [-0.7, 0.7] },
  { id: "pulley", at: [-0.6, 3, -0.4], axis: "x", r: 0.5, look: "drum", thick: 0.2, from: { id: "top", how: "shaft" }, rests: [-0.4] },
  { id: "barrel", at: [-0.6, 1.5, 1.6], axis: "x", r: 0.8, look: "drum", thick: 0.2, from: { id: "pulley", how: "belt" }, rests: [0.35] },
  { id: "trommel", at: [-3, 1.5, 1.6], axis: "x", r: 0.72, look: "lantern", thick: 1.7, from: { id: "barrel", how: "shaft" }, rests: [-2, 2] },
];
const ORES = ["#e8c04a", "#d4dce4", "#c8743a", "#7fd0ff", "#c04a6a"];
const sorting: Place = {
  wheels: sift,
  draw(k) {
    k.folk = 2;
    const c = "#7d7f86";
    k.box("stone", -1.4, -1.6, -4.8, 11.4, 1.95, 5.4, shade(c, 0.8));
    // Three steps up against the slope, for ore comes in at the top and goes out at the bottom.
    hall(k, -1.4, 0.35, -4.4, 10.6, 3.2, 4.6, c, SHOP, 0.97);
    k.box("stone", -1.4, 3.55, -4.4, 10.8, 0.34, 4.8, shade(c, 1.2));
    hall(k, -2.2, 3.89, -5, 8, 3.2, 3.6, shade(c, 1.08));
    k.box("stone", -2.2, 7.09, -5, 8.4, 0.34, 3.9, shade(c, 1.22));
    hall(k, -3.4, 7.43, -5.2, 4.6, 2.8, 3, shade(c, 1.14));
    k.at(-3.4, 10.23, -5.2, 0, () => k.hip("plain", 0, 0, 0, 5.2, 1.7, 3.6, "#5a5248"));
    door(k, -5.2, -2.1, "dwarf", 0, 0.35, 1.3);
    // The water comes on a launder from the rock behind and leaves by a gutter.
    k.box("plain", 6.4, 5.62, -5.2, 0.9, 0.1, 6.6, LARCH);
    for (const s of [-1, 1]) k.box("plain", 6.4 + s * 0.42, 5.62, -5.2, 0.08, 0.36, 6.6, LARCH);
    k.box("water", 6.4, 5.7, -5.2, 0.74, 0.1, 6.6, "#7fc4d0");
    for (const z of [-8, -4.6]) for (const s of [-1, 1]) k.beam("plain", [6.4 + s * 0.7, 0, z], [6.4 + s * 0.3, 5.6, z], 0.1, LARCH, 4);
    k.tube("water", [[6.4, 5.72, -1.95], [6.4, 5.6, -1.5], [6.4, 4.6, -0.6], [6.4, 2.4, 0.1], [6.4, 0.2, 0.2]], [0.3, 0.3, 0.26, 0.3, 0.36], "#a8dce4", 6);
    k.box("water", 6.4, 0.02, 1.4, 1, 0.08, 5, "#6fb4c4");
    for (const s of [-1, 1]) k.box("stone", 6.4 + s * 0.62, 0, 1.4, 0.24, 0.3, 5, shade(c, 0.9));
    // Five heaps, five colours: gold, silver, copper, blue gems and red.
    ORES.forEach((o, i) => {
      k.at(-6.6 + i * 1.72, 0, 5 + Math.sin(i * 1.2) * 0.5, 0, () => {
        k.box("plain", 0, 0, -0.75, 1.5, 0.7, 0.1, LARCH);
        for (const s of [-1, 1]) k.box("plain", s * 0.75, 0, -0.1, 0.1, 0.6, 1.4, LARCH);
        heap(k, 0, 0, 0, 0.72, "#6a6870", i);
        for (let j = 0; j < 9; j++) shard(k, [(dice(i * 9 + j) - 0.5) * 0.8, 0.22 + dice(j + i) * 0.16, (dice(i * 5 + j * 3) - 0.5) * 0.7], [dice(j) - 0.5, 1, dice(j * 3) - 0.5], 0.3, 0.09, o, i < 3 ? "gold" : "ice");
      });
    });
    // A hopper over the turning sieve, and the bin where the buckets are filled.
    loft(k, "plain", plate(0.6, 0.6, 2.4, -4.6, 1.6), plate(1.5, 1.5, 3.4, -4.6, 1.6), LARCH);
    for (const s of [-1, 1]) k.beam("plain", [-4.6 + s * 0.7, 0, 0.9], [-4.6 + s * 0.6, 3.3, 1], 0.09, LARCH, 4);
    k.box("plain", 2.3, 0, 4.7, 1.6, 0.7, 1, LARCH);
    heap(k, 2.3, 0.3, 4.7, 0.6, "#5f5c62", 8);
    frame(k, sift);
  },
  moves: chain(sift[3], sift[4], 9, (k, i) => {
    k.lathe("metal", 0, -0.1, 0, [[0.16, 0], [0.26, 0.26], [0, 0.22]], 7, IRON);
    k.ball("stone", 0, 0.16, 0, 0.17, i % 3 ? "#5f5c62" : ORES[i % 5], 5);
  }),
};

// ── The Wool Mill ────────────────────────────────────────────────────
const mill: Wheel[] = [
  { id: "sails", at: [-2.6, 10.6, 1.5], axis: "z", r: 3.7, look: "sail", power: { by: "wind", pitch: 1 }, pace: 0.55, rests: [-0.7] },
  { id: "brake", at: [-2.6, 10.6, 0.95], axis: "z", r: 0.7, look: "gear", from: { id: "sails", how: "shaft" }, rests: [-0.2] },
  { id: "wallower", at: [-2.6, 9.9, 1.3], axis: "y", r: 0.35, look: "lantern", thick: 0.1, from: { id: "brake", how: "mesh" }, rests: [-0.4, -8.4] },
  { id: "spur", at: [-2.6, 1.7, 1.3], axis: "y", r: 0.9, look: "gear", from: { id: "wallower", how: "shaft" }, rests: [-0.5] },
  { id: "card", at: [-1.7, 2.2, 1.3], axis: "x", r: 0.5, look: "lantern", from: { id: "spur", how: "mesh" }, rests: [0.4] },
  { id: "comb", at: [1.4, 2.2, 1.3], axis: "x", r: 0.6, look: "drum", thick: 1.3, col: "#c8c0ae", from: { id: "card", how: "shaft" }, rests: [-1.6, 1.6] },
  { id: "teaser", at: [1.4, 2.2, 2.9], axis: "x", r: 0.5, look: "drum", thick: 1.3, col: "#b09468", from: { id: "comb", how: "belt" }, rests: [-1.6, 1.6] },
];
const wool: Place = {
  wheels: mill,
  draw(k) {
    k.folk = 1;
    k.lathe("stone", -2.6, -1.6, -1.6, [[2.8, 0], [2.8, 1.9], [0, 1.9]], 10, BLOCK);
    round(k, -2.6, 0.3, -1.6, 2.6, 8.8, 10, "#c4b490", undefined, 0.76);
    k.lathe("plain", -2.6, 9, -1.6, [[2.4, 0], [2.3, 0.2], [1.8, 1.5], [0.9, 2.6], [0, 3]], 10, "#7a6350");
    k.beam("plain", [-2.6, 10.6, -0.6], [-2.6, 10.6, 0.9], 0.3, LARCH, 6);
    k.box("plain", -2.6, 9.45, 0.7, 1.6, 0.14, 1.6, LARCH);
    for (const s of [-1, 1]) k.beam("plain", [-2.6 + s * 0.6, 8.3, 0.2], [-2.6 + s * 0.6, 9.45, 1.3], 0.08, LARCH, 4);
    k.box("stone", 3, -1.6, -3, 7.2, 1.9, 5, BLOCK);
    hall(k, 3, 0.3, -3, 6.8, 3.4, 4.6, "#b89a70", SHOP);
    k.at(3, 3.7, -3, Math.PI / 2, () => steep(k, "plain", 0, 4.6, 3.1, 6.8, "#828c54", "#b89a70", { boards: LARCH, sway: 0.2, over: 0.45 }));
    door(k, 5.2, -0.7, "human", 0, 0.3, 1.2);
    // Under a roof on posts the drums comb what the herd lost in spring.
    for (const x of [-0.7, 3.6]) post(k, x, 0, 3.8, 3.1);
    loft(k, "plain", [[-1, 3, 4.2], [3.9, 3, 4.2], [3.9, 3.7, -0.7], [-1, 3.7, -0.7]], [[-1, 3.12, 4.2], [3.9, 3.12, 4.2], [3.9, 3.85, -0.7], [-1, 3.85, -0.7]], "#7a6350");
    // Fleeces and dyed cloth on lines.
    for (let i = 0; i < 4; i++) {
      const z = 4.9 + i * 0.7;
      for (const x of [-6 + i * 0.7, -2]) post(k, x, 0, z, 1.7, 0.05);
      k.beam("plain", [-6 + i * 0.7, 1.68, z], [-2, 1.68, z], 0.018, BONE, 3);
      for (let j = 0; j < 4 - i * 0.5; j++) loft(k, "plain", plate(0.7, 0.03, 0.62, -5.2 + i * 0.7 + j * 0.86, z), plate(0.7, 0.03, 1.66, -5.2 + i * 0.7 + j * 0.86, z), choose(["#e8dcc0", "#a8503a", "#e8dcc0", "#5a7a8a", "#c49a4a", "#7a4a6a"], i * 5 + j));
    }
    for (let i = 0; i < 5; i++) k.ball("plain", 4.6 + dice(i) * 1.2, 0.3 + (i > 2 ? 0.42 : 0), 1.6 + (i % 3) * 0.7, 0.42, i % 2 ? "#a07a58" : "#d8c8a4", 7, 0.8);
    frame(k, mill);
  },
};

// ── the two stations of the trolley ──────────────────────────────────
const station = (goods: boolean): Place => ({
  draw(k) {
    k.folk = 3;
    const c = goods ? "#8a6f52" : "#a8744c";
    k.box("stone", 3.3, -1.6, 0.6, 3.6, 1.95, 6.6, BLOCK);
    hall(k, 3.3, 0.35, 0.6, 3.1, 3.3, 6, c, SHOP);
    k.box("metal", 3.3, 3.6, 0.6, 3.4, 0.2, 6.3, COPPER);
    hall(k, 3.3, 3.8, 0.2, 2.5, 2.4, 3.6, shade(c, 1.15));
    k.at(3.3, 6.2, 0.2, 0, () => vault(k, "metal", 0, 2.7, 1, 3.8, PATINA, COPPER));
    k.at(1.7, 0, 0.6, -Math.PI / 2, () => door(k, 0, 0, "gnome", 0, 0.35, 1.5));
    // A roof over both tracks: glass between bent ribs.
    for (let i = 0; i < 6; i++) {
      const z = -3 + i * 1.5;
      k.tube("metal", [[-4.2, 0, z], [-4.1, 2.8, z], [-2.8, 4.6, z], [-0.6, 5, z], [1.75, 3.7, z]], 0.11, PATINA, 6);
      if (i) k.quad("glass", [[-2.8, 4.6, z], [-0.6, 5, z], [-0.6, 5, z - 1.5], [-2.8, 4.6, z - 1.5]], "#c8ecf4");
      if (i) k.quad("glass", [[-0.6, 5, z], [1.75, 3.7, z], [1.75, 3.7, z - 1.5], [-0.6, 5, z - 1.5]], "#c8ecf4");
    }
    k.box("stone", -3.9, 0, 0.6, 0.8, 0.5, 7, BLOCK);
    if (goods) {
      for (let i = 0; i < 8; i++) crate(k, -4.8 + dice(i) * 0.5, Math.floor(i / 5) * 0.42, -2.2 + (i % 5) * 0.75, 0.5, i % 3 ? "#a07a50" : "#7a6a52");
      for (let i = 0; i < 4; i++) barrel(k, 1.3, 0, 3.9 + i * 0.36 - 1, 0.2, 0.55);
      k.beam("metal", [1.4, 0, -2.8], [1.4, 3.6, -2.8], 0.12, IRON, 6);
      k.beam("metal", [1.4, 3.5, -2.8], [-0.6, 3.9, -2.8], 0.09, IRON, 5);
      k.beam("plain", [-0.5, 3.85, -2.8], [-0.5, 2.2, -2.8], 0.02, BONE, 3);
      crate(k, -0.5, 1.8, -2.8, 0.6);
    } else {
      // No bench along the platform: the lowest room of a standing car reaches over it to the wall, and the riders queue.
      // A clock that shows not the hour but how full the tank over the upper stop is.
      k.beam("metal", [1.3, 0, 4.4], [1.3, 2.7, 4.4], 0.08, PATINA, 6);
      k.at(1.3, 3, 4.4, 0, () => {
        k.tube("gold", [[0, 0, -0.1], [0, 0, 0.1]], 0.46, "#e0b060", 14);
        k.pane("plain", 0, 0, 0.11, 0.38, "#f4ead0", 14);
        k.beam("metal", [0, 0, 0.13], [0.2, 0.2, 0.13], 0.025, IRON, 3);
      });
    }
    banner(k, 3.3, 3.4, 3.72, 1, 1.7, goods ? "#c49a4a" : "#2f7f86");
  },
});

// ── Northleg ─────────────────────────────────────────────────────────
const barracks: Place = {
  draw(k) {
    k.folk = 1;
    const c = "#7f8794";
    k.box("stone", 0, -1.6, -6.4, 13.6, 1.95, 5, shade(c, 0.8));
    hall(k, 0, 0.35, -6.4, 12.6, 5.2, 4.4, c);
    k.box("stone", 0, 5.5, -6.4, 13, 0.4, 4.8, shade(c, 1.2));
    k.at(0, 5.9, -6.4, Math.PI / 2, () => steep(k, "plain", 0, 4.4, 3, 12.4, "#46566e", c, { boards: "#8e3f37", over: 0.2 }));
    for (const s of [-1, 1]) {
      k.folk = 5;
      round(k, s * 7, 0.3, -5, 1.6, 10.4, 6, BASALT[2]);
      k.folk = 1;
      k.lathe("stone", s * 7, 10.4, -5, [[1.5, 0], [2.1, 0.7], [2.1, 1.1], [0, 1.1]], 6, shade(BASALT[2], 1.2));
      for (let i = 0; i < 6; i++) horn(k, [s * 7 + Math.sin(i * 1.047) * 1.7, 11.4, -5 + Math.cos(i * 1.047) * 1.7], i * 1.047, 0.36, 1.7, -0.1, BASALT[2]);
      k.lathe("plain", s * 7, 11.4, -5, [[1.4, 0], [0, 3]], 6, "#a8323a");
      banner(k, s * 7, 9.6, -3.3, 1.1, 4.6, "#a8323a");
      // The wings where they eat and mend: low, with a walk before them.
      k.box("stone", s * 7.4, -1.6, 0.6, 2.8, 1.95, 7, shade(c, 0.8));
      hall(k, s * 7.6, 0.35, 0.4, 2.2, 3.2, 6.2, shade(c, 1.08), SHOP);
      k.at(s * 7.6, 3.55, 0.4, 0, () => k.hip("plain", 0, 0, 0, 2.9, 1.5, 6.8, "#4d5a66"));
    }
    door(k, 0, -4.2, "human", 1, 0.35, 1.8);
    banner(k, -2.4, 5, -4.1, 1.3, 3.6, "#a8323a");
    banner(k, 2.4, 5, -4.1, 1.3, 3.6, "#a8323a");
    // Sand to fall in, men of straw, racks, and a rail to hit with a staff.
    k.lathe("plain", 0, 0.02, 1.6, [[4.8, 0], [4.8, 0.05], [0, 0.05]], 20, "#c4b08a");
    for (const [x, z] of [[-3, 0], [-1, -0.8], [1, -0.8], [3, 0]]) {
      post(k, x, 0, z, 1.5, 0.07);
      k.beam("plain", [x - 0.45, 1.15, z], [x + 0.45, 1.15, z], 0.06, LARCH, 4);
      k.lathe("plain", x, 0.6, z, [[0.16, 0], [0.26, 0.3], [0.16, 0.66], [0, 0.66]], 7, "#d0b468");
      k.ball("plain", x, 1.45, z, 0.16, "#d8c080", 6);
    }
    for (const s of [-1, 1])
      k.at(s * 5.4, 0, 3.2, s * -0.7, () => {
        k.box("plain", 0, 0.5, 0, 2.2, 0.08, 0.1, LARCH);
        k.box("plain", 0, 1.1, -0.1, 2.2, 0.08, 0.1, LARCH);
        for (const x of [-1, 1]) post(k, x, 0, -0.05, 1.3, 0.06);
        for (let i = 0; i < 7; i++) k.beam("plain", [-0.9 + i * 0.3, 0, 0.18], [-0.9 + i * 0.3, 1.9, -0.24], 0.025, LARCH, 3);
        for (let i = 0; i < 7; i++) k.lathe("metal", -0.9 + i * 0.3, 1.9, -0.24, [[0.06, 0], [0, 0.26]], 4, "#c4ccd6");
      });
  },
};
const exchange: Place = {
  draw(k) {
    k.folk = 1;
    const c = "#d8c49a";
    for (let i = 0; i < 3; i++) k.box("stone", 0, -1.6 + i * 0.22, -0.8 + (2 - i) * 0.2, 13 - i * 0.7, 1.7, 12.6 - i * 0.7, shade("#a09a90", 0.95 + i * 0.05));
    hall(k, 0, 0.5, -1.4, 10, 6.4, 8.6, c, TALL);
    // Columns of the black rock before a pale house, for the money came out of the rock.
    for (let i = 0; i < 6; i++) column(k, -4.6 + i * 1.84, 3.9, 0.4, 6.2, 0.42, BASALT[1], { tilt: 0 });
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) column(k, s * 5.6, 2 - i * 2.1, 0.4, 6.2, 0.36, BASALT[1]);
    k.box("stone", 0, 6.2, 0.1, 12.4, 0.8, 9.4, shade(c, 1.1));
    k.box("plain", 0, 6.35, 4.84, 9, 0.5, 0.06, "#a8323a");
    for (let i = 0; i < 9; i++) k.ball("gold", -4 + i, 6.6, 4.9, 0.14, "#e8c04a", 6);
    round(k, 0, 7, -1.2, 3.7, 3.6, 12, shade(c, 1.06), TALL);
    k.lathe("stone", 0, 10.5, -1.2, [[3.7, 0], [4.1, 0.2], [4.1, 0.5], [0, 0.5]], 12, shade(c, 1.15));
    k.dome("metal", 0, 11, -1.2, 3.6, 3.5, PATINA, 18, 0.12);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      k.tube("gold", Array.from({ length: 6 }, (_, j): V3 => {
        const t = (j / 5) * (Math.PI / 2);
        return [Math.sin(a) * 3.66 * Math.cos(t) * (1 + 0.12 * Math.sin(2 * t) * (1 - j / 5)), 11.02 + 3.5 * Math.sin(t), -1.2 + Math.cos(a) * 3.66 * Math.cos(t) * (1 + 0.12 * Math.sin(2 * t) * (1 - j / 5))];
      }), 0.07, "#e0b060", 5);
    }
    round(k, 0, 14.3, -1.2, 0.8, 1.6, 8, shade(c, 1.1), BARE);
    k.lathe("gold", 0, 15.9, -1.2, [[1, 0], [0.5, 0.5], [0.1, 1.6], [0, 1.9]], 8, "#e0b060");
    door(k, 0, 2.9, "human", 1, 0.5, 2.2);
    for (const s of [-1, 1]) {
      lampstand(k, s * 2.4, 0.5, 5.2, "#ffc48a", 2);
      banner(k, s * 3.6, 5.8, 2.98, 1, 3.6, "#2f6a8a");
    }
    // Yesterday's prices on slates, today's in chalk.
    k.box("plain", -6.6, 0.6, 4.2, 0.12, 2, 2.6, "#2e3640");
    for (let i = 0; i < 6; i++) k.box("plain", -6.52, 0.85 + i * 0.27, 4.2 + (dice(i) - 0.5) * 0.6, 0.03, 0.06, 1.2 + dice(i * 3) * 0.7, "#e8e4d8");
  },
};
/** A dwarf twice the height of a house who holds up the door of the hall. */
const giant = (k: Kit, x: number, z: number, s: number, col: string) =>
  k.at(x, 0, z, 0, () => {
    const c = (f: number) => shade(col, f);
    k.box("stone", 0, 0, 0.1, 1.9, 0.7, 1.8, c(0.9));
    for (const o of [-1, 1]) k.box("stone", o * 0.42, 0.7, 0.1, 0.66, 1.5, 0.8, c(0.95), BARE, 0.94);
    k.box("stone", 0, 2.1, 0, 1.7, 2.4, 1.15, c(1), BARE, 1.16);
    k.box("stone", 0, 2.35, 0.62, 1.8, 0.3, 0.12, c(1.25));
    loft(k, "stone", plate(0.7, 0.3, 2.7, 0, 0.72), plate(1.3, 0.7, 4.7, 0, 0.45), c(1.18));
    k.box("stone", 0, 4.5, 0.05, 1.05, 1.05, 1, c(1.06), BARE, 0.9);
    k.box("stone", 0, 4.95, 0.62, 0.3, 0.42, 0.3, c(1.16));
    k.box("stone", 0, 5.3, 0.1, 1.24, 0.4, 1.2, c(0.86));
    for (const o of [-1, 1]) {
      k.beam("stone", [o * 1.02, 4.3, 0], [o * 1.4, 5.2, 0.24], 0.34, c(1), 6);
      k.beam("stone", [o * 1.4, 5.2, 0.24], [o * 0.86, 6.5, 0.1], 0.3, c(1.04), 6);
      k.box("stone", o * 0.86, 6.4, 0.1, 0.62, 0.4, 0.7, c(1.1));
    }
    k.beam("metal", [-s * 1.0, 0.7, 1], [-s * 1.0, 2.6, 0.9], 0.09, IRON, 5);
    k.box("metal", -s * 1.0, 2.4, 0.9, 1, 0.5, 0.45, IRON);
  });
const masters: Place = {
  draw(k) {
    k.folk = 2;
    const c = "#928c84";
    k.box("stone", 0, -1.6, -2.2, 12.4, 2, 9.4, shade(c, 0.8));
    hall(k, 0, 0.4, -2.6, 11, 6.2, 7.6, c, undefined, 0.97);
    k.box("stone", 0, 6.6, -2, 11.8, 1.5, 9, shade(c, 1.16));
    for (let i = 0; i < 9; i++) k.box("gold", -4.4 + i * 1.1, 6.95, 2.53, 0.62, 0.8, 0.08, i % 2 ? COPPER : "#d8b050");
    hall(k, 0, 8.1, -3, 8, 3.4, 5.4, shade(c, 1.06));
    k.box("stone", 0, 11.5, -3, 8.6, 0.5, 6, shade(c, 1.2));
    hall(k, 0, 12, -3.2, 4.6, 2.6, 3.4, shade(c, 1.1), TALL);
    k.box("stone", 0, 14.6, -3.2, 5.2, 0.5, 4, shade(c, 1.2));
    k.box("stone", 0, 15.1, -3.2, 3, 0.6, 2.2, shade(c, 1.05));
    k.lathe("glow", 0, 15.7, -3.2, [[0.6, 0], [0.4, 0.5], [0, 0.9]], 6, "#ff9a50");
    giant(k, -3.4, 1.9, 1, "#a09a92");
    giant(k, 3.4, 1.9, -1, "#a09a92");
    door(k, 0, 1.2, "dwarf", 1, 0.4, 2.6);
    // What each guild makes, on a pole of its own.
    [-5.6, -4.6, 4.6, 5.6].forEach((x, i) => {
      post(k, x, 0, 4.6, 3.6, 0.07, IRON, "metal");
      k.at(x, 3.7, 4.6, 0, () => {
        if (i === 0) k.gear("gold", 0.34, 0.06, 9, "#d8b050", 4);
        else if (i === 1) shard(k, [0, -0.3, 0], [0, 1, 0], 0.8, 0.18, COLD);
        else if (i === 2) {
          k.box("metal", 0, 0, 0, 0.7, 0.3, 0.26, "#aeb6c0");
          k.beam("plain", [0, -0.4, 0], [0, 0.05, 0], 0.05, LARCH, 4);
        } else k.lathe("gold", 0, -0.2, 0, [[0.1, 0], [0.3, 0.3], [0.26, 0.6], [0, 0.6]], 8, COPPER);
      });
    });
  },
};
const scenes: Wheel[] = [
  { id: "weight", at: [-3.4, 6.2, 4.2], axis: "z", r: 0.55, look: "drum", thick: 0.24, power: { by: "weight", at: [-3.95, 6.2, 4.2] }, pace: 0.5, rests: [-0.4, 0.4] },
  { id: "arbor", at: [-3.4, 6.2, 4.75], axis: "z", r: 0.4, look: "gear", from: { id: "weight", how: "shaft" }, rests: [0.2] },
  { id: "sky", at: [-1.2, 6.2, 4.75], axis: "z", r: 1.8, look: "gear", col: "#e0b060", from: { id: "arbor", how: "mesh" }, rests: [-0.5] },
  { id: "sea", at: [1.9, 6.2, 4.75], axis: "z", r: 1.3, look: "gear", col: COPPER, from: { id: "sky", how: "mesh" }, rests: [-0.5] },
];
const playhouse: Place = {
  wheels: scenes,
  draw(k) {
    k.folk = 3;
    const c = "#b86a58";
    k.lathe("stone", 0, -1.6, -0.6, [[6, 0], [6, 1.95], [0, 1.95]], 14, BLOCK);
    round(k, 0, 0.35, -0.8, 5.4, 3.4, 14, c, SHOP);
    k.lathe("gold", 0, 3.7, -0.8, [[5.4, 0], [5.8, 0.2], [5.8, 0.45], [0, 0.45]], 14, COPPER);
    round(k, 0, 4.1, -0.8, 4.9, 4.2, 14, shade(c, 1.15));
    k.lathe("plain", 0, 8.3, -0.8, [[5.4, -0.1], [4.6, 0.7], [2.6, 2.6], [1.3, 3.4], [0, 3.4]], 14, "#4a7a8a");
    round(k, 0, 11.5, -0.8, 1.2, 1.7, 8, "#e0c890", TALL);
    k.lathe("gold", 0, 13.2, -0.8, [[1.5, 0], [1, 0.4], [0.2, 1.4], [0, 1.6]], 8, "#e0b060");
    // Over the way in turn a day and a night, by a bag of sand that sinks.
    k.box("plain", 0, 4.2, 4.1, 8.6, 0.24, 1.2, LARCH);
    for (const s of [-1, 1]) {
      k.beam("plain", [s * 4.1, 0, 4.5], [s * 4.1, 8.4, 4.5], 0.16, LARCH, 6);
      loft(k, "plain", [[s * 2.9 - 0.9, 0.4, 4.6], [s * 2.9 + 0.9, 0.4, 4.6], [s * 2.9 + 0.9, 0.4, 4.4], [s * 2.9 - 0.9, 0.4, 4.4]], [[s * 3.4 - 0.5, 4.2, 4.6], [s * 3.4 + 0.5, 4.2, 4.6], [s * 3.4 + 0.5, 4.2, 4.4], [s * 3.4 - 0.5, 4.2, 4.4]], "#a83a4a");
    }
    k.tube("plain", [[-4.3, 8.3, 4.5], [0, 9.6, 4.5], [4.3, 8.3, 4.5]], 0.14, "#e0b060", 6);
    door(k, 0, 4.4, "gnome", 1, 0.35, 2.4);
    for (let i = 0; i < 7; i++) k.ball("glow", -3 + i, 4.6, 4.8, 0.13, i % 2 ? "#ffd890" : "#ff9a8a", 6);
    // Masks on the posts of the walk round it.
    for (let i = 0; i < 8; i++) {
      const a = 0.9 + i * 0.63;
      lampstand(k, Math.sin(a) * 6.7, 0, -0.8 + Math.cos(a) * 6.7, i % 2 ? "#ffd890" : "#ff9a8a", 1.7);
    }
    frame(k, scenes, "plain");
  },
  moves: (make, train) => {
    // Sun and moon are painted on the big wheel; waves on the small one.
    const o = make((k) => {
      k.pane("gold", 0, 1, 0.16, 0.42, "#f0c84a", 12);
      k.pane("plain", 0, -1, 0.16, 0.36, "#d8e0f0", 12);
      for (let i = 0; i < 5; i++) k.ball("gold", Math.cos(2.5 + i * 0.35) * 1.1, Math.sin(2.5 + i * 0.35) * 1.1, 0.16, 0.08, "#f8f0d0", 5);
    });
    train.spun.get("sky")!.add(o);
    const waves = make((k) => {
      for (let i = 0; i < 9; i++) k.ball("plain", Math.cos(i * 0.7) * 0.86, Math.sin(i * 0.7) * 0.86, 0.12, 0.2, i % 2 ? "#4a8aa8" : "#8fc4d8", 7);
    });
    train.spun.get("sea")!.add(waves);
    // The bag of sand on its rope: it goes down as the drum pays the rope out, and the gnome below winds it up again.
    const group = new THREE.Group();
    const bag = make((k) => sack(k, 0, -0.35, 0, 0.4, "#c8b48c"));
    const rope = make((k) => k.beam("plain", [0, 0, 0], [0, -1, 0], 0.025, BONE, 3));
    group.add(bag, rope);
    const [x, top, z, fall, wind] = [-3.95, 5.6, 4.2, 3.6, 0.5];
    return {
      group,
      move: (t) => {
        const paid = Math.abs(t.at("weight")) * 0.55;
        const u = paid % (fall + wind);
        const down = u < fall ? u : fall * (1 - (u - fall) / wind);
        bag.position.set(x, top - down, z);
        rope.position.set(x, 6.2, z);
        rope.scale.y = 6.2 - (top - down);
      },
    };
  },
};
const facets: Wheel[] = [
  { id: "treadle", at: [-3.6, 1.7, 3], axis: "x", r: 1.3, look: "tread", thick: 0.4, power: { by: "feet", way: [0, 0, 1] }, pace: 0.6, rests: [-0.6, 0.6] },
  { id: "drive", at: [-2.4, 1.7, 3], axis: "x", r: 1.1, look: "drum", thick: 0.1, from: { id: "treadle", how: "shaft" }, rests: [0.3] },
  { id: "line", at: [-2.4, 1.5, 0.9], axis: "x", r: 0.35, look: "drum", thick: 0.1, from: { id: "drive", how: "belt" }, rests: [-0.3] },
  { id: "lap1", at: [-0.9, 1.5, 0.9], axis: "x", r: 0.56, look: "stone", thick: 0.09, col: "#c8b8d8", from: { id: "line", how: "shaft" }, rests: [0.5] },
  { id: "lap2", at: [0.9, 1.5, 0.9], axis: "x", r: 0.56, look: "stone", thick: 0.09, col: "#b8d0d8", from: { id: "line", how: "shaft" }, rests: [0.5] },
  { id: "lap3", at: [2.7, 1.5, 0.9], axis: "x", r: 0.56, look: "stone", thick: 0.09, col: "#d8c8b8", from: { id: "line", how: "shaft" }, rests: [0.5] },
];
const cutters: Place = {
  wheels: facets,
  draw(k) {
    k.folk = 4;
    const c = "#c8d6e4";
    k.box("stone", 0, -1.6, -2.8, 10.4, 1.95, 5.6, "#8f98a8");
    // Three houses like three cut stones, leaning a little on one another.
    for (const [x, w, h, d, t] of [[-3, 3.2, 6.4, 4.2, 0.84], [0.2, 3.4, 9.6, 4.6, 0.8], [3.3, 3, 5.4, 4, 0.86]] as const) {
      hall(k, x, 0.35, -2.8, w, h, d, shade(c, 0.94 + x * 0.02), TALL, t);
      const a = [w * t + 0.16, d * t + 0.16] as const;
      const y = 0.35 + h;
      loft(k, "metal", plate(a[0], a[1], y), plate(a[0] * 1.1, a[1] * 1.1, y + 0.5, 0, 0).map((p) => p), "#8fa8c8");
      k.at(x, 0, -2.8, 0, () => {
        const p = plate(a[0] * 1.1, a[1] * 1.1, y + 0.5);
        loft(k, "glass", p, plate(a[0] * 0.45, a[1] * 0.35, y + 1.9 + w * 0.4), "#bfe8ff");
        k.lid("stone", plate(a[0], a[1], y + 0.52), "#a8b8cc");
        shard(k, [0, y + 0.5, 0], [0, 1, 0], 2.6, 0.34, x ? "#c8b0ff" : "#ff9fae", "ice");
      });
    }
    door(k, 0.2, -0.5, "elf", 1, 0.35, 1.3);
    // The porch where the stones turn, and a table with what came off them.
    for (const x of [-4.4, 4]) post(k, x, 0, 1.9, 3.3, 0.08, "#c4d4e4", "stone");
    loft(k, "glass", [[-4.7, 3.2, 2.3], [4.4, 3.2, 2.3], [4.4, 3.9, -0.6], [-4.7, 3.9, -0.6]], [[-4.7, 3.26, 2.3], [4.4, 3.26, 2.3], [4.4, 3.96, -0.6], [-4.7, 3.96, -0.6]], "#cfeeff");
    k.box("plain", 1.6, 0.46, 3.6, 4, 0.1, 0.8, "#7a8aa8");
    for (const x of [-0.2, 3.4]) k.box("plain", x, 0, 3.6, 0.12, 0.46, 0.6, "#5a6a88");
    for (let i = 0; i < 12; i++) shard(k, [0 + (i % 6) * 0.66, 0.56, 3.45 + (i > 5 ? 0.32 : 0)], [dice(i) - 0.5, 1, dice(i * 3) - 0.5], 0.3, 0.09, choose(["#8fd8ff", "#ff9fae", "#ffe090", "#b0a0f0", "#a0f0c0"], i * 2.2));
    for (const [i, x] of [-0.9, 0.9, 2.7].entries()) {
      k.box("plain", x, 0, 1.75, 0.5, 0.42, 0.4, "#7a8aa8");
      shard(k, [x, 1.5, 1.52], [0, 0.4, -1], 0.24, 0.07, ["#8fd8ff", "#ff9fae", "#ffe090"][i]);
    }
    frame(k, facets, "plain");
  },
};
const warmhouse: Place = {
  draw(k) {
    k.folk = 2;
    const c = "#94908a";
    k.box("stone", 0, -1.6, -2.4, 11, 1.95, 6.8, shade(c, 0.8));
    hall(k, 0, 0.35, -2.8, 10.2, 3.4, 5.4, c);
    k.box("stone", 0, 3.75, -2.8, 10.6, 0.36, 5.8, shade(c, 1.2));
    // Three domes with grass on them and an eye in each, where the steam goes out.
    for (const [x, r] of [[-3.2, 1.9], [0, 2.3], [3.2, 1.9]] as const) {
      round(k, x, 4.1, -2.8, r, x ? 0.5 : 2.2, 12, shade(c, 1.1), x ? BARE : undefined);
      const y = x ? 4.6 : 6.3;
      k.dome("plain", x, y, -2.8, r * 1.05, r * 0.72, "#7a8c54", 14);
      k.lathe("stone", x, y + r * 0.66, -2.8, [[0.42, 0], [0.34, 0.42], [0, 0.42]], 8, c);
      smoke(k, [x, y + r * 0.72 + 0.5, -2.8], 1.7, 0.4, 1);
    }
    door(k, 0, -0.1, "dwarf", 1, 0.35, 1.5);
    // What Northbod has bathed in comes here still warm, by the low arches.
    k.box("stone", 0, 4, -4.9, 1.8, 3, 1.4, shade(c, 1.05), BARE, 0.94);
    k.tube("water", [[0.95, 6.4, -4.9], [1.6, 5.8, -4.6], [1.9, 4.2, -4]], [0.2, 0.18, 0.24], "#a8e4e0", 6);
    // And under the sky for whoever likes snow on their nose and hot water up to it.
    pool(k, -3.4, 0, 3.3, 1.9, c, 12, 0.5);
    pool(k, 3.4, 0, 3.3, 1.9, c, 12, 0.5);
    k.tube("water", [[-1.3, 0.42, 3.3], [0, 0.4, 3.3], [1.3, 0.42, 3.3]], 0.22, "#8fdcd8", 6);
    for (const s of [-1, 1]) {
      smoke(k, [s * 3.4, 0.5, 3.3], 2, 0.34, 1);
      bench(k, s * 1.4, 0, 1, 1.4);
      for (let i = 0; i < 3; i++) k.box("plain", s * 5.7, 0.9, 1.4 + i * 0.5, 0.05, 0.7, 0.4, ["#e8dcc0", "#c88a7a", "#7a9ab0"][i]);
      k.beam("plain", [s * 5.7, 1.6, 1], [s * 5.7, 1.6, 2.9], 0.03, LARCH, 3);
      for (const z of [1, 2.9]) post(k, s * 5.7, 0, z, 1.65, 0.05);
    }
  },
};
export const LOWER: Record<string, Place> = {
  ...{ yard, market, ribhall, smithy, sorting, wool },
  ...{ lowstation: station(false), goods: station(true) },
  ...{ barracks, exchange, masters, playhouse, cutters, warmhouse },
};
export { stage, together, rail, ring };
