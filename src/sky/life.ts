/**
 * What the people in a house do all day, each with the things that stand there and each in the way of their own
 * people. A human stirs at the stove and kneads at the table, an elf copies at a high desk and plays the harp, a
 * fairy flies up to the top of the wardrobe, sits on the edge of a desk, keeps a shelf of her own high on the wall
 * and sleeps in a nest under the ceiling. Some do things together: a lesson, a meal cooked by two, music and those
 * who listen to it, a sale over the counter. At night whoever sleeps lies in a bed that fits them.
 *
 * Nobody walks through a wall or a table: every way on foot is looked up on the floor's own grid, and every flight
 * goes over what stands and under what hangs. Nothing here says who is there; the city's books do (`inside.ts`).
 */
import * as THREE from "three";
import { Crew, shapeOf, type Shape } from "./figure";
import { BIG, Inside, type Seated, type Storey } from "./inside";
import { Kit, type Thing } from "./kit";
import { way } from "./layout";
import { dice } from "./plan";
import { areaOf, depth, type P2 } from "./shape";
import type { Stuffs } from "./stuff";
import {
  blend,
  flyOf,
  poseOf,
  SIZE,
  sizeOf,
  walkOf,
  type Pose,
  type Rest,
} from "./rooms/body";
import { FLIES } from "./rooms/folk";
import { SCENES, type Cast } from "./rooms/together";
import {
  HELD,
  RESTS,
  SAID,
  SEATS,
  USES,
  type Deed,
  type Folk,
  type Prop,
  type Scene,
  type Use,
} from "./rooms/uses";

const TURN = 7;
/** Paces in room units a second: elves walk slow and even, fairies fly fast. */
const PACE: Record<Folk, number> = { human: 0.95, elf: 0.86, fairy: 1.5 };
/** How tall a grown fairy is in a room, for spots made before anybody is there. */
const FAIRY = 0.85 * SIZE; // the tallest of them, so that every one fits
const FIRE = new Set(["stove", "oven", "forge", "fireplace"]);
const TALL_THINGS = new Set([
  ...["shelves", "wardrobe", "bookcase", "pigeonholes", "clockwork", "rack"],
]);
const WALKERS: readonly Folk[] = ["human", "elf"];
const STOOLS = new Set(["bench", "stool"]);
/** How far a fairy's wings reach: no two fairies are nearer, unless they talk. */
const WING = 0.5;
const LESSONS = new Set(["class", "library", "nursery", "study", "map"]);
/** Half as wide as a winding stair, as `inside.ts` draws it: one steps in at its edge and out of it there. */
const STAIR = 1.05;
/** How long one is on the stair from one floor to the next, out of sight, in seconds. */
const STAIR_SECS = 2.5;
/** Over how much of the start of the hour those who change floor set off, in seconds (an hour is about a minute). */
const SPREAD = 18;
/** How many ways are looked for in one picture over a house, for those changing floor or place. */
const SEARCHES = 2;
/** How long past their time on a stair somebody may wait for a search before coming out of the nearest door. */
const OUT_AFTER = 8;
const WINGS: readonly Folk[] = ["fairy"];

type Kind = "stand" | "seat" | "bed" | "perch" | "air" | "nest";
/** Somewhere to do something: where one stands before it, and where one is while doing it. */
export interface Spot {
  key: string;
  /** what stands there, by name */
  thing?: string;
  stand: P2;
  at: P2;
  /** how high over the floor one is there: the top of a seat, a bed, a table, or the air */
  y: number;
  face: number;
  deeds: readonly Deed[];
  use?: Use;
  high?: number;
  far?: number;
  kind: Kind;
  who: readonly Folk[];
  /** half as long as a bed, or how far a seat goes forward */
  room?: number;
  /** the table a seat is at */
  table?: string;
  /** for a counter: behind it, where who sells stands */
  behind?: boolean;
}
interface Mind {
  who: Seated;
  folk: Folk;
  shape: Shape;
  /** how tall they are here, how far their knees are over a seat, and how much of the floor they need */
  tall: number;
  knee: number;
  thigh: number;
  wide: number;
  /** how far they walked, for the steps */
  walked: number;
  home: Spot;
  now: Spot;
  deed: Deed;
  at: THREE.Vector3;
  face: number;
  t: number;
  until: number;
  /** the way they walk or fly, point by point, in the room's units */
  path: THREE.Vector3[] | null;
  next: Spot | null;
  cycle: number;
  holds: Prop | null;
  /** whom they talk with */
  with: Mind | null;
  /** what they do with others now, and whether they lead it */
  scene: Doing | null;
  sleeps: boolean;
  was: Pose;
  from: THREE.Vector3;
  pose: Pose;
  dice: number;
  /**
   * On the way to another floor, when the hour has changed their place there: who they are there; when they set
   * off; 0 till then, 1 on the way to the stair, 2 on the stair (not seen); and how often no way was found.
   */
  leave?: {
    who: Seated;
    start: number;
    stage: 0 | 1 | 2;
    until: number;
    tries: number;
    /** the stair they went into (from stage 1 on), and which door of the stairs to try next */
    stair?: { mid: P2; door: P2 };
    next: number;
    /** when their time on the stair was first up: 8 s after it they come out whatever the searches */
    out?: number;
  };
  /** No way to their new place on this floor was found: when they try again (while the floor is seen) */
  retry?: number;
}
/** Something done together on one floor. */
interface Doing {
  kind: Scene;
  floor: number;
  lead: Mind;
  joins: Mind[];
  at: Spot;
  until: number;
}
/** On a top, a fairy sits to do these; the rest she does standing there. */
const ON_TOP: ReadonlySet<Deed> = new Set([
  ...["sew", "read", "write", "count", "eat", "drink", "listen", "talk", "laugh", "mend", "sort", "game"],
] as Deed[]);
const restOf = (s: Spot, deed: Deed): Rest =>
  s.kind === "seat"
    ? "sit"
    : s.kind === "bed" || s.kind === "nest"
      ? "lie"
      : s.kind === "air"
        ? "air"
        : s.kind === "perch"
          ? deed === "perch"
            ? "edge"
            : ON_TOP.has(deed)
              ? "top"
              : "stand"
          : "stand";

/** Everybody in one building. */
export class Life {
  readonly group = new THREE.Group();
  private here: Crew;
  private out: Crew;
  private minds = new Map<string, Mind>();
  private spots = new Map<Storey, Spot[]>();
  private t = 0;
  private sought = 0;
  private night = Inside.night;
  private doings: Doing[] = [];
  /** when each floor may begin something together again */
  private rest = new Map<number, number>();
  /** how many of each were begun, for checks */
  readonly begun: Record<Scene, number> = {
    ...{ lesson: 0, cooking: 0, music: 0, shop: 0 },
    ...{ reading: 0, game: 0, care: 0, fitting: 0 },
  };

