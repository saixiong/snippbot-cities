/**
 * What is in each room, as data: which floor is for what, where the stairs go, and where each piece of furniture
 * stands, faces and rests. Drawing (furniture.ts), people (people.ts) and the checks read the same `Plan`, so what a
 * check passes is what is drawn.
 *
 * Units are the world's (1 is about two metres): a table is 0.38 high, a person 0.9 tall.
 */
import { clamp, cos, dice, sin, TAU } from "../base";
import type { Floor, HomeShape, HomeSpec, XZ } from "./kinds";
import { great, streetOf } from "./kinds";
import { area, depth, floorY, middle } from "./shape";
import type { Household } from "./names";

/** What a floor is for. A room is empty only for a reason one can see; see `EMPTY`. */
export type Role =
  | "works"
  | "hearth"
  | "sleep"
  | "work"
  | "shop"
  | "store"
  | "cellar"
  | "loft"
  | "perch"
  | "sitting"
  | "nursery"
  | "ballast"
  | "tavern"
  | "market"
  | "healing"
  | "theatre"
  | "court"
  | "food"
  | "landing"
  | "play"
  | "rest"
  | "wayin"
  | "arena"
  | "tiers"
  | "boxes"
  | "bath"
  | "library"
  | "luggage"
  | "observatory"
  | "bellroom"
  | "nests"
  | "sulk"
  | "relics";

/** How a thing rests: on the floor, against a wall (hung on it), from the ceiling, or on another thing. */
export type Rest = "floor" | "wall" | "ceiling" | "thing";
export interface Spec {
  w: number;
  d: number;
  h: number;
  /** stands with its back to a wall */
  wall?: boolean;
  /** hangs from the ceiling: its top is at the ceiling */
  hangs?: boolean;
  /** where people use it, in its own frame (z out of its front), and what they do there */
  use?: { at: XZ; act: Act; up?: number }[];
  /** walking goes through it (a rug, a puddle of fog) */
  flat?: boolean;
}
export type Act = "stand" | "sit" | "lie" | "cook" | "carve" | "sew" | "read" | "tend" | "sell" | "play" | "talk" | "roll" | "weigh" | "sweep" | "write" | "tune" | "drink" | "fish" | "ring" | "cheer" | "fight" | "heal";

