// @vitest-environment jsdom
/**
 * The one interface of every city (src/city), driven the way a visitor does: through its buttons, menus, lists, keys and
 * presses on the picture. The city is a pretended one: three buildings and three people as boxes on a flat picture, and a
 * server that answers when the test lets it. It is strict: what it is asked after its end is written down, and is a fault.
 */
import { act, cleanup, fireEvent, render, within } from "@testing-library/react";
import { StrictMode, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CityView,
  NoThreeD,
  type Answer,
  type Caption,
  type ChatState,
  type CityHandle,
  type CityPlug,
  type CityScene,
  type Content,
  type Event,
  type Floor,
  type Hit,
  type Piece,
  type Point,
  type SceneOptions,
  type Somebody,
  type Seen,
  type Show,
  type TalkLine,
} from "../src/city";
import { BUTTON, NEAR_MIDDLE, PACE, TILT, TURN } from "../src/controls";
import { TownError } from "../src/types";
import { countListeners } from "./page";

// ------------------------------------------------------------ the pretended city
interface Town {
  hour: number;
  running: boolean;
  weather: string;
  light: number | null;
  carry: string[];
  city: Event[];
  you: Event[];
  made: { text: string; hour?: number }[];
}
interface Within {
  who: string[];
}
const HOUSES = [
  { id: "mill", name: "The Mill", kind: "mill", part: "north", floors: ["Ground floor", "2nd floor", "3rd floor"], x: 100 },
  { id: "bakery", name: "Bakery by the Gate", kind: "bakery", part: "north", floors: ["Ground floor"], x: 400 },
  // Nobody can go into a well.
  { id: "well", name: "The Old Well", kind: "well", part: "south", floors: [], x: 600 },
];
const house = (id: string) => HOUSES.find((h) => h.id === id);
const PEOPLE = [
  { id: "ada", name: "Ada Quill", job: "miller", at: "mill" },
  { id: "tam", name: "Tam Reed", job: "baker", at: "bakery" },
];
const town = (): Town => ({
  ...{ hour: 38, running: true, weather: "Snow", light: null, carry: ["bread", "a rope"] },
  city: [
    { id: 1, hour: 37, text: "Ada ground the flour.", place: { id: "mill", name: "The Mill" }, who: [{ id: "ada", name: "Ada Quill" }, { name: "a passer-by" }], changes: ["Flour: 2 to 5"], mark: "Together" },
  ],
  you: [],
  made: [],
});
const [TOP, HIGH] = [100, 100]; // of every building on the picture
const STAND = { ada: 300, passer: 340 }; // two people, 20 pixels wide, under the buildings
/** The picture is 1280 x 800, flat, and goes with the hand. The sky is over 50. */
class Toy implements CityScene {
  did: string[] = [];
  /** what it was asked after its end */
  late: string[] = [];
  asked: [number, number, number][] = [];
  pan = [0, 0];
  shown: { what: "city" | "outside" | "inside"; id: string; floor: Floor } = { what: "city", id: "", floor: "all" };
  riding: string | null = null;
  tag: string | null = null;
  dead = false;
  canvas: HTMLCanvasElement;
  o: SceneOptions;
  constructor(canvas: HTMLCanvasElement, o: SceneOptions, private how: Toys) {
    [this.canvas, this.o] = [canvas, o];
    for (const x of how.lacks ?? []) (this as Record<string, unknown>)[x] = undefined;
  }
  private log(...a: unknown[]) {
    const n = (this.dead ? this.late : this.did).push(a.map((x) => (typeof x === "number" ? +x.toFixed(4) : (x ?? "-"))).join(" "));
    // "void" says nothing of what comes back.
    return this.how.rude ? n : undefined;
  }
  private hide() {
    this.shown = { what: "city", id: "", floor: "all" };
  }
  turn(yaw: number, pitch: number, pace: number) {
    return this.log("turn", yaw, pitch, pace);
  }
  move(dx: number, dy: number, pace: number) {
    if (!this.riding) this.pan = [this.pan[0] + dx, this.pan[1] + dy];
    return this.log("move", dx, dy, pace);
  }
  zoom(by: number, pace: number) {
    return this.log("zoom", by, pace);
  }
  at(px: number, py: number, slack: number): Hit {
    if (this.dead) this.late.push("at");
    this.asked.push([px, py, slack]);
    const { what, id, floor } = this.shown;
    if (what === "inside") {
      const n = house(id)!.floors.length;
      const f = n - 1 - Math.floor((py - 50) / 200);
      return py < 50 ? null : f >= 0 && floor === "all" ? { kind: "floor", floor: f } : { kind: "ground" };
    }
    const [x, y] = [px - this.pan[0], py - this.pan[1]];
    if (y < 50) return null;
    const h = HOUSES.find((h) => y >= TOP && y < TOP + HIGH && x >= h.x && x < h.x + 100);
    if (h) return { kind: "building", id: h.id };
    if (y >= 300 && y < 340) {
      if (x >= STAND.ada && x < STAND.ada + 20) return { kind: "person", words: "Ada Quill, a miller", id: "ada" };
      if (x >= STAND.passer && x < STAND.passer + 20) return { kind: "person", words: "Somebody with a rope" };
    }
    return { kind: "ground" };
  }
  top(id: string): Point | null {
    if (this.dead) this.late.push("top");
    const h = house(id);
    const at: Point = [(h?.x ?? 0) + 50 + this.pan[0], TOP + this.pan[1]];
    return h && !this.shown.id && at[0] > 0 && at[0] < W ? at : null;
  }
  people(): Somebody[] {
    if (this.dead) this.late.push("people");
    const { what, id, floor } = this.shown;
    if (this.riding || what === "outside") return [];
    if (what === "city") return [{ key: "ada", name: "Ada Quill", words: "Ada Quill, a miller", id: "ada", over: () => [STAND.ada + 10 + this.pan[0], 300 + this.pan[1]] }];
    // one on each floor that is shown, in the middle of it
    const all = house(id)!.floors.map((_, i): Somebody => ({ key: `f${i}`, name: `Hand ${i}, a baker`, words: `Hand ${i}: at work`, over: () => [W / 2, this.on(i)] }));
    return floor === "all" ? all : [all[floor]];
  }
  /** Only the bakery is near the eye. */
  near() {
    if (this.dead) this.late.push("near");
    return ["bakery", "shed"];
  }
  private on(floor: number) {
    return 50 + (house(this.shown.id)!.floors.length - 1 - floor) * 200 + 100;
  }
  edge(floor: number): Point | null {
    if (this.dead) this.late.push("edge");
    return this.shown.what === "inside" ? [W * 0.4, this.on(floor)] : null;
  }
  middle(): Point {
    const i = this.o.inset;
    return [(i.left + W - i.right) / 2, (i.top + H - i.bottom) / 2];
  }
  eye() {
    if (this.dead) this.late.push("eye");
    return [this.pan[0], this.pan[1], 100, 0, 0, 0];
  }
  seen(): Seen {
    if (this.dead) this.late.push("seen");
    return { ...this.shown };
  }
  shot(wide: number) {
    this.log("shot", wide);
    return "data:picture";
  }
  tagged?(id: string | null) {
    this.tag = id;
    return this.log("tagged", id);
  }
  open(id: string, floor: Floor) {
    this.log("open", id, floor);
    const inside = !!house(id)?.floors.length;
    const other = this.shown.id !== id;
    this.shown = { what: inside ? "inside" : "outside", id, floor };
    if (inside && other) this.o.onFloors(house(id)!.floors.map((name, i) => ({ name, use: i ? "home" : "shop", people: i })));
    return inside;
  }
  exterior(id: string) {
    this.shown = { what: "outside", id, floor: "all" };
    return this.log("exterior", id);
  }
  leave() {
    this.hide();
    return this.log("leave");
  }
  whole() {
    this.hide();
    this.pan = [0, 0];
    return this.log("whole");
  }
  aim(x: number, y: number) {
    this.log("aim", x, y);
    return true;
  }
  level?(id: string | null) {
    return this.log("level", id);
  }
  ride?(id: string | null, at?: string) {
    this.log("ride", id, ...(at ? [at] : []));
    this.riding = id;
    if (id) this.hide();
    return this.how.ride?.(this, id) ?? true;
  }
  steerRide?(what: string) {
    return this.log("steer", what);
  }
  hour(h: number | null) {
    return this.log("hour", h);
  }
  inset(i: SceneOptions["inset"]) {
    this.o.inset = i;
    return this.log("inset", i.left, i.right, i.top, i.bottom);
  }
  played: (() => void) | null = null;
  play?(place: string, lines: TalkLine[], done: () => void) {
    this.log("play", place, lines.length);
    if (!house(place)) return false;
    this.hide();
    this.played = done;
    return true;
  }
  hush?() {
    return this.log("hush");
  }
  destroy() {
    this.log("destroy");
    this.dead = true;
  }
  /** what it was asked, of these kinds only */
  only(...kinds: string[]) {
    return this.did.filter((x) => kinds.includes(x.split(" ")[0]));
  }
}
/** What is different about a city, for a test. */
interface Toys {
  id?: string;
  rude?: boolean;
  /** what its drawing can't do */
  lacks?: (keyof CityScene)[];
  ride?(t: Toy, id: string | null): boolean;
  mount?(): Promise<void>;
  plug?: Partial<CityPlug<Town, Within>>;
  content?: Partial<Content<Town, Within>>;
  client?: Partial<CityPlug<Town, Within>["client"]>;
  /** a Snippbot is connected */
  chat?: boolean;
  /** what the sound is told */
  heard?: string[];
  /** its first picture comes later than the drawing itself */
  blank?: boolean;
}
const to = (id: string) => ({ to: "place", id }) as const;
const content: Content<Town, Within> = {
  name: (_, id) => (id === "toy" ? "Toyville" : (house(id)?.name ?? "")),
  glance: (s) => ({
    ...{ hour: s.hour, running: s.running, weather: s.weather, weatherNote: "Roofs are white", people: "2 people", light: s.light },
  }),
  tryWords: "a trade, such as bakery",
  landmarks: () => HOUSES.map((h) => h.id),
  places: () => ({
    about: "A town of three houses.",
    blocks: [
      { key: "all", title: "Buildings", rows: HOUSES.map((h) => ({ key: h.id, name: h.name, side: h.kind, go: to(h.id) })) },
      { key: "parts", title: "Parts", rows: [{ key: "north", name: "The north", go: { to: "part", id: "north" } }] },
    ],
  }),
  find: (_, words) =>
    HOUSES.filter((h) => `${h.name} ${h.kind}`.toLowerCase().includes(words.toLowerCase())).map((h) => ({ key: h.id, name: h.name, side: "found", go: to(h.id) })),
  part: (_, id) =>
    id === "north"
      ? { name: "The north", note: "Windy.", rows: HOUSES.filter((h) => h.part === id).map((h) => ({ key: h.id, name: h.name, go: to(h.id) })) }
      : null,
  place(s, id, inside) {
    const h = house(id);
    return (
      h && {
        ...{ id, name: h.name, kind: h.kind, about: `About ${h.name}.`, where: "On the hill.", now: "It is busy." },
        acts: [
          { id: "sell", name: "Sell it", what: "Sells one thing.", items: s.carry },
          { id: "sing", name: "Sing", what: "A song of yours.", words: true },
          { id: "swing", name: "Swing up", what: "Up on the wheel." },
        ],
        carry: `You carry: ${s.carry.join(", ")}.`,
        own: [{ key: "books", title: "Its books", text: "Two sacks." }],
        people: inside?.who.map((x) => {
          const p = PEOPLE.find((p) => p.id === x)!;
          return { key: x, name: p.name, line: p.job, side: "Works here", go: { to: "person" as const, id: x } };
        }),
        more: inside ? "And 3 more." : undefined,
        past: s.city.filter((e) => e.place?.id === id),
        near: HOUSES.filter((x) => x.part === h.part && x !== h).map((x) => ({ key: x.id, name: x.name, go: to(x.id) })),
        part: h.part === "north" ? { id: "north", name: "The north" } : undefined,
      }
    ) ?? null;
  },
  people: () => [{ key: "folk", title: "Citizens", rows: PEOPLE.map((p) => ({ key: p.id, name: p.name, line: p.job, go: { to: "person", id: p.id } })) }],
  person: (s, id) => {
    const p = PEOPLE.find((p) => p.id === id);
    return p
      ? {
          ...{ id, name: p.name, kind: p.job, now: "Is at work.", facts: [["Wants", "a new sail"]] as [string, string][] },
          places: [{ key: "at", name: house(p.at)!.name, side: "Is here now", go: to(p.at) }],
          blocks: [
            {
              key: "talks",
              title: "Talks",
              talks: [{ id: 4, hour: 30, place: { id: p.at, name: house(p.at)!.name }, lines: [{ who: "ada", name: "Ada Quill", text: "Good wind.", note: "a set answer" }] }],
            },
          ],
          past: s.city.filter((e) => e.who?.some((w) => w.id === id)),
        }
      : null;
  },
  city: (_, use) => [
    { key: "how", title: "How the city is doing", stats: [["42", "sacks"]] },
    { key: "own", title: "The great wheel", body: <button onClick={() => use.ride("wheel", "mill")}>Look at the wheel</button> },
  ],
  news: (s) => ({ city: s.city, you: s.you }),
};
const SHOW: Show<Town> = {
  name: "The Lantern Night",
  what: "Every lamp at once.",
  async run(use) {
    use.whole();
    use.light(22);
    await use.send(() => use.client.wait(5));
  },
};
/** One visit: the page, the city on it and its server. */
class Visit {
  now = town();
  toys: Toy[] = [];
  handles: (CityHandle | null)[] = [];
  errors = vi.spyOn(console, "error").mockImplementation(() => {});
  readonly client;
  readonly plug: CityPlug<Town, Within>;
  view!: ReturnType<typeof render>;
  constructor(how: Toys = {}) {
    const answer = (text: string, more: Partial<Town> = {}): Answer<Town> => {
      this.now = { ...this.now, ...more };
      return { ok: true, text, state: this.now };
    };
    const talk: ChatState = { on: true, lines: [], sees: true };
    const chat = how.chat && {
      chat: vi.fn(async (): Promise<ChatState> => talk),
      say: vi.fn(async (_text: string, _seen: Seen, _shot: string, _on: (p: Piece) => void) => {}),
      look: vi.fn(async (_seen: Seen) => {}),
    };
    this.client = {
      state: vi.fn(async (_?: AbortSignal) => this.now),
      inside: vi.fn(async (id: string): Promise<Within> => ({ who: PEOPLE.filter((p) => p.at === id).map((p) => p.id) })),
      act: vi.fn(async (place: string, action: string, words: string) => ({
        ...answer(`${action} at ${place}: ${words || "done"}.`),
        ...(action === "swing" && { ride: { id: "wheel", at: place } }),
      })),
      wait: vi.fn(async (n: number) => answer(`${n} hours later.`, { hour: this.now.hour + n })),
      run: vi.fn(async (on: boolean) => answer("", { running: on })),
      undo: vi.fn(async () => answer("Undone.", { made: this.now.made.slice(1) })),
      reset: vi.fn(async () => answer("As it was.", { you: [] })),
      ...chat,
      ...(how.client as object),
    };
    this.plug = {
      ...{ id: how.id ?? "toy", name: "Toy town", look: "city-toy", waiting: "Stacking the boxes…" },
      client: this.client,
      content: { ...content, ...how.content },
      mount: vi.fn(async (canvas: HTMLCanvasElement, _: Town, o: SceneOptions) => {
        await how.mount?.();
        const t = new Toy(canvas, o, how);
        this.toys.push(t);
        if (!how.blank) o.onPicture();
        return t;
      }),
      update: vi.fn(),
      fill: vi.fn(),
      rides: () => [
        { id: "wheel", name: "The great wheel", what: "Round and round." },
        { id: "raft", name: "Raft", what: "Down the river." },
        { id: "sledge", name: "Sledge", what: "Down the hill.", shut: "There is no snow on the hill." },
      ],
      show: () => SHOW,
      lights: { day: 12, dusk: 19, night: 23 },
      sound: () => ({ start: () => how.heard?.push("start"), stop: () => how.heard?.push("stop") }),
      asks: ["What is this?", "Paint it red."],
      made: (s) => s.made,
      warm: vi.fn(),
      ...how.plug,
    };
  }
  get toy() {
    return this.toys[this.toys.length - 1];
  }
  get desk() {
    return this.handles[this.handles.length - 1]!.desk;
  }
  page = (): ReactNode => <CityView city={this.plug} onScene={(h) => this.handles.push(h)} />;
  async open() {
    this.view = render(this.page());
    await tick();
    return this;
  }
}

