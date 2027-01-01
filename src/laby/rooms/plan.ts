/**
 * The inside of every home and place, as numbers: the true outline of each floor (read from `shape.ts`, never copied),
 * how one climbs between floors, the windows and door that the outside has, what light there is, the things that
 * grew or were carved there, and where people stand, sit and lie to use them.
 *
 * The drawing (`draw.ts`), the people (`people.ts`), the checks (`checks.ts`) and the tour read the same numbers.
 */
import { clamp, dice, mix, TAU, type V3 } from "../base";
import type { Opening } from "../dwell";
import { HOME, HOMES } from "../homes";
import { girth, type Kindred } from "../plan";
import type { Level, Use } from "../room";
import { shapeOf, type BuildingShape } from "../shape";
import { SPOT } from "../spots";
import { householdOf, type Folk } from "./folk";
import { drawnNear } from "./drawn";

/** What a floor is like, by what grew. */
export type RoomKind =
  | "shaft" // a hollow trunk: a ringed shaft, galleries round an open core
  | "burl" // a swelling the trunk grew round a family
  | "stalk" // a round room in a mushroom's stalk
  | "gillhall" // the hall under a cap, its ceiling all gills
  | "terrace" // on top of a cap, under the sky
  | "hull" // inside a seedpod
  | "bud" // a lily bud on a raft, petals for walls
  | "bowl" // a woven nest, which sways
  | "tent" // silk drawn up to a point
  | "open" // a floor under the sky: drum, fountain, stair, garden
  | "hall"; // a place's own room
export type Act =
  | "stand" | "sit" | "lie" | "stir" | "chop" | "eat" | "talk" | "read" | "teach" | "weave" | "carve" | "mend" | "tend"
  | "sort" | "reach" | "bathe" | "play" | "rock" | "dance" | "look" | "sing" | "fish" | "pour" | "walk";
export interface Thing {
  key: string;
  kind: string;
  x: number;
  z: number;
  /** where it rests: the floor's height, or the top of what it hangs from */
  y: number;
  turn: number;
  /** round it takes on the floor (0 for what hangs above heads) */
  r: number;
  h: number;
  rest: "floor" | "wall" | "hang";
  /** 0 to 1, from the seed: a size or a shade */
  s: number;
  /** drawn by the outside (a terrace's stools): the rooms only seat people on it */
  outside?: boolean;
}
export interface Post {
  x: number;
  z: number;
  turn: number;
  act: Act;
  /** the thing it is at, or sits or lies on */
  at?: string;
  /** sitting or lying on that thing: it may stand inside its round */
  on?: boolean;
  /** what kind of person may take it */
  who?: "child" | "any" | "keeper";
}
export interface Light {
  p: V3;
  col: [number, number, number];
  power: number;
  r: number;
  by: "beetles" | "glim" | "gill" | "amber";
}
export interface Stair {
  from: number;
  to: number;
  kind: "wall" | "post" | "column" | "rope" | "ladder";
  x: number;
  z: number;
  /** its round on the floor below, and the hole it comes up through */
  r: number;
  /** for a wall stair: from which turn to which, and how far it stands out from the wall */
  t0: number;
  t1: number;
}
export interface Room {
  i: number;
  use: Use;
  kind: RoomKind;
  y: number;
  h: number;
  mx: number;
  mz: number;
  /** the wall's distance at N even turns, turn 0 looking to +z */
  R: number[];
  core: number;
  things: Thing[];
  posts: Post[];
  lights: Light[];
  windows: Opening[];
  door: Opening | null;
  /** a room nobody uses any more, and the sign of it */
  closed: string | null;
  /** rounds nothing may stand in: stairs, holes, the way in, what the outside reaches in with */
  keep: { x: number; z: number; r: number; why: string }[];
  /** what the plan of things was: two rooms of a street never share it */
  plan: string;
  /** how far the floor falls below `y` going out from the middle, in 8 even steps to the widest wall (a terrace on a
   *  dome); empty for a level floor */
  drop: number[];
  /** where the wood it grew in ends, when its wall is thick (a hollow in a great trunk); else empty */
  outer: number[];
  /** paths trodden between the rows of a great hall: from (x, z) to (x, z), and how wide */
  paths: [number, number, number, number, number][];
}
export interface Inside {
  id: string;
  name: string;
  sort: BuildingShape["sort"];
  form: string;
  kindred: Kindred | null;
  /** 0 poor to 1 rich: a long, crowded debt-cord */
  wealth: number;
  age: number;
  who: number;
  street: string;
  /** what is cut when it opens: round and heights */
  round: { x: number; z: number; R: number; foot: number; top: number };
  rooms: Room[];
  stairs: Stair[];
  folk: Folk[];
  shape: BuildingShape;
}

export const N = 48;
/** What is lower than this over a floor is in the way of a person (a head is at 0.92, with a little to spare). */
export const HEAD = 1.15;
export const turnAt = (i: number) => (i / N) * TAU;
/** The wall's distance at any turn. */
export const wallAt = (room: Room, t: number) => {
  const u = ((((t / TAU) * N) % N) + N) % N;
  const i = Math.floor(u);
  return mix(room.R[i], room.R[(i + 1) % N], u - i);
};
export const polarOf = (room: Room, x: number, z: number) => ({ d: Math.hypot(x - room.mx, z - room.mz), t: Math.atan2(x - room.mx, z - room.mz) });
export const at = (room: Room, t: number, d: number): [number, number] => [room.mx + Math.sin(t) * d, room.mz + Math.cos(t) * d];
/** The floor's height at a point: level, or the dome a terrace stands on. */
export const floorAt = (room: Room, x: number, z: number) => {
  if (!room.drop.length) return room.y;
  const u = clamp(Math.hypot(x - room.mx, z - room.mz) / Math.max(...room.R), 0, 1) * (room.drop.length - 1);
  const i = Math.min(room.drop.length - 2, Math.floor(u));
  return room.y + mix(room.drop[i], room.drop[i + 1], u - i);
};
/** How far a point lies inside the floor (under 0: outside it, in the wall or the core). */
export const depthIn = (room: Room, x: number, z: number) => {
  const { d, t } = polarOf(room, x, z);
  const out = wallAt(room, t) - d;
  return room.core > 0 ? Math.min(out, d - room.core) : out;
};

/** The floor of a room, from its outline, without the open core. */
export const areaOf = (r: { R: number[]; core: number }) => r.R.reduce((a, x) => a + 0.5 * x * x * (TAU / N), 0) - Math.PI * r.core * r.core;
/** A room as wide as this has groups of things standing in its middle, not only along its wall. */
export const WIDE = 30;
/** How many a home's hall holds in the evening: one to about nine of floor, two to eight. */
export const hallWant = (r: { R: number[]; core: number }) => Math.max(2, Math.min(8, Math.round(areaOf(r) / 9)));
/**
 * The widest round of bare floor in a room: its middle as far from every wall, rail, thing and way up as it is wide.
 * A floor with such a round over 3 m across reads as empty (review 15).
 */
export const emptiest = (r: Room, step = 0.25): { x: number; z: number; r: number } => {
  const Rm = Math.max(...r.R);
  let best = { x: r.mx, z: r.mz, r: 0 };
  const solid = [
    ...r.things.filter((t) => t.rest !== "hang" && t.r > 0).map((t) => ({ x: t.x, z: t.z, r: t.r })),
    // what is kept free on purpose (the way up, the way in) is not bare
    ...r.keep.map((k) => ({ x: k.x, z: k.z, r: k.r * 0.7 })),
  ];
  for (let i = -Rm; i <= Rm; i += step)
    for (let j = -Rm; j <= Rm; j += step) {
      const [x, z] = [r.mx + i, r.mz + j];
      let d = depthIn(r, x, z);
      if (d <= best.r) continue;
      for (const o of solid) d = Math.min(d, Math.hypot(o.x - x, o.z - z) - o.r);
      if (d > best.r) best = { x, z, r: d };
    }
  return best;
};
/** No bare round wider than this across on a floor that is lived in. */
export const BARE = 3;
/** How far apart two turns are, 0 to π. */
export const gap = (a: number, b: number) => Math.abs(((((a - b) % TAU) + TAU * 1.5) % TAU) - Math.PI);
/** A hole the outside's window or door makes in a room's wall: at which turn, how wide in turn, from which height to
 *  which. The drawing cuts these, and the stairs keep clear of them. */
export interface Hole { t: number; half: number; y0: number; y1: number; door: boolean }
export const holesOf = (room: Room): Hole[] => {
  const out: Hole[] = [];
  for (const w of room.windows) {
    if (w.kind === "band") continue;
    const { t } = polarOf(room, w.p[0], w.p[2]);
    const R = Math.max(0.5, wallAt(room, t));
    out.push({ t, half: Math.min(0.5, (w.w * 0.92) / R), y0: w.p[1] - w.h * 0.92, y1: w.p[1] + w.h * 0.92, door: false });
  }
  if (room.door) {
    const { t } = polarOf(room, room.door.p[0], room.door.p[2]);
    const R = Math.max(0.5, wallAt(room, t));
    out.push({ t, half: Math.min(0.6, (room.door.w * 0.95) / R), y0: room.y - 0.1, y1: room.y + room.door.h * 0.98, door: true });
  }
  return out;
};
/** A wall stair's steps: where each stands (turn, top) and how many; the drawing and the checks read the same. */
export const wallSteps = (st: Stair, a: Room, b: Room) => {
  const dy = b.y - a.y;
  const n = Math.max(4, Math.round(dy / 0.17));
  return Array.from({ length: n }, (_, i) => {
    const t = mix(st.t0, st.t1, (i + 0.5) / n);
    const R = wallAt(a, t);
    // each step is as wide as the turn it takes, so they touch: one stair grown out of the wall, not loose tiles
    const half = clamp((Math.abs(st.t1 - st.t0) / n) * R * 0.56, 0.21, 0.42);
    return { t, y: a.y + ((i + 1) / n) * dy, R, half };
  });
};
/** How far a wall step stands out of the wall, how deep the wood that holds it goes under it, and its rail. */
export const STEP = { out: 0.62, under: 0.42, rail: 0.6 };
/** The body of a way up as columns on the floor plan, each with the heights it fills: steps with what holds them and
 *  their rail, a hollow column, a stem, a rope or ladder. */
export const stairBody = (st: Stair, a: Room, b: Room): { x: number; z: number; y0: number; y1: number }[] => {
  const out: { x: number; z: number; y0: number; y1: number }[] = [];
  if (st.kind === "wall") {
    for (const s of wallSteps(st, a, b)) {
      const R = s.R;
      for (const du of [-1, 0, 1])
        for (const d of [R - 0.02, R - STEP.out / 2, R - STEP.out]) {
          const [x, z] = at(a, s.t + (du * s.half) / R, d);
          out.push({ x, z, y0: s.y - STEP.under, y1: s.y + STEP.rail });
        }
    }
    return out;
  }
  const top = st.kind === "post" ? b.y + 0.9 : b.y;
  for (let k = 0; k < 8; k++) out.push({ x: st.x + Math.sin((k / 8) * TAU) * st.r, z: st.z + Math.cos((k / 8) * TAU) * st.r, y0: a.y, y1: top });
  out.push({ x: st.x, z: st.z, y0: a.y, y1: top });
  return out;
};
/** Does a way up stand in front of a window or door of these rooms? The holes it would cross, by turn. */
export const stairCrosses = (st: Stair, a: Room, b: Room): Hole[] => {
  const body = stairBody(st, a, b);
  const hit: Hole[] = [];
  for (const r of [a, b])
    for (const h of holesOf(r)) {
      // the arrival over a door is the room above's matter: a door is only crossed by the foot of a stair in its room
      if (h.door && r !== a) continue;
      if (body.some((q) => {
        const { d, t } = polarOf(r, q.x, q.z);
        // in front of it: within a long stride of the wall, or less in a small room, where the middle is not far off
        const W = wallAt(r, t);
        return gap(t, h.t) < h.half + 0.06 && W - d < Math.min(0.9, 0.45 * W) && q.y1 > h.y0 - 0.05 && q.y0 < h.y1 + 0.05;
      })) hit.push(h);
    }
  return hit;
};

