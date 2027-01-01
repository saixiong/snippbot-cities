/**
 * What everybody out of doors is out for: who takes what from where to where, and which way. Nobody only strolls: there is
 * a door or a place at both ends, something in their hands one way or both, a deed done at each end, and a sentence for
 * each way that says so. Each walker is a person of the books (`life/books.data.ts`, written from the rules): their id is
 * `<house>.<n>`, the n-th of that household, so the rules can say they are out, and where. Nothing here draws.
 *
 * The table `KINDS` is the city's own: snow cleared, river ice cut and hauled on sledges, ore and coal from the mines,
 * wool and hides from the mammoths, stew from the Ribhall, bread at dawn, firewood from the pines, lamp oil and the lamps,
 * mammoth keepers, trolley hands, flying-boat crews, bath attendants with towels, the watch relieved, wall crystals
 * carried up, children with sledges, letters off the boats, guests led round by a guide.
 */
import { choose, dice, mix, type P3 } from "./base";
import type { Dress, Load, Look } from "./figure";
import { at, BASE, edge, FOLKS, radial, SPOT, WALL, type Folk } from "./land";
import { BOOK, freeOne, homesOf, type House } from "./life/books";
import { GATES, RAMP_LINES, RAMPS, ROADS } from "./plan";
import { idOf } from "./register";
import { CRYSTALS } from "./rock";
import { nameOf } from "./rooms/names";
import { climb, DOORS, NODES, nearest, REACHED, route, STEPS, type Doorway, type Node } from "./ways";

/** What one does standing at one end: the words, how hard the hands work, how far one bends. */
export interface Act {
  says: string;
  work: number;
  bow: number;
}
export interface Errand {
  /** the person of the books, `<house>.<n>`; guests from elsewhere are `guest.<n>` */
  id: string;
  /** their name in the books of a city of seed 7, or what they are when they aren't in them */
  name: string;
  kind: string;
  folk: Folk;
  /** how they look going there, and coming back */
  there: Look;
  back: Look;
  /** where from and where to, by name and by id */
  from: string;
  to: string;
  fromId: string;
  toId: string;
  /** "Carries ice from the river to the Ember Bell": the way there and the way back each have their own */
  does: string;
  home: string;
  /** what is done at each end */
  acts: [Act, Act];
  /** which way one faces at each end: towards the door, the place or the work */
  faces: [number, number];
  /** the way there: points and how far along each is */
  pts: P3[];
  at: number[];
  long: number;
  /** a little to the right of the middle, so that two can pass */
  side: number;
  pace: number;
  /** seconds at each end */
  stay: [number, number];
  /** where in the round they start, in seconds, the same for a whole group */
  start: number;
  /** seconds behind the first of a group */
  lag: number;
  /** where in a group one stands at the ends: 0 the first, then beside them in turn */
  slot: number;
  /** where one stands at each end: on the step before a door, or somewhere along a way out of a place's point, so that
   * those who come to one place stand about it, not in one another, and always on the net that was checked */
  stands: [P3, P3];
  /** out from this hour until that one; and how early in the night they go in, 0 to 1 (low: night work) */
  hours: [number, number];
  late: number;
  /** works with the hands while walking (a shovel), and leans forward (a sledge) */
  walkWork: number;
  lean: number;
  /** a sledge behind, whose runners follow the ground */
  sled: boolean;
  /** a child: drawn smaller */
  young: boolean;
}
type End =
  | { at: "home" }
  | { at: "door"; roles: readonly string[] }
  | { at: "place"; ids: readonly string[] }
  | { at: "gate"; tier: number; id?: string }
  | { at: "mine" }
  | { at: "road"; gate: string; name: string }
  | { at: "street" }
  | { at: "crystal" }
  | { at: "slope" };
