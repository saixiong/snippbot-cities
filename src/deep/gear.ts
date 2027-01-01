/**
 * What stands in the rooms of the underground city. Each piece stands on the floor in its own middle, with its
 * back to -z, and looks along z. `k.folk` says whose house it is, and nearly every piece is made in four ways:
 * goblins nail together what others threw away, gnomes work in brass and small drawers, trolls stack stone and
 * lay hides on it, orcs rivet black iron. Sizes are in the units of whoever lives there, so a stool is always
 * a stool: the house as a whole is bigger for trolls and smaller for gnomes.
 */
import { choose, dice } from "./base";
import type { Kit, V3 } from "./kit";
import { shade } from "./rock";
import type { Folk } from "./stone";
import { BRASS, COPPER, IRON, RUST, VERDIGRIS } from "./works";

const TAU = Math.PI * 2;
export const some = <T>(list: readonly T[], n: number): T => choose(list, n);
export interface Style {
  folk: Folk;
  wood: string;
  dark: string;
  iron: string;
  trim: string;
  cloth: readonly string[];
  lamp: string;
}
const STYLES: readonly Style[] = [
  {
    ...{ folk: "goblin", wood: "#857a5e", dark: "#4b463c", iron: "#77705a" },
    ...{ trim: "#c98b3a", lamp: "#d8f07a" },
    cloth: ["#d9508c", "#7ac943", "#f0a93a", "#39b8a8", "#c84a3a"],
  },
  {
    ...{ folk: "gnome", wood: "#b39c80", dark: "#6d5a4e", iron: "#7c7f86" },
    ...{ trim: BRASS, lamp: "#ffd58a" },
    cloth: ["#e8c65a", "#4fa8c9", "#e07a4a", "#9a7ad0", "#4f9a8a"],
  },
  {
    ...{ folk: "troll", wood: "#8d867c", dark: "#5f5b58", iron: "#6c6a6a" },
    ...{ trim: "#b8a888", lamp: "#8fd8ff" },
    cloth: ["#8a7458", "#6a8a9a", "#a08a5a", "#7a6a8a"],
  },
  {
    ...{ folk: "orc", wood: "#57505a", dark: "#35313a", iron: "#4a474c" },
    ...{ trim: "#d9c9a2", lamp: "#ff9a5a" },
    cloth: ["#c8342e", "#d9862e", "#8a2a3a", "#3a4a6a"],
  },
];
/** How whoever lives here makes things. */
export const styleOf = (k: Kit): Style => STYLES[(k.folk || 1) - 1];
const is = (k: Kit, f: Folk) => styleOf(k).folk === f;
const cloth = (k: Kit, col?: string) =>
  col ?? choose(styleOf(k).cloth, k.seed * 1.31);

/** What it is called goes with it, so that it can be spoken of, used and taken away. */
export const thing =
  <A extends unknown[]>(name: string, draw: (k: Kit, ...a: A) => unknown) =>
  (k: Kit, ...a: A) =>
    k.thing(name, () => void draw(k, ...a));

// ── small things on shelves and tables ───────────────────────────────
/** One thing for sale or for use, standing on something: at most 0.3 wide. */
export type Ware = (k: Kit, x: number, y: number, z: number, n: number) => void;
export const ingot: Ware = (k, x, y, z, n) => {
  const col = some(["#c9ccd4", COPPER, BRASS, "#8f97a4"], n * 3.1);
  for (let i = 0; i < 3; i++)
    k.box(
      "metal",
      ...([x + (i - 1) * (i === 2 ? 0 : 0.1), y + (i === 2 ? 0.08 : 0), z] as [
        number,
        number,
        number,
      ]),
      ...([0.1, 0.08, 0.24, col, 0, 0.8] as const),
    );
};
export const gem: Ware = (k, x, y, z, n) => {
  const col = some(["#7fd8ff", "#ff7ab8", "#8affb0", "#c99aff", "#ffd36a"], n);
  k.lathe(
    "glow",
    ...([x, y, z] as const),
    [
      [0, 0],
      [0.09, 0.09],
      [0.07, 0.17],
      [0, 0.2],
    ],
    ...([6, shade(col, 0.6)] as const),
  );
};
export const bottle: Ware = (k, x, y, z, n) => {
  const col = some(["#7ac943", "#c84a3a", "#4fa8c9", "#e8c65a", "#9a7ad0"], n);
  k.drum("plain", x, y, z, 0.07, 0.17, 7, shade(col, 0.8));
  k.lathe(
    "glass",
    ...([x, y, z] as const),
    [
      [0.09, 0],
      [0.09, 0.2],
      [0.03, 0.28],
      [0.035, 0.36],
    ],
    ...([8, "#dff3ff"] as const),
  );
};
export const jar: Ware = (k, x, y, z, n) => {
  const h = 0.2 + dice(n) * 0.12;
  const col = some(["#a5634a", "#8b8450", "#6f7f66", "#b0805c", "#7c5f70"], n);
  k.lathe(
    "plain",
    ...([x, y, z] as const),
    [
      [0.07, 0],
      [0.12, h * 0.5],
      [0.07, h],
      [0.09, h + 0.03],
      [0, h + 0.03],
    ],
    ...([9, col] as const),
  );
};
export const cog: Ware = (k, x, y, z, n) =>
  k.at(x, y + 0.13, z, dice(n) * 0.8 - 0.4, () =>
    k.gear("metal", 0.13, 0.035, 8, some([BRASS, COPPER, "#9aa0a8"], n), 3),
  );
export const blade: Ware = (k, x, y, z, n) => {
  k.box("metal", x, y + 0.12, z, 0.05, 0.34, 0.015, "#c9ccd4", 0, 0.4);
  k.box("gold", x, y + 0.1, z, 0.15, 0.03, 0.04, BRASS);
  k.box("plain", x, y, z, 0.035, 0.1, 0.035, some(["#57505a", "#35313a"], n));
};
export const loaf: Ware = (k, x, y, z, n) =>
  k.ball(
    "plain",
    ...([x, y + 0.07, z, 0.14] as const),
    some(["#a8652f", "#6c6454", "#c98d4e", "#6a5a4a"], n),
    ...([9, 0.6] as const),
  );
export const cap: Ware = (k, x, y, z, n) => mushroom(k, x, y, z, 0.24, n);
export const lampling: Ware = (k, x, y, z, n) => {
  k.drum("metal", x, y, z, 0.08, 0.05, 8, IRON);
  k.ball(
    "glow",
    x,
    y + 0.14,
    z,
    0.075,
    some(["#ffcf8a", "#8fd8ff", "#c8f05a"], n),
    8,
  );
  k.hoop("metal", x, y + 0.14, z, 0.1, 0.012, BRASS, true, 12);
};
export const scroll: Ware = (k, x, y, z, n) => {
  for (let i = 0; i < 3; i++)
    k.beam(
      "plain",
      [x - 0.1 + i * 0.09, y + 0.045, z - 0.12],
      [x - 0.1 + i * 0.09, y + 0.045, z + 0.12],
      0.045,
      some(["#d8c7a2", "#c9b28a", "#b89a72"], n + i),
      6,
    );
};
export const book: Ware = (k, x, y, z, n) => {
  for (let i = 0; i < 4; i++)
    k.box(
      "plain",
      ...([x - 0.12 + i * 0.08, y, z] as const),
      ...([0.065, 0.2 + dice(n * 5 + i) * 0.13, 0.18] as const),
      some(["#7c5f70", "#96543f", "#3f8780", "#8b8450", "#3a4a6a"], n + i * 7),
    );
};
export const boot: Ware = (k, x, y, z, n) => {
  const col = some(["#57505a", "#6c6454", "#454852"], n);
  for (const s of [-0.06, 0.06]) {
    k.box("plain", x + s, y, z + 0.03, 0.08, 0.07, 0.22, col);
    k.box("plain", x + s, y + 0.07, z - 0.04, 0.08, 0.15, 0.09, col);
  }
};
export const lump: Ware = (k, x, y, z, n) =>
  k.ball(
    "plain",
    ...([x, y + 0.08, z, 0.12] as const),
    some(["#7a5548", "#5d6a70", "#8a6a3a", "#6a5a78"], n),
    ...([5, 0.8] as const),
  );
/** What a house sells or uses, by the words that go with it. */
const WARES: readonly [RegExp, Ware][] = [
  [/gem|jewel|crystal|ring|stone.?cut/i, gem],
  [/blade|sword|axe|knife|weapon|spear|dagger|edge/i, blade],
  [/ingot|smelt|metal|iron|steel|tin|copper|scrap/i, ingot],
  [/gizmo|gear|cog|clock|spring|tinker|part|engine|valve/i, cog],
  [/lamp|lantern|candle|light/i, lampling],
  [/glass|bottle|potion|tonic|heal|physic|remed|brew|ale|gin|beer/i, bottle],
  [/mushroom|fungus|cap|truffle|spore/i, cap],
  [/bread|bake|pie|cook|stew|eat|grub|bun/i, loaf],
  [/boot|shoe|leather|glove|belt/i, boot],
  [/scroll|map|letter|deed|guild|contract/i, scroll],
  [/book|school|lesson|story/i, book],
  [/ore|mine|dig|coal|rock/i, lump],
];
export const wareOf = (words: string): Ware =>
  WARES.find(([re]) => re.test(words))?.[1] ?? jar;
export const mug = (k: Kit, x: number, y: number, z: number, big = 1) => {
  const col = is(k, "troll") ? "#77706c" : is(k, "gnome") ? BRASS : "#77705f";
  k.drum("plain", x, y, z, 0.07 * big, 0.14 * big, 8, col);
  k.drum("plain", x, y + 0.14 * big, z, 0.055 * big, 0.012, 8, "#e8d9b0");
};
export const mushroom = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  h: number,
  n: number,
  glows = false,
) => {
  const col = some(["#c84a3a", "#b88d52", "#7c5f9a", "#4f9a8a", "#d8c7a2"], n);
  k.drum("plain", x, y, z, h * 0.16, h * 0.7, 7, "#d8ccb0", 0, 0.7);
  k.lathe(
    glows ? "glow" : "plain",
    ...([x, y + h * 0.55, z] as const),
    [
      [h * 0.12, 0.04 * h],
      [h * 0.52, 0],
      [h * 0.44, h * 0.24],
      [0, h * 0.42],
    ],
    ...([10, glows ? shade(some(["#7fd8ff", "#8affb0"], n), 0.55) : col] as [
      number,
      string,
    ]),
  );
};

