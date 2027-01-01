/**
 * What the trades of the underground city work with: crucibles, stamping hammers, half-built walking things, hot pools.
 * Like the furniture in `gear.ts` each piece stands on the floor in its own middle with its back to -z, and is made in
 * four ways. Nearly all of it runs on lava, so nearly all of it has a red window somewhere to see whether it still runs.
 */
import { dice } from "./base";
import * as g from "./gear";
import { some, styleOf, thing, type Ware } from "./gear";
import type { Kit, Stuff, V3 } from "./kit";
import { shade } from "./rock";
import { BRASS, COPPER, IRON, RUST, VERDIGRIS } from "./works";

const TAU = Math.PI * 2;
const LAVA = "#ff7a22";
const HOT = "#ffae4a";
const EMBER = "#c8401a";
const STEEL = "#aab0ba";
const BONE = "#d8ccb0";
const DARK = "#1f1a1c";
const PAPER = "#e8d9b0";

const folk = (k: Kit) => styleOf(k).folk;
/** A colour of the house, another for every `n`. */
const dye = (k: Kit, n = 0) => some(styleOf(k).cloth, k.seed * 0.7 + n);
/** What this people makes machines of. */
const plate = (k: Kit): [Stuff, string] =>
  ({
    goblin: ["metal", RUST],
    gnome: ["metal", COPPER],
    troll: ["plain", "#87837f"],
    orc: ["metal", "#5a5358"],
  })[folk(k)] as [Stuff, string];
/** The body of a machine: patched, trimmed with brass, hewn, or strapped with iron. */
const block = (
  k: Kit,
  ...[x, y, z, w, h, d, col]: [
    ...[number, number, number, number, number, number],
    string?,
  ]
) => {
  const s = styleOf(k);
  if (s.folk === "goblin") {
    k.box("metal", x, y, z, w, h, d, col ?? RUST);
    for (let i = 0; i < 3; i++) {
      const [a, b] = [dice(w * 9 + i), dice(h * 7 + i * 3)];
      k.box(
        "plain",
        x + (a - 0.5) * w * 0.6,
        y + b * h * 0.55,
        z + d / 2,
        w * 0.3,
        h * 0.36,
        0.05,
        some([s.wood, "#66754e", "#77705a", s.cloth[2]], w + i * 3),
      );
    }
  } else if (s.folk === "gnome") {
    k.box("plain", x, y, z, w, h, d, col ?? "#3f8780");
    for (const t of [0.02, h - 0.07])
      k.box("gold", x, y + t, z, w + 0.04, 0.05, d + 0.04, BRASS);
  } else if (s.folk === "troll") {
    k.box("plain", x, y, z, w, h, d, col ?? "#77706c", 0, 0.94);
  } else {
    k.box("metal", x, y, z, w, h, d, col ?? "#5a5358");
    for (const t of [-0.34, 0.34])
      k.box("metal", x + t * w, y, z, 0.09, h + 0.02, d + 0.05, s.iron);
  }
};
/** Something upright that holds something up. */
const post = (k: Kit, x: number, z: number, h: number, r = 0.08) => {
  const s = styleOf(k);
  if (s.folk === "goblin")
    k.tube(
      "plain",
      [
        [x, 0, z],
        [x + r * 0.7, h * 0.4, z],
        [x - r * 0.5, h * 0.75, z],
        [x, h, z],
      ],
      r,
      shade(s.wood, 0.7 + dice(x * 3 + z) * 0.4),
      6,
    );
  else if (s.folk === "gnome") {
    k.drum("plain", x, 0, z, r * 0.8, h, 8, s.dark);
    k.ball("gold", x, h, z, r * 1.25, BRASS, 8);
    k.drum("gold", x, 0, z, r * 1.5, 0.08, 8, BRASS);
  } else if (s.folk === "troll")
    k.box("plain", x, 0, z, r * 3.4, h, r * 3.4, s.dark, 0, 0.72);
  else {
    k.box("metal", x, 0, z, r * 2, h, r * 2, s.iron);
    k.box("metal", x, 0, z, r * 3.6, 0.1, r * 3.6, s.iron);
  }
};
/** A panel on two posts: walls here are seldom straight enough to hang something on. */
const panel = (k: Kit, w: number, h: number, col?: string) => {
  const s = styleOf(k);
  for (const x of [-1, 1]) post(k, (x * w) / 2, -0.08, h, 0.06);
  if (s.folk === "goblin")
    for (let i = 0; i < 4; i++)
      k.box(
        i === 2 ? "metal" : "plain",
        (dice(w + i) - 0.5) * 0.12,
        0.5 + (i * (h - 0.6)) / 4,
        -0.05,
        w + 0.08,
        (h - 0.6) / 4 - 0.02,
        0.05,
        i === 2 ? RUST : shade(col ?? s.wood, 0.75 + dice(i + w) * 0.4),
      );
  else k.box("plain", 0, 0.5, -0.05, w, h - 0.6, 0.06, col ?? s.dark);
};
const dial = (k: Kit, x: number, y: number, z: number, r: number, t = 0.8) => {
  k.hoop("gold", x, y, z, r, r * 0.15, BRASS, true, 16);
  k.pane("plain", x, y, z + 0.01, r, "#f0e6cc", 16);
  k.beam(
    "plain",
    [x, y, z + 0.03],
    [x + Math.cos(t) * r * 0.75, y + Math.sin(t) * r * 0.75, z + 0.03],
    r * 0.08,
    "#c84a3a",
    4,
  );
};
const valve = (k: Kit, x: number, y: number, z: number, r: number) => {
  k.hoop("metal", x, y, z, r, r * 0.14, "#c84a3a", true, 14);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI + 0.3;
    const [c, s] = [Math.cos(a) * r, Math.sin(a) * r];
    k.beam(
      "metal",
      [x + c, y + s, z],
      [x - c, y - s, z],
      r * 0.09,
      "#c84a3a",
      4,
    );
  }
};
/** Stones, coals or whatever lies in a heap. */
const lumps = (
  k: Kit,
  ...[y, w, d, n, r, cols, stuff = "plain"]: [
    ...[number, number, number, number, number, readonly string[]],
    Stuff?,
  ]
) => {
  for (let i = 0; i < n; i++)
    k.ball(
      stuff,
      (dice(i * 1.7 + n) - 0.5) * w,
      y + dice(i * 5.1) * r * 0.5,
      (dice(i * 3.3 + n) - 0.5) * d,
      r * (0.7 + dice(i * 2.9) * 0.5),
      some(cols, i * 1.3 + n),
      6,
      0.8,
    );
};
const COALS = [LAVA, HOT, EMBER, "#5a2418"];
const ROCKS = ["#6f625e", "#7d5a48", "#5d6a70", "#8a6a3a"];
/** A lathe body that lies along x or z. */
const lying = (
  k: Kit,
  stuff: Stuff,
  pts: [at: number, r: number][],
  y: number,
  col: string,
  axis: "x" | "z" = "x",
  sides = 12,
) =>
  k.tube(
    stuff,
    pts.map(([t]): V3 => (axis === "x" ? [t, y, 0] : [0, y, t])),
    pts.map((p) => p[1]),
    col,
    sides,
  );

// ── lava, from the street to the machine ─────────────────────────────
/** A groove in the floor. One steps over it. */
export const gutter = thing("lava groove", (k: Kit, l: number = 3) => {
  const c = shade(styleOf(k).dark, 1.2);
  k.box("glow", 0, 0.01, 0, l, 0.035, 0.24, LAVA);
  for (let i = 0; i < l * 1.5; i++)
    k.box(
      "plain",
      -l / 2 + 0.3 + dice(i) * (l - 0.6),
      0.04,
      (dice(i * 3) - 0.5) * 0.12,
      0.2,
      0.012,
      0.07,
      EMBER,
    );
  for (const z of [-0.16, 0.16]) k.box("plain", 0, 0, z, l, 0.08, 0.09, c);
  for (let x = -l / 2 + 0.6; x < l / 2 - 0.3; x += 1.5)
    for (let i = 0; i < 4; i++)
      k.box("metal", x + i * 0.12, 0.08, 0, 0.05, 0.025, 0.42, IRON);
});
/** Where the house is fed. The bucket is for what the valve doesn't hold. */
export const tap = thing("lava tap", (k: Kit) => {
  panel(k, 0.8, 1.9);
  k.tube(
    "metal",
    [
      [0.2, 2.35, 0.06],
      [0.2, 1.3, 0.06],
      [0.1, 1.05, 0.1],
      [0, 1, 0.24],
      [0, 0.86, 0.28],
    ],
    0.09,
    plate(k)[1],
    8,
  );
  for (const y of [1.45, 1.8]) {
    k.box("gold", 0.2, y, 0.13, 0.16, 0.24, 0.05, BRASS);
    k.box("glow", 0.2, y + 0.03, 0.16, 0.09, 0.18, 0.03, HOT);
  }
  valve(k, -0.18, 1.35, 0.1, 0.19);
  k.beam("glow", [0, 0.42, 0.28], [0, 0.87, 0.28], 0.025, HOT, 5);
  k.lathe(
    "metal",
    0,
    0,
    0.28,
    [
      [0.16, 0],
      [0.23, 0.4],
      [0.19, 0.4],
      [0.15, 0.1],
    ],
    10,
    IRON,
  );
  k.drum("glow", 0, 0.3, 0.28, 0.18, 0.03, 10, LAVA);
});
/** A pipe one could sleep in, if it weren't for what is in it. */
export const main = thing("lava main", (k: Kit, l: number = 3) => {
  const [stuff, c] = plate(k);
  for (const x of [-0.34, 0.34]) block(k, x * l, 0, 0, 0.3, 0.42, 0.7);
  lying(
    k,
    stuff,
    [
      [-l / 2, 0.36],
      [l / 2, 0.36],
    ],
    0.72,
    c,
  );
  for (let i = 0; i <= Math.round(l); i++)
    k.at(-l / 2 + (i * l) / Math.round(l), 0.72, 0, Math.PI / 2, () =>
      k.hoop("metal", 0, 0, 0, 0.37, 0.045, IRON, true, 14),
    );
  for (let i = 0; i < Math.round(l); i++)
    k.at(-l / 2 + ((i + 0.5) * l) / Math.round(l), 0.72, 0.32, 0, () => {
      k.hoop("gold", 0, 0, 0.03, 0.17, 0.035, BRASS, true, 14);
      k.pane("glow", 0, 0, 0.055, 0.16, LAVA, 14);
    });
  valve(k, l * 0.18, 1.32, 0, 0.2);
  k.drum("metal", l * 0.18, 1, 0, 0.05, 0.16, 6, IRON);
});
/** Shut the red one, open the red one, never touch the red one. */
export const valves = thing(
  "valve board",
  (k: Kit, w: number = 2, seed: number = 1) => {
    panel(k, w, 2.1);
    const n = Math.round(w / 0.55);
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + ((i + 0.5) * w) / n;
      const col = some([COPPER, VERDIGRIS, IRON], seed + i);
      k.beam("metal", [x, 0, 0.04], [x, 2.05, 0.04], 0.055, col, 7);
      const y = 0.95 + dice(seed + i * 3) * 0.35;
      if (dice(seed + i * 7) > 0.35) valve(k, x, y, 0.14, 0.17);
      else k.box("glow", x, y - 0.1, 0.09, 0.09, 0.3, 0.04, HOT);
      dial(k, x, 1.68, 0.13, 0.13, dice(seed + i) * 3);
    }
  },
);

// ── out of the rock, and to pieces ───────────────────────────────────
/** The back of the house is the mountain, and somebody has started on it. */
export const rockface = thing(
  "rock face",
  (k: Kit, w: number = 3, seed: number = 1) => {
    const n = Math.round(w / 0.5);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < 3; j++) {
        const r = 0.52 - j * 0.07 + dice(seed + i * 3 + j) * 0.1;
        k.ball(
          "plain",
          -w / 2 + 0.55 + (i * (w - 1.1)) / Math.max(1, n - 1),
          Math.max(r * 1.05, 0.42 + j * 0.72),
          -0.08 - j * 0.12 + dice(seed + i + j * 5) * 0.16,
          r,
          shade("#6a5a58", 0.7 + dice(i * 7 + j) * 0.5),
          7,
          1.05,
        );
      }
    for (let i = 0; i < w * 3; i++) {
      const [x, y] = [
        (dice(seed + i * 2.3) - 0.5) * (w - 0.7),
        0.3 + dice(seed + i * 4.1) * 1.6,
      ];
      const z = 0.4 - y * 0.1;
      if (i % 3 === 0) g.gem(k, x, y, z, seed);
      else
        k.ball(
          "metal",
          x,
          y,
          z - 0.02,
          0.09,
          some([COPPER, BRASS, STEEL], seed + i),
          5,
        );
    }
    k.beam(
      "plain",
      [w * 0.22, 0.02, 0.55],
      [w * 0.16, 1, 0.42],
      0.035,
      "#5c5348",
    );
    k.tube(
      "metal",
      [
        [w * 0.16 - 0.3, 0.88, 0.44],
        [w * 0.16, 1.02, 0.42],
        [w * 0.16 + 0.3, 0.9, 0.4],
      ],
      [0.01, 0.045, 0.01],
      STEEL,
      5,
    );
  },
);
/** A heap that lies on the floor and not in it. */
export const ore = thing(
  "ore heap",
  (k: Kit, size: number = 1, n: number = 1) =>
    k.at(0, 0.08, 0, 0, () => g.ore(k, size, n)),
);
/** Down there it is warm. The bucket brings up what the picks have loosened. */
export const shaft = thing("pit head", (k: Kit, r: number = 0.95) => {
  const s = styleOf(k);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    k.at(Math.sin(a) * r, 0, Math.cos(a) * r, a, () =>
      k.box(
        "plain",
        0,
        0,
        0,
        r * 0.5,
        0.26 + dice(i) * 0.1,
        0.3,
        shade("#77706c", 0.75 + dice(i * 3) * 0.4),
        0,
        0.9,
      ),
    );
  }
  k.drum("plain", 0, 0.01, 0, r * 0.9, 0.02, 16, "#140c0c");
  k.drum("glow", 0, 0.03, 0, r * 0.42, 0.01, 12, "#7a2410");
  for (const x of [-1, 1]) post(k, x * (r + 0.28), 0, 2.1, 0.08);
  lying(
    k,
    "plain",
    [
      [-r - 0.2, 0.13],
      [r + 0.2, 0.13],
    ],
    1.95,
    s.wood,
  );
  for (let i = -2; i < 3; i++)
    k.at(i * 0.08, 1.95, 0, Math.PI / 2, () =>
      k.hoop("plain", 0, 0, 0, 0.16, 0.03, "#d8c7a2", true, 10),
    );
  k.beam("plain", [0, 1.2, 0.14], [0, 1.95, 0.14], 0.025, "#d8c7a2");
  k.lathe(
    "metal",
    0,
    0.72,
    0.14,
    [
      [0.2, 0],
      [0.29, 0.46],
      [0.24, 0.46],
      [0.18, 0.1],
    ],
    10,
    plate(k)[1],
  );
  k.at(0, 1.05, 0.14, 0, () => lumps(k, 0, 0.3, 0.3, 5, 0.1, ROCKS));
  k.at(r + 0.42, 1.95, 0, Math.PI / 2, () =>
    k.gear("metal", 0.4, 0.05, 12, s.folk === "gnome" ? BRASS : IRON, 4),
  );
});
/** For rock that doesn't listen to a pick. */
export const drill = thing("drill", (k: Kit) => {
  const [stuff, c] = plate(k);
  for (const x of [-0.42, 0.42])
    for (const z of [-0.95, -0.2])
      k.at(x, 0.26, z, Math.PI / 2, () =>
        k.gear("metal", 0.26, 0.05, 10, IRON, 4),
      );
  block(k, 0, 0.3, -0.6, 0.66, 0.24, 1.3);
  lying(
    k,
    stuff,
    [
      [-1.25, 0.3],
      [-1.15, 0.42],
      [0, 0.42],
      [0.1, 0.34],
    ],
    0.95,
    c,
    "z",
    12,
  );
  lying(
    k,
    "metal",
    [
      [0.1, 0.4],
      [0.5, 0.3],
      [1.25, 0.02],
    ],
    0.95,
    STEEL,
    "z",
    8,
  );
  k.tube(
    "metal",
    Array.from({ length: 25 }, (_, i): V3 => {
      const [t, a] = [i / 24, (i / 24) * TAU * 3];
      const r = 0.43 * (1 - t) + 0.03;
      return [Math.cos(a) * r, 0.95 + Math.sin(a) * r, 0.14 + t * 1.05];
    }),
    0.04,
    BRASS,
    5,
  );
  k.drum("metal", 0, 1.3, -0.85, 0.1, 0.55, 8, IRON);
  for (const x of [-0.43, 0.43])
    k.box("glow", x, 0.85, -0.6, 0.03, 0.18, 0.4, LAVA);
  k.beam("metal", [-0.35, 1.1, -1.3], [0.35, 1.1, -1.3], 0.035, BRASS);
});
/** Hammers that go up one after the other and come down at once, or the other way round when the shaft is worn. */
export const stampers = thing(
  "stamping hammers",
  (k: Kit, n: number = 4, seed: number = 1) => {
    const w = n * 0.66 + 0.3;
    for (const x of [-1, 1]) post(k, x * (w / 2 + 0.12), -0.1, 2.6, 0.11);
    k.box("plain", 0, 2.45, -0.1, w + 0.5, 0.2, 0.3, styleOf(k).wood);
    lying(
      k,
      "metal",
      [
        [-w / 2 - 0.35, 0.06],
        [w / 2 + 0.35, 0.06],
      ],
      1.95,
      IRON,
    );
    k.at(w / 2 + 0.36, 1.95, 0, Math.PI / 2, () =>
      k.gear("metal", 0.46, 0.06, 14, some([BRASS, COPPER], seed), 5),
    );
    block(k, 0, 0, 0.1, w, 0.42, 0.9);
    k.box("plain", 0, 0.4, 0.1, w - 0.12, 0.05, 0.76, "#3a3432");
    k.at(0, 0.46, 0.2, 0, () => lumps(k, 0, w - 0.4, 0.5, n * 5, 0.09, ROCKS));
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + ((i + 0.5) * w) / n;
      const up = ((i * 2) % n) * (0.62 / n);
      k.box("plain", x, 0.9 + up, -0.02, 0.13, 1.55, 0.13, styleOf(k).wood);
      k.box("metal", x, 0.5 + up, -0.02, 0.4, 0.44, 0.44, "#8f97a4", 0, 0.9);
      k.box("metal", x, 0.62 + up, -0.02, 0.43, 0.09, 0.47, IRON);
      k.box("gold", x, 1.86 + up * 0.4, 0.09, 0.2, 0.14, 0.2, BRASS);
      if (!up)
        for (const a of [-0.24, 0, 0.24])
          k.beam(
            "glow",
            [x + a, 0.52, 0.26],
            [x + a * 1.9, 0.72, 0.5],
            0.012,
            HOT,
            3,
          );
    }
  },
);
/** Two stones that chase each other round a pan. */
export const millstones = thing("mill stones", (k: Kit, r: number = 1.1) => {
  const [stuff, c] = plate(k);
  k.lathe(
    stuff,
    0,
    0,
    0,
    [
      [r, 0],
      [r * 1.08, 0.46],
      [r * 0.98, 0.46],
      [r * 0.94, 0.28],
      [0, 0.28],
    ],
    20,
    c,
  );
  k.drum("plain", 0, 0.28, 0, r * 0.92, 0.03, 18, "#a98a5a");
  k.at(0, 0, 0, 0.5, () => {
    for (const x of [-1, 1]) {
      const at: [number, number][] = [
        [x * 0.26, 0.5],
        [x * 0.32, 0.56],
        [x * 0.66, 0.56],
        [x * 0.72, 0.5],
      ];
      lying(k, "plain", at, 0.88, "#a59d90", "x", 18);
      k.at(x * 0.73, 0.88, 0, (x * Math.PI) / 2, () =>
        k.hoop("metal", 0, 0, 0, 0.18, 0.05, IRON, true, 12),
      );
    }
    k.beam("metal", [-0.95, 0.88, 0], [0.95, 0.88, 0], 0.06, IRON, 7);
  });
  k.drum("metal", 0, 0.2, 0, 0.09, 2.1, 8, IRON);
  k.hoop("gold", 0, 2, 0, 0.5, 0.06, BRASS, false, 22);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    k.beam(
      "gold",
      [0, 2, 0],
      [Math.sin(a) * 0.62, 2, Math.cos(a) * 0.62],
      0.03,
      BRASS,
      4,
    );
  }
});
export const hopper = thing("hopper", (k: Kit, seed: number = 1) => {
  const [stuff, c] = plate(k);
  for (const x of [-0.55, 0.55])
    for (const z of [-0.5, 0.45]) post(k, x, z, 1.75, 0.06);
  k.lathe(
    stuff,
    0,
    0,
    0,
    [
      [0.14, 0.95],
      [0.8, 1.7],
      [0.84, 2.1],
      [0.72, 2.1],
      [0.6, 1.75],
    ],
    4,
    c,
    0,
    Math.PI / 4,
  );
  k.at(0, 1.9, 0, 0, () => lumps(k, 0, 0.75, 0.75, 14, 0.17, ROCKS));
  k.box("metal", 0, 0.82, 0.06, 0.28, 0.16, 0.34, IRON);
  k.at(0, 0, 0.05, 0, () => {
    const col = some(["#a08a5a", "#8a7458"], seed);
    k.drum("plain", 0, 0, 0, 0.3, 0.6, 9, col, 0, 0.85);
    k.ball("plain", 0, 0.58, 0, 0.24, "#7d5a48", 8, 0.7);
  });
});
/** It shakes. What is worth something falls through first, or last. */
export const sieve = thing("shaking sieve", (k: Kit, seed: number = 1) => {
  for (const x of [-0.85, 0.85])
    for (const z of [-0.32, 0.32])
      for (let i = 0; i < 4; i++)
        k.hoop("metal", x, 0.12 + i * 0.13, z, 0.09, 0.025, STEEL, false, 9);
  k.quad(
    "metal",
    [
      [-0.95, 1.05, 0.4],
      [0.95, 0.66, 0.4],
      [0.95, 0.66, -0.4],
      [-0.95, 1.05, -0.4],
    ],
    "#4a4644",
  );
  for (let i = 0; i < 9; i++) {
    const x = -0.85 + i * 0.21;
    const y = 1.03 - (x + 0.95) * 0.205;
    k.beam("metal", [x, y + 0.03, -0.4], [x, y + 0.03, 0.4], 0.015, STEEL, 4);
    k.ball(
      "plain",
      x,
      y + 0.08,
      (dice(seed + i) - 0.5) * 0.6,
      0.08,
      some(ROCKS, seed + i),
      6,
    );
  }
  for (const z of [-0.42, 0.42])
    k.beam("plain", [-1, 1.1, z], [1, 0.7, z], 0.07, styleOf(k).wood, 4);
  for (let i = 0; i < 3; i++) {
    k.box("plain", -0.5 + i * 0.5, 0, 0, 0.42, 0.3, 0.6, styleOf(k).dark);
    k.at(-0.5 + i * 0.5, 0.3, 0, 0, () =>
      lumps(k, 0, 0.26, 0.4, 5, 0.08, [
        some([COPPER, "#7fd8ff", STEEL, BRASS, "#c99aff"], seed + i * 3),
      ]),
    );
  }
});

