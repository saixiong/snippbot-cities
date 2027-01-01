/**
 * A day of every person, as legs: from one place to the next at an hour, for a reason one can see, with what it
 * carries. Where somebody is at an hour is worked out from the plan alone, so any moment can be drawn and checked.
 *
 * At the Kindling everybody outdoors stops and hums until the light has come down to them; walkers stand where they
 * are, and those indoors set out only once it has reached their door.
 */
import { dice, far, flat, mix, type V3 } from "../base";
import { KINDLING } from "../air";
import { wakesAt } from "../dwell";
import { HOMES } from "../homes";
import { NODES } from "../net";
import { SUPPER } from "../green/supper";
import type { Load } from "./kin";
import { drawnGround } from "./ground";
import { NAMED, PEOPLE, TOOL, type Person } from "./folk";
import { onWay, openThrough, pathFrom, reverse, sideStep, treeTo, walkAt, wayLength, type Path, type Regime, type Spot } from "./paths";
import { homeSite, KEEPER_AT, nearestSite, SITE, SITES, sitesWith, topOf, type Act, type Site, type Stand } from "./sites";
import { doorOf, roundFor, sayBack, sayOut, type Round } from "./errands";
import { SELLS, STALL_KINDS, STALLS, type StallKind } from "./market";

export interface Leg {
  t0: number;
  /** when it gets there, and when it leaves again */
  t1: number;
  until: number;
  from: Site;
  site: Site;
  why: string;
  load: Load;
  speed: number;
  /** off the stand it was at, along the roads, and onto the stand it goes to */
  head: Piece | null;
  path: Path | null;
  tail: Piece | null;
  long: number;
  stand: Stand | null;
  /** standing still for the Kindling, on the way */
  pause: [number, number] | null;
  /** the k-th at its place: where it stands there */
  k: number;
  /** on an errand of the table: which, and whether going or coming back */
  kind?: string;
  way?: "out" | "back";
}
/** A bit of walking off the roads' nodes: along one way to a stand, or across a cap. */
type Piece = { way: number; d0: number; d1: number; s0: number; s1: number } | { cap: string; line: V3[] };
const pieceLong = (q: Piece) => ("way" in q ? Math.abs(q.d1 - q.d0) + Math.abs(q.s1 - q.s0) * 0.5 : q.line.reduce((l, p, i) => (i ? l + flat(q.line[i - 1], p) : 0), 0));
const spot: Spot = { p: [0, 0, 0], dx: 0, dz: 1, way: -1, half: 1 };
/** the cap under the last point a piece gave, when it was on a cap */
let capOn = "";
const pieceAt = (q: Piece, f: number, out: Spot) => {
  if ("way" in q) {
    onWay(q.way, mix(q.d0, q.d1, f), out);
    if (q.d1 < q.d0) {
      out.dx = -out.dx;
      out.dz = -out.dz;
    }
    // sideStep measures across the way's own run, not the walker's
    const flip = q.d1 < q.d0 ? -1 : 1;
    return sideStep(out, mix(q.s0, q.s1, f) * flip);
  }
  const c = topOf(q.cap)!;
  let left = f * pieceLong(q);
  let i = 1;
  while (i < q.line.length - 1 && left > flat(q.line[i - 1], q.line[i])) left -= flat(q.line[i - 1], q.line[i++]);
  const [a, b] = [q.line[i - 1], q.line[i]];
  const l = flat(a, b) || 1;
  const x = mix(a[0], b[0], Math.min(1, left / l));
  const z = mix(a[2], b[2], Math.min(1, left / l));
  const d = Math.hypot(x - c.x, z - c.z);
  out.p = [x, drawnGround(x, z, c.top(d, Math.atan2(x - c.x, z - c.z)), 0.6), z];
  out.dx = (b[0] - a[0]) / l;
  out.dz = (b[2] - a[2]) / l;
  out.way = -1;
  out.half = 9;
  capOn = q.cap;
  return out;
};
/** From a site's node to one of its stands, and back. */
const toStand = (site: Site, st: Stand, back: boolean): Piece | null => {
  const node = NODES[site.node].p;
  if ("way" in st.on) {
    const L = wayLength(st.on.way);
    const w = st.on.way;
    const atA = far(onWay(w, 0, { ...spot }).p, node) < 0.5;
    const atB = !atA && far(onWay(w, L, { ...spot }).p, node) < 0.5;
    const dn = atA ? 0 : atB ? L : st.on.d;
    const q = { way: w, d0: dn, d1: st.on.d, s0: 0, s1: st.on.side };
    return back ? { way: w, d0: q.d1, d1: q.d0, s0: q.s1, s1: q.s0 } : q;
  }
  const line = [node, ...(st.on.via ?? []), st.p];
  return { cap: st.on.cap, line: back ? line.reverse() : line };
};

