/**
 * Who in the streets goes where, and by which way: the people the rules' books send out this hour, each from
 * one door to another, seen as one of the kinds in `errands-kinds.ts`.
 *
 * The ways are looked up on what is really drawn (`Taken` is given the city's triangles), a few at a time while
 * the city is already shown. Position at a time is in `../stroll.ts`. Nothing here draws.
 */
import { CASTLE, dice, SPOT, type XZ } from "../plan";
import { BUILDING, BUILDINGS } from "../register";
import type { SkyWeather } from "../types";
import {
  BEDS,
  cellOf,
  CELL,
  distanceSteps,
  floorAt,
  fromGardens,
  midOf,
  piecesOf,
  Taken,
  WIDE,
} from "./errands-floor";
import { KINDS, ONE_WAY, PROPS, type Act, type Kind, type Now, type People, type Prop } from "./errands-kinds";
import type { Baked } from "./errands-baked";
import { Net } from "./errands-net";
import { deck, DECK } from "./errands-deck";
import type { Part } from "./errands-together";
import { ROLE_OF } from "./errands-roles";
import { PACE, STREET } from "./types";

// ── what the books say ───────────────────────────────────────────────
/** One person out this hour, as the rules list them: who, from which door, to which, why, and their people. */
export type Out = readonly [key: string, from: string, to: string, code: string, folk: People];
/** The rules' words for one of their codes: there, back, what is carried each way, and whether they come back. */
export interface Words {
  go: string;
  back: string;
  out?: string;
  home?: string;
  both: boolean;
  /** the code it is most like, and the two things carried as the bodies call them */
  like?: string;
  props?: readonly (string | null)[];
}
/** What the books know of somebody: name, sex, life, build, trade, standing (`who_columns`). */
export type WhoRow = readonly [name: string, sex: string, life: string, build: string, trade: string, standing: number];
/** The books for one hour (`GET /api/skerry/day?hour=`, `skerry_hours.day`). */
export interface Day {
  hour: number;
  kinds: Record<string, Words>;
  out: readonly Out[];
  who?: Record<string, WhoRow>;
  count?: Record<string, unknown>;
}

// ── a way, and somebody on it ────────────────────────────────────────
/** Half as wide as somebody, with something in the arms, and with a yoke or a barrow. */
export const BODY_WIDE = 0.32;
export const LOAD_WIDE = 0.44;
/** One end of an errand: a door, a place, a lamp, and the spot in front of it. */
export interface End {
  id: string;
  kind: "building" | "place" | "lamp" | "perch" | "window" | "stall" | "spot";
  x: number;
  z: number;
  /** what one looks at there */
  look: XZ;
}
export type Step =
  | { go: true; a: number; b: number; secs: number; prop: Prop | null }
  | {
      go: false;
      s: number;
      secs: number;
      act: Act;
      prop: Prop | null;
      face: number;
      /** 0 inside the door, 1 out in the street: one way of the books ends indoors */
      shown?: [number, number];
      /** how high the seat is over the feet, for who sits there (a bench on the platform) */
      seat?: number;
    };
export interface Walker {
  id: string;
  /** up the station's round stair to wait on its platform: off the streets' squares and groups */
  deck?: boolean;
  /** the person in the books, and what the books know of them */
  book: string;
  who?: WhoRow;
  people: People;
  child: boolean;
  /** which of `KINDS`, or a doing of `errands-together.ts`, or `books` for the rules' own words */
  kind: string;
  code: string;
  /** going, and coming back; {a} and {b} are the ends */
  say: string;
  home: string;
  ends: [End, End];
  /** the way: x, z, and a height where it isn't the floor (a flyer's) */
  pts: Float32Array;
  gone: Float32Array;
  long: number;
  steps: Step[];
  round: number;
  phase: number;
  /** how far behind whoever goes first, and how far to the side */
  lag: number;
  side: number;
  /** world units a second, at ease */
  speed: number;
  /** the group: whoever goes first */
  lead: string;
  /** in the air */
  flies: boolean;
  /** one of two who carry one long thing: how far the middle of it is before them */
  pair?: number;
  /** with whom they do something, if they do (`errands-together.ts`) */
  together?: Part;
  /** a while at a square on the way (`linger`): the step it is, those of the far end and of the way back, and the line */
  on?: { at: number; there: number; back: number; says: string };
  /** which way the way goes at each of its points, and along each piece (NaN straight up), worked out once (`prepare`) */
  heads?: Float32Array;
  segs?: Float32Array;
  /** for each step that stands: which way they came from and go on, and how far they turn to it and from it */
  turns?: [number, number, number, number][];
  /** where each step that stands is: x, y, z, worked out the first time it is asked (`../stroll.ts`) */
  stopAt?: Float32Array;
}
const nearly = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Which way the way goes, for each of its points: the mean of the two pieces beside it; up and down take what comes next. */
export function prepare(w: Walker): Walker {
  const n = w.pts.length / 3;
  const seg: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const [dx, dz] = [w.pts[i * 3 + 3] - w.pts[i * 3], w.pts[i * 3 + 4] - w.pts[i * 3 + 1]];
    seg.push(Math.hypot(dx, dz) > 0.02 ? Math.atan2(dx, dz) : NaN);
  }
  // Straight up or down: the way it goes after, or before.
  for (let i = 1; i < seg.length; i++) if (Number.isNaN(seg[i])) seg[i] = seg[i - 1];
  for (let i = seg.length - 2; i >= 0; i--) if (Number.isNaN(seg[i])) seg[i] = seg[i + 1];
  const endFace = (e: End) => Math.atan2(e.look[0] - e.x, e.look[1] - e.z);
  const heads = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const [p, q] = [seg[i - 1] ?? seg[i], seg[i] ?? seg[i - 1]];
    heads[i] = p === undefined || Number.isNaN(p) ? endFace(w.ends[0]) : p + nearly(q - p) / 2;
  }
  w.heads = heads;
  w.stopAt = undefined;
  w.segs = Float32Array.from({ length: Math.max(1, n - 1) }, (_, i) => {
    const [dx, dz] = [w.pts[i * 3 + 3] - w.pts[i * 3], w.pts[i * 3 + 4] - w.pts[i * 3 + 1]];
    return n > 1 && dx * dx + dz * dz > 4e-4 ? Math.atan2(dx, dz) : NaN;
  });
  const at = (s: number, way: number) => headAt(w, s) + (way < 0 ? Math.PI : 0);
  w.turns = w.steps.map((step, i): [number, number, number, number] => {
    if (step.go) return [0, 0, 0, 0];
    const was = w.steps[(i + w.steps.length - 1) % w.steps.length];
    const next = w.steps[(i + 1) % w.steps.length];
    // A way of no length has no way of its own: they keep facing as they stand.
    const came = was.go && was.a !== was.b ? at(was.b - w.lag, was.b > was.a ? 1 : -1) : step.face;
    const goes = next.go && next.a !== next.b ? at(next.a - w.lag, next.b > next.a ? 1 : -1) : step.face;
    return [came, goes, nearly(step.face - came), nearly(goes - step.face)];
  });
  return w;
}
/**
 * Which way the way goes at `s` along it: the way of the piece one is on, so that the feet go where the body
 * goes; only near a corner, over a few tenths, it turns from the one piece to the next.
 */
