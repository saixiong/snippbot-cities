/**
 * The rooms the twenty-five places are known for, each made for that place alone. From outside one sees what a
 * machine does to the city; in here one sees what it does to the people who have to stand next to it.
 * A room is `w` wide and `d` deep, with its back wall at -z. Nothing in it reaches out of that.
 */
import { choose, dice } from "./base";
import * as g from "./gear";
import * as h from "./gear4";
import type { About, Plan, Stand } from "./inside";
import type { Kit, V3 } from "./kit";
import { shade } from "./rock";

const { BRASS, COPPER, HOT, IRON, RUST, VERDIGRIS, WHITE_HOT } = h;
const TAU = Math.PI * 2;
const GLASS = [
  "#5fe8c8",
  "#ff8ac8",
  "#ffc85a",
  "#7fb0ff",
  "#c89aff",
  "#a8f05a",
];
const put = (k: Kit, x: number, z: number, yaw: number, draw: () => void) =>
  k.at(x, 0, z, yaw, draw);
/** So many of something round a middle, each with its back to it. */
const ring = (
  k: Kit,
  many: number,
  r: number,
  from: number,
  draw: (i: number, a: number) => void,
) => {
  for (let i = 0; i < many; i++) {
    const a = from + (i / many) * TAU;
    put(k, Math.sin(a) * r, Math.cos(a) * r, a, () => draw(i, a));
  }
};
/** Somebody who stands on a ring and looks at its middle. */
const inwards = (r: number, a: number): Stand => [
  Math.sin(a) * r,
  Math.cos(a) * r,
  a + Math.PI,
];

