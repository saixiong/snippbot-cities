/** What Labyrinth's page server (server/labyrinth_page.py) tells the page, field by field. */
import type { Placed } from "../rooms/people";
import type { Living } from "./listed";

export type LabyMood = "clear" | "rain" | "mist" | "bloom" | "spores" | "moult" | "hush";
export type LabySky = "clear" | "rain" | "mist";
export type LabyRide = "velamoth" | "lift" | "creeper" | "runner" | "laugh" | "gondola" | "drop" | "wick";
export const RIDES: { id: LabyRide; name: string; what: string }[] = [
  { id: "velamoth", name: "Velamoth", what: "A gondola of twenty on a velvet-winged moth, between bark perches." },
  { id: "lift", name: "Stem lift", what: "A basket raised by a lifting tendril up a cap's stem." },
  { id: "creeper", name: "Creeper", what: "A broad leaf on a crawling vine, from the roots to the crown." },
  { id: "runner", name: "Runner pod", what: "A seedpod seat gliding down a slick vine." },
  { id: "laugh", name: "The Long Laugh", what: "The whole slide: nine turns round the Tree." },
  { id: "gondola", name: "Night gondola", what: "Along the root canals of the Underglow, at night." },
  { id: "drop", name: "One drop of glim", what: "From the Thirst to the crown, down an arm and back." },
  { id: "wick", name: "Get lost", what: "A wick beetle leads you to a place you haven't seen." },
];

export interface LabyAction {
  id: string;
  name: string;
  what: string;
  words: boolean;
}
export interface LabyEvent {
  id: number;
  hour: number;
  who: string[];
  place: string;
  action: string;
  told: string;
  changes: [string, unknown, unknown][];
}
export interface LabyPlace {
  id: string;
  name: string;
  sort: "loop" | "station" | "cap" | "place" | "venue";
  what: string;
  now: string;
  past: LabyEvent[];
  actions: LabyAction[];
}
export interface LabyPerson {
  id: string;
  name: string;
  kindred: string;
  craft: string;
  shift: string;
  home: string;
  work: string;
  friends: string[];
  grudge: string;
  look: string;
  at: string;
  doing: string;
  cord: { owes: number; owed: number; oldest: string };
}
export interface LabyGlim {
  water: number;
  rising: number;
  cups: number;
  held: number;
  spent: number;
  pour: number;
  met: number;
  heart: number;
  roots: number;
  mouths: number;
  hush: boolean;
  lift: number;
  power: Record<string, number>;
  colour: Record<string, "white-gold" | "turquoise" | "violet" | "dark">;
  closed: string[];
  blocked: string[];
  loop: boolean;
}
export interface LabyTrade {
  stores: Record<string, number>;
  ways: number;
  imports: Record<string, number>;
  knots: number;
  exported: number;
  asking: number;
  travel: number;
  yesterday: Record<string, number | boolean>;
  people: number;
  homes: number;
}
export interface LabyState {
  changes: number;
  name: string;
  about: string;
  hour: number;
  clock: string;
  mood: LabyMood;
  words: string;
  sky: LabySky;
  moods: string[];
  running: boolean;
  coming: { in: number; sky: LabySky; moods: string[] }[];
  light: number | null;
  kindling: { from: number; long: number; last: { day: number; pour: number; reached: string[]; hush: boolean }[] };
  glim: LabyGlim;
  trade: LabyTrade;
  places: LabyPlace[];
  people: LabyPerson[];
  visitors: { id: string; name: string; at: string; carries: string[]; owes: number }[];
  crowds: Record<string, number>;
  record: LabyEvent[];
  news: LabyEvent[];
  talks: { id: number; a: string; b: string; place: string; hour: number; lines: { who: string; text: string }[] }[];
  made: { closed: string[]; mood: { is: string; from: number; until: number } | null; light: number | null; log: string[]; n: number };
}
export interface LabyInside {
  id: string;
  name: string;
  what: string;
  kindred?: string;
  form?: string;
  district?: string;
  floors?: string[];
  people?: (Omit<Living, "id"> & { id?: string })[];
  /** who the drawing shows in it, while it stands open and they are those of `people` */
  drawn?: () => Placed[] | null;
  home?: {
    craft: string;
    shift: string;
    people: number;
    owes: number;
    owed: number;
    hungry: number;
    content: number;
    /** they are at work at this hour; the Kindling is on */
    working?: boolean;
    kindling?: boolean;
  };
  citizens?: unknown[];
  now?: string;
  crowd?: number;
  visitors?: string[];
}
export interface LabyAnswer {
  ok: boolean;
  text: string;
  state: LabyState;
}
export type LabyOrder =
  | { do: "close" | "open"; what: string }
  | { do: "mood"; mood: string; hours?: string }
  | { do: "light"; hour: string }
  | { do: "undo" };
