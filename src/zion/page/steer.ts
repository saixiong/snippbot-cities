/**
 * What a hand asks of Zionnel's eye (src/controls.ts, docs/SPEC_CITY_CONTROLS.md), on the rooms lane's one camera
 * (rooms/move.ts, `Rig`). Numbers only: `real.ts` draws what this decides, tests drive it directly.
 *
 * The world goes with the hand. To the side it turns, up and down the picture moves straight across, and only the wheel,
 * a pinch, + and - go nearer. The eye is never in rock, bone, cloth or a house (`air.ts`), but by an open building, whose
 * rock is bored away for it.
 */
import { PACE } from "../../controls";
import { needed, rise, Way } from "../../over";
import { cos, sin, type P3 } from "../base";
import type { Rig, View } from "../rooms/move";
import { LOWEST, ROOM } from "./air";

export interface Air {
  /** the eye may stand there, with its usual room round it or with so little */
  open(eye: P3, room?: number): boolean;
  /** nothing stands between the eye and what it is to look at */
  sees(eye: P3, p: P3): boolean;
  /** how far off what the middle of the picture shows is, as drawn; null for the sky, or when that isn't known */
  shown?(): number | null;
}
/** The open building: the middle of its rooms, and how far from it the middle of the picture may go. */
export interface Room {
  mid: P3;
  reach: number;
}
/** How far from the canyon's middle the middle of the picture goes, along it, across it, and up and down. */
const [WIDE, DEEP, LOW, HIGH] = [780, 560, 20, 380];
/** Looking from lower than what one looks at, and from as high as every city lets one: over it, and into an open building. */
const [UNDER, OVER, INTO] = [-0.35, 1.35, 1.5];
/** Within so far of an open home's middle the eye may be in the rock it is hollowed out of. */
const HOLLOW = 45;
/** how near the wheel goes, to what is in a room and to anything else, and how far off */
const [NEAR_ROOM, NEAR, FAR] = [3, 6, 1400];
/** a hand's own step over a rock, up or down, looks from higher by no more than so much */
const NUDGE = 0.04;
/** the drawn eye goes round a corner that its short cut would cut by no more than so much a second, and with what the rig does
 * up or down itself by no more than so much */
const [CORNER, CLIMB] = [2.4, 2.88];
/** ... and comes nearer, where no way of looking down from there is free, by no more than this share a second */
const CLOSER = 3.6;
/** ... but never nearer than this */
const NEAREST = 2.5;
const TIGHT = 0.35;
/** Over what is in the way of a move to the side the picture goes up by no more than so much for each step to the side that the
 * hand is ahead of it. Up, down again and after the hand it goes by so much for each step of the hand, a little more by itself,
 * and never faster than so much of the distance a second. */
const [SLANT, DRIFT, STAIR] = [2.5, 0.25, 1.2];
/** ... and never higher than this: what is higher is not gone over */
const TOP = 160;
/** What a computer takes longer for than this, in seconds, isn't made up for in one picture: that would be a leap. */
const LONG = 0.05;
/** a cloth or a deck that the eye is through within so many seconds doesn't stop it on that way */
const MOMENT = 0.08;
/** it comes down only once the hand has rested so long: between two of its steps it would bob */
const RESTS = 0.15;
const TREMBLE = 4;
/** how many pixels further to the side have to be free for the way there to be */
const AHEAD = 10;
/** the picture may be so high there, so far to the side of where it is */
type Fits = (lift: number, side?: number, room?: number) => boolean;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
/** The last place that fits, between one that does and one that doesn't. */
const last = (fits: (x: number) => boolean, good: number, bad: number) => {
  for (let i = 0; i < 5; i++) {
    const mid = (good + bad) / 2;
    if (fits(mid)) good = mid;
    else bad = mid;
  }
  return good;
};
const add = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const apart = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Where the eye of a view is. */
export const eyeOf = (aim: P3, far: number, yaw: number, pitch: number): P3 =>
  [aim[0] + sin(yaw) * cos(pitch) * far, aim[1] + sin(pitch) * far, aim[2] + cos(yaw) * cos(pitch) * far];

