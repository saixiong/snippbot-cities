/**
 * What one does with each thing that stands in High Skerry's rooms, and who does it how. A thing without a row
 * here is never used by anybody, so every name `Kit.thing` is given must be in `USES`, `SEATS`, `RESTS` or `LIES`
 * (a check holds that over all 770 buildings). Heights are in room units for a human; the rooms make them smaller
 * in a narrow room, and an elf or a fairy does the same thing from where their own body is.
 */
import type { Prop as Held } from "../folk/types";

/** What is in the hands: what the bodies of `folk/` can hold, and a rag, which they draw as a cloth. */
export type Prop = Held | "rag";

export type Folk = "elf" | "human" | "fairy";
export const FOLKS: readonly Folk[] = ["elf", "human", "fairy"];
/** What somebody does. `life.ts` turns it into a pose of their own body. */
export type Deed =
  // fire and food
  | "stir"
  | "knead"
  | "chop"
  | "pour"
  | "serve"
  | "eat"
  | "drink"
  | "stoke"
  // books and numbers
  | "read"
  | "write"
  | "weigh"
  | "count"
  | "sort"
  // hands
  | "wind"
  | "tune"
  | "sew"
  | "wash"
  | "polish"
  | "sweep"
  | "dust"
  | "water"
  | "hammer"
  | "crank"
  | "pull"
  | "grind"
  | "paint"
  | "peer"
  | "pack"
  | "take"
  | "fold"
  | "hang"
  | "mend"
  | "tend"
  // together
  | "teach"
  | "listen"
  | "play"
  | "sing"
  | "talk"
  | "laugh"
  | "pay"
  | "game"
  // rest
  | "soak"
  | "sleep"
  | "doze"
  | "lounge"
  | "idle"
  // only who has wings
  | "hover"
  | "perch";
/** What is in the hands for it, when the thing doesn't say. Nobody polishes with a quill. */
export const HELD: Partial<Record<Deed, Prop | null>> = {
  eat: "mug",
  drink: "mug",
  read: "book",
  listen: null,
  idle: null,
  lounge: null,
  doze: null,
  sleep: null,
  soak: null,
  laugh: null,
  talk: null,
};

/** What one does at a thing. */
export interface Use {
  deeds: readonly Deed[];
  prop?: Prop;
  /** one comes away from it with this in the arms */
  gives?: Prop;
  /** where what it gives goes: names of things, in the order one looks for them. "stairs" takes it down. */
  to?: readonly string[];
  /** how high the hands are at it, for a human */
  high?: number;
  /** one goes to it from all sides, and not only from before it */
  round?: boolean;
  /** only these do it; nobody else even goes there */
  who?: readonly Folk[];
  /** a fairy stands or sits on its top, and so may only one who has wings */
  perch?: boolean;
  /** what it is for when two or more do something there together: `together.ts` */
  scene?: Scene;
}
/** Doing something together: the one who leads at a thing, and who join at the seats or beside it. */
export type Scene = "lesson" | "cooking" | "music" | "shop" | "reading" | "game" | "care" | "fitting";

const SHELF_TO = ["counter", "table", "desk", "workbench", "crates", "stairs", "shelves"] as const;
const FOOD_TO = ["table", "counter", "small table", "stairs", "shelves", "crates"] as const;
const BOOK_TO = ["desk", "high desk", "table", "lectern", "reading chair", "stairs", "shelves", "crates"] as const;
const BOX_TO = ["shelves", "counter", "crates", "workbench", "stairs", "table"] as const;

