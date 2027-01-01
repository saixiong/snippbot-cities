/**
 * The inside of every building and place: all its floors within its own walls, joined by stairs, furnished
 * for what is done there, with everybody the city's books tie to it on the floor where they belong.
 * Who that is comes from the city; the furniture is from the trade and the name of the house, so a
 * house always looks the same. What is over the room a trade is known for is in `upstairs.ts`.
 */
import * as THREE from "three";
import { GOLD, PALE, shade } from "./city";
import {
  FLOOR_NAMES,
  floorName,
  floorsOf,
  LIVED,
  mainName,
  PLACE_FLOORS,
  WORKED,
  type FloorKind,
} from "./floors";
import * as f from "./furniture";
import { some } from "./furniture";
import { Kit, type Thing } from "./kit";
import { fit, Grid, gridOf, space, type Spot } from "./layout";
import type { Level } from "./levels";
import { dice } from "./plan";
import { BUILDING } from "./register";
import { areaOf, clip, depth, type P2 } from "./shape";
import type { Stuffs } from "./stuff";
import type { SkyInside, SkyTied } from "./types";
import { UPSTAIRS } from "./upstairs";
import {
  extrasOf,
  fairiesOf,
  fillOf,
  nestSpot,
  shelfSpot,
  sleptIn,
  standSpot,
  wallOf,
} from "./rooms/extras";
import { groupFor, groupsFor, MOST_EMPTY } from "./rooms/fill";
import { emptiest } from "./rooms/space";
import { folkOf, houseFolk, type Folk, type Tied } from "./rooms/folk";
import { LIES, RESTS } from "./rooms/uses";

/** Where somebody stands: right, out, which way they look, and how high the floor is there. */
export type Stand = [x: number, z: number, face: number, up?: number];
interface Plan {
  w: number;
  d: number;
  /** how high the walls are */
  h?: number;
  /** a round room has many walls */
  round?: boolean;
  wall?: string;
  floor?: "planks" | "tiles" | "grass" | "stone";
  floors?: [string, string];
  /** behind counters and at work, the first for whoever keeps it */
  posts: Stand[];
  /** for guests, lodgers and the family */
  seats: Stand[];
  draw(k: Kit): void;
}
interface About {
  seed: number;
  /** its kind, its goods and its name, for what it sells */
  words: string;
  kind: string;
  q: (n: number) => number;
  /** 1 or -1: which way round the room is */
  s: number;
  many: number;
}
const TAU = Math.PI * 2;
const put = (k: Kit, x: number, z: number, face: number, draw: () => void) =>
  k.at(x, 0, z, face, draw);