export class Steer {
  room: Room | null = null;
  /** The turn as it was asked for, and `up`: how much more steeply one looks down than that because something is in the way.
   * It stays through the up and down of the same hand, so that a rock passed leaves nothing behind. `from`: where it began. */
  private asked: { yaw: number; pitch: number; from: number; up: number } | null = null;
  /** the hand that is on the picture has turned it: only then does it look from higher for a rock on its way up or down. One that
   * only moves it, or a key, forgets the turn before it: the next one begins from what one sees then, and doesn't look from lower
   * for a rock that isn't there any more. */
  private turns = false;
  /** pixels up or down that a hand went and the picture couldn't: going back it first makes up for them, so that a hand which
   * trembles against a rock doesn't creep along it. A few only: who means to go back goes back at once. */
  private owed = 0;
  /** how far a move went up over what was in its way: it comes down again as soon as it can */
  private lifted = 0;
  /** how far to the side a hand is ahead of the picture, which stands before a rock and comes up over it (`pass`); null when no
   * hand moves it */
  private rest: number | null = null;
  /** known of the place it stands at, until it moves on: how low it may come there as far as it is open and in all, and how high
   * it has to go to get on */
  private low: { open: number; most: number } | null = null;
  private over: { way: number; lift: number | null } | null = null;
  /** on its way through something thin: how high it is behind that, how fast it has to go, and which way the hand was ahead of it
   * then. A hand that turns back meanwhile has it back the way it came, not on from up there. */
  private through: { lift: number; pace: number; way: number } | null = null;
  /** how many pixels to the side a hand has gone that the picture hasn't yet, and whether it went back to where the picture is */
  private hand = 0;
  private back = false;
  /** The way the picture came to the side since a hand took hold of it, the last place at the end: how far to the side, how high
   * (as `lifted`), and which way the hand was ahead of it then. A rock that one gets over from one side may lean out on the
   * other, so the way back is the way there (`retrace`). `drift`: how far the hand has moved it up or down since. */
  private trail: { s: number; l: number; w: number }[] = [];
  private drift = 0;
  /** it is on that way back: what it stands in meanwhile it came through, and leaves again without looking from higher */
  private known = false;
  /** the hand rests where it had been before the picture went up beside a rock that leans out: down there by that same way */
  private home = false;
  /** seconds since a hand last went to the side */
  private idle = 0;
  private way = new Way();
  /** the middle of the picture lies on something seen, not behind it: the wheel goes nearer to that */
  private aimed = false;
  /** on a flight of the page's own, which passes over what is in the way by itself */
  private flying = true;
  /** how steeply one looked down in the last picture */
  private was = NaN;
  constructor(
    private rig: Rig,
    private air: Air,
    /** the lens's height in degrees, and the picture's in pixels */
    private screen: { fov(): number; tall(): number },
  ) {}

  /** The page sends the eye somewhere itself. `aimed`: at something that is seen, not at the middle of the whole city. */
  flown(aimed: boolean) {
    this.stay();
    this.asked = null;
    this.owed = 0;
    this.lifted = 0;
    this.aimed = aimed;
    this.flying = true;
  }
  /** No hand moves it to the side any more. */
  private stay() {
    this.rest = this.low = this.over = this.through = null;
    this.hand = 0;
    this.back = this.known = this.home = false;
    this.trail = [];
  }
  /** A hand takes hold of the picture: what the last one was ahead of it, before a rock with no way over it, is forgotten. */
  grip() {
    this.turns = false;
    if (this.over?.lift === null) this.rest = 0;
    this.trail = [];
    this.way.anew();
  }
  /** Whether the picture hangs higher than it has to where it stands: one looked from elsewhere since something lifted it, or
   * went up by a key. It is where one put it then, and nothing brings it down from there. */
  private hangs() {
    const { aim, far } = this.goal;
    const { most } = this.foot(this.fits(aim), clamp(far * 0.02, 0.25, 1), far * STAIR * MOMENT + 2 * (ROOM - TIGHT));
    return most < this.lifted - Math.max(TIGHT, 1.2 * this.unit);
  }
  private free(e: P3, room?: number) {
    return (!!this.room && e[1] >= LOWEST && apart(e, this.room.mid) < HOLLOW) || this.air.open(e, room);
  }
  private get goal() {
    const r = this.rig;
    return { aim: [r.ax.to, r.ay.to, r.az.to] as P3, far: r.far.to, yaw: r.yaw.to, pitch: r.pitch.to };
  }
  private to(v: Partial<View>, pace: number) {
    const r = this.rig;
    if (v.aim) [r.ax.to, r.ay.to, r.az.to] = v.aim;
    if (v.far !== undefined) r.far.to = v.far;
    if (v.yaw !== undefined) r.yaw.to = v.yaw;
    if (v.pitch !== undefined) r.pitch.to = v.pitch;
    r.pace = pace;
  }
  /** Whether a flight is still on its way so that one sees it: its very end, a hair from where it goes, is no flight any more. */
  private goes() {
    const r = this.rig;
    const [x, y, z, far, yaw, pitch] = [r.ax, r.ay, r.az, r.far, r.yaw, r.pitch].map((s) => Math.abs(s.x - s.to));
    return r.moving() && Math.hypot(x, y, z) + far + (yaw + pitch) * r.far.to > 0.003 * r.far.to;
  }
  /** What a hand begins from: what one sees, also in the middle of a flight or of a key's turn. */
  private take(pace: number) {
    const r = this.rig;
    if (pace === PACE.hand) {
      // (a key's way over a rock that it takes over is only as high yet as one sees it)
      if (this.lifted) this.lifted = clamp(this.lifted - (r.ay.to - r.ay.x) / cos(r.pitch.to), 0, this.lifted);
      const turning = Math.abs(r.yaw.x - r.yaw.to) > 1e-4;
      const pitch = r.pitch.to;
      r.takeOver();
      if (this.asked && turning) this.asked.yaw = r.yaw.to;
      // on its way up over something, or down again: it goes on
      if (this.asked && !this.flying) r.pitch.to = pitch;
    }
    // (a key or the wheel changes where a flight ends: it goes on, however many come)
    this.flying = this.flying && pace !== PACE.hand && this.goes();
  }
  /** The drawn eye goes with the hand at once; only over what is in the way it goes as fast as one can follow. */
  private follow(pace: number, asked = 0) {
    if (pace !== PACE.hand) return;
    const r = this.rig;
    const pitch = r.pitch.to;
    const shown = this.asked ? clamp(r.pitch.x + asked, Math.min(UNDER, pitch), Math.max(INTO, pitch)) : pitch;
    r.jump({ aim: [r.ax.to, r.ay.to, r.az.to], far: r.far.to, yaw: r.yaw.to, pitch: shown });
    r.pitch.to = pitch;
    r.pace = pace;
    this.was = shown;
  }

