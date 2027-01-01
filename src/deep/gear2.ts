/**
 * More furniture for the underground city: what only the rooms upstairs need. Same rules as `gear.ts`: a piece
 * stands on the floor in its own middle, has its back to -z, and `k.folk` says who made it.
 * Everything here stands on legs of its own or hangs from the ceiling, for in a round house the wall is far away.
 */
import { choose, dice } from "./base";
import * as g from "./gear";
import { styleOf, thing, type Ware } from "./gear";
import type { Kit, Stuff, V3 } from "./kit";
import { shade } from "./rock";
import { BRASS, COPPER, IRON, RUST, VERDIGRIS } from "./works";

const TAU = Math.PI * 2;
const LAVA = "#ff7a22";
const PAPER = "#e8d9b0";
const BONE = "#d8ccb0";
const ROPE = "#c9b28a";
/** A box by its middle, its foot and its size. */
const bx = (
  k: Kit,
  st: Stuff,
  [x, y, z]: V3,
  [w, h, d]: V3,
  col: string,
  top = 1,
) => k.box(st, x, y, z, w, h, d, col, 0, top);
/** A round block by its foot, how wide and how high. */
const dr = (
  k: Kit,
  st: Stuff,
  [x, y, z]: V3,
  r: number,
  h: number,
  col: string,
  sides = 10,
  top = 1,
) => k.drum(st, x, y, z, r, h, sides, col, 0, top);
/** Something turned, by its foot. */
const la = (
  k: Kit,
  st: Stuff,
  [x, y, z]: V3,
  pts: [number, number][],
  col: string | string[],
  sides = 10,
) => k.lathe(st, x, y, z, pts, sides, col);
const bl = (
  k: Kit,
  st: Stuff,
  [x, y, z]: V3,
  r: number,
  col: string,
  squash = 1,
  sides = 9,
) => k.ball(st, x, y, z, r, col, sides, squash);
const folkOf = (k: Kit) => styleOf(k).folk;
const cloth = (k: Kit, n = 0) => choose(styleOf(k).cloth, k.seed * 1.31 + n);
/** What a frame is made of: trolls use stone and orcs iron. */
const hard = (k: Kit): [Stuff, string] => {
  const s = styleOf(k);
  return s.folk === "orc" ? ["metal", s.iron] : ["plain", s.dark];
};
/** One bar or block of that frame. */
const fr = (k: Kit, at: V3, size: V3, top = 1) => {
  const [st, col] = hard(k);
  bx(k, st, at, size, col, top);
};
const thick = (k: Kit) => (folkOf(k) === "troll" ? 0.2 : 0.09);
/** Two posts with a foot each, so that a thing stands by itself. */
const legs = (k: Kit, w: number, h: number, z = 0) => {
  const [st, col] = hard(k);
  const t = thick(k);
  for (const x of [-1, 1]) {
    bx(k, st, [x * (w / 2 - t / 2), 0, z], [t, h, t], col);
    bx(k, st, [x * (w / 2 - t / 2), 0, z], [t, 0.09, 0.5], col);
  }
};
const dial = (k: Kit, x: number, y: number, z: number, r: number, n = 0) => {
  k.hoop("gold", x, y, z, r, r * 0.16, BRASS, true, 14);
  k.pane("plain", x, y, z + 0.012, r, "#f0e6cc", 14);
  const a = dice(n + 0.3) * 4 - 2;
  k.beam(
    "plain",
    [x, y, z + 0.03],
    [x + Math.sin(a) * r * 0.75, y + Math.cos(a) * r * 0.75, z + 0.03],
    r * 0.08,
    "#c84a3a",
    4,
  );
};
/** A toothed wheel lying flat. */
const flat = (
  k: Kit,
  [x, y, z]: V3,
  r: number,
  h: number,
  teeth: number,
  col: string,
) => {
  dr(k, "metal", [x, y, z], r * 0.86, h, col, 20);
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * TAU;
    k.at(x + Math.sin(a) * r * 0.9, y, z + Math.cos(a) * r * 0.9, a, () =>
      bx(k, "metal", [0, 0, 0], [(r * 2.6) / teeth, h, r * 0.2], col, 0.85),
    );
  }
};
const METALS = [BRASS, COPPER, "#9aa0a8", RUST, VERDIGRIS];

// ── to sleep in ──────────────────────────────────────────────────────
/** Everything soft in the house on one pile. Goblins sleep in it, all of them, and don't count. */
export const heap = thing("sleeping heap", (k: Kit, r: number = 1) => {
  const n = k.seed;
  dr(k, "plain", [0, 0, 0], r * 0.98, 0.16, "#8a7048", 13, 0.9);
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4 + n;
    const q = i < 8 ? r * 0.62 : r * 0.24;
    bl(
      k,
      "plain",
      [Math.sin(a) * q, i < 8 ? r * 0.2 : r * 0.34, Math.cos(a) * q],
      r * (0.28 + dice(n + i) * 0.08),
      cloth(k, i),
      0.55,
      8,
    );
  }
  k.at(r * 0.1, r * 0.42, 0, dice(n) * 3, () => {
    bx(k, "plain", [0, 0, 0], [r * 0.8, 0.07, r * 0.62], cloth(k, 31), 0.86);
    bx(k, "plain", [-r * 0.36, 0.03, 0], [r * 0.26, 0.14, r * 0.4], BONE, 0.8);
  });
});
/** One over the other: gnomes with drawers under, orcs on iron, goblins in slings, and a troll only once. */
export const bunk = thing("bunk bed", (k: Kit) => {
  const s = styleOf(k);
  const c = [cloth(k), cloth(k, 5)];
  if (s.folk === "troll") {
    // A second troll on top would be one troll too many: a wide slab between two stones instead.
    bx(k, "plain", [0, 0, 0.05], [1.36, 0.4, 2.1], s.wood, 0.97);
    bx(k, "plain", [0, 0, -0.98], [1.5, 1.35, 0.26], s.dark, 0.86);
    bx(k, "plain", [0, 0.4, 0.12], [1.32, 0.12, 1.8], "#7c6650", 0.92);
    bx(k, "plain", [0.04, 0.5, 0.42], [1.38, 0.08, 1.1], c[0], 0.92);
    for (const x of [-0.34, 0.34])
      bx(k, "plain", [x, 0.5, -0.6], [0.5, 0.16, 0.34], BONE, 0.84);
    return;
  }
  for (const x of [-0.5, 0.5])
    for (const z of [-0.98, 0.98])
      if (s.folk === "goblin")
        k.beam(
          "plain",
          [x, 0, z],
          [x * 0.9, 1.95, z * 0.97],
          0.05,
          shade(s.dark, 0.9 + dice(x + z + k.seed) * 0.4),
          5,
        );
      else fr(k, [x, 0, z], [0.09, 1.95, 0.09]);
  for (const [i, y] of [0.44, 1.34].entries()) {
    if (s.folk === "goblin") {
      // An old door, a ladder, a shop sign: anything flat will do.
      bx(
        k,
        i ? "metal" : "plain",
        [0, y, 0],
        [1, 0.07, 2],
        i ? RUST : "#8b8450",
      );
      for (let j = 0; j < 4; j++)
        bl(
          k,
          "plain",
          [(j % 2) * 0.36 - 0.18, y + 0.13, -0.5 + j * 0.42],
          0.34,
          cloth(k, i * 5 + j),
          0.4,
          8,
        );
    } else {
      bx(k, "plain", [0, y, 0], [1.06, 0.1, 2], s.wood);
      bx(k, "plain", [0, y + 0.1, 0.1], [0.94, 0.13, 1.72], c[i], 0.95);
      bx(k, "plain", [0, y + 0.13, -0.74], [0.6, 0.13, 0.3], BONE, 0.84);
    }
  }
  if (s.folk === "gnome")
    for (const x of [-0.26, 0.26]) {
      bx(k, "plain", [x, 0.08, 0.02], [0.5, 0.34, 1.98], shade(s.wood, 1.2));
      bl(k, "gold", [x, 0.25, 1.03], 0.035, BRASS);
    }
  if (s.folk === "orc")
    for (const x of [-0.5, 0.5])
      la(
        k,
        "plain",
        [x, 1.95, -0.98],
        [
          [0.06, 0],
          [0, 0.26],
        ],
        s.trim,
        5,
      );
  for (const x of [-0.42, -0.1])
    k.beam("plain", [x, 0, 1.1], [x, 1.7, 1.02], 0.025, s.dark, 5);
  for (let i = 0; i < 5; i++)
    k.beam(
      "plain",
      [-0.42, 0.28 + i * 0.3, 1.085 - i * 0.014],
      [-0.1, 0.28 + i * 0.3, 1.085 - i * 0.014],
      0.02,
      s.wood,
      4,
    );
});
/** A bed along the wall with a front of its own, for those who like to shut the world out. */
export const cupboardBed = thing("cupboard bed", (k: Kit) => {
  const s = styleOf(k);
  const c = cloth(k, 2);
  if (s.folk === "goblin") {
    // Three ends of the old main pipe. Whoever is thin sleeps on top.
    const pipe = (x: number, y: number, n: number) => {
      k.at(x, y, 0, 0, () => {
        k.tube(
          "metal",
          [
            [0, 0, -0.75],
            [0, 0, 0.6],
          ],
          0.52,
          [RUST, "#66754e", "#5d6a70"][n],
          14,
        );
        k.hoop("metal", 0, 0, 0.6, 0.5, 0.055, shade(RUST, 1.2), true, 16);
        k.pane("plain", 0, 0, 0.615, 0.46, "#241c1a", 16);
        bl(k, "plain", [0, -0.24, 0.5], 0.36, cloth(k, n), 0.5);
        bx(k, "plain", [0.05, -0.12, 0.58], [0.4, 0.12, 0.2], BONE, 0.8);
      });
    };
    pipe(-0.55, 0.54, 0);
    pipe(0.55, 0.54, 1);
    pipe(0, 1.47, 2);
    return;
  }
  const h = s.folk === "troll" ? 1.7 : 2.05;
  if (s.folk === "troll") {
    // Two stones, a lid, and hides before it.
    for (const x of [-1.02, 1.02]) fr(k, [x, 0, 0], [0.34, h, 1.05], 0.94);
    bx(k, "plain", [0, h, 0], [2.5, 0.26, 1.15], s.wood, 0.95);
    bx(k, "plain", [0, 0, 0], [1.75, 0.42, 0.98], s.wood);
    bx(k, "plain", [0, 0.42, 0.02], [1.7, 0.14, 0.92], "#7c6650", 0.95);
    bx(k, "plain", [-0.6, 0.55, 0], [0.4, 0.16, 0.6], BONE, 0.84);
    bx(k, "plain", [0.62, 0.62, 0.46], [0.5, 1.06, 0.05], c);
    bx(k, "plain", [0.2, 0.56, 0], [1, 0.1, 0.8], cloth(k, 4), 0.9);
    return;
  }
  bx(k, "plain", [0, 0, -0.46], [2.2, h, 0.06], shade(s.wood, 0.75));
  for (const x of [-1.07, 1.07]) fr(k, [x, 0, 0], [0.09, h, 1]);
  fr(k, [0, h, 0], [2.3, 0.1, 1.06]);
  bx(k, "plain", [0, 0.08, 0], [2.06, 0.42, 0.94], s.wood);
  bx(k, "plain", [0, 0.5, 0], [2.02, 0.14, 0.86], c, 0.97);
  bx(k, "plain", [-0.76, 0.6, -0.02], [0.36, 0.14, 0.62], BONE, 0.86);
  if (s.folk === "gnome") {
    for (const x of [-0.68, 0, 0.68]) {
      bx(k, "plain", [x, 0.14, 0.48], [0.6, 0.3, 0.03], shade(s.wood, 1.3));
      bl(k, "gold", [x, 0.29, 0.51], 0.03, BRASS);
    }
    for (const x of [-0.86, 0.86])
      bx(k, "plain", [x, 0.66, 0.44], [0.3, h - 0.72, 0.06], cloth(k, 4), 0.8);
    k.beam(
      "gold",
      [-1.03, h - 0.05, 0.44],
      [1.03, h - 0.05, 0.44],
      0.02,
      BRASS,
    );
    g.lampling(k, 0.72, 0.64, -0.28, 0);
  } else {
    bx(k, "plain", [0, 1.32, -0.05], [2.06, 0.08, 0.84], s.iron);
    bx(k, "plain", [0, 1.4, -0.05], [2, 0.13, 0.8], cloth(k, 3), 0.97);
    for (const x of [-0.6, 0, 0.6])
      k.beam("metal", [x, 1.4, 0.4], [x, 1.62, 0.4], 0.02, IRON, 4);
    k.beam("metal", [-1.03, 1.62, 0.4], [1.03, 1.62, 0.4], 0.025, IRON, 4);
  }
});

