/**
 * Everybody outdoors has an errand one can see (section 14), made from the table of errands (`kinds.ts`) and the people
 * in the books (`rooms/names.ts`: each home's household, a place's staff). An errand is a loop from the person's own
 * door: out along the ways (`net.ts`) with what goes out, do what is done there, back with what comes back, do what is
 * done at the door, go in, and out again. Nobody appears or vanishes in the open: whoever starts or ends their hours does
 * it while inside (`index.ts` waits for the `in` step).
 *
 * Where somebody is at any moment is a pure function of time (`where`), so any moment can be drawn and checked without
 * keeping anything. The sentence is true both ways: `reason` on the way out and there, `back` on the way back.
 *
 * Named citizens (`CITIZENS`) are people of the books with an errand, a home, a job, a shift, two friends and a grudge.
 */
import { choose, dice, far, mix, TAU, type P3 } from "../base";
import { toWorld } from "../dragon";
import { longTableSeats } from "../fronts";
import { marketBuyer, marketStall, TOWN_PLACES } from "../tents";
import { townWay } from "./townway";
/** The tent towns' places by skin (rules lane, tents.ts). */
const PLACES = new Map(TOWN_PLACES.map((t) => [t.skin, t]));
import { HOMES, type HomeSpec } from "../homes";
import { fromSkin, ROCK, SKINS, type Skin } from "../plan";
import { STOP } from "../ropes";
import { householdOf, staffOf, type Person } from "../rooms/names";
import { act, going, type Act, type Pose } from "./acts";
import { HATCH_DOOR, hatchToAisle, seats, sectors, STAND, wayToSeat, type Seat } from "../stands";
import { diner, seatLift, showAt, SHOW, skinAt, SPOTS, standsUp, watcher, type Role } from "./arena";
import { lookFor, UNIT, type Calling, type Load, type Look } from "./folk";
import { GAIT, styled } from "./gait";
import { GOODS, KIND, KINDS, type KindId, type Row } from "./kinds";
import { LIFTS, SWINGS } from "./machines";
import { DOOR, distTo, ensureNet, from, groundOf, nearestOn, nodes, nodesOn, over, routeTo, WALK } from "./net";
import { BAKED_META, decode, inNode, loadBigAsync, loadBigSync, type BakedBig } from "./bake";
import { footing, skinPoint, skinY, stands } from "./roads";
import { FERRIES, ferryAt, POSTS, postAt } from "./post";
import { roomless } from "./room";
import { topAt } from "../strewn";

// ── steps ────────────────────────────────────────────────────────────
export interface Walk {
  kind: "walk";
  pts: P3[];
  /** distance gone at each point */
  cum: number[];
  speed: number;
  load: Load | null;
  hold: "both" | "one" | null;
  /** a side step from the middle line, as a share of the room there (two don't walk in each other) */
  side: number;
  dur: number;
  /** the skin under each point (its hide moves), and how far one may step off the middle line there */
  skins?: (Skin | null)[];
  room?: number[];
  /** a walk wholly on one skin */
  skin?: Skin;
}
export interface Do {
  kind: "do";
  act: Act;
  at: P3;
  face: number;
  dur: number;
  load: Load | null;
  one?: boolean;
  talks?: boolean;
  skin?: Skin;
  /** someone of the Skull's show (arena.ts): where they are and what they do comes from the show at that moment */
  role?: Role;
  /** a watcher in the stands, seated at `at`: the number that makes their temper their own */
  watch?: number;
  /** a guest at a table (its number), and how much higher than a chair the seat is (metres of the pose) */
  dine?: number;
  lift?: number;
}
/** Inside their own door: not drawn. */
export interface In {
  kind: "in";
  at: P3;
  dur: number;
}
export type Step = Walk | Do | In;
export type Kind = KindId | "spectator" | "guest" | "cook" | "worker" | "walker" | "fighter" | "judge" | "drummer" | "sweeper" | "trainee" | "trainer" | "runner" | "courting" | "hauler" | "seller" | "climber" | "poise" | "visit" | "messenger" | "stroller" | "shopper" | "child" | "sewer" | "greaser";
export interface Errand {
  /** the person's id in the books (`home:…/p1`, a place's `…/w3`), or the errand's own for those outside them */
  id: string;
  who: Look;
  /** a named citizen's name, or null */
  name: string | null;
  kind: Kind;
  /** what one sees, said plainly, on the way out and there; and on the way back */
  reason: string;
  back: string;
  /** where it begins and ends, in words */
  from: string;
  to: string;
  steps: Step[];
  period: number;
  /** seconds into the loop at time 0, so not everybody leaves at once */
  offset: number;
  /** the hours they are out: from, to (may wrap past midnight) */
  hours: [number, number];
  /** their door: the home's id in the register */
  home?: string;
  /** the walks (bridges, stairs) the way goes over */
  walks?: string[];
  /** walking in file: the first of the group's id, and the place in the file */
  group?: { lead: string; k: number };
  /** the first step of the way home (the sentence is `back` from it on) */
  turn?: number;
  /** a second errand of the same person in the evening, after the day's is over */
  evening?: boolean;
  /** waits for a courier or a skydray at one of its landings: the hands are busy while it is down */
  post?: { id: string; end: "a" | "b"; ferry?: boolean };
}
const walkOf = (pts: P3[], speed: number, load: Load | null, hold: Walk["hold"], side = 0, skins?: (Skin | null)[], room?: number[]): Walk => {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + far(pts[i], pts[i - 1]));
  return { kind: "walk", pts, cum, speed, load, hold, side, dur: Math.max(0.5, cum[cum.length - 1] / speed), skins, room };
};
/** Turned round from +z towards a point. */
const towards = (a: P3, b: P3) => Math.atan2(b[0] - a[0], b[2] - a[2]);
const SPEED = 0.62;
/** How a load is held: on the head or back (no hands), in one hand, or in both. */
const HOLD: Record<Load, Walk["hold"]> = {
  egg: "both", rope: "both", mallet: "one", plumb: "one", ladle: "one", pot: "both", lantern: "one", basket: null, bundle: null, barrel: "both", fish: "one",
  flag: "one", sticks: "one", paddle: "both", needle: "one", net: "one", pail: "one", tray: "both", book: "one", yoke: null, letter: "one", splint: "one",
  saw: "one", brush: "one", broom: "one", jar: "both", balls: "both", cushion: "one",
};
/** Names of creatures one can quarrel with (beasts.ts gives them bodies and perches). */
export const CREATURE_NAMES = ["Old Smoulder", "Mistress Gale", "Pockmark", "Cinders", "Lady Vane", "the drake Bothersome", "Grey Hesper", "Tallow"];

// ── words ────────────────────────────────────────────────────────────
const rockName = (id: string) => ROCK[id]?.name ?? `the ${ROCK[id]?.fam ?? "rock"} ${id.split("-")[1] ?? id}`;
const homeName = (h: HomeSpec) => (h.place ? h.place : h.skin ? `the tent on ${SKINS.find((s) => s.id === h.skin)?.name ?? h.skin}` : `${householdOf(h).name} on ${rockName(h.rock)}`);
const skinName = (s: Skin) => s.name;
const walkName = (id: string) => {
  const k = WALK.get(id)?.kind;
  return k === "rib street" ? "the street under the Ribs" : k === "wing bone" ? "the wing bone" : k === "jaw" ? "the lower jaw" : id.startsWith("bridge-") ? `bridge ${id.slice(7)}` : id;
};
const fill = (t: string, a: string, b: string, goods = "") => t.replace("{a}", a).replace("{b}", b).replace("{goods}", goods);

// ── where an errand goes ────────────────────────────────────────────
interface End {
  /** the node the way reaches, and the last stretch from it to the spot */
  node: number;
  spot: P3;
  last: { pts: P3[]; skins: (Skin | null)[]; room: number[] } | null;
  words: string;
  face?: number;
  skin?: Skin;
  /** a bridge, for counting */
  bridge?: string;
  /** an eggline stop */
  stop?: string;
  /** stops to watch the juggler */
  watch?: boolean;
}
/** The way of the egg (section 5): at each stop of the eggline, what its hands do by the door, and the words for it. */
const WORK: Record<string, { act: Act; load: Load | null; say: string; home: string }> = {
  listening: { act: "listen", load: null, say: "goes from {a} to {b} to press an ear to each shell: quick eggs go home to the nest today, still ones go on", home: "comes home from {b} to {a}, ears ringing with heartbeats" },
  candling: { act: "offer", load: "egg", say: "goes from {a} to {b} to turn eggs in the phoenix's light, so the yolk's shadow, storms and all, falls on the cliff opposite", home: "comes home from {b} to {a} after the candling" },
  exchange: { act: "stand", load: null, say: "goes from {a} to bid at {b} in total silence, by eyebrow", home: "comes home from {b} to {a}, richer or poorer by a sneeze" },
  kitchens: { act: "sell", load: "pot", say: "goes from {a} to {b} to crack still eggs by the hundred", home: "comes home from {b} to {a}, smelling of egg" },
  pans: { act: "sell", load: "ladle", say: "goes from {a} to {b} to keep the noon omelette going; it lasts until sunset", home: "comes home from {b} to {a}, the omelette handed on" },
  table: { act: "talk", load: "tray", say: "goes from {a} to {b} to share an egg: nobody cracks an egg alone", home: "comes home from {b} to {a}, fed and full of news" },
  kettlery: { act: "grease", load: "pot", say: "goes from {a} to {b} to hang copper vessels over the phoenix roosts", home: "comes home from {b} to {a}, singed" },
  steps: { act: "give", load: "pail", say: "goes from {a} to {b} to hand potions down the steps", home: "comes home from {b} to {a}, the potions handed down" },
  spells: { act: "haul", load: null, say: "goes from {a} to {b} to hold the rope round a volunteer's waist; the waiver is signed", home: "comes home from {b} to {a}; the volunteer came back, mostly" },
  shellworks: { act: "beat", load: "mallet", say: "goes from {a} to {b} to break shells for coin, panes and glaze", home: "comes home from {b} to {a}, white with shell dust" },
  ledges: { act: "give", load: "egg", say: "carries a warm egg in both hands from {a} to the eggline at {b}", home: "goes back from {b} to {a} with a fish for the bird" },
};
/** The home at each door node (filled when the errands are made, after the graph). */
const HOME_AT = new Map<number, HomeSpec>();
/** The door of an eggline stop's house: the home on the stop's rock nearest its mast. */
let STOP_DOOR: Record<string, { node: number; h: HomeSpec } | null> = {};
const doorsKnown = () => {
  for (const h of HOMES) {
    const i = DOOR.get(h.id);
    if (i !== undefined) HOME_AT.set(i, h);
  }
  STOP_DOOR = Object.fromEntries(
    Object.keys(STOP).map((id) => {
      const st = STOP[id];
      const on = HOMES.filter((h) => h.rock === st.rock && DOOR.has(h.id)).sort((a, b) => far(a.sill, st.at) - far(b.sill, st.at))[0];
      return [id, on ? { node: DOOR.get(on.id)!, h: on } : null];
    }),
  );
};
/**
 * The market of a skin, tight round its middle pole: a ring street (stalls round the pole facing out, and a ring of
 * stalls facing in across a narrow aisle), and four lanes out from it, a row of stalls on each side facing in, 1.3 apart,
 * with an aisle between them that buyers crowd. In the skin's own terms: `u` out along a lane, `v` across it.
 */
export const LANE = { from: 12, side: 2.1, every: 1.3, rings: [5.5, 10] };
const onHide = (s: Skin, x: number, z: number): P3 => [x, fromSkin(s, x, z).y, z];
const laneDir = (s: Skin, d: number) => s.face + Math.PI / 4 + (d * Math.PI) / 2;
const laneLength = (s: Skin) => Math.max(6, Math.min(44, Math.min(s.a, s.b) * 0.8 - LANE.from));
/** A point of lane `d`, `u` out from the middle and `v` across. */
export const lanePoint = (s: Skin, d: number, u: number, v: number): P3 => {
  const a = laneDir(s, d);
  return onHide(s, s.x + Math.cos(a) * u - Math.sin(a) * v, s.z + Math.sin(a) * u + Math.cos(a) * v);
};
const stallSlot = (s: Skin, j: number): { at: P3; face: number } => {
  // rules lane, 28 Dec: the stalls stand in small groups at angles (tents.ts marketGroups), not in two straight rows
  const grouped = marketStall(s, j);
  if (grouped) return grouped;
  for (const [r, out] of [[LANE.rings[0], true], [LANE.rings[1], false]] as const) {
    const many = Math.floor((2 * Math.PI * r) / LANE.every);
    if (j < many) {
      const a = (j / many) * Math.PI * 2;
      const at = onHide(s, s.x + Math.cos(a) * r, s.z + Math.sin(a) * r);
      const f = towards([s.x, at[1], s.z], at);
      return { at, face: out ? f : f + Math.PI };
    }
    j -= many;
  }
  const per = Math.floor(laneLength(s) / LANE.every);
  // Lane by lane in turn, both sides, from the ring outwards.
  const d = j % 4;
  const k = Math.floor(j / 4);
  if (k < per * 2) {
    const side = k % 2 ? 1 : -1;
    const u = LANE.from + Math.floor(k / 2) * LANE.every;
    const at = lanePoint(s, d, u, side * LANE.side);
    return { at, face: towards(at, lanePoint(s, d, u, 0)) };
  }
  const q = j * 0.7;
  const at = skinPoint(s, q, 0.7);
  return { at, face: towards(at, [s.x, at[1], s.z]) };
};
/** A buyer's spot in front of a stall: in a lane's aisle or the ring street, facing the stalls on one side. */
const buyerSpot = (s: Skin, n: number): { at: P3; face: number; lane: number; u: number; v: number } => {
  // before one of the grouped stalls (tents.ts), looking at its table
  if (s.use === "trade" || s.use === "food") {
    const b = marketBuyer(s, n);
    if (b) return { at: b.at, face: b.face, lane: 0, u: 0, v: 0 };
  }
  const lane = Math.floor(dice(n * 2.9) * 5);
  const side = dice(n + 0.4) < 0.5 ? -1 : 1;
  if (lane === 4) {
    const r = (LANE.rings[0] + LANE.rings[1]) / 2 + side * 0.7;
    const a = dice(n * 2.3 + 0.1) * Math.PI * 2;
    const at = onHide(s, s.x + Math.cos(a) * r, s.z + Math.sin(a) * r);
    const f = towards([s.x, at[1], s.z], at);
    return { at, face: side > 0 ? f : f + Math.PI, lane, u: a, v: r };
  }
  const u = LANE.from + dice(n * 3.7) * laneLength(s);
  const at = lanePoint(s, lane, u, side * 0.75);
  return { at, face: towards(at, lanePoint(s, lane, u, side * 3)), lane, u, v: side * 0.75 };
};
/** Where the juggler of Old Vermeil plays, between two lanes, and the ring of those who watch. */
const JUGGLER = (s: Skin): P3 => onHide(s, s.x + Math.cos(s.face) * 17, s.z + Math.sin(s.face) * 17);
/** How many already go to each place: no more than a few to one door, one spot. */
const crowd = new Map<string, number>();
const bump = (key: string) => crowd.set(key, (crowd.get(key) ?? 0) + 1);
const full = (key: string, most: number) => (crowd.get(key) ?? 0) >= most;
/**
 * A far end for a row, from the last search (`from(door)`): within the row's distance, not too crowded, chosen by `n`.
 * Bridges: those many walk over are taken first (`busy`), so a busy bridge has its menders and fishers too.
 */