  /** Round what one looks at, by radians: `yaw` to the side, `pitch` to look from higher. */
  turn(yaw: number, pitch: number, pace: number) {
    this.take(pace);
    this.stay();
    this.turns = pace === PACE.hand;
    const { aim, far, yaw: y0, pitch: p0 } = this.goal;
    const was = this.asked ?? { yaw: y0, pitch: p0, from: y0, up: 0 };
    // Who looks from higher or lower begins from what one sees, also over a rock; a hand that only trembles doesn't.
    const [base, up0] = Math.abs(pitch) > Math.abs(yaw) ? [was.pitch + was.up, 0] : [was.pitch, was.up];
    const most = Math.max(this.room ? INTO : OVER, base);
    const p = clamp(base + pitch, Math.min(UNDER, base), most);
    const y = was.yaw + yaw;
    const free = (yw: number, q: number) => this.free(eyeOf(aim, far, yw, q));
    const up = rise({ yaw: y, by: yaw, from: was.from, pitch: p, up: up0, most, inside: !free(was.yaw, was.pitch + was.up), free });
    this.asked = { yaw: y, pitch: p, from: was.from, up };
    this.to({ yaw: y, pitch: p + up }, pace);
    this.follow(pace, p - base);
  }

  /** The picture goes with the hand by so many pixels, straight across the screen: never nearer or further. */
  move(dx: number, dy: number, pace: number) {
    const stands = this.rest === null;
    this.take(pace);
    // (one that is still on its way up over something gets there first)
    if (pace !== PACE.hand || (!this.turns && Math.abs(this.rig.pitch.to - this.rig.pitch.x) < 1e-3)) this.asked = null;
    this.aimed = false;
    const { aim, far, yaw, pitch } = this.goal;
    const [[right, up], unit] = [this.plane, this.unit];
    if (this.lifted && (stands || pace !== PACE.hand) && this.hangs()) this.lifted = 0;
    if (pace === PACE.hand) {
      this.idle = 0;
      this.home = false;
      const on = !!this.way.told;
      if (this.way.upright(dx, dy)) {
        // from where one sees it, and on to the side only as far as this same hand had gone (what is thin it leaves first)
        const [rest, through] = [on ? this.rest : null, this.through];
        this.stay();
        this.rest = rest ?? (through ? 0 : null);
        this.through = through && { ...through, lift: through.lift - this.lifted, way: 0 };
        this.lifted = 0;
      }
    }
    if (this.room) {
      this.stay();
      const by = add([right[0] * -dx * unit, right[1], right[2] * -dx * unit], up, dy * unit);
      const most = this.held(aim, by);
      const shut = !this.free(eyeOf(aim, far, yaw, pitch));
      const k = [1, 0.5, 0.25, 0.1].find((s) => shut || this.free(eyeOf(add(aim, by, most * s), far, yaw, pitch)));
      if (k) this.to({ aim: add(aim, by, most * k) }, pace);
      return this.follow(pace);
    }
    // an eye that is in something already may go on: it comes out by itself
    const inside = !this.free(eyeOf(aim, far, yaw, pitch));
    let [a, q] = [aim, pitch];
    if (pace !== PACE.hand) this.stay();
    if (dx && pace === PACE.hand) {
      // to the side with the hand at once, as far as nothing is in the way; what is left of it comes with the next pictures (pass)
      const by = -dx * unit;
      this.rest = (this.rest ?? 0) + by;
      this.hand += Math.abs(dx);
      this.back ||= this.rest * by < 0;
      if (this.rest * by > 0 && this.through === null) {
        const some = Math.sign(by) * Math.min(Math.abs(by), Math.abs(this.rest));
        const goes = this.goesBack(by);
        const went = goes ? this.retrace(some, 0).side : this.aside(a, some);
        if (goes) this.known = true;
        else this.note(went, this.lifted, Math.sign(by));
        a = add(a, right, went);
        this.rest -= went;
        if (went) this.low = this.over = null;
      }
    } else if (dx) {
      // a key's picture goes there by itself: over what is in the way, and down again as soon as nothing is
      const over = (lift: number) => add(add(aim, right, -dx * unit), up, lift - this.lifted);
      const fits = (p: P3) => (inside || this.free(eyeOf(p, far, yaw, q))) && this.within(p, aim);
      let lift = 0;
      while (lift <= TOP && !fits(over(lift))) lift += 2;
      if (lift > TOP) lift = this.lifted; // no way over it
      else if (lift) lift = last((l) => fits(over(l)), lift, lift - 2); // (no higher than it has to be)
      if (fits(over(lift))) [a, this.lifted] = [over(lift), lift];
    }
    if (pace === PACE.hand && dy && this.owed * dy < 0) {
      const back = Math.sign(dy) * Math.min(Math.abs(dy), Math.abs(this.owed));
      this.owed += back;
      dy -= back;
    }
    if (dy) {
      let done = 0;
      for (const k of [1, 0.5, 0.25, 0.1]) {
        const a1 = add(a, up, dy * unit * k);
        if (!this.within(a1, a)) continue;
        let rose = 0;
        if (!inside && !this.free(eyeOf(a1, far, yaw, q))) {
          // in the middle of a turn a rock is gone over, a little at a time, as the turn does; else one stops at it
          if (!this.asked || !this.turns) continue;
          rose = needed((s) => this.free(eyeOf(a1, far, yaw, s)), q, OVER);
          if (rose > NUDGE || !this.free(eyeOf(a1, far, yaw, q + rose))) continue;
          this.asked.up += rose;
        }
        [a, q] = [a1, q + rose];
        done = k;
        this.low = this.over = null;
        this.drift += dy * unit * k;
        if (Math.abs(this.drift) > Math.max(TIGHT, 1.2 * unit)) this.trail = [];
        if (!this.trail.length) this.drift = 0;
        if (this.through) this.through = this.free(eyeOf(a, far, yaw, q)) ? null : { ...this.through, lift: this.through.lift - dy * unit * k };
        break;
      }
      this.owed = pace === PACE.hand ? clamp(this.owed + dy * (1 - done), -TREMBLE, TREMBLE) : 0;
    }
    this.to({ aim: a, pitch: q }, pace);
    this.follow(pace);
  }
  /** How much of the canyon one pixel is, at what one looks at. */
  private get unit() {
    return (2 * this.rig.far.to * Math.tan((this.screen.fov() * Math.PI) / 360)) / Math.max(1, this.screen.tall());
  }
  /** The way across the picture, and up it. */
  private get plane(): [P3, P3] {
    const { yaw, pitch } = this.goal;
    return [[cos(yaw), 0, -sin(yaw)], [-sin(yaw) * sin(pitch), cos(pitch), -cos(yaw) * sin(pitch)]];
  }
  /** The picture went so far to the side (and up or down, to `lifted` from `was`) while the hand was ahead of it that way. */
  private note(side: number, was: number, way: number) {
    const t = this.trail;
    if (!t.length) t.push({ s: 0, l: was, w: 0 });
    const [now, l] = [t[t.length - 1], this.lifted];
    if (!side && l === now.l) return;
    const to = { s: now.s + side, l, w: way };
    const before = t[t.length - 2];
    // (straight on: one place for all of it)
    if (before && before.l === l && now.l === l && now.w === way) t[t.length - 1] = to;
    else t.push(to);
  }
  /** Is that back the way it came? */
  private goesBack(by: number) {
    for (let i = this.trail.length - 1; i > 0; i--) if (this.trail[i].w) return this.trail[i].w * by < 0;
    return false;
  }
  /** Back the way it came, by no more than so much to the side, so much up or down, and so much of the way in all: how far to the
   * side that is, and how high then. */
  private retrace(by: number, climb: number, long = Infinity) {
    const t = this.trail;
    let [side, lift] = [0, this.lifted];
    while (t.length > 1 && this.goesBack(by) && Math.abs(by - side) > 1e-9) {
      const [to, now] = [t[t.length - 2], t[t.length - 1]];
      const [ds, dl] = [to.s - now.s, to.l - now.l];
      // (where it leant back from a rock on its way up, it goes a little the other way than the hand)
      const way = Math.hypot(ds, dl);
      const k = Math.min(1, dl ? climb / Math.abs(dl) : 1, ds * by > 0 ? (by - side) / ds : 1, way ? long / way : 1);
      if (!(k > 0)) break;
      side += ds * k;
      lift += dl * k;
      climb -= Math.abs(dl) * k;
      long -= way * k;
      if (k === 1) t.pop();
      else {
        t[t.length - 1] = { ...now, s: now.s + ds * k, l: lift };
        break;
      }
    }
    return { side, lift };
  }
  /** Where on its way the picture was first as far to the side as the hand is now: how high, and before which step of the way. */
  private first() {
    const t = this.trail;
    if (!t.length) return null;
    const s = t[t.length - 1].s + this.rest!;
    for (const [i, b] of t.entries()) {
      if (Math.abs(b.s - s) < 1e-6) return { i, s: b.s, l: b.l };
      const a = t[i - 1];
      if (a && (a.s - s) * (b.s - s) < 0) return { i, s, l: a.l + ((b.l - a.l) * (s - a.s)) / (b.s - a.s) };
    }
    return null;
  }
  /** Back to there by the way it came, by no more than so much of that way: how far to the side that is, and how high then. */
  private homeward(long: number) {
    const [t, to] = [this.trail, this.first()];
    let [side, lift] = [0, this.lifted];
    while (to && long > 0) {
      const now = t[t.length - 1];
      const last_ = t.length - 1 <= to.i; // the step on which it lies, or it is there
      const p = last_ ? to : t[t.length - 2];
      const [ds, dl] = [p.s - now.s, p.l - now.l];
      const way = Math.hypot(ds, dl);
      const k = way ? Math.min(1, long / way) : 1;
      side += ds * k;
      lift += dl * k;
      long -= way * k;
      if (k === 1 && !last_) t.pop();
      else t[t.length - 1] = { ...now, s: now.s + ds * k, l: lift };
      if (k === 1 && last_) this.home = false;
      if (k < 1 || last_) break;
    }
    if (!to) this.home = false;
    return { side, lift };
  }
  /** Where the picture's middle is at `a`, `lifted` as it is: how high it may be there, and to the side of that. */
  private fits(a: P3): Fits {
    const { far, yaw, pitch } = this.goal;
    const [right, up] = this.plane;
    return (lift, side = 0, room) => {
      const p = add(add(a, right, side), up, lift - this.lifted);
      return this.within(p, a) && this.free(eyeOf(p, far, yaw, pitch), room);
    };
  }
  /** How far of `by` the picture's middle `a` may go to the side. An eye that is in something already may go on: it comes out by
   * itself. */
  private aside(a: P3, by: number) {
    const { far, yaw, pitch } = this.goal;
    const [right] = this.plane;
    const inside = !this.free(eyeOf(a, far, yaw, pitch));
    const fits = (k: number) => this.within(add(a, right, k), a) && (inside || this.free(eyeOf(add(a, right, k), far, yaw, pitch)));
    if (!by) return by;
    // (all the way, not only its end: a quick hand or a slow computer goes further in one picture than a pillar is thick)
    const n = Math.ceil(Math.abs(by) / ROOM);
    let i = 1;
    while (i <= n && fits((by * i) / n)) i++;
    return i > n ? by : last(fits, (by * (i - 1)) / n, (by * i) / n);
  }
  /**
   * A hand's move to the side goes on with the pictures where something is in its way: up along it, no faster than one can
   * follow and by no more than the hand asks for, on to the side as soon as that is free, and down again behind it. What is
   * so thin that the eye is through it in a moment (a cloth, a deck) doesn't stop it on its way up or down. False: it is there.
   */
  private pass(time: number): boolean {
    if (this.rest === null) return false;
    // (there and back in steps that don't add up to nought to the last bit is there: else that bit is a way back for ever)
    if (Math.abs(this.rest) < 1e-9) this.rest = 0;
    if (!this.rest && !this.lifted && !this.through) return false;
    const dt = time < 1 ? Math.min(LONG, time) : time; // (with less motion asked for it is there at once)
    const r = this.rig;
    const { aim, far, yaw, pitch } = this.goal;
    const [[right, up], unit, was] = [this.plane, this.unit, [this.lifted, this.rest]];
    this.idle += time;
    const most = Math.min(far * STAIR * dt, far * DRIFT * dt + SLANT * unit * this.hand);
    const k = 1 - Math.exp(-dt * PACE.hand);
    // (what the hand went and this picture couldn't is for the next ones, but not for long)
    this.hand = dt < 1 ? Math.max(0, this.hand - (most - far * DRIFT * dt) / (SLANT * unit)) * Math.exp(-dt * PACE.aim) : 0;
    /** so much of what is left as goes in one picture */
    const part = (x: number) => (Math.abs(x) < unit / 2 ? x : clamp(x * k, -most, most));
    let a = aim;
    const ahead_ = this.through?.way ?? Math.sign(this.rest);
    const go = (side: number, by: number, known = false) => {
      a = add(add(a, right, side), up, by);
      this.rest! -= side;
      const before = this.lifted;
      this.lifted += by;
      if (!known) this.note(side, before, ahead_);
    };
    if (this.through) {
      // in the middle of something thin: out of it on the other side first
      const { lift, pace } = this.through;
      go(0, clamp(lift - this.lifted, -pace * dt, pace * dt));
    } else if (this.home) {
      const { side, lift } = this.homeward(most);
      go(side, lift - this.lifted, true);
      this.known = true;
      this.low = this.over = null;
    } else if (this.goesBack(this.rest)) {
      // (through a cloth or a deck as fast as it came)
      const shut = !this.free(eyeOf(a, far, yaw, pitch));
      const { side, lift } = this.retrace(part(this.rest), shut ? far * STAIR * dt : most, far * STAIR * dt);
      go(side, lift - this.lifted, true);
      this.known = true;
      this.low = this.over = null;
      this.back = false;
    } else {
      const went = this.aside(a, part(this.rest));
      go(went, 0);
      const fits = this.fits(a);
      const step = clamp(far * 0.02, 0.25, 1);
      const deep = far * STAIR * MOMENT;
      const thin = deep + 2 * (ROOM - TIGHT);
      if (went) this.low = null;
      const low = (this.low ??= this.foot(fits, step, thin));
      const way = Math.sign(this.rest);
      const ahead = clamp(this.rest, -AHEAD * unit, AHEAD * unit);
      const rests = !way && this.idle >= RESTS && !!this.way.told;
      let to = rests ? low.most : this.lifted; // first after the hand, then down
      if (rests && low.most > (this.first()?.l ?? low.most) + step) {
        // (the rock under it leans out: straight down it would stay up there, though it began lower)
        this.home = true;
        to = this.lifted;
      }
      if (way && !fits(this.lifted, ahead)) {
        const { over } = this;
        if (!over || over.way !== way || (over.lift === null ? went : this.lifted >= over.lift)) this.over = { way, lift: this.ledge(fits, step, thin, ahead) };
        const allowed = low.open + SLANT * Math.abs(this.rest);
        if (this.back && allowed < to) to = allowed;
        else if (this.over!.lift !== null) to = Math.max(to, Math.min(this.over!.lift, allowed));
      }
      // (to the side and up or down together it goes no further in one picture than either way alone)
      const left = Math.sqrt(Math.max(0, (far * STAIR * dt) ** 2 - went ** 2));
      const by = to > this.lifted ? Math.min(most, left, to - this.lifted) : clamp(part(to - this.lifted), -left, 0);
      // (up along a rock that leans over: a little back from it on the way)
      const leant = (x: number) => (x ? Math.min(by, left / Math.hypot(1, x)) : by);
      const lean = [0, 0.5, 1].find((x) => (!x || by > 0) && fits(this.lifted + leant(x), -way * x * leant(x)));
      if (lean) this.low = null;
      if (lean !== undefined) go(-way * lean * leant(lean), leant(lean));
      else {
        // through it when that is a matter of a moment, else it stays before it
        let [end, inner] = [this.lifted + by, 0];
        while (end !== to && !fits(end)) {
          if (!fits(end, 0, TIGHT)) inner += step / 4;
          end = by > 0 ? Math.min(to, end + step / 4) : Math.max(to, end - step / 4);
        }
        if (fits(end) && inner <= deep) {
          const pace = Math.max(far * DRIFT, inner / MOMENT);
          this.through = { lift: end, pace, way };
          go(0, clamp(end - this.lifted, -pace * dt, pace * dt));
        } else if (by > 0 && to >= (this.over?.lift ?? 0)) this.over = { way, lift: null };
        // (else a slow hand asks only for so little yet as ends in the middle of it: that waits for more)
      }
      // (no way over it: the picture waits there until the hand is back, as at every other end of its way)
      if (!this.rest) this.over = null;
      this.back = false;
    }
    if (this.lifted === this.through?.lift) {
      this.through = null;
      this.lifted = Math.max(0, this.lifted);
    }
    [r.ax.x, r.ay.x, r.az.x] = [r.ax.to, r.ay.to, r.az.to] = a;
    const goes = !!this.through || this.home || was[0] !== this.lifted || was[1] !== this.rest;
    // (a hand that has turned upwards leaves behind what nothing leads round or over)
    if (!goes && this.rest && this.way.told === "up") [this.rest, this.over] = [0, null];
    if (!goes && !this.rest && this.idle >= RESTS) this.way.rest();
    return goes;
  }
  /** How low the picture may come where it stands: as far as that is open, and in all, past what is thin. */
  private foot(fits: Fits, step: number, thin: number) {
    let [open, most, shut, cut] = [this.lifted, this.lifted, 0, false];
    for (let x = this.lifted; x > 0 && shut <= thin; ) {
      x = Math.max(0, x - step);
      if (fits(x)) {
        [most, shut] = [x, 0];
        if (!cut) open = x;
      } else [shut, cut] = [shut + step, true];
    }
    const edge = (x: number) => (x > 0 ? last(fits, x, Math.max(0, x - step)) : x);
    return { open: edge(open), most: edge(most) };
  }
  /** How high the picture has to go where it stands to get on by `side`; null when there is no way up to that. */
  private ledge(fits: Fits, step: number, thin: number, side: number) {
    const top = Math.min(TOP, this.lifted + 4 * this.rig.far.to);
    let [back, shut] = [0, 0];
    for (let x = this.lifted + step; x <= top && shut <= thin; x += step) {
      const lean = [0, 0.5, 1].find((k) => fits(x, back - Math.sign(side) * k * step));
      if (lean === undefined) shut += step;
      else {
        shut = 0;
        back -= Math.sign(side) * lean * step;
        if (fits(x, back + side)) return last((y) => fits(y, back) && fits(y, back + side), x, x - step);
      }
    }
    return null;
  }
  /** How much of a move an open building stays in the picture for. */
  private held(aim: P3, by: P3) {
    const { mid, reach } = this.room!;
    const off = add(aim, mid, -1);
    const most = Math.max(reach, Math.hypot(...off));
    const long = by[0] ** 2 + by[1] ** 2 + by[2] ** 2;
    if (!long || Math.hypot(...add(off, by)) <= most) return 1;
    const along = off[0] * by[0] + off[1] * by[1] + off[2] * by[2];
    return (Math.sqrt(along * along + long * Math.max(0, most * most - Math.hypot(...off) ** 2)) - along) / long;
  }
  /** The middle of the picture stays by the city; one that is further off already may come back, never go on. */
  private within(a: P3, was: P3) {
    return Math.abs(a[0]) <= Math.max(WIDE, Math.abs(was[0])) + 1e-6 && Math.abs(a[2]) <= Math.max(DEEP, Math.abs(was[2])) + 1e-6 &&
      a[1] >= Math.min(LOW, was[1]) - 1e-6 && a[1] <= Math.max(HIGH, was[1]) + 1e-6; // prettier-ignore
  }