// ── one kind of room for every trade ─────────────────────────────────
const ROOMS: Record<string, (a: About) => Plan> = {
  meal({ s, q, words, seed }) {
    const ware = f.wareOf(words);
    const cloth = some(["#b5544f", "#4f7fae", "#5a9a78", "#c08a3c"], seed);
    const tables: [number, number][] = [
      [s * -3.3, 1.6],
      [s * -0.4, 2.4],
      [s * 2.9, 1.7],
    ];
    return {
      ...{ w: 11, d: 8.6 },
      posts: [
        [s * 1.4, -2.75, 0],
        [s * -2.9, -2.45, Math.PI],
        [s * -0.2, -2.75, 0],
        [s * 4.5, -0.9, s * -1.2],
      ],
      seats: tables.flatMap(([x, z]): Stand[] => [
        [x - 1.15, z + 0.25, 1.4],
        [x + 1.15, z - 0.1, -1.5],
      ]),
      draw(k) {
        put(k, s * 0.7, -1.75, 0, () =>
          f.counter(k, 3.6, some([f.WOOD, "#6d7f94", "#7f5a6a"], seed), ware),
        );
        put(k, s * 0.9, -3.95, 0, () => f.shelves(k, 3.4, 2.3, ware, seed));
        put(k, s * -2.9, -3.65, 0, () => f.stove(k, 1.9));
        put(k, s * -4.7, -3.5, 0, () => f.barrel(k, "#8d6238", "#7a3044"));
        put(k, s * 4.3, -3.4, 0, () =>
          q(3) > 0.5 ? f.hearth(k) : f.crates(k, seed, 2),
        );
        tables.forEach(([x, z], i) =>
          put(k, x, z, 0, () => {
            f.mat(k, 1.5, cloth);
            f.round(k, 0.62, 0.82, i % 2 ? "#e9ded0" : f.WOOD);
            f.cup(k, 0.25, 0.82, 0.1);
            f.cup(k, -0.25, 0.82, -0.1, "#cfe0ef");
            ware(k, 0, 0.82, 0.28, seed + i);
            for (const x2 of [-0.95, 0.95])
              put(k, x2, -0.35, 0, () => f.stool(k, cloth));
          }),
        );
        for (const [x, z] of tables)
          k.at(x, 0, z, 0, () => f.hanging(k, 3.3, 0.32));
      },
    };
  },
  ware({ s, q, words, seed }) {
    const ware = f.wareOf(words);
    return {
      ...{ w: 10.4, d: 8 },
      posts: [
        [s * 2.6, -1.45, 0],
        [s * -3.3, 1.1, s * -1.57],
        [s * 0.9, -2.2, 0.3],
        [s * -1.3, -1.9, 0.2],
      ],
      seats: [
        [s * 1.2, 1.3, Math.PI],
        [s * 3.6, 1.7, -2.6],
        [s * -0.9, 2.6, 2.4],
        [s * 2.4, 2.9, Math.PI],
      ],
      draw(k) {
        f.rug(
          k,
          3.8,
          2.6,
          some(["#7b3f56", "#3f6486", "#5a7a4c", "#8a6b2f"], seed),
        );
        put(k, s * 2.7, -0.4, 0, () =>
          f.counter(k, 3, some([f.WOOD, "#54677f", "#77524a"], seed * 3), ware),
        );
        put(k, s * 2.7, -3.6, 0, () => f.shelves(k, 3.6, 2.6, ware, seed));
        put(k, s * -1.4, -3.6, 0, () =>
          f.shelves(k, 3.6, q(5) > 0.5 ? 2.6 : 1.9, ware, seed + 9),
        );
        put(k, s * -4.55, 1.1, s * 1.57, () => f.workbench(k, 3, ware, seed));
        put(k, s * -4.3, -3.1, 0, () =>
          q(6) > 0.5 ? f.wardrobe(k) : f.crates(k, seed, 2),
        );
        put(k, s * 4.5, 2.9, 0, () => f.plant(k, 1.1));
        put(k, s * -1.5, 1.2, 0.3, () => {
          f.round(k, 0.55, 0.9, "#e9ded0");
          for (let i = 0; i < 4; i++)
            ware(
              k,
              Math.sin(i * 1.57) * 0.33,
              0.9,
              Math.cos(i * 1.57) * 0.33,
              seed + i,
            );
        });
        put(k, s * -4.5, 3.2, 0, () => f.standing(k));
        k.at(0, 0, 0, 0, () => f.hanging(k, 3.3, 0.55));
      },
    };
  },
  care({ s, q, kind, seed }) {
    if (/laundry/i.test(kind))
      return {
        ...{ w: 11, d: 8.4, floor: "tiles" },
        posts: [
          [s * -2.8, -0.9, Math.PI],
          [s * 0.2, -0.9, Math.PI],
          [s * 3.6, 0.9, -0.5],
          [s * -4.2, 1.6, 1],
        ],
        seats: [
          [s * 1.6, 3.2, Math.PI],
          [s * 0, 3.3, 2.8],
          [s * 3.9, 2.9, -2.6],
        ],
        draw(k) {
          for (const [i, x] of [-2.8, 0.2].entries())
            put(k, s * x, -2.5, 0, () =>
              f.tub(k, 0.95, i ? "#bfe3f0" : "#7fc4e0", "#b98d5c"),
            );
          put(k, s * 3.4, -3.4, 0, () => f.stove(k, 2));
          put(k, s * -1.8, 1, 0, () => f.washing(k, 3.6, seed));
          put(k, s * 1.8, 1.7, 0, () => f.washing(k, 2.6, seed + 5));
          put(k, s * -4.6, -3.2, 0, () => f.shelves(k, 1.2, 2, f.box, seed));
          put(k, s * 4.4, -0.8, 0, () => f.barrel(k, "#b98d5c", "#f2f7fb"));
        },
      };
    if (/barber|hair/i.test(kind))
      return {
        ...{ w: 10, d: 7.8, floor: "tiles" },
        posts: [
          [s * -1.6, -1.1, 2.6],
          [s * 1.7, -1.1, 2.6],
          [s * 3.9, 0.6, -1.57],
        ],
        seats: [
          [s * -2.9, 2.5, Math.PI],
          [s * -1.5, 2.5, Math.PI],
          [s * 0.1, 2.6, Math.PI],
          [s * 3.6, 2.5, -2.4],
        ],
        draw(k) {
          for (const x of [-2.6, 0.6]) {
            put(k, s * x, -1.4, Math.PI, () => f.armchair(k, "#a33a45"));
            put(k, s * x, -3.45, 0, () => {
              f.table(k, 2, 0.6, 0.9);
              for (let i = 0; i < 4; i++)
                f.bottle(k, -0.7 + i * 0.45, 0.9, 0, seed + i);
              k.box("gold", 0, 1.35, -0.27, 1.4, 1.5, 0.05, GOLD);
              k.box("glass", 0, 1.42, -0.23, 1.26, 1.36, 0.03, "#dff3ff");
            });
          }
          put(k, s * -1.4, 3.1, Math.PI, () => f.bench(k, 3.8));
          put(k, s * 4.3, -0.8, s * -1.57, () =>
            f.shelves(k, 2, 2, f.bottle, seed),
          );
          put(k, s * -4.4, -3, 0, () => f.plant(k, 1.2));
        },
      };
    if (/surgery|hospital|midwife|foot care|massage/i.test(kind))
      return {
        ...{ w: 11, d: 8.4, floor: "tiles", wall: "#dfe8ea" },
        posts: [
          [s * -0.8, -1.9, 0.6],
          [s * 3.1, 0.2, -0.8],
          [s * -3.9, -1.8, 0.8],
        ],
        seats: [
          [s * -2.4, 1.2, 1.2],
          [s * 0.6, 1.4, -1],
          [s * 3.6, 2.8, -2.6],
          [s * 1.8, 3, Math.PI],
        ],
        draw(k) {
          for (const x of [-3.7, -0.9]) {
            put(k, s * x, 1.1, 0, () => f.bed(k, "#8fc7c0"));
            put(k, s * x + 1.1, 0.2, 0, () => f.stool(k, "#f3efe6"));
          }
          put(k, s * 3.2, -1.2, 0, () => f.desk(k, seed));
          put(k, s * -2.6, -3.7, 0, () =>
            f.shelves(k, 3.4, 2.3, f.bottle, seed),
          );
          put(k, s * 1.4, -3.3, 0, () => f.tub(k, 0.6, "#bfe3f0"));
          put(k, s * 4.4, -3.4, 0, () => f.wardrobe(k, "#cfd8dc"));
          put(k, s * 4.6, 3.1, 0, () => f.plant(k, 1.1));
        },
      };
    const col = /mud/i.test(kind)
      ? "#7a573a"
      : some(["#3fa9c8", "#4fc7b4", "#7fc4e0"], seed);
    return {
      ...{ w: 11.4, d: 8.8, floor: "tiles", wall: "#cfe3e8" },
      posts: [
        [s * 4, -2.6, -0.5],
        [s * 2.2, 2.9, -2.6],
        [s * -4.6, 3, 1.2],
      ],
      // In the water, up to the middle.
      seats: [
        [s * -2.4, -1, 0.6, -0.25],
        [s * -1, 0.2, -1.2, -0.25],
        [s * 2.9, 0.6, -0.6, -0.25],
        [s * -3.4, 0.5, 1.4, -0.25],
        [s * 0.4, 3.2, Math.PI],
      ],
      draw(k) {
        put(k, s * -2.1, -0.4, 0, () => f.tub(k, 2.1, col));
        put(k, s * 2.9, 0.5, 0, () => f.tub(k, 1.05, col));
        put(k, s * 3.9, -3.5, 0, () => f.stove(k, 1.8));
        put(k, s * -4.6, -3.6, 0, () => f.shelves(k, 1.7, 2.1, f.box, seed));
        put(k, s * 0.7, -3.7, 0, () => f.tank(k, 0.6, 1.9));
        k.at(0, 0, 0, 0, () =>
          f.pipe(
            k,
            [
              [s * 0.7, 1.4, -3],
              [s * 0.7, 1.4, -1.9],
              [s * -0.4, 1.4, -1.4],
              [s * -0.6, 0.9, -1.2],
            ],
            0.09,
          ),
        );
        put(k, s * 4.8, 3, 0, () => f.plant(k, 1.3));
        put(k, s * -1.6, 3.5, Math.PI, () => f.bench(k, 2.4));
        if (q(3) > 0.4) put(k, s * -5, 1, 0, () => f.standing(k));
      },
    };
  },
  fun({ s, q, kind, words, seed }) {
    if (/observatory/i.test(kind)) return observatory();
    if (/museum|curiosity|peep/i.test(kind))
      return {
        ...{ w: 11.4, d: 8.8, floor: "tiles" },
        posts: [
          [s * 4.3, 2.3, -2.2],
          [s * -4.6, -0.6, 1.2],
          [s * 0.9, -2.1, 0],
        ],
        seats: [
          [s * -1.3, 1.9, Math.PI],
          [s * 1.6, 2.6, 2.6],
          [s * 3, -0.5, -2],
        ],
        draw(k) {
          f.rug(k, 9, 2.2, "#7b3340");
          for (let i = 0; i < 4; i++)
            put(k, -3.9 + i * 2.6, -3.1, 0, () => f.curio(k, seed + i * 3));
          for (let i = 0; i < 3; i++)
            put(k, -3 + i * 3, 0.9, 0, () => f.curio(k, seed + 20 + i * 5));
          put(k, s * 4.6, 1.3, 0, () => f.globe(k));
          put(k, s * -4.8, 3.2, 0, () => f.standing(k));
        },
      };
    if (/studio|fortune/i.test(kind))
      return {
        ...{ w: 10, d: 8 },
        posts: [
          [s * -1.2, 0.8, Math.PI],
          [s * 2.9, 0.1, -1],
        ],
        seats: [
          [s * -0.4, -2, 0],
          [s * 2.2, 2.5, 3],
          [s * -3, 2.7, 2.4],
        ],
        draw(k) {
          f.mat(k, 2.4, some(["#56457c", "#7b3f56", "#3f6486"], seed));
          if (/fortune/i.test(kind)) {
            f.round(k, 0.8, 0.8, "#4a3370");
            f.ball(k, 0, 0.8, 0, seed);
            k.ball("glow", 0, 1.1, 0, 0.24, "#b9a5ff", 16);
          } else {
            put(k, s * -1.2, -0.4, 0, () => f.easel(k, "#e9a07a"));
            put(k, s * 2.6, -1.6, -0.5, () => f.easel(k));
            put(k, s * -0.4, -2.6, 0, () => f.armchair(k, "#4a6d6a"));
          }
          put(k, s * -3.6, -3.4, 0, () => f.shelves(k, 2, 2.1, f.pot, seed));
          put(k, s * 3.9, -3.3, 0, () => f.wardrobe(k));
          put(k, s * 4.2, 2.6, 0, () => f.plant(k, 1.2));
          put(k, s * -4.2, 1.6, 0, () => f.standing(k));
        },
      };
    if (/garden|topiary|conservatory/i.test(kind) && !/tower/i.test(kind))
      return ROOMS.grow({ s, q, kind, words, seed, many: 0 });
    if (/games|betting|club|meeting/i.test(kind))
      return {
        ...{ w: 11, d: 8.4 },
        posts: [
          [s * 3.4, -2.5, 0],
          [s * -4.4, 0.4, 1.4],
          [s * 0.2, -2.3, 0.3],
        ],
        seats: [
          [s * -3.1, 2.1, Math.PI],
          [s * -0.9, 0.3, -1.57],
          [s * 1.2, 2.2, 1.3],
          [s * 4, 1.6, -1.4],
        ],
        draw(k) {
          put(k, s * 3.4, -1.5, 0, () => f.counter(k, 3, f.WOOD, f.bottle));
          put(k, s * 3.4, -3.8, 0, () => f.shelves(k, 3, 2.2, f.bottle, seed));
          put(k, s * -2.6, 0.7, 0.2, () => {
            f.table(k, 2.4, 1.3, 0.85, "#3f7d55");
            for (let i = 0; i < 6; i++)
              f.cup(
                k,
                -0.9 + i * 0.36,
                0.86,
                (i % 3) * 0.28 - 0.28,
                i % 2 ? "#d9566f" : "#f6f1e6",
              );
          });
          for (const x of [-3.6, -1.6])
            put(k, s * x, -0.7, 0, () => f.stool(k));
          put(k, s * 2.7, 1.9, 0, () => {
            f.round(k, 0.7);
            f.cup(k, 0.2, 0.82, 0);
            f.cup(k, -0.2, 0.82, 0.1);
          });
          put(k, s * -3, -3.7, 0, () => f.hearth(k));
          put(k, s * -4.7, -2.4, s * 1, () => f.armchair(k));
          put(k, 0, 0, 0, () => f.hanging(k, 3.3, 0.7));
        },
      };
    if (/viewing|folly|garden tower|prayer/i.test(kind))
      return {
        ...{ w: 9, d: 9, round: true, floor: "stone" },
        posts: [
          [s * -1.9, -1.6, 0.6],
          [s * 2.4, -1, -0.8],
        ],
        seats: [
          [s * 0.6, 1.9, 2.6],
          [s * -1.6, 1.9, 2.2],
          [s * 2.3, 1.4, -2],
        ],
        draw(k) {
          f.mat(k, 2, "#3f5a86");
          if (/prayer/i.test(kind)) {
            for (let i = 0; i < 9; i++)
              f.lamp(
                k,
                Math.sin(i * 0.7) * 1.2,
                0.03,
                Math.cos(i * 0.7) * 1.2,
                i,
              );
            put(k, 0, -3, 0, () => f.beacon(k, 0.5));
          } else put(k, 0, -0.7, 0.4, () => f.telescope(k, 0.8));
          for (const a of [1.2, 2.2, 4, 5])
            k.at(Math.sin(a) * 3.3, 0, Math.cos(a) * 3.3, a + Math.PI, () =>
              f.bench(k, 1.7),
            );
        },
      };
    if (/stables/i.test(kind))
      return {
        ...{ w: 11, d: 8, floor: "planks", floors: ["#8a6f49", "#7d633f"] },
        posts: [
          [s * -0.6, -0.4, 0.6],
          [s * 3.8, 0.9, -1],
        ],
        seats: [
          [s * 1.2, 2.2, Math.PI],
          [s * -2.4, 2.4, 2.4],
          [s * 3, 2.7, -2.6],
        ],
        draw(k) {
          for (let i = 0; i < 3; i++) {
            const x = -3.6 + i * 2.6;
            k.box("plain", x - 1.2, 0, -2.6, 0.12, 1.4, 2.6, f.WOOD);
            put(k, x, -2.2, 0, () =>
              pony(k, some(["#8a5f3f", "#d8cbb0", "#4c3527"], seed + i)),
            );
          }
          k.box("plain", 4.2, 0, -2.6, 0.12, 1.4, 2.6, f.WOOD);
          put(k, s * 4.4, 2.6, 0, () => f.crates(k, seed, 1));
          put(k, s * -4.6, 2.2, 0, () => f.barrel(k, "#8d6238", "#7fc4e0"));
          for (let i = 0; i < 3; i++)
            put(k, s * (-4.3 + i * 0.6), 0.3, 0, () => f.sack(k));
        },
      };
    return {
      ...{ w: 11.4, d: 9.4 },
      posts: [
        [s * -0.7, -2.8, 0.1, 0.55],
        [s * 1.3, -2.6, -0.3, 0.55],
        [s * -2.4, -2.7, 0.5, 0.55],
        [s * 4.8, 0, -1.4],
      ],
      seats: [
        [-1.6, 1.5, Math.PI],
        [0.2, 1.5, Math.PI],
        [1.9, 1.5, Math.PI],
        [-0.8, 3.1, Math.PI],
        [1, 3.1, Math.PI],
      ],
      draw(k) {
        put(k, 0, -3.2, 0, () =>
          f.stage(
            k,
            7.4,
            2.6,
            some(["#9b2f44", "#2f4f8a", "#4a6d3c", "#6a3f86"], seed),
          ),
        );
        for (const z of [1.1, 2.7])
          put(k, 0, z, Math.PI, () => f.bench(k, 5.6));
        k.at(s * 2.7, 0.55, -3.3, s * -0.5, () =>
          /music|band|sing|rehears/i.test(kind) ? f.music(k) : f.standing(k),
        );
        put(k, s * 4.9, -1.4, 0, () => f.standing(k));
        put(k, s * -4.9, 3.6, 0, () => f.plant(k, 1.2));
        if (q(4) > 0.5)
          put(k, s * -4.8, 0, s * 1.57, () => f.counter(k, 2, f.WOOD, f.box));
      },
    };
  },
  grow({ s, seed }) {
    return {
      ...{
        w: 11.6,
        d: 9,
        floor: "stone",
        floors: ["#8b8a72", "#7c7f66"],
        wall: "#bcd6c2",
      },
      posts: [
        [s * -4.6, 0.4, 1.4],
        [s * 0, -2.1, 0.3],
        [s * 0, 1.2, 2.6],
        [s * 4.6, -0.6, -1.4],
        [s * 2.4, 3.6, 2.8],
      ],
      seats: [
        [s * -2.4, 3.6, 2.6],
        [s * 0.2, 3.7, 3],
        [s * 4.6, 2.2, -2],
        [s * -4.6, 1.7, 2],
      ],
      draw(k) {
        for (const [i, [x, z]] of [
          [-2.4, -0.6],
          [2.4, -0.6],
          [-2.4, 2],
          [2.4, 2],
        ].entries())
          put(k, x, z, 0, () => f.planter(k, 3.2, 1.3, seed + i * 9));
        put(k, 0, -3.8, 0, () => f.planter(k, 8.4, 0.9, seed + 50));
        put(k, s * -5, -3.4, 0, () => f.barrel(k, "#8d6238", "#7fc4e0"));
        put(k, s * 5, -3.2, 0, () => f.sack(k));
        put(k, s * 5, -2.4, 0, () => f.sack(k, "#cbb88f"));
        for (let i = 0; i < 4; i++)
          k.at(-3.6 + i * 2.4, 2.9, -0.6, 0, () => {
            f.lamp(k, 0, 0, 0, i);
          });
        put(k, s * -5, 3.4, 0, () => f.plant(k, 1.6));
      },
    };
  },
  make({ s, q, kind, words, seed }) {
    const hot = /forge|foundry|kiln/i.test(kind);
    return {
      ...{
        w: 11.6,
        d: 8.8,
        floor: "stone",
        wall: some(["#9a8f8a", "#8c95a3", "#a08d7c"], seed),
      },
      posts: [
        [s * -2.4, -1.4, 2.7],
        [s * 2.1, 0.5, Math.PI],
        [s * -0.4, 1.8, 2.4],
        [s * 4.4, 1.5, -1.6],
        [s * -4.5, 1.7, 1],
      ],
      seats: [
        [s * 1.3, 3.4, Math.PI],
        [s * -2.5, 3.4, 2.7],
        [s * 3.6, 3.4, -2.6],
      ],
      draw(k) {
        put(k, s * -3.7, -3.2, 0, () =>
          hot ? f.forge(k) : f.bigwheel(k, 1.3),
        );
        put(k, s * -1.2, -0.5, 0.4, () => f.anvil(k));
        put(k, s * 2.1, -0.6, 0, () => f.workbench(k, 3.4, f.wheel, seed));
        put(k, s * 1, -3.9, 0, () =>
          f.shelves(
            k,
            3.2,
            2.2,
            /timber|ladder/i.test(words) ? f.box : f.tool,
            seed,
          ),
        );
        put(k, s * 4.4, -3.3, 0, () => f.bigwheel(k, 0.95, "#c0744a"));
        put(k, s * 4.9, 3.2, 0, () => f.crates(k, seed, 1));
        put(k, s * -5, 0, 0, () => f.barrel(k, "#8d6238", "#26364a"));
        if (/rope/i.test(kind))
          for (let i = 0; i < 4; i++)
            k.hoop(
              "plain",
              s * (-3 + i * 0.2),
              0.12 + i * 0.16,
              1.4,
              0.6 - i * 0.05,
              0.09,
              "#c9b28a",
              false,
              20,
            );
        if (/timber/i.test(kind))
          for (let i = 0; i < 6; i++)
            k.beam(
              "plain",
              [s * -4.6, 0.2 + (i % 3) * 0.32, 2 + (i % 2) * 0.4],
              [s * -2, 0.2 + (i % 3) * 0.32, 2 + (i % 2) * 0.4],
              0.16,
              "#a97b4e",
              9,
            );
        if (/leg/i.test(kind))
          for (let i = 0; i < 3; i++)
            k.tube(
              "gold",
              [
                [s * (-4.4 + i * 0.8), 0, 2.2],
                [s * (-4.2 + i * 0.8), 1.3, 2.6],
                [s * (-4.4 + i * 0.8), 2.5, 2.2],
              ],
              0.1,
              GOLD,
              8,
            );
        if (q(5) > 0.3)
          put(k, 0, 0, 0, () => f.hanging(k, 3.4, 0.5, "#ffb866"));
      },
    };
  },
  mill({ s, seed }) {
    return {
      ...{ w: 9.6, d: 9.6, round: true, floor: "planks" },
      posts: [
        [s * -1.9, 0.9, 1.9],
        [s * 2, -0.6, -1.4],
        [s * 0.6, 2, Math.PI],
      ],
      seats: [
        [s * -1.4, 3, 2.7],
        [s * 1.9, 2.8, -2.6],
      ],
      draw(k) {
        f.millstone(k);
        for (let i = 0; i < 7; i++) {
          const a = 2.4 + i * 0.42;
          k.at(Math.sin(a) * 3.7, 0, Math.cos(a) * 3.7, a, () =>
            f.sack(k, some(["#d8c7a2", "#e6dcc2", "#cbb88f"], seed + i)),
          );
        }
        put(k, s * -3.2, 1.8, s * 1.9, () => f.workbench(k, 1.8, f.box, seed));
        put(k, s * 3.4, 1.8, 0, () => f.barrel(k));
      },
    };
  },
  fix({ s, words, seed }) {
    const ware = f.wareOf(words);
    return {
      ...{ w: 10, d: 7.8 },
      posts: [
        [s * -2.3, -1.3, 2.9],
        [s * 2.6, -1.6, 0],
        [s * -0.2, -0.2, 2],
        [s * -4, 1.6, 1.2],
      ],
      seats: [
        [s * 2.1, 1.7, Math.PI],
        [s * 3.8, 1.6, -2.8],
        [s * 0.4, 2.7, 2.9],
      ],
      draw(k) {
        put(k, s * -2.3, -2.6, 0, () => f.workbench(k, 3.8, f.tool, seed));
        put(k, s * 2.7, -0.5, 0, () => f.counter(k, 2.8, "#7f6a4c", ware));
        put(k, s * 2.7, -3.5, 0, () => f.shelves(k, 3.2, 2.4, ware, seed));
        put(k, s * -0.8, 1, 0.4, () => f.anvil(k));
        put(k, s * -4.3, 2.9, 0, () => f.crates(k, seed, 1));
        put(k, s * -4.3, -0.3, 0, () => f.barrel(k, "#8d6238", "#7fc4e0"));
        put(k, s * 4.4, 2.9, 0, () => f.standing(k));
        k.at(s * -2.3, 0, -0.9, 0, () => f.hanging(k, 3.2, 0.35));
      },
    };
  },
  store({ s, q, seed, words, kind }) {
    const cold = /ice/i.test(kind);
    return {
      ...{
        w: 11.4,
        d: 8.8,
        floor: "stone",
        wall: cold ? "#cfe3ef" : undefined,
      },
      posts: [
        [s * 3.4, 0.2, 0],
        [s * -0.2, 0.4, 0.8],
        [s * -4.4, 1.9, 1.2],
        [s * 1.4, -0.6, 0.4],
      ],
      seats: [
        [s * 2.6, 2.9, Math.PI],
        [s * 0.2, 3.2, 2.8],
        [s * 4.4, 2.8, -2.6],
      ],
      draw(k) {
        put(k, s * -3.6, -3.4, 0, () => f.crates(k, seed, 3));
        put(k, s * -3.8, -1.7, 0, () => f.crates(k, seed + 7, 2));
        put(k, s * 0.4, -3.4, 0, () => f.crates(k, seed + 3, 3));
        put(k, s * 4, -3.9, 0, () =>
          f.shelves(k, 2.8, 2.6, f.wareOf(words), seed),
        );
        for (let i = 0; i < 4; i++)
          put(k, s * (-4.7 + i * 0.95), 0.6 - (i % 2) * 0.3, 0, () =>
            f.barrel(k, "#8d6238", /wine/i.test(kind) ? "#7a3044" : undefined),
          );
        put(k, s * 3.5, 1.3, 0, () => f.desk(k, seed));
        if (cold)
          for (let i = 0; i < 5; i++)
            k.box(
              "glass",
              s * (0.4 + (i % 3) * 0.8),
              Math.floor(i / 3) * 0.6,
              -1.4,
              0.72,
              0.58,
              0.72,
              "#bfe6ff",
            );
        if (/armoury/i.test(kind)) put(k, s * -1, 1.9, 0, () => f.rack(k));
        if (q(3) > 0.5) put(k, s * -4.8, 3.4, 0, () => f.sack(k));
      },
    };
  },
  catch({ s, seed }) {
    return {
      ...{ w: 10, d: 7.8 },
      posts: [
        [s * 2.4, -1.5, 0],
        [s * -2.2, 1.6, 2.4],
        [s * -3.8, -0.6, 1],
      ],
      seats: [
        [s * 2, 1.6, Math.PI],
        [s * 3.7, 1.5, -2.7],
        [s * 0.2, 2.7, 3],
      ],
      draw(k) {
        const odd: f.Ware = (kk, x, y, z, n) =>
          some([f.box, f.pot, f.ball, f.books, f.wheel, f.lamp], n * 5)(
            kk,
            x,
            y,
            z,
            n,
          );
        put(k, s * 2.5, -0.5, 0, () => f.counter(k, 3, f.WOOD, odd));
        put(k, s * 2.5, -3.5, 0, () => f.shelves(k, 4, 2.7, odd, seed));
        put(k, s * -1.9, -3.5, 0, () => f.shelves(k, 3.6, 2.7, odd, seed + 8));
        put(k, s * -2, -0.2, 0.5, () => f.telescope(k, 0.6));
        put(k, s * -4.3, 2.6, 0, () => f.crates(k, seed, 1));
        // A net on a long pole, for what falls off the edge.
        k.beam(
          "plain",
          [s * -4.6, 0, -2.4],
          [s * -4.7, 2.9, -3.2],
          0.04,
          f.WOOD,
          6,
        );
        k.hoop("gold", s * -4.7, 3.2, -3.2, 0.34, 0.03, GOLD, true, 18);
        put(k, s * 4.4, 2.9, 0, () => f.standing(k));
      },
    };
  },
  pump({ s }) {
    return {
      ...{ w: 11, d: 8.4, floor: "tiles", wall: "#a9bcc6" },
      posts: [
        [s * -0.4, -0.7, 2.6],
        [s * 3.7, 0.6, -0.6],
        [s * -4.2, 1.2, 1],
      ],
      seats: [
        [s * 0.7, 2.8, Math.PI],
        [s * 2.4, 2.9, -2.8],
        [s * -2, 3, 2.7],
      ],
      draw(k) {
        put(k, s * -3.4, -2.4, 0, () => f.tank(k, 1.2, 2.3));
        put(k, s * 0.2, -3, 0, () => f.tank(k, 0.85, 1.7, "#7fa3b5"));
        put(k, s * 3.6, -2.7, 0, () => f.bigwheel(k, 1.2));
        f.pipe(k, [
          [s * -2.2, 1.6, -2.4],
          [s * -1.3, 1.6, -2.4],
          [s * -0.6, 1.6, -3],
        ]);
        f.pipe(k, [
          [s * 1, 1.2, -3],
          [s * 2.2, 1.2, -3],
          [s * 2.2, 0.4, -1.4],
          [s * 2.2, 0.4, 0.6],
        ]);
        put(k, s * 2.2, 1, 0, () => f.tub(k, 0.75, "#4fb7de"));
        put(k, s * -4.6, 2.9, 0, () => f.barrel(k, "#8d6238", "#7fc4e0"));
        put(k, s * -1.5, 1.3, 0, () => f.barrel(k, "#8d6238", "#7fc4e0"));
        put(k, s * 4.6, 2.9, s * -1, () => f.desk(k, 4));
      },
    };
  },
  guard({ s, kind, q, seed }) {
    const light = /lighthouse|beacon/i.test(kind);
    return {
      ...{
        w: 9.6,
        d: 9.6,
        round: !/gate|house/i.test(kind) || light,
        floor: "stone",
      },
      posts: [
        [s * -1.9, -1.4, 0.7],
        [s * 2, 1.5, -0.9],
        [s * 1.9, -1.6, -0.6],
      ],
      seats: [
        [s * -1.8, 1.7, 2.2],
        [s * 0.2, 2.9, Math.PI],
        [s * -2.9, 0.4, 1.6],
      ],
      draw(k) {
        if (light) f.beacon(k, 1.05);
        else {
          f.round(k, 0.85);
          k.at(0, 0.83, 0, 0.3, () =>
            k.box("plain", 0, 0, 0, 0.95, 0.015, 0.7, "#ead9b4"),
          );
          f.cup(k, 0.5, 0.83, -0.35);
          for (const x of [-1.2, 1.2])
            put(k, x, -0.1, x > 0 ? -1.57 : 1.57, () => f.chair(k));
        }
        put(k, 0, -3.7, 0, () => f.rack(k));
        put(k, s * 3, -2.3, s * -0.9, () =>
          q(4) > 0.4 ? f.stove(k, 1.4) : f.hearth(k),
        );
        put(k, s * -3, -2.2, s * 0.9, () =>
          q(5) > 0.5 ? f.bed(k, "#7a4a52") : f.wardrobe(k),
        );
        put(k, s * -3.3, 2.1, 0, () => f.barrel(k));
        put(k, s * 3.3, 2.2, 0, () => f.crates(k, seed, 1));
      },
    };
  },
  call({ s, kind, seed }) {
    if (/post|parcel|pigeon|bird|crier|billboard/i.test(kind))
      return {
        ...{ w: 10.4, d: 8 },
        posts: [
          [s * 2.3, -1.6, 0],
          [s * -2.6, -0.8, 2.8],
          [s * -0.4, -1.8, 0.4],
        ],
        seats: [
          [s * 1.9, 1.6, Math.PI],
          [s * 3.6, 1.8, -2.7],
          [s * -0.4, 2.8, 2.8],
        ],
        draw(k) {
          put(k, s * 2.4, -0.6, 0, () => f.counter(k, 3.2, "#54677f", f.books));
          put(k, s * 2.4, -3.6, 0, () => f.holes(k, 3.8, 2.9, seed));
          if (/pigeon|bird/i.test(kind))
            put(k, s * -2.3, -3.4, 0, () => {
              f.holes(k, 3.4, 2.6, 3);
              for (let i = 0; i < 7; i++)
                bird(k, -1.4 + i * 0.45, 0.45 + (i % 4) * 0.55, 0.28, i + seed);
            });
          else put(k, s * -2.3, -3.6, 0, () => f.pin(k, 3.6, seed));
          put(k, s * -2.8, 0.6, 0, () => f.desk(k, seed));
          put(k, s * -4.4, 2.8, 0, () => f.crates(k, seed, 1));
          put(k, s * 4.6, 3, 0, () => f.sack(k, "#c9b28a"));
        },
      };
    const clocks = /clock/i.test(kind);
    return {
      ...{ w: 9, d: 9, round: true, floor: "planks", h: 5 },
      posts: [
        [s * 1.9, 1, -2],
        [s * -2, 0.9, 2],
        [s * 0.4, 2.4, Math.PI],
      ],
      seats: [
        [s * -1.4, 2.7, 2.6],
        [s * 2.4, -1.3, -0.8],
      ],
      draw(k) {
        if (/whistle/i.test(kind)) {
          put(k, 0, -0.6, 0, () => f.tank(k, 0.9, 1.9));
          for (let i = 0; i < 4; i++)
            f.pipe(
              k,
              [
                [-0.6 + i * 0.4, 2.4, -0.6],
                [-0.6 + i * 0.4, 3.4 + i * 0.35, -0.6],
              ],
              0.13,
              "#d9a24a",
            );
        } else if (clocks) {
          put(k, -0.6, -0.9, 0, () => f.bigwheel(k, 1.5));
          put(k, 1.3, -0.6, 0, () => f.bigwheel(k, 0.9, "#c0744a"));
        } else put(k, 0, -0.3, 0, () => f.bell(k, 0.85));
        put(k, s * -3.2, -1.6, 0.9, () => f.workbench(k, 1.8, f.tool, seed));
        put(k, s * 3.3, 1.8, 0, () => f.barrel(k));
        put(k, s * -3.4, 1.3, 0, () => f.standing(k));
      },
    };
  },
  learn({ s, kind, seed }) {
    if (/library|reading|archive/i.test(kind))
      return {
        ...{ w: 11, d: 8.6 },
        posts: [
          [s * 3.3, -1.7, 0],
          [s * -3.6, -1.6, 0.8],
          [s * 0.3, -2, 0],
        ],
        seats: [
          [s * -2.6, 2.4, Math.PI],
          [s * -0.5, 2.3, 2.8],
          [s * 1.9, 2.4, -2.8],
          [s * 3.9, 1.9, -2.4],
        ],
        draw(k) {
          f.rug(k, 7, 3.4, "#54303c");
          for (let i = 0; i < 3; i++)
            put(k, -3.6 + i * 3.6, -3.9, 0, () =>
              f.shelves(k, 3.3, 3.2, f.books, seed + i * 7),
            );
          for (const z of [-1, 1.8])
            put(k, s * -5, z, s * 1.57, () =>
              f.shelves(k, 2.4, 2.6, f.books, seed + z),
            );
          put(k, s * 3.3, -0.7, 0, () => f.desk(k, seed));
          put(k, s * -1.4, 0.9, 0, () => {
            f.table(k, 3.2, 1.2);
            for (let i = 0; i < 4; i++)
              f.books(k, -1.2 + i * 0.8, 0.85, (i % 2) * 0.3 - 0.1, i + seed);
          });
          for (const x of [-2.4, -0.5])
            put(k, s * x, -0.2, 0, () => f.chair(k));
          put(k, s * 4.6, 2.8, 0, () => f.globe(k));
          put(k, s * 2.8, 3.2, -2.8, () => f.armchair(k, "#3f5a4c"));
        },
      };
    return {
      ...{ w: 11, d: 8.8 },
      posts: [
        [s * -1.7, -2.6, 0.3],
        [s * 3.9, -1.7, -0.6],
        [s * 4.4, 1.4, -1.4],
      ],
      seats: [
        [-2.5, 0.75, Math.PI],
        [0, 0.75, Math.PI],
        [2.5, 0.75, Math.PI],
        [-1.2, 3.1, Math.PI],
        [1.4, 3.1, Math.PI],
      ],
      draw(k) {
        put(k, s * 0.6, -4.1, 0, () => f.board(k, 3.4, "#2c4a3f", 4));
        put(k, s * 0.6, -2.4, 0, () => f.desk(k, seed));
        for (const [i, x] of [-2.5, 0, 2.5].entries())
          for (const z of [-0.3, 1.9]) {
            put(k, x, z, 0, () => {
              f.table(k, 1.4, 0.65, 0.78);
              f.books(k, 0, 0.78, 0, i + z);
            });
            put(k, x + 0.45, z + 0.85, Math.PI, () => f.stool(k, "#c08a3c"));
          }
        put(k, s * -4.3, -3.9, 0, () => f.shelves(k, 2, 2.4, f.books, seed));
        put(k, s * 4.6, -3.5, 0, () => f.globe(k));
      },
    };
  },
  office({ s, words, seed, kind }) {
    const bank = /bank/i.test(kind);
    return {
      ...{ w: 10.6, d: 8, floor: "tiles" },
      posts: [
        [s * 2.4, -1.6, 0],
        [s * -2.9, -1.9, 0],
        [s * 0.3, -1.8, 0.2],
      ],
      seats: [
        [s * 2.1, 1.6, Math.PI],
        [s * 0.1, 2.3, 2.8],
        [s * -3, 1.1, Math.PI],
        [s * 3.8, 1.9, -2.6],
      ],
      draw(k) {
        f.rug(k, 6, 2.2, "#3f4f6e");
        put(k, s * 2.4, -0.6, 0, () =>
          f.counter(k, 3.4, "#5b4a3c", f.wareOf(words)),
        );
        put(k, s * -3, -0.9, 0, () => f.desk(k, seed));
        put(k, s * -2.6, -3.6, 0, () => f.shelves(k, 3.6, 2.7, f.books, seed));
        put(k, s * 2.5, -3.6, 0, () =>
          bank
            ? (k.box("metal", 0, 0, 0, 2.6, 2.4, 0.4, "#6c7689"),
              k.at(0, 1.2, 0.28, 0, () => k.gear("gold", 0.62, 0.06, 12, GOLD)))
            : f.holes(k, 3.4, 2.7, seed),
        );
        put(k, s * 4.6, 2.9, 0, () => f.plant(k, 1.2));
        put(k, s * -2.4, 3.3, Math.PI, () => f.bench(k, 2.6));
        if (/weigh/i.test(kind)) put(k, s * 0.2, 0.8, 0, () => scales(k));
      },
    };
  },
  aid({ s, seed }) {
    return {
      ...{ w: 11, d: 8.6 },
      posts: [
        [s * 0.4, -1.8, 0.4],
        [s * 3.7, -0.4, -0.6],
      ],
      seats: [
        [s * -2.4, 1.9, 1.8],
        [s * 1.4, 1.2, 0.3],
        [s * 3.1, 2.3, -1.2],
        [s * -0.5, 2.9, 2.8],
      ],
      draw(k) {
        for (const [i, z] of [-2.4, -0.2, 2].entries())
          put(k, s * -4.1, z, s * 1.57, () =>
            f.bed(k, some(["#5f7fb8", "#a9484f", "#5a9a78"], seed + i)),
          );
        put(k, s * 1, -3.8, 0, () => f.hearth(k));
        put(k, s * 4.1, -3.3, 0, () => f.stove(k, 1.7));
        put(k, s * 1.6, -0.2, 0, () => {
          f.mat(k, 1.7, "#8a6b2f");
          f.table(k, 1.9, 1);
          f.pot(k, 0, 0.85, 0, seed);
          f.cup(k, 0.5, 0.85, 0.2);
          f.cup(k, -0.5, 0.85, 0.2);
        });
        put(k, s * 4.2, 2.4, s * -1.2, () => f.armchair(k));
        put(k, s * -1.6, -3.7, 0, () => f.shelves(k, 1.6, 2, f.box, seed));
      },
    };
  },
  bed({ s, seed, many }) {
    const n = Math.max(3, Math.min(5, many));
    const w = 4.4 + n * 1.7;
    return {
      ...{ w, d: 8.6 },
      posts: [
        [s * (w / 2 - 1.6), 2, -0.9],
        [s * (w / 2 - 3), 2.8, 0],
      ],
      seats: Array.from(
        { length: n },
        (_, i): Stand => [-w / 2 + 1.9 + i * 1.75, -0.6 + (i % 2) * 0.9, 0.2],
      ),
      draw(k) {
        for (let i = 0; i < n; i++) {
          put(k, -w / 2 + 1.1 + i * 1.75, -2.9, 0, () =>
            f.bed(
              k,
              some(
                ["#5f7fb8", "#a9484f", "#5a9a78", "#8d6cc0", "#c08a3c"],
                seed + i,
              ),
            ),
          );
        }
        put(k, w / 2 - 1.1, -3.6, 0, () => f.wardrobe(k));
        put(k, s * (w / 2 - 1.4), 3, s * -0.6, () => f.desk(k, seed));
        put(k, s * (-w / 2 + 2.4), 2.4, 0, () => {
          f.mat(k, 1.5, "#7b3f56");
          f.round(k, 0.65);
          f.cup(k, 0.2, 0.82, 0);
        });
        for (const x of [-1, 1])
          put(k, s * (-w / 2 + 2.4) + x, 2.6, 0, () => f.stool(k));
        put(k, 0, 0, 0, () => f.hanging(k, 3.3, 0.45));
      },
    };
  },
  home({ s, q, seed }) {
    const beds = some(
      ["#5f7fb8", "#a9484f", "#5a9a78", "#8d6cc0", "#c08a3c"],
      seed,
    );
    return {
      ...{ w: 10, d: 7.8 },
      posts: [[s * 1.2, -1.7, 0.2]],
      seats: [
        [s * 1.1, -1.8, 0.2],
        [s * -0.6, 0.6, 1.2],
        [s * 3.1, 0.7, -1.2],
        [s * -2.6, 2.2, 1.8],
        [s * 1.3, 2.6, 2.9],
      ],
      draw(k) {
        put(k, s * -3.9, -2.5, 0, () => f.bed(k, beds));
        if (q(3) > 0.45)
          put(k, s * -2.6, -2.5, 0, () =>
            f.bed(k, some(["#c08a3c", "#5a9a78"], seed + 2)),
          );
        else put(k, s * -2.4, -3.3, 0, () => f.wardrobe(k));
        put(k, s * 0.8, -3.4, 0, () =>
          q(4) > 0.4 ? f.hearth(k) : f.stove(k, 1.8),
        );
        put(k, s * 1.2, 0.6, 0, () => {
          f.mat(
            k,
            1.9,
            some(["#7b3f56", "#3f6486", "#5a7a4c", "#8a6b2f"], seed),
          );
          f.table(k, 1.9, 1);
          f.pot(k, 0, 0.85, 0, seed);
          f.cup(k, 0.6, 0.85, 0.2);
          f.cup(k, -0.6, 0.85, 0.1, "#cfe0ef");
          put(k, 0, -0.75, 0, () => f.chair(k));
          put(k, -0.3, 0.85, Math.PI, () => f.chair(k));
        });
        put(k, s * 3.7, -3.4, 0, () =>
          f.shelves(
            k,
            1.9,
            2.2,
            some([f.books, f.pot, f.jar(["#d9667a", "#e0a13f"])], seed),
            seed,
          ),
        );
        put(k, s * 4, 2.3, s * -1.2, () =>
          f.armchair(k, some(["#7a3f52", "#3f5a4c", "#4a5a80"], seed * 3)),
        );
        put(k, s * -4.3, 2.8, 0, () => f.plant(k, 1.1));
        const own = Math.floor(q(9) * 5);
        put(k, s * -4.1, 0.5, s * 1.57, () =>
          own === 0
            ? f.music(k)
            : own === 1
              ? f.workbench(k, 1.8, f.tool, seed)
              : own === 2
                ? f.easel(k)
                : own === 3
                  ? f.globe(k)
                  : f.desk(k, seed),
        );
        put(k, s * 1.2, 0.6, 0, () => f.hanging(k, 3.2, 0.36));
      },
    };
  },
  noble({ s, q, seed }) {
    const col = some(["#7b3340", "#2f4f7a", "#4a6d3c", "#5b3f7a"], seed);
    return {
      ...{
        w: 13,
        d: 10,
        h: 5.4,
        floor: "tiles",
        floors: ["#efe9df", "#8f8a94"],
        wall: some(["#c9b7a6", "#a9b8cf", "#b9a9c4", "#b3c4b0"], seed),
      },
      posts: [
        [s * 0, -2.4, 0],
        [s * 4.6, -1, -1],
      ],
      seats: [
        [s * -2.3, 0.6, 1],
        [s * 2.6, 0.9, -0.9],
        [s * 0.4, 3, Math.PI],
        [s * -4.7, 2.7, 1.6],
        [s * 4.8, 2.6, -1.6],
      ],
      draw(k) {
        f.rug(k, 7.6, 5, col);
        put(k, 0, -4.4, 0, () => f.hearth(k));
        for (const x of [-1, 1]) {
          put(k, x * 2.6, -1.5, -x * 0.7, () => f.armchair(k, col));
          put(k, x * 4.4, -4.1, 0, () => f.curio(k, seed + x * 3));
          put(k, x * 6, 3.9, 0, () => f.standing(k));
          for (const z of [-4.4, 4.4])
            k.lathe(
              "stone",
              x * 6,
              0,
              z,
              [
                [0.34, 0],
                [0.26, 0.2],
                [0.24, 4.6],
                [0.36, 4.9],
              ],
              14,
              "#f1f4fa",
            );
        }
        put(k, 0, 0.3, 0, () => {
          f.round(k, 0.8, 0.62, "#e9ded0");
          f.pot(k, 0, 0.62, 0, seed);
          f.cup(k, 0.45, 0.62, 0.2);
        });
        const own = Math.floor(q(9) * 4);
        put(k, s * -5, -0.6, s * 1.57, () =>
          own === 0
            ? f.music(k)
            : own === 1
              ? f.telescope(k, 0.8)
              : own === 2
                ? f.shelves(k, 3, 3, f.books, seed)
                : f.globe(k, 0.7),
        );
        put(k, s * 5.3, 0.6, s * -1.57, () =>
          f.shelves(k, 2.4, 2.6, f.pot, seed + 3),
        );
        put(k, 0, 0.3, 0, () => f.hanging(k, 3.7, 1.1));
      },
    };
  },
};
const pony = (k: Kit, col: string) => {
  k.at(0, 0, 0, 0, () => {
    k.tube(
      "plain",
      [
        [0, 0.95, -0.6],
        [0, 1, 0.4],
      ],
      [0.33, 0.31],
      col,
      10,
    );
    k.ball("plain", 0, 0.95, -0.6, 0.33, col, 10);
    k.tube(
      "plain",
      [
        [0, 1.05, 0.4],
        [0, 1.6, 0.8],
      ],
      [0.22, 0.14],
      col,
      8,
    );
    k.tube(
      "plain",
      [
        [0, 1.62, 0.75],
        [0, 1.45, 1.2],
      ],
      [0.16, 0.1],
      col,
      8,
    );
    k.tube(
      "plain",
      [
        [0, 1.75, 0.72],
        [0, 1.2, 0.34],
      ],
      0.07,
      shade(col, 0.5),
      6,
    );
    for (const x of [-1, 1])
      for (const z of [-0.6, 0.35])
        k.beam(
          "plain",
          [x * 0.19, 0, z],
          [x * 0.19, 0.85, z],
          0.075,
          shade(col, 0.85),
          6,
        );
    k.tube(
      "plain",
      [
        [0, 1.05, -0.9],
        [0, 0.45, -1.1],
      ],
      [0.09, 0.04],
      shade(col, 0.5),
      6,
    );
  });
};
const bird = (k: Kit, x: number, y: number, z: number, n: number) => {
  const c = some(["#cfd6e2", "#8f9bb0", "#f3efe6"], n);
  k.ball("plain", x, y + 0.1, z, 0.1, c, 8, 0.85);
  k.ball("plain", x, y + 0.23, z + 0.05, 0.06, c, 7);
  k.lathe(
    "gold",
    x,
    y + 0.2,
    z + 0.1,
    [
      [0.02, 0],
      [0, 0.05],
    ],
    4,
    GOLD,
  );
};
const scales = (k: Kit) => {
  k.lathe(
    "gold",
    0,
    0,
    0,
    [
      [0.5, 0],
      [0.08, 0.15],
      [0.06, 2],
    ],
    14,
    GOLD,
  );
  k.beam("gold", [-1, 2.05, 0], [1, 1.95, 0], 0.05, GOLD, 6);
  for (const x of [-1, 1]) {
    k.drum("gold", x, 1.1, 0, 0.42, 0.06, 18, PALE);
    for (const o of [-0.35, 0.35])
      k.beam("gold", [x, 2, 0], [x + o, 1.14, 0], 0.012, GOLD, 4);
  }
};
const observatory = (): Plan => ({
  ...{
    w: 12,
    d: 12,
    h: 5,
    round: true,
    floor: "tiles",
    floors: ["#33456e", "#2a3a60"],
    wall: "#51648f",
  },
  posts: [
    [-1.9, 0.9, 1.6],
    [2.4, -1.6, -0.8],
    [3.4, 1.4, -1.8],
  ],
  seats: [
    [1.6, 3.2, 2.9],
    [-1.6, 3.3, 2.8],
    [-3.8, 0.2, 1.6],
  ],
  draw(k) {
    f.mat(k, 3.4, "#3f5a9a");
    k.drum("stone", 0, 0, 0, 1.5, 0.35, 28, "#dfe4ed");
    k.at(0, 0.35, 0, 0.35, () => f.telescope(k, 1.6));
    // The planets on their rings, by the wall.
    put(k, 4.2, -2.6, 0, () => {
      k.lathe(
        "gold",
        0,
        0,
        0,
        [
          [0.5, 0],
          [0.07, 0.2],
          [0.07, 1.4],
        ],
        14,
        GOLD,
      );
      k.ball("glow", 0, 1.6, 0, 0.24, "#ffd98a", 14);
      for (let i = 1; i < 4; i++) {
        k.hoop("gold", 0, 1.6, 0, 0.3 + i * 0.24, 0.02, GOLD, false, 36);
        k.ball(
          "plain",
          Math.sin(i * 2) * (0.3 + i * 0.24),
          1.6,
          Math.cos(i * 2) * (0.3 + i * 0.24),
          0.09,
          some(["#d9667a", "#4f8fc9", "#5aa88a"], i),
          9,
        );
      }
    });
    put(k, -3.9, -2.7, 0.9, () => f.shelves(k, 2.6, 2.6, f.books, 5));
    put(k, 0, -4.9, 0, () => {
      f.board(k, 3.4, "#17254a", 0);
      for (let i = 0; i < 26; i++)
        k.ball(
          "glow",
          (dice(i) - 0.5) * 3.1,
          1.3 + dice(i * 3) * 1.15,
          0.08,
          0.025 + dice(i * 7) * 0.025,
          "#fff0b8",
          5,
        );
    });
    put(k, -4.4, 2.3, 1.9, () => f.desk(k, 9));
    put(k, 4.6, 2.2, 0, () => f.globe(k, 0.55));
  },
});