export const DENS: Record<string, (a: About) => Plan> = {
  /** Two levers, one for each wheel, and a small pair of wheels that shows what the big ones do. */
  dippers: ({ s, seed }) => ({
    ...{ w: 9.4, d: 9.4, round: true, floor: "plates", wall: "#7f8f8a" },
    posts: [
      [-1.9, 1.9, Math.PI],
      [1.9, 1.9, Math.PI],
      [s * 2.9, -0.4, s * -1.6],
      [0, 3, Math.PI],
      [s * -3.3, 0.9, s * 1.2],
    ],
    seats: [
      [s * 3.5, 1.4, s * -1.8],
      [s * 1, 3.9, 3.1],
      [s * -1.1, 3.9, 3.1],
      [s * -2.4, 3, 2.4],
      [s * 2.6, 2.9, -2.4],
    ],
    draw(k) {
      k.thing("model of the wheels", () => {
        k.drum("plain", 0, 0, -0.6, 1.9, 0.5, 20, "#6d5a4e");
        k.hoop("gold", 0, 0.5, -0.6, 1.9, 0.05, BRASS, false, 32);
        k.drum("glow", 0, 0.5, -0.6, 1.1, 0.03, 20, "#c8401a");
        for (const x of [-1.62, 1.62])
          k.beam("metal", [x, 0.5, -0.6], [x, 3.9, -0.6], 0.07, IRON, 6);
        k.box("metal", 0, 2.02, -0.6, 3.3, 0.09, 0.16, IRON);
        k.box("metal", 0, 3.85, -0.6, 3.4, 0.12, 0.2, IRON);
        h.fall(k, 0, -0.6, 3.85, 0.55, 0.13);
        for (const x of [-0.88, 0.88])
          k.at(x, 2.06, -0.6, 0, () => {
            k.gear("gold", 0.7, 0.05, 20, x < 0 ? BRASS : COPPER, 6);
            for (let i = 0; i < 10; i++) {
              const a = (i / 10) * TAU;
              const at: V3 = [Math.cos(a) * 0.7, Math.sin(a) * 0.7, 0.12];
              k.box("metal", at[0], at[1] - 0.09, at[2], 0.16, 0.18, 0.2, RUST);
              if (x * Math.sin(a) < 0.1)
                k.box(
                  "glow",
                  at[0],
                  at[1] + 0.08,
                  at[2],
                  0.12,
                  0.03,
                  0.15,
                  HOT,
                );
            }
          });
      });
      for (const x of [-1.9, 1.9])
        put(k, x, 1.05, 0, () => h.lever(k, 1.8, x < 0 ? 0.35 : -0.35));
      put(k, 0, 1.75, 0, () => {
        k.box("plain", 0, 0, 0, 1.9, 0.9, 0.5, "#b39c80", 0, 0.92);
        for (const x of [-0.6, 0, 0.6])
          k.at(x, 0.98, 0, Math.PI, () => {
            k.at(0, 0.14, 0, 0, () => h.dial(k, 0.24, x * 2));
          });
      });
      put(k, s * -3.1, -1.7, s * 1.05, () =>
        g.pigeonholes(k, 1.8, 2, g.scroll, seed),
      );
      put(k, s * 3.2, -1.5, s * -1.1, () => g.board(k, 1.7, seed));
      put(k, s * -4, 0.4, s * 1.57, () => g.bench(k, 1.5));
      put(k, s * 3.9, 0.2, s * -1.57, () => g.desk(k, seed));
      // One listens to the wheels through these.
      k.thing("speaking horns", () => {
        k.box("plain", 0, 0, -4.4, 2.6, 1, 0.24, "#6d5a4e");
        for (const x of [-0.9, 0, 0.9])
          k.at(x, 0, -4.25, 0, () => h.horn(k, 1.7 + Math.abs(x) * 0.3, 0.3));
      });
      put(k, s * -2, 4, 2.6, () => g.stool(k));
      put(k, s * 2, 4, -2.6, () => g.stool(k));
      put(k, s * 0.1, -3.4, 0, () => g.hanging(k, 5, 0.4));
    },
  }),

  /** What the lip catches comes in at the top, and both arms want the bigger half. */
  highpot: ({ s, seed }) => ({
    ...{ w: 11, d: 8, floor: "plates", floors: ["#5d5654", "#4d4748"] },
    wall: "#74463e",
    posts: [
      [s * -3.2, -1.4, s * -0.9],
      [s * 3.2, -1.4, s * 0.9],
      [0, 0.1, Math.PI],
      [s * -1.3, 2.9, 2.9],
      [s * 4.6, 0.5, s * -1.4],
    ],
    seats: [
      [-3.1, 3, 1.8],
      [3.1, 3, -1.8],
      [s * 1.2, 2.9, 3.1],
      [-4.5, 1, 1.6],
      [2.6, 0.7, -2.2],
    ],
    draw(k) {
      k.thing("dividing bowl", () => {
        k.drum("plain", 0, 0, -2.2, 1.3, 0.5, 8, "#35313a");
        k.lathe(
          "metal",
          ...([0, 0.5, -2.2] as const),
          [
            [0.5, 0],
            [0.4, 0.5],
            [1.15, 1.1],
            [1.35, 1.6],
            [1.15, 1.6],
          ],
          ...([18, "#5d5054"] as const),
        );
        k.drum("glow", 0, 1.95, -2.2, 1.2, 0.08, 18, HOT);
        // A blade in the middle of it, which is what all the talk is about.
        k.box("metal", 0, 1.7, -2.2, 0.1, 0.85, 2.3, "#c8d2e6");
        for (const x of [-1, 1])
          h.tusk(
            k,
            [x * 0.9, 1.9, -1.1],
            [x * 1.3, 2.3, -0.8],
            [x * 1.2, 2.9, -0.8],
            0.14,
          );
        k.tube(
          "metal",
          [
            [0, 5.1, -3.8],
            [0, 4.6, -3.2],
            [0, 4.3, -2.5],
          ],
          [0.4, 0.4, 0.3],
          ...([IRON, 10] as const),
        );
        h.fall(k, 0, -2.3, 4.3, 2, 0.17);
      });
      for (const x of [-1, 1]) {
        k.thing("arm trough", () =>
          h.trough(
            k,
            [
              [x * 1.3, 1.75, -2.2],
              [x * 3.3, 1.5, -2.5],
              [x * 5.25, 1.3, -2.8],
            ],
            0.5,
          ),
        );
        // Each arm has a gate, a colour, and somebody who turns the wheel back when nobody looks.
        k.thing("arm gate", () => {
          for (const z of [-3.1, -1.9])
            k.box("metal", x * 3.3, 0, z, 0.2, 3.3, 0.16, IRON);
          k.box("metal", x * 3.3, 3.2, -2.5, 0.3, 0.2, 1.5, RUST);
          k.box("metal", x * 3.3, 1.95, -2.5, 0.1, 0.9, 0.9, "#8a7f86");
          k.beam(
            "gold",
            [x * 3.3, 2.8, -2.5],
            [x * 3.3, 3.7, -2.5],
            0.05,
            BRASS,
            6,
          );
          k.at(x * 3.3, 2.4, -1.72, 0, () =>
            h.valve(k, 0.42, x < 0 ? "#d9862e" : "#4f8ab0"),
          );
        });
        put(k, x * 4.7, -3.95, 0, () =>
          g.banner(k, 4.4, x < 0 ? "#d9862e" : "#3a6a8a"),
        );
      }
      // Who had more, since the city was built.
      k.thing("tally wall", () => {
        k.box("plain", 0, 2.6, -3.95, 3.2, 1.9, 0.08, "#241c1e");
        for (const x of [-1, 1])
          for (let i = 0; i < 14; i++)
            k.box(
              "plain",
              ...([
                x * (0.25 + (i % 7) * 0.17),
                3.55 - Math.floor(i / 7) * 0.7,
                -3.89,
              ] as const),
              ...([0.035, 0.42, 0.02, x < 0 ? "#f0a93a" : "#7fc8ff"] as const),
            );
      });
      put(k, 0, 1.6, 0, () => {
        g.table(k, 3, 1.1);
        g.scroll(k, -0.9, 0.84, 0, seed);
        g.scroll(k, 0.9, 0.84, 0.1, seed + 3);
        k.box("gold", 0, 0.84, 0, 0.1, 0.6, 0.1, BRASS);
        k.beam("gold", [-0.5, 1.4, 0], [0.5, 1.48, 0], 0.03, BRASS, 5);
        for (const x of [-0.5, 0.5])
          k.drum("gold", x, 1.08, 0, 0.17, 0.05, 10, COPPER);
      });
      for (const x of [-1, 1]) {
        put(k, x * 3.5, 2.2, -x * 1.57, () =>
          g.bench(k, 1.9, x < 0 ? "#6a4428" : "#2f4a5a"),
        );
        put(k, x * 4.7, 3.3, -x * 0.5, () => g.lamp(k));
      }
      put(k, s * -5.1, -0.2, s * 1.57, () => g.rack(k, 1.7, seed));
      put(k, s * 5.1, 1.2, s * -1.57, () => g.gong(k, 0.55));
    },
  }),

  /** The other end of the hammers: the tails go up when the heads go down. */
  hammers: ({ s, seed }) => ({
    ...{ w: 13, d: 7.2, floor: "plates", wall: "#84504a" },
    posts: [
      [-2.2, -0.2, -1.3],
      [2.2, -0.2, 1.3],
      [s * 5.6, -0.4, s * -1.4],
      [s * -5.4, 0.4, s * 1.2],
      [0, 1.1, Math.PI],
    ],
    seats: [
      [-4.4, 2.6, 2.9],
      [-1.5, 2.9, 3.1],
      [1.5, 2.9, 3],
      [4.3, 2.8, -2.9],
      [s * 5.7, 1.4, s * -2],
    ],
    draw(k) {
      k.thing("cam shaft", () => {
        k.beam(
          "metal",
          [-6.2, 3.5, -2.7],
          [6.2, 3.5, -2.7],
          0.2,
          "#8a6a55",
          10,
        );
        for (const x of [-6.1, -2, 2, 6.1]) {
          k.box("metal", x, 0, -2.75, 0.3, 3.4, 0.34, IRON);
          k.box("metal", x, 3.3, -2.7, 0.44, 0.44, 0.6, RUST);
        }
        for (const x of [-5.2, 5.2])
          k.at(x, 3.5, -2.7, Math.PI / 2, () =>
            k.gear("metal", 0.95, 0.14, 14, x < 0 ? BRASS : COPPER, 5),
          );
      });
      for (const [i, x] of [-4, 0, 4].entries())
        k.thing("trip hammer", () => {
          const up = [0.5, 0.05, 0.28][i];
          k.at(
            x,
            3.5,
            -2.7,
            i * 0.7,
            () =>
            k.lathe("metal", 0, -0.2, 0, [[0.3, 0], [0.62, 0.2], [0.3, 0.4]], 5, "#57525e"), // prettier-ignore
          );
          for (const e of [-0.42, 0.42])
            k.beam(
              "metal",
              [x + e, 0, -1.6],
              [x + e, 2.1, -1.6],
              0.11,
              IRON,
              6,
            );
          k.beam(
            "metal",
            [x - 0.5, 1.85, -1.6],
            [x + 0.5, 1.85, -1.6],
            0.09,
            BRASS,
            7,
          );
          // The beam tips over its pin: high in front is low behind.
          const Y = (z: number) => 1.85 + (z + 1.6) * up;
          k.beam(
            "plain",
            [x, Y(-2.9), -2.9],
            [x, Y(0.25), 0.25],
            0.15,
            "#5c5348",
            6,
          );
          k.box("metal", x, Y(0.1) - 0.55, 0.12, 0.62, 0.8, 0.62, "#57525e");
          k.box("metal", x, Y(0.1) - 0.4, 0.12, 0.68, 0.14, 0.68, RUST);
          k.drum("metal", x, 0, 0.12, 0.44, 0.75, 8, "#4d4a55", 0, 0.8);
          k.box("metal", x, 0.75, 0.12, 0.84, 0.16, 0.6, IRON);
          k.box("glow", x, 0.91, 0.12, 0.6, 0.1, 0.26, "#ffb45a");
        });
      put(k, s * -6, -0.7, s * 1.57, () => g.forge(k, 1.5));
      put(k, s * 6.05, 0.5, s * -1.57, () => g.rack(k, 1.8, seed));
      // For the ears. There is always one pair too few.
      k.thing("ear warmers", () => {
        k.box("plain", 0, 1.7, -3.5, 3, 0.14, 0.1, "#35313a");
        for (let i = 0; i < 6; i++)
          if (i !== 4)
            k.at(-1.25 + i * 0.5, 1.5, -3.4, 0, () => {
              k.hoop("metal", 0, 0, 0, 0.15, 0.02, IRON, true, 12, 0.5);
              for (const x of [-0.15, 0.15])
                k.ball("plain", x, -0.03, 0, 0.09, choose(["#c8342e", "#d9862e", "#3a4a6a"], i + seed), 7); // prettier-ignore
            });
      });
      k.thing("quenching trough", () => {
        k.box("metal", s * 2.9, 0, 2, 2.6, 0.62, 0.9, IRON);
        k.box("water", s * 2.9, 0.5, 2, 2.4, 0.08, 0.7, "#4fb0b8");
        for (const x of [-0.7, 0.2])
          k.beam("metal", [s * 2.9 + x, 0.3, 2], [s * 2.9 + x + 0.3, 1.3, 2.2], 0.04, "#a8a0a8", 5); // prettier-ignore
      });
      k.thing("finished plates", () => {
        for (let i = 0; i < 7; i++)
          k.at(
            s * -3 + (dice(i + seed) - 0.5) * 0.14,
            i * 0.09,
            2.1,
            dice(i) * 0.5,
            () =>
            k.box("metal", 0, 0, 0, 1.3, 0.08, 0.9, i > 5 ? "#8a4a34" : shade("#6d6470", 0.9 + dice(i) * 0.3)), // prettier-ignore
          );
      });
      put(k, 0, 2.2, 0, () => g.bench(k, 2.2));
      put(k, s * 5.7, 2.9, 0, () => g.barrel(k, "#5a4a48", true));
      put(k, s * -5.6, 2.8, 0.4, () => g.stool(k));
    },
  }),

  /** What the jaws have done falls out here. Trolls put it on three heaps: iron, gold and lunch. */
  crusher: ({ s, seed }) => ({
    ...{ w: 10.8, d: 6.8, floor: "slabs", wall: "#8a8478" },
    posts: [
      [-1.5, 0.75, Math.PI],
      [1.3, 0.75, Math.PI],
      [s * 4.3, -0.5, s * -1.5],
      [s * -4.4, 0.4, s * 1.4],
      [s * 0.2, 2.9, Math.PI],
    ],
    seats: [
      [s * -2.9, 2.9, 2.7],
      [s * 1.7, 2.8, -2.9],
      [s * 4.6, 1.9, -2],
      [s * -4.6, 1.8, 1.8],
      [s * 3.1, 0.7, -2.8],
    ],
    draw(k) {
      k.thing("jaws", () => {
        for (const x of [-1.9, 1.9])
          k.box("plain", x, 0, -2.7, 0.7, 3.3, 1.1, "#5f5b58", 0, 0.9);
        k.box("plain", 0, 2.95, -2.7, 4.2, 0.3, 1.1, "#77706c");
        for (const x of [-0.68, 0.68]) {
          k.beam(
            "metal",
            [x, 2.25, -3.2],
            [x, 2.25, -2.2],
            0.44,
            "#6d6470",
            14,
          );
          for (let i = 0; i < 9; i++)
            for (const z of [-3, -2.7, -2.4]) {
              const a = (i / 9) * TAU + z;
              k.tube(
                "metal",
                [
                  [x + Math.cos(a) * 0.4, 2.25 + Math.sin(a) * 0.4, z],
                  [x + Math.cos(a) * 0.66, 2.25 + Math.sin(a) * 0.66, z],
                ],
                [0.12, 0.02],
                ...(["#a8a0a8", 4] as const),
              );
            }
        }
        for (let i = 0; i < 9; i++)
          k.ball("plain", (dice(i) - 0.5) * 0.7, 1.75 - i * 0.09, -2.5 + dice(i * 3) * 0.3, 0.11, "#8a7a70", 5); // prettier-ignore
      });
      k.thing("sorting belt", () => {
        for (const x of [-3.2, -1.1, 1.1, 3.2])
          for (const z of [-1.1, 0.0])
            k.box("plain", x, 0, z, 0.34, 0.62, 0.24, "#5f5b58");
        k.box("plain", 0, 0.6, -0.55, 7, 0.16, 1.3, "#4a3a34");
        for (const x of [-3.5, 3.5])
          k.beam("metal", [x, 0.66, -1.25], [x, 0.66, 0.15], 0.2, IRON, 10);
        for (let i = 0; i < 22; i++)
          k.ball(
            i % 7 === 3 ? "gold" : "plain",
            ...([
              -3.2 + i * 0.3,
              0.86,
              -0.55 + (dice(i + seed) - 0.5) * 0.8,
            ] as const),
            0.11 + dice(i * 3) * 0.1,
            choose(["#8a6a5a", "#5f6a80", "#a8743c", "#77706c"], i * 5 + seed),
            6,
          );
      });
      // The third box is the one the trolls watch.
      for (const [i, x] of [-4.4, -2.9, 4.4].entries())
        k.thing("sorting box", () =>
          k.at(s * x, 0, -2.5, 0, () => {
            k.box(
              "plain",
              0,
              0,
              0,
              1.3,
              0.8,
              1.3,
              ["#5d6a70", "#8a6a3a", "#8a7458"][i],
              0,
              1.08,
            );
            for (let j = 0; j < 7; j++)
              k.ball(
                i === 1 ? "gold" : "plain",
                (dice(j + i * 9) - 0.5) * 0.9,
                0.86,
                (dice(j * 3 + i) - 0.5) * 0.9,
                0.24,
                ["#6f7a88", BRASS, "#c9a27a"][i],
                6,
              );
          }),
        );
      put(k, s * -1.5, 2, 0, () => {
        g.round(k, 0.7, 0.72);
        // Lunch, with a bite out of it.
        k.ball("plain", 0, 0.92, 0, 0.3, "#c9a27a", 9, 0.8);
        k.ball("plain", 0.2, 1.02, 0.16, 0.13, "#7a5548", 6);
        g.mug(k, -0.42, 0.72, 0.2, 1.6);
      });
      put(k, s * 0.4, 2, 0, () => g.stool(k));
      put(k, s * 3.2, 2.4, s * -1.2, () => g.cart(k));
      put(k, s * -3.9, 2.6, 0, () => g.stool(k));
      put(k, s * 5, 0.8, s * -1.57, () => g.bench(k, 1.7));
      put(k, s * -4.9, -0.7, s * 1.57, () =>
        g.shelves(k, 1.4, 1.9, g.gem, seed),
      );
      put(k, s * 4.9, 2.9, 0, () => g.lamp(k));
    },
  }),

  /** One floor under the fire. The lava that comes through is let into the pot, and out of it runs iron. */
  smelter: ({ s, seed }) => ({
    ...{ w: 12.4, d: 11.6, floor: "plates", floors: ["#54494a", "#463d40"] },
    wall: "#5f4a52",
    posts: [
      [s * -2.5, 0.6, s * 1.9],
      [s * 2.5, 0.6, s * -1.9],
      [s * -3.9, -3.1, s * 0.6],
      [s * 4.2, -2.6, s * -0.9],
      [s * 1.2, 4.9, 3],
    ],
    seats: [
      [-4.6, 3.4, 2.3],
      [4.6, 3.4, -2.3],
      [s * -3, 4.5, 2.6],
      [s * 5.3, 0.8, s * -1.6],
      [s * -5.3, 0.4, s * 1.6],
    ],
    draw(k) {
      put(k, 0, -1.6, 0, () => h.pit(k, 2.1, 0.45, 0.2));
      put(k, 0, -1.6, 0, () => h.crucible(k, 1.1, 0.75));
      k.thing("lava pipe", () => {
        k.tube(
          "metal",
          [
            [0, 5.3, -4.4],
            [0, 5, -3],
            [0, 4.6, -2],
          ],
          [0.55, 0.5, 0.36],
          ...([RUST, 12] as const),
        );
        for (const x of [-1, 1]) {
          k.beam(
            "metal",
            [x * 1.9, 0, -4.5],
            [x * 1.1, 5, -4.2],
            0.13,
            IRON,
            6,
          );
          h.tusk(
            k,
            [x * 0.4, 4.7, -2],
            [x * 0.9, 4.3, -1.6],
            [x * 0.6, 3.7, -1.5],
            0.13,
          );
        }
        h.fall(k, 0, -1.8, 4.6, 2.15, 0.2);
      });
      // Out of the pot, over the kerb and into the moulds.
      k.thing("pouring trough", () =>
        h.trough(
          k,
          [
            [0, 1.3, -0.5],
            [0, 0.95, 1.1],
            [0, 0.5, 2.3],
            [0, 0.5, 3],
          ],
          0.4,
        ),
      );
      k.thing("moulds", () => {
        for (let i = 0; i < 5; i++)
          for (const x of [-1, 1]) {
            const [a, z] = [x * (0.75 + (i % 3) * 0.86), i < 3 ? 2.3 : 3.2];
            k.box("metal", a, 0, z, 0.72, 0.26, 0.62, IRON);
            const cold = i + (x > 0 ? 1 : 0) > 3;
            k.box(
              cold ? "metal" : "glow",
              ...([a, 0.24, z, 0.54, 0.05, 0.42] as const),
              cold ? "#8a7f86" : i % 2 ? HOT : WHITE_HOT,
            );
          }
      });
      for (const x of [-1, 1]) {
        put(k, x * 3.6, -1.6, 0, () =>
          h.bellows(k, 0.85, 2.4, x > 0 ? 1 : 0.6),
        );
        k.thing(
          "blast pipe",
          () =>
          h.pipe(k, [[x * 2.9, 0.7, -1.6], [x * 2.1, 0.9, -1.6], [x * 1.1, 1.2, -1.6]], 0.13, IRON), // prettier-ignore
        );
        put(k, x * 5.3, 2.1, -x * 1.57, () => g.bench(k, 1.7));
        put(k, x * 2.2, -5.2, 0, () => g.banner(k, 4.6, "#c8342e"));
      }
      put(k, s * -4.9, -4.4, s * 0.7, () => g.rack(k, 2, seed));
      put(k, s * 4.7, -4.4, 0, () => g.ore(k, 1.05, seed));
      k.thing("ingots", () => {
        for (let i = 0; i < 12; i++)
          k.box(
            "metal",
            s * -4.9 + (i % 3) * 0.42 + (Math.floor(i / 6) % 2) * 0.1,
            Math.floor(i / 3) * 0.2,
            4.5 + (Math.floor(i / 3) % 2) * 0.05,
            ...([
              0.36,
              0.18,
              0.85,
              shade("#8f97a4", 0.8 + dice(i) * 0.4),
              0,
              0.85,
            ] as const),
          );
      });
      put(k, s * 3.5, 4.9, s * -0.6, () => g.anvil(k));
      put(k, s * 5.6, -1.6, 0, () => g.barrel(k));
    },
  }),

  /** One wheel is as high as three gnomes and half of it is under the floor. All others are cut from it. */
  cutter: ({ s, seed }) => ({
    ...{ w: 16.4, d: 9.2, floor: "planks", wall: "#7c5f70" },
    posts: [
      [s * 2.4, -0.9, s * -2.4],
      [s * -2.5, -0.9, s * 2.4],
      [-5.6, -1.9, -1],
      [5.8, -1.9, 1],
      [s * -3.6, 2.2, 0],
      [s * 3.7, 2.2, 0],
    ],
    seats: [
      [-1.2, 1.5, 2.9],
      [1.1, 1.6, -2.9],
      [s * 6.6, 1.5, s * -1.4],
      [s * -6.7, 1.4, s * 1.4],
      [s * 0.2, 3.9, 3.1],
    ],
    draw(k) {
      k.thing("great wheel", () =>
        k.at(0, 0, -2.2, 0, () => {
          h.sunkGear(k, 3.3, 1.9, "#b8864a", 0.2);
          for (const x of [-1, 1])
            k.beam(
              "metal",
              [x * 1.1, 0, -0.7],
              [x * 0.1, 1.5, -0.4],
              0.12,
              IRON,
              6,
            );
          k.beam("metal", [0, 1.4, -0.8], [0, 1.4, 0.6], 0.16, IRON, 8);
        }),
      );
      k.thing("cutting arm", () => {
        k.drum("metal", s * 4.2, 0, -2.4, 0.5, 0.4, 12, VERDIGRIS);
        k.beam(
          "metal",
          [s * 4.2, 0.3, -2.4],
          [s * 4.2, 4.3, -2.4],
          0.18,
          VERDIGRIS,
          8,
        );
        k.beam(
          "metal",
          [s * 4.4, 4.2, -2.4],
          [s * 2.3, 4.5, -2.2],
          0.15,
          VERDIGRIS,
          8,
        );
        k.at(s * 2.2, 4.1, -2.2, Math.PI / 2, () =>
          k.gear("metal", 0.42, 0.04, 22, "#d8dae6", 3),
        );
        for (let i = 0; i < 9; i++)
          k.ball("glow", s * 2.1 + (dice(i) - 0.5) * 0.7, 3.6 - i * 0.2, -2 + dice(i * 3) * 0.5, 0.05, WHITE_HOT, 5); // prettier-ignore
      });
      // Every size there is, from a cart wheel to a pea. Nobody has seen the smallest.
      k.thing("wall of wheels", () => {
        for (const x of [-1, 1]) {
          k.box("plain", x * 5.7, 0, -4.4, 4.2, 5, 0.12, "#4a4048");
          for (let i = 0; i < 9; i++) {
            const r = 0.62 * 0.8 ** i;
            const [a, y] = [(i % 3) - 1, 4.2 - Math.floor(i / 3) * 1.25];
            k.at(
              x * 5.7 + a * 1.3,
              y,
              -4.26,
              i,
              () =>
              k.gear("gold", r, Math.max(0.02, r * 0.12), Math.max(7, Math.round(r * 24)), choose([BRASS, COPPER, "#9aa0a8"], i + x), 5), // prettier-ignore
            );
          }
          k.box("plain", x * 5.7, 0, -4.1, 4.2, 0.9, 0.5, "#b39c80");
          for (let i = 0; i < 10; i++)
            for (const y of [0.15, 0.5]) {
              k.box(
                "plain",
                x * 5.7 - 1.85 + i * 0.41,
                y,
                -3.84,
                0.35,
                0.28,
                0.03,
                "#9a6a48",
              );
              k.ball(
                "gold",
                x * 5.7 - 1.85 + i * 0.41,
                y + 0.14,
                -3.81,
                0.03,
                BRASS,
                5,
              );
            }
        }
      });
      for (const x of [-1, 1])
        put(k, x * 3.7, 0.9, 0, () => g.workbench(k, 2.6, g.cog, seed + x));
      // Whoever made a tooth too many can see it here, much bigger.
      k.thing("magnifying glass", () => {
        k.drum("gold", s * 6.6, 0, 0, 0.4, 0.1, 12, BRASS);
        k.beam("gold", [s * 6.6, 0, 0], [s * 6.6, 1.5, 0], 0.05, BRASS, 6);
        k.at(s * 6.6, 2.1, 0, s * -1, () => {
          k.hoop("gold", 0, 0, 0, 0.62, 0.07, BRASS, true, 26);
          k.pane("glass", 0, 0, 0, 0.6, "#cfeaff", 26);
        });
      });
      k.thing("hanging wheel", () => {
        k.beam("metal", [-7.8, 5.6, 1.9], [7.8, 5.6, 1.9], 0.12, IRON, 6);
        h.chain(k, [s * -5, 5.6, 1.9], [s * -5, 3.9, 1.9]);
        k.at(s * -5, 3, 1.9, 0.6, () =>
          k.gear("metal", 0.95, 0.12, 16, COPPER, 6),
        );
      });
      put(k, s * -7.4, 3, s * 1.57, () => g.gearwork(k, 0.8, seed));
      put(k, s * 7.5, 2.9, s * -1.57, () => g.board(k, 1.9, seed));
      for (const x of [-1.5, 1.6]) put(k, x, 3.2, x, () => g.stool(k));
      put(k, 0, 3, 0, () => {
        g.round(k, 0.7);
        g.mug(k, 0.3, 0.8, 0.1);
        g.cog(k, -0.2, 0.8, 0, seed);
        g.mug(k, -0.3, 0.8, -0.3);
      });
      for (const x of [5.1, 5.8])
        put(k, s * x, 3.8, x, () => g.barrel(k, "#9aa0a8"));
    },
  }),

  /** Two chests that breathe for everybody. In here one breathes with them, whether one wants to or not. */
  lungs: ({ s, seed }) => ({
    ...{ w: 11, d: 8.4, floor: "planks", wall: "#8a4f50" },
    posts: [
      [0, -1.2, 0],
      [-1.7, -2.6, 0.6],
      [1.7, -2.6, -0.6],
      [s * 4.6, 1.9, s * -1.5],
      [s * -1.2, 3.4, 2.9],
    ],
    seats: [
      [-1.5, 1.6, 2],
      [1.5, 1.6, -2],
      [s * -4.4, 2.2, s * 1.5],
      [s * 1.4, 3.4, -2.9],
      [s * -3, 3.3, 2.4],
    ],
    draw(k) {
      // One is always in when the other is out.
      for (const x of [-1, 1]) {
        put(k, x * 3.7, -0.9, 0, () =>
          h.bellows(k, 1.5, 4.4, x * s > 0 ? 1 : 0.62),
        );
        k.thing("wind pipe", () =>
          h.pipe(
            k,
            [
              [x * 3.7, x * s > 0 ? 4.3 : 3, -0.9],
              [x * 3.7, 5.4, -0.9],
              [x * 2.4, 5.9, -2],
              [0, 5.9, -3],
            ],
            0.3,
            BRASS,
          ),
        );
      }
      k.thing("big windpipe", () => {
        h.pipe(k, [[0, 0, -3.4], [0, 5.2, -3.4], [0, 5.9, -3]], 0.6, VERDIGRIS); // prettier-ignore
        for (const y of [0.4, 1.6, 2.8, 4])
          k.hoop("gold", 0, y, -3.4, 0.62, 0.06, BRASS, false, 20);
        k.at(0, 2.2, -2.72, 0, () => h.dial(k, 0.42, 0.2));
      });
      // A mouth for each part of the city. The ribbons say which of them gets any.
      k.thing("air mouths", () => {
        for (const [i, x] of [-4.7, -3.4, -2.1, 2.1, 3.4, 4.7].entries()) {
          k.box("plain", x, 0, -4, 0.9, 1.1, 0.3, "#6d5a4e");
          k.at(x, 0, -3.85, 0, () =>
            h.horn(k, 1.75, 0.34, i % 2 ? COPPER : BRASS),
          );
          const c = choose(
            ["#e8c65a", "#4fa8c9", "#e07a4a", "#9a7ad0"],
            i + seed,
          );
          for (const e of [-0.1, 0.1])
            k.tube(
              "plain",
              [
                [x + e, 1.75, -3.62],
                [x + e * 1.6, 1.86, -3.3],
                [x + e * 2.4, 1.66, -3],
                [x + e * 3, i === 4 ? 1.2 : 1.8, -2.75],
              ],
              [0.035, 0.05, 0.045, 0.01],
              ...([c, 4] as const),
            );
        }
      });
      k.thing("wind gauge", () => {
        k.drum("gold", 0, 0, 0.7, 0.6, 0.12, 16, BRASS);
        k.beam("gold", [0, 0, 0.7], [0, 2.7, 0.7], 0.06, BRASS, 7);
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * TAU + 0.4;
          const [x, z] = [Math.sin(a) * 0.95, 0.7 + Math.cos(a) * 0.95];
          k.beam("gold", [0, 2.6, 0.7], [x, 2.6, z], 0.03, BRASS, 5);
          k.ball("metal", x, 2.6, z, 0.24, choose([COPPER, "#7fd0c0"], i), 9);
        }
        k.hoop("gold", 0, 1.5, 0.7, 0.4, 0.03, BRASS, false, 20);
      });
      for (const x of [-1, 1])
        put(k, x * 2.3, 2.3, -x * 1.2, () => g.armchair(k));
      put(k, s * 5, 2.9, s * -1.57, () => g.desk(k, seed));
      put(k, s * -5, 3.1, s * 1.57, () => g.potted(k, 1.5, seed));
      put(k, s * -4.6, 1.4, s * 0.6, () => g.potted(k, 1, seed + 3));
      put(k, 0, 2.6, 0, () => {
        g.round(k, 0.6);
        k.lathe("gold", 0, 0.8, 0, [[0.2, 0], [0.05, 0.1], [0.05, 0.4], [0.16, 0.6]], 10, BRASS); // prettier-ignore
      });
    },
  }),

  /** Two holes that go through the stone. In one hangs what came up, in the other the rope. */
  hoist: ({ s, seed }) => ({
    ...{ w: 13.2, d: 7, floor: "slabs", wall: "#a59d90" },
    posts: [
      [0, 0.5, Math.PI],
      [s * -1.1, -1.9, 0],
      [s * 5.4, -0.8, s * -1.2],
      [-3.9, 1.3, 2.4],
      [3.9, 1.3, -2.4],
    ],
    seats: [
      [s * -5.6, 1, s * 1.5],
      [s * -4.6, 2.8, 2.6],
      [s * -1.6, 2.8, 2.9],
      [s * 1.7, 2.8, -2.9],
      [s * 5.7, 2, s * -2],
    ],
    draw(k) {
      for (const x of [-2.4, 2.4]) {
        const up = x * s > 0;
        k.thing("shaft", () => {
          put(k, x, -0.6, 0, () => {
            for (let i = 0; i < 12; i++)
              k.at(
                0,
                0,
                0,
                (i / 12) * TAU,
                () =>
                k.box("plain", 0, 0, 1.36, 0.7, 0.34, 0.3, shade("#8a8478", 0.8 + dice(i + x) * 0.4)), // prettier-ignore
              );
            k.drum("plain", 0, 0.02, 0, 1.24, 0.03, 20, "#120a0a");
            k.drum("glow", 0, 0.05, 0, 0.5, 0.02, 14, "#7a2408");
            h.round(k, 1.55, 0.75, 0.95, RUST);
          });
          if (!up) h.chain(k, [x, 4.3, -0.6], [x, 0.1, -0.6], 0.05);
          else {
            // It has come up, with ore, and with whoever sat on the ore.
            h.chain(k, [x, 4.3, -0.6], [x, 2.75, -0.6], 0.05);
            k.box("metal", x, 0.3, -0.6, 1.5, 0.12, 1.5, IRON);
            for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) // prettier-ignore
              k.beam("metal", [x + a * 0.7, 0.4, -0.6 + b * 0.7], [x + a * 0.3, 2.7, -0.6 + b * 0.3], 0.05, RUST, 5); // prettier-ignore
            k.box("metal", x, 0.42, -0.6, 1.36, 0.6, 1.36, RUST);
            for (let i = 0; i < 10; i++)
              k.ball("plain", x + (dice(i) - 0.5), 1.08, -0.6 + (dice(i * 3) - 0.5), 0.24, choose(["#8a6a5a", "#5f6a80", "#a8743c"], i), 6); // prettier-ignore
          }
          k.beam("metal", [x, 4.3, -0.6], [x, 4.3, -2.9], 0.06, IRON, 5);
        });
      }
      k.thing("rope drum", () => {
        for (const x of [-1.5, 1.5])
          k.box("plain", x, 0, -2.9, 0.4, 2.7, 0.9, "#5f5b58", 0, 0.8);
        k.beam("metal", [-1.7, 2.1, -2.9], [1.7, 2.1, -2.9], 0.14, IRON, 8);
        k.beam(
          "plain",
          [-1.2, 2.1, -2.9],
          [1.2, 2.1, -2.9],
          0.62,
          "#a07a4a",
          16,
        );
        for (let i = 0; i < 9; i++)
          k.at(-1.1 + i * 0.27, 2.1, -2.9, Math.PI / 2, () =>
            k.hoop(
              "plain",
              0,
              0,
              0,
              0.63,
              0.06,
              i % 2 ? "#c8b8a0" : "#a8906a",
              true,
              18,
            ),
          );
        for (const x of [-1.25, 1.25])
          k.at(x, 2.1, -2.9, Math.PI / 2, () => k.gear("metal", 0.72, 0.08, 12, RUST, 6)); // prettier-ignore
      });
      // Who is down has their stone on the board. In the evening it had better be empty.
      k.thing("who is down", () => {
        k.box("plain", s * -4.6, 0, -3.2, 2.7, 2.6, 0.24, "#5f5b58");
        for (let i = 0; i < 18; i++) {
          const [x, y] = [
            s * -4.6 - 1.05 + (i % 6) * 0.42,
            0.75 + Math.floor(i / 6) * 0.62,
          ];
          k.ball("plain", x, y + 0.2, -3.06, 0.04, "#2a2022", 5);
          if (dice(i + seed) > 0.4)
            k.drum("plain", x, y - 0.06, -3.02, 0.12, 0.18, 7, choose(["#c9a27a", "#6a8a9a", "#a08a5a"], i)); // prettier-ignore
        }
      });
      put(k, s * 4.6, -3, 0, () => g.shelves(k, 2.4, 2.2, g.lampling, seed));
      put(k, s * -6.2, -0.8, s * 1.57, () => g.rack(k, 1.7, seed));
      put(k, s * 6.1, 0.6, s * -1.57, () => g.bell(k, 0.5));
      k.thing("rails", () => {
        for (const z of [2.0, 2.0 + 0.62])
          k.box("metal", s * 0.4, 0, z, 6.4, 0.06, 0.08, IRON);
        for (let i = 0; i < 12; i++) k.box("plain", s * 0.4 - 3 + i * 0.55, 0, 2.31, 0.16, 0.03, 1.1, "#5c5348"); // prettier-ignore
      });
      put(k, s * 2.8, 2.31, Math.PI / 2, () => g.cart(k));
      put(k, 0, 2.31, Math.PI / 2, () => g.cart(k, "none"));
      put(k, s * -5.8, 2.4, s * 1.57, () => g.bench(k, 1.8));
      put(k, s * 5.4, 3, 0, () => g.sack(k));
    },
  }),

  /** One fire with six mouths. At each somebody blows, and tries not to laugh. */
  glass: ({ seed }) => ({
    ...{ w: 13.4, d: 13.4, round: true, floor: "slabs", wall: "#a3623c" },
    floors: ["#7a5a44", "#6a4c3c"],
    posts: Array.from({ length: 6 }, (_, i) =>
      inwards(3.9, (i / 6) * TAU + 0.5),
    ),
    seats: Array.from({ length: 5 }, (_, i) =>
      inwards(5.1, (i / 5) * TAU + [0.25, 0.25, 0.1, 0.45, 0.25][i]),
    ),
    draw(k) {
      k.thing("glass furnace", () => {
        k.lathe(
          "plain",
          ...([0, 0, 0] as const),
          [
            [1.7, 0],
            [1.75, 1.2],
            [1.4, 2.3],
            [0.7, 3.2],
            [0.45, 5],
            [0, 5],
          ],
          ...([18, "#a5634a"] as const),
        );
        for (const [y, r] of [[0.3, 1.72], [1.75, 1.6], [2.6, 1.18]]) // prettier-ignore
          k.hoop("metal", 0, y, 0, r, 0.06, IRON, false, 26);
        ring(k, 6, 1.68, 0.5, () => {
          k.box("plain", 0, 0.62, 0, 0.92, 0.9, 0.3, "#7a4634");
          k.box("glow", 0, 0.74, 0.14, 0.62, 0.62, 0.04, WHITE_HOT);
        });
      });
      ring(k, 6, 2.6, 0.5, (i) =>
        k.thing("blowing iron", () => {
          // The bubbles, from the first breath to the one breath too many.
          const c = GLASS[(i + seed) % 6];
          const r = [0.16, 0.26, 0.36, 0.48, 0.6, 0.3][i];
          k.beam("metal", [0, 0, 0.35], [0, 1.05, 0.35], 0.05, IRON, 5);
          k.beam("gold", [0, 1.12, -0.5], [0, 1.4, 1.05], 0.035, BRASS, 5);
          k.ball(
            "glass",
            0,
            1.1 - r * 0.2,
            -0.5 - r * 0.3,
            r,
            c,
            14,
            i === 5 ? 1.8 : 1,
          );
          k.ball(
            "glow",
            0,
            1.1 - r * 0.2,
            -0.5 - r * 0.3,
            r * 0.4,
            shade(c, 0.7),
            8,
          );
        }),
      );
      const wall = (a: number, draw: () => void, r = 6.05) =>
        put(k, Math.sin(a) * r, Math.cos(a) * r, a + Math.PI, draw);
      wall(Math.PI, () => g.shelves(k, 2.8, 2.6, g.bottle, seed));
      wall(2.35, () => g.shelves(k, 2.4, 2.2, g.bottle, seed + 7));
      wall(-2.35, () => g.kiln(k, 0.9), 5.5);
      // What broke today will be a bottle again tomorrow.
      wall(1.6, () =>
        k.thing("heap of shards", () => {
          for (let i = 0; i < 26; i++) {
            const [a, q] = [
              dice(i + seed) * TAU,
              Math.sqrt(dice(i * 3)) * 0.95,
            ];
            k.lathe(
              i % 3 ? "glass" : "plain",
              ...([Math.sin(a) * q, 0, Math.cos(a) * q * 0.7] as const),
              [
                [0.2, 0],
                [0.05, 0.3 + (1 - q) * 0.7],
                [0, 0.34 + (1 - q) * 0.7],
              ],
              ...([3, shade(GLASS[i % 6], 0.85)] as const),
              ...([0, a] as const),
            );
          }
        }),
      );
      wall(-1.6, () => g.tub(k, 0.8), 5.6);
      // Floats hang where the smoke can't reach them.
      k.thing("hanging glass", () => {
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * TAU;
          const [r, y] = [3.1 + dice(i + seed) * 1.6, 3.4 + dice(i * 3) * 0.9];
          const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
          k.beam("plain", [x, y, z], [x, 5.1, z], 0.012, "#c8b8a0", 4);
          k.ball("glass", x, y, z, 0.2 + dice(i * 5) * 0.12, GLASS[i % 6], 10);
          k.ball("glow", x, y, z, 0.07, GLASS[i % 6], 6);
        }
        k.hoop("metal", 0, 5.1, 0, 4, 0.04, IRON, false, 34);
      });
      wall(0.75, () => g.bench(k, 1.8), 5.9);
      wall(-0.75, () => g.bench(k, 1.8), 5.9);
      wall(2.9, () => g.lamp(k), 4.9);
    },
  }),

  /** A drop falls, a pan tips, thirteen hours go on by a little. The floor shows what time it is elsewhere. */
  clock: ({ s, seed }) => ({
    ...{ w: 8.6, d: 8.6, floor: "slabs", floors: ["#5b4a3c", "#4f4036"] },
    wall: "#8b8450",
    posts: [
      [s * -1.7, -1.7, s * 0.8],
      [s * 1.9, -1, s * -1.4],
      [s * 0.1, 2.2, Math.PI],
      [s * 3.3, 1.7, s * -1.6],
      [s * -3.3, 0.2, s * 1.5],
    ],
    seats: [
      [-2.6, 2.7, 2.4],
      [2.5, 3.2, -2.6],
      [s * -1.3, 3.6, 2.9],
      [s * 0.9, 3.7, 3.1],
      [s * 3.5, -0.4, s * -1.5],
    ],
    draw(k) {
      // All of them are right, but for other cities.
      k.thing("floor of dials", () => {
        const face = (
          x: number,
          z: number,
          r: number,
          n: number,
          hours: number,
        ) =>
          k.at(x, 0, z, 0, () => {
            k.drum(
              "plain",
              0,
              0,
              0,
              r,
              0.02,
              28,
              choose(["#ffe9c4", "#d8c7a2", "#c9d8b0"], n),
            );
            k.hoop("gold", 0, 0.02, 0, r, 0.045, BRASS, false, 30);
            for (let i = 0; i < hours; i++) {
              const a = (i / hours) * TAU;
              const P = (q: number): V3 => [
                Math.sin(a) * r * q,
                0.03,
                -Math.cos(a) * r * q,
              ];
              k.beam("plain", P(0.78), P(0.92), r * 0.02, "#3a2a24", 4);
            }
            for (const [l, w, m] of [
              [0.7, 0.03, 0.9],
              [0.48, 0.05, 2.3],
            ]) {
              // prettier-ignore
              const a = n * m * 2.1;
              k.beam("plain", [0, 0.035, 0], [Math.sin(a) * r * l, 0.035, -Math.cos(a) * r * l], r * w, "#8a2a24", 4); // prettier-ignore
            }
          });
        face(0, 0, 1.95, 3, 13);
        const at = [[-3, -2.6, 1], [3, -2.5, 0.9], [-3.1, 1.3, 0.85], [3.1, 1.2, 0.95], [-1.9, 3.1, 0.75], [0.2, 3.2, 0.8], [2.1, 3.3, 0.6], [-0.3, -3.1, 0.85]]; // prettier-ignore
        at.forEach(([x, z, r], i) =>
          face(x, z, r, i + seed, 7 + ((i * 3) % 8)),
        );
      });
      k.thing("drip works", () => {
        k.tube("metal", [[0, 5.5, -1], [0, 5.1, -0.4], [0, 4.7, 0]], [0.3, 0.32, 0.12], RUST, 10); // prettier-ignore
        k.ball("glow", 0, 4.52, 0, 0.13, WHITE_HOT, 9, 1.4);
        k.ball("glow", 0, 2.7, 0, 0.11, HOT, 9, 1.5);
        // The pan stands on an arm that turns the first wheel.
        for (const e of [-0.32, 0.32])
          k.beam("metal", [s * 0.8, 0, e], [s * 0.8, 1.7, e], 0.06, IRON, 6);
        k.beam("gold", [s * -0.05, 1.1, 0], [s * 1.9, 2.15, 0], 0.06, BRASS, 6);
        k.lathe("gold", s * -0.1, 0.95, 0, [[0.1, 0], [0.42, 0.14], [0.46, 0.26], [0.38, 0.26]], 14, BRASS); // prettier-ignore
        k.drum("glow", s * -0.1, 1.1, 0, 0.36, 0.04, 14, HOT);
        k.ball("metal", s * 1.95, 2.15, 0, 0.2, IRON, 9);
        k.at(s * 0.8, 1.7, -0.5, 0, () =>
          k.gear("gold", 0.85, 0.07, 13, BRASS, 5),
        );
      });
      k.thing("pendulums", () => {
        k.box("plain", 0, 0, -4.15, 5, 0.3, 0.26, "#4b463c");
        for (const x of [-2.5, 2.5])
          k.box("plain", x, 0, -4.1, 0.16, 4.7, 0.26, "#4b463c");
        k.box("plain", 0, 4.6, -4.1, 5.3, 0.24, 0.34, "#857a5e");
        for (let i = 0; i < 7; i++) {
          const [x, l] = [-2.1 + i * 0.7, 1.3 + i * 0.34];
          const w = Math.sin(i * 1.7 + seed) * 0.16;
          k.beam(
            "gold",
            [x, 4.6, -4],
            [x + w * l * 0.5, 4.6 - l, -4],
            0.025,
            BRASS,
            5,
          );
          k.at(x + w * l * 0.5, 4.6 - l, -3.97, 0, () => {
            k.pane("gold", 0, 0, 0, 0.23, i % 2 ? COPPER : BRASS, 16);
            k.hoop("gold", 0, 0, 0, 0.23, 0.03, BRASS, true, 16);
          });
        }
      });
      put(k, s * -4, -1.1, s * 1.57, () => g.shelves(k, 2, 2.2, g.cog, seed));
      put(k, s * 4, -2.4, s * -1.57, () =>
        g.pigeonholes(k, 1.7, 2.1, g.cog, seed),
      );
      // Whoever counts the drops makes a mark for each. The chalk is the biggest cost of the house.
      k.thing("drop count", () => {
        k.box("plain", s * -4.15, 0.6, 1.9, 0.08, 1.9, 2.2, "#241c1e");
        for (let i = 0; i < 40; i++)
          k.box("plain", s * -4.09, 0.8 + Math.floor(i / 10) * 0.42, 1 + (i % 10) * 0.2, 0.02, 0.28, 0.03, "#e8e0d0"); // prettier-ignore
      });
      put(k, s * 3.9, 2.8, s * -1.57, () => g.desk(k, seed));
      put(k, s * -3.6, 3.7, 0.6, () => g.lamp(k));
    },
  }),

  /** In the middle stands the thing itself. All round it hangs what people think it is for. */
  engine: ({ s, seed }) => ({
    ...{ w: 16.4, d: 8.2, floor: "slabs", wall: "#a5634a" },
    posts: [
      [s * 2.7, 0.5, s * -2.2],
      [s * -2.8, 0.5, s * 2.2],
      [0, 1.9, Math.PI],
      [s * -6.2, -1.9, Math.PI],
      [s * 6, -1.9, Math.PI],
    ],
    seats: [
      [-4.6, 2.5, 2.4],
      [4.6, 2.5, -2.4],
      [s * -1.7, 3.4, 2.9],
      [s * 1.7, 3.4, -2.9],
      [s * 6.9, 1.2, s * -1.6],
      [s * -6.9, 1.2, s * 1.6],
    ],
    draw(k) {
      k.thing("useless engine", () => {
        k.box("plain", 0, 0, -1.1, 5.2, 0.35, 2.5, "#5f5b58");
        k.box("gold", 0, 0.35, -1.1, 4.9, 0.08, 2.2, BRASS);
        k.lathe("metal", -1.1, 0.43, -1.2, [[0.9, 0], [1, 0.3], [1, 2.3], [0.6, 2.8], [0.3, 2.9], [0.3, 3.5], [0.45, 3.6], [0, 3.7]], 18, COPPER); // prettier-ignore
        for (const y of [0.9, 1.7, 2.5])
          k.hoop("gold", -1.1, y, -1.2, 1.02, 0.05, BRASS, false, 24);
        // A small door. It is a door to nothing.
        k.box("plain", -1.1, 0.5, -0.2, 0.5, 0.8, 0.1, "#2f6f78");
        k.ball("gold", -0.95, 0.9, -0.12, 0.04, BRASS, 6);
        k.at(1.25, 1.95, -1.1, 0, () =>
          k.gear("metal", 1.45, 0.16, 20, "#8a6045", 8),
        );
        k.at(2.35, 3.2, -0.95, 0, () =>
          k.gear("gold", 0.5, 0.09, 11, BRASS, 5),
        );
        k.at(0.35, 3.2, -1.3, 0, () =>
          k.gear("metal", 0.6, 0.1, 13, VERDIGRIS, 5),
        );
        h.pipe(k, [[-1.8, 2.4, -1.2], [-2.5, 2.4, -1.2], [-2.5, 4.7, -1.2], [0.6, 4.7, -1.4], [0.6, 4, -1.4], [-0.6, 4, -1.4], [-0.6, 2.6, -1.4]], 0.11, COPPER); // prettier-ignore
        h.pipe(k, [[-1.8, 1.1, -0.7], [-2.3, 1.1, 0], [-1.4, 1.1, 0.1], [-1.4, 0.6, -0.2]], 0.07, VERDIGRIS); // prettier-ignore
        k.lathe("glow", 1.25, 1.95, -0.86, [[0.12, -0.1], [0.12, 0.1], [0, 0.1]], 9, "#7fd0c0"); // prettier-ignore
        // All its strength comes out here, and stirs a cup.
        k.beam("metal", [2.4, 1.2, -0.9], [2.4, 1.2, 0.25], 0.05, "#a8a0a8", 6);
        k.beam(
          "metal",
          [2.4, 1.2, 0.25],
          [2.4, 0.95, 0.25],
          0.03,
          "#a8a0a8",
          5,
        );
        k.drum("plain", 2.4, 0.43, 0.02, 0.3, 0.36, 9, "#b39c80");
        g.mug(k, 2.4, 0.79, 0.2, 1.3);
      });
      // Theories: each board has a red thread to the part that proves it.
      const boards: [number, number, V3][] = [
        [-6.4, 3, [-2.5, 4.4, -1.2]],
        [-3.7, 1.6, [-1.1, 3.5, -0.9]],
        [0, 2.4, [0.35, 3.2, -1.2]],
        [3.7, 1.6, [1.25, 2.6, -1]],
        [6.4, 3, [2.35, 3.2, -0.9]],
      ];
      for (const [i, [x, w, to]] of boards.entries())
        k.thing("theory", () => {
          const y = i === 2 ? 3.4 : 1;
          k.box("plain", x, 0, -3.98, w + 0.1, y, 0.08, "#6d5a4e");
          k.box(
            "plain",
            x,
            y,
            -3.98,
            w,
            1.9,
            0.08,
            choose(["#b88d52", "#7f6a4a", "#96543f"], i),
          );
          k.at(x, 0, -3.93, 0, () => h.papers(k, w - 0.1, y + 0.08, 1.7, Math.round(w * 3.4), seed + i * 11)); // prettier-ignore
          k.beam("plain", [x, y + 1.4, -3.86], to, 0.014, "#c8342e", 4);
        });
      h.railing(k, [[-3.2, 1.2], [-1.2, 1.2]], 0.95, BRASS); // prettier-ignore
      h.railing(k, [[1.2, 1.2], [3.2, 1.2]], 0.95, BRASS); // prettier-ignore
      // The one who explains it stands here. It changes every week.
      put(k, s * -4.6, 0.3, s * 0.7, () =>
        k.thing("lectern", () => {
          k.box("plain", 0, 0, 0, 0.8, 1.1, 0.5, "#b39c80", 0, 0.8);
          k.box("plain", 0, 1.1, 0, 0.9, 0.07, 0.6, "#6d5a4e");
          g.scroll(k, 0, 1.17, 0, seed);
        }),
      );
      for (const x of [-1, 1]) {
        put(k, x * 4.4, 1.7, x * -2.4, () => g.bench(k, 2.2));
        put(k, x * 7.7, 2.7, 0, () => g.lamp(k));
      }
      k.thing("oil cans", () => {
        for (let i = 0; i < 6; i++)
          k.at(
            s * 7.4 - (i % 2) * 0.5 * s,
            0,
            -1.4 + Math.floor(i / 2) * 0.55,
            i,
            () => {
              k.lathe("metal", 0, 0, 0, [[0.2, 0], [0.2, 0.26], [0.06, 0.4], [0.03, 0.62], [0, 0.62]], 10, i % 2 ? COPPER : "#3f8780"); // prettier-ignore
            },
          );
      });
      // Votes: one box for each theory. The box in the middle is for "it is a clock". It is not a clock.
      put(k, 0, 2.9, 0, () =>
        k.thing("ballot boxes", () => {
          g.table(k, 2.6, 0.8);
          for (let i = 0; i < 4; i++) {
            k.box("plain", -0.95 + i * 0.63, 0.84, 0, 0.44, 0.4, 0.4, choose(["#e8c65a", "#4fa8c9", "#e07a4a", "#9a7ad0"], i)); // prettier-ignore
            k.box(
              "plain",
              -0.95 + i * 0.63,
              1.24,
              0,
              0.24,
              0.012,
              0.05,
              "#1f1a1c",
            );
          }
        }),
      );
      put(k, s * -7.6, -0.6, s * 1.57, () =>
        g.shelves(k, 2, 2.4, g.book, seed),
      );
    },
  }),

  /** The last who see it. Seven taps let it go, and everything somebody dropped upstream lies on the shelf. */
  sluice: ({ s, seed }) => ({
    ...{ w: 9, d: 7.8, floor: "plates", wall: "#8f6a48" },
    posts: [
      [-2.6, -0.9, Math.PI],
      [0.2, -0.9, Math.PI],
      [2.8, -0.9, Math.PI],
      [s * 3.7, 1, s * -1.5],
      [s * -1, 2.2, 2.9],
    ],
    seats: [
      [s * -3.3, 0.6, s * 1.2],
      [s * 1.3, 2.4, -2.8],
      [s * -2.6, 3.3, 2.5],
      [s * 0.2, 3.4, 3.1],
      [s * 3.4, 2.7, s * -2.2],
    ],
    draw(k) {
      k.thing("seven taps", () => {
        h.trough(k, [[-4.2, 2.8, -3.2], [4.2, 2.8, -3.2]], 0.6, false); // prettier-ignore
        for (const x of [-4.2, -1.4, 1.4, 4.2])
          k.box("metal", x, 0, -3.3, 0.18, 2.6, 0.3, IRON);
        for (let i = 0; i < 7; i++) {
          const x = -3.6 + i * 1.2;
          const c = choose(
            ["#d9508c", "#7ac943", "#f0a93a", "#39b8a8", "#c84a3a"],
            i + seed,
          );
          k.tube("metal", [[x, 2.6, -2.95], [x, 2.55, -2.55], [x, 2.3, -2.4]], 0.14, i % 2 ? RUST : COPPER, 8); // prettier-ignore
          k.at(x, 2.86, -2.62, 0, () => h.valve(k, 0.25, c));
          // One of them has stuck since spring.
          if (i !== 4) h.fall(k, x, -2.4, 2.3, 0.1, 0.07);
          k.box("plain", x, 0, -2.4, 0.86, 0.03, 0.86, "#1a1012");
          for (const e of [-0.27, 0, 0.27])
            k.box("metal", x + e, 0.03, -2.4, 0.07, 0.05, 0.86, RUST);
          k.box(
            "glow",
            x,
            0.03,
            -2.4,
            0.7,
            0.015,
            0.7,
            i === 4 ? "#5a2010" : "#c8401a",
          );
        }
      });
      // A helmet, a boot, half a ladder, eleven spoons. Nobody comes to ask.
      k.thing("what came down", () => {
        put(k, s * -4.2, 1, s * 1.57, () => {
          for (const y of [0.4, 1.1, 1.8])
            k.box("plain", 0, y, 0, 2.7, 0.06, 0.46, "#857a5e");
          for (const x of [-1.35, 0, 1.35])
            k.box("plain", x, 0, -0.1, 0.07, 2.3, 0.3, "#4b463c");
          k.ball("metal", -0.9, 1.3, 0, 0.2, "#7d7a86", 10, 0.9);
          g.boot(k, -0.3, 1.16, 0, seed);
          k.at(0.6, 1.36, 0, 0.3, () => k.gear("metal", 0.2, 0.04, 9, RUST, 4));
          for (let i = 0; i < 7; i++) {
            k.beam(
              "metal",
              [-1 + i * 0.16, 1.86, 0.1],
              [-1.05 + i * 0.16, 2.12, 0],
              0.012,
              "#c9ccd4",
              4,
            );
            k.ball("metal", -1.05 + i * 0.16, 2.14, 0, 0.04, "#c9ccd4", 6);
          }
          g.blade(k, 0.9, 1.86, 0, seed);
          g.lump(k, 0.4, 0.46, 0, seed);
          g.pot(k, -0.5, 0.46, 0, 0.18);
          g.lampling(k, 0.95, 0.46, 0, seed);
        });
      });
      // Lava fishing: chain instead of line, and one has to be quick.
      k.thing("fishing rods", () => {
        k.box("plain", s * 4.1, 0, -0.6, 0.4, 0.3, 1.2, "#4b463c");
        for (const [i, z] of [-1, -0.6, -0.2].entries()) {
          k.beam(
            "plain",
            [s * 4.1, 0, z],
            [s * (3.5 - i * 0.2), 2.4, z],
            0.035,
            "#77705f",
            5,
          );
          h.chain(
            k,
            [s * (3.5 - i * 0.2), 2.4, z],
            [s * (3.4 - i * 0.2), 1.5, z],
            0.02,
          );
          k.hoop(
            "metal",
            s * (3.4 - i * 0.2),
            1.42,
            z,
            0.08,
            0.02,
            IRON,
            true,
            10,
            0.7,
          );
        }
      });
      put(k, s * 4, 1.9, s * -1.57, () => g.stove(k, 1.3));
      put(k, s * -0.4, 1.1, 0, () => {
        g.round(k, 0.65);
        g.mug(k, 0.2, 0.8, 0.2);
        g.mug(k, -0.3, 0.8, 0);
        k.box("plain", 0.05, 0.8, -0.25, 0.3, 0.02, 0.2, "#e8d9b0");
      });
      for (const x of [-1.3, 0.6]) put(k, s * x, 1.4, x, () => g.stool(k));
      put(k, s * -3.2, 2.7, s * 1.57, () => g.hammock(k));
      put(k, s * 2.4, 3.4, 0, () => g.crates(k, seed, 2));
    },
  }),

  /** The belly of the boiler itself. The pipes with the fire in them go up through the floor, and the walls sweat. */
  boiler: ({ s, seed }) => ({
    ...{ w: 9.6, d: 9.6, round: true, floor: "plates", wall: "#a86a44" },
    floors: ["#8a5a40", "#7a4e38"],
    posts: [
      [0, 1.9, Math.PI],
      [s * -2.3, 0.3, s * 1.7],
      [s * 2.3, 0.3, s * -1.7],
      [s * 1.6, -2.6, s * -0.6],
      [s * -1.5, 3.2, 2.8],
    ],
    seats: [
      [s * 1.7, 3.1, -2.7],
      [0, 3.8, Math.PI],
      [s * -3.6, 1.4, s * 1.9],
      [s * 3.5, 1.5, s * -2],
      [s * -1.7, -2.6, s * 0.6],
    ],
    draw(k) {
      k.thing("furnace mouth", () => {
        k.lathe("metal", 0, 0, -0.5, [[1.35, 0], [1.45, 0.4], [1.25, 1.8], [0.7, 2.4], [0.5, 3.4], [0, 3.4]], 14, "#4a4448"); // prettier-ignore
        k.hoop("gold", 0, 0.5, -0.5, 1.45, 0.06, BRASS, false, 26);
        k.hoop("gold", 0, 1.8, -0.5, 1.26, 0.05, BRASS, false, 26);
        k.box("metal", 0, 0.3, 0.72, 1.36, 1.2, 0.36, IRON);
        k.box("glow", 0, 0.42, 0.88, 1.06, 0.94, 0.06, HOT);
        // Teeth of stone, for the troll who made it had a face in mind.
        for (let i = 0; i < 5; i++) {
          k.box(
            "plain",
            -0.42 + i * 0.21,
            1.14,
            0.93,
            0.15,
            0.22,
            0.07,
            "#d8d0c0",
            0,
            0.6,
          );
          k.box(
            "plain",
            -0.42 + i * 0.21,
            0.42,
            0.93,
            0.15,
            0.2,
            0.07,
            "#d8d0c0",
            0,
            0.6,
          );
        }
        for (const x of [-0.45, 0.45])
          k.ball("glow", x, 1.95, 0.55, 0.13, WHITE_HOT, 8);
        for (const [x, y] of [[-1.2, -0.4], [1.2, 0.5]]) // prettier-ignore
          k.box(
            "metal",
            x,
            0.32,
            0.95 + Math.abs(y) * 0.3,
            0.12,
            1.16,
            0.62,
            RUST,
          );
      });
      ring(k, 8, 3.15, TAU / 16, (i) => {
        if (i === 0 || i === 7) return;
        k.thing("fire pipe", () => {
          k.drum("metal", 0, 0, 0, 0.27, 3.2, 12, COPPER);
          for (const y of [0.05, 1.5, 2.9])
            k.hoop("gold", 0, y, 0, 0.29, 0.05, BRASS, false, 14);
          k.box("glow", 0, 0.75, -0.25, 0.24, 0.5, 0.08, HOT);
        });
      });
      // What the water leaves behind. It is chipped off on Fridays.
      k.thing("scale", () => {
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * TAU + dice(i + seed) * 0.2;
          const r = 4.1 + dice(i * 3) * 0.35;
          k.lathe("plain", Math.sin(a) * r, 0, Math.cos(a) * r, [[0.26, 0], [0.16, 0.2 + dice(i) * 0.4], [0, 0.35 + dice(i) * 0.6]], 6, "#d8cfba"); // prettier-ignore
        }
      });
      for (const [
        x,
        y,
        z,
        r,
      ] of [[-2.3, 2.6, -1.6, 0.34], [2.5, 2.9, 0.6, 0.3], [0.5, 2.9, 2.4, 0.26]]) // prettier-ignore
        h.puff(k, s * x, y, z, r);
      // The red part has been painted over, so that nobody worries.
      put(k, s * 3.7, -1.1, s * -1.2, () => h.gauge(k, 0.62, 1.9, 2));
      k.thing("scrubbing brushes", () => {
        for (const [i, z] of [-0.4, 0, 0.4].entries()) {
          k.beam(
            "plain",
            [s * -3.9, 0, z],
            [s * -4.3, 2.2, z],
            0.04,
            "#77705f",
            5,
          );
          k.box("plain", s * -3.9, 0, z, 0.3, 0.22, 0.24, choose(["#c9a27a", "#8a7458", "#6a8a9a"], i)); // prettier-ignore
        }
      });
      put(k, s * 2.9, 2.6, s * -0.8, () => g.stool(k));
      put(k, s * -2.6, 2.7, 0, () => {
        k.thing("bucket", () => {
          k.lathe("plain", 0, 0, 0, [[0.28, 0], [0.38, 0.55], [0.32, 0.55]], 12, "#5c5348"); // prettier-ignore
          k.drum("water", 0, 0.1, 0, 0.32, 0.36, 12, "#4fb0b8");
        });
      });
    },
  }),

  /** Here the spit comes through the wall. Whatever is on it has turned since morning. */
  spit: ({ s, seed }) => ({
    ...{ w: 11, d: 4.8, floor: "slabs", wall: "#8a5644" },
    posts: [
      [-3, -0.3, Math.PI],
      [0, -0.3, Math.PI],
      [2.8, -0.3, Math.PI],
      [s * 4.7, 0.3, s * -1.4],
      [s * -4.6, 0.4, s * 1.3],
    ],
    seats: [
      [-3.5, 1.95, 3.1],
      [-1.6, 2.05, 3.1],
      [0.3, 2.05, 3.1],
      [2.1, 1.95, 3.1],
      [s * 4.4, 1.8, -2.6],
    ],
    draw(k) {
      k.thing("long spit", () => {
        h.trough(k, [[-4.4, 0.42, -1.5], [4.4, 0.42, -1.5]], 0.8, false); // prettier-ignore
        for (const x of [-4.6, 0, 4.6])
          k.beam("metal", [x, 0, -2], [x, 1.6, -1.5], 0.08, IRON, 6);
        for (const x of [-4.6, 0, 4.6])
          k.beam("metal", [x, 0, -1.02], [x, 1.6, -1.5], 0.08, IRON, 6);
        k.beam(
          "metal",
          [-5.3, 1.55, -1.5],
          [5.3, 1.55, -1.5],
          0.06,
          "#a8a0a8",
          7,
        );
        k.at(s * 5.1, 1.55, -1.5, Math.PI / 2, () =>
          k.gear("gold", 0.62, 0.08, 12, BRASS, 5),
        );
        // A cave boar, something with too many legs, a string of sausages, and what the trolls ordered.
        const lump = (x: number, l: number, r: number, c: string) =>
          k.tube("plain", [[x - l, 1.55, -1.5], [x - l * 0.6, 1.55, -1.5], [x + l * 0.5, 1.55, -1.5], [x + l, 1.55, -1.5]], [0.14, r, r * 0.92, 0.12], c, 12); // prettier-ignore
        lump(-3.1, 0.95, 0.5, "#a8623a");
        for (const x of [-3.6, -2.7]) k.beam("plain", [x, 1.2, -1.3], [x + 0.1, 0.85, -1.05], 0.09, "#8a4a2a", 5); // prettier-ignore
        h.tusk(k, [-4, 1.6, -1.3], [-4.2, 1.7, -1.05], [-4.15, 1.95, -1], 0.06);
        lump(-1.05, 0.62, 0.36, "#7a3a5a");
        for (let i = 0; i < 5; i++)
          for (const z of [-1, 1])
            k.tube("plain", [[-1.5 + i * 0.22, 1.6, -1.5 + z * 0.3], [-1.5 + i * 0.22, 1.95, -1.5 + z * 0.5], [-1.5 + i * 0.22, 1.7, -1.5 + z * 0.66]], [0.05, 0.04, 0.02], "#8a4a6a", 5); // prettier-ignore
        for (let i = 0; i < 6; i++) k.ball("plain", 0.8 + i * 0.27, 1.45 - (i % 2) * 0.1, -1.5, 0.17, i % 2 ? "#b8543a" : "#9a4430", 8); // prettier-ignore
        lump(3.3, 0.72, 0.44, "#87837f");
      });
      put(k, s * 5, -0.3, s * -1.57, () => g.barrel(k, "#5a4a48"));
      // One long board, one bench, no plates.
      put(k, -0.7, 1.05, 0, () => {
        g.table(k, 6.2, 0.7);
        for (let i = 0; i < 7; i++) {
          const x = -2.7 + i * 0.9;
          if (i % 2) g.mug(k, x, 0.84, 0.12, 1.3);
          else g.loaf(k, x, 0.84, 0, seed + i);
        }
        k.lathe("plain", 0.4, 0.84, -0.12, [[0.05, 0], [0.16, 0.14], [0.05, 0.3], [0, 0.3]], 7, "#c9a27a"); // prettier-ignore
      });
      k.thing("hanging hams", () => {
        k.beam("metal", [-4.8, 2.95, -2.2], [4.8, 2.95, -2.2], 0.04, IRON, 5);
        for (let i = 0; i < 12; i++) {
          const x = -4.4 + i * 0.8;
          k.lathe("plain", x, 2.2 + (i % 3) * 0.08, -2.2, [[0.03, 0], [0.17, 0.2], [0.09, 0.55], [0.03, 0.75]], 8, choose(["#8a4630", "#a3623c", "#74463e"], i + seed)); // prettier-ignore
        }
      });
      put(k, s * 4.6, 1, 0, () =>
        k.thing("sauce", () => {
          k.at(0, 0, 0, 0, () => g.pot(k, 0, 0, 0, 0.42));
          k.beam("plain", [0.1, 0.35, 0], [0.4, 1.4, 0.1], 0.04, "#5c5348", 5);
        }),
      );
      put(k, s * -5, 1.6, s * 1.57, () => g.crates(k, seed, 3, g.cap));
    },
  }),

  /** The cars don't stop. One stands on the brass line and goes when one's courage and the car come together. */
  lifts: ({ s, seed }) => ({
    ...{ w: 11, d: 11, round: true, floor: "planks", wall: "#b0805c" },
    posts: [
      [s * 3.2, 1.7, s * -1.8],
      [-2.6, -1.9, 0.4],
      [2.6, -1.9, -0.4],
      [0, -1.3, 0],
      [s * -3.7, -0.4, s * 1.4],
    ],
    seats: [
      [s * -2.6, 2.4, 2.6],
      [s * -0.9, 2.6, 2.9],
      [s * 0.8, 2.4, 3.1],
      [s * -0.5, 4.3, 3.1],
      [s * 1.6, 4, -2.9],
    ],
    draw(k) {
      k.thing("endless lift", () => {
        for (const x of [-1.75, 0, 1.75])
          k.box("metal", x, 0, -3.5, 0.18, 5.8, 1.5, IRON);
        k.box("gold", 0, 5.55, -3.5, 3.9, 0.25, 1.6, BRASS);
        for (const x of [-0.88, 0.88]) {
          k.box("plain", x, 0, -4.16, 1.6, 5.6, 0.08, "#2a2226");
          k.box("glow", x, 0.02, -3.5, 1.4, 0.03, 1.1, "#7a2408");
          h.chain(k, [x, 0.1, -4], [x, 5.5, -4], 0.05);
          // Up on the one side, down on the other, never quite level with the floor.
          for (const y of x > 0 ? [0.35, 3.3] : [-0.1, 2.75]) {
            const c = y > 1 ? "#5f8a92" : COPPER;
            const y0 = Math.max(0.05, y);
            k.box("plain", x, y0, -3.5, 1.36, 0.1, 1.1, c);
            k.box("plain", x, y0, -4.04, 1.36, 1.95, 0.06, shade(c, 0.8));
            for (const e of [-0.66, 0.66])
              k.box("plain", x + e, y0, -3.5, 0.05, 1.95, 1.1, c);
            k.box("gold", x, y0 + 1.9, -3.5, 1.42, 0.12, 1.16, BRASS);
            k.ball("glow", x, y0 + 1.75, -3.5, 0.09, "#ffd08a", 7);
          }
        }
        k.box("gold", 0, 0, -2.55, 3.6, 0.035, 0.14, BRASS);
      });
      // For those who don't dare. It has never gone anywhere.
      put(k, s * 3.5, -0.4, s * -1.1, () =>
        k.thing("practice car", () => {
          k.box("plain", 0, 0, 0, 1.4, 0.3, 1.1, "#77705f");
          for (const x of [-0.64, 0.64])
            k.box("plain", x, 0.3, -0.3, 0.08, 1.4, 0.5, "#77705f");
          k.box("plain", 0, 1.6, -0.3, 1.4, 0.1, 0.5, "#77705f");
          for (const x of [-0.2, 0.2])
            k.box("plain", x, 0.31, 0.12, 0.16, 0.012, 0.34, "#e8d9b0");
        }),
      );
      put(k, s * 3.9, 2, s * -1.7, () => g.counter(k, 2.2, g.scroll));
      put(k, s * -4.3, -2, s * 1.2, () => h.gauge(k, 0.62, 2.2, -0.6));
      // Left behind on the brass line: hats, and always the left shoe.
      put(k, s * -4.6, 0.4, s * 1.5, () => {
        g.shelves(k, 2, 2.2, g.boot, seed);
        for (const x of [-0.6, 0.1, 0.7])
          k.lathe("plain", x, 2.2, 0, [[0.24, 0], [0.13, 0.05], [0.02, 0.44], [0, 0.44]], 9, choose(["#c84a3a", "#4fa8c9", "#e8c65a"], x + seed)); // prettier-ignore
      });
      // The way one waits: one behind the other, between two ropes.
      for (const z of [1.45, 3.4])
        h.railing(k, [[-2.9, z], [-1.2, z], [0.6, z], [1.7, z]], 0.9, BRASS); // prettier-ignore
      put(k, s * -3.3, 3.8, 2.6, () => g.bench(k, 1.8));
      put(k, 0, 0.3, 0, () => g.rug(k, 4.4, 1.5));
      put(k, s * 3.6, 3.7, 0, () => g.potted(k, 1.4, seed));
      put(k, 0, 0.4, 0, () => g.hanging(k, 5.6, 0.7));
    },
  }),

  /** A bell is made upside down in a hole, by people who hold their breath. */
  foundry: ({ s, seed }) => ({
    ...{ w: 12.4, d: 6.2, floor: "slabs", floors: ["#6a5a4c", "#5c4e44"] },
    wall: "#6a3f42",
    posts: [
      [s * -1.7, 0.95, s * 2.4],
      [s * 1.7, 0.95, s * -2.4],
      [s * -2.4, -1.5, s * 1.3],
      [s * 4.6, 0.7, 0.3],
      [s * -5.2, 0.7, s * 1.5],
    ],
    seats: [
      [-3.6, 2.4, 2.4],
      [-0.8, 2.5, 3],
      [0.9, 2.5, -3],
      [3.4, 2.4, -2.4],
      [s * 5.5, 1.7, -2],
    ],
    draw(k) {
      put(k, 0, -0.6, 0, () =>
        k.thing("casting pit", () => {
          for (let i = 0; i < 14; i++)
            k.at(0, 0, 0, (i / 14) * TAU, () =>
              k.box(
                "plain",
                0,
                0,
                1.42,
                0.64,
                0.3,
                0.3,
                shade("#6a4a44", 0.8 + dice(i) * 0.4),
              ),
            );
          k.drum("plain", 0, 0.02, 0, 1.3, 0.05, 20, "#3a2a22");
          // The mould stands in it with only its back out of the sand.
          k.lathe("plain", 0, 0.05, 0, [[1.05, 0], [0.95, 0.4], [0.7, 0.95], [0.34, 1.15], [0.34, 1.3], [0.2, 1.3]], 16, "#a8825a"); // prettier-ignore
          for (const y of [0.35, 0.8]) k.hoop("metal", 0, y, 0, y < 0.5 ? 1 : 0.8, 0.05, IRON, false, 22); // prettier-ignore
          k.drum("glow", 0, 1.3, 0, 0.22, 0.05, 10, WHITE_HOT);
        }),
      );
      k.thing("ladle on its crane", () => {
        k.box("metal", s * -3.2, 0, -2.4, 0.4, 4.6, 0.4, IRON);
        k.beam(
          "metal",
          [s * -3.2, 4.5, -2.4],
          [s * 0.9, 4.5, -0.9],
          0.14,
          IRON,
          6,
        );
        k.beam(
          "metal",
          [s * -3.2, 3, -2.4],
          [s * -1.2, 4.4, -1.7],
          0.09,
          RUST,
          5,
        );
        h.chain(k, [s * 0.55, 4.45, -1], [s * 0.55, 3.5, -0.8], 0.05);
        k.at(s * 0.62, 2.35, -0.7, 0, () => {
          k.lathe("metal", 0, 0, 0, [[0.3, 0], [0.55, 0.2], [0.62, 0.95], [0.5, 0.95]], 14, "#6d5a55"); // prettier-ignore
          k.drum("glow", 0, 0.82, 0, 0.52, 0.06, 14, HOT);
          k.hoop("metal", 0, 0.62, 0, 0.62, 0.05, IRON, false, 20);
          for (const x of [-1, 1])
            k.beam("metal", [x * 0.62, 0.62, 0], [0, 1.25, 0], 0.04, IRON, 5);
        });
        h.fall(k, 0, -0.6, 3.15, 1.33, 0.08);
      });
      // From a cow's bell to one for the whole city, in the order one can hear them.
      k.thing("row of bells", () => {
        for (const x of [1.9, 6])
          k.box("plain", s * x, 0, -2.6, 0.18, 3.2, 0.3, "#35313a");
        k.box("plain", s * 3.95, 3.1, -2.6, 4.4, 0.2, 0.36, "#57505a");
        for (const [i, x] of [2.4, 3.05, 3.9, 5.05].entries()) {
          const r = 0.2 + i * 0.13;
          k.lathe("gold", s * x, 3 - r * 2.1, -2.6, [[r, 0], [r * 0.8, r * 0.3], [r * 0.56, r * 1.2], [r * 0.3, r * 1.7], [0, r * 1.8]], 14, i % 2 ? COPPER : BRASS); // prettier-ignore
          k.ball("metal", s * x, 2.96 - r * 2.1, -2.6, r * 0.2, IRON, 7);
          k.beam(
            "metal",
            [s * x, 3 - r * 0.4, -2.6],
            [s * x, 3.12, -2.6],
            0.03,
            IRON,
            5,
          );
        }
      });
      // It cracked on its first day, and is now where they eat.
      put(k, s * 3, 1.3, 0.4, () =>
        k.thing("cracked bell", () => {
          k.lathe("gold", 0, 0, 0, [[0.95, 0], [0.78, 0.3], [0.6, 0.72], [0.6, 0.78], [0, 0.78]], 16, "#a8803a"); // prettier-ignore
          k.beam(
            "plain",
            [0.5, 0.05, 0.78],
            [0.35, 0.6, 0.52],
            0.03,
            "#1f1a1c",
            4,
          );
          k.drum("plain", 0, 0.78, 0, 0.72, 0.05, 14, "#57505a");
          g.mug(k, 0.2, 0.83, 0.1, 1.2);
          g.mug(k, -0.25, 0.83, -0.1, 1.2);
        }),
      );
      k.thing("heap of sand", () => {
        k.lathe(
          "plain",
          s * -5,
          0,
          -1.6,
          [
            [1.1, 0],
            [0.6, 0.6],
            [0, 0.95],
          ],
          11,
          "#a8825a",
        );
        k.beam(
          "plain",
          [s * -4.6, 0.3, -1.1],
          [s * -4.2, 1.5, -0.7],
          0.04,
          "#5c5348",
          5,
        );
      });
      put(k, s * -5.9, 0.9, s * 1.57, () => g.rack(k, 1.8, seed));
      put(k, s * -2.5, 1.7, 0.3, () => g.anvil(k));
      put(k, s * 5.7, -0.6, s * -1.57, () => g.bench(k, 1.8));
      put(k, s * 5.7, 2.6, 0, () => g.lamp(k));
      put(k, s * -5.4, 2.6, 0, () => g.barrel(k, undefined, true));
    },
  }),

  /** Everybody is early, the ship is late, and the box in the middle belongs to nobody. */
  dock: ({ s, seed }) => ({
    ...{ w: 11, d: 11, round: true, floor: "planks", wall: "#a5634a" },
    posts: [
      [s * 3.1, -1.4, s * -1.4],
      [s * -3.3, -1.7, s * 0.9],
      [0, -2.7, 0],
      [s * 2.9, 2.4, s * -2.2],
      [s * -1.9, 0.6, s * 1.5],
    ],
    seats: [
      [s * -3.7, 1.4, s * 1.6],
      [s * -2.1, 3.3, 2.4],
      [s * 0.2, 3.7, 3.1],
      [s * 1.7, 1, -2.3],
      [s * 1.5, 4.1, -2.8],
    ],
    draw(k) {
      put(k, 0, -4.6, 0, () => h.rowsBoard(k, 3.4, 2.5, seed));
      // It hangs where one can see how it holds together, which calms nobody.
      k.thing("model airship", () => {
        k.at(0, 4.5, 0.2, s * 0.6, () => {
          k.tube("plain", [[0, 0, -1.9], [0, 0, -1.4], [0, 0, 0], [0, 0, 1.3], [0, 0, 1.9]], [0.06, 0.42, 0.62, 0.46, 0.05], ["#c84a3a", "#e8c65a", "#c84a3a", "#e8c65a"], 14); // prettier-ignore
          k.box("plain", 0, -1.02, 0, 0.36, 0.26, 1.1, "#5c5348");
          for (const z of [-0.45, 0.45])
            for (const x of [-0.16, 0.16]) k.beam("plain", [x, -0.78, z], [x * 2.4, -0.4, z], 0.012, "#c8b8a0", 4); // prettier-ignore
          for (const x of [-1, 1]) k.tri("plain", [[0, 0, -1.3], [x * 0.7, 0.1, -1.95], [0, 0, -1.8]], "#4fa8c9"); // prettier-ignore
          k.at(0, -0.9, -0.7, 0, () => k.gear("gold", 0.24, 0.03, 4, BRASS, 4));
        });
        for (const z of [-0.8, 0.8]) k.beam("plain", [Math.sin(s * 0.6) * z, 5, z], [Math.sin(s * 0.6) * z, 5.8, z], 0.012, "#c8b8a0", 4); // prettier-ignore
      });
      k.thing("left luggage", () => {
        const c = [
          "#96543f",
          "#4fa8c9",
          "#b39c80",
          "#e8c65a",
          "#9a7ad0",
          "#4f9a8a",
        ];
        const at = [[-0.7, 0, 0], [0.1, 0, 0.2], [0.75, 0, -0.1], [-0.4, 0.55, 0], [0.4, 0.5, 0.1], [0, 1.02, 0]]; // prettier-ignore
        at.forEach(([x, y, z], i) =>
          k.at(s * 0.1 + x, y, 1.6 + z, (dice(i + seed) - 0.5) * 0.5, () => {
            k.box("plain", 0, 0, 0, 0.78, 0.5, 0.5, c[(i + seed) % 6]);
            for (const e of [-0.22, 0.22]) k.box("plain", e, -0.005, 0, 0.07, 0.515, 0.52, "#6d5a4e"); // prettier-ignore
            k.hoop("gold", 0, 0.5, 0, 0.1, 0.02, BRASS, true, 10, 0.5);
          }),
        );
        k.lathe("plain", s * 0.1, 1.54, 1.6, [[0.3, 0], [0.16, 0.05], [0.14, 0.3], [0, 0.32]], 10, "#3a2a24"); // prettier-ignore
      });
      put(k, s * 3.9, -1.9, s * -1.1, () => g.counter(k, 2.4, g.scroll));
      put(k, s * 4.6, -0.2, s * -1.4, () =>
        g.pigeonholes(k, 1.5, 2.1, g.scroll, seed),
      );
      k.thing("anchor", () => {
        k.at(s * -4.3, 0, -1, s * 1.2, () => {
          k.beam("metal", [0, 0.2, 0], [0, 2.5, -0.3], 0.1, IRON, 7);
          k.tube("metal", [[-0.8, 0.9, 0.1], [-0.55, 0.35, 0.1], [0, 0.14, 0.06], [0.55, 0.35, 0.1], [0.8, 0.9, 0.1]], [0.03, 0.1, 0.12, 0.1, 0.03], IRON, 7); // prettier-ignore
          k.beam("metal", [-0.5, 2.1, -0.25], [0.5, 2.1, -0.25], 0.07, IRON, 6);
          k.at(0, 2.68, -0.32, 0, () =>
            k.hoop("metal", 0, 0, 0, 0.18, 0.045, IRON, true, 14),
          );
        });
      });
      k.thing("coils of rope", () => {
        for (const [x, z, n] of [[-3.7, -2.7, 5], [-3, -3.4, 3]]) // prettier-ignore
          for (let i = 0; i < n; i++) k.hoop("plain", s * x, 0.08 + i * 0.13, z, 0.45 - (i % 2) * 0.04, 0.075, i % 2 ? "#c8b8a0" : "#a8906a", false, 18); // prettier-ignore
      });
      k.thing("weather glass", () => {
        k.beam("gold", [s * 3.6, 0, 3], [s * 3.6, 2.3, 3], 0.06, BRASS, 7);
        k.tube("plain", [[s * 3.6, 2.3, 3], [s * 3.1, 2.35, 3.1], [s * 2.6, 2.15, 3.2], [s * 2.35, 1.95, 3.25]], [0.28, 0.24, 0.16, 0.08], ["#ff8a4a", "#ffe9c4", "#ff8a4a"], 10); // prettier-ignore
      });
      put(k, s * -4.4, 1.5, s * 1.57, () => g.bench(k, 2));
      put(k, s * -3.1, 3.8, 2.45, () => g.bench(k, 1.8));
      put(k, s * 2.7, 4, s * -2.5, () => g.bench(k, 1.6));
      put(k, 0, -0.6, 0, () => g.rug(k, 3, 2));
    },
  }),

  /** Once for you and once for them. The big one is for show; the thumb is not. */
  scales: ({ s, seed }) => ({
    ...{ w: 16, d: 9.8, floor: "planks", wall: "#b88d52" },
    posts: [
      [s * -1.1, 1.1, Math.PI],
      [s * 6, -0.8, 0.1],
      [s * 3.7, -2.8, 0],
      [s * -6.6, -0.9, 0.3],
      [s * -4.6, -3, 0],
    ],
    seats: [
      [s * -5.6, 2.4, 2.9],
      [s * -3.4, 3, 2.9],
      [s * 2, 2.9, -2.9],
      [s * 5.6, 2.7, 3.1],
      [s * 6.9, 2, 3.1],
    ],
    draw(k) {
      k.thing("great scales", () => {
        k.lathe("metal", 0, 0, -1.2, [[1.3, 0], [0.7, 0.35], [0.26, 1], [0.2, 5], [0.42, 5.2], [0, 5.6]], 14, RUST); // prettier-ignore
        const tip = 0.35;
        k.tube("gold", [[-3.7, 4.75 - tip, -1.2], [-1.6, 5.15 - tip * 0.4, -1.2], [0, 5, -1.2], [1.6, 5.15 + tip * 0.4, -1.2], [3.7, 4.75 + tip, -1.2]], [0.1, 0.16, 0.24, 0.16, 0.1], BRASS, 8); // prettier-ignore
        k.beam("metal", [0, 5, -0.9], [-0.3, 4, -0.9], 0.05, "#c8342e", 4);
        for (const x of [-1, 1]) {
          const y = 4.75 + tip * x;
          const low = y - 3.7;
          for (let i = 0; i < 3; i++) {
            const a = (i / 3) * TAU + 0.5;
            h.chain(k, [x * 3.7, y, -1.2], [x * 3.7 + Math.sin(a) * 1.3, low + 0.3, -1.2 + Math.cos(a) * 1.3], 0.035); // prettier-ignore
          }
          k.lathe("gold", x * 3.7, low, -1.2, [[0.3, 0], [1.2, 0.15], [1.5, 0.5], [1.38, 0.5], [0, 0.3]], 20, BRASS); // prettier-ignore
          for (let i = 0; i < 11; i++) {
            const [a, r] = [dice(i + 3) * TAU, Math.sqrt(dice(i * 3)) * 0.85];
            if (x < 0)
              k.ball("plain", -3.7 + Math.sin(a) * r, low + 0.5 + (1 - r) * 0.3, -1.2 + Math.cos(a) * r, 0.3, choose(["#6a7088", "#8a6a5a", "#a8743c"], i), 6); // prettier-ignore
            else if (i < 5)
              k.drum("gold", 3.7 + Math.sin(i * 1.3) * 0.7, low + 0.42, -1.2 + Math.cos(i * 1.3) * 0.7, 0.26, 0.5, 10, i % 2 ? COPPER : BRASS); // prettier-ignore
          }
        }
        // The thumb that lies on it, cast in brass by those who were weighed.
        k.at(3.7, 1.95, -0.6, 0, () => {
          k.tube("gold", [[0, 0.1, 0.1], [0, 0.35, 0.5], [0, 0.75, 1]], [0.22, 0.25, 0.2], "#e0b060", 10); // prettier-ignore
          k.box("plain", 0, 0.2, 0.02, 0.24, 0.05, 0.2, "#ffe9c4");
        });
      });
      // Weights from a troll's to a flea's.
      k.thing("row of weights", () => {
        for (let i = 0; i < 9; i++) {
          const r = 0.5 * 0.78 ** i;
          let x = -3.4;
          for (let j = 0; j < i; j++)
            x += 0.5 * 0.78 ** j + 0.5 * 0.78 ** (j + 1) + 0.12;
          k.drum(
            "gold",
            s * x,
            0.5,
            -4.4,
            r,
            r * 1.7,
            12,
            i % 2 ? COPPER : BRASS,
            0,
            0.86,
          );
          k.ball("gold", s * x, 0.5 + r * 1.95, -4.4, r * 0.34, BRASS, 8);
        }
        k.box("plain", s * -1.2, 0, -4.35, 5.8, 0.5, 1, "#4b463c");
      });
      put(k, s * 6, -2.1, 0, () => g.counter(k, 3, g.ingot));
      k.thing("small scales", () => {
        for (const [i, x] of [5.1, 5.9, 6.6].entries())
          k.at(
            s * x,
            0.98,
            -2.05,
            0,
            () => {
              k.beam("gold", [0, 0, 0], [0, 0.6, 0], 0.03, BRASS, 6);
              k.beam(
                "gold",
                [-0.28, 0.6 - i * 0.05, 0],
                [0.28, 0.56 + i * 0.05, 0],
                0.02,
                BRASS,
                5,
              );
              for (const e of [-0.28, 0.28])
                k.drum("gold", e, 0.3, 0, 0.12, 0.03, 10, COPPER);
            },
            1 - i * 0.25,
          );
      });
      // Two books for one weight.
      put(k, s * -6.6, -2, 0, () => g.desk(k, seed));
      put(k, s * -6.9, -4.3, 0, () => g.shelves(k, 1.9, 2.5, g.book, seed));
      put(k, s * -4.7, -4.2, 0, () =>
        g.pigeonholes(k, 1.6, 2.2, g.scroll, seed),
      );
      put(k, s * 6.6, -4.5, 0, () => h.gauge(k, 0.6, 2.4, 1));
      put(k, s * 4.6, -4.4, 0, () => g.vault(k, 0.75));
      h.railing(k, [[s * -7.2, 1.3], [s * -5, 1.3], [s * -2.7, 1.3]], 0.9, "#77705f"); // prettier-ignore
      h.railing(k, [[s * -7.2, 3.8], [s * -5, 3.8], [s * -2.7, 3.8]], 0.9, "#77705f"); // prettier-ignore
      put(k, s * -6.6, 2.5, s * 1.57, () => g.cart(k));
      put(k, s * 3.6, 2.4, 0.5, () => g.crates(k, seed, 3, g.ingot));
      put(k, s * 6.3, 3.8, Math.PI, () => g.bench(k, 2.6));
      put(k, s * 0.4, 3.2, 0, () => g.rug(k, 3.2, 2));
      for (const x of [-1.6, 5.3])
        put(k, s * x, 1.4, 0, () => g.hanging(k, 6, 0.45));
    },
  }),

  /** Every blade in here has a name. The one over the back wall has killed nobody: it can't be lifted. */
  edges: ({ s, seed }) => ({
    ...{ w: 14, d: 8.4, floor: "slabs", wall: "#6a3f42" },
    floors: ["#5f5455", "#51484a"],
    posts: [
      [s * -4.6, 0.45, s * 1.9],
      [s * 1.4, -1.9, 0.2],
      [s * 3, -1.9, -0.2],
      [s * 5.8, 0.8, s * -1.5],
      [s * -2, 1.9, s * 1.6],
    ],
    seats: [
      [s * 1.2, 0.5, Math.PI],
      [s * 2.9, 0.5, Math.PI],
      [s * -4.2, 3.2, 2.3],
      [s * 2.1, 3.1, 3],
      [s * 5.1, 3, -2.6],
    ],
    draw(k) {
      k.thing("the big one", () => {
        for (const x of [-3.2, 3.2]) {
          k.box("plain", x, 0, -3.8, 0.5, 2.6, 0.5, "#35313a");
          h.tusk(k, [x, 2.4, -3.7], [x, 2.7, -3.2], [x, 3.4, -3.1], 0.17);
        }
        const [z, y] = [-3.5, 3];
        k.quad("metal", [[-4.9, y - 0.1, z], [3, y - 0.42, z], [3, y + 0.05, z + 0.12], [-4.4, y + 0.1, z + 0.06]], "#d8e0f0"); // prettier-ignore
        k.quad("metal", [[-4.4, y + 0.1, z + 0.06], [3, y + 0.05, z + 0.12], [3, y + 0.5, z], [-4.6, y + 0.4, z]], "#a8b2c6"); // prettier-ignore
        k.quad("metal", [[3, y - 0.42, z], [-4.9, y - 0.1, z], [-4.6, y + 0.4, z], [3, y + 0.5, z]], "#8f97a4"); // prettier-ignore
        k.box("gold", 3.1, y - 0.75, z + 0.05, 0.3, 1.55, 0.4, BRASS);
        k.beam(
          "plain",
          [3.2, y, z + 0.05],
          [4.7, y, z + 0.05],
          0.15,
          "#6a2a2a",
          8,
        );
        k.ball("gold", 4.8, y, z + 0.05, 0.24, BRASS, 10);
      });
      // A fan of the good ones, under it.
      for (const x of [-1, 1])
        k.thing("fan of blades", () => {
          for (let i = 0; i < 7; i++) {
            const a = (i - 3) * 0.36;
            const [c, q] = [Math.cos(a), Math.sin(a)];
            const P = (r: number): V3 => [x * 5.6 + q * r, 1.5 + c * r, -3.95];
            k.tube(
              "metal",
              [P(0.45), P(1.45), P(1.75)],
              [0.075, 0.065, 0.005],
              "#c8d2e6",
              4,
            );
            k.beam("plain", P(0.12), P(0.42), 0.05, "#6a2a2a", 5);
            k.ball("gold", ...P(0.44), 0.07, BRASS, 6);
          }
          k.box("plain", x * 5.6, 0, -4, 1.2, 1.5, 0.3, "#35313a");
          k.ball("metal", x * 5.6, 1.5, -3.9, 0.26, IRON, 9);
        });
      put(k, s * 2.1, -0.9, 0, () => g.counter(k, 3.4, g.blade));
      put(k, s * -5.4, -0.9, s * 0.5, () => g.grindstone(k, 0.9));
      k.thing("sparks", () => {
        for (let i = 0; i < 12; i++)
          k.ball("glow", s * (-5 + i * 0.09), 1.2 + Math.sin(i) * 0.5, -0.2 + i * 0.05, 0.035, WHITE_HOT, 4); // prettier-ignore
      });
      // Try before you buy. A log, a shield, and a cap that has had its day.
      k.thing("test blocks", () => {
        k.drum("plain", s * -3.4, 0, 1.9, 0.42, 0.95, 10, "#5c5348");
        k.at(s * -3.4, 0.95, 1.9, 0.3, () => {
          for (const e of [-1, 1])
            k.at(e * 0.3, 0, 0, e * 0.5, () => {
              k.drum("plain", 0, 0, 0, 0.09, 0.3, 7, "#e8dcc4");
              k.lathe("plain", 0, 0.28, 0, [[0.36, 0], [0.28, 0.2], [0, 0.32]], 9, "#c84a3a"); // prettier-ignore
            });
          k.box("metal", 0, 0, 0, 0.05, 1.3, 0.16, "#d8e0f0", 0, 0.6);
          k.beam("plain", [0, 1.3, 0], [0, 1.7, 0], 0.05, "#6a2a2a", 6);
        });
        k.drum("plain", s * -5.4, 0, 2.4, 0.3, 1.7, 9, "#8a6840");
        for (const y of [0.7, 1.2])
          k.box("metal", s * -5.4 + 0.24, y, 2.4, 0.5, 0.05, 0.12, "#c8d2e6");
      });
      put(k, s * 6.6, -1.2, s * -1.57, () => g.rack(k, 2.2, seed));
      for (const [i, z] of [1.5, 2.8].entries())
        put(k, s * 6.5, z, s * -1.57, () =>
          g.armour(k, ["#8f97a4", "#5a5358"][i]),
        );
      put(k, s * 0.2, 3.6, Math.PI, () => g.bench(k, 2.4));
      put(k, s * -6.4, 0.8, s * 1.57, () => g.barrel(k));
      put(k, s * 0.6, 1.7, 0, () => g.rug(k, 3.2, 1.8));
    },
  }),

  /** One goes in under the dent and drinks behind the visor. Whoever lost the helmet has not been back. */
  helm: ({ s, seed }) => ({
    ...{ w: 12.4, d: 12.4, round: true, floor: "planks", wall: "#7d7a86" },
    posts: [
      [-1.5, -3.7, 0],
      [0, -3.8, 0],
      [1.5, -3.7, 0],
      [s * -3.6, 0.2, s * 1],
      [s * 1.2, 1.3, 2.7],
    ],
    seats: [
      [s * -1.5, -1.1, Math.PI],
      [s * 0.3, -1.1, Math.PI],
      [s * 1.9, -1.1, Math.PI],
      [s * -4.6, 2.1, 2],
      [s * -1.4, 4.4, 2.9],
      [s * 4.4, 2.1, -1.8],
      [s * 2, 4.4, -2.9],
    ],
    draw(k) {
      k.thing("visor bar", () => {
        const n = 11;
        const at = (i: number, r: number, y: number): V3 => {
          const a = Math.PI + (i / (n - 1) - 0.5) * 2;
          return [Math.sin(a) * r, y, 1.4 + Math.cos(a) * r];
        };
        for (let i = 0; i < n - 1; i++) {
          const [a, b] = [at(i, 4, 0), at(i + 1, 4, 0)];
          k.at(
            (a[0] + b[0]) / 2,
            0,
            (a[2] + b[2]) / 2,
            Math.atan2(b[0] - a[0], b[2] - a[2]) + Math.PI / 2,
            () => {
              // prettier-ignore
              k.box("metal", 0, 0, 0, 0.86, 1, 0.5, i % 2 ? "#5a5662" : "#4a474c");
              k.box("plain", 0, 1, 0, 0.92, 0.1, 0.78, "#57505a");
            },
          );
        }
        // The slits, as they were made, and what one hangs in them.
        for (let j = 0; j < 4; j++)
          k.tube("metal", Array.from({ length: n }, (_, i) => at(i, 4, 2.7 + j * 0.34)), 0.085, j % 2 ? "#a8a4b0" : "#8a8694", 6); // prettier-ignore
        for (const i of [0, n - 1]) {
          k.beam("metal", at(i, 4, 1), at(i, 4, 3.9), 0.1, IRON, 7);
          k.ball("gold", ...at(i, 4, 4), 0.2, BRASS, 9);
        }
        for (let i = 1; i < n - 1; i += 1)
          g.mug(k, ...at(i, 3.95, i % 3 ? 1.1 : 2.36), 1.3);
      });
      put(k, -2.5, -4.9, 0.4, () => g.cask(k, 0.6));
      put(k, 2.5, -4.9, -0.4, () => g.cask(k, 0.6));
      put(k, 0, -5.5, 0, () => g.shelves(k, 2.4, 2.4, g.bottle, seed));
      // The nose guard comes down through the middle. It holds the roof, the lamps and the late guests.
      k.thing("nose guard", () => {
        k.box("metal", 0, 0, 0.6, 0.55, 5, 0.3, "#6a6672", 0, 1.3);
        for (const x of [-1, 1])
          for (const y of [2.3, 3.4]) {
            h.tusk(
              k,
              [x * 0.25, y, 0.6],
              [x * 1, y + 0.1, 0.6],
              [x * 1.3, y + 0.7, 0.6],
              0.12,
            );
            k.drum("metal", x * 1.02, y + 0.14, 0.6, 0.12, 0.05, 8, IRON);
            k.lathe("glow", x * 1.02, y + 0.18, 0.6, [[0.09, 0], [0.07, 0.14], [0, 0.28]], 7, "#ff9a5a"); // prettier-ignore
          }
      });
      // Shields make round tables, as long as nobody leans on the edge.
      for (const [
        x,
        z,
        c,
      ] of [[-3.3, 2.7, "#8a2a3a"], [3.3, 2.7, "#3a4a6a"], [0.2, 3.3, "#d9862e"]] as const) // prettier-ignore
        put(k, s * x, z, 0, () => {
          k.thing("shield table", () => {
            k.drum("metal", 0, 0, 0, 0.1, 0.72, 7, IRON);
            k.drum("metal", 0, 0, 0, 0.36, 0.06, 9, IRON);
            k.lathe(
              "plain",
              0,
              0.68,
              0,
              [
                [0.2, 0],
                [0.8, 0.08],
                [0.8, 0.13],
                [0, 0.17],
              ],
              18,
              c,
            );
            k.hoop("metal", 0, 0.79, 0, 0.8, 0.05, IRON, false, 22);
            k.ball("gold", 0, 0.84, 0, 0.14, BRASS, 9, 0.6);
            for (let i = 0; i < 3; i++) g.mug(k, Math.sin(i * 2.1 + x) * 0.48, 0.84, Math.cos(i * 2.1 + x) * 0.48, 1.2); // prettier-ignore
          });
          for (const a of [0.9, 2.6, 5]) put(k, Math.sin(a) * 1.25, Math.cos(a) * 1.25, a, () => g.stool(k)); // prettier-ignore
        });
      put(k, s * -4.9, -1, s * 1.4, () => g.drums(k, seed));
      put(k, s * 4.9, -0.7, s * -1.4, () => g.trophy(k, 2));
      put(k, s * 4.3, -2.5, s * -1, () => g.armour(k, "#7d7a86"));
    },
  }),

  /** Whoever has a number waits, whoever has none waits for a number. On the wall: what was refused, and why it hums. */
  patent: ({ s, seed }) => ({
    ...{ w: 15, d: 11.4, floor: "planks", wall: "#7c5f70" },
    posts: [
      [-3.6, -3.7, 0],
      [0, -3.7, 0],
      [3.6, -3.7, 0],
      [s * 6, 0.2, s * -1.4],
      [s * -5.9, -0.8, s * 1.4],
    ],
    seats: [
      [s * -2.9, -0.5, Math.PI],
      [s * -0.6, -0.5, s * -1.6],
      [s * 1.7, 0.2, 0],
      [s * 0.4, 1.4, s * 1.6],
      [s * -2.4, 1.4, 1.6],
      [s * -1, 3.2, s * -1.6],
      [s * 2.6, 3.2, s * -1.6],
    ],
    draw(k) {
      k.thing("wall of drawers", () => {
        k.box("plain", 0, 0, -5.4, 11, 5.4, 0.4, "#4a4048");
        for (let i = 0; i < 26; i++)
          for (let j = 0; j < 13; j++) {
            const n = i * 13 + j + seed;
            const out = dice(n) > 0.93 ? 0.24 : 0;
            const [x, y] = [-5.3 + i * 0.424, 0.1 + j * 0.405];
            k.box("plain", x, y, -5.18 + out / 2, 0.38, 0.36, 0.05 + out, shade("#a5704c", 0.78 + dice(n * 3) * 0.4)); // prettier-ignore
            k.box("gold", x, y + 0.15, -5.14 + out, 0.1, 0.04, 0.03, BRASS);
          }
        k.beam("gold", [-5.6, 5.1, -4.95], [5.6, 5.1, -4.95], 0.05, BRASS, 7);
        k.at(s * 2, 0, -4.95, 0, () => h.ladder(k, 5.1, 0.6, 0.5));
      });
      // Ideas; complaints about ideas; and the one that is closed.
      for (const [i, x] of [-3.6, 0, 3.6].entries())
        k.thing("window", () => {
          k.box("plain", x, 0, -2.7, 2.6, 1.05, 0.6, "#b39c80");
          k.box("plain", x, 1.05, -2.6, 2.7, 0.08, 0.86, "#6d5a4e");
          for (const e of [-1.22, 1.22])
            k.box("gold", x + e, 1.1, -2.7, 0.1, 1.7, 0.1, BRASS);
          k.box("gold", x, 2.75, -2.7, 2.7, 0.14, 0.24, BRASS);
          for (let e = -5; e <= 5; e++)
            if (i === 1 || Math.abs(e) > 1) k.beam("gold", [x + e * 0.22, 1.13, -2.7], [x + e * 0.22, 2.75, -2.7], 0.018, BRASS, 4); // prettier-ignore
          if (i === 1) k.box("plain", x, 1.5, -2.66, 1.5, 0.7, 0.04, "#8a2a2a");
          else g.scroll(k, x + 0.5, 1.13, -2.45, seed + i);
          k.ball(
            "glow",
            x,
            3.05,
            -2.7,
            0.15,
            ["#8affb0", "#ff5a4a", "#ffc85a"][i],
            9,
          );
        });
      // The way through the ropes is longer than the room.
      const rope = (pts: [number, number][]) => {
        for (const [i, [x, z]] of pts.entries()) {
          k.drum("gold", s * x, 0, z, 0.17, 0.06, 10, BRASS);
          k.beam("gold", [s * x, 0, z], [s * x, 0.95, z], 0.04, BRASS, 6);
          k.ball("gold", s * x, 0.98, z, 0.08, BRASS, 7);
          const n = pts[i + 1];
          if (n) k.tube("plain", [[s * x, 0.9, z], [(s * (x + n[0])) / 2, 0.68, (z + n[1]) / 2], [s * n[0], 0.9, n[1]]], 0.04, "#8a2a3a", 5); // prettier-ignore
        }
      };
      k.thing("queue ropes", () => {
        rope([[-3.9, 0.45], [-2.2, 0.45], [-0.5, 0.45], [1, 0.45]]); // prettier-ignore
        rope([[-2.6, 2.3], [-0.9, 2.3], [0.8, 2.3], [2.6, 2.3], [2.6, 0.6], [2.6, -0.9]]); // prettier-ignore
        rope([[-3.9, 0.45], [-3.9, 2.3], [-3.9, 4.1], [-2.2, 4.1], [-0.5, 4.1], [1.2, 4.1]]); // prettier-ignore
      });
      k.thing("number machine", () => {
        k.at(s * 4.4, 0, 3.6, s * -0.5, () => {
          k.drum("gold", 0, 0, 0, 0.4, 1.1, 14, COPPER);
          k.ball("gold", 0, 1.3, 0, 0.36, BRASS, 12);
          k.box("plain", 0, 0.8, 0.42, 0.2, 0.5, 0.02, "#f0e6cc");
          k.at(0.42, 1.2, 0, Math.PI / 2, () => h.valve(k, 0.2));
        });
      });
      // The stamp says one word. It needs the weight, for people argue.
      put(k, s * 6.4, -1.9, s * -1.57, () =>
        k.thing("refusing stamp", () => {
          for (const x of [-0.8, 0.8])
            k.box("metal", x, 0, 0, 0.2, 3.7, 0.4, VERDIGRIS);
          k.box("metal", 0, 3.6, 0, 2, 0.3, 0.6, VERDIGRIS);
          k.beam("gold", [0, 2, 0], [0, 4.3, 0], 0.13, BRASS, 8);
          k.box("plain", 0, 1.7, 0, 1.2, 0.35, 0.8, "#8a2a2a");
          k.box("plain", 0, 0, 0, 1.8, 0.75, 1, "#6d5a4e");
          for (let i = 0; i < 5; i++)
            k.box(
              "plain",
              i * 0.03,
              0.75 + i * 0.03,
              0,
              0.9,
              0.03,
              0.6,
              "#f0e6cc",
            );
          k.box("plain", 0.12, 0.905, 0, 0.6, 0.008, 0.24, "#c8342e");
        }),
      );
      // Refused: a hat with a rudder, a spoon for two, a boot that walks alone, a lamp that makes dark.
      put(k, s * -7, 0.9, s * 1.57, () =>
        k.thing("refused inventions", () => {
          for (const y of [0.5, 1.5, 2.5])
            k.box("plain", 0, y, 0, 4.6, 0.08, 0.7, "#b39c80");
          for (const x of [-2.3, 0, 2.3])
            k.box("plain", x, 0, -0.2, 0.1, 3.5, 0.3, "#6d5a4e");
          const P = (x: number, y: number, draw: () => void) =>
            k.at(x, y + 0.08, 0, 0, draw);
          P(-1.7, 1.5, () => {
            k.lathe("plain", 0, 0, 0, [[0.36, 0], [0.2, 0.06], [0.16, 0.36], [0, 0.4]], 11, "#3a4a6a"); // prettier-ignore
            k.box("gold", 0, 0.12, -0.1, 0.03, 0.4, 0.3, BRASS);
          });
          P(-0.7, 1.5, () => {
            for (const e of [-1, 1])
              k.ball("gold", e * 0.4, 0.3, 0, 0.13, BRASS, 8, 0.5);
            k.tube(
              "gold",
              [
                [-0.4, 0.3, 0],
                [0, 0.12, 0],
                [0.4, 0.3, 0],
              ],
              0.03,
              BRASS,
              5,
            );
          });
          P(0.6, 1.5, () => {
            g.boot(k, 0, 0.2, 0, seed);
            for (const e of [-0.16, 0.16])
              k.beam("metal", [e, 0.24, 0], [e * 1.5, 0, 0.1], 0.02, IRON, 4);
            k.at(0, 0.5, 0, 0.6, () => k.gear("gold", 0.14, 0.03, 8, BRASS, 4));
          });
          P(1.6, 1.5, () => {
            k.drum("gold", 0, 0, 0, 0.16, 0.05, 10, BRASS);
            k.ball("plain", 0, 0.3, 0, 0.22, "#15101a", 10);
          });
          P(-1.4, 2.5, () => {
            k.at(0, 0.32, 0, 0, () =>
              k.gear("metal", 0.3, 0.05, 11, COPPER, 3),
            );
            for (const e of [-0.4, 0.4]) k.tri("plain", [[e * 0.4, 0.3, 0.06], [e * 1.4, 0.7, 0.06], [e * 1.5, 0.25, 0.06]], "#c9b2ff"); // prettier-ignore
          });
          P(0.9, 2.5, () => k.lathe("glass", 0, 0, 0, [[0.2, 0], [0.34, 0.3], [0.1, 0.6], [0.14, 0.7]], 10, "#9affc0")); // prettier-ignore
          P(-1.3, 0.5, () => k.at(0, 0.4, 0, 0, () => h.dial(k, 0.34, 0)));
          P(0, 0.5, () => g.chest(k));
          P(1.4, 0.5, () => g.cog(k, 0, 0, 0, seed));
        }),
      );
      // Somebody has waited so long that there is a rug, a lamp and a plant.
      put(k, s * 5.6, 4.6, 0, () => {
        g.rug(k, 2.4, 1.7);
        put(k, 0.4, 0.1, -2.6, () => g.armchair(k));
      });
      put(k, s * 6.9, 5.1, 0, () => g.potted(k, 1.5, seed));
      put(k, s * 6.8, 2.2, s * -1.57, () => g.desk(k, seed));
      put(k, s * -5.7, 4.9, 3, () => g.bench(k, 2));
    },
  }),

  /** Under the roof that goes round. What is on the tables outside is cheaper in here, and one shouldn't ask. */
  bazaar: ({ s, seed }) => {
    const n = 7;
    const a = (i: number) => (i / n) * TAU + 0.45;
    return {
      ...{ w: 13.2, d: 13.2, round: true, floor: "planks", wall: "#a97b4b" },
      posts: Array.from({ length: n }, (_, i): Stand => {
        const [x, z] = inwards(4.05, a(i) + 0.36);
        return [x, z, a(i) + 0.36 + Math.PI];
      }),
      seats: Array.from({ length: 6 }, (_, i): Stand => {
        const b = (i / 6) * TAU + (i === 2 ? -0.1 : 0.2);
        return [Math.sin(b) * 2.7, Math.cos(b) * 2.7, b + (i % 2 ? 0.4 : 2.7)];
      }),
      draw(k) {
        k.thing("turning post", () => {
          k.drum("plain", 0, 0, 0, 1.2, 0.35, 14, "#857a5e");
          k.lathe("plain", 0, 0.35, 0, [[0.5, 0], [0.34, 0.5], [0.34, 3.6], [0.6, 4], [0, 4]], 12, ["#d9508c", "#ffe9c4", "#39b8a8"]); // prettier-ignore
          for (const y of [1.2, 2.2, 3.2])
            k.hoop("gold", 0, y, 0, 0.38, 0.05, BRASS, false, 18);
          for (let i = 0; i < 12; i++) {
            const b = (i / 12) * TAU;
            const c = choose(["#d9508c", "#f0a93a", "#39b8a8", "#7ac943"], i);
            const [x, z] = [Math.sin(b), Math.cos(b)];
            k.tube("plain", [[x * 0.5, 4.15, z * 0.5], [x * 2.2, 3.85, z * 2.2], [x * 4.2, 4.1, z * 4.2]], 0.02, "#c8b8a0", 4); // prettier-ignore
            for (const r of [1.3, 2.3, 3.3]) k.tri("plain", [[x * r - z * 0.14, 3.92, z * r + x * 0.14], [x * r, 3.55, z * r], [x * r + z * 0.14, 3.92, z * r - x * 0.14]], c); // prettier-ignore
          }
          // On the step: three cups and a pea. There is no pea.
          k.at(0, 0.35, 0.85, 0, () => {
            for (const x of [-0.3, 0, 0.3]) k.lathe("gold", x, 0, 0, [[0.1, 0], [0.07, 0.17], [0, 0.17]], 9, COPPER); // prettier-ignore
          });
        });
        const wares = [
          g.gem,
          g.bottle,
          g.blade,
          g.boot,
          g.cog,
          g.lampling,
          g.cap,
        ];
        ring(k, n, 5.05, a(0), (i) =>
          k.at(0, 0, 0, Math.PI, () => {
            k.thing("stall", () => {
              const c = choose(
                ["#d9508c", "#7ac943", "#f0a93a", "#39b8a8", "#c84a3a"],
                i + seed,
              );
              k.box(
                "plain",
                0,
                0,
                0.1,
                2.1,
                0.78,
                0.7,
                shade("#857a5e", 0.8 + dice(i) * 0.4),
              );
              k.box("plain", 0, 0.78, 0.1, 2.24, 0.06, 0.86, "#4b463c");
              for (let j = 0; j < 12; j++)
                wares[i](
                  k,
                  -0.86 + (j % 6) * 0.34,
                  0.84,
                  j < 6 ? -0.12 : 0.28,
                  seed + i * 9 + j,
                );
              h.awning(k, 2.4, 1.3, 2.5, c);
              k.ball("glow", 0, 1.98, 0.1, 0.12, "#ffd37a", 8);
            });
          }),
        );
        // It fell off a cart. So did the cart.
        put(k, s * 1.7, -2.4, 0.7, () => g.crates(k, seed, 3, g.ingot));
        put(k, s * -1.9, -2, -0.9, () => g.cart(k, "none"));
        put(k, s * -2.4, 1.6, 0.4, () => g.chest(k));
        put(k, s * 2.3, 1.7, 0, () => g.rug(k, 1.8, 1.4));
      },
    };
  },

  /** Under the second terrace it is dark, warm and wet, and supper glows. One may talk here, but not of mushroom soup. */
  mushrooms: ({ s, seed }) => ({
    ...{ w: 17, d: 17, round: true, floor: "hides", wall: "#4f5a44" },
    floors: ["#4a3a30", "#3f322a"],
    posts: [
      ...[0.9, 2.2, 3.6, 5].map((a) => inwards(4.2, a)),
      [s * -1.4, 1.9, 2.4],
    ],
    seats: [
      [s * 1.7, 1.6, -2.2],
      [0.2, 2.3, 3.1],
      [s * 6.5, 1.2, s * -1.6],
      [s * -6.4, 1.5, s * 1.6],
      [s * -0.4, 6.4, 3.1],
      [s * 2, -3.6, 0.3],
    ],
    draw(k) {
      const tree = (x: number, z: number, y: number, r: number, c: string) =>
        k.thing("great mushroom", () => {
          k.lathe("plain", x, 0, z, [[r * 0.3, 0], [r * 0.2, y * 0.3], [r * 0.17, y * 0.8], [r * 0.24, y]], 12, "#d8ccb0"); // prettier-ignore
          k.lathe("plain", x, y - r * 0.12, z, [[r * 0.2, 0.06], [r, 0], [r * 0.9, r * 0.24], [r * 0.5, r * 0.46], [0, r * 0.54]], 18, c); // prettier-ignore
          k.lathe("glow", x, y - r * 0.13, z, [[r * 0.96, -0.02], [r * 0.2, 0.05]], 18, shade("#8affb0", 0.4)); // prettier-ignore
          for (let i = 0; i < 9; i++) {
            const [a, q] = [i * 2.4, r * (0.3 + (i % 3) * 0.22)];
            k.ball("plain", x + Math.sin(a) * q, y + r * (0.36 - (i % 3) * 0.12), z + Math.cos(a) * q, r * 0.1, "#ffe9d8", 7, 0.6); // prettier-ignore
          }
        });
      tree(0, 0, 3.3, 2.1, "#d9508c");
      tree(s * -5.2, -3.6, 2.7, 1.3, "#4f9a8a");
      tree(s * 5.3, -3.4, 2.4, 1.15, "#7c5f9a");
      // A bench goes round the stem of the biggest; the best talks are had there.
      k.thing("round bench", () => {
        k.lathe(
          "plain",
          0,
          0.38,
          0,
          [
            [1.3, 0],
            [1.3, 0.09],
            [0.75, 0.09],
          ],
          20,
          "#857a5e",
        );
        ring(k, 7, 1.1, 0, () =>
          k.box("plain", 0, 0, 0, 0.12, 0.4, 0.12, "#4b463c"),
        );
      });
      // Beds in two rings, with gaps to walk through.
      const bed = (r: number, from: number, to: number, c: number) =>
        k.thing("ring bed", () => {
          const m = Math.round((to - from) * r * 0.9);
          for (let i = 0; i < m; i++) {
            const b = from + ((i + 0.5) / m) * (to - from);
            const [x, z] = [Math.sin(b) * r, Math.cos(b) * r];
            k.at(x, 0, z, b, () => {
              const w = ((to - from) * r) / m + 0.2;
              k.box(
                "plain",
                0,
                0,
                0,
                w,
                0.4,
                1.1,
                shade("#4b463c", 0.85 + dice(i + c) * 0.3),
              );
              k.box("plain", 0, 0.4, 0, w, 0.05, 0.9, "#2a201a");
              for (let j = 0; j < 4; j++) {
                const nth = seed + c * 31 + i * 7 + j;
                g.mushroom(k, (dice(nth) - 0.5) * w * 0.8, 0.44, (dice(nth * 3) - 0.5) * 0.7, 0.3 + dice(nth * 5) * 0.65, nth, j % 2 === 0); // prettier-ignore
              }
            });
          }
        });
      for (let i = 0; i < 4; i++)
        bed(3.1, 0.35 + (i * TAU) / 4, 1.25 + (i * TAU) / 4, i);
      for (let i = 0; i < 5; i++)
        bed(5.6, 0.55 + (i * TAU) / 5, 1.35 + (i * TAU) / 5, i + 9);
      k.thing("drip pipes", () => {
        for (const r of [3.1, 5.6])
          k.hoop(
            "metal",
            0,
            4,
            0,
            r,
            0.06,
            r > 4 ? VERDIGRIS : COPPER,
            false,
            40,
          );
        for (let i = 0; i < 4; i++) {
          const b = (i / 4) * TAU + 0.1;
          k.beam("metal", [Math.sin(b) * 3.1, 4, Math.cos(b) * 3.1], [Math.sin(b) * 7.6, 4, Math.cos(b) * 7.6], 0.05, IRON, 5); // prettier-ignore
        }
        for (let i = 0; i < 14; i++) {
          const [b, r] = [(i / 14) * TAU, i % 2 ? 3.1 : 5.6];
          k.ball("water", Math.sin(b) * r, 3.85 - dice(i + seed) * 1.6, Math.cos(b) * r, 0.05, "#7fd8ff", 6, 1.5); // prettier-ignore
        }
      });
      const wall = (b: number, draw: () => void, r = 7.7) =>
        put(k, Math.sin(b) * r, Math.cos(b) * r, b + Math.PI, draw);
      wall(3.1, () => g.shelves(k, 3, 2.3, g.cap, seed));
      wall(2, () => g.line(k, 2.6, seed, "caps"));
      wall(-2, () => g.crates(k, seed, 3, g.cap));
      wall(1.25, () => g.barrel(k, VERDIGRIS));
      // They grow faster when somebody sings. Slower, when it is Uncle.
      wall(-1.25, () => g.drums(k, seed), 7.4);
      wall(-0.55, () => g.bench(k, 1.8));
      k.thing("wheelbarrow", () =>
        k.at(s * 4.2, 0, 6.1, s * 0.6, () => {
          k.box("plain", 0, 0.35, 0, 0.8, 0.4, 1.1, "#77705f", 0, 1.2);
          k.at(0, 0.25, 0.75, Math.PI / 2, () => k.hoop("metal", 0, 0, 0, 0.24, 0.05, IRON, true, 14)); // prettier-ignore
          for (const x of [-0.34, 0.34]) {
            k.beam(
              "plain",
              [x, 0.4, -0.4],
              [x, 0.6, -1.2],
              0.035,
              "#4b463c",
              5,
            );
            k.beam("plain", [x, 0, -0.4], [x, 0.4, -0.4], 0.035, "#4b463c", 5);
          }
          k.ball("plain", 0, 0.72, 0, 0.44, "#2a201a", 9, 0.6);
        }),
      );
    },
  }),

  /** The ladder begins here. Beside it hangs all one needs, and a list of who came back without a hat. */
  ladder: ({ s, seed }) => ({
    ...{ w: 10.4, d: 10.4, round: true, floor: "planks", wall: "#96543f" },
    posts: [
      [0, 1.7, Math.PI],
      [s * -2.9, -0.9, s * 1],
      [s * 2.7, -1.2, s * -0.8],
      [s * 3.2, 1.6, s * -1.7],
      [s * -1.6, -2.8, 0.4],
    ],
    seats: [
      [s * -2.4, 2.4, 2.4],
      [s * 1.5, 3.2, -2.8],
      [s * -0.6, 3.6, 3],
      [s * -3.5, 1, s * 1.6],
      [s * 1.4, -2.9, -0.4],
    ],
    draw(k) {
      k.thing("foot of the ladder", () => {
        k.drum("plain", 0, 0, 0, 1.25, 0.3, 14, "#4a4048");
        k.hoop("gold", 0, 0.3, 0, 1.25, 0.05, BRASS, false, 24);
        for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) // prettier-ignore
          k.beam(
            "metal",
            [x * 0.7, 0.3, z * 0.7],
            [x * 0.5, 5.2, z * 0.5],
            0.08,
            RUST,
            6,
          );
        for (let i = 0; i < 4; i++) {
          const [y0, y1] = [0.4 + i * 1.2, 1.6 + i * 1.2];
          for (const e of [-1, 1]) {
            k.beam(
              "metal",
              [e * 0.64, y0, -0.64],
              [e * 0.6, y1, 0.6],
              0.035,
              IRON,
              4,
            );
            k.beam(
              "metal",
              [-0.64, y0, -0.64],
              [0.6, y1, -0.6],
              0.035,
              IRON,
              4,
            );
          }
        }
        for (let y = 0.6; y < 5.1; y += 0.36) k.beam("gold", [-0.62, y, 0.62], [0.62, y, 0.62], 0.045, BRASS, 5); // prettier-ignore
      });
      // Polishers, from the short one for near crystals to the one that takes two gnomes.
      k.thing("polishing poles", () => {
        k.box("plain", 0, 0, -4.7, 3.4, 0.4, 0.4, "#6d5a4e");
        k.box("plain", 0, 2, -4.85, 3.4, 0.12, 0.16, "#6d5a4e");
        for (let i = 0; i < 8; i++) {
          const [x, y] = [-1.5 + i * 0.43, 2 + i * 0.36];
          k.beam("plain", [x, 0.3, -4.6], [x, y, -4.7], 0.03, "#77705f", 5);
          k.ball("plain", x, y + 0.1, -4.7, 0.16, choose(["#e8c65a", "#4fa8c9", "#e07a4a", "#d8c7a2"], i + seed), 9, 0.8); // prettier-ignore
        }
      });
      put(k, s * -3.8, -2.3, s * 1, () =>
        g.shelves(k, 2.2, 2.6, g.lampling, seed),
      );
      put(k, s * 3.7, -2.5, s * -1, () =>
        g.shelves(k, 2.2, 2.6, g.lampling, seed + 5),
      );
      // A worn-out crystal gets a cushion. It is polished too, or it sulks.
      put(k, s * 3.6, 0.2, s * -1.5, () =>
        k.thing("old crystal", () => {
          k.box("plain", 0, 0, 0, 0.9, 0.7, 0.9, "#b39c80", 0, 0.9);
          k.ball("plain", 0, 0.78, 0, 0.48, "#9a4a5a", 12, 0.35);
          k.lathe("glow", 0, 0.82, 0, [[0.12, 0], [0.3, 0.4], [0.2, 0.9], [0, 1.25]], 6, "#4aa8c8"); // prettier-ignore
        }),
      );
      // Boots with hooks, in pairs; and hats, as many as came back.
      put(k, s * -4.5, 0.6, s * 1.5, () =>
        k.thing("boots and hats", () => {
          k.box("plain", 0, 0.3, 0, 2, 0.08, 0.5, "#b39c80");
          for (const x of [-0.95, 0.95])
            k.box("plain", x, 0, 0, 0.08, 2.3, 0.4, "#6d5a4e");
          k.box("plain", 0, 1.9, -0.1, 2, 0.1, 0.1, "#6d5a4e");
          for (let i = 0; i < 5; i++) {
            g.boot(k, -0.75 + i * 0.38, 0.38, 0, i + seed);
            if (i !== 1 && i !== 3) k.lathe("plain", -0.75 + i * 0.38, 1.5, 0.02, [[0.2, 0], [0.1, 0.05], [0.02, 0.42], [0, 0.42]], 9, choose(["#c84a3a", "#4fa8c9", "#e8c65a"], i)); // prettier-ignore
          }
        }),
      );
      k.thing("oil tank", () => {
        k.at(s * 4.2, 0, 1.9, s * -1.8, () => {
          for (const x of [-0.5, 0.5])
            k.box("plain", x, 0, 0, 0.14, 0.8, 0.7, "#6d5a4e");
          k.beam("metal", [-0.75, 1.25, 0], [0.75, 1.25, 0], 0.46, COPPER, 14);
          k.beam("gold", [0, 0.9, 0.3], [0, 0.85, 0.6], 0.05, BRASS, 6);
          k.lathe(
            "metal",
            0,
            0,
            0.6,
            [
              [0.16, 0],
              [0.22, 0.3],
              [0.18, 0.3],
            ],
            10,
            IRON,
          );
        });
      });
      put(k, s * -3.2, 3, 2.3, () => g.bench(k, 1.8));
      put(k, s * 2.7, 3.7, 0.2, () => {
        g.round(k, 0.55);
        g.mug(k, 0.1, 0.8, 0.1);
        g.lampling(k, -0.2, 0.8, 0, seed);
      });
      k.thing("rope belts", () => {
        for (const [i, a] of [2.35, 2.65].entries())
          k.at(
            Math.sin(a) * 4.2 * s,
            1.5,
            Math.cos(a) * 4.2,
            a * s + Math.PI,
            () => {
              k.box("plain", 0, -1.5, -0.1, 0.1, 1.9, 0.1, "#6d5a4e");
              k.hoop(
                "plain",
                0,
                0,
                0,
                0.26,
                0.045,
                ["#c8b8a0", "#a8906a"][i],
                true,
                16,
              );
            },
          );
      });
    },
  }),

  /** The house swings a little. The lamps hang straight and everything else leans; after two mugs it is the other way round. */
  dangle: ({ s, seed }) => ({
    ...{ w: 9.4, d: 8, floor: "planks", wall: "#a97b4b" },
    posts: [
      [s * 1.4, -2.9, 0],
      [s * 3, -2.9, 0],
      [s * -1.2, -0.7, s * -0.8],
      [s * -3.6, 1.2, s * 1.5],
      [s * 0.3, 3, 2.8],
    ],
    seats: [
      [s * 1.3, -0.4, Math.PI],
      [s * 3, -0.4, Math.PI],
      [s * -3.4, -1, s * 1.4],
      [s * -1.4, 2.9, 2.4],
      [s * 3.7, 2.8, -2.4],
      [s * 1.5, 2.9, -2.8],
    ],
    draw(k) {
      // Half a boat that never saw water. Now it has at least seen beer.
      k.thing("boat bar", () => {
        const P = (t: number, y: number): V3 => [
          s * (2.2 + t * 2.1),
          y,
          -1.3 +
            Math.sqrt(Math.max(0, 1 - t * t)) * 0.55 * (0.7 + y * 0.35) -
            0.35,
        ];
        for (let i = 0; i < 10; i++) {
          const [a, b] = [-1 + i * 0.2, -0.8 + i * 0.2];
          for (let j = 0; j < 4; j++) {
            const q: [V3, V3, V3, V3] = [P(a, j * 0.26), P(b, j * 0.26), P(b, j * 0.26 + 0.27), P(a, j * 0.26 + 0.27)]; // prettier-ignore
            if (s < 0) q.reverse();
            k.quad(
              "plain",
              q,
              shade(
                j % 2 ? "#39b8a8" : "#857a5e",
                0.85 + dice(i + j * 7) * 0.25,
              ),
            );
          }
        }
        k.box("plain", s * 2.2, 1.04, -1.4, 4.3, 0.09, 0.95, "#4b463c");
        k.box("plain", s * 2.2, 0, -1.75, 4.1, 1.04, 0.08, "#4b463c");
        for (let i = 0; i < 6; i++)
          (i % 2 ? g.mug : g.bottle)(
            k,
            s * (0.6 + i * 0.62),
            1.13,
            -1.35,
            i % 2 ? 1.1 : seed + i,
          );
      });
      k.thing("tied bottles", () => {
        for (const y of [0.9, 1.6, 2.3]) {
          k.box("plain", s * 2.2, y, -3.8, 4.2, 0.07, 0.36, "#857a5e");
          k.beam(
            "plain",
            [s * 0.15, y + 0.24, -3.6],
            [s * 4.25, y + 0.24, -3.6],
            0.018,
            "#c8b8a0",
            4,
          );
          for (let i = 0; i < 11; i++) if (dice(i + y * 9 + seed) > 0.2) g.bottle(k, s * (0.35 + i * 0.37), y + 0.07, -3.8, i + y); // prettier-ignore
        }
        for (const x of [0.12, 4.28])
          k.box("plain", s * x, 0, -3.8, 0.1, 3, 0.36, "#4b463c");
      });
      // Tables on chains stay level when the floor doesn't.
      for (const [x, z] of [[-2.4, 0.9], [2.4, 1.5]]) // prettier-ignore
        k.thing("hanging table", () => {
          k.drum("plain", s * x, 0.76, z, 0.82, 0.08, 14, "#857a5e");
          k.hoop("metal", s * x, 0.8, z, 0.82, 0.03, RUST, false, 20);
          for (let i = 0; i < 3; i++) {
            const a = (i / 3) * TAU + 0.4;
            h.chain(k, [s * x + Math.sin(a) * 0.76, 0.84, z + Math.cos(a) * 0.76], [s * x + 0.24, 4.7, z], 0.025); // prettier-ignore
          }
          for (const a of [0.4, 2.5, 4.6]) g.mug(k, s * x + Math.sin(a) * 0.45, 0.84, z + Math.cos(a) * 0.45, 1.1); // prettier-ignore
          g.loaf(k, s * x, 0.84, z, seed + x);
        });
      for (const [
        x,
        z,
        a,
      ] of [[-3.5, 0.3, 1.3], [-2.4, 2.1, 3.1], [1.2, 1.6, 1.6], [3.6, 1.7, -1.6], [2.5, 2.7, 3.1]]) // prettier-ignore
        put(k, s * x, z, a * s, () => g.stool(k));
      // One looks down through it. Then one has another.
      k.thing("the hole", () => {
        k.at(s * -2.9, 0, -2.4, 0, () => {
          k.box("plain", 0, 0, 0, 2.3, 0.03, 1.8, "#160c0c");
          k.box("glow", 0, 0.03, 0, 1.2, 0.012, 0.9, "#8a2a0a");
          for (const x of [-0.6, 0, 0.6])
            k.box("metal", x, 0.03, 0, 0.07, 0.05, 1.8, RUST);
          k.box("glass", 0, 0.08, 0, 2.2, 0.03, 1.7, "#ffb08a");
          h.railing(k, [[-1.15, 0.9], [-1.15, -0.9], [1.15, -0.9], [1.15, 0.9]], 0.9, "#77705f"); // prettier-ignore
        });
      });
      // All lean the same way, for it is the room that is crooked.
      k.thing("leaning lamps", () => {
        for (const [i, [x, z]] of [
          [-3.4, 2.9],
          [-0.4, 1.9],
          [0.4, -1.1],
          [3.9, 0.3],
        ].entries()) {
          // prettier-ignore
          const [y, l] = [4.7, 1.4 + (i % 2) * 0.4];
          const at: V3 = [s * x + l * 0.22, y - l, z];
          k.beam("metal", [s * x, y, z], at, 0.02, IRON, 4);
          k.lathe("metal", at[0], at[1], z, [[0.28, 0], [0.1, 0.2], [0.02, 0.26]], 9, RUST); // prettier-ignore
          k.ball("glow", at[0] + 0.02, at[1] - 0.05, z, 0.13, "#d8f07a", 8);
        }
      });
      k.thing("supper bucket", () => {
        k.at(s * -4.1, 0, 2.7, 0, () => {
          for (const x of [-0.35, 0.35])
            k.beam("plain", [x, 0, -0.3], [0, 2.2, -0.3], 0.05, "#4b463c", 5);
          k.at(0, 2.1, -0.1, 0, () =>
            k.hoop("metal", 0, 0, 0, 0.18, 0.05, RUST, true, 12),
          );
          k.beam("plain", [0, 2, -0.1], [0, 0.9, 0.1], 0.02, "#c8b8a0", 4);
          k.lathe("plain", 0, 0.4, 0.1, [[0.2, 0], [0.28, 0.42], [0.22, 0.42]], 10, "#77705f"); // prettier-ignore
          g.loaf(k, 0, 0.74, 0.1, seed);
        });
      });
      put(k, s * -4.3, -0.6, s * 1.57, () => g.bench(k, 1.6));
    },
  }),
};