/** Everything that can stand in a room, by name. */
export const CATALOG: Record<string, Spec> = {
  bed: { w: 1.0, d: 0.6, h: 0.28, wall: true, use: [{ at: [0.05, 0], act: "lie", up: 0.26 }] },
  "bed, two": { w: 1.0, d: 0.85, h: 0.28, wall: true, use: [{ at: [-0.12, 0], act: "lie", up: 0.26 }, { at: [0.16, 0], act: "lie", up: 0.26 }] },
  hammock: { w: 1.1, d: 0.32, h: 0.6, wall: true, use: [{ at: [0, 0], act: "lie", up: 0.45 }] },
  cradle: { w: 0.45, d: 0.3, h: 0.3, use: [{ at: [0, 0.35], act: "tend" }] },
  chest: { w: 0.5, d: 0.28, h: 0.26, wall: true, use: [{ at: [0, 0.34], act: "tend" }] },
  table: { w: 0.85, d: 0.5, h: 0.38, use: [{ at: [0, 0.42], act: "sit", up: 0.22 }, { at: [0, -0.42], act: "sit", up: 0.22 }, { at: [0.6, 0], act: "sit", up: 0.22 }] },
  "low table": { w: 0.7, d: 0.7, h: 0.2, use: [{ at: [0, 0.5], act: "sit", up: 0.08 }, { at: [0.5, 0], act: "sit", up: 0.08 }, { at: [-0.5, 0], act: "talk" }] },
  "long table": { w: 2.2, d: 0.5, h: 0.38, use: [{ at: [-0.7, 0.42], act: "drink", up: 0.22 }, { at: [0.1, 0.42], act: "sit", up: 0.22 }, { at: [0.8, -0.42], act: "drink", up: 0.22 }, { at: [-0.3, -0.42], act: "sit", up: 0.22 }] },
  stool: { w: 0.2, d: 0.2, h: 0.23, use: [{ at: [0, 0], act: "sit", up: 0.23 }] },
  roost: { w: 0.95, d: 0.6, h: 1.3, wall: true, use: [{ at: [0.15, 0.62], act: "cook" }] },
  oven: { w: 0.8, d: 0.55, h: 0.75, wall: true, use: [{ at: [0, 0.55], act: "cook" }] },
  "pan rack": { w: 0.8, d: 0.16, h: 0.9, wall: true, use: [{ at: [0, 0.36], act: "cook" }] },
  shelf: { w: 0.8, d: 0.2, h: 0.95, wall: true, use: [{ at: [0, 0.4], act: "stand" }] },
  "water jar": { w: 0.32, d: 0.32, h: 0.4, wall: true, use: [{ at: [0, 0.38], act: "tend" }] },
  barrel: { w: 0.32, d: 0.32, h: 0.42, use: [{ at: [0, 0.36], act: "roll" }] },
  sacks: { w: 0.6, d: 0.4, h: 0.3, wall: true, use: [{ at: [0, 0.42], act: "roll" }] },
  cushions: { w: 0.7, d: 0.5, h: 0.12, use: [{ at: [0, 0], act: "sit", up: 0.1 }] },
  rug: { w: 1.3, d: 0.9, h: 0.01, flat: true },
  bench: { w: 1.0, d: 0.3, h: 0.36, wall: true, use: [{ at: [-0.25, 0.1], act: "carve" }, { at: [0.3, 0.1], act: "sit", up: 0.22 }] },
  workbench: { w: 1.1, d: 0.45, h: 0.42, wall: true, use: [{ at: [0, 0.48], act: "carve" }] },
  "stone block": { w: 0.5, d: 0.4, h: 0.4, use: [{ at: [0, 0.45], act: "carve" }] },
  loom: { w: 0.9, d: 0.5, h: 0.85, wall: true, use: [{ at: [0, 0.52], act: "sew" }] },
  "rope coil": { w: 0.45, d: 0.45, h: 0.18, use: [{ at: [0, 0.42], act: "sew" }] },
  "rope walk": { w: 1.6, d: 0.3, h: 0.45, wall: true, use: [{ at: [-0.4, 0.4], act: "roll" }] },
  winch: { w: 0.5, d: 0.4, h: 0.5, use: [{ at: [0, 0.45], act: "roll" }] },
  "hide frame": { w: 1.0, d: 0.15, h: 1.0, wall: true, use: [{ at: [0, 0.4], act: "sew" }] },
  still: { w: 0.55, d: 0.55, h: 0.75, use: [{ at: [0, 0.5], act: "tend" }] },
  "potion shelf": { w: 0.9, d: 0.22, h: 1.0, wall: true, use: [{ at: [0, 0.42], act: "write" }] },
  "kettle hook": { w: 0.6, d: 0.6, h: 0.9, use: [{ at: [0, 0.55], act: "cook" }] },
  // The Kettlery's great copper kettle on chains over its roost, a step to stand on and stir from (review 15).
  "great kettle": { w: 1.3, d: 1.3, h: 1.6, use: [{ at: [0, -0.92], act: "cook", up: 0.3 }, { at: [0.92, 0], act: "tend" }, { at: [-0.92, 0], act: "cook" }, { at: [0, 0.92], act: "write" }] },
  "herb crates": { w: 0.7, d: 0.5, h: 0.45, use: [{ at: [0, 0.5], act: "tend" }, { at: [0.55, 0], act: "roll" }] },
  "egg rack": { w: 0.7, d: 0.25, h: 0.6, wall: true, use: [{ at: [0, 0.4], act: "tend" }] },
  "saddle rack": { w: 0.8, d: 0.3, h: 0.7, wall: true, use: [{ at: [0, 0.42], act: "sew" }] },
  "nest box": { w: 0.6, d: 0.5, h: 0.35, use: [{ at: [0, 0.45], act: "tend" }, { at: [0, -0.45], act: "tend" }] },
  "feather heap": { w: 0.5, d: 0.5, h: 0.15, flat: true, use: [{ at: [0, 0.48], act: "sweep" }] },
  perch: { w: 1.4, d: 0.25, h: 0.7, use: [{ at: [0, 0.45], act: "tend" }, { at: [0.5, -0.45], act: "tend" }, { at: [-0.5, 0.45], act: "sweep" }] },
  nets: { w: 1.0, d: 0.12, h: 0.9, wall: true, use: [{ at: [0, 0.4], act: "sew" }] },
  horn: { w: 0.5, d: 0.5, h: 0.6, wall: true, use: [{ at: [0, 0.45], act: "ring" }] },
  bell: { w: 0.45, d: 0.45, h: 0.5, hangs: true, use: [{ at: [0, 0.45], act: "ring" }] },
  "fog lamp": { w: 0.2, d: 0.2, h: 0.35, hangs: true, use: [{ at: [0, 0.3], act: "tend" }] },
  lamp: { w: 0.2, d: 0.2, h: 0.3, hangs: true, use: [{ at: [0, 0.3], act: "tend" }] },
  "drying line": { w: 1.2, d: 0.05, h: 0.4, hangs: true, use: [{ at: [-0.3, 0.3], act: "tend" }, { at: [0.35, 0.3], act: "sew" }] },
  "plumb line": { w: 0.08, d: 0.08, h: 0.9, hangs: true, use: [{ at: [0, 0.36], act: "weigh" }] },
  "book of weights": { w: 0.45, d: 0.35, h: 0.5, use: [{ at: [0, 0.4], act: "write" }] },
  "ballast rail": { w: 1.6, d: 0.3, h: 0.08, wall: true, flat: true, use: [{ at: [0.2, 0.35], act: "roll" }] },
  "sand barrel": { w: 0.34, d: 0.34, h: 0.4, use: [{ at: [0, 0.38], act: "roll" }] },
  counter: { w: 1.2, d: 0.38, h: 0.5, use: [{ at: [0, -0.4], act: "sell" }, { at: [0.2, 0.5], act: "talk" }] },
  wares: { w: 0.9, d: 0.25, h: 0.8, wall: true, use: [{ at: [-0.25, 0.36], act: "sell" }, { at: [0.25, 0.36], act: "weigh" }] },
  cistern: { w: 0.9, d: 0.9, h: 0.45, use: [{ at: [0, 0.6], act: "fish" }, { at: [0.6, 0], act: "tend" }, { at: [-0.6, 0], act: "fish" }] },
  coop: { w: 0.7, d: 0.4, h: 0.45, wall: true, use: [{ at: [0, 0.42], act: "tend" }] },
  toys: { w: 0.4, d: 0.4, h: 0.12, flat: true, use: [{ at: [0, 0.3], act: "play" }] },
  drum: { w: 0.4, d: 0.4, h: 0.4, use: [{ at: [0, 0.38], act: "tune" }] },
  "map of knots": { w: 0.9, d: 0.08, h: 0.8, wall: true, use: [{ at: [0, 0.4], act: "read" }] },
  stall: { w: 1.6, d: 0.8, h: 1.1, use: [{ at: [0, -0.5], act: "sell" }, { at: [0.3, 0.7], act: "talk" }, { at: [-0.4, 0.7], act: "stand" }] },
  cot: { w: 0.95, d: 0.45, h: 0.3, use: [{ at: [0, 0], act: "lie", up: 0.28 }, { at: [0, 0.4], act: "heal" }] },
  stage: { w: 3.0, d: 1.6, h: 0.35, use: [{ at: [-0.6, 0], act: "cheer", up: 0.35 }, { at: [0.5, 0.2], act: "talk", up: 0.35 }] },
  benches: { w: 2.0, d: 0.8, h: 0.3, use: [{ at: [-0.6, 0], act: "cheer", up: 0.22 }, { at: [0.1, 0], act: "sit", up: 0.22 }, { at: [0.7, 0], act: "cheer", up: 0.22 }] },
  "judge seat": { w: 1.2, d: 0.6, h: 0.7, use: [{ at: [0, 0], act: "sit", up: 0.4 }] },
  "dragon post": { w: 0.6, d: 0.6, h: 1.4, use: [{ at: [0, 0.55], act: "tend" }, { at: [0, -0.55], act: "tend" }, { at: [0.55, 0], act: "roll" }] },
  slide: { w: 1.4, d: 0.5, h: 0.8, use: [{ at: [0.6, 0.4], act: "play" }] },
  "tap": { w: 1.4, d: 0.45, h: 0.5, wall: true, use: [{ at: [0, 0.48], act: "sell" }] },
  screen: { w: 1.0, d: 0.08, h: 1.2 },
  "fighting skin": { w: 30, d: 20, h: 0.1, flat: true, use: [{ at: [-4, 0], act: "fight" }, { at: [4, 1], act: "fight" }] },
  "tier crowd": { w: 8, d: 1.4, h: 0.3, flat: true, wall: true, use: [{ at: [-2.5, 0], act: "cheer", up: 0.25 }, { at: [0, 0], act: "cheer", up: 0.25 }, { at: [2.5, 0], act: "sit", up: 0.25 }] },
  curtain: { w: 1.2, d: 0.08, h: 1.4, hangs: true },
  "box seat": { w: 3.2, d: 1.6, h: 1.6, wall: true, use: [{ at: [-0.8, 0.1], act: "sit", up: 0.25 }, { at: [0.8, 0.1], act: "cheer" }] },
  // Things found in one place only (section 13).
  "golden pool": { w: 5.5, d: 5.5, h: 0.35, use: [{ at: [0, 0], act: "sit", up: 0.05 }, { at: [1.2, 0.8], act: "sit", up: 0.05 }, { at: [-1.4, -0.6], act: "talk", up: 0.05 }, { at: [0.4, -1.6], act: "sit", up: 0.05 }] },
  "book line": { w: 2.4, d: 0.06, h: 0.5, hangs: true, use: [{ at: [-0.6, 0.35], act: "read" }, { at: [0.6, 0.35], act: "read" }] },
  "reading desk": { w: 0.9, d: 0.5, h: 0.4, use: [{ at: [0, 0.45], act: "read" }] },
  "luggage heap": { w: 1.2, d: 0.9, h: 0.7, use: [{ at: [0, 0.75], act: "sweep" }] },
  "down telescope": { w: 1.0, d: 1.0, h: 1.5, use: [{ at: [0, 0.75], act: "read" }] },
  "great bell": { w: 1.6, d: 1.6, h: 1.4, hangs: true },
  "chick nest": { w: 0.45, d: 0.45, h: 0.3, use: [{ at: [0, 0.4], act: "tend" }] },
  "caravan chest": { w: 1.0, d: 0.5, h: 0.5, wall: true, use: [{ at: [0, 0.45], act: "read" }] },
};