  /** How far off from where the eye is going the middle of the picture meets something, also a thin leaf of cloth or bone
   * (`TIGHT` to each side of every place it asks at); null for the sky. */
  private meets() {
    const { aim, far, yaw, pitch } = this.goal;
    const [e, way] = [eyeOf(aim, far, yaw, pitch), eyeOf([0, 0, 0], 1, yaw, pitch)];
    for (let s = NEAR; s < FAR; s += 0.5) if (!this.air.open(add(e, way, -s), TIGHT)) return s;
    return null;
  }

  /** Nearer (`by` under 1) or further. */
  zoom(by: number, pace: number) {
    const r = this.rig;
    // A key, a button or the wheel in the middle of a flight of the page's own: it goes on, and ends that much nearer or further.
    const under = this.flying && pace !== PACE.hand && this.goes();
    // from where the eye is drawn, which may be nearer than it was sent (tick)
    if (by !== 1) r.settle();
    if (by < 1 && !this.aimed && !this.room) {
      // Nearer to what the middle of the picture shows, or will show at the end of the flight, not to a point behind it or in the
      // air before it.
      const far = under ? this.meets() : (this.air.shown?.() ?? null);
      if (far !== null && far > NEAR) {
        if (!under) r.takeOver();
        const { aim, far: f0, yaw, pitch } = this.goal;
        const p = add(eyeOf(aim, f0, yaw, pitch), eyeOf([0, 0, 0], 1, yaw, pitch), -far);
        if (this.within(p, aim)) {
          if (under) this.to({ aim: p, far }, r.pace);
          else r.jump({ aim: p, far, yaw, pitch });
        }
        this.aimed = true;
      }
    }
    this.take(pace);
    this.asked = null;
    if (by !== 1) this.trail = [];
    // (two fingers go to the side at the same time: over a rock and down again behind it, as one does)
    if (pace === PACE.hand) this.low = this.over = this.through = null;
    else {
      this.lifted = this.owed = 0;
      this.stay();
    }
    const { aim, far, yaw, pitch } = this.goal;
    const free = (f: number, q = pitch) => this.free(eyeOf(aim, f, yaw, q));
    const goal = clamp(far * by, Math.min(this.room ? NEAR_ROOM : NEAR, far), Math.max(FAR, far));
    const most = Math.max(this.room ? INTO : OVER, pitch);
    let [to, q] = [goal, pitch];
    if (goal < far && free(far)) {
      // up to what stands before it, not into it
      const step = Math.max(0.5, (far - goal) / 80);
      for (to = far; to > goal && free(Math.max(goal, to - step)); ) to = Math.max(goal, to - step);
    } else if (goal > far && !free(goal)) {
      const more = needed((s) => free(goal, s), pitch, most);
      // two fingers draw at once: it looks from higher a little at a time, and goes further when it can
      if (pace === PACE.hand && more > NUDGE) [to, q] = [far, free(far, pitch + NUDGE) ? Math.min(most, pitch + NUDGE) : pitch];
      else if (free(goal, pitch + more)) q = pitch + more;
      else to = far;
    }
    this.to({ far: to, pitch: q }, pace);
    this.follow(pace);
  }

