/**
 * How each people lives, told by its outline alone: trolls in boulders and caves, orcs in clusters of basalt, goblins in
 * stacks of slag and scrap, gnomes in giant mushrooms, and guests in low houses of cut stone. All of it grows out of
 * the rock. Every floor is a closed ring of "stone", because the rooms are cut from it; whatever else is drawn is
 * something else, and may reach into a wall, for the shell cuts away what lies in a room.
 */
import { choose, clamp, dice, mix } from "./base";
import { BARE, SHOP, WINDOWS, type Kit, type Stuff, type V3 } from "./kit";
import { blend, shade } from "./rock";

const TAU = Math.PI * 2;
/** What walls show close up. `stuff.ts` draws them. */
export const SKINS = {
  goblin: 5,
  gnome: 6,
  troll: 7,
  orc: 8,
  guest: 9,
} as const;
export type Manner = keyof typeof SKINS;
export const TUSK = "#e6dabd";
const IRON = "#4a4550";
const RUST = "#8a5138";
const BRASS = "#c98b3a";
const VERDIGRIS = "#4c7f74";
/** Rock of the stone itself, which every street and hill is made of. */
export const ROCK = ["#857c7c", "#94877f", "#787379", "#9a8a7c", "#7f7e84"];
export const MOSS = ["#5f7a4c", "#4c7560", "#77824e"];
const COLOURS: Record<Manner, string[]> = {
  // Slag, boiler plate, sheet that was a sign once, ash.
  goblin: ["#5d5458", "#8a5a42", "#6d6a5c", "#4f6664", "#94714a", "#61505c"],
  gnome: ["#ece4d6", "#dfdcd2", "#f0e6da", "#d6d6d0", "#e6dccb"],
  troll: ["#79766f", "#6b6d70", "#847b6c", "#6f7564", "#7b7178"],
  orc: ["#4c4a57", "#55505a", "#434552", "#5a4c52"],
  guest: ["#a2937c", "#94877a", "#ab9a80", "#8b857c"],
};
/** They glow by themselves: teal, magenta, amber, violet. */
export const CAPS = [
  "#18c2ac",
  "#d8379c",
  "#f0982c",
  "#8656ea",
  "#27a4dc",
  "#e25a62",
];
const LAMP: Record<Manner, string> = {
  goblin: "#c8f05a",
  gnome: "#ffd58a",
  troll: "#8fd8ff",
  orc: "#ff8a4a",
  guest: "#ffd9a0",
};
const CLOTH: Record<Manner, string[]> = {
  goblin: ["#d9508c", "#7ac943", "#f0a93a", "#39b8a8", "#c84a3a"],
  gnome: ["#e8c65a", "#4fa8c9", "#e07a4a", "#9a7ad0"],
  troll: ["#6a8a9a", "#a08a5a", "#7a6a8a"],
  orc: ["#b8342e", "#c9762e", "#7a2a3a"],
  guest: ["#3a7a9a", "#a83a4a", "#5a7a4a"],
};
/** How tall somebody is who goes in there. */
const TALL_AS: Record<Manner, number> = {
  goblin: 0.92,
  gnome: 0.98,
  troll: 1.75,
  orc: 1.35,
  guest: 1.4,
};

// ── a wall all the way round, by hand ────────────────────────────────
interface Ring {
  y: number;
  /** its width, its depth and its middle */
  w: number;
  d: number;
  x?: number;
  z?: number;
  /** which ring of its outline it is, where two solids share one: so that no light comes through between them */
  nth?: number;
}
interface Outline {
  /** how many corners, and how square: 2 is round, 6 nearly a box */
  n: number;
  sq: number;
  /** how much a corner may lie inside its place: nothing ever reaches out of it */
  rough: number;
  seed: number;
  /** columns side by side: every other corner lies this much further in */
  flute?: number;
  turn?: number;
  /** how much its corners go up and down: only for rock nobody lives in */
  jag?: number;
  /** how much of `rough` is new on every ring, so that a face isn't one plane from the ground to the roof */
  loose?: number;
}
const ringOf = (o: Outline, r: Ring, at: number, i = r.nth ?? at): V3[] =>
  Array.from({ length: o.n }, (_, j): V3 => {
    const a = ((j + 0.5) / o.n) * TAU + (o.turn ?? 0);
    const [s, c] = [Math.sin(a), Math.cos(a)];
    const q = (Math.abs(s) ** o.sq + Math.abs(c) ** o.sq) ** (-1 / o.sq);
    // The front stays nearly flat, for there is a door in it.
    const front = c > 0.55 ? 0.22 : 1;
    const rough =
      1 -
      front *
        o.rough *
        ((1 - (o.loose ?? 0.35)) * dice(o.seed + j * 7.3) +
          (o.loose ?? 0.35) * dice(o.seed + j * 3.1 + i * 11.7)) -
      (j % 2 ? (o.flute ?? 0) : 0);
    return [
      (r.x ?? 0) + (s * q * r.w * rough) / 2,
      r.y + (o.jag ? (dice(o.seed + j * 5.9 + i * 3.7) - 0.5) * o.jag : 0),
      (r.z ?? 0) + (c * q * r.d * rough) / 2,
    ];
  });
/**
 * One solid through these rings, closed below and above. `cell` says for every ring which row of windows it belongs to,
 * so a window never sits across a floor.
 */
const body = (
  k: Kit,
  stuff: Stuff,
  o: Outline,
  rings: readonly Ring[],
  col: string,
  look: {
    cells?: readonly number[];
    style?: (band: number, face: number, wide: number) => number;
    /** what grows on what looks up */
    moss?: string;
    vary?: number;
  } = {},
) => {
  const { cells, style, moss, vary = 0.24 } = look;
  let lo = ringOf(o, rings[0], 0);
  // How far its front is out, at the foot.
  const front = Math.min(lo[0][2], lo[o.n - 1][2]);
  k.lid(stuff, [...lo].reverse(), shade(col, 0.7));
  for (let i = 0; i < rings.length - 1; i++) {
    const hi = ringOf(o, rings[i + 1], i + 1);
    for (let j = 0; j < o.n; j++) {
      const e = (j + 1) % o.n;
      const wide = Math.hypot(lo[e][0] - lo[j][0], lo[e][2] - lo[j][2]);
      const u = Math.max(1, Math.round(wide / 1.35));
      const [v0, v1] = cells ? [cells[i], cells[i + 1]] : [0, 0];
      const c = shade(
        col,
        1 - vary / 2 + dice(o.seed * 3 + j * 5.7 + i * 2.9) * vary,
      );
      const flat = Math.abs(rings[i + 1].w - rings[i].w) > rings[i + 1].y - rings[i].y; // prettier-ignore
      k.quad(
        stuff,
        [lo[j], lo[e], hi[e], hi[j]],
        moss && flat ? blend(c, moss, 0.35 + dice(o.seed + j * 2.3) * 0.6) : c,
        undefined,
        cells
          ? [
              [j * 40, v0],
              [j * 40 + u, v0],
              [j * 40 + u, v1],
              [j * 40, v1],
            ]
          : undefined,
        cells && style ? style(i, j, wide) : BARE,
      );
    }
    lo = hi;
  }
  k.lid(stuff, lo, moss ? blend(col, moss, 0.6) : shade(col, 1.06));
  return front;
};
/** What rock looks like from the side, as [how high, how wide]: a tooth, a worn boulder, a slab, a head on a neck. */
const CRAGS: readonly (readonly [number, number])[][] = [
  [[0, 1.05], [0.3, 0.98], [0.6, 0.74], [0.84, 0.5], [1, 0.24]], // prettier-ignore
  [[0, 1.05], [0.32, 1.03], [0.66, 0.96], [0.88, 0.76], [1, 0.42]], // prettier-ignore
  [[0, 1.05], [0.4, 0.98], [0.78, 0.92], [0.95, 0.88], [1, 0.7]], // prettier-ignore
  [[0, 0.98], [0.34, 0.76], [0.62, 0.86], [0.86, 1], [1, 0.62]], // prettier-ignore
];
/** A lump of rock: a few corners, wide below, no two alike. */
export const crag = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  col: string,
  q: number,
  lean: [number, number] = [0, 0],
  moss?: string,
) => {
  const o: Outline = {
    ...{ n: 7, sq: 2.2, rough: 0.5, seed: q },
    jag: Math.min(h * 0.22, 0.9),
  };
  const at = (t: number, w: number): Ring => ({
    ...{ y: y + h * t, w: r * 2 * w, d: r * 2 * w * (0.85 + dice(q) * 0.3) },
    ...{ x: x + lean[0] * t, z: z + lean[1] * t },
  });
  body(
    k,
    "plain",
    o,
    CRAGS[Math.floor(dice(q * 1.7 + 3) * CRAGS.length)].map(([t, w]) =>
      at(t, w),
    ),
    col,
    { moss, vary: 0.34 },
  );
};
/** Crystals in a bunch, leaning out. */
const bunch = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  r: number,
  col: string,
  q: number,
) => {
  // prettier-ignore
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + q;
    const h = r * (1.8 + dice(i * 3.1 + q) * 1.8) * (i ? 1 : 1.5);
    const out = i ? r * 0.6 : 0;
    const tip: V3 = [
      x + Math.sin(a) * (out + h * 0.35),
      y + h,
      z + Math.cos(a) * (out + h * 0.35),
    ];
    const foot: V3 = [x + Math.sin(a) * out, y - 0.15, z + Math.cos(a) * out];
    k.tube(
      "glow",
      [foot, foot.map((v, n) => mix(v, tip[n], 0.7)) as V3, tip],
      [r * 0.3, r * 0.26, 0.02],
      shade(col, i % 2 ? 0.34 : 0.52),
      5,
    );
  }
};
/** A flat sheet, bent and patched, no thicker than it needs to be. */
const sheet = (k: Kit, pts: [V3, V3, V3, V3], thick: number, col: string) => {
  const up = pts.map((p): V3 => [p[0], p[1] + thick, p[2]]);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    k.quad("metal", [pts[i], pts[j], up[j], up[i]], shade(col, 0.8));
  }
  k.lid("metal", up, col);
  k.lid("metal", [...pts].reverse(), shade(col, 0.6));
};
/** A pipe with a hat, bent as often as something was in its way. */
const pipe = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  h: number,
  q: number,
  r = 0.13,
  col = "#5d5560",
) => {
  // prettier-ignore
  const [a, b] = [(q - 0.5) * 1.1, (dice(q * 9) - 0.5) * 0.7];
  k.tube(
    "metal",
    [
      [x, y, z],
      [x, y + h * 0.36, z],
      [x + a, y + h * 0.5, z + b],
      [x + a, y + h, z + b],
    ],
    r,
    col,
    6,
  );
  k.lathe("metal", x + a, y + h, z + b, [[r * 2.2, 0], [0, r * 1.9]], 7, shade(col, 1.2)); // prettier-ignore
};