const endFor = (row: Row, reach: number[], own: number, n: number, busy: Map<string, number>, only?: string, ownSkin?: string): End | null => {
  const [lo, hi] = row.far;
  const inRange = (i: number) => i !== own && distTo(i) >= lo && distTo(i) <= hi;
  const pick = <T>(list: T[], k = 0) => (list.length ? list[Math.floor(dice(n * 1.37 + k) * list.length) % list.length] : null);
  const to = row.to;
  if ("home" in to) {
    const list = reach.filter((i) => inRange(i) && HOME_AT.has(i) && to.home.includes(HOME_AT.get(i)!.build) && !full(`door ${i}`, 3));
    const i = pick(list);
    if (i === null) return null;
    bump(`door ${i}`);
    return { node: i, spot: nodes[i].at, last: null, words: homeName(HOME_AT.get(i)!) };
  }
  if ("place" in to) {
    const list = reach.filter((i) => inRange(i) && HOME_AT.get(i)?.place && !full(`door ${i}`, 4));
    const i = pick(list);
    if (i === null) return null;
    bump(`door ${i}`);
    return { node: i, spot: nodes[i].at, last: null, words: HOME_AT.get(i)!.place! };
  }
  if ("stop" in to) {
    const list = to.stop.map((s) => ({ s, d: STOP_DOOR[s] })).filter((x) => x.d && inRange(x.d.node) && !full(`stop ${x.s}`, 14));
    const x = pick(list);
    if (!x || !x.d) return null;
    bump(`stop ${x.s}`);
    return { node: x.d.node, spot: nodes[x.d.node].at, last: null, words: STOP[x.s].name, stop: x.s };
  }
  if ("skin" in to) {
    // A node on a skin of that use that the search reached, then a spot on the hide.
    const skins = SKINS.filter((s) => to.skin.includes(s.use) && (!ownSkin || s.id === ownSkin));
    // The central market draws the most: Old Vermeil six times, the other great skins twice.
    const opts: { s: Skin; i: number }[] = [];
    for (const s of skins) {
      const w = s.id === "vermeil" || (s.id === "bellyful" && (row.id === "supper" || row.id === "lanterns")) ? 6 : s.a > 45 ? 2 : 1;
      for (const i of nodesOn(`skin ${s.id}`)) if (i === own ? ownSkin : inRange(i)) for (let k = 0; k < w; k++) opts.push({ s, i });
    }
    const o = pick(opts);
    if (!o) return null;
    const isMarket = o.s.use === "trade" || o.s.use === "food";
    let spot: P3;
    let face: number | undefined;
    if (isMarket && row.id === "stall") {
      // A stall in the rows of the market, the next free one.
      const j = crowd.get(`stall ${o.s.id}`) ?? 0;
      bump(`stall ${o.s.id}`);
      ({ at: spot, face } = stallSlot(o.s, j));
    } else if (isMarket && (row.id === "supper" || row.id === "lanterns")) {
      ({ at: spot, face } = buyerSpot(o.s, n));
    } else if (isMarket && row.id === "buyer") {
      // On Old Vermeil one in six stops to watch the juggler, in a ring round them; the rest buy in the lanes.
      const ring = crowd.get(`watch ${o.s.id}`) ?? 0;
      if (o.s.id === "vermeil" && ring < 14 && dice(n + 0.93) < 0.18) {
        bump(`watch ${o.s.id}`);
        const j = JUGGLER(o.s);
        const a = (ring / 14) * Math.PI * 2;
        const r = 2.1 + (ring % 2) * 0.7;
        spot = onHide(o.s, j[0] + Math.cos(a) * r, j[2] + Math.sin(a) * r);
        face = towards(spot, j);
        return { node: o.i, spot, last: over(`skin ${o.s.id}`, nodes[o.i].at, spot), words: skinName(o.s), skin: o.s, face, watch: true };
      }
      ({ at: spot, face } = buyerSpot(o.s, n));
    } else if (isMarket && row.id === "juggler") {
      spot = JUGGLER(o.s);
      face = o.s.face + Math.PI;
    } else {
      // On the rim walk (kept free of tents from k 0.89), or in the town: on one of its lanes or squares (tents.ts).
      const q = dice(n * 2.3 + 0.1) * Math.PI * 2;
      const town = PLACES.get(o.s.id);
      if (to.rim || !town) {
        const k = to.rim ? 0.93 : 0.18 + 0.66 * Math.sqrt(dice(n * 3.1 + 0.2));
        spot = skinPoint(o.s, q, k);
        face = to.rim ? towards(spot, [o.s.x, spot[1], o.s.z]) + Math.PI : undefined;
      } else if (town.squares.length && dice(n + 0.61) < 0.35) {
        const sq = town.squares[Math.floor(dice(n * 1.7 + 0.3) * town.squares.length)];
        const r = sq.r * 0.6 * Math.sqrt(dice(n + 0.8));
        spot = onHide(o.s, sq.at[0] + Math.cos(q) * r, sq.at[2] + Math.sin(q) * r);
      } else {
        const lane = town.lanes[Math.floor(dice(n * 1.3 + 0.7) * town.lanes.length)];
        const p = lane.pts[Math.floor(dice(n * 2.9 + 0.2) * lane.pts.length)];
        spot = onHide(o.s, p[0], p[2]);
      }
    }
    const last = over(`skin ${o.s.id}`, nodes[o.i].at, spot);
    if (!last) return null;
    return { node: o.i, spot, last, words: skinName(o.s), skin: o.s, face };
  }
  // A spot along one walk: a bridge (busy first), or a named walk.
  const want = "walk" in to ? (id: string) => id === to.walk || WALK.get(id)?.kind === to.walk : (id: string) => id.startsWith("bridge-");
  const ends = reach.filter((i) => (only ? true : inRange(i)) && /@[01]$/.test(nodes[i].id) && want(nodes[i].id.slice(0, -2)) && (!only || nodes[i].id.slice(0, -2) === only));
  if (!ends.length) return null;
  let i = ends[0];
  if ("bridge" in to && !only) {
    // The busiest bridge in reach that still has room for one more at work.
    let best = -1;
    for (const e of ends) {
      const id = nodes[e].id.slice(0, -2);
      const score = (busy.get(id) ?? 0) * (0.6 + dice(n + e * 0.01)) - (crowd.get(`walk ${id}`) ?? 0) * 3;
      if (score > best && (only || !full(`walk ${id}`, 7))) (best = score), (i = e);
    }
    if (best < 0) return null;
  } else i = pick(ends)!;
  const id = nodes[i].id.slice(0, -2);
  const w = WALK.get(id)!;
  bump(`walk ${id}`);
  const fromEnd = nodes[i].id.endsWith("@0") ? 0 : w.pts.length - 1;
  // Somewhere along its middle half, a little to one side.
  const k = Math.round(mix(0.25, 0.75, dice(n * 1.9 + 0.4)) * (w.pts.length - 1));
  const lo_ = Math.min(fromEnd, k);
  const hi_ = Math.max(fromEnd, k);
  const run = w.pts.slice(lo_, hi_ + 1).map((p): P3 => [p[0], p[1], p[2]]);
  if (fromEnd > k) run.reverse();
  const toEnd = far(nodes[i].at, run[0]) > 0.05 ? [nodes[i].at, ...run] : run;
  const room = Math.max(0, w.wide / 2 - 0.45);
  const spot = toEnd[toEnd.length - 1];
  const prev = toEnd[Math.max(0, toEnd.length - 2)];
  // Off the middle to one side, facing the rail: to splice it, fish over it, read its knots.
  const side = (dice(n + 0.77) < 0.5 ? -1 : 1) * room * 0.8;
  const ang = towards(prev, spot);
  const off: P3 = [spot[0] - Math.cos(ang) * side, spot[1], spot[2] + Math.sin(ang) * side];
  return {
    node: i, spot: off, last: { pts: [...toEnd, off], skins: [...toEnd, off].map(() => null), room: [...toEnd.map(() => room), 0] },
    // Facing the rail (to fish over it, splice it, read its knots), or a seller facing the way, the stall before them.
    words: walkName(id), face: ang + (side > 0 ? -Math.PI / 2 : Math.PI / 2) + (row.there === "sell" ? Math.PI : 0), bridge: id.startsWith("bridge-") ? id : undefined,
  };
};

// ── the loop ─────────────────────────────────────────────────────────
const periodOf = (steps: Step[]) => steps.reduce((s, x) => s + x.dur, 0);
interface Made {
  steps: Step[];
  walks: string[];
  /** the first step of the way home */
  turn: number;
}
/** A companion's loop made as long as the first's, by the time inside: so the file keeps its gaps loop after loop. */
const sameLength = (m: Made, period: number) => {
  const inside = m.steps[m.steps.length - 1];
  inside.dur = Math.max(1, inside.dur + period - periodOf(m.steps));
  return m;
};
/** Out from the door to the end, the act there, back, the act at the door, and in. */
const loopOf = (row: Row, _door: number, end: End, n: number, side: number, stay: number, member = 0): Made | null => {
  const r = routeTo(end.node);
  if (!r) return null;
  const pts = [...r.pts];
  const skins = [...r.skins];
  const room = [...r.room];
  if (end.last)
    for (let k = 0; k < end.last.pts.length; k++) {
      if (far(end.last.pts[k], pts[pts.length - 1]) < 0.05) continue;
      pts.push(end.last.pts[k]);
      skins.push(end.last.skins[k]);
      room.push(end.last.room[k]);
    }
  if (pts.length < 2) return null;
  // In file: each of a group stands a little to the side of the first at the far end.
  const spot0 = pts[pts.length - 1];
  const prev = pts[Math.max(0, pts.length - 2)];
  const ang = towards(prev, spot0);
  // Each of a group stands 0.9 to the side of the first, the next pair farther, across the way they came.
  const lat = member ? (member % 2 ? 1 : -1) * (0.9 + 0.62 * (Math.ceil(member / 2) - 1)) : 0;
  let spot: P3 = spot0;
  const door0 = pts[0];
  let lateOut = 0;
  let lateBack = 0;
  if (member) {
    // Each of a group waits a step to the side of the first, at their door and at the far end, and joins the way a
    // little out from it, so nobody of the file passes through the spot where another stands.
    const cumTo = (i: number) => {
      let d = 0;
      for (let j = 1; j <= i; j++) d += far(pts[j], pts[j - 1]);
      return d;
    };
    const total = cumTo(pts.length - 1);
    let a = 1;
    while (a < pts.length - 2 && cumTo(a) < 1.6) a++;
    let b = pts.length - 2;
    while (b > a && total - cumTo(b) < 1.6) b--;
    const ang0 = towards(pts[0], pts[a]);
    const at: P3 = [door0[0] - Math.cos(ang0) * lat, door0[1], door0[2] + Math.sin(ang0) * lat];
    const angB = towards(pts[b], spot0);
    spot = [spot0[0] - Math.cos(angB) * lat, spot0[1], spot0[2] + Math.sin(angB) * lat];
    const keep = [a, b] as const;
    // How much sooner than the first this one reaches the shared way, and leaves it: made up by waiting a moment, so
    // the gap in the file stays as it was.
    // It sets off when the first is past the point where it joins the way, so their paths never cross by the door;
    // at the far end it stands until the first, going home, is past the point where it leaves the way.
    const v = SPEED * row.speed;
    lateOut = cumTo(a) / v + 2;
    const arrive = lateOut + (far(at, pts[a]) + cumTo(b) - cumTo(a) + far(pts[b], spot)) / v;
    const firstAtB = total / v + stay + (total - cumTo(b)) / v;
    lateBack = Math.max(1, firstAtB + 2 - arrive - far(spot, pts[b]) / v);
    pts.splice(0, pts.length, at, ...pts.slice(keep[0], keep[1] + 1), spot);
    skins.splice(0, skins.length, skins[0], ...skins.slice(keep[0], keep[1] + 1), skins[skins.length - 1]);
    room.splice(0, room.length, 0, ...room.slice(keep[0], keep[1] + 1), 0);
  }
  const speed = SPEED * row.speed;
  const door = pts[0];
  const homeFace = towards(pts[Math.min(2, pts.length - 1)], door);
  const out = walkOf(pts, speed, row.out, row.out ? HOLD[row.out] : null, side, skins, room);
  const back = walkOf([...pts].reverse(), speed, row.back, row.back ? HOLD[row.back] : null, side, [...skins].reverse(), [...room].reverse());
  const skin = end.skin ?? skins[skins.length - 1] ?? undefined;
  const there: Do = {
    kind: "do", act: row.there, at: spot, face: end.face ?? ang, dur: stay, load: row.there === "give" || row.there === "sell" ? row.out : row.back,
    one: (row.there === "give" ? row.out : row.back) ? HOLD[(row.there === "give" ? row.out : row.back)!] === "one" : false, talks: row.there === "talk" || row.there === "sell", skin: skin ?? undefined,
  };
  const here: Do = { kind: "do", act: row.here, at: door, face: homeFace, dur: 4 + dice(n + 0.6) * 4, load: row.back, one: row.back ? HOLD[row.back] === "one" : false, talks: row.here === "talk" };
  const inside: In = { kind: "in", at: door0, dur: 20 + dice(n + 0.8) * 70 };
  // A buyer on a skin goes round the stalls: three of them, haggling at each, then home from the first.
  if ((row.id === "buyer" || row.id === "supper" || row.id === "lanterns") && end.skin && !end.watch && (end.skin.use === "trade" || end.skin.use === "food")) {
    const sk = end.skin;
    const f = sk.id;
    // Along the same aisle, a few stalls on, then a few back the other way, at the stalls on either side.
    const along = (du: number, side: number): P3 => {
      const a = Math.atan2(spot[2] - sk.z, spot[0] - sk.x);
      const r = Math.hypot(spot[0] - sk.x, spot[2] - sk.z);
      if (r < LANE.rings[1] + 1) {
        const a2 = a + du / Math.max(4, r);
        const r2 = (LANE.rings[0] + LANE.rings[1]) / 2 + side * 0.7;
        return onHide(sk, sk.x + Math.cos(a2) * r2, sk.z + Math.sin(a2) * r2);
      }
      // the lane this spot is in
      let d = 0;
      for (let k = 1; k < 4; k++) if (Math.abs(Math.sin(a - laneDir(sk, k))) < Math.abs(Math.sin(a - laneDir(sk, d))) && Math.cos(a - laneDir(sk, k)) > 0) d = k;
      const u = Math.max(LANE.from, Math.min(LANE.from + laneLength(sk), r + du));
      return lanePoint(sk, d, u, side * 0.75);
    };
    const round: P3[] = [spot, along(2.6 + dice(n + 1.1) * 3, -1), along(-1.5 - dice(n + 1.2) * 3, 1)];
    const legs: Step[] = [];
    for (let j = 0; j < 3; j++) {
      const a = round[j];
      const b = round[(j + 1) % 3];
      const next = round[(j + 2) % 3];
      legs.push({ kind: "do", act: row.id === "lanterns" ? "grease" : j === 1 ? "point" : "talk", at: a, face: j === 0 ? there.face : towards(a, next), dur: stay * (j === 0 ? 0.6 : 0.8), load: j === 0 ? row.out : row.back, talks: j !== 1, skin: sk });
      const w = over(`skin ${f}`, a, b);
      if (!w) return { steps: [out, there, back, here, inside], walks: r.walks, turn: 2 };
      legs.push(walkOf(w.pts, speed * 0.8, row.back, row.back ? HOLD[row.back] : null, side, w.skins, w.room));
    }
    return { steps: [out, ...legs, back, here, inside], walks: r.walks, turn: 1 + legs.length };
  }
  if (member) {
    const wait = (at: P3, dur: number, face: number, load: Load | null): Do => ({ kind: "do", act: "wait", at, face, dur: Math.max(0.05, dur), load, skin: skin ?? undefined });
    there.dur = lateBack;
    return { steps: [wait(door, lateOut, towards(door, pts[1]), row.out), out, there, back, here, inside], walks: r.walks, turn: 3 };
  }
  return { steps: [out, there, back, here, inside], walks: r.walks, turn: 2 };
};

// ── who goes out ─────────────────────────────────────────────────────
/** The callings, from the register's word for them. */
const rowsFor = (p: Person, h: HomeSpec, count: Map<KindId, number>): Row[] => {
  const fits = KINDS.filter((r) => (r.child ? p.age === "child" : p.age !== "child") && (r.who === "any" || r.who.includes(p.calling)) && (!r.from || r.from.includes(h.build)) && (count.get(r.id) ?? 0) < r.most);
  // The jobs of the books first, then the rarest kinds (those with fewest made of their most), then by dice.
  return fits
    .map((r) => ({ r, w: (r.jobs?.includes(p.job) ? 4 : 1) * (1.2 - (count.get(r.id) ?? 0) / r.most) * (0.4 + dice((h.seedSill ?? h.sill)[0] * 0.13 + p.id.length + r.id.length * 0.7)) }))
    .sort((a, b) => b.w - a.w)
    .map((x) => x.r);
};
/** The hours someone keeps for a row: the row's, a little different for each, and turned round for night hands. */
const hoursFor = (row: Row, p: Person, n: number, use?: string): [number, number] => {
  const j = dice(n + 0.33);
  // Night hands: runners, lamplighters, fishers of the fog, porters, and the food stalls of Bellyful (food, day and night).
  const night = p.shift === "night" && (["letters", "lamps", "fisher", "drums", "porter", "water"].includes(row.id) || (row.id === "stall" && use === "food"));
  if (night) return row.id === "lamps" ? [17 + j, 1 + j * 2] : [18.5 + j, 3 + j * 2];
  return [row.hours[0] + j * 1.2, row.hours[1] - (1 - j) * 1.2];
};
export interface Citizen {
  name: string;
  calling: Calling;
  /** their home's id in the register (`homes.ts`), and where it is */
  home: string;
  homePlace: string;
  homeId: string;
  job: string;
  shift: [number, number];
  friends: [string, string];
  grudge: string;
  errand: Errand;
}
/** Dragons sitting on The Apron, each courted by a young rider standing a little off; beasts.ts draws them. */
export const COURTED: { name: string; at: P3; face: number; rider: P3; skin: Skin }[] = (() => {
  const s = SKINS.find((k) => k.id === "apron");
  if (!s) return [];
  return ["Brisket", "Old Thunder-in-the-Ear", "Pellinore's Nan", "Squall"].map((name, i) => {
    const q = 0.6 + i * 1.5;
    const at = skinPoint(s, q, 0.45);
    const rider = skinPoint(s, q + 0.18, 0.5);
    return { name, at, face: q * 2 + 1, rider, skin: s };
  });
})();