export const USES: Record<string, Use> = {
  // food
  stove: { deeds: ["stir", "stir", "pour"], prop: "ladle", high: 1.0, gives: "box", to: FOOD_TO, scene: "cooking" },
  fireplace: { deeds: ["stoke", "idle", "drink"], high: 0.6, gives: "box", to: ["stairs", "table", "shelves", "crates"] },
  oven: { deeds: ["stoke", "knead"], high: 0.9, gives: "box", to: FOOD_TO, scene: "cooking" },
  "kneading table": { deeds: ["knead", "chop"], high: 0.92, round: true, gives: "box", to: ["oven", "stove", "counter", "shelves", "crates", "table", "stairs"] },
  counter: { deeds: ["serve", "count", "pack"], high: 1.02, scene: "shop" },
  table: { deeds: ["chop", "pour", "fold", "sort"], high: 0.88, round: true },
  "small table": { deeds: ["drink", "game"], prop: "mug", round: true, scene: "game" },
  barrel: { deeds: ["pour", "take"], high: 0.9, gives: "mug", to: ["counter", "table", "small table", "pool", "shelves", "crates", "stairs"] },
  "tea urn": { deeds: ["pour", "serve"], high: 1.1, gives: "mug", to: ["table", "small table", "counter", "shelves", "crates", "stairs"] },
  // books, letters, numbers
  desk: { deeds: ["write", "read", "count"], prop: "quill", high: 0.8, gives: "book", to: ["pigeonholes", "notice board", "shelves", "stairs", "crates", "table"] },
  "high desk": { deeds: ["write", "read"], prop: "quill", high: 1.22, who: ["elf"], gives: "book", to: BOOK_TO },
  lectern: { deeds: ["read", "teach"], prop: "book", high: 1.25, scene: "reading" },
  shelves: { deeds: ["take", "dust", "sort"], high: 1.3, gives: "box", to: SHELF_TO },
  bookcase: { deeds: ["take", "read", "dust"], high: 1.4, gives: "book", to: BOOK_TO },
  pigeonholes: { deeds: ["sort", "take"], high: 1.3, gives: "book", to: ["desk", "counter", "stairs", "shelves", "crates", "table"] },
  "chart board": { deeds: ["teach", "write", "peer"], high: 1.45, scene: "lesson" },
  "notice board": { deeds: ["read", "write"], high: 1.45 },
  scales: { deeds: ["weigh", "count"], high: 1.0, gives: "box", to: BOX_TO },
  globe: { deeds: ["peer", "teach"], high: 1.0, round: true, scene: "lesson" },
  telescope: { deeds: ["peer", "write"], high: 1.35 },
  curiosity: { deeds: ["peer", "polish", "dust"], prop: "rag", high: 1.1 },
  // hands and machines
  workbench: { deeds: ["hammer", "mend", "polish"], prop: "hammer", high: 0.92, gives: "box", to: BOX_TO },
  "sewing table": { deeds: ["sew", "sew", "fold"], prop: "needle", high: 0.78, gives: "box", to: ["rack", "counter", "wardrobe", "stairs", "shelves", "crates", "table"], scene: "fitting" },
  forge: { deeds: ["stoke", "hammer"], high: 0.9, gives: "box", to: ["anvil", "workbench", "shelves", "crates", "table", "stairs"] },
  anvil: { deeds: ["hammer"], prop: "hammer", high: 0.8, round: true, gives: "box", to: ["rack", "workbench", "crates", "shelves", "table", "stairs"] },
  "great wheel": { deeds: ["crank", "wind"], high: 1.1 },
  millstone: { deeds: ["grind", "crank"], high: 0.9, round: true, gives: "box", to: ["sack", "crates", "counter", "stairs", "shelves", "table"] },
  clockwork: { deeds: ["wind", "tune", "polish"], high: 1.2 },
  tank: { deeds: ["crank", "peer"], high: 1.2 },
  pipe: { deeds: ["mend", "crank"], high: 1.1 },
  bell: { deeds: ["pull", "polish"], high: 1.3 },
  "lamp of the tower": { deeds: ["polish", "crank", "peer"], high: 1.2 },
  easel: { deeds: ["paint", "peer"], high: 1.3 },
  loom: { deeds: ["sew", "crank"], high: 1.0, gives: "box", to: ["rack", "shelves", "stairs", "crates", "table"] },
  // goods
  crate: { deeds: ["pack", "take"], high: 0.5, gives: "box", to: BOX_TO },
  crates: { deeds: ["pack", "take"], high: 0.6, gives: "box", to: ["shelves", "counter", "workbench", "stairs", "crates", "table"] },
  sack: { deeds: ["pack", "take"], high: 0.4, round: true, gives: "box", to: ["millstone", "counter", "shelves", "stairs", "crates", "table"] },
  rack: { deeds: ["take", "hang", "fold"], high: 1.3, gives: "box", to: ["counter", "sewing table", "stairs", "shelves", "crates", "table"] },
  wardrobe: { deeds: ["take", "fold"], high: 1.3, gives: "box", to: ["bed", "rack", "washing line", "shelves", "crates", "table", "stairs"] },
  "washing line": { deeds: ["hang", "fold"], high: 1.6, round: true, gives: "box", to: ["wardrobe", "rack", "stairs", "shelves", "crates", "table"] },
  "wash tub": { deeds: ["wash", "wash", "hang"], high: 0.85, gives: "box", to: ["washing line", "rack", "shelves", "crates", "table", "stairs"] },
  // growing
  plant: { deeds: ["water", "tend"], prop: "can", high: 0.7, round: true },
  planter: { deeds: ["water", "tend", "take"], prop: "can", high: 0.7, round: true, gives: "box", to: ["table", "counter", "crates", "stairs", "shelves"] },
  // music and play
  piano: { deeds: ["play", "tune"], high: 0.9, scene: "music" },
  harp: { deeds: ["play", "tune"], high: 1.1, scene: "music" },
  stage: { deeds: ["play", "sing"], high: 1.2, scene: "music" },
  "toy box": { deeds: ["take", "game", "laugh"], high: 0.4, round: true, scene: "game" },
  // care
  basin: { deeds: ["wash", "pour"], high: 0.86 },
  pool: { deeds: ["wash", "tend"], high: 0.6 },
  // only who has wings: the top of a high shelf, the fairy's own shelf and the upper drawers
  "fairy shelf": { deeds: ["perch", "sew", "read", "polish"], perch: true, who: ["fairy"], high: 0.2 },
  "top drawer": { deeds: ["hover", "take", "sort"], perch: true, who: ["fairy"], gives: "book", to: ["desk", "counter", "table", "shelves", "crates", "stairs"] },
  "lamp ring": { deeds: ["hover", "polish"], perch: true, who: ["fairy"] },
};
/** Seats: how high one sits on it, and how far its seat goes forward. */
export const SEATS: Record<string, [high: number, edge: number]> = {
  chair: [0.48, 0.24],
  armchair: [0.48, 0.4],
  stool: [0.48, 0.22],
  bench: [0.48, 0.2],
  "reading chair": [0.52, 0.38],
  "window seat": [0.5, 0.4],
  cushion: [0.16, 0.3],
};
/** What one sleeps in: the top of what one lies on, and who it was made for. */
export const RESTS: Record<string, { high: number; who: readonly Folk[] }> = {
  bed: { high: 0.55, who: ["human", "elf"] },
  cot: { high: 0.4, who: ["human", "elf"] },
  "bunk bed": { high: 0.6, who: ["human", "elf"] },
  hammock: { high: 1.0, who: ["human", "elf"] },
  "fairy nest": { high: 0, who: ["fairy"] },
  "fairy bed": { high: 0, who: ["fairy"] },
  "fairy shelf": { high: 0, who: ["fairy"] },
};
/** What lies on the floor or hangs and is not used but walked on or seen by: these need no use. */
export const LIES: ReadonlySet<string> = new Set([
  ...["rug", "round rug", "hanging lamp", "standing lamp", "screen"],
]);
/** Everything that may be a thing's name in a room. */
export const KNOWN = (name: string) =>
  name in USES || name in SEATS || name in RESTS || LIES.has(name);
