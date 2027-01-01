/**
 * The street's crowd as the page uses it (`mount.ts`), with the same calls as life's `Crowd`:
 *
 *   warmCrowd(now, small);                           // when the page first knows the hour (crowd-engine.ts)
 *   const crowd = new EarlyCrowd(soups, { small });  // soups: the city's triangles
 *   crowd.setDay(day); crowd.work(3); crowd.at(t, hour, weather, coming);
 *
 * Where the page began the street's worker, the hour's people are planned there on life's map worked out ahead,
 * from before the city is built, and are out when it is shown (A24). When an hour passes the worker plans the
 * next one while the last hour's people stay out; when it is ready, whoever goes on as they were goes on, whoever
 * isn't sent out any more stays until they come to a door (`LEAVE` at most), and whoever has a new errand sets
 * off on it once they are in: nobody vanishes, and the squares stay full. Without a worker, or where the map was
 * made for another drawing, life's `Crowd` does it all on the page as before. Nothing here draws.
 */
import { CASTLE, SPOT } from "../plan";
import { keptFor, outInto, stepAt, type Out as Passer } from "../stroll";
import type { SkyWeather } from "../types";
import { Crowd } from "./crowd";
import { crowdEngine, note, planKey, type Engine, type FromEngine } from "./crowd-engine";
import { BUSY, type Day, type Walker } from "./errands";
import { drawnSum } from "./errands-baked";
import type { Now } from "./errands-kinds";
import type { Group } from "./errands-together";

/**
 * The longest a leaver of the last hour stays out, in seconds of the page's clock. Each goes in when they next
 * stand at one of their doors; a round with a stop at a square on the way can last a quarter of an hour.
 */
export const LEAVE = 1200;
/** Whether somebody stands at one of their two doors at a step (or is indoors), where they may go in. */
const atDoor = (w: Walker, i: number) => {
  const s = w.steps[i];
  if (s.go) return false;
  if (s.shown && s.shown[0] === 0 && s.shown[1] === 0) return true;
  return s.s <= 0.01 || s.s >= w.long - 0.01;
};
/** Streets not known yet: what `ways` is until life's crowd is made. */
const NOT_YET = { ready: false };

export class EarlyCrowd {
  /** who is out now, on their ways */
  walkers: Walker[] = [];
  groups: Group[] = [];
  lost = 0;
  /** what the shown plan is for (`planKey`), and when it came (performance.now) */
  shownKey = "";
  takenAt = 0;
  /**
   * Life's crowd: the streets for those the page places itself (`standBy`), and all of it where the page plans
   * alone. With a worker it is made only some pictures after the first: reading its map on the page's thread
   * would come between the start-up and its first picture (A24).
   */
  private made: Crowd | null = null;
  private soups: readonly ArrayLike<number>[];
  private opts: { small?: boolean };
  /** pictures drawn so far: with a worker, life's crowd is made after 90 */
  private pictures = 0;
  private clear: [number, number, number][] | null = null;
  get inner(): Crowd {
    if (!this.made) {
      this.made = new Crowd(this.soups, this.opts);
      if (this.clear) this.made.keepClear(this.clear);
    }
    return this.made;
  }
  /** whether the page plans by itself (no worker, or the map was made for another drawing) */
  alone: boolean;
  private engine: Engine | null;
  private small: boolean;
  private day: Day | null = null;
  private now: Now = { hour: -1, weather: "clear", coming: [] };
  private wantKey = "";
  private list: Walker[] = [];
  private leaving: { w: Walker; until: number }[] = [];
  private waiting = new Map<string, Walker>();
  private t = 0;
  private kept: Passer[] = [];
  private keptOf: Walker[] = [];
  private shown: Passer[] = [];
  /** who was shown at the last picture */
  private last: Passer[] = [];