// ── what each form's floors are ───────────────────────────────────────
const kindOf = (s: BuildingShape, f: Level, i: number): RoomKind => {
  const last = s.floors.length - 1;
  switch (s.form) {
    case "hollow": return "shaft";
    case "burl": return "burl";
    case "shelf":
    case "parasol": return i === last ? "terrace" : i === last - 1 ? "gillhall" : "stalk";
    case "pod": return "hull";
    case "raft": return "bud";
    case "nest": return "bowl";
    case "tent": return "tent";
    case "greatcap": return i === last ? "gillhall" : "stalk";
    case "drum": case "fountain": case "stair": case "upside": return "open";
    default: return f.use === "pool" && s.sort === "venue" ? "open" : "hall";
  }
};

// ── what stands in a room ─────────────────────────────────────────────
/** Size and manner of every kind of thing: round on the floor, height, against the wall, hung up. */
interface Def { r: number; h: number; wall?: boolean; hang?: boolean; posts?: (t: Thing) => Post[] }
const side = (t: Thing, d: number, a = 0): [number, number] => [t.x + Math.sin(t.turn + a) * d, t.z + Math.cos(t.turn + a) * d];
const post = (t: Thing, d: number, a: number, act: Act, o: Partial<Post> = {}): Post => {
  const [x, z] = side(t, d, a);
  return { x, z, turn: t.turn + a + Math.PI, act, at: t.key, ...o };
};
const sitOn = (act: Act) => (t: Thing): Post[] => [{ x: t.x, z: t.z, turn: t.turn, act, at: t.key, on: true }];
export const DEFS: Record<string, Def> = {
  // to sit and eat
  table: { r: 0.42, h: 0.38 },
  stool: { r: 0.15, h: 0.22, posts: sitOn("eat") },
  bench: { r: 0.3, h: 0.22, wall: true, posts: sitOn("talk") },
  cushion: { r: 0.2, h: 0.12, posts: sitOn("talk") },
  mat: { r: 0.42, h: 0.02 },
  // to sleep
  // whoever lies in it, and whoever makes it or sits by it
  bed: { r: 0.52, h: 0.3, wall: true, posts: (t) => [{ x: t.x, z: t.z, turn: t.turn + Math.PI / 2, act: "lie", at: t.key, on: true }, post(t, 0.72, 0, "sort")] },
  // slung along the wall above the floor: it takes little of it
  hammock: { r: 0.46, h: 0.5, wall: true, posts: (t) => [{ x: t.x, z: t.z, turn: t.turn + Math.PI / 2, act: "lie", at: t.key, on: true }, post(t, 0.62, 0, "rock")] },
  cradle: { r: 0.24, h: 0.3, posts: (t) => [post(t, 0.42, 0, "rock")] },
  // to cook and keep
  pot: { r: 0.32, h: 0.45, posts: (t) => [post(t, 0.55, 0, "stir"), post(t, 0.55, 2.2, "chop")] },
  board: { r: 0.3, h: 0.36, wall: true, posts: (t) => [post(t, 0.5, 0, "chop")] },
  shelf: { r: 0.22, h: 0.9, wall: true, posts: (t) => [post(t, 0.5, 0, "reach")] },
  jars: { r: 0.26, h: 0.3, wall: true, posts: (t) => [post(t, 0.5, 0, "sort")] },
  baskets: { r: 0.28, h: 0.26, posts: (t) => [post(t, 0.5, 0, "sort")] },
  sacks: { r: 0.3, h: 0.3, wall: true },
  gourds: { r: 0, h: 0.6, hang: true },
  herbs: { r: 0, h: 0.5, hang: true },
  rope: { r: 0.24, h: 0.16 },
  chest: { r: 0.26, h: 0.24, wall: true, posts: (t) => [post(t, 0.45, 0, "sort")] },
  cords: { r: 0.08, h: 0.8, wall: true, posts: (t) => [post(t, 0.45, 0, "look")] },
  // crafts
  loom: { r: 0.42, h: 0.8, posts: (t) => [post(t, 0.42, 0, "weave", { who: "keeper" })] },
  carving: { r: 0.36, h: 0.32, posts: (t) => [post(t, 0.5, 0, "carve", { who: "keeper" })] },
  saplings: { r: 0.3, h: 0.5, wall: true, posts: (t) => [post(t, 0.5, 0, "tend")] },
  birthseed: { r: 0.16, h: 0.45, posts: (t) => [post(t, 0.36, 0.3, "tend")] },
  nets: { r: 0.3, h: 0.9, wall: true, posts: (t) => [post(t, 0.55, 0, "mend", { who: "keeper" })] },
  vats: { r: 0.34, h: 0.4, posts: (t) => [post(t, 0.56, 0, "stir")] },
  spindle: { r: 0.22, h: 0.45, posts: (t) => [post(t, 0.4, 0, "weave")] },
  slab: { r: 0.28, h: 0.4, posts: (t) => [post(t, 0.45, 0, "read"), post(t, 0.55, 1.6, "teach", { who: "keeper" })] },
  scrolls: { r: 0.24, h: 0.8, wall: true, posts: (t) => [post(t, 0.48, 0, "read")] },
  tub: { r: 0.42, h: 0.34, posts: (t) => [{ x: t.x, z: t.z, turn: t.turn, act: "bathe", at: t.key, on: true }] },
  plants: { r: 0.2, h: 0.5, wall: true, posts: (t) => [post(t, 0.44, 0, "tend")] },
  orchids: { r: 0, h: 0.5, hang: true },
  finches: { r: 0.18, h: 0.9, posts: (t) => [post(t, 0.45, 0, "tend", { who: "keeper" })] },
  // a hearth fungus grown from the floor: squat glowing caps that warm the hands round it, the home's fire
  hearthcap: { r: 0.3, h: 0.34, posts: (t) => [post(t, 0.55, 0, "look"), post(t, 0.55, 2.4, "talk")] },
  // a low basket of cloth being mended, a spool and a bone needle on top
  sewing: { r: 0.22, h: 0.2, posts: (t) => [post(t, 0.4, 0, "mend"), post(t, 0.4, 2.6, "mend")] },
  drum: { r: 0.16, h: 0.3, posts: (t) => [post(t, 0.35, 0, "play")] },
  toys: { r: 0.22, h: 0.06, posts: (t) => [post(t, 0.32, 0.4, "play", { who: "child" }), post(t, 0.32, 2.8, "play", { who: "child" })] },
  masks: { r: 0.1, h: 0.7, wall: true, posts: (t) => [post(t, 0.5, 0, "look")] },
  /** a long table grown from a root, with a bench along each side: where a hall eats */
  longtable: { r: 1.15, h: 0.38, posts: (t) => [-0.7, 0, 0.7].flatMap((a) => [-1, 1].map((sd): Post => {
    const [x, z] = [t.x + Math.cos(t.turn) * a + Math.sin(t.turn) * sd * 0.5, t.z - Math.sin(t.turn) * a + Math.cos(t.turn) * sd * 0.5];
    return { x, z, turn: t.turn + (sd > 0 ? Math.PI : 0), act: "eat", at: t.key, on: true };
  })) },
  /** a ring of river stones round a bed of glim, three pots on it, cooks all round */
  hearth: { r: 0.95, h: 0.5, posts: (t) => [0, 1.6, 3.2, 4.7].map((a, k) => post(t, 1.3, a, k === 3 ? "chop" : "stir", { who: "keeper" })) },
  /** a long cabinet of seed drawers, open on both sides, each drawer with its story tied on */
  stacks: { r: 1.1, h: 1.2, posts: (t) => [-0.6, 0.6].flatMap((a) => [-1, 1].map((sd) => {
    const [x, z] = [t.x + Math.cos(t.turn) * a + Math.sin(t.turn) * sd * 0.62, t.z - Math.sin(t.turn) * a + Math.cos(t.turn) * sd * 0.62];
    return { x, z, turn: t.turn + (sd > 0 ? Math.PI : 0), act: "sort" as Act, at: t.key };
  })) },
  /** a shell a Mossback could sit in: the Court's six seats, each grown to its sitter */
  greatshell: { r: 1.5, h: 1.6, posts: (t) => [post(t, 1.9, 0, "talk"), post(t, 1.9, 0.7, "look"), post(t, 1.9, -0.7, "look")] },
  /** a rack of cane, shelf over shelf of jars, sacks and gourds */
  rack: { r: 0.45, h: 1.3, wall: true, posts: (t) => [post(t, 0.75, 0, "sort")] },
  /** beans and seeds spread to dry on a low tray: the roof is good for sunning beans and grandparents */
  beans: { r: 0.24, h: 0.18, posts: (t) => [post(t, 0.42, 0, "sort"), post(t, 0.42, Math.PI, "sort")] },
  /** woven mats and dyed silk hung on the wall, so a wall says whose it is */
  hanging: { r: 0.05, h: 0.9, wall: true },
  /** a shade of leaf or silk tied to a terrace's rail: room for beans and grandparents to sun under */
  awning: { r: 0.05, h: 1.3, wall: true },
  // light
  beetles: { r: 0, h: 0.3, hang: true },
  glimrun: { r: 0.06, h: 1, wall: true },
  // the places' own
  stage: { r: 1.6, h: 0.18, posts: (t) => [0, 1, 2].map((k) => ({ x: t.x + Math.sin(k * 2.1) * 0.8, z: t.z + Math.cos(k * 2.1) * 0.8, turn: t.turn, act: "dance" as Act, at: t.key, on: true })) },
  tiers: { r: 0.5, h: 0.4, wall: true, posts: (t) => [-0.35, 0.35].map((a) => post(t, 0.05, a, "look", { on: true })) },
  counter: { r: 0.46, h: 0.36, posts: (t) => [post(t, 0.62, 0, "talk", { who: "keeper" }), post(t, 0.62, Math.PI, "talk")] },
  basin: { r: 0.9, h: 0.3, posts: (t) => [{ x: t.x, z: t.z, turn: t.turn, act: "bathe", at: t.key, on: true }] },
  engine: { r: 0.6, h: 1.4, posts: (t) => [post(t, 0.85, 0, "tend", { who: "keeper" })] },
  drawers: { r: 0.3, h: 1.1, wall: true, posts: (t) => [post(t, 0.52, 0, "sort")] },
  mendbed: { r: 0.55, h: 0.5, wall: true, posts: (t) => [{ x: t.x, z: t.z, turn: t.turn + Math.PI / 2, act: "lie", at: t.key, on: true }, post(t, 0.75, 0, "tend", { who: "keeper" })] },
  plinth: { r: 0.22, h: 0.4, posts: (t) => [post(t, 0.5, 0, "look")] },
  shellseat: { r: 0.4, h: 0.55, wall: true, posts: sitOn("talk") },
  doorgrew: { r: 0.3, h: 1.4, wall: true, posts: (t) => [post(t, 0.9, 0, "look")] },
  cloudbed: { r: 1.2, h: 0.3 },
  flowers: { r: 0.18, h: 0.5, posts: (t) => [post(t, 0.4, 0, "talk")] },
  banners: { r: 0, h: 0.6, hang: true },
  fishhole: { r: 0.4, h: 0.06, posts: (t) => [post(t, 0.55, 0, "fish")] },
  bowls: { r: 0.3, h: 0.28, posts: (t) => [post(t, 0.48, 0, "pour")] },
};

