/**
 * What goes round in the streets on its own feet, wheels or belly. Five sorts:
 * - the umber: six legs, no eyes, slate on its back and moss on the slate. A lure hangs over its nose, and it walks
 *   after its own light. It pulls ore, and a goblin tells it when.
 * - steam chariots: a gnome, a boiler and a whistle, on two wheels or inside one.
 * - Old Shuffle and a cousin: trolls with a seat for three on the back. They are the bus.
 * - the polishers: snails in a row, who are paid in lettuce and leave the street shining.
 * - the walking forge: two orcs with a pole, and a fire on it. It mends pots at the door.
 * Each sort has rounds of its own (`Streets.loops`). All on one round move alike, only later, so nobody meets anybody.
 */
import * as THREE from "three";
import { clamp, dice, mix, smooth } from "./base";
import { pointAt, SIZE, type Loop, type Streets } from "./errands";
import { shapeOf, type Prop, type Shape } from "./figure";
import { BODY } from "./inside";
import { Kit, type V3 } from "./kit";
import { BUILDING } from "./register";
import { ground } from "./stone";
import type { Stuffs } from "./stuff";
import type { People } from "./types";
import { poseOf, strideOf, walkOf, type Pose } from "./walkers";

const TAU = Math.PI * 2;
const SLATE = ["#59677a", "#4c586b", "#66748a", "#434e60"];
const HIDE = "#8d7a86";
const MOSS = ["#7f9f3c", "#9ab84a", "#66883a"];
const [BRASS, IRON, RUST, COPPER] = [
  "#c79a45",
  "#4d4a50",
  "#9a5a38",
  "#b86f45",
];

// ── what they are made of ────────────────────────────────────────────
/** All along +z, on the ground at 0. */
const umber = (k: Kit) => {
  // A grub as thick as a barrel, in five rolls.
  const rolls: [z: number, r: number, y: number][] = [
    [-0.86, 0.29, 0.72],
    [-0.5, 0.42, 0.8],
    [-0.06, 0.47, 0.84],
    [0.4, 0.44, 0.82],
    [0.78, 0.34, 0.74],
  ];
  rolls.forEach(([z, r, y], i) =>
    k.ball("plain", 0, y, z, r, i % 2 ? HIDE : "#9a8791", 12, 0.92),
  );
  // Slate, laid like a roof: each row lies on the one behind it.
  for (let row = 5; row >= 0; row--) {
    const z = -0.86 + row * 0.32;
    const near = rolls.reduce((a, b) =>
      Math.abs(b[0] - z) < Math.abs(a[0] - z) ? b : a,
    );
    const r = near[1] + 0.05;
    for (let i = -2; i <= 2; i++) {
      const a = i * 0.52 + (row % 2 ? 0.12 : -0.12);
      const P = (b: number, up: number, dz: number): V3 => [
        Math.sin(b) * (r + up),
        near[2] + Math.cos(b) * (r + up) * 0.94,
        z + dz,
      ];
      const c = SLATE[(row * 3 + i + 9) % 4];
      const w = 0.33;
      const [lo, hi] = [0.02, 0.15 + dice(row * 7 + i) * 0.07];
      const top: [V3, V3, V3, V3] = [
        P(a + w, lo, 0.26),
        P(a - w, lo, 0.26),
        P(a - w * 0.8, hi, -0.24),
        P(a + w * 0.8, hi, -0.24),
      ];
      k.quad("plain", [top[1], top[0], top[3], top[2]], c);
      k.quad(
        "plain",
        top.map(([x, y, z]): V3 => [x * 0.97, y - 0.03, z]) as typeof top,
        "#39424f",
      );
      // The broken edge of it.
      const low = [
        P(a - w * 0.8, hi - 0.07, -0.24),
        P(a + w * 0.8, hi - 0.07, -0.24),
      ];
      k.quad("plain", [top[2], top[3], low[1], low[0]], "#7d8a9c");
    }
  }
  // Moss where the drips fall, and what grows in it.
  for (let i = 0; i < 9; i++) {
    const [z, x] = [-0.75 + dice(i * 3) * 1.3, (dice(i * 5) - 0.5) * 0.5];
    k.ball(
      "plain",
      x,
      1.33 - Math.abs(x) * 0.35 - Math.abs(z) * 0.1,
      z,
      0.1 + dice(i) * 0.09,
      MOSS[i % 3],
      7,
      0.45,
    );
  }
  for (const [x, z, h] of [
    [0.12, -0.3, 0.2],
    [-0.1, -0.42, 0.15],
    [0.02, -0.55, 0.12],
    [-0.2, 0.1, 0.13],
  ]) {
    k.beam("plain", [x, 1.28, z], [x, 1.34 + h, z], 0.018, "#e8dcc4", 4);
    k.dome("glow", x, 1.34 + h, z, 0.075, 0.06, "#7fe8d0", 8);
  }
  // The head: a shovel, two nostrils, and whiskers to feel the kerb with. There are no eyes, and nobody tells it.
  k.ball("plain", 0, 0.62, 1.05, 0.27, "#a8929c", 10, 0.8);
  k.box("plain", 0, 0.42, 1.22, 0.5, 0.13, 0.34, "#b39ca4", 0, 0.8);
  for (const s of [-1, 1]) {
    k.ball("plain", s * 0.07, 0.5, 1.385, 0.028, "#6a525e", 5);
    for (const i of [0, 1, 2])
      k.tube(
        "plain",
        [
          [s * 0.2, 0.55 - i * 0.05, 1.28],
          [s * (0.34 + i * 0.03), 0.42 - i * 0.05, 1.42 - i * 0.08],
          [s * (0.4 + i * 0.03), 0.16, 1.5 - i * 0.12],
        ],
        [0.022, 0.017, 0.01],
        "#d6c3c8",
        4,
      );
    // Slate brows, where eyes would be.
    k.box("plain", s * 0.13, 0.8, 1.05, 0.2, 0.06, 0.3, SLATE[s + 1], 0, 0.8);
  }
  // Its own lamp, on its own rod.
  k.tube(
    "plain",
    [
      [0, 0.86, 1.0],
      [0, 1.32, 1.08],
      [0, 1.52, 1.32],
      [0, 1.38, 1.56],
    ],
    [0.045, 0.035, 0.026, 0.018],
    "#8d7a86",
    6,
  );
  k.ball("glow", 0, 1.29, 1.58, 0.12, "#ffd27a", 9);
  // Harness: straps of hide with brass on them, and the two poles of the cart.
  for (const [z, r, y] of [
    [0.17, 0.47, 0.83],
    [-0.28, 0.47, 0.82],
  ] as const)
    k.at(0, y, z, 0, () =>
      k.hoop("plain", 0, 0, 0, r + 0.02, 0.03, "#6b3a2c", true, 16),
    );
  for (const s of [-1, 1]) {
    k.beam(
      "plain",
      [s * 0.47, 0.78, 0.2],
      [s * 0.42, 0.62, -1.7],
      0.035,
      "#cfc3a4",
      5,
    );
    k.ball("plain", s * 0.49, 0.8, 0.18, 0.06, BRASS, 7);
  }
};
/** A leg in two parts, each 1 long along y, from the hip down. */
const thigh = (k: Kit) =>
  k.lathe(
    "plain",
    0,
    0,
    0,
    [
      [0.1, 0],
      [0.155, 0.15],
      [0.13, 0.7],
      [0.11, 1],
      [0, 1.02],
    ],
    7,
    [HIDE, HIDE, "#7f6d79", "#7f6d79"],
  );