export function headAt(w: Walker, s: number): number {
  const { gone, heads, pts } = w;
  if (!heads || heads.length < 2) return heads?.[0] ?? 0;
  let [lo, hi] = [0, gone.length - 1];
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (gone[m] <= s) lo = m;
    else hi = m;
  }
  const [dx, dz] = [pts[hi * 3] - pts[lo * 3], pts[hi * 3 + 1] - pts[lo * 3 + 1]];
  if (Math.hypot(dx, dz) < 0.02) return heads[lo];
  const own = Math.atan2(dx, dz);
  const TURN = 0.3;
  const [from_, to] = [s - gone[lo], gone[hi] - s];
  if (from_ < TURN && to < TURN && lo > 0 && hi < gone.length - 1)
    return heads[lo] + nearly(heads[hi] - heads[lo]) * (from_ / (from_ + to || 1));
  if (from_ < TURN && lo > 0) return heads[lo] + nearly(own - heads[lo]) * (from_ / TURN) ** 2 * (3 - 2 * (from_ / TURN));
  if (to < TURN && hi < gone.length - 1) return heads[hi] + nearly(own - heads[hi]) * (to / TURN) ** 2 * (3 - 2 * (to / TURN));
  return own;
}
const lengths = (pts: Float32Array) => {
  const gone = new Float32Array(pts.length / 3);
  for (let i = 1; i < gone.length; i++)
    gone[i] = gone[i - 1] + Math.hypot(pts[i * 3] - pts[i * 3 - 3], pts[i * 3 + 1] - pts[i * 3 - 2]);
  return gone;
};
/** A point of a way, and how high it is: the floor there, or the height a flyer keeps. */
export const pointAt = (
  pts: Float32Array,
  gone: Float32Array,
  s: number,
): [x: number, y: number, z: number] => {
  let [lo, hi] = [0, gone.length - 1];
  const up = (i: number, x: number, z: number) =>
    Number.isNaN(pts[i * 3 + 2]) ? floorAt(x, z) : pts[i * 3 + 2];
  if (hi < 1) return [pts[0], up(0, pts[0], pts[1]), pts[1]];
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (gone[m] <= s) lo = m;
    else hi = m;
  }
  const f = Math.max(0, Math.min(1, (s - gone[lo]) / (gone[hi] - gone[lo] || 1)));
  const [a, b] = [lo * 3, hi * 3];
  const x = pts[a] + (pts[b] - pts[a]) * f;
  const z = pts[a + 1] + (pts[b + 1] - pts[a + 1]) * f;
  const [p, q] = [Number.isNaN(pts[a + 2]), Number.isNaN(pts[b + 2])];
  if (p && q) return [x, floorAt(x, z), z];
  const [y0, y1] = [p ? floorAt(pts[a], pts[a + 1]) : pts[a + 2], q ? floorAt(pts[b], pts[b + 1]) : pts[b + 2]];
  return [x, y0 + (y1 - y0) * f, z];
};
export const pack = (list: readonly (readonly number[])[]) =>
  new Float32Array(list.flatMap(([x, z, y]) => [x, z, y ?? NaN]));

// ── which kind of errand somebody's is ───────────────────────────────
/** The role, the kind of building, or the place: what an end of a kind's `from` and `to` may name. */
export const rolesOf = (id: string): string[] => {
  const b = BUILDING[id];
  if (b) return [ROLE_OF[b.kind] ?? "", b.kind, "*"];
  return SPOT[id] ? [id, "*"] : ["*"];
};
const inHours = ([a, b]: readonly [number, number], h: number) =>
  a <= b ? h >= a && h < b : h >= a || h < b;
/** Whether a kind may be seen now: its hours, its weather, and what is coming. */
export const fits = (k: Kind, now: Now) =>
  (!k.hours || inHours(k.hours, now.hour % 24)) &&
  (!k.weather || k.weather.includes(now.weather)) &&
  (!k.not || !k.not.includes(now.weather)) &&
  (!k.coming || now.coming.some((c) => c.in <= 3 && k.coming!.includes(c.is)));
/** The kind somebody's errand is seen as: of all that fit the code, the people, both ends and the hour, one by their key. */
export function kindOf(o: Out, now: Now, trade = ""): Kind | null {
  const [key, from, to, code, folk] = o;
  const [a, b] = [rolesOf(from), rolesOf(to)];
  const all = KINDS.filter(
    (k) =>
      k.codes.includes(code) &&
      k.folk.includes(folk) &&
      k.from.some((r) => a.includes(r)) &&
      k.to.some((r) => b.includes(r)) &&
      (!k.trade || k.trade.test(trade)) &&
      fits(k, now),
  );
  if (!all.length) return null;
  // The more exactly a kind fits, the more it is theirs: "*" fits all but says least; the weather says most.
  const exact = (k: Kind) =>
    (k.from.includes("*") ? 0 : 1) +
    (k.to.includes("*") ? 0 : 1) +
    (k.trade ? 1 : 0) +
    (k.weather || k.coming ? 3 : 0) +
    (k.hours ? 1 : 0);
  const best = Math.max(...all.map(exact));
  const pool = all.filter((k) => exact(k) >= best - 1);
  const weights = pool.map((k) => (k.weight ?? 1) * (exact(k) === best ? 1 : 0.35));
  let u = dice(hash(key) * 0.73 + now.hour * 1.31) * weights.reduce((p, q) => p + q, 0);
  for (let i = 0; i < pool.length; i++) if ((u -= weights[i]) <= 0) return pool[i];
  return pool[pool.length - 1];
}
export const hash = (s: string) => {
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 131 + s.charCodeAt(i)) % 1000003;
  return h;
};