const K0 = KINDLING.from;
const KL = KINDLING.long;
/** When the Kindling's light has come down to a height. */
export const lightAt = (y: number) => K0 + KL * wakesAt(y);
const homeNode = (p: Person) => (p.home >= 0 ? HOMES[p.home].door.node : SITE[guestOf(p)].node);
const guestOf = (p: Person) => {
  const g = sitesWith("guest", { outdoor: false });
  return g[p.id % g.length].id;
};
const startSite = (p: Person) => (p.home >= 0 ? homeSite(p.home) : SITE[guestOf(p)]);

// ── one leg ──────────────────────────────────────────────────────────
const pathBetween = (a: Site, b: Site, r: Regime) => {
  if (a.node === b.node) return pathFrom(a.node, treeTo(b.node, r));
  // to a home, read the tree of the place one leaves: homes are many, places few
  if (b.tags.includes("home") && !a.tags.includes("home")) {
    const back = pathFrom(b.node, treeTo(a.node, r));
    return back && reverse(back);
  }
  return pathFrom(a.node, treeTo(b.node, r));
};
const posOf = (leg: Leg, d: number, side: number, out: Spot) => {
  let left = d;
  if (leg.head) {
    const l = pieceLong(leg.head);
    if (left <= l) return pieceAt(leg.head, l ? left / l : 1, out);
    left -= l;
  }
  if (leg.path) {
    // to one side on the way, but in the middle where it joins a stand or a door, so that nobody jumps there
    const L = leg.path.long;
    const s = side * Math.min(1, Math.max(0, left) / 3, Math.max(0, L - left) / 3);
    if (left <= L || !leg.tail) return walkAt(leg.path, left, s, out);
    left -= leg.path.long;
  }
  if (leg.tail) {
    const l = pieceLong(leg.tail);
    return pieceAt(leg.tail, l ? Math.min(1, left / l) : 1, out);
  }
  const q = NODES[leg.site.node].p;
  Object.assign(out, { p: [...q], dx: 0, dz: 1, way: -1, half: 0.6 });
  return out;
};
let made = 0;
/** Each diner at the long table has a seat of their own: given out in turn, the same every time. */
const seats = [new Map<number, number>(), new Map<number, number>()];
/**
 * The order the seats are given in: small groups first, two facing two across the table with three empty seats
 * between groups, so a light meal sits in companies that talk; a full one fills the gaps afterwards.
 */
const SEAT_ORDER = (() => {
  const all = SUPPER.seats.map((s, i) => ({ i, s: s.s, off: s.off - SUPPER.table.off }));
  const rowA = all.filter((x) => x.off > 0.5).sort((a, b) => a.s - b.s);
  const rowB = all.filter((x) => x.off < -0.5).sort((a, b) => a.s - b.s);
  const out: number[] = [];
  for (let at = 0; at + 1 < Math.min(rowA.length, rowB.length); at += 5) out.push(rowA[at].i, rowA[at + 1].i, rowB[at].i, rowB[at + 1].i);
  for (const x of all) if (!out.includes(x.i)) out.push(x.i);
  return out;
})();
const seatOf = (p: Person, t: number) => {
  const m = seats[t % 24 < 15 ? 0 : 1];
  if (!m.has(p.id)) m.set(p.id, m.size);
  return SEAT_ORDER[m.get(p.id)! % SEAT_ORDER.length];
};
/**
 * Who keeps which of the Moonmarket's stalls: of the grown night shift, weavers keep silk, players horns and masks,
 * cooks dream-tea and night-fruit, traders any; those living nearest first, one to a stall, the same every time.
 */
