/**
 * What turns, and what turns it. A machine is a list of wheels: each names the one that drives it and how, and one of them
 * is driven by the world: water, wind, a beast, feet, a weight. How fast and which way each goes round is worked out from
 * where they stand, never typed in, and the same list is drawn. So no wheel can turn against its water, and none can hang
 * in the air with nothing to turn it: `faults` says so, and a test asks it for every place.
 */
import * as THREE from "three";
import type { P3 } from "./base";
import type { Kit, Stuff, V3 } from "./kit";
import { COPPER, IRON, LARCH, shade } from "./rock";

export type Axis = "x" | "y" | "z";
/** What moves the first wheel. All in the directions of the place. */
export type Power =
  /** water that falls on the rim of a wheel at a point */
  | { by: "water"; at: P3 }
  /** water that runs under it, and which way */
  | { by: "stream"; way: P3 }
  /** sails: +1 when their leading edge is on the right, looking at them from the wind */
  | { by: "wind"; pitch: 1 | -1 }
  /** somebody walks in it: which way they face */
  | { by: "feet"; way: P3 }
  /** a beast walks round, seen from above: 1 against the clock */
  | { by: "beast"; round: 1 | -1 }
  /** a weight on a rope that comes off the rim at a point and hangs down */
  | { by: "weight"; at: P3 }
  /** steam from the springs: it goes the way its valve is set */
  | { by: "steam"; round: 1 | -1 };
export type Link =
  /** tooth in tooth */
  | "mesh"
  /** on one axle */
  | "shaft"
  /** a belt or a rope round both */
  | "belt";
export interface Wheel {
  id: string;
  at: P3;
  axis: Axis;
  r: number;
  /** how it looks */
  look: "gear" | "lantern" | "drum" | "water" | "sail" | "tread" | "capstan" | "stone" | "none";
  thick?: number;
  col?: string;
  from?: { id: string; how: Link };
  power?: Power;
  /** radians a second, for the first one; the others follow */
  pace?: number;
  /** where its axle rests, as places on the axle: how far from its middle. An axle with no rest hangs in the air. */
  rests: readonly number[];
}
const AXES: Record<Axis, P3> = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const size = (a: P3) => Math.hypot(...a);
const flat = (v: P3, n: P3): P3 => {
  const d = dot(v, n);
  return [v[0] - n[0] * d, v[1] - n[1] * d, v[2] - n[2] * d];
};
/** Which way the world turns a first wheel. */
const sense = (w: Wheel): number => {
  const n = AXES[w.axis];
  const p = w.power!;
  const turned = (at: P3, push: P3) => Math.sign(dot(cross(sub(at, w.at), push), n));
  switch (p.by) {
    case "water":
      return turned(p.at, [0, -1, 0]);
    case "weight":
      return turned(p.at, [0, -1, 0]);
    case "stream":
      return turned([w.at[0], w.at[1] - w.r, w.at[2]], p.way);
    case "feet":
      // Whoever walks forward pushes what is under their feet backward.
      return turned([w.at[0], w.at[1] - w.r, w.at[2]], [-p.way[0], -p.way[1], -p.way[2]]);
    case "wind":
      return p.pitch;
    default:
      return p.round;
  }
};
/** Where two wheels touch: on the rim of the first, towards the second. */
const touch = (a: Wheel, b: Wheel): P3 => {
  const d = flat(sub(b.at, a.at), AXES[a.axis]);
  const l = size(d) || 1;
  return [a.at[0] + (d[0] / l) * a.r, a.at[1] + (d[1] / l) * a.r, a.at[2] + (d[2] / l) * a.r];
};
/** How fast each wheel goes round, in radians a second about its own axis. */
export function speeds(all: readonly Wheel[]): Map<string, number> {
  const out = new Map<string, number>();
  const of = (id: string, seen: string[] = []): number => {
    const was = out.get(id);
    if (was !== undefined) return was;
    const w = all.find((q) => q.id === id);
    if (!w || seen.includes(id)) return 0;
    let v = 0;
    if (w.power) v = sense(w) * (w.pace ?? 0.6);
    else if (w.from) {
      const p = all.find((q) => q.id === w.from!.id);
      const s = of(w.from.id, [...seen, id]);
      if (p && w.from.how === "shaft") v = s;
      else if (p && w.from.how === "belt") v = (s * p.r) / w.r;
      else if (p) {
        const c = touch(p, w);
        const u = cross(AXES[p.axis], sub(c, p.at)).map((q) => q * s) as P3;
        const e = cross(AXES[w.axis], sub(c, w.at));
        v = dot(u, e) / (dot(e, e) || 1);
      }
    }
    out.set(id, v);
    return v;
  };
  for (const w of all) of(w.id);
  return out;
}
/**
 * A wheel on another's shaft has its axle run on into the hub of that one: so it is drawn, and so nothing on one shaft
 * turns with air between it and what turns it. Every place's wheels go through this (`places.ts`).
 */