// ── fire, steam and lava ─────────────────────────────────────────────
/** Hangs over a cook pit: whatever has to be smoked, dried or kept from the little ones. */
export const overfire = thing("smoking ring", (k: Kit, r: number = 0.8) => {
  const s = styleOf(k);
  k.hoop("metal", 0, 2.35, 0, r, 0.045, s.iron, false, 18);
  k.hoop("metal", 0, 2.72, 0, r * 0.45, 0.035, s.iron, false, 12);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.4;
    const p: V3 = [Math.sin(a) * r, 2.35, Math.cos(a) * r];
    k.beam("metal", p, [p[0] * 0.45, 2.72, p[2] * 0.45], 0.018, IRON, 4);
    k.beam(
      "metal",
      [p[0] * 0.45, 2.72, p[2] * 0.45],
      [p[0] * 0.3, 2.97, p[2] * 0.3],
      0.018,
      IRON,
      4,
    );
  }
  const n = Math.round(r * 11);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
    const what = Math.floor(dice(k.seed + i * 3) * 4);
    k.beam("plain", [x, 2.2, z], [x, 2.35, z], 0.012, ROPE, 4);
    if (what === 0)
      la(
        k,
        "plain",
        [x, 1.82, z],
        [
          [0.04, 0],
          [0.13, 0.12],
          [0.08, 0.32],
          [0.02, 0.42],
        ],
        choose(["#8a4630", "#a3623c"], i),
        8,
      );
    else if (what === 1)
      for (const y of [1.86, 2, 2.14])
        bl(k, "plain", [x, y, z], 0.075, choose(["#c84a3a", BONE], i), 0.65, 7);
    else if (what === 2) {
      dr(k, "metal", [x, 2.02, z], 0.14, 0.07, COPPER, 10);
      bx(k, "metal", [x, 2.05, z], [0.03, 0.2, 0.03], IRON);
    } else
      for (const y of [-0.05, 0.05])
        k.beam(
          "plain",
          [x + y, 1.86, z],
          [x, 2.2, z],
          0.03,
          choose(["#7ac943", "#8b8450"], i),
          5,
        );
  }
});
/** A pot for the whole house, on a grate over a run of lava. */
export const cauldron = thing("cauldron", (k: Kit, r: number = 0.62) => {
  const s = styleOf(k);
  const c = { goblin: RUST, gnome: COPPER, troll: "#77706c", orc: "#3a3638" }[
    s.folk
  ];
  bx(k, "plain", [0, 0, 0], [r * 1.7, 0.26, r * 1.7], "#5a5156", 0.9);
  bx(k, "glow", [0, 0.24, 0], [r * 1.2, 0.05, r * 1.2], LAVA);
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      fr(k, [x * r * 0.62, 0.2, z * r * 0.62], [0.12, 0.3, 0.12]);
  la(
    k,
    s.folk === "troll" ? "plain" : "metal",
    [0, 0.42, 0],
    [
      [r * 0.5, 0],
      [r * 0.96, 0.22],
      [r, 0.52],
      [r * 0.9, 0.8],
      [r * 0.98, 0.86],
      [r * 0.84, 0.86],
    ],
    c,
    14,
  );
  dr(
    k,
    "plain",
    [0, 1.18, 0],
    r * 0.87,
    0.03,
    choose(["#8a6a3a", "#7a8a3a", "#a3623c"], k.seed),
    14,
  );
  for (let i = 0; i < 4; i++)
    g.mushroom(
      k,
      Math.sin(i * 1.9) * r * 0.5,
      1.16,
      Math.cos(i * 1.9) * r * 0.5,
      0.16,
      k.seed + i,
    );
  k.beam("plain", [0.1, 1.1, 0.05], [r * 0.7, 1.85, -0.2], 0.03, "#77705f", 5);
});
/** The lava's own pipe on its way through the house, with a slot to look in. One sits round it. */
export const warmPipe = thing("warm pipe", (k: Kit, r: number = 0.34) => {
  const s = styleOf(k);
  const top = 2.95;
  if (s.folk === "troll") {
    la(
      k,
      "plain",
      [0, 0, 0],
      [
        [r * 1.7, 0],
        [r * 1.5, 0.7],
        [r * 1.1, 1.6],
        [r * 1.05, top],
      ],
      "#77706c",
      9,
    );
    for (const [i, y] of [0.5, 0.95, 1.4].entries())
      bx(
        k,
        "glow",
        [(i - 1) * 0.07, y, r * (1.5 - i * 0.14)],
        [0.2, 0.36, 0.12],
        LAVA,
        0.3,
      );
  } else {
    const c = { goblin: RUST, gnome: COPPER, troll: "", orc: "#4a474c" }[
      s.folk
    ];
    dr(k, "metal", [0, 0, 0], r, top, c, 14);
    for (const y of [0.05, 0.62, 1.5, 2.4])
      k.hoop(
        s.folk === "gnome" ? "gold" : "metal",
        ...([0, y, 0, r + 0.02, 0.05] as const),
        s.folk === "gnome" ? BRASS : IRON,
        ...([false, 18] as const),
      );
    bx(k, "glow", [0, 0.8, r * 0.9], [r * 0.9, 0.5, 0.12], LAVA);
    for (const x of [-0.3, 0, 0.3])
      bx(k, "metal", [x * r, 0.76, r * 1.08], [0.03, 0.58, 0.03], IRON);
    if (s.folk === "gnome") dial(k, 0, 1.72, r + 0.03, 0.15, k.seed);
    if (s.folk === "goblin") {
      // Socks dry on it.
      k.hoop("plain", 0, 1.98, 0, r + 0.1, 0.015, ROPE, false, 14);
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05 + 0.5;
        k.at(
          Math.sin(a) * (r + 0.11),
          1.66,
          Math.cos(a) * (r + 0.11),
          a,
          () => {
            bx(k, "plain", [0, 0, 0], [0.1, 0.32, 0.04], cloth(k, i));
            bx(k, "plain", [0.05, 0, 0], [0.18, 0.09, 0.05], cloth(k, i));
          },
        );
      }
    }
    if (s.folk === "orc")
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + 0.52;
        k.beam(
          "metal",
          [Math.sin(a) * (r + 0.12), 0, Math.cos(a) * (r + 0.12)],
          [Math.sin(a) * (r + 0.12), 1.55, Math.cos(a) * (r + 0.12)],
          0.028,
          IRON,
          4,
        );
      }
  }
});
/** A long trough where lava goes by, with grates to put things on. */
export const lavaRun = thing("lava trough", (k: Kit, w: number = 2) => {
  const s = styleOf(k);
  const c = { goblin: RUST, gnome: "#96543f", troll: "#77706c", orc: IRON }[
    s.folk
  ];
  for (const z of [-0.27, 0.27]) bx(k, "plain", [0, 0, z], [w, 0.5, 0.14], c);
  for (const x of [-1, 1])
    bx(k, "plain", [x * (w / 2 - 0.07), 0, 0], [0.14, 0.5, 0.42], c);
  bx(k, "plain", [0, 0, 0], [w - 0.2, 0.34, 0.42], "#4a4040");
  bx(k, "glow", [0, 0.34, 0], [w - 0.28, 0.04, 0.4], LAVA);
  for (let i = 0; i < 5; i++)
    bx(
      k,
      "metal",
      [-w / 2 + ((i + 0.5) * w) / 5, 0.5, 0],
      [0.06, 0.04, 0.6],
      IRON,
    );
  g.pot(k, w * 0.2, 0.53, 0, 0.17);
  g.pot(k, -w * 0.22, 0.53, 0, 0.13);
});
/** A pipe bent to and fro: hot, and good for wet boots. */
export const coil = thing("hot coil", (k: Kit, w: number = 1.6) => {
  const s = styleOf(k);
  const c = { goblin: RUST, gnome: COPPER, troll: "#6c6a6a", orc: "#4a474c" }[
    s.folk
  ];
  const n = Math.max(4, Math.round(w / 0.24));
  const pts: V3[] = [];
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 0.1 + (i * (w - 0.2)) / (n - 1);
    const ys = [0.14, 0.96];
    if (i % 2) ys.reverse();
    pts.push([x, ys[0], 0], [x, ys[1], 0]);
  }
  k.tube("metal", pts, 0.065, c, 7);
  for (const x of [-1, 1]) fr(k, [x * (w / 2 - 0.1), 0, 0], [0.12, 0.1, 0.4]);
  bx(k, "glow", [0, 0.02, 0], [w - 0.4, 0.05, 0.16], "#c8401a");
  k.beam(
    "metal",
    [-w / 2 + 0.05, 1.12, 0],
    [w / 2 - 0.05, 1.12, 0],
    0.03,
    IRON,
  );
  for (const x of [-1, 1])
    k.beam(
      "metal",
      [x * (w / 2 - 0.08), 0.1, 0],
      [x * (w / 2 - 0.08), 1.12, 0],
      0.03,
      IRON,
    );
  bx(k, "plain", [w * 0.1, 0.82, 0.04], [w * 0.3, 0.32, 0.04], cloth(k, 1));
});
export const gauges = thing("gauge board", (k: Kit, w: number = 1.4) => {
  const s = styleOf(k);
  legs(k, w, 2);
  bx(k, "metal", [0, 0.95, 0], [w - 0.06, 1, 0.1], shade(s.iron, 0.85));
  for (let i = 0; i < 5; i++)
    dial(
      k,
      ((i % 3) - (i > 2 ? 0.5 : 1)) * w * 0.29,
      i > 2 ? 1.25 : 1.68,
      0.07,
      i === 1 ? 0.17 : 0.13,
      k.seed + i,
    );
  for (const x of [-0.24, 0, 0.24]) {
    k.beam("metal", [x * w, 1, 0.08], [x * w, 0.72, 0.24], 0.022, IRON, 5);
    bl(k, "plain", [x * w, 0.72, 0.24], 0.05, cloth(k, x * 9), 1, 7);
  }
});
export const tank = thing("water tank", (k: Kit, r: number = 0.5) => {
  const s = styleOf(k);
  const c = {
    goblin: "#5d6a70",
    gnome: VERDIGRIS,
    troll: "#87837f",
    orc: s.iron,
  }[s.folk];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.785;
    fr(
      k,
      [Math.sin(a) * r * 0.72, 0, Math.cos(a) * r * 0.72],
      [0.12, 0.5, 0.12],
    );
  }
  la(
    k,
    s.folk === "troll" ? "plain" : "metal",
    [0, 0.48, 0],
    [
      [r * 0.7, 0],
      [r, 0.16],
      [r, 1.25],
      [r * 0.6, 1.5],
      [0, 1.55],
    ],
    c,
    14,
  );
  for (const y of [0.8, 1.6])
    k.hoop("metal", 0, y, 0, r, 0.03, IRON, false, 18);
  k.tube(
    "gold",
    [
      [0, 0.66, r * 0.8],
      [0, 0.66, r + 0.12],
      [0, 0.52, r + 0.14],
    ],
    0.035,
    BRASS,
    6,
  );
  dial(k, 0, 1.25, r + 0.02, 0.13, k.seed);
});
/** Two can work it. When all else stands still, it's the only thing in the house that goes. */
export const pump = thing("hand pump", (k: Kit) => {
  const s = styleOf(k);
  fr(k, [0, 0, 0], [1.3, 0.14, 0.55]);
  for (const x of [-0.24, 0.24])
    dr(k, "metal", [x, 0.14, 0], 0.17, 0.62, COPPER, 12);
  fr(k, [0, 0.14, 0], [0.12, 1, 0.16]);
  k.beam("metal", [-0.75, 0.86, 0], [0.75, 1.26, 0], 0.045, s.iron, 6);
  for (const x of [-0.24, 0.24])
    k.beam("gold", [x, 0.7, 0], [x, 1.06 + x * 0.26, 0], 0.025, BRASS, 5);
  for (const x of [-1, 1])
    k.beam(
      "plain",
      [x * 0.72, 1.06 + x * 0.19, -0.26],
      [x * 0.72, 1.06 + x * 0.19, 0.26],
      0.04,
      s.wood,
      6,
    );
});