let keeps: Map<number, number> | null = null;
export const stallOf = (p: Person): number | undefined => {
  if (!keeps) {
    keeps = new Map();
    const mm = SITE.moonmarket;
    if (mm && STALLS.length) {
      const tree = treeTo(mm.node, 0);
      const suits: Record<string, readonly StallKind[]> = { weaver: ["silk"], player: ["horns", "masks"], cook: ["tea", "fruit"], trader: STALL_KINDS };
      const free = new Set(STALLS.map((s) => s.i));
      for (const craft of ["weaver", "player", "cook", "trader"]) {
        const who = PEOPLE.filter((q) => q.shift === "night" && q.age === "grown" && q.craft === craft && q.home >= 0)
          .map((q) => ({ q, d: tree.dist[homeNode(q)] }))
          .filter((x) => Number.isFinite(x.d) && x.d < 1000)
          .sort((a, b) => a.d - b.d);
        for (const { q } of who) {
          const pick = STALLS.find((s) => free.has(s.i) && suits[craft].includes(s.kind));
          if (!pick) break;
          free.delete(pick.i);
          keeps.set(q.id, pick.i);
        }
      }
    }
  }
  return keeps.get(p.id);
};
/** Everybody sent to an outdoor place, and where they stand there: nobody is given a place somebody else is in. */
const held = new Map<string, { p: V3; leg: Leg }[]>();
/** as far as two bodies need, with their arms before them */
const APART = 0.65;
const freeStand = (site: Site, k: number, from: number, to: number): Stand => {
  const there = (held.get(site.id) ?? []).filter((h) => h.leg.t1 < to && (h.leg.until || Infinity) > from);
  let [best, gap]: [Stand | null, number] = [null, -1];
  for (let i = 0; i < 24; i++) {
    const st = site.stand!(k + i * 7);
    let d = Infinity;
    for (const h of there) d = Math.min(d, far(h.p, st.p));
    if (d >= APART) return st;
    if (d > gap) [best, gap] = [st, d];
  }
  return best!;
};
const walk = (p: Person, from: Site, fromStand: Stand | null, site: Site, t0: number, why: string, load: Load, stay = 0.3): Leg | null => {
  const k = (p.id * 7 + made++) % 40;
  const a = NODES[from.node].p;
  const b = NODES[site.node].p;
  const est = (far(a, b) * 1.6 + 8) / p.speed + 0.05;
  // a seat at the long table and a stall of one's own are kept for one; elsewhere one stands where there is room
  const own = site.id === "long-table" ? seatOf(p, t0) : site.id === "moonmarket" && /stall/.test(why) && stallOf(p) !== undefined ? KEEPER_AT + stallOf(p)! : null;
  const stand = !site.outdoor || !site.stand ? null : own !== null ? site.stand(own) : freeStand(site, p.id, t0 + est * 0.5, t0 + est * 1.5 + stay + 3);
  const head = fromStand && from.outdoor ? toStand(from, fromStand, true) : null;
  const tail = stand ? toStand(site, stand, false) : null;
  // Those indoors, and those at a stand, set out only once the Kindling's light has reached them.
  const y0 = fromStand?.p[1] ?? NODES[from.node].p[1];
  if (t0 % 24 >= K0 && t0 % 24 < lightAt(y0)) t0 = Math.floor(t0 / 24) * 24 + lightAt(y0) + 0.02;
  const tries: Regime[] = openThrough(1, t0, t0 + est * 2) ? [1, 0] : openThrough(2, t0, t0 + est * 2) ? [2, 0] : [0];
  for (const r of tries) {
    const path = pathBetween(from, site, r);
    if (!path) continue;
    const leg: Leg = { t0, t1: 0, until: 0, from, site, why, load, speed: p.speed, head, path, tail, long: 0, stand, pause: null, k };
    leg.long = (head ? pieceLong(head) : 0) + path.long + (tail ? pieceLong(tail) : 0);
    let t1 = t0 + leg.long / p.speed;
    // caught on the way by the Kindling: stand and hum until the light comes down
    const day = Math.floor(t0 / 24) * 24;
    for (const k0 of [day + K0, day + 24 + K0])
      if (t0 < k0 && t1 > k0) {
        const y = posOf(leg, (k0 - t0) * p.speed, p.side, { ...spot }).p[1];
        const end = k0 + KL * wakesAt(y);
        if (end > k0) {
          leg.pause = [k0, end];
          t1 += end - k0;
        }
      }
    leg.t1 = t1;
    if (r !== 0 && !openThrough(r, t0, t1)) continue;
    if (stand && own === null) {
      const list = held.get(site.id);
      if (list) list.push({ p: stand.p, leg });
      else held.set(site.id, [{ p: stand.p, leg }]);
    }
    return leg;
  }
  return null;
};

