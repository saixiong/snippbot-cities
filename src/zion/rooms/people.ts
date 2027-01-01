/**
 * Who is where in a home at an hour, and doing what: a pure function of the hour, so any moment can be drawn and
 * checked. Every floor has two or more people at every hour, each doing something with a thing that is there: the
 * floor's own two (four in a great place, `kinOf`), always in, then the household, then neighbours, customers and
 * apprentices. A room not in use still shows why (shutters closed, fog in the cellar, the drakes asleep in the loft),
 * and its own people do what one does there then: sleep where there are beds by night, else work on behind the
 * shutters, fish the fog from the cellar hatch, tend the drakes.
 */
import shared from "./shared-wares.json";
import { cos, dice, sin } from "../base";
import { great, type Floor, type HomeShape, type HomeSpec } from "./kinds";
import { CATALOG, cornersOf, overlap, type Act, type Item, type Plan, type Role, type Room } from "./layout";
import type { Household, Person } from "./names";
import { kinMany, kinOf, staffOf } from "./names";
import { depth, floorY } from "./shape";

/** When a room of a role is in use, as hours of the day [from, to) (to may pass midnight). */
const ACTIVE: Partial<Record<Role, [number, number][]>> = {
  works: [[0, 24]],
  hearth: [[0, 24]],
  sleep: [
    [20.5, 24],
    [0, 9.5],
  ],
  nursery: [[0, 24]],
  work: [[7, 19.5]],
  shop: [[7.5, 19.5]],
  store: [
    [7, 11.5],
    [13.5, 17.5],
  ],
  cellar: [
    [6, 10.5],
    [13, 17.5],
  ],
  loft: [[7, 18.5]],
  perch: [[0, 24]],
  sitting: [
    [9.5, 12.5],
    [16.5, 23.5],
  ],
  ballast: [[5, 23]],
  tavern: [
    [10, 24],
    [0, 2],
  ],
  market: [[6, 21]],
  healing: [[0, 24]],
  theatre: [[11, 23.5]],
  court: [[8, 18]],
  food: [[0, 24]],
  landing: [[5, 22]],
  play: [[7, 20]],
  rest: [[0, 24]],
  wayin: [[0, 24]],
  arena: [[8, 23]],
  tiers: [[8, 23]],
  boxes: [[12, 23]],
  bath: [[6, 23]],
  library: [[8, 21]],
  luggage: [[8, 19]],
  observatory: [[0, 24]],
  bellroom: [[0, 24]],
  nests: [[0, 24]],
  sulk: [[0, 24]],
  relics: [[7, 22]],
};
const during = (spans: [number, number][], h: number) => spans.some(([a, b]) => (a <= b ? h >= a && h < b : h >= a || h < b));
/** Why a room is empty at an hour, shown in it: what one sees instead of people. */
export type Why = "flooded" | "shuttered" | "covered" | "aired" | "barred" | "roosting" | "embers" | "dark";
/** The fog climbs to 50 by night (stone.ts MIDNIGHT): a cellar under it fills. */
const NIGHT_FOG = 50;

/** Is a room in use at an hour; and if not, why not? A night worker's work room is in use at night instead. */
export function inUse(room: Room, hour: number, hh: Household, floorWorldY: number): { use: boolean; why?: Why } {
  const night = hh.people.some((p) => p.shift === "night" && p.age !== "child");
  const role = room.role;
  const active = (r: Role) => {
    let spans = ACTIVE[r] ?? [[8, 20]];
    if (r === "work" && night) spans = [...spans, [21, 24], [0, 4]];
    if (r === "sleep" && (night || hh.people.some((p) => p.age === "elder"))) spans = [...spans, [13, 16]];
    return during(spans, hour);
  };
  // A floor of bays is in use when any of its bays is.
  if ((room.bays?.length ? room.bays.map((b) => b.role) : [role]).some(active)) return { use: true };
  const dark = hour < 6 || hour >= 20;
  const why: Why =
    role === "cellar" && dark && floorWorldY < NIGHT_FOG + 1
      ? "flooded"
      : role === "shop"
        ? "shuttered"
        : role === "work"
          ? "covered"
          : role === "sleep"
            ? "aired"
            : role === "loft"
              ? "roosting"
              : role === "sitting"
                ? "embers"
                : role === "store" || role === "cellar"
                  ? "barred"
                  : "dark";
  return { use: false, why };
}