// ── ways in ──────────────────────────────────────────────────────────
/** An opening in the wall with the light of the room in it, its frame, and the door that belongs to that people. */
export const entrance = (
  k: Kit,
  m: Manner,
  x: number,
  z: number,
  y: number,
  q: number,
) => {
  // prettier-ignore
  const h = TALL_AS[m];
  if (m === "gnome") {
    const r = h * 0.56;
    k.tube("gold", [[x, y + r * 0.92, z - 0.6], [x, y + r * 0.92, z + 0.12]], r * 1.2, BRASS, 16); // prettier-ignore
    k.pane("plain", x, y + r * 0.92, z + 0.13, r, choose(["#1f6a72", "#8a3a5a", "#3a6a3a", "#5a4a9a"], q), 18); // prettier-ignore
    k.pane("glow", x, y + r * 1.25, z + 0.14, r * 0.3, "#ffd58a", 12);
    k.ball("gold", x + r * 0.6, y + r * 0.8, z + 0.17, 0.05, BRASS, 5);
    k.ball("glow", x - r * 1.45, y + r * 1.5, z + 0.1, 0.11, LAMP.gnome, 6);
    return;
  }
  const w = h * { goblin: 0.62, troll: 0.74, orc: 0.66, guest: 0.52 }[m];
  // Dark, and a little light from within over the threshold.
  const arch = (r: number, up: number, zz: number): V3[] => [
    [x + r, y, zz],
    [x + r * 0.98, y + up * 0.62, zz],
    [x + r * 0.62, y + up * 0.92, zz],
    [x, y + up, zz],
    [x - r * 0.66, y + up * 0.9, zz],
    [x - r, y + up * 0.6, zz],
    [x - r, y, zz],
  ];
  k.lid("plain", arch(w * 0.62, h * 1.1, z + 0.05), "#1a1418");
  k.lid("glow", arch(w * 0.4, h * 0.72, z + 0.06), "#4a2412");
  if (m === "troll") {
    // Two stones and one across them; the door is a slab, pushed aside.
    for (const s of [-1, 1])
      crag(k, x + s * (w * 0.62 + 0.24), y - 0.5, z - 0.02, 0.36, h + 0.75, shade(choose(ROCK, q * 3 + s), 1.25), q * 7 + s); // prettier-ignore
    body(
      k,
      "plain",
      { n: 8, sq: 4, rough: 0.12, seed: q * 5 },
      [
        { y: y + h * 1.02, w: w * 1.9 + 0.7, d: 0.8, x, z: z - 0.05 },
        { y: y + h * 1.02 + 0.46, w: w * 1.6 + 0.6, d: 0.66, x, z: z - 0.05 },
      ],
      shade(choose(ROCK, q * 3), 1.4),
    );
    k.at(x + w * 0.36, y, z + 0.16, 0.16, () =>
      k.box("plain", 0, 0, 0, w * 0.62, h * 0.86, 0.14, "#6d6962", BARE, 0.92),
    );
    k.ball("glow", x - w * 0.62 - 0.2, y + h * 0.95, z + 0.38, 0.13, LAMP.troll, 6); // prettier-ignore
  } else if (m === "orc") {
    for (const s of [-1, 1])
      k.tube(
        "plain",
        [
          [x + s * (w * 0.66 + 0.1), y - 0.2, z + 0.12],
          [x + s * (w * 0.86 + 0.14), y + h * 0.7, z + 0.3],
          [x + s * w * 0.34, y + h * 1.36, z + 0.22],
          [x + s * 0.05, y + h * 1.6, z + 0.3],
        ],
        [0.17, 0.15, 0.1, 0.01],
        TUSK,
        6,
      );
    k.box("metal", x, y, z + 0.09, w * 0.92, h * 0.94, 0.09, "#3a3036");
    for (const f of [0.22, 0.68])
      k.box("metal", x, y + h * f, z + 0.13, w * 0.96, 0.09, 0.05, "#7a6a5a");
    k.ball("glow", x, y + h * 1.18, z + 0.24, 0.13, LAMP.orc, 6);
  } else if (m === "goblin") {
    k.at(x, y, z, (q - 0.5) * 0.1, () => {
      const c = choose(["#5a7a3a", "#a83a5a", "#2f7a7a", "#b8842e"], q * 5);
      k.box("metal", 0.02, 0, 0.09, w * 0.94, h * 0.9, 0.07, c, BARE, 0.94);
      k.box("metal", -w * 0.12, h * 0.4, 0.13, w * 0.4, h * 0.26, 0.04, RUST);
      k.beam("metal", [-w * 0.6, 0, 0.08], [-w * 0.66, h * 1.14, 0.1], 0.06, IRON, 4); // prettier-ignore
      k.beam("metal", [w * 0.6, 0, 0.08], [w * 0.56, h * 1.08, 0.1], 0.06, RUST, 4); // prettier-ignore
      k.beam("metal", [-w * 0.8, h * 1.12, 0.1], [w * 0.78, h * 1.04, 0.1], 0.07, IRON, 4); // prettier-ignore
      k.ball("glow", w * 0.74, h * 1.0, 0.2, 0.1, LAMP.goblin, 6);
    });
  } else {
    // Two blocks, a keystone, and a door somebody carried all the way down here.
    for (const s of [-1, 1])
      k.box("plain", x + s * (w * 0.62 + 0.1), y, z + 0.06, 0.26, h, 0.24, "#c2b294"); // prettier-ignore
    k.box("plain", x, y + h, z + 0.07, w * 1.24 + 0.5, 0.26, 0.28, "#cdbd9e");
    // Bronze, green with age, and studded: nobody would carry wood through the lava.
    k.box("metal", x, y, z + 0.08, w * 0.96, h * 0.96, 0.08, VERDIGRIS);
    for (const f of [0.2, 0.55, 0.88])
      k.box(
        "metal",
        x,
        y + h * f - 0.04,
        z + 0.12,
        w * 0.96,
        0.08,
        0.05,
        BRASS,
      );
    k.ball("gold", x + w * 0.32, y + h * 0.5, z + 0.15, 0.05, BRASS, 5);
    for (const s of [-1, 1])
      k.ball("glow", x + s * (w * 0.62 + 0.34), y + h * 0.9, z + 0.14, 0.1, LAMP.guest, 6); // prettier-ignore
  }
};
/** What hangs over an open shop front, by whose shop it is. `f` is how far the wall is at the front. */
const awning = (k: Kit, m: Manner, w: number, f: number, q: number) => {
  const cloth = choose(CLOTH[m], q * 13);
  const y = 1.62;
  if (m === "troll") {
    for (const s of [-1, 1])
      crag(k, s * w * 0.4, -0.2, f - 0.05, 0.3, 2.2, shade(choose(ROCK, q + s), 1.2), q * 3 + s); // prettier-ignore
    // Lichen hangs in the opening and shines.
    for (let i = 0; i < 9; i++) {
      const x = mix(-w * 0.32, w * 0.32, i / 8);
      const l = 0.25 + dice(q + i) * 0.45;
      k.beam("glow", [x, y + 0.25, f + 0.1], [x + 0.03, y + 0.25 - l, f + 0.13], 0.022, shade("#3fd8b0", 0.5), 3); // prettier-ignore
    }
  } else if (m === "orc") {
    // A hide between two ribs.
    for (const s of [-1, 1])
      k.tube("plain", [[s * w * 0.42, 0.2, f], [s * w * 0.46, 1.5, f + 0.36], [s * w * 0.3, 2.05, f + 0.2]], [0.1, 0.08, 0.03], TUSK, 5); // prettier-ignore
    k.quad("plain", [[-w * 0.42, y - 0.12, f + 0.42], [w * 0.42, y - 0.08, f + 0.4], [w * 0.4, y + 0.4, f - 0.1], [-w * 0.4, y + 0.36, f - 0.1]], blend(cloth, "#5a3a2c", 0.45)); // prettier-ignore
  } else if (m === "gnome") {
    // Small caps over the counter, one for each window.
    const n = Math.max(2, Math.round(w / 1.5));
    for (let i = 0; i < n; i++)
      dome(k, mix(-w * 0.32, w * 0.32, n > 1 ? i / (n - 1) : 0.5), y + 0.12, f - 0.02, 0.5, 0.3, choose(CAPS, q * 7 + i), q + i, 9); // prettier-ignore
  } else {
    const n = Math.max(3, Math.round(w / 0.62));
    for (let i = 0; i < n; i++) {
      const [a, b] = [
        mix(-w * 0.45, w * 0.45, i / n),
        mix(-w * 0.45, w * 0.45, (i + 1) / n),
      ];
      const sag = 0.1 * dice(q * 3 + i);
      const c = m === "guest" ? (i % 2 ? cloth : "#e8dcc4") : choose([cloth, "#c9b48e", RUST, "#6a7a6a"], q * 5 + i); // prettier-ignore
      k.quad("plain", [[a, y - 0.2 - sag, f + 0.4], [b, y - 0.2 - sag * 0.6, f + 0.4], [b, y + 0.28, f - 0.12], [a, y + 0.28, f - 0.12]], c); // prettier-ignore
    }
  }
};
/** The cap of a mushroom: it shines by itself, most at its rim and between its gills, and has pale warts on it. */
export function dome(
  k: Kit,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  col: string,
  q: number,
  n = 16,
  tilt = 0,
) {
  const kind = dice(q * 7.7 + 3);
  // A bell, a wide hat, or one with a hollow on top.
  const rows: [f: number, up: number][] =
    kind < 0.34
      ? [[0.98, -0.1], [1.03, 0.04], [0.96, 0.3], [0.8, 0.62], [0.56, 0.95], [0.28, 1.2], [0, 1.3]] // prettier-ignore
      : kind < 0.72
        ? [[0.97, -0.08], [1.03, 0.05], [0.98, 0.26], [0.84, 0.54], [0.6, 0.78], [0.3, 0.93], [0, 0.98]] // prettier-ignore
        : [[0.96, -0.16], [1.04, 0.02], [1, 0.3], [0.84, 0.58], [0.58, 0.72], [0.28, 0.66], [0, 0.6]]; // prettier-ignore
  const P = (i: number, f: number, up: number): V3 => {
    const a = (i / n) * TAU + q;
    // It hangs lower on one side, and its rim is wavy.
    const wave = f > 0.7 ? Math.sin(a * 3 + q * 5) * 0.05 + Math.sin(a * 7 + q) * 0.025 : 0; // prettier-ignore
    const e = f * r * (1 + (f > 0.7 ? wave : 0));
    const [dx, dz] = [Math.sin(a) * e, Math.cos(a) * e];
    return [x + dx, y + up * h + dx * tilt + wave * h * 1.6, z + dz];
  };
  const normal = (i: number, j: number): V3 => {
    const [a, b] = [rows[Math.max(0, j - 1)], rows[Math.min(rows.length - 1, j + 1)]]; // prettier-ignore
    const [out, up] = [(b[1] - a[1]) * h, (a[0] - b[0]) * r];
    const l = Math.hypot(out, up) || 1;
    const t = (i / n) * TAU + q;
    return [(Math.sin(t) * out) / l, up / l, (Math.cos(t) * out) / l];
  };
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < rows.length - 1; j++) {
      const [a, b] = [rows[j], rows[j + 1]];
      const pts: V3[] = [
        P(i, ...a),
        P(i + 1, ...a),
        P(i + 1, ...b),
        P(i, ...b),
      ];
      const nor = [normal(i, j), normal(i + 1, j), normal(i + 1, j + 1), normal(i, j + 1)]; // prettier-ignore
      if (!b[0]) k.tri("cap", pts.slice(0, 3), col, nor.slice(0, 3));
      else k.quad("cap", pts as [V3, V3, V3, V3], col, nor);
    }
    // Gills: every other one in shadow.
    const [g0, g1] = [P(i, ...rows[0]), P(i + 1, ...rows[0])];
    const [c0, c1] = [P(i, 0.36, -0.34), P(i + 1, 0.36, -0.34)];
    const half = (a: V3, b: V3) => a.map((v, e) => (v + b[e]) / 2) as V3;
    const [m0, m1] = [half(g0, g1), half(c0, c1)];
    k.quad("cap", [g0, c0, m1, m0], shade(col, 0.45));
    k.quad("cap", [m0, m1, c1, g1], blend(col, "#ffe8c0", 0.3));
  }
  const up = (f: number) => {
    for (let j = 1; j < rows.length; j++)
      if (rows[j][0] <= f) {
        const [a, b] = [rows[j - 1], rows[j]];
        return mix(b[1], a[1], (f - b[0]) / (a[0] - b[0] || 1));
      }
    return rows[rows.length - 1][1];
  };
  const spots = Math.round(n < 10 ? 3 : 3 + r * 2.4);
  for (let i = 0; i < spots; i++) {
    const [a, f] = [i * 2.4 + q, 0.2 + 0.7 * Math.sqrt(dice(i * 3.1 + q))];
    const p = P(((a - q) / TAU) * n, f, up(f));
    k.ball("cap", p[0], p[1] - 0.01, p[2], r * (0.035 + dice(i + q) ** 2 * 0.08), blend(col, "#fff0d4", 0.72), n < 10 ? 4 : 6, 0.5); // prettier-ignore
  }
}
/** A small mushroom beside a big one. */
export const sprout = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  h: number,
  col: string,
  q: number,
) => {
  // prettier-ignore
  const lean = (q - 0.5) * h * 0.35;
  k.tube("plain", [[x, y - 0.2, z], [x + lean * 0.4, y + h * 0.55, z], [x + lean, y + h, z]], [h * 0.13, h * 0.09, h * 0.08], "#cfc2a8", 6); // prettier-ignore
  dome(k, x + lean, y + h * 0.95, z, h * 0.42, h * 0.32, col, q, 8);
};