// ── a day ────────────────────────────────────────────────────────────
interface Want {
  site: Site | undefined;
  at: number;
  why?: string;
  load?: Load;
  /** at least this long there */
  stay?: number;
  /** may be after the day-shift's evening */
  late?: boolean;
  /** back and forth on an errand until this hour, starting at `site` */
  round?: Round;
  until?: number;
}
const pickNear = (list: readonly Site[], from: V3, r: number, at?: number) => nearestSite(at === undefined ? list : list.filter((s) => openSite(s, at)), from, Math.floor(r * 3));
/** Whether a place keeps its hours at a time: the Moonmarket is folded by day, the Drumcap empty at night. */
export const openSite = (s: Site, t: number) => {
  if (!s.hours) return true;
  const [a, b] = s.hours;
  const h = ((t % 24) + 24) % 24;
  return (h >= a && h < b) || (h + 24 >= a && h + 24 < b);
};
const workOf = (p: Person, at: V3) => {
  const list = SITES.filter((s) => s.craft === p.craft);
  const ok = list.filter((s) => !s.hours || (p.shift === "day" ? s.hours[0] < 9 && s.hours[1] > 15 : s.hours[1] > 26));
  return pickNear(ok.length ? ok : sitesWith("work", { outdoor: false }), at, dice(p.seed + 0.17));
};
/** The play places of Tumble that lie open. */
const OPEN_PLAY = SITES.filter((s) => s.outdoor && s.act === "play" && /^tumble-/.test(s.id));
const WHY: Partial<Record<Act | "work", string>> = {
  train: "to bind a young vine across a gap",
  skim: "to skim petals from the glim channel",
  fish: "to fish over the Underglow",
  tend: "to rest a palm on the roots that drink",
  guide: "to keep a fork of the maze and point strangers onward",
  sell: "to open a stall at the Moonmarket",
  water: "to water the knee-high houses",
};
const workWhy = (p: Person, s: Site) => (s.outdoor ? (WHY[s.act] ?? `to work ${s.to}`) : `to work as a ${p.craft} ${s.to.replace(/^to /, "at ")}`);
export const wants = (p: Person): Want[] => {
  const r = (q: number) => dice(p.seed * 0.71 + q * 3.3);
  const at = NODES[homeNode(p)].p;
  // indoors at a kitchen or table, or outdoors at the tables on Supper
  const eat = sitesWith("eat");
  const out: Want[] = [];
  if (p.lost) {
    // A stranger wanders from one place to the next all day, or all night, and is collected in the end.
    const t0 = p.shift === "day" ? 7.5 + r(1) * 2 : 20.4 + r(1) * 1.5;
    for (let i = 0; i < 7; i++) {
      const open = SITES.filter((x) => openSite(x, t0 + i * 1.3));
      const s = open[Math.floor(r(10 + i) * open.length)];
      out.push({ site: s, at: t0 + i * 1.3, why: `being lost, ${s.to.replace(/^to /, "somewhere near ")}`, load: "wick", stay: 0.2 });
    }
    return out;
  }
  if (p.age === "child") {
    const learn = pickNear(sitesWith("learn"), at, r(1), 8);
    // of those who live by the swings and the Spill, some go on to the basins, the nets and the rope maze
    const near = pickNear(sitesWith("play"), at, r(2), 14);
    const go = near?.id === "spill" ? 0.18 : near?.id.startsWith("bough-tumble") ? 0.55 : 0;
    const play = r(12) < go ? OPEN_PLAY[Math.floor(r(13) * OPEN_PLAY.length)] : near;
    // some learn first and play after, some the other way round, and the smallest have no lessons yet: the pools and
    // swings are never empty
    const early = r(9) < 0.4;
    if (r(9) > 0.8) {
      out.push({ site: play, at: 7.8 + r(3) * 0.8, why: `to play ${play?.to.replace(/^to /, "at ")} the whole day, being too small for lessons, with a bun for noon`, load: "pod", stay: 8 });
      return out;
    }
    const lesson = (at: number, stay: number) => out.push({ site: learn, at, why: `to learn the maze ${learn?.to.replace(/^to /, "at ")}`, load: "scroll", stay });
    const game = (at: number) => out.push({ site: play, at, why: `to play ${play?.to.replace(/^to /, "at ")}, with a seedpod that wants to float away`, load: "pod", stay: 2 });
    if (early) game(7.4 + r(3) * 0.8);
    else lesson(7.4 + r(3) * 0.8, 3);
    out.push({ site: pickNear(eat, at, r(4)), at: 11.8 + r(5) * 0.6, why: "to eat with everyone, bringing the bowl from home", load: "bowl", stay: 0.6 });
    if (early) lesson(13.4 + r(6), 2.4);
    else game(13.4 + r(6));
    return out;
  }
  if (p.age === "old") {
    const first = pickNear([...sitesWith("still"), ...sitesWith("bath"), SITE.spill, SITE.drumcap].filter(Boolean), at, r(1), 9.5);
    out.push({ site: first, at: 8.6 + r(2) * 1.4, why: first?.id === "spill" ? "to go down the slides with dignity" : first?.id === "drumcap" ? "to watch the skirl and shout advice" : `to sit ${first?.to.replace(/^to /, "at ")}`, load: "basket", stay: 1.5 });
    out.push({ site: pickNear(eat, at, r(3)), at: 12 + r(4) * 0.6, why: "to eat with everyone, bringing a dish to share", load: "bowl", stay: 0.8 });
    // on the Spill there is always at least one of them, who goes again
    if (first?.id === "spill" && r(10) < 0.5) out.push({ site: first, at: 13.6 + r(6) * 0.6, why: "to go down the slides again, with dignity", load: "none", stay: 3.6 });
    else out.push({ site: friendSite(p, r(5)), at: 14.6 + r(6), why: "to tie a knot in a friend's cord, with a gift of seeds", load: "basket", stay: 0.6 });
    if (r(7) < 0.5) out.push({ site: pickNear(sitesWith("watch", { outdoor: true }), at, r(8)), at: 17.5 + r(9) * 0.4, why: "to hum at the Kindling, an orchid for the pour", load: "flower", stay: 2.6 });
    return out;
  }
  const work = workOf(p, at);
  const load = TOOL[p.craft] ?? "none";
  if (p.craft === "messenger" && !roundFor(p, at, homeNode(p), true)) {
    const t0 = p.shift === "day" ? 7 + r(1) : 20.3 + r(1);
    for (let i = 0; i < 6; i++) {
      const open = SITES.filter((x) => openSite(x, t0 + i * 1.2));
      const s = open[Math.floor(r(20 + i) * open.length)];
      out.push({ site: s, at: t0 + i * 1.2, why: `to carry a sealed leaf ${s.to.replace(/^to /, "to ")}`, load: "scroll", stay: 0.1 });
    }
    return out;
  }
  if (p.shift === "day") {
    const round = roundFor(p, at, homeNode(p));
    out.push(round ? { site: round.a, at: 6.5 + r(1) * 2.2, round, until: 11.6 } : { site: work, at: 6.5 + r(1) * 2.2, why: work && workWhy(p, work), load, stay: 3 });
    // at noon those working near Supper eat at its long table, the others at the nearest kitchen
    const longTable = SITE["long-table"];
    const nearTable = longTable && Math.hypot(NODES[longTable.node].p[0] - NODES[work?.node ?? 0].p[0], NODES[longTable.node].p[2] - NODES[work?.node ?? 0].p[2]) < 160 && r(21) < 0.2;
    const e = nearTable ? longTable : pickNear(eat, NODES[work?.node ?? 0].p, r(2));
    out.push({ site: e, at: (nearTable ? 10.5 : 11.7) + r(3) * 0.6, why: `to eat with everyone ${e?.to.replace(/^to /, "at ")}, bringing a dish to share`, load: "bowl", stay: nearTable ? 1.4 : 0.7 });
    if (r(4) < 0.18) {
      // soup for someone who could not come
      const h = Math.floor(r(5) * HOMES.length);
      out.push({ site: homeSite(h), at: 12.6, why: `to carry soup across the bridges to ${HOMES[h].name}`, load: "bowl", stay: 0.2 });
    }
    out.push(round ? { site: round.a, at: 13.2 + r(6) * 0.5, round, until: 16.2 } : { site: work, at: 13.2 + r(6) * 0.5, why: work && workWhy(p, work), load, stay: 2 });
    const after = r(7);
    const p2 = NODES[work?.node ?? 0].p;
    const errand =
      after < 0.22
        ? { site: friendSite(p, r(8)), why: "to tie a knot in a friend's cord, for a favor, with something owed", load: "bundle" as Load, stay: 0.5 }
        : after < 0.4
          ? { site: pickNear(sitesWith("bath"), p2, r(9), 16.5), why: "to soak in a bath after work, a towel of moss under the arm", load: "bundle" as Load, stay: 0.8 }
          : after < 0.55
            ? { site: pickNear(sitesWith("market"), p2, r(10), 16.5), why: "to trade a favor for something", load: "basket" as Load, stay: 0.4 }
            : after < 0.6
              ? { site: pickNear(SITES.filter((x) => x.act === "dance"), p2, r(18), 16.5), why: "to dance on the drumskin floor of Song, a gourd of juice in hand", load: "bowl" as Load, stay: 1 }
              : after < 0.7
              ? ((s: Site | undefined) => ({ site: s, why: s?.id === "drumcap" ? "to play skirl on the Drumcap" : `to play ${s?.to.replace(/^to /, "at ") ?? ""}`, stay: 1 }))(pickNear([SITE.drumcap, ...sitesWith("play", { outdoor: true })].filter(Boolean), p2, r(11), 16.5))
              : null;
    if (errand) out.push({ ...errand, at: 16 + r(12) * 1.2 });
    if (r(13) < 0.4) out.push({ site: pickNear(sitesWith("watch", { outdoor: true }), p2, r(14)), at: 17.6 + r(15) * 0.5, why: "to hum at the Kindling with the district, an orchid for the pour", load: "flower", stay: 2.4 });
    // supper at the long table of Supper, for those who live near enough to walk there and back
    const table = SITE["long-table"];
    if (table && Math.hypot(NODES[table.node].p[0] - at[0], NODES[table.node].p[2] - at[2]) < 220 && r(19) < 0.4)
      out.push({ site: table, at: 16.2 + r(20) * 0.6, why: "to eat supper at the long table of Supper, with the neighbors, and stay on talking under the lamps", load: "bowl", stay: 2.8, late: true });
    // a quarter go on to the Moonmarket once it has opened, and walk home late
    if (SITE.moonmarket && r(16) < 0.6 && Math.hypot(NODES[SITE.moonmarket.node].p[0] - at[0], NODES[SITE.moonmarket.node].p[2] - at[2]) < 420) out.push({ site: SITE.moonmarket, at: 20.3 + r(17) * 1.6, why: "to trade a favor at the Moonmarket and eat under the lamp-seeds", load: "basket", stay: 1.6, late: true });
    return out;
  }
  // the night shift: up for the Kindling, then at work until nearly dawn
  const keeps = stallOf(p);
  const stall = keeps !== undefined;
  if (r(1) < 0.3 && !stall) out.push({ site: pickNear(sitesWith("watch", { outdoor: true }), at, r(2)), at: 17.7 + r(3) * 0.4, why: "to hum at the Kindling before work, an orchid for the pour", load: "flower", stay: 2.4 });
  // traders and half the cooks keep the Moonmarket's stalls: out early, so that it opens with them
  // a stall of one's own at the Moonmarket: out before the Kindling, so that it opens with its keeper, kept until it folds
  if (stall && SITE.moonmarket) out.push({ site: SITE.moonmarket, at: 14.6 + r(4) * 0.6, why: `to keep a stall at the Moonmarket: ${SELLS[STALLS[keeps].kind]}`, load: "basket", stay: 11.4 });
  const round = stall ? null : roundFor(p, at, homeNode(p));
  if (round) out.push({ site: round.a, at: 20.1 + r(4) * 0.6, round, until: 23.3 });
  else if (!stall) out.push({ site: work, at: 20.1 + r(4) * 1.1, why: work && workWhy(p, work), load, stay: 2.5 });
  // eat at the market if it is near enough to walk in a short while
  const near = SITE.moonmarket && Math.hypot(NODES[SITE.moonmarket.node].p[0] - at[0], NODES[SITE.moonmarket.node].p[2] - at[2]) < 220;
  const meal = stall ? null : near && r(5) < 0.7 ? SITE.moonmarket : pickNear(eat, NODES[work?.node ?? 0].p, r(6));
  if (!meal) return out;
  out.push({ site: meal, at: (meal === SITE.moonmarket ? 21.6 : 23.4) + r(7) * (meal === SITE.moonmarket ? 2 : 1), why: meal === SITE.moonmarket ? "to eat at the Moonmarket while it glows, with a bowl of one's own" : "to eat a late bowl, the bowl brought from home", load: "bowl", stay: 0.6 });
  out.push(round ? { site: round.a, at: 24.6 + r(8) * 0.4, round, until: 27 } : { site: work, at: 24.6 + r(8) * 0.4, why: work && workWhy(p, work), load, stay: 1.5 });
  return out;
};
const friendSite = (p: Person, r: number) => {
  if (p.card) return homeSite(PEOPLE[p.card.friends[r < 0.5 ? 0 : 1]].home);
  // a neighbour three to forty homes off
  const h = (p.home + 3 + Math.floor(r * 37)) % HOMES.length;
  return homeSite(h);
};