// ── wheels ───────────────────────────────────────────────────────────
/** The street's shaft comes in through one wall and out through the other. Overhead. */
export const lineShaft = thing("line shaft", (k: Kit, w: number = 4) => {
  const n = Math.max(2, Math.round(w / 1.7));
  k.beam("metal", [-w / 2, 2.55, 0], [w / 2, 2.55, 0], 0.06, "#8f97a4", 8);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + ((i + 0.5) * w) / n;
    const r = 0.22 + dice(k.seed + i) * 0.16;
    k.at(x, 2.55, 0, Math.PI / 2, () => {
      k.hoop("metal", 0, 0, 0, r, 0.06, METALS[i % 4], true, 16);
      for (let j = 0; j < 3; j++) {
        const a = (j / 3) * Math.PI;
        const p: V3 = [Math.cos(a) * r, Math.sin(a) * r, 0];
        k.beam("metal", p, [-p[0], -p[1], 0], 0.025, IRON, 4);
      }
    });
    const h = x + (w / n) * 0.34;
    bx(k, "metal", [h, 2.46, 0], [0.1, 0.52, 0.16], IRON);
  }
});
/** Meshing wheels in a frame, as long as the wall. */
export const gearTrain = thing("wheel train", (k: Kit, w: number = 2.6) => {
  const h = 2.1;
  legs(k, w, h, -0.12);
  fr(k, [0, h - 0.12, -0.12], [w, 0.12, 0.12]);
  fr(k, [0, 0.12, -0.12], [w, 0.12, 0.12]);
  let x = -w / 2 + 0.12;
  let last: [number, number, number] | null = null;
  for (let i = 0; i < 9; i++) {
    const want = [0.52, 0.3, 0.42, 0.24][(i + Math.floor(k.seed)) % 4];
    const r = Math.min(want, (w / 2 - 0.12 - x) / 2);
    if (r < 0.16) break;
    // Each touches the one before it, now higher and now lower.
    const y: number = last
      ? last[1] + (last[1] > 1.1 ? -1 : 1) * Math.min(0.42, (last[2] + r) * 0.6)
      : 0.75;
    const at: number = last
      ? last[0] +
        Math.sqrt(Math.max(0.01, (last[2] + r) ** 2 - (y - last[1]) ** 2)) *
          0.98
      : x + r;
    if (at + r > w / 2 - 0.05) break;
    k.at(at, y, 0.04, 0, () =>
      k.gear(
        "metal",
        r * 1.04,
        0.06,
        Math.max(7, Math.round(r * 22)),
        METALS[(i + Math.floor(k.seed * 3)) % METALS.length],
        r > 0.3 ? 5 : 3,
      ),
    );
    k.beam("metal", [at, y, -0.12], [at, y, 0.12], 0.05, IRON, 7);
    last = [at, y, r];
    x = at + r;
  }
});
/** A big wheel lying in the floor, with a smaller one that stands on it. */
export const turntable = thing("lying wheel", (k: Kit, r: number = 1) => {
  const c = METALS[Math.floor(dice(k.seed) * 3)];
  dr(k, "plain", [0, 0, 0], r * 0.7, 0.2, styleOf(k).dark, 12);
  flat(k, [0, 0.2, 0], r, 0.14, Math.round(r * 18), c);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    dr(
      k,
      "plain",
      [Math.sin(a) * r * 0.5, 0.34, Math.cos(a) * r * 0.5],
      r * 0.15,
      0.01,
      "#2c2628",
      9,
    );
  }
  dr(k, "metal", [0, 0.3, 0], 0.09, 1.5, IRON, 8);
  flat(k, [0, 1.5, 0], r * 0.42, 0.1, Math.round(r * 9), COPPER);
  bl(k, "gold", [0, 1.84, 0], 0.11, BRASS);
});
/** A machine that hangs on the shaft overhead by its belt. */
export const beltWheel = thing("belt machine", (k: Kit, n: number = 0) => {
  const s = styleOf(k);
  fr(k, [0, 0, 0], [1, 0.12, 0.6]);
  bx(k, "metal", [0, 0.1, 0], [0.7, 0.72, 0.42], shade(s.iron, 0.95), 0.86);
  k.at(-0.42, 0.98, 0, Math.PI / 2, () => {
    k.hoop("metal", 0, 0, 0, 0.3, 0.05, RUST, true, 16);
    for (const a of [0, 1.05, 2.1])
      k.beam(
        "metal",
        [Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0],
        [-Math.cos(a) * 0.3, -Math.sin(a) * 0.3, 0],
        0.025,
        IRON,
        4,
      );
  });
  for (const z of [-0.3, 0.3])
    bx(k, "plain", [-0.42, 0.98, z], [0.09, 1.6, 0.02], "#5c5348");
  k.beam("metal", [-0.42, 0.98, 0], [0.4, 0.98, 0], 0.05, IRON, 7);
  if (Math.floor(n) % 2)
    k.at(0.36, 0.98, 0, 0, () => k.gear("gold", 0.24, 0.05, 9, BRASS, 4));
  else
    la(
      k,
      "metal",
      [0.2, 0.8, 0],
      [
        [0.13, 0],
        [0.16, 0.26],
        [0.04, 0.4],
      ],
      COPPER,
    );
  dial(k, 0.1, 0.5, 0.23, 0.12, k.seed + n);
});
export const partsTub = thing("tub of parts", (k: Kit, n: number = 1) => {
  const s = styleOf(k);
  la(
    k,
    s.folk === "troll" ? "plain" : "metal",
    [0, 0, 0],
    [
      [0.3, 0],
      [0.4, 0.42],
      [0.34, 0.42],
      [0.3, 0.3],
      [0, 0.3],
    ],
    s.folk === "gnome" ? VERDIGRIS : s.iron,
    11,
  );
  for (let i = 0; i < 6; i++)
    k.at(
      Math.sin(i * 2.4) * 0.19,
      0.46,
      Math.cos(i * 2.4) * 0.19,
      i * 1.3,
      () =>
        k.gear(
          "metal",
          0.12 + dice(n + i) * 0.07,
          0.03,
          8,
          METALS[(i + Math.floor(n)) % 5],
          3,
        ),
    );
});
/** It has two legs, a boiler and one eye so far. Nobody has told it to walk. */
export const walker = thing("half-made walker", (k: Kit) => {
  const s = styleOf(k);
  for (const x of [-0.22, 0.22]) {
    bx(k, "metal", [x, 0, 0.06], [0.24, 0.1, 0.42], s.iron, 0.8);
    k.beam("metal", [x, 0.08, 0], [x * 1.2, 0.42, 0.12], 0.05, IRON, 6);
    k.beam("metal", [x * 1.2, 0.42, 0.12], [x, 0.78, 0], 0.06, COPPER, 6);
    bl(k, "gold", [x * 1.2, 0.42, 0.12], 0.08, BRASS);
  }
  la(
    k,
    "metal",
    [0, 0.74, 0],
    [
      [0.24, 0],
      [0.38, 0.2],
      [0.36, 0.56],
      [0.18, 0.72],
      [0, 0.74],
    ],
    choose([RUST, VERDIGRIS, "#5d6a70"], k.seed),
    12,
  );
  k.hoop("gold", 0, 1.2, 0.33, 0.12, 0.03, BRASS, true, 12);
  bl(k, "glow", [0, 1.2, 0.33], 0.09, "#c8f05a");
  k.tube(
    "metal",
    [
      [0.36, 1.14, 0],
      [0.56, 1, 0.1],
      [0.54, 0.72, 0.24],
    ],
    0.05,
    IRON,
    6,
  );
  bx(k, "metal", [0.54, 0.6, 0.26], [0.12, 0.14, 0.12], RUST);
  // The other arm is still on the floor.
  k.beam("metal", [-0.62, 0.06, 0.3], [-0.42, 0.06, -0.16], 0.05, IRON, 6);
  k.beam("metal", [0.12, 1.45, -0.05], [0.12, 1.72, -0.05], 0.05, RUST, 7);
});

// ── for the little ones ──────────────────────────────────────────────
export const cradle = thing("cradle", (k: Kit) => {
  const s = styleOf(k);
  const c = cloth(k, 3);
  const inIt = (y: number, w: number, d: number) => {
    bx(k, "plain", [0, y, 0.06], [w, 0.12, d], c, 0.9);
    bx(
      k,
      "plain",
      [0, y + 0.04, -d * 0.36],
      [w * 0.7, 0.13, d * 0.24],
      BONE,
      0.8,
    );
  };
  if (s.folk === "goblin") {
    // A bucket on a hook. Swings by itself when a train of carts goes by.
    legs(k, 0.95, 1.5);
    fr(k, [0, 1.42, 0], [1, 0.08, 0.1]);
    for (const x of [-0.24, 0.24])
      k.beam("plain", [x, 0.8, 0], [x * 0.3, 1.44, 0], 0.014, ROPE, 4);
    la(
      k,
      "metal",
      [0, 0.34, 0],
      [
        [0.22, 0],
        [0.33, 0.46],
        [0.28, 0.46],
      ],
      RUST,
      11,
    );
    bl(k, "plain", [0, 0.76, 0], 0.26, c, 0.5);
  } else if (s.folk === "gnome") {
    for (const z of [-0.34, 0.34])
      k.hoop("plain", 0, 0.5, z, 0.45, 0.035, s.dark, true, 18, -0.5);
    bx(k, "plain", [0, 0.2, 0], [0.56, 0.36, 0.96], s.wood, 1.14);
    k.at(0, 0.62, -0.46, 0, () => k.gear("gold", 0.24, 0.03, 10, BRASS, 5));
    inIt(0.5, 0.54, 0.86);
  } else if (s.folk === "troll") {
    la(
      k,
      "plain",
      [0, 0, 0],
      [
        [0.36, 0],
        [0.56, 0.34],
        [0.46, 0.4],
        [0.38, 0.26],
      ],
      s.wood,
      9,
    );
    bl(k, "plain", [0, 0.32, 0], 0.44, "#7c6650", 0.45);
    bl(k, "plain", [0.06, 0.42, 0.05], 0.3, c, 0.4);
  } else {
    // Somebody's grandfather's shield, the hollow side up.
    la(
      k,
      "metal",
      [0, 0.16, 0],
      [
        [0.1, 0],
        [0.5, 0.2],
        [0.56, 0.34],
        [0.48, 0.32],
      ],
      s.iron,
      14,
    );
    k.hoop("gold", 0, 0.5, 0, 0.54, 0.03, BRASS, false, 18);
    for (const x of [-0.3, 0.3])
      k.beam("plain", [x, 0.03, -0.45], [x, 0.03, 0.45], 0.04, s.trim, 6);
    bx(k, "metal", [0, 0, 0], [0.5, 0.2, 0.2], IRON);
    inIt(0.4, 0.62, 0.62);
  }
});
/** An engine and three carts, all made of cogs that were left over. */
export const cogTrain = thing("cog train", (k: Kit) => {
  for (let i = 0; i < 4; i++) {
    const x = -0.52 + i * 0.36;
    const c = cloth(k, i * 3);
    bx(k, "plain", [x, 0.1, 0], [0.28, i ? 0.12 : 0.2, 0.2], c);
    if (!i) dr(k, "gold", [x + 0.04, 0.3, 0], 0.045, 0.13, BRASS, 7);
    else g.gem(k, x, 0.2, 0, k.seed + i);
    for (const z of [-0.12, 0.12])
      for (const q of [-0.07, 0.07])
        k.at(x + q, 0.09, z, 0, () =>
          k.gear("metal", 0.085, 0.02, 7, BRASS, 3),
        );
  }
  k.beam("plain", [-0.7, 0.14, 0], [-0.95, 0.03, 0.25], 0.012, ROPE, 4);
});
/** Cogs on a peg, the big ones below, when somebody has been tidy. */
export const cogTower = thing("cog tower", (k: Kit) => {
  dr(k, "plain", [0, 0, 0], 0.09, 0.8, styleOf(k).dark, 7);
  for (let i = 0; i < 5; i++)
    flat(
      k,
      [0, 0.02 + i * 0.13, 0],
      0.32 - i * 0.045,
      0.1,
      9 - i,
      cloth(k, i * 2.3),
    );
  bl(k, "plain", [0, 0.82, 0], 0.1, cloth(k, 40));
  g.cog(k, 0.42, 0, 0.12, k.seed);
});
/** To ride on. It bites a little at the front, where the spring comes out. */
export const beetle = thing("rocking beetle", (k: Kit) => {
  const c = cloth(k, 6);
  for (const x of [-0.2, 0.2])
    k.tube(
      "plain",
      [-1, -0.5, 0, 0.5, 1].map((t): V3 => [x, 0.05 + t * t * 0.14, t * 0.56]),
      0.04,
      styleOf(k).dark,
      6,
    );
  for (const x of [-0.18, 0.18])
    for (const z of [-0.24, 0.05, 0.3])
      k.beam("plain", [x, 0.08, z], [x * 0.8, 0.36, z], 0.03, "#372a26", 5);
  bl(k, "metal", [0, 0.46, -0.04], 0.33, c, 0.66, 12);
  bl(k, "plain", [0, 0.48, 0.34], 0.17, shade(c, 0.6));
  for (const x of [-1, 1]) {
    bl(k, "plain", [x * 0.09, 0.55, 0.46], 0.04, "#f0e6cc");
    k.tube(
      "plain",
      [
        [x * 0.06, 0.62, 0.38],
        [x * 0.2, 0.84, 0.42],
        [x * 0.3, 0.8, 0.52],
      ],
      0.02,
      "#372a26",
      5,
    );
  }
});
export const chute = thing("little slide", (k: Kit) => {
  const s = styleOf(k);
  const c = cloth(k, 8);
  for (const x of [-0.26, 0.26]) {
    fr(k, [x, 0, -0.5], [0.08, 1.35, 0.08]);
    k.beam("plain", [x, 1.02, -0.42], [x, 0.1, 0.78], 0.045, shade(c, 0.8), 5);
  }
  fr(k, [0, 0.92, -0.5], [0.56, 0.07, 0.3]);
  k.quad(
    s.folk === "troll" ? "plain" : "metal",
    [
      [-0.24, 0.06, 0.8],
      [0.24, 0.06, 0.8],
      [0.24, 0.96, -0.38],
      [-0.24, 0.96, -0.38],
    ],
    s.folk === "troll" ? s.wood : c,
  );
  for (let i = 0; i < 4; i++)
    k.beam(
      "plain",
      [-0.26, 0.2 + i * 0.22, -0.56],
      [0.26, 0.2 + i * 0.22, -0.56],
      0.025,
      s.wood,
      5,
    );
});
/** Turns over a cradle. */
export const mobile = thing("mobile of cogs", (k: Kit) => {
  k.beam("metal", [0, 2.55, 0], [0, 2.95, 0], 0.015, IRON, 4);
  for (const a of [0.3, 1.87]) {
    const [x, z] = [Math.sin(a) * 0.46, Math.cos(a) * 0.46];
    k.beam("gold", [-x, 2.55, -z], [x, 2.55, z], 0.015, BRASS, 4);
    for (const s of [-1, 1]) {
      const y = 2.02 + dice(k.seed + a * 5 + s) * 0.25;
      k.beam("plain", [x * s, y, z * s], [x * s, 2.55, z * s], 0.008, ROPE, 3);
      k.at(x * s, y, z * s, a, () =>
        k.gear("plain", 0.13, 0.03, 8, cloth(k, a * 9 + s * 4), 3),
      );
    }
  }
});