// ── the homes ────────────────────────────────────────────────────────
export interface Home {
  manner: Manner;
  w: number;
  d: number;
  /** its floors from the ground up: where each begins and how high it is. The first may be a shop */
  floors: readonly [y: number, h: number][];
  shop: boolean;
  /** lava comes in from above, so nothing may stand on the roof's middle */
  tap: boolean;
  seed: number;
  /** a trough goes over it: nothing higher than its roof */
  low?: boolean;
  /** one of the tall ones */
  tower?: boolean;
  /** the back is a cliff already */
  cliff?: boolean;
}
/** What of it is on top: how wide it is there, and how high. */
export interface Top {
  w: number;
  d: number;
  y: number;
  /** how far out its wall is at the foot of the front, where that is behind the door */
  front?: number;
}
/** Not a troll, and yet only a front before a hole in the hill. */
export const isDug = (m: Manner, seed: number) =>
  dice(seed * 3.7 + 6) < { troll: 0, orc: 0.34, goblin: 0.42, gnome: 0.14, guest: 0 }[m]; // prettier-ignore
export function home(k: Kit, o: Home): Top {
  const { manner: m, w, d, floors, seed } = o;
  const q = (n: number) => dice(seed * 3.7 + n);
  k.folk = SKINS[m];
  const col = shade(choose(COLOURS[m], seed), 0.92 + q(3) * 0.2);
  const [last, high] = floors[floors.length - 1];
  const ty = last + high;
  const front = d / 2 - 0.04;
  // Its foot: rock that goes down as far as the street leans.
  body(
    k,
    "plain",
    { n: 9, sq: 5, rough: 0.05, seed: seed + 2 },
    [
      { y: -1.7, w: w * 1.0, d: d * 1.0 },
      { y: 0.02, w: w * 0.99, d: d * 0.99 },
      { y: 0.3, w: w * 0.95, d: d * 0.97 },
    ],
    choose(ROCK, seed),
  );
  // Not everybody builds: many only dug, and put up a front.
  const dug = !o.tower && isDug(m, seed);
  if (dug) k.folk = SKINS.troll;
  const top = dug
    ? burrow(k, o, shade(choose(ROCK, seed * 0.13), 1.08), ty, q)
    : { troll, orc, goblin, gnome, guest }[m](k, o, col, ty, q);
  if (o.shop) awning(k, m, w, front, seed);
  else {
    const x = (q(40) - 0.5) * w * 0.3;
    // The rock behind the door isn't always so far out: then a short way in is built up to it.
    if (top.front !== undefined && front - top.front > 0.05)
      porch(k, m, x, top.front, front, k.folk === SKINS.troll ? choose(ROCK, seed * 0.13) : col, seed); // prettier-ignore
    entrance(k, m, x, front, 0.3, q(41));
  }
  if (!o.tower) hill(k, o, ty, q);
  return top;
}
/** From the wall to the door: thick jambs and a stone over them, all of one piece with the rock. */
const porch = (
  k: Kit,
  m: Manner,
  x: number,
  back: number,
  front: number,
  col: string,
  seed: number,
) => {
  // prettier-ignore
  const [h, deep] = [TALL_AS[m], front - back + 0.16];
  const z = front + 0.03 - deep / 2;
  body(
    k,
    "plain",
    { n: 8, sq: 6, rough: 0.05, seed: seed + 3 },
    [
      { y: 0, w: h * 1.05 + 0.5, d: deep, x, z },
      { y: 0.3 + h * 0.9, w: h * 0.98 + 0.46, d: deep, x, z },
      { y: 0.3 + h * 1.2, w: h * 0.7 + 0.3, d: deep * 0.96, x, z },
    ],
    shade(col, 1.04),
  );
};
type Q = (n: number) => number;
/** Rings of a wall floor by floor: `wide` says how much of its place it takes, from 0 at the ground to 1 at the top. */
const storeys = (
  o: Home,
  ty: number,
  wide: (t: number, floor: number) => [w: number, d: number, x: number, z: number], // prettier-ignore
): { rings: Ring[]; cells: number[] } => {
  const rings: Ring[] = [];
  const cells: number[] = [];
  const y0 = o.floors[0][0];
  o.floors.forEach(([y, h], i) => {
    for (const f of i ? [0.5, 1] : [0, 0.5, 1]) {
      const at = y + h * f;
      const [w, d, x, z] = wide((at - y0) / (ty - y0), i);
      rings.push({ y: at, w: o.w * w, d: o.d * d, x, z });
      cells.push(i + f);
    }
  });
  return { rings, cells };
};
/** Which faces have a window: a shop is open at the front, and elsewhere the rock decided. */
const opens =
  (o: Home, n: number, share: number, q: Q) =>
  (band: number, face: number, wide: number) => {
    const floor = Math.floor(band / 2);
    const a = ((face + 1) / n) * TAU;
    const front = Math.cos(a) > 0.5;
    if (o.shop && !floor) return front ? SHOP : BARE;
    if (wide < 0.5) return BARE;
    // The door is there.
    if (!floor && front && Math.abs(Math.sin(a)) < 0.45) return BARE;
    return q(200 + floor * 17 + face * 3.3) < (front ? share + 0.3 : share)
      ? WINDOWS
      : BARE;
  };

