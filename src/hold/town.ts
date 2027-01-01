/**
 * The houses: twelve ways to build, three for each people, and fronts cut into the cliffs. The walls of every house are
 * closed solids of "stone", one for each part, for its rooms are cut from them. The four mix on every terrace; what a
 * terrace says is how rich one is: turf and shingle below, slate and paint in the middle, copper and carved stone above.
 */
import { choose, dice, mix, ROW, type P3 } from "./base";
import { idOf } from "./register";
import { ARCADE, BARE, Kit, SHOP, TALL, WINDOWS, type Stuff, type V3 } from "./kit";
import type { Folk } from "./land";
import { footOf, houseOn, LANDMARKS, LOTS, SHOP_HIGH, type Landmark, type Lot } from "./plan";
import { BASALT, blend, BONE, COLD, column, COPPER, IRON, LARCH, PATINA, shade, shard } from "./rock";
import { PLUMES } from "./sky";

export const NTH: Record<Folk, number> = { human: 1, dwarf: 2, gnome: 3, elf: 4 };
/** How high a door is for those who live behind it, in units of two metres, and how wide for its height. */
export const DOOR: Record<Folk, readonly [number, number]> = {
  human: [1.12, 0.52],
  dwarf: [0.86, 0.82],
  gnome: [0.68, 0.66],
  elf: [1.42, 0.4],
};
/** What each people builds with, on the three lower terraces. */
export const WALLS: Record<Folk, readonly (readonly string[])[]> = {
  human: [
    ["#b8a78a", "#a8967c", "#c4b698", "#9c9484", "#ae9270"],
    ["#a04a40", "#486a78", "#cf9f50", "#e2d6bc", "#5f7a5e", "#8a4a5e"],
    ["#d8d2c4", "#c8ccd0", "#d9c7a8", "#c2b4bc", "#b8c4c0"],
  ],
  dwarf: [
    ["#7f7d7c", "#8c8378", "#74787f", "#8a7a6a"],
    ["#8d9099", "#9a8f80", "#7d8794", "#a08c78"],
    ["#a9a49c", "#959ba6", "#b0a088", "#8f98a0"],
  ],
  gnome: [
    ["#9c6f4a", "#7f8560", "#a88058", "#8a6a5a"],
    ["#b57a48", "#5f8a80", "#c08f50", "#96605a"],
    ["#c98a58", "#6aa090", "#d0a060", "#b06a50"],
  ],
  elf: [
    ["#aebbc4", "#a4b0ba", "#b8bcc0"],
    ["#bccddc", "#c8c8dc", "#b0ccd0"],
    ["#d0e0ec", "#d8d4ec", "#c4e0e0", "#e2e2ea"],
  ],
};
const TURF = ["#748552", "#828c54", "#6b7c4e", "#8a8f55", "#7d8a60"];
/** Snow elves split their shingles from driftwood, and it goes silver. */
const SILVER = ["#8c929b", "#7f8794", "#989a9c", "#7c8a8f"];
const SHINGLE = ["#6e5947", "#5e4e44", "#7a6350", "#665c55"];
const SLATE = ["#46566e", "#3c4a60", "#566480", "#4d5a66", "#5a4f66"];
const RICH = ["#5fa391", "#4f9486", "#b8714a", "#3f5a86", "#7f9aa8"];
export const CLOTH: readonly (readonly string[])[] = [
  ["#b0573a", "#7a8a4a", "#c49a4a", "#5a7a8a", "#8a4a4a"],
  ["#a8323a", "#2f6a8a", "#d0a040", "#4a7a5a", "#7a4a8a"],
  ["#2f7f86", "#8a3a6a", "#d8b050", "#3a5aa0", "#c86a5a"],
];
const BEAM = "#5b4030";