// ── plans, sums and papers ───────────────────────────────────────────
const drawing = (k: Kit, w: number, h: number, n: number) => {
  // Lies in its own plane, x across and y up, a hair before z = 0.
  const f = folkOf(k);
  const [c, ink] =
    f === "goblin"
      ? [ROPE, "#4b463c"]
      : f === "troll"
        ? ["#4a4648", BONE]
        : f === "orc"
          ? ["#c9b28a", "#8a2a1e"]
          : ["#2f4a68", "#d8e8f0"];
  bx(k, "plain", [0, 0, 0], [w, h, 0.012], c);
  const r = Math.min(w, h) * 0.27;
  const x = (dice(n) - 0.5) * w * 0.3;
  k.hoop("plain", x, h * 0.55, 0.012, r, 0.009, ink, true, 16);
  k.hoop("plain", x, h * 0.55, 0.012, r * 0.35, 0.009, ink, true, 10);
  for (const t of [0.14, 0.24])
    k.beam(
      "plain",
      [-w * 0.4, h * t, 0.014],
      [w * (dice(n + t) * 0.35 + 0.05), h * t, 0.014],
      0.007,
      ink,
      3,
    );
  k.beam(
    "plain",
    [x, h * 0.55, 0.014],
    [w * 0.42, h * 0.88, 0.014],
    0.007,
    ink,
    3,
  );
};
/** The big table: a plan as wide as itself, held down by whatever was at hand. */
export const planTable = thing("plan table", (k: Kit, w: number = 1.9) => {
  const s = styleOf(k);
  g.table(k, w, 1.15, 0.86);
  k.at(0, 0.87, 0.46, 0, () => {
    // The same drawing, laid down.
    const c = {
      goblin: ROPE,
      gnome: "#2f4a68",
      troll: "#4a4648",
      orc: "#c9b28a",
    }[s.folk];
    const ink = {
      goblin: "#4b463c",
      gnome: "#d8e8f0",
      troll: BONE,
      orc: "#8a2a1e",
    }[s.folk];
    bx(k, "plain", [0, 0, -0.46], [w * 0.8, 0.012, 0.86], c);
    for (const [x, r] of [
      [-0.2, 0.3],
      [-0.2, 0.12],
      [0.16, 0.17],
    ])
      k.hoop("plain", x * w, 0.018, -0.46, r, 0.009, ink, false, 18);
    k.beam(
      "plain",
      [-0.2 * w, 0.02, -0.46],
      [w * 0.3, 0.02, -0.3],
      0.008,
      ink,
      3,
    );
    for (let i = 0; i < 3; i++)
      k.beam(
        "plain",
        [w * 0.28, 0.02, -0.75 + i * 0.09],
        [w * 0.37, 0.02, -0.75 + i * 0.09],
        0.007,
        ink,
        3,
      );
  });
  g.cog(k, -w * 0.36, 0.87, 0.3, k.seed);
  g.lampling(k, w * 0.4, 0.87, -0.4, k.seed + 1);
  g.scroll(k, -w * 0.3, 0.88, -0.38, k.seed + 2);
  g.mug(k, w * 0.38, 0.87, 0.3);
});
/** Plans hung up to dry, or to argue about. */
export const planLine = thing("hanging plans", (k: Kit, w: number = 2) => {
  legs(k, w, 2.05);
  k.beam(
    "plain",
    [-w / 2 + 0.05, 1.96, 0],
    [w / 2 - 0.05, 1.96, 0],
    0.02,
    ROPE,
    4,
  );
  const n = Math.max(2, Math.floor(w / 0.72));
  for (let i = 0; i < n; i++) {
    const h = 0.8 + dice(k.seed + i) * 0.4;
    k.at(-w / 2 + ((i + 0.5) * w) / n, 1.95 - h, 0.02, 0, () =>
      drawing(k, 0.58, h, k.seed + i * 3),
    );
  }
});
/** What it will look like, if it gets built. */
export const model = thing("model", (k: Kit, n: number = 1) => {
  g.round(k, 0.55, 0.74);
  k.at(0, 0.74, 0, 0.3, () => {
    dr(k, "plain", [0, 0, 0], 0.44, 0.06, "#6f625e", 12);
    if (Math.floor(n) % 2) {
      // A bucket wheel on its gantry.
      for (const x of [-0.18, 0.18])
        k.beam("gold", [x, 0.05, 0], [0, 0.5, 0], 0.02, BRASS, 4);
      k.at(0, 0.5, 0.05, 0, () => k.gear("metal", 0.32, 0.03, 12, COPPER, 6));
    } else {
      // A tower with a crane, and a drop of lava in it.
      dr(k, "plain", [-0.08, 0.05, 0], 0.15, 0.5, "#96543f", 8, 0.7);
      k.beam("gold", [-0.08, 0.6, 0], [0.32, 0.68, 0], 0.02, BRASS, 4);
      k.beam("plain", [0.3, 0.3, 0], [0.3, 0.66, 0], 0.008, ROPE, 3);
      bl(k, "glow", [0.3, 0.26, 0], 0.06, LAVA);
    }
  });
});
export const abacus = thing("abacus", (k: Kit, w: number = 1.1) => {
  const h = 1.5;
  legs(k, w, h);
  fr(k, [0, h - 0.06, 0], [w, 0.09, 0.11]);
  fr(k, [0, 0.42, 0], [w, 0.09, 0.11]);
  for (let i = 0; i < 4; i++) {
    const y = 0.66 + i * 0.22;
    k.beam("metal", [-w / 2, y, 0], [w / 2, y, 0], 0.012, IRON, 4);
    const from = Math.round(dice(k.seed + i) * 4);
    for (let j = 0; j < 6; j++)
      bl(
        k,
        "plain",
        [-w * 0.38 + (j + (j >= from ? 1.6 : 0)) * w * 0.1, y, 0],
        0.055,
        cloth(k, i * 2.7),
        1.3,
        7,
      );
  }
});
/** So high that whoever comes in has to look up at whoever counts. */
export const highDesk = thing("counting desk", (k: Kit) => {
  const s = styleOf(k);
  if (s.folk === "gnome") {
    bx(k, "plain", [0, 0, 0], [1.3, 1.1, 0.6], s.wood);
    for (const x of [-0.42, 0, 0.42])
      for (const y of [0.1, 0.42, 0.74]) {
        bx(k, "plain", [x, y, 0.31], [0.36, 0.26, 0.03], shade(s.wood, 1.3));
        bl(k, "gold", [x, y + 0.13, 0.34], 0.025, BRASS);
      }
  } else {
    for (const x of [-0.52, 0.52])
      for (const z of [-0.2, 0.2])
        fr(k, [x, 0, z], [thick(k) + 0.02, 1.1, thick(k)]);
    fr(k, [0, 0.24, 0], [1.1, 0.07, 0.07]);
    bx(k, "plain", [0, 0.86, 0], [1.16, 0.24, 0.55], s.wood);
  }
  bx(k, "plain", [0, 1.1, 0], [1.44, 0.07, 0.72], s.dark);
  bx(k, "plain", [-0.1, 1.17, 0.04], [0.52, 0.05, 0.36], PAPER);
  bx(k, "plain", [-0.1, 1.17, 0.04], [0.02, 0.06, 0.37], "#8a2a1e");
  for (let i = 0; i < 4; i++)
    dr(
      k,
      "gold",
      [0.36 + (i % 2) * 0.16, 1.17, -0.1 + (i > 1 ? 0.18 : 0)],
      0.055,
      0.05 + dice(k.seed + i) * 0.16,
      i % 2 ? BRASS : COPPER,
      9,
    );
  g.lampling(k, -0.56, 1.17, -0.16, k.seed);
});
/** Goblins look at the side with the coins, gnomes at the needle. */
export const scales = thing("money scales", (k: Kit) => {
  const s = styleOf(k);
  fr(k, [0, 0, 0], [0.6, 0.62, 0.5], 0.85);
  dr(k, "gold", [0, 0.62, 0], 0.16, 0.04, BRASS, 12);
  dr(k, "gold", [0, 0.62, 0], 0.03, 0.82, BRASS, 7);
  const tilt = 0.12;
  k.beam(
    "gold",
    [-0.46, 1.4 + tilt, 0],
    [0.46, 1.4 - tilt, 0],
    0.025,
    BRASS,
    5,
  );
  for (const x of [-1, 1]) {
    const y = 1.4 - x * tilt;
    for (const z of [-0.12, 0.12])
      k.beam(
        "metal",
        [x * 0.46, y, 0],
        [x * 0.46 + z, y - 0.5, z],
        0.008,
        IRON,
        3,
      );
    la(
      k,
      "gold",
      [x * 0.46, y - 0.56, 0],
      [
        [0.04, 0],
        [0.17, 0.08],
        [0.14, 0.08],
      ],
      BRASS,
      11,
    );
    if (x > 0)
      bx(k, "metal", [x * 0.46, y - 0.5, 0], [0.14, 0.14, 0.14], s.iron);
    else
      for (const q of [-0.05, 0.05])
        dr(k, "gold", [x * 0.46 + q, y - 0.5, 0], 0.05, 0.09, COPPER, 8);
  }
});
export const lectern = thing("lectern", (k: Kit) => {
  const s = styleOf(k);
  fr(k, [0, 0, 0], [0.5, 0.1, 0.5]);
  if (s.folk === "gnome") dr(k, "gold", [0, 0.1, 0], 0.05, 0.9, BRASS, 8);
  else fr(k, [0, 0.1, 0], [thick(k) + 0.08, 0.9, thick(k) + 0.08]);
  bx(k, "plain", [0, 0.98, 0], [0.62, 0.08, 0.46], s.wood);
  for (const x of [-1, 1]) {
    bx(k, "plain", [x * 0.14, 1.06, 0], [0.27, 0.06, 0.36], PAPER, 0.94);
    for (let i = 0; i < 4; i++)
      bx(
        k,
        "plain",
        [x * 0.14, 1.122, -0.11 + i * 0.07],
        [0.18, 0.004, 0.015],
        "#4b463c",
      );
  }
  bx(k, "plain", [0, 1.05, 0], [0.6, 0.02, 0.4], cloth(k, 2));
});
export const scrollTub = thing("tub of scrolls", (k: Kit, n: number = 1) => {
  const s = styleOf(k);
  la(
    k,
    "plain",
    [0, 0, 0],
    [
      [0.24, 0],
      [0.32, 0.5],
      [0.27, 0.5],
      [0.2, 0.2],
    ],
    s.folk === "troll" ? s.dark : s.wood,
    10,
  );
  k.hoop("metal", 0, 0.42, 0, 0.32, 0.02, IRON, false, 12);
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4;
    const r = i ? 0.15 : 0;
    k.beam(
      "plain",
      [Math.sin(a) * r * 0.7, 0.2, Math.cos(a) * r * 0.7],
      [Math.sin(a) * r * 1.6, 0.8 + dice(n + i) * 0.3, Math.cos(a) * r * 1.6],
      0.05,
      choose([PAPER, "#d8c7a2", "#b89a72"], n + i),
      7,
    );
  }
});
/** Shelves with a ladder that runs along them. */
export const ladderShelf = thing(
  "ladder shelves",
  (k: Kit, w: number = 2.2, ware: Ware = g.scroll, n: number = 1) => {
    const s = styleOf(k);
    k.at(0, 0, -0.16, 0, () => g.shelves(k, w, 2.6, ware, n));
    const x = (dice(n) - 0.5) * (w - 0.8);
    for (const a of [-0.2, 0.2])
      k.beam("plain", [x + a, 0, 0.42], [x + a, 2.5, 0.08], 0.03, s.dark, 5);
    for (let i = 0; i < 8; i++) {
      const y = 0.22 + i * 0.29;
      const z = 0.42 - (y / 2.5) * 0.34;
      k.beam("plain", [x - 0.2, y, z], [x + 0.2, y, z], 0.022, s.wood, 5);
    }
  },
);
export const posted = thing(
  "posted notes",
  (k: Kit, w: number = 1.4, n: number = 1) => {
    const s = styleOf(k);
    legs(k, w, 2);
    bx(k, "plain", [0, 0.9, 0], [w - 0.1, 1.02, 0.06], s.wood);
    for (let i = 0; i < 8; i++)
      bx(
        k,
        "plain",
        [
          ((i % 4) - 1.5) * w * 0.21 + (dice(n + i) - 0.5) * 0.08,
          i > 3 ? 0.98 : 1.44 + dice(n + i * 3) * 0.08,
          0.035 + (i % 2) * 0.006,
        ],
        [0.24, 0.32 + dice(n * 2 + i) * 0.08, 0.01],
        choose([PAPER, "#d8c7a2", ...s.cloth], n + i * 5),
      );
  },
);
/** A board to do sums on, with the sum. */
export const slate = thing("slate", (k: Kit, w: number = 2, n: number = 1) => {
  const s = styleOf(k);
  legs(k, w, 2.05);
  bx(k, "plain", [0, 0.8, 0], [w - 0.12, 1.15, 0.07], "#33393a");
  for (const y of [0.76, 1.94]) fr(k, [0, y, 0], [w, 0.08, 0.13]);
  const f = 0.045;
  for (let r = 0; r < 3; r++)
    for (let i = 0; i < 5; i++) {
      const x = -w * 0.38 + i * w * 0.1;
      const y = 1.12 + r * 0.28;
      if (dice(n + r * 7 + i) > 0.35)
        k.beam("plain", [x, y, f], [x + 0.05, y + 0.14, f], 0.01, BONE, 3);
      if (dice(n * 3 + r * 5 + i) > 0.4)
        k.beam(
          "plain",
          [x, y + 0.1, f],
          [x + 0.09, y + 0.06, f],
          0.01,
          BONE,
          3,
        );
    }
  k.at(w * 0.28, 1.42, f, 0, () => k.gear("plain", 0.25, 0.01, 9, BONE, 5));
  bx(k, "plain", [-w * 0.2, 0.84, 0.08], [0.1, 0.03, 0.04], "#f0e6cc");
  bx(k, "plain", [w * 0.1, 0.84, 0.08], [0.16, 0.07, 0.07], s.cloth[0]);
});
/** A place to sit and one to write, nailed together so that nobody tips over. */
export const pupil = thing("school bench", (k: Kit, n: number = 1) => {
  const s = styleOf(k);
  // The seat is behind the desk: whoever sits there looks to -z, at the board.
  fr(k, [0, 0, 0], [0.12, 0.08, 0.94]);
  if (s.folk === "troll") {
    fr(k, [0, 0, -0.24], [0.6, 0.56, 0.3]);
    fr(k, [0, 0, 0.34], [0.7, 0.36, 0.32]);
  } else {
    for (const x of [-0.36, 0.36]) {
      fr(k, [x, 0, -0.24], [0.07, 0.62, 0.34]);
      fr(k, [x, 0, 0.34], [0.07, 0.36, 0.28]);
    }
  }
  bx(k, "plain", [0, 0.6, -0.24], [0.9, 0.07, 0.46], s.wood);
  bx(k, "plain", [0, 0.36, 0.34], [0.86, 0.06, 0.32], s.wood);
  if (dice(n) > 0.5)
    bx(k, "plain", [0.16, 0.67, -0.2], [0.24, 0.02, 0.18], "#33393a");
  else g.book(k, 0.18, 0.67, -0.26, n);
  if (dice(n + 2) > 0.4) g.cog(k, -0.24, 0.67, -0.28, n);
});