/** A thing placed: its middle on the floor (home frame), the way its front looks, and how it rests. */
export interface Item {
  name: string;
  key: string;
  x: number;
  z: number;
  /** its foot: the floor under its middle, or the ceiling less its height */
  y: number;
  face: number;
  w: number;
  d: number;
  h: number;
  rest: Rest;
  /** under each foot, a wedge so high, where the floor slopes under it */
  wedge: number;
}
export interface Room {
  floor: number;
  role: Role;
  items: Item[];
  /** the stair down from this floor and up from it: middle and radius, in the home frame */
  stairs: { x: number; z: number; r: number; to: number }[];
  /** squares people can stand on: a grid of 0.15 over the floor, 1 is free */
  grid: { x0: number; z0: number; n: number; m: number; step: number; free: Uint8Array };
  /** what tells the room apart from every other on its street */
  sign: string;
  /** a big floor's bays and what each is for (one bay: the whole floor) */
  bays: { pts: XZ[]; role: Role }[];
}
export interface Plan {
  home: string;
  rooms: Room[];
}

const STEP = 0.15;
const isCellar = (f: Floor, i: number, all: Floor[]) => f.under && i === 0 && all.length > 1;

/** What each floor of a home is for, from the bottom up. */
export function rolesOf(s: HomeSpec, shape: HomeShape, hh: Household): Role[] {
  const fs = shape.floors;
  if (!fs.length) return [];
  if (s.build === "skull") return ["wayin", "arena", "tiers", "tiers", "boxes"];
  if (s.place) {
    // A named place: what it is for, from its door outwards (rolesOf orders floors from the bottom).
    const BY: Record<string, Role[]> = {
      "The Knuckle": ["tavern", "hearth", "store"],
      "The House on No Particular Side": ["sitting", "hearth", "sleep"],
      "The Yolk": ["bath"],
      "Madam Oriel's Lost Luggage": ["luggage", "luggage", "store"],
      "The Tightrope Library": ["library", "library", "library"],
      "The Observatory of Down": ["observatory", "sitting", "sleep"],
      "The Bell That Is Not Rung": ["bellroom", "sitting"],
      "The Sulking Perch": ["sulk", "perch"],
      "The Nursery Chimney": ["nests", "nests", "sleep", "perch"],
      "The Last Tent": ["relics"],
    };
    // An eggline stop's house (homes.ts `stop:<id>`): its works on every floor, each floor's own (STOP_WORKS).
    if (STOP_WORKS[s.place]) return shape.floors.map(() => "works");
    const want = BY[s.place] ?? ["hearth"];
    const fs = shape.floors;
    const entry = fs.findIndex((f) => !f.under) >= 0 ? fs.findIndex((f) => !f.under) : fs.length - 1;
    const way = fs[entry].under ? -1 : 1;
    return fs.map((f, i) => (f.open ? "perch" : want[Math.min(want.length - 1, Math.abs(i - entry) * (way > 0 ? 1 : 1))] ?? "store"));
  }
  // A stall on a great skin is a little shop; the great tent over the skin is the square itself.
  if (s.skin && !great(s)) return shape.floors.map(() => "shop");
  if (s.skin) {
    const by: Record<string, Role> = { trade: "market", healing: "healing", theatre: "theatre", law: "court", food: "food", flyers: "landing", children: "play", work: "work", rest: "rest" };
    return [by[s.use ?? "trade"] ?? "market"];
  }
  const kids = hh.people.some((p) => p.age === "child");
  const seedSill = s.seedSill ?? s.sill;
  const seed = dice(seedSill[0] * 0.17 + seedSill[2] * 0.23);
  // The floor one comes in on: the street floor, or for what hangs under the street, its top.
  const entry = fs.findIndex((f) => !f.under) >= 0 ? fs.findIndex((f) => !f.under) : fs.length - 1;
  const out: Role[] = fs.map(() => "sleep");
  const work: Role = "work";
  out[entry] = hh.trade ? "shop" : s.build === "bone" && s.bone?.includes("inn") ? "tavern" : "hearth";
  // Away from the entry, in the order one climbs (or goes down): hearth if not yet, then sleep, work, sitting, nursery.
  const order: Role[] = [];
  if (out[entry] !== "hearth") order.push("hearth");
  order.push("sleep", work);
  if (kids) order.push("nursery");
  order.push("sitting", "sleep", "store");
  if (seed < 0.5) [order[1], order[2]] = [order[2], order[1]];
  const way = fs[entry].under ? -1 : 1;
  let k = 0;
  for (let i = entry + way; i >= 0 && i < fs.length; i += way) out[i] = order[k++ % order.length];
  // The other way from the entry (down into the rock, or up a Nod's stair): a store, then rooms, the lowest a cellar.
  const back: Role[] = ["store", work, "sleep", "sitting", kids ? "nursery" : "sleep", "store"];
  let b = 0;
  for (let i = entry - way; i >= 0 && i < fs.length; i -= way) out[i] = isCellar(fs[i], i, fs) ? "cellar" : back[b++ % back.length];
  // The top under a roof is the wind-loud attic, when there are three floors or more; an open top is a perch.
  const top = fs.length - 1;
  if (fs[top].open) out[top] = "perch";
  else if (fs.length >= 3 && top !== entry && out[top] !== "hearth") out[top] = "loft";
  // A Nod keeps its ballast on rails in one room; a rookery works with its flyers; a kettle is all kitchen.
  if (s.build === "nod" && fs.length >= 2) out[way > 0 ? 0 : fs.length - 1 === entry ? 0 : 0] = "ballast";
  if (s.build === "kettle" && out[entry] !== "hearth") out[Math.min(top, entry + 1)] = "hearth";
  return out;
}

/**
 * The eggline stops' houses, floor by floor from the street up, in the order the rules name their floors
 * (data/zionnel.json `stops[].floors`): what each works with (review 10: a potion works, not a bare box).
 */
