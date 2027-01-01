/**
 * The words for rooms and what people do in them: the page's panel, the rules (through the households JSON written by
 * tests/zion-rooms-export.test.ts) and the chat all say the same as the drawing shows.
 */
import type { Act, Role } from "./layout";

/** A floor's name by what it is for, and a line on what is there. */
export const ROOM_WORDS: Record<Role, [string, string]> = {
  works: ["The works", "Where the eggline stop does its work"],
  hearth: ["The hearth room", "A phoenix roost to cook on, the table and the stools"],
  sleep: ["The sleeping room", "Beds and quilts, and a chest for each"],
  nursery: ["The children's room", "Cots, toys and a window too high to fall from"],
  work: ["The workroom", "The household's bench and tools"],
  shop: ["The shop", "A counter on the street and wares on the wall"],
  store: ["The store", "Sacks, barrels and what is owed"],
  cellar: ["The cellar", "The cistern, barrels and a hatch to the fog"],
  loft: ["The loft", "Drying lines, the coop and the hammock"],
  perch: ["The perch", "Posts and a feather heap for the drakes"],
  sitting: ["The sitting room", "Cushions, a lamp and the good cups"],
  ballast: ["The ballast floor", "Ballast on rails and the plumb line that says where to roll it"],
  tavern: ["The taproom", "Barrels, benches and a long counter"],
  market: ["The market floor", "Stalls and the crowd between them"],
  healing: ["The healing hall", "Cots, warm stones and the healers' shelves"],
  theatre: ["The stage", "The boards, the benches and the prompt box"],
  court: ["The court", "The judge's bench and the scales"],
  food: ["The eating hall", "Pans, plates and long benches"],
  landing: ["The landing", "Posts to tie flyers to and a ferry board"],
  play: ["The play floor", "Toys, nets and a slide of hide"],
  rest: ["The resting hall", "Cots and quiet"],
  wayin: ["The way in", "The gate, the ticket table and the stair up"],
  arena: ["The fighting skin", "The hide the fights are fought on"],
  tiers: ["The tiers", "Benches cut in rings round the arena"],
  boxes: ["The boxes in the teeth", "Seats for the rich between the fangs"],
  bath: ["The bath", "A warm pool and benches"],
  library: ["The library", "Books hung on lines, and the reading benches"],
  luggage: ["The luggage hall", "Shelves of lost things, each with a ticket"],
  observatory: ["The observatory", "A telescope that points down, and the charts of the fog"],
  bellroom: ["The bell room", "The bell that is not rung, and the cushions of its keepers"],
  nests: ["The nests", "Forty chicks and the straw they sleep in"],
  sulk: ["The sulking perch", "Where a dragon goes to be left alone"],
  relics: ["The relic room", "What the caravans left behind"],
};

/** What one does, as the panel says it. */
export const ACT_WORDS: Record<Act, string> = {
  stand: "standing by", sit: "sitting on", lie: "asleep in", cook: "cooking at", carve: "carving at", sew: "mending at",
  read: "reading at", tend: "tending", sell: "selling at", play: "playing with", talk: "talking by", roll: "rolling",
  weigh: "weighing at", sweep: "sweeping round", write: "writing at", tune: "tuning", drink: "drinking at",
  fish: "fishing the fog through", ring: "ringing", cheer: "cheering from", fight: "fighting on", heal: "healing at",
};  // prettier-ignore
/** Without a thing (a free square): what the act alone says. */
export const ACT_ALONE: Record<Act, string> = {
  stand: "standing about", sit: "sitting", lie: "asleep on a blanket on the floor", cook: "cooking", carve: "carving",
  sew: "mending", read: "reading", tend: "tidying", sell: "selling", play: "playing", talk: "talking", roll: "rolling a cask",
  weigh: "weighing", sweep: "sweeping", write: "writing", tune: "tuning", drink: "drinking", fish: "fishing",
  ring: "ringing", cheer: "cheering", fight: "fighting", heal: "healing",
};  // prettier-ignore
/** The words for an act with a thing (its name, as the room's things are named) or without. */
export const doing = (act: Act, thing?: string) => (thing ? `${ACT_WORDS[act]} the ${thing}` : ACT_ALONE[act]);
/** A thing's name in a sentence ("bed, two" is a double bed). */
const THING: Record<string, string> = { "bed, two": "double bed" };
export const thingWord = (name: string) => THING[name] ?? name;
/** What a second (third...) person at the same kind of thing does as well, so two on a floor never do the same. */
export const ACT_MORE: Record<Act, string[]> = {
  stand: ["waiting for a kettle", "looking out of the window", "humming to themselves", "reading a letter"],
  sit: ["shelling beans", "with a cup of broth", "mending a sock", "telling a long story", "carving a spoon", "nodding off"],
  lie: ["snoring softly", "with a cat on their feet", "talking in their sleep", "under two quilts"],
  cook: ["chopping fog-onions", "tasting the broth", "stirring with a long paddle", "adding a pinch of ash-salt"],
  carve: ["chiselling a lintel", "sanding a handle", "cutting a plumb weight"],
  sew: ["threading a needle", "stitching a hide patch", "splicing a rope end", "darning a quilt"],
  read: ["aloud, to nobody", "with a finger on the line", "copying a page", "looking for one word"],
  tend: ["wiping it down", "putting things back in order", "counting what is in it", "fixing a loose peg"],
  sell: ["haggling over a coin", "wrapping a parcel", "calling out the prices", "giving change"],
  play: ["building a tower", "losing on purpose", "making up the rules"],
  talk: ["about the fog", "about a cousin's wedding", "about the price of rope", "about last night's Burning"],
  roll: ["checking the bung", "chalking a mark on it", "listening to it slosh"],
  weigh: ["writing down the weight", "adding a stone to the pan", "squinting at the needle"],
  sweep: ["into the corner", "humming", "chasing a feather"],
  write: ["a letter home", "the day's accounts", "a list of what's owed", "a recipe from memory"],
  tune: ["by ear", "with a tuning fork"],
  drink: ["broth", "fog tea", "slowly"],
  fish: ["with a long line", "with a hand net", "baiting the hook"],
  ring: ["softly"],
  cheer: ["for the red side", "for the blue side", "for nobody in particular"],
  fight: ["with a wooden staff"],
  heal: ["with a warm stone", "with a poultice", "with a steady hand"],
};  // prettier-ignore
/** Where the act's usual words would be wrong for a thing: what one does with it instead. */
export const THING_VERBS: Record<string, string> = { "golden pool": "bathing in", "fighting skin": "fighting on", "tier crowd": "cheering among", "box seat": "watching from" };
/** What a second (third...) person at such a thing does as well, where the act's own extras would be wrong. */
export const THING_MORE: Record<string, string[]> = {
  "golden pool": ["floating on their back", "up to the chin", "with their eyes shut", "splashing a friend"],
  "fighting skin": ["circling slowly", "with a wooden staff"],
  "tier crowd": ["on their feet", "with a cushion", "shouting advice"],
  "box seat": ["with a fan", "behind a spyglass", "pretending not to care"],
};
