/**
 * One camera for the city, a home's outside, all its levels and one level: a flight on springs, never a cut (the
 * method of tech-motion section 3). A `Rig` holds aim, distance, turn and tilt; `viewOf` says where each view of a home
 * looks from. The page drives one rig; the dev page and the tour do the same.
 */
import * as THREE from "three";
import { cos, sin } from "../base";
import type { HomeShape } from "./kinds";
import { middle } from "./shape";

/** Critically damped: keeps its speed when the goal changes, exact for any step. */
export class Spring {
  v = 0;
  constructor(public x: number, public to = x) {}
  step(dt: number, pace: number) {
    const e = Math.exp(-pace * dt);
    const off = this.x - this.to;
    const push = (this.v + pace * off) * dt;
    this.v = (this.v - pace * push) * e;
    this.x = this.to + (off + push) * e;
  }
  jump() {
    this.x = this.to;
    this.v = 0;
  }
}
export interface View {
  aim: [number, number, number];
  far: number;
  yaw: number;
  pitch: number;
}
const wrap = (a: number) => Math.atan2(sin(a), cos(a));
/** as steeply as one ever looks down: into an open building (docs/SPEC_CITY_CONTROLS.md) */
const STEEPEST = 1.5;
export class Rig {
  ax: Spring;
  ay: Spring;
  az: Spring;
  far: Spring;
  yaw: Spring;
  pitch: Spring;
  /** how fast it follows: 3.7 for a flight, more under a hand */
  pace = 3.7;
  /** a hop over what is in the way on a long flight: added to the distance, then let down */
  private hop = new Spring(0);
  private hopFor = 0;
  /** the share of the distance the eye is drawn nearer by, where nothing further off is out in the open (page/steer.ts) */
  short = 0;
  constructor(v: View) {
    [this.ax, this.ay, this.az] = v.aim.map((x) => new Spring(x));
    this.far = new Spring(v.far);
    this.yaw = new Spring(v.yaw);
    this.pitch = new Spring(v.pitch);
  }
  /** Fly to a view: turning the short way, and hopping up on a long way so the flight passes over the towers. */
  go(v: View, pace = 3.7) {
    this.pace = pace;
    const way = Math.hypot(v.aim[0] - this.ax.x, v.aim[1] - this.ay.x, v.aim[2] - this.az.x);
    [this.ax.to, this.ay.to, this.az.to] = v.aim;
    this.far.to = v.far;
    this.yaw.to = this.yaw.x + wrap(v.yaw - this.yaw.x);
    this.pitch.to = v.pitch;
    const over = Math.max(0, Math.min(90, way * 0.7 - this.far.x * 0.6));
    if (over > 1) {
      this.hop.to = over;
      this.hopFor = 0.55;
    }
  }
  jump(v: View) {
    this.go(v);
    for (const s of [this.ax, this.ay, this.az, this.far, this.yaw, this.pitch]) s.jump();
    this.hop.x = this.hop.to = 0;
  }
  /** Take control at the visible pose, including any lift left from a flight. */
  takeOver() {
    this.jump({
      aim: [this.ax.x, this.ay.x, this.az.x],
      far: this.far.x + this.hop.x,
      yaw: this.yaw.x,
      pitch: Math.min(STEEPEST, this.pitch.x + this.hop.x / 110),
    });
    this.hop.v = this.hopFor = 0;
  }
  /** Where the eye is drawn nearer than it was sent (`short`), that is how far off it was sent from now on: nothing moves for it. */
  settle() {
    const k = 1 - this.short;
    this.far.x = (this.far.x + this.hop.x) * k - this.hop.x;
    this.far.to *= k;
    this.far.v *= k;
    this.short = 0;
  }
  step(dt: number) {
    const was = { x: this.ax.x, y: this.ay.x, z: this.az.x, far: this.far.x, yaw: this.yaw.x, pitch: this.pitch.x };
    for (const s of [this.ax, this.ay, this.az, this.far, this.yaw, this.pitch]) s.step(dt, this.pace);
    // No leap: in one step the aim moves at most a twentieth of the distance, the distance changes by a twentieth,
    // and the look turns at most 0.04 rad. A long flight takes longer instead, in small steps (tech-motion section 3).
    const far = Math.min(was.far, this.far.x);
    const moved = Math.hypot(this.ax.x - was.x, this.ay.x - was.y, this.az.x - was.z);
    const most = 0.04 * far;
    if (moved > most) {
      const k = most / moved;
      for (const [s, w] of [[this.ax, was.x], [this.ay, was.y], [this.az, was.z]] as const) {
        s.x = w + (s.x - w) * k;
        s.v *= k;
      }
    }
    const df = this.far.x - was.far;
    if (Math.abs(df) > 0.04 * was.far) {
      this.far.x = was.far + Math.sign(df) * 0.04 * was.far;
      this.far.v *= 0.5;
    }
    for (const [s, w] of [[this.yaw, was.yaw], [this.pitch, was.pitch]] as const)
      if (Math.abs(s.x - w) > 0.035) {
        s.x = w + Math.sign(s.x - w) * 0.035;
        s.v *= 0.5;
      }
    this.hopFor -= dt;
    if (this.hopFor <= 0) this.hop.to = 0;
    // the hop too rises and falls by at most a twentieth of the distance a step
    const h0 = this.hop.x;
    this.hop.step(dt, 4.5);
    const most2 = 0.04 * Math.max(1, far);
    if (Math.abs(this.hop.x - h0) > most2) {
      this.hop.x = h0 + Math.sign(this.hop.x - h0) * most2;
      this.hop.v *= 0.5;
    }
  }
  moving(eps = 0.01) {
    return [this.ax, this.ay, this.az, this.far, this.yaw, this.pitch].some((s) => Math.abs(s.x - s.to) > eps || Math.abs(s.v) > eps) || this.hop.x > 0.05;
  }
  place(cam: THREE.PerspectiveCamera) {
    const far = (this.far.x + this.hop.x) * (1 - this.short);
    const pitch = Math.min(STEEPEST, this.pitch.x + this.hop.x / 110);
    const [cp, sp] = [cos(pitch), sin(pitch)];
    cam.position.set(this.ax.x + sin(this.yaw.x) * cp * far, this.ay.x + sp * far, this.az.x + cos(this.yaw.x) * cp * far);
    cam.lookAt(this.ax.x, this.ay.x, this.az.x);
    cam.near = Math.max(0.05, Math.min(1, far * 0.02));
    cam.updateProjectionMatrix();
  }
}