export interface Placed {
  person: Person;
  floor: number;
  x: number;
  y: number;
  z: number;
  face: number;
  act: Act;
  /** the thing they use, if any: they may sit or lie on it */
  item?: string;
  /** sitting: how high the seat is over the floor (their feet are on the floor, at y) */
  seat: number;
  /** lived here, or came in */
  visitor: boolean;
}
export interface Scene {
  placed: Placed[];
  /** each room: in use, and why not */
  rooms: { floor: number; use: boolean; why?: Why }[];
}

/** What a person would rather be doing at an hour, if at home: sleep, work, mind the children, or eat and talk. */
const want = (p: Person, hour: number, trade: boolean, seed: number): Role | "out" => {
  const night = hour >= 21.5 || hour < 6;
  if (p.shift === "night") {
    if (night) return dice(seed) < 0.3 ? "work" : "out";
    if (hour >= 8.5 && hour < 15.5) return "sleep";
    return dice(seed + 1) < 0.5 ? "hearth" : "sitting";
  }
  if (night) return p.age === "child" ? "nursery" : "sleep";
  if (p.age === "child") return hour < 8 || hour > 18 ? "hearth" : dice(seed + 2) < 0.45 ? "out" : "nursery";
  const homeWork = trade || dice(seed + 3) < 0.4;
  if (hour >= 8.5 && hour < 18) return homeWork ? (trade && dice(seed + 4) < 0.6 ? "shop" : "work") : p.age === "elder" ? "sitting" : "out";
  return dice(seed + 5) < 0.6 ? "hearth" : "sitting";
};

// The two wares positions are exactly half a unit apart in the item frame.
// Rotation can round their separation either side of the clearance boundary.
// Preserve counters used by two people at any of 96 quarter-hours in fbffae7cc.
// For a conflict at a whole hour, the saved household register takes precedence.
// Keys are home id, then floor/wares/ordinal. New counters default to one person.
// This layout data contains no schedules and is independent of the export at runtime.
const sharedWares: Readonly<Record<string, readonly string[]>> = shared;
export function occupied(home: string, item: string, other: string | undefined, distance: number, lying: boolean) {
  if (!lying && item === other && item.includes("/wares/") && Math.abs(distance - 0.5) < 1e-12) return !sharedWares[home]?.includes(item);
  return distance < (lying ? 0.2 : 0.5);
}

