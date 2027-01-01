/**
 * Everybody out of doors, moving: where each one is at any moment is worked out from the clock, so nothing has to be kept
 * but whether somebody is out at all. That changes only at a door: whoever's hours end walks on to the end of the way and
 * goes in there, and whoever's hours begin comes out of a door. Nobody appears or vanishes in the open street.
 */
import * as THREE from "three";
import { mix } from "./base";
import { Beasts, driverAt } from "./beasts";
import { Crowd } from "./crowd";
import { abroad, errands, type Errand } from "./errands";
import { BODY, type Look } from "./figure";
import { SPOT } from "./land";
import type { Machine } from "./places";
import { POSTS, type Post } from "./posts";
import type { Weather } from "./stuff";

/** Is it between two hours? Some go on past midnight: 27 is three in the morning. */
export const during = ([a, b]: readonly [number, number], hour: number) => (hour >= a && hour < b) || (hour + 24 >= a && hour + 24 < b);
/** Whether an errand is out at an hour: within its hours, and not yet gone in for the night. */
export const outAt = (e: Pick<Errand, "hours" | "late">, hour: number) => during(e.hours, hour) && e.late < abroad(hour);
export interface Where {
  p: [number, number, number];
  yaw: number;
  /** how far they have walked, in units */
  gone: number;
  /** on the way back (or, at an end, holding what goes back) */
  back: boolean;
  /** 0 when they stand still */
  going: number;
  /** at which end they stand: 0 at the start, 1 at the far end, -1 while walking */
  end: -1 | 0 | 1;
  /** how far along the way, in units */
  d: number;
  /** the slope under them along the way, for a sledge */
  slope: number;
}
const scratch = (): Where => ({ p: [0, 0, 0], yaw: 0, gone: 0, back: false, going: 0, end: -1, d: 0, slope: 0 });
/** How long one round takes: act here, walk there, act there, walk back. */
export const roundOf = (e: Errand) => 2 * (e.long / e.pace) + e.stay[0] + e.stay[1];
/**
 * Where somebody with an errand is at a moment. At each end they stand on the step before the door, or at the place,
 * facing it, and do what is done there: the first half of the time with what they brought, the second with what they take.
 */
