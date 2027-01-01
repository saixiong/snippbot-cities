/** What the floating city's page is given. The Python side is `server/cities/skerry.py`, `skerry_life.py`. */
import type { FloorKind } from "./floors";

export type Plant = "moonbean" | "cloudberry" | "skyroot";
export interface Bed {
  plant: Plant;
  by: string;
  grown: number;
  wet: number;
}
export interface SkyAction {
  id: string;
  name: string;
  what: string;
  /** one of these goes with it */
  items: string[];
  /** or a line of text does */
  words: boolean;
}
export interface SkyPlace {
  id: string;
  name: string;
  what: string;
  /** how it stands, in words written by code */
  now: string;
  /** the last things told of it, the newest first */
  past: SkyEvent[];
  actions: SkyAction[];
  together: { id: string; name: string; what: string }[];
}
export interface SkyPerson {
  id: string;
  name: string;
  job: string;
  look: "plain" | "bun" | "long";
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
export interface SkyBusiness {
  /** shut: it waits for a new keeper. closed: it isn't its hour. */
  is: "home" | "open" | "closed" | "shut" | "broken";
  people: number;
  silver: number;
  /** 0 to 100; from 90 on nobody can work in it */
  worn: number;
  /** how many households work there */
  hands: number;
  stock: string;
  /** where a home's people work: a building, "terraces", or nothing for what isn't a home */
  job: string;
  today: string;
  before: string;
}
/** One day of the city, or how it stands now. */
export interface SkyDay {
  day: number;
  people: number;
  silver: number;
  chest: number;
  goods: number;
  food: number;
  oil: number;
  content: number;
  open: number;
  busy: number;
  trading: number;
  meals: number;
}
export interface SkyDoing {
  now: Omit<SkyDay, "day">;
  days: SkyDay[];
  rooms: Record<string, number>;
  built: Record<string, number>;
  building: string;
}
export interface SkyVisitor {
  id: string;
  name: string;
  at: string;
  carries: string[];
  owes: number;
}
export interface SkyEvent {
  id: number;
  hour: number;
  who: string[];
  place: string;
  action: string;
  told: string;
  changes: [string, string | number, string | number][];
}
export interface SkyLine {
  who: string;
  text: string;
  /** a set answer, because the model's own couldn't be used */
  stock: number;
}
export interface SkyTalk {
  id: number;
  a: string;
  b: string;
  place: string;
  hour: number;
  lines: SkyLine[];
}
export interface SkyMoment {
  id: number;
  who: string;
  hour: number;
  data: {
    mood: string;
    inner: string;
    choice: string;
    journal: string;
    topic: string;
    failed: string;
    steps: { tool: string; ok: boolean; text: string }[];
  };
}
/** The sky over the city. Storm and snow are the bad ones. */
export type SkyWeather = "clear" | "cloud" | "rain" | "storm" | "snow";
/** Somebody with a tie to a building or a place, by the city's own books. */
export interface SkyTied {
  id: string;
  name: string;
  tie: "owns" | "keeps" | "works" | "lives" | "visits";
  what: string;
  /** whether they are in there now */
  here: boolean;
  /** the building they live in, when it is another one */
  home?: string;
  /** one of the named citizens, with a page of their own */
  citizen?: boolean;
}
/** What somebody asked to be made different in a building. The Python side is `server/cities/skerry_rooms.py`. */
export interface SkyMade {
  /** rooms added under its roof, the lowest first */
  rooms: { id: string; name: string; kind: FloorKind }[];
  /** by floor, counted from 0 */
  floors: Record<
    number,
    {
      kind?: FloorKind;
      wall?: string;
      base?: "planks" | "tiles" | "grass" | "stone";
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
/** A building or a place from the inside. The Python side is `server/cities/skerry_folk.py`. */
export interface SkyInside {
  id: string;
  name: string;
  /** what it is: a bakery, a home; "place" for the twenty */
  kind: string;
  /** what the city's rules take it for; for a place its own id */
  role: string;
  /** what it makes or does */
  what: string;
  now: string;
  owner: string;
  people: SkyTied[];
  made?: SkyMade;
}
export interface SkyState {
  name: string;
  about: string;
  /** hours since the first midnight */
  hour: number;
  raining: boolean;
  weather: SkyWeather;
  /** the force field of the Stormglass, and how much is left in it, 0 to 100 */
  field: { on: boolean; charge: number };
  /** the weather and the field in words */
  sky: string;
  /** the weather some hours ahead */
  coming: { in: number; is: SkyWeather }[];
  /** whether time goes by itself */
  running: boolean;
  /** of the buildings that `at` and `news` speak of */
  names: Record<string, string>;
  doing: SkyDoing;
  buildings: Record<string, SkyBusiness>;
  city: {
    water: number;
    engine: number;
    heading: string;
    scrap: number;
    pot: number;
    lanterns: number;
    suppers: number;
    beds: (Bed | null)[];
    lines: { who: string; text: string }[];
    tea: number;
    curios: Record<string, number>;
    heat: number;
    larder: number;
    dined: number;
    storm: number;
    wound: number;
  };
  places: SkyPlace[];
  people: SkyPerson[];
  visitors: SkyVisitor[];
  /** what visitors did */
  record: SkyEvent[];
  /** what citizens and the city did by themselves, the newest few hundred: each place has its own */
  news: SkyEvent[];
  talks: SkyTalk[];
  moments: SkyMoment[];
  /** what somebody had changed. A recording has none. */
  made?: SkyChanges;
  /** goes up with every change that was asked for; what is on the screen is told with it. A recording has none. */
  changes?: number;
}
/** The changes to the city that were asked for: how many rooms each building has more, and the log. */
export interface SkyChanges {
  rooms: Record<string, number>;
  /** the hour it is lit as, or its own */
  light: number | null;
  /** the newest first; that one is undone first */
  log: { n: number; hour: number; where: string; text: string }[];
}
/** What is on the screen now, in words: for whoever is asked about it and can't see it. */
export interface SkySeen {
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
  /** what one looks through, if it is the train, the balloon or the observatory */
  from: "train" | "balloon" | "observatory" | null;
}
export interface SkyAnswer {
  ok: boolean;
  text: string;
  state: SkyState;
}
export interface SkySaid {
  who: "you" | "agent";
  text: string;
  /** what it changed, in words */
  did?: string[];
  error?: string;
}
export interface SkyChatState {
  /** whether a Snippbot is connected */
  on: boolean;
  lines?: SkySaid[];
  /** an answer is still being written */
  busy?: boolean;
  /** its model can look at a picture of the screen */
  sees?: boolean;
}
/** A piece of an answer: that the message arrived, words, a change that was made, why it broke off, or its end. */
export type SkyPiece =
  | { t: "kept" }
  | { t: "text"; text: string }
  | { t: "did" }
  | { t: "error"; text: string }
  | { t: "end" };
export interface SkyClient {
  /** A recording: one can look and let time pass, but not use a place. */
  tour?: boolean;
  state(signal?: AbortSignal): Promise<SkyState>;
  /** The person at the screen does something at a place. */
  act(place: string, action: string, item: string): Promise<SkyAnswer>;
  /** Who and what is in a building or a place. */
  inside(id: string, signal?: AbortSignal): Promise<SkyInside>;
  /** Lets hours go by. */
  wait(hours: number): Promise<SkyAnswer>;
  /** Lets time go by itself, or stops it. A recording has no clock. */
  run?(on: boolean): Promise<SkyAnswer>;
  /** Makes something different in the city, as `skerry_rooms.py` has it: {"do": "undo"}, for one. */
  change?(order: { do: string } & Record<string, unknown>): Promise<SkyAnswer>;
  /** The talk with an agent of a Snippbot, when the server has one. */
  chat?(signal?: AbortSignal): Promise<SkyChatState>;
  /** Says something to it, with what is on the screen. The answer comes piece by piece. */
  say?(
    text: string,
    seen: SkySeen,
    shot: string,
    on: (piece: SkyPiece) => void, signal?: AbortSignal,
  ): Promise<void>;
  /** What is on the screen now, for the agent to look at again after a change. */
  look?(seen: SkySeen): Promise<void>;
  /** Back to how the recorded run left it. */
  reset(): Promise<SkyAnswer>;
}
