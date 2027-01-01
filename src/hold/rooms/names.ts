/**
 * The one table of names in Northhold: every building, tall one, place and castle tower, with what it is, a line about
 * it, what it is used for (`use`, the rooms') and the rules' coarser word for that (`role`, lane rules). The page, the
 * server and the chat read names from here and nowhere else. The user gave five names: Northhold, Northfoot, Northleg,
 * Northbod and Northhead; all others are ours and may be changed here.
 *
 * Houses take the lines of `names-foot.ts`, `names-leg.ts` and `names-bod.ts` in the order of `BUILDINGS`, by what they
 * are used for; places, tall ones and towers are written below. Nothing is said twice.
 */
import { BUILDINGS, type Building } from "../register";
import { BOD } from "./names-bod";
import { FOOT } from "./names-foot";
import { LEG } from "./names-leg";
import { roleOf, rulesRole, type Role, type RulesRole } from "./roles";

export const CITY = { name: "Northhold", tiers: ["Northfoot", "Northleg", "Northbod", "Northhead"] as const };
export interface Name {
  name: string;
  /** what it is, in a few words */
  kind: string;
  /** one line about it */
  line: string;
  /** what the rooms take it for */
  use: Role;
  /** what the rules take it for */
  role: RulesRole | string;
  /** given by the fallback, because the hand-written list of its kind ran out */
  spare?: boolean;
}
/** The named places, by their `SPOTS` id; the rules keep their own role for each, their id. */
export const PLACES: Record<string, [name: string, kind: string, line: string]> = {
  yard: ["Tusk Yard", "Thrum yard", "Where the thrums are loaded, fed and brushed, and where the capstan turns for the hoist."],
  market: ["Meltwater Market", "Market hall", "Stalls under one roof by the channel, where the snow's last water runs past the fish."],
  ribhall: ["The Ribhall", "Tavern in a thrum's bones", "Built inside the ribs of the first thrum that ever carried ore up the ramps."],
  smithy: ["The Undersmithy", "Great forge", "Two dwarves walk a wheel, three hammers fall, and the whole street keeps time by them."],
  sorting: ["The Sorting House", "Ore sorting house", "What comes out of the mines goes in at the top and leaves at the bottom as five heaps."],
  wool: ["The Wool Mill", "Wool mill", "Drums comb out what the herd lost in spring, and Northfoot wears it by winter."],
  lowstation: ["Footstop", "Lower trolley station", "Where the trolley's lower car waits with its tank empty, ready to be pulled up."],
  goods: ["Bale Stop", "Goods station", "Crates and bales for every level go up from here, counted twice and dropped once."],
  barracks: ["The Grey Barracks", "Barracks of the city guard", "Half the guard of Northhold sleeps here, and the other half wishes it could."],
  exchange: ["The Silver Exchange", "Merchants' exchange", "Yesterday's prices on slates, today's in chalk, tomorrow's in whispers on the steps."],
  masters: ["Masters' Hall", "Guild hall", "Every guild hangs what it makes on a pole of its own, and argues about the heights."],
  playhouse: ["The Turning Playhouse", "Playhouse", "Painted sun and moon turn on its great wheel, so a play can last a day in an hour."],
  cutters: ["The Three Stones", "Cutters' house", "Three houses like three cut stones, leaning on one another as the cutters do."],
  warmhouse: ["The Warmhouse", "Public warm pools", "What Northbod bathed in comes down here still warm, and Northleg is glad of it."],
  arena: ["The Pit", "Arena cut into the mountain", "Cut into the side of the mountain, so the crowd sits on the rock itself."],
  baths: ["The Steaming Halls", "Bath house", "Hot water from the springs falls through three halls, each cooler than the last."],
  landing: ["The Perch", "Landing of the flying boats", "Where the flying boats come down with their wings upright and their news still cold."],
  levers: ["The House of Levers", "Restaurant of platforms", "One eats while the city goes by, on a table that rises when the waiter pulls."],
  vault: ["The Deep Purse", "Vault and counting house", "The mountain keeps Northhold's gold for it, behind a door four dwarves can just turn."],
  opera: ["The Singing Glacier", "Opera in three shells", "Three shells of pale stone, tuned so a whisper on the stage reaches the back row."],
  glasshouse: ["The Winter Garden", "Glass garden", "Lemons in the snow: the crystals warm it and the springs water it."],
  castle: ["The High Keep", "Royal castle of Northhold", "One column of the mountain's black rock, crowned with a crystal that broke in three."],
  ballroom: ["The Rime Ballroom", "Royal ballroom", "Its floor is pale stone polished like ice, and only the elves dare to dance fast on it."],
  royalbaths: ["The Royal Springs", "Royal bath house", "The first water of the springs, before anyone else has had it, comes here."],
  swords: ["Sword Court", "Training court", "The royal guard trains here at dawn, in a ring of sand behind a low wall."],
  lances: ["Lance Court", "Training court", "A long court for the lance and the halberd, with a rail worn smooth by practice."],
  frostspire: ["Frostspire", "Tower of magic", "A tower of the snow elves whose lens could turn a winter's worth of cold on an army."],
  emberspire: ["Emberspire", "Tower of magic", "The gnomes' tower, whose lens gathers the warmth of the crystals into one hard light."],
};
/** The castle's six towers. */
export const KEEP_NAMES: Record<string, [name: string, kind: string, line: string]> = {
  herald: ["Herald's Tower", "Castle tower", "Whoever comes up the stairs is announced from here, by name and by guess."],
  queen: ["The Queen's Tower", "Castle tower", "The queen's rooms, and a window from which she can see all four terraces at once."],
  raven: ["Raven Tower", "Castle tower", "The letters of the realm come and go from its top in the claws of black birds."],
  star: ["Star Tower", "Castle tower", "The tallest of the six, where the court's astronomers argue with the cloud."],
  king: ["The King's Tower", "Castle tower", "The king's rooms, warm from a crystal the size of a thrum set in the wall."],
  warden: ["Warden's Tower", "Castle tower", "The captain of the royal guard sleeps here, near the door, and not very much."],
};
/** The tall ones of each people, by terrace. */
const TALL: Record<string, readonly [string, string, string][]> = {
  belltower: [
    ["The Ember Bell", "Bell tower", "Rung at dusk so Northfoot knows to bank its fires and lock its doors."],
    ["Watchbell Tower", "Watch and bell tower", "Its bell has one note for fire, two for snow on the ramps, three for guests."],
    ["The Mended Bell", "Bell tower", "It cracked in the cold winter and was mended with silver, so it rings a little sweet."],
    ["The Count Tower", "Bell tower", "Rings the hours for Northleg and the half hours for those who are late."],
    ["Gatebell Tower", "Bell tower", "Rung when a gate opens after dark, which is more often than the guard admits."],
  ],
  hallchimney: [
    ["The Long Flue", "Chimney of a hall below", "The chimney of a dwarf hall that lies mostly under the street, smoking day and night."],
    ["Coalcrown", "Chimney of a forge hall", "Three blocks of stone and a crown of columns over a forge nobody above has seen."],
    ["The Breathing Stack", "Chimney of a hall below", "When it smokes white the hall below is cooking; grey, it is forging; black, arguing."],
    ["Deepdraught", "Chimney of a hall below", "It pulls so hard the dwarves below say they can hear the mountain breathe in."],
  ],
  clocktower: [
    ["Snowdepth Clock", "Clock tower", "Its second face says how deep the snow lies outside the walls, to the finger."],
    ["The Quick Clock", "Clock tower", "Always four minutes fast, so that gnomes are early and everyone else on time."],
    ["Cogspire", "Clock tower", "Copper hoops all the way up and a gear on top that turns once a day."],
    ["The Tank Clock", "Clock tower", "Tells the hour by the water in the trolley's tank, and is never wrong about that."],
  ],
  icespire: [
    ["Rimeneedle", "Spire of ice", "Three blades round a stem and a crystal that hangs between their points on nothing."],
    ["The Pale Lantern", "Spire of ice", "Its crystal glows a little brighter on the coldest nights, as if it liked them."],
    ["Glintspire", "Spire of ice", "The snow elves say its crystal holds the first snow that ever fell on the mountain."],
    ["The Still Point", "Spire of ice", "Elves come here to be quiet, and gnomes come to find out how it floats."],
  ],
};

