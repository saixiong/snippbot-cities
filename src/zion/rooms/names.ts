/**
 * Names of homes and the households in them, made up for an invented people: no real culture's names or words. Pure
 * and seeded by the home's id, so a home has the same family every time and everywhere (rooms, life, rules).
 */
import { dice } from "../base";
import { great, type Calling, type HomeSpec } from "./kinds";

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
};
const pick = <T>(list: readonly T[], n: number) => list[Math.floor(dice(n) * list.length) % list.length];

/** Given names: soft sounds put together, a few short and blunt. */
const START = ["Ar", "Bel", "Cas", "Dov", "Ell", "Fen", "Gar", "Hal", "Ishen", "Jupe", "Kel", "Lio", "Mab", "Nell", "Orr", "Pim", "Quill", "Ros", "Sib", "Tam", "Ulm", "Vess", "Wren", "Yar", "Zef", "Bram", "Cor", "Del", "Em", "Fitch", "Gil", "Hob", "Ivvle", "Jess", "Kip", "Lark", "Mo", "Nim", "Opal", "Pell", "Rook", "Sorrel", "Tib", "Umber", "Vim", "Wick"];
const END = ["", "a", "o", "en", "ie", "is", "et", "wyn", "da", "ric", "ett", "ina", "o", "an", "y", "ash", "ella", "ock", "ue", "ia"];
/** Family names say what a family is known for, as the city's own names do (Old Vermeil, Tamsin the Broad). */
const FAMILY_A = ["Long", "Ash", "Tallow", "Wind", "Knot", "Ember", "Cinder", "Pebble", "Rope", "Hook", "Brow", "Salt", "Quick", "Still", "Fog", "Bell", "Kettle", "Shell", "Plumb", "Ledge", "Red", "High", "Low", "Thimble", "Gale", "Rust", "Copper", "Feather", "Scale", "Spark"];
const FAMILY_B = ["rope", "buckle", "hand", "ward", "stitch", "foot", "whistle", "brow", "kettle", "pan", "ledge", "line", "knot", "bell", "drum", "wing", "spoon", "nest", "weight", "spark", "hide", "thread", "step", "shell", "fall"];
const BYNAMES = ["the Broad", "the Late", "Who Hums", "Twice-Caught", "the Careful", "Halfpenny", "the Loud", "the Unbothered", "Ninefingers", "the Younger", "the Elder", "of the Long Table", "Nobody's Cousin", "the Prompt"];

export const givenName = (n: number) => {
  const s = pick(START, n) + pick(END, n + 0.31);
  return s.charAt(0).toUpperCase() + s.slice(1);
};
export const familyName = (n: number) => pick(FAMILY_A, n) + pick(FAMILY_B, n + 0.57);

/** What each calling works at (section 10): carvers are masons, poise-keepers and judges, and so on. */
export const JOBS: Record<Calling, readonly string[]> = {
  carver: ["mason", "poise-keeper", "judge", "carver of doorways", "stair-cutter", "cistern-keeper"],
  rigger: ["tuner", "bridge-maker", "sailcloth cutter", "rope-walker", "winch-greaser", "knot-reader"],
  wingfolk: ["rider", "trainer", "climber", "hatcher", "roost-sweeper", "courier"],
  kettler: ["cook", "spellwright", "pan-scourer", "egg-turner", "potion bottler", "fryer"],
  fogfolk: ["skiff pilot", "bell-keeper", "fisher", "lamp-trimmer", "horn-blower", "wyrm-feeder"],
};
/** When each works: most by day; fogfolk and some kettlers by night. */
export type Shift = "day" | "night" | "dawn";
export interface Person {
  id: string;
  name: string;
  age: "child" | "adult" | "elder";
  calling: Calling;
  job: string;
  shift: Shift;
  /** the colours of their layered cloth, and how their hair is knotted */
  cloth: [string, string, string];
  skin: string;
  hair: string;
  /** a home's own share of a person's height (children are smaller) */
  size: number;
  /** one of the floor's own two (four in a great place), outside the books: who they are, in a line */
  who?: string;
}
export interface Household {
  home: string;
  name: string;
  family: string;
  people: Person[];
  /** what the household sells or does at home, if anything: a shop on the street floor */
  trade: string;
}

