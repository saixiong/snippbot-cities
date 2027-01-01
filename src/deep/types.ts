/** What the page of the underground city is given. The Python side is `server/cities/deep*.py`. Change both together. */
import type { FloorKind, Role } from "./floors";
import type { Folk } from "./stone";

/** Who can be met: the four peoples who live here, and the two who visit. */
export type People = Folk | "human" | "dwarf";

/** The mountain has moods instead of weather. All but calm are bad ones. */
export type DeepMood = "calm" | "surge" | "ash" | "gas" | "quake" | "closed";

export interface DeepAction {
  id: string;
  name: string;
  what: string;
  /** one of these goes with it */
  items: string[];
  /** or a line of text does */
  words: boolean;
}
export interface DeepEvent {
  id: number;
  hour: number;
  who: string[];
  place: string;
  action: string;
  told: string;
  changes: [string, string | number, string | number][];
}
export interface DeepPlace {
  id: string;
  name: string;
  what: string;
  /** how it stands, in words written by code */
  now: string;
  /** the last things told of it, the newest first */
  past: DeepEvent[];
  actions: DeepAction[];
  together: { id: string; name: string; what: string }[];
}
/** One contraption of the lava's way, as the rules have it. Drawing and rules use the same ids. */
export interface DeepMachine {
  /** what it does for the city, in a few words */
  job: string;
  /** somebody shut it */
  shut: boolean;
  /** 0 to 100; at 100 it breaks and stands still */
  worn: number;
  /** 0 to 100: how much of the lava it needs gets to it */
  heat: number;
  /** whether it works now, and if not, why */
  runs: boolean;
  why: string;
}
export interface DeepPerson {
  id: string;
  name: string;
  folk: People;
  job: string;
  traits: string;
  /** what they never say; no model is told it either */
  hides?: string;
  history: string;
  drive: string;
  skills: string;
  work: string;
  start: number;
  end: number;
  /** a place, or a building they went to */
  at: string;
  carries: string[];
}
/** What a building's trade is doing, worked out by the city's rules. */
export interface DeepBusiness {
  /** cold: its lava or its shaft stands still. shut: it waits for a new keeper. closed: it isn't its hour. */
  is: "home" | "open" | "closed" | "shut" | "broken" | "cold";
  people: number;
  coin: number;
  /** 0 to 100; from 90 on nobody can work in it */
  worn: number;
  hands: number;
  stock: string;
  /** where a home's people work: a building or a place */
  job: string;
  today: string;
  before: string;
}
/** One day of the city, or how it stands now. */
export interface DeepDay {
  day: number;
  people: number;
  coin: number;
  chest: number;
  ore: number;
  metal: number;
  parts: number;
  goods: number;
  food: number;
  air: number;
  lava: number;
  content: number;
  open: number;
  busy: number;
  trading: number;
  meals: number;
}
export interface DeepDoing {
  now: Omit<DeepDay, "day">;
  days: DeepDay[];
  /** by role: how many live in such houses, and under "<role> houses" how many there are */
  roles: Record<string, number>;
}
export interface DeepVisitor {
  id: string;
  name: string;
  folk: People;
  at: string;
  carries: string[];
  owes: number;
}
export interface DeepLine {
  who: string;
  text: string;
  /** a set answer, because the model's own couldn't be used */
  stock: number;
}
export interface DeepTalk {
  id: number;
  a: string;
  b: string;
  place: string;
  hour: number;
  lines: DeepLine[];
}
/** A ship that comes down through the hole. */
export interface DeepShip {
  id: string;
  name: string;
  /** hours since the first midnight */
  lands: number;
  leaves: number;
  brings: string;
  takes: string;
  /** turned back, because the hole was closed */
  off: boolean;
}
/** Somebody with a tie to a building or a place, by the city's own books. */
export interface DeepTied {
  id: string;
  name: string;
  folk: People;
  tie: "owns" | "keeps" | "works" | "lives" | "visits";
  what: string;
  /** whether they are in there now */
  here: boolean;
  /** the building they live in, when it is another one */
  home?: string;
  /** one of the named citizens, with a page of their own */
  citizen?: boolean;
}
/** What somebody asked to be made different in a building. The Python side is `server/cities/deep_rooms.py`. */
export interface DeepMade {
  /** rooms added under its roof, the lowest first */
  rooms: { id: string; name: string; kind: FloorKind }[];
  /** by floor, counted from 0 */
  floors: Record<
    number,
    {
      kind?: FloorKind;
      wall?: string;
      base?: "planks" | "slabs" | "plates" | "hides";
      light?: number;
      /** what was taken away: "*" is all of it, "chair:2" the first two chairs */
      gone?: string[];
      more?: {
        id: string;
        what: string;
        colour?: string;
        x?: number;
        z?: number;
      }[];
    }
  >;
}
/** A building or a place from the inside. The Python side is `server/cities/deep_folk.py`. */
export interface DeepInside {
  id: string;
  name: string;
  /** what it is: a bakery, a home; "place" for the twenty-five */
  kind: string;
  /** what the city's rules take it for; for a place its own id */
  role: Role | string;
  /** what it makes or does */
  what: string;
  now: string;
  owner: string;
  people: DeepTied[];
  /** how many there are in all, when `people` has only the first of them */
  ties?: number;
  made?: DeepMade;
}
export interface DeepState {
  name: string;
  about: string;
  /** hours since the first midnight */
  hour: number;
  mood: DeepMood;
  /** the mood, the air and the lava in words */
  sky: string;
  /** what the great clock expects, some hours ahead. Nothing while it stands still */
  coming: { in: number; is: DeepMood }[];
  /** whether time goes by itself */
  running: boolean;
  /** of the buildings and the regular guests that `at`, `news` and `talks` speak of */
  names: Record<string, string>;
  /** by the id of their place */
  machines: Record<string, DeepMachine>;
  /** what stands still now, shut by somebody or broken: ids of places, and of the three catchers in `lava.ts` */
  still: string[];
  /** the catchers are turned half out of the fall, so everything gets less lava */
  choked: boolean;
  ships: DeepShip[];
  doing: DeepDoing;
  buildings: Record<string, DeepBusiness>;
  places: DeepPlace[];
  people: DeepPerson[];
  visitors: DeepVisitor[];
  /** what visitors did */
  record: DeepEvent[];
  /** what citizens and the city did by themselves, the newest few hundred */
  news: DeepEvent[];
  talks: DeepTalk[];
  /** what somebody had changed. A recording has none. */
  made?: DeepChanges;
  /** goes up with every change that was asked for; what is on the screen is told with it. A recording has none. */
  changes?: number;
}
/** The changes to the city that were asked for: how many rooms each building has more, and the log. */
export interface DeepChanges {
  rooms: Record<string, number>;
  /** the hour it is lit as, or its own */
  light: number | null;
  /** the newest first; that one is undone first */
  log: { n: number; hour: number; where: string; text: string }[];
}
/** What is on the screen now, in words: for whoever is asked about it and can't see it. */
export interface DeepSeen {
  what: "city" | "outside" | "inside";
  /** the building or place shown by itself, or that was picked in the city */
  id: string;
  /** the floor looked at, counted from 0, or all of them */
  floor: number | "all";
  floors: {
    name: string;
    use: string;
    rooms: string[];
    /** what stands there, with how many of it */
    things: string[];
    people: { name: string; does: string; out: boolean }[];
  }[];
  /** the names of buildings and places written on the picture of the city */
  near: string[];
  /** the light it is seen in, an hour of the day */
  light: number;
  /** the last change that is drawn */
  changes?: number;
  /** what one rides on or follows, if anything */
  from: "lift" | "cart" | "ship" | "lava" | null;
}
export interface DeepAnswer {
  ok: boolean;
  text: string;
  state: DeepState;
}
export interface DeepSaid {
  who: "you" | "agent";
  text: string;
  /** what it changed, in words */
  did?: string[];
  error?: string;
}
export interface DeepChatState {
  /** whether a Snippbot is connected */
  on: boolean;
  lines?: DeepSaid[];
  /** an answer is still being written */
  busy?: boolean;
  /** its model can look at a picture of the screen */
  sees?: boolean;
}
/** A piece of an answer: that the message arrived, words, a change that was made, why it broke off, or its end. */
export type DeepPiece =
  | { t: "kept" }
  | { t: "text"; text: string }
  | { t: "did" }
  | { t: "error"; text: string }
  | { t: "end" };
