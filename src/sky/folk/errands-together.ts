/**
 * Doing things together (PEOPLE.md, 5): of those the books send out in the same hour, some meet. Who goes to the
 * same door at the same time is seen there with the others: a queue at a shop, a harpist with listeners, a
 * seller and a buyer who bargain, two who mend the same steps. Who goes from the same door to the same door goes
 * together: two carry one long thing between them, a teacher walks with a child, a human carries the parcel a
 * fairy brought and the fairy flies along and shows the way.
 *
 * Nobody is made up for it: every one of them is somebody of the books on their own errand; only their times are
 * set so that they are there together, and their places so that nobody stands in anybody else.
 */
import { SPOT, type XZ } from "../plan";
import { BODY_WIDE, pack, prepare, SQUARES, type Step, type Walker, type Ways } from "./errands";
import { cellOf, floorAt } from "./errands-floor";
import type { Act, Prop } from "./errands-kinds";
import { lengths3, type Air } from "./flight";

/** One kind of doing together: what it is called, and the line said of each who is part of it. */
export interface Doing {
  id: string;
  /** said of the first of them, and of the others: {a} and {b} are the ends, {lead} the first's name, {many} how many others */
  first: string;
  says: string;
  /** together on the way, not only at the place */
  moving?: boolean;
}
export const DOINGS: readonly Doing[] = [
  { id: "queue", first: "Is served at {b}, with {many} waiting behind", says: "Waits in the queue at {b}, {many} in front" },
  { id: "music", first: "Plays the harp at {b} for {many} who stopped to listen", says: "Stopped at {b} to listen to {lead} play the harp" },
  { id: "choir", first: "Sings in front of {b} with {many} others", says: "Sings with {lead} and the others in front of {b}" },
  { id: "bargain", first: "Sells at {b}, and bargains with {lead} over the price", says: "Bargains with {lead} over the price at {b}" },
  { id: "lunch", first: "Has lunch standing at {b} with {many} others", says: "Has lunch standing with {lead} at {b}" },
  { id: "pair", first: "Works at {b} with {lead} holding things", says: "Holds things for {lead} at {b}, and hands them up" },
  { id: "play", first: "Throws the ball to {many} others by {b}", says: "Plays catch with {lead} by {b}" },
  { id: "talk", first: "Stops to talk with {lead} by {b}", says: "Stops to talk with {lead} by {b}" },
  { id: "quarrel", first: "Quarrels with {lead} at {b} over whose cart was first", says: "Quarrels with {lead} at {b}: it was not their cart that was in the way" },
  { id: "lesson", first: "Shows {many} children something at {b}", says: "Is shown something by {lead} at {b}" },
  { id: "dew", first: "Brings the morning's dew to {lead} at {b}", says: "Takes the morning's dew from {lead} at {b}" },
  { id: "letter", first: "Hands a letter to {lead} at the door of {b}", says: "Takes a letter from {lead} at the door of {b}" },
  { id: "stars", first: "Shows {lead} where the planets stand, at {b}", says: "Is shown where the planets stand by {lead} at {b}" },
  { id: "watch", first: "Meets {lead} on the watch at {b}; they tell each other the news", says: "Meets {lead} on the watch at {b}; they tell each other the news" },
  { id: "help", first: "Points out the crate it could not lift to {lead}, at {b}", says: "Lifts down the crate {lead} could not carry, at {b}" },
  { id: "carry", first: "Carries one end of a long load from {a} to {b}, {lead} the other", says: "Carries the other end of {lead}'s long load from {a} to {b}", moving: true },
  { id: "along", first: "Walks with {lead} from {a} to {b}, talking all the way", says: "Walks with {lead} from {a} to {b}, talking all the way", moving: true },
  { id: "teach", first: "Walks with {lead} from {a} to {b}, naming the things they pass", says: "Walks with {lead} from {a} to {b} and is told the names of things", moving: true },
  { id: "guide", first: "Carries a parcel from {a} to {b} for {lead}, who flies along: it was too big for a fairy", says: "Flies along with {lead} from {a} to {b} and shows the way: the parcel was too big for it", moving: true },
];
const DOING = new Map(DOINGS.map((d) => [d.id, d]));
export interface Group {
  doing: string;
  at: string;
  members: Walker[];
}
/** What a member of a group does, and what is said of them while they are with the others. */
export interface Part {
  doing: string;
  /** with the names filled in except {a} and {b} */
  says: string;
  lead: string;
  moving: boolean;
}