export const whereabouts = (e: Errand, t: number, w: Where = scratch()): Where => {
  const walk = e.long / e.pace;
  const whole = 2 * walk + e.stay[0] + e.stay[1];
  let s = (((t - e.lag + e.start) % whole) + whole) % whole;
  w.going = 0;
  w.slope = 0;
  if (s < e.stay[0]) {
    stand(e, 0, w);
    w.back = s < e.stay[0] / 2;
    w.gone = 0;
    return w;
  }
  s -= e.stay[0];
  let back = false;
  if (s > walk) {
    s -= walk;
    if (s < e.stay[1]) {
      stand(e, 1, w);
      w.back = s >= e.stay[1] / 2;
      w.gone = walk * e.pace;
      return w;
    }
    s -= e.stay[1];
    back = true;
  }
  const d = Math.min(e.long, Math.max(0, back ? e.long - s * e.pace : s * e.pace));
  let [lo, hi] = [0, e.at.length - 1];
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (e.at[m] <= d) lo = m;
    else hi = m;
  }
  const [a, b] = [e.pts[lo], e.pts[hi]];
  const f = (d - e.at[lo]) / (e.at[hi] - e.at[lo] || 1);
  let [dx, dz] = [b[0] - a[0], b[2] - a[2]];
  // Turn a little before the corner.
  const next = back ? e.pts[Math.max(0, lo - 1)] : e.pts[Math.min(e.pts.length - 1, hi + 1)];
  const near = back ? Math.max(0, 0.5 - f) : Math.max(0, f - 0.5);
  const [ex, ez] = back ? [a[0] - next[0], a[2] - next[2]] : [next[0] - b[0], next[2] - b[2]];
  if (ex || ez) [dx, dz] = [mix(dx, ex, near), mix(dz, ez, near)];
  if (back) [dx, dz] = [-dx, -dz];
  const n = Math.hypot(dx, dz) || 1;
  // To the right of the middle, but not at the doors.
  const side = e.side * Math.min(1, d, e.long - d);
  w.p[0] = mix(a[0], b[0], f) - (dz / n) * side;
  w.p[1] = mix(a[1], b[1], f);
  w.p[2] = mix(a[2], b[2], f) + (dx / n) * side;
  // Turning in place at the ends takes a moment: the first and last steps blend towards the way one faces there.
  const yaw = Math.atan2(dx, dz);
  const toEnd = Math.min(d, e.long - d);
  const face = d < e.long / 2 ? e.faces[0] : e.faces[1];
  // Over the last unit of the way one steps to one's own place at the end, beside the others there.
  if (toEnd < 1) {
    const end = d < e.long / 2 ? 0 : 1;
    const [to, from] = [e.stands[end], end ? e.pts[e.pts.length - 1] : e.pts[0]];
    const k = 1 - toEnd;
    for (const i of [0, 1, 2]) w.p[i] += (to[i] - from[i]) * k;
  }
  w.yaw = toEnd < 0.5 ? turnTo(face, yaw, toEnd / 0.5) : yaw;
  // The slope a sledge lies on: from where one stands to where its runners end, a sledge's length behind.
  const behind = back ? Math.min(e.long, d + SLED) : Math.max(0, d - SLED);
  w.slope = Math.abs(behind - d) > 0.05 ? (w.p[1] - heightAt(e, behind)) / Math.abs(behind - d) : 0;
  w.gone = s * e.pace + (back ? walk * e.pace : 0);
  w.back = back;
  w.going = 1;
  w.end = -1;
  w.d = d;
  return w;
};
/** How long a sledge is behind the one who pulls it, to the end of its runners. */
export const SLED = 1.1;
/** How high the way is so far along it. */
export const heightAt = (e: Pick<Errand, "at" | "pts">, d: number) => {
  let [lo, hi] = [0, e.at.length - 1];
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (e.at[m] <= d) lo = m;
    else hi = m;
  }
  const f = Math.max(0, Math.min(1, (d - e.at[lo]) / (e.at[hi] - e.at[lo] || 1)));
  return e.pts[lo][1] + (e.pts[hi][1] - e.pts[lo][1]) * f;
};
/** From one way of facing to another the short way round. */
const turnTo = (a: number, b: number, t: number) => {
  let d = b - a;
  d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2;
  return a + d * Math.max(0, Math.min(1, t));
};
const stand = (e: Errand, end: 0 | 1, w: Where) => {
  const p = e.stands[end];
  w.p[0] = p[0];
  w.p[1] = p[1];
  w.p[2] = p[2];
  w.yaw = e.faces[end];
  w.end = end;
  w.d = end ? e.long : 0;
};
/** Where somebody at a post is: with what turns, when they stand on it. `turned` is how far a wheel has gone round. */
export const postAt = (post: Post, turned = 0): { p: [number, number, number]; yaw: number } => {
  if (!post.on) return { p: [...post.p], yaw: post.face };
  const s = SPOT[post.place];
  const a = turned + s.face;
  const [co, si] = [Math.cos(a), Math.sin(a)];
  const [x, y, z] = post.p;
  return { p: [s.x + co * x + si * z, s.y + y, s.z - si * x + co * z], yaw: post.face + a };
};
type P = [number, number, number];
const far = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/**
 * The door each post's people come out of and go in at: the nearest door of its place; where the place has none drawn,
 * its middle.
 */