  /** the bedrolls of those who sleep without a bed, one group for each floor */
  private rolls = new THREE.Group();
  private rolled = "";
  constructor(
    private house: Inside,
    private mats: Stuffs,
  ) {
    this.here = new Crew(90, mats);
    this.out = new Crew(90, mats, { pale: true });
    this.group.add(this.here.group, this.out.group, this.rolls);
    this.sync();
  }
  /** Whoever has a tie to the house now. Those who stay go on with what they do. */
  sync() {
    // A change that took long (a big house, a busy computer) doesn't make a seen floor unseen for the step after it:
    // what was drawn and moved just before still counts as just drawn and moved (A34).
    const at = (this.stepAt = Life.clock());
    const [drawn, moved] = [at - this.drawnAt < 1000, at - this.movedAt < 1000];
    try {
      this.change();
    } finally {
      this.stepAt = null;
      if (drawn) this.drawnAt = Life.clock();
      if (moved) this.movedAt = Life.clock();
    }
  }
  private change() {
    const next = new Map<string, Mind>();
    const turned = this.night !== Inside.night; // everybody gets up, or goes to bed
    this.night = Inside.night;
    for (const id of [...this.homes.keys()]) if (!this.house.folk.some((f) => f.id === id)) this.homes.delete(id);
    for (const who of this.house.folk) {
      const was = this.minds.get(who.id);
      // To another floor while one of the two is seen: they finish what they do, walk to the stair and come out
      // of it on the other floor (`moveLeave`). On their way already: on to where they are now asked.
      if (was && was.folk === who.folk) {
        const from = was.who.floor;
        // The house stands still (nobody moves it, as with reduced motion): there at once, below.
        if (was.leave && this.still) was.leave = undefined;
        if (was.leave && !(was.leave.stage < 2 && who.floor === from)) {
          // On the stair already: out of it on the floor now asked, up or down (back where they came from too).
          was.leave.who = who;
          next.set(who.id, was);
          continue;
        }
        // Asked back to their own floor before they reached the stair: they stay, or walk back from where they are.
        const back = was.leave?.stage === 1;
        was.leave = undefined;
        if (back) {
          next.set(who.id, this.born(who));
          continue;
        }
        if (from !== who.floor && (this.seen(from) || this.seen(who.floor))) {
          was.leave = { who, start: this.t + dice(was.dice + who.floor * 3.1) * SPREAD, stage: 0, until: 0, tries: 0, next: 0 };
          next.set(who.id, was);
          continue;
        }
      }
      const same =
        was &&
        was.who.floor === who.floor &&
        was.folk === who.folk &&
        was.sleeps === who.asleep &&
        !turned;
      if (was && same) {
        was.who = who;
        next.set(who.id, was);
        continue;
      }
      next.set(who.id, this.born(who));
    }
    // Who is gone breaks off what was done together.
    for (const d of this.doings)
      if (
        next.get(d.lead.who.id) !== d.lead ||
        d.joins.some((j) => next.get(j.who.id) !== j)
      )
        d.until = 0;
    this.toBed([...next.values()]);
    // Nobody is in bed, or up, at one blow: they walk or fly there from where they were.
    for (const m of next.values()) {
      const old = this.minds.get(m.who.id);
      if (old && old !== m && old.who.floor === m.who.floor && old.folk === m.folk)
        this.goFrom(m, old);
    }
    for (const m of next.values())
      if (m.with && next.get(m.with.who.id) !== m.with) {
        m.with = null;
        if (!m.path) m.until = Math.min(m.until, m.t + 1);
      }
    this.minds = next;
    this.end(true);
  }
  /** where each fairy has her place, so that no two have one place */
  private homes = new Map<string, { key: string; at: P2; y: number; floor: number }>();
  private born(who: Seated): Mind {
    const folk = who.folk;
    const shape = shapeOf(who.id, {
      folk,
      agent: who.tie === "visits" && !who.citizen,
      keeper: who.tie === "keeps",
      ...(who.life && { life: who.life }),
      ...(who.build && { build: who.build }),
      ...(who.sex && { sex: who.sex }),
      ...(who.trade && { trade: who.trade }),
    });
    const body = sizeOf(shape, SIZE);
    const s = this.house.storeys[who.floor];
    const at: P2 = [who.at.x, who.at.z];
    const y = who.at.y - s.y;
    const near = this.of(s).find(
      (x) =>
        x.kind === "stand" &&
        x.who.includes(folk) &&
        Math.hypot(x.stand[0] - at[0], x.stand[1] - at[1]) < 0.8,
    );
    const base = { key: `home ${who.id}`, stand: at, at, face: who.face };
    let home: Spot =
      who.works && near && y < 0.05
        ? { ...near, ...base }
        : {
            ...{ ...base, kind: "stand", y: Math.max(0, y), who: [folk] },
            deeds: who.works ? ["sweep", "dust", "talk"] : ["idle", "talk", "read"],
          };
    // A fairy is not at home on the floor: she has a shelf or the top of something.
    if (FLIES[folk] && home.kind === "stand") {
      // Her own: nobody else's, and a wing's breadth from every other fairy's.
      const theirs = [...this.homes.values()].filter((h) => h.floor === who.floor);
      const up = this.nearest(
        s,
        at,
        (x) =>
          x.who.includes(folk) &&
          x.kind !== "nest" &&
          theirs.every((h) => h.key !== x.key && (Math.hypot(h.at[0] - x.at[0], h.at[1] - x.at[1]) > WING || Math.abs(h.y - x.y) > 0.6)),
      );
      if (up) home = up;
    }
    if (FLIES[folk]) this.homes.set(who.id, { key: home.key, at: home.at, y: home.y, floor: who.floor });
    const seed = shape.seed;
    const mood = moodOf(who.doing);
    const deeds = !mood ? home.deeds : home.kind === "stand" ? MOODS[mood].standing : MOODS[mood].deeds;
    const deed = deeds[seed % deeds.length];
    const m: Mind = {
      ...{ who, folk, shape, tall: body.tall, knee: body.seat, wide: body.wide / 2 },
      thigh: shape.build.thigh * SIZE * shape.tall,
      walked: 0,
      ...{ home, now: home, deed, at: new THREE.Vector3(), face: home.face },
      ...{ t: 9, until: 10 + dice(seed + 1) * 9, path: null, next: null },
      ...{ cycle: 0, holds: null, with: null, scene: null, sleeps: false },
      ...{ from: new THREE.Vector3(), dice: seed },
      was: undefined as unknown as Pose,
      pose: undefined as unknown as Pose,
    };
    m.at.copy(this.placeOf(s, home, m, deed));
    m.from.copy(m.at);
    m.was = m.pose = this.posed(m);
    return m;
  }
  /** Where somebody is now: the floor under them, or for a fairy who perches or flies her hips or toes. */
  where(id: string): THREE.Vector3 | null {
    return this.minds.get(id)?.at ?? null;
  }
  /** How tall somebody is, standing, in room units; for the label over the head. */
  tallOf(id: string): number | null {
    return this.minds.get(id)?.tall ?? null;
  }
  // ── what there is to do on a floor ─────────────────────────────────
  /** Everything to do on a floor, by whom, and only where one can get to. */
  of(s: Storey): Spot[] {
    const known = this.spots.get(s);
    if (known) return known;
    const out: Spot[] = [];
    const tables = s.things.filter((t) => /table|desk|counter/.test(t.name));
    for (const t of s.things) out.push(...this.spotsAt(s, t, tables));
    // The head and the foot of the stairs: what goes to another floor is handed on there.
    const i = this.house.storeys.indexOf(s);
    const holes = [...(this.house.stairs[i] ?? []), ...(this.house.stairs[i - 1] ?? [])];
    holes.forEach(([x, z], n) => {
      let best: P2 | null = null;
      let least = 2.4;
      s.grid.each((p, q, k) => {
        const d = Math.hypot(p - x, q - z);
        if (s.grid.ok[k] && d < least) [least, best] = [d, [p, q]];
      });
      const at = best as P2 | null;
      if (!at) return;
      out.push({
        ...{ key: `stairs ${n}`, thing: "stairs", stand: at, at, y: 0, kind: "stand" },
        ...{ face: Math.atan2(x - at[0], z - at[1]), who: WALKERS, deeds: ["pack", "take"] },
      });
    });
    this.spots.set(s, out);
    return out;
  }
  private spotsAt(s: Storey, t: Thing, tables: Thing[]): Spot[] {
    const out: Spot[] = [];
    const use = USES[t.name];
    const seat = SEATS[t.name];
    const rest = RESTS[t.name];
    const [x, , z] = t.at;
    const [bx, by, bz] = [t.box[1][0] - t.box[0][0], t.box[1][1], t.box[1][2] - t.box[0][2]];
    const mid: P2 = [(t.box[0][0] + t.box[1][0]) / 2, (t.box[0][2] + t.box[1][2]) / 2];
    const half = (a: number) => (Math.abs(Math.sin(a)) * bx + Math.abs(Math.cos(a)) * bz) / 2;
    const k = /^\d+\//.test(t.key) ? (s.rooms[parseInt(t.key)]?.size ?? 1) : 1;
    /** The free square nearest to where one would stand on that side of it. */
    const beside = (a: number, most: number): P2 | null => {
      const deep = half(a);
      const want: P2 = [mid[0] + Math.sin(a) * (deep + 0.38), mid[1] + Math.cos(a) * (deep + 0.38)];
      let best: P2 | null = null;
      let least = most;
      s.grid.each((p, q, n) => {
        const d = Math.hypot(p - want[0], q - want[1]);
        if (s.grid.ok[n] && d < least) [least, best] = [d, [p, q]];
      });
      return best;
    };
    const fairy = FAIRY;
    /** room over a top at that height, under what hangs over it, where she will be and round it */
    const roof = (y: number, at: P2 = mid) => Math.min(this.roofAt(s, mid, y + 0.02), this.roofAt(s, at, y + 0.02));
    // Beds, and the nests and the little beds of fairies.
    if (rest) {
      if (rest.who.includes("fairy")) {
        // In a nest, round; on her shelf along it.
        const nest = t.name === "fairy nest";
        const y = nest ? t.box[0][1] + 0.1 : t.box[0][1] + 0.32;
        out.push({
          ...{ key: `${t.key}/rest`, thing: t.name, stand: mid, at: mid, y, face: t.face + (nest ? 0 : Math.PI / 2) },
          ...{ kind: "nest", who: WINGS, deeds: ["sleep"], room: nest ? 0.4 : 0.38 },
        });
      } else {
        const stand = [t.face + Math.PI / 2, t.face - Math.PI / 2, t.face]
          .map((a) => beside(a, 0.6))
          .find(Boolean);
        if (stand)
          out.push({
            ...{ key: t.key, thing: t.name, stand, at: mid, y: rest.high * k, face: t.face },
            ...{ kind: "bed", who: rest.who, deeds: ["sleep"], room: half(t.face) },
          });
      }
    }
    if (seat) {
      const stand = [t.face, t.face + 1.2, t.face - 1.2].map((a) => beside(a, 0.55)).find(Boolean);
      const [dx, dz] = [Math.sin(t.face), Math.cos(t.face)];
      const table = tables.find((o) => {
        const [a, b] = [o.at[0] - x, o.at[2] - z];
        return a * dx + b * dz > 0.3 && Math.hypot(a, b) < 1.7;
      });
      if (stand)
        out.push({
          ...{ key: t.key, thing: t.name, stand, at: [x, z], face: t.face, kind: "seat" },
          // Seats keep their height in a narrow room (`furniture.ts`); a bench or a stool is as high as its top.
          ...{ y: STOOLS.has(t.name) ? by : Math.min(seat[0], by), room: seat[1] * k, who: WALKERS },
          deeds: table ? ["eat", "drink", "read", "write", "talk"] : ["lounge", "read", "doze", "talk"],
          ...(table && { table: table.key, high: 0.87 * k }),
        });
    }
    // On the back of a chair, or the arm of an armchair, a fairy sits with her legs hanging.
    if (seat && (t.name === "chair" || t.name === "armchair")) {
      const back: P2 = [mid[0] - Math.sin(t.face) * (half(t.face) - 0.05), mid[1] - Math.cos(t.face) * (half(t.face) - 0.05)];
      if (by + fairy + 0.05 < this.roofAt(s, back, by + 0.02))
        out.push({
          ...{ key: `${t.key}/back`, thing: t.name, stand: back, at: back, y: by, face: t.face },
          ...{ kind: "perch", who: WINGS, deeds: ["perch", "talk", "listen"] },
        });
    }
    // On the mantel over the fire, out of its heat.
    const mantel: P2 = [mid[0] + Math.sin(t.face) * (half(t.face) - 0.12), mid[1] + Math.cos(t.face) * (half(t.face) - 0.12)];
    if (t.name === "fireplace" && by + fairy + 0.05 < roof(by, mantel) && over(t, mantel, -0.05)) {
      const at = mantel;
      out.push({
        ...{ key: `${t.key}/mantel`, thing: "mantel", stand: at, at, y: by, face: t.face },
        ...{ kind: "perch", who: WINGS, deeds: ["perch", "talk", "read"] },
      });
    }
    if (!use) return out;
    // Who walks stands before it, and before a counter also behind it.
    const walkers = (use.who ?? WALKERS).filter((f) => f !== "fairy");
    if (walkers.length && !use.perch) {
      const sides = use.round ? [0, 1, 3, 2].map((n) => t.face + (n * Math.PI) / 2) : [t.face];
      const stand = sides.map((a) => beside(a, use.round ? 0.55 : 0.7)).find(Boolean);
      if (stand) out.push(this.before(t, use, stand, walkers, k));
      if (use.scene === "shop") {
        const back = beside(t.face + Math.PI, 0.7);
        if (back) out.push({ ...this.before(t, use, back, walkers, k), key: `${t.key}/behind`, behind: true });
      }
    }
    // Who has wings works on its top, or before its upper drawers, and keeps away from the fire.
    if (FIRE.has(t.name)) return out;
    const front = (out: number): P2 => [
      mid[0] + Math.sin(t.face) * out,
      mid[1] + Math.cos(t.face) * out,
    ];
    const deeds = use.deeds.filter((d) => !["sweep", "stoke", "hammer", "crank", "grind"].includes(d));
    if (use.perch) {
      const y = t.name === "fairy shelf" ? t.box[0][1] + 0.27 : by;
      if (y + fairy + 0.05 < roof(y, front(0.02)))
        out.push({
          ...{ key: `${t.key}/perch`, thing: t.name, stand: mid, at: front(0.02), y, face: t.face },
          ...{ kind: "perch", who: WINGS, deeds: use.deeds, use },
        });
      return out;
    }
    if (TALL_THINGS.has(t.name)) {
      // Before the top drawer, in the air; and on the very top, where there is room under the ceiling.
      const at = front(half(t.face) + 0.3);
      // Over whatever stands before it, and under what hangs there.
      const y = Math.max(0.6, by - fairy - 0.15, this.topAt(s, at) + 0.05);
      if (y + fairy + 0.05 < this.roofAt(s, at))
        out.push({
          ...{ key: `${t.key}/air`, thing: t.name, stand: at, at, y, face: t.face + Math.PI },
          ...{ kind: "air", who: WINGS, deeds: ["hover", ...(deeds.length ? deeds : ["dust" as Deed])], use },
        });
      if (by + fairy + 0.05 < roof(by, front(half(t.face) - 0.12)))
        out.push({
          ...{ key: `${t.key}/top`, thing: t.name, stand: mid, at: front(half(t.face) - 0.12), y: by },
          ...{ face: t.face, kind: "perch", who: WINGS, deeds: ["perch", "dust", "read"], use },
        });
      return out;
    }
    // A top to stand or sit on: a table, a desk, a counter, the scales. Not a pot plant or a sack. A long one has a
    // place at each end, a wing's breadth and more apart.
    if (by > 0.45 && by < 1.5 && Math.min(bx, bz) > 0.45 && deeds.length) {
      const along = Math.abs(Math.cos(t.face)) * bx + Math.abs(Math.sin(t.face)) * bz;
      const [sx, sz] = [Math.cos(t.face), -Math.sin(t.face)];
      const ends = along > 1.3 ? [-(along / 2 - 0.3), along / 2 - 0.3] : [0];
      ends.forEach((o, n) => {
        const f = front(half(t.face) - 0.14);
        let at: P2 = [f[0] + sx * o, f[1] + sz * o];
        // Over the thing itself: a table that stands askew has less top than its box, so toward its middle.
        for (let k = 0; k < 3 && !over(t, at, -0.15); k++) at = [(at[0] + mid[0]) / 2, (at[1] + mid[1]) / 2];
        if (!over(t, at, -0.15)) return;
        if (n && Math.hypot(at[0] - out[out.length - 1].at[0], at[1] - out[out.length - 1].at[1]) < WING + 0.1) return;
        if (by + fairy + 0.05 < roof(by, at))
          out.push({
            ...{ key: `${t.key}/on${n || ""}`, thing: t.name, stand: mid, at, y: by },
            ...{ face: t.face, kind: "perch", who: WINGS, deeds: [...deeds, "perch"], use },
          });
      });
    }
    return out;
  }
  private before(t: Thing, use: Use, stand: P2, who: readonly Folk[], k: number): Spot {
    const [x, , z] = t.at;
    const [dx, dz] = [Math.sin(t.face), Math.cos(t.face)];
    const mid: P2 = use.round
      ? [(t.box[0][0] + t.box[1][0]) / 2, (t.box[0][2] + t.box[1][2]) / 2]
      : [
          stand[0] - dx * ((stand[0] - x) * dx + (stand[1] - z) * dz),
          stand[1] - dz * ((stand[0] - x) * dx + (stand[1] - z) * dz),
        ];
    return {
      ...{ key: t.key, thing: t.name, stand, at: stand, y: 0, kind: "stand", use, who },
      face: Math.atan2(mid[0] - stand[0], mid[1] - stand[1]),
      high: (use.high ?? Math.min(1.2, t.box[1][1] * 0.8)) * k,
      far: Math.hypot(mid[0] - stand[0], mid[1] - stand[1]),
      deeds: use.deeds,
    };
  }
  /**
   * How high one may be over a point before touching the ceiling, or what hangs or is fixed over `from`: a lamp, a
   * nest, a fairy's shelf. A rug is never in the way, nor what the thing itself is.
   */
  roofAt(s: Storey, at: P2, from = 1.2, by = 0.25): number {
    let roof = s.open ? 9 : s.h;
    for (const t of s.things)
      if (t.box[0][1] > from && over(t, at, by)) roof = Math.min(roof, t.box[0][1]);
    return roof;
  }
  /** How high what begins under `from` reaches over a point: a table, a wardrobe, or the shelf one stands on. */
  topAt(s: Storey, at: P2, from = 1.2, by = 0.2): number {
    let top = 0;
    for (const t of s.things)
      if (t.box[0][1] <= from && over(t, at, by)) top = Math.max(top, t.box[1][1]);
    return top;
  }
  private nearest(s: Storey, at: P2, ok: (x: Spot) => boolean) {
    let best: Spot | null = null;
    let least = Infinity;
    for (const x of this.of(s)) {
      const d = Math.hypot(x.at[0] - at[0], x.at[1] - at[1]);
      if (ok(x) && d < least) [best, least] = [x, d];
    }
    return best;
  }
  /**
   * Where `at` is at a spot: the floor under somebody who stands, sits or lies there; for a seat as far forward as
   * their knees are over its edge, or the shins would be in the wood; on an edge the hips of a fairy; in the air
   * her toes.
   */
  private placeOf(s: Storey, o: Spot, m: Pick<Mind, "knee" | "thigh" | "tall">, deed: Deed = o.deeds[0]) {
    const rest = restOf(o, deed);
    let [x, z] = o.at;
    const [dx, dz] = [Math.sin(o.face), Math.cos(o.face)];
    // Who is taller than a human, in a long robe, steps back from what they work at, where there is floor.
    if (rest === "stand" && o.kind === "stand" && o.use) {
      const by = Math.min(0.2, Math.max(0, (m.tall - 1.72) * 0.4));
      if (by && s.grid.free(x - dx * by, z - dz * by)) [x, z] = [x - dx * by, z - dz * by];
    }
    if (rest === "sit") {
      const out = Math.max(0.03, (o.room ?? 0.2) - m.thigh * 0.85);
      [x, z] = [x + dx * out, z + dz * out];
    }
    if (rest === "edge") [x, z] = [x + dx * 0.12, z + dz * 0.12];
    const y = o.kind === "perch" || o.kind === "air" || o.kind === "nest" ? o.y : 0;
    return new THREE.Vector3(x, s.y + y, z);
  }
  // ── sleep ──────────────────────────────────────────────────────────
  /** Everybody who sleeps now lies in a bed or a nest that fits, or on a blanket beside it. */
  private toBed(all: Mind[]) {
    this.house.storeys.forEach((s, floor) => {
      const taken = new Set(all.filter((m) => m.sleeps).map((m) => m.home.key));
      const lying: P2[] = all.filter((m) => m.sleeps && m.who.floor === floor && m.home.key.startsWith("blanket")).map((m) => m.home.at);
      // (Who is on the way to another floor goes to bed there, if at all.)
      const tired = all
        .filter((m) => m.who.floor === floor && m.who.asleep && !m.sleeps && !m.leave)
        .sort((a, b) => b.tall - a.tall); // the long ones have the least choice
      for (const m of tired) {
        const bed = this.of(s).find(
          (x) => (x.kind === "bed" || x.kind === "nest") && !taken.has(x.key) && this.suits(m, x),
        );
        // A fairy curls up high, on the top of something, and never on the floor.
        const high =
          !bed && FLIES[m.folk]
            ? (this.of(s).find((x) => x.kind === "perch" && x.key.endsWith("/top") && !taken.has(`${x.key}/sleep`)) ??
              this.of(s).find((x) => x.kind === "perch" && /\/on\d?$/.test(x.key) && !taken.has(`${x.key}/sleep`)))
            : null;
        const spot: Spot =
          bed ??
          (high
            ? { ...high, key: `${high.key}/sleep`, kind: "nest", deeds: ["sleep"], room: 0.38, face: high.face + Math.PI / 2 }
            : this.blanket(m, s, lying));
        if (!bed && !high) lying.push(spot.at);
        taken.add(spot.key);
        m.sleeps = true;
        m.home = m.now = spot;
        m.deed = "sleep";
        m.scene = null;
        m.at.copy(this.placeOf(s, spot, m, "sleep"));
        m.from.copy(m.at);
        m.face = spot.face;
        m.was = m.pose = this.posed(m);
      }
    });
  }
  /** A bedroll on the floor where no bed is left: as long as its sleeper, on free floor, and away from the others. */
  private blanket(m: Mind, s: Storey, lying: readonly P2[]): Spot {
    const half = (m.tall * 0.95) / 2;
    const [x0, z0] = m.home.stand;
    let best: { at: P2; face: number } | null = null;
    let least = Infinity;
    s.grid.each((x, z, n) => {
      if (!s.grid.ok[n]) return;
      const d = Math.hypot(x - x0, z - z0);
      if (d >= least || lying.some((o) => Math.hypot(o[0] - x, o[1] - z) < 1)) return;
      for (let a = 0; a < 4; a++) {
        const face = (a * Math.PI) / 4;
        const [u, v] = [Math.sin(face), Math.cos(face)];
        if ([-1, -0.5, 0, 0.5, 1].every((f) => s.grid.free(x + u * half * f, z + v * half * f))) {
          [best, least] = [{ at: [x, z], face }, d];
          return;
        }
      }
    });
    const found = best as { at: P2; face: number } | null;
    const at: P2 = found?.at ?? [x0, z0];
    return {
      ...{ key: `blanket ${m.who.id}`, thing: "bedroll", stand: at, at, y: 0.05, face: found?.face ?? m.home.face },
      ...{ kind: "bed", who: [m.folk], deeds: ["sleep"], room: half + 0.05 },
    };
  }
  /** Whether somebody fits it: a bed as long as its sleeper, a nest only for whoever has wings. */
  suits(m: Pick<Mind, "folk" | "tall">, o: Spot) {
    if (!o.who.includes(m.folk)) return false;
    if (o.kind === "bed") return m.tall * 0.95 < (o.room ?? 1) * 2 + 0.02;
    if (o.kind === "nest") return m.tall < (o.room ?? 0.3) * 2 + 0.25;
    return true;
  }
  /** Lets somebody go from where they were to where they shall be now. */
  private goFrom(m: Mind, old: Mind) {
    m.at.copy(old.at);
    m.face = old.face;
    m.pose = old.pose;
    const to = m.home;
    // On the way when the hour changed: where they are now, in the air if they fly (not at the height they left).
    const s = this.house.storeys[m.who.floor];
    m.now = old.path
      ? {
          ...old.now,
          ...{ at: [old.at.x, old.at.z] as P2, stand: [old.at.x, old.at.z] as P2 },
          ...(FLIES[m.folk] ? { kind: "air" as const, y: old.at.y - s.y } : { kind: "stand" as const, y: 0 }),
        }
      : old.now;
    this.begin(m, old.path ? "idle" : old.deed, 0);
    if (!this.send(m, to, true)) {
      // No way there now: while the floor is seen they stay and try again; nobody sees it, they are there.
      if (this.seen(m.who.floor)) {
        m.until = 999;
        m.retry = this.t + 2;
        return;
      }
      this.putAt(m, to);
    }
  }
  /** Puts somebody at a spot at once: only where nobody sees it. */
  private putAt(m: Mind, to: Spot) {
    m.now = to;
    m.deed = m.sleeps ? "sleep" : to.deeds[0];
    m.at.copy(this.placeOf(this.house.storeys[m.who.floor], to, m, m.deed));
    m.from.copy(m.at);
    m.until = this.long(m, m.deed);
    m.retry = undefined;
  }
  // ── to another floor ───────────────────────────────────────────────
  /** Which floor is looked at, up to and with; when it was last drawn and last moved, by the clock (ms). */
  private top = -1;
  private drawnAt = -Infinity;
  private movedAt = -Infinity;
  /** when the step or the change of the hour now being worked out began, by the clock; null between them */
  private stepAt: number | null = null;
  /** whether `move` came since the last picture; none since the one before: the house stands still */
  private moved = false;
  private still = false;
  /** The clock seen and still are measured by: the page's own; checks may set their own. */
  static clock = () => performance.now();
  /** For checks: false puts everybody where the hour asks at once, as before 28 Dec (A33), to show the check finds it. */
  static walkFloors = true;
  /**
   * Whether a floor is on the picture now: drawn and moved within the last second by the clock. A house nobody
   * draws or moves, and one that is drawn but stands still (reduced motion), is seen by nobody walking in it.
   */
  seen(floor: number) {
    // Within one step or one change of the hour, from when it began: a slow picture is still a picture.
    const now = this.stepAt ?? Life.clock();
    return Life.walkFloors && !this.still && floor <= this.top && now - this.drawnAt < 1000 && now - this.movedAt < 1000;
  }
  /** Says which floors are looked at (as `draw` does), for checks that don't draw. */
  look(top: number) {
    this.top = top;
    this.drawnAt = Life.clock();
    // Two pictures and no step between them: it stands still. Whoever is on the way to a new place is there.
    if (!this.moved && !this.still) {
      this.still = true;
      this.finishAll();
    }
    this.moved = false;
  }
  /** Everybody on their way to another floor or a new place is there at once (nobody sees them walk). */
  private finishAll() {
    for (const m of [...this.minds.values()]) {
      if (m.leave) this.arrive(m, null);
      else if (m.retry !== undefined) this.putAt(m, m.home);
    }
  }
  /** How many ways were looked for this picture over the house: at most `SEARCHES`, the rest next picture. */
  private searched = 0;
  /** turns of `move`, for serving each group in turn */
  private turn = 0;
  /**
   * Where one leaves floor `f` by a stair towards floor `to`, or comes out on it from there: the stair's middle,
   * and a point at its edge on free floor from which `ok` finds a way (nearest to `near` first).
   */
  private doorsOf(f: number, to: number, near: P2): { mid: P2; door: P2 }[] {
    const st = this.house.stairs;
    const mids = to > f ? (st[f] ?? []) : (st[f - 1] ?? []);
    const s = this.house.storeys[f];
    const doors: { mid: P2; door: P2; d: number }[] = [];
    for (const mid of mids)
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const door: P2 = [mid[0] + Math.sin(a) * (STAIR + 0.9), mid[1] + Math.cos(a) * (STAIR + 0.9)];
        if (s.grid.free(door[0], door[1])) doors.push({ mid, door, d: Math.hypot(door[0] - near[0], door[1] - near[1]) });
      }
    return doors.sort((a, b) => a.d - b.d);
  }
  /**
   * The first of `doors` from `l.next` on that `ok` finds a way from, as far as this picture's searches go
   * (`SEARCHES` over the house): the next picture goes on from there. "none" when every door was tried.
   */
  private tryDoors<T extends { door: P2 }>(doors: T[], l: NonNullable<Mind["leave"]>, ok: (door: P2) => boolean): T | "later" | "none" {
    while (l.next < doors.length) {
      if (this.searched >= SEARCHES) return "later";
      this.searched++;
      const d = doors[l.next];
      if (ok(d.door)) return d;
      l.next++;
    }
    l.next = 0;
    return "none";
  }
  /** A spot to stand at one moment: on the way into or out of a stair. */
  private standAt(m: Mind, at: P2, face: number): Spot {
    return { key: `stair ${m.who.id}`, stand: at, at, y: 0, face, kind: "stand", who: [m.folk], deeds: ["idle"] };
  }
  /** One step of somebody's way to another floor: see `Mind.leave`. */
  private moveLeave(m: Mind) {
    const l = m.leave!;
    const [from, to] = [m.who.floor, l.who.floor];
    const seen = this.seen(from) || this.seen(to);
    // Nobody sees either floor: they are there, wherever they were on the way.
    if (!seen) return this.arrive(m, null);
    if (l.stage === 0) {
      // They finish the way they are on first.
      if (this.t < l.start || m.path) return;
      const s = this.house.storeys[from];
      // A floor no stair comes onto (reached some other way): they don't set off while it is seen; they wait.
      const st = this.house.stairs;
      if (!(st[to] ?? []).length && !(st[to - 1] ?? []).length) {
        l.tries++;
        l.start = this.t + 2;
        return;
      }
      // The nearest door of a stair there is a way to, on foot or flying.
      let path: THREE.Vector3[] | null = null;
      const got = this.tryDoors(this.doorsOf(from, to, [m.at.x, m.at.z]), l, (door) => !!(path = this.wayTo(m, this.standAt(m, door, 0))));
      if (got === "later") return;
      if (got === "none" || !path) {
        l.tries++;
        l.start = this.t + 2;
        return;
      }
      this.part(m);
      const into = new THREE.Vector3(got.mid[0] + (got.door[0] - got.mid[0]) * 0.45, s.y, got.mid[1] + (got.door[1] - got.mid[1]) * 0.45);
      m.path = [...(path as THREE.Vector3[]), into];
      m.next = this.standAt(m, [into.x, into.z], Math.atan2(got.mid[0] - into.x, got.mid[1] - into.z));
      this.begin(m, FLIES[m.folk] ? "hover" : "idle", 0);
      m.holds = null;
      m.sleeps = false;
      l.stair = { mid: got.mid, door: got.door };
      l.next = 0;
      l.stage = 1;
      return;
    }
    if (l.stage === 1) {
      if (m.path) return;
      l.stage = 2;
      l.until = this.t + STAIR_SECS * Math.max(1, Math.abs(to - from));
      l.out = l.until;
      return;
    }
    // Their time on the stair is up: out on the new floor; 8 s after that out of the nearest door whatever the
    // searches, and they wait there in sight.
    if (this.t >= l.until) this.arrive(m, [m.at.x, m.at.z], this.t >= (l.out ?? l.until) + OUT_AFTER);
  }
  /** What somebody did with others ends: the one they talked with and the group they were in let them go. */
  private part(m: Mind) {
    if (m.with) m.with = m.with.with = null;
    if (m.scene) m.scene.until = 0;
  }
  /**
   * Somebody comes onto their new floor: out of the stair there and on to their place, or (nobody sees it)
   * straight there. Back to the floor they left: out of the stair they went into. No way on from the stair: out
   * of it all the same, where they wait in sight and try again (`retry`).
   */
  private arrive(old: Mind, near: P2 | null, force = false) {
    const l = old.leave!;
    const who = l.who;
    const s = this.house.storeys[who.floor];
    let door: { mid: P2; door: P2 } | null = null;
    if (near && this.seen(who.floor)) {
      const n0 = this.born(who);
      if (who.floor === old.who.floor) door = l.stair ?? null;
      else {
        const end = this.placeOf(s, n0.home, n0, n0.home.deeds[0]);
        // Out of the stair that comes from where they were; on a floor whose stair that way is in another part of
        // the house, out of the one that goes on.
        let doors = this.doorsOf(who.floor, old.who.floor, near);
        if (!doors.length) doors = this.doorsOf(who.floor, old.who.floor > who.floor ? -1 : who.floor + 1, near);
        const got = force
          ? "none"
          : this.tryDoors(doors, l, (d) =>
              FLIES[n0.folk] ? !!this.flight(s, new THREE.Vector3(d[0], s.y, d[1]), end, n0.tall) : !!way(s.grid, d, n0.home.stand),
            );
        if (got === "later") return;
        // No way from any door: out of the nearest all the same, and they wait there in sight.
        door = got === "none" ? (doors[0] ?? null) : got;
        if (got === "none") l.tries++;
      }
      // No stair at all on that floor: three tries, then there at once rather than hidden for ever.
      if (!door && l.tries < 3) {
        l.tries++;
        l.until = this.t + 2;
        return;
      }
    }
    this.part(old);
    const n = this.born(who);
    const all = [...this.minds.values()].filter((x) => x !== old);
    this.toBed([...all, n]);
    if (door) {
      const out = new THREE.Vector3(door.mid[0] + (door.door[0] - door.mid[0]) * 0.45, s.y, door.mid[1] + (door.door[1] - door.mid[1]) * 0.45);
      n.at.copy(out);
      n.from.copy(out);
      n.face = Math.atan2(door.door[0] - out.x, door.door[1] - out.z);
      n.now = this.standAt(n, [out.x, out.z], n.face);
      const sleeps = n.sleeps;
      n.deed = "idle";
      n.sleeps = false;
      n.was = n.pose = this.posed(n);
      n.sleeps = sleeps;
      if (this.searched >= SEARCHES || !this.send(n, n.home, true)) {
        n.until = 999;
        n.retry = this.t + 2;
      } else this.searched++;
    }
    this.minds.set(who.id, n);
  }
  // ── moving ─────────────────────────────────────────────────────────
  private some<T>(m: Mind, list: readonly T[]): T {
    return list[Math.floor(this.die(m) * list.length) % list.length];
  }
  private die(m: Mind) {
    return dice((m.dice += 1.37));
  }
  private posed(m: Mind): Pose {
    const o = m.now;
    const rest = restOf(o, m.deed);
    // A seat or a bed is so high over the floor under them; a nest is what they lie on.
    const seat = rest === "sit" || rest === "lie" ? (o.kind === "nest" ? 0.03 : o.y) : undefined;
    return poseOf(m.shape, m.deed, m.t + m.shape.seed, rest, {
      ...{ high: o.high, far: o.far, seat, thing: o.thing },
    });
  }
  private begin(m: Mind, deed: Deed, long: number) {
    m.was = m.pose;
    m.from.copy(m.at);
    m.deed = deed;
    m.t = 0;
    m.until = long;
  }
  /** How long one does it. Nobody gets into bed for five seconds. */
  private long(m: Mind, deed: Deed) {
    if (deed === "sleep") return 30 + this.die(m) * 30;
    if (deed === "soak" || deed === "doze") return 14 + this.die(m) * 10;
    return 8 + this.die(m) * 12;
  }
  /** The way there: on foot over the floor's grid, or, with wings, up, over what stands and down again. */
  private wayTo(m: Mind, to: Spot): THREE.Vector3[] | null {
    const s = this.house.storeys[m.who.floor];
    const end = this.placeOf(s, to, m, to.deeds[0]);
    if (!FLIES[m.folk]) {
      const from: P2 = m.now.kind === "stand" || m.now.kind === "seat" || m.now.kind === "bed"
        ? m.now.stand
        : [m.at.x, m.at.z];
      const path = way(s.grid, from, to.stand);
      if (!path || path.length < 2) return null;
      const pts = [...path.slice(1, -1), to.stand].map(([x, z]) => new THREE.Vector3(x, s.y, z));
      // Into the chair, or the bed, from where one stood before it.
      if (to.kind !== "stand") pts.push(end);
      return pts;
    }
    return this.flight(s, m.at, end, m.tall);
  }
  /**
   * Up from here, across under the ceiling and over all that stands, and down there. Where something tall stands
   * under something that hangs on the straight way, she goes round it by a point to one side.
   */
  flight(s: Storey, a: THREE.Vector3, b: THREE.Vector3, tall: number): THREE.Vector3[] | null {
    const [ya, yb] = [a.y - s.y, b.y - s.y];
    const straight = this.cruise(s, [[a.x, a.z], [b.x, b.z]], ya, yb, tall);
    const via = (high: number, mid: P2[]) => [
      new THREE.Vector3(a.x, s.y + high, a.z),
      ...mid.map(([x, z]) => new THREE.Vector3(x, s.y + high, z)),
      new THREE.Vector3(b.x, s.y + high, b.z),
      b.clone(),
    ];
    if (straight !== null) return via(straight, []);
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const long = Math.hypot(dx, dz) || 1;
    const inside = (w: P2) => s.outline.some((o) => depth(o, w[0], w[1]) > 0.4);
    for (const side of [1.2, -1.2, 2.4, -2.4, 3.6, -3.6]) {
      const w: P2 = [(a.x + b.x) / 2 - (dz / long) * side, (a.z + b.z) / 2 + (dx / long) * side];
      if (!inside(w)) continue;
      const high = this.cruise(s, [[a.x, a.z], w, [b.x, b.z]], ya, yb, tall);
      if (high !== null) return via(high, [w]);
    }
    // Round a corner: out from where she is, then along, then in.
    for (const side of [1.5, -1.5, 3, -3])
      for (const f of [0.25, 0.75]) {
        const w1: P2 = [a.x + dx * f * 0.5 - (dz / long) * side, a.z + dz * f * 0.5 + (dx / long) * side];
        const w2: P2 = [b.x - dx * f * 0.5 - (dz / long) * side, b.z - dz * f * 0.5 + (dx / long) * side];
        if (!inside(w1) || !inside(w2)) continue;
        const high = this.cruise(s, [[a.x, a.z], w1, w2, [b.x, b.z]], ya, yb, tall);
        if (high !== null) return via(high, [w1, w2]);
      }
    return null; // no room up there: she stays where she is
  }
  /** How high she can fly along a way of straight pieces, or null if nothing fits between what stands and what hangs. */
  private cruise(s: Storey, way: P2[], ya: number, yb: number, tall: number): number | null {
    let top = 0;
    let roof = s.open ? 9 : s.h;
    // What begins under where she starts or lands is flown over, and what hangs higher, under. Up from her
    // own shelf she goes straight, so what she stands on doesn't count there.
    const low = Math.max(1.2, ya + 0.05, yb + 0.05);
    // The shelf or the nest she leaves or goes to is no hindrance: she goes straight up from it, or down into it.
    const [a, b] = [way[0], way[way.length - 1]];
    const own = new Set(
      s.things.filter(
        (t) =>
          t.box[0][1] > 1.2 &&
          ((over(t, a, 0.05) && t.box[0][1] <= ya + 0.05) || (over(t, b, 0.05) && t.box[0][1] <= yb + 0.05)),
      ),
    );
    const all = way.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - way[i][0], p[1] - way[i][1]), 0);
    let gone = 0;
    for (let k = 1; k < way.length; k++) {
      const [p, q] = [way[k - 1], way[k]];
      const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
      for (let i = 0, n = Math.ceil(long / 0.15) + 1; i <= n; i++) {
        const f = i / n;
        const at: P2 = [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
        // Over each end she goes straight up or down: what is over her there must be over her whole way.
        const along = gone + long * f;
        const end = along < 0.3 ? ya : all - along < 0.3 ? yb : null;
        for (const t of s.things) {
          if (own.has(t)) continue;
          const bottom = t.box[0][1];
          const hangs = bottom > 1.2 && (bottom > low || (end !== null && bottom > end + 0.05));
          if (hangs) {
            if (over(t, at, 0.3)) roof = Math.min(roof, bottom);
          } else if (over(t, at, 0.25)) top = Math.max(top, t.box[1][1]);
        }
      }
      gone += long;
    }
    // Out of her own shelf or nest she goes up, and into one from above.
    const must = Math.max(top + 0.12, own.size ? Math.max(...[...own].map((t) => (over(t, a, 0.05) ? ya : yb))) : 0);
    const high = Math.min(roof - tall - 0.04, Math.max(top + 0.3, ya, yb, 1.2));
    return high < must ? null : high;
  }
  /** Puts somebody on the way to a spot. */
  private send(m: Mind, to: Spot, keep = false, near?: Mind): boolean {
    // A fairy doesn't go where another fairy is or goes, nearer than her wings reach, but to one she talks with.
    if (FLIES[m.folk] && to.kind !== "nest" && this.crowded(m, to, near)) return false;
    this.sought++;
    const path = this.wayTo(m, to);
    if (!path) return false;
    const gives = m.now.use?.gives;
    if (!keep) m.holds = gives && this.die(m) < 0.75 ? gives : null;
    m.path = path;
    m.next = to;
    this.begin(m, FLIES[m.folk] ? "hover" : "idle", 0);
    return true;
  }
  private crowded(m: Mind, to: Spot, but?: Mind) {
    for (const o of this.minds.values()) {
      if (o === m || o === but || !FLIES[o.folk] || o.who.floor !== m.who.floor || o.sleeps) continue;
      const there = o.next ?? o.now;
      const [dx, dz] = [there.at[0] - to.at[0], there.at[1] - to.at[1]];
      if (Math.hypot(dx, dz, there.y - to.y) < WING) return true;
    }
    return false;
  }
  /** What somebody does next, when one thing is done. */
  private decide(m: Mind) {
    if (m.with) {
      m.with.with = null;
      m.with = null;
    }
    const wait = () => {
      const deeds = m.scene ? this.castOf(m) : this.deedsAt(m, m.now);
      const deed = this.some(m, deeds);
      this.begin(m, deed, this.long(m, deed));
    };
    if (m.sleeps || m.scene || this.sought > 1) return wait();
    const s = this.house.storeys[m.who.floor];
    const others = [...this.minds.values()].filter((o) => o !== m && o.who.floor === m.who.floor);
    /** Nobody else is there, or on the way there. */
    const roomy = ({ at, y }: Pick<Spot, "at" | "y">, but?: Mind) =>
      others.every((o) => {
        const there = o.next ?? o.now;
        const gap = FLIES[m.folk] && FLIES[o.folk] ? WING + 0.05 : 0.12 + m.wide + o.wide;
        return (
          o === but ||
          Math.abs(there.y - y) > 0.6 ||
          Math.hypot(there.at[0] - at[0], there.at[1] - at[1]) > gap
        );
      });
    const luck = this.die(m);
    const other = luck < 0.25 && this.some(m, others.length ? others : [null]);
    if (other && !other.path && !other.with && !other.scene && !other.sleeps && !other.leave && other.who.here === m.who.here) {
      const near = this.besideOf(m, other, s);
      if (near && roomy(near, other) && this.send(m, near, false, other)) {
        m.with = other;
        other.with = m;
        other.until = Math.max(other.until, 999);
        return;
      }
    }
    const busy = new Set([...this.minds.values()].map((o) => (o.next ?? o.now).key));
    // What was carried away goes somewhere: to the thing it is for, or down the stairs.
    const carried = m.now.use?.to;
    const all = this.of(s).filter(
      (x) =>
        x.who.includes(m.folk) &&
        x.kind !== "bed" &&
        x.kind !== "nest" &&
        !x.behind &&
        !busy.has(x.key) &&
        roomy(x),
    );
    // What the rules say they do now leads the way: a meal at a table, a rest in a chair, work at the trade.
    const mood = moodOf(m.who.doing);
    // The best place for it first: a seat at a table for a meal, then any seat, then where one is.
    const fit = mood
      ? (all.filter((x) => MOODS[mood].where(x)).length
          ? all.filter((x) => MOODS[mood].where(x))
          : all.filter((x) => MOODS[mood].also(x)))
      : [];
    if (mood && !fit.length && luck > 0.15) return wait();
    const goal = carried
      ? carried.map((n) => all.filter((x) => x.thing === n)).find((l) => l.length)
      : null;
    const to =
      fit.length && luck > 0.15
        ? this.some(m, fit)
        : m.now !== m.home && (luck > 0.78 || !all.length) && roomy(m.home)
          ? m.home
          : goal?.length
            ? this.some(m, goal)
            : all.length
              ? this.some(m, all)
              : null;
    if (!to || !this.send(m, to)) wait();
  }
  /** What somebody does at a spot: what it is for, or, when the rules say they eat or rest, that. */
  private deedsAt(m: Mind, x: Spot): readonly Deed[] {
    const mood = moodOf(m.who.doing);
    if (!mood || x.kind === "bed" || x.kind === "nest") return x.deeds;
    // Standing, one eats from a bowl or rests on one's feet; sitting, at the table or in the chair.
    return x.kind === "stand" || x.kind === "air" ? MOODS[mood].standing : MOODS[mood].deeds;
  }
  /** A place next to somebody to talk with them: beside them on the floor, or, with wings, at their shoulder. */
  private besideOf(m: Mind, o: Mind, s: Storey): Spot | null {
    const [x, z] = [o.at.x, o.at.z];
    // Two fairies talk with their wings open: further apart than that.
    const gap = Math.max(0.44 + m.wide + o.wide, FLIES[m.folk] && FLIES[o.folk] ? WING + 0.1 : 0);
    for (let n = 0; n < 8; n++) {
      const a = o.face + (n % 2 ? -1 : 1) * Math.ceil(n / 2) * 0.75;
      const at: P2 = [x + Math.sin(a) * gap, z + Math.cos(a) * gap];
      const face = Math.atan2(x - at[0], z - at[1]);
      if (FLIES[m.folk]) {
        // At the height of their face, and not in what stands or hangs there.
        const y = Math.max(0.4, o.at.y - s.y + o.tall * 0.72 - m.tall * 0.6);
        if (this.topAt(s, at) > y - 0.05 || this.roofAt(s, at) < y + m.tall + 0.05) continue;
        return {
          ...{ key: `by ${o.who.id}`, stand: at, at, y, face, kind: "air", who: [m.folk] },
          deeds: ["talk", "laugh", "hover"],
        };
      }
      if (!s.grid.free(...at)) continue;
      return {
        ...{ key: `by ${o.who.id}`, stand: at, at, y: 0, face, kind: "stand", who: [m.folk] },
        deeds: ["talk", "laugh", "talk"],
      };
    }
    return null;
  }
  // ── together ───────────────────────────────────────────────────────
  /** What somebody does in what is done together now. */
  private castOf(m: Mind): readonly Deed[] {
    const d = m.scene!;
    const c = SCENES[d.kind];
    if (m === d.lead) return c.lead;
    return m.now.kind === "seat" ? (c.seated ?? c.join) : FLIES[m.folk] ? (c.flown ?? c.join) : c.join;
  }
  /** Begins something together on a floor where two or more are free for it. */
  private gather(floor: number) {
    if ((this.rest.get(floor) ?? 0) > this.t) return;
    if (this.doings.some((d) => d.floor === floor)) return;
    this.rest.set(floor, this.t + 6 + dice(this.t * 7.3 + floor * 1.7) * 6);
    const s = this.house.storeys[floor];
    const free = [...this.minds.values()].filter(
      (m) =>
        m.who.floor === floor &&
        m.who.here &&
        !m.sleeps &&
        !m.path &&
        !m.with &&
        !m.scene &&
        !m.leave &&
        m.now.kind !== "bed",
    );
    if (free.length < 2) return;
    const spots = this.of(s);
    const busy = new Set([...this.minds.values()].map((o) => (o.next ?? o.now).key));
    const leads = spots.filter(
      (x) => x.use?.scene && !busy.has(x.key) && (x.use.scene !== "shop" || x.behind),
    );
    const seed = dice(this.t * 7.1 + floor);
    for (let n = 0; n < leads.length; n++) {
      const at = leads[(Math.floor(seed * leads.length) + n) % leads.length];
      const kind = at.use!.scene!;
      // A lesson where lessons are given, not round the globe in somebody's sitting room at night.
      if (kind === "lesson" && !LESSONS.has(s.kind) && !/learn|aid/.test(this.house.role)) continue;
      const c = SCENES[kind];
      // Who leads is who works there, of the people that can do it.
      const lead = free
        .filter((m) => at.who.includes(m.folk))
        .sort((a, b) => Number(b.who.works) - Number(a.who.works))[0];
      if (!lead) continue;
      // On a big floor a group is a few, and the others go on with their own over the rest of it.
      const present = [...this.minds.values()].filter((m) => m.who.floor === floor && m.who.here && !m.sleeps).length;
      const big = s.outline.reduce((a, pts) => a + Math.abs(areaOf(pts)), 0) >= BIG;
      const most = big ? Math.max(1, Math.floor(present / 2) - 1) : c.most;
      const cast = this.castFor(c, at, s, free.filter((m) => m !== lead), busy, most);
      if (cast.length < 1) continue;
      if (!this.send(lead, at, true)) continue;
      const d: Doing = { kind, floor, lead, joins: [], at, until: this.t + 30 + dice(seed + 3) * 30 };
      lead.scene = d;
      for (const [m, spot] of cast)
        if (this.send(m, spot, true)) {
          m.scene = d;
          d.joins.push(m);
        }
      if (!d.joins.length) {
        lead.scene = null;
        continue;
      }
      this.doings.push(d);
      this.begun[kind]++;
      return;
    }
  }
  /** Who joins, and where: at the seats before it, beside it, across a counter or at the same table. */
  private castFor(c: Cast, at: Spot, s: Storey, free: Mind[], busy: Set<string>, most = c.most): [Mind, Spot][] {
    const out: [Mind, Spot][] = [];
    const spots = this.of(s).filter((x) => !busy.has(x.key) && x !== at);
    const used = new Set<string>();
    const toward = (x: Spot): Spot => ({
      ...x,
      face: x.kind === "stand" || x.kind === "air" || x.kind === "perch"
        ? Math.atan2(at.at[0] - x.at[0], at.at[1] - x.at[1])
        : x.face,
    });
    const room = (x: Spot) =>
      Math.hypot(x.at[0] - at.at[0], x.at[1] - at.at[1]) < c.reach &&
      out.every(([, y]) => Math.hypot(y.at[0] - x.at[0], y.at[1] - x.at[1]) > 0.6 || Math.abs(y.y - x.y) > 0.6);
    for (const m of free) {
      if (out.length >= Math.min(c.most, most)) break;
      let pick: Spot | undefined;
      const mine = spots.filter((x) => !used.has(x.key) && x.who.includes(m.folk) && room(x));
      if (c.where === "across") pick = mine.find((x) => x.key === at.key.replace("/behind", ""));
      else if (c.where === "table")
        pick = mine.find((x) => x.kind === "seat" && x.table && x.table === this.tableOf(at, s));
      else if (c.where === "helper")
        pick = c.helpers!.map((n) => mine.find((x) => x.thing === n && x.kind === "stand")).find(Boolean);
      else if (c.where === "bed") pick = mine.find((x) => x.kind === "bed");
      else {
        // Those who listen sit before it, or stand, or, with wings, sit on what is near.
        const ahead = (x: Spot) => {
          const [dx, dz] = [x.at[0] - at.at[0], x.at[1] - at.at[1]];
          return dx * Math.sin(at.face + Math.PI) + dz * Math.cos(at.face + Math.PI) > -0.3;
        };
        pick =
          mine.find((x) => x.kind === "seat" && ahead(x)) ??
          mine.find((x) => x.kind === "perch" && ahead(x)) ??
          this.standBefore(m, at, s, out.map(([, y]) => y));
      }
      if (!pick) continue;
      used.add(pick.key);
      out.push([m, toward(pick)]);
    }
    return out;
  }
  private tableOf(at: Spot, s: Storey) {
    if (at.table) return at.table;
    return this.of(s).find((x) => x.key === at.key && x.table)?.table ?? at.key;
  }
  /** A place to stand and look at whoever leads, a step or two before them. */
  private standBefore(m: Mind, at: Spot, s: Storey, taken: Spot[]): Spot | undefined {
    const look = at.face + Math.PI; // away from the thing: whoever leads is between it and them
    for (let n = 0; n < 9; n++) {
      const a = look + (n % 2 ? -1 : 1) * Math.ceil(n / 2) * 0.45;
      const r = 1.5 + (n % 3) * 0.4;
      const p: P2 = [at.at[0] + Math.sin(a) * r, at.at[1] + Math.cos(a) * r];
      if (taken.some((x) => Math.hypot(x.at[0] - p[0], x.at[1] - p[1]) < 0.7)) continue;
      if (FLIES[m.folk]) {
        const y = 1.3;
        if (this.topAt(s, p) > y - 0.05 || this.roofAt(s, p) < y + m.tall + 0.05) continue;
        return { key: `see ${at.key} ${n}`, stand: p, at: p, y, face: 0, kind: "air", who: [m.folk], deeds: ["listen"] };
      }
      if (!s.grid.free(...p)) continue;
      return { key: `see ${at.key} ${n}`, stand: p, at: p, y: 0, face: 0, kind: "stand", who: [m.folk], deeds: ["listen"] };
    }
    return undefined;
  }
  /** Ends what was done together when its time is up, or when somebody left. */
  private end(all = false) {
    this.doings = this.doings.filter((d) => {
      if (!all && d.until > this.t) return true;
      if (d.until > this.t && [d.lead, ...d.joins].every((m) => this.minds.get(m.who.id) === m && m.scene === d))
        return true;
      for (const m of [d.lead, ...d.joins])
        if (m.scene === d) {
          m.scene = null;
          if (!m.path) m.until = Math.min(m.until, m.t + 1.5);
        }
      return false;
    });
  }
  /** Lets everybody go on. */
  move(dt: number) {
    this.stepAt = Life.clock();
    try {
      this.step(dt);
    } finally {
      this.stepAt = null;
      // Moved: as of when this step was done (a long one doesn't make the next picture look late).
      this.movedAt = Life.clock();
    }
  }
  private step(dt: number) {
    this.t += dt;
    this.sought = 0;
    this.searched = 0;
    this.moved = true;
    this.still = false;
    this.end();
    // Who gets the picture's searches: those in a stair first, then those setting off, then those who wait in
    // sight; in each group in turn, from after the one served last.
    this.turn++;
    const all = [...this.minds.values()];
    const group = (ok: (m: Mind) => boolean) => {
      const g = all.filter(ok);
      const k = g.length ? this.turn % g.length : 0;
      return [...g.slice(k), ...g.slice(0, k)];
    };
    const order = [
      ...group((m) => m.leave?.stage === 2),
      ...group((m) => !!m.leave && m.leave.stage < 2),
      ...group((m) => !m.leave),
    ];
    for (const m of order) {
      if (m.leave) this.moveLeave(m);
      else if (m.retry !== undefined && (this.t >= m.retry || !this.seen(m.who.floor))) {
        // Nobody sees the floor any more: they are there. Else, as far as this picture's searches go, try again.
        if (!this.seen(m.who.floor)) this.putAt(m, m.home);
        else if (this.searched >= SEARCHES) continue;
        else if ((this.searched++, this.send(m, m.home, true))) m.retry = undefined;
        else m.retry = this.t + 2;
      }
    }
    for (const m of this.minds.values()) if (m.leave?.stage !== 2) this.go(m, dt);
    if (Math.floor(this.t / 2) !== Math.floor((this.t - dt) / 2))
      for (let i = 0; i < this.house.storeys.length; i++) this.gather(i);
  }
  private go(m: Mind, dt: number) {
    const s = this.house.storeys[m.who.floor];
    m.t += dt;
    let face = m.now.face;
    const flies = FLIES[m.folk];
    const change = m.now.kind === "bed" || m.now.kind === "seat" ? 0.8 : 0.45;
    if (m.path) {
      const p = m.path[0];
      const [dx, dy, dz] = [p.x - m.at.x, p.y - m.at.y, p.z - m.at.z];
      const far = Math.hypot(dx, dy, dz);
      const own = PACE[m.folk] * (m.who.life === "old" ? 0.75 : 1) * Math.sqrt(m.shape.tall);
      const step = own * dt * Math.min(1, 0.3 + m.t * 2);
      const flat = Math.hypot(dx, dz);
      face = flat > 1e-3 ? Math.atan2(dx, dz) : m.face;
      const f = far > step ? step / far : 1;
      m.at.set(m.at.x + dx * f, m.at.y + dy * f, m.at.z + dz * f);
      m.walked += Math.min(step, far);
      m.pose = flies
        ? flyOf(m.shape, this.t + m.shape.seed, flat > 0.01 ? step / dt : 0, far > 0 ? dy / far : 0, m.holds)
        : walkOf(m.shape, m.walked, m.holds);
      if (f === 1 && m.path.shift() && !m.path.length) {
        m.path = null;
        m.now = m.next!;
        m.next = null;
        if (!m.scene) m.holds = null;
        const deed = m.sleeps ? "sleep" : this.some(m, m.scene ? this.castOf(m) : this.deedsAt(m, m.now));
        this.begin(m, deed, m.scene ? 999 : this.long(m, deed));
        if (m.scene) m.until = this.long(m, deed);
        if (m.with) {
          this.begin(m.with, this.die(m) < 0.4 ? "laugh" : "talk", m.until);
          m.deed = "talk";
        }
      }
    } else {
      if (m.t > m.until) this.decide(m);
      const f = smooth(m.t / change);
      const there = this.placeOf(s, m.now, m, m.deed);
      m.at.lerpVectors(m.from, there, m.path ? 0 : f);
      if (m.with && !m.with.path) face = Math.atan2(m.with.at.x - m.at.x, m.with.at.z - m.at.z);
      else if (m.scene && m !== m.scene.lead && (m.now.kind === "stand" || m.now.kind === "air"))
        face = Math.atan2(m.scene.lead.at.x - m.at.x, m.scene.lead.at.z - m.at.z);
      m.pose = this.posed(m);
    }
    if (m.t < change) m.pose = blend(m.was, m.pose, smooth(m.t / change));
    const by = Math.atan2(Math.sin(face - m.face), Math.cos(face - m.face));
    m.face += by * Math.min(1, dt * TURN);
  }
  /** Puts them on the picture, up to and with one floor. */
  /** A mat, a pillow at the head and a quilt for each who sleeps on the floor, made again when that changes. */
  private roll() {
    const lying = [...this.minds.values()].filter((m) => m.sleeps && m.home.key.startsWith("blanket"));
    const key = lying.map((m) => `${m.home.key} ${m.home.at}`).join("|");
    if (key === this.rolled) return;
    this.rolled = key;
    this.rolls.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.rolls.clear();
    this.house.storeys.forEach((s, floor) => {
      const here = lying.filter((m) => m.who.floor === floor);
      if (!here.length) return;
      const k = new Kit();
      for (const m of here) {
        const o = m.home;
        const long = (o.room ?? 0.9) * 2;
        const col = ["#7b3f56", "#3f6486", "#5a7a4c", "#8a6b2f", "#56457c"][m.shape.seed % 5];
        // The head lies toward the back of the spot, as in a bed.
        k.at(o.at[0], s.y, o.at[1], o.face, () => {
          k.box("plain", 0, 0, 0, Math.max(0.45, m.wide * 2.6), 0.05, long, "#d9cdb4");
          k.box("plain", 0, 0.05, -long / 2 + 0.16, 0.36, 0.08, 0.24, "#f4efe6");
          k.box("plain", 0, 0.05, long * 0.12, Math.max(0.42, m.wide * 2.4), 0.04, long * 0.62, col);
        });
      }
      const g = new THREE.Group();
      g.userData.floor = floor;
      k.meshes(this.mats, g);
      this.rolls.add(g);
    });
  }
  draw(top: number) {
    this.look(top);
    this.roll();
    for (const g of this.rolls.children) g.visible = g.userData.floor <= top;
    this.here.begin();
    this.out.begin();
    for (const m of this.minds.values()) {
      // On the stair between two floors nobody sees them.
      if (m.who.floor > top || m.leave?.stage === 2) continue;
      const talks = (m.deed === "talk" || m.deed === "sing" || m.deed === "teach") && !m.path;
      const busy = !!m.path || !!m.now.use || m.sleeps;
      const prop = m.path ? m.holds : m.deed in HELD ? HELD[m.deed] : m.now.use?.prop;
      const s = this.house.storeys[m.who.floor];
      (m.who.here ? this.here : this.out).add(m.shape, {
        ...{ at: m.at, face: m.face, pose: m.pose, size: SIZE },
        ...{ t: this.t + m.shape.seed, talks },
        up: m.at.y - s.y > 0.05 || m.now.kind !== "stand" || (!!m.path && FLIES[m.folk]),
        turn: Math.sin(this.t * 0.6 + m.shape.seed) * (busy ? 0.08 : 0.35),
        speed: m.path ? PACE[m.folk] : 0,
        prop: prop === "blanket" ? null : prop,
      });
    }
    this.here.end();
    this.out.end();
  }
  /** For checks and for the page: what each of them does now, and in words. */
  doing() {
    return [...this.minds.values()].map((m) => {
      const s = this.house.storeys[m.who.floor];
      const thing = m.now.thing;
      const does = m.path ? (FLIES[m.folk] ? "fly" : "walk") : m.deed;
      const said = m.path
        ? FLIES[m.folk]
          ? "Flies across the room"
          : "Crosses the room"
        : `${SAID[m.deed]}${thing && !BARE.has(m.deed) ? ` ${where(m.now)} the ${thing}` : ""}${m.scene ? withWords(m) : ""}.`;
      return {
        ...{ id: m.who.id, floor: m.who.floor, folk: m.folk },
        at: m.at.clone(),
        face: m.face,
        /** how high over the floor, and how tall */
        over: m.at.y - s.y,
        tall: m.tall,
        does,
        said,
        /** seconds into it */
        since: m.t,
        sits: !m.path && (m.now.kind === "seat" || m.now.kind === "bed" || m.now.kind === "nest"),
        kind: m.path ? "way" : m.now.kind,
        thing: m.path ? undefined : thing,
        spot: m.path ? undefined : m.now,
        scene: m.scene ? { kind: m.scene.kind, lead: m.scene.lead.who.id, joins: m.scene.joins.map((j) => j.who.id) } : null,
        with: m.with?.who.id ?? null,
        holds: m.holds,
        sleeps: m.sleeps,
        look: m.shape,
        pose: m.pose,
        /** how long one of the body's own lengths is here */
        unit: SIZE * m.shape.tall,
        path: m.path?.map((p) => p.clone()) ?? null,
        /** on a stair between two floors, out of sight; and the floor they go to */
        hidden: m.leave?.stage === 2,
        to: m.leave?.who.floor ?? m.who.floor,
        leaving: m.leave?.stage ?? null,
      };
    });
  }
  /** For checks: every spot of a floor. */
  spotsOf(floor: number) {
    return this.of(this.house.storeys[floor]);
  }
  drawn() {
    const [a, b] = [this.here.drawn(), this.out.drawn()];
    return {
      many: a.many + b.many,
      who: [...a.who, ...b.who],
      faces: a.faces + b.faces,
      joints: [...a.joints, ...b.joints],
    };
  }
  destroy() {
    this.rolls.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.here.destroy();
    this.out.destroy();
    this.group.removeFromParent();
  }
}
/** What the rules' words for somebody's hour ask of the room: where one does it, and what. */
type Mood = "meal" | "rest" | "play";
const MOODS: Record<
  Mood,
  { where: (x: Spot) => boolean; also: (x: Spot) => boolean; deeds: readonly Deed[]; standing: readonly Deed[] }