// ── the streets ──────────────────────────────────────────────────────
const AROUND: readonly (readonly [number, number])[] = [
  [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1],
];
/**
 * Everything that can be known of the outdoors once the city is drawn: what one can stand on, how much room
 * there is, and the ways between doors, found a few at a time.
 */
export class Ways {
  readonly taken = new Taken();
  /** how far each square is from anything a walker can't pass, up to 4 */
  room: Float32Array = new Float32Array(0);
  ready = false;
  private going: Generator<void>;
  private cost = new Float32Array(0);
  private mark = new Int32Array(0);
  private back = new Int32Array(0);
  private turn = 0;
  private doors = new Map<string, End | null>();
  private found = new Map<string, XZ[] | null>();
  /** how many already stand at a door: nobody wants a crowd at one */
  private many = new Map<string, number>();
  /** the places on the squares somebody stops at this hour, and how many stop at each square */
  claimed: XZ[] = [];
  visits = new Map<string, number>();
  /** where those stand whom no errand moves (the nineteen): nobody is given a place to stop there */
  kept: XZ[] = [];
  /** the places on the station's platform taken this hour (`errands-deck.ts`) */
  onDeck = new Set<number>();
  /** the places at the gardens' beds taken this hour */
  atBeds = new Set<number>();
  /** A new hour: nobody stands anywhere yet but those who stay. */
  fresh() {
    this.claimed = [...this.kept];
    this.onDeck.clear();
    this.atBeds.clear();
    this.visits.clear();
    this.many.clear();
  }

  constructor(soups: readonly ArrayLike<number>[]) {
    this.going = this.build(soups);
  }
  /** The streets as they were worked out before (`errands-baked.ts`), ready at once. */
  static baked(b: Baked): Ways {
    const w = new Ways([]);
    w.taken.floor.set(b.floor);
    w.taken.bits.set(b.bits);
    w.taken.stand.set(b.stand);
    w.room = b.room;
    w.street.set(b.street);
    [BODY_WIDE, LOAD_WIDE].forEach((need, i) => w.nets.set(need, Net.from(w.room, need, b.nets[i].cells, b.nets[i].links)));
    w.ready = true;
    return w;
  }
  /** Works on for up to `ms`. True when what is known of the streets is all there. */
  work(ms = Infinity): boolean {
    const t = performance.now();
    while (!this.ready && performance.now() - t < ms) this.ready = !!this.going.next().done;
    return this.ready;
  }
  private *build(soups: readonly ArrayLike<number>[]): Generator<void> {
    for (let j = 0; j < WIDE; j += 4) {
      this.taken.floors(j, j + 4);
      yield;
    }
    this.taken.cliffs();
    yield;
    const PART = 9 * 700;
    for (const pos of soups)
      for (let i = 0; i < pos.length; i += PART) {
        this.taken.drawSome(pos, i, i + PART);
        yield;
      }
    this.room = yield* distanceSteps((n) => this.taken.blocked(n));
    yield;
    yield* this.parts();
    yield;
    for (const need of [BODY_WIDE, LOAD_WIDE]) {
      const net = new Net(this.room, need, (n) => !!this.street[n]);
      yield* net.build();
      this.nets.set(need, net);
    }
  }
  /** The nets of points over the streets, for those on foot and for those with something wide. */
  nets = new Map<number, Net>();
  /** Which squares hang together with the streets: a door in a yard nobody can get out of is no door. */
  readonly street = new Uint8Array(WIDE * WIDE);
  private *parts(): Generator<void> {
    const { room, street } = this;
    const label = new Int32Array(WIDE * WIDE);
    const heap = new Int32Array(WIDE * WIDE);
    const sizes: number[] = [0];
    for (let a = 0; a < label.length; a++) {
      if (label[a] || !(room[a] >= BODY_WIDE)) continue;
      const nth = sizes.length;
      let [top, many] = [0, 0];
      heap[top++] = a;
      label[a] = nth;
      while (top) {
        const n = heap[--top];
        if (++many % 40000 === 0) yield;
        for (const m of [n - 1, n + 1, n - WIDE, n + WIDE])
          if (m > 0 && m < label.length && !label[m] && room[m] >= BODY_WIDE) {
            label[m] = nth;
            heap[top++] = m;
          }
      }
      sizes.push(many);
      if (sizes.length % 400 === 0) yield;
    }
    // The streets: all that hangs together with the most of it, outside, inside the wall and up in the court.
    const main = sizes.indexOf(Math.max(...sizes));
    for (let n = 0; n < label.length; n++) if (label[n] === main) street[n] = 1;
  }