/** Where in a room a person stands to do something: a use of a thing, or a free square. */
function spotIn(
  homeId: string,
  f: Floor,
  room: Room,
  taken: { x: number; z: number; item?: string }[],
  pref: Act[] | null,
  seed: number,
  thing = false,
): { x: number; z: number; face: number; act: Act; up: number; item?: string } | null {
  const uses: { x: number; z: number; face: number; act: Act; up: number; item: string }[] = [];
  for (const it of room.items) {
    const sp = CATALOG[it.name];
    for (const u of sp?.use ?? []) {
      const [c, s] = [cos(it.face), sin(it.face)];
      const x = it.x + u.at[0] * c + u.at[1] * s;
      const z = it.z - u.at[0] * s + u.at[1] * c;
      const up = u.up ?? 0;
      // A seat or a bed is sat or lain on; standing to use a thing needs a free square there.
      const face =
        up > 0 && (u.act === "lie" || u.act === "sit" || u.act === "drink" || u.act === "cheer")
          ? u.act === "lie"
            ? it.face + Math.PI / 2
            : Math.atan2(it.x - x, it.z - z)
          : Math.atan2(it.x - x, it.z - z);
      uses.push({ x, z, face, act: u.act, up: up ? it.y - floorY(f, x, z) + (it.name === "stool" ? it.h : up) : 0, item: it.key });
    }
  }
  // A stool is a seat: whoever sits at a table sits on the stool at that place.
  const stools = room.items.filter((p) => p.name === "stool");
  const order = uses
    .filter((u) => !pref || pref.includes(u.act))
    // What a room is for comes first (to bed in a bedroom at night), and among those the seed chooses.
    .sort((a, b) => (pref ? pref.indexOf(a.act) - pref.indexOf(b.act) : 0) || dice(seed + a.x * 3.1 + a.z) - dice(seed + b.x * 3.1 + b.z));
  for (const u of order) {
    // Never in the wall (a stool or a seat pushed close to it).
    if (depth(f.pts, u.x, u.z) < 0.12) continue;
    // Two may share a bed; otherwise people keep a little apart.
    if (taken.some((t) => occupied(homeId, u.item, t.item, Math.hypot(t.x - u.x, t.z - u.z), u.act === "lie"))) continue;
    if (u.up > 0) {
      // At a table one sits on a stool; with no stool at that place there is no seat.
      const at = room.items.find((q) => q.key === u.item);
      if ((u.act === "sit" || u.act === "drink") && at && /table/.test(at.name)) {
        // On the stool at that place; at a low table one may sit on the floor, at a high one there is no seat without one.
        const st = stools.find((q) => Math.hypot(q.x - u.x, q.z - u.z) < 0.12);
        if (st) return { ...u, up: st.h, item: st.key };
        if (at.name !== "low table" || stools.some((q) => Math.hypot(q.x - u.x, q.z - u.z) < 0.4)) continue;
        // On the floor by the low table: that spot must be free and away from the walls.
        const g = room.grid;
        const i = Math.floor((u.x - g.x0) / g.step);
        const j = Math.floor((u.z - g.z0) / g.step);
        if (!(i >= 0 && j >= 0 && i < g.n && j < g.m && g.free[i + j * g.n]) || depth(f.pts, u.x, u.z) < 0.18) continue;
      }
      return u;
    }
    const g = room.grid;
    const i = Math.floor((u.x - g.x0) / g.step);
    const j = Math.floor((u.z - g.z0) / g.step);
    // and nothing else stands there (a great hall's grid is coarse: ask the things themselves)
    const me: [number, number][] = [
      [u.x - 0.12, u.z - 0.12],
      [u.x + 0.12, u.z - 0.12],
      [u.x + 0.12, u.z + 0.12],
      [u.x - 0.12, u.z + 0.12],
    ];
    const inThing = room.items.some(
      (it) => it.key !== u.item && !CATALOG[it.name]?.flat && it.rest !== "ceiling" && overlap(me, cornersOf(it)),
    );
    if (inThing) continue;
    if (i >= 0 && j >= 0 && i < g.n && j < g.m && g.free[i + j * g.n]) return u;
    // The grid keeps a margin round every thing; standing close up to use one, only its foot and the wall count.
    if (depth(f.pts, u.x, u.z) >= 0.16 && !room.stairs.some((q) => Math.hypot(u.x - q.x, u.z - q.z) < q.r + 0.1)) return u;
  }
  if (thing) return null;
  // Nothing to use: a free square, away from others (to sleep there is to lie on a blanket on the floor).
  const g = room.grid;
  for (let t = 0; t < 200; t++) {
    const k = Math.floor(dice(seed + t * 1.37) * g.n * g.m);
    if (!g.free[k]) continue;
    const x = g.x0 + ((k % g.n) + 0.5) * g.step;
    const z = g.z0 + (Math.floor(k / g.n) + 0.5) * g.step;
    if (taken.some((q) => Math.hypot(q.x - x, q.z - z) < 0.6)) continue;
    const me: [number, number][] = [
      [x - 0.12, z - 0.12],
      [x + 0.12, z - 0.12],
      [x + 0.12, z + 0.12],
      [x - 0.12, z + 0.12],
    ];
    if (room.items.some((it) => !CATALOG[it.name]?.flat && it.rest !== "ceiling" && overlap(me, cornersOf(it))) || depth(f.pts, x, z) < 0.2)
      continue;
    return {
      x,
      z,
      face: dice(seed + t) * 6.28,
      act:
        pref?.[0] && ["stand", "talk", "sweep", "play", "read", "cheer", "fight", "sell", "heal", "lie"].includes(pref[0])
          ? pref[0]
          : "stand",
      up: 0,
    };
  }
  return null;
}
/** What people do in a room of a role when they have no thing of their own to use. */
const ACTS: Partial<Record<Role, Act[]>> = {
  works: ["cook", "tend", "write", "roll", "weigh", "carve", "sell", "read"],
  hearth: ["cook", "sit", "drink", "talk", "stand"],
  sleep: ["lie", "sweep", "stand"],
  nursery: ["play", "tend", "lie", "sit"],
  work: ["carve", "sew", "roll", "tend", "write", "ring", "tune", "stand"],
  shop: ["sell", "talk", "stand"],
  store: ["roll", "stand", "sweep"],
  cellar: ["fish", "roll", "stand"],
  loft: ["tend", "sew", "sweep"],
  perch: ["tend", "stand"],
  sitting: ["sit", "talk", "read", "tune"],
  ballast: ["roll", "weigh", "write"],
  tavern: ["drink", "sell", "talk", "sit"],
  market: ["sell", "talk", "stand"],
  healing: ["lie", "heal", "sit"],
  theatre: ["cheer", "talk", "sit"],
  court: ["sit", "talk", "write"],
  food: ["cook", "drink", "sell", "sit"],
  landing: ["tend", "stand", "talk"],
  play: ["play", "sit"],
  rest: ["lie", "sit", "talk"],
  wayin: ["stand", "talk", "sell"],
  arena: ["fight", "stand"],
  tiers: ["cheer", "sit"],
  boxes: ["sit", "cheer", "talk"],
  bath: ["sit", "talk"],
  library: ["read", "write", "stand"],
  luggage: ["sweep", "sell", "talk"],
  observatory: ["read", "write"],
  bellroom: ["sit", "read"],
  nests: ["tend", "lie"],
  sulk: ["tend", "talk"],
  relics: ["read", "sit", "talk"],
};