/** Four corners at a height, from the front left on, against the clock. */
export const plate = (w: number, d: number, y: number, x = 0, z = 0): V3[] => [
  [x - w / 2, y, z + d / 2],
  [x + w / 2, y, z + d / 2],
  [x + w / 2, y, z - d / 2],
  [x - w / 2, y, z - d / 2],
];
/** A solid between two flat outlines with as many corners, both seen from above against the clock. */
export const loft = (k: Kit, stuff: Stuff, lo: V3[], hi: V3[], col: string) => {
  const n = lo.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    k.quad(stuff, [lo[i], lo[j], hi[j], hi[i]], col);
  }
  k.lid(stuff, hi, col);
  k.lid(stuff, [...lo].reverse(), shade(col, 0.8));
};
/** A steep roof whose two slopes bend out at the eaves, its ridge along z (to the street). Ends show `end`. */
export const steep = (
  k: Kit,
  stuff: Stuff,
  y: number,
  w: number,
  h: number,
  d: number,
  col: string,
  end: string,
  { flare = 0.22, over = 0.34, boards = BEAM, sway = 0 } = {},
) => {
  // From the ridge down to the eaves, on the right side.
  const line: [number, number][] = [
    [0, h],
    [w * 0.27, h * 0.44],
    [w / 2 + 0.02, 0.04],
    [w / 2 + over, -flare],
  ];
  const D = d / 2 + over;
  const S = (z: number) => -sway * (1 - (z / D) ** 2);
  const N = sway ? 4 : 1;
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < N; j++) {
        const [a, b] = [mix(-D, D, j / N), mix(-D, D, (j + 1) / N)];
        const f = (n: number) => (n < 2 ? 1 : 0);
        const P = (n: number, z: number): V3 => [s * line[n][0], y + line[n][1] + S(z) * f(n), z];
        const q: [V3, V3, V3, V3] = [P(i, a), P(i, b), P(i + 1, b), P(i + 1, a)];
        k.quad(stuff, s > 0 ? (q.reverse() as typeof q) : q, shade(col, i % 2 ? 0.94 : 1.04));
      }
  for (const e of [-1, 1]) {
    const z = (e * d) / 2;
    const p: V3[] = [
      [-w / 2, y - 0.02, z],
      [w / 2, y - 0.02, z],
      [w * 0.27, y + h * 0.44, z],
      [0, y + h, z],
      [-w * 0.27, y + h * 0.44, z],
    ];
    k.lid("stone", e > 0 ? p : p.reverse(), end);
    if (boards)
      for (const s of [-1, 1])
        k.tube("plain", line.map(([u, v]): V3 => [s * u, y + v + 0.03, e * D]), 0.085, boards, 4);
  }
  if (boards) k.beam("plain", [0, y + h + 0.03 - sway * 0, -D], [0, y + h + 0.03, D], 0.08, boards, 4);
};
/** Half a barrel, its axis along z, on low walls of its own. */
export const barrel = (k: Kit, stuff: Stuff, y: number, w: number, h: number, d: number, col: string, ribs = "") => {
  const N = 9;
  const P = (i: number, z: number, o = 0): V3 => {
    const a = (i / N) * Math.PI;
    return [Math.cos(a) * (w / 2 + o), y + Math.sin(a) ** 0.82 * (h + o), z];
  };
  for (let i = 0; i < N; i++)
    k.quad(stuff, [P(i, d / 2), P(i, -d / 2), P(i + 1, -d / 2), P(i + 1, d / 2)], i % 2 ? col : shade(col, 1.07));
  k.lid("stone", Array.from({ length: N + 1 }, (_, i) => P(i, d / 2 - 0.04)), shade(col, 0.8));
  k.lid("stone", Array.from({ length: N + 1 }, (_, i) => P(N - i, -d / 2 + 0.04)), shade(col, 0.8));
  if (ribs)
    for (const s of [-0.98, -0.33, 0.33, 0.98])
      k.tube("stone", Array.from({ length: N + 1 }, (_, i) => P(i, (s * d) / 2, 0.05)), 0.12, ribs, 5);
};
/** A door on the front, as high as those who go in, in the way of their people. */
export const door = (k: Kit, x: number, z: number, folk: Folk, tier: number, y = 0.3, size = 1) => {
  const h = DOOR[folk][0] * size;
  const w = h * DOOR[folk][1];
  const leaf = choose(["#6f4a30", "#4f6a5a", "#7a3f38", "#3f5570", "#8a6a3a"], x * 7 + z * 3 + tier);
  k.doorAt(x, y, z, w, h);
  if (folk === "human") {
    k.box("plain", x, y, z + 0.04, w + 0.18, h + 0.1, 0.16, BEAM);
    k.box("plain", x, y, z + 0.09, w, h, 0.14, leaf);
    for (const f of [0.22, 0.72]) k.box("metal", x, y + h * f, z + 0.14, w * 0.92, 0.06, 0.07, IRON);
    k.box("plain", x, y - 0.32, z + 0.3, w + 0.5, 0.32, 0.56, "#7c7a76");
  } else if (folk === "dwarf") {
    // Two short posts of one stone each, and over them one as heavy as the house.
    for (const s of [-1, 1]) k.box("stone", x + s * (w / 2 + 0.2), y, z + 0.1, 0.36, h, 0.44, "#8f8c88", BARE, 0.9);
    k.box("stone", x, y + h, z + 0.14, w + 1.1, 0.46, 0.56, "#9a9690", BARE, 0.9);
    k.box("metal", x, y, z + 0.06, w, h, 0.12, shade(leaf, 0.9));
    for (const s of [-1, 1]) k.box("gold", x + s * w * 0.12, y + h * 0.42, z + 0.13, 0.05, 0.2, 0.06, COPPER);
    k.box("stone", x, y - 0.32, z + 0.3, w + 0.9, 0.32, 0.6, "#85827e");
  } else if (folk === "gnome") {
    // Round, with a wheel that opens it, and up a few steps of its own.
    const r = h * 0.56;
    k.at(x, y + r * 0.94, z, 0, () => {
      k.tube("gold", [[0, 0, -0.06], [0, 0, 0.1]], r * 1.16, COPPER, 14);
      k.pane("plain", 0, 0, 0.115, r, leaf, 14);
      k.hoop("gold", 0, 0, 0.14, r * 0.36, 0.03, "#e0b060", true, 10);
      k.beam("gold", [-r * 0.36, 0, 0.14], [r * 0.36, 0, 0.14], 0.022, "#e0b060", 4);
    });
    k.box("plain", x, y - 0.32, z + 0.24, h * 1.1, 0.24, 0.46, LARCH);
  } else {
    // High and pointed, between two blades of ice.
    const p: V3[] = [
      [x - w / 2, y, z + 0.09],
      [x + w / 2, y, z + 0.09],
      [x + w / 2, y + h * 0.72, z + 0.09],
      [x, y + h, z + 0.09],
      [x - w / 2, y + h * 0.72, z + 0.09],
    ];
    k.lid("plain", p, blend(leaf, "#6f8fc0", 0.6));
    for (const s of [-1, 1])
      k.tube("ice", [[x + s * w * 0.66, y - 0.1, z + 0.08], [x + s * w * 0.68, y + h * 0.7, z + 0.1], [x + s * w * 0.1, y + h * 1.22, z + 0.12]], [0.09, 0.075, 0.02], "#c4ecff", 5);
    k.box("stone", x, y - 0.32, z + 0.3, w + 0.7, 0.32, 0.6, "#c4ccd8");
  }
  // A lamp beside it, at the height of a hand.
  const lx = x + (w / 2 + (folk === "dwarf" ? 0.62 : 0.3));
  k.beam("metal", [lx, y + h * 0.92, z], [lx, y + h * 0.92, z + 0.24], 0.025, IRON, 3);
  k.lathe("glow", lx, y + h * 0.92 - 0.24, z + 0.24, [[0.02, 0], [0.075, 0.07], [0.05, 0.2], [0, 0.24]], 5, "#ffbf72");
};
const chimney = (k: Kit, x: number, y: number, z: number, h: number, folk: Folk, tier: number, l: Lot) => {
  if (folk === "gnome") {
    // Bent, for it goes round what was there first.
    const b = (dice(l.seed * 3) - 0.5) * 1;
    k.tube("gold", [[x, y, z], [x, y + h * 0.45, z], [x + b, y + h * 0.62, z], [x + b, y + h, z]], 0.13, COPPER, 7);
    k.lathe("gold", x + b, y + h, z, [[0.13, 0], [0.27, 0.12], [0.27, 0.18], [0, 0.42]], 7, PATINA);
    smokeAt(k, [x + b, y + h + 0.3, z], 0.8, l);
  } else {
    const c = folk === "dwarf" ? "#77746f" : tier === 2 ? "#a8a49c" : "#7f7771";
    k.box("stone", x, y, z, 0.6, h, 0.6, c, BARE, 0.84);
    k.box("stone", x, y + h, z, 0.64, 0.16, 0.64, shade(c, 1.15));
    k.box("plain", x, y + h + 0.14, z, 0.3, 0.16, 0.3, "#8a4a38");
    smokeAt(k, [x, y + h + 0.3, z], 1, l);
  }
};
const smokeAt = (k: Kit, p: V3, size: number, l: { seed: number }) => {
  if (dice(l.seed * 2.9 + 11) > 0.45) PLUMES.push({ at: k.to(p) as P3, size, alpha: 0.3, kind: 0 });
};
/** What hangs over a shop, so one can tell from up the street what is sold: a boot, a loaf, a key. */
const token = (k: Kit, x: number, y: number, z: number, n: number, cloth: string) => {
  k.beam("metal", [x, y, z - 0.1], [x, y, z + 0.8], 0.03, IRON, 4);
  k.beam("metal", [x, y - 0.4, z - 0.08], [x, y, z + 0.5], 0.022, IRON, 4);
  k.at(x, y - 0.44, z + 0.55, Math.PI / 2, () => {
    k.beam("metal", [0, 0.42, 0], [0, 0.2, 0], 0.015, IRON, 3);
    const c = "#e2b45c";
    switch (Math.floor(dice(n * 5.3) * 7)) {
      case 0: // a loaf
        k.ball("plain", 0, 0, 0, 0.26, "#d09a50", 8, 0.62);
        break;
      case 1: // a key
        k.hoop("gold", 0, 0.12, 0, 0.13, 0.035, c, true, 9);
        k.beam("gold", [0, 0, 0], [0, -0.32, 0], 0.03, c, 4);
        k.box("gold", 0.07, -0.32, 0, 0.13, 0.09, 0.05, c);
        break;
      case 2: // a boot
        k.box("plain", 0, -0.22, 0, 0.17, 0.42, 0.13, "#7a4a30");
        k.box("plain", 0.1, -0.26, 0, 0.36, 0.14, 0.13, "#7a4a30");
        break;
      case 3: // a mug
        k.drum("plain", 0, -0.22, 0, 0.17, 0.36, 8, "#a0703c");
        k.hoop("gold", 0.2, -0.04, 0, 0.1, 0.03, c, true, 8);
        break;
      case 4: // a fish
        k.tube("metal", [[-0.3, 0, 0], [0, 0, 0], [0.24, 0, 0], [0.38, 0, 0]], [0.02, 0.14, 0.04, 0.13], "#8fb4c4", 6);
        break;
      case 5: // a crystal
        shard(k, [0, -0.28, 0], [0, 1, 0], 0.56, 0.13, COLD);
        break;
      default: // a painted board with the tailor's shears on both faces
        k.box("plain", 0, -0.24, 0, 0.44, 0.42, 0.05, cloth);
        for (const z of [0.035, -0.035]) {
          k.beam("plain", [-0.13, -0.38, z], [0.12, -0.08, z], 0.018, BONE, 4);
          k.beam("plain", [0.13, -0.38, z], [-0.12, -0.08, z], 0.018, BONE, 4);
          for (const x of [-0.12, 0.12]) k.hoop("plain", x, -0.08, z, 0.05, 0.014, BONE, true, 8);
        }
    }
  });
};
/** The front of a shop: a wide window, something over it against drips from the snow line, and the sign. */
const shopfront = (k: Kit, l: Lot, w: number, d: number, wall: string, trim: string) => {
  const q = (n: number) => dice(l.seed * 4.1 + n);
  k.box("stone", 0, 0.3, 0, w, SHOP_HIGH - 0.3, d, shade(wall, 0.94), SHOP);
  const cloth = choose(CLOTH[l.tier], l.seed * 2.3);
  const z = d / 2;
  if (l.folk === "dwarf") {
    for (const s of [-1, 1]) k.box("stone", s * w * 0.44, 0, z + 0.3, 0.46, 1.62, 0.5, shade(wall, 1.12), BARE, 0.86);
    k.box("stone", 0, 1.6, z + 0.3, w * 1.02, 0.36, 0.76, shade(wall, 1.18));
  } else if (l.folk === "elf") {
    const n = Math.max(3, Math.round(w / 0.8));
    for (let i = 0; i < n; i++) {
      const [a, b] = [mix(-w / 2, w / 2, i / n), mix(-w / 2, w / 2, (i + 1) / n)];
      const m = (a + b) / 2;
      k.quad("glass", [[a, 1.45, z + 0.7], [b, 1.45, z + 0.7], [b, 1.95, z - 0.05], [a, 1.95, z - 0.05]], "#bfe8ff");
      k.tube("ice", [[m, 1.95, z], [m, 1.5, z + 0.7], [m, 1.18, z + 0.76]], [0.05, 0.06, 0.01], "#d4f2ff", 4);
    }
  } else if (l.folk === "gnome") {
    // Slats on one rod: a lever shuts them all.
    for (let i = 0; i < 5; i++)
      k.box("metal", 0, 1.86 - i * 0.055, z + 0.1 + i * 0.17, w * 0.92, 0.05, 0.2, i % 2 ? cloth : COPPER);
    k.beam("gold", [w * 0.47, 1.9, z + 0.05], [w * 0.47, 1.6, z + 0.9], 0.035, "#e0b060", 4);
    k.beam("gold", [w * 0.47, 1.62, z + 0.5], [w * 0.47, 0.9, z + 0.34], 0.03, "#e0b060", 4);
    k.ball("plain", w * 0.47, 0.88, z + 0.34, 0.07, "#a83a3a", 6);
  } else {
    // Hides and cloth on a frame.
    for (let i = 0, n = Math.max(3, Math.round(w / 0.62)); i < n; i++) {
      const [a, b] = [mix(-w * 0.47, w * 0.47, i / n), mix(-w * 0.47, w * 0.47, (i + 1) / n)];
      loft(k, "plain", [[a, 1.4, z + 0.85], [b, 1.4, z + 0.85], [b, 1.86, z - 0.08], [a, 1.86, z - 0.08]], [[a, 1.46, z + 0.85], [b, 1.46, z + 0.85], [b, 1.95, z - 0.08], [a, 1.95, z - 0.08]], i % 2 ? cloth : "#e6dac0");
    }
    for (const s of [-1, 1]) k.beam("plain", [s * w * 0.47, 0, z + 0.82], [s * w * 0.47, 1.42, z + 0.82], 0.05, trim, 4);
  }
  // Goods before the door, on whatever is at hand.
  if (q(2) > 0.35)
    k.at(w * (q(3) > 0.5 ? 0.3 : -0.3), 0.02, z + 0.5, 0, () => {
      const n = 2 + Math.floor(q(4) * 3);
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * 0.42;
        if (q(5 + i) > 0.5) {
          k.box("plain", x, 0, 0, 0.36, 0.3, 0.36, LARCH);
          for (let j = 0; j < 4; j++)
            k.ball("plain", x + (dice(l.seed + j * 3 + i) - 0.5) * 0.2, 0.33, (dice(l.seed + j * 7 + i) - 0.5) * 0.2, 0.09, choose(["#c8743a", "#b8b04a", "#8a4a6a", "#d8cfae", "#7a9a5a"], l.seed + i), 5);
        } else k.lathe("plain", x, 0, 0, [[0.15, 0], [0.19, 0.22], [0.15, 0.44], [0, 0.44]], 8, "#8a6038");
      }
    });
  token(k, -w * 0.36, 1.98 + (l.tier ? 0.3 : 0.1), z, l.seed, cloth);
};