const both = (w: Walker) => w.steps.length === 4 && w.steps[0].go === false && w.steps[2].go === false && !w.steps[0].shown;
const nameOf = (w: Walker) => w.who?.[0] ?? "somebody";
/** The four steps of a round there and back, with these times. */
function retime(w: Walker, here: number, there: number, actThere?: Act, propThere?: Prop | null) {
  const [h, , t, ] = w.steps as [Extract<Step, { go: false }>, Step, Extract<Step, { go: false }>, Step];
  const secs = Math.max(0.5, w.long / w.speed);
  w.steps = [
    { ...h, s: 0, secs: here },
    { go: true, a: 0, b: w.long, secs, prop: (w.steps[1] as Extract<Step, { go: true }>).prop },
    { ...t, s: w.long, secs: there, act: actThere ?? t.act, prop: propThere === undefined ? t.prop : propThere },
    { go: true, a: w.long, b: 0, secs, prop: (w.steps[3] as Extract<Step, { go: true }>).prop },
  ];
  w.round = w.steps.reduce((s, x) => s + x.secs, 0);
}
/** Whether one can go straight from the end of one's way to a place by the door. */
function fits(w: Walker, to: XZ, ways: Ways, most = 3): boolean {
  const n = w.pts.length;
  const [x, z] = [w.pts[n - 3], w.pts[n - 2]];
  const d = Math.hypot(to[0] - x, to[1] - z);
  return d < 0.05 || (d < most && (ways.nets.get(BODY_WIDE)?.least([x, z], to) ?? 0) >= BODY_WIDE && !!straight(x, z, to));
}
/**
 * A straight piece on the floor, every half unit, with the floor's height at each point; null where it would
 * cross a step higher than one walks up (a terrace's edge) or a floor that is none.
 */
function straight(x: number, z: number, to: XZ): number[][] | null {
  const n = Math.max(1, Math.ceil(Math.hypot(to[0] - x, to[1] - z) / 0.5));
  const out: number[][] = [];
  let last = floorAt(x, z);
  for (let k = 1; k <= n; k++) {
    const [u, v] = [x + ((to[0] - x) * k) / n, z + ((to[1] - z) * k) / n];
    const y = floorAt(u, v);
    if (Number.isNaN(y) || Math.abs(y - last) > 0.38) return null;
    out.push([u, v, y]);
    last = y;
  }
  return out;
}
/** The way, one more piece at its end: from the door to one's own place by it. */
function extend(w: Walker, to: XZ, ways: Ways): boolean {
  const n = w.pts.length;
  const [x, z] = [w.pts[n - 3], w.pts[n - 2]];
  if (Math.hypot(to[0] - x, to[1] - z) < 0.05) return true;
  if ((ways.nets.get(BODY_WIDE)?.least([x, z], to) ?? 0) < BODY_WIDE) return false;
  const more = straight(x, z, to);
  if (!more) return false;
  const pts = new Float32Array(n + more.length * 3);
  pts.set(w.pts);
  pts.set(more.flat(), n);
  w.pts = pts;
  // Lengths along the ground, as for anybody on foot.
  const gone = new Float32Array(pts.length / 3);
  for (let i = 1; i < gone.length; i++) gone[i] = gone[i - 1] + Math.hypot(pts[i * 3] - pts[i * 3 - 3], pts[i * 3 + 1] - pts[i * 3 - 2]);
  w.gone = gone;
  w.long = gone[gone.length - 1];
  return true;
}
/**
 * Sets everybody's times so that all of them are at the place together for `stay` seconds: one after the
 * other, two seconds apart, so that nobody comes or goes through anybody else.
 */
