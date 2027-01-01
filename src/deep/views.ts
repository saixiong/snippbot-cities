/**
 * To see the city with one's own eyes: from a cabin of the Everlift, from an ore wagon, from a ship that comes down
 * the hole, or along the lava. The camera asks `place` where it is; `mount.ts` leads it there and back.
 */
import * as THREE from "three";
import { airships, RIDERS, riderAt, shipPath, shipsAt } from "./air";
import { clamp, smooth, type P3 } from "./base";
import { Spring } from "./move";
import { LavaRide } from "./ride";
import { on, SPOT } from "./stone";
import type { Stuffs } from "./stuff";
import type { World } from "./world";

export type FirstPerson = "lift" | "cart" | "ship" | "lava";
/** Of each: how wide one sees at first, and between which widths the wheel goes. */
const SEES: Record<FirstPerson, [number, number, number]> = {
  lift: [58, 20, 72],
  cart: [60, 24, 72],
  ship: [58, 18, 70],
  lava: [54, 26, 68],
};
/** Seconds from the top of the hole to the berth. */
const DOWN = 52;
/** The first wagon of each train. */
const TRAINS = RIDERS.filter((r) => r.b.span === "rail" && r.nth === 0);
/** The one with the longest way in front of the city, for whoever wants nothing to move. */
const WAGON = TRAINS.find((r) => r.b.turn > 30) ?? TRAINS[0];
/** The train that leaves next, once one is there. */
const nextTrain = (t: number) => {
  let best = { r: WAGON, in: 1e9 };
  for (const r of TRAINS)
    for (let s = 2; s < Math.min(best.in, 60); s += 0.25)
      if (riderAt(r, t + s).seen && !riderAt(r, t + s - 0.5).seen)
        best = { r, in: s };
  return best.r;
};
/** Of a cabin's round: where one gets in, and where one gets out at the top. */
const [LOW, HIGH] = [0.13, 0.448];
/** Round and round: up on one side, over the top, down on the other. The numbers are those of the cabins. */
const cabin = (f: number): [number, number] => {
  const [H, w] = [16.4, 1.35];
  const u = (((f % 1) + 1) % 1) * 2 * (H + Math.PI * w);
  if (u < H) return [w, 2 + u];
  if (u < H + Math.PI * w) {
    const a = (u - H) / w;
    return [Math.cos(a) * w, 2 + H + Math.sin(a) * w];
  }
  if (u < 2 * H + Math.PI * w) return [-w, 2 + H - (u - H - Math.PI * w)];
  const a = Math.PI + (u - 2 * H - Math.PI * w) / w;
  return [Math.cos(a) * w, 2 + Math.sin(a) * w];
};

export class Views {
  now: FirstPerson | null = null;
  /** where one looks, from straight ahead */
  yaw = 0;
  pitch = 0;
  fov = 50;
  /** the one way with stops on it */
  lava: LavaRide | null = null;
  /** the ship one comes down on, which is nobody else's */
  readonly ship: THREE.Object3D;
  private screw: THREE.Object3D;
  private t = 0;
  private berth = 1;
  /** how far the cabin one is in is before the first, and when it was at the top */
  private car = 0;
  private top = 0;
  private wagon = WAGON;
  private held = 0;
  private want = { yaw: 0, pitch: 0, fov: 50 };
  /** the wagon and the ship go at their own speed; the eye goes after them, softly */
  private soft = [0, 0, 0, 0, 0].map((x) => new Spring(x));
  private fresh = true;

