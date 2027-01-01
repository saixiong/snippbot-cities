/**
 * What moves and is not alive (section 7: "Three things move machines, and only three: wind, weight and wings (or feet).
 * Heat comes from phoenixes."), and what it runs on, which one can see:
 *
 * - **The Long Swings** (weight, and feet): a basket on a rope from a cable strung between two masts, one on each of two
 *   towers. It swings as a pendulum from one landing to the other; a hauler at each landing catches it and pushes it off
 *   again, which keeps it swinging. Swings in a chain share landings and the same rope length, so they meet: step off
 *   one, onto the next, and do not dawdle.
 * - **Fog-skiffs** (wings or feet: a wyrm): shallow boats held up by two bladders of warm phoenix breath, towed by a fog
 *   wyrm on a line, with a lantern and a bell.
 * - **Sail wheels** (wind): on high crowns, four sails turn with the wind and work a pump rod down into a cistern.
 *
 * `DRIVES` lists every moving machine and what drives it; the checks follow each back to wind, weight or wings.
 */
import * as THREE from "three";
import { add, cos, dice, far, lerp3, mix, sin, TAU, type P3 } from "../base";
import { ROCK, ROCKS } from "../plan";

import { tideAt } from "../air";
import { crownAt, edge, place, type Body } from "../stone";
import { topAt } from "../strewn";
import { act, type Pose } from "./acts";
import { lookOf, type Look } from "./folk";
import { addWalk, DOORS, STAIRS } from "./roads";
import { box, lathe, one, painted, rod, ball, ring } from "./shapes";
import { onLoop, type Loop , clearOf } from "./flight";

/** Pull of weight, in canyon units a second each second (9.8 m/s², 1 unit = 2 m). */
export const G = 4.9;
export interface Swing {
  id: string;
  /** its two landings, where the basket stops for a moment, and the masts beside them */
  a: P3;
  b: P3;
  mastA: P3;
  mastB: P3;
  /** where the rope hangs from the cable, and how long it is */
  pivot: P3;
  rope: number;
  /** the angle out to each landing, and the turn of the swing's plane */
  reach: number;
  /** seconds into its beat at time 0 */
  phase: number;
  chain: number;
  /** the jetties: from the crown out to the landing */
  jetties: [P3, P3][];
}
export interface Drive {
  id: string;
  what: string;
  by: "wind" | "weight" | "wings";
  /** what one sees doing it */
  seen: string;
}
const ROPE = 26;
/** From the rope's end down to the basket's floor, which is at the landing when the swing is there. */
export const HANG = 1.05;
/** The swing's basket at time t: a pendulum between its landings. */
export const swingAt = (s: Swing, t: number): { at: P3; angle: number } => {
  const w = Math.sqrt(G / s.rope);
  const angle = s.reach * cos(w * t + s.phase);
  const u = 0.5 + (0.5 * sin(angle)) / sin(s.reach);
  const flat = lerp3(s.a, s.b, u);
  const along = Math.hypot(s.b[0] - s.a[0], s.b[2] - s.a[2]);
  void along;
  return { at: [flat[0], s.pivot[1] - s.rope * cos(angle), flat[2]], angle };
};
/** The basket's path, for checks: so many points from one landing to the other. */
export const swingPath = (s: Swing, n = 24): P3[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const ang = -s.reach + (2 * s.reach * i) / n;
    const u = 0.5 + (0.5 * sin(ang)) / sin(s.reach);
    const flat = lerp3(s.a, s.b, u);
    return [flat[0], s.pivot[1] - s.rope * cos(ang), flat[2]];
  });
/**
 * Swings between towers, each checked clear along its whole sweep, its rope and its cable. A swing's two landings are
 * small jetties built out past the rims of two crowns that face each other (a basket swinging from a crown's top would cut
 * its rim), level with each other; its masts stand on the crowns behind them, in line, so the cable runs over the middle.
 * Swings that leave from the same crown make a chain: one steps off, crosses the crown and takes the next.
 */
