/** What is built on the stone: houses of four peoples, their tall ones, dwellings in the cliffs, lamps, shafts and bridges. */
import { choose, dice, RAD, reach, type P3 } from "./base";
import { CAPS, crag, home, MOSS, ROCK, sprout } from "./homes";
import { mannerOf } from "./crests";
import { hills } from "./hills";
import { ARCADE, BARE, type Kit, type V3 } from "./kit";
import {
  along,
  AVENUES,
  BRIDGES,
  CLIFFS,
  floorsOf,
  footOf,
  houseOn,
  landmarkFloors,
  LANDMARKS,
  LANES,
  LEDGE,
  LOTS,
  PILLARS,
  RINGS,
  rowsIn,
  STREET,
  type Bridge,
  type Cliff,
  type Landmark,
  type Lot,
} from "./plan";
import { LAMPS, shade } from "./rock";
import { at, depth, from, GANTRY, ground, SPOTS, type Folk } from "./stone";
import { BRASS, IRON, RUST, truss, VERDIGRIS } from "./works";

export const NTH: Record<Folk, number> = {
  goblin: 1,
  gnome: 2,
  troll: 3,
  orc: 4,
};
/** What each people builds with. */
export const STYLE: Record<
  Folk,
  {
    walls: string[];
    roofs: string[];
    trim: string;
    lamp: string;
    cloth: string[];
    door: number;
  }
> = {
  goblin: {
    walls: ["#a97b4b", "#b88d52", "#8f6a48", "#a3623c", "#8b8450", "#b5764a"],
    roofs: ["#8a4630", "#66754e", "#96603a", "#566a6e", "#a8743c"],
    ...{ trim: "#c98b3a", lamp: "#c8f05a", door: 0.92 },
    cloth: ["#d9508c", "#7ac943", "#f0a93a", "#39b8a8", "#c84a3a"],
  },
  gnome: {
    walls: ["#96543f", "#a5634a", "#7c5f70", "#8a4f50", "#b0805c"],
    roofs: ["#4f9a8a", "#3f8780", "#62b09c", "#3d7a86", "#c4713e"],
    ...{ trim: BRASS, lamp: "#ffd58a", door: 0.98 },
    cloth: ["#e8c65a", "#4fa8c9", "#e07a4a", "#9a7ad0"],
  },
  troll: {
    walls: ["#9a958e", "#87837f", "#a59d90", "#797b80", "#8d9180"],
    roofs: ["#68645f", "#747a62", "#5c5d62", "#7f705f"],
    ...{ trim: "#b8a888", lamp: "#8fd8ff", door: 1.75 },
    cloth: ["#6a8a9a", "#a08a5a", "#7a6a8a"],
  },
  orc: {
    walls: ["#74463e", "#84504a", "#5f4a52", "#8a5644", "#6a3f42"],
    roofs: ["#454852", "#5a3c42", "#3c4650", "#64484a"],
    ...{ trim: "#d9c9a2", lamp: "#ff8a4a", door: 1.35 },
    cloth: ["#c8342e", "#d9862e", "#8a2a3a", "#3a4a6a"],
  },
};

