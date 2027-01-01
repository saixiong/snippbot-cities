/**
 * What every building is for and what each of its floors is used as: by its terrace (wealth), its people and how it was
 * built. Pure: the same building gives the same answer. Names and lines are in `names.ts`; this only says the use.
 */
import { dice } from "../base";
import type { Folk } from "../land";
import type { Building } from "../register";

/** What the rules take a building for. Each has a room it is known for (`main`). */
export type Role =
  // Northfoot: peasants, merchants and labourers
  | "home" | "bunkhouse" | "tavern" | "inn" | "smithy" | "baker" | "cookshop" | "cobbler" | "weaver" | "tanner"
  | "cooper" | "chandler" | "butcher" | "harness" | "junk" | "herbs" | "miners" | "laundry"
  // Northleg: guards, wealthier artisans, merchant houses, better shops and shows
  | "guard" | "merchant" | "jeweller" | "glass" | "tailor" | "books" | "apothecary" | "clocks" | "armourer"
  | "chophouse" | "alehouse" | "music" | "furrier" | "maps" | "dyer" | "artisan"
  // Northbod: nobles, the powerful, the finest
  | "manor" | "bank" | "restaurant" | "grandinn" | "gems" | "perfume" | "gallery" | "salon" | "scholar" | "bathhouse"
  | "atelier" | "counsel" | "lenses"
  // the tall ones
  | "belltower" | "hallchimney" | "clocktower" | "icespire"
  // rooms of the named places
  | "throne" | "ballroom" | "arena" | "magic" | "garden" | "market"
  | "place";

/** What a floor is used as. `main` is the room the building is known for. */
export type FloorKind =
  | "main" | "shopfloor" | "kitchen" | "beds" | "bunks" | "loft" | "parlour" | "store" | "work" | "study" | "guests"
  | "nursery" | "hall" | "library" | "dining" | "dressing" | "watch" | "bath" | "cellar" | "lift";

export const FLOOR_NAMES: Record<FloorKind, string> = {
  main: "",
  shopfloor: "Shop",
  kitchen: "Kitchen and hearth",
  beds: "Bedrooms",
  bunks: "Bunk room",
  loft: "Loft",
  parlour: "Parlour",
  store: "Storeroom",
  work: "Workroom",
  study: "Study",
  guests: "Guest rooms",
  nursery: "Children's room",
  hall: "Hall",
  library: "Library",
  dining: "Dining room",
  dressing: "Dressing room",
  watch: "Lookout",
  bath: "Bath",
  cellar: "Cellar",
  lift: "Lift landing",
};
/** Where one sleeps, and where one works: for who goes where at which hour. */
export const SLEPT = new Set<FloorKind>(["beds", "bunks", "guests", "nursery", "loft"]);
export const WORKED = new Set<FloorKind>(["main", "shopfloor", "work", "store", "study", "watch", "kitchen", "cellar", "lift"]);

/** The rooms each terrace has, by how it is built: a shop front says trade, a plain front a home or a hall. */
const TRADES: Record<0 | 1 | 2, Record<Folk, readonly Role[]>> = {
  0: {
    human: ["tavern", "inn", "baker", "cookshop", "cobbler", "weaver", "chandler", "butcher", "harness", "junk", "laundry", "tavern"],
    dwarf: ["smithy", "cooper", "tanner", "smithy", "miners", "cookshop", "harness", "tavern"],
    gnome: ["junk", "chandler", "herbs", "cobbler", "cookshop", "harness", "baker"],
    elf: ["herbs", "weaver", "laundry", "baker", "chandler", "inn"],
  },
  1: {
    human: ["chophouse", "alehouse", "tailor", "furrier", "maps", "dyer", "merchant", "music", "books"],
    dwarf: ["armourer", "jeweller", "alehouse", "artisan", "merchant", "chophouse"],
    gnome: ["clocks", "apothecary", "books", "music", "artisan", "maps"],
    elf: ["glass", "jeweller", "apothecary", "tailor", "dyer", "music"],
  },
  2: {
    human: ["restaurant", "grandinn", "bank", "salon", "counsel", "gallery"],
    dwarf: ["gems", "bank", "restaurant", "atelier", "counsel"],
    gnome: ["restaurant", "lenses", "grandinn", "atelier", "salon"],
    elf: ["perfume", "gallery", "bathhouse", "scholar", "gems", "restaurant"],
  },
};
/** Behind a plain front most live; some are halls of another kind. */
const HALLS: Record<0 | 1 | 2, readonly [Role, number][]> = {
  0: [["bunkhouse", 0.12], ["tavern", 0.05], ["inn", 0.04], ["miners", 0.03]],
  1: [["guard", 0.16], ["merchant", 0.08], ["alehouse", 0.04]],
  2: [["manor", 0.4], ["grandinn", 0.05], ["bathhouse", 0.05], ["scholar", 0.04], ["bank", 0.03]],
};
const hash = (s: string) => {
  let h = 7;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 99991;
  return h;
};
export const seedOf = hash;