/**
 * What the rock was before somebody moved in, so that no street of them is a row of the same hill:
 * a round hill, a flat-topped one, one that hangs over its foot, one in steps, one that was split, a slope, an arch.
 */
type Rock = "hill" | "table" | "over" | "steps" | "split" | "slope" | "arch";
const ROCKS: readonly Rock[] = [
  ...(["hill", "table", "over", "steps", "split", "slope", "arch"] as const),
];
/** A piece of the mountain somebody moved into. */
function troll(k: Kit, o: Home, col: string, ty: number, q: Q): Top {
  const { w, d, seed, floors } = o;
  const n = 11;
  const lean = (q(12) - 0.5) * w * 0.08;
  const belly = 0.06 + q(13) * 0.08;
  let is: Rock = o.tower ? "hill" : ROCKS[Math.floor(q(11) * ROCKS.length)];
  if (is === "steps" && floors.length < 2) is = "table";
  // Whoever put a front before the rock needs one that goes straight up.
  if (["steps", "slope", "split"].includes(is) && o.manner !== "troll")
    is = "table";
  if (is === "arch" && (o.low || o.tap || ty > w * 1.5)) is = "over";
  const side = q(18) < 0.5 ? 1 : -1;
  const at = (t: number, floor: number): [number, number, number, number] => {
    const f = o.tower
      ? 1 - 0.3 * t ** 1.4
      : 0.93 + belly * Math.sin(Math.PI * t) - 0.16 * t ** 2;
    if (is === "table") return [0.97 - 0.05 * t, 0.97 - 0.05 * t, 0, 0];
    if (is === "over") {
      const g = 0.8 + 0.19 * t ** 0.8;
      return [g, 0.86 + 0.11 * t, lean * t, 0];
    }
    if (is === "steps") {
      const back = Math.min(floor, 2) * 0.13;
      return [0.98 - back, 0.98 - back, lean * floor, -d * back * 0.45];
    }
    if (is === "split") return [0.8 - 0.1 * t, f, -side * w * 0.09, -d * 0.02 * t]; // prettier-ignore
    if (is === "slope") return [0.97 - 0.07 * t, 0.96 - 0.16 * t, 0, -d * 0.07 * t]; // prettier-ignore
    return [f, f, lean * t, -d * 0.03 * t];
  };
  let { rings, cells } = storeys(o, ty, at);
  if (is === "steps") {
    // Each floor begins behind the edge of the one below: one can sit out there.
    const more = rings.flatMap((x, i) => {
      const next = rings[i + 1];
      return i && next && Number.isInteger(cells[i])
        ? [
            { x, c: cells[i] },
            { x: { ...next, y: x.y + 0.03 }, c: cells[i] },
          ]
        : [{ x, c: cells[i] }];
    });
    [rings, cells] = [more.map((m) => m.x), more.map((m) => m.c)];
  }
  const outline: Outline = { n, sq: is === "table" ? 3.6 : 2.9, rough: 0.22, seed, loose: 0.62 }; // prettier-ignore
  const windows = opens(o, n, o.tower ? 0.4 : 0.3, q);
  const moss = choose(MOSS, seed);
  const green = q(150) < 0.55 ? moss : undefined;
  const front = body(k, "stone", outline, rings, col, {
    ...{ cells, vary: 0.2, moss: is === "steps" ? green : undefined },
    style: (i, face, wide) =>
      cells[i] === cells[i + 1]
        ? BARE
        : windows(Math.round(cells[i] * 2), face, wide),
  });
  const r = rings[rings.length - 1];
  if (is === "steps")
    for (const [i, [y]] of floors.slice(1).entries())
      for (const s of [-1, 1])
        if (q(170 + i * 2 + s) < 0.6)
          sprout(k, s * w * (0.36 - i * 0.05), y, d * (0.36 - i * 0.12), 0.7 + q(172 + i + s) * 0.6, choose(CAPS, seed + i + s), q(174 + i)); // prettier-ignore
  if (!o.tap) {
    // The rest of the rock, over the ceiling.
    const flat = is === "table" || is === "over" || is === "steps";
    const up = (o.low ? 0.5 : flat ? 0.5 + q(14) * 0.4 : 0.9 + q(14) * 0.9) * (o.tower ? 1.8 : 1); // prettier-ignore
    const cap = (t: number, f: number, back = 0): Ring => ({
      ...{ y: ty + up * t, w: r.w * f, d: r.d * f },
      ...{ x: r.x! * (1 + t), z: r.z! - t * 0.2 - r.d * back },
    });
    const over: Ring[] =
      is === "slope"
        ? [cap(0.7, 0.9, 0.05), cap(1.5, 0.62, 0.17), cap(2, 0.34, 0.27)]
        : flat
          ? [cap(0.35, is === "over" ? 1 : 1.04), cap(0.8, 0.96), cap(1, 0.8)]
          : [cap(0.4, 0.93), cap(0.78, 0.62), cap(1, 0.28)];
    body(k, "plain", outline, [{ ...r, nth: rings.length - 1 }, ...over], shade(col, 0.92), { moss: green, vary: 0.3 }); // prettier-ignore
    const ry = Math.min(r.w, r.d);
    if (!o.low) {
      const peak = (x: number, z: number, wide: number, tall: number, i: number) => // prettier-ignore
        crag(k, r.x! + x * r.w, ty + up * 0.3, r.z! + z * r.d, ry * wide, tall + up * 0.5, shade(col, 0.94 + i * 0.14), seed + 4 + i, [side * -0.3, q(19) * -0.4], green); // prettier-ignore
      if (is === "hill" || o.tower) {
        peak(side * 0.12, -0.12, 0.36, (1.1 + q(16) * 2.1) * (o.tower ? 2 : 1), 0); // prettier-ignore
        peak(-side * 0.2, 0.02, 0.27, (0.5 + q(17) * 1.5) * (o.tower ? 2 : 1), 1); // prettier-ignore
      } else if (flat) {
        // Up there things grow, and stones lie about that nobody brought.
        peak(side * 0.26, -0.2, 0.16, 0.3 + q(16) * 0.5, 0);
        for (let i = 0; i < 2 + Math.floor(q(151) * 3); i++)
          sprout(k, r.x! + (q(152 + i) - 0.5) * r.w * 0.6, ty + up * 0.9, r.z! + (q(156 + i) - 0.5) * r.d * 0.5, 0.6 + q(160 + i) * 0.9, choose(CAPS, seed * 1.3 + i), q(164 + i)); // prettier-ignore
      }
    }
    if (is === "arch") {
      // A bow of rock over the whole house, from one side to the other.
      const high = ty + up + 1 + q(153) * 1.1;
      const t = Math.min(0.62, w * 0.13);
      for (let i = 0; i <= 12; i++) {
        const a = Math.PI * (i / 12);
        const out = Math.abs(Math.cos(a)) ** 0.7 * Math.sign(Math.cos(a));
        const y = high * Math.sin(a) ** 0.8;
        const thick = t * (0.95 + q(300 + i) * 0.45);
        const long = Math.max(1.5, (high / 9) * (1 + Math.abs(out)));
        crag(k, out * w * 0.43, y - long * 0.6 - 0.3, -d * 0.12 + (q(320 + i) - 0.5) * 0.3, thick, long * 1.35, shade(col, 0.8 + q(340 + i) * 0.2), seed + 40 + i, [-out * 0.3, 0], y > high * 0.8 ? green : undefined); // prettier-ignore
      }
    }
    // Layers of harder stone stick out of the sides.
    if (is === "hill" || is === "slope")
      for (let i = 0; i < 3; i++) {
        const [s, y] = [i % 2 ? 1 : -1, mix(1.2, ty * 0.95, q(180 + i))];
        const long = Math.min(w, d) * (0.2 + q(183 + i) * 0.12);
        crag(k, s * (w * 0.4 - long * 0.62), y, (q(186 + i) - 0.62) * d * 0.5, long, 0.5 + q(189 + i) * 0.7, shade(col, 0.84 + q(192 + i) * 0.3), seed + 20 + i, [0, 0], green); // prettier-ignore
      }
    if (!o.low && q(20) < 0.34)
      bunch(k, r.x! - r.w * 0.22, ty + (is === "hill" ? up * 0.7 : 0.1), r.z! + r.d * 0.12, 0.42, choose(["#2fb4e8", "#35d3b4", "#8a5cf0"], seed), seed); // prettier-ignore
    if (q(21) < 0.6)
      pipe(k, r.w * 0.24, ty + (is === "hill" ? up * 0.5 : 0.1), r.z! - r.d * 0.16, 1.1 + q(22), q(23), 0.2, "#5f5a58"); // prettier-ignore
  }
  if (is === "split")
    // The other half. What light there is comes out of the crack.
    crag(k, side * w * 0.36, -0.9, -d * 0.06, Math.min(w * 0.2, d * 0.36), ty * (0.7 + q(154) * 0.45) + 0.9, shade(col, 0.86), seed + 31, [side * 0.12, 0], green); // prettier-ignore
  // A seat worn into a stone beside the door.
  if (!o.shop && !o.tower)
    crag(k, w * 0.36, -0.3, d / 2 - 0.25, 0.36, 0.8, shade(col, 1.1), seed + 9);
  // Moss on the wall, and lichen that shines, like curtains at the ledges.
  for (let i = 0; i < 3; i++) {
    const y = i ? mix(1.6, ty, q(27 + i)) : ty + 0.05;
    const many = 5 + Math.floor(q(24 + i) * 5);
    const under = floors.reduce((n, [b], j) => (y - 0.06 > b ? j : n), 0);
    const [, thick, aside, back] = at(clamp((y - floors[0][0]) / (ty - floors[0][0]), 0, 1), under); // prettier-ignore
    k.at(
      aside + (q(25 + i * 3) - 0.5) * w * 0.44,
      y,
      d * thick * 0.463 + back,
      0,
      () => {
        for (let j = 0; j < many; j++) {
          const x = (j - (many - 1) / 2) * 0.13 + q(80 + j + i * 9) * 0.05;
          const long =
            (0.25 + q(30 + i * 9 + j) * 0.75) * Math.min(1, y * 0.45);
          k.tube("glow", [[x, 0.1, 0], [x + 0.02, -long * 0.6, 0.11], [x, -long, 0.12]], [0.03, 0.026, 0.008], shade("#3fd8b0", 0.3 + q(60 + j) * 0.2), 3); // prettier-ignore
        }
      },
    );
  }
  return { w: r.w, d: r.d, y: ty, front };
}

