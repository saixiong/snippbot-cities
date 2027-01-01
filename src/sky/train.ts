/**
 * The Thunderfoot: a train with no wheels. It walks along its rails on thin golden legs, and what makes
 * them walk is a small thunderstorm kept in a glass jar at the front.
 */
import * as THREE from "three";
import { ARCADE, Kit, TALL, type V3 } from "./kit";
import { GOLD, PALE, SILVER } from "./city";
import { dice, ground, rail, RAIL, RAIL_LONG, RAIL_N, PIERS } from "./plan";
import { Clouds, type Puff } from "./air";
import type { Stuffs, Weather } from "./stuff";

export const GAUGE = 1.15;
/** Rails, sleepers, and slim arches that carry them over the street. */
export function track(k: Kit) {
  const P = (at: number, side: number, up = 0): V3 => {
    const i = Math.round(at); // the legs aren't evenly apart
    const p = RAIL[((i % RAIL_N) + RAIL_N) % RAIL_N];
    const q = RAIL[(i + 1 + RAIL_N) % RAIL_N];
    const l = Math.hypot(q.x - p.x, q.z - p.z) || 1;
    return [
      p.x + (-(q.z - p.z) / l) * side,
      p.y + up,
      p.z + ((q.x - p.x) / l) * side,
    ];
  };
  const line = (
    side: number,
    up: number,
    r: number,
    col: string,
    stuff: "gold" | "stone" = "gold",
    by = 4,
  ) =>
    k.tube(
      stuff,
      Array.from({ length: RAIL_N / by + 1 }, (_, i) => P(i * by, side, up)),
      r,
      col,
      6,
    );
  line(GAUGE, 0, 0.13, GOLD);
  line(-GAUGE, 0, 0.13, GOLD);
  line(0, -0.55, 0.42, "#dfe5ef", "stone");
  line(GAUGE * 1.25, -0.42, 0.09, PALE, "gold", 8);
  line(-GAUGE * 1.25, -0.42, 0.09, PALE, "gold", 8);
  for (let i = 0; i < RAIL_N; i += 5)
    k.beam(
      "stone",
      P(i, -GAUGE * 1.3, -0.22),
      P(i, GAUGE * 1.3, -0.22),
      0.09,
      "#c4ccda",
      4,
    );
  PIERS.forEach(({ i, next, feet }, nth) => {
    const by = (next - i + RAIL_N) % RAIL_N;
    const p = RAIL[i];
    const g = ground(p.x, p.z);
    for (const s of [-1, 1]) {
      const [x, z] = feet[s < 0 ? 0 : 1];
      const foot: V3 = [x, g - 0.4, z];
      const mid = P(i, s * 1.15);
      mid[1] = g + (p.y - g) * 0.62;
      k.tube(
        "stone",
        [foot, mid, P(i, s * 0.6, -0.8)],
        [0.42, 0.27, 0.36],
        "#e9edf5",
        8,
      );
      k.lathe(
        "gold",
        mid[0],
        mid[1] - 0.15,
        mid[2],
        [
          [0.34, 0],
          [0.42, 0.15],
          [0.34, 0.3],
        ],
        8,
        GOLD,
      );
      // Arches from pier to pier.
      const n = 10;
      const arch = Array.from({ length: n + 1 }, (_, j): V3 => {
        const q = P(i + (j / n) * by, s * 0.7, 0);
        q[1] -= 0.7 + 2.5 * Math.abs(j / n - 0.5) ** 2 * 4;
        return q;
      });
      k.tube("gold", arch, 0.1, GOLD, 5);
      for (const j of [2, 4, 6, 8])
        k.beam(
          "gold",
          arch[j],
          P(i + (j / n) * by, s * 0.7, -0.5),
          0.05,
          PALE,
          4,
        );
    }
    k.beam(
      "stone",
      [
        ...P(i, -1.15).map((v, j) => (j === 1 ? g + (p.y - g) * 0.62 : v)),
      ] as V3,
      [...P(i, 1.15).map((v, j) => (j === 1 ? g + (p.y - g) * 0.62 : v))] as V3,
      0.16,
      "#dfe5ef",
      5,
    );
    // A lamp under every second arch.
    if (nth % 2 === 0) k.ball("glow", p.x, p.y - 1.5, p.z, 0.22, "#ffd08a", 7);
  });
}