// ── to shut things up in ─────────────────────────────────────────────
export const safe = thing("strongbox", (k: Kit, h: number = 1.15) => {
  const s = styleOf(k);
  const c = { goblin: RUST, gnome: "#3f6a6a", troll: s.dark, orc: s.iron }[
    s.folk
  ];
  const st: Stuff = s.folk === "troll" ? "plain" : "metal";
  bx(k, st, [0, 0.08, 0], [0.92, h, 0.72], c);
  for (const x of [-0.34, 0.34]) fr(k, [x, 0, 0], [0.16, 0.1, 0.6]);
  bx(k, "metal", [0, 0.18, 0.37], [0.74, h - 0.2, 0.05], shade(c, 1.35));
  const y = 0.08 + h * 0.55;
  k.hoop("gold", 0.06, y, 0.44, 0.15, 0.025, BRASS, true, 14);
  for (const a of [0.2, 1.25, 2.3])
    k.beam(
      "gold",
      [0.06 + Math.cos(a) * 0.15, y + Math.sin(a) * 0.15, 0.44],
      [0.06 - Math.cos(a) * 0.15, y - Math.sin(a) * 0.15, 0.44],
      0.015,
      BRASS,
      4,
    );
  for (const b of [0.26, h - 0.12])
    dr(k, "gold", [-0.38, b, 0.4], 0.04, 0.14, BRASS, 7);
  // Goblins don't trust one lock.
  if (s.folk === "goblin")
    for (let i = 0; i < 3; i++) {
      bx(
        k,
        "gold",
        [0.28, 0.26 + i * 0.26, 0.41],
        [0.12, 0.12, 0.06],
        METALS[i],
      );
      k.hoop("metal", 0.28, 0.4 + i * 0.26, 0.41, 0.045, 0.014, IRON, true, 8);
    }
});
/** Little doors, each with a number nobody else may know. */
export const lockBoxes = thing(
  "lock boxes",
  (k: Kit, w: number = 1.8, n: number = 1) => {
    const s = styleOf(k);
    const h = 1.95;
    const c = { goblin: RUST, gnome: s.wood, troll: s.dark, orc: s.iron }[
      s.folk
    ];
    const st: Stuff =
      s.folk === "goblin" || s.folk === "orc" ? "metal" : "plain";
    bx(k, st, [0, 0, -0.05], [w, h, 0.4], shade(c, 0.7));
    const [a, b] = [Math.max(3, Math.round(w / 0.44)), 5];
    for (let i = 0; i < a; i++)
      for (let j = 0; j < b; j++) {
        const [x, y] = [
          -w / 2 + ((i + 0.5) * w) / a,
          0.08 + (j * (h - 0.1)) / b,
        ];
        const open = dice(n + i * 7 + j * 3) > 0.9;
        bx(
          k,
          open ? "plain" : st,
          [x, y, open ? 0.15 : 0.16],
          [w / a - 0.05, h / b - 0.07, 0.03],
          open ? "#1f1a1c" : shade(c, 1 + dice(n + i + j * 5) * 0.5),
        );
        if (!open)
          bl(k, "gold", [x + 0.09, y + 0.16, 0.19], 0.025, BRASS, 1, 6);
        else g.ingot(k, x, y + 0.02, 0.1, n + i);
      }
  },
);
export const coins = thing("coin heap", (k: Kit, r: number = 0.6) => {
  la(
    k,
    "gold",
    [0, 0, 0],
    [
      [r, 0],
      [r * 0.7, r * 0.3],
      [r * 0.3, r * 0.58],
      [0, r * 0.66],
    ],
    BRASS,
    12,
  );
  for (let i = 0; i < 26; i++) {
    const q = dice(k.seed + i) * r * 0.95;
    const a = i * 2.4;
    const y = (1 - q / r) * r * 0.62;
    k.at(Math.sin(a) * q, y, Math.cos(a) * q, a, () =>
      dr(k, "gold", [0, 0, 0], 0.075, 0.03, i % 3 ? "#f0c060" : COPPER, 7),
    );
  }
  g.gem(k, r * 0.3, r * 0.36, r * 0.3, k.seed);
  g.gem(k, -r * 0.4, r * 0.26, r * 0.2, k.seed + 1);
});
/** Bars all round it, and the good things in the middle. */
export const cage = thing(
  "cage",
  (k: Kit, w: number = 1.5, ware: Ware = g.ingot) => {
    const s = styleOf(k);
    const [d, h] = [1.1, 1.9];
    fr(k, [0, 0, 0], [w, 0.12, d]);
    bx(k, "metal", [0, h, 0], [w, 0.08, d], IRON);
    const bars = (n: number, at: (t: number) => V3) => {
      for (let i = 0; i <= n; i++) {
        const p = at(i / n - 0.5);
        k.beam("metal", p, [p[0], h, p[2]], 0.022, IRON, 4);
      }
    };
    const [a, b] = [w - 0.08, d - 0.08];
    bars(8, (t) => [t * a, 0.1, b / 2]);
    bars(5, (t) => [-a / 2, 0.1, t * b]);
    bars(5, (t) => [a / 2, 0.1, t * b]);
    bx(k, "plain", [0, 0, -b / 2], [a, h, 0.05], shade(s.dark, 0.8));
    bx(k, "gold", [0.16, 0.92, d / 2], [0.2, 0.24, 0.08], BRASS);
    bx(k, "plain", [0, 0.12, -0.1], [w - 0.4, 0.36, 0.62], s.wood);
    const n = Math.floor((w - 0.5) / 0.32);
    for (let i = 0; i < n; i++)
      for (const z of [-0.26, 0.04])
        ware(k, -w / 2 + 0.36 + i * 0.32, 0.48, z, k.seed + i + z * 9);
  },
);

// ── to get well, and to get clean ────────────────────────────────────
export const screen = thing("folding screen", (k: Kit, w: number = 1.4) => {
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * (w / 3);
    k.at(x, 0, 0, i % 2 ? 0.5 : -0.5, () => {
      fr(k, [0, 0.06, 0], [w / 3 + 0.02, 1.55, 0.05]);
      for (const z of [-0.035, 0.035])
        bx(k, "plain", [0, 0.16, z], [w / 3 - 0.08, 1.35, 0.01], cloth(k, 2));
    });
  }
});
export const drip = thing("drip stand", (k: Kit) => {
  dr(k, "metal", [0, 0, 0], 0.22, 0.05, IRON, 10);
  dr(k, "metal", [0, 0, 0], 0.022, 1.85, "#9aa0a8", 6);
  k.beam("metal", [-0.18, 1.84, 0], [0.18, 1.84, 0], 0.018, "#9aa0a8", 5);
  const c = choose(["#7ac943", "#c84a3a", "#4fa8c9"], k.seed);
  la(
    k,
    "glow",
    [0.16, 1.42, 0],
    [
      [0.02, 0],
      [0.09, 0.08],
      [0.09, 0.3],
      [0, 0.34],
    ],
    shade(c, 0.55),
    9,
  );
  k.tube(
    "plain",
    [
      [0.16, 1.42, 0],
      [0.2, 1, 0.08],
      [0.06, 0.8, 0.2],
    ],
    0.012,
    c,
    5,
  );
});
/** Everything a healer needs, and wheels to be quick. */
export const medCart = thing("remedy cart", (k: Kit) => {
  const s = styleOf(k);
  for (const y of [0.3, 0.78])
    bx(k, "plain", [0, y, 0], [1.05, 0.06, 0.55], s.wood);
  for (const x of [-0.48, 0.48])
    for (const z of [-0.23, 0.23]) {
      fr(k, [x, 0.12, z], [0.05, 0.72, 0.05]);
      k.hoop("metal", x, 0.08, z, 0.06, 0.025, IRON, true, 9);
    }
  for (let i = 0; i < 3; i++)
    g.bottle(k, -0.36 + i * 0.26, 0.84, -0.12, k.seed + i);
  bx(k, "plain", [0.34, 0.84, 0.08], [0.26, 0.1, 0.26], "#f0e6cc");
  g.jar(k, -0.3, 0.36, 0, k.seed);
  g.jar(k, 0, 0.36, 0.05, k.seed + 2);
  la(
    k,
    "metal",
    [-0.1, 0.84, 0.14],
    [
      [0.05, 0],
      [0.13, 0.07],
      [0.1, 0.07],
    ],
    "#9aa0a8",
    9,
  );
  k.beam("metal", [0.52, 0.8, -0.2], [0.52, 0.8, 0.2], 0.02, IRON, 5);
});
/** A can with holes, up high. Pull the chain and think of something else. */
export const washCan = thing("wash can", (k: Kit) => {
  const s = styleOf(k);
  const c = { goblin: RUST, gnome: COPPER, troll: "#87837f", orc: s.iron }[
    s.folk
  ];
  la(
    k,
    "metal",
    [0, 0, 0],
    [
      [0.5, 0],
      [0.56, 0.16],
      [0.5, 0.16],
      [0.48, 0.08],
    ],
    c,
    14,
  );
  dr(k, "water", [0, 0.06, 0], 0.5, 0.04, "#4fb0b8", 14);
  for (const x of [-0.5, 0.5]) fr(k, [x, 0, -0.32], [0.09, 2.2, 0.09]);
  fr(k, [0, 2.14, -0.32], [1.1, 0.09, 0.1]);
  la(
    k,
    "metal",
    [0, 1.96, -0.02],
    [
      [0.2, 0],
      [0.24, 0.06],
      [0.24, 0.5],
      [0.1, 0.58],
      [0, 0.58],
    ],
    c,
    12,
  );
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05;
    k.beam(
      "water",
      [Math.sin(a) * 0.12, 0.1, Math.cos(a) * 0.12 - 0.02],
      [Math.sin(a) * 0.1, 1.96, Math.cos(a) * 0.1 - 0.02],
      0.012,
      "#9fe0e4",
      3,
    );
  }
  k.beam("metal", [0.34, 1.3, -0.24], [0.34, 2.16, -0.24], 0.012, IRON, 4);
  bl(k, "plain", [0.34, 1.28, -0.24], 0.05, cloth(k));
});
/** Two rollers and a crank. Keep your ears back. */
export const mangle = thing("mangle", (k: Kit) => {
  const s = styleOf(k);
  legs(k, 1, 1.25);
  for (const [i, y] of [0.82, 1.05].entries())
    k.beam("plain", [-0.45, y, 0], [0.45, y, 0], 0.1, i ? BONE : "#c9b99a", 10);
  k.at(0.56, 0.94, 0, Math.PI / 2, () =>
    k.gear("metal", 0.24, 0.035, 10, s.folk === "gnome" ? BRASS : RUST, 4),
  );
  k.quad(
    "plain",
    [
      [-0.3, 0.42, 0.24],
      [0.3, 0.42, 0.24],
      [0.3, 0.93, 0.05],
      [-0.3, 0.93, 0.05],
    ],
    cloth(k, 3),
  );
  la(
    k,
    "plain",
    [0, 0, 0.12],
    [
      [0.24, 0],
      [0.32, 0.36],
      [0.27, 0.36],
      [0, 0.26],
    ],
    s.wood,
    10,
  );
  bl(k, "plain", [0, 0.34, 0.12], 0.22, cloth(k, 3), 0.5);
});
export const towels = thing("towel rail", (k: Kit, w: number = 1.2) => {
  legs(k, w, 1.4);
  for (const y of [0.75, 1.32])
    k.beam(
      "metal",
      [-w / 2 + 0.05, y, 0],
      [w / 2 - 0.05, y, 0],
      0.025,
      COPPER,
      6,
    );
  for (let i = 0; i < 3; i++) {
    const y = i === 1 ? 0.78 : 1.35;
    const h = 0.42 + dice(k.seed + i) * 0.12;
    bx(
      k,
      "plain",
      [(i - 1) * w * 0.29, y - h, 0],
      [w * 0.27, h, 0.1],
      cloth(k, i * 2 + 1),
    );
  }
});

// ── to dry things ────────────────────────────────────────────────────
/** Trays over trays. What lies on them is up to the house. */
export const trays = thing(
  "drying trays",
  (k: Kit, w: number = 1.7, ware: Ware = g.cap, n: number = 1) => {
    const s = styleOf(k);
    const h = 1.95;
    for (const z of [-0.26, 0.26])
      for (const x of [-1, 1])
        fr(k, [x * (w / 2 - 0.05), 0, z], [0.09, h, 0.08]);
    for (let i = 0; i < 4; i++) {
      const y = 0.3 + i * 0.5;
      bx(k, "plain", [0, y, 0], [w - 0.08, 0.04, 0.6], i % 2 ? ROPE : s.wood);
      bx(k, "plain", [0, y, 0.29], [w - 0.08, 0.1, 0.03], s.dark);
      const m = Math.floor((w - 0.2) / 0.3);
      if (i < 3)
        for (let j = 0; j < m; j++)
          if (dice(n + i * 7 + j) > 0.15)
            ware(
              k,
              -w / 2 + 0.25 + j * 0.3,
              y + 0.04,
              (dice(n + j + i) - 0.5) * 0.24,
              n + i * 5 + j,
            );
    }
  },
);
export const fan = thing("fan", (k: Kit, r: number = 0.62) => {
  const s = styleOf(k);
  const y = r + 0.45;
  fr(k, [0, 0, 0], [r * 1.5, 0.12, 0.62]);
  for (const x of [-1, 1])
    k.beam(
      "metal",
      [x * r * 0.7, 0.1, 0],
      [x * r * 0.62, y - r * 0.72, 0],
      0.05,
      IRON,
      6,
    );
  k.hoop(
    "metal",
    0,
    y,
    0,
    r,
    0.06,
    s.folk === "gnome" ? BRASS : s.iron,
    true,
    24,
  );
  k.hoop(
    "metal",
    0,
    y,
    0.12,
    r * 0.94,
    0.025,
    s.folk === "gnome" ? BRASS : s.iron,
    true,
    24,
  );
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + k.seed;
    const p = (q: number, e: number, z: number): V3 => [
      Math.cos(a + e) * q,
      y + Math.sin(a + e) * q,
      z,
    ];
    k.quad(
      "metal",
      [
        p(0.08, 0, 0.05),
        p(r * 0.9, -0.24, 0.07),
        p(r * 0.9, 0.3, -0.07),
        p(0.1, 0.8, -0.04),
      ],
      i % 2 ? COPPER : shade(COPPER, 0.8),
    );
  }
  bl(k, "gold", [0, y, 0.04], 0.12, BRASS);
});