// ── the twenty places, each a room of its own ────────────────────────
const PLACES: Record<string, (a: About) => Plan> = {
  landing: ({ many }) => ({
    ...{ w: 13, d: 10, floor: "planks" },
    posts: [
      [-1.2, -1.9, 0.2],
      [2.4, -1.6, -0.3],
    ],
    seats: spread(many, 4.4, 2.9),
    draw(k) {
      // The lift from below, the basket for trade, and a balloon ready to go.
      put(k, -4.2, -2.6, 0, () => {
        k.box("gold", 0, 0, 0, 2.4, 0.14, 2.4, GOLD);
        for (const x of [-1, 1])
          for (const z of [-1, 1])
            k.beam(
              "gold",
              [x * 1.1, 0, z * 1.1],
              [x * 1.1, 3.6, z * 1.1],
              0.06,
              GOLD,
              7,
            );
        k.box("glass", 0, 0.14, -1.1, 2.1, 2.6, 0.04, "#bfe6ff");
        k.box("gold", 0, 3.6, 0, 2.5, 0.14, 2.5, GOLD);
        k.beam("metal", [0, 3.7, 0], [0, 5.6, 0], 0.04, f.IRON, 6);
      });
      put(k, 4.2, -2.2, 0, () => basket(k, "#d9566f"));
      put(k, 0.4, -3.9, 0, () => f.counter(k, 3, "#54677f", f.bottle));
      put(k, 5.4, 2.6, 0, () => f.crates(k, 4, 1));
      put(k, -5.6, 2.4, 0, () => f.barrel(k, "#8d6238", "#d9a24a"));
      put(k, 0, 1.4, 0, () => f.rug(k, 7, 1.8, "#3f6486"));
      put(k, 1.6, 4.2, Math.PI, () => f.bench(k, 3));
    },
  }),
  cistern: ({ many }) => ({
    ...{ w: 11.6, d: 11.6, round: true, floor: "tiles", wall: "#b9d3dc" },
    posts: [
      [-3.4, 0.6, 1.4],
      [3.2, 1.4, -1.6],
    ],
    seats: spread(many, 3.4, 4),
    draw(k) {
      f.tub(k, 2.4, "#3fa9d8");
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        k.tube(
          "metal",
          [
            [Math.sin(a) * 0.3, 0.4, Math.cos(a) * 0.3],
            [Math.sin(a) * 0.7, 2.3, Math.cos(a) * 0.7],
            [Math.sin(a) * 1.8, 3.1, Math.cos(a) * 1.8],
          ],
          [0.12, 0.09, 0.03],
          "#dfe6f1",
          7,
        );
        k.quad(
          "metal",
          [
            [Math.sin(a) * 0.6, 2.2, Math.cos(a) * 0.6],
            [Math.sin(a + 0.3) * 1.6, 2.9, Math.cos(a + 0.3) * 1.6],
            [Math.sin(a) * 2.3, 3.4, Math.cos(a) * 2.3],
            [Math.sin(a - 0.3) * 1.6, 2.9, Math.cos(a - 0.3) * 1.6],
          ],
          "#cfdcec",
        );
      }
      for (const a of [2.4, 3.9])
        k.at(Math.sin(a) * 4.5, 0, Math.cos(a) * 4.5, a + Math.PI, () =>
          f.tank(k, 0.7, 1.9, "#7fa3b5"),
        );
      f.pipe(k, [
        [3, 1.4, -3.3],
        [2.2, 1.4, -2.4],
        [2, 0.6, -1.8],
      ]);
      put(k, -4.2, 2.4, 0, () => f.barrel(k, "#8d6238", "#7fc4e0"));
    },
  }),
  gardens: (a) => ({ ...ROOMS.grow({ ...a, s: 1 }), w: 13, floor: "grass" }),
  seedhouse: () => ({
    ...{ w: 11, d: 8.6, wall: "#b7c9a8" },
    posts: [
      [0, -1.6, 0],
      [3.8, 1, -1],
    ],
    seats: [
      [-1.4, 1.9, 2.8],
      [1.4, 1.9, -2.8],
      [-3.6, 1.2, 1.4],
    ],
    draw(k) {
      put(k, 0, -0.5, 0, () =>
        f.counter(
          k,
          3.4,
          "#6b7f4c",
          f.jar(["#d8c7a2", "#8a6b2f", "#5a7a4c", "#b8694a"]),
        ),
      );
      for (let i = 0; i < 3; i++)
        put(k, -3.5 + i * 3.5, -3.9, 0, () => f.holes(k, 3.2, 3.2, i + 3));
      for (const x of [-4.6, 4.6])
        put(k, x, 0.4, x > 0 ? -1.57 : 1.57, () =>
          f.shelves(k, 2.6, 2.4, f.jar(["#8a6b2f", "#5a7a4c", "#e0a13f"]), x),
        );
      put(k, -3, 3.1, 0, () => f.planter(k, 2.6, 0.9, 7));
      put(k, 3, 3.1, 0, () => f.planter(k, 2.6, 0.9, 21));
    },
  }),
  kitchen: () => ({
    ...{ w: 13, d: 9, floor: "stone", wall: "#c9a98a" },
    posts: [
      [-1.6, -2.2, 2.8],
      [3.6, -2, 0.2],
    ],
    seats: [
      [-3.2, 2.9, Math.PI],
      [-1, 2.9, Math.PI],
      [1.2, 2.9, Math.PI],
      [3.4, 2.9, Math.PI],
      [-2, -0.5, 0],
      [1.4, -0.5, 0],
    ],
    draw(k) {
      put(k, -2, -3.8, 0, () => f.stove(k, 3.2));
      put(k, 1.5, -4, 0, () => f.hearth(k));
      put(k, 4.8, -3.9, 0, () => f.shelves(k, 2.8, 2.6, f.pot, 6));
      put(k, 0, 1.2, 0, () => {
        f.table(k, 9, 1.3, 0.85, "#9a6b45");
        for (let i = 0; i < 9; i++) {
          f.pot(k, -4 + i, 0.85, 0, i);
          f.cup(k, -3.6 + i, 0.85, 0.4);
        }
      });
      for (const z of [0.15, 2.3]) put(k, 0, z, 0, () => f.bench(k, 8.6));
      put(k, -5.6, 2.8, 0, () => f.sack(k));
      put(k, -5.7, -3.6, 0, () => f.barrel(k));
      for (const x of [-2.6, 2.6])
        k.at(x, 0, 1.2, 0, () => f.hanging(k, 3.3, 0.5));
    },
  }),
  cogworks: () => ({
    ...{ w: 13, d: 9.6, h: 5.4, floor: "stone", wall: "#8c95a3" },
    posts: [
      [-0.6, 0, 2.6],
      [3.4, 0.7, 2.9],
    ],
    seats: [
      [1.4, 3.4, 2.9],
      [-2.6, 3.4, 2.7],
      [-4.8, 1.2, 1.4],
    ],
    draw(k) {
      k.at(-3.6, 0, -4.2, 0, () => f.bigwheel(k, 2.2));
      k.at(-0.2, 1.4, -4.3, 0, () =>
        k.at(0, 1.4, 0, 0.1, () => k.gear("gold", 1.3, 0.1, 14, "#c0744a")),
      );
      k.at(2.3, 0, -4.2, 0, () => f.bigwheel(k, 1.5, PALE));
      put(k, -1.2, -1.1, 0, () => f.workbench(k, 3.4, f.wheel, 3));
      put(k, 3.6, -0.5, 0, () => f.workbench(k, 3, f.lamp, 9));
      put(k, 5.4, -3.4, 0, () => f.forge(k));
      put(k, -5.4, 3.4, 0, () => f.crates(k, 2, 1));
      put(k, 5.2, 3.2, 0, () => f.crates(k, 8, 2));
      put(k, 0.9, 1.7, 0.3, () => f.anvil(k));
    },
  }),
  engine: () => ({
    ...{
      w: 13,
      d: 10.4,
      h: 5.6,
      floor: "tiles",
      floors: ["#5b6373", "#4b5263"],
      wall: "#7a8294",
    },
    posts: [
      [-2.8, 1.6, 2.3],
      [3.2, 1.3, -2.2],
    ],
    seats: [
      [0, 3.8, Math.PI],
      [2, 3.8, -2.9],
      [-4.9, 3, 2],
    ],
    draw(k) {
      k.drum("metal", 0, 0, -1, 2.3, 0.4, 30, "#6c7689");
      k.drum("glass", 0, 0.4, -1, 1.5, 3.2, 26, "#aef3ec");
      k.ball("glow", 0, 1.9, -1, 0.75, "#58e6de", 18);
      for (const [i, r] of [1.75, 2.05, 2.35].entries())
        k.hoop("gold", 0, 1 + i * 0.9, -1, r, 0.08, GOLD, false, 40);
      k.dome("gold", 0, 3.6, -1, 1.7, 0.9, GOLD, 24);
      for (const x of [-1, 1]) {
        put(k, x * 4.8, -3.4, 0, () => f.tank(k, 1, 2.6));
        f.pipe(
          k,
          [
            [x * 3.8, 2, -3.4],
            [x * 2.6, 2, -2.6],
            [x * 1.9, 2, -1.8],
          ],
          0.16,
        );
        put(k, x * 4.9, 0.5, 0, () => f.bigwheel(k, 1.1));
      }
      put(k, -5.6, 4, 0, () => f.barrel(k, "#8d6238", "#d9a24a"));
      put(k, 5, 3.8, -1, () => f.desk(k, 3));
    },
  }),
  windhouse: () => ({
    ...{ w: 11, d: 11, round: true, floor: "planks", wall: "#8fa8cf", h: 5 },
    posts: [
      [-1.5, 1.4, 2.4],
      [2.6, -0.6, -0.9],
    ],
    seats: [
      [1.4, 3.2, 2.9],
      [-2.9, 2.8, 2.4],
      [2.2, 1.5, -1.8],
    ],
    draw(k) {
      f.mat(k, 3, "#3f5a86");
      // The wheel that turns the city, and the little Stormglass that minds the big one.
      put(k, 0, 0.1, 0, () => {
        k.lathe(
          "plain",
          0,
          0,
          0,
          [
            [0.4, 0],
            [0.16, 0.3],
            [0.13, 1.1],
          ],
          12,
          f.WOOD,
        );
        k.at(0, 1.45, 0.12, 0, () => k.gear("gold", 0.95, 0.06, 8, GOLD, 8));
      });
      put(k, 3.2, -2.6, 0, () => {
        k.box("plain", 0, 0, 0, 1.1, 0.9, 1.1, "#2f3b5c");
        k.lathe(
          "glow",
          0,
          1,
          0,
          [
            [0, 0],
            [0.36, 0.6],
            [0.28, 1.1],
            [0, 1.7],
          ],
          6,
          "#7df3ea",
        );
        k.hoop("gold", 0, 1.7, 0, 0.62, 0.035, GOLD, false, 28);
        k.hoop("gold", 0, 1.7, 0, 0.72, 0.03, PALE, true, 28);
      });
      put(k, -3.4, -2.3, 0.9, () => f.board(k, 2.6, "#24406b", 5));
      put(k, 0, -4.2, 0, () => f.shelves(k, 2.8, 2.4, f.clock, 5));
      put(k, -4, 1, 1.6, () => f.desk(k, 7));
      put(k, 4, 2.2, 0, () => f.globe(k, 0.5));
      for (let i = 0; i < 3; i++)
        k.at(-1 + i, 3.6, -1.6, i, () => {
          k.beam("gold", [-0.4, 0, 0], [0.4, 0, 0], 0.02, GOLD, 5);
          k.tri(
            "plain",
            [
              [0.4, 0, 0],
              [0.12, 0.16, 0],
              [0.12, -0.16, 0],
            ],
            "#d9566f",
          );
        });
    },
  }),
  tree: ({ many }) => ({
    ...{
      w: 11.6,
      d: 11.6,
      round: true,
      floor: "grass",
      wall: "#7d6a55",
      h: 4.8,
    },
    posts: [[-2.8, 0.9, 1.6]],
    seats: spread(many, 3.4, 3.6),
    draw(k) {
      k.lathe(
        "plain",
        0,
        0,
        -0.6,
        [
          [1.9, 0],
          [1.25, 0.6],
          [1, 2.4],
          [1.15, 3.4],
        ],
        14,
        "#6b5644",
      );
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU;
        k.tube(
          "plain",
          [
            [Math.sin(a) * 0.8, 3, Math.cos(a) * 0.8 - 0.6],
            [Math.sin(a) * 2.6, 4, Math.cos(a) * 2.6 - 0.6],
            [Math.sin(a) * 4.2, 3.9, Math.cos(a) * 4.2 - 0.6],
          ],
          [0.3, 0.17, 0.05],
          "#6b5644",
          7,
        );
        k.tube(
          "plain",
          [
            [Math.sin(a + 0.3) * 1.2, 0.35, Math.cos(a + 0.3) * 1.2 - 0.6],
            [Math.sin(a + 0.3) * 2.7, 0.06, Math.cos(a + 0.3) * 2.7 - 0.6],
          ],
          [0.26, 0.05],
          "#6b5644",
          6,
        );
        for (let j = 0; j < 3; j++) {
          const r = 1.9 + j * 0.85;
          const [x, z] = [Math.sin(a) * r, Math.cos(a) * r - 0.6];
          k.beam(
            "plain",
            [x, 3.9, z],
            [x, 3 - j * 0.18, z],
            0.012,
            "#e6dcc2",
            4,
          );
          k.box(
            "plain",
            x,
            2.62 - j * 0.18,
            z,
            0.3,
            0.4,
            0.02,
            some(["#f5ecd8", "#ffe3a8", "#cfe0ef"], i + j),
          );
        }
      }
      put(k, 3.4, -2.6, -0.8, () => f.shelves(k, 2, 2, f.books, 4));
      for (const a of [1.2, 5])
        k.at(Math.sin(a) * 4.2, 0, Math.cos(a) * 4.2, a + Math.PI, () =>
          f.bench(k, 2),
        );
    },
  }),
  teapot: () => ({
    ...{ w: 11, d: 11, round: true, floor: "planks", wall: "#b9c7dc" },
    posts: [
      [0.2, -2.6, 0],
      [-3.4, 0.4, 1.4],
    ],
    seats: [
      [-2.2, 1.9, 0.4, 0.35],
      [2.3, 1.7, -0.6, 0.35],
      [0, 3.4, Math.PI],
      [3.9, -0.4, -1.4],
    ],
    draw(k) {
      f.mat(k, 2.2, "#3a62b8");
      // One sits in the cups.
      for (const [x, z, c] of [
        [-2.2, 1.9, "#d9667a"],
        [2.3, 1.7, "#4f8fc9"],
      ] as const)
        put(k, x, z, 0, () => {
          k.lathe(
            "plain",
            0,
            0,
            0,
            [
              [1.25, 0],
              [1.3, 0.07],
              [0.6, 0.1],
              [0.75, 0.3],
              [1.05, 1],
            ],
            26,
            "#f6f1e6",
          );
          k.drum("plain", 0, 0.3, 0, 0.72, 0.05, 20, c);
          k.hoop("gold", 0, 1, 0, 1.05, 0.035, GOLD, false, 28);
          k.hoop("plain", 1.25, 0.6, 0, 0.28, 0.07, "#f6f1e6", true, 14);
        });
      put(k, 0, -1.6, 0, () => f.counter(k, 3.2, "#54677f", f.pot));
      put(k, 0, -4.3, 0, () =>
        f.shelves(
          k,
          3,
          2.6,
          f.jar(["#5a7a4c", "#8a6b2f", "#b8694a", "#7b3f56"]),
          5,
        ),
      );
      put(k, 3.4, -2.7, 0, () => {
        f.stove(k, 1.4);
      });
      put(k, -3.5, -2.4, 0, () => f.tank(k, 0.55, 1.5));
      put(k, 0, 0.2, 0, () => f.hanging(k, 3.3, 0.7));
    },
  }),
  oddments: (a) => {
    const room = ROOMS.catch({ ...a, s: 1 });
    return {
      ...{ ...room, w: 11, d: 11, round: true, wall: "#d8c0b0" },
      posts: [...room.posts.slice(0, 2), [-0.9, -1.5, 0.6]],
      draw(k) {
        f.mat(k, 2.6, "#8d6cc0");
        for (let i = 0; i < 7; i++) {
          const t = 2 + i * 0.42;
          k.at(Math.sin(t) * 4, 0, Math.cos(t) * 4, t + Math.PI, () =>
            f.curio(k, i * 3 + 1),
          );
        }
        put(k, 2.4, -0.5, 0, () =>
          f.counter(k, 2.8, "#7f5a6a", (kk, x, y, z, n) =>
            some([f.box, f.pot, f.lamp, f.wheel], n)(kk, x, y, z, n),
          ),
        );
        put(k, -2.6, 0.2, 0.5, () => f.telescope(k, 0.6));
        put(k, -3.6, 2.6, 0, () => f.globe(k));
        put(k, 0, 0.6, 0, () => f.hanging(k, 3.3, 0.6));
      },
    };
  },
  orrery: () => ({
    ...{
      w: 12.4,
      d: 12.4,
      h: 5.2,
      round: true,
      floor: "tiles",
      floors: ["#2c3a63", "#243154"],
      wall: "#4a5a8a",
    },
    posts: [
      [-3.4, 1.9, 2.2],
      [3.7, 0.6, -1.6],
    ],
    seats: [
      [1, 4.2, 3],
      [-1.2, 4.3, 2.9],
      [-4.3, -0.8, 1.4],
    ],
    draw(k) {
      k.lathe(
        "gold",
        0,
        0,
        0,
        [
          [1.1, 0],
          [0.9, 0.25],
          [0.16, 0.5],
          [0.13, 1.9],
        ],
        24,
        GOLD,
      );
      k.ball("glow", 0, 2.3, 0, 0.55, "#ffd98a", 20);
      const planets = ["#d9667a", "#4f8fc9", "#e0a13f", "#5aa88a", "#8d6cc0"];
      planets.forEach((c, i) => {
        const r = 1.05 + i * 0.52;
        const t = i * 2.1;
        k.hoop("gold", 0, 2.3, 0, r, 0.03, i % 2 ? PALE : GOLD, false, 60);
        k.ball(
          "plain",
          Math.sin(t) * r,
          2.3,
          Math.cos(t) * r,
          0.14 + i * 0.04,
          c,
          14,
        );
      });
      k.hoop("gold", 0, 2.3, 0, 3.4, 0.07, GOLD, true, 70);
      k.hoop("gold", 0, 0.06, 0, 3.2, 0.05, GOLD, false, 60);
      put(k, 0, -5.1, 0, () => f.shelves(k, 3, 2.8, f.books, 11));
      put(k, 4.4, -2.7, -0.9, () => f.desk(k, 5));
      put(k, -4.3, -3, 0, () => f.bigwheel(k, 0.95));
    },
  }),
  baths: (a) => ({
    ...ROOMS.care({ ...a, kind: "Bath house", s: 1 }),
    ...{
      w: 13,
      d: 12,
      round: true,
      wall: "#8fd0cf",
      floors: ["#e9f3f3", "#a9d6d6"] as [string, string],
    },
    posts: [
      [1.9, -3.9, -0.4],
      [-3.6, 3, 2],
    ],
    seats: [
      [-1.4, 0.2, 0.7, -0.25],
      [1.2, 1, -0.8, -0.25],
      [0, -1.2, 0, -0.25],
      [1.4, 4.2, 3],
    ],
    draw(k) {
      f.tub(k, 3, "#3fc3cf");
      k.lathe(
        "stone",
        0,
        0.3,
        0,
        [
          [0.5, 0],
          [0.14, 0.3],
          [0.12, 1.3],
          [0.7, 1.6],
        ],
        18,
        "#f1f4fa",
      );
      k.ball("glow", 0, 2.15, 0, 0.36, "#cfe6ff", 16);
      for (let i = 0; i < 6; i++) {
        const t = 1.4 + i * 0.75;
        k.lathe(
          "stone",
          Math.sin(t) * 4.9,
          0,
          Math.cos(t) * 4.9,
          [
            [0.3, 0],
            [0.22, 0.15],
            [0.2, 3.7],
            [0.34, 4],
          ],
          12,
          "#f1f4fa",
        );
      }
      put(k, 4.2, -2.9, 0, () => f.shelves(k, 1.5, 1.9, f.box, 5));
      put(k, -4.2, 2, 0, () => f.plant(k, 1.4));
    },
  }),
  steamhouse: () => ({
    ...{ w: 12, d: 9.4, h: 5.4, floor: "tiles", wall: "#c4b2a4" },
    posts: [
      [0, -1.9, Math.PI],
      [4.2, 0.4, -1],
    ],
    seats: [
      [-2.6, 1.8, 0.8, -0.25],
      [-3.6, 0.9, 1.2, -0.25],
      [2, 3, 2.9],
      [0.2, 3.2, 3],
    ],
    draw(k) {
      // The organ: a keyboard, and pipes that breathe steam.
      for (let i = 0; i < 13; i++) {
        const h = 1.9 + Math.abs(i - 6) * -0.24 + 2.4;
        k.drum(
          i % 2 ? "gold" : "metal",
          -3 + i * 0.5,
          0.9,
          -4,
          0.2,
          h - 1.1,
          14,
          i % 2 ? GOLD : "#d6dfec",
        );
        k.lathe(
          "metal",
          -3 + i * 0.5,
          0.6,
          -4,
          [
            [0.05, 0],
            [0.2, 0.3],
          ],
          12,
          "#8f9bb0",
        );
      }
      k.box("plain", 0, 0, -3.7, 6.8, 0.75, 0.9, "#4c3527");
      put(k, 0, -3, 0, () => f.music(k));
      put(k, -3, 1.3, 0, () => f.tub(k, 1.7, "#7fc4e0"));
      put(k, 3, 1, 0, () => f.tub(k, 0.9, "#7fc4e0"));
      put(k, 4.9, -3.3, 0, () => f.tank(k, 0.75, 2));
      put(k, 5, 3.4, 0, () => f.plant(k, 1.2));
    },
  }),
  ninefold: () => ({
    ...{ w: 12, d: 12, round: true, floor: "tiles", wall: "#cdb79c", h: 5 },
    posts: [
      [0.4, -2.9, 0],
      [3.7, -1.2, -0.8],
    ],
    seats: [
      [-3.4, 1.3, 1.2],
      [-1.2, 3.4, 2.8],
      [1.7, 3.3, -2.7],
      [3.8, 1.7, -1.6],
    ],
    draw(k) {
      // Its nine round floors, as a stair of plates in the middle.
      for (let i = 0; i < 9; i++)
        k.drum(
          i % 2 ? "gold" : "stone",
          0,
          i * 0.34,
          0,
          1.7 - i * 0.16,
          0.12,
          30,
          i % 2 ? GOLD : "#f1f4fa",
        );
      k.beam("gold", [0, 0, 0], [0, 3.6, 0], 0.09, GOLD, 9);
      k.ball("glow", 0, 3.7, 0, 0.26, "#ffd98a", 14);
      for (let i = 0; i < 6; i++) {
        const a = -2 + i * 0.85;
        k.at(Math.sin(a) * 3.2, 0, Math.cos(a) * 3.2, a, () => {
          f.round(k, 0.5, 0.82, "#f6f1e6");
          f.pot(k, 0, 0.82, 0, i);
          f.cup(k, 0.25, 0.82, 0.15);
        });
      }
      put(k, 0.4, -4.8, 0, () => f.shelves(k, 3.2, 2.5, f.bottle, 5));
      put(k, -3.9, -2.8, 0, () => f.stove(k, 1.7));
    },
  }),
  chandelier: () => ({
    ...{
      w: 12,
      d: 12,
      round: true,
      floor: "tiles",
      floors: ["#3a2c4a", "#2f2440"],
      wall: "#5b4570",
      h: 5,
    },
    posts: [
      [-3.3, -1.6, 0.8],
      [3.5, -1.4, -0.8],
    ],
    seats: [
      [-3.3, 2, 1.8],
      [-1, 3.6, 2.9],
      [1.3, 3.6, -2.9],
      [3.6, 1.8, -1.8],
    ],
    draw(k) {
      f.mat(k, 2.5, "#7b3340");
      // The supper hangs: tables on golden chains, and lights under them.
      for (let i = 0; i < 5; i++) {
        const a = 0.3 + (i / 5) * TAU;
        const [x, z] = [Math.sin(a) * 2, Math.cos(a) * 2];
        k.at(x, 0, z, 0, () => {
          k.drum("plain", 0, 0.85, 0, 0.68, 0.07, 22, "#f6f1e6");
          k.hoop("gold", 0, 0.88, 0, 0.7, 0.035, GOLD, false, 24);
          for (let j = 0; j < 3; j++)
            k.beam(
              "gold",
              [Math.sin(j * 2.1) * 0.68, 0.9, Math.cos(j * 2.1) * 0.68],
              [0, 4.2, 0],
              0.018,
              GOLD,
              4,
            );
          k.lathe(
            "glow",
            0,
            0.35,
            0,
            [
              [0, 0],
              [0.13, 0.22],
              [0, 0.45],
            ],
            6,
            "#ffcf8a",
          );
          f.pot(k, 0, 0.92, 0, i);
          f.cup(k, 0.35, 0.92, 0.1);
        });
      }
      k.at(0, 0, 0, 0, () => f.hanging(k, 2.9, 1));
      put(k, 0, -4.8, 0, () => f.stove(k, 2.2));
      put(k, -4.4, 0.4, 0, () => f.standing(k));
      put(k, 4.5, 0.3, 0, () => f.standing(k));
    },
  }),
  station: () => ({
    ...{ w: 14, d: 9.4, h: 5.2, floor: "tiles", wall: "#b8a48e" },
    posts: [
      [-4.2, -1.8, 0.3],
      [2.4, 0.6, -0.6],
    ],
    seats: [
      [-1.6, 2.6, 2.6],
      [0.6, 2.8, Math.PI],
      [4.4, 2.6, -2.4],
    ],
    draw(k) {
      // The jar with the storm that makes the train walk.
      put(k, 2.4, -2.4, 0, () => {
        k.drum("gold", 0, 0, 0, 1.2, 0.3, 26, GOLD);
        k.drum("plain", 0, 0.9, 0, 0.7, 0.9, 14, "#3a4668", 0, 1.1);
        k.ball("plain", 0.3, 1.8, 0.1, 0.5, "#4b5a82", 10);
        k.ball("plain", -0.35, 1.7, -0.1, 0.45, "#55658f", 10);
        k.tube(
          "glow",
          [
            [0.1, 1.6, 0.3],
            [-0.15, 1.2, 0.35],
            [0.12, 0.95, 0.3],
            [-0.05, 0.4, 0.3],
          ],
          0.045,
          "#bfe0ff",
          5,
        );
        k.drum("glass", 0, 0.3, 0, 1.05, 2.4, 24, "#dff3ff");
        k.dome("gold", 0, 2.7, 0, 1.1, 0.6, GOLD, 20);
      });
      put(k, -4.2, -0.8, 0, () => f.counter(k, 2.8, "#6b3f3a", f.books));
      put(k, -4.2, -4.1, 0, () => f.board(k, 3.4, "#1d2438", 5));
      k.at(-1, 0, -4.3, 0, () => {
        k.hoop("gold", 0, 3, 0, 0.75, 0.09, GOLD, true, 30);
        k.lathe(
          "glow",
          0,
          0,
          0,
          [
            [0, 0],
            [0, 0],
          ],
          4,
          GOLD,
        );
        k.beam("gold", [0, 3, 0.1], [0.35, 3.35, 0.1], 0.03, GOLD, 5);
        k.beam("gold", [0, 3, 0.1], [-0.1, 3.55, 0.1], 0.03, GOLD, 5);
      });
      for (const x of [-1, 3.6]) put(k, x, 1.6, 0, () => f.bench(k, 3));
      put(k, 5.9, 2.8, 0, () => f.crates(k, 12, 1));
      put(k, -6, 3.2, 0, () => f.standing(k));
      put(k, 5.9, -3.6, 0, () => f.bigwheel(k, 0.9));
    },
  }),
  court: (a) => ({
    ...ROOMS.noble({ ...a, seed: 7, s: 1 }),
    w: 15,
    d: 11,
    wall: "#c3cde0",
  }),
  castle: ({ many }) => ({
    ...{
      w: 15,
      d: 12.4,
      h: 6.4,
      floor: "tiles",
      floors: ["#eef1f7", "#5f79ad"],
      wall: "#dfe6f2",
    },
    posts: [
      [0, -3.1, 0, 0.7],
      [-2.6, -2.6, 0.4, 0.35],
    ],
    seats: spread(many, 3.2, 3),
    draw(k) {
      k.box("stone", 0, 0, -4, 7.4, 0.35, 3.6, "#e6e0d4");
      k.box("stone", 0, 0.35, -4.4, 5, 0.35, 2.6, "#f1f4fa");
      k.at(0, 0.03, 1.4, 0, () => f.rug(k, 2.6, 8.4, "#2f4f9a"));
      // The throne, with a cloud for a canopy.
      k.at(0, 0.7, -4.6, 0, () => {
        k.box("gold", 0, 0, 0, 1.3, 0.5, 1, GOLD);
        k.box("plain", 0, 0.5, 0.05, 1.05, 0.12, 0.85, "#3f6fd0");
        k.box("gold", 0, 0.5, -0.42, 1.3, 2, 0.16, GOLD, 0, 0.7);
        for (const x of [-1, 1]) {
          k.box("gold", x * 0.58, 0.5, 0.05, 0.14, 0.36, 0.9, GOLD);
          k.ball("glow", x * 0.45, 2.65, -0.42, 0.12, "#7df3ea", 10);
        }
        for (let i = 0; i < 6; i++)
          k.ball(
            "plain",
            (i - 2.5) * 0.45,
            3.5 + Math.sin(i * 1.4) * 0.14,
            -0.2,
            0.42,
            "#f6f9ff",
            10,
            0.7,
          );
      });
      for (const x of [-1, 1])
        for (let i = 0; i < 3; i++) {
          k.lathe(
            "stone",
            x * 6,
            0,
            -4 + i * 3.8,
            [
              [0.42, 0],
              [0.3, 0.25],
              [0.28, 5],
              [0.46, 5.4],
            ],
            14,
            "#f6f8fc",
          );
          k.box(
            "plain",
            x * 6,
            2.4,
            -3.68 + i * 3.8,
            0.7,
            2.2,
            0.03,
            "#3f6fd0",
          );
          k.ball("gold", x * 6, 3.7, -3.62 + i * 3.8, 0.17, GOLD, 8);
        }
      put(k, 0, 1.4, 0, () => f.hanging(k, 4.2, 1.5));
    },
  }),
  steps: ({ many }) => {
    // A room for everyone who sleeps here, side by side.
    const cols = Math.ceil(Math.max(6, many) / 2);
    const w = cols * 2.7 + 1;
    const at = (i: number): [number, number] => [
      -w / 2 + 1.7 + (i % cols) * 2.7,
      -3.3 + Math.floor(i / cols) * 4.1,
    ];
    return {
      ...{ w, d: 9.4, floor: "planks" },
      posts: [],
      seats: Array.from({ length: Math.max(many, 6) }, (_, i): Stand => {
        const [x, z] = at(i);
        return [x + 0.95, z + 0.75, 0.2];
      }),
      draw(k) {
        for (let i = 0; i < Math.max(many, 6); i++) {
          const [x, z] = at(i);
          put(k, x, z, 0, () =>
            f.bed(
              k,
              some(
                ["#5f7fb8", "#a9484f", "#5a9a78", "#8d6cc0", "#c08a3c"],
                i * 3,
              ),
            ),
          );
          put(k, x + 1.05, z - 0.8, 0, () =>
            i % 3 === 0
              ? f.standing(k)
              : i % 3 === 1
                ? f.plant(k, 0.7)
                : f.barrel(k, "#a97b4e"),
          );
          if (i % cols)
            k.box("plain", x - 0.95, 0, z, 0.08, 1.3, 2.3, "#b9a58c");
        }
      },
    };
  },
};
/** A half circle in front, for however many came. */
function spread(many: number, x: number, z: number): Stand[] {
  const n = Math.max(4, many);
  return Array.from({ length: n }, (_, i): Stand => {
    const t = n > 1 ? i / (n - 1) - 0.5 : 0;
    return [
      t * 2 * x,
      z - Math.abs(t) * 1.8 + (i % 2) * 0.5,
      Math.PI - t * 1.4,
    ];
  });
}
const basket = (k: Kit, col: string) => {
  k.box("plain", 0, 0.1, 0, 1.6, 0.9, 1.6, "#a97b4e");
  k.box("plain", 0, 0.95, 0, 1.75, 0.12, 1.75, f.WOOD);
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      k.beam(
        "gold",
        [x * 0.75, 1, z * 0.75],
        [x * 0.5, 2.6, z * 0.5],
        0.03,
        GOLD,
        5,
      );
  k.lathe(
    "plain",
    0,
    2.6,
    0,
    [
      [0.55, 0],
      [1.6, 1.4],
      [1.9, 2.4],
    ],
    18,
    [col, "#f6efe2"],
  );
  k.ball("glow", 0, 2.3, 0, 0.2, "#ffb25a", 9);
};