/** A hole in the hill, with whatever its people put before it so that one knows whose it is. */
function burrow(k: Kit, o: Home, col: string, ty: number, q: Q): Top {
  const { w, d, seed, manner: m } = o;
  const top = troll(k, o, col, ty, q);
  const z = d / 2 - 0.12;
  const up = o.floors.slice(1);
  if (m === "orc") {
    for (const s of [-1, 1])
      for (let i = 0; i < 3; i++)
        k.lathe("plain", s * w * (0.46 - i * 0.075), -0.3, z - i * 0.05, [[0.24, 0], [0.24, ty * (0.95 - i * 0.24) * (0.8 + q(200 + i + s) * 0.3)], [0, ty * (0.96 - i * 0.24)]], 6, shade("#55505c", 0.9 + q(204 + i + s) * 0.4), 0, i); // prettier-ignore
    k.box("metal", 0, ty * 0.6, z + 0.02, w * 0.86, 0.16, 0.12, IRON);
  } else if (m === "gnome") {
    for (const [i, [y, h]] of up.entries())
      for (const s of i % 2 ? [0] : [-1, 1]) {
        k.pane("gold", s * w * 0.22, y + h * 0.5, z + 0.06, 0.42, BRASS, 14);
        k.pane("glow", s * w * 0.22, y + h * 0.5, z + 0.08, 0.32, "#ffc873", 14); // prettier-ignore
      }
    for (let i = 0; i < 4; i++)
      sprout(k, (q(210 + i) - 0.5) * w * 0.7, ty * 0.98, (q(214 + i) - 0.6) * d * 0.6, 1.2 + q(218 + i) * 1.8, choose(CAPS, seed + i * 1.7), q(222 + i)); // prettier-ignore
  } else if (m === "goblin")
    // A bay of scrap sticks out of the rock on every floor, none over the one below.
    for (const [i, [y, h]] of up.entries()) {
      const x = (q(230 + i) - 0.5) * w * 0.5;
      const [bw, bh] = [Math.min(w * 0.46, 1.5), h * 0.74];
      k.at(x, y + h * 0.08, z - 0.05, (q(233 + i) - 0.5) * 0.24, () => {
        k.box("metal", 0, 0, 0, bw, bh, 0.62, choose([RUST, "#5f7a72", "#94714a", "#6d6a5c"], seed + i), BARE, 0.94); // prettier-ignore
        k.box("glow", 0, bh * 0.28, 0.08, bw * 0.62, bh * 0.42, 0.52, "#e0933a"); // prettier-ignore
        for (const s of [-0.16, 0.16])
          k.beam("metal", [s * bw, bh * 0.26, 0.36], [s * bw, bh * 0.72, 0.36], 0.03, IRON, 4); // prettier-ignore
        for (const s of [-0.4, 0.4])
          k.beam("metal", [s * bw, 0.02, 0.26], [s * bw * 0.8, -0.5, -0.02], 0.05, RUST, 4); // prettier-ignore
        sheet(k, [[-bw * 0.62, bh - 0.02, 0.44], [bw * 0.6, bh + 0.05, 0.42], [bw * 0.6, bh + 0.3, -0.3], [-bw * 0.6, bh + 0.24, -0.3]], 0.05, choose([RUST, "#5b6f56", "#4d6266"], seed * 3 + i)); // prettier-ignore
      });
    }
  if (m === "goblin" && !o.tap)
    for (let i = 0; i < 2; i++)
      pipe(k, (q(240 + i) - 0.5) * w * 0.6, ty * 0.9, -d * 0.1, 1.8 + q(242 + i) * 1.4, q(244 + i), 0.12, i ? RUST : "#5d5560"); // prettier-ignore
  return top;
}