const toW = (f: HomeShape["frame"], x: number, y: number, z: number): [number, number, number] => {
  const [c, s] = [cos(f.yaw), sin(f.yaw)];
  return [f.at[0] + x * c + z * s, f.at[1] + y, f.at[2] - x * s + z * c];
};
/** How big a home is: its middle, its radius in plan and its height, in the canyon. */
export function sizeOf(sh: HomeShape) {
  const fs = sh.floors;
  const pts = fs.flatMap((f) => f.pts);
  const [mx, mz] = middle(pts);
  const r = Math.max(1, ...pts.map((p) => Math.hypot(p[0] - mx, p[1] - mz)));
  const lo = Math.min(...fs.map((f) => f.y));
  const hi = Math.max(...fs.map((f) => f.y + f.h));
  return { mid: toW(sh.frame, mx, (lo + hi) / 2, mz), local: [mx, (lo + hi) / 2, mz] as [number, number, number], r, lo, hi };
}
/**
 * Looking out of a window: the eye stands in the room a step back from it, at a person's eye height, and looks out
 * through it at the city, at whatever hour and tide it is. `far` is small, so the springs bring the eye right there.
 */
/** Which window one looks out of: an open or shuttered one (through eggshell or a stretched skin one sees light only). */
export function pickWindow(sh: HomeShape, i: number) {
  const clear = sh.windows.filter((q) => q.glazed === "open" || q.glazed === "shutter");
  const list = clear.length ? clear : sh.windows;
  return list[((i % list.length) + list.length) % list.length];
}
export function windowView(sh: HomeShape, i: number): View | null {
  const w = pickWindow(sh, i);
  if (!w) return null;
  const f = sh.floors[w.floor];
  const back = f.wall + 1.7;
  const eye = toW(sh.frame, w.at[0] - w.out[0] * back, Math.max(w.at[1], f.y + 0.85), w.at[2] - w.out[2] * back);
  const out = Math.atan2(w.out[0], w.out[2]) + sh.frame.yaw;
  // The rig looks at its aim from `far` away: put the aim just outside the window, the eye behind it.
  const far = 0.9;
  return { aim: [eye[0] + sin(out) * far, eye[1] - 0.02, eye[2] + cos(out) * far], far, yaw: out + Math.PI, pitch: 0.02 };
}
// The deck or a neighbouring cabin crosses the usual approach here.
export const gableCabins = new Set([
  "home:bridge-12/cabin2", "home:bridge-146/cabin2", "home:bridge-244/cabin", "home:bridge-258/cabin2",
  "home:bridge-292/cabin2", "home:bridge-367/cabin", "home:bridge-386/cabin2", "home:bridge-392/cabin",
]);

// The near crest hides the door at street height on these terraces.
const behindCrest = new Set(["home:nod-98/1/f1", "home:nod-98/1/f2", "home:nod-103/1/f1", "home:table-158/2/f0"]);

// On these approaches a bridge, bone or fan of cables cuts across the canopy
// even with a clear line to its centre. Skylark sits between two ribs.
const canopyTurn = new Map<string, number>([
  ["tent:sallowmere", Math.PI / 2],
  ["tent:marrow", Math.PI / 2],
  ["tent:tatterjack", Math.PI / 2],
  ["tent:whistling-nan", Math.PI / 2],
  ["tent:tamsin-the-broad", Math.PI / 2],
  ["tent:mumbling-per", Math.PI / 2],
  ["tent:skylark", -0.8],
]);