/** What a room of each use holds, by kindred; a `?` thing comes only in some plans, `*` only in richer homes. */
const WANTS: Record<Use, Record<Kindred | "place", string[]>> = {
  hall: { bole: ["table", "stool", "stool", "stool", "bench", "shelf", "cords", "?mat", "*chest", "?plants", "?drum"], cap: ["table", "stool", "stool", "stool", "stool", "bench", "jars", "?mat", "*chest", "?herbs"], reed: ["mat", "cushion", "cushion", "bowls", "nets", "?baskets"], skein: ["mat", "cushion", "cushion", "?spindle", "?orchids", "cords"], place: ["table", "stool", "stool", "stool", "stool", "bench", "bench", "shelf"] },
  kitchen: { bole: ["pot", "board", "shelf", "jars", "table", "stool", "stool", "herbs", "?gourds"], cap: ["pot", "pot", "board", "board", "jars", "shelf", "table", "stool", "stool", "herbs", "gourds"], reed: ["pot", "board", "bowls", "baskets", "?gourds"], skein: ["pot", "board", "gourds", "?jars"], place: ["pot", "pot", "pot", "board", "board", "jars", "shelf", "table", "stool", "stool", "herbs"] },
  sleep: { bole: ["bed", "bed", "chest", "?plants", "?cradle"], cap: ["bed", "bed", "cushion", "?chest"], reed: ["bed", "bed", "?baskets"], skein: ["hammock", "hammock", "?orchids"], place: ["bed", "bed", "bed", "chest"] },
  work: { bole: ["carving", "saplings", "shelf", "stool", "?rope"], cap: ["vats", "vats", "jars", "shelf", "?board"], reed: ["nets", "nets", "rope", "cushion", "baskets"], skein: ["loom", "spindle", "baskets", "?rope"], place: ["loom", "loom", "vats", "carving", "baskets", "shelf"] },
  store: { bole: ["sacks", "jars", "baskets", "rope", "gourds"], cap: ["jars", "jars", "sacks", "baskets", "gourds"], reed: ["baskets", "nets", "rope", "sacks"], skein: ["baskets", "rope", "gourds"], place: ["sacks", "jars", "baskets", "rope", "sacks"] },
  terrace: { bole: ["beans", "plants", "cushion", "?baskets", "?mat", "?drum", "?toys"], cap: ["beans", "baskets", "cushion", "?plants", "?cushion", "?mat", "?drum", "?bowls", "?toys"], reed: ["beans", "baskets", "?cushion", "?mat", "?bowls", "?drum"], skein: ["beans", "cushion", "?spindle", "?plants", "?toys", "?baskets", "?drum"], place: ["cushion"] },
  deck: { bole: ["mat", "cushion"], cap: ["mat", "cushion"], reed: ["fishhole", "cushion", "nets", "baskets"], skein: ["cushion"], place: ["cushion", "cushion"] },
  nursery: { bole: ["cradle", "toys", "birthseed", "bed", "?drum"], cap: ["cradle", "toys", "bed", "birthseed"], reed: ["cradle", "toys", "birthseed"], skein: ["cradle", "toys", "birthseed", "?orchids"], place: ["cradle", "cradle", "toys"] },
  study: { bole: ["slab", "scrolls", "stool", "stool", "?finches"], cap: ["slab", "scrolls", "cushion"], reed: ["slab", "cushion"], skein: ["slab", "cushion"], place: ["slab", "slab", "scrolls", "scrolls", "stool", "stool"] },
  bath: { bole: ["tub", "jars"], cap: ["tub", "jars", "plants", "bench"], reed: ["tub"], skein: ["tub"], place: ["basin", "bench", "jars"] },
  loft: { bole: ["bed", "cushion", "?finches"], cap: ["bed", "cushion"], reed: ["bed", "?nets"], skein: ["hammock", "?orchids", "cushion"], place: ["bed"] },
  stage: { bole: [], cap: [], reed: [], skein: [], place: ["stage", "drum", "drum", "bench"] },
  seats: { bole: [], cap: [], reed: [], skein: [], place: ["tiers", "tiers", "tiers", "tiers", "stage"] },
  shop: { bole: [], cap: [], reed: [], skein: [], place: ["counter", "shelf", "shelf", "jars", "baskets", "cords"] },
  table: { bole: [], cap: [], reed: [], skein: [], place: ["table", "table", "stool", "stool", "stool", "stool", "stool", "stool", "banners"] },
  pool: { bole: [], cap: [], reed: [], skein: [], place: ["basin", "bench", "plants"] },
  machine: { bole: [], cap: [], reed: [], skein: [], place: ["engine", "baskets", "rope"] },
  seeds: { bole: [], cap: [], reed: [], skein: [], place: ["drawers", "drawers", "drawers", "slab", "stool", "birthseed"] },
  heal: { bole: [], cap: [], reed: [], skein: [], place: ["mendbed", "mendbed", "jars", "herbs", "plants"] },
  show: { bole: [], cap: [], reed: [], skein: [], place: ["plinth", "plinth", "plinth", "masks", "bench"] },
  still: { bole: [], cap: [], reed: [], skein: [], place: ["bench", "bench", "bench", "plants"] },
  garden: { bole: [], cap: [], reed: [], skein: [], place: ["plants", "plants", "orchids", "baskets"] },
  council: { bole: [], cap: [], reed: [], skein: [], place: ["shellseat", "shellseat", "shellseat", "shellseat", "shellseat", "shellseat"] },
};
const EXTRA = ["awning", "cords", "plants", "mat", "cushion", "drum", "bowls", "toys", "baskets", "jars"];
/** One thing found nowhere else, for the places that make people stop. */
const OWN: Record<string, string[]> = {
  noodles: ["banners", "pot", "pot"],
  post: ["flowers", "flowers", "flowers"],
  museum: ["plinth", "plinth"],
  rain: ["cloudbed"],
  wrong: ["cords"],
  mending: ["mendbed"],
  heart: ["doorgrew"],
};

// ── the household's wealth, and the street that two same rooms may not share ─
const wealthOf = (s: BuildingShape) => {
  const h = HOME[s.id];
  if (!h) return 0.6;
  const rich = { barter: 0.12, supper: 0.08, crown: 0.06 } as Record<string, number>;
  return clamp(0.12 + h.age * 0.13 + clamp((h.r - 2.8) / 4) * 0.22 + (rich[h.district] ?? 0) + dice(h.seed + 0.55) * 0.2);
};
export const streetOf = (id: string) => {
  const h = HOME[id];
  if (!h) return `place:${id}`;
  if (h.host === "anwe") return `anwe:${Math.floor(h.door.p[1] / 30)}`;
  if (h.host === "water") return `water:${Math.round(h.p[0] / 55)},${Math.round(h.p[2] / 55)}`;
  if (h.host.startsWith("elder")) return h.host;
  return `${h.host}:${Math.round(h.p[0] / 40)},${Math.round(h.p[2] / 40)}`;
};
let streets: Map<string, string[]> | null = null;
const streetMates = (id: string) => {
  if (!streets) {
    streets = new Map();
    for (const h of HOMES) {
      const k = streetOf(h.id);
      const l = streets.get(k);
      if (l) l.push(h.id);
      else streets.set(k, [h.id]);
    }
  }
  return streets.get(streetOf(id)) ?? [id];
};

// ── laying out one floor ──────────────────────────────────────────────
interface Want { kind: string; opt: boolean; rich: boolean; group?: string }
const wantsOf = (use: Use, kindred: Kindred | "place"): Want[] =>
  (WANTS[use]?.[kindred] ?? WANTS.hall[kindred]).map((w) => ({ kind: w.replace(/^[?*]/, ""), opt: w.startsWith("?"), rich: w.startsWith("*") }));

/** Whether a round fits on the floor: inside the wall and out of the core, clear of what is kept free and of others. */
/** `thin`: long along the wall and narrow across it (a hammock), so it may reach over toward the open core. */
const fits = (room: Room, x: number, z: number, r: number, pad = 0.08, thin = false) => {
  if (thin && room.core > 0) {
    const q = polarOf(room, x, z);
    if (wallAt(room, q.t) - q.d < r * 0.5 + pad || q.d - room.core < 0.2) return false;
  } else if (depthIn(room, x, z) < r + pad) return false;
  // the wall is not round: look at both sides of the round too
  const { d, t } = polarOf(room, x, z);
  if (d > 0.01) for (const a of [-1, 1]) if (wallAt(room, t + (a * r) / Math.max(d, r)) - d < r * 0.7 + pad) return false;
  // a thin thing turns its narrow side to the middle: a hole or stair there needs only that much room
  for (const k of room.keep) {
    const across = thin && Math.hypot(k.x - room.mx, k.z - room.mz) < 0.3 ? 0.16 : r;
    if (Math.hypot(k.x - x, k.z - z) < k.r + across) return false;
  }
  for (const o of room.things) if (o.r > 0 && Math.hypot(o.x - x, o.z - z) < o.r + r + 0.12) return false;
  return true;
};
const PERSON = 0.13;
/** What is in the way of a person: what stands 0.14 or more high (a rug, toys on the floor, a cushion are stepped
 *  over); a hole in the floor always is. */
export const inTheWay = (t: Thing) => t.r > 0 && (t.h >= 0.14 || t.kind === "fishhole");
/** A spot a person can stand on: in the floor, out of every thing's round but the one they use. */
export const standable = (room: Room, x: number, z: number, own?: string, r = PERSON) => {
  if (depthIn(room, x, z) < r + 0.05) return false;
  for (const k of room.keep) if (k.why !== "door" && Math.hypot(k.x - x, k.z - z) < k.r + r * 0.5) return false;
  for (const o of room.things) if (o.key !== own && inTheWay(o) && Math.hypot(o.x - x, o.z - z) < o.r + r) return false;
  return true;
};

