/**
 * Where the eye of Labyrinth's page is and where it goes: flights, rides, and what the hands ask of it (src/controls.ts,
 * docs/SPEC_CITY_CONTROLS.md). Numbers only: `scene.ts` draws what this decides, tests drive it directly.
 *
 * The world goes with the hand. To the side it turns, up and down the picture moves straight across, and only the wheel,
 * a pinch, + and - go nearer. The eye is never in the ground, the water, the valley's wall or a trunk (`keep`, eye.ts).
 */
import * as THREE from "three";
import { PACE, TURN } from "../../controls";
import { Ahead, follow, needed, rim, rise, Way } from "../../over";
import { type Ride, rideAt } from "./rides";

type V3 = [number, number, number];
export interface Ground {
  /** the nearest place to `p` where the eye may stand; `wood` false: it may be in a trunk, never in the ground or the wall */
  keep(p: V3, wood?: boolean): V3;
  /** how far along a line the first solid thing is */
  solid?(o: THREE.Vector3, d: THREE.Vector3, far: number): number | null;
  /** how far off what the middle of the picture shows is, as drawn; null when that isn't known */
  shown?(): number | null;
}
/** The open building: the middle of its rooms and how far from it the middle of the picture may go. */
export interface Room {
  mid: V3;
  reach: number;
}
/** How far from the Tree, how low and how high the middle of the picture goes: past it there is nothing of the city. */
const [WIDE, LOW, HIGH] = [330, -5, 380];
/** Looking from lower than what one looks at, and from as high as every city lets one: over it, and into an open building. */
const [UNDER, OVER, INTO] = [-0.35, 1.35, 1.5];
/** Within so far of an open home's middle the eye may be in the wood it is hollowed out of. */
const HOLLOW = 45;
/** Past a trunk that even OVER doesn't go over it looks down this steeply, for as long as that takes. */
const PAST = 1.45;
/** Up over a trunk's edge, with what the eye climbs by itself, by no more than so many radians a second. And so early it
 * begins, for each radian of the turn. */
const [CLIMB, SLANT] = [2.9, 0.2];
/** No picture climbs by more than one of 60 a second, however long it took: at 20 a second that would be the jump again. */
const PICTURE = 1 / 60;
/** A hand that hasn't moved for so many seconds rests. */
const RESTS = 0.15;
/** Over what is in the way of a move to the side it goes up in steps of this, and by no more than so much; close to a trunk by no
 * more than the picture's own height (`STEPS` steps): one that goes on far above that stops it. */
const [STEP, TOP] = [2, 160];
const STEPS = 24;
/** ... and it is led round it by no more than so much of the picture's height: further is over it. */
const LED = 0.08;
/** An eye that stands against a trunk, as `keep` left it, may be in it by a hair. That is no reason to go round it or over it. */
const TOUCH = 0.02;
/** In so many steps the drawn eye looks along the rest of its way for what it has to be over. */
const AHEAD = 6;
/** So far back it looks for a free way up, in radians. */
const BACK = [0.01, 0.02, 0.04, 0.07, 0.1, 0.15, 0.2, 0.3];
/** It goes back there by no more than so many radians a second, and comes after the hand again by no more than this once it had
 * to wait: all at once either was a jump to the side (audit r60: 5.7 degrees back in one picture, 6.6 on). */
const [RETREAT, CATCH] = [1, 3];
/** On a move to the side the picture goes up over what is in its way, down behind it, and after a hand it had to wait for, by no
 * more than so much of its own height a second. */
const HEIGHTS = 1.5;
/** A way round is looked for on a grid of so many steps from here to there, and so many further every way. */
const [ACROSS, FURTHER] = [12, 10];
const Y = new THREE.Vector3(0, 1, 0);
const clamp = THREE.MathUtils.clamp;
/** how far along its way a flight is, after the share `t` of its time */
const eased = (t: number) => {
  const k = Math.min(1, t);
  return k * k * (3 - 2 * k);
};

/** Is it free all the way from `a` straight to `b`, looked at every `by`? */
const clear = (free: (x: number, y: number) => boolean, a: [number, number], b: [number, number], by: number) => {
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / by);
  for (let i = 1; i <= n; i++) if (!free(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n)) return false;
  return true;
};
/**
 * The shortest way across the screen from here (0, 0) to `goal` round what isn't free: where on it one has to turn first. Looked for
 * from the goal, on a grid; or else back by the way it came (`trail`, the last place last). Null when neither leads there.
 */