const shin = (k: Kit) => {
  k.lathe(
    "plain",
    0,
    0,
    0,
    [
      [0.1, 0],
      [0.12, 0.12],
      [0.1, 0.6],
      [0.13, 0.84],
      [0.17, 1],
      [0, 1],
    ],
    7,
    ["#7f6d79", "#7f6d79", "#6d5d69", "#4c586b", "#434e60"],
  );
};
/** An iron tub on two wheels, with a seat in front for whoever says they are in charge. */
const cart = (k: Kit) => {
  const [w, z0, z1] = [0.42, -0.74, 0.5];
  const lo = 0.36;
  const hi = 0.86;
  const P = (x: number, y: number, z: number): V3 => [x, y, z];
  const [a, b] = [0.78, 1];
  const box = (y: number, f: number): V3[] => [
    P(-w * f, y, z1),
    P(w * f, y, z1),
    P(w * f, y, z0),
    P(-w * f, y, z0),
  ];
  const [l, h, i] = [box(lo, a), box(hi, b), box(hi, 0.86)];
  for (let n = 0; n < 4; n++) {
    const m = (n + 1) % 4;
    k.quad("metal", [l[n], l[m], h[m], h[n]], n % 2 ? "#6a4a40" : RUST);
    k.quad("metal", [h[n], h[m], i[m], i[n]], IRON);
  }
  k.lid("metal", [...l].reverse(), IRON);
  k.lid("metal", box(0.6, 0.86), "#2a2628");
  for (const z of [z0 + 0.12, -0.12, z1 - 0.12])
    for (const s of [-1, 1])
      k.beam(
        "metal",
        [s * w * 0.84, lo, z],
        [s * w * 1.06, hi, z],
        0.03,
        IRON,
        4,
      );
  k.box("metal", 0, 0.7, z1 + 0.14, 0.62, 0.07, 0.3, "#4c586b");
  k.box("metal", 0, 0.42, z1 + 0.2, 0.5, 0.06, 0.26, IRON);
  // A lantern on a rib bone, behind.
  k.tube(
    "metal",
    [
      [0.3, 0.8, z0],
      [0.36, 1.45, z0 - 0.02],
      [0.24, 1.7, z0 - 0.1],
    ],
    0.025,
    "#d9cdb0",
    5,
  );
  k.ball("glow", 0.24, 1.58, z0 - 0.1, 0.08, "#ff9a4a", 7);
};
const wheel =
  (r: number, wide: number, spokes: number, rim: string, col: string) =>
  (k: Kit) => {
    k.at(0, 0, 0, Math.PI / 2, () => {
      for (const z of [-wide, wide])
        k.hoop("metal", 0, 0, z, r - 0.03, 0.035, rim, true, 18);
      for (let i = 0; i < spokes; i++) {
        const a = (i / spokes) * TAU;
        k.beam(
          "metal",
          [0, 0, 0],
          [Math.cos(a) * (r - 0.03), Math.sin(a) * (r - 0.03), 0],
          0.026,
          col,
          4,
        );
      }
      k.beam("metal", [0, 0, -wide * 1.6], [0, 0, wide * 1.6], 0.07, rim, 7);
    });
  };
