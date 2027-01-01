/** What the people of the books do in the streets on their errands: from the time alone, so nothing is kept. */
import { BUILDING } from "./register";
import { SPOT } from "./plan";
import {
  blend as mixPose,
  type Pose as Body,
} from "./folk/body";
import { streetPose } from "./folk/bodies";
import type { Look } from "./folk/look";
import { PROP_LIKE, type Hold, type Prop as Drawn } from "./folk/types";
import type { End, Walker, WhoRow } from "./folk/errands";
import type { Act as Does, People, Prop as Carried } from "./folk/errands-kinds";

// ── the people of the books, on their errands ────────────────────────
/** How each thing is carried on the way. */
export const HOLDS: Partial<Record<Carried, Hold>> = {
  ...{ yoke: "shoulder", tray: "head", barrow: "push", sack: "shoulder", plank: "shoulder" },
  ...{ ladder: "shoulder", rope: "shoulder", shovel: "shoulder", lamp_pole: "shoulder", spear: "up" },
  ...{ crate: "arms", basket: "arms", books: "arms", glass_pane: "arms", harp: "arms", bench: "end", bolt: "shoulder" },
  ...{ box: "arms", bundle: "arms", globe: "arms", seedlings: "arms", clock: "arms", kettle: "one" },
  ...{ umbrella: "up", lantern: "one", snuffer: "up", broom: "shoulder", big_parcel: "arms", rug: "shoulder" },
};
/** What the bodies draw for each thing, where it hasn't a drawing of its own yet. */
export const DRAWN: Partial<Record<Carried, Drawn>> = {
  ...(PROP_LIKE as Partial<Record<Carried, Drawn>>),
  ...{ books: "book", bundle: "sack", kettle: "pot", clock: "box", shoes: "bag", towel: "cloth" },
  ...{ cloak: "blanket", bottle: "jar", seedlings: "tray", spear: "staff", globe: "lamp", rope: "sack" },
  ...{ keys: "key", bell: "lamp", pie: "pot", posy: "flower", thread: "cloth", snuffer: "pole" },
  ...{ yoke: "bucket", big_parcel: "parcel", satchel: "satchel", dew_flask: "jar" },
};
const drawn = (p: Carried | null): Drawn | null =>
  p === null ? null : (DRAWN[p] ?? (p as unknown as Drawn));
/** Somebody of the books outdoors at one moment. */
export interface Out {
  id: string;
  /** the person's key in the rules' books, and what the books know of them: name, sex, life, build, trade, standing */
  book: string;
  who?: WhoRow;
  people: People;
  child: boolean;
  /** the floor under the feet; for a flyer in the air the middle of its body, for one that sits the top of its perch */
  x: number;
  y: number;
  z: number;
  face: number;
  move: "walk" | "stand" | "fly" | "hover" | "perch";
  /** what they stopped for, or null on the way */
  act: Does | null;
  /** what they have with them now, as the bodies draw it, and as the errand calls it */
  prop: Drawn | null;
  carries: Carried | null;
  hold: Hold;
  /** 0 inside a door, 1 out in the street: whoever the books send one way goes in at the end */
  shown: number;
  /** world units a second they walk at, and how far they have walked: the feet never slide */
  pace: number;
  walked: number;
  pose(look: Look): Body;
  /** what they are out for, in one line */
  say(name?: (id: string) => string | undefined): string;
}
const nearly = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const ease = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Which step of their round somebody is at, and how far into it. */
export const stepAt = (w: Walker, t: number): [number, number] => {
  let now = (((t / w.round + w.phase) % 1) + 1) % 1;
  now *= w.round;
  for (let i = 0; i < w.steps.length - 1; i++) {
    if (now < w.steps[i].secs) return [i, now];
    now -= w.steps[i].secs;
  }
  return [w.steps.length - 1, Math.min(now, w.steps[w.steps.length - 1].secs)];
};
const mine = (w: Walker, s: number) => Math.max(0, Math.min(w.long, s - w.lag));
/** How somebody stands who has something with them. */
const standing = (look: Look, prop: Carried | null, t: number, flies: boolean): Body =>
  flies
    ? streetPose(look, { kind: "fly", t, speed: 0, hold: prop ? (HOLDS[prop] ?? "one") : null })
    : prop
      ? streetPose(look, { kind: "step", cycle: 0, stride: 0.02, hold: HOLDS[prop] ?? "one" })
      : streetPose(look, { kind: "do", act: "stand", t });
const called = (e: End, name?: (id: string) => string | undefined) =>
  name?.(e.id) ?? BUILDING[e.id]?.name ?? (SPOT[e.id] ? `the ${e.id[0].toUpperCase()}${e.id.slice(1)}` : e.id);