  // ── looking for a way ──
  /** From one square to another where there is `need` room. `own` makes everybody's way a little their own. */
  way(from_: XZ, to: XZ, { need = BODY_WIDE, like = 0.6, own = 0, most = 120000 } = {}): XZ[] | null {
    if (this.cost.length !== WIDE * WIDE) {
      this.cost = new Float32Array(WIDE * WIDE);
      this.mark = new Int32Array(WIDE * WIDE);
      this.back = new Int32Array(WIDE * WIDE);
    }
    const room = this.room;
    const [a, b] = [cellOf(...from_), cellOf(...to)];
    if (!(room[a] >= need) || !(room[b] >= need)) return null;
    const { cost, mark, back } = this;
    const turn = ++this.turn;
    const [bi, bj] = [b % WIDE, Math.floor(b / WIDE)];
    const lists: number[][] = [];
    // A little more than the way as the crow flies: it finds a good way, if not the best, far sooner.
    const guess = (n: number) => Math.hypot((n % WIDE) - bi, Math.floor(n / WIDE) - bj) * 1.4;
    let k = 0;
    // The guess is a little long, so a square may come out nearer than the one in hand: then it is next.
    const push = (n: number, c: number) => {
      const at = Math.max(k, Math.floor(c + guess(n)));
      (lists[at] ??= []).push(n);
    };
    cost[a] = 0;
    mark[a] = turn;
    back[a] = -1;
    push(a, 0);
    let seen = 0;
    for (; k < lists.length; k++) {
      const list = lists[k];
      while (list?.length) {
        const n = list.pop()!;
        if (n === b) {
          const out: XZ[] = [];
          for (let m = b; m >= 0; m = back[m]) out.push(midOf(m));
          this.lastSeen = seen;
          return out.reverse();
        }
        if (++seen > most) return (this.lastSeen = seen), null;
        const cn = cost[n];
        for (let d = 0; d < 8; d++) {
          const [p, q] = AROUND[d];
          const m = n + p + q * WIDE;
          const r = room[m];
          if (!(r >= need)) continue;
          // Not round the corner of something: both squares beside a step aslant have room as well.
          if (d >= 4 && !(room[n + p] >= need && room[n + q * WIDE] >= need)) continue;
          let l = d < 4 ? 1 : Math.SQRT2;
          if (r < like) l *= 1 + ((like - r) / like) * 1.6;
          if (own) {
            const [i, j] = [(m % WIDE) >> 2, Math.floor(m / WIDE) >> 2];
            l *= 1 + 0.5 * (((i * 73 + j * 151 + own * 37) % 17) / 17);
          }
          const c = cn + l;
          if (mark[m] === turn && cost[m] <= c + 1e-3) continue;
          mark[m] = turn;
          cost[m] = c;
          back[m] = n;
          push(m, c);
        }
      }
    }
    this.lastSeen = -seen;
    return null;
  }
  /** For checks: how many squares the last search looked at that found nothing; below 0 when it ran out of squares. */
  lastSeen = 0;
  /** Without the corners of the squares: nobody walks like a rook. */
  smooth(pts: XZ[], need: number): XZ[] {
    const room = this.room;
    const clear = (a: XZ, b: XZ, by: number) => {
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (CELL * 0.5));
      for (let i = 0; i <= n; i++)
        if (!(room[cellOf(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n)] >= by))
          return false;
      // Nor up or down a step in the floor that the squares between don't show.
      return true;
    };
    let out: XZ[] = [pts[0]];
    for (let i = 0; i < pts.length - 1; ) {
      let j = Math.min(pts.length - 1, i + 8);
      while (j > i + 1 && !clear(pts[i], pts[j], Math.min(need + 0.18, Math.max(need, room[cellOf(...pts[i])]))))
        j--;
      out.push(pts[j]);
      i = j;
    }
    for (let n = 0; n < 3; n++) {
      const next: XZ[] = [out[0]];
      for (let i = 0; i < out.length - 1; i++) {
        const [a, b] = [out[i], out[i + 1]];
        const far = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const f = Math.min(0.25, 0.9 / (far || 1));
        const P = (t: number): XZ => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        next.push(P(f), P(1 - f));
      }
      next.push(out[out.length - 1]);
      if (next.some((p, i) => i && !clear(next[i - 1], p, need - 0.04))) break;
      out = next;
    }
    // Long straights get more points, so that the floor under them is followed.
    const fine: XZ[] = [out[0]];
    for (let i = 1; i < out.length; i++) {
      const [a, b] = [out[i - 1], out[i]];
      const k = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.5);
      for (let m = 1; m <= k; m++) fine.push([a[0] + ((b[0] - a[0]) * m) / k, a[1] + ((b[1] - a[1]) * m) / k]);
    }
    return fine;
  }
  /** The nearest square with so much room to where one would like to stand: with room to spare, if there is such. */
  spot(x: number, z: number, need: number, far: number, ok?: (p: XZ) => boolean): XZ | null {
    let [best, spare]: [XZ | null, XZ | null] = [null, null];
    let [least, most] = [far, far + 0.6];
    const r = Math.ceil((far + 0.6) / CELL);
    const n0 = cellOf(x, z);
    for (let q = -r; q <= r; q++)
      for (let p = -r; p <= r; p++) {
        const n = n0 + p + q * WIDE;
        if (n < 0 || n >= this.room.length || !(this.room[n] >= need) || !this.street[n]) continue;
        const at = midOf(n);
        const d = Math.hypot(at[0] - x, at[1] - z);
        if (d >= most && d >= least) continue;
        if (ok && !ok(at)) continue;
        if (d < least) [best, least] = [at, d];
        if (d < most && this.room[n] >= need + 0.3) [spare, most] = [at, d];
      }
    return spare ?? best;
  }
  /** For checks: how much room somebody has there. */
  roomAt(x: number, z: number) {
    return this.room[cellOf(x, z)];
  }

  // ── doors ──
  /** The spot in front of a building's door, or at the edge of a place on the side towards `to`. */
  door(id: string, to?: XZ, need = BODY_WIDE): End | null {
    const key = `${id} ${need} ${to ? `${Math.round(to[0] / 8)},${Math.round(to[1] / 8)}` : ""}`;
    if (this.doors.has(key)) return this.doors.get(key)!;
    const end = this.findDoor(id, to, need);
    this.doors.set(key, end);
    return end;
  }
  private findDoor(id: string, to: XZ | undefined, need: number): End | null {
    if (id === "castle" || BUILDING[id]?.part === "castle") {
      // Whoever goes to a tower or a home in the castle goes in by the great hall.
      // Before the door of the great hall, at the top of the stair.
      const off = id === "castle" ? 0 : ((hash(id) % 7) - 3) * 0.45;
      const p = this.spot(CASTLE[0] + off, CASTLE[1] + 13.4, need, 1.6);
      return p ? { id, kind: id === "castle" ? "place" : "building", x: p[0], z: p[1], look: [CASTLE[0] + off, CASTLE[1] + 12] } : null;
    }
    const s = SPOT[id];
    if (s) {
      const r = s.room || 4;
      const a0 = to ? Math.atan2(to[0] - s.x, to[1] - s.z) : s.face;
      for (const by of [0, 0.35, -0.35, 0.8, -0.8, 1.4, -1.4, 2.2, -2.2, 3.1])
        for (const out of [0.6, 1.4, 2.4]) {
          const p = this.spot(s.x + Math.sin(a0 + by) * (r + out), s.z + Math.cos(a0 + by) * (r + out), need, 1.2);
          if (p) return { id, kind: "place", x: p[0], z: p[1], look: [s.x, s.z] };
        }
      return null;
    }
    const b = BUILDING[id];
    if (!b) return null;
    // Its front first; a tower on the edge or in the castle has its door on whichever side there is ground.
    const sides = b.tower || b.part === "castle" || b.part === "edge" ? [0, Math.PI, Math.PI / 2, -Math.PI / 2] : [0];
    for (const turn of sides) {
      const f = b.face + turn;
      const [sin, cos] = [Math.sin(f), Math.cos(f)];
      const deep = turn % Math.PI ? b.w / 2 : b.d / 2;
      for (const right of [0, 0.7, -0.7, 1.4, -1.4])
        for (const out of [0.55, 1.1, 1.8]) {
          const [x, z] = [b.x + cos * right + sin * (deep + out), b.z - sin * right + cos * (deep + out)];
          // Before that side, and not round the corner.
          const p = this.spot(x, z, need, 1.2, ([p0, q0]) => sin * (p0 - b.x) + cos * (q0 - b.z) > deep);
          if (p) return { id, kind: "building", x: p[0], z: p[1], look: [b.x + cos * right, b.z - sin * right] };
        }
    }
    return null;
  }
  /** A way between two doors, found once and kept: the same both ways round. */
  route(a: End, b: End, need: number, own: number): XZ[] | null {
    const key = `${a.x.toFixed(2)},${a.z.toFixed(2)}>${b.x.toFixed(2)},${b.z.toFixed(2)} ${need}`;
    const rev = `${b.x.toFixed(2)},${b.z.toFixed(2)}>${a.x.toFixed(2)},${a.z.toFixed(2)} ${need}`;
    if (this.found.has(key)) return this.found.get(key)!;
    if (this.found.has(rev)) {
      const r = this.found.get(rev);
      return r ? [...r].reverse() : null;
    }
    const net = this.nets.get(need);
    // Over the net; where it has no link, square by square. Not at all between two pieces of ground that don't
    // hang together (`joined`): those searches can't succeed.
    const t0 = performance.now();
    const joined = this.joined([a.x, a.z], [b.x, b.z], need);
    let cells = (joined && net?.way([a.x, a.z], [b.x, b.z], own + 1)) || null;
    const t1 = performance.now();
    this.spent.net += t1 - t0;
    // Square by square only between two places on the streets: from anywhere else there is no way.
    if (!cells && joined && this.street[cellOf(a.x, a.z)] && this.street[cellOf(b.x, b.z)]) {
      cells = this.way([a.x, a.z], [b.x, b.z], { need, own: own + 1, most: 40000 });
      this.spent.grid += performance.now() - t1;
      this.spent.grids++;
      if (cells) this.spent.found++;
      else if (!this.street[cellOf(a.x, a.z)] || !this.street[cellOf(b.x, b.z)]) this.spent.off++;
    }
    const t2 = performance.now();
    const out = cells && cells.length > 1 ? this.smooth(cells, need) : null;
    this.spent.smooth += performance.now() - t2;
    this.found.set(key, out);
    return out;
  }
  /** for each width, which piece of ground each square is in (`piecesOf`), made when first asked */
  private pieces = new Map<number, Int32Array>();
  /** Whether two points are on one piece of ground with `need` room: if not, there is no way between them. */
  joined(a: XZ, b: XZ, need: number) {
    let label = this.pieces.get(need);
    if (!label) this.pieces.set(need, (label = piecesOf(this.room, need)));
    const p = label[cellOf(...a)];
    return p !== 0 && p === label[cellOf(...b)];
  }
  /** For checks: where the time of finding ways goes. */
  spent = { net: 0, grid: 0, grids: 0, smooth: 0, found: 0, off: 0 };
  /** How many have a door as one of their ends already. */
  crowdAt(id: string) {
    return this.many.get(id) ?? 0;
  }
  noteAt(id: string) {
    this.many.set(id, this.crowdAt(id) + 1);
  }
}