export const STOP_WORKS: Record<string, [string, number][][]> = {
  "The Wild Ledges": [
    [["nest box", 4], ["feather heap", 2], ["egg rack", 2], ["water jar", 1], ["lamp", 1]],
    [["shelf", 3], ["wares", 2], ["barrel", 2], ["sacks", 1], ["lamp", 1]],
    [["rope coil", 4], ["saddle rack", 2], ["chest", 2], ["drying line", 1], ["lamp", 1]],
  ],
  "The Listening House": [
    [["stool", 6], ["egg rack", 3], ["shelf", 2], ["lamp", 2]],
    [["egg rack", 4], ["table", 2], ["counter", 1], ["barrel", 2], ["lamp", 1]],
    [["nest box", 3], ["roost", 1], ["sacks", 2], ["chest", 1], ["lamp", 1]],
  ],
  "The Candling Tower": [
    [["roost", 1], ["reading desk", 1], ["egg rack", 2], ["shelf", 2], ["lamp", 1]],
    [["table", 2], ["egg rack", 3], ["reading desk", 1], ["stool", 3], ["lamp", 1]],
    [["benches", 2], ["map of knots", 2], ["reading desk", 1], ["lamp", 1]],
  ],
  "The Thousand-Crack Kitchens": [
    [["long table", 2], ["egg rack", 3], ["barrel", 3], ["water jar", 2], ["stool", 4], ["lamp", 2]],
    [["shelf", 4], ["sacks", 3], ["barrel", 2], ["lamp", 1]],
    [["roost", 2], ["kettle hook", 2], ["oven", 1], ["coop", 1], ["lamp", 1]],
  ],
  "The Slow Pans": [
    [["oven", 3], ["kettle hook", 3], ["barrel", 2], ["water jar", 2], ["lamp", 2]],
    [["kettle hook", 2], ["pan rack", 2], ["table", 1], ["stool", 2], ["lamp", 1]],
    [["shelf", 4], ["pan rack", 2], ["water jar", 2], ["lamp", 1]],
  ],
  "The Kettlery": [
    [["great kettle", 2], ["kettle hook", 3], ["herb crates", 3], ["roost", 2], ["still", 1], ["potion shelf", 2], ["barrel", 2], ["lamp", 2]],
    [["long table", 1], ["table", 1], ["stool", 4], ["herb crates", 2], ["kettle hook", 2], ["potion shelf", 2], ["coop", 1], ["shelf", 1], ["barrel", 2], ["lamp", 1]],
    [["roost", 3], ["coop", 2], ["water jar", 2], ["feather heap", 1], ["lamp", 1]],
  ],
  "The Apothecary Steps": [
    [["still", 2], ["potion shelf", 3], ["table", 1], ["stool", 2], ["barrel", 2], ["lamp", 1]],
    [["counter", 1], ["wares", 3], ["potion shelf", 2], ["stool", 1], ["lamp", 1]],
    [["barrel", 5], ["sacks", 2], ["cistern", 1], ["lamp", 1]],
  ],
  "The House of Unfinished Spells": [
    [["still", 1], ["kettle hook", 2], ["cot", 2], ["water jar", 2], ["lamp", 2]],
    [["reading desk", 2], ["counter", 1], ["shelf", 2], ["chest", 2], ["stool", 2], ["lamp", 1]],
    [["shelf", 4], ["reading desk", 1], ["chest", 2], ["map of knots", 1], ["lamp", 1]],
  ],
  "The Shellworks": [
    [["workbench", 3], ["stone block", 2], ["sacks", 2], ["stool", 3], ["lamp", 2]],
    [["oven", 3], ["barrel", 2], ["shelf", 2], ["water jar", 1], ["lamp", 1]],
    [["sacks", 5], ["barrel", 2], ["drying line", 2], ["lamp", 1]],
  ],
  "The Shell Exchange": [
    [["benches", 3], ["counter", 1], ["water jar", 1], ["lamp", 2]],
    [["reading desk", 2], ["shelf", 2], ["stool", 2], ["lamp", 1]],
    [["chest", 4], ["shelf", 2], ["counter", 1], ["lamp", 1]],
  ],
  "The Long Table": [
    [["long table", 3], ["stool", 6], ["barrel", 2], ["lamp", 2]],
    [["pan rack", 2], ["shelf", 2], ["water jar", 2], ["lamp", 2]],
    [["table", 1], ["cushions", 2], ["roost", 1], ["lamp", 1]],
  ],
};

/** A room bigger than this (floor units) has something standing free in its middle. */
export const CENTRE_FROM = 36;
/** What stands in the middle of a big room of a role. */
const CENTRE: Partial<Record<Role, string>> = {
  works: "herb crates", hearth: "long table", work: "stone block", shop: "counter", store: "barrel", cellar: "cistern", loft: "chest",
  perch: "dragon post", sitting: "low table", nursery: "toys", ballast: "sand barrel", tavern: "long table", bath: "benches",
  library: "reading desk", luggage: "luggage heap", observatory: "reading desk", bellroom: "cushions", nests: "chick nest",
  sulk: "dragon post", relics: "low table", sleep: "cushions",
};  // prettier-ignore

/** What more a room of a role holds when it is big: each a thing one uses there. */
const MORE: Partial<Record<Role, string[]>> = {
  works: ["shelf", "barrel", "sacks", "water jar"],
  hearth: ["shelf", "barrel", "sacks", "water jar", "coop"],
  sleep: ["chest", "shelf", "water jar"],
  work: ["shelf", "barrel", "stool", "sacks"],
  shop: ["wares", "barrel", "sacks"],
  store: ["barrel", "sacks", "chest", "shelf"],
  cellar: ["barrel", "sacks", "water jar"],
  loft: ["chest", "sacks", "drying line", "coop"],
  perch: ["nest box", "perch", "sacks", "water jar", "saddle rack"],
  sitting: ["cushions", "shelf", "drum", "map of knots"],
  nursery: ["toys", "cushions", "chest", "cradle"],
  ballast: ["sand barrel", "sand barrel", "shelf"],
  tavern: ["barrel", "stool", "table"],
  bath: ["benches", "water jar", "drying line"],
  library: ["shelf", "reading desk", "stool"],
  luggage: ["luggage heap", "chest", "sacks"],
  observatory: ["map of knots", "reading desk", "shelf"],
  bellroom: ["cushions", "shelf", "water jar"],
  nests: ["chick nest", "feather heap", "water jar"],
  sulk: ["perch", "barrel", "feather heap", "water jar"],
  relics: ["chest", "cushions", "map of knots", "shelf"],
};