// ── the house itself ─────────────────────────────────────────────────
const WALLS = [
  "#c9a98a",
  "#b8a48e",
  "#a9b8a0",
  "#9fb1c4",
  "#c4a5a0",
  "#b9a9c4",
  "#cdbb8f",
  "#a7bdb9",
];
const hash = (s: string) => {
  let h = 7;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 99991;
  return h;
};
export interface Seated extends Tied {
  /** where they belong, in the building's own size and directions, in room units */
  at: THREE.Vector3;
  face: number;
  floor: number;
  /** whether they are there to work */
  works: boolean;
  /** elf, human or fairy: from the rules, never changing */
  folk: Folk;
  /** lies in a bed now */
  asleep: boolean;
}
/** One furnished part of a floor. */
export interface Room extends Spot {
  kind: FloorKind;
  use: string;
  plan: Plan;
}
export interface Storey {
  kind: FloorKind;
  /** "2nd floor", and what it is for */
  name: string;
  use: string;
  y: number;
  h: number;
  group: THREE.Group;
  rooms: Room[];
  /** its walls at the foot, in room units */
  outline: P2[][];
  open: boolean;
  wall: string;
  /** how light it is: 1 is as the city left it */
  light: number;
  /** what stands there, and where one can walk between it */
  things: Thing[];
  grid: Grid;
  /** which added room this is, or "" */
  added: string;
}
/** How thick a floor is with the beams under it. */
export const THICK = 0.42;
const STAIR = 1.05; // half as wide as a winding stair
const ROUND_STAIR = STAIR + 0.2;
/** A floor this big (square room units) has its people over all of it, and its groups of a few. */
export const BIG = 150;
/** Next to these is room for one of those, where a floor is wide. */
const MORE_LIVED: FloorKind[] = [
  ...(["study", "washroom", "hobby", "sitting", "nursery"] as const),
];
const MORE_WORK: FloorKind[] = [
  ...(["stock", "office", "workroom", "pantry", "library"] as const),
];
const MORE_GRAND: FloorKind[] = [
  ...(["gallery", "library", "music", "sitting", "study", "map"] as const),
  ...(["dining", "dressing", "green"] as const),
];
const LIVED_IN = new Set(["home", "tree", "castle", "noble"]);
const GRAND = new Set(["castle", "noble", "court"]);

