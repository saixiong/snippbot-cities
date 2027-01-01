/**
 * The contract between the one interface (this folder) and a city: what a city's drawing answers, and what a city hands
 * over. docs/SPEC_CITY_INTERFACE.md says what the visitor gets from it, control by control.
 *
 * A city has no pointer, key or button code of its own. Its drawing answers questions ("what is at this point?"), and
 * its content is data. A control that is missing is added here, for every city.
 */
import type { ReactNode } from "react";

/** One floor of the open building, counted from 0, or the whole house. */
export type Floor = number | "all";
export type Point = [number, number];

// ------------------------------------------------------------ the drawing

/** What is drawn at a point of the canvas. */
export type Hit =
  /** a building or a place: a press goes into it */
  | { kind: "building"; id: string }
  /** somebody: who they are and what they do. With an `id` they also have a page in the panel */
  | { kind: "person"; words: string; id?: string }
  /** a floor of the building that stands open */
  | { kind: "floor"; floor: number }
  /** the ground, a street, a rock, a thing in a room: a press makes it the middle */
  | { kind: "ground" }
  | null; // the sky

export interface FloorInfo {
  /** "Ground floor", "2nd floor" */
  name: string;
  /** what it is for: "kitchen" (it is shown with a capital) */
  use: string;
  /** how many are on it */
  people: number;
}

/** Somebody whose name the interface writes on the picture (names.ts). */
export interface Somebody {
  /** theirs alone for as long as they are there */
  key: string;
  /** over their head it goes as far as the first comma: "Osric Thorne, a keeper" is "Osric Thorne" there */
  name: string;
  /** what a press on them tells, as `at` gives it */
  words: string;
  /** their page, when they have one */
  id?: string;
  /** over their head; null while that isn't to be seen. Asked with every picture */
  over(): Point | null;
}

/** What is on the screen, for the chat. A city may add to it. */
export interface Seen {
  what: "city" | "outside" | "inside";
  id: string;
  floor: Floor;
}

/** What the drawing tells by itself. */
export interface SceneEvents {
  /** with every picture that was drawn: names go with their buildings */
  onPicture(): void;
  /** the floors of what stands open are known, or are others now */
  onFloors(floors: FloorInfo[]): void;
  /** a ride came to its end; `to`: where it led, to be opened */
  onRideOver(to?: string): void;
  /** the ride tells of itself while it goes (see `Caption`) */
  onCaption?(c: Caption | null): void;
  /** the drawing can't go on */
  onFail(why: string): void;
}
export interface SceneOptions extends SceneEvents {
  inset: Inset;
  /** a place over the canvas for what only this city shows there (a talk that is played) */
  overlay: HTMLElement;
}
/** How much of the canvas is covered, from each side: the middle of the picture is the middle of what is left. */
export interface Inset {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
/** What a long ride says of where it is, with its own buttons. */
export interface Caption {
  title: string;
  /** "2 of 9" */
  count?: string;
  text: string;
  /** the building or place it is at */
  at?: string;
  paused: boolean;
  /** it can't go back from the first, nor on from the last */
  first?: boolean;
  last?: boolean;
  /** nothing goes that could wait: it is at its end, or the visitor asked for less motion. There is no Pause then */
  still?: boolean;
}

/**
 * A city's drawing. Points are of the canvas, in CSS pixels. Everything here is asked by `desk.ts`, which has decided what
 * the press or the button means; the drawing does it and doesn't ask back.
 *
 * Whoever asked their computer for less motion (`prefers-reduced-motion`) gets every move at once: the drawing looks at that
 * itself, for its flights are its own. `pace` counts only without it.
 */
export interface CityScene {
  // ── the hand, exactly as `CityHands` in controls.ts has it ──
  turn(yaw: number, pitch: number, pace: number): void;
  /** straight across the picture: never nearer or further. On a ride one looks round by as much */
  move(dx: number, dy: number, pace: number): void;
  zoom(by: number, pace: number): void;
  /** a hand takes hold of the picture (again) */
  grip?(): void;