/** What goes in a room of a role, by calling and wealth: [name, how many]. The seed picks among the choices. */
function recipe(role: Role, s: HomeSpec, hh: Household, seed: number, floor = 0): [string, number][] {
  const c = s.owner;
  const w = s.wealth;
  const d = (n: number) => dice(seed + n * 1.7);
  const one = <T>(...xs: T[]) => xs[Math.floor(d(xs.length + 9) * xs.length) % xs.length];
  const lamp: [string, number] = ["lamp", 1 + (w > 1 ? 1 : 0)];
  switch (role) {
    case "works": {
      const fs = STOP_WORKS[s.place ?? ""] ?? [];
      return (fs[Math.min(floor, fs.length - 1)] ?? [lamp]).map(([n, k]) => [n, k] as [string, number]);
    }
    case "hearth":
      return [["roost", 1], [one("table", "long table", "low table"), 1], ["stool", 2 + w], [one("pan rack", "shelf"), 1], ["water jar", 1], ["coop", d(1) < 0.4 ? 1 : 0], ["barrel", d(2) < 0.5 ? 1 : 0], lamp];
    case "sleep": {
      const adults = hh.people.filter((p) => p.age !== "child").length;
      const beds = c === "rigger" || c === "fogfolk" ? "hammock" : "bed";
      return [[adults >= 2 && beds === "bed" ? "bed, two" : beds, 1], [beds, Math.max(0, Math.min(2, adults - 2))], ["chest", 1 + (w > 0 ? 1 : 0)], ["rug", w > 0 ? 1 : 0], [one("shelf", "water jar"), 1], lamp];
    }
    case "work": {
      const by: Record<string, [string, number][]> = {
        carver: [["workbench", 1], ["stone block", 1 + (d(3) < 0.5 ? 1 : 0)], ["shelf", 1], ["barrel", 1]],
        rigger: [[one("rope walk", "loom"), 1], ["rope coil", 2], ["winch", d(4) < 0.5 ? 1 : 0], ["hide frame", 1]],
        wingfolk: [["saddle rack", 1], ["nest box", 1 + (d(5) < 0.5 ? 1 : 0)], ["feather heap", 1], ["egg rack", 1]],
        kettler: [["still", 1], ["potion shelf", 1], ["kettle hook", 1], ["egg rack", d(6) < 0.6 ? 1 : 0]],
        fogfolk: [["nets", 1], ["horn", 1], ["map of knots", d(7) < 0.5 ? 1 : 0], ["fog lamp", 1], ["rope coil", 1]],
      };
      return [...by[c], ["stool", 1], lamp];
    }
    case "shop":
      return [["counter", 1], ["wares", 1 + (w > 0 ? 1 : 0)], [one("barrel", "sacks"), 1], ["stool", 1], lamp];
    case "store":
      return [["barrel", 2 + (d(8) < 0.5 ? 1 : 0)], ["sacks", 1], ["shelf", 1], ["chest", d(9) < 0.5 ? 1 : 0], lamp];
    case "cellar":
      return [["cistern", 1], ["barrel", 2], ["water jar", 1], ["sacks", d(10) < 0.5 ? 1 : 0], lamp];
    case "loft":
      return [["drying line", 2], ["coop", 1], ["chest", 1], [one("hammock", "sacks"), 1], ["drum", d(11) < 0.4 ? 1 : 0]];
    case "perch":
      return [["perch", 1], ["dragon post", 1], ["feather heap", 1], ["nest box", d(12) < 0.6 ? 1 : 0]];
    case "sitting":
      return [["cushions", 2], ["low table", 1], [one("shelf", "drum", "map of knots"), 1], ["rug", 1], lamp];
    case "nursery":
      return [["cradle", 1], ["toys", 1], ["bed", 1], ["chest", 1], lamp];
    case "ballast":
      return [["ballast rail", 1], ["sand barrel", 4 + (d(13) < 0.5 ? 2 : 0)], ["book of weights", 1], lamp];
    case "tavern":
      return [["tap", 1], ["long table", 1], ["table", 2], ["stool", 6], ["barrel", 3], lamp, ["lamp", 2]];
    case "market":
      // The register's stalls stand round the square (homes.ts `stall:`): between them, goods and somewhere to sit.
      return [["barrel", 6], ["sacks", 4], ["benches", 2], ["water jar", 2]];
    case "healing":
      return [["cot", 8], ["water jar", 3], ["shelf", 2], ["stool", 4]];
    case "theatre":
      return [["stage", 1], ["benches", 6], ["drum", 2]];
    case "court":
      return [["judge seat", 1], ["benches", 4], ["book of weights", 1], ["table", 1]];
    case "food":
      return [["long table", 4], ["oven", 2], ["kettle hook", 3], ["barrel", 4]];
    case "landing":
      return [["dragon post", 4], ["perch", 3], ["saddle rack", 3], ["nest box", 2]];
    case "play":
      return [["slide", 2], ["toys", 4], ["drum", 2], ["cushions", 3]];
    case "rest":
      return [["hammock", 8], ["cushions", 4], ["water jar", 2]];
    case "bath":
      return [["golden pool", 1], ["benches", 3], ["water jar", 4], ["drying line", 3], ["lamp", 2]];
    case "library":
      return [["book line", 4], ["shelf", 4], ["reading desk", 2], ["stool", 2], ["lamp", 2]];
    case "luggage":
      return [["luggage heap", 4], ["chest", 4], ["sacks", 2], ["counter", 1], ["shelf", 2], ["lamp", 1]];
    case "observatory":
      return [["down telescope", 1], ["map of knots", 2], ["reading desk", 1], ["stool", 1], ["lamp", 1]];
    case "bellroom":
      return [["great bell", 1], ["cushions", 1], ["book of weights", 1], ["lamp", 1]];
    case "nests":
      return [["chick nest", 14], ["roost", 1], ["water jar", 2], ["feather heap", 2], ["cot", 1]];
    case "sulk":
      return [["perch", 2], ["dragon post", 2], ["barrel", 3], ["feather heap", 1]];
    case "relics":
      return [["caravan chest", 1], ["map of knots", 1], ["cushions", 2], ["low table", 1], ["lamp", 2], ["rug", 1]];
    case "wayin":
      return [["lamp", 3], ["counter", 1]];
    case "arena":
      return [["fighting skin", 1]];
    case "tiers":
      return [["tier crowd", 8]];
    case "boxes":
      return [["box seat", 10]];
    default:
      return [lamp];
  }
}

// ── geometry of placing ──────────────────────────────────────────────
interface Rect {
  x: number;
  z: number;
  w: number;
  d: number;
  face: number;
}
const corners = (r: Rect, grow = 0): XZ[] => {
  const [c, s] = [cos(r.face), sin(r.face)];
  const [a, b] = [r.w / 2 + grow, r.d / 2 + grow];
  // its own x across its front, z out of its front: local +z is [sin face, cos face]
  return [[-a, -b], [a, -b], [a, b], [-a, b]].map(([u, v]) => [r.x + u * c + v * s, r.z - u * s + v * c] as XZ);
};
const overlap = (p: XZ[], q: XZ[]) => {
  for (const poly of [p, q])
    for (let i = 0; i < 4; i++) {
      const [a, b] = [poly[i], poly[(i + 1) % 4]];
      const n: XZ = [b[1] - a[1], a[0] - b[0]];
      const pr = (P: XZ[]) => P.map((v) => v[0] * n[0] + v[1] * n[1]);
      const [P, Q] = [pr(p), pr(q)];
      if (Math.max(...P) < Math.min(...Q) || Math.max(...Q) < Math.min(...P)) return false;
    }
  return true;
};
const inside = (pts: XZ[], r: Rect, margin: number) => corners(r).every(([x, z]) => depth(pts, x, z) >= margin);

/**
 * Where the stairs go between each floor and the next: as deep inside both as can be, a little to the side (so it isn't
 * in the door's way), and on the same spot as the stair below when that spot still fits, so it is one shaft. Up a
 * leaning bone the floors shift, and so do the stairs.
 */