/** Columns of basalt side by side, hollowed out, with iron round them and a forge's chimney through the middle. */
function orc(k: Kit, o: Home, col: string, ty: number, q: Q): Top {
  const { w, d, seed } = o;
  const n = 2 * Math.max(6, Math.round((w + d) / 1.05 / (o.tower ? 1.3 : 1)));
  const step = o.floors.length > 2 && !o.tower ? 1 + Math.floor(q(9) * 2) : 99;
  const at = (t: number, floor: number): [number, number, number, number] => {
    const f = o.tower ? 0.98 - 0.1 * t : 0.98;
    return floor >= step ? [f * 0.84, f * 0.84, (q(8) - 0.5) * w * 0.1, -d * 0.05] : [f, f, 0, 0]; // prettier-ignore
  };
  const outline: Outline = { n, sq: 2.8, rough: 0.05, seed, flute: 0.075 };
  const parts: Home[] =
    step < o.floors.length
      ? [
          { ...o, floors: o.floors.slice(0, step) },
          { ...o, floors: o.floors.slice(step), shop: false },
        ]
      : [o];
  let r: Ring = { y: 0, w, d };
  let front = 0;
  parts.forEach((p, i) => {
    const end = p.floors[p.floors.length - 1];
    const from = i ? step : 0;
    const { rings, cells } = storeys(p, end[0] + end[1], (t, f) =>
      at(t, f + from),
    );
    const style = opens(p, n, 0.42, (x) => q(x + i * 60));
    const out = body(k, "stone", outline, rings, i ? shade(col, 1.12) : col, {
      cells,
      vary: 0.34,
      // Upstairs there is no door.
      style: (b, f, wide) => (i && b < 2 ? (q(300 + f * 3.1) < 0.5 ? WINDOWS : BARE) : style(b, f, wide)), // prettier-ignore
    });
    if (!i) front = out;
    r = rings[rings.length - 1];
    const y = r.y;
    // The columns went on, once. Each broke off where it liked.
    if (i < parts.length - 1 || !o.tap) {
      const many = Math.round(n * 0.5);
      const inner = i < parts.length - 1 ? 0.92 : 0.8;
      for (let j = 0; j < many; j++) {
        const a = ((j + 0.5) / many) * TAU;
        const s = (Math.abs(Math.sin(a)) ** 2.8 + Math.abs(Math.cos(a)) ** 2.8) ** (-1 / 2.8); // prettier-ignore
        const up = (o.low ? 0.3 : 0.25 + q(70 + j + i * 31) ** 1.7 * (o.tower ? 4.2 : 1.9)); // prettier-ignore
        const size = Math.min(0.62, ((r.w + r.d) * 0.78) / many);
        k.lathe("plain", (r.x ?? 0) + (Math.sin(a) * s * r.w * inner) / 2, y - 0.05, (r.z ?? 0) + (Math.cos(a) * s * r.d * inner) / 2, [[size, 0], [size * 0.97, up], [0, up + 0.05]], 6, shade(col, 0.82 + q(90 + j) * 0.42), 0, q(j)); // prettier-ignore
      }
      if (i === parts.length - 1)
        for (let j = 0; j < 4; j++) {
          const a = j * 1.7 + seed;
          const s = Math.min(0.75, Math.min(r.w, r.d) * 0.2);
          k.lathe("plain", (r.x ?? 0) + Math.sin(a) * r.w * 0.2, y - 0.05, (r.z ?? 0) + Math.cos(a) * r.d * 0.2, [[s, 0], [s, 0.35 + q(110 + j) * 0.8], [0, 0.4 + q(110 + j) * 0.8]], 6, shade(col, 0.95 + q(114 + j) * 0.3), 0, q(j)); // prettier-ignore
        }
    }
    // Iron round it, riveted, so that no column leaves the family.
    for (const f of o.tower ? [0.16, 0.5, 0.84] : [0.86]) {
      const by = mix(rings[0].y, y, f);
      const g = rings.reduce((a, b) => (Math.abs(b.y - by) < Math.abs(a.y - by) ? b : a)); // prettier-ignore
      hoop(k, outline, { ...g, y: by }, 0.2, 1.035);
    }
  });
  if (!o.tap && !o.low) {
    const h = o.tower ? 5 : 1.9 + q(15) * 1.3;
    k.lathe("metal", r.x ?? 0, ty, r.z ?? 0, [[0.42, 0], [0.34, h * 0.86], [0.46, h * 0.9], [0.46, h], [0.3, h], [0.26, h * 0.92]], 8, "#5a4a4a"); // prettier-ignore
    k.lathe("glow", r.x ?? 0, ty + h * 0.95, r.z ?? 0, [[0.3, 0], [0, 0.02]], 8, "#ff6a2a"); // prettier-ignore
  }
  // Shields and what somebody brought home, on the wall over the door.
  if (o.floors.length > 1 && q(26) < 0.7) {
    const y = o.floors[1][0] + 0.75;
    for (let i = 0; i < 2 + Math.floor(q(27) * 2); i++)
      k.at((i - 1) * 0.85, y, d / 2 + 0.02, 0, () => {
        const c = choose(CLOTH.orc, seed + i);
        k.pane("metal", 0, 0, 0.05, 0.36, c, 6);
        k.pane("gold", 0, 0, 0.08, 0.12, BRASS, 6);
      });
  }
  if (q(28) < 0.5) {
    const c = choose(CLOTH.orc, seed * 3);
    k.quad("plain", [[-w * 0.42, 1.2, d / 2 + 0.1], [-w * 0.22, 1, d / 2 + 0.1], [-w * 0.22, ty * 0.92, d / 2 + 0.02], [-w * 0.42, ty * 0.92, d / 2 + 0.02]], c); // prettier-ignore
  }
  return { w: r.w, d: r.d, y: ty, front };
}
/** A band that follows a wall. */
const hoop = (
  k: Kit,
  o: Outline,
  r: Ring,
  h: number,
  f: number,
  col = IRON,
) => {
  // prettier-ignore
  const wide = (y: number): Ring => ({ ...r, y, w: r.w * f, d: r.d * f });
  const [lo, hi] = [ringOf(o, wide(r.y), 1), ringOf(o, wide(r.y + h), 1)];
  const inn = ringOf(o, { ...r, y: r.y + h }, 1);
  for (let j = 0; j < o.n; j++) {
    const e = (j + 1) % o.n;
    k.quad("metal", [lo[j], lo[e], hi[e], hi[j]], j % 4 ? col : "#6d5a4c");
    k.quad("metal", [hi[j], hi[e], inn[e], inn[j]], shade(col, 1.2));
  }
};

