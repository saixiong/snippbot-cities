/**
 * What stands in only one place of the city, or in a few: whatever has to do with the lava, and pieces of the great
 * machines as one sees them from inside. As in `gear.ts`, each stands on the floor in its own middle with its back to -z.
 */
import { dice, mix } from "./base";
import { some, styleOf, thing } from "./gear";
import type { Kit, V3 } from "./kit";
import { shade } from "./rock";
import { BRASS, COPPER, IRON, RUST, VERDIGRIS } from "./works";

const TAU = Math.PI * 2;
export const HOT = "#ff7a22";
export const WHITE_HOT = "#ffc26a";
export const TUSK = "#eadfc4";
const PAPER = ["#e8d9b0", "#d8c7a2", "#f0e6cc", "#c9d8d0"];

// ── lava ─────────────────────────────────────────────────────────────
/** An open iron trough with lava in it, on legs. `pts` say how high the lava is; each piece lies flat. */
export const trough = (k: Kit, pts: V3[], wide = 0.5, legs = true) => {
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]];
    const long = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const y = a[1];
    k.at(
      (a[0] + b[0]) / 2,
      0,
      (a[2] + b[2]) / 2,
      Math.atan2(b[0] - a[0], b[2] - a[2]),
      () => {
        k.box("metal", 0, y - 0.24, 0, wide + 0.22, 0.12, long, IRON);
        for (const x of [-1, 1])
          k.box(
            "metal",
            ...([x * (wide / 2 + 0.07), y - 0.2, 0] as const),
            ...([0.09, 0.32, long + 0.04, RUST] as const),
          );
        k.box("glow", 0, y - 0.12, 0, wide, 0.12, long, HOT);
        if (legs && y > 0.45)
          for (const x of [-1, 1])
            k.beam(
              "metal",
              [x * (wide / 2 + 0.2), 0, 0],
              [x * (wide / 2 + 0.05), y - 0.2, 0],
              0.05,
              IRON,
              5,
            );
      },
    );
    // Where it drops to the next piece one sees it fall.
    if (b[1] < y - 0.05) fall(k, b[0], b[2], y - 0.02, b[1], wide * 0.3);
  }
};
/** Lava that falls straight down from `hi` to `lo`. */
export const fall = (
  k: Kit,
  x: number,
  z: number,
  hi: number,
  lo: number,
  r = 0.14,
) => {
  k.tube(
    "glow",
    [
      [x, hi, z],
      [x, mix(hi, lo, 0.5), z],
      [x, lo, z],
    ],
    [r, r * 0.75, r * 0.95],
    [WHITE_HOT, HOT],
    8,
  );
  k.ball("glow", x, lo + 0.02, z, r * 1.7, WHITE_HOT, 8, 0.35);
};
/** A round pit with a kerb. The lava in it stands `low` over the floor. */
export const pit = thing(
  "lava pit",
  (k: Kit, r: number = 1.4, h: number = 0.42, low: number = 0.16) => {
    const s = styleOf(k);
    const n = Math.max(9, Math.round(r * 7));
    for (let i = 0; i < n; i++)
      k.at(0, 0, 0, (i / n) * TAU, () =>
        k.box(
          "plain",
          ...([0, 0, r - 0.17] as const),
          ...([(TAU * r) / n - 0.03, h - dice(i) * 0.05, 0.34] as const),
          shade(s.folk === "gnome" ? "#96543f" : "#77706c", 0.8 + dice(i) / 3),
        ),
      );
    k.drum("glow", 0, 0.03, 0, r - 0.32, low, 20, HOT);
    for (let i = 0; i < 5; i++)
      k.ball(
        "plain",
        ...([Math.sin(i * 2.3) * r * 0.5, low + 0.03] as const),
        ...([Math.cos(i * 2.3) * r * 0.45, r * 0.12, "#5a2418", 6] as const),
        0.4,
      );
  },
);
/** A round iron pot of lava on three feet, or hanging. */
export const crucible = thing(
  "crucible",
  (k: Kit, r: number = 1, y: number = 0.4) => {
    k.lathe(
      "metal",
      ...([0, y, 0] as const),
      [
        [r * 0.55, 0],
        [r * 0.95, r * 0.4],
        [r, r * 1.2],
        [r * 1.12, r * 1.3],
        [r * 1.12, r * 1.45],
        [r * 0.9, r * 1.45],
      ],
      ...([18, "#5d5054"] as const),
    );
    k.drum("glow", 0, y + r * 1.2, 0, r * 0.93, r * 0.12, 18, HOT);
    for (let i = 0; i < 3; i++)
      k.at(0, 0, 0, (i / 3) * TAU + 0.5, () => {
        k.beam("metal", [0, 0, r * 1.05], [0, y + r, r * 0.9], 0.1, IRON, 5);
      });
    for (let i = 0; i < 7; i++)
      k.at(0, 0, 0, (i / 7) * TAU, () =>
        k.tube(
          "plain",
          [
            [0, y + r, r * 0.98],
            [0, y + r * 1.2, r * 1.3],
            [0, y + r * 1.6, r * 1.32],
          ],
          [r * 0.09, r * 0.07, 0.01],
          TUSK,
          5,
        ),
      );
  },
);