// ── hot metal ────────────────────────────────────────────────────────
/** A pot as big as a cook, on an arm, and it pours. */
export const crucible = thing("crucible", (k: Kit) => {
  const [stuff, c] = plate(k);
  for (const x of [-1, 1]) {
    post(k, x * 0.95, -0.05, 2, 0.12);
    k.beam("metal", [x * 0.5, 1.45, 0], [x * 0.98, 1.45, -0.05], 0.09, IRON);
  }
  k.beam("metal", [-1.05, 2.02, -0.05], [1.05, 2.02, -0.05], 0.08, IRON, 6);
  k.tube(
    stuff,
    [
      [0, 1, -0.32],
      [0, 1.06, -0.28],
      [0, 1.3, -0.1],
      [0, 1.72, 0.2],
    ],
    [0.26, 0.42, 0.55, 0.5],
    c,
    14,
  );
  k.tube(
    "glow",
    [
      [0, 1.64, 0.14],
      [0, 1.74, 0.215],
    ],
    0.42,
    HOT,
    14,
  );
  k.tube(
    "glow",
    [
      [0, 1.5, 0.55],
      [0, 1.34, 0.68],
      [0, 0.9, 0.74],
      [0, 0.3, 0.74],
    ],
    [0.1, 0.08, 0.06, 0.06],
    HOT,
    7,
  );
  k.at(1.12, 1.45, -0.05, Math.PI / 2, () =>
    k.gear("gold", 0.42, 0.05, 12, BRASS, 4),
  );
  block(k, 0, 0, 0.78, 1.1, 0.26, 0.5, "#4a4644");
  k.box("glow", 0, 0.25, 0.78, 0.92, 0.03, 0.34, LAVA);
});
/** Shapes in the floor, some just filled. */
export const moulds = thing(
  "moulds",
  (k: Kit, n: number = 4, m: number = 2) => {
    k.box("plain", 0, 0, 0, n * 0.52 + 0.1, 0.09, m * 0.62 + 0.1, "#4f4644");
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const age = dice(i * 3 + j * 7);
        const [stuff, col]: [Stuff, string] =
          age > 0.6
            ? ["glow", HOT]
            : age > 0.3
              ? ["glow", EMBER]
              : ["metal", STEEL];
        k.box(
          stuff,
          ...([(i - (n - 1) / 2) * 0.52, 0.085, (j - (m - 1) / 2) * 0.62] as [
            number,
            number,
            number,
          ]),
          0.36,
          0.03,
          0.44,
          col,
        );
      }
  },
);
/** What came out of the moulds, stacked by somebody who likes it neat. */
export const ingots = thing("ingot stack", (k: Kit, seed: number = 1) => {
  const col = some([STEEL, COPPER, BRASS, "#8f97a4"], seed);
  k.box("plain", 0, 0, 0, 1.15, 0.12, 0.8, styleOf(k).dark);
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 4 - j; i++)
      k.box(
        "metal",
        (i - (3 - j) / 2) * 0.27,
        0.12 + j * 0.15,
        0,
        0.25,
        0.14,
        0.68,
        shade(col, 0.85 + dice(i + j) * 0.3),
        0,
        0.8,
      );
});
/** A tower of brick with a fire in its foot and ore in its mouth. */
export const stack = thing("smelting stack", (k: Kit, r: number = 0.95) => {
  const c = {
    goblin: "#8a5236",
    gnome: "#96543f",
    troll: "#77706c",
    orc: "#54403c",
  }[folk(k)];
  k.lathe(
    "plain",
    0,
    0,
    0,
    [
      [r, 0],
      [r * 0.94, 0.9],
      [r * 0.6, 2],
      [r * 0.72, 2.5],
      [r * 0.56, 2.5],
      [r * 0.46, 2.2],
    ],
    folk(k) === "troll" ? 7 : 12,
    c,
  );
  k.drum("glow", 0, 2.28, 0, r * 0.5, 0.03, 12, LAVA);
  for (const [y, q] of [
    [0.5, 0.97],
    [1.2, 0.86],
    [1.8, 0.67],
  ])
    k.hoop("metal", 0, y, 0, r * q, 0.045, IRON, false, 20);
  for (const a of [-0.75, 0, 0.75])
    k.at(Math.sin(a) * r * 0.9, 0.12, Math.cos(a) * r * 0.9, a, () => {
      k.box("metal", 0, 0, 0, 0.44, 0.5, 0.2, IRON);
      k.box("glow", 0, 0.08, 0.09, 0.3, 0.34, 0.05, HOT);
    });
  k.box("glow", 0, 0.02, r + 0.2, 0.2, 0.04, 0.4, LAVA);
  k.tube(
    plate(k)[0],
    [
      [r + 0.45, 0, -0.2],
      [r + 0.45, 0.8, -0.2],
      [r * 0.8, 0.8, -0.1],
    ],
    0.13,
    plate(k)[1],
    8,
  );
});
/** Two rollers. What goes in thick comes out long. */
export const roller = thing("rolling mill", (k: Kit) => {
  for (const x of [-0.75, 0.75]) block(k, x, 0, 0, 0.3, 1.5, 0.6);
  for (const y of [0.68, 1.12])
    lying(
      k,
      "metal",
      [
        [-0.62, 0.2],
        [0.62, 0.2],
      ],
      y,
      STEEL,
    );
  k.box("glow", 0, 0.86, 0.5, 0.7, 0.05, 1, LAVA);
  k.box("glow", 0, 0.85, -0.45, 0.6, 0.12, 0.5, HOT);
  for (const z of [0.55, 0.95])
    k.box("metal", 0, 0, z, 0.8, 0.82, 0.08, styleOf(k).iron);
  k.at(1, 0.68, 0, Math.PI / 2, () => k.gear("metal", 0.36, 0.05, 11, BRASS));
  k.at(1, 1.32, 0, Math.PI / 2, () => k.gear("metal", 0.3, 0.05, 9, COPPER));
});
/** A hammer on a beam that a cam lifts, for whoever has no more arms. */
export const trip = thing("trip hammer", (k: Kit) => {
  const s = styleOf(k);
  for (const x of [-0.3, 0.3]) post(k, x, -0.4, 1.5, 0.09);
  k.beam("metal", [-0.4, 1.3, -0.4], [0.4, 1.3, -0.4], 0.06, IRON, 6);
  k.beam("plain", [0, 1.1, -1.15], [0, 1.62, 0.75], 0.11, s.wood, 6);
  k.box("metal", 0, 1.15, 0.72, 0.42, 0.56, 0.42, "#8f97a4");
  k.drum("plain", 0, 0, 0.72, 0.4, 0.5, 9, s.dark);
  k.box("metal", 0, 0.5, 0.72, 0.52, 0.2, 0.46, IRON);
  k.box("glow", 0, 0.7, 0.72, 0.5, 0.06, 0.12, LAVA);
  k.at(0, 0.55, -1.1, Math.PI / 2, () =>
    k.gear("metal", 0.5, 0.08, 10, BRASS, 5),
  );
  block(k, 0, 0, -1.1, 0.5, 0.22, 0.7);
});
export const quench = thing("quenching trough", (k: Kit, w: number = 1.5) => {
  block(k, 0, 0, 0, w, 0.58, 0.62);
  k.box("water", 0, 0.52, 0, w - 0.14, 0.09, 0.48, "#4fb0b8");
  for (let i = 0; i < 3; i++) {
    const x = -w * 0.28 + i * w * 0.26;
    k.beam("metal", [x, 0.5, 0], [x + 0.12, 1.05, -0.1], 0.03, STEEL, 4);
    k.beam("glow", [x - 0.02, 0.6, 0], [x + 0.03, 0.78, -0.03], 0.04, LAVA, 4);
  }
});

// ── to fight with ────────────────────────────────────────────────────
/** Blades one can walk along and sigh at. */
export const blades = thing(
  "blade wall",
  (k: Kit, w: number = 2, seed: number = 1) => {
    panel(k, w, 2.4, some(["#4a2a2c", "#3a3a48", "#4a3a2a"], seed));
    const n = Math.round(w / 0.42);
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + ((i + 0.5) * w) / n;
      const kind = Math.floor(dice(seed + i * 3) * 3);
      if (kind === 0)
        k.at(x, 0.72, 0.03, 0, () => g.blade(k, 0, 0, 0, seed + i), 3);
      else if (kind === 1) {
        k.beam("plain", [x, 0.7, 0.03], [x, 2.05, 0.03], 0.03, "#5c5348");
        for (const s of [-1, 1])
          k.tri(
            "metal",
            s > 0
              ? [
                  [x, 1.72, 0.06],
                  [x + 0.2, 1.55, 0.06],
                  [x + 0.2, 2.08, 0.06],
                ]
              : [
                  [x, 1.72, 0.06],
                  [x - 0.2, 2.08, 0.06],
                  [x - 0.2, 1.55, 0.06],
                ],
            STEEL,
          );
      } else {
        k.beam("plain", [x, 0.7, 0.03], [x, 1.7, 0.03], 0.03, "#5c5348");
        k.ball("metal", x, 1.82, 0.05, 0.15, "#77797f", 7);
        for (let j = 0; j < 5; j++) {
          const a = (j / 5) * TAU;
          k.beam(
            "metal",
            [x, 1.82, 0.05],
            [x + Math.sin(a) * 0.23, 1.82 + Math.cos(a) * 0.23, 0.08],
            0.02,
            BONE,
            3,
          );
        }
      }
    }
  },
);
/** It has lost every fight so far. */
export const dummy = thing("practice post", (k: Kit, seed: number = 1) => {
  const c = dye(k, seed);
  k.drum("plain", 0, 0, 0, 0.36, 0.1, 9, styleOf(k).dark);
  post(k, 0, 0, 1.2, 0.07);
  k.beam("plain", [-0.62, 1.2, 0], [0.62, 1.26, 0], 0.06, styleOf(k).wood);
  k.lathe(
    "plain",
    0,
    0.62,
    0,
    [
      [0.2, 0],
      [0.3, 0.25],
      [0.24, 0.72],
      [0.08, 0.8],
    ],
    9,
    "#a08a5a",
  );
  k.box("plain", 0, 0.85, 0.02, 0.5, 0.12, 0.52, c);
  k.ball("plain", 0, 1.62, 0, 0.21, "#b89a62", 9);
  for (const x of [-0.08, 0.08])
    k.box("plain", x, 1.62, 0.18, 0.06, 0.07, 0.04, DARK);
  k.lathe(
    "metal",
    0,
    1.72,
    0,
    [
      [0.23, 0],
      [0.19, 0.12],
      [0, 0.18],
    ],
    9,
    IRON,
  );
  k.beam("metal", [0.18, 1.35, 0.5], [0.02, 1.05, -0.32], 0.025, STEEL, 4);
  k.beam("gold", [0.1, 1.42, 0.4], [0.25, 1.26, 0.4], 0.025, BRASS, 4);
  k.at(-0.62, 1.2, 0.08, 0, () => {
    k.pane("plain", 0, 0, 0.03, 0.27, c, 12);
    k.hoop("metal", 0, 0, 0.02, 0.27, 0.035, IRON, true, 14);
  });
});
/** Chalk on the floor, and one doesn't step out of it first. */
export const ringed = thing("fighting ring", (k: Kit, r: number = 1.4) => {
  k.drum("plain", 0, 0.004, 0, r, 0.016, 26, "#9a8258");
  k.hoop("plain", 0, 0.025, 0, r, 0.045, dye(k, 2), false, 30);
  k.hoop("plain", 0, 0.02, 0, r * 0.3, 0.02, "#e8d9b0", false, 18);
});
export const target = thing("target", (k: Kit, seed: number = 1) => {
  for (const x of [-0.4, 0.4])
    k.beam("plain", [x, 0, 0.1], [x * 0.4, 1.9, -0.05], 0.045, styleOf(k).dark);
  k.beam("plain", [0, 0, -0.6], [0, 1.7, -0.08], 0.045, styleOf(k).dark);
  for (const [i, r] of [0.56, 0.4, 0.25, 0.1].entries()) {
    k.at(0, 1.15, 0, 0, () =>
      k.pane(
        "plain",
        0,
        0,
        0.05 + i * 0.012,
        r,
        i % 2 ? "#e8d9b0" : i ? "#c84a3a" : dye(k, 1),
        18,
      ),
    );
  }
  k.at(0, 1.15, 0, 0, () =>
    k.hoop("plain", 0, 0, 0, 0.56, 0.07, "#a08a5a", true, 18),
  );
  for (let i = 0; i < 4; i++) {
    const [x, y] = [
      (dice(seed + i) - 0.5) * 0.8,
      1.15 + (dice(seed * 3 + i) - 0.5) * 0.7,
    ];
    k.beam("plain", [x, y, 0.06], [x * 1.1, y + 0.08, 0.5], 0.014, BONE, 4);
    k.box("plain", x * 1.1, y + 0.04, 0.46, 0.08, 0.08, 0.1, "#c8342e");
  }
});
/** For sieges, and for neighbours. */
export const bigbow = thing("big crossbow", (k: Kit) => {
  const s = styleOf(k);
  for (const x of [-0.45, 0.45])
    k.at(x, 0.3, -0.35, Math.PI / 2, () =>
      k.gear("metal", 0.3, 0.05, 8, s.iron, 6),
    );
  for (const x of [-0.3, 0.3])
    k.beam("plain", [x, 0, 0.55], [x * 0.3, 0.85, 0], 0.05, s.dark);
  k.beam("plain", [0, 0.7, -0.95], [0, 1.05, 0.95], 0.1, s.wood, 6);
  k.tube(
    "metal",
    [
      [-0.95, 1, 0.3],
      [-0.55, 1.02, 0.68],
      [0, 1.02, 0.8],
      [0.55, 1.02, 0.68],
      [0.95, 1, 0.3],
    ],
    [0.03, 0.06, 0.08, 0.06, 0.03],
    STEEL,
    6,
  );
  for (const x of [-0.95, 0.95])
    k.beam("plain", [x, 1, 0.3], [0, 0.92, -0.45], 0.015, "#e8d9b0", 3);
  k.beam("plain", [0, 0.96, -0.45], [0, 1.2, 1.05], 0.03, "#5c5348");
  k.lathe(
    "metal",
    0,
    1.12,
    1.02,
    [
      [0.07, 0],
      [0, 0.24],
    ],
    4,
    STEEL,
  );
});

// ── things that walk, nearly ─────────────────────────────────────────
/** `stage`: 0 has only legs, 1 has a body and no idea, 2 looks at you. */
export const walker = thing(
  "walking thing",
  (k: Kit, stage: number = 2, seed: number = 1, size: number = 1) => {
    k.at(
      0,
      0,
      0,
      0,
      () => {
        const legs = some([2, 4, 6, 4], seed);
        const col =
          folk(k) === "troll"
            ? some(["#87837f", "#6c6a6a"], seed)
            : some([RUST, COPPER, BRASS, "#5f8a86", "#8f97a4"], seed * 3);
        k.box("plain", 0, 0, 0, 0.95, 0.07, 0.95, styleOf(k).dark);
        for (let i = 0; i < legs; i++) {
          const a = ((i + 0.5) / legs) * TAU + (legs === 2 ? 0 : 0.2);
          const [x, z] = [Math.sin(a), Math.cos(a)];
          k.tube(
            "metal",
            [
              [x * 0.2, 0.78, z * 0.2],
              [x * 0.44, 0.62, z * 0.4],
              [x * 0.34, 0.12, z * 0.34],
            ],
            [0.06, 0.045, 0.045],
            IRON,
            6,
          );
          k.ball("gold", x * 0.44, 0.62, z * 0.4, 0.07, BRASS, 7);
          k.box("metal", x * 0.36, 0.07, z * 0.36, 0.17, 0.07, 0.2, IRON);
        }
        k.at(0, 0.8, 0, 0, () =>
          k.gear("gold", 0.24, 0.05, 9, some([BRASS, COPPER], seed)),
        );
        if (stage < 1) {
          for (const x of [-0.16, 0, 0.14])
            k.tube(
              "metal",
              [
                [x, 0.8, 0],
                [x * 1.6, 1.1, 0.05],
                [x * 2.4, 0.98, 0.16],
              ],
              0.018,
              some(styleOf(k).cloth, seed + x),
              4,
            );
          return;
        }
        const tall = dice(seed * 5) > 0.5;
        if (tall) k.drum("metal", 0, 0.74, 0, 0.3, 0.56, 10, col, 0, 0.86);
        else k.ball("metal", 0, 1.02, 0, 0.36, col, 12, 0.8);
        k.box("gold", 0, 0.98, 0.3, 0.2, 0.2, 0.07, BRASS);
        k.box("glow", 0, 1.02, 0.335, 0.12, 0.12, 0.03, stage > 1 ? HOT : DARK);
        if (stage < 2) {
          k.at(0.02, 1.38, 0, 0.4, () =>
            k.gear("gold", 0.16, 0.035, 8, BRASS, 4),
          );
          k.beam("metal", [0, 1.2, 0], [0, 1.4, 0], 0.03, IRON);
          return;
        }
        k.drum("metal", 0, 1.28, 0, 0.1, 0.1, 8, IRON);
        k.box("metal", 0, 1.36, 0, 0.42, 0.3, 0.32, col, 0, 0.85);
        const eyes = dice(seed * 7) > 0.4 ? [-0.1, 0.1] : [0];
        for (const x of eyes) {
          k.hoop("gold", x, 1.52, 0.17, 0.075, 0.02, BRASS, true, 10);
          k.pane("glow", x, 1.52, 0.18, 0.07, "#c8f05a", 10);
        }
        k.beam("metal", [0.12, 1.64, 0], [0.18, 1.86, -0.04], 0.014, IRON, 4);
        k.ball("glow", 0.18, 1.88, -0.04, 0.04, "#ff5a3a", 6);
        // The key it is wound up with.
        k.beam("gold", [0, 1.05, -0.3], [0, 1.05, -0.45], 0.03, BRASS);
        for (const x of [-0.09, 0.09])
          k.at(x, 1.05, -0.47, 0, () =>
            k.hoop("gold", 0, 0, 0, 0.08, 0.02, BRASS, true, 9),
          );
      },
      size,
    );
  },
);
/** Whatever is too heavy hangs here until somebody knows what it is for. */
export const crane = thing(
  "shop crane",
  (k: Kit, l: number = 1.6, seed: number = 1) => {
    k.at(-l / 2, 0, 0, 0, () => {
      post(k, 0, 0, 2.7, 0.12);
      k.beam("metal", [0, 2.5, 0], [l, 2.62, 0], 0.08, plate(k)[1], 6);
      k.beam("metal", [0, 1.75, 0], [l * 0.6, 2.54, 0], 0.05, IRON);
      for (let i = 0; i < 9; i++)
        k.at(l * 0.85, 2.5 - i * 0.12, 0, i % 2 ? 1.57 : 0, () =>
          k.hoop("metal", 0, 0, 0, 0.055, 0.016, "#8f97a4", true, 7),
        );
      k.at(l * 0.85, 0.72, 0, 0.3, () => {
        block(k, 0, 0, 0, 0.6, 0.5, 0.42);
        for (const x of [-0.18, 0, 0.18])
          k.drum("metal", x, 0.5, 0, 0.08, 0.18, 8, some([BRASS, COPPER], x));
        k.at(0, 0.24, 0.24, 0, () =>
          k.gear("gold", 0.2, 0.04, 9, some([BRASS, "#9aa0a8"], seed), 4),
        );
      });
      block(k, 0.05, 0, 0, 0.6, 0.35, 0.6);
    });
  },
);
/** Which one goes off? */
export const clocks = thing(
  "wall of clocks",
  (k: Kit, w: number = 1.8, seed: number = 1) => {
    panel(k, w, 2.3);
    for (let i = 0; i < Math.round(w * 4); i++) {
      const [x, y] = [
        -w / 2 + 0.25 + ((i % Math.round(w * 2)) * (w - 0.45)) / (w * 2 - 1),
        i < w * 2 ? 1.86 : 1.25,
      ];
      const r = 0.13 + dice(seed + i) * 0.08;
      dial(
        k,
        x,
        y + dice(seed + i * 3) * 0.12,
        0.06,
        r,
        dice(seed + i * 7) * 6,
      );
      if (i >= w * 2 && i % 2) {
        k.beam(
          "gold",
          [x, y - r, 0.06],
          [x + 0.06, y - 0.5, 0.06],
          0.012,
          BRASS,
        );
        k.ball("gold", x + 0.06, y - 0.52, 0.06, 0.055, BRASS, 7);
      }
    }
  },
);