/** Whatever was at hand, one on top of the other. Each floor was built by somebody else. */
function goblin(k: Kit, o: Home, _: string, ty: number, q: Q): Top {
  const { w, d, seed } = o;
  let r: Ring = { y: 0, w, d };
  let front = 0;
  o.floors.forEach(([y, h], i) => {
    const kind = q(50 + i * 3);
    const wide = i ? 0.68 + q(51 + i * 3) * 0.34 : 0.97;
    const [dx, dz] = i ? [(q(52 + i * 5) - 0.5) * w * 0.2, (q(53 + i * 5) - 0.35) * d * 0.12] : [0, 0]; // prettier-ignore
    const [a, b] = [(q(54 + i * 7) - 0.5) * 0.3, q(55 + i * 7) * 0.12];
    // A boiler, a heap of slag, or plates over a frame.
    const boiler = kind < 0.34 && !(o.shop && !i);
    const slag = kind > 0.68;
    const n = boiler ? 12 : slag ? 9 : 6 + 2 * Math.floor(q(56 + i) * 2);
    const outline: Outline = {
      ...{ n, sq: boiler ? 2.1 : slag ? 3 : 5.5, seed: seed + i * 31 },
      ...{ rough: boiler ? 0.015 : slag ? 0.13 : 0.06 },
      turn: i && !boiler ? (q(57 + i) - 0.5) * 0.24 : 0,
    };
    const rings: Ring[] = [0, 0.5, 1].map((f) => ({
      ...{ y: y + h * f, x: dx + (f * a - a / 2) * 2, z: dz },
      w: w * wide * (1 - (slag ? 0.12 : 0.05) * f + (boiler ? 0.05 * Math.sin(f * Math.PI) : 0)), // prettier-ignore
      d: d * wide * (1 - b * f),
    }));
    const c = shade(choose(COLOURS.goblin, seed * 1.3 + i * 5.1), 0.86 + q(58 + i) * 0.34); // prettier-ignore
    const own = { ...o, shop: o.shop && !i };
    const pick = opens(own, n, 0.4, (x) => q(x + i * 41));
    const out = body(k, "stone", outline, rings, c, {
      ...{ cells: [0, 0.5, 1], vary: slag ? 0.36 : 0.16 },
      style: (b_, f, wd) => pick(i ? b_ + 2 : b_, f, wd),
    });
    if (!i) front = out;
    r = rings[2];
    // A plate between two floors, never quite the right size.
    if (i < o.floors.length - 1 && q(48 + i) < 0.62) {
      const [e, s] = [0.02 + q(47 + i) * 0.12, (q(59 + i) - 0.5) * 0.3];
      const y1 = y + h - 0.03;
      const [W, D] = [r.w / 2 + e, r.d / 2 + e];
      sheet(k, [[r.x! - W, y1, r.z! + D], [r.x! + W, y1 + Math.max(0, s), r.z! + D], [r.x! + W, y1, r.z! - D], [r.x! - W, y1 + 0.02, r.z! - D]], 0.09, choose([RUST, IRON, "#5f7a72", "#8a7040"], seed + i)); // prettier-ignore
    }
    if (boiler) {
      for (const f of [0.14, 0.86])
        hoop(k, outline, { ...rings[1], y: y + h * f }, 0.12, 1.02, "#6d5a4c");
    } else
      // Patches, where it leaked.
      for (let j = 0; j < 2; j++) {
        const x = (q(120 + i * 5 + j) - 0.5) * w * 0.5;
        k.at(
          dx + x,
          y + h * (0.2 + 0.4 * j),
          dz + (r.d / 2) * 0.985,
          0,
          () =>
          k.box("metal", 0, 0, 0, 0.45 + q(j) * 0.4, 0.38, 0.07, choose([RUST, "#5f7a72", "#94813e"], seed + i + j)), // prettier-ignore
        );
      }
    // It leans on struts of old rail.
    if (i && wide > 0.92)
      for (const s of [-1, 1])
        k.beam("metal", [s * w * 0.28, y - 0.8, d * 0.24], [s * w * 0.42, y + 0.05, dz + r.d * 0.48], 0.07, RUST, 4); // prettier-ignore
  });
  if (!o.tap) {
    // A roof of two or three sheets, each with a slope of its own.
    const n = 2 + Math.floor(q(60) * 2);
    for (let i = 0; i < n; i++) {
      const [x0, x1] = [
        r.x! - r.w * 0.52 + (r.w * 1.04 * i) / n,
        r.x! - r.w * 0.52 + (r.w * 1.04 * (i + 1.12)) / n,
      ];
      const [u, v] = [0.04 + q(61 + i) * (o.low ? 0.2 : 0.7), 0.04 + q(64 + i) * 0.3]; // prettier-ignore
      const D = r.d * 0.53;
      sheet(k, [[x0, ty + v, r.z! + D], [x1, ty + v * 0.6, r.z! + D], [x1, ty + u, r.z! - D], [x0, ty + u * 0.7, r.z! - D]], 0.08, choose(["#7d4a36", "#5b6f56", "#8a6238", "#4d6266", "#94813e"], seed * 1.7 + i)); // prettier-ignore
      // What fills the gap under a sheet that slopes.
      k.box("plain", (x0 + x1) / 2, ty - 0.02, r.z! - D * 0.55, (x1 - x0) * 0.72, u * 0.75 + 0.05, D * 0.5, "#4a4248"); // prettier-ignore
    }
    if (!o.low) {
      const tall = o.tower ? 1.8 : 1;
      pipe(k, r.x! - r.w * 0.28, ty + 0.1, r.z! - r.d * 0.2, (1.4 + q(15)) * tall, q(16)); // prettier-ignore
      if (q(66) < 0.6) pipe(k, r.x! + r.w * 0.26, ty + 0.1, r.z! - r.d * 0.3, (1 + q(67)) * tall, q(68), 0.09, RUST); // prettier-ignore
      if (q(69) < 0.45) {
        // Somebody lives in there, or keeps bolts in it.
        const s = Math.min(0.62, r.w * 0.18);
        k.lathe("metal", r.x! + r.w * 0.16, ty + 0.3, r.z! + r.d * 0.08, [[s, 0], [s * 1.06, s * 0.9], [s, s * 1.8], [0, s * 2.1]], 9, choose(["#4f6a72", RUST, "#6a7a4a"], seed)); // prettier-ignore
      }
    }
  }
  // A ladder up the outside, and the washing.
  if (o.floors.length > 1 && !o.shop) {
    const y = o.floors[1][0] + 0.5;
    const x = -w * 0.36;
    for (const s of [-0.16, 0.16])
      k.beam("metal", [x + s, 0.1, d / 2 + 0.24], [x + s, y, d / 2 + 0.06], 0.035, RUST, 4); // prettier-ignore
    for (let i = 1; i < y / 0.28; i++) {
      const f = (i * 0.28) / y;
      k.beam("metal", [x - 0.16, mix(0.1, y, f), d / 2 + 0.24 - 0.18 * f], [x + 0.16, mix(0.1, y, f), d / 2 + 0.24 - 0.18 * f], 0.022, IRON, 3); // prettier-ignore
    }
  }
  if (o.floors.length > 2 && !o.tower && q(130) < 0.6) {
    const y = o.floors[2][0] + 0.3;
    const z = d / 2 + 0.36;
    for (const s of [-1, 1])
      k.beam("metal", [s * w * 0.44, y - 0.1, d * 0.4], [s * w * 0.44, y + 0.12, z], 0.04, IRON, 4); // prettier-ignore
    k.beam("plain", [-w * 0.44, y + 0.1, z], [w * 0.44, y + 0.1, z], 0.015, "#c9bda0", 3); // prettier-ignore
    for (let i = 0; i < 5; i++) {
      const [x, l] = [mix(-w * 0.36, w * 0.3, i / 4), 0.3 + q(131 + i) * 0.3];
      k.quad("plain", [[x, y + 0.1 - l, z], [x + 0.32, y + 0.12 - l, z], [x + 0.3, y + 0.1, z], [x, y + 0.1, z]], choose(CLOTH.goblin, seed + i * 3)); // prettier-ignore
    }
  }
  return { w: r.w, d: r.d, y: ty, front };
}

/** A mushroom as big as a house, hollowed out. */
function gnome(k: Kit, o: Home, col: string, ty: number, q: Q): Top {
  const { w, d, seed } = o;
  const n = 14;
  const bend = (q(12) - 0.5) * w * 0.2;
  const thin = o.tower ? 0.62 : 0.72 + q(11) * 0.12;
  const at = (t: number): [number, number, number, number] => {
    // Wide at the foot, slim in the middle, and wider again under the cap.
    const f = mix(0.97, thin, Math.min(1, t * 1.7) ** 0.7) + 0.07 * t ** 3;
    return [f, f, bend * Math.sin(t * Math.PI * 0.8), 0];
  };
  const { rings, cells } = storeys(o, ty, at);
  body(k, "stone", { n, sq: 2.35, rough: 0.035, seed }, rings, col, {
    ...{ cells, style: opens(o, n, 0.38, q), vary: 0.08 },
  });
  const r = rings[rings.length - 1];
  const x = r.x!;
  const hue = choose(CAPS, seed * 1.9);
  const wide = Math.max(r.w, r.d) / 2;
  if (o.tap) {
    // This kind grows open, like a cup, and that is where the lava goes in.
    const P = (i: number, f: number, y: number): V3 => {
      const a = ((i % n) / n) * TAU;
      const e = f * (1 + 0.08 * Math.sin(a * 3 + seed));
      return [x + Math.sin(a) * e, ty + y, Math.cos(a) * e];
    };
    for (let i = 0; i < n; i++) {
      k.quad("cap", [P(i, wide * 0.96, -0.5), P(i + 1, wide * 0.96, -0.5), P(i + 1, wide * 1.42, 0.5), P(i, wide * 1.42, 0.5)], shade(hue, i % 2 ? 1 : 0.65)); // prettier-ignore
      k.quad("cap", [P(i, wide * 1.42, 0.5), P(i + 1, wide * 1.42, 0.5), P(i + 1, wide * 0.9, 0.06), P(i, wide * 0.9, 0.06)], hue); // prettier-ignore
    }
  } else {
    const out = wide * (o.low ? 1.3 : 1.5 + q(13) * 0.3) * (o.tower ? 1.25 : 1);
    const h = out * (o.low ? 0.42 : 0.55 + q(14) * 0.4);
    dome(k, x, ty + 0.12, 0, out, h, hue, q(15), o.tower ? 22 : 18, (q(16) - 0.5) * 0.18); // prettier-ignore
    if (!o.low) {
      // A periscope, for looking at the neighbours, or a whistle.
      const [px, pz] = [x + out * 0.34, -out * 0.2];
      k.tube("gold", [[px, ty + h * 0.6, pz], [px, ty + h + 1.1, pz], [px + 0.12, ty + h + 1.32, pz + 0.12], [px + 0.4, ty + h + 1.34, pz + 0.36]], 0.09, BRASS, 6); // prettier-ignore
      k.ball("glow", px + 0.42, ty + h + 1.34, pz + 0.38, 0.1, "#9ad7ff", 6);
      if (q(17) < 0.5) pipe(k, x - out * 0.3, ty + h * 0.5, -out * 0.1, h + 0.8, q(18), 0.1, BRASS); // prettier-ignore
    }
  }
  // A balcony is a second, thin cap round the stem.
  if (o.floors.length > 2) {
    const f = Math.max(1, Math.round((o.floors.length - 1) * 0.5));
    const y = o.floors[f][0];
    const g = rings[f * 2];
    const [a, b] = [g.w / 2, g.d / 2];
    for (let i = 0; i < n; i++) {
      const E = (j: number, s: number, up: number): V3 => {
        const t = ((j % n) / n) * TAU;
        return [g.x! + Math.sin(t) * (a + s), y + up, Math.cos(t) * (b + s)];
      };
      k.quad("cap", [E(i, -0.1, -0.4), E(i + 1, -0.1, -0.4), E(i + 1, 0.42, 0), E(i, 0.42, 0)], shade(hue, i % 2 ? 1 : 0.6)); // prettier-ignore
      k.quad("plain", [E(i, 0.42, 0), E(i + 1, 0.42, 0), E(i + 1, -0.1, 0.1), E(i, -0.1, 0.1)], blend(hue, "#6a5a60", 0.6)); // prettier-ignore
    }
  }
  // Pipes run down the stem, and one goes to a gauge nobody reads.
  const s = q(19) > 0.5 ? 1 : -1;
  const pr = rings[1];
  k.tube("gold", [[s * pr.w * 0.36, 0, pr.d * 0.36], [s * pr.w * 0.35, ty * 0.5, pr.d * 0.34], [s * r.w * 0.36 + x, ty - 0.3, r.d * 0.36]], 0.07, BRASS, 5); // prettier-ignore
  if (q(20) < 0.6) {
    const y = o.floors[0][0] + 1.1;
    k.pane("gold", s * pr.w * 0.34, y, pr.d * 0.4 + 0.12, 0.26, BRASS, 12);
    k.pane("glow", s * pr.w * 0.34, y, pr.d * 0.4 + 0.14, 0.18, "#e8dcb0", 12);
  }
  if (!o.tower)
    for (let i = 0; i < 2 + Math.floor(q(21) * 3); i++) {
      const e = i % 2 ? 1 : -1;
      const h = 0.8 + q(30 + i) * 1.5;
      // Its cap stays on the house's own ground.
      const [mx, mz] = [w / 2 + 0.35 - h * 0.66, d / 2 + 0.35 - h * 0.66];
      sprout(k, e * Math.min(mx, w * (0.36 + q(22 + i) * 0.05)), 0.1, Math.max(-mz, (q(26 + i) - 0.62) * d * 0.7), h, choose(CAPS, seed * 1.9 + i * 1.3), q(34 + i)); // prettier-ignore
    }
  return { w: r.w, d: r.d, y: ty };
}