// ── where somebody is ────────────────────────────────────────────────
/** Whether an errand's hours are the afternoon show's (else the morning's training). */
const isShow = (h: [number, number]) => h[0] >= 12;
export const isOut = (e: Errand, hour: number) => {
  const [a, b] = e.hours;
  const h = ((hour % 24) + 24) % 24;
  return a <= b ? h >= a && h < b : h >= a || h < b;
};
export interface Now {
  at: P3;
  face: number;
  pose: Pose;
  load: Load | null;
  one: boolean;
  talks: boolean;
  /** walking: the cycle of the gait; standing: null */
  step: number | null;
  /** which step of the loop, and how far into it (0..1) */
  i: number;
  f: number;
  /** inside their door: not drawn */
  hidden: boolean;
  /** on the way back (the sentence is `back`) */
  homeward: boolean;
  /** the head turned from the body's facing (a watcher following the fight) */
  turn?: number;
  /** sitting (far off the body is drawn low, without legs) */
  seated?: boolean;
}
const STILL: Pose = act("stand", 0);
/** Is the courier or ferry of a keeper down at their end at time `t`? */
const POST_BY = new Map(POSTS.map((p) => [p.id, p]));
const FERRY_BY = new Map(FERRIES.map((f) => [f.id, f]));
export const landed = (p: NonNullable<Errand["post"]>, t: number) =>
  p.ferry ? ferryAt(FERRY_BY.get(p.id)!, t).down === p.end : postAt(POST_BY.get(p.id)!, t).down === p.end;
/**
 * Whether someone is drawn this picture, given whether they were last picture and whether their hours say they should
 * be out: the change waits until they are inside their door, so nobody appears or vanishes in the open. After a jump in
 * time (the first picture, the hour moved by hand) it happens at once, as a cut.
 */
export const nextShown = (e: Errand, shown: boolean, want: boolean, t: number, jump: boolean) =>
  shown === want || jump || !e.steps.some((s) => s.kind === "in") || where(e, t, false).hidden ? want : shown;
/** What is said of someone at time `t`: the way out and there, or the way back. */
export const said = (e: Errand, t: number) => (where(e, t, false).homeward ? e.back : e.reason);
/** Square to the stretch from `a` to `b`, on the ground (to the walker's left, as the side step goes), or null if it has no length. */
const square = (a: P3, b: P3): [number, number] | null => {
  const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
  const l = Math.hypot(dx, dz);
  return l < 1e-6 ? null : [-dz / l, dx / l];
};
/** The side step's way and room at point `j` of a walk: at a bend between its two stretches, past an upright step (no length). */
const cornerSide = (s: Walk, j: number): [number, number, number] => {
  const n = s.pts.length;
  let before: [number, number] | null = null;
  for (let i = j; i > 0 && !before && j - i < 6; i--) before = square(s.pts[i - 1], s.pts[i]);
  let after: [number, number] | null = null;
  for (let i = j; i < n - 1 && !after && i - j < 6; i++) after = square(s.pts[i], s.pts[i + 1]);
  let [x, z] = before && after ? [before[0] + after[0], before[1] + after[1]] : (before ?? after ?? [0, 0]);
  const l = Math.hypot(x, z);
  if (l < 0.3) [x, z] = after ?? before ?? [0, 0];
  else if (before && after) (x /= l), (z /= l);
  const r = s.room ? Math.min(s.room[Math.max(0, j - 1)], s.room[j], s.room[Math.min(n - 1, j + 1)]) : 0.3;
  return [x, z, r];
};
/**
 * The side step of a walker on stretch `j` of a walk, `k` of the way along (it was square to the stretch they were
 * on and turned at once at every bend, a hop of up to 1.7; A17: past an upright step it took a fixed axis): from the way
 * and room at one point to those at the next, evenly; the room at a point is the least of it and its neighbours'.
 */
export const sideAt = (s: Walk, j: number, k: number): [number, number] => {
  if (!s.side) return [0, 0];
  const [ax, az, ar] = cornerSide(s, j);
  const [bx, bz, br] = cornerSide(s, Math.min(j + 1, s.pts.length - 1));
  return [s.side * ((1 - k) * ar * ax + k * br * bx), s.side * ((1 - k) * ar * az + k * br * bz)];
};
/** Where somebody is and what they do, `t` seconds after the start. Without `posed` the pose is left out (far off). */
export const where = (e: Errand, t: number, posed = true): Now => {
  let u = (((t + e.offset) % e.period) + e.period) % e.period;
  let i = 0;
  while (i < e.steps.length - 1 && u >= e.steps[i].dur) u -= e.steps[i++].dur;
  const s = e.steps[i];
  // Out, there, back, here, in: from the step `turn` on they are homeward.
  const homeward = e.turn !== undefined && i >= e.turn;
  if (s.kind === "in") return { at: [s.at[0], s.at[1], s.at[2]], face: 0, pose: STILL, load: null, one: false, talks: false, step: null, i, f: u / s.dur, hidden: true, homeward };
  if (s.kind === "do") {
    if (s.role) {
      const o = showAt(s.role, t);
      return { at: o.at, face: o.face, pose: posed ? o.pose : STILL, load: o.load, one: true, talks: o.talks, step: null, i, f: u / s.dur, hidden: false, homeward };
    }
    if (s.dine !== undefined) {
      const d = posed ? diner(s.dine, t, s.lift ?? 0) : null;
      return { at: s.at, face: s.face, pose: d ? d.pose : STILL, load: s.load, one: true, talks: d?.talks ?? false, step: null, i, f: u / s.dur, hidden: false, homeward, turn: d?.turn, seated: true };
    }
    if (s.watch !== undefined) {
      // far off only whether they sit or stand matters
      if (!posed) return { at: s.at, face: s.face, pose: STILL, load: s.load, one: true, talks: false, step: null, i, f: u / s.dur, hidden: false, homeward, seated: !isShow(e.hours) || !standsUp(s.watch, t) };
      const w = watcher(s.watch, t, s.at, s.face, s.load, !isShow(e.hours), seatLift(e.who.tall, s.load === "cushion"));
      return { at: s.at, face: s.face, pose: posed ? w.pose : STILL, load: s.load, one: s.load === "flag" || s.load === "cushion", talks: w.talks, step: null, i, f: u / s.dur, hidden: false, homeward, turn: w.turn, seated: !w.up };
    }
    const at: P3 = [s.at[0], s.at[1], s.at[2]];
    if (s.skin) at[1] = skinY(s.skin, at[0], at[2], t);
    // By a perch or a pad: hands out while the bird or the ferry is down there, else waiting for it.
    const a: Act = e.post && (s.act === "wait" || s.act === "haul") ? (landed(e.post, t) ? (e.post.ferry ? "haul" : "give") : "wait") : s.act;
    return { at, face: s.face, pose: posed ? act(a, t + e.offset) : STILL, load: s.load, one: !!s.one, talks: !!s.talks, step: null, i, f: u / s.dur, hidden: false, homeward };
  }
  const d = Math.min(s.cum[s.cum.length - 1], u * s.speed);
  let lo = 0;
  let hi = s.cum.length - 1;
  while (lo < hi - 1) {
    const m = (lo + hi) >> 1;
    if (s.cum[m] <= d) lo = m;
    else hi = m;
  }
  const j = lo;
  const [a, b] = [s.pts[j], s.pts[Math.min(j + 1, s.pts.length - 1)]];
  const seg = s.cum[j + 1] - s.cum[j] || 1;
  const k = Math.min(1, (d - s.cum[j]) / seg);
  const x = mix(a[0], b[0], k);
  const z = mix(a[2], b[2], k);
  let y = mix(a[1], b[1], k);
  const face = Math.atan2(b[0] - a[0], b[2] - a[2]);
  // A side step keeps two walkers on one way apart: across the way, a share of the room there, going over softly round
  // a bend (sideAt).
  const [ox, oz] = sideAt(s, j, k);
  const at: P3 = [x + ox, y, z + oz];
  // On a hide the feet follow it as it moves; where a walk steps onto a hide, from the boards' height to the hide's.
  const [sa, sb] = s.skins ? [s.skins[j], s.skins[Math.min(j + 1, s.skins.length - 1)]] : [s.skin, s.skin];
  if (sa && sb) at[1] = y = skinY(sa, at[0], at[2], t);
  else if (sa) at[1] = y = mix(skinY(sa, a[0], a[2], t), b[1], k);
  else if (sb) at[1] = y = mix(a[1], skinY(sb, b[0], b[2], t), k);
  const flat = Math.hypot(b[0] - a[0], b[2] - a[2]);
  const slope = flat > 0.01 ? (b[1] - a[1]) / flat : 0;
  // Each calling's own stride: shorter is quicker steps at the same pace (gait.ts).
  const stride = (1.0 + s.speed * 0.25) * GAIT[e.who.calling].stride * (e.who.child ? 0.8 : 1);
  const cycle = d / (stride * e.who.tall * UNIT);
  return { at, face, pose: posed ? styled(going(cycle, stride, s.hold, slope), e.who.calling, cycle, s.hold === null) : STILL, load: s.load, one: s.hold === "one", talks: false, step: cycle, i, f: k, hidden: false, homeward };
};
/**
 * Whether an errand may be taken: ground under the feet at every moment of its loop, and room for the body and the
 * load on the ways this lane lays out. Asked when an errand is made, so who would step off or squeeze through takes
 * their next errand instead.
 */
/** Why errands were refused when made, the first few hundred (for dev/zion-life-hostile.ts). */
export const UNFIT: string[] = [];
const unfit = (why: string) => (UNFIT.length < 3000 && UNFIT.push(why), false);
const fit = (e: Errand, room = true) => {
  for (let k = 0; k < 16; k++) {
    const t = (k / 16) * e.period - e.offset;
    const now = where(e, t, false);
    if (!now.hidden && !stands(now.at, t, 0.45, 0.35)) return unfit(`moment at ${now.at.map((v) => v.toFixed(1))}`);
  }
  // Every walk point by point, and between two points every 0.15 (Hostile Audit 2: 71 errands had a moment with nothing
  // under the feet that sixteen moments missed).
  for (const s of e.steps) {
    const gap = s.kind === "walk" ? footed(s) : s.kind === "do" && !stands(s.at, 0, 0.45, 0.35) ? s.at : null;
    if (gap) return unfit(`no ground at ${gap.map((v) => v.toFixed(1))}`);
  }
  // Room at every point, not every third (Hostile Audit 1).
  const rl = room ? roomless(e, 1) : "";
  return rl ? unfit(rl) : true;
};
/**
 * The first place of a walk with no ground under it, null if none: every point and every 0.3 between two, where the
 * walker really is (where() puts them a side step across the way, a share of the room there); over a hide its own
 * surface is under them.
 */
const footed = (s: Walk): P3 | null => {
  const { pts } = s;
  for (let i = 0; i + 1 < pts.length || i === 0; i++) {
    const [a, b] = [pts[i], pts[Math.min(i + 1, pts.length - 1)]];
    if (s.skins?.[i] && s.skins?.[Math.min(i + 1, pts.length - 1)]) continue;
    const bad = stretchFooted(a, b, sideAt(s, i, 0), sideAt(s, i, 1));
    if (bad) return bad;
    if (pts.length < 2) break;
  }
  return null;
};
/**
 * One stretch of a way, its two ends `a` and `b` and the side step at each (oa, ob): the first place with no ground under it,
 * null if none. Many errands walk the same stretches: each is looked at once (kept by its ends and step, to a centimetre).
 */