const heap = (k: Kit) => {
  for (let i = 0; i < 15; i++) {
    const [x, z] = [(dice(i * 3.1) - 0.5) * 0.56, (dice(i * 7.7) - 0.5) * 0.95];
    const y =
      0.08 +
      (0.3 - Math.abs(x) * 0.5 - Math.abs(z) * 0.32) * (0.5 + dice(i) * 0.5);
    const glows = i % 5 === 2;
    k.ball(
      glows ? "glow" : "plain",
      x,
      y,
      z,
      0.11 + dice(i * 1.7) * 0.07,
      glows ? "#ff8f4a" : ["#7a4a3a", "#5f6a80", "#a8743c", "#6a4f63"][i % 4],
      5,
    );
  }
};
/** Two wheels and a boiler. The gnome stands behind it, where it is warm. */
const steamer = (k: Kit) => {
  k.box("metal", 0, 0.36, -0.1, 0.56, 0.07, 1.05, "#55606a");
  k.lathe(
    "metal",
    0,
    0.43,
    0.3,
    [
      [0.2, 0],
      [0.24, 0.08],
      [0.24, 0.5],
      [0.15, 0.66],
      [0.07, 0.7],
      [0.07, 1.02],
      [0.11, 1.08],
      [0, 1.08],
    ],
    12,
    [BRASS, COPPER, COPPER, BRASS, IRON, IRON, BRASS],
  );
  for (const y of [0.55, 0.78])
    k.hoop("metal", 0, y, 0.3, 0.245, 0.022, BRASS, false, 14);
  k.pane("glow", 0, 0.62, 0.545, 0.085, "#ff7a2a", 9);
  // The whistle, which is most of the point.
  k.beam("metal", [0.16, 0.95, 0.24], [0.16, 1.26, 0.24], 0.025, BRASS, 5);
  k.lathe(
    "metal",
    0.16,
    1.22,
    0.24,
    [
      [0.05, 0],
      [0.05, 0.12],
      [0.02, 0.16],
      [0, 0.16],
    ],
    7,
    BRASS,
  );
  // A shield round the front, like the ears of a bat.
  for (const s of [-1, 1]) {
    k.tube(
      "metal",
      [
        [s * 0.28, 0.4, -0.5],
        [s * 0.31, 0.92, -0.4],
        [s * 0.3, 0.98, 0.1],
        [s * 0.26, 0.6, 0.5],
      ],
      0.028,
      BRASS,
      5,
    );
    k.quad(
      "metal",
      [
        [s * 0.29, 0.42, -0.1],
        [s * 0.29, 0.42, 0.45],
        [s * 0.27, 0.72, 0.5],
        [s * 0.3, 0.94, 0.0],
      ],
      "#3f7f78",
    );
    k.quad(
      "metal",
      [
        [s * 0.3, 0.94, 0.0],
        [s * 0.27, 0.72, 0.5],
        [s * 0.29, 0.42, 0.45],
        [s * 0.29, 0.42, -0.1],
      ],
      "#3f7f78",
    );
  }
  k.beam("metal", [-0.26, 0.93, 0.02], [0.26, 0.93, 0.02], 0.025, BRASS, 5);
  k.tube(
    "metal",
    [
      [0, 0.38, -0.6],
      [0, 0.3, -0.8],
      [0, 0.1, -0.86],
    ],
    0.03,
    IRON,
    5,
  );
  k.ball("metal", 0, 0.07, -0.86, 0.07, BRASS, 7);
};
/** Everything that turns not, inside one great wheel. */
const inOne = (k: Kit) => {
  k.box("metal", 0, 0.44, -0.12, 0.3, 0.07, 0.4, "#7a3a48");
  k.box("metal", 0, 0.5, -0.32, 0.28, 0.3, 0.06, "#7a3a48");
  k.lathe(
    "metal",
    0,
    0.16,
    0.02,
    [
      [0.13, 0],
      [0.16, 0.06],
      [0.16, 0.2],
      [0.1, 0.27],
      [0, 0.27],
    ],
    9,
    [IRON, COPPER, COPPER, BRASS],
  );
  for (const s of [-1, 1]) {
    k.beam(
      "metal",
      [s * 0.13, 0.46, 0.1],
      [s * 0.11, 0.98, 0.42],
      0.022,
      BRASS,
      5,
    );
    k.beam(
      "metal",
      [s * 0.2, 0.4, -0.2],
      [s * 0.13, 0.2, -0.5],
      0.025,
      IRON,
      5,
    );
    k.beam("metal", [s * 0.2, 0.4, 0.1], [s * 0.13, 0.2, 0.45], 0.025, IRON, 5);
    k.tube(
      "metal",
      [
        [s * 0.1, 0.36, -0.1],
        [s * 0.24, 0.5, -0.45],
        [s * 0.25, 0.85, -0.62],
      ],
      0.035,
      COPPER,
      6,
    );
  }
  k.beam("metal", [-0.18, 0.98, 0.42], [0.18, 0.98, 0.42], 0.022, BRASS, 5);
  k.ball("glow", 0, 0.8, 0.52, 0.08, "#ffe09a", 8);
};
const greatWheel = (k: Kit) => {
  k.at(0, 0, 0, Math.PI / 2, () => {
    for (const z of [-0.09, 0.09])
      k.hoop("metal", 0, 0, z, 0.87, 0.04, BRASS, true, 30);
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * TAU;
      const p = (r: number, z: number): V3 => [
        Math.cos(a) * r,
        Math.sin(a) * r,
        z,
      ];
      k.beam(
        "metal",
        p(0.87, -0.13),
        p(0.87, 0.13),
        0.035,
        i % 5 ? IRON : COPPER,
        4,
      );
    }
  });
};
const gyro = (k: Kit) => {
  k.hoop("metal", 0, 0, 0, 0.15, 0.022, BRASS, false, 14);
  k.lathe(
    "metal",
    0,
    -0.03,
    0,
    [
      [0.09, 0],
      [0.12, 0.03],
      [0.09, 0.06],
      [0, 0.06],
    ],
    10,
    "#d9544a",
  );
  k.beam("metal", [0, -0.17, 0], [0, 0.17, 0], 0.015, IRON, 4);
};
const puff = (k: Kit) => k.ball("plain", 0, 0, 0, 1, "#d8cfcb", 7);
/** On a troll's back: a frame of ribs, a bench for three, and a glow-cap against the drips. 0 is where they stand. */
const howdah = (k: Kit) => {
  k.box("plain", 0, 1.9, -0.52, 1.02, 0.08, 0.66, "#8a5648");
  k.box("plain", 0, 1.98, -0.28, 0.96, 0.17, 0.12, "#4c7a78");
  for (const s of [-1, 1]) {
    // The ribs that hold it up, tied on under the arms.
    k.tube(
      "plain",
      [
        [s * 0.3, 0.95, -0.34],
        [s * 0.46, 1.4, -0.62],
        [s * 0.48, 1.9, -0.7],
        [s * 0.42, 2.7, -0.72],
        [s * 0.1, 3.1, -0.55],
      ],
      0.04,
      "#d9cdb0",
      5,
    );
    k.beam(
      "plain",
      [s * 0.5, 1.96, -0.8],
      [s * 0.5, 2.26, -0.8],
      0.03,
      "#d9cdb0",
      4,
    );
    k.beam(
      "plain",
      [s * 0.5, 1.96, -0.25],
      [s * 0.5, 2.26, -0.25],
      0.03,
      "#d9cdb0",
      4,
    );
    k.beam(
      "plain",
      [s * 0.5, 2.24, -0.82],
      [s * 0.5, 2.24, -0.22],
      0.03,
      "#c8a050",
      4,
    );
    k.ball("glow", s * 0.55, 2.42, -0.2, 0.09, "#ffcf6a", 7);
    k.beam(
      "plain",
      [s * 0.5, 2.26, -0.25],
      [s * 0.55, 2.4, -0.2],
      0.02,
      "#c8a050",
      4,
    );
  }
  k.lathe(
    "plain",
    0,
    2.92,
    -0.55,
    [
      [0.1, 0],
      [0.74, 0.04],
      [0.78, 0.12],
      [0.6, 0.32],
      [0.3, 0.44],
      [0, 0.48],
    ],
    14,
    ["#e8dcc4", "#e8dcc4", "#c04a5a", "#cf5a62", "#d86a6a"],
  );
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9;
    k.ball(
      "plain",
      Math.sin(a) * 0.52,
      3.24,
      -0.55 + Math.cos(a) * 0.52,
      0.075,
      "#f4e6cf",
      6,
      0.6,
    );
  }
  // The ladder to get on, which hangs down behind.
  for (const s of [-1, 1])
    k.beam(
      "plain",
      [s * 0.13, 1.9, -0.88],
      [s * 0.13, 0.75, -0.92],
      0.018,
      "#c8b890",
      4,
    );
  for (let i = 0; i < 5; i++)
    k.beam(
      "plain",
      [-0.13, 0.85 + i * 0.22, -0.92],
      [0.13, 0.85 + i * 0.22, -0.92],
      0.018,
      "#c8b890",
      4,
    );
};
/** The foot of a snail, as long as 1; it stretches and draws in. */
const slug = (k: Kit) => {
  k.lathe(
    "plain",
    0,
    0,
    0,
    [
      [0.3, 0],
      [0.33, 0.04],
      [0.2, 0.17],
      [0, 0.22],
    ],
    12,
    ["#b9a0b8", "#cdb4c6", "#d8c2cf"],
  );
  k.at(0, 0, 0.32, 0, () =>
    k.lathe(
      "plain",
      0,
      0,
      0,
      [
        [0.2, 0],
        [0.23, 0.04],
        [0.17, 0.2],
        [0, 0.26],
      ],
      10,
      ["#b9a0b8", "#cdb4c6", "#d8c2cf"],
    ),
  );
  k.lathe(
    "plain",
    0,
    0,
    -0.42,
    [
      [0.15, 0],
      [0.16, 0.03],
      [0.07, 0.1],
      [0, 0.11],
    ],
    9,
    ["#b9a0b8", "#cdb4c6", "#d8c2cf"],
  );
  for (const s of [-1, 1]) {
    k.tube(
      "plain",
      [
        [s * 0.08, 0.2, 0.42],
        [s * 0.13, 0.42, 0.54],
        [s * 0.16, 0.55, 0.56],
      ],
      [0.03, 0.022, 0.018],
      "#cdb4c6",
      5,
    );
    k.ball("glow", s * 0.16, 0.58, 0.56, 0.042, "#d8f07a", 6);
  }
  // What it polishes with: a cloth under the chin.
  for (const x of [-0.16, 0, 0.16])
    k.ball("plain", x, 0.04, 0.5 - Math.abs(x) * 0.3, 0.09, "#e8c86a", 7, 0.5);
};
const shell = (k: Kit) => {
  // Round and round, thinner every time.
  const pts: V3[] = [];
  const r: number[] = [];
  const cols: string[] = [];
  for (let i = 0; i <= 44; i++) {
    const f = i / 44;
    const a = f * TAU * 2.6 - 0.5;
    const l = 0.33 * (1 - f) ** 0.85;
    pts.push([f * 0.2 - 0.03, 0.42 + Math.sin(a) * l, -0.08 + Math.cos(a) * l]);
    r.push(0.17 * (1 - f) ** 0.8 + 0.02);
    cols.push(
      ["#d98a5a", "#c46a58", "#e0b070", "#7f9fa8"][Math.floor(i / 2) % 4],
    );
  }
  k.tube("metal", pts, r, cols, 8);
  k.tube(
    "metal",
    pts.map(([x, y, z]): V3 => [-x, y, z]),
    r,
    cols,
    8,
  );
};
const shine = (k: Kit) =>
  k.lid(
    "metal",
    [
      [-0.3, 0.035, 0.5],
      [0.3, 0.035, 0.5],
      [0.3, 0.035, -0.5],
      [-0.3, 0.035, -0.5],
    ],
    "#8d96a8",
  );
