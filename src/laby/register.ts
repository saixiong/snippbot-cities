/**
 * Every building of Labyrinth, for the panel and its search: what it is called, what it is for and where it stands. The two
 * lists are the ones the rules read (core's labyrinth_homes.json and labyrinth_spots.json, the same bytes), written from the
 * drawing by dev/labyrinth-register.mjs. Data only: nothing here waits for the drawing.
 */
import { plain } from "../city/words";
import homes from "../data/labyrinth_homes.json";
import places from "../data/labyrinth_spots.json";

export type Kindred = "bole" | "cap" | "reed" | "skein";
export type Sort = "loop" | "station" | "cap" | "place" | "venue";
export interface Building {
  id: string;
  name: string;
  /** "Bole home", "great cap" */
  kind: string;
  /** what it was grown as: "a hollow in a trunk" */
  form: string;
  /** the part of the city it is in */
  part: string;
  at: [number, number, number];
  /** what its floors are for, the lowest first; none: it can only be looked at */
  floors: string[];
  about: string;
  /** a home, and whose */
  kindred?: Kindred;
}
/** The nine parts of the city, from below: how each smells, and the note that its wind-pods hum (as in plan.ts). */
export const PARTS = [
  { id: "underglow", name: "The Underglow", smells: "deep water and lilies", note: 146.83 },
  { id: "firstwater", name: "Firstwater", smells: "wet stone and mint", note: 293.66 },
  { id: "song", name: "Song", smells: "warm resin", note: 329.63 },
  { id: "elsewhere", name: "Elsewhere", smells: "far-off smoke and orange peel", note: 392 },
  { id: "tumble", name: "Tumble", smells: "crushed grass", note: 440 },
  { id: "barter", name: "Barter", smells: "clove and beeswax", note: 493.88 },
  { id: "supper", name: "Supper", smells: "broth and burnt lime", note: 246.94 },
  { id: "hands", name: "Hands", smells: "dye pots and cut cane", note: 220 },
  { id: "crown", name: "The Crown", smells: "sun on nectar", note: 587.33 },
];
export const PEOPLES: Record<Kindred, string> = { bole: "Bole", cap: "Cap", reed: "Reed", skein: "Skein" };
export const SORTS: Record<Sort, string> = {
  loop: "source of the light",
  station: "station of the light",
  cap: "great cap",
  place: "rare place",
  venue: "place on a bough",
};
const FORMS: Record<string, string> = {
  shelf: "A mushroom on a trunk",
  parasol: "A mushroom on its own stalk",
  hollow: "A hollow in a trunk",
  burl: "A burl on a trunk",
  nest: "A hanging nest",
  tent: "A hanging tent",
  pod: "A seed pod on the water",
  raft: "A raft on the water",
};
const USES: Record<string, string> = {
  sleep: "bedrooms",
  store: "store room",
  work: "workshop",
  nursery: "children's room",
  loft: "sleeping loft",
  deck: "open deck",
  table: "dining room",
  show: "show room",
  machine: "machines",
  seeds: "seed store",
  still: "quiet room",
  heal: "healing rooms",
  council: "council room",
  bath: "baths",
};
/** What a floor is for, in a word a visitor knows. */
export const useOf = (use: string) => USES[use] ?? use;
const nth = (n: number) => `${n}${n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;
export const floorName = (i: number) => (i ? `${nth(i + 1)} floor` : "Ground floor");

type Row = (string | number | string[])[];
const at = (r: Row): [number, number, number] => [r[5] as number, r[6] as number, r[7] as number];
export const BUILDINGS: Building[] = [
  ...(places as Row[]).map((r) => ({
    id: r[0] as string,
    name: r[1] as string,
    kind: SORTS[r[2] as Sort],
    form: "",
    part: r[4] as string,
    at: at(r),
    floors: r[8] as string[],
    about: r[9] as string,
  })),
  ...(homes as Row[]).map((r) => ({
    id: r[0] as string,
    name: r[1] as string,
    kind: `${PEOPLES[r[2] as Kindred]} home`,
    form: FORMS[r[3] as string],
    part: r[4] as string,
    at: at(r),
    floors: r[8] as string[],
    about: r[9] as string,
    kindred: r[2] as Kindred,
  })),
];
export const BUILDING: Record<string, Building | undefined> = Object.fromEntries(BUILDINGS.map((b) => [b.id, b]));

const words = new Map<Building, [name: string, all: string]>();
/** Those whose name, kind, form, floors or part have every word; a name that begins with them first, then any name. */
export function find(want: string): Building[] {
  const w = plain(want);
  if (!w) return [];
  const out: [number, Building][] = [];
  for (const b of BUILDINGS) {
    let x = words.get(b);
    if (!x) {
      const part = PARTS.find((p) => p.id === b.part)!.name;
      const name = plain(b.name);
      words.set(b, (x = [name, plain([b.name, b.kind, b.form, part, ...b.floors.map(useOf)].join(" "))]));
    }
    const every = (text: string) => w.split(" ").every((one) => text.includes(one));
    if (every(x[1])) out.push([x[0].startsWith(w) || x[0].startsWith(`the ${w}`) ? 0 : every(x[0]) ? 1 : 2, b]);
  }
  return out.sort((a, b) => a[0] - b[0]).map(([, b]) => b);
}
/** The nearest others, as one would go there. */
export const nextTo = (b: Building, many = 5) =>
  BUILDINGS.filter((x) => x !== b)
    .map((x) => [Math.hypot(...x.at.map((v, i) => v - b.at[i])), x] as const)
    .sort((x, y) => x[0] - y[0])
    .slice(0, many)
    .map(([, x]) => x);