/** Names for a house when its list has run out: never given in a finished city; the test counts them. */
const spareOf = (b: Building, use: Role, n: number): Name => ({
  name: `${["Low", "Grey", "Old", "New", "Far", "High"][n % 6]} House ${n + 1} of ${["Northfoot", "Northleg", "Northbod", "Northhead"][b.tier]}`,
  kind: use === "home" ? "Home" : use,
  line: "Waiting for a name of its own.",
  use,
  role: rulesRole(use),
  spare: true,
});
const parse = (text: string) =>
  text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.includes("|"))
    .map((l) => l.split("|").map((x) => x.trim()) as [string, string, string]);
const LISTS: readonly Record<string, string>[] = [FOOT, LEG, BOD];

/** Every name, by building id. */
export const NAMES: ReadonlyMap<string, Name> = (() => {
  const out = new Map<string, Name>();
  const lists = LISTS.map((t) => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, parse(v)])) as Record<string, [string, string, string][]>);
  const used = new Map<string, number>();
  const taken = new Set<string>();
  const next = (key: string, list: [string, string, string][] | undefined) => {
    for (let i = used.get(key) ?? 0; list && i < list.length; i++) {
      used.set(key, i + 1);
      if (!taken.has(list[i][0])) return list[i];
    }
    return null;
  };
  let spare = 0;
  const tall = new Map<string, number>();
  for (const b of BUILDINGS) {
    const use = roleOf(b);
    let row: [string, string, string] | null = null;
    if (b.kind === "place") {
      const keep = b.id.startsWith("castle-") ? KEEP_NAMES[b.id.slice(7)] : null;
      row = keep ?? PLACES[b.id] ?? null;
      if (row) {
        out.set(b.id, { name: row[0], kind: row[1], line: row[2], use, role: b.id.startsWith("castle-") ? "castle" : b.id });
        taken.add(row[0]);
        continue;
      }
    } else if (b.kind === "landmark") {
      const i = tall.get(use) ?? 0;
      tall.set(use, i + 1);
      row = TALL[use]?.[i] ?? null;
    } else {
      const tier = Math.min(2, b.tier);
      const t = lists[tier];
      const key = `${tier}:${use}`;
      row = next(`${key}:${b.folk}`, t[`${use}:${b.folk}`]) ?? next(key, t[use]) ?? next(`${tier}:home`, use === "home" ? t.home : undefined);
    }
    if (row && !taken.has(row[0])) {
      taken.add(row[0]);
      out.set(b.id, { name: row[0], kind: row[1], line: row[2], use, role: rulesRole(use) });
    } else out.set(b.id, spareOf(b, use, spare++));
  }
  return out;
})();
/** The name of a building or place, by its register id. */
export const nameOf = (id: string): Name | undefined => NAMES.get(id);