/** The rooms of a building within its own walls. `levels` is what `levelsOf` read from its drawing. */
export class Inside {
  readonly id: string;
  readonly group = new THREE.Group();
  /** the people of the house, for whom its beds and desks are made */
  readonly people: Folk;
  /** who sleeps now, by id */
  readonly asleep = new Set<string>();
  /** The city's hour, set by whoever shows it: at night people lie where the beds are. */
  static hour = 12;
  static get night() {
    return Inside.hour < 6 || Inside.hour >= 22;
  }
  readonly storeys: Storey[];
  /** how big one of the rooms' units is in the city */
  readonly k: number;
  /** the stairs from each floor to the next: one, or one in each part that has its own */
  readonly stairs: P2[][];
  folk: Seated[] = [];
  private seed: number;
  private built = 0;
  /** the floor its trade is on, also when somebody had it furnished as another room */
  private known: number;
  private seated = "";
  /** how many flags its forecourt has, for checks */
  paved = 0;

  constructor(
    private data: SkyInside,
    private stuffs: Stuffs,
    levels: readonly Level[],
  ) {
    this.id = data.id;
    this.people = houseFolk(data.people, data.id);
    const seed = (this.seed = hash(data.id));
    const q = (n: number) => dice(seed * 1.7 + n);
    const b = BUILDING[data.id];
    const made = data.made;
    const born: readonly FloorKind[] =
      PLACE_FLOORS[data.id] ??
      floorsOf(b?.floors ?? 1, data.role, `${data.kind} ${data.name}`);
    this.known = born.indexOf("main");
    const added = levels.length - born.length;
    const kinds: FloorKind[] = [
      ...born.map((x, i) => made?.floors[i]?.kind ?? x),
      // The drawing may be a moment ahead of what is known of it.
      ...Array.from(
        { length: Math.max(0, added) },
        (_, i): FloorKind => made?.rooms[i]?.kind ?? "landing",
      ),
    ];
    const many = kinds.length;
    const words = `${data.kind} ${data.what} ${data.name}`;
    const about: About = {
      ...{ seed, q, words, kind: data.kind },
      // In a house of many floors its lodgers don't all sleep in one room.
      many: many > 1 ? Math.min(5, data.people.length) : data.people.length,
      s: q(1) > 0.5 ? 1 : -1,
    };
    const main = (PLACES[data.id] ?? ROOMS[data.role] ?? ROOMS.home)(about);
    const wall = main.wall ?? some(WALLS, seed + 5);

    // As big as fits: a floor is not quite four units high in most houses, and more where the walls are close.
    const least = Math.min(...levels.map((l) => l.h));
    const tight = Math.min(
      ...levels.map((l) =>
        Math.max(...l.heads.map((o) => broad(o.pts)), broad(l.loops[0].pts)),
      ),
    );
    const mainAt = kinds.indexOf("main");
    let k = Math.min(least / 3.9, Math.max(tight / 3.1, least / 9));
    const plan = (k: number) => {
      const u = (all: Level["loops"]) =>
        all.map((l) => l.pts.map(([x, z]): P2 => [x / k, z / k]));
      const outlines = levels.map((l) => u(l.loops));
      const all = outlines.flat(2);
      const box = [
        Math.min(...all.map((p) => p[0])),
        Math.min(...all.map((p) => p[1])),
        Math.max(...all.map((p) => p[0])),
        Math.max(...all.map((p) => p[1])),
      ] as const;
      const grids = levels.map((l, i) =>
        gridOf(
          outlines[i],
          l.heads === l.loops ? outlines[i] : u(l.heads),
          box,
        ),
      );
      const stairs = stairsOf(grids, mainAt, this.id === "chandelier");
      const free = grids.map((g, i) => {
        const f = g.copy().shrink(0.3);
        for (const at of [...(stairs[i] ?? []), ...(stairs[i - 1] ?? [])])
          f.without(at[0], at[1], STAIR + 0.62);
        return f;
      });
      const at =
        mainAt < 0 ? null : fit(free[mainAt], main.w, main.d, !!main.round);
      return { outlines, grids, stairs, free, at };
    };
    let now = plan(k);
    // A little smaller still, when the room it is known for would be too cramped otherwise.
    for (let n = 0; n < 4 && now.at && now.at.size < 0.9; n++) {
      const next = plan((k *= 0.88));
      now = next;
    }
    this.k = k;
    this.stairs = now.stairs;
    const used = new Map<FloorKind, number>();
    this.storeys = levels.map((l, i): Storey => {
      const kind = kinds[i];
      used.set(kind, (used.get(kind) ?? 0) + 1);
      const mine = made?.floors[i];
      const extra = i >= born.length ? made?.rooms[i - born.length] : null;
      const rooms: Room[] = [];
      const free = now.free[i];
      const put = (kind: FloorKind, s: Spot | null, own?: Plan) => {
        if (!s) return;
        const size = own
          ? s.size
          : Math.max(0.5, Math.min(1, s.w / 8.4, s.d / 6.6));
        const u = { w: s.w / size, d: s.d / size };
        const up =
          own ??
          ({
            ...u,
            ...UPSTAIRS[kind as Exclude<FloorKind, "main">]({
              ...{ ...u, words, seed: seed + i * 13 + rooms.length * 101 },
              s: q(30 + i + rooms.length * 7) > 0.5 ? 1 : -1,
            }),
            floor: FLOOR[kind],
          } as Plan);
        rooms.push({
          ...{ ...s, size, kind, plan: up },
          use: own ? mainName(data.role, data.kind) : FLOOR_NAMES[kind],
        });
        // Where it stands, nothing else will.
        const [w, d] = s.turn % 2 ? [s.d, s.w] : [s.w, s.d];
        const part = own ? size : 1;
        free.each((x, z, n) => {
          if (
            Math.abs(x - s.x) < (w * part) / 2 + 0.35 &&
            Math.abs(z - s.z) < (d * part) / 2 + 0.35
          )
            free.ok[n] = 0;
        });
      };
      if (kind === "main" && now.at) put(kind, now.at, main);
      else {
        // In a turret there is no space for a whole workshop: a smaller room does the same.
        const less = LIVED_IN.has(data.role) ? "sitting" : "workroom";
        const small = kind === "main" ? less : kind;
        put(small, space(free, kind === "main" ? [9.5, 8] : [12.5, 9.5]));
      }
      const list = GRAND.has(data.role)
        ? MORE_GRAND
        : LIVED.has(kind)
          ? MORE_LIVED
          : MORE_WORK;
      const most = this.id === "steps" ? 12 : this.id === "castle" ? 5 : 3;
      for (let n = 0, m = i; n < most && rooms.length; n++) {
        const s = space(free, [9.5, 8]);
        if (!s || Math.min(s.w, s.d) < 3.1 || s.w * s.d < 13) break;
        if (this.id === "steps") {
          put(kind === "main" ? "bedrooms" : kind, s);
          continue;
        }
        while (rooms.some((r) => r.kind === list[m % list.length]) && m < i + 9)
          m++;
        put(list[m++ % list.length], s);
      }
      const uses = [...new Set(rooms.map((r) => r.use))];
      return {
        ...{ kind, rooms, open: !!l.open, y: l.y / k, h: l.h / k - THICK },
        group: new THREE.Group(),
        name: extra ? "Added room" : floorName(i, born.length, data.id),
        use:
          extra?.name ??
          (kind === "main"
            ? mainName(data.role, data.kind)
            : (uses[0] ?? FLOOR_NAMES[kind])),
        outline: now.outlines[i],
        wall:
          mine?.wall ??
          (i && !main.wall && q(50 + i) > 0.6 ? some(WALLS, seed + i) : wall),
        light: mine?.light ?? 1,
        ...{ things: [], grid: now.grids[i], added: extra?.id ?? "" },
      };
    });
    for (const s of this.storeys) {
      s.group.position.y = s.y;
      this.group.add(s.group);
    }
  }
  /** what the city's rules take it for: "home", "learn", or a place's own id */
  get role() {
    return this.data.role;
  }
  get ready() {
    return this.built === this.storeys.length;
  }
  /** Makes the next floor. A tower has many, so they come one at a time. */
  build(): boolean {
    if (!this.ready) this.make(this.built++);
    if (this.ready) this.seat(this.data);
    return this.ready;
  }
  /** Where something in a room is on its floor. */
  place(r: Room, x: number, z: number): P2 {
    const [c, s] = [Math.cos(turned(r)), Math.sin(turned(r))];
    return [r.x + (x * c + z * s) * r.size, r.z + (-x * s + z * c) * r.size];
  }
  private make(i: number) {
    const it = this.storeys[i];
    const made = this.data.made?.floors[i];
    const slab = new Kit();
    this.ground(slab, i);
    if (i === 0) {
      // Outside the walls: no part of the floor's own group, which stays within them.
      const yard = new Kit();
      this.court(yard);
      if (this.paved) {
        const g = yard.meshes(this.stuffs);
        g.traverse((o) => (o.castShadow = false));
        g.position.y = it.y;
        this.group.add(g);
      }
    }
    const under = slab.meshes(this.stuffs);
    // Light comes down through the house, or every floor but the highest would lie in the dark.
    under.traverse((o) => (o.castShadow = false));
    it.group.add(under);
    const k = new Kit();
    k.seed = this.seed + i;
    k.things = [];
    k.gone = made?.gone ?? [];
    f.fit.long = this.people === "elf" ? 1.12 : 1;
    it.rooms.forEach((r, n) => {
      k.room = String(n);
      if (k.gone.includes("*")) return; // also what has no name of its own
      k.at(r.x, 0, r.z, turned(r), () => r.plan.draw(k), r.size);
    });
    f.fit.long = 1;
    for (const m of made?.more ?? []) {
      k.room = `+${m.id}`;
      const at = this.spare(it, k, m);
      if (at)
        k.at(at[0], 0, at[1], at[2], () =>
          ADDED[m.what]?.(k, m.colour, hash(m.id)),
        );
    }
    if (!k.gone.includes("*")) this.extras(it, k, i);
    // Whatever is too tall for this floor is made less tall, but not the seats and tables.
    for (const { pos } of k.parts.values()) {
      let top = 0;
      for (let n = 1; n < pos.length; n += 3) top = Math.max(top, pos[n]);
      const most = it.open ? 99 : it.h - 0.06;
      if (top <= most) continue;
      const low = Math.min(1.7, most * 0.6);
      const by = (most - low) / (top - low);
      for (let n = 1; n < pos.length; n += 3)
        if (pos[n] > low) pos[n] = low + (pos[n] - low) * by;
    }
    it.things = k.things.filter((t) => !t.gone);
    // What stands in the way of somebody on foot: whatever is between the ankles and the head.
    const grid = it.grid.copy();
    for (const p of k.parts.values()) block(grid, p.pos);
    grid.shrink(0.18);
    for (const [x, z] of [
      ...(this.stairs[i] ?? []),
      ...(this.stairs[i - 1] ?? []),
    ])
      grid.without(x, z, ROUND_STAIR);
    // Behind a table in a turret nobody could have got. The homes on the Steps have doors of their own.
    const doors = [...(this.stairs[i] ?? []), ...(this.stairs[i - 1] ?? [])];
    if (doors.length && this.id !== "steps") {
      const gap = ([x, z]: P2, n: number) => {
        const [a, b] = grid.at(n % grid.nx, Math.floor(n / grid.nx));
        return Math.hypot(a - x, b - z);
      };
      for (const part of piecesOf(grid))
        if (!doors.some((d) => [...part].some((n) => gap(d, n) < 2)))
          for (const n of part) grid.ok[n] = 0;
    }
    it.grid = grid;
    for (const at of this.stairs[i] ?? []) this.stair(k, i, at);
    k.things = null;
    k.meshes(this.stuffs, it.group);
  }
  /** What the floor needs besides its plan: a thing for each thing done there, and the fairies' own places. */
  private extras(it: Storey, k: Kit, i: number) {
    const seed = this.seed + i * 31;
    const g = it.grid.copy();
    for (const p of k.parts.values()) block(g, p.pos);
    const stairs = [...(this.stairs[i] ?? []), ...(this.stairs[i - 1] ?? [])];
    for (const at of stairs) g.without(at[0], at[1], STAIR + 0.75);
    // Where the plan puts somebody to work or to sit stays free.
    for (const r of it.rooms)
      for (const [x, z] of [...r.plan.posts, ...r.plan.seats]) {
        const [a, b] = this.place(r, x, z);
        g.without(a, b, 0.7);
      }
    const role = this.data.role;
    const words = `${this.data.kind} ${this.data.what} ${this.data.name}`;
    const list = extrasOf({ kind: it.kind, role, words, folk: this.people });
    // And so many more on a big bare floor that it looks used, of what its trade handles.
    const area = it.outline.reduce((a, pts) => a + Math.abs(areaOf(pts)), 0);
    const named = (k.things ?? []).filter((t) => !LIES.has(t.name)).length;
    list.push(...fillOf({ kind: it.kind, role, words, area, things: named + list.length }));
    list.forEach((x, n) => {
      const spot = standSpot(g, it.outline, x.r + 0.35, seed + n * 7);
      if (!spot) return;
      k.room = "x";
      k.at(spot.at[0], 0, spot.at[1], spot.face, () => x.draw(k, seed + n));
      g.without(spot.at[0], spot.at[1], x.r + 0.9);
    });
    // Where the rules let people sleep and the plan has no bed, beds are put in: a daybed, a pallet.
    // Two side by side against a wall, and outside a bedroom a folding screen before them.
    if (sleptIn(it.kind, role) && !(k.things ?? []).some((t) => t.name === "bed" || t.name === "bunk bed" || t.name === "cot")) {
      const screen = !["bedrooms", "dorm", "bunks", "nursery", "attic"].includes(it.kind);
      const r = screen ? 1.95 : 1.7;
      const spot = standSpot(g, it.outline, r, seed + 50);
      if (spot) {
        k.room = "x";
        // The heads at the wall behind, the feet toward the room, the screen at the feet.
        const back = -(r - 1.15);
        k.at(spot.at[0], 0, spot.at[1], spot.face, () => {
          for (const [n, x] of [-0.68, 0.68].entries())
            k.at(x, 0, back, 0, () => f.bed(k, some(["#5f7fb8", "#a9484f", "#5a9a78"], seed + n)));
          if (screen) k.at(0, 0, back + 1.45, 0, () => f.screen(k, 2.8, some(["#c9b79a", "#9fb1c4", "#b9a9c4"], seed)));
        });
        g.without(spot.at[0], spot.at[1], 2.6);
      }
    }
    // The fairies' own: shelves high on the walls, and nests under the ceiling over free floor.
    const fairies = this.data.people.filter((p) => folkOf(p) === "fairy" && p.tie !== "visits").length;
    const floors = this.storeys.filter((s) => sleptIn(s.kind, role)).length;
    const { nests, shelves, spare } = fairiesOf({ kind: it.kind, role, folk: this.people, seed, fairies, floors, area });
    if (it.open) return; // under the sky fairies perch on what stands there, and hang nothing
    this.fill(it, k, i, seed, g);
    const high: P2[] = stairs.slice();
    let more = 0; // shelves that found no wall: their fairies get a basket after all
    for (let n = 0; n < shelves; n++) {
      const s = shelfSpot(it.grid, it.outline, k.things ?? [], it.h, seed + n * 13, high);
      if (!s) {
        more = shelves - n;
        break;
      }
      k.room = "f";
      k.at(s.at[0], 0, s.at[1], s.face, () => f.fairyShelf(k, s.y, seed + n));
      high.push(s.at);
    }
    const y = Math.min(3, Math.max(2.25, it.h - 1.25));
    const hung: P2[] = [];
    // Who finds neither curls up on the top of a thing (life.ts `toBed`): half the tops count as free for that.
    const tops = (k.things ?? []).filter((t) => !LIES.has(t.name) && !RESTS[t.name]).length;
    for (let n = 0; n < nests + Math.max(0, Math.min(more, spare) - Math.floor(tops / 2)); n++) {
      const at = nestSpot(g, it.outline, seed + n * 17, hung);
      if (!at) break;
      k.room = "f";
      const col = some(["#b98f5a", "#9a7b4f", "#c9a77c", "#8a9a5a"], seed + n);
      k.at(at[0], 0, at[1], 0, () => f.fairyNest(k, y, it.h - 0.08, col));
      hung.push(at);
    }
  }
  /**
   * No bare middle: while a round spot wider than six metres is empty, a group of what the floor is for goes into
   * its middle (`rooms/fill.ts`), a metre clear of all round it, so every way across stays open.
   */
  private fill(it: Storey, k: Kit, i: number, seed: number, g: Grid) {
    const list = groupsFor(it.kind, this.data.role);
    const room = it.grid.copy();
    for (const p of k.parts.values()) block(room, p.pos);
    for (const [x, z] of [...(this.stairs[i] ?? []), ...(this.stairs[i - 1] ?? [])])
      room.without(x, z, ROUND_STAIR + 0.3);
    for (let n = 0; n < 18; n++) {
      const e = emptiest(room);
      if (e.r <= MOST_EMPTY - 0.4) break; // the floor's own grid is a little narrower still
      const one = groupFor(list, e.r, n + (seed % list.length));
      if (!one) break;
      // Its back to the nearest wall, as everything else on the floor.
      const w = wallOf(it.outline, e.at[0], e.at[1]);
      const was = new Map([...k.parts].map(([s, p]) => [s, p.pos.length]));
      k.room = "x";
      k.at(e.at[0], 0, e.at[1], Math.atan2(w.nx, w.nz), () => one.draw(k, seed + n * 11));
      for (const [s, p] of k.parts) block(room, p.pos.slice(was.get(s) ?? 0));
      g.without(e.at[0], e.at[1], one.r + 0.4);
    }
  }
  /**
   * Before a noble house and behind it, between its wings, it stands on its own flagged ground: from inside one
   * looks over it. Flags, a red runner up to the porch, clipped box in pots, two benches and two lamps; nothing
   * that anybody uses, for it is outdoors and no part of the floor one walks in.
   */
  private court(k: Kit) {
    const b = BUILDING[this.id];
    if (b?.part !== "noble") return;
    const it = this.storeys[0];
    const u = 1 / this.k;
    const [hx, hz] = [(b.w / 2) * u, (b.d / 2) * u];
    const T = 1.1;
    const out = (x: number, z: number) => it.outline.every((pts) => depth(pts, x, z) < -0.05);
    const front: P2[] = [];
    for (let i = 0; (i + 0.5) * T < hx * 2; i++)
      for (let j = 0; (j + 0.5) * T < hz * 2; j++) {
        const [x, z] = [-hx + (i + 0.5) * T, -hz + (j + 0.5) * T];
        if (!out(x, z)) continue;
        if (z > 0) front.push([x, z]);
        const col = shade((i + j) & 1 ? "#cdbf9f" : "#b3a283", 0.94 + dice(this.seed + i * 7 + j) * 0.12);
        k.box("plain", x, 0.005, z, T - 0.05, 0.035, T - 0.05, col);
        this.paved++;
      }
    if (front.length < 6) return;
    const xs = front.map((p) => p[0]);
    const zs = front.map((p) => p[1]);
    const [x0, x1, z0] = [Math.min(...xs), Math.max(...xs), Math.min(...zs)];
    const z1 = hz - 0.5;
    // The runner, from the edge of the ground to the house.
    const long = z1 - z0 + 0.4;
    k.box("plain", 0, 0.045, (z0 + z1) / 2, 1.5, 0.02, long, "#8f2a3a");
    k.box("gold", 0, 0.05, (z0 + z1) / 2, 1.62, 0.012, long, "#c9a24a");
    k.box("plain", 0, 0.06, (z0 + z1) / 2, 1.3, 0.02, long - 0.1, "#a8323f");
    const band = z1 - 1.0;
    for (const s of [-1, 1]) {
      // Box clipped round in a stone pot, at both sides of the runner.
      const px = s * 1.5;
      k.drum("plain", px, 0, band, 0.42, 0.6, 12, "#e9ecf2", 0, 1.2);
      k.ball("plain", px, 1.05, band, 0.55, "#3f7d55", 10);
      // A bench toward the runner, near the wing.
      const bx = s * Math.max(2.8, Math.min(Math.abs(s > 0 ? x1 : x0) - 1.4, 4.6));
      k.at(bx, 0, band - 0.2, s > 0 ? -Math.PI / 2 : Math.PI / 2, () => {
        k.box("plain", 0, 0.42, 0, 1.9, 0.1, 0.55, "#7a5a3c");
        k.box("plain", 0, 0.52, -0.25, 1.9, 0.5, 0.08, "#7a5a3c");
        for (const e of [-0.8, 0.8]) k.box("metal", e, 0, 0, 0.08, 0.42, 0.5, "#3c4252");
      });
      // A lamp on a post at the corner of the ground.
      const lx = s * Math.min(Math.abs(s > 0 ? x1 : x0) - 0.4, hx - 0.6);
      k.beam("metal", [lx, 0, z1], [lx, 2.6, z1], 0.07, "#2f3542", 6);
      k.ball("glow", lx, 2.75, z1, 0.22, "#ffd58a", 10);
    }
  }
  /** A free spot for something that was asked for: near where it was wanted, or along a wall. */
  private spare(
    it: Storey,
    k: Kit,
    m: { x?: number; z?: number; what: string },
  ): [number, number, number] | null {
    const g = it.grid.copy();
    for (const p of k.parts.values()) block(g, p.pos);
    g.shrink(0.55);
    for (const at of [...this.stairs.flat()])
      g.without(at[0], at[1], STAIR + 0.7);
    const r = it.rooms[0];
    const [wx, wz] = [m.x ?? r?.x ?? 0, m.z ?? (r?.z ?? 0) + 1];
    let best: [number, number, number] | null = null;
    let least = Infinity;
    g.each((x, z, n) => {
      const d = Math.hypot(x - wx, z - wz);
      if (g.ok[n] && d < least) {
        least = d;
        best = [x, z, 0];
      }
    });
    return best;
  }
  /** The floor itself, as wide as the walls round it, with a hole where the stairs come up. */
  private ground(k: Kit, i: number) {
    const it = this.storeys[i];
    if (it.open) return; // one walks on what the city has there
    const plan = it.rooms[0]?.plan;
    const { seed } = this;
    const look =
      this.data.made?.floors[i]?.base ??
      plan?.floor ??
      (dice(seed * 1.7 + 2 + i) > 0.3 ? "planks" : "stone");
    const [a, b] =
      (this.data.made?.floors[i]?.base ? null : plan?.floors) ??
      (
        {
          planks: ["#a97b52", "#9a6e48"],
          tiles: ["#ded8cc", "#b9b3a8"],
          stone: ["#9c9994", "#8c8a86"],
          grass: ["#6a9a5c", "#5d8c52"],
        } as const
      )[look];
    const holes = (this.stairs[i - 1] ?? []).map(([x, z]) =>
      Array.from({ length: 18 }, (_, n): P2 => {
        const t = (n / 18) * TAU;
        return [x + Math.cos(t) * STAIR, z + Math.sin(t) * STAIR];
      }),
    );
    const tiled = look === "tiles" || look === "stone";
    const wide = tiled ? 1.1 : 0.5;
    const flat = (pts: P2[], y: number, col: string, down = false) => {
      const up: [number, number, number] = [0, down ? -1 : 1, 0];
      for (let n = 1; n < pts.length - 1; n++) {
        const t = [pts[0], pts[n], pts[n + 1]].map(
          ([x, z]) => [x, y, z] as [number, number, number],
        );
        k.tri("plain", down ? t : [t[0], t[2], t[1]], col, [up, up, up]);
      }
    };
    const under = shade(b, 0.5);
    for (const pts of it.outline) {
      const xs = pts.map((p) => p[0]);
      const zs = pts.map((p) => p[1]);
      for (
        let n = Math.floor(Math.min(...xs) / wide);
        n * wide < Math.max(...xs);
        n++
      ) {
        const strip = band(pts, 0, n * wide + 0.012, (n + 1) * wide - 0.012);
        if (!strip.length) continue;
        const cells = tiled
          ? Array.from(
              {
                length:
                  Math.ceil(Math.max(...zs) / wide) -
                  Math.floor(Math.min(...zs) / wide),
              },
              (_, j) => j + Math.floor(Math.min(...zs) / wide),
            ).map(
              (j) =>
                [
                  j,
                  band(strip, 1, j * wide + 0.012, (j + 1) * wide - 0.012),
                ] as const,
            )
          : [[0, strip] as const];
        for (const [j, cell] of cells) {
          const col = shade(
            (n + j) & 1 ? a : b,
            0.93 + dice(seed + n * 3 + j * 7) * 0.12,
          );
          for (const piece of less(cell, holes)) flat(piece, 0, col);
        }
      }
      for (const piece of less(pts, holes)) {
        flat(piece, -0.025, under);
        flat(piece, -THICK + 0.02, under, true);
      }
      this.edge(k, pts, -THICK + 0.02, 0, shade(b, 0.62));
    }
    for (const pts of holes) this.edge(k, pts, -THICK + 0.02, 0, shade(b, 0.5));
    // A rail round the hole, open where one steps out.
    for (const [x, z] of this.stairs[i - 1] ?? []) {
      const out = this.exit(i, [x, z]);
      const at = (t: number, y: number): [number, number, number] => [
        x + Math.sin(out + t) * (STAIR + 0.06),
        y,
        z + Math.cos(out + t) * (STAIR + 0.06),
      ];
      const ends = [0.62, TAU - 0.62];
      const ts = Array.from(
        { length: 17 },
        (_, n) => ends[0] + ((ends[1] - ends[0]) * n) / 16,
      );
      k.tube(
        "gold",
        ts.map((t) => at(t, 0.95)),
        0.035,
        GOLD,
        5,
      );
      for (const [n, t] of ts.entries())
        if (n % 2 === 0) k.beam("gold", at(t, 0), at(t, 0.95), 0.022, GOLD, 4);
    }
  }
  private edge(k: Kit, pts: P2[], y0: number, y1: number, col: string) {
    for (let n = 0; n < pts.length; n++) {
      const [a, b] = [pts[(n + 1) % pts.length], pts[n]];
      k.quad(
        "plain",
        [
          [a[0], y0, a[1]],
          [b[0], y0, b[1]],
          [b[0], y1, b[1]],
          [a[0], y1, a[1]],
        ],
        col,
      );
    }
  }
  /** The way one steps off a stair that comes up to floor `i`: to the middle of its room. */
  private exit(i: number, [x, z]: P2) {
    const r = this.storeys[i].rooms[0];
    return r ? Math.atan2(r.x - x, r.z - z) : 0;
  }
  private stair(k: Kit, i: number, at: P2) {
    const rise = this.storeys[i + 1].y - this.storeys[i].y;
    const steps = Math.max(8, Math.round(rise / 0.34));
    const out = this.exit(i + 1, at);
    const turns = Math.max(1, Math.round(rise / 4.8)) * TAU * 0.94;
    k.drum("gold", at[0], 0, at[1], 0.08, rise + 0.95, 10, GOLD);
    for (let n = 0; n < steps; n++) {
      const t = out - ((steps - 1 - n) / steps) * turns;
      k.at(at[0], ((n + 1) / steps) * rise - 0.1, at[1], t - Math.PI / 2, () =>
        k.box(
          "plain",
          0.52,
          0,
          0,
          0.9,
          0.09,
          0.46,
          n % 2 ? "#c9a26c" : "#b98f5a",
        ),
      );
    }
  }
  /**
   * Which floor each of them is on. Whoever the rules put on a floor is there: the kin, two on each floor, come
   * first, so that no floor is empty whoever comes and goes. At work one is where the trade is, at home where one
   * lives, and at night whoever sleeps is where a bed fits them; on a floor without beds its two work on.
   */
  private spreadOut(all: Tied[]): number[] {
    const { storeys } = this;
    const room = storeys.map(({ rooms }) =>
      rooms.reduce(
        (n, { plan }) => n + plan.posts.length + plan.seats.length,
        0,
      ),
    );
    const main = this.known;
    const of = (set: ReadonlySet<FloorKind>) =>
      storeys.flatMap((x, i) => (set.has(x.kind) ? [i] : []));
    const live = of(LIVED);
    if (this.id === "steps") live.unshift(main); // the citizens' own rooms
    const work =
      main < 0 ? of(WORKED) : [main, ...of(WORKED).filter((i) => i !== main)];
    const out = all.map(() => -1);
    const put = (n: number, floor: number) => {
      out[n] = floor;
      room[floor]--;
    };
    this.asleep.clear();
    // Whom the rules put on a floor of it.
    all.forEach((p, n) => {
      if (p.floor !== undefined && p.floor >= 0 && p.floor < storeys.length)
        put(n, p.floor);
    });
    const sleeps = (p: Tied) =>
      p.here && p.tie !== "visits" && (p.asleep ?? (Inside.night && !p.kin));
    // Who sleeps, as the rules say, lies where a bed fits them. Whom the rules put on a floor sleeps there, on a
    // bedroll where no bed is left; the others go to the floor with the most beds free for them.
    const beds = storeys.map((s) => restsOf(s.things));
    all.forEach((p, n) => {
      if (!sleeps(p)) return;
      const b = bedFor(folkOf(p));
      this.asleep.add(p.id);
      if (out[n] >= 0) {
        beds[out[n]][b]--;
        return;
      }
      const some = beds.flatMap((x, i) => (x[b] > 0 ? [i] : []));
      const to = some.length
        ? some.reduce((a, i) => (beds[i][b] > beds[a][b] ? i : a))
        : (live[0] ?? Math.max(0, main));
      beds[to][b]--;
      put(n, to);
    });
    let next = 0;
    all.forEach((p, n) => {
      if (out[n] >= 0) return;
      const home = p.tie === "lives" ? live : work;
      const list = home.length
        ? home
        : live.length
          ? live
          : [Math.max(0, main)];
      // At home one after the other goes up a floor; at work the known room fills first.
      const from = p.tie === "lives" ? next++ : 0;
      const to = list.map((_, i) => list[(from + i) % list.length]);
      put(n, to.find((i) => room[i] > 0) ?? list[0]);
    });
    return out;
  }
  /** Everybody tied to it. Asked again as the city lives on, which changes nothing when nobody moved. */
  seat(data: SkyInside): boolean {
    this.data = data;
    const people = data.people as Tied[];
    const key = JSON.stringify([
      Inside.night,
      ...people.map((p) => [p.id, p.tie, p.here, p.name, p.folk, p.floor, p.asleep]),
    ]);
    // What they do and why changes by the hour without anybody moving: the same people get the new words.
    const now = new Map(people.map((p) => [p.id, p]));
    for (const f of this.folk) {
      const p = now.get(f.id);
      if (p) Object.assign(f, { doing: p.doing, why: (p as { why?: string }).why });
    }
    if (!this.ready || key === this.seated) return false;
    this.seated = key;
    // The one who keeps it takes the first post, whoever else comes.
    const all = [...people].sort(
      (x, y) => Number(!!y.kin) - Number(!!x.kin) || RANK[x.tie] - RANK[y.tie],
    );
    const floors = this.spreadOut(all);
    this.folk = [];
    this.storeys.forEach((it, floor) => {
      const real = (list: (p: Plan) => Stand[]) =>
        it.rooms.flatMap((r) =>
          list(r.plan).map(([x, z, face, up = 0]): Stand => {
            const [a, b] = this.place(r, x, z);
            return [a, b, face + turned(r), up * r.size];
          }),
        );
      const big = it.outline.reduce((a, pts) => a + Math.abs(areaOf(pts)), 0) >= BIG;
      const posts = real((p) => p.posts);
      const seats = real((p) => p.seats);
      if (big) {
        // Before each thing on it, too, facing it: there is work and rest all over a big floor.
        for (const t of it.things) {
          if (LIES.has(t.name) || RESTS[t.name]) continue;
          const half = Math.max(t.box[1][0] - t.box[0][0], t.box[1][2] - t.box[0][2]) / 2;
          for (const r of [half + 0.5, half + 0.9]) {
            const at: Stand = [t.at[0] + Math.sin(t.face) * r, t.at[2] + Math.cos(t.face) * r, t.face + Math.PI, 0];
            if (!roomAt(it, at[0], at[1])) continue;
            posts.push(at);
            break;
          }
        }
        // And who works there and who doesn't take from all of them alike.
        posts.push(...seats.splice(0));
      }
      const taken: Stand[] = [];
      const awake: Stand[] = [];
      const near = (a: Stand, by = 0.75) =>
        taken.some((b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < by);
      all.forEach((p, i) => {
        if (floors[i] !== floor) return;
        const works =
          p.tie === "keeps" ||
          p.tie === "works" ||
          (p.tie === "owns" && data.role === "noble");
        // On a big floor each takes the post or seat furthest from those already taken: a great hall for fifty
        // with four in it has them over all of it, not in one corner under four labels in a heap (audit A23).
        const take = (list: Stand[]) => {
          // Those awake keep apart from those awake: who sleeps goes to bed anyway.
          let from = this.asleep.has(p.id) || !awake.length ? taken : awake;
          if (!big || list.length < 2) return list.shift();
          // The first goes to one end of it: as far as can be from the middle of where one can be.
          if (!from.length) {
            const all = [...posts, ...seats];
            from = [[all.reduce((a, b) => a + b[0], 0) / all.length, all.reduce((a, b) => a + b[1], 0) / all.length, 0, 0]];
          }
          let best = 0;
          let far = -1;
          list.forEach((a, n) => {
            const d = Math.min(...from.map((b) => Math.hypot(a[0] - b[0], a[1] - b[1])));
            if (d > far) [far, best] = [d, n];
          });
          return list.splice(best, 1)[0];
        };
        const next = () =>
          works
            ? (take(posts) ?? take(seats))
            : (take(seats) ?? take(posts));
        let stand = next();
        while (stand && near(stand)) stand = next();
        // Nobody stands in a cupboard, in somebody else or in the wall.
        // With no post or seat left, on a big floor, the free spot furthest from the others.
        if (!stand && big && taken.length) {
          let far = 0;
          it.grid.each((a, b, n) => {
            if (!it.grid.ok[n] || !roomAt(it, a, b)) return;
            const d = Math.min(...taken.map((t) => Math.hypot(a - t[0], b - t[1])));
            if (d > far) [far, stand] = [d, [a, b, 0, 0]];
          });
        }
        const s = this.free(it, stand ?? null, near);
        taken.push(s);
        if (!this.asleep.has(p.id)) awake.push(s);
        this.folk.push({
          ...{ ...p, floor, works, face: s[2], folk: folkOf(p) },
          asleep: this.asleep.has(p.id),
          at: new THREE.Vector3(s[0], it.y + (s[3] ?? 0), s[1]),
        });
      });
    });
    return true;
  }
  /** The nearest spot to that one where somebody can stand. */
  private free(
    it: Storey,
    want: Stand | null,
    near: (s: Stand, by?: number) => boolean,
  ): Stand {
    const { grid, rooms } = it;
    const r = rooms[0] ?? { x: 0, z: 0 };
    const [x, z, face, up] = want ?? [r.x, r.z + 0.8, 0, 0];
    if (want && up) return want; // in the bath, or in a big cup
    if (want && grid.free(x, z)) return want;
    let best: Stand | null = null;
    for (const by of [0.75, 0.4]) {
      let least = Infinity;
      grid.each((a, b, n) => {
        const d = Math.hypot(a - x, b - z);
        if (grid.ok[n] && d < least && !near([a, b, 0], by)) {
          least = d;
          best = [a, b, face, 0];
        }
      });
      if (best) return best;
    }
    return [x, z, face, 0];
  }
  destroy() {
    empty(this.group);
    this.group.removeFromParent();
  }
}
const empty = (g: THREE.Object3D) => {
  g.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  g.clear();
};
const turned = (r: Spot) => (r.turn * Math.PI) / 2;
/** How far it is from the middle of an outline to its nearest wall. */
const broad = (pts: readonly P2[]) => {
  const [x, z] = [0, 1].map(
    (i) => pts.reduce((a, p) => a + p[i], 0) / pts.length,
  );
  return depth(pts, x, z);
};
const mixed = (a: P2, b: P2, t: number): P2 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];
/** The part of an outline between two lines. */
const band = (pts: readonly P2[], axis: 0 | 1, from: number, to: number) =>
  clip(
    clip(pts, (p) => p[axis] - from, mixed),
    (p) => to - p[axis],
    mixed,
  );
