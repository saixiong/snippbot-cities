/**
 * What the people in a house do all day: they hammer, stoke, stir and polish, sit down, lie down, carry
 * sacks about and laugh at one another. Nobody walks through a wall or a table: every way is looked up on the
 * floor's own grid. A troll in a gnome's house is still a troll, so all heights follow from who does it.
 * Nothing here says who is there; the city's books do.
 */
import * as THREE from "three";
import { clamp, dice, smooth } from "./base";
import { Crew, shapeOf, type Prop, type Shape } from "./figure";
import { BODY, FIT, Inside, type Seated, type Storey } from "./inside";
import type { Thing } from "./kit";
import { way, type Grid } from "./layout";
import type { P2 } from "./shape";
import type { Folk } from "./stone";
import type { Stuffs } from "./stuff";
import {
  blend,
  poseOf,
  STEPS,
  strideOf,
  walkOf,
  type About,
  type Act,
  type Hold,
  type Pose,
} from "./walkers";

/** What one does with a thing. Heights are those of `gear.ts`, before the room makes them smaller. */
interface Use {
  acts: readonly Act[];
  prop?: Prop;
  /** one comes away from it with something in the arms or on the shoulder */
  gives?: Prop;
  /** where the hands are at it */
  high?: number;
  /** one goes to it from beside it or from behind, and not only from before it */
  round?: boolean;
}
const USES: Record<string, Use> = {
  // fire
  anvil: { acts: ["hammer"], prop: "hammer", high: 0.8, round: true },
  forge: { acts: ["stoke", "stoke", "warm"], prop: "poker", high: 0.86 },
  boiler: { acts: ["stoke", "polish"], prop: "poker", high: 0.5 },
  kiln: { acts: ["stoke", "warm"], prop: "poker", high: 0.55 },
  stove: { acts: ["stir"], prop: "ladle", high: 1.08 },
  "fire pit": {
    acts: ["stir", "warm"],
    prop: "ladle",
    high: 0.84,
    round: true,
  },
  still: { acts: ["polish", "admire"], prop: "rag", high: 1.1 },
  // water
  basin: { acts: ["wash"], high: 0.86 },
  // work
  workbench: { acts: ["hammer", "polish"], prop: "hammer", high: 0.92 },
  desk: { acts: ["write"], prop: "quill", high: 0.86 },
  grindstone: { acts: ["grind"], prop: "blade", high: 1.15 },
  "gear stand": { acts: ["crank", "admire"], high: 1.05 },
  press: { acts: ["crank"], high: 1.35 },
  loom: { acts: ["weave"], high: 1.05 },
  "plan board": { acts: ["write", "akimbo"], prop: "quill", high: 1.35 },
  "notice board": { acts: ["scratch", "point"], high: 1.4 },
  "vault door": { acts: ["crank"], high: 1.1 },
  pipes: { acts: ["crank"], prop: "spanner", high: 1.25 },
  // to have and to sell
  counter: { acts: ["give", "take"], high: 1.02 },
  shelves: { acts: ["take"], gives: "box", high: 1.3 },
  pigeonholes: { acts: ["take"], gives: "book", high: 1.25 },
  locker: { acts: ["take", "scratch"], high: 1.2 },
  chest: { acts: ["heave"], gives: "box", high: 0.4 },
  crate: { acts: ["heave"], gives: "box", high: 0.4 },
  crates: { acts: ["heave"], gives: "box", high: 0.5 },
  barrel: { acts: ["drink", "heave"], prop: "mug", gives: "sack", high: 0.5 },
  cask: { acts: ["drink"], prop: "mug" },
  sack: { acts: ["heave"], gives: "sack", high: 0.35, round: true },
  "ore heap": {
    acts: ["pick"],
    prop: "pick",
    gives: "sack",
    high: 0.35,
    round: true,
  },
  "ore cart": { acts: ["heave"], gives: "sack", high: 0.8, round: true },
  table: { acts: ["polish"], prop: "rag", high: 0.88, round: true },
  "small table": { acts: ["drink"], prop: "mug", round: true },
  // to fight with, to grow, to play and to show
  "weapon rack": { acts: ["polish", "swing"], prop: "sword", high: 1.1 },
  "armour stand": { acts: ["polish"], prop: "rag", high: 1.2 },
  shield: { acts: ["polish"], prop: "rag", high: 1.4 },
  trophy: { acts: ["admire", "laugh"], high: 1.1 },
  crystal: { acts: ["admire", "polish"], prop: "rag", high: 0.8, round: true },
  "mushroom bed": { acts: ["pluck"], gives: "box", high: 0.45, round: true },
  "potted mushroom": { acts: ["pluck"], high: 0.6, round: true },
  "drying line": { acts: ["take"], high: 1.5, round: true },
  drums: { acts: ["drum"], prop: "sticks", high: 0.86, round: true },
  gong: { acts: ["gong"], prop: "mallet", high: 0.95 },
  bell: { acts: ["pull"], high: 1.2 },
  spyglass: { acts: ["peer"], high: 1.05 },
  "toy box": { acts: ["pluck", "laugh"], high: 0.4 },
};
/** The things a few houses have to themselves, by what one does there. How high the hands are follows from the thing. */
const MORE: readonly [names: string, use: Use][] = [
  [
    "cauldron,great kettle,brewing tun,vat,dye vat,crucible",
    { acts: ["stir"], prop: "ladle", round: true },
  ],
  [
    "smelting stack,glass furnace,long kiln,pie oven,lava stove,skull hearth,furnace mouth,long fire",
    { acts: ["stoke", "warm"], prop: "poker" },
  ],
  [
    "valve board,lava tap,hand pump,hand pumps,mill stones,rolling mill,mangle,drill,wheel train,seven taps",
    { acts: ["crank"] },
  ],
  [
    "belt machine,line shaft,beam engine,breakfast machine,great wheel,useless engine,lathe,food lift",
    { acts: ["crank", "admire"] },
  ],
  [
    "stamping hammers,trip hammer,half-made walker,walking thing,half a statue",
    { acts: ["hammer"], prop: "hammer" },
  ],
  ["great bellows,bellows,lever,row of bells,chain hoist", { acts: ["pull"] }],
  ["rock face,pit head", { acts: ["pick"], prop: "pick", gives: "sack" }],
  [
    "practice post,practice dummy,target,turning post",
    { acts: ["swing"], prop: "sword", round: true },
  ],
  [
    "shield rack,glass case,great crystal,great skull,cracked bell,golden founder,old crystal,great jar",
    { acts: ["polish", "admire"], prop: "rag" },
  ],
  [
    "plan table,map table,counting desk,lectern,speaker's desk,slate,chalk board,tally wall,theory",
    { acts: ["write"], prop: "quill" },
  ],
  ["cutting wheel,potter's wheel", { acts: ["grind"], prop: "blade" }],
  ["silk spinner", { acts: ["weave"] }],
  ["great drum", { acts: ["drum"], prop: "sticks" }],
  [
    "ladder shelves,high shelves,goods rack,cheese rack,toy shelf,lock boxes,wall of drawers,goods bins",
    { acts: ["take"], gives: "box" },
  ],
  [
    "strongbox,old trunks,luggage,left luggage,hand cart,ingot stack,ingots,rope coils",
    { acts: ["heave"], gives: "box" },
  ],
  ["hopper,heap of sand,heap of shards", { acts: ["heave"], gives: "sack" }],
  ["cask stack,wall of kegs,mug rack", { acts: ["drink"], prop: "mug" }],
  [
    "stepped mushroom beds,mushroom logs,mushroom log,drying trays",
    { acts: ["pluck"], gives: "box" },
  ],
  [
    "gauge board,wall of clocks,pendulums,timetable,departures,posted notes,glass tank,airship model",
    { acts: ["admire", "scratch", "point"] },
  ],
  ["great lens,magnifying glass", { acts: ["peer"] }],
  ["hot coil,warm pipe", { acts: ["warm"] }],
  ["stepped counter,ticket booth", { acts: ["give", "take"] }],
];
for (const [names, use] of MORE)
  for (const n of names.split(",")) USES[n] ??= use;