  constructor(soups: readonly ArrayLike<number>[], opts: { small?: boolean } = {}) {
    // For the page's own checks (dev/high-skerry.fill.mjs): the crowd of the page, by a name of its own.
    (globalThis as { skyCrowd?: EarlyCrowd }).skyCrowd = this;
    this.small = !!opts.small;
    const e = crowdEngine();
    this.engine = e && !e.failed ? e : null;
    this.soups = soups;
    this.opts = opts;
    this.alone = !this.engine;
    if (this.alone) void this.inner;
    if (this.engine) {
      this.engine.send({ kind: "sum", sum: drawnSum(soups) });
      this.engine.listen((m) => this.hear(m));
    }
  }
  /** Life's crowd takes over: no worker after all. Those shown stay until its first are out. */
  private byItself() {
    if (this.alone) return;
    note("the page plans by itself");
    this.alone = true;
    if (this.day) this.inner.setDay(this.day);
    this.engine = null;
  }
  /** Life's streets, for those the page places itself: not ready until life's crowd is made. */
  get ways(): Crowd["ways"] {
    return this.made ? this.made.ways : (NOT_YET as Crowd["ways"]);
  }
  standBy(...a: Parameters<Crowd["standBy"]>) {
    return this.inner.standBy(...a);
  }
  /** Where those stand whom the crowd doesn't move (the nineteen): no fairy hovers there, from the next plan. */
  keepClear(points: readonly [number, number, number][]) {
    this.clear = points.map((p) => [...p] as [number, number, number]);
    this.made?.keepClear(points);
    this.engine?.send({ kind: "clear", points: points.map((p) => [...p] as [number, number, number]) });
  }
  setDay(day: Day) {
    this.day = day;
    if (this.alone) return this.inner.setDay(day);
    this.ask();
  }
  near(x: number, z: number) {
    this.made?.near(x, z);
  }
  /** Asks the worker for the plan of the hour as it is now, unless it was asked already. */
  private ask() {
    if (!this.engine || this.now.hour < 0) return;
    const books = this.day && this.day.hour === this.now.hour ? this.day : null;
    const key = planKey(books ? books.hour : this.now.hour, this.now, this.small);
    if (key === this.wantKey) return;
    this.wantKey = key;
    // Shown already (the worker asked the server for the hour itself), or asked already.
    if (this.engine.asked === key || this.shownKey === key) return;
    // Without the hour's books the worker fetches them itself.
    this.engine.send({ kind: "want", key, base: this.engine.base, ...(books ? { day: books } : {}), now: this.now, small: this.small });
  }
  private hear(m: FromEngine) {
    if (m.kind === "want-soups") {
      // The worker's map is for another drawing: it works the streets out from the city's triangles.
      const soups = this.soups.map((x) => Float32Array.from(x));
      this.engine?.send({ kind: "soups", soups }, soups.map((x) => x.buffer));
    } else if (m.kind === "failed") {
      if (!m.key || m.key === this.wantKey) this.byItself();
    } else if (m.kind === "some") {
      // The first hour as it is planned, door by door, until its plan is whole; later hours wait for theirs.
      if (!this.shownKey && (m.key === this.wantKey || !this.wantKey)) {
        this.list = [...this.list, ...m.walkers];
        this.walkers = this.list;
      }
    } else if (m.kind === "plan") {
      if (m.key === this.wantKey || !this.wantKey || !this.shownKey) this.take(m.walkers, m.groups, m.lost, m.key);
    }
  }
  /** A whole plan: who is out from now (see the top of this file). */
  private take(next: Walker[], groups: Group[], lost: number, key: string) {
    const was = this.shownKey ? this.list : [];
    const same = (a: Walker, b: Walker) =>
      !a.flies && !b.flies && a.code === b.code && a.kind === b.kind && a.ends[0].id === b.ends[0].id && a.ends[1].id === b.ends[1].id;
    const old = new Map(was.map((w) => [w.book, w]));
    const away = new Set(this.leaving.map((l) => l.w.book));
    const kept = new Set<Walker>();
    const waiting = new Map<string, Walker>();
    const out: Walker[] = [];
    for (const w of next) {
      const o = old.get(w.book);
      if (o && same(o, w)) {
        kept.add(o);
        out.push(o);
      } else if (o || away.has(w.book)) waiting.set(w.book, w);
      else out.push(w);
    }
    // Each goes in at the next door they come to (`letGo`), `LEAVE` at the latest.
    for (const w of was) if (!kept.has(w)) this.leaving.push({ w, until: this.t + LEAVE });
    this.waiting = waiting;
    this.groups = groups;
    this.lost = lost;
    this.shownKey = key;
    this.takenAt = performance.now();
    note(`shown ${key}: ${next.length} out, ${this.leaving.length} on their way in`);
    this.list = out;
    this.walkers = this.leaving.length ? [...out, ...this.leaving.map((l) => l.w)] : out;
  }
  /** Lets go of leavers who stand at a door, have gone in, or have been out long enough; their new errand begins. */
  private letGo(t: number) {
    const before = this.leaving.length;
    this.leaving = this.leaving.filter(({ w, until }) => {
      const stays = t < until && !atDoor(w, stepAt(w, t)[0]);
      const next = stays ? undefined : this.waiting.get(w.book);
      if (next) {
        this.list.push(next);
        this.waiting.delete(w.book);
      }
      return stays;
    });
    if (this.leaving.length !== before) this.walkers = [...this.list, ...this.leaving.map((l) => l.w)];
  }
  get leavers() {
    return this.leaving.length;
  }
  /** True when everybody of the hour is out. */
  work(ms = 3): boolean {
    if (this.alone) return this.inner.work(ms);
    return this.shownKey !== "" && this.shownKey === this.wantKey;
  }
  at(t: number, hour: number, weather: SkyWeather, coming: Now["coming"] = []): Passer[] {
    if (this.alone) {
      const p = this.inner.at(t, hour, weather, coming);
      // Until life's crowd has its first out, those the worker had sent stay.
      if (p.length || !this.walkers.length) {
        this.walkers = this.inner.walkers;
        this.last = p;
        return p;
      }
    }
    this.t = t;
    // Life's crowd, for the streets of the nineteen, once some 90 pictures are out (the first may come in the
    // start-up itself, seconds before it is over).
    if (!this.made && ++this.pictures >= 90) void this.inner;
    const h = Math.floor(hour) % 24;
    const sky = coming.map((c) => `${c.in}${c.is}`).join();
    if (h !== this.now.hour || weather !== this.now.weather || sky !== this.now.coming.map((c) => `${c.in}${c.is}`).join()) {
      this.now = { hour: h, weather, coming };
      this.ask();
    }
    // Each picture: a leaver stands at a door for a few seconds only.
    if (this.leaving.length) this.letGo(t);
    // One kept for each of them, filled again each picture: nothing new is made.
    if (this.keptOf !== this.walkers) {
      const had = new Map(this.keptOf.map((w, i) => [w, this.kept[i]]));
      this.kept = this.walkers.map((w) => had.get(w) ?? keptFor(w));
      this.keptOf = this.walkers;
    }
    this.shown.length = 0;
    for (let i = 0; i < this.walkers.length; i++) {
      const p = outInto(this.kept[i], this.walkers[i], t);
      if (p.shown > 0) this.shown.push(p);
    }
    return (this.last = this.shown);
  }
  /** For checks: how many of those shown are within `r` of each of the busy squares (`BUSY`). */
  squares(r = 14): Record<string, number> {
    const out: Record<string, number> = {};
    for (const id of BUSY) {
      const [x, z] = id === "castle" ? [CASTLE[0], CASTLE[1] + 12.6] : [SPOT[id].x, SPOT[id].z];
      out[id] = this.last.filter((p) => Math.hypot(p.x - x, p.z - z) < r).length;
    }
    return out;
  }
}