// ── glass and stones that shine ──────────────────────────────────────
/** Three mouths, all hungry. */
export const glassoven = thing("glass furnace", (k: Kit, r: number = 1) => {
  const c = {
    goblin: "#9a6b4a",
    gnome: "#a5634a",
    troll: "#87837f",
    orc: "#64484a",
  }[folk(k)];
  k.lathe(
    "plain",
    0,
    0,
    0,
    [
      [r * 1.06, 0],
      [r * 1.06, 0.32],
      [r, 0.34],
      [r * 0.92, 0.95],
      [r * 0.62, 1.42],
      [r * 0.22, 1.62],
      [r * 0.2, 2.5],
      [0, 2.5],
    ],
    16,
    c,
  );
  for (const a of [-0.95, 0, 0.95])
    k.at(Math.sin(a) * r * 0.93, 0.82, Math.cos(a) * r * 0.93, a, () => {
      k.hoop("metal", 0, 0, 0.03, 0.25, 0.06, IRON, true, 14);
      k.pane("glow", 0, 0, 0.06, 0.24, HOT, 14);
      k.box("metal", 0, -0.36, 0.12, 0.5, 0.05, 0.26, IRON);
    });
  k.hoop("gold", 0, 0.34, 0, r * 1.05, 0.035, BRASS, false, 24);
});
/** One blows and turns, and doesn't sneeze. */
export const blowbench = thing("blowing bench", (k: Kit, seed: number = 1) => {
  const s = styleOf(k);
  k.box("plain", 0, 0.42, 0, 1.5, 0.08, 0.5, s.wood);
  for (const x of [-0.68, 0.68])
    for (const z of [-0.2, 0.2])
      k.box("plain", x, 0, z, 0.08, 0.44, 0.08, s.dark);
  for (const x of [-0.5, 0.5])
    k.box("metal", x, 0.5, 0.05, 0.06, 0.36, 0.5, s.iron);
  k.beam("metal", [-0.75, 0.9, 0.1], [0.75, 0.9, 0.1], 0.025, STEEL, 6);
  k.ball("glow", 0.84, 0.9, 0.1, 0.12, HOT, 10);
  k.ball(
    "glass",
    0.95,
    0.9,
    0.1,
    0.25,
    some(["#ffcf8a", "#9fe0ff", "#c8f0a0"], seed),
    14,
  );
  k.drum("plain", -0.25, 0.5, 0, 0.12, 0.2, 8, s.dark);
  for (let i = 0; i < 3; i++)
    k.beam(
      "metal",
      [-0.25, 0.55, 0],
      [-0.32 + i * 0.07, 0.95, -0.08 + i * 0.05],
      0.012,
      STEEL,
      4,
    );
});
/** Glass that got away and is waiting to be sold. */
export const bubbles = thing(
  "glass bubbles",
  (k: Kit, n: number = 7, w: number = 2, seed: number = 1) => {
    for (let i = 0; i < n; i++) {
      const [x, z] = [
        (n > 1 ? i / (n - 1) - 0.5 : 0) * w,
        (dice(seed + i) - 0.5) * 0.7,
      ];
      const r = 0.12 + dice(seed + i * 3) * 0.13;
      const y = 2.15 + dice(seed + i * 5) * 0.6;
      const c = some(
        ["#7fd8ff", "#ff9ad0", "#c8f05a", "#ffcf8a", "#c99aff"],
        seed + i,
      );
      k.beam("plain", [x, y + r, z], [x, 3.1, z], 0.008, "#d8c7a2", 3);
      k.ball("glass", x, y, z, r, c, 12);
      k.ball("glow", x, y, z, r * 0.36, shade(c, 0.7), 7);
    }
  },
);
/** Everything on it says: look with your eyes. */
export const glasstree = thing("glass tree", (k: Kit, seed: number = 1) => {
  k.drum("plain", 0, 0, 0, 0.42, 0.14, 10, styleOf(k).dark);
  k.beam("metal", [0, 0.1, 0], [0, 1.9, 0], 0.05, plate(k)[1], 7);
  for (let i = 0; i < 11; i++) {
    const [a, y] = [i * 2.4, 0.5 + i * 0.13];
    const r = 0.62 - i * 0.035;
    const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
    k.beam("metal", [0, y, 0], [x, y + 0.12, z], 0.02, IRON, 4);
    const c = some(
      ["#7fd8ff", "#ff7ab8", "#8affb0", "#ffd36a", "#c99aff"],
      seed + i,
    );
    if (i % 3) k.ball("glass", x, y + 0.02, z, 0.11, c, 9);
    else g.bottle(k, x, y + 0.13, z, seed + i);
    k.ball("glow", x, y + 0.02, z, 0.035, shade(c, 0.7), 5);
  }
});
/** Panes in all colours, in a stand, in a house where people swing hammers. */
export const panes = thing(
  "coloured panes",
  (k: Kit, w: number = 1.8, seed: number = 1) => {
    for (const x of [-1, 1]) post(k, (x * w) / 2, 0, 1.75, 0.06);
    const n = Math.round(w / 0.45);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < 3; j++) {
        const c = some(
          ["#ff7a5a", "#ffd36a", "#7fd8ff", "#8affb0", "#c99aff"],
          seed + i * 3 + j * 7,
        );
        k.box(
          "glow",
          -w / 2 + ((i + 0.5) * w) / n,
          0.3 + j * 0.47,
          0,
          w / n - 0.07,
          0.41,
          0.03,
          shade(c, 0.34),
        );
      }
    for (let j = 0; j < 4; j++)
      k.box("metal", 0, 0.25 + j * 0.47, 0, w, 0.05, 0.08, IRON);
    for (let i = 0; i <= n; i++)
      k.box("metal", -w / 2 + (i * w) / n, 0.25, 0, 0.05, 1.45, 0.08, IRON);
  },
);
/** It turns, it drips, it sings. */
export const gemwheel = thing("cutting wheel", (k: Kit, seed: number = 1) => {
  const s = styleOf(k);
  block(k, 0, 0, 0, 1.1, 0.72, 0.7);
  k.drum("metal", 0.12, 0.74, 0.02, 0.34, 0.07, 20, STEEL);
  k.drum("gold", 0.12, 0.8, 0.02, 0.06, 0.06, 8, BRASS);
  k.at(-0.42, 1.12, -0.12, 0, () =>
    k.gear("metal", 0.4, 0.05, 14, s.folk === "gnome" ? BRASS : RUST),
  );
  k.beam("metal", [-0.42, 0.7, -0.14], [-0.42, 1.12, -0.14], 0.05, IRON);
  k.beam("gold", [0.52, 0.72, -0.2], [0.52, 1.2, -0.2], 0.025, BRASS);
  k.beam("gold", [0.52, 1.18, -0.2], [0.26, 0.98, 0.1], 0.025, BRASS);
  g.gem(k, 0.25, 0.8, 0.12, seed);
  for (let i = 0; i < 4; i++)
    k.beam(
      "glow",
      [0.3, 0.86, 0.12],
      [0.42 + i * 0.05, 0.95 + i * 0.06, 0.3 + i * 0.04],
      0.008,
      "#fff0c0",
      3,
    );
  k.lathe(
    "metal",
    0.12,
    1.4,
    -0.25,
    [
      [0.03, 0],
      [0.13, 0.16],
      [0.1, 0.16],
    ],
    8,
    COPPER,
  );
  k.beam("metal", [0.12, 0.72, -0.25], [0.12, 1.4, -0.25], 0.02, IRON);
});
/** Three years from now it will be a ring for a troll. */
export const biggem = thing("great crystal", (k: Kit, seed: number = 1) => {
  const c = some(["#7fd8ff", "#ff7ab8", "#8affb0", "#c99aff"], seed);
  block(k, 0, 0, 0, 1.5, 0.35, 1.2);
  k.lathe(
    "glow",
    0,
    0.42,
    0,
    [
      [0.02, 0],
      [0.5, 0.42],
      [0.44, 1.15],
      [0, 1.65],
    ],
    6,
    shade(c, 0.5),
  );
  k.at(0, 0, 0, 0.5, () => {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      k.beam(
        "glow",
        [Math.sin(a) * 0.51, 0.84, Math.cos(a) * 0.51],
        [Math.sin(a) * 0.45, 1.57, Math.cos(a) * 0.45],
        0.012,
        "#ffffff",
        3,
      );
    }
  });
  k.hoop("gold", 0, 0.95, 0, 0.6, 0.05, BRASS, false, 24);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.78;
    k.beam(
      "gold",
      [Math.sin(a) * 0.72, 0.3, Math.cos(a) * 0.55],
      [Math.sin(a) * 0.6, 0.95, Math.cos(a) * 0.6],
      0.04,
      BRASS,
      5,
    );
  }
  k.beam("metal", [0.72, 0.3, -0.5], [0.72, 2.2, -0.5], 0.05, IRON, 6);
  k.beam("metal", [0.72, 2.1, -0.5], [0.1, 2.05, 0.1], 0.04, IRON, 6);
  k.lathe(
    "metal",
    0.08,
    1.9,
    0.12,
    [
      [0.01, 0],
      [0.06, 0.16],
      [0.06, 0.3],
    ],
    6,
    STEEL,
  );
});
export const gemcase = thing(
  "glass case",
  (k: Kit, w: number = 1.5, ware: Ware = g.gem, seed: number = 1) => {
    block(k, 0, 0, 0, w, 0.72, 0.62);
    k.box("plain", 0, 0.72, 0, w - 0.06, 0.05, 0.56, dye(k, seed));
    const n = Math.floor(w / 0.32);
    for (let i = 0; i < n; i++)
      for (const z of [-0.12, 0.14])
        ware(k, -w / 2 + ((i + 0.5) * w) / n, 0.77, z, seed + i * 3 + z);
    k.box("glass", 0, 0.77, 0, w - 0.04, 0.36, 0.54, "#dff3ff");
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        k.box(
          "gold",
          x * (w / 2 - 0.02),
          0.77,
          z * 0.27,
          0.03,
          0.38,
          0.03,
          BRASS,
        );
  },
);
/** To see whether it is a crack or a hair. */
export const lens = thing("great lens", (k: Kit, seed: number = 1) => {
  g.round(k, 0.42, 0.74);
  g.gem(k, 0, 0.74, 0.05, seed);
  k.tube(
    "gold",
    [
      [-0.45, 0, -0.15],
      [-0.45, 1.3, -0.15],
      [-0.2, 1.5, -0.05],
      [0, 1.36, 0.02],
    ],
    0.03,
    BRASS,
    6,
  );
  k.drum("gold", -0.45, 0, -0.15, 0.17, 0.05, 10, BRASS);
  k.hoop("gold", 0, 1.22, 0.06, 0.3, 0.035, BRASS, false, 20);
  k.drum("glass", 0, 1.2, 0.06, 0.28, 0.04, 18, "#bfe8ff");
});

