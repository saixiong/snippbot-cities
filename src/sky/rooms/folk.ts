/**
 * The three peoples indoors: which people somebody is, and who flies. The rules say it (`people[].folk`); where
 * they don't, `peopleOf` of the bodies decides from the id, as it does in the street.
 */
import { peopleOf } from "../folk/look";
import type { SkyTied } from "../types";
import type { Folk } from "./uses";

export type { Folk };
/** What the rules say of somebody besides the tie, when they say it. */
export type Tied = SkyTied & {
  folk?: Folk;
  /** the floor the rules put them on, from 0 */
  floor?: number;
  asleep?: boolean;
  kin?: boolean;
  life?: "child" | "young" | "grown" | "old";
  build?: "slight" | "slender" | "lean" | "sturdy" | "broad" | "stout";
  sex?: "f" | "m";
  trade?: string;
  doing?: string;
};
/** Whoever has wings goes up to a shelf, and doesn't climb into a chair. */
export const FLIES: Record<Folk, boolean> = { human: false, elf: false, fairy: true };

/** Their people: the rules', or else the bodies' own guess from the id, so that one name is one people everywhere. */
export const folkOf = (p: Pick<Tied, "id" | "folk">): Folk => p.folk ?? peopleOf(p.id);
/** The people of a house: of whoever keeps it or lives there first. */
export const houseFolk = (people: readonly Tied[], id: string): Folk => {
  const own = people.find(
    (p) => !p.home && (p.tie === "keeps" || p.tie === "lives" || p.tie === "owns") && !p.kin,
  );
  return own ? folkOf(own) : folkOf({ id: `house ${id}` });
};