interface Kind {
  id: string;
  /** the sentence going there and coming back; {a} is where they come from, {b} where they go */
  say: string;
  home: string;
  tier: readonly number[];
  many: number;
  folk?: Partial<Record<Folk, number>>;
  dress: Dress;
  out: Load;
  back: Load;
  from: End;
  to: End;
  /** the deed at each end */
  acts: [Act, Act];
  /** whose hands do it: jobs of the books, or a trade's own people; else whoever of a home has no other work */
  jobs?: readonly string[];
  pace?: number;
  hours?: [number, number];
  /** night work: goes in late */
  night?: boolean;
  /** has wheels or runners, or is too wide for stairs */
  wide?: boolean;
  walkWork?: number;
  lean?: number;
  sled?: boolean;
  young?: boolean;
  /** a group who walk together: a crew of the books, or with `guests`, a guide and guests from other cities */
  group?: number;
  guests?: boolean;
  /** the level of the far end, when it isn't the walker's own: those of Northfoot go up to Northleg to shop */
  farTier?: number;
  stay?: [number, number];
}
const act = (says: string, work = 0.4, bow = 0): Act => ({ says, work, bow });
const place = (...ids: string[]): End => ({ at: "place", ids });
const home: End = { at: "home" };
const door = (...roles: string[]): End => ({ at: "door", roles });
const FOOD = ["tavern", "inn", "eatery"];
const SHOPS = ["stall", "merchant", "atelier", "weaver", "forge", "cutter", "bakery", "tavern", "inn", "eatery"];
const MINE_JOBS = ["deeplode", "coldvein", "starshaft"];
export const KINDS: readonly Kind[] = [
  // ── work one can see in the streets: snow, ice, wood
  {
    id: "snow", say: "Goes out of {a} with a shovel to clear the snow off the street by {b}", home: "Comes home to {a} with the shovel; the street by {b} is clear",
    tier: [0, 1, 2], many: 140, folk: { dwarf: 3, gnome: 3, human: 3, elf: 1 }, dress: "fur", out: "shovel", back: "shovel", from: home, to: { at: "street" },
    acts: [act("knocks the snow off the shovel by the door", 0.3), act("shovels snow into a heap at the side of the street", 1, 0.35)], stay: [5, 40], hours: [6, 17],
  },
  {
    id: "ice", say: "Hauls blocks of river ice on a sledge from {a} to the ice cellar of {b}", home: "Takes the empty sledge and the ice saw from {b} back to {a}",
    tier: [0], many: 20, folk: { human: 3, dwarf: 2, elf: 2, gnome: 1 }, dress: "fur", out: "ice", back: "sled", from: { at: "road", gate: "maingate", name: "the frozen river below the Main Gate" }, to: door(...FOOD),
    acts: [act("saws a block out of the river ice", 1, 0.45), act("slides the blocks down into the ice cellar", 0.7, 0.3)], hours: [7, 16], wide: true, lean: 0.16, sled: true, pace: 0.8,
  },
  {
    id: "timber", say: "Drags pine logs on a sledge from {a} to the woodpile at {b}", home: "Takes the empty sledge from {b} back down to {a} for more",
    tier: [0], many: 16, folk: { human: 3, dwarf: 3, elf: 1 }, dress: "fur", out: "timber", back: "sled", from: { at: "road", gate: "pinegate", name: "the pines below the Pine Gate" }, to: { at: "gate", tier: 0, id: "pinegate" },
    acts: [act("loads cut logs onto the sledge", 0.8, 0.4), act("stacks the logs on the woodpile", 0.7, 0.3)], hours: [7, 16], wide: true, lean: 0.18, sled: true, pace: 0.75,
  },
  {
    id: "firewood", say: "Carries an armful of firewood from the woodpile at {a} home to {b}", home: "Goes back from {b} to the woodpile at {a} for another armful",
    tier: [0, 1], many: 80, folk: { human: 3, dwarf: 2, elf: 2, gnome: 1 }, dress: "work", out: "logs", back: "rope", from: { at: "gate", tier: 0, id: "pinegate" }, to: home,
    acts: [act("ties a bundle of logs from the pile", 0.6, 0.3), act("stacks the logs by the stove", 0.5, 0.3)],
  },
  // ── what comes out of the mountain
  {
    id: "ore", say: "Carries a basket of ore from {a} to be sorted at {b}", home: "Goes back from {b} to {a} with the empty basket and a pick",
    tier: [0], many: 40, folk: { dwarf: 5, human: 3, gnome: 1, elf: 1 }, dress: "mine", out: "ore", back: "pick", from: { at: "mine" }, to: place("sorting"), jobs: MINE_JOBS,
    acts: [act("fills the basket at the mine mouth", 0.8, 0.35), act("tips the ore out on the sorting floor", 0.6, 0.3)], night: true, hours: [0, 24],
  },
  {
    id: "coal", say: "Carries a sack of coal from {a} to {b}", home: "Goes back from {b} to {a} with the empty sack",
    tier: [0], many: 40, folk: { dwarf: 4, human: 3, gnome: 1 }, dress: "mine", out: "coal", back: "emptysack", from: { at: "mine" }, to: door("forge", "smithy", "bakery", "tavern"), jobs: MINE_JOBS,
    acts: [act("shovels coal into the sack at the mine mouth", 0.9, 0.35), act("tips the coal into the bunker by the door", 0.6, 0.3)], night: true, hours: [0, 24],
  },
  {
    id: "shift", say: "Goes from {a} to work a shift in {b}", home: "Comes home to {a} from a shift in {b}, black to the ears",
    tier: [0], many: 30, folk: { dwarf: 4, human: 4, gnome: 2, elf: 1 }, dress: "mine", out: "pick", back: "lantern", from: home, to: { at: "mine" }, jobs: MINE_JOBS,
    acts: [act("hangs the shovel by the door", 0.2), act("lights a lamp at the mine mouth", 0.4)], hours: [0, 24], night: true,
  },
  {
    id: "crystals", say: "Carries a new wall crystal in straw from {a} to {b}", home: "Takes the empty box from {b} back to {a}",
    tier: [0, 1, 2], many: 14, folk: { elf: 3, gnome: 2, dwarf: 2 }, dress: "coat", out: "crystal", back: "crate", from: place("cutters"), to: { at: "crystal" }, jobs: ["crystals"],
    acts: [act("packs a cut crystal in straw", 0.5, 0.2), act("sets the crystal into the wall where an old one dimmed", 0.8, 0.1)],
  },
  // ── from the mammoths
  {
    id: "wool", say: "Carries a bale of mammoth wool from {a} to be spun at {b}", home: "Goes back from {b} to {a} with the rope for the next bale",
    tier: [0], many: 30, folk: { human: 4, elf: 2, dwarf: 1, gnome: 1 }, dress: "work", out: "bale", back: "rope", from: place("yard"), to: place("wool"), jobs: ["yard", "wool"],
    acts: [act("ties a bale of combed wool", 0.6, 0.3), act("heaves the bale onto the carding floor", 0.7, 0.25)],
  },
  {
    id: "hides", say: "Carries mammoth hides from {a} to the leather workers at {b}", home: "Comes back from {b} to {a} with the rope, paid",
    tier: [0], many: 18, folk: { human: 3, dwarf: 3, gnome: 1 }, dress: "apron", out: "hides", back: "rope", from: place("yard"), to: door("atelier", "weaver"), jobs: ["yard"],
    acts: [act("folds a hide off the drying rack", 0.5, 0.2), act("lays the hides out on the counter", 0.4, 0.2)],
  },
  {
    id: "keeper", say: "Goes from {a} to {b} to fork hay for the mammoths", home: "Comes home to {a} from the mammoths at {b}, hay in the hair",
    tier: [0], many: 22, folk: { human: 3, dwarf: 2, elf: 1 }, dress: "fur", out: "rake", back: "broom", from: home, to: place("yard"), jobs: ["yard"],
    acts: [act("pulls on a second pair of mittens", 0.2), act("forks hay into a mammoth's rack", 1, 0.3)], hours: [4, 22], night: true,
  },
  {
    id: "hay", say: "Carries a truss of hay from {a} up to the mammoths at {b}", home: "Goes back from {b} to {a} for another truss",
    tier: [0], many: 20, folk: { human: 3, gnome: 2, dwarf: 2 }, dress: "work", out: "hay", back: "rope", from: place("goods"), to: place("yard"), jobs: ["goods", "yard"],
    acts: [act("pulls a truss off the goods car", 0.6, 0.3), act("drops the hay by the racks", 0.4, 0.3)],
  },
  // ── food
  {
    id: "stew", say: "Carries a pot of mammoth stew from {a} home to {b}", home: "Takes the empty pot from {b} back to {a}",
    tier: [0], many: 60, dress: "work", out: "pot", back: "pot", from: place("ribhall"), to: home,
    acts: [act("holds the pot out to be filled at the hatch", 0.3), act("knocks at the door with the stew", 0.3)], hours: [11, 21],
  },
  {
    id: "bread", say: "Carries a basket of new loaves from {a} to {b}", home: "Comes back from {b} to {a} with the empty basket and the coins",
    tier: [0, 1], many: 50, folk: { human: 3, dwarf: 2, gnome: 2, elf: 1 }, dress: "apron", out: "bread", back: "emptybasket", from: door("bakery"), to: home, jobs: ["bakery"],
    acts: [act("takes loaves off the baker's peel", 0.5, 0.2), act("hands the loaves in at the door", 0.3)], hours: [3, 13], night: true,
  },
  {
    id: "market", say: "Goes from {a} to {b} with an empty basket", home: "Comes home from {b} to {a} with a full basket",
    tier: [0], many: 140, dress: "work", out: "emptybasket", back: "basket", from: home, to: place("market"),
    acts: [act("counts the coins at the door", 0.2), act("haggles over frost apples at a stall", 0.4)], hours: [6, 19],
  },
  {
    id: "water", say: "Carries two buckets of hot spring water from {a} home to {b}", home: "Goes back from {b} to the hot well at {a} with the empty buckets",
    tier: [0, 1], many: 70, folk: { human: 3, dwarf: 2, elf: 1, gnome: 1 }, dress: "work", out: "yoke", back: "yoke", from: place("market", "exchange"), to: home,
    acts: [act("fills the buckets at the hot well", 0.5, 0.35), act("pours the water into the copper at the door", 0.5, 0.3)],
  },
  {
    id: "supper", say: "Goes from {a} to {b} with a mug, for something hot", home: "Comes home from {b} to {a}, warm",
    tier: [0], many: 50, dress: "work", out: "cup", back: "cup", from: home, to: place("ribhall"),
    acts: [act("bolts the door behind", 0.2), act("drinks the last of the soup at the hatch", 0.3)], hours: [16, 23],
  },
  {
    id: "mend", say: "Takes a broken tool from {a} to be mended at {b}", home: "Brings the mended tool home from {b} to {a}",
    tier: [0, 1], many: 56, dress: "work", out: "pick", back: "tools", from: home, to: door("forge", "smithy"),
    acts: [act("looks the broken pick over at the door", 0.3, 0.1), act("shows the smith where it cracked", 0.4, 0.1)], hours: [7, 19],
  },
  {
    id: "washing", say: "Carries a basket of washing from {a} to the warm troughs at {b}", home: "Carries the washing home from {b} to {a}, clean and dry",
    tier: [0], many: 56, folk: { human: 3, dwarf: 2, gnome: 2, elf: 2 }, dress: "apron", out: "towels", back: "towels", from: home, to: door("weaver", "inn"),
    acts: [act("piles the washing up at the door", 0.4, 0.3), act("hands the washing over the counter", 0.4, 0.2)], hours: [7, 17],
  },
  {
    id: "neighbour", say: "Carries a pot of soup from {a} to a sick neighbour at {b}", home: "Comes home from {b} to {a} with the empty pot",
    tier: [0, 1], many: 30, dress: "work", out: "pot", back: "pot", from: home, to: home,
    acts: [act("wraps the pot in a cloth at the door", 0.3, 0.1), act("knocks and waits with the pot", 0.2)], hours: [9, 20],
  },
  {
    id: "paving", say: "Goes with the crew from {a} to mend the paving of the street by {b}", home: "Comes home to {a} with the crew; the paving by {b} is mended",
    tier: [0, 1, 2], many: 45, folk: { dwarf: 4, human: 2, gnome: 1 }, dress: "work", out: "hammer", back: "hammer", from: home, to: { at: "street" },
    acts: [act("sorts out the hammers at the door", 0.4), act("knocks a loose paving stone back into its bed", 1, 0.45)], stay: [5, 70], hours: [7, 17], group: 3,
  },
  {
    id: "chestnuts", say: "Takes a tray of hot chestnuts from {a} to sell in the street by {b}", home: "Comes home to {a} from the street by {b} with the empty tray",
    tier: [0, 1, 2], many: 26, folk: { human: 3, gnome: 3, dwarf: 1, elf: 1 }, dress: "apron", out: "tray", back: "tray", from: home, to: { at: "street" },
    acts: [act("fills the tray from the roasting pan", 0.4, 0.2), act("calls out and sells chestnuts in paper twists", 0.5)], stay: [6, 80], hours: [9, 20],
  },
  {
    id: "pies", say: "Climbs from {a} with a tray of hot pies to sell in the street by {b}", home: "Comes back down to {a} from the street by {b} with the empty tray",
    tier: [0], many: 44, folk: { human: 3, dwarf: 2, gnome: 2, elf: 1 }, dress: "apron", out: "tray", back: "tray", from: home, to: { at: "street" },
    acts: [act("takes the pies out of the oven by the door", 0.4, 0.2), act("cries pies and hands them out for coppers", 0.5)], stay: [6, 80], hours: [9, 20], farTier: 1,
  },
  {
    id: "family", say: "Goes up from {a} with new bread to visit family at {b}", home: "Comes back down from family at {b} to {a} with the empty basket",
    tier: [0], many: 44, dress: "coat", out: "bread", back: "emptybasket", from: home, to: home,
    acts: [act("wraps the bread against the cold", 0.3), act("knocks and is let in for a word", 0.2)], hours: [9, 20], farTier: 1,
  },
  {
    id: "ride", say: "Walks from {a} to {b} to ride the trolley up to Northleg", home: "Comes home to {a} off the trolley at {b}",
    tier: [0], many: 30, dress: "coat", out: "satchel", back: "basket", from: home, to: place("lowstation"),
    acts: [act("locks the door behind", 0.2), act("waits on the platform and steps into the car", 0.1)], stay: [5, 40], hours: [6, 21],
  },
  // ── goods, lamps, machines
  {
    id: "flour", say: "Carries a sack of flour from {a} to the bakery {b}", home: "Goes back from {b} to {a} for the next sack",
    tier: [0], many: 34, folk: { human: 4, dwarf: 3, elf: 1, gnome: 1 }, dress: "work", out: "sack", back: "emptysack", from: place("goods"), to: door("bakery"), jobs: ["goods"],
    acts: [act("heaves a sack off the goods car", 0.7, 0.35), act("drops the sack in the baker's store", 0.5, 0.3)],
  },
  {
    id: "barrow", say: "Wheels a handcart of goods from {a} to {b}", home: "Wheels the empty handcart from {b} back to {a}",
    tier: [0], many: 48, dress: "work", out: "cart", back: "cart", from: place("goods", "yard", "market"), to: door(...SHOPS), jobs: ["goods"],
    acts: [act("loads crates onto the handcart", 0.7, 0.3), act("unloads the crates at the shop door", 0.7, 0.3)], pace: 0.8, wide: true,
  },
  {
    id: "oil", say: "Carries a can of lamp oil from {a} to {b}", home: "Goes back from {b} to {a} with the empty can",
    tier: [0, 1], many: 28, folk: { gnome: 3, human: 2, dwarf: 2 }, dress: "work", out: "can", back: "can", from: place("goods"), to: door(...FOOD, "merchant", "stall"),
    acts: [act("fills the can at the oil barrel", 0.4, 0.25), act("pours the oil into the shop's lamps", 0.5, 0.1)], hours: [8, 18],
  },
  {
    id: "lamps", say: "Walks from {a} to light the street lamps by {b}", home: "Comes home to {a}; the lamps by {b} are lit",
    tier: [0, 1, 2], many: 26, folk: { gnome: 3, human: 2, elf: 2 }, dress: "coat", out: "pole", back: "pole", from: home, to: { at: "street" },
    acts: [act("trims the wick at the end of the pole", 0.3), act("reaches up and lights a lamp", 0.6)], hours: [15, 23], night: true, stay: [6, 14],
  },
  {
    id: "trolley", say: "Goes from {a} to tend the trolley at {b}", home: "Comes home to {a} from the trolley at {b}, smelling of grease",
    tier: [0], many: 12, folk: { gnome: 4, dwarf: 2, human: 1 }, dress: "work", out: "tools", back: "tools", from: home, to: place("lowstation"), jobs: ["trolley"],
    acts: [act("checks the tools in the box", 0.4, 0.2), act("greases the cable wheels of the trolley", 0.9, 0.3)], hours: [5, 22], night: true,
  },
  {
    id: "springs", say: "Goes from {a} to tend the hot springs at {b}", home: "Comes home to {a} from the springs at {b}, steaming",
    tier: [1], many: 12, folk: { dwarf: 3, gnome: 2, human: 1 }, dress: "work", out: "tools", back: "bucket", from: home, to: place("warmhouse"), jobs: ["springs"],
    acts: [act("takes the long spanner", 0.3), act("turns the valve that lets the spring into the pools", 0.8, 0.2)], hours: [5, 22], night: true,
  },
  {
    id: "towels", say: "Brings an armful of clean towels from {a} to {b}", home: "Takes the wet towels from {b} back to {a} to be washed",
    tier: [1, 2], many: 26, folk: { elf: 3, human: 2, gnome: 1, dwarf: 1 }, dress: "bath", out: "towels", back: "towels", from: door("weaver"), to: place("baths", "warmhouse"), jobs: ["springs"],
    acts: [act("takes dry towels off the warm rail", 0.4, 0.1), act("hangs the towels by the pools", 0.5, 0.1)], hours: [6, 22],
  },
  // ── the watch
  {
    id: "watch", say: "Marches from {a} to relieve the watch at {b}", home: "Marches back from {b} to {a}, the watch done",
    tier: [1], many: 40, folk: { human: 4, dwarf: 3, elf: 2, gnome: 1 }, dress: "guard", out: "halberd", back: "halberd", from: place("barracks"), to: { at: "gate", tier: 1 }, jobs: ["watch"],
    acts: [act("is told the word for the night", 0.1), act("takes the halberd from the guard going off", 0.3)], hours: [0, 24], night: true, pace: 1.1,
  },
  {
    id: "patrol", say: "Walks the rounds of Northfoot, from {a} to {b}", home: "Walks the rounds back from {b} to {a}",
    tier: [0], many: 18, folk: { human: 4, dwarf: 2, elf: 2, gnome: 1 }, dress: "guard", out: "halberd", back: "halberd", from: { at: "gate", tier: 0 }, to: place("market", "smithy", "sorting", "ribhall"), jobs: ["watch"],
    acts: [act("reports at the gate", 0.1), act("looks round the square", 0.1)], hours: [0, 24], night: true,
  },
  {
    id: "housewatch", say: "Walks the rounds of Northbod, from {a} to {b}", home: "Walks the rounds back from {b} to {a}",
    tier: [2], many: 20, folk: { human: 3, dwarf: 2, elf: 3, gnome: 1 }, dress: "guard", out: "halberd", back: "halberd", from: { at: "gate", tier: 2 }, to: place("vault", "arena", "landing"), jobs: ["watch"],
    acts: [act("reports at the gate", 0.1), act("tries the doors", 0.3)], hours: [0, 24], night: true,
  },
  {
    id: "royal", say: "Walks the rounds of Northhead, from {a} to {b}", home: "Walks the rounds back from {b} to {a}",
    tier: [3], many: 24, folk: { human: 2, dwarf: 2, elf: 3, gnome: 1 }, dress: "royal", out: "halberd", back: "halberd", from: { at: "gate", tier: 3 }, to: place("frostspire", "emberspire", "ballroom", "royalbaths"), jobs: ["watch"],
    acts: [act("salutes the gate", 0.2), act("stands a moment at the door", 0.05)], hours: [0, 24], night: true,
  },
  // ── Northleg: made things and letters
  {
    id: "cloth", say: "Carries a bolt of cloth from {a} to be sold at {b}", home: "Comes back from {b} to {a} with the bill of sale",
    tier: [1], many: 26, folk: { elf: 3, human: 3, gnome: 1, dwarf: 1 }, dress: "coat", out: "bale", back: "papers", from: door("weaver"), to: place("exchange"), jobs: ["weaver"],
    acts: [act("wraps the cloth in oilskin", 0.4, 0.2), act("unrolls a length for a buyer", 0.5, 0.15)], hours: [7, 19],
  },
  {
    id: "gems", say: "Carries a chest of cut stones from {a} to {b}", home: "Comes back from {b} to {a} with the receipt",
    tier: [1], many: 16, folk: { elf: 4, dwarf: 2, human: 1 }, dress: "coat", out: "chest", back: "papers", from: place("cutters"), to: place("exchange"), jobs: ["exchange", "cutter"],
    acts: [act("locks the chest", 0.3), act("opens the chest for the weigher", 0.4, 0.2)], hours: [7, 19],
  },
  {
    id: "plans", say: "Takes drawings from {a} to the masters at {b}", home: "Comes home from {b} to {a} with the drawings marked",
    tier: [1, 0], many: 24, folk: { gnome: 4, dwarf: 3, elf: 1, human: 1 }, dress: "coat", out: "papers", back: "tools", from: home, to: place("masters"),
    acts: [act("rolls up the drawings", 0.3), act("spreads the drawings out for the masters", 0.4, 0.2)], hours: [7, 19],
  },
  {
    id: "buy", say: "Goes from {a} to buy at {b}", home: "Comes home from {b} to {a} with a parcel",
    tier: [1, 0, 1], many: 60, dress: "coat", out: "basket", back: "crate", from: home, to: door(...SHOPS),
    acts: [act("buttons the coat at the door", 0.2), act("points at what they want in the window", 0.3)], hours: [8, 20], farTier: 1,
  },
  {
    id: "letters", say: "Carries a bag of letters that came by air from {a} to {b}", home: "Goes back from {b} to {a} for the next bag",
    tier: [1, 2], many: 36, folk: { gnome: 4, elf: 2, human: 2 }, dress: "ride", out: "letters", back: "letters", from: place("exchange", "landing"), to: home,
    acts: [act("sorts the letters by street", 0.5, 0.1), act("pushes a letter under the door", 0.4, 0.35)], pace: 1.4, hours: [6, 21],
  },
  {
    id: "parcels", say: "Wheels parcels from {a} to {b}", home: "Wheels the empty handcart from {b} back to {a}",
    tier: [1, 0], many: 28, folk: { human: 3, dwarf: 2, gnome: 2, elf: 1 }, dress: "work", out: "cart", back: "cart", from: place("exchange", "masters"), to: door(...SHOPS),
    acts: [act("loads parcels", 0.7, 0.3), act("hands the parcels in", 0.6, 0.25)], pace: 0.8, wide: true,
  },
  {
    id: "play", say: "Goes from {a} with a lantern to see the clockwork play at {b}", home: "Comes home from {b} to {a}, humming the tune",
    tier: [1, 0], many: 28, dress: "coat", out: "lantern", back: "lantern", from: home, to: place("playhouse"),
    acts: [act("waits for the others at the door", 0.1), act("buys a ticket at the window", 0.3)], hours: [14, 24],
  },
  {
    id: "warm", say: "Goes from {a} to soak at {b}", home: "Comes home from {b} to {a}, pink and warm, the towel round the neck",
    tier: [1, 0], many: 20, dress: "coat", out: "towels", back: "towels", from: home, to: place("warmhouse"),
    acts: [act("takes a towel from the hook", 0.2), act("pays at the door of the Warmhouse", 0.3)], hours: [6, 23],
  },
  {
    id: "sledding", say: "Pulls a little one on a sledge from {a} to slide down {b}", home: "Pulls the sledge home to {a} from {b}, snow down every collar",
    tier: [0, 1], many: 36, folk: { human: 3, dwarf: 2, gnome: 3, elf: 2 }, dress: "fur", out: "child", back: "child", from: home, to: { at: "slope" },
    acts: [act("is wrapped up at the door", 0.1), act("throws snowballs at the bottom of the slope", 0.9, 0.2)], hours: [9, 17], wide: true, sled: true, young: true, lean: 0.12, pace: 1.1,
  },
  // ── Northbod: what the others make is worn here
  {
    id: "bathe", say: "Goes from {a} to bathe at {b}", home: "Comes home from {b} to {a} with a wet towel, steaming in the cold",
    tier: [2], many: 34, folk: { elf: 3, human: 2, gnome: 1, dwarf: 2 }, dress: "robe", out: "towels", back: "towels", from: home, to: place("baths"),
    acts: [act("takes a towel from the hook", 0.2), act("hands the towel to an attendant", 0.3)], hours: [7, 23],
  },
  {
    id: "games", say: "Goes from {a} to the games at {b}", home: "Comes home from the games at {b} to {a}, arguing about the last bout",
    tier: [2, 1], many: 44, dress: "coat", out: "flag", back: "flag", from: home, to: place("arena"),
    acts: [act("waves the colours of a fighter at the door", 0.4), act("shows the ticket at the gate of the Pit", 0.3)], hours: [11, 21],
  },
  {
    id: "sing", say: "Goes from {a} to hear the glacier sing at {b}", home: "Comes home from {b} to {a}, still hearing it",
    tier: [2, 1], many: 30, folk: { elf: 4, human: 2, gnome: 1, dwarf: 1 }, dress: "robe", out: "cane", back: "cane", from: home, to: place("opera"),
    acts: [act("is helped into a coat", 0.2), act("waits for the doors of the opera", 0.1)], hours: [15, 24],
  },
  {
    id: "dine", say: "Goes from {a} to dine at {b}", home: "Comes home from {b} to {a}, well fed",
    tier: [2, 1], many: 32, dress: "robe", out: "cane", back: "cane", from: home, to: place("levers"),
    acts: [act("looks for the cane", 0.2), act("gives a name at the door", 0.2)], hours: [11, 24],
  },
  {
    id: "bank", say: "Takes a chest from {a} to be kept in the vaults of {b}", home: "Comes back from {b} to {a} with the papers for the chest",
    tier: [2], many: 18, folk: { dwarf: 4, human: 2, elf: 1, gnome: 1 }, dress: "robe", out: "chest", back: "papers", from: home, to: place("vault"), jobs: ["purse"],
    acts: [act("locks the chest", 0.3), act("waits for the round door to open", 0.1)], hours: [8, 18],
  },
  {
    id: "oranges", say: "Carries a crate of oranges from {a} to {b}", home: "Goes back from {b} to {a} with the empty crate for more",
    tier: [2], many: 24, folk: { elf: 3, gnome: 2, human: 2 }, dress: "apron", out: "crate", back: "emptycrate", from: place("glasshouse"), to: door(...FOOD, "stall", "merchant"),
    acts: [act("picks oranges into the crate", 0.6, 0.3), act("sets the crate on the counter", 0.5, 0.25)], hours: [6, 18],
  },
  {
    id: "crew", say: "Goes from {a} to crew a flying boat at {b}", home: "Comes home to {a} from the boats at {b}, wind-burnt",
    tier: [2], many: 12, folk: { gnome: 4, human: 2, elf: 1 }, dress: "ride", out: "rope", back: "satchel", from: home, to: place("landing"), jobs: ["landing"],
    acts: [act("buckles on a flying coat", 0.3), act("hauls in the boat's mooring line", 1, 0.25)], hours: [5, 22], night: true,
  },
  {
    id: "cargo", say: "Wheels what came by flying boat from {a} to {b}", home: "Wheels the empty handcart from {b} back to {a}",
    tier: [2], many: 28, folk: { gnome: 4, human: 2, dwarf: 2, elf: 1 }, dress: "ride", out: "cart", back: "cart", from: place("landing"), to: door(...SHOPS),
    acts: [act("loads crates off the deck", 0.7, 0.3), act("unloads the crates at the door", 0.7, 0.3)], pace: 0.8, wide: true,
  },
  {
    id: "serve", say: "Carries supper on a tray from {a} to {b}", home: "Takes the tray back from {b} to {a}",
    tier: [2], many: 30, dress: "apron", out: "tray", back: "tray", from: door(...FOOD), to: home,
    acts: [act("takes the tray from the cook", 0.3), act("hands the supper in at the door", 0.3)], hours: [11, 23],
  },
  {
    id: "guests", say: "Leads guests from {a} to see {b}", home: "Leads the guests back from {b} to {a}",
    tier: [0, 2], many: 30, folk: { elf: 2, gnome: 2, human: 2 }, dress: "robe", out: "banner", back: "banner", from: place("lowstation", "landing"), to: place("market", "smithy", "arena", "baths", "levers", "opera"), jobs: ["inn"],
    acts: [act("counts the guests off the trolley", 0.2), act("tells the guests what they are looking at", 0.4)], hours: [9, 20], group: 3, guests: true, pace: 0.8,
  },
  // ── Northhead
  {
    id: "drill", say: "Comes from sword practice at {a} to {b}", home: "Goes back from {b} to the practice ground at {a}",
    tier: [3], many: 14, dress: "fight", out: "sword", back: "sword", from: place("swords"), to: place("lances", "royalbaths"),
    acts: [act("cuts at a post of straw", 1, 0.1), act("rests on the sword", 0.1)], hours: [7, 18],
  },
  {
    id: "court", say: "Has business at court: from {a} to {b}", home: "Comes back from {b} to {a}, the business done or not",
    tier: [3], many: 20, folk: { elf: 3, human: 3, dwarf: 2, gnome: 2 }, dress: "robe", out: "papers", back: "cane", from: { at: "gate", tier: 3 }, to: place("ballroom", "castle"),
    acts: [act("shows a pass to the guard", 0.2), act("waits to be called", 0.1)], hours: [8, 22],
  },
  {
    id: "flowers", say: "Brings flowers from the Winter Garden up through {a} to {b}", home: "Goes back from {b} to {a} for more",
    tier: [3], many: 10, folk: { gnome: 2, elf: 2, human: 1 }, dress: "apron", out: "crate", back: "emptycrate", from: { at: "gate", tier: 3 }, to: place("ballroom", "royalbaths"),
    acts: [act("shows the flowers to the guard", 0.2), act("sets the flowers in a vase by the door", 0.4, 0.2)], hours: [6, 16],
  },
];
/** The mine mouths, for everybody who goes in or comes out. Drawn in `mines.ts`. */
export const MOUTHS: readonly { id: string; turn: number; off: number; name: string }[] = [
  { id: "deeplode", turn: -96.2, off: 13, name: "Deeplode" },
  { id: "coldvein", turn: -96.2, off: 29, name: "Coldvein" },
  { id: "starshaft", turn: 93.2, off: 17.5, name: "Starshaft" },
];
const GATE_NAMES: Record<string, string> = { maingate: "the Main Gate", mammothgate: "the Mammoth Gate", pinegate: "the Pine Gate" };
const TIER_NAMES = ["Northfoot", "Northleg", "Northbod", "Northhead"];
export const gateName = (id: string) => {
  if (GATE_NAMES[id]) return GATE_NAMES[id];
  const r = RAMPS.find((q) => `gate-${q.id}` === id);
  return r ? `the gate of ${TIER_NAMES[r.tier + 1]} at the top of the ${r.kind === "stair" ? "stair" : "ramp"}` : id;
};
/** One end of an errand: a point of the net, the step before a door if it is one, what it is called, which way one faces. */
interface Point {
  node: Node;
  p?: P3;
  id: string;
  name: string;
  face: number;
  /** the house it is, when it is a house */
  house?: House;
}
const placeName = (id: string) => nameOf(id)?.name ?? id;
const front = (id: string, n: number): Point | null => {
  if (id === "castle") {
    const node = nearest(SPOT.castle.x, SPOT.castle.z + 16, 3);
    return node && { node, id, name: placeName(id), face: Math.PI };
  }
  const s = SPOT[id];
  const a = s.face + (dice(n) - 0.5) * 1.5;
  const node = nearest(s.x + Math.sin(a) * (s.room - 0.4), s.z + Math.cos(a) * (s.room - 0.4), s.tier);
  return node && { node, id, name: placeName(id), face: Math.atan2(s.x - node.p[0], s.z - node.p[2]) };
};
const atDoor = (d: Doorway): Point => {
  const id = idOf(d.lot);
  return { node: NODES[d.node], p: d.p, id, name: nameOf(id)?.name ?? "a house", face: d.face + Math.PI, house: BOOK.get(id) };
};
/** A line of points along the net, with the steps in it. */
export const lineOf = (ids: readonly number[], first?: P3, last?: P3): { pts: P3[]; at: number[]; long: number } => {
  const pts: P3[] = first ? [first] : [];
  ids.forEach((id, i) => {
    const n = NODES[id];
    const was = i ? NODES[ids[i - 1]] : null;
    const step = was && STEPS.get(`${was.id}-${id}`);
    if (was && step)
      for (const t of [step - 0.08, step + 0.08]) pts.push([mix(was.p[0], n.p[0], t), climb(was.p[1], n.p[1], step, t), mix(was.p[2], n.p[2], t)]);
    pts.push([...n.p]);
  });
  if (last) pts.push(last);
  const at = [0];
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
  return { pts, at, long: at[at.length - 1] };
};
export const PACE: Record<Folk, number> = { human: 0.72, dwarf: 0.52, gnome: 0.68, elf: 0.66 };
/**
 * How many are out at an hour, as a share: everybody by day, about half in the small hours. Each errand has a `late`
 * from 0 to 1 and is out while it is under this; night work has low numbers.
 */