function meet(ms: Walker[], short: number, salt: number) {
  const n = ms.length;
  // Long enough to be seen doing it: a minute and a half at least.
  const stay = Math.max(90, short * 6);
  // All at one pace, so that the time between them stays the same all the way.
  const pace = Math.min(...ms.filter((w) => !w.flies).map((w) => w.speed));
  for (const w of ms) if (!w.flies) w.speed = pace;
  const ways = ms.map((w) => Math.max(0.5, w.long / w.speed));
  let R = Math.max(...ways.map((s) => 2 * s + stay + 4 * n + 6));
  // With a fairy among them, a round of 120, 240 or 480 seconds, as all fairies' rounds are (flight.ts).
  if (ms.some((w) => w.flies)) R = 120 * 2 ** Math.max(0, Math.ceil(Math.log2(R / 120)));
  const start = (salt % 997) / 997;
  for (const [i, w] of ms.entries()) {
    // The one whose place is farthest from the door comes first and the one at the door last; that one goes
    // first and the farthest last. So nobody passes anybody standing in their place.
    const mine = stay + 4 * i;
    const here = R - 2 * ways[i] - mine;
    retime(w, here, mine);
    w.phase = ((((here + ways[i] - 2 * (n - 1 - i)) / R - start) % 1) + 1) % 1;
  }
}
/** Places by a door: a line going out from it, or a ring round one who plays. */
function spots(ways: Ways, w: Walker, many: number, shape: "line" | "ring" | "pair"): XZ[] | null {
  const e = w.ends[1];
  let [ox, oz] = [e.x - e.look[0], e.z - e.look[1]];
  const l = Math.hypot(ox, oz) || 1;
  [ox, oz] = [ox / l, oz / l];
  const [sx, sz] = [oz, -ox];
  const out: XZ[] = [];
  for (let k = 0; k < many; k++) {
    let p: XZ;
    // A queue along the wall, away from the door: who comes walks along the street, not through it.
    if (shape === "line") p = [e.x + sx * k * 0.75 + ox * 0.1 * k, e.z + sz * k * 0.75 + oz * 0.1 * k];
    else if (shape === "pair") p = [e.x + sx * (k ? 0.45 : -0.45) + ox * 0.3, e.z + sz * (k ? 0.45 : -0.45) + oz * 0.3];
    else if (!k) p = [e.x, e.z];
    else {
      const a = (k - 1 - (many - 2) / 2) * 0.55;
      p = [e.x + (ox * Math.cos(a) + sx * Math.sin(a)) * 1.7, e.z + (oz * Math.cos(a) + sz * Math.sin(a)) * 1.7];
    }
    if (!(ways.roomAt(...p) >= BODY_WIDE)) return null;
    out.push(p);
  }
  return out;
}

/**
 * Finds who meets whom this hour and sets their times and places. Changes the walkers it groups; gives back the
 * groups, for the checks and for whoever wants to point at them.
 */
