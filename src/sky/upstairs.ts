/**
 * The rooms over and under the one a building is known for: kitchens, bedrooms, stockrooms, attics.
 * Each fits the floor it is given, `w` wide and `d` deep, and differs with the house and the floor.
 */
import { GOLD } from "./city";
import type { FloorKind } from "./floors";
import * as f from "./furniture";
import { some } from "./furniture";
import type { Stand } from "./inside";
import type { Kit } from "./kit";
import { dice } from "./plan";

export interface Upper {
  w: number;
  d: number;
  /** 1 or -1: which way round the room is */
  s: number;
  seed: number;
  /** the trade and the name of the house, for what it stores and makes */
  words: string;
}
export interface Furnished {
  posts: Stand[];
  seats: Stand[];
  draw(k: Kit): void;
}
type Draw = () => void;
const PI = Math.PI;
const COVERS = ["#5f7fb8", "#a9484f", "#5a9a78", "#8d6cc0", "#c08a3c"];
const RUGS = ["#7b3f56", "#3f6486", "#5a7a4c", "#8a6b2f", "#56457c"];
const PADS = ["#7a3f52", "#3f5a4c", "#4a5a80", "#8a5a3a"];

export const UPSTAIRS: Record<
  Exclude<FloorKind, "main">,
  (u: Upper) => Furnished
