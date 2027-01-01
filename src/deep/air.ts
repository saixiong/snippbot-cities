/** What is under way: smoke, the shafts over the avenues, airships in the hole and carts on the bridges. */
import * as THREE from "three";
import { choose, clamp, dice, mix, smooth, type P3 } from "./base";
import { Kit, type V3 } from "./kit";
import { along, BRIDGES } from "./plan";
import { FALL_TOP, on, SPOT } from "./stone";
import { HASH, type Stuffs, type Weather } from "./stuff";
import { loft, SHAFTS, SMOKE } from "./town";
import { BRASS, COPPER, IRON, RUST, VERDIGRIS } from "./works";

const TAU = Math.PI * 2;

/** Every chimney's smoke, in one draw. It leans towards the hole, where the air goes out. */
export function smoke(w: Weather, unit: { value: number }) {
  const PUFFS = 7;
  const n = SMOKE.length * PUFFS;
  const [pos, own] = [new Float32Array(n * 3), new Float32Array(n * 4)];
  SMOKE.forEach((s, i) => {
    for (let j = 0; j < PUFFS; j++) {
      const o = i * PUFFS + j;
      pos.set(s.at, o * 3);
      own.set(
        [(j + dice(i * 3.1)) / PUFFS, s.size, s.alpha, dice(o * 1.7)],
        o * 4,
      );
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("own", new THREE.BufferAttribute(own, 4));
  const m = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      ...{ transparent: true, depthWrite: false },
      uniforms: { uTime: w.time, uUnit: unit, uFall: w.fall },
      vertexShader: `attribute vec4 own; uniform float uTime,uUnit; varying float vA,vL,vS;
        void main(){ float life=fract(uTime*.075+own.x); vL=life; vS=own.w; vec3 p=position; float up=life*(5.+own.y*4.2);
          p.y+=up; vec2 mid=-normalize(p.xz+.001); p.xz+=mid*life*life*(3.+own.y*1.5)+vec2(sin(uTime*.5+own.w*20.),cos(uTime*.43+own.w*31.))*life*.9;
          vA=own.z*smoothstep(0.,.12,life)*pow(max(0.,1.-life),1.4); vec4 v=modelViewMatrix*vec4(p,1.);
          gl_PointSize=min(uUnit*own.y*(.55+life*1.5)/max(1.,-v.z),420.); gl_Position=projectionMatrix*v; }`,
      fragmentShader: `uniform float uTime,uFall; varying float vA,vL,vS;${HASH}
        void main(){ vec2 q=gl_PointCoord-.5; float n=fbm(gl_PointCoord*3.+vS*17.+vec2(0.,uTime*.12)); float a=smoothstep(.5,.08,length(q)+(n-.5)*.24)*vA; if(a<.004) discard;
          vec3 c=mix(vec3(.5,.19,.07),vec3(.16,.13,.17),smoothstep(0.,.35,vL)); c+=vec3(.16,.06,.02)*uFall*smoothstep(.1,.5,q.y+.25);
          gl_FragColor=vec4(c,a);
          #include <colorspace_fragment>
        }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 3;
  return m;
}

/** Copies of one small thing, each somewhere else. */
class Many {
  group = new THREE.Group();
  private all: THREE.InstancedMesh[];
  private o = new THREE.Object3D();
  constructor(stuffs: Stuffs, many: number, draw: (k: Kit) => void) {
    const k = new Kit();
    draw(k);
    this.all = (k.meshes(stuffs).children as THREE.Mesh[]).map((m) => {
      const i = new THREE.InstancedMesh(m.geometry, m.material, many);
      i.frustumCulled = false;
      this.group.add(i);
      return i;
    });
  }
  put(
    i: number,
    at: readonly number[],
    yaw: number,
    pitch = 0,
    roll = 0,
    size = 1,
  ) {
    const { o } = this;
    o.position.set(at[0], at[1], at[2]);
    o.rotation.set(pitch, yaw, roll, "YXZ");
    o.scale.setScalar(size);
    o.updateMatrix();
    for (const m of this.all) m.setMatrixAt(i, o.matrix);
  }
  done() {
    for (const m of this.all) m.instanceMatrix.needsUpdate = true;
  }
}

/** The shafts hang on gallows over the avenues; a wheel sits on each, and all of them turn. */
export function shafts(k: Kit, stuffs: Stuffs) {
  const at: { p: P3; yaw: number; way: number }[] = [];
  for (const { turn, pts } of SHAFTS) {
    if (pts.length < 3) continue;
    k.tube(
      "metal",
      pts.map((p) => [...p] as V3),
      0.17,
      "#a8866a",
      7,
    );
    const yaw = (turn * Math.PI) / 180;
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    for (let i = 1; i < pts.length; i += 3) {
      const [x, y, z] = pts[i];
      for (const e of [-1, 1]) {
        k.beam(
          "metal",
          [x + c * e * 2.05, y - 5.5, z - s * e * 2.05],
          [x + c * e * 1.7, y + 0.5, z - s * e * 1.7],
          0.12,
          IRON,
          5,
        );
      }
      k.beam(
        "metal",
        [x - c * 1.7, y + 0.5, z + s * 1.7],
        [x + c * 1.7, y + 0.5, z - s * 1.7],
        0.12,
        RUST,
        5,
      );
      at.push({ p: pts[i], yaw, way: i % 2 ? 1 : -1 });
    }
  }
  const wheels = new Many(stuffs, at.length, (q) => {
    q.gear("gold", 0.85, 0.12, 12, BRASS, 5);
  });
  let a = 0;
  const move = (turn: number) => {
    a += turn;
    at.forEach((w, i) => wheels.put(i, w.p, w.yaw, 0, a));
    wheels.done();
  };
  move(0);
  return { group: wheels.group, move };
}

// ── airships ─────────────────────────────────────────────────────────
/** When each berth has a ship: from, to. One comes down the hole for half an hour before, and goes up for half an hour after. */
export const CALLS: readonly (readonly [number, number])[][] = [
  [
    [7, 9.5],
    [15, 17],
  ],
  [
    [10, 12.5],
    [18, 20],
  ],
  [
    [8.5, 11],
    [13, 15.5],
  ],
];
export const WAY = 0.5;
export interface Under {
  berth: number;
  call: number;
  /** 0 is up in daylight, 1 is made fast */ in: number;
  leaving: boolean;
}
export const shipsAt = (hour: number, closed = false): Under[] =>
  CALLS.flatMap((calls, berth) =>
    calls.flatMap(([a, b], call): Under[] => {
      if (hour < a - WAY || hour > b + WAY || closed) return [];
      return [
        {
          berth,
          call,
          in: clamp(Math.min((hour - a + WAY) / WAY, (b + WAY - hour) / WAY)),
          leaving: hour > b,
        },
      ];
    }),
  );
/** Heights and turns of the dock's three arms; the machine is drawn from the same numbers. */
export const ARMS: readonly { y: number; turn: number }[] = [
  { y: 14, turn: 0.05 },
  { y: 21, turn: 1.5 },
  { y: 27.4, turn: -1.5 },
];
const berthAt = (n: number): { p: P3; yaw: number } => {
  const s = SPOT.dock;
  const { y, turn } = ARMS[n];
  const l = 16.4;
  return {
    p: on(s, Math.sin(turn) * l, y + 3.4, -1 + Math.cos(turn) * l),
    yaw: s.face + turn + Math.PI / 2,
  };
};
/** Down the hole beside the fall, once round over the roofs, and in to its arm. */
export const shipPath = (n: number, f: number): { p: P3; yaw: number } => {
  const end = berthAt(n);
  const at = (q: number): P3 => {
    const e = smooth(0, 1, q);
    const a1 = Math.atan2(end.p[0], end.p[2]);
    const a = a1 + (1 - e) ** 1.2 * (3.1 + n * 0.5);
    const r1 = Math.hypot(end.p[0], end.p[2]);
    const r = mix(25, r1, smooth(0.45, 1, e));
    const high = mix(FALL_TOP + 14, 92, smooth(0, 0.55, e));
    const y = e < 0.55 ? high : mix(92, end.p[1], smooth(0.55, 1, e));
    return [Math.sin(a) * r, y, Math.cos(a) * r];
  };
  const p = at(f);
  const [a, b] = [at(Math.max(0, f - 0.01)), at(Math.min(1, f + 0.01))];
  let d = end.yaw - Math.atan2(b[0] - a[0], b[2] - a[2]);
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return { p, yaw: end.yaw - d * (1 - smooth(0.86, 0.99, f)) };
};
/** Three yards, three ideas of what flies. All look along z. */
const SHIPS: ((k: Kit) => void)[] = [
  // Goblins: a bag of patches over a boat, and rope for the rest.
  (k) => {
    const N = 11;
    const R = (i: number) => 3 * Math.sin((i / N) * Math.PI) ** 0.6 + 0.02;
    for (let i = 0; i < N; i++)
      for (let j = 0; j < 14; j++) {
        const P = (u: number, v: number): V3 => [
          Math.sin((v / 14) * TAU) * R(u),
          4.6 + Math.cos((v / 14) * TAU) * R(u),
          mix(-7, 7, u / N),
        ];
        k.quad(
          "plain",
          [P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j)],
          choose(
            ["#d9508c", "#f0a93a", "#39b8a8", "#c84a3a", "#e8dcc4", "#7ac943"],
            i * 5 + j * 3,
          ),
        );
      }
    loft(
      k,
      "plain",
      [
        [-0.5, -1.4, 3.4],
        [0.5, -1.4, 3.4],
        [0.7, -1.4, -3],
        [-0.7, -1.4, -3],
      ],
      [
        [-0.5, 0.3, 5.2],
        [0.5, 0.3, 5.2],
        [1.5, 0.3, -3.6],
        [-1.5, 0.3, -3.6],
      ],
      "#8a6840",
    );
    for (const x of [-1, 1])
      for (const z of [-3, 0, 3])
        k.beam(
          "plain",
          [x * 0.9, 0.3, z],
          [x * 2.3, 3, z * 1.2],
          0.05,
          "#c8a874",
          4,
        );
    k.box("plain", 0, 0.3, -2.4, 1.7, 1.2, 1.6, "#a3623c");
    k.ball("glow", 0, 0.7, 5.3, 0.3, "#c8f05a", 7);
  },
  // Gnomes: a kettle that flies.
  (k) => {
    const pts = Array.from(
      { length: 13 },
      (_, i): V3 => [0, 4.4, mix(-7.6, 7.6, i / 12)],
    );
    k.tube(
      "metal",
      pts,
      pts.map((_, i) => 0.1 + 2.7 * Math.sin((i / 12) * Math.PI) ** 0.5),
      COPPER,
      18,
    );
    for (const z of [-4, -1.4, 1.4, 4])
      k.at(0, 4.4, z, 0, () =>
        k.hoop(
          "gold",
          0,
          0,
          0,
          2.72 - Math.abs(z) * 0.09,
          0.1,
          BRASS,
          true,
          30,
        ),
      );
    k.box("metal", 0, 0, 0, 1.8, 1.6, 7, VERDIGRIS);
    for (let i = -3; i < 4; i++)
      k.box("glow", 0, 0.6, i * 0.95, 1.86, 0.6, 0.5, "#ffd58a");
    for (const [x, y] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ])
      k.quad(
        "metal",
        [
          [x * 0.3, 4.4 + y * 0.3, -5],
          [x * 2.7, 4.4 + y * 2.7, -7],
          [x * 2.7, 4.4 + y * 2.7, -8.4],
          [x * 0.2, 4.4 + y * 0.2, -7.4],
        ],
        VERDIGRIS,
      );
    k.ball("glow", 0, 0.8, 3.7, 0.32, "#ffe0a0", 8);
  },
  // Orcs: ribs outside, and a jaw in front so that others make way.
  (k) => {
    const pts = Array.from(
      { length: 11 },
      (_, i): V3 => [0, 4.6, mix(-7.4, 7, i / 10)],
    );
    k.tube(
      "plain",
      pts,
      pts.map(
        (_, i) => 0.2 + 2.7 * Math.sin(((i + 0.7) / 11.4) * Math.PI) ** 0.55,
      ),
      "#7a2f2c",
      12,
    );
    for (let z = -5.4; z < 6; z += 1.8)
      k.at(0, 4.6, z, 0, () =>
        k.hoop(
          "metal",
          0,
          0,
          0,
          2.94 - Math.abs(z) * 0.08,
          0.15,
          "#4a4048",
          true,
          24,
        ),
      );
    for (const e of [-1, 1])
      for (const y of [3.6, 5.4])
        k.tube(
          "plain",
          [
            [e * 1.6, y, 5.8],
            [e * 2.5, y, 7.4],
            [e * 1.4, y, 9],
          ],
          [0.4, 0.3, 0.02],
          "#eadfc4",
          6,
        );
    k.box("metal", 0, -0.7, -0.6, 2.4, 2, 6.4, "#4d4a55");
    for (let i = 0; i < 4; i++)
      for (const e of [-1, 1])
        k.lathe(
          "metal",
          e * 1.2,
          1.3,
          -2.8 + i * 1.6,
          [
            [0.13, 0],
            [0, 0.6],
          ],
          5,
          "#eadfc4",
        );
    k.ball("glow", 0, 0.4, 2.8, 0.36, "#ff7a3a", 8);
  },
];
export function airships(stuffs: Stuffs) {
  const group = new THREE.Group();
  const all = SHIPS.map((draw, n) => {
    const k = new Kit();
    draw(k);
    const ship = new THREE.Group();
    ship.add(k.meshes(stuffs));
    const q = new Kit();
    for (let i = 0; i < 4; i++)
      q.at(0, 0, 0, 0, () => {
        const a = (i / 4) * TAU;
        q.quad(
          "metal",
          [
            [0, 0, 0.1],
            [Math.cos(a) * 1.5, Math.sin(a) * 1.5, 0.12],
            [Math.cos(a + 0.4) * 1.5, Math.sin(a + 0.4) * 1.5, -0.12],
            [0, 0, -0.1],
          ],
          n === 1 ? BRASS : "#8a6a55",
        );
      });
    const screw = q.meshes(stuffs);
    screw.position.set(0, n === 1 ? 1 : 0.4, n === 1 ? -4 : -4.2);
    ship.add(screw);
    group.add(ship);
    return { ship, screw };
  });
  return {
    group,
    move(hour: number, t: number, closed = false) {
      const here = shipsAt(hour, closed);
      all.forEach(({ ship, screw }, n) => {
        const u = here.find((h) => h.berth === n);
        ship.visible = Boolean(u);
        if (!u) return;
        const { p, yaw } = shipPath(n, u.in);
        ship.position.set(p[0], p[1] + Math.sin(t * 0.7 + n * 2) * 0.22, p[2]);
        ship.rotation.set(
          Math.sin(t * 0.5 + n) * 0.012,
          yaw,
          Math.sin(t * 0.6 + n * 3) * 0.02,
        );
        screw.rotation.z = t * (u.in < 1 ? 9 : 0.6);
      });
    },
  };
}

// ── on the bridges ───────────────────────────────────────────────────
interface Rider {
  b: (typeof BRIDGES)[number];
  from: number;
  rate: number;
  side: number;
  kind: number;
  nth: number;
}
/** Ore comes in and wares go out: carts on every bridge, a train where there are rails. */
export const RIDERS: readonly Rider[] = BRIDGES.flatMap((b): Rider[] => {
  const q = (i: number) => dice(b.n * 9.1 + i);
  if (b.span === "rail")
    return [0, 1, 2, 3].map((nth) => ({
      b,
      from: q(1),
      rate: 5.2,
      side: 0,
      kind: 2,
      nth,
    }));
  const wide = b.wide > 1.8;
  return Array.from({ length: wide ? 4 : 2 }, (_, i) => ({
    b,
    from: q(i),
    rate: 1.3 + q(i + 9) * 0.6,
    side: wide ? 1 : 0,
    kind: i % 2,
    nth: 0,
  }));
});
/** Where one is: there and back, always on the right. Between two trips it is in the tunnel or in the city. */
export const riderAt = (
  r: Rider,
  t: number,
): { p: P3; yaw: number; pitch: number; seen: boolean } => {
  const trip = r.b.long / r.rate;
  const pause = 7;
  const s = (t + r.from * 2 * (trip + pause)) % (2 * (trip + pause));
  const back = s > trip + pause;
  const lag = (r.nth * 1.75) / r.b.long;
  const f = (back ? s - trip - pause : s) / trip - lag;
  const u = clamp(back ? 1 - f : f);
  const side = r.side * (back ? -1 : 1) * r.b.wide * 0.24;
  const p = along(r.b, u, side);
  const [a, c] = [
    along(r.b, clamp(u - 0.01), side),
    along(r.b, clamp(u + 0.01), side),
  ];
  const flat = Math.hypot(c[0] - a[0], c[2] - a[2]) || 1;
  const way = back ? -1 : 1;
  return {
    p,
    yaw: Math.atan2((c[0] - a[0]) * way, (c[2] - a[2]) * way),
    pitch: -Math.atan2((c[1] - a[1]) * way, flat),
    seen: f > 0 && f < 1,
  };
};
export function traffic(stuffs: Stuffs) {
  const wheels = (k: Kit, y = 0.24) => {
    for (const x of [-0.42, 0.42])
      for (const z of [-0.4, 0.4])
        k.at(x, y, z, Math.PI / 2, () =>
          k.hoop("metal", 0, 0, 0, y, 0.06, "#4a3f42", true, 10),
        );
  };
  const kinds = [
    (k: Kit) => {
      wheels(k);
      k.box("plain", 0, 0.34, 0, 0.8, 0.4, 1.3, "#8a6840");
      for (let i = 0; i < 6; i++)
        k.ball(
          "plain",
          (dice(i) - 0.5) * 0.5,
          0.82,
          (dice(i * 3) - 0.5) * 0.9,
          0.23,
          choose(["#8a6a5a", "#5f6a80", "#a8743c"], i),
          5,
        );
      k.ball("glow", 0.3, 0.9, 0.68, 0.09, "#ffc36a", 5);
    },
    (k: Kit) => {
      wheels(k);
      k.box("plain", 0, 0.34, 0, 0.8, 0.16, 1.3, "#6a4a32");
      k.box("plain", 0, 0.5, -0.2, 0.7, 0.6, 0.7, "#a07a4a");
      k.box("plain", 0, 0.5, 0.42, 0.5, 0.36, 0.36, "#4fa8c9");
      k.ball("glow", 0.3, 0.8, 0.68, 0.09, "#ffc36a", 5);
    },
    (k: Kit) => {
      wheels(k, 0.2);
      loft(
        k,
        "metal",
        [
          [-0.36, 0.3, 0.6],
          [0.36, 0.3, 0.6],
          [0.36, 0.3, -0.6],
          [-0.36, 0.3, -0.6],
        ],
        [
          [-0.56, 1.05, 0.8],
          [0.56, 1.05, 0.8],
          [0.56, 1.05, -0.8],
          [-0.56, 1.05, -0.8],
        ],
        RUST,
      );
      for (let i = 0; i < 8; i++)
        k.ball(
          "plain",
          (dice(i) - 0.5) * 0.7,
          1.08,
          (dice(i * 3) - 0.5) * 1.1,
          0.26,
          choose(["#7a8aa8", "#5f6a80", "#b8864a"], i),
          5,
        );
    },
  ];
  const sets = kinds.map((draw, kind) => {
    const list = RIDERS.filter((r) => r.kind === kind);
    return { list, many: new Many(stuffs, list.length, draw) };
  });
  const group = new THREE.Group();
  for (const s of sets) group.add(s.many.group);
  return {
    group,
    move(t: number) {
      for (const { list, many } of sets) {
        list.forEach((r, i) => {
          const a = riderAt(r, t);
          many.put(i, a.p, a.yaw, a.pitch, 0, a.seen ? 1 : 0.0001);
        });
        many.done();
      }
    },
  };
}