// ------------------------------------------------------------ hands
let [W, H] = [1280, 800];
let calm = false;
const watchers = new Set<() => void>();
const visits: Visit[] = [];
beforeEach(() => {
  [W, H, calm] = [1280, 800, false];
  watchers.clear();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "performance"] });
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => W);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(() => H);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(readonly f: () => void) {}
      observe = () => void watchers.add(this.f);
      disconnect = () => void watchers.delete(this.f);
    },
  );
  window.matchMedia = (() => ({ matches: calm })) as never;
});
afterEach(() => {
  cleanup();
  // Whatever a test did: a city that is gone is asked nothing more, and is ended once.
  for (const t of visits.splice(0).flatMap((v) => v.toys)) {
    expect(t.late).toEqual([]);
    expect(t.only("destroy")).toHaveLength(1);
  }
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const build = (how?: Toys) => {
  const v = new Visit(how);
  visits.push(v);
  return v;
};
const enter = (how?: Toys) => build(how).open();
const tick = (ms = 0) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const resize = async (w: number, h: number) => {
  [W, H] = [w, h];
  act(() => watchers.forEach((f) => f()));
  await tick();
};
/** An answer that comes when the test says so. */
const later = <T,>() => {
  let [go, no]: [(x: T) => void, (e: unknown) => void] = [() => {}, () => {}];
  const is = new Promise<T>((a, b) => ([go, no] = [a, b]));
  return { is, go, no };
};
const all = (css: string, at: ParentNode = document) => [...at.querySelectorAll<HTMLElement>(css)];
const one = (css: string, at?: ParentNode) => {
  const found = all(css, at);
  if (found.length !== 1) throw new Error(`${found.length} of ${css}`);
  return found[0];
};
const textOf = (e: Element) => (e.textContent ?? "").replace(/\s+/g, " ").trim();
/** What a button is called: by its label, or its words without the arrow of a menu. */
const called = (e: Element) => e.getAttribute("aria-label") ?? textOf(e).replace(/ ?▾$/, "");
const find = (name: string | RegExp, at: ParentNode = document) => {
  const fits = (e: Element) => (typeof name === "string" ? called(e) === name : name.test(called(e)));
  const found = all("button", at).filter(fits);
  if (found.length !== 1) throw new Error(`${found.length} buttons are called ${name}: ${all("button", at).map(called).join(" | ")}`);
  return found[0] as HTMLButtonElement;
};
const has = (name: string | RegExp, at: ParentNode = document) =>
  all("button", at).some((e) => (typeof name === "string" ? called(e) === name : name.test(called(e))));
const press = async (name: string | RegExp, at?: ParentNode) => {
  const b = find(name, at);
  if (b.disabled || b.getAttribute("aria-disabled")) throw new Error(`${name} can't be pressed.`);
  fireEvent.click(b);
  await tick();
};
const bar = () => one(".cv-nav");
const page = () => one(".cv-body");
const canvas = () => one("canvas") as HTMLCanvasElement;
const menu = () => one(".cv-menu");
const toast = () => all(".cv-toast").map(textOf).join();
/** where one is, as the bar says it */
const spot = () => all(".cv-here").map((e) => [...e.children].map(textOf).join(": ")).join();
const head = () => textOf(one(".cv-body h2.tv-h2"));
const tabOn = () => textOf(one('[role="tab"][aria-selected="true"]'));
const tab = async (name: string) => {
  fireEvent.click(all('[role="tab"]').find((t) => textOf(t) === name)!);
  await tick();
};
const say = async (label: string | RegExp, value: string) => {
  fireEvent.change(within(document.body).getByLabelText(label), { target: { value } });
  await tick();
};
const pointer = (type: string, x: number, y: number, more: { button?: number; shiftKey?: boolean; touch?: boolean; on?: Element } = {}) => {
  const e = new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true, button: more.button ?? 0, shiftKey: more.shiftKey });
  Object.defineProperties(e, { pointerId: { value: 1 }, pointerType: { value: more.touch ? "touch" : "mouse" }, timeStamp: { value: performance.now() } });
  act(() => void (more.on ?? canvas()).dispatchEvent(e));
};
/** A press on the picture, some time after whatever was before it. */
const click = async (x: number, y: number, touch = false) => {
  act(() => visits.forEach((v) => v.toys.forEach((t) => t.dead || t.o.onPicture()))); // (a city draws all the time)
  await tick(600);
  for (const type of ["pointerdown", "pointerup"]) pointer(type, x, y, { touch });
  await tick();
};
const rest = async (x: number, y: number) => {
  await tick(600);
  pointer("pointermove", x, y);
  await tick();
};
const drag = (from: Point, to: Point, more = {}) => {
  pointer("pointerdown", ...from, more);
  pointer("pointermove", ...to, more);
  pointer("pointerup", ...to, more);
};
const key = async (k: string, on: Element = canvas(), more = {}) => {
  fireEvent.keyDown(on, { key: k, ...more });
  await tick();
};
/** A picture was drawn. */
const picture = async (v: Visit, after = 0) => {
  await tick(after);
  act(() => v.toy.o.onPicture());
};
const MILL: Point = [150, 150];
const BAKERY: Point = [450, 150];
const WELL: Point = [650, 150];