> = {
  entry: (u) => ({
    posts: [[u.s * 1.6, -u.d / 2 + 2.6, 0]],
    seats: [
      [u.s * -1.2, 0.9, 0.6],
      [u.s * 0.6, 1.9, PI],
      [u.s * 2.4, 1.3, -0.8],
    ],
    draw(k) {
      const { s, w, d, seed } = u;
      f.mat(k, 1.9, some(RUGS, seed));
      put(k, s * 1.6, -d / 2 + 1.6, 0, () => f.desk(k, seed));
      put(k, s * -1.7, -d / 2 + 0.3, 0, () => f.pin(k, 2.2, seed));
      put(k, s * (-w / 2 + 0.6), 0.4, s * (PI / 2), () => f.bench(k, 2.2));
      put(k, s * (w / 2 - 0.7), d / 2 - 1.1, 0, () => f.plant(k, 1.3));
      put(k, s * (w / 2 - 0.6), -d / 2 + 1, 0, () => f.standing(k));
      put(k, 0, 0, 0, () => f.hanging(k, 3.2, 0.5));
    },
  }),
  kitchen: (u) => ({
    posts: [[u.s * -1.6, -u.d / 2 + 1.7, 0.3]],
    seats: [
      [u.s * 1.1, 1.5, PI],
      [u.s * -1.9, 0.6, 1.4],
      [u.s * 2.9, 0.4, -1.5],
      [u.s * -0.4, 1.7, 2.9],
      [u.s * 1.8, -1.7, 0.2],
    ],
    draw(k) {
      const { s, w, d, seed } = u;
      put(k, s * -1.7, -d / 2 + 0.6, 0, () => f.stove(k, 1.9));
      put(k, s * 1.3, -d / 2 + 0.4, 0, () => {
        f.table(k, 2.4, 0.6, 0.92, "#8d6238");
        f.pot(k, -0.7, 0.92, 0, seed);
        f.loaf(k, 0.1, 0.92, 0, seed + 1);
        f.jar(["#d9667a", "#e0a13f"])(k, 0.8, 0.92, 0, seed);
      });
      put(k, s * (w / 2 - 0.4), -0.9, s * (-PI / 2), () =>
        f.shelves(k, 1.9, 2.1, f.jar(["#5a9a78", "#e0a13f", "#d9667a"]), seed),
      );
      put(k, s * 0.5, 0.2, 0, () => {
        f.mat(k, 1.7, some(RUGS, seed + 1));
        f.table(k, 2.1, 1);
        f.loaf(k, 0, 0.85, 0, seed);
        for (const x of [-0.7, 0.7]) f.cup(k, x, 0.85, 0.2);
        for (const x of [-0.6, 0.6])
          put(k, x, -0.75, 0, () => f.chair(k, f.WOOD, some(COVERS, seed)));
      });
      put(k, s * (-w / 2 + 0.6), d / 2 - 0.8, 0, () => f.barrel(k));
      put(k, s * (w / 2 - 0.6), d / 2 - 0.8, 0, () => f.sack(k));
      put(k, s * 0.5, 0.2, 0, () => f.hanging(k, 3.2, 0.36));
    },
  }),
  sitting: (u) => ({
    posts: [],
    seats: [
      [u.s * 0, 1.7, PI],
      [u.s * -2.5, 1.4, 1.9],
      [u.s * 2.5, 1.5, -1.9],
      [u.s * 0.1, -1.6, 0.2],
    ],
    draw(k) {
      const { s, w, d, seed } = u;
      f.rug(k, 4.4, 2.8, some(RUGS, seed));
      put(k, 0, -d / 2 + 0.45, 0, () => f.hearth(k));
      for (const x of [-1, 1])
        put(k, x * 1.8, -0.5, -x * 0.75, () => f.armchair(k, some(PADS, seed)));
      put(k, 0, 0.2, 0, () => {
        f.round(k, 0.6, 0.6, "#e9ded0");
        f.pot(k, 0, 0.6, 0, seed);
        f.cup(k, 0.35, 0.6, 0.15);
      });
      put(k, s * (-w / 2 + 1.3), -d / 2 + 0.35, 0, () =>
        f.shelves(k, 1.9, 2.3, f.books, seed),
      );
      const own = Math.floor(dice(seed + 3) * 3);
      put(k, s * (w / 2 - 0.7), 0.1, s * (-PI / 2), () =>
        own === 0 ? f.music(k) : own === 1 ? f.globe(k) : f.easel(k),
      );
      put(k, s * (w / 2 - 0.6), -d / 2 + 0.7, 0, () => f.standing(k));
      put(k, s * (-w / 2 + 0.6), d / 2 - 0.8, 0, () => f.plant(k, 1.2));
    },
  }),
  rooms: (u) => ({
    posts: [],
    seats: [
      [u.s * 0.1, 0.9, 0.6],
      [u.s * 2.6, 1.6, -1.9],
      [u.s * -1.7, 1.8, 1.9],
      [u.s * 0.6, -1.6, 0.2],
    ],
    draw(k) {
      const { s, w, d, seed } = u;
      beds(k, u, [-1, -0.62]);
      put(k, s * 0.9, -d / 2 + 0.4, 0, () => f.wardrobe(k));
      put(k, s * (w / 2 - 1.3), -d / 2 + 0.6, 0, () => f.stove(k, 1.3));
      put(k, s * (w / 2 - 1.8), -0.1, 0, () => {
        f.mat(k, 1.4, some(RUGS, seed));
        f.round(k, 0.6);
        f.cup(k, 0.2, 0.82, 0.1);
        put(k, -0.95, -0.2, 0, () => f.stool(k, some(COVERS, seed)));
        put(k, 0.95, -0.2, 0, () => f.stool(k, some(COVERS, seed)));
      });
      put(k, s * (-w / 2 + 0.7), d / 2 - 0.9, 0, () => f.plant(k, 1));
      put(k, 0, 0, 0, () => f.hanging(k, 3.2, 0.36));
    },
  }),
  bedrooms: (u) => {
    const n = Math.min(4, Math.max(2, Math.floor((u.w - 1.6) / 2.2)));
    const at = (i: number) => (n > 1 ? -1 + (i * 2) / (n - 1) : 0);
    return {
      posts: [],
      seats: Array.from({ length: n }, (_, i): Stand => {
        const x = at(i) * (u.w / 2 - 1.1);
        return [x + (x > 0 ? -0.95 : 0.95), -u.d / 2 + 2.7, 0.2];
      }).concat([
        [u.s * 0.8, 1.4, 2.8],
        [u.s * -1.4, 1.7, 2.4],
      ]),
      draw(k) {
        const { s, w, d, seed } = u;
        beds(
          k,
          u,
          Array.from({ length: n }, (_, i) => at(i)),
        );
        f.rug(k, w * 0.5, 1.6, some(RUGS, seed + 2));
        put(k, s * (w / 2 - 0.4), 0.9, s * (-PI / 2), () =>
          f.wardrobe(k, some([f.WOOD, "#6d7f94", "#7f5a6a"], seed)),
        );
        put(k, s * (-w / 2 + 0.6), 0.7, 0, () => f.standing(k));
        put(k, s * (-w / 2 + 0.9), d / 2 - 0.9, 0, () =>
          dice(seed) > 0.5 ? f.crates(k, seed, 1) : f.plant(k, 0.9),
        );
        put(k, 0, 0, 0, () => f.hanging(k, 3.3, 0.4, "#ffe0b0"));
      },
    };
  },
  nursery: (u) => ({
    posts: [],
    seats: [
      [u.s * 0.9, 0.3, 1.2],
      [u.s * -1.3, 1.5, 2.4],
      [u.s * 2.3, 1.7, -1.6],
    ],
    draw(k) {
      const { s, w, d, seed } = u;
      f.mat(k, 2.2, "#c08a3c");
      f.mat(k, 1.3, "#4f8fc9");
      beds(k, u, [-1, -0.45], 0.78);
      for (let i = 0; i < 9; i++)
        put(k, (dice(seed + i) - 0.5) * 3.4, 0.9 + dice(seed + i * 5), 0, () =>
          i % 2
            ? f.ball(k, 0, 0, 0, seed + i)
            : k.box(
                "plain",
                0,
                0,
                0,
                0.22,
                0.22,
                0.22,
                some(COVERS, seed + i),
                0,
              ),
        );
      put(k, s * 1.6, -d / 2 + 0.7, 0, () => f.easel(k, "#ffb0c4"));
      put(k, s * (w / 2 - 1), -d / 2 + 0.4, 0, () =>
        f.shelves(k, 1.5, 1.6, f.ball, seed),
      );
      put(k, s * (w / 2 - 0.7), 0.4, 0, () => f.globe(k));
      put(k, 0, 0, 0, () => f.hanging(k, 3.1, 0.5, "#ffd98a"));
    },
  }),
  study: (u) => ({
    posts: [[u.s * 0.9, -1.75, 0]],
    seats: [
      [u.s * -1.4, 0.9, 1],
      [u.s * 1.5, 1.4, -2.6],
      [u.s * -0.2, 1.9, PI],
    ],
    draw(k) {
      const { s, w, d, seed } = u;
      f.rug(k, 3.6, 2.6, some(RUGS, seed + 1));
      for (const [i, x] of [-0.55, 0.5].entries())
        put(k, s * x * (w / 2), -d / 2 + 0.35, 0, () =>
          f.shelves(k, w * 0.36, 2.9, f.books, seed + i * 9),
        );
      put(k, s * 0.9, -0.7, 0, () => f.desk(k, seed));
      put(k, s * (-w / 2 + 1), -0.4, s * 0.9, () =>
        f.armchair(k, some(PADS, seed + 1)),
      );
      put(k, s * (-w / 2 + 0.7), d / 2 - 1.1, 0, () => f.globe(k, 0.5));
      if (dice(seed + 7) > 0.4)
        put(k, s * (w / 2 - 1.3), d / 2 - 1.7, s * 0.5, () =>
          f.telescope(k, 0.62),
        );
      put(k, 0, 0, 0, () => f.hanging(k, 3.3, 0.36));
    },
  }),
  washroom: (u) => ({
    posts: [[u.s * 2.3, -1.3, -0.4]],
    seats: [
      [u.s * -0.3, 1.9, 2.8],
      [u.s * 1.7, 1.4, -2.2],
      [u.s * -2.9, 1.9, 1.6],
    ],
    draw(k) {
      const { s, w, d, seed } = u;
      put(k, s * -1.5, -0.4, 0, () => f.tub(k, 1.15, "#7fc4e0"));
      put(k, s * 1.2, -d / 2 + 0.6, 0, () => f.stove(k, 1.5));
      put(k, s * (w / 2 - 0.6), -d / 2 + 0.8, 0, () => f.tank(k, 0.42, 1.6));
      put(k, s * -1.4, -d / 2 + 0.35, 0, () =>
        f.shelves(k, 1.8, 1.9, f.box, seed),
      );
      put(k, s * (w / 2 - 1.5), d / 2 - 1.2, 0, () => f.washing(k, 2, seed));
      put(k, s * (-w / 2 + 0.6), d / 2 - 0.8, 0, () => f.plant(k, 1));
    },
  }),
  hobby: (u) => ({
    posts: [[u.s * 0.3, -1.9, 0]],
    seats: [
      [u.s * 1.3, 1.4, -2.8],
      [u.s * -1.5, 1.2, 1.4],
    ],
    draw(k) {
      const { s, w, d, seed } = u;
      const ware = some(
        [f.clock, f.wheel, f.ball, f.bottle, f.tool],
        seed * 3 + 1,
      );
      put(k, s * 0.3, -0.9, 0, () => f.workbench(k, 2.8, ware, seed));
      put(k, s * -1.8, -d / 2 + 0.35, 0, () =>
        f.shelves(k, 2.4, 2.4, ware, seed),
      );
      put(k, s * 1.7, -d / 2 + 0.7, 0, () => f.easel(k));
      put(k, s * (w / 2 - 0.7), 0.3, s * (-PI / 2), () => f.music(k));
      put(k, s * (-w / 2 + 0.9), 0.4, 0, () => f.crates(k, seed, 1));
      put(k, 0.3, -0.6, 0, () => f.hanging(k, 3.2, 0.4));
    },
  }),
  attic: (u) => ({
    posts: [[u.s * 0.4, -0.4, 0.4]],
    seats: [
      [u.s * -1, 1.1, 1.8],
      [u.s * 1.9, 1.3, -2.4],
    ],
    draw(k) {
      const { s, w, d, seed } = u;
      put(k, s * (-w / 2 + 1.7), -d / 2 + 0.7, 0, () => f.crates(k, seed, 3));
      put(k, s * (w / 2 - 1.2), -d / 2 + 0.7, 0, () =>
        f.crates(k, seed + 7, 2),
      );
      put(k, s * 0.5, -d / 2 + 0.5, 0, () => f.wardrobe(k, "#6e5846"));
      put(k, s * (-w / 2 + 0.7), 0.5, 0, () => f.barrel(k));
      put(k, s * (w / 2 - 0.7), 0.2, 0, () => f.curio(k, seed));
      put(k, s * (w / 2 - 1.1), d / 2 - 1.1, 0.4, () =>
        f.armchair(k, "#8f8a86"),
      );
      put(k, s * (-w / 2 + 0.9), d / 2 - 0.9, 0, () => f.sack(k));
      put(k, s * (-w / 2 + 1.6), d / 2 - 1.1, 0, () => f.sack(k, "#b9a98c"));
      put(k, s * 1.6, -1.3, 0.5, () => f.globe(k, 0.34));
      put(k, 0, 0, 0, () => f.hanging(k, 3.3, 0.22));
    },
  }),
  dining: (u) => {
    const at: [number, number][] = [
      [-u.w * 0.27, -u.d * 0.16],
      [u.w * 0.27, -u.d * 0.16],
      [0, u.d * 0.2],
    ];
    return {
      posts: [
        [0, -u.d * 0.26, 0],
        [u.s * 1.9, u.d * 0.33, -2.4],
      ],
      seats: at.flatMap(([x, z]): Stand[] => [
        [x - 1.15, z + 0.3, 1.3],
        [x + 1.15, z + 0.3, -1.3],
      ]),
      draw(k) {
        const { s, w, d, seed } = u;
        const cloth = some(COVERS, seed);
        for (const [i, [x, z]] of at.entries())
          put(k, x, z, 0, () => {
            f.mat(k, 1.35, cloth);
            f.round(k, 0.66, 0.82, i % 2 ? "#e9ded0" : f.WOOD);
            f.wareOf(u.words)(k, 0, 0.82, 0.2, seed + i);
            f.cup(k, 0.3, 0.82, -0.1);
            f.cup(k, -0.3, 0.82, -0.1, "#cfe0ef");
            for (const x2 of [-0.55, 0.55])
              put(k, x2, -0.72, 0, () => f.chair(k, f.WOOD, cloth));
            k.at(0, 0, 0, 0, () => f.hanging(k, 3.2, 0.3));
          });
        put(k, 0, -d / 2 + 0.4, 0, () => f.shelves(k, 2, 1.7, f.bottle, seed));
        put(k, s * (w / 2 - 0.6), d / 2 - 0.8, 0, () => f.plant(k, 1.2));
        put(k, s * (-w / 2 + 0.6), d / 2 - 0.8, 0, () => f.standing(k));
      },
    };
  },
  pantry: (u) => store(u, [f.wareOf(u.words), f.jar(["#e0a13f", "#d9667a"])]),
  stock: (u) => store(u, [f.wareOf(u.words), f.wareOf(u.words)]),
  casks: (u) => ({
    posts: [[u.s * 0.6, -0.5, 0.2]],
    seats: [
      [u.s * -1.2, 0.8, 1.2],
      [u.s * 1.9, 1.3, -2],
    ],
    draw(k) {
      const { s, w, d, seed } = u;
      const n = Math.floor((w - 1.4) / 1.05);
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * 1.05;
        put(k, x, -d / 2 + 0.7, 0, () => f.barrel(k, "#8d6238", "#7a3044"));
        if (i % 2)
          k.at(x - 0.5, 0.92, -d / 2 + 0.7, 0, () =>
            f.barrel(k, "#7d5a3c", "#7a3044"),
          );
      }
      put(k, s * (w / 2 - 0.45), 0.4, s * (-PI / 2), () =>
        f.shelves(k, 2.2, 2, f.bottle, seed),
      );
      put(k, s * (-w / 2 + 0.9), 0.3, 0, () => f.tank(k, 0.55, 1.5));
      put(k, s * 0.4, 1.1, 0, () => {
        f.round(k, 0.55, 0.9);
        f.bottle(k, 0.1, 0.9, 0, seed);
        f.cup(k, -0.2, 0.9, 0.1);
      });
      put(k, 0, 0, 0, () => f.hanging(k, 3.3, 0.3));
    },
  }),
  workroom: (u) => ({
    posts: [
      [u.s * -1.6, -1.95, 0],
      [u.s * 1.9, -1.95, 0],
    ],
    seats: [
      [u.s * 0.2, 1.6, PI],
      [u.s * -2.4, 1.5, 2.4],
      [u.s * 2.4, 1.7, -2.6],
    ],
    draw(k) {
      const { s, w, d, seed, words } = u;
      const ware = f.wareOf(words);
      put(k, s * -1.7, -0.95, 0, () => f.workbench(k, 2.7, ware, seed));
      put(k, s * 1.8, -0.95, 0, () => f.workbench(k, 2.4, f.tool, seed + 5));
      put(k, s * -1.7, -d / 2 + 0.35, 0, () =>
        f.shelves(k, 2.8, 2.4, ware, seed),
      );
      put(k, s * 1.8, -d / 2 + 0.35, 0, () =>
        f.shelves(k, 2.4, 1.8, f.tool, seed + 3),
      );
      put(k, s * (w / 2 - 0.8), d / 2 - 1.1, 0, () => f.crates(k, seed, 1));
      put(k, s * (-w / 2 + 0.6), 0.5, 0, () => f.standing(k));
      put(k, 0, -0.6, 0, () => f.hanging(k, 3.3, 0.5));
    },
  }),
  ward: (u) => {
    const n = Math.min(4, Math.max(2, Math.floor((u.w - 1.6) / 2.3)));
    return {
      posts: [
        [u.s * 1.2, 0.6, 2.6],
        [u.s * -1.5, 0.6, 2.8],
      ],
      seats: Array.from({ length: n }, (_, i): Stand => {
        const x = (-1 + (i * 2) / (n - 1)) * (u.w / 2 - 1.1);
        return [x + (x > 0 ? -0.95 : 0.95), -u.d / 2 + 2.6, 0.2];
      }),
      draw(k) {
        const { s, w, d, seed } = u;
        beds(
          k,
          u,
          Array.from({ length: n }, (_, i) => -1 + (i * 2) / (n - 1)),
          1,
          "#8fc7c0",
        );
        put(k, s * (w / 2 - 0.45), 0.9, s * (-PI / 2), () =>
          f.shelves(k, 1.8, 2, f.bottle, seed),
        );
        put(k, s * (-w / 2 + 1.3), d / 2 - 1.3, 0, () => f.desk(k, seed));
        put(k, 0, 0, 0, () => f.hanging(k, 3.3, 0.45, "#eaf6ff"));
      },
    };
  },
  linen: (u) => ({
    posts: [[u.s * 0.8, -1.9, 0]],
    seats: [
      [u.s * -1, 1.3, 2.4],
      [u.s * 2.1, 1.5, -2.2],
    ],
    draw(k) {
      const { s, w, d, seed } = u;
      for (const [i, x] of [-0.5, 0.5].entries())
        put(k, s * x * (w / 2), -d / 2 + 0.35, 0, () =>
          f.shelves(k, w * 0.38, 2.4, f.box, seed + i),
        );
      put(k, s * 0.8, -0.9, 0, () => {
        f.table(k, 2.4, 0.9, 0.9, "#e9ded0");
        for (let i = 0; i < 5; i++)
          k.box(
            "plain",
            -0.9 + i * 0.44,
            0.9,
            0,
            0.36,
            0.1 + dice(seed + i) * 0.2,
            0.5,
            some(["#ffffff", "#cfe0ef", "#f3c9c4"], seed + i),
          );
      });
      put(k, s * (-w / 2 + 1.5), 0.2, 0.2, () => f.washing(k, 2, seed));
      put(k, s * (w / 2 - 0.6), d / 2 - 0.8, 0, () =>
        f.barrel(k, "#b98d5c", "#f2f7fb"),
      );
      put(k, 0, 0, 0, () => f.hanging(k, 3.3, 0.3));
    },
  }),
  drying: (u) => ({
    posts: [[u.s * 0.3, -0.3, 0.3]],
    seats: [
      [u.s * -1.3, 1.9, 2.4],
      [u.s * 1.7, 1.9, -2.6],
    ],
    draw(k) {
      const { s, w, d, seed } = u;
      for (const [i, z] of [-d / 2 + 0.7, -1.2, 0.9].entries())
        put(k, i % 2 ? s * 0.5 : s * -0.3, z, 0, () =>
          f.washing(k, w * 0.72, seed + i * 3),
        );
      put(k, s * (w / 2 - 0.6), d / 2 - 0.8, 0, () =>
        f.barrel(k, "#b98d5c", "#f2f7fb"),
      );
      put(k, s * (-w / 2 + 0.7), d / 2 - 0.8, 0, () => f.sack(k, "#f3efe6"));
    },
  }),
  gallery: (u) => ({
    posts: [[u.s * 2.6, 0.2, -1]],
    seats: [
      [u.s * -1.4, 0.2, PI],
      [u.s * 0.9, 0.4, PI],
      [u.s * -0.2, 1.9, PI],
    ],
    draw(k) {
      const { s, w, d, seed } = u;
      f.rug(k, w * 0.7, 1.7, "#7b3340");
      const n = Math.floor((w - 1) / 1.9);
      for (let i = 0; i < n; i++)
        put(k, (i - (n - 1) / 2) * 1.9, -d / 2 + 0.8, 0, () =>
          i % 2 ? f.easel(k, some(COVERS, seed + i)) : f.curio(k, seed + i * 3),
        );
      put(k, 0, d / 2 - 1.1, PI, () => f.bench(k, 2.4));
      for (const x of [-1, 1])
        put(k, s * x * (w / 2 - 0.6), 1.2, 0, () => f.curio(k, seed + x * 11));
      put(k, 0, 0, 0, () => f.hanging(k, 3.2, 0.6));
    },
  }),
  dressing: (u) => ({
    posts: [[u.s * 1.1, -0.6, PI]],
    seats: [
      [u.s * -1.1, 0.9, 1.6],
      [u.s * 2.3, 1.4, -2],
    ],
    draw(k) {
      const { s, w, d, seed } = u;
      f.mat(k, 1.7, some(RUGS, seed));
      put(k, s * (-w / 2 + 1), -d / 2 + 0.4, 0, () => f.wardrobe(k, "#7f5a6a"));
      put(k, s * (-w / 2 + 2.4), -d / 2 + 0.4, 0, () => f.wardrobe(k));
      put(k, s * 1.4, -d / 2 + 0.45, 0, () => {
        f.table(k, 1.9, 0.6, 0.85, "#e9ded0");
        k.box("gold", 0, 1.1, -0.24, 1.4, 1.5, 0.05, GOLD);
        k.box("glass", 0, 1.17, -0.2, 1.26, 1.36, 0.03, "#dff3ff");
        for (let i = 0; i < 4; i++)
          f.bottle(k, -0.6 + i * 0.4, 0.85, 0, seed + i);
      });
      put(k, s * 1.4, -d / 2 + 1.4, 0, () => f.stool(k, "#d9667a"));
      put(k, s * (w / 2 - 1.4), 0.6, 0.2, () => f.washing(k, 1.9, seed + 4));
      put(k, s * (-w / 2 + 0.9), d / 2 - 1, s * 0.8, () =>
        f.armchair(k, "#8d6cc0"),
      );
      put(k, 0, 0, 0, () => f.hanging(k, 3.2, 0.5));
    },
  }),
  green: (u) => ({
    posts: [[u.s * 0.2, -0.75, 0.3]],
    seats: [
      [u.s * -1.6, 1, 2.2],
      [u.s * 1.8, 1, -2.4],
    ],
    draw(k) {
      const { s, w, d, seed } = u;
      put(k, 0, -d / 2 + 0.8, 0, () => f.planter(k, w * 0.8, 1, seed));
      put(k, s * w * 0.24, d / 2 - 1.3, 0, () =>
        f.planter(k, w * 0.32, 0.9, seed + 5),
      );
      put(k, s * w * -0.24, d / 2 - 1.3, 0, () =>
        f.planter(k, w * 0.32, 0.9, seed + 9),
      );
      put(k, s * (w / 2 - 0.6), -0.4, 0, () => f.tank(k, 0.4, 1.3));
      // One vine climbs from floor to floor.
      for (let i = 0; i < 22; i++) {
        const a = i * 0.55;
        k.ball(
          "plain",
          s * (-w / 2 + 0.7) + Math.sin(a) * 0.16,
          0.2 + i * 0.2,
          -0.5 + Math.cos(a) * 0.16,
          0.13,
          some(["#4f9160", "#6bb06a", "#3f7f58"], seed + i),
          6,
        );
      }
      for (const x of [-1.6, 1.6])
        put(k, x, 0, 0, () => f.hanging(k, 3.2, 0.3, "#d8ffb0"));
    },
  }),
  dorm: (u) => {
    const n = Math.min(5, Math.max(2, Math.floor((u.w - 0.8) / 1.95)));
    const at = (i: number) => -1 + (i * 2) / (n - 1);
    return {
      posts: [],
      seats: Array.from({ length: n }, (_, i): Stand => {
        const x = at(i) * (u.w / 2 - 1);
        return [x, -u.d / 2 + 2.95 + (i % 2) * 0.5, 0.2];
      }).concat([[u.s * 1.4, 1.8, 2.8]]),
      draw(k) {
        const { s, w, d, seed } = u;
        for (let i = 0; i < n; i++) {
          const x = at(i) * (w / 2 - 1);
          put(k, x, -d / 2 + 1.2, 0, () => f.bed(k, some(COVERS, seed + i)));
          // Thin walls, so that everybody has a room of their own.
          if (i)
            k.box(
              "plain",
              (x + at(i - 1) * (w / 2 - 1)) / 2,
              0,
              -d / 2 + 1.2,
              0.07,
              1.5,
              2.2,
              "#c9b8a2",
            );
        }
        put(k, s * -1.4, d / 2 - 1.6, 0, () => {
          f.round(k, 0.6);
          f.cup(k, 0.2, 0.82, 0);
        });
        put(k, s * (w / 2 - 0.8), d / 2 - 1, 0, () => f.wardrobe(k));
        put(k, s * (-w / 2 + 0.6), d / 2 - 0.9, 0, () => f.standing(k));
        put(k, 0, 0, 0, () => f.hanging(k, 3.3, 0.4));
      },
    };
  },
  bunks: (u) => {
    const x = u.w / 2 - 1;
    return {
      posts: [],
      seats: [
        [u.s * (-x + 1.2), -u.d / 2 + 2.4, 0.4],
        [u.s * (x - 1.2), -u.d / 2 + 2.4, -0.4],
        [0, 1.7, PI],
      ],
      draw(k) {
        const { s, w, d, seed } = u;
        for (const side of [-1, 1])
          for (const up of [0, 1.35])
            k.at(side * x, up, -d / 2 + 1.2, 0, () =>
              f.bed(
                k,
                some(["#7a4a52", "#4a5a80", "#5a7a4c"], seed + up + side),
              ),
            );
        put(k, 0, -d / 2 + 0.6, 0, () => f.stove(k, 1.3));
        put(k, 0, 0.3, 0, () => {
          f.table(k, 1.8, 0.8);
          f.cup(k, 0.4, 0.85, 0);
          f.cup(k, -0.3, 0.85, 0.1);
        });
        put(k, s * (w / 2 - 0.6), d / 2 - 0.9, 0, () => f.barrel(k));
        put(k, 0, 0, 0, () => f.hanging(k, 3.4, 0.3));
      },
    };
  },
  armoury: (u) => ({
    posts: [[u.s * 0.2, -1.7, 0]],
    seats: [
      [u.s * -1.4, 1.2, 2.2],
      [u.s * 1.6, 1.3, -2.2],
    ],
    draw(k) {
      const { s, w, d, seed } = u;
      for (const x of [-0.5, 0.5])
        put(k, x * w * 0.52, -d / 2 + 0.4, 0, () => f.rack(k));
      put(k, s * 0.2, -0.6, 0, () => f.workbench(k, 2.4, f.tool, seed));
      put(k, s * (w / 2 - 0.8), 0.6, 0, () => f.crates(k, seed, 1));
      put(k, s * (-w / 2 + 0.7), 0.6, 0, () => f.barrel(k));
      put(k, 0, -0.4, 0, () => f.hanging(k, 3.2, 0.4));
    },
  }),
  map: (u) => ({
    posts: [[u.s * 0, -1.6, 0]],
    seats: [
      [u.s * -1.9, 0.3, 1.5],
      [u.s * 1.9, 0.4, -1.5],
      [u.s * 0.4, 1.7, PI],
    ],
    draw(k) {
      const { s, w, d, seed } = u;
      f.table(k, 2.6, 1.5, 0.85);
      k.box("plain", 0, 0.86, 0, 2.2, 0.015, 1.2, "#ead9b4");
      for (let i = 0; i < 7; i++)
        k.lathe(
          "gold",
          (dice(seed + i) - 0.5) * 1.9,
          0.875,
          dice(seed + i * 3) - 0.5,
          [
            [0.05, 0],
            [0, 0.16],
          ],
          6,
          GOLD,
        );
      put(k, s * -1.3, -d / 2 + 0.3, 0, () => f.pin(k, 2.4, seed));
      put(k, s * 1.7, -d / 2 + 0.35, 0, () => f.holes(k, 2, 2.2, seed));
      put(k, s * (w / 2 - 0.8), d / 2 - 1.2, 0, () => f.globe(k, 0.55));
      put(k, s * (-w / 2 + 0.6), d / 2 - 0.9, 0, () => f.standing(k));
      put(k, 0, 0, 0, () => f.hanging(k, 3.1, 0.6));
    },
  }),
  landing: (u) => ({
    posts: [],
    seats: [
      [u.s * -0.9, 0.2, 2.8],
      [u.s * 1.2, 0.6, -2.6],
    ],
    draw(k) {
      const { s, w, d, seed } = u;
      f.mat(k, 1.5, some(RUGS, seed));
      put(k, s * -1.3, -d / 2 + 0.5, 0, () => {
        f.bench(k, 2.6);
        k.box("plain", 0, 0.48, 0, 2.5, 0.1, 0.36, some(COVERS, seed));
      });
      put(k, s * 2.1, 0.1, s * -1.1, () => f.armchair(k, some(PADS, seed)));
      put(k, 0, -0.9, 0, () => {
        f.round(k, 0.5, 0.62, "#e9ded0");
        f.pot(k, 0, 0.62, 0, seed);
        f.cup(k, 0.28, 0.62, 0.1);
      });
      put(k, s * (w / 2 - 0.7), -d / 2 + 0.8, 0, () => f.plant(k, 1.3));
      put(k, s * 1.1, -d / 2 + 0.5, 0, () => f.standing(k));
      put(k, s * (-w / 2 + 0.8), d / 2 - 1.1, 0, () =>
        dice(seed) > 0.5 ? f.barrel(k) : f.curio(k, seed),
      );
    },
  }),
  class: (u) => {
    const xs = [-0.3, 0, 0.3].map((x) => x * u.w);
    return {
      posts: [[u.s * 1.7, -u.d / 2 + 1.3, 0.2]],
      seats: xs.map((x): Stand => [x, 0.85, PI]).concat([[1.3, 2.2, PI]]),
      draw(k) {
        const { s, w, d, seed } = u;
        put(k, 0, -d / 2 + 0.3, 0, () => f.board(k, 3, "#2c4a3f", 4));
        for (const [i, x] of xs.entries())
          put(k, x, -0.1, 0, () => {
            f.table(k, 1.4, 0.65, 0.78);
            f.books(k, 0, 0.78, 0, i + seed);
          });
        put(k, s * (-w / 2 + 1), -d / 2 + 0.35, 0, () =>
          f.shelves(k, 1.5, 2.2, f.books, seed),
        );
        put(k, s * (w / 2 - 0.7), -d / 2 + 1.1, 0, () => f.globe(k));
        put(k, 0, 0, 0, () => f.hanging(k, 3.3, 0.5));
      },
    };
  },
  library: (u) => ({
    posts: [[u.s * 1.5, -1.75, 0]],
    seats: [
      [u.s * -1.5, 1.4, 2.6],
      [u.s * 0.3, 1.6, PI],
      [u.s * 2.5, 1.5, -2.2],
    ],
    draw(k) {
      const { s, w, d, seed } = u;
      f.rug(k, 4.4, 2.4, "#54303c");
      const n = Math.max(2, Math.floor((w - 0.6) / 2.7));
      for (let i = 0; i < n; i++)
        put(k, (i - (n - 1) / 2) * (w / n), -d / 2 + 0.35, 0, () =>
          f.shelves(k, w / n - 0.35, 3.1, f.books, seed + i * 7),
        );
      put(k, s * (-w / 2 + 0.4), 0.2, s * (PI / 2), () =>
        f.shelves(k, 2.2, 2.6, f.books, seed + 40),
      );
      put(k, s * 1.5, -0.7, 0, () => f.desk(k, seed));
      put(k, s * -1.3, -0.5, s * 0.5, () => f.armchair(k, some(PADS, seed)));
      put(k, s * (w / 2 - 0.7), d / 2 - 1.1, 0, () => f.globe(k));
      put(k, 0, 0, 0, () => f.hanging(k, 3.4, 0.5));
    },
  }),
  office: (u) => ({
    posts: [
      [u.s * -1.7, -1.8, 0],
      [u.s * 1.8, -1.8, 0],
    ],
    seats: [
      [u.s * -1.4, 1, PI],
      [u.s * 1.5, 1.1, PI],
      [u.s * 0, 2, PI],
    ],
    draw(k) {
      const { s, w, d, seed } = u;
      f.rug(k, 5, 2.2, "#3f4f6e");
      for (const x of [-1.7, 1.8])
        put(k, s * x, -0.75, 0, () => f.desk(k, seed + x));
      put(k, s * -1.6, -d / 2 + 0.35, 0, () => f.holes(k, 2.8, 2.4, seed));
      put(k, s * 1.8, -d / 2 + 0.35, 0, () =>
        f.shelves(k, 2.4, 2.4, f.books, seed),
      );
      put(k, s * (w / 2 - 0.6), d / 2 - 0.9, 0, () => f.plant(k, 1.2));
      put(k, s * (-w / 2 + 0.6), 0.9, 0, () => f.standing(k));
      put(k, 0, 0, 0, () => f.hanging(k, 3.3, 0.45));
    },
  }),
  tanks: (u) => ({
    posts: [[u.s * 0, 0.3, 0.3]],
    seats: [
      [u.s * 1.6, 1.4, -2.4],
      [u.s * -1.6, 1.5, 2.4],
    ],
    draw(k) {
      const { s, w, d, seed } = u;
      for (const x of [-0.31, 0, 0.31])
        put(k, x * w, -d / 2 + 1.2, 0, () =>
          f.tank(k, 0.72, 1.9 + dice(seed + x) * 0.4),
        );
      f.pipe(
        k,
        [
          [-w * 0.31, 1.1, -d / 2 + 2],
          [0, 1.1, -d / 2 + 2],
          [w * 0.31, 1.1, -d / 2 + 2],
        ],
        0.09,
      );
      put(k, s * (w / 2 - 0.7), 0.7, 0, () =>
        f.barrel(k, "#8d6238", "#7fc4e0"),
      );
      put(k, s * (-w / 2 + 0.6), 0.8, 0, () => f.standing(k));
    },
  }),
  music: (u) => ({
    posts: [[u.s * 0.4, 0.3, PI]],
    seats: [
      [u.s * -1.6, 1.1, 2.4],
      [u.s * 1.9, 1.3, -2.4],
      [u.s * 0.2, 2.1, PI],
    ],
    draw(k) {
      const { s, w, d, seed } = u;
      f.mat(k, 1.9, some(RUGS, seed));
      put(k, s * -1.1, -d / 2 + 0.5, 0, () => f.music(k));
      put(k, s * 1.6, -d / 2 + 0.35, 0, () =>
        f.shelves(k, 2, 2.2, f.books, seed),
      );
      for (const [i, x] of [-0.36, 0.36].entries())
        put(k, x * w, -0.6, 0, () => {
          k.drum("plain", 0, 0.1, 0, 0.4, 0.6, 16, some(COVERS, seed + i));
          k.drum("plain", 0, 0.7, 0, 0.41, 0.03, 16, "#f5ecd8");
          k.hoop("gold", 0, 0.7, 0, 0.41, 0.03, GOLD, false, 20);
        });
      put(k, s * (w / 2 - 0.6), d / 2 - 0.9, 0, () => f.standing(k));
      put(k, 0, 0, 0, () => f.hanging(k, 3.3, 0.55));
    },
  }),
  lookout: (u) => ({
    posts: [[u.s * 1, -1, 0.4]],
    seats: [
      [u.s * -1.7, 0.7, 1.4],
      [u.s * 1.5, 1.6, -2.4],
      [u.s * -0.4, 1.9, 2.9],
    ],
    draw(k) {
      const { s, w, d } = u;
      f.mat(k, 2, "#3f5a86");
      put(k, 0, 0.1, s * 0.5, () => f.telescope(k, 0.7));
      for (const x of [-0.27, 0.27])
        put(k, x * w, -d / 2 + 0.5, 0, () => f.bench(k, 1.9));
      put(k, s * (w / 2 - 0.7), 0.2, 0, () => f.globe(k, 0.4));
      put(k, s * (-w / 2 + 0.7), d / 2 - 1, 0, () => f.standing(k));
    },
  }),
};