const CLOTH = ["#c8452f", "#e08a2c", "#f2c14e", "#3f6fb0", "#2f8f83", "#8e3b7a", "#d9604c", "#5e8c3a", "#e8d8b0", "#b2462e", "#4b4e9c", "#f09a6a", "#7a2f3f", "#2b6f8f", "#c9a227"];
const SKIN = ["#f1d0b0", "#e2b48c", "#c98e62", "#a86c45", "#8a5434", "#6a3e26", "#d8a57a", "#b97d54"];
const HAIR = ["#1d1410", "#3a2416", "#6b3d1f", "#a5652d", "#d8b06a", "#e8e0d0", "#8a2d1c", "#2a2a2a"];
/** Trades kept at home: a shop on the street floor. Section 5 and 13's crafts, small and daily. */
export const TRADES: Record<Calling, readonly string[]> = {
  carver: ["stone doorbells", "carved figures, re-carved", "plumb lines and weights", "cistern stoppers", "grindstones"],
  rigger: ["rope by the arm", "patches for hides", "pulleys and winches", "pennants", "lifeline braids"],
  wingfolk: ["saddles and seats", "feather brooms", "dragon treats", "courier letters", "hatching straw"],
  kettler: ["fried things", "omelette by the slice", "potions with a waiver", "kettle-drake eggs", "spice twists"],
  fogfolk: ["lanterns", "fog fish, dried", "bells, small", "skiff bladders", "knots from below (copies)"],
};

/** The household of a home. Places get their keepers and workers instead (see `staffOf`). */
export function householdOf(s: HomeSpec): Household {
  const h = hash(s.id) * 1000;
  const family = familyName(h + 1);
  const many = s.place || s.build === "skull" || great(s) ? 0 : Math.max(1, Math.min(7, Math.round(1 + dice(h + 2) * 3 + s.floors * 0.6 + (s.build === "nod" ? 1 : 0))));
  const people: Person[] = [];
  for (let i = 0; i < many; i++) {
    const q = h + 10 + i * 7.3;
    const age: Person["age"] = i < 2 ? (dice(q) < 0.15 ? "elder" : "adult") : dice(q) < 0.55 ? "child" : dice(q + 1) < 0.3 ? "elder" : "adult";
    // One in four of a household works at another calling than the home's owner.
    const calling: Calling = dice(q + 2) < 0.22 ? pick(["carver", "rigger", "wingfolk", "kettler", "fogfolk"] as const, q + 3) : s.owner;
    const job = age === "child" ? "learning" : pick(JOBS[calling], q + 4);
    const shift: Shift = age === "child" ? "day" : calling === "fogfolk" || job === "fryer" || job === "lamp-trimmer" ? (dice(q + 5) < 0.7 ? "night" : "day") : job === "tuner" ? "dawn" : "day";
    const by = dice(q + 6) < 0.12 ? ` ${pick(BYNAMES, q + 7)}` : "";
    people.push({
      ...{ id: `${s.id}/p${i}`, name: `${givenName(q + 8)} ${family}${by}`, age, calling, job, shift },
      cloth: [pick(CLOTH, q + 9), pick(CLOTH, q + 10), pick(CLOTH, q + 11)],
      ...{ skin: pick(SKIN, q + 12), hair: age === "elder" ? pick(["#d8d2c8", "#b8b0a4", "#e8e0d0"], q + 13) : pick(HAIR, q + 13) },
      size: age === "child" ? 0.55 + dice(q + 14) * 0.2 : 0.94 + dice(q + 14) * 0.12,
    });
  }
  const trade = many && dice(h + 3) < 0.38 && s.build !== "hung" ? pick(TRADES[s.owner], h + 4) : "";
  return { home: s.id, name: homeName(s, family, h), family, people, trade };
}

/** A home's name says who keeps it and how it is built. */
function homeName(s: HomeSpec, family: string, h: number) {
  // Places, great tents and the hollow bones are known by their names; the register's other names are working names
  // ("Carver front 4"): the household's own name stands on the door (the city's design, "Names").
  if (s.name && (s.place || great(s) || s.build === "bone" || s.build === "skull" || !/^\w+ [\w ]+ \d+$/.test(s.name))) return s.name;
  const adj = pick(["Crooked", "Quiet", "Windy", "Patched", "Red", "Old", "Lucky", "Narrow", "Singing", "Leaning", "Polite", "Stubborn", "Sooty", "Bright"], h + 20);
  switch (s.build) {
    case "carved":
      return pick([`The ${family} Front`, `${family} Doorway`, `The ${adj} Gallery`, `${family}s' Steps`], h + 21);
    case "leaner":
      return pick([`The ${adj} Lean`, `${family}s' Slant`, `House on the Tilt`, `${family} Shoulder`], h + 21);
    case "nod":
      return pick([`${family}s' Weight`, `The ${adj} Balance`, `${family} Underhang`, `Ballast House ${family}`], h + 21);
    case "hung":
      return pick([`The ${adj} Cabin`, `${family}s' Swing`, `The Hanging ${family}`, `Cabin on the Knot`], h + 21);
    case "tent":
      return pick([`The ${adj} Peak`, `${family}s' Tent`, `Tent of Pennants`, `The ${family} Flap`], h + 21);
    case "kettle":
      return pick([`${family}s' Kettle`, `The ${adj} Pot`, `Kettlehouse ${family}`, `The Steaming ${family}`], h + 21);
    case "bell":
      return pick([`${family}s' Bell`, `The ${adj} Bell`, `Bell at the Line`, `The Muffled ${family}`], h + 21);
    case "rookery":
      return pick([`${family} Rookery`, `The ${adj} Perch`, `Roost of the ${family}s`, `The Scorched Door`], h + 21);
    case "bone":
      return `${family}s' Bone`;
    default:
      return `${family} House`;
  }
}

