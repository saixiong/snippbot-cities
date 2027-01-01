/**
 * The errands of Labyrinth, as rows of data: what is carried from where to where, by whom, with what in the hands
 * going and coming back, and the sentence for each way. A worker whose craft has an errand spends the shift going
 * back and forth between two places near each other, handing things over at both doors, so the busy roads are full
 * of people who are plainly doing something.
 */
import { dice, flat, type V3 } from "../base";
import { HOMES } from "../homes";
import { NODES, WAYS } from "../net";
import type { Load } from "./kin";
import type { Person } from "./folk";
import { onWay, sideStep, treeTo, wayLength, type Spot } from "./paths";
import { homeSite, SITE, SITES, type Act, type Site, type Stand } from "./sites";

export interface Kind {
  id: string;
  /** the sentence going, and coming back: {a} where it starts, {b} where it goes */
  say: string;
  back: string;
  from: string[];
  /** names of places, or "homes" for a home near the start */
  to: string[];
  out: Load;
  home: Load;
  /** what one does at each door */
  act: Act;
  crafts: string[];
  /** at most so many people on it */
  most: number;
  /** the hours it is done in, may run past midnight */
  hours?: [number, number];
}
const KITCHENS = ["The Kitchen of a Hundred Hands", "Gourd and Ladle", "The Far Kettle", "Crumb and Bruise", "Late Bowl"];
const TABLES = ["The Open Flower", "The Smoking Bean", "Petal by Petal", "Dipper's Rest", "Second Verse"];
export const KINDS: Kind[] = [
  { id: "soup", say: "Carries soup from {a} to {b}, for somebody who could not come", back: "Comes back from {b} to {a} with the empty bowl", from: KITCHENS, to: ["homes"], out: "bowl", home: "bowl", act: "knot", crafts: ["cook"], most: 40 },
  { id: "honey", say: "Carries jars of honey in eleven colors from {a} to {b}", back: "Comes back from {b} to {a} with the empty jars on the yoke", from: ["Eleven Honeys"], to: TABLES, out: "pole", home: "pole", act: "sell", crafts: ["trader"], most: 24 },
  { id: "dye", say: "Brings dyed thread from {a} to {b}, blue to the elbows", back: "Goes back from {b} to {a} for the next dye pot", from: ["The Dye Vats"], to: ["Long Cord Exchange", "Reel and Shuttle"], out: "bundle", home: "none", act: "knot", crafts: ["carver", "trader"], most: 20 },
  { id: "wood", say: "Carries fallen wood from {a} up to {b}", back: "Goes back from {b} down to {a} with the rope for the next load", from: ["the edge of a great root"], to: ["Fallen Wood Carvers"], out: "bundle", home: "rope", act: "knot", crafts: ["carver"], most: 20 },
  { id: "silk", say: "Carries bolts of silk from {a} to {b}", back: "Comes back from {b} to {a} for the next bolt", from: ["The Breathing Looms"], to: ["Reel and Shuttle", "Long Cord Exchange"], out: "rope", home: "none", act: "knot", crafts: ["weaver"], most: 30 },
  { id: "rope", say: "Brings living rope from {a} to the growers at {b}", back: "Comes back from {b} to {a} with the old twine to be mended", from: ["Living Rope"], to: ["a young vine being trained"], out: "rope", home: "twine", act: "knot", crafts: ["grower", "trader"], most: 20 },
  { id: "water", say: "Carries clear water in gourds from {a} to {b}", back: "Goes back from {b} to {a} with the empty gourds", from: ["The Braided Spring", "Pitcher Hall", "The Mist Run"], to: KITCHENS, out: "pole", home: "pole", act: "knot", crafts: ["cook", "tender", "host"], most: 40 },
  { id: "seeds", say: "Carries seed for the knee-high houses from {a} to {b}", back: "Comes back from {b} to {a} with an empty basket and the children's questions", from: ["The Seedhouse"], to: ["The Seedling Ward"], out: "basket", home: "basket", act: "water", crafts: ["teacher", "grower"], most: 16 },
  { id: "petals", say: "Brings the petals skimmed from {a} to the perfumers at {b}", back: "Goes back from {b} to {a} to skim again", from: ["the glim channel of"], to: ["Nine Noses"], out: "basket", home: "net", act: "knot", crafts: ["skimmer"], most: 20 },
  { id: "letters", say: "Carries a whispered message from {a} to {b}", back: "Hurries back from {b} to {a} for the next leaf", from: ["The Whispering Post"], to: ["homes"], out: "scroll", home: "none", act: "knot", crafts: ["messenger"], most: 30 },
  { id: "strangers", say: "Leads a stranger from {a} to {b}, who is not lost but being taken somewhere", back: "Comes back from {b} to {a} for the next stranger", from: ["The Landing Leaf", "Wick-Lenders"], to: ["The House of Wrong Turns", "Surrender Noodles", "The Museum of Straight Lines", "The Still Heart", "The Rain Room"], out: "wick", home: "none", act: "guide", crafts: ["host", "mazekeeper"], most: 20 },
  { id: "buns", say: "Carries buns and bandages from {a} to {b}", back: "Comes back from {b} to {a} with the empty basket", from: ["Crumb and Bruise"], to: ["The Net Field", "Leaping Pools", "The Spill", "Topmost Swing"], out: "basket", home: "basket", act: "sell", crafts: ["cook"], most: 16 },
  { id: "scraps", say: "Carries kitchen scraps from {a} to the compost in the stalk of {b}", back: "Comes back from {b} to {a} with the empty basket", from: KITCHENS, to: ["The Steeping Ring"], out: "basket", home: "basket", act: "knot", crafts: ["bathkeeper", "cook"], most: 20 },
  { id: "fish", say: "Carries the catch from {a} to {b}", back: "Goes back from {b} to {a} to fish again", from: ["The Angler's Saucer", "the edge of a great root"], to: KITCHENS, out: "basket", home: "rod", act: "knot", crafts: ["fisher"], most: 30 },
  { id: "medicine", say: "Brings medicine from {a} to {b}", back: "Comes back from {b} to {a} to see who else is hurt", from: ["The Mending Hollow"], to: ["homes"], out: "bundle", home: "none", act: "knot", crafts: ["healer"], most: 20 },
  { id: "masks", say: "Carries a mask that has chosen its wearer from {a} to {b}", back: "Comes back from {b} to {a} empty-handed and pleased", from: ["The Maskgrowers"], to: ["The Turning Stage", "Emberwing Stage", "Leafdrum Floor"], out: "bundle", home: "none", act: "knot", crafts: ["player"], most: 14 },
  { id: "instruments", say: "Carries an instrument picked from the branch at {a} to {b}", back: "Goes back from {b} to {a} for the next that is ripe", from: ["Horn Thicket"], to: ["Leafdrum Floor", "The Hollow Told", "Emberwing Stage", "The Slow Choir"], out: "bundle", home: "none", act: "knot", crafts: ["player"], most: 14 },
  { id: "hinges", say: "Carries iron hinges from Lavahold, bought at {a}, to {b}", back: "Comes back from {b} to {a} with a knot in the cord for it", from: ["Iron from Lavahold"], to: ["Fallen Wood Carvers", "The Maskgrowers"], out: "basket", home: "none", act: "knot", crafts: ["trader"], most: 12 },
  { id: "amber", say: "Carries amber windowpanes from {a} to {b}", back: "Comes back from {b} to {a} with the old pane, to be melted down", from: ["Resin and Amber"], to: ["homes"], out: "bundle", home: "bundle", act: "knot", crafts: ["trader"], most: 16 },
  { id: "lampseeds", say: "Carries lamp-seeds that shine for a year from {a} to {b}, for the night", back: "Comes back from {b} to {a} for more before the market opens", from: ["Wick-Lenders", "Resin and Amber"], to: ["The Moonmarket"], out: "basket", home: "none", act: "sell", crafts: ["trader"], most: 16 },
];

