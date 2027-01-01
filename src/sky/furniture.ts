/** What stands in the rooms of the city. Each piece stands on the floor in its own middle and looks along z. */
import { GOLD, PALE, shade } from "./city";
import { Kit, type V3 } from "./kit";
import { dice } from "./plan";

export const WOOD = "#8a5f3f";
export const DARK = "#4c3527";
export const IRON = "#515a6b";
const TAU = Math.PI * 2;
export const some = <T>(list: readonly T[], n: number): T =>
  list[Math.floor(dice(n) * list.length) % list.length];

/** What it is called goes with it, so that it can be spoken of, used and taken away. */
const thing =
  <A extends unknown[]>(name: string, draw: (k: Kit, ...a: A) => unknown) =>
  (k: Kit, ...a: A) =>
    k.thing(name, () => void draw(k, ...a));

/** One thing for sale, standing on a shelf: at most half as wide as it is far to the next. */
export type Ware = (k: Kit, x: number, y: number, z: number, n: number) => void;
const PAINTS = [
  "#d9667a",
  "#4f8fc9",
  "#e0a13f",
  "#5aa88a",
  "#8d6cc0",
  "#e8e2d2",
  "#c9704a",
];
const jar =
  (cols: string[], glass = true): Ware =>
  (k, x, y, z, n) => {
    k.drum("plain", x, y, z, 0.11, 0.22, 9, some(cols, n));
    if (glass) k.drum("glass", x, y, z, 0.13, 0.3, 9, "#dff3ff");
    k.drum("gold", x, y + 0.3, z, 0.12, 0.05, 9, PALE);
  };
const loaf: Ware = (k, x, y, z, n) =>
  k.ball(
    "plain",
    x,
    y + 0.1,
    z,
    0.16,
    some(["#c98d4e", "#b3743a", "#dba866", "#a8652f"], n),
    10,
    0.62,
  );
const box: Ware = (k, x, y, z, n) => {
  const h = 0.16 + dice(n) * 0.2;
  k.box("plain", x, y, z, 0.26, h, 0.2, some(PAINTS, n * 3));
  k.box("gold", x, y + h * 0.4, z, 0.27, 0.04, 0.21, GOLD);
};
const books: Ware = (k, x, y, z, n) => {
  for (let i = 0; i < 4; i++) {
    const h = 0.24 + dice(n * 5 + i) * 0.12;
    k.box(
      "plain",
      x - 0.13 + i * 0.085,
      y,
      z,
      0.07,
      h,
      0.2,
      some(["#7b3f46", "#2f5070", "#49643f", "#8a6b2f", "#533f70"], n * 9 + i),
    );
  }
};
const hat: Ware = (k, x, y, z, n) => {
  const c = some(PAINTS, n);
  k.drum("plain", x, y, z, 0.2, 0.03, 14, c);
  k.drum("plain", x, y, z, 0.12, 0.2, 12, shade(c, 0.85), 0, 0.85);
};
const clock: Ware = (k, x, y, z, n) => {
  k.hoop("gold", x, y + 0.17, z, 0.13, 0.03, GOLD, true, 16);
  k.at(x, y + 0.17, z, 0, () => {
    k.tri(
      "plain",
      [
        [-0.1, -0.08, 0],
        [0.1, -0.08, 0],
        [0, 0.12, 0],
      ],
      "#fbf5e6",
    );
    k.beam(
      "metal",
      [0, 0, 0.02],
      [Math.sin(n) * 0.09, Math.cos(n) * 0.09, 0.02],
      0.01,
      DARK,
    );
  });
};
const pot: Ware = (k, x, y, z, n) =>
  k.lathe(
    "plain",
    x,
    y,
    z,
    [
      [0.07, 0],
      [0.15, 0.12],
      [0.08, 0.26],
      [0.1, 0.31],
    ],
    12,
    some(["#b8694a", "#4f8fa9", "#d8cbb0", "#7b9a6a"], n),
  );
const ball: Ware = (k, x, y, z, n) =>
  k.ball("plain", x, y + 0.13, z, 0.13, some(PAINTS, n), 10);
const lamp: Ware = (k, x, y, z) => {
  k.drum("gold", x, y, z, 0.1, 0.05, 10, GOLD);
  k.ball("glow", x, y + 0.17, z, 0.09, "#ffcf8a", 8);
  k.hoop("gold", x, y + 0.3, z, 0.07, 0.015, GOLD, true, 10);
};
const tool: Ware = (k, x, y, z, n) => {
  k.beam("plain", [x, y, z], [x, y + 0.3, z], 0.025, WOOD, 6);
  k.box("metal", x, y + 0.26, z, 0.2, 0.09, 0.08, some([IRON, "#9aa5b8"], n));
};
const wheel: Ware = (k, x, y, z) =>
  k.at(x, y + 0.17, z, 0, () => k.gear("gold", 0.17, 0.02, 9, GOLD, 4));
const bottle: Ware = (k, x, y, z, n) =>
  k.lathe(
    "glass",
    x,
    y,
    z,
    [
      [0.08, 0],
      [0.08, 0.18],
      [0.03, 0.25],
      [0.03, 0.33],
    ],
    9,
    some(["#8fe0b0", "#ffcf8a", "#a9c8ff", "#e59ac0"], n),
  );
const roll: Ware = (k, x, y, z, n) =>
  k.beam(
    "plain",
    [x, y + 0.08, z - 0.12],
    [x, y + 0.08, z + 0.12],
    0.08,
    some(PAINTS, n),
    10,
  );
/** What a trade has on its shelves, by the words for it. The first that fits. */
const GOODS: [RegExp, Ware][] = [
  [/loaves|bread|bak|pies|pastr|cake|bun|toast|biscuit|dumpling/i, loaf],
  [/book|letter|map|paper|card|notebook|riddle|stationer|lesson/i, books],
  [/hat|glove|boot|shoe|stocking|wool|ribbon|cushion|pocket|cloth/i, hat],
  [/clock|watch|metronome|mirror|spectacle/i, clock],
  [/candle|lamp|lantern|light/i, lamp],
  [/gear|wheel|parts|badge|button/i, wheel],
  [/knife|ladder|brush|spoon|umbrella|key|knob|tool|nut|hardware/i, tool],
  [/wine|cordial|cider|oil|breeze|air|bubble|bottle|drinks/i, bottle],
  [/jam|honey|pickle|sweet|spice|tobacco|pipe|tea|coffee|jars/i, jar(PAINTS)],
  [/pot|kettle|bowl|china|soup|rice|noodle|pudding|supper|mug/i, pot],
  [/fruit|marble|toy|ball|root|vegetable|food|grocer/i, ball],
  [/ribbon|kite|rope|fan|postcard/i, roll],
];
export const wareOf = (words: string): Ware =>
  GOODS.find(([re]) => re.test(words))?.[1] ?? box;
