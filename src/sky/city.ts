/** The fabric of the city: the rock, the streets, hundreds of silver houses, the inner wall and the castle. */
import * as THREE from "three";
import { ARCADE, BARE, Kit, SHOP, TALL, WINDOWS, type V3 } from "./kit";
import {
  at,
  AVENUES,
  CASTLE,
  CASTLE_HOMES,
  CASTLE_TOWERS,
  CRAG,
  dice,
  districtAt,
  edge,
  footOf,
  from,
  GATE_TURNS,
  ground,
  courtHigh,
  houseOn,
  nobleHigh,
  KEEP_TOP,
  LANDMARKS,
  LANES,
  LOTS,
  NOBLE_LOTS,
  onLanes,
  railNear,
  RAIL,
  RAMPART,
  reach,
  RINGS,
  rim,
  RIVER,
  riverNear,
  smooth,
  SPOT,
  SPOTS,
  STREET,
  TURRETS,
  WALL,
  towerOnWall,
  WALL_N,
  type Lot,
} from "./plan";

export const GOLD = "#ffc34a";
export const PALE = "#ffd98a";
export const SILVER = "#e2e7f0";
export const STEEL = "#a9b6ca";
const RAD = Math.PI / 180;
export const shade = (c: string, k: number) => {
  const x = new THREE.Color(c);
  x.multiplyScalar(k);
  return `#${x.getHexString()}`;
};
const pick = <T>(list: readonly T[], n: number) =>
  list[Math.floor(dice(n) * list.length) % list.length];

// ── ground ───────────────────────────────────────────────────────────
const SPAN = 264;
/** The streets, painted once on one big picture; the second one is the light of the lamps. */
function pictures(size: number) {
  const make = () => {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d")!;
    g.setTransform(size / SPAN, 0, 0, size / SPAN, size / 2, size / 2);
    return [c, g] as const;
  };
  const [c, g] = make();
  const [lc, lg] = make();
  g.fillStyle = "#8b93a3";
  g.fillRect(-SPAN, -SPAN, SPAN * 2, SPAN * 2);
  const line = (
    pts: readonly (readonly [number, number])[],
    w: number,
    col: string,
    dash: number[] = [],
  ) => {
    g.beginPath();
    pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
    g.lineWidth = w;
    g.strokeStyle = col;
    g.setLineDash(dash);
    g.stroke();
    g.setLineDash([]);
  };
  const arc = (out: number) =>
    Array.from({ length: 361 }, (_, i) => at(i, out));
  // Green to the left, stone elsewhere.
  for (let i = 0; i < 5200; i++) {
    const [x, z] = at(dice(i) * 360, dice(i * 3 + 1) * 1.0);
    const d = districtAt(from(x, z).turn).id;
    g.fillStyle =
      d === "green"
        ? pick(["#5c8a5e", "#6a9a68", "#527d5a", "#7aa676"], i)
        : pick(["#939bab", "#848c9d", "#9aa1b0", "#7f8798"], i);
    g.globalAlpha = d === "green" ? 0.75 : 0.5;
    g.beginPath();
    g.arc(x, z, 0.8 + dice(i * 7) * (d === "green" ? 3 : 1.8), 0, 7);
    g.fill();
  }
  g.globalAlpha = 1;
  for (const out of RINGS) {
    line(arc(out), STREET + 0.7, "#5f6778");
    line(arc(out), STREET, "#cfd3dc");
    line(arc(out), 0.16, "#a5adbd", [0.9, 0.7]);
  }
  line(arc(0.975), 4.6, "#d9d6cf");
  line(arc(0.995), 0.7, "#b9bfca");
  const rails = RAIL.filter((_, i) => i % 6 === 0).map(
    (p) => [p.x, p.z] as [number, number],
  );
  line([...rails, rails[0]], 4.2, "#6a7284");
  line([...rails, rails[0]], 3.4, "#c3c9d6");
  line([...rails, rails[0]], 0.5, "#c9a75a", [0.5, 1.1]);
  for (const l of LANES) {
    const pts = Array.from({ length: 24 }, (_, i) =>
      at(l.turn, l.from + ((l.to - l.from) * i) / 23),
    );
    line(pts, l.wide + 0.6, "#5f6778");
    line(pts, l.wide, l.wide > 3 ? "#dcdde2" : "#c4c9d4");
    if (l.wide > 3) {
      line(pts, 1.1, "#c8b27a");
      line(pts, 0.7, "#e6e2d6");
    }
  }
  line(RIVER, 5, "#737c8f");
  line(RIVER, 3.4, "#2f7f96");
  // Within the wall: lawns, white paths, and rock under the castle.
  const [cx, cz] = CASTLE;
  const disc = (r: number, col: string) => {
    g.fillStyle = col;
    g.beginPath();
    g.arc(cx, cz, r, 0, 7);
    g.fill();
  };
  disc(WALL + 1.6, "#9aa2b2");
  disc(WALL - 1.4, "#d8dbe2");
  disc(WALL - 3.4, "#5f9168");
  for (let i = 0; i < 900; i++) {
    const [a, r] = [dice(i * 3) * 7, 22 + dice(i * 5) * 17];
    g.fillStyle = pick(["#69a06f", "#578a60", "#74ab77"], i);
    g.globalAlpha = 0.6;
    g.beginPath();
    g.arc(
      cx + Math.cos(a) * r,
      cz + Math.sin(a) * r,
      0.5 + dice(i) * 1.6,
      0,
      7,
    );
    g.fill();
  }
  g.globalAlpha = 1;
  g.lineWidth = 2.6;
  g.strokeStyle = "#e4e4e6";
  g.beginPath();
  g.arc(cx, cz, 33, 0, 7);
  g.stroke();
  for (const t of AVENUES) {
    const a = t * RAD;
    line(
      [
        [cx, cz],
        [cx + Math.sin(a) * WALL, cz + Math.cos(a) * WALL],
      ],
      t % 90 ? 1.8 : 4,
      "#e8e7e6",
    );
  }
  disc(CRAG + 1.4, "#7b8494");
  disc(CRAG - 2.4, "#cfd3dc");
  for (const s of SPOTS) {
    if (!s.room) continue;
    const r = s.room + 0.6;
    const soft = s.id === "gardens" || s.id === "tree";
    g.fillStyle = soft ? "#5f9864" : "#d3d6de";
    g.beginPath();
    g.arc(s.x, s.z, r, 0, 7);
    g.fill();
    if (soft) continue;
    for (let k = 1; k < 5; k++) {
      g.lineWidth = 0.13;
      g.strokeStyle = k % 2 ? "#a7aebd" : "#c9a75a";
      g.beginPath();
      g.arc(s.x, s.z, (r * k) / 5, 0, 7);
      g.stroke();
    }
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      line(
        [
          [s.x + Math.cos(a) * r * 0.2, s.z + Math.sin(a) * r * 0.2],
          [s.x + Math.cos(a) * r, s.z + Math.sin(a) * r],
        ],
        0.1,
        "#b2b8c5",
      );
    }
  }
  lg.fillStyle = "#000";
  lg.fillRect(-SPAN, -SPAN, SPAN * 2, SPAN * 2);
  lg.globalCompositeOperation = "lighter";
  const pool = (x: number, z: number, r: number, k: number) => {
    const f = lg.createRadialGradient(x, z, 0, x, z, r);
    f.addColorStop(0, `rgba(255,176,92,${k})`);
    f.addColorStop(1, "rgba(255,150,60,0)");
    lg.fillStyle = f;
    lg.fillRect(x - r, z - r, r * 2, r * 2);
  };
  for (const l of LAMPS) pool(l[0], l[2], 3.4, 0.6);
  for (const s of SPOTS) if (s.room) pool(s.x, s.z, s.room * 1.5, 0.42);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    pool(cx + Math.sin(a) * 33, cz + Math.cos(a) * 33, 5, 0.4);
  }
  return [c, lc].map((x, i) => {
    const t = new THREE.CanvasTexture(x);
    t.flipY = false;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    if (i) t.anisotropy = 2;
    return t;
  });
}
/** Lamps along every street. */
export const LAMPS: V3[] = (() => {
  const out: V3[] = [];
  const put = (x: number, z: number) => {
    if (
      SPOTS.some((s) => s.room && Math.hypot(s.x - x, s.z - z) < s.room - 1) ||
      riverNear(x, z) < 2
    )
      return;
    out.push([x, ground(x, z), z]);
  };
  for (const out_ of RINGS)
    for (let t = 0; t < 360; t += 6.2) {
      const [x, z] = at(t + out_ * 11, out_ + 0.014);
      put(x, z);
    }
  for (const t of AVENUES)
    for (let u = 0.06; u < 0.95; u += 0.085)
      for (const side of [-1, 1]) {
        const [x, z] = at(t, u);
        const a = t * RAD;
        put(x + Math.cos(a) * 2.5 * side, z - Math.sin(a) * 2.5 * side);
      }
  for (let t = 0; t < 360; t += 5) put(...at(t, 0.985));
  return out;
})();