// ── clay, wood, stone and cloth ──────────────────────────────────────
export const clay = thing("potter's wheel", (k: Kit, seed: number = 1) => {
  const s = styleOf(k);
  k.drum("plain", 0, 0.08, 0, 0.5, 0.12, 14, shade(s.wood, 0.9));
  k.drum("metal", 0, 0, 0, 0.07, 0.7, 7, IRON);
  k.drum("plain", 0, 0.68, 0, 0.36, 0.06, 14, "#8a6a58");
  k.lathe(
    "plain",
    0,
    0.74,
    0,
    [
      [0.14, 0],
      [0.24, 0.16],
      [0.15 + dice(seed) * 0.1, 0.38],
      [0.2, 0.46],
      [0.15, 0.46],
      [0.1, 0.3],
    ],
    12,
    "#a5634a",
  );
  for (const x of [-0.62, 0.62])
    k.beam("plain", [x, 0, -0.3], [x * 0.85, 0.75, -0.3], 0.05, s.dark);
  k.box("plain", 0, 0.7, -0.38, 1.24, 0.07, 0.3, s.wood);
  k.ball("plain", 0.4, 0.84, -0.38, 0.12, "#a5634a", 7, 0.7);
});
/** Somebody small could live in it, and somebody has. */
export const urn = thing(
  "great jar",
  (k: Kit, h: number = 1.4, seed: number = 1) => {
    const c = some(
      ["#a5634a", "#6f7f66", "#7c5f70", "#b08a4c", "#4f7f8a"],
      seed,
    );
    const b = shade(some([PAPER, "#4b463c", "#c84a3a"], seed + 1), 0.9);
    k.lathe(
      "plain",
      0,
      0,
      0,
      [
        [h * 0.2, 0],
        [h * 0.34, h * 0.36],
        [h * 0.36, h * 0.48],
        [h * 0.34, h * 0.6],
        [h * 0.16, h * 0.86],
        [h * 0.22, h],
        [h * 0.16, h],
        [h * 0.12, h * 0.86],
      ],
      14,
      [c, b, c, c, b, b, DARK],
    );
    for (const x of [-1, 1])
      k.tube(
        "plain",
        [
          [x * h * 0.18, h * 0.88, 0],
          [x * h * 0.36, h * 0.84, 0],
          [x * h * 0.34, h * 0.6, 0],
        ],
        h * 0.035,
        c,
        6,
      );
  },
);
/** Pots go in raw on the left. On the right one says oh, or oh dear. */
export const longkiln = thing("long kiln", (k: Kit, w: number = 2.6) => {
  const c = {
    goblin: "#9a6248",
    gnome: "#a5634a",
    troll: "#87837f",
    orc: "#64484a",
  }[folk(k)];
  const n = Math.round(w / 0.85);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + ((i + 0.5) * w) / n;
    k.lathe(
      "plain",
      x,
      0,
      0,
      [
        [w / n / 2 + 0.03, 0],
        [w / n / 2 + 0.03, 0.75],
        [(w / n) * 0.34, 1.2],
        [0.1, 1.36],
        [0.1, 1.7 + i * 0.22],
        [0, 1.7 + i * 0.22],
      ],
      11,
      shade(c, 0.85 + dice(i * 3) * 0.3),
    );
    k.box("plain", x, 0.1, w / n / 2 - 0.06, 0.5, 0.72, 0.2, shade(c, 0.6));
    k.box(
      "glow",
      x,
      0.16,
      w / n / 2 + 0.03,
      0.36,
      0.56,
      0.04,
      i % 2 ? HOT : LAVA,
    );
  }
  k.box("plain", 0, 0, 0, w + 0.05, 0.14, 0.95, shade(c, 0.7));
});
/** Half of it is still in the stone. */
export const carving = thing("half a statue", (k: Kit, seed: number = 1) => {
  const c = some(["#8d8f92", "#a59d90", "#7c8a86", "#9a8a80"], seed);
  k.box("plain", 0, 0, 0, 1.2, 0.3, 1.1, shade(c, 0.6));
  k.ball("plain", 0, 0.75, -0.06, 0.6, shade(c, 0.8), 6, 0.9);
  k.ball("plain", 0, 1.35, 0, 0.42, c, 11);
  k.box("plain", 0, 1.38, 0.38, 0.13, 0.24, 0.14, shade(c, 1.1), 0, 0.5);
  for (const x of [-1, 1]) {
    k.ball("plain", x * 0.17, 1.47, 0.34, 0.075, shade(c, 0.35), 7);
    k.lathe(
      "plain",
      x * 0.42,
      1.3,
      0,
      [
        [0.1, 0],
        [0.14, 0.14],
        [0, 0.45],
      ],
      5,
      shade(c, x > 0 ? 1.05 : 0.8),
    );
  }
  k.box("plain", 0, 1.15, 0.36, 0.3, 0.05, 0.08, shade(c, 0.4));
  const s = styleOf(k);
  for (const x of [-0.85, 0.85]) {
    for (const z of [-0.55, 0.45]) post(k, x, z, 1.15, 0.045);
    k.box("plain", x, 1.1, -0.05, 0.34, 0.06, 1.15, s.wood);
  }
  k.beam("metal", [0.86, 1.16, 0.25], [0.86, 1.4, 0.3], 0.03, STEEL, 4);
  lumps(k, 0.03, 1.5, 1.4, 9, 0.07, [c, shade(c, 0.7)]);
});
/** Turns table legs, wooden legs and, on feast days, tops. */
export const lathe = thing("lathe", (k: Kit, seed: number = 1) => {
  const s = styleOf(k);
  for (const x of [-0.8, 0.8]) block(k, x, 0, 0, 0.3, 0.95, 0.5);
  k.box("metal", 0, 0.62, 0, 1.6, 0.1, 0.34, IRON);
  const p: [number, number][] = [-0.6, -0.45, -0.3, -0.1, 0.15, 0.35, 0.6].map(
    (t, i) => [t, 0.05 + dice(seed + i * 3) * 0.11],
  );
  lying(k, "plain", p, 1.05, shade(s.wood, 1.2), "x", 10);
  k.at(-0.98, 0.95, 0, Math.PI / 2, () =>
    k.gear("metal", 0.4, 0.05, 12, BRASS),
  );
  k.beam("metal", [0.05, 0.95, 0.2], [0.35, 0.98, 0.42], 0.025, STEEL, 4);
  lumps(k, 0.02, 1.1, 0.7, 10, 0.05, [shade(s.wood, 1.3), s.wood]);
});
/** One leg to go. It has been one leg to go since spring. */
export const unfinished = thing("stool on a table", (k: Kit) => {
  g.table(k, 2, 1);
  k.at(-0.2, 0.86, 0, 0.4, () => g.stool(k));
  k.beam("plain", [0.4, 0.9, 0.2], [0.8, 0.9, -0.1], 0.045, styleOf(k).wood);
});
/** Small ones for the small ones. */
export const toys = thing("toy shelf", (k: Kit, seed: number = 1) => {
  g.shelves(
    k,
    1.7,
    1.9,
    (k, x, y, z, n) => {
      const c = some([...styleOf(k).cloth, BRASS], n);
      const what = Math.floor(dice(n * 3) * 4);
      if (what === 0) {
        k.box("plain", x, y + 0.09, z, 0.24, 0.13, 0.12, c);
        k.ball("plain", x + 0.12, y + 0.25, z, 0.07, c, 7);
        for (const t of [-0.08, 0.08])
          k.box("plain", x + t, y, z, 0.04, 0.1, 0.1, DARK);
      } else if (what === 1) {
        k.ball("plain", x, y + 0.1, z, 0.1, c, 8);
        k.ball("plain", x, y + 0.25, z, 0.07, BONE, 7);
      } else if (what === 2)
        k.lathe(
          "plain",
          x,
          y,
          z,
          [
            [0.01, 0],
            [0.13, 0.12],
            [0.03, 0.18],
            [0.02, 0.26],
            [0, 0.26],
          ],
          9,
          [c, shade(c, 0.7), DARK],
        );
      else {
        k.box("plain", x, y + 0.06, z, 0.26, 0.09, 0.12, c);
        for (const t of [-0.08, 0.08])
          k.ball("gold", x + t, y + 0.05, z + 0.06, 0.05, BRASS, 6);
      }
    },
    seed,
  );
});
const DYES = ["#e0487a", "#39b8a8", "#f0a93a", "#7a5ad0", "#7ac943", "#3a7ad0"];
/** A dyer's fingers tell which day it is. */
export const vat = thing(
  "dye vat",
  (k: Kit, seed: number = 1, r: number = 0.62) => {
    // One after the other, so that neighbours never have the same.
    const c = DYES[Math.floor(Math.abs(seed)) % DYES.length];
    const [stuff, m] = plate(k);
    k.lathe(
      stuff,
      0,
      0,
      0,
      [
        [r * 0.8, 0],
        [r, 0.8],
        [r * 0.9, 0.8],
        [r * 0.8, 0.5],
      ],
      14,
      m,
    );
    k.drum("plain", 0, 0.62, 0, r * 0.88, 0.08, 14, c);
    k.hoop("metal", 0, 0.3, 0, r * 0.9, 0.035, IRON, false, 16);
    k.beam("plain", [r * 0.2, 0.4, 0], [r * 0.7, 1.5, -0.2], 0.04, "#5c5348");
    k.ball("plain", -r * 0.3, 0.72, 0.1, 0.16, shade(c, 1.2), 7, 0.5);
    k.box("glow", 0, 0.02, r * 0.78, r * 0.7, 0.12, 0.06, LAVA);
  },
);
/** She works for flies, and nobody has ever seen her cross. */
export const spinner = thing("silk spinner", (k: Kit, seed: number = 1) => {
  for (const x of [-1.05, 1.05]) post(k, x, 0, 2.2, 0.08);
  k.box("plain", 0, 2.12, 0, 2.2, 0.1, 0.14, styleOf(k).wood);
  const at = (a: number, r: number): V3 => [
    Math.cos(a) * r,
    1.15 + Math.sin(a) * r * 0.95,
    0,
  ];
  for (let i = 0; i < 10; i++)
    k.beam("plain", at(0, 0), at((i / 10) * TAU, 0.98), 0.012, "#f0ead8", 3);
  for (const r of [0.3, 0.5, 0.7, 0.9])
    for (let i = 0; i < 10; i++)
      k.beam(
        "plain",
        at((i / 10) * TAU, r),
        at(((i + 1) / 10) * TAU, r),
        0.012,
        "#f0ead8",
        3,
      );
  const c = some(["#7a5a8a", "#4f7f6a", "#96543f"], seed);
  k.at(0.18, 1.25, 0.16, 0, () => {
    k.ball("plain", 0, 0.12, 0, 0.27, c, 11);
    k.ball("plain", 0, -0.2, 0.04, 0.16, shade(c, 0.8), 9);
    for (const x of [-0.06, 0.06])
      k.ball("glow", x, -0.22, 0.18, 0.04, "#c8f05a", 6);
    for (let i = 0; i < 8; i++) {
      const s = i < 4 ? -1 : 1;
      const t = (i % 4) * 0.22 - 0.28;
      k.tube(
        "plain",
        [
          [s * 0.12, t * 0.4, 0],
          [s * 0.42, t + 0.14, 0.14],
          [s * 0.58, t * 1.5 - 0.08, -0.08],
        ],
        0.026,
        shade(c, 0.6),
        4,
      );
    }
    // It wears a hat, for it is at work.
    k.drum("plain", 0, 0.36, 0, 0.17, 0.03, 9, DARK);
    k.drum("plain", 0, 0.38, 0, 0.1, 0.16, 9, dye(k, 3));
  });
  k.at(-0.75, 0, 0.32, 0, () => {
    k.drum("plain", 0, 0, 0, 0.2, 0.05, 9, styleOf(k).dark);
    k.drum("plain", 0, 0.05, 0, 0.14, 0.4, 10, "#f0ead8");
    k.drum("plain", 0, 0.45, 0, 0.2, 0.05, 9, styleOf(k).dark);
  });
});
/** Cloth on rolls. */
export const bolts = thing(
  "cloth rolls",
  (k: Kit, w: number = 1.6, seed: number = 1) => {
    for (const x of [-1, 1]) post(k, (x * w) / 2, -0.1, 1.7, 0.06);
    for (let j = 0; j < 4; j++) {
      const c = some(styleOf(k).cloth, seed + j * 3);
      const y = 0.25 + j * 0.42;
      k.at(0, y, 0, 0, () => {
        k.beam("plain", [-w / 2 + 0.1, 0, 0], [w / 2 - 0.1, 0, 0], 0.17, c, 11);
        k.beam("plain", [-w / 2, 0, 0], [w / 2, 0, 0], 0.04, styleOf(k).dark);
        k.quad(
          "plain",
          [
            [-w * 0.36, -0.26, 0.2],
            [w * 0.36, -0.26, 0.2],
            [w * 0.36, 0.05, 0.17],
            [-w * 0.36, 0.05, 0.17],
          ],
          shade(c, 0.8),
        );
      });
    }
  },
);
export const coat = thing("coat on a stand", (k: Kit, seed: number = 1) => {
  const c = some(styleOf(k).cloth, seed * 3);
  k.drum("plain", 0, 0, 0, 0.26, 0.06, 9, styleOf(k).dark);
  k.drum("plain", 0, 0, 0, 0.04, 1.5, 6, styleOf(k).dark);
  k.lathe(
    "plain",
    0,
    0.42,
    0,
    [
      [0.38, 0],
      [0.24, 0.5],
      [0.29, 0.85],
      [0.1, 0.98],
      [0, 0.98],
    ],
    10,
    c,
  );
  for (const x of [-1, 1])
    k.tube(
      "plain",
      [
        [x * 0.24, 1.26, 0],
        [x * 0.4, 0.98, 0.04],
        [x * 0.38, 0.72, 0.12],
      ],
      [0.1, 0.09, 0.08],
      shade(c, 0.9),
      7,
    );
  for (let i = 0; i < 3; i++)
    k.ball("gold", 0, 0.8 + i * 0.18, 0.27 - i * 0.01, 0.03, BRASS, 5);
  k.box("plain", 0, 0.72, 0, 0.58, 0.07, 0.56, shade(c, 0.5));
  k.ball("plain", 0, 1.52, 0, 0.1, styleOf(k).wood, 8);
  k.lathe(
    "plain",
    0,
    1.56,
    0,
    [
      [0.3, 0],
      [0.14, 0.05],
      [0.1, 0.2],
      [0, 0.34],
    ],
    9,
    some(styleOf(k).cloth, seed + 7),
  );
});

// ── mushrooms, beetles and what one makes of them ────────────────────
export const bigcap = thing(
  "giant mushroom",
  (k: Kit, h: number = 2.2, seed: number = 1, glows: boolean = false) => {
    k.drum("plain", 0, 0, 0, h * 0.3, 0.12, 11, "#3f3028", 0, 0.8);
    g.mushroom(k, 0, 0.05, 0, h, seed, glows);
    for (let i = 0; i < 3; i++) {
      const a = seed + i * 2.1;
      const r = h * 0.21;
      g.mushroom(
        k,
        Math.sin(a) * r,
        0.08,
        Math.cos(a) * r,
        h * 0.2,
        seed + i,
        !glows,
      );
    }
  },
);
export const caplog = thing(
  "mushroom log",
  (k: Kit, w: number = 1.8, seed: number = 1) => {
    for (const x of [-0.32, 0.32])
      k.box("plain", x * w, 0, 0, 0.14, 0.24, 0.6, styleOf(k).dark);
    k.beam("plain", [-w / 2, 0.42, 0], [w / 2, 0.42, 0], 0.26, "#5c5348", 9);
    for (let i = 0; i < w * 5; i++)
      g.mushroom(
        k,
        -w / 2 + 0.15 + (i * (w - 0.3)) / (w * 5 - 1),
        0.62,
        (dice(seed + i * 3) - 0.5) * 0.24,
        0.18 + dice(seed + i) * 0.24,
        seed + (i % 2),
        i % 3 === 0,
      );
  },
);
/** One beetle. It is patient, or asleep. */
export const bug = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  face: number,
  size: number,
  n: number,
) =>
  k.at(
    x,
    y,
    z,
    face,
    () => {
      const c = some(
        ["#3f7f6a", "#7a3a5a", "#b0702a", "#3a5a8a", "#6a7a2a"],
        n,
      );
      k.lathe(
        "metal",
        0,
        0.1,
        0,
        [
          [0.3, 0],
          [0.34, 0.1],
          [0.24, 0.27],
          [0, 0.34],
        ],
        10,
        c,
      );
      k.box("plain", 0, 0.2, -0.02, 0.02, 0.245, 0.4, DARK);
      k.ball("plain", 0, 0.2, 0.36, 0.14, shade(c, 0.5), 8);
      k.tube(
        "plain",
        [
          [0, 0.26, 0.44],
          [0, 0.4, 0.58],
          [0, 0.56, 0.56],
        ],
        [0.05, 0.035, 0.01],
        DARK,
        5,
      );
      for (const s of [-1, 1]) {
        k.ball("glow", s * 0.08, 0.26, 0.46, 0.03, "#ffd36a", 5);
        for (const t of [-0.22, 0, 0.22])
          k.tube(
            "plain",
            [
              [s * 0.26, 0.14, t],
              [s * 0.44, 0.2, t * 1.4],
              [s * 0.5, 0, t * 1.6],
            ],
            0.025,
            DARK,
            4,
          );
      }
    },
    size,
  );
export const pen = thing(
  "beetle pen",
  (k: Kit, w: number = 2.2, d: number = 1.4, seed: number = 1) => {
    k.box("plain", 0, 0.004, 0, w, 0.03, d, "#a98a4a");
    const n = Math.round(w / 0.55);
    for (const z of [-d / 2, d / 2]) {
      for (let i = 0; i <= n; i++)
        post(k, -w / 2 + (i * w) / n, z, 0.66, 0.045);
      for (const y of [0.28, 0.54])
        k.beam("plain", [-w / 2, y, z], [w / 2, y, z], 0.035, styleOf(k).wood);
    }
    for (const x of [-w / 2, w / 2])
      for (const y of [0.28, 0.54])
        k.beam("plain", [x, y, -d / 2], [x, y, d / 2], 0.035, styleOf(k).wood);
    const m = Math.max(2, Math.round(w * 1.1));
    for (let i = 0; i < m; i++)
      bug(
        k,
        -w / 2 + ((i + 0.5) * w) / m,
        0.03,
        (dice(seed + i) - 0.5) * (d - 1),
        dice(seed + i * 3) * 6,
        0.55 + dice(seed + i * 5) * 0.25,
        seed + i,
      );
  },
);
/** A big one, and one can sit on it. */
export const beetle = thing(
  "riding beetle",
  (k: Kit, seed: number = 1, size: number = 1.7) => {
    bug(k, 0, 0, 0, 0, size, seed);
    k.box("plain", 0, 0.42 * size, -0.05 * size, 0.42, 0.12, 0.5, dye(k, seed));
    k.box(
      "plain",
      0,
      0.42 * size + 0.1,
      -0.05 * size - 0.24,
      0.4,
      0.2,
      0.08,
      dye(k, seed),
    );
  },
);
/** As long as the guests are hungry. */
export const longpit = thing(
  "long fire",
  (k: Kit, l: number = 3.4, seed: number = 1) => {
    const n = Math.round(l / 0.45);
    const c = {
      goblin: "#8f7a62",
      gnome: "#96543f",
      troll: "#77706c",
      orc: "#5f5054",
    }[folk(k)];
    for (const z of [-0.55, 0.55])
      for (let i = 0; i < n; i++)
        k.box(
          "plain",
          -l / 2 + ((i + 0.5) * l) / n,
          0,
          z,
          l / n - 0.03,
          0.26 + dice(i + z) * 0.08,
          0.26,
          shade(c, 0.8 + dice(i * 3 + z) * 0.4),
          0,
          0.9,
        );
    for (const x of [-1, 1])
      k.box("plain", (x * l) / 2, 0, 0, 0.26, 0.32, 1.2, c, 0, 0.9);
    k.box("glow", 0, 0.04, 0, l - 0.1, 0.06, 0.88, EMBER);
    k.at(0, 0.12, 0, 0, () =>
      lumps(k, 0, l - 0.5, 0.65, Math.round(l * 6), 0.1, COALS, "glow"),
    );
    for (const x of [-1, 1])
      k.beam(
        "metal",
        [x * (l / 2 - 0.05), 0.2, 0],
        [x * (l / 2 - 0.05), 1.12, 0],
        0.045,
        IRON,
      );
    k.beam(
      "metal",
      [-l / 2 - 0.2, 1.06, 0],
      [l / 2 + 0.2, 1.06, 0],
      0.035,
      STEEL,
    );
    k.at(l / 2 + 0.2, 1.06, 0, Math.PI / 2, () =>
      k.gear("gold", 0.22, 0.03, 8, BRASS, 4),
    );
    const many = Math.max(2, Math.round(l / 1.05));
    for (let i = 0; i < many; i++)
      k.at(-l / 2 + ((i + 0.5) * l) / many, 0, 0, 0, () => {
        const m = some(["#8a4a2a", "#a8652f", "#74463e"], seed + i);
        if (i % 2 === Math.floor(seed) % 2) {
          // A whole beetle, with its shell on.
          lying(
            k,
            "plain",
            [
              [-0.4, 0.05],
              [-0.2, 0.24],
              [0.1, 0.27],
              [0.3, 0.16],
              [0.42, 0.05],
            ],
            1.06,
            m,
          );
          for (const x of [-0.18, 0, 0.18])
            for (const s of [-1, 1])
              k.beam(
                "plain",
                [x, 1.02, s * 0.2],
                [x * 1.3, 0.76, s * 0.3],
                0.025,
                shade(m, 0.6),
                4,
              );
        } else
          for (let j = 0; j < 4; j++)
            k.ball(
              "plain",
              -0.3 + j * 0.2,
              1.06,
              0,
              0.13,
              some(["#c84a3a", "#b88d52", m, "#7a9a3a"], seed + i + j),
              8,
            );
      });
  },
);
/** A clay dome with a mouth. The pies don't come back, but for the bill. */
export const oven = thing("pie oven", (k: Kit, r: number = 0.82) => {
  const c = {
    goblin: "#b0805c",
    gnome: "#a5634a",
    troll: "#8d867c",
    orc: "#74504a",
  }[folk(k)];
  block(k, 0, 0, 0, r * 2.1, 0.62, r * 2, shade(c, 0.6));
  k.lathe(
    "plain",
    0,
    0.62,
    -0.05,
    [
      [r, 0],
      [r * 0.95, 0.4],
      [r * 0.6, 0.85],
      [0.14, 1.02],
      [0.14, 1.8],
      [0, 1.8],
    ],
    14,
    c,
  );
  k.at(0, 0.62, r * 0.86, 0, () => {
    k.box("plain", 0, 0, -0.08, 0.8, 0.6, 0.22, shade(c, 0.7), 0, 0.8);
    k.box("glow", 0, 0.03, 0.02, 0.56, 0.42, 0.05, HOT, 0, 0.8);
    pie(k, 0, 0.04, 0.16, 3);
  });
  k.beam(
    "plain",
    [r * 0.9, 0.02, r * 0.95],
    [r * 1.02, 1.6, r * 0.2],
    0.03,
    "#5c5348",
  );
});
export const pie: Ware = (k, x, y, z, n) => {
  k.lathe(
    "plain",
    x,
    y,
    z,
    [
      [0.11, 0],
      [0.155, 0.08],
      [0.12, 0.13],
      [0, 0.15],
    ],
    10,
    ["#8f97a4", "#c98d4e", some(["#b0702a", "#a8542f"], n)],
  );
};
export const kettle = thing(
  "great kettle",
  (k: Kit, r: number = 0.75, stew?: string) => {
    const [stuff, c] = plate(k);
    const h = r * 1.15;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU;
      k.box(
        "plain",
        Math.sin(a) * r * 0.95,
        0,
        Math.cos(a) * r * 0.95,
        0.34,
        0.22,
        0.3,
        "#77706c",
        0,
        0.8,
      );
    }
    k.drum("glow", 0, 0.02, 0, r * 0.85, 0.1, 12, LAVA);
    k.lathe(
      stuff,
      0,
      0.24,
      0,
      [
        [r * 0.4, 0],
        [r * 0.9, h * 0.3],
        [r, h * 0.7],
        [r * 0.92, h],
        [r, h + 0.06],
        [r * 0.86, h + 0.06],
        [r * 0.84, h * 0.8],
      ],
      16,
      c,
    );
    const s =
      stew ?? some(["#8ac943", "#b0702a", "#c84a3a", "#9a7ad0"], k.seed);
    k.drum("plain", 0, 0.24 + h * 0.86, 0, r * 0.86, 0.03, 14, s);
    for (let i = 0; i < 6; i++)
      k.ball(
        "plain",
        (dice(i) - 0.5) * r,
        0.27 + h * 0.88,
        (dice(i * 3) - 0.5) * r,
        0.07,
        shade(s, 1.25),
        7,
      );
    k.beam(
      "plain",
      [0, 0.24 + h * 0.8, 0],
      [r * 0.8, h + 0.95, -r * 0.4],
      0.035,
      "#5c5348",
    );
    for (const x of [-1, 1])
      k.at(x * r, 0.24 + h * 0.85, 0, Math.PI / 2, () =>
        k.hoop("metal", 0, 0, 0, 0.13, 0.03, IRON, true, 10),
      );
  },
);
/** Goods in three steps, so that one sees all of it over the heads of others. */
export const tiers = thing(
  "stepped counter",
  (k: Kit, w: number = 1.8, ware: Ware = g.jar, seed: number = 1) => {
    const s = styleOf(k);
    for (let j = 0; j < 3; j++) {
      const h = 1 - j * 0.32;
      const z = -0.32 + j * 0.32;
      if (s.folk === "goblin")
        for (const x of [-1, 1])
          k.box(
            "metal",
            x * (w / 2 - 0.2),
            0,
            z,
            0.3,
            h - 0.06,
            0.28,
            some([RUST, "#66754e"], j + x),
          );
      else k.box("plain", 0, 0, z, w - 0.06, h - 0.06, 0.32, s.dark);
      k.box(
        "plain",
        0,
        h - 0.06,
        z,
        w,
        0.06,
        0.33,
        j % 2 ? dye(k, seed) : s.wood,
      );
      const n = Math.floor(w / 0.36);
      for (let i = 0; i < n; i++)
        if (dice(seed + i * 3 + j * 11) > 0.14)
          ware(k, -w / 2 + ((i + 0.5) * w) / n, h, z, seed + i + j * 7);
    }
  },
);
/** What isn't eaten today hangs. */
export const hams = thing(
  "hanging meat",
  (k: Kit, w: number = 1.8, seed: number = 1) => {
    k.beam("metal", [-w / 2, 2.85, 0], [w / 2, 2.85, 0], 0.03, IRON);
    for (const x of [-0.4, 0.4])
      k.beam("metal", [x * w, 2.85, 0], [x * w, 3.15, 0], 0.02, IRON, 4);
    const n = Math.round(w / 0.32);
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + ((i + 0.5) * w) / n;
      const what = Math.floor(dice(seed + i * 3) * 3);
      if (what === 0)
        k.lathe(
          "plain",
          x,
          2.2,
          0,
          [
            [0.03, 0],
            [0.13, 0.16],
            [0.1, 0.42],
            [0.02, 0.64],
          ],
          9,
          some(["#8a4630", "#a3623c"], i),
        );
      else if (what === 1)
        for (let j = 0; j < 4; j++)
          k.ball("plain", x, 2.72 - j * 0.15, 0, 0.075, "#b04a34", 7, 1.1);
      else g.mushroom(k, x, 2.4, 0, 0.4, seed + i);
    }
  },
);
/** A set table. The benches are extra, and never enough. */
export const feast = thing(
  "long table",
  (k: Kit, l: number = 2.6, seed: number = 1) => {
    g.table(k, l, 0.95, 0.82);
    const n = Math.round(l / 0.62);
    for (let i = 0; i < n; i++)
      for (const z of [-0.3, 0.3]) {
        const x = -l / 2 + ((i + 0.5) * l) / n;
        k.drum("plain", x, 0.83, z, 0.14, 0.02, 10, "#c9b99a");
        if (dice(seed + i + z) > 0.4) g.loaf(k, x, 0.84, z, seed + i);
        g.mug(k, x + 0.21, 0.83, z, 0.9);
      }
    k.drum("metal", 0, 0.83, 0, 0.2, 0.05, 12, COPPER);
    k.ball("plain", 0, 0.98, 0, 0.17, "#a8652f", 9, 0.7);
  },
);

