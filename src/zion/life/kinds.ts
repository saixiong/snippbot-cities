/**
 * The table of errands outdoors: what the Zionni carry and do between their doors, one row a kind (NPC guide, section 3:
 * "write the table of errands before any body is drawn"). Each row says who does it, from which door to where, what
 * goes out and what comes back, what is done at each end, and a sentence for each way, so what is said is true on the
 * way back too. `errands.ts` turns rows into people from the books (`rooms/names.ts`, a person's id like
 * `home:drum-12/3/f0/p1`), with ways over `net.ts`.
 *
 * Places in a sentence: `{a}` the door they come from, `{b}` where they go, `{goods}` what a seller brings.
 */
import type { Act } from "./acts";
import type { Calling, Load } from "./folk";
import type { Build } from "../homes";
import type { Use } from "../plan";

/** Where an errand goes. */
export type To =
  | { home: Build[] } // the door of another home of these builds
  | { place: true } // a named place of section 13, or a great tent's door
  | { skin: Use[]; rim?: boolean } // a spot on a skin of these uses (near its rim with `rim`)
  | { bridge: true } // the middle of a bridge, the busiest first
  | { walk: string } // a spot on one walk: "rib street", "wing bone", "the lower jaw"
  | { stop: string[] }; // an eggline stop's house
export interface Row {
  id: KindId;
  /** the way out, and the way back */
  say: string;
  home: string;
  /** who does it: callings, and the jobs of the books that take it first; children only with `child` */
  who: Calling[] | "any";
  jobs?: string[];
  child?: boolean;
  /** only from homes of these builds */
  from?: Build[];
  to: To;
  /** what is carried out and back (null: empty-handed) */
  out: Load | null;
  back: Load | null;
  /** what is done there, and at their own door before going in */
  there: Act;
  here: Act;
  /** seconds there, at most */
  stay: number;
  /** times the city's walking pace */
  speed: number;
  /** the hours they are out, roughly; each person a little different */
  hours: [number, number];
  /** at most this many */
  most: number;
  /** walks with so many companions in file */
  group?: number;
  /** how far away the far end may be, in units walked */
  far: [number, number];
}
export type KindId =
  | "mender" | "splint" | "egg" | "still" | "shells" | "water" | "awning" | "tuner" | "groom" | "porter" | "ballast"
  | "letters" | "children" | "guests" | "fisher" | "lamps" | "buyer" | "potions" | "feathers" | "knots" | "ash" | "stall"
  | "drums" | "stitch" | "beater" | "eggway" | "jaw" | "ribs" | "fryer" | "watcher" | "juggler" | "lanterns" | "supper" | "post" | "unload" | "ribstall";