export function land(small: boolean, night: { value: number }) {
  const [A, IN, OUT] = [400, 34, 62];
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const rows = IN + OUT + 1;
  for (let i = 0; i <= A; i++) {
    const a = (i / A) * Math.PI * 2;
    const e = edge(a);
    for (let j = 0; j < rows; j++) {
      const d =
        j <= IN ? (j / IN) * WALL : WALL + ((j - IN) / OUT) * (e - WALL);
      const [x, z] = [CASTLE[0] + Math.sin(a) * d, CASTLE[1] + Math.cos(a) * d];
      pos.push(x, ground(x, z), z);
      uv.push(x / SPAN + 0.5, z / SPAN + 0.5);
      if (i < A && j < rows - 1) {
        const o = i * rows + j;
        idx.push(o, o + 1, o + rows, o + 1, o + rows + 1, o + rows);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const [map, glow] = pictures(small ? 2048 : 4096);
  const m = new THREE.MeshStandardMaterial({
    map,
    emissiveMap: glow,
    emissive: new THREE.Color("#ffffff"),
    roughness: 0.7,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.receiveShadow = true;
  return {
    mesh,
    /** the pictures, which a material doesn't let go of by itself */
    pictures: [map, glow],
    night: () => {
      m.emissiveIntensity = night.value * 1.5;
    },
  };
}

/** The rock itself, broken off below. */
export function rock(k: Kit) {
  const [N, M] = [150, 20];
  const P = (i: number, j: number): V3 => {
    const a = ((i % N) / N) * Math.PI * 2;
    const t = j / M;
    const n = dice((i % N) * 13.1 + j * 71.7);
    const ribs =
      0.12 * Math.sin(a * 9 + t * 5) +
      0.09 * Math.sin(a * 17 + 1 + t * 3) +
      0.05 * Math.sin(a * 31);
    const body = (1 - t) ** 0.62 * (1 - 0.22 * smooth(0, 0.18, t)) + 0.012;
    const r =
      (rim(a) + 0.35) *
      body *
      (1 + (j ? ribs * (0.4 + t) + (n - 0.5) * 0.1 : 0));
    return [
      Math.sin(a) * r,
      j
        ? -t * 104 * (1 + 0.16 * Math.sin(a * 4 + 1) * t) - 1.6 + (n - 0.5) * 3
        : 0.06,
      Math.cos(a) * r - 6 * t,
    ];
  };
  const tones = ["#6f7686", "#5c6476", "#7a7f8b", "#525a6e", "#686f82"];
  for (let i = 0; i < N; i++)
    for (let j = 0; j < M; j++) {
      const [a, b, c, d] = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)];
      const col =
        j === 0
          ? "#b8bfcc"
          : shade(
              tones[(j + Math.floor(dice(i * 3 + j) * 2)) % 5],
              0.85 + dice(i * 7 + j * 3) * 0.3 - (j / M) * 0.2,
            );
      k.tri("plain", [a, d, b], col);
      k.tri("plain", [b, d, c], shade(col, 0.93));
      // Veins of light run through it.
      if (j > 3 && dice(i * 31 + j * 17) > 0.985)
        k.tri(
          "glow",
          [a, d, b].map((p) => [p[0] * 1.004, p[1], p[2] * 1.004] as V3),
          "#3fd8d2",
        );
    }
  // Green hangs over the edge, and roots below it.
  for (let i = 0; i < 1100; i++) {
    const a = dice(i * 1.7) * Math.PI * 2;
    const r = rim(a) + 0.5;
    const long = 1.2 + dice(i * 5) ** 2 * 9;
    const half = 0.18 + dice(i * 3) * 0.3;
    const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
    k.tri(
      "plain",
      [
        [x - Math.cos(a) * half, 0.1, z + Math.sin(a) * half],
        [x + (dice(i * 9) - 0.5) * 0.8, -long, z],
        [x + Math.cos(a) * half, 0.1, z - Math.sin(a) * half],
      ],
      pick(["#4f8f63", "#3f7d58", "#6aa772"], i),
    );
  }
  // A silver rampart with small gold caps goes all the way round.
  for (const { i, x, z, face, long: l } of RAMPART) {
    k.at(x, 0, z, face, () => {
      k.box("stone", 0, -1.8, 0, l + 0.2, 3, 0.8, "#cfd6e2");
      if (i % 2) k.box("stone", 0, 1.2, 0, l * 0.5, 0.5, 0.8, "#dfe5ee");
      if (TURRETS.some((t) => t.i === i)) {
        k.seed = i;
        k.own("", [0, 0, 0], () => {
          k.drum("stone", 0, -3, 0, 1.25, 7.5, 12, "#d9dfe9", TALL);
          k.lathe(
            "gold",
            0,
            4.4,
            0,
            [
              [1.7, 0],
              [0.9, 1.2],
              [0.3, 2.9],
              [0, 4.6],
            ],
            12,
            GOLD,
          );
        });
      }
    });
  }
}

// ── towers and houses ────────────────────────────────────────────────
/** A slim tower with a gallery and a long golden spire. */
export function tower(
  k: Kit,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  spire: number,
  o: {
    sides?: number;
    wall?: string;
    roof?: string;
    flag?: string;
    style?: number;
  } = {},
) {
  const { sides = 14, wall = SILVER, roof = GOLD, style = TALL } = o;
  k.lathe(
    "stone",
    x,
    y,
    z,
    [
      [r * 1.22, 0],
      [r * 1.16, h * 0.05],
      [r, h * 0.09],
      [r * 0.93, h - r * 1.5],
    ],
    sides,
    wall,
    style,
  );
  for (const f of [0.34, 0.66])
    if (h > 9)
      k.hoop("gold", x, y + h * f, z, r * 0.99, r * 0.055, PALE, false, sides);
  // It widens under the gallery.
  k.lathe(
    "stone",
    x,
    y + h - r * 1.5,
    z,
    [
      [r * 0.93, 0],
      [r * 1.28, r * 0.55],
    ],
    sides,
    shade(wall, 0.86),
  );
  k.lathe(
    "stone",
    x,
    y + h - r * 0.95,
    z,
    [
      [r * 1.28, 0],
      [r * 1.28, r * 1.05],
      [r * 1.05, r * 1.05],
    ],
    sides,
    wall,
    h > 7 ? ARCADE : BARE,
  );
  k.hoop("gold", x, y + h + r * 0.1, z, r * 1.33, r * 0.08, GOLD, false, sides);
  const m = roof === GOLD ? "gold" : "metal";
  k.lathe(
    m,
    x,
    y + h + r * 0.1,
    z,
    [
      [r * 1.4, 0],
      [r * 0.92, spire * 0.16],
      [r * 0.52, spire * 0.42],
      [r * 0.2, spire * 0.74],
      [0, spire],
    ],
    sides,
    roof,
  );
  k.ball("gold", x, y + h + spire * 0.98, z, Math.max(0.12, r * 0.14), GOLD, 8);
  if (o.flag)
    k.quad(
      "plain",
      [
        [x, y + h + spire, z],
        [x + r * 1.7, y + h + spire * 0.97, z + 0.3],
        [x + r * 1.5, y + h + spire * 0.9, z],
        [x, y + h + spire * 0.89, z],
      ],
      o.flag,
    );
}
function house(k: Kit, l: Lot) {
  const D = districtAt(l.turn);
  const q = (n: number) => dice(l.seed * 3.7 + n);
  const { y, high, shop, spire, walls } = houseOn(l);
  const wall = shade(D.wall, 0.84 + q(3) * 0.22);
  const roof = q(4) < 0.68 ? shade(D.roof, 0.85 + q(5) * 0.35) : D.odd;
  const { w, d } = l;
  k.seed = l.seed;
  k.at(l.x, y, l.z, l.face, () => {
    k.box("stone", 0, -1.6, 0, w, 1.9, d, shade(wall, 0.72));
    if (shop) {
      k.box(
        "stone",
        0,
        0.3,
        0,
        w * 0.98,
        1.6,
        d * 0.98,
        shade(wall, 0.95),
        SHOP,
      );
      const c = pick(
        ["#d9667a", "#4f8fc9", "#e0a13f", "#5aa88a", "#8d6cc0", "#e8e2d2"],
        l.seed,
      );
      // Its awning is a wedge of cloth: a slope, a front that hangs down, and two sides.
      const A = (x: number): V3[] => [
        [x, 1.42, d / 2 - 0.1],
        [x, 1.42, d / 2 + 0.75],
        [x, 1.54, d / 2 + 0.75],
        [x, 2.09, d / 2 - 0.1],
      ];
      const [L, R] = [A(-w * 0.46), A(w * 0.46)];
      k.lid("plain", L, c);
      k.lid("plain", [...R].reverse(), c);
      for (const i of [0, 1, 2, 3]) {
        const j = (i + 1) % 4;
        k.quad("plain", [L[j], L[i], R[i], R[j]], i === 1 ? shade(c, 0.8) : c);
      }
    }
    const y0 = shop ? 1.9 : 0.3;
    const kind = q(7);
    const [h1, h2] = walls;
    const setback = h2 > 0;
    k.box("stone", 0, y0, 0, w, h1, d, wall, q(10) > 0.7 ? TALL : WINDOWS);
    k.box(
      "stone",
      0,
      y0 + h1 - 0.12,
      0,
      w + 0.3,
      0.26,
      d + 0.3,
      shade(wall, 1.12),
    );
    let [tw, td, ty] = [w, d, y0 + h1 + 0.14];
    if (setback) {
      tw = w * 0.74;
      td = d * 0.74;
      k.box("stone", 0, ty, 0, tw, h2, td, shade(wall, 1.05), WINDOWS);
      if (q(11) > 0.5)
        for (const sx of [-1, 1])
          for (const sz of [-1, 1])
            k.lathe(
              "gold",
              sx * w * 0.43,
              ty,
              sz * d * 0.43,
              [
                [0.18, 0],
                [0.12, 0.5],
                [0, 1.1],
              ],
              6,
              GOLD,
            );
      ty += h2;
    }
    const least = Math.min(tw, td);
    if (kind < 0.42) {
      const rh = least * (0.55 + q(12) * 0.75);
      k.hip("metal", 0, ty, 0, tw + 0.35, rh, td + 0.35, roof);
      k.lathe(
        "gold",
        0,
        ty + rh * 0.94,
        0,
        [
          [0.13, 0],
          [0.07, 0.7],
          [0, 1.5],
        ],
        5,
        GOLD,
      );
      if (q(13) > 0.45)
        k.box(
          "stone",
          tw * 0.28,
          ty,
          -td * 0.2,
          0.42,
          rh * 0.95,
          0.42,
          shade(wall, 0.8),
        );
    } else if (kind < 0.66) {
      const rh = td * (0.5 + q(12) * 0.4);
      k.gable("metal", 0, ty, 0, tw, rh, td, roof, wall);
      k.beam(
        "gold",
        [-tw / 2 - 0.2, ty + rh, 0],
        [tw / 2 + 0.2, ty + rh, 0],
        0.07,
        GOLD,
        4,
      );
      if (q(13) > 0.4)
        k.at(0, ty + rh * 0.12, td * 0.3, 0, () => {
          k.box(
            "stone",
            0,
            0,
            0,
            tw * 0.28,
            rh * 0.45,
            td * 0.3,
            wall,
            WINDOWS,
          );
          k.hip(
            "metal",
            0,
            rh * 0.45,
            0,
            tw * 0.36,
            rh * 0.35,
            td * 0.36,
            roof,
          );
        });
    } else if (kind < 0.8) {
      const r = least * 0.46;
      k.drum("stone", 0, ty, 0, r, 0.9, 16, wall, BARE);
      k.dome(
        D.id === "bath" || q(14) > 0.5 ? "metal" : "gold",
        0,
        ty + 0.9,
        0,
        r * 1.04,
        r * 1.12,
        D.id === "bath" || q(14) > 0.5 ? roof : GOLD,
        16,
        0.1,
      );
      k.lathe(
        "gold",
        0,
        ty + 0.85 + r * 1.12,
        0,
        [
          [0.16, 0],
          [0.08, 0.7],
          [0, 1.6],
        ],
        6,
        GOLD,
      );
    } else {
      // A roof to sit on.
      for (const [x, z, a, b] of [
        [0, td / 2, tw, 0.14],
        [0, -td / 2, tw, 0.14],
        [tw / 2, 0, 0.14, td],
        [-tw / 2, 0, 0.14, td],
      ])
        k.box("stone", x, ty, z, a, 0.45, b, shade(wall, 1.1));
      if (q(15) > 0.35)
        for (let i = 0; i < 3; i++)
          k.ball(
            "plain",
            (q(16 + i) - 0.5) * tw * 0.6,
            ty + 0.35,
            (q(20 + i) - 0.5) * td * 0.6,
            0.35 + q(24 + i) * 0.3,
            pick(["#5f9d68", "#74ad72", "#4c8a63"], l.seed + i),
            7,
          );
      else
        k.lathe(
          "plain",
          0,
          ty,
          0,
          [
            [0.06, 0],
            [0.06, 1.3],
            [1.05, 1.3],
            [0, 1.9],
          ],
          8,
          pick(["#d9667a", "#e0a13f", "#5aa8c0"], l.seed),
        );
    }
    if (spire) {
      const r = 0.62 + q(31) * 0.3;
      tower(
        k,
        spire * (w / 2 - r * 0.6),
        0,
        d / 2 - r * 0.7,
        r,
        high * (1.14 + q(33) * 0.3),
        3.2 + q(34) * 3.4,
        { sides: 10, wall: shade(wall, 1.06) },
      );
    } else if (q(35) > 0.7 && (!shop || h1 > 4)) {
      // Or a small bay with a pointed cap, clear of the sign of a shop.
      const bh = h1 * 0.5;
      k.lathe(
        "stone",
        w * 0.24,
        y0 + h1 * 0.34,
        d / 2,
        [
          [0.1, -0.7],
          [0.62, 0],
          [0.62, bh],
        ],
        8,
        wall,
        TALL,
      );
      k.lathe(
        q(36) > 0.5 ? "gold" : "metal",
        w * 0.24,
        y0 + h1 * 0.34 + bh,
        d / 2,
        [
          [0.75, 0],
          [0.3, 0.8],
          [0, 1.7],
        ],
        8,
        q(36) > 0.5 ? GOLD : roof,
      );
    }
  });
}
export function houses(k: Kit) {
  for (const l of LOTS) k.own("", [l.x, 0, l.z], () => house(k, l));
  for (const l of LANDMARKS) {
    const y = footOf(l);
    k.seed = l.seed;
    k.own("", [l.x, y, l.z], () =>
      k.at(l.x, y, l.z, l.face, () => {
        k.box("stone", 0, -1.5, 0, l.w, 4.2, l.d, "#d3dae6", ARCADE);
        tower(k, 0, 2.7, 0, l.r, l.high, l.spire, {
          sides: 16,
          flag: "#4f7fd0",
        });
      }),
    );
  }
}

// ── the inner wall, the noble houses, the castle ─────────────────────
export function wall(k: Kit) {
  const N = WALL_N;
  const [cx, cz] = CASTLE;
  const foot = 8;
  const top = 20.5;
  for (let i = 0; i < N; i++) {
    const t = ((i + 0.5) / N) * 360;
    const near = Math.min(
      ...[0, 90, 180, 270, 360].map((g) => Math.abs(t - g)),
    );
    const a = t * RAD;
    const gate = near < 4;
    k.seed = i;
    k.at(cx + Math.sin(a) * WALL, 0, cz + Math.cos(a) * WALL, a, () => {
      const l = (Math.PI * 2 * WALL) / N + 0.15;
      if (gate) return;
      k.box("stone", 0, foot, 0, l, top - foot, 2.2, "#eef1f7");
      k.box("stone", 0, foot, 0.3, l, 3.4, 2.4, "#c4ccda");
      k.box("stone", 0, top - 0.5, 0, l, 0.6, 3, "#d4dbe7");
      k.box("gold", 0, top - 2, 1.12, l, 0.22, 0.12, GOLD);
      for (const s of [-0.25, 0.25])
        k.box("stone", s * l, top + 0.1, 1.2, l * 0.28, 0.9, 0.45, "#f2f5fa");
      // Arches in the outer face.
      k.quad(
        "stone",
        [
          [-l * 0.36, foot + 4, 1.13],
          [l * 0.36, foot + 4, 1.13],
          [l * 0.36, top - 3, 1.13],
          [-l * 0.36, top - 3, 1.13],
        ],
        "#aab5c8",
        undefined,
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
        TALL,
      );
      if (towerOnWall(i))
        k.own("", [0, 0, 0], () =>
          tower(k, 0, foot - 1, 0.2, 2, top - foot + 5, 8, {
            sides: 14,
            wall: "#eef1f7",
          }),
        );
    });
  }
  for (const g of GATE_TURNS) {
    const a = g * RAD;
    k.seed = 500 + g;
    const at: V3 = [cx + Math.sin(a) * WALL, 0, cz + Math.cos(a) * WALL];
    k.own("", at, () =>
      k.at(...at, a, () => {
        for (const s of [-1, 1])
          tower(k, s * 4.6, foot - 1, 0.6, 2.4, 23, 13, {
            sides: 16,
            wall: "#f1f4f9",
            flag: "#4f7fd0",
          });
        // The arch over the road.
        const arch: V3[] = Array.from({ length: 13 }, (_, i) => {
          const q = (i / 12) * Math.PI;
          return [Math.cos(q) * 2.5, 15.5 + Math.sin(q) * 2.6, 0];
        });
        for (const z of [-1.2, 1.2])
          k.tube(
            "gold",
            arch.map(([x, y]) => [x, y, z] as V3),
            0.2,
            GOLD,
          );
        for (let i = 0; i < 12; i++) {
          const [p, q] = [arch[i], arch[i + 1]];
          for (const z of [1.1, -1.1])
            k.quad(
              "stone",
              [
                [q[0], q[1], z],
                [p[0], p[1], z],
                [p[0], 22, z],
                [q[0], 22, z],
              ],
              "#e9edf5",
            );
          k.quad(
            "stone",
            [
              [p[0], p[1], 1.1],
              [q[0], q[1], 1.1],
              [q[0], q[1], -1.1],
              [p[0], p[1], -1.1],
            ],
            "#b9c3d4",
          );
        }
        k.box("stone", 0, 22, 0, 6, 3, 2.6, "#f1f4f9", ARCADE);
        k.hip("gold", 0, 25, 0, 6.6, 2.6, 3.4, GOLD);
        k.ball("glow", 0, 20, 1.3, 0.5, "#ffd694", 10);
        k.box(
          "stone",
          0,
          foot - 1,
          0,
          5.2,
          ground(cx + Math.sin(a) * (WALL - 1), cz + Math.cos(a) * (WALL - 1)) -
            foot +
            1.05,
          3.4,
          "#d6dbe5",
        );
        // Steps up to it.
        for (let i = 0; i < 6; i++)
          k.box("stone", 0, 9, 2 + i * 0.55, 5, 3.6 - i * 0.55, 0.6, "#dfe3ea");
      }),
    );
  }
}
/** A great house: a main block, two wings, corner turrets and a garden. No two are quite alike. */
export function noble(k: Kit, seed: number, size = 1) {
  const q = (n: number) => dice(seed * 5.3 + n);
  const wall = pick(["#f0f2f7", "#e6eaf2", "#f3efe9", "#e3e8ee"], seed);
  const roof = pick(
    ["#7f93bd", "#6f86b0", "#9a86ad", "#6f9ca8", "#8796ab"],
    seed * 3,
  );
  k.seed = seed * 7;
  const [w, h] = [5.6 * size, nobleHigh(seed)];
  k.box("stone", 0, -1.5, 0, w + 4.2, 1.8, 5.4, "#c8cedb");
  k.box("stone", 0, 0.3, -0.6, w, h, 3, wall, TALL);
  k.box("gold", 0, h * 0.52, 0.93, w * 0.96, 0.14, 0.12, GOLD);
  k.hip("metal", 0, 0.3 + h, -0.6, w + 0.5, 2.3 + q(2), 3.5, roof);
  for (const s of [-1, 1]) {
    k.box(
      "stone",
      s * (w / 2 + 0.7),
      0.3,
      0.5,
      1.9,
      h * 0.72,
      4.2,
      shade(wall, 0.97),
      WINDOWS,
    );
    k.hip("metal", s * (w / 2 + 0.7), 0.3 + h * 0.72, 0.5, 2.3, 1.7, 4.6, roof);
    if (q(3) > 0.3 || s > 0)
      tower(k, s * (w / 2 + 0.5), 0, -1.9, 0.85, h + 2.6 + q(4 + s) * 3, 4.4, {
        sides: 12,
        wall,
      });
  }
  if (q(8) > 0.45) {
    k.drum("stone", 0, 0.3 + h, -0.6, 1.5, 1.6, 14, wall, TALL);
    k.dome("gold", 0, 1.9 + h, -0.6, 1.62, 1.9, GOLD, 16, 0.12);
    k.lathe(
      "gold",
      0,
      3.7 + h,
      -0.6,
      [
        [0.14, 0],
        [0, 1.6],
      ],
      6,
      GOLD,
    );
  }
  // A porch with columns.
  for (let i = -2; i <= 2; i++)
    k.drum("stone", i * 0.75, 0.3, 1.5, 0.15, 2.5, 8, "#ffffff");
  k.box("stone", 0, 2.8, 1.35, 3.8, 0.3, 1.1, "#ffffff");
  k.gable("gold", 0, 3.1, 1.35, 3.6, 0.8, 1, GOLD, wall);
  // Clipped hedges and a fountain.
  for (const s of [-1, 1]) {
    k.box("plain", s * 1.9, 0, 3.6, 2.1, 0.55, 0.5, "#4c8a5c");
    k.lathe(
      "plain",
      s * 3.1,
      0,
      3.6,
      [
        [0.5, 0],
        [0.42, 0.9],
        [0, 2],
      ],
      7,
      "#3f7d55",
    );
  }
  k.drum("stone", 0, 0, 3.7, 0.75, 0.45, 14, "#eef1f6");
  k.drum("water", 0, 0.4, 3.7, 0.62, 0.1, 14, "#7fd4e4");
}
export function nobles(k: Kit) {
  const [cx, cz] = CASTLE;
  const { court } = SPOT;
  for (const b of NOBLE_LOTS)
    k.own("", [b.x, b.y, b.z], () =>
      k.at(b.x, b.y, b.z, b.face, () => noble(k, b.seed, b.size), 0.92),
    );
  // Trees between them.
  for (let i = 0; i < 120; i++) {
    const a = dice(i * 1.3) * 7;
    const r = pick([22.6, 31.4, 34.6, 40.6], i * 3) + (dice(i * 9) - 0.5);
    const [x, z] = [cx + Math.sin(a) * r, cz + Math.cos(a) * r];
    if (
      Math.abs(Math.sin(a * 2)) * r < 6 ||
      Math.hypot(court.x - x, court.z - z) < 7
    )
      continue;
    tree(k, x, ground(x, z), z, 0.75 + dice(i) * 0.5, i);
  }
}
export function tree(
  k: Kit,
  x: number,
  y: number,
  z: number,
  s: number,
  n: number,
) {
  k.beam("plain", [x, y - 0.3, z], [x, y + 1.3 * s, z], 0.14 * s, "#6b5644", 5);
  const col = pick(
    ["#4f9160", "#5fa36a", "#3f7f58", "#79b074", "#c98f9f"],
    n * 3 + 1,
  );
  if (dice(n * 11) > 0.6)
    k.lathe(
      "plain",
      x,
      y + 0.7 * s,
      z,
      [
        [0.75 * s, 0],
        [0.5 * s, 1.1 * s],
        [0, 3 * s],
      ],
      7,
      col,
    );
  else {
    k.ball("plain", x, y + 1.9 * s, z, 0.95 * s, col, 7);
    k.ball(
      "plain",
      x + 0.5 * s,
      y + 1.5 * s,
      z + 0.2,
      0.62 * s,
      shade(col, 0.9),
      6,
    );
  }
}
export function castle(k: Kit) {
  const [cx, cz] = CASTLE;
  const white = "#f1f4fa";
  const flag = "#3f6fd0";
  k.own("castle", [cx, 0, cz], () =>
    k.at(cx, 0, cz, 0, () => {
      // Its rock is walled in, with buttresses.
      k.seed = 901;
      k.lathe(
        "stone",
        0,
        14,
        0,
        [
          [21, 0],
          [18.6, 9],
          [18.2, 14.6],
          [17, 14.6],
          [17, 14],
        ],
        24,
        ["#aab4c6", "#dde3ee", "#f1f4fa"],
        TALL,
      );
      k.hoop("gold", 0, 28.4, 0, 18.3, 0.24, GOLD, false, 48);
      for (let i = 0; i < 24; i++) {
        const a = ((i + 0.5) / 24) * Math.PI * 2;
        const P = (r: number, y: number): V3 => [
          Math.sin(a) * r,
          y,
          Math.cos(a) * r,
        ];
        k.tube(
          "stone",
          [P(22.4, 13), P(20.6, 20), P(18.1, 27.4)],
          [1.15, 0.8, 0.42],
          "#cdd5e2",
          6,
        );
        k.lathe(
          "gold",
          ...P(18.4, 28.4),
          [
            [0.45, 0],
            [0.2, 1],
            [0, 2.6],
          ],
          6,
          GOLD,
        );
      }
      const B = 28;
      k.drum("stone", 0, B - 1, 0, 17, 1.05, 32, "#dfe4ec");
      // The great hall, looking out over the city.
      k.box("stone", 0, B, 6.5, 8.4, 12, 11, white, TALL);
      for (const s of [-1, 1]) {
        k.box("stone", s * 5.4, B, 6.5, 2.8, 7, 10, "#e3e9f3", TALL);
        k.hip("metal", s * 5.4, B + 7, 6.5, 3.2, 1.6, 10.6, "#7f93bd");
      }
      k.at(0, B + 12, 6.5, Math.PI / 2, () =>
        k.gable("metal", 0, 0, 0, 11, 7.5, 8.6, "#6f86b8", white),
      );
      k.beam("gold", [0, B + 19.6, 0.8], [0, B + 19.6, 12.4], 0.16, GOLD);
      for (let i = 0; i < 7; i++)
        k.lathe(
          "gold",
          0,
          B + 19.5,
          1.2 + i * 1.75,
          [
            [0.14, 0],
            [0, 1.5],
          ],
          5,
          GOLD,
        );
      // A great round window over a door as high as a house.
      k.at(0, B + 9.6, 12.1, 0, () => {
        k.pane("glow", 0, 0, 0.02, 2.4, "#ffcf8a", 32);
        for (const r of [2.4, 1.5, 0.7])
          k.hoop("gold", 0, 0, 0.1, r, 0.13, GOLD, true, 28);
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          k.beam(
            "gold",
            [Math.cos(a) * 0.7, Math.sin(a) * 0.7, 0.1],
            [Math.cos(a) * 2.4, Math.sin(a) * 2.4, 0.1],
            0.06,
            GOLD,
            4,
          );
        }
      });
      k.quad(
        "glow",
        [
          [-1.3, B, 12.06],
          [1.3, B, 12.06],
          [1.3, B + 4.4, 12.06],
          [-1.3, B + 4.4, 12.06],
        ],
        "#ffb25a",
      );
      k.tube(
        "gold",
        Array.from({ length: 11 }, (_, i): V3 => {
          const a = (i / 10) * Math.PI;
          return [Math.cos(a) * 1.5, B + 4.2 + Math.sin(a) * 1.5, 12.2];
        }),
        0.18,
        GOLD,
      );
      for (const s of [-1, 1])
        tower(k, s * 4.6, B, 12, 1.35, 19, 9, { wall: white, flag });
      // The keep: tower on tower, into the cloud.
      k.lathe(
        "stone",
        0,
        B,
        -3,
        [
          [7, 0],
          [6.2, 3],
          [5.7, 28],
        ],
        20,
        white,
        TALL,
      );
      k.lathe(
        "stone",
        0,
        B + 28,
        -3,
        [
          [5.7, 0],
          [7, 1.5],
          [7, 3.97],
          [0, 3.97],
        ],
        20,
        "#dfe6f1",
        ARCADE,
      );
      k.hoop("gold", 0, B + 32, -3, 7.1, 0.28, GOLD);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        tower(
          k,
          Math.sin(a) * 6.5,
          B + 30,
          -3 + Math.cos(a) * 6.5,
          0.62,
          5.5,
          5.2,
          { sides: 9, wall: white },
        );
      }
      k.lathe(
        "stone",
        0,
        B + 32,
        -3,
        [
          [4.7, 0],
          [4.2, 19],
        ],
        18,
        white,
        TALL,
      );
      k.lathe(
        "stone",
        0,
        B + 51,
        -3,
        [
          [4.2, 0],
          [5.2, 1.3],
          [5.2, 3.6],
          [4.9, 3.6],
          [4.9, 3.98],
          [0, 3.98],
        ],
        18,
        "#dfe6f1",
        ARCADE,
      );
      k.hoop("gold", 0, B + 54.6, -3, 5.3, 0.24, GOLD);
      for (let i = 0; i < 8; i++) {
        const a = ((i + 0.5) / 8) * Math.PI * 2;
        tower(
          k,
          Math.sin(a) * 4.8,
          B + 53,
          -3 + Math.cos(a) * 4.8,
          0.46,
          4.2,
          4.6,
          { sides: 8, wall: white },
        );
      }
      const [foot, tip] = KEEP_TOP;
      tower(k, 0, foot, -3, 3.1, tip - foot - 24, 24, {
        sides: 18,
        wall: white,
        flag,
      });
      // The rest stands round it, none as tall.
      CASTLE_TOWERS.forEach(([x, z, r, h, s], i) => {
        k.seed = 910 + i;
        k.own("", [x, B, z], () =>
          tower(k, x, B, z, r, h, s, {
            sides: 16,
            wall: i % 3 ? white : "#e6ecf6",
            flag: i % 3 === 0 ? flag : undefined,
          }),
        );
      });
      // Bridges high over the court.
      for (const [a, b, y] of [
        [[-8.6, -4], [0, -3], 24],
        [[8.9, -5.5], [0, -3], 24],
        [[0.5, -12.4], [0, -3], 40],
        [[8.9, -5.5], [0, -3], 40],
        [[-8.6, -4], [-9.4, -11.2], 20],
        [[11.8, 3.6], [8.9, -5.5], 18],
        [[-11.6, 4.4], [-8.6, -4], 17],
      ] as [number[], number[], number][]) {
        const n = 8;
        const P = (i: number, up: number): V3 => [
          a[0] + ((b[0] - a[0]) * i) / n,
          B + y + up,
          a[1] + ((b[1] - a[1]) * i) / n,
        ];
        k.tube("stone", [P(0, 0), P(n, 0)], 0.55, white, 6);
        k.tube(
          "stone",
          Array.from({ length: n + 1 }, (_, i) =>
            P(i, -2.6 + 2.3 * Math.sin((i / n) * Math.PI)),
          ),
          0.3,
          "#cdd5e2",
          5,
        );
        k.beam("gold", P(0, 0.7), P(n, 0.7), 0.1, GOLD, 4);
      }
      // Homes along the inside of its wall.
      CASTLE_HOMES.forEach((b, i) => {
        k.seed = 940 + i;
        k.own("", [b.x, B, b.z], () =>
          k.at(b.x, B, b.z, b.face, () => {
            const h = courtHigh(i);
            k.box("stone", 0, 0, 0, b.w, h, b.d, "#e6ebf4", WINDOWS);
            k.hip(
              "metal",
              0,
              h,
              0,
              b.w + 0.3,
              1.9,
              b.d + 0.3,
              pick(["#7f93bd", "#8d7fae"], i),
            );
          }),
        );
      });
      // Long banners.
      for (const s of [-1, 1])
        k.quad(
          "plain",
          [
            [s * 3.3 - 0.7, B + 4, 12.2],
            [s * 3.3 + 0.7, B + 4, 12.2],
            [s * 3.3 + 0.7, B + 11, 12.2],
            [s * 3.3 - 0.7, B + 11, 12.2],
          ],
          flag,
        );
    }),
  );
  // The stair up from the gate.
  for (let i = 0; i < 26; i++) {
    const d = 12.5 + i * 0.55;
    k.box(
      "stone",
      cx,
      15,
      cz + d + 5,
      5 + i * 0.1,
      13.4 - i * 0.48,
      0.6,
      i % 2 ? "#e9ecf2" : "#d9dee8",
    );
  }
}

// ── the life of the streets ──────────────────────────────────────────
export function streets(k: Kit) {
  for (const [x, y, z] of LAMPS) {
    k.beam("gold", [x, y, z], [x, y + 1.75, z], 0.055, "#caa050", 4);
    k.ball("glow", x, y + 1.9, z, 0.2, "#ffd08a", 6);
  }
  const free = (x: number, z: number, r: number) =>
    [...LOTS, ...LANDMARKS].every((l) => reach(l, x, z) > r + 0.2) &&
    SPOTS.every((s) => !s.room || Math.hypot(s.x - x, s.z - z) > s.room + r) &&
    riverNear(x, z) > 2.6;
  // Trees wherever a house didn't fit.
  let n = 0;
  for (let i = 0; i < 2600 && n < 420; i++) {
    const turn = dice(i * 1.9) * 360;
    const green = districtAt(turn).id === "green";
    if (!green && i % 3) continue;
    const [x, z] = at(turn, 0.03 + dice(i * 3.3) * 0.93);
    if (!free(x, z, 0.5) || railNear(x, z) < 2.2) continue;
    const { out } = from(x, z);
    if (RINGS.some((r) => Math.abs(r - out) < 0.018)) continue;
    if (onLanes({ x, z, face: 0, w: 0.3, d: 0.3 }) > 0) continue;
    n++;
    tree(k, x, ground(x, z), z, 0.7 + dice(i) * 0.6, i);
  }
  for (let t = 0; t < 360; t += 3.4) {
    const [x, z] = at(t, 0.948);
    if (free(x, z, 0.4) && onLanes({ x, z, face: 0, w: 0.3, d: 0.3 }) < 0)
      tree(k, x, ground(x, z), z, 0.7, Math.round(t * 7));
  }
  // Market stalls down the great avenue and along the edge.
  for (let i = 0; i < 74; i++) {
    const parade = i < 34;
    const turn = parade ? 0 : -24 + (i - 34) * 2.2;
    const [px, pz] = at(turn, parade ? 0.3 + Math.floor(i / 2) * 0.036 : 0.955);
    const [x, z] = parade ? [px + (i % 2 ? 1.75 : -1.75), pz] : [px, pz];
    if (!free(x, z, 0.1) || (parade && railNear(x, z) < 1.4)) continue;
    k.at(
      x,
      ground(x, z),
      z,
      parade ? (i % 2 ? -1 : 1) * (Math.PI / 2) : turn * RAD,
      () => {
        const c = pick(
          ["#d9566f", "#3f86c9", "#e6a53a", "#4fa588", "#8a66c4", "#e4764a"],
          i * 5,
        );
        k.box("plain", 0, 0, 0, 1.3, 0.6, 0.7, "#8a6b50");
        for (let j = 0; j < 4; j++)
          k.ball(
            "plain",
            -0.45 + j * 0.3,
            0.66,
            0.1,
            0.14,
            pick(["#e0603f", "#f0c14a", "#7fb85a", "#c86fb0"], i + j),
            6,
          );
        for (const s of [-1, 1])
          k.beam(
            "plain",
            [s * 0.65, 0, -0.3],
            [s * 0.65, 1.5, -0.3],
            0.04,
            "#8a6b50",
            4,
          );
        for (let j = 0; j < 4; j++)
          k.quad(
            "plain",
            [
              [-0.8 + j * 0.4, 1.2, 0.65],
              [-0.4 + j * 0.4, 1.2, 0.65],
              [-0.4 + j * 0.4, 1.65, -0.5],
              [-0.8 + j * 0.4, 1.65, -0.5],
            ],
            j % 2 ? "#f2eee6" : c,
          );
      },
    );
  }
  // Lines of washing and flags from house to house.
  for (let i = 0; i < 90; i++) {
    const turn = dice(i * 2.7) * 360;
    const ring = RINGS[1 + Math.floor(dice(i * 5.1) * 5)];
    const [a, b] = [at(turn, ring - 0.017), at(turn, ring + 0.017)];
    const y = Math.max(ground(...a), ground(...b)) + 4.2;
    if (railNear(...a) < 5) continue;
    for (let j = 0; j < 7; j++) {
      const f = (j + 0.5) / 7;
      const [x, z] = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      const yy = y - Math.sin(f * Math.PI) * 0.6;
      k.tri(
        "plain",
        [
          [x - 0.14, yy, z - 0.1],
          [x + 0.14, yy, z + 0.1],
          [x, yy - 0.42, z],
        ],
        pick(["#e2607a", "#f0c050", "#5aa0d8", "#f2efe8", "#69b28c"], i + j),
      );
    }
  }
  // Bridges over the river.
  for (const r of RINGS) {
    const i = Math.round(r * 40);
    const p = RIVER[Math.min(39, i)];
    const q = RIVER[Math.min(40, i + 1)];
    const a = Math.atan2(q[0] - p[0], q[1] - p[1]);
    k.at(p[0], ground(...p), p[1], a, () => {
      const P = (j: number, z: number, up: number): V3 => [
        -3.2 + j * 0.8,
        0.15 + Math.sin((j / 8) * Math.PI) * 1.1 + up,
        z,
      ];
      for (let j = 0; j < 8; j++) {
        k.quad(
          "stone",
          [P(j, 1.1, 0), P(j + 1, 1.1, 0), P(j + 1, -1.1, 0), P(j, -1.1, 0)],
          "#e6e9ef",
        );
        for (const s of [-1, 1])
          k.quad(
            "stone",
            [
              P(j, s * 1.1, -0.5),
              P(j + 1, s * 1.1, -0.5),
              P(j + 1, s * 1.1, 0.5),
              P(j, s * 1.1, 0.5),
            ],
            "#cfd6e2",
          );
      }
    });
  }
}