// ── to drink ─────────────────────────────────────────────────────────
/** It works, says the brewer, when one asks what the noise is. */
export const tun = thing(
  "brewing tun",
  (k: Kit, r: number = 0.75, h: number = 1.9) => {
    const s = styleOf(k);
    const metal = s.folk !== "troll";
    k.lathe(
      metal ? "metal" : "plain",
      0,
      0.22,
      0,
      [
        [r * 0.7, 0],
        [r, 0.18],
        [r * 0.96, h * 0.8],
        [r * 0.8, h],
        [r * 0.7, h],
        [r * 0.66, h * 0.8],
      ],
      16,
      s.folk === "orc" ? "#5a5358" : metal ? COPPER : "#87837f",
    );
    k.drum("plain", 0, h * 0.95, 0, r * 0.7, 0.12, 14, "#f0e6c8");
    for (let i = 0; i < 8; i++)
      k.ball(
        "plain",
        Math.sin(i * 2.4) * r * 0.42,
        h + 0.18,
        Math.cos(i * 2.4) * r * 0.42,
        0.13,
        "#f6efd8",
        7,
        0.7,
      );
    for (const y of [0.5, h * 0.62, h])
      k.hoop(
        s.folk === "gnome" ? "gold" : "metal",
        0,
        y,
        0,
        r * 1.01,
        0.035,
        s.folk === "gnome" ? BRASS : IRON,
        false,
        22,
      );
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.78;
      k.box(
        "metal",
        Math.sin(a) * r * 0.62,
        0,
        Math.cos(a) * r * 0.62,
        0.15,
        0.28,
        0.15,
        s.iron,
      );
    }
    k.box("glow", 0, 0.04, 0, r, 0.1, r, LAVA);
    k.beam("gold", [0, 0.62, r * 0.9], [0, 0.62, r + 0.2], 0.045, BRASS, 6);
    dial(k, 0, 1.15, r + 0.02, 0.17, 1.4);
    for (const x of [-0.17, 0.17])
      k.beam(
        "plain",
        [r * 0.9 + 0.32, 0, x],
        [r * 0.86, h + 0.35, x],
        0.03,
        s.wood,
        5,
      );
    for (let i = 0; i < 6; i++) {
      const t = (i + 0.7) / 6.6;
      const x = r * 0.9 + 0.32 - t * (0.32 + r * 0.04);
      k.beam(
        "plain",
        [x, t * (h + 0.35), -0.17],
        [x, t * (h + 0.35), 0.17],
        0.024,
        s.wood,
        5,
      );
    }
  },
);
export const kegs = thing(
  "wall of kegs",
  (k: Kit, n: number = 3, seed: number = 1) => {
    const s = styleOf(k);
    const r = 0.34;
    const w = n * 0.78;
    for (const x of [-1, 1])
      for (const z of [-0.36, 0.36])
        post(k, (x * w) / 2 + x * 0.05, z, 1.85, 0.05);
    for (let j = 0; j < 2; j++) {
      k.box("plain", 0, 0.18 + j * 0.86, 0, w + 0.05, 0.08, 0.8, s.wood);
      for (let i = 0; i < n; i++)
        k.at(-w / 2 + ((i + 0.5) * w) / n, 0.26 + j * 0.86 + r, 0, 0, () => {
          const c = some(
            [s.wood, shade(s.wood, 0.75), s.dark, dye(k, i)],
            seed + i * 3 + j,
          );
          lying(
            k,
            "plain",
            [
              [-0.45, r * 0.8],
              [0, r],
              [0.45, r * 0.8],
            ],
            0,
            c,
            "z",
            12,
          );
          for (const z of [-0.28, 0.28])
            k.hoop(
              "metal",
              0,
              0,
              z,
              r * 0.93,
              0.025,
              s.folk === "gnome" ? BRASS : IRON,
              true,
              14,
            );
          k.beam(
            "gold",
            [0, -r * 0.45, 0.42],
            [0, -r * 0.45, 0.58],
            0.03,
            BRASS,
          );
          k.pane("plain", 0, r * 0.15, 0.462, r * 0.34, PAPER, 10);
        });
    }
  },
);

// ── to keep, weigh and carry ─────────────────────────────────────────
/** Whoever is weighed against gold here usually loses. */
export const bigscale = thing("great scale", (k: Kit, seed: number = 1) => {
  block(k, 0, 0, 0, 1, 0.34, 0.8);
  k.drum("gold", 0, 0.34, 0, 0.09, 1.9, 10, BRASS);
  k.at(0, 2.2, 0.02, 0, () => k.gear("gold", 0.24, 0.05, 10, BRASS, 4));
  const tip = dice(seed) > 0.5 ? 0.16 : -0.16;
  k.beam("gold", [-1.05, 2.1 + tip, 0], [1.05, 2.1 - tip, 0], 0.05, BRASS, 7);
  for (const x of [-1, 1]) {
    const y = 0.95 - x * tip;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU;
      k.beam(
        "metal",
        [x * 1.02, 2.1 - x * tip, 0],
        [x * 1.02 + Math.sin(a) * 0.38, y, Math.cos(a) * 0.38],
        0.012,
        IRON,
        4,
      );
    }
    k.lathe(
      "gold",
      x * 1.02,
      y - 0.12,
      0,
      [
        [0.2, 0],
        [0.44, 0.13],
        [0.4, 0.13],
        [0, 0.05],
      ],
      16,
      COPPER,
    );
    k.at(x * 1.02, y - 0.04, 0, 0, () => {
      if (x < 0)
        for (let i = 0; i < 4; i++)
          g.ingot(k, (i % 2) * 0.3 - 0.15, i > 1 ? 0.14 : 0, 0, seed + i);
      else lumps(k, 0.08, 0.45, 0.45, 9, 0.12, ROCKS);
    });
  }
});
/** Open boxes, a scoop, and a sign that says how much a handful is. */
export const bins = thing(
  "goods bins",
  (k: Kit, w: number = 2, seed: number = 1, ware?: Ware) => {
    const s = styleOf(k);
    const n = Math.round(w / 0.52);
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < n; i++) {
        const [x, y, z] = [
          -w / 2 + ((i + 0.5) * w) / n,
          j * 0.46,
          j ? -0.24 : 0.18,
        ];
        k.box(
          s.folk === "orc" ? "metal" : "plain",
          x,
          0,
          z,
          w / n - 0.04,
          y + 0.42,
          0.46,
          shade(
            s.folk === "orc" ? s.iron : s.wood,
            0.8 + dice(i + j * 5) * 0.4,
          ),
        );
        k.box("plain", x, y + 0.42, z, w / n - 0.12, 0.03, 0.36, DARK);
        const c = some(
          ["#c98d4e", "#c84a3a", "#7ac943", "#d8ccb0", "#7fb8d8", "#8a6a3a"],
          seed + i * 3 + j * 5,
        );
        if (ware && (i + j) % 2) ware(k, x, y + 0.45, z, seed + i);
        else
          k.at(x, y + 0.44, z, 0, () =>
            lumps(k, 0, w / n - 0.26, 0.2, 9, 0.075, [c, shade(c, 0.8)]),
          );
      }
    k.box("plain", w / 2 - 0.3, 0.95, -0.42, 0.44, 0.34, 0.04, PAPER);
  },
);
/** Shelves so high that the ladder is a member of the staff. */
export const highshelf = thing(
  "high shelves",
  (k: Kit, w: number = 2.4, ware: Ware = g.jar, seed: number = 1) => {
    g.shelves(k, w, 2.9, ware, seed);
    const x = (dice(seed) - 0.5) * (w - 0.8);
    for (const t of [-0.2, 0.2])
      k.beam(
        "plain",
        [x + t, 0, 0.72],
        [x + t, 2.75, 0.22],
        0.035,
        styleOf(k).dark,
      );
    for (let i = 0; i < 8; i++) {
      const y = 0.25 + i * 0.32;
      k.beam(
        "plain",
        [x - 0.2, y, 0.72 - y * 0.18],
        [x + 0.2, y, 0.72 - y * 0.18],
        0.025,
        styleOf(k).wood,
      );
    }
  },
);
/** Whose is it? Nobody's. Then it is mine, says the goblin. */
export const luggage = thing("luggage", (k: Kit, seed: number = 1) => {
  const s = styleOf(k);
  const box = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    n: number,
  ) => {
    k.box(
      "plain",
      x,
      y,
      z,
      w,
      h,
      d,
      some([...s.cloth, s.wood, "#6c6454"], seed + n),
    );
    for (const t of [-0.28, 0.28])
      k.box("plain", x + t * w, y, z, 0.05, h + 0.015, d + 0.02, s.dark);
    k.box("gold", x, y + h * 0.5, z + d / 2, 0.09, 0.09, 0.03, BRASS);
  };
  box(-0.2, 0, 0, 0.9, 0.46, 0.5, 1);
  box(-0.12, 0.46, 0, 0.66, 0.34, 0.44, 2);
  box(0.55, 0, 0.05, 0.42, 0.7, 0.36, 3);
  k.beam("plain", [-0.45, 0.9, 0], [0.25, 0.9, 0], 0.11, dye(k, seed), 9);
});
/** A load as it comes off the crane. */
export const net = thing("load in a net", (k: Kit, seed: number = 1) => {
  k.box("plain", 0, 0, 0, 1.15, 0.1, 1.15, styleOf(k).dark);
  k.at(0, 0.1, 0, 0, () => {
    for (let i = 0; i < 5; i++) {
      const c = some(
        [styleOf(k).wood, "#a08a5a", "#66754e", dye(k, i)],
        seed + i,
      );
      const h = 0.36 + dice(seed + i) * 0.14;
      k.box(
        "plain",
        (i % 2) * 0.46 - 0.23,
        i > 3 ? 0.48 : 0,
        i % 4 > 1 ? 0.24 : -0.24,
        0.42,
        h,
        0.42,
        c,
      );
    }
  });
  const R = (t: number) => 0.66 * Math.cos(t * 1.25);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    for (const s of [-1, 1])
      k.tube(
        "plain",
        Array.from({ length: 6 }, (_, j): V3 => {
          const t = j / 5;
          const q = a + s * t * 0.7;
          return [Math.sin(q) * R(t), 0.14 + t * 1.2, Math.cos(q) * R(t)];
        }),
        0.016,
        "#d8c7a2",
        3,
      );
  }
  k.beam("plain", [0, 1.3, 0], [0, 1.6, 0], 0.03, "#d8c7a2");
  k.hoop("metal", 0, 1.66, 0, 0.1, 0.03, IRON, true, 10);
});

// ── to sleep, to be mended and to be washed ──────────────────────────
/** Holes in a wall with a bed in each. One knocks before one snores. */
export const niches = thing(
  "sleeping holes",
  (k: Kit, n: number = 2, seed: number = 1) => {
    const s = styleOf(k);
    const [w, h, d] = [1.75, 1.05, 0.95];
    const c = {
      goblin: "#8f7a52",
      gnome: s.wood,
      troll: "#77706c",
      orc: "#5f5054",
    }[s.folk];
    k.box(
      "plain",
      0,
      0,
      -d / 2 - 0.02,
      n * w + 0.12,
      h * 2 + 0.2,
      0.08,
      shade(c, 0.45),
    );
    for (let i = 0; i <= n; i++)
      k.box("plain", (i - n / 2) * w, 0, 0, 0.14, h * 2 + 0.2, d, c);
    for (let j = 0; j < 3; j++)
      k.box(
        "plain",
        0,
        j * h,
        0,
        n * w + 0.14,
        j ? 0.12 : 0.2,
        d,
        shade(c, 1.1),
      );
    for (let i = 0; i < n; i++)
      for (let j = 0; j < 2; j++)
        k.at((i - (n - 1) / 2) * w, j * h + (j ? 0.12 : 0.2), 0, 0, () => {
          const col = some(s.cloth, seed + i * 3 + j);
          k.box("plain", 0.08, 0, 0.02, w - 0.34, 0.15, d - 0.16, col, 0, 0.95);
          k.box("plain", -w / 2 + 0.36, 0.13, 0.02, 0.34, 0.1, 0.56, BONE);
          if (dice(seed + i * 5 + j * 3) > 0.45) {
            // Somebody is in: a heap under the blanket.
            k.ball("plain", 0.2, 0.17, 0.02, 0.34, shade(col, 0.85), 9, 0.6);
          }
          k.ball("glow", -w / 2 + 0.2, 0.62, d / 2 - 0.16, 0.06, s.lamp, 7);
          const wide = dice(seed + i + j * 7) > 0.5 ? 0.3 : 0.55;
          k.box(
            "plain",
            w / 2 - 0.08 - wide / 2,
            0.02,
            d / 2 + 0.01,
            wide,
            h - 0.2,
            0.03,
            some(s.cloth, seed + i + j * 5 + 2),
          );
        });
    const x = (n * w) / 2 - 0.35;
    for (const t of [-0.16, 0.16])
      k.beam(
        "plain",
        [x + t, 0, d / 2 + 0.32],
        [x + t, h + 0.3, d / 2 + 0.05],
        0.03,
        s.dark,
      );
    for (let i = 0; i < 4; i++) {
      const y = 0.22 + i * 0.27;
      k.beam(
        "plain",
        [x - 0.16, y, d / 2 + 0.32 - y * 0.2],
        [x + 0.16, y, d / 2 + 0.32 - y * 0.2],
        0.022,
        s.wood,
      );
    }
  },
);
export const keys = thing(
  "key board",
  (k: Kit, w: number = 1.3, seed: number = 1) => {
    panel(k, w, 2);
    const n = Math.round(w / 0.24);
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < n; i++) {
        const [x, y] = [-w / 2 + ((i + 0.5) * w) / n, 1.72 - j * 0.38];
        k.ball("gold", x, y, 0.02, 0.022, BRASS, 5);
        if (dice(seed + i * 3 + j * 7) < 0.3) continue;
        const c = some([BRASS, STEEL, RUST], i + j);
        k.hoop("metal", x, y - 0.06, 0.03, 0.045, 0.013, c, true, 8);
        k.box("metal", x, y - 0.24, 0.03, 0.022, 0.14, 0.02, c);
        k.box("metal", x + 0.03, y - 0.24, 0.03, 0.05, 0.03, 0.02, c);
      }
  },
);
/** One is held, and then it is out. */
export const strapchair = thing("mending chair", (k: Kit) => {
  const s = styleOf(k);
  const c = dye(k, 1);
  block(k, 0, 0, 0, 0.6, 0.36, 0.7);
  k.box("plain", 0, 0.38, 0.12, 0.62, 0.13, 0.95, c, 0, 0.95);
  k.beam("plain", [0, 0.48, -0.34], [0, 1.25, -0.62], 0.26, c, 8);
  for (const x of [-0.38, 0.38]) {
    k.box("plain", x, 0.62, 0.02, 0.12, 0.09, 0.6, s.dark);
    k.box("metal", x, 0.34, 0.02, 0.06, 0.3, 0.06, IRON);
    k.box("plain", x, 0.62, 0.16, 0.16, 0.12, 0.09, "#c98d4e");
  }
  k.tube(
    "metal",
    [
      [0.55, 0, -0.5],
      [0.55, 1.7, -0.5],
      [0.3, 1.95, -0.3],
      [0.05, 1.75, -0.1],
    ],
    0.035,
    STEEL,
    6,
  );
  k.lathe(
    "metal",
    0.05,
    1.6,
    -0.1,
    [
      [0.24, 0],
      [0.1, 0.14],
      [0, 0.18],
    ],
    10,
    VERDIGRIS,
  );
  k.ball("glow", 0.05, 1.61, -0.1, 0.09, "#fff0c0", 8);
  for (const t of [-0.05, 0.05])
    k.beam(
      "metal",
      [0.5, 0.75, 0.2 + t],
      [0.62, 1.1, 0.2 + t * 2.4],
      0.02,
      STEEL,
      4,
    );
  k.drum("metal", 0.56, 0.68, 0.2, 0.15, 0.04, 10, STEEL);
  k.beam("metal", [0.56, 0, 0.2], [0.56, 0.7, 0.2], 0.025, IRON);
});
/** Green goes in, colour comes back. */
export const drip = thing("drip stand", (k: Kit, seed: number = 1) => {
  k.drum("metal", 0, 0, 0, 0.22, 0.05, 9, IRON);
  k.beam("metal", [0, 0, 0], [0, 1.9, 0], 0.028, plate(k)[1], 6);
  for (const x of [-1, 1]) {
    const c = some(["#8affb0", "#ff9ad0", "#ffd36a", "#7fd8ff"], seed + x);
    k.beam("metal", [0, 1.85, 0], [x * 0.2, 1.8, 0], 0.018, IRON, 4);
    k.ball("glow", x * 0.2, 1.52, 0, 0.09, shade(c, 0.6), 9);
    k.ball("glass", x * 0.2, 1.56, 0, 0.15, "#dff3ff", 10);
    k.tube(
      "plain",
      [
        [x * 0.2, 1.42, 0],
        [x * 0.24, 1, 0.12],
        [x * 0.14, 0.7, 0.24],
      ],
      0.014,
      c,
      4,
    );
  }
});
/** The doctor's first patient, or so the doctor says. */
export const bones = thing("teaching bones", (k: Kit) => {
  k.drum("plain", 0, 0, 0, 0.26, 0.07, 9, styleOf(k).dark);
  k.beam("metal", [0, 0, -0.1], [0, 1.75, -0.1], 0.025, IRON);
  k.beam("plain", [0, 0.72, 0], [0, 1.38, 0], 0.04, BONE);
  for (let i = 0; i < 4; i++)
    k.hoop(
      "plain",
      0,
      0.95 + i * 0.12,
      0,
      0.17 + (i % 3) * 0.02,
      0.022,
      BONE,
      false,
      11,
    );
  k.ball("plain", 0, 1.6, 0.02, 0.17, BONE, 10, 0.95);
  k.box("plain", 0, 1.4, 0.1, 0.17, 0.09, 0.12, BONE);
  for (const x of [-1, 1]) {
    k.ball("plain", x * 0.065, 1.62, 0.15, 0.045, DARK, 6);
    k.tube(
      "plain",
      [
        [x * 0.18, 1.34, 0],
        [x * 0.34, 1.02, 0.02],
        [x * 0.3, 0.72, 0.14],
      ],
      0.03,
      BONE,
      5,
    );
    k.tube(
      "plain",
      [
        [x * 0.08, 0.74, 0],
        [x * 0.14, 0.42, 0.05],
        [x * 0.12, 0.1, 0],
      ],
      0.036,
      BONE,
      5,
    );
  }
  k.drum("plain", 0, 1.72, 0, 0.24, 0.03, 10, dye(k, 2));
  k.drum("plain", 0, 1.74, 0, 0.13, 0.17, 10, dye(k, 2));
});
/** Glass with water and somebody in it. */
export const tank = thing(
  "glass tank",
  (k: Kit, w: number = 1.3, seed: number = 1) => {
    block(k, 0, 0, 0, w, 0.62, 0.62);
    k.box("water", 0, 0.62, 0, w - 0.08, 0.62, 0.52, "#3f8f98");
    k.box("glass", 0, 0.62, 0, w - 0.02, 0.76, 0.58, "#bfe8f0");
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        k.box(
          "gold",
          x * (w / 2 - 0.02),
          0.6,
          z * 0.29,
          0.05,
          0.82,
          0.05,
          BRASS,
        );
    k.box("gold", 0, 1.38, 0, w + 0.03, 0.05, 0.64, BRASS);
    for (let i = 0; i < w * 5; i++) {
      const [x, y] = [
        (dice(seed + i) - 0.5) * (w - 0.3),
        0.75 + dice(seed + i * 3) * 0.4,
      ];
      k.tube(
        "glow",
        [
          [x, y, 0.275],
          [x + 0.07, y + 0.05, 0.285],
          [x + 0.15, y - 0.01, 0.275],
        ],
        [0.01, 0.035, 0.02],
        some(["#8affb0", "#7fd8ff", "#ff9ad0"], seed + i),
        5,
      );
    }
  },
);
/** Hot water in a stone rim, with lava under it to keep it so. `up` for whoever sits in it is about -0.2. */
export const pool = thing(
  "hot pool",
  (k: Kit, w: number = 3, d: number = 2, col: string = "#4fb8b8") => {
    const s = styleOf(k);
    const c = {
      goblin: "#8f8a5a",
      gnome: "#5f9a9a",
      troll: "#87837f",
      orc: "#6f5a5a",
    }[s.folk];
    const rim = (x: number, z: number, a: number, b: number, n: number) => {
      const m = Math.max(1, Math.round(Math.max(a, b) / 0.55));
      for (let i = 0; i < m; i++) {
        const t = (i + 0.5) / m - 0.5;
        const [p, q] = a > b ? [x + t * a, z] : [x, z + t * b];
        k.box(
          "plain",
          p,
          0,
          q,
          (a > b ? a / m : a) - 0.02,
          0.44 + dice(n + i) * 0.03,
          (a > b ? b : b / m) - 0.02,
          shade(c, 0.8 + dice(n * 3 + i) * 0.4),
        );
      }
    };
    rim(0, -d / 2 + 0.14, w, 0.28, 1);
    rim(0, d / 2 - 0.14, w, 0.28, 2);
    rim(-w / 2 + 0.14, 0, 0.28, d - 0.56, 3);
    rim(w / 2 - 0.14, 0, 0.28, d - 0.56, 4);
    k.box("water", 0, 0.05, 0, w - 0.5, 0.3, d - 0.5, col);
    for (let i = 0; i < w * d * 1.6; i++)
      k.ball(
        "plain",
        (dice(i * 1.7) - 0.5) * (w - 0.9),
        0.35,
        (dice(i * 2.9) - 0.5) * (d - 0.9),
        0.05 + dice(i) * 0.06,
        "#e6f6f2",
        7,
        0.7,
      );
    for (let x = -w / 2 + 0.6; x < w / 2 - 0.3; x += 0.8)
      k.box("glow", x, 0.05, d / 2 - 0.01, 0.4, 0.14, 0.05, LAVA);
    const [stuff, m] = plate(k);
    k.tube(
      stuff,
      [
        [-w / 2 + 0.14, 0.4, -d / 2 + 0.14],
        [-w / 2 + 0.14, 1.15, -d / 2 + 0.14],
        [-w / 2 + 0.3, 1.3, -d / 2 + 0.24],
        [-w / 2 + 0.52, 1.1, -d / 2 + 0.4],
      ],
      0.09,
      m,
      8,
    );
    k.beam(
      "water",
      [-w / 2 + 0.53, 0.35, -d / 2 + 0.41],
      [-w / 2 + 0.53, 1.1, -d / 2 + 0.41],
      0.05,
      col,
    );
  },
);
/** Is it a bath or a soup? It depends on who asks. */
export const potbath = thing(
  "pot bath",
  (k: Kit, r: number = 0.8, col: string = "#6fc0a8") => {
    const [stuff, c] = plate(k);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      k.box(
        "plain",
        Math.sin(a) * r * 0.9,
        0,
        Math.cos(a) * r * 0.9,
        0.3,
        0.2,
        0.3,
        "#77706c",
        0,
        0.85,
      );
    }
    k.drum("glow", 0, 0.02, 0, r * 0.78, 0.1, 14, LAVA);
    k.lathe(
      stuff,
      0,
      0.2,
      0,
      [
        [r * 0.55, 0],
        [r * 0.95, 0.24],
        [r, 0.66],
        [r * 1.06, 0.72],
        [r * 0.92, 0.72],
        [r * 0.88, 0.5],
      ],
      18,
      c,
    );
    k.drum("water", 0, 0.62, 0, r * 0.9, 0.14, 18, col);
    for (let i = 0; i < 9; i++)
      k.ball(
        "plain",
        Math.sin(i * 2.4) * r * 0.6,
        0.77,
        Math.cos(i * 2.4) * r * 0.6,
        0.09,
        "#eef8f2",
        7,
        0.7,
      );
    for (let i = 0; i < 2; i++)
      k.box(
        "plain",
        0,
        0,
        r * 1.1 + 0.36 - i * 0.24,
        0.62,
        0.24 + i * 0.24,
        0.26,
        styleOf(k).wood,
      );
    k.ball("plain", r * 0.3, 0.84, 0.1, 0.09, "#f0c83a", 8);
    k.ball("plain", r * 0.3, 0.95, 0.15, 0.055, "#f0c83a", 7);
  },
);