export function joined(all: readonly Wheel[]): Wheel[] {
  const i = (a: Axis) => ({ x: 0, y: 1, z: 2 })[a];
  return all.map((w) => {
    if (w.from?.how !== "shaft") return w;
    const p = all.find((q) => q.id === w.from!.id);
    if (!p || p.axis !== w.axis) return w;
    const off = p.at[i(w.axis)] - w.at[i(w.axis)];
    if (w.rests.some((r) => Math.abs(r - off) < 0.02)) return w;
    return { ...w, rests: [...w.rests, off] };
  });
}
/** Where along its axis a wheel's axle and body reach. */
const reachOf = (w: Wheel): [number, number] => {
  const c = w.at[{ x: 0, y: 1, z: 2 }[w.axis]];
  const t = w.thick ?? 0.12;
  return [c + Math.min(0, -t, ...w.rests) - 0.14, c + Math.max(0, t, ...w.rests) + 0.14];
};
/** Teeth are as far apart on every wheel, so wheels in mesh keep step: how many a wheel has. */
export const PITCH = 0.3;
export const teethOf = (w: Pick<Wheel, "r">) => Math.max(6, Math.round((2 * Math.PI * w.r) / PITCH));
/** What is wrong with a machine, in words. Nothing, when all is well. */
export function faults(all: readonly Wheel[]): string[] {
  const out: string[] = [];
  const ids = new Set(all.map((w) => w.id));
  if (ids.size !== all.length) out.push("two wheels have one name");
  const v = speeds(all);
  for (const w of all) {
    if (!w.rests.length) out.push(`${w.id}: its axle rests on nothing`);
    if (w.power && w.from) out.push(`${w.id}: driven twice`);
    if (!w.power && !w.from) out.push(`${w.id}: nothing drives it`);
    if (!v.get(w.id)) out.push(`${w.id}: it stands still`);
    if (w.power?.by === "water" || w.power?.by === "weight") {
      const d = size(flat(sub(w.power.at, w.at), AXES[w.axis]));
      if (Math.abs(d - w.r) > 0.35) out.push(`${w.id}: what drives it misses its rim by ${Math.abs(d - w.r).toFixed(2)}`);
      if (w.power.by === "water" && w.power.at[1] < w.at[1]) out.push(`${w.id}: the water falls under its axle`);
    }
    if (!w.from) continue;
    const p = all.find((q) => q.id === w.from!.id);
    if (!p) {
      out.push(`${w.id}: driven by ${w.from.id}, which isn't there`);
      continue;
    }
    const d = sub(w.at, p.at);
    const n = AXES[p.axis];
    if (w.from.how === "shaft") {
      if (w.axis !== p.axis || size(flat(d, n)) > 0.02) out.push(`${w.id}: not on the axle of ${p.id}`);
      const [a, b] = [reachOf(w), reachOf(p)];
      const gap = Math.max(a[0], b[0]) - Math.min(a[1], b[1]);
      if (gap > 0.02) out.push(`${w.id}: air of ${gap.toFixed(2)} between it and ${p.id}, whose shaft should turn it`);
    } else if (w.from.how === "belt") {
      if (w.axis !== p.axis || Math.abs(dot(d, n)) > 0.1) out.push(`${w.id}: its belt to ${p.id} would run askew`);
      if (size(d) < w.r + p.r) out.push(`${w.id}: it stands in ${p.id}`);
    } else {
      const c = touch(p, w);
      const e = sub(c, w.at);
      const miss = Math.abs(size(flat(e, AXES[w.axis])) - w.r);
      const off = Math.abs(dot(e, AXES[w.axis]));
      if (miss > 0.09) out.push(`${w.id}: its teeth miss those of ${p.id} by ${miss.toFixed(2)}`);
      const toothed = (q: Wheel) => q.look === "gear" || q.look === "lantern";
      if (toothed(w) && toothed(p)) {
        const [a, b] = [(2 * Math.PI * w.r) / teethOf(w), (2 * Math.PI * p.r) / teethOf(p)];
        if (Math.abs(a / b - 1) > 0.12) out.push(`${w.id}: its teeth are ${a.toFixed(2)} apart, those of ${p.id} ${b.toFixed(2)}`);
      }
      if (off > Math.max(0.14, w.r * (w.axis === p.axis ? 0.2 : 1.1))) out.push(`${w.id}: it lies ${off.toFixed(2)} beside ${p.id}`);
      if (w.axis === p.axis && Math.abs(size(flat(d, n)) - w.r - p.r) > 0.09) out.push(`${w.id}: too near to or too far from ${p.id}`);
    }
  }
  // Every one hangs on something the world moves.
  for (const w of all) {
    let q: Wheel | undefined = w;
    for (let i = 0; q && !q.power && i < 40; i++) q = all.find((o) => o.id === q!.from?.id);
    if (!q?.power) out.push(`${w.id}: no power at the end of its train`);
  }
  return out;
}