export function stairSpots(shape: HomeShape): (XZ | null)[] {
  const fs = shape.floors;
  const door = shape.doors[0]?.at ?? [0, 0, 0];
  const out: (XZ | null)[] = [];
  for (let i = 0; i + 1 < fs.length; i++) {
    const [a, b] = [fs[i], fs[i + 1]];
    const inBoth = (x: number, z: number) => Math.min(depth(a.pts, x, z), depth(b.pts, x, z));
    const was = out[i - 1];
    if (was && inBoth(was[0], was[1]) >= 0.6) {
      out.push(was);
      continue;
    }
    let best: XZ | null = null;
    let score = -Infinity;
    const xs = [...a.pts, ...b.pts].map((p) => p[0]);
    const zs = [...a.pts, ...b.pts].map((p) => p[1]);
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.2)
      for (let z = Math.min(...zs); z <= Math.max(...zs); z += 0.2) {
        const d = inBoth(x, z);
        if (d < 0.22) continue;
        const fromDoor = Math.hypot(x - door[0], z - door[2]);
        const sc = Math.min(d, 1.2) * 2 + Math.min(fromDoor, 3) * 0.6 - Math.abs(Math.abs(x) - 1.2) * 0.15;
        if (sc > score) [score, best] = [sc, [x, z]];
      }
    out.push(best);
  }
  return out;
}

/** Lays out every room of a home. `used` holds the signs taken on its street; a room that would repeat one is redrawn. */
export function layoutHome(s: HomeSpec, shape: HomeShape, hh: Household, used: Set<string>): Plan {
  if (!shape.floors.length) return { home: s.id, rooms: [] };
  const roles = rolesOf(s, shape, hh);
  const spots = stairSpots(shape);
  const rooms: Room[] = [];
  const seedSill = s.seedSill ?? s.sill;
  const base = dice(seedSill[0] * 0.31 + seedSill[2] * 0.47 + seedSill[1] * 0.11) * 1000;
  for (const f of shape.floors) {
    let room: Room | null = null;
    for (let tries = 0; tries < 8; tries++) {
      room = layoutRoom(s, shape, f, roles[f.n], hh, spots, base + f.n * 37 + tries * 101);
      if (!used.has(room.sign)) break;
    }
    used.add(room!.sign);
    rooms.push(room!);
  }
  return { home: s.id, rooms };
}

/** A convex outline cut by a line: what lies on the side where `nx*x + nz*z >= c`. */
const clipHalf = (pts: XZ[], nx: number, nz: number, c: number): XZ[] => {
  const out: XZ[] = [];
  for (let i = 0; i < pts.length; i++) {
    const [p, q] = [pts[i], pts[(i + 1) % pts.length]];
    const [dp, dq] = [p[0] * nx + p[1] * nz - c, q[0] * nx + q[1] * nz - c];
    if (dp >= 0) out.push(p);
    if (dp * dq < 0) {
      const t = dp / (dp - dq);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  }
  return out;
};
/**
 * A floor too big for one room is parted into bays along its length, each with its own use, a hide screen between
 * them with a gap to walk through: rooms along the shaft of a bone, round a Nod's rim, in a great carved hall.
 */
export function baysOf(f: Floor, role: Role): { pts: XZ[]; role: Role; cuts: { a: XZ; b: XZ }[] }[] {
  const A = area(f.pts);
  if (A <= 70) return [{ pts: f.pts, role, cuts: [] }];
  // The long way: a tube's axis, or the longest spread of the outline; and across it.
  let [ux, uz] = [1, 0];
  if (f.tube) {
    const l = Math.hypot(f.tube.b[0] - f.tube.a[0], f.tube.b[1] - f.tube.a[1]) || 1;
    [ux, uz] = [(f.tube.b[0] - f.tube.a[0]) / l, (f.tube.b[1] - f.tube.a[1]) / l];
  } else {
    let best = -1;
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI;
      const pr = f.pts.map((p) => p[0] * cos(a) + p[1] * sin(a));
      const w = Math.max(...pr) - Math.min(...pr);
      if (w > best) [best, ux, uz] = [w, cos(a), sin(a)];
    }
  }
  const [vx, vz] = [-uz, ux];
  const pu = f.pts.map((p) => p[0] * ux + p[1] * uz);
  const pv = f.pts.map((p) => p[0] * vx + p[1] * vz);
  const [u0, u1, v0, v1] = [Math.min(...pu), Math.max(...pu), Math.min(...pv), Math.max(...pv)];
  // Bays of about seven units each way, as rooms are.
  const nu = Math.max(1, Math.min(7, Math.round((u1 - u0) / 7)));
  const nv = Math.max(1, Math.min(4, Math.round((v1 - v0) / 7.5)));
  const ROLES: Partial<Record<Role, Role[]>> = {
    hearth: ["hearth", "sitting", "sleep", "work", "store", "nursery", "sleep"],
    tavern: ["tavern", "hearth", "sleep", "sitting", "store", "sleep", "tavern"],
    sleep: ["sleep", "sitting", "sleep", "nursery", "store", "sleep", "work"],
    work: ["work", "store", "work", "sitting", "work", "store", "work"],
  };
  const list = ROLES[role] ?? [role, "sitting", "store", role, "sleep", "store", role];
  const out: { pts: XZ[]; role: Role; cuts: { a: XZ; b: XZ }[] }[] = [];
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const [a0, a1] = [u0 + ((u1 - u0) * i) / nu, u0 + ((u1 - u0) * (i + 1)) / nu];
      const [b0, b1] = [v0 + ((v1 - v0) * j) / nv, v0 + ((v1 - v0) * (j + 1)) / nv];
      const pts = clipHalf(clipHalf(clipHalf(clipHalf(f.pts, ux, uz, a0), -ux, -uz, -a1), vx, vz, b0), -vx, -vz, -b1);
      if (pts.length < 3 || area(pts) < 2) continue;
      // Screens on its far sides inside the floor: where u = a1 and v = b1 cross its outline.
      const cuts: { a: XZ; b: XZ }[] = [];
      for (const [k, c, last] of [[0, a1, i === nu - 1], [1, b1, j === nv - 1]] as const) {
        if (last) continue;
        const on = pts.filter((p) => Math.abs((k ? p[0] * vx + p[1] * vz : p[0] * ux + p[1] * uz) - c) < 1e-6);
        if (on.length >= 2) cuts.push({ a: on[0], b: on[on.length - 1] });
      }
      out.push({ pts, role: list[(i * nv + j) % list.length], cuts });
    }
  return out.length ? out : [{ pts: f.pts, role, cuts: [] }];
}