// ── how a slab is held up ────────────────────────────────────────────
/** A flat top on whatever that people puts under it. */
const top = (k: Kit, w: number, d: number, h: number, col?: string) => {
  const s = styleOf(k);
  const q = (n: number) => dice(k.seed * 1.7 + w * 3 + n);
  const [x, z] = [w / 2 - 0.12, d / 2 - 0.12];
  if (s.folk === "goblin") {
    // Three boards that don't quite match, on legs of three kinds.
    const n = Math.max(2, Math.round(d / 0.34));
    for (let i = 0; i < n; i++)
      k.box(
        "plain",
        (q(i) - 0.5) * 0.1,
        h - 0.08 + (q(i + 9) - 0.5) * 0.015,
        -d / 2 + ((i + 0.5) * d) / n,
        w - q(i + 4) * 0.12,
        0.07,
        d / n - 0.02,
        shade(col ?? s.wood, 0.82 + q(i + 20) * 0.36),
      );
    [
      [-x, -z],
      [x, -z],
      [x, z],
      [-x, z],
    ].forEach(([a, b], i) =>
      i === 1
        ? k.drum("metal", a, 0, b, 0.07, h - 0.08, 7, s.iron)
        : k.beam(
            "plain",
            [a * (0.92 + q(i + 30) * 0.14), 0, b],
            [a * 0.95, h - 0.06, b * 0.95],
            0.05,
            shade(s.dark, 0.9 + q(i) * 0.6),
            5,
          ),
    );
  } else if (s.folk === "gnome") {
    k.box("plain", 0, h - 0.07, 0, w, 0.07, d, col ?? s.wood);
    k.box("gold", 0, h - 0.1, 0, w - 0.04, 0.03, d - 0.04, BRASS);
    for (const a of [-x, x])
      for (const b of [-z, z])
        k.lathe(
          "plain",
          ...([a, 0, b] as const),
          [
            [0.05, 0],
            [0.03, h * 0.25],
            [0.055, h * 0.55],
            [0.03, h * 0.8],
            [0.05, h - 0.1],
          ],
          ...([8, s.dark] as const),
        );
  } else if (s.folk === "troll") {
    k.box("plain", 0, h - 0.17, 0, w, 0.17, d, col ?? s.wood, 0, 0.97);
    for (const a of [-1, 1])
      k.box(
        "plain",
        ...([a * (w / 2 - 0.24), 0, 0] as const),
        ...([0.32, h - 0.17, d * 0.78, s.dark, 0, 0.85] as const),
      );
  } else {
    k.box("plain", 0, h - 0.1, 0, w, 0.1, d, col ?? s.wood);
    for (const a of [-1, 1]) {
      k.box("metal", a * (w / 2 - 0.05), h - 0.11, 0, 0.09, 0.12, d, s.iron);
      for (const b of [-1, 1])
        k.beam(
          "metal",
          [a * (w / 2 - 0.1), 0, b * z],
          [a * (w / 2 - 0.22), h - 0.1, -b * z * 0.5],
          0.045,
          s.iron,
          4,
        );
    }
  }
};

// ── to sit and lie on ────────────────────────────────────────────────
export const table = thing(
  "table",
  (k: Kit, w: number = 1.8, d: number = 0.95, h: number = 0.84, col?: string) =>
    top(k, w, d, h, col),
);
export const round = thing(
  "small table",
  (k: Kit, r: number = 0.6, h: number = 0.8, col?: string) => {
    const s = styleOf(k);
    if (s.folk === "goblin") {
      // The lid of a drum on the drum.
      k.drum("plain", 0, 0, 0, r * 0.62, h - 0.08, 10, shade(s.iron, 1.1));
      for (const y of [0.2, h * 0.6])
        k.hoop("metal", 0, y, 0, r * 0.63, 0.025, RUST, false, 14);
      k.drum("plain", 0, h - 0.08, 0, r, 0.08, 11, col ?? s.wood);
    } else if (s.folk === "gnome") {
      k.drum("plain", 0, h - 0.06, 0, r, 0.06, 20, col ?? s.wood);
      k.hoop("gold", 0, h - 0.04, 0, r, 0.022, BRASS, false, 24);
      k.drum("gold", 0, 0.05, 0, 0.05, h - 0.1, 8, BRASS);
      k.drum("plain", 0, 0, 0, r * 0.5, 0.06, 12, s.dark);
    } else if (s.folk === "troll") {
      k.drum("plain", 0, 0, 0, r * 0.7, h - 0.2, 7, s.dark, 0, 0.8);
      k.drum("plain", 0, h - 0.2, 0, r * 1.05, 0.2, 9, col ?? s.wood, 0, 0.95);
    } else {
      k.drum("plain", 0, h - 0.09, 0, r, 0.09, 12, col ?? s.wood);
      k.hoop("metal", 0, h - 0.05, 0, r, 0.045, s.iron, false, 14);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU;
        k.beam(
          "metal",
          [Math.sin(a) * r * 0.75, 0, Math.cos(a) * r * 0.75],
          [Math.sin(a + 1.6) * 0.18, h - 0.08, Math.cos(a + 1.6) * 0.18],
          0.04,
          s.iron,
          4,
        );
      }
    }
  },
);
export const stool = thing("stool", (k: Kit, col?: string) => {
  const s = styleOf(k);
  if (s.folk === "goblin") {
    k.drum(
      "plain",
      0,
      0,
      0,
      0.24,
      0.46,
      9,
      some(["#8a5236", "#66754e"], k.seed),
    );
    k.hoop("metal", 0, 0.3, 0, 0.245, 0.02, s.iron, false, 10);
  } else if (s.folk === "gnome") {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU;
      k.beam(
        "plain",
        [Math.sin(a) * 0.22, 0, Math.cos(a) * 0.22],
        [Math.sin(a) * 0.1, 0.45, Math.cos(a) * 0.1],
        0.028,
        s.dark,
        6,
      );
    }
    k.drum("gold", 0, 0.42, 0, 0.21, 0.04, 14, BRASS);
  } else if (s.folk === "troll") k.drum("plain", 0, 0, 0, 0.3, 0.44, 7, s.wood);
  else {
    k.drum("metal", 0, 0, 0, 0.12, 0.44, 6, s.iron);
    k.drum("metal", 0, 0, 0, 0.24, 0.05, 8, s.iron);
  }
  k.drum("plain", 0, 0.46, 0, 0.25, 0.08, 10, cloth(k, col), 0, 0.88);
});
export const chair = thing("chair", (k: Kit, col?: string) => {
  const s = styleOf(k);
  if (s.folk === "troll") {
    k.box("plain", 0, 0, 0.02, 0.72, 0.42, 0.62, s.wood);
    k.box("plain", 0, 0.4, -0.27, 0.72, 0.78, 0.17, s.dark, 0, 0.86);
    k.box("plain", 0, 0.42, 0.04, 0.62, 0.09, 0.5, cloth(k, col), 0, 0.92);
    return;
  }
  const w = s.folk === "gnome" ? 0.46 : 0.54;
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      k.box(
        s.folk === "orc" ? "metal" : "plain",
        ...([(x * (w - 0.08)) / 2, 0, z * 0.2] as const),
        ...([0.06, 0.45, 0.06, s.folk === "orc" ? s.iron : s.dark] as const),
      );
  k.box("plain", 0, 0.43, 0, w, 0.06, 0.48, s.wood);
  k.box("plain", 0, 0.48, 0.01, w - 0.08, 0.05, 0.4, cloth(k, col), 0, 0.92);
  if (s.folk === "goblin")
    for (const [i, x] of [-0.17, 0, 0.17].entries())
      k.box(
        "plain",
        ...([x, 0.45, -0.22] as const),
        ...([0.13, 0.42 + dice(k.seed + i) * 0.28, 0.04] as const),
        shade(s.wood, 0.8 + dice(k.seed * 3 + i) * 0.4),
      );
  else if (s.folk === "gnome") {
    for (const x of [-0.2, 0.2])
      k.box("plain", x, 0.45, -0.21, 0.04, 0.62, 0.04, s.dark);
    k.at(0, 0.86, -0.21, 0, () => k.gear("gold", 0.18, 0.03, 9, BRASS, 5));
  } else {
    k.box("plain", 0, 0.62, -0.22, w, 0.42, 0.06, cloth(k, col));
    for (const x of [-1, 1]) {
      k.box("metal", (x * w) / 2, 0.42, -0.22, 0.07, 0.72, 0.08, s.iron);
      k.lathe(
        "plain",
        ...([(x * w) / 2, 1.14, -0.22] as const),
        [
          [0.05, 0],
          [0, 0.2],
        ],
        ...([5, s.trim] as const),
      );
    }
  }
});
export const armchair = thing("armchair", (k: Kit, col?: string) => {
  const s = styleOf(k);
  const c = cloth(k, col);
  const hard = s.folk === "troll" ? s.wood : s.folk === "orc" ? s.dark : c;
  k.box("plain", 0, 0, 0, 0.96, 0.42, 0.86, shade(hard, 0.8));
  k.box("plain", 0, 0.4, 0.06, 0.64, 0.14, 0.7, c, 0, 0.94);
  k.box("plain", 0, 0.34, -0.36, 0.96, 0.86, 0.2, hard, 0, 0.9);
  for (const x of [-0.41, 0.41]) {
    k.box("plain", x, 0.34, 0.04, 0.17, 0.32, 0.78, hard, 0, 0.94);
    if (s.folk === "gnome") k.drum("gold", x, 0.66, 0.3, 0.07, 0.03, 10, BRASS);
    if (s.folk === "orc")
      k.lathe(
        "plain",
        ...([x, 1.18, -0.36] as const),
        [
          [0.06, 0],
          [0.05, 0.14],
          [0, 0.34],
        ],
        ...([6, s.trim] as const),
      );
  }
  if (s.folk === "goblin")
    k.box(
      "plain",
      0.2,
      0.72,
      -0.255,
      0.26,
      0.24,
      0.02,
      some(s.cloth, k.seed + 3),
    );
});
/** For two, or for one troll. */
export const sofa = thing("sofa", (k: Kit, col?: string) => {
  const s = styleOf(k);
  const c = cloth(k, col);
  const hard = s.folk === "troll" ? s.wood : s.folk === "orc" ? s.dark : c;
  k.box("plain", 0, 0, 0, 1.9, 0.4, 0.86, shade(hard, 0.8));
  k.box("plain", 0, 0.34, -0.36, 1.9, 0.84, 0.2, hard, 0, 0.94);
  for (const x of [-0.39, 0.39]) {
    k.box("plain", x, 0.4, 0.06, 0.74, 0.15, 0.7, c, 0, 0.94);
    k.box("plain", x, 0.56, -0.24, 0.72, 0.46, 0.12, shade(c, 1.08), 0, 0.9);
  }
  for (const x of [-0.88, 0.88])
    k.box("plain", x, 0.34, 0.04, 0.18, 0.32, 0.8, hard, 0, 0.94);
});
export const bench = thing("bench", (k: Kit, w: number = 1.8, col?: string) =>
  top(k, w, 0.42, 0.48, col),
);
export const bed = thing(
  "bed",
  (k: Kit, col?: string, w: number = 1.05, long: number = 2) => {
    const s = styleOf(k);
    const c = cloth(k, col);
    if (s.folk === "goblin") {
      // Half a barrel full of rags.
      k.box("plain", 0, 0, 0, w, 0.36, long, s.wood, 0, 1.06);
      for (const z of [-0.32, 0.32])
        k.box("metal", 0, 0.1, z * long, w * 1.05, 0.07, 0.05, RUST);
      for (let i = 0; i < 5; i++)
        k.box(
          "plain",
          (dice(k.seed + i) - 0.5) * 0.12,
          0.34 + (i % 2) * 0.03,
          -long * 0.18 + i * long * 0.15,
          w * 0.92,
          0.1,
          long * 0.17,
          i % 2 ? c : some(s.cloth, k.seed + i),
          0,
          0.9,
        );
    } else if (s.folk === "gnome") {
      k.box("plain", 0, 0.16, 0, w, 0.18, long, s.wood);
      for (const z of [-1, 1]) {
        k.box(
          "plain",
          0,
          0,
          (z * long) / 2,
          w + 0.06,
          z < 0 ? 1 : 0.6,
          0.06,
          s.dark,
        );
        for (const x of [-1, 1])
          k.ball(
            "gold",
            (x * w) / 2,
            z < 0 ? 1.04 : 0.64,
            (z * long) / 2,
            0.06,
            BRASS,
            8,
          );
      }
      k.box("plain", 0, 0.34, 0.12, w * 0.95, 0.16, long * 0.82, c, 0, 0.95);
    } else if (s.folk === "troll") {
      k.box("plain", 0, 0, 0, w * 1.1, 0.34, long, s.wood, 0, 0.97);
      k.box(
        "plain",
        0,
        0.34,
        0.1,
        w * 1.05,
        0.12,
        long * 0.86,
        "#7c6650",
        0,
        0.9,
      );
      k.box("plain", 0.05, 0.45, 0.34, w * 0.98, 0.07, long * 0.5, c, 0, 0.9);
    } else {
      k.box("metal", 0, 0.2, 0, w, 0.1, long, s.iron);
      for (const x of [-1, 1])
        for (const z of [-1, 1])
          k.box(
            "metal",
            x * (w / 2 - 0.04),
            0,
            z * (long / 2 - 0.04),
            0.08,
            z < 0 ? 0.95 : 0.55,
            0.08,
            s.iron,
          );
      k.box("metal", 0, 0.74, -long / 2 + 0.04, w, 0.07, 0.05, s.iron);
      k.box("plain", 0, 0.3, 0.06, w * 0.92, 0.14, long * 0.9, c, 0, 0.94);
    }
    k.box(
      "plain",
      0,
      s.folk === "troll" ? 0.46 : 0.42,
      -long * 0.37,
      w * 0.66,
      0.13,
      0.3,
      "#d8ccb0",
      0,
      0.84,
    );
  },
);
/** A cloth between two posts: lodgers and miners sleep in these. */
export const hammock = thing("hammock", (k: Kit, col?: string) => {
  const s = styleOf(k);
  const c = cloth(k, col);
  for (const z of [-1.15, 1.15]) {
    k.beam("plain", [0, 0, z], [0, 1.5, z * 0.97], 0.06, s.dark, 6);
    k.box("plain", 0, 0, z, 0.6, 0.08, 0.12, s.dark);
  }
  const at = (t: number): V3 => [
    0,
    1.25 - Math.sin(t * Math.PI) * 0.72,
    -1.05 + t * 2.1,
  ];
  for (let i = 0; i < 8; i++) {
    const [p, q] = [at(i / 8), at((i + 1) / 8)];
    const wide = (t: number) => 0.06 + Math.sin(t * Math.PI) * 0.4;
    const [a, b] = [wide(i / 8), wide((i + 1) / 8)];
    k.quad(
      "plain",
      [
        [-a, p[1] + a * 0.4, p[2]],
        [a, p[1] + a * 0.4, p[2]],
        [b, q[1] + b * 0.4, q[2]],
        [-b, q[1] + b * 0.4, q[2]],
      ],
      i % 2 ? c : shade(c, 0.85),
    );
  }
});