/** Places whose name is or begins with one of these. */
const named = (names: readonly string[]) => SITES.filter((s) => names.some((n) => s.name === n || s.name.startsWith(n)));
/** Where one stands at a place's door, handing things over: on the road just before it, facing it. */
const doors = new Map<string, Site>();
export const doorOf = (s: Site): Site => {
  if (s.outdoor) return s;
  const had = doors.get(s.id);
  if (had) return had;
  const w = WAYS.find((x) => x.a === s.node || x.b === s.node);
  const out: Site = { ...s, id: `door-${s.id}`, outdoor: !!w, act: "knot" };
  if (w) {
    const L = wayLength(w.id);
    const fromA = w.a === s.node;
    out.stand = (k) => {
      const d = Math.min(L * 0.5, 0.9 + (k % 3) * 0.5);
      const side = ((k % 2) - 0.5) * 0.9;
      const sp: Spot = onWay(w.id, fromA ? d : L - d, { p: [0, 0, 0], dx: 0, dz: 1, way: w.id, half: 1 });
      sideStep(sp, side);
      // facing the door
      const along = Math.atan2(sp.dx, sp.dz);
      const st: Stand = { p: sp.p, face: fromA ? along + Math.PI : along, on: { way: w.id, d: fromA ? d : L - d, side } };
      return st;
    };
  }
  doors.set(s.id, out);
  return out;
};

