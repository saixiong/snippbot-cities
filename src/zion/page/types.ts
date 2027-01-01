/** What Zionnel's page server (server/zionnel_page.py) tells the page. A test there compares these fields. */

export type ZionMood = "still" | "gale" | "high_fog" | "ash" | "lightning" | "baring";

export interface ZionEvent {
  id: number;
  hour: number;
  who: string[];
  place: string;
  action: string;
  told: string;
}

export interface ZionAction {
  id: string;
  name: string;
  what: string;
  words: boolean;
}

export interface ZionPlace {
  id: string;
  name: string;
  what: string;
  now: string;
  past: ZionEvent[];
  actions: ZionAction[];
}

export interface ZionSkin {
  id: string;
  name: string;
  use: string;
  tension: number;
  cut: number;
  note: string;
}

export interface ZionStop {
  on: boolean;
  has: Record<string, number>;
  words: string;
}

export interface ZionLeg {
  from: string;
  to: string;
  wear: number;
  cut: boolean;
  carries: number;
}

export interface ZionChain {
  stops: Record<string, ZionStop>;
  legs: Record<string, ZionLeg>;
  services: Record<string, { name: string; cut: boolean }>;
}

export interface ZionPerson {
  id: string;
  name: string;
  at: string;
  does: string;
  grudge: string;
  calling?: string;
  job?: string;
  home?: string;
  friends?: string[];
  look?: string;
  shift?: number[];
  kind?: string;
}

export interface ZionComing {
  in: number;
  is: ZionMood;
  tide: number;
}

export interface ZionState {
  changes: number;
  name: string;
  about: string;
  hour: number;
  clock: string;
  running: boolean;
  mood: ZionMood;
  sky: string;
  tide: number;
  moulting: boolean;
  coming: ZionComing[];
  /** the hour of the next Burning */
  burning: number;
  /** the hour the city is drawn in */
  light: number;
  chain: ZionChain;
  feels: string[];
  measures: Record<string, number>;
  birds: Record<string, number>;
  lining: number;
  laying: number;
  skins: ZionSkin[];
  places: ZionPlace[];
  people: ZionPerson[];
  you: { at: string; carries: Record<string, number> };
  news: ZionEvent[];
  record: ZionEvent[];
  days: Record<string, number>[];
  made: { mood?: { is: ZionMood; from: number; until: number }; light?: number; log: string[] };
}

export interface ZionFloor {
  name: string;
  use: string;
  people: { name: string; does: string; out: boolean }[];
  why?: string;
}

export interface ZionInside {
  id: string;
  name: string;
  what: string;
  now: string;
  floors: ZionFloor[];
  note?: string;
  content?: number;
}

export interface ZionAnswer {
  ok: boolean;
  text: string;
  state: ZionState;
}

export interface ZionLine {
  who: "you" | "agent";
  text: string;
  did?: string[];
  error?: string;
}

export interface ZionChatState {
  on: boolean;
  lines?: ZionLine[];
  busy?: boolean;
  sees?: boolean;
}

export type ZionPiece =
  | { t: "kept" | "end" }
  | { t: "text" | "did" | "error"; text: string };

/** What is on the screen, for the chat. */
export interface ZionSeen {
  what: "city" | "outside" | "inside";
  id: string;
  floor: number | "all";
  floors: { name: string; use: string; people: { name: string; does: string }[] }[];
  near: string[];
  light: number;
  changes: number;
  from: string | null;
}

export type ZionOrder = Record<string, string>;

/** Page, tests and an offline page are clients of one interface. */
export interface ZionClient {
  state(signal?: AbortSignal): Promise<ZionState>;
  inside(id: string, signal?: AbortSignal): Promise<ZionInside>;
  act(place: string, action: string, words?: string): Promise<ZionAnswer>;
  change(order: ZionOrder): Promise<ZionAnswer>;
  wait(hours: number): Promise<ZionAnswer>;
  jump(): Promise<ZionAnswer>;
  run(on: boolean): Promise<ZionAnswer>;
  reset(): Promise<ZionAnswer>;
  chat(signal?: AbortSignal): Promise<ZionChatState>;
  look(seen: ZionSeen): Promise<void>;
  say(text: string, seen: ZionSeen, shot: string | null, on: (p: ZionPiece) => void, signal?: AbortSignal): Promise<void>;
}