  // ── questions ──
  /** what is drawn there; `slack`: for a finger also what is so many pixels beside it */
  at(x: number, y: number, slack: number): Hit;
  /** The same for a pointer that only rests there, where `at` takes too long to be asked with every move. */
  over?(x: number, y: number): Hit;
  /** True while the drawing can't say what is where, though it shows a picture (parts of it are still being made). A `press`
   * that comes with it is kept, the last one only, and done as soon as it can say; not when one has gone elsewhere since. */
  waits?(press?: () => void): boolean;
  /** Whether a building or place has an inside. For one that has none no "See Inside" is offered. A city where all of them
   * have one leaves it out. */
  rooms?(id: string): boolean;
  /** where the top of a building is, inside the free part of the picture; null when it isn't to be seen. `still`: it was a moment
   * ago, and is asked for with every picture, so nothing is to be looked for that may stand before it */
  top(id: string, still?: boolean): Point | null;
  /** Whose names are written, those that matter most first: in an open building the people one sees on the floors that are shown, else
   * whoever is near in the street. Nobody that something stands before, but for Snippbot's agents, who are to be found. Asked about
   * three times a second, and only while names are on. */
  people(): Somebody[];
  /** the buildings and places near the eye, the nearest first: their names go after those that matter in the whole city */
  near(): string[];
  /** where the edge of a floor of the open building is furthest to the left, all of its floors being open: its name goes there */
  edge(floor: number): Point | null;
  /** the middle of what the panel leaves free */
  middle(): Point;
  /** where the eye is and what it looks at: six numbers of the city. The same numbers, the same picture */
  eye(): number[];
  seen(): Seen;
  shot(wide: number): string;
  /** The interface has the name of this building over it now, with "See Inside": the drawing leaves its own away, and may
   * light it up. Null: of none. */
  tagged?(id: string | null): void;

  // ── going somewhere ──
  /** opens it, all of it or one floor. False: it has no inside, so it is shown from outside */
  open(id: string, floor: Floor): boolean;
  /** the open building (or another) from outside */
  exterior(id: string): void;
  /** out of the building, and one sees the city from near it */
  leave(): void;
  /** the whole city */
  whole(): void;
  /** what is drawn at that point becomes the middle. False: there is nothing */
  aim(x: number, y: number): boolean;
  /** only one level of the city, or all */
  level?(id: string | null): void;
  /** begins a ride, or ends it. False: it doesn't go now */
  ride?(id: string | null, at?: string): boolean;
  /** Back, Pause, Go on and Skip of a ride with a caption */
  steerRide?(what: "back" | "pause" | "go" | "next"): void;

  // ── how it looks ──
  /** the hour of the day it is lit as; null: the city's own */
  hour(h: number | null): void;
  inset(i: Inset): void;
  /** a talk is played where it was held; false when it can't */
  play?(place: string, lines: TalkLine[], done: () => void): boolean;
  hush?(): void;
  destroy(): void;