export const doorOfPost = (k: { pieces: readonly { id: string; doors: readonly [number, number] }[]; doors: readonly { at: readonly number[] }[] }) => {
  const byPlace = new Map<string, P[]>();
  for (const piece of k.pieces) {
    if (!piece.id) continue;
    for (let i = piece.doors[0]; i < piece.doors[1]; i++) {
      const list = byPlace.get(piece.id) ?? [];
      list.push([k.doors[i].at[0], k.doors[i].at[1], k.doors[i].at[2]]);
      byPlace.set(piece.id, list);
    }
  }
  return (post: Post): P => {
    const at = postAt(post).p;
    const doors = byPlace.get(post.place);
    if (doors?.length) return doors.reduce((a, b) => (far(a, at) <= far(b, at) ? a : b));
    const s = SPOT[post.place];
    return s ? [s.x, s.y, s.z] : [at[0] - Math.sin(post.face) * 4, at[1], at[2] - Math.cos(post.face) * 4];
  };
};
/** Whether it is somebody's hours at a post now (those kept day and night always are). */
export const postOn = (post: Post, hour: number) => post.hours[1] - post.hours[0] >= 24 || during(post.hours, hour);
/** How fast somebody walks between a post and its door, in units a second of the city's clock. */
export const POST_WALK = 1.2;
/** Where a post's body stands, from its feet, standing or sitting: a seat says how high the seat is. */
const spotOf = (post: Post, turned: number): { p: P; yaw: number } => {
  const at = postAt(post, turned);
  return { p: [at.p[0], post.look.pose === "sit" ? at.p[1] - BODY[post.look.folk].leg : at.p[1], at.p[2]], yaw: at.yaw };
};
/** How far it is from a post to its door. */
export const postWay = (post: Post, door: readonly number[], turned = 0) => far(spotOf(post, turned).p, door);
/**
 * Where somebody at a post is when `f` of the way from the door (0) to the post (1) is behind them, walking to it
 * (`coming`) or back to the door. At the post they stand or sit as the post says; on the way they walk.
 * How far along they are goes by seconds, not by the hour (Life.move): the page sends whole hours.
 */
