/**
 * The night's small creatures (section 9 of the city's text):
 * - curtain worms hang in thousands from the bridges like beaded rain, and go out for one breath when somebody passes
 *   below;
 * - dusk moss shines except where it has just been stepped on: everyone near leaves dark footprints that slowly heal;
 * - script snails draw glowing lines on the walls beside the galleries as they graze.
 *
 * Worms and lines are made once and moved by the shader alone; what the crowd does to them is a few numbers a picture.
 */
import * as THREE from "three";
import { along, clamp, dice, mix, noise, smooth, type V3 } from "../base";
import { HOMES } from "../homes";
import { LAKE, uncleAt } from "../angler";
import { WAYS, waysNear, type Way } from "../net";
import { ELDER, elderMid, elderR } from "../plan";
import { cutGlsl, CUT } from "../rooms/cut";
import { COMMON, MIST, U } from "../skin";
import type { Glows, Parts } from "./draw";

/** How long a curtain stays dark after somebody passed below, and how long it takes to light again, in seconds. */
export const BREATH = { out: 1.7, back: 1.5 };
/** How long a footprint takes to heal, in seconds. */
export const HEAL = 45;
const PRINTS = 1600;
/** The clear height kept over a street below: nobody walks into a curtain. */
const HEAD = 2.3;

/** Five units of a bridge's edge with worms under it: they go out together. */
export interface Curtain {
  at: V3;
  /** the lowest worm's end */
  low: number;
  way: number;
  /** when somebody last passed below, in the picture's seconds */
  passed: number;
}
export interface Worms {
  /** x, y, z and length of each */
  at: number[];
  /** seed and curtain of each */
  of: number[];
  curtains: Curtain[];
}
const widthOf = (w: Way, t: number) => mix(w.w[0], w.w[1], t);