const plans = new Map<number, Leg[]>();
export const planOf = (p: Person): Leg[] => {
  const had = plans.get(p.id);
  if (had) return had;
  const legs: Leg[] = [];
  let at = startSite(p);
  let stand: Stand | null = null;
  let free = 0;
  const go = (site: Site | undefined, t: number, why: string, load: Load, stay: number, home = false, late = false) => {
    if (!site || site === at) return;
    // an errand that would start far too late is left for another day; the day-shift is home by evening
    if (!home && (free > t + 1.2 || (p.shift === "day" && !p.lost && !late && Math.max(t, free) > 19.6))) return;
    const leg = walk(p, at, stand, site, Math.max(t, free), why, load, stay);
    if (!leg) return;
    legs.push(leg);
    lastLeg = leg;
    at = site;
    stand = leg.stand;
    free = leg.t1 + stay;
    // A watcher stays until the light has reached it.
    if (/Kindling/.test(why)) free = Math.max(free, lightAt(stand?.p[1] ?? NODES[site.node].p[1]) + 0.1);
  };
  let lastLeg: Leg | null = null;
  for (const w of wants(p)) {
    const r = w.round;
    if (!r) {
      go(w.site, w.at, w.why ?? `going ${w.site?.to ?? "somewhere"}`, w.load ?? "none", w.stay ?? 0.3, false, w.late);
      continue;
    }
    // to the start of the round, then back and forth, handing things over at both doors
    const [a, b] = [doorOf(r.a), doorOf(r.b)];
    go(a, Math.max(w.at, free), `On the way to ${r.a.name} to start the day's errand: ${sayOut(r).replace(/^./, (c) => c.toLowerCase())}`, r.kind.home === "none" ? (TOOL[p.craft] ?? "basket") : r.kind.home, 0.1);
    if (at !== a) continue;
    for (let k = 0; k < 24 && free < w.until!; k++) {
      lastLeg = null;
      go(b, free, sayOut(r), r.kind.out, 0.08);
      if (lastLeg) Object.assign(lastLeg as Leg, { kind: r.kind.id, way: "out" });
      else break;
      if (free >= w.until! + 0.6) break;
      lastLeg = null;
      go(a, free, sayBack(r), r.kind.home, 0.08);
      if (lastLeg) Object.assign(lastLeg as Leg, { kind: r.kind.id, way: "back" });
      else break;
    }
  }
  // and home again
  const home = startSite(p);
  const last = legs.length ? legs[legs.length - 1].site.name : "";
  const rest = p.shift === "night" ? "to sleep through the day" : p.age === "child" ? "for supper and bed" : "for supper";
  const tool = TOOL[p.craft] ?? "none";
  go(home, free, p.lost ? `collected, and taken back to ${home.name}` : `home to ${home.name} from ${last}, ${rest}`, p.lost ? "wick" : tool === "none" ? "basket" : tool, 0, true);
  for (let i = 0; i < legs.length; i++) legs[i].until = i + 1 < legs.length ? legs[i + 1].t0 : legs[i].site === home ? legs[i].t1 : legs[i].t1 + 2;
  plans.set(p.id, legs);
  return legs;
};
export const planned = (id: number) => plans.has(id);
export const forgetPlans = () => plans.clear();