const layout = (room: Room, wants: Want[], wealth: number, seed: number, plan: number, ins: [number, number][]) => {
  const big = (g: ReturnType<typeof grid>) => g.size.filter((n) => n >= 4).length;
  const g0 = grid(room, Math.min(...room.R) - room.core > 6 ? 0.4 : GRID);
  let parts = big(g0);
  const open0 = ins.map(([x, z]) => g0.near(x, z, 0.8)).filter((q) => q >= 0).length;
  /**
   * A thing may stand there if it fits, leaves the free floor in as many pieces as before, and somebody can get from
   * the way in to a spot of its own.
   */
  // a hall so wide that nothing can shut a part of it off needs no walking grid for each thing
  const wide = Math.min(...room.R) - room.core > 6;
  const ok = (t: Thing, pad: number) => {
    if (!fits(room, t.x, t.z, t.r, pad, t.kind === "hammock")) return false;
    room.things.push(t);
    // a wide hall is looked at on a coarser grid, or laying it out would take seconds
    const g = grid(room, wide ? 0.4 : GRID);
    room.things.pop();
    const n = big(g);
    if (n > parts) return false;
    const ways = ins.map(([x, z]) => g.near(x, z, 0.8)).filter((q) => q >= 0);
    // nothing stands on the way in
    if (ways.length < open0) return false;
    // it, and every thing already there, keeps a spot one can walk to
    const usable = (u: Thing) => {
      const posts = DEFS[u.kind]?.posts?.(u) ?? [];
      if (!posts.length) return true;
      room.things.push(t);
      const yes = posts.some((p) => (p.on ? ways.includes(g.near(u.x, u.z, u.r + 0.55)) : standable(room, p.x, p.z, u.key) && ways.includes(g.near(p.x, p.z, 0.5))));
      room.things.pop();
      return yes;
    };
    if (ways.length && !(usable(t) && room.things.every(usable))) return false;
    parts = n;
    return true;
  };
  const rnd = (k: number) => dice(seed * 0.731 + k * 1.913 + plan * 7.37);
  const chosen = wants.filter((w, k) => (w.rich ? wealth > 0.55 : true) && (!w.opt || rnd(k + 50) < 0.55));
  // Things stand in groups that say what is done there: a table and its stools, the pot and the board, the beds.
  // Each group has its own part of the room; a plan turns them all round from the door and changes their order.
  const groupOf = (w: Want) => w.group ?? GROUP[w.kind] ?? (room.use === "kitchen" && w.kind === "jars" ? "hearth" : "any");
  const names = [...new Set(chosen.map((w) => groupOf(w)).filter((g) => g !== "any" && g !== "light"))];
  if (rnd(3) < 0.5) names.reverse();
  const spin = rnd(1) * TAU;
  const doorT = room.door ? Math.atan2(room.door.p[0] - room.mx, room.door.p[2] - room.mz) : null;
  const anchors = new Map<string, { t: number; d: number }>();
  // the groups that gather in a wide room: the first in its middle (when it has no open core), the others round it
  const gathered = [...new Set(chosen.filter((w) => w.group).map((w) => w.group!))];
  const wideRoom = areaOf(room) >= WIDE;
  names.forEach((g, i) => {
    let t = spin + (i / Math.max(1, names.length)) * TAU + (rnd(i + 20) - 0.5) * 0.5;
    // nobody puts the beds in the doorway
    if (doorT !== null && Math.abs(Math.atan2(Math.sin(t - doorT), Math.cos(t - doorT))) < 0.5) t += 0.9;
    const W = wallAt(room, t);
    const gi = gathered.indexOf(g);
    if (gi >= 0 && wideRoom) {
      if (gi === 0 && room.core === 0 && areaOf(room) >= 45) anchors.set(g, { t, d: 0 });
      else anchors.set(g, { t, d: room.core > 0 ? mix(room.core, W, 0.5) : areaOf(room) < 60 ? mix(0.6, W, 0.4) : mix(1, W, 0.56) });
      return;
    }
    const middle = MIDDLE.has(g);
    anchors.set(g, { t, d: middle ? mix(room.core + 0.9, W, room.core > 0 ? 0.5 : 0.42) : W });
  });
  const anchorOf = (g: string, k: number) => anchors.get(g) ?? { t: spin + rnd(k * 7) * TAU, d: mix(room.core + 0.6, wallAt(room, spin), 0.6) };
  const order = chosen.map((w, k) => ({ w, k: names.indexOf(groupOf(w)) * 10 + (SECOND.has(w.kind) ? 5 : 0) + rnd(k + 9) }));
  order.sort((a, b) => a.k - b.k);
  const counts: Record<string, number> = {};
  const members: Record<string, number> = {};
  const tables: Record<string, Thing[]> = {};
  const place = (w: Want) => {
    const def = DEFS[w.kind];
    if (!def) return;
    const n = (counts[w.kind] = (counts[w.kind] ?? 0) + 1);
    // every other jar of beetles hangs over the table, where people eat by its light
    const g = w.kind === "beetles" && n % 2 === 0 && anchors.has("eat") ? "eat" : groupOf(w);
    const m = (members[g] = (members[g] ?? 0) + 1) - 1;
    const key = `${room.i}/${w.kind}/${n}`;
    const s = rnd(n * 13 + w.kind.length);
    // small rooms have smaller things; beds and hammocks stay as long as a sleeper
    const scale = (room.kind === "stalk" || room.kind === "bowl" || room.kind === "tent") && w.kind !== "hammock" && w.kind !== "bed" ? 0.85 : 1;
    const r = def.r * scale;
    const A = anchorOf(g, n);
    const side = m % 2 ? 1 : -1;
    let placed: Thing | null = null;
    if (def.hang) {
      // hung from the ceiling over its group, where one doesn't walk into it
      for (let k = 0; k < 30 && !placed; k++) {
        const t = A.t + (rnd(k * 3 + n) - 0.5) * (0.6 + k * 0.1);
        const d = mix(room.core + 0.4, wallAt(room, t) - 0.35, 0.65 + rnd(k + 2) * 0.3);
        if (d < room.core + 0.3) continue;
        const [x, z] = at(room, t, d);
        if (depthIn(room, x, z) < 0.15) continue;
        placed = { key, kind: w.kind, x, z, y: room.y + room.h - 0.05, turn: t + Math.PI, r: 0, h: def.h, rest: "hang", s };
      }
    } else if ((w.kind === "stool" || w.kind === "cushion") && (tables[g]?.length || (!w.group && tables.eat?.length))) {
      // round the table of its group
      const list = tables[g]?.length ? tables[g] : tables.eat;
      const tb = list[(n - 1) % list.length];
      for (let k = 0; k < 24 && !placed; k++) {
        const a = tb.turn + (n - 1) * 1.7 + k * 0.45 + rnd(k) * 0.3;
        const d = tb.r + r + 0.14;
        const [x, z] = [tb.x + Math.sin(a) * d, tb.z + Math.cos(a) * d];
        const c: Thing = { key, kind: w.kind, x, z, y: room.y, turn: a + Math.PI, r, h: def.h, rest: "floor", s };
        if (ok(c, 0.06)) placed = c;
      }
    }
    if (!placed && !def.hang)
      for (let k = 0; k < 70 && !placed; k++) {
        // near its group first, wider with each try; the last tries anywhere
        const wide2 = k > 50;
        let t: number;
        let d: number;
        if (def.wall) {
          const W0 = wallAt(room, A.t);
          const along = (0.55 + r) * Math.ceil(m / 2) * side + (k ? (rnd(k * 5 + n) - 0.5) * (0.6 + k * 0.25) : 0);
          t = wide2 ? spin + rnd(k * 7 + n) * TAU : A.t + along / Math.max(1, W0);
          d = wallAt(room, t) - r - 0.06;
        } else {
          const [ax, az] = at(room, A.t, A.d);
          const ring = m === 0 && k === 0 ? 0 : 0.35 + m * 0.28 + k * 0.1;
          const a = rnd(k * 11 + n * 3) * TAU;
          const [x0, z0] = wide2 ? at(room, spin + rnd(k * 7 + n) * TAU, mix(room.core + r + 0.35, wallAt(room, 0) - r - 0.35, rnd(k))) : [ax + Math.sin(a) * ring, az + Math.cos(a) * ring];
          const q = polarOf(room, x0, z0);
          t = q.t;
          d = q.d;
          // what stands free and is not at the wall keeps a step from it
          const W = wallAt(room, t);
          if (d > W - r - 0.3) d = W - r - 0.3;
        }
        if (d < 0) continue;
        const [x, z] = at(room, t, d);
        // what stands at the wall faces the room, the rest faces the middle of its group
        const face = def.wall ? t + Math.PI : Math.atan2(at(room, A.t, A.d)[0] - x, at(room, A.t, A.d)[1] - z) + (m === 0 ? Math.PI : 0);
        const c: Thing = { key, kind: w.kind, x, z, y: room.y, turn: Number.isFinite(face) ? face : t + Math.PI, r, h: def.h, rest: def.wall ? "wall" : "floor", s };
        if (ok(c, def.wall ? 0.02 : 0.1)) placed = c;
      }
    if (!placed) return;
    if (placed.rest !== "hang") placed.y = floorAt(room, placed.x, placed.z);
    room.things.push(placed);
    if (w.kind === "table" || w.kind === "counter" || w.kind === "mat" || w.kind === "slab" || (w.group && (tables[g]?.length ?? 0) === 0 && def.r >= 0.3)) (tables[g] ??= []).push(placed);
  };
  for (const { w } of order) place(w);
  // No bare floor: a thing to every ten of it, small things of the room's use where nothing larger fits
  if (room.kind !== "open") {
    const fill = room.kind === "terrace" ? ["beans", "cushion", "baskets", "bowls", "drum", "cushion"] : (FILL[room.use] ?? FILL.hall!);
    const count = () => room.things.filter((t) => t.rest !== "hang" && t.r > 0 && !t.outside && !["mat", "hanging", "beetles", "glimrun", "cords", "fishhole"].includes(t.kind)).length;
    const want = Math.max(2, Math.ceil(areaOf(room) / 10));
    for (let k = 0; k < 40 && count() < want; k++) place({ kind: fill[k % fill.length], opt: false, rich: false });
    // and no bare round over 3 m across: what is used there is set down in the middle of it, a table or a mat with
    // what goes with it, until the floor is lived in all over
    const set = BARE_SETS[room.use] ?? BARE_SETS.sleep!;
    for (let k = 0; k < (room.kind === "terrace" ? 0 : 14); k++) {
      const e = emptiest(room, 0.3);
      if (e.r * 2 <= BARE - 0.15) break;
      const g = `bare${k}`;
      const { d, t } = polarOf(room, e.x, e.z);
      anchors.set(g, { t, d });
      const had = room.things.length;
      for (const kind of set[k % 2 ? 1 : 0] ?? set[0]) place({ kind, opt: false, rich: false, group: g });
      // where the set does not fit, something small that does
      for (const kind of ["baskets", "cushion", "stool"]) if (room.things.length === had) place({ kind, opt: false, rich: false, group: g });
      if (room.things.length === had) break;
    }
  }
};
/** What is set down in a bare round of floor, by the room's use: two sets, taken by turns. */
const BARE_SETS: Partial<Record<Use, string[][]>> = {
  hall: [["table", "stool", "stool", "stool", "bowls"], ["mat", "cushion", "cushion", "cushion", "drum"]],
  kitchen: [["table", "stool", "stool", "bowls"], ["mat", "baskets", "bowls", "cushion"]],
  table: [["table", "stool", "stool", "stool"], ["table", "stool", "stool"]],
  study: [["slab", "stool", "stool"], ["mat", "cushion", "cushion", "scrolls"]],
  work: [["table", "stool", "stool", "baskets"], ["mat", "rope", "cushion", "baskets"]],
  store: [["baskets", "baskets", "rope", "baskets"], ["table", "baskets", "stool"]],
  sleep: [["mat", "cushion", "cushion", "toys"], ["mat", "cushion", "baskets", "cushion"]],
  loft: [["mat", "cushion", "cushion", "baskets"], ["mat", "cushion", "toys"]],
  nursery: [["mat", "toys", "cushion", "cushion"], ["cradle", "cushion", "toys"]],
  bath: [["mat", "cushion", "jars"], ["mat", "cushion", "bowls"]],
  deck: [["mat", "cushion", "cushion", "bowls"], ["mat", "baskets", "cushion"]],
  shop: [["table", "baskets", "baskets", "stool"], ["mat", "baskets", "bowls"]],
  show: [["plinth", "plinth", "plinth"], ["bench", "plinth"]],
};
/** Small things of a room's use that fill a bare floor. */
const FILL: Partial<Record<Use, string[]>> = {
  hall: ["cushion", "baskets", "stool", "plants", "bowls", "drum"], kitchen: ["baskets", "stool", "bowls", "jars", "gourds"],
  sleep: ["cushion", "baskets", "chest", "plants"], loft: ["cushion", "baskets", "plants"], nursery: ["toys", "cushion", "baskets", "drum"],
  work: ["baskets", "stool", "rope", "jars"], store: ["baskets", "sacks", "rope", "jars"], study: ["stool", "cushion", "baskets", "plants"],
  deck: ["cushion", "baskets", "bowls"], bath: ["jars", "plants", "cushion"], terrace: ["cushion"],
  stage: ["bench", "drum", "cushion"], seats: ["cushion", "plants"], shop: ["baskets", "jars", "stool"], table: ["stool", "bowls", "baskets"],
  pool: ["plants", "bench", "jars"], machine: ["baskets", "rope", "jars"], seeds: ["baskets", "stool", "jars"], heal: ["jars", "plants", "stool"],
  show: ["plinth", "bench", "plants"], still: ["plants", "cushion", "bench"], garden: ["plants", "baskets", "saplings"], council: ["bench", "cushion", "plants"],
};
/** A hall wider than this (in square units) is set out in rows of what it is for, and lined along its wall. */
const GREAT = 110;
const ROW: Partial<Record<Use, string>> = {
  kitchen: "longtable", table: "longtable", hall: "longtable", seeds: "stacks", study: "slab", show: "plinth", stage: "tiers",
  seats: "tiers", pool: "basin", bath: "basin", machine: "engine", heal: "mendbed", garden: "saplings", still: "bench",
  shop: "counter", council: "tiers", store: "rack", work: "loom", sleep: "bed",
};
const RING: Partial<Record<Use, string>> = {
  kitchen: "hearth", table: "hearth", seeds: "drawers", study: "scrolls", store: "rack", shop: "rack", work: "rack", show: "masks",
  machine: "rack", heal: "plants", hall: "rack", garden: "plants", pool: "plants", bath: "jars", stage: "drum", seats: "plants",
};
/**
 * A great hall: hearths or racks round its wall, then rows of long tables (or desks, beds, looms) across it, facing the
 * way in, with aisles between. Each thing only where it fits and somebody can get to it.
 */