export function together(all: Walker[], ways: Ways, air: Air | null): Group[] {
  const groups: Group[] = [];
  const taken = new Set<Walker>();
  const join = (doing: string, at: string, ms: Walker[], parts: (w: Walker, i: number) => Partial<Part> | null) => {
    ms.forEach((w, i) => {
      const p = parts(w, i);
      const d = DOING.get(doing)!;
      const others = ms.length - 1;
      w.together = {
        doing,
        lead: ms[0].id,
        moving: !!d.moving,
        says: (p?.says ?? (i ? d.says : d.first)).replace("{lead}", nameOf(ms[i ? 0 : 1] ?? ms[0])).replace("{many}", String(i || others)),
      };
      taken.add(w);
    });
    groups.push({ doing, at, members: ms });
  };

  // ── at the same door at the same time ──
  const byTo = new Map<string, Walker[]>();
  // (Who waits on the station's platform waits there alone.)
  for (const w of all) if (both(w) && !w.deck) byTo.set(w.ends[1].id, [...(byTo.get(w.ends[1].id) ?? []), w]);
  const pick = (list: Walker[], ok: (w: Walker) => boolean, most: number) =>
    list.filter((w) => !taken.has(w) && ok(w)).slice(0, most);
  const code = (...c: string[]) => (w: Walker) => c.includes(w.code);
  const feet = (w: Walker) => !w.flies;
  for (const [at, list] of byTo) {
    if (list.length < 2) continue;
    const tryGroup = (doing: string, ms: Walker[], shape: "line" | "ring" | "pair", stay: number, acts: (i: number) => [Act, Prop | null]) => {
      if (ms.length < 2 || ms.some((w) => taken.has(w))) return false;
      const walkers = ms.filter(feet);
      // The places are by the door of the first who comes on foot.
      const places = walkers.length ? spots(ways, walkers[0], walkers.length, shape) : null;
      // All of them can get to their places, or none is sent.
      if (!places || !walkers.every((w, i) => fits(w, places[i], ways))) return false;
      walkers.forEach((w, i) => extend(w, places[i], ways));
      meet(ms, stay, at.length * 131 + ms.length);
      ms.forEach((w, i) => {
        const [act, prop] = acts(i);
        const s = w.steps[2] as Extract<Step, { go: false }>;
        s.act = act;
        if (prop !== undefined) s.prop = prop;
        // Turned to the first of them, or to the door.
        const e = places[0];
        const [x, z] = [w.pts[w.pts.length - 3], w.pts[w.pts.length - 2]];
        if (i && !w.flies) s.face = Math.atan2(e[0] - x, e[1] - z);
        prepare(w);
      });
      join(doing, at, ms, () => null);
      return true;
    };
    const music = pick(list, code("music"), 1);
    if (music.length) tryGroup("music", [...music, ...pick(list, (w) => feet(w) && w !== music[0], 4)], "ring", 18, (i) => (i ? ["listen", null] : ["play_harp", "harp"]));
    const choir = pick(list, code("choir"), 5);
    tryGroup("choir", choir, "ring", 16, () => ["sing", "book"]);
    const seller = pick(list, code("market"), 1);
    if (seller.length) tryGroup("bargain", [...seller, ...pick(list, (w) => feet(w) && w.code.startsWith("shop"), 1)], "pair", 14, (i) => (i ? ["argue", "bag"] : ["hawk", "tray"]));
    tryGroup("queue", pick(list, (w) => feet(w) && w.code === "shop.meal", 5), "line", 16, (i) => (i ? ["wait", "basket"] : ["take", "basket"]));
    tryGroup("lunch", pick(list, (w) => feet(w) && w.code === "lunch", 4), "ring", 14, () => ["eat", null]);
    const teach = pick(list, code("teach"), 1);
    if (teach.length) tryGroup("lesson", [...teach, ...pick(list, (w) => feet(w) && w.child, 3)], "ring", 15, (i) => (i ? ["listen", null] : ["teach", "chalk"]));
    for (const c of ["sweep", "mend", "trains", "wash", "water", "cart", "garden"])
      tryGroup("pair", pick(list, (w) => feet(w) && w.code === c, 2), "pair", 14, (i) => (i ? ["hand_up", null] : [c === "mend" ? "hammer" : c === "garden" ? "prune" : c === "sweep" ? "sweep" : "polish", null]));
    tryGroup("play", pick(list, (w) => feet(w) && w.code === "play", 4), "ring", 14, () => ["catch", "ball"]);
    const carts = pick(list, (w) => feet(w) && w.code === "cart", 1);
    if (carts.length) tryGroup("quarrel", [...carts, ...pick(list, (w) => feet(w) && w.people === "human" && w !== carts[0], 1)], "pair", 12, () => ["argue", null]);
    tryGroup("watch", pick(list, (w) => feet(w) && w.code === "round", 2), "pair", 12, () => ["talk", "lantern"]);
    tryGroup("talk", pick(list, (w) => feet(w) && w.code === "stroll", 2), "pair", 14, () => ["talk", null]);
    // A fairy and somebody on foot at the same door: it brings, they take.
    const fairy = (c: string[], doing: string, act: Act, prop: Prop) => {
      const f = pick(list, (w) => w.flies && c.includes(w.code), 1);
      const h = pick(list, feet, 1);
      if (f.length && h.length && air) tryGroup(doing, [f[0], h[0]], "pair", 10, (i) => (i ? ["take", prop] : [act, prop]));
    };
    fairy(["dew"], "dew", "give", "dew_flask");
    fairy(["post", "message"], "letter", "give", "letter");
    fairy(["fetch", "lift", "deliver"], "help", "point", "crate");
    const stars = pick(list, code("charts"), 1);
    const orrery = pick(list, (w) => w.flies && w.code === "orrery", 1);
    if (stars.length && orrery.length) tryGroup("stars", [stars[0], orrery[0]], "pair", 14, (i) => (i ? ["look_up", null] : ["point", "scroll"]));
  }

  // ── from the same door to the same door ──
  const byWay = new Map<string, Walker[]>();
  for (const w of all) if (!taken.has(w) && both(w) && !w.deck) byWay.set(`${w.ends[0].id}>${w.ends[1].id}`, [...(byWay.get(`${w.ends[0].id}>${w.ends[1].id}`) ?? []), w]);
  for (const [, list] of byWay) {
    const free = list.filter((w) => !taken.has(w));
    const lead = free.find((w) => !w.flies);
    if (!lead || free.length < 2) continue;
    const other = free.find((w) => w !== lead);
    if (!other) continue;
    const ms = [lead, other];
    if (other.flies) {
      // Over the head of the one who carries what it brought, low over the street.
      if (!air || !["deliver", "fetch", "lift"].includes(other.code)) continue;
      const pts: number[][] = [];
      for (let i = 0; i < lead.pts.length; i += 3) {
        const [x, z] = [lead.pts[i], lead.pts[i + 1]];
        const y = (Number.isNaN(lead.pts[i + 2]) ? 0 : lead.pts[i + 2]) + 2.1;
        if (!air.free(x, z, y, 0.3)) break;
        pts.push([x, z, y]);
      }
      if (pts.length * 3 !== lead.pts.length) continue;
      other.pts = pack(pts);
      other.gone = lengths3(other.pts);
      other.long = other.gone[other.gone.length - 1];
      other.speed = lead.speed;
      other.ends = lead.ends;
      // A round of 120, 240 or 480 seconds, as all fairies' rounds are (flight.ts).
      const R = 120 * 2 ** Math.max(0, Math.ceil(Math.log2(lead.round / 120)));
      lead.steps[0].secs += R - lead.round;
      lead.round = R;
      other.steps = lead.steps.map((s) => ({ ...s }));
      other.round = lead.round;
      other.phase = lead.phase;
      // The human carries the big parcel; the fairy flies with empty hands, pointing.
      (lead.steps[1] as Extract<Step, { go: true }>).prop = "big_parcel";
      (other.steps[1] as Extract<Step, { go: true }>).prop = null;
      prepare(other);
      prepare(lead);
      join("guide", lead.ends[1].id, [lead, other], () => null);
      continue;
    }
    const carry = ["cart", "deliver", "lift", "glass", "silk"].includes(lead.code) && lead.code === other.code;
    const teach = lead.code === "teach" && other.child;
    // Side by side where there is room for two, talking; else one behind the other.
    let wide = !carry;
    for (let i = 0; i < lead.pts.length && wide; i += 3) wide = ways.roomAt(lead.pts[i], lead.pts[i + 1]) >= BODY_WIDE + 0.55;
    const L = carry ? 1.9 : wide ? 0.15 : 0.9;
    if (lead.long < L * 3 + 2) continue;
    // Whoever goes first begins and turns back that far along: the other, so far behind, is at the doors.
    for (const s of lead.steps) {
      if (s.go) {
        if (s.a === 0) s.a = L;
        else s.b = L;
      } else if (s.s === 0) s.s = L;
    }
    Object.assign(other, {
      ...{ pts: lead.pts, gone: lead.gone, long: lead.long, ends: lead.ends, speed: lead.speed },
      ...{ round: lead.round, phase: lead.phase, steps: lead.steps.map((s) => ({ ...s })), lag: L, side: wide ? 0.5 : 0 },
    });
    if (carry) {
      // The load between them: both always the same way round, so neither walks into the other.
      lead.pair = -L / 2;
      other.pair = L / 2;
      for (const w of ms) for (const s of w.steps) if (s.go) s.prop = "bench";
    }
    prepare(lead);
    prepare(other);
    join(carry ? "carry" : teach ? "teach" : "along", lead.ends[1].id, ms, () => null);
  }
  return groups;
}

