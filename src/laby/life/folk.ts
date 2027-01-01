/**
 * Everybody who lives in a home, by kindred, age and craft, and the named citizens with a home, a craft, a shift,
 * friends, a debt and a grudge. All from the homes and one hash, so the same person is the same everywhere.
 */
import { dice, seedOf } from "../base";
import { HOMES, type Home } from "../homes";
import type { Kindred } from "../plan";
import { BODY, BRIGHT, SKINS, WEAR, type Load } from "./kin";

export type Age = "child" | "grown" | "old";
export interface Person {
  id: number;
  kin: Kindred;
  age: Age;
  /** the home it sleeps in, by its number in HOMES; -1 for a visitor at a guest house */
  home: number;
  craft: string;
  shift: "day" | "night";
  /** units per clock hour */
  speed: number;
  /** which side of a way it keeps to, -1 to 1 */
  side: number;
  size: number;
  look: { skin: string; wear: string; bright: string; hair: string };
  seed: number;
  card?: Card;
  /** a stranger, lent a wick */
  lost?: boolean;
}
export interface Card {
  name: string;
  /** who of the named they like, by person id */
  friends: number[];
  grudge: { with: number; why: string };
  debt: { to: number; what: string };
  line: string;
}

const CRAFTS: Record<Kindred, [string, number][]> = {
  bole: [["grower", 0.3], ["carver", 0.16], ["teacher", 0.1], ["mazekeeper", 0.14], ["skimmer", 0.1], ["trader", 0.1], ["host", 0.1]],
  cap: [["cook", 0.34], ["bathkeeper", 0.2], ["healer", 0.12], ["trader", 0.14], ["player", 0.1], ["host", 0.1]],
  reed: [["fisher", 0.36], ["tender", 0.2], ["keeper", 0.12], ["skimmer", 0.12], ["trader", 0.1], ["healer", 0.1]],
  skein: [["weaver", 0.32], ["messenger", 0.26], ["companion", 0.14], ["player", 0.12], ["trader", 0.16]],
};
/** What the night shift can do: the rest sleeps by day. */
export const NIGHT_CRAFTS = new Set(["cook", "trader", "player", "keeper", "healer", "tender", "fisher", "mazekeeper", "skimmer", "weaver", "companion", "bathkeeper", "host", "messenger"]);
const pick = (list: [string, number][], r: number) => {
  let s = 0;
  for (const [c, w] of list) if (r < (s += w)) return c;
  return list[list.length - 1][0];
};
/** What one carries to work. */
export const TOOL: Record<string, Load> = {
  grower: "twine", carver: "bundle", teacher: "scroll", mazekeeper: "wick", skimmer: "net", trader: "basket", host: "basket",
  cook: "basket", bathkeeper: "bundle", healer: "bundle", player: "bundle", fisher: "rod", tender: "brush", keeper: "rope",
  weaver: "rope", messenger: "scroll", companion: "flower", ferrier: "pole-long", child: "none", elder: "none", visitor: "wick",
};

export const PEOPLE: Person[] = [];
const make = (home: number, kin: Kindred, k: number, h?: Home): Person => {
  const id = PEOPLE.length;
  const seed = (h ? h.seed * 13 + k * 7 : 9001 + k * 17) % 99991;
  const r = (q: number) => dice(seed * 1.3 + q * 7.7);
  const age: Age = k >= 2 && r(1) < 0.3 ? "child" : r(2) < 0.13 ? "old" : "grown";
  const craft = age === "child" ? "child" : age === "old" ? "elder" : pick(CRAFTS[kin], r(3));
  const night = age === "grown" && NIGHT_CRAFTS.has(craft) && r(4) < 0.62;
  const b = BODY[kin];
  const size = age === "child" ? 0.6 + r(5) * 0.08 : (age === "old" ? 0.95 : 1) * (0.93 + r(5) * 0.14);
  return {
    id,
    kin,
    age,
    home,
    craft,
    shift: night ? "night" : "day",
    speed: b.speed * (age === "child" ? 0.82 : age === "old" ? 0.62 : 1) * (0.9 + r(6) * 0.2),
    // keeping to one side, but on the trodden middle that is drawn
    side: (r(7) - 0.5) * 1.1,
    size,
    look: {
      skin: SKINS[Math.floor(r(8) * SKINS.length)],
      wear: WEAR[kin][Math.floor(r(9) * WEAR[kin].length)],
      bright: BRIGHT[Math.floor(r(10) * BRIGHT.length)],
      hair: ["#1c120c", "#2a1a10", "#3b2a1a", "#4a3a2a", "#d8d0c0", "#5a2e1c"][age === "old" ? 4 : Math.floor(r(11) * 6) === 4 ? 0 : Math.floor(r(11) * 6)],
    },
    seed,
  };
};
for (const [i, h] of HOMES.entries()) {
  // A family to each home: more on more floors, and a hollow holds a big one.
  const n = Math.max(2, Math.min(6, h.floors.length + (h.form === "hollow" ? 2 : 1) - (h.form === "tent" || h.form === "nest" ? 1 : 0)));
  for (let k = 0; k < n; k++) PEOPLE.push(make(i, h.kindred, k, h));
}
/** Strangers: lodged at the guest houses of Elsewhere, lent a wick, and lost on purpose. */
export const VISITORS = 36;
for (let k = 0; k < VISITORS; k++) {
  const kin = (["bole", "cap", "reed", "skein"] as Kindred[])[k % 4];
  const p = make(-1, kin, k);
  Object.assign(p, { age: "grown", craft: "visitor", shift: k % 3 === 0 ? "night" : "day", lost: true, speed: BODY[kin].speed * 0.8 });
  PEOPLE.push(p);
}