// ── to keep things in ────────────────────────────────────────────────
export const counter = thing(
  "counter",
  (k: Kit, w: number = 3, ware: Ware = jar, col?: string) => {
    const s = styleOf(k);
    const c = col ?? s.wood;
    if (s.folk === "goblin") {
      const n = Math.max(2, Math.round(w / 0.62));
      for (let i = 0; i < n; i++)
        k.box(
          i % 3 === 1 ? "metal" : "plain",
          ...([-w / 2 + ((i + 0.5) * w) / n, 0, 0] as const),
          ...([w / n - 0.02, 0.88 + dice(k.seed + i) * 0.04, 0.6] as const),
          i % 3 === 1
            ? shade(RUST, 1.1)
            : shade(c, 0.75 + dice(k.seed + i * 3) * 0.5),
        );
    } else if (s.folk === "troll") {
      for (const x of [-1, 0, 1])
        k.box("plain", (x * w) / 2.6, 0, 0, 0.5, 0.8, 0.6, s.dark, 0, 0.88);
    } else {
      k.box("plain", 0, 0, 0, w, 0.9, 0.6, c);
      const n = Math.max(2, Math.round(w / (s.folk === "gnome" ? 0.42 : 0.8)));
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + ((i + 0.5) * w) / n;
        if (s.folk === "gnome")
          for (const y of [0.12, 0.38, 0.64]) {
            k.box("plain", x, y, 0.3, w / n - 0.06, 0.2, 0.03, shade(c, 1.25));
            k.ball("gold", x, y + 0.1, 0.33, 0.022, BRASS, 6);
          }
        else k.box("metal", x, 0.05, 0.3, 0.08, 0.82, 0.04, s.iron);
      }
    }
    k.box(
      "plain",
      0,
      0.9,
      0,
      w + 0.14,
      s.folk === "troll" ? 0.16 : 0.08,
      0.74,
      shade(c, 0.72),
    );
    const y = s.folk === "troll" ? 1.06 : 0.98;
    for (let i = 0; i < Math.floor(w / 0.75); i++)
      if (dice(k.seed + i * 7) > 0.28)
        ware(k, -w / 2 + 0.4 + i * 0.75, y, 0.12, k.seed + i);
  },
);
export const shelves = thing(
  "shelves",
  (
    k: Kit,
    w: number = 1.8,
    h: number = 2.1,
    ware: Ware = jar,
    seed: number = 1,
  ) => {
    const s = styleOf(k);
    const n = Math.max(2, Math.round(h / 0.6));
    const post = s.folk === "orc" ? "metal" : "plain";
    if (s.folk === "gnome")
      k.box("plain", 0, 0, -0.17, w, h, 0.04, shade(s.wood, 0.7));
    for (const x of [-1, 1])
      if (s.folk === "goblin")
        k.beam(
          "plain",
          [(x * w) / 2, 0, 0],
          [(x * w) / 2 - x * 0.06, h, -0.05],
          0.05,
          s.dark,
          5,
        );
      else
        k.box(
          post,
          x * (w / 2 - 0.04),
          0,
          0,
          s.folk === "troll" ? 0.22 : 0.07,
          h,
          0.36,
          s.folk === "orc" ? s.iron : s.dark,
        );
    for (let i = 0; i < n; i++) {
      const y = 0.1 + (i * (h - 0.15)) / (n - 0.4);
      const skew = s.folk === "goblin" ? (dice(seed + i) - 0.5) * 0.02 : 0;
      k.box(
        "plain",
        skew,
        y,
        0,
        w - 0.04,
        s.folk === "troll" ? 0.11 : 0.05,
        0.38,
        shade(s.wood, 0.9 + dice(seed + i) * 0.2),
      );
      const many = Math.floor((w - 0.2) / 0.36);
      for (let j = 0; j < many; j++)
        if (dice(seed * 3 + i * 11 + j) > 0.2)
          ware(
            k,
            -w / 2 + 0.28 + j * ((w - 0.4) / Math.max(1, many - 1 || 1)),
            y + (s.folk === "troll" ? 0.11 : 0.05),
            0,
            seed + i * 13 + j,
          );
    }
  },
);
export const locker = thing("locker", (k: Kit, col?: string) => {
  const s = styleOf(k);
  if (s.folk === "goblin") {
    k.box("plain", 0, 0, 0, 0.95, 1.7, 0.5, s.wood);
    k.box("metal", -0.22, 0.1, 0.27, 0.44, 1.45, 0.03, RUST);
    k.box("plain", 0.24, 0.14, 0.27, 0.42, 1.4, 0.03, cloth(k, col));
  } else if (s.folk === "gnome") {
    k.box("plain", 0, 0, 0, 0.94, 0.1, 0.44, s.dark);
    k.box("plain", 0, 0.1, 0, 1, 1.9, 0.5, s.wood);
    for (const x of [-0.24, 0.24]) {
      k.box("plain", x, 0.2, 0.26, 0.42, 1.7, 0.03, shade(s.wood, 1.3));
      k.hoop("gold", x, 1.4, 0.28, 0.12, 0.02, BRASS, true, 14);
    }
  } else if (s.folk === "troll") {
    k.box("plain", 0, 0, -0.1, 1.2, 1.6, 0.3, s.dark);
    for (const x of [-0.52, 0.52])
      k.box("plain", x, 0, 0, 0.18, 1.6, 0.5, s.wood);
    k.box("plain", 0, 1.6, 0, 1.3, 0.18, 0.56, s.wood);
    k.box("plain", 0, 0.1, 0.12, 0.84, 1.45, 0.05, cloth(k, col));
  } else {
    k.box("metal", 0, 0, 0, 0.95, 1.85, 0.5, s.iron);
    for (const y of [0.3, 0.9, 1.5])
      k.box("metal", 0, y, 0.26, 0.97, 0.07, 0.03, shade(s.iron, 1.5));
    k.drum("gold", 0.3, 1.05, 0.27, 0.05, 0.05, 8, BRASS);
  }
});
export const chest = thing("chest", (k: Kit, col?: string) => {
  const s = styleOf(k);
  const c = s.folk === "orc" ? s.iron : s.folk === "troll" ? s.dark : s.wood;
  k.box(s.folk === "orc" ? "metal" : "plain", 0, 0, 0, 1, 0.45, 0.55, col ?? c);
  k.at(0, 0.45, 0, 0, () => {
    k.box("plain", 0, 0, 0, 1.04, 0.2, 0.58, shade(col ?? c, 1.15), 0, 0.82);
    for (const x of [-0.34, 0.34])
      k.box(
        "metal",
        x,
        -0.45,
        0,
        0.08,
        0.66,
        0.6,
        s.folk === "gnome" ? BRASS : RUST,
      );
  });
  k.box("gold", 0, 0.36, 0.3, 0.14, 0.16, 0.04, BRASS);
});
export const crate = thing(
  "crate",
  (k: Kit, size: number = 0.62, col?: string) => {
    const s = styleOf(k);
    k.box("plain", 0, 0, 0, size, size, size, col ?? s.wood);
    for (const y of [0.04, size - 0.12])
      k.box(
        "plain",
        0,
        y,
        0,
        size + 0.04,
        0.08,
        size + 0.04,
        shade(s.dark, 1.2),
      );
  },
);
export const crates = thing(
  "crates",
  (k: Kit, seed: number = 1, many: number = 3, ware?: Ware) => {
    const s = styleOf(k);
    for (let i = 0; i < many; i++) {
      const size = 0.5 + dice(seed + i) * 0.22;
      const high = i === 2 ? 0.64 : 0;
      k.at(
        (i % 2) * 0.72 - 0.36,
        high,
        (i === 1 ? 0.12 : 0) - 0.05,
        (dice(seed * 3 + i) - 0.5) * 0.5,
        () => {
          k.box(
            "plain",
            0,
            0,
            0,
            size,
            size,
            size,
            shade(s.wood, 0.8 + dice(seed + i * 5) * 0.4),
          );
          k.box(
            "metal",
            0,
            size * 0.42,
            0,
            size + 0.03,
            0.07,
            size + 0.03,
            s.iron,
          );
          if (ware && (many < 3 || i > 0)) ware(k, 0, size, 0, seed + i);
        },
      );
    }
  },
);
export const barrel = thing("barrel", (k: Kit, col?: string, lava = false) => {
  const s = styleOf(k);
  const metal = s.folk === "orc" || s.folk === "goblin";
  k.lathe(
    metal ? "metal" : "plain",
    ...([0, 0, 0] as const),
    [
      [0.3, 0],
      [0.38, 0.45],
      [0.3, 0.9],
      [0, 0.88],
    ],
    ...([
      11,
      col ?? (metal ? some([RUST, "#566a6e", s.iron], k.seed) : s.wood),
    ] as const),
  );
  for (const y of [0.16, 0.72])
    k.hoop(
      "metal",
      0,
      y,
      0,
      0.345,
      0.025,
      s.folk === "gnome" ? BRASS : IRON,
      false,
      14,
    );
  if (lava) k.drum("glow", 0, 0.89, 0, 0.25, 0.02, 11, "#ff7a22");
});
export const cask = thing("cask", (k: Kit, r: number = 0.62, col?: string) => {
  // On its side, with a tap.
  const s = styleOf(k);
  k.tube(
    "plain",
    [
      [0, r + 0.12, -0.72],
      [0, r + 0.12, -0.36],
      [0, r + 0.12, 0],
      [0, r + 0.12, 0.36],
      [0, r + 0.12, 0.72],
    ],
    [r * 0.82, r * 0.96, r, r * 0.96, r * 0.82],
    ...([col ?? s.wood, 14] as const),
  );
  k.at(0, r + 0.12, 0.73, 0, () =>
    k.pane("plain", 0, 0, 0, r * 0.8, shade(s.wood, 0.7), 14),
  );
  for (const z of [-0.5, 0.5])
    k.at(0, r + 0.12, z, 0, () =>
      k.hoop(
        "metal",
        0,
        0,
        0,
        r * 0.94,
        0.035,
        s.folk === "gnome" ? BRASS : IRON,
        true,
        18,
      ),
    );
  k.beam("gold", [0, r * 0.62, 0.72], [0, r * 0.62, 0.92], 0.04, BRASS, 6);
  for (const x of [-1, 1])
    k.box("plain", x * r * 0.6, 0, 0, 0.2, r * 0.6, 1.2, s.dark);
});
export const sack = thing("sack", (k: Kit, col?: string) => {
  const c = col ?? some(["#a08a5a", "#8a7458", "#94805c"], k.seed);
  k.lathe(
    "plain",
    ...([0, 0, 0] as const),
    [
      [0.26, 0],
      [0.34, 0.22],
      [0.24, 0.52],
      [0.09, 0.62],
      [0.15, 0.74],
      [0, 0.72],
    ],
    ...([9, c] as const),
  );
  k.hoop("plain", 0, 0.62, 0, 0.1, 0.02, "#4b463c", false, 9);
});
export const ore = thing(
  "ore heap",
  (k: Kit, size: number = 1, seed: number = 1) => {
    const cols = ["#6f625e", "#7d5a48", "#5d6a70", "#8a6a3a"];
    for (let i = 0; i < 13; i++) {
      const a = dice(seed + i) * TAU;
      const r = Math.sqrt(dice(seed * 3 + i)) * 0.72 * size;
      k.ball(
        "plain",
        Math.sin(a) * r,
        0.17 * size + (0.72 * size - r) * 0.5,
        Math.cos(a) * r,
        (0.16 + dice(i + seed) * 0.13) * size,
        some(cols, seed + i * 3),
        6,
        0.85,
      );
    }
    for (let i = 0; i < 3; i++)
      gem(
        k,
        (dice(seed + i * 9) - 0.5) * size,
        0.42 * size,
        (dice(seed + i * 5) - 0.5) * size,
        seed + i,
      );
  },
);
/** Many small holes for papers, or for parts. */
export const pigeonholes = thing(
  "pigeonholes",
  (
    k: Kit,
    w: number = 1.8,
    h: number = 1.9,
    ware: Ware = scroll,
    seed: number = 1,
  ) => {
    const s = styleOf(k);
    k.box("plain", 0, 0, -0.1, w, h, 0.18, shade(s.dark, 1.1));
    const [n, m] = [Math.round(w / 0.36), Math.round(h / 0.36)];
    for (let i = 0; i <= n; i++)
      k.box("plain", -w / 2 + (i * w) / n, 0, 0.08, 0.03, h, 0.26, s.wood);
    for (let j = 0; j <= m; j++)
      k.box("plain", 0, (j * (h - 0.03)) / m, 0.08, w, 0.03, 0.26, s.wood);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++)
        if (dice(seed + i * 7 + j * 3) > 0.35)
          ware(
            k,
            -w / 2 + ((i + 0.5) * w) / n,
            (j * (h - 0.03)) / m + 0.03,
            0.07,
            seed + i * 5 + j,
          );
  },
);
/** A round door in the wall with a wheel on it. */
export const vault = thing("vault door", (k: Kit, r: number = 1.05) => {
  k.box("metal", 0, 0, -0.12, r * 2.5, r * 2.35, 0.3, IRON);
  k.at(0, r * 1.15, 0.06, 0, () => {
    k.hoop("metal", 0, 0, 0, r, 0.12, "#8f97a4", true, 28);
    k.pane("metal", 0, 0, 0.04, r * 0.94, "#77797f", 28);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      k.ball(
        "gold",
        Math.sin(a) * r * 0.78,
        Math.cos(a) * r * 0.78,
        0.06,
        0.06,
        BRASS,
        6,
      );
    }
    k.at(0, 0, 0.18, 0, () => {
      k.hoop("gold", 0, 0, 0, r * 0.36, 0.04, BRASS, true, 20);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI;
        k.beam(
          "gold",
          [Math.sin(a) * r * 0.36, Math.cos(a) * r * 0.36, 0],
          [-Math.sin(a) * r * 0.36, -Math.cos(a) * r * 0.36, 0],
          0.025,
          BRASS,
          5,
        );
      }
    });
  });
});