// ── weapons and what they were used on ───────────────────────────────
export const dummy = thing("practice dummy", (k: Kit) => {
  const s = styleOf(k);
  dr(k, "plain", [0, 0, 0], 0.36, 0.12, s.dark, 9, 0.8);
  dr(k, "plain", [0, 0.1, 0], 0.07, 0.8, s.wood, 7);
  la(
    k,
    "plain",
    [0, 0.62, 0],
    [
      [0.18, 0],
      [0.3, 0.3],
      [0.32, 0.62],
      [0.12, 0.8],
    ],
    "#a08a5a",
    10,
  );
  k.beam("plain", [-0.58, 1.2, 0], [0.58, 1.2, 0], 0.07, "#94805c", 7);
  bl(k, "plain", [0, 1.62, 0], 0.2, "#a08a5a");
  la(
    k,
    "metal",
    [0, 1.68, 0],
    [
      [0.23, 0],
      [0.17, 0.12],
      [0, 0.18],
    ],
    RUST,
    9,
  );
  k.at(0, 1.02, 0.33, 0, () => {
    k.pane("plain", 0, 0, 0, 0.17, "#f0e6cc", 14);
    k.pane("plain", 0, 0, 0.01, 0.1, "#c84a3a", 12);
  });
  g.blade(k, 0.16, 1.24, 0.24, 0);
  k.beam("plain", [0.12, 1.1, 0.25], [0.34, 1.3, 0.62], 0.02, "#5c5348", 4);
});
export const spears = thing("barrel of spears", (k: Kit, n: number = 1) => {
  g.barrel(k);
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + n;
    const p: V3 = [Math.sin(a) * 0.12, 0.6, Math.cos(a) * 0.12];
    const y = 1.7 + dice(n + i) * 0.3;
    const q: V3 = [Math.sin(a) * 0.27, y, Math.cos(a) * 0.27];
    k.beam("plain", p, q, 0.022, "#5c5348", 4);
    la(
      k,
      "metal",
      [q[0], y - 0.03, q[2]],
      [
        [0.02, 0],
        [0.06, 0.09],
        [0, 0.32],
      ],
      "#c9ccd4",
      4,
    );
  }
});
export const shieldRack = thing("shield rack", (k: Kit, w: number = 1.9) => {
  legs(k, w, 1.95);
  for (const y of [0.4, 1.1, 1.85]) fr(k, [0, y, -0.03], [w, 0.08, 0.08]);
  const n = Math.max(2, Math.floor(w / 0.62));
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < n - j; i++) {
      const c = cloth(k, i + j * 4);
      const r = 0.29;
      k.at(
        ((i - (n - j - 1) / 2) * w * 0.92) / n,
        j ? 1.5 : 0.76,
        0.08,
        0,
        () => {
          k.pane("plain", 0, 0, 0, r, c, 14);
          k.hoop("metal", 0, 0, 0, r, 0.035, IRON, true, 14);
          if ((i + j) % 2)
            k.at(0, 0, 0.02, 0, () =>
              k.gear("plain", 0.17, 0.015, 7, "#f0e6cc", 3),
            );
          else
            bx(
              k,
              "plain",
              [0, -r * 0.8, 0.012],
              [0.09, r * 1.6, 0.012],
              "#f0e6cc",
            );
          bl(k, "gold", [0, 0, 0.03], 0.06, BRASS);
        },
      );
    }
});
/** Throws a bolt as long as a gnome across the hole. Not indoors. */
export const bolter = thing("bolt thrower", (k: Kit) => {
  const s = styleOf(k);
  for (const x of [-1, 1])
    k.beam("plain", [x * 0.42, 0, -0.55], [0, 0.72, 0], 0.06, s.dark, 6);
  k.beam("plain", [0, 0, 0.62], [0, 0.72, 0], 0.06, s.dark, 6);
  bx(k, "plain", [0, 0.7, 0], [0.2, 0.16, 1.6], s.wood);
  k.tube(
    "metal",
    [-1, -0.55, 0, 0.55, 1].map(
      (t): V3 => [t * 0.8, 0.84, 0.56 - t * t * 0.34],
    ),
    0.045,
    s.iron,
    6,
  );
  for (const x of [-1, 1])
    k.beam("plain", [x * 0.8, 0.84, 0.22], [0, 0.88, -0.36], 0.012, ROPE, 3);
  k.beam("plain", [0, 0.92, -0.5], [0, 0.92, 0.72], 0.03, "#5c5348", 5);
  bl(k, "metal", [0, 0.92, 0.74], 0.07, "#c9ccd4", 1, 6);
  k.at(0.18, 0.76, -0.62, Math.PI / 2, () =>
    k.gear("metal", 0.17, 0.03, 8, BRASS, 4),
  );
});
/** Something with too many teeth, that lived below the pumps. */
export const beast = thing("great skull", (k: Kit, n: number = 1) => {
  const s = styleOf(k);
  fr(k, [0, 0, 0], [1.5, 0.42, 0.85], 0.92);
  const y = 0.42;
  bl(k, "plain", [0, y + 0.52, -0.1], 0.42, BONE, 0.86, 12);
  bx(k, "plain", [0, y + 0.24, 0.26], [0.5, 0.3, 0.5], BONE, 0.8);
  bx(k, "plain", [0, y, 0.2], [0.56, 0.1, 0.62], shade(BONE, 0.85));
  for (const x of [-1, 1]) {
    bl(k, "plain", [x * 0.18, y + 0.6, 0.24], 0.12, "#241c1a");
    k.tube(
      "plain",
      dice(n) > 0.5
        ? [
            [x * 0.32, y + 0.7, -0.1],
            [x * 0.62, y + 0.82, 0],
            [x * 0.68, y + 1.2, 0.12],
          ]
        : [
            [x * 0.3, y + 0.8, -0.1],
            [x * 0.44, y + 1.15, -0.2],
            [x * 0.24, y + 1.4, -0.14],
          ],
      [0.11, 0.08, 0.015],
      s.folk === "orc" ? "#8a6a4a" : "#b8a888",
      8,
    );
  }
  for (let i = 0; i < 5; i++)
    la(
      k,
      "plain",
      [-0.2 + i * 0.1, y + 0.1, 0.48],
      [
        [0.035, 0],
        [0, 0.17],
      ],
      "#f0e6cc",
      4,
    );
  bx(k, "gold", [0, 0.12, 0.42], [0.4, 0.16, 0.03], BRASS);
});
export const showcase = thing(
  "glass case",
  (k: Kit, ware: Ware = g.gem, n: number = 1) => {
    const s = styleOf(k);
    fr(k, [0, 0, 0], [1.1, 0.72, 0.62], 0.94);
    bx(k, "plain", [0, 0.72, 0], [1.14, 0.06, 0.66], cloth(k, 1));
    for (let i = 0; i < 3; i++)
      ware(k, (i - 1) * 0.32, 0.78, i % 2 ? 0.08 : -0.06, n + i);
    bx(k, "glass", [0, 0.78, 0], [1.08, 0.56, 0.6], "#dff3ff");
    for (const x of [-0.54, 0.54])
      for (const z of [-0.3, 0.3])
        bx(
          k,
          "gold",
          [x, 0.78, z],
          [0.035, 0.58, 0.035],
          s.folk === "gnome" ? BRASS : IRON,
        );
    for (const z of [-0.3, 0.3])
      bx(
        k,
        "gold",
        [0, 1.34, z],
        [1.1, 0.035, 0.035],
        s.folk === "gnome" ? BRASS : IRON,
      );
  },
);
/** A banner on its own pole, for halls without a wall to spare. */
export const standard = thing("standard", (k: Kit, n: number = 1) => {
  const s = styleOf(k);
  const c = cloth(k, n);
  fr(k, [0, 0, 0], [0.5, 0.14, 0.5], 0.7);
  k.beam("plain", [0, 0.1, 0], [0, 2.7, 0], 0.035, s.dark, 6);
  k.beam("plain", [-0.42, 2.45, 0.04], [0.42, 2.45, 0.04], 0.025, s.dark, 5);
  k.quad(
    "plain",
    [
      [-0.37, 1.2, 0.06],
      [0.37, 1.2, 0.06],
      [0.37, 2.45, 0.06],
      [-0.37, 2.45, 0.06],
    ],
    c,
  );
  for (const x of [-0.185, 0.185])
    k.tri(
      "plain",
      [
        [x - 0.185, 1.2, 0.06],
        [x, 0.96, 0.06],
        [x + 0.185, 1.2, 0.06],
      ],
      c,
    );
  k.at(0, 1.88, 0.08, 0, () => k.gear("plain", 0.22, 0.02, 8, "#f0e6cc", 4));
  bl(k, "gold", [0, 2.76, 0], 0.08, BRASS);
});

// ── to grow ──────────────────────────────────────────────────────────
/** Three beds like stairs, so that each gets its share of the damp. */
export const steps = thing(
  "stepped mushroom beds",
  (k: Kit, w: number = 2, n: number = 1) => {
    const s = styleOf(k);
    for (let i = 0; i < 3; i++) {
      const [y, z] = [0.9 - i * 0.32, -0.4 + i * 0.4];
      fr(k, [0, 0, z], [w, y, 0.38]);
      bx(k, "plain", [0, y, z], [w - 0.08, 0.05, 0.3], "#3f3028");
      const m = Math.round(w * 2.6);
      for (let j = 0; j < m; j++)
        g.mushroom(
          k,
          -w / 2 + 0.2 + (j * (w - 0.4)) / (m - 1),
          y + 0.04,
          z + (dice(n + j + i * 9) - 0.5) * 0.1,
          0.2 + dice(n * 3 + j + i * 5) * 0.22,
          n + i,
          (i + j) % 2 === 0,
        );
    }
    bx(
      k,
      "gold",
      [w * 0.3, 0.1, 0.6],
      [0.2, 0.13, 0.02],
      s.folk === "gnome" ? BRASS : ROPE,
    );
  },
);
/** As old as the house. Some say it holds up the roof. */
export const giantCap = thing(
  "giant mushroom",
  (k: Kit, h: number = 2.1, n: number = 1) => {
    la(
      k,
      "plain",
      [0, 0, 0],
      [
        [0.34, 0],
        [0.2, 0.3],
        [0.17, h * 0.6],
        [0.24, h * 0.8],
      ],
      BONE,
      11,
    );
    const c = choose(["#7fd8ff", "#8affb0", "#c99aff"], n);
    la(
      k,
      "glow",
      [0, h * 0.7, 0],
      [
        [0.25, 0.1],
        [0.84, 0],
        [0.76, h * 0.12],
        [0.44, h * 0.24],
        [0, h * 0.3],
      ],
      shade(c, 0.42),
      16,
    );
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05 + n;
      bl(
        k,
        "glow",
        [Math.sin(a) * 0.52, h * 0.7 + h * 0.2, Math.cos(a) * 0.52],
        0.09,
        shade(c, 0.75),
        0.5,
        8,
      );
    }
    g.mushroom(k, 0.4, 0, 0.26, 0.42, n + 2, true);
    g.mushroom(k, -0.36, 0, 0.32, 0.3, n + 3);
  },
);
export const logs = thing(
  "mushroom logs",
  (k: Kit, w: number = 1.6, n: number = 1) => {
    legs(k, w, 1.1, -0.2);
    fr(k, [0, 1.02, -0.2], [w, 0.08, 0.1]);
    const m = Math.round(w / 0.36);
    for (let i = 0; i < m; i++) {
      const x = -w / 2 + ((i + 0.5) * w) / m;
      k.beam(
        "plain",
        [x, 0.04, 0.32],
        [x + 0.03, 1.4, -0.32],
        0.11,
        choose(["#5c5348", "#5c4a3a", "#74563c"], n + i),
        8,
      );
      for (let j = 0; j < 3; j++) {
        const t = 0.25 + j * 0.27;
        g.mushroom(
          k,
          x + (j % 2 ? 0.07 : -0.06),
          0.04 + 1.3 * t,
          0.42 - t * 0.62,
          0.2,
          n + i + j,
          (i + j) % 3 === 0,
        );
      }
    }
  },
);
/** Rain, for those below who have never seen any. */
export const drizzle = thing("drizzle pipe", (k: Kit, w: number = 2) => {
  k.beam("metal", [-w / 2, 2.5, 0], [w / 2, 2.5, 0], 0.05, VERDIGRIS, 7);
  const n = Math.max(2, Math.round(w / 0.7));
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + ((i + 0.5) * w) / n;
    la(
      k,
      "metal",
      [x, 2.28, 0],
      [
        [0.13, 0],
        [0.04, 0.12],
        [0.03, 0.2],
      ],
      COPPER,
      9,
    );
    for (const q of [-0.06, 0.05])
      k.beam(
        "water",
        [x + q * 2, 1.85, q],
        [x + q, 2.28, q],
        0.008,
        "#9fe0e4",
        3,
      );
  }
  for (const x of [-0.35, 0.35])
    k.beam("metal", [x * w, 2.5, 0], [x * w, 2.95, 0], 0.018, IRON, 4);
});

// ── to make a noise ──────────────────────────────────────────────────
export const greatDrum = thing("great drum", (k: Kit, r: number = 0.72) => {
  const s = styleOf(k);
  const y = r + 0.24;
  for (const x of [-1, 1]) {
    k.beam(
      "plain",
      [x * r, 0, -0.34],
      [x * r * 0.5, y * 0.6, 0],
      0.07,
      s.dark,
      6,
    );
    k.beam(
      "plain",
      [x * r, 0, 0.34],
      [x * r * 0.5, y * 0.6, 0],
      0.07,
      s.dark,
      6,
    );
  }
  const c = cloth(k, 1);
  k.tube(
    "plain",
    [
      [0, y, -0.4],
      [0, y, 0],
      [0, y, 0.4],
    ],
    [r * 0.9, r, r * 0.9],
    c,
    18,
  );
  for (const z of [-1, 1]) {
    k.pane("plain", 0, y, z * 0.405, r * 0.88, "#e8d9b0", 20);
    k.hoop("gold", 0, y, z * 0.4, r * 0.9, 0.035, BRASS, true, 20);
  }
  k.at(0, y, 0.415, 0, () =>
    k.gear("plain", r * 0.5, 0.012, 9, shade(c, 0.7), 5),
  );
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    k.beam(
      "plain",
      [Math.cos(a) * r * 0.93, y + Math.sin(a) * r * 0.93, -0.38],
      [Math.cos(a + 0.35) * r * 0.93, y + Math.sin(a + 0.35) * r * 0.93, 0.38],
      0.016,
      ROPE,
      3,
    );
  }
});
/** Runs on what the boiler has left over. Has two notes: loud, and the other one. */
export const organ = thing("steam organ", (k: Kit, w: number = 1.8) => {
  const s = styleOf(k);
  fr(k, [0, 0, -0.1], [w, 0.8, 0.6]);
  bx(k, "plain", [0, 0.8, 0.12], [w, 0.1, 0.5], s.wood);
  for (let i = 0; i < 9; i++)
    bx(
      k,
      "plain",
      [(i - 4) * w * 0.085, 0.9, 0.22],
      [w * 0.07, 0.04, 0.24],
      i % 3 === 1 ? "#372a26" : "#f0e6cc",
    );
  const n = Math.round(w / 0.24);
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * 2 - 1;
    const x = t * (w / 2 - 0.12);
    const h =
      s.folk === "goblin"
        ? 0.8 + dice(k.seed + i) * 1.1
        : s.folk === "gnome"
          ? 1.85 - Math.abs(t) * 0.8
          : 0.9 + Math.abs(t) * 0.9;
    dr(
      k,
      "metal",
      [x, 0.8, -0.24],
      0.09,
      h,
      METALS[s.folk === "gnome" ? i % 2 : i % 5],
      9,
    );
    la(
      k,
      "metal",
      [x, 0.8 + h, -0.24],
      [
        [0.09, 0],
        [0.12, 0.1],
        [0.08, 0.08],
      ],
      BRASS,
      9,
    );
    bx(k, "plain", [x, 1.02, -0.14], [0.08, 0.05, 0.03], "#1f1a1c");
  }
});
export const horn = thing("great horn", (k: Kit) => {
  const s = styleOf(k);
  for (const [x, h] of [
    [-0.62, 0.95],
    [0.5, 0.55],
  ] as const) {
    fr(k, [x, 0, 0], [0.3, 0.08, 0.4]);
    k.beam(hard(k)[0], [x, 0, 0], [x, h, 0], 0.045, hard(k)[1], 6);
  }
  k.tube(
    "gold",
    [
      [-0.95, 1.14, 0],
      [-0.4, 1, 0],
      [0.2, 0.74, 0],
      [0.62, 0.74, 0],
      [0.92, 1.06, 0],
    ],
    [0.03, 0.06, 0.11, 0.17, 0.34],
    s.folk === "troll" || s.folk === "orc" ? "#b8a888" : BRASS,
    12,
  );
  for (const x of [-0.4, 0.2])
    k.at(x, x < 0 ? 1 : 0.74, 0, Math.PI / 2, () =>
      k.hoop("metal", 0, 0, 0, x < 0 ? 0.075 : 0.125, 0.02, IRON, true, 10),
    );
});