// ── somebody the books send out ──────────────────────────────────────
/** Who carries something wide needs more room, before the doors as well. */
const WIDE_LOADS: ReadonlySet<Prop | null> = new Set(["yoke", "barrow", "glass_pane", "plank", "harp", "bench", "ladder"]);
const SLOW_LOADS: ReadonlySet<Prop | null> = new Set(["yoke", "barrow", "sack", "crate", "plank", "bench"]);
/**
 * The rules' words, for a code that no kind here shows: what they say is carried, and what is done at each end
 * as for the code they say it is like.
 */
export const books = (o: Out, w: Words): Kind => {
  const like = KINDS.find((k) => w.like && k.codes.includes(w.like) && k.folk.includes(o[4]));
  const prop = (p?: string | null) => (p && (PROPS as readonly string[]).includes(p) ? (p as Prop) : null);
  return {
    id: "books",
    codes: [o[3]],
    folk: [o[4]],
    from: ["*"],
    to: ["*"],
    say: w.go,
    back: w.back || w.go,
    out: prop(w.props?.[0]),
    home: prop(w.props?.[1]),
    here: like?.here ?? "wait",
    there: like?.there ?? "talk",
  };
};
/**
 * Somebody of the books on foot: the way between their two doors, and the steps of their round. Null where no
 * way is known between the two: they stay indoors rather than walk through a wall.
 */