// ── on the floor and overhead ────────────────────────────────────────
export const rug = thing(
  "rug",
  (k: Kit, w: number = 2.8, d: number = 1.9, col?: string) => {
    const s = styleOf(k);
    const c = cloth(k, col);
    if (s.folk === "goblin") {
      const [n, m] = [
        Math.max(2, Math.round(w / 0.62)),
        Math.max(2, Math.round(d / 0.62)),
      ];
      for (let i = 0; i < n; i++)
        for (let j = 0; j < m; j++)
          k.box(
            "plain",
            -w / 2 + ((i + 0.5) * w) / n,
            0.004,
            -d / 2 + ((j + 0.5) * d) / m,
            w / n,
            0.02,
            d / m,
            some([...s.cloth, c, c], k.seed + i * 5 + j * 3),
          );
    } else if (s.folk === "troll") hide(k, w, d, c);
    else {
      k.box("plain", 0, 0.004, 0, w, 0.018, d, shade(c, 0.62));
      k.box("plain", 0, 0.01, 0, w - 0.3, 0.018, d - 0.3, c);
      if (s.folk === "gnome")
        for (const x of [-1, 0, 1])
          k.at((x * w) / 4, 0.032, 0, 0, () =>
            k.hoop("plain", 0, 0, 0, d * 0.16, 0.012, s.cloth[0], false, 12),
          );
      else
        for (const x of [-1, 1])
          k.tri(
            "plain",
            [
              [(x * w) / 2.4, 0.034, -d * 0.3],
              [(x * w) / 2.4, 0.034, d * 0.3],
              [x * w * 0.08, 0.034, 0],
            ],
            "#1f1a1c",
          );
    }
  },
);
/** The skin of something large. */
const hide = (k: Kit, w: number, d: number, c: string) => {
  const n = 18;
  const pts = Array.from({ length: n }, (_, i): V3 => {
    const a = (i / n) * TAU;
    const r = 0.8 + 0.2 * Math.cos(a * 4) + dice(k.seed + i) * 0.1;
    return [Math.cos(a) * (w / 2) * r, 0.016, -Math.sin(a) * (d / 2) * r];
  });
  for (let i = 0; i < n; i++)
    k.tri("plain", [[0, 0.02, 0], pts[i], pts[(i + 1) % n]], c);
};
export const lamp = thing("standing lamp", (k: Kit) => {
  const s = styleOf(k);
  const l = shade(s.lamp, 0.8);
  if (s.folk === "goblin") {
    k.tube(
      "metal",
      [
        [0, 0, 0],
        [0.08, 0.7, 0],
        [-0.06, 1.3, 0],
        [0.1, 1.7, 0],
      ],
      0.035,
      RUST,
      6,
    );
    k.drum("metal", 0, 0, 0, 0.2, 0.06, 8, RUST);
    k.drum("glow", 0.1, 1.5, 0, 0.09, 0.24, 8, l);
    k.drum("glass", 0.1, 1.46, 0, 0.13, 0.34, 8, "#dff3ff");
  } else if (s.folk === "gnome") {
    k.drum("gold", 0, 0, 0, 0.18, 0.05, 12, BRASS);
    k.drum("gold", 0, 0, 0, 0.025, 1.6, 6, BRASS);
    k.ball("glow", 0, 1.6, 0, 0.14, l, 10);
    k.hoop("gold", 0, 1.6, 0, 0.19, 0.015, BRASS, true, 16);
    k.hoop("gold", 0, 1.6, 0, 0.19, 0.015, BRASS, false, 16);
  } else if (s.folk === "troll") {
    k.box("plain", 0, 0, 0, 0.5, 0.7, 0.5, s.dark, 0, 0.7);
    k.lathe(
      "glow",
      0,
      0.68,
      0,
      [
        [0.14, 0],
        [0.18, 0.35],
        [0, 0.95],
      ],
      6,
      l,
    );
    k.lathe(
      "glow",
      0.14,
      0.68,
      0.06,
      [
        [0.09, 0],
        [0.1, 0.2],
        [0, 0.5],
      ],
      6,
      shade(l, 0.8),
    );
  } else {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU;
      k.beam(
        "metal",
        [Math.sin(a) * 0.28, 0, Math.cos(a) * 0.28],
        [Math.sin(a) * -0.12, 1.1, Math.cos(a) * -0.12],
        0.028,
        s.iron,
        5,
      );
    }
    k.lathe(
      "metal",
      0,
      1.05,
      0,
      [
        [0.06, 0],
        [0.26, 0.16],
        [0.24, 0.16],
        [0, 0.1],
      ],
      9,
      s.iron,
    );
    k.lathe(
      "glow",
      0,
      1.17,
      0,
      [
        [0.2, 0],
        [0.13, 0.2],
        [0, 0.42],
      ],
      7,
      l,
    );
  }
});
/** Hangs from the ceiling: `h` is where. */
export const hanging = thing(
  "hanging lamp",
  (k: Kit, h: number = 3.2, r: number = 0.35) => {
    const s = styleOf(k);
    const l = shade(s.lamp, 0.85);
    k.beam("metal", [0, h - 0.9, 0], [0, h, 0], 0.018, IRON, 4);
    if (s.folk === "orc" || s.folk === "troll") {
      k.hoop("metal", 0, h - 0.95, 0, r * 1.3, 0.05, s.iron, false, 16);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU;
        const [x, z] = [Math.sin(a) * r * 1.3, Math.cos(a) * r * 1.3];
        k.beam("metal", [0, h - 0.4, 0], [x, h - 0.95, z], 0.012, IRON, 4);
        k.lathe(
          "glow",
          x,
          h - 0.93,
          z,
          s.folk === "troll"
            ? [
                [0.06, 0],
                [0.07, 0.12],
                [0, 0.32],
              ]
            : [
                [0.05, 0],
                [0.04, 0.12],
                [0, 0.18],
              ],
          6,
          l,
        );
      }
    } else {
      k.lathe(
        "metal",
        0,
        h - 1.05,
        0,
        [
          [r, 0],
          [r * 0.4, 0.22],
          [0.03, 0.3],
        ],
        s.folk === "gnome" ? 14 : 8,
        s.folk === "gnome" ? VERDIGRIS : RUST,
      );
      k.ball("glow", 0, h - 1.08, 0, r * 0.4, l, 9);
    }
  },
);
/** Pipes along a wall, up at `h`. */
export const pipes = thing(
  "pipes",
  (k: Kit, w: number = 2.5, h: number = 2.6, seed: number = 1) => {
    for (let i = 0; i < 3; i++) {
      const y = h - i * 0.24;
      const col = [COPPER, IRON, VERDIGRIS][(i + Math.floor(seed)) % 3];
      k.tube(
        "metal",
        [
          [-w / 2, y, 0],
          [w / 2 - 0.3 - i * 0.2, y, 0],
          [w / 2 - 0.15 - i * 0.2, y - 0.15, 0],
          [w / 2 - 0.15 - i * 0.2, 0, 0],
        ],
        0.07,
        col,
        7,
      );
      for (const x of [-0.3, 0.2])
        k.at(x * w, y, 0, Math.PI / 2, () =>
          k.hoop("gold", 0, 0, 0, 0.09, 0.02, BRASS, true, 9),
        );
    }
    k.at(w * 0.05, h - 0.12, 0.14, 0, () => dial(k, 0.16));
  },
);
const dial = (k: Kit, r: number) => {
  k.hoop("gold", 0, 0, 0, r, r * 0.16, BRASS, true, 18);
  k.pane("plain", 0, 0, 0.01, r, "#f0e6cc", 18);
  k.beam(
    "plain",
    [0, 0, 0.03],
    [r * 0.5, r * 0.55, 0.03],
    r * 0.07,
    "#c84a3a",
    4,
  );
};

