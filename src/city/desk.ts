/**
 * What is open, looked at or ridden in a city, and what every press, button and key does about it. One set of rules for all
 * cities (docs/SPEC_CITY_INTERFACE.md). No React and no drawing in here: `CityView.tsx` shows what this says, and a
 * city's drawing (`CityScene`) does it.
 */
import {
  BUTTON,
  NEAR_FINGER,
  NEAR_MIDDLE,
  PACE,
  SLIP,
  type CityHands,
} from "../controls";
import type { Caption, CityScene, Floor, FloorInfo, Hit, Point } from "./types";

export interface View {
  what: "city" | "outside" | "inside";
  /** the building or place that is open, or seen from outside */
  id: string;
  floor: Floor;
  ride: string | null;
  level: string | null;
  /** what is seen from outside has no inside to go into */
  bare: boolean;
}
/** The words over the picture: a building's name with "See Inside", or somebody the pointer rests on. */
export interface Tag {
  /** the building, or nothing for somebody */
  id: string;
  words: string;
  at: Point;
  /** it has an inside: "See Inside" is offered */
  inside?: boolean;
}
export interface DeskOptions {
  /** the name of a building or place */
  name(id: string): string;
  /** a building was pressed: its page opens */
  onOpen(id: string): void;
  /** somebody with a page was pressed */
  onPerson(id: string): void;
  /** where on the page the canvas and the words over it are */
  canvas(): DOMRect;
  tag(): DOMRect | null;
  /** what the name that is written at that point of the canvas is of (names.ts) */
  named?(x: number, y: number, slack: number): Hit;
  /** the words go with their building while the view goes: with every picture, so without React */
  follow(at: Point): void;
  cursor(press: boolean): void;
  now?(): number;
}

/** The second press of a double click means nothing: as long after the first as Windows and a Mac wait for it. */
const DOUBLE = 500;
/** An opened building that no picture has shown after so long: one presses what one sees. */
const FIRST = 5000;
/** So near to the first it is the second press of one double click. Two fingers' taps are never on the very same point. */
const SAME = 16;
/** So long somebody's words stay. */
export const TOLD = 9000;
/** So long the ring stays where a point became the middle. */
export const RING = 900;
/** On the way from the building up to its button nothing else is meant: so many pixels round the words, and under them. */
const [BESIDE, UNDER] = [14, 26];
/** A pointer that moves is asked for at most so often; one that rests once more when the view stands, or somebody walks on. */
const [SOON, STILL, WALKS] = [80, 120, 400];

const CITY: View = {
  what: "city",
  id: "",
  floor: "all",
  ride: null,
  level: null,
  bare: false,
};

export class Desk {
  view: View = CITY;
  floors: FloorInfo[] = [];
  caption: Caption | null = null;
  tag: Tag | null = null;
  told: { words: string; at: Point; n: number } | null = null;
  ring: { at: Point; n: number } | null = null;
  readonly hands: CityHands;
  /** when the building stood open; `fresh`: no picture has shown it yet */
  private opened = -1e9;
  private fresh = false;
  private last = { t: -1e9, x: 0, y: 0 };
  /** what was opened and had no inside, for a drawing that says so only then */
  private hollow = new Set<string>();
  private n = 0;
  private hear = new Set<() => void>();
  private timers: {
    told?: ReturnType<typeof setTimeout>;
    ring?: ReturnType<typeof setTimeout>;
  } = {};
  /** where the pointer rests on the page; null when it has left, or drags */
  private rests: Point | null = null;
  private asked = {
    t: -1e9,
    x: NaN,
    y: NaN,
    eye: "",
    walks: false,
    press: false,
  };
  private moved = { t: -1e9, eye: "" };

  constructor(
    private scene: CityScene,
    private o: DeskOptions,
  ) {
    const going =
      <A extends unknown[]>(go: (...a: A) => void) =>
      (...a: A) => {
        this.going();
        go(...a);
      };
    this.hands = {
      grip: () => scene.grip?.(),
      turn: going((yaw, pitch, pace) => scene.turn(yaw, pitch, pace)),
      move: going((dx, dy, pace) => scene.move(dx, dy, pace)),
      zoom: going((by, pace) => scene.zoom(by, pace)),
      riding: () => !!this.view.ride,
      press: (x, y, slack, made) => this.press(x, y, slack, made),
      hover: (at) => this.hover(at),
      climb: (by) => this.climb(by),
      back: () => this.back(),
    };
  }