// ── where somebody is ────────────────────────────────────────────────
export interface Now {
  p: V3;
  /** the turn it faces */
  face: number;
  act: Act;
  load: Load;
  /** how far it has walked on this leg: feet move by it, so they never slide */
  walked: number;
  moving: boolean;
  leg: Leg;
  /** on a seat: how far the floor lies under the sit point */
  drop?: number;
  /** the way under it, or the cap; on a stool beside the way, `seat` */
  on: { way: number; seat?: boolean } | { cap: string };
}
const legAt = (legs: Leg[], h: number) => {
  for (let i = legs.length - 1; i >= 0; i--) if (legs[i].t0 <= h) return h < legs[i].until ? legs[i] : null;
  return null;
};
const scratch: Spot = { p: [0, 0, 0], dx: 0, dz: 1, way: -1, half: 1 };
/** Where a person is at an hour, and doing what; null while it is indoors. */
export const whereAt = (p: Person, hour: number, out?: Now): Now | null => {
  const legs = planOf(p);
  const h = ((hour % 24) + 24) % 24;
  const late = legAt(legs, h + 24);
  const leg = late ?? legAt(legs, h);
  if (!leg) return null;
  const t = late ? h + 24 : h;
  const o = out ?? ({} as Now);
  o.leg = leg;
  o.load = leg.load;
  if (t < leg.t1) {
    // on the way
    let walking = t - leg.t0;
    let act: Act = p.lost ? "lost" : "walk";
    if (leg.pause && t > leg.pause[0]) {
      if (t < leg.pause[1]) {
        walking = leg.pause[0] - leg.t0;
        act = "hum";
      } else walking -= leg.pause[1] - leg.pause[0];
    }
    const d = Math.min(leg.long, walking * leg.speed);
    posOf(leg, d, p.side, scratch);
    o.p = scratch.p;
    o.face = Math.atan2(scratch.dx, scratch.dz);
    o.act = act;
    o.walked = d;
    o.moving = act !== "hum";
    o.on = scratch.way >= 0 ? { way: scratch.way } : { cap: capOn };
    return o;
  }
  if (!leg.site.outdoor || !leg.stand) return null;
  // at its task, or humming while the light comes down
  const st = leg.stand;
  o.p = st.p;
  o.face = st.face;
  const tt = t % 24;
  const market = leg.site.tags.includes("market");
  // at the Kindling those standing hum; those at the long table hum where they sit
  o.act = tt >= K0 && tt < lightAt(st.p[1]) && leg.site.act !== "dine" ? "hum" : market && (p.craft === "trader" || /stall/.test(leg.why)) ? "sell" : leg.site.act === "eat" && p.craft === "cook" && leg.load !== "bowl" ? "sell" : leg.site.act === "dance" && p.craft === "player" ? "sing" : (st.act ?? leg.site.act);
  o.walked = leg.long;
  o.moving = false;
  o.on = "way" in st.on ? { way: st.on.way, ...(st.on.seat ? { seat: true } : {}) } : { cap: st.on.cap, ...(st.on.seat ? { seat: true } : {}) };
  o.drop = st.drop;
  return o;
};
export { NAMED };

