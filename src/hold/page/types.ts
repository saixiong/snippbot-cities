/** What Northhold's page is given. The Python side is `server/northhold_page.py` and `server/cities/northhold*.py`. Change both together. */

export type Weather = "clear" | "cloud" | "snow" | "frost" | "blizzard";
export type Folk = "human" | "dwarf" | "gnome" | "elf";
export type Role =
  | "home" | "tavern" | "inn" | "bakery" | "stall" | "smithy" | "weaver" | "forge" | "cutter" | "merchant"
  | "eatery" | "atelier" | "hall";

export interface HoldAction {
  id: string;
  name: string;
  what: string;
  items: string[];
  words: boolean;
}
export interface HoldEvent {
  id: number;
  hour: number;
  who: string[];
  place: string;
  action: string;
  told: string;
  changes: [string, string | number, string | number][];
}
export interface HoldPlace {
  id: string;
  name: string;
  tier: number;
  what: string;
  now: string;
  past: HoldEvent[];
  actions: HoldAction[];
}
export interface HoldPerson {
  id: string;
  name: string;
  folk: Folk;
  tier: number;
  job: string;
  work: string;
  start: number;
  end: number;
  traits: string;
  history: string;
  drive: string;
  skills: string;
  /** a place, or "home" */
  at: string;
}
export interface HoldBusiness {
  is: "home" | "open" | "closed" | "shut" | "broken";
  role: Role;
  people: number;
  coin: number;
  worn: number;
  hands: number;
  content: number;
  stock: string;
  job: string;
  today: string;
  before: string;
}
export interface HoldDay {
  day?: number;
  people: number;
  coin: number;
  crown: number;
  exchange: number;
  purse: number;
  warmth: number;
  flow: number;
  crystals: number;
  content: number;
  /** labourers, artisans, nobles */
  moods: number[];
  open: number;
  hungry: number;
  starving: number;
  cover: number;
  meals: number;
  dug: number;
  sorted: number;
  caravans: number;
  boats: number;
  stolen: number;
  stocks: Record<string, number>;
}
export interface HoldLink {
  id: string;
  cut: boolean;
  /** what the city feels while it is cut */
  when: string;
}
export interface HoldBoat {
  id: string;
  name: string;
  from: string;
  lands: number;
  leaves: number;
  off: boolean;
}
export interface HoldVisitor {
  id: string;
  name: string;
  at: string;
  coin: number;
  carries: string[];
}
export interface HoldTalk {
  id: number;
  a: string;
  b: string;
  place: string;
  hour: number;
  lines: { who: string; text: string; stock: number }[];
}
export interface HoldMade {
  houses: Record<
    string,
    {
      floors: Record<
        string,
        {
          more?: { id: string; what: string; colour?: string }[];
          gone?: string[];
          wall?: string;
          light?: number;
        }
      >;
    }
  >;
  light: number | null;
  sky: { is: Weather; from: number; until: number } | null;
  cut: string[];
  log: { n: number; hour: number; where: string; text: string }[];
}
export interface HoldState {
  changes: number;
  name: string;
  about: string;
  hour: number;
  clock: string;
  weather: Weather;
  /** inside the walls, 0 to 100 */
  warmth: number;
  sky: string;
  coming: { in: number; is: Weather }[];
  running: boolean;
  kingsnight: { on: boolean; next: number };
  names: Record<string, string>;
  links: HoldLink[];
  watch: { on: number; need: number; cover: number };
  trolley: { runs: boolean; worn: number };
  boats: HoldBoat[];
  doing: { now: HoldDay; days: HoldDay[] };
  buildings: Record<string, HoldBusiness>;
  places: HoldPlace[];
  people: HoldPerson[];
  visitors: HoldVisitor[];
  record: HoldEvent[];
  news: HoldEvent[];
  talks: HoldTalk[];
  made: HoldMade;
}
export interface HoldTied {
  id: string;
  name: string;
  folk: Folk;
  tie: "owns" | "keeps" | "works" | "lives" | "visits";
  what: string;
  here: boolean;
  citizen?: boolean;
}
export interface HoldInside {
  id: string;
  name: string;
  kind: string;
  role: string;
  what: string;
  now: string;
  owner: string;
  tier: string;
  floors?: number;
  people: HoldTied[];
}
/** What is on the screen, in words, for the chat. */
export interface HoldSeen {
  what: "city" | "outside" | "inside";
  id: string;
  floor: number | "all";
  floors: {
    name: string;
    use: string;
    rooms: string[];
    things: string[];
    people: { name: string; does: string; out: boolean; folk?: string; staff?: boolean }[];
  }[];
  near: string[];
  light: number;
  /** the tier looked at, if one is picked */
  level: number | null;
  changes?: number;
  from: "trolley" | "boat" | "caravan" | "walk" | null;
}
export interface HoldAnswer {
  ok: boolean;
  text: string;
  state: HoldState;
}
export interface HoldSaid {
  who: "you" | "agent";
  text: string;
  did?: string[];
  error?: string;
}
export interface HoldChatState {
  on: boolean;
  lines?: HoldSaid[];
  busy?: boolean;
  sees?: boolean;
}
export type HoldPiece =
  | { t: "kept" }
  | { t: "text"; text: string }
  | { t: "did" }
  | { t: "error"; text: string }
  | { t: "end" };
export type HoldOrder = { do: string } & Record<string, unknown>;
export interface HoldClient {
  /** how the city stands; `signal` gives a poll up */
  state(signal?: AbortSignal): Promise<HoldState>;
  act(place: string, action: string, item: string): Promise<HoldAnswer>;
  inside(id: string, signal?: AbortSignal): Promise<HoldInside>;
  wait(hours: number): Promise<HoldAnswer>;
  /** to the next great event */
  jump(): Promise<HoldAnswer>;
  run(on: boolean): Promise<HoldAnswer>;
  change(order: HoldOrder): Promise<HoldAnswer>;
  chat(signal?: AbortSignal): Promise<HoldChatState>;
  say(text: string, seen: HoldSeen, shot: string, on: (piece: HoldPiece) => void, signal?: AbortSignal): Promise<void>;
  look(seen: HoldSeen): Promise<void>;
  reset(): Promise<HoldAnswer>;
}