  /** Tells when anything here is different. Gives back what stops it. */
  listen(f: () => void) {
    this.hear.add(f);
    return () => void this.hear.delete(f);
  }
  private tell() {
    this.n++;
    for (const f of [...this.hear]) f();
  }
  /** goes up with every change */
  get version() {
    return this.n;
  }
  private now() {
    return this.o.now?.() ?? performance.now();
  }
  private go(v: Partial<View>) {
    this.view = { ...this.view, ...v };
    if (this.tag?.id) this.scene.tagged?.(null);
    this.tag = this.told = null;
    this.tell();
  }

  // ------------------------------------------------------------ going somewhere
  /** A building or a place: one goes in at once, with all its floors. The same wherever its name is pressed. */
  open(id: string, floor: Floor = "all") {
    if (this.view.ride) this.endRide();
    // Of the same building, seen from outside meanwhile, they are known: the drawing need not tell them again.
    if (this.view.id !== id) this.floors = [];
    const inside = this.scene.open(id, floor);
    if (inside) this.hollow.delete(id);
    else this.hollow.add(id);
    [this.opened, this.fresh] = [this.now(), true];
    this.go({ what: inside ? "inside" : "outside", id, floor, bare: !inside });
    this.o.onOpen(id);
  }
  /** Whether a building has an inside to go into. */
  hasInside(id: string) {
    return !this.hollow.has(id) && this.scene.rooms?.(id) !== false;
  }
  exterior() {
    if (this.view.what !== "inside") return;
    this.scene.exterior(this.view.id);
    this.go({ what: "outside", floor: "all" });
  }
  /** "See Inside", for what is seen from outside. */
  inside() {
    if (this.view.id) this.open(this.view.id);
  }
  floor(f: Floor) {
    if (this.view.what !== "inside" || f === this.view.floor) return;
    this.scene.open(this.view.id, f);
    this.go({ floor: f });
  }
  /** A floor up or down; past the last one the whole house. */
  climb(by: number) {
    const n = this.floors.length;
    if (this.view.what !== "inside" || n < 2) return false;
    const f = this.view.floor;
    const to = typeof f === "number" ? f + by : by > 0 ? 0 : n - 1;
    this.floor(to < 0 || to >= n ? "all" : to);
    return true;
  }
  /** Out of the ride or the building. False: one is in the city already. */
  back() {
    if (this.view.ride) this.endRide();
    else if (this.view.id) this.scene.leave();
    else return false;
    this.floors = [];
    this.go({ ...CITY, level: this.view.level });
    return true;
  }
  whole() {
    this.back();
    if (this.view.level !== null) this.scene.level?.(null);
    this.scene.whole();
    this.go({ level: null });
  }
  level(id: string | null) {
    if (id === null) return this.whole();
    if (this.view.id || this.view.ride) this.back();
    this.scene.level?.(id);
    this.go({ level: id });
  }
  /** Begins a ride. False: it doesn't go now. */
  ride(id: string, at?: string) {
    if (this.view.id) this.back();
    const { view, caption } = this;
    // It may tell of itself, or be over, before it has said that it goes.
    this.view = { ...CITY, level: view.level, ride: id };
    this.caption = null;
    if (!this.scene.ride?.(id, at)) {
      Object.assign(this, { view, caption });
      return false;
    }
    if (this.view.ride === id) this.go({});
    return true;
  }
  private endRide() {
    this.scene.ride?.(null);
    this.caption = null;
    this.view = { ...this.view, ride: null };
  }
  zoom(way: 1 | -1) {
    this.hands.zoom(way > 0 ? 1 / BUTTON.nearer : BUTTON.nearer, PACE.wheel);
  }
  turn(yaw: -1 | 0 | 1, pitch: -1 | 0 | 1) {
    this.hands.turn(yaw * BUTTON.turn, pitch * BUTTON.lean, PACE.turn);
  }