// ── to keep watch ────────────────────────────────────────────────────
/** The whole city on one table, with a hole in the middle and a drop of lava in the hole. */
export const mapTable = thing("map table", (k: Kit, r: number = 0.85) => {
  g.round(k, r, 0.82);
  k.at(0, 0.82, 0, 0.4, () => {
    la(
      k,
      "plain",
      [0, 0, 0],
      [
        [r * 0.86, 0],
        [r * 0.78, 0.09],
        [r * 0.3, 0.05],
        [r * 0.24, 0],
      ],
      "#6f625e",
      18,
    );
    dr(k, "glow", [0, 0, 0], r * 0.2, 0.03, LAVA, 12);
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4;
      const q = r * (0.36 + dice(i + k.seed) * 0.36);
      bx(
        k,
        "plain",
        [Math.sin(a) * q, 0.06, Math.cos(a) * q],
        [0.07, 0.06 + dice(i) * 0.12, 0.07],
        cloth(k, i),
      );
    }
    for (let i = 0; i < 3; i++) {
      const a = i * 2 + k.seed;
      const [x, z] = [Math.sin(a) * r * 0.6, Math.cos(a) * r * 0.6];
      k.beam("metal", [x, 0.06, z], [x, 0.4, z], 0.01, IRON, 3);
      k.tri(
        "plain",
        [
          [x, 0.4, z],
          [x, 0.28, z],
          [x + 0.14, 0.34, z],
        ],
        "#c84a3a",
      );
    }
  });
});
/** One for each floor. Whoever shouts loudest gets the answer. */
export const tubes = thing("speaking tubes", (k: Kit, w: number = 1.2) => {
  legs(k, w, 1.7, -0.12);
  fr(k, [0, 1, -0.12], [w, 0.1, 0.1]);
  const n = Math.round(w / 0.27);
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 0.27;
    const y = 1.16 + (i % 2) * 0.2;
    const c = METALS[i % 3];
    k.tube(
      "gold",
      [
        [x, 0, -0.04],
        [x, y - 0.12, -0.04],
        [x, y, 0.02],
        [x, y + 0.03, 0.2],
      ],
      [0.045, 0.045, 0.05, 0.12],
      c,
      9,
    );
    k.at(x, y + 0.03, 0.205, 0, () =>
      k.pane("plain", 0, 0, 0, 0.1, "#241c1a", 10),
    );
  }
});
export const signal = thing("signal lamp", (k: Kit) => {
  const s = styleOf(k);
  fr(k, [0, 0, 0], [0.7, 0.1, 0.7], 0.8);
  dr(k, "metal", [0, 0.08, 0], 0.07, 0.85, IRON, 8);
  for (const x of [-0.38, 0.38])
    bx(k, "metal", [x, 0.92, 0], [0.05, 0.42, 0.1], IRON);
  bx(k, "metal", [0, 0.88, 0], [0.8, 0.06, 0.1], IRON);
  k.tube(
    "metal",
    [
      [0, 1.28, -0.3],
      [0, 1.28, 0.3],
    ],
    0.32,
    s.folk === "gnome" ? COPPER : s.iron,
    14,
  );
  k.pane("glow", 0, 1.28, 0.31, 0.27, s.lamp, 18);
  k.hoop("gold", 0, 1.28, 0.31, 0.31, 0.03, BRASS, true, 18);
  for (let i = 0; i < 4; i++)
    bx(k, "metal", [0, 1.09 + i * 0.12, 0.34], [0.5, 0.03, 0.02], IRON);
});
export const flags = thing("signal flags", (k: Kit, n: number = 1) => {
  fr(k, [0, 0, 0], [0.55, 0.12, 0.55], 0.75);
  k.beam("plain", [0, 0.1, 0], [0, 2.75, 0], 0.035, styleOf(k).dark, 6);
  for (let i = 0; i < 4; i++) {
    const y = 2.4 - i * 0.42;
    const c = cloth(k, n + i * 2.1);
    k.quad(
      "plain",
      [
        [0.04, y - 0.32, 0],
        [0.5, y - 0.36, 0.05],
        [0.5, y - 0.04, 0.05],
        [0.04, y, 0],
      ],
      c,
    );
    if (i % 2)
      k.quad(
        "plain",
        [
          [0.18, y - 0.3, 0.03],
          [0.34, y - 0.32, 0.045],
          [0.34, y - 0.06, 0.045],
          [0.18, y - 0.04, 0.03],
        ],
        "#f0e6cc",
      );
  }
});

// ── to sit about ─────────────────────────────────────────────────────
/** A window with its own bench, and what is outside: dark, and red below. */
export const windowSeat = thing("window seat", (k: Kit, w: number = 2.2) => {
  const s = styleOf(k);
  const c = cloth(k, 1);
  bx(
    k,
    "plain",
    [0, 0, 0.1],
    [w, 0.42, 0.7],
    s.folk === "orc" ? s.dark : s.wood,
  );
  bx(k, "plain", [0, 0.42, 0.12], [w - 0.1, 0.11, 0.62], c, 0.97);
  for (const x of [-1, 1])
    k.at(x * (w / 2 - 0.3), 0.52, -0.02, x * -0.4, () =>
      bx(k, "plain", [0, 0, 0], [0.4, 0.36, 0.14], cloth(k, 3 + x), 0.85),
    );
  fr(k, [0, 0, -0.32], [w + 0.1, 0.7, 0.12]);
  const [y0, y1] = [0.7, 2.15];
  const h = y1 - y0;
  bx(k, "plain", [0, y0 + h * 0.3, -0.34], [w, h * 0.7, 0.03], "#2a2430");
  bx(k, "plain", [0, y0, -0.34], [w, h * 0.3, 0.035], "#8a3a1e");
  bx(k, "glow", [0, y0 + 0.04, -0.33], [w * 0.8, h * 0.1, 0.04], "#c84a1a");
  for (let i = 0; i < 9; i++)
    bx(
      k,
      "glow",
      [
        (dice(k.seed + i) - 0.5) * w * 0.9,
        y0 + h * (0.3 + dice(k.seed * 3 + i) * 0.5),
        -0.31,
      ],
      [0.05, 0.07, 0.02],
      i % 2 ? "#ffcf8a" : "#8fd8ff",
    );
  const n = Math.max(2, Math.round(w / 0.7));
  for (let i = 0; i <= n; i++)
    fr(k, [-w / 2 + (i * w) / n, y0, -0.29], [i % n ? 0.05 : 0.12, h, 0.07]);
  fr(k, [0, y1, -0.3], [w + 0.14, 0.12, 0.14]);
  if (s.folk === "gnome")
    for (const x of [-1, 1])
      k.at(x * w * 0.25, y1 - 0.1, -0.24, 0, () =>
        k.hoop("gold", 0, -0.3, 0, 0.26, 0.02, BRASS, true, 16),
      );
  else fr(k, [0, y0 + h * 0.5, -0.29], [w, 0.05, 0.06]);
});
/** Soft things on the floor, for people without knees worth mentioning. */
export const cushions = thing("cushions", (k: Kit, r: number = 0.6) => {
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26 + k.seed;
    const q = i ? r * 0.56 : 0;
    k.at(Math.sin(a) * q, i ? 0 : 0.13, Math.cos(a) * q, a, () =>
      bx(
        k,
        "plain",
        [0, 0, 0],
        [r * 0.74, 0.17, r * 0.66],
        cloth(k, i * 3),
        0.8,
      ),
    );
  }
});
/** A game with cogs. The one with the last cog that still turns has won. */
export const game = thing("game table", (k: Kit) => {
  g.round(k, 0.5, 0.62);
  k.at(0, 0.62, 0, 0.5, () => {
    bx(k, "plain", [0, 0, 0], [0.56, 0.04, 0.56], "#372a26");
    for (let i = 0; i < 16; i++)
      if ((i + Math.floor(i / 4)) % 2)
        bx(
          k,
          "plain",
          [-0.195 + (i % 4) * 0.13, 0.035, -0.195 + Math.floor(i / 4) * 0.13],
          [0.125, 0.01, 0.125],
          BONE,
        );
    for (let i = 0; i < 5; i++)
      dr(
        k,
        i % 2 ? "gold" : "metal",
        [-0.195 + ((i * 3) % 4) * 0.13, 0.045, -0.195 + (i % 4) * 0.13],
        0.04,
        0.09,
        i % 2 ? BRASS : RUST,
        7,
      );
  });
});
/** Coats, helmets and one glove. The other has been missing since the big quake. */
export const pegs = thing("coat pegs", (k: Kit, w: number = 1.7) => {
  const s = styleOf(k);
  legs(k, w, 1.95);
  fr(k, [0, 1.62, 0], [w, 0.12, 0.08]);
  bx(k, "plain", [0, 1.95, 0], [w + 0.08, 0.06, 0.36], s.wood);
  bx(k, "plain", [0, 0.3, 0.02], [w - 0.1, 0.05, 0.38], s.wood);
  const n = Math.floor(w / 0.42);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + ((i + 0.5) * w) / n;
    if (dice(k.seed + i) > 0.25) {
      const h = 0.75 + dice(k.seed + i * 3) * 0.3;
      bx(
        k,
        "plain",
        [x, 1.66 - h, 0.12],
        [0.34, h, 0.14],
        cloth(k, i * 2.3),
        0.5,
      );
    } else k.beam("metal", [x, 1.66, 0.04], [x, 1.7, 0.18], 0.02, IRON, 4);
    if (dice(k.seed + i * 7) > 0.3) {
      la(
        k,
        "metal",
        [x, 2.01, 0],
        [
          [0.2, 0],
          [0.16, 0.03],
          [0.14, 0.15],
          [0, 0.2],
        ],
        METALS[(i + Math.floor(k.seed)) % 5],
        10,
      );
      if (i % 2) bl(k, "glow", [x, 2.1, 0.15], 0.05, s.lamp, 1, 7);
    }
    if (i % 2 === 0) g.boot(k, x, 0.35, 0, k.seed + i);
  }
});
/** Umbrellas for ash. Everybody has one and nobody has their own. */
export const brollies = thing("ash umbrellas", (k: Kit, n: number = 1) => {
  la(
    k,
    "metal",
    [0, 0, 0],
    [
      [0.24, 0],
      [0.28, 0.5],
      [0.23, 0.5],
      [0.2, 0.1],
    ],
    styleOf(k).folk === "gnome" ? BRASS : RUST,
    10,
  );
  for (let i = 0; i < 4; i++) {
    const a = i * 1.6 + n;
    const [x, z] = [Math.sin(a), Math.cos(a)];
    k.tube(
      "plain",
      [
        [x * 0.06, 0.12, z * 0.06],
        [x * 0.14, 0.7, z * 0.14],
        [x * 0.17, 0.92, z * 0.17],
      ],
      [0.02, 0.075, 0.025],
      cloth(k, i * 2),
      7,
    );
    k.beam(
      "plain",
      [x * 0.17, 0.92, z * 0.17],
      [x * 0.2, 1.12, z * 0.2],
      0.018,
      "#372a26",
      4,
    );
  }
});