export const postAlong = (post: Post, door: readonly number[], f: number, coming: boolean, turned = 0): { p: P; yaw: number; walking: boolean; walked: number } => {
  const { p: spot, yaw: face } = spotOf(post, turned);
  if (f >= 1) return { p: spot, yaw: face, walking: false, walked: 0 };
  const d = far(spot, door);
  const p: P = [mix(door[0], spot[0], f), mix(door[1], spot[1], f), mix(door[2], spot[2], f)];
  const yaw = coming ? Math.atan2(spot[0] - door[0], spot[2] - door[2]) : Math.atan2(door[0] - spot[0], door[2] - spot[2]);
  return { p, yaw, walking: true, walked: coming ? f * d : (1 - f) * d };
};
/** What somebody one points at is doing. */
export interface Doing {
  id: string;
  /** their name in the books, when they are in them */
  name?: string;
  look: Look;
  does: string;
  from?: string;
  to?: string;
  p: readonly [number, number, number];
}
/** How far the step's phase goes on for each unit walked: half a turn of it is one leg swung forward, 2 · leg · sin(swing). */
export const walkStride = (folk: Look["folk"]) => Math.PI / (2 * BODY[folk].leg * Math.sin(0.62 * stepOf(folk)));
/** How long a step is for a people, as a share of the most a leg swings. */
export const stepOf = (folk: Look["folk"]) => (folk === "dwarf" ? 0.62 : folk === "gnome" ? 0.7 : folk === "elf" ? 0.92 : 0.85);
/** How big a child is beside a grown one. */
export const YOUNG = 0.68;
/** What somebody is doing now, in words: on the way, or the deed at an end. */
export const sayOf = (e: Errand, w: Where): string => (w.end === 0 ? `${e.acts[0].says} (at ${e.from})` : w.end === 1 ? `${e.acts[1].says} (at ${e.to})` : w.back ? e.home : e.does);
export class Life {
  readonly crowd: Crowd;
  readonly beasts: Beasts;
  readonly errands: Errand[];
  private posts: readonly Post[];
  private who: { e: Errand; id: number; there: number; back: number; stride: number; p: [number, number, number] | null; on: boolean; w: Where }[];
  /** `f`: how much of the way from the door to the post is behind them (0 in at the door, 1 at the post) */
  private still: { post: Post; id: number; shape: number; walk: number; door: P; p: [number, number, number] | null; f: number; coming: boolean }[];
  /** the city's clock at the last move, for how far the posts' people walked since */
  private last: number | null = null;
  /** the hour jumped by more than a walk's worth (a picked hour, not the next one): everybody is where the hour says at once */
  sudden = false;
  private drivers: { id: number; shape: number; p: [number, number, number] | null }[];
  /** counted anew every frame */
  out = 0;
  /** the first picture: everybody whose hours it is is out already, wherever they are */
  private first = true;
  constructor(
    w: Weather,
    small: boolean,
    private machines: Map<string, Machine>,
    /** the door each post's people come out of and go in at (`doorOfPost`); without it they stand at the post */
    doorOf: ((post: Post) => P) | null = null,
  ) {
    this.errands = errands(small ? 0.45 : 1);
    this.posts = small ? POSTS.filter((p, i) => !p.id.startsWith("watch-") || i % 2) : POSTS;
    this.beasts = new Beasts(w, small);
    // Whoever sits at a post walks to it and away standing up.
    const standing = (l: Look): Look => (l.pose === "sit" ? { ...l, pose: "stand" } : l);
    const looks = [...this.errands.flatMap((e) => [e.there, e.back]), ...this.posts.flatMap((p) => [p.look, standing(p.look)]), ...this.beasts.drivers.map((d) => d.look)];
    this.crowd = new Crowd(looks, this.errands.length + this.posts.length + this.beasts.drivers.length, w, small, "street");
    this.who = this.errands.map((e) => {
      const id = this.crowd.join();
      // Each person wears their own colours, the same ones in the street as at home.
      this.crowd.dress(id, e.there, e.id);
      return { e, id, there: this.crowd.look(e.there), back: this.crowd.look(e.back), p: null, on: false, w: scratch(), stride: walkStride(e.folk) };
    });
    this.drivers = this.beasts.drivers.map((d, i) => {
      const id = this.crowd.join();
      this.crowd.dress(id, d.look, `driver-${i}`);
      return { id, shape: this.crowd.look(d.look), p: null };
    });
    this.still = this.posts.map((post) => {
      const id = this.crowd.join();
      this.crowd.dress(id, post.look, post.id);
      return { post, id, shape: this.crowd.look(post.look), walk: this.crowd.look(standing(post.look)), door: doorOf ? doorOf(post) : postAt(post).p, p: null, f: 0, coming: true };
    });
  }
  move(t: number, hour: number, eye: THREE.Vector3 | null) {
    const c = this.crowd;
    this.out = 0;
    const beasts = this.beasts;
    const first = this.first;
    beasts.move(t, this.machines.get("yard")?.train.at("capstan") ?? 0, eye);
    for (const o of this.who) {
      const w = whereabouts(o.e, t, o.w);
      // In or out changes only at a door or a place, never in the open street.
      if (w.end >= 0 || first) o.on = outAt(o.e, hour);
      if (!o.on) {
        c.hide(o.id);
        o.p = null;
        continue;
      }
      this.out++;
      // Out of the way of a thrum.
      const aside = w.going && beasts.aside(w.p);
      if (aside) (w.p[0] += aside[0]), (w.p[2] += aside[1]);
      o.p = [w.p[0], w.p[1], w.p[2]];
      const e = o.e;
      const load = (w.back ? e.back : e.there).load;
      const heavy = load === "sack" || load === "ore" || load === "bale" || load === "wood" || load === "coal" || load === "logs" || load === "hay" ? 0.16 : 0;
      const size = e.young ? YOUNG : 1;
      if (w.end >= 0) {
        // Standing at an end, doing what is done there: the hands work, the back bends, the feet stay put.
        const a = e.acts[w.end === 1 ? 1 : 0];
        c.put(o.id, w.back ? o.back : o.there, w.p[0], w.p[1], w.p[2], w.yaw, t * (2.2 + a.work * 2.4) + o.id, 0, a.work, a.bow, eye, size);
      } else {
        // A sledge lies on the slope it is pulled up or down; the one who pulls leans into the rope.
        const pitch = e.sled ? -Math.atan(w.slope) : 0;
        c.put(o.id, w.back ? o.back : o.there, w.p[0], w.p[1], w.p[2], w.yaw, (w.gone * o.stride) / size, stepOf(e.folk), load === "broom" ? 0.8 : e.walkWork, heavy + e.lean, eye, size, pitch);
      }
    }
    this.drivers.forEach((o, i) => {
      const d = beasts.drivers[i];
      const w = driverAt(d.c, d.n, t);
      o.p = w.p;
      this.out++;
      c.put(o.id, o.shape, w.p[0], w.p[1], w.p[2], w.yaw, (w.gone * Math.PI) / (2 * BODY[d.look.folk].leg * Math.sin(0.62 * 0.8)), w.going * 0.8, 0, 0, eye);
    });
    this.first = false;
    // Seconds of the city's clock since the last picture (slow when motion is calm); a long gap counts as half a second.
    const dt = this.last === null ? 0 : Math.min(0.5, Math.max(0, t - this.last));
    this.last = t;
    const sudden = first || this.sudden;
    this.sudden = false;
    for (const o of this.still) {
      const { post } = o;
      // Out of their hours they are in. When their hours begin they come out of the door and walk to the post, when they
      // end they walk back and go in, by seconds after the hour changed; turned back halfway, they turn where they are.
      const turned = post.on ? (this.machines.get(post.place)?.train.at(post.on) ?? 0) : 0;
      const to = postOn(post, hour) ? 1 : 0;
      if (sudden) o.f = to;
      else if (o.f !== to) {
        const step = (dt * POST_WALK) / Math.max(0.5, postWay(post, o.door, turned));
        o.f = to ? Math.min(1, o.f + step) : Math.max(0, o.f - step);
      }
      o.coming = to === 1;
      if (o.f <= 0 && !to) {
        c.hide(o.id);
        o.p = null;
        continue;
      }
      const now = postAlong(post, o.door, o.f, o.coming, turned);
      this.out++;
      const [x, y, z] = now.p;
      o.p = [x, y, z];
      if (now.walking) {
        const leg = BODY[post.look.folk].leg;
        c.put(o.id, o.walk, x, y, z, now.yaw, (now.walked * Math.PI) / (2 * leg * Math.sin(0.62 * 0.8)), 0.8, 0, 0, eye);
        continue;
      }
      const run = post.step ? (this.machines.get(post.place)?.on ?? 1) : 1;
      c.put(o.id, o.shape, x, y, z, now.yaw, t * post.pace * run + o.id, post.step * run, post.work, 0, eye);
    }
  }
  /** Everybody in the streets who is in the books by name: where they stand now (null: not out), how tall, and what they do. */
  named(): { id: string; name: string; high: number; p(): [number, number, number] | null; does(): Doing }[] {
    return this.who.flatMap((o) => {
      const [{ id, name, young }, p] = [o.e, () => o.p];
      return o.p && name ? [{ id, name, high: BODY[o.e.there.folk].high * (young ? YOUNG : 1), p, does: () => this.doing(o) }] : [];
    });
  }
  private doing(o: (typeof this.who)[number]): Doing {
    return { id: o.e.id, name: o.e.name, look: o.w.back ? o.e.back : o.e.there, does: sayOf(o.e, o.w), from: o.e.from, to: o.e.to, p: o.p! };
  }
  /** Who is under the pointer: the nearest one to a line of sight, within a hand's breadth on the screen. */
  pick(ray: THREE.Ray, far = Infinity): Doing | null {
    let best: Doing | null = null;
    let least = 1;
    const v = new THREE.Vector3();
    const look = (p: [number, number, number] | null, l: Look, make: () => Doing, size = 1) => {
      if (!p) return;
      const h = BODY[l.folk].high * size;
      v.set(p[0], p[1] + h * 0.5, p[2]);
      const along = v.clone().sub(ray.origin).dot(ray.direction);
      if (along < 0 || along > far + 1) return;
      const off = ray.distanceToPoint(v) / (h * 0.6 + along * 0.004);
      if (off < least) [least, best] = [off, make()];
    };
    for (const o of this.who) look(o.p, o.e.there, () => this.doing(o), o.e.young ? YOUNG : 1);
    this.drivers.forEach((o, i) => look(o.p, this.beasts.drivers[i].look, () => ({ id: `driver-${i}`, look: this.beasts.drivers[i].look, does: this.beasts.drivers[i].c.does, p: o.p! })));
    for (const o of this.still) look(o.p, o.post.look, () => ({ id: o.post.id, look: o.post.look, does: o.post.does, p: o.p! }));
    return best;
  }
}