export { ball, books, bottle, box, clock, jar, lamp, loaf, pot, tool, wheel };

// ── to sit at, stand behind and lie on ───────────────────────────────
export const table = thing(
  "table",
  (k: Kit, w: number, d: number, h: number = 0.85, col: string = WOOD) => {
    k.box("plain", 0, h - 0.09, 0, w, 0.09, d, col);
    k.box("plain", 0, h - 0.2, 0, w * 0.92, 0.11, d * 0.9, shade(col, 0.75));
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        k.beam(
          "plain",
          [x * (w / 2 - 0.1), 0, z * (d / 2 - 0.1)],
          [x * (w / 2 - 0.1), h - 0.1, z * (d / 2 - 0.1)],
          0.055,
          shade(col, 0.8),
          6,
        );
  },
);
export const round = thing(
  "small table",
  (k: Kit, r: number, h: number = 0.82, col: string = WOOD) => {
    k.drum("plain", 0, h - 0.08, 0, r, 0.08, 20, col);
    k.lathe(
      "gold",
      0,
      0,
      0,
      [
        [r * 0.55, 0],
        [r * 0.5, 0.05],
        [0.07, 0.12],
        [0.07, h - 0.08],
      ],
      12,
      GOLD,
    );
  },
);
export const cup = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  col = "#f6f1e6",
) => {
  k.drum("plain", x, y, z, 0.06, 0.09, 9, col, 0, 1.2);
  k.drum("plain", x, y, z, 0.11, 0.015, 10, col);
};
/** How much higher than drawn a seat is made where a narrow room makes all else smaller: people are not smaller. */
const up = (k: Kit) => 1 / Math.max(0.5, Math.min(1, k.scale));
export const stool = thing("stool", (k: Kit, col: string = "#b5544f") => {
  // As high as a human's knee: the seat that fits them (`SEAT` of the bodies).
  const u = up(k);
  k.drum("plain", 0, 0.4 * u, 0, 0.23, 0.08, 14, col);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU;
    k.beam(
      "plain",
      [Math.sin(a) * 0.2, 0, Math.cos(a) * 0.2],
      [Math.sin(a) * 0.1, 0.41 * u, Math.cos(a) * 0.1],
      0.03,
      DARK,
      5,
    );
  }
});
export const chair = thing(
  "chair",
  (k: Kit, col: string = WOOD, seat: string = "#a9484f") => {
    const u = up(k);
    k.box("plain", 0, 0.39 * u, 0, 0.52, 0.09, 0.5, seat);
    for (const x of [-1, 1]) {
      k.beam(
        "plain",
        [x * 0.23, 0, 0.21],
        [x * 0.23, 0.4 * u, 0.21],
        0.03,
        col,
        5,
      );
      k.beam(
        "plain",
        [x * 0.23, 0, -0.22],
        [x * 0.24, 0.4 * u + 0.75, -0.27],
        0.03,
        col,
        5,
      );
    }
    k.box("plain", 0, 0.4 * u + 0.35, -0.25, 0.5, 0.34, 0.05, col);
  },
);
export const armchair = thing("armchair", (k: Kit, col: string = "#7a3f52") => {
  const u = up(k);
  k.box("plain", 0, 0.08 * u, 0, 0.9, 0.32 * u, 0.8, col);
  k.box("plain", 0, 0.4 * u, -0.32, 0.9, 0.78, 0.2, shade(col, 0.9), 0, 0.92);
  for (const x of [-1, 1])
    k.box("plain", x * 0.42, 0.4 * u, 0.03, 0.16, 0.24, 0.75, shade(col, 0.82));
  k.box("plain", 0, 0.4 * u, 0.05, 0.64, 0.08, 0.6, shade(col, 1.2));
  k.box("plain", 0, 0, 0, 0.86, 0.08 * u, 0.76, shade(col, 0.7));
});
export const bench = thing("bench", (k: Kit, w: number, col: string = WOOD) => {
  // As high as a knee, also where a narrow room makes all else smaller.
  const h = 0.4 * up(k);
  k.box("plain", 0, h, 0, w, 0.08, 0.38, col);
  for (const x of [-1, 1])
    k.box("plain", x * (w / 2 - 0.15), 0, 0, 0.09, h, 0.32, shade(col, 0.7));
});
export const counter = thing(
  "counter",
  (k: Kit, w: number, col: string = WOOD, ware?: Ware) => {
    k.box("plain", 0, 0, 0, w, 0.95, 0.66, col);
    k.box("plain", 0, 0.95, 0, w + 0.14, 0.08, 0.8, shade(col, 1.35));
    k.box("gold", 0, 0.12, 0.34, w * 0.96, 0.05, 0.03, GOLD);
    const n = Math.max(2, Math.round(w / 0.8));
    for (let i = 0; i < n; i++)
      k.box(
        "plain",
        (i - (n - 1) / 2) * (w / n),
        0.25,
        0.335,
        (w / n) * 0.78,
        0.55,
        0.04,
        shade(col, 0.78),
      );
    if (ware)
      for (let i = 0; i < n; i++)
        ware(k, (i - (n - 1) / 2) * (w / n) - 0.12, 1.03, 0.06, i * 7 + w);
    // A till with a bell on it.
    k.box(
      "gold",
      w / 2 - 0.36,
      1.03,
      -0.02,
      0.34,
      0.26,
      0.3,
      "#d9a24a",
      0,
      0.8,
    );
    k.ball("gold", w / 2 - 0.36, 1.34, -0.02, 0.07, GOLD, 8);
  },
);
export const shelves = thing(
  "shelves",
  (
    k: Kit,
    w: number,
    h: number,
    ware: Ware,
    seed: number,
    col: string = DARK,
  ) => {
    k.box("plain", 0, 0, -0.17, w, h, 0.05, shade(col, 0.8));
    for (const x of [-1, 1])
      k.box("plain", (x * w) / 2, 0, 0, 0.08, h, 0.4, col);
    const rows = Math.max(2, Math.round(h / 0.62));
    for (let r = 0; r <= rows; r++) {
      const y = (r / rows) * (h - 0.06);
      k.box("plain", 0, y, 0, w, 0.06, 0.4, col);
      if (r === rows) break;
      const n = Math.max(2, Math.floor(w / 0.42));
      for (let i = 0; i < n; i++) {
        const q = seed * 3 + r * 17 + i;
        if (dice(q) > 0.86) continue;
        ware(k, (i - (n - 1) / 2) * ((w - 0.3) / n), y + 0.06, 0.02, q);
      }
    }
    k.box("gold", 0, h, 0, w + 0.14, 0.07, 0.46, GOLD);
  },
);
/** How long the beds are made in the house being furnished: an elf's house has longer ones. */
export const fit = { long: 1 };
const bedOf =
  (child: boolean) =>
  (k: Kit, col: string = "#5f7fb8", sleeper: boolean = false) => {
    // As long as its sleeper, also in a narrow room that makes all else smaller. A child's is a child's.
    const l = child
      ? Math.max(1, 0.8 / Math.max(0.3, k.scale))
      : fit.long / Math.max(0.5, Math.min(1, k.scale));
    // The head stays at the wall where the room put it; a longer bed reaches further into the room.
    const o = 1.02 * (l - 1);
    k.box("plain", 0, 0.14, o, 1.05, 0.2, 2.05 * l, DARK);
    k.box("plain", 0, 0.34, o, 0.98, 0.18, 1.96 * l, "#f3efe6");
    k.box("plain", 0, 0.44, 0.28 * l + o, 1.04, 0.14, 1.4 * l, col);
    k.box("plain", 0, 0.52, -0.72 * l + o, 0.66, 0.13, 0.36, "#ffffff");
    k.box("plain", 0, 0, -1.02 * l + o, 1.12, 1.15, 0.09, WOOD);
    k.box("plain", 0, 0, 1.02 * l + o, 1.12, 0.62, 0.08, WOOD);
    for (const x of [-1, 1])
      k.ball("gold", x * 0.52, 1.18, -1.02 * l + o, 0.07, GOLD, 8);
    if (sleeper)
      k.box("plain", 0, 0.56, 0.25 * l + o, 0.6, 0.12, 1.1 * l, shade(col, 1.1));
  };