// ── fire and water ───────────────────────────────────────────────────
export const stove = thing("stove", (k: Kit, w: number = 1.6) => {
  const s = styleOf(k);
  if (s.folk === "troll") {
    k.box("plain", 0, 0, 0, w, 0.7, 0.8, s.dark, 0, 0.92);
    k.box("glow", 0, 0.12, 0.38, w * 0.5, 0.3, 0.05, "#ff7a22");
    k.box("plain", 0, 0.7, 0, w * 1.04, 0.16, 0.84, s.wood);
  } else {
    k.box(
      "metal",
      0,
      0.1,
      0,
      w,
      0.76,
      0.7,
      s.folk === "gnome" ? "#3f8780" : s.iron,
    );
    k.box("glow", -w * 0.2, 0.22, 0.34, w * 0.34, 0.22, 0.04, "#ff7a22");
    for (const x of [-1, 1])
      k.box("metal", x * (w / 2 - 0.1), 0, 0.2, 0.1, 0.12, 0.1, s.iron);
    k.box("metal", 0, 0.86, 0, w + 0.06, 0.05, 0.76, "#3a3638");
    if (s.folk === "gnome")
      for (const x of [0.1, 0.3, 0.5])
        k.at(x * w * 0.7, 0.62, 0.37, 0, () => dial(k, 0.07));
  }
  const y = s.folk === "troll" ? 0.86 : 0.91;
  k.drum(
    "metal",
    w * 0.36,
    y,
    -0.18,
    0.11,
    2.1,
    8,
    s.folk === "goblin" ? RUST : IRON,
  );
  pot(k, -w * 0.22, y, 0, 0.2);
  pot(k, w * 0.12, y, 0.08, 0.15);
});
export const pot = (k: Kit, x: number, y: number, z: number, r = 0.2) => {
  k.lathe(
    "metal",
    x,
    y,
    z,
    [
      [r * 0.7, 0],
      [r, r * 0.6],
      [r * 0.9, r * 1.2],
      [r * 0.8, r * 1.2],
    ],
    10,
    some([COPPER, "#3a3638"], k.seed + x),
  );
  k.drum(
    "plain",
    x,
    y + r * 1.05,
    z,
    r * 0.84,
    0.02,
    10,
    some(["#8a6a3a", "#7ac943", "#a3623c"], k.seed * 3 + x),
  );
};
export const hearth = thing("fire pit", (k: Kit, r: number = 0.75) => {
  const s = styleOf(k);
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    k.box(
      "plain",
      Math.sin(a) * r,
      0,
      Math.cos(a) * r,
      0.44,
      0.24 + dice(k.seed + i) * 0.1,
      0.36,
      shade(s.folk === "gnome" ? "#96543f" : "#77706c", 0.8 + dice(i) * 0.4),
      0,
      0.82,
    );
  }
  k.drum("glow", 0, 0.06, 0, r * 0.74, 0.05, 12, "#c8401a");
  for (let i = 0; i < 6; i++)
    k.ball(
      "glow",
      (dice(i + k.seed) - 0.5) * r,
      0.14,
      (dice(i * 3 + k.seed) - 0.5) * r,
      0.13,
      some(["#ff7a22", "#ffae4a", "#e04a18"], i),
      6,
      0.7,
    );
  for (const x of [-1, 1])
    k.beam(
      "metal",
      [x * r * 1.2, 0, 0],
      [x * r * 1.05, 1.25, 0],
      0.035,
      s.iron,
      5,
    );
  k.beam("metal", [-r * 1.1, 1.22, 0], [r * 1.1, 1.22, 0], 0.03, s.iron, 5);
  k.beam("metal", [0, 0.86, 0], [0, 1.22, 0], 0.012, s.iron, 4);
  k.at(0, 0.45, 0, 0, () => pot(k, 0, 0, 0, 0.32));
});
export const forge = thing("forge", (k: Kit, w: number = 1.7) => {
  const s = styleOf(k);
  const brick = {
    goblin: "#8a5236",
    gnome: "#96543f",
    troll: "#77706c",
    orc: "#54403c",
  }[s.folk];
  k.box("plain", 0, 0, 0, w, 0.8, 1, brick);
  k.box("glow", 0, 0.78, 0.06, w * 0.7, 0.05, 0.62, "#ff6a1a");
  for (let i = 0; i < 7; i++)
    k.ball(
      "glow",
      (dice(i + k.seed) - 0.5) * w * 0.6,
      0.84,
      0.06 + (dice(i * 7) - 0.5) * 0.45,
      0.08,
      some(["#ffae4a", "#ff7a22", "#5a2418"], i),
      5,
    );
  k.box("plain", 0, 1.55, -0.18, w, 0.7, 0.75, brick, 0, 0.5);
  for (const x of [-1, 1])
    k.box("plain", x * (w / 2 - 0.12), 0.8, -0.35, 0.2, 0.78, 0.24, brick);
  k.box("plain", 0, 2.2, -0.2, 0.5, 1, 0.4, shade(brick, 0.85));
  // A lava pipe feeds it.
  k.tube(
    "metal",
    [
      [w / 2 + 0.3, 1.9, -0.3],
      [w / 2 + 0.3, 0.95, -0.3],
      [w / 2 - 0.12, 0.86, 0],
    ],
    0.09,
    IRON,
    7,
  );
});
export const kiln = thing("kiln", (k: Kit, r: number = 0.95) => {
  const c = is(k, "troll") ? "#87837f" : "#a5634a";
  k.lathe(
    "plain",
    0,
    0,
    0,
    [
      [r, 0],
      [r * 1.04, 0.7],
      [r * 0.86, 1.4],
      [r * 0.4, 1.95],
      [r * 0.26, 2.5],
      [0, 2.5],
    ],
    14,
    c,
  );
  k.box("plain", 0, 0.1, r * 0.92, 0.86, 1.02, 0.24, shade(c, 0.7));
  k.box("glow", 0, 0.2, r * 1.02, 0.58, 0.74, 0.08, "#ff7a22");
  for (const y of [0.45, 1.2])
    k.hoop("metal", 0, y, 0, r * (y < 1 ? 1.04 : 0.92), 0.03, IRON, false, 18);
});
export const boiler = thing(
  "boiler",
  (k: Kit, r: number = 0.7, h: number = 2) => {
    const s = styleOf(k);
    const c = { goblin: RUST, gnome: COPPER, troll: "#6c6a6a", orc: "#5a5358" }[
      s.folk
    ];
    k.lathe(
      "metal",
      0,
      0.2,
      0,
      [
        [r * 0.8, 0],
        [r, 0.12],
        [r, h * 0.78],
        [r * 0.7, h * 0.92],
        [0, h],
      ],
      14,
      c,
    );
    for (const y of [0.4, h * 0.45, h * 0.86])
      k.hoop("gold", 0, y, 0, r + 0.02, 0.03, BRASS, false, 20);
    k.box("glow", 0, 0.34, r * 0.94, r * 0.7, 0.26, 0.12, "#ff7a22");
    k.at(0, h * 0.62, r + 0.02, 0, () => dial(k, 0.19));
    k.tube(
      "metal",
      [
        [0, h + 0.1, 0],
        [0, h + 0.4, 0],
        [r * 1.2, h + 0.4, 0],
        [r * 1.2, 0, 0],
      ],
      0.08,
      VERDIGRIS,
      7,
    );
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.78;
      k.box(
        "metal",
        Math.sin(a) * r * 0.7,
        0,
        Math.cos(a) * r * 0.7,
        0.14,
        0.24,
        0.14,
        s.iron,
      );
    }
  },
);
export const still = thing("still", (k: Kit) => {
  k.at(-0.45, 0, 0, 0, () => {
    k.drum("plain", 0, 0, 0, 0.46, 0.4, 10, "#5a5156");
    k.box("glow", 0, 0.1, 0.44, 0.3, 0.18, 0.06, "#ff7a22");
    k.lathe(
      "metal",
      0,
      0.4,
      0,
      [
        [0.42, 0],
        [0.48, 0.4],
        [0.2, 0.86],
        [0.08, 1.3],
      ],
      14,
      COPPER,
    );
  });
  k.tube(
    "metal",
    [
      [-0.45, 1.68, 0],
      [-0.3, 1.86, 0],
      [0.2, 1.72, 0],
      [0.5, 1.3, 0],
    ],
    0.05,
    COPPER,
    7,
  );
  k.drum("plain", 0.5, 0, 0, 0.34, 0.9, 10, styleOf(k).wood);
  for (let i = 0; i < 3; i++)
    k.hoop("metal", 0.5, 0.96 + i * 0.12, 0, 0.2, 0.03, COPPER, false, 14);
  bottle(k, 0.94, 0, 0.12, k.seed);
});
export const tub = thing("tub", (k: Kit, r: number = 0.85, col?: string) => {
  const s = styleOf(k);
  const c =
    col ??
    { goblin: RUST, gnome: COPPER, troll: "#87837f", orc: s.iron }[s.folk];
  k.lathe(
    s.folk === "troll" ? "plain" : "metal",
    0,
    0,
    0,
    [
      [r * 0.86, 0],
      [r, 0.58],
      [r * 0.9, 0.58],
      [r * 0.84, 0.4],
    ],
    16,
    c,
  );
  k.drum("water", 0, 0.3, 0, r * 0.88, 0.16, 16, "#4fb0b8");
  k.tube(
    "metal",
    [
      [0, 0, -r * 1.15],
      [0, 1.1, -r * 1.15],
      [0, 1.2, -r * 0.9],
      [0, 1.02, -r * 0.72],
    ],
    0.05,
    VERDIGRIS,
    7,
  );
});
export const basin = thing("basin", (k: Kit) => {
  const s = styleOf(k);
  k.drum("plain", 0, 0, 0, 0.18, 0.74, 8, s.dark);
  k.lathe(
    s.folk === "troll" ? "plain" : "metal",
    0,
    0.72,
    0,
    [
      [0.12, 0],
      [0.36, 0.16],
      [0.3, 0.16],
      [0, 0.08],
    ],
    12,
    s.folk === "gnome" ? COPPER : s.iron,
  );
  k.drum("water", 0, 0.82, 0, 0.29, 0.03, 12, "#4fb0b8");
  k.tube(
    "metal",
    [
      [0, 0.6, -0.34],
      [0, 1.2, -0.34],
      [0, 1.24, -0.1],
    ],
    0.035,
    VERDIGRIS,
    6,
  );
});