/** One house, from its lot. */
export function house(k: Kit, l: Lot) {
  const H = houseOn(l);
  const q = (n: number) => dice(l.seed * 3.7 + n);
  const { tier, folk, w, d } = l;
  const { y, form, shop, high } = H;
  const [h1, h2] = H.walls;
  const wall = shade(choose(WALLS[folk][tier], l.seed * 1.3), 0.92 + q(3) * 0.18);
  const other = shade(choose(WALLS[folk][tier], l.seed * 2.9 + 1), 0.98);
  const roofs = tier === 0 && folk === "elf" ? SILVER : tier === 0 ? (q(5) > 0.45 ? TURF : SHINGLE) : tier === 1 ? SLATE : RICH;
  const roof = shade(choose(roofs, l.seed * 1.7), 0.9 + q(6) * 0.24);
  const skin: Stuff = tier === 2 ? "metal" : "plain";
  const trim = tier === 0 ? LARCH : tier === 1 ? BEAM : COPPER;
  const cloth = choose(CLOTH[tier], l.seed * 2.3);
  k.seed = l.seed;
  if (form === "rockface") return rockface(k, l);
  k.folk = NTH[folk];
  k.at(l.x, y, l.z, l.face, () => {
    // It stands on stone: down into the slope behind, two steps over the street in front.
    k.box("stone", 0, -1.8, 0, w, 2.1, d, shade(choose(BASALT, l.seed), 1.25), BARE);
    const y0 = shop ? SHOP_HIGH : 0.3;
    const slim = Math.min(w, d);
    if (shop) shopfront(k, l, w * (form === "drum" ? 0.92 : 0.98), d * 0.98, wall, trim);
    else door(k, (q(40) - 0.5) * w * 0.36, form === "drum" ? d * 0.46 : (d / 2) * (form === "keep" ? 0.99 : 1), folk, tier);
    const y1 = y0 + h1;
    const y2 = y1 + h2;
    switch (form) {
      case "longhouse": {
        // Low walls and all roof: it bends a little in the middle, as they do that carry snow for a hundred winters.
        k.box("stone", 0, y0, 0, w, h1, d, wall, WINDOWS);
        const along = w >= d;
        const [a, b] = along ? [d, w] : [w, d];
        const rh = a * (0.72 + q(8) * 0.26);
        k.at(0, y1, 0, along ? Math.PI / 2 : 0, () => {
          steep(k, "plain", 0, a, rh, b, roof, shade(wall, 0.86), { over: 0.42, boards: LARCH, sway: 0.16 });
          // The boards of the gable go on and cross.
          for (const e of [-1, 1])
            for (const s of [-1, 1])
              k.tube("plain", [[s * a * 0.1, rh * 0.84, e * (b / 2 + 0.42)], [-s * 0.24, rh + 0.5, e * (b / 2 + 0.5)], [-s * 0.5, rh + 0.62, e * (b / 2 + 0.55)]], [0.075, 0.06, 0.02], shade(LARCH, 1.1), 4);
          k.box("plain", 0, rh - 0.12, -b * 0.18, 0.6, 0.42, 0.7, shade(roof, 0.8));
          smokeAt(k, [0, rh + 0.3, -b * 0.18], 1.1, l);
        });
        if (q(12) > 0.4)
          // Wood for the winter, stacked against the wall.
          k.at(-w / 2 - 0.16, 0, -d * 0.08, 0, () => {
            for (let i = 0; i < 9; i++)
              k.beam("plain", [-0.02, 0.1 + Math.floor(i / 3) * 0.17, (i % 3) * 0.2 - 0.2 - d * 0.1], [0.2, 0.1 + Math.floor(i / 3) * 0.17, (i % 3) * 0.2 - 0.2 - d * 0.1], 0.085, i % 2 ? "#a07850" : "#8a6440", 5);
          });
        break;
      }
      case "jetty": {
        // The upper rooms look over the street, on carved props.
        const [lw, ld] = h2 ? [w * 0.89, d * 0.89] : [w, d];
        k.box("stone", 0, y0, 0, lw, h1, ld, h2 ? shade(blend(wall, "#7c7a76", 0.45), 1) : wall, WINDOWS);
        if (h2) {
          k.box("plain", 0, y1 - 0.09, 0, w + 0.1, 0.18, d + 0.1, trim);
          k.box("stone", 0, y1, 0, w, h2, d, wall, q(9) > 0.55 ? TALL : WINDOWS);
          for (let i = 0, n = Math.max(2, Math.round(w / 1.5)); i <= n; i++) {
            const x = mix(-lw * 0.47, lw * 0.47, i / n);
            k.tube("plain", [[x, y1 - 0.8, ld / 2], [x, y1 - 0.42, ld / 2 + 0.1], [x, y1 - 0.06, d / 2]], 0.07, trim, 4);
          }
        }
        const rh = w * (0.62 + q(8) * 0.36);
        k.at(0, y2, 0, 0, () => steep(k, skin, 0, w, rh, d, roof, shade(wall, 0.94), { boards: trim }));
        if (q(13) > 0.45)
          // A window in the roof, with a roof of its own.
          for (const s of q(14) > 0.6 ? [-1, 1] : [1])
            k.at(s * w * 0.27, y2 + rh * 0.2, d * (q(15) - 0.5) * 0.3, (s * Math.PI) / 2, () => {
              k.box("stone", 0, 0, -0.2, 0.95, 0.85, 1.1, wall);
              k.box("glow", 0, 0.24, 0.36, 0.42, 0.42, 0.03, "#ffcf88");
              k.at(0, 0.85, -0.2, 0, () => steep(k, skin, 0, 0.95, 0.65, 1.1, shade(roof, 1.1), wall, { boards: "", over: 0.14, flare: 0.08 }));
            });
        chimney(k, w * 0.27, y2 + rh * 0.18, -d * 0.22, rh * 0.95, folk, tier, l);
        break;
      }
      case "gablehouse": {
        // Narrow and high, its gable cut in steps or drawn up to a point, and a beam to pull things up by.
        k.box("stone", 0, y0, 0, w, h1, d, wall, tier === 2 && q(9) > 0.4 ? TALL : WINDOWS);
        const rh = w * (0.85 + q(8) * 0.4);
        k.at(0, y1, 0, 0, () => {
          steep(k, skin, 0, w, rh, d - 0.2, roof, wall, { boards: "", over: 0.12, flare: 0.05 });
          const steps = q(10) > 0.5 ? 4 : 0;
          for (let i = 0; i < steps; i++)
            k.box("stone", 0, (i * rh) / steps - 0.05, d / 2 - 0.02, w * (1.04 - i * 0.25), rh / steps + 0.24, 0.3, i % 2 ? wall : shade(wall, 1.05));
          if (!steps) for (const s of [-1, 1]) k.tube("plain", [[s * (w / 2 + 0.16), -0.1, d / 2 + 0.05], [s * w * 0.27, rh * 0.46, d / 2 + 0.05], [0, rh + 0.08, d / 2 + 0.05]], 0.1, trim, 4);
          k.box("glow", 0, rh * 0.28, d / 2 + (steps ? 0.14 : 0.02), 0.34, 0.5, 0.03, "#ffcf88");
          if (q(11) > 0.5) {
            k.beam("plain", [0, rh * 0.7, d / 2 - 0.2], [0, rh * 0.74, d / 2 + 1], 0.07, BEAM, 4);
            k.beam("plain", [0, rh * 0.7, d / 2 + 0.92], [0, rh * 0.7 - 1.3, d / 2 + 0.92], 0.018, BONE, 3);
            k.box("plain", 0, rh * 0.7 - 1.62, d / 2 + 0.92, 0.36, 0.34, 0.36, "#b09468");
          }
        });
        chimney(k, -w * 0.2, y1 + rh * 0.3, -d * 0.28, rh * 0.95, folk, tier, l);
        break;
      }
      case "burrow": {
        // Half of it is a hill: sheep could walk on it, and do.
        k.box("stone", 0, y0, 0, w, h1, d, wall, WINDOWS, 0.93);
        const [a, b] = [w * 0.93, d * 0.93];
        loft(k, "stone", plate(a + 0.5, b + 0.5, y1 - 0.05), plate(a + 0.4, b + 0.4, y1 + 0.3), shade(wall, 1.1));
        k.at(0, y1 + 0.28, 0, 0, () => {
          const N = 14;
          const ring = (r: number, h: number): V3[] => Array.from({ length: N }, (_, i) => {
            const t = (i / N) * Math.PI * 2;
            const sq = 1 / Math.max(Math.abs(Math.sin(t)), Math.abs(Math.cos(t))) ** 0.7;
            return [Math.sin(t) * (a / 2) * r * sq, h, Math.cos(t) * (b / 2) * r * sq];
          });
          const hh = slim * (0.24 + q(8) * 0.12);
          const rings = [ring(1, 0), ring(0.94, hh * 0.45), ring(0.72, hh * 0.82), ring(0.34, hh)];
          const c = choose(TURF, l.seed * 1.7);
          for (let j = 0; j < 3; j++) loft(k, "plain", rings[j], rings[j + 1], shade(c, 0.94 + j * 0.07));
          for (let i = 0; i < 6; i++) {
            const [u, v] = [(q(60 + i) - 0.5) * a * 0.6, (q(66 + i) - 0.5) * b * 0.6];
            k.ball("plain", u, hh * 0.86, v, 0.09 + q(72 + i) * 0.1, choose(["#e8e2c8", "#c88aa8", "#d8c060", "#7f8c4a"], i + l.seed), 5);
          }
        });
        chimney(k, w * 0.26, y1 + 0.2, -d * 0.2, 1.5 + q(15), folk, tier, l);
        break;
      }
      case "keep": {
        // Thick below and thinner above, and flat on top: one can stand there and look who comes.
        k.box("stone", 0, y0, 0, w, h1, d, wall, WINDOWS, h2 ? 0.95 : 0.9);
        const [a, b] = h2 ? [w * 0.8, d * 0.8] : [w * 0.9, d * 0.9];
        if (h2) {
          loft(k, "stone", plate(w * 1.02, d * 1.02, y1 - 0.1), plate(w * 1.0, d * 1.0, y1 + 0.18), shade(wall, 1.16));
          k.box("stone", 0, y1, 0, a, h2, b, other, WINDOWS, 0.94);
        }
        const [ta, tb] = [a * (h2 ? 0.94 : 1), b * (h2 ? 0.94 : 1)];
        loft(k, "stone", plate(ta, tb, y2 - 0.05), plate(ta + 0.5, tb + 0.5, y2 + 0.34), shade(wall, 1.12));
        k.box("stone", 0, y2 + 0.34, 0, ta + 0.5, 0.2, tb + 0.5, shade(wall, 0.9));
        // Its corners go up as columns of the rock, never two the same height.
        for (const [i, [cx, , cz]] of plate(ta + 0.2, tb + 0.2, 0).entries())
          column(k, cx, cz, y2 + 0.3, y2 + 1 + q(20 + i) * 0.9, 0.3, shade(wall, 1.05), { tilt: 0.08 });
        k.folk = NTH[folk];
        if (tier) k.hip("metal", 0, y2 + 0.5, 0, ta * 0.8, slim * 0.42, tb * 0.8, roof);
        else {
          k.box("plain", 0, y2 + 0.52, 0, ta * 0.86, 0.16, tb * 0.86, choose(TURF, l.seed));
          k.box("plain", -ta * 0.18, y2 + 0.6, 0, ta * 0.3, 0.2, tb * 0.6, "#8a6a4a");
        }
        chimney(k, ta * 0.28, y2 + 0.4, -tb * 0.26, 1.7 + q(15), folk, tier, l);
        break;
      }
      case "vaulthouse": {
        k.box("stone", 0, y0, 0, w, h1, d, wall, tier === 2 ? TALL : WINDOWS);
        k.box("stone", 0, y1 - 0.14, 0, w + 0.24, 0.3, d + 0.24, shade(wall, 1.16));
        for (const s of [-1, 1]) k.box("stone", s * (w / 2 + 0.02), 0, d / 2 - 0.2, 0.5, y1 - 0.1, 0.6, shade(wall, 1.1), BARE, 0.8);
        const rh = w * (0.42 + q(8) * 0.12);
        k.at(0, y1 + 0.12, 0, 0, () => {
          barrel(k, skin, 0, w + 0.1, rh, d + 0.1, roof, shade(wall, 1.2));
          // The end of the vault is an arch with a fire-coloured window.
          k.lid("glow", Array.from({ length: 9 }, (_, i): V3 => [Math.cos((i / 8) * Math.PI) * w * 0.24, 0.2 + Math.sin((i / 8) * Math.PI) * rh * 0.56, d / 2 + 0.08]), "#ffb866");
          for (let i = 1; i < 4; i++) {
            const a = (i / 4) * Math.PI;
            k.beam("stone", [0, 0.2, d / 2 + 0.1], [Math.cos(a) * w * 0.25, 0.2 + Math.sin(a) * rh * 0.58, d / 2 + 0.1], 0.045, shade(wall, 0.7), 4);
          }
        });
        chimney(k, 0, y1 + rh * 0.9, -d * 0.3, 1.2 + q(15) * 0.7, folk, tier, l);
        break;
      }
      case "stack": {
        // One box on another, for a family grows; the way up is outside, and so is the pipework.
        k.box("stone", 0, y0, 0, w, h1, d, wall, WINDOWS);
        k.box("metal", 0, y1 - 0.09, 0, w + 0.18, 0.18, d + 0.18, COPPER);
        let [tw, td, tx] = [w, d, 0];
        if (h2) {
          [tw, td] = [w * 0.78, d * 0.78];
          tx = (q(7) > 0.5 ? 1 : -1) * w * 0.09;
          k.box("stone", tx, y1, 0, tw, h2, td, other, q(9) > 0.5 ? TALL : WINDOWS);
          // A rail round what is left of the lower roof.
          for (const z of [d / 2 - 0.05]) {
            k.beam("gold", [-w / 2, y1 + 0.55, z], [w / 2, y1 + 0.55, z], 0.03, COPPER, 4);
            for (let i = 0; i <= 5; i++) k.beam("gold", [mix(-w / 2, w / 2, i / 5), y1, z], [mix(-w / 2, w / 2, i / 5), y1 + 0.55, z], 0.024, COPPER, 3);
          }
        }
        k.at(tx, y2, 0, 0, () => {
          const s = q(14) > 0.5 ? 1 : -1;
          const [lo, hi] = [0.18, 0.7 + q(8) * 1.3];
          if (q(16) > 0.5) {
            const [a, b] = [plate(tw + 0.4, td + 0.4, 0), plate(tw + 0.4, td + 0.4, 0)];
            b.forEach((p) => (p[1] = p[0] * s > 0 ? hi : lo));
            loft(k, skin, a, b, roof);
            // Glass in the tall side, for a workshop.
            k.box("glow", s * (tw / 2 + 0.21), 0.2, 0, 0.03, hi - 0.36, td * 0.6, "#ffd896");
          } else {
            k.hip(skin, 0, 0, 0, tw + 0.4, tw * (0.7 + q(8) * 0.4), td + 0.4, roof);
            k.lathe("gold", 0, tw * 0.75, 0, [[0.14, 0], [0.09, 0.7], [0.26, 0.82], [0, 1.1]], 7, COPPER);
          }
        });
        k.tube("gold", [[w / 2 + 0.12, 0.2, d * 0.2], [w / 2 + 0.12, y1 * 0.7, d * 0.2], [w / 2 + 0.12, y1 * 0.7, -d * 0.2], [w / 2 + 0.12, y1 + 0.4, -d * 0.2]], 0.08, COPPER, 6);
        chimney(k, -tw * 0.2, y2, -td * 0.24, 2.1 + q(15), folk, tier, l);
        break;
      }
      case "drum": {
        // A round one, with a hat that turns out of the wind.
        const r = slim / 2;
        k.lathe("stone", 0, y0, 0, [[r * 0.98, 0], [r * 0.98, h1], [0, h1]], 12, wall, WINDOWS);
        k.lathe("stone", 0, y0 - 0.05, 0, [[0, 0], [r * 0.97, 0]], 12, wall);
        for (const f of [0, 0.5, 1]) k.hoop("gold", 0, y0 + h1 * f, 0, r * 1.0, 0.07, COPPER, false, 12);
        const rh = r * (1 + q(8) * 0.9);
        k.lathe(skin, 0, y1, 0, [[r * 1.24, -0.12], [r * 1.18, 0.05], [r * 0.6, rh * 0.42], [r * 0.2, rh * 0.86], [0.1, rh], [0, rh]], 12, roof);
        k.beam("gold", [0, y1 + rh * 0.9, 0], [0, y1 + rh + 1, 0], 0.045, COPPER, 5);
        k.at(0, y1 + rh + 0.8, 0, q(18) * 6, () => {
          for (let i = 0; i < 4; i++) {
            const a = (i / 4) * Math.PI * 2;
            k.beam("gold", [0, 0, 0], [Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55], 0.025, COPPER, 3);
            k.ball("gold", Math.cos(a) * 0.6, 0, Math.sin(a) * 0.6, 0.12, "#e0b060", 6);
          }
        });
        chimney(k, r * 0.5, y1, -r * 0.4, rh * 0.9 + 0.5, folk, tier, l);
        break;
      }
      case "crane": {
        // A loft that sticks out, and an arm on it that swings.
        const [lw, ld] = h2 ? [w * 0.88, d * 0.86] : [w, d];
        k.box("stone", 0, y0, 0, lw, h1, ld, wall, WINDOWS);
        if (h2) {
          k.box("metal", 0, y1 - 0.08, 0, w + 0.08, 0.16, d + 0.08, COPPER);
          k.box("stone", 0, y1, 0, w, h2, d, other, WINDOWS);
          for (const s of [-1, 1]) k.beam("metal", [s * lw * 0.46, y1 - 0.9, ld / 2], [s * lw * 0.46, y1 - 0.02, d / 2], 0.06, IRON, 5);
        }
        const rh = w * (0.42 + q(8) * 0.2);
        k.at(0, y2, 0, 0, () => {
          steep(k, skin, 0, w, rh, d, roof, other, { boards: COPPER, over: 0.2, flare: 0.1 });
          const s = q(17) > 0.5 ? 1 : -1;
          k.at(s * w * 0.3, 0.1, d / 2 - 0.2, s * 0.5, () => {
            k.beam("metal", [0, -1, 0], [0, 1.5, 0], 0.075, IRON, 6);
            k.beam("plain", [0, 1.2, -0.3], [0, 1.5, 1.9], 0.07, LARCH, 5);
            k.beam("metal", [0, 0.2, 0.05], [0, 1.36, 1.05], 0.045, IRON, 4);
            k.at(0, 1.4, 1.8, Math.PI / 2, () => k.gear("gold", 0.2, 0.04, 8, "#e0b060", 4));
            k.beam("plain", [0, 1.24, 1.95], [0, -0.8, 1.95], 0.016, BONE, 3);
            k.box("plain", 0, -1.2, 1.95, 0.42, 0.4, 0.42, "#a5824f");
          });
        });
        chimney(k, -w * 0.24, y2 + 0.1, -d * 0.26, rh + 0.6, folk, tier, l);
        break;
      }
      case "blade": {
        // It narrows as it goes up, and ends in an edge that no snow stays on.
        k.box("stone", 0, y0, 0, w, h1, d, wall, TALL, 0.9);
        const [a, b] = [w * 0.9, d * 0.9];
        const rh = slim * (1.1 + q(8) * 0.8);
        const e = (q(7) > 0.5 ? 1 : -1) * a * 0.24;
        const top: V3[] = [[e, y1 + rh, b * 0.42], [e, y1 + rh * 0.72, -b * 0.46]];
        const p = plate(a + 0.2, b + 0.2, y1 - 0.04);
        const c = tier === 2 ? choose(["#8fb4d0", "#a8a4d8", "#88c4c4"], l.seed) : roof;
        k.quad(skin, [p[1], p[2], top[1], top[0]], c);
        k.quad(skin, [p[3], p[0], top[0], top[1]], shade(c, 1.08));
        k.tri(skin, [p[2], p[3], top[1]], shade(c, 0.9));
        // The front of it is one pane.
        k.tri("glass", [[p[0][0] + 0.05, y1, p[0][2] - 0.02], [p[1][0] - 0.05, y1, p[1][2] - 0.02], top[0]], "#cfeaff");
        k.tri("stone", [[p[0][0] + 0.1, y1, p[0][2] - 0.3], [p[1][0] - 0.1, y1, p[1][2] - 0.3], [e, y1 + rh * 0.95, b * 0.3]], shade(wall, 0.8));
        for (const from_ of [p[0], p[1]]) k.tube("ice", [[from_[0], y1 - 1, from_[2]], from_, [top[0][0], top[0][1] + 0.5, top[0][2] + 0.1]], [0.03, 0.1, 0.02], "#d4f2ff", 5);
        break;
      }
      case "lantern": {
        // Eight sides, and at the top a room of glass with a light in it that is never out.
        const r = slim / 2;
        const turn = Math.PI / 8;
        k.lathe("stone", 0, y0, 0, [[0, 0], [r * 1.02, 0]], 8, wall, BARE, turn);
        k.lathe("stone", 0, y0, 0, [[r * 1.02, 0], [r * 0.92, h1], [0, h1]], 8, wall, TALL, turn);
        k.lathe("stone", 0, y1 - 0.1, 0, [[r * 0.9, 0], [r * 1.14, 0.2], [r * 1.14, 0.3], [0, 0.3]], 8, shade(wall, 1.1), BARE, turn);
        const gh = 1.1 + q(8) * 0.6;
        k.lathe("glass", 0, y1 + 0.2, 0, [[r * 0.66, 0], [r * 0.6, gh]], 8, "#d8f0ff", BARE, turn);
        shard(k, [0, y1 + 0.2, 0], [0, 1, 0], gh * 1.05, r * 0.2, choose(["#ffd8a0", "#bfe8ff", "#e0c8ff"], l.seed), "glow");
        for (let i = 0; i < 8; i++) {
          const a = turn + (i / 8) * Math.PI * 2;
          k.beam("plain", [Math.sin(a) * r * 0.67, y1 + 0.2, Math.cos(a) * r * 0.67], [Math.sin(a) * r * 0.61, y1 + 0.2 + gh, Math.cos(a) * r * 0.61], 0.045, trim, 4);
        }
        const rh = r * (1.7 + q(9));
        k.lathe(skin, 0, y1 + 0.2 + gh, 0, [[r * 0.95, -0.08], [r * 0.5, rh * 0.24], [r * 0.16, rh * 0.7], [0, rh]], 8, roof, BARE, turn);
        break;
      }
      case "veil": {
        // Slim over slimmer, with roofs like cloth hung on a point, and ice for its hem.
        k.box("stone", 0, y0, 0, w, h1, d, wall, TALL);
        const swept = (y_: number, a: number, b: number, h: number, c: string) => {
          const at_ = (f: number, up: number): V3[] => plate(a * f, b * f, y_ + up);
          const rings = [at_(1.26, -0.2), at_(0.96, 0.14), at_(0.56, h * 0.34), at_(0.24, h * 0.72), at_(0.03, h)];
          for (let i = 0; i < 4; i++) loft(k, skin, rings[i], rings[i + 1], shade(c, 1 + i * 0.03));
          for (const [x, yy, z] of rings[0]) shard(k, [x * 0.99, yy + 0.05, z * 0.99], [0, -1, 0], 0.5, 0.07, "#d4f2ff");
        };
        let [tw, td] = [w, d];
        if (h2) {
          swept(y1, w, d, 0.5, roof);
          [tw, td] = [w * 0.72, d * 0.72];
          k.box("stone", 0, y1, 0, tw, h2, td, other, TALL);
        }
        swept(y2, tw, td, Math.min(tw, td) * (1.3 + q(8) * 0.7), roof);
        shard(k, [0, y2 + Math.min(tw, td) * 1.25, 0], [0, 1, 0], 1.4, 0.13, COLD);
        break;
      }
    }
    // A balcony on the second floor up, on brackets into the wall, each people's own railing: timber, stone, copper, ice.
    const by = y0 + 2 * ROW + 0.05;
    if (tier > 0 && form !== "drum" && form !== "lantern" && h1 + h2 > 2 * ROW + 1.5 && q(50) > 0.5) {
      const zf = (by >= y1 ? H.upper : form === "jetty" && h2 ? 0.89 : 1) * (d / 2);
      const bw = Math.min(w * 0.46, 1.9);
      const rail = folk === "dwarf" ? "#8f8c88" : folk === "gnome" ? COPPER : folk === "elf" ? "#c4ecff" : trim;
      k.at((q(51) - 0.5) * w * 0.3, by, zf, 0, () => {
        k.box("stone", 0, -0.12, 0.34, bw, 0.12, 0.68, shade(BASALT[2], 1.3));
        for (const s of [-1, 1]) k.beam("plain", [s * bw * 0.4, -0.12, 0.6], [s * bw * 0.4, -0.7, 0.02], 0.05, trim, 4);
        if (folk === "dwarf") k.box("stone", 0, 0, 0.64, bw, 0.62, 0.1, rail);
        else {
          for (let i = 0; i <= 4; i++) k.beam(folk === "elf" ? "ice" : "plain", [-bw / 2 + 0.05 + (i * (bw - 0.1)) / 4, 0, 0.64], [-bw / 2 + 0.05 + (i * (bw - 0.1)) / 4, 0.6, 0.64], 0.025, rail, 4);
          k.beam(folk === "elf" ? "ice" : "plain", [-bw / 2, 0.6, 0.64], [bw / 2, 0.6, 0.64], 0.035, rail, 4);
        }
      });
    }
    // What people hang out: a banner, washing, a box of herbs.
    if (folk !== "gnome" && q(30) > 0.72 && high > 4)
      k.at(w * 0.3, y0 + h1 * 0.92, (form === "jetty" && h2 ? d * 0.445 : d / 2) + 0.06, 0, () => {
        k.beam("plain", [-0.3, 0, 0.06], [0.3, 0, 0.06], 0.03, trim, 4);
        loft(k, "plain", plate(0.44, 0.03, -1.3, 0, 0.07), plate(0.5, 0.03, 0, 0, 0.07), cloth);
        // A snowflake stitched on it, not a blank patch.
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI;
          k.beam("plain", [-Math.cos(a) * 0.14, -0.75 - Math.sin(a) * 0.14, 0.095], [Math.cos(a) * 0.14, -0.75 + Math.sin(a) * 0.14, 0.095], 0.016, BONE, 4);
        }
      });
    if (q(33) > 0.6 && !shop && form !== "drum")
      for (let i = 0; i < 2; i++)
        k.at(w * (i ? 0.3 : -0.32), y0 + 0.36, d / 2 + 0.12, 0, () => {
          k.box("plain", 0, 0, 0, 0.6, 0.15, 0.2, trim);
          for (let j = 0; j < 4; j++) k.ball("plain", -0.21 + j * 0.14, 0.2, 0, 0.085, choose(["#6a8a4a", "#7a9a52", "#c86a7a", "#e0c060"], j + l.seed), 5);
        });
  });
}
/** Cut into the cliff: rooms in the rock behind a front of its own columns, each people making of it what it does. */
function rockface(k: Kit, l: Lot) {
  const H = houseOn(l);
  const q = (n: number) => dice(l.seed * 3.7 + n);
  const { w, d, folk, tier } = l;
  const { shop } = H;
  const h1 = H.walls[0];
  const rock = choose(BASALT, l.seed);
  const wall = shade(blend(rock, choose(WALLS[folk][tier], l.seed), 0.42), 1.15);
  k.folk = NTH[folk];
  k.at(l.x, H.y, l.z, l.face, () => {
    k.box("stone", 0, -1.8, 0, w, 2.1, d, shade(rock, 1.3));
    const y0 = shop ? SHOP_HIGH : 0.3;
    const z = d / 2;
    if (shop) shopfront(k, l, w * 0.98, d, wall, LARCH);
    else door(k, (q(40) - 0.5) * w * 0.4, z, folk, tier);
    k.box("stone", 0, y0, 0, w, h1, d, wall, tier === 2 ? TALL : WINDOWS);
    const top = y0 + h1;
    for (const s of [-1, 1])
      for (let i = 0; i < 2; i++) column(k, s * (w / 2 + 0.2 + i * 0.7), z - 0.1 - i * 0.5, -1, top + 0.6 + q(8 + i + s) * 2.4, 0.5, shade(rock, 1 + q(12 + i + s) * 0.3), { tilt: 0.2 });
    k.folk = NTH[folk];
    k.box("stone", 0, top, 0.12, w + 0.5, 0.42, d, shade(wall, 1.2));
    if (folk === "dwarf") for (let i = 0; i < 3; i++) k.box("stone", 0, top + 0.42 + i * 0.36, 0.1 - i * 0.12, w * (0.82 - i * 0.24), 0.36, d, shade(wall, 1.15 - i * 0.06));
    else if (folk === "elf") for (let i = 0; i < 5; i++) shard(k, [mix(-w * 0.4, w * 0.4, i / 4), top + 0.3, z], [(i - 2) * 0.1, 1, 0.15], 1 + (2 - Math.abs(i - 2)) * 0.7, 0.16, COLD);
    else if (folk === "human") k.at(0, top + 0.4, z - 0.5, 0, () => steep(k, "plain", 0, w * 0.9, w * 0.5, 1.4, tier ? choose(SLATE, l.seed) : choose(TURF, l.seed), wall));
    else {
      k.lathe("gold", 0, top + 0.4, z - 0.4, [[w * 0.2, 0], [w * 0.2, 0.9], [w * 0.1, 1.3], [0, 1.4]], 10, COPPER);
      k.tube("gold", [[w * 0.36, 0.3, z + 0.1], [w * 0.36, top + 0.9, z + 0.1], [w * 0.1, top + 1, z - 0.2]], 0.09, COPPER, 6);
    }
    // Galleries, for in the rock the sun comes from one side only.
    for (let i = 1; i * 3.5 + 0.4 < h1; i++) {
      const y = y0 + i * 3.5;
      k.box("plain", 0, y - 0.1, z + 0.4, w * 0.7, 0.12, 0.85, LARCH);
      for (let j = 0; j <= 4; j++) k.beam("plain", [mix(-w * 0.34, w * 0.34, j / 4), y, z + 0.78], [mix(-w * 0.34, w * 0.34, j / 4), y + 0.6, z + 0.78], 0.03, LARCH, 3);
      k.beam("plain", [-w * 0.35, y + 0.6, z + 0.78], [w * 0.35, y + 0.6, z + 0.78], 0.04, LARCH, 4);
      for (const s of [-1, 1]) k.beam("plain", [s * w * 0.3, y - 0.7, z], [s * w * 0.3, y - 0.05, z + 0.7], 0.05, LARCH, 4);
    }
  });
}

