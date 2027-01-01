/**
 * Names on the picture, the same in every city: of the buildings, over their tops; of an open building's floors, beside them; and
 * of people, over their heads. They go with what they are of, and never lie one over another. Which building matters most is the
 * city's order (`Content.landmarks`), which people its drawing's (`CityScene.people`).
 */
import type { Hit, Point } from "./types";

/** So many names at once; more is a wall of words. A page laid out as a phone has room for fewer. */
const MOST = 22;
const FEW = 8;
/** It takes a look at every building to know which are to be seen, so not with every picture. */
const LOOK = 350;
/** the room round a name that no other may have */
const ROOM = [8, 5] as const;
/** how high a name is, and about how wide */
const HIGH = 20;
/** how far a floor's name is from the floor */
const GAP = 6;
const about = (name: string) => name.length * 6.8 + 18;
/** Somebody's name makes room for another by going up so many steps, with a line down to them: more, and it isn't plainly theirs. */
const STEPS = 2;
const STEP = HIGH + ROOM[1] + 1;

/** So near to the eye a building has its name over it, and so near somebody in the street; so many of each, the nearest. */
export const CLOSE = { building: 62, person: 75 } as const;
const FOLK = 8;
const HOUSES = 24;
/** Those of them that are near enough to be named, the nearest first (`CityScene.people` and `near`). */
export const nearest = <T>(
  all: Iterable<T>,
  kind: keyof typeof CLOSE,
  far: (one: T) => number,
  seen: (one: T) => boolean = () => true,
): T[] => {
  const near = [...all]
    .map((one) => ({ one, d: far(one) }))
    .filter(({ d }) => d < CLOSE[kind])
    .sort((a, b) => a.d - b.d);
  const some: T[] = [];
  for (const { one } of near) {
    if (some.length >= (kind === "person" ? FOLK : HOUSES)) break;
    if (seen(one)) some.push(one);
  }
  return some;
};

/** What is met by so much nearer than somebody's head stands before them; by less it is their own hat, or what they lean on. */
const BEFORE = 0.6;
/** Whether somebody is to be seen. `met`: how far off the first thing is that is drawn where their head is, null for none. */
export const bare = (met: number | null, far: number) =>
  met === null || met > far - BEFORE;

/** So many thousandths of a second a look may take to find out who is to be seen: while the view stands, and while it moves. */
const TIME = [8, 4] as const;
/** One is asked for in every so many looks, however long it takes and also while the view moves. */
const ONE = 4;
/** An answer is asked for again after so many looks, about four seconds: what stands between may have moved, too. */
const OLD = 12;
/**
 * Whether something stands before somebody. That is a look through everything that is drawn there, and takes from a tenth of a
 * thousandth of a second to sixteen, by the city and the machine. So as many are asked for as there is time, whoever waited
 * longest first: one at least while the view stands, and in every fourth look while it moves. An answer holds until the eye or
 * they are somewhere else and it is their turn again: so a name may be late while the view moves, and is right soon after it has
 * come to rest.
 */
export class Sight {
  private known = new Map<string, { is: string; n: number; seen: boolean }>();
  private n = 0;
  private from = "";
  /** how long it took for one, the last time */
  private took: number = TIME[1];
  /** the last look in which one was asked for */
  private last = 0;
  constructor(private now = () => performance.now()) {}
  /**
   * Those of them that can be seen, in the same order. `met`: how far from the eye the first thing is that is drawn where a head
   * is; null for none, and undefined where the head isn't in the picture.
   */
  of<T>(
    all: readonly T[],
    eye: { x: number; y: number; z: number },
    key: (one: T) => string,
    head: (one: T) => readonly [number, number, number],
    met: (head: readonly [number, number, number]) => number | null | undefined,
  ): T[] {
    this.n++;
    const near = (p: readonly number[]) =>
      p.map((x) => Math.round(x * 5)).join();
    const from = near([eye.x, eye.y, eye.z]);
    const rests = from === this.from;
    this.from = from;
    const some = all.map((one) => {
      const [k, at] = [key(one), head(one)];
      return { one, k, at, is: `${from} ${near(at)}` };
    });
    const was = this.known;
    this.known = new Map();
    for (const { k } of some) if (was.has(k)) this.known.set(k, was.get(k)!);
    const n = (k: string) => this.known.get(k)?.n ?? -1;
    const wait = some
      .filter((x) => this.known.get(x.k)?.is !== x.is || this.n - n(x.k) > OLD)
      .sort((a, b) => n(a.k) - n(b.k));
    const began = this.now();
    const due = rests || this.n - this.last >= ONE;
    for (const [i, { k, is, at }] of wait.entries()) {
      const gone = this.now() - began;
      if ((i || !due) && gone + this.took > TIME[rests ? 0 : 1]) break;
      this.last = this.n;
      const [x, y, z] = at;
      const m = met(at);
      const far = Math.hypot(x - eye.x, y - eye.y, z - eye.z);
      this.known.set(k, { is, n: this.n, seen: m !== undefined && bare(m, far) }); // prettier-ignore
      this.took = (this.now() - began) / (i + 1);
    }
    return some.filter(({ k }) => this.known.get(k)?.seen).map((x) => x.one);
  }
}

