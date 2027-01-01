/**
 * The people of an open building between one hour and the next: nobody jumps. The same person stays the same
 * body; who has another place on their floor walks there; who goes to another floor walks to a stair, is out of sight on
 * it for a while, comes out of it on the other floor and walks on; who leaves goes by a stair or the door, who comes
 * comes in there. With less motion asked for it is as in the street: they walk, on the World's slower clock.
 * What nobody can see (a floor above the one looked into) is put right at once. Nothing here draws. In room units.
 * Between the hours they live on: one after another gets up, goes across the floor to something, is busy with it for a
 * moment and goes back (an errand). It is under way already when the building opens, so nobody waits for the clock.
 * (After High Skerry's indoor life, lanes/high-skerry-life src/sky/life.ts, a201a821b.)
 */
import { dice } from "../base";
import type { Look } from "../figure";
import { STEP, way as wayOn, type Grid } from "../layout";
import type { P2 } from "../shape";
import type { Here } from "./folk";
import type { Stand } from "./plans";

/** How long one is on a stair from one floor to the next, out of sight, in seconds. */
export const STAIR_SECS = 2.5;
/** Over how much of the start of the hour those who move set off, in seconds. */
const SPREAD = 12;
/** How fast one walks indoors, in room units a second. */
const PACE = 1.1;
/** How long at most one waits for a way on (out of a stair, or to a new place) while it is seen, before trying no more. */
const PATIENCE = 10;
/** How long one waits after another before coming in by the same door or stair, in seconds. */
const COME = 1.8;
/** Of those awake on a floor, one in about so many is on an errand at a time; and how long one is busy there, in seconds. */
const ONE_IN = 2.5;
const BUSY: readonly [number, number] = [2.5, 6];
/** How far an errand goes across the floor, in room units. */
const NEAR = 1.6;
const FAR = 9;
/** How wide a way goes round somebody who stands there. */
const ROUND = 0.7;
// Allow the walk out and back, the longest stop, and one second for scheduling.
const MAX_LEG = (28 - BUSY[1] - 1) * PACE / 2;
const lengthOf = (path: readonly P2[]) =>
  path.reduce((sum, [x, z], i) => i ? sum + Math.hypot(x - path[i - 1][0], z - path[i - 1][1]) : sum, 0);
/** How many are on their way already when a building opens, at most: each needs its way looked for in that one picture. */
const BEGUN = 12;
/** How many ways are looked for in one step, at most: those inside a stair first. */
const SEARCHES = 6;

/** One floor as the walkers need it. */
export interface WalkFloor {
  grid: Grid;
  /** the middles of the stairs that go up from it */
  up: readonly P2[];
  /** the middles of the stairs that come up to it */
  down: readonly P2[];
}
/** Somebody in the building now, and what they are on. */
export interface Walker {
  id: string;
  look: Look;
  /** where they are now: floor, room units on it, which way they face */
  floor: number;
  x: number;
  z: number;
  face: number;
  /** a number of their own, for when they set off */
  seed: number;
  /** what the drawing shows: at their place as the hour asks, walking, waiting to set off, or out of sight (on a stair;
   * "out": not come in yet, outside the door or below the stair) */
  state: "there" | "walk" | "stair" | "wait" | "out";
  /** how far they have walked, for the stride */
  gone: number;
  /** where the hour has them, and as whom (their words, their act) */
  to: Here;
  /** where they were last at their place: till they set off they go on doing what they did there (no sleeper stands
   * up on the spot before walking away) */
  was: Here;
  /** a stair or the door they leave by: not in the hour's list any more */
  leaving: boolean;
  /** when they set off; on the stair, when they come out; waiting, when they try again and when they give up */
  start: number;
  until: number;
  /** the way they walk now, and the last point of it they passed */
  path: P2[] | null;
  leg: number;
  /** the floor they go to by the stair they are on or walk to */
  next: number;
  /** what they do when the walk ends: be at their place, step into a stair, go out of the door, be busy at an errand */
  then: "place" | "stair" | "out" | "errand";
  /** the errand they are on, there and back; null at their place and on every other way */
  errand: { x: number; z: number; face: number; use: boolean; route: P2[] } | null;
  /** at their place: when they next go on an errand (NaN: not thought of yet) */
  idle: number;
  /** on their way: how long somebody has just been in it, how often another way was looked for, and how long they have
   * stood for others on this way in all */
  held: number;
  tries: number;
  waited: number;
}