export const abroad = (hour: number) => {
  const h = ((hour % 24) + 24) % 24;
  const pts: [number, number][] = [[0, 0.5], [3, 0.42], [6, 0.65], [8, 1], [20, 1], [23, 0.48], [24, 0.5]];
  for (let i = 1; i < pts.length; i++) if (h <= pts[i][0]) return mix(pts[i - 1][1], pts[i][1], (h - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]));
  return 0.5;
};
/** Points of the net along the streets where snow is cleared and lamps are lit: not gates, not stairs. */
const STREETS_BY_TIER = [0, 1, 2, 3].map((t) => NODES.filter((n) => n.tier === t && (n.kind === "street" || n.kind === "lane" || n.kind === "court")));
const SLOPES = RAMPS.filter((r) => r.kind === "ramp").map((r) => ({ r, foot: RAMP_LINES.get(r.id)![0].p }));

/** Everybody with an errand. `share` leaves some out on a small screen, whole groups together. */
export function errands(share = 1): Errand[] {
  const out: Errand[] = [];
  const doors = [0, 1, 2].map((t) => DOORS.filter((d) => d.lot.tier === t));
  const taken = new Map<string, number>();
  const spotsUsed = new Map<string, number>();
  TAKEN.clear();
  let n = 11;
  // The rarest kinds first, so that the many common ones never leave them nobody free.
  for (const kind of [...KINDS].sort((p, q) => p.many - q.many))
    for (let i = 0; i < Math.round(kind.many * share); i += kind.group ?? 1) {
      n++;
      const tier = choose(kind.tier, i + n * 0.13);
      const all = kind.folk ?? { human: 0.35, dwarf: 0.25, gnome: 0.2, elf: 0.2 };
      let left = dice(n * 1.9) * Object.values(all).reduce((p, q) => p + q, 0);
      const folk = FOLKS.find((f) => (left -= all[f] ?? 0) < 0) ?? "human";
      const end = (e: End, k: number, near?: Point): Point | null => {
        if (e.at === "place") {
          const level = e.ids.filter((q) => SPOT[q]?.tier === tier);
          return front(choose(level.length ? level : e.ids, Math.floor(dice(n * 1.3 + k) * 97)), n * 3.7 + k);
        }
        if (e.at === "mine") {
          // The mine the household works in, as the books have it; else whoever lives on the east side digs on that side.
          const job = near?.house?.job ?? pre?.house.job;
          const m = MOUTHS.find((q) => q.id === job) ?? (near ? MOUTHS[near.node.p[0] > 0 ? 2 : i % 2] : MOUTHS[i % 3]);
          const node = mouthNode(m.id);
          return node && { node, id: m.id, name: m.name, face: Math.atan2(node.p[0], node.p[2] + 70) };
        }
        if (e.at === "gate") {
          const pool = GATES.filter((g) => g.tier === e.tier && (!e.id || g.id === e.id));
          const g = choose(pool, i + n * 0.7);
          const node = gateNode(g.id);
          return node && { node, id: g.id, name: gateName(g.id), face: (g.turn * Math.PI) / 180 };
        }
        if (e.at === "road") {
          const road = ROADS.find((r) => r.gate === e.gate)!;
          const node = roadEnd(e.gate);
          const last = road.pts[road.pts.length - 1];
          return node && { node, id: `${e.gate}-road`, name: e.name, face: Math.atan2(last[0] - road.pts[road.pts.length - 4][0], last[2] - road.pts[road.pts.length - 4][2]) };
        }
        if (e.at === "crystal") {
          const cs = CRYSTALS.filter((c) => c.tier === tier);
          const c = cs[Math.floor(dice(n * 2.9 + k) * cs.length)];
          const [x, z] = radial(c.turn, edge(c.tier, c.turn) - WALL[c.tier] - 1.2);
          const node = nearest(x, z, tier, 8);
          return node && { node, id: `crystal-${c.seed}`, name: `a wall crystal of ${TIER_NAMES[tier]}`, face: Math.atan2(x - node.p[0], z - node.p[2]) };
        }
        if (e.at === "slope") {
          const pool = SLOPES.filter((s) => s.r.tier === tier);
          if (!pool.length) return null;
          const s = choose(pool, n * 1.7);
          const node = nearest(s.foot[0], s.foot[2], tier, 10);
          return node && { node, id: s.r.id, name: `the snow beside the ${s.r.id}`, face: Math.atan2(s.foot[0] - node.p[0], s.foot[2] - node.p[2]) };
        }
        if (e.at === "street") {
          // A stretch of street some way off, named by the nearest house to it.
          const from = near ?? null;
          const up = k === 2 && kind.farTier !== undefined;
          const level = up ? kind.farTier! : tier;
          const pool = STREETS_BY_TIER[level];
          let best: Node | null = null;
          for (let j = 0; j < 12; j++) {
            const c = pool[Math.floor(dice(n * 4.3 + j * 1.7) * pool.length)];
            const far = from && !up ? Math.hypot(c.p[0] - from.node.p[0], c.p[2] - from.node.p[2]) : 20;
            if (far > 8 && far < 34 && (!best || dice(n + j) > 0.4)) best = c;
          }
          if (!best) return null;
          const d = doors[Math.min(level, 2)].reduce((a, q) => (Math.hypot(q.p[0] - best!.p[0], q.p[2] - best!.p[2]) < Math.hypot(a.p[0] - best!.p[0], a.p[2] - best!.p[2]) ? q : a));
          const by = atDoor(d);
          return { node: best, id: `street-${best.id}`, name: by.name, face: Math.atan2(best.p[0] - d.p[0], best.p[2] - d.p[2]) + Math.PI / 2 };
        }
        // A door not too far away: one's own home is a house of one's own people with somebody free in it (of any
        // people when there is none); a customer's home is any home; a trade is found by its role.
        let best: { d: Doorway; w: number } | null = null;
        const pool = doors[Math.min(k === 2 && kind.farTier !== undefined ? kind.farTier : tier, 2)];
        const mine = e.at === "home" && ownHome(kind, k);
        for (let j = 0; j < 80 && !(best && j >= 40); j++) {
          const d = pool[Math.floor(dice(n * 5.1 + k * 17 + j * 3.3) * pool.length)];
          const h = BOOK.get(idOf(d.lot));
          if (!h) continue;
          // One lives in a home or over a shop; a customer's home is a home.
          if (e.at === "home" ? (mine ? h.role === "hall" || (j < 40 && h.folk !== folk) || !freeOne(h, taken, kind.jobs ?? null) : h.role !== "home") : !e.roles.includes(h.role)) continue;
          const far = near ? Math.hypot(d.p[0] - near.node.p[0], d.p[2] - near.node.p[2]) : 30;
          const w = Math.abs(far - 26 - 30 * dice(n + j)) + (near && far < 10 ? 60 : 0);
          if (!best || w < best.w) best = { d, w };
        }
        if (!best && mine && kind.jobs) {
          // Nobody near whose work it is: somebody whose work it is, wherever they live.
          const one = pickWorker(folk, tier, kind.jobs, taken, n);
          const d = one && DOOR_OF.get(one.house.id);
          return d ? atDoor(d) : null;
        }
        return best && atDoor(best.d);
      };
      // Whoever does work between two places is picked first: the mine they go to is their household's.
      const pre = kind.from.at !== "home" && kind.to.at !== "home" && kind.from.at !== "door" ? pickWorker(folk, tier, kind.jobs ?? null, taken, n) : null;
      // Whichever end is a home is picked near the other, so that nobody lives at the far end of the city from their work.
      const homeFirst = kind.from.at === "home";
      const b0 = homeFirst ? end(kind.to, 2) : null;
      const a = end(kind.from, 1, b0 ?? undefined);
      const b = b0 ?? end(kind.to, 2, a ?? undefined);
      if (!a || !b || a.node === b.node) continue;
      // Who it is: the person of the home at one end; else somebody of a household whose work this is.
      const at_ = ownHome(kind, 1) ? a.house : ownHome(kind, 2) ? b.house : null;
      const trade = kind.from.at === "door" ? a.house : null;
      const who = (at_ && freeOne(at_, taken, kind.jobs ?? null)) ?? (trade && freeOne(trade, taken, kind.jobs ?? null)) ?? pre ?? pickWorker(folk, tier, kind.jobs ?? null, taken, n);
      if (!who) continue;
      const roads = kind.from.at === "road" || kind.to.at === "road";
      const w = route(a.node.id, b.node.id, (q) => (roads || q.kind !== "road") && (!kind.wide || (q.kind !== "stair" && q.wide > 1.3)), (q) => (q.kind === "lane" ? 1.1 : 1) * (0.85 + dice(q.id * 0.37 + n) * 0.5));
      if (!w || w.long > (roads ? 420 : 340)) continue;
      taken.set(who.house.id, (taken.get(who.house.id) ?? 0) | (1 << who.n));
      const line = lineOf(w.ids, a.p, b.p);
      // Next door is no errand.
      if (line.long < 4) continue;
      const group = kind.group ?? 1;
      const baseStart = dice(n * 8.3);
      const stay: [number, number] = [(kind.stay?.[0] ?? 5) + dice(n * 2.2) * 6, (kind.stay?.[1] ?? 6) + dice(n * 2.7) * 8];
      const pace = PACE[who.house.folk] * (kind.pace ?? 1) * (0.9 + dice(n) * 0.2);
      // They are of the people of their household, whatever was hoped for.
      // A crew: more people of the books, of the same house if it has them free, else of the level. Guests: from elsewhere.
      const crew: { house: House; n: number }[] = [who];
      if (kind.group && !kind.guests)
        for (let m = 1; m < kind.group; m++) {
          const more = freeOne(who.house, new Map([...taken, [who.house.id, (taken.get(who.house.id) ?? 0) | crew.filter((c) => c.house === who.house).reduce((b, c) => b | (1 << c.n), 0)]]), kind.jobs ?? null) ?? pickWorker(folk, tier, kind.jobs ?? null, new Map([...taken, ...crew.map((c) => [c.house.id, (taken.get(c.house.id) ?? 0) | (1 << c.n)] as [string, number])]), n + m * 7);
          if (more) crew.push(more);
        }
      for (const c of crew.slice(1)) taken.set(c.house.id, (taken.get(c.house.id) ?? 0) | (1 << c.n));
      for (let m = 0; m < group; m++) {
        // A group: the first leads, the others follow in file at the same pace, and stand beside each other at the ends.
        const guest = m > 0 && !!kind.guests;
        const one = guest ? null : crew[m];
        if (!guest && !one) continue;
        const gf: Folk = one ? one.house.folk : FOLKS[Math.floor(dice(n * 3.1 + m) * 4)];
        const tone = Math.floor(dice(n * 6.1 + m) * 4);
        const look = (load: Load): Look => (guest ? { folk: gf, dress: "ride", load: m % 2 ? "satchel" : "letters", tone } : { folk: gf, dress: kind.dress, load, tone });
        out.push({
          ...{ id: one ? `${one.house.id}.${one.n}` : `guest.${n}.${m}`, name: one ? one.house.names[one.n] ?? "" : "a guest from another city", kind: kind.id, folk: gf },
          ...{ there: look(kind.out), back: look(kind.back), from: a.name, to: b.name, fromId: a.id, toId: b.id },
          does: words(kind.say, a.name, b.name),
          home: words(kind.home, a.name, b.name),
          acts: guest ? [act("listens to the guide", 0.1), act("looks round and points", 0.4)] : kind.acts,
          faces: [a.face, b.face],
          stands: [standAt(a, spotsUsed), standAt(b, spotsUsed)],
          ...line,
          side: 0.16 + dice(n * 3.3) * 0.3,
          pace,
          stay,
          start: baseStart * (2 * line.long / pace + stay[0] + stay[1]),
          lag: m * (0.9 / pace + 0.25),
          slot: m,
          hours: kind.hours ?? [5, 22],
          late: kind.night ? dice(n * 7.7) * 0.4 : 0.42 + dice(n * 7.7) * 0.58,
          walkWork: kind.walkWork ?? 0,
          lean: kind.lean ?? 0,
          sled: !!kind.sled,
          young: !!kind.young,
        });
      }
    }
  return out;
}
/**
 * Where one stands at an end: before a door between its step and the street; at anything else along one of the ways out
 * of points near its own. The walking checks hold both to ground under every step and nothing in the way.
 */