/** One tall thing for every few streets: a bell tower, a chimney hall, a pipe of a tower with lifts, a spire of ice. */
export function landmark(k: Kit, l: Landmark) {
  const { tier, folk, high: H, r } = l;
  const y = footOf(l);
  const q = (n: number) => dice(l.seed * 2.7 + n);
  const wall = choose(WALLS[folk][tier], l.seed);
  const roof = tier === 0 ? choose(SHINGLE, l.seed) : tier === 1 ? choose(SLATE, l.seed) : choose(RICH, l.seed);
  const skin: Stuff = tier === 2 ? "metal" : "plain";
  const top = H * 0.82;
  k.seed = l.seed;
  k.folk = NTH[folk];
  k.at(l.x, y, l.z, l.face, () => {
    k.box("stone", 0, -1.8, 0, r * 2.5, 2.1, r * 2.5, shade(BASALT[2], 1.2));
    if (folk === "human") {
      // A watch-and-bell tower: stone, then timber that leans out, a bell under an open roof.
      k.box("stone", 0, 0.3, 0, r * 2, top - 0.3, r * 2, wall, WINDOWS, 0.88);
      k.box("plain", 0, top - 0.1, 0, r * 2.3, 0.24, r * 2.3, BEAM);
      for (const [x, , z] of plate(r * 1.9, r * 1.9, 0)) {
        k.beam("plain", [x * 0.92, top - 1.1, z * 0.92], [x * 1.16, top, z * 1.16], 0.08, BEAM, 4);
        k.beam("plain", [x, top, z], [x, top + 2.2, z], 0.12, BEAM, 5);
      }
      k.lathe("gold", 0, top + 0.55, 0, [[0.72, 0], [0.56, 0.25], [0.42, 0.9], [0.14, 1.2], [0, 1.24]], 12, "#c8983c");
      k.beam("plain", [-r, top + 1.85, 0], [r, top + 1.85, 0], 0.1, BEAM, 4);
      k.at(0, top + 2.15, 0, 0, () => {
        const rings = [plate(r * 2.7, r * 2.7, -0.15), plate(r * 1.8, r * 1.8, 0.55), plate(r * 0.7, r * 0.7, 2.6), plate(0.06, 0.06, H * 0.32)];
        for (let i = 0; i < 3; i++) loft(k, skin, rings[i], rings[i + 1], shade(roof, 1 + i * 0.05));
      });
    } else if (folk === "dwarf") {
      // The chimney of a hall that is mostly under the street: three great blocks and a crown.
      const n = 3;
      for (let i = 0; i < n; i++) {
        const [a, b] = [0.3 + ((top - 0.3) * i) / n, 0.3 + ((top - 0.3) * (i + 1)) / n];
        k.box("stone", 0, a, 0, r * (2.2 - i * 0.24), b - a, r * (2.2 - i * 0.24), shade(wall, 1 + i * 0.06), WINDOWS, 0.96);
        k.box("stone", 0, b - 0.2, 0, r * (2.3 - i * 0.24), 0.36, r * (2.3 - i * 0.24), shade(wall, 1.2));
      }
      for (const [i, [x, , z]] of plate(r * 1.4, r * 1.4, 0).entries()) column(k, x, z, top, top + 1.4 + q(i) * 0.8, 0.42, shade(wall, 1.1), { tilt: 0.12 });
      k.folk = NTH[folk];
      k.lathe("stone", 0, top + 0.1, 0, [[r * 0.6, 0], [r * 0.5, H * 0.2], [r * 0.62, H * 0.24], [r * 0.3, H * 0.24], [0, H * 0.2]], 8, shade(wall, 0.9));
      k.lathe("glow", 0, top + H * 0.21, 0, [[r * 0.32, 0], [0, 0.05]], 8, "#ff9a50");
      PLUMES.push({ at: k.to([0, top + H * 0.26, 0]) as P3, size: 1.9, alpha: 0.42, kind: 2 });
    } else if (folk === "gnome") {
      // A tower of copper hoops with a clock that also says how deep the snow is.
      k.lathe("stone", 0, 0.3, 0, [[r * 1.02, 0], [r * 0.86, top - 0.3], [0, top - 0.3]], 12, wall, WINDOWS);
      k.lathe("stone", 0, 0.28, 0, [[0, 0], [r, 0]], 12, wall);
      for (let i = 0; i < 6; i++) k.hoop("gold", 0, 0.5 + (top * i) / 5.4, 0, mix(r * 1.05, r * 0.9, i / 5), 0.09, COPPER, false, 16);
      k.lathe("gold", 0, top - 0.1, 0, [[r * 0.86, 0], [r * 1.3, 0.5], [r * 1.3, 0.75], [0, 0.75]], 12, COPPER);
      k.at(0, top - 1.5, r * 0.9, 0, () => {
        k.tube("gold", [[0, 0, -0.2], [0, 0, 0.12]], r * 0.66, "#e0b060", 18);
        k.pane("plain", 0, 0, 0.13, r * 0.58, "#f4ead0", 18);
        k.beam("metal", [0, 0, 0.17], [0.05, r * 0.46, 0.17], 0.035, IRON, 4);
        k.beam("metal", [0, 0, 0.17], [r * 0.3, -0.12, 0.17], 0.035, IRON, 4);
      });
      k.lathe(skin, 0, top + 0.65, 0, [[r * 1.1, 0], [r * 0.95, H * 0.07], [r * 0.4, H * 0.12], [r * 0.3, H * 0.15], [r * 0.34, H * 0.16], [0, H * 0.22]], 12, roof);
      k.beam("gold", [0, top + H * 0.2, 0], [0, top + H * 0.3, 0], 0.06, COPPER, 5);
      k.at(0, top + H * 0.3, 0, q(9) * 3, () => k.gear("gold", 0.5, 0.06, 10, "#e0b060", 5));
    } else {
      // Three blades round a stem, and between their points a crystal that hangs on nothing one can see.
      k.lathe("stone", 0, 0.3, 0, [[r, 0], [r * 0.72, top - 0.3], [0, top - 0.3]], 6, wall, TALL);
      k.lathe("stone", 0, 0.28, 0, [[0, 0], [r, 0]], 6, wall);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.5;
        const [s, c] = [Math.sin(a), Math.cos(a)];
        k.tube("stone", [[s * r * 1.15, -0.5, c * r * 1.15], [s * r * 1.02, top * 0.5, c * r * 1.02], [s * r * 1.25, top * 0.98, c * r * 1.25], [s * r * 0.5, H * 1.12, c * r * 0.5]], [0.34, 0.3, 0.22, 0.02], shade(wall, 1.1), 5);
      }
      k.lathe("stone", 0, top - 0.1, 0, [[r * 0.72, 0], [r * 1.05, 0.3], [0, 0.4]], 6, shade(wall, 1.1));
      shard(k, [0, top + 0.6, 0], [0, 1, 0], H * 0.2, r * 0.32, tier === 0 ? "#bfe8ff" : "#cdbcff", "glow");
    }
    door(k, 0, r * (folk === "human" ? 1 : folk === "dwarf" ? 1.1 : 0.98), folk, tier);
  });
}
export function city(k: Kit) {
  for (const l of LANDMARKS) k.own(idOf(l), [l.x, footOf(l), l.z], () => landmark(k, l));
  for (const l of LOTS) k.own(idOf(l), [l.x, houseOn(l).y, l.z], () => house(k, l));
}
export { ARCADE };