export const KINDS: Row[] = [
  {
    id: "mender", say: "carries a coil of new rope from {a} to {b}, where a rail rope is frayed", home: "comes back from {b} to {a} with the frayed old length over the shoulder",
    who: ["rigger", "carver"], jobs: ["rope-walker", "bridge-maker"], to: { bridge: true }, out: "rope", back: "rope", there: "sew", here: "give", stay: 900, speed: 0.9, hours: [7, 19], most: 180, far: [20, 260],
  },
  {
    id: "splint", say: "carries a splint of shed bone from {a} to {b}, to brace a cracked beam", home: "comes back from {b} to {a}, the bone saw on the shoulder",
    who: ["carver"], jobs: ["mason", "carver of doorways", "stair-cutter"], to: { bridge: true }, out: "splint", back: "saw", there: "strike", here: "give", stay: 600, speed: 0.8, hours: [7, 18], most: 120, far: [20, 260],
  },
  {
    id: "egg", say: "carries a warm egg in both hands from the nests of {a} to the eggline at {b}", home: "goes back from {b} to the nests of {a} with a fish for the bird",
    who: ["wingfolk"], jobs: ["climber", "hatcher"], to: { stop: ["ledges", "listening"] }, out: "egg", back: "fish", there: "give", here: "offer", stay: 12, speed: 0.55, hours: [6, 18], most: 30, far: [10, 400],
  },
  {
    id: "still", say: "takes a basket of still eggs from {a} to the Thousand-Crack Kitchens at {b}", home: "comes back from {b} to {a} with the basket empty on the head",
    who: ["kettler", "fogfolk"], jobs: ["egg-turner", "cook"], to: { stop: ["kitchens", "pans"] }, out: "basket", back: "basket", there: "give", here: "talk", stay: 20, speed: 0.75, hours: [7, 17], most: 40, far: [20, 400],
  },
  {
    id: "shells", say: "carries a basket of cracked shells from {a} to the Shellworks at {b}", home: "comes back from {b} to {a} with a pot of shell glaze",
    who: ["kettler", "carver"], jobs: ["pan-scourer"], to: { stop: ["shellworks"] }, out: "basket", back: "pot", there: "give", here: "give", stay: 20, speed: 0.75, hours: [8, 18], most: 30, far: [20, 450],
  },
  {
    id: "water", say: "carries fog-water on a yoke from {a} up to {b}", home: "comes back down from {b} to {a} with the pails empty",
    who: ["fogfolk"], from: ["bell"], to: { home: ["rookery", "carved", "kettle", "hung", "nod"] }, out: "yoke", back: "yoke", there: "give", here: "give", stay: 10, speed: 0.6, hours: [5.5, 19], most: 120, far: [20, 260],
  },
  {
    id: "awning", say: "takes a mended awning from {a} to a stall on {b}", home: "comes back from {b} to {a} with the torn one rolled under the arm",
    who: ["rigger", "kettler"], jobs: ["sailcloth cutter"], to: { skin: ["trade", "food"] }, out: "bundle", back: "bundle", there: "grease", here: "give", stay: 30, speed: 0.8, hours: [7, 19], most: 30, far: [20, 300],
  },
  {
    id: "tuner", say: "walks from {a} to tune {b}: strikes the hide, listens, and has the winches turned", home: "comes back from {b} to {a} with the mallet in the belt and the note set",
    who: ["rigger"], jobs: ["tuner"], to: { skin: ["trade", "food", "healing", "law", "theatre", "flyers", "children", "work", "rest"], rim: true }, out: "mallet", back: "mallet", there: "strike", here: "give", stay: 40, speed: 0.85, hours: [5, 9], most: 36, far: [10, 300],
  },
  {
    id: "groom", say: "takes a pail of fish from {a} to the dragons on {b}, and a brush for their scales", home: "comes back from {b} to {a} with the brush, smelling of smoke",
    who: ["wingfolk"], jobs: ["trainer", "rider", "roost-sweeper"], to: { skin: ["flyers"] }, out: "pail", back: "brush", there: "beat", here: "give", stay: 50, speed: 0.8, hours: [6, 19], most: 24, far: [20, 400],
  },
  {
    id: "porter", say: "carries two baskets of red clay on a yoke from {a} to {b}", home: "comes back from {b} to {a} with the yoke and the baskets empty",
    who: "any", jobs: ["stair-cutter", "cistern-keeper", "rope-walker"], to: { home: ["kettle", "carved", "nod", "hung", "rookery", "bell", "tent"] }, out: "yoke", back: "yoke", there: "give", here: "talk", stay: 8, speed: 0.75, hours: [6, 20], most: 300, far: [30, 260],
  },
  {
    id: "ballast", say: "carries a barrel of sand ballast from {a} to the Nod at {b}, for its poise", home: "comes back from {b} to {a} with the barrel empty",
    who: ["carver"], jobs: ["poise-keeper", "judge"], to: { home: ["nod"] }, out: "barrel", back: "barrel", there: "roll", here: "listen", stay: 20, speed: 0.5, hours: [6, 19], most: 40, far: [10, 260],
  },
  {
    id: "letters", say: "runs a letter from {a} to {b}, faster than any flyer", home: "runs back from {b} to {a} with the answer",
    who: "any", jobs: ["courier", "knot-reader", "horn-blower"], to: { home: ["kettle", "carved", "nod", "hung", "rookery", "bell", "tent", "bone", "leaner"] }, out: "letter", back: "letter", there: "give", here: "talk", stay: 6, speed: 1.55, hours: [5, 23], most: 200, far: [40, 360],
  },
  {
    id: "children", say: "run from {a} to Little Thunder at {b}, all three at once", home: "come home from {b} to {a}, bounced out",
    who: "any", child: true, to: { skin: ["children"] }, out: null, back: null, there: "cheer", here: "wave", stay: 60, speed: 1.2, hours: [9, 18], most: 60, group: 3, far: [10, 400],
  },
  {
    id: "guests", say: "a guide with a flag takes guests from {a} to see {b}", home: "the guide brings the guests back from {b} to {a}",
    who: "any", jobs: ["courier", "judge"], to: { walk: "wing bone" }, out: "flag", back: "flag", there: "point", here: "talk", stay: 40, speed: 0.7, hours: [9, 18], most: 40, group: 4, far: [20, 500],
  },
  {
    id: "fisher", say: "takes a net from {a} to the middle of {b} to fish the fog", home: "comes back from {b} to {a} with a basket of fog fish",
    who: ["fogfolk"], jobs: ["fisher", "wyrm-feeder"], to: { bridge: true }, out: "net", back: "basket", there: "crouch", here: "give", stay: 1200, speed: 0.7, hours: [4.5, 15], most: 150, far: [10, 200],
  },
  {
    id: "lamps", say: "lights the lamps from {a} to {b} as the fog comes up", home: "comes back from {b} to {a}, every lamp lit",
    who: ["fogfolk"], jobs: ["lamp-trimmer", "bell-keeper"], to: { bridge: true }, out: "lantern", back: "lantern", there: "grease", here: "grease", stay: 40, speed: 0.7, hours: [17.5, 23.5], most: 80, far: [10, 200],
  },
  {
    id: "buyer", say: "goes from {a} to the market on {b} with an empty basket", home: "comes home from {b} to {a} with the basket full",
    who: "any", jobs: ["cook", "egg-turner"], to: { skin: ["trade", "food"] }, out: "basket", back: "basket", there: "talk", here: "give", stay: 70, speed: 0.75, hours: [7, 20], most: 400, far: [10, 600],
  },
  {
    id: "potions", say: "brings a pot of potion from {a} to the healers of {b}", home: "comes back from {b} to {a} with the empty pots clinking",
    who: ["kettler"], jobs: ["spellwright", "potion bottler"], to: { skin: ["healing"] }, out: "pot", back: "pot", there: "give", here: "give", stay: 20, speed: 0.75, hours: [7, 21], most: 30, far: [20, 400],
  },
  {
    id: "feathers", say: "carries a bundle of swept feathers from {a} to the broom-binders at {b}", home: "comes back from {b} to {a} with a new broom",
    who: ["wingfolk"], jobs: ["roost-sweeper", "hatcher"], from: ["rookery"], to: { home: ["hung", "tent", "kettle"] }, out: "bundle", back: "broom", there: "give", here: "give", stay: 12, speed: 0.8, hours: [7, 18], most: 30, far: [20, 260],
  },
  {
    id: "knots", say: "reads the knots of {b} from {a}, a thumb on every one and grease where one creaks", home: "comes back from {b} to {a}: all held",
    who: ["rigger", "wingfolk"], jobs: ["knot-reader", "winch-greaser"], to: { bridge: true }, out: "pail", back: "pail", there: "listen", here: "give", stay: 600, speed: 0.75, hours: [6, 20], most: 150, far: [10, 200],
  },
  {
    id: "ash", say: "carries a jar of Burning ash from {a} to the hide-stitchers of {b}, for the next repair", home: "comes back from {b} to {a} with the jar empty",
    who: "any", to: { skin: ["trade", "food", "healing", "law", "theatre", "flyers", "work", "rest"], rim: true }, out: "jar", back: "jar", there: "give", here: "give", stay: 15, speed: 0.7, hours: [8, 17], most: 20, far: [20, 400],
  },
  {
    id: "stall", say: "brings {goods} from {a} to a stall on {b} and sells them", home: "packs up the stall on {b} and goes home to {a}",
    who: "any", jobs: ["fryer", "cook"], to: { skin: ["trade", "food"] }, out: "tray", back: "basket", there: "sell", here: "give", stay: 400, speed: 0.7, hours: [6.5, 21], most: 260, far: [10, 320],
  },
  {
    id: "drums", say: "goes from {a} to drum the news across {b}", home: "comes home from {b} to {a}, the news sent",
    who: "any", jobs: ["horn-blower", "bell-keeper"], to: { skin: ["theatre", "law", "work", "trade"] }, out: "sticks", back: "sticks", there: "drum", here: "talk", stay: 60, speed: 0.8, hours: [7, 21], most: 50, far: [10, 300],
  },
  {
    id: "stitch", say: "takes needle and thread from {a} to stitch a patch into {b} where a heel went through", home: "comes back from {b} to {a}, the patch drum-tight",
    who: ["rigger", "kettler"], jobs: ["sailcloth cutter"], to: { skin: ["trade", "food", "healing", "law", "theatre", "flyers", "children", "work", "rest"], rim: true }, out: "needle", back: "needle", there: "sew", here: "give", stay: 90, speed: 0.7, hours: [7, 19], most: 60, far: [10, 300],
  },
  {
    id: "beater", say: "takes a paddle from {a} to beat the dust out of the tent cloth on {b}", home: "comes back from {b} to {a}, the cloth clean",
    who: "any", to: { skin: ["trade", "food", "healing", "law", "theatre", "work", "rest"], rim: true }, out: "paddle", back: "paddle", there: "beat", here: "give", stay: 60, speed: 0.75, hours: [8, 17], most: 60, far: [10, 300],
  },
  {
    id: "eggway", say: "goes from {a} to {b}, where the egg's way needs hands", home: "comes home from {b} to {a} after the shift",
    who: "any", to: { stop: ["listening", "candling", "exchange", "kitchens", "pans", "table", "kettlery", "steps", "spells", "shellworks"] }, out: null, back: null, there: "talk", here: "give", stay: 120, speed: 0.75, hours: [6, 20], most: 60, far: [10, 400],
  },
  {
    id: "jaw", say: "crosses from {a} to the lower jaw at {b}, counting its teeth for luck", home: "comes back from {b} to {a}, the count kept",
    who: "any", to: { walk: "the lower jaw" }, out: "basket", back: "basket", there: "wave", here: "talk", stay: 1200, speed: 0.75, hours: [8, 19], most: 40, far: [10, 600],
  },
  {
    id: "ribs", say: "goes from {a} to the covered street under the Ribs at {b} to buy at its stalls", home: "comes back from {b} to {a} with what was bought",
    who: "any", to: { walk: "rib street" }, out: "basket", back: "basket", there: "talk", here: "give", stay: 240, speed: 0.75, hours: [7, 21], most: 70, far: [10, 600],
  },
];
KINDS.push(
  {
    id: "ribstall", say: "brings fried things from {a} to a stall in {b}, the covered street, and sells them", home: "packs up the stall in {b} and goes home to {a}",
    who: ["kettler", "carver", "rigger"], jobs: ["fryer", "cook"], to: { walk: "rib street" }, out: "tray", back: "basket", there: "sell", here: "give", stay: 2400, speed: 0.7, hours: [7, 21], most: 40, far: [5, 600],
  },
  // Given out by hand (errands.ts, the post), never by the dice: their `most` is 0.
  {
    id: "post", say: "goes from {a} to meet the courier at its perch with the letters", home: "comes back to {a} with the letters the courier brought",
    who: "any", to: { place: true }, out: "letter", back: "letter", there: "give", here: "give", stay: 600, speed: 0.7, hours: [6, 20], most: 0, far: [0, 400],
  },
  {
    id: "unload", say: "goes from {a} to unload the skydray's cabin", home: "comes back to {a} when the skydray has flown",
    who: "any", to: { place: true }, out: null, back: null, there: "haul", here: "give", stay: 600, speed: 0.7, hours: [6, 20], most: 0, far: [0, 400],
  },
  {
    id: "lanterns", say: "carries a pole and a light from {a} to {b}, to light the stall lanterns as the fog comes up", home: "comes back from {b} to {a}, the market lit",
    who: ["fogfolk", "kettler"], jobs: ["lamp-trimmer", "bell-keeper"], to: { skin: ["food", "trade"] }, out: "lantern", back: "lantern", there: "grease", here: "grease", stay: 150, speed: 0.7, hours: [17.5, 22.5], most: 50, far: [10, 300],
  },
  {
    id: "supper", say: "goes from {a} to the night stalls of {b} with a jug, for soup", home: "comes home from {b} to {a} with the jug full",
    who: "any", to: { skin: ["food"] }, out: "jar", back: "jar", there: "talk", here: "give", stay: 80, speed: 0.75, hours: [18.5, 23.5], most: 160, far: [10, 400],
  },
  {
    id: "juggler", say: "goes from {a} to juggle eggshells for coins on {b}, and keeps six in the air", home: "goes home from {b} to {a} with a hat full of coins",
    who: "any", jobs: ["spellwright", "fryer"], to: { skin: ["trade"] }, out: "balls", back: "balls", there: "juggle", here: "give", stay: 600, speed: 0.75, hours: [9, 19], most: 1, far: [0, 60],
  },
  {
    id: "fryer", say: "carries a pan and a tray of batter from {a} to the head of {b}, and fries for whoever crosses", home: "carries the pan home from {b} to {a}, the batter sold",
    who: ["kettler", "carver", "fogfolk"], jobs: ["fryer", "cook", "egg-turner"], to: { bridge: true }, out: "pot", back: "pot", there: "sell", here: "give", stay: 1800, speed: 0.7, hours: [6.5, 22], most: 250, far: [10, 200],
  },
  {
    id: "watcher", say: "takes a cushion from {a} to the rail of {b} to watch the fog, and tells the passers-by what it did in their day", home: "goes home from {b} to {a} with the cushion, the fog watched",
    who: "any", jobs: ["judge", "bell-keeper"], to: { bridge: true }, out: "bundle", back: "bundle", there: "point", here: "talk", stay: 1500, speed: 0.5, hours: [9, 18], most: 400, far: [5, 300],
  },
);
export const KIND = Object.fromEntries(KINDS.map((k) => [k.id, k])) as Record<KindId, Row>;
/** What a seller brings, by what the skin is for. */
export const GOODS: Record<string, string[]> = {
  food: ["egg fritters", "storm-egg pancakes", "fried dough knots", "kettle-egg rolls", "honey crisps", "pepper rings"],
  trade: ["coils of bridge cord", "eggshell buttons", "shed scale", "red clay pots", "feathers for the rookeries", "lifeline braids", "lanterns", "figs off a crown garden"],
};