/** Whether somebody still stands (sits, lies) at the place they were at before the hour moved on. */
export const stillThere = (w: Walker) => w.state === "wait" && w.floor === w.was.floor && w.x === w.was.spot.x && w.z === w.was.spot.z;

export class Walkers {
  readonly all = new Map<string, Walker>();
  /** when the next may come in at each door or stair's foot */
  private queue = new Map<string, number>();
  /** For checks: false puts everybody where the hour asks at once (as before R26 A4), to show the check finds it. */
  static walk = true;
  /** For checks: false lets everybody walk straight through whoever is in the way (as before r48). */
  static yields = true;
  constructor(
    private floors: readonly WalkFloor[],
    /** where one comes in from the street, on the ground floor */
    private doors: readonly P2[],
    /** whether a floor is drawn now (above the one looked into nobody sees anything) */
    private seen: (floor: number) => boolean,
    /** what there is to do on each floor, for errands; without it nobody goes on any */
    private todo: readonly (readonly Stand[])[] | null = null,
  ) {}
  /** Mark occupied positions on a private copy, including seats reserved on this floor. */
  private errandGrid(w: Walker) {
    const g = this.floors[w.floor].grid.copy();
    // Only visit cells close to a person or their remaining route.
    const reserved: P2[] = [];
    const mark = (x: number, z: number) => {
      reserved.push([x, z]);
      const r = 0.8;
      const x0 = Math.max(0, Math.floor((x - r - g.x0) / STEP));
      const z0 = Math.max(0, Math.floor((z - r - g.z0) / STEP));
      const x1 = Math.min(g.nx - 1, Math.floor((x + r - g.x0) / STEP));
      const z1 = Math.min(g.nz - 1, Math.floor((z + r - g.z0) / STEP));
      for (let j = z0; j <= z1; j++)
        for (let i = x0; i <= x1; i++) {
          const [a, b] = g.at(i, j);
          if ((x - a) ** 2 + (z - b) ** 2 < r * r) g.ok[j * g.nx + i] = 0;
        }
    };
    for (const other of this.all.values()) {
      if (other === w) continue;
      if (other.to.floor === w.floor) mark(other.to.spot.x, other.to.spot.z);
      if (other.floor !== w.floor) continue;
      mark(other.x, other.z);
      // Reserve the way home even while its walker is busy at the far end.
      const route = other.errand?.route ?? (other.state === "walk" && other.path
        ? [[other.x, other.z] as P2, ...other.path.slice(other.leg + 1)] : []);
      if (route.length) mark(...route[0]);
      for (let k = 1; k < route.length; k++) {
        const [x, z] = route[k - 1];
        const [a, b] = route[k];
        const count = Math.ceil(Math.hypot(a - x, b - z) / STEP);
        for (let n = 1; n <= count; n++) mark(x + (a - x) * n / count, z + (b - z) * n / count);
      }
    }
    // wayOn may snap either endpoint to a free square. Check the actual segments
    // including the steps between the chair or workbench and that square.
    const clear = (route: P2[]) => {
      for (let k = 1; k < route.length; k++) {
        const [x, z] = route[k - 1];
        const dx = route[k][0] - x, dz = route[k][1] - z;
        const len2 = dx * dx + dz * dz;
        for (const [a, b] of reserved) {
          const t = len2 ? Math.max(0, Math.min(1, ((a - x) * dx + (b - z) * dz) / len2)) : 0;
          if ((x + t * dx - a) ** 2 + (z + t * dz - b) ** 2 < 0.55 ** 2) return false;
        }
      }
      return true;
    };
    return { g, clear };
  }
  /** Those on a floor who may leave their place for a moment: not asleep, nor in the middle of a dance. */
  private awake(floor: number) {
    return [...this.all.values()].filter((w) => w.floor === floor && !w.leaving && w.to.floor === floor && w.to.spot.act !== "lie" && !(w.to.spot.act !== "sit" && (w.to.spot.up ?? 0) > 0.2) && !/asleep|nods off|dance/.test(w.to.does));
  }
  /** How long somebody is at their place before the next errand: on a floor with few people one is nearly always on the way. */
  private pause(w: Walker, t: number, many: number) {
    return Math.min(20, Math.max(2.5, many * 2.2)) * (0.6 + 0.8 * dice(t * 0.61 + w.seed * 1.9));
  }
  /** Sends somebody across the floor to something nobody is at. False: not now. */
  private send(w: Walker, t: number, awake: readonly Walker[]): boolean {
    if (awake.filter((o) => o.errand).length >= Math.max(1, Math.floor(awake.length / ONE_IN))) return false;
    const { g, clear } = this.errandGrid(w);
    const others = [...this.all.values()].filter((o) => o !== w && (o.floor === w.floor || o.to.floor === w.floor));
    const free = (x: number, z: number) => {
      const far = Math.hypot(x - w.x, z - w.z);
      return far > NEAR && far < FAR && others.every((o) =>
        (o.to.floor !== w.floor || Math.hypot(o.to.spot.x - x, o.to.spot.z - z) > 1.15) &&
        (o.floor !== w.floor || (Math.hypot(o.x - x, o.z - z) > 1.15 && (!o.errand || Math.hypot(o.errand.x - x, o.errand.z - z) > 1.15))));
    };
    const at = (n: number) => dice(t * 0.83 + w.seed * 2.3 + n * 7.7);
    const things = (this.todo?.[w.floor] ?? []).filter((s) => (s.act === "work" || s.act === "stand") && (s.up ?? 0) < 0.2 && free(s.x, s.z));
    for (let n = 0; n < 3; n++) {
      let to: Omit<NonNullable<Walker["errand"]>, "route"> | null = null;
      if (things.length && at(n) < 0.75) {
        const s = things[Math.floor(at(n + 10) * things.length) % things.length];
        to = { x: s.x, z: s.z, face: s.face, use: s.act === "work" };
      } else
        for (let k = 0; k < 24 && !to; k++) {
          // Anywhere on the free floor, turned to whoever is nearest: a word with them.
          const i = Math.floor(at(n * 31 + k + 20) * g.ok.length) % g.ok.length;
          const [x, z] = g.at(i % g.nx, Math.floor(i / g.nx));
          if (!g.ok[i] || !free(x, z)) continue;
          const by = others.filter((o) => o.floor === w.floor && o.state === "there").sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
          to = { x, z, face: by ? Math.atan2(by.x - x, by.z - z) : at(k) * 6.28, use: false };
        }
      const p = to && wayOn(g, [w.x, w.z], [to.x, to.z]);
      if (!to) continue;
      if (!p) return false; // one path search per attempt, including failed attempts
      const route: P2[] = [[w.x, w.z], ...p, [to.x, to.z]];
      if (lengthOf(route) > MAX_LEG || !clear(route)) return false;
      w.errand = { ...to, route };
      return this.go(w, route.slice(1), "errand", w.floor);
    }
    return false;
  }
  /** The building has just been opened: life in it goes on, it doesn't begin. Some are half way across the floor. */
  private begin(t: number) {
    let left = BEGUN;
    for (let f = this.floors.length - 1; f >= 0; f--) {
      const awake = this.seen(f) ? this.awake(f) : [];
      const order = [...awake].sort((a, b) => dice(a.seed * 1.7 + f + t * 0.01) - dice(b.seed * 1.7 + f + t * 0.01));
      // Each floor its own share, and no more tries than twice that: a full floor doesn't use up what the others need.
      let share = Math.max(1, Math.floor(awake.length / ONE_IN));
      let tries = share * 2;
      for (const w of order) {
        w.idle = t + this.pause(w, t, awake.length) * dice(w.seed * 3.1 + 5);
        if (left <= 0 || share <= 0 || tries-- <= 0) continue;
        if (!this.send(w, t, awake)) continue;
        left--;
        share--;
        const p = w.path!;
        const long = lengthOf(p);
        this.stride(w, long * 0.7 * dice(w.seed * 2.9 + t * 0.37));
      }
    }
  }
  /**
   * Who is where at a new hour. `first`: the building has just been opened, everybody is at their place. `calm`: less
   * motion asked for, everybody at their place at once.
   */
  seat(here: readonly Here[], t: number, first = false, calm = false) {
    const now = new Set(here.map((h) => h.id));
    // (Less motion asked for no longer puts anybody at once: indoors is as the street, they walk, on the
    // World's slower clock. `calm` is kept for callers and changes nothing.)
    void calm;
    const at = !first && Walkers.walk;
    let comers = 0;
    for (const h of here) {
      const w = this.all.get(h.id);
      if (!w) {
        // Somebody new: at their place when nobody sees it, else in by the door or out of a stair, one after the other.
        this.all.set(h.id, !at || !this.seen(h.floor) ? this.there(h) : this.coming(h, t, comers++));
        continue;
      }
      // Listed again while leaving, or given a new place: the same body, on from where they are.
      const moved = w.leaving || w.to.floor !== h.floor || w.to.spot.x !== h.spot.x || w.to.spot.z !== h.spot.z;
      if (moved) w.errand = null;
      w.to = h;
      w.leaving = false;
      if (!at || (w.state === "out" && !this.seen(h.floor))) {
        this.put(w);
        continue;
      }
      if (w.state === "out") continue;
      if (w.floor === h.floor && w.state === "there" && w.x === h.spot.x && w.z === h.spot.z) {
        w.face = h.spot.face;
        continue;
      }
      if (w.state === "there") this.wait(w, t + dice(t * 0.37 + this.all.size * 1.3 + w.seed) * SPREAD);
      // On the way somewhere else: the way is looked for again from where they stand (the old way ended in a
      // jump to the new place).
      // (Asked again for the same place, as the page may ask twice in a moment, they walk on.)
      else if (w.state === "walk" && moved) this.wait(w, t);
    }
    for (const w of [...this.all.values()]) {
      if (now.has(w.id) || w.leaving) continue;
      // Gone from the hour's list: out of the door or into a stair, unless nobody sees them; not come in yet: they don't.
      if (!at || !this.seen(w.floor) || w.state === "out") {
        this.all.delete(w.id);
        continue;
      }
      w.leaving = true;
      w.errand = null;
      if (w.state === "there") this.wait(w, t + dice(t * 0.53 + w.seed) * SPREAD);
      else if (w.state === "walk") this.wait(w, t);
    }
    if (first && this.todo && Walkers.walk) this.begin(t);
  }
  /** To set off (again) at `start`, from where they are. */
  private wait(w: Walker, start: number) {
    w.state = "wait";
    w.start = start;
    w.until = start + PATIENCE;
    w.path = null;
  }
  /** Moves everybody on by `dt` seconds, at time `t`. */
  step(t: number, dt: number) {
    let searches = SEARCHES;
    // Those inside a stair first: they must come out in time (none longer than 2.5 s a floor and 10 s).
    const order = [...this.all.values()].sort((a, b) => (a.state === "stair" ? 0 : 1) - (b.state === "stair" ? 0 : 1));
    for (const w of order) {
      if (w.state === "there") {
        // (What is left of the searches is for those who have to go somewhere.)
        if (!this.todo || searches <= 2 || t < w.idle || !this.seen(w.floor)) continue;
        const awake = this.awake(w.floor);
        if (Number.isNaN(w.idle)) {
          w.idle = t + this.pause(w, t, awake.length);
          continue;
        }
        searches--;
        if (!awake.includes(w) || !this.send(w, t, awake)) w.idle = t + 2 + 3 * dice(t * 0.77 + w.seed);
        continue;
      }
      if (w.state === "out") {
        // Their turn to come in: at the door or the stair's foot, where they were put, and on.
        if (t < w.start) continue;
        if (!this.seen(w.to.floor)) this.put(w);
        else this.wait(w, t);
        continue;
      }
      if (w.state === "stair") {
        if (t < w.until) continue;
        if (w.leaving) {
          this.all.delete(w.id);
          continue;
        }
        // Out of the stair on the floor they went to, and on to their place.
        w.floor = w.next;
        if (!this.seen(w.floor)) {
          this.put(w);
          continue;
        }
        const st = this.stairTo(w.floor, w.x, w.z);
        if (st) [w.x, w.z] = this.edge(w.floor, st);
        w.state = "wait";
        w.start = t;
        w.until = t + PATIENCE;
        continue;
      }
      if (w.state === "wait") {
        if (t < w.start) continue;
        // Nobody sees where they are or where they go: there at once.
        const target = w.leaving ? w.floor : w.to.floor;
        if (!this.seen(w.floor) && !this.seen(target)) {
          if (w.leaving) this.all.delete(w.id);
          else this.put(w);
          continue;
        }
        if (searches <= 0) continue;
        searches--;
        // (Past their patience a way is taken all the same, straight there: better a step through a chair's corner
        // than standing for good where one no longer belongs.)
        if (!this.plan(w, t > w.until)) {
          // No way now: they stay where they are, in sight, and try again; after a while they try no more and stand.
          // (Never gone or put on the spot while it is seen: they stand where they are till nobody looks.)
          if (t > w.until) {
            if (this.seen(w.floor)) w.start = t + 5;
            else if (w.leaving) this.all.delete(w.id);
            else this.put(w);
          } else w.start = t + 2;
        }
        continue;
      }
      // Walking.
      if (Walkers.yields && this.lets(w, dt)) continue;
      const p = w.path!;
      this.stride(w, PACE * dt);
      if (w.leg < p.length - 1) continue;
      w.path = null;
      // At the end of the way: if it no longer leads where they are asked to be now, on from here.
      const ends = w.floor === w.to.floor && w.x === w.to.spot.x && w.z === w.to.spot.z;
      if (w.then === "place" && !w.leaving && ends) this.put(w);
      else if (w.then === "errand" && w.errand) {
        // There: busy for a moment, then back to their place as from any other.
        w.face = w.errand.face;
        this.wait(w, t + BUSY[0] + (BUSY[1] - BUSY[0]) * dice(t * 0.91 + w.seed));
      }
      else if (w.then === "out" && w.leaving) this.all.delete(w.id);
      else if (w.then !== "stair") this.wait(w, t);
      else {
        w.state = "stair";
        w.until = t + STAIR_SECS * Math.max(1, Math.abs(w.next - w.floor));
      }
    }
  }
  /** So far on along the way they walk. */
  private stride(w: Walker, left: number) {
    const p = w.path!;
    while (left > 0 && w.leg < p.length - 1) {
      const b = p[w.leg + 1];
      const [dx, dz] = [b[0] - w.x, b[1] - w.z];
      const d = Math.hypot(dx, dz);
      if (d > 1e-6) w.face = Math.atan2(dx, dz);
      if (d <= left) {
        [w.x, w.z] = b;
        left -= d;
        w.gone += d;
        w.leg++;
      } else {
        w.x += (dx / d) * left;
        w.z += (dz / d) * left;
        w.gone += left;
        left = 0;
      }
    }
  }
  /** Those one could walk into on this floor. */
  private about(w: Walker) {
    return [...this.all.values()].filter((o) => o !== w && o.floor === w.floor && o.state !== "out" && o.state !== "stair");
  }
  /** The way across a floor: round whoever stands or sits there if there is one, else the plain one (at a full table two
   * chairs stand closer than anybody walks past; better past an elbow than never at one's place). */
  private past(w: Walker, a: P2, b: P2, force: boolean): P2[] | null {
    const plain = this.floors[w.floor].grid;
    const near = (o: Walker, p: P2) => Math.hypot(o.x - p[0], o.z - p[1]) < ROUND + 0.2;
    const stand = this.about(w).filter((o) => (o.state !== "walk" || o.held > 0) && !near(o, a) && !near(o, b));
    if (stand.length) {
      const g = plain.copy();
      const n = Math.ceil(ROUND / STEP);
      for (const o of stand) {
        const [ci, cj] = [Math.floor((o.x - g.x0) / STEP), Math.floor((o.z - g.z0) / STEP)];
        for (let q = Math.max(0, cj - n); q <= Math.min(g.nz - 1, cj + n); q++)
          for (let k = Math.max(0, ci - n); k <= Math.min(g.nx - 1, ci + n); k++) {
            const [x, z] = g.at(k, q);
            if (Math.hypot(o.x - x, o.z - z) < ROUND) g.ok[q * g.nx + k] = 0;
          }
      }
      const p = wayOn(g, a, b);
      if (p) return p;
    }
    return wayOn(plain, a, b) ?? (force ? [] : null);
  }
  /** Where they are a little further on along their way. */
  private ahead(w: Walker, far: number): P2 {
    let [x, z] = [w.x, w.z];
    for (let k = w.leg + 1; k < w.path!.length && far > 0; k++) {
      const [bx, bz] = w.path![k];
      const d = Math.hypot(bx - x, bz - z);
      if (d > far) return [x + ((bx - x) / d) * far, z + ((bz - z) / d) * far];
      [x, z] = [bx, bz];
      far -= d;
    }
    return [x, z];
  }
  /**
   * Somebody in the way: one of two walkers lets the other by, and round one who stands there another way is looked for.
   * True: they stand still in this picture. Never for long: at a door or a full table one squeezes past.
   */
  private lets(w: Walker, dt: number): boolean {
    const q = this.ahead(w, 0.4);
    const o = this.about(w).find((v) => {
      const d = Math.hypot(v.x - q[0], v.z - q[1]);
      return d < 0.5 && d < Math.hypot(v.x - w.x, v.z - w.z) && (v.state !== "walk" || v.id < w.id || v.held > 0);
    });
    if (!o) {
      w.held = 0;
      return false;
    }
    if (w.held === 0 || w.held > 0.6) {
      const end = w.path![w.path!.length - 1];
      const p = w.tries < 3 ? this.past(w, [w.x, w.z], end, false) : null;
      w.tries++;
      if (p) {
        w.path = [[w.x, w.z], ...p, end];
        w.leg = 0;
      }
      if (w.held > 0.6) w.held = 0.01;
    }
    w.held += dt;
    w.waited += dt;
    return w.waited < 2.5;
  }
  /** Where to walk now: to the place, to a stair (another floor, or leaving upstairs), or to the door. */
  private plan(w: Walker, force = false): boolean {
    const f = this.floors[w.floor];
    const from: P2 = [w.x, w.z];
    const way = (a: P2, b: P2) => this.past(w, a, b, force);
    if (!w.leaving && w.to.floor === w.floor) {
      if (w.errand) return this.go(w, w.errand.route.slice(0, -1).reverse(), "place", w.floor);
      const p = way(from, [w.to.spot.x, w.to.spot.z]);
      if (!p) return false;
      return this.go(w, [...p, [w.to.spot.x, w.to.spot.z]], "place", w.floor);
    }
    // Leaving the ground floor: by the door, if there is one; else, and from every other floor, by a stair (down if one
    // can, for the way out is down).
    if (w.leaving && w.floor === 0 && this.doors.length) {
      const door = [...this.doors].sort((a, b) => Math.hypot(a[0] - w.x, a[1] - w.z) - Math.hypot(b[0] - w.x, b[1] - w.z))[0];
      const p = way(from, door);
      if (!p) return false;
      return this.go(w, [...p, door], "out", 0);
    }
    const to = w.leaving ? (f.down.length ? w.floor - 1 : w.floor + 1) : w.to.floor;
    const mids = to > w.floor ? f.up : f.down;
    for (const mid of [...mids].sort((a, b) => Math.hypot(a[0] - w.x, a[1] - w.z) - Math.hypot(b[0] - w.x, b[1] - w.z))) {
      // To the free floor at its edge, then in (a stair stands by a wall: its middle is often further than a step from
      // any free floor, and no way to it was found: they waited for good).
      const door = this.edge(w.floor, mid);
      const p = way(from, door);
      if (p) return this.go(w, [...p, door, mid], "stair", w.leaving ? to : w.to.floor);
    }
    return false;
  }
  private go(w: Walker, path: P2[], then: Walker["then"], next: number) {
    w.path = [[w.x, w.z], ...path];
    w.leg = 0;
    w.then = then;
    w.next = next;
    w.held = w.tries = w.waited = 0;
    w.state = "walk";
    return true;
  }
  /** At the place the hour gives them. */
  private put(w: Walker) {
    [w.floor, w.x, w.z, w.face] = [w.to.floor, w.to.spot.x, w.to.spot.z, w.to.spot.face];
    w.state = "there";
    w.was = w.to;
    w.path = w.errand = null;
    w.idle = NaN;
  }
  private there(h: Here): Walker {
    const w = this.blank(h);
    this.put(w);
    return w;
  }
  /** Somebody who comes in: out of sight at the door of the ground floor or below a stair, the `n`th to come in. */
  private coming(h: Here, t: number, n: number): Walker {
    const w = this.blank(h);
    const f = this.floors[h.floor];
    const mid = f.down[0] ?? f.up[0];
    const at = h.floor === 0 && this.doors.length ? this.doors[n % this.doors.length] : mid ? this.edge(h.floor, mid) : null;
    if (!at) {
      this.put(w);
      return w;
    }
    [w.floor, w.x, w.z] = [h.floor, at[0], at[1]];
    // Out of sight till their turn (they stood at the door up to 12 s, all on one point): one after the other,
    // and behind those of an hour before still waiting at the same door (two on one point 3.6 s).
    const key = `${h.floor} ${at[0]} ${at[1]}`;
    w.state = "out";
    w.start = Math.max(t + 0.4 + dice(t * 0.71 + w.seed) * 0.6, this.queue.get(key) ?? -Infinity);
    this.queue.set(key, w.start + COME);
    w.until = w.start;
    return w;
  }
  /**
   * Where one steps out of a stair: free floor at its edge, nearest round it (in the stair's middle no way was ever
   * found, and a newcomer stood there for good).
   */
  private edge(floor: number, mid: P2): P2 {
    const g = this.floors[floor].grid;
    for (const r of [1.2, 1.5, 1.8, 2.2, 2.6, 3, 3.5])
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const p: P2 = [mid[0] + Math.sin(a) * r, mid[1] + Math.cos(a) * r];
        if (g.free(p[0], p[1])) return p;
      }
    return mid;
  }
  /** The stair one comes out of on a floor, nearest to where one was. */
  private stairTo(floor: number, x: number, z: number): P2 | null {
    const f = this.floors[floor];
    return [...f.up, ...f.down].sort((a, b) => Math.hypot(a[0] - x, a[1] - z) - Math.hypot(b[0] - x, b[1] - z))[0] ?? null;
  }
  private blank(h: Here): Walker {
    return { id: h.id, look: h.look, seed: h.look.tone ?? 0, floor: h.floor, x: h.spot.x, z: h.spot.z, face: h.spot.face, state: "there", gone: 0, to: h, was: h, leaving: false, start: 0, until: 0, path: null, leg: 0, next: h.floor, then: "place", errand: null, idle: NaN, held: 0, tries: 0, waited: 0 };
  }
}