  // ── for checks only ──
  /** what is drawn at a point, as three numbers of the city, and where on the canvas such a point is now */
  point?(x: number, y: number): number[] | null;
  where?(p: number[]): Point;
  /** the same as `point`, asked of the triangles one by one and not of the picture */
  solid?(x: number, y: number): number[] | null;
}

// ------------------------------------------------------------ the content, as data

/** Something with a page: a name that leads there. A building's or place's name is the building: pressing it opens it. */
export type Ref =
  | { to: "place"; id: string }
  | { to: "person"; id: string }
  /** a list of its own under Places (a part of the city) */
  | { to: "part"; id: string }
  | { to: "tab"; id: Tab };
export type Tab = "places" | "people" | "city" | "news" | "chat";

/** One line of a list. */
export interface Row {
  key: string;
  name: string;
  line?: ReactNode;
  /** at the right: "Works here" */
  side?: ReactNode;
  go?: Ref;
  title?: string;
}
/** A titled part of a page. What isn't given isn't drawn; `body` is for what no other city has. */
export interface Block {
  key: string;
  title: string;
  text?: ReactNode;
  stats?: [value: ReactNode, name: string][];
  facts?: [name: string, value: ReactNode][];
  rows?: Row[];
  events?: Event[];
  talks?: Talk[];
  /** numbers over the days the city has lived */
  lines?: { days: number[]; lines: Line[] };
  body?: ReactNode;
  /** when there is nothing in it */
  empty?: string;
  note?: ReactNode;
  /** folded until it is pressed */
  folded?: boolean;
}
/** A number of the city at the end of each day. */
export interface Line {
  name: string;
  values: number[];
  /** out of so many */
  of?: number[];
  unit?: string;
}
/** Something one can do at a place. */
export interface Act {
  id: string;
  name: string;
  what: string;
  /** one of these goes with it */
  items?: string[];
  /** or a line of text does */
  words?: boolean;
}
export interface Event {
  id: number | string;
  hour: number;
  text: string;
  /** what changed by it: "Water: 12 to 14" */
  changes?: string[];
  place?: { id: string; name: string };
  who?: { id?: string; name: string }[];
  /** a word that sets it apart: "Together" */
  mark?: string;
}
/** What two said to each other. A city that can play it does so where it was held. */
export interface Talk {
  id: number | string;
  hour: number;
  place: { id: string; name: string };
  lines: TalkLine[];
}
/** The page of a building or a place. The order on the page is the same in every city (pages.tsx). */
export interface PlacePage {
  id: string;
  name: string;
  /** what it is, in a word or two: "bakery" */
  kind?: string;
  about?: string;
  /** where it is, how many floors: one line */
  where?: string;
  /** how it stands now */
  now?: string;
  acts?: Act[];
  /** what one carries, for the acts */
  carry?: string;
  /** right after the acts: what is this city's own about it (a contraption, a business, wares) */
  own?: Block[];
  /** who has to do with it, or is in it */
  people?: Row[];
  /** how many more there are than are listed; with nobody listed it stands alone */
  more?: string;
  past?: Event[];
  /** at the end: what is near it, more of the same */
  near?: Row[];
  part?: { id: string; name: string };
}
export interface PersonPage {
  id: string;
  name: string;
  /** "High Elf, glassblower" */
  kind?: string;
  now?: string;
  facts: [name: string, value: ReactNode][];
  /** where they are or live: names to press */
  places?: Row[];
  blocks?: Block[];
  past?: Event[];
}
export interface TalkLine {
  who: string;
  name: string;
  text: string;
  /** said by an agent of somebody's own, not by a citizen */
  agent?: boolean;
  /** "a set answer" */
  note?: string;
}
/** What is said at a glance, in the bar. */
export interface Glance {
  /** hours since the first midnight */
  hour: number;
  running: boolean;
  /** "Snow". Pressing it shows the city's page */
  weather: string;
  /** a second line under it: "Force field on, 80%" */
  weatherNote?: string;
  /** something is wrong out there */
  alarm?: boolean;
  /** under the city's name: "1,700 people" */
  people?: string;
  /** the hour somebody asked the city to be lit as */
  light?: number | null;
}

/** All pages of a city, worked out from how it stands. Pure: no asking, no drawing. */
export interface Content<S, I> {
  glance(s: S): Glance;
  /** the first page of Places: what the city is, then its places in groups */
  places(s: S): { about: string; blocks: Block[] };
  /** places and buildings that a search finds, the best first. `words` is never empty */
  find(s: S, words: string): Row[];
  /** what to try when nothing was found: "a trade, such as bakery" */
  tryWords: string;
  part?(s: S, id: string): { name: string; note?: string; rows: Row[] } | null;
  place(s: S, id: string, inside: I | null): PlacePage | null;
  people(s: S): Block[];
  person(s: S, id: string): PersonPage | null;
  city(s: S, use: Use): Block[];
  /** what the city did by itself, and what you and visitors did; the newest first */
  news(s: S): { city: Event[]; you: Event[] };
  /** the names of places and buildings, for sentences and for the names on the picture; those that matter most first */
  name(s: S, id: string): string;
  landmarks(s: S): string[];
}
/** What a `body` may do. */
export interface Use {
  busy: boolean;
  /** the drawing is there, so there is something to go to */
  drawn: boolean;
  /** sends something to the city, tells how it went, and draws what came of it */
  send(work: () => Promise<Answer<unknown>>): Promise<boolean>;
  go(to: Ref): void;
  ride(id: string, at?: string): void;
  /** plays a talk where it was held; missing where the drawing can't */
  play?(place: string, lines: TalkLine[]): void;
}

export interface Answer<S> {
  ok: boolean;
  text: string;
  state: S;
  /** what was done leads onto a ride: up in the balloon, to the telescope */
  ride?: { id: string; at?: string };
}
export interface ChatLine {
  who: "you" | "agent";
  text: string;
  did?: string[];
  error?: string;
}
export interface ChatState {
  on: boolean;
  lines?: ChatLine[];
  busy?: boolean;
  sees?: boolean;
}
export type Piece =
  | { t: "kept" | "end" | "did" }
  | { t: "text"; text: string }
  | { t: "error"; text: string }
  /** the guide shows something: a ride, or a place; "city" is all of it, and "show" its great event (`CityPlug.show`) */
  | { t: "show"; where?: string; ride?: string };
/** How the interface asks a city's server. Each city has its own routes behind it. */
export interface CityClient<S, I> {
  /** a recording: one can look, but not do anything */
  tour?: boolean;
  /** The signal of whatever only reads: the page has closed, or it has taken too long. What does something is done anyway. */
  state(signal?: AbortSignal): Promise<S>;
  inside(id: string, signal?: AbortSignal): Promise<I>;
  act(place: string, action: string, words: string): Promise<Answer<S>>;
  wait(hours: number): Promise<Answer<S>>;
  run?(on: boolean): Promise<Answer<S>>;
  undo?(): Promise<Answer<S>>;
  chat?(signal?: AbortSignal): Promise<ChatState>;
  /** The server finishes the answer also when nobody hears it any more: it is in the talk the next time. */
  say?(
    text: string,
    seen: Seen,
    shot: string,
    on: (p: Piece) => void,
    signal?: AbortSignal,
  ): Promise<void>;
  look?(seen: Seen): Promise<void>;
  /** the city as it was in the beginning */
  reset?(): Promise<Answer<S>>;
}

export interface Ride {
  id: string;
  name: string;
  what: string;
  /** why it doesn't go now */
  shut?: string;
}
/** A great event to look at: Kingsnight, the Burning, the Kindling. */
export interface Show<S> {
  name: string;
  what: string;
  /** goes there; what it needs of the interface comes with `use` */
  run(
    use: Use & {
      client: CityClient<S, unknown>;
      light(h: number | null): void;
      whole(): void;
    },
  ): Promise<void>;
}
export interface Sound {
  start(): void;
  stop(): void;
}

export interface CityPlug<S = unknown, I = unknown> {
  id: string;
  /** before the city has answered */
  name: string;
  /** the class with this city's colours and type */
  look: string;
  /** while the drawing is made: "Building the city…" */
  waiting: string;
  client: CityClient<S, I>;
  content: Content<S, I>;
  /** Puts the drawing on the canvas. Done when it can be asked; the page shows it, and lets one press, with the first
   * `onPicture`. Throws `NoThreeD` when this browser can't. It can't be called off: when one has left meanwhile, what comes of
   * it is destroyed at once. So nothing in it may wait without an end, and what it began it ends itself when it throws. */
  mount(canvas: HTMLCanvasElement, s: S, o: SceneOptions): Promise<CityScene>;
  /** the city changed */
  update(scene: CityScene, s: S): void;
  /** who and what is in the open building is known (again) */
  fill?(scene: CityScene, inside: I): void;
  rides?(s: S): Ride[];
  show?(s: S): Show<S> | null;
  /** Day, Dusk and Night of this city, as hours */
  lights: { day: number; dusk: number; night: number };
  /** the levels of the city, the highest first */
  levels?: { id: string; name: string; what?: string }[];
  sound?(scene: CityScene): Sound;
  /** what to ask the guide, to begin with */
  asks: string[];
  /** what changed by asking for it, the newest first */
  made?(s: S): { text: string; hour?: number }[];
  /** something to have ready before the drawing (a worker) */
  warm?(): void;
}
/** This browser can't draw in 3D. */
export class NoThreeD extends Error {}