/**
 * Where to look from. Outside: the front, from the street, a little above. All levels: straight at the cut front, low,
 * so every floor shows like the open side of a doll's house. One level: from above at a steep angle into that floor.
 */
export function viewOf(sh: HomeShape, what: "exterior" | "all" | number, fov = 30): View {
  const z = sizeOf(sh);
  // The side the rooms are opened from: where the windows look out, most of them.
  const outs = sh.windows.length ? sh.windows : sh.doors;
  let ox = 0;
  let oz = 0;
  for (const w of outs) [ox, oz] = [ox + w.out[0] * w.w, oz + w.out[2] * w.w];
  if (Math.hypot(ox, oz) < 1e-3) oz = 1;
  const front = Math.atan2(ox, oz) + sh.frame.yaw;
  const half = (fov * Math.PI) / 360;
  const tall = z.hi - z.lo;
  if (what === "exterior") {
    // A great tent's entrance is on the rim of the hide. Frame the canopy
    // from above the bridge approaches, then let clearView avoid obstructions.
    if (sh.id.startsWith("tent:") && sh.floors[0]?.dip) {
      const aim: [number, number, number] = [z.mid[0], sh.frame.at[1] + z.lo + 1 + tall * 0.6, z.mid[2]];
      const far = Math.max(10, (Math.max(z.r * 2, tall) / Math.tan(half)) * 0.54);
      return { aim, far, yaw: front + 0.35 + (canopyTurn.get(sh.id) ?? -Math.PI / 2), pitch: 0.53 };
    }
    if (sh.build === "tent" && sh.id.startsWith("home:")) {
      // Aim at the peaked tent's centre (fronts.ts), not the edge of the terrace.
      const aim = toW(sh.frame, 0, 1.2, -z.r - 0.8);
      const far = Math.max(10, z.r * 6);
      const yaw = sh.frame.yaw;
      // Approach from the other side of the steps or above the bridge rail.
      // A clear line to the centre alone can still leave the flap behind cloth.
      if (sh.id === "home:broken-51/0/f1") return { aim, far, yaw: yaw - 0.65, pitch: 0.22 };
      if (sh.id === "home:broken-83/3/f0") return { aim, far: 9, yaw: yaw - 0.65, pitch: 0.78 };
      if (sh.id === "home:broken-86/1/f0" || sh.id === "home:leaner-18/0/f0") return { aim, far, yaw: yaw - 0.35, pitch: 0.55 };
      if (sh.id === "home:broken-82/2/f1" || sh.id === "home:broken-83/5/f1") return { aim, far, yaw: yaw + 0.65, pitch: 0.55 };
      return { aim, far, yaw: yaw + 0.35, pitch: behindCrest.has(sh.id) ? 0.65 : 0.22 };
    }
    if (gableCabins.has(sh.id)) {
      const far = Math.max(10, (Math.max(z.r * 2, tall) / Math.tan(half)) * 0.75 * 0.86);
      return { aim: [z.mid[0], sh.frame.at[1] + 0.25, z.mid[2]], far, yaw: sh.frame.yaw + Math.PI / 2, pitch: 0.27 };
    }
    const d = sh.doors[0]?.at ?? [0, 0, 0];
    const at = toW(sh.frame, d[0], d[1] + 1.2, d[2]);
    return { aim: at, far: Math.max(10, (Math.max(z.r * 2, tall) / (sin(half) / cos(half))) * 0.75), yaw: front + 0.35, pitch: 0.22 };
  }
  // The arena from high over its rim, looking down into the bowl; a great tent from under its eaves, nearer its middle.
  if (what === "all" && sh.build === "skull") return { aim: z.mid, far: (z.r / (sin(half) / cos(half))) * 0.95, yaw: front + 0.5, pitch: 1.05 };
  if (what === "all" && sh.floors[0]?.dip) return { aim: [z.mid[0], sh.frame.at[1] + sh.floors[0].y + 1, z.mid[2]], far: (z.r / (sin(half) / cos(half))) * 0.5, yaw: front + 0.2, pitch: 0.32 };
  if (what === "all") return { aim: z.mid, far: Math.max(8, (Math.max(z.r * 1.4, tall * 0.62) / (sin(half) / cos(half))) * 1.05), yaw: front + 0.18, pitch: 0.16 };
  const f = sh.floors[Math.max(0, Math.min(sh.floors.length - 1, what))];
  const [mx, mz] = middle(f.pts);
  const r = Math.max(1.2, ...f.pts.map((p) => Math.hypot(p[0] - mx, p[1] - mz)));
  return { aim: toW(sh.frame, mx, f.y + 0.4, mz), far: Math.max(5, (r / (sin(half) / cos(half))) * 1.15), yaw: front + 0.25, pitch: 0.82 };
}