export interface LabySeen {
  what: "city" | "outside" | "inside";
  id: string;
  floor: number | "all";
  floors: { name: string; use: string; people: { name: string; does: string; out: boolean }[] }[];
  near: string[];
  light: number;
  changes: number;
  from: LabyRide | null;
}
export type LabyPiece =
  | { t: "kept" | "end" }
  | { t: "text"; text: string }
  | { t: "did"; ok: boolean; text: string }
  | { t: "show"; where?: string; ride?: LabyRide }
  | { t: "error"; text: string };
export interface LabyChatState {
  on: boolean;
  lines?: { who: "you" | "agent"; text: string; did?: string[]; error?: string }[];
  busy?: boolean;
  model?: string;
}
/** The page talks to its server only through this: the real one (`labyrinthClient`) or a made-up one. */
export interface LabyClient {
  state(signal?: AbortSignal): Promise<LabyState>;
  inside(id: string, signal?: AbortSignal): Promise<LabyInside>;
  act(place: string, action: string, item?: string): Promise<LabyAnswer>;
  change(order: LabyOrder): Promise<LabyAnswer>;
  wait(hours: number): Promise<LabyAnswer>;
  run(on: boolean): Promise<LabyAnswer>;
  reset(): Promise<LabyAnswer>;
  chat(signal?: AbortSignal): Promise<LabyChatState>;
  look(seen: LabySeen): Promise<void>;
  /** `shot`: the picture as it is on the screen, for a guide that can look at one */
  say(text: string, seen: LabySeen, on: (piece: LabyPiece) => void, signal?: AbortSignal, shot?: string): Promise<void>;
}
/** What can be closed, with words for the page; the rules have the same list (labyrinth_rooms.CLOSABLE). */
export const LINKS: { id: string; name: string; part: "loop" | "return" | "station" | "bough" }[] = [
  { id: "thirst", name: "The Thirst", part: "loop" },
  { id: "ripen", name: "The Thousand Cups", part: "loop" },
  { id: "pour", name: "The Kindling", part: "loop" },
  { id: "dawn", name: "The dawn arm", part: "loop" },
  { id: "dusk", name: "The dusk arm", part: "loop" },
  { id: "lift", name: "Creepers and lifts", part: "loop" },
  { id: "giving", name: "The Giving Back", part: "loop" },
  { id: "work", name: "Gardens and workshops", part: "return" },
  { id: "use", name: "Saving scraps", part: "return" },
  { id: "chutes", name: "Scrap chutes", part: "return" },
  { id: "beds", name: "Mushroom beds", part: "return" },
  { id: "mulch", name: "Feeding the roots", part: "return" },
  { id: "choir", name: "The Slow Choir", part: "station" },
  { id: "laddering", name: "The Laddering", part: "station" },
  { id: "kitchen", name: "The Kitchen", part: "station" },
  { id: "looms", name: "The Breathing Looms", part: "station" },
  { id: "laugh", name: "The Long Laugh", part: "station" },
  { id: "stage", name: "The Turning Stage", part: "station" },
  { id: "steeps", name: "The Seven Steeps", part: "station" },
  { id: "seedhouse", name: "The Seedhouse", part: "station" },
  { id: "firstwater", name: "Firstwater", part: "bough" },
  { id: "song", name: "Song", part: "bough" },
  { id: "elsewhere", name: "Elsewhere", part: "bough" },
  { id: "tumble", name: "Tumble", part: "bough" },
  { id: "barter", name: "Barter", part: "bough" },
  { id: "supper", name: "Supper", part: "bough" },
  { id: "hands", name: "Hands", part: "bough" },
];
export const MOODS: { id: string; name: string }[] = [
  { id: "own", name: "Its own" },
  { id: "clear", name: "Clear" },
  { id: "rain", name: "Great rain" },
  { id: "mist", name: "Mist" },
  { id: "bloom", name: "Bloom" },
  { id: "spores", name: "Spore night" },
  { id: "moult", name: "Moult" },
];