const rows = (room: Room, seed: number, ins: [number, number][]) => {
  const ring = RING[room.use];
  const row = ROW[room.use];
  const a0 = room.door ? Math.atan2(room.door.p[0] - room.mx, room.door.p[2] - room.mz) : dice(seed) * TAU;
  const counts: Record<string, number> = {};
  const add = (kind: string, x: number, z: number, turn: number, wall = false) => {
    const def = DEFS[kind];
    const n = (counts[kind] = (counts[kind] ?? 0) + 1);
    const t: Thing = { key: `${room.i}/${kind}/r${n}`, kind, x, z, y: floorAt(room, x, z), turn, r: def.r, h: def.h, rest: wall ? "wall" : "floor", s: dice(seed + n * 3.1) };
    if (!fits(room, x, z, def.r, wall ? 0.02 : 0.12)) return false;
    const posts = def.posts?.(t) ?? [];
    room.things.push(t);
    const ok = !posts.length || posts.some((p) => p.on || standable(room, p.x, p.z, t.key));
    if (!ok) room.things.pop();
    return ok;
  };
  if (ring) {
    const def = DEFS[ring];
    const R0 = Math.min(...room.R);
    const step = (def.r * 2 + (def.wall ? 0.5 : 1.6)) / R0;
    for (let t = a0 + 0.9; t < a0 + TAU - 0.9; t += step) {
      const W = wallAt(room, t);
      const d = def.wall ? W - def.r - 0.06 : W - def.r - 0.9;
      const [x, z] = at(room, t, d);
      add(ring, x, z, t + Math.PI, !!def.wall);
    }
  }
  if (room.use === "council") {
    // the Court sits in six great shells in a ring, facing one another; those who come to listen sit behind
    const rr = Math.min(...room.R) * 0.42;
    for (let k = 0; k < 6; k++) {
      const t = a0 + Math.PI + (k / 6) * TAU;
      const [x, z] = at(room, t, rr);
      add("greatshell", x, z, t + Math.PI);
    }
  }
  if (row) {
    const def = DEFS[row];
    const long = row === "longtable" || row === "tiers" || row === "bed" || row === "mendbed";
    // rows run across the way in; along a row, things stand end to end with a gap
    const su = def.r * (long ? 1.3 : 2) + 1.3;
    const sv = def.r * 2 + (long ? 0.5 : 0.9);
    const [ux, uz] = [Math.sin(a0), Math.cos(a0)];
    const [vx, vz] = [Math.cos(a0), -Math.sin(a0)];
    const R = Math.max(...room.R);
    let placed = 0;
    // the aisles between the rows are trodden paths, and one runs from the way in to the far wall
    for (let i = -Math.ceil(R / su); i < Math.ceil(R / su); i++) {
      const [cx, cz] = [room.mx + ux * (i + 0.5) * su, room.mz + uz * (i + 0.5) * su];
      room.paths.push([cx - vx * R, cz - vz * R, cx + vx * R, cz + vz * R, Math.max(0.45, su - def.r * (long ? 1.3 : 2) - 0.5)]);
    }
    room.paths.push([room.mx + ux * R, room.mz + uz * R, room.mx - ux * R, room.mz - uz * R, 0.9]);
    for (let i = -Math.ceil(R / su); i <= Math.ceil(R / su) && placed < 80; i++)
      for (let j = -Math.ceil(R / sv); j <= Math.ceil(R / sv) && placed < 80; j++) {
        const [x, z] = [room.mx + ux * i * su + vx * j * sv, room.mz + uz * i * su + vz * j * sv];
        if (depthIn(room, x, z) < def.r + 0.9) continue;
        // the path from the way in stays open
        if (Math.abs((x - room.mx) * vx + (z - room.mz) * vz) < def.r * (long ? 1 : 1) + 0.5) continue;
        // the Court's ring stays open: listeners sit outside it
        if (room.use === "council" && Math.hypot(x - room.mx, z - room.mz) < Math.min(...room.R) * 0.62) continue;
        // the long side faces the way in, so its benches run across the hall
        if (add(row, x, z, a0 + (long ? 0 : Math.PI))) placed++;
      }
  }
  // no bare round over 3 m across in a hall either: one more of what the hall is for in the middle of it, or a bench
  for (let k = 0; k < 16; k++) {
    const e = emptiest(room, 0.4);
    if (e.r * 2 <= BARE - 0.15) break;
    const turn = a0 + (row && ["longtable", "tiers", "bed", "mendbed"].includes(row) ? 0 : Math.PI);
    if (![row, "bench", "baskets", "plants"].some((kind) => kind && !DEFS[kind]?.wall && add(kind, e.x, e.z, turn)) && !add("baskets", e.x, e.z, turn)) {
      // the middle would not take it (a pool's rim, a way kept free): a little to one side
      const [x, z] = [e.x + Math.sin(k) * e.r * 0.4, e.z + Math.cos(k) * e.r * 0.4];
      if (!add("baskets", x, z, turn) && !add("cushion", x, z, turn)) break;
    }
  }
  // what nobody can get to from the way in is not put there
  const g = grid(room, 0.3);
  const ways = ins.map(([x, z]) => g.near(x, z, 0.9)).filter((q) => q >= 0);
  if (ways.length)
    room.things = room.things.filter((t) => {
      if (!t.key.includes("/r") || !DEFS[t.kind]?.posts) return true;
      return DEFS[t.kind].posts!(t).some((p) => (p.on ? ways.includes(g.near(t.x, t.z, t.r + 0.6)) : standable(room, p.x, p.z, t.key) && ways.includes(g.near(p.x, p.z, 0.6))));
    });
};
/** Which group a thing belongs to: what it is used with. */
const GROUP: Record<string, string> = {
  table: "eat", stool: "eat", bowls: "eat", counter: "eat", banners: "eat",
  bench: "sit", cushion: "sit", mat: "sit", drum: "sit", awning: "sit",
  beans: "sit", pot: "hearth", board: "hearth", herbs: "hearth", hearth: "hearth", longtable: "eat", rack: "store", stacks: "store", greatshell: "sit",
  bed: "sleep", hammock: "sleep", chest: "sleep", orchids: "sleep",
  cradle: "child", toys: "child", birthseed: "child",
  carving: "craft", saplings: "craft", loom: "craft", spindle: "craft", nets: "craft", vats: "craft", fishhole: "craft",
  sacks: "store", jars: "store", baskets: "store", rope: "store", shelf: "store", gourds: "store",
  slab: "study", scrolls: "study", finches: "study",
  tub: "bath", basin: "bath",
  plinth: "show", masks: "show", stage: "stage", tiers: "stage", engine: "craft", drawers: "store", mendbed: "sleep",
  shellseat: "sit", doorgrew: "show", cloudbed: "stage", flowers: "show", plants: "any", cords: "any", hanging: "any",
  beetles: "light", glimrun: "light",
};
/** Groups that gather in the room, not at its wall. */
const MIDDLE = new Set(["eat", "study", "stage", "bath"]);
/**
 * What gathers in the middle of a wide room of a home, group by group, so that a big floor is used and not only lined:
 * a hall has supper, music, mending and the children; a workroom its benches; a sleeping floor a place to sit.
 */
const GATHER: Partial<Record<Use, Partial<Record<Kindred, [string, string[]][]>> & { all?: [string, string[]][] }>> = {
  hall: { all: [["supper", ["table", "stool", "stool", "stool", "stool", "stool", "bowls"]], ["hearth", ["hearthcap", "cushion", "cushion", "cushion"]], ["music", ["mat", "drum", "cushion", "cushion"]], ["mending", ["mat", "sewing", "cushion", "baskets"]], ["play", ["mat", "toys", "cushion"]]] },
  kitchen: { all: [["supper", ["table", "stool", "stool", "stool", "stool"]], ["prep", ["mat", "bowls", "baskets", "cushion"]]] },
  work: {
    bole: [["bench", ["carving", "stool", "rope"]], ["second", ["carving", "stool", "baskets"]]],
    cap: [["bench", ["vats", "vats", "stool"]], ["second", ["table", "stool", "stool", "bowls"]]],
    reed: [["bench", ["mat", "rope", "cushion", "baskets"]], ["second", ["mat", "sewing", "cushion"]]],
    skein: [["bench", ["loom", "stool"]], ["second", ["mat", "spindle", "spindle", "cushion"]]],
  },
  study: { all: [["desk", ["slab", "stool", "stool"]], ["second", ["slab", "stool"]], ["talk", ["mat", "cushion", "cushion", "cushion"]]] },
  sleep: { all: [["sit", ["mat", "cushion", "cushion", "cushion", "baskets"]], ["play", ["mat", "toys"]]] },
  loft: { all: [["sit", ["mat", "cushion", "cushion"]]] },
  nursery: { all: [["play", ["mat", "toys", "toys", "cushion"]], ["rock", ["cradle", "cushion"]]] },
  store: { all: [["pile", ["baskets", "baskets", "rope"]], ["second", ["baskets", "rope", "baskets"]], ["sort", ["table", "stool"]]] },
  deck: { all: [["sit", ["mat", "cushion", "cushion", "bowls"]]] },
  bath: { all: [["sit", ["mat", "cushion", "jars"]]] },
  shop: { all: [["wares", ["table", "baskets", "baskets", "stool"]], ["second", ["baskets", "bowls", "rope"]]] },
  seats: { all: [["sit", ["mat", "cushion", "cushion", "cushion"]]] },
  heal: { all: [["tend", ["table", "stool", "bowls", "baskets"]]] },
  show: { all: [["look", ["plinth", "plinth", "plinth", "bench"]]] },
};
/** Things that come after the first of their group: stools after the table. */
const SECOND = new Set(["stool", "cushion", "bowls", "herbs", "chest", "orchids", "toys"]);
/** Light that is there: a jar of resting beetles, a run of glim in the wall, a gill that glows. */
const lightsOf = (room: Room, wealth: number, seed: number) => {
  const amber: [number, number, number] = [1, 0.62, 0.3];
  const rose: [number, number, number] = [1, 0.42, 0.36];
  const glim: [number, number, number] = [1, 0.9, 0.55];
  const top = room.y + room.h;
  for (const t of room.things) {
    if (t.kind === "beetles") room.lights.push({ p: [t.x, t.y - t.h, t.z], col: dice(seed + t.x) < 0.5 ? amber : rose, power: 0.9, r: 3.6, by: "beetles" });
    if (t.kind === "hearthcap") room.lights.push({ p: [t.x, t.y + 0.4, t.z], col: [1, 0.55, 0.25], power: 1.2, r: 4.2, by: "gill" });
    if (t.kind === "glimrun") room.lights.push({ p: [t.x, room.y + 0.6, t.z], col: glim, power: 0.7, r: 3.2, by: "glim" });
  }
  if (room.kind === "gillhall") {
    const R = Math.max(...room.R);
    for (let k = 0; k < 5; k++) {
      const [x, z] = at(room, (k / 5) * TAU + seed, R * 0.55);
      room.lights.push({ p: [x, top - 0.2, z], col: [1, 0.55, 0.42], power: 0.7, r: R * 0.9, by: "gill" });
    }
  }
  if (!room.lights.length && room.kind !== "terrace" && room.kind !== "open") {
    // nobody lives without light: a jar of beetles at the least
    const [x, z] = at(room, seed, room.core > 0 ? room.core + 0.6 : Math.min(0.5, wallAt(room, seed) * 0.3));
    room.things.push({ key: `${room.i}/beetles/0`, kind: "beetles", x, z, y: top - 0.05, turn: 0, r: 0, h: 0.3, rest: "hang", s: 0.5 });
    room.lights.push({ p: [x, top - 0.35, z], col: amber, power: 0.8, r: 3.6, by: "beetles" });
  }
  void wealth;
};

/** Where people can be in a room, beyond the things' own spots: by the windows, in pairs to talk. */
const freePosts = (room: Room, seed: number) => {
  const out: Post[] = [];
  for (const [k, w] of room.windows.entries()) {
    const t = Math.atan2(w.p[0] - room.mx, w.p[2] - room.mz);
    const [x, z] = at(room, t, wallAt(room, t) - 0.42);
    if (standable(room, x, z)) out.push({ x, z, turn: t, act: "look" });
    if (k > 3) break;
  }
  for (let k = 0; k < 12 && out.length < 8; k++) {
    const t = dice(seed + k * 3.1) * TAU;
    const d = mix(room.core + 0.45, wallAt(room, t) - 0.45, 0.3 + dice(seed + k) * 0.5);
    const [x, z] = at(room, t, d);
    const [x2, z2] = [x + Math.sin(t + 1.6) * 0.5, z + Math.cos(t + 1.6) * 0.5];
    if (standable(room, x, z) && standable(room, x2, z2)) {
      const a = Math.atan2(x2 - x, z2 - z);
      out.push({ x, z, turn: a, act: "talk" }, { x: x2, z: z2, turn: a + Math.PI, act: "talk" });
    }
  }
  return out;
};

const GRID = 0.2;
/** The floor's walking grid: free squares, joined into parts, and the part nearest a point. */

/** Free squares of a floor's walking grid, and which of them are joined. */
const bases = new WeakMap<Room, { key: string; b: Uint8Array }[]>();
/**
 * `pad`: how far from a wall, a keep-out and a thing a free square must be. The default is that of `standable(..,0.1)`;
 * walkers ask for a person's width.
 */