/** A fire under a pole: the smallest forge in the city, and the only one that comes when it's called. */
const forge = (k: Kit) => {
  k.beam("metal", [0, 1.36, -1.45], [0, 1.36, 1.45], 0.045, "#d9cdb0", 6);
  for (const z of [-0.3, 0.3])
    for (const s of [-1, 1])
      k.beam("metal", [s * 0.24, 0.98, z], [0, 1.36, z * 0.6], 0.02, IRON, 4);
  k.box("metal", 0, 0.42, 0, 0.62, 0.1, 0.84, IRON);
  k.lathe(
    "metal",
    0,
    0.52,
    -0.08,
    [
      [0.29, 0],
      [0.31, 0.3],
      [0.2, 0.46],
      [0.09, 0.52],
      [0.085, 0.82],
      [0, 0.82],
    ],
    9,
    ["#6a4a40", "#7a5548", RUST, IRON, IRON],
  );
  k.pane("glow", 0, 0.7, 0.24, 0.14, "#ff7a1e", 10);
  for (const s of [-1, 1])
    k.at(s * 0.3, 0.7, -0.08, (s * Math.PI) / 2, () =>
      k.pane("glow", 0, 0, 0.01, 0.1, "#ff9a3a", 9),
    );
  k.box("metal", 0, 0.52, 0.34, 0.2, 0.12, 0.14, "#5d5a62");
  k.box("metal", 0, 0.64, 0.34, 0.34, 0.06, 0.14, "#7d7a84");
  // Pots that wait their turn.
  for (const [x, z] of [
    [-0.34, 0.3],
    [0.34, 0.28],
    [0.35, -0.38],
    [-0.35, -0.36],
  ])
    k.lathe(
      "metal",
      x,
      0.42,
      z,
      [
        [0.05, 0],
        [0.09, 0.05],
        [0.07, 0.13],
        [0, 0.13],
      ],
      7,
      choose4(x + z),
    );
};
const choose4 = (n: number) =>
  [COPPER, "#8a8f98", BRASS, RUST][Math.floor(dice(n * 9) * 4)];

/** What a stall is made of: two slabs of slate on ribs, a hide against the drips, and what is for sale. */
const stall = (k: Kit, sort: number, n: number) => {
  const cloth = [
    ["#c8503a", "#e8d8b8"],
    ["#3f8f86", "#e8d8b8"],
    ["#7a4a8a", "#e0b85a"],
    ["#8aa83c", "#5a3a4a"],
  ][sort];
  for (const s of [-1, 1]) {
    k.tube(
      "plain",
      [
        [s * 0.74, 0, 0.3],
        [s * 0.8, 0.9, 0.36],
        [s * 0.76, 1.75, 0.5],
      ],
      0.045,
      "#d9cdb0",
      5,
    );
    k.tube(
      "plain",
      [
        [s * 0.74, 0, -0.3],
        [s * 0.8, 1.1, -0.36],
        [s * 0.76, 2.1, -0.3],
      ],
      0.045,
      "#d9cdb0",
      5,
    );
    k.box("plain", s * 0.6, 0, 0, 0.2, 0.62, 0.5, "#4a4552");
  }
  k.box("plain", 0, 0.62, 0, 1.56, 0.09, 0.62, SLATE[n % 4]);
  // The hide hangs down in the middle, in stripes.
  for (let i = 0; i < 6; i++) {
    const X = (j: number) => -0.86 + (j / 6) * 1.72;
    const sag = (j: number) => Math.sin((j / 6) * Math.PI) * 0.12;
    const [a, b] = [i, i + 1];
    const top: [V3, V3, V3, V3] = [
      [X(a), 1.72 - sag(a), 0.62],
      [X(b), 1.72 - sag(b), 0.62],
      [X(b), 2.1 - sag(b), -0.36],
      [X(a), 2.1 - sag(a), -0.36],
    ];
    k.quad("plain", top, cloth[i % 2]);
    k.quad(
      "plain",
      top.map(([x, y, z]): V3 => [x, y - 0.02, z]).reverse() as typeof top,
      cloth[i % 2],
    );
    k.tri(
      "plain",
      [
        [(X(a) + X(b)) / 2, 1.54 - sag(a), 0.64],
        [X(b), 1.72 - sag(b), 0.62],
        [X(a), 1.72 - sag(a), 0.62],
      ],
      cloth[i % 2],
    );
  }
  k.ball("glow", 0.55, 1.5, 0.3, 0.08, "#ffcf6a", 7);
  for (let i = 0; i < 9; i++) {
    const [x, z] = [
      -0.62 + (i % 5) * 0.29 + (i > 4 ? 0.12 : 0),
      i > 4 ? -0.14 : 0.14,
    ];
    if (sort === 0) {
      // Newts on a stick.
      k.beam("plain", [x, 0.7, z], [x, 1.05, z + 0.04], 0.012, "#d9cdb0", 4);
      k.tube(
        "plain",
        [
          [x, 0.84, z],
          [x + 0.03, 0.92, z + 0.03],
          [x - 0.02, 1.02, z + 0.04],
        ],
        [0.02, 0.045, 0.03],
        "#c8823a",
        5,
      );
    } else if (sort === 1)
      k.at(x, 0.83, z, dice(i) * 2, () =>
        k.gear(
          "metal",
          0.1 + dice(i * 3) * 0.04,
          0.04,
          8,
          [BRASS, RUST, IRON][i % 3],
          3,
        ),
      );
    else if (sort === 2) {
      k.box("metal", x, 0.72, z, 0.045, 0.02, 0.26, "#c8ccd4", 0, 0.9);
      k.box("plain", x, 0.72, z - 0.17, 0.05, 0.035, 0.1, "#7a3a2c");
    } else {
      k.beam("plain", [x, 0.7, z], [x, 0.84, z], 0.025, "#efe4cf", 5);
      k.dome(
        "glow",
        x,
        0.84,
        z,
        0.085,
        0.08,
        ["#7fe8d0", "#c08af0", "#a8e86a"][i % 3],
        8,
      );
    }
  }
};