/** Who works in a place or a great tent, by what it is for; nobody lives there. */
export function staffOf(s: HomeSpec, many: number): Person[] {
  const h = hash(s.id) * 1000 + 50;
  const calling: Calling = s.owner;
  return Array.from({ length: many }, (_, i) => {
    const q = h + i * 5.1;
    const c: Calling = dice(q) < 0.6 ? calling : pick(["carver", "rigger", "wingfolk", "kettler", "fogfolk"] as const, q + 1);
    return {
      ...{ id: `${s.id}/w${i}`, name: `${givenName(q + 2)} ${familyName(q + 3)}`, age: dice(q + 4) < 0.12 ? ("child" as const) : dice(q + 4) < 0.25 ? ("elder" as const) : ("adult" as const), calling: c },
      ...{ job: pick(JOBS[c], q + 5), shift: (dice(q + 6) < 0.25 ? "night" : "day") as Shift },
      cloth: [pick(CLOTH, q + 9), pick(CLOTH, q + 10), pick(CLOTH, q + 11)] as [string, string, string],
      ...{ skin: pick(SKIN, q + 12), hair: pick(HAIR, q + 13), size: dice(q + 4) < 0.12 ? 0.62 : 0.95 + dice(q + 14) * 0.1 },
    };
  });
}
/** Who the floor's own people are: outside the household's books, always in (NPC_GUIDE section 4). */
const KIN_WHO = [
  "Lodges here and pays in mended rope; isn't in the books, because the clerk spelled the name three ways.",
  "A cousin from the far rim who came for one Burning and is still here.",
  "Keeps this floor for the family, and has the only key to the shutters.",
  "An apprentice who sleeps under the bench and works for omelette.",
  "Watches the floor by night; the household forgets to count them at supper.",
  "An aunt by marriage, nobody's sure whose, who knows where everything is.",
  "Rents the corner by the window; pays in lamp oil and gossip.",
  "A fogfolk lodger who prefers the floor to a bed.",
  "Minds the floor while the others are out, and complains about it beautifully.",
  "A retired rider with one good knee and a thousand stories.",
];
const KEEPER_WHO = [
  "Keeps this floor of the place, day and night, in turns with the others.",
  "Sweeps, mends and opens up here; lives in the back.",
  "Sleeps here between shifts; nobody remembers when they were hired.",
  "Is paid by the place to be here whenever it is open, and stays when it isn't.",
];
/** The floor's own people: two on each floor, four on each floor of a great place, always in. */
export function kinOf(s: HomeSpec, floor: number, many: number): Person[] {
  const h = hash(s.id) * 1000 + 300 + floor * 17.3;
  const place = !!(s.place || s.build === "skull" || great(s));
  return Array.from({ length: many }, (_, i) => {
    const q = h + i * 4.7;
    const c: Calling = dice(q) < 0.55 ? s.owner : pick(["carver", "rigger", "wingfolk", "kettler", "fogfolk"] as const, q + 1);
    const age: Person["age"] = dice(q + 2) < 0.18 ? "elder" : "adult";
    return {
      ...{ id: `${s.id}/k${floor}.${i}`, name: `${givenName(q + 3)} ${familyName(q + 4)}`, age, calling: c },
      ...{ job: pick(JOBS[c], q + 5), shift: (i % 2 ? "night" : "day") as Shift },
      cloth: [pick(CLOTH, q + 9), pick(CLOTH, q + 10), pick(CLOTH, q + 11)] as [string, string, string],
      ...{ skin: pick(SKIN, q + 12), hair: age === "elder" ? pick(["#d8d2c8", "#b8b0a4", "#e8e0d0"], q + 13) : pick(HAIR, q + 13), size: 0.94 + dice(q + 14) * 0.12 },
      who: place ? pick(KEEPER_WHO, q + 6) : pick(KIN_WHO, q + 6),
    };
  });
}
/** How many of the floor's own: four in the great places (named places, the great tents, the Skull), else two. */
export const kinMany = (s: HomeSpec) => (s.place || s.build === "skull" || great(s) ? 4 : 2);
export { hash };