/**
 * For whoever comes from above, in three sorts: the humans' inn of squared blocks with a
 * flat roof, the dwarfs' keep that leans inwards and has teeth on top, and a round house with a hat of slate.
 */
const INNS = ["block", "keep", "drum"] as const;
function guest(k: Kit, o: Home, col: string, ty: number, q: Q): Top {
  const { seed, d } = o;
  const n = 8;
  const is = o.shop ? "block" : INNS[Math.floor(q(210) * INNS.length)];
  /** Its front goes straight up, whatever the other sides do: the door is there. */
  const at = (t: number): [number, number, number, number] => {
    if (is === "keep") return [0.98 - 0.2 * t, 0.95 - 0.16 * t, 0, d * 0.05 * t]; // prettier-ignore
    if (is === "drum") return [0.93 + 0.05 * Math.sin(Math.PI * t), 0.95, 0, 0];
    return [0.95 - 0.03 * t, 0.95 - 0.03 * t, 0, 0];
  };
  const { rings, cells } = storeys(o, ty, at);
  const outline: Outline = {
    ...{ n, seed },
    ...{ block: { sq: 7, rough: 0.01 }, keep: { sq: 4, rough: 0.05 }, drum: { sq: 2.2, rough: 0.02 } }[is], // prettier-ignore
  };
  const front = body(k, "stone", outline, rings, col, {
    ...{ cells, style: opens(o, n, is === "keep" ? 0.35 : 0.6, q), vary: 0.1 },
  });
  const r = rings[rings.length - 1];
  if (is !== "keep")
    for (const [y] of o.floors.slice(1))
      hoop(k, outline, { ...r, y: y - 0.08 }, 0.16, 1.06, "#7d7264");
  if (!o.tap) {
    const roof = (y: number, f: number): Ring => ({ ...r, y, w: r.w * f, d: r.d * f }); // prettier-ignore
    body(k, "plain", outline, [roof(ty - 0.02, 1.08), roof(ty + (is === "drum" ? 0.22 : 0.5), 1.1)], shade(col, 1.12)); // prettier-ignore
    if (is === "keep")
      // Teeth all round, as thick as the wall.
      for (const [x, y, z] of ringOf(outline, roof(ty + 0.45, 0.96), 1))
        k.box("plain", x, y, z, 0.5, 0.55, 0.5, shade(col, 0.9), BARE, 0.9);
    if (is === "drum" && !o.low)
      body(k, "plain", { ...outline, rough: 0.05 }, [roof(ty + 0.2, 1.14), roof(ty + 0.8, 0.72), roof(ty + 1.7, 0.16)], choose(["#4f5a6e", "#5d4f66", "#46605e"], seed)); // prettier-ignore
    else
      k.box("plain", r.w * 0.28, ty + 0.5, r.z! - r.d * 0.24, 0.62, 1.2, 0.62, shade(col, 0.8), BARE, 0.86); // prettier-ignore
    if (is === "block")
      for (const s of [-1, 1])
        k.ball("glow", s * r.w * 0.46, ty + 0.72, r.d * 0.46, 0.15, LAMP.guest, 7); // prettier-ignore
  }
  if (is === "block")
    k.quad("plain", [[o.w * 0.2, 1.9, d / 2 + 0.06], [o.w * 0.36, 1.9, d / 2 + 0.06], [o.w * 0.36, 3.1, d / 2 + 0.03], [o.w * 0.2, 3.1, d / 2 + 0.03]], choose(CLOTH.guest, seed)); // prettier-ignore
  return { w: r.w, d: r.d, y: ty, front };
}

/**
 * The hill it is cut from. Rock climbs up its back and its sides, sometimes over its roof, and what two neighbours have
 * behind them is one ridge. Never before the front, where the street is.
 */
function hill(k: Kit, o: Home, ty: number, q: Q) {
  const { w, d, seed, manner: m } = o;
  const much = { troll: 1.05, orc: 0.82, goblin: 0.95, gnome: 0.4, guest: 0.6 }[m]; // prettier-ignore
  const col = choose(ROCK, seed * 0.13);
  const moss = q(140) < 0.45 ? choose(MOSS, seed) : undefined;
  const most = o.low || o.tap ? ty * 0.82 : ty * (0.8 + q(141) * 0.5);
  // Behind a stack or a stem it stays lower, or it would come through the roof.
  const digs = k.folk === SKINS.troll || m === "orc";
  const h = Math.max(1.6, most * much * (digs ? 1 : 0.68));
  // The hill itself: the house comes out of its front.
  const side = (q(143) - 0.5) * w * 0.16;
  const at = (t: number, f: number, back: number): Ring => ({
    ...{ y: h * t, w: w * f, d: d * f * 0.8 },
    ...{ x: side * (0.4 + t), z: -d * back },
  });
  body(
    k,
    "plain",
    { n: 10, sq: 2.5, rough: 0.36, seed: seed + 7, jag: h * 0.16 },
    [
      { ...at(0, 1.04, 0.1), y: -1.5 },
      at(0.2, 1.02, 0.11),
      at(0.45, 0.93, 0.13),
      ...(q(144) < 0.4
        ? [at(0.72, 0.74, 0.17), at(0.92, 0.46, 0.2), at(1.05, 0.2, 0.22)]
        : [at(0.7, 0.88, 0.14), at(0.9, 0.78, 0.16), at(1, 0.55, 0.18)]),
    ],
    col,
    { moss, vary: 0.36 },
  );
  /** Keeps a rock of that size on the house's own ground. */
  const own = (v: number, r: number, half: number) =>
    Math.sign(v) * Math.min(Math.abs(v), Math.max(0, half + 0.24 - r));
  for (let i = 0; i < 2; i++) {
    const s = i ? 1 : -1;
    const up = h * (0.55 + 0.55 * q(152 + i)) + (o.low || o.tap || !digs ? 0 : 0.5); // prettier-ignore
    const r = Math.min(1.3, w * 0.24, d * 0.24);
    crag(k, own(s * w * (0.3 + q(142 + i) * 0.14), r, w / 2), -1.2, own(-d * (0.2 + q(147 + i) * 0.22), r, d / 2), r, up + 1.2, shade(col, 0.88 + q(162 + i) * 0.3), seed + i * 9, [s * -0.35, q(172 + i) * 0.6], moss); // prettier-ignore
  }
  // Lumps at the foot of the sides, up to the front's corners.
  for (const s of [-1, 1])
    for (let i = 0; i < 2; i++) {
      const up = 0.7 + q(180 + i + s) * 1.5 * much;
      const r = Math.min(w * 0.2, 0.42 + q(184 + i + s) * 0.2);
      crag(k, own(s * w * 0.47, r, w / 2), -0.8, d * (0.26 - i * 0.34), r, up + 0.8, shade(col, 0.8 + q(188 + i + s) * 0.4), seed * 2 + i * 3 + s, [-s * 0.18, 0], moss); // prettier-ignore
    }
}