/** What is in the hand depends on what is done, too: nobody polishes with a sword. */
const HELD: Partial<Record<Act, Prop | null>> = {
  ...{ polish: "rag", warm: null, admire: null, laugh: null, akimbo: null },
  ...{ heave: null, drink: "mug", tankard: "mug", eat: "bread" },
  ...{ tinker: "spanner", sleep: "blanket", sway: null, scratch: null },
};
/** How high one sits on it, and how far its seat goes forward. */
const SEATS: Record<string, [high: number, edge: number]> = {
  chair: [0.52, 0.24],
  armchair: [0.53, 0.4],
  stool: [0.54, 0.22],
  bench: [0.48, 0.2],
  "window seat": [0.52, 0.42],
  cushions: [0.24, 0.3],
};
const AT_EASE: readonly Act[] = ["lounge", "tankard", "chuckle", "doze"];
const AT_TABLE: readonly Act[] = ["eat", "tankard", "tinker", "chuckle"];
const IDLE: readonly Act[] = ["idle", "akimbo", "scratch", "drink", "admire"];
/** What a people does when there is nothing to do. */
const WAYS: Partial<Record<Seated["folk"], readonly Act[]>> = {
  goblin: ["scratch", "scratch", "idle", "laugh"],
  gnome: ["akimbo", "admire", "scratch", "drink"],
  troll: ["idle", "idle", "scratch", "drink"],
  orc: ["akimbo", "akimbo", "drink", "laugh"],
};
/** One of ours next to the furniture made for them: a little smaller than a doll's house would have it. */
const SCALE = 0.93;
const TURN = 7;
/** Half as wide as somebody who bumps into things. */
const BIG = 0.27;