// ── a while at a square on the way ───────────────────────────────────
/**
 * Who passes a square on the way to the far end stops there a while, once each round; this is what makes the
 * squares fuller than the streets (PEOPLE.md, 6). Only those who do nothing with anybody else.
 */
export function linger(all: Walker[], kept: readonly XZ[] = []) {
  for (const w of all) {
    if (w.flies || w.deck || w.together || !both(w) || w.long < 12) continue;
    let best: { sq: (typeof SQUARES)[number]; s: number; d: number } | null = null;
    for (const sq of SQUARES) {
      const p = SPOTS_AT[sq.id];
      if (!p) continue;
      for (let i = 0; i < w.pts.length; i += 3) {
        const d = Math.hypot(w.pts[i] - p[0], w.pts[i + 1] - p[1]) - p[2];
        const s = w.gone[i / 3];
        // On the edge of the square, and not right at either door, nor in one of the nineteen.
        if (d < 3.5 && s > 4 && w.long - s > 4 && (!best || d < best.d)) {
          if (kept.some((q) => Math.hypot(q[0] - w.pts[i], q[1] - w.pts[i + 1]) < 0.9)) continue;
          best = { sq, s, d };
        }
      }
    }
    if (!best) continue;
    const [h, out, there, back] = w.steps as [Step, Extract<Step, { go: true }>, Step, Step];
    const stay = 20 + ((w.book.length * 37 + Math.round(best.s * 13)) % 25);
    const part = best.s / w.long;
    const look = SPOTS_AT[best.sq.id];
    const at = (s: number) => {
      let i = 0;
      while (i < w.gone.length - 1 && w.gone[i + 1] < s) i++;
      return [w.pts[i * 3], w.pts[i * 3 + 1]];
    };
    const [x, z] = at(best.s);
    w.steps = [
      h,
      { go: true, a: 0, b: best.s, secs: out.secs * part, prop: out.prop },
      { go: false, s: best.s, secs: stay, act: best.sq.act, prop: out.prop, face: Math.atan2(look[0] - x, look[1] - z) },
      { go: true, a: best.s, b: w.long, secs: out.secs * (1 - part), prop: out.prop },
      there,
      back,
    ];
    w.round += stay;
    w.on = { at: 2, there: 4, back: 5, says: best.sq.says.replace("{sq}", `{${best.sq.id}}`) };
    prepare(w);
  }
}
/** Where the squares are: middle and how far they reach. */
const SPOTS_AT: Record<string, [number, number, number]> = Object.fromEntries(
  Object.entries(SPOT).map(([id, s]) => [id, [s.x, s.z, s.room]]),
);