const STRETCH = new Map<string, P3 | null>();
export const stretchFooted = (a: P3, b: P3, oa: [number, number], ob: [number, number]): P3 | null => {
  const r = (v: number) => Math.round(v * 100);
  const key = `${r(a[0])},${r(a[1])},${r(a[2])},${r(b[0])},${r(b[1])},${r(b[2])},${r(oa[0])},${r(oa[1])},${r(ob[0])},${r(ob[1])}`;
  const seen = STRETCH.get(key);
  if (seen !== undefined) return seen;
  let bad: P3 | null = null;
  // every 0.15 along (at a ledge's edge a side step left the ground between two samples 0.3 apart), and every 0.1 of
  // height on a steep stretch (Hostile Audit 2: a drop of 0.86 in 0.68 had its middle
  // between two samples, the feet 0.35 under the crown's edge)
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.15), Math.ceil(Math.abs(b[1] - a[1]) / 0.1));
  for (let j = 0; j <= n && !bad; j++) {
    const f = j / n;
    const q: P3 = [a[0] + (b[0] - a[0]) * f + oa[0] + (ob[0] - oa[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f + oa[1] + (ob[1] - oa[1]) * f];
    if (!stands(q, 0, 0.45, 0.35)) bad = q;
  }
  STRETCH.set(key, bad);
  return bad;
};
/** The kinds of work done on a bridge. */
const BRIDGE_WORK: KindId[] = ["mender", "knots", "fisher", "splint", "fryer", "watcher", "lamps"];
/** The bridges most walked over (by the routes of the first round): each has at least nine people on it at noon. */
export const WELL_USED: string[] = [];
/** Who stands on which bridge at noon, counted at many moments and averaged: for the second round. */
const expected = () => {
  const on = new Map<string, number>();
  const moments = 8;
  for (const e of ERRANDS) {
    if (!isOut(e, 12)) continue;
    for (let k = 0; k < moments; k++) {
      const now = where(e, k * 173.3, false);
      if (now.hidden) continue;
      const g = groundOf(now.at, 0.6, 0.6);
      if (g && g.on.startsWith("bridge-")) on.set(g.on, (on.get(g.on) ?? 0) + 1 / moments);
    }
  }
  return on;
};
/** Every errand of the city, outdoors. */
export const ERRANDS: Errand[] = [];
export const CITIZENS: Citizen[] = [];
/** For checks and the page: how long making them took, and what was left without a way. */
export const MADE = { from: "made" as "made" | "bake", doors: [] as [number, number, number, number][], well: {} as Record<string, [number, number]>, market: 0, evening: 0, ms: 0, people: 0, noWay: 0, later: 0, short: 0, onTarget: 0, unfit: 0, crowded: 0, footless: 0, footlessBy: {} as Record<string, number>, took: {} as Record<string, number>, kinds: {} as Record<string, number> };
const GRUDGES = (n: number, names: string[]) =>
  dice(n + 0.4) < 0.3
    ? `${choose(CREATURE_NAMES, n)}, who ${choose(["stole a fish from them in front of everybody", "will not be caught by them, ever", "sits on their washing line", "lost them a bet at the Skull"], n + 1)}`
    : `${choose(names, n + 2)}, over ${choose(["a bridge that was never untied", "a sneeze at the Shell Exchange", "the last seat at the Long Table", "nine barrels of sand", "whose turn it was to tune Pepper", "a joke that was not paid as toll"], n + 3)}`;

// ── the Skull ────────────────────────────────────────────────────────
/** World point of the arena's terms on the skin. */
const onSkinAt = (x: number, z: number): P3 => toWorld([x, skinAt(x, z), z]);
/** Where one is under the hatch (inside, not drawn) and where one comes up out of it (on the skin). */
export const HATCH = { door: onSkinAt(HATCH_DOOR[0], HATCH_DOOR[1]) };
/** Ways one after another as one, a point where two follow each other kept once, with the skin and room of each point. */
const joinWays = (parts: { pts: P3[]; skins: (Skin | null)[]; room: number[] }[]) => {
  const out = { pts: [] as P3[], skins: [] as (Skin | null)[], room: [] as number[] };
  for (const w of parts)
    w.pts.forEach((p, k) => {
      if (out.pts.length && far(p, out.pts[out.pts.length - 1]) < 0.02) return;
      out.pts.push(p);
      out.skins.push(w.skins[k] ?? null);
      out.room.push(w.room[k] ?? 0.3);
    });
  return out;
};
/** A walk's points made unique where two follow each other. */
const tidy = (pts: P3[]) => pts.filter((p, i) => i === 0 || far(p, pts[i - 1]) > 0.02);
/** The show's people from the hatch: up, to the role's start, the stay, back to the hatch, down; the loop `period` long. */
const showLoop = (role: Role, to: P3[], stay: number, startAt: number, period: number, words: string, back: string, kind: Kind, id: string, calling: Calling, hours: [number, number], load: Load | null = null): Errand | null => {
  const pts = tidy([HATCH.door, ...to]);
  const go = walkOf(pts, SPEED, load, load ? HOLD[load] : null);
  const ret = walkOf([...pts].reverse(), SPEED, load, load ? HOLD[load] : null);
  const end = pts[pts.length - 1];
  const there: Do = { kind: "do", act: "stand", at: end, face: towards(pts[Math.max(0, pts.length - 2)], end), dur: stay, load, role };
  const rest = period - go.dur - stay - ret.dur;
  if (rest < 10) return null;
  const steps: Step[] = [go, there, ret, { kind: "in", at: HATCH.door, dur: rest }];
  // the stay begins at `startAt` (seconds of the show's clock): the walk up before it
  const offset = (((go.dur - startAt) % period) + period) % period;
  return { id, who: lookFor(id, calling), name: null, kind, reason: words.replace("out of the hatch", "out of the hatch into the Skull"), back: back.replace("down the hatch", "down the hatch to the rooms under the Skull"), from: "the rooms under the Skull", to: "the Skull", steps, period, offset, hours, turn: 2 };
};
/** Whom the Skull's crowd and show are made of (for checks and the page). */
/** For probes: seats by row, offered and in the fill order. */
export const ARENA_ROWS = { kept: [] as number[], ordered: [] as number[] };
/** For probes: why some of the crowd found no room. */
export const ROOMLESS_WHY: string[] = [];
export const ARENA_MADE = { inRows: 0, ordered: 0, roomless: 0, reached: 0, homes: 0, free: 0, show: 0, spectators: 0, groups: 0, seats: 0, bays: 0, noWay: 0, unfit: 0 };
function arenaErrands(next: () => void) {
  const C: Calling[] = ["carver", "rigger", "wingfolk", "kettler", "fogfolk"];
  const add = (e: Errand | null) => {
    if (!e) return;
    if (!fit(e, false)) return void ARENA_MADE.unfit++;
    ERRANDS.push(e);
    ARENA_MADE.show++;
  };
  // Two pairs of wrestlers take the skin in turn, a pair for 37 bouts; between their turns they rest under the arena.
  const T = SHOW.turn;
  const fightHours: [number, number] = [SHOW.from - 0.3, SHOW.to + 0.3];
  for (const pair of [0, 1])
    for (const i of [0, 1] as const) {
      const startAt = pair * T;
      const role = `fight:${i}` as Role;
      const mark = showAt(role, startAt).at;
      const team = i ? "the Tables" : "the Drums";
      add(showLoop(role, [mark], T, startAt, 2 * T, `comes up out of the hatch to wrestle on the fighting skin for ${team}; both of them bounce`, `goes back down the hatch after thirty-seven bouts for ${team}, bruised and bouncing`, "fighter", `skull/pair${pair}/${i ? "b" : "a"}`, C[(pair * 2 + i * 3) % 5], fightHours));
      next();
    }
  // A judge, three drummers and a sweeper, the whole show long (a turn of a pair each time, so the loop has a door).
  const crew: [Role, string, string, Kind, Load | null][] = [
    ["judge", "comes up out of the hatch to judge the skin-wrestling, and is bounced as much as the wrestlers", "goes back down the hatch, the bouts judged", "judge", null],
    ["drum:0", "comes up out of the hatch to beat the time of the bouts on the big drum at the gate", "goes back down the hatch with the sticks, arms aching", "drummer", "sticks"],
    ["drum:1", "comes up out of the hatch to drum the bouts, faster at every grapple", "goes back down the hatch with the sticks", "drummer", "sticks"],
    ["drum:2", "comes up out of the hatch to drum the bouts with the others", "goes back down the hatch with the sticks", "drummer", "sticks"],
    ["sweep", "comes up out of the hatch to sweep the fighting skin round and round between the bouts", "goes back down the hatch with the broom", "sweeper", "broom"],
  ];
  crew.forEach(([role, words, back, kind, load], k) => {
    add(showLoop(role, [showAt(role, k * 97).at], T * 2 - 400, k * 97, T * 2, words, back, kind, `skull/crew${k}`, C[(k * 2 + 1) % 5], fightHours, load));
    next();
  });
  // Mornings: six pairs at practice, their trainer, two drummers practising, four runners up and down the aisle steps.
  const trainHours: [number, number] = SHOW.train;
  for (let k = 0; k < 12; k++) {
    const role = `train:${k}` as Role;
    add(showLoop(role, [showAt(role, k * 31).at], 3000, k * 31, 3600, "comes up out of the hatch to practise holds and throws on the fighting skin with a partner", "goes back down the hatch after practice, sore", "trainee", `skull/trainee${k}`, C[k % 5], trainHours));
    next();
  }
  add(showLoop("trainer", [showAt("trainer", 0).at], 3200, 0, 3600, "comes up out of the hatch to train the young wrestlers, and points out every mistake", "goes back down the hatch, hoarse", "trainer", "skull/trainer", "carver", trainHours));
  for (const k of [0, 1]) add(showLoop(`drum:${k}` as Role, [showAt(`drum:${k}` as Role, 0).at], 3000, 0, 3600, "comes up out of the hatch to practise the drum calls for the afternoon", "goes back down the hatch with the sticks", "drummer", `skull/practice${k}`, C[(k + 3) % 5], trainHours, "sticks"));
  add(showLoop("sweep", [showAt("sweep", 0).at], 3100, 0, 3600, "comes up out of the hatch to sweep the fighting skin before the practice", "goes back down the hatch with the broom", "sweeper", "skull/morning-sweep", "fogfolk", trainHours, "broom"));
  for (const k of [0, 1]) add(showLoop(`rest:${k}` as Role, [showAt(`rest:${k}` as Role, 0).at], 3000, 0, 3600, "comes up out of the hatch to watch the young ones practise, an old wrestler with opinions", "goes back down the hatch, still with opinions", "trainer", `skull/old${k}`, C[(k + 2) % 5], trainHours));
  const S = sectors();
  const aisles = S.map((s, j) => (s.aisle && !s.gate && s.rows > 6 ? j : -1)).filter((j) => j >= 0);
  for (let k = 0; k < 4; k++) {
    // up the aisle to the top row and down again, four times, then back to the hatch
    const al = aisles[(k * 5) % aisles.length];
    const up = hatchToAisle(al, skinAt);
    const top = S[al].rows - 1;
    const seat: Seat = { j: al, row: top, q: 0, a: 0, r: 0, hip: [0, 0, 0], face: 0, aisle: al, side: 1, bay: 0, along: 0 };
    const climb = wayToSeat(seat).slice(0, 1 + top * 4);
    const go = walkOf(tidy([HATCH.door, ...up]), SPEED, null, null);
    const laps: Step[] = [];
    // at the top of each run a breath, hands on the knees, looking down at the skin
    const topAt_ = climb[climb.length - 1];
    for (let r = 0; r < 4; r++) laps.push(walkOf(climb, SPEED * 1.6, null, null), { kind: "do", act: "crouch", at: topAt_, face: towards(topAt_, climb[0]), dur: 6, load: null }, walkOf([...climb].reverse(), SPEED * 1.6, null, null));
    const back = walkOf(tidy([...up].reverse().concat([HATCH.door])), SPEED, null, null);
    const steps: Step[] = [go, ...laps, back, { kind: "in", at: HATCH.door, dur: 120 + k * 40 }];
    const id = `skull/runner${k}`;
    add({ id, who: lookFor(id, C[(k + 1) % 5]), name: null, kind: "runner", reason: "comes up out of the hatch into the Skull to run the aisle steps to the top row and down, again and again", back: "goes back down the hatch to the rooms under the Skull, legs shaking", from: "the rooms under the Skull", to: "the Skull", steps, period: periodOf(steps), offset: k * 200, hours: trainHours, turn: 1 + laps.length });
    next();
  }
  longTable(next);
  spectators(next);
  townsfolk(next);
}
/**
 * The crowd at the afternoon show. Households from the homes within reach come in groups of two to five: out of their
 * door, through the city to the brow of the Skull's spire, up the stair to the portal, up inside, out of the hatch, round
 * the walkway to their aisle, up it and along the row to their seats, side by side. They bring cushions, food and flags.
 * Seats fill and empty half a block at a time: the seat farthest in and highest first and the nearest last (so nobody
 * passes in front of anybody seated), and they leave the other way round. Each half-block has its own hour, so at any
 * moment some are coming, most are watching and a few are leaving.
 */
function spectators(next: () => void) {
  const C5: Calling[] = ["carver", "rigger", "wingfolk", "kettler", "fogfolk"];
  const P = SHOW_PERIOD;
  const wells = stairwells();
  if (!wells.length) return void (ARENA_MADE.noWay = -1);
  MADE.doors = wells.map((w) => [w.at[0], w.at[1], w.at[2], w.face]);
  // Seats in the lower rows, by half-block, in the order they fill.
  // Every row has its watchers, the low rows a little more of its seats, and the few seats of the topmost rows (only
  // the deepest blocks reach them) the most, or nobody would be up there.
  const byBay = new Map<number, Seat[]>();
  for (const st of seats()) (byBay.get(st.bay) ?? byBay.set(st.bay, []).get(st.bay)!).push(st);
  const weight = (row: number) => (row > 23 ? 1.3 : 1);
  // Households not yet out, nearest to the portal first (by walking), each a group.
  const given = new Set(ERRANDS.map((e) => e.id));
  const near: { h: HomeSpec; people: Person[]; d: number }[] = [];
  const homeWays = new Map<string, { wi: number; A: ReturnType<typeof joinWays>; walks: string[]; d: number }>();
  // homes within reach of either door, by the nearer
  const dHome = new Map<number, number>();
  for (const w of wells) for (const i of from(w.node, 1700)) if (HOME_AT.has(i)) dHome.set(i, Math.min(dHome.get(i) ?? Infinity, distTo(i)));
  ARENA_MADE.reached = dHome.size;
  for (const [i, d] of dHome) {
    const h = HOME_AT.get(i)!;
    ARENA_MADE.homes++;
    ARENA_MADE.free += householdOf(h).people.filter((p) => !given.has(p.id)).length;
    const people = householdOf(h).people.filter((p) => !given.has(p.id)).slice(0, 5);
    if (!people.length) continue;
    // Friends from elsewhere in the canyon come for the show with them (visitors outside the books, as a guide's guests).
    const want = 7 + Math.floor(dice(i * 0.37 + 0.1) * 6);
    for (let k = 1; people.length < want; k++) {
      const gid = `${people[0].id}/guest${k}`;
      people.push({ ...people[0], id: gid, name: `a friend of ${people[0].name}`, age: "adult", calling: C5[Math.floor(dice(i + k * 0.3) * 5)] });
    }
    // the nearer stairwell door this home has a way to with ground and room for a body all the way, or none: then
    // nobody of it comes (and no seat is kept for them)
    const hd = DOOR.get(h.id);
    if (hd === undefined) continue;
    let best: { wi: number; A: ReturnType<typeof joinWays>; walks: string[]; d: number } | null = null;
    for (const [wi, w] of wells.entries()) {
      from(hd, 1750);
      const r = distTo(w.node) < Infinity ? routeTo(w.node) : null;
      if (!r) continue;
      const A = joinWays([r, w.last ?? { pts: [nodes[w.node].at], skins: [null], room: [0.3] }]);
      const a = walkOf(A.pts, SPEED, null, null, 0, A.skins, A.room);
      const probe: Errand = { id: h.id, who: lookFor(h.id, "rigger"), name: null, kind: "spectator", reason: "", back: "", from: "", to: "", steps: [a, { kind: "in", at: A.pts[A.pts.length - 1], dur: 10 }], period: a.dur + 10, offset: 0, hours: [0, 24] };
      if (!fit(probe)) continue;
      if (!best || a.dur < best.d) best = { wi, A, walks: r.walks, d: a.dur };
    }
    if (!best) {
      ARENA_MADE.noWay++;
      continue;
    }
    homeWays.set(h.id, best);
    near.push({ h, people, d });
  }
  near.sort((x, y) => x.d - y.d);
  // As many seats as there are people to come, spread over every half-block and every row alike: in each row of a
  // half-block every so many seats along it (so no row is left thin by chance); then the order they fill in.
  const people_ = near.reduce((n, x) => n + x.people.length, 0);
  // every row alike (the topmost, few seats in the deepest blocks only, a little more), with room to spare for those
  // who find no way, so the lowest rows, which fill last, are not the ones left empty
  const sum = [...byBay.values()].flat().reduce((m, st) => m + weight(st.row), 0);
  const factor = Math.min(1 / 1.3, (people_ * 0.85) / Math.max(1, sum));
  for (const [bay, list] of byBay) {
    const rows = new Map<number, Seat[]>();
    for (const st of list) (rows.get(st.row) ?? rows.set(st.row, []).get(st.row)!).push(st);
    const kept: Seat[] = [];
    for (const [row, l] of rows) {
      l.sort((x, y) => x.along - y.along);
      const kr = Math.min(1, weight(row) * factor);
      const phase = dice(bay * 1.7 + row * 0.31);
      l.forEach((st, i) => {
        if (Math.floor((i + 1) * kr + phase) > Math.floor(i * kr + phase)) kept.push(st);
      });
    }
    const o = fillOrder(kept);
    for (const st of kept) ARENA_ROWS.kept[st.row] = (ARENA_ROWS.kept[st.row] ?? 0) + 1;
    for (const st of o) ARENA_ROWS.ordered[st.row] = (ARENA_ROWS.ordered[st.row] ?? 0) + 1;
    ARENA_MADE.ordered += o.length;
    ARENA_MADE.inRows += list.length;
    byBay.set(bay, o);
  }
  ARENA_MADE.bays = byBay.size;
  const bays = [...byBay.entries()].sort((x, y) => dice(x[0] * 1.3) - dice(y[0] * 1.3));
  // The groups go round the half-blocks in turn, each to the next free seats of the emptiest, so every half-block (and
  // the deep ones that alone reach the topmost rows) has its share.
  type PlanRow = { seat: Seat; p: Person; h: HomeSpec; lead: string; m: number };
  const plans = bays.map(() => [] as PlanRow[]);
  const cursor = bays.map(() => 0);
  const len = (st: Seat) => wayToSeat(st).reduce((d, q, i, a) => d + (i ? far(q, a[i - 1]) : 0), 0);
  for (const grp of near) {
    let bi = -1;
    for (let b = 0; b < bays.length; b++) {
      const list = bays[b][1];
      if (list.length - cursor[b] < 2) continue;
      if (bi < 0 || cursor[b] / list.length < cursor[bi] / bays[bi][1].length) bi = b;
    }
    if (bi < 0) break;
    const list = bays[bi][1];
    const k = cursor[bi];
    const n_ = Math.min(grp.people.length, list.length - k);
    // in the group, the longest way first: who walks farther leads the file in and comes out last, so nobody of the
    // group overtakes another in the aisle
    // (unless that would send one past another of them already seated: then in the order the seats fill)
    const slice = list.slice(k, k + n_);
    const byLen = [...slice].sort((x, y) => len(y) - len(x));
    const passes = (way: Seat, seated: Seat) => wayToSeat(way).some((p) => Math.hypot(p[0] - seated.hip[0], p[2] - seated.hip[2]) < 0.5 && Math.abs(p[1] - (seated.hip[1] - STAND.rise)) < 0.6);
    const mine = byLen.every((x, i) => byLen.slice(0, i).every((y) => !passes(x, y))) ? byLen : slice;
    grp.people.slice(0, n_).forEach((p, m) => plans[bi].push({ seat: mine[m], p, h: grp.h, lead: grp.people[0].id, m }));
    cursor[bi] += n_;
    ARENA_MADE.groups++;
  }
  for (const [bi, [bay]] of bays.entries()) {
    const plan = plans[bi];
    if (!plan.length) continue;
    // the half-blocks' hours spread evenly round the loop: at any moment as many are filling as emptying
    const phase = ((bi * 7) % bays.length + 0.5) / bays.length * P;
    // Arrival and leaving: the p-th of the half-block arrives at phase + p·δ and leaves in the reverse order.
    const delta = 10;
    const made: { e: Errand; wA: number; wB: number; a: Walk; b: Walk; p: number }[] = [];
    plan.forEach(({ seat, p, h, lead, m }, idx) => {
      const door = DOOR.get(h.id);
      if (door === undefined) return;
      // door → the node by a stairwell's door → over the crown to its door: the nearer one with room all the way (the
      // whole group goes to the door its first goes to)
      const who = lookFor(p.id, p.calling, p.age === "child");
      const load: Load = p.age === "child" ? "cushion" : (["cushion", "cushion", "tray", "flag"] as Load[])[Math.floor(dice(idx * 3.3 + bay) * 4)];
      const hw = homeWays.get(h.id);
      if (!hw) return void ARENA_MADE.noWay++;
      const A = hw.A;
      const r = { walks: hw.walks };
      const sill = wells[hw.wi].at;
      // with the load if there is room for it all the way, else empty-handed (the load is had at the hatch)
      const loaded = walkOf(A.pts, SPEED, load, HOLD[load], 0, A.skins, A.room);
      const roomy = roomless({ id: p.id, who, name: null, kind: "spectator", reason: "", back: "", from: "", to: "", steps: [loaded], period: loaded.dur, offset: 0, hours: [0, 24] }, 1) === "";
      const a = roomy ? loaded : walkOf(A.pts, SPEED, null, null, 0, A.skins, A.room);
      const wayA = A.pts;
      const roomA = A.room;
      const wayB = tidy([HATCH.door, ...hatchToAisle(seat.aisle, skinAt), ...wayToSeat(seat).slice(1)]);
      const b = walkOf(wayB, SPEED * 0.85, load, HOLD[load]);
      // the feet on the tread below the seat's row
      const at: P3 = [seat.hip[0], seat.hip[1] - STAND.rise, seat.hip[2]];
      const e: Errand = {
        id: p.id, who, name: null, kind: "spectator", reason: `goes from ${homeName(h)} to the Skull with the others to watch the skin-wrestling, ${roomy ? (load === "cushion" ? "a cushion under the arm" : load === "tray" ? "with something to eat" : "with a flag for the Drums") : `to take ${load === "cushion" ? "a cushion from the stack" : load === "tray" ? "something to eat from the sellers" : "a flag from the sellers"} by the hatch`}`,
        back: `comes home from the Skull to ${homeName(h)} with the others, hoarse from shouting`, from: homeName(h), to: "the Skull", steps: [], period: P, offset: 0, hours: [SHOW.from - 0.5, SHOW.to + 0.6], home: h.id, walks: r.walks,
        group: { lead, k: m },
      };
      e.steps = [a, { kind: "in", at: sill, dur: 150 }, b, { kind: "do", act: "sit", at, face: seat.face, dur: 1, load, watch: dice(idx * 1.37 + bay * 0.31) * 1000 }, walkOf([...wayB].reverse(), SPEED * 0.85, load, HOLD[load]), { kind: "in", at: sill, dur: 110 }, walkOf([...wayA].reverse(), SPEED, a.load, a.hold, 0, [...A.skins].reverse(), [...roomA].reverse()), { kind: "do", act: "stand", at: wayA[0], face: towards(wayA[Math.min(2, wayA.length - 1)], wayA[0]), dur: 5, load: null }, { kind: "in", at: wayA[0], dur: 1 }];
      e.turn = 4;
      made.push({ e, wA: a.dur, wB: b.dur, a, b, p: made.length });
    });
    const N_ = made.length;
    if (!N_) continue;
    // A group walks in file the whole way: each walks the stretch in the Skull in the same time as the slowest of them
    // (their seats are side by side, so hardly slower), so the gaps of the file at their door are the gaps at the seats.
    const byLead = new Map<string, typeof made>();
    for (const x of made) (byLead.get(x.e.group!.lead) ?? byLead.set(x.e.group!.lead, []).get(x.e.group!.lead)!).push(x);
    for (const list of byLead.values()) {
      const slow = Math.max(...list.map((x) => x.wB));
      for (const x of list) {
        const len = x.b.cum[x.b.cum.length - 1];
        const v = Math.max(0.05, len / slow);
        const b = walkOf(x.b.pts, v, x.b.load, x.b.hold);
        const c = x.e.steps[4] as Walk;
        x.e.steps[2] = b;
        x.e.steps[4] = walkOf(c.pts, v, c.load, c.hold);
        x.b = b;
        x.wB = b.dur;
      }
    }
    // the longest stay every one of them can keep, with time at home
    const S0 = Math.min(...made.map((x) => P - 2 * x.wA - 2 * x.wB - 320 - (N_ - 1 - 2 * x.p) * delta));
    // whoever comes last and leaves first still sees an hour of it
    if (S0 - (N_ - 1) * delta < 3600) continue;
    for (const x of made) {
      const stay = S0 + (N_ - 1 - 2 * x.p) * delta;
      const st = x.e.steps;
      (st[3] as Do).dur = stay;
      (st[8] as In).dur = P - periodOf(st.slice(0, 8));
      const arrive = x.wA + 150 + x.wB;
      x.e.offset = (((arrive - (phase + x.p * delta)) % P) + P) % P;
      if (!fit(x.e)) {
        // No room for a load on their way through the city (a cable low over a bridge head): they go empty-handed and
        // take a cushion from the stack by the hatch, or buy their food or flag from the sellers there.
        const load = (st[3] as Do).load;
        const bare = (w: Step) => (w.kind === "walk" ? { ...w, load: null, hold: null } : w);
        const e2: Errand = { ...x.e, steps: st.map((w, i) => (i === 0 || i === 6 ? bare(w) : w)), reason: x.e.reason.replace(/, (a cushion under the arm|with something to eat|with a flag for the Drums)$/, `, to take ${load === "cushion" ? "a cushion from the stack" : load === "tray" ? "something to eat from the sellers" : "a flag from the sellers"} by the hatch`) };
        if (!fit(e2)) {
          ARENA_MADE.unfit++;
          if (fit(x.e, false)) {
            ARENA_MADE.roomless++;
            if (ROOMLESS_WHY.length < 12) ROOMLESS_WHY.push(roomless(e2, 1));
          }
          continue;
        }
        x.e = e2;
      }
      ERRANDS.push(x.e);
      given.add(x.e.id);
      ARENA_MADE.spectators++;
      next();
    }
    ARENA_MADE.seats += N_;
  }
}
/**
 * Where the crowd goes in. The Skull and the top of its spire are joined to no walk of the city (28 Dec: from the spire's
 * crowns only those of the two lowest drums are reached, by bridges 5, 418, 444 and 513), so until the lead builds a way
 * up outside, the way is inside: stairwells in the spire's rock from doors on the highest crowns the city reaches, on
 * two sides of the spire, up to the hatch. Each door stands a few steps in from where a bridge lands; life draws them
 * (gate.ts).
 */
type Well = { ground: string; node: number; at: P3; face: number; last: { pts: P3[]; skins: (Skin | null)[]; room: number[] } | null };
function stairwells(): Well[] {
  const k = ROCKS_OF_SKULL();
  if (!k) return [];
  const far_ = HOMES.find((h) => DOOR.has(h.id) && h.rock !== k.id);
  if (!far_) return [];
  from(DOOR.get(far_.id)!, 1e9);
  // the highest reached node of each crown of the spire, highest first
  const best = new Map<string, number>();
  k.bodies.forEach((_, i) => {
    for (const n of nodesOn(`${k.id}/${i}`)) if (distTo(n) < Infinity && (!best.has(`${k.id}/${i}`) || nodes[n].at[1] > nodes[best.get(`${k.id}/${i}`)!].at[1])) best.set(`${k.id}/${i}`, n);
  });
  const list = [...best.entries()].sort((x, y) => nodes[y[1]].at[1] - nodes[x[1]].at[1]);
  // two doors: on the highest crown, and on the highest crown far round the spire from it (the city comes from both sides)
  const picked: [string, number][] = [];
  for (const [g, n] of list) if (!picked.length || picked.every(([, m]) => Math.hypot(nodes[m].at[0] - nodes[n].at[0], nodes[m].at[2] - nodes[n].at[2]) > 40)) picked.push([g, n]);
  const out: Well[] = [];
  for (const [g, n] of picked.slice(0, 2)) {
    const b = k.bodies[+g.split("/")[1]];
    const p = nodes[n].at;
    const l = Math.hypot(b.x - p[0], b.z - p[2]) || 1;
    let made_: Well | null = null;
    for (const d of [3, 2.2, 4, 1.5, 5]) {
      const x = p[0] + ((b.x - p[0]) / l) * d;
      const z = p[2] + ((b.z - p[2]) / l) * d;
      const y = topAt(b, x, z);
      if (!Number.isFinite(y)) continue;
      const at: P3 = [x, y, z];
      const last = over(g, p, at);
      if (!last) continue;
      made_ = { ground: g, node: n, at, face: towards(at, p), last };
      break;
    }
    out.push(made_ ?? { ground: g, node: n, at: p, face: towards(p, [b.x, p[1], b.z]) + Math.PI, last: null });
  }
  return out;
}
const ROCKS_OF_SKULL = () => Object.values(ROCK).find((r) => r.why === "carries the Skull");
/**
 * The order in which the seats of a half-block fill: whoever's way to their seat passes a seat (within a body's room of
 * where that one sits) sits down before that seat is taken, so nobody walks past anybody seated; and they leave the
 * other way round. Highest and farthest in first where nothing else decides. A seat that two ways would each have to
 * pass first is left empty.
 */
function fillOrder(list: Seat[]): Seat[] {
  const key = (x: Seat, y: Seat) => y.row - x.row || y.along - x.along;
  const sorted = [...list].sort(key);
  const ways = sorted.map((st) => wayToSeat(st));
  const n = sorted.length;
  // before[j]: the seats whose way passes seat j, which must be filled before j
  const after: number[][] = sorted.map(() => []);
  const needs = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const h = sorted[j].hip;
      const near = ways[i].some((p) => Math.hypot(p[0] - h[0], p[2] - h[2]) < 0.5 && Math.abs(p[1] - (h[1] - STAND.rise)) < 0.6);
      if (near) after[i].push(j), needs[j]++;
    }
  const out: Seat[] = [];
  const done = new Array<boolean>(n).fill(false);
  for (let round = 0; round < n; round++) {
    let pick = -1;
    for (let i = 0; i < n; i++) if (!done[i] && needs[i] === 0) { pick = i; break; }
    // stuck in a ring of seats that each wait for another: leave out the one that waits for fewest, and go on
    let skip = false;
    if (pick < 0) {
      for (let i = 0; i < n; i++) if (!done[i] && (pick < 0 || needs[i] < needs[pick])) pick = i;
      skip = true;
    }
    if (pick < 0) break;
    done[pick] = true;
    if (!skip) out.push(sorted[pick]);
    for (const j of after[pick]) needs[j]--;
  }
  return out;
}
/**
 * The Long Table under the Ribs (section 5: "where a stranger always has a seat"; review 15: 40 or more guests at noon
 * and at dusk, cooks and carriers). Guests from the homes in reach walk to the table's end and along the benches to their
 * place, sit, eat, pass things and talk, and go home; one seat in eleven, the stranger's, is kept for whoever comes.
 * The cooks stand at the table's head by its door, the carriers go up and down along it with trays.
 */