  // ------------------------------------------------------------ what the drawing tells
  setFloors(list: FloorInfo[]) {
    this.floors = list;
    this.tell();
  }
  setCaption(c: Caption | null) {
    this.caption = this.view.ride ? c : null;
    this.tell();
  }
  /** The ride came to its end by itself. */
  arrived(to?: string) {
    if (!this.view.ride) return;
    this.caption = null;
    this.go({ ride: null });
    if (to) this.open(to);
  }
  /** With every picture. */
  picture() {
    if (this.fresh) [this.opened, this.fresh] = [this.now(), false];
    const { tag } = this;
    if (tag?.id) {
      const at = this.scene.top(tag.id, true);
      if (!at) this.show(null);
      else if (Math.abs(at[0] - tag.at[0]) + Math.abs(at[1] - tag.at[1]) > 0.5)
        this.o.follow((tag.at = at));
    }
    this.again();
  }

  // ------------------------------------------------------------ the pointer
  private local(x: number, y: number): Point {
    const r = this.o.canvas();
    return [x - r.left, y - r.top];
  }
  private onTag(x: number, y: number) {
    const t = this.tag?.id ? this.o.tag() : null;
    return (
      !!t &&
      x > t.left - BESIDE &&
      x < t.right + BESIDE &&
      y > t.top - BESIDE &&
      y < t.bottom + UNDER
    );
  }
  private show(tag: Tag | null) {
    const was = this.tag;
    this.tag = tag;
    if ((tag?.id ?? "") !== (was?.id ?? ""))
      this.scene.tagged?.(tag?.id || null);
    if (tag && was?.id === tag.id && was.words === tag.words)
      this.o.follow(tag.at);
    else if (tag || was) this.tell();
  }
  /** What the view is made of, in a word: the same word, the same picture. About half a pixel makes no difference. */
  private eye() {
    const e = this.scene.eye();
    const far = Math.max(1, Math.hypot(e[0] - e[3], e[1] - e[4], e[2] - e[5]));
    return `${e.map((x) => Math.round(x / (far * 1e-3))).join()} ${Object.values(this.view).join()}`;
  }
  private hover(at: Point | null) {
    this.rests = at;
    if (!at) {
      this.asked.x = NaN; // back at the same point it is asked for anew
      this.show(null);
      return false;
    }
    const t = this.now();
    return t - this.asked.t < SOON ? this.asked.press : this.find(at, t);
  }
  /** An answer holds for that point of that picture only: a pointer that came to rest, or under which the view went on, is asked
   * for once more. While the view goes, a name goes with its building. */
  private again() {
    const t = this.now();
    const eye = this.rests ? this.eye() : "";
    if (eye !== this.moved.eye) this.moved = { t, eye };
    if (!this.rests || t - this.asked.t < SOON) return;
    const [x, y] = this.rests;
    if (this.asked.x === x && this.asked.y === y) {
      const old = this.asked.walks && t - this.asked.t > WALKS;
      if (!old && (eye === this.asked.eye || t - this.moved.t < STILL)) return;
    }
    this.o.cursor(this.find(this.rests, t));
  }
  private find(at: Point, t: number) {
    const [x, y] = at;
    if (this.scene.waits?.()) {
      Object.assign(this.asked, { t, x: NaN, press: false }); // it is asked for with the next picture
      this.show(null);
      return false;
    }
    const hit = this.view.ride
      ? null
      : this.onTag(x, y)
        ? undefined
        : this.under(...this.local(x, y), 0);
    if (hit === undefined) {
      Object.assign(this.asked, {
        t,
        x,
        y,
        eye: this.eye(),
        walks: false,
        press: true,
      });
      return true;
    }
    const press = !!hit && hit.kind !== "ground";
    Object.assign(this.asked, {
      t,
      x,
      y,
      eye: this.eye(),
      walks: hit?.kind === "person",
      press,
    });
    if (hit?.kind === "person")
      this.show({ id: "", words: hit.words, at: this.local(x, y) });
    else if (hit?.kind === "building") {
      // (it is under the pointer, so it is to be seen, whatever stands before its middle)
      const top = this.scene.top(hit.id, true);
      this.show(
        top && {
          id: hit.id,
          words: this.o.name(hit.id),
          at: top,
          inside: this.hasInside(hit.id),
        },
      );
    } else this.show(null);
    return press;
  }
  /** What is meant at a point: a name that is written there is what it is of, whatever is drawn behind it. */
  private under(x: number, y: number, slack: number, press = false): Hit {
    const named = this.o.named?.(x, y, Math.min(slack, NEAR_FINGER));
    if (named) return named;
    return this.scene.over && !press
      ? this.scene.over(x, y)
      : this.scene.at(x, y, slack);
  }

