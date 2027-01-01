/**
 * The one place where the rooms meet the bodies of `folk/`: which act of a body each deed is, and how high the
 * seat, the bed or the work is for it. Heights are in room units, which indoors are the bodies' world units
 * (`roomPose` at `INDOORS`). Where `at` is, is the bodies' rule: the floor under somebody who stands, sits or lies;
 * the hips of a fairy who perches on an edge; the toes of a fairy in the air.
 */
import { roomPose, sizeOf } from "../folk/bodies";
import { blend, type Pose } from "../folk/body";
import type { Look } from "../folk/look";
import { INDOORS, type Act, type Hold } from "../folk/types";
import type { Deed, Prop } from "./uses";

export type { Pose };
export { blend, sizeOf };
export const SIZE = INDOORS;
/** How the body is at a spot: on its feet, sitting, lying, on an edge, on a top it sits on, or in the air. */
export type Rest = "stand" | "sit" | "lie" | "edge" | "top" | "air";
const STANDING: Record<Deed, Act> = {
  stir: "stir",
  knead: "knead",
  chop: "knead",
  pour: "pour",
  serve: "serve",
  eat: "drink",
  drink: "drink",
  stoke: "stoke",
  read: "read",
  write: "write",
  weigh: "weigh",
  count: "write",
  sort: "pack",
  wind: "wind",
  tune: "tune",
  sew: "write",
  wash: "wash",
  polish: "polish",
  sweep: "sweep",
  dust: "polish",
  water: "water",
  hammer: "hammer",
  crank: "crank",
  pull: "pull",
  grind: "crank",
  paint: "polish",
  peer: "peer",
  pack: "pack",
  take: "take",
  fold: "pack",
  hang: "take",
  mend: "polish",
  tend: "give",
  teach: "teach",
  listen: "listen",
  play: "play",
  sing: "sing",
  talk: "talk",
  laugh: "laugh",
  pay: "give",
  game: "point",
  soak: "stand",
  sleep: "stand",
  doze: "idle",
  lounge: "idle",
  idle: "idle",
  hover: "idle",
  perch: "idle",
};
const SITTING: Partial<Record<Deed, Act>> = {
  listen: "sit",
  write: "study",
  read: "study",
  count: "study",
  eat: "eat",
  drink: "cup",
  game: "tinker",
  sew: "sew",
  lounge: "lounge",
  doze: "doze",
  talk: "chuckle",
  laugh: "chuckle",
  play: "play_keys",
  mend: "tinker",
  sort: "tinker",
  polish: "tinker",
  perch: "sit",
};
/** What is played at which thing. */
const PLAYED: Record<string, Act> = { harp: "play_harp", stage: "play_lute", piano: "play" };
/** The act of the body for a deed, there. */
export function actOf(deed: Deed, rest: Rest, thing?: string): Act {
  if (rest === "lie") return "sleep";
  if (rest === "air") return "hover";
  if (rest === "edge") return "perch";
  if (deed === "play" && rest === "stand" && thing && PLAYED[thing]) return PLAYED[thing];
  if (rest === "sit" || rest === "top") return SITTING[deed] ?? "sit";
  return STANDING[deed];
}
/** The pose: `high` and `far` of the work, `seat` of the seat or the bed, all over the floor under them. */
export function poseOf(
  look: Look,
  deed: Deed,
  t: number,
  rest: Rest,
  o: { high?: number; far?: number; seat?: number; thing?: string } = {},
): Pose {
  const act = actOf(deed, rest, o.thing);
  const seat = rest === "top" ? 0.02 : o.seat;
  return roomPose(look, { kind: "do", act, t, high: o.high, far: o.far, seat }, SIZE);
}
export const walkOf = (look: Look, walked: number, holds: Prop | null) =>
  roomPose(look, { kind: "walk", walked, hold: holdOf(holds) }, SIZE);
export const flyOf = (look: Look, t: number, speed: number, climb: number, holds: Prop | null) =>
  roomPose(look, { kind: "fly", t, speed, climb, hold: holdOf(holds) }, SIZE);
const holdOf = (p: Prop | null): Hold =>
  !p ? null : p === "mug" || p === "book" || p === "cup" || p === "key" ? "one" : "arms";