/** An outline without some holes, in pieces without dents. */
const less = (pts: readonly P2[], holes: readonly P2[][]): P2[][] => {
  let out: P2[][] = pts.length ? [[...pts]] : [];
  for (const hole of holes) {
    const [xs, zs] = [0, 1].map((a) => [
      Math.min(...hole.map((p) => p[a])),
      Math.max(...hole.map((p) => p[a])),
    ]);
    out = out.flatMap((one) => {
      const apart = ([lo, hi]: number[], a: 0 | 1) =>
        one.every((p) => p[a] <= lo) || one.every((p) => p[a] >= hi);
      if (apart(xs, 0) || apart(zs, 1)) return [one];
      const kept: P2[][] = [];
      let rest = one;
      for (let i = 0; i < hole.length && rest.length; i++) {
        const [a, b] = [hole[i], hole[(i + 1) % hole.length]];
        const side = (p: P2) =>
          (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
        const cut = clip(rest, (p) => -side(p), mixed);
        if (cut.length && Math.abs(areaOf(cut)) > 1e-4) kept.push(cut);
        rest = clip(rest, side, mixed);
      }
      return kept;
    });
  }
  return out;
};
/** Room to stand: free floor all round a step, and a hand's breadth from the walls. */
const roomAt = (it: Storey, x: number, z: number) =>
  it.outline.some((o) => depth(o, x, z) > 0.45) &&
  [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].every(([a, b]) => it.grid.free(x + a, z + b));
/** Takes the squares of a floor on which something stands. */
const block = (g: Grid, pos: readonly number[]) => {
  for (let i = 0; i < pos.length; i += 9) {
    const ys = [pos[i + 1], pos[i + 4], pos[i + 7]];
    if (Math.max(...ys) < 0.14 || Math.min(...ys) > 1.75) continue;
    const [ax, az, bx, bz, cx, cz] = [
      pos[i],
      pos[i + 2],
      pos[i + 3],
      pos[i + 5],
      pos[i + 6],
      pos[i + 8],
    ];
    const long = Math.max(
      Math.hypot(bx - ax, bz - az),
      Math.hypot(cx - ax, cz - az),
      Math.hypot(cx - bx, cz - bz),
    );
    const n = Math.ceil(long / 0.2) + 1;
    for (let p = 0; p <= n; p++)
      for (let q = 0; q <= n - p; q++) {
        const at = g.index(
          ax + ((bx - ax) * p + (cx - ax) * q) / n,
          az + ((bz - az) * p + (cz - az) * q) / n,
        );
        if (at >= 0) g.ok[at] = 0;
      }
  }
};
/**
 * Where the stairs go up from each floor. They stay on the same spot for as many floors as they can,
 * by the wall at the back, and leave the known room its space. A part of the building with no other
 * way up, such as the second tower of a gate, has its own.
 */
function stairsOf(grids: Grid[], main: number, broken: boolean): P2[][] {
  const out: P2[][] = [];
  const both = grids.slice(1).map((g, i) => {
    const m = g.copy();
    for (let n = 0; n < m.ok.length; n++) m.ok[n] &= grids[i].ok[n];
    return m.shrink(ROUND_STAIR);
  });
  both.forEach((g, i) => {
    // The supper house hangs from a crane: nobody climbs from its highest room to the way in.
    const parts = broken && i === both.length - 1 ? [] : piecesOf(g);
    const was = out[i - 1] ?? [];
    out.push(
      parts.slice(0, 2).map((part) => {
        const kept = was.find(([x, z]) => part.has(g.index(x, z)));
        if (kept) return kept;
        let best: P2 = [0, 0];
        let most = -Infinity;
        for (const n of part) {
          const [x, z] = g.at(n % g.nx, Math.floor(n / g.nx));
          let runs = 0;
          while (runs < 30 && both[i + runs]?.free(x, z)) runs++;
          // Far from the middle, to the left and to the back.
          const worth =
            Math.min(runs, 12) * 2.2 -
            x * 0.9 -
            z * 1.1 +
            (main === i || main === i + 1 ? Math.hypot(x, z) * 0.3 : 0);
          if (worth > most) [most, best] = [worth, [x, z]];
        }
        return best;
      }),
    );
  });
  return out;
}
/** The parts of a floor that don't hang together, the biggest first. */
function piecesOf(g: Grid): Set<number>[] {
  const seen = new Uint8Array(g.ok.length);
  const out: Set<number>[] = [];
  for (let a = 0; a < g.ok.length; a++) {
    if (!g.ok[a] || seen[a]) continue;
    const part = new Set<number>();
    const heap = [a];
    seen[a] = 1;
    while (heap.length) {
      const n = heap.pop()!;
      part.add(n);
      const i = n % g.nx;
      for (const m of [
        i ? n - 1 : -1,
        i < g.nx - 1 ? n + 1 : -1,
        n - g.nx,
        n + g.nx,
      ])
        if (m >= 0 && m < g.ok.length && g.ok[m] && !seen[m]) {
          seen[m] = 1;
          heap.push(m);
        }
    }
    out.push(part);
  }
  return out.sort((p, q) => q.size - p.size);
}
/** What can be put into a room when somebody asks for it. The rules have the same list. */
export const ADDED: Record<
  string,
  (k: Kit, colour: string | undefined, seed: number) => void
> = {
  table: (k, c) => f.table(k, 1.8, 1, 0.85, c),
  "small table": (k, c) => f.round(k, 0.6, 0.82, c),
  chair: (k, c) => f.chair(k, f.WOOD, c),
  armchair: (k, c) => f.armchair(k, c),
  stool: (k, c) => f.stool(k, c),
  bench: (k, c) => f.bench(k, 2, c),
  bed: (k, c) => f.bed(k, c),
  wardrobe: (k, c) => f.wardrobe(k, c),
  shelves: (k, _c, n) => f.shelves(k, 1.9, 2.2, f.books, n),
  desk: (k, c, n) => f.desk(k, n, c),
  rug: (k, c) => f.rug(k, 2.8, 1.9, c ?? "#7b3f56"),
  "standing lamp": (k) => f.standing(k),
  plant: (k, c) => f.plant(k, 1.2, c),
  planter: (k, _c, n) => f.planter(k, 1.8, 0.7, n),
  barrel: (k, c) => f.barrel(k, c),
  crates: (k, _c, n) => f.crates(k, n, 2),
  stove: (k) => f.stove(k, 1.5),
  fireplace: (k) => f.hearth(k),
  pool: (k, c) => f.tub(k, 1.2, c),
  telescope: (k) => f.telescope(k, 0.8),
  globe: (k) => f.globe(k),
  easel: (k, c) => f.easel(k, c),
  piano: (k) => f.music(k),
  bell: (k) => f.bell(k, 0.6),
  workbench: (k, _c, n) => f.workbench(k, 1.9, f.lamp, n),
  "chart board": (k, c, n) => f.board(k, 1.8, c, 2 + (n % 4)),
  curiosity: (k, _c, n) => f.curio(k, n),
};
/** What one walks on, where it isn't left to the house. */
const FLOOR: Partial<Record<FloorKind, Plan["floor"]>> = {
  ...{ kitchen: "tiles", washroom: "tiles", ward: "tiles", tanks: "stone" },
  ...{ armoury: "stone", casks: "stone", lookout: "stone", green: "stone" },
  ...{ bedrooms: "planks", sitting: "planks", attic: "planks" },
};
/** How many can sleep on a floor: in beds (an elf or a human each), and in nests (a fairy each). */
const restsOf = (things: readonly Thing[]) => {
  const out = { big: 0, small: 0 };
  for (const t of things) {
    const r = RESTS[t.name];
    if (r) out[r.who.includes("fairy") ? "small" : "big"] += t.name === "bunk bed" ? 2 : 1;
  }
  return out;
};
const bedFor = (folk: Folk) => (folk === "fairy" ? "small" : "big");
const RANK: Record<SkyTied["tie"], number> = {
  keeps: 0,
  owns: 1,
  works: 2,
  lives: 3,
  visits: 4,
};
