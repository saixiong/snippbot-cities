/**
 * What every lane of High Skerry's people agrees on: the three peoples, how big they are, what they can do
 * and hold. Bodies are in `body.ts` (sums), looks in `look.ts`, drawing in `../figure.ts` (`Crew`).
 *
 * Lengths of a body are its own: a human stands 1.85 high. In the world a body is drawn `size` times that:
 * `STREET` outdoors, `INDOORS` in the houses, so a human is 1.48 high in the street, an elf 1.76 and a fairy 0.64.
 */
export type People = "elf" | "human" | "fairy";
export const PEOPLES: readonly People[] = ["elf", "human", "fairy"];

/** How tall a grown one stands, in a body's own lengths (`HEIGHTS` in body.ts give the same, from the bones). */
export const HEIGHT: Record<People, number> = {
  elf: 2.2,
  human: 1.85,
  fairy: 0.8,
};
/** Shares among those without a name (PEOPLE.md, 1). */
export const SHARE: Record<People, number> = { elf: 0.4, human: 0.35, fairy: 0.25 };
/** How big a body is drawn in the street, and in a house. */
export const STREET = 0.8;
export const INDOORS = 0.93;
/** How fast each walks, world units a second at `STREET` size, at ease. Fairies fly at `FLIGHT`. */
export const PACE: Record<People, number> = { elf: 0.76, human: 0.84, fairy: 0.46 };
export const FLIGHT = { cruise: 2.2, slow: 0.9, climb: 0.9 };
/**
 * How high each sits, in world units indoors: the seat that fits them. A fairy sits on a shelf, a sill or a
 * cushion with its legs hanging; `perch` in body.ts puts the hips on the edge, wherever it is.
 */
export const SEAT: Record<People, number> = { elf: 0.56, human: 0.5, fairy: 0.22 };
/** How high a table top is that suits them, indoors. */
export const DESK: Record<People, number> = { elf: 0.92, human: 0.76, fairy: 0.34 };
/** How long a bed must be, and how wide. A fairy sleeps in a nest or a drawer of 0.6. */
export const BED: Record<People, [number, number]> = {
  elf: [2.1, 0.8],
  human: [1.9, 0.8],
  fairy: [0.7, 0.4],
};
/** The room a body needs round it when ways are looked up, world units in the street. */
export const ROOM: Record<People, number> = { elf: 0.3, human: 0.32, fairy: 0.16 };

/** What somebody holds or carries. Big loads can be seen from over the roofs. Names other lanes use are in `PROP_LIKE`. */
export type Prop =
  // in the hand
  | "mug"
  | "cup"
  | "jug"
  | "book"
  | "scroll"
  | "quill"
  | "chalk"
  | "letter"
  | "lamp"
  | "lantern"
  | "pole"
  | "broom"
  | "shovel"
  | "can"
  | "oilcan"
  | "jar"
  | "shears"
  | "spanner"
  | "hammer"
  | "poker"
  | "needle"
  | "lute"
  | "fiddle"
  | "bow"
  | "flute"
  | "harp"
  | "staff"
  | "brolly"
  | "cloth"
  | "bread"
  | "flower"
  | "flowers"
  | "spyglass"
  | "ladle"
  | "key"
  | "scales"
  | "bucket"
  | "cage"
  | "bag"
  | "glass"
  // carried
  | "box"
  | "basket"
  | "satchel"
  | "parcel"
  | "tray"
  | "sack"
  | "bolt"
  | "plank"
  | "pot"
  | "ladder"
  | "crate"
  | "barrow"
  | "rug"
  | "bench"
  | "blanket";
/** Names the other lanes asked for, and the prop each is drawn as. */
export const PROP_LIKE: Record<string, Prop> = {
  rag: "cloth",
  lamp_pole: "pole",
  watering_can: "can",
  pruners: "shears",
  dew_flask: "jar",
  oil_can: "oilcan",
  umbrella: "brolly",
  glass_pane: "glass",
};
/** How a load is carried while walking or flying. */
export type Hold =
  | "arms"
  | "shoulder"
  | "one"
  | "head"
  | "push"
  | "up"
  /** one end of something long, the other end held by somebody else */
  | "end"
  | "hand"
  | null;

/** What is done standing. */
export type Stands =
  | "stand"
  | "idle"
  | "wait"
  | "talk"
  | "laugh"
  | "wave"
  | "point"
  | "drink"
  | "give"
  | "serve"
  | "take"
  | "heave"
  | "pack"
  | "stack"
  | "hammer"
  | "stir"
  | "knead"
  | "pour"
  | "crank"
  | "wind"
  | "stoke"
  | "polish"
  | "write"
  | "wash"
  | "peer"
  | "pluck"
  | "prune"
  | "admire"
  | "shovel"
  | "dig"
  | "sweep"
  | "hawk"
  | "argue"
  | "read"
  | "play"
  | "play_lute"
  | "play_fiddle"
  | "play_flute"
  | "play_harp"
  | "tune"
  | "sing"
  | "clap"
  | "dance"
  | "light"
  | "water"
  | "bow"
  | "teach"
  | "listen"
  | "weigh"
  | "pull"
  | "knock"
  | "catch"
  | "hand_up"
  | "look_up"
  | "kneel";
/** What is done sitting. `perch`: on an edge with the legs hanging, a fairy's way, any height. */
export type Sits =
  | "sit"
  | "lounge"
  | "eat"
  | "cup"
  | "study"
  | "sew"
  | "tinker"
  | "doze"
  | "chuckle"
  | "strum"
  | "play_keys"
  | "perch"
  | "soak";
export type Lies = "sleep";
/** In the air: only fairies. */
export type Flies = "hover" | "fly";
export type Act = Stands | Sits | Lies | Flies;
export const SITS: readonly Sits[] = [
  "sit",
  "lounge",
  "play_keys",
  "soak",
  "eat",
  "cup",
  "study",
  "sew",
  "tinker",
  "doze",
  "chuckle",
  "strum",
  "perch",
];

/**
 * Who somebody is, as much as the body needs: what the books know. `people` comes from the rules (names.ts or
 * the page server); `peopleOf` in look.ts gives the same answer from the id when nothing else is known.
 */
export interface Who {
  id: string;
  people?: People;
  /** 0 a child, 0.2 young, 0.5 grown, 0.8 and more old */
  age?: number;
  woman?: boolean;
  /** what they do for a living, as the books say: "baker", "glazier", "lamplighter" ... */
  trade?: string;
  /** 0 a hand, 1 a great house */
  standing?: number;
  keeper?: boolean;
  agent?: boolean;
  /** what the rules say (skerry_folk.py): these win over what the id would give */
  life?: "child" | "young" | "grown" | "old";
  build?: "slight" | "slender" | "lean" | "sturdy" | "broad" | "stout";
  sex?: "f" | "m";
}
