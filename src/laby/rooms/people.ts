/**
 * Who is where inside a building at an hour. Pure: the same building and hour give the same people at the same spots.
 * In a home they are those the city's books have there now, each on the floor and at what the books say (`Booked`): the
 * panel's list and the picture are one. Until the books are known, and in a place, which has none: every floor in use gets
 * somebody first; then each goes where their craft and the hour send them. Sleepers lie in beds and hammocks, or on a mat
 * on the floor where there is no bed (a Cap family sleeps in its hall).
 */
import { dice, TAU } from "../base";
import { atHome, householdOf, stateAt, type Folk } from "./folk";
import { at, depthIn, floorAt, hallWant, standable, wallAt, type Act, type Inside, type Post, type Room } from "./plan";
import type { Kindred } from "../plan";

export interface Placed {
  folk: Folk;
  room: number;
  x: number;
  z: number;
  /** height of the floor or of what they sit or lie on */
  y: number;
  turn: number;
  act: Act;
  asleep: boolean;
  /** lying on the floor on a mat of their own */
  mat: boolean;
  /** the thing they use */
  at?: string;
  on?: boolean;
}
/** One of a home, as the city's books have them at this hour. */
export interface Booked {
  /** theirs at every hour */
  id: string;
  name: string;
  age: "grown" | "elder" | "child" | "kin";
  /** "eating together", "asleep behind drawn petals" */
  does: string;
  floor: number;
  out: boolean;
  craft?: string;
}
const AGES = { grown: "adult", elder: "old", child: "child" } as const;
const SIZES: Record<Kindred, number> = { bole: 1.04, cap: 0.94, reed: 1.1, skein: 0.82 };
/** What the books say that somebody does, as things one can do in a room, the likeliest first. */
const DOING: [RegExp, Act[]][] = [
  [/^cooking/, ["stir", "chop", "pour"]],
  [/^eating/, ["eat"]],
  [/^talking/, ["talk", "sit"]],
  [/^mending/, ["mend", "carve", "weave"]],
  [/^counting|^keeping/, ["sort", "tend"]],
  [/^sunning/, ["sort", "tend", "look"]],
  [/^watching/, ["look", "fish"]],
  [/^minding/, ["rock", "tend", "talk"]],
  [/^reading/, ["read", "teach"]],
  [/bath/, ["bathe"]],
  [/^playing/, ["play"]],
];
/** The number a name comes to: how they look goes by it, the same at every hour. */
const lookOf = (id: string) => dice([...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 99991, 7));
const bodyOf = (b: Booked, kindred: Kindred): Folk => {
  const seed = lookOf(`${b.id} ${b.name}`);
  const age = b.age === "kin" ? (seed < 0.3 ? "old" : "adult") : AGES[b.age];
  return {
    ...{ id: b.id, name: b.name, kindred, age, craft: b.craft ?? (b.age === "child" ? "child" : "keeper of the house"), seed },
    ...{ shift: b.age === "kin" ? "kin" : "stay", size: SIZES[kindred] * (age === "child" ? 0.62 : age === "old" ? 0.95 : 1), floor: b.floor },
  };
};

const LIKES: Record<string, Act[]> = {
  cook: ["stir", "chop", "pour"], brewer: ["stir", "pour"], healer: ["tend", "sort"], weaver: ["weave"], "silk-spinner": ["weave"],
  carver: ["carve"], grower: ["tend"], teacher: ["teach", "read"], "net-mender": ["mend"], "boat-mender": ["mend"], keeper: ["sort", "tend", "talk"],
  child: ["play", "read", "eat"], apprentice: ["carve", "weave", "mend", "stir", "sort"], lodger: ["talk", "eat", "read"],
};
const likes = (f: Folk): Act[] => {
  for (const [k, v] of Object.entries(LIKES)) if (f.craft.includes(k)) return v;
  return ["talk", "eat", "sit", "look"];
};
const SLEEPY: Record<string, number> = { sleep: 3, loft: 3, nursery: 2, hall: 1.5, deck: 1, study: 0.8 };
const SEAT_Y: Partial<Record<Act, number>> = { sit: 0.22, eat: 0.22, talk: 0.22, lie: 0.3, bathe: 0.05, read: 0.22 };

