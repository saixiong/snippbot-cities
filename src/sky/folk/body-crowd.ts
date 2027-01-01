/**
 * The crowd outdoors, as the page draws it: whoever `life` says is out (`Passer`, one each, with an errand),
 * turned into a body and a pose for `Crew.add`. `life`'s `Crowd` says where everybody is (`Out`); the
 * dev pages use the plainer `Passer`.
 */
import * as THREE from "three";
import type { Doing } from "../figure";
import { blend } from "./body";
import { sizeOf, streetPose, unitOf } from "./bodies";
import { lookOf, type Look } from "./look";
import { FLIGHT, STREET, type Act, type Hold, type People, type Who } from "./types";
import type { Out } from "../stroll";

/** Somebody outdoors at one moment, as `life` gives them. */
export interface Passer {
  id: string;
  /** their key in the rules' books, when they are in them */
  book?: string;
  people: People;
  child?: boolean;
  /** what the books say of them, for the body */
  who?: Partial<Who>;
  x: number;
  /** the floor under the feet; for a flyer the middle of its body */
  y: number;
  z: number;
  face: number;
  move: "walk" | "stand" | "fly" | "hover" | "perch";
  act: string | null;
  prop: string | null;
  hold: string | null;
  /** cycles of two steps walked, and how long (world units) two steps are */
  cycle: number;
  stride: number;
  /** wing beat, in turns; how far the body leans into a flight */
  beat?: number;
  lean?: number;
  /** from walking (0) to the act (1) */
  mix?: number;
  /** world units a second */
  speed?: number;
  climb?: number;
  say(): string;
}
export interface CrowdSource {
  /** some of the work it needs before it can answer: true once it can */
  work?(ms: number): boolean;
  at(t: number, hour: number, weather?: unknown): readonly Passer[];
}

const looks = new Map<string, Look>();
/** The look of somebody outdoors: made once, the same every picture. */
export function lookOfPasser(p: Passer): Look {
  let l = looks.get(p.id);
  if (!l) {
    l = lookOf({ ...p.who, id: p.book ?? p.id, people: p.people, life: p.child ? "child" : p.who?.life });
    looks.set(p.id, l);
    if (looks.size > 4000) looks.delete(looks.keys().next().value!);
  }
  return l;
}
const HOLDS = new Set<Hold>(["arms", "shoulder", "one", "head", "push", "up", "end", "hand"]);
const TALKS = new Set(["talk", "argue", "hawk", "teach", "sing", "laugh"]);

/** How somebody outdoors is drawn now. `at` is filled in and returned in the doing. */
export function doingOf(p: Passer, look: Look, t: number, at: THREE.Vector3): Doing {
  const hold = p.hold && HOLDS.has(p.hold as Hold) ? (p.hold as Hold) : null;
  const act = (p.act ?? "stand") as Act;
  let y = p.y;
  let up = false;
  let pose;
  if (p.move === "walk") {
    pose = streetPose(look, { kind: "step", cycle: p.cycle, stride: p.stride, hold });
    if (p.act && p.mix) pose = blend(pose, streetPose(look, { kind: "do", act, t }), p.mix);
  } else if (p.move === "fly" || p.move === "hover") {
    const speed = p.speed ?? (p.move === "fly" ? FLIGHT.cruise : 0);
    pose = streetPose(look, { kind: "fly", t: t + (p.beat ?? 0) / 10, speed, climb: p.climb, hold });
    // The page is told the middle of the body; the crew wants the point under its toes.
    const s = sizeOf(look, STREET);
    y = p.y - s.hang - look.build.spine * 0.5 * unitOf(look, STREET);
    up = true;
  } else if (p.move === "perch") {
    pose = streetPose(look, { kind: "do", act: "perch", t });
    up = true;
  } else pose = streetPose(look, { kind: "do", act, t });
  at.set(p.x, y, p.z);
  return {
    ...{ at, face: p.face, pose, size: STREET, t, prop: p.prop, up },
    ...{ speed: p.speed ?? (p.move === "walk" ? 0.8 : 0), talks: TALKS.has(act) },
  };
}

// ── life's crowd ─────────────────────────────────────────────────────
const LIFE = { child: "child", young: "young", grown: "grown", old: "old" } as const;
const BUILDS = new Set(["slight", "slender", "lean", "sturdy", "broad", "stout"]);
/** The look of somebody of life's crowd, from the books' row: the same person as indoors and next week. */
export function lookOfOut(o: Out): Look {
  let l = looks.get(o.book);
  if (!l) {
    const [, sex, life, build, trade, standing] = o.who ?? [];
    l = lookOf({
      ...{ id: o.book, people: o.people, trade: trade || undefined, standing },
      life: o.child ? "child" : (LIFE as Record<string, Who["life"]>)[life ?? ""],
      sex: sex === "f" || sex === "m" ? sex : undefined,
      build: build && BUILDS.has(build) ? (build as Who["build"]) : undefined,
    });
    looks.set(o.book, l);
    if (looks.size > 4000) looks.delete(looks.keys().next().value!);
  }
  return l;
}
/** How somebody of life's crowd is drawn now; `at` is filled in. */
export function doingOfOut(o: Out, look: Look, t: number, at: THREE.Vector3): Doing {
  const pose = o.pose(look);
  let y = o.y;
  const flies = o.move === "fly" || o.move === "hover";
  // Life gives the middle of a flyer's body; the crew wants the point under its toes.
  if (flies) y -= sizeOf(look, STREET).hang + look.build.spine * 0.5 * unitOf(look, STREET);
  at.set(o.x, y, o.z);
  return {
    ...{ at, face: o.face, pose, size: STREET * Math.max(0.05, o.shown), t, prop: o.prop, up: flies || o.move === "perch" },
    ...{ speed: o.move === "walk" ? o.pace : flies ? o.pace : 0, talks: !!o.act && TALKS.has(o.act) },
  };
}