// ── iron one holds, turns or reads ───────────────────────────────────
/** Posts with two rails, along corners given by hand. */
export const railing = (
  k: Kit,
  pts: [x: number, z: number][],
  h = 0.95,
  col = IRON,
) => {
  for (const y of [h * 0.55, h])
    k.tube(
      "metal",
      pts.map(([x, z]): V3 => [x, y, z]),
      0.035,
      col,
      5,
    );
  for (const [x, z] of pts) k.beam("metal", [x, 0, z], [x, h, z], 0.04, col, 5);
};
/** The same all round something, open to the front by so much. */
export const round = (k: Kit, r: number, gap = 0.7, h = 0.95, col = IRON) =>
  railing(
    k,
    Array.from({ length: 13 }, (_, i): [number, number] => {
      const a = gap + (i / 12) * (TAU - 2 * gap);
      return [Math.sin(a) * r, Math.cos(a) * r];
    }),
    h,
    col,
  );
/** Stands in a slot with teeth, and leans to one side. */
export const lever = thing(
  "lever",
  (k: Kit, h: number = 1.9, lean: number = 0.3, col: string = "#c8342e") => {
    k.box("metal", 0, 0, 0, 0.5, 0.3, 1.1, IRON);
    k.at(0, 0.3, 0, Math.PI / 2, () =>
      k.hoop("gold", 0, 0, 0, 0.5, 0.06, BRASS, true, 14, 0.5),
    );
    const [z, y] = [Math.sin(lean) * h, 0.2 + Math.cos(lean) * h];
    k.beam("metal", [0, 0.2, 0], [0, y, z], 0.06, "#a8a0a8", 6);
    k.ball("plain", 0, y, z, 0.14, col, 9);
  },
);
/** A face with a hand, looking along z. The red part is where one runs. */
export const dial = (k: Kit, r: number, at = 0.7, face = "#f0e6cc") => {
  k.hoop("gold", 0, 0, 0, r, r * 0.12, BRASS, true, 22);
  k.pane("plain", 0, 0, 0.01, r, face, 22);
  for (let i = 0; i < 9; i++) {
    const a = -2.2 + i * 0.55;
    k.beam(
      "plain",
      [Math.sin(a) * r * 0.7, Math.cos(a) * r * 0.7, 0.03],
      [Math.sin(a) * r * 0.86, Math.cos(a) * r * 0.86, 0.03],
      r * 0.035,
      i > 6 ? "#c8342e" : "#3a2a24",
      4,
    );
  }
  k.beam(
    "plain",
    [Math.sin(at) * r * -0.15, Math.cos(at) * r * -0.15, 0.05],
    [Math.sin(at) * r * 0.66, Math.cos(at) * r * 0.66, 0.05],
    r * 0.05,
    "#c84a3a",
    4,
  );
};
/** The same on a post of its own, for a room that has to know how it is doing. */
export const gauge = thing(
  "gauge",
  (k: Kit, r: number = 0.5, y: number = 1.7, at: number = 0.7) => {
    k.drum("metal", 0, 0, -0.06, 0.24, 0.07, 10, IRON);
    k.drum("metal", 0, 0, -0.06, 0.05, y, 7, COPPER);
    k.at(0, y, 0, 0, () => dial(k, r, at));
  },
);
/** A wheel to turn by hand, looking along z. */
export const valve = (k: Kit, r: number, col = "#c8342e") => {
  k.hoop("metal", 0, 0, 0, r, r * 0.13, col, true, 16);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI;
    const [x, y] = [Math.sin(a) * r, Math.cos(a) * r];
    k.beam("metal", [x, y, 0], [-x, -y, 0], r * 0.08, col, 4);
  }
  k.beam("metal", [0, 0, -r * 0.6], [0, 0, 0.04], r * 0.12, IRON, 6);
};
export const chain = (k: Kit, a: V3, b: V3, r = 0.035) => {
  const n = Math.max(
    2,
    Math.round(Math.hypot(...a.map((v, i) => v - b[i])) / 0.24),
  );
  const at = (t: number) => a.map((v, i) => mix(v, b[i], t)) as V3;
  for (let i = 0; i < n; i++)
    k.beam(
      "metal",
      at(i / n),
      at((i + 1) / n),
      i % 2 ? r : r * 0.6,
      "#8a7a78",
      4,
    );
};
/** A toothed wheel standing in a slot in the floor, `sunk` of it out of sight. */
export const sunkGear = (
  k: Kit,
  r: number,
  sunk: number,
  col: string,
  thick = 0.16,
) => {
  // Only what is over the floor is drawn, or it would come out of the ceiling of the room below.
  const y = r - sunk;
  const teeth = Math.round(r * 9);
  const low = Math.asin(Math.min(1, y / (r * 0.84)));
  const P = (a: number, q: number): V3 => [
    Math.cos(a) * q,
    y + Math.sin(a) * q,
    0,
  ];
  const n = 40;
  k.tube(
    "metal",
    Array.from({ length: n + 1 }, (_, i) =>
      P(mix(-low, Math.PI + low, i / n), r * 0.84),
    ),
    ...([thick, col, 6] as const),
  );
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * TAU;
    if (P(a, r)[1] > 0.06)
      k.beam("metal", P(a, r * 0.82), P(a, r), thick * 0.9, col, 4);
  }
  k.hoop("metal", 0, y, 0, r * 0.2, thick * 1.2, shade(col, 0.8), true, 16);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.2;
    const s = Math.sin(a) * r * 0.82;
    const q = s + y < 0.03 ? (0.03 - y) / Math.sin(a) : r * 0.82;
    if (q > r * 0.24)
      k.beam("metal", P(a, r * 0.18), P(a, q), thick * 0.6, col, 5);
  }
  k.box("plain", 0, 0, 0, r * 1.9, 0.03, thick * 3.4, "#1c1517");
};