export const bed = thing("bed", bedOf(false));
/** A small bed in a playroom, for a child. */
export const cot = thing("cot", bedOf(true));
export const wardrobe = thing("wardrobe", (k: Kit, col: string = WOOD) => {
  k.box("plain", 0, 0.08, 0, 1.25, 2.15, 0.6, col);
  k.box("plain", 0, 2.23, 0, 1.4, 0.12, 0.72, shade(col, 0.75));
  for (const x of [-1, 1]) {
    k.box("plain", x * 0.3, 0.25, 0.305, 0.52, 1.8, 0.03, shade(col, 1.25));
    k.ball("gold", x * 0.09, 1.15, 0.34, 0.035, GOLD, 6);
  }
});
export const rug = thing(
  "rug",
  (k: Kit, w: number, d: number, col: string, trim: string = PALE) => {
    k.box("plain", 0, 0.005, 0, w, 0.025, d, trim);
    k.box("plain", 0, 0.012, 0, w - 0.24, 0.026, d - 0.24, col);
    k.box("plain", 0, 0.02, 0, w * 0.5, 0.026, d * 0.45, shade(col, 1.3));
  },
);
export const mat = thing("round rug", (k: Kit, r: number, col: string) => {
  k.drum("plain", 0, 0.005, 0, r, 0.025, 30, shade(col, 1.4));
  k.drum("plain", 0, 0.012, 0, r * 0.86, 0.026, 30, col);
  k.drum("plain", 0, 0.02, 0, r * 0.45, 0.026, 24, shade(col, 1.25));
});
export const standing = thing("standing lamp", (k: Kit) => {
  k.lathe(
    "gold",
    0,
    0,
    0,
    [
      [0.22, 0],
      [0.2, 0.05],
      [0.035, 0.12],
      [0.03, 1.75],
    ],
    12,
    GOLD,
  );
  k.ball("glow", 0, 1.95, 0, 0.2, "#ffd08a", 12);
  k.hoop("gold", 0, 1.95, 0, 0.23, 0.02, GOLD, false, 18);
});
/** Hangs over a room, high enough to see everybody under it. */
export const hanging = thing(
  "hanging lamp",
  (k: Kit, y: number, r: number = 0.5, col: string = "#ffcf8a") => {
    k.hoop("gold", 0, y, 0, r, 0.04, GOLD, false, 28);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      k.ball("glow", Math.sin(a) * r, y + 0.13, Math.cos(a) * r, 0.085, col, 8);
      k.beam(
        "gold",
        [Math.sin(a) * r, y, Math.cos(a) * r],
        [0, y + 0.7, 0],
        0.015,
        GOLD,
        4,
      );
    }
    k.beam("gold", [0, y + 0.7, 0], [0, y + 1.3, 0], 0.02, GOLD, 5);
  },
);
export const plant = thing(
  "plant",
  (k: Kit, size: number = 1, col: string = "#4f9160") => {
    k.lathe(
      "plain",
      0,
      0,
      0,
      [
        [0.17 * size, 0],
        [0.25 * size, 0.4 * size],
        [0.28 * size, 0.42 * size],
      ],
      12,
      "#b8694a",
    );
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4;
      // They grow up more than out, or they would grow through the wall.
      const l = Math.min(0.62, (0.5 + dice(i * 3 + size) * 0.5) * size);
      k.quad(
        "plain",
        [
          [0, 0.4 * size, 0],
          [
            Math.sin(a + 0.35) * l * 0.55,
            0.85 * size,
            Math.cos(a + 0.35) * l * 0.55,
          ],
          [Math.sin(a) * l, 1.15 * size, Math.cos(a) * l],
          [
            Math.sin(a - 0.35) * l * 0.55,
            0.85 * size,
            Math.cos(a - 0.35) * l * 0.55,
          ],
        ],
        i % 2 ? col : shade(col, 1.25),
      );
    }
  },
);
export const crate = thing(
  "crate",
  (k: Kit, s: number = 0.7, col: string = "#a97b4e") => {
    k.box("plain", 0, 0, 0, s, s, s, col);
    for (const y of [0.04, s - 0.14])
      k.box("plain", 0, y, 0, s + 0.05, 0.1, s + 0.05, shade(col, 0.72));
  },
);
export const crates = thing(
  "crates",
  (k: Kit, seed: number, cols: number = 3) => {
    for (let i = 0; i < cols; i++) {
      const high = 1 + Math.floor(dice(seed + i * 3) * 2.6);
      for (let j = 0; j < high; j++)
        k.at(
          (i - (cols - 1) / 2) * 0.86,
          j * 0.72,
          dice(seed + i + j) * 0.12,
          (dice(seed * 3 + i + j * 5) - 0.5) * 0.3,
          () =>
            crate(
              k,
              0.7,
              some(["#a97b4e", "#92683f", "#b98d5c"], seed + i + j),
            ),
        );
    }
  },
);
export const barrel = thing(
  "barrel",
  (k: Kit, col: string = "#8d6238", full?: string) => {
    k.lathe(
      "plain",
      0,
      0,
      0,
      [
        [0.32, 0],
        [0.42, 0.45],
        [0.33, 0.92],
        [0.29, 0.92],
        [0.29, 0.84],
        [0, 0.84],
      ],
      16,
      [col, col, shade(col, 0.7), DARK, full ?? DARK],
    );
    for (const y of [0.16, 0.74])
      k.hoop("metal", 0, y, 0, 0.375, 0.025, IRON, false, 18);
  },
);
export const stove = thing("stove", (k: Kit, w: number = 1.7) => {
  k.box("metal", 0, 0, 0, w, 0.95, 0.8, "#3d4350");
  k.box("metal", 0, 0.95, 0, w + 0.1, 0.07, 0.9, "#5b6373");
  k.box("glow", 0, 0.2, 0.41, w * 0.45, 0.36, 0.03, "#ff8a3c");
  for (let i = 0; i < 4; i++)
    k.box("metal", (i - 1.5) * w * 0.12, 0.2, 0.425, 0.04, 0.38, 0.03, IRON);
  k.drum("metal", w * 0.28, 1.02, 0, 0.28, 0.34, 14, "#c0744a");
  k.ball("gold", w * 0.28, 1.4, 0, 0.05, GOLD, 6);
  k.drum("metal", -w * 0.24, 1.02, 0, 0.22, 0.2, 14, "#8f9bb0");
  k.tube(
    "metal",
    [
      [-w * 0.36, 0.95, -0.28],
      [-w * 0.36, 3.2, -0.28],
    ],
    0.14,
    "#4b5263",
    10,
  );
});
export const hearth = thing("fireplace", (k: Kit) => {
  k.box("stone", 0, 0, -0.1, 2, 1.7, 0.55, "#b9b3ab");
  k.box("plain", 0, 1.7, 0, 2.3, 0.12, 0.85, WOOD);
  k.box("stone", 0, 1.82, -0.16, 1.4, 1.9, 0.42, "#a49e97", 0, 0.8);
  k.box("plain", 0, 0.05, 0.16, 1.2, 1.1, 0.06, "#17110f");
  for (let i = 0; i < 5; i++)
    k.lathe(
      "glow",
      (i - 2) * 0.2,
      0.18,
      0.24,
      [
        [0.13, 0],
        [0.09, 0.2 + dice(i) * 0.2],
        [0, 0.5 + dice(i * 3) * 0.35],
      ],
      6,
      i % 2 ? "#ffb04a" : "#ff7d33",
    );
  for (const s of [-1, 1])
    k.beam(
      "plain",
      [-0.45, 0.14, 0.25 + s * 0.09],
      [0.45, 0.14, 0.25 + s * 0.09],
      0.08,
      DARK,
      7,
    );
});
export const tub = thing(
  "pool",
  (k: Kit, r: number, water: string = "#4fc7d4", edge: string = "#e9eef5") => {
    k.lathe(
      "stone",
      0,
      0,
      0,
      [
        [r + 0.22, 0],
        [r + 0.24, 0.5],
        [r, 0.5],
        [r, 0.36],
      ],
      28,
      edge,
    );
    k.drum("water", 0, 0.3, 0, r, 0.09, 28, water);
    k.hoop("gold", 0, 0.52, 0, r + 0.12, 0.035, GOLD, false, 32);
  },
);
export const desk = thing(
  "desk",
  (k: Kit, seed: number = 1, col: string = WOOD) => {
    table(k, 1.7, 0.85, 0.86, col);
    k.box("plain", 0.6, 0, 0, 0.42, 0.76, 0.72, shade(col, 0.85));
    for (let i = 0; i < 4; i++)
      k.at(
        -0.45 + i * 0.27,
        0.87,
        (dice(seed + i) - 0.5) * 0.3,
        dice(i * seed),
        () =>
          k.box(
            "plain",
            0,
            0,
            0,
            0.24,
            0.015 + 0.03 * dice(seed * 3 + i),
            0.32,
            "#f5ecd8",
          ),
      );
    k.at(0.65, 0.87, -0.2, 0, () => lamp(k, 0, 0, 0, 1));
    k.drum("plain", 0.36, 0.87, 0.2, 0.05, 0.08, 8, "#2a3354");
  },
);
export const workbench = thing(
  "workbench",
  (k: Kit, w: number, ware: Ware, seed: number) => {
    table(k, w, 0.85, 0.92, "#7d5a3c");
    for (let i = 0; i < Math.floor(w / 0.6); i++)
      ware(
        k,
        -w / 2 + 0.35 + i * 0.6,
        0.93,
        dice(seed + i) * 0.3 - 0.15,
        seed + i,
      );
    k.box("metal", w / 2 - 0.25, 0.92, 0.2, 0.22, 0.24, 0.3, IRON);
  },
);
export const forge = thing("forge", (k: Kit) => {
  k.box("stone", 0, 0, 0, 1.9, 0.85, 1.2, "#8e8a89");
  k.box("glow", 0, 0.84, 0.05, 1.2, 0.05, 0.7, "#ff7a2c");
  for (let i = 0; i < 12; i++)
    k.ball(
      i % 3 ? "plain" : "glow",
      (dice(i) - 0.5) * 1.1,
      0.92,
      (dice(i * 3) - 0.5) * 0.6 + 0.05,
      0.1,
      i % 3 ? "#2b2526" : "#ffa04a",
      6,
    );
  k.lathe(
    "metal",
    0,
    1.9,
    -0.1,
    [
      [1.05, 0],
      [0.32, 0.9],
      [0.3, 2],
    ],
    4,
    IRON,
    0,
    Math.PI / 4,
  );
});
export const anvil = thing("anvil", (k: Kit) => {
  k.drum("plain", 0, 0, 0, 0.3, 0.5, 10, DARK);
  k.box("metal", 0, 0.5, 0, 0.3, 0.16, 0.26, IRON);
  k.box("metal", 0, 0.66, 0, 0.74, 0.16, 0.3, "#6c7689");
  k.lathe(
    "metal",
    0.36,
    0.74,
    0,
    [
      [0.08, -0.08],
      [0.08, 0.08],
      [0, 0.08],
    ],
    8,
    "#6c7689",
  );
});
export const bigwheel = thing(
  "great wheel",
  (k: Kit, r: number, col: string = GOLD) => {
    k.at(0, r + 0.15, 0, 0, () => k.gear("gold", r, r * 0.07, 16, col));
    for (const s of [-1, 1])
      k.beam(
        "metal",
        [s * r * 0.5, 0, 0.15],
        [0, r + 0.15, 0.1],
        0.06,
        IRON,
        6,
      );
  },
);
export const millstone = thing("millstone", (k: Kit) => {
  k.drum("stone", 0, 0, 0, 1.25, 0.5, 26, "#a9a6a0");
  k.drum("stone", 0, 0.52, 0, 1.12, 0.36, 26, "#c9c5bc");
  k.hoop("metal", 0, 0.7, 0, 1.13, 0.04, IRON, false, 30);
  k.beam("plain", [0, 0.85, 0], [0, 4.2, 0], 0.13, WOOD, 9);
  k.at(0, 3.3, 0, 0, () => {
    k.hoop("gold", 0, 0, 0, 0.75, 0.08, GOLD, false, 24);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU;
      k.beam(
        "gold",
        [0, 0, 0],
        [Math.sin(a) * 0.75, 0, Math.cos(a) * 0.75],
        0.04,
        GOLD,
        4,
      );
    }
  });
  k.lathe(
    "plain",
    0.35,
    1.2,
    0,
    [
      [0.1, 0],
      [0.55, 0.7],
      [0.5, 0.7],
    ],
    4,
    WOOD,
    0,
    0.7,
  );
});
export const sack = thing("sack", (k: Kit, col: string = "#d8c7a2") => {
  k.lathe(
    "plain",
    0,
    0,
    0,
    [
      [0.24, 0],
      [0.31, 0.25],
      [0.24, 0.58],
      [0.1, 0.68],
      [0.17, 0.82],
    ],
    10,
    col,
  );
});
export const stage = thing(
  "stage",
  (k: Kit, w: number, d: number, col: string = "#9b2f44") => {
    k.box("plain", 0, 0, 0, w, 0.5, d, DARK);
    k.box("plain", 0, 0.5, 0, w, 0.05, d, WOOD);
    k.box("gold", 0, 0.42, d / 2 + 0.02, w, 0.06, 0.04, GOLD);
    for (const s of [-1, 1])
      for (let i = 0; i < 5; i++)
        k.beam(
          "plain",
          [s * (w / 2 - 0.1 - i * 0.16), 0.55, -d / 2 + 0.2 + (i % 2) * 0.1],
          [s * (w / 2 - 0.1 - i * 0.16), 3.6, -d / 2 + 0.2 + (i % 2) * 0.1],
          0.12,
          i % 2 ? col : shade(col, 0.8),
          8,
        );
    k.box("plain", 0, 3.4, -d / 2 + 0.25, w, 0.5, 0.2, shade(col, 0.9));
    k.box("gold", 0, 3.36, -d / 2 + 0.36, w, 0.07, 0.05, GOLD);
    for (let i = 0; i < Math.round(w); i++)
      k.ball(
        "glow",
        (i - (Math.round(w) - 1) / 2) * 0.95,
        0.62,
        d / 2 - 0.12,
        0.07,
        "#ffe0a0",
        7,
      );
  },
);
export const telescope = thing("telescope", (k: Kit, size: number = 1) => {
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.5;
    k.beam(
      "plain",
      [Math.sin(a) * 0.9 * size, 0, Math.cos(a) * 0.9 * size],
      [0, 1.5 * size, 0],
      0.07 * size,
      WOOD,
      7,
    );
  }
  k.tube(
    "gold",
    [
      [0, 1.1 * size, -1.1 * size],
      [0, 1.6 * size, 0],
      [0, 2.5 * size, 1.9 * size],
    ],
    [0.14 * size, 0.2 * size, 0.3 * size],
    GOLD,
    16,
  );
  k.ball("glass", 0, 2.5 * size, 1.9 * size, 0.29 * size, "#bfe6ff", 12);
});
export const bell = thing("bell", (k: Kit, r: number = 0.8) => {
  for (const s of [-1, 1]) {
    k.beam(
      "plain",
      [s * r * 1.7, 0, -0.4],
      [s * r * 1.5, r * 3.6, 0],
      0.11,
      WOOD,
      7,
    );
    k.beam(
      "plain",
      [s * r * 1.7, 0, 0.4],
      [s * r * 1.5, r * 3.6, 0],
      0.11,
      WOOD,
      7,
    );
  }
  k.beam("plain", [-r * 1.8, r * 3.6, 0], [r * 1.8, r * 3.6, 0], 0.13, DARK, 8);
  k.lathe(
    "gold",
    0,
    r * 1.7,
    0,
    [
      [r, 0],
      [r * 0.82, r * 0.35],
      [r * 0.6, r * 1.2],
      [r * 0.35, r * 1.55],
      [0, r * 1.7],
    ],
    20,
    GOLD,
  );
  k.beam("gold", [0, r * 3.3, 0], [0, r * 3.6, 0], 0.07, GOLD, 6);
  k.ball("metal", 0, r * 1.62, 0, r * 0.16, IRON, 8);
  k.beam("plain", [0, r * 1.6, 0], [0.1, 0.8, 0.1], 0.025, "#d8c7a2", 5);
});
/** Little doors for letters, or for keys. */
export const holes = thing(
  "pigeonholes",
  (k: Kit, w: number, h: number, seed: number) => {
    k.box("plain", 0, 0, -0.1, w, h, 0.3, DARK);
    const [nx, ny] = [Math.round(w / 0.42), Math.round((h - 0.5) / 0.36)];
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < ny; j++) {
        const x = (i - (nx - 1) / 2) * (w / nx);
        const y = 0.45 + j * 0.36;
        k.box("plain", x, y, 0.06, (w / nx) * 0.82, 0.29, 0.02, "#1f1712");
        if (dice(seed + i * 7 + j) > 0.4)
          k.box(
            "plain",
            x,
            y + 0.02,
            0.08,
            (w / nx) * 0.6,
            0.18,
            0.03,
            some(["#f5ecd8", "#e9d5b0", "#cfe0ef"], seed + i + j * 3),
          );
      }
  },
);
export const board = thing(
  "chart board",
  (k: Kit, w: number, col: string = "#2c4a3f", text: number = 4) => {
    k.box("plain", 0, 1.1, 0, w + 0.18, 1.55, 0.06, WOOD);
    k.box("plain", 0, 1.19, 0.03, w, 1.37, 0.03, col);
    for (let i = 0; i < text; i++)
      k.box(
        "plain",
        -w * 0.06 * (i % 2),
        1.42 + i * 0.25,
        0.055,
        w * (0.55 + dice(i + w) * 0.25),
        0.045,
        0.01,
        "#dfe9e2",
      );
  },
);
export const pin = thing("notice board", (k: Kit, w: number, seed: number) => {
  k.box("plain", 0, 1.1, 0, w, 1.6, 0.06, "#a77f55");
  for (let i = 0; i < Math.round(w * 4); i++)
    k.box(
      "plain",
      (dice(seed + i) - 0.5) * (w - 0.5),
      1.2 + dice(seed + i * 3) * 1.05,
      0.05 + i * 0.002,
      0.26,
      0.34,
      0.01,
      some(["#f5ecd8", "#ffe3a8", "#cfe0ef", "#f3c9c4"], seed + i),
    );
});
export const planter = thing(
  "planter",
  (k: Kit, w: number, d: number, seed: number) => {
    k.box("plain", 0, 0, 0, w, 0.5, d, "#7d5a3c");
    k.box("plain", 0, 0.5, 0, w - 0.14, 0.03, d - 0.14, "#3b2a20");
    for (let i = 0; i < Math.round(w * 3); i++) {
      const x = (i / (w * 3) - 0.5) * (w - 0.3) + 0.12;
      const z = (dice(seed + i) - 0.5) * (d - 0.4);
      const h = 0.35 + dice(seed + i * 5) * 0.5;
      k.beam("plain", [x, 0.5, z], [x, 0.5 + h, z], 0.02, "#4f7f4a", 4);
      k.ball(
        "plain",
        x,
        0.5 + h * 0.6,
        z,
        0.17,
        some(["#4f9160", "#6bb06a", "#3f7f58"], seed + i),
        6,
      );
      if (dice(i * 7 + seed) > 0.45)
        k.ball(
          dice(i) > 0.7 ? "glow" : "plain",
          x,
          0.52 + h,
          z,
          0.09,
          some(["#ffd98a", "#e4687a", "#b9c8ff"], i + seed),
          7,
        );
    }
  },
);
export const tank = thing(
  "tank",
  (k: Kit, r: number, h: number, col: string = "#c0744a") => {
    k.drum("metal", 0, 0.2, 0, r, h, 20, col);
    k.dome("metal", 0, 0.2 + h, 0, r, r * 0.6, shade(col, 1.15), 20);
    for (const f of [0.15, 0.5, 0.85])
      k.hoop("gold", 0, 0.2 + h * f, 0, r * 1.02, 0.04, GOLD, false, 24);
    k.at(0, 0.2 + h * 0.62, r, 0, () => {
      k.hoop("gold", 0, 0, 0.05, 0.2, 0.035, GOLD, true, 16);
      k.beam("plain", [0, 0, 0.07], [0.1, 0.1, 0.07], 0.015, "#d9566f", 4);
    });
  },
);
export const pipe = thing(
  "pipe",
  (k: Kit, pts: V3[], r: number = 0.11, col: string = "#c0744a") => {
    k.tube("metal", pts, r, col, 9);
    for (const p of pts) k.ball("gold", ...p, r * 1.35, GOLD, 9);
  },
);
export const curio = thing("curiosity", (k: Kit, seed: number) => {
  k.box("plain", 0, 0, 0, 0.7, 0.95, 0.7, "#e6e0d4");
  k.box("gold", 0, 0.95, 0, 0.78, 0.05, 0.78, GOLD);
  const n = Math.floor(dice(seed) * 5);
  if (n === 0)
    k.ball(
      "glass",
      0,
      1.35,
      0,
      0.32,
      some(["#a9c8ff", "#ffb7d0", "#b9ffd9"], seed),
      14,
    );
  else if (n === 1)
    k.at(0, 1.45, 0, 0.4, () => k.gear("gold", 0.4, 0.04, 12, GOLD));
  else if (n === 2)
    k.lathe(
      "plain",
      0,
      1,
      0,
      [
        [0.12, 0],
        [0.32, 0.3],
        [0.14, 0.65],
        [0.2, 0.75],
      ],
      14,
      some(PAINTS, seed),
    );
  else if (n === 3)
    k.lathe(
      "glow",
      0,
      1.05,
      0,
      [
        [0, 0],
        [0.2, 0.3],
        [0, 0.85],
      ],
      5,
      "#8df0e4",
    );
  else
    for (let i = 0; i < 3; i++)
      k.hoop(
        "gold",
        0,
        1.4,
        0,
        0.18 + i * 0.09,
        0.02,
        i % 2 ? PALE : GOLD,
        i % 2 === 0,
        24,
      );
});
export const easel = thing("easel", (k: Kit, col: string = "#7fb3d8") => {
  for (const s of [-1, 1])
    k.beam("plain", [s * 0.45, 0, 0.2], [s * 0.1, 2, -0.1], 0.03, WOOD, 5);
  k.beam("plain", [0, 0, -0.6], [0, 1.9, -0.1], 0.03, WOOD, 5);
  k.box("plain", 0, 0.8, 0.05, 0.95, 0.75, 0.04, "#f5ecd8");
  k.box("plain", 0, 0.86, 0.08, 0.83, 0.3, 0.01, "#5f9a6a");
  k.box("plain", 0, 1.16, 0.08, 0.83, 0.33, 0.01, col);
});
export const music = thing("piano", (k: Kit) => {
  k.box("plain", 0, 0, 0, 1.6, 1.25, 0.6, "#2d1f1c");
  k.box("plain", 0, 0.75, 0.42, 1.5, 0.1, 0.34, "#2d1f1c");
  k.box("plain", 0, 0.85, 0.42, 1.4, 0.03, 0.28, "#fbf7ee");
  for (let i = 0; i < 10; i++)
    if (i % 7 !== 2 && i % 7 !== 6)
      k.box("plain", -0.6 + i * 0.135, 0.88, 0.36, 0.06, 0.03, 0.16, "#17110f");
  k.at(0, 0, 1.05, Math.PI, () => stool(k));
});
export const rack = thing("rack", (k: Kit) => {
  k.box("plain", 0, 0.9, 0, 1.8, 0.1, 0.12, WOOD);
  k.box("plain", 0, 0, 0, 1.8, 0.12, 0.4, WOOD);
  for (let i = 0; i < 5; i++) {
    const x = -0.7 + i * 0.35;
    k.beam("plain", [x, 0.05, 0.12], [x, 2.1, -0.05], 0.028, DARK, 5);
    k.lathe(
      "metal",
      x,
      2.1,
      -0.05,
      [
        [0.07, 0],
        [0.09, 0.08],
        [0, 0.36],
      ],
      4,
      "#b9c4d6",
    );
  }
});
export const beacon = thing("lamp of the tower", (k: Kit, r: number = 0.7) => {
  k.drum("stone", 0, 0, 0, r * 1.2, 0.9, 16, "#dfe4ed");
  k.hoop("gold", 0, 0.92, 0, r * 1.15, 0.05, GOLD, false, 24);
  k.ball("glow", 0, 1.6, 0, r * 0.55, "#fff0b8", 16);
  k.drum("glass", 0, 0.95, 0, r, 1.35, 12, "#dff3ff");
  k.dome("gold", 0, 2.3, 0, r * 1.15, r * 0.7, GOLD, 16);
});
export const washing = thing(
  "washing line",
  (k: Kit, w: number, seed: number) => {
    for (const s of [-1, 1])
      k.beam(
        "plain",
        [(s * w) / 2, 0, 0],
        [(s * w) / 2, 2.4, 0],
        0.05,
        WOOD,
        6,
      );
    k.beam("plain", [-w / 2, 2.35, 0], [w / 2, 2.35, 0], 0.015, "#e6e0d4", 4);
    const n = Math.floor(w / 0.62);
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 0.62;
      const l = 0.7 + dice(seed + i) * 0.7;
      k.box(
        "plain",
        x,
        2.35 - l,
        0,
        0.5,
        l,
        0.03,
        some(["#ffffff", "#cfe0ef", "#f3c9c4", "#ffe3a8"], seed + i),
      );
    }
  },
);
export const globe = thing("globe", (k: Kit, r: number = 0.45) => {
  k.lathe(
    "plain",
    0,
    0,
    0,
    [
      [0.35, 0],
      [0.06, 0.15],
      [0.06, 0.6],
    ],
    12,
    WOOD,
  );
  k.ball("plain", 0, 0.65 + r, 0, r, "#3f86a9", 18);
  k.hoop("gold", 0, 0.65 + r, 0, r * 1.15, 0.03, GOLD, false, 28);
  k.hoop("gold", 0, 0.65 + r, 0, r * 1.15, 0.03, GOLD, true, 28);
});