// ── copies ───────────────────────────────────────────────────────────
class Herd {
  readonly group = new THREE.Group();
  private all: THREE.InstancedMesh[];
  n = 0;
  constructor(stuffs: Stuffs, most: number, draw: (k: Kit) => void) {
    const k = new Kit();
    draw(k);
    this.all = (k.meshes(stuffs).children as THREE.Mesh[]).map((m) => {
      const i = new THREE.InstancedMesh(
        m.geometry,
        m.material,
        Math.max(1, most),
      );
      i.frustumCulled = i.castShadow = false;
      this.group.add(i);
      return i;
    });
  }
  put(m: THREE.Matrix4) {
    for (const a of this.all) a.setMatrixAt(this.n, m);
    this.n++;
  }
  done() {
    for (const m of this.all) {
      m.count = this.n;
      m.visible = this.n > 0;
      m.instanceMatrix.needsUpdate = true;
    }
    this.n = 0;
  }
  destroy() {
    for (const m of this.all) {
      m.geometry.dispose();
      m.dispose();
    }
  }
}

// ── who goes where, and when ─────────────────────────────────────────
type Sort = "ore" | "steam" | "one" | "bus" | "snails" | "forge";
export interface Vehicle {
  id: string;
  sort: Sort;
  loop: Loop;
  nth: number;
  /** a number of its own, and how much later it is than the first on its round */
  seed: number;
  after: number;
  /** 0 is out at every hour, as with the walkers */
  late: number;
}
/** How fast each goes, how long it stops, and how many there should be in the whole city. */
const PACE: Record<
  string,
  { v: number; stop: number; many: number; long: number }
> = {
  ore: { v: 0.8, stop: 9, many: 14, long: 4.6 },
  wheel: { v: 2, stop: 5, many: 18, long: 2 },
  bus: { v: 0.95, stop: 8, many: 2, long: 2.2 },
  snails: { v: 0.2, stop: 6, many: 1, long: 6 },
  forge: { v: 0.95, stop: 10, many: 1, long: 4 },
};
/** How far behind the beast the middle of its cart is. */
export const BEHIND = 2.3;
/** One round as a clock: standing, going, standing, going. */
const legs = (l: Loop) => {
  const { v, stop } = PACE[l.use];
  const all: { a: number; b: number; stop: number; go: number }[] = [];
  const stops = l.stops.length ? l.stops : [{ s: 0 }];
  stops.forEach(({ s }, i) => {
    const next = i + 1 < stops.length ? stops[i + 1].s : stops[0].s + l.long;
    all.push({
      a: s,
      b: next,
      stop: l.stops.length ? stop : 0,
      go: (next - s) / v + 0.8,
    });
  });
  return { all, round: all.reduce((n, x) => n + x.stop + x.go, 0) };
};
/** Where on its round somebody is: how far, which stop they stand at, and for how long already. */
export interface Going {
  s: number;
  /** the stop it stands at, or the last one it was at */
  at: number;
  stands: number | null;
  /** units a second */
  v: number;
}
const clocks = new WeakMap<Loop, ReturnType<typeof legs>>();
const clock = (l: Loop) => {
  let c = clocks.get(l);
  if (!c) clocks.set(l, (c = legs(l)));
  return c;
};
export const goingAt = (v: Vehicle, t: number): Going => {
  const { all, round } = clock(v.loop);
  let now = (((t + v.after) % round) + round) % round;
  for (const [i, l] of all.entries()) {
    if (now < l.stop) return { s: l.a % v.loop.long, at: i, stands: now, v: 0 };
    now -= l.stop;
    if (now < l.go) {
      // Away slowly, and slowly to a stop.
      const e = Math.min(0.3, 1.2 / l.go);
      const f = now / l.go;
      const top = 1 / (1 - e);
      const r =
        f < e
          ? (f * f) / (2 * e)
          : f > 1 - e
            ? 1 - e - (1 - f) ** 2 / (2 * e)
            : f - e / 2;
      const slow = Math.min(1, f / e, (1 - f) / e);
      return {
        s: (l.a + (l.b - l.a) * r * top) % v.loop.long,
        at: i,
        stands: null,
        v: ((l.b - l.a) / l.go) * top * slow,
      };
    }
    now -= l.go;
  }
  return { s: all[0].a, at: 0, stands: 0, v: 0 };
};
/** So many for each round: more on a long one, and never so many that one has to wait for another. */
export const vehicles = (loops: readonly Loop[]): Vehicle[] => {
  const out: Vehicle[] = [];
  for (const use of Object.keys(PACE)) {
    const p = PACE[use];
    const mine = loops.filter((l) => l.use === use);
    const most = mine.map((l) =>
      Math.max(1, Math.floor(clock(l).round / (p.stop + (p.long + 1.2) / p.v))),
    );
    const have = mine.map(() => 0);
    for (let n = 0; n < p.many; n++) {
      // To the one with the most room for each.
      let best = -1;
      mine.forEach((l, i) => {
        if (
          have[i] < most[i] &&
          (best < 0 ||
            l.long / (have[i] + 1) > mine[best].long / (have[best] + 1))
        )
          best = i;
      });
      if (best < 0) break;
      have[best]++;
    }
    mine.forEach((l, i) => {
      for (let n = 0; n < have[i]; n++) {
        const seed = out.length * 7.3 + 11;
        const sort: Sort =
          use === "wheel" ? (n % 2 ? "one" : "steam") : (use as Sort);
        out.push({
          ...{
            id: `${sort} ${out.filter((v) => v.sort === sort).length + 1}`,
            sort,
            loop: l,
            nth: n,
            seed,
          },
          after: (n * clock(l).round) / have[i],
          late: n ? 0.3 + dice(seed) * 0.7 : 0,
        });
      }
    });
  }
  return out;
};
/** A point on a round, before or behind somewhere. */
const on = (l: Loop, s: number) =>
  pointAt(l.pts, l.gone, ((s % l.long) + l.long) % l.long);
