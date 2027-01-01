/**
 * Northhead: one stone that was never moved. The castle is what the masons left standing when they cut the terraces: six
 * sides, four steps, and at the top the rock is cloven, with the oldest crystal of the mountain held between its halves.
 * Round it six towers, and bridges from one to the next. Behind it the two spires, Frostspire and Emberspire.
 */
import { clamp, dice, mix, RAD, type P3 } from "./base";
import { BARE, Kit, TALL, WINDOWS, type V3 } from "./kit";
import { SPOT } from "./land";
import { BASALT, blend, BONE, COLD, column, COPPER, horn, IRON, ROSE, shade, shard } from "./rock";
import { loft } from "./town";
import { statueOf, type Look } from "./figure";
import { KEEPS } from "./keeps";

export const FOOT = SPOT.castle.y;
/** Its four steps: how far to a corner, from where and to where over its floor. */
export const STEPS = [
  { r: 12.4, y0: 0.6, y1: 13.4 },
  { r: 9.2, y0: 13.4, y1: 30 },
  { r: 6.2, y0: 30, y1: 47.5 },
  { r: 3.9, y0: 47.5, y1: 60 },
] as const;
const TIP = 96;
export { KEEPS, type Keep } from "./keeps";
const spot2 = (turn: number, r: number): [number, number] => [Math.sin(turn * RAD) * r, Math.cos(turn * RAD) * r];
export const keepAt = (id: string): [number, number] => {
  const k = KEEPS.find((q) => q.id === id)!;
  return spot2(k.turn, k.from);
};
/** A bridge in the castle's own directions, from its middle: from door to door, on an arch of its own. */
export interface Span {
  id: string;
  a: P3;
  b: P3;
  wide: number;
}
const span = (id: string, a: [number, number], ra: number, b: [number, number], rb: number, ya: number, yb: number, wide = 1.5): Span => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [dx, dz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  // Its ends are at the faces of what it joins, a little way in.
  return {
    ...{ id, wide },
    a: [a[0] + dx * ra * 0.8, ya, a[1] + dz * ra * 0.8],
    b: [b[0] - dx * rb * 0.8, yb, b[1] - dz * rb * 0.8],
  };
};
const spire = (id: "frostspire" | "emberspire"): [number, number] => [SPOT[id].x - SPOT.castle.x, SPOT[id].z - SPOT.castle.z];
export const SPIRE_R = 2.7;
export const SPANS: readonly Span[] = [
  span("herald-queen", keepAt("herald"), 2.1, keepAt("queen"), 2.3, 21, 24),
  span("queen-raven", keepAt("queen"), 2.3, keepAt("raven"), 2.2, 29, 26),
  span("raven-star", keepAt("raven"), 2.2, keepAt("star"), 2.2, 31, 34),
  span("star-king", keepAt("star"), 2.2, keepAt("king"), 2.4, 29, 25),
  span("king-warden", keepAt("king"), 2.4, keepAt("warden"), 2.1, 22, 24),
  span("herald-warden", keepAt("herald"), 2.1, keepAt("warden"), 2.1, 17, 17, 2),
  // To the shoulders of the castle itself.
  ...KEEPS.map((q): Span => {
    const lift = { herald: 13.8, queen: 30.4, raven: 13.8, star: 30.4, king: 30.4, warden: 13.8 }[q.id]!;
    const inner = lift > 20 ? STEPS[2].r : STEPS[1].r;
    return span(`${q.id}-hall`, [0, 0], inner + 0.6, spot2(q.turn, q.from), q.r, lift, lift, 1.4);
  }),
  span("raven-frost", keepAt("raven"), 2.2, spire("frostspire"), SPIRE_R, 22, 27, 1.7),
  span("star-ember", keepAt("star"), 2.2, spire("emberspire"), SPIRE_R, 22, 27, 1.7),
];
/** A point on a bridge: it rises a little in its middle. */
export const onSpan = (s: Span, t: number, side = 0): P3 => {
  const l = Math.hypot(s.b[0] - s.a[0], s.b[2] - s.a[2]) || 1;
  const [dx, dz] = [(s.b[0] - s.a[0]) / l, (s.b[2] - s.a[2]) / l];
  return [mix(s.a[0], s.b[0], t) + dz * side, mix(s.a[1], s.b[1], t) + Math.sin(clamp(t) * Math.PI) * l * 0.035, mix(s.a[2], s.b[2], t) - dx * side];
};
const STONE = "#5a6172";
const PALE = "#aab4c6";
function bridge(k: Kit, s: Span) {
  const l = Math.hypot(s.b[0] - s.a[0], s.b[2] - s.a[2]);
  const n = Math.max(6, Math.round(l / 1.1));
  const h = s.wide / 2;
  const under = (t: number) => {
    // A pointed arch: thick where it springs, thin in the middle.
    const u = Math.abs(t - 0.5) * 2;
    return 0.34 + (u ** 2.4) * Math.min(3.6, l * 0.28);
  };
  for (let i = 0; i < n; i++) {
    const [t0, t1] = [i / n, (i + 1) / n];
    const lo = (t: number, e: number): V3 => {
      const p = onSpan(s, t, e);
      return [p[0], p[1] - under(t), p[2]];
    };
    const [a, b, c, d] = [onSpan(s, t0, h), onSpan(s, t0, -h), onSpan(s, t1, -h), onSpan(s, t1, h)];
    const [A, B, D, E] = [lo(t0, h * 0.8), lo(t0, -h * 0.8), lo(t1, -h * 0.8), lo(t1, h * 0.8)];
    k.quad("stone", [a, d, c, b], shade("#8c8f98", 0.92 + dice(i * 3 + l) * 0.16));
    k.quad("stone", [A, E, d, a], STONE);
    k.quad("stone", [c, D, B, b], STONE);
    k.quad("stone", [B, D, E, A], shade(STONE, 0.7));
    for (const e of [-1, 1]) {
      const [p, q] = [onSpan(s, t0, e * h * 0.94), onSpan(s, t1, e * h * 0.94)];
      k.beam("stone", [p[0], p[1] + 0.5, p[2]], [q[0], q[1] + 0.5, q[2]], 0.075, PALE, 4);
      k.beam("stone", [p[0], p[1] - 0.05, p[2]], [p[0], p[1] + 0.52, p[2]], 0.055, PALE, 4);
    }
    if (i === Math.floor(n / 2))
      for (const e of [-1, 1]) {
        const p = onSpan(s, t0, e * h * 0.94);
        shard(k, [p[0], p[1] + 0.5, p[2]], [0, 1, 0], 0.7, 0.12, "#ffc890", "glow");
      }
  }
}
/** A column that broke into three when the ice in it grew: splinters of unlike height that lean out, and the crystal, taller than all of them. */
export const cloven = (k: Kit, x: number, y: number, z: number, r: number, h: number, face: number, col: string, ice: string, gleam: string) => {
  [0.66, 0.46, 0.33].forEach((high, n) => {
    const a0 = face + n * 2.15;
    const [dx, dz] = [Math.sin(a0), Math.cos(a0)];
    const w = (t: number) => r * (0.46 * (1 - t) ** 0.7 + 0.03);
    const off = (t: number) => r * (0.46 + 0.3 * t);
    const N = 5;
    const ring = (t: number): V3[] =>
      Array.from({ length: 5 }, (_, i): V3 => {
        const a = (i / 5) * Math.PI * 2 + a0 + t * 0.5;
        return [x + dx * off(t) + Math.sin(a) * w(t), y + t * h * high + (t > 0.9 ? 0 : 0), z + dz * off(t) + Math.cos(a) * w(t)];
      });
    for (let i = 0; i < N; i++) {
      const [a, b] = [ring(i / N), ring((i + 1) / N)];
      for (let j = 0; j < 5; j++) {
        const m = (j + 1) % 5;
        k.quad("stone", [a[j], a[m], b[m], b[j]], j % 2 ? col : shade(col, 1.18));
      }
    }
    // What broke off lies at its foot.
    shard(k, [x + dx * r * 0.2, y, z + dz * r * 0.2], [dx * 0.42, 1, dz * 0.42], h * high * 0.72, r * 0.15, ice);
  });
  shard(k, [x, y - 0.2, z], [Math.sin(face) * 0.04, 1, Math.cos(face) * 0.04], h, r * 0.36, ice);
  shard(k, [x, y, z], [0, 1, 0], h * 0.7, r * 0.17, gleam, "glow");
};
/** Merlons: columns that end high and low by turns, round a six-sided edge. */
const crown = (k: Kit, x: number, y: number, z: number, r: number, face: number, col: string, each = 1.15, size = 0.34) => {
  for (let i = 0; i < 6; i++) {
    const [a, b] = [spot2((face + (i / 6) * Math.PI * 2) / RAD, r), spot2((face + ((i + 1) / 6) * Math.PI * 2) / RAD, r)];
    const n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / each));
    for (let j = 0; j < n; j++) {
      const t = j / n;
      const h = (j ? 0.62 : 1.5) + (j % 2 ? 0.45 : 0);
      column(k, x + mix(a[0], b[0], t), z + mix(a[1], b[1], t), y - 0.7, y + h, size * (j ? 1 : 1.3), shade(col, 0.95 + dice(i * 7 + j) * 0.2), { turn: face, tilt: 0.06 });
    }
  }
};
const hex = (k: Kit, x: number, z: number, y0: number, y1: number, r: number, top: number, face: number, col: string, style: number) => {
  // Six walls, whole all round, with a floor and a ceiling: rooms are cut from it.
  k.lathe("stone", x, 0, z, [[0, y0], [r, y0]], 6, shade(col, 0.7), BARE, face);
  k.lathe("stone", x, 0, z, [[r, y0], [r * top, y1], [0, y1]], 6, col, style, face);
};
export function castle(k: Kit) {
  const { x, z } = SPOT.castle;
  k.own("castle", [x, FOOT, z], () =>
    k.at(x, FOOT, z, 0, () => {
      k.seed = 77;
      const face = Math.PI / 6;
      // A court of its own, one step up from the rest.
      k.lathe("stone", 0, -2, 0, [[15.6, 0], [15.6, 2.35], [0, 2.35]], 6, "#7b8290", BARE, face);
      STEPS.forEach((s, i) => {
        const col = shade(blend(BASALT[1], PALE, 0.12 + i * 0.05), 1.12);
        k.folk = 5;
        hex(k, 0, 0, s.y0 - (i ? 0 : 0.6), s.y1, s.r, 0.95, face, col, i === 1 ? WINDOWS : TALL);
        k.folk = 0;
        // At every corner a bundle of columns goes past the next step.
        for (let c = 0; c < 6; c++) {
          const a = (face + (c / 6) * Math.PI * 2) / RAD;
          const [px, pz] = spot2(a, s.r * 0.99);
          const past = [7, 9, 8, 5][i];
          column(k, px, pz, s.y0 - 1, s.y1 + past * (0.6 + dice(c * 3 + i) * 0.5), [1.05, 0.9, 0.72, 0.5][i], shade(col, 0.9), { turn: face, tilt: 0.4 });
          for (const o of [-1, 1]) {
            const [qx, qz] = spot2(a + o * [7, 8, 9.5, 10][i], s.r * 0.95);
            column(k, qx, qz, s.y0 - 1, s.y1 + past * (0.05 + dice(c * 5 + i * 2 + o) * 0.4), [0.8, 0.66, 0.5, 0.36][i], shade(col, 0.78 + dice(c + i * 3 + o) * 0.3), { turn: face, tilt: 0.3 });
          }
          // A rib up the middle of each side, between the windows.
          const [mx, mz] = spot2(a + 30, s.r * 0.866);
          column(k, mx, mz, s.y0 + (i || c ? 0 : 0), s.y1 + 0.8, [0.42, 0.36, 0.28, 0.2][i], shade(col, 1.12), { turn: face });
        }
        // The ledge, and the walk along it behind the merlons.
        k.lathe("stone", 0, s.y1 - 0.55, 0, [[s.r * 0.94, 0], [s.r * 1.03, 0.4], [s.r * 1.03, 0.6], [0, 0.62]], 6, shade(col, 1.2), BARE, face);
        if (i < 3) crown(k, 0, s.y1 + 0.05, 0, s.r * 1.0, face, shade(col, 1.08));
        // Crystals under each ledge.
        for (let c = 0; c < 6; c++)
          for (const o of [14, 46]) {
            const a = (face + (c / 6) * Math.PI * 2) / RAD + o;
            const [px, pz] = spot2(a, s.r * 0.9);
            const [ox, oz] = spot2(a, 1);
            shard(k, [px, s.y1 - 0.8, pz], [ox * 0.7, -1, oz * 0.7], [1.9, 1.7, 1.4, 1][i], 0.22, COLD);
          }
      });
      // The rock itself, cloven, and what it holds.
      cloven(k, 0, 59.6, 0, 6.2, TIP + 4 - 59.6, 0.5, BASALT[1], "#ffae8a", "#ffc79a");
      for (let c = 0; c < 6; c++) {
        const [px, pz] = spot2(c * 60 + 30, 3.5);
        horn(k, [px, 59, pz], (c * 60 + 30) * RAD, 0.7, 7 + dice(c) * 5, -0.12, BASALT[2]);
      }
      for (const s of SPANS) bridge(k, s);
      portal(k);
    }),
  );
}
/** The six towers round it, each a building of its own: `castle-<id>`, so its rooms are cut from its own walls. */
export function keeps(k: Kit) {
  const { x, z } = SPOT.castle;
  for (const t of KEEPS)
    k.own(`castle-${t.id}`, [x + spot2(t.turn, t.from)[0], FOOT, z + spot2(t.turn, t.from)[1]], () =>
      k.at(x, FOOT, z, 0, () => {
        const [tx, tz] = spot2(t.turn, t.from);
        const a = t.turn * RAD;
        const col = shade(blend(BASALT[2], PALE, 0.1), 0.95 + dice(t.turn) * 0.15);
        k.seed = t.turn + 200;
        k.folk = 5;
        hex(k, tx, tz, -1.2, t.high, t.r, 0.88, a, col, WINDOWS);
        k.folk = 0;
        for (let i = 0; i < 6; i++) {
          const [px, pz] = spot2(t.turn + i * 60, t.r * 0.96);
          column(k, tx + px, tz + pz, -1.2, t.high * mix(0.5, 0.96, dice(i * 7 + t.turn)), t.r * 0.32, shade(col, 0.82 + dice(i + t.turn) * 0.3), { turn: a, tilt: 0.25 });
        }
        k.lathe("stone", tx, t.high - 1.4, tz, [[t.r * 0.86, 0], [t.r * 1.32, 1.2], [t.r * 1.32, 1.8], [0, 1.8]], 6, shade(col, 1.15), BARE, a);
        crown(k, tx, t.high + 0.4, tz, t.r * 1.22, a, col, 0.8, 0.24);
        k.folk = 5;
        hex(k, tx, tz, t.high + 0.38, t.high + 3.6, t.r * 0.72, 0.92, a, shade(col, 1.1), TALL);
        k.folk = 0;
        k.lathe("stone", tx, t.high + 3.4, tz, [[t.r * 0.68, 0], [t.r * 0.95, 0.4], [0, 0.6]], 6, shade(col, 1.2), BARE, a);
        cloven(k, tx, t.high + 3.8, tz, t.r * 0.95, 9 + t.r * 2.4, a + 0.7, shade(BASALT[1], 1.05), dice(t.turn * 3) > 0.5 ? "#ffb898" : "#a8e4ff", dice(t.turn * 3) > 0.5 ? "#ffd0a0" : "#c8f0ff");
        // Long banners, violet and bone.
        const [bx, bz] = spot2(t.turn, t.r * 0.9);
        k.at(tx + bx, t.high - 2, tz + bz, a, () => {
          k.beam("gold", [-0.9, 0, 0.3], [0.9, 0, 0.3], 0.07, COPPER, 5);
          loft(k, "plain", [[-0.5, -9, 0.32], [0.5, -9, 0.32], [0.5, -9, 0.26], [-0.5, -9, 0.26]], [[-0.7, 0, 0.36], [0.7, 0, 0.36], [0.7, 0, 0.28], [-0.7, 0, 0.28]], "#6a50b8");
          k.box("plain", 0, -5.6, 0.38, 0.34, 2.4, 0.03, BONE);
          for (const s of [-1, 1]) k.box("plain", s * 0.3, -4.6, 0.38, 0.16, 1.1, 0.03, BONE);
        });
      }),
    );
}
/** A statue of one of the four peoples on a plinth: the body as it walks the streets, in pale stone, four times its size. */
const statue = (k: Kit, x: number, z: number, yaw: number, look: Look, tall: number) => {
  k.box("stone", x, -0.6, z, 1.5, tall + 0.6, 1.5, shade(BASALT[3], 1.25), BARE);
  k.box("stone", x, tall, z, 1.7, 0.18, 1.7, PALE);
  const pos = statueOf(look);
  k.at(x, tall + 0.18, z, yaw, () => {
    for (let i = 0; i + 8 < pos.length; i += 9)
      k.tri("stone", [[pos[i], pos[i + 1], pos[i + 2]], [pos[i + 3], pos[i + 4], pos[i + 5]], [pos[i + 6], pos[i + 7], pos[i + 8]]], shade(PALE, 0.95 + (i % 7) * 0.012));
  }, 4);
};
/** The way in: broad steps, and an opening as high as six people, with light behind it. */
function portal(k: Kit) {
  const z = STEPS[0].r * 0.866;
  for (let i = 0; i < 6; i++) k.box("stone", 0, 0.1 + i * 0.12, z + 3.4 - i * 0.5, 7.6 - i * 0.5, 0.26, 1.4, shade("#9aa0ac", 1 - i * 0.02));
  const arch = (w: number, h: number, zz: number): V3[] => [[-w / 2, 0.6, zz], [w / 2, 0.6, zz], [w / 2, h * 0.62, zz], [w * 0.22, h * 0.94, zz], [0, h, zz], [-w * 0.22, h * 0.94, zz], [-w / 2, h * 0.62, zz]];
  k.lid("glow", arch(3.2, 8, z + 0.12), "#c88a4a");
  k.lid("stone", arch(4.9, 10, z + 0.02), shade(BASALT[0], 0.9));
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) column(k, s * (2 + i * 0.66), z + 0.5 - i * 0.2, 0, 8.6 + (i === 1 ? 3 : i * 1.2), 0.42, shade(BASALT[3], 1.2 + i * 0.1), { tilt: 0.16 });
    // The leaves are bronze and stand open.
    k.at(s * 1.62, 0.62, z + 0.5, s * -1.25, () => {
      k.box("gold", -s * 0.8, 0, 0, 1.6, 5.4, 0.16, "#7a5a3a");
      for (let i = 0; i < 4; i++) k.box("gold", -s * 0.8, 0.5 + i * 1.25, 0.1, 1.2, 0.9, 0.06, "#a07a48");
    });
    shard(k, [s * 4.1, 0.6, z + 3.2], [0, 1, 0], 2.8, 0.42, "#ffc48a", "glow");
    column(k, s * 4.1, z + 3.2, -0.6, 0.75, 0.75, BASALT[2]);
  }
  // The four who built the city keep the way to the door, each on a plinth, and lamps between them.
  const four: [number, number, Look][] = [
    [-6.6, z + 2.2, { folk: "dwarf", dress: "guard", load: "hammer", tone: 0 }],
    [-3.9, z + 3.4, { folk: "human", dress: "royal", load: "halberd", tone: 1 }],
    // The right-hand pair stands further out: the spring falls by the door on that side.
    [7.6, z + 1.6, { folk: "elf", dress: "robe", load: "cane", tone: 0 }],
    [10, z + 0.2, { folk: "gnome", dress: "coat", load: "tools", tone: 1 }],
  ];
  for (const [x, zz, look] of four) statue(k, x, zz, x < 0 ? 0.25 : -0.25, look, look.folk === "gnome" ? 2.4 : 1.6);
  for (const s of [-1, 1]) {
    const lx = s < 0 ? -5.25 : 8.8;
    k.beam("metal", [lx, 0, z + 2.9], [lx, 3.4, z + 2.9], 0.09, IRON, 6);
    k.lathe("glow", lx, 3.2, z + 2.9, [[0.1, 0], [0.32, 0.25], [0.22, 0.7], [0, 0.78]], 6, "#ffc27a");
  }
  // Seven horns of ice over it: one for each who has worn the crown.
  for (let i = -3; i <= 3; i++) shard(k, [i * 0.62, 9 + (3 - Math.abs(i)) * 0.35, z + 0.5], [i * 0.16, 1, 0.12], 3.4 - Math.abs(i) * 0.6, 0.24, "#c4efff");
}