// ── what keeps it all going ──────────────────────────────────────────
/** In, and out. Whoever sleeps next door only wakes when it stops. */
export const bellows = thing(
  "great bellows",
  (k: Kit, h: number = 1.3, seed: number = 1) => {
    const c = some(["#8a4a3a", "#6c6454", "#6a5a78"], seed);
    block(k, 0, 0, 0, 1.6, 0.34, 1.4);
    const n = 7;
    k.lathe(
      "plain",
      0,
      0.34,
      0,
      Array.from({ length: n * 2 + 1 }, (_, i): [number, number] => [
        i % 2 ? 0.52 : 0.68,
        (i / (n * 2)) * h,
      ]),
      16,
      Array.from({ length: n * 2 }, (_, i) => shade(c, i % 2 ? 0.7 : 1.15)),
    );
    k.drum("plain", 0, 0.34 + h, 0, 0.74, 0.1, 14, styleOf(k).wood);
    k.hoop("gold", 0, 0.4 + h, 0, 0.74, 0.035, BRASS, false, 22);
    k.beam("metal", [0, 0.4 + h, 0], [0, 2.55, 0], 0.05, IRON, 6);
    k.lathe(
      "metal",
      0,
      0.02,
      0.7,
      [
        [0.17, 0],
        [0.17, 0.3],
      ],
      9,
      IRON,
    );
    k.tube(
      plate(k)[0],
      [
        [0, 0.17, 0.68],
        [0, 0.17, 0.95],
      ],
      [0.15, 0.1],
      plate(k)[1],
      9,
    );
    for (const x of [-0.95, 0.95]) post(k, x, -0.3, 2.3, 0.07);
    k.beam("metal", [-1, 2.3, -0.3], [1, 2.3, -0.3], 0.05, IRON);
    k.beam("plain", [0, 2.2, -0.75], [0, 2.58, 0.25], 0.07, styleOf(k).wood);
  },
);
/** Up with one end, down with the other: that is the whole secret. */
export const beamengine = thing("beam engine", (k: Kit, seed: number = 1) => {
  const [stuff, c] = plate(k);
  k.box("plain", 0, 0, 0, 2.9, 0.12, 0.95, styleOf(k).dark);
  for (const z of [-0.26, 0.26]) {
    k.beam("metal", [-0.35, 0.1, z], [0, 1.95, z * 0.6], 0.06, IRON);
    k.beam("metal", [0.35, 0.1, z], [0, 1.95, z * 0.6], 0.06, IRON);
  }
  k.beam("gold", [0, 1.95, -0.25], [0, 1.95, 0.25], 0.06, BRASS, 7);
  k.tube(
    "metal",
    [
      [-1.15, 1.72, 0],
      [0, 2.05, 0],
      [1.15, 2.2, 0],
    ],
    [0.06, 0.13, 0.06],
    styleOf(k).folk === "goblin" ? "#77705a" : IRON,
    6,
  );
  k.drum(stuff, -1.1, 0.12, 0, 0.3, 0.95, 14, c);
  for (const y of [0.2, 1])
    k.hoop("gold", -1.1, y, 0, 0.31, 0.03, BRASS, false, 16);
  k.beam("metal", [-1.1, 1.05, 0], [-1.13, 1.74, 0], 0.04, STEEL, 6);
  k.box("glow", -1.1, 0.24, 0.28, 0.26, 0.2, 0.06, LAVA);
  k.at(1.05, 0.85, 0.12, 0, () =>
    k.gear("metal", 0.68, 0.07, 16, some([BRASS, COPPER, RUST], seed), 6),
  );
  k.beam("metal", [1.13, 2.18, 0.05], [1.32, 0.98, 0.2], 0.035, STEEL);
  for (const z of [-0.14, 0.34])
    k.box("metal", 1.05, 0.1, z, 0.12, 0.78, 0.08, IRON);
});
/** All of the city's pipes on one board. The one that blinks is the one next door. */
export const pumps = thing("hand pumps", (k: Kit, n: number = 3) => {
  k.box("plain", 0, 0, 0, n * 0.62 + 0.2, 0.14, 0.75, styleOf(k).dark);
  for (let i = 0; i < n; i++)
    k.at((i - (n - 1) / 2) * 0.62, 0.14, 0, 0, () => {
      const [stuff, c] = plate(k);
      k.drum(stuff, 0, 0, 0, 0.17, 0.85, 10, i % 2 ? VERDIGRIS : c);
      k.hoop("gold", 0, 0.82, 0, 0.18, 0.025, BRASS, false, 12);
      k.tube(
        "metal",
        [
          [0, 0.6, 0.1],
          [0, 0.62, 0.32],
          [0, 0.48, 0.38],
        ],
        0.05,
        IRON,
        7,
      );
      const up = i % 2 ? 0.34 : -0.05;
      k.beam("metal", [0, 0.8, 0], [0, 1.1 + up * 0.4, 0], 0.03, STEEL);
      k.beam(
        "plain",
        [0, 1.1 + up * 0.4, 0.15],
        [0, 1.12 - up, -0.5],
        0.035,
        styleOf(k).wood,
      );
    });
});

// ── to send out, to watch over and to count ──────────────────────────
export const booth = thing("ticket booth", (k: Kit, seed: number = 1) => {
  const c = dye(k, seed);
  block(k, 0, 0, 0, 1.5, 0.95, 0.95);
  for (const x of [-0.68, 0.68])
    for (const z of [-0.4, 0.4])
      k.box("plain", x, 0.9, z, 0.09, 1.1, 0.09, styleOf(k).dark);
  k.box("plain", 0, 0.95, 0.42, 1.62, 0.07, 0.34, styleOf(k).wood);
  for (let i = 0; i < 6; i++) {
    const x = -0.78 + i * 0.312;
    k.quad(
      "plain",
      [
        [x - 0.156, 1.86, 0.78],
        [x + 0.156, 1.86, 0.78],
        [x + 0.156, 2.2, -0.5],
        [x - 0.156, 2.2, -0.5],
      ],
      i % 2 ? c : PAPER,
    );
    k.box("plain", x, 1.72, 0.78, 0.3, 0.15, 0.02, i % 2 ? c : PAPER);
  }
  g.scroll(k, -0.4, 1.02, 0.42, seed);
  k.drum("gold", 0.42, 1.02, 0.42, 0.09, 0.06, 10, BRASS);
  k.ball("gold", 0.42, 1.08, 0.42, 0.07, BRASS, 8);
  k.ball("glow", 0, 1.7, 0, 0.1, styleOf(k).lamp, 8);
});
/** When the next one goes. It says "soon", in four languages. */
export const times = thing(
  "timetable",
  (k: Kit, w: number = 1.9, seed: number = 1) => {
    panel(k, w, 2.4, "#2a2c30");
    k.box("gold", 0, 2.25, 0, w + 0.1, 0.12, 0.12, BRASS);
    for (let j = 0; j < 5; j++) {
      k.box("plain", 0, 0.66 + j * 0.31, 0, w - 0.14, 0.24, 0.03, "#17191c");
      k.ball(
        "glow",
        -w / 2 + 0.2,
        0.78 + j * 0.31,
        0.03,
        0.045,
        j === 4 ? "#8affb0" : j % 2 ? LAVA : "#ffd36a",
        6,
      );
      let x = -w / 2 + 0.36;
      for (let i = 0; x < w / 2 - 0.3; i++) {
        const l = 0.1 + dice(seed + i * 3 + j * 11) * 0.22;
        k.box(
          "plain",
          x + l / 2,
          0.73 + j * 0.31,
          0.02,
          l - 0.04,
          0.09,
          0.02,
          "#f0e0a8",
        );
        x += l + 0.03;
      }
    }
  },
);
/** Hangs from the ceiling, true to the last rivet and never on time. */
export const airship = thing(
  "airship model",
  (k: Kit, l: number = 1.9, seed: number = 1) => {
    const c = dye(k, seed);
    lying(
      k,
      "plain",
      [
        [-l / 2, 0.02],
        [-l * 0.36, 0.2],
        [-l * 0.1, 0.32],
        [l * 0.18, 0.31],
        [l * 0.4, 0.17],
        [l / 2, 0.02],
      ],
      2.6,
      c,
      "x",
      12,
    );
    for (const x of [-0.22, 0, 0.22])
      k.at(x * l, 2.6, 0, Math.PI / 2, () =>
        k.hoop(
          "gold",
          0,
          0,
          0,
          0.33 - Math.abs(x) * 0.15,
          0.018,
          BRASS,
          true,
          16,
        ),
      );
    k.box("plain", 0, 2.02, 0, l * 0.4, 0.15, 0.2, styleOf(k).wood);
    for (const x of [-0.16, 0.16])
      k.beam("plain", [x * l, 2.15, 0], [x * l, 2.32, 0], 0.012, "#d8c7a2", 3);
    k.at(-l * 0.46, 2.6, 0, Math.PI / 2, () =>
      k.gear("gold", 0.2, 0.02, 4, BRASS, 4),
    );
    for (const x of [-0.25, 0.25])
      k.beam("metal", [x * l, 2.85, 0], [x * l, 3.15, 0], 0.01, IRON, 3);
  },
);
/** The city as the watch sees it: small, round and up to something. */
export const citytable = thing(
  "city on a table",
  (k: Kit, r: number = 0.95) => {
    g.round(k, r, 0.78);
    k.drum("plain", 0, 0.78, 0, r * 0.9, 0.03, 22, "#3a3236");
    k.hoop("plain", 0, 0.84, 0, r * 0.56, r * 0.17, "#77706c", false, 26);
    k.drum("glow", 0, 0.8, 0, r * 0.32, 0.03, 16, LAVA);
    k.drum("glow", 0, 0.8, 0, 0.05, 0.62, 8, HOT);
    for (let i = 0; i < 22; i++) {
      const a = i * 0.285;
      const q = r * (0.46 + dice(i) * 0.24);
      const h = 0.08 + dice(i * 3) * 0.17;
      k.box(
        "plain",
        Math.sin(a) * q,
        0.93,
        Math.cos(a) * q,
        0.075,
        h,
        0.075,
        some(["#8f7a52", "#a4846a", "#7d7a78", "#7c5248"], i),
        0,
        0.7,
      );
    }
    for (let i = 0; i < 5; i++) {
      const a = i * 1.26 + 0.3;
      k.beam(
        "plain",
        [Math.sin(a) * r * 0.7, 0.86, Math.cos(a) * r * 0.7],
        [Math.sin(a) * r * 0.9, 0.84, Math.cos(a) * r * 0.9],
        0.02,
        "#b89a72",
        4,
      );
    }
    for (const [a, c] of [
      [0.7, "#c84a3a"],
      [3.1, "#7ac943"],
    ] as const) {
      k.beam(
        "metal",
        [Math.sin(a) * r * 0.56, 0.98, Math.cos(a) * r * 0.56],
        [Math.sin(a) * r * 0.56, 1.4, Math.cos(a) * r * 0.56],
        0.01,
        IRON,
        3,
      );
      k.box(
        "plain",
        Math.sin(a) * r * 0.56 + 0.07,
        1.28,
        Math.cos(a) * r * 0.56,
        0.14,
        0.11,
        0.015,
        c,
      );
    }
  },
);
/** For whoever sang after midnight. */
export const cell = thing("cell", (k: Kit, w: number = 2, d: number = 1.5) => {
  const [stuff, c] = plate(k);
  for (const y of [0, 2.05]) {
    for (const z of [-d / 2, d / 2]) k.box(stuff, 0, y, z, w, 0.1, 0.12, c);
    for (const x of [-w / 2, w / 2]) k.box(stuff, x, y, 0, 0.12, 0.1, d, c);
  }
  const bar = (x: number, z: number) =>
    k.beam("metal", [x, 0.05, z], [x, 2.1, z], 0.03, IRON, 5);
  for (let i = 0; i <= Math.round(w / 0.24); i++) {
    const x = -w / 2 + (i * w) / Math.round(w / 0.24);
    bar(x, d / 2);
    if (i % 2 === 0) bar(x, -d / 2);
  }
  for (let i = 1; i < Math.round(d / 0.24); i++)
    for (const x of [-w / 2, w / 2])
      bar(x, -d / 2 + (i * d) / Math.round(d / 0.24));
  k.box("gold", w * 0.24, 0.9, d / 2 + 0.05, 0.2, 0.26, 0.08, BRASS);
  k.at(-w * 0.18, 0, -d * 0.24, 0, () => g.bench(k, w * 0.5));
  k.drum("metal", w * 0.3, 0.02, -d * 0.2, 0.15, 0.26, 9, RUST);
  k.box("plain", 0, 0.004, 0, w - 0.2, 0.03, d - 0.2, "#a98a4a");
});
/** One shouts in here and is heard at the far end of the city, by the wrong one. */
export const tubes = thing(
  "speaking tubes",
  (k: Kit, n: number = 5, seed: number = 1) => {
    const w = n * 0.4;
    panel(k, w, 1.7);
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + ((i + 0.5) * w) / n;
      const c = some([BRASS, COPPER, VERDIGRIS], seed + i);
      k.beam("metal", [x, 1.25, 0.06], [x, 2.5, 0.02], 0.045, c, 7);
      k.tube(
        "metal",
        [
          [x, 1.3, 0.06],
          [x, 1.2, 0.12],
          [x, 1.18, 0.3],
        ],
        [0.05, 0.06, 0.14],
        c,
        9,
      );
      k.box("plain", x, 0.85, 0.02, 0.2, 0.1, 0.02, PAPER);
    }
  },
);
/** Whoever speaks from up there is right until he comes down. */
export const rostrum = thing("speaker's desk", (k: Kit, seed: number = 1) => {
  block(k, 0, 0, -0.1, 1.5, 0.4, 1.1);
  k.box("plain", 0, 0, 0.62, 0.7, 0.2, 0.34, styleOf(k).wood);
  k.box("plain", 0, 0.4, 0.2, 0.9, 0.9, 0.36, styleOf(k).dark, 0, 1.08);
  k.quad(
    "plain",
    [
      [-0.52, 1.28, 0.44],
      [0.52, 1.28, 0.44],
      [0.52, 1.48, 0],
      [-0.52, 1.48, 0],
    ],
    styleOf(k).wood,
  );
  g.scroll(k, -0.1, 1.36, 0.22, seed);
  k.at(0, 0.88, 0.41, 0, () => k.gear("gold", 0.24, 0.04, 10, BRASS, 5));
  for (const x of [-0.62, 0.62]) {
    post(k, x, -0.5, 1.75, 0.05);
    k.ball("glow", x, 1.86, -0.5, 0.11, styleOf(k).lamp, 8);
  }
});
/** The founder. Nobody remembers what they founded, but they were good at it. */
export const founder = thing("golden founder", (k: Kit, seed: number = 1) => {
  k.box("plain", 0, 0, 0, 0.95, 0.55, 0.95, styleOf(k).dark, 0, 0.9);
  k.box("gold", 0, 0.25, 0.46, 0.5, 0.16, 0.04, BRASS);
  k.lathe(
    "gold",
    0,
    0.55,
    0,
    [
      [0.34, 0],
      [0.26, 0.4],
      [0.32, 0.8],
      [0.12, 1],
      [0, 1],
    ],
    12,
    BRASS,
  );
  k.ball("gold", 0, 1.72, 0, 0.23, BRASS, 12);
  k.box("gold", 0, 1.68, 0.2, 0.09, 0.14, 0.12, COPPER, 0, 0.6);
  for (const x of [-1, 1]) {
    k.lathe(
      "gold",
      x * 0.24,
      1.66,
      0,
      [
        [0.05, 0],
        [0.09, 0.08],
        [0, 0.32],
      ],
      5,
      BRASS,
    );
    k.tube(
      "gold",
      [
        [x * 0.26, 1.28, 0],
        [x * 0.42, 1.05, 0.14],
        [x > 0 ? 0.36 : -0.2, x > 0 ? 1.5 : 1, 0.34],
      ],
      0.07,
      BRASS,
      7,
    );
  }
  k.at(0.36, 1.72, 0.36, 0, () =>
    k.gear("gold", 0.19, 0.04, 8, some([COPPER, "#c9ccd4"], seed), 4),
  );
});
/** Counts on beads. The last row is for lies. */
export const abacus = thing(
  "bead counter",
  (k: Kit, w: number = 1.4, seed: number = 1) => {
    for (const x of [-1, 1]) post(k, (x * w) / 2, 0, 1.7, 0.06);
    k.box("plain", 0, 1.62, 0, w, 0.09, 0.12, styleOf(k).wood);
    k.box("plain", 0, 0.35, 0, w, 0.09, 0.12, styleOf(k).wood);
    for (let j = 0; j < 5; j++) {
      const y = 0.6 + j * 0.23;
      k.beam("metal", [-w / 2, y, 0], [w / 2, y, 0], 0.013, STEEL, 4);
      const cut = 1 + Math.floor(dice(seed + j) * 6);
      for (let i = 0; i < 8; i++)
        k.ball(
          "plain",
          i < cut ? -w / 2 + 0.16 + i * 0.125 : w / 2 - 0.16 - (7 - i) * 0.125,
          y,
          0,
          0.07,
          some(styleOf(k).cloth, j * 3 + seed),
          7,
        );
    }
  },
);