/** The ground it takes up: circles along its middle line. For checks, and for whoever wants to get out of the way. */
export const footprint = (
  v: Vehicle,
  t: number,
): { x: number; z: number; r: number }[] => {
  const { s } = goingAt(v, t);
  const spots = {
    ore: [1.3, 0.7, 0, -0.7, -BEHIND + 0.5, -BEHIND, -BEHIND - 0.5],
    steam: [0.4, -0.1, -0.6],
    one: [0.6, 0, -0.6],
    bus: [0.2, -0.4],
    snails: [0, -1.25, -2.5, -3.75, -5, -6],
    forge: [1.25, 0.4, -0.4, -1.25],
  }[v.sort];
  return spots.map((o) => {
    const [x, , z] = on(v.loop, s + o);
    return {
      x,
      z,
      r: v.sort === "one" ? 0.3 : v.sort === "snails" ? 0.36 : 0.48,
    };
  });
};

/** Somebody who rides or walks with them: drawn with the crowd. */
export interface Rider {
  shape: Shape;
  at: THREE.Vector3;
  face: number;
  pose: Pose;
  size: number;
  prop: Prop | null;
  up: boolean;
}
const SAYS: Record<Sort, string> = {
  ore: "Pulls ore from {a} to {b}. It has no eyes, and walks after its own lamp",
  steam: "Steam chariot. It whistles first and brakes after",
  one: "Steam chariot, now with half the wheels",
  bus: "The bus. It stops by {a} and by {b}, and wherever somebody drops a sandwich",
  snails: "Polishes the street. Has done since spring",
  forge: "A forge that comes to the door. Pots are mended while they wait",
};
export const saysOf = (
  v: Vehicle,
  name: (id: string) => string | undefined = () => undefined,
) => {
  const { stops } = v.loop;
  const of = (job: string[]) => {
    const e = stops.find((x) => job.includes(x.job))?.end.id;
    return e ? (BUILDING[e]?.name ?? name(e) ?? "the street") : "the street";
  };
  return SAYS[v.sort]
    .replace("{a}", of(["load", "on"]))
    .replace("{b}", of(["unload", "off"]));
};

export class Traffic {
  readonly group = new THREE.Group();
  readonly all: Vehicle[];
  /** where each is now, for the pointer */
  readonly now: { v: Vehicle; at: THREE.Vector3; high: number }[] = [];
  riders: Rider[] = [];
  private still: THREE.Group;
  private herds: Record<string, Herd> = {};
  private shapes = new Map<string, Shape>();
  private m = new THREE.Matrix4();
  private q = new THREE.Matrix4();