export function walkerOf(ways: Ways, o: Out, day: Day, now: Now, n: number): Walker | null {
  const [key, from, to, code, folk] = o;
  const words = day.kinds[code];
  let k = kindOf(o, now, day.who?.[key]?.[4] ?? "") ?? (words ? books(o, words) : null);
  if (!k) return null;
  // In the rain whoever has a hand free holds an umbrella over it.
  if ((now.weather === "rain" || now.weather === "storm") && !k.weather && folk !== "fairy")
    k = { ...k, out: k.out ?? "umbrella", home: k.home ?? "umbrella" };
  const both = words ? words.both : !ONE_WAY.has(code);
  const wide = WIDE_LOADS.has(k.out) || WIDE_LOADS.has(k.home);
  const need = wide ? LOAD_WIDE : BODY_WIDE;
  const ta = BUILDING[to] ?? SPOT[to];
  const fa = BUILDING[from] ?? SPOT[from];
  if (!ta || !fa) return null;
  const a = ways.door(from, [ta.x, ta.z], need);
  let b = ways.door(to, [fa.x, fa.z], need);
  if (!a || !b) return null;
  // To see the train come in, some go up the round stair and wait on the platform (errands-deck.ts).
  let up = DECK.open && to === "station" && code === "train" && folk !== "fairy" && both && !wide ? onDeck(ways, key) : null;
  const door = b;
  if (up) b = { id: to, kind: "spot", x: up.foot[0], z: up.foot[1], look: [up.foot[0], up.foot[1]] };
  // Who comes to work or pick at the gardens works at a bed on the terraces.
  const bed = to === "gardens" && GARDEN_WORK.has(code) && folk !== "fairy" && !wide ? atBed(ways, key, code) : null;
  if (bed) {
    b = bed.end;
    k = { ...k, there: bed.act, hers: bed.prop };
  }
  // Something wide is carried edgeways where the way is narrow.
  const route = (p: End, q: End) => ways.route(p, q, need, hash(key) % 97) ?? (wide ? ways.route(p, q, BODY_WIDE, hash(key) % 97) : null);
  let cells = from === to ? [[a.x, a.z] as XZ] : route(a, b);
  // No way to the stair's foot: they see the train from the square, as the others.
  if (!cells && (up || bed)) {
    if (up) ways.onDeck.delete(up.slot);
    if (bed) ways.atBeds.delete(bed.n);
    [up, b] = [null, door];
    cells = route(a, b);
  }
  if (!cells) return null;
  // By a square, if it is hardly out of the way: that is where people meet and stop (PEOPLE.md, 6).
  let via: { id: string; s: number; p: XZ } | null = null;
  if (both && from !== to && !up && dice(hash(key) * 0.43) < 0.92) {
    const crow = Math.hypot(b.x - a.x, b.z - a.z);
    let best: { id: string; p: XZ; d: number } | null = null;
    for (const id of BUSY) {
      const s = SPOT[id];
      if (!s || id === from || id === to) continue;
      const out = Math.hypot(s.x - a.x, s.z - a.z) + Math.hypot(b.x - s.x, b.z - s.z);
      // Even somewhat out of the way: the empty lanes give their people to the squares (review 13); the
      // landing and the castle, off the ways most take, from farther.
      const far = id === "landing" || id === "castle" ? 3 : 1.9;
      if (out > crow * far + (far > 2 ? 36 : 18)) continue;
      // The square that has fewest so far, as long as it isn't much farther.
      const d = out + (ways.visits.get(id) ?? 0) * 0.35;
      if (best && d >= best.d) continue;
      const p = onSquare(ways, id, [(a.x + b.x) / 2, (a.z + b.z) / 2], hash(key));
      if (p) best = { id, p, d };
    }
    if (best) {
      const mid: End = { id: best.id, kind: "spot", x: best.p[0], z: best.p[1], look: [SPOT[best.id].x, SPOT[best.id].z] };
      const [one, two] = [route(a, mid), route(mid, b)];
      // They stop where the way there ends, which can be a step from the place asked for: not in one of the
      // nineteen.
      const end = one?.[one.length - 1];
      const free = end && !ways.kept.some((q) => Math.hypot(q[0] - end[0], q[1] - end[1]) < 0.9);
      if (one && two && free) {
        let s = 0;
        for (let i = 1; i < one.length; i++) s += Math.hypot(one[i][0] - one[i - 1][0], one[i][1] - one[i - 1][1]);
        cells = [...one, ...two.slice(1)];
        via = { id: best.id, s, p: one[one.length - 1] };
        ways.claimed.push(best.p);
        ways.visits.set(best.id, (ways.visits.get(best.id) ?? 0) + 1);
      }
    }
  }
  // Nobody stops in one of the nineteen standing before a door: they stop short of them.
  if (ways.kept.length) {
    // (Who goes up the stair keeps its foot: the stair is no place to stand.)
    const end = up ? cells : shortOf(cells, ways.kept);
    cells = shortOf([...end].reverse(), ways.kept).reverse();
    // The square's stop is counted from the start: from the new start, if the way was cut there.
    if (via) {
      const p = via.p;
      const i = cells.findIndex((c) => Math.abs(c[0] - p[0]) < 1e-6 && Math.abs(c[1] - p[1]) < 1e-6);
      let s = 0;
      for (let j = 1; j <= i; j++) s += Math.hypot(cells[j][0] - cells[j - 1][0], cells[j][1] - cells[j - 1][1]);
      via = i > 0 ? { ...via, s } : null;
    }
  }
  // No two points on one spot: a piece of no length has no way to face.
  const kept = cells.filter((p, i) => !i || Math.hypot(p[0] - cells[i - 1][0], p[1] - cells[i - 1][1]) > 0.02);
  const climb = up ? [...up.up, ...up.to(up.place)].map(([x, y, z]) => [x, z, y]) : [];
  // Their errand ends at their place on the platform, not at the stair's foot.
  if (up) {
    const [px, , pz] = up.places[up.place].at;
    b = { id: to, kind: "spot", x: px, z: pz, look: [px + Math.sin(up.face), pz + Math.cos(up.face)] };
  }
  const pts = pack([...onFloor(kept), ...climb]);
  const gone = lengths(pts);
  const long = gone[gone.length - 1];
  const speed =
    PACE[folk] *
    (0.92 + dice(hash(key) * 0.31) * 0.16) *
    (k.fast ?? 1) *
    (SLOW_LOADS.has(k.out) ? 0.88 : 1) *
    (k.child ? 0.92 : 1);
  // Who stays at one door faces it the whole time.
  const face = (e: End, i: number) => (long < 0.5 ? Math.atan2(a.look[0] - pts[0], a.look[1] - pts[1]) : Math.atan2(e.look[0] - pts[i], e.look[1] - pts[i + 1]));
  const [t0, t1] = stays(code, long / speed, n);
  const secs = Math.max(0.5, long / speed);
  const steps: Step[] = both
    ? [
        { go: false, s: 0, secs: t0, act: k.here, prop: k.tool ?? null, face: face(a, 0) },
        { go: true, a: 0, b: long, secs, prop: k.out },
        up
          ? { go: false, s: long, secs: t1, ...up.does, face: up.face, ...(up.seat ? { seat: up.seat } : {}) }
          : { go: false, s: long, secs: t1, act: k.there, prop: k.hers ?? null, face: face(b, pts.length - 3) },
        { go: true, a: long, b: 0, secs, prop: k.home },
      ]
    : [
        // Out of the door, there, and in at the other: then they stay in. The round begins again only after ten
        // to fifteen minutes, so that one trip of the books is one trip in the street, not the same again (A27).
        { go: false, s: 0, secs: 2.5, act: k.here, prop: k.out, face: face(a, 0), shown: [0, 1] },
        { go: true, a: 0, b: long, secs, prop: k.out },
        { go: false, s: long, secs: 2.5, act: k.there, prop: k.out, face: face(b, pts.length - 3), shown: [1, 0] },
        { go: false, s: long, secs: 600 + dice(n * 5.1) * 300, act: "wait", prop: null, face: face(b, pts.length - 3), shown: [0, 0] },
      ];
  ways.noteAt(from);
  ways.noteAt(to);
  // Where the square's stop falls, once the way is all known: not in one of the nineteen.
  const stopAt = via ? (gone.find((g) => g >= via!.s - 1e-3) ?? via.s) : 0;
  const there = via ? pointAt(pts, gone, stopAt) : null;
  if (there && ways.kept.some((q) => Math.hypot(q[0] - there[0], q[1] - there[2]) < 0.9)) via = null;
  if (via && both) {
    // The square's stop: a minute or so there, then on.
    const sq = SQUARES.find((x) => x.id === via!.id)!;
    const at = stopAt;
    const look = SPOT[via.id];
    const i = gone.findIndex((g) => g >= at - 1e-3);
    // The square is where they spend their time; at the far end they do what they came for and go.
    const stay = 110 + dice(n * 1.7) * 70;
    const out = steps[1] as Extract<Step, { go: true }>;
    steps.splice(
      1,
      1,
      { go: true, a: 0, b: at, secs: Math.max(0.5, at / speed), prop: out.prop },
      { go: false, s: at, secs: stay, act: sq.act, prop: out.prop, face: Math.atan2(look.x - pts[i * 3], look.z - pts[i * 3 + 1]) },
      { go: true, a: at, b: long, secs: Math.max(0.5, (long - at) / speed), prop: out.prop },
    );
    steps[0].secs = Math.max(15, steps[0].secs - stay);
    steps[4].secs = Math.max(30, steps[4].secs * 0.45);
  }
  return prepare({
    id: `out ${key}`,
    ...(up ? { deck: true } : {}),
    book: key,
    who: day.who?.[key],
    people: folk,
    child: !!k.child,
    kind: k.id,
    code,
    say: k.say,
    home: k.back,
    ends: [a, b],
    pts,
    gone,
    long,
    steps,
    round: steps.reduce((s, x) => s + x.secs, 0),
    phase: dice(hash(key) * 0.17 + 3),
    lag: 0,
    side: 0,
    speed,
    lead: `out ${key}`,
    flies: false,
    ...(via && both ? { on: { at: 2, there: 4, back: 5, says: SQUARES.find((x) => x.id === via!.id)!.says.replace("{sq}", `{${via.id}}`) } } : {}),
  });
}
/** The squares where those who pass stop a while, what they do there, and the line said of it then. */
export const SQUARES: readonly { id: string; act: Act; says: string }[] = [
  { id: "oddments", act: "look_up", says: "On the way to {b}, stops at {sq} to watch the great snail" },
  { id: "station", act: "look_up", says: "On the way to {b}, stops at {sq} to see the train come in" },
  { id: "orrery", act: "look_up", says: "On the way to {b}, stops under {sq} to watch the planets turn" },
  { id: "gardens", act: "listen", says: "On the way to {b}, stops in {sq} to listen to the bees" },
  { id: "landing", act: "point", says: "On the way to {b}, stops at {sq} to watch the skiffs come in" },
  { id: "court", act: "listen", says: "On the way to {b}, stops in {sq} to hear the fountain" },
  { id: "castle", act: "look_up", says: "On the way to {b}, stops before {sq} to look up at the keep" },
  { id: "teapot", act: "look_up", says: "On the way to {b}, stops by {sq} to see if the steam is up" },
  { id: "tree", act: "look_up", says: "On the way to {b}, stops under {sq} and looks up into it" },
  { id: "baths", act: "talk", says: "On the way to {b}, stops by {sq} to talk with somebody coming out" },
  { id: "kitchen", act: "talk", says: "On the way to {b}, stops by {sq} for the smell of the ovens" },
];
/** The six squares that should be the fullest (PEOPLE.md 6; the overall lead's review 13). */
export const BUSY = ["oddments", "station", "landing", "gardens", "castle", "court", "orrery"];
/** A place on a square, a little way in from its edge, on the side towards a point; null if none is free. */
function onSquare(ways: Ways, id: string, toward: XZ, salt: number): XZ | null {
  const s = SPOT[id];
  const [cx, cz, r0] = id === "castle" ? [CASTLE[0], CASTLE[1] + 12.6, 0.4] : [s.x, s.z, s.room || 3];
  const a0 = Math.atan2(toward[0] - cx, toward[1] - cz);
  for (let k = 0; k < 10; k++) {
    const a = a0 + (((salt + k * 5) % 11) / 11 - 0.5) * 2.2;
    const r = Math.min(13, r0 + 0.8 + ((salt + k * 3) % 7) * 0.5);
    const p: XZ = [cx + Math.sin(a) * r, cz + Math.cos(a) * r];
    // On the streets, not in a yard nobody gets into.
    if (!(ways.roomAt(...p) >= BODY_WIDE + 0.15) || !ways.street[cellOf(...p)]) continue;
    if (ways.claimed.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.9)) continue;
    return p;
  }
  return null;
}
/**
 * A way's points with the floor's height at each; where the floor between two of them bends away from the
 * straight line (from a terrace onto the hill behind it, over a hump), more points, every half unit.
 */