// ── work ─────────────────────────────────────────────────────────────
export const desk = thing("desk", (k: Kit, seed: number = 1, col?: string) => {
  const s = styleOf(k);
  top(k, 1.5, 0.75, 0.8, col);
  scroll(k, 0.4, 0.8, 0.05, seed);
  k.box("plain", -0.18, 0.8, 0.08, 0.42, 0.012, 0.3, "#e8d9b0");
  lampling(k, -0.6, 0.8, -0.18, seed);
  if (s.folk === "gnome") k.box("plain", 0, 0.8, -0.28, 1.4, 0.3, 0.16, s.dark);
});
export const workbench = thing(
  "workbench",
  (k: Kit, w: number = 2, ware: Ware = cog, seed: number = 1) => {
    const s = styleOf(k);
    top(k, w, 0.8, 0.86);
    for (let i = 0; i < Math.floor(w / 0.5); i++)
      if (dice(seed + i * 3) > 0.35)
        ware(k, -w / 2 + 0.3 + i * 0.5, 0.86, 0.12, seed + i);
    // A vice, and tools on the wall behind it.
    k.box("metal", w / 2 - 0.22, 0.86, 0.3, 0.2, 0.17, 0.12, IRON);
    k.box("plain", 0, 1.25, -0.42, w * 0.9, 0.7, 0.04, shade(s.wood, 0.7));
    for (let i = 0; i < 5; i++)
      tool(k, -w * 0.36 + i * w * 0.18, 1.86, -0.37, seed + i);
  },
);
/** Hangs from a nail at `y`. */
export const tool = (k: Kit, x: number, y: number, z: number, n: number) => {
  const l = 0.3 + dice(n) * 0.16;
  k.box("plain", x, y - l, z, 0.035, l, 0.03, "#5c5348");
  const what = Math.floor(dice(n * 7) * 4);
  if (what === 0) k.box("metal", x, y - l - 0.06, z, 0.17, 0.09, 0.07, IRON);
  else if (what === 1)
    k.box("metal", x, y - l - 0.18, z, 0.06, 0.2, 0.02, "#9aa0a8", 0, 0.5);
  else if (what === 2)
    k.at(x, y - l - 0.05, z, 0, () =>
      k.hoop("metal", 0, 0, 0, 0.06, 0.02, "#9aa0a8", true, 8),
    );
  else
    for (const s of [-0.03, 0.03])
      k.box("metal", x + s, y - l - 0.12, z, 0.02, 0.14, 0.02, RUST);
};
/** Loadstone holds the work by itself, so the block is a lump of it, banded, with a beak at each end. */
export const anvil = thing("anvil", (k: Kit, hot = true) => {
  const s = styleOf(k);
  k.lathe(
    "stone",
    ...([0, 0, 0] as const),
    [
      [0.4, 0],
      [0.36, 0.16],
      [0.22, 0.34],
      [0.3, 0.52],
      [0.34, 0.6],
    ],
    6,
    "#4a4658",
  );
  k.hoop("metal", 0, 0.34, 0, 0.25, 0.05, s.trim, false, 12);
  k.box("metal", 0, 0.6, 0, 0.5, 0.12, 0.34, IRON, 0, 0.92);
  for (const x of [-1, 1])
    k.tube(
      "metal",
      [
        [x * 0.22, 0.66, 0],
        [x * 0.38, 0.69, 0],
        [x * 0.56, 0.78, 0],
      ],
      [0.12, 0.08, 0.015],
      shade(IRON, 1.3),
      7,
    );
  k.box("gold", 0, 0.72, 0.12, 0.3, 0.03, 0.04, BRASS);
  if (hot) k.box("glow", 0, 0.73, -0.04, 0.44, 0.05, 0.08, "#ff7a22");
});
export const grindstone = thing("grindstone", (k: Kit, r: number = 0.5) => {
  const s = styleOf(k);
  for (const x of [-0.2, 0.2])
    for (const z of [-1, 1])
      k.beam("plain", [x, 0, z * 0.45], [x, r + 0.35, 0], 0.045, s.dark, 5);
  k.at(0, r + 0.35, 0, Math.PI / 2, () => {
    k.hoop("plain", 0, 0, 0, r * 0.55, r * 0.42, "#a59d90", true, 20);
    k.beam("metal", [0, 0, -0.3], [0, 0, 0.42], 0.035, IRON, 6);
  });
  k.box("plain", 0, 0, 0, 0.36, 0.2, 0.7, s.wood);
});
/** A wheel on a stand that the shaft in the street turns. */
export const gearwork = thing(
  "gear stand",
  (k: Kit, r: number = 0.85, seed: number = 1) => {
    const s = styleOf(k);
    for (const x of [-1, 1]) {
      k.box("metal", x * r * 0.95, 0, -0.1, 0.14, r * 2 + 0.3, 0.2, s.iron);
      k.box("metal", x * r * 0.95, 0, 0, 0.34, 0.1, 0.7, s.iron);
    }
    k.box("metal", 0, r + 0.14, -0.14, r * 2, 0.12, 0.1, s.iron);
    k.at(0, r + 0.2, 0.05, 0, () =>
      k.gear(
        "metal",
        r,
        0.09,
        Math.round(r * 18),
        some([BRASS, COPPER, "#8f97a4"], seed),
        6,
      ),
    );
    k.at(r * 0.92, r * 1.9, 0.05, 0.0, () =>
      k.gear(
        "metal",
        r * 0.42,
        0.08,
        Math.round(r * 8),
        some([COPPER, BRASS], seed + 1),
        4,
      ),
    );
  },
);
export const press = thing("press", (k: Kit) => {
  const s = styleOf(k);
  for (const x of [-0.55, 0.55]) k.box("metal", x, 0, 0, 0.16, 2, 0.3, s.iron);
  k.box("metal", 0, 1.9, 0, 1.3, 0.22, 0.4, s.iron);
  k.box("metal", 0, 0, 0, 1.3, 0.7, 0.7, shade(s.iron, 0.9));
  k.drum("gold", 0, 1.1, 0, 0.08, 0.95, 8, BRASS);
  k.box("metal", 0, 0.98, 0, 0.8, 0.16, 0.5, RUST);
  k.hoop("gold", 0, 2.2, 0, 0.36, 0.035, BRASS, false, 18);
});
export const loom = thing("loom", (k: Kit, col?: string) => {
  const s = styleOf(k);
  const c = cloth(k, col);
  for (const x of [-0.75, 0.75])
    for (const z of [-0.35, 0.35])
      k.box("plain", x, 0, z, 0.1, z < 0 ? 1.7 : 1, 0.1, s.dark);
  k.beam("plain", [-0.8, 1.6, -0.35], [0.8, 1.6, -0.35], 0.07, s.wood, 7);
  k.beam("plain", [-0.8, 0.8, 0.35], [0.8, 0.8, 0.35], 0.09, s.wood, 7);
  for (let i = 0; i < 6; i++)
    k.quad(
      "plain",
      [
        [-0.6 + i * 0.2, 0.86, 0.34],
        [-0.41 + i * 0.2, 0.86, 0.34],
        [-0.41 + i * 0.2, 1.6, -0.33],
        [-0.6 + i * 0.2, 1.6, -0.33],
      ],
      i % 2 ? c : shade(c, 0.7),
    );
  k.box("plain", 0, 0, 0.35, 1.2, 0.72, 0.03, c);
});
export const board = thing(
  "plan board",
  (k: Kit, w: number = 1.8, seed: number = 1) => {
    const s = styleOf(k);
    for (const x of [-1, 1])
      k.beam(
        "plain",
        [(x * w) / 2 - x * 0.1, 0, 0.12],
        [(x * w) / 2 - x * 0.2, 2, -0.12],
        0.04,
        s.dark,
        5,
      );
    k.at(0, 0.8, 0.02, 0, () => {
      const c = is(k, "troll")
        ? "#4a4648"
        : is(k, "goblin")
          ? "#c9b28a"
          : "#2f4a68";
      const ink = is(k, "goblin") ? "#4b463c" : "#d8e8f0";
      k.box("plain", 0, 0, -0.04, w, 1.15, 0.05, c);
      k.at(-w * 0.18, 0.62, 0, 0, () =>
        k.hoop("plain", 0, 0, 0, 0.3, 0.012, ink, true, 20),
      );
      k.at(-w * 0.18, 0.62, 0, 0, () =>
        k.hoop("plain", 0, 0, 0, 0.12, 0.012, ink, true, 14),
      );
      for (let i = 0; i < 5; i++) {
        const y = 0.22 + i * 0.17;
        k.beam(
          "plain",
          [w * 0.12, y, 0],
          [w * (0.2 + dice(seed + i) * 0.22), y, 0],
          0.012,
          ink,
          4,
        );
      }
    });
  },
);
export const notices = thing(
  "notice board",
  (k: Kit, w: number = 1.6, seed: number = 1) => {
    const s = styleOf(k);
    k.box("plain", 0, 0.95, -0.04, w, 1.05, 0.06, s.wood);
    k.box("plain", 0, 1.98, -0.02, w + 0.16, 0.08, 0.14, s.dark);
    for (let i = 0; i < 7; i++) {
      const [x, y] = [
        (dice(seed + i) - 0.5) * (w - 0.4),
        1.05 + dice(seed * 3 + i) * 0.6,
      ];
      k.box(
        "plain",
        x,
        y,
        0.005 + i * 0.002,
        0.24,
        0.3,
        0.01,
        some(["#e8d9b0", "#d8c7a2", ...s.cloth], seed + i * 5),
      );
    }
  },
);
export const cart = thing(
  "ore cart",
  (k: Kit, ware: "ore" | "none" = "ore") => {
    k.box("metal", 0, 0.3, 0, 0.8, 0.55, 1.2, RUST, 0, 1.18);
    for (const x of [-1, 1])
      for (const z of [-0.38, 0.38])
        k.at(x * 0.44, 0.2, z, Math.PI / 2, () =>
          k.hoop("metal", 0, 0, 0, 0.14, 0.05, IRON, true, 12),
        );
    if (ware === "ore")
      for (let i = 0; i < 9; i++)
        k.ball(
          "plain",
          (dice(i + k.seed) - 0.5) * 0.6,
          0.86,
          (dice(i * 3 + k.seed) - 0.5) * 0.9,
          0.17,
          some(["#6f625e", "#7d5a48", "#5d6a70"], i),
          6,
        );
  },
);

