/**
 * The life lane's one function: everybody and everything that moves outdoors, drawn into the city's scene and moved
 * by the hour. `world.ts` calls `life(scene, world)` once and `move(dt, hour, eye)` every picture.
 *
 * Positions are worked out from the hour alone (`day.ts`, `beasts.ts`, `machines.ts`); only gestures use the seconds
 * that pass. The crowd afar is brought up to date a third at a time; who is near is drawn whole every picture.
 */
import * as THREE from "three";
import type { Lane, LaneHandle, World } from "../world";
import { U } from "../skin";
import { PEOPLE, type Person, nameOfPerson } from "./folk";
import { planned, planOf, quietUntil, whereAt, type Now } from "./day";
import { bakeLifts, groundBuilder, stepLifts } from "./ground";
import { lineAt, setRough, wayLength } from "./paths";
import { figure } from "./figure";
import { Glows, lifeSkin, Parts, Pegs, WARM } from "./draw";
import { Beasts } from "./beasts";
import { Machines } from "./machines";
import { Small } from "./small";
import { marketOpen, Scenes } from "./scenes";
import { EMBER, farColour, rgbOf } from "./colour";
import { type Bearer, type Carried, CarriedLight, carriedBy, LampLight } from "./lamplight";
import { hasMarketLamps, marketSteps, MOONMARKET } from "./market";
import { geometryOf, Grow, type Lamps } from "../mesh";
import type { Leaves } from "../leaves";

/** Whole figures within this, at most so many; outlines out to the second. */
export const NEAR = 55;
export const MOST_NEAR = 240;
export const FAR = 520;

export interface Near {
  id: number;
  name: string;
  why: string;
  high: number;
  at(): [number, number, number] | null;
}
export interface LifeHandle extends LaneHandle {
  /** every light of its own outdoors at this hour, for the light check */
  lights(hour: number): { p: [number, number, number]; by: string; means: "glim" | "water" | "company" | "path" | "alone"; col: [number, number, number] }[];
  /** the moving things that carry people, for rides */
  readonly machines: Machines;
  readonly beasts: Beasts;
  /** how long the last picture took, ms */
  readonly took: number;
  /** whether the lane is all there (it is made in steps between pictures) */
  readonly ready: boolean;
  /** somebody outdoors on a line, by name and with what they do now, and how far off */
  person(o: THREE.Vector3, d: THREE.Vector3, far: number): { words: string; name: string; why: string; far: number } | null;
  /** whoever has a name and is outdoors so near: where they stand (null: not out any more), and what they are out for */
  near(o: THREE.Vector3, far: number): Near[];
  /** the longest step of its making, how many there were, and ms from the first to the last */
  readonly making: { longest: number; steps: number; first: number; done: number; what: string; parts: Record<string, number> };
}

