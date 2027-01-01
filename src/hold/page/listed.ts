/**
 * Who the panel lists for an open building: exactly those the drawing shows, each with what they do in the picture, and
 * then the household who are out, who are not drawn (review 13: whoever is drawn is in the list, whoever is out is not
 * drawn). The household at home by the rules take the drawn bodies of their own people first, with their own names;
 * everybody else drawn is named by what brings them there (a neighbour, a customer, a hand). Plain numbers: tested alone.
 */
import type { HoldTied } from "./types";

export interface Drawn {
  /** the drawing's own id of the body */
  id: string;
  folk: string;
  does: string;
  floor: number;
  /** works there (the house's helpers) or comes in */
  staff?: boolean;
}
export interface Listed {
  /** the rules' id, for one of the household */
  id?: string;
  name: string;
  folk: string;
  what: string;
  /** drawn on the floors shown */
  here: boolean;
  /** out of the house by the rules */
  out: boolean;
  floor?: number;
}
/**
 * Who somebody is, from what they do and whether they work there: one row for each kind of act, over every building
 * (lead's list: act and role from one row). The first row whose act matches gives the role; `staff` and `guest` are
 * the words for one who works there and one who came in. "*" is the kind's own word (`OWN`).
 */
export const ROWS: readonly [RegExp, string, string][] = [
  [/door|guard|halberd|stair|on watch|keeps watch/i, "a guard", "a guard"],
  [/looks out|telescope|glass/i, "a lookout", "a visitor at the glass"],
  [/harp|drum|plays the|music/i, "a musician", "a musician"],
  [/towel|pours|oil|lamps|wet floor|water hot/i, "an attendant", "a bather"],
  [/lemon|vines|greens|weeds|waters/i, "a gardener", "a gardener"],
  [/cook|stirs the pot|stew|kettle|bread|oven|porridge/i, "the cook", "*"],
  [/ale|bar|serves|tray|lays the table|dishes/i, "a server", "*"],
  [/buying|looks at the goods|sets out/i, "a shop hand", "a customer"],
  [/desk|writ|books|counting|letters|ledger|map|clock/i, "a clerk", "a visitor with business"],
  [/bench|anvil|loom|forge|hammer|grind|lever|crank|works|at work|tends|quench|scrapes|spins|weaves/i, "a hand", "an apprentice"],
  [/crate|sacks|barrel|stock|unpacks|scoop/i, "a porter", "*"],
  [/shelves|chest|clothes|bed|bunk|pallet|crystal/i, "*", "*"],
  [/plays on the floor|toy/i, "a child of the house", "a child"],
  [/asleep|nods off/i, "*", "a lodger"],
  [/eating|drinking|sitting|talks|talking|waits|petition|heard/i, "*", "*"],
];
/** The kind's own word for one who works there and one who came in, where the act doesn't say. */
const OWN: Record<string, [string, string]> = {
  home: ["the maid", "a neighbour"],
  trade: ["a hand", "a customer"],
  place: ["a keeper", "a visitor"],
  court: ["a page", "a courtier"],
};
/** The role of somebody drawn who isn't of the household, from their act. */
export function roleOf(does: string, staff: boolean, kind: string): string {
  const row = ROWS.find(([re]) => re.test(does));
  const word = row ? row[staff ? 1 : 2] : "*";
  return word === "*" ? OWN[kind]?.[staff ? 0 : 1] ?? (staff ? "a helper" : "a visitor") : word;
}
/** The same first names and families as the rules (`northhold_folk.py`), so a helper has a name like the household. */
const FIRST: Record<string, readonly string[]> = {
  human: ["Aske", "Bera", "Corwen", "Dagny", "Edric", "Freya", "Gunnar", "Hild", "Ivo", "Jorun", "Kell", "Liv", "Magnus", "Nessa", "Osric", "Runa", "Sten", "Thora", "Ulf", "Wenna"],
  dwarf: ["Bofrin", "Dagna", "Durr", "Fenna", "Gorm", "Hulda", "Ironna", "Kazdun", "Marga", "Nurd", "Orvi", "Rundis", "Skar", "Tova", "Brom", "Helda", "Grun", "Vigga", "Thrain", "Ostra"],
  gnome: ["Bix", "Dimble", "Fenwick", "Gilly", "Hob", "Jinx", "Kipper", "Lumi", "Mossy", "Nim", "Pip", "Quill", "Rook", "Sprocket", "Tansy", "Wick", "Zib", "Fidget", "Nettle", "Bramble"],
  elf: ["Aelith", "Brisa", "Caelum", "Daerin", "Eluvie", "Faelan", "Gwyneth", "Hesper", "Isolde", "Lirien", "Maelis", "Nyra", "Orinel", "Saelis", "Thalen", "Ysolde", "Veyra", "Rilith", "Sorin", "Iriel"],
};
const FAMILY: Record<string, readonly string[]> = {
  human: ["Ashford", "Blackmere", "Coldbrook", "Dunmore", "Felling", "Greyhame", "Holloway", "Kettle", "Larkin", "Marrow", "Northey", "Pike", "Ridley", "Stannard", "Thorne", "Wade"],
  dwarf: ["Anvilbrow", "Boulderhand", "Copperkettle", "Deepdelver", "Flintbeard", "Granitefist", "Hammerfall", "Ironsides", "Oakenshield", "Rockjaw", "Stonebelly", "Tinderhorn", "Underhill", "Coalbeard"],
  gnome: ["Brassbottom", "Cogsworth", "Fiddlestick", "Gearwhistle", "Hobnob", "Nimblefoot", "Pebblepocket", "Quickspring", "Sparkwheel", "Tumbleknot", "Wobblecog", "Fizzlegear"],
  elf: ["Frostwhisper", "Glimmerfall", "Icemantle", "Moonrime", "Silverfrond", "Snowveil", "Starglade", "Winterbloom", "Palethorn", "Rimeshade", "Clearbrook", "Hoarsong"],
};
const hash = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
/** A name for somebody drawn who isn't of the household, from the body's own id: the same every time. */
export function helperName(id: string, folk: string): string {
  const f = FIRST[folk] ?? FIRST.human;
  const g = FAMILY[folk] ?? FAMILY.human;
  const h = hash(id);
  return `${f[h % f.length]} ${g[(h >>> 8) % g.length]}`;
}
/**
 * `drawn`: everybody the drawing shows on the floors open; `household`: the rules' people of the building; `kind`:
 * home, trade or place.
 */
