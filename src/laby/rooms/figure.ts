/**
 * The Anwei indoors, drawn from a pose: hip, chest, head, hands and feet, with elbows and knees found between. One
 * InstancedMesh for each kind of part, for everybody in the open building.
 *
 * Who is of which kindred shows in the outline: Bole broad and calm under a moss cloak, Cap round with a soft brimmed
 * hat, Reed tall and lean with wide webbed hands, Skein small, in bright silk held shut by a beetle. Skin from river
 * clay to deep umber. Light comes from the room: each person carries the light that falls on them.
 */
import * as THREE from "three";
import { clamp, dice, mix, type V3 } from "../base";
import type { Kindred } from "../plan";
import type { Act } from "./plan";

export interface Body {
  /** where the feet are: the floor (or the bottom of a tub), facing `turn` */
  x: number;
  y: number;
  z: number;
  turn: number;
  /** height of the seat or bed above the floor, when on one */
  seat: number;
  act: Act;
  sits: boolean;
  lies: boolean;
  kindred: Kindred;
  size: number;
  seed: number;
  child: boolean;
  old: boolean;
  /** cloth colour of the household */
  cloth: [number, number, number];
  /** light that falls on them now */
  light: [number, number, number];
  mat: boolean;
  /** how far they have walked: the step cycle */
  walked?: number;
}
type Part = "ball" | "limb" | "cone" | "ring" | "disc";
const GEO: Record<Part, THREE.BufferGeometry> = {
  ball: new THREE.SphereGeometry(1, 10, 7),
  limb: (() => { const g = new THREE.CylinderGeometry(1, 1, 1, 7, 1); g.translate(0, 0.5, 0); return g; })(),
  cone: (() => { const g = new THREE.CylinderGeometry(0.25, 1, 1, 10, 1, true); g.translate(0, -0.5, 0); return g; })(),
  ring: new THREE.TorusGeometry(1, 0.35, 5, 12),
  disc: new THREE.CylinderGeometry(1, 1, 1, 12, 1),
};
const SKIN: [number, number, number][] = [[0.71, 0.47, 0.35], [0.6, 0.38, 0.26], [0.48, 0.3, 0.2], [0.36, 0.23, 0.15]];
const HAIR: [number, number, number][] = [[0.12, 0.08, 0.06], [0.22, 0.14, 0.08], [0.32, 0.2, 0.1], [0.55, 0.52, 0.48]];
const MOSS: [number, number, number] = [0.3, 0.45, 0.18];
const ORCHID: [number, number, number][] = [[0.95, 0.75, 0.88], [1, 1, 0.95], [0.85, 0.6, 0.95]];
const BEETLE: [number, number, number] = [0.15, 0.55, 0.45];