> = {
  meal: {
    where: (x) => (x.kind === "seat" && !!x.table) || (x.kind === "perch" && /table|counter|desk/.test(x.thing ?? "")),
    also: (x) => x.kind === "seat" || x.kind === "perch",
    deeds: ["eat", "eat", "drink", "talk"],
    standing: ["eat", "drink", "eat"],
  },
  rest: {
    where: (x) => x.kind === "seat" || x.thing === "fairy shelf",
    also: (x) => x.kind === "perch",
    deeds: ["lounge", "read", "doze", "talk", "sew"],
    standing: ["talk", "read", "idle"],
  },
  play: {
    where: (x) => x.use?.scene === "game" || x.thing === "toy box",
    also: (x) => x.kind === "seat" && !!x.table,
    deeds: ["game", "laugh", "game"],
    standing: ["game", "laugh"],
  },
};
const moodOf = (doing: string | undefined): Mood | null =>
  !doing
    ? null
    : /lunch|breakfast|supper|dinner|\beats?\b|has tea|a meal/i.test(doing)
      ? "meal"
      : /plays/i.test(doing)
        ? "play"
        : /rest|at home|lodgings/i.test(doing)
          ? "rest"
          : null;
/** Said without the thing it is done at. */
const BARE: ReadonlySet<Deed> = new Set(["talk", "laugh", "idle", "listen", "sing", "pay"] as Deed[]);
const where = (s: Spot) =>
  s.kind === "perch" ? "on" : s.kind === "air" ? "before" : s.kind === "seat" ? "in" : s.kind === "bed" || s.kind === "nest" ? "in" : "at";
const withWords = (m: Mind) => {
  const d = m.scene!;
  const n = d.joins.length;
  const WORDS: Record<Scene, [lead: string, join: string]> = {
    lesson: [`, to ${n === 1 ? "one pupil" : `${n} pupils`}`, ", in the lesson"],
    cooking: [", with a helper", ", helping the cook"],
    music: [`, and ${n === 1 ? "one listens" : `${n} listen`}`, ", to the music"],
    shop: [", for a customer", ", buying"],
    reading: [`, aloud to ${n === 1 ? "one" : n}`, ", to the reading"],
    game: [", against a friend", ", against a friend"],
    care: [", for somebody in bed", ", looked after"],
    fitting: [", for a fitting", ", being fitted"],
  };
  return WORDS[d.kind][m === d.lead ? 0 : 1];
};
/** Whether a point is under or over a thing, with so much room round it. */
const over = (t: Thing, [x, z]: P2, by: number) =>
  x > t.box[0][0] - by && x < t.box[1][0] + by && z > t.box[0][2] - by && z < t.box[1][2] + by;
const smooth = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};