/** The Long Table's cushion top over a place of longTableSeats (fronts.ts: place 0.23, cushion top 0.25 over the street). */
const SEAT_ON_PLACE = 0.02;
/** The street under a place at the Long Table: looked for from 0.18 under the place, never reaching the boards. */
export const longTableGround = (at: readonly number[]) => footing([at[0], at[1] - 0.18, at[2]], 0, 0.6, 0.05) ?? at[1] - 0.23;
function longTable(next: () => void) {
  const h = HOMES.find((x) => x.id === "stop:table");
  const door = h ? DOOR.get(h.id) : undefined;
  if (!h || door === undefined) return void (LONG_TABLE.why = "no table or no door");
  const places = longTableSeats(h);
  if (!places.length) return void (LONG_TABLE.why = "no places");
  const sill = nodes[door].at;
  // the line one walks along behind each bench: 0.6 out from the places, away from the table, on the street
  const behind = (p: { at: P3; face: number }): P3 => [p.at[0] - Math.sin(p.face) * 0.6, p.at[1] - 0.23, p.at[2] - Math.cos(p.face) * 0.6];
  const sides = [places.filter((_, i) => i % 2 === 0), places.filter((_, i) => i % 2 === 1)];
  const given = new Set(ERRANDS.map((e) => e.id));
  // guests: people of the homes within reach, by the nearer; half for noon, half for dusk
  from(door, 700);
  const homes = [...HOME_AT.entries()].filter(([i, x]) => distTo(i) < 700 && x.id !== h.id).sort((a, b) => distTo(a[0]) - distTo(b[0]));
  LONG_TABLE.homes = homes.length;
  LONG_TABLE.places = places.length;
  const P = 7200;
  let made_ = 0;
  // a home whose way to the table has ground and room for a body all the way (some ways squeeze past rock)
  const okHome = new Map<string, boolean>();
  const homeOk = (hh: HomeSpec) => {
    if (okHome.has(hh.id)) return okHome.get(hh.id)!;
    const hd = DOOR.get(hh.id);
    let ok = false;
    if (hd !== undefined) {
      from(hd, 700);
      const r = routeTo(door);
      if (r) {
        const a = walkOf(r.pts, SPEED, null, null, 0, r.skins, r.room);
        ok = fit({ id: hh.id, who: lookFor(hh.id, "rigger"), name: null, kind: "guest", reason: "", back: "", from: "", to: "", steps: [a, { kind: "in", at: r.pts[r.pts.length - 1], dur: 10 }], period: a.dur + 10, offset: 0, hours: [0, 24] });
      }
    }
    okHome.set(hh.id, ok);
    return ok;
  };
  for (const [si, side] of sides.entries())
    for (const [j, place] of side.entries()) {
      if (place.stranger) continue;
      for (const meal of [0, 1] as const) {
        // the next free person of the nearest homes
        let who_: { p: Person; hh: HomeSpec } | null = null;
        while (homes.length && !who_) {
          const [hi, hh] = homes[0];
          // the home's own people who are free, then a friend or two from elsewhere they bring to the table
          let p = homeOk(hh) ? householdOf(hh).people.find((q) => !given.has(q.id) && q.age !== "child") : undefined;
          if (!p && homeOk(hh)) {
            const host = householdOf(hh).people[0];
            const k = [1, 2, 3].find((n) => !given.has(`${host?.id}/friend${n}`));
            if (host && k) p = { ...host, id: `${host.id}/friend${k}`, name: `a friend of ${host.name}`, age: "adult", calling: (["carver", "rigger", "wingfolk", "kettler", "fogfolk"] as const)[Math.floor(dice(hi + k * 0.7) * 5)] };
          }
          if (p) who_ = { p, hh };
          else homes.shift();
        }
        if (!who_) break;
        const { p, hh } = who_;
        given.add(p.id);
        const hdoor = DOOR.get(hh.id);
        if (hdoor === undefined) continue;
        from(hdoor, 700);
        const r = routeTo(door);
        if (!r) {
          LONG_TABLE.noRoute++;
          continue;
        }
        const line = side.slice(0, j + 1).map(behind);
        const A = joinWays([r, { pts: [sill, ...line], skins: [sill, ...line].map(() => null), room: [sill, ...line].map(() => 0.5) }]);
        const who = lookFor(p.id, p.calling);
        const a = walkOf(A.pts, SPEED, null, null, 0, A.skins, A.room);
        const back = walkOf([...A.pts].reverse(), SPEED, "jar", HOLD.jar, 0, [...A.skins].reverse(), [...A.room].reverse());
        // Sat on the bench as fronts.ts draws it (lead's review, 28 Dec: never sunk in it): the feet on the street under
        // the place (the ground as the footing check finds it), the hips on the cushion's top, the knees forward under
        // the table. The seat's height is the drawing's: the place is 0.23 over the street and the cushion's top 0.02
        // over the place.
        // The street is looked for from under the bench's boards (A31: from 0.1 under the place the probe reached up to
        // its height and found the walk at the bench's height for 32 of 70 places, so the guests squatted, hips at their
        // heels); a place whose seat stands less than 0.15 (0.3 m) over the street is left empty.
        const ground = longTableGround(place.at);
        if (place.at[1] + SEAT_ON_PLACE - ground < 0.15) {
          LONG_TABLE.short++;
          continue;
        }
        const feet: P3 = [place.at[0], ground, place.at[2]];
        const lift = seatLift(who.tall, false, place.at[1] + SEAT_ON_PLACE - ground);
        // most of the meal at the table, a while at home either side of it
        const rest = 120 + dice(made_ * 1.3) * 600;
        const stay = P - a.dur - back.dur - 5 - rest;
        if (stay < 1200) {
          LONG_TABLE.short++;
          continue;
        }
        const steps: Step[] = [a, { kind: "do", act: "sit", at: feet, face: place.face, dur: stay, load: null, dine: made_ * 7.1 + 3, lift }, back, { kind: "do", act: "give", at: A.pts[0], face: towards(A.pts[1] ?? A.pts[0], A.pts[0]), dur: 5, load: "jar", one: false }, { kind: "in", at: A.pts[0], dur: rest }];
        const hours: [number, number] = meal ? [17.2 + dice(made_) * 0.4, 19.8 + dice(made_ + 1) * 0.4] : [11.2 + dice(made_) * 0.4, 13.8 + dice(made_ + 1) * 0.4];
        const e: Errand = {
          id: p.id, who, name: null, kind: "guest", reason: `goes from ${homeName(hh)} to the Long Table under the Ribs for the ${meal ? "evening" : "noon"} meal: nobody eats an egg alone`, back: `comes home from the Long Table to ${homeName(hh)} with a jug of what was left`,
          from: homeName(hh), to: "the Long Table", steps, period: P, offset: dice(made_ * 2.3 + si) * P, hours, home: hh.id, walks: r.walks, turn: 2,
        };
        if (!fit(e)) {
          LONG_TABLE.unfit++;
          if (LONG_TABLE.whys.length < 6) {
            const rl = roomless(e, 1);
            let fl = "";
            for (let q = 0; q < 16 && !fl; q++) {
              const tt = (q / 16) * e.period - e.offset;
              const nw = where(e, tt, false);
              if (!nw.hidden && !stands(nw.at, tt, 0.45, 0.35)) fl = `no footing at step ${nw.i} ${nw.at.map((v) => v.toFixed(1))}`;
            }
            LONG_TABLE.whys.push(rl || fl);
          }
          continue;
        }
        ERRANDS.push(e);
        made_++;
        next();
      }
    }
  LONG_TABLE.guests = made_;
  // the cooks at the table's head, the carriers along it, from the table's own house
  const head = behind(places[0]);
  // the table's own hands: those of its staff who aren't out on other errands, eight of them
  const staff = staffOf(h, 24).filter((p) => !given.has(p.id)).slice(0, 8);
  staff.forEach((p, k) => {
    const who = lookFor(p.id, p.calling);
    let steps: Step[];
    let reason: string;
    let back_: string;
    if (k < 3) {
      const at: P3 = [sill[0] + Math.sin(h.face) * (0.8 + k * 0.7), sill[1], sill[2] + Math.cos(h.face) * (0.8 + k * 0.7)];
      steps = [walkOf([sill, at], SPEED * 0.6, "ladle", HOLD.ladle), { kind: "do", act: "sell", at, face: towards(at, head), dur: 1200, load: "pot", talks: true }, walkOf([at, sill], SPEED * 0.6, "ladle", HOLD.ladle), { kind: "in", at: sill, dur: 60 }];
      reason = "cooks for the Long Table at its head, the pot never empty";
      back_ = "goes in at the Long Table's door to fetch more eggs";
    } else {
      const side = sides[k % 2];
      const line = tidy([sill, ...side.map(behind)]);
      steps = [walkOf(line, SPEED * 0.8, "tray", HOLD.tray), { kind: "do", act: "give", at: line[line.length - 1], face: side[side.length - 1].face, dur: 8, load: "tray" }, walkOf([...line].reverse(), SPEED * 0.8, "pot", HOLD.pot), { kind: "in", at: sill, dur: 20 + k * 5 }];
      reason = "carries trays of eggs down the Long Table from its head and the empty pots back";
      back_ = "brings the empty pots back up to the Long Table's door";
    }
    const e: Errand = { id: p.id, who, name: null, kind: "cook", reason, back: back_, from: "the Long Table's door", to: "the Long Table", steps, period: periodOf(steps), offset: k * 37, hours: [10.8, 20.6], home: h.id, turn: 2 };
    if (!fit(e)) {
      const rl = roomless(e, 1);
      let fl = "";
      for (let q = 0; q < 16 && !fl; q++) {
        const tt = (q / 16) * e.period - e.offset;
        const nw = where(e, tt, false);
        if (!nw.hidden && !stands(nw.at, tt, 0.45, 0.35)) fl = `staff: no footing at step ${nw.i} ${nw.at.map((v) => v.toFixed(1))}`;
      }
      LONG_TABLE.whys.push(rl || fl);
      return;
    }
    ERRANDS.push(e);
    LONG_TABLE.staff++;
    next();
  });
}
/** What the Long Table was given (for checks and the page). */
export const LONG_TABLE = { whys: [] as string[], guests: 0, staff: 0, why: "", homes: 0, noRoute: 0, short: 0, unfit: 0, places: 0 };
/**
 * The tent towns (rules lane, tents.ts): their own people, who live in the tents and come out of their doors. At the
 * works before the tents (kettles, forges, dye frames, nests, pens, stacks) someone does what is done there all day;
 * others walk the lanes from their door to another tent's door or to the market and haggle there, carrying something
 * out and something back; in the evening some go out again with a lantern. Old Vermeil, the great market, has the most.
 */