/** What each kindred wears, by household: one list for indoors and out. */
export const CLOTH: Record<string, string[]> = {
  bole: ["#6f5a3a", "#5e6f3a", "#7a4a30", "#4f5a40", "#8a6a44"],
  cap: ["#d9643e", "#e8a62f", "#c8456a", "#efe0c4", "#7c4390"],
  reed: ["#4f8f7a", "#7fa86a", "#3f6f8a", "#a8b870", "#5a8a5a"],
  skein: ["#e9b0c8", "#f0d2a6", "#b8c8f0", "#e8e0a0", "#c8a0e0"],
};
/** The colour someone's clothes are: the same person in the same clothes, inside and out. */
export const clothOf = (f: { kindred: Kindred; seed: number }): [number, number, number] => {
  const list = CLOTH[f.kindred];
  const c = new THREE.Color(list[Math.floor(dice(f.seed * 7 + 1) * list.length) % list.length]);
  return [c.r * 0.9, c.g * 0.9, c.b * 0.9];
};
/** The figures of one open building. */
export class Crowd {
  readonly group = new THREE.Group();
  private meshes = {} as Record<Part, THREE.InstancedMesh>;
  private lights = {} as Record<Part, THREE.InstancedBufferAttribute>;
  private n = {} as Record<Part, number>;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private v = new THREE.Vector3();
  private s = new THREE.Vector3();
  private c = new THREE.Color();
  private light: [number, number, number] = [0, 0, 0];
  constructor(most = 1500) {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: false });
    mat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec3 iLight;\nvarying vec3 vLight;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvLight = iLight;");
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vLight;")
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vLight;");
    };
    for (const k of Object.keys(GEO) as Part[]) {
      const im = new THREE.InstancedMesh(GEO[k], mat, k === "limb" || k === "ball" ? most * 12 : most * 2);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.setColorAt(0, new THREE.Color(1, 1, 1));
      const l = new THREE.InstancedBufferAttribute(new Float32Array(im.count * 3), 3);
      l.setUsage(THREE.DynamicDrawUsage);
      im.geometry = GEO[k].clone();
      im.geometry.setAttribute("iLight", l);
      im.frustumCulled = false;
      im.castShadow = false;
      im.count = 0;
      this.meshes[k] = im;
      this.lights[k] = l;
      this.group.add(im);
    }
  }
  begin() {
    for (const k of Object.keys(GEO) as Part[]) this.n[k] = 0;
  }
  end() {
    for (const k of Object.keys(GEO) as Part[]) {
      const im = this.meshes[k];
      im.count = this.n[k];
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      this.lights[k].needsUpdate = true;
      im.boundingSphere = null;
    }
  }
  private put(k: Part, m: THREE.Matrix4, col: [number, number, number]) {
    const im = this.meshes[k];
    const i = this.n[k]++;
    if (i >= im.instanceMatrix.count) return;
    im.setMatrixAt(i, m);
    im.setColorAt(i, this.c.setRGB(col[0], col[1], col[2]));
    this.lights[k].setXYZ(i, this.light[0], this.light[1], this.light[2]);
  }
  /** A ball stretched to radii (a, b, c) about its own frame. */
  private ball(p: V3, r: V3, turn: number, col: [number, number, number], tilt = 0) {
    this.q.setFromEuler(new THREE.Euler(tilt, turn, 0, "YXZ"));
    this.m.compose(this.v.set(p[0], p[1], p[2]), this.q, this.s.set(r[0], r[1], r[2]));
    this.put("ball", this.m, col);
  }
  private limb(a: V3, b: V3, r: number, col: [number, number, number], k: Part = "limb") {
    const d = this.v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const l = d.length() || 1e-4;
    this.q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.multiplyScalar(1 / l));
    this.m.compose(new THREE.Vector3(a[0], a[1], a[2]), this.q, this.s.set(r, l, r));
    this.put(k, this.m, col);
  }
  add(b: Body, t: number) {
    this.light = b.light;
    const H = 0.92 * b.size;
    const wide = b.kindred === "bole" ? 1.28 : b.kindred === "cap" ? 1.22 : b.kindred === "reed" ? 0.84 : 0.92;
    const [sa, ca] = [Math.sin(b.turn), Math.cos(b.turn)];
    /** body frame: forward, right, up from the feet */
    const W = (f: number, s: number, u: number): V3 => [b.x + sa * f + ca * s, b.y + u, b.z + ca * f - sa * s];
    const own = b.seed * 50;
    const skin = SKIN[Math.floor(b.seed * 4) % 4].map((x) => x * (b.old ? 0.92 : 1)) as [number, number, number];
    const hair = b.old ? HAIR[3] : HAIR[Math.floor(b.seed * 7) % 3];
    const cloth = b.cloth;
    const breathe = Math.sin(t * 1.6 + own) * 0.006;
    // ── where the joints are, by act ──
    let hip: V3, chest: V3, head: V3;
    let hands: [V3, V3];
    let feet: [V3, V3];
    let knees: [number, number] = [1, 1];
    const sw = Math.sin(t * 2.2 + own);
    const sh = b.sits ? b.seat : 0;
    if (b.lies) {
      // lying along the facing: head forward, a slow breath
      const y = b.seat + 0.07;
      hip = W(-0.05, 0, y + 0.02);
      chest = W(0.28 * b.size, 0, y + 0.05 + breathe * 2);
      head = W(0.46 * b.size, 0.02, y + 0.07);
      hands = [W(0.12, -0.12 * wide, y + 0.05), W(0.15, 0.13 * wide, y + 0.06)];
      feet = [W(-0.45 * b.size, -0.06, y + 0.03), W(-0.44 * b.size, 0.07, y + 0.05)];
      knees = [0.3, 0.3];
    } else {
      const hipY = b.sits ? sh + 0.06 * b.size : H * 0.49;
      const hop = b.act === "play" && !b.sits ? Math.max(0, Math.sin(t * 6 + own)) * 0.08 : 0;
      const bend = b.act === "tend" ? 0.32 : b.act === "chop" || b.act === "carve" || b.act === "mend" ? 0.12 : b.act === "stir" ? 0.08 : 0;
      hip = W(b.sits ? -0.02 : 0, 0, hipY + hop);
      chest = W(bend * 0.6 * H, 0, hipY + hop + H * 0.3 * (1 - bend * 0.5) + breathe);
      head = W(bend * 0.85 * H + 0.01, 0, chest[1] - b.y + H * 0.17);
      if (b.sits) {
        feet = b.act === "bathe" ? [W(0.36 * H, -0.07, 0.04), W(0.36 * H, 0.07, 0.04)] : [W(0.28 * H, -0.08 * wide, 0), W(0.3 * H, 0.08 * wide, 0)];
        knees = [1, 1];
      } else if (b.act === "dance") {
        const step = Math.sin(t * 3 + own) * 0.08;
        feet = [W(step, -0.07 * wide, Math.max(0, -step) * 0.5), W(-step, 0.07 * wide, Math.max(0, step) * 0.5)];
      } else if (b.act === "walk") {
        // a foot is down for most of a step and goes back as fast as the body goes on
        const c = ((b.walked ?? 0) / (0.42 * b.size)) * Math.PI;
        const s1 = Math.sin(c);
        feet = [W(s1 * 0.12 * b.size, -0.065 * wide, Math.max(0, Math.cos(c)) * 0.05), W(-s1 * 0.12 * b.size, 0.065 * wide, Math.max(0, -Math.cos(c)) * 0.05)];
      } else feet = [W(0.01, -0.065 * wide, hop), W(-0.01, 0.065 * wide, hop)];
      // hands
      const cy = chest[1] - b.y;
      const rest: [V3, V3] = [W(0.02, -0.17 * wide, hipY - 0.03), W(0.02, 0.17 * wide, hipY - 0.03)];
      switch (b.act) {
        case "stir": { const a = t * 2.4 + own; hands = [W(0.3 * H, -0.08, cy - 0.12), W(0.3 * H + Math.sin(a) * 0.06, 0.06 + Math.cos(a) * 0.06, cy - 0.06)]; break; }
        case "chop": hands = [W(0.28 * H, -0.06, cy - 0.16), W(0.28 * H, 0.08, cy - 0.12 + Math.abs(Math.sin(t * 5 + own)) * 0.1)]; break;
        case "eat": { const up = Math.max(0, Math.sin(t * 1.1 + own)); hands = [W(0.2, -0.1, cy - 0.12), W(mix(0.22, 0.1, up), 0.06, mix(cy - 0.12, cy + 0.08, up))]; break; }
        case "talk": hands = [W(0.14, -0.15 * wide, cy - 0.14 + Math.max(0, sw) * 0.08), W(0.16 + Math.max(0, -sw) * 0.05, 0.15 * wide, cy - 0.1)]; break;
        case "read": hands = [W(0.18, -0.07, cy - 0.06), W(0.18, 0.07, cy - 0.06)]; break;
        case "teach": hands = [rest[0], W(0.32 * H, 0.15, cy + 0.12 + sw * 0.04)]; break;
        case "weave": hands = [W(0.3 * H, -0.12 - sw * 0.06, cy - 0.05), W(0.3 * H, 0.12 - sw * 0.06, cy - 0.05)]; break;
        case "carve": case "mend": hands = [W(0.24 * H, -0.05, cy - 0.15), W(0.24 * H + sw * 0.03, 0.08, cy - 0.13 + Math.max(0, sw) * 0.05)]; break;
        case "tend": hands = [W(0.42 * H, -0.08, cy - 0.22), W(0.44 * H, 0.08 + sw * 0.03, cy - 0.2)]; break;
        case "sort": case "reach": hands = [W(0.25 * H, -0.1, cy + (sw > 0 ? 0.2 : -0.05)), W(0.25 * H, 0.1, cy + (sw > 0 ? -0.05 : 0.2))]; break;
        case "play": hands = [W(0.05, -0.18, cy + 0.12 + hop), W(0.05, 0.18, cy + 0.12 + hop)]; break;
        case "rock": hands = [W(0.3 * H + sw * 0.04, 0.08, cy - 0.15), rest[0]]; break;
        case "dance": case "sing": hands = [W(0.08, -0.26 * wide, cy + 0.1 + sw * 0.05), W(0.08, 0.26 * wide, cy + 0.1 - sw * 0.05)]; break;
        case "fish": hands = [W(0.3 * H, -0.04, cy - 0.04), W(0.3 * H, 0.04, cy - 0.02)]; break;
        case "pour": hands = [W(0.26 * H, -0.05, cy - 0.08), W(0.28 * H, 0.06, cy - 0.04 - Math.max(0, sw) * 0.04)]; break;
        case "bathe": hands = [W(0.12, -0.2, cy - 0.15 + sw * 0.03), W(0.12, 0.2, cy - 0.15 - sw * 0.03)]; break;
        case "look": hands = [W(-0.06, -0.08, hipY + 0.02), W(-0.06, 0.08, hipY + 0.02)]; break;
        case "walk": { const c = Math.sin(((b.walked ?? 0) / (0.42 * b.size)) * Math.PI); hands = [W(-c * 0.08, -0.17 * wide, hipY - 0.03), W(c * 0.08, 0.17 * wide, hipY - 0.03)]; break; }
        default: hands = [W(0.03, -0.17 * wide, hipY - 0.02 + sw * 0.01), W(0.03, 0.17 * wide, hipY - 0.02 - sw * 0.01)];
      }
    }
    // ── drawing ──
    const up: V3 = [chest[0] - hip[0], chest[1] - hip[1], chest[2] - hip[2]];
    const tilt = b.lies ? Math.PI / 2 : Math.atan2(Math.hypot(up[0], up[2]), up[1]) * 0.9;
    const round = b.kindred === "cap" ? 1.25 : 1;
    // torso and belly, wrapped in the kindred's cloth
    const mid: V3 = [(hip[0] + chest[0]) / 2, (hip[1] + chest[1]) / 2, (hip[2] + chest[2]) / 2];
    this.ball(mid, [0.105 * wide * b.size * round, 0.17 * b.size, 0.075 * b.size * round * (b.kindred === "reed" ? 0.9 : 1.08)], b.turn, cloth, tilt);
    this.ball(hip, [0.095 * wide * b.size * round, 0.07 * b.size, 0.075 * b.size * round], b.turn, cloth, tilt);
    // shoulders, arms
    const sh2 = (s: number): V3 => {
      const r = 0.13 * wide * b.size;
      const [x, z] = [Math.cos(b.turn) * s * r, -Math.sin(b.turn) * s * r];
      return [chest[0] + x, chest[1] + (b.lies ? 0 : 0.05 * b.size), chest[2] + z];
    };
    const limbR = (b.kindred === "bole" ? 0.034 : b.kindred === "reed" ? 0.024 : 0.03) * b.size;
    for (const [i, s] of [-1, 1].entries()) {
      const a = sh2(s);
      const h = hands[i];
      const e = joint(a, h, 0.27 * H, -1, b.turn);
      this.limb(a, e, limbR * 1.1, b.kindred === "skein" ? skin : cloth);
      this.limb(e, h, limbR * 0.9, skin);
      // Reed hands are wide and webbed
      const hr = b.kindred === "reed" ? 0.045 : 0.032;
      this.ball(h, [hr * b.size * (b.kindred === "reed" ? 1.35 : 1), hr * b.size * 0.8, hr * b.size * 0.55], b.turn, skin);
    }
    // legs
    for (const [i, s] of [-1, 1].entries()) {
      const r = 0.06 * wide * b.size;
      const a: V3 = [hip[0] + Math.cos(b.turn) * s * r, hip[1] - 0.02, hip[2] - Math.sin(b.turn) * s * r];
      const f = feet[i];
      const k = joint(a, f, (b.sits ? 0.24 : 0.25) * H * (b.kindred === "cap" ? 0.88 : 1), 1, b.turn, knees[i]);
      const legCol: [number, number, number] = b.kindred === "bole" ? [cloth[0] * 0.6, cloth[1] * 0.6, cloth[2] * 0.6] : skin;
      this.limb(a, k, limbR * 1.25, legCol);
      this.limb(k, f, limbR * 1.0, skin);
      this.ball([f[0] + Math.sin(b.turn) * 0.03, f[1] + 0.015, f[2] + Math.cos(b.turn) * 0.03], [0.035 * b.size, 0.02 * b.size, 0.06 * b.size], b.turn, [0.25, 0.18, 0.12]);
    }
    // neck and head, eyes, hair
    this.limb([chest[0], chest[1] + (b.lies ? 0 : 0.08 * b.size), chest[2]], head, 0.03 * b.size, skin);
    const hr = (b.child ? 0.085 : 0.072) * (b.kindred === "skein" ? 1.08 : 1);
    const look = b.turn + (b.act === "look" ? Math.sin(t * 0.3 + own) * 0.6 : b.act === "talk" ? Math.sin(t * 0.7 + own) * 0.25 : 0);
    this.ball(head, [hr * 0.92, hr * (b.kindred === "reed" ? 1.12 : 1.02), hr * 0.96], look, skin, b.lies ? Math.PI / 2 : 0);
    if (!b.lies || true) {
      const blink = (t * 0.31 + b.seed) % 1 > 0.965 || (b.lies && b.act === "lie") ? 0.25 : 1;
      for (const s of [-1, 1]) {
        const e: V3 = b.lies
          ? [head[0] + Math.cos(b.turn) * s * hr * 0.35, head[1] + hr * 0.9, head[2] - Math.sin(b.turn) * s * hr * 0.35]
          : [head[0] + Math.sin(look) * hr * 0.85 + Math.cos(look) * s * hr * 0.36, head[1] + hr * 0.15, head[2] + Math.cos(look) * hr * 0.85 - Math.sin(look) * s * hr * 0.36];
        this.ball(e, [hr * 0.16, hr * 0.16 * blink, hr * 0.1], look, [0.05, 0.04, 0.04]);
      }
    }
    // hair or hat: the outline says the kindred
    const top: V3 = b.lies ? [head[0] + Math.sin(b.turn) * hr * 0.6, head[1] + 0.01, head[2] + Math.cos(b.turn) * hr * 0.6] : [head[0], head[1] + hr * 0.55, head[2]];
    if (b.kindred === "cap" && !b.lies) {
      // a soft hat with a brim, in the household's colour
      this.limb([head[0], head[1] + hr * 0.5, head[2]], [head[0], head[1] + hr * 0.62, head[2]], hr * 1.7, cloth, "disc");
      this.ball([head[0], head[1] + hr * 0.75, head[2]], [hr * 1.05, hr * 0.65, hr * 1.05], b.turn, cloth);
    } else if (b.kindred === "reed") {
      this.ball([top[0] - Math.sin(b.turn) * hr * 0.3, top[1] - hr * 0.1, top[2] - Math.cos(b.turn) * hr * 0.3], [hr * 0.85, hr * 0.5, hr * 0.95], b.turn, hair);
      if (!b.lies) this.limb([head[0] - Math.sin(b.turn) * hr, head[1], head[2] - Math.cos(b.turn) * hr], [head[0] - Math.sin(b.turn) * hr * 1.3, head[1] - hr * 3, head[2] - Math.cos(b.turn) * hr * 1.3], hr * 0.25, hair);
    } else if (b.kindred === "skein") {
      this.ball(top, [hr * 1.0, hr * 0.62, hr * 1.0], b.turn, hair);
      // two knots of hair, quick and high
      for (const s of [-1, 1]) this.ball([top[0] + Math.cos(b.turn) * s * hr * 0.7, top[1] + hr * 0.3, top[2] - Math.sin(b.turn) * s * hr * 0.7], [hr * 0.38, hr * 0.38, hr * 0.38], b.turn, hair);
    } else this.ball(top, [hr * 1.02, hr * 0.55, hr * 1.04], b.turn, hair);
    // what they wear that is alive
    if (b.kindred === "bole" && !b.lies) {
      // a moss cloak from the shoulders
      this.q.setFromEuler(new THREE.Euler(tilt, b.turn, 0, "YXZ"));
      this.m.compose(this.v.set(chest[0] - Math.sin(b.turn) * 0.02, chest[1] + 0.07 * b.size, chest[2] - Math.cos(b.turn) * 0.02), this.q, this.s.set(0.16 * wide * b.size, (b.sits ? 0.28 : 0.42) * b.size, 0.12 * b.size));
      this.put("cone", this.m, MOSS);
    }
    if ((b.kindred === "skein" || dice(b.seed + 3) < 0.3) && !b.lies) {
      // an orchid collar
      this.q.setFromEuler(new THREE.Euler(Math.PI / 2 + tilt, b.turn, 0, "YXZ"));
      this.m.compose(this.v.set(chest[0], chest[1] + 0.06 * b.size, chest[2]), this.q, this.s.set(0.075 * b.size, 0.075 * b.size, 0.06 * b.size));
      this.put("ring", this.m, ORCHID[Math.floor(b.seed * 3) % 3]);
    }
    if (b.kindred === "skein" || b.kindred === "reed") {
      // a beetle holds the wrap shut, and will leave when it likes
      this.ball([mid[0] + Math.sin(b.turn) * 0.08 * b.size, mid[1] + 0.05, mid[2] + Math.cos(b.turn) * 0.08 * b.size], [0.02, 0.016, 0.026], b.turn, BEETLE);
    }
    // a seat for whoever sits at work without one, a mat for whoever sleeps on the floor
    if (b.sits && b.seat < 0.05) {
      this.limb(W(-0.02, 0, 0), W(-0.02, 0, 0.1), 0.13 * b.size, [0.35, 0.5, 0.22], "disc");
    }
    if (b.mat) this.limb(W(0, 0, 0), W(0, 0, 0.04), 0.5, [0.55, 0.45, 0.28], "disc");
  }
}
/** Elbow or knee: a joint between two ends, with a bone of length `l` each, bent toward the front or back. */
const joint = (a: V3, b: V3, l: number, way: number, turn: number, k = 1): V3 => {
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const L = Math.hypot(d[0], d[1], d[2]) || 1e-4;
  const m: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const out = Math.sqrt(Math.max(0, l * l - (L / 2) ** 2)) * clamp(k, 0, 1);
  // bend in the plane of the facing
  const f: V3 = [Math.sin(turn) * way, 0, Math.cos(turn) * way];
  const dot = (f[0] * d[0] + f[1] * d[1] + f[2] * d[2]) / L;
  const p: V3 = [f[0] - (d[0] / L) * dot, f[1] - (d[1] / L) * dot, f[2] - (d[2] / L) * dot];
  const pl = Math.hypot(p[0], p[1], p[2]);
  if (pl < 1e-4) return [m[0], m[1] + out * 0.3, m[2]];
  return [m[0] + (p[0] / pl) * out, m[1] + (p[1] / pl) * out, m[2] + (p[2] / pl) * out];
};