const put = (k: Kit, x: number, z: number, face: number, draw: Draw) =>
  k.at(x, 0, z, face, draw);
/** Beds with their heads to the back wall, from -1 on the left to 1 on the right. */
function beds(
  k: Kit,
  { s, w, d, seed }: Upper,
  at: number[],
  size = 1,
  cover = "",
) {
  for (const [i, x] of at.entries())
    k.at(
      s * x * (w / 2 - 1.1),
      0,
      -d / 2 + 1.2,
      0,
      () => (size < 1 ? f.cot : f.bed)(k, cover || some(COVERS, seed + i)),
      size,
    );
}
/** Shelves on three sides, and whatever came in last. */
function store(u: Upper, [near, far]: [f.Ware, f.Ware]): Furnished {
  return {
    posts: [[u.s * 0.7, -1.5, 0.2]],
    seats: [
      [u.s * -0.9, 1, 1.6],
      [u.s * 1.8, 1.4, -2.4],
    ],
    draw(k) {
      const { s, w, d, seed } = u;
      const n = Math.max(2, Math.floor((w - 0.8) / 2.8));
      for (let i = 0; i < n; i++)
        put(k, (i - (n - 1) / 2) * (w / n), -d / 2 + 0.35, 0, () =>
          f.shelves(k, w / n - 0.35, 2.5, i % 2 ? far : near, seed + i * 5),
        );
      put(k, s * (w / 2 - 0.4), 0.1, s * (-PI / 2), () =>
        f.shelves(k, 2.2, 1.9, near, seed + 30),
      );
      put(k, s * (-w / 2 + 1.1), -0.2, 0, () => f.crates(k, seed, 2));
      put(k, s * (-w / 2 + 0.7), d / 2 - 0.9, 0, () => f.barrel(k));
      put(k, s * (-w / 2 + 1.5), d / 2 - 0.9, 0, () => f.sack(k));
      put(k, s * (w / 2 - 1), d / 2 - 1.1, 0, () => f.crates(k, seed + 3, 1));
      put(k, 0, 0, 0, () => f.hanging(k, 3.3, 0.3));
    },
  };
}
