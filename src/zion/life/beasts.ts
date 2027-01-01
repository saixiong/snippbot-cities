/**
 * Phoenixes and dragons (section 6): partners with opinions, not machines. No chains, no cages. Each kind has its work:
 *
 * - **Hearth phoenixes** sit on the roosts at the tops of the tents (`cloth.ROOSTS`) and burn like coals by night.
 * - **Courier phoenixes**, long-tailed and swift, fly loops over the eggline and leave a line of sparks.
 * - **Great phoenixes**, 25 wide, circle high over the city with four riders in padded seats: the warm air others climb on.
 * - **Skydrays**, broad and four-winged, carry long cabins under them on four ropes: the ferries.
 * - **Cliff dragons**, lean, horned and storm-coloured, patrol; one waits under the drop-and-catch ledge.
 * - **Clingers**, wingless and long as a tram, walk straight up a tower's face with a row of level seats on their backs.
 * - **Fog wyrms**, eel-slim, pale and glowing, swim along the top of the fog and tow the skiffs (`machines.ts`).
 * - **Kettle-drakes**, hen-sized, round and cross, peck about the terraces.
 *
 * Every flight is a loop kept only if it is clear of rock, cloth, bone and cable (`flight.ts`); every creature on a wall
 * or a crown stands on it. Named creatures have a perch, a habit and an enemy (`NAMED`).
 */
import * as THREE from "three";
import { add, cos, cross, dice, mix, sin, TAU, unit, type P3 } from "../base";
import { ROOSTS } from "../cloth";
import { ROCK, ROCKS, SKINS } from "../plan";
import { STOPS } from "../ropes";
import { at as onFace, edge, gap, place, type Body } from "../stone";
import { tideAt } from "../air";
import { lookOf, type Look } from "./folk";
import { findLoop, loopClear, loopOf, onLoop, PERCHES, smoothLoop, type Loop, clearOf } from "./flight";
import { ball, box, lathe, one, painted, rod, type G } from "./shapes";
import { DOORS, skinY } from "./roads";
import { COURTED } from "./errands";
import { FERRIES, ferryAt, POSTS, postAt } from "./post";
import { topAt } from "../strewn";
import { act, type Pose } from "./acts";
import { bakedBeasts } from "./bake";