// ── drawing ──────────────────────────────────────────────────────────
/** Turns what looks along z to look along its axis. */
const lay = (o: THREE.Object3D, axis: Axis) => {
  if (axis === "x") o.rotation.set(0, Math.PI / 2, 0);
  if (axis === "y") o.rotation.set(-Math.PI / 2, 0, 0);
};
const face = (k: Kit, w: Wheel) => {
  const t = w.thick ?? 0.12;
  const teeth = teethOf(w);
  switch (w.look) {
    case "gear":
      k.gear("gold", w.r + 0.04, t, teeth, w.col ?? "#c08a4a", w.r > 0.7 ? 6 : 4);
      break;
    case "lantern": {
      // Two discs with rods between them: teeth of wood that one mends with a knife.
      for (const z of [-t, t]) k.tube("plain", [[0, 0, z - 0.04], [0, 0, z + 0.04]], w.r, w.col ?? LARCH, 12);
      for (let i = 0; i < teeth; i++) {
        const a = (i / teeth) * Math.PI * 2;
        k.beam("plain", [Math.cos(a) * w.r * 0.86, Math.sin(a) * w.r * 0.86, -t], [Math.cos(a) * w.r * 0.86, Math.sin(a) * w.r * 0.86, t], 0.05, shade(LARCH, 1.2), 4);
      }
      break;
    }
    case "drum":
      k.tube("plain", [[0, 0, -t], [0, 0, t]], w.r, w.col ?? LARCH, 14);
      for (const z of [-t, t]) k.hoop("metal", 0, 0, z, w.r, 0.05, IRON, true, 16);
      break;
    case "stone":
      k.tube("stone", [[0, 0, -t], [0, 0, t]], w.r, w.col ?? "#a8a49a", 18);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        k.beam("stone", [Math.cos(a) * w.r * 0.2, Math.sin(a) * w.r * 0.2, t + 0.01], [Math.cos(a) * w.r * 0.95, Math.sin(a) * w.r * 0.95, t + 0.01], 0.03, "#6a665e", 3);
      }
      break;
    case "water": {
      const n = Math.max(12, Math.round(w.r * 7));
      for (const z of [-t, t]) {
        k.hoop("plain", 0, 0, z, w.r * 0.97, 0.07, w.col ?? LARCH, true, n * 2);
        k.hoop("plain", 0, 0, z, w.r * 0.76, 0.05, w.col ?? LARCH, true, n);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          k.beam("plain", [0, 0, z], [Math.cos(a) * w.r * 0.95, Math.sin(a) * w.r * 0.95, z], 0.06, LARCH, 4);
        }
      }
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const P = (r: number, z: number): V3 => [c * r, s * r, z];
        k.quad("plain", [P(w.r * 0.74, -t), P(w.r, -t), P(w.r, t), P(w.r * 0.74, t)], shade(LARCH, i % 2 ? 0.8 : 1.05));
      }
      break;
    }
    case "tread": {
      const n = Math.round(w.r * 12);
      for (const z of [-t, t]) {
        k.hoop("plain", 0, 0, z, w.r, 0.08, LARCH, true, n * 2);
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2;
          k.beam("plain", [0, 0, z], [Math.cos(a) * w.r, Math.sin(a) * w.r, z], 0.05, LARCH, 4);
        }
      }
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        k.beam("plain", [Math.cos(a) * w.r, Math.sin(a) * w.r, -t], [Math.cos(a) * w.r, Math.sin(a) * w.r, t], 0.055, i % 2 ? "#a07a50" : LARCH, 4);
      }
      break;
    }
    case "sail": {
      const pitch = w.power?.by === "wind" ? w.power.pitch : 1;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const P = (r: number, side: number, z: number): V3 => [c * r - s * side, s * r + c * side, z];
        k.beam("plain", [0, 0, 0], P(w.r, 0, 0), 0.07, LARCH, 4);
        const e = pitch * w.r * 0.24;
        k.tri("plain", [P(w.r * 0.2, 0, 0.03), P(w.r * 0.97, 0, 0.03), P(w.r * 0.86, -e, -0.34)], i % 2 ? "#e8dcc0" : (w.col ?? "#b0573a"));
        k.tri("plain", [P(w.r * 0.2, 0, 0.03), P(w.r * 0.86, -e, -0.34), P(w.r * 0.24, -e * 0.7, -0.3)], i % 2 ? "#dccfb0" : shade(w.col ?? "#b0573a", 0.9));
      }
      k.lathe("gold", 0, 0, 0, [[0.01, 0], [0.2, 0]], 8, COPPER);
      k.ball("gold", 0, 0, 0.1, 0.22, COPPER, 8);
      break;
    }
    case "capstan":
      k.tube("plain", [[0, 0, -t], [0, 0, t]], 0.34, LARCH, 10);
      for (let i = 0; i < 2; i++) {
        const a = i * Math.PI;
        k.beam("plain", [0, 0, 0], [Math.cos(a) * w.r, Math.sin(a) * w.r, 0], 0.1, LARCH, 5);
      }
      break;
    case "none":
      break;
  }
};
/** What stands still: axles' bearings, and belts. */
export function frame(k: Kit, all: readonly Wheel[], post: Stuff = "plain") {
  for (const w of all) {
    const n = AXES[w.axis];
    for (const e of w.rests) {
      const p: V3 = [w.at[0] + n[0] * e, w.at[1] + n[1] * e, w.at[2] + n[2] * e];
      k.box("metal", p[0], p[1] - 0.14, p[2], 0.3, 0.28, 0.3, IRON);
      if (w.axis !== "y" && w.at[1] > 0.5) {
        const [sx, sz] = [n[2] * 0.5 * Math.min(1, w.at[1] * 0.4), n[0] * 0.5 * Math.min(1, w.at[1] * 0.4)];
        for (const s of [-1, 1]) k.beam(post, [p[0] + sx * s, 0, p[2] + sz * s], [p[0], p[1] - 0.06, p[2]], 0.09, LARCH, 4);
      }
    }
    if (w.from?.how !== "belt") continue;
    const p = all.find((q) => q.id === w.from!.id)!;
    const d = sub(w.at, p.at);
    const l = size(d);
    const u = d.map((v) => v / l) as P3;
    const side = cross(n, u);
    const lean = (p.r - w.r) / l;
    const up = Math.sqrt(1 - lean * lean);
    for (const s of [-1, 1]) {
      const m = [0, 1, 2].map((i) => u[i] * lean + side[i] * up * s) as P3;
      k.beam("plain", p.at.map((v, i) => v + m[i] * p.r) as V3, w.at.map((v, i) => v + m[i] * w.r) as V3, 0.045, "#4a3a2c", 4);
    }
  }
}
/** The wheels themselves: one body for each, and how far round each is at a time. */
export class Train {
  readonly group = new THREE.Group();
  readonly speed: Map<string, number>;
  readonly spun = new Map<string, THREE.Object3D>();
  /** 1 at full work, 0 when it stands */
  pace = 1;
  private phase = new Map<string, number>();
  constructor(readonly wheels: readonly Wheel[], make: (draw: (k: Kit) => void) => THREE.Object3D) {
    this.speed = speeds(wheels);
    for (const w of wheels) {
      const seat = new THREE.Group();
      seat.position.set(...w.at);
      lay(seat, w.axis);
      const o = make((k) => {
        face(k, w);
        // Its axle, from the first rest to the last.
        const [a, b] = [Math.min(0, ...w.rests) - 0.14, Math.max(0, ...w.rests) + 0.14];
        k.beam("metal", [0, 0, a], [0, 0, b], 0.075, shade(IRON, 1.2), 6);
      });
      seat.add(o);
      this.group.add(seat);
      this.spun.set(w.id, o);
      this.phase.set(w.id, this.start(w));
    }
    this.turn(0);
  }
  /** Set so that a tooth goes into a gap where two wheels meet. */
  private start(w: Wheel): number {
    const p = w.from?.how === "mesh" && this.wheels.find((q) => q.id === w.from!.id);
    if (!p || p.axis !== w.axis) return 0;
    const teeth = teethOf;
    const d = sub(w.at, p.at);
    const a = w.axis === "z" ? Math.atan2(d[1], d[0]) : w.axis === "x" ? Math.atan2(d[1], -d[2]) : Math.atan2(-d[2], d[0]);
    const mine = (Math.PI * 2) / teeth(w);
    const here = (((a - (this.phase.get(p.id) ?? 0)) / (Math.PI * 2)) * teeth(p)) % 1;
    return a + Math.PI - mine * (0.5 - here);
  }
  /** Goes on by so many seconds of work. */
  turn(dt: number) {
    for (const w of this.wheels) {
      const a = this.phase.get(w.id)! + dt * this.pace * this.speed.get(w.id)!;
      this.phase.set(w.id, a);
      this.spun.get(w.id)!.rotation.z = a;
    }
  }
  at(id: string) {
    return this.phase.get(id) ?? 0;
  }
}
/** Where the pin of a crank is, at a distance from the middle of a wheel. */
export const pin = (w: Wheel, phase: number, r: number): P3 => {
  const [c, s] = [Math.cos(phase) * r, Math.sin(phase) * r];
  if (w.axis === "z") return [w.at[0] + c, w.at[1] + s, w.at[2]];
  if (w.axis === "x") return [w.at[0], w.at[1] + s, w.at[2] - c];
  return [w.at[0] + c, w.at[1], w.at[2] - s];
};
/** Lays a rod that is one unit long and looks along z from one point to another. */
export const stretch = (o: THREE.Object3D, a: P3, b: P3) => {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  o.position.set(...a);
  o.scale.set(1, 1, d.length());
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize());
};
/** How far down a slider is that a crank moves by a rod of a length, when it slides straight up and down under the wheel. */
export const slide = (p: P3, at: P3, rod: number): number => p[1] - Math.sqrt(Math.max(0.01, rod * rod - (p[0] - at[0]) ** 2 - (p[2] - at[2]) ** 2));
