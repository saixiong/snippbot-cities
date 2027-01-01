/** The places you can use, each a building of its own kind, and the strange things round the city. */
import * as THREE from "three";
import { ARCADE, Kit, SHOP, TALL, WINDOWS, type Stuff, type V3 } from "./kit";
import { GOLD, noble, PALE, shade, SILVER, tower, tree } from "./city";
import {
  at,
  COTTAGES,
  dice,
  edge,
  ground,
  ISLETS,
  on,
  NINE_HIGH,
  platform,
  RIVER,
  rim,
  SPOT,
  type Spot,
} from "./plan";
import { water, type Stuffs, type Weather } from "./stuff";
import type { SkyState } from "./types";

export interface Now {
  state: SkyState;
  night: number;
}
export interface Moving {
  group: THREE.Object3D;
  move(t: number, dt: number, now: Now): void;
  /** the place it belongs to */
  of?: string;
}
const TAU = Math.PI * 2;
const ringOf = (n: number, f: (a: number, i: number) => void, turn = 0) => {
  for (let i = 0; i < n; i++) f(turn + (i / n) * TAU, i);
};
const pt = (a: number, r: number, y = 0): V3 => [
  Math.sin(a) * r,
  y,
  Math.cos(a) * r,
];

/** A line with some points as one without corners: `n` steps between each two. */
const bend = <T extends number[]>(pts: readonly T[], n: number): T[] => {
  const out: T[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map(
      (j) => pts[Math.min(pts.length - 1, Math.max(0, i + j))],
    );
    for (let s = 0; s < n; s++) {
      const t = s / n;
      out.push(
        b.map(
          (_, k) =>
            0.5 *
            (2 * b[k] +
              (c[k] - a[k]) * t +
              (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
              (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3),
        ) as T,
      );
    }
  }
  return [...out, [...pts[pts.length - 1]] as T];
};
/** A bent tube: where it goes, and how thick it is there. */
const bent = (
  k: Kit,
  stuff: Stuff,
  pts: [x: number, y: number, z: number, r: number][],
  col: string,
  sides = 16,
  n = 7,
) => {
  const all = bend(pts, n);
  k.tube(
    stuff,
    all.map(([x, y, z]): V3 => [x, y, z]),
    all.map((q) => q[3]),
    col,
    sides,
  );
};
/** A round window that sits in a wall: `r` is how far that wall is from the middle. */
const porthole = (k: Kit, a: number, y: number, r: number, size: number) =>
  k.at(Math.sin(a) * r, y, Math.cos(a) * r, a, () => {
    k.tube(
      "gold",
      [
        [0, 0, -0.7],
        [0, 0, 0.1],
      ],
      size * 1.08,
      GOLD,
      24,
    );
    k.pane("glow", 0, 0, 0.12, size, "#ffcf87");
    k.hoop("gold", 0, 0, 0.12, size * 1.04, size * 0.14, GOLD, true, 24);
    for (const [x, z] of [
      [1, 0],
      [0, 1],
    ])
      k.beam(
        "gold",
        [-x * size, -z * size, 0.13],
        [x * size, z * size, 0.13],
        size * 0.05,
        GOLD,
        4,
      );
  });

export function wonders(k: Kit, stuffs: Stuffs) {
  const moving: Moving[] = [];
  /** Where steam or smoke rises: place, size and how dense. */
  const steam: { of: string; at: V3; size: number; alpha: number }[] = [];
  let here: Spot = SPOT.castle;
  const place = (id: string, draw: () => void) => {
    here = SPOT[id];
    k.seed = id.length * 31 + id.charCodeAt(1);
    if (id !== "castle")
      k.own(id, [here.x, here.y, here.z], () =>
        k.at(here.x, here.y, here.z, here.face, draw),
      );
  };
  /** A part of the place that moves by itself. */
  const part = (
    x: number,
    y: number,
    z: number,
    build: (k: Kit) => void,
    move: (g: THREE.Group, t: number, now: Now, dt: number) => void,
  ) => {
    const mine = new Kit();
    mine.seed = k.seed;
    build(mine);
    const inner = mine.meshes(stuffs);
    const group = new THREE.Group();
    group.position.set(...on(here, x, y, z));
    group.rotation.y = here.face;
    group.add(inner);
    moving.push({
      group,
      of: here.id,
      move: (t, dt, now) => move(inner, t, now, dt),
    });
  };
  const puff = (x: number, y: number, z: number, size = 3, alpha = 0.4) =>
    steam.push({ of: here.id, at: on(here, x, y, z), size, alpha });
  const plinth = (r: number, col = "#dfe4ed") =>
    k.lathe(
      "stone",
      0,
      -2.5,
      0,
      [
        [r + 0.4, 0],
        [r + 0.4, 2.6],
        [r, 2.6],
        [r, 2.8],
        [0, 2.8],
      ],
      40,
      col,
    );

  // The Crooked Teapot: a tea house in a silver teapot, poured now and then.
  place("teapot", () => {
    plinth(6.6);
    k.at(0, 0.2, -0.6, 0, () => {
      const blue = "#3a62b8";
      const belly = bend(
        [
          [2.7, 0],
          [2.95, 0.4],
          [4.35, 1.5],
          [5.1, 3.2],
          [4.85, 4.9],
          [3.9, 6.3],
          [2.8, 7],
        ],
        5,
      ) as [number, number][];
      k.lathe(
        "metal",
        0,
        0,
        0,
        belly,
        56,
        belly.map(([, y]) =>
          (y > 0.3 && y < 1.3) || (y > 4.7 && y < 6) ? blue : "#eef2f8",
        ),
      );
      k.hoop("gold", 0, 7, 0, 2.85, 0.22, GOLD, false, 56);
      k.hoop("gold", 0, 0.4, 0, 2.98, 0.18, GOLD, false, 56);
      k.at(0.12, 7.02, 0, 0, () => {
        k.dome("metal", 0, 0, 0, 2.75, 1.7, "#eef2f8", 48);
        k.hoop("gold", 0, 0.08, 0, 2.72, 0.16, GOLD, false, 48);
        k.ball("gold", 0, 2.1, 0, 0.62, GOLD, 24);
        k.lathe(
          "gold",
          0,
          2.6,
          0,
          [
            [0.2, 0],
            [0, 1.8],
          ],
          12,
          GOLD,
        );
      });
      // The spout grows out of the belly, and is open at its end.
      bent(
        k,
        "metal",
        [
          [3.9, 2.1, 0, 1.35],
          [5.6, 2.7, 0, 1.02],
          [6.7, 4.4, 0, 0.74],
          [7.5, 6.3, 0, 0.56],
          [8.7, 7.4, 0, 0.62],
        ],
        "#eef2f8",
        28,
        8,
      );
      k.tube(
        "gold",
        [
          [8.42, 7.15, 0],
          [8.86, 7.55, 0],
        ],
        [0.72, 0.76],
        GOLD,
        28,
      );
      k.tube(
        "plain",
        [
          [8.8, 7.49, 0],
          [8.89, 7.58, 0],
        ],
        0.56,
        "#5b3420",
        24,
      );
      bent(
        k,
        "gold",
        [
          [-3.7, 5.9, 0, 0.4],
          [-5.6, 6.7, 0, 0.42],
          [-7.3, 5.9, 0, 0.44],
          [-7.5, 4, 0, 0.44],
          [-6.2, 2.4, 0, 0.4],
          [-4.2, 2.2, 0, 0.38],
        ],
        GOLD,
        20,
        8,
      );
      for (const [a, y, r, size] of [
        [0.62, 3.8, 5.05, 0.75],
        [-0.62, 3.8, 5.05, 0.75],
        [1.15, 3.4, 5.08, 0.6],
        [-1.15, 3.4, 5.08, 0.6],
        [Math.PI, 3.8, 5.05, 0.8],
        [2.4, 3.6, 5.08, 0.7],
        [-2.4, 3.6, 5.08, 0.7],
      ])
        porthole(k, a, y, r, size);
      // A porch that comes out of the belly down to the plate.
      k.box("plain", 0, 0.1, 3.75, 2.1, 3, 2.3, "#274583");
      k.box("gold", 0, 0.1, 4.87, 1.7, 2.72, 0.1, GOLD);
      k.box("glow", 0, 0.1, 4.93, 1.4, 2.5, 0.06, "#ffc978");
      k.beam("gold", [0, 0.1, 4.97], [0, 2.6, 4.97], 0.04, GOLD, 4);
      k.hip("gold", 0, 3.1, 3.95, 2.8, 1, 2.6, GOLD);
    });
    // Cups big enough to sit in.
    for (const [x, z, c] of [
      [-4.4, 4.4, "#d86f8a"],
      [4.3, 4.6, "#5c9ad0"],
      [0.2, 6.1, "#e5a94a"],
    ] as [number, number, string][]) {
      k.lathe(
        "plain",
        x,
        0.3,
        z,
        [
          [1.2, 0],
          [1.5, 0.16],
          [1.4, 0.17],
          [0.55, 0.12],
          [0.5, 0.2],
          [0.72, 0.42],
          [0.92, 0.78],
          [1.02, 1.2],
          [0.96, 1.2],
          [0.9, 0.95],
        ],
        32,
        ["#f4f5f8", "#f4f5f8", "#e4e7ee", c, c, c, c, "#ffffff", c],
      );
      k.drum("water", x, 1.2, z, 0.95, 0.12, 32, "#c77b3a");
      bent(
        k,
        "plain",
        [
          [x + 0.9, 1.34, z, 0.09],
          [x + 1.4, 1.3, z, 0.09],
          [x + 1.4, 0.8, z, 0.09],
          [x + 0.8, 0.78, z, 0.09],
        ],
        c,
        10,
        5,
      );
    }
    puff(8.9, 7.8, -0.6, 2.6, 0.5);
    puff(9.2, 9.4, -0.6, 3.4, 0.3);
  });

  // Snailshell Oddments: things nobody needs, sold inside a shell.
  place("oddments", () => {
    plinth(6.6);
    const turns = 3.1;
    const n = 110;
    const slow = 74 / n;
    const pts: V3[] = [];
    const rs: number[] = [];
    for (let i = 0; i <= n; i++) {
      const a = -0.5 + (i / n) * turns * TAU;
      const q = 4.3 * Math.exp(-0.034 * i * slow);
      pts.push([
        Math.cos(a) * q * 0.98 - 0.4,
        4.6 + Math.sin(a) * q * 0.98,
        -0.8 + i * slow * 0.022,
      ]);
      rs.push(q * 0.6);
    }
    // One shell from its mouth to its middle, whose colour changes on the way.
    const tints = [
      ...(["#f0d9e4", "#e2b9d0", "#c9a4d8", "#a9a4e0", "#8fb4e6"] as const),
      "#f0d9b0",
    ];
    k.tube(
      "metal",
      pts,
      rs,
      pts.map((_, i) => tints[Math.min(5, Math.floor((i / n) * 6))]),
      36,
    );
    for (let i = 0; i < n; i += 7) {
      const a = -0.5 + (i / n) * turns * TAU;
      k.at(pts[i][0], pts[i][1], pts[i][2], 0, () =>
        k.tube(
          "gold",
          Array.from({ length: 17 }, (_, j): V3 => {
            const b = (j / 16) * TAU;
            const q = rs[i] * 1.02;
            return [
              Math.cos(a) * Math.cos(b) * q,
              Math.sin(a) * Math.cos(b) * q,
              Math.sin(b) * q,
            ];
          }),
          0.075,
          GOLD,
          5,
        ),
      );
    }
    k.ball("gold", pts[n][0], pts[n][1], pts[n][2] + 0.6, 0.6, GOLD, 12);
    // The mouth of the shell is the door, and the snail left its house open.
    k.at(3.7, 0.2, 1.4, 0.35, () => {
      k.box("plain", 0, 0, -0.9, 2.6, 3.2, 3.2, "#7a3f63");
      k.box("glow", 0, 0.1, 0.72, 1.7, 2.6, 0.06, "#ffcb80");
      k.tube(
        "gold",
        Array.from({ length: 12 }, (_, i): V3 => {
          const a = (i / 11) * Math.PI;
          return [Math.cos(a) * 1.35, 2 + Math.sin(a) * 1.6, 0.75];
        }),
        0.13,
        GOLD,
        6,
      );
    });
    // The snail lies under its shell from tail to head.
    bent(
      k,
      "plain",
      [
        [-5.2, 0.4, -1.4, 0.14],
        [-2.8, 0.7, -0.6, 0.95],
        [0, 0.8, 1.2, 1.35],
        [2.6, 0.8, 3.7, 1.2],
        [4.7, 1.1, 5, 0.95],
        [6, 2, 5.4, 0.72],
        [6.3, 3.1, 5.4, 0.62],
        [6.4, 3.5, 5.4, 0.3],
      ],
      "#d8b0c6",
      20,
      6,
    );
    for (const s of [-1, 1]) {
      bent(
        k,
        "plain",
        [
          [6.25, 3.1, 5.4 + s * 0.2, 0.2],
          [6.6, 4.3, 5.4 + s * 0.6, 0.13],
          [6.5, 5.1, 5.4 + s * 0.75, 0.1],
        ],
        "#d8b0c6",
        10,
        5,
      );
      k.ball("glow", 6.5, 5.3, 5.4 + s * 0.75, 0.3, "#8fe8ff", 16);
    }
    // A yard full of finds.
    ringOf(
      5,
      (a, i) => {
        const [x, , z] = pt(a - 0.9, 5.1);
        const c = ["#d9667a", "#5aa8c0", "#e0a13f", "#8d6cc0", "#5aa88a"][i];
        k.lathe(
          "glass",
          x,
          0.3,
          z,
          [
            [0.45, 0],
            [0.55, 0.9],
            [0.2, 1.4],
            [0.24, 1.8],
            [0, 1.8],
          ],
          12,
          c,
        );
        k.ball("glow", x, 0.95, z, 0.2, c, 8);
      },
      2.4,
    );
    k.at(-3.6, 0.3, 4.6, 0.4, () => {
      k.box("plain", 0, 0, 0, 1.6, 2.6, 0.9, "#6b4a63");
      k.lathe(
        "gold",
        0,
        2.6,
        0,
        [
          [0.6, 0],
          [0, 1.2],
        ],
        8,
        GOLD,
      );
      k.at(0, 1.8, 0.5, 0, () =>
        k.hoop("gold", 0, 0, 0, 0.55, 0.08, GOLD, true, 18),
      );
    });
  });
  part(
    -3.6,
    2.1,
    5.2,
    (q) => {
      q.beam("gold", [0, 0, 0], [0, 0.48, 0], 0.05, GOLD, 4);
      q.beam("gold", [0, 0, 0], [0.3, 0, 0], 0.05, GOLD, 4);
    },
    (g, t) => {
      g.rotation.z = t * 1.7;
    },
  );

  // The Grand Orrery, in the middle of the parade.
  place("orrery", () => {
    k.lathe(
      "stone",
      0,
      -2,
      0,
      [
        [8.2, 0],
        [8.2, 2.3],
        [7.2, 2.3],
        [7.2, 2.7],
        [6.2, 2.7],
        [6.2, 3.1],
        [0, 3.1],
      ],
      40,
      "#eceff5",
    );
    ringOf(12, (a) => {
      const [x, , z] = pt(a, 7.7);
      k.lathe(
        "gold",
        x,
        0.3,
        z,
        [
          [0.24, 0],
          [0.12, 0.3],
          [0.12, 1],
          [0.3, 1.2],
          [0, 1.9],
        ],
        8,
        GOLD,
      );
    });
    k.lathe(
      "gold",
      0,
      1.1,
      0,
      [
        [1.9, 0],
        [1.2, 0.8],
        [0.5, 1.6],
        [0.36, 6.6],
      ],
      18,
      GOLD,
    );
    k.at(0, 1.2, 0, 0, () =>
      ringOf(4, (a) =>
        k.tube(
          "gold",
          [pt(a, 5.4, 0), pt(a, 3.6, 1.2), pt(a, 2, 3.6), pt(a, 0.4, 5)],
          [0.22, 0.18, 0.16, 0.14],
          PALE,
          7,
        ),
      ),
    );
  });
  part(
    0,
    9,
    0,
    (q) => {
      q.ball("glow", 0, 0, 0, 1.35, "#ffc75e", 20);
      ringOf(16, (a, i) =>
        q.beam(
          "gold",
          [Math.cos(a) * 1.2, Math.sin(a) * 1.2, 0],
          [Math.cos(a) * (i % 2 ? 2 : 2.5), Math.sin(a) * (i % 2 ? 2 : 2.5), 0],
          0.09,
          GOLD,
          4,
        ),
      );
    },
    (g, t) => {
      g.rotation.set(0.3, t * 0.25, 0);
    },
  );
  [
    [3.3, 0.34, "#8fb7e8", 0.5, 0.2, 0],
    [4.7, 0.5, "#e28f6b", 0.33, -0.28, 1],
    [6.1, 0.74, "#7fd0b0", 0.21, 0.36, 0],
    [7.4, 0.95, "#d9c3f0", 0.14, -0.2, 1],
  ].forEach(([r, s, c, v, tilt, moon], i) =>
    part(
      0,
      9,
      0,
      (q) => {
        q.hoop(
          "gold",
          0,
          0,
          0,
          r as number,
          0.1,
          i % 2 ? PALE : GOLD,
          false,
          64,
        );
        q.ball("metal", r as number, 0, 0, s as number, c as string, 16);
        // It turns on an arm from the sun, and so does its moon round it.
        q.beam("gold", [0, 0, 0], [r as number, 0, 0], 0.045, PALE, 5);
        q.beam("gold", [0, 0, 0], [-(r as number), 0, 0], 0.045, PALE, 5);
        const far = (r as number) + (s as number) * 1.7;
        q.beam(
          "gold",
          [r as number, 0, 0],
          [far, moon ? 0 : 0.2, 0],
          0.03,
          PALE,
          4,
        );
        if (moon)
          q.hoop(
            "gold",
            r as number,
            0,
            0,
            (s as number) * 1.6,
            0.06,
            PALE,
            false,
            24,
          );
        else
          q.ball(
            "gold",
            (r as number) + (s as number) * 1.7,
            0.2,
            0,
            0.16,
            PALE,
            8,
          );
      },
      (g, t) => {
        g.rotation.set(tilt as number, t * (v as number) + i * 1.9, 0);
      },
    ),
  );

  // Moonwater Baths: a turquoise dome, and pools that step down in front of it.
  place("baths", () => {
    const tile = "#5fc4cf";
    const pale = "#eef5f7";
    k.at(0, 0, -5.4, 0, () => {
      k.box("stone", 0, -2.5, 0, 16, 3, 10.5, "#dbe6ea");
      k.drum("stone", 0, 0.5, 0, 4.9, 4.4, 24, pale, ARCADE);
      k.hoop("gold", 0, 4.9, 0, 5.1, 0.2, GOLD);
      k.dome("metal", 0, 4.9, 0, 5, 5.4, tile, 32, 0.1);
      ringOf(12, (a) =>
        k.tube(
          "gold",
          Array.from({ length: 9 }, (_, i): V3 => {
            const q = (i / 8) * Math.PI * 0.5;
            const r =
              5.04 * Math.cos(q) * (1 + 0.1 * Math.sin(q * 2) * (1 - i / 9));
            return pt(a, r, 4.9 + 5.42 * (Math.sin(q) + 0.035 * (i / 9) ** 4));
          }),
          0.08,
          GOLD,
          4,
        ),
      );
      k.drum("glass", 0, 10.2, 0, 0.9, 1.3, 12, "#d9f6ff");
      k.lathe(
        "gold",
        0,
        11.5,
        0,
        [
          [1.1, 0],
          [0.5, 1],
          [0.15, 2.4],
          [0, 4.4],
        ],
        14,
        GOLD,
      );
      for (const [x, z, r] of [
        [-6, 2.6, 2.1],
        [6, 2.6, 2.1],
        [-6, -3, 1.7],
        [6, -3, 1.7],
      ]) {
        k.drum("stone", x, 0.5, z, r, 3.2, 16, pale, TALL);
        k.dome("metal", x, 3.7, z, r * 1.06, r * 1.25, "#7fd3da", 20, 0.12);
        k.lathe(
          "gold",
          x,
          3.6 + r * 1.25,
          z,
          [
            [0.24, 0],
            [0, 1.9],
          ],
          8,
          GOLD,
        );
        puff(x, 7.4, z - 5.4, 3.2, 0.35);
      }
      for (const s of [-1, 1])
        tower(k, s * 8.6, -1, -4, 0.95, 11, 5, { sides: 12, wall: pale });
      for (let i = -4; i <= 4; i++) {
        k.drum("stone", i * 1.5, 0.5, 5, 0.22, 2.7, 10, "#ffffff");
        k.drum("gold", i * 1.5, 3.1, 5, 0.3, 0.2, 10, GOLD);
      }
      k.box("stone", 0, 3.3, 4.7, 13.2, 0.5, 1.5, "#ffffff");
    });
    for (let s = 0; s < 3; s++) {
      const y = 0.6 - s * 0.75;
      const r = 3.2 - s * 0.25;
      for (const x of s === 1 ? [-3.7, 3.7] : s === 2 ? [0] : [0, -6.4, 6.4]) {
        const z = 1.7 + s * 3.7;
        const q = x && s === 0 ? 2.2 : r;
        k.lathe(
          "stone",
          x,
          y - 2.4,
          z,
          [
            [q + 0.5, 0],
            [q + 0.5, 2.7],
            [q, 2.7],
            [q, 2.4],
          ],
          28,
          "#f2f6f8",
        );
        k.drum("water", x, y - 0.4, z, q, 0.42, 28, "#46d3dc");
        k.hoop("gold", x, y + 0.32, z, q + 0.25, 0.08, GOLD, false, 28);
        puff(x, y + 0.8, z, 3, 0.3);
      }
    }
    ringOf(3, (_, i) => {
      const c = ["#e8839b", "#f0c050", "#8d7fd0"][i];
      k.lathe(
        "plain",
        -7.4 + i * 1.7,
        0.1,
        6.8 + i,
        [
          [0.05, 0],
          [0.05, 1.7],
          [1.1, 1.7],
          [0, 2.3],
        ],
        10,
        c,
      );
    });
  });

  // The Organ Baths: a steam house that is also an organ. The pipes breathe in turn.
  place("steamhouse", () => {
    plinth(7.8, "#e9dfd6");
    const rose = "#c9825f";
    k.box("stone", 0, 0.3, -1.8, 11, 4.6, 6.4, "#f0e6dd", ARCADE);
    k.box("gold", 0, 4.8, -1.8, 11.5, 0.24, 6.9, GOLD);
    for (let i = -6; i <= 6; i++) {
      const h = 13.2 - Math.abs(i) * 1.05 - (i % 2 ? 0.9 : 0);
      const r = 0.42;
      k.lathe(
        "metal",
        i * 0.86,
        5,
        -2.4,
        [
          [r * 0.5, 0],
          [r, 1.1],
          [r, h],
          [r * 0.82, h],
          [r * 0.82, h - 0.5],
          [0, h - 0.5],
        ],
        14,
        i % 2 ? "#dfe5ef" : rose,
      );
      k.hoop("gold", i * 0.86, 5 + h, -2.4, r * 1.05, 0.07, GOLD, false, 14);
      k.quad(
        "plain",
        [
          [i * 0.86 - 0.18, 6.6, -1.96],
          [i * 0.86 + 0.18, 6.6, -1.96],
          [i * 0.86, 7.2, -1.94],
          [i * 0.86, 7.2, -1.94],
        ],
        "#2b2230",
      );
      if (i % 2 === 0) puff(i * 0.86, 5.6 + h, -2.4, 2.2, 0.5);
    }
    for (const s of [-1, 1]) {
      k.drum("stone", s * 6.2, 0.3, 0.4, 1.7, 5.4, 16, "#f4ece5", TALL);
      k.dome("metal", s * 6.2, 5.7, 0.4, 1.8, 2.2, rose, 18, 0.35);
      k.lathe(
        "gold",
        s * 6.2,
        7.95,
        0.4,
        [
          [0.2, 0],
          [0, 2.2],
        ],
        8,
        GOLD,
      );
    }
    // Keys to walk in over, and tubs like copper kettles.
    for (let i = 0; i < 11; i++)
      k.box("stone", -4 + i * 0.8, 0.3, 2.6, 0.74, 0.35, 2.2, "#fbfbfc");
    for (let i = 0; i < 10; i++)
      if (i % 7 !== 2 && i % 7 !== 6)
        k.box("plain", -3.6 + i * 0.8, 0.6, 2.2, 0.42, 0.25, 1.3, "#20232e");
    for (const x of [-4.6, 0, 4.6]) {
      k.lathe(
        "metal",
        x,
        0.3,
        5.7,
        [
          [0.7, 0],
          [1.35, 0.5],
          [1.4, 1.2],
          [1.25, 1.2],
          [1.22, 0.9],
        ],
        18,
        rose,
      );
      k.drum("water", x, 1.3, 5.7, 1.24, 0.1, 18, "#5fd2d6");
      puff(x, 2.1, 5.7, 2.2, 0.4);
    }
  });

  // The Ninefold Table: nine round floors, every second one turning.
  const NINE = { h: NINE_HIGH, r: (i: number) => 7.6 - i * 0.62 };
  const floor = (q: Kit, i: number) => {
    const r = NINE.r(i);
    const wood = ["#8d4a4f", "#7a4a78"][i % 2];
    q.seed = 300 + i;
    q.drum("stone", 0, 0.3, 0, r * 0.64, NINE.h - 0.3, 24, "#fbeedd", SHOP);
    q.lathe(
      "stone",
      0,
      0,
      0,
      [
        [r * 0.5, -0.28],
        [r, 0],
        [r, 0.26],
        [0, 0.26],
      ],
      32,
      ["#d9cdd8", "#ffffff", "#e9dccb"],
    );
    q.hoop("gold", 0, 0.92, 0, r * 0.985, 0.075, GOLD, false, 36);
    q.hoop("gold", 0, 0.14, 0, r * 1.01, 0.1, GOLD, false, 36);
    ringOf(18, (a) =>
      q.beam(
        "gold",
        pt(a, r * 0.98, 0.2),
        pt(a, r * 0.98, 0.95),
        0.04,
        GOLD,
        4,
      ),
    );
    q.lathe(
      "metal",
      0,
      NINE.h - 0.75,
      0,
      [
        [r * 0.98, 0],
        [r * 0.84, 0.24],
        [r * 0.64, 0.75],
      ],
      32,
      wood,
    );
    ringOf(
      9,
      (a, j) => {
        q.ball(
          "glow",
          ...pt(a, r * 0.94, NINE.h - 1.15),
          0.2,
          j % 2 ? "#ffb15c" : "#ff8f6a",
          8,
        );
        q.beam(
          "gold",
          pt(a, r * 0.94, NINE.h - 0.95),
          pt(a, r * 0.94, NINE.h - 0.7),
          0.03,
          GOLD,
          4,
        );
      },
      i,
    );
    ringOf(
      6,
      (a) => {
        const [x, , z] = pt(a, r * 0.81);
        q.drum("plain", x, 0.26, z, 0.32, 0.5, 9, "#ffffff");
        q.ball("glow", x, 0.86, z, 0.07, "#ffd694", 5);
        for (const s of [-1, 1])
          q.ball(
            "plain",
            x + Math.cos(a) * 0.5 * s,
            0.5,
            z - Math.sin(a) * 0.5 * s,
            0.17,
            ["#c44f63", "#3f6fb0", "#3f8f78"][
              Math.round(a * 3 + s) % 3 < 0
                ? 0
                : Math.abs(Math.round(a * 3 + s)) % 3
            ],
            6,
          );
      },
      i * 0.7,
    );
  };
  place("ninefold", () => {
    plinth(8.8, "#efe3d6");
    for (let i = 0; i < 9; i += 2)
      k.at(0, 0.6 + i * NINE.h, 0, 0, () => floor(k, i));
    const y = 0.6 + 9 * NINE.h;
    k.lathe(
      "gold",
      0,
      y,
      0,
      [
        [3, 0],
        [1.7, 1],
        [0.8, 2.6],
        [0.3, 5.4],
        [0, 9],
      ],
      20,
      GOLD,
    );
    k.hoop("gold", 0, y, 0, 3.05, 0.16, GOLD);
    for (const s of [-1, 1]) {
      k.lathe(
        "plain",
        s * 2.3,
        0.3,
        8.1,
        [
          [0.4, 0],
          [0.62, 0.7],
          [0.54, 0.7],
          [0.5, 0.6],
          [0, 0.6],
        ],
        14,
        ["#c4584a", "#c4584a", "#c4584a", "#5d432f"],
      );
      k.ball("plain", s * 2.3, 1.6, 8.1, 0.85, "#4f9160", 14);
    }
    puff(0, 5, 0, 3, 0.12);
  });
  for (let i = 1; i < 9; i += 2)
    part(
      0,
      0.6 + i * NINE.h,
      0,
      (q) => floor(q, i),
      (g, t) => {
        g.rotation.y = t * 0.06 * (i % 4 === 1 ? 1 : -1);
      },
    );

  // The Upside-Down Supper House: it hangs under the edge of the city.
  place("chandelier", () => {
    k.box("stone", 0, -1, -2.2, 5.4, 5.2, 4, "#f3ece2", ARCADE);
    k.hip("gold", 0, 4.2, -2.2, 6, 2.2, 4.6, GOLD);
    for (const s of [-1, 1]) {
      k.tube(
        "gold",
        [
          [s * 1.8, 3.6, -1],
          [s * 1.8, 5.4, 3],
          [s * 1.2, 4.6, 6.4],
          [0, 3.2, 8],
        ],
        [0.36, 0.34, 0.3, 0.3],
        GOLD,
        8,
      );
      k.tube(
        "gold",
        [
          [s * 1.8, -3, -0.4],
          [s * 1.8, 1, 2.6],
          [s * 1.8, 5.2, 3],
        ],
        0.2,
        PALE,
        6,
      );
    }
    k.quad(
      "stone",
      [
        [-1.3, 0.05, 6.6],
        [1.3, 0.05, 6.6],
        [1.3, 0.05, -0.4],
        [-1.3, 0.05, -0.4],
      ],
      "#ece7e0",
    );
    for (const s of [-1, 1])
      k.beam("gold", [s * 1.3, 0.8, -0.4], [s * 1.3, 0.8, 6.4], 0.08, GOLD, 5);
  });
  part(
    0,
    0,
    8,
    (q) => {
      q.beam("gold", [0, 3.3, 0], [0, -20, 0], 0.4, GOLD, 10);
      ringOf(6, (a) =>
        q.tube(
          "gold",
          [[0, 3.2, 0], pt(a, 1.4, 1.6), pt(a, 6, -1.2)],
          [0.1, 0.09, 0.12],
          PALE,
          5,
        ),
      );
      for (let i = 0; i < 6; i++) {
        const r = 6.2 - i * 0.92;
        const y = -1.4 - i * 3.1;
        q.seed = 600 + i;
        q.lathe(
          "stone",
          0,
          y - 2.7,
          0,
          [
            [r * 0.62, 0],
            [r * 0.7, 2.7],
          ],
          26,
          "#fbeedd",
          SHOP,
        );
        q.lathe(
          "metal",
          0,
          y - 2.9,
          0,
          [
            [r * 0.6, 0],
            [r * 1.02, 0.35],
            [r * 1.02, 0.6],
            [r * 0.6, 0.6],
          ],
          30,
          ["#a4576a", "#ffffff", "#ffffff"],
        );
        q.hoop("gold", 0, y - 1.75, 0, r * 1.0, 0.075, GOLD, false, 34);
        q.hoop("gold", 0, y - 2.45, 0, r * 1.02, 0.12, GOLD, false, 34);
        ringOf(12, (a) => {
          q.beam(
            "gold",
            pt(a, r * 1.02, y - 2.45),
            pt(a, r * 1.04, y - 2.95),
            0.03,
            GOLD,
            4,
          );
          q.beam("gold", pt(a, r, y - 2.4), pt(a, r, y - 1.72), 0.045, GOLD, 4);
          q.lathe(
            "glow",
            ...pt(a, r * 1.04, y - 3.7),
            [
              [0, 0],
              [0.2, 0.45],
              [0, 0.85],
            ],
            7,
            "#ffb868",
          );
        });
        q.drum("metal", 0, y, 0, r * 0.76, 0.3, 26, "#8f6aa0");
      }
      q.lathe(
        "gold",
        0,
        -26,
        0,
        [
          [0, 0],
          [0.3, 2.6],
          [1.1, 5],
          [0.6, 6],
          [0.4, 6.3],
        ],
        14,
        GOLD,
      );
      q.ball("glow", 0, -26.2, 0, 0.4, "#fff0b8", 10);
    },
    (g, t) => {
      g.rotation.set(
        Math.sin(t * 0.32) * 0.022,
        Math.sin(t * 0.08) * 0.3,
        Math.cos(t * 0.27) * 0.02,
      );
    },
  );

  // Thunderfoot Station: a glass vault high over the parade, on four golden legs.
  place("station", () => {
    const { x: px, y, z: pz, turn } = platform();
    k.at(px, 0, pz, turn, () => {
      for (const s of [-1, 1]) {
        k.box("stone", s * 3.7, y - 0.35, 0, 2.5, 0.7, 17, "#f0f3f8");
        k.box("gold", s * 2.5, y + 0.3, 0, 0.14, 0.12, 17, GOLD);
        // The outer rail, open where the stair's landing meets it: between the bench and the lamp, z 5.95 to 6.5 on the
        // near platform, -3.3 to -2.75 on the far one (its stair stands clear of the houses behind it).
        const [g0, g1] = s < 0 ? [5.95, 6.5] : [-3.3, -2.75];
        k.box("gold", s * 4.9, y + 0.3, (g0 - 8.5) / 2, 0.14, 0.75, g0 + 8.5, PALE);
        k.box("gold", s * 4.9, y + 0.3, (g1 + 8.5) / 2, 0.14, 0.75, 8.5 - g1, PALE);
        // The legs; on the near side the one by the stair stands a little further along, clear of its lowest turn.
        for (const z of s < 0 ? [-6.4, 0, 7.0] : [-6.4, 0, 6.4]) {
          k.tube(
            "stone",
            [
              [s * 5.6, -0.6, z],
              [s * 4.6, y * 0.55, z],
              [s * 3.7, y - 0.3, z],
            ],
            [0.62, 0.4, 0.5],
            "#eef1f7",
            10,
          );
          k.lathe(
            "gold",
            s * 4.62,
            y * 0.55 - 0.2,
            z,
            [
              [0.5, 0],
              [0.62, 0.2],
              [0.5, 0.4],
            ],
            10,
            GOLD,
          );
        }
        for (const z of [-5, 0, 5]) {
          k.box("plain", s * 4.3, y + 0.35, z, 0.5, 0.35, 1.8, "#5a6f9c");
          k.beam(
            "gold",
            [s * 4.7, y + 0.35, z + 1.6],
            [s * 4.7, y + 2.6, z + 1.6],
            0.06,
            GOLD,
            5,
          );
          k.ball("glow", s * 4.7, y + 2.75, z + 1.6, 0.24, "#ffd08a", 8);
        }
      }
      // The vault.
      const N = 14;
      const A = (i: number, z: number, r = 5.1): V3 => {
        const a = (i / N) * Math.PI;
        return [Math.cos(a) * r, y + 0.4 + Math.sin(a) * r * 1.25, z];
      };
      // The glass is open over the rail's openings, as high as a door (its two lowest panes on that side), so that
      // whoever comes off a landing walks through onto the platform.
      const DOORS: [number, number, number][] = [
        [-1, 5.95, 6.5],
        [1, -3.3, -2.75],
      ];
      const door = (i: number) => DOORS.find(([s]) => (s < 0 ? i >= N - 2 : i < 2));
      for (let j = 0; j < 8; j++) {
        const [z0, z1] = [-8.5 + j * 2.125, -8.5 + (j + 1) * 2.125];
        for (let i = 0; i < N; i++) {
          const d = door(i);
          const parts: [number, number][] =
            d && d[1] < z1 && d[2] > z0
              ? ([
                  [z0, Math.max(z0, d[1])],
                  [Math.min(z1, d[2]), z1],
                ] as [number, number][]).filter(([a, b]) => b - a > 0.01)
              : [[z0, z1]];
          for (const [a, b] of parts)
            k.quad("glass", [A(i, b), A(i, a), A(i + 1, a), A(i + 1, b)], "#cfe9ff");
        }
      }
      for (let j = 0; j <= 8; j++) {
        const z = -8.5 + j * 2.125;
        // A rib that would stand in a door ends over it.
        const cut = DOORS.find(([, a, b]) => z > a - 0.15 && z < b + 0.15);
        const [from, to] = !cut ? [0, N] : cut[0] < 0 ? [0, N - 2] : [2, N];
        k.tube(
          "gold",
          Array.from({ length: to - from + 1 }, (_, i) => A(from + i, z, 5.15)),
          j % 8 ? 0.11 : 0.24,
          GOLD,
          6,
        );
      }
      for (const i of [3, 7, 11])
        k.beam("gold", A(i, -8.5), A(i, 8.5), 0.09, PALE, 5);
      for (let j = 0; j < 5; j++)
        k.lathe(
          "gold",
          0,
          y + 6.75,
          -6.4 + j * 3.2,
          [
            [0.2, 0],
            [0.1, 0.8],
            [0, 2.2],
          ],
          7,
          GOLD,
        );
      // Up by a round stair in a tower with a clock.
      k.at(6.9, 0, 6, 0, () => {
        tower(k, 0, -0.6, 0, 1.35, y + 7, 6.5, { sides: 14, wall: "#f0f3f8" });
        ringOf(4, (a) =>
          k.at(...pt(a, 1.33, y + 3.4), a, () => {
            k.at(0, 0, 0.02, 0, () => {
              k.tube(
                "gold",
                [
                  [0, 0, -0.5],
                  [0, 0, 0.02],
                ],
                0.84,
                GOLD,
                24,
              );
              k.pane("glow", 0, 0, 0.03, 0.8, "#fff1cf");
              k.hoop("gold", 0, 0, 0.03, 0.8, 0.13, GOLD, true, 18);
              k.beam("gold", [0, 0, 0.08], [0, 0.55, 0.08], 0.05, "#2a2f44", 4);
              k.beam(
                "gold",
                [0, 0, 0.08],
                [0.35, 0.1, 0.08],
                0.05,
                "#2a2f44",
                4,
              );
            });
          }),
        );
      });
      // A round stair up to each platform, from the street where it is (the ground falls away under the station's
      // ends), turning so that its top step points onto the landing and no step runs under it; the landing meets the
      // platform at the opening in its rail.
      for (const s of [-1, 1])
        k.at(0, 0, 0, s < 0 ? 0 : Math.PI, () => {
          // Turned round for the far platform: there its post stands at z -2.4, between The Paper Menagerie and
          // The Trumpeter's.
          const post = s < 0 ? 5.6 : 2.4;
          const [wx, , wz] = k.to([-6.8, 0, post]);
          const foot = ground(wx, wz) - k.to([0, 0, 0])[1];
          const rise = (y + 0.2) / 26;
          const from = Math.min(0, -Math.ceil(-foot / rise));
          for (let i = from; i < 26; i++) {
            const a = Math.PI / 2 + (25 - i) * 0.42;
            k.at(-6.8, (i / 26) * (y + 0.2), post, a, () =>
              k.box("stone", 0, 0, 0.95, 0.84, 0.24, 1.7, "#e4e9f1"),
            );
          }
          k.beam("gold", [-6.8, Math.min(-0.5, foot - 0.3), post], [-6.8, y + 1.6, post], 0.26, GOLD, 9);
          k.box("stone", -5.35, y - 0.3, post + 0.35, 1.1, 0.55, 1.3, "#f0f3f8");
        });
    });
  });

  // Argent Court, the greatest of the noble houses.
  place("court", () => {
    k.at(0, 0, 0, 0, () => noble(k, 4, 1.2), 1.18);
    for (const s of [-1, 1])
      k.quad(
        "plain",
        [
          [s * 4.8 - 0.5, 1.4, 3.09],
          [s * 4.8 + 0.5, 1.4, 3.09],
          [s * 4.8 + 0.5, 4.6, 3.09],
          [s * 4.8 - 0.5, 4.6, 3.09],
        ],
        "#7a3f8a",
      );
  });

  // The Landing: a pier over nothing, a great crane, and the lift.
  place("landing", () => {
    k.box("stone", -3.6, -1.6, -3.4, 7, 6.6, 5, "#dde6f2", ARCADE);
    k.hip("metal", -3.6, 5, -3.4, 7.6, 3.2, 5.6, "#6f8fc0");
    tower(k, -6.6, -1, -1.4, 1, 11, 5.5, { flag: "#4f7fd0" });
    k.box("plain", 0, -0.5, 5.9, 8, 0.6, 17.2, "#a98560");
    // The rock it is built on, and the struts that go down to it.
    k.lathe(
      "plain",
      -1.2,
      -13,
      -3.2,
      [
        [0.5, 0],
        [2.4, 3.6],
        [4.2, 8.4],
        [5.4, 11.4],
        [0, 11.6],
      ],
      9,
      ["#5f6778", "#6d7587", "#7b8396", "#7b8396"],
    );
    for (let i = 0; i < 14; i++)
      k.box("plain", 0, 0.1, 0.2 + i * 1.06, 8.1, 0.06, 0.12, "#7f6146");
    for (const s of [-1, 1]) {
      k.tube(
        "stone",
        [
          [s * 1.1 - 0.6, -9, -1.8],
          [s * 3, -4.4, 5.4],
          [s * 3.2, -0.4, 11.8],
        ],
        [0.8, 0.5, 0.42],
        "#cfd8e6",
        8,
      );
      for (let i = 0; i < 8; i++) {
        k.drum("gold", s * 3.9, 0.1, i * 2 + 0.2, 0.09, 1, 6, GOLD);
      }
      k.beam("gold", [s * 3.9, 1.05, 0], [s * 3.9, 1.05, 14.4], 0.06, GOLD, 5);
    }
    // The crane, with a wheel to wind it.
    k.tube(
      "gold",
      [
        [-2.6, 0, 9],
        [-2, 5.4, 10.6],
        [-0.6, 9, 12],
        [0, 8.6, 17],
      ],
      [0.42, 0.36, 0.32, 0.24],
      GOLD,
      9,
    );
    k.tube(
      "gold",
      [
        [2.6, 0, 9],
        [2, 5.4, 10.6],
        [0.6, 9, 12],
        [0, 8.6, 17],
      ],
      [0.42, 0.36, 0.32, 0.24],
      GOLD,
      9,
    );
    k.beam("plain", [0, 8.5, 17], [0, -19, 17], 0.07, "#d8c49a", 5);
    k.beam("gold", [-2, 5.4, 10.6], [2, 5.4, 10.6], 0.2, PALE, 10);
    k.at(2.3, 0.1, 2.4, 0, () => {
      for (let i = 0; i < 5; i++)
        k.box(
          "plain",
          (i % 3) * 1 - 1,
          Math.floor(i / 3) * 0.95,
          dice(i) * 0.6,
          0.9,
          0.9,
          0.9,
          ["#b08a5a", "#9b774e", "#c49b66"][i % 3],
        );
    });
  });
  // The rope goes on to the town: too long to be a part of the pier's own model.
  k.at(here.x, here.y, here.z, here.face, () =>
    k.beam("plain", [0, -19, 17], [0, -140, 17], 0.07, "#d8c49a", 5),
  );
  part(
    0,
    5.4,
    10.6,
    (q) => {
      q.at(0, 0, 0, Math.PI / 2, () => {
        q.gear("gold", 1.8, 0.16, 16, GOLD);
        q.beam("gold", [0, 0, -0.3], [0, 0, 0.3], 0.46, GOLD, 16);
      });
    },
    (g, t) => {
      g.rotation.x = t * 0.5;
    },
  );
  part(
    0,
    0,
    17,
    (q) => {
      q.box("glass", 0, -1.5, 0, 2.2, 2.4, 2.2, "#d9efff");
      q.box("gold", 0, -1.7, 0, 2.5, 0.25, 2.5, GOLD);
      q.hip("gold", 0, 0.9, 0, 2.7, 1.2, 2.7, GOLD);
      for (const x of [-1.1, 1.1])
        for (const z of [-1.1, 1.1])
          q.beam("gold", [x, -1.5, z], [x, 0.95, z], 0.08, GOLD, 5);
      q.ball("glow", 0, 0.3, 0, 0.26, "#ffd08a", 8);
    },
    (g, t, now) => {
      g.position.y =
        now.state.city.engine >= 20 ? 1 + (Math.sin(t * 0.17) - 1) * 9 : 1;
    },
  );

  // Hearth Kitchen: one long table, and a chimney like a pepper mill.
  place("kitchen", () => {
    plinth(6.6, "#e9ddd0");
    k.box("stone", 0, 0.3, -2, 9.4, 4, 5, "#f3e6d8", ARCADE);
    k.gable("metal", 0, 4.3, -2, 9.6, 3.2, 5.4, "#a85f4a", "#f3e6d8");
    k.beam("gold", [-5, 7.5, -2], [5, 7.5, -2], 0.13, GOLD);
    k.lathe(
      "stone",
      3,
      3,
      -3,
      [
        [1.3, 0],
        [1, 3],
        [0.8, 6.4],
        [1.25, 7.2],
        [1.3, 8],
      ],
      16,
      "#e8d3bf",
    );
    k.dome("metal", 3, 11, -3, 1.35, 1.2, "#b8664a", 16);
    k.ball("gold", 3, 12.5, -3, 0.4, GOLD, 10);
    puff(3, 13.4, -3, 3.4, 0.45);
    puff(3, 15, -3, 4.6, 0.3);
    // The table, with bowls.
    k.box("plain", 0, 0.95, 3.7, 9.4, 0.16, 1.2, "#9a6b45");
    for (const x of [-4, 0, 4])
      k.box("plain", x, 0.2, 3.7, 0.24, 0.8, 0.9, "#7c5436");
    for (const s of [-1, 1]) {
      k.box("plain", 0, 0.6, 3.7 + s * 1.15, 9, 0.12, 0.4, "#8a5d3d");
      for (const x of [-4, 0, 4])
        k.box("plain", x, 0.25, 3.7 + s * 1.15, 0.2, 0.4, 0.34, "#7c5436");
    }
    for (let i = 0; i < 9; i++) {
      k.lathe(
        "plain",
        -4 + i,
        1.11,
        3.7,
        [
          [0.1, 0],
          [0.26, 0.17],
        ],
        10,
        "#ffffff",
      );
      if (i % 2) k.ball("glow", -3.5 + i, 1.18, 3.7, 0.08, "#ffd08a", 6);
    }
    // Lamps on a line between two posts.
    const line = (x: number): V3 => [x, 2.95 + (x / 4.3) ** 2 * 0.75, 5.3];
    k.tube(
      "gold",
      Array.from({ length: 13 }, (_, i) => line(-4.3 + (i * 8.6) / 12)),
      0.03,
      GOLD,
      4,
    );
    for (const s of [-1, 1])
      k.beam(
        "plain",
        [s * 4.3, 0, 5.3],
        [s * 4.3, 3.8, 5.3],
        0.1,
        "#7c5436",
        7,
      );
    for (let i = 0; i < 6; i++)
      k.ball(
        "glow",
        -3.5 + i * 1.4,
        line(-3.5 + i * 1.4)[1] - 0.14,
        5.3,
        0.17,
        "#ffbd70",
        7,
      );
    // A ladle for a sign.
    k.tube(
      "gold",
      [
        [-5.6, 0.3, 1.6],
        [-5.7, 5.6, 1.6],
        [-5.2, 7.4, 1.6],
        [-4.4, 7, 1.6],
      ],
      [0.18, 0.14, 0.14, 0.14],
      GOLD,
      7,
    );
    k.dome("gold", -4.2, 6, 1.6, 0.8, -0.8, GOLD, 24);
    k.beam("gold", [-4.4, 7.05, 1.6], [-4.95, 5.85, 1.6], 0.09, GOLD, 7);
  });

  // Cogworks: gears as tall as a house on its face.
  place("cogworks", () => {
    plinth(7.6, "#d3cdc4");
    k.box("stone", 0, 0.3, -2, 12, 5, 6.4, "#d5d9e0", SHOP);
    for (let i = 0; i < 4; i++) {
      const x = -4.5 + i * 3;
      k.quad(
        "metal",
        [
          [x - 1.5, 5.3, 1.2],
          [x + 1.5, 7.6, 1.2],
          [x + 1.5, 7.6, -5.2],
          [x - 1.5, 5.3, -5.2],
        ],
        "#a9795a",
      );
      k.quad(
        "glass",
        [
          [x + 1.5, 5.3, 1.2],
          [x + 1.5, 5.3, -5.2],
          [x + 1.5, 7.6, -5.2],
          [x + 1.5, 7.6, 1.2],
        ],
        "#ffe0a8",
      );
      k.tri(
        "stone",
        [
          [x - 1.5, 5.3, 1.2],
          [x + 1.5, 5.3, 1.2],
          [x + 1.5, 7.6, 1.2],
        ],
        "#d5d9e0",
      );
      k.tri(
        "stone",
        [
          [x + 1.5, 5.3, -5.2],
          [x - 1.5, 5.3, -5.2],
          [x + 1.5, 7.6, -5.2],
        ],
        "#d5d9e0",
      );
    }
    for (const x of [-5, 5.2]) {
      k.lathe(
        "stone",
        x,
        0.3,
        -5,
        [
          [0.9, 0],
          [0.62, 10],
          [0.85, 10.6],
          [0.85, 11.2],
          [0.6, 11.2],
          [0.6, 10.7],
          [0, 10.7],
        ],
        14,
        "#b98a6c",
      );
      puff(x, 12.6, -5, 3, 0.4);
    }
    ringOf(5, (_, i) => {
      k.at(-4 + i * 2, 0.35, 5.6, i, () => {
        k.gear(
          "metal",
          0.7 + dice(i) * 0.4,
          0.12,
          10,
          ["#b98a5a", "#9aa7b8"][i % 2],
          4,
        );
      });
    });
  });
  for (const [x, y, r, n, v, c] of [
    [-3.2, 4.6, 2.7, 18, 0.35, GOLD],
    [1.1, 6.4, 2.1, 14, -0.45, "#d9dee8"],
    [3.9, 3.8, 2.1, 14, 0.45, "#c98a5c"],
    [0.4, 2.6, 1.6, 11, -0.59, GOLD],
  ] as [number, number, number, number, number, string][])
    part(
      x,
      y,
      1.75,
      (q) => {
        const stuff = c === "#d9dee8" ? "metal" : "gold";
        q.gear(stuff, r, 0.2, n, c);
        // Its axle comes out of the wall.
        q.beam(stuff, [0, 0, -0.9], [0, 0, 0.32], r * 0.2, c, 14);
      },
      (g, t) => {
        g.rotation.z = t * v;
      },
    );

  // Engine Hall: the old engine's head comes up through the streets here.
  place("engine", () => {
    plinth(9, "#cdd2da");
    k.drum("stone", 0, 0.3, 0, 6.6, 6, 28, "#d9dee7", ARCADE);
    k.hoop("gold", 0, 6.3, 0, 6.8, 0.3, GOLD, false, 44);
    k.lathe(
      "metal",
      0,
      6.3,
      0,
      [
        [6.7, 0],
        [5.4, 2],
        [3.2, 3.2],
      ],
      28,
      "#8d99ad",
    );
    k.lathe(
      "glass",
      0,
      9.5,
      0,
      [
        [3.2, 0],
        [3, 3],
        [2, 4.6],
      ],
      20,
      "#ffdcae",
    );
    k.lathe(
      "glow",
      0,
      7,
      0,
      [
        [1.6, 0],
        [2.1, 3],
        [1.4, 5.6],
        [0, 6.4],
      ],
      18,
      "#ff9a4a",
    );
    k.lathe(
      "gold",
      0,
      14,
      0,
      [
        [2.1, 0],
        [1, 1],
        [0.3, 3],
        [0, 6],
      ],
      16,
      GOLD,
    );
    ringOf(
      6,
      (a, i) => {
        const p = pt(a, 6.2, 6.3);
        k.lathe(
          "stone",
          p[0],
          p[1],
          p[2],
          [
            [0.75, 0],
            [0.55, 6.5],
            [0.78, 7.1],
            [0.58, 7.1],
            [0.58, 6.7],
            [0, 6.7],
          ],
          12,
          i % 2 ? "#b98a6c" : "#cfd5df",
        );
        k.hoop("gold", p[0], p[1] + 5.4, p[2], 0.62, 0.08, GOLD, false, 12);
        steam.push({
          of: here.id,
          at: on(here, p[0], p[1] + 8.4, p[2]),
          size: 2.8,
          alpha: 0.35,
        });
        k.tube(
          "gold",
          [pt(a, 6.6, 3), pt(a, 8.6, 3.4), pt(a, 8.8, 0)],
          0.24,
          "#c98a5c",
          8,
        );
      },
      0.5,
    );
  });
  for (const s of [-1, 1])
    part(
      s * 8.6,
      0.3,
      0,
      (q) => {
        q.beam("gold", [0, 0, 0], [0, 7, 0], 0.4, "#dfe4ec", 10);
        q.drum("gold", 0, 6.6, 0, 1.1, 0.7, 16, GOLD);
        q.ball("gold", 0, 7.9, 0, 0.6, PALE, 10);
      },
      (g, t, now) => {
        g.position.y =
          1.6 +
          Math.sin(
            t * (0.5 + now.state.city.engine / 40) + (s > 0 ? 0 : Math.PI),
          ) *
            1.6;
      },
    );

  // The Steps: homes on homes.
  place("steps", () => {
    let n = 0;
    for (const [level, count] of [
      [0, 5],
      [1, 4],
      [2, 3],
      [3, 2],
      [4, 1],
    ])
      for (let i = 0; i < count; i++) {
        n++;
        k.seed = 700 + n;
        const x = (i - (count - 1) / 2) * 2.7 + dice(n) * 0.5;
        const z = 3.4 - level * 2.1;
        const y = level * 2.5;
        const h = 2.6 + dice(n * 3) * 1.1;
        k.box(
          "stone",
          x,
          -1.5,
          z,
          2.5,
          y + h + 1.5,
          2.4,
          ["#eceef4", "#e3ddea", "#dfe8ee", "#f0e7df"][n % 4],
          WINDOWS,
        );
        n % 3
          ? k.hip(
              "metal",
              x,
              y + h,
              z,
              2.8,
              1.6,
              2.7,
              ["#7788a8", "#8c7aa0", "#a07a72"][n % 3],
            )
          : k.dome("gold", x, y + h, z, 1.2, 1.3, GOLD, 14);
        k.box(
          "plain",
          x,
          y + 0.02,
          z + 1.22,
          0.6,
          1.2,
          0.06,
          ["#a6474f", "#3f6fa0", "#4c8a5c"][n % 3],
        );
      }
    for (let i = 0; i < 12; i++)
      k.box(
        "stone",
        -6 + i * 0.12,
        0,
        5 - i * 0.8,
        1.3,
        0.35 + i * 0.85,
        0.8,
        "#f4f5f8",
      );
    tower(k, 0.2, -1.5, -6.4, 0.9, 17.5, 5, {});
  });

  // Wind House: a mast with sails, and a room of glass on top.
  place("windhouse", () => {
    plinth(4.8);
    k.lathe(
      "stone",
      0,
      0.2,
      0,
      [
        [3.4, 0],
        [2.2, 5],
        [1.7, 14],
        [1.6, 21],
      ],
      18,
      "#e9eff7",
      TALL,
    );
    for (const y of [5, 14])
      k.hoop("gold", 0, y, 0, y > 9 ? 1.85 : 2.35, 0.14, GOLD, false, 24);
    k.lathe(
      "stone",
      0,
      21,
      0,
      [
        [1.6, 0],
        [3.3, 1.2],
        [3.3, 1.6],
        [0, 1.6],
      ],
      20,
      "#dfe6f0",
    );
    k.drum("glass", 0, 22.6, 0, 2.5, 2.7, 20, "#cfe9ff");
    k.ball("glow", 0, 23.8, 0, 0.55, "#aee6ff", 12);
    k.hoop("gold", 0, 25.3, 0, 2.6, 0.16, GOLD);
    k.dome("gold", 0, 25.3, 0, 2.6, 2, GOLD, 20);
    k.lathe(
      "gold",
      0,
      27.2,
      0,
      [
        [0.2, 0],
        [0.08, 5],
      ],
      6,
      GOLD,
    );
    k.tube(
      "gold",
      Array.from(
        { length: 60 },
        (_, i): V3 => pt(i * 0.42, 2.9 - i * 0.018, 0.4 + i * 0.35),
      ),
      0.09,
      PALE,
      5,
    );
  });
  part(
    0,
    30.6,
    0,
    (q) => {
      q.beam("gold", [-2.6, 0, 0], [2.8, 0, 0], 0.1, GOLD, 5);
      q.quad(
        "plain",
        [
          [-2.8, -1, 0],
          [-0.8, -0.3, 0],
          [-0.8, 0.3, 0],
          [-2.8, 1, 0],
        ],
        "#4f7fd0",
      );
      q.tube(
        "gold",
        [
          [2.6, 0, 0],
          [3.4, 0, 0],
        ],
        [0.4, 0.001],
        GOLD,
        10,
      );
    },
    (g, t, now) => {
      g.rotation.y =
        ({ north: 0, east: 1.57, south: 3.14, west: 4.71 }[
          now.state.city.heading
        ] ?? 0) +
        Math.sin(t * 0.6) * 0.18;
    },
  );
  for (let i = 0; i < 3; i++)
    part(
      0,
      10 + i * 4,
      0,
      (q) =>
        ringOf(3, (a) => {
          q.beam("gold", pt(a, 1.6), pt(a, 5.4), 0.1, GOLD, 5);
          q.tri(
            "plain",
            [pt(a, 2, 0), pt(a, 5.4, 0), pt(a + 0.35, 3, 3)],
            ["#f4f6fa", "#cfe0f6", "#f4f6fa"][i],
          );
        }),
      (g, t) => {
        g.rotation.y = t * (0.22 + i * 0.1) * (i % 2 ? -1 : 1);
      },
    );

  // The Seed Library: a bud of glass, with drawers for a trunk.
  place("seedhouse", () => {
    plinth(6.2);
    // One of its eight sides looks to the front, for the door.
    k.lathe(
      "stone",
      0,
      0.3,
      0,
      [
        [4.4, 0],
        [4.4, 3.4],
        [0, 3.4],
      ],
      8,
      "#e6e0f0",
      ARCADE,
      Math.PI / 8,
    );
    k.hoop("gold", 0, 3.7, 0, 4.6, 0.18, GOLD, false, 32);
    const pet = (a: number, open: number, col: string, h: number) => {
      const P = (u: number, v: number): V3 => {
        const r =
          (4.4 * Math.sin(Math.PI * (0.28 + v * 0.62)) * (1 - v * 0.55) +
            open * v * v * 2.6) *
          1.02;
        return pt(
          a + (u - 0.5) * (TAU / 6) * (1.02 - v * 0.62),
          r,
          3.7 + v * h,
        );
      };
      for (let i = 0; i < 8; i++)
        for (let j = 0; j < 4; j++)
          k.quad(
            "glass",
            [
              P(j / 4, i / 8),
              P((j + 1) / 4, i / 8),
              P((j + 1) / 4, (i + 1) / 8),
              P(j / 4, (i + 1) / 8),
            ],
            col,
          );
      for (const u of [0, 1])
        k.tube(
          "gold",
          Array.from({ length: 9 }, (_, i) => P(u, i / 8)),
          0.09,
          GOLD,
          5,
        );
    };
    ringOf(6, (a) => pet(a, 0, "#d3c2ff", 10.5));
    ringOf(6, (a) => pet(a, 1.5, "#f0d6ff", 7), Math.PI / 6);
    for (let i = 0; i < 26; i++) {
      const a = dice(i) * TAU;
      const top = pt(a, 0.6 + dice(i * 3) * 2.4, 4.4 + dice(i * 7) * 4);
      k.beam("plain", [top[0], 3.6, top[2]], top, 0.05, "#5f8a5a", 5);
      k.ball(
        "plain",
        ...top,
        0.35 + dice(i * 5) * 0.5,
        ["#5fa36a", "#4f9160", "#e08fb0", "#f0c050"][i % 4],
        7,
      );
    }
    k.ball("glow", 0, 7, 0, 0.7, "#d9c8ff", 12);
    k.lathe(
      "gold",
      0,
      13.9,
      0,
      [
        [0.72, 0],
        [0.2, 1.1],
        [0, 3.4],
      ],
      8,
      GOLD,
    );
    k.box("plain", 0, 0.2, 4.1, 1.5, 2.5, 0.4, "#6a5296");
    k.box("glow", 0, 1.7, 4.29, 0.8, 0.6, 0.06, "#ffd08a");
    k.ball("gold", 0.5, 1.2, 4.36, 0.09, GOLD, 10);
  });

  // Step Gardens. Its beds are drawn from how they really stand.
  place("gardens", () => {
    for (let s = 0; s < 3; s++) {
      const [w, d, y, z] = [19 - s * 2, 5.6, 2.9 - s * 1.45, -5.6 + s * 5.4];
      const low = Math.max(y - 4, -2.5);
      k.box("stone", 0, low, z, w, y - low, d, "#e2e8e4", ARCADE);
      // The lowest stands on a foot of its own, down to the street.
      if (s === 2)
        k.box("stone", 0, y - 4, z, w + 0.4, 1.5, d + 0.4, "#c9d2cc");
      k.box("plain", 0, y, z, w - 0.8, 0.16, d - 0.8, "#5f9a5f");
      // The gold edge, open in the middle where the steps come up.
      for (const e of [-1, 1])
        k.box("gold", (e * (w / 2 + 1.1)) / 2, y, z + d / 2 - 0.1, w / 2 - 1.1, 0.14, 0.18, GOLD);
    }
    // Steps in the middle, between the beds: from the street up to the lowest lawn (the ground falls to the front, so
    // as many as it takes), and from each lawn up to the next.
    const ground0 = () => {
      const [wx, , wz] = k.to([0, 0, 8.4]);
      return ground(wx, wz) - k.to([0, 0, 0])[1];
    };
    const street = Math.min(-0.3, ground0());
    const n = Math.ceil((0.16 - street) / 0.3);
    for (let i = 0; i < n; i++)
      k.box("stone", 0, street - 0.4, 8.0 + i * 0.36 + 0.18, 2.2, 0.16 - ((i + 1) * (0.16 - street)) / n - street + 0.4, 0.36, "#eef1f0");
    for (const [front, low] of [[2.6, 0.16], [-2.8, 1.61]] as const)
      for (let i = 0; i < 5; i++)
        k.box("stone", 0, low - 0.16, front + i * 0.32 + 0.16, 2.2, 1.45 - (i * 1.45) / 5 + 0.16, 0.32, "#eef1f0");
    for (const s of [-1, 1]) {
      // The side stairs, from the street at their foot to the top lawn, the last step level with it.
      const [wx, , wz] = k.to([s * 9.2, 0, 7]);
      const foot = Math.min(0, ground(wx, wz) - k.to([0, 0, 0])[1]);
      for (let i = 0; i < 9; i++)
        k.box(
          "stone",
          s * 9.2,
          foot - 0.4,
          7 - i * 1.5,
          1.6,
          0.4 + ((i + 1) * (3.06 - foot)) / 9,
          1.5,
          "#eef1f0",
        );
      for (let i = 0; i < 3; i++)
        tree(k, s * (7.4 - i), 2.9 - i * 1.45, -6.6 + i * 5.4, 0.9, i * 7 + s);
    }
    for (let i = 0; i < 5; i++)
      k.tube(
        "gold",
        Array.from({ length: 12 }, (_, j): V3 => {
          const a = (j / 11) * Math.PI;
          return [Math.cos(a) * 2, 2.9 + Math.sin(a) * 3.2, -7.4 + i * 0.7];
        }),
        0.08,
        GOLD,
        5,
      );
  });
  const beds: THREE.Group[] = [];
  let was = "";
  moving.push({
    group: Object.assign(new THREE.Group(), { name: "beds" }),
    move(_t, _dt, now) {
      const sign = JSON.stringify(now.state.city.beds);
      if (sign === was) return;
      was = sign;
      for (const g of beds) {
        g.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
        g.removeFromParent();
      }
      beds.length = 0;
      const q = new Kit();
      const s = SPOT.gardens;
      q.at(s.x, s.y, s.z, s.face, () =>
        now.state.city.beds.forEach((b, i) => {
          const lvl = Math.floor(i / 2);
          const x = (i % 2 ? 1 : -1) * 3.9;
          const y = 3.06 - lvl * 1.45;
          const z = -5.4 + lvl * 5.4;
          q.box("stone", x, y, z, 5.4, 0.4, 3.2, "#f0f2ee");
          q.box(
            "plain",
            x,
            y + 0.36,
            z,
            5,
            0.1,
            2.8,
            b && !b.wet ? "#8a6a4c" : "#5d432f",
          );
          if (!b) return;
          const g = 0.35 + b.grown / 10;
          for (let r = 0; r < 3; r++)
            for (let c = 0; c < 6; c++) {
              const [px, pz] = [x - 2 + c * 0.8, z - 0.9 + r * 0.9];
              const n = i * 20 + r * 6 + c;
              if (b.plant === "moonbean") {
                q.beam(
                  "plain",
                  [px, y + 0.4, pz],
                  [px, y + 0.4 + 1.5 * g, pz],
                  0.045,
                  "#5f9a5f",
                  4,
                );
                for (let j = 0; j < 3; j++)
                  q.ball(
                    b.grown >= 10 ? "glow" : "plain",
                    px + 0.14 * (j - 1),
                    y + 0.6 + 0.4 * j * g,
                    pz,
                    0.13 * g + 0.03,
                    b.grown >= 10 ? "#d9f7ff" : "#9ad0a0",
                    6,
                  );
              } else if (b.plant === "cloudberry") {
                q.ball(
                  "plain",
                  px,
                  y + 0.4 + 0.3 * g,
                  pz,
                  0.36 * g,
                  "#5a9468",
                  7,
                );
                for (let j = 0; j < 3; j++)
                  q.ball(
                    "plain",
                    px + (dice(n + j) - 0.5) * 0.5 * g,
                    y + 0.55 + 0.4 * g,
                    pz + (dice(n * 3 + j) - 0.5) * 0.5 * g,
                    0.11 * g,
                    "#ffb067",
                    6,
                  );
              } else {
                q.lathe(
                  "plain",
                  px,
                  y + 0.4,
                  pz,
                  [
                    [0.2 * g, 0],
                    [0.05, 0.3 * g],
                  ],
                  7,
                  "#9a7fe0",
                );
                for (const s2 of [-1, 1])
                  q.tri(
                    "plain",
                    [
                      [px, y + 0.6, pz],
                      [px + 0.4 * g * s2, y + 0.6 + 0.8 * g, pz + 0.1],
                      [px + 0.1 * s2, y + 0.6 + 0.6 * g, pz - 0.1],
                    ],
                    "#5fb08a",
                  );
              }
            }
        }),
      );
      const g = q.meshes(stuffs);
      beds.push(g);
      this.group.add(g);
    },
  });

  // The Old Alder, with paper lines and lanterns in it.
  place("tree", () => {
    const bark = "#7d6a5c";
    k.lathe(
      "plain",
      0,
      -1.6,
      0,
      [
        [4.2, 0],
        [2.8, 2],
        [2.1, 5],
        [1.8, 11],
        [1.3, 16],
      ],
      13,
      bark,
    );
    ringOf(9, (a, i) =>
      k.tube(
        "plain",
        [
          pt(a, 1.6, 2.6),
          pt(a + 0.15, 4.2, 0.7),
          pt(a + 0.4, 7.4, -0.9 - (i % 2) * 0.4),
        ],
        [0.9, 0.55, 0.2],
        bark,
        7,
      ),
    );
    // Four rooms, one on the other: a door between the roots, and round windows up the trunk.
    k.box("plain", 0, 0.1, 2.35, 1.3, 2, 1.1, "#8a5a3c");
    k.box("glow", 0, 1.3, 2.9, 0.6, 0.45, 0.04, "#ffcf87");
    k.hip("plain", 0, 2.1, 2.45, 1.8, 0.7, 1.6, "#5b4a40");
    for (const [a, y, r] of [
      ...([
        [0.75, 4.6, 1.98],
        [-0.8, 5, 1.95],
        [2.6, 4.7, 1.98],
      ] as const),
      ...([
        [0.1, 7.6, 1.84],
        [-1.7, 7.4, 1.85],
        [1.9, 7.8, 1.83],
      ] as const),
      ...([
        [-0.4, 10.2, 1.62],
        [1.2, 10.5, 1.6],
        [3.3, 10.3, 1.62],
      ] as const),
    ])
      porthole(k, a, y, r, 0.42);
    const tips: V3[] = [];
    ringOf(9, (a, i) => {
      const h = 13 + (i % 3) * 4.2;
      const r = 9.5 - (i % 3) * 1.6;
      const tip = pt(a + 0.25, r, h + 5);
      tips.push(tip);
      k.tube(
        "plain",
        [pt(a, 0.8, 8 + (i % 3) * 3), pt(a + 0.1, r * 0.55, h + 1.6), tip],
        [0.8, 0.5, 0.2],
        bark,
        7,
      );
    });
    const leaf = ["#4f9a68", "#62ad76", "#3f8a5e", "#7bbf83", "#93cf8f"];
    [
      ...tips,
      [0, 24, 0] as V3,
      [2, 27, 1] as V3,
      [-2.5, 25.5, -1.5] as V3,
    ].forEach((p, i) => {
      for (let j = 0; j < 7; j++) {
        const [x, y, z] = [0, 1, 2].map(
          (q) => (dice(i * 17 + j * 5 + q) - 0.5) * (q === 1 ? 4.6 : 6.4),
        );
        k.ball(
          "plain",
          p[0] + x,
          p[1] + y,
          p[2] + z,
          1.9 + dice(i * 3 + j) * 1.5,
          leaf[(i + j) % 5],
          14,
          0.78,
        );
      }
    });
    tips.forEach((p, i) => {
      for (let j = 0; j < 3; j++) {
        const [x, z] = [p[0] * (0.82 + j * 0.1), p[2] * (0.82 + j * 0.1)];
        const y = p[1] - 3 - j * 0.5;
        k.beam("plain", [x, y + 3.6, z], [x, y - 0.3, z], 0.03, "#d8d0c0", 4);
        if ((i + j) % 2)
          k.quad(
            "plain",
            [
              [x - 0.2, y - 0.9, z],
              [x + 0.2, y - 0.9, z],
              [x + 0.2, y, z],
              [x - 0.2, y, z],
            ],
            "#fbf7ea",
          );
        else {
          k.lathe(
            "gold",
            x,
            y - 0.1,
            z,
            [
              [0.24, 0],
              [0, 0.3],
            ],
            8,
            GOLD,
          );
          k.ball("glow", x, y - 0.35, z, 0.26, "#ffd08a", 8);
        }
      }
    });
    k.hoop("plain", 0, 0.7, 0, 4.6, 0.22, "#9a7552", false, 30);
    ringOf(10, (a) =>
      k.beam("plain", pt(a, 4.6, 0), pt(a, 4.6, 0.7), 0.1, "#7c5c40", 5),
    );
  });

  // Rain Cistern: a silver flower that catches rain.
  place("cistern", () => {
    k.lathe(
      "stone",
      0,
      -3,
      0,
      [
        [7.4, 0],
        [7.4, 4.6],
        [6.4, 4.6],
        [6.4, 0.06],
        [0, 0.06],
      ],
      48,
      "#e4eaf3",
    );
    k.hoop("gold", 0, 1.7, 0, 6.9, 0.16, GOLD, false, 44);
    ringOf(16, (a) => {
      k.drum("stone", ...pt(a, 6.9, 1.6), 0.24, 3.6, 9, "#ffffff");
    });
    k.hoop("stone", 0, 5.4, 0, 6.9, 0.4, "#f2f5fa", false, 44);
    k.hoop("gold", 0, 5.8, 0, 6.9, 0.12, GOLD, false, 44);
    k.lathe(
      "gold",
      0,
      0,
      0,
      [
        [0.9, -2.9],
        [0.5, 3],
        [0.6, 8],
        [0, 8.2],
      ],
      14,
      GOLD,
    );
    ringOf(8, (a) => {
      const P = (u: number, v: number): V3 =>
        pt(
          a + (u - 0.5) * 0.8 * (1 - v * v * 0.75),
          0.5 + v * 5.6,
          7.6 + v * v * 4 + (u - 0.5) ** 2 * 1.2,
        );
      for (let i = 0; i < 6; i++)
        for (let j = 0; j < 4; j++)
          k.quad(
            "metal",
            [
              P(j / 4, i / 6),
              P((j + 1) / 4, i / 6),
              P((j + 1) / 4, (i + 1) / 6),
              P(j / 4, (i + 1) / 6),
            ],
            "#dfe9f6",
          );
      k.tube(
        "gold",
        Array.from({ length: 7 }, (_, i) => P(0.5, i / 6)),
        0.08,
        GOLD,
        5,
      );
    });
  });
  part(
    0,
    0,
    0,
    (q) => {
      q.drum("water", 0, 0, 0, 6.45, 0.12, 36, "#3fa9d8");
    },
    (g, _t, now) => {
      g.position.y = -1.4 + (now.state.city.water / 60) * 2.5;
    },
  );

  place("castle", () => undefined);
  return { moving, steam };
}

/** Water that runs: the river and the falls, off the edge and into the clouds. */
export function waters(w: Weather) {
  const group = new THREE.Group();
  const strip = (rows: [V3, V3][], m: THREE.Material, order = 2) => {
    const pos: number[] = [],
      uv: number[] = [],
      idx: number[] = [];
    let gone = 0;
    rows.forEach(([a, b], i) => {
      if (i)
        gone += Math.hypot(
          a[0] - rows[i - 1][0][0],
          a[1] - rows[i - 1][0][1],
          a[2] - rows[i - 1][0][2],
        );
      pos.push(...a, ...b);
      uv.push(0, gone / 5, 1, gone / 5);
      if (i) {
        const o = i * 2;
        idx.push(o - 2, o - 1, o, o - 1, o + 1, o);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const mesh = new THREE.Mesh(g, m);
    mesh.renderOrder = order;
    group.add(mesh);
  };
  strip(
    RIVER.map(([x, z], i): [V3, V3] => {
      const p = RIVER[Math.max(0, i - 1)],
        q = RIVER[Math.min(40, i + 1)];
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const [nx, nz] = [-(q[1] - p[1]) / l, (q[0] - p[0]) / l];
      const y = ground(x, z) + 0.22;
      return [
        [x - nx * 1.7, y, z - nz * 1.7],
        [x + nx * 1.7, y, z + nz * 1.7],
      ];
    }),
    water(w, "#5fc7de", "#1d6f92"),
  );
  const made = new Map<number, THREE.Material>();
  const falling = (fall: number) => {
    if (!made.has(fall)) made.set(fall, water(w, "#bfe9f5", "#7fc4e0", fall));
    return made.get(fall)!;
  };
  const drop = (a: number, wide: number, y0: number, long: number) => {
    const n = 26;
    const [sx, sz] = [Math.sin(a), Math.cos(a)];
    strip(
      Array.from({ length: n + 1 }, (_, i): [V3, V3] => {
        const t = i / n;
        const r = rim(a) - 0.6 + Math.sqrt(t) * 5.5;
        const h = y0 - t * long;
        const half = wide * (1 + t * 0.9);
        return [
          [sx * r - sz * half, h, sz * r + sx * half],
          [sx * r + sz * half, h, sz * r - sx * half],
        ];
      }),
      falling(long / 5 + 1),
      3,
    );
  };
  const end = RIVER[40];
  drop(Math.atan2(end[0], end[1]), 1.7, 0.3, 96);
  for (const [t, wide, y] of [
    [47, 1.1, -2],
    [-62, 1.6, -2],
    [-108, 1.4, -2],
    [104, 1.2, -2],
    [168, 1.5, -2],
  ]) {
    const [x, z] = at(t, 1);
    drop(Math.atan2(x, z), wide, y, 80);
  }
  return group;
}

/** What turns under the rock, stands beside it and flies round it. */
export function around(k: Kit, stuffs: Stuffs): Moving[] {
  const out: Moving[] = [];
  const own = (
    build: (q: Kit) => void,
    move: (g: THREE.Group, t: number, now: Now) => void,
    of?: string,
  ) => {
    const q = new Kit();
    build(q);
    const g = q.meshes(stuffs);
    out.push({ group: g, of, move: (t, _dt, now) => move(g, t, now) });
  };
  // The engine's three rings hold the city up.
  [
    [78, -33, 1.1, 60, 0.03],
    [61, -56, 1, 46, -0.045],
    [44, -78, 0.9, 34, 0.065],
  ].forEach(([r, y, thick, teeth, v], n) =>
    own(
      (q) => {
        q.hoop("gold", 0, 0, 0, r, thick, "#d9a24a", false, 96);
        q.hoop("gold", 0, 0, 0, r - 3.4, thick * 0.5, PALE, false, 96);
        ringOf(teeth, (a, i) => {
          q.beam("gold", pt(a, r), pt(a, r + 2.4), thick * 0.75, "#d9a24a", 4);
          if (i % 3 === 0) {
            q.beam("gold", pt(a, r - 3.4), pt(a, r), 0.3, PALE, 5);
            q.ball("glow", ...pt(a, r - 1.7), 0.62, "#58e6de", 8);
          }
        });
      },
      (g, t, now) => {
        g.position.y = y + Math.sin(t * 0.2 + n) * 0.5;
        g.rotation.set(
          Math.sin(t * 0.11 + n) * 0.035,
          t * v * (0.35 + now.state.city.engine / 60),
          Math.cos(t * 0.13 + n * 2) * 0.035,
        );
      },
    ),
  );
  // Small rocks of their own, on golden chains.
  const islet = (
    { x, y, z, r, turn: seed }: (typeof ISLETS)[number],
    top: () => void,
  ) => {
    k.at(x, y, z, seed, () => {
      const N = 18;
      const P = (i: number, j: number): V3 => {
        const a = ((i % N) / N) * TAU;
        const q =
          r *
          [1.03, 1, 0.72, 0.42, 0.14][j] *
          (0.9 + dice((i % N) * 3 + j * 7 + seed) * 0.24);
        return [
          Math.sin(a) * q,
          [0, -0.1, -0.5, -1, -1.6][j] * r,
          Math.cos(a) * q,
        ];
      };
      for (let i = 0; i < N; i++) {
        k.tri("plain", [[0, 0.1, 0], P(i, 0), P(i + 1, 0)], "#6aa36a");
        for (let j = 0; j < 4; j++)
          k.quad(
            "plain",
            [P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), P(i, j)],
            shade("#747c8d", 0.8 + dice(i * 5 + j) * 0.35),
          );
      }
      top();
    });
  };
  const chain = (a: V3, b: V3) => {
    const n = 40;
    for (let i = 0; i < n; i++) {
      const p = (t: number): V3 => [
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * 7,
        a[2] + (b[2] - a[2]) * t,
      ];
      const c = p((i + 0.5) / n);
      k.at(
        c[0],
        c[1],
        c[2],
        Math.atan2(b[0] - a[0], b[2] - a[2]) + Math.PI / 2,
        () =>
          k.at(0, 0, 0, i % 2 ? 0 : 0, () =>
            k.hoop("gold", 0, 0, 0, 0.62, 0.17, GOLD, i % 2 === 0, 10),
          ),
      );
    }
  };
  const mills: V3[] = [];
  const cloudmill = (at: (typeof ISLETS)[number]) => {
    const { x, y, z, r } = at;
    islet(at, () => {
      k.own("", [0, 0, 0], () => {
        k.lathe(
          "stone",
          0,
          0,
          0,
          [
            [2.2, 0],
            [1.3, 9],
          ],
          14,
          SILVER,
          TALL,
        );
        k.dome("gold", 0, 9, 0, 1.6, 1.6, GOLD, 16);
      });
      for (let i = 0; i < 5; i++)
        tree(
          k,
          Math.sin(i * 1.4) * r * 0.65,
          0,
          Math.cos(i * 1.4) * r * 0.65,
          1,
          i,
        );
    });
    mills.push([x, y + 9, z]);
  };
  cloudmill(ISLETS[0]);
  cloudmill(ISLETS[1]);
  islet(ISLETS[2], () => {
    k.own("", [0, 0, 0], () => {
      tower(k, 0, 0, 0, 1.8, 15, 9, { flag: "#d9566f" });
      k.ball("glow", 0, 14.5, 0, 1.1, "#fff0b8", 12);
    });
    for (const b of COTTAGES)
      k.own("", [b.x, 0, b.z], () =>
        k.at(b.x, 0, b.z, b.face, () => {
          k.box("stone", 0, 0, 0, b.w, 2.2, b.d, "#eceef4", WINDOWS);
          k.hip("metal", 0, 2.2, 0, 2.5, 1.4, 2.3, "#7788a8");
        }),
      );
  });
  islet(ISLETS[3], () =>
    k.own("", [0, 0, 0], () => {
      k.drum("stone", 0, 0, 0, 3.4, 3, 18, "#eef2f8", ARCADE);
      k.dome("metal", 0, 3, 0, 3.6, 3.6, "#7f9ad0", 22);
      k.at(0, 4.6, 0, 0.7, () =>
        k.tube(
          "gold",
          [
            [0, 0, 0],
            [0, 3, 6],
          ],
          [0.9, 0.7],
          GOLD,
          14,
        ),
      );
    }),
  );
  const tie = (x: number, y: number, z: number) => {
    const a = Math.atan2(x, z);
    chain(
      [Math.sin(a) * (rim(a) - 1), -1, Math.cos(a) * (rim(a) - 1)],
      [x - Math.sin(a) * 7, y - 1, z - Math.cos(a) * 7],
    );
  };
  for (const { x, y, z } of ISLETS) tie(x, y, z);
  mills.forEach((p, n) =>
    own(
      (q) => {
        ringOf(6, (a) => {
          const [c, s] = [Math.cos(a), Math.sin(a)];
          q.beam("gold", [0, 0, 0], [c * 8, s * 8, 0], 0.13, GOLD, 5);
          q.quad(
            "plain",
            [
              [c * 2, s * 2, 0],
              [c * 8, s * 8, 0],
              [c * 8 - s * 2, s * 8 + c * 2, 0.7],
              [c * 2 - s * 1.2, s * 2 + c * 1.2, 0.5],
            ],
            n ? "#e9d9f2" : "#dfeaf8",
          );
        });
        q.ball("gold", 0, 0, 0, 0.6, GOLD, 10);
      },
      (g, t) => {
        g.position.set(p[0] + (n ? -1.9 : 1.9), p[1], p[2] + 1);
        g.rotation.set(0, n ? -0.5 : 0.5, t * 0.5);
      },
      `mill:${n}`,
    ),
  );

  // The Sky Whale: a clockwork airship that swims round the city.
  const fins: THREE.Group[] = [];
  const whale = new THREE.Group();
  {
    const q = new Kit();
    q.seed = 88;
    const prof: V3[] = [];
    const rr: number[] = [];
    for (let i = 0; i <= 18; i++) {
      const t = i / 18;
      prof.push([
        0,
        Math.sin(t * 2.6) * 0.8 + (t > 0.7 ? (t - 0.7) * 5 : 0),
        9 - t * 21,
      ]);
      rr.push(
        3.5 *
          Math.sin(Math.PI * Math.min(1, 0.09 + t * 0.62)) *
          (t > 0.55 ? Math.max(0.12, 1 - (t - 0.55) * 1.9) : 1) *
          (i === 0 ? 0.35 : 1),
      );
    }
    q.tube("metal", prof, rr, "#a9bddf", 22);
    prof.forEach((p, i) => {
      if (i % 3 === 1)
        q.at(0, p[1], p[2], 0, () =>
          q.hoop("gold", 0, 0, 0, rr[i] * 1.02, 0.11, GOLD, true, 26),
        );
    });
    for (const s of [-1, 1]) {
      q.ball("glow", s * 2.35, 0.7, 6.3, 0.42, "#fff0b8", 10);
      q.hoop("gold", s * 2.4, 0.7, 6.3, 0.5, 0.1, GOLD, true, 14);
      for (let j = 0; j < 7; j++)
        q.ball("glow", s * 3.3, -0.3, 3.4 - j * 1.4, 0.2, "#ffd08a", 6);
    }
    q.box("stone", 0, -5.2, 0, 2.2, 1.7, 7, "#efe6da", SHOP);
    q.box("gold", 0, -5.4, 0, 2.5, 0.22, 7.4, GOLD);
    for (const z of [-3, 0, 3])
      for (const s of [-1, 1])
        q.beam("gold", [s, -3.6, z], [s * 1.4, -2.4, z], 0.08, GOLD, 4);
    q.lathe(
      "gold",
      0,
      3.2,
      1,
      [
        [0.6, 0],
        [0.4, 0.6],
        [0.6, 1.2],
      ],
      10,
      GOLD,
    );
    whale.add(q.meshes(stuffs));
  }
  const fin = (x: number, y: number, z: number, draw: (q: Kit) => void) => {
    const q = new Kit();
    draw(q);
    const g = q.meshes(stuffs);
    g.position.set(x, y, z);
    whale.add(g);
    fins.push(g);
  };
  for (const s of [-1, 1])
    fin(s * 2.8, -0.8, 3, (q) => {
      for (let i = 0; i < 5; i++)
        q.quad(
          "plain",
          [
            [0, 0, 1.4 - i * 0.6],
            [s * 6.4, -0.6, -1.4 - i * 0.75],
            [s * 6.2, -0.6, -2.2 - i * 0.7],
            [0, 0, 0.8 - i * 0.6],
          ],
          i % 2 ? "#8fa8d8" : "#c4d3ee",
        );
      q.tube(
        "gold",
        [
          [0, 0, 1.4],
          [s * 3.4, -0.1, 0.6],
          [s * 6.4, -0.6, -1.4],
        ],
        0.14,
        GOLD,
        6,
      );
    });
  fin(0, 2, -12, (q) => {
    for (const s of [-1, 1]) {
      q.quad(
        "plain",
        [
          [0, 0, 0.6],
          [s * 4, 0.2, -3],
          [s * 3.2, 0.2, -4.4],
          [0, 0, -1.4],
        ],
        "#9fb4e0",
      );
      q.tube(
        "gold",
        [
          [0, 0, 0.6],
          [s * 2.2, 0.1, -0.9],
          [s * 4, 0.2, -3],
        ],
        0.12,
        GOLD,
        6,
      );
    }
  });
  out.push({
    group: whale,
    move(t) {
      const a = t * 0.035 + 0.75;
      whale.position.set(
        Math.sin(a) * 132,
        47 + Math.sin(t * 0.3) * 3,
        Math.cos(a) * 122 - 6,
      );
      whale.rotation.set(Math.cos(t * 0.3) * 0.05, a + Math.PI / 2, 0.09);
      fins[0].rotation.z = Math.sin(t * 1.1) * 0.42;
      fins[1].rotation.z = -Math.sin(t * 1.1) * 0.42;
      fins[2].rotation.x = Math.sin(t * 1.1 + 1) * 0.35;
    },
  });

  // Balloons with small baskets.
  for (let i = 0; i < 6; i++) {
    const c = [
      "#d9566f",
      "#3f86c9",
      "#e6a53a",
      "#8a66c4",
      "#4fa588",
      "#e4764a",
    ][i];
    own(
      (q) => {
        q.lathe(
          "plain",
          0,
          0,
          0,
          [
            [0.3, -2.7],
            [1.9, -0.9],
            [2.3, 0.5],
            [1.7, 1.9],
            [0, 2.6],
          ],
          14,
          [c, "#f6efe2", c, "#f6efe2"],
        );
        q.box("plain", 0, -4.3, 0, 0.9, 0.7, 0.9, "#8a6b50");
        for (const s of [-1, 1])
          q.beam("gold", [s * 0.4, -3.6, 0], [s * 0.5, -2.4, 0], 0.03, GOLD, 4);
        q.ball("glow", 0, -3, 0, 0.22, "#ffb25a", 6);
      },
      (g, t) => {
        const a = i * 1.13 + t * 0.012;
        const r = 84 + dice(i * 5) * 50;
        g.position.set(
          Math.sin(a) * r,
          34 + dice(i * 9) * 34 + Math.sin(t * 0.25 + i) * 2.5,
          Math.cos(a) * r - 10,
        );
        g.rotation.y = t * 0.1;
      },
    );
  }
  void edge;
  return out;
}