const SPOTS_AT = new Map<string, P3[]>();
/** The places given out so far in this making of the errands, by cells of half a unit. */
const TAKEN = new Map<string, P3[]>();
const standAt = (p: Point, used: Map<string, number>): P3 => {
  const key = p.p ? `door ${p.p.join(",")}` : `node ${p.node.id}`;
  let spots = SPOTS_AT.get(key);
  if (!spots) {
    // Places to stand a body's breadth apart, along lines the walking checks hold to ground and room.
    const along = (a: P3, b: P3, upTo: number, out: P3[]) => {
      const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
      const l = Math.hypot(dx, dz) || 1;
      for (let d = 0; d <= Math.min(upTo, l * 0.55); d += 0.4)
        for (const o of [0, 0.14, -0.14]) {
          if (o && !d) continue;
          const f = d / l;
          out.push([mix(a[0], b[0], f) - (dz / l) * o, mix(a[1], b[1], f), mix(a[2], b[2], f) + (dx / l) * o]);
        }
    };
    spots = [];
    if (p.p) {
      along(p.p, p.node.p, 0.9, spots);
      // And beside the step along the front, either way, a little out towards the street.
      const [dx, dz] = [p.node.p[0] - p.p[0], p.node.p[2] - p.p[2]];
      const l = Math.hypot(dx, dz) || 1;
      for (const o of [0.45, -0.45, 0.9, -0.9]) spots.push([p.p[0] + (dx / l) * 0.3 - (dz / l) * o, p.p[1], p.p[2] + (dz / l) * 0.3 + (dx / l) * o]);
    }
    else {
      const near = [p.node];
      for (const n of [p.node, ...p.node.to.map((t) => NODES[t.id])]) for (const t of n.to) if (REACHED.has(t.id) && !near.includes(NODES[t.id]) && NODES[t.id].tier === p.node.tier && Math.hypot(NODES[t.id].p[0] - p.node.p[0], NODES[t.id].p[2] - p.node.p[2]) < 3.5) near.push(NODES[t.id]);
      for (const a of near) for (const t of a.to) if (REACHED.has(t.id) && !STEPS.has(`${a.id}-${t.id}`)) along(a.p, NODES[t.id].p, 1.2, spots);
      // Nearest first; and none two within a third of a unit.
      const o = p.node.p;
      spots.sort((u, v) => Math.hypot(u[0] - o[0], u[2] - o[2]) - Math.hypot(v[0] - o[0], v[2] - o[2]));
    }
    const kept: P3[] = [];
    for (const q of spots) if (!kept.some((k) => Math.hypot(k[0] - q[0], k[2] - q[2]) < 0.34)) kept.push(q);
    spots = kept.length ? kept : [p.p ? [...p.p] : [...p.node.p]];
    SPOTS_AT.set(key, spots);
  }
  // Each who comes here gets the place that the fewest stand near yet, whichever end of whose errand that is.
  const k = used.get(key) ?? 0;
  used.set(key, k + 1);
  const cell = (q: P3) => `${Math.round(q[0] / 0.5)},${Math.round(q[2] / 0.5)}`;
  const crowd = (q: P3) => {
    let c = 0;
    const [i, j] = [Math.round(q[0] / 0.5), Math.round(q[2] / 0.5)];
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const o of TAKEN.get(`${i + a},${j + b}`) ?? []) if (Math.hypot(o[0] - q[0], o[2] - q[2]) < 0.34 && Math.abs(o[1] - q[1]) < 1) c++;
    return c;
  };
  let best = spots[k % spots.length];
  let least = crowd(best);
  for (let t = 1; t < spots.length && least > 0; t++) {
    const q = spots[(k + t) % spots.length];
    const c = crowd(q);
    if (c < least) [best, least] = [q, c];
  }
  (TAKEN.get(cell(best)) ?? TAKEN.set(cell(best), []).get(cell(best))!).push(best);
  return [...best];
};
/** Whether the home at an end (1 the start, 2 the far end) is the walker's own: else it is a customer's. */
const ownHome = (kind: Kind, k: number) => (k === 1 ? kind.from.at === "home" : kind.to.at === "home" && kind.from.at !== "door" && kind.from.at !== "home");
/** "{a}" and "{b}" in a sentence, with a capital letter where one is due. */
const words = (s: string, a: string, b: string) => s.replace("{a}", a).replace("{b}", b).replace(/^the /, "The ");
/** Somebody whose work this is, of this people and level if there is one, else of any people on the level. */
const pickWorker = (folk: Folk, tier: number, jobs: readonly string[] | null, taken: Map<string, number>, n: number) => {
  for (const f of [folk, null])
    for (const t of [tier, null]) {
      const pool = homesOf(f, t, jobs);
      for (let j = 0; j < pool.length; j++) {
        const h = pool[(Math.floor(dice(n * 1.37) * pool.length) + j) % pool.length];
        const one = freeOne(h, taken, jobs);
        if (one) return one;
      }
    }
  return null;
};
/** The door of each house, by its id. */
const DOOR_OF: ReadonlyMap<string, Doorway> = new Map([...DOORS].reverse().map((d) => [idOf(d.lot), d]));
const gates = new Map<string, Node | null>();
const gateNode = (id: string): Node | null => {
  if (!gates.has(id)) {
    const g = GATES.find((q) => q.id === id)!;
    const all = NODES.filter((q) => q.kind === "gate" && q.tier === g.tier);
    let [x, z, m] = [0, 0, 0];
    for (const q of all) {
      const turn = (Math.atan2(q.p[0], q.p[2] + 70) * 180) / Math.PI;
      if (Math.abs(turn - g.turn) < 3) (x += q.p[0]), (z += q.p[2]), m++;
    }
    const [cx, cz] = m ? [x / m, z / m] : radial(g.turn, edge(g.tier, g.turn) - WALL[g.tier] / 2);
    const best = all.sort((a, b) => Math.hypot(a.p[0] - cx, a.p[2] - cz) - Math.hypot(b.p[0] - cx, b.p[2] - cz))[0] ?? null;
    gates.set(id, best);
  }
  return gates.get(id)!;
};
const roads = new Map<string, Node | null>();
/** The last point of the net on a road out of a gate: where the road comes down to the snow. */
const roadEnd = (gate: string): Node | null => {
  if (!roads.has(gate)) {
    const road = ROADS.find((r) => r.gate === gate)!;
    const last = road.pts[road.pts.length - 1];
    let best: Node | null = null;
    let far = Infinity;
    for (const q of NODES) {
      if (q.kind !== "road") continue;
      const d = Math.hypot(q.p[0] - last[0], q.p[2] - last[2]);
      if (d < far) [best, far] = [q, d];
    }
    roads.set(gate, best);
  }
  return roads.get(gate)!;
};
const mouths = new Map<string, Node | null>();
const mouthNode = (id: string): Node | null => {
  if (!mouths.has(id)) {
    const m = MOUTHS.find((q) => q.id === id)!;
    mouths.set(id, nearest(...at(0, m.turn - Math.sign(m.turn) * 2.4, m.off), 0, 12));
  }
  return mouths.get(id)!;
};
/** For the checks: the base of a level, so a test can say a walker is on the level it says. */
export const LEVELS = BASE;