/** A solid between two flat outlines with as many corners, both seen from above against the clock. */
export const loft = (
  k: Kit,
  stuff: "stone" | "metal" | "plain",
  lo: V3[],
  hi: V3[],
  col: string,
) => {
  const n = lo.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    k.quad(stuff, [lo[i], lo[j], hi[j], hi[i]], col);
  }
  k.lid(stuff, hi, col);
  k.lid(stuff, [...lo].reverse(), shade(col, 0.8));
};
/** Four corners at a height, from the front left on, against the clock. */
export const plate = (w: number, d: number, y: number, x = 0, z = 0): V3[] => [
  [x - w / 2, y, z + d / 2],
  [x + w / 2, y, z + d / 2],
  [x + w / 2, y, z - d / 2],
  [x - w / 2, y, z - d / 2],
];
/** A round roof like half a barrel, its axis along x or z. */
export const barrel = (
  k: Kit,
  y: number,
  w: number,
  h: number,
  d: number,
  col: string,
  lengthwise: boolean,
  ribs = "",
) => {
  const N = 8;
  const [span, long] = lengthwise ? [w, d] : [d, w];
  const P = (i: number, s: number): V3 => {
    const a = (i / N) * Math.PI;
    const [u, v] = [-Math.cos(a) * span * 0.5, y + Math.sin(a) ** 0.8 * h];
    return lengthwise ? [u, v, (s * long) / 2] : [(s * long) / 2, v, -u];
  };
  for (let i = 0; i < N; i++)
    k.quad(
      "metal",
      [P(i, 1), P(i + 1, 1), P(i + 1, -1), P(i, -1)].reverse() as [
        V3,
        V3,
        V3,
        V3,
      ],
      i % 2 ? col : shade(col, 1.08),
    );
  k.lid(
    "metal",
    Array.from({ length: N + 1 }, (_, i) => P(N - i, 1)),
    shade(col, 0.85),
  );
  k.lid(
    "metal",
    Array.from({ length: N + 1 }, (_, i) => P(i, -1)),
    shade(col, 0.85),
  );
  k.quad("metal", [P(0, 1), P(0, -1), P(N, -1), P(N, 1)], col);
  if (ribs)
    for (const s of [-0.92, 0, 0.92])
      k.tube(
        "gold",
        Array.from({ length: N + 1 }, (_, i) => {
          const p = P(i, s);
          return [p[0], p[1] + 0.04, p[2]] as V3;
        }),
        0.07,
        ribs,
        5,
      );
};
/** A round window with a rim. */
export const port = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  r: number,
  rim: string,
  light = "#ffc36a",
) => {
  k.tube(
    "gold",
    [
      [x, y, z - 0.12],
      [x, y, z + 0.07],
    ],
    r * 1.2,
    rim,
    14,
  );
  k.pane("glow", x, y, z + 0.09, r, light, 14);
  k.beam("gold", [x - r, y, z + 0.1], [x + r, y, z + 0.1], 0.03, rim, 3);
  k.beam("gold", [x, y - r, z + 0.1], [x, y + r, z + 0.1], 0.03, rim, 3);
};
/** A door on the front, as tall as those who go through it. */
export const door = (
  k: Kit,
  x: number,
  z: number,
  folk: Folk,
  y = 0.3,
  size = 1,
) => {
  const S = STYLE[folk];
  const h = S.door * size;
  const w = h * { goblin: 0.62, gnome: 0.6, troll: 0.72, orc: 0.64 }[folk];
  k.box("plain", x, y, z + 0.03, w + 0.16, h + 0.1, 0.12, shade(S.trim, 0.75));
  k.box(
    "plain",
    x,
    y,
    z + 0.07,
    w,
    h,
    0.12,
    { goblin: "#5a7a3a", gnome: "#2f6f78", troll: "#4f463e", orc: "#3a2a2c" }[
      folk
    ],
  );
  k.ball("gold", x + w * 0.3, y + h * 0.45, z + 0.15, 0.045, BRASS, 5);
  k.ball("glow", x + w * 0.5 + 0.2, y + h * 0.95, z + 0.14, 0.085, S.lamp, 6);
};
/** Where smoke comes out: filled while the city is drawn. */
export const SMOKE: {
  of: string;
  at: V3;
  size: number;
  alpha: number;
  hot?: string;
}[] = [];

const funnel = (k: Kit, y: number, w: number) => {
  // The mouth lava comes down into: on legs, wide above, with fire in it.
  const r = Math.min(0.8, w * 0.3);
  k.lathe(
    "metal",
    0,
    y,
    0,
    [
      [r * 0.5, 0],
      [r * 0.5, 0.55],
      [r * 1.25, 1.35],
      [r * 1.25, 1.5],
      [r * 0.9, 1.5],
      [r * 0.3, 0.9],
      [0, 0.9],
    ],
    10,
    RUST,
  );
  k.lathe(
    "glow",
    0,
    y + 1.22,
    0,
    [
      [r * 0.98, 0],
      [0, 0.02],
    ],
    10,
    "#ff7a22",
  );
  for (const a of [0.8, 2.4, 3.9, 5.5])
    k.beam(
      "metal",
      [Math.cos(a) * r * 1.4, y - 0.1, Math.sin(a) * r * 1.4],
      [Math.cos(a) * r * 1.1, y + 1.3, Math.sin(a) * r * 1.1],
      0.07,
      IRON,
      4,
    );
};
/** Where travellers sleep, and one house in five along the edge: cut stone, as they have it at home. */
/** Rooms of one height from the ground up. */
const even = (high: number, n: number): [number, number][] =>
  Array.from({ length: n }, (_, i) => [
    0.3 + ((high - 0.3) * i) / n,
    (high - 0.3) / n,
  ]);