  /** Where a mouse rests that presses here, and what the name is of that it rests on. (A hand slips a little while it presses, and
   * nobody is asked on the way. A finger and a key rest nowhere.) */
  private rest(px: number, py: number, slack: number) {
    const at = this.rests;
    if (!at || slack) return null;
    if (Math.abs(px - at[0]) + Math.abs(py - at[1]) > SLIP.mouse) return null;
    const name: Hit = this.onTag(...at)
      ? { kind: "building", id: this.tag!.id }
      : (this.o.named?.(...this.local(...at), 0) ?? null);
    return { at, name };
  }
  /** What the pointer finds is what a press is for: at a building's edge the answer for a pointer and the exact one may differ by a
   * few pixels. Somebody, or a floor of the open building, comes first. */
  private meant(hit: Hit, rest: ReturnType<Desk["rest"]>): Hit {
    if (!rest || (hit && hit.kind !== "ground" && hit.kind !== "building"))
      return hit;
    const found = this.under(...this.local(...rest.at), 0);
    return found?.kind === "building" || found?.kind === "person" ? found : hit;
  }

  /** The view goes: whoever told something is somewhere else in the picture now. */
  private going() {
    if (this.tag && !this.tag.id) this.show(null);
    if (!this.told) return;
    this.told = null;
    this.tell();
  }
  /** `made`: when; null for one that was kept while the drawing couldn't say what is where. */
  private press(
    px: number,
    py: number,
    slack: number,
    made?: number | null,
    rest = this.rest(px, py, slack),
  ) {
    if (made !== null) {
      // Judged by when the hand made it, not by when a busy page comes to it: the second press of a double click is never kept
      // either, and what was pressed before a picture showed the open building was meant for the city.
      const { last } = this;
      const t = Math.min(made ?? Infinity, this.now());
      const second =
        t - last.t < DOUBLE && Math.hypot(px - last.x, py - last.y) < SAME;
      // (only one that does something begins the half second)
      const wait = this.fresh ? FIRST : DOUBLE;
      if (second || t - this.opened < wait) return;
      this.last = { t, x: px, y: py };
    }
    if (this.scene.waits?.(() => this.press(px, py, slack, null, rest))) return;
    const middle = slack === NEAR_MIDDLE;
    const mid = this.scene.middle();
    const [x, y] = middle ? mid : this.local(px, py);
    if (this.view.ride) {
      // one looks there, as with a drag that brings it to the middle
      if (!middle) this.hands.move(mid[0] - x, mid[1] - y, PACE.aim);
      return;
    }
    if (!rest && !middle && this.onTag(px, py)) return this.open(this.tag!.id);
    const hit = rest?.name ?? this.meant(this.under(x, y, slack, true), rest);
    this.going();
    if (!hit) return;
    if (hit.kind === "building") return this.open(hit.id);
    if (hit.kind === "person") {
      this.show(null);
      this.told = { words: hit.words, at: [x, y], n: this.n };
      clearTimeout(this.timers.told);
      this.timers.told = setTimeout(() => this.going(), TOLD);
      this.tell();
      if (hit.id) this.o.onPerson(hit.id);
      return;
    }
    // in the house cut open a press goes to that floor, on a floor to what was pressed
    if (
      hit.kind === "floor" &&
      this.view.floor === "all" &&
      this.floors.length > 1
    )
      return this.floor(hit.floor);
    if (!this.scene.aim(x, y)) return;
    this.ring = { at: [x, y], n: this.n };
    clearTimeout(this.timers.ring);
    this.timers.ring = setTimeout(() => {
      this.ring = null;
      this.tell();
    }, RING);
    this.tell();
  }
  end() {
    clearTimeout(this.timers.told);
    clearTimeout(this.timers.ring);
    this.hear.clear();
  }
}