/** A wing from its shoulder (0) out along +x to its tip (1): a tapered sheet with a leading edge of bone or feather. */
const wing = (chord: number, tip: number, col: string, edgeCol: string, fingers = 0): G => {
  const pos: number[] = [];
  const n = 6;
  const P = (u: number, front: boolean): number[] => {
    const c = mix(chord, tip, u ** 0.8);
    const sweep = -u * 0.25;
    return [u, 0.02 * sin(u * Math.PI), front ? sweep + c * 0.3 : sweep - c * 0.7];
  };
  for (let i = 0; i < n; i++) {
    const [u0, u1] = [i / n, (i + 1) / n];
    const [a, b, c, d] = [P(u0, true), P(u1, true), P(u1, false), P(u0, false)];
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    pos.push(...a, ...c, ...b, ...a, ...d, ...c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const parts: G[] = [painted(g, col), rod([0, 0, 0.05], [1, 0.02, -0.2], 0.025, edgeCol, 4)];
  for (let f = 0; f < fingers; f++) parts.push(rod([0.45, 0.01, -0.1], [0.75 + f * 0.08, 0.02, -0.55 - f * 0.05], 0.012, edgeCol, 3));
  return one(...parts);
};
const mirror = (g: G) => {
  const m = g.clone().scale(-1, 1, 1);
  const idx = m.getAttribute("position");
  // Flip the winding so the faces still face out.
  const a = idx.array as Float32Array;
  for (let i = 0; i < a.length; i += 9) for (let k = 0; k < 3; k++) [a[i + 3 + k], a[i + 6 + k]] = [a[i + 6 + k], a[i + 3 + k]];
  m.computeVertexNormals();
  return m;
};

/** `each`: so many of it on one creature */
type Part = { name: string; g: G; glow?: boolean; each?: number };
/** All creatures of one kind: one instanced mesh per part. */
class Kind {
  readonly meshes: Record<string, THREE.InstancedMesh> = {};
  constructor(group: THREE.Group, parts: Part[], most: number, plain: THREE.Material, glow: THREE.Material) {
    for (const p of parts) {
      const m = new THREE.InstancedMesh(p.g, p.glow ? glow : plain, most * (p.each ?? 1));
      m.frustumCulled = false;
      m.count = 0;
      m.castShadow = !p.glow;
      m.setColorAt(0, new THREE.Color("#fff"));
      this.meshes[p.name] = m;
      group.add(m);
    }
  }
  begin() {
    for (const m of Object.values(this.meshes)) m.count = 0;
  }
  put(name: string, mat: THREE.Matrix4, col?: THREE.Color) {
    const m = this.meshes[name];
    const i = m.count++;
    m.setMatrixAt(i, mat);
    if (col) m.setColorAt(i, col);
  }
  end() {
    for (const m of Object.values(this.meshes)) {
      m.visible = m.count > 0;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.boundingSphere = null;
    }
  }
}
const M = new THREE.Matrix4();
const W = new THREE.Matrix4();
const R = new THREE.Matrix4();
/** A frame at `at`, looking along `ahead`, banked by `roll`, scaled. */
const frame = (at: P3, ahead: P3, roll: number, scale: number, out = M) => {
  const f = unit(ahead);
  let r = cross(f, [0, 1, 0]);
  if (Math.hypot(...r) < 1e-3) r = [1, 0, 0];
  r = unit(r);
  let u = cross(r, f);
  // Bank: turn right and up round the way ahead.
  const [c, s] = [cos(roll), sin(roll)];
  const r2: P3 = [r[0] * c + u[0] * s, r[1] * c + u[1] * s, r[2] * c + u[2] * s];
  u = cross(r2, f);
  out.set(
    -r2[0] * scale, u[0] * scale, f[0] * scale, at[0],
    -r2[1] * scale, u[1] * scale, f[1] * scale, at[1],
    -r2[2] * scale, u[2] * scale, f[2] * scale, at[2],
    0, 0, 0, 1,
  );
  return out;
};
/** A wing set at its shoulder in the creature's frame, raised by `flap`. */
const ROT = new THREE.Matrix4();
const SIZE = new THREE.Matrix4();
const wingAt = (base: THREE.Matrix4, sx: number, sy: number, sz: number, flap: number, side: 1 | -1, len = 1) =>
  W.copy(base).multiply(R.makeTranslation(sx * side, sy, sz)).multiply(ROT.makeRotationZ(flap * side)).multiply(SIZE.makeScale(len, len, len));

// ── the creatures and where they are ─────────────────────────────────
export interface Rider {
  who: Look;
  at: P3;
  face: number;
  pose: Pose;
}
export interface Named {
  name: string;
  kind: string;
  perch: string;
  habit: string;
  enemy: string;
}
/** Named creatures: a perch, a habit, an enemy. Some grudges cross species (errands.ts gives people grudges with them). */
export const NAMED: Named[] = [
  { name: "Old Smoulder", kind: "great phoenix", perch: "the crown of The Hesitation", habit: "circles the city twice before noon, always the same way", enemy: "Mistress Gale, who once flew under him" },
  { name: "Mistress Gale", kind: "cliff dragon", perch: "the Sulking Perch, when she has lost", habit: "patrols the eggline and inspects every basket", enemy: "smugglers of quick eggs, personally" },
  { name: "Pockmark", kind: "skydray", perch: "The Apron", habit: "won't take off until every passenger has said good morning", enemy: "the drake Bothersome" },
  { name: "Cinders", kind: "courier phoenix", perch: "the mast of the Shell Exchange", habit: "arrives before the ink is dry and waits to be thanked", enemy: "rain" },
  { name: "Lady Vane", kind: "cliff dragon", perch: "the ledge of the drop-and-catch", habit: "catches the falling, reading their faces", enemy: "anyone who drops without a flag" },
  { name: "the drake Bothersome", kind: "kettle-drake", perch: "a yard on the drum by the Long Table", habit: "lays the best breakfast in the city and bites the hand that takes it", enemy: "Pockmark" },
  { name: "Grey Hesper", kind: "fog wyrm", perch: "under the fog, where nobody goes", habit: "tows the night skiff and returns what was dropped to Madam Oriel", enemy: "nobody knows" },
  { name: "Tallow", kind: "hearth phoenix", perch: "the roost over Bellyful", habit: "preens through the lunch rush; the ovens go cold if she is not praised", enemy: "Cinders, her sister" },
];

const TONES = new Map<string, THREE.Color>();
const tone = (s: string) => TONES.get(s) ?? TONES.set(s, new THREE.Color(s)).get(s)!;
const V1 = new THREE.Vector3();
const V2 = new THREE.Vector3();
const V3_ = new THREE.Vector3();
const Q = new THREE.Quaternion();
const Z = new THREE.Vector3(0, 0, 1);
const Y_ = new THREE.Vector3(0, 1, 0);
const S = new THREE.Matrix4();
/** How far out from the face a rider's eyes are on a clinger's back. */
export const CLING_EYE = 3.4;
/** The fog must be at least this high for the wyrms (and the skiffs they tow) to come up. */
export const WYRM_FOG = 20;
export class Beasts {
  readonly group = new THREE.Group();
  private hearth: Kind;
  private courier: Kind;
  private great: Kind;
  private dray: Kind;
  private cliff: Kind;
  private clinger: Kind;
  private wyrm: Kind;
  private drake: Kind;
  /** flying loops, found once; a creature that found none stays on its perch */
  readonly loops: { courier: Loop[]; great: Loop[]; dray: Loop[]; cliff: Loop[]; wyrm: Loop[] };
  readonly walls: { rock: number; body: number; a: number; lo: number; hi: number }[];
  readonly yards: { at: P3; b: Body; ground: number[] }[];
  riders: Rider[] = [];
  /** milliseconds each part took to make */
  took: Record<string, number> = {};
  private frame = 0;
  /** creatures resting on the crowns of tall rocks: couriers between letters, dragons sulking or on watch */
  readonly perched: { at: P3; dragon: boolean }[];
  constructor(plain: THREE.Material, glow: THREE.Material, small: boolean) {
    const g = this.group;
    const feather = (col: string, gl: string, tail: number, crest = 0.1): Part[] => [
      { name: "body", g: one(ball(0, 0, 0, 0.17, 0.16, 0.34, 7), ball(0, -0.02, 0.12, 0.14, 0.13, 0.2, 6, "#ffe0c0"), ball(0, 0.13, 0.36, 0.09, 0.09, 0.1, 6), painted(new THREE.ConeGeometry(0.035, 0.12, 5).rotateX(Math.PI / 2).translate(0, 0.12, 0.49), "#e0b040"), painted(new THREE.ConeGeometry(0.03, crest, 4).rotateX(-0.6).translate(0, 0.2, 0.32), col)) },
      { name: "glow", g: one(...[-0.08, 0, 0.08].map((x, i) => painted(new THREE.ConeGeometry(0.05, tail * (i === 1 ? 1.25 : 1), 4).rotateX(-Math.PI / 2).translate(x, 0, -0.3 - tail * 0.55), gl)), ball(0, 0.02, 0.1, 0.1, 0.09, 0.12, 5, gl)), glow: true },
      { name: "wingL", g: mirror(wing(0.45, 0.12, col, gl)) },
      { name: "wingR", g: wing(0.45, 0.12, col, gl) },
    ];
    this.hearth = new Kind(g, feather("#c8704a", "#ff9a50", 0.35), ROOSTS.length, plain, glow);
    this.courier = new Kind(g, [...feather("#d0402a", "#ffc040", 1.1, 0.16), { name: "sparks", g: one(...Array.from({ length: 6 }, (_, i) => ball(0, 0, -1.4 - i * 0.9, 0.05, 0.05, 0.05, 4, "#ffd070"))), glow: true }], 30, plain, glow);
    this.great = new Kind(g, [...feather("#f0e0c0", "#ffd060", 0.8, 0.2), { name: "seats", g: one(box(0.22, 0.05, 0.5, 0, 0.17, 0.05, "#7a2f2f"), ...[-0.15, 0, 0.15, 0.3].map((z) => box(0.12, 0.08, 0.08, 0, 0.21, z - 0.05, "#b8323a"))) }], 2, plain, glow);
    const scale = (c: string): Part[] => [
      { name: "body", g: one(lathe([[0.001, -1.3], [0.04, -1.0], [0.1, -0.5], [0.15, -0.1], [0.14, 0.25], [0.08, 0.45], [0.001, 0.5]], 7, c).rotateX(Math.PI / 2), rod([0, 0.05, 0.42], [0, 0.2, 0.75], 0.055, c, 5), box(0.1, 0.08, 0.24, 0, 0.21, 0.86, c), ...[-1, 1].map((s) => painted(new THREE.ConeGeometry(0.025, 0.2, 4).rotateX(-1.1).translate(s * 0.04, 0.3, 0.76), "#efe3c8")), ...[[-1, 0.25], [1, 0.25], [-1, -0.3], [1, -0.3]].map(([s, z]) => rod([s * 0.08, -0.05, z], [s * 0.1, -0.2, z - 0.08], 0.025, c, 4))) },
      { name: "wingL", g: mirror(wing(0.7, 0.2, "#4a5a78", "#2a3040", 3)) },
      { name: "wingR", g: wing(0.7, 0.2, "#4a5a78", "#2a3040", 3) },
    ];
    this.cliff = new Kind(g, scale("#5a6a88"), 30, plain, glow);
    this.dray = new Kind(g, [
      { name: "body", g: one(ball(0, 0, 0, 0.32, 0.14, 0.7, 8, "#6a7a5a"), ball(0, 0.04, 0.72, 0.16, 0.1, 0.18, 6, "#6a7a5a"), lathe([[0.12, 0], [0.05, 0.6], [0.001, 0.9]], 6, "#6a7a5a").rotateX(-Math.PI / 2).translate(0, 0, -0.6)) },
      { name: "wingL", g: mirror(wing(0.6, 0.25, "#8a8a6a", "#4a4a3a", 2)), each: 2 },
      { name: "wingR", g: wing(0.6, 0.25, "#8a8a6a", "#4a4a3a", 2), each: 2 },
      // The cabin hangs on four ropes: a long room with windows, a roof of scale shingle, a door.
      { name: "cabin", g: one(box(0.42, 0.32, 1.1, 0, -0.95, 0, "#a0663a"), box(0.48, 0.06, 1.18, 0, -0.62, 0, "#5a3a2a"), ...[-1, 1].flatMap((s) => [-0.35, 0, 0.35].map((z) => box(0.02, 0.1, 0.18, s * 0.215, -0.88, z, "#ffd38a"))), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([s, e]) => rod([s * 0.2, -0.62, e * 0.5], [s * 0.12, -0.08, e * 0.35], 0.008, "#c9a56a", 3))) },
    ], 8, plain, glow);
    this.clinger = new Kind(g, [
      { name: "body", g: one(lathe([[0.001, -0.5], [0.06, -0.45], [0.08, -0.2], [0.08, 0.3], [0.06, 0.45], [0.001, 0.52]], 8, "#8a6a8a").rotateX(Math.PI / 2).scale(1.3, 0.8, 1), ...Array.from({ length: 6 }, (_, i) => [-1, 1].map((s) => rod([s * 0.08, -0.02, -0.4 + i * 0.16], [s * 0.17, -0.1, -0.38 + i * 0.16], 0.015, "#6a4a6a", 4))).flat(), ...Array.from({ length: 6 }, (_, i) => [-1, 1].map((s) => ball(s * 0.17, -0.1, -0.38 + i * 0.16, 0.03, 0.012, 0.03, 4, "#c0a0c0"))).flat(), ball(0, 0.02, 0.52, 0.06, 0.05, 0.07, 6, "#7a5a7a")) },
      { name: "seat", g: one(box(0.11, 0.015, 0.09, 0, 0, 0, "#7a2f2f"), box(0.11, 0.08, 0.015, 0, 0.04, -0.045, "#7a2f2f"), rod([0, -0.04, 0], [0, 0, 0], 0.008, "#3a3430", 4)), each: 5 },
    ], 8, plain, glow);
    this.wyrm = new Kind(g, [{ name: "seg", g: ball(0, 0, 0, 1, 0.8, 1.3, 7, "#d8e8f0"), glow: true }], 6 * 16, plain, glow);
    this.drake = new Kind(g, [
      { name: "body", g: one(ball(0, 0.12, 0, 0.13, 0.12, 0.15, 6), ball(0, 0.23, 0.12, 0.06, 0.06, 0.07, 5), painted(new THREE.ConeGeometry(0.02, 0.06, 4).rotateX(Math.PI / 2).translate(0, 0.22, 0.2), "#e0a040"), painted(new THREE.ConeGeometry(0.03, 0.14, 4).rotateX(-2.2).translate(0, 0.16, -0.16), "#7a3a2a"), rod([-0.05, 0.03, 0], [-0.05, -0.0, 0.02], 0.012, "#e0a040", 3), rod([0.05, 0.03, 0], [0.05, -0.0, 0.02], 0.012, "#e0a040", 3), ...[-1, 1].map((s) => ball(s * 0.12, 0.14, -0.01, 0.03, 0.06, 0.1, 4, "#8a4a2a"))) },
    ], 60, plain, glow);

    // Where they go. Every loop is clear of everything by its room, or it is not used.
    let was = performance.now();
    const took = (what: string) => {
      this.took[what] = Math.round(performance.now() - was);
      was = performance.now();
    };
    const plan = bakedBeasts() ?? planBeasts(false, took);
    this.loops = { courier: plan.loops.courier.slice(0, small ? 6 : 12), great: plan.loops.great, dray: plan.loops.dray, cliff: plan.loops.cliff, wyrm: plan.loops.wyrm.slice(0, small ? 3 : 6) };
    this.walls = plan.walls.slice(0, small ? 4 : 8);
    this.perched = plan.perched.slice(0, small ? 8 : 16);
    // Kettle-drakes in the yards: a few beside doors on low terraces.
    took("perched");
    this.yards = [...DOORS.values()].filter((_, i) => dice(i * 0.71) < 0.05).slice(0, 60).map((d) => {
      const [rock, body] = d.terrace.split(":");
      const b = ROCK[rock].bodies[+body];
      // A little in from the door, towards the middle of the crown.
      const l = Math.hypot(b.x - d.at[0], b.z - d.at[2]) || 1;
      const at: P3 = [d.at[0] + ((b.x - d.at[0]) / l) * 2.5, d.at[1], d.at[2] + ((b.z - d.at[2]) / l) * 2.5];
      // The ground round its little circle, found once.
      const ground = Array.from({ length: 24 }, (_, j) => {
        const y = topAt(b, at[0] + Math.sin((j / 24) * TAU) * 0.8, at[2] + Math.cos((j / 24) * TAU) * 0.8);
        return Number.isFinite(y) ? y : at[1];
      });
      return { at, b, ground };
    });
  }
  tick(t: number, hour: number, eye: THREE.Vector3 | null) {
    void eye;
    this.riders = [];
    const night = hour < 5.5 || hour > 20;
    const kinds = [this.courier, this.great, this.dray, this.cliff, this.clinger, this.wyrm, this.drake];
    for (const k of kinds) k.begin();
    const flapper = (k: Kind, mat: THREE.Matrix4, flap: number, sx: number, sy: number, sz: number, len = 1) => {
      k.put("wingL", wingAt(mat, sx, sy, sz, flap, -1, len));
      k.put("wingR", wingAt(mat, sx, sy, sz, flap, 1, len));
    };
    // Hearth phoenixes on their roosts: preening, now and then a stretch of the wings.
    // They sit nearly still: each is set anew every fourth picture, by turns, unless it is stretching its wings.
    this.frame++;
    const h = this.hearth.meshes;
    ROOSTS.forEach((r, i) => {
      const stretch = Math.max(0, Math.sin(t * 0.37 + i * 1.7)) ** 8;
      if (stretch < 0.01 && (i + this.frame) % 4 && this.frame > 1) return;
      const bob = Math.sin(t * 1.3 + i) * 0.03;
      const m = frame([r.at[0], r.at[1] + 0.3 + bob, r.at[2]], [Math.sin(i * 2.4 + Math.sin(t * 0.2 + i) * 0.6), 0, Math.cos(i * 2.4 + Math.sin(t * 0.2 + i) * 0.6)], 0, 1.1);
      h.body.setMatrixAt(i, m);
      h.glow.setMatrixAt(i, m);
      h.glow.setColorAt(i, tone(night ? "#ffb050" : "#ff8040"));
      const flap = -1.1 + stretch * 1.6 + Math.sin(t * 9) * 0.1 * stretch;
      h.wingL.setMatrixAt(i, wingAt(m, 0.1, 0.05, 0.02, flap, -1, 0.9));
      h.wingR.setMatrixAt(i, wingAt(m, 0.1, 0.05, 0.02, flap, 1, 0.9));
    });
    for (const m of Object.values(h)) m.count = ROOSTS.length;
    // Couriers: swift, wings beating fast, a line of sparks behind.
    const fly = (k: Kind, l: Loop, speed: number, scale: number, beat: number, i: number, extra?: (m: THREE.Matrix4) => void) => {
      const { at, ahead } = onLoop(l, t * speed + i * 97);
      const turn = onLoop(l, t * speed + i * 97 + 6).ahead;
      const roll = Math.max(-0.7, Math.min(0.7, (ahead[0] * turn[2] - ahead[2] * turn[0]) * 4));
      const m = frame(at, ahead, roll, scale);
      k.put("body", m);
      if (k.meshes.glow) k.put("glow", m);
      flapper(k, m, Math.sin(t * beat + i) * 0.7 - 0.1, 0.12, 0.05, 0.05);
      extra?.(m);
      return { at, ahead, m };
    };
    this.loops.courier.forEach((l, i) => fly(this.courier, l, 9, 1.3, 14, i, (m) => this.courier.put("sparks", m)));
    // Great phoenixes, slow beats and long glides, four riders each in padded seats.
    this.loops.great.forEach((l, i) => {
      const { at, ahead } = fly(this.great, l, 5, 14, 1.4, i, (m) => this.great.put("seats", m));
      const face = Math.atan2(ahead[0], ahead[2]);
      for (let s = 0; s < 4; s++) {
        const back = -0.1 + s * 0.15;
        this.riders.push({ who: lookOf(s % 2 ? "wingfolk" : "kettler", 900 + i * 4 + s), at: add(at, [ahead[0] * back * 14, 0.21 * 14 + 0.2, ahead[2] * back * 14]), face, pose: act("sit", t + s) });
      }
    });
    // Skydrays with their cabins.
    this.loops.dray.forEach((l, i) => fly(this.dray, l, 3.5, 7, 1.1, i, (m) => {
      this.dray.put("cabin", m);
      // the second pair of wings, behind the first
      this.dray.put("wingL", wingAt(m, 0.2, 0.04, -0.35, Math.sin(t * 1.1 + i + 1.2) * 0.6, -1, 0.8));
      this.dray.put("wingR", wingAt(m, 0.2, 0.04, -0.35, Math.sin(t * 1.1 + i + 1.2) * 0.6, 1, 0.8));
    }));
    this.loops.cliff.forEach((l, i) => fly(this.cliff, l, 11, 3.4, 3, i));
    // The post: couriers between two crowns, sitting with wings folded while the keeper takes the letters.
    POSTS.forEach((p, i) => {
      const now = postAt(p, t);
      const m = frame(now.at, now.down ? [now.ahead[0], 0, now.ahead[2]] : now.ahead, 0, 1.3);
      this.courier.put("body", m);
      this.courier.put("glow", m);
      if (!now.down) this.courier.put("sparks", m);
      flapper(this.courier, m, now.down ? -1.15 + Math.max(0, Math.sin(t * 0.8 + i)) ** 12 * 1.2 : Math.sin(t * 14 + i) * 0.7 - 0.1, 0.12, 0.05, 0.05);
    });
    // Pockmark the skydray, down on The Apron while the handlers unload the cabin, then up and away.
    FERRIES.forEach((f, i) => {
      const now = ferryAt(f, t);
      const m = frame(now.at, now.down ? [now.ahead[0], 0, now.ahead[2]] : now.ahead, 0, 7);
      this.dray.put("body", m);
      this.dray.put("cabin", m);
      const beat = now.down ? -1.0 : Math.sin(t * 1.1 + i) * 0.6;
      flapper(this.dray, m, beat, 0.12, 0.05, 0.05);
      this.dray.put("wingL", wingAt(m, 0.2, 0.04, -0.35, now.down ? -1.0 : Math.sin(t * 1.1 + i + 1.2) * 0.6, -1, 0.8));
      this.dray.put("wingR", wingAt(m, 0.2, 0.04, -0.35, now.down ? -1.0 : Math.sin(t * 1.1 + i + 1.2) * 0.6, 1, 0.8));
    });
    this.perched.forEach((p, i) => {
      const look = i * 2.1 + Math.sin(t * 0.17 + i) * 0.9;
      if (p.dragon) {
        const m = frame([p.at[0], p.at[1] + 0.7, p.at[2]], [Math.sin(look), 0.1, Math.cos(look)], 0, 3.4);
        this.cliff.put("body", m);
        flapper(this.cliff, m, -1.25 + Math.max(0, Math.sin(t * 0.23 + i)) ** 14 * 1.4, 0.1, 0.05, 0.1);
      } else {
        const m = frame([p.at[0], p.at[1] + 0.25, p.at[2]], [Math.sin(look), 0, Math.cos(look)], 0, 1.3);
        this.courier.put("body", m);
        this.courier.put("glow", m);
        flapper(this.courier, m, -1.1 + Math.max(0, Math.sin(t * 0.5 + i * 1.3)) ** 10 * 1.5, 0.1, 0.05, 0.02, 0.9);
      }
    });
    // The courted dragons sit on The Apron, wings folded, looking anywhere but at the young rider.
    COURTED.forEach((c, i) => {
      const y = skinY(c.skin, c.at[0], c.at[2], t) + 0.7;
      const look = c.face + Math.sin(t * 0.13 + i * 2) * 0.8;
      const m = frame([c.at[0], y, c.at[2]], [Math.sin(look), 0.05, Math.cos(look)], 0, 3.4);
      this.cliff.put("body", m);
      flapper(this.cliff, m, -1.25 + Math.max(0, Math.sin(t * 0.21 + i)) ** 12 * 1.2, 0.1, 0.05, 0.1);
    });
    // Clingers up and down their walls; the seats on their backs stay level.
    this.walls.forEach((w, i) => {
      const b = ROCKS[w.rock].bodies[w.body];
      const span = w.hi - w.lo;
      const u = (t * 1.4 + i * 37) % (span * 2 + 20);
      const going = u < span + 10;
      const y = going ? w.lo + Math.min(span, Math.max(0, u - 5)) : w.hi - Math.min(span, Math.max(0, u - span - 15));
      const a = w.a + Math.sin(y * 0.03) * 0.2;
      const r = edge(b, a, y) + 0.5;
      const p = place(b, [Math.sin(a) * r, y, Math.cos(a) * r]);
      const out: P3 = unit([p[0] - b.x, 0, p[2] - b.z]);
      const up: P3 = going ? [0, 1, 0] : [0, -1, 0];
      // Its frame: forward up (or down) the wall, its back away from the rock.
      const L = 12;
      const f = up;
      const rgt = cross(f, out);
      M.set(rgt[0] * L, out[0] * L, f[0] * L, p[0], rgt[1] * L, out[1] * L, f[1] * L, p[1], rgt[2] * L, out[2] * L, f[2] * L, p[2], 0, 0, 0, 1);
      this.clinger.put("body", M);
      for (let s = 0; s < 5; s++) {
        const seat = add(add(p, out, 1.25), f, (-0.3 + s * 0.15) * L);
        const face = Math.atan2(out[0], out[2]);
        S.compose(V1.set(...seat), Q.setFromAxisAngle(Y_, face), V2.set(L, L, L));
        this.clinger.put("seat", S);
        if ((s + i) % 3 !== 2) this.riders.push({ who: lookOf(s % 2 ? "carver" : "fogfolk", 700 + i * 5 + s), at: [seat[0] - out[0] * 0.3, seat[1] - 0.45, seat[2] - out[2] * 0.3], face, pose: act("sit", t + s) });
      }
    });
    // Fog wyrms swim at the top of the fog, rising and sinking with its tide.
    const fogY = tideAt(hour);
    if (fogY >= WYRM_FOG) this.loops.wyrm.forEach((l, i) => {
      for (let s = 0; s < 16; s++) {
        const { at, ahead } = onLoop(l, t * 4 + i * 211 - s * 1.6);
        const sway = Math.sin(t * 2 + s * 0.6) * 0.8;
        const side: P3 = [ahead[2], 0, -ahead[0]];
        const k = 1 - s / 18;
        // Rarely seen whole: the middle dips under the fog.
        const dip = Math.sin(s * 0.5 + t * 0.4) * 0.9 - 0.4;
        M.compose(V1.set(at[0] + side[0] * sway, fogY + dip, at[2] + side[2] * sway), Q.setFromUnitVectors(Z, V3_.set(...ahead)), V2.set(0.8 * k, 0.8 * k, 0.9));
        this.wyrm.put("seg", M, tone(night ? "#e0f4ff" : "#b8ccd8"));
      }
    });
    // Kettle-drakes peck about their yards.
    this.yards.forEach(({ at: y, ground }, i) => {
      const a = t * 0.3 + i;
      const p: P3 = [y[0] + Math.sin(a) * 0.8, 0, y[2] + Math.cos(a) * 0.8];
      const g = ground[((Math.round((a / TAU) * 24) % 24) + 24) % 24];
      const peck = Math.max(0, Math.sin(t * 4 + i * 2)) ** 6;
      const m = frame([p[0], g, p[2]], [Math.cos(a), -peck * 0.6, -Math.sin(a)], 0, 1.4);
      this.drake.put("body", m);
    });
    for (const k of [...kinds, this.hearth]) k.end();
  }
}
export { gap, onFace };

/** Where the creatures go (their loops clear of everything, the clingers' faces, the perches): the long part of making
 * them (5 s), so it is baked with the errands (bake.ts `beasts`) and worked out afresh only without the bake. */
export interface BeastsPlan {
  loops: { courier: Loop[]; great: Loop[]; dray: Loop[]; cliff: Loop[]; wyrm: Loop[] };
  walls: { rock: number; body: number; a: number; lo: number; hi: number }[];
  perched: { at: P3; dragon: boolean }[];
}
export function planBeasts(small: boolean, took: (what: string) => void = () => {}): BeastsPlan {
  const big = PERCHES.filter((p) => p.size === "dragon");
  const courier = STOPS.map((s, i) => findLoop(`courier-${i}`, 31 + i * 7, [s.at[0], s.at[2]], 70, s.at[1] + 26, 2.5, { many: 6 })).filter((l): l is Loop => !!l).slice(0, small ? 6 : 12);
  took("courier");
  const great = [findLoop("great-0", 7, [0, 0], 330, 470, 14, { many: 8, wobble: 0.15, rise: 0.05 }), findLoop("great-1", 91, [120, 40], 260, 445, 14, { many: 8, wobble: 0.15, rise: 0.05 })].filter((l): l is Loop => !!l);
  took("great");
  const dray = [0, 1, 2, 3].map((i) => findLoop(`dray-${i}`, 211 + i * 13, [SKINS[i].x, SKINS[i].z], 140, 300 + i * 18, 9, { many: 7, wobble: 0.2, rise: 0.06 })).filter((l): l is Loop => !!l);
  took("dray");
  const cliff = Array.from({ length: 8 }, (_, i) => {
    const p = big[(i * 7) % Math.max(1, big.length)];
    return p ? findLoop(`cliff-${i}`, 401 + i * 11, [p.at[0], p.at[2]], 90, p.at[1] + 40, 4, { many: 6, wobble: 0.35, rise: 0.25 }) : null;
  }).filter((l): l is Loop => !!l);
  // Fog wyrms swim at the top of the fog when it is high (from dusk to morning); by day they keep under it, rarely
  // seen. Their loops are tried at the fog's height of the evening, and kept only if clear at every height it reaches
  // while they are up.
  const wyrm: Loop[] = [];
  // The open water of the fog between the towers, as a grid of cells clear at every height the wyrms swim at; a wyrm
  // swims from one cell along the open ones as far as it can go, and back the same way. (58: the eye of the skiff ride
  // over the highest fog.)
  took("cliff");
  const STEP = 15;
  const [nx, nz] = [96, 76];
  const open = new Uint8Array(nx * nz);
  const at = (i: number, j: number): [number, number] => [(i - nx / 2) * STEP, (j - nz / 2) * STEP];
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const [x, z] = at(i, j);
      if (Math.hypot(x / 720, z / 560) > 1) continue;
      if ([36, WYRM_FOG, 52, 58].every((y) => clearOf([[x, y, z]], 4, { ends: 0 }))) open[i * nz + j] = 1;
    }
  for (let w = 0; w < 400 && wyrm.length < (small ? 3 : 6); w++) {
    const s0 = Math.floor(dice(w * 3.7 + 0.1) * nx * nz);
    if (!open[s0]) continue;
    const prev = new Int32Array(nx * nz).fill(-1);
    const dist = new Int32Array(nx * nz).fill(-1);
    dist[s0] = 0;
    const todo = [s0];
    let far_ = s0;
    for (let h = 0; h < todo.length; h++) {
      const c = todo[h];
      const [i, j] = [Math.floor(c / nz), c % nz];
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const [a, b] = [i + di, j + dj];
        if (a < 0 || b < 0 || a >= nx || b >= nz) continue;
        const d = a * nz + b;
        if (!open[d] || dist[d] >= 0) continue;
        dist[d] = dist[c] + 1;
        prev[d] = c;
        todo.push(d);
        if (dist[d] > dist[far_] && dist[d] <= 28) far_ = d;
      }
    }
    if (dist[far_] < 10) continue;
    const path: number[] = [];
    for (let c = far_; c >= 0; c = prev[c]) path.unshift(c);
    const way = path.filter((_, k) => k % 2 === 0).map((c): P3 => {
      const [x, z] = at(Math.floor(c / nz), c % nz);
      return [x, 36, z];
    });
    const pts = smoothLoop([...way, ...way.slice(1, -1).reverse()], 6);
    if ([36, WYRM_FOG, 52, 58].every((y) => loopClear(pts.map((p): P3 => [p[0], y, p[2]]), 3))) {
      wyrm.push(loopOf(`wyrm-${wyrm.length}`, pts, 3));
      for (const c of path) open[c] = 0;
    }
  }
  const atEvery = wyrm;
  took("wyrm");
  // Clingers on the tall broad drums: up and down one face.
  // A face is used only if the air beside it, where the clinger's back and seats go, is clear all the way up.
  const walls = ROCKS.filter((k) => k.fam === "drum" && k.top > 120)
    .flatMap((k, i) => {
      const bi = k.bodies.reduce((best, b, j) => (b.top - Math.max(b.lo, 12) > k.bodies[best].top - Math.max(k.bodies[best].lo, 12) && !b.aside ? j : best), 0);
      const b = k.bodies[bi];
      const [lo, hi] = [Math.max(b.lo + 4, 14), b.top - 3];
      if (hi - lo < 30) return [];
      for (let n = 0; n < 8; n++) {
        const a = dice(i + 0.4) * TAU + (n * TAU) / 8;
        const col: P3[] = [];
        for (let y = lo - 6; y <= hi + 6; y += 0.7) {
          const aa = a + sin(y * 0.03) * 0.2;
          const r = edge(b, aa, Math.min(b.top - 0.5, Math.max(b.lo, y))) + CLING_EYE;
          col.push(place(b, [sin(aa) * r, y + 1, cos(aa) * r]));
        }
        if (clearOf(col, 1.0, { ends: 0 })) return [{ rock: ROCKS.indexOf(k), body: bi, a, lo, hi }];
      }
      return [];
    })
    .slice(0, small ? 4 : 8);
  // Resting on the crowns: a phoenix anywhere there is room over its head, a dragon where the crown is broad.
  took("walls");
  const perched = PERCHES.filter((p, i) => dice(i + 0.61) < (p.size === "dragon" ? 0.12 : 0.08) && clearOf([[p.at[0], p.at[1] + 2.5, p.at[2]]], 1.6, { ends: 0 }))
    .slice(0, small ? 8 : 16)
    .map((p) => ({ at: p.at, dragon: p.size === "dragon" }));
  took("perched");
  return { loops: { courier, great, dray, cliff, wyrm: atEvery }, walls, perched };
}
