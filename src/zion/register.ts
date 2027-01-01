/**
 * Zionnel's houses, one line each: what the panel lists and finds before the canyon is drawn, and without it. Made from
 * the drawing's own register by tests/zion-register.test.ts, which also holds the two together.
 */
import baked from "./register.json";

export type Build = "carved" | "leaner" | "hung" | "bell" | "kettle" | "rookery" | "nod" | "tent" | "bone" | "skull";
export interface Home {
  id: string;
  name: string;
  build: Build;
  /** of who lives there: carver, rigger, wingfolk, kettler, fogfolk */
  calling: string;
  /** what they sell, if anything */
  trade: string;
  floors: number;
  /** which of them is at the street, counted from the lowest */
  ground: number;
  /** how many live there; none in a place that is nobody's home */
  people: number;
  rock: string;
}
export const HOMES: readonly Home[] = baked.homes.map((line) => {
  const [id, name, build, calling, trade, floors, ground, people, rock] = line.split("|");
  return {
    ...{ id, name, build: baked.builds[+build] as Build, calling: baked.callings[+calling] },
    ...{ trade: baked.trades[+trade], floors: +floors, ground: +ground, people: +people, rock },
  };
});
export const HOME: Readonly<Record<string, Home | undefined>> = Object.fromEntries(HOMES.map((h) => [h.id, h]));
export const PEOPLE = HOMES.reduce((n, h) => n + h.people, 0);
/** the rocks with a name of their own, by number */
export const ROCK: Readonly<Record<string, string | undefined>> = baked.rocks;
/** The building of a stop, a great skin or a place of the rules; a house is its own. */
export const houseOf = (id: string): string =>
  id === "hesitation" ? baked.hesitation : id === "skull" ? "place:skull" : HOME[id] ? id : HOME[`stop:${id}`] ? `stop:${id}` : `tent:${id}`;
/** ... and back: the rules' word for a building that is a stop, a great skin or the Skull. */
export const ruleOf = (id: string): string => (id === "place:skull" ? "skull" : id.replace(/^(stop|tent):/, ""));
/** "Ground floor", "2nd floor", and under the street "Cellar", or "2 below" where there are more. */
export const floorName = (i: number, ground: number): string => {
  if (i === ground) return "Ground floor";
  if (i < ground) return ground === 1 ? "Cellar" : `${ground - i} below`;
  const n = i - ground + 1;
  return `${n}${n > 10 && n < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")} floor`;
};
const is = (h: Home, ...builds: Build[]) => h.id.startsWith("home:") && builds.includes(h.build);
/** The kinds of houses, for the lists. */
export const KINDS: { id: string; name: string; kind: string; what: string; of(h: Home): boolean }[] = [
  { id: "carved", name: "Carved fronts", kind: "carved front", what: "Homes cut deep into the red rock.", of: (h) => is(h, "carved", "leaner") },
  { id: "hung", name: "Hanging cabins", kind: "hanging cabin", what: "They hang on cables under the bridges.", of: (h) => is(h, "hung") },
  { id: "bell", name: "Bell houses", kind: "bell house", what: "Down where the fog comes up: a door that shuts tight, and a horn.", of: (h) => is(h, "bell") },
  { id: "kettle", name: "Round kitchens", kind: "round kitchen", what: "Fat round houses, stained by coloured steam.", of: (h) => is(h, "kettle") },
  { id: "rookery", name: "Rookeries", kind: "rookery", what: "High on the rocks, with perches for their birds.", of: (h) => is(h, "rookery") },
  { id: "nod", name: "Homes in the Nods", kind: "home in a Nod", what: "A Nod is a rock on a foot too thin for it. Ballast on rails keeps it standing.", of: (h) => is(h, "nod") },
  { id: "tent", name: "Peaked tents", kind: "peaked tent", what: "Canvas on the ledges, with flags.", of: (h) => is(h, "tent") },
  { id: "bone", name: "Houses in the bones", kind: "house in a bone", what: "Made inside the great bones that lie in the canyon.", of: (h) => h.id.startsWith("bone:") },
  { id: "stall", name: "Market stalls", kind: "stall", what: "They stand on the great skins, under the tents.", of: (h) => h.id.startsWith("stall:") },
];