const around = (free: (x: number, y: number) => boolean, goal: [number, number], by: number, trail: [number, number][]): [number, number] | null => {
  const g = Math.max(by, Math.hypot(...goal) / ACROSS);
  // (counted from the goal, which is on it)
  const [x0, x1, y0, y1] = [Math.min(0, -goal[0]), Math.max(0, -goal[0]), Math.min(0, -goal[1]), Math.max(0, -goal[1])].map(
    (v, i) => Math.round(v / g) + (i % 2 ? FURTHER : -FURTHER),
  );
  const [wide, tall] = [x1 - x0 + 1, y1 - y0 + 1];
  const at = (n: number): [number, number] => [goal[0] + ((n % wide) + x0) * g, goal[1] + (Math.floor(n / wide) + y0) * g];
  const from = new Map<number, number>();
  const first = -y0 * wide - x0;
  let row = [first];
  from.set(first, first);
  while (row.length) {
    const next: number[] = [];
    for (const n of row) {
      const p = at(n);
      if (Math.hypot(...p) < g * 1.5 && clear(free, [0, 0], p, by / 2)) {
        // (as far along it as one gets straight)
        let to = n;
        for (let m = from.get(n)!; m !== to && clear(free, [0, 0], at(m), by / 2); m = from.get(m)!) to = m;
        return at(to);
      }
      const x = n % wide;
      for (const m of [x > 0 ? n - 1 : -1, x < wide - 1 ? n + 1 : -1, n - wide, n + wide])
        if (m >= 0 && m < wide * tall && !from.has(m)) {
          const q = at(m);
          if (free(...q) && free((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)) from.set(m, n), next.push(m);
        }
    }
    row = next;
  }
  const out = trail.findIndex((p) => Math.hypot(p[0] - goal[0], p[1] - goal[1]) < g * 4 && clear(free, p, goal, by / 2));
  return out < 0 ? null : (trail.slice(out).find((p) => Math.hypot(...p) > by * 0.1 && clear(free, [0, 0], p, by / 2)) ?? null);
};
export class Steer {
  readonly eye = new THREE.Vector3();
  readonly at = new THREE.Vector3();
  /** where a hand has sent it: the eye follows at that pace, with the hand at once */
  private want: { e: THREE.Vector3; a: THREE.Vector3; pace: number } | null = null;
  private flight: { e0: THREE.Vector3; a0: THREE.Vector3; e1: THREE.Vector3; a1: THREE.Vector3; t: number; long: number; arc: number } | null = null;
  /** The turn as it was asked for, and `up`: how much more steeply one looks down than that because a trunk is in the way.
   * It stays through the up and down of the same hand, so that a trunk passed leaves nothing behind. `from`: where it began. */
  private asked: { r: number; yaw: number; pitch: number; from: number; up: number; by: number } | null = null;
  /** the hand that is on the picture has turned it. One that only moves it, or a key, forgets the turn before it: the next one
   * begins from what one sees then, and doesn't look from lower for a trunk that isn't there any more. */
  private turns = false;
  /** how far a move went up over what was in its way: the next one comes down again as soon as it can */
  private lifted = 0;
  /** what of that the picture hasn't gone up yet, or down */
  private owed = 0;
  /** something stands in the way of going up, too: it is on a way round that (`around`), to there next, for a hand that is there */
  private round_: { to: THREE.Vector3 | null; want: THREE.Vector3 } | null = null;
  /** where the middle of the picture has been since the hand took hold: by that way it always gets back */
  private trail: THREE.Vector3[] = [];
  private way = new Way();
  private ahead = new Ahead();
  /** what a hand on its way to the side trembled up or down and the picture couldn't, close over the ground: else it would creep up */
  private trembled = new Ahead();
  /** seconds since a hand last moved it */
  private idle = 0;
  /** how far a trunk has led it to the side of where the hand has it */
  private slid: THREE.Vector3 | null = null;
  /** both of these when it wasn't known yet which way the hand goes */
  private before: { lifted: number; slid: THREE.Vector3 | null } = { lifted: 0, slid: null };
  /** the middle of the picture lies on something seen, not behind it: the wheel goes nearer to that */
  private aimed = false;
  /** the drawn eye had to wait for the way up, and hasn't caught up with the hand since */
  private late = false;
  riding: { ride: Ride; t: number; to?: string } | null = null;
  /** on a ride one turns one's head (to the left, up) and looks closer (under 1) */
  gaze: [number, number] = [0, 0];
  lens = 1;
  /** reduced motion: everything is there at once */
  calm = false;
  room: Room | null = null;
  /** a building stands open, or is closing: the eye may be in the wood it is hollowed out of */
  open = false;
  constructor(
    private ground: Ground,
    /** the lens's height in degrees, and the picture's in pixels */
    private screen: { fov: number; tall(): number },
  ) {}
  /** The eye stands there now. */
  put(e: THREE.Vector3, a: THREE.Vector3) {
    this.settle();
    this.eye.copy(e);
    this.at.copy(a);
  }
  private settle() {
    this.want = this.flight = this.asked = null;
    this.lifted = this.owed = 0;
    this.round_ = null;
    this.trail = [];
    this.leads();
    this.aimed = this.late = false;
  }
  /** Flies there, over an arc. `aimed`: at something that is seen (a building, not the middle of the whole city). */
  fly(e: THREE.Vector3, a: THREE.Vector3, long = 0, aimed = true) {
    this.settle();
    this.aimed = aimed;
    if (this.calm) {
      this.eye.copy(e);
      this.at.copy(a);
      return;
    }
    const d = this.eye.distanceTo(e) + this.at.distanceTo(a);
    const arc = Math.min(80, this.eye.distanceTo(e) * 0.18);
    this.flight = { e0: this.eye.clone(), a0: this.at.clone(), e1: e, a1: a, t: 0, long: long || Math.min(3.2, 1.1 + d / 500), arc };
  }
  start(ride: Ride, to?: string) {
    this.settle();
    this.riding = { ride, t: 0, to };
    [this.gaze, this.lens] = [[0, 0], 1];
  }
  /** Off the ride, looking where one looked. */
  leave(): boolean {
    const on = !!this.riding;
    this.riding = null;
    [this.gaze, this.lens] = [[0, 0], 1];
    return on;
  }
  /** whether the wood counts for an eye there: by an open home it doesn't */
  private wood(e: THREE.Vector3) {
    if (this.room) return Math.hypot(e.x - this.room.mid[0], e.y - this.room.mid[1], e.z - this.room.mid[2]) > HOLLOW;
    return !this.open;
  }
  private free(e: THREE.Vector3, within = 1e-6) {
    const k = this.ground.keep([e.x, e.y, e.z], this.wood(e));
    return Math.hypot(k[0] - e.x, k[1] - e.y, k[2] - e.z) < within;
  }
  private kept(e: THREE.Vector3) {
    const wood = this.wood(e);
    let p: V3 = [e.x, e.y, e.z];
    // out of one trunk may be into the next, or under the ground: on until it stands
    for (let i = 0; i < 8; i++) {
      const q = this.ground.keep(p, wood);
      const by = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
      if (!i && by < TOUCH) break;
      p = q;
      if (by < 1e-6) break;
    }
    return new THREE.Vector3(...p);
  }
  /** What a hand begins from: where the last one sent the eye, or where it is on its flight, which ends. A key, a button, the
   * wheel and a press begin from where the flight leads, and it goes on (`go`). */
  private from(pace: number) {
    const f = this.flight;
    if (f && pace !== PACE.hand) return { e: this.kept(f.e1.clone()), a: f.a1.clone() };
    const w = f ? null : this.want;
    this.flight = null;
    return { e: this.kept(w ? w.e.clone() : this.eye.clone()), a: w ? w.a.clone() : this.at.clone() };
  }
  private go(e: THREE.Vector3, a: THREE.Vector3, pace: number) {
    const f = this.flight;
    const s = f ? eased(f.t) : 1;
    if (f && s < 0.9) {
      // on from where it is, to there: as if it had set out where that way would have led it by now
      const back = (p0: THREE.Vector3, p1: THREE.Vector3, to: THREE.Vector3) => p0.lerp(p1, s).addScaledVector(to, -s).divideScalar(1 - s);
      back(f.e0, f.e1, e);
      back(f.a0, f.a1, a);
      [f.e1, f.a1] = [e, a];
      return;
    }
    this.flight = null;
    this.want = { e, a, pace };
  }
  /** Round what one looks at, by radians: `yaw` to the side, `pitch` to look from higher. */
  turn(yaw: number, pitch: number, pace: number) {
    const { e, a } = this.from(pace);
    this.leads();
    this.turns = pace === PACE.hand;
    const off = e.clone().sub(a);
    const r0 = Math.max(1e-6, off.length());
    const was = this.asked ?? {
      r: r0,
      yaw: Math.atan2(off.x, off.z),
      pitch: Math.asin(clamp(off.y / r0, -1, 1)),
      from: Math.atan2(off.x, off.z),
      up: 0,
      by: 0,
    };
    // Who looks from higher or lower begins from what one sees, also over a trunk; a hand that only trembles doesn't.
    const [base, up0] = Math.abs(pitch) > Math.abs(yaw) ? [was.pitch + was.up, 0] : [was.pitch, was.up];
    const most = Math.max(this.room ? INTO : OVER, base);
    const p = clamp(base + pitch, Math.min(UNDER, base), most);
    const y = was.yaw + yaw;
    const point = this.round(was.r, a);
    // over a trunk in its way (over.ts); right against one the eye is out of it: the last digits don't count
    const up = rise({ yaw: y, by: yaw, from: was.from, pitch: p, up: up0, most, free: (yw, q) => this.free(point(yw, q), 0.05) });
    this.asked = { r: was.r, yaw: y, pitch: p, from: was.from, up, by: Math.abs(yaw) };
    this.go(point(y, p + up), a, pace);
  }
  /** Where the eye is, `r` from `a`, on that side and looking down so steeply. */
  private round(r: number, a: THREE.Vector3) {
    return (yaw: number, q: number) =>
      new THREE.Vector3(Math.sin(yaw) * Math.cos(q), Math.sin(q), Math.cos(yaw) * Math.cos(q)).multiplyScalar(r).add(a);
  }
  /** How much more steeply than `p` one has to look down from that side for the eye to be out in the open. */
  private over(p: number, most: number, point: (yaw: number, q: number) => THREE.Vector3) {
    return (yaw: number) => needed((q) => this.free(point(yaw, q), 0.05), p, most);
  }
  /** One turns one's head on a ride, by radians to the left and up, and looks `closer`. */
  look(yaw: number, pitch: number, closer = 1) {
    this.gaze = [this.gaze[0] + yaw, clamp(this.gaze[1] + pitch, -1.2, 1.2)];
    this.lens = clamp(this.lens * closer, 0.35, 1.5);
  }
  /** So far the head turns for a pixel that what one sees goes with the hand. */
  get perPixel() {
    return THREE.MathUtils.degToRad(this.screen.fov * this.lens) / Math.max(1, this.screen.tall());
  }
  /** The picture goes with the hand by so many pixels, straight across the screen: never nearer or further. */
  move(dx: number, dy: number, pace: number) {
    const { e, a } = this.from(pace);
    this.aimed = false;
    const hand = pace === PACE.hand;
    if (!hand || !this.turns) this.asked = null;
    if (!hand) this.trail = []; // (it isn't on the last hand's way)
    const anew = !hand || this.way.upright(dx, dy);
    if (anew && (hand || (this.lifted && this.hangs()))) this.lifted = 0;
    if (anew) this.leads(), this.ahead.none(), this.trembled.none(); // (a key goes by its own measure, from where one is)
    dx = this.ahead.left(dx);
    const trembles = hand && this.way.told !== "up";
    if (trembles) dy = this.trembled.left(dy);
    this.idle = 0;
    const off = a.clone().sub(e);
    const unit = (2 * Math.tan(THREE.MathUtils.degToRad(this.screen.fov / 2)) * off.length()) / Math.max(1, this.screen.tall());
    const right = off.clone().cross(Y).normalize();
    const up = right.clone().cross(off).normalize();
    const by = right.clone().multiplyScalar(-dx * unit);
    if (this.room) {
      by.addScaledVector(up, dy * unit);
      const start = a.clone().sub(new THREE.Vector3(...this.room.mid));
      const most = Math.max(this.room.reach, start.length());
      // as far along the hand's own way as the building stays in the picture
      if (by.lengthSq() && start.clone().add(by).length() > most) {
        const along = start.dot(by);
        by.multiplyScalar((Math.sqrt(along * along + by.lengthSq() * Math.max(0, most * most - start.lengthSq())) - along) / by.lengthSq());
      }
      return this.go(e.add(by), a.add(by), pace);
    }
    if (dx && !this.side(e, a, by, up, pace) && hand) this.ahead.missed(dx);
    let went = 0;
    if (dy)
      for (const k of [1, 0.5, 0.25, 0.1]) {
        const step = up.clone().multiplyScalar(dy * unit * k);
        const [e1, a1] = [e.clone().add(step), a.clone().add(step)];
        const was = this.asked;
        if (was && was.by >= Math.abs(dy) * TURN) {
          // a hand that turns, and trembles up and down, goes over a trunk as the turn does; one that goes up or down, and slips
          // to the side, is stopped by what stops it straight up or down, and doesn't look from higher for it: it glides along
          const point = this.round(was.r, a1);
          const rise = Math.max(was.up, this.over(was.pitch, Math.max(OVER, was.pitch), point)(was.yaw));
          e1.copy(point(was.yaw, was.pitch + rise));
          if (!this.free(e1, 0.05) || !this.within(a1, a)) continue;
          was.up = rise;
        } else {
          // (along what it meets, but no more to the side than up or down)
          const led = e1.clone();
          if (!this.glide(e1, a1) || led.distanceTo(e1) > Math.max(0.1, step.length()) || !this.within(a1, a)) continue;
          // (a hand that only trembles up and down is on its way to the side: that leads it back from there, too)
          if (trembles && dx) this.slid = e1.clone().sub(led).add(this.slid ?? new THREE.Vector3());
        }
        e.copy(e1);
        a.copy(a1);
        went = k;
        break;
      }
    if (trembles) this.trembled.missed(dy * (1 - went));
    if (this.asked) this.asked.by = 0;
    this.go(e, a, pace);
  }
  /** To the side, over what is in the way, and down again as soon as nothing is. It is asked for from where the hand has the
   * city, not from where it was led along a trunk: so the hand's way back leads back to where one was. */
  private side(e: THREE.Vector3, a: THREE.Vector3, by: THREE.Vector3, up: THREE.Vector3, pace: number): boolean {
    const tall = 2 * Math.tan(THREE.MathUtils.degToRad(this.screen.fov / 2)) * e.distanceTo(a);
    // (as long as it isn't told which way the hand goes, a slip to the side brings nothing down, nor back from a trunk, but what it
    // did itself)
    const held = pace === PACE.hand && !this.way.told ? this.before : { lifted: 0, slid: null };
    const slid = held.slid ?? new THREE.Vector3();
    by = by.clone().add(slid);
    if (this.slid) by.sub(this.slid);
    const least = Math.min(held.lifted, this.lifted);
    const lifts = (lift: number) => {
      const step = by.clone().addScaledVector(up, lift - this.lifted);
      const [e1, a1] = [e.clone().add(step), a.clone().add(step)];
      const led = e1.clone();
      return this.glide(e1, a1) && e1.distanceTo(led) <= LED * tall ? { lift, e1, a1, led } : null;
    };
    const step = Math.min(STEP, tall / STEPS);
    for (let lift = least; lift <= Math.max(least, Math.min(TOP, tall)); lift += step) {
      let on = lifts(lift);
      if (!on) continue;
      // (no higher than it has to: what touches a trunk by a pixel goes up by a pixel)
      if (lift > least) for (let by = step / 2; by > step / 20; by /= 2) on = lifts(on.lift - by) ?? on;
      const { e1, a1, led } = on;
      // at the end of the way the city waits until the hand is back
      if (!this.within(a1, a)) {
        this.slid = slid.clone().sub(by);
        return true;
      }
      e.copy(e1);
      a.copy(a1);
      this.owed += on.lift - this.lifted;
      this.lifted = on.lift;
      this.slid = e1.sub(led).add(slid);
      return true;
    }
    return false; // nothing leads round it or over it
  }
  /** From here on nothing has led it to the side. */
  private leads() {
    this.slid = this.before.slid = null;
  }
  /** A hand takes hold: from here on the city goes with it from where one sees it. */
  grip() {
    this.turns = false;
    this.leads();
    this.way.anew();
    this.ahead.none();
    this.trembled.none();
    this.trail = [];
    if (this.lifted && this.hangs()) this.lifted = 0;
    this.before.lifted = this.lifted;
  }
  /** Whether it hangs higher than it has to: one looked from elsewhere since a trunk lifted it, or went up by a key. It is where
   * one put it then, and the next move to the side doesn't bring it down from there. */
  private hangs() {
    if (this.flight || this.room) return false;
    const { e, a } = this.from(PACE.hand);
    const up = a.clone().sub(e).cross(Y).cross(a.clone().sub(e)).normalize();
    for (let lift = 0; lift <= this.lifted - STEP; lift += STEP) {
      const [e1, a1] = [e.clone().addScaledVector(up, lift - this.lifted), a.clone().addScaledVector(up, lift - this.lifted)];
      if (this.glide(e1, a1) && this.within(a1, a)) return true;
    }
    return false;
  }
  /** Along what the eye has met, eye and middle together, across the screen only: it comes no nearer for it. False when
   * that doesn't bring it out in the open. */
  private glide(e: THREE.Vector3, a: THREE.Vector3): boolean {
    const way = a.clone().sub(e).normalize();
    for (let i = 0; i < 8; i++) {
      const out = new THREE.Vector3(...this.ground.keep([e.x, e.y, e.z], this.wood(e))).sub(e);
      if (out.length() < TOUCH) return true;
      out.addScaledVector(way, -out.dot(way)).multiplyScalar(1.02);
      // straight before or behind it: there is no way past it to the side
      if (out.lengthSq() < 1e-8 || out.length() > 12) return false;
      e.add(out);
      a.add(out);
    }
    return this.free(e, TOUCH);
  }
  /** The middle of the picture stays by the city; one that is further off already may come back, never go on. */
  private within(a: THREE.Vector3, was: THREE.Vector3) {
    return (
      rim([was.x, was.z], [a.x, a.z], WIDE) &&
      a.y >= Math.min(LOW, was.y) - 1e-6 &&
      a.y <= Math.max(HIGH, was.y) + 1e-6
    );
  }
  /** Nearer (`by` under 1) or further. */
  zoom(by: number, pace: number) {
    const rest = !this.want && !this.flight;
    const { e, a } = this.from(pace);
    this.asked = null;
    // two fingers go nearer and move at once: what they were lifted over stays known
    this.lifted = pace === PACE.hand ? this.lifted * by : 0;
    this.slid = pace === PACE.hand && this.slid ? this.slid.clone().multiplyScalar(by) : null;
    this.before = { lifted: this.lifted, slid: this.slid };
    if (by < 1 && !this.room && !this.aimed && this.ground.solid) {
      // Nearer to what the middle of the picture shows, not to a point behind it: the first view looks into the Tree.
      const d = a.clone().sub(e);
      const far = d.length();
      const hit =
        (rest ? this.ground.shown?.() : null) ?? this.ground.solid(e, d.normalize(), far + 4) ?? this.ground.solid(e, d.normalize(), 900);
      const p = hit !== null && hit >= 2.5 ? e.clone().addScaledVector(d.normalize(), Math.max(1, hit - 0.6)) : null;
      if (p && this.within(p, a)) a.copy(p); // (from the rim the line may first meet the land far outside)
      this.aimed = true;
    }
    const off = e.clone().sub(a);
    const r = off.length();
    const to = off.setLength(clamp(r * by, Math.min(this.room ? 3 : 8, r), Math.max(1100, r))).add(a);
    this.go(this.kept(to), a, pace);
  }
  /** What was pressed becomes the middle of the picture: the wheel goes nearer to it from then on. */
  aim(p: THREE.Vector3) {
    const { e, a } = this.from(PACE.aim);
    this.asked = null;
    this.leads();
    this.lifted = 0;
    this.aimed = true;
    if (this.room) return this.go(e.add(p).sub(a), p.clone(), PACE.aim);
    // Looked at the same way and from as far off. The forest is dense: where something else would stand before it from
    // there, from higher up; and when that shows it no better, from where one saw it.
    const off = e.clone().sub(a);
    const r = off.length();
    const [yaw, pitch] = [Math.atan2(off.x, off.z), Math.asin(clamp(off.y / Math.max(1e-6, r), -1, 1))];
    for (let up = 0; up < 7; up++) {
      const q = Math.min(Math.max(OVER, pitch), pitch + up * 0.18);
      const to = up
        ? new THREE.Vector3(Math.sin(yaw) * Math.cos(q), Math.sin(q), Math.cos(yaw) * Math.cos(q)).multiplyScalar(r).add(p)
        : p.clone().add(off);
      if (this.free(to) && this.seen(to, p)) return this.go(to, p.clone(), PACE.aim);
      if (q >= OVER) break;
    }
    this.go(e, p.clone(), PACE.aim);
  }
  /** nothing solid between the eye and what it is to look at */
  private seen(e: THREE.Vector3, p: THREE.Vector3) {
    const way = p.clone().sub(e);
    const far = way.length();
    return !this.ground.solid || this.ground.solid(e, way.normalize(), Math.max(0, far - 2)) === null;
  }
  /**
   * The drawn eye goes after one that only moved across the screen: what it looks at goes with it, so it neither tilts nor comes
   * nearer. Up over what is in the way, and down again, as fast as one can follow; before a trunk that is higher than that it waits,
   * and goes up. False when this is no such move, or nothing is free there.
   */
  private level(want: { e: THREE.Vector3; a: THREE.Vector3; pace: number }, dt: number, long: number): boolean {
    const off = want.a.clone().sub(want.e);
    const far = off.length();
    const d = want.a.clone().sub(this.at);
    const eye = this.at.clone().sub(off);
    // (against a trunk `kept` may have nudged it by a hair)
    if (this.room || eye.distanceTo(this.eye) > 0.1 || Math.abs(d.dot(off)) > far * far * 1e-3) return false;
    const right = off.clone().cross(Y).normalize();
    const up = right.clone().cross(off).normalize();
    const free = (x: number, y: number) => this.free(eye.clone().addScaledVector(right, x).addScaledVector(up, y), 0.05);
    const k = 1 - Math.exp(-dt * want.pace);
    const most = 2 * Math.tan(THREE.MathUtils.degToRad(this.screen.fov / 2)) * far * HEIGHTS * long;
    let x = d.dot(right) * k;
    if (this.late) {
      const on = clamp(x, -most, most);
      this.late = on !== x;
      x = on;
    }
    const pays = clamp(this.owed, -most, most);
    const y = (d.dot(up) - this.owed) * k + pays;
    let to = y;
    const goal: [number, number] = [d.dot(right), d.dot(up)];
    if (this.round_ && clear(free, [0, 0], goal, most / 2)) this.round_ = null;
    if (this.round_ || !free(x, y)) {
      if (!this.round_) {
        // up beside it or over it: that much slower to the side, if need be
        let [low, high, on] = [y, Math.max(y, most), 1];
        if (!free(x, high)) {
          this.late = true;
          on = 0;
          for (let i = 0.5; i > 0.02; i /= 2) if (free(x * (on + i), high)) on += i;
        }
        const to_ = x * on;
        for (let i = 0; i < 10; i++) {
          const mid = (low + high) / 2;
          if (on === 1 && free(x, mid)) high = mid;
          else low = mid;
        }
        if (on < 1) high = Math.max(y, most);
        // (it has to lead nearer to where it is to be: else something is over it, or under it)
        const nearer = Math.hypot(goal[0] - to_, goal[1] - high) < Math.hypot(...goal) - most * 0.02;
        if (nearer && (on || free(0, high))) [x, to] = [to_, high];
        else this.round_ = { to: null, want: want.a };
      }
      const on = this.round_;
      if (on) {
        this.late = true;
        const here = (p: THREE.Vector3): [number, number] => [p.clone().sub(this.at).dot(right), p.clone().sub(this.at).dot(up)];
        if (!on.to || on.want !== want.a || on.to.distanceTo(this.at) < most * 0.1) {
          const next = around(free, goal, most, this.trail.map(here));
          on.want = want.a;
          on.to = next && this.at.clone().addScaledVector(right, next[0]).addScaledVector(up, next[1]);
        }
        // (nothing leads there, between two trunks: it waits until the hand goes on or comes back)
        const next = on.to ? here(on.to) : ([0, 0] as const);
        const share = Math.min(1, most / Math.max(1e-9, Math.hypot(...next)));
        [x, to] = [next[0] * share, next[1] * share];
      }
    }
    this.owed = this.round_ ? goal[1] - to : this.owed - pays - (to - y);
    const step = right.multiplyScalar(x).addScaledVector(up, to);
    this.eye.copy(eye.add(step));
    if (!this.trail.length || this.trail[this.trail.length - 1].distanceTo(this.at) > most) this.trail.push(this.at.clone());
    this.at.add(step);
    // (one that rests where nothing leads to: from here on it is meant to be where one sees it; the same hand going on, or back, still
    // counts from where it is itself)
    if (this.round_ && !this.round_.to && this.idle > RESTS) {
      const [e, a] = [this.eye.clone(), this.at.clone()];
      const lifted = Math.max(0, this.lifted - this.owed);
      this.slid = e.clone().sub(want.e).addScaledVector(up, this.lifted - lifted).add(this.slid ?? new THREE.Vector3());
      this.lifted = lifted;
      this.want = { ...want, e, a };
      this.owed = 0;
      this.round_ = null;
    }
    return true;
  }
  /**
   * The drawn eye goes after the one a hand asked for: round what it looks at, as far off as before, and up or down no faster
   * than one can follow, `long` seconds of that (over.ts). What stands on its way it goes over, begun before it is there; where
   * it isn't high enough yet the turn waits for it. So it neither jumps nor goes into the wood, however slow the pictures are.
   */
  private after(want: { e: THREE.Vector3; a: THREE.Vector3; pace: number }, dt: number, long: number) {
    if (this.level(want, dt, long)) return;
    this.owed = 0;
    this.round_ = null;
    this.trail = [];
    const round = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
    const side = (e: THREE.Vector3, a: THREE.Vector3) => {
      const o = e.clone().sub(a);
      return { r: o.length(), yaw: Math.atan2(o.x, o.z), pitch: Math.asin(clamp(o.y / Math.max(1e-6, o.length()), -1, 1)) };
    };
    const was = side(this.eye, this.at);
    follow(this.eye, this.at, { eye: want.e, to: want.a }, 1 - Math.exp(-dt * want.pace), long);
    const now = side(this.eye, this.at);
    if (this.late) {
      const by = round(now.yaw - was.yaw);
      const on = clamp(by, -CATCH * dt, CATCH * dt);
      this.late = on !== by;
      now.yaw = was.yaw + on;
      this.eye.copy(this.round(now.r, this.at)(now.yaw, now.pitch));
    }
    const most = Math.max(this.room ? INTO : PAST, now.pitch);
    const point = this.round(now.r, this.at);
    const free = (yaw: number, q: number) => this.free(point(yaw, q), 0.05);
    const need = this.over(now.pitch, most, point);
    const way = round(side(want.e, want.a).yaw - now.yaw);
    let more = 0;
    for (let i = 0; i <= AHEAD; i++) {
      const on = (way * i) / AHEAD;
      const less = Math.abs(on) * SLANT;
      if (most - now.pitch > less) more = Math.max(more, need(now.yaw + on) - less);
    }
    if (more <= 0) return;
    const pitch = Math.max(now.pitch, Math.min(now.pitch + more, was.pitch + CLIMB * long));
    const by = round(now.yaw - was.yaw);
    // (as steep as it gets and still not over it: then it goes on, and past it as `kept` lets it)
    if (free(now.yaw, pitch) || pitch > most - 0.01) return void this.eye.copy(point(now.yaw, pitch));
    this.late = true;
    let turn = 0;
    for (let k = by / 2; Math.abs(k) > Math.abs(by) / 50; k /= 2) if (free(was.yaw + turn + k, pitch)) turn += k;
    if (turn || free(was.yaw, pitch)) return void this.eye.copy(point(was.yaw + turn, pitch));
    // right under something that leans over it: back to where the way up is free, a little at a time
    const back = BACK.find((b) => free(was.yaw - Math.sign(by) * b, pitch)) ?? 0;
    const step = Math.min(back, RETREAT * long);
    this.eye.copy(point(was.yaw - Math.sign(by) * step, back > step ? was.pitch : pitch));
  }
  /** On to the next picture. Gives back the ride that has just come to its end. */
  tick(dt: number): Steer["riding"] {
    if ((this.idle += dt) >= RESTS && this.way.rest()) this.before = { lifted: this.lifted, slid: this.slid };
    if (this.flight) {
      const f = this.flight;
      f.t = this.calm ? 1 : f.t + dt / f.long;
      const s = eased(f.t);
      this.eye.lerpVectors(f.e0, f.e1, s);
      this.eye.y += Math.sin(Math.PI * s) * f.arc;
      this.at.lerpVectors(f.a0, f.a1, s);
      if (f.t >= 1) this.flight = null;
    } else if (this.want) {
      if (this.calm) {
        this.eye.copy(this.want.e);
        this.at.copy(this.want.a);
      } else {
        // a picture that took long goes that way in as many steps as at 60 a second, but climbs no more than one there
        const n = Math.max(1, Math.round(dt * 60));
        for (let i = 0; i < n; i++) {
          this.after(this.want, dt / n, Math.min(dt, PICTURE) / n);
          if (i < n - 1) this.eye.copy(this.kept(this.eye));
        }
      }
    }
    let over: Steer["riding"] = null;
    if (this.riding) {
      const on = this.riding;
      on.t += dt;
      const r = rideAt(on.ride, on.t);
      this.eye.set(...r.eye);
      const way = new THREE.Vector3(...r.at).sub(this.eye);
      const flat = new THREE.Vector3(way.x, 0, way.z);
      if (this.gaze[1] && flat.lengthSq() > 1e-6) {
        const tilt = Math.atan2(way.y, flat.length());
        way.applyAxisAngle(flat.cross(Y).normalize(), clamp(tilt + this.gaze[1], -1.45, 1.45) - tilt);
      }
      this.at.copy(this.eye).add(way.applyAxisAngle(Y, this.gaze[0]));
      if (r.done) {
        over = on;
        this.leave();
      }
    }
    // (not on a ride, which keeps its line)
    if (!this.riding || this.riding.ride.id === "wick") this.eye.copy(this.kept(this.eye));
    return over;
  }
}