// ── for fighting, growing, playing and showing off ───────────────────
export const rack = thing(
  "weapon rack",
  (k: Kit, w: number = 1.6, seed: number = 1) => {
    const s = styleOf(k);
    for (const y of [0.35, 1.25])
      k.box("plain", 0, y, -0.08, w, 0.1, 0.12, s.dark);
    for (const x of [-1, 1])
      k.box("plain", (x * w) / 2, 0, -0.08, 0.1, 1.5, 0.16, s.dark);
    const n = Math.floor(w / 0.32);
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + ((i + 0.5) * w) / n;
      const what = Math.floor(dice(seed + i * 3) * 3);
      k.beam("plain", [x, 0.04, 0.04], [x, 1.55, 0], 0.028, "#5c5348", 5);
      if (what === 0)
        k.lathe(
          "metal",
          x,
          1.5,
          0,
          [
            [0.03, 0],
            [0.09, 0.12],
            [0, 0.42],
          ],
          4,
          "#c9ccd4",
        );
      else if (what === 1)
        k.at(x, 1.38, 0, 0, () =>
          k.lathe(
            "metal",
            0.1,
            0,
            0,
            [
              [0.05, 0],
              [0.17, 0.06],
              [0.17, 0.2],
              [0.05, 0.26],
            ],
            4,
            "#aab0ba",
          ),
        );
      else k.box("metal", x, 1.42, 0, 0.26, 0.17, 0.15, IRON);
    }
  },
);
export const armour = thing("armour stand", (k: Kit, col?: string) => {
  const s = styleOf(k);
  const c = col ?? some(["#8f97a4", COPPER, "#5a5358", BRASS], k.seed);
  k.drum("plain", 0, 0, 0, 0.26, 0.07, 8, s.dark);
  k.drum("plain", 0, 0, 0, 0.04, 1, 6, s.dark);
  k.lathe(
    "metal",
    0,
    0.78,
    0,
    [
      [0.2, 0],
      [0.31, 0.42],
      [0.24, 0.62],
      [0.1, 0.68],
    ],
    10,
    c,
  );
  for (const x of [-1, 1])
    k.ball("metal", x * 0.33, 1.38, 0, 0.14, shade(c, 0.85), 8, 0.8);
  k.ball("metal", 0, 1.64, 0, 0.17, c, 10);
  k.box("plain", 0, 1.6, 0.15, 0.2, 0.05, 0.05, "#1f1a1c");
  if (s.folk === "orc")
    for (const x of [-1, 1])
      k.tube(
        "plain",
        [
          [x * 0.15, 1.7, 0],
          [x * 0.3, 1.8, 0],
          [x * 0.32, 1.98, 0],
        ],
        [0.05, 0.04, 0.01],
        s.trim,
        6,
      );
});
export const shield = thing(
  "shield",
  (k: Kit, r: number = 0.5, col?: string) => {
    // On the wall behind it.
    const c = cloth(k, col);
    k.at(0, 1.65, 0, 0, () => {
      k.pane("plain", 0, 0, 0.03, r, c, 16);
      k.hoop("metal", 0, 0, 0.03, r, 0.05, IRON, true, 18);
      k.ball("gold", 0, 0, 0.05, r * 0.24, BRASS, 9);
    });
  },
);
export const banner = thing(
  "banner",
  (k: Kit, h: number = 2.8, col?: string) => {
    const c = cloth(k, col);
    k.beam("metal", [-0.45, h, 0.04], [0.45, h, 0.04], 0.03, IRON, 5);
    k.quad(
      "plain",
      [
        [-0.38, h - 1.4, 0.05],
        [0.38, h - 1.4, 0.05],
        [0.38, h, 0.05],
        [-0.38, h, 0.05],
      ],
      c,
    );
    k.tri(
      "plain",
      [
        [-0.38, h - 1.4, 0.05],
        [0, h - 1.75, 0.05],
        [0.38, h - 1.4, 0.05],
      ],
      c,
    );
    k.at(0, h - 0.75, 0.07, 0, () =>
      k.gear("plain", 0.2, 0.025, 8, "#f0e6cc", 4),
    );
  },
);
export const bedOfCaps = thing(
  "mushroom bed",
  (
    k: Kit,
    w: number = 1.9,
    d: number = 0.7,
    seed: number = 1,
    glows: boolean = false,
  ) => {
    const s = styleOf(k);
    k.box(
      s.folk === "orc" ? "metal" : "plain",
      0,
      0,
      0,
      w,
      0.34,
      d,
      s.folk === "orc" ? s.iron : s.dark,
    );
    k.box("plain", 0, 0.3, 0, w - 0.1, 0.07, d - 0.1, "#3f3028");
    const n = Math.round(w * 4);
    for (let i = 0; i < n; i++)
      mushroom(
        k,
        -w / 2 + 0.18 + (i * (w - 0.36)) / Math.max(1, n - 1),
        0.36,
        (dice(seed + i * 3) - 0.5) * (d - 0.3),
        0.24 + dice(seed + i) * 0.4,
        seed + (i % 3),
        !!glows && i % 2 === 0,
      );
  },
);
export const potted = thing(
  "potted mushroom",
  (k: Kit, h: number = 1.1, seed: number = 1) => {
    k.lathe(
      "plain",
      0,
      0,
      0,
      [
        [0.2, 0],
        [0.3, 0.34],
        [0.26, 0.34],
        [0, 0.3],
      ],
      10,
      some(["#a5634a", "#6f7f66", "#7c5f70"], seed),
    );
    mushroom(k, 0, 0.3, 0, h - 0.3, seed, true);
    mushroom(k, 0.13, 0.3, 0.1, (h - 0.3) * 0.5, seed + 1);
  },
);
export const line = thing(
  "drying line",
  (
    k: Kit,
    w: number = 2.4,
    seed: number = 1,
    what: "cloth" | "caps" | "meat" = "cloth",
  ) => {
    const s = styleOf(k);
    for (const x of [-1, 1]) {
      k.box("plain", (x * w) / 2, 0, 0, 0.1, 1.9, 0.1, s.dark);
      k.box("plain", (x * w) / 2, 0, 0, 0.12, 0.08, 0.7, s.dark);
    }
    k.beam("plain", [-w / 2, 1.82, 0], [w / 2, 1.82, 0], 0.025, "#d8c7a2", 4);
    const n = Math.floor(w / 0.42);
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + ((i + 0.6) * w) / (n + 0.2);
      if (what === "cloth")
        k.box(
          "plain",
          x,
          1.05 + dice(seed + i) * 0.3,
          0,
          0.34,
          0.76 - dice(seed + i) * 0.3,
          0.02,
          some(s.cloth, seed + i),
        );
      else if (what === "caps")
        for (const y of [1.55, 1.3, 1.05])
          k.ball(
            "plain",
            x,
            y,
            0,
            0.09,
            some(["#b88d52", "#c84a3a", "#d8c7a2"], seed + i + y),
            7,
            0.6,
          );
      else
        k.lathe(
          "plain",
          x,
          1.05,
          0,
          [
            [0.03, 0],
            [0.12, 0.2],
            [0.07, 0.5],
            [0.02, 0.76],
          ],
          8,
          some(["#8a4630", "#a3623c", "#74463e"], seed + i),
        );
    }
  },
);
export const drums = thing("drums", (k: Kit, seed: number = 1) => {
  for (const [x, z, r, h] of [
    [-0.5, 0, 0.42, 0.8],
    [0.35, -0.1, 0.32, 0.95],
    [0.1, 0.5, 0.24, 0.55],
  ]) {
    k.lathe(
      "plain",
      x,
      0,
      z,
      [
        [r * 0.7, 0],
        [r, h * 0.7],
        [r * 0.94, h],
        [0, h],
      ],
      12,
      [some(styleOf(k).cloth, seed + x), styleOf(k).dark, "#e8d9b0"],
    );
    k.hoop("gold", x, h - 0.04, z, r * 0.97, 0.025, BRASS, false, 16);
  }
});
export const gong = thing("gong", (k: Kit, r: number = 0.6) => {
  const s = styleOf(k);
  for (const x of [-1, 1])
    k.box("plain", x * (r + 0.2), 0, 0, 0.12, r * 2 + 0.7, 0.14, s.dark);
  k.box("plain", 0, r * 2 + 0.62, 0, r * 2 + 0.7, 0.13, 0.16, s.dark);
  k.at(0, r + 0.32, 0, 0, () => {
    k.pane("gold", 0, 0, 0.02, r, BRASS, 24);
    k.hoop("gold", 0, 0, 0, r, 0.045, COPPER, true, 24);
    k.ball("gold", 0, 0, 0.02, r * 0.26, COPPER, 10, 1);
  });
});
export const bell = thing("bell", (k: Kit, r: number = 0.6) => {
  const s = styleOf(k);
  for (const x of [-1, 1])
    k.beam(
      "plain",
      [x * (r + 0.35), 0, 0],
      [x * (r + 0.1), 2.1, 0],
      0.07,
      s.dark,
      6,
    );
  k.box("plain", 0, 2.05, 0, r * 2 + 0.6, 0.14, 0.18, s.dark);
  k.lathe(
    "gold",
    0,
    2.05 - r * 1.5,
    0,
    [
      [r, 0],
      [r * 0.72, r * 0.4],
      [r * 0.55, r * 1.1],
      [0, r * 1.45],
    ],
    16,
    BRASS,
  );
  k.ball("metal", 0, 2.02 - r * 1.52, 0, r * 0.18, IRON, 8);
});
/** In a cavern one looks round corners: a pipe up from the eye to a mirror, turned by a wheel. */
export const spyglass = thing("spyglass", (k: Kit, size: number = 1) => {
  const s = styleOf(k);
  const at = (...p: V3[]) => p.map((q) => q.map((v) => v * size) as V3);
  k.drum("metal", 0, 0, 0, 0.34 * size, 0.09 * size, 8, s.dark);
  k.tube("metal", at([0, 0.05, 0], [0, 0.95, 0]), 0.09 * size, RUST, 6);
  k.at(0, 0.5 * size, 0.14 * size, 0, () =>
    k.gear("gold", 0.2 * size, 0.05 * size, 10, BRASS, 4),
  );
  k.tube(
    "gold",
    at([0, 1, -0.5], [0, 1.02, -0.06], [0, 1.1, 0], [0, 1.62, 0]),
    [0.05 * size, 0.08 * size, 0.09 * size, 0.09 * size],
    BRASS,
    8,
  );
  k.box(
    "metal",
    ...([0, 1.56 * size, 0.04 * size] as const),
    ...([0.26 * size, 0.26 * size, 0.3 * size] as const),
    s.dark,
  );
  k.ball("glow", 0, 1.69 * size, 0.2 * size, 0.09 * size, "#8fd8ff", 8);
});
export const trophy = thing("trophy", (k: Kit, seed: number = 1) => {
  // On a block: a skull with horns, a golden cog, a crystal, or half a machine.
  const s = styleOf(k);
  k.box(
    "plain",
    0,
    0,
    0,
    0.62,
    0.8,
    0.62,
    s.folk === "troll" ? s.dark : s.wood,
    0,
    0.92,
  );
  const what = Math.floor(dice(seed * 1.9) * 4);
  if (what === 0) {
    k.ball("plain", 0, 1.02, 0, 0.21, "#d8ccb0", 9, 0.9);
    k.box("plain", 0, 0.82, 0.12, 0.2, 0.14, 0.2, "#c9b99a");
    for (const x of [-1, 1]) {
      k.ball("plain", x * 0.08, 1.02, 0.17, 0.05, "#1f1a1c", 6);
      k.tube(
        "plain",
        [
          [x * 0.16, 1.1, 0],
          [x * 0.38, 1.2, 0],
          [x * 0.42, 1.46, 0],
        ],
        [0.06, 0.05, 0.01],
        "#b8a888",
        6,
      );
    }
  } else if (what === 1)
    k.at(0, 1.18, 0, 0.3, () => k.gear("gold", 0.36, 0.06, 12, BRASS, 5));
  else if (what === 2)
    k.lathe(
      "glow",
      0,
      0.78,
      0,
      [
        [0.14, 0],
        [0.2, 0.3],
        [0, 0.9],
      ],
      6,
      shade(some(["#7fd8ff", "#ff7ab8", "#c99aff"], seed), 0.55),
    );
  else {
    k.drum("metal", 0, 0.8, 0, 0.2, 0.3, 9, COPPER);
    k.at(0, 1.22, 0, 0, () => k.gear("metal", 0.2, 0.04, 9, "#9aa0a8", 4));
    k.ball("glow", 0, 1.52, 0, 0.07, "#ffae4a", 7);
  }
});
export const crystal = thing(
  "crystal",
  (k: Kit, h: number = 1.2, seed: number = 1) => {
    const c = some(["#7fd8ff", "#c99aff", "#8affb0", "#ff9ad0"], seed);
    for (let i = 0; i < 4; i++) {
      const a = dice(seed + i) * TAU;
      const [x, z] = [Math.sin(a) * 0.2, Math.cos(a) * 0.2];
      const l = h * (i ? 0.35 + dice(seed + i * 3) * 0.35 : 1);
      k.lathe(
        "glow",
        i ? x : 0,
        0,
        i ? z : 0,
        [
          [l * 0.12, 0],
          [l * 0.16, l * 0.6],
          [0, l],
        ],
        6,
        shade(c, i % 2 ? 0.45 : 0.6),
      );
    }
    k.drum("plain", 0, 0, 0, 0.38, 0.12, 8, "#5a5156", 0, 0.7);
  },
);
export const toybox = thing("toy box", (k: Kit, seed: number = 1) => {
  k.box("plain", 0, 0, 0, 0.8, 0.4, 0.5, cloth(k));
  k.at(0.1, 0.52, 0.05, 0.4, () =>
    k.gear("plain", 0.2, 0.05, 8, some(styleOf(k).cloth, seed), 4),
  );
  k.ball("plain", -0.22, 0.48, 0, 0.13, some(styleOf(k).cloth, seed + 3), 9);
  k.box("plain", 0.62, 0, 0.2, 0.2, 0.2, 0.2, some(styleOf(k).cloth, seed + 5));
  k.box(
    "plain",
    0.62,
    0.2,
    0.2,
    0.16,
    0.16,
    0.16,
    some(styleOf(k).cloth, seed + 6),
  );
});