  /** What was pressed becomes the middle of the picture: the wheel goes nearer to it from then on. */
  aim(p: P3) {
    this.take(PACE.aim);
    const { aim, far, yaw, pitch } = this.goal;
    this.stay();
    this.asked = null;
    this.lifted = this.owed = 0;
    this.aimed = true;
    if (this.room) {
      const by = add(p, aim, -1);
      const most = this.held(aim, by);
      const k = [1, 0.75, 0.5, 0.25].find((s) => this.free(eyeOf(add(aim, by, most * s), far, yaw, pitch)));
      return this.to({ aim: add(aim, by, k ? most * k : 0) }, PACE.aim);
    }
    // Looked at the same way and from as far off; where something would stand before it there, from higher up.
    for (let up = 0; up < 8; up++) {
      const q = Math.min(Math.max(OVER, pitch), pitch + up * 0.18);
      const e = eyeOf(p, far, yaw, q);
      if (this.free(e) && this.air.sees(e, p)) return this.to({ aim: p, pitch: q }, PACE.aim);
      if (q >= OVER) break;
    }
    // and when that shows it no better, from where one saw it: where the eye is drawn, also nearer than it was sent. (A flight of
    // the page's own goes on, as with a key: from where it ends.)
    if (!this.flying) {
      this.rig.takeOver();
      this.rig.settle();
    }
    const seen = this.goal;
    const e = eyeOf(seen.aim, seen.far, seen.yaw, seen.pitch);
    const l = Math.max(1, apart(e, p));
    const y = Math.atan2(e[0] - p[0], e[2] - p[2]);
    this.to({ aim: p, far: l, yaw: seen.yaw + Math.atan2(Math.sin(y - seen.yaw), Math.cos(y - seen.yaw)), pitch: Math.asin(clamp((e[1] - p[1]) / l, -1, 1)) }, PACE.aim);
  }