export function listed(drawn: readonly Drawn[], household: readonly HoldTied[], kind: "home" | "trade" | "place" | "court"): Listed[] {
  const home = household.filter((p) => p.here);
  const used = new Set<number>();
  const out: Listed[] = [];
  for (const d of drawn) {
    const i = home.findIndex((p, k) => !used.has(k) && p.folk === d.folk);
    if (i >= 0) {
      used.add(i);
      out.push({ id: home[i].id, name: home[i].name, folk: d.folk, what: d.does, here: true, out: false, floor: d.floor });
    } else {
      out.push({ name: `${helperName(d.id, d.folk)}, ${roleOf(d.does, d.staff ?? true, kind)}`, folk: d.folk, what: d.does, here: true, out: false, floor: d.floor });
    }
  }
  // At home by the rules but not on the floors shown: elsewhere in the house.
  home.forEach((p, k) => {
    if (!used.has(k)) out.push({ id: p.id, name: p.name, folk: p.folk, what: "is elsewhere in the house", here: false, out: false });
  });
  for (const p of household) if (!p.here) out.push({ id: p.id, name: p.name, folk: p.folk, what: p.what, here: false, out: true });
  return out;
}
/** What is wrong with a list against the drawing: somebody drawn and not listed, somebody listed as out and drawn. */
export function listFaults(list: readonly Listed[], drawn: readonly Drawn[], household: readonly HoldTied[]): string[] {
  const faults: string[] = [];
  const shown = list.filter((l) => l.here).length;
  if (shown !== drawn.length) faults.push(`${drawn.length} drawn, ${shown} listed as here`);
  const away = new Set(household.filter((p) => !p.here).map((p) => p.id));
  for (const l of list) if (l.here && l.id && away.has(l.id)) faults.push(`${l.name} is out by the rules but drawn`);
  return faults;
}
/** The list for one floor open: those drawn on it, then those of the house on other floors (by floor), then those out. */
export function onFloor(list: readonly Listed[], floor: number | "all"): Listed[] {
  if (floor === "all") return [...list];
  const other = list.filter((l) => l.here && l.floor !== floor && l.id).map((l) => ({ ...l, here: false, what: `is on floor ${(l.floor ?? 0) + 1}` }));
  return [...list.filter((l) => l.here && l.floor === floor), ...other, ...list.filter((l) => !l.here)];
}