function layoutRoom(s: HomeSpec, shape: HomeShape, f: Floor, role: Role, hh: Household, spots: (XZ | null)[], seed: number): Room {
  const fs = shape.floors;
  const big = great(s) || s.build === "skull";
  const stairs: Room["stairs"] = [];
  if (!big) {
    const down = spots[f.n - 1];
    const up = spots[f.n];
    if (f.n > 0 && down) stairs.push({ x: down[0], z: down[1], r: 0.55, to: f.n - 1 });
    if (f.n < fs.length - 1 && up) stairs.push({ x: up[0], z: up[1], r: 0.55, to: f.n + 1 });
  }
  const placed: Item[] = [];
  const rects: XZ[][] = [];
  // Keep clear: round the stairs, inside each door, and a way from the door to the stairs.
  const clear: { x: number; z: number; r: number }[] = stairs.map((q) => ({ x: q.x, z: q.z, r: q.r + 0.35 }));
  for (const d of shape.doors.filter((o) => o.floor === f.n)) clear.push({ x: d.at[0] - d.out[0] * 0.6, z: d.at[2] - d.out[2] * 0.6, r: 0.75 });
  // A place is one hall (the Yolk's pool, the library's lines); a great tent too. Homes part big floors into bays.
  const bays = big || s.place ? [{ pts: f.pts, role, cuts: [] as { a: XZ; b: XZ }[] }] : baysOf(f, role);
  // The screens between bays, each side of a gap to walk through.
  for (const { a, b } of bays.flatMap((q) => q.cuts)) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 2) continue;
    const [ux, uz] = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    const gap = 1.0;
    const w = (L - gap) / 2 - 0.08;
    if (w < 0.3) continue;
    for (const [u0] of [[0.04], [L / 2 + gap / 2]]) {
      const cx = a[0] + ux * (u0 + w / 2);
      const cz = a[1] + uz * (u0 + w / 2);
      const face = Math.atan2(-uz, ux);
      const r: Rect = { x: cx, z: cz, w, d: 0.08, face };
      const feet = corners(r).map(([x, z]) => floorY(f, x, z));
      const top = Math.max(...feet);
      placed.push({ name: "screen", key: `${f.n}/screen/${placed.filter((p) => p.name === "screen").length}`, x: cx, z: cz, y: top, face, w, d: 0.08, h: Math.min(1.2, f.h - 0.1), rest: "floor", wedge: top - Math.min(...feet) });
      rects.push(corners(r, 0.04));
    }
    // and keep the gap open
    clear.push({ x: a[0] + ux * (L / 2), z: a[1] + uz * (L / 2), r: 0.55 });
  }
  const sizeK = big ? 1 : clamp(Math.sqrt(Math.min(...bays.map((q) => area(q.pts))) / 14), 0.8, 1.1);
  const put = (fb: Floor, name: string, r: Rect, rest: Rest) => {
    const sp = CATALOG[name];
    const nth = placed.filter((p) => p.name === name).length;
    // Wedges under the feet where the floor slopes: the highest foot stands on the floor, the others on wedges.
    const feet = corners(r).map(([x, z]) => floorY(fb, x, z));
    const top = Math.max(...feet);
    // What hangs, hangs from the ceiling over it, which follows the floor's slope.
    const y = rest === "ceiling" ? floorY(fb, r.x, r.z) + fb.h - sp.h * sizeK : top;
    placed.push({ name, key: `${f.n}/${name}/${nth}`, x: r.x, z: r.z, y, face: r.face, w: r.w, d: r.d, h: sp.h * sizeK, rest, wedge: rest === "floor" || rest === "wall" ? top - Math.min(...feet) : 0 });
    rects.push(corners(r, 0.04));
  };
  let n = 0;
  for (const [bi, by] of bays.entries()) {
    const fb: Floor = { ...f, pts: by.pts };
    const want = recipe(by.role, s, hh, seed + bi * 13.7, f.n);
    // A big room is never a bare box (review 10): more of what that room holds, by its size, one thing to ten of floor.
    if (!big) {
      const room = area(by.pts);
      // A stop's works is busier than a home: more of its own tools, one to every five of floor.
      const works = by.role === "works";
      const own = want.map(([name]) => name).filter((name) => !/^(rug|lamp|screen|stool)$/.test(name));
      const more = works && own.length ? own : (MORE[by.role] ?? ["barrel", "shelf", "chest"]);
      let have = want.reduce((a, [name, k]) => a + (/^(rug|lamp|screen)$/.test(name) ? 0 : k), 0);
      for (let i = 0; have < Math.floor(room / (works ? 5 : 10)) && i < (works ? 24 : 14); i++, have++) want.push([more[i % more.length], 1]);
      // What stands free in the middle comes first, so the middle of a big room is never empty (review 15).
      const mid = CENTRE[by.role];
      if (mid && room > CENTRE_FROM) want.unshift([mid, 1]);
    }
    // Nods hang a plumb line in every room.
    if (shape.plumb) want.push(["plumb line", 1]);
    const [mx, mz] = middle(by.pts);
    // Walls of the bay that are walls of the floor (a screen line isn't a wall to stand a bed against).
    const edges = by.pts
      .map((a, i) => {
        const b = by.pts[(i + 1) % by.pts.length];
        return { a, b, l: Math.hypot(b[0] - a[0], b[1] - a[1]) };
      })
      .filter((e) => depth(f.pts, (e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2) < 0.05);
    const free = (r: Rect, margin = 0.03) => {
      if (!inside(by.pts, r, margin)) return false;
      const c = corners(r, 0.04);
      if (rects.some((q) => overlap(c, q))) return false;
      return !clear.some((q) => c.some(([x, z]) => Math.hypot(x - q.x, z - q.z) < q.r) || Math.hypot(r.x - q.x, r.z - q.z) < q.r + Math.min(r.w, r.d) / 2);
    };
    const R = Math.sqrt(area(by.pts));
    // A great tent or the arena is furnished by its size: so many stalls, cots or benches to the hundred square units.
    const many = big ? clamp(area(by.pts) / 350, 1, 14) : 1;
    for (const [name, count0] of want) {
      const sp = CATALOG[name];
      if (!sp) continue;
      const count = Math.round(count0 * many);
      const w = sp.w * sizeK;
      const d = sp.d * sizeK;
      for (let c = 0; c < count; c++) {
        n++;
        const q = dice(seed + n * 3.1);
        let done = false;
        if (sp.hangs && f.open) continue;
        if (sp.hangs) {
          // From the ceiling, over the floor, out of the way of other hanging things.
          for (let t = 0; t < 30 && !done; t++) {
            const a = dice(seed + n + t * 1.9) * TAU;
            const k = dice(seed + n * 2 + t) * 0.7;
            const r: Rect = { x: mx + sin(a) * R * 0.45 * k, z: mz + cos(a) * R * 0.45 * k, w, d, face: name === "drying line" || name === "curtain" ? a : 0 };
            if (inside(by.pts, r, 0.05) && !placed.some((p) => p.rest === "ceiling" && Math.hypot(p.x - r.x, p.z - r.z) < 0.4)) {
              put(fb, name, r, "ceiling");
              done = true;
            }
          }
          continue;
        }
        if (sp.wall) {
          // Along a wall, back to it, facing in. Longer walls first, starting where the seed says.
          const order = [...edges.keys()].sort((i, j) => edges[j].l - edges[i].l + (dice(seed + i * 5 + n) - dice(seed + j * 5 + n)) * 1.5);
          for (const i of order) {
            if (done) break;
            const e = edges[i];
            if (e.l < w + 0.1) continue;
            const ux = (e.b[0] - e.a[0]) / e.l;
            const uz = (e.b[1] - e.a[1]) / e.l;
            // inward normal: the one that points into the room
            let nx = -uz;
            let nz = ux;
            if (depth(by.pts, (e.a[0] + e.b[0]) / 2 + nx * 0.2, (e.a[1] + e.b[1]) / 2 + nz * 0.2) < 0) [nx, nz] = [-nx, -nz];
            const face = Math.atan2(nx, nz);
            const tries = Math.floor((e.l - w) / 0.12);
            for (let t = 0; t <= tries && !done; t++) {
              const u = w / 2 + ((t + Math.floor(q * (tries + 1))) % (tries + 1)) * 0.12 + 0.03;
              const r: Rect = { x: e.a[0] + ux * u + nx * (d / 2 + 0.04), z: e.a[1] + uz * u + nz * (d / 2 + 0.04), w, d, face };
              if (free(r)) {
                put(fb, name, r, "wall");
                done = true;
              }
            }
          }
          if (done) continue;
          if (sp.wall && name !== "barrel") continue;
        }
        // In the room: as deep inside as there is room, turned along the room or across.
        for (let t = 0; t < 120 && !done; t++) {
          const a = dice(seed + n * 7 + t * 0.77) * TAU;
          const k = t < 20 ? dice(seed + t) * 0.3 : dice(seed + n + t * 1.3) * 0.75;
          const face = Math.floor(dice(seed + t * 2.1 + n) * 4) * (Math.PI / 2) + (big ? dice(seed + t) * TAU : 0);
          const r: Rect = { x: mx + sin(a) * R * k * 0.6, z: mz + cos(a) * R * k * 0.6, w, d, face };
          if (free(r, 0.06)) {
            put(fb, name, r, "floor");
            done = true;
          }
        }
      }
    }
  }
  // Stools go round a table when one stands: move each to a seat of the nearest table that is free.
  const tables = placed.filter((p) => /table/.test(p.name));
  for (const st of placed.filter((p) => p.name === "stool")) {
    const t = [...tables].sort((a, b) => Math.hypot(a.x - st.x, a.z - st.z) - Math.hypot(b.x - st.x, b.z - st.z))[0];
    if (!t) break;
    for (const u of CATALOG[t.name].use ?? []) {
      const [c, si] = [cos(t.face), sin(t.face)];
      const x = t.x + u.at[0] * c + u.at[1] * si;
      const z = t.z - u.at[0] * si + u.at[1] * c;
      if (placed.some((p) => p !== st && p.name === "stool" && Math.hypot(p.x - x, p.z - z) < 0.25)) continue;
      if (depth(f.pts, x, z) < 0.15) continue;
      // not into another thing, nor onto the stairs
      const me = corners({ x, z, w: st.w, d: st.d, face: 0 }, 0.02);
      if (placed.some((p) => p !== st && p !== t && overlap(me, corners(p)))) continue;
      if (stairs.some((q) => Math.hypot(x - q.x, z - q.z) < q.r + 0.2)) continue;
      st.x = x;
      st.z = z;
      st.face = Math.atan2(t.x - x, t.z - z);
      st.y = Math.max(...corners(st).map(([cx, cz]) => floorY(f, cx, cz)));
      st.wedge = st.y - Math.min(...corners(st).map(([cx, cz]) => floorY(f, cx, cz)));
      break;
    }
  }
  const grid = walkGrid(f, placed, stairs);
  const signParts = placed.map((p) => `${p.name}@${Math.round(p.x * 2)},${Math.round(p.z * 2)},${Math.round((p.face / TAU) * 4)}`).sort();
  return { floor: f.n, role, items: placed, stairs, grid, sign: `${role}|${signParts.join(";")}`, bays: bays.map((q) => ({ pts: q.pts, role: q.role })) };
}