/** Lost: a hammer. Found: a hammer. Nobody has put the two together. */
export const notices = thing(
  "notice board",
  (k: Kit, w: number = 1.5, seed: number = 1) => {
    for (const x of [-1, 1]) post(k, (x * w) / 2 - x * 0.08, -0.12, 1.98, 0.05);
    g.notices(k, w, seed);
  },
);

// ── to learn and to laugh ────────────────────────────────────────────
/** Asks, waits, and rings when it is wrong. Nobody has got it to blush yet. */
export const teacher = thing("teaching machine", (k: Kit, seed: number = 1) => {
  const [stuff, c] = plate(k);
  for (const x of [-0.42, 0.42])
    k.at(x, 0.2, 0, Math.PI / 2, () => k.gear("metal", 0.2, 0.06, 8, IRON, 4));
  block(k, 0, 0.2, 0, 0.85, 1, 0.6);
  k.box("plain", 0, 0.45, 0.31, 0.6, 0.5, 0.04, "#27433a");
  for (let i = 0; i < 3; i++)
    k.box(
      "plain",
      -0.12 + i * 0.05,
      0.56 + i * 0.12,
      0.335,
      0.3 - i * 0.05,
      0.03,
      0.01,
      "#e8f0e0",
    );
  k.box(stuff, 0, 1.24, 0, 0.62, 0.46, 0.48, c, 0, 0.9);
  for (const x of [-0.15, 0.15]) {
    k.hoop("gold", x, 1.52, 0.25, 0.11, 0.025, BRASS, true, 12);
    k.pane("glow", x, 1.52, 0.26, 0.1, some(["#c8f05a", "#7fd8ff"], seed), 12);
  }
  k.box("metal", 0, 1.31, 0.24, 0.26, 0.06, 0.03, DARK);
  k.box("plain", 0, 1.7, 0, 0.62, 0.05, 0.62, DARK);
  k.drum("plain", 0, 1.68, 0, 0.2, 0.05, 8, DARK);
  k.beam("gold", [0.28, 1.72, 0.28], [0.3, 1.52, 0.32], 0.014, BRASS, 4);
  k.tube(
    "metal",
    [
      [0.44, 1, 0],
      [0.75, 0.95, 0.1],
      [0.9, 1.3, 0.25],
    ],
    0.05,
    IRON,
    6,
  );
  k.beam("plain", [0.86, 1.22, 0.2], [1.12, 1.95, 0.42], 0.018, "#b89a72", 4);
  k.tube(
    "metal",
    [
      [-0.44, 1, 0],
      [-0.68, 0.8, 0.15],
      [-0.6, 0.72, 0.38],
    ],
    0.05,
    IRON,
    6,
  );
  k.lathe(
    "gold",
    -0.6,
    0.55,
    0.4,
    [
      [0.11, 0],
      [0.07, 0.12],
      [0, 0.17],
    ],
    9,
    BRASS,
  );
});
export const slate = thing(
  "chalk board",
  (k: Kit, w: number = 2.2, seed: number = 1) => {
    panel(k, w, 2.1, "#27433a");
    k.box("plain", 0, 0.62, 0.05, w, 0.05, 0.14, styleOf(k).wood);
    const ink = "#e8f0e0";
    for (let i = 0; i < 4; i++) {
      const l = 0.3 + dice(seed + i) * 0.5;
      k.box(
        "plain",
        -w * 0.42 + l / 2,
        1.7 - i * 0.22,
        0.02,
        l,
        0.035,
        0.02,
        ink,
      );
    }
    k.hoop("plain", w * 0.22, 1.35, 0.03, 0.3, 0.014, ink, true, 20);
    k.tube(
      "plain",
      [
        [w * 0.22 - 0.26, 1.2, 0.03],
        [w * 0.22 + 0.26, 1.2, 0.03],
        [w * 0.22, 1.65, 0.03],
        [w * 0.22 - 0.26, 1.2, 0.03],
      ],
      0.012,
      ink,
      4,
    );
    for (let i = 0; i < 3; i++)
      k.box(
        "plain",
        -0.3 + i * 0.16,
        0.67,
        0.07,
        0.1,
        0.04,
        0.04,
        [ink, "#ffd36a", "#ff9ad0"][i],
      );
  },
);
/** For two who are friends, or are until noon. */
export const schoolbench = thing("school bench", (k: Kit, seed: number = 1) => {
  const s = styleOf(k);
  k.box("plain", 0, 0.52, 0.2, 1.05, 0.06, 0.42, s.wood);
  for (const x of [-0.45, 0.45]) {
    k.box("plain", x, 0, 0.2, 0.08, 0.54, 0.36, s.dark);
    k.box("plain", x, 0, -0.32, 0.08, 0.3, 0.26, s.dark);
  }
  k.box("plain", 0, 0.3, -0.32, 1.05, 0.06, 0.28, dye(k, seed));
  k.box("plain", -0.24, 0.58, 0.2, 0.3, 0.02, 0.22, "#3a4a48");
  k.box("plain", 0.24, 0.58, 0.18, 0.24, 0.05, 0.2, some(s.cloth, seed + 2));
  g.cog(k, 0.44, 0.58, 0.26, seed);
});
/** Boards, a curtain, and lava for footlights: nobody forgets their words twice. */
export const stage = thing(
  "stage",
  (k: Kit, w: number = 4, d: number = 2, act: number = 0, seed: number = 1) => {
    const s = styleOf(k);
    const n = Math.round(w / 0.4);
    for (let i = 0; i < n; i++)
      k.box(
        "plain",
        -w / 2 + ((i + 0.5) * w) / n,
        0,
        0,
        w / n - 0.015,
        0.34,
        d,
        shade(s.wood, 0.8 + dice(i + seed) * 0.4),
      );
    k.box("plain", 0, 0, d / 2 - 0.02, w, 0.35, 0.06, s.dark);
    for (let i = 0; i < w * 1.6; i++) {
      const x =
        -w / 2 + 0.35 + (i * (w - 0.7)) / Math.max(1, Math.ceil(w * 1.6) - 1);
      k.ball("glow", x, 0.4, d / 2 - 0.12, 0.08, i % 2 ? LAVA : HOT, 7);
    }
    for (const x of [-1, 1])
      post(k, x * (w / 2 - 0.1), -d / 2 + 0.15, 2.7, 0.08);
    k.beam(
      "plain",
      [-w / 2, 2.62, -d / 2 + 0.15],
      [w / 2, 2.62, -d / 2 + 0.15],
      0.06,
      s.dark,
    );
    const c = dye(k, seed);
    const m = Math.round(w / 0.22);
    for (let i = 0; i < m; i++) {
      const x = -w / 2 + 0.2 + (i * (w - 0.4)) / (m - 1);
      const mid = Math.abs(x) / (w / 2);
      k.drum(
        "plain",
        x,
        mid > 0.42 ? 0.34 : 1.75 + mid * 0.6,
        -d / 2 + 0.15,
        0.1,
        mid > 0.42 ? 2.25 : 0.85 - mid * 0.6,
        6,
        i % 2 ? c : shade(c, 0.75),
      );
    }
    k.at(0, 0.34, -0.05, 0, () => {
      if (act === 0) {
        g.drums(k, seed);
        k.at(-w * 0.32, 0, 0, 0, () => g.gong(k, 0.42));
      } else if (act === 1) {
        // The two halves of somebody about to be put back together.
        for (const x of [-0.62, 0.62]) {
          k.box("plain", x, 0, 0, 0.85, 0.72, 0.55, dye(k, 1));
          k.box("gold", x, 0.34, 0.28, 0.86, 0.07, 0.03, BRASS);
        }
        k.ball("plain", -1.15, 0.45, 0, 0.17, "#7fa05a", 9);
        for (const z of [-0.12, 0.12])
          k.box("plain", 1.12, 0.3, z, 0.22, 0.3, 0.12, "#57505a");
      } else {
        for (const [i, x] of [-0.8, 0, 0.8].entries())
          bug(k, x, 0, 0.1, 0, 0.9 + dice(seed + i) * 0.3, seed + i);
        for (const x of [-0.8, 0, 0.8])
          k.drum("plain", x, 0.4, 0, 0.13, 0.16, 8, dye(k, x));
      }
    });
  },
);
/** Six lanes, six beetles, and always the wrong one in front. */
export const track = thing(
  "beetle track",
  (k: Kit, w: number = 3.6, seed: number = 1) => {
    const d = w * 0.52;
    const s = styleOf(k);
    const at = (t: number, r: number): [number, number] => [
      Math.sin(t) * (w / 2) * r,
      Math.cos(t) * (d / 2) * r,
    ];
    const n = 28;
    const ring = (r0: number, r1: number, y: number, col: string) => {
      for (let i = 0; i < n; i++) {
        const [a, b] = [(i / n) * TAU, ((i + 1) / n) * TAU];
        const [p, q, u, v] = [at(a, r0), at(b, r0), at(b, r1), at(a, r1)];
        k.quad(
          "plain",
          [
            [p[0], y, p[1]],
            [v[0], y, v[1]],
            [u[0], y, u[1]],
            [q[0], y, q[1]],
          ],
          col,
        );
      }
    };
    for (const [r, h] of [
      [1, 0.62],
      [0.42, 0.62],
    ])
      for (let i = 0; i < n; i++) {
        const [a, b] = [at((i / n) * TAU, r), at(((i + 1) / n) * TAU, r)];
        k.quad(
          "plain",
          [
            [a[0], 0, a[1]],
            [b[0], 0, b[1]],
            [b[0], h, b[1]],
            [a[0], h, a[1]],
          ],
          i % 2 ? s.wood : dye(k, 1),
        );
        k.quad(
          "plain",
          [
            [b[0], 0, b[1]],
            [a[0], 0, a[1]],
            [a[0], h, a[1]],
            [b[0], h, b[1]],
          ],
          s.dark,
        );
      }
    ring(0.42, 1, 0.46, "#b0905a");
    for (const r of [0.6, 0.8]) ring(r, r + 0.02, 0.475, "#f0e6c8");
    ring(0.001, 0.42, 0.6, dye(k, 4));
    for (let i = 0; i < 6; i++) {
      const t = 1 + dice(seed + i) * 2.6;
      const [x, z] = at(t, [0.52, 0.7, 0.9][i % 3]);
      bug(k, x, 0.47, z, t + Math.PI / 2, 0.52, seed + i);
    }
    for (const x of [-0.3, 0.3])
      k.beam(
        "plain",
        [x * w * 0.3, 0.6, 0],
        [x * w * 0.3, 1.35, 0],
        0.03,
        s.dark,
      );
    k.box("plain", 0, 1.1, 0, w * 0.22, 0.34, 0.04, PAPER);
    for (let i = 0; i < 4; i++)
      k.box(
        "plain",
        -w * 0.075 + i * w * 0.05,
        1.18,
        0.02,
        0.08,
        0.16,
        0.02,
        some(s.cloth, i),
      );
  },
);
/** Round and round it goes, and where it stops has been agreed on. */
export const fortune = thing("wheel of luck", (k: Kit, r: number = 0.8) => {
  for (const x of [-1, 1])
    k.beam(
      "plain",
      [x * 0.55, 0, -0.25],
      [x * 0.08, r + 0.5, -0.1],
      0.06,
      styleOf(k).dark,
    );
  k.box("plain", 0, 0, -0.1, 1.3, 0.1, 0.6, styleOf(k).dark);
  k.at(0, r + 0.42, 0, 0, () => {
    const n = 12;
    const col = [...styleOf(k).cloth, PAPER];
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i / n) * TAU, ((i + 1) / n) * TAU];
      k.tri(
        "plain",
        [
          [0, 0, 0.03],
          [Math.cos(a) * r, Math.sin(a) * r, 0.03],
          [Math.cos(b) * r, Math.sin(b) * r, 0.03],
        ],
        col[i % col.length],
      );
      k.ball(
        "gold",
        Math.cos(a) * r * 0.96,
        Math.sin(a) * r * 0.96,
        0.06,
        0.035,
        BRASS,
        5,
      );
    }
    k.hoop("gold", 0, 0, 0, r, 0.05, BRASS, true, 28);
    k.ball("glow", 0, 0, 0.05, 0.11, HOT, 9);
    k.box("plain", 0, r - 0.04, 0.09, 0.07, 0.26, 0.03, "#c8342e", 0, 1.8);
  });
});
/** They hit each other with a fish. It is a very old play. */
export const puppets = thing("puppet booth", (k: Kit, seed: number = 1) => {
  const c = dye(k, seed);
  for (const x of [-0.72, 0.72]) post(k, x, 0, 2.3, 0.06);
  for (let i = 0; i < 6; i++)
    k.box(
      "plain",
      -0.625 + i * 0.25,
      0,
      0.05,
      0.25,
      1.15,
      0.06,
      i % 2 ? c : PAPER,
    );
  k.box("plain", 0, 1.15, 0.08, 1.6, 0.07, 0.3, styleOf(k).wood);
  k.box("plain", 0, 1.95, 0.04, 1.62, 0.36, 0.08, shade(c, 0.8));
  k.box("plain", 0, 1.2, -0.2, 1.5, 0.8, 0.03, "#2a2430");
  for (const [i, x] of [-0.32, 0.32].entries()) {
    k.lathe(
      "plain",
      x,
      1.2,
      0.02,
      [
        [0.16, 0],
        [0.09, 0.28],
        [0, 0.28],
      ],
      8,
      dye(k, i + 5),
    );
    k.ball("plain", x, 1.58, 0.02, 0.12, i ? "#7fa05a" : "#c98d7a", 8);
    k.box("plain", x * 0.75, 1.55, 0.12, 0.05, 0.05, 0.12, "#c8342e");
  }
  k.beam("plain", [0.16, 1.42, 0.08], [-0.16, 1.66, 0.1], 0.05, "#8fb0c0", 6);
});
/** Two rows. Those behind have paid less and hear more. */
export const stands = thing("stepped bench", (k: Kit, w: number = 2.4) => {
  for (let j = 0; j < 2; j++) {
    const h = 0.42 + j * 0.42;
    const z = 0.26 - j * 0.5;
    for (const x of [-0.42, 0, 0.42])
      k.box("plain", x * w, 0, z, 0.14, h, 0.4, styleOf(k).dark);
    k.box("plain", 0, h, z, w, 0.08, 0.48, j ? styleOf(k).wood : dye(k, 2));
  }
});
/** The bigger the pipes, the further off the neighbours. */
export const organ = thing(
  "steam organ",
  (k: Kit, w: number = 1.7, seed: number = 1) => {
    block(k, 0, 0, -0.1, w, 0.85, 0.62);
    k.box("plain", 0, 0.78, 0.3, w * 0.8, 0.06, 0.26, styleOf(k).wood);
    for (let i = 0; i < 11; i++)
      k.box(
        "plain",
        -w * 0.36 + i * w * 0.072,
        0.84,
        0.32,
        w * 0.06,
        0.03,
        0.18,
        i % 3 ? "#f0e6cc" : DARK,
      );
    const n = Math.round(w / 0.19);
    for (let i = 0; i < n; i++) {
      const t = Math.abs(i / (n - 1) - 0.5) * 2;
      const h = 0.8 + (1 - t) * 0.95 + dice(seed + i) * 0.12;
      const x = -w / 2 + ((i + 0.5) * w) / n;
      k.drum("gold", x, 0.85, -0.18, 0.075, h, 9, i % 2 ? BRASS : COPPER);
      k.box("plain", x, 1.05, -0.1, 0.07, 0.07, 0.03, DARK);
    }
    k.box("glow", 0, 0.12, 0.21, w * 0.4, 0.18, 0.04, LAVA);
  },
);