export const SWINGS: Swing[] = (() => {
  const out: Swing[] = [];
  const terraces = new Map<string, { rock: string; b: Body }>();
  for (const d of DOORS.values()) {
    const [rock, body] = d.terrace.split(":");
    terraces.set(d.terrace, { rock, b: ROCK[rock].bodies[+body] });
  }
  const list = [...terraces.entries()].filter(([, t]) => t.b.top > 30);
  const rimAt = (b: Body, a: number, f: number): P3 => {
    const R = edge(b, a, Math.min(b.top, crownAt(b, a, 1)));
    return place(b, [sin(a) * R * f, crownAt(b, a, f), cos(a) * R * f]);
  };
  const used = new Set<string>();
  let chain = 0;
  for (const [ida, ta] of list) {
    if (out.length >= 12) break;
    if (used.has(ida)) continue;
    for (const [idb, tb] of list) {
      if (tb.rock === ta.rock || used.has(idb)) continue;
      const gapAB = Math.hypot(tb.b.x - ta.b.x, tb.b.z - ta.b.z) - ta.b.r - tb.b.r;
      if (gapAB < 10 || gapAB > 36) continue;
      const aA = Math.atan2(tb.b.x - ta.b.x, tb.b.z - ta.b.z);
      const aB = aA + Math.PI;
      const [ja, jb] = [rimAt(ta.b, aA, 0.8), rimAt(tb.b, aB, 0.8)];
      if (Math.abs(ja[1] - jb[1]) > 0.8) continue;
      const y = Math.max(ja[1], jb[1]);
      const [ea, eb] = [rimAt(ta.b, aA, 1), rimAt(tb.b, aB, 1)];
      const dir: P3 = [(eb[0] - ea[0]) / (far(ea, eb) || 1), 0, (eb[2] - ea[2]) / (far(ea, eb) || 1)];
      // The landings: 1.8 past each rim, at the jetties' height.
      const a: P3 = [ea[0] + dir[0] * 1.8, y, ea[2] + dir[2] * 1.8];
      const b: P3 = [eb[0] - dir[0] * 1.8, y, eb[2] - dir[2] * 1.8];
      const d = Math.hypot(b[0] - a[0], b[2] - a[2]);
      if (d / 2 > ROPE * 0.8 || d < 12) continue;
      const H = Math.sqrt(ROPE * ROPE - (d / 2) ** 2);
      const pivot: P3 = [(a[0] + b[0]) / 2, y + H + HANG, (a[2] + b[2]) / 2];
      const back = (p: P3, s: number, from: P3): P3 => [p[0] - dir[0] * s * (far(p, from) + 1.2), y, p[2] - dir[2] * s * (far(p, from) + 1.2)];
      const mastA = back(a, 1, ja);
      const mastB = back(b, -1, jb);
      const s: Swing = { id: `swing-${out.length + 1}`, a, b, mastA, mastB, pivot, rope: ROPE, reach: Math.atan2(d / 2, H), phase: 0, chain, jetties: [[ja, a], [jb, b]] };
      const mine = (k: { id: string }) => k.id === ta.rock || k.id === tb.rock;
      const sweep = swingPath(s, 40).map((p): P3 => [p[0], p[1] - HANG + 1.2, p[2]]);
      if (!clearOf(sweep, 1.4, { rocks: mine, ends: 2 })) continue;
      let ok = true;
      for (const ang of [-s.reach * 0.6, 0, s.reach * 0.6]) {
        const u = 0.5 + (0.5 * sin(ang)) / sin(s.reach);
        const low: P3 = [mix(a[0], b[0], u), pivot[1] - ROPE * cos(ang), mix(a[2], b[2], u)];
        if (!clearOf(Array.from({ length: 9 }, (_, i) => lerp3(pivot, low, i / 8)), 0.8, { rocks: mine, ends: 0 })) ok = false;
      }
      const cable = Array.from({ length: 13 }, (_, i) => lerp3([mastA[0], pivot[1] + 0.3, mastA[2]], [mastB[0], pivot[1] + 0.3, mastB[2]], i / 12));
      if (!ok || !clearOf(cable, 0.8, { rocks: mine, ends: 1 })) continue;
      // The masts stand on crown, and nothing is in the way of a body on the jetties.
      if (![[mastA, ta.b], [mastB, tb.b]].every(([m, bb]) => Number.isFinite(topAt(bb as Body, (m as P3)[0], (m as P3)[2])))) continue;
      out.push(s);
      used.add(ida);
      used.add(idb);
      chain++;
      break;
    }
  }
  // Every jetty is a walk: people stand and step on it.
  for (const s of out) for (const [from, to] of s.jetties) addWalk([from, [(from[0] + to[0]) / 2, to[1], (from[2] + to[2]) / 2], to], 0.8);
  return out;
})();
/** Sail wheels on high crowns, turning in the wind and working a pump. */
export const WHEELS: { id: string; at: P3; face: number }[] = ROCKS.filter((k) => (k.fam === "table" || k.fam === "needle") && k.top > 120)
  .filter((_, i) => i % 5 === 0)
  .slice(0, 14)
  .map((k, i) => {
    const b = k.bodies.reduce((p, q) => (q.top > p.top ? q : p));
    const a = dice(i + 0.2) * TAU;
    const r = b.r * 0.45;
    const at = place(b, [sin(a) * r, crownAt(b, a, 0.45), cos(a) * r]);
    return { id: `wheel-${k.id}`, at, face: 2.2 };
  })
  .filter((w) => clearOf([[w.at[0], w.at[1] + 7, w.at[2]], [w.at[0], w.at[1] + 10, w.at[2]]], 3.2, { ends: 0 }));