// ── on the squares ───────────────────────────────────────────────────
/** What somebody does who came to a square for its own sake, by square. */
const ON_SQUARE: Record<string, Act> = {
  oddments: "look_up", station: "wait", landing: "point", gardens: "listen", castle: "bow", orrery: "look_up",
  court: "listen", tree: "look_up", teapot: "look_up", baths: "talk", kitchen: "talk",
};
/**
 * Whoever the books send to a square spreads over it, each to a place of their own a little way from the edge,
 * instead of all standing at one spot; and does there what one does at that square.
 */
export function spread(all: Walker[], ways: Ways) {
  // Clear of each other, and of the nineteen.
  const used: XZ[] = [...ways.kept];
  for (const w of all) {
    const e = w.ends[1];
    const s = SPOT[e.id];
    if (w.flies || w.deck || w.together || !both(w) || e.kind !== "place" || !s || w.long < 3) continue;
    const a0 = Math.atan2(e.x - s.x, e.z - s.z);
    const salt = w.book.length * 17 + w.book.charCodeAt(w.book.length - 1);
    for (let k = 0; k < 8; k++) {
      const a = a0 + (((salt + k * 7) % 13) / 13 - 0.5) * 2.4;
      const r = (s.room || 3) + 0.8 + ((salt + k * 3) % 6) * 0.55;
      const p: XZ = [s.x + Math.sin(a) * r, s.z + Math.cos(a) * r];
      if (!(ways.roomAt(...p) >= BODY_WIDE + 0.1) || !ways.street[cellOf(...p)] || used.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.9)) continue;
      if (!fits(w, p, ways, 5.5)) continue;
      extend(w, p, ways);
      used.push(p);
      const there = w.steps[2] as Extract<Step, { go: false }>;
      there.s = w.long;
      // Unless their errand says what they do there already.
      if (["wait", "talk", "bow"].includes(there.act)) there.act = ON_SQUARE[e.id] ?? there.act;
      there.face = Math.atan2(s.x - p[0], s.z - p[1]);
      (w.steps[1] as Extract<Step, { go: true }>).b = w.long;
      (w.steps[3] as Extract<Step, { go: true }>).a = w.long;
      w.steps[1].secs = w.steps[3].secs = Math.max(0.5, w.long / w.speed);
      w.round = w.steps.reduce((x, y) => x + y.secs, 0);
      prepare(w);
      break;
    }
  }
}