export function house(k: Kit, l: Lot) {
  const H = houseOn(l);
  const { y, high, shop } = H;
  k.seed = l.seed;
  k.at(l.x, y, l.z, l.face, () => {
    const top = home(k, {
      ...{ manner: mannerOf(l), w: l.w, d: l.d, floors: floorsOf(H) },
      ...{ shop, tap: !!l.tap, low: l.low, seed: l.seed },
    });
    if (l.tap) {
      funnel(k, top.y, Math.min(top.w, top.d));
      k.lathe(
        "metal",
        -top.w * 0.3,
        top.y,
        -top.d * 0.3,
        [
          [0.3, 0],
          [0.22, 2.1],
          [0.34, 2.2],
          [0, 2.3],
        ],
        7,
        "#5d5560",
      );
    }
  });
  if (l.tap || dice(l.seed * 3.7 + 19) > 0.88)
    SMOKE.push({
      of: "",
      at: [l.x, y + high + 2.4, l.z],
      size: l.tap ? 1.5 : 1.1,
      alpha: 0.34,
    });
}
/** The tall ones: a needle of rock, a bundle of columns, a pile of drums, a mushroom nobody dares to cut. */
export function landmark(k: Kit, l: Landmark) {
  const { r, high: h } = l;
  const y = footOf(l);
  k.seed = l.seed + 500;
  k.at(l.x, y, l.z, l.face, () => {
    home(k, {
      ...{ manner: l.folk, w: r * 2.5, d: r * 2.4 },
      floors: even(h * 0.82, landmarkFloors(l)),
      ...{ shop: false, tap: false, tower: true, seed: l.seed + 500 },
    });
    for (let i = 0; i < 9; i++) {
      const a = 0.7 + (i / 8) * 4.9;
      const q = dice(l.seed + i * 3.3);
      crag(k, Math.sin(a) * r * 1.12, -1.4, Math.cos(a) * r * 1.12, r * (0.24 + q * 0.16), 2 + q * h * 0.3, choose(ROCK, i + l.seed), l.seed + i, [-Math.sin(a) * 0.5, -Math.cos(a) * 0.5]); // prettier-ignore
    }
  });
  SMOKE.push({
    of: "",
    at: [l.x, y + h * 1.1, l.z],
    size: 1.8,
    alpha: l.folk === "orc" || l.folk === "goblin" ? 0.3 : 0,
  });
}
/** Dwellings where a bridge ends: the cliff itself, with a front broken into it. */
export function cliff(k: Kit, c: Cliff) {
  k.seed = c.seed + 900;
  k.at(c.x, c.y, c.z, c.face, () =>
    home(k, {
      manner: dice(c.seed * 1.3) < 0.3 ? "guest" : c.folk,
      ...{ w: c.w, d: c.d, floors: even(c.high, rowsIn(c.high - 0.3)) },
      ...{ shop: false, tap: false, cliff: true, seed: c.seed + 900 },
    }),
  );
}
export const LANDINGS: V3[] = [];
/** A bridge of its kind, the shelf or the tunnel it goes to, and its lamps. */
export function bridge(k: Kit, b: Bridge, rock: Kit) {
  const n = Math.max(8, Math.round(b.long / 2.1));
  const P = (i: number, side = 0, up = 0): V3 => {
    const p = along(b, i / n, side);
    return [p[0], p[1] + up, p[2]];
  };
  const h = b.wide / 2;
  const deck = (col: string, tone: string, gap = 0) => {
    for (let i = 0; i < n; i++) {
      const [a0, a1] = [i, i + 1 - gap];
      const Q = (t: number, s: number, up: number) => {
        const p = along(b, t / n, s);
        return [p[0], p[1] + up, p[2]] as V3;
      };
      loft(
        k,
        "plain",
        [
          Q(a0, -h, -0.16),
          Q(a0, h, -0.16),
          Q(a1, h, -0.16),
          Q(a1, -h, -0.16),
        ].reverse(),
        [Q(a0, -h, 0), Q(a0, h, 0), Q(a1, h, 0), Q(a1, -h, 0)].reverse(),
        i % 3 ? col : tone,
      );
    }
  };
  const rails = (
    r: number,
    col: string,
    up: number,
    posts: number,
    stuff: "plain" | "metal",
  ) => {
    for (const s of [-h, h]) {
      k.tube(
        stuff,
        Array.from({ length: n + 1 }, (_, i) =>
          P(
            i,
            s,
            up + (b.span === "rope" ? 0.18 * Math.sin((i / n) * Math.PI) : 0),
          ),
        ),
        r,
        col,
        4,
      );
      for (let i = 0; i <= n; i += posts)
        k.beam(stuff, P(i, s, 0), P(i, s, up), r * 0.8, col, 4);
    }
  };
  if (b.span === "rope" || b.span === "plank") {
    // The ribs of something large, side by side. Nobody has wood to walk on.
    deck("#b9ad95", "#958a78", 0.16);
    rails(0.07, "#8f8474", 1, 1, "plain");
  } else if (b.span === "chain") {
    deck("#6f6468", "#574c52");
    for (const s of [-h, h])
      for (const up of [0.55, 1.3])
        for (let i = 0; i < n * 2; i++) {
          const [p, q] = [along(b, i / n / 2, s), along(b, (i + 1) / n / 2, s)];
          k.beam(
            "metal",
            [p[0], p[1] + up, p[2]],
            [q[0], q[1] + up, q[2]],
            i % 2 ? 0.13 : 0.08,
            i % 2 ? "#8a7a78" : "#6a5d5a",
            4,
          );
        }
  } else if (b.span === "truss" || b.span === "rail") {
    deck("#75614f", "#5f5048");
    truss(
      k,
      [...b.a],
      [...b.b],
      b.wide + 0.2,
      b.span === "truss" ? 2.1 : 1.1,
      b.span === "truss" ? RUST : IRON,
      3,
      0.11,
    );
    if (b.span === "rail")
      for (const s of [-0.5, 0.5])
        k.tube(
          "metal",
          Array.from({ length: n + 1 }, (_, i) => P(i, s, 0.1)),
          0.06,
          "#c79a62",
          4,
        );
  } else if (b.span === "arch") {
    // Stone, thick at both ends, thin in the middle.
    for (let i = 0; i < n; i++) {
      const D = (t: number) => 0.7 + 5.2 * Math.abs(t / n - 0.5) ** 1.7 * 2.4;
      const lo: V3[] = [
        P(i, -h, -D(i)),
        P(i, h, -D(i)),
        P(i + 1, h, -D(i + 1)),
        P(i + 1, -h, -D(i + 1)),
      ].reverse() as V3[];
      loft(
        k,
        "plain",
        lo,
        [P(i, -h), P(i, h), P(i + 1, h), P(i + 1, -h)].reverse(),
        shade("#7d7872", 0.85 + dice(i + b.n) * 0.3),
      );
      for (const s of [-h + 0.12, h - 0.12])
        if (i % 2) k.box("plain", ...P(i, s), 0.34, 0.62, 0.34, "#8f8a82");
    }
    rails(0.09, "#8f8a82", 0.72, 99, "plain");
  } else {
    // One walks along the top of a great pipe that brings air in from outside.
    k.tube(
      "metal",
      Array.from({ length: n + 1 }, (_, i) => P(i, 0, -1.25)),
      1.15,
      VERDIGRIS,
      12,
    );
    for (let i = 1; i < n; i += 4) {
      const [p, q] = [P(i, 0, -1.25), P(i + 0.3, 0, -1.25)];
      k.tube("gold", [p, q], 1.3, BRASS, 12);
    }
    deck("#6a7f78", "#587068");
    rails(0.06, BRASS, 0.95, 2, "metal");
  }
  // Heads at both ends, in the way of whoever holds that side.
  const a = Math.atan2(b.b[0] - b.a[0], b.b[2] - b.a[2]);
  k.at(...b.a, a, () => {
    for (const s of [-1, 1]) {
      k.box("metal", s * (h + 0.45), -1.6, 0.2, 0.7, 4.2, 0.7, IRON, BARE, 0.8);
      k.ball("glow", s * (h + 0.45), 2.95, 0.2, 0.3, "#ffb15a", 8);
    }
    if (b.wide > 2) {
      k.box("metal", 0, 2.5, 0.2, b.wide + 1.4, 0.32, 0.4, RUST);
      k.at(0, 2.7, 0.2, 0, () => k.gear("gold", 0.6, 0.08, 10, BRASS, 4));
    }
  });
  for (let i = 3; i < n - 1; i += 5)
    for (const s of i % 2 ? [-h] : [h])
      k.ball("glow", ...P(i, s, 1.25), 0.17, "#ffc36a", 6);
  // The mountain's end.
  const wa = Math.atan2(b.b[0], b.b[2]);
  k.at(...b.b, wa, () => {
    const w = b.end === "ledge" ? 8.4 : 7.6;
    // A crag that grew out of the wall: flat where one stands, and broken off all round and below.
    // From outside one sees its back as well, where the wall before the eye is cut away.
    const N = 15;
    const [z0, z1] = [-1, LEDGE + 1.4];
    const ring = (y: number, f: number, slip: number, rough: number): V3[] =>
      Array.from({ length: N }, (_, i): V3 => {
        const t = (i / N) * Math.PI * 2;
        const r = f * (1 - rough + dice(b.n * 7 + i * 3 + y) * rough * 2);
        // Wider at the shoulders than a circle, for the houses stand there.
        const [c, s_] = [Math.cos(t), Math.sin(t)];
        const e =
          1 / Math.max(0.84, Math.abs(c) ** 4 + Math.abs(s_) ** 4) ** 0.25;
        return [
          c * w * r * e,
          y + (dice(b.n * 3 + i * 5 + y) - 0.5) * rough * 5,
          (z0 + z1) / 2 + slip - ((s_ * (z1 - z0)) / 2) * r * e,
        ];
      });
    const crag = [
      ring(-10.5, 0.1, 2.4, 0.1),
      ring(-6.4, 0.42, 1.5, 0.14),
      ring(-3.2, 0.78, 0.6, 0.1),
      ring(-1.3, 1.02, 0, 0.05),
      ring(-0.05, 1.03, 0, 0),
    ];
    for (let i = 0; i < 4; i++)
      loft(
        k,
        "plain",
        crag[i],
        crag[i + 1],
        ["#33282a", "#3d2f2e", "#493734", "#5a4640"][i],
      );
    // Its root goes into the wall, and is cut away with it.
    rock.at(...b.b, wa, () =>
      rock.box("plain", 0, -5, LEDGE + 3.8, w * 2, 4.95, 6, "#54434a"),
    );
    // The mouth: a dark round with an arch, props and a lamp.
    const z = LEDGE + 0.2;
    rock.at(...b.b, wa, () =>
      rock.at(0, 0, z, Math.PI, () => {
        const R = 1.9;
        const arch = (r: number, zz: number): V3[] => [
          [r, -0.05, zz],
          ...Array.from({ length: 9 }, (_, i): V3 => {
            const t = (i / 8) * Math.PI;
            return [Math.cos(t) * r, 1.7 + Math.sin(t) * r, zz];
          }),
          [-r, -0.05, zz],
        ];
        rock.box("plain", 0, -0.05, -2.6, 7.4, 5.4, 4.6, "#4d4960", BARE, 0.8);
        rock.lid("glow", arch(R, -0.12), "#1a0f12");
        rock.lid(
          "glow",
          arch(R * 0.62, -0.1).map(([x, y, q]): V3 => [x, y * 0.72, q]),
          "#6a3414",
        );
        const ring = arch(R + 0.16, -0.05);
        rock.tube("metal", ring, 0.24, b.n % 2 ? RUST : "#8f8a82", 6);
        for (const s of [-1, 1])
          rock.ball("glow", s * (R + 0.35), 2.3, 0.1, 0.2, "#ffb15a", 7);
      }),
    );
  });
  LANDINGS.push([...b.b]);
}
/** Lamps on posts, and the shafts over the avenues with their hangers. */
export function furniture(k: Kit) {
  for (const [i, [x, y, z]] of LAMPS.entries()) {
    const tone = i % 7 ? "#ffb45e" : "#8fe8e0";
    k.beam("metal", [x, y - 0.2, z], [x, y + 1.35, z], 0.045, "#5a4f4c", 4);
    k.ball("glow", x, y + 1.45, z, 0.13, tone, 5);
  }
  // Where no house fits, the stone does as it likes: crags, boulders and mushrooms. Never in anybody's way.
  const hills = ridges(k);
  let [crags, heaps] = [0, 0];
  for (let i = 0; i < 6000; i++) {
    const [turn, u] = [dice(i * 2.7) * 360, 0.03 + dice(i * 4.9) * 0.94];
    const [x, z] = at(turn, u);
    const spare = Math.min(
      ...[clear(x, z), offWays(x, z), offCarriers(x, z)],
      ...hills.map(([a, b]) => Math.hypot(a - x, b - z) - 0.9),
    );
    if (spare < 0.45) continue;
    const y = ground(x, z);
    const q = dice(i * 8.3);
    const col = choose(ROCK, i * 0.7);
    if (spare > 0.8 && crags < 420) {
      crags++;
      k.at(x, y, z, q * 6, () => {
        const r = Math.min(spare, 2.6) * 0.8;
        crag(k, 0, -0.8, 0, r, r * (1.4 + q * 1.7) + 0.8, col, i, [q - 0.5, 0.3]); // prettier-ignore
        crag(k, r * 0.55, -0.6, r * 0.3, r * 0.5, r * (0.8 + q) + 0.6, shade(col, 0.86), i + 3); // prettier-ignore
        if (q > 0.62)
          sprout(k, -r * 0.6, 0, r * 0.45, 0.7 + q, choose(CAPS, i), q);
      });
    } else if (heaps < 300) {
      heaps++;
      k.at(x, y - 0.06, z, q * 6, () => {
        if (q < 0.4)
          // Ore that somebody will come back for.
          for (let j = 0; j < 5; j++)
            crag(k, (dice(i + j) - 0.5) * 0.6, 0, (dice(i * 3 + j) - 0.5) * 0.5, 0.2, 0.2 + dice(j + i) * 0.22, choose(["#8a6a5a", "#5f6a80", "#a8743c", "#6a5a6e", "#7f8f8a"], i), i + j); // prettier-ignore
        else if (q < 0.7)
          // Pots of clay and a drum.
          for (const [a, b] of [
            [0, 0],
            [0.4, 0.14],
          ])
            k.lathe("plain", a, 0, b, [[0.16, 0], [0.24, 0.24], [0.13, 0.5], [0.17, 0.56], [0, 0.56]], 8, choose(["#8a5a48", "#6a6470", "#93735a"], i + a)); // prettier-ignore
        else sprout(k, 0, 0, 0, 0.5 + q * 0.7, choose(CAPS, i * 1.3), q);
      });
    }
    if (crags >= 420 && heaps >= 300) break;
  }
}
/** Between two houses the hill goes on: what looks like two homes from the street is one rock with two doors. */
function ridges(k: Kit) {
  const done: [number, number][] = [];
  for (let i = 0; i < 16000; i++) {
    const [x, z] = at(dice(i * 1.9 + 7) * 360, 0.03 + dice(i * 6.1) * 0.94);
    const near = LOTS.filter((l) => Math.abs(l.x - x) + Math.abs(l.z - z) < 12)
      .map((l) => ({ l, by: reach(l, x, z) }))
      .sort((a, b) => a.by - b.by)
      .slice(0, 2);
    if (near.length < 2 || near[1].by > 1.5) continue;
    // Not where somebody goes in, or looks out of a shop.
    const before = near.some(({ l }) => Math.sin(l.face) * (x - l.x) + Math.cos(l.face) * (z - l.z) > l.d / 2 - 0.7); // prettier-ignore
    const r = near[1].by + 0.75;
    if (before || Math.min(offWays(x, z), offCarriers(x, z)) < r * 0.9)
      continue;
    if (done.some(([a, b]) => Math.hypot(a - x, b - z) < 1.3)) continue;
    done.push([x, z]);
    const low = Math.min(...near.map(({ l }) => houseOn(l).high));
    const rock = near.some(({ l }) => ["troll", "orc"].includes(mannerOf(l)));
    const h = low * (rock ? 0.6 + dice(i) * 0.5 : 0.3 + dice(i) * 0.4);
    crag(k, x, ground(x, z) - 1, z, r, h + 1, choose(ROCK, near[0].l.seed * 0.13), i, [0, 0], dice(i * 3) < 0.5 ? choose(MOSS, i) : undefined); // prettier-ignore
  }
  return done;
}
/** How far from the side of any street, lane or yard. */
const offWays = (x: number, z: number) => {
  const p = from(x, z);
  if (p.out < 0.02 || p.out > 0.98) return -1;
  let best = Infinity;
  for (const r of RINGS)
    best = Math.min(best, Math.abs(p.out - r) * depth(p.a) - STREET / 2);
  for (const l of LANES) {
    if (p.out < l.from - 0.02 || p.out > l.to + 0.02) continue;
    const [a, b] = at(l.turn, p.out);
    best = Math.min(best, Math.hypot(a - x, b - z) - l.wide / 2);
  }
  for (const s of SPOTS)
    if (s.room) best = Math.min(best, Math.hypot(s.x - x, s.z - z) - s.room - 1.6); // prettier-ignore
  return best;
};
const offCarriers = (x: number, z: number) =>
  Math.min(
    ...PILLARS.map((p) => Math.hypot(p.x - x, p.z - z) - 1.3),
    ...GANTRY.map((p) => Math.hypot(p[0] - x, p[2] - z) - 4),
  );