export interface DeepClient {
  /** A recording: one can look and let time pass, but not use a place. */
  tour?: boolean;
  state(signal?: AbortSignal): Promise<DeepState>;
  /** The person at the screen does something at a place. */
  act(place: string, action: string, item: string): Promise<DeepAnswer>;
  /** Who and what is in a building or a place. */
  inside(id: string, signal?: AbortSignal): Promise<DeepInside>;
  /** Lets hours go by. */
  wait(hours: number): Promise<DeepAnswer>;
  /** Lets time go by itself, or stops it. A recording has no clock. */
  run?(on: boolean): Promise<DeepAnswer>;
  /** Makes something different in the city, as `deep_rooms.py` has it: {"do": "undo"}, for one. */
  change?(order: { do: string } & Record<string, unknown>): Promise<DeepAnswer>;
  /** The talk with an agent of a Snippbot, when the server has one. */
  chat?(signal?: AbortSignal): Promise<DeepChatState>;
  /** Says something to it, with what is on the screen. The answer comes piece by piece. */
  say?(
    text: string,
    seen: DeepSeen,
    shot: string,
    on: (piece: DeepPiece) => void, signal?: AbortSignal,
  ): Promise<void>;
  /** What is on the screen now, for the agent to look at again after a change. */
  look?(seen: DeepSeen): Promise<void>;
  /** Back to how the recorded run left it. */
  reset(): Promise<DeepAnswer>;
}