/** What the rules take this building for. */
export function roleOf(b: Building): Role {
  if (b.kind === "place") return "place";
  const q = (n: number) => dice(hash(b.id) * 1.31 + n);
  if (b.kind === "landmark")
    return ({ human: "belltower", dwarf: "hallchimney", gnome: "clocktower", elf: "icespire" } as const)[b.folk];
  const tier = Math.min(2, b.tier) as 0 | 1 | 2;
  if (b.house?.shop) {
    const list = TRADES[tier][b.folk];
    return list[Math.floor(q(1) * list.length) % list.length];
  }
  let left = q(2);
  for (const [role, share] of HALLS[tier]) if ((left -= share) < 0) return role;
  return tier === 1 ? (q(3) < 0.3 ? "artisan" : "home") : "home";
}

/** The room each role is known for, as it is called on its floor. */
export const MAIN_NAMES: Record<Role, string> = {
  home: "Hearth room", bunkhouse: "Bunk hall", tavern: "Taproom", inn: "Common room", smithy: "Forge", baker: "Bakehouse",
  cookshop: "Cookshop", cobbler: "Cobbler's bench", weaver: "Loom room", tanner: "Tanning room", cooper: "Cooperage",
  chandler: "Chandlery", butcher: "Butcher's block", harness: "Harness room", junk: "Junk shop", herbs: "Herb shop",
  miners: "Miners' hall", laundry: "Wash house",
  guard: "Guardroom", merchant: "Counting room", jeweller: "Jeweller's shop", glass: "Glass shop", tailor: "Tailor's shop",
  books: "Bookshop", apothecary: "Apothecary", clocks: "Clock shop", armourer: "Armoury", chophouse: "Dining room",
  alehouse: "Ale hall", music: "Music room", furrier: "Fur shop", maps: "Map room", dyer: "Dye works", artisan: "Workshop",
  manor: "Great hall", bank: "Banking hall", restaurant: "Dining hall on platforms", grandinn: "Lobby with the lift",
  gems: "Gem cutter's room", perfume: "Perfumery", gallery: "Gallery", salon: "Card salon", scholar: "Reading room",
  bathhouse: "Baths", atelier: "Atelier", counsel: "Hearing room", lenses: "Lens grinder's room",
  belltower: "Bell ringer's room", hallchimney: "Fire keeper's room", clocktower: "Clock room", icespire: "Crystal room",
  throne: "Throne hall", ballroom: "Ballroom", arena: "Fighters' hall", magic: "Lens room", garden: "Glass garden", market: "Market hall",
  place: "",
};