// ── for weighing, winding, sewing, copying and tuning; and the fairies' own ──
export const oven = thing("oven", (k: Kit) => {
  k.box("stone", 0, 0, 0, 1.6, 1.25, 1.1, "#b9805a");
  k.dome("stone", 0, 1.25, 0, 0.75, 0.45, "#a56f4c");
  k.box("plain", 0, 0.45, 0.56, 0.7, 0.45, 0.03, "#2b2120");
  k.box("glow", 0, 0.5, 0.55, 0.5, 0.25, 0.03, "#ff8a3c");
  k.beam("metal", [0.45, 1.6, -0.2], [0.45, 2.4, -0.3], 0.1, IRON, 8);
});
export const kneading = thing("kneading table", (k: Kit, seed: number = 1) => {
  table(k, 1.8, 0.9, 0.9, "#c9a77c");
  for (let i = 0; i < 3; i++) loaf(k, -0.55 + i * 0.5, 0.9, (dice(seed + i) - 0.5) * 0.3, seed + i);
  k.box("plain", 0.5, 0.9, 0.2, 0.5, 0.02, 0.35, "#f5efe2"); // flour
});
export const urn = thing("tea urn", (k: Kit) => {
  table(k, 1.1, 0.6, 0.85, DARK);
  k.lathe("gold", 0, 0.85, 0, [[0.18, 0], [0.24, 0.12], [0.22, 0.5], [0.08, 0.62], [0.05, 0.7]], 14, GOLD);
  k.beam("gold", [0, 1.05, 0.22], [0, 1.0, 0.36], 0.025, GOLD, 6);
  for (const x of [-0.38, 0.38]) cup(k, x, 0.85, 0.12);
});
/** For an elf who writes standing: as high as an elf's elbow, its top tilted, an inkwell and a candle. */
export const highDesk = thing("high desk", (k: Kit, col: string = DARK) => {
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      k.beam("plain", [x * 0.5, 0, z * 0.25], [x * 0.5, 1.12, z * 0.25], 0.04, col, 6);
  k.box("plain", 0, 0.42, 0, 1.0, 0.04, 0.5, shade(col, 0.9)); // a shelf for books
  books(k, -0.15, 0.46, 0, 3);
  k.at(0, 1.18, 0, 0, () => {
    k.at(0, 0, 0, 0, () => k.box("plain", 0, -0.06, 0, 1.15, 0.06, 0.62, col));
    k.box("plain", 0.05, 0.0, 0.02, 0.5, 0.012, 0.36, "#f5ecd8");
  });
  k.drum("plain", 0.45, 1.18, -0.2, 0.04, 0.07, 8, "#1d2340");
  k.beam("plain", [0.45, 1.25, -0.2], [0.52, 1.5, -0.24], 0.008, "#f3f0ea", 4);
});
export const lectern = thing("lectern", (k: Kit, col: string = WOOD) => {
  k.lathe("plain", 0, 0, 0, [[0.3, 0], [0.08, 0.1], [0.07, 1.05]], 10, col);
  k.box("plain", 0, 1.08, 0, 0.62, 0.06, 0.46, shade(col, 1.15));
  k.box("plain", 0, 1.15, 0, 0.5, 0.05, 0.36, "#f1e6cf");
});
export const bookcase = thing("bookcase", (k: Kit, w: number, seed: number) =>
  shelves(k, w, 2.6, books, seed, "#5a3b2a"),
);
export const scales = thing("scales", (k: Kit) => {
  table(k, 1.2, 0.7, 0.85, WOOD);
  k.beam("gold", [0, 0.85, 0], [0, 1.45, 0], 0.03, GOLD, 6);
  k.beam("gold", [-0.38, 1.45, 0], [0.38, 1.45, 0], 0.018, GOLD, 5);
  for (const x of [-0.36, 0.36]) {
    k.beam("gold", [x, 1.45, 0], [x, 1.15, 0], 0.006, GOLD, 4);
    k.drum("gold", x, 1.13, 0, 0.14, 0.02, 12, GOLD);
  }
  for (let i = 0; i < 4; i++) k.drum("metal", -0.45 + i * 0.1, 0.85, 0.25, 0.035 + i * 0.008, 0.05 + i * 0.02, 8, IRON);
});
export const sewing = thing("sewing table", (k: Kit, col: string = "#c9704a") => {
  table(k, 1.4, 0.75, 0.78, WOOD);
  k.box("plain", -0.2, 0.78, 0, 0.7, 0.02, 0.5, col); // cloth
  k.box("metal", 0.4, 0.78, -0.1, 0.36, 0.2, 0.16, "#2f3340");
  k.beam("metal", [0.25, 0.98, -0.1], [0.25, 1.2, -0.1], 0.03, "#2f3340", 6);
  for (let i = 0; i < 3; i++) k.drum("plain", -0.55 + i * 0.12, 0.78, 0.28, 0.04, 0.07, 8, some(PAINTS, i + 3));
});
/** Wheels, a pendulum and a face, wound by hand and kept in tune. */
export const clockwork = thing("clockwork", (k: Kit, seed: number = 1) => {
  k.box("plain", 0, 0, 0, 1.2, 0.9, 0.6, DARK);
  k.box("plain", 0, 0.9, -0.15, 1.1, 1.3, 0.3, shade(WOOD, 0.9));
  for (let i = 0; i < 3; i++)
    k.at(-0.32 + i * 0.32, 1.25 + (i % 2) * 0.35, 0.02, dice(seed + i) * 3, () =>
      k.gear("gold", 0.16 + (i % 2) * 0.06, 0.02, 10, GOLD, 4),
    );
  k.beam("gold", [0, 1.9, 0.05], [0.1, 1.0, 0.05], 0.012, GOLD, 4);
  k.ball("gold", 0.1, 1.0, 0.05, 0.07, GOLD, 8);
  k.hoop("gold", 0, 2.0, 0.02, 0.16, 0.025, GOLD, true, 18);
});
export const harp = thing("harp", (k: Kit) => {
  k.box("plain", 0, 0, 0, 0.5, 0.12, 0.4, WOOD);
  k.tube("gold", [[-0.15, 0.12, 0], [-0.2, 1.0, 0], [-0.05, 1.55, 0], [0.25, 1.7, 0]], 0.045, GOLD, 6);
  k.beam("plain", [-0.15, 0.12, 0], [0.28, 1.68, 0], 0.05, WOOD, 6);
  for (let i = 1; i < 8; i++) {
    const t = i / 8;
    k.beam("glass", [-0.15 + 0.43 * t, 0.12 + 1.56 * t, 0], [-0.18 + 0.1 * t, 0.12 + (1.45 - 0.2 * t) * t + 0.3, 0], 0.004, "#f3e8c8", 3);
  }
});
export const washtub = thing("wash tub", (k: Kit) => {
  k.lathe("plain", 0, 0, 0, [[0.4, 0], [0.5, 0.6], [0.52, 0.66]], 16, "#a97b4e");
  k.drum("water", 0, 0.48, 0, 0.46, 0.04, 16, "#b9dcea");
  k.box("plain", 0.55, 0, 0, 0.12, 0.85, 0.5, "#c9b79a"); // washboard
});
/** A board high on a wall with a fairy's things on it: a bed in a matchbox, a thimble, a spool. */
export const fairyShelf = thing("fairy shelf", (k: Kit, y: number, seed: number = 1) => {
  k.box("plain", 0, y, 0, 0.8, 0.05, 0.3, some([WOOD, "#c9a77c", "#7d5a3c"], seed));
  for (const x of [-0.32, 0.32]) k.beam("gold", [x, y - 0.22, -0.13], [x, y, 0.1], 0.015, GOLD, 4);
  k.box("plain", 0, y + 0.05, 0, 0.74, 0.05, 0.2, some(PAINTS, seed)); // the little bed, along the shelf
  k.box("plain", -0.3, y + 0.1, -0.02, 0.12, 0.04, 0.12, "#ffffff");
  k.drum("gold", 0.34, y + 0.1, 0.1, 0.035, 0.06, 8, GOLD); // a thimble
  k.ball("glow", 0.34, y + 0.32, -0.1, 0.03, "#fff0b0", 6);
});
/** A woven nest that hangs from the ceiling on three cords, open at the top: a fairy sleeps in it. */
export const fairyNest = thing("fairy nest", (k: Kit, y: number, top: number, col: string = "#b98f5a") => {
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU;
    k.beam("plain", [Math.sin(a) * 0.4, y + 0.28, Math.cos(a) * 0.4], [0, y + 0.8, 0], 0.008, "#6e5a44", 4);
  }
  k.beam("plain", [0, y + 0.8, 0], [0, top, 0], 0.01, "#6e5a44", 4);
  // As wide as a fairy is long (`BED.fairy` of the bodies), so that she lies in it and not over its rim.
  k.lathe("plain", 0, y, 0, [[0, 0], [0.26, 0.03], [0.39, 0.14], [0.42, 0.28]], 14, col);
  k.drum("plain", 0, y + 0.06, 0, 0.34, 0.05, 12, "#f0e4d0"); // a quilt of petals
  k.ball("glow", 0, y + 0.8, 0, 0.03, "#fff0b0", 6);
});
/** A folding screen of three panels, so that beds in a sitting room or a kitchen stand apart. */
export const screen = thing("screen", (k: Kit, w: number, col: string = "#c9b79a") => {
  const p = w / 3;
  for (let i = 0; i < 3; i++)
    k.at((i - 1) * p, 0, i === 1 ? 0 : 0.18, i === 0 ? 0.35 : i === 2 ? -0.35 : 0, () => {
      k.box("plain", 0, 0.08, 0, p - 0.04, 1.6, 0.04, col);
      k.box("plain", 0, 0, 0, p, 0.08, 0.06, WOOD);
      k.box("plain", 0, 1.68, 0, p, 0.06, 0.06, WOOD);
    });
});