/** A name that isn't a building's: somebody's, or a floor's. */
export interface Mark {
  key: string;
  name: string;
  /** what pressing it is */
  hit: Hit;
  at(): Point | null;
  /** it is written to the left of its point, level with it, and not over it */
  beside?: boolean;
}

export interface NamesOptions {
  ids(): string[];
  name(id: string): string;
  /** `still`: it was to be seen at the last look, and is only asked where it is now */
  top(id: string, still?: boolean): Point | null;
  /** what is written before the buildings, those that matter most first */
  marks?(): Mark[];
  /** nothing is written on a ride */
  quiet(): boolean;
  /** how much of the picture is covered from each side: a name that would be cut off there isn't written */
  covered?(): Partial<Record<"left" | "right" | "top" | "bottom", number>>;
  /** the page is laid out as a phone; without it the width decides */
  narrow?(): boolean;
  now?(): number;
}
/** A name that is written now. */
interface Shown {
  e: HTMLElement;
  name: string;
  hit: Hit;
  at(): Point | null;
  beside: boolean;
  /** by how much it went up to make room */
  up: number;
  /** a floor's name ends no further to the left than here, or it would be cut off: then it lies over the floor's end */
  least: number;
  /** where what it is of is; null while that isn't to be seen */
  p: Point | null;
}
/** left, top, right and bottom */
type Box = readonly [number, number, number, number];
const apart = (a: Box, b: Box, [x, y]: readonly [number, number] = ROOM) =>
  a[2] + x < b[0] || a[0] - x > b[2] || a[3] + y < b[1] || a[1] - y > b[3];
const within = (b: Box, free: Box, by = 0) =>
  b[0] >= free[0] - by &&
  b[1] >= free[1] - by &&
  b[2] <= free[2] + by &&
  b[3] <= free[3] + by;
type Way = Pick<Shown, "beside" | "up" | "least">;
/** Where it ends (a floor's, its right end) or stands (the middle of its foot). */
const spotOf = (p: Point, { beside, up, least }: Way): Point => [
  beside ? Math.max(p[0] - GAP, least) : p[0],
  p[1] - up,
];
const boxOf = (p: Point, w: number, h: number, how: Way): Box => {
  const [x, y] = spotOf(p, how);
  return how.beside
    ? [x - w, y - h / 2, x, y + h / 2]
    : [x - w / 2, y - h, x + w / 2, y];
};

/** A name with its place. */
interface Placed {
  m: Mark;
  how: Way;
  p: Point;
  b: Box;
}
/**
 * The names of an open building's floors. Each stands level with its floor; those of floors that lie close together stand one on
 * the other, from the lowest up. What would go over the top of the picture then comes down to it, and pushes those under it down.
 */
const stacked = (floors: readonly Mark[], free: Box): Placed[] => {
  const all = floors.flatMap((m): Placed[] => {
    const p = m.at();
    if (!p || p[1] < free[1] || p[1] > free[3]) return [];
    // (half a pixel more, or the sum's last digit may say that it doesn't fit)
    const least = free[0] + about(m.name) + 0.5;
    return [{ m, p, how: { beside: true, up: 0, least }, b: free }];
  });
  const lay = (some: Placed[], down: boolean) => {
    const laid: Box[] = [];
    for (const x of some) {
      const box = () => boxOf(x.p, about(x.m.name), HIGH, x.how);
      const [, top, , foot] = box();
      x.how.up += down ? Math.min(0, top - free[1]) : Math.max(0, foot - free[3]); // prettier-ignore
      for (;;) {
        x.b = box();
        const over = laid.find((y) => !apart(y, x.b));
        if (!over) break;
        const by = down ? over[3] - x.b[1] : x.b[3] - over[1];
        x.how.up += (down ? -1 : 1) * (by + ROOM[1] + 0.5);
      }
      laid.push(x.b);
    }
  };
  lay(all, false);
  if (!all.every(({ b }) => within(b, free))) lay([...all].reverse(), true);
  return all.filter(({ b }) => within(b, free));
};

