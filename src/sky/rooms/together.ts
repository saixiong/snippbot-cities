/**
 * What is done together in a room, as data: who leads at which thing, what the others do and where they are.
 * A lesson has a teacher at the chart board and pupils at the seats before it; a cook stirs and a helper kneads at
 * the table beside the stove; who plays has listeners; who sells stands behind the counter and who buys before it.
 */
import type { Deed, Scene } from "./uses";

export interface Cast {
  lead: readonly Deed[];
  /** what those who join do, standing; sitting; and in the air or on a shelf */
  join: readonly Deed[];
  seated?: readonly Deed[];
  flown?: readonly Deed[];
  /** where they are: before it (seats, a perch or standing), at a thing that helps, across it, at its table, in a bed */
  where: "before" | "helper" | "across" | "table" | "bed";
  helpers?: readonly string[];
  /** how many join at most, and how far from the thing they may be */
  most: number;
  reach: number;
}
export const SCENES: Record<Scene, Cast> = {
  lesson: {
    lead: ["teach", "teach", "peer"],
    join: ["listen"],
    seated: ["listen", "write"],
    flown: ["listen", "perch"],
    where: "before",
    most: 7,
    reach: 7,
  },
  reading: {
    lead: ["read", "teach"],
    join: ["listen"],
    seated: ["listen"],
    flown: ["listen", "perch"],
    where: "before",
    most: 6,
    reach: 7,
  },
  music: {
    lead: ["play", "play", "tune"],
    join: ["listen", "sing"],
    seated: ["listen"],
    flown: ["listen", "sing", "perch"],
    where: "before",
    most: 7,
    reach: 7,
  },
  cooking: {
    lead: ["stir", "stir", "pour", "stoke"],
    join: ["knead", "chop"],
    flown: ["sort", "perch"],
    where: "helper",
    helpers: ["kneading table", "table", "counter", "small table"],
    most: 1,
    reach: 5,
  },
  shop: {
    lead: ["serve", "count", "pack"],
    join: ["pay", "talk"],
    flown: ["pay", "talk"],
    where: "across",
    most: 1,
    reach: 3,
  },
  game: {
    lead: ["game"],
    join: ["game", "laugh"],
    seated: ["game", "laugh"],
    where: "table",
    most: 1,
    reach: 2.5,
  },
  care: {
    lead: ["tend", "talk"],
    join: ["doze"],
    where: "bed",
    most: 1,
    reach: 4,
  },
  fitting: {
    lead: ["sew", "fold"],
    join: ["idle", "talk"],
    flown: ["hover", "talk"],
    where: "before",
    most: 1,
    reach: 3,
  },
};