/** A deed in words, for whoever clicks on somebody: "Stirs the pot at the stove." */
export const SAID: Record<Deed, string> = {
  stir: "Stirs the pot",
  knead: "Kneads dough",
  chop: "Chops what goes in the pot",
  pour: "Pours",
  serve: "Serves",
  eat: "Eats",
  drink: "Drinks a cup",
  stoke: "Stokes the fire",
  read: "Reads",
  write: "Copies a page",
  weigh: "Weighs a parcel",
  count: "Counts it up",
  sort: "Sorts letters and papers",
  wind: "Winds the clockwork",
  tune: "Tunes the strings",
  sew: "Sews",
  wash: "Washes",
  polish: "Polishes",
  sweep: "Sweeps",
  dust: "Dusts",
  water: "Waters the plants",
  hammer: "Hammers",
  crank: "Turns the crank",
  pull: "Pulls the rope",
  grind: "Grinds",
  paint: "Paints",
  peer: "Looks closely",
  pack: "Packs a box",
  take: "Takes something out",
  fold: "Folds",
  hang: "Hangs things up",
  mend: "Mends",
  tend: "Looks after",
  teach: "Teaches",
  listen: "Listens",
  play: "Plays",
  sing: "Sings",
  talk: "Talks",
  laugh: "Laughs",
  pay: "Pays",
  game: "Plays a game",
  soak: "Has a bath",
  sleep: "Sleeps",
  doze: "Dozes",
  lounge: "Rests",
  idle: "Waits",
  hover: "Hovers",
  perch: "Sits up high",
};