function onFloor(cells: readonly XZ[]): number[][] {
  const out: number[][] = [];
  cells.forEach(([x, z], i) => {
    const y = floorAt(x, z);
    if (i) {
      const [px, pz] = cells[i - 1];
      const py = out[out.length - 1][2];
      const n = Math.floor(Math.hypot(x - px, z - pz) / 0.5);
      const mid = (k: number): [number, number, number] => {
        const [u, v] = [px + ((x - px) * k) / n, pz + ((z - pz) * k) / n];
        return [u, v, floorAt(u, v)];
      };
      const bends = n > 1 && Array.from({ length: n - 1 }, (_, k) => mid(k + 1)).some(([, , f], k) => Math.abs(f - (py + ((y - py) * (k + 1)) / n)) > 0.1);
      if (bends)
        for (let k = 1; k < n; k++) {
          const p = mid(k);
          if (!Number.isNaN(p[2])) out.push(p);
        }
    }
    out.push([x, z, y]);
  });
  return out;
}
/** Who comes to the gardens for these works at a bed. */
const GARDEN_WORK = new Set(["work", "garden", "picking", "seeds", "pollen", "dew"]);
/** The places at the beds: along their backs and fronts, and at their ends; in the gardens' own directions. */
const AT_BEDS = BEDS.flatMap((b, i) => [
  // Behind the bed, half a unit from it (the terrace's back is 0.9 further); before it, between it and the
  // terrace's edge; at its two ends.
  ...[-2.2, -1.1, 0, 1.1, 2.2].flatMap((dx) => [[b.x + dx, b.z - 2.15, i], [b.x + dx, b.z + 2.25, i]]),
  [b.x - 3.25, b.z, i],
  [b.x + 3.25, b.z, i],
]);
/** A free place at one of the gardens' beds, facing it, and what is done there; null if none is free. */
function atBed(ways: Ways, key: string, code: string) {
  const h = hash(key);
  const n0 = AT_BEDS.length;
  for (let k = 0; k < n0; k++) {
    const n = (h + k * 11) % n0;
    if (ways.atBeds.has(n)) continue;
    const [lx, lz, i] = AT_BEDS[n];
    const [x, z] = fromGardens(lx, lz);
    if (!(ways.roomAt(x, z) >= BODY_WIDE * 0.8) || !ways.street[cellOf(x, z)]) continue;
    ways.atBeds.add(n);
    const look = fromGardens(BEDS[i].x, BEDS[i].z);
    const end: End = { id: "gardens", kind: "spot", x, z, look };
    const does: readonly (readonly [Act, Prop | null])[] =
      code === "picking"
        ? [["pluck", "basket"], ["kneel", "basket"], ["dig", "shovel"]]
        : [["kneel", null], ["prune", "pruners"], ["water", "watering_can"], ["dig", "shovel"], ["pluck", "basket"]];
    const [act, prop] = does[(h >> 4) % does.length];
    return { end, act, prop, n };
  }
  return null;
}
/** A free place on one of the station's platforms for somebody, and what they do there; null if all are taken. */
function onDeck(ways: Ways, key: string) {
  // Some of those who come to see the train, not all: the square below stays full.
  if (hash(key) % 5 > 1) return null;
  const all = deck().ways.flatMap((w, i) => (DECK.open[i] ? w.places.map((_, j) => [i, j] as const) : []));
  const n = all.length;
  for (let k = 0; k < n; k++) {
    const slot = (hash(key) + k * 7) % n;
    if (ways.onDeck.has(slot)) continue;
    const [wi, place] = all[slot];
    const w = deck().ways[wi];
    if (!(ways.roomAt(w.foot[0], w.foot[1]) >= BODY_WIDE)) continue;
    ways.onDeck.add(slot);
    const { face, seat } = w.places[place];
    const h = hash(key) >> 3;
    // Standing they wait, talk, look along the line or read; on a bench they sit or read.
    const does: { act: Act; prop: Prop | null } = seat
      ? h % 3 ? { act: "sit", prop: null } : { act: "read", prop: "book" }
      : ([{ act: "wait", prop: null }, { act: "peer", prop: null }, { act: "read", prop: "book" }, { act: "talk", prop: null }] as const)[h % 4];
    return { ...w, place, slot, face, seat, does };
  }
  return null;
}
/** A way that ends no nearer than 0.8 to any of `them`: cut back along itself, if that leaves some of it. */
function shortOf(cells: XZ[], them: readonly XZ[]): XZ[] {
  const near = (p: XZ) => them.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.8);
  const out = [...cells];
  while (out.length > 1 && near(out[out.length - 1])) {
    const [a, b] = [out[out.length - 2], out[out.length - 1]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let d = 0.25;
    for (; d < len; d += 0.25) {
      const p: XZ = [b[0] + ((a[0] - b[0]) * d) / len, b[1] + ((a[1] - b[1]) * d) / len];
      if (!near(p)) {
        out[out.length - 1] = p;
        return out;
      }
    }
    if (out.length === 2) return cells;
    out.pop();
  }
  return out;
}
/** One of the nineteen citizens, whom the page draws by name: their key has no house number in it. */
export const named = (o: Out) => o[3] === "citizen" || !/[.\d]/.test(o[0]);
/** How long somebody stays at each end, by the books' code: long enough to be doing it, not a turn and back. */
const STAY: Record<string, [number, number]> = {
  lunch: [150, 240], play: [120, 200], stroll: [120, 220], "shop.fun": [120, 200], choir: [90, 160],
  music: [100, 180], teach: [90, 160], round: [20, 40], post: [25, 45], message: [25, 45],
};
/** Here and there, in seconds; a round there and back lasts three minutes at least. */
export function stays(code: string, way: number, n: number): [number, number] {
  const [lo, hi] = STAY[code] ?? [60, 130];
  const there = lo + dice(n * 3.3 + 1) * (hi - lo);
  const here = Math.max(20 + dice(n * 7.7) * 25, 180 - there - 2 * way);
  return [here, there];
}
/** How big somebody is drawn in the street: the bodies are `STREET` times their own lengths. */
export const SIZE = STREET;
/** All the doors there are, for whoever wants to send somebody. */
export const DOORS: readonly string[] = [...BUILDINGS.map((b) => b.id), ...Object.keys(SPOT)];
export type { SkyWeather };
/** For checks: why somebody of the books has no way, in a word. */
export function whyNot(ways: Ways, o: Out): string {
  const [, from, to] = o;
  const fa = BUILDING[from] ?? SPOT[from];
  const ta = BUILDING[to] ?? SPOT[to];
  if (!fa || !ta) return `unknown ${!fa ? from : to}`;
  const a = ways.door(from, [ta.x, ta.z]);
  const b = ways.door(to, [fa.x, fa.z]);
  if (!a) return `no door at ${from} (${BUILDING[from]?.part ?? "place"})`;
  if (!b) return `no door at ${to} (${BUILDING[to]?.part ?? "place"})`;
  return ways.route(a, b, BODY_WIDE, 0) ? "has a way" : `no way ${from} > ${to}`;
}