// ── air, water and steam ─────────────────────────────────────────────
/** A chest of leather between two copper lids. It stands as full as `full`. */
export const bellows = thing(
  "bellows",
  (k: Kit, r: number = 1.4, h: number = 3.4, full: number = 1) => {
    k.drum("metal", 0, 0, 0, r * 1.08, 0.3, 20, COPPER);
    const n = 6;
    const one = ((h - 0.9) * full) / n;
    for (let i = 0; i < n; i++)
      k.lathe(
        "plain",
        ...([0, 0.3 + i * one, 0] as const),
        [
          [r * 0.74, 0],
          [r, one * 0.5],
          [r * 0.74, one],
        ],
        ...([18, i % 2 ? "#a3563c" : "#8a4632"] as const),
      );
    const y = 0.3 + n * one;
    k.lathe(
      "metal",
      ...([0, y, 0] as const),
      [
        [r * 0.84, 0],
        [r * 0.94, 0.12],
        [r * 0.5, 0.42],
        [0.2, 0.55],
        [0, 0.55],
      ],
      ...([18, COPPER] as const),
    );
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.78;
      const [x, z] = [Math.sin(a) * r * 1.02, Math.cos(a) * r * 1.02];
      k.beam("metal", [x, 0.3, z], [x, h, z], 0.05, IRON, 5);
    }
    k.hoop("metal", 0, h, 0, r * 1.02, 0.07, RUST, false, 24);
  },
);
/** The mouth of a pipe one hears or breathes through; it bends towards the room. */
export const horn = (k: Kit, y: number, r: number, col = BRASS) => {
  k.tube(
    "gold",
    [
      [0, y + 0.5, -0.3],
      [0, y + 0.12, -0.24],
      [0, y, 0.05],
      [0, y, 0.22],
      [0, y, 0.34],
    ],
    [r * 0.3, r * 0.32, r * 0.45, r * 0.8, r * 1.1],
    col,
    12,
  );
  k.pane("plain", 0, y, 0.345, r * 0.96, "#2a1c18", 14);
};
/** Steam that has nowhere to go. */
export const puff = (k: Kit, x: number, y: number, z: number, r: number) => {
  for (const [a, b, c, s] of [
    [0, 0, 0, 1],
    [0.8, 0.2, 0.2, 0.72],
    [-0.7, 0.3, -0.1, 0.66],
    [0.1, 0.7, 0, 0.6],
  ])
    k.ball("glass", x + a * r, y + b * r, z + c * r, r * s, "#f2f6f8", 9);
};