/** Where the worms hang: along both edges of every bridge that is always there, clear of heads, homes and streets. */
export function* hangWorms(): Generator<void, Worms> {
  const out: Worms = { at: [], of: [], curtains: [] };
  let n = 0;
  for (const w of WAYS) {
    if (w.form !== "span" || w.hours !== "always" || w.kind === "root" || w.long < 9 || w.pts[w.pts.length >> 1][1] < 9) continue;
    if (n++ % 3 === 2) yield;
    for (let from = 1.8; from + 3 < w.long; from += 5) {
      const mid = along(w.pts, from + 2.5).p;
      // what lies below: pieces of streets, and homes
      const below: [V3, V3, number][] = [];
      for (const o of waysNear(mid[0], mid[2], 9)) {
        if (o.id === w.id) continue;
        const m = o.pts.length - 1;
        for (let i = 0; i < m; i++) {
          const [a, b] = [o.pts[i], o.pts[i + 1]];
          if (Math.min(a[1], b[1]) > mid[1] + 3 || Math.max(a[1], b[1]) < mid[1] - 10) continue;
          const r = widthOf(o, (i + 0.5) / m) / 2 + 0.4;
          if (Math.hypot((a[0] + b[0]) / 2 - mid[0], (a[2] + b[2]) / 2 - mid[2]) > 5 + r + Math.hypot(b[0] - a[0], b[2] - a[2]) / 2) continue;
          below.push([a, b, r]);
        }
      }
      const homes = HOMES.filter((h) => Math.hypot(h.p[0] - mid[0], h.p[2] - mid[2]) < h.r * 1.2 + 7 && h.p[1] < mid[1] + 1 && h.p[1] + h.h > mid[1] - 6);
      const c: Curtain = { at: mid, low: mid[1], way: w.id, passed: -Infinity };
      let any = false;
      for (const s of [-1, 1])
        for (let d = from; d < Math.min(from + 5, w.long - 1.8); d += 0.4 + dice(d * 3.1 + w.id) * 0.25) {
          const { p, dir } = along(w.pts, d);
          const l = Math.hypot(dir[0], dir[2]) || 1;
          const half = widthOf(w, d / w.long) / 2;
          const x = p[0] + (dir[2] / l) * s * half * 0.97;
          const z = p[2] - (dir[0] / l) * s * half * 0.97;
          const y = p[1] - 0.24;
          // in curtains, longest in their middle, with gaps between
          const thick = noise(x * 0.16 + s * 9, y * 0.1, z * 0.16) + 0.5;
          const q = dice(d * 7.7 + w.id * 1.3 + s);
          if (thick < 0.4 + q * 0.12) continue;
          let long = mix(0.7, 3.4, smooth(0.42, 0.85, thick)) * (0.55 + 0.6 * q);
          for (const [a, b, r] of below) {
            const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
            const t = clamp(((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1));
            const street = mix(a[1], b[1], t);
            if (street < y + 0.4 && Math.hypot(x - a[0] - dx * t, z - a[2] - dz * t) < r) long = Math.min(long, y - street - HEAD);
          }
          for (const h of homes) if (Math.hypot(h.p[0] - x, h.p[2] - z) < h.r * 1.15 + 0.3) long = Math.min(long, y > h.p[1] + h.h ? y - h.p[1] - h.h - 0.3 : 0);
          if (long < 0.45) continue;
          out.at.push(x, y, z, long);
          out.of.push(q, out.curtains.length);
          c.low = Math.min(c.low, y - long);
          any = true;
        }
      if (any) out.curtains.push(c);
    }
  }
  return out;
}

/** One snail's walk: its line on the bark, by the distance along it. */
export interface Script {
  pts: V3[];
  n: V3[];
  seed: number;
}
/** The snails' lines: like handwriting, breast-high on the trunks beside the galleries, never over a door. */
export function* writeScripts(): Generator<void, Script[]> {
  const out: Script[] = [];
  let k = 0;
  for (const w of WAYS) {
    if (w.form !== "ring" || !w.on?.startsWith("elder") || w.hours !== "always" || w.long < 10) continue;
    const e = ELDER[w.on];
    if (!e) continue;
    if (k++ % 8 === 7) yield;
    const seed = dice(w.id * 1.71 + 5);
    if (seed < 0.35) continue;
    const { p } = along(w.pts, w.long * (0.2 + 0.6 * dice(w.id * 2.3)));
    const m = elderMid(e, p[1] + 1.4);
    const turn = Math.atan2(p[0] - m[0], p[2] - m[2]);
    const r = elderR(e, turn, p[1] + 1.4);
    // too far from the walk to be read, or the walk is on the wood itself
    const gap = Math.hypot(p[0] - m[0], p[2] - m[2]) - r;
    if (gap > 5 || gap < 0.4) continue;
    const long = 3 + seed * 2.5;
    const pts: V3[] = [];
    const N = 84;
    for (let i = 0; i <= N; i++) {
      const s = i / N;
      // letters: loops and strokes that lean, words with a gap between them, a line that rises a little
      const f = s * long * 5.2;
      const word = smooth(0.12, 0.3, Math.abs(Math.sin(s * long * 1.35 + seed * 9)));
      const up = (Math.sin(f) * 0.17 + Math.sin(f * 0.37 + seed * 20) * 0.1) * word;
      const on = s * long + Math.sin(f + 1.1) * 0.15 * word;
      const y = p[1] + 1.15 + seed * 0.5 + s * 0.35 + up;
      const a = turn + (on - long / 2) / r;
      const c = elderMid(e, y);
      const R = elderR(e, a, y) + 0.05;
      pts.push([c[0] + Math.sin(a) * R, y, c[2] + Math.cos(a) * R]);
    }
    const near = HOMES.some((h) => h.door && Math.hypot(h.door.p[0] - p[0], h.door.p[2] - p[2]) < long / 2 + 1.6 && Math.abs(h.door.p[1] - p[1]) < 3);
    if (near) continue;
    const n = pts.map((q): V3 => {
      const c = elderMid(e, q[1]);
      const l = Math.hypot(q[0] - c[0], q[2] - c[2]) || 1;
      return [(q[0] - c[0]) / l, 0, (q[2] - c[2]) / l];
    });
    out.push({ pts, n, seed });
  }
  return out;
}
/** How far along its line a snail is, 0 to 1: it grazes one way, turns, and grazes back over the faded line. */
export const snailAt = (seed: number, t: number) => {
  const u = (((t / 95 + seed * 7) % 2) + 2) % 2;
  return u < 1 ? u : 2 - u;
};

const VARY = /* glsl */ `varying vec3 vW; varying vec2 vAt; varying vec3 vOf;`;
const WIDE = 128;

/** Uncle's broad back, his fin and the wash round him, where he comes up in the Angler's lake. */
const uncle = (parts: Pick<Parts, "ball">, t: number, eye: THREE.Vector3) => {
  const { p, face, tip, up } = uncleAt(t);
  if (up < 0.02 || Math.hypot(p[0] - eye.x, p[1] - eye.y, p[2] - eye.z) > 160) return;
  const [s, c] = [Math.sin(face), Math.cos(face)];
  const [cy, sy] = [Math.cos(tip), Math.sin(tip)];
  const F: V3 = [s * cy, sy, c * cy];
  const S: V3 = [c, 0, -s];
  const T: V3 = [-s * sy, cy, -c * sy];
  const by = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
  const go = (f: number, u: number): V3 => [p[0] + F[0] * f + T[0] * u, p[1] + F[1] * f + T[1] * u, p[2] + F[2] * f + T[2] * u];
  parts.ball(p, by(S, 0.42), by(T, 0.5), by(F, 1.5), 0x5d6b3a);
  parts.ball(go(0.15, -0.12), by(S, 0.44), by(T, 0.42), by(F, 1.3), 0xc9a24a);
  parts.ball(go(-0.1, 0.52), by(S, 0.05), by(T, 0.3), by(F, 0.55), 0xb8562e);
  parts.ball(go(-1.75, 0.12), by(S, 0.06), by(T, 0.55), by(F, 0.35), 0xb8562e);
  for (const k of [-1, 1]) parts.ball([go(1.05, 0.2)[0] + S[0] * 0.3 * k, go(1.05, 0.2)[1], go(1.05, 0.2)[2] + S[2] * 0.3 * k], [0.07, 0, 0], [0, 0.07, 0], [0, 0, 0.07], 0xf4e6a0);
  parts.ball([p[0], LAKE + 0.012, p[2]], by(S, 0.9 + up * 0.5), [0, 0.012, 0], by([s, 0, c], 2.2 + up * 0.6), 0x9fd0e6);
};
export class Small {
  readonly group = new THREE.Group();
  worms: Worms = { at: [], of: [], curtains: [] };
  scripts: Script[] = [];
  private lights1: THREE.DataTexture | null = null;
  private active = new Set<number>();
  /** curtains by the square of ground they hang over */
  private by = new Map<number, number[]>();
  private wormMesh: THREE.Mesh | null = null;
  private lineMesh: THREE.Mesh | null = null;
  private feet: THREE.Mesh;
  private feetAt: THREE.InstancedBufferAttribute;
  private feetOf: THREE.InstancedBufferAttribute;
  private printed = 0;
  private lastPrint = new Map<number, [number, number, number, number]>();
  private uniforms = { outs: { value: null as THREE.Texture | null }, now: { value: 0 } };
  constructor() {
    this.group.name = "small";
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3));
    g.setIndex([0, 2, 1, 0, 3, 2]);
    this.feetAt = new THREE.InstancedBufferAttribute(new Float32Array(PRINTS * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.feetOf = new THREE.InstancedBufferAttribute(new Float32Array(PRINTS * 2).fill(-1e6), 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("iAt", this.feetAt);
    g.setAttribute("iOf", this.feetOf);
    g.instanceCount = 0;
    // it takes light away from what lies there: the moss that shone is dark where the foot was
    const m = new THREE.ShaderMaterial({
      uniforms: { ...U, now: this.uniforms.now },
      vertexShader: /* glsl */ `attribute vec4 iAt; attribute vec2 iOf; uniform float now; varying vec2 vP; varying float vA;
        void main() {
          float age = (now - iOf.x) / ${HEAL.toFixed(1)};
          vA = age < 0. || age > 1. ? 0. : smoothstep(1., .25, age);
          float s = sin(iAt.w), c = cos(iAt.w);
          vec2 q = vec2(position.x * .055, position.z * .115) * iOf.y;
          vP = position.xz;
          vec3 p = iAt.xyz + vec3(q.x * c + q.y * s, 0., -q.x * s + q.y * c);
          gl_Position = vA > 0. ? projectionMatrix * viewMatrix * vec4(p, 1.) : vec4(2., 2., 2., 1.);
        }`,
      fragmentShader: /* glsl */ `uniform float night; varying vec2 vP; varying float vA;
        void main() {
          // a sole: narrower at the heel
          float w = mix(.72, 1., smoothstep(-.6, .5, vP.y));
          float r = length(vec2(vP.x / w, vP.y));
          float a = (1. - smoothstep(.72, 1., r)) * vA * night;
          gl_FragColor = vec4(vec3(1. - a * .82), 1.);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.ZeroFactor,
      blendDst: THREE.SrcColorFactor,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.feet = new THREE.Mesh(g, m);
    this.feet.frustumCulled = false;
    this.feet.visible = false;
    this.group.add(this.feet);
  }
  *make(): Generator<void> {
    this.worms = yield* hangWorms();
    yield;
    for (const [i, c] of this.worms.curtains.entries()) {
      const k = this.key(c.at[0], c.at[2]);
      const l = this.by.get(k);
      if (l) l.push(i);
      else this.by.set(k, [i]);
    }
    this.hang();
    yield;
    this.scripts = yield* writeScripts();
    yield;
    this.write();
  }
  private key(x: number, z: number) {
    return (Math.floor(x / 6) + 512) * 2048 + Math.floor(z / 6) + 512;
  }
  private hang() {
    const { at, of, curtains } = this.worms;
    const rows = Math.max(1, Math.ceil(curtains.length / WIDE));
    this.lights1 = new THREE.DataTexture(new Uint8Array(WIDE * rows).fill(255), WIDE, rows, THREE.RedFormat);
    this.lights1.needsUpdate = true;
    this.uniforms.outs.value = this.lights1;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 2, 1, 0, 3, 2]);
    g.setAttribute("iAt", new THREE.InstancedBufferAttribute(Float32Array.from(at), 4));
    g.setAttribute("iOf", new THREE.InstancedBufferAttribute(Float32Array.from(of), 2));
    g.instanceCount = at.length / 4;
    const m = new THREE.ShaderMaterial({
      uniforms: { ...U, ...CUT, ...this.uniforms },
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `attribute vec4 iAt; attribute vec2 iOf; uniform sampler2D outs; ${COMMON} ${VARY}
        void main() {
          float d = distance(iAt.xyz, cameraPosition);
          // right before the eye a string would be a row of green discs: it thins out there, as leaves do
          float shown = (1. - smoothstep(150., 215., d)) * smoothstep(5., 12., d);
          vec2 to = normalize(cameraPosition.xz - iAt.xz + 1e-4);
          // never thinner than about a pixel, so that a far curtain still glimmers
          float w = max(.05, d * .0008) * shown;
          float v = position.y;
          float s = sin(time * .8 + iOf.x * 40. + v * 1.3) * .05 * v * v * iAt.w * (.35 + .65 * wind);
          vW = iAt.xyz + vec3(to.y * position.x * w + s, -v * iAt.w, -to.x * position.x * w + s * .6);
          vAt = vec2(position.x * w, v * iAt.w);
          int c = int(iOf.y + .5);
          vOf = vec3(iOf.x, w, texelFetch(outs, ivec2(c % ${WIDE}, c / ${WIDE}), 0).r);
          gl_Position = shown > 0. ? projectionMatrix * viewMatrix * vec4(vW, 1.) : vec4(2., 2., 2., 1.);
        }`,
      fragmentShader: /* glsl */ `${COMMON} ${MIST} ${VARY} ${cutGlsl(false)}
        void main() {
          if (cutAway(vW, -9., -1.) || cutTube(vW)) discard;
          float pitch = max(.15, vOf.y * 2.3);
          float q = (fract(vAt.y / pitch) - .5) * pitch;
          float i = floor(vAt.y / pitch);
          float big = fract(sin(i * 12.9 + vOf.x * 78.2) * 43758.5);
          float r = vOf.y * (.62 + .38 * big);
          float e = length(vec2(vAt.x, q)) / r;
          bool thread = abs(vAt.x) < vOf.y * .14;
          if (e > 1. && !thread) discard;
          // by day a string of pale beads in the shade of the bridge; after dusk their own green light, a safe path's,
          // running down the string
          float ball = e < 1. ? sqrt(1. - e * e) : 0.;
          vec3 c = vec3(.42, .56, .36) * (.16 + .42 * ball) * mix(1., .06, night);
          float run = .5 + .5 * sin(vAt.y * 2.6 - time * 1.3 + vOf.x * 6.3);
          c += vec3(.1, .62, .3) * (.25 + .75 * ball) * (.35 + .65 * run * run) * night * vOf.z * (e < 1. ? 1. : .12);
          gl_FragColor = vec4(inMist(c, vW, cameraPosition), 1.);
        }`,
    });
    this.wormMesh = new THREE.Mesh(g, m);
    this.wormMesh.frustumCulled = false;
    this.group.add(this.wormMesh);
  }
  private write() {
    const pos: number[] = [];
    const at: number[] = [];
    const idx: number[] = [];
    for (const s of this.scripts) {
      const n = s.pts.length - 1;
      const o = pos.length / 3;
      for (let i = 0; i <= n; i++) {
        const [a, b] = [s.pts[Math.max(0, i - 1)], s.pts[Math.min(n, i + 1)]];
        const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const m = s.n[i];
        // across the line, on the bark
        const c = [d[1] * m[2] - d[2] * m[1], d[2] * m[0] - d[0] * m[2], d[0] * m[1] - d[1] * m[0]];
        const l = Math.hypot(c[0], c[1], c[2]) || 1;
        for (const k of [-1, 1]) {
          pos.push(s.pts[i][0] + (c[0] / l) * k * 0.026, s.pts[i][1] + (c[1] / l) * k * 0.026, s.pts[i][2] + (c[2] / l) * k * 0.026);
          at.push(i / n, s.seed, k);
        }
        if (i < n) idx.push(o + i * 2, o + i * 2 + 1, o + i * 2 + 2, o + i * 2 + 1, o + i * 2 + 3, o + i * 2 + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("at", new THREE.Float32BufferAttribute(at, 3));
    g.setIndex(idx);
    const m = new THREE.ShaderMaterial({
      uniforms: { ...U, ...CUT, now: this.uniforms.now },
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `attribute vec3 at; varying vec3 vW; varying vec3 vAt;
        void main() { vW = position; vAt = at; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
      fragmentShader: /* glsl */ `uniform float now; ${COMMON} varying vec3 vW; varying vec3 vAt; ${cutGlsl(false)}
        void main() {
          if (cutAway(vW, -9., -1.) || cutTube(vW)) discard;
          float u = mod(now / 95. + vAt.y * 7., 2.);
          // bright behind the snail, fading the longer ago it was written; what the last walk wrote is nearly gone
          float gone = u < 1. ? (vAt.x < u ? u - vAt.x : u + vAt.x) : (vAt.x > 2. - u ? vAt.x - (2. - u) : u - vAt.x);
          float a = exp(-gone * 2.1) * (1. - abs(vAt.z) * .5) * night;
          gl_FragColor = vec4(vec3(.16, .8, .42) * a, 1.);
        }`,
    });
    this.lineMesh = new THREE.Mesh(g, m);
    this.lineMesh.frustumCulled = false;
    this.lineMesh.visible = false;
    this.group.add(this.lineMesh);
  }
  /** Somebody stands or walks here: the curtain over them holds its breath. */
  pass(x: number, y: number, z: number, t: number) {
    for (let i = -1; i < 2; i++)
      for (let j = -1; j < 2; j++)
        for (const k of this.by.get(this.key(x + i * 6, z + j * 6)) ?? []) {
          const c = this.worms.curtains[k];
          if (y > c.low - 0.5 || y < c.low - 14 || Math.hypot(c.at[0] - x, c.at[2] - z) > 3.2) continue;
          c.passed = t;
          this.active.add(k);
        }
  }
  /** How bright a curtain is so long after somebody passed. */
  static lit(since: number) {
    return since < 0.15 ? 1 - since / 0.15 : smooth(BREATH.out, BREATH.out + BREATH.back, since);
  }
  /** Somebody near the eye is here now: their feet leave a print each half step. */
  tread(id: number, x: number, y: number, z: number, face: number, size: number, t: number) {
    const was = this.lastPrint.get(id);
    if (!was) return void this.lastPrint.set(id, [x, y, z, 1]);
    const gone = Math.hypot(x - was[0], z - was[2]);
    if (gone < 0.36 * size) return;
    was[0] = x;
    was[1] = y;
    was[2] = z;
    if (gone > 2.5) return;
    was[3] = -was[3];
    const i = this.printed++ % PRINTS;
    const off = 0.085 * size * was[3];
    this.feetAt.setXYZW(i, x + Math.cos(face) * off, y + 0.035, z - Math.sin(face) * off, face);
    this.feetOf.setXY(i, t, size);
    this.feetAt.needsUpdate = this.feetOf.needsUpdate = true;
    (this.feet.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.min(PRINTS, this.printed);
  }
  get prints() {
    return Math.min(PRINTS, this.printed);
  }
  /** Each picture: what is dark breathes in again, and the snails near the eye are where their lines end. */
  draw(parts: Pick<Parts, "ball">, glows: Glows, t: number, eye: THREE.Vector3, night: number) {
    this.uniforms.now.value = t;
    this.feet.visible = night > 0.05 && this.printed > 0;
    if (this.lineMesh) this.lineMesh.visible = night > 0.02;
    if (this.active.size && this.lights1) {
      const px = this.lights1.image.data as Uint8Array;
      for (const k of this.active) {
        const v = Small.lit(t - this.worms.curtains[k].passed);
        px[k] = Math.round(v * 255);
        if (v >= 1 && t - this.worms.curtains[k].passed > 0.2) this.active.delete(k);
      }
      this.lights1.needsUpdate = true;
    }
    uncle(parts, t, eye);
    for (const s of this.scripts) {
      const c = s.pts[s.pts.length >> 1];
      if (Math.abs(c[0] - eye.x) > 40 || Math.abs(c[2] - eye.z) > 40 || Math.abs(c[1] - eye.y) > 40) continue;
      const f = snailAt(s.seed, t) * (s.pts.length - 1);
      const i = Math.min(s.pts.length - 2, Math.floor(f));
      const [a, b, m] = [s.pts[i], s.pts[i + 1], s.n[i]];
      const p: V3 = [mix(a[0], b[0], f - i) + m[0] * 0.05, mix(a[1], b[1], f - i), mix(a[2], b[2], f - i) + m[2] * 0.05];
      // a foot on the bark and a round shell on it
      const side: V3 = [m[2], 0, -m[0]];
      parts.ball(p, [side[0] * 0.12, 0, side[2] * 0.12], [0, 0.045, 0], [m[0] * 0.035, 0, m[2] * 0.035], 0xb7a983);
      parts.ball([p[0] + m[0] * 0.07, p[1] + 0.03, p[2] + m[2] * 0.07], [side[0] * 0.075, 0, side[2] * 0.075], [0, 0.08, 0], [m[0] * 0.07, 0, m[2] * 0.07], 0xa8623a);
      if (night > 0.3) glows.put3(p[0] + m[0] * 0.06, p[1], p[2] + m[2] * 0.06, 0x6affa0, 0.16, 0.5 * night);
    }
  }
  lights() {
    const out: { p: V3; by: string; means: "path"; col: number }[] = [];
    for (const c of this.worms.curtains) out.push({ p: [c.at[0], (c.at[1] + c.low) / 2, c.at[2]], by: "curtain worms under a bridge", means: "path", col: 0x5affa0 });
    for (const s of this.scripts) out.push({ p: s.pts[s.pts.length >> 1], by: "a script snail's line", means: "path", col: 0x6affa0 });
    return out;
  }
}