export const grid = (room: Room, STEP = GRID, pad = { wall: 0.15, keep: 0.05, thing: 0.1 }) => {
  const R = Math.max(...room.R);
  const n = Math.ceil((R * 2) / STEP) + 1;
  const x0 = room.mx - R;
  const z0 = room.mz - R;
  // Walls and what is kept free change seldom: kept per room. The things are stamped in each time. The same squares
  // as `standable(room, x, z, undefined, 0.1)`.
  const key = `${STEP}|${room.keep.length}|${room.R[0]}|${room.core}|${pad.wall}|${pad.keep}`;
  let base = (bases.get(room) ?? []).find((b) => b.key === key);
  if (!base || base.key !== key) {
    const b = new Uint8Array(n * n);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const [x, z] = [x0 + i * STEP, z0 + j * STEP];
        b[i * n + j] = depthIn(room, x, z) >= pad.wall && room.keep.every((k) => k.why === "door" || Math.hypot(k.x - x, k.z - z) >= k.r + pad.keep) ? 1 : 0;
      }
    bases.set(room, [...(bases.get(room) ?? []).slice(-2), (base = { key, b })]);
  }
  const free = base.b.slice();
  for (const o of room.things) {
    if (!inTheWay(o)) continue;
    const rr = o.r + pad.thing;
    const [i0, i1] = [Math.max(0, Math.floor((o.x - rr - x0) / STEP)), Math.min(n - 1, Math.ceil((o.x + rr - x0) / STEP))];
    const [j0, j1] = [Math.max(0, Math.floor((o.z - rr - z0) / STEP)), Math.min(n - 1, Math.ceil((o.z + rr - z0) / STEP))];
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++) if (Math.hypot(x0 + i * STEP - o.x, z0 + j * STEP - o.z) < rr) free[i * n + j] = 0;
  }
  const part = new Int32Array(n * n).fill(-1);
  let parts = 0;
  const size: number[] = [];
  for (let k = 0; k < n * n; k++) {
    if (!free[k] || part[k] >= 0) continue;
    const stack = [k];
    part[k] = parts;
    size.push(0);
    while (stack.length) {
      const c = stack.pop()!;
      size[parts]++;
      const [i, j] = [Math.floor(c / n), c % n];
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const [ii, jj] = [i + a, j + b];
        if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue;
        const q = ii * n + jj;
        if (free[q] && part[q] < 0) {
          part[q] = parts;
          stack.push(q);
        }
      }
    }
    parts++;
  }
  /** the part of the free square nearest a point, within `reach` */
  const near = (x: number, z: number, reach = 0.7) => {
    let best = -1;
    let bd = reach;
    const [ci, cj] = [Math.round((x - x0) / STEP), Math.round((z - z0) / STEP)];
    const s = Math.ceil(reach / STEP);
    for (let i = ci - s; i <= ci + s; i++)
      for (let j = cj - s; j <= cj + s; j++) {
        if (i < 0 || j < 0 || i >= n || j >= n || !free[i * n + j]) continue;
        // a stray square or two between things is no floor to walk on
        if (size[part[i * n + j]] < 4) continue;
        const d = Math.hypot(x0 + i * STEP - x, z0 + j * STEP - z);
        if (d < bd) [bd, best] = [d, part[i * n + j]];
      }
    return best;
  };
  return { near, parts, size, free, part, n, x0, z0, step: STEP };
};

/** Where one comes into a floor: the door, the top of the way up from below, the foot of the way on up. */
export const entries = (s: { stairs: readonly Stair[]; door?: { p: V3 } }, room: Room): [number, number][] => {
  const out: [number, number][] = [];
  if (room.door) {
    const { t } = polarOf(room, room.door.p[0], room.door.p[2]);
    const d = wallAt(room, t) - 0.45;
    out.push([room.mx + Math.sin(t) * d, room.mz + Math.cos(t) * d]);
  } else if (room.i === 0 && s.door) {
    // the lowest floor without a door of its own: one comes up the stalk, or in from the door's side
    const { t } = polarOf(room, s.door.p[0], s.door.p[2]);
    const d = room.core > 0 ? room.core + 0.35 : wallAt(room, t) - 0.45;
    out.push([room.mx + Math.sin(t) * d, room.mz + Math.cos(t) * d]);
  }
  for (const st of s.stairs) {
    if (st.to !== room.i && st.from !== room.i) continue;
    if (st.kind === "wall") {
      const t = st.to === room.i ? st.t1 + 0.15 : st.t0 - 0.25;
      const d = wallAt(room, t) - 0.55;
      out.push([room.mx + Math.sin(t) * d, room.mz + Math.cos(t) * d]);
    } else {
      // beside the hole or the foot: the first free square round it
      const ring0 = Math.max(st.r + 0.45, Math.hypot(st.x - room.mx, st.z - room.mz) < 0.3 ? room.core + 0.35 : 0);
      // the freest point round it: where one steps off
      let best: { x: number; z: number; q: number } | null = null;
      for (let k = 0; k < 96; k++) {
        const ring = ring0 + [-0.12, 0, 0.15, 0.3, 0.45, 0.6][Math.floor(k / 16)];
        const a = ((k % 16) / 16) * Math.PI * 2;
        const [x, z] = [st.x + Math.sin(a) * ring, st.z + Math.cos(a) * ring];
        const d = depthIn(room, x, z);
        if (d <= 0.15) continue;
        // a step off with free floor round it, near: not a gap between two beds
        // judged by walls and what is kept free only, so that it stays put while the room is furnished
        const open = (px: number, pz: number) => depthIn(room, px, pz) > 0.15 && room.keep.every((kk) => kk.why === "door" || Math.hypot(kk.x - px, kk.z - pz) >= kk.r + 0.05);
        let round = 0;
        for (let j = 0; j < 8; j++) if (open(x + Math.sin(j * 0.785) * 0.35, z + Math.cos(j * 0.785) * 0.35)) round++;
        const q = (open(x, z) ? 10 : 0) + round - (ring - ring0) * 2;
        if (!best || q > best.q) best = { x, z, q };
      }
      if (best) out.push([best.x, best.z]);
    }
  }
  return out;
};


