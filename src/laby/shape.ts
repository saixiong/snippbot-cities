/**
 * For the rooms lane: the true shape of every home and place, read from the same numbers that draw its outside.
 * Nothing here is drawn; nothing is copied by hand.
 *
 *   shapeOf(id)  floors (height, middle, wall at each turn, height of room, hole in the middle, use), the door, every
 *                window and band of panes as drawn, what holds it up, and `who`: the tag its outside is drawn with, so
 *                U.open = who opens that front (skin.ts).
 *   SHAPES        every id, homes first, then places (whose `who` is PLACE_WHO + their number).
 */
import type { V3 } from "./base";
import { dwell, type Opening, OPENINGS } from "./dwell";
import { HOME, HOMES } from "./homes";
import { Leaves } from "./leaves";
import { Grow, Lamps } from "./mesh";
import type { Level } from "./room";
import { SPOT, SPOTS, type Spot } from "./spots";
import { place, PLACE_WHO } from "./places";

export interface BuildingShape {
  id: string;
  name: string;
  /** home: one of the four kindreds; place: a station, cap, venue or one of the nine */
  sort: "home" | "station" | "cap" | "venue" | "place";
  /** how it has grown: hollow, burl, parasol, shelf, pod, raft, nest, tent, or a place's own shape */
  form: string;
  kindred: string | null;
  p: V3;
  r: number;
  h: number;
  floors: readonly Level[];
  door: { p: V3; turn: number; node: number };
  openings: readonly Opening[];
  held: readonly { by: string; at: V3 }[];
  /** the whole number in the tag of its outside's points; 0 for what has none yet */
  who: number;
}
const cache = new Map<string, BuildingShape>();
const quiet = { g: new Grow(), f: new Grow(), l: new Leaves(), m: new Lamps() };
/** The windows and doors a home's drawing makes, caught as it is drawn into a throwaway. */
const openingsOf = (id: string): Opening[] => {
  const h = HOME[id];
  const s: Spot | undefined = SPOT[id];
  if (!h && !s) return [];
  const list: Opening[] = [];
  OPENINGS.list = list;
  try {
    if (h) dwell(quiet.g, quiet.f, quiet.l, quiet.m, h);
    else place(quiet.g, quiet.f, quiet.l, quiet.m, s!);
  } finally {
    OPENINGS.list = null;
    // nothing of the throwaway is kept
    quiet.g.chunks.clear();
    quiet.f.chunks.clear();
    quiet.l.tufts.length = 0;
  }
  return list;
};
export const shapeOf = (id: string): BuildingShape | null => {
  const had = cache.get(id);
  if (had) return had;
  const h = HOME[id];
  const s = SPOT[id];
  let out: BuildingShape | null = null;
  if (h)
    out = {
      ...{ id, name: h.name, sort: "home", form: h.form, kindred: h.kindred, p: h.p, r: h.r, h: h.h },
      ...{ floors: h.floors, door: h.door, openings: openingsOf(id), held: h.held, who: h.n + 1 },
    };
  else if (s)
    out = {
      ...{ id, name: s.name, sort: s.sort, form: s.shape, kindred: null, p: s.p, r: s.r, h: s.h },
      ...{ floors: s.floors, door: s.door, openings: openingsOf(id), held: s.held, who: PLACE_WHO + s.n },
    };
  if (out) cache.set(id, out);
  return out;
};
export const SHAPES: readonly string[] = [...HOMES.map((h) => h.id), ...SPOTS.map((s) => s.id)];