// ── to eat, drink and store ──────────────────────────────────────────
/** Hangs from the ceiling over whatever is below: hams, sausages and things in nets. */
export const hams = thing(
  "hook rail",
  (k: Kit, w: number = 1.6, n: number = 1) => {
    k.beam("metal", [-w / 2, 2.62, 0], [w / 2, 2.62, 0], 0.035, IRON, 6);
    for (const x of [-0.38, 0.38])
      k.beam("metal", [x * w, 2.62, 0], [x * w, 2.95, 0], 0.018, IRON, 4);
    const m = Math.floor(w / 0.32);
    for (let i = 0; i < m; i++) {
      const x = -w / 2 + ((i + 0.5) * w) / m;
      k.beam("metal", [x, 2.44, 0], [x, 2.62, 0], 0.014, IRON, 4);
      const what = Math.floor(dice(n + i * 3) * 3);
      if (what === 0)
        la(
          k,
          "plain",
          [x, 1.9, 0],
          [
            [0.05, 0],
            [0.15, 0.16],
            [0.1, 0.38],
            [0.03, 0.54],
          ],
          choose(["#8a4630", "#a3623c", "#74463e"], n + i),
          9,
        );
      else if (what === 1)
        k.tube(
          "plain",
          Array.from(
            { length: 9 },
            (_, j): V3 => [
              x + Math.sin((j / 8) * Math.PI) * 0.09 * (j < 4 ? 1 : -1),
              2.44 - Math.sin((j / 8) * Math.PI) * 0.45,
              (j / 8 - 0.5) * 0.12,
            ],
          ),
          0.04,
          "#9a4a34",
          6,
        );
      else {
        bl(
          k,
          "plain",
          [x, 2.12, 0],
          0.15,
          choose(["#d8c7a2", "#c98d4e", "#7c5f9a"], n + i),
          1.1,
        );
        k.beam("plain", [x, 2.25, 0], [x, 2.44, 0], 0.03, ROPE, 5);
      }
    }
  },
);
/** Made of the milk of something in the lower tunnels. One doesn't ask. */
export const cheeses = thing(
  "cheese rack",
  (k: Kit, w: number = 1.4, n: number = 1) => {
    const s = styleOf(k);
    for (const x of [-1, 1])
      for (const z of [-0.2, 0.2])
        fr(k, [x * (w / 2 - 0.05), 0, z], [0.09, 1.7, 0.08]);
    for (let i = 0; i < 4; i++) {
      const y = 0.16 + i * 0.44;
      bx(k, "plain", [0, y, 0], [w, 0.05, 0.5], s.wood);
      if (i < 3)
        for (let j = 0; j < Math.floor(w / 0.42); j++)
          if (dice(n + i * 5 + j) > 0.15)
            dr(
              k,
              "plain",
              [-w / 2 + 0.24 + j * 0.42, y + 0.05, 0],
              0.17,
              0.14 + dice(n + i + j * 3) * 0.14,
              choose(
                ["#e8c65a", "#c8d08a", "#d99a5a", "#9ab0a0"],
                n + i * 3 + j,
              ),
              12,
            );
    }
  },
);
export const vat = thing("vat", (k: Kit, r: number = 0.72, col?: string) => {
  const s = styleOf(k);
  const h = 1.3;
  la(
    k,
    "plain",
    [0, 0.12, 0],
    [
      [r * 0.94, 0],
      [r, h * 0.5],
      [r * 0.9, h],
      [r * 0.82, h],
      [r * 0.82, h - 0.1],
    ],
    s.folk === "troll" ? s.wood : s.folk === "orc" ? s.dark : s.wood,
    16,
  );
  for (const y of [0.3, 0.75, 1.24])
    k.hoop(
      "metal",
      0,
      y,
      0,
      r * (y > 1 ? 0.94 : 0.99),
      0.03,
      s.folk === "gnome" ? BRASS : IRON,
      false,
      20,
    );
  dr(
    k,
    "plain",
    [0, h, 0],
    r * 0.83,
    0.05,
    col ?? choose(["#8a9a3a", "#c98b3a", "#7a3044"], k.seed),
    16,
  );
  for (let i = 0; i < 6; i++)
    bl(
      k,
      "plain",
      [Math.sin(i * 2.4) * r * 0.5, h + 0.05, Math.cos(i * 2.4) * r * 0.5],
      0.07,
      "#f0e6cc",
      0.6,
      7,
    );
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.5;
    fr(
      k,
      [Math.sin(a) * r * 0.7, 0, Math.cos(a) * r * 0.7],
      [0.18, 0.14, 0.18],
    );
  }
  k.beam("gold", [0, 0.36, r * 0.9], [0, 0.36, r + 0.13], 0.04, BRASS, 6);
});
/** Barrels on their sides, one on two others. */
export const caskStack = thing("cask stack", (k: Kit, many: number = 2) => {
  const s = styleOf(k);
  const r = 0.46;
  const one = (x: number, y: number, n: number) => {
    const c =
      s.folk === "orc" ? s.wood : shade(s.wood, 0.85 + dice(k.seed + n) * 0.35);
    k.tube(
      "plain",
      [
        [x, y, -0.55],
        [x, y, 0],
        [x, y, 0.55],
      ],
      [r * 0.84, r, r * 0.84],
      c,
      14,
    );
    for (const z of [-0.36, 0.36])
      k.hoop(
        "metal",
        x,
        y,
        z,
        r * 0.95,
        0.03,
        s.folk === "gnome" ? BRASS : IRON,
        true,
        16,
      );
    k.pane("plain", x, y, 0.56, r * 0.78, shade(c, 0.7), 14);
    k.beam(
      "gold",
      [x, y - r * 0.5, 0.55],
      [x, y - r * 0.5, 0.72],
      0.035,
      BRASS,
      6,
    );
    if (n % 2)
      k.at(x, y + 0.12, 0.57, 0, () =>
        k.gear("plain", 0.13, 0.012, 7, PAPER, 3),
      );
  };
  for (let i = 0; i < many; i++) {
    one((i - (many - 1) / 2) * 0.98, r + 0.1, i);
    if (i) one((i - many / 2) * 0.98, r * 2.72 + 0.1, i + 5);
  }
  for (const z of [-0.36, 0.36]) fr(k, [0, 0, z], [many * 0.98, 0.14, 0.14]);
});
/** Heavy shelves for heavy things, two high. */
export const goodsRack = thing(
  "goods rack",
  (k: Kit, w: number = 2.2, ware: Ware = g.jar, n: number = 1) => {
    const s = styleOf(k);
    const h = 2.2;
    for (const x of [-1, 1])
      for (const z of [-0.36, 0.36])
        fr(k, [x * (w / 2 - thick(k) / 2), 0, z], [thick(k), h, thick(k)]);
    for (const y of [0.1, 1.12]) {
      bx(k, "plain", [0, y, 0], [w - 0.02, 0.08, 0.86], shade(s.wood, 0.9));
      const m = Math.floor((w - 0.2) / 0.66);
      for (let i = 0; i < m; i++) {
        const x = -w / 2 + 0.1 + ((i + 0.5) * (w - 0.2)) / m;
        const what = Math.floor(dice(n + i * 5 + y * 3) * 4);
        const q = 0.5 + dice(n + i) * 0.08;
        if (what < 2) {
          bx(
            k,
            "plain",
            [x, y + 0.08, 0],
            [q, q, q],
            shade(s.wood, 1 + dice(n + i + y) * 0.4),
          );
          bx(
            k,
            "metal",
            [x, y + 0.08 + q * 0.4, 0],
            [q + 0.03, 0.07, q + 0.03],
            s.iron,
          );
          ware(k, x, y + 0.08 + q, 0, n + i);
        } else if (what === 2)
          la(
            k,
            "plain",
            [x, y + 0.08, 0],
            [
              [0.22, 0],
              [0.28, 0.2],
              [0.19, 0.44],
              [0.08, 0.52],
              [0.12, 0.62],
            ],
            choose(["#a08a5a", "#8a7458"], n + i),
            9,
          );
        else
          for (const p of [-0.15, 0.15])
            for (const z of [-0.16, 0.16])
              ware(k, x + p, y + 0.08, z, n + i + p + z);
      }
    }
  },
);
/** A crate on a chain, on its way up or down. It has been for some time. */
export const hoist = thing("chain hoist", (k: Kit, ware: Ware = g.jar) => {
  const s = styleOf(k);
  const h = 2.6;
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      k.beam(
        hard(k)[0],
        [x * 0.95, 0, z * 0.5],
        [x * 0.85, h, 0],
        thick(k) * 0.55,
        hard(k)[1],
        5,
      );
  fr(k, [0, h - 0.08, 0], [1.96, 0.16, 0.16]);
  k.at(0, h - 0.24, 0, 0, () => k.gear("metal", 0.2, 0.05, 9, BRASS, 3));
  k.beam("metal", [0, 1.5, 0], [0, h - 0.24, 0], 0.025, IRON, 4);
  for (const x of [-0.3, 0.3])
    k.beam("plain", [x, 1.1, 0], [0, 1.5, 0], 0.016, ROPE, 4);
  k.at(0, 0.5, 0, 0.2, () => {
    bx(k, "plain", [0, 0, 0], [0.72, 0.62, 0.62], s.wood);
    bx(k, "metal", [0, 0.26, 0], [0.75, 0.07, 0.65], s.iron);
    ware(k, 0.1, 0.62, 0, k.seed);
  });
  k.beam("metal", [0.2, 0.9, 0.12], [0.2, h - 0.24, 0.05], 0.014, IRON, 4);
});
export const handCart = thing("hand cart", (k: Kit, ware: Ware = g.lump) => {
  const s = styleOf(k);
  bx(k, "plain", [0, 0.36, 0], [0.74, 0.07, 1.1], s.wood);
  for (const x of [-0.35, 0.35])
    bx(k, "plain", [x, 0.42, 0], [0.05, 0.26, 1.1], s.dark);
  for (const x of [-0.44, 0.44])
    k.at(x, 0.28, 0.1, Math.PI / 2, () =>
      k.gear("metal", 0.28, 0.035, 10, s.folk === "gnome" ? BRASS : RUST, 5),
    );
  for (const x of [-0.3, 0.3])
    k.beam("plain", [x, 0.42, -0.5], [x, 0.74, -0.86], 0.03, s.dark, 5);
  k.beam("plain", [-0.3, 0.74, -0.86], [0.3, 0.74, -0.86], 0.03, s.dark, 5);
  fr(k, [0, 0, 0.44], [0.1, 0.36, 0.1]);
  for (let i = 0; i < 6; i++)
    ware(
      k,
      (i % 2) * 0.3 - 0.15,
      0.43,
      -0.34 + Math.floor(i / 2) * 0.33,
      k.seed + i,
    );
});
/** Food comes up in it. So does the cook's cat, sometimes. */
export const foodLift = thing("food lift", (k: Kit) => {
  const s = styleOf(k);
  const h = 2.4;
  for (const x of [-0.42, 0.42])
    for (const z of [-0.3, 0.3]) fr(k, [x, 0, z], [0.09, h, 0.09]);
  bx(k, "plain", [0, 0, -0.3], [0.8, h, 0.04], shade(s.dark, 0.8));
  fr(k, [0, h, 0], [1, 0.12, 0.72]);
  bx(k, "plain", [0, 0.86, 0], [0.76, 0.06, 0.58], s.wood);
  bx(k, "plain", [0, 1.5, 0], [0.76, 0.05, 0.58], s.wood);
  for (const x of [-0.3, 0.3])
    k.beam("plain", [x, 0.9, 0], [x, h, 0], 0.016, ROPE, 4);
  g.pot(k, -0.14, 0.92, 0, 0.18);
  g.mug(k, 0.22, 0.92, 0.06);
  g.loaf(k, 0.06, 1.55, 0, k.seed);
  k.at(0.3, h - 0.2, 0.34, 0, () => k.gear("metal", 0.17, 0.03, 8, BRASS, 4));
});
export const mugRack = thing("mug rack", (k: Kit, w: number = 1.3) => {
  const s = styleOf(k);
  legs(k, w, 1.75);
  bx(k, "plain", [0, 0.5, 0], [w - 0.06, 1.2, 0.06], shade(s.wood, 0.8));
  const n = Math.floor(w / 0.3);
  for (let j = 0; j < 3; j++) {
    bx(k, "plain", [0, 0.56 + j * 0.4, 0.1], [w - 0.1, 0.04, 0.24], s.wood);
    for (let i = 0; i < n; i++)
      if (dice(k.seed + i * 3 + j) > 0.2)
        g.mug(k, -w / 2 + ((i + 0.5) * w) / n, 0.6 + j * 0.4, 0.11);
  }
});

// ── under the roof ───────────────────────────────────────────────────
/** Nobody has looked in years. It has moved, though. */
export const sheeted = thing(
  "something under a sheet",
  (k: Kit, n: number = 1) => {
    const c = choose(["#a59d90", "#9a8f7c", "#8f8a86"], n);
    if (dice(n) > 0.5) {
      bx(k, "plain", [0, 0, 0], [1.2, 0.75, 0.75], c, 0.88);
      bx(k, "plain", [0.2, 0.7, -0.05], [0.6, 0.6, 0.56], c, 0.7);
    } else
      la(
        k,
        "plain",
        [0, 0, 0],
        [
          [0.56, 0],
          [0.42, 0.5],
          [0.34, 1.1],
          [0.16, 1.45],
          [0, 1.5],
        ],
        c,
        9,
      );
    for (const [x, z] of [
      [-0.3, 0.44],
      [0.24, 0.46],
    ])
      bx(k, "metal", [x, 0, z], [0.14, 0.08, 0.2], RUST);
    k.hoop("plain", 0, 0.34, 0, 0.62, 0.02, ROPE, false, 14);
  },
);
export const trunks = thing("old trunks", (k: Kit, n: number = 1) => {
  const s = styleOf(k);
  const one = (
    x: number,
    y: number,
    z: number,
    w: number,
    turn: number,
    i: number,
  ) =>
    k.at(x, y, z, turn, () => {
      const c = choose(["#5c5348", "#5d6a70", "#6c6454", "#66754e"], n + i);
      bx(k, "plain", [0, 0, 0], [w, 0.4, 0.55], c);
      bx(k, "plain", [0, 0.4, 0], [w, 0.12, 0.55], shade(c, 1.2), 0.86);
      for (const a of [-0.3, 0.3])
        bx(k, "metal", [a * w, 0, 0], [0.06, 0.53, 0.57], s.iron, 0.94);
    });
  one(0, 0, 0, 1.15, 0, 0);
  one(-0.06, 0.52, 0, 0.9, 0.16, 1);
  if (dice(n) > 0.4) one(0.02, 1.04, 0, 0.66, -0.2, 2);
});
export const ropes = thing("rope coils", (k: Kit, n: number = 1) => {
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 4 - j; i++)
      k.hoop(
        "plain",
        j ? 0.5 : -0.2,
        0.06 + i * 0.1,
        j ? 0.1 : 0,
        0.32 - j * 0.1 - (i % 2) * 0.02,
        0.055,
        i % 2 ? ROPE : shade(ROPE, 0.8),
        false,
        14,
      );
  k.beam(
    "metal",
    [0.3, 0.02, 0.34],
    [0.62, 0.5 + dice(n) * 0.1, -0.1],
    0.025,
    IRON,
    5,
  );
});
/** Asleep. They came with the house. */
export const bats = thing("sleeping bats", (k: Kit, w: number = 1.6) => {
  k.beam("plain", [-w / 2, 2.8, 0], [w / 2, 2.8, 0], 0.05, styleOf(k).dark, 6);
  const n = Math.floor(w / 0.3);
  for (let i = 0; i < n; i++) {
    if (dice(k.seed + i * 3) < 0.25) continue;
    const x = -w / 2 + ((i + 0.5) * w) / n;
    const c = choose(["#4a3a40", "#5a4a44", "#3a3440"], i);
    la(
      k,
      "plain",
      [x, 2.36, 0],
      [
        [0.03, 0],
        [0.09, 0.1],
        [0.08, 0.26],
        [0.02, 0.4],
      ],
      c,
      7,
    );
    bl(k, "plain", [x, 2.32, 0.02], 0.06, shade(c, 1.3), 1, 7);
    for (const s of [-1, 1])
      la(
        k,
        "plain",
        [x + s * 0.04, 2.2, 0],
        [
          [0, 0],
          [0.025, 0.1],
        ],
        c,
        4,
      );
  }
});