// ── one building ──────────────────────────────────────────────────────
const cache = new Map<string, Inside>();
/** Rooms are tried with this plan number first; a street that already has the same room asks for the next. */
export const insideOf = (id: string, o: { plan?: number } = {}): Inside | null => {
  if (o.plan === undefined) {
    const had = cache.get(id);
    if (had) return had;
  }
  const s = shapeOf(id);
  if (!s) return null;
  const h = HOME[id];
  const sp = SPOT[id];
  const kindred = (s.kindred as Kindred | null) ?? null;
  const seed = h ? h.seed : sp ? sp.seed : 1;
  const wealth = wealthOf(s);
  // the plans the rooms of the same street already have, so as not to repeat one
  const taken = new Set<string>();
  if (h && o.plan === undefined)
    for (const m of streetMates(id)) {
      if (m === id) break;
      for (const r of insideOf(m)?.rooms ?? []) taken.add(r.plan);
    }
  const drawn = drawnNear(id);
  const rooms: Room[] = [];
  const stairs: Stair[] = [];
  const top = Math.max(...s.floors.map((f) => f.y + f.h));
  const foot = Math.min(...s.floors.map((f) => f.y));
  s.floors.forEach((f, i) => {
    const kind = kindOf(s, f, i);
    const R = Array.from({ length: N }, (_, k) => Math.max(0.6, f.r(turnAt(k)) - (kind === "terrace" ? 0.25 : kind === "shaft" ? 0.05 : 0.12)));
    let shaftCore = -1;
    // A hollow in a great trunk has walls of living wood as thick as the trunk is wide: the room is what is left
    // inside them, and its knotholes are tunnels through them.
    let outer: number[] = [];
    if (kind === "shaft") {
      const mean = R.reduce((a, x) => a + x, 0) / N;
      const want = mean > 3.6 ? 3.6 + (mean - 3.6) * 0.15 : mean;
      // the open core of a gallery shrinks with it
      const core = f.core > 0 ? Math.min(f.core + 0.12, want * 0.36) : 0;
      const k = Math.max(want, core + 2) / mean;
      if (k < 0.98) {
        outer = [...R];
        for (let i = 0; i < N; i++) R[i] = Math.max(0.6, R[i] * k);
        shaftCore = core;
      }
    }
    const lo = f.y;
    const windows = s.openings.filter((w) => (w.kind === "window" || w.kind === "band") && w.p[1] > lo - 0.2 && w.p[1] < lo + f.h + 0.2);
    const door = i === 0 || Math.abs(s.door.p[1] - f.y) < 1.2 ? (s.openings.find((w) => w.kind === "door" && Math.abs(w.p[1] - f.y) < 1.4) ?? null) : null;
    let way = door;
    if (!way && i === 0 && !h && kind !== "open") {
      const t = Math.atan2(s.door.p[0] - f.m[0], s.door.p[2] - f.m[1]);
      const d = f.r(t);
      way = { kind: "door", p: [f.m[0] + Math.sin(t) * d, f.y + 0.02, f.m[1] + Math.cos(t) * d], n: [Math.sin(t), 0, Math.cos(t)], w: 0.9, h: 1.9 };
    }
    rooms.push({
      ...{ i, use: f.use, kind, y: f.y, h: f.h, mx: f.m[0], mz: f.m[1], R, core: shaftCore >= 0 ? shaftCore : f.core > 0 ? f.core + 0.12 : 0 },
      ...{ things: [], posts: [], lights: [], windows, door: way, closed: null, keep: [], plan: "", drop: [], outer, paths: [] },
    });
  });
  // A hall under a cap is a ring round its stalk: the drawn stalk is its core.
  for (const r of rooms) {
    if (r.kind !== "gillhall") continue;
    const Rm = Math.max(...r.R);
    const ds = drawn
      .filter((q) => q[1] > r.y + 0.1 && q[1] < r.y + Math.min(r.h, HEAD))
      .map((q) => Math.hypot(q[0] - r.mx, q[2] - r.mz))
      .filter((d) => d < Rm * 0.62)
      .sort((x, y) => x - y);
    if (ds.length > 20) r.core = Math.max(r.core, ds[Math.floor(ds.length * 0.95)] + 0.12);
  }
  // the way up: by what grew
  for (let i = 0; i + 1 < rooms.length; i++) {
    const [a, b] = [rooms[i], rooms[i + 1]];
    if (a.kind === "gillhall" && b.kind === "terrace") {
      // up through the hat to the terrace, where its table, stools and pots leave room
      const near: [number, number][] = [
        // what stands on the terrace, not the hat it stands on
        ...drawn.filter((q) => q[1] > b.y + 0.14 && q[1] < b.y + 1.2).map((q): [number, number] => [q[0], q[2]]),
        ...(s.openings as readonly { kind: string; p: V3 }[]).filter((q) => q.kind === "thing").map((q): [number, number] => [q.p[0], q.p[2]]),
      ];
      let best = { x: a.mx, z: a.mz, c: -Infinity };
      for (const f of [0, 0.25, 0.45, 0.6])
        for (let k = 0; k < 12; k++) {
          const [x, z] = at(b, (k / 12) * TAU, f * Math.min(...b.R));
          const inA = a.core > 0 ? Math.hypot(x - a.mx, z - a.mz) < a.core - 0.55 : depthIn(a, x, z) >= 0.9;
          if (!inA || depthIn(b, x, z) < 0.75) continue;
          // never up in front of a pane of the hall
          if (stairCrosses({ from: i, to: i + 1, kind: "column", x, z, r: 0.3, t0: 0, t1: 0 }, a, b).length) continue;
          const c = Math.min(9, ...near.map(([qx, qz]) => Math.hypot(qx - x, qz - z)));
          if (c > best.c + 0.05) best = { x, z, c };
        }
      // a slim stalk-shaft with a hatch: a terrace has little room
      stairs.push({ from: i, to: i + 1, kind: "column", x: best.x, z: best.z, r: 0.3, t0: 0, t1: 0 });
      continue;
    }
    if (s.form === "hollow") {
      // A hollow's wall is pierced by a knothole every turn or so, at every height one climbs through, so no stair along
      // it could keep clear of them. Its steps grow instead as thick shelves round a living newel that stands out in
      // the room, under the gallery it comes up through, clear of every window and the door, and holds that gallery.
      const r = 0.58;
      const want = (s.door.turn ?? 0) + Math.PI * 0.8 + i * 2.1;
      const tries: Stair[] = [];
      for (const f of [0.5, 0.35, 0.65, 0.2, 0.8])
        for (let k = 0; k < 48; k++) {
          const tt = want + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.13;
          const lo = Math.max(a.core, b.core) + r + 0.25;
          const hi = Math.min(wallAt(a, tt), wallAt(b, tt)) - r - 0.4;
          if (hi < lo) continue;
          const [x, z] = at(a, tt, mix(lo, hi, f));
          tries.push({ from: i, to: i + 1, kind: "post", x, z, r, t0: 0, t1: 0 });
        }
      const ok = (q: Stair) => depthIn(a, q.x, q.z) > r + 0.3 && depthIn(b, q.x, q.z) > r + 0.3 && !stairCrosses(q, a, b).length;
      // and best between two knotholes, not before one, as seen from the middle
      const between = (q: Stair) => {
        const { d, t } = polarOf(a, q.x, q.z);
        return [a, b].every((rr) => holesOf(rr).every((h) => gap(t, h.t) > h.half + Math.asin(Math.min(1, r / Math.max(d, r))) + 0.08));
      };
      stairs.push(tries.find((q) => ok(q) && between(q)) ?? tries.find(ok) ?? tries[0] ?? { from: i, to: i + 1, kind: "post", x: a.mx, z: a.mz, r, t0: 0, t1: 0 });
      continue;
    }
    const kind: Stair["kind"] = s.form === "shelf" || s.form === "parasol" || s.form === "greatcap" ? "column" : s.form === "nest" || s.form === "tent" ? "rope" : s.form === "pod" ? "ladder" : "post";
    // through the hole of the floor above, or beside the middle where it has none
    // a column climbs inside the stalk against the wall of its room, across from the door, so the room keeps its middle
    const want = kind === "column" && a.kind === "stalk" ? s.door.turn + Math.PI : seed * 0.37 + i;
    const r0 = kind === "column" ? 0.42 : b.core > 0 ? Math.max(0.35, Math.min(b.core - 0.1, 0.6)) : 0.4;
    const make = (tt: number, shrink = 1, r = r0): Stair => {
      const off = kind === "column" && a.kind === "stalk" ? Math.max(0, wallAt(a, tt) - r - 0.1) * shrink : b.core > 0 ? 0 : kind === "column" ? 0 : Math.min(0.9, Math.min(...b.R) * 0.4) * shrink;
      const [x, z] = at(a, tt, off);
      return { from: i, to: i + 1, kind, x, z, r, t0: 0, t1: 0 };
    };
    // turned round, or nearer the middle, until it stands in front of no window
    const tries: Stair[] = [];
    // (a column in a small stalk may be slimmer and keep to the wall between its windows, leaving the room its floor)
    const ways: [number, number][] = [[1, r0], ...(kind === "column" ? [[1, 0.3] as [number, number]] : []), [0.6, r0], [0.3, r0], [0, r0]];
    for (const [shrink, rr] of ways) for (let k = 0; k < 48; k++) tries.push(make(want + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.13, shrink, rr));
    // a column stands on the one below it where it can, so a small stalk keeps one round of its floor for the way up
    const prev = stairs.find((q) => q.to === i && q.kind === kind);
    if (prev && kind === "column") tries.unshift({ ...prev, from: i, to: i + 1 });
    const c = rooms[i + 2];
    const clear = (q: Stair) => !stairCrosses(q, a, b).length;
    const onward = (q: Stair) => !c || c.kind !== a.kind || !stairCrosses({ ...q, from: i + 1, to: i + 2 }, b, c).length;
    stairs.push(tries.find((q) => clear(q) && onward(q)) ?? tries.find(clear) ?? tries[0]);
  }
  // keep the stairs, the holes, the way in and what the outside reaches in with free
  for (const st of stairs) {
    const [a, b] = [rooms[st.from], rooms[st.to]];
    if (st.kind === "wall") {
      for (let k = 0; k <= 6; k++) {
        const t = mix(st.t0, st.t1, k / 6);
        for (const r of [a, b]) {
          const [x, z] = at(r, t, wallAt(r, t) - 0.4);
          r.keep.push({ x, z, r: 0.42, why: "stair" });
        }
      }
      // the landing at the foot, so it can be reached
      const [x, z] = at(a, st.t0 - 0.25, wallAt(a, st.t0) - 0.5);
      a.keep.push({ x, z, r: 0.42, why: "stair" });
    } else {
      a.keep.push({ x: st.x, z: st.z, r: st.r + 0.32, why: "stair" });
      b.keep.push({ x: st.x, z: st.z, r: st.r + (b.kind === "terrace" ? 0.18 : 0.32), why: "hole" });
    }
  }
  for (const r of rooms) {
    if (r.door) {
      const t = Math.atan2(r.door.p[0] - r.mx, r.door.p[2] - r.mz);
      for (const d of [0.35, 0.95]) {
        const [x, z] = at(r, t, wallAt(r, t) - d);
        r.keep.push({ x, z, r: 0.45, why: "door" });
      }
    }
    // what the outside says it put here (a terrace's table, stools, chimney), by its own round
    for (const o of s.openings as readonly { kind: string; p: V3; w: number; h: number }[])
      if (o.kind === "thing" && o.p[1] > r.y - 0.5 && o.p[1] < r.y + r.h && depthIn(r, o.p[0], o.p[2]) > -o.w)
        r.keep.push({ x: o.p[0], z: o.p[2], r: o.w + 0.05, why: r.kind === "terrace" && o.w <= 0.45 ? "stool" : "outside" });
    // a nest's or tent's hanging lines run through its loft: ropes one steps round, not walls
    const lines = (s.form === "nest" || s.form === "tent") && r.i > 0;
    if (!lines)
      for (const q of drawn) if (q[1] > r.y + 0.1 && q[1] < r.y + Math.min(r.h, HEAD)) {
        const dd = depthIn(r, q[0], q[2]);
        // on a crowded terrace the points stand closer: a thinner round, so one can step between stool, pot and rail
        if (dd > 0.2) r.keep.push({ x: q[0], z: q[2], r: r.kind === "terrace" ? 0.08 : 0.14, why: "outside" });
      }
  }
  // The hatch onto a terrace goes where it leaves the most free floor joined to where one steps off it: the
  // outside's table, stools and pots are known only now.
  for (const st of stairs) {
    const [a, b] = [rooms[st.from], rooms[st.to]];
    if (b.kind !== "terrace" || st.kind !== "column") continue;
    const mine = (k: Room["keep"][number]) => Math.hypot(k.x - st.x, k.z - st.z) < 0.01 && (k.why === "hole" || k.why === "stair");
    a.keep = a.keep.filter((k) => !mine(k));
    b.keep = b.keep.filter((k) => !mine(k));
    let best = { x: st.x, z: st.z, n: -1 };
    for (const f of [0, 0.2, 0.35, 0.5, 0.62, 0.72, 0.8])
      for (let k = 0; k < (f ? 24 : 1); k++) {
        const [x, z] = at(b, (k / 24) * TAU, f * Math.min(...b.R));
        const inA = a.core > 0 ? Math.hypot(x - a.mx, z - a.mz) < a.core - 0.4 : depthIn(a, x, z) >= 0.8;
        if (!inA || depthIn(b, x, z) < 0.34) continue;
        // never on the outside's table, stools or pots
        if (b.keep.some((k) => (k.why === "outside" || k.why === "stool") && Math.hypot(k.x - x, k.z - z) < k.r + st.r)) continue;
        b.keep.push({ x, z, r: st.r + 0.18, why: "hole" });
        const g = grid(b);
        const e = entries({ stairs: [{ ...st, x, z }] }, b).map(([ex, ez]) => g.near(ex, ez, 0.8)).filter((q) => q >= 0);
        b.keep.pop();
        const n = e.length ? g.size[e[0]] : 0;
        if (n > best.n) best = { x, z, n };
      }
    st.x = best.x;
    st.z = best.z;
    a.keep.push({ x: st.x, z: st.z, r: st.r + 0.32, why: "stair" });
    b.keep.push({ x: st.x, z: st.z, r: st.r + 0.18, why: "hole" });
  }
  // a terrace is the top of a dome: its fall read from the drawn hat, ring by ring
  for (const r of rooms) {
    if (r.kind !== "terrace") continue;
    const Rm = Math.max(...r.R);
    const drop = Array.from({ length: 9 }, (_, j) => {
      const d = (j / 8) * Rm;
      // the hat's own skin is the top of what is drawn there under the things (its gills hang below it): people stand on it
      const ys = drawn
        .filter((q) => Math.abs(Math.hypot(q[0] - r.mx, q[2] - r.mz) - d) < Rm / 10 + 0.08 && q[1] < r.y + 0.55 && q[1] > r.y - 1.2)
        .map((q) => q[1] - r.y)
        .sort((a, b) => a - b);
      return ys.length ? ys[Math.min(ys.length - 1, Math.floor(ys.length * 0.75))] : -Infinity;
    });
    for (let j = 0; j < 9; j++) if (!Number.isFinite(drop[j])) drop[j] = j ? drop[j - 1] : 0;
    // never rising toward the rim
    for (let j = 1; j < 9; j++) drop[j] = Math.min(drop[j], drop[j - 1]);
    r.drop = drop.map((x) => Math.min(1.5, x));
  }
  // what is in each room, under a plan the street has not yet seen
  const kin = kindred ?? "place";
  for (const r of rooms) {
    let want = wantsOf(r.use, kin);
    if (sp && r.i === 0 && OWN[sp.shape]) want = [...OWN[sp.shape].map((k) => ({ kind: k, opt: false, rich: false })), ...want];
    // a wide room of a home gathers its groups in the middle, more of them the wider it is
    // (a place's great hall is set out in rows below instead)
    if ((h || areaOf(r) <= GREAT) && r.kind !== "terrace" && r.kind !== "open" && areaOf(r) >= WIDE) {
      const sets = (kindred ? GATHER[r.use]?.[kindred] : undefined) ?? GATHER[r.use]?.all ?? [["sit", ["mat", "cushion", "cushion", "baskets"]] as [string, string[]]];
      const many = clamp(Math.round(areaOf(r) / 18), 1, 12);
      for (let j = 0; j < many; j++) {
        const [g, kinds] = sets[j % sets.length];
        want = [...want, ...kinds.map((k) => ({ kind: k, opt: false, rich: false, group: j < sets.length ? g : `${g}${j}` }))];
      }
    }
    // light: richer and older homes have glim in the wall; everybody has beetles
    const light = wealth > 0.5 || !h ? ["glimrun", "beetles"] : ["beetles"];
    // a jar of beetles for each piece of floor about ten units wide, so no corner is dark at night
    const floorArea = Math.PI * (Math.min(...r.R) ** 2 - r.core ** 2);
    for (let k = 1; k < Math.min(h ? 8 : 24, Math.round(floorArea / 10)); k++) light.push("beetles");
    want = [...want, ...light.map((k) => ({ kind: k, opt: false, rich: false }))];
    // a wide home has more of what it uses: stools, cushions, baskets, plants, as many as its floor holds
    if (h) {
      const area = Math.PI * (Math.min(...r.R) ** 2 - r.core ** 2);
      const more = Math.min(Math.floor(area / 9), 14);
      const base = want.filter((w) => ["stool", "cushion", "baskets", "plants", "jars", "mat", "sacks", "toys", "bowls"].includes(w.kind));
      const fill = base.length ? base : [{ kind: "plants", opt: false, rich: false }, { kind: "baskets", opt: false, rich: false }];
      for (let k = 0; k < more; k++) want.push({ ...fill[k % fill.length], opt: true });
    }
    // places are large: more of the same, so they hold their crowd (a great hall is set out in rows below)
    if (!h) {
      const area = Math.min(...r.R) ** 2 * Math.PI;
      const more = Math.min(Math.floor(area / (area > GREAT ? 14 : 5)), 90);
      const base = want.filter((w) => w.kind !== "glimrun" && w.kind !== "beetles" && !OWN[sp?.shape ?? ""]?.includes(w.kind));
      for (let k = 0; k < more && base.length; k++) want.push(base[k % base.length]);
    }
    // the walls carry woven hangings, one for each stretch of wall
    if (r.kind !== "open" && r.kind !== "terrace" && r.kind !== "gillhall") {
      const around = r.R.reduce((a, x) => a + x, 0) * (TAU / N);
      for (let k = 0; k < Math.min(10, Math.floor(around / 4.5)); k++) want.push({ kind: "hanging", opt: false, rich: false });
    }
    if (r.kind === "open" || r.kind === "terrace") want = want.filter((w) => w.kind !== "glimrun" && !DEFS[w.kind]?.hang);
    const keep = [...r.keep];
    let plan = o.plan ?? 0;
    for (let tries = 0; tries < 30; tries++, plan++) {
      r.things = [];
      r.keep = [...keep];
      // a small room that keeps coming out the same as a neighbour's takes one thing more, of another kind each time
      const more = tries >= 8 ? [{ kind: EXTRA[(tries - 8) % EXTRA.length], opt: false, rich: false }] : [];
      layout(r, [...want, ...more], wealth, seed + r.i * 31, plan, entries({ stairs, door: s.door }, r));
      r.plan = planOf(r);
      if (!taken.has(r.plan) || o.plan !== undefined) break;
    }
    taken.add(r.plan);
    // the outside's stools on a terrace are seats: people sit at its table
    if (r.kind === "terrace") {
      // only those well inside it and clear of the way up; the others stay where nobody stands
      const clear = (k: Room["keep"][number]) => depthIn(r, k.x, k.z) > k.r + 0.1 && r.keep.every((q) => (q.why !== "hole" && q.why !== "stair") || Math.hypot(q.x - k.x, q.z - k.z) > q.r + k.r);
      const seats: Room["keep"] = [];
      for (const k of r.keep.filter((q) => q.why === "stool" && clear(q)))
        // two stools grown against each other make one seat, not two
        if (seats.every((q) => Math.hypot(q.x - k.x, q.z - k.z) > q.r + k.r + 0.1)) seats.push(k);
      r.keep = r.keep.filter((k) => !seats.includes(k)).map((k) => (k.why === "stool" ? { ...k, why: "outside" } : k));
      seats.forEach((k, j) => {
        const t = Math.atan2(r.mx - k.x, r.mz - k.z);
        r.things.push({ key: `${r.i}/stool/o${j}`, kind: "stool", x: k.x, z: k.z, y: floorAt(r, k.x, k.z), turn: t, r: k.r - 0.05, h: 0.22, rest: "floor", s: 0.5, outside: true });
      });
    }
    if (!h && Math.PI * (Math.min(...r.R) ** 2 - r.core ** 2) > GREAT) rows(r, seed + r.i * 17, entries({ stairs, door: s.door }, r));
  }
  // A room nobody uses any more closes itself: old homes only, never the floor one comes in by, never the last way up.
  const shut = closedFloor(id);
  if (shut >= 0) {
    const r = rooms[shut];
    r.closed = "It closed itself in the wet years: the way up is grown over and a cup stands before it. Two growers inside are asking it to open again.";
    r.things = r.things.filter((t) => t.kind === "sacks" || t.kind === "jars" || t.kind === "baskets");
  }
  for (const r of rooms) {
    lightsOf(r, wealth, seed + r.i);
    for (const t of r.things) {
      const def = DEFS[t.kind];
      for (const p of def?.posts?.(t) ?? []) if (p.on || standable(r, p.x, p.z, p.at)) r.posts.push(p);
    }
    r.posts.push(...freePosts(r, seed + r.i * 5));
    // a spot one cannot walk to from the way in is no spot
    const g = grid(r);
    const ways = entries({ stairs, door: s.door }, r).map(([x, z]) => g.near(x, z, 0.8)).filter((q) => q >= 0);
    r.posts = r.posts.filter((p) => {
      if (!p.on) return ways.includes(g.near(p.x, p.z, 0.5));
      const t = r.things.find((q) => q.key === p.at);
      return !t || ways.includes(g.near(t.x, t.z, t.r + 0.55));
    });
    // a thing nobody can get to is not put there
    r.things = r.things.filter((t) => !DEFS[t.kind]?.posts || r.posts.some((p) => p.at === t.key));
    // by the same rule as the check: only spots one can walk to, only things with such a spot
    {
      const g3 = grid(r);
      const w3 = entries({ stairs, door: s.door }, r).map(([ex, ez]) => g3.near(ex, ez, 0.8)).filter((q) => q >= 0);
      if (w3.length) {
        r.posts = r.posts.filter((p) => p.on || w3.includes(g3.near(p.x, p.z, 0.5)));
        r.things = r.things.filter((t) => !DEFS[t.kind]?.posts || r.posts.some((p) => p.at === t.key));
      }
    }
    // a small terrace that took nothing of its own still has sunning mats where they fit (rugs: in nobody's way)
    if (r.kind === "terrace" && r.things.filter((t) => !t.outside).length < 2)
      for (const [kind, rr, h] of [["mat", 0.38, 0.02], ["mat", 0.3, 0.02]] as [string, number, number][])
        for (let k = 0; k < 40; k++) {
          const t = dice(seed + k * 1.91 + kind.length) * TAU;
          const d = (0.2 + 0.6 * dice(seed + k * 2.3)) * wallAt(r, t);
          const [x, z] = at(r, t, d);
          if (!fits(r, x, z, rr, 0.06)) continue;
          r.things.push({ key: `${r.i}/${kind}/t${k}`, kind, x, z, y: floorAt(r, x, z), turn: t, r: rr, h, rest: "floor", s: dice(seed + k) });
          break;
        }
    // a bare round left over 3 m across gets a woven rug in its middle (stepped on, in nobody's way)
    if (r.kind !== "terrace" && r.kind !== "open" && !r.closed)
      for (let k = 0; k < 40; k++) {
        const e = emptiest(r);
        if (e.r * 2 <= BARE - 0.2) break;
        const rr = Math.min(0.42, e.r - 0.1);
        const spot = [[0, 0], ...Array.from({ length: 8 }, (_, j) => [Math.sin(j * 0.785) * e.r * 0.5, Math.cos(j * 0.785) * e.r * 0.5])]
          .map(([dx, dz]) => [e.x + dx, e.z + dz])
          .find(([x, z]) => fits(r, x, z, rr, 0.02));
        if (!spot) break;
        r.things.push({ key: `${r.i}/mat/b${k}`, kind: "mat", x: spot[0], z: spot[1], y: floorAt(r, spot[0], spot[1]), turn: dice(seed + k) * TAU, r: rr, h: 0.02, rest: "floor", s: dice(seed + k * 3) });
      }
    // Every floor has something to do there: one with nothing usable left gets a small thing where it fits.
    if (!r.posts.some((p) => p.at && p.act !== "lie" && p.who !== "child")) {
      let done = false;
      for (const kind of ["plants", "baskets", "beans", "jars", "cushion"]) {
        const def = DEFS[kind];
        for (let k = 0; k < 160 && !done; k++) {
          const t = dice(seed + k * 1.37) * TAU;
          const d = r.core + (wallAt(r, t) - r.core) * (0.25 + 0.7 * dice(seed + k * 2.11));
          const [x, z] = at(r, t, d);
          if (!fits(r, x, z, def.r, 0.04)) continue;
          const th: Thing = { key: `${r.i}/${kind}/u`, kind, x, z, y: floorAt(r, x, z), turn: t + Math.PI, r: def.r, h: def.h, rest: "floor", s: 0.5 };
          r.things.push(th);
          const posts = (def.posts?.(th) ?? []).filter((p) => p.on || (standable(r, p.x, p.z, th.key) && ways.includes(g.near(p.x, p.z, 0.5))));
          if (!posts.length) {
            r.things.pop();
            continue;
          }
          r.posts.push(...posts);
          // the spots it now stands on, or shuts off, are no spots
          const g2 = grid(r);
          const w2 = entries({ stairs, door: s.door }, r).map(([ex, ez]) => g2.near(ex, ez, 0.8)).filter((q) => q >= 0);
          r.posts = r.posts.filter((p) => {
            if (p.on) return true;
            return standable(r, p.x, p.z, p.at) && (!w2.length || w2.includes(g2.near(p.x, p.z, 0.5)));
          });
          done = r.posts.some((p) => p.at === th.key);
          if (!done) r.things.pop();
          else r.things = r.things.filter((t) => !DEFS[t.kind]?.posts || r.posts.some((p) => p.at === t.key));
        }
        if (done) break;
      }
    }
  }
  const inUse = rooms.length;
  const area = rooms.reduce((a, r) => a + Math.PI * (Math.min(...r.R) ** 2 - r.core ** 2), 0);
  const folk = h ? householdOf(id, h.kindred, h.seed, inUse) : staffOf(id, sp?.shape ?? "", rooms.length, seed, area, rooms[0]?.use);
  const R = id === "heart" ? Math.max(...Array.from({ length: 12 }, (_, k) => girth(s.floors[0].y + 2, (k / 12) * TAU))) + 3 : s.r + 0.6;
  const out: Inside = {
    ...{ id, name: s.name, sort: s.sort, form: s.form, kindred, wealth, age: h?.age ?? 4, who: s.who, street: streetOf(id) },
    ...{ round: { x: s.p[0], z: s.p[2], R, foot, top: Math.max(top + 3.2, s.p[1] + (h ? h.r * 0.6 : 2)) }, rooms, stairs, folk, shape: s },
  };
  if (o.plan === undefined) cache.set(id, out);
  return out;
};