/**
 * Where a person is indoors at an hour, for the rooms: the id of the home (`home-N`) or place (a SPOTS id), or null
 * while it is outdoors. Before its first leg and after its last it is at home.
 */
export const indoorsAt = (p: Person, hour: number): string | null => {
  const legs = planOf(p);
  const h = ((hour % 24) + 24) % 24;
  if (whereAt(p, h)) return null;
  const home = p.home >= 0 ? `home-${p.home}` : guestOf(p);
  const leg = legAt(legs, h + 24) ?? legAt(legs, h);
  if (!leg) return home;
  return leg.site.id.startsWith("home-") || SITE[leg.site.id] ? leg.site.id : home;
};

/**
 * Until when what `whereAt` says of a person stays the same, from an hour: the end of a stand, of a hum, of a stay
 * indoors. While walking it changes all the time: then the hour itself. On the same clock as the hour (may pass 24).
 */
export const quietUntil = (p: Person, hour: number): number => {
  const legs = planOf(p);
  const h = ((hour % 24) + 24) % 24;
  const late = legAt(legs, h + 24);
  const leg = late ?? legAt(legs, h);
  const shift = late ? 24 : 0;
  const t = h + shift;
  if (!leg) {
    // indoors until the next leg starts, today or tomorrow
    const next = legs.find((l) => l.t0 > t);
    return (next ? next.t0 : (legs[0]?.t0 ?? 24) + 24) - shift - (h - hour % 24 === 0 ? 0 : 0) + (hour - h);
  }
  const base = hour - h - shift;
  if (t < leg.t1) {
    if (leg.pause && t >= leg.pause[0] && t < leg.pause[1]) return leg.pause[1] + base;
    return hour;
  }
  if (!leg.site.outdoor || !leg.stand) return leg.until + base;
  const day = Math.floor(t / 24) * 24;
  const k0 = day + K0;
  const lit = day + lightAt(leg.stand.p[1]);
  let until = leg.until;
  if (t < k0) until = Math.min(until, k0);
  else if (t < lit) until = Math.min(until, lit);
  return until + base;
};