// ============================================================ the start
describe("while it opens", () => {
  it("says so, then shows its waiting card, and the panel works before the drawing does", async () => {
    const [answer, drawing] = [later<Town>(), later<void>()];
    const v = build({ mount: () => drawing.is });
    v.client.state.mockImplementationOnce(() => answer.is);
    await v.open();
    expect(v.plug.warm).toHaveBeenCalledTimes(1);
    expect(textOf(one("h1"))).toBe("Toy town");
    expect(textOf(page())).toBe("Opening Toy town.");
    expect(all('[role="tab"]').every((t) => (t as HTMLButtonElement).disabled)).toBe(true);
    expect(all("button", bar())).toEqual([]);
    answer.go(v.now);
    await tick();
    expect(textOf(one("h1"))).toBe("Toyville");
    expect(textOf(one(".cv-wait"))).toBe("Stacking the boxes…");
    expect(all("button", bar()).map(called)).toEqual(["Let an hour pass", "Time runs by itself"]);
    expect(canvas().getAttribute("aria-hidden")).toBe("true");
    // A building's page opens, with no way into a drawing that isn't there.
    await press(/^The Mill/, page());
    expect(head()).toBe("The Mill mill");
    expect(has("See Inside")).toBe(false);
    drawing.go();
    await tick();
    expect(all(".cv-wait")).toEqual([]);
    expect(canvas().getAttribute("role")).toBe("application");
    expect(canvas().tabIndex).toBe(0);
    expect(has("See Inside", page())).toBe(true);
    expect(v.handles).toHaveLength(1);
    expect(v.handles[0]!.scene).toBe(v.toy);
  });
  it("gives the drawing the newest state, also one that came while it was made", async () => {
    const drawing = later<void>();
    const v = build({ mount: () => drawing.is });
    await v.open();
    await press("Let an hour pass");
    drawing.go();
    await tick();
    expect(v.plug.update).toHaveBeenLastCalledWith(v.toy, v.now);
    expect(v.now.hour).toBe(39);
  });
  it("a drawing without its first picture is still being made: the card stays, and nothing of it can be pressed", async () => {
    const v = build({ blank: true });
    await v.open();
    expect(textOf(one(".cv-wait"))).toBe("Stacking the boxes…");
    expect(has("Whole city")).toBe(false);
    for (const type of ["pointerdown", "pointerup"]) pointer(type, ...MILL);
    await tick();
    expect(v.toy.did).toEqual([]);
    act(() => v.toy.o.onPicture());
    await tick();
    expect(all(".cv-wait")).toEqual([]);
    expect(v.handles).toHaveLength(1);
    await click(...MILL);
    expect(v.toy.only("open")).toEqual(["open mill all"]);
  });
  it.each(["leaves", "fails"] as const)("one that %s before its first picture is put away", async (how) => {
    const v = build({ blank: true });
    await v.open();
    if (how === "leaves") v.view.unmount();
    else act(() => v.toy.o.onFail("the card was lost"));
    await tick();
    expect(v.toy.did).toEqual(["destroy"]);
    if (how === "fails") expect(textOf(one(".cv-wait p"))).toContain("The drawing of the city couldn't be made.");
  });
  it("a city whose words don't know the city itself keeps the name of its plug", async () => {
    for (const name of [(_: Town, id: string) => house(id)?.name ?? id, (_: Town, id: string) => house(id)?.name ?? ""]) {
      await enter({ content: { name } });
      expect(textOf(one("h1"))).toBe("Toy town");
      cleanup();
    }
  });
  it("a server that refuses says why, and is asked again by the button and by itself", async () => {
    const v = build();
    v.client.state.mockRejectedValueOnce(new TownError("The gate is shut.", "failed")).mockRejectedValueOnce(new Error("socket 5"));
    await v.open();
    expect(textOf(one('[role="alert"]'))).toMatch(/^Toy town didn't open ?The gate is shut\. This page tries again by itself\./);
    await press("Try again");
    // What only a programmer reads isn't shown.
    expect(textOf(page())).toContain("Something went wrong.");
    expect(textOf(page())).not.toContain("socket");
    await tick(15_000);
    expect(textOf(one("h1"))).toBe("Toyville");
  });
  it("a server that never answers is given up after 12 seconds and asked again", async () => {
    // It need not know what a signal is: the contract lets a client leave it out.
    const v = build();
    v.client.state.mockImplementationOnce(() => new Promise(() => {}));
    await v.open();
    await tick(11_900);
    expect(all('[role="alert"]')).toEqual([]);
    await tick(200);
    expect(textOf(one('[role="alert"]'))).toContain("Toy town didn't open");
    await tick(3000);
    expect(v.client.state).toHaveBeenCalledTimes(2);
    expect(textOf(one("h1"))).toBe("Toyville");
  });
  it("a request is told to stop when its time is up", async () => {
    const v = build();
    let signal: AbortSignal | undefined;
    v.client.state.mockImplementationOnce((x) => ((signal = x), new Promise(() => {})));
    await v.open();
    expect(signal!.aborted).toBe(false);
    await tick(12_000);
    expect(signal!.aborted).toBe(true);
  });
  it("without 3D, or when the drawing breaks, there is a card with a way to try again, and the rest works", async () => {
    let fault: unknown = new NoThreeD();
    const v = build({ mount: async () => { if (fault) throw fault; } });
    await v.open();
    expect(textOf(one(".cv-wait p"))).toBe("This browser can't draw the city in 3D. Everything in it is still in the panel.");
    expect(has("Whole city")).toBe(false);
    await press(/^The Mill/, page());
    expect(head()).toBe("The Mill mill");
    fault = new Error("a wall is missing");
    await press("Try again");
    expect(textOf(one(".cv-wait p"))).toBe("The drawing of the city couldn't be made. Everything in it is still in the panel.");
    fault = new TypeError("Failed to fetch dynamically imported module");
    await press("Try again");
    expect(textOf(one(".cv-wait p"))).toBe("A part of the city's drawing didn't arrive. Everything in it is still in the panel.");
    // The browser remembers a part that didn't come, so only a fresh page helps.
    expect(called(find(/again/, one(".cv-wait")))).toBe("Load the page again");
    expect(v.handles.every((h) => h === null)).toBe(true);
  });
  it("a drawing that breaks later is put away, isn't asked anything more, and can be made again", async () => {
    const v = await enter();
    const [first, was] = [v.toy, canvas()];
    await click(...MILL);
    act(() => first.o.onFail("the card was lost"));
    await tick();
    expect(first.dead).toBe(true);
    expect(textOf(one(".cv-wait"))).toContain("The drawing of the city stopped. Everything in it is still in the panel.");
    expect(has("Exterior")).toBe(false);
    expect(spot()).toBe("");
    // Everything in the panel works all the same.
    await press("All places");
    await press(/^Bakery by the Gate/, page());
    expect(head()).toBe("Bakery by the Gate bakery");
    expect(has("See Inside")).toBe(false);
    await press("Try again");
    expect(v.toys).toHaveLength(2);
    expect(canvas()).not.toBe(was); // a canvas that lost its card gives no second one
    expect(all(".cv-wait")).toEqual([]);
    await click(...BAKERY);
    expect(v.toy.only("open")).toEqual(["open bakery all"]);
  });
  it("content that can't be drawn doesn't take the page down for good", async () => {
    let bad = true;
    const v = await enter({ content: { places: (s) => { if (bad) throw new Error("no such place"); return content.places(s); } } });
    expect(textOf(one('[role="alert"]'))).toBe("Toy town can't be shown.Nothing in it is lost.Try again");
    bad = false;
    await press("Try again");
    expect(textOf(one("h1"))).toBe("Toyville");
    expect(v.toys.filter((t) => !t.dead)).toHaveLength(1);
  });
  it("another city in the same place begins anew, with nothing of the one before", async () => {
    const [a, b] = [build(), build({ id: "other", content: { name: (_, id) => (id === "other" ? "Otherburg" : "") } })];
    await a.open();
    await click(...MILL);
    b.client.state.mockImplementationOnce(() => new Promise(() => {}));
    a.view.rerender(b.page());
    await tick();
    expect(a.toy.dead).toBe(true);
    expect(textOf(page())).toBe("Opening Toy town.");
    await tick(15_000);
    expect(textOf(one("h1"))).toBe("Otherburg");
    expect(spot()).toBe("");
    b.view = a.view;
  });
  it("a drawing and a plug may give back what they like where nothing is promised", async () => {
    const v = await enter({ rude: true, plug: { warm: () => Promise.resolve() as never } });
    await press("Names");
    await press(/^Light/);
    await press("Night", menu());
    await click(...MILL);
    await press("Full picture");
    v.view.unmount();
    expect(v.errors.mock.calls.map((c) => String(c[0]))).toEqual([]);
  });
});

describe("when it closes", () => {
  it("nothing is left: no listener, no timer, no watcher, no drawing, no handle", async () => {
    const targets = [window, document];
    const on = countListeners(...targets);
    const before = on();
    const v = await enter({ chat: true });
    await rest(...MILL);
    await click(...WELL);
    await click(310, 310); // somebody tells who they are
    await click(500, 500); // a ring
    await press(/^Rides/);
    await press("Let an hour pass"); // a message
    v.view.unmount();
    expect(vi.getTimerCount()).toBe(0);
    expect(on()).toBe(before);
    expect(watchers.size).toBe(0);
    expect(v.handles[v.handles.length - 1]).toBeNull();
    const asked = v.client.state.mock.calls.length;
    await tick(60_000);
    expect(v.client.state).toHaveBeenCalledTimes(asked);
  });
  it("one that takes too long offers a fresh page", async () => {
    const drawing = later<void>();
    const v = build({ mount: () => drawing.is });
    await v.open();
    await tick(44_000);
    expect(textOf(one(".cv-wait"))).toBe("Stacking the boxes…");
    await tick(1_000);
    expect(textOf(one(".cv-wait p"))).toContain("This takes longer than it should.");
    expect(has("Load the page again")).toBe(true);
    drawing.go(); // and it may come all the same
    await tick();
    expect(all(".cv-wait")).toEqual([]);
  });
  it.each(["at", "open", "tagged", "zoom"] as const)("one that breaks over %s says so, and leaves no page whose buttons do nothing", async (what) => {
    const v = await enter();
    const was = v.toy;
    (was as unknown as Record<string, unknown>)[what] = () => { throw new Error("a wall is missing"); }; // prettier-ignore
    if (what === "zoom") fireEvent.keyDown(canvas(), { key: "+" });
    else await (what === "tagged" ? rest : click)(...MILL);
    await tick();
    expect(textOf(one(".cv-wait p"))).toContain("The drawing of the city stopped.");
    expect(was.dead).toBe(true);
    await press("Try again");
    expect(all(".cv-wait")).toEqual([]);
    await click(...MILL);
    expect(v.toy.shown).toMatchObject({ what: "inside", id: "mill" });
  });
  it("one that breaks over what the city tells it takes only itself away", async () => {
    const v = await enter();
    v.plug.update = vi.fn(() => { throw new Error("a wall is missing"); }); // prettier-ignore
    v.now = { ...v.now, hour: 40 };
    await tick(15_000);
    expect(textOf(one(".cv-wait p"))).toContain("The drawing of the city stopped.");
    expect(v.toy.dead).toBe(true);
    expect(textOf(page())).toContain("A town of three houses.");
    v.plug.update = vi.fn();
    await press("Try again");
    expect(all(".cv-wait")).toEqual([]);
    expect(has("Whole city")).toBe(true);
  });
  it.each(["inset", "hour"] as const)("one that breaks over its first %s isn't taken for one that is there", async (what) => {
    const v = build();
    const mount = v.plug.mount;
    let bad = true;
    v.plug.mount = async (...a) => {
      const t = (await mount(...a)) as Toy;
      if (bad) (t as unknown as Record<string, unknown>)[what] = () => a[2].onFail("the card was lost");
      return t;
    };
    await v.open();
    expect(textOf(one(".cv-wait p"))).toBe("The drawing of the city couldn't be made. Everything in it is still in the panel.");
    expect(has("Whole city")).toBe(false);
    expect(v.toy.dead).toBe(true);
    bad = false;
    await press("Try again");
    expect(has("Whole city")).toBe(true);
  });
  it("another object for the same city changes nothing", async () => {
    const v = await enter();
    await click(...MILL);
    v.view.rerender(<CityView city={{ ...v.plug }} onScene={(h) => v.handles.push(h)} />);
    await tick();
    expect(v.toys).toHaveLength(1);
    expect(spot()).toBe("The Mill: all 3 floors");
    await press("Zoom in");
  });
  it("a drawing that is ready only then is ended at once", async () => {
    const drawing = later<void>();
    const v = build({ mount: () => drawing.is });
    await v.open();
    v.view.unmount();
    drawing.go();
    await tick();
    expect(v.toy.did).toEqual(["destroy"]);
    expect(v.handles.every((h) => h === null)).toBe(true);
  });
  it("with everything still pending: the requests are stopped and lead to no others", async () => {
    const v = build({ chat: true });
    const [state, waited, said] = [later<Town>(), later<Answer<Town>>(), later<void>()];
    await v.open();
    await tab("Chat");
    let tell: (p: Piece) => void = () => {};
    v.client.say!.mockImplementationOnce((_, __, ___, on) => ((tell = on), said.is));
    await press("What is this?");
    let signal: AbortSignal | undefined;
    v.client.state.mockImplementation((x) => ((signal = x), state.is));
    await tick(15_000);
    v.client.wait.mockImplementationOnce(() => waited.is);
    await press("Let an hour pass");
    v.view.unmount();
    expect(signal!.aborted).toBe(true);
    await tick();
    expect(vi.getTimerCount()).toBe(0);
    const calls = () => Object.values(v.client).map((f) => vi.mocked(f as () => void).mock.calls.length);
    const before = calls();
    tell({ t: "show", ride: "wheel" });
    tell({ t: "did" });
    said.go();
    waited.go({ ok: true, text: "Late.", state: v.now, ride: { id: "wheel" } });
    state.go(v.now);
    await tick(60_000);
    expect(calls()).toEqual(before);
    expect(vi.getTimerCount()).toBe(0);
  });
  it("whatever was only being read ends with the page", async () => {
    const v = build({ chat: true });
    const signals: (AbortSignal | undefined)[] = [];
    await v.open();
    v.client.inside.mockImplementationOnce(((_: string, x?: AbortSignal) => (signals.push(x), new Promise(() => {}))) as never);
    await click(...MILL);
    v.client.say!.mockImplementationOnce(((...a: unknown[]) => (signals.push(a[4] as AbortSignal), new Promise(() => {}))) as never);
    await tab("Chat");
    await press("What is this?");
    expect(signals.map((x) => x?.aborted)).toEqual([false, false]);
    v.view.unmount();
    expect(signals.map((x) => x?.aborted)).toEqual([true, true]);
    await tick();
    expect(vi.getTimerCount()).toBe(0);
  });
  it("in the middle of a change by the guide, too", async () => {
    const v = build({ chat: true });
    await v.open();
    const said = later<void>();
    v.client.say!.mockImplementationOnce((_, __, ___, on) => (on({ t: "did" }), said.is));
    await tab("Chat");
    await press("Paint it red.");
    await tick(100);
    v.view.unmount();
    expect(vi.getTimerCount()).toBe(0);
    // And while the city is asked what the change made of it.
    const w = build({ chat: true });
    await w.open();
    w.client.say!.mockImplementationOnce((_, __, ___, on) => (on({ t: "did" }), said.is));
    w.client.state.mockImplementation(() => new Promise(() => {}));
    await tab("Chat");
    await press("Paint it red.");
    w.view.unmount();
    await tick();
    expect(vi.getTimerCount()).toBe(0);
  });
  it("opened twice at once, as React does while one works on it, there is one city", async () => {
    const v = build();
    v.view = render(<StrictMode>{v.page()}</StrictMode>);
    await tick();
    expect(v.toys.filter((t) => !t.dead)).toHaveLength(1);
    await click(...MILL);
    expect(spot()).toContain("The Mill");
  });
});

// ============================================================ the bar
describe("the bar", () => {
  const VIEWS = ["Zoom in", "Zoom out", "Turn left", "Turn right", "Look from higher", "Look from lower"];
  const CITY = ["Whole city", "Rides", "Light: City time", "Names", "Sound", "Let an hour pass", "Time runs by itself", ...VIEWS, "Full picture"];
  it("has the same buttons in the same order, in the city, in a building and outside it", async () => {
    await enter();
    const words = () => all("button", bar()).map(called);
    expect(words()).toEqual(CITY);
    await click(...MILL);
    expect(words()).toEqual(["Back to the city", "Exterior", ...CITY.slice(1)]);
    await press("Exterior");
    expect(words()).toEqual(["Back to the city", "See Inside", ...CITY.slice(1)]);
    await press("Back to the city");
    expect(words()).toEqual(CITY);
    await press("Rides");
    await press(/^The great wheel/, menu());
    expect(words()).toEqual(["Back to the city", ...CITY.slice(1)]);
  });
  it("what a city hasn't leaves no button", async () => {
    await enter({
      plug: { rides: undefined, show: undefined, sound: undefined },
      client: { run: undefined },
    });
    expect(all("button", bar()).map(called)).toEqual(["Whole city", "Light: City time", "Names", "Let an hour pass", ...VIEWS, "Full picture"]);
    expect(all('[role="tab"]').map(textOf)).toEqual(["Places", "People", "City", "News"]); // nobody to talk to
    cleanup();
    // One event and no ride is a menu all the same.
    await enter({ plug: { rides: () => [] } });
    await press("Rides");
    expect(all("button", menu()).map(called)).toEqual(["The Lantern NightEvery lamp at once."]);
  });
  it("in a recording one can look, and do nothing", async () => {
    const v = await enter({ client: { tour: true } });
    expect(has("Let an hour pass")).toBe(false);
    expect(has("Time runs by itself")).toBe(false);
    await click(...MILL);
    expect(textOf(page())).toContain("This is a recorded tour, so places can only be looked at.");
    expect(textOf(page())).toContain("Sells one thing.");
    for (const x of ["Sell it", "Sing", "Swing up"]) expect(has(x)).toBe(false);
    await tab("City");
    expect(textOf(page())).not.toContain("Let time pass");
    await tab("News");
    expect(has("Put the city back")).toBe(false);
    expect(v.client.act).not.toHaveBeenCalled();
  });
  it("says where one is, how the city is, and what time it is", async () => {
    const v = await enter();
    expect(textOf(one(".cv-title p"))).toBe("2 people");
    expect(textOf(one(".cv-clock"))).toBe("Day 2, 14:00");
    expect(textOf(one(".cv-sky"))).toBe("SnowRoofs are white");
    expect(one(".cv-sky").className).not.toContain("cv-alarm");
    expect(spot()).toBe("");
    await click(...MILL);
    expect(spot()).toBe("The Mill: all 3 floors");
    await press("Exterior");
    expect(spot()).toBe("The Mill: Its outside.");
    await click(...BAKERY);
    expect(spot()).toBe("Bakery by the Gate: Its inside.");
    fireEvent.click(one(".cv-sky"));
    await tick();
    expect(tabOn()).toBe("City");
    v.now = { ...v.now, weather: "Storm" };
    await tick(15_000);
    expect(textOf(one(".cv-sky"))).toContain("Storm");
  });
  it("the buttons of the view go as far as they do in every city", async () => {
    const v = await enter();
    v.toy.did = [];
    for (const x of VIEWS) await press(x);
    const n = (x: number) => +x.toFixed(4);
    expect(v.toy.did).toEqual([
      `zoom ${n(1 / BUTTON.nearer)} ${PACE.wheel}`,
      `zoom ${BUTTON.nearer} ${PACE.wheel}`,
      `turn ${-BUTTON.turn} 0 ${PACE.turn}`,
      `turn ${BUTTON.turn} 0 ${PACE.turn}`,
      `turn 0 ${BUTTON.lean} ${PACE.turn}`,
      `turn 0 ${-BUTTON.lean} ${PACE.turn}`,
    ]);
    await press("Whole city");
    expect(v.toy.did.slice(-1)).toEqual(["whole"]);
  });
  it("an hour passes, once, and the city says so", async () => {
    const v = await enter();
    const answer = later<Answer<Town>>();
    v.client.wait.mockImplementationOnce(() => answer.is);
    await press("Let an hour pass");
    expect(v.client.wait).toHaveBeenCalledWith(1);
    for (const x of ["Let an hour pass", "Time runs by itself"]) {
      expect(find(x).getAttribute("aria-busy")).toBe("true");
      fireEvent.click(find(x));
    }
    expect(v.client.wait).toHaveBeenCalledTimes(1);
    expect(v.client.run).not.toHaveBeenCalled();
    v.now = { ...v.now, hour: 39 };
    answer.go({ ok: true, text: "It snowed.", state: v.now });
    await tick();
    expect(textOf(one(".cv-clock"))).toBe("Day 2, 15:00");
    expect(toast()).toBe("It snowed.");
    await tick(6000);
    expect(toast()).toBe("");
  });
  it("time is stopped and let go again, and the button says how it is", async () => {
    const v = await enter();
    const b = () => find("Time runs by itself").getAttribute("aria-pressed");
    expect(b()).toBe("true");
    await press("Time runs by itself");
    expect(v.client.run).toHaveBeenLastCalledWith(false);
    expect(b()).toBe("false");
    await press("Time runs by itself");
    expect(v.client.run).toHaveBeenLastCalledWith(true);
    expect(b()).toBe("true");
  });
  it("a refusal and a fault are told apart from what went well, and change nothing", async () => {
    const v = await enter();
    v.client.wait.mockResolvedValueOnce({ ok: false, text: "The clock is stuck.", state: v.now });
    await press("Let an hour pass");
    expect(one(".cv-toast").className).toContain("cv-bad");
    expect(toast()).toBe("The clock is stuck.");
    v.client.wait.mockRejectedValueOnce(new TownError("The city can't be reached.", "offline"));
    await press("Let an hour pass");
    expect(toast()).toBe("The city can't be reached.");
    expect(find("Let an hour pass").getAttribute("aria-busy")).toBeNull();
    expect(textOf(one(".cv-clock"))).toBe("Day 2, 14:00");
  });
  it("the way out has its name, and is only there when there is one", async () => {
    const v = await enter();
    expect(has(/Snippville/)).toBe(false);
    const go = vi.fn();
    v.view.rerender(<CityView city={v.plug} onLeave={{ name: "Down to Snippville", go }} />);
    await press("Down to Snippville");
    expect(go).toHaveBeenCalledTimes(1);
    expect(v.toys).toHaveLength(1);
  });
});

// ============================================================ how the city stands
describe("a server that is late, wrong or away", () => {
  it("an answer asked for before something was done doesn't undo it", async () => {
    const v = await enter();
    const old = later<Town>();
    v.client.state.mockImplementationOnce(() => old.is);
    const was = v.now;
    await tick(15_000);
    await press("Let an hour pass");
    old.go(was);
    await tick();
    expect(textOf(one(".cv-clock"))).toBe("Day 2, 15:00");
  });
  it("away for a while, the page stays with a line about it, and the line goes again", async () => {
    const v = await enter();
    v.client.state.mockRejectedValueOnce(new TownError("The city can't be reached.", "offline"));
    await tick(15_000);
    expect(textOf(one(".cv-banner"))).toBe("The city can't be reached. This is how it was a moment ago. Trying again.");
    expect(textOf(page())).toContain("A town of three houses.");
    await tick(15_000);
    expect(all(".cv-banner")).toEqual([]);
  });
  it("it says so over the picture while the panel is away", async () => {
    const v = await enter();
    await press("Full picture");
    v.client.state.mockRejectedValueOnce(new TownError("The city can't be reached.", "offline"));
    await tick(15_000);
    expect(toast()).toBe("The city can't be reached. This is how it was a moment ago. Trying again.");
    await press("Full picture");
    expect(toast()).toBe("");
    expect(textOf(one(".cv-banner"))).toContain("The city can't be reached.");
  });
  it("one that hangs doesn't stop the asking", async () => {
    const v = await enter();
    v.client.state.mockImplementationOnce(() => new Promise(() => {}));
    await tick(15_000);
    v.now = { ...v.now, hour: 40 };
    await tick(30_000);
    expect(textOf(one(".cv-clock"))).toBe("Day 2, 16:00");
  });
  it("one that hangs over something that was done gives the buttons back, says so, and is asked how it stands", async () => {
    const v = await enter();
    const slow = later<Answer<Town>>();
    v.client.wait.mockImplementationOnce(() => slow.is);
    await press("Let an hour pass");
    expect(find("Let an hour pass").getAttribute("aria-disabled")).toBe("true");
    await tick(59_000);
    expect(find("Let an hour pass").getAttribute("aria-disabled")).toBe("true");
    v.now = { ...v.now, hour: 41 }; // it did it all the same
    await tick(1_000);
    expect(toast()).toBe("The city hasn't answered. It may still do it.");
    expect(find("Let an hour pass").getAttribute("aria-disabled")).toBe(null);
    expect(textOf(one(".cv-clock"))).toBe("Day 2, 17:00");
    // An answer after that changes nothing.
    slow.go({ ok: true, text: "Late.", state: { ...v.now, hour: 39 } });
    await tick();
    expect(textOf(one(".cv-clock"))).toBe("Day 2, 17:00");
  });
  it("an answer to something done before the guide's change doesn't take that back", async () => {
    const v = build({ chat: true });
    const [slow, said] = [later<Answer<Town>>(), later<void>()];
    let tell: (p: Piece) => void = () => {};
    await v.open();
    v.client.say!.mockImplementationOnce((_, __, ___, on) => ((tell = on), said.is));
    await tab("Chat");
    await press("Paint it red.");
    v.client.wait.mockImplementationOnce(() => slow.is);
    await press("Let an hour pass");
    const before = v.now;
    v.now = { ...v.now, made: [{ text: "The door is red.", hour: 38 }] };
    act(() => tell({ t: "did" }));
    await tick(1000);
    expect(all(".cv-made")).toHaveLength(1);
    slow.go({ ok: true, text: "", state: before });
    await tick();
    expect(all(".cv-made")).toHaveLength(1);
    said.go();
    await tick();
  });
  it("a Snippbot that says nothing for two minutes doesn't hold the chat", async () => {
    const v = build({ chat: true });
    await v.open();
    await tab("Chat");
    let tell: (p: Piece) => void = () => {};
    v.client.say!.mockImplementationOnce((_, __, ___, on) => ((tell = on), new Promise(() => {})));
    await press("What is this?");
    await tick(100_000);
    act(() => tell({ t: "text", text: "A mill" })); // a word begins the wait anew
    await tick(100_000);
    expect(textOf(page())).toContain("A mill");
    expect(textOf(page())).not.toContain("two minutes");
    await tick(20_000);
    expect(textOf(page())).toContain("Your Snippbot hasn't said anything for two minutes.");
    v.client.say!.mockClear();
    await say(/^Ask about/, "And now?");
    await press("Send");
    expect(v.client.say).toHaveBeenCalledTimes(1);
  });
  it("a talk that can't be had at first is asked for again, also when the server hangs", async () => {
    const v = build({ chat: true });
    v.client.chat!.mockImplementationOnce(() => new Promise(() => {}));
    await v.open();
    await tab("Chat");
    expect(textOf(page())).toContain("Looking for your Snippbot.");
    await tick(12_000);
    await tick(3_000);
    expect(textOf(page())).toContain("Ask about what you see");
  });
  it("who is inside: only of the place that is open, and the newest answer counts", async () => {
    const v = await enter();
    const [slow, fast] = [later<Within>(), later<Within>()];
    v.client.inside.mockImplementationOnce(() => slow.is).mockImplementationOnce(() => fast.is);
    await click(...MILL);
    await press("Let an hour pass"); // it is asked again as the city lives on
    expect(v.client.inside.mock.calls.map(([id]) => id)).toEqual(["mill", "mill"]);
    fast.go({ who: ["ada"] });
    await tick();
    expect(textOf(page())).toContain("Ada Quill");
    expect(v.plug.fill).toHaveBeenLastCalledWith(v.toy, { who: ["ada"] });
    slow.go({ who: ["tam"] });
    await tick();
    expect(textOf(page())).not.toContain("Tam Reed");
    expect(v.plug.fill).toHaveBeenCalledTimes(1);
  });
  it("who is in the place before isn't shown in the next", async () => {
    const v = await enter();
    const slow = later<Within>();
    v.client.inside.mockImplementationOnce(() => slow.is);
    await click(...MILL);
    v.client.inside.mockImplementationOnce(() => new Promise(() => {}));
    await press(/^Bakery by the Gate/, page());
    slow.go({ who: ["ada"] });
    await tick();
    expect(textOf(page())).not.toContain("Ada Quill");
    expect(v.plug.fill).not.toHaveBeenCalled();
  });
  it("a server that never says who is inside is given up after half a minute, and isn't left asked", async () => {
    const v = await enter();
    const signals: AbortSignal[] = [];
    v.client.inside.mockImplementation(((_: string, x: AbortSignal) => (signals.push(x), new Promise(() => {}))) as never);
    await click(...MILL);
    await tick(29_000);
    expect(signals[0].aborted).toBe(false);
    const before = page().textContent;
    await tick(2_000);
    expect(signals[0].aborted).toBe(true);
    expect(page().textContent).not.toBe(before);
    await tick(60_000);
    expect(signals.filter((x) => !x.aborted).length).toBeLessThan(4);
    v.view.unmount();
    expect(signals.every((x) => x.aborted)).toBe(true);
  });
  it("when it can't say who is inside, the bar and the page say that, until it can", async () => {
    const v = await enter();
    v.client.inside.mockRejectedValueOnce(new Error("no"));
    await click(...MILL);
    expect(spot()).toBe("The Mill: The city didn't say who is inside. Trying again.");
    expect(textOf(page())).toContain("The city didn't say who is here. Trying again.");
    v.now = { ...v.now };
    await tick(15_000);
    expect(spot()).toBe("The Mill: all 3 floors");
    expect(textOf(page())).toContain("Ada Quill");
  });
});

// ============================================================ the picture
describe("the hand on the picture", () => {
  it("click and grab, up or down: the picture goes with it, and never nearer or further", async () => {
    const v = await enter();
    for (const [from, to] of [[[500, 500], [500, 380]], [[500, 380], [500, 620]], [MILL, [150, 400]]] as [Point, Point][]) {
      v.toy.did = [];
      drag(from, to);
      expect(v.toy.only("move", "zoom", "turn")).toEqual([`move 0 ${to[1] - from[1]} ${PACE.hand}`]);
      expect(v.toy.only("open", "aim")).toEqual([]);
    }
    v.toy.did = [];
    drag([500, 500], [560, 500]);
    expect(v.toy.only("move", "zoom", "turn")).toEqual([`turn ${+(-60 * TURN).toFixed(4)} 0 ${PACE.hand}`]);
    v.toy.did = [];
    drag([500, 500], [500, 540], { shiftKey: true });
    expect(v.toy.only("move", "zoom", "turn")).toEqual([`turn 0 ${+(40 * TILT).toFixed(4)} ${PACE.hand}`]);
  });
  it("only the wheel goes nearer, and the page itself never scrolls with it", async () => {
    const v = await enter();
    v.toy.did = [];
    const e = new WheelEvent("wheel", { deltaY: -100, bubbles: true, cancelable: true });
    canvas().dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
    expect(v.toy.did.map((x) => x.split(" ")[0])).toEqual(["zoom"]);
    expect(+v.toy.did[0].split(" ")[1]).toBeLessThan(1);
  });
  it("a double click goes in, and its second press doesn't go on to a floor", async () => {
    const v = await enter();
    await click(...MILL);
    for (const type of ["pointerdown", "pointerup"]) pointer(type, 400, 300);
    await tick();
    expect(v.toy.only("open", "aim")).toEqual(["open mill all"]);
    await click(400, 300);
    expect(v.toy.only("open", "aim")).toHaveLength(2);
  });
  it("a press waits while the drawing can't say yet what is where, and is done once it can", async () => {
    const v = await enter();
    const kept: (() => void)[] = [];
    let ready = false;
    (v.toy as CityScene).waits = (press) => (!ready && press && kept.push(press), !ready);
    await rest(...MILL);
    expect(all(".cv-tag")).toEqual([]);
    expect(canvas().style.cursor).toBe("grab");
    await click(...MILL);
    expect([v.toy.asked, spot()]).toEqual([[], ""]);
    ready = true;
    expect(kept).toHaveLength(1);
    act(() => kept[0]());
    await tick();
    expect(v.toy.only("open")).toEqual(["open mill all"]);
    expect(spot()).toBe("The Mill: all 3 floors");
  });
  it("one press on a building goes in, with all floors, and its page opens", async () => {
    const v = await enter();
    await click(...MILL);
    expect(v.toy.only("open")).toEqual(["open mill all"]);
    expect(head()).toBe("The Mill mill");
    expect(v.handles[0]!.desk.view).toMatchObject({ what: "inside", id: "mill", floor: "all" });
    // From one building into the next.
    await press("Back to the city");
    await click(...BAKERY);
    expect(head()).toBe("Bakery by the Gate bakery");
    expect(v.toy.only("open", "leave")).toEqual(["open mill all", "leave", "open bakery all"]);
  });
  it("a finger presses, too, and is given some room", async () => {
    const v = await enter();
    await click(...MILL, true);
    expect(v.toy.asked).toEqual([[150, 150, 8]]);
    expect(spot()).toContain("The Mill");
  });
  it("a building without an inside is shown from outside, and nothing offers to go in", async () => {
    await enter();
    await click(...WELL);
    expect(spot()).toBe("The Old Well: Its outside.");
    expect(head()).toBe("The Old Well well");
    expect(has("Exterior")).toBe(false);
    // A button that does nothing is worse than none.
    expect(has("See Inside")).toBe(false);
    expect(all(".cv-steps")).toEqual([]);
    await press("Back to the city");
    expect(spot()).toBe("");
    // From the city its page still leads there, and says what one gets to see.
    expect(has("See Inside", page())).toBe(false);
    await press("Exterior", page());
    expect(spot()).toBe("The Old Well: Its outside.");
    await press("Back to the city");
    await rest(...WELL);
    expect(textOf(one(".cv-tag"))).toBe("The Old Well");
  });
  it("the pointer over a building shows its name with See Inside, and a press on that goes in", async () => {
    const v = await enter();
    await rest(...MILL);
    const tag = one(".cv-tag");
    expect(textOf(tag)).toBe("The MillSee Inside");
    // (all of it is in what the panel leaves free)
    expect(tag.style.transform).toBe("translate(clamp(8.0px, 150.0px - 50%, 867.0px - 100%), max(20px, 100.0px - 100%))");
    expect(canvas().style.cursor).toBe("pointer");
    expect(v.toy.tag).toBe("mill");
    // It goes with its building, without the page being drawn again.
    act(() => void v.toy.move(40, 20, 1));
    await picture(v);
    expect(one(".cv-tag").style.transform).toContain("190.0px - 50%, 867.0px - 100%), max(20px, 120.0px - 100%)");
    tag.getBoundingClientRect = () => ({ left: 120, right: 260, top: 60, bottom: 120, width: 140, height: 60 }) as DOMRect;
    await click(190, 70);
    expect(v.toy.only("open")).toEqual(["open mill all"]);
    expect(all(".cv-tag")).toEqual([]);
    expect(v.toy.tag).toBeNull();
  });
  it("at a building's edge a mouse opens what the name says, also when it slips while it presses", async () => {
    const v = await enter();
    const edge = 200;
    // (the quick answer takes the mill to be a little wider than the exact one)
    Object.assign(v.toy, { over: (x: number, y: number) => v.toy.at(x - 6, y, 0) });
    expect(v.toy.at(edge - 1, MILL[1], 0)).toEqual({ kind: "building", id: "mill" });
    expect(v.toy.at(edge + 2, MILL[1], 0)).toEqual({ kind: "ground" });
    await rest(edge + 2, MILL[1]);
    expect(textOf(one(".cv-tag"))).toBe("The MillSee Inside");
    await tick(600);
    pointer("pointerdown", edge + 2, MILL[1]);
    pointer("pointermove", edge + 4, MILL[1] + 1);
    pointer("pointerup", edge + 4, MILL[1] + 1);
    await tick();
    expect(v.toy.only("open")).toEqual(["open mill all"]);
  });
  it("on the street, on somebody and in the sky", async () => {
    const v = await enter();
    await click(500, 500);
    const ring = one(".cv-ring");
    expect([ring.style.left, ring.style.top]).toEqual(["500px", "500px"]);
    expect(v.toy.only("aim")).toEqual(["aim 500 500"]);
    await tick(900);
    expect(all(".cv-ring")).toEqual([]);
    await click(345, 310);
    expect(textOf(one(".cv-told"))).toBe("Somebody with a rope");
    expect(tabOn()).toBe("Places"); // they have no page
    await click(305, 310);
    expect(textOf(one(".cv-told"))).toBe("Ada Quill, a miller");
    expect([tabOn(), head()]).toEqual(["People", "Ada Quill miller"]);
    await tick(9000);
    expect(all(".cv-told")).toEqual([]);
    await click(500, 20);
    expect(v.toy.only("aim", "open")).toEqual(["aim 500 500"]);
  });
  it("the keys: floors, in, out, and the picture", async () => {
    const v = await enter();
    v.toy.pan = [W / 2 - 210 - 150, 250]; // the mill in the middle of what the panel leaves free
    const middle = v.toy.middle();
    await key("Enter");
    expect(v.toy.asked).toEqual([[...middle, NEAR_MIDDLE]]);
    expect(spot()).toBe("The Mill: all 3 floors");
    await key("PageUp");
    expect(spot()).toBe("The Mill: ground floor");
    await key("PageUp");
    expect(spot()).toBe("The Mill: 2nd floor");
    await key("PageDown");
    await key("PageDown");
    expect(spot()).toBe("The Mill: all 3 floors");
    await key("Escape");
    expect(spot()).toBe("");
    v.toy.did = [];
    await key("ArrowUp");
    await key("+");
    expect(v.toy.did.map((x) => x.split(" ")[0])).toEqual(["move", "zoom"]);
  });
  it("Escape goes back from anywhere on the page, one step at a time", async () => {
    await enter();
    await press("Full picture");
    await click(...MILL);
    await press(/^Light/);
    await key("Escape", document.activeElement!);
    expect(all(".cv-menu")).toEqual([]);
    expect(called(document.activeElement!)).toBe("Light: City time");
    await key("Escape", document.activeElement!);
    expect(spot()).toBe("");
    expect(all(".cv-panel")).toEqual([]);
    await key("Escape", document.activeElement!);
    expect(all(".cv-panel")).toHaveLength(1);
    await tab("Places");
    await click(...MILL);
    await press("All places");
    await key("Escape", within(document.body).getByLabelText("Find a place or a building"));
    expect(spot()).toBe("");
  });
  it("Escape goes back also after a press on plain text, and out of the chat's box at the second press", async () => {
    await enter({ chat: true });
    await click(...MILL);
    act(() => (document.activeElement as HTMLElement | null)?.blur());
    await key("Escape", document.body);
    expect(spot()).toBe("");
    await click(...MILL);
    const box = within(document.body).getByLabelText(/^Ask about/);
    box.focus();
    await key("Escape", box);
    expect(spot()).toBe("The Mill: all 3 floors");
    expect(document.activeElement).toBe(canvas());
    await key("Escape", document.activeElement!);
    expect(spot()).toBe("");
  });
  it("a button that takes itself away leaves the keys somewhere", async () => {
    let bad = true;
    const v = await enter({ mount: async () => { if (bad) throw new Error("a wall is missing"); } }); // prettier-ignore
    bad = false;
    find("Try again").focus();
    await press("Try again");
    // Until the picture is there the keys are for the panel.
    expect(document.activeElement!.closest(".cv-panel")).toBeTruthy();
    await tab("News");
    find("Put the city back").focus();
    await press("Put the city back");
    // On the question itself: Enter again must not erase anything.
    expect(document.activeElement!.getAttribute("aria-label")).toBe("Are you sure?");
    find("Keep it").focus();
    await press("Keep it");
    expect(called(document.activeElement!)).toBe("Put the city back");
    await tab("People");
    await press(/^Ada/, page());
    await press("Play in the city");
    find("End talk").focus();
    await press("End talk");
    expect(document.activeElement).toBe(canvas());
    expect(v.toys).toHaveLength(1);
  });
  it("a button that takes itself away in Full picture leaves the keys with the picture, for there is no panel", async () => {
    const v = await enter();
    await press("Full picture");
    act(() => v.toy.o.onFail("the card is gone"));
    await tick();
    find("Try again").focus();
    await press("Try again");
    expect(document.activeElement).toBe(canvas());
  });
  it("the weather shows how the city is doing, also when only the picture was to be seen", async () => {
    await enter();
    await press("Full picture");
    expect(all(".cv-panel")).toEqual([]);
    fireEvent.click(one(".cv-sky"));
    await tick();
    expect(tabOn()).toBe("City");
    expect(find("Full picture").getAttribute("aria-pressed")).toBe("false");
  });
  it("where a button led away from itself, the keys go on in the picture", async () => {
    await enter();
    await click(...MILL);
    find("Back to the city").focus();
    await press("Back to the city");
    expect(document.activeElement === canvas() || bar().contains(document.activeElement)).toBe(true);
  });
});

// ============================================================ floors and levels
describe("floors and levels", () => {
  const steps = () => all("button", one(".cv-steps"));
  const chosen = () => steps().filter((b) => b.getAttribute("aria-pressed") === "true").map((b) => textOf(b.firstElementChild!));
  it("a list at the left, the highest on top, with what each is for", async () => {
    const v = await enter();
    expect(all(".cv-steps")).toEqual([]);
    await click(...MILL);
    expect(one(".cv-steps").getAttribute("aria-label")).toBe("Floors");
    expect(steps().map((b) => [...b.children].map(textOf))).toEqual([
      ["All 3 floors"],
      ["3rd floor", "Home, 2 people"],
      ["2nd floor", "Home, 1 person"],
      ["Ground floor", "Shop"],
    ]);
    expect(chosen()).toEqual(["All 3 floors"]);
    await press(/^2nd floor/);
    expect(v.toy.only("open")).toEqual(["open mill all", "open mill 1"]);
    expect(chosen()).toEqual(["2nd floor"]);
    expect(spot()).toBe("The Mill: 2nd floor");
    await press("All 3 floors");
    expect(chosen()).toEqual(["All 3 floors"]);
    // On the house cut open a press is for that floor.
    await click(500, 100);
    expect(chosen()).toEqual(["3rd floor"]);
    await press("Exterior");
    expect(all(".cv-steps")).toEqual([]);
    await press("See Inside", bar());
    expect(chosen()).toEqual(["All 3 floors"]);
  });
  it("the picture's middle keeps clear of what covers it", async () => {
    const v = await enter();
    const inset = () => v.toy.only("inset").slice(-1)[0];
    expect(inset()).toBe("inset 0 405 10 10");
    await click(...MILL);
    expect(inset()).toBe("inset 200 405 10 10");
    await press("Full picture");
    expect(inset()).toBe("inset 200 0 10 10");
    await press("Back to the city");
    expect(inset()).toBe("inset 0 0 10 10");
  });
  it("one floor is nothing to choose", async () => {
    await enter();
    await click(...BAKERY);
    expect(all(".cv-steps")).toEqual([]);
    expect(spot()).toBe("Bakery by the Gate: Its inside.");
  });
  it("the levels of a city are in the same list, while nothing is open", async () => {
    const v = await enter({ plug: { levels: [{ id: "up", name: "Upper town", what: "halls" }, { id: "low", name: "Lower town" }] } });
    expect(one(".cv-steps").getAttribute("aria-label")).toBe("Levels");
    expect(steps().map((b) => [...b.children].map(textOf))).toEqual([["The whole city"], ["Upper town", "halls"], ["Lower town"]]);
    await press(/^Upper town/);
    expect(chosen()).toEqual(["Upper town"]);
    expect(v.toy.only("level", "whole")).toEqual(["level up"]);
    await click(...MILL);
    expect(one(".cv-steps").getAttribute("aria-label")).toBe("Floors");
    await press("Back to the city");
    expect(chosen()).toEqual(["Upper town"]);
    await press("The whole city");
    expect(chosen()).toEqual(["The whole city"]);
    expect(v.toy.only("level", "whole")).toEqual(["level up", "level -", "whole"]);
    await press("Rides");
    await press(/^Raft/, menu());
    expect(all(".cv-steps")).toEqual([]);
  });
});

// ============================================================ the panel
describe("the panel", () => {
  it("has five tabs, in this order, and each shows its own", async () => {
    await enter({ chat: true });
    expect(all('[role="tab"]').map(textOf)).toEqual(["Places", "People", "City", "News", "Chat"]);
    const shows: [string, string][] = [
      ["Places", "A town of three houses."],
      ["People", "Citizens"],
      ["City", "How the city is doing"],
      ["News", "Ada ground the flour."],
      ["Chat", "Ask about what you see, or say what should be different."],
    ];
    for (const [name, text] of shows) {
      await tab(name);
      expect(tabOn()).toBe(name);
      expect(textOf(page())).toContain(text);
      expect(page().getAttribute("aria-labelledby")).toBe(one('[role="tab"][aria-selected="true"]').id);
    }
  });
  it("the arrow keys go through the tabs, round and round", async () => {
    await enter();
    const on = () => one('[role="tab"][aria-selected="true"]');
    on().focus();
    const way: string[] = [];
    for (const k of ["ArrowRight", "ArrowLeft", "ArrowLeft", "ArrowRight"]) {
      await key(k, on());
      expect(document.activeElement).toBe(on());
      way.push(tabOn());
    }
    expect(way).toEqual(["People", "Places", "News", "Places"]);
  });
  it("a name opens its building from every list there is", async () => {
    const v = await enter();
    const opens = async (id: string) => {
      expect(v.toy.only("open").slice(-1)).toEqual([`open ${id} all`]);
      expect([tabOn(), head()]).toEqual(["Places", `${house(id)!.name} ${house(id)!.kind}`]);
      expect(spot()).toContain(house(id)!.name);
      await press("Back to the city");
    };
    await press(/^The Mill/, page()); // the list of places
    await opens("mill");
    await press("All places");
    await press(/^The north/, page());
    expect(textOf(page())).toBe("All placesThe northWindy.The MillBakery by the Gate");
    await press(/^Bakery/, page()); // a part of the city
    await opens("bakery");
    await press(/^The Mill/, page()); // close by
    await opens("mill");
    await press("More of: The north");
    expect(head()).toBe("The north");
    await press("All places");
    await say("Find a place or a building", "well"); // what was found
    await press(/^The Old Well/, page());
    await opens("well");
    await tab("People");
    await press(/^Ada/, page());
    await press(/^The Mill/, page().querySelector("ul")!); // where somebody is
    await opens("mill");
    await tab("News");
    await press("The Mill", page()); // where something happened
    await opens("mill");
  });
  it("finds a place by a word, says how many, and what to try when there is none", async () => {
    await enter();
    const field = "Find a place or a building";
    await say(field, " bakery ");
    expect(textOf(one('.cv-body [role="status"]'))).toBe("1 found.");
    expect(all(".cv-rows button").map(textOf)).toEqual(["Bakery by the Gatefound"]);
    expect(textOf(page())).not.toContain("Parts");
    await say(field, "zoo");
    expect(textOf(one('.cv-body [role="status"]'))).toBe("Nothing by that name. Try a trade, such as bakery.");
    await say(field, "   ");
    expect(textOf(page())).toContain("Parts");
    // What was looked for is still there when one comes back from what was found.
    await say(field, "the");
    await press(/^The Old Well/, page());
    await press("All places");
    expect((within(document.body).getByLabelText(field) as HTMLInputElement).value).toBe("the");
  });
  it("a long list of what was found is cut, and says so", async () => {
    const many = Array.from({ length: 75 }, (_, i) => ({ key: `${i}`, name: `House ${i}`, go: to("mill") }));
    await enter({ content: { find: () => many } });
    await say("Find a place or a building", "house");
    expect(textOf(one('.cv-body [role="status"]'))).toBe("75 found, the first 60 shown.");
    expect(all(".cv-rows button")).toHaveLength(60);
  });
  it("a building's page has its parts in the one order", async () => {
    await enter();
    await click(...MILL);
    expect(all("h2, h3", page()).map(textOf)).toEqual(["The Mill mill", "What you can do here", "Its books", "Who is here", "What happened here", "Close by"]);
    const text = textOf(page());
    const order = ["About The Mill.", "On the hill.", "It is busy.", "You carry: bread, a rope.", "Two sacks.", "Ada Quill", "And 3 more.", "Ada ground the flour.", "Bakery by the Gate", "More of: The north"];
    expect(order.map((x) => text.indexOf(x))).toEqual([...order.map((x) => text.indexOf(x))].sort((a, b) => a - b));
    expect(order.every((x) => text.includes(x))).toBe(true);
    expect(has("See Inside", page())).toBe(false); // one is in it
    await press("Exterior");
    await press("See Inside", page());
    expect(spot()).toBe("The Mill: all 3 floors");
  });
  it("does what can be done at a place, with the thing or the words that go with it", async () => {
    const v = await enter();
    await click(...MILL);
    await press("Sell it");
    expect(v.client.act).toHaveBeenLastCalledWith("mill", "sell", "bread");
    await say("Which one", "a rope");
    await press("Sell it");
    expect(v.client.act).toHaveBeenLastCalledWith("mill", "sell", "a rope");
    expect(find("Sing").getAttribute("aria-disabled")).toBe("true");
    await say(/^Your words/, "  La la ");
    await press("Sing");
    expect(v.client.act).toHaveBeenLastCalledWith("mill", "sing", "La la");
    expect(toast()).toBe("sing at mill: La la.");
    expect((within(document.body).getByLabelText(/^Your words/) as HTMLInputElement).value).toBe("");
    // Refused: one's words are still there.
    v.client.act.mockResolvedValueOnce({ ok: false, text: "Hush!", state: v.now });
    await say(/^Your words/, "La");
    await press("Sing");
    expect((within(document.body).getByLabelText(/^Your words/) as HTMLInputElement).value).toBe("La");
  });
  it("what was chosen may be gone when the city has moved on", async () => {
    const v = await enter();
    await click(...MILL);
    await say("Which one", "a rope");
    v.now = { ...v.now, carry: ["bread", "a bell"] };
    await tick(15_000);
    await press("Sell it");
    expect(v.client.act).toHaveBeenLastCalledWith("mill", "sell", "bread");
    v.now = { ...v.now, carry: [] };
    await tick(15_000);
    await press("Sell it");
    expect(v.client.act).toHaveBeenLastCalledWith("mill", "sell", "");
  });
  it("news: the city's own and one's own, and back to the beginning only after a second word", async () => {
    const v = await enter({ chat: true });
    await tab("News");
    expect(textOf(one(".cv-card"))).toBe("Day 2, 13:00The MillAda Quilla passer-byAda ground the flour.TogetherFlour: 2 to 5");
    await press("Ada Quill", page());
    expect(head()).toBe("Ada Quill miller");
    await tab("News");
    await press("You and visitors");
    expect(textOf(page())).toContain("You haven't done anything here yet.");
    await press("Put the city back");
    expect(v.client.reset).not.toHaveBeenCalled();
    await press("Keep it");
    await press("Put the city back");
    const asked = v.client.chat!.mock.calls.length;
    await press("Yes, erase what I did");
    expect(v.client.reset).toHaveBeenCalledTimes(1);
    expect(toast()).toBe("As it was.");
    expect(v.client.chat).toHaveBeenCalledTimes(asked + 1); // the talk is gone with it
  });
  it("in the City tab time goes by in longer steps, and the city's own part can lead onto a ride", async () => {
    const v = await enter();
    await tab("City");
    for (const [name, n] of [["1 hour", 1], ["6 hours", 6], ["1 day", 24]] as const) {
      await press(name);
      expect(v.client.wait).toHaveBeenLastCalledWith(n);
    }
    await press("Look at the wheel");
    expect(v.toy.only("ride")).toEqual(["ride wheel mill"]);
    expect(spot()).toBe("The great wheel: Drag to look round.");
  });
  it("what one opened with the keys has the focus", async () => {
    await enter();
    const row = find(/^The Mill/, page());
    row.focus();
    await press(/^The Mill/, page());
    expect(textOf(document.activeElement!)).toBe("The Mill mill");
    find("All places").focus();
    await press("All places");
    expect(document.activeElement).toBe(page());
  });
  it("goes away for the full picture, and comes back", async () => {
    await enter();
    const b = () => find("Full picture");
    expect(b().getAttribute("aria-pressed")).toBe("false");
    await press("Full picture");
    expect(all(".cv-panel")).toEqual([]);
    expect(b().title).toBe("Show the panel again");
    await click(...MILL);
    expect(spot()).toBe("The Mill: all 3 floors");
    await press("Full picture");
    expect(head()).toBe("The Mill mill"); // it went along meanwhile
  });
});

// ============================================================ menus, rides, light
describe("the menus", () => {
  it("open under their button, one at a time, and close by a press anywhere else", async () => {
    await enter();
    const b = find("Rides");
    expect(b.getAttribute("aria-expanded")).toBe("false");
    await press("Rides");
    expect(find("Rides").getAttribute("aria-expanded")).toBe("true");
    expect(b.getAttribute("aria-controls")).toBe(menu().id);
    expect(menu().contains(document.activeElement)).toBe(true);
    pointer("pointerdown", 0, 0, { on: one("h3", menu()) });
    expect(all(".cv-menu")).toHaveLength(1);
    await press(/^Light/);
    expect(menu().getAttribute("aria-label")).toBe("Light");
    pointer("pointerdown", 500, 500);
    expect(all(".cv-menu")).toEqual([]);
    pointer("pointerup", 500, 500);
    await press("Rides");
    await press("Rides");
    expect(all(".cv-menu")).toEqual([]);
  });
  it("the arrow keys go through what is in them", async () => {
    await enter();
    await press("Rides");
    const at = () => called(document.activeElement!);
    expect(at()).toMatch(/^The great wheel/);
    await key("ArrowDown", document.activeElement!);
    expect(at()).toMatch(/^Raft/);
    await key("ArrowUp", document.activeElement!);
    await key("ArrowUp", document.activeElement!);
    expect(at()).toMatch(/^The Lantern Night/);
  });
  it("light: the city's time, day, dusk, night, or any hour, and only of the picture", async () => {
    const v = await enter();
    const lit = () => all("button", menu()).filter((b) => b.getAttribute("aria-pressed") === "true").map(called);
    const hour = () => v.toy.only("hour").slice(-1)[0];
    await press("Light: City time");
    expect(lit()).toEqual(["City time"]);
    for (const [name, h] of [["Day", 12], ["Dusk", 19], ["Night", 23]] as const) {
      await press(name, menu());
      expect(lit()).toEqual([name]);
      expect(hour()).toBe(`hour ${h}`);
      expect(has(`Light: ${name}`, bar())).toBe(true);
    }
    fireEvent.change(one("input", menu()), { target: { value: "6.5" } });
    await tick();
    expect(hour()).toBe("hour 6.5");
    expect(lit()).toEqual([]);
    expect(has("Light: 06:30", bar())).toBe(true);
    await press("City time", menu());
    expect(hour()).toBe("hour -");
    expect(textOf(one("label b", menu()))).toBe("14:00");
    expect(textOf(one(".cv-clock"))).toBe("Day 2, 14:00");
    expect(v.client.wait).not.toHaveBeenCalled();
  });
  it("a light somebody asked the city for stays until one chooses another, the city's own time too", async () => {
    const v = build();
    v.now.light = 19;
    await v.open();
    const lit = () => all("button", menu()).filter((b) => b.getAttribute("aria-pressed") === "true").map(called);
    expect(v.toy.only("hour").slice(-1)).toEqual(["hour 19"]);
    await press("Light: Dusk");
    expect(lit()).toEqual(["Dusk"]);
    await press("City time", menu());
    expect(lit()).toEqual(["City time"]);
    expect(v.toy.only("hour").slice(-1)).toEqual(["hour -"]);
    await tick(15_000); // the same light, asked again
    expect(lit()).toEqual(["City time"]);
    v.now = { ...v.now, light: 23 };
    await tick(15_000);
    expect(lit()).toEqual(["Night"]);
  });
  it("a great event is under Watch, and one can look on", async () => {
    const v = await enter();
    await click(...MILL);
    await press("Rides");
    expect(textOf(one("h3", menu()))).toBe("Watch");
    await press(/^The Lantern Night/, menu());
    expect(all(".cv-menu")).toEqual([]);
    expect(v.toy.only("leave", "whole")).toEqual(["leave", "whole"]);
    expect(v.toy.only("hour").slice(-1)).toEqual(["hour 22"]);
    expect(v.client.wait).toHaveBeenCalledWith(5);
    expect(toast()).toBe("5 hours later.");
    expect(document.activeElement).toBe(canvas());
  });
  it("a great event that fails says so", async () => {
    const show = { ...SHOW, run: async () => Promise.reject(new TownError("The lamps are wet.", "failed")) };
    await enter({ plug: { show: () => show } });
    await press("Rides");
    await press(/^The Lantern Night/, menu());
    expect(toast()).toBe("The lamps are wet.");
  });
  it("sound: lit while it is on, made once, and it ends with the page", async () => {
    const heard: string[] = [];
    const v = await enter({ heard });
    const on = () => find("Sound").getAttribute("aria-pressed");
    expect(on()).toBe("false");
    await press("Sound");
    expect([on(), heard]).toEqual(["true", ["start"]]);
    await press("Sound");
    expect([on(), heard]).toEqual(["false", ["start", "stop"]]);
    await press("Sound");
    v.view.unmount();
    expect(heard).toEqual(["start", "stop", "start", "stop"]);
  });
  it("with a drawing made again the sound is off, and the button says so", async () => {
    const heard: string[] = [];
    const v = await enter({ heard });
    await press("Sound");
    act(() => v.toy.o.onFail("lost"));
    await tick();
    expect(heard).toEqual(["start", "stop"]);
    await press("Try again");
    expect(find("Sound").getAttribute("aria-pressed")).toBe("false");
  });
});

describe("rides", () => {
  const board = async (name: RegExp) => {
    await press("Rides");
    await press(name, menu());
  };
  const CAPTION: Caption = { title: "The sluice", count: "1 of 3", text: "Here the river begins.", at: "mill", paused: false, first: true };
  it("each says what it is, and one that is shut says why and can't be pressed", async () => {
    const v = await enter();
    await press("Rides");
    expect(all(".cv-item").map((b) => [...b.children].map(textOf))).toEqual([
      ["The great wheel", "Round and round."],
      ["Raft", "Down the river."],
      ["Sledge", "There is no snow on the hill."],
      ["The Lantern Night", "Every lamp at once."],
    ]);
    const shut = find(/^Sledge/, menu());
    expect(shut.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(shut);
    await tick();
    expect(v.toy.only("ride")).toEqual([]);
    expect(all(".cv-menu")).toHaveLength(1);
  });
  it("on a ride the hand looks round, a press looks there, and Back to the city ends it", async () => {
    const v = await enter();
    await click(...MILL);
    await board(/^The great wheel/);
    expect(v.toy.only("leave", "ride")).toEqual(["leave", "ride wheel"]);
    expect(spot()).toBe("The great wheel: Drag to look round.");
    expect(has("Exterior")).toBe(false);
    expect(document.activeElement).toBe(canvas());
    v.toy.did = [];
    drag([500, 500], [500, 460]);
    expect(v.toy.only("move", "turn", "zoom")).toEqual([`turn 0 ${+(-40 * TILT).toFixed(4)} ${PACE.hand}`]);
    v.toy.did = [];
    await click(...MILL);
    expect(v.toy.only("open")).toEqual([]);
    await press("Rides");
    expect(find(/^The great wheel/, menu()).getAttribute("aria-pressed")).toBe("true");
    await press("Back to the city");
    expect(v.toy.only("ride")).toEqual(["ride -"]);
    expect(spot()).toBe("");
  });
  it("a ride tells of itself, with its own buttons, and leads into where it is", async () => {
    const v = await enter();
    await board(/^Raft/);
    act(() => v.toy.o.onCaption!(CAPTION));
    const box = () => one(".cv-caption");
    expect(textOf(box())).toBe("1 of 3The sluiceHere the river begins.BackPauseSkipSee Inside");
    expect(find("Back", box()).getAttribute("aria-disabled")).toBe("true");
    await press("Pause", box());
    act(() => v.toy.o.onCaption!({ ...CAPTION, first: false, last: true, paused: true }));
    await press("Go on", box());
    await press("Back", box());
    expect(find("Skip", box()).getAttribute("aria-disabled")).toBe("true");
    expect(v.toy.only("steer")).toEqual(["steer pause", "steer go", "steer back"]);
    await press("See Inside", box());
    expect(v.toy.only("ride", "open")).toEqual(["ride raft", "ride -", "open mill all"]);
    expect(all(".cv-caption")).toEqual([]);
    expect(spot()).toBe("The Mill: all 3 floors");
  });
  it("a ride that stands has no Pause", async () => {
    const v = await enter();
    await board(/^Raft/);
    act(() => v.toy.o.onCaption!({ ...CAPTION, still: true }));
    expect(all("button", one(".cv-caption")).map(called)).toEqual(["Back", "Skip", "See Inside"]);
    act(() => v.toy.o.onCaption!({ title: "The end", text: "That was it.", paused: false }));
    expect(all("button", one(".cv-caption")).map(called)).toEqual(["Back", "Pause", "Skip"]);
    act(() => v.toy.o.onCaption!(null));
    expect(all(".cv-caption")).toEqual([]);
  });
  it("a ride may tell of itself in the moment it begins", async () => {
    await enter({ ride: (t, id) => (id && t.o.onCaption!(CAPTION), true) });
    await board(/^Raft/);
    expect(textOf(one(".cv-caption"))).toContain("The sluice");
  });
  it("what one ride told isn't said of the next", async () => {
    const v = await enter();
    await board(/^Raft/);
    act(() => v.toy.o.onCaption!(CAPTION));
    await board(/^The great wheel/);
    expect(all(".cv-caption")).toEqual([]);
    expect(spot()).toBe("The great wheel: Drag to look round.");
  });
  it("a ride that can't begin says so, and one is where one was", async () => {
    const v = await enter({ ride: (_, id) => id !== "wheel" });
    await board(/^The great wheel/);
    expect(toast()).toBe("That ride doesn't go now.");
    expect(spot()).toBe("");
    await board(/^Raft/);
    act(() => v.toy.o.onCaption!(CAPTION));
    await board(/^The great wheel/);
    expect(spot()).toBe("Raft: Drag to look round.");
    expect(all(".cv-caption")).toHaveLength(1);
  });
  it("a ride that comes to its end leads back to the city, or into where it went", async () => {
    const v = await enter();
    await board(/^Raft/);
    act(() => v.toy.o.onRideOver());
    await tick();
    expect(spot()).toBe("");
    expect(has("Whole city")).toBe(true);
    await board(/^Raft/);
    act(() => v.toy.o.onRideOver("bakery"));
    await tick();
    expect(spot()).toBe("Bakery by the Gate: Its inside.");
    expect(head()).toBe("Bakery by the Gate bakery");
  });
  it("with less motion asked for it may be over at once", async () => {
    let to: string | undefined = "bakery";
    const v = await enter({ ride: (t, id) => (id && t.o.onRideOver(to), true) });
    await board(/^Raft/);
    expect(spot()).toBe("Bakery by the Gate: Its inside.");
    expect(has("Exterior")).toBe(true);
    expect(v.desk.view.ride).toBeNull();
    await press("Back to the city");
    expect(v.toy.only("leave")).toEqual(["leave"]);
    to = undefined; // it leads nowhere
    await board(/^Raft/);
    expect([spot(), v.desk.view.ride]).toEqual(["", null]);
    expect(has("Back to the city")).toBe(false);
  });
  it("what one does at a place can lead onto a ride, but not whoever has gone elsewhere since", async () => {
    const v = await enter();
    await click(...MILL);
    await press("Swing up");
    expect(v.toy.only("ride")).toEqual(["ride wheel mill"]);
    expect(spot()).toBe("The great wheel: Drag to look round.");
    await click(500, 500);
    await press("Back to the city");
    await click(...MILL);
    const slow = later<Answer<Town>>();
    v.client.act.mockImplementationOnce(() => slow.is as never);
    await press("Swing up");
    await press("Back to the city");
    await click(...BAKERY);
    slow.go({ ok: true, text: "Up you go.", state: v.now, ride: { id: "wheel" } });
    await tick();
    expect(toast()).toBe("Up you go.");
    expect(spot()).toBe("Bakery by the Gate: Its inside.");
  });
  it("a refused act leads nowhere", async () => {
    const v = await enter();
    await click(...MILL);
    v.client.act.mockResolvedValueOnce({ ok: false, text: "The wheel stands.", state: v.now, ride: { id: "wheel" } } as never);
    await press("Swing up");
    expect(v.toy.only("ride")).toEqual([]);
  });
});

describe("names on the picture", () => {
  const written = () => all(".cv-name").filter((e) => e.style.visibility !== "hidden").map(textOf);
  const NAMES = ["The Mill", "Bakery by the Gate", "The Old Well"];
  it("are written by the module: whoever is near, then the places that matter, then what is near", async () => {
    const v = await enter({ content: { landmarks: () => ["mill", "well"] } });
    await picture(v, 400);
    expect(written()).toEqual(["Ada Quill", "The Mill", "The Old Well", "Bakery by the Gate"]);
    await press("Rides");
    await press(/^Raft/, menu());
    await picture(v, 400);
    expect(written()).toEqual([]);
    await press("Back to the city");
    await press("Names");
    expect(find("Names").getAttribute("aria-pressed")).toBe("false");
    await picture(v, 400);
    expect(written()).toEqual([]);
    await press("Names");
    expect(written()).toHaveLength(4);
  });
  it("in an open house: every floor with what it is for, while all are open, and who is on those one sees", async () => {
    const v = await enter();
    await click(...MILL);
    await picture(v, 400);
    expect(written()).toEqual(["Ground floor: shop", "2nd floor: home", "3rd floor: home", "Hand 0", "Hand 1", "Hand 2"]);
    v.toy.did.length = 0;
    await click(470, 350); // the 2nd floor's name, left of it
    expect(spot()).toBe("The Mill: 2nd floor");
    await picture(v, 400);
    expect(written()).toEqual(["Hand 1"]);
    await click(640, 340);
    expect(textOf(one(".cv-tag"))).toBe("Hand 1: at work");
    await press("Exterior");
    await picture(v, 400);
    expect(written()).not.toContain("Hand 1");
  });
  it("somebody's name is them: a press on it opens their page", async () => {
    const v = await enter();
    await picture(v, 400);
    await click(310, 290);
    expect(textOf(page())).toContain("Ada Quill");
    expect(v.toy.only("open", "aim")).toEqual([]);
  });
  it("a name is its building: resting on it and pressing it, with the mouse, a finger and Enter", async () => {
    for (const touch of [false, true]) {
      const v = await enter();
      await picture(v, 400);
      const [x, y] = [MILL[0], 90]; // over the mill's roof, where only the ground is drawn
      expect(v.toy.at(x, y, 0)).toEqual({ kind: "ground" });
      if (!touch) {
        await rest(x, y);
        expect(textOf(one(".cv-tag"))).toBe("The MillSee Inside");
        expect(canvas().style.cursor).toBe("pointer");
      }
      await tick(600);
      // (under a mouse that rests the tag stands there now in the name's place: here it has no size of its own)
      if (!touch) one(".cv-tag").getBoundingClientRect = () => ({ left: x - 40, right: x + 40, top: y - 20, bottom: y + 20, width: 80, height: 40 }) as DOMRect;
      for (const type of ["pointerdown", "pointerup"]) pointer(type, x, y, { touch });
      await tick();
      expect(spot()).toBe("The Mill: all 3 floors");
      expect(v.toy.only("open", "aim")).toEqual(["open mill all"]);
      // While a house is open no name is there to be pressed.
      await click(x, 60, touch);
      expect(v.toy.only("open")).not.toContain("open bakery all");
      v.view.unmount();
    }
  });
  it("a building's name isn't written twice while the pointer rests on it", async () => {
    const v = await enter();
    await rest(...MILL);
    await picture(v);
    expect(textOf(one(".cv-tag"))).toBe("The MillSee Inside");
    expect(written()).toEqual(["Ada Quill", ...NAMES.slice(1)]);
    await rest(500, 500);
    await picture(v, 400);
    expect(written().sort()).toEqual(["Ada Quill", ...NAMES].sort());
  });
});

describe("a talk is played where it was held", () => {
  const listen = async () => {
    await tab("People");
    await press(/^Ada/, page());
    await press("Play in the city");
  };
  it("until it is over, or one ends it", async () => {
    const v = await enter();
    await listen();
    expect(v.toy.only("play")).toEqual(["play mill 1"]);
    expect(has("End talk")).toBe(true);
    act(() => v.toy.played!());
    expect(has("End talk")).toBe(false);
    await press("Play in the city");
    await press("End talk");
    expect(v.toy.only("hush")).toHaveLength(1);
    expect(has("End talk")).toBe(false);
  });
  it("out of a building or a ride one goes back to the city for it", async () => {
    const v = await enter();
    await click(...BAKERY);
    await listen();
    expect(v.desk.view).toMatchObject({ what: "city", id: "", ride: null });
    expect(spot()).toBe("");
    await press("Rides");
    await press(/^Raft/, menu());
    await press("Play in the city");
    expect(v.desk.view.ride).toBeNull();
    expect(has("End talk")).toBe(true);
  });
  it("a talk that is over at once leaves no button to end it", async () => {
    const v = await enter();
    v.toy.play = (_, __, done) => (done(), true);
    await listen();
    expect(has("End talk")).toBe(false);
    expect(toast()).toBe("");
  });
  it("a talk that can't be played says so", async () => {
    await enter({ content: { person: (s, id) => {
      const p = content.person(s, id)!;
      return { ...p, blocks: p.blocks!.map((b) => ({ ...b, talks: b.talks!.map((t) => ({ ...t, place: { id: "moon", name: "The moon" } })) })) };
    } } });
    await listen();
    expect(has("End talk")).toBe(false);
    expect(toast()).toBe("That talk can't be played now.");
  });
  it("where the drawing can't, it isn't offered", async () => {
    await enter({ lacks: ["play", "hush"] });
    await tab("People");
    await press(/^Ada/, page());
    expect(textOf(page())).toContain("Ada: Good wind. (a set answer)");
    expect(has("Play in the city")).toBe(false);
  });
});

// ============================================================ the chat
describe("the chat", () => {
  /** An answer whose pieces come when the test says so. */
  const talk = (v: Visit) => {
    const end = later<void>();
    let on: (p: Piece) => void = () => {};
    v.client.say!.mockImplementationOnce((_, __, ___, f) => ((on = f), end.is));
    return {
      piece: async (p: Piece) => {
        act(() => on(p));
        await tick();
      },
      end: async (lines?: ChatState["lines"]) => {
        if (lines) v.client.chat!.mockResolvedValue({ on: true, lines, sees: true });
        end.go();
        await tick();
      },
      fail: async (e: unknown) => {
        end.no(e);
        await tick();
      },
    };
  };
  const box = () => one(".cv-say textarea") as HTMLTextAreaElement;
  const write = async (text: string) => {
    fireEvent.change(box(), { target: { value: text } });
    await tick();
  };
  const lines = () => all(".cv-said").map((e) => [e.className.includes("you") ? "you" : "agent", textOf(e)]);
  it("what one says goes along with what is on the screen, and the answer grows as it comes", async () => {
    const v = await enter({ chat: true });
    await click(...MILL);
    await press(/^2nd floor/);
    expect(textOf(one(".cv-at"))).toBe("Snippbot sees The Mill, 2nd floor");
    const t = talk(v);
    await write("  What is **this**? ");
    await press("Send");
    expect(tabOn()).toBe("Chat");
    expect(v.client.say!.mock.calls[0].slice(0, 3)).toEqual(["What is **this**?", { what: "inside", id: "mill", floor: 1 }, "data:picture"]);
    expect(box().value).toBe("");
    expect(lines()).toEqual([["you", "What is this?"], ["agent", "Looking around…"]]);
    await t.piece({ t: "kept" });
    await t.piece({ t: "text", text: "## A mi" });
    await t.piece({ t: "text", text: "ll.\n\nIt **turns**." });
    expect(all(".cv-said-agent p").map(textOf)).toEqual(["A mill.", "It turns."]);
    expect(find("Send").getAttribute("aria-busy")).toBe("true");
    await write("And");
    await key("Enter", box());
    expect(v.client.say).toHaveBeenCalledTimes(1); // one at a time
    await t.end([{ who: "you", text: "What?" }, { who: "agent", text: "A mill, in short.", did: ["Painted it."] }]);
    expect(lines()).toEqual([["you", "What?"], ["agent", "A mill, in short.Painted it."]]); // the server has the last word
    expect(box().value).toBe("And");
  });
  it("Enter sends, with shift it is a new line, and Escape leaves the box but not the building", async () => {
    const v = await enter({ chat: true });
    await click(...MILL);
    await write("Hello");
    await key("Enter", box(), { shiftKey: true });
    await key("Enter", box(), { isComposing: true });
    expect(v.client.say).not.toHaveBeenCalled();
    box().focus();
    await key("Escape", box());
    expect(document.activeElement).not.toBe(box());
    expect(spot()).toContain("The Mill");
    await key("Enter", box());
    expect(v.client.say).toHaveBeenCalledTimes(1);
    await write("   ");
    await key("Enter", box());
    expect(v.client.say).toHaveBeenCalledTimes(1);
  });
  it("a suggestion is asked as it stands, and what one was writing stays", async () => {
    const v = await enter({ chat: true });
    await tab("Chat");
    await write("My own wo");
    await press("Paint it red.");
    expect(v.client.say!.mock.calls[0][0]).toBe("Paint it red.");
    expect(box().value).toBe("My own wo");
  });
  it("without a Snippbot it says what is missing, and there is no line to write in", async () => {
    const v = build({ chat: true });
    v.client.chat!.mockResolvedValue({ on: false });
    await v.open();
    await tab("Chat");
    expect(textOf(page())).toContain("No Snippbot is connected");
    expect(all(".cv-say")).toEqual([]);
  });
  it("a chat that isn't there yet is asked for again", async () => {
    const v = build({ chat: true });
    v.client.chat!.mockRejectedValueOnce(new Error("not yet"));
    await v.open();
    await tab("Chat");
    expect(textOf(page())).toBe("Looking for your Snippbot.");
    await tick(3000);
    expect(textOf(page())).toContain("Ask about what you see");
  });
  it("a message that never got there comes back into the box, with the reason", async () => {
    const v = await enter({ chat: true });
    const t = talk(v);
    await write("Paint it");
    await press("Send");
    await t.fail(new TownError("The line broke.", "offline"));
    expect(box().value).toBe("Paint it");
    expect(lines()).toEqual([["agent", "The line broke."]]);
    expect(find("Send").getAttribute("aria-busy")).toBeNull();
  });
  it("one that got there and broke off keeps its words in the talk", async () => {
    const v = await enter({ chat: true });
    const t = talk(v);
    await write("Paint it");
    await press("Send");
    await t.piece({ t: "kept" });
    await t.piece({ t: "text", text: "I beg" });
    await t.piece({ t: "error", text: "The model stopped." });
    expect(lines()[1]).toEqual(["agent", "I begThe model stopped."]);
    await t.end([{ who: "you", text: "Paint it" }, { who: "agent", text: "I beg", error: "The model stopped." }]);
    expect(box().value).toBe("");
    expect(lines()).toEqual([["you", "Paint it"], ["agent", "I begThe model stopped."]]);
  });
  it("an answer that was begun before is waited for", async () => {
    const v = build({ chat: true });
    v.client.chat!.mockResolvedValueOnce({ on: true, busy: true, lines: [{ who: "you", text: "Hi" }, { who: "agent", text: "" }] });
    await v.open();
    await tab("Chat");
    expect(lines()[1]).toEqual(["agent", "Looking around…"]);
    v.client.chat!.mockResolvedValueOnce({ on: true, lines: [{ who: "you", text: "Hi" }, { who: "agent", text: "Hello." }] });
    await tick(2000);
    expect(lines()[1]).toEqual(["agent", "Hello."]);
  });
  it("an old answer of the talk doesn't wipe out what was said since", async () => {
    const v = build({ chat: true });
    const old = later<ChatState>();
    v.client.chat!.mockResolvedValueOnce({ on: true, lines: [] }).mockImplementationOnce(() => old.is);
    await v.open();
    await tab("News");
    await press("Put the city back");
    await press("Yes, erase what I did"); // asks for the talk, and the answer hangs
    const t = talk(v);
    await write("Hi");
    await press("Send");
    await t.end([{ who: "you", text: "Hi" }, { who: "agent", text: "Hello." }]);
    old.go({ on: true, lines: [] });
    await tick();
    expect(lines()).toEqual([["you", "Hi"], ["agent", "Hello."]]);
  });
  it("what the guide changed is drawn before it looks again, also while the city was just being asked", async () => {
    const v = await enter({ chat: true });
    const poll = later<Town>();
    v.client.state.mockImplementationOnce(() => poll.is);
    await tick(15_000); // the city is being asked
    const t = talk(v);
    await tab("Chat");
    await press("Paint it red.");
    const before = v.now;
    v.now = { ...v.now, weather: "Red snow" };
    await t.piece({ t: "did" });
    poll.go(before); // what was asked before knows nothing of the change
    await tick();
    expect(textOf(one(".cv-sky"))).toContain("Red snow");
    expect(v.client.look).not.toHaveBeenCalled();
    await tick(900);
    expect(v.client.look).toHaveBeenCalledWith({ what: "city", id: "", floor: "all" });
    await t.end();
    expect(find("Send").getAttribute("aria-busy")).toBeNull();
  });
  it("the guide shows a place or a ride, and the talk stays open", async () => {
    const v = await enter({ chat: true });
    await tab("Chat");
    const t = talk(v);
    await press("What is this?");
    await t.piece({ t: "show", where: "bakery" });
    expect(spot()).toBe("Bakery by the Gate: Its inside.");
    expect(tabOn()).toBe("Chat");
    await t.piece({ t: "show", where: "mill" }); // and then another
    expect(spot()).toBe("The Mill: all 3 floors");
    await t.piece({ t: "show", ride: "raft" });
    expect(spot()).toBe("Raft: Drag to look round.");
    await t.end();
  });
  it("the guide shows the whole city and its great event", async () => {
    const v = await enter({ chat: true });
    await tab("Chat");
    await click(...MILL);
    const t = talk(v);
    await press("What is this?");
    await t.piece({ t: "show", where: "city" });
    expect(spot()).toBe("");
    expect(v.toy.only("leave", "whole")).toEqual(["leave", "whole"]);
    await t.piece({ t: "show", where: "show" });
    expect(v.client.wait).toHaveBeenCalledWith(5);
    expect(v.toy.only("hour").slice(-1)).toEqual(["hour 22"]);
    await t.end();
  });
  it("a ride the guide knows and the city can't do now says so", async () => {
    const v = await enter({ chat: true, ride: (_, id) => id !== "raft" });
    await tab("Chat");
    const t = talk(v);
    await press("What is this?");
    await t.piece({ t: "show", ride: "raft" });
    expect(toast()).toBe("That ride doesn't go now.");
    await t.end();
  });
  it("whoever has gone elsewhere since asking isn't fetched back", async () => {
    const v = await enter({ chat: true });
    await tab("Chat");
    const t = talk(v);
    await press("What is this?");
    await click(...BAKERY);
    await t.piece({ t: "show", where: "mill" });
    await t.piece({ t: "show", ride: "raft" });
    expect(spot()).toBe("Bakery by the Gate: Its inside.");
    await t.piece({ t: "text", text: "That was the mill." });
    expect(lines()[1]).toEqual(["agent", "That was the mill."]);
    await t.end();
  });
  it("a press on a building while one talks leaves the talk open", async () => {
    await enter({ chat: true });
    await tab("Chat");
    await click(...MILL);
    expect(tabOn()).toBe("Chat");
    expect(textOf(one(".cv-at"))).toBe("Snippbot sees The Mill, all 3 floors");
    await click(305, 310);
    expect(tabOn()).toBe("Chat");
  });
  it("without a drawing one can still ask, and no picture goes along", async () => {
    const v = await enter({ chat: true, mount: async () => { throw new NoThreeD(); } });
    await tab("Chat");
    await press("What is this?");
    expect(v.client.say!.mock.calls[0].slice(1, 3)).toEqual([{ what: "city", id: "", floor: "all" }, ""]);
  });
  it("a model that can't see gets no picture", async () => {
    const v = build({ chat: true });
    v.client.chat!.mockResolvedValue({ on: true, lines: [] });
    await v.open();
    await tab("Chat");
    await press("What is this?");
    expect(v.client.say!.mock.calls[0][2]).toBe("");
    expect(v.toy.only("shot")).toEqual([]);
  });
  it("what was changed is listed, and the last can be undone", async () => {
    const v = build({ chat: true });
    v.now.made = [{ text: "The door is red.", hour: 30 }, { text: "It snows." }];
    await v.open();
    await tab("Chat");
    expect(textOf(one(".cv-made summary"))).toBe("2 changes to the cityThe door is red.");
    expect(all(".cv-made li").map(textOf)).toEqual(["The door is red. Day 2, 06:00", "It snows."]);
    await press("Undo the last change");
    expect(v.client.undo).toHaveBeenCalledTimes(1);
    expect(textOf(one(".cv-made summary"))).toBe("1 change to the cityIt snows.");
    await press("Undo the last change");
    expect(all(".cv-made")).toEqual([]);
    expect(has("Undo the last change")).toBe(false);
  });
});

// ============================================================ smaller screens
describe("on a phone", () => {
  const phone = async (how?: Toys) => {
    [W, H] = [390, 760];
    return enter(how);
  };
  const sheet = () => one(".cv-root").style.getPropertyValue("--cv-sheet");
  it("the city comes first: the sheet is low and the names are off, but for those in an open house", async () => {
    const v = await phone();
    expect(one(".cv-root").className).toContain("cv-narrow");
    expect(sheet()).toBe("17%");
    expect(find("Names").getAttribute("aria-pressed")).toBe("false");
    const written = () => all(".cv-name").map(textOf);
    await picture(v, 400);
    expect(written()).toEqual([]);
    await click(...MILL);
    await picture(v, 400);
    expect(find("Names").getAttribute("aria-pressed")).toBe("true");
    expect(written()).toEqual(expect.arrayContaining(["Shop", "Home"]));
    await press("Back to the city");
    await picture(v, 400);
    expect(written()).toEqual([]);
    expect(textOf(one(".cv-title p"))).toBe("Day 2, 14:00");
    expect(all(".cv-clock")).toEqual([]);
    // Fingers do the others, so what they can't comes first. Whoever can't use two fingers has them all.
    expect(all("button", one(".cv-turns")).map(called)).toEqual(["Look from higher", "Look from lower", "Zoom in", "Zoom out", "Turn left", "Turn right"]);
    await press("Zoom in");
    await press("Turn left");
    expect(v.toy.only("zoom", "turn")).toHaveLength(2);
  });
  it("a city that doesn't open says so over the picture, with a way to try again: the panel is too low for it", async () => {
    [W, H] = [390, 760];
    const v = build();
    const answer = later<Town>();
    v.client.state.mockImplementationOnce(() => answer.is).mockRejectedValueOnce(new TownError("Still shut.", "failed"));
    await v.open();
    expect(textOf(one(".cv-wait"))).toBe("Opening Toy town.");
    answer.no(new TownError("The gate is shut.", "failed"));
    await tick();
    expect(one(".cv-wait").contains(one('[role="alert"]'))).toBe(true);
    expect(textOf(one(".cv-wait"))).toContain("Toy town didn't open");
    await press("Try again");
    expect(textOf(one(".cv-wait"))).toContain("Still shut.");
    await press("Try again");
    expect(all('[role="alert"], .cv-wait')).toEqual([]);
    expect(textOf(one("h1"))).toBe("Toyville");
    // Later on it is said there, too, and in the panel once that is up.
    v.client.state.mockRejectedValueOnce(new TownError("The city can't be reached.", "offline"));
    await tick(15_000);
    expect(toast()).toContain("The city can't be reached.");
    await press("Make the panel bigger");
    expect(toast()).toBe("");
    expect(textOf(one(".cv-banner"))).toContain("The city can't be reached.");
  });
  it("what is said over the picture keeps to the screen", async () => {
    await phone();
    await click(310, 310, true);
    expect(one(".cv-told").style.transform).toMatch(/^translate\(clamp\(8\.0px, [\d.]+px - 50%, 382\.0px - 100%\), max\(20px, /);
  });
  it("how it is laid out hangs on the page, not on what the bar leaves of it: no size makes it go to and fro", async () => {
    // The bar has one row on a phone on its side and two otherwise, so the picture is higher or lower by that.
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(function (this: HTMLElement) {
      return this.classList.contains("cv-stage") ? H - (document.querySelector(".cv-low") ? 48 : 104) : H;
    });
    await enter();
    const is = () => one(".cv-root").className;
    for (const w of [800, 1000])
      for (let h = 380; h < 1100; h += 24) {
        await resize(w, h);
        const was = is();
        await resize(w, h);
        expect([w, h, is()]).toEqual([w, h, was]);
        expect(was.includes("cv-low")).toBe(h < 480 && !was.includes("cv-narrow"));
      }
  });
  it("a row that goes on to the side says on which", async () => {
    let [all_, at] = [390, 0];
    vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(() => all_);
    vi.spyOn(HTMLElement.prototype, "scrollLeft", "get").mockImplementation(() => at);
    await phone();
    const row = () => one(".cv-buttons").dataset.more!.trim();
    expect(row()).toBe("");
    all_ = 900;
    await resize(390, 750);
    expect(row()).toBe("after");
    at = 200;
    fireEvent.scroll(one(".cv-buttons"));
    expect(row()).toBe("before after");
    at = 510;
    fireEvent.scroll(one(".cv-buttons"));
    expect(row()).toBe("before");
  });
  it("the sheet goes up and down in three steps, and the picture keeps clear of it", async () => {
    const v = await phone();
    const low = () => +v.toy.only("inset").slice(-1)[0].split(" ")[4];
    expect(find("Make the panel smaller").disabled).toBe(true);
    expect(low()).toBeCloseTo(0.17 * 760, 3);
    await press("Make the panel bigger");
    expect(sheet()).toBe("56.00000000000001%");
    expect(low()).toBeCloseTo(0.56 * 760, 3);
    await press("Make the panel bigger");
    expect(sheet()).toBe("92%");
    expect(low()).toBeCloseTo(0.56 * 760, 3); // behind a full sheet there is nothing to centre
    expect(find("Make the panel bigger").disabled).toBe(true);
    await press("Make the panel smaller");
    await press("Make the panel smaller");
    expect(sheet()).toBe("17%");
  });
  it("a tab lifts the sheet, a building lowers it, and what is in a list opens all the same", async () => {
    await phone();
    await tab("People");
    expect(parseInt(sheet())).toBe(56);
    await click(...MILL, true);
    expect(sheet()).toBe("17%");
    expect(spot()).toBe("The Mill: all 3 floors");
    expect(head()).toBe("The Mill mill");
    await press("Make the panel bigger");
    await press("Make the panel bigger");
    await press(/^Bakery/, page());
    expect(parseInt(sheet())).toBe(56);
    expect(spot()).toBe("Bakery by the Gate: Its inside.");
  });
  it("a ride lowers the sheet as a building does, however it began", async () => {
    await phone();
    await tab("City");
    await press("Look at the wheel");
    expect(sheet()).toBe("17%");
    await press("Back to the city");
    await click(...MILL, true);
    await press("Make the panel bigger");
    await press("Swing up");
    expect(spot()).toBe("The great wheel: Drag to look round.");
    expect(sheet()).toBe("17%");
  });
  it("floors are a row to swipe, and one goes up to the right", async () => {
    const v = await phone();
    await click(...MILL, true);
    expect(one(".cv-top").contains(one(".cv-steps"))).toBe(true);
    expect(all(".cv-steps b").map(textOf)).toEqual(["All 3 floors", "Ground floor", "2nd floor", "3rd floor"]);
    expect(v.toy.only("inset").slice(-1)[0]).toMatch(/^inset 0 0 /);
  });
  it("the line to write in is there once the sheet is up", async () => {
    await phone({ chat: true });
    expect(all(".cv-say")).toEqual([]);
    await tab("Chat");
    expect(all(".cv-say")).toHaveLength(1);
  });
  it("turned on its side and back, the page follows, and an open menu closes", async () => {
    const v = await phone();
    await press(/^Light/);
    await resize(1280, 800);
    expect(one(".cv-root").className).not.toContain("cv-narrow");
    expect(all(".cv-menu")).toEqual([]);
    expect(find("Names").getAttribute("aria-pressed")).toBe("true");
    expect(v.toys).toHaveLength(1);
    await resize(850, 1100); // an upright tablet
    expect(one(".cv-root").className).toContain("cv-narrow");
    await resize(850, 600);
    expect(one(".cv-root").className).toContain("cv-tight");
    await resize(850, 390);
    expect(one(".cv-root").className).toContain("cv-low");
    await resize(1840, 900);
    expect(one(".cv-root").className).toContain("cv-one");
  });
  it("a tab pressed beside the picture doesn't open the sheet of a page that is laid out as a phone later", async () => {
    await enter();
    await resize(1024, 700);
    await tab("News");
    await resize(768, 1000);
    expect(sheet()).toBe("17%");
  });
  it("whoever chose the names or the size of the sheet keeps them when the tablet is turned", async () => {
    await enter();
    await resize(1024, 700);
    await press("Names");
    await resize(768, 1000);
    expect(find("Names").getAttribute("aria-pressed")).toBe("false");
    await press("Make the panel bigger");
    expect(sheet()).toBe("56.00000000000001%");
    await resize(1024, 700);
    expect(find("Names").getAttribute("aria-pressed")).toBe("false");
    await resize(768, 1000);
    expect(sheet()).toBe("56.00000000000001%");
  });
  it("the way out is one word", async () => {
    const v = await phone();
    v.view.rerender(<CityView city={v.plug} onLeave={{ name: "Down to Snippville", go: () => {} }} />);
    expect(textOf(find("Down to Snippville"))).toBe("↓ Leave");
  });
});