/**
 * Sand lifts (weight): a cage up the face of a mass beside its stair, from the terrace under it to a jetty at its crown.
 * It hangs from a boom on the crown; over the boom's pulley a bag of sand on the other end of the rope goes down as the
 * cage goes up. The operator on the jetty fills the bag from the hopper to bring the cage up and lets sand out to send it
 * down: weight does the work, and one can see it.
 */
export interface Lift {
  id: string;
  /** the column the cage runs in: its foot on the terrace below, its top at the jetty */
  foot: P3;
  top: P3;
  /** where the counterweight runs, beside the cage, and the boom's foot on the crown */
  bag: P3;
  boom: P3;
  jetty: [P3, P3];
  rock: string;
}
export const LIFTS: Lift[] = (() => {
  const out: Lift[] = [];
  for (const s of STAIRS) {
    if (out.length >= 8) break;
    const k = ROCK[s.rock];
    const b = k.bodies[s.to];
    const under = k.bodies[s.from];
    if (b.top - under.top < 14) continue;
    for (const da of [-0.6, 0.6, -1.1, 1.1]) {
      const a0 = Math.atan2(s.treads[0][0] - b.x, s.treads[0][2] - b.z) + da;
      const out_: P3 = [sin(a0), 0, cos(a0)];
      // The column stands clear of the face by its widest ledge between foot and crown.
      let r = 0;
      for (let y = under.top; y <= b.top; y += 1) r = Math.max(r, edge(b, a0, Math.min(b.top - 0.3, Math.max(b.lo, y))));
      r += 1.8;
      const at = (y: number): P3 => [b.x + out_[0] * r, y, b.z + out_[2] * r];
      const fy = topAt(under, at(0)[0], at(0)[2]);
      if (!Number.isFinite(fy) || Math.abs(fy - under.top) > 1.5) continue;
      const foot = at(fy);
      const top = at(b.top);
      const side: P3 = [out_[2] * 1.3, 0, -out_[0] * 1.3];
      const bag: P3 = [top[0] + side[0], b.top, top[2] + side[2]];
      const col: P3[] = [];
      for (let y = fy + 0.5; y <= b.top + 4; y += 0.7) col.push(at(y), [bag[0], y, bag[2]]);
      if (!clearOf(col, 0.9, { rocks: (q) => q === k, ends: 0 })) continue;
      const crown = place(b, [sin(a0) * edge(b, a0, b.top - 0.5) * 0.8, crownAt(b, a0, 0.8), cos(a0) * edge(b, a0, b.top - 0.5) * 0.8]);
      if (!Number.isFinite(topAt(b, crown[0], crown[2]))) continue;
      const jettyEnd: P3 = [top[0] - out_[0] * 0.9, crown[1], top[2] - out_[2] * 0.9];
      out.push({ id: `lift-${out.length + 1}`, foot, top: [top[0], crown[1], top[2]], bag, boom: crown, jetty: [crown, jettyEnd], rock: k.id });
      break;
    }
  }
  for (const l of out) addWalk(l.jetty, 0.8);
  return out;
})();
/** Where a lift's cage floor is at time t: a wait at the foot, up, a wait at the top, down. */
export const liftAt = (l: Lift, t: number) => {
  const h = l.top[1] - l.foot[1];
  const go = h / 0.9;
  const P = 2 * go + 24;
  const u = (((t + l.foot[0]) % P) + P) % P;
  const y = u < 12 ? 0 : u < 12 + go ? (u - 12) / go : u < 24 + go ? 1 : 1 - (u - 24 - go) / go;
  return { cage: l.foot[1] + y * h, bag: l.top[1] + 3 - y * h * 0.92, moving: !(u < 12 || (u >= 12 + go && u < 24 + go)) };
};
export const DRIVES: Drive[] = [
  ...LIFTS.map((l): Drive => ({ id: l.id, what: "a sand lift", by: "weight", seen: "a cage on a rope over the boom's pulley, a bag of sand on the other end; the operator fills it or lets it run" })),
  ...SWINGS.map((s): Drive => ({ id: s.id, what: "a Long Swing", by: "weight", seen: `a pendulum on its rope from the cable between two masts; the haulers at ${s.a.map(Math.round).join(",")} and ${s.b.map(Math.round).join(",")} push it off` })),
  ...WHEELS.map((w): Drive => ({ id: w.id, what: "a sail wheel and pump", by: "wind", seen: "four sails turned by the wind, a crank and a pump rod into the cistern" })),
];