  /** After a picture's step of the rig: the short cut from place to place may cut a corner; round it too, a little each time.
   * `calm`: with less motion asked for it is there at once. `time`: the seconds since the last picture. */
  tick(calm = false, time = 1 / 60) {
    const r = this.rig;
    const dt = Math.min(LONG, time);
    let goes = false;
    if (calm) for (let i = 0; i < 99 && this.pass(Infinity); ) i++;
    else goes = this.pass(time);
    const was = Number.isNaN(this.was) || this.flying ? r.pitch.x : this.was;
    this.was = r.pitch.x;
    if (this.through !== null) return;
    if (this.flying) {
      r.short = Math.max(0, r.short - CLOSER * dt);
      return;
    }
    const aim: P3 = [r.ax.x, r.ay.x, r.az.x];
    const free = (q: number, short = 0, room?: number) => this.free(eyeOf(aim, r.far.x * (1 - short), r.yaw.x, q), room);
    // Under an overhang no pitch is free from so far off: the eye comes nearer until it is out, and back again after it.
    const shut = !free(r.pitch.x);
    if (this.known && shut && (goes || this.idle < RESTS)) return; // (also between two steps of the hand)
    this.known = false;
    const more = shut ? needed(free, r.pitch.x, Math.max(this.room ? INTO : OVER, r.pitch.x)) : 0;
    let short = 0;
    if (shut && !free(r.pitch.to) && !free(r.pitch.x + more)) {
      const most = Math.max(0, 1 - NEAREST / r.far.x);
      // (in a narrow place with less room round it than usual, rather than not at all)
      for (const room of [undefined, TIGHT]) {
        for (short = 0.05; short < most && !free(r.pitch.x, short, room); ) short += 0.05;
        if (short < most) break;
        short = 0;
      }
    }
    r.short = calm ? short : r.short + clamp(short - r.short, -CLOSER * dt, CLOSER * dt);
    // On its way down to where it is free it may pass a deck or a branch: held up over that it would never come down.
    if (!shut || (r.pitch.x > r.pitch.to && free(r.pitch.to))) return;
    this.was = r.pitch.x = calm ? r.pitch.x + more : Math.max(r.pitch.x, Math.min(r.pitch.x + Math.min(CORNER * dt, more), was + CLIMB * dt));
  }
}