/** What its floors are, from the lowest up, for a building that isn't a place. `many` is how many it has. */
export function floorsOf(b: Building, role: Role): FloorKind[] {
  const many = Math.max(1, b.floors);
  const q = (n: number) => dice(hash(b.id) * 2.17 + n);
  const shop = !!b.house?.shop;
  // Who keeps a shop lives over it; the first floor is the trade.
  const fill = (start: FloorKind[], upper: FloorKind[], top?: FloorKind): FloorKind[] => {
    const out = start.slice(0, many);
    let i = 0;
    while (out.length < many) out.push(upper[i++ % upper.length]);
    if (top && many > start.length + 1) out[many - 1] = top;
    return out;
  };
  // A tall one: the hall below, the lookout (bell, clock face, crystal) on top, and between them each floor its own use,
  // in an order of its own kind (review 13: not the same spear racks and spyglass on every floor of every tower).
  const tower = (top: FloorKind, middle: readonly FloorKind[]): FloorKind[] => {
    const out: FloorKind[] = ["main"];
    for (let i = 1; i < many; i++) out.push(middle[(i - 1) % middle.length]);
    if (many > 1) out[many - 1] = top;
    return out.slice(0, many);
  };
  switch (role) {
    case "home":
      return fill(["kitchen", "beds"], q(1) > 0.5 ? ["beds", "nursery", "loft"] : ["parlour", "beds", "loft"], "loft");
    case "artisan":
      return fill(["work", "kitchen", "beds"], ["beds", "store"], "loft");
    case "bunkhouse":
      return fill(["main", "kitchen"], ["bunks"], "loft");
    case "tavern":
    case "alehouse":
      return fill(["main", "kitchen", "guests"], ["guests", "beds"], "loft");
    case "inn":
      return fill(["main", "guests", "guests"], ["guests", "beds"], "loft");
    case "grandinn":
      return fill(["main", "dining", "guests"], ["guests", "guests", "lift"], "guests");
    case "guard":
      return fill(["main", "bunks", "store"], ["bunks", "watch"], "watch");
    case "merchant":
      return fill(["main", "store", "parlour", "beds"], ["study", "beds"], "loft");
    case "manor":
      return fill(["hall", "dining", "parlour", "beds"], ["library", "dressing", "nursery", "beds"], "watch").map((k, i) => (i === 0 ? "main" : k));
    case "restaurant":
    case "chophouse":
      return fill(["main", "kitchen", "dining"], ["dining", "beds"], "store");
    case "bathhouse":
      return fill(["main", "bath", "beds"], ["beds", "store"]);
    case "miners":
      return fill(["main", "bunks", "kitchen"], ["bunks"], "store");
    case "scholar":
      return fill(["main", "library", "study"], ["library", "beds"], "watch");
    case "bank":
    case "counsel":
      return fill(["main", "study", "store"], ["parlour", "beds"]);
    case "salon":
    case "gallery":
    case "music":
      return fill(["main", "parlour"], ["beds", "dressing", "store"]);
    case "belltower":
      return tower("watch", ["kitchen", "bunks", "store", "library", "work", "study", "dining", "beds", "parlour"]);
    case "clocktower":
      return tower("watch", ["kitchen", "work", "bunks", "library", "store", "study", "beds", "dining", "parlour"]);
    case "icespire":
      return tower("watch", ["kitchen", "study", "library", "bunks", "work", "store", "beds", "parlour", "dining"]);
    case "hallchimney":
      return tower("watch", ["kitchen", "store", "work", "bunks", "study", "library", "beds", "dining", "parlour"]);
    case "place":
      return ["main"];
    default:
      // A trade: the shop below, the work behind or above it, and the family over that.
      if (shop) return fill(["main", "work", "kitchen", "beds"], ["beds", "store", "nursery"], "loft");
      return fill(["main", "kitchen", "beds"], ["work", "beds"], "loft");
  }
}
/** The rules' coarser word for a role (lane rules: `server/cities/northhold*.py`). */
export type RulesRole = "home" | "tavern" | "inn" | "bakery" | "stall" | "smithy" | "forge" | "cutter" | "weaver" | "merchant" | "eatery" | "atelier" | "hall";
const RULES: Record<RulesRole, readonly Role[]> = {
  home: ["home", "bunkhouse", "manor"],
  tavern: ["tavern", "alehouse", "music", "salon"],
  inn: ["inn", "grandinn"],
  bakery: ["baker"],
  stall: ["chandler", "junk", "cobbler", "herbs"],
  smithy: ["smithy"],
  forge: ["armourer", "cooper", "tanner", "harness"],
  cutter: ["gems", "jeweller", "lenses", "glass"],
  weaver: ["weaver", "tailor", "dyer", "furrier", "laundry"],
  merchant: ["merchant", "bank", "counsel"],
  eatery: ["cookshop", "butcher", "chophouse", "restaurant"],
  atelier: ["artisan", "atelier", "clocks", "books", "maps", "perfume", "apothecary", "gallery", "scholar"],
  hall: ["guard", "miners", "bathhouse", "belltower", "hallchimney", "clocktower", "icespire", "throne", "ballroom", "arena", "magic", "garden", "market", "place"],
};
export const rulesRole = (r: Role): RulesRole =>
  (Object.keys(RULES) as RulesRole[]).find((k) => RULES[k].includes(r)) ?? "home";
/** "Ground floor", "2nd floor", and for the highest "Top floor". */
export const floorName = (i: number, many: number) =>
  i === 0 ? "Ground floor" : i === many - 1 && many > 2 ? "Top floor" : `${ordinal(i + 1)} floor`;
const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