/** Squares people can stand on: inside the walls by 0.12, outside every thing's foot (rugs aside), off the stairs. */
export function walkGrid(f: Floor, items: Item[], stairs: Room["stairs"]): Room["grid"] {
  const xs = f.pts.map((p) => p[0]);
  const zs = f.pts.map((p) => p[1]);
  const [x0, z0] = [Math.min(...xs), Math.min(...zs)];
  // A great hall's grid is coarser: a few hundred squares across at most.
  const step = Math.max(STEP, Math.max(Math.max(...xs) - x0, Math.max(...zs) - z0) / 240);
  const n = Math.max(1, Math.ceil((Math.max(...xs) - x0) / step));
  const m = Math.max(1, Math.ceil((Math.max(...zs) - z0) / step));
  const free = new Uint8Array(n * m);
  const solid = items.filter((p) => !CATALOG[p.name]?.flat && p.rest !== "ceiling").map((p) => corners(p, 0.12));
  const hangLow = items.filter((p) => p.rest === "ceiling" && p.y - floorY(f, p.x, p.z) < 0.95).map((p) => corners(p, 0.1));
  // Only things near a square can stand on it: bucket them by square once.
  const near = new Map<number, number[]>();
  solid.forEach((q, k) => {
    const [a0, a1] = [Math.floor((Math.min(...q.map((p) => p[0])) - x0) / step) - 1, Math.floor((Math.max(...q.map((p) => p[0])) - x0) / step) + 1];
    const [b0, b1] = [Math.floor((Math.min(...q.map((p) => p[1])) - z0) / step) - 1, Math.floor((Math.max(...q.map((p) => p[1])) - z0) / step) + 1];
    for (let i = a0; i <= a1; i++) for (let j = b0; j <= b1; j++) near.set(i + j * n, [...(near.get(i + j * n) ?? []), k]);
  });
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const [x, z] = [x0 + (i + 0.5) * step, z0 + (j + 0.5) * step];
      if (depth(f.pts, x, z) < 0.14) continue;
      if (stairs.some((q) => Math.hypot(x - q.x, z - q.z) < q.r + 0.12)) continue;
      // A fine square is free where its middle is; a coarse one (a great hall) only if nothing touches it at all.
      const hw = step > 0.2 ? step / 2 : 0.01;
      const c: XZ[] = [[x - hw, z - hw], [x + hw, z - hw], [x + hw, z + hw], [x - hw, z + hw]];
      if ((near.get(i + j * n) ?? []).some((k) => overlap(c, solid[k])) || hangLow.some((q) => overlap(c, q))) continue;
      free[i + j * n] = 1;
    }
  return { x0, z0, n, m, step, free };
}
export const cornersOf = (it: Item, grow = 0) => corners(it, grow);
export { overlap };

const plans = new Map<string, Plan>();
/**
 * The plan of a home. The first time a home of a street is asked for, the whole street is laid out in register order,
 * so that no room repeats on it whichever home is opened first.
 */
export function planOf(s: HomeSpec, all: readonly HomeSpec[], shapeOf: (s: HomeSpec) => HomeShape, householdOf: (s: HomeSpec) => Household): Plan {
  const was = plans.get(s.id);
  if (was) return was;
  const street = streetOf(s);
  const used = new Set<string>();
  for (const h of all.filter((q) => streetOf(q) === street)) {
    if (plans.has(h.id)) {
      for (const r of plans.get(h.id)!.rooms) used.add(r.sign);
      continue;
    }
    plans.set(h.id, layoutHome(h, shapeOf(h), householdOf(h), used));
  }
  if (!plans.has(s.id)) plans.set(s.id, layoutHome(s, shapeOf(s), householdOf(s), used));
  return plans.get(s.id)!;
}
