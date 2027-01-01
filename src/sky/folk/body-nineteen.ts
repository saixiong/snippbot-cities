/**
 * What the nineteen do at their places, each by their trade and history: Mott stirs and kneads, Bramwick turns
 * the lift's crank, Isaura winds the orrery, Pim kneels in the beds. A few steps between two things to do, and a
 * talk when they speak. Nobody waves at nothing and nobody holds a phone (PEOPLE.md 5). Only sums.
 */
import { blend, type Pose } from "./body";
import { streetPose } from "./bodies";
import type { Look } from "./look";
import type { Act, Prop } from "./types";

/** Their work: acts in turn, each with what is in the hands. */
export const WORK: Record<string, readonly (readonly [Act, Prop | null])[]> = {
  // Lift keeper, once a bridge guard below: knots, weights, and telling who is homesick.
  bramwick: [["crank", null], ["point", null], ["talk", null], ["weigh", "key"]],
  // Rainkeeper, who judges the cistern's depth by its echo.
  ysolde: [["listen", null], ["peer", null], ["write", "quill"], ["weigh", "jar"]],
  // Gardener, who sings to the seedlings and trusts beans.
  pim: [["kneel", null], ["water", "can"], ["sing", null], ["prune", "shears"], ["dig", null]],
  // Seed librarian: labels, handwriting, remembering debts.
  corvane: [["read", "book"], ["write", "quill"], ["give", "letter"], ["peer", null]],
  // Cook who saved the stove and not the barge.
  mott: [["stir", "ladle"], ["knead", null], ["pour", "jug"], ["laugh", null]],
  // Tinker who took a clock apart at six: gears, guesses, making do.
  tamsin: [["hammer", "hammer"], ["tune", "spanner"], ["peer", null], ["polish", "cloth"]],
  // Engine warden who wakes when its beat changes: hearing trouble early, oil, waiting.
  aldous: [["listen", null], ["pour", "oilcan"], ["polish", "cloth"], ["peer", null]],
  // Sky reader: clouds, wind, staying up late.
  linnet: [["look_up", null], ["peer", "spyglass"], ["write", "quill"], ["point", null]],
  // Keeper of the tree, who reads every line hung on it.
  oona: [["read", "scroll"], ["look_up", null], ["pluck", null], ["listen", null]],
  // Tea keeper, who pours from a great height.
  hollis: [["pour", "jug"], ["stir", "ladle"], ["listen", null], ["give", "cup"]],
  // Dealer in oddments: haggling, polishing, tall tales about small things.
  marrow: [["polish", "cloth"], ["hawk", null], ["give", "parcel"], ["talk", null]],
  // Keeper of the orrery, the first of six lifetimes to ask who built it.
  isaura: [["crank", null], ["peer", "spyglass"], ["teach", null], ["write", "quill"]],
  // Bath keeper: water, towels, knowing when not to ask.
  nerida: [["give", "cloth"], ["pour", "jug"], ["sweep", "broom"], ["listen", null]],
  // Stoker and organist, who heard that a pipe was nearly a G.
  brom: [["stoke", "poker"], ["tune", null], ["sing", null], ["listen", null]],
  // Host of nine floors, who now carries only the list.
  celestine: [["read", "scroll"], ["bow", null], ["write", "quill"], ["talk", null]],
  // Upside-down cook: balance, knives, sauces that hold on.
  dorian: [["stir", "ladle"], ["pour", "jug"], ["knead", null]],
  // Driver of the Thunderfoot, who caught the storm in a jam jar.
  wystan: [["crank", null], ["peer", "jar"], ["look_up", null], ["point", null]],
  // Head of Argent Court: introductions, gardens, seeing through flattery.
  philippa: [["bow", null], ["talk", null], ["prune", "shears"], ["admire", null]],
  // Castellan: keys, ceremony, counting steps.
  ambrose: [["bow", null], ["weigh", "key"], ["point", null], ["look_up", null]],
};
export const PLAIN: readonly (readonly [Act, Prop | null])[] = [["talk", null], ["point", null], ["listen", null]];
/** Away from their own place, on an errand at somebody's door: they ask, give, take and talk, not work there. */
export const AWAY: readonly (readonly [Act, Prop | null])[] = [["talk", null], ["give", null], ["listen", null], ["take", null]];

const dice = (n: number) => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};
const soft = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/** What is done facing the place itself (its stove, crank, beds, pool), not the people before it. */
const AT_PLACE = new Set<Act>([
  ...(["crank", "stoke", "tune", "stir", "knead", "pour", "hammer", "polish", "water", "prune"] as const),
  ...(["kneel", "dig", "sweep", "weigh", "peer", "pluck", "read"] as const),
]);

/**
 * Lunch at the kitchen at one, standing in the street before it (there is no seat there): bread taken at its
 * window, a mug, talk and laughter with the others. Nothing done sitting: there is nothing to sit on.
 */
export const TABLE: readonly (readonly [Act, Prop | null])[] = [
  ...([["take", "bread"], ["talk", null], ["drink", "mug"], ["laugh", null], ["listen", null]] as const),
];
/**
 * Where one of the nineteen is by their place and how they stand, `t` seconds into their day there. `toPlace` is
 * how far they are turned to the place (1) rather than out to the street (0): it turns while they step.
 */
export function nineteenAt(id: string, look: Look, t: number, talks: boolean, away: boolean | string = false) {
  const work = away === "kitchen" ? TABLE : away ? AWAY : (WORK[id] ?? PLAIN);
  const seed = look.seed;
  const long = 9 + dice(seed) * 5;
  const way = 1.8;
  const u = t + dice(seed + 9) * 40;
  const nth = Math.floor(u / long);
  const now = u - nth * long;
  const spot = (n: number) => (dice(seed + n * 3.3) - 0.5) * 1.4;
  const [a, b] = [spot(nth), spot(nth + 1)];
  const [act, prop] = talks ? (["talk", null] as const) : work[nth % work.length];
  // At a door on an errand they give and take facing the door.
  const inward = (n: number) => {
    const act = work[n % work.length][0];
    return !talks && (AT_PLACE.has(act) || (away && (act === "give" || act === "take"))) ? 1 : 0;
  };
  // The last seconds of each turn they walk to the next thing to do.
  const f = Math.max(0, (now - (long - way)) / way);
  const go = soft(f);
  const turned = soft(f * 6) * soft((1 - f) * 6);
  const still = streetPose(look, { kind: "do", act, t: now });
  const pose: Pose = turned
    ? blend(still, streetPose(look, { kind: "walk", walked: go * Math.abs(b - a) }), turned)
    : still;
  return {
    act: f ? null : act,
    prop: f ? null : prop,
    off: a + (b - a) * go,
    face: turned * (b > a ? 1 : -1) * (Math.PI / 2),
    toPlace: inward(nth) + (inward(nth + 1) - inward(nth)) * go,
    pose,
  };
}
