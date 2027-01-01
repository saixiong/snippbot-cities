/** What catches the lava and carries it: the fall, the troughs and their pillars, the gantry with its two wheels. */
import * as THREE from "three";
import { choose, dice, mix, type P3 } from "./base";
import { Kit, type V3 } from "./kit";
import {
  HEART,
  LIP,
  RUNS,
  SPOUTS,
  TROUGHS,
  troughNear,
  type Run,
} from "./lava";
import { AVENUES, PILLARS } from "./plan";
import { shade } from "./rock";
import {
  at as onStone,
  BED,
  FALL_TOP,
  GANTRY,
  ground,
  hole,
  rim,
  RING,
  ROOF,
  SPOTS,
  WHEEL,
  WHEELS,
  LEAN,
} from "./stone";
import {
  angleOf,
  drawHolds,
  drawShaft,
  drawWheel,
  hubOf,
  poseOf,
  shaft,
  type Held,
  type Shaft,
} from "./trains";
import { HASH, type Stuffs, type Weather } from "./stuff";

export const IRON = "#6a5d5a";
export const RUST = "#8a5236";
export const BRASS = "#e0a24e";
export const COPPER = "#c4713e";
export const VERDIGRIS = "#4f9a8a";
const TAU = Math.PI * 2;

// ── the lava itself ──────────────────────────────────────────────────
/** Seconds a change takes from one machine to the next. */
const STEP = 0.35;
/** One mesh for all runs. `heat` is a number for each, so that one arm can go dark while the others flow. */
export class Flow {
  mesh: THREE.Mesh;
  /** for each run, how hot it is now and shall be */
  private now: Float32Array;
  private to: Float32Array;
  /** in how many seconds a change gets to a run, and what is left of that */
  private far: number[];
  private wait: number[];
  tex: THREE.DataTexture;
  constructor(w: Weather) {
    const pos: number[] = [];
    const nor: number[] = [];
    // along it, across it, which run, and what kind: 0 in a trough, 1 falling, 2 thin
    const own: number[] = [];
    const add = (
      v: V3[],
      n: V3[],
      a: [number, number][],
      run: number,
      kind: number,
    ) => {
      for (const i of [0, 1, 2, 0, 2, 3]) {
        pos.push(...v[i]);
        nor.push(...n[i]);
        own.push(...a[i], run, kind);
      }
    };
    RUNS.forEach((r, n) => (this.lay(r, n, add), 0));
    // What the two chutes take out of the fall and pour into the buckets.
    WHEELS.forEach((w, i) => {
      const n = RUNS.findIndex(
        (r) => r.id === `fall to dipper-${i ? "right" : "left"}`,
      );
      const r = { ...RUNS[n], id: "chute", wide: 0.95 };
      const pts = chute(w);
      const [x, y, z] = pts[1];
      this.lay({ ...r, kind: "trough", pts }, n, add);
      const out = x + Math.sign(w.x) * 0.5;
      const pours: P3[] = [
        [x, y, z],
        [out, y - 0.9, z],
        [out + Math.sign(w.x) * 0.15, y - 3.4, z],
      ];
      this.lay({ ...r, kind: "fall", wide: 0.62, pts: pours }, n, add);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("own", new THREE.Float32BufferAttribute(own, 4));
    this.now = new Float32Array(RUNS.length).fill(1);
    this.to = new Float32Array(RUNS.length).fill(1);
    const steps = new Map([["fall", 0]]);
    for (let grew = true; grew; ) {
      grew = false;
      for (const r of RUNS)
        if (steps.has(r.from) && !steps.has(r.to)) {
          steps.set(r.to, steps.get(r.from)! + 1);
          grew = true;
        }
    }
    this.far = RUNS.map((r) => (steps.get(r.from) ?? 0) * STEP);
    this.wait = RUNS.map(() => 0);
    this.tex = new THREE.DataTexture(
      this.now,
      RUNS.length,
      1,
      THREE.RedFormat,
      THREE.FloatType,
    );
    this.tex.needsUpdate = true;
    const m = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: true,
      uniforms: {
        uTime: w.time,
        uHeat: { value: this.tex },
        uMany: { value: RUNS.length },
        uSurge: w.fall,
      },
      vertexShader: `attribute vec4 own; varying vec4 vOwn; varying vec3 vP; varying vec3 vN; varying vec3 vV; varying float vHeat; uniform sampler2D uHeat; uniform float uMany,uTime;
        void main(){ vOwn=own; vP=position; vHeat=texture2D(uHeat,vec2((own.z+.5)/uMany,.5)).r;
          vec3 p=position; if(own.w>.5) p+=normal*(sin(own.x*.35-uTime*7.+own.y*9.)*.05+sin(own.x*.9-uTime*11.)*.03)*own.w;
          vec4 v=modelViewMatrix*vec4(p,1.); vN=normalMatrix*normal; vV=-v.xyz; gl_Position=projectionMatrix*v; }`,
      fragmentShader: `varying vec4 vOwn; varying vec3 vP,vN,vV; varying float vHeat; uniform float uTime,uSurge;${HASH}
        void main(){ float falls=step(.5,vOwn.w); float speed=mix(1.5,9.,falls);
          vec2 q=vec2(vOwn.y*mix(1.6,5.,falls),vOwn.x*mix(.5,.09,falls)-uTime*speed*mix(.5,.09,falls));
          float n=fbm(q*vec2(1.,1.)); float m=fbm(q*vec2(2.7,2.3)+7.);
          float crust=smoothstep(.36,.62,n*.62+m*.44);
          float face_=abs(dot(normalize(vN),normalize(vV)));
          float core=falls>.5?mix(.55,1.,face_):1.-.45*pow(abs(vOwn.y*2.-1.),3.);
          vec3 c=mix(vec3(.62,.07,.012),vec3(1.,.33,.05),crust); c=mix(c,vec3(1.,.74,.26),smoothstep(.55,1.,crust*core+m*.22));
          c*=(.72+.5*core*crust)*mix(.85,1.15,uSurge);
          vec3 cold=mix(vec3(.05,.045,.05),vec3(.12,.1,.1),m); cold+=vec3(.5,.06,.01)*smoothstep(.7,.8,m)*vHeat*2.;
          c=mix(cold,c,smoothstep(.1,.42,vHeat)*(falls>.5?1.:1.-smoothstep(vHeat*1.05,vHeat*1.05+.16,abs(vOwn.y*2.-1.)+(n-.5)*.3*(1.-vHeat))*step(vHeat,.97)));
          // With less of it a channel shows crust along its sides, and what falls is ragged.
          float thin=smoothstep(.02,.95,vHeat); 
          float a=falls>.5?smoothstep(.02,.25,vHeat)*mix(smoothstep(.5-thin*.5,.62-thin*.5,m),1.,thin):1.; if(a<.02) discard;
          gl_FragColor=vec4(c,a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.name = "lava";
    this.mesh.frustumCulled = false;
  }
  private lay(
    r: Run,
    n: number,
    add: (
      v: V3[],
      n: V3[],
      a: [number, number][],
      run: number,
      kind: number,
    ) => void,
  ) {
    const free = r.kind === "fall" || r.kind === "waste" || r.kind === "pipe";
    let gone = 0;
    const side = (i: number): [number, number] => {
      const [a, b] = [
        r.pts[Math.max(0, i - 1)],
        r.pts[Math.min(r.pts.length - 1, i + 1)],
      ];
      const l = Math.hypot(b[0] - a[0], b[2] - a[2]);
      return l < 1e-4 ? [1, 0] : [(b[2] - a[2]) / l, -(b[0] - a[0]) / l];
    };
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [p, q] = [r.pts[i], r.pts[i + 1]];
      const long = Math.hypot(...p.map((v, k) => q[k] - v));
      const flat = Math.hypot(q[0] - p[0], q[2] - p[2]);
      const [u0, u1] = [gone, gone + long];
      gone = u1;
      if (free || flat < long * 0.35) {
        // A round stream. The great one is ragged and widens a little on its way down.
        const S = r.wide > 2 ? 22 : r.wide > 0.5 ? 10 : 6;
        const R = (k: number) =>
          r.wide * (r.id === "the fall" ? 1 + (k / r.pts.length) * 0.35 : 1);
        const [w0, w1] = [R(i), R(i + 1)];
        for (let s = 0; s < S; s++) {
          const [a, b] = [(s / S) * TAU, ((s + 1) / S) * TAU];
          const at = (c: P3, w: number, t: number): V3 => [
            c[0] + Math.cos(t) * w,
            c[1],
            c[2] + Math.sin(t) * w * (r.wide > 2 ? 0.8 : 1),
          ];
          const N = (t: number): V3 => [Math.cos(t), 0, Math.sin(t)];
          add(
            [at(p, w0, a), at(p, w0, b), at(q, w1, b), at(q, w1, a)],
            [N(a), N(b), N(b), N(a)],
            ...([
              [
                [u0, s / S],
                [u0, (s + 1) / S],
                [u1, (s + 1) / S],
                [u1, s / S],
              ],
              n,
              1,
            ] as const as [[number, number][], number, number]),
          );
        }
        continue;
      }
      // The surface in a trough. Neighbours share their corners, so there is no gap on a bend.
      const [a, b] = [side(i), side(i + 1)];
      const w = r.wide;
      add(
        [
          [p[0] - a[0] * w, p[1], p[2] - a[1] * w],
          [p[0] + a[0] * w, p[1], p[2] + a[1] * w],
          [q[0] + b[0] * w, q[1], q[2] + b[1] * w],
          [q[0] - b[0] * w, q[1], q[2] - b[1] * w],
        ],
        [
          [0, 1, 0],
          [0, 1, 0],
          [0, 1, 0],
          [0, 1, 0],
        ],
        [
          [u0, 0],
          [u0, 1],
          [u1, 1],
          [u1, 0],
        ],
        n,
        0,
      );
    }
  }
  /** How much each run carries from now on. It creeps down from the fall, or goes dark. */
  set(share: ReadonlyMap<string, number>) {
    RUNS.forEach((r, i) => {
      const to = Math.fround(share.get(r.id) ?? 0);
      if (to !== this.to[i]) this.wait[i] = this.far[i];
      this.to[i] = to;
    });
  }
  /** Nought seconds is all of it at once. */
  move(dt: number) {
    let on = false;
    for (let i = 0; i < this.now.length; i++) {
      const d = this.to[i] - this.now[i];
      if (!dt) this.wait[i] = 0;
      if ((this.wait[i] -= dt) > 0) continue;
      if (!d) continue;
      // All the way, or what is shut would creep on for ever.
      if (!dt || Math.abs(d) < 0.002) this.now[i] = this.to[i];
      else this.now[i] += d * (1 - Math.exp(-dt * 1.6));
      on = true;
    }
    if (on) this.tex.needsUpdate = true;
  }
  heat(id: string) {
    return this.now[RUNS.findIndex((r) => r.id === id)];
  }
  /** How much a machine gets: as hot as the lava that goes through it. What lives on the shafts turns with the wheels. */
  power(id: string) {
    const i = RUNS.findIndex(
      (r) => r.kind === "through" && r.of === id && id !== "dippers",
    );
    return i < 0
      ? this.heat("fall to dipper-left") * 0.5 +
          this.heat("fall to dipper-right") * 0.5
      : this.now[i];
  }
  destroy() {
    this.tex.dispose();
  }
}

// ── troughs and pillars ──────────────────────────────────────────────
/** An open channel of riveted iron along points: its floor, both sides, and a band every few steps. */
export function channel(
  k: Kit,
  pts: readonly P3[],
  wide: number,
  col = IRON,
  band = RUST,
) {
  const side = (i: number): [number, number] => {
    const [a, b] = [
      pts[Math.max(0, i - 1)],
      pts[Math.min(pts.length - 1, i + 1)],
    ];
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    return [(b[2] - a[2]) / l, -(b[0] - a[0]) / l];
  };
  const [w, t] = [wide + 0.02, 0.2];
  // Across: outside at the top, down, under, up, and inside again.
  const cut: [number, number][] = [
    [-w - t, 0.42],
    [-w - t, -0.5],
    [w + t, -0.5],
    [w + t, 0.42],
    [w, 0.42],
    [w, -0.2],
    [-w, -0.2],
    [-w, 0.42],
  ];
  const at = (i: number): V3[] => {
    const [x, y, z] = pts[i];
    const [a, b] = side(i);
    return cut.map(([o, h]) => [x + a * o, y + h, z + b * o]);
  };
  for (let i = 0; i < pts.length - 1; i++) {
    const [p, q] = [at(i), at(i + 1)];
    for (let c = 0; c < cut.length; c++) {
      const d = (c + 1) % cut.length;
      k.quad(
        "metal",
        [p[c], q[c], q[d], p[d]],
        c > 3 ? shade(col, 1.25) : shade(col, 0.92 + (i % 3) * 0.06),
      );
    }
    if (i % 4 === 2) {
      const [a, b] = side(i);
      const [x, y, z] = pts[i];
      const o = w + t + 0.09;
      k.beam(
        "metal",
        [x - a * o, y + 0.5, z - b * o],
        [x - a * o, y - 0.62, z - b * o],
        0.1,
        band,
        4,
      );
      k.beam(
        "metal",
        [x + a * o, y + 0.5, z + b * o],
        [x + a * o, y - 0.62, z + b * o],
        0.1,
        band,
        4,
      );
      k.beam(
        "metal",
        [x - a * o, y - 0.62, z - b * o],
        [x + a * o, y - 0.62, z + b * o],
        0.12,
        band,
        4,
      );
    }
  }
  for (const [i, back] of [
    [0, true],
    [pts.length - 1, false],
  ] as const) {
    const e = at(i);
    const l = [e[0], e[1], e[2], e[3]];
    void back;
    k.quad("metal", [l[1], l[2], e[5], e[6]], col);
  }
}
/** A pipe that is open to the outside, with a band here and there: what runs in it can be seen all the way. */
function gutter(k: Kit, pts: readonly P3[], r: number) {
  const N = 6;
  const out = new THREE.Vector3(pts[0][0], 0, pts[0][2]).normalize();
  const ring = (i: number, from: number, to: number, wide: number): V3[] => {
    const [a, b] = [
      pts[Math.max(0, i - 1)],
      pts[Math.min(pts.length - 1, i + 1)],
    ];
    const way = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    way.normalize();
    // Its open side looks away from the stone, and up where it lies flat.
    const open = out.clone().setY(0.8);
    open.addScaledVector(way, -open.dot(way)).normalize();
    const side = new THREE.Vector3().crossVectors(open, way);
    return Array.from({ length: N + 1 }, (_, s) => {
      const q = mix(from, to, s / N);
      const v = open
        .clone()
        .multiplyScalar(Math.cos(q) * wide)
        .addScaledVector(side, Math.sin(q) * wide);
      return [pts[i][0] + v.x, pts[i][1] + v.y, pts[i][2] + v.z];
    });
  };
  const [from, to] = [Math.PI * 0.45, Math.PI * 1.55];
  for (let i = 0; i < pts.length - 1; i++) {
    for (const [wide, tone] of [
      [r, shade(RUST, 0.9)],
      [r - 0.1, shade(RUST, 1.2)],
    ] as const) {
      const [p, q] = [ring(i, from, to, wide), ring(i + 1, from, to, wide)];
      for (let s = 0; s < N; s++) {
        const four: V3[] = [p[s], q[s], q[s + 1], p[s + 1]];
        k.quad(
          "metal",
          (wide === r ? four : [...four].reverse()) as [V3, V3, V3, V3],
          tone,
        );
      }
    }
    const hoop = ring(i, 0, TAU, r + 0.08);
    for (let s = 0; s < N; s++)
      k.beam("metal", hoop[s], hoop[s + 1], 0.09, BRASS, 4);
  }
}
/** Where the gate of a tap stands: on the branch, clear of the wall of the trough it comes from; and how steep that is. */
export const gateOf = (r: Run): [at: P3, turn: number, fall: number] => {
  let left = troughNear(r.pts[0][0], r.pts[0][2]).run.wide + 0.75;
  let i = 0;
  for (; i < r.pts.length - 2; i++) {
    const [p, q] = [r.pts[i], r.pts[i + 1]];
    const l = Math.hypot(q[0] - p[0], q[2] - p[2]);
    if (left <= l) break;
    left -= l;
  }
  const [p, q] = [r.pts[i], r.pts[i + 1]];
  const f = Math.min(1, left / (Math.hypot(q[0] - p[0], q[2] - p[2]) || 1));
  return [
    p.map((v, j) => mix(v, q[j], f)) as P3,
    Math.atan2(q[0] - p[0], q[2] - p[2]),
    Math.atan2(p[1] - q[1], Math.hypot(q[0] - p[0], q[2] - p[2])),
  ];
};
export function carriers(k: Kit) {
  for (const r of TROUGHS) channel(k, r.pts, r.wide);
  for (const r of RUNS)
    if (r.kind === "tap") {
      channel(k, r.pts.slice(0, -1), r.wide, COPPER, BRASS);
      // A gate where it leaves the trough: a plate, a screw that lifts it, and a round handle for whoever turns that.
      // It stands square to the branch, however steep that is.
      const [c, turn, fall] = gateOf(r);
      const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
      const G = (a: number, up: number, on = 0): V3 => {
        const h = up * Math.sin(fall) + on * Math.cos(fall);
        return [c[0] + cos * a + sin * h, c[1] + up * Math.cos(fall) - on * Math.sin(fall), c[2] - sin * a + cos * h]; // prettier-ignore
      };
      const w = r.wide + 0.1;
      for (const s of [-1, 1])
        k.beam("metal", G(s * w, -0.1), G(s * w, 0.95), 0.06, IRON, 4);
      k.beam("metal", G(-w, 0.92), G(w, 0.92), 0.06, IRON, 4);
      const e = r.wide + 0.08;
      for (const s of [-1, 1])
        k.quad("metal", [G(-e * s, -0.07, 0.03 * s), G(e * s, -0.07, 0.03 * s), G(e * s, 0.36, 0.03 * s), G(-e * s, 0.36, 0.03 * s)], RUST); // prettier-ignore
      k.quad("metal", [G(-e, 0.36, 0.03), G(e, 0.36, 0.03), G(e, 0.36, -0.03), G(-e, 0.36, -0.03)], RUST); // prettier-ignore
      k.beam("metal", G(0, 0.3), G(0, 1.24), 0.045, IRON, 4);
      const H = (n: number): V3 =>
        G(Math.cos((n * TAU) / 12) * 0.3, 1.2, Math.sin((n * TAU) / 12) * 0.3);
      for (let n = 0; n < 12; n++)
        k.beam("gold", H(n), H(n + 1), 0.05, BRASS, 4);
      for (const n of [0, 2, 4]) k.beam("gold", H(n), H(n + 6), 0.03, BRASS, 4); // prettier-ignore
    } else if (r.kind === "pipe" && r.from === "sluice") {
      gutter(k, r.pts, r.wide + 0.24);
      // Over the rim it hangs on the edge: a post where it goes out, and two brackets let into the rock.
      const [p, q] = [r.pts[1], r.pts[2]];
      for (const [t, up] of [
        [0.02, 0],
        [0.6, 0.7],
        [0.95, 0.7],
      ]) {
        const c = p.map((v, i) => mix(v, q[i], t)) as P3;
        const a = Math.atan2(c[0], c[2]);
        const d = rim(a) - 0.6;
        const [x, z] = [Math.sin(a) * d, Math.cos(a) * d];
        const y = up ? c[1] - up : ground(x, z) - 0.2;
        k.beam("metal", c, [x, y, z], 0.13, IRON, 5);
        if (up) k.beam("metal", c, [x, c[1] + 0.5, z], 0.1, RUST, 4);
      }
    }
  for (const [i, p] of PILLARS.entries()) {
    const h = p.top - p.y;
    const tone = choose(["#6b5d58", "#5d5458", "#76614f"], i);
    k.lathe(
      "metal",
      ...([p.x, p.y - 1, p.z] as const),
      [
        [0.72, 0],
        [0.72, 1.5],
        [0.4, 2],
        [0.3, h - 0.6],
        [0.9, h + 0.85],
        [0.9, h + 1],
        [0, h + 1],
      ],
      8,
      tone,
    );
    if (h > 9)
      for (let y = 4; y < h - 2; y += 3.4)
        k.hoop("metal", p.x, p.y + y, p.z, 0.42, 0.09, RUST, false, 8);
  }
  // Spouts under the front edge.
  for (const [x, y, z] of SPOUTS)
    k.lathe(
      "metal",
      x,
      y - 0.7,
      z,
      [
        [0.62, 0],
        [0.5, 0.5],
        [0.66, 1.2],
        [0, 1.2],
      ],
      8,
      RUST,
    );
  // Where a workshop's drain leaves the stone: a short pipe end, black with use.
  for (const r of RUNS)
    if (r.kind === "waste" && r.wide < 0.2) {
      const [x, y, z] = r.pts[0];
      k.lathe(
        "metal",
        x,
        y - 0.5,
        z,
        [
          [0.4, 0],
          [0.32, 0.6],
          [0.32, 3.4],
        ],
        7,
        "#4a3f42",
      );
    }
}

/** An open lattice of beams between two points: both sides, and braces. */
export function truss(
  k: Kit,
  a: V3,
  b: V3,
  wide: number,
  high: number,
  col = IRON,
  step = 3,
  r = 0.14,
) {
  const [dx, dy, dz] = a.map((v, i) => b[i] - v);
  const flat = Math.hypot(dx, dz) || 1;
  const n = Math.max(2, Math.round(Math.hypot(dx, dy, dz) / step));
  const at = (t: number, s: number, h: number): V3 => [
    a[0] + dx * t + (dz / flat) * s * wide * 0.5,
    a[1] + dy * t + h * high,
    a[2] + dz * t - (dx / flat) * s * wide * 0.5,
  ];
  for (const s of [-1, 1]) {
    for (const h of [0, 1])
      k.beam("metal", at(0, s, h), at(1, s, h), r * 1.25, col, 5);
    for (let i = 0; i < n; i++) {
      const [t, u] = [i / n, (i + 1) / n];
      k.beam(
        "metal",
        at(t, s, i % 2),
        at(u, s, 1 - (i % 2)),
        r * 0.8,
        shade(col, 1.12),
        4,
      );
      k.beam("metal", at(t, s, 0), at(t, s, 1), r * 0.8, col, 4);
    }
  }
  for (let i = 0; i <= n; i++) {
    k.beam("metal", at(i / n, -1, 1), at(i / n, 1, 1), r * 0.8, col, 4);
    k.beam("metal", at(i / n, -1, 0), at(i / n, 1, 0), r * 0.8, col, 4);
  }
}
/** Over the inner side of a bucket wheel: from inside the fall down to where it pours into the buckets. */
const chute = (w: { x: number; y: number }): P3[] => {
  const s = -Math.sign(w.x);
  return [
    [w.x + s * 15.9, w.y + 13.6, 0],
    [w.x + s * 12.9, w.y + 11, 0],
  ];
};
/** Four lattice towers at the hole, two bridges between them, and the catcher over it all. */
export function gantry(k: Kit) {
  const top = WHEELS[0].y;
  for (const [n, [x, y, z]] of GANTRY.entries()) {
    const high = top + 4.6 - y;
    const s = 1.9;
    const lean = 0.62;
    const P = (i: number, j: number, h: number): V3 => {
      const f = mix(1, lean, h / high);
      return [x + i * s * f, y - 1 + h, z + j * s * 0.62 * f];
    };
    k.box("metal", x, y - 1.4, z, 4.7, 2, 3.3, "#574b4a");
    const steps = 9;
    for (const [i, j] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      k.beam("metal", P(i, j, 0), P(i, j, high), 0.26, RUST, 5);
      const [i2, j2] = [j, -i]; // the next corner round
      void i2;
      for (let q = 0; q < steps; q++) {
        const [h0, h1] = [(q / steps) * high, ((q + 1) / steps) * high];
        const c: [number, number] = [-j2 === 0 ? i : i, j];
        const d: [number, number] =
          i === -1 && j === -1
            ? [1, -1]
            : i === 1 && j === -1
              ? [1, 1]
              : i === 1
                ? [-1, 1]
                : [-1, -1];
        k.beam("metal", P(...c, h0), P(...d, h1), 0.11, IRON, 4);
        k.beam("metal", P(...c, h1), P(...d, h1), 0.13, IRON, 4);
      }
    }
    // A lid on its four posts, a mast on that, and the lamp.
    k.box("metal", x, y - 1.05 + high, z, 2.9, 0.24, 2, "#574b4a");
    k.beam("metal", [x, y - 0.9 + high, z], [x, y + high + 0.3, z], 0.12, IRON, 5); // prettier-ignore
    k.ball("glow", x, y + high + 0.6, z, 0.5, n % 2 ? "#ffb15a" : "#ff7a4a", 8);
  }
  for (const z of [-5, 5])
    truss(
      k,
      [-39, top - 1.3, z],
      [39, top - 1.3, z],
      1.1,
      2.8,
      "#7a5b4c",
      2.8,
      0.18,
    );
  for (const w of WHEELS) {
    const pts = chute(w);
    channel(k, pts, 0.95);
    const [, [x, y]] = pts;
    const s = Math.sign(w.x);
    for (const z of [-1.25, 1.25])
      for (const [on, to] of [
        [0, 0.6],
        [-0.7, 5.6],
      ])
        k.beam(
          "metal",
          [x + s * on, y - 0.4 - on * 0.6, z],
          [x + s * to, top + 1.4, z * 4],
          0.16,
          RUST,
          5,
        );
  }
  // A second storey holds the lip.
  for (const x of [-7.5, 7.5]) {
    truss(
      k,
      [x, top + 1.4, -6.5],
      [x, LIP[1] + 1, -6.5],
      0.9,
      0.9,
      "#7a5b4c",
      2.6,
    );
    k.beam(
      "metal",
      [x, LIP[1] + 1, -6.5],
      [x * 0.3, LIP[1] - 1, -3.4],
      0.24,
      RUST,
      5,
    );
    k.beam(
      "metal",
      [x, LIP[1] - 8, -6.5],
      [x * 2.6, top + 1.5, -5],
      0.2,
      IRON,
      5,
    );
  }
  truss(
    k,
    [-9, LIP[1] + 1, -6.5],
    [9, LIP[1] + 1, -6.5],
    1,
    1.2,
    "#7a5b4c",
    2.4,
  );
  // The lip: a scoop of black iron, open to the fall.
  k.lathe(
    "metal",
    ...([0, LIP[1] - 1.5, LIP[2] - 0.6] as const),
    [
      [0.5, 0],
      [1.7, 0.7],
      [2.4, 2.4],
      [2.6, 2.4],
      [1.9, 0.5],
      [0.8, -0.3],
    ],
    14,
    "#7d6258",
  );
}
// ── from the fall to the streets ─────────────────────────────────────
/** Up, for whatever leans with the stone. */
export const UP: P3 = (() => {
  const l = Math.hypot(1, LEAN);
  return [0, 1 / l, LEAN / l];
})();
const DOWN: P3 = [0, -1, 0];
const RIM = RING.r + 0.5;
const COGS = 168;
/** How big a wheel with so many of the Crown Wheel's teeth is. */
const pinion = (teeth: number) => (RIM * teeth) / COGS;
/** A point beside the Crown Wheel, so far from its middle and so far over it. */
const byCrown = (turn: number, r: number, up = 0): P3 => {
  const [x, z] = [Math.sin(turn) * r, Math.cos(turn) * r];
  return [x, RING.y + 1.4 - UP[2] * z + UP[1] * up, UP[1] * z + UP[2] * up];
};
/** Rock of the hole's wall, that far under the street. */
const wall = (a: number, y: number, deep = 0.5): P3 => {
  const d = hole(a) + deep;
  return [Math.sin(a) * d, y, Math.cos(a) * d];
};
/** The posts of a tower of the gantry that look to the hole, at some height. */
const tower = (i: number, j: number, y: number, out = -1): P3 => {
  const g = GANTRY.find((p) => p[0] * i > 0 && p[2] * j > 0)!;
  const f = mix(1, 0.62, (y - g[1] + 1) / (WHEELS[0].y + 4.6 - g[1]));
  return [g[0] + i * out * 1.9 * f, y, g[2] + j * 1.178 * f];
};
/** Who gives a shaft its pace: one of the two wheels, the Crown Wheel, or the engine that lets the streets have it. */
type Drive = 0 | 1 | "ring" | "line";
export const DRIVES: Record<string, Drive> = {};
/** Wheels that meet besides the one that drives: both great wheels turn the Crown Wheel. */
export const ALSO: [string, number, string, number][] = [];
/** Where the line shaft of each avenue begins, and where its first point over the street is. */
export const LINES: { turn: number; from: P3; to: P3 }[] = [];
/**
 * From the two wheels under the fall to the shafts over the streets. Each great wheel carries a gear behind the
 * bridge of the gantry; an idler and a small wheel hang on the same bridge, a pair of cones takes the turn down
 * along the tower, and a pinion turns the Crown Wheel. Before each avenue a riser takes it up to the street again.
 */
export const CITY: readonly Shaft[] = (() => {
  const all: Shaft[] = [];
  const put = (drive: Drive, s: Parameters<typeof shaft>[1]) => {
    all.push(shaft(all, s));
    DRIVES[s.id] = drive;
    return all[all.length - 1];
  };
  const Y = WHEELS[0].y;
  const [big, small, cone] = [5.54, 0.95, 0.9];
  const back = -6.7;
  // The bridge at the back: its two chords.
  const bridge = (x: number, on: number): Held => ({
    on,
    to: [
      [x, Y - 1.3, -5],
      [x, Y + 1.5, -5],
    ],
    r: 0.2,
  });
  const nine = pinion(9);
  for (const [n, w] of WHEELS.entries()) {
    const i = Math.sign(w.x);
    const side = n ? "right" : "left";
    // Down by the tower, at the end of the bridge that is away from the trough.
    const foot = Math.PI + i * -Math.acos(8.3 / UP[1] / (RIM + nine));
    const P = byCrown(foot, RIM + nine);
    const J = byCrown(foot, RIM + nine, 2);
    const plane = J[2] + cone;
    put(n as Drive, {
      id: `${side} wheel`,
      at: [w.x, Y, 0],
      axis: [0, 0, 1],
      span: [back - 0.4, 6.4],
      thick: 0.9,
      wheels: [
        { kind: "buckets", on: 0, r: WHEEL },
        { kind: "gear", on: back, r: big, teeth: 48, thick: 0.3, spokes: 8 },
      ],
      held: [
        bridge(w.x, -5),
        {
          on: 5,
          to: [
            [w.x, Y - 1.3, 5],
            [w.x, Y + 1.5, 5],
          ],
          r: 0.2,
        },
      ],
      link: {
        how: "lava",
        run: `fall to dipper-${side}`,
        touch: [w.x - i * WHEEL, Y, 0],
        push: DOWN,
        pace: 0.16,
      },
    });
    const far = Math.abs(J[0]) - Math.abs(w.x);
    const idle = (far - big - small) / 2;
    const x1 = w.x + i * (big + idle);
    put(n as Drive, {
      id: `${side} idler`,
      at: [x1, Y, 0],
      axis: [0, 0, 1],
      span: [back - 0.4, -4.4],
      thick: 0.3,
      wheels: [
        {
          kind: "gear",
          on: back,
          r: idle,
          teeth: Math.round((idle * 48) / big),
          thick: 0.26,
          col: COPPER,
        },
      ],
      held: [bridge(x1, -5)],
      link: { how: "teeth", by: `${side} wheel`, its: 1, mine: 0 },
    });
    put(n as Drive, {
      id: `${side} corner`,
      at: [J[0], Y, 0],
      axis: [0, 0, 1],
      span: [plane - 0.1, -4.4],
      thick: 0.24,
      wheels: [
        { kind: "gear", on: back, r: small, teeth: 8, thick: 0.26 },
        { kind: "bevel", on: plane, r: cone, teeth: 12 },
      ],
      held: [bridge(J[0], -5)],
      link: { how: "teeth", by: `${side} idler`, its: 0, mine: 0 },
    });
    // The right one takes the turn from above and the left one from below, or they would pull against each other.
    const cut = Y + (n ? cone : -cone);
    const stands = (y: number, j: number): Held => ({
      on: y - J[1],
      to: [tower(i, -1, y - 1.2), tower(i, -1, y + 1.6, j)],
      r: 0.17,
    });
    put(n as Drive, {
      id: `${side} drop`,
      at: J,
      axis: [0, 1, 0],
      span: [0, cut - J[1] + 0.3],
      thick: 0.26,
      wheels: [{ kind: "bevel", on: cut - J[1], r: cone, teeth: 12 }],
      held: [
        ...[Y - 6, Y - 15, Y - 24].map((y) => stands(y, 1)),
        { on: 1.2, to: [wall(foot, J[1] + 0.6)], r: 0.22 },
      ],
      link: { how: "teeth", by: `${side} corner`, its: 1, mine: 0 },
    });
    put("ring", {
      id: `${side} foot`,
      at: P,
      axis: UP,
      span: [-0.7, 2],
      thick: 0.26,
      wheels: [{ kind: "gear", on: 0, r: nine, teeth: 9, thick: 0.4 }],
      held: [{ on: 0.95, to: [wall(foot, P[1] + 0.3)], r: 0.22 }],
      // When one great wheel gets less than the other, it is here that it slips.
      link: { how: "joint", by: `${side} drop`, slips: true },
      more: (k) => k.ball("metal", 0, 0, 2, 0.42, RUST, 8),
    });
    if (n) continue;
    // What it lies on: shoes on brackets, all the way round.
    put("ring", {
      id: "crown",
      at: [0, RING.y + 1.4, 0],
      axis: UP,
      span: [0, 0],
      thick: 0.2,
      wheels: [{ kind: "gear", on: 0, r: RIM, teeth: COGS }],
      held: [],
      link: { how: "teeth", by: "left foot", its: 0, mine: 0 },
    });
  }
  ALSO.push(["crown", 0, "right foot", 0]);
  {
    // So that its teeth go between the others'.
    const it = all.find((s) => s.id === "right foot")!;
    it.wheels[0].start = shaft(all, {
      ...it,
      link: { how: "teeth", by: "crown", its: 0, mine: 0 },
    }).wheels[0].start;
  }
  const seven = pinion(7);
  const [a0, a1] = [0.457, 0.914];
  for (const turn of AVENUES) {
    const a = (turn * Math.PI) / 180;
    const n: P3 = [Math.sin(a), 0, Math.cos(a)];
    const reach = (u: number): P3 => {
      const [x, z] = onStone(turn, u);
      return [x, ground(x, z) + 5.4, z];
    };
    // Where the line over the street begins; two avenues have a place at their head, and there it goes into its wall.
    const u = 0.045;
    const inPlace = (p: P3) =>
      SPOTS.find(
        (s) => s.room && Math.hypot(s.x - p[0], s.z - p[2]) < s.room + 2,
      );
    const s = inPlace(reach(u));
    const to: P3 = s
      ? [
          s.x - n[0] * 3.1,
          s.y + 5.7,
          s.z - n[2] * (s.id === "helm" ? 4.4 : 3.1),
        ]
      : reach(u);
    const y = to[1] + (s ? 0.6 : 0);
    // It leans as the ring does, so its foot is a little beside the avenue when its head is before it.
    const head = (t: number) => {
      const p = byCrown(t, RIM + seven);
      // Where it would cross the line, if both had no wheel: the cones of two bevels point there.
      const x = (y - p[1]) / UP[1];
      return { p, x, top: p.map((v, i) => v + UP[i] * x) as P3 };
    };
    let [lo, hi] = [a - 0.3, a + 0.3];
    for (let i = 0; i < 40; i++) {
      const m = (lo + hi) / 2;
      const { top } = head(m);
      if (top[0] * n[2] - top[2] * n[0] > 0) hi = m;
      else lo = m;
    }
    const { p, x, top } = head(lo);
    const way = to.map((v, i) => v - top[i]);
    const whole = Math.hypot(...way);
    const axis = way.map((v) => v / whole) as P3;
    // Two cones that touch: how far each sits from the point where the shafts would cross, whatever the angle is.
    const cos = UP.reduce((sum, v, i) => sum + v * axis[i], 0);
    const sin = Math.sqrt(1 - cos * cos);
    const h = x + (a1 + a0 * cos) / sin;
    const back = (a0 + a1 * cos) / sin;
    const from = top.map((v, i) => v + axis[i] * back) as P3;
    const long = whole - back;
    const t = Math.atan2(p[0], p[2]);
    const edge = ground(...onStone(turn, 0.01));
    const post = (over: number, side: number): P3 => {
      const d = hole(a) + 0.6;
      return [n[0] * d + n[2] * side, over, n[2] * d - n[0] * side];
    };
    put("ring", {
      id: `riser ${turn}`,
      at: p,
      axis: UP,
      span: [-0.7, h + 0.45],
      thick: 0.2,
      wheels: [
        { kind: "gear", on: 0, r: seven, teeth: 7, thick: 0.36 },
        { kind: "bevel", on: h, r: a0, teeth: 8 },
      ],
      held: [
        { on: 1.1, to: [wall(t, p[1] + 1.2)], r: 0.2 },
        {
          on: h * 0.52,
          to: [wall(a, Math.min(edge - 0.7, p[1] + h * 0.45))],
          r: 0.2,
        },
        { on: h - 1.9, to: [post(edge, 1.3), post(edge, -1.3)], r: 0.16 },
      ],
      link: { how: "teeth", by: "crown", its: 0, mine: 0 },
    });
    LINES.push({ turn, from, to });
    const up = (d: number): Held => {
      const c = hubOf({ at: from, axis }, d);
      const f = Math.max(hole(a) + 0.7, Math.hypot(c[0], c[2]) - 0.4);
      const g = (e: number): P3 => {
        const [x, z] = [n[0] * f + n[2] * e, n[2] * f - n[0] * e];
        return [x, ground(x, z) - 0.1, z];
      };
      return { on: d, to: [g(1.9), g(-1.9)], r: 0.13 };
    };
    const d0 = hole(a) + 0.9 - Math.hypot(from[0], from[2]);
    put("line", {
      id: `line ${turn}`,
      at: from,
      axis,
      span: [-0.1, long],
      thick: 0.17,
      wheels: [{ kind: "bevel", on: 0, r: a1, teeth: 16 }],
      held:
        s && s.id !== "helm"
          ? [up(d0)]
          : [up(d0), ...(long - d0 > 3.4 ? [up(long - 0.3)] : [])],
      link: { how: "teeth", by: `riser ${turn}`, its: 1, mine: 0 },
    });
  }
  return all;
})();
/** How fast the shafts over the streets turn, for the same step as `wheels` takes. */
export const LINE = Math.abs(CITY.find((s) => s.id === "line 45")!.rate);
/** Where the clutch of a line is, from its cone. */
const CLUTCH = 0.62;
/** What stands still and holds all that. */
export function holds(k: Kit) {
  for (const s of CITY) drawHolds(k, s);
  // The Crown Wheel slides on greased shoes of brass. Each has a corbel let into the wall of the hole.
  for (let i = 0; i < 14; i++) {
    const a = ((i + 0.37) / 14) * TAU;
    const [c, foot] = [
      byCrown(a, RING.r - 0.75, -1.12),
      byCrown(a, RING.r + 0.9, -2.2),
    ];
    const in_ = Math.atan2(foot[0], foot[2]);
    k.beam("metal", c, foot, 0.2, IRON, 5);
    k.beam("metal", foot, wall(in_, foot[1] - 0.6, 0.7), 0.3, IRON, 5);
    k.beam("metal", foot, wall(in_, foot[1] - 3.2, 0.7), 0.2, RUST, 5);
    k.beam(
      "metal",
      byCrown(a, RING.r - 1.5, -1.12),
      byCrown(a, RING.r, -1.12),
      0.3,
      BRASS,
      4,
    );
  }
}
/** The bucket wheels, the ring in the hole and all that takes their turn to the streets: as fast as their lava comes, and not at all when they are shut. */
export function wheels(stuffs: Stuffs) {
  const all: {
    group: THREE.Object3D;
    move(t: number, turn: number, on: number[]): void;
  }[] = [];
  WHEELS.forEach((w, n) => {
    const own = CITY.find((s) => s.id === `${n ? "right" : "left"} wheel`)!;
    const k = new Kit();
    const hot = new Kit();
    const N = 20;
    for (const z of [-1.5, 1.5]) {
      k.at(0, 0, z, 0, () => {
        k.hoop("metal", 0, 0, 0, WHEEL - 0.6, 0.34, RUST, true, 60);
        k.hoop("metal", 0, 0, 0, WHEEL - 3.4, 0.22, IRON, true, 60);
        k.hoop("gold", 0, 0, 0, WHEEL * 0.42, 0.2, BRASS, true, 40);
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * TAU;
          k.beam(
            "metal",
            [Math.cos(a) * 1.6, Math.sin(a) * 1.6, 0],
            [
              Math.cos(a + 0.12) * (WHEEL - 0.6),
              Math.sin(a + 0.12) * (WHEEL - 0.6),
              0,
            ],
            0.2,
            "#7a5b4c",
            5,
          );
        }
      });
    }
    k.tube(
      "metal",
      [
        [0, 0, own.span[0]],
        [0, 0, own.span[1]],
      ],
      own.thick,
      "#8a6a55",
      12,
    );
    k.at(0, 0, own.wheels[1].on, 0, () => drawWheel(k, own.wheels[1]));
    for (const z of [-2.2, 2.2])
      k.tube(
        "gold",
        [
          [0, 0, z - 0.3],
          [0, 0, z + 0.3],
        ],
        2,
        BRASS,
        16,
      );
    // Each bucket has its floor in front, on the way it goes: so it is open upwards while it stands under the fall.
    const s = -Math.sign(own.rate);
    const [o, m] = [WHEEL + 0.5, WHEEL - 2.1];
    const at = (a: number, r: number, t: number, z: number): V3 => [
      Math.cos(a + t * s) * r,
      Math.sin(a + t * s) * r,
      z,
    ];
    /** Seen from outside, whichever way round the wheel goes. */
    const face = (c: V3[], col: string, stuff: "metal" | "glow", q: Kit) =>
      q.quad(stuff, (s > 0 ? c : [...c].reverse()) as [V3, V3, V3, V3], col);
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU;
      for (const z of [-1.5, 1.5]) {
        const c = [
          at(a, m, 0, z),
          at(a, o, 0, z),
          at(a, o, 0.2, z),
          at(a, m, 0.16, z),
        ];
        face(z > 0 ? c : c.reverse(), "#6d5a55", "metal", k);
      }
      const floor = [
        at(a, m, 0, -1.5),
        at(a, m, 0, 1.5),
        at(a, o, 0, 1.5),
        at(a, o, 0, -1.5),
      ];
      face(floor, "#8a6a55", "metal", k);
      face([...floor].reverse(), "#8a6a55", "metal", k);
      const lip = [
        at(a, o, 0, -1.5),
        at(a, o, 0, 1.5),
        at(a, o, 0.2, 1.5),
        at(a, o, 0.2, -1.5),
      ];
      face(lip, RUST, "metal", k);
      face([...lip].reverse(), RUST, "metal", k);
    }
    // Full ones go down on the side of the fall and are empty at the bottom. One step of the wheel, over and over.
    const step = TAU / N;
    const begins = w.x < 0 ? 0 : Math.PI;
    // From under the chute, a good step over the middle, to the bottom, where they tip out what is left.
    [0.07, 0.13, 0.16, 0.16, 0.15, 0.11, 0.05].forEach((deep, n) => {
      const a = begins - s * (n - 1.5) * step;
      const c = [
        at(a, m + 0.3, deep, -1.42),
        at(a, m + 0.3, deep, 1.42),
        at(a, o - 0.06, deep, 1.42),
        at(a, o - 0.06, deep, -1.42),
      ];
      for (const q of [c, [...c].reverse()])
        face(q, n % 2 ? "#ff6a1e" : "#ff8a2e", "glow", hot);
      // The sides of a bucket have slots, and one sees through them how full it is.
      for (const z of [-1.53, 1.53])
        for (let i = 0; i < 3; i++) {
          const [r0, r1] = [m + 0.25 + i * 0.8, m + 0.8 + i * 0.8];
          const slot = [
            at(a, r0, 0.02, z),
            at(a, r1, 0.02, z),
            at(a, r1, deep, z),
            at(a, r0, deep, z),
          ];
          for (const q of [slot, [...slot].reverse()])
            face(q, i % 2 ? "#e8480c" : "#f25c12", "glow", hot);
        }
    });
    const group = new THREE.Group();
    group.position.set(w.x, w.y, w.z);
    const inner = k.meshes(stuffs);
    const left = hot.meshes(stuffs);
    group.add(inner, left);
    let a = 0;
    all.push({
      group,
      move: (_t, turn, on) => {
        a += own.rate * turn * on[n];
        left.visible = on[n] > 0.12;
        inner.rotation.z = a;
        // The buckets stand where those of the wheel stand, half a step on.
        left.rotation.z = (a % step) - Math.sign(own.rate) * step * 0.5;
      },
    });
  });
  // The Crown Wheel, a ring gear in the hole that leans with the stone. Every line shaft in the city hangs on it.
  const crown = CITY.find((s) => s.id === "crown")!;
  const k = new Kit();
  const at = (r: number, y: number, a: number): V3 => [
    Math.cos(a) * r,
    y,
    Math.sin(a) * r,
  ];
  for (const [r0, r1, y0, y1, col] of [
    [RING.r - 1.5, RING.r + 0.1, -0.8, 0.8, "#8a6045"],
    [RING.r - 1.7, RING.r - 1.4, -1, 1, "#e0a24e"],
  ] as const)
    for (let i = 0; i < 168; i++) {
      const [a, b] = [(i / 168) * TAU, ((i + 1) / 168) * TAU];
      const c = i % 6 ? col : shade(col, 0.72);
      k.quad(
        "metal",
        [at(r0, y1, b), at(r1, y1, b), at(r1, y1, a), at(r0, y1, a)],
        c,
      );
      k.quad(
        "metal",
        [at(r0, y0, a), at(r1, y0, a), at(r1, y0, b), at(r0, y0, b)],
        c,
      );
      k.quad(
        "metal",
        [at(r0, y0, b), at(r0, y1, b), at(r0, y1, a), at(r0, y0, a)],
        c,
      );
      k.quad(
        "metal",
        [at(r1, y0, a), at(r1, y1, a), at(r1, y1, b), at(r1, y0, b)],
        c,
      );
    }
  // How far round is counted as `poseOf` has it: from +x, by way of what is -z when it lies flat.
  const first = crown.wheels[0].start ?? 0;
  for (let i = 0; i < COGS; i++) {
    const a = -(first + (i / COGS) * TAU);
    k.at(...at(RIM, -0.6, a), -a, () =>
      k.box("metal", 0, 0, 0, 0.9, 1.2, 0.48, "#a8744c", 0, 0.8),
    );
  }
  for (let i = 0; i < 24; i++)
    k.ball(
      "glow",
      ...at(RING.r - 0.75, 0.95, (i / 24) * TAU),
      0.24,
      "#ffb15a",
      6,
    );
  const ring = new THREE.Group();
  ring.position.y = RING.y + 1.4;
  ring.rotation.x = Math.atan(LEAN);
  const inner = k.meshes(stuffs);
  ring.add(inner);
  let r = 0;
  all.push({
    group: ring,
    move: (_t, turn, on) => {
      r += turn * crown.rate * (on[0] + on[1]) * 0.5;
      inner.rotation.y = r;
    },
  });
  // The rest of the train. Each lies along its own axis and has one mesh.
  for (const s of CITY) {
    if (s.id === "crown" || s.id.endsWith(" wheel")) continue;
    const by = DRIVES[s.id];
    const group = new THREE.Group();
    group.position.set(...s.at);
    group.quaternion.copy(poseOf(s.axis));
    const q = new Kit();
    // Before each street is a clutch of two discs. The first goes with the cone that meets the riser, always; the
    // second goes with the street, and stands still when the engine lets go.
    const cone = new Kit();
    if (by === "line") {
      const [from, to] = s.span;
      drawShaft(cone, { ...s, span: [from, CLUTCH] });
      drawShaft(q, { ...s, span: [CLUTCH + 0.18, to], wheels: [] });
      for (const [k, z] of [[cone, CLUTCH], [q, CLUTCH + 0.18]] as const) // prettier-ignore
        k.tube("metal", [[0, 0, z], [0, 0, z + 0.12]], 0.5, RUST, 12); // prettier-ignore
    } else drawShaft(q, s);
    const it = q.meshes(stuffs);
    const first = cone.meshes(stuffs);
    group.add(it, first);
    let a = 0;
    let c = 0;
    all.push({
      group,
      move: (_t, turn, on) => {
        const both = (on[0] + on[1]) * 0.5;
        a +=
          turn *
          (by === "ring" ? both : by === "line" ? (on[2] ?? both) : on[by]);
        c += turn * both;
        it.rotation.z = angleOf(s, a);
        first.rotation.z = angleOf(s, c);
      },
    });
  }
  return all;
}
/** A soft light round the fall and over the bed's middle, and sparks that go up with the heat. */
export function sparks(
  w: Weather,
  small: boolean,
  unit: { value: number },
  flow: Flow,
) {
  const N = small ? 700 : 1800;
  const pos = new Float32Array(N * 3);
  const own = new Float32Array(N * 4);
  // Over a machine they need its lava: which run that is, or none.
  const run = new Float32Array(N).fill(-1);
  for (let i = 0; i < N; i++) {
    const by = dice(i * 3.3);
    const a = dice(i * 1.9) * TAU;
    // Near the fall, over the machines, and everywhere over the bed.
    const hearts = Object.values(HEART);
    const h = hearts[Math.floor(dice(i * 7.1) * hearts.length)];
    if (by >= 0.4 && by < 0.7) {
      const id = Object.keys(HEART)[hearts.indexOf(h)];
      run[i] = RUNS.findIndex((r) => r.id === `in ${id}`);
    }
    const r =
      by < 0.4
        ? 1 + dice(i) * 7
        : by < 0.7
          ? dice(i) * 2.4
          : 20 + dice(i) * 150;
    const [cx, cz, y] =
      by < 0.4
        ? [0, 0, mix(BED, ROOF, dice(i * 5))]
        : by < 0.7
          ? [h.x, h.z, h.lo]
          : [0, 0, BED];
    pos.set([cx + Math.cos(a) * r, y, cz + Math.sin(a) * r], i * 3);
    own.set(
      [
        dice(i * 11),
        0.12 + dice(i * 13) * 0.2,
        by < 0.4 ? 14 : by < 0.7 ? 9 : 70,
        0.6 + dice(i * 17) * 1.5,
      ],
      i * 4,
    );
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("own", new THREE.BufferAttribute(own, 4));
  g.setAttribute("run", new THREE.BufferAttribute(run, 1));
  const points = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      ...{
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      },
      uniforms: {
        ...{ uTime: w.time, uUnit: unit, uFall: w.fall },
        ...{ uHeat: { value: flow.tex }, uMany: { value: RUNS.length } },
      },
      vertexShader: `attribute vec4 own; attribute float run; uniform float uTime,uUnit,uMany; uniform sampler2D uHeat; varying float vA;
        void main(){ float life=fract(uTime*own.y+own.x); vec3 p=position; p.y+=life*own.z; p.x+=sin(uTime*1.3+own.x*40.)*own.z*.06*life; p.z+=cos(uTime*1.1+own.x*60.)*own.z*.06*life;
          vA=smoothstep(0.,.1,life)*(1.-life)*(run<-.5?1.:texture2D(uHeat,vec2((run+.5)/uMany,.5)).r); vec4 v=modelViewMatrix*vec4(p,1.); gl_PointSize=clamp(uUnit*own.w*.16/max(1.,-v.z),1.,9.); gl_Position=projectionMatrix*v; }`,
      fragmentShader: `uniform float uFall; varying float vA; void main(){ float d=length(gl_PointCoord-.5); float a=smoothstep(.5,.05,d)*vA*uFall; gl_FragColor=vec4(vec3(1.,.5,.16)*a*1.3,1.); }`,
    }),
  );
  points.frustumCulled = false;
  points.renderOrder = 5;
  // The glow is a card that turns to the eye about the fall's own line.
  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({
      ...{
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      },
      side: THREE.DoubleSide,
      uniforms: { uTime: w.time, uFall: w.fall },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; vec3 to=cameraPosition; float l=max(.01,length(to.xz)); vec2 r=vec2(to.z,-to.x)/l;
        float y=mix(${BED.toFixed(1)},${FALL_TOP.toFixed(1)},uv.y); vec3 p=vec3(r.x*position.x*64.,y,r.y*position.x*64.); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `varying vec2 vUv; uniform float uFall,uTime; void main(){ float d=abs(vUv.x-.5)*2.; float a=pow(max(0.,1.-d),3.2)*.2*(.94+.06*sin(uTime*2.3))*uFall; a*=smoothstep(1.,.8,vUv.y); gl_FragColor=vec4(vec3(1.,.38,.1)*a,1.); }`,
    }),
  );
  halo.frustumCulled = false;
  halo.renderOrder = 4;
  return { points, halo };
}