const TRADE_ACT: Record<string, Act> = { cook: "sell", smith: "strike", dyer: "grease", hatcher: "offer", water: "give", drover: "offer", keeper: "haul", weaver: "sew", healer: "grease", scribe: "talk", player: "wave", teacher: "talk", saddler: "sew", potter: "give", lamplighter: "grease", home: "talk" };
const CARRY: Load[] = ["basket", "bundle", "jar", "pot", "tray", "fish", "rope", "egg", "basket", "bundle"];
export const TOWNSFOLK = { workers: 0, walkers: 0, evening: 0, noWay: 0, unfit: 0 };
function townsfolk(next: () => void) {
  const C5: Calling[] = ["carver", "rigger", "wingfolk", "kettler", "fogfolk"];
  let n = 0;
  for (const t of TOWN_PLACES) {
    const s = SKINS.find((k) => k.id === t.skin);
    if (!s || !t.doors.length) continue;
    const main = s.id === "vermeil";
    const route = (a: P3, b: P3) => {
      const r = townWay(s.id, a, b);
      return r && r.length > 1 ? r : null;
    };
    const walk = (pts: P3[], load: Load | null, v = SPEED) => walkOf(pts, v, load, load ? HOLD[load] : null, 0, pts.map(() => s), pts.map(() => 0.5));
    const add = (e: Errand, kind: "workers" | "walkers" | "evening") => {
      if (!fit(e)) return void TOWNSFOLK.unfit++;
      ERRANDS.push(e);
      TOWNSFOLK[kind]++;
      next();
    };
    // at the works
    const nWork = Math.min(t.works.length, main ? 60 : 8);
    for (let k = 0; k < nWork; k++) {
      n++;
      const w = t.works[Math.floor((k * t.works.length) / nWork)];
      const d = (w.tent && t.doors.find((x) => x.tent === w.tent)) || [...t.doors].sort((a, b) => far(a.at, w.at) - far(b.at, w.at))[0];
      const way = route(d.at, w.at);
      if (!way) {
        TOWNSFOLK.noWay++;
        continue;
      }
      const id = `tent:${d.tent}/w${k}`;
      const act = TRADE_ACT[d.trade] ?? "talk";
      const steps: Step[] = [walk(way, null, SPEED * 0.8), { kind: "do", act, at: w.at, face: w.face, dur: 1500 + dice(n) * 1200, load: null, talks: act === "talk", skin: s }, walk([...way].reverse(), null, SPEED * 0.8), { kind: "do", act: "stand", at: d.at, face: d.face, dur: 4, load: null, skin: s }, { kind: "in", at: d.at, dur: 60 + dice(n + 0.3) * 240 }];
      add({ id, who: lookFor(id, C5[Math.floor(dice(n * 1.1) * 5)]), name: null, kind: "worker", reason: `comes out of a tent on ${s.name} into the yard before it and ${w.what}`, back: `goes back in from the yard to the tent on ${s.name}`, from: `the tent on ${s.name}`, to: "the yard", steps, period: periodOf(steps), offset: dice(n * 1.7) * 3000, hours: [6.5 + dice(n) * 1.5, 18.5 + dice(n + 1)], turn: 2 }, "workers");
    }
    // how far a point is from the lanes that come in from the gates (the main lanes)
    const mainLanes = [...t.lanes].filter((l) => l.wide >= 3.3).sort((a, b) => b.pts.length - a.pts.length).slice(0, 3);
    const lanePts = (mainLanes.length ? mainLanes : t.lanes.slice(0, 2)).flatMap((l) => l.pts.filter((_, i) => i % 2 === 0));
    const laneGap = (p: P3) => lanePts.reduce((m, q) => Math.min(m, Math.hypot(q[0] - p[0], q[2] - p[2])), Infinity);
    // On the great market's main lanes, a crowd of its own: from a door that fronts the lane, along it to another such
    // door, to haggle there; the lane in to the market packed as a market street is.
    if (main)
      for (const [li, l] of mainLanes.entries()) {
        const front = t.doors.filter((d) => l.pts.some((q, qi) => qi > l.pts.length * 0.3 && Math.hypot(q[0] - d.at[0], q[2] - d.at[2]) < 3.2));
        if (front.length < 2) continue;
        for (const evening of [false, true])
          for (let k = 0; k < (evening ? 40 : 55); k++) {
            n++;
            const d0 = front[Math.floor(dice(n * 1.21) * front.length)];
            const others = front.filter((x) => x !== d0 && far(x.at, d0.at) > 6 && far(x.at, d0.at) < 30);
            if (!others.length) continue;
            const d1 = others[Math.floor(dice(n * 2.3) * others.length)];
            const way = route(d0.at, d1.at);
            if (!way) {
              TOWNSFOLK.noWay++;
              continue;
            }
            const out: Load | null = evening ? "lantern" : CARRY[Math.floor(dice(n * 1.9) * CARRY.length)];
            const back: Load | null = evening ? "lantern" : CARRY[Math.floor(dice(n * 2.7) * CARRY.length)];
            const id = `tent:${d0.tent}/l${li}${evening ? "e" : "d"}${k}`;
            const at = `a ${d1.trade}'s door on the lane`;
            const steps: Step[] = [walk(way, out, SPEED * 0.8), { kind: "do", act: dice(n + 0.2) < 0.6 ? "talk" : "point", at: d1.at, face: d1.face, dur: 30 + dice(n + 0.4) * 70, load: out, talks: true, skin: s }, walk([...way].reverse(), back, SPEED * 0.8), { kind: "do", act: "give", at: d0.at, face: d0.face, dur: 4, load: back, skin: s }, { kind: "in", at: d0.at, dur: 20 + dice(n + 0.6) * 60 }];
            add({
              id, who: lookFor(id, C5[Math.floor(dice(n * 1.3) * 5)]), name: null, kind: "walker", reason: `walks the market lane of ${s.name} from a tent to ${at}${evening ? " with a lantern" : ` with ${out === "egg" ? "an egg" : `a ${out}`}`}, and haggles there`,
              back: `walks back up the lane from ${at} to the tent on ${s.name}${evening ? "" : ` with ${back === "egg" ? "an egg" : `a ${back}`}`}`, from: `the tent on ${s.name}`, to: at, steps, period: periodOf(steps), offset: dice(n * 1.9) * 1000,
              hours: evening ? [17.5 + dice(n), 22.5 + dice(n + 1)] : [7 + dice(n) * 1.5, 17.5 + dice(n + 1)], turn: 2,
            }, evening ? "evening" : "walkers");
          }
      }
    // Shoppers from the tents to the market streets round the middle pole: in front of a table, haggling.
    if (main)
      for (const evening of [false, true])
        for (let k = 0; k < (evening ? 540 : 450); k++) {
          n++;
          const d0 = t.doors[Math.floor(dice(n * 1.43) * t.doors.length)];
          const spot = buyerSpot(s, n * 7 + 1);
          const way = route(d0.at, spot.at);
          if (!way) {
            TOWNSFOLK.noWay++;
            continue;
          }
          const out: Load | null = evening ? "lantern" : (["basket", "jar", "bundle", null] as (Load | null)[])[Math.floor(dice(n * 1.9) * 4)];
          const back: Load | null = evening ? "lantern" : CARRY[Math.floor(dice(n * 2.7) * CARRY.length)];
          const id = `tent:${d0.tent}/m${evening ? "e" : "d"}${k}`;
          const steps: Step[] = [walk(way, out), { kind: "do", act: dice(n + 0.2) < 0.7 ? "talk" : "point", at: spot.at, face: spot.face, dur: 60 + dice(n + 0.4) * 120, load: out, talks: true, skin: s }, walk([...way].reverse(), back), { kind: "do", act: "give", at: d0.at, face: d0.face, dur: 4, load: back, skin: s }, { kind: "in", at: d0.at, dur: 30 + dice(n + 0.6) * 120 }];
          add({
            id, who: lookFor(id, C5[Math.floor(dice(n * 1.7) * 5)]), name: null, kind: "walker", reason: `goes from a tent on ${s.name} to the market's tables round the middle pole${evening ? " with a lantern" : ""}, and haggles there`,
            back: `goes back from the market's tables to the tent on ${s.name}${back && !evening ? ` with ${back === "egg" ? "an egg" : `a ${back}`}` : ""}`, from: `the tent on ${s.name}`, to: "the market's tables", steps, period: periodOf(steps), offset: dice(n * 2.9) * 1500,
            hours: evening ? [17.5 + dice(n), 22.5 + dice(n + 1)] : [7 + dice(n) * 1.5, 17.5 + dice(n + 1)], turn: 2,
          }, evening ? "evening" : "walkers");
        }
    // walking the lanes, by day and in the evening
    for (const evening of [false, true]) {
      const many = main ? (evening ? 80 : 120) : evening ? 5 : 12;
      for (let k = 0; k < many; k++) {
        n++;
        // On the great market most live along the lanes in from the gates (the longest ones, where the crowd is)
        let d0 = t.doors[Math.floor(dice(n * 1.37) * t.doors.length)];
        if (main)
          for (let tr = 0; tr < 8 && laneGap(d0.at) > 6; tr++) d0 = t.doors[Math.floor(dice(n * 1.37 + tr * 0.11) * t.doors.length)];
        const toRing = dice(n + 0.55) < (main ? 0.65 : 0.4);
        const a = dice(n * 2.1) * TAU;
        const ringAt = onHide(s, t.ring.x + Math.cos(a) * t.ring.r * 0.8, t.ring.z + Math.sin(a) * t.ring.r * 0.8);
        const far_ = t.doors.filter((x) => far(x.at, d0.at) > 12);
        const d1 = far_.length ? far_[Math.floor(dice(n * 3.3) * far_.length)] : null;
        const end = toRing || !d1 ? { at: ringAt, face: towards(ringAt, [t.ring.x, ringAt[1], t.ring.z]), trade: "the market" } : { at: d1.at, face: d1.face, trade: d1.trade };
        const way = route(d0.at, end.at);
        if (!way) {
          TOWNSFOLK.noWay++;
          continue;
        }
        const out: Load | null = evening ? "lantern" : CARRY[Math.floor(dice(n * 1.9) * CARRY.length)];
        const back: Load | null = evening ? "lantern" : CARRY[Math.floor(dice(n * 2.7) * CARRY.length)];
        const id = `tent:${d0.tent}/${evening ? "e" : "d"}${k}`;
        const at = end.trade === "the market" ? "the market in the middle" : `a ${end.trade}'s door`;
        const steps: Step[] = [walk(way, out), { kind: "do", act: dice(n + 0.2) < 0.5 ? "talk" : "point", at: end.at, face: end.face, dur: 25 + dice(n + 0.4) * 60, load: out, talks: true, skin: s }, walk([...way].reverse(), back), { kind: "do", act: "give", at: d0.at, face: d0.face, dur: 4, load: back, skin: s }, { kind: "in", at: d0.at, dur: 40 + dice(n + 0.6) * 200 }];
        add({
          id, who: lookFor(id, C5[Math.floor(dice(n * 1.3) * 5)]), name: null, kind: "walker", reason: `walks the lanes of ${s.name} from a tent to ${at}${evening ? " with a lantern" : ` with ${out === "egg" ? "an egg" : `a ${out}`}`}, and haggles there`,
          back: `walks back through the lanes from ${at} to the tent on ${s.name}${evening ? "" : ` with ${back === "egg" ? "an egg" : `a ${back}`}`}`, from: `the tent on ${s.name}`, to: at, steps, period: periodOf(steps), offset: dice(n * 1.9) * 2000,
          hours: evening ? [17.5 + dice(n), 22.5 + dice(n + 1)] : [7 + dice(n) * 1.5, 17.5 + dice(n + 1)], turn: 2,
        }, evening ? "evening" : "walkers");
      }
    }
  }
}
/** How long the crowd's loop is: four hours of the clock, most of it in the stands. */
const SHOW_PERIOD = 14400;
/** Makes every errand afresh: the graph, the routes, the footing of each loop (about twenty seconds). */
function make() {
  const t0 = performance.now();
  ensureNet();
  doorsKnown();
  const count = new Map<KindId, number>();
  /** How many walk over each bridge so far: the busy ones get their menders, fishers and knot-readers. */
  const busy = new Map<string, number>();
  let n = 0;
  const later: { p: Person; h: HomeSpec; door: number }[] = [];
  /** who has no errand yet: for the market round */
  const idle: { p: Person; h: HomeSpec; door: number }[] = [];
  /** Gives a person the first of `rows` that has a far end and a way there; the errand, or null. */
  const place = (p: Person, h: HomeSpec, door: number, reach: number[], rows: Row[], bridge?: string): Errand | null => {
    const from_ = homeName(h);
    for (const row_ of rows) {
      // Who works in a tent on a skin works on that skin: sells at a stall, beats and stitches its cloth, drums.
      const end = endFor(row_, reach, door, n, busy, bridge, h.skin ? h.skin : undefined);
      if (!end) continue;
      // At an eggline stop, the stop's own work and words.
      const w = row_.id === "eggway" && end.stop ? WORK[end.stop] : null;
      const row: Row = w ? { ...row_, there: w.act, out: w.load, back: w.load, say: w.say, home: w.home } : row_;
      const side = (dice(n + 0.3) - 0.5) * 1.2;
      const stay = row.stay * (0.6 + 0.4 * dice(n + 0.5));
      const group = row.group ?? 1;
      const m = loopOf(row, door, end, n, side, stay);
      if (!m) continue;
      const goods = row.id === "stall" ? choose(GOODS[end.skin?.use === "food" ? "food" : "trade"], n) : "";
      const period = periodOf(m.steps);
      const offset = dice(n * 1.7) * period;
      const hours = hoursFor(row, p, n, end.skin?.use);
      const walks = end.bridge ? [...m.walks, end.bridge] : m.walks;
      const e: Errand = {
        id: p.id, who: lookFor(p.id, p.calling), name: null, kind: row.id, reason: fill(row.say, from_, end.words, goods), back: fill(row.home, from_, end.words, goods),
        from: from_, to: end.words, steps: m.steps, period, offset, hours, home: h.id, walks, group: group > 1 ? { lead: p.id, k: 0 } : undefined, turn: m.turn,
      };
      if (!fit(e)) {
        MADE.unfit++;
        continue;
      }
      ERRANDS.push(e);
      // Guests follow their guide in file: people outside the books, visitors from elsewhere in the city.
      for (let k = 1; k < group; k++) {
        const g0 = loopOf(row, door, end, n, side, stay, k);
        if (!g0) continue;
        const g = sameLength(g0, period);
        const gid = `${p.id}/guest${k}`;
        const ge: Errand = {
          id: gid, who: lookFor(gid, choose(["carver", "rigger", "wingfolk", "kettler", "fogfolk"] as const, n + k)), name: null, kind: row.id,
          reason: `follows a guide from ${from_} to see ${end.words}`, back: `follows the guide back from ${end.words} to ${from_}`, from: from_, to: end.words,
          steps: g.steps, period: periodOf(g.steps), offset: (offset - k * 1.5 + period * 100) % period, hours, home: h.id, walks: g.walks, group: { lead: p.id, k }, turn: g.turn,
        };
        if (fit(ge)) ERRANDS.push(ge);
      }
      for (const x of m.walks) if (x.startsWith("bridge-")) busy.set(x, (busy.get(x) ?? 0) + 1);
      count.set(row.id, (count.get(row.id) ?? 0) + 1);
      return e;
    }
    return null;
  };
  // The well-used bridges: those the city's ways run over most, found from 600 trips between doors chosen by the dice
  // before anybody is given an errand (so what is well used doesn't hang on who was given what).
  {
    const doors = HOMES.filter((h) => DOOR.has(h.id)).map((h) => DOOR.get(h.id)!);
    const use = new Map<string, number>();
    for (let k = 0; k < 600; k++) {
      const a = doors[Math.floor(dice(k * 1.31 + 0.2) * doors.length)];
      const reach = from(a, 400).filter((i) => HOME_AT.has(i) && distTo(i) > 60);
      if (!reach.length) continue;
      const r = routeTo(reach[Math.floor(dice(k * 2.17 + 0.6) * reach.length)]);
      for (const w of r?.walks ?? []) if (w.startsWith("bridge-")) use.set(w, (use.get(w) ?? 0) + 1);
    }
    // The eighty most used for now; the fifty that the homes round them can also staff are kept (below).
    WELL_USED.push(...[...use.entries()].sort((x, y) => y[1] - x[1]).slice(0, 80).map(([id]) => id));
  }
  const wellSet = new Set(WELL_USED);
  /** One row for one person, the far end on a given skin if named (the market round, the evening). */
  const placeOn = (p: Person, h: HomeSpec, door: number, reach: number[], row: Row, skin?: string) => {
    const end = endFor(row, reach, door, n, busy, undefined, skin);
    if (!end) return null;
    const side = (dice(n + 0.3) - 0.5) * 1.2;
    const m = loopOf(row, door, end, n, side, row.stay * (0.6 + 0.4 * dice(n + 0.5)));
    if (!m) return null;
    const from_ = homeName(h);
    const period = periodOf(m.steps);
    const e: Errand = {
      id: p.id, who: lookFor(p.id, p.calling), name: null, kind: row.id, reason: fill(row.say, from_, end.words), back: fill(row.home, from_, end.words),
      from: from_, to: end.words, steps: m.steps, period, offset: dice(n * 1.7) * period, hours: hoursFor(row, p, n, end.skin?.use), home: h.id, walks: m.walks, turn: m.turn,
    };
    if (!fit(e)) return null;
    ERRANDS.push(e);
    return e;
  };
  // The homes in a mixed order, so no corner is left out when a kind runs out.
  const order = HOMES.filter((h) => DOOR.has(h.id)).map((h, i) => ({ h, k: dice(i * 0.61 + 0.3) })).sort((a, b) => a.k - b.k).map((x) => x.h);
  for (const h of order) {
    const door = DOOR.get(h.id)!;
    const hh = householdOf(h);
    // A tent on a skin and a place have staff instead of a household: a few of them go out on errands.
    const market = h.skin ? SKINS.find((k) => k.id === h.skin) : undefined;
    // A stall on a market skin has its workers besides the household (the same `…/w<n>` people the rooms lane puts
    // inside): on Old Vermeil ten, on the other markets five.
    const hands = market ? (market.id === "vermeil" ? 10 : market.use === "trade" || market.use === "food" ? 5 : 2) : 0;
    const people = hh.people.length ? [...hh.people, ...staffOf(h, hands)] : staffOf(h, h.place ? 6 : market ? hands + 3 : 3);
    const reach = from(door, 620);
    const from_ = homeName(h);
    void from_;
    // A home within 200 of a well-used bridge sends some of its people to work on it (second round).
    const nearRibs = reach.some((i) => distTo(i) <= 600 && nodes[i].id.startsWith("rib street@"));
    const nearJaw = reach.some((i) => distTo(i) <= 600 && nodes[i].id.startsWith("the lower jaw@"));
    const nearWell = reach.some((i) => distTo(i) <= 200 && /^bridge-\d+@[01]$/.test(nodes[i].id) && wellSet.has(nodes[i].id.slice(0, -2)));
    // Children of a home go together, up to three.
    const kids = people.filter((p) => p.age === "child");
    const adults = people.filter((p) => p.age !== "child" && (p.age !== "elder" || dice(n + 0.9) < 0.5));
    // The elders who stay in today are still there for the market round below.
    for (const p of people) if (p.age === "elder" && !adults.includes(p)) idle.push({ p, h, door });
    if (kids.length) {
      const row = KIND.children;
      if ((count.get("children") ?? 0) < row.most) {
        const end = endFor(row, reach, door, n + 1, busy);
        if (end) {
          const lag = 1.5;
          const base = dice(n * 1.7) * 1e4;
          const side = (dice(n + 0.3) - 0.5) * 0.6;
          const hours = hoursFor(row, kids[0], n);
          const first = loopOf(row, door, end, n + 1, side, row.stay, 0);
          const lead = first ? periodOf(first.steps) : 0;
          kids.slice(0, 3).forEach((p, k) => {
            const m0 = k ? loopOf(row, door, end, n + 1, side, row.stay, k) : first;
            if (!m0) return;
            const m = sameLength(m0, lead);
            const period = periodOf(m.steps);
            const ce: Errand = {
              id: p.id, who: lookFor(p.id, p.calling, true), name: null, kind: "children", reason: `${p.name.split(" ")[0]} and the others ${fill(row.say, from_, end.words)}`,
              back: `${p.name.split(" ")[0]} and the others ${fill(row.home, from_, end.words)}`, from: from_, to: end.words, steps: m.steps, period, offset: (base - k * lag + period * 100) % period, hours, home: h.id, walks: m.walks,
              group: { lead: kids[0].id, k }, turn: m.turn,
            };
            if (fit(ce)) ERRANDS.push(ce);
          });
          count.set("children", (count.get("children") ?? 0) + 1);
        }
      }
    }
    for (const p of adults) {
      n++;
      // A tent's staff work on its own skin; on a market skin they keep its stalls first (whatever the stall count).
      const rows = !h.skin
        ? rowsFor(p, h, count)
        : market?.id === "vermeil" && !count.get("juggler") && p.age === "adult"
          ? [KIND.juggler, KIND.stall]
        : market && (market.use === "trade" || market.use === "food") && p.age !== "child"
          ? market.id === "vermeil" ? [KIND.stall, KIND.buyer] : [KIND.stall, ...rowsFor(p, h, count).filter((r) => "skin" in r.to && r.id !== "stall")]
          : rowsFor(p, h, count).filter((r) => "skin" in r.to);
      // Those whose work is on a bridge wait for the second round, when the busy bridges are known.
      // The street under the Ribs and the jaw draw those who live within reach of them (they are few places).
      if (!h.skin && nearRibs && (count.get("ribs") ?? 0) + (count.get("ribstall") ?? 0) < 70 && dice(n + 0.37) < 0.4) {
        if (place(p, h, door, reach, [KIND.ribstall, KIND.ribs].filter((r) => (count.get(r.id) ?? 0) < r.most))) continue;
      }
      if (!h.skin && nearJaw && (count.get("jaw") ?? 0) < 30 && dice(n + 0.53) < 0.4) {
        if (place(p, h, door, reach, [KIND.jaw])) continue;
      }
      if (!h.skin && rows.some((r) => BRIDGE_WORK.includes(r.id)) && (BRIDGE_WORK.includes(rows[0]?.id) || (nearWell && dice(n + 0.71) < 0.7))) {
        later.push({ p, h, door });
        continue;
      }
      if (!place(p, h, door, reach, rows.filter((r) => !BRIDGE_WORK.includes(r.id)).slice(0, 5))) MADE.noWay++, idle.push({ p, h, door });
    }
  }
  MADE.took.first = Math.round(performance.now() - t0);
  // Second round: the bridges most walked over are the well-used ones; each gets people at work on it (menders, fishers,
  // knot-readers, fryers at its head, old people watching the fog from its rail) until at least nine are on it at noon,
  // counted at many moments; then the rest go to bridges that have nobody.
  const onBridge = expected();
  // Who of them can reach which well-used bridge, and how far they walk to it: the nearest go first, so that their
  // loop is mostly the work on the bridge and little the walk.
  const offers: { k: number; id: string; d: number }[] = [];
  // Those who found nothing to do in the first round may come too.
  later.push(...idle.splice(0));
  later.forEach(({ door }, k) => {
    for (const i of from(door, 450)) {
      const id = nodes[i].id;
      if (/^bridge-\d+@[01]$/.test(id) && WELL_USED.includes(id.slice(0, -2))) offers.push({ k, id: id.slice(0, -2), d: distTo(i) });
    }
  });
  // Scarce first: the bridge with the fewest people left who could come takes the nearest of them, until each has
  // twelve at noon (counted as the share of their loop they stand there) or nobody is left for it.
  const cands = new Map<string, { k: number; d: number }[]>();
  for (const o of offers) (cands.get(o.id) ?? cands.set(o.id, []).get(o.id)!).push({ k: o.k, d: o.d });
  for (const list of cands.values()) list.sort((x, y) => x.d - y.d);
  // Well-used, in the end: the forty most walked over (in their order) of those with at least twenty who could come to work
  // on them; the rest are crossed often but lie where few live.
  const keep = WELL_USED.filter((id) => (cands.get(id)?.length ?? 0) >= 20).slice(0, 40);
  WELL_USED.splice(0, WELL_USED.length, ...keep);
  for (const id of [...cands.keys()]) if (!keep.includes(id)) cands.delete(id);
  const taken = new Set<number>();
  const work = (k: number, target: string | null) => {
    const { p, h, door } = later[k];
    n++;
    const reach = from(door, 470);
    // By day, not the lamplighters: they are out at dusk.
    // Who is sent to a well-used bridge works there the whole day (a fryer's pan, a fisher's net, a knot-reader's
    // round of the knots, an old one on a cushion at the rail): the far end of their errand is a day's stay.
    const rows = rowsFor(p, h, count).filter((r) => BRIDGE_WORK.includes(r.id) && (r.id !== "lamps" || !target)).map((r) => (target ? { ...r, stay: 9000, far: [0, 470] as [number, number] } : r));
    return place(p, h, door, reach, rows.slice(0, 4), target ?? undefined);
  };
  for (let guard = 0; guard < 4000; guard++) {
    let best: string | null = null;
    let left = Infinity;
    for (const [id, list] of cands) {
      if ((onBridge.get(id) ?? 0) >= 12) continue;
      while (list.length && taken.has(list[0].k)) list.shift();
      if (list.length && list.length < left) (left = list.length), (best = id);
    }
    if (!best) break;
    const c = cands.get(best)!.shift()!;
    MADE.short++;
    const e = work(c.k, best);
    MADE.well[best] = MADE.well[best] ?? [0, 0];
    MADE.well[best][0]++;
    if (!e) continue;
    MADE.well[best][1]++;
    taken.add(c.k);
    MADE.onTarget++;
    // What the newcomer adds on their bridge at noon: the share of their loop they stand there.
    if (isOut(e, 12)) onBridge.set(best, (onBridge.get(best) ?? 0) + e.steps[1].dur / e.period);
  }
  // The rest: to a bridge in reach that has nobody yet, else what else they do.
  later.forEach(({ p, h, door }, k) => {
    if (taken.has(k)) return;
    MADE.later++;
    const reach = from(door, 260);
    const empty = [...new Set(reach.filter((i) => /^bridge-\d+@[01]$/.test(nodes[i].id)).map((i) => nodes[i].id.slice(0, -2)))].filter((id) => (onBridge.get(id) ?? 0) < 1);
    const target = empty.length ? empty[Math.floor(dice(n + 0.2) * empty.length)] : null;
    const e = target ? work(k, target) : null;
    if (e && target && isOut(e, 12)) onBridge.set(target, (onBridge.get(target) ?? 0) + e.steps[1].dur / e.period);
    if (!e && !place(p, h, door, from(door, 620), rowsFor(p, h, count).filter((r) => !BRIDGE_WORK.includes(r.id)).slice(0, 4))) MADE.noWay++, idle.push({ p, h, door });
  });
  MADE.took.second = Math.round(performance.now() - t0);
  // The post: at each crown a courier lands on, a keeper from a home on that rock waits by the perch, holds the letters
  // out while the bird is down and ties the replies on. At The Apron, handlers unload the skydray's cabin.
  const keeper = (rock: string, spot: P3, ground: string, id: string, say: string, home: string, steps: (m: Made) => Step[] | null, post: Errand["post"]) => {
    const homes = HOMES.filter((h) => h.rock === rock && DOOR.has(h.id)).sort((x, y) => far(x.sill, spot) - far(y.sill, spot));
    for (const h of homes.slice(0, 12)) {
      const door = DOOR.get(h.id)!;
      const reach = from(door, 400);
      const ends = nodesOn(ground).filter((i) => distTo(i) < Infinity);
      for (const node of ends) {
        const last = over(ground, nodes[node].at, spot);
        if (!last) continue;
        const end: End = { node, spot, last, words: say, face: towards(spot, nodes[node].at) };
        const row: Row = { ...(post?.ferry ? KIND.unload : KIND.post), there: "wait" };
        const m = loopOf(row, door, end, n, 0, 600);
        if (!m) continue;
        const st = steps(m);
        if (!st) continue;
        const people = householdOf(h).people.filter((p) => p.age === "adult" && !ERRANDS.some((e) => e.id === p.id));
        const p = people[0];
        const pid = p?.id ?? `${h.id}/${id}`;
        const period = periodOf(st);
        const ke: Errand = {
          id: pid, who: lookFor(pid, p?.calling ?? "wingfolk"), name: null, kind: post?.ferry ? "unload" : "post", reason: fill(say, homeName(h), ""), back: fill(home, homeName(h), ""),
          from: homeName(h), to: say.match(/to (.*?)(,|$)/)?.[1] ?? rock, steps: st, period, offset: st[0].dur + 30, hours: [6, 20], home: h.id, walks: m.walks, turn: st.length - 3, post,
        };
        // room on the way too (Hostile Audit 1: a keeper walked through a cable and two through rock)
        if (!fit(ke)) continue;
        ERRANDS.push(ke);
        void reach;
        return true;
      }
    }
    return false;
  };
  for (const post of POSTS)
    for (const end of ["a", "b"] as const) {
      const perch = post[end];
      const b = perch.rock.bodies.reduce((m, q) => (q.top > m.top ? q : m));
      const bi = perch.rock.bodies.indexOf(b);
      const spot0: P3 = [perch.at[0] + 1.4, perch.at[1], perch.at[2] + 0.4];
      const y = topAt(b, spot0[0], spot0[2]);
      if (!Number.isFinite(y)) continue;
      const spot: P3 = [spot0[0], y, spot0[2]];
      const where_ = rockName(perch.rock.id);
      keeper(perch.rock.id, spot, `${perch.rock.id}/${bi}`, `post-${end}`, `goes from {a} to the perch on the crown of ${where_} to meet ${post.name} with the letters, and ties the replies on`, `comes back from the crown of ${where_} to {a} with the letters ${post.name} brought`,
        (m) => {
          // The whole stay by the perch is in the loop of the bird: it is there at every landing.
          const st = m.steps;
          (st[1] as Do).dur = Math.ceil(10800 / post.period) * post.period;
          return st;
        }, { id: post.id, end });
    }
  for (const f of FERRIES)
    for (let k = 0; k < 3; k++) {
      const body = ROCK[f.rock].bodies[f.body];
      const at0: P3 = [f.pad[0] + (k - 1) * 1.1, f.pad[1], f.pad[2] + 1.8];
      const y0 = topAt(body, at0[0], at0[2]);
      const ys = topAt(body, f.stack[0], f.stack[2]);
      if (!Number.isFinite(y0) || !Number.isFinite(ys)) continue;
      const spot: P3 = [at0[0], y0, at0[2]];
      const stack: P3 = [f.stack[0], ys, f.stack[2]];
      const ground = `${f.rock}/${f.body}`;
      const where_ = rockName(f.rock);
      keeper(f.rock, spot, ground, `ferry-${k}`, `goes from {a} to the crown of ${where_} to unload ${f.name}'s cabin and stack the baskets`, `comes back from the crown of ${where_} to {a} when ${f.name} has flown`,
        (m) => {
          // At the cabin, then to the stack with a basket and back: as many times as fit in the stay.
          const there = m.steps[1] as Do;
          const go = over(ground, spot, stack);
          if (!go) return null;
          const cycle: Step[] = [];
          for (let r = 0; r < Math.ceil(10800 / f.period); r++) {
            cycle.push({ ...there, act: "haul", dur: 10, load: null });
            cycle.push(walkOf(go.pts, SPEED * 0.6, "basket", null, 0, go.skins, go.room));
            cycle.push({ kind: "do", act: "give", at: stack, face: towards(stack, spot), dur: 5, load: "basket" });
            cycle.push(walkOf([...go.pts].reverse(), SPEED * 0.8, null, null, 0, [...go.skins].reverse(), [...go.room].reverse()));
          }
          return [m.steps[0], ...cycle, ...m.steps.slice(2)];
        }, { id: f.id, end: "b", ferry: true });
    }
  // The market round: whoever is free goes to buy at Old Vermeil, in front of its tables; and in the evening a share of
  // the grown-ups go out again, with a jug, to the night stalls of the food skins (their day's errand is over by then:
  // the evening errand starts after it ends, so one person is never in two places).
  const vermeil: Row = { ...KIND.buyer, to: { skin: ["trade"] }, far: [5, 900], stay: 240 };
  const given = new Set(ERRANDS.map((e) => e.id));
  for (const { p, h, door } of idle) {
    if (given.has(p.id)) continue;
    given.add(p.id);
    n++;
    const reach = from(door, 650);
    const on = reach.filter((i) => nodes[i].ground === "skin vermeil");
    if (!on.length) continue;
    const e = placeOn(p, h, door, reach, vermeil, "vermeil");
    if (e) MADE.market++;
  }
  const dayFolk = ERRANDS.filter((e) => e.home && /\/(p|w)\d+$/.test(e.id) && e.hours[1] < 20.6 && e.hours[0] < e.hours[1] && !e.post);
  for (let k = 0; k < dayFolk.length; k++) {
    const e0 = dayFolk[k];
    if (dice(k * 1.91 + 0.4) > 0.5 || MADE.evening >= 600) continue;
    const h = HOMES.find((x) => x.id === e0.home)!;
    const door = DOOR.get(h.id)!;
    const p = householdOf(h).people.find((x) => x.id === e0.id) ?? staffOf(h, 16).find((x) => x.id === e0.id);
    if (!p) continue;
    n++;
    const reach = from(door, 450);
    const row: Row = { ...KIND.supper, hours: [e0.hours[1] + 0.4, 23.5] };
    const e = placeOn(p, h, door, reach, row);
    if (e) {
      e.hours = [e0.hours[1] + 0.4 + dice(k + 0.2) * 0.8, 22.5 + dice(k + 0.3)];
      e.evening = true;
      MADE.evening++;
    }
  }
  MADE.took.post = Math.round(performance.now() - t0);
  // Nobody walks where there is nothing under the feet: a way that steps off the ground somewhere (an odd landing, a
  // crown that changed) is not taken; that person stays at home today. The footing check asks the same surfaces.
  for (let i = ERRANDS.length - 1; i >= 0; i--) {
    const e = ERRANDS[i];
    if (e.turn === undefined) continue;
    for (let k = 0; k < 24; k++) {
      const t = (k / 24) * e.period - e.offset;
      const now = where(e, t, false);
      if (!now.hidden && !stands(now.at, t, 0.45, 0.35)) {
        ERRANDS.splice(i, 1);
        MADE.footless++;
        MADE.footlessBy[e.kind] = (MADE.footlessBy[e.kind] ?? 0) + 1;
        break;
      }
    }
  }
  MADE.took.footing = Math.round(performance.now() - t0);
  // Who of a group would come within a step of another of it stays at home today (the file is kept, never crowded).
  {
    const groups = new Map<string, Errand[]>();
    for (const e of ERRANDS) if (e.group) (groups.get(e.group.lead) ?? groups.set(e.group.lead, []).get(e.group.lead)!).push(e);
    const out = new Set<Errand>();
    for (const list of groups.values()) {
      const period = Math.max(...list.map((e) => e.period));
      for (let k = 0; k < 240; k++) {
        const t = (k / 240) * period;
        const now = list.map((e) => (out.has(e) ? null : where(e, t, false)));
        for (let a = 0; a < list.length; a++)
          for (let b = a + 1; b < list.length; b++) {
            const [na, nb] = [now[a], now[b]];
            if (!na || !nb || na.hidden || nb.hidden || out.has(list[b])) continue;
            if (Math.hypot(na.at[0] - nb.at[0], na.at[2] - nb.at[2]) < 0.4 && Math.abs(na.at[1] - nb.at[1]) < 1.2) out.add(list[b].group!.k ? list[b] : list[a]);
          }
      }
    }
    for (let i = ERRANDS.length - 1; i >= 0; i--) if (out.has(ERRANDS[i])) ERRANDS.splice(i, 1), MADE.crowded++;
  }
  // A group without its first walks with nobody: they stay at home together.
  const leads = new Set(ERRANDS.map((e) => e.id));
  for (let i = ERRANDS.length - 1; i >= 0; i--) if (ERRANDS[i].group && !leads.has(ERRANDS[i].group!.lead)) ERRANDS.splice(i, 1);
  // A courier lands only where somebody waits for it: a post with nobody at one of its ends is given up (its keeper
  // at the other end stays home), and so is a ferry with no handlers.
  for (let i = POSTS.length - 1; i >= 0; i--) {
    const p = POSTS[i];
    const ends = new Set(ERRANDS.filter((e) => e.post?.id === p.id).map((e) => e.post!.end));
    if (ends.size < 2) {
      POSTS.splice(i, 1);
      for (let j = ERRANDS.length - 1; j >= 0; j--) if (ERRANDS[j].post?.id === p.id) ERRANDS.splice(j, 1);
    }
  }
  for (let i = FERRIES.length - 1; i >= 0; i--) if (!ERRANDS.some((e) => e.post?.id === FERRIES[i].id)) FERRIES.splice(i, 1);
  // Named citizens: one in so many of the grown-ups on an errand, with their name from the books.
  const grown = ERRANDS.filter((e) => e.home && !e.group && !e.evening && /\/p\d+$/.test(e.id));
  const step = Math.max(1, Math.floor(grown.length / 40));
  const picked = grown.filter((_, i) => i % step === 0).slice(0, 40);
  const names = picked.map((e) => householdOf(HOMES.find((h) => h.id === e.home)!).people.find((p) => p.id === e.id)!);
  picked.forEach((e, k) => {
    const p = names[k];
    e.name = p.name;
    CITIZENS.push({
      name: p.name, calling: p.calling, home: e.home!, homePlace: e.from, homeId: e.home!, job: p.job, shift: e.hours,
      friends: ["", ""], grudge: "", errand: e,
    });
  });
  CITIZENS.forEach((c, k) => {
    const others = CITIZENS.filter((o) => o !== c).map((o) => o.name);
    c.friends = [others[(k * 3 + 2) % others.length], others[(k * 7 + 5) % others.length]];
    if (c.friends[0] === c.friends[1]) c.friends[1] = others[(k * 7 + 6) % others.length];
    c.grudge = GRUDGES(k, others);
  });
  // The Skull: a guest at each box's door, children in the gap where a tooth is missing; the show's people, up out of the
  // hatch from their rooms under the arena; and the crowd, from their homes all over the city, in at the portal.
  MADE.took.skull0 = Math.round(performance.now() - t0);
  SPOTS.forEach((sp, j) => {
    const calling = choose(["carver", "rigger", "wingfolk", "kettler", "fogfolk"] as const, n + 0.3);
    const id = `skull/${j}`;
    const who = lookFor(id, calling, sp.kind === "gap");
    const [a, b]: [Act, Act] = sp.kind === "box" ? ["talk", "point"] : ["cheer", "talk"];
    const what = sp.kind === "box" ? "watches from a private box in one of the Guest's teeth, curtain open" : "sits in the gap where the Guest's tooth is missing, which belongs to the children, free";
    const steps: Step[] = [{ kind: "do", act: a, at: sp.at, face: sp.face, dur: 14 + dice(j) * 8, load: null, talks: a === "talk" }, { kind: "do", act: b, at: sp.at, face: sp.face, dur: 10 + dice(j + 1) * 6, load: null, talks: b === "talk" }];
    ERRANDS.push({ id, who, name: null, kind: "spectator", reason: what, back: what, from: "the Skull", to: "the Skull", steps, period: periodOf(steps), offset: dice(j * 1.7) * 30, hours: [13, 21.5] });
    n++;
  });
  const before = ERRANDS.length;
  arenaErrands(() => n++);
  // rules lane, 28 Dec: the arena's, the Long Table's and the townsfolk's errands are made after the pass above that keeps
  // a group's people apart, so it is done again for them, and whoever of them would stand on nothing stays home.
  {
    const added = new Set(ERRANDS.slice(before));
    // (at the moments the footing check of checks.ts looks at, as well as fit's)
    const footed = (e: Errand) => {
      for (let k = 0; k < 24; k++) {
        const t = (k / 24) * e.period - e.offset + e.period * 3;
        const now = where(e, t);
        if (!now.hidden && !stands(now.at, t, 0.45, 0.35)) return false;
      }
      return fit(e, false);
    };
    for (let i = ERRANDS.length - 1; i >= before; i--) if (!footed(ERRANDS[i])) ERRANDS.splice(i, 1), MADE.footless++;
    const groups = new Map<string, Errand[]>();
    for (const e of ERRANDS) if (e.group) (groups.get(e.group.lead) ?? groups.set(e.group.lead, []).get(e.group.lead)!).push(e);
    const out = new Set<Errand>();
    for (const list of groups.values()) {
      if (!list.some((e) => added.has(e))) continue;
      const period = Math.max(...list.map((e) => e.period));
      for (let k = 0; k < 240; k++) {
        const t = (k / 240) * period;
        const now = list.map((e) => (out.has(e) ? null : where(e, t, false)));
        for (let a = 0; a < list.length; a++)
          for (let b = a + 1; b < list.length; b++) {
            const [na, nb] = [now[a], now[b]];
            if (!na || !nb || na.hidden || nb.hidden || out.has(list[b])) continue;
            if (Math.hypot(na.at[0] - nb.at[0], na.at[2] - nb.at[2]) < 0.4 && Math.abs(na.at[1] - nb.at[1]) < 1.2) out.add(list[b].group!.k ? list[b] : list[a]);
          }
      }
    }
    for (let i = ERRANDS.length - 1; i >= 0; i--) if (out.has(ERRANDS[i])) ERRANDS.splice(i, 1), MADE.crowded++;
    const leads = new Set(ERRANDS.map((e) => e.id));
    for (let i = ERRANDS.length - 1; i >= 0; i--) if (ERRANDS[i].group && !leads.has(ERRANDS[i].group!.lead)) ERRANDS.splice(i, 1);
  }
  MADE.took.skull = Math.round(performance.now() - t0);
  // At each landing of a Long Swing, a hauler catches the basket and pushes it off again: the swing's feet.
  for (const sw of SWINGS)
    for (const [end, other] of [[sw.a, sw.b], [sw.b, sw.a]] as const) {
      const id = `${sw.id}/hauler/${far(end, sw.a) < 1 ? "a" : "b"}`;
      const who = lookFor(id, n % 3 ? "rigger" : "carver");
      const face = towards(end, other);
      const l = Math.hypot(other[0] - end[0], other[2] - end[2]) || 1;
      const back: P3 = [end[0] - ((other[0] - end[0]) / l) * 1.1, end[1], end[2] - ((other[2] - end[2]) / l) * 1.1];
      const what = `catches ${sw.id.replace("swing-", "Long Swing ")} at its landing and pushes it off again, so it never stops`;
      const steps: Step[] = [{ kind: "do", act: "haul", at: back, face, dur: 30, load: null }, { kind: "do", act: "wait", at: back, face, dur: 8, load: null }];
      ERRANDS.push({ id, who, name: null, kind: "hauler", reason: what, back: what, from: sw.id, to: sw.id, steps, period: periodOf(steps), offset: dice(n) * 38, hours: [0, 24] });
      n++;
    }
  // On each sand lift's jetty, its operator: fills the bag from the hopper or lets the sand run.
  for (const l of LIFTS) {
    const id = `${l.id}/operator`;
    const at = l.jetty[0];
    const what = `works the sand lift on ${rockName(l.rock)}: fills the bag to bring the cage up, lets the sand run to send it down`;
    const steps: Step[] = [{ kind: "do", act: "haul", at, face: towards(at, l.top), dur: 30, load: null }, { kind: "do", act: "grease", at, face: towards(at, l.top), dur: 10, load: "pail", one: true }];
    ERRANDS.push({ id, who: lookFor(id, "carver"), name: null, kind: "hauler", reason: what, back: what, from: l.id, to: l.id, steps, period: periodOf(steps), offset: dice(n) * 40, hours: [0, 24] });
    n++;
  }
  MADE.ms = Math.round(performance.now() - t0);
  MADE.people = ERRANDS.length;
  for (const e of ERRANDS) MADE.kinds[e.kind] = (MADE.kinds[e.kind] ?? 0) + 1;
}
/** What the bake and its test compare: everything making the errands leaves behind. */
export const madeState = () => ({ errands: ERRANDS, citizens: CITIZENS, well: [...WELL_USED], made: { ...MADE, ms: 0, took: {}, from: "made" }, posts: POSTS.map((p) => p.id), ferries: FERRIES.map((f) => f.id) });
let loaded = false;
let readyNow: () => void = () => {};
/** Whether the errands are there (at once in Node and without a bake; in the browser when their file has come). */
export const errandsLoaded = () => loaded;
/** Settles when the errands are there. */
export const errandsReady = new Promise<void>((r) => (readyNow = r));
const done = () => {
  loaded = true;
  readyNow();
};
{
  const t0 = performance.now();
  const meta = BAKED_META;
  if (meta) {
    WELL_USED.push(...meta.well);
    Object.assign(MADE, meta.made);
    // The couriers and the skydray without a keeper at both ends were given up when the errands were made.
    for (let i = POSTS.length - 1; i >= 0; i--) if (!meta.posts.includes(POSTS[i].id)) POSTS.splice(i, 1);
    for (let i = FERRIES.length - 1; i >= 0; i--) if (!meta.ferries.includes(FERRIES[i].id)) FERRIES.splice(i, 1);
    MADE.from = "bake";
    const fill = (big: BakedBig | null) => {
      if (!big || big.key !== meta.key) {
        console.warn("life: the big bake is missing or from another key: making the errands afresh");
        ERRANDS.length = 0;
        WELL_USED.length = 0;
        make();
        return done();
      }
      const t1 = performance.now();
      const d = decode({ ...meta, ...big });
      ERRANDS.push(...d.errands);
      CITIZENS.push(...d.citizens);
      MADE.ms = Math.round(performance.now() - t1);
      done();
    };
    if (inNode) fill(loadBigSync());
    else void loadBigAsync().then(fill);
    MADE.ms = Math.round(performance.now() - t0);
  } else {
    make();
    done();
  }
}

export { nearestOn };