export interface Rider {
  who: Look;
  at: P3;
  face: number;
  pose: Pose;
}
export class Machines {
  readonly group = new THREE.Group();
  riders: Rider[] = [];
  private parts: Record<string, THREE.InstancedMesh> = {};
  private M = new THREE.Matrix4();
  constructor(plain: THREE.Material, glow: THREE.Material) {
    const add_ = (name: string, g: THREE.BufferGeometry, n: number, m = plain) => {
      const it = new THREE.InstancedMesh(g, m, Math.max(1, n));
      it.frustumCulled = false;
      it.count = 0;
      it.setColorAt(0, new THREE.Color("#fff"));
      this.parts[name] = it;
      this.group.add(it);
    };
    // A basket: woven, padded, a rail round it. Rope from 0 up to 1 along y.
    add_("basket", one(lathe([[0.001, 0], [1.0, 0.05], [1.15, 0.9], [1.2, 1.0]], 10, "#c9a56a"), lathe([[1.15, 0.95], [1.25, 1.05]], 10, "#b8323a")), SWINGS.length);
    add_("rope", rod([0, 0, 0], [0, 1, 0], 0.07, "#c9a56a", 4), SWINGS.length * 2);
    add_("jetty", one(box(1.7, 0.2, 1, 0, -0.1, 0.5, "#8a5d38"), box(0.08, 1.0, 0.08, -0.8, 0.5, 1, "#6b4a2e"), box(0.08, 1.0, 0.08, 0.8, 0.5, 1, "#6b4a2e"), box(1.7, 0.06, 0.06, 0, 1.0, 1, "#c9a56a")), SWINGS.length * 2);
    add_("strut", rod([0, 0, 0], [0, 1, 0], 0.12, "#6b4a2e", 4), SWINGS.length * 2);
    add_("mast", one(rod([0, 0, 0], [0, 1, 0], 0.35, "#6b4a2e", 6), box(1.4, 0.3, 0.3, 0, 1, 0, "#4a3020")), SWINGS.length * 2);
    add_("cable", rod([0, 0, 0], [0, 1, 0], 0.09, "#d8b878", 4), SWINGS.length * 3);
    add_("skiff", one(lathe([[0.001, -0.5], [1.1, -0.35], [1.25, 0], [1.3, 0.1]], 10, "#8a5d38").scale(1, 1, 2.2), ball(-0.9, 2.4, 0, 0.9, 0.8, 1.2, 7, "#efe0c8"), ball(0.9, 2.4, 0, 0.9, 0.8, 1.2, 7, "#efe0c8"), ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([s, e]) => rod([s * 1, 0.1, e * 1.2], [s * 0.9, 1.7, e * 0.6], 0.03, "#c9a56a", 3)), rod([0, 0, 2.4], [0, 2.2, 2.6], 0.05, "#6b4a2e", 4), painted(new THREE.ConeGeometry(0.22, 0.35, 7).translate(0, 1.8, 2.7), "#c0a050")), 8);
    add_("lantern", box(0.3, 0.4, 0.3, 0, 2.0, 2.65, "#ffd38a"), 8, glow);
    add_("tow", rod([0, 0, 0], [0, 1, 0], 0.05, "#c9a56a", 3), 8);
    add_("cage", one(box(1.8, 0.12, 1.8, 0, 0, 0, "#6b4a2e"), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => box(0.08, 2.1, 0.08, x * 0.85, 1.05, z * 0.85, "#6b4a2e")), box(1.8, 0.1, 1.8, 0, 2.1, 0, "#5a3a22"), box(1.8, 0.05, 0.05, 0, 1.0, 0.88, "#c9a56a"), box(1.8, 0.05, 0.05, 0, 1.0, -0.88, "#c9a56a")), LIFTS.length);
    add_("sandbag", one(ball(0, 0, 0, 0.55, 0.8, 0.55, 7, "#b89868"), ring(0.2, 0.05, "#5a3a22", 6).translate(0, 0.75, 0)), LIFTS.length);
    add_("boom", rod([0, 0, 0], [0, 1, 0], 0.22, "#6b4a2e", 5), LIFTS.length * 3);
    add_("liftrope", rod([0, 0, 0], [0, 1, 0], 0.05, "#c9a56a", 3), LIFTS.length * 2);
    add_("wheel", one(...[0, 1, 2, 3].map((i) => painted(new THREE.BoxGeometry(0.15, 3.4, 0.9).translate(0, 2, 0).rotateZ((i * Math.PI) / 2), "#efe0c8")), rod([0, 0, -0.3], [0, 0, 0.5], 0.15, "#6b4a2e", 5)), WHEELS.length);
    add_("tower", one(rod([-1, 0, -1], [0, 8, 0], 0.18, "#6b4a2e", 4), rod([1, 0, -1], [0, 8, 0], 0.18, "#6b4a2e", 4), rod([0, 0, 1.2], [0, 8, 0], 0.18, "#6b4a2e", 4), box(1.6, 1, 1.6, 0, 0, 0, "#7a6a5a")), WHEELS.length);
    add_("pump", rod([0, 0, 0], [0, 1, 0], 0.08, "#3a3430", 4), WHEELS.length);
  }
  private put(name: string, m: THREE.Matrix4) {
    const it = this.parts[name];
    it.setMatrixAt(it.count++, m);
  }
  /** A rod-shaped part (0 to 1 along y) from a to b. */
  private bar(name: string, a: P3, b: P3) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const l = d.length();
    this.M.compose(new THREE.Vector3(...a), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, l, 1));
    this.put(name, this.M);
  }
  /** `windT`: the wind added up over time (roads.ts WAVE, the world's): the sail wheels turn by it (audit A37: the whole
   * elapsed time times the wind threw them round at a change of weather) */
  tick(t: number, hour: number, wyrms: Loop[] = [], windT: number | null = null) {
    const turn_ = t * 0.6 + (windT ?? t * 0.4) * 1.8;
    this.riders = [];
    for (const it of Object.values(this.parts)) it.count = 0;
    const M = this.M;
    for (const s of SWINGS) {
      // The jetties, board and rail, each held up by a strut back to the rock under it.
      for (const [from, to] of s.jetties) {
        const dx = to[0] - from[0];
        const dz = to[2] - from[2];
        const l = Math.hypot(dx, dz);
        M.compose(new THREE.Vector3(...from), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(dx, dz)), new THREE.Vector3(1, 1, l));
        this.put("jetty", M);
        this.bar("strut", [from[0] + dx * 0.15, from[1] - 3, from[2] + dz * 0.15], [to[0], to[1] - 0.2, to[2]]);
      }
      const { at, angle } = swingAt(s, t);
      // Masts beside each landing, the cable over the pivot, the rope down to the basket.
      for (const m of [s.mastA, s.mastB]) {
        M.compose(new THREE.Vector3(m[0], m[1], m[2]), new THREE.Quaternion(), new THREE.Vector3(1, s.pivot[1] + 0.3 - m[1], 1));
        this.put("mast", M);
      }
      const [ca, cb] = [[s.mastA[0], s.pivot[1] + 0.3, s.mastA[2]] as P3, [s.mastB[0], s.pivot[1] + 0.3, s.mastB[2]] as P3];
      this.bar("cable", ca, s.pivot);
      this.bar("cable", s.pivot, cb);
      this.bar("rope", at, s.pivot);
      M.compose(new THREE.Vector3(at[0], at[1] - HANG, at[2]), new THREE.Quaternion(), new THREE.Vector3(0.8, 0.8, 0.8));
      this.put("basket", M);
      const face = Math.atan2(s.b[0] - s.a[0], s.b[2] - s.a[2]);
      this.riders.push({ who: lookOf(s.chain % 2 ? "rigger" : "kettler", 500 + SWINGS.indexOf(s)), at: [at[0], at[1] - HANG + 0.04, at[2]], face: angle > 0 ? face : face + Math.PI, pose: act("cheer", t) });
    }
    const fogY = tideAt(hour);
    if (fogY >= 20) wyrms.forEach((l, i) => {
      // The skiff rides 30 behind the wyrm's head, on the fog, its tow line to the wyrm's middle.
      const head = onLoop(l, t * 4 + i * 211);
      const mid = onLoop(l, t * 4 + i * 211 - 10);
      const boat = onLoop(l, t * 4 + i * 211 - 30);
      const face = Math.atan2(boat.ahead[0], boat.ahead[2]);
      const bob = Math.sin(t * 1.3 + i) * 0.1;
      M.compose(new THREE.Vector3(boat.at[0], fogY + 0.4 + bob, boat.at[2]), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), face), new THREE.Vector3(1, 1, 1));
      this.put("skiff", M);
      this.put("lantern", M);
      const bow: P3 = [boat.at[0] + Math.sin(face) * 2.6, fogY + 0.6, boat.at[2] + Math.cos(face) * 2.6];
      this.bar("tow", bow, [mid.at[0], fogY + 0.2, mid.at[2]]);
      void head;
      this.riders.push({ who: lookOf("fogfolk", 300 + i), at: [boat.at[0] - Math.sin(face) * 1.2, fogY + 0.2 + bob, boat.at[2] - Math.cos(face) * 1.2], face, pose: act("stand", t) });
    });
    for (const l of LIFTS) {
      const { cage, bag } = liftAt(l, t);
      const tip: P3 = [l.top[0], l.top[1] + 4.2, l.top[2]];
      const bagTip: P3 = [l.bag[0], tip[1], l.bag[2]];
      // The boom from the crown out over the column, and its stay back down to the crown; the pulley's beam to the bag.
      this.bar("boom", l.boom, tip);
      this.bar("boom", [l.boom[0], l.boom[1], l.boom[2]], [l.boom[0], tip[1] + 1.5, l.boom[2]]);
      this.bar("boom", tip, bagTip);
      this.bar("liftrope", [l.top[0], cage + 2.1, l.top[2]], tip);
      this.bar("liftrope", [l.bag[0], bag + 0.8, l.bag[2]], bagTip);
      M.compose(new THREE.Vector3(l.top[0], cage, l.top[2]), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
      this.put("cage", M);
      M.compose(new THREE.Vector3(l.bag[0], bag, l.bag[2]), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
      this.put("sandbag", M);
      this.riders.push({ who: lookOf("carver", 1200 + LIFTS.indexOf(l)), at: [l.top[0], cage + 0.06, l.top[2]], face: 0, pose: act("stand", t) });
    }
    for (const w of WHEELS) {
      this.M.compose(new THREE.Vector3(...w.at), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
      this.put("tower", this.M);
      const turn = turn_;
      M.compose(new THREE.Vector3(w.at[0], w.at[1] + 8.4, w.at[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, w.face, turn, "YXZ")), new THREE.Vector3(1, 1, 1));
      this.put("wheel", M);
      const stroke = 1 + Math.sin(turn * 2) * 0.6;
      this.bar("pump", [w.at[0] + 0.3, w.at[1] - 0.5 + stroke * 0.3, w.at[2]], [w.at[0] + 0.3, w.at[1] + 8.2, w.at[2]]);
    }
    for (const it of Object.values(this.parts)) {
      it.visible = it.count > 0;
      it.instanceMatrix.needsUpdate = true;
      it.boundingSphere = null;
    }
  }
}
export { add, far };