/** How far a point is from any wall and any street's middle, for things nobody should walk into. */
const clear = (x: number, z: number) => {
  let best = Infinity;
  for (const l of [...LOTS, ...LANDMARKS]) {
    if (Math.abs(l.x - x) + Math.abs(l.z - z) > 12) continue;
    const [dx, dz] = [x - l.x, z - l.z];
    const r = Math.abs(Math.cos(l.face) * dx - Math.sin(l.face) * dz) - l.w / 2;
    const o = Math.abs(Math.sin(l.face) * dx + Math.cos(l.face) * dz) - l.d / 2;
    best = Math.min(best, Math.hypot(Math.max(0, r), Math.max(0, o)));
  }
  return best;
};
/** Everything that stands still on the stone and at the bridges' ends. */
export function city(k: Kit, rock: Kit) {
  for (const l of LOTS) k.own("", [l.x, footOf(l), l.z], () => house(k, l));
  for (const l of LANDMARKS)
    k.own("", [l.x, footOf(l), l.z], () => landmark(k, l));
  for (const c of CLIFFS) k.own("", [c.x, c.y, c.z], () => cliff(k, c));
  for (const b of BRIDGES) bridge(k, b, rock);
  hills(k);
  furniture(k);
}
export const SHAFTS = AVENUES.map((turn) => {
  const pts: P3[] = [];
  for (let u = 0.045; u <= 0.94; u += 0.02) {
    const [x, z] = at(turn, u);
    if (
      SPOTS.some((s) => s.room && Math.hypot(s.x - x, s.z - z) < s.room + 0.4)
    ) {
      if (pts.length) break;
      continue;
    }
    pts.push([x, ground(x, z) + 5.4, z]);
  }
  return { turn, pts };
});
export { ARCADE, RAD };
