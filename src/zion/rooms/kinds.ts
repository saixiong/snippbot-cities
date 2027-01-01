/**
 * What a home is, in numbers, for both sides of its walls. The outside draws its front from `doors` and `windows`; the
 * inside draws its rooms from `floors`. Both come from `shapeOf` (shape.ts), so they can't disagree.
 *
 * A home's own frame: the door sill on the street is 0,0,0; +z looks out of the door, into the open; +y is up; the rooms
 * lie behind the door, at z < 0. `frame.yaw` turns that frame into the canyon the way `Kit.at` turns things: local +z is
 * [sin(yaw), 0, cos(yaw)] in the canyon.
 */
import type { P3 } from "../base";

export type XZ = [number, number];
import type { Build, Calling, HomeSpec } from "../homes";
export type { Build, Calling, HomeSpec };
export type Use = NonNullable<HomeSpec["use"]>;
/** Who builds each way: the outline tells who built a home; one home in four belongs to somebody of another calling. */
export const BUILT_BY: Record<Build, Calling> = {
  carved: "carver",
  leaner: "carver",
  nod: "carver",
  hung: "rigger",
  tent: "rigger",
  bone: "carver",
  kettle: "kettler",
  bell: "fogfolk",
  rookery: "wingfolk",
  skull: "carver",
};
/** A great tent over its skin (the city's squares), not a stall standing on one. */
export const great = (s: HomeSpec) => !!s.skin && (s.id.startsWith("tent:") || s.wide > 20);
/** Which street a home is on: homes on one street must not repeat a room. */
export const streetOf = (s: HomeSpec) => (s.bone ? `bone:${s.bone}` : s.skin ? `skin:${s.skin}` : `${s.rock}:${s.body ?? -1}`);

/** What a wall, floor or ceiling is made of. */
export type Stuff = "rock" | "bone" | "plank" | "cloth" | "clay" | "hide" | "shell";

/** One floor, in the home's own frame. */
export interface Floor {
  /** 0 is the lowest */
  n: number;
  /** where its floor is at x = z = 0, and how much room there is over it */
  y: number;
  h: number;
  /** its outline, convex, against the clock seen from above */
  pts: XZ[];
  /** the floor rises so much per unit of x and of z: carved floors follow the beds, which tip a little */
  slope: XZ;
  /** the walls lean so far in x and z per unit of height (a Leaner's walls lean with the fallen tower) */
  lean: XZ;
  /** how thick its walls are, and what of */
  wall: number;
  stuff: Stuff;
  /** under the street */
  under: boolean;
  /** under the sky: a perch or roof garden with no ceiling */
  open: boolean;
  /** round walls (bell, kettle, tent, bone): how the wall bulges between corners is drawn as a curve */
  round: boolean;
  /** a great tent's hide: it dips under its own weight, so far at its middle `at`, an ellipse turned by `turn` */
  dip?: { at: XZ; turn: number; a: number; b: number; depth: number };
  /** a deck in a lying bone: the bone's axis seen from above (a to b), its height and inner radius; the long walls are its curve */
  tube?: { a: XZ; b: XZ; y: number; r: number };
  /** heights (in the home's frame) where a bed of the rock crosses its walls, and the bed's tone */
  beds: { y: number; tone: number; hard: number }[];
}
export interface Opening {
  at: P3;
  w: number;
  h: number;
  /** out of the wall, in the home's frame */
  out: P3;
  /** which floor it lights or lets in */
  floor: number;
  glazed: "shell" | "skin" | "open" | "shutter";
}
export interface HomeShape {
  id: string;
  build: Build;
  frame: { at: P3; yaw: number };
  floors: Floor[];
  doors: Opening[];
  windows: Opening[];
  /** a hung cabin swings round a point over it, so far and so slowly */
  sway?: { pivot: P3; amp: number; period: number };
  /** cloth that breathes in the wind */
  billow?: number;
  /** a Nod: a plumb line hangs in every room */
  plumb: boolean;
  /** a chimney with a phoenix roost: where it leaves the roof, in the home's frame */
  roost?: P3;
}