/** One of the books outdoors at one moment: made for each of them every picture, so it keeps little and makes the rest when asked. */
class Seen implements Out {
  id: string;
  book: string;
  who?: WhoRow;
  people: People;
  child: boolean;
  pace: number;
  x = 0;
  y = 0;
  z = 0;
  face = 0;
  move: Out["move"] = "walk";
  act: Does | null = null;
  carries: Carried | null = null;
  prop: Drawn | null = null;
  hold: Hold = null;
  shown = 1;
  walked = 0;
  t = 0;
  i = 0;
  now = 0;
  slow = 0;
  /** the piece of the way they were on, the picture before */
  lo = 0;
  constructor(private w: Walker) {
    this.id = w.id;
    this.book = w.book;
    this.who = w.who;
    this.people = w.people;
    this.child = w.child;
    this.pace = w.speed;
  }
  say(name?: (id: string) => string | undefined) {
    const { w, i } = this;
    const [there, home] = w.on ? [w.on.there, w.on.back] : [2, 3];
    const own =
      w.on && i === w.on.at
        ? w.on.says
        : w.together && (w.together.moving ? i < home : i === there)
          ? w.together.says
          : i >= home
            ? w.home
            : w.say;
    return own
      .replace("{a}", called(w.ends[0], name))
      .replace("{b}", called(w.ends[1], name))
      .replace(/\{(\w+)\}/, (_, id: string) => called({ id, kind: "place", x: 0, z: 0, look: [0, 0] }, name));
  }
  pose(lk: Look): Body {
    const { w, t, i, now, slow } = this;
    const step = w.steps[i];
    if (step.go) {
      const go = w.flies
        ? streetPose(lk, { kind: "fly", t: t + w.phase * 9, speed: w.speed * (1 - slow * 0.8), hold: this.hold })
        : streetPose(lk, { kind: "walk", walked: this.walked, pace: w.speed, hold: this.hold });
      return slow > 0 ? mixPose(go, standing(lk, this.carries, t, w.flies), slow * slow) : go;
    }
    const was = w.steps[(i + w.steps.length - 1) % w.steps.length];
    const next = w.steps[(i + 1) % w.steps.length];
    const long = step.secs;
    const much = was.go || next.go ? ease(0, 0.5, now) * ease(long, long - 0.5, now) : 1;
    const does = w.flies
      ? this.move === "perch"
        ? streetPose(lk, { kind: "do", act: "perch", t: now, seat: 0 })
        : streetPose(lk, { kind: "fly", t: t + w.phase * 9, speed: 0 })
      : streetPose(lk, { kind: "do", act: step.act as never, t: now + w.phase * 7, ...(step.seat ? { seat: step.seat } : {}) });
    if (much >= 1) return does;
    const with_ = (now < long / 2 ? was : next).prop;
    return mixPose(standing(lk, with_, t, w.flies), does, much);
  }
}
/** Where somebody of the books is at time `t`, and what they do. A pure function of the time. */
export function outAt(w: Walker, t: number): Out {
  return fill(new Seen(w), w, t);
}
/** The same into one kept for them, so that a crowd of fifteen hundred makes nothing new each picture. */
export const keptFor = (w: Walker): Out => new Seen(w);
export function outInto(o: Out, w: Walker, t: number): Out {
  return fill(o as Seen, w, t);
}
const TURN = 0.3;
/** Where along the way `s` is: x, y and z into `o`, and the way it goes there, given back. No arrays made. */
function place(w: Walker, s: number, o: Seen): number {
  const gone = w.gone;
  const pts = w.pts;
  const heads = w.heads;
  const last = gone.length - 1;
  if (last < 1) {
    o.x = pts[0];
    o.y = pts[2];
    o.z = pts[1];
    return heads ? heads[0] : 0;
  }
  // From where they were the picture before: nearly always the same piece, or the next.
  let lo = o.lo < last ? o.lo : last - 1;
  if (gone[lo] > s || gone[lo + 1] < s) {
    if (lo + 2 <= last && gone[lo + 1] <= s && gone[lo + 2] >= s) lo++;
    else if (lo > 0 && gone[lo - 1] <= s && gone[lo] >= s) lo--;
    else {
      let hi = last;
      lo = 0;
      while (hi - lo > 1) {
        const m = (lo + hi) >> 1;
        if (gone[m] <= s) lo = m;
        else hi = m;
      }
    }
  }
  o.lo = lo;
  const hi = lo + 1;
  const span = gone[hi] - gone[lo] || 1;
  let f = (s - gone[lo]) / span;
  f = f < 0 ? 0 : f > 1 ? 1 : f;
  const a = lo * 3;
  const b = a + 3;
  const x = pts[a] + (pts[b] - pts[a]) * f;
  const z = pts[a + 1] + (pts[b + 1] - pts[a + 1]) * f;
  o.y = pts[a + 2] + (pts[b + 2] - pts[a + 2]) * f;
  // The way of the piece one is on; near a corner, over a few tenths, it turns to the next.
  let h = heads ? heads[lo] : 0;
  const own = w.segs ? w.segs[lo] : NaN;
  if (heads && own === own) {
    const from_ = s - gone[lo];
    const to = gone[hi] - s;
    // A piece too short for both turns: from the one corner's way to the other's, all along it.
    if (from_ < TURN && to < TURN && lo > 0 && hi < last) h = heads[lo] + nearly(heads[hi] - heads[lo]) * f;
    else if (from_ < TURN && lo > 0) {
      const k = from_ / TURN;
      h = heads[lo] + nearly(own - heads[lo]) * k * k * (3 - 2 * k);
    } else if (to < TURN && hi < last) {
      const k = to / TURN;
      h = heads[hi] + nearly(own - heads[hi]) * k * k * (3 - 2 * k);
    } else h = own;
  }
  if (w.side) {
    o.x = x - Math.cos(h) * w.side;
    o.z = z + Math.sin(h) * w.side;
  } else {
    o.x = x;
    o.z = z;
  }
  return h;
}
function fill(o: Seen, w: Walker, t: number): Seen {
  // Which step, and how far into it.
  const steps = w.steps;
  let now = t / w.round + w.phase;
  now = (now - Math.floor(now)) * w.round;
  let i = 0;
  const n = steps.length;
  for (; i < n - 1 && now >= steps[i].secs; i++) now -= steps[i].secs;
  const step = steps[i];
  if (now > step.secs) now = step.secs;
  o.t = t;
  o.i = i;
  o.now = now;
  if (step.go) {
    const secs = step.secs;
    // A soft start and a soft stop, over about one step each.
    const e = 0.5 / secs < 0.4 ? 0.5 / secs : 0.4;
    let k = now / secs;
    k = k < 0 ? 0 : k > 1 ? 1 : k;
    const r = k < e ? (k * k) / (2 * e) : k > 1 - e ? 1 - e - ((1 - k) * (1 - k)) / (2 * e) : k - e / 2;
    const edge = (k < 1 - k ? k : 1 - k) / e;
    o.slow = edge >= 1 ? 0 : 1 - edge;
    const own = mine(w, step.a + ((step.b - step.a) * r) / (1 - e));
    o.face = place(w, own, o) + (step.b < step.a ? Math.PI : 0);
    o.act = null;
    o.carries = step.prop;
    o.prop = drawn(step.prop);
    o.hold = w.pair ? "end" : step.prop ? (HOLDS[step.prop] ?? "one") : null;
    // Counted from where this way began, so a foot planted stays planted.
    const from_ = mine(w, step.a);
    o.walked = own > from_ ? own - from_ : from_ - own;
    o.move = w.flies ? "fly" : "walk";
    o.shown = 1;
    return o;
  }
  const was = steps[(i + n - 1) % n];
  const next = steps[(i + 1) % n];
  o.slow = 0;
  // Where one stands doesn't change while one stands there: worked out once.
  let at = w.stopAt;
  if (!at) at = w.stopAt = new Float32Array(n * 3).fill(NaN);
  if (at[i * 3] !== at[i * 3]) {
    place(w, was.go ? mine(w, was.b) : mine(w, step.s), o);
    at[i * 3] = o.x;
    at[i * 3 + 1] = o.y;
    at[i * 3 + 2] = o.z;
  } else {
    o.x = at[i * 3];
    o.y = at[i * 3 + 1];
    o.z = at[i * 3 + 2];
  }
  const turns = w.turns ? w.turns[i] : null;
  const long = step.secs;
  const turn = long / 4 < 0.7 ? long / 4 : 0.7;
  o.face = turns
    ? turns[0] + turns[2] * ease(0, turn, now) + turns[3] * ease(long - turn, long, now)
    : step.face;
  const busy = now > turn * 0.6 && now < long - turn * 0.6;
  // What they came with is put down when they begin, and what they take is taken up at the end.
  o.carries = busy ? step.prop : now < long / 2 ? was.prop : next.prop;
  o.prop = drawn(o.carries);
  o.hold = null;
  o.walked = 0;
  o.act = step.act;
  o.shown = step.shown ? step.shown[0] + (step.shown[1] - step.shown[0]) * ease(0.2, long - 0.2, now) : 1;
  o.move = w.flies ? (step.act === ("perch" as Does) ? "perch" : "hover") : "stand";
  return o;
}
