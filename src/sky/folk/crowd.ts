/**
 * Everybody outdoors, for the page: the people the books send out this hour (`Day`, from
 * `GET /api/skerry/day?hour=`), each on foot or in the air on a way found on what is really drawn.
 *
 *   const crowd = new Crowd(soups, { small });      // soups: the city's triangles, nine numbers each
 *   crowd.setDay(day);                               // when the hour's books come
 *   crowd.near(x, z);                                // where the eye looks: those there are sent out first
 *   crowd.work(3);                                   // each picture, until it says true
 *   for (const p of crowd.at(t, hour, weather)) ...  // who is where now: `Out` in `../stroll.ts`
 *
 * The map of the outdoors comes worked out ahead (`errands-baked.ts`) when it was made on this drawing. People
 * are sent out door by door, the doors nearest the eye first: all who go to one door are planned together (so
 * that those who meet there meet), and shown as soon as they are. How many and where is the books'
 * (PEOPLE.md, 6). On a small screen half of them are drawn. Nothing here draws.
 */
import type { SkyWeather } from "../types";
import { on, SPOT, type Spot } from "../plan";
import { BUILDING } from "../register";
import { keptFor, outAt, outInto, type Out as Passer } from "../stroll";
import { hash, named, Ways, walkerOf, type Day, type Out, type Walker } from "./errands";
import { drawnSum, gunzip, unbake } from "./errands-baked";
import { cellOf, floorAt } from "./errands-floor";
import { Air, flyerOf, lifter, onFoot, Spacer } from "./flight";
import type { Now } from "./errands-kinds";
import { linger, spread, together, type Group } from "./errands-together";

export class Crowd {
  ways: Ways;
  air: Air | null = null;
  /** who is out now, on their ways: shown as soon as their door's people are planned */
  walkers: Walker[] = [];
  /** who does something together this hour */
  groups: Group[] = [];
  /** how many of the books' people found no way, this hour: for checks and for the page's count */
  lost = 0;
  private day: Day | null = null;
  private now: Now = { hour: -1, weather: "clear", coming: [] };
  /** the hour's people, by the door they go to, the nearest to the eye first */
  private todo: { o: Out; n: number }[][] = [];
  private eye: [number, number] = [0, 0];
  private small: boolean;
  private spacer: Spacer | null = null;
  private making: Generator<void> | null = null;
  /** While the map worked out ahead is being read. */
  private loading: Promise<void> | null = null;
  private kept: Passer[] = [];
  private keptOf: Walker[] = [];
  private shown: Passer[] = [];
  /** how long the last `at` took, milliseconds */
  spent = 0;