export interface Round {
  kind: Kind;
  a: Site;
  b: Site;
}
const taken = new Map<string, number>();
/** The errand a worker does, if its craft has one: a start near its home and an end at most 140 along the roads. */
const rounds = new Map<number, Round | null>();
export const roundFor = (p: Person, at: V3, homeNode: number, peek = false): Round | null => {
  // asked once a person: the same answer every time after
  if (rounds.has(p.id)) return rounds.get(p.id)!;
  const got = findRound(p, at, homeNode);
  rounds.set(p.id, got);
  void peek;
  return got;
};
const findRound = (p: Person, at: V3, homeNode: number): Round | null => {
  const r = (q: number) => dice(p.seed * 0.37 + q * 5.1);
  if (r(1) > 0.62) return null;
  const kinds = KINDS.filter((k) => k.crafts.includes(p.craft) && (taken.get(k.id) ?? 0) < k.most && (!k.hours || p.shift === "day" || k.hours[1] > 24));
  if (!kinds.length) return null;
  const kind = kinds[Math.floor(r(2) * kinds.length)];
  // the start: of the five nearest as the bird flies, the nearest along the roads
  const starts = named(kind.from)
    .sort((x, y) => flat(NODES[x.node].p, at) - flat(NODES[y.node].p, at))
    .slice(0, 5)
    .map((s) => ({ s, d: treeTo(s.node, 0).dist[homeNode] }))
    .filter((x) => Number.isFinite(x.d))
    .sort((x, y) => x.d - y.d);
  const a = starts[0]?.s;
  if (!a) return null;
  const tree = treeTo(a.node, 0);
  const pa = NODES[a.node].p;
  let ends: Site[];
  if (kind.to[0] === "homes") {
    ends = [];
    for (let k = 0; k < 60 && ends.length < 6; k++) {
      const h = Math.floor(r(10 + k) * HOMES.length);
      const d = tree.dist[HOMES[h].door.node];
      if (d > 20 && d < 140) ends.push(homeSite(h));
    }
  } else ends = named(kind.to).filter((s) => s !== a && tree.dist[s.node] > 12 && tree.dist[s.node] < 700);
  const b = ends[Math.floor(r(4) * ends.length)];
  if (!b) return null;
  void pa;
  taken.set(kind.id, (taken.get(kind.id) ?? 0) + 1);
  return { kind, a, b };
};
export const sayOut = (r: Round) => r.kind.say.replace("{a}", r.a.name).replace("{b}", r.b.name);
export const sayBack = (r: Round) => r.kind.back.replace("{a}", r.a.name).replace("{b}", r.b.name);
/** The id the books know a person by: the home and the place in its household. */
export const bookId = (p: Person, list: readonly Person[]) => (p.home < 0 ? `visitor-${p.id}` : `home-${p.home}/${list.filter((q) => q.home === p.home).indexOf(p)}`);
void SITE;