/** What the floor's own people do in a room not in use: behind shutters, by covered work, in a dark store. */
const QUIET: Partial<Record<Role, Act[]>> = {
  shop: ["write", "weigh", "sweep", "roll"],
  work: ["sew", "tend", "write", "carve", "tune", "roll"],
  sleep: ["sweep", "sew", "sit", "read"],
  store: ["roll", "weigh", "write", "sweep"],
  cellar: ["fish", "roll", "weigh", "stand"],
  loft: ["tend", "sweep", "sew"],
  sitting: ["sit", "read", "tune", "talk"],
  tavern: ["sweep", "roll", "drink", "sit"],
  market: ["sweep", "roll", "sit"],
  theatre: ["sweep", "sew", "sit"],
  court: ["write", "read", "sweep"],
  landing: ["tend", "sweep", "stand"],
  play: ["sweep", "sit"],
  arena: ["sweep", "stand"],
  tiers: ["sweep", "sit"],
  boxes: ["sweep", "sit"],
  bath: ["sweep", "sit"],
  library: ["read", "write", "sweep"],
  luggage: ["sweep", "write", "sit"],
  relics: ["sweep", "read", "sit"],
};
/** Does a room hold a bed (or cot, hammock: a thing to lie on)? */
const hasBed = (room: Room) => room.items.some((it) => CATALOG[it.name]?.use?.some((u) => u.act === "lie"));