/** Somewhere to do something: where one stands before it, and where one is while doing it. */
interface Spot {
  key: string;
  stand: P2;
  at: P2;
  /** a step under the feet */
  y: number;
  face: number;
  acts: readonly Act[];
  use?: Use;
  gives?: Prop;
  /** in the room's units */
  high?: number;
  far?: number;
  kind: "stand" | "seat" | "bed" | "hammock" | "tub";
  /** the upper one of two beds */
  up?: boolean;
  seat?: number;
  /** half as long as a bed, or as wide as a tub; how far a seat goes forward */
  room?: number;
}
interface Mind {
  who: Seated;
  shape: Shape;
  /** how big they are here, and how much of the floor they need */
  size: number;
  wide: number;
  home: Spot;
  now: Spot;
  act: Act;
  /** where they are, and the way they look */
  at: THREE.Vector3;
  face: number;
  nod: number;
  /** seconds into what they do, and when it is over */
  t: number;
  until: number;
  /** the way they are on, and how far along each part of it */
  path: P2[] | null;
  next: Spot | null;
  cycle: number;
  holds: Prop | null;
  /** whom they talk with */
  with: Mind | null;
  /** until the morning */
  sleeps?: boolean;
  /** how they stood before, and where, for an even change */
  was: Pose;
  from: THREE.Vector3;
  pose: Pose;
  dice: number;
}
const off = (s: Spot) => s.kind !== "stand";

/** Everybody in one building. */
export class Life {
  readonly group = new THREE.Group();
  private here: Crew;
  private out: Crew;
  private minds = new Map<string, Mind>();
  private spots = new Map<Storey, Spot[]>();
  private broad = new Map<Storey, Grid>();
  private t = 0;
  private sought = 0;
  private night = Inside.night;

