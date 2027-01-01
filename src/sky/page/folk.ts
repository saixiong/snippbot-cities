/**
 * Who somebody of High Skerry is, as the city's rules say (`server/cities/skerry_folk.py`), and the day of its
 * streets (`skerry_hours.py`, `GET /api/skerry/day`). The page never works out a person's people, age or
 * trade itself: these come from the rules, and the words here only put them into a label or a line.
 */
import type { SkyInside, SkyTied } from "../types";

export type Folk = "elf" | "human" | "fairy";
export const FOLKS: readonly Folk[] = ["elf", "human", "fairy"];
/** One and many, as the rules write them (`skerry_folk.json`, `words`). */
export const FOLK_WORDS: Record<Folk, [string, string]> = {
  elf: ["High Elf", "High Elves"],
  human: ["Human", "Humans"],
  fairy: ["Fairy", "Fairies"],
};
export type Life = "child" | "young" | "grown" | "old";
export type Build = "slight" | "slender" | "lean" | "sturdy" | "broad" | "stout";

/** What the rules tell about somebody besides their tie to a building. All of it may be missing in an older city. */
export interface SkyFolk {
  folk?: Folk;
  /** years */
  age?: number;
  life?: Life;
  build?: Build;
  sex?: "f" | "m";
  /** a plain word: "baker", "post fairy", "head of a great house" */
  trade?: string;
  /** the same as a sentence: "Keeps The Left Glove, a glove shop" */
  work?: string;
  /** their standing in words: "master", "apprentice", "noble" */
  rank?: string;
  /** from a hand (0) to a great house (1) */
  standing?: number;
  /** what they do now, and why, in words written by the rules */
  doing?: string;
  why?: string;
  asleep?: boolean;
  /** the floor they belong on, from 0: every kin has one */
  floor?: number;
  /** outside the city's books: two on every floor */
  kin?: boolean;
}
export type SkyFolkTied = SkyTied & SkyFolk;
/** A building from the inside, with how many have a tie to it in all (`people` is cut at 160), at an hour. */
export type SkyFolkInside = Omit<SkyInside, "people"> & {
  people: SkyFolkTied[];
  ties?: number;
  hour?: number;
};
/** How many have a tie to a building in all. */
export const tiesOf = (x: SkyInside): number =>
  (x as SkyFolkInside).ties ?? x.people.length;

/** The kind of an errand in words that are true both ways: {a} where it begins, {b} where it goes. */
export interface SkyKind {
  go: string;
  back: string;
  /** what is carried there, and back */
  out: string;
  home: string;
  /** there and back in the same hour; otherwise they stay where they went */
  both: boolean;
  /** the nearest code the table of errands knows (`folk/errands-kinds.ts`), for how it is seen */
  like: string;
  /** what is seen carried there and back, in that table's words (`PROPS`) */
  props: [string | null, string | null];
}
/** An hour of the streets: everybody who walks from one door to another. */
export interface SkyStreet {
  hour: number;
  day: number;
  columns: ["key", "from", "to", "kind", "folk"];
  out: [string, string, string, string, Folk][];
  kinds: Record<string, SkyKind>;
  who_columns: ["name", "sex", "life", "build", "trade", "standing"];
  who: Record<string, [string, "f" | "m" | "", Life, Build, string, number]>;
  count: { people: number; out: number; asleep: number; in: number; walking: Record<Folk, number> };
}

const first = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "High Elf, glassblower, 259 years": who somebody is, in one breath. */
export function whoLine(p: SkyFolk): string {
  const parts = [
    p.folk ? FOLK_WORDS[p.folk][0] : "",
    p.trade ?? "",
    p.age ? `${p.age} years` : "",
  ].filter(Boolean);
  return parts.join(", ");
}

/** "Has lunch. It is time for lunch.": what somebody does now and why. */
export function nowLine(p: SkyFolk): string {
  return [p.doing, p.why].filter(Boolean).join(" ");
}

/** The label over somebody in the drawing: the name, the people and trade, and whether they are out. With
 * `short`, only the name and the people, for a full house. */
export function labelOf(p: { name: string; here?: boolean } & SkyFolk, short = false): string {
  const folk = p.folk ? FOLK_WORDS[p.folk][0] : "";
  if (short) return folk ? `${p.name}, ${folk}` : p.name;
  const who = [p.name, folk, p.trade].filter(Boolean).join(", ");
  if (p.here === false) return `${who}, out now`;
  return p.asleep ? `${who}, asleep` : who;
}

/** One sentence for somebody walking in the street: who, from where, to where, why. */
export function errandLine(
  street: SkyStreet,
  row: SkyStreet["out"][number],
  names: (id: string) => string,
  back = false,
): string {
  const [key, from, to, kind] = row;
  const k = street.kinds[kind];
  const who = street.who[key];
  const said = (back && k?.both ? k.back : k?.go) ?? `Goes from {a} to {b}`;
  const words = said.replace("{a}", names(from)).replace("{b}", names(to));
  const carried = back ? k?.home : k?.out;
  const name = who ? `${who[0]}, ${who[4]}` : key;
  return `${name}: ${first(words)}${carried ? `, with ${carried}` : ""}.`;
}

/** How many of each people, in words: "12 High Elves, 3 Humans". */
export function countLine(folk: SkyFolk[]): string {
  return FOLKS.map((f) => [f, folk.filter((p) => p.folk === f).length] as const)
    .filter(([, n]) => n)
    .map(([f, n]) => `${n} ${FOLK_WORDS[f][n === 1 ? 0 : 1]}`)
    .join(", ");
}