const CARS = 6;
const LONG = 5.9;
const HIP = 1.75; // how high the body rides
interface Leg {
  car: number;
  along: number;
  side: number;
  phase: number;
}
export class Train {
  group = new THREE.Group();
  /** how far it has gone */
  s = 40;
  private cars: THREE.Group[] = [];
  private legs: Leg[] = [];
  private bones: THREE.InstancedMesh;
  private feet: THREE.InstancedMesh;
  private bolt: THREE.PointLight;
  private storm: THREE.Mesh[] = [];
  private flash: THREE.MeshBasicMaterial;
  private spark: THREE.LineSegments;
  puffs: Clouds;
  private smoke: (Puff & { age: number })[];
  private t = 0;
  constructor(stuffs: Stuffs, w: Weather, tex: THREE.Texture) {
    for (let i = 0; i < CARS; i++) {
      const k = new Kit();
      k.seed = 77 + i;
      if (i === 0) this.head(k);
      else this.carriage(k, i);
      const g = k.meshes(stuffs);
      this.cars.push(g);
      this.group.add(g);
      const n = i ? 3 : 5;
      for (let j = 0; j < n; j++)
        for (const side of [-1, 1])
          this.legs.push({
            car: i,
            side,
            along: (j - (n - 1) / 2) * (i ? 1.75 : 1.2),
            phase: (j * 0.31 + (side > 0 ? 0.5 : 0) + i * 0.17) % 1,
          });
    }
    const gold = new THREE.MeshStandardMaterial({
      color: GOLD,
      metalness: 0.94,
      roughness: 0.24,
      emissive: "#7a4600",
      emissiveIntensity: 0.6,
    });
    this.bones = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.075, 0.12, 1, 6),
      gold,
      this.legs.length * 2,
    );
    this.feet = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.2, 8, 6),
      gold,
      this.legs.length * 2,
    );
    for (const m of [this.bones, this.feet]) {
      m.castShadow = true;
      m.frustumCulled = false;
      this.group.add(m);
    }
    // The storm in its jar.
    this.flash = new THREE.MeshBasicMaterial({ color: "#5a6c96" });
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.42 + dice(i) * 0.22, 2),
        this.flash,
      );
      this.storm.push(m);
      this.cars[0].add(m);
    }
    const line = new THREE.BufferGeometry();
    line.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array(3 * 2 * 18), 3),
    );
    this.spark = new THREE.LineSegments(
      line,
      new THREE.LineBasicMaterial({
        color: new THREE.Color("#d8f4ff").multiplyScalar(4),
      }),
    );
    this.spark.frustumCulled = false;
    this.cars[0].add(this.spark);
    this.bolt = new THREE.PointLight("#8fd0ff", 30, 22, 1.6);
    this.bolt.position.set(0, HIP + 3, 0);
    this.cars[0].add(this.bolt);
    this.smoke = Array.from({ length: 34 }, (_, i) => ({
      x: 0,
      y: -999,
      z: 0,
      size: 1,
      alpha: 0,
      kind: i % 4,
      spin: i,
      age: i / 34,
    }));
    this.puffs = new Clouds(w, this.smoke, tex, 6);
  }
  /** Looks along +z. */
  private head(k: Kit) {
    const y = HIP;
    k.lathe(
      "gold",
      0,
      y - 0.35,
      0,
      [
        [0.5, 0],
        [1.25, 0.25],
        [1.3, 0.6],
      ],
      18,
      GOLD,
    );
    k.box("stone", 0, y, 0, 2, 0.75, 5.6, "#23355f");
    k.box("gold", 0, y + 0.72, 0, 2.16, 0.14, 5.8, GOLD);
    // The jar, bound in gold.
    k.lathe(
      "glass",
      0,
      y + 0.8,
      0,
      [
        [1.35, 0],
        [1.62, 0.7],
        [1.6, 1.9],
        [1.15, 2.8],
        [0.55, 3.15],
      ],
      22,
      "#bfe6ff",
    );
    for (const [r, h] of [
      [1.42, 0.86],
      [1.68, 1.8],
      [0.62, 3.95],
    ])
      k.hoop("gold", 0, y + h, 0, r, 0.09, GOLD, false, 24);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      k.tube(
        "gold",
        (
          [
            [1.42, 0.85],
            [1.7, 1.6],
            [1.67, 2.7],
            [1.2, 3.6],
            [0.6, 3.95],
          ] as const
        ).map(([r, h]) => [Math.sin(a) * r, y + h, Math.cos(a) * r] as V3),
        0.06,
        GOLD,
        5,
      );
    }
    k.lathe(
      "gold",
      0,
      y + 3.95,
      0,
      [
        [0.62, 0],
        [0.4, 0.35],
        [0.12, 0.9],
        [0, 1.7],
      ],
      12,
      GOLD,
    );
    // A face: two great lamps, a moustache of pipes and feelers.
    k.lathe(
      "gold",
      0,
      y + 0.15,
      2.7,
      [
        [0, -0.3],
        [1.0, 0],
        [1.05, 0.9],
        [0.6, 1.4],
        [0, 1.6],
      ],
      14,
      GOLD,
    );
    for (const s of [-1, 1]) {
      k.ball("glow", s * 0.52, y + 1.05, 3.52, 0.38, "#fff0b8", 12);
      k.hoop("gold", s * 0.52, y + 1.05, 3.5, 0.42, 0.08, PALE, true, 16);
      k.tube(
        "gold",
        [
          [s * 0.35, y + 1.6, 3.1],
          [s * 0.7, y + 2.6, 3.7],
          [s * 1.2, y + 2.9, 4.6],
        ],
        [0.07, 0.05, 0.03],
        GOLD,
        5,
      );
      k.ball("glow", s * 1.2, y + 2.9, 4.6, 0.13, "#8fe8ff", 8);
      for (let i = 0; i < 3; i++)
        k.tube(
          "gold",
          [
            [s * 0.3, y + 0.35 - i * 0.12, 3.6],
            [s * 0.9, y + 0.2 - i * 0.2, 3.8],
            [s * (1.35 + i * 0.12), y + 0.5 - i * 0.2, 3.5],
          ],
          0.05,
          PALE,
          5,
        );
      k.tube(
        "gold",
        [
          [s * 0.8, y + 0.8, -2.4],
          [s * 0.95, y + 2.4, -2.7],
          [s * 0.7, y + 3.3, -3],
        ],
        [0.2, 0.18, 0.28],
        GOLD,
        8,
      );
    }
    k.box("stone", 0, y + 0.8, -2.1, 1.7, 1.5, 1.3, SILVER, ARCADE);
    k.lathe(
      "metal",
      0,
      y + 2.3,
      -2.1,
      [
        [1.2, 0],
        [0.8, 0.45],
        [0, 0.7],
      ],
      4,
      "#3f5fa8",
      0,
      Math.PI / 4,
    );
  }
  private carriage(k: Kit, i: number) {
    const y = HIP;
    const col = ["#2c4a8f", "#6f3f74", "#24647a", "#8a4b3a", "#3c5a4a"][i % 5];
    k.box("stone", 0, y - 0.2, 0, 1.9, 0.7, 5, col);
    k.box("gold", 0, y + 0.48, 0, 2.06, 0.1, 5.1, GOLD);
    k.box("stone", 0, y + 0.58, 0, 1.86, 1.15, 4.9, SILVER, ARCADE);
    k.box("gold", 0, y + 1.72, 0, 2.1, 0.12, 5.1, GOLD);
    // A rounded roof.
    const n = 8;
    for (let j = 0; j < n; j++) {
      const P = (q: number, z: number): V3 => {
        const a = (q / n) * Math.PI;
        return [Math.cos(a) * 1.05, y + 1.82 + Math.sin(a) * 0.72, z];
      };
      k.quad(
        "metal",
        [P(j, 2.55), P(j, -2.55), P(j + 1, -2.55), P(j + 1, 2.55)],
        col,
      );
      k.tri("metal", [[0, y + 1.82, 2.55], P(j, 2.55), P(j + 1, 2.55)], col);
      k.tri("metal", [[0, y + 1.82, -2.55], P(j + 1, -2.55), P(j, -2.55)], col);
    }
    k.beam("gold", [0, y + 2.56, -2.6], [0, y + 2.56, 2.6], 0.08, GOLD);
    if (i % 2) {
      k.drum("glass", 0, y + 2.4, 0, 0.8, 0.5, 14, "#cfeaff");
      k.dome("gold", 0, y + 2.9, 0, 0.86, 0.6, GOLD, 14);
      k.lathe(
        "gold",
        0,
        y + 3.45,
        0,
        [
          [0.1, 0],
          [0, 0.8],
        ],
        6,
        GOLD,
      );
    }
    for (const z of [-2.7, 2.7])
      for (const s of [-1, 1])
        k.ball("glow", s * 0.8, y + 1.4, z, 0.13, "#ffd694", 7);
    k.beam("gold", [0, y + 0.1, 2.4], [0, y + 0.1, 3.4], 0.1, GOLD);
    void TALL;
  }
  /** Where its driver sits, and which way that looks: for the ride along. */
  seat(): { at: THREE.Vector3; to: THREE.Vector3 } {
    const p = rail(this.s - 9);
    const q = rail(this.s + 13);
    return {
      at: new THREE.Vector3(p.x, p.y + 9.4, p.z),
      to: new THREE.Vector3(q.x, q.y + 3.2, q.z),
    };
  }
  where() {
    const p = rail(this.s);
    return {
      x: p.x,
      y: p.y,
      z: p.z,
      s: ((this.s % RAIL_LONG) + RAIL_LONG) % RAIL_LONG,
    };
  }
  move(dt: number, speed: number, night: number) {
    this.s += dt * speed;
    this.t += dt;
    const X = new THREE.Vector3(),
      Y = new THREE.Vector3(),
      Z = new THREE.Vector3();
    const bases = this.cars.map((g, i) => {
      const mid = this.s - i * (LONG + 0.35);
      const [a, b] = [rail(mid + 1.9), rail(mid - 1.9)];
      Z.set(a.x - b.x, a.y - b.y, a.z - b.z).normalize();
      X.set(Z.z, 0, -Z.x).normalize();
      Y.crossVectors(Z, X);
      g.matrixAutoUpdate = false;
      const sway = Math.sin(this.t * 6 + i) * 0.05;
      g.matrix
        .makeBasis(X, Y, Z)
        .setPosition((a.x + b.x) / 2, (a.y + b.y) / 2 + sway, (a.z + b.z) / 2);
      g.matrixWorldNeedsUpdate = true;
      return g.matrix;
    });
    const STEP = 1.9;
    const M = new THREE.Matrix4(),
      Q = new THREE.Quaternion(),
      S = new THREE.Vector3(),
      UP = new THREE.Vector3(0, 1, 0),
      D = new THREE.Vector3(),
      O = new THREE.Vector3();
    const bone = (
      n: number,
      a: THREE.Vector3,
      b: THREE.Vector3,
      thick: number,
    ) => {
      D.subVectors(a, b);
      const l = D.length();
      Q.setFromUnitVectors(UP, D.divideScalar(l || 1));
      M.compose(
        O.addVectors(a, b).multiplyScalar(0.5),
        Q,
        S.set(thick, l, thick),
      );
      this.bones.setMatrixAt(n, M);
    };
    this.legs.forEach((l, n) => {
      // Two thirds of a step it stands on the rail, the rest it swings forward.
      const c = (((this.s / (STEP * 1.5) + l.phase) % 1) + 1) % 1;
      const down = c < 0.667;
      const f = down ? 0.5 - c / 0.667 : -0.5 + (c - 0.667) / 0.333;
      const lift = down ? 0 : Math.sin(((c - 0.667) / 0.333) * Math.PI) * 0.75;
      const m = bases[l.car];
      const foot = new THREE.Vector3(
        l.side * GAUGE,
        0.16 + lift,
        l.along + f * STEP,
      ).applyMatrix4(m);
      const knee = new THREE.Vector3(
        l.side * 2.35,
        2.35 + lift * 0.55,
        l.along + f * STEP * 0.55 + 0.25,
      ).applyMatrix4(m);
      const hip = new THREE.Vector3(
        l.side * 0.9,
        HIP + 0.1,
        l.along,
      ).applyMatrix4(m);
      bone(n * 2, hip, knee, 1.05);
      bone(n * 2 + 1, knee, foot, 0.85);
      M.makeScale(1, 1, 1).setPosition(knee);
      this.feet.setMatrixAt(n * 2, M);
      M.makeScale(1.05, 0.7, 1.05).setPosition(foot);
      this.feet.setMatrixAt(n * 2 + 1, M);
    });
    this.bones.instanceMatrix.needsUpdate =
      this.feet.instanceMatrix.needsUpdate = true;
    // Lightning, now and then, always inside the jar.
    const beat = Math.floor(this.t * 9);
    const strike = dice(beat * 1.7) > 0.62 ? 1 : 0;
    this.flash.color
      .set("#50628f")
      .lerp(new THREE.Color("#d9efff"), 0.12 + strike * 0.75);
    this.bolt.intensity = (10 + strike * 70) * (0.35 + night * 0.65);
    this.storm.forEach((m, i) => {
      const a = this.t * (1.1 + dice(i) * 0.7) + i * 2.1;
      m.position.set(
        Math.cos(a) * 0.75,
        HIP + 2.55 + Math.sin(a * 0.7 + i) * 0.55,
        Math.sin(a) * 0.75,
      );
    });
    this.spark.visible = strike > 0;
    if (strike) {
      const p = this.spark.geometry.getAttribute(
        "position",
      ) as THREE.BufferAttribute;
      for (let b = 0; b < 3; b++) {
        const a = dice(beat + b * 9) * 7;
        let q: V3 = [Math.cos(a) * 0.4, HIP + 2.5, Math.sin(a) * 0.4];
        for (let i = 0; i < 6; i++) {
          const r: V3 = [
            q[0] + (dice(beat * 3 + i + b * 11) - 0.4) * 0.5 * Math.cos(a),
            q[1] - 0.27,
            q[2] + (dice(beat * 5 + i + b * 13) - 0.4) * 0.5 * Math.sin(a),
          ];
          p.setXYZ(b * 12 + i * 2, ...q);
          p.setXYZ(b * 12 + i * 2 + 1, ...r);
          q = r;
        }
      }
      p.needsUpdate = true;
    }
    // It breathes out small clouds.
    for (const p of this.smoke) {
      p.age += dt * 0.28;
      if (p.age >= 1) {
        p.age %= 1;
        const o = rail(this.s - 3);
        p.x = o.x + (dice(this.t) - 0.5);
        p.y = o.y + HIP + 3.4;
        p.z = o.z + (dice(this.t + 3) - 0.5);
      }
      p.y += dt * 1.3;
      p.x += dt * 0.5;
      p.size = 1.4 + p.age * 5;
      p.alpha = 0.55 * Math.min(1, p.age * 8) * (1 - p.age);
    }
  }
}