  constructor(
    private house: Inside,
    mats: Stuffs,
  ) {
    this.here = new Crew(90, mats);
    this.out = new Crew(90, mats, { pale: true });
    this.group.add(this.here.group, this.out.group);
    this.sync();
  }
  /** Whoever has a tie to the house now. Those who stay go on with what they do. */
  sync() {
    const next = new Map<string, Mind>();
    const turned = this.night !== Inside.night; // everybody gets up, or goes to bed
    this.night = Inside.night;
    for (const who of this.house.folk) {
      const was = !turned && this.minds.get(who.id);
      if (was && was.who.floor === who.floor && was.who.folk === who.folk) {
        was.who = who;
        next.set(who.id, was);
        continue;
      }
      next.set(who.id, this.born(who));
    }
    if (this.night) this.toBed([...next.values()]);
    // Nobody is in bed at one blow: they walk there from where they are.
    if (turned)
      for (const m of next.values()) {
        const old = this.minds.get(m.who.id);
        if (old && old.who.floor === m.who.floor && old.who.folk === m.who.folk)
          this.walkFrom(m, old);
      }
    // Whoever they talked with is gone or on another floor: they go on with something else.
    for (const m of next.values())
      if (m.with && next.get(m.with.who.id) !== m.with) {
        m.with = null;
        if (!m.path) m.until = Math.min(m.until, m.t + 1);
      }
    this.minds = next;
  }
  /** Lets somebody go from where they were to where they shall be now. */
  private walkFrom(m: Mind, old: Mind) {
    const from: P2 = old.path ? [old.at.x, old.at.z] : old.now.stand;
    const path = this.way(m, from, m.home.stand);
    m.at.copy(old.at);
    m.face = old.face;
    m.pose = old.pose;
    m.now = old.now;
    this.begin(m, old.path ? "stand" : old.act, 0);
    // Without a way they get there as one gets up from a chair.
    if (!path) {
      m.now = m.home;
      m.act = m.home.acts[0];
      m.until = this.long(m, m.act);
      return;
    }
    m.act = "stand";
    m.path = [...path.slice(1, -1), m.home.stand];
    m.next = m.home;
  }
  /** Everybody who sleeps now lies in a bed, or on a blanket beside it. */
  private toBed(all: Mind[]) {
    for (const s of this.house.storeys) {
      const floor = this.house.storeys.indexOf(s);
      // The upper one of two first: from above one sees who is in it.
      const beds = this.of(s)
        .filter((x) => x.kind === "bed" || x.kind === "hammock")
        .sort((a, b) => Number(!!b.up) - Number(!!a.up));
      const taken = all.filter((m) => m.sleeps).map((m) => m.home.key);
      const lying: P2[] = [];
      // The long ones first: they have the smallest choice.
      const tired = all
        .filter(
          (m) =>
            m.who.floor === floor &&
            this.house.asleep.has(m.who.id) &&
            !m.sleeps,
        )
        .sort((a, b) => b.size * b.shape.tall - a.size * a.shape.tall);
      for (const m of tired) {
        const bed =
          beds.find((x) => !taken.includes(x.key) && this.suits(m, x)) ??
          this.blanket(m, s, lying);
        if (bed.kind === "bed" && bed.key.startsWith("blanket"))
          lying.push(bed.at);
        taken.push(bed.key);
        m.sleeps = true;
        m.home = m.now = bed;
        m.act = bed.acts[0];
        m.at.set(bed.at[0], s.y, bed.at[1]);
        m.from.copy(m.at);
        m.face = bed.face;
        m.was = m.pose = this.posed(m);
      }
    }
  }
  /** Room on the floor for somebody without a bed that fits, or else a corner to sit and nod in. */
  private blanket(m: Mind, s: Storey, lying: readonly P2[]): Spot {
    const b = m.shape.build;
    const k = m.size * m.shape.tall;
    const half = ((b.thigh + b.shin + b.spine + b.neck[1] + b.head[1]) * k) / 2;
    let best: { at: P2; face: number } | null = null;
    let least = Infinity;
    s.grid.each((x, z, n) => {
      if (!s.grid.ok[n]) return;
      const d = Math.hypot(x - m.at.x, z - m.at.z);
      if (d >= least || lying.some((o) => Math.hypot(o[0] - x, o[1] - z) < 1))
        return;
      for (let a = 0; a < 4; a++) {
        const face = m.home.face + (a * Math.PI) / 4;
        const [u, v] = [Math.sin(face), Math.cos(face)];
        if (
          [-1, -0.5, 0.5, 1].every((f) =>
            s.grid.free(x + u * half * f, z + v * half * f),
          )
        ) {
          [best, least] = [{ at: [x, z], face }, d];
          return;
        }
      }
    });
    const found = best as { at: P2; face: number } | null;
    const at: P2 = found?.at ?? [m.at.x, m.at.z];
    const base = { key: `blanket ${m.who.id}`, stand: at, at, y: 0 };
    return found
      ? { ...base, kind: "bed", face: found.face, seat: 0.05, room: half, acts: ["sleep"] } // prettier-ignore
      : { ...base, kind: "seat", face: m.home.face, seat: 0.16, room: 0.2, acts: ["doze"] }; // prettier-ignore
  }
  private born(who: Seated): Mind {
    const shape = shapeOf(who.id, {
      folk: who.folk,
      agent: who.tie === "visits",
      keeper: who.tie === "keeps",
    });
    const size = (SCALE * BODY[who.folk]) / FIT[this.house.people];
    const s = this.house.storeys[who.floor];
    const at: P2 = [who.at.x, who.at.z];
    const y = who.at.y - s.y;
    const tub =
      y > 0.05 &&
      s.things.find(
        (t) =>
          t.name === "tub" &&
          Math.hypot(t.at[0] - at[0], t.at[2] - at[1]) < 0.9,
      );
    const near = this.of(s).find(
      (x) =>
        !off(x) && Math.hypot(x.stand[0] - at[0], x.stand[1] - at[1]) < 0.8,
    );
    const base = { key: `home ${who.id}`, stand: at, at, face: who.face };
    const home: Spot = tub
      ? {
          ...{ ...base, kind: "tub", y: 0, seat: 0.1, acts: ["soak"] },
          ...{ high: 0.58, far: (tub.box[1][0] - tub.box[0][0]) / 2 },
        }
      : who.works && near && y < 0.05 && apart(near.face, who.face) < 0.8
        ? { ...near, ...base, acts: [...near.acts, "idle"] }
        : { ...base, kind: "stand", y, acts: WAYS[who.folk] ?? IDLE };
    const seed = shape.seed;
    const act = home.acts[seed % home.acts.length];
    const m = {
      ...{ who, shape, size, home, now: home, act, at: who.at.clone() },
      ...{ wide: shape.build.wide * size * shape.tall, nod: 0 },
      ...{ face: home.face, t: 9, until: 10 + dice(seed + 1) * 9 },
      ...{ path: null, next: null, cycle: 0, holds: null, with: null },
      ...{ from: who.at.clone(), dice: seed },
    } as unknown as Mind;
    m.was = m.pose = this.posed(m);
    return m;
  }
  /** Where somebody is now. */
  where(id: string): THREE.Vector3 | null {
    return this.minds.get(id)?.at ?? null;
  }
  /** What there is to do on a floor, and only where one can get to. */
  private of(s: Storey): Spot[] {
    const known = this.spots.get(s);
    if (known) return known;
    const out: Spot[] = [];
    const tables = s.things.filter((t) => /table|desk|counter/.test(t.name));
    for (const t of s.things) {
      const made = this.spot(s, t, tables);
      if (made) out.push(made);
      // Over a bunk is another one. Nobody climbs up there but to sleep.
      if (made?.kind === "bed" && t.name === "bunk bed" && this.house.people !== "troll")
        out.push({ ...made, key: `${t.key}/up`, seat: (made.seat ?? 0) * (1.52 / 0.64), up: true }); // prettier-ignore
    }
    this.spots.set(s, out);
    return out;
  }
  private spot(s: Storey, t: Thing, tables: Thing[]): Spot | null {
    const seat = SEATS[t.name];
    const use = USES[t.name];
    const high = BEDS[t.name]?.[this.house.people];
    const lies = high
      ? "bed"
      : t.name === "hammock" || t.name === "tub"
        ? t.name
        : undefined;
    // Some stand along the wall: one lies across them, with the pillow on the left.
    const across = lies === "bed" && LONG.has(t.name);
    const along = t.face + (across ? Math.PI / 2 : 0);
    if (!seat && !use && !lies) return null;
    const [x, , z] = t.at;
    // In a narrow room all its things are smaller than they were drawn.
    const k = /^\d+\//.test(t.key) ? (s.rooms[parseInt(t.key)]?.size ?? 1) : 1;
    const half = (a: number) =>
      (Math.abs(Math.sin(a)) * (t.box[1][0] - t.box[0][0]) +
        Math.abs(Math.cos(a)) * (t.box[1][2] - t.box[0][2])) /
      2;
    /** The free square nearest to where one would stand on that side of it. */
    const beside = (a: number, most: number) => {
      const deep = half(a);
      const [a0, b0] = [
        (t.box[0][0] + t.box[1][0]) / 2 + Math.sin(a) * (deep + 0.38),
        (t.box[0][2] + t.box[1][2]) / 2 + Math.cos(a) * (deep + 0.38),
      ];
      let best: P2 | null = null;
      let least = most;
      s.grid.each((p, q, n) => {
        const d = Math.hypot(p - a0, q - b0);
        if (s.grid.ok[n] && d < least) [least, best] = [d, [p, q]];
      });
      return { at: best as P2 | null, deep, d: least };
    };
    const from = across
      ? [t.face]
      : lies
        ? [t.face + Math.PI / 2, t.face - Math.PI / 2, t.face]
        : seat
          ? [t.face, t.face + 1.2, t.face - 1.2]
          : use.round
            ? [0, 1, 3, 2].map((n) => t.face + (n * Math.PI) / 2)
            : [t.face];
    let found: { at: P2; deep: number } | null = null;
    for (const a of from) {
      const { at, deep } = beside(a, use && !use.round ? 0.7 : 0.55);
      if (at) {
        found = { at, deep };
        break;
      }
    }
    if (!found) return null;
    const stand = found.at;
    const [dx, dz] = [Math.sin(t.face), Math.cos(t.face)];
    if (lies === "bed" || lies === "hammock")
      return {
        ...{ key: t.key, stand, at: [x, z], y: 0, face: along, kind: lies },
        // A heap is as high as it is wide, more or less.
        seat:
          t.name === "sleeping heap"
            ? half(t.face) * 0.42 + 0.06
            : (high ?? 0.6) * k,
        room: lies === "bed" ? half(along) : 1.05 * k,
        acts: [lies === "bed" ? "sleep" : "sway"],
      };
    if (lies)
      return {
        ...{ key: t.key, stand, at: [x, z], y: 0, face: t.face, kind: "tub" },
        ...{ seat: 0.1 * k, high: 0.58 * k, acts: ["soak"] },
        // The pipe behind it is not the tub.
        far: Math.min(half(t.face), half(t.face + Math.PI / 2)),
        room: Math.min(half(t.face), half(t.face + Math.PI / 2)),
      };
    if (seat) {
      const table = tables.find((o) => {
        const [a, b] = [o.at[0] - x, o.at[2] - z];
        return a * dx + b * dz > 0.3 && Math.hypot(a, b) < 1.7;
      });
      return {
        ...{ key: t.key, stand, at: [x, z], y: 0, face: t.face, kind: "seat" },
        ...{ seat: Math.min(seat[0] * k, t.box[1][1]), room: seat[1] * k },
        high: table && 0.87 * k,
        acts: table ? AT_TABLE : AT_EASE,
      };
    }
    const mid: P2 = use.round
      ? [(t.box[0][0] + t.box[1][0]) / 2, (t.box[0][2] + t.box[1][2]) / 2]
      : // Before a long bench one works at what is just there.
        [
          stand[0] - dx * ((stand[0] - x) * dx + (stand[1] - z) * dz),
          stand[1] - dz * ((stand[0] - x) * dx + (stand[1] - z) * dz),
        ];
    const gap = Math.hypot(mid[0] - stand[0], mid[1] - stand[1]);
    return {
      ...{ key: t.key, stand, at: stand, y: 0, kind: "stand", use },
      face: Math.atan2(mid[0] - stand[0], mid[1] - stand[1]),
      high: use.high
        ? use.high * k
        : clamp(t.box[1][1] * 0.8, 0.4 * k, 1.2 * k),
      ...{ far: gap - found.deep * 0.45 },
      ...{ acts: use.acts, gives: use.gives },
    };
  }
  /** Whether somebody of that size can do it: a gnome's bed ends at a troll's knees. */
  private suits(m: Mind, o: Spot) {
    const b = m.shape.build;
    const k = m.size * m.shape.tall;
    if (o.kind === "bed" || o.kind === "hammock")
      return (
        (b.thigh + b.shin + b.spine + b.neck[1] + b.head[1]) * k <
        (o.room ?? 1) * 2 + 0.02
      );
    if (o.kind === "tub") return b.belly[0] * k < (o.room ?? 0.8) * 0.5;
    return true;
  }
  /** The same thing, from where somebody of that size does it. */
  private taken(m: Mind, o: Spot): Spot {
    const b = m.shape.build;
    const k = m.size * m.shape.tall;
    if (o.kind === "seat") {
      // Forward until the knees are over the edge, or the shins would be in the wood.
      const out = Math.max(
        0.03,
        (o.room ?? 0.2) + b.thick[3] * k - b.thigh * k * 0.9,
      );
      const [s, c] = [Math.sin(o.face), Math.cos(o.face)];
      return { ...o, at: [o.at[0] + s * out, o.at[1] + c * out] };
    }
    if (o.kind !== "stand" || !o.use) return o;
    // Big ones step back from it, and small ones go close.
    const by = clamp((k - SCALE) * 0.42 + (b.belly[1] - 0.18) * k, -0.14, 0.4);
    const s = this.house.storeys[m.who.floor];
    const at: P2 = [
      o.stand[0] - Math.sin(o.face) * by,
      o.stand[1] - Math.cos(o.face) * by,
    ];
    if (by > 0 && !s.grid.free(...at)) return o;
    return { ...o, at, far: (o.far ?? 0.7) + by };
  }
  private some<T>(m: Mind, list: readonly T[]): T {
    return list[Math.floor(this.die(m) * list.length) % list.length];
  }
  private die(m: Mind) {
    return dice((m.dice += 1.37));
  }
  private about(m: Mind): About {
    const k = m.size * m.shape.tall;
    const { high, far, seat } = m.now;
    return {
      ...(high !== undefined && { high: high / k }),
      ...(far !== undefined && { far: far / k }),
      ...(seat !== undefined && { seat: seat / k }),
    };
  }
  private posed(m: Mind): Pose {
    return poseOf(m.shape.build, m.act, m.t + m.shape.seed, this.about(m));
  }
  private begin(m: Mind, act: Act, long: number) {
    m.was = m.pose;
    m.from.copy(m.at);
    m.act = act;
    m.t = 0;
    m.until = long;
  }
  /** The floor for those who need more of it than most. */
  private wide(s: Storey): Grid {
    let g = this.broad.get(s);
    if (!g) this.broad.set(s, (g = s.grid.copy().shrink(0.25)));
    return g;
  }
  /** A troll doesn't squeeze past the shelves when there is another way. */
  private way(m: Mind, from: P2, to: P2): P2[] | null {
    const s = this.house.storeys[m.who.floor];
    if (m.wide > BIG) {
      const path = way(this.wide(s), from, to);
      const end = path?.[path.length - 1];
      if (path && end && Math.hypot(end[0] - to[0], end[1] - to[1]) < 0.8)
        return path;
    }
    return way(s.grid, from, to);
  }
  /** Puts somebody on the way to a spot. */
  private send(m: Mind, to: Spot): boolean {
    this.sought++;
    const path = this.way(m, m.now.stand, to.stand);
    if (!path || path.length < 2) return false;
    m.holds = m.now.gives && this.die(m) < 0.75 ? m.now.gives : null;
    m.path = [...path.slice(1, -1), to.stand];
    m.next = to;
    this.begin(m, "stand", 0);
    return true;
  }
  /** How long one does it. Nobody gets into bed for five seconds. */
  private long(m: Mind, act: Act) {
    if (act === "sleep" || act === "sway") return 24 + this.die(m) * 30;
    if (act === "soak") return 18 + this.die(m) * 20;
    if (act === "doze") return 12 + this.die(m) * 8;
    return 5 + this.die(m) * 8;
  }
  /** What somebody does next, when one thing is done. */
  private decide(m: Mind) {
    if (m.with) {
      m.with.with = null;
      m.with = null;
    }
    const wait = () => {
      const act = this.some(m, m.now.acts);
      this.begin(m, act, this.long(m, act));
    };
    // In the bath one stays where one is, and on a step too.
    if (m.sleeps || m.home.kind === "tub" || m.home.y > 0.05 || this.sought > 1)
      return wait();
    const s = this.house.storeys[m.who.floor];
    const others = [...this.minds.values()].filter(
      (o) => o !== m && o.who.floor === m.who.floor,
    );
    /** Nobody else is there, or on the way there. */
    const roomy = ({ at }: Pick<Spot, "at">, but?: Mind) =>
      others.every((o) => {
        const there = (o.next ?? o.now).at;
        const gap = 0.12 + m.wide + o.wide;
        return (
          o === but || Math.hypot(there[0] - at[0], there[1] - at[1]) > gap
        );
      });
    const luck = this.die(m);
    const other = luck < 0.3 && this.some(m, others.length ? others : [null]);
    if (
      other &&
      !other.path &&
      !other.with &&
      !off(other.now) &&
      other.who.here === m.who.here
    ) {
      // Next to them, and not in them: two trolls need more room than two gnomes.
      const [x, z] = [other.at.x, other.at.z];
      const gap = 0.44 + m.wide + other.wide;
      for (let n = 0; n < 8; n++) {
        const a = other.face + (n % 2 ? -1 : 1) * Math.ceil(n / 2) * 0.75;
        const at: P2 = [x + Math.sin(a) * gap, z + Math.cos(a) * gap];
        // Between the shelves is no place to talk for somebody that wide, nor in a third one.
        if (!(m.wide > BIG ? this.wide(s) : s.grid).free(...at)) continue;
        if (!roomy({ at }, other)) continue;
        const near: Spot = {
          ...{ key: `by ${other.who.id}`, stand: at, at, y: 0 },
          ...{ face: Math.atan2(x - at[0], z - at[1]), kind: "stand" },
          acts: ["talk", "laugh", "wave", "point"],
        };
        if (!this.send(m, near)) break;
        m.with = other;
        other.with = m;
        other.until = Math.max(other.until, 999);
        return;
      }
    }
    const busy = new Set(
      [...this.minds.values()].map((o) => (o.next ?? o.now).key),
    );
    const clear = (x: Spot) =>
      !x.up && !busy.has(x.key) && this.suits(m, x) && roomy(this.taken(m, x));
    const all = this.of(s).filter(clear);
    const to =
      m.now !== m.home && (luck > 0.76 || !all.length) && roomy(m.home)
        ? m.home
        : all.length
          ? this.some(m, all)
          : null;
    if (!to || !this.send(m, to === m.home ? to : this.taken(m, to))) wait();
  }
  /** Lets everybody go on. */
  move(dt: number) {
    this.t += dt;
    this.sought = 0;
    for (const m of this.minds.values()) this.go(m, dt);
  }
  private go(m: Mind, dt: number) {
    const s = this.house.storeys[m.who.floor];
    const b = m.shape.build;
    const k = m.size * m.shape.tall;
    m.t += dt;
    let face = m.now.face;
    let nod = 0;
    // Into a bed and out of a chair takes a moment longer than to turn round.
    const change =
      off(m.now) || (m.path && m.was.hip[2] < b.hip * 0.8) ? 0.8 : 0.45;
    if (m.path) {
      const [x, z] = m.path[0];
      const [dx, dz] = [x - m.at.x, z - m.at.z];
      const far = Math.hypot(dx, dz);
      const own = STEPS[b.folk].pace * (1.06 - m.shape.age * 0.22);
      const pace = own * Math.min(1, 0.3 + m.t * 2);
      const step = pace * k * dt;
      face = far > 1e-3 ? Math.atan2(dx, dz) : m.face;
      const f = far > step ? step / far : 1;
      m.at.set(m.at.x + dx * f, s.y, m.at.z + dz * f);
      const long = strideOf(b, own);
      m.cycle += Math.min(step, far) / (long * k);
      m.pose = walkOf(b, m.cycle, { stride: long, hold: carried(m.holds) });
      if (f === 1 && m.path.shift() && !m.path.length) {
        m.path = null;
        m.now = m.next!;
        m.next = null;
        m.holds = null;
        const act = this.some(m, m.now.acts);
        this.begin(m, act, this.long(m, act));
        if (m.with) {
          // Now they stand face to face, and one of the two is funny.
          const fun = this.die(m) < 0.4;
          this.begin(m.with, fun ? "laugh" : "talk", m.until);
          m.act = "talk";
        }
      }
    } else {
      if (m.t > m.until) this.decide(m);
      const f = smooth(0, 1, m.t / change);
      const o = m.now;
      m.at
        .set(o.at[0], s.y + o.y, o.at[1])
        .lerpVectors(m.from, m.at, m.path ? 0 : f);
      if (m.with && !m.with.path) {
        const by = m.with;
        const [dx, dz] = [by.at.x - m.at.x, by.at.z - m.at.z];
        face = Math.atan2(dx, dz);
        // Who talks with a troll looks up, and the troll looks down.
        nod = clamp(
          Math.atan2(eyes(m) - eyes(by), Math.hypot(dx, dz)),
          -0.65,
          0.65,
        );
      }
      m.pose = this.posed(m);
    }
    if (m.t < change) m.pose = blend(m.was, m.pose, smooth(0, 1, m.t / change));
    const by = Math.atan2(Math.sin(face - m.face), Math.cos(face - m.face));
    m.face += by * Math.min(1, dt * TURN);
    m.nod += (nod - m.nod) * Math.min(1, dt * 5);
  }
  /** Puts them on the picture, up to and with one floor. */
  draw(top: number) {
    this.here.begin();
    this.out.begin();
    for (const m of this.minds.values()) {
      if (m.who.floor > top) continue;
      const talks = m.act === "talk" && !m.path;
      const busy =
        m.path || !!m.now.use || m.act === "sleep" || m.act === "sway";
      const prop = m.path
        ? m.holds
        : m.act in HELD
          ? HELD[m.act]
          : m.now.use?.prop;
      (m.who.here ? this.here : this.out).add(m.shape, {
        ...{ at: m.at, face: m.face, pose: m.pose, size: m.size },
        ...{ t: this.t + m.shape.seed, talks, up: !m.path && off(m.now) },
        turn: Math.sin(this.t * 0.6 + m.shape.seed) * (busy ? 0.08 : 0.35),
        ...{ nod: m.nod, bare: m.act === "soak" && !m.path && m.t > 0.4 },
        // A blanket is over somebody who lies, and not over one who climbs in.
        prop: prop === "blanket" && m.t < 0.8 ? null : prop,
      });
    }
    this.here.end();
    this.out.end();
  }
  /** For checks: what each of them does now. */
  doing() {
    return [...this.minds.values()].map((m) => ({
      ...{ id: m.who.id, floor: m.who.floor, folk: m.who.folk },
      at: m.at.clone(),
      does: m.path ? "walk" : m.act,
      sits: !m.path && off(m.now),
      with: m.now.key,
      ...{ pose: m.pose, size: m.size * m.shape.tall, build: m.shape.build },
    }));
  }
  drawn() {
    const [a, b] = [this.here.drawn(), this.out.drawn()];
    return {
      many: a.many + b.many,
      /** without those who are out and only shown pale */
      solid: a.many,
      who: [...a.who, ...b.who],
      faces: a.faces + b.faces,
      joints: [...a.joints, ...b.joints],
      calls: a.calls + b.calls,
    };
  }
  destroy() {
    this.here.destroy();
    this.out.destroy();
    this.group.removeFromParent();
  }
}
const apart = (a: number, b: number) =>
  Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
/** The top of what one lies on, by who made the bed. A goblin's cupboard is a pipe: nobody can see who is in it. */
const BEDS: Partial<Record<string, Partial<Record<Folk, number>>>> = {
  bed: { goblin: 0.44, gnome: 0.49, troll: 0.49, orc: 0.43 },
  "sleeping heap": { goblin: 0.4, gnome: 0.4, troll: 0.4, orc: 0.4 },
  "bunk bed": { goblin: 0.6, gnome: 0.67, troll: 0.58, orc: 0.67 },
  "cupboard bed": { gnome: 0.64, troll: 0.66, orc: 0.64 },
  "box bed": { goblin: 0.66, gnome: 0.66, troll: 0.66, orc: 0.66 },
  "stone bed": { goblin: 0.74, gnome: 0.74, troll: 0.74, orc: 0.74 },
};
const LONG: ReadonlySet<string> = new Set([
  ...["cupboard bed", "box bed", "stone bed"],
]);
const eyes = (m: Mind) => m.pose.head[2] * m.size * m.shape.tall;
const carried = (p: Prop | null): Hold =>
  p === "sack" ? "shoulder" : p === "mug" ? "one" : p ? "arms" : null;