export class Names {
  private on = false;
  private looked = -1e9;
  /** those that matter most first */
  private shown = new Map<string, Shown>();
  /** the part of the picture that nothing covered at the last look */
  private free: Box = [0, 0, 0, 0];
  private rest: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private box: HTMLElement,
    private o: NamesOptions,
  ) {}
  set(on: boolean) {
    this.on = on;
    this.looked = -1e9;
    if (!on) this.clear();
    else this.picture();
  }
  private clear() {
    clearTimeout(this.rest);
    this.rest = undefined;
    for (const { e } of this.shown.values()) e.remove();
    this.shown.clear();
  }
  /** What the name that is written at that point is of, `slack` pixels round it counted in. */
  at(x: number, y: number, slack = 0): Hit {
    for (const one of this.shown.values()) {
      const { e, hit, p } = one;
      if (!p) continue;
      const w = e.offsetWidth || about(e.textContent!);
      const h = e.offsetHeight || HIGH;
      const [a, b, c, d] = boxOf(p, w, h, one);
      if (x > a - slack && x < c + slack && y > b - slack && y < d + slack)
        return hit;
    }
    return null;
  }
  /** With every picture. */
  picture() {
    if (!this.on) return;
    if (this.o.quiet()) return this.clear();
    const t = this.o.now?.() ?? performance.now();
    if (t - this.looked > LOOK) {
      this.looked = t;
      this.choose();
    } else this.follow();
    // Looked again also when no other picture comes: they have moved since the last look, or not all has been found out yet.
    this.rest ??= setTimeout(() => {
      this.rest = undefined;
      this.picture();
    }, LOOK + 1);
  }
  /**
   * Until the next look each goes with what it is of, and is away while it would lie over another or be cut off. (All are asked
   * where they are before any is moved: an answer may measure the page, and would have it laid out again each time.)
   */
  private follow() {
    const all = [...this.shown.values()].map((x) => ({ x, p: x.at() }));
    const taken: Box[] = [];
    for (const { x, p } of all) {
      const b = p && boxOf(p, about(x.name), HIGH, x);
      const ok =
        b &&
        within(b, this.free, ROOM[0]) &&
        taken.every((y) => apart(y, b, [0, 0]));
      if (ok) taken.push(b);
      this.put(x, ok ? p : null);
    }
  }
  private put(x: Shown, p: Point | null) {
    const { e } = x;
    e.style.visibility = p ? "visible" : "hidden";
    x.p = p;
    if (!p) return;
    const [a, b] = spotOf(p, x);
    e.style.transform = `translate(${x.beside ? "-100%, -50%" : "-50%, -100%"}) translate(${a.toFixed(1)}px, ${b.toFixed(1)}px)`;
  }
  private choose() {
    const wide = this.box.clientWidth || 1280;
    const most = (this.o.narrow?.() ?? wide < 760) ? FEW : MOST;
    const c = this.o.covered?.() ?? {};
    const { left = 0, right = 0, top = 0, bottom = 0 } = c;
    const foot = (this.box.clientHeight || Infinity) - bottom;
    const free: Box = (this.free = [left, top, wide - right, foot]);
    const marks = this.o.marks?.() ?? [];
    const some = stacked(marks.filter((m) => m.beside), free); // prettier-ignore
    const levels = some.length;
    const taken = some.map((x) => x.b);
    /** Finds room for it, `steps` up at most. */
    const write = (m: Mark, steps: number, p = m.at()) => {
      if (!p || some.some((x) => x.m.key === m.key)) return;
      // About as wide as it is drawn: measuring each would lay the page out again and again.
      const w = about(m.name);
      for (let i = 0; i <= steps; i++) {
        const how: Way = { beside: false, up: i * STEP, least: left };
        const b = boxOf(p, w, HIGH, how);
        if (!within(b, free) || taken.some((x) => !apart(x, b))) continue;
        taken.push(b);
        return void some.push({ m, how, p, b });
      }
    };
    // (the floors aren't counted: every one has its name, and they are told apart by it)
    const full = () => some.length - levels >= most;
    for (const m of marks) if (!m.beside && !full()) write(m, STEPS);
    for (const id of this.o.ids()) {
      if (full()) break;
      const at = () => this.o.top(id, true);
      const hit = { kind: "building", id } as const;
      write({ key: `building ${id}`, name: this.o.name(id), hit, at }, 0, this.o.top(id)); // prettier-ignore
    }
    const was = this.shown;
    this.shown = new Map();
    for (const { m, how, p } of some) {
      let x = was.get(m.key);
      was.delete(m.key);
      if (!x) {
        const e = this.box.ownerDocument.createElement("span");
        e.className = "cv-name";
        this.box.append(e);
        x = { e, name: "", hit: null, at: m.at, ...how, p };
      }
      if (x.name !== m.name) x.e.textContent = m.name;
      Object.assign(x, { name: m.name, hit: m.hit, at: m.at, ...how });
      // The line down from one that went up runs behind those it made room for.
      const up = how.beside ? 0 : how.up;
      x.e.style.setProperty("--up", `${up}px`);
      x.e.style.zIndex = String(STEPS - up / STEP);
      this.shown.set(m.key, x);
      this.put(x, p);
    }
    for (const { e } of was.values()) e.remove();
  }
}