export class Life {
  readonly group = new THREE.Group();
  readonly glows = new Glows();
  readonly parts: Parts;
  readonly pegs: Pegs;
  readonly beasts: Beasts;
  readonly machines: Machines;
  readonly scenes = new Scenes();
  /** worms under the bridges, footprints in the moss, snails on the walls */
  readonly small = new Small();
  private t = 0;
  private x: Float32Array;
  private y: Float32Array;
  private z: Float32Array;
  private f: Float32Array;
  /** 0 indoors or not yet known, 1 out */
  private out: Uint8Array;
  /** humming, for the emberwings that gather over singers */
  private hum: Uint8Array;
  private col: Int32Array;
  private since: Float64Array;
  private until: Float64Array;
  private round = 0;
  private lastHour = -1;
  private toPlan = 0;
  private order: number[] = [];
  private now: Now = {} as Now;
  took = 0;
  buildMs = 0;
  planMs = 0;
  /** how many of the ground's samples the drawing lifts, and how long sampling took */
  ground = { samples: 0, lifted: 0, ms: 0 };
  private lamps: { at: (x: number, y: number, z: number, nx: number, ny: number, nz: number, out: Uint8Array, o: number) => void } | null = null;
  constructor(scene: THREE.Scene, world?: World) {
    const mat = lifeSkin();
    this.parts = new Parts(mat, this.glows);
    this.pegs = new Pegs(mat);
    this.beasts = new Beasts(mat);
    this.machines = new Machines(mat);
    this.group.add(this.parts.group, this.pegs.group, this.glows.points, this.beasts.group, this.machines.group, this.small.group, this.marketGroup);
    this.group.name = "life";
    const mm = GREAT_CAPS.find((c) => c.id === "moonmarket");
    if (mm) WARM.at.value[0].set(mm.x, mm.y, mm.z, mm.r);
    scene.add(this.group);
    const n = PEOPLE.length;
    [this.x, this.y, this.z, this.f] = [new Float32Array(n), new Float32Array(n), new Float32Array(n), new Float32Array(n)];
    this.out = new Uint8Array(n);
    this.hum = new Uint8Array(n);
    this.col = Int32Array.from(PEOPLE.map((p) => farColour(p)));
    this.since = new Float64Array(n).fill(Infinity);
    this.until = new Float64Array(n).fill(-Infinity);
    this.order = PEOPLE.map((p) => p.id);
    // In a page the lane is made in steps between its pictures (`move` takes them, a few tens of milliseconds at a
    // time), so that the city answers while its life comes in; without a page, all at once.
    this.making = this.make(world);
    if (!world) this.finish();
  }
  /** what is still to be made, in steps; null once everything is there */
  private making: Generator<void> | null;
  /** ms of steps each picture may take while the lane is being made */
  static STEP_MS = 35;
  /** whether everything is there: creatures, machines, ground, everybody's day */
  get ready() {
    return this.making === null;
  }
  /** the longest single step, ms, and when everything was there (ms after the first) */
  readonly makingStats = { longest: 0, steps: 0, first: 0, done: 0, what: "", parts: {} as Record<string, number> };
  /** which part of the making the next steps belong to */
  private part = "";
  /** Takes every step that is left now. */
  finish() {
    while (this.making && !this.making.next().done);
    this.making = null;
  }
  private *make(world?: World): Generator<void> {
    const b0 = performance.now();
    this.part = "beasts";
    yield* this.beasts.steps();
    yield;
    this.part = "machines";
    yield* this.machines.steps();
    yield;
    this.part = "small";
    yield* this.small.make();
    yield;
    this.buildMs = Math.round(performance.now() - b0);
    if (world) {
      this.lamps = world.lamps;
      // the Moonmarket's stalls and lamps, when the city has not grown them itself
      this.part = "market";
      yield* this.growMarket(world);
      this.part = "lamps";
      this.light = new LampLight(world.lamps.all);
      yield;
      // feet on the ground as drawn: the world's own triangles near the roads, kept before anybody is placed
      const g0 = performance.now();
      this.part = "ground";
      const W = world as unknown as { solid: THREE.Mesh[]; fine: THREE.Group };
      const meshes = [...(W.solid ?? []), ...((W.fine?.children ?? []) as THREE.Mesh[]), ...this.marketMeshes];
      const sources = meshes.map((m) => {
        const geo = (m.userData.near as THREE.BufferGeometry) ?? m.geometry;
        return { pos: geo.getAttribute("position").array, idx: geo.index?.array, count: geo.index?.count, tint: geo.getAttribute("tint")?.array };
      });
      yield;
      const ground = groundBuilder(sources);
      yield;
      while (!ground.step(25)) yield;
      bakeLifts(lineAt, wayLength);
      this.ground = { samples: ground.entries, lifted: 0, ms: Math.round(performance.now() - g0) };
    }
    // everybody's day, once, those living nearest the eye first: a person not yet planned is not in the picture
    const p0 = performance.now();
    this.part = "plans";
    if (this.eyeAt) {
      const e = this.eyeAt;
      const hp = (p: Person) => this.homeAt(p);
      this.order.sort((a, b) => hp(PEOPLE[a]).distanceToSquared(e) - hp(PEOPLE[b]).distanceToSquared(e));
    }
    let t = performance.now();
    // in a page, the thousand living nearest the eye before the crowd is shown; the others in small steps after it
    // (plan(), each picture), as far off as they live
    const first = world ? Math.min(PEOPLE.length, 1000) : PEOPLE.length;
    for (let i = 0; i < first; i++) {
      planOf(PEOPLE[this.order[i]]);
      if (performance.now() - t > 20) {
        yield;
        t = performance.now();
      }
    }
    this.toPlan = first;
    this.planMs = Math.round(performance.now() - p0);
    // and where each is now, before the first whole picture
    if (world) {
      this.part = "placing";
      t = performance.now();
      for (let i = 0; i < PEOPLE.length; i++) {
        this.place(PEOPLE[i], this.hourAt, true);
        if (performance.now() - t > 20) {
          yield;
          t = performance.now();
        }
      }
      this.lastHour = this.hourAt;
      this.placedAt = this.hourAt;
    }
  }
  /** the eye and hour of the latest picture, for the order of the plans and the first placing */
  private eyeAt: THREE.Vector3 | null = null;
  private hourAt = 12;
  private placedAt = NaN;
  /** Plans everybody at once: for tests and for pages that may wait. */
  planAll() {
    for (const p of PEOPLE) planOf(p);
    this.toPlan = PEOPLE.length;
  }
  private plan(eye: THREE.Vector3, budget: number) {
    if (this.toPlan >= PEOPLE.length) return;
    this.toPlan = this.toPlan || 0;
    if (this.toPlan === 0 && !this.eyeAt) {
      // those whose homes are near the eye first
      const hp = (p: Person) => this.homeAt(p);
      this.order.sort((a, b) => hp(PEOPLE[a]).distanceToSquared(eye) - hp(PEOPLE[b]).distanceToSquared(eye));
    }
    const t0 = performance.now();
    while (this.toPlan < PEOPLE.length && performance.now() - t0 < budget) planOf(PEOPLE[this.order[this.toPlan++]]);
  }
  private homeAt(p: Person) {
    return new THREE.Vector3(...(p.home >= 0 ? homeP(p) : ([0, 200, 0] as [number, number, number])));
  }
  private place(p: Person, hour: number, force = false) {
    if (!planned(p.id)) return (this.out[p.id] = 0), null;
    // nothing about it changes before then: what it was is what it is
    const i = p.id;
    if (!force && hour >= this.since[i] && hour < this.until[i]) return null;
    this.since[i] = hour;
    this.until[i] = quietUntil(p, hour);
    const w = whereAt(p, hour, this.now);
    if (!w) return (this.out[p.id] = 0), null;
    this.out[p.id] = 1;
    this.x[p.id] = w.p[0];
    this.y[p.id] = w.p[1];
    this.z[p.id] = w.p[2];
    this.f[p.id] = w.face;
    this.hum[p.id] = w.act === "hum" ? 1 : 0;
    return w;
  }
  /** Who is on a line (of length 1), nearest first, within `far`: for a click on somebody in the street. */
  person(o: THREE.Vector3, d: THREE.Vector3, far: number) {
    let [best, at] = [-1, Math.min(far, 160)];
    for (let i = 0; i < PEOPLE.length; i++) {
      if (!this.out[i]) continue;
      const half = 0.5 * PEOPLE[i].size;
      const [x, y, z] = [this.x[i] - o.x, this.y[i] + half - o.y, this.z[i] - o.z];
      const t = x * d.x + y * d.y + z * d.z;
      if (t <= 0 || t >= at) continue;
      // as wide as somebody stands, and a few pixels for who is small from here
      const [ax, ay, az] = [x - d.x * t, y - d.y * t, z - d.z * t];
      if (Math.hypot(ax, az) > half * 0.7 + t * 0.004 || Math.abs(ay) > half * 1.1 + t * 0.004) continue;
      [best, at] = [i, t];
    }
    if (best < 0) return null;
    const { name, why } = this.who(best);
    return { words: `${name}${why ? `. ${why}` : ""}`, name, why, far: at };
  }
  private who(i: number) {
    const called = nameOfPerson(PEOPLE[i]);
    return { name: `${called[0].toUpperCase()}${called.slice(1)}`, why: whereAt(PEOPLE[i], this.lastHour)?.leg.why ?? "" };
  }
  near(o: THREE.Vector3, far: number): Near[] {
    const near: Near[] = [];
    for (let i = 0; i < PEOPLE.length; i++) {
      if (!this.out[i] || !PEOPLE[i].card || Math.hypot(this.x[i] - o.x, this.y[i] - o.y, this.z[i] - o.z) > far) continue;
      near.push({ id: i, ...this.who(i), high: PEOPLE[i].size, at: () => (this.out[i] ? [this.x[i], this.y[i], this.z[i]] : null) });
    }
    return near;
  }
  move(dt: number, hour: number, eye: THREE.Vector3, height = 900) {
    const t0 = performance.now();
    if (this.making) {
      this.eyeAt = this.eyeAt ?? eye.clone();
      this.hourAt = hour;
      const m = this.makingStats;
      if (!m.first) m.first = t0;
      // at least one step each picture; more while the budget lasts and the longest step so far would still fit
      for (let n = 0; this.making && (n === 0 || (performance.now() - t0 < Life.STEP_MS && performance.now() - t0 + m.longest < 190)); n++) {
        const s0 = performance.now();
        if (this.making.next().done) this.making = null;
        const took = performance.now() - s0;
        if (took > m.longest) (m.longest = took), (m.what = this.part);
        m.parts[this.part] = Math.round((m.parts[this.part] ?? 0) + took);
        m.steps++;
      }
      if (this.making) {
        this.took = performance.now() - t0;
        return;
      }
      m.done = performance.now() - m.first;
    }
    this.t += dt;
    const t = this.t;
    this.rush = U.rain.value > 2.4 ? RUSH : 1;
    this.slideT += dt * this.rush;
    // the lift tables of the ways asked for since, a little each picture
    stepLifts(0.7);
    const night = U.night.value;
    this.plan(eye, 8);
    const lap = this.lap(t0);
    // a twelfth of the crowd each picture: afar, a person moves less than a pixel in that time
    const n = PEOPLE.length;
    const from = Math.floor((this.round % 12) * (n / 12));
    const to = Math.floor(((this.round % 12) + 1) * (n / 12));
    this.round++;
    // the clock may be turned back: then everybody is asked again
    // the clock turned back, or on by more than a few minutes at once (a page that sets the hour, a live city's next
    // hour): everybody is placed again together, never a twelfth at a time (audit #40)
    const jump = Math.abs(hour - this.lastHour) > 0.05 && hour !== this.placedAt;
    this.lastHour = hour;
    if (jump) {
      // a new hour, or the first picture: everybody at once, or a picture taken now would miss most of them
      this.until.fill(-Infinity);
      for (let i = 0; i < n; i++) this.place(PEOPLE[i], hour);
    } else {
      setRough(true);
      for (let i = from; i < to; i++) this.place(PEOPLE[i], hour);
      setRough(false);
    }
    // who is near, nearest first
    const near: { id: number; d: number }[] = [];
    const [ex, ey, ez] = [eye.x, eye.y, eye.z];
    for (let i = 0; i < n; i++) {
      if (!this.out[i]) continue;
      const d = Math.hypot(this.x[i] - ex, this.y[i] - ey, this.z[i] - ez);
      if (d < NEAR + 6) near.push({ id: i, d });
    }
    near.sort((a, b) => a.d - b.d);
    // what the people near the eye carry after dusk lights them and those beside them
    this.carrying = night > 0.35;
    if (this.carrying) {
      const bearers = this.bearers;
      bearers.length = 0;
      for (const { id } of near.slice(0, MOST_NEAR + 60)) {
        const p = PEOPLE[id];
        bearers.push({ x: this.x[id], y: this.y[id], z: this.z[id], size: p.size, face: this.f[id], hands: HAND_RGB[id % 3], embers: this.hum[id] ? EMBER_RGB[id % 3] : undefined, wick: !!p.lost });
      }
      this.carried.set(carriedBy(bearers, this.carriedList));
    }
    lap("crowd");
    const whole = new Set<number>();
    this.parts.begin();
    this.pegs.begin();
    this.glows.n = 0;
    for (const { id } of near.slice(0, MOST_NEAR)) {
      const w = this.place(PEOPLE[id], hour, true);
      if (!w) continue;
      const d = Math.hypot(w.p[0] - ex, w.p[1] - ey, w.p[2] - ez);
      if (d > NEAR) continue;
      whole.add(id);
      if (night > 0.05) this.small.pass(w.p[0], w.p[1], w.p[2], t);
      this.parts.light = this.withCarried(this.litOf(id, w.p, night, t), w.p, night, PEOPLE[id].size);
      this.parts.dir = this.litDir;
      // who goes round (down the Spill's slides) is where it is by now
      const going = w.act === "play" && w.leg.stand?.round?.(this.slideT);
      figure(this.parts, PEOPLE[id], (going ? { ...w, ...going } : w) as never, t, night);
      if (w.act === "hum") this.embers(w.p, id, t, 7);
      if (night > 0.05 && w.moving) this.small.tread(id, w.p[0], w.p[1], w.p[2], w.face, PEOPLE[id].size, t);
    }
    lap("near");
    // what the eye looks toward (the page sets U.focus to it): those well behind it are not drawn
    const fx = U.focus.value.x - ex;
    const fy = U.focus.value.y - ey;
    const fz = U.focus.value.z - ez;
    const fl = Math.hypot(fx, fy, fz) || 1;
    for (let i = 0; i < n; i++) {
      if (!this.out[i] || whole.has(i)) continue;
      const dx = this.x[i] - ex;
      const dy = this.y[i] - ey;
      const dz = this.z[i] - ez;
      const d = Math.hypot(dx, dy, dz);
      if ((dx * fx + dy * fy + dz * fz) / fl < -0.25 * d) continue;
      if (night > 0.05 && d < 170 && (i + this.round) % 4 === 0) this.small.pass(this.x[i], this.y[i], this.z[i], t);
      const p = PEOPLE[i];
      // After dusk the glim on their hands shows from anywhere: the roads carry streams of slow lights.
      // (never smaller than about two and a half pixels, so that a far road still shows who walks it)
      if (night > 0.35) this.glows.put3(this.x[i], this.y[i] + 0.45 * p.size, this.z[i], GLIM_HANDS[i % 3], Math.max(0.16, (2.6 * d) / height), night * 1.3);
      if (d > FAR) continue;
      // near enough to see a lamp's light on them: lit like those drawn whole
      if (night > 0.2 && d < 140) {
        const lit = this.litOf(i, [this.x[i], this.y[i], this.z[i]], night, t);
        this.pegs.put(p.kin, this.x[i], this.y[i], this.z[i], this.f[i], p.size, this.col[i], lit, this.litDir);
      } else this.pegs.put(p.kin, this.x[i], this.y[i], this.z[i], this.f[i], p.size, this.col[i]);
      if (this.hum[i] && d < 120) this.embers3(this.x[i], this.y[i], this.z[i], i, t, 2);
    }
    this.parts.light = [0, 0, 0];
    this.parts.dir = [0, 0, 0];
    // the Long Laugh's sliders, by day
    this.sliding = 0;
    const lets = (started: number) => this.machines.laughLets(started, hour);
    for (const s of SLIDERS) {
      // the great rain makes the slides three times as fast; who is on the way keeps the pace they set off with
      const w = sliderAt(s, hour, lets, this.pace.get(s.who.id) ?? this.rush);
      if (!w) {
        // (kept until the slow ride would be over too, or who is down already would be on the slide again after the rain)
        if (this.pace.has(s.who.id) && !sliderAt(s, hour, lets)) this.pace.delete(s.who.id);
        continue;
      }
      if (!this.pace.has(s.who.id)) this.pace.set(s.who.id, this.rush);
      this.sliding++;
      const d = Math.hypot(w.p[0] - ex, w.p[1] - ey, w.p[2] - ez);
      if (d < NEAR) {
        this.parts.light = this.lit(w.p, night);
        this.parts.dir = this.litDir;
        figure(this.parts, s.who, { p: w.p, face: w.face, act: "slide", load: "none", walked: 0, moving: false, drop: 0.02 }, t, night);
      } else if (d < FAR) this.pegs.put(s.who.kin, w.p[0], w.p[1], w.p[2], w.face, s.who.size * 0.7, farColour(s.who));
    }
    lap("pegs");
    // creatures, machines and whoever rides them have the light of the lamps they are near, as people have
    this.parts.lampsFor(night < 0.2 ? null : (p) => {
      this.parts.light = this.lit(p, night);
      this.parts.dir = this.litDir;
    });
    this.beasts.draw(this.parts, this.glows, hour, t, eye, night);
    lap("beasts");
    this.machines.draw(this.parts, this.glows, hour, t, eye, night);
    lap("machines");
    this.small.draw(this.parts, this.glows, t, eye, night);
    lap("small");
    this.scenes.draw(this.parts, this.glows, hour, t, [ex, ey, ez], night);
    this.parts.lampsFor(null);
    // the market's own lamps light it now; the old warm zone over all of it stays dark
    WARM.k.value[0] = this.light ? 0 : marketOpen(hour) ? night : 0;
    // its small goods are seen only from near
    if (this.marketFine.length && MOONMARKET) {
      const near = Math.hypot(ex - MOONMARKET.x, ey - MOONMARKET.y, ez - MOONMARKET.z) < MOONMARKET.r + 70;
      for (const m of this.marketFine) m.visible = near;
    }
    this.parts.end();
    this.pegs.end();
    this.glows.end(height);
    lap("upload");
    this.took = performance.now() - t0;
  }
  /** ms of the last picture, by part */
  readonly parts_ms: Record<string, number> = {};
  private lap(t0: number) {
    let last = t0;
    return (k: string) => {
      const n = performance.now();
      this.parts_ms[k] = Math.round((n - last) * 100) / 100;
      last = n;
    };
  }
  private sliding = 0;
  /** how much faster the slides are now, and the pace of each who is on the Long Laugh */
  private rush = 1;
  private pace = new Map<number, number>();
  /** seconds for the little slides (the Spill's, Tumble's), which run faster in the great rain */
  private slideT = 0;
  private carrying = false;
  private bearers: Bearer[] = [];
  private carriedList: Carried[] = [];
  readonly carried = new CarriedLight();
  private carryOut = new Float32Array(7);
  private both: [number, number, number] = [0, 0, 0];
  /** The lamps' light on someone and what they and those beside them carry, together, and where it comes from. */
  private withCarried(lamp: readonly number[], p: readonly number[], night: number, size: number): [number, number, number] {
    if (!this.carrying) return lamp as [number, number, number];
    const o = this.carried.at(p[0], p[1] + 0.6 * size, p[2], this.carryOut);
    const k = Math.min(1, night) * 1.25;
    const [cr, cg, cb] = [o[0] * k, o[1] * k, o[2] * k];
    const lw = lamp[0] + lamp[1] + lamp[2];
    const cw = cr + cg + cb;
    if (cw > 0) {
      const d = this.litDir;
      this.litDir = [(d[0] * lw + o[3] * cw) / (lw + cw), (d[1] * lw + o[4] * cw) / (lw + cw), (d[2] * lw + o[5] * cw) / (lw + cw)];
    }
    const b = this.both;
    b[0] = lamp[0] + cr;
    b[1] = lamp[1] + cg;
    b[2] = lamp[2] + cb;
    return b;
  }
  private light: LampLight | null = null;
  private lampOut7 = new Float32Array(7);
  /** where the light given by the last `lit` comes from */
  litDir: [number, number, number] = [0, 0, 0];
  readonly marketGroup = new THREE.Group();
  private marketMeshes: THREE.Mesh[] = [];
  private marketFine: THREE.Mesh[] = [];
  /**
   * The Moonmarket's stalls and lamps (market.ts), grown here when the city has not grown them: its meshes in the
   * city's own skin, its lamps in the city's lamps, and the light of what the city drew there before asked again.
   */
  private *growMarket(world: World): Generator<void> {
    const lamps = world.lamps as Lamps;
    if (!MOONMARKET || hasMarketLamps(lamps)) return void (this.marketSays = "the city grew the market");
    const W = world as unknown as { solid?: THREE.Mesh[] };
    const like = W.solid?.find((m) => m.geometry.getAttribute("glow"));
    if (!like) return void (this.marketSays = "no skin of the city's to grow the market in");
    const [g, fine] = [new Grow(), new Grow(62)];
    const noLeaves = { put: () => {} } as unknown as Leaves;
    yield* marketSteps(g, fine, noLeaves, lamps);
    for (const [from, small] of [[g, false], [fine, true]] as const)
      for (const c of from.chunks.values()) {
        yield;
        const m = new THREE.Mesh(geometryOf(c, lamps), like.material);
        m.customDepthMaterial = like.customDepthMaterial;
        m.receiveShadow = true;
        m.castShadow = !small;
        m.userData.near = m.geometry;
        this.marketGroup.add(m);
        this.marketMeshes.push(m);
        if (small) this.marketFine.push(m);
      }
    // what the city drew on and round the cap was lit before these lamps were there: its light again near them
    const c = MOONMARKET;
    const reach = c.r + 6;
    const done = new Set<THREE.BufferAttribute>();
    const all: THREE.Object3D[] = [];
    world.scene.traverse((o) => void all.push(o));
    for (const [n, o] of all.entries()) {
      if (n % 64 === 63) yield;
      const m = o as THREE.Mesh;
      if (!m.isMesh || o.parent === this.marketGroup) continue;
      const geo = (m.userData.near as THREE.BufferGeometry) ?? m.geometry;
      const glow = geo?.getAttribute?.("glow") as THREE.BufferAttribute | undefined;
      const pos = geo?.getAttribute?.("position") as THREE.BufferAttribute | undefined;
      const nor = geo?.getAttribute?.("normal") as THREE.BufferAttribute | undefined;
      if (!glow || !pos || !nor || done.has(glow) || m.scale.y < 0) continue;
      const s = geo.boundingSphere;
      if (s && Math.hypot(s.center.x - c.x, s.center.z - c.z) - s.radius > reach) continue;
      done.add(glow);
      const P = pos.array as ArrayLike<number>;
      const N = nor.array as ArrayLike<number>;
      const G = glow.array as Uint8Array;
      let any = false;
      for (let i = 0; i < pos.count; i++) {
        const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
        if (Math.hypot(x - c.x, z - c.z) > reach || y < c.y - 3 || y > c.y + c.dome + 8) continue;
        lamps.at(x, y, z, N[i * 4] / 127, N[i * 4 + 1] / 127, N[i * 4 + 2] / 127, G, i * 4);
        any = true;
      }
      if (any) glow.needsUpdate = true;
    }
    this.marketSays = `grown here: ${this.marketMeshes.length} meshes, ${done.size} of the city's relit`;
  }
  marketSays = "";
  private litRgb = new Float32Array(0);
  private litDirs = new Float32Array(0);
  private litT = new Float64Array(0);
  private litOut: [number, number, number] = [0, 0, 0];
  /** The lamp light on a person, asked again at most every quarter second: it changes only as slowly as they walk. */
  private litOf(id: number, p: readonly number[], night: number, t: number): [number, number, number] {
    if (this.litT.length <= id) {
      this.litT = new Float64Array(PEOPLE.length).fill(-Infinity);
      this.litRgb = new Float32Array(PEOPLE.length * 3);
      this.litDirs = new Float32Array(PEOPLE.length * 3);
    }
    if (t - this.litT[id] > 0.25 || t < this.litT[id]) {
      const c = this.lit(p, night);
      this.litRgb.set(c, id * 3);
      this.litDirs.set(this.litDir, id * 3);
      this.litT[id] = t;
    }
    const o = this.litOut;
    o[0] = this.litRgb[id * 3];
    o[1] = this.litRgb[id * 3 + 1];
    o[2] = this.litRgb[id * 3 + 2];
    this.litDir = [this.litDirs[id * 3], this.litDirs[id * 3 + 1], this.litDirs[id * 3 + 2]];
    return o;
  }
  private lampOut = new Uint8Array(4);
  private none: [number, number, number] = [0, 0, 0];
  /** What the city's lamps (world.lamps) let fall on a person here, once the Kindling has reached them. */
  private lit(p: readonly number[], night: number): [number, number, number] {
    this.litDir = [0, 0, 0];
    if (night < 0.2) return this.none;
    if (this.light) {
      const o = this.light.at(p[0], p[1] + 0.6, p[2], this.lampOut7);
      if (U.kindle.value < o[6] || o[0] + o[1] + o[2] === 0) return this.none;
      // a little stronger than the city's skin takes it: a body is small, and lit from one side
      const k = night * 0.9 * U.glowing.value * 1.15;
      this.litDir = [o[3], o[4], o[5]];
      return [o[0] * k, o[1] * k, o[2] * k];
    }
    if (!this.lamps) return this.none;
    const o = this.lampOut;
    this.lamps.at(p[0], p[1] + 0.6, p[2], 0, 1, 0, o, 0);
    const when = o[3] / 255;
    if (U.kindle.value < when) return this.none;
    const k = night * 0.9 * U.glowing.value;
    return [(o[0] / 255) * k * 0.8, (o[1] / 255) * k * 0.8, (o[2] / 255) * k * 0.8];
  }
  /** Emberwings, moths as small as petals, gather over anyone who is singing. */
  private embers(p: readonly number[], i: number, t: number, n: number) {
    this.embers3(p[0], p[1], p[2], i, t, n);
  }
  private embers3(x: number, y: number, z: number, i: number, t: number, n: number) {
    const p = [x, y, z];
    for (let k = 0; k < n; k++) {
      const a = t * (0.9 + (k % 3) * 0.3) + k * 2.4 + i;
      this.glows.put3(p[0] + Math.sin(a) * 0.5, p[1] + 1.25 + Math.sin(a * 1.7) * 0.2 + k * 0.04, p[2] + Math.cos(a) * 0.5, EMBER[(i + k) % 3], 0.16, 0.9);
    }
  }
  /** Lights that people carry: glim pigment on their hands after dusk, and the emberwings over those who hum. */
  private ownLights(hour: number) {
    const out: { p: [number, number, number]; by: string; means: "glim" | "company"; col: number }[] = [];
    const now = {} as Now;
    for (const p of PEOPLE) {
      if (!planned(p.id)) continue;
      const w = whereAt(p, hour, now);
      if (!w) continue;
      const at: [number, number, number] = [w.p[0], w.p[1] + 0.45, w.p[2]];
      out.push({ p: at, by: "glim pigment painted on a walker's hands", means: "glim", col: GLIM_HANDS[p.id % 3] });
      if (w.act === "hum") out.push({ p: [at[0], at[1] + 0.8, at[2]], by: "emberwings over somebody humming", means: "company", col: EMBER[p.id % 3] });
    }
    return out;
  }
  stats() {
    let out = 0;
    for (let i = 0; i < this.out.length; i++) out += this.out[i];
    return { lifeOut: out, lifeSliding: this.sliding, lifeMarketMeshes: this.marketMeshes.length, lifeReady: this.making ? 0 : 1, lifeStepMax: Math.round(this.makingStats.longest), lifeReadyMs: Math.round(this.makingStats.done), lifeParts: this.parts.count, lifePegs: this.pegs.count, lifeGlows: this.glows.n, lifeMs: Math.round(this.took * 100) / 100, lifePlanned: this.toPlan, lifeBuild: this.buildMs, lifePlan: this.planMs, lifeGround: this.ground.ms, lifeGroundTris: this.ground.samples, ...Object.fromEntries(Object.entries(this.parts_ms).map(([k, v]) => [`ms_${k}`, v])) };
  }
  lights(hour: number) {
    return [...this.beasts.lights(hour), ...this.machines.lights(hour), ...this.scenes.lights(hour), ...this.small.lights(), ...this.ownLights(hour)].map((l) => ({ ...l, col: rgbOf(l.col) }));
  }
}
import { GLIM as GLIM_HANDS } from "./colour";
const HAND_RGB = GLIM_HANDS.map((h) => rgbOf(h));
const EMBER_RGB = EMBER.map((h) => rgbOf(h));
import { RUSH, SLIDERS, sliderAt } from "./sliders";
import { HOMES } from "../homes";
import { GREAT_CAPS } from "../plan";
const homeP = (p: Person): [number, number, number] => HOMES[p.home].door.p as [number, number, number];

export const life: Lane = (scene: THREE.Scene, world: World): LifeHandle => {
  const l = new Life(scene, world);
  return {
    move: (dt, hour, eye) => l.move(dt, hour, eye, typeof innerHeight === "number" ? innerHeight : 900),
    stats: () => l.stats(),
    person: (o, d, far) => l.person(o, d, far),
    near: (o, far) => l.near(o, far),
    lights: (h) => l.lights(h),
    get machines() {
      return l.machines;
    },
    get beasts() {
      return l.beasts;
    },
    get took() {
      return l.took;
    },
    get ready() {
      return l.ready;
    },
    get making() {
      return l.makingStats;
    },
  };
};