// ── named citizens ───────────────────────────────────────────────────
const FIRST = ["Ta", "Mo", "Ilo", "Ke", "Su", "Wen", "Ama", "Ro", "Ny", "Ish", "Ba", "Lu", "Oke", "Tiv", "Ere", "Hal", "Pim", "Ude", "Sor", "Fen"];
const SECOND = ["mu", "lin", "wé", "ro", "sha", "di", "kel", "ba", "nu", "rin", "té", "lo", "vi", "pa", "su", "nder", "ra", "wo"];
const nameOf = (s: number) => {
  const a = FIRST[Math.floor(dice(s) * FIRST.length)];
  const b = SECOND[Math.floor(dice(s + 0.5) * SECOND.length)];
  const c = dice(s + 0.9) < 0.3 ? SECOND[Math.floor(dice(s + 1.3) * SECOND.length)] : "";
  return a + b + c;
};
const GRUDGES = [
  "over whose shade the afternoon bench is in",
  "about the proper way to fold a leaf",
  "since a game of skirl that one of them won by sitting on the ball",
  "over a soup that was overcooked on purpose, or not",
  "for a song sung at the Kindling in the wrong note",
  "about a vine one trained across the other's window",
  "over a rumor about a moth",
  "for a knot that was untied before it was earned",
];
const DEBTS = [
  "a basket of dye",
  "three evenings of rocking a cradle",
  "a mended net",
  "a jar of the green honey",
  "help asking a branch to grow a step",
  "a song at a wedding",
  "a ride on a moth on her day off",
  "soup carried across the long bridge in the rain",
];
const LINES: Record<string, string> = {
  grower: "Asks branches for houses and waits decades for the answer.",
  carver: "Carves only what fell, and asks the tree anyway.",
  teacher: "Teaches the maze with the children's eyes shut.",
  mazekeeper: "Stands where the ways part and points strangers somewhere better.",
  skimmer: "Keeps the glim channels clear of petals.",
  trader: "Has a long cord and a short temper.",
  host: "Keeps beds for the lost and tells them they are not.",
  cook: "Cooks for a hundred hands and complains about every one.",
  bathkeeper: "Knows each bath's scent by the color of the steam.",
  healer: "Sits with the patient while the Mending Hollow closes.",
  player: "Plays on instruments that are still growing.",
  fisher: "Has nearly landed Uncle four times.",
  tender: "Rests a palm on the roots that drink and feels the Thirst.",
  keeper: "Keeps the machines of the arms fed and honest.",
  weaver: "Weaves silk asked for in the morning.",
  messenger: "Runs leaves across the city faster than gossip.",
  companion: "Has a moth who chose her, and a day off when it wants one.",
};
/** Twelve of each kindred, grown-ups spread over the city. */
export const NAMED: number[] = [];
{
  const by: Record<Kindred, Person[]> = { bole: [], cap: [], reed: [], skein: [] };
  for (const p of PEOPLE) if (p.age === "grown" && !p.lost) by[p.kin].push(p);
  for (const kin of ["bole", "cap", "reed", "skein"] as Kindred[]) {
    const list = by[kin];
    for (let k = 0; k < 12; k++) NAMED.push(list[Math.floor(((k + 0.5) / 12) * list.length)].id);
  }
  const N = NAMED.length;
  NAMED.forEach((id, i) => {
    const p = PEOPLE[id];
    const s = seedOf(`named-${i}`);
    p.card = {
      name: nameOf(s),
      friends: [NAMED[(i + 1 + Math.floor(dice(s + 2) * 5)) % N], NAMED[(i + 7 + Math.floor(dice(s + 3) * 9)) % N]],
      grudge: { with: NAMED[(i + N / 2 + Math.floor(dice(s + 4) * 3)) % N], why: GRUDGES[Math.floor(dice(s + 5) * GRUDGES.length)] },
      debt: { to: NAMED[(i + 3 + Math.floor(dice(s + 6) * 11)) % N], what: DEBTS[Math.floor(dice(s + 7) * DEBTS.length)] },
      line: LINES[p.craft] ?? "",
    };
  });
}
export const nameOfPerson = (p: Person) => p.card?.name ?? `${p.kin === "bole" ? "a Bole" : p.kin === "cap" ? "a Cap" : p.kin === "reed" ? "a Reed" : "a Skein"} ${p.age === "child" ? "child" : p.age === "old" ? "elder" : p.craft}`;