  constructor(soups: readonly ArrayLike<number>[], opts: { small?: boolean; baked?: boolean } = {}) {
    this.ways = new Ways(soups);
    this.small = !!opts.small;
    // The map worked out ahead, if it was worked out on this very drawing (A24): ready in a moment.
    if (opts.baked !== false) {
      const sum = drawnSum(soups);
      this.loading = import("./errands-baked-data")
        .then(async ({ BAKED, BAKED_SUM }) => {
          if (BAKED_SUM !== sum) return;
          const b = unbake(await gunzip(BAKED));
          const ways = Ways.baked(b);
          ways.kept = this.ways.kept;
          this.ways = ways;
          this.air = Air.baked(ways.taken, b);
        })
        .catch(() => undefined)
        .finally(() => (this.loading = null));
    }
  }
  /**
   * A free place on the floor near a point, for somebody who stays there (the nineteen): enough room round it
   * and not within a step of anybody in `taken`; null until the streets are known, or if none is near.
   * Also how far one may step to and fro from it.
   */
  standNear(x: number, z: number, taken: readonly [number, number][]): { at: [number, number, number]; room: number } | null {
    if (!this.ways.ready) return null;
    let best: { at: [number, number, number]; room: number; d: number } | null = null;
    for (let q = -10; q <= 10; q++)
      for (let p = -10; p <= 10; p++) {
        const [u, v] = [x + p * 0.25, z + q * 0.25];
        const d = Math.hypot(u - x, v - z);
        if (d > 2.5 || (best && d >= best.d)) continue;
        const room = this.ways.roomAt(u, v);
        if (!(room >= 0.45) || !this.ways.street[cellOf(u, v)]) continue;
        if (taken.some(([a, b]) => Math.hypot(a - u, b - v) < 1)) continue;
        best = { at: [u, floorAt(u, v), v], room, d };
      }
    return best && { at: best.at, room: best.room };
  }
  /**
   * Where somebody stays by a place: a free place in the street at the spot the plan gives (`on(s, ...stand)`),
   * else at the place's edge on that side; null if neither (then they stand on the place's own floor).
   */
  standBy(s: Spot, stand: readonly [number, number, number], taken: readonly [number, number][]) {
    const want = on(s, ...stand);
    let near = this.standNear(want[0], want[2], taken);
    if (!near && s.room) {
      const a = Math.atan2(want[0] - s.x, want[2] - s.z);
      near = this.standNear(s.x + Math.sin(a) * (s.room + 1), s.z + Math.cos(a) * (s.room + 1), taken);
    }
    if (!near) return null;
    // They face out from their place's middle, but where the street is open: not at a house a step away.
    const [x, , z] = near.at;
    const from = Math.hypot(x - s.x, z - s.z) > 1 ? Math.atan2(x - s.x, z - s.z) : s.face;
    return { ...near, face: this.openFace(x, z, from) };
  }
  /**
   * The way out from a point that is open furthest, of those near `face`: the nearer to `face` wins when two are
   * as open. Open is free floor (not a wall, a stall or a house) for up to 4 units.
   */
  openFace(x: number, z: number, face: number): number {
    let best = { a: face, run: -1 };
    for (let k = 0; k <= 16; k++) {
      const a = face + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.35;
      let run = 0;
      while (run < 4 && this.ways.roomAt(x + Math.sin(a) * (run + 0.25), z + Math.cos(a) * (run + 0.25)) >= 0.2) run += 0.25;
      if (run > best.run + 0.5) best = { a, run };
    }
    return best.a;
  }
  /** Where somebody stands whom this crowd doesn't move (the nineteen): no fairy is given a spot in their way. */
  keepClear(points: readonly [number, number, number][]) {
    this.clear = points.map((p) => [...p]);
    this.air?.keepClear(this.clear);
    this.ways.kept = this.clear.map(([x, , z]) => [x, z]);
    // Those already sent out were given their places without these: send them again (it happens once, as the
    // streets become known, before most are out).
    if (this.walkers.length) this.plan();
    else this.ways.claimed = [...this.ways.kept];
  }
  private clear: [number, number, number][] = [];
  /** A crowd on streets and air already worked out (for checks, which share one city). */
  static on(ways: Ways, air: Air, opts: { small?: boolean } = {}): Crowd {
    const c = new Crowd([], { ...opts, baked: false });
    c.ways = ways;
    c.air = air;
    return c;
  }
  /** The hour and the sky: another hour or another sky chooses again what they are seen doing. */
  sky(hour: number, weather: SkyWeather, coming: Now["coming"] = []) {
    const h = Math.floor(hour) % 24;
    const was = this.now.coming.map((c) => `${c.in}${c.is}`).join();
    if (h === this.now.hour && weather === this.now.weather && coming.map((c) => `${c.in}${c.is}`).join() === was) return;
    this.now = { hour: h, weather, coming };
    this.plan();
  }
  /** The books for the hour. Whoever is out is sent on their way as `work` finds the time. */
  setDay(day: Day) {
    this.day = day;
    this.plan();
  }
  /** Where the eye looks: the doors nearest it are planned first. */
  near(x: number, z: number) {
    this.eye = [x, z];
    this.sort();
  }
  private sort() {
    const far = (list: { o: Out }[]) => {
      const b = BUILDING[list[0].o[2]] ?? SPOT[list[0].o[2]];
      return b ? Math.hypot(b.x - this.eye[0], b.z - this.eye[1]) : 1e9;
    };
    this.todo.sort((a, b) => far(a) - far(b));
  }
  private plan() {
    if (!this.day) return;
    const by = new Map<string, { o: Out; n: number }[]>();
    this.day.out.forEach((o, n) => {
      // The nineteen are drawn by name where the rules have them (mount.ts): not twice.
      if (named(o)) return;
      // On a small screen, every other one; always the same ones.
      if (this.small && hash(o[0]) % 2) return;
      by.set(o[2], [...(by.get(o[2]) ?? []), { o, n }]);
    });
    this.todo = [...by.values()];
    this.sort();
    this.walkers = [];
    this.groups = [];
    this.lost = 0;
    this.air?.clear();
    this.air?.keepClear(this.clear);
    this.ways.fresh();
    this.spacer = this.air ? new Spacer(outAt, lifter(this.air)) : null;
  }
  /**
   * Finds ways for up to `ms`, less what the last `at` took: all of the crowd's work in a picture stays within
   * `ms` (3 ms, the task's limit). True when the streets are known and everybody of the hour has a way.
   */
  work(budget = 3): boolean {
    const ms = Math.max(0.5, budget - this.spent);
    const t = performance.now();
    if (this.loading) return false;
    if (!this.ways.ready) {
      this.ways.work(ms);
      if (!this.ways.ready) return false;
    }
    if (!this.air) {
      this.air = new Air(this.ways.taken);
      this.making = this.air.build();
    }
    if (!this.air.ready && !this.making) this.making = this.air.build();
    while (this.making && performance.now() - t < ms) if (this.making.next().done) this.making = null;
    if (this.making) return false;
    const day = this.day;
    const air = this.air;
    if (!this.spacer) this.spacer = new Spacer(outAt, lifter(air));
    const spacer = this.spacer;
    while (day && spacer && this.todo.length && performance.now() - t < ms) {
      // All who go to one door: planned, put together, spaced, and only then shown.
      const batch: Walker[] = [];
      for (const { o, n } of this.todo.shift()!) {
        const w =
          o[4] === "fairy"
            ? (flyerOf(air, this.ways, o, day, this.now, n) ?? onFoot(this.ways, o, day, this.now, n))
            : walkerOf(this.ways, o, day, this.now, n);
        if (w) batch.push(w);
        else this.lost++;
      }
      const groups = together(batch, this.ways, air);
      this.groups.push(...groups);
      spread(batch, this.ways);
      linger(batch, this.ways.kept);
      // Fairies in the air meet none: a group with a fairy sets off as one; the others each on their own.
      for (const g of groups) spacer.addGroup(g.members);
      // A fairy that finds no moment in the air free of the others walks, if it is near; else it stays in.
      for (let i = 0; i < batch.length; i++) {
        const w = batch[i];
        if (!w.flies || w.together || spacer.add(w)) continue;
        const row = this.day!.out.find((o) => `out ${o[0]}` === w.id);
        const foot = row && onFoot(this.ways, row, day, this.now, i);
        if (foot) batch[i] = foot;
        else {
          batch.splice(i--, 1);
          this.lost++;
        }
      }
      this.walkers.push(...batch);
    }
    return !this.todo.length;
  }
  /** Who is outdoors now, and what each does. Another hour or another sky chooses again what they are seen doing. */
  at(t: number, hour: number, weather: SkyWeather, coming: Now["coming"] = []): Passer[] {
    const t0 = performance.now();
    this.sky(hour, weather, coming);
    // One kept for each of them, filled again each picture: nothing new is made; new ones are added at the end.
    if (this.keptOf !== this.walkers) {
      this.kept = this.walkers.map(keptFor);
      this.keptOf = this.walkers;
    }
    for (let i = this.kept.length; i < this.walkers.length; i++) this.kept.push(keptFor(this.walkers[i]));
    this.shown.length = 0;
    for (let i = 0; i < this.walkers.length; i++) {
      const p = outInto(this.kept[i], this.walkers[i], t);
      if (p.shown > 0) this.shown.push(p);
    }
    this.spent = performance.now() - t0;
    return this.shown;
  }
}