// ── to read, to wait and to laugh at ─────────────────────────────────
/** Papers on a wall at eye height, pinned as they came. `w` wide, from `y` up `h`. */
export const papers = (
  k: Kit,
  w: number,
  y: number,
  h: number,
  many: number,
  seed: number,
) => {
  for (let i = 0; i < many; i++) {
    const [a, b] = [
      0.3 + dice(seed + i) * 0.24,
      0.36 + dice(seed + i * 5) * 0.24,
    ];
    const x =
      -w / 2 + a / 2 + ((i + dice(seed * 2 + i) * 0.5) / many) * (w - a - 0.1);
    const up = y + dice(seed * 7 + i * 3) * (h - b);
    const z = 0.02 + (i % 4) * 0.008;
    k.box("plain", x, up, z, a, b, 0.012, some(PAPER, seed + i * 3));
    k.at(x, up + b * 0.6, z + 0.016, 0, () =>
      k.hoop("plain", 0, 0, 0, a * 0.24, 0.012, "#4b463c", true, 10),
    );
    k.box(
      "plain",
      x,
      up + b * 0.14,
      z + 0.01,
      a * 0.6,
      0.025,
      0.012,
      "#4b463c",
    );
    k.ball("plain", x, up + b - 0.04, z + 0.03, 0.025, "#c8342e", 5);
  }
};
/** A black board with rows of small lights and lines, for what comes and goes. */
export const rowsBoard = thing(
  "departures",
  (k: Kit, w: number = 3, h: number = 2, seed: number = 1) => {
    const n = Math.round(h / 0.3);
    for (const x of [-1, 1])
      k.box("gold", x * (w / 2 + 0.03), 0, 0, 0.1, h + 1.1, 0.14, BRASS);
    k.box("plain", 0, 0.95, 0, w, h, 0.08, "#231d22");
    k.box("gold", 0, 0.95 + h, 0, w + 0.24, 0.12, 0.2, BRASS);
    for (let i = 0; i < n; i++) {
      const y = 1.04 + (i * (h - 0.1)) / n;
      let x = -w / 2 + 0.2;
      for (let j = 0; x < w / 2 - 0.5; j++) {
        const l = 0.2 + dice(seed + i * 7 + j) * 0.4;
        k.box("plain", x + l / 2, y, 0.05, l, 0.12, 0.02, "#e8d9b0");
        x += l + 0.14;
      }
      const c = some(["#8affb0", "#ffb84a", "#ff5a4a"], seed + i * 3);
      k.ball("glow", w / 2 - 0.16, y + 0.06, 0.06, 0.06, c, 6);
    }
  },
);
/** Hangs over a table: a pole, and a cloth of two colours. */
export const awning = (
  k: Kit,
  w: number,
  d: number,
  y: number,
  a: string,
  b = "#ffe9c4",
) => {
  const n = Math.max(3, Math.round(w / 0.34));
  for (let i = 0; i < n; i++) {
    const [x0, x1] = [-w / 2 + (i * w) / n, -w / 2 + ((i + 1) * w) / n];
    const col = i % 2 ? b : a;
    k.quad(
      "plain",
      [
        [x0, y - 0.34, d / 2],
        [x1, y - 0.34, d / 2],
        [x1, y, -d / 2],
        [x0, y, -d / 2],
      ],
      col,
    );
    k.quad(
      "plain",
      [
        [x0, y - 0.54, d / 2],
        [x1, y - 0.54, d / 2],
        [x1, y - 0.34, d / 2],
        [x0, y - 0.34, d / 2],
      ],
      shade(col, 0.85),
    );
  }
  for (const x of [-1, 1]) {
    const at = x * (w / 2 - 0.05);
    k.beam(
      "plain",
      [at, 0, d / 2 - 0.04],
      [at, y - 0.34, d / 2 - 0.04],
      0.035,
      "#5c5348",
      5,
    );
    k.beam(
      "plain",
      [at, 0, 0.04 - d / 2],
      [at, y, 0.04 - d / 2],
      0.035,
      "#5c5348",
      5,
    );
  }
};
/** A ladder that leans from the front to the back, or stands straight up. */
export const ladder = (
  k: Kit,
  h: number,
  w = 0.5,
  lean = 0.4,
  col = "#77705f",
) => {
  const n = Math.round(h / 0.3);
  for (const x of [-1, 1])
    k.beam("plain", [(x * w) / 2, 0, lean], [(x * w) / 2, h, 0], 0.045, col, 5);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    k.beam(
      "plain",
      [-w / 2, h * t, lean * (1 - t)],
      [w / 2, h * t, lean * (1 - t)],
      ...([0.03, shade(col, 1.2), 4] as const),
    );
  }
};
/** A great tooth: on orcs' walls, doors and nearly everything else. */
export const tusk = (k: Kit, a: V3, b: V3, c: V3, r: number) =>
  k.tube("plain", [a, b, c], [r, r * 0.8, 0.01], TUSK, 7);
/** Pipe with rings on it, through corners. */
export const pipe = (k: Kit, pts: V3[], r: number, col = COPPER) => {
  k.tube("metal", pts, r, col, 9);
  for (let i = 1; i < pts.length - 1; i++)
    k.ball("metal", ...pts[i], r * 1.25, shade(col, 0.85), 8);
};
export { BRASS, COPPER, IRON, RUST, VERDIGRIS };