  constructor(
    stuffs: Stuffs,
    private world: World,
  ) {
    const all = airships(stuffs);
    this.ship = all.group.children[1];
    this.screw = this.ship.children[this.ship.children.length - 1];
    this.ship.traverse((o) => (o.castShadow = false));
    this.ship.visible = false;
  }
  start(view: FirstPerson | null, hour = 12) {
    if (!view) {
      this.now = null;
      return;
    }
    this.now = view;
    this.t = 0;
    this.held = 0;
    this.fresh = true;
    this.want = { yaw: 0, pitch: 0, fov: SEES[view][0] };
    Object.assign(this, this.want);
    if (view === "lava") this.lava = new LavaRide();
    if (view === "lift") {
      // The next of the ten cabins that comes by where one sees something. Where they all stand, one is up already.
      const f = this.world.phase("lifts") * 0.035;
      const off = (((LOW - f) % 0.1) + 0.1) % 0.1;
      this.car = this.world.power("lifts") > 0.5 ? LOW - off - f : 1 - f;
    }
    if (view === "cart") this.wagon = nextTrain(this.world.t);
    if (view === "ship") {
      const busy = shipsAt(hour).map((s) => s.berth);
      this.berth = [1, 0, 2].find((n) => !busy.includes(n)) ?? 1;
    }
  }
  /** The ship comes and goes while one is still on the way. `way` is how much of it is done. */
  show(way: number) {
    const mine = this.now === "ship";
    const size = mine ? Math.min(1, way * 3) : Math.min(1, (1 - way) * 3);
    this.ship.visible = size > 0.01 && (mine || this.ship.visible);
    this.world.taken = this.ship.visible ? this.berth : null;
    if (this.ship.visible) this.ship.scale.setScalar(size);
  }
  /** `ride` is false while one is still on the way there: it waits. */
  move(dt: number, ride: boolean) {
    if (!this.now) return;
    if (ride) this.t += dt;
    if (ride && this.now === "lava") this.lava!.step(dt);
    this.screw.rotation.z += dt * (this.t < DOWN ? 9 : 0.6);
    // Whoever turned their head on a ride looks ahead again after a while.
    this.held -= dt;
    if (this.now === "lava" && this.held < 0 && Math.abs(this.lava!.v) > 1) {
      const e = Math.exp(-dt * 0.9);
      this.want.yaw *= e;
      this.want.pitch *= e;
    }
  }
  look(yaw: number, pitch: number) {
    this.want.yaw = yaw;
    this.want.pitch = clamp(pitch, -1.35, 1.35);
    this.held = 4;
  }
  get to() {
    return this.want;
  }
  zoom(by: number) {
    this.widen(this.want.fov * by);
  }
  /** So many degrees at once, as far as this view goes. */
  widen(fov: number) {
    if (!this.now) return;
    const [, least, most] = SEES[this.now];
    this.want.fov = clamp(fov, least, most);
  }
  /** Where the eyes are, which way is straight ahead, and how much one looks down there. */
  private seat(still: boolean): { at: P3; yaw: number; pitch: number } {
    const { now, world } = this;
    if (now === "lava") {
      const { eye, look } = this.lava!.at();
      const v = look.map((x, k) => x - eye[k]);
      return {
        at: eye,
        yaw: Math.atan2(v[0], v[2]),
        pitch: Math.atan2(v[1], Math.hypot(v[0], v[2])),
      };
    }
    if (now === "lift") {
      const s = SPOT.lifts;
      const f = still ? HIGH : world.phase("lifts") * 0.035 + this.car;
      const [x, y] = cabin(Math.min(f, HIGH));
      const up = smooth(13, 19, y);
      if (!still && f < HIGH) this.top = this.t;
      // In the door of the cabin, past the houses across the street. At the top one gets out and looks round slowly.
      return {
        at: on(s, x, y + 1.35 + 0.8 * up, 3.1 + 0.9 * up),
        yaw:
          s.face +
          0.9 * (1 - up) +
          (still ? 0 : 1.5 * Math.sin(Math.max(0, this.t - this.top) * 0.07)),
        pitch: -0.1 - 0.12 * up,
      };
    }
    if (now === "ship") {
      const e = still ? 1 : clamp(this.t / DOWN);
      const f = 0.17 + 0.83 * (1 - (1 - e) ** 1.55);
      const { p, yaw } = shipPath(this.berth, f);
      const sway = still ? 0 : Math.sin(this.t * 0.6) * 0.16;
      this.ship.position.set(p[0], p[1] + sway, p[2]);
      this.ship.rotation.set(
        0,
        yaw,
        still ? 0 : Math.sin(this.t * 0.5) * 0.014,
      );
      // From the bow, under the bag. On the way down the city is below, and at the berth it is beside one.
      const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
      return {
        at: [p[0] + s * 4.6, p[1] + sway + 1.25, p[2] + c * 4.6],
        // A little towards the middle of the city, which the ship itself flies past.
        yaw: yaw + 0.75 * Math.sin(Math.atan2(-p[0], -p[2]) - yaw),
        pitch:
          -0.98 + 0.36 * smooth(0.2, 0.5, f) + 0.42 * smooth(0.45, 0.95, f),
      };
    }
    const r = still ? riderAt(WAGON, stillAt()) : riderAt(this.wagon, world.t);
    const [s, c] = [Math.sin(r.yaw), Math.cos(r.yaw)];
    return {
      at: [r.p[0] + s * 0.1, r.p[1] + 2.15, r.p[2] + c * 0.1],
      // At the end of a trip it is turned round at once, and waits with its face to the way back.
      yaw: r.seen ? r.yaw : r.yaw + Math.PI,
      pitch: (r.seen ? -1 : 1) * r.pitch - 0.13,
    };
  }
  place(camera: THREE.PerspectiveCamera, dt: number, jump: boolean) {
    const f = jump ? 1 : 1 - Math.exp(-dt * 9);
    this.yaw += (this.want.yaw - this.yaw) * f;
    this.pitch += (this.want.pitch - this.pitch) * f;
    this.fov += (this.want.fov - this.fov) * f;
    const { at, yaw, pitch } = this.seat(jump);
    const [X, Y, Z, T, P] = this.soft;
    const now = jump || this.fresh;
    this.fresh = false;
    // The ways of the lava and the ship are smooth by themselves, and an eye that came after the ship would sit in its
    // bag. What has wheels or stops at the end of a bridge isn't.
    const pace =
      this.now === "lava" || this.now === "ship"
        ? 60
        : this.now === "cart"
          ? 9
          : 14;
    camera.position.set(
      X.step(at[0], pace, dt, now),
      Y.step(at[1], pace, dt, now),
      Z.step(at[2], pace, dt, now),
    );
    // The short way round.
    const turn = T.x + Math.atan2(Math.sin(yaw - T.x), Math.cos(yaw - T.x));
    const slow = this.now === "cart" ? 1.7 : pace;
    T.step(now ? yaw : turn, slow, dt, now);
    P.step(pitch, slow, dt, now);
    const [a, b] = [T.x + this.yaw, clamp(P.x + this.pitch, -1.4, 1.4)];
    const c = Math.cos(b);
    camera.lookAt(
      camera.position.x + Math.sin(a) * c,
      camera.position.y + Math.sin(b),
      camera.position.z + Math.cos(a) * c,
    );
    camera.fov = this.fov;
  }
  /** Turns the eyes to a point in the city, and brings it a little nearer. */
  aim(p: THREE.Vector3) {
    const [X, Y, Z, T, P] = this.soft;
    const w = [p.x - X.x, p.y - Y.x, p.z - Z.x];
    const turn = Math.atan2(w[0], w[2]) - T.x;
    this.look(
      Math.atan2(Math.sin(turn), Math.cos(turn)),
      Math.atan2(w[1], Math.hypot(w[0], w[2])) - P.x,
    );
    this.zoom(0.78);
  }
}
/** A minute at which the wagon is half over its bridge, for whoever wants nothing to move. */
let half: number | null = null;
const stillAt = () => {
  if (half === null)
    for (half = 0; half < 200; half++) {
      const { p, seen } = riderAt(WAGON, half);
      if (
        seen &&
        Math.hypot(p[0] - WAGON.b.a[0], p[2] - WAGON.b.a[2]) <
          WAGON.b.long * 0.7
      )
        break;
    }
  return half;
};