/** Which floor of a home has closed itself (or -1): read by the rooms and by the households alike. */
export const closedFloor = (id: string) => {
  const h = HOME[id];
  const s = shapeOf(id);
  if (!h || !s || !(h.age >= 3 && s.floors.length >= 3 && dice(h.seed + 0.47) < 0.22)) return -1;
  const i = s.floors.length - 1;
  const f = s.floors[i];
  const kind = kindOf(s, f, i);
  const door = Math.abs(s.door.p[1] - f.y) < 1.2 && s.openings.some((w) => w.kind === "door" && Math.abs(w.p[1] - f.y) < 1.4);
  return kind !== "terrace" && kind !== "gillhall" && !door ? i : -1;
};
let homesFolk: Map<string, Folk[]> | null = null;
/**
 * Every home's household, without laying out a room: the same people as `insideOf(id).folk`. For the life lane, which
 * draws whoever `stateAt` says is out.
 */
export const HOUSEHOLDS = () =>
  (homesFolk ??= new Map(HOMES.map((h) => [h.id, householdOf(h.id, h.kindred, h.seed, h.floors.length)])));
/** What a room's plan is: which things, and in which part of the room they stand, seen from its door or stair. */
export const planOf = (r: Room) => {
  const t0 = r.door ? Math.atan2(r.door.p[0] - r.mx, r.door.p[2] - r.mz) : 0;
  return `${r.kind}:${r.use}:` + r.things
    .filter((t) => t.kind !== "beetles" && t.kind !== "glimrun")
    .map((t) => `${t.kind}@${Math.floor(((((Math.atan2(t.x - r.mx, t.z - r.mz) - t0) / TAU) % 1) + 1) % 1 * 6)}`)
    .sort()
    .join(",");
};

/** Those who keep a place: hosts, cooks, keepers; the crowd comes and goes by the hour. */
const CRAFT: Partial<Record<Use, string>> = { kitchen: "cook", table: "cook", heal: "healer", work: "weaver", seeds: "keeper", study: "teacher", machine: "keeper", garden: "grower" };
const staffOf = (id: string, shape: string, floors: number, seed: number, area = 0, use?: Use): Folk[] => {
  const kins: Kindred[] = ["bole", "cap", "reed", "skein"];
  // a great hall has many hands: a kitchen of a hundred, as the name says
  const n = Math.max(3, floors * 2 + 2, Math.min(150, Math.round(area / (use === "kitchen" || use === "work" ? 3 : 9))));
  return Array.from({ length: n }, (_, k) => {
    const kin = kins[Math.floor(dice(seed + k * 2.7) * 4)];
    return householdOf(`${id}~${k}`, kin, seed + k * 101, 1)[k % 2 ? 1 : 2];
  }).map((f, k): Folk => ({ ...f, id: `${id}/${k}`, shift: (k % 3 === 2 ? "night" : k % 3 === 1 ? "stay" : "day") as Folk["shift"], craft: shape === "heart" ? "keeper of the stillness" : k % 4 === 3 ? "keeper" : (use && CRAFT[use]) ?? "keeper" }))
    // and on each floor its own keepers, always in: two, four in a great place
    .concat(Array.from({ length: floors }).flatMap((_, f) => householdOf(`${id}~f${f}`, kins[Math.floor(dice(seed + f * 5.3) * 4)], seed + f * 211, 1, area > GREAT * 2 ? 4 : 2).filter((x) => x.shift === "kin").map((x, j): Folk => ({ ...x, id: `${id}/f${f}/${j}`, floor: f, craft: (use && CRAFT[use]) ?? "keeper" }))));
};