/** Visitors of a place at an hour: how many, by what it is and when it is busy. */
const crowd = (inside: Inside, hour: number) => {
  const h = ((hour % 24) + 24) % 24;
  const use = inside.rooms[0]?.use;
  const meal = Math.exp(-(((h - 8) / 1.5) ** 2)) + Math.exp(-(((h - 13) / 1.6) ** 2)) + Math.exp(-(((h - 20) / 2) ** 2));
  const night = h > 19 || h < 2 ? 1 : 0;
  const day = h > 7.5 && h < 18.5 ? 1 : 0;
  if (inside.id === "moonmarket") return night ? 1.4 : 0;
  if (use === "kitchen" || use === "table") return 0.2 + meal;
  if (use === "stage" || use === "seats") return 0.2 + night * 1.2;
  if (use === "still") return 0.3;
  return 0.25 + day * 0.6;
};

const orders = new WeakMap<Room, Post[]>();
const seatOrder = (r: Room) => {
  let o = orders.get(r);
  if (!o) orders.set(r, (o = r.posts.map((p, k) => ({ p, k: dice(k * 7.31 + r.i + r.y) })).sort((a, b) => a.k - b.k).map((x) => x.p)));
  return o;
};
export const placeAt = (inside: Inside, hour: number, books?: readonly Booked[] | null): Placed[] => {
  // every floor, the closed ones too: their two growers are asking them to open again
  const rooms = inside.rooms;
  if (!rooms.length) return [];
  const place = !inside.kindred;
  // who is here: the household that is in, or a place's keepers on shift and its visitors
  let here: { f: Folk; asleep: boolean; does?: Act[] }[];
  const known = !place && books ? books.filter((b) => !b.out) : null;
  if (known) here = known.map((b) => ({ f: bodyOf(b, inside.kindred!), asleep: /^asleep/.test(b.does), does: DOING.find(([re]) => re.test(b.does))?.[1] }));
  else if (!place) here = inside.folk.filter((f) => atHome(f, hour)).map((f) => ({ f, asleep: stateAt(f, hour) === "asleep" }));
  else {
    const on = inside.folk.filter((f) => (f.shift === "kin" ? true : f.shift === "stay" ? stateAt(f, hour) === "in" : stateAt(f, hour) === "out"));
    const keep = on.length >= rooms.length ? on : [...on, ...inside.folk.filter((f) => !on.includes(f))].slice(0, Math.max(rooms.length, on.length));
    here = keep.map((f) => ({ f, asleep: false }));
    const area = rooms.reduce((s, r) => s + Math.min(...r.R) ** 2 * Math.PI, 0);
    const many = Math.round(Math.min(area / 3, 150) * crowd(inside, hour) * 0.6);
    const kins: Kindred[] = ["bole", "cap", "reed", "skein"];
    for (let k = 0; k < many; k++) {
      // visitor k is the same person whenever it is here: who it is comes from its number, never from the hour
      const kin = kins[Math.floor(dice(k * 3.7 + inside.rooms.length) * 4)];
      const f = householdOf(`${inside.id}~v${k}`, kin, k * 13 + 5, 1)[dice(k + 0.5) < 0.18 ? 0 : 2];
      here.push({ f: { ...f, id: `${inside.id}/v${k}`, craft: "visitor" }, asleep: false });
    }
  }
  // one for each room first: the room with the fewest who would go there chooses first
  const score = (p: { f: Folk; asleep: boolean }, r: Room) => {
    if (p.asleep) return (SLEEPY[r.use] ?? 0.3) + (r.posts.some((q) => q.act === "lie") ? 2 : 0);
    const want = likes(p.f);
    const has = r.posts.filter((q) => want.includes(q.act)).length;
    return 1 + has * 0.8 + (p.f.age === "child" && r.use === "nursery" ? 2 : 0) + (r.kind === "terrace" && p.f.age === "old" ? 0.6 : 0);
  };
  const where = new Map<{ f: Folk; asleep: boolean; does?: Act[] }, Room>();
  if (known) here.forEach((p) => where.set(p, rooms.find((r) => r.i === p.f.floor) ?? rooms[0]));
  // Kin first, on their own floor, one round after the other. At night they sleep there if it has beds; on a floor
  // without beds they go on working.
  const hasBed = (r: Room) => r.posts.some((q) => q.act === "lie");
  for (const p of known ? [] : here) {
    if (p.f.shift !== "kin" || p.f.floor === undefined) continue;
    const r = rooms.find((x) => x.i === p.f.floor);
    if (!r) continue;
    where.set(p, r);
    if (p.asleep && !hasBed(r)) p.asleep = false;
  }
  const left = here.filter((p) => !where.has(p));
  const order = [...rooms].sort((a, b) => a.posts.length - b.posts.length);
  for (const r of order) {
    if (!left.length) break;
    // somebody awake if the room has no place to lie, else anyone
    let best = -1;
    let bs = -Infinity;
    left.forEach((p, k) => {
      const s = score(p, r) - (p.asleep && !r.posts.some((q) => q.act === "lie") ? 1.5 : 0);
      if (s > bs) [best, bs] = [k, s];
    });
    where.set(left[best], r);
    left.splice(best, 1);
  }
  for (const p of left) {
    let best = rooms[0];
    let bs = -Infinity;
    for (const r of rooms) {
      // spread a little: a room already full counts less
      const n = [...where.values()].filter((x) => x === r).length;
      const s = score(p, r) - n * 0.7 + dice(p.f.seed * 9 + r.i) * 0.4;
      if (s > bs) [best, bs] = [r, s];
    }
    where.set(p, best);
  }
  // In the evening a home's people come together in its hall: supper, music, mending, the children at play. Whoever
  // is awake and is not the kin of another floor goes there, leaving two on every floor; when the household is too
  // small to fill the hall, neighbours from the street come by for the evening.
  const h24 = ((hour % 24) + 24) % 24;
  const hall = !place && h24 >= 18.5 && h24 <= 22 ? rooms.find((r) => r.use === "hall" && !r.closed) : undefined;
  if (hall) {
    const count = (r: Room) => [...where.values()].filter((x) => x === r).length;
    for (const p of known ? [] : here) {
      const from = where.get(p);
      if (p.asleep || p.f.shift === "kin" || !from || from === hall || count(from) <= 2 || count(hall) >= Math.min(8, hallWant(hall) + 1)) continue;
      where.set(p, hall);
    }
    const kins: Kindred[] = ["bole", "cap", "reed", "skein"];
    for (let k = 0; count(hall) < hallWant(hall); k++) {
      const kin = dice(k * 5.3 + inside.wealth) < 0.75 ? inside.kindred! : kins[Math.floor(dice(k * 2.9 + 1) * 4)];
      const fam = householdOf(`${inside.id}~g${k}`, kin, k * 17 + 3, 1);
      const f = fam.find((x) => x.age === "adult") ?? fam[0];
      const g = { f: { ...f, id: `${inside.id}/g${k}`, craft: k % 3 === 2 ? "lodger" : "guest", shift: "day" as Folk["shift"] }, asleep: false };
      here.push(g);
      where.set(g, hall);
    }
  }
  // then a spot in the room
  const out: Placed[] = [];
  const used = new Set<Post>();
  for (const r of rooms) {
    const mine = here.filter((p) => where.get(p) === r);
    // kin first, then sleepers and children: they have fewer places that suit them
    mine.sort((a, b) => Number(b.f.shift === "kin") - Number(a.f.shift === "kin") || Number(b.asleep) - Number(a.asleep) || Number(b.f.age === "child") - Number(a.f.age === "child"));
    const taken = (x: number, z: number, d = 0.4) => out.some((o) => o.room === r.i && Math.hypot(o.x - x, o.z - z) < d);
    for (const p of mine) {
      // a hall's seats are taken here and there, not row after row from one end
      const pool = place ? seatOrder(r) : r.posts;
      const free = pool.filter((q) => !used.has(q) && !taken(q.x, q.z, q.act === "talk" ? 0.42 : 0.36) && (q.who !== "child" || p.f.age === "child") && (q.who !== "keeper" || p.f.age !== "child"));
      let q: Post | undefined;
      if (p.asleep) q = free.find((x) => x.act === "lie");
      else if (p.f.shift === "kin") {
        // the kin of a floor do something with a thing that is there, what the books say if they can
        q = free.find((x) => !!x.at && p.does?.includes(x.act)) ?? free.find((x) => !!x.at && x.act !== "lie" && x.act !== "bathe");
        // with nothing else at hand, kin tidy what the children left: their toys
        const tidy = q ? undefined : pool.find((x) => !!x.at && x.who === "child" && !used.has(x) && !taken(x.x, x.z, 0.36));
        if (tidy) {
          used.add(tidy);
          q = { ...tidy, act: "sort", who: undefined };
        }
        q ??= free.find((x) => x.act !== "lie");
      } else if (r === hall && p.f.age !== "child" && out.filter((o) => o.room === r.i && o.act === "eat").length < 4 && free.some((x) => x.act === "eat")) {
        // the evening's supper: the first grown-ups to come sit down at the table
        q = free.find((x) => x.act === "eat");
      } else {
        const want = p.does ?? likes(p.f);
        q = free.find((x) => want.includes(x.act) && x.act !== "lie") ?? free.find((x) => x.act !== "lie" && x.act !== "bathe") ?? free.find((x) => x.act !== "lie");
      }
      if (q) {
        used.add(q);
        out.push({ folk: p.f, room: r.i, x: q.x, z: q.z, y: floorAt(r, q.x, q.z) + (q.on ? (SEAT_Y[q.act] ?? 0) : 0), turn: q.turn, act: p.asleep ? "lie" : q.act, asleep: p.asleep, mat: false, at: q.at, on: q.on });
        continue;
      }
      // no spot of a thing is left: a free piece of floor, lying on a mat or standing about
      const need = p.asleep ? 0.5 : 0.16;
      let done = false;
      for (let k = 0; k < 80 && !done; k++) {
        const t = dice(p.f.seed * 31 + k * 1.7) * TAU;
        const W = wallAt(r, t);
        const d = (r.core > 0 ? r.core + need : 0) + (W - (r.core > 0 ? r.core : 0) - need * 2) * dice(p.f.seed * 7 + k);
        const [x, z] = at(r, t, Math.max(0, d));
        if (depthIn(r, x, z) < need + 0.05 || !standable(r, x, z, undefined, need) || taken(x, z, need + 0.3)) continue;
        // one who lies down needs room for head and feet, not only the middle
        const lay = t + 1.7;
        if (p.asleep && [-1, 1].some((e) => depthIn(r, x + Math.sin(lay) * 0.45 * e, z + Math.cos(lay) * 0.45 * e) < 0.08)) continue;
        out.push({ folk: p.f, room: r.i, x, z, y: floorAt(r, x, z), turn: t + 1.7, act: p.asleep ? "lie" : p.f.age === "child" ? "play" : "stand", asleep: p.asleep, mat: p.asleep });
        done = true;
      }
      if (done) continue;
      // chance found nothing: the free square farthest from everything, standing (a sleeper sits up, awake)
      let best: { x: number; z: number; d: number } | null = null;
      const Rm = Math.max(...r.R);
      for (let i = -Rm; i <= Rm; i += 0.15)
        for (let j = -Rm; j <= Rm; j += 0.15) {
          const [x, z] = [r.mx + i, r.mz + j];
          if (!standable(r, x, z)) continue;
          const d = Math.min(depthIn(r, x, z), ...out.filter((o) => o.room === r.i).map((o) => Math.hypot(o.x - x, o.z - z) - 0.3));
          if (!best || d > best.d) best = { x, z, d };
        }
      if (best) out.push({ folk: p.f, room: r.i, x: best.x, z: best.z, y: floorAt(r, best.x, best.z), turn: dice(p.f.seed) * TAU, act: p.f.age === "child" ? "play" : "stand", asleep: false, mat: false });
    }
  }
  return out;
};