  constructor(streets: Streets, stuffs: Stuffs) {
    // What stands still by the road is all one piece.
    const k = new Kit();
    for (const [n, s] of streets.stalls.entries())
      k.at(s.x, ground(s.x, s.z), s.z, s.face, () => stall(k, s.sort, n));
    for (const [n, h] of streets.heaps.entries())
      k.at(h.x, ground(h.x, h.z) - 0.04, h.z, n * 1.7, () => {
        for (let i = 0; i < 26; i++) {
          const [a, f] = [i * 2.4, Math.sqrt(i / 26)];
          const lit = i % 9 === 4;
          const col = ["#7a4a3a", "#5f6a80", "#a8743c", "#6a4f63"][i % 4];
          k.ball(
            ...([lit ? "glow" : "plain", Math.sin(a) * f * 0.5] as const),
            ...([0.08 + (1 - f) * 0.42, Math.cos(a) * f * 0.5] as const),
            ...([0.13 + dice(i) * 0.07, lit ? "#ff8f4a" : col, 5] as const),
          );
        }
      });
    this.still = k.meshes(stuffs);
    this.still.traverse((o) => (o.castShadow = false));
    this.group.add(this.still);
    this.all = vehicles(streets.loops);
    const many = (s: Sort) => this.all.filter((v) => v.sort === s).length;
    const add = (name: string, n: number, draw: (k: Kit) => void) => {
      if (!n) return;
      const h = (this.herds[name] = new Herd(stuffs, n, draw));
      this.group.add(h.group);
    };
    const [ore, steam, one] = [many("ore"), many("steam"), many("one")];
    add("umber", ore, umber);
    add("thigh", ore * 6, thigh);
    add("shin", ore * 6, shin);
    add("cart", ore, cart);
    add("rolls", ore * 2, wheel(0.4, 0.05, 6, IRON, "#d9cdb0"));
    add("heap", ore, heap);
    add("steamer", steam, steamer);
    add("spokes", steam * 2, wheel(0.42, 0.035, 9, BRASS, COPPER));
    add("inOne", one, inOne);
    add("great", one, greatWheel);
    add("gyro", steam + one * 2, gyro);
    add("puff", (steam + one) * 4 + many("forge") * 4, puff);
    add("howdah", many("bus"), howdah);
    add("slug", many("snails") * 5, slug);
    add("shell", many("snails") * 5, shell);
    add("shine", many("snails") * 5, shine);
    add("forge", many("forge"), forge);
  }
  private who(id: string, folk: People) {
    let s = this.shapes.get(id);
    if (!s) this.shapes.set(id, (s = shapeOf(id, { folk })));
    return s;
  }
  /** Level with the street along and across, between two points of a round. */
  private lay(
    l: Loop,
    front: number,
    back: number,
    size = 1,
    lift = 0,
  ): [THREE.Matrix4, number, V3] {
    const [a, b] = [on(l, front), on(l, back)];
    const [x, z] = [(a[0] + b[0]) / 2, (a[2] + b[2]) / 2];
    const yaw = Math.atan2(a[0] - b[0], a[2] - b[2]);
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    const f = new THREE.Vector3(
      a[0] - b[0],
      a[1] - b[1],
      a[2] - b[2],
    ).normalize();
    const r = new THREE.Vector3(
      c,
      ground(x + c * 0.4, z - s * 0.4) - ground(x - c * 0.4, z + s * 0.4),
      -s,
    );
    r.y /= 0.8;
    const up = new THREE.Vector3().crossVectors(f, r).normalize();
    r.crossVectors(up, f).normalize();
    const y = (a[1] + b[1]) / 2 + 0.05;
    const m = new THREE.Matrix4().makeBasis(
      r.multiplyScalar(size),
      up.clone().multiplyScalar(size),
      f.multiplyScalar(size),
    );
    m.setPosition(x + up.x * lift, y + up.y * lift, z + up.z * lift);
    return [m, yaw, [x, y, z]];
  }
  /** Something small that goes with something large: moved, turned round x, y or z, and sized. */
  private with(
    name: string,
    base: THREE.Matrix4,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    size = 1,
  ) {
    this.q
      .makeRotationFromEuler(new THREE.Euler(rx, ry, 0, "YXZ"))
      .scale(new THREE.Vector3(size, size, size))
      .setPosition(x, y, z);
    this.herds[name].put(this.m.multiplyMatrices(base, this.q));
  }
  private bone(name: string, a: THREE.Vector3, b: THREE.Vector3, k: number) {
    const y = b.clone().sub(a);
    const l = y.length() || 1e-3;
    const z = new THREE.Vector3(0, 0, 1)
      .addScaledVector(y, -y.z / l / l)
      .normalize();
    const x = new THREE.Vector3().crossVectors(y, z).normalize();
    this.herds[name].put(
      this.m
        .makeBasis(x.multiplyScalar(k), y, z.multiplyScalar(k))
        .setPosition(a),
    );
  }
  private ride(
    id: string,
    folk: People,
    base: THREE.Matrix4,
    x: number,
    y: number,
    z: number,
    face: number,
    how: "sits" | "holds" | "stands",
    t: number,
    big = 1,
    prop: Prop | null = null,
  ) {
    const shape = this.who(id, folk);
    const size = SIZE * BODY[folk] * shape.tall * big;
    const at = new THREE.Vector3(x, y, z).applyMatrix4(base);
    const b = shape.build;
    const act = how === "stands" ? "stand" : "lounge";
    const seat = 0.34;
    const pose = poseOf(b, act, t + shape.seed, { seat });
    if (how !== "stands") at.y -= seat * size;
    if (prop === "brolly") {
      const { hands, tool } = walkOf(b, 0, { stride: 0.02, hold: "up" });
      const down = hands[1][2] - b.hip - b.spine + pose.chest[2];
      pose.hands[1] = [hands[1][0], hands[1][1], down];
      pose.tool = tool;
    }
    if (how !== "sits" || !prop)
      if (how === "holds" || how === "stands")
        for (const i of [0, 1] as const) {
          // On the reins, or on the bar: before the belly, a little apart.
          const h = pose.chest;
          pose.hands[i] = [
            h[0] + b.belly[1] + 0.2,
            (i ? 1 : -1) * 0.13,
            h[2] - b.spine * 0.35 + Math.sin(t * 5 + i) * 0.012,
          ];
        }
    this.riders.push({ shape, at, face, pose, size, prop, up: true });
  }
  move(t: number, share: number) {
    this.riders = [];
    this.now.length = 0;
    for (const v of this.all) {
      const k = clamp((share - v.late) * 60);
      if (k <= 0) continue;
      const g = goingAt(v, t);
      const p = on(v.loop, g.s);
      const at = new THREE.Vector3(...p);
      this.now.push({
        v,
        at,
        high: v.sort === "bus" ? 3.4 : v.sort === "snails" ? 1 : 1.9,
      });
      this[v.sort](v, g, t, k);
    }
    for (const h of Object.values(this.herds)) h.done();
  }
  /** How full its cart is: filled at one stop, emptied at the other. */
  private load(v: Vehicle, g: Going) {
    const { stops } = v.loop;
    const f = g.stands === null ? 1 : smooth(1, PACE.ore.stop - 1, g.stands);
    const job = stops[g.at]?.job;
    return job === "load" ? f : job === "unload" ? 1 - f : 0.8;
  }
  private ore(v: Vehicle, g: Going, t: number, k: number) {
    const l = v.loop;
    // It leans into every step, and breathes when it stands.
    const beat = (g.s / STRIDE) * TAU * 2;
    const [body, yaw] = this.lay(
      l,
      g.s + 0.55,
      g.s - 0.55,
      k,
      0.03 +
        Math.sin(beat) * 0.018 * clamp(g.v) +
        Math.sin(t * 1.4 + v.seed) * 0.008,
    );
    this.herds.umber.put(body);
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    for (let i = 0; i < 6; i++) {
      const side = i % 2 ? 1 : -1;
      const row = Math.floor(i / 2);
      const z = 0.56 - row * 0.56;
      // Back, middle and front one after the other, and the two sides by turns: four feet are always down.
      const c = g.s / STRIDE + row / 3 + (i % 2) * 0.5;
      const u = c - Math.floor(c);
      const swing = clamp((u - DUTY) / (1 - DUTY));
      // While it is down a foot stays on the stone where it came down.
      const down = (n: number) =>
        (n - row / 3 - (i % 2) * 0.5 + DUTY / 2) * STRIDE + z;
      const s = mix(
        down(Math.floor(c)),
        down(Math.floor(c) + 1),
        swing * swing * (3 - 2 * swing),
      );
      const [q, w] = [on(l, s + 0.15), on(l, s - 0.15)];
      const dir = Math.atan2(q[0] - w[0], q[2] - w[2]);
      const fx = (q[0] + w[0]) / 2 + Math.cos(dir) * side * 0.4;
      const fz = (q[2] + w[2]) / 2 - Math.sin(dir) * side * 0.4;
      const foot = new THREE.Vector3(
        fx,
        ground(fx, fz) + 0.03 + Math.sin(swing * Math.PI) * 0.15 * k,
        fz,
      );
      const hip = new THREE.Vector3(side * 0.27, 0.7, z).applyMatrix4(body);
      foot.lerp(hip, 1 - k);
      const knee = hip
        .clone()
        .lerp(foot, 0.42)
        .add(
          new THREE.Vector3(
            cos * side * 0.13,
            0.1,
            -sin * side * 0.13,
          ).multiplyScalar(k),
        );
      this.bone("thigh", hip, knee, k);
      this.bone("shin", knee, foot, k);
    }
    const c = g.s - BEHIND;
    const [tub, face] = this.lay(l, c + 0.5, c - 0.5, k);
    this.herds.cart.put(tub);
    for (const s of [-1, 1])
      this.with("rolls", tub, s * 0.44, 0.4, -0.12, (g.s / 0.4) % TAU);
    const full = this.load(v, g);
    if (full > 0.03) {
      this.q
        .makeScale(0.5 + full * 0.5, full, 0.5 + full * 0.5)
        .setPosition(0, 0.6 + full * 0.08, -0.12);
      this.herds.heap.put(this.m.multiplyMatrices(tub, this.q));
    }
    this.ride(
      `driver ${v.id}`,
      "goblin",
      tub,
      0,
      0.77,
      0.6,
      face,
      "holds",
      t,
      k,
    );
  }
  private steam(v: Vehicle, g: Going, t: number, k: number) {
    const [m, yaw] = this.lay(v.loop, g.s + 0.4, g.s - 0.4, k);
    // It shakes, more so when it isn't allowed to go.
    m.elements[13] += Math.sin(t * 31 + v.seed) * (g.v ? 0.006 : 0.012);
    this.herds.steamer.put(m);
    for (const s of [-1, 1])
      this.with("spokes", m, s * 0.4, 0.42, 0, (g.s / 0.42) % TAU);
    this.with("gyro", m, 0, 1.12, 0.02, 0.25, (t * 9 + v.seed) % TAU);
    this.smoke(m, 0, 1.55, 0.3, t + v.seed, g, v.loop);
    this.ride(`gnome ${v.id}`, "gnome", m, 0, 0.44, -0.3, yaw, "stands", t, k);
  }
  private one(v: Vehicle, g: Going, t: number, k: number) {
    const [m, yaw] = this.lay(v.loop, g.s + 0.3, g.s - 0.3, k);
    // The seat swings forward when it brakes and back when it starts.
    const rock = Math.sin(t * 2.1 + v.seed) * 0.05 * (g.v ? 1 : 2);
    this.with("great", m, 0, 0.92, 0, (g.s / 0.92) % TAU);
    this.q.makeRotationX(rock).setPosition(0, 0.92, 0);
    const seat = m
      .clone()
      .multiply(this.q)
      .multiply(new THREE.Matrix4().makeTranslation(0, -0.86, 0));
    this.herds.inOne.put(seat);
    for (const s of [-1, 1])
      this.with("gyro", seat, s * 0.3, 0.5, 0.08, 0, (s * t * 11) % TAU, 0.8);
    this.smoke(seat, 0.25, 0.95, -0.64, t + v.seed, g, v.loop);
    this.ride(
      `gnome ${v.id}`,
      "gnome",
      seat,
      0,
      0.52,
      -0.14,
      yaw,
      "holds",
      t,
      k * 0.96,
    );
  }
  /** Four puffs that rise, grow and are gone. They stay behind where it was. */
  private smoke(
    m: THREE.Matrix4,
    x: number,
    y: number,
    z: number,
    t: number,
    g: Going,
    _: Loop,
  ) {
    const o = new THREE.Vector3(x, y, z).applyMatrix4(m);
    const back = new THREE.Vector3(
      m.elements[8],
      0,
      m.elements[10],
    ).normalize();
    for (let i = 0; i < 4; i++) {
      const f = (t * 0.7 + i / 4) % 1;
      const r = (0.05 + f * 0.13) * smooth(1, 0.55, f);
      this.q
        .makeScale(r, r, r)
        .setPosition(
          o.x - back.x * g.v * f * 0.8,
          o.y + f * 0.8,
          o.z - back.z * g.v * f * 0.8,
        );
      this.herds.puff.put(this.q);
    }
  }
  private bus(v: Vehicle, g: Going, t: number, k: number) {
    const id = `bus ${v.nth}`;
    const shape = this.who(id, "troll");
    const big = 1.16;
    const size = SIZE * BODY.troll * big * k;
    const [q, w] = [on(v.loop, g.s + 0.4), on(v.loop, g.s - 0.4)];
    const face = Math.atan2(q[0] - w[0], q[2] - w[2]);
    const p = on(v.loop, g.s);
    const at = new THREE.Vector3(p[0], p[1] + 0.05, p[2]);
    const stride = strideOf(
      shape.build,
      PACE.bus.v / (SIZE * BODY.troll * big),
    );
    const cycle = g.s / (stride * size);
    const pose = g.v
      ? walkOf(shape.build, cycle, { stride })
      : poseOf(shape.build, "stand", t);
    this.riders.push({
      shape,
      at,
      face,
      pose,
      size: size * shape.tall,
      prop: null,
      up: false,
    });
    // It sways with every step, and those on it hold on.
    const sway = g.v ? Math.sin(cycle * TAU) * 0.035 : 0;
    const f =
      (size * shape.tall * (shape.build.hip + shape.build.spine)) / 1.78;
    const m = new THREE.Matrix4()
      .makeRotationFromEuler(new THREE.Euler(0, face, sway, "YXZ"))
      .scale(new THREE.Vector3(f, f, f))
      .setPosition(at.x, at.y - 0.3 * f, at.z);
    this.herds.howdah.put(m);
    const folk: People[] = [
      "human",
      "goblin",
      "gnome",
      "dwarf",
      "goblin",
      "gnome",
    ];
    for (let i = 0; i < 3; i++) {
      const n = i + v.nth * 3;
      this.ride(
        `fare ${n}`,
        folk[n % 6],
        m,
        (i - 1) * 0.33,
        2.04,
        -0.5,
        face + (i - 1) * 0.3,
        "sits",
        t,
        k,
        i === 1 ? "bag" : null,
      );
    }
  }
  private snails(v: Vehicle, g: Going, t: number, k: number) {
    for (let i = 0; i < 5; i++) {
      const s = g.s - i * 1.25;
      // The foot goes forward, and the house comes after.
      const wave = Math.sin(t * 1.6 + i * 1.1) * (g.v ? 1 : 0.25);
      const [m, yaw] = this.lay(
        v.loop,
        s + 0.3,
        s - 0.3,
        k * (1.06 - (i % 3) * 0.08),
      );
      this.q.makeScale(1 - wave * 0.05, 1 - wave * 0.08, 1 + wave * 0.12);
      this.herds.slug.put(this.m.multiplyMatrices(m, this.q));
      this.with("shell", m, 0, 0, wave * 0.04, wave * 0.06);
      const [trail] = this.lay(v.loop, s - 0.35, s - 1.15, k);
      this.herds.shine.put(trail);
      // Somebody small has the best seat of all.
      if (!i)
        this.ride(
          "lettuce",
          "goblin",
          m,
          0,
          0.9,
          -0.1,
          yaw,
          "sits",
          t,
          k * 0.72,
          "brolly",
        );
    }
    // And somebody comes after, for what they left out.
    const p = on(v.loop, g.s - 6.1);
    const [q, w] = [on(v.loop, g.s - 5.7), on(v.loop, g.s - 6.5)];
    const shape = this.who("snail warden", "gnome");
    const size = SIZE * BODY.gnome * shape.tall * k;
    this.riders.push({
      ...{
        shape,
        at: new THREE.Vector3(p[0], p[1] + 0.05, p[2]),
        size,
        prop: "brush",
        up: false,
      },
      ...{
        face: Math.atan2(q[0] - w[0], q[2] - w[2]),
        pose: poseOf(shape.build, "brush", t),
      },
    });
  }
  private forge(v: Vehicle, g: Going, t: number, k: number) {
    const [m, face] = this.lay(v.loop, g.s + 1.2, g.s - 1.2, k);
    const step = (g.s / 0.55) * Math.PI;
    m.elements[13] += Math.sin(step * 2) * 0.02 * clamp(g.v);
    this.herds.forge.put(m);
    this.smoke(m, 0, 1.45, -0.08, t, g, v.loop);
    for (const i of [1, -1]) {
      const shape = this.who(`pole ${i}`, "orc");
      const s = g.s + i * 1.25;
      // Both as tall as the pole is high, or the fire falls out.
      const size =
        (1.33 / (shape.build.hip + shape.build.spine + shape.build.thick[0])) *
        k;
      const stride = strideOf(shape.build, PACE.forge.v / size);
      const pose = g.v
        ? walkOf(shape.build, s / (stride * size) + (i > 0 ? 0 : 0.5), {
            stride,
            hold: "yoke",
          })
        : walkOf(shape.build, 0, { stride: 0.02, hold: "yoke" });
      // One shoulder each, and the hand on the pole.
      const off = shape.build.wide * size * 0.8;
      const at = new THREE.Vector3(off, 0, i * 1.2).applyMatrix4(m);
      at.y = ground(at.x, at.z) + 0.05;
      this.riders.push({
        ...{ shape, at, face, pose, size, prop: null, up: false },
      });
    }
  }
  destroy() {
    for (const h of Object.values(this.herds)) h.destroy();
    this.still.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.group.removeFromParent();
  }
}
/** Two steps of an umber, and how much of them each foot is on the ground. */
const STRIDE = 1.05;
const DUTY = 0.74;