// ── at home ──────────────────────────────────────────────────────────
/** Everything soft the family has ever found, in a ring. */
export const nest = thing(
  "nest",
  (k: Kit, r: number = 1.05, seed: number = 1) => {
    const s = styleOf(k);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      k.ball(
        "plain",
        Math.sin(a) * r * 0.84,
        0.17,
        Math.cos(a) * r * 0.84,
        0.3 * (r / 1.05),
        some([...s.cloth, "#a08a5a", s.wood], seed + i * 3),
        7,
        0.75,
      );
    }
    k.drum("plain", 0, 0, 0, r * 0.8, 0.2, 14, shade(s.cloth[1], 0.6));
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4 + seed;
      const q = r * 0.36;
      k.box(
        "plain",
        Math.sin(a) * q,
        0.18,
        Math.cos(a) * q,
        0.44,
        0.13,
        0.36,
        some(s.cloth, seed + i * 5),
        0,
        0.8,
      );
    }
    k.at(0.1, 0.3, 0.1, seed, () => {
      // Somebody is always in it.
      k.ball("plain", 0, 0.06, 0, 0.22, dye(k, 3), 9, 0.7);
      k.ball("plain", 0.22, 0.08, 0.05, 0.12, "#7fa05a", 8);
      for (const z of [-1, 1])
        k.lathe(
          "plain",
          0.22,
          0.12,
          0.05 + z * 0.1,
          [
            [0.035, 0],
            [0, 0.16],
          ],
          4,
          "#7fa05a",
        );
    });
  },
);
/** A bed with doors, for people who like it small and brass. */
export const boxbed = thing("box bed", (k: Kit, seed: number = 1) => {
  const s = styleOf(k);
  const [w, d] = [2.1, 1.1];
  block(k, 0, 0, 0, w, 0.5, d, s.wood);
  for (const x of [-0.7, 0, 0.7]) {
    k.box("plain", x, 0.1, d / 2 + 0.01, 0.6, 0.28, 0.03, shade(s.wood, 1.25));
    k.ball("gold", x, 0.24, d / 2 + 0.04, 0.035, BRASS, 6);
  }
  k.box("plain", 0, 0.5, 0, w - 0.14, 0.16, d - 0.1, dye(k, seed), 0, 0.96);
  k.box("plain", -w / 2 + 0.32, 0.64, 0, 0.36, 0.13, 0.7, BONE);
  k.box("plain", 0, 0.5, -d / 2 + 0.03, w, 1.25, 0.06, s.dark);
  for (const x of [-1, 1]) {
    k.box("plain", x * (w / 2 - 0.04), 0.5, 0, 0.08, 1.25, d, s.wood);
    k.box(
      "plain",
      x * (w / 2 - 0.26),
      0.62,
      d / 2 - 0.03,
      0.4,
      1.1,
      0.05,
      dye(k, seed + 2),
    );
  }
  for (let i = 0; i < 5; i++) {
    const t = (i / 4 - 0.5) * 2;
    k.box(
      "plain",
      t * w * 0.42,
      1.72 + (1 - t * t) * 0.16,
      0,
      w / 4.6,
      0.07,
      d + 0.08,
      s.wood,
    );
  }
  k.ball("glow", 0.4, 1.4, -0.3, 0.07, s.lamp, 8);
});
/** Hewn out of the wall by somebody's grandmother, and still warm. */
export const stonebed = thing("stone bed", (k: Kit, seed: number = 1) => {
  const c = "#7d7a78";
  k.box("plain", 0, 0, 0, 2.5, 0.5, 1.5, shade(c, 0.85), 0, 0.97);
  for (let i = 0; i < 6; i++)
    k.ball(
      "plain",
      -1 + i * 0.4,
      0.55 + dice(i + seed) * 0.35 + (i % 5 ? 0.35 : 0),
      -0.52,
      0.36,
      shade(c, 0.7 + dice(i * 3) * 0.4),
      6,
      1.2,
    );
  k.box("plain", 0.1, 0.5, 0.1, 2.1, 0.13, 1.15, "#7c6650", 0, 0.94);
  k.box("plain", 0.3, 0.62, 0.1, 1.6, 0.12, 1.1, dye(k, seed), 0, 0.92);
  k.box("plain", -0.9, 0.62, 0.1, 0.42, 0.2, 0.8, BONE, 0, 0.85);
  k.box("glow", 0, 0.1, 0.735, 1.3, 0.14, 0.04, EMBER);
  g.gem(k, 0.8, 1.05, -0.32, seed);
  g.gem(k, -0.2, 1.4, -0.3, seed + 1);
});
/** It ate three heroes. Now it heats the soup. */
export const maw = thing("skull hearth", (k: Kit) => {
  k.box("plain", 0, 0, 0, 2.1, 0.16, 1.2, "#5f5054");
  k.ball("plain", 0, 1.2, -0.12, 0.82, BONE, 12, 0.75);
  k.box("glow", 0, 0.16, 0.1, 1.05, 0.55, 0.6, EMBER, 0, 0.8);
  for (let i = 0; i < 6; i++)
    k.ball("glow", -0.4 + i * 0.16, 0.24, 0.44, 0.1, some(COALS, i), 6);
  k.box("plain", 0, 0.7, 0.28, 1.2, 0.22, 0.6, BONE, 0, 0.8);
  k.box("plain", 0, 0.16, 0.5, 1.4, 0.1, 0.2, BONE);
  for (let i = 0; i < 6; i++) {
    const x = -0.5 + i * 0.2;
    k.lathe(
      "plain",
      x,
      0.5,
      0.54,
      [
        [0.001, 0],
        [0.065, 0.22],
      ],
      5,
      "#f0e6cc",
    );
    if (i % 2)
      k.lathe(
        "plain",
        x + 0.1,
        0.25,
        0.54,
        [
          [0.055, 0],
          [0, 0.2],
        ],
        5,
        "#f0e6cc",
      );
  }
  for (const x of [-1, 1]) {
    k.box("plain", x * 0.62, 0.16, 0.2, 0.2, 0.75, 0.6, "#c9b99a");
    k.ball("plain", x * 0.32, 1.28, 0.46, 0.2, DARK, 9);
    k.ball("glow", x * 0.32, 1.26, 0.6, 0.07, LAVA, 7);
    k.tube(
      "plain",
      [
        [x * 0.6, 1.55, -0.1],
        [x * 1, 1.8, 0],
        [x * 1.05, 2.35, 0.15],
      ],
      [0.15, 0.11, 0.02],
      "#b8a888",
      7,
    );
  }
  k.drum("metal", 0, 1.65, -0.35, 0.16, 0.95, 9, IRON);
});
/** A crack in the floor with a chimney over it. All of the kitchen hangs on it. */
export const vent = thing("lava stove", (k: Kit, r: number = 0.7) => {
  const [stuff, c] = plate(k);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    k.ball(
      "plain",
      Math.sin(a) * r,
      0.12,
      Math.cos(a) * r,
      0.23,
      shade("#77706c", 0.7 + dice(i) * 0.5),
      6,
      0.9,
    );
  }
  k.drum("glow", 0, 0.03, 0, r * 0.82, 0.08, 14, LAVA);
  k.at(0, 0.1, 0, 0, () =>
    lumps(k, 0, r, r, 6, 0.09, [EMBER, "#5a2418"], "glow"),
  );
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.5;
    k.beam(
      "metal",
      [Math.sin(a) * r * 1.05, 0.1, Math.cos(a) * r * 1.05],
      [Math.sin(a) * r * 0.9, 1.5, Math.cos(a) * r * 0.9],
      0.04,
      IRON,
    );
  }
  k.lathe(
    stuff,
    0,
    1.45,
    0,
    [
      [r * 1.12, 0],
      [r * 1.08, 0.1],
      [r * 0.4, 0.65],
      [0.16, 0.8],
      [0.16, 1.6],
      [0, 1.6],
    ],
    12,
    c,
  );
  k.hoop("gold", 0, 1.48, 0, r * 1.12, 0.03, BRASS, false, 20);
  k.at(0, 0.55, 0, 0, () => {
    k.hoop("metal", 0, 0, 0, r * 0.55, 0.03, IRON, false, 14);
    g.pot(k, 0, 0, 0, 0.27);
  });
  for (const a of [0.2, 1.4, 5]) {
    const [x, z] = [Math.sin(a) * r * 1.08, Math.cos(a) * r * 1.08];
    k.beam("metal", [x, 1.2, z], [x, 1.47, z], 0.012, IRON, 3);
    k.ball("metal", x, 1.12, z, 0.11, some([COPPER, "#3a3638"], a), 8, 0.7);
  }
});
/** Sleeps in the fire, wakes for scraps. */
export const lizard = thing("fire lizard", (k: Kit, seed: number = 1) => {
  k.lathe(
    "metal",
    0,
    0,
    0,
    [
      [0.34, 0],
      [0.5, 0.26],
      [0.42, 0.26],
      [0.34, 0.12],
    ],
    12,
    IRON,
  );
  k.drum("glow", 0, 0.14, 0, 0.4, 0.05, 12, LAVA);
  const c = some(["#c8542a", "#b83a4a", "#d08a2a"], seed);
  const pts = Array.from({ length: 12 }, (_, i): V3 => {
    const a = i * 0.5;
    const r = 0.33 - i * 0.009;
    return [Math.sin(a) * r, 0.27, Math.cos(a) * r];
  });
  k.tube(
    "plain",
    pts,
    pts.map((_, i) =>
      i < 2 ? 0.1 : 0.12 * Math.sin((1 - (i - 1) / 11) * 1.5),
    ),
    c,
    8,
  );
  k.ball("plain", 0.02, 0.32, 0.4, 0.12, c, 9, 0.8);
  for (const x of [-0.06, 0.09])
    k.ball("glow", x, 0.38, 0.47, 0.025, "#ffe08a", 5);
  for (let i = 2; i < 9; i += 2)
    k.lathe(
      "plain",
      pts[i][0],
      0.36,
      pts[i][2],
      [
        [0.05, 0],
        [0, 0.12],
      ],
      4,
      shade(c, 0.6),
    );
});
/** A bat, the wrong way up, which for it is the right one. */
export const perch = thing("bat perch", (k: Kit, seed: number = 1) => {
  post(k, 0, 0, 1.85, 0.05);
  k.drum("plain", 0, 0, 0, 0.27, 0.08, 9, styleOf(k).dark);
  k.beam("plain", [-0.5, 1.72, 0], [0.5, 1.72, 0], 0.03, styleOf(k).wood);
  for (const [i, x] of [-0.32, 0.3].entries()) {
    const c = some(["#5a4a5a", "#6a4a3a", "#4a5060"], seed + i);
    k.ball("plain", x, 1.45, 0.02, 0.11, c, 8, 1.5);
    k.ball("plain", x, 1.24, 0.04, 0.085, shade(c, 1.2), 8);
    for (const s of [-1, 1]) {
      k.lathe(
        "plain",
        x + s * 0.05,
        1.06,
        0.03,
        [
          [0.001, 0],
          [0.04, 0.12],
        ],
        4,
        c,
      );
      k.tri(
        "plain",
        [
          [x, 1.62, 0.06],
          s > 0 ? [x + 0.03, 1.2, 0.12] : [x - 0.2, 1.4, 0],
          s > 0 ? [x + 0.2, 1.4, 0] : [x - 0.03, 1.2, 0.12],
        ],
        shade(c, 0.7),
      );
      k.ball("glow", x + s * 0.035, 1.24, 0.12, 0.016, "#ffd36a", 4);
    }
  }
});
/** One pulls the lever and stands back: breakfast. */
export const cooker = thing("breakfast machine", (k: Kit, seed: number = 1) => {
  const s = styleOf(k);
  block(k, 0, 0, 0, 2, 0.86, 0.72);
  k.box("plain", 0, 0.86, 0, 2.08, 0.06, 0.8, s.dark);
  k.box("glow", -0.55, 0.2, 0.36, 0.5, 0.3, 0.04, HOT);
  k.lathe(
    "metal",
    -0.6,
    0.92,
    -0.05,
    [
      [0.28, 0],
      [0.32, 0.3],
      [0.14, 0.6],
      [0.1, 1.2],
    ],
    12,
    COPPER,
  );
  k.tube(
    "metal",
    [
      [-0.6, 1.95, -0.05],
      [-0.2, 2.1, -0.05],
      [0.25, 1.9, -0.05],
      [0.25, 1.5, 0],
    ],
    0.05,
    BRASS,
    7,
  );
  k.lathe(
    "gold",
    0.25,
    1.25,
    0,
    [
      [0.05, 0],
      [0.2, 0.22],
      [0.16, 0.22],
    ],
    10,
    BRASS,
  );
  g.mug(k, 0.25, 0.92, 0.05, 1.3);
  k.at(0.78, 1.4, -0.1, 0, () =>
    k.gear("gold", 0.3, 0.04, 11, s.folk === "goblin" ? RUST : BRASS),
  );
  k.beam("metal", [0.78, 0.9, -0.12], [0.78, 1.4, -0.12], 0.04, IRON);
  g.loaf(k, 0.72, 0.92, 0.2, seed);
  k.beam("metal", [1.04, 0.6, 0.2], [1.2, 1.15, 0.28], 0.025, IRON);
  k.ball("plain", 1.2, 1.18, 0.28, 0.06, "#c84a3a", 7);
  dial(k, 0.4, 0.55, 0.38, 0.13, 2);
  dial(k, 0.74, 0.55, 0.38, 0.13, 0.4);
});
/** Two chains and a seat. In a house on a lean one swings by oneself. */
export const swing = thing("swing seat", (k: Kit, seed: number = 1) => {
  for (const x of [-0.85, 0.85]) {
    k.beam("plain", [x, 0, 0.5], [x * 0.95, 2.1, 0], 0.055, styleOf(k).dark);
    k.beam("plain", [x, 0, -0.5], [x * 0.95, 2.1, 0], 0.055, styleOf(k).dark);
  }
  k.beam("plain", [-0.95, 2.1, 0], [0.95, 2.1, 0], 0.07, styleOf(k).wood);
  for (const x of [-0.5, 0.5])
    for (const z of [-0.18, 0.2])
      k.beam("metal", [x, 0.55, z], [x, 2.08, 0], 0.016, STEEL, 4);
  k.box("plain", 0, 0.5, 0.02, 1.15, 0.12, 0.5, dye(k, seed));
  k.box("plain", 0, 0.62, -0.2, 1.15, 0.45, 0.1, dye(k, seed + 1));
});
/** A tub on stilts over the kitchen fire: the heat is paid for once. */
export const laundry = thing("mangle", (k: Kit, seed: number = 1) => {
  const s = styleOf(k);
  for (const x of [-0.55, 0.55]) post(k, x, 0, 1.3, 0.07);
  for (const y of [0.78, 1.04])
    lying(
      k,
      "plain",
      [
        [-0.5, 0.12],
        [0.5, 0.12],
      ],
      y,
      s.wood,
    );
  k.quad(
    "plain",
    [
      [-0.32, 0.4, 0.34],
      [0.32, 0.4, 0.34],
      [0.32, 0.92, 0.08],
      [-0.32, 0.92, 0.08],
    ],
    dye(k, seed),
  );
  k.at(0.7, 1.04, 0, Math.PI / 2, () =>
    k.hoop("metal", 0, 0, 0, 0.25, 0.03, IRON, true, 14),
  );
  k.lathe(
    "plain",
    0,
    0,
    0.4,
    [
      [0.32, 0],
      [0.4, 0.36],
      [0.34, 0.36],
      [0.3, 0.16],
    ],
    12,
    s.dark,
  );
  k.ball("plain", 0, 0.32, 0.4, 0.24, dye(k, seed), 8, 0.6);
});
/** A rock with a face, and a bowl of gravel. */
export const petrock = thing("pet rock", (k: Kit, seed: number = 1) => {
  k.drum("plain", 0, 0, 0, 0.62, 0.05, 12, dye(k, seed));
  k.ball("plain", -0.05, 0.32, -0.05, 0.36, "#8a8478", 7, 0.85);
  k.ball("plain", 0.12, 0.62, -0.02, 0.17, "#8a8478", 6);
  for (const x of [0.06, 0.2]) k.ball("plain", x, 0.67, 0.12, 0.035, DARK, 5);
  k.lathe(
    "metal",
    0.42,
    0.05,
    0.3,
    [
      [0.1, 0],
      [0.15, 0.1],
      [0.12, 0.1],
      [0, 0.04],
    ],
    9,
    COPPER,
  );
  k.at(0.42, 0.1, 0.3, 0, () => lumps(k, 0, 0.12, 0.12, 5, 0.04, ROCKS));
});
/** Where the smallest one is, most of the time. */
export const cradle = thing("cradle", (k: Kit, seed: number = 1) => {
  const s = styleOf(k);
  for (const x of [-0.5, 0.5])
    k.tube(
      "plain",
      [
        [x, 0.14, -0.4],
        [x, 0.03, -0.18],
        [x, 0.03, 0.18],
        [x, 0.14, 0.4],
      ],
      0.035,
      s.dark,
    );
  k.box("plain", 0, 0.16, 0, 1.05, 0.34, 0.5, s.wood, 0, 1.15);
  k.box("plain", 0.1, 0.46, 0, 0.8, 0.1, 0.46, dye(k, seed));
  k.ball("plain", -0.36, 0.56, 0, 0.13, "#8fae6a", 8);
  k.tube(
    "metal",
    [
      [-0.6, 0.4, 0],
      [-0.62, 1.15, 0],
      [-0.3, 1.25, 0],
    ],
    0.02,
    IRON,
    5,
  );
  for (const t of [-0.1, 0.1])
    k.at(-0.3 + t, 1.05, 0, 0, () => k.gear("gold", 0.08, 0.015, 6, BRASS, 3));
});
/** From up there to down here, with a cushion. */
export const slide = thing("slide", (k: Kit, seed: number = 1) => {
  const c = dye(k, seed);
  for (const x of [-0.32, 0.32]) {
    post(k, x, -0.95, 1.9, 0.055);
    k.tube(
      "plain",
      [
        [x, 1.7, -0.8],
        [x, 1.1, -0.2],
        [x, 0.42, 0.45],
        [x, 0.3, 0.9],
      ],
      0.05,
      styleOf(k).dark,
    );
  }
  const at: [number, number][] = [
    [1.62, -0.85],
    [1.02, -0.22],
    [0.36, 0.44],
    [0.24, 0.92],
  ];
  for (let i = 0; i < 3; i++)
    k.quad(
      "plain",
      [
        [-0.3, at[i + 1][0], at[i + 1][1]],
        [0.3, at[i + 1][0], at[i + 1][1]],
        [0.3, at[i][0], at[i][1]],
        [-0.3, at[i][0], at[i][1]],
      ],
      i % 2 ? c : shade(c, 0.8),
    );
  for (let i = 0; i < 6; i++)
    k.beam(
      "plain",
      [-0.32, 0.25 + i * 0.27, -0.98],
      [0.32, 0.25 + i * 0.27, -0.98],
      0.028,
      styleOf(k).wood,
    );
  k.box("plain", 0, 0, 1.12, 0.8, 0.2, 0.42, dye(k, seed + 3), 0, 0.88);
});

// ── more for makers and growers ──────────────────────────────────────
/** Where rope is made: three strings from the wheel, one rope to the hook, and a long way to walk. */
export const ropewalk = thing(
  "rope walk",
  (k: Kit, w: number = 5, seed: number = 1) => {
    const s = styleOf(k);
    const [stuff, m] = plate(k);
    const [l, r] = [-w / 2 + 0.3, w / 2 - 0.25];
    block(k, l, 0, 0, 0.42, 0.7, 0.7);
    k.box("plain", l + 0.1, 0.7, 0, 0.14, 0.85, 0.12, s.dark);
    k.at(l + 0.2, 1.15, 0, Math.PI / 2, () =>
      k.gear("gold", 0.36, 0.06, 12, BRASS, 5),
    );
    k.box("glow", l, 0.2, 0.36, 0.22, 0.18, 0.05, LAVA);
    k.box(stuff, r, 0, 0, 0.4, 0.14, 0.6, m);
    k.box("plain", r, 0.14, 0, 0.13, 1.1, 0.13, s.dark);
    k.box("gold", r - 0.1, 1.02, 0, 0.12, 0.12, 0.12, BRASS);
    const half = l + (r - l) * 0.62;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.5;
      const c = dye(k, i + seed);
      k.tube(
        "plain",
        [
          [l + 0.25, 1.15 + Math.cos(a) * 0.24, Math.sin(a) * 0.24],
          [(l + half) / 2, 1.08 + Math.cos(a) * 0.12, Math.sin(a) * 0.12],
          [half, 1.05, 0],
        ],
        0.025,
        c,
        5,
      );
      // Behind the comb the three go round each other.
      k.tube(
        "plain",
        Array.from({ length: 14 }, (_, j): V3 => {
          const t = j / 13;
          const b = a + t * TAU * 2.2;
          return [
            half + (r - 0.15 - half) * t,
            1.05 + Math.cos(b) * 0.035 + 0.03 * t,
            Math.sin(b) * 0.035,
          ];
        }),
        0.034,
        c,
        5,
      );
    }
    k.box("plain", half, 0, 0, 0.5, 0.1, 0.5, s.dark);
    k.box("plain", half, 0.1, 0, 0.1, 0.8, 0.1, s.wood);
    k.box("plain", half, 0.88, 0, 0.12, 0.34, 0.42, s.wood);
  },
);
/** Rope, rolled up by somebody who has done it before. */
export const coils = thing("coils of rope", (k: Kit, seed: number = 1) => {
  for (const [i, [x, z, r, n]] of (
    [
      [-0.4, -0.05, 0.34, 4],
      [0.35, -0.2, 0.29, 6],
      [0.3, 0.42, 0.24, 2],
    ] as const
  ).entries())
    for (let j = 0; j < n; j++)
      k.hoop(
        "plain",
        x + (dice(seed + i * 5 + j) - 0.5) * 0.04,
        0.055 + j * 0.095,
        z,
        r,
        0.055,
        shade(i === 1 ? dye(k, seed) : "#c9ae78", 0.88 + (j % 2) * 0.14),
        false,
        14,
      );
});
/** A garden standing up: moss on a slope, a drip pipe above it and a lamp that thinks it is the sun. */
export const mossframe = thing(
  "moss frame",
  (k: Kit, w: number = 2, seed: number = 1) => {
    const s = styleOf(k);
    const [stuff, m] = plate(k);
    for (const x of [-1, 1]) {
      const p = x * (w / 2 - 0.05);
      k.beam("plain", [p, 0, -0.34], [p, 1.72, -0.34], 0.05, s.dark);
      k.beam("plain", [p, 0, 0.42], [p, 1.4, -0.3], 0.045, s.dark);
    }
    const green = ["#4f8f4a", "#7fae3c", "#3f8a78", "#a8b84a", "#5f7f3a"];
    for (let j = 0; j < 3; j++) {
      const [y, z] = [0.24 + j * 0.4, 0.24 - j * 0.21];
      k.box("plain", 0, y, z, w - 0.1, 0.13, 0.34, s.wood);
      for (let i = 0; i < w * 3.4; i++) {
        const x = (i / (w * 3.4) - 0.5) * (w - 0.35) + 0.08;
        const q = dice(seed + i * 3 + j * 11);
        k.ball(
          "plain",
          x,
          y + 0.15,
          z + (q - 0.5) * 0.12,
          0.13 + q * 0.07,
          some(green, seed + j * 2 + Math.floor(i / 3)),
          7,
          0.75,
        );
        if (q > 0.72)
          k.ball("glow", x, y + 0.31, z + 0.05, 0.035, "#a8ffb0", 5);
      }
    }
    k.beam(stuff, [-w / 2, 1.72, -0.3], [w / 2, 1.72, -0.3], 0.05, m);
    for (let i = 0; i < 4; i++) {
      const x = (i / 3 - 0.5) * (w - 0.5);
      k.beam(stuff, [x, 1.72, -0.3], [x, 1.62, -0.18], 0.025, m);
      k.ball("water", x, 1.55, -0.16, 0.03, "#7fd8e8", 5);
    }
  },
);