/** What each spire holds up, and how high: the lens turns on a ring of its own, so it can look at any road. */
export const LENS = { frostspire: 46, emberspire: 43 } as const;
export function spires(k: Kit) {
  for (const id of ["frostspire", "emberspire"] as const) {
    const s = SPOT[id];
    const cold = id === "frostspire";
    const y = LENS[id];
    const [ice, gleam] = cold ? ["#8fdcff", "#c8f4ff"] : ["#ff9fae", ROSE];
    k.own(id, [s.x, s.y, s.z], () =>
      k.at(s.x, s.y, s.z, s.face, () => {
        k.seed = s.a * 9;
        k.lathe("stone", 0, -2, 0, [[4.1, 0], [4.1, 2.5], [0, 2.5]], 6, "#7b8290");
        // Six columns that wind once round a hollow stem as they go up.
        k.folk = 5;
        k.lathe("stone", 0, 0, 0, [[0, 0.3], [SPIRE_R * 0.84, 0.3]], 6, STONE);
        k.lathe("stone", 0, 0, 0, [[SPIRE_R * 0.84, 0.3], [SPIRE_R * 0.62, y - 4], [0, y - 4]], 6, shade(BASALT[2], 1.05), WINDOWS);
        k.folk = 0;
        for (let i = 0; i < 6; i++) {
          const pts = Array.from({ length: 15 }, (_, j): V3 => {
            const t = j / 14;
            const [px, pz] = spot2(i * 60 + t * 150 * (cold ? 1 : -1), mix(SPIRE_R * 1.02, SPIRE_R * 0.7, t) + (t > 0.86 ? (t - 0.86) * 9 : 0));
            return [px, mix(-0.6, y - 2.2, t), pz];
          });
          k.tube("stone", pts, pts.map((_, j) => mix(0.62, 0.3, j / 14)), shade(BASALT[i % 3], 1.05), 6);
          for (let j = 2; j < 14; j += 3) shard(k, pts[j], [pts[j][0], 0.6, pts[j][2]], 1.3, 0.2, ice);
        }
        // The head: a ring of stone to walk on, with a rail.
        k.lathe("stone", 0, y - 3.4, 0, [[1.5, 0], [3.5, 1.3], [3.5, 1.7], [0, 1.7]], 12, shade(BASALT[4], 1.1));
        k.hoop("gold", 0, y - 1.1, 0, 3.4, 0.06, COPPER, false, 24);
        for (let i = 0; i < 12; i++) {
          const [px, pz] = spot2(i * 30, 3.4);
          k.beam("gold", [px, y - 1.8, pz], [px, y - 1.1, pz], 0.045, COPPER, 4);
        }
        // Three horns lean in over it and carry the last crystal.
        for (let i = 0; i < 3; i++) {
          const a = i * 120 + 60;
          const [px, pz] = spot2(a, 2.9);
          const [qx, qz] = spot2(a, 3.9);
          const [tx, tz] = spot2(a, 0.4);
          k.tube("stone", [[px, y - 2.2, pz], [qx, y + 3.4, qz], [qx * 0.72, y + 8, qz * 0.72], [tx, y + 11.6, tz]], [0.5, 0.42, 0.3, 0.12], BASALT[1], 6);
        }
        shard(k, [0, y + 11, 0], [0, 1, 0], SPOT[id].tall - y - 11, 0.62, ice);
        shard(k, [0, y + 11.2, 0], [0, -1, 0], 3.2, 0.4, gleam, "glow");
        // Its foot: steps and a door of its own.
        k.box("stone", 0, 0, SPIRE_R * 0.8, 2.2, 3.1, 0.9, BASALT[2]);
        k.box("glow", 0, 0.5, SPIRE_R * 0.8 + 0.47, 0.8, 1.7, 0.04, gleam);
        k.box("metal", 0, 2.24, SPIRE_R * 0.8 + 0.5, 1.4, 0.24, 0.24, IRON);
      }),
    );
  }
}