/** What can be put into a room when somebody asks for it. The rules have the same list. */
export const ADDED: Record<
  string,
  (k: Kit, colour: string | undefined, seed: number) => void
> = {
  table: (k, c) => table(k, 1.8, 0.95, 0.84, c),
  "small table": (k, c) => round(k, 0.6, 0.8, c),
  chair: (k, c) => chair(k, c),
  armchair: (k, c) => armchair(k, c),
  stool: (k, c) => stool(k, c),
  bench: (k, c) => bench(k, 1.8, c),
  sofa: (k, c) => sofa(k, c),
  bed: (k, c) => bed(k, c),
  hammock: (k, c) => hammock(k, c),
  locker: (k, c) => locker(k, c),
  chest: (k, c) => chest(k, c),
  shelves: (k, _c, n) => shelves(k, 1.8, 2.1, book, n),
  desk: (k, c, n) => desk(k, n, c),
  workbench: (k, _c, n) => workbench(k, 1.9, cog, n),
  rug: (k, c) => rug(k, 2.8, 1.9, c),
  "standing lamp": (k) => lamp(k),
  "potted mushroom": (k, _c, n) => potted(k, 1.2, n),
  "mushroom bed": (k, _c, n) => bedOfCaps(k, 1.8, 0.7, n, true),
  barrel: (k, c) => barrel(k, c),
  crates: (k, _c, n) => crates(k, n, 3),
  stove: (k) => stove(k, 1.5),
  "fire pit": (k) => hearth(k),
  tub: (k, c) => tub(k, 0.85, c),
  forge: (k) => forge(k),
  anvil: (k) => anvil(k),
  "gear stand": (k, _c, n) => gearwork(k, 0.85, n),
  "weapon rack": (k, _c, n) => rack(k, 1.6, n),
  "armour stand": (k, c) => armour(k, c),
  banner: (k, c) => banner(k, 2.8, c),
  "plan board": (k, _c, n) => board(k, 1.8, n),
  drums: (k, _c, n) => drums(k, n),
  gong: (k) => gong(k),
  bell: (k) => bell(k),
  spyglass: (k) => spyglass(k, 1),
  crystal: (k, _c, n) => crystal(k, 1.2, n),
  trophy: (k, _c, n) => trophy(k, n),
};