/** Everyone in a home at an hour. */
export function sceneAt(s: HomeSpec, shape: HomeShape, plan: Plan, hh: Household, hour: number): Scene {
  const rooms = plan.rooms.map((r) => ({ floor: r.floor, ...inUse(r, hour, hh, shape.frame.at[1] + shape.floors[r.floor].y) }));
  const placed: Placed[] = [];
  const by = new Map<number, Placed[]>();
  const taken = new Map<number, { x: number; z: number; item?: string }[]>();
  const hseed = Math.floor(hour * 4);
  const roomFor = (role: Role | "out"): Room | undefined => {
    if (role === "out") return undefined;
    const fits = plan.rooms.filter((r) => (r.role === role || r.bays?.some((b) => b.role === role)) && rooms[r.floor].use);
    return fits[0] ?? (role === "nursery" ? plan.rooms.find((r) => r.role === "sleep" && rooms[r.floor].use) : undefined);
  };
  const put = (p: Person, room: Room, visitor: boolean, sp: NonNullable<ReturnType<typeof spotIn>>) => {
    const f = shape.floors[room.floor];
    const t = taken.get(room.floor) ?? [];
    t.push({ x: sp.x, z: sp.z, item: sp.item });
    taken.set(room.floor, t);
    const sitting = (sp.act === "sit" || sp.act === "drink") && sp.up > 0;
    const q: Placed = {
      person: p,
      floor: room.floor,
      x: sp.x,
      z: sp.z,
      y: floorY(f, sp.x, sp.z) + (sitting ? 0 : sp.up),
      seat: sitting ? sp.up : 0,
      face: sp.face,
      act: sp.act,
      item: sp.item,
      visitor,
    };
    placed.push(q);
    by.set(room.floor, [...(by.get(room.floor) ?? []), q]);
    return true;
  };
  const place = (p: Person, room: Room, visitor: boolean, seed: number, why?: Role) => {
    const f = shape.floors[room.floor];
    const t = taken.get(room.floor) ?? [];
    // A thing the room is for first, then any thing, and only then a free square.
    const pref = ACTS[why ?? room.role] ?? null;
    // To sleep with no bed free is to lie on a blanket on the floor, not to go and work at something.
    const sp =
      spotIn(s.id, f, room, t, pref, seed, true) ??
      (pref?.[0] === "lie" ? null : spotIn(s.id, f, room, t, null, seed + 1, true)) ??
      spotIn(s.id, f, room, t, pref, seed + 2);
    return sp ? put(p, room, visitor, sp) : false;
  };
  /** One of the floor's own: with a thing of the room if any is free, the room's kind of thing first; else a free square. */
  const placeOwn = (p: Person, room: Room, pref: Act[] | null, seed: number) => {
    const f = shape.floors[room.floor];
    const t = taken.get(room.floor) ?? [];
    const sp =
      spotIn(s.id, f, room, t, pref, seed, true) ??
      (pref?.[0] === "lie" ? null : spotIn(s.id, f, room, t, null, seed + 1, true)) ??
      spotIn(s.id, f, room, t, pref, seed + 2);
    return sp ? put(p, room, false, sp) : false;
  };
  hh.people.forEach((p, i) => {
    const w = want(p, hour, !!hh.trade, dice(i * 7.1 + hseed * 0.13 + (s.seedSill ?? s.sill)[0]));
    // A home of one room (a cabin's shop) is where its household sleeps too, on blankets: nobody is turned out.
    const room =
      roomFor(w) ?? (w === "out" ? undefined : (roomFor("hearth") ?? plan.rooms.find((r) => rooms[r.floor].use) ?? plan.rooms[0]));
    if (room) place(p, room, false, i * 13 + hseed, w === "out" ? undefined : w);
  });
  // The floor's own people, on every floor at every hour: by night they sleep where there are beds (a blanket on the
  // floor when the beds are taken), else work on; by day they do what the room is for, or what one does in it shut.
  const night = hour < 6 || hour >= 21;
  for (const r of plan.rooms) {
    const use = rooms[r.floor].use;
    const kin = kinOf(s, r.floor, kinMany(s));
    kin.forEach((k, i) => {
      // Of the two, the night one keeps awake by night (a watch), the other sleeps if there is a bed.
      const sleeps = night && hasBed(r) && k.shift === "day";
      const pref: Act[] | null = sleeps ? ["lie"] : use ? (ACTS[r.role] ?? null) : (QUIET[r.role] ?? ["sweep", "tend", "read", "stand"]);
      const seed = 900 + r.floor * 31 + i * 11 + hseed;
      placeOwn(k, r, pref, seed);
    });
  }
  // Places and great rooms fill with workers and visitors by their size.
  const big = great(s) || s.build === "skull";
  const needed = plan.rooms.reduce((a, r) => a + (r.bays?.length ?? 1), 0);
  const extra: Person[] = big ? staffOf(s, 40 * Math.max(1, plan.rooms.length)) : staffOf(s, Math.max(12, needed * (s.place ? 3 : 1) + 6));
  let e = 0;
  for (const r of plan.rooms) {
    if (!rooms[r.floor].use) continue;
    const f = shape.floors[r.floor];
    // A floor of bays has somebody in each bay in use; a great room by its size.
    const bays = r.bays?.length ?? 1;
    // A named place fills by its size: the Yolk's bathers, the library's readers (review 15: big halls looked empty).
    const many =
      s.place && !big
        ? Math.max(
            3,
            bays * 2,
            Math.round(
              Math.sqrt(
                Math.abs(
                  f.pts.reduce((a, p, i) => a + p[0] * f.pts[(i + 1) % f.pts.length][1] - f.pts[(i + 1) % f.pts.length][0] * p[1], 0) / 2,
                ),
              ) * 0.9,
            ),
          )
        : !big
          ? Math.max(1, Math.round(bays * 0.8))
          : Math.max(
              4,
              Math.min(
                36,
                Math.round(
                  Math.sqrt(
                    Math.abs(
                      f.pts.reduce((a, p, i) => a + p[0] * f.pts[(i + 1) % f.pts.length][1] - f.pts[(i + 1) % f.pts.length][0] * p[1], 0) /
                        2,
                    ),
                  ) * 1.4,
                ),
              ),
            );
    for (let k = 0; (by.get(r.floor)?.length ?? 0) < many && k < many * 2 && e < extra.length; k++)
      place(extra[e++], r, true, 500 + e * 7 + hseed);
  }
  return { placed, rooms };
}
export type { Item };
