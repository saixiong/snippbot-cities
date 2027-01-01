// @vitest-environment jsdom
/** High Skerry under the one interface of all cities: what its pages say of a real hour of it, where every name leads, and what
 * is asked of its server and its drawing. */
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Desk, type View } from "../src/city/desk";
import {
  NoThreeD,
  type Block,
  type CityScene,
  type Event,
  type FloorInfo,
  type PersonPage,
  type PlacePage,
  type Ref,
  type Row,
  type Seen,
  type Use,
} from "../src/city/types";
import { skyClient } from "../src/sky";
import { content, ID } from "../src/sky/content";
import type { SkyHandle, SkyOptions } from "../src/sky/mount";
import { SPOTS } from "../src/sky/plan";
import { skerry } from "../src/sky/plug";
import { BUILDING, BUILDINGS, PARTS } from "../src/sky/register";
import type { SkyClient, SkyInside, SkyState } from "../src/sky/types";
import lived from "./fixtures/skerry-state.json";

// ------------------------------------------------------------ the drawing, as the real one behaves
/** Knows what is open as `src/sky/mount.ts` does, and writes down what it was asked. It draws nothing. */
const paper = vi.hoisted(() => ({
  can: true as boolean | Error,
  crowd: [] as unknown[][],
  drawing: null as unknown,
  o: null as unknown,
}));
vi.mock("../src/sky/folk/crowd-engine", () => ({
  warmCrowd: (...a: unknown[]) => void paper.crowd.push(a),
}));
vi.mock("../src/sky/mount", () => ({
  mountSky: (_: unknown, s: SkyState, o: SkyOptions) => {
    if (paper.can instanceof Error) throw paper.can;
    paper.o = o;
    return paper.can ? (paper.drawing = new Drawing(o, s)) : null;
  },
}));
class Drawing {
  did: string[] = [];
  want = "";
  within = false;
  floors = 0;
  at: number | "all" = "all";
  from: string | null = null;
  playing = false;
  desk = { middle: () => [1, 2], top: () => null, tagged: () => {}, zoom: () => {} };
  constructor(
    private o: SkyOptions,
    public state: SkyState,
  ) {}
  private note(...a: unknown[]) {
    this.did.push(a.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join(" "));
  }
  private city() {
    this.want = "";
    this.within = false;
    this.floors = 0;
  }
  alone(id: string | null) {
    this.note("alone", id);
    if (!id) return (this.city(), true);
    if (!BUILDING[id] && !SPOTS.some((s) => s.id === id)) return false;
    this.from = null;
    this.stop();
    Object.assign(this, { want: id, within: false, floors: 0, at: "all" });
    return true;
  }
  private fill(x: SkyInside) {
    if (x.id !== this.want) return;
    this.floors = 3;
    this.o.onFloors!(
      [0, 1, 2].map((n) => ({ name: `Floor ${n}`, use: "rooms", people: n ? [] : ["a", "b"], here: n ? 0 : 1 })),
      this.at,
    );
  }
  inside(x: SkyInside | null) {
    this.note("inside", x?.id ?? null);
    if (!this.want || (x && x.id !== this.want)) return;
    if (x) this.fill(x);
    this.within = !!x;
  }
  prepare(x: SkyInside) {
    this.note("prepare", x.id);
    this.fill(x);
  }
  floor(f: number | "all") {
    this.note("floor", f);
    if (!this.floors || (f !== "all" && f >= this.floors)) return;
    this.at = f;
  }
  view(from: string | null, at?: string) {
    this.note("view", from, ...(at ? [at] : []));
    if (from) (this.stop(), this.city());
    this.from = from;
  }
  focus(x: unknown) {
    this.note("focus", x);
    this.from = null;
    if (x === "city") this.city();
  }
  select(x: { kind: string; id: string }) {
    this.note("select", x.kind, x.id);
  }
  play(place: string, lines: unknown[]) {
    this.note("play", place, lines.length);
    if (!lines.length || !SPOTS.some((s) => s.id === place)) return false;
    this.from = null;
    this.city();
    return (this.playing = true);
  }
  stop() {
    if (!this.playing) return;
    this.playing = false;
    this.o.onPlayed();
  }
  setState(s: SkyState) {
    this.state = s;
  }
  setHour(h: number | null) {
    this.note("hour", h);
  }
  setInset(i: { left: number }) {
    this.note("inset", i.left);
  }
  seen() {
    return {
      what: !this.want ? "city" : this.within ? "inside" : "outside",
      ...{ id: this.want, floor: this.at, floors: [], near: [], light: 12, from: this.from },
    };
  }
  shot(wide: number) {
    return `jpeg ${wide}`;
  }
  destroy() {
    this.note("destroy");
  }
}

// ------------------------------------------------------------ the city
const real = lived as unknown as {
  state: SkyState;
  inside: Record<string, SkyInside>;
};
const copy = <T,>(x: T): T => structuredClone(x);
let s: SkyState;
beforeEach(() => {
  s = copy(real.state);
  Object.assign(paper, { can: true, crowd: [], drawing: null, o: null });
});
afterEach(cleanup);
const inside = (id: string) => copy(real.inside[id] ?? null);
const PLACES = real.state.places.map((p) => p.id);
const use: Use = {
  ...{ busy: false, drawn: true, go: () => {}, ride: () => {} },
  send: async (work) => (await work()).ok,
};

/** All pages there are, with what to call each. */
function pages(s: SkyState) {
  const all: [string, Block[] | PlacePage | PersonPage | Row[]][] = [
    ["Places", content.places(s).blocks],
    ["People", content.people(s)],
    ["City", content.city(s, use)],
    ["search", content.find(s, "a")],
  ];
  for (const { id } of PARTS) all.push([`part ${id}`, content.part!(s, id)!.rows]);
  for (const id of [...PLACES, ...BUILDINGS.map((b) => b.id)])
    all.push([`place ${id}`, content.place(s, id, inside(id))!]);
  for (const { id } of [...s.people, ...s.visitors])
    if (id !== "you") all.push([`person ${id}`, content.person(s, id)!]);
  return all;
}
/** Everything in a page that is of one sort, however deep. */
function every<T>(x: unknown, is: (o: Record<string, unknown>) => boolean): T[] {
  if (!x || typeof x !== "object") return [];
  if ("$$typeof" in x) return []; // drawn by React: read by `words`
  const o = x as Record<string, unknown>;
  return [
    ...(!Array.isArray(x) && is(o) ? [x as T] : []),
    ...Object.values(o).flatMap((y) => every<T>(y, is)),
  ];
}
const leads = (s: SkyState, to: Ref): boolean =>
  to.to === "place"
    ? !!content.place(s, to.id, null)
    : to.to === "person"
      ? !!content.person(s, to.id)
      : to.to === "part"
        ? !!content.part!(s, to.id)
        : ["places", "people", "city", "news", "chat"].includes(to.id);

describe("where the names lead", () => {
  it("every one leads to something that is there", () => {
    const astray: string[] = [];
    let many = 0;
    for (const [page, is] of pages(s)) {
      for (const r of every<Row>(is, (o) => !!o.go)) {
        many++;
        if (!leads(s, r.go!)) astray.push(`${page}: ${r.name} to ${r.go!.id}`);
      }
      for (const e of every<{ place?: { id: string } }>(is, (o) => !!o.place))
        if (!leads(s, { to: "place", id: e.place!.id })) astray.push(`${page}: event at ${e.place!.id}`);
      const part = (is as PlacePage).part;
      if (part && !leads(s, { to: "part", id: part.id })) astray.push(`${page}: part ${part.id}`);
    }
    for (const e of Object.values(content.news(s)).flat())
      if (e.place && !leads(s, { to: "place", id: e.place.id })) astray.push(`news ${e.id}`);
    for (const id of content.landmarks(s)) if (!leads(s, { to: "place", id })) astray.push(`name ${id}`);
    expect(astray).toEqual([]);
    expect(many).toBeGreaterThan(2000);
  });
  it("a building's own page leads to its neighbours and its part, never to itself", () => {
    for (const b of BUILDINGS) {
      const p = content.place(s, b.id, null)!;
      expect([p.id, p.name, p.part?.id]).toEqual([b.id, b.name, b.part]);
      expect(p.near!.map((r) => r.go!.id)).not.toContain(b.id);
      expect(p.near!.length).toBeGreaterThan(0);
    }
  });
  it("there is a page for nothing that isn't there", () => {
    expect(content.place(s, "nowhere", null)).toBeNull();
    expect(content.person(s, "nobody")).toBeNull();
    expect(content.person(s, "you")).toBeNull();
    expect(content.part!(s, "nowhere")).toBeNull();
  });
  it("no list has two rows with one key", () => {
    const twice: string[] = [];
    const list = (page: string, keys: (string | number)[]) =>
      new Set(keys).size < keys.length && twice.push(`${page}: ${keys.join()}`);
    for (const [page, is] of pages(s)) {
      for (const b of Array.isArray(is) ? [{ rows: is as Row[] }] : [])
        list(page, (b.rows as { key: string }[]).map((r) => r.key));
      for (const b of every<Block>(is, (o) => !!o.title && !!o.key)) {
        if (b.rows) list(`${page}, ${b.title}`, b.rows.map((r) => r.key));
        if (b.events) list(`${page}, ${b.title}`, b.events.map((r) => r.id));
      }
      const p = is as PlacePage & PersonPage;
      for (const rows of [p.people, p.near, p.places]) if (rows) list(page, rows.map((r) => r.key));
      for (const blocks of [p.own, p.blocks]) if (blocks) list(page, blocks.map((r) => r.key));
      if (p.past) list(page, p.past.map((r) => r.id));
    }
    for (const [k, l] of Object.entries(content.news(s))) list(k, l.map((r) => r.id));
    expect(twice).toEqual([]);
  });
});

describe("what the pages say", () => {
  it("nothing raw gets onto a page", () => {
    const raw: string[] = [];
    const look = (page: string, text: unknown) => {
      if (typeof text === "string" && /undefined|NaN|\[object|null|^\s*[:,]|\s$/.test(text))
        raw.push(`${page}: ${text}`);
      if (typeof text === "number" && !Number.isFinite(text)) raw.push(`${page}: ${text}`);
    };
    const texts = (page: string, x: unknown, said = false): void => {
      if (x && typeof x === "object") {
        if ("$$typeof" in x) return;
        for (const [k, y] of Object.entries(x))
          if (k !== "key" && k !== "id") texts(page, y, said || k === "talks");
      } else {
        look(page, x);
        // What somebody said stays as they said it.
        if (!said && /—/.test(String(x))) raw.push(`${page}: ${String(x)}`);
      }
    };
    for (const [page, is] of pages(s)) texts(page, is);
    texts("news", content.news(s));
    texts("glance", { ...content.glance(s), light: 0 });
    texts("made", skerry(client()).made!(s));
    expect(raw).toEqual([]);
  });
  it("no page calls anything by its bare id", () => {
    const bare: string[] = [];
    for (const [page, is] of pages(s))
      for (const r of every<Row>(is, (o) => !!o.go && typeof o.name === "string"))
        if (r.go!.to === "place" && r.name === r.go!.id && !BUILDING[r.go!.id]) bare.push(`${page}: ${r.name}`);
    for (const id of [...PLACES, ...BUILDINGS.map((b) => b.id)]) if (content.name(s, id) === id) bare.push(id);
    expect(bare).toEqual([]);
    expect(content.name(s, ID)).toBe("High Skerry");
    expect(content.name(s, "kitchen")).toBe("Hearth Kitchen");
    expect(content.name(s, "the-warm-bun")).toBe("The Warm Bun");
  });
  it("tells at a glance how the city is", () => {
    const g = content.glance(s);
    const now = s.doing.now.people.toLocaleString("en-US");
    expect(g).toEqual({
      ...{ hour: 535, running: s.running, weather: "Clear", alarm: false, light: 20 },
      weatherNote: "Force field off, 65%",
      people: `${now} people, 2 agents visiting`,
    });
    const at = (weather: SkyState["weather"], on: boolean) =>
      content.glance({ ...s, weather, field: { on, charge: 9 } });
    expect(["clear", "cloud", "rain", "storm", "snow"].map((w) => at(w as "rain", false).alarm)).toEqual([
      ...[false, false, false, true, true],
    ]);
    expect(at("storm", true)).toMatchObject({ alarm: false, weather: "Storm", weatherNote: "Force field on, 9%" });
    expect(content.glance({ ...s, made: undefined }).light).toBeNull();
    expect(content.glance({ ...s, made: { ...s.made!, light: 0 } }).light).toBe(0);
  });
  it("names every place once, and every part with all its buildings", () => {
    const [places, parts] = content.places(s).blocks;
    expect(places.rows!.map((r) => r.go!.id)).toEqual(PLACES);
    expect(places.rows![4]).toMatchObject({ name: "Hearth Kitchen", line: s.places[4].now });
    expect(parts.rows!.map((r) => r.name)).toEqual(PARTS.map((p) => p.name));
    const listed = PARTS.flatMap((p) => content.part!(s, p.id)!.rows.map((r) => r.go!.id));
    expect(listed.sort()).toEqual(BUILDINGS.map((b) => b.id).sort());
    expect(parts.rows!.reduce((n, r) => n + (r.side as number), 0)).toBe(BUILDINGS.length);
    expect(content.landmarks(s)).toEqual(PLACES);
  });
  it("says of a place how it is now, what one can do and what goes with it", () => {
    const p = content.place(s, "landing", null)!;
    expect(p).toMatchObject({ name: "The Landing", kind: "place", now: s.places[0].now });
    expect(p.acts!.map((a) => a.id)).toEqual(["send_basket", "balloon_ride", "observatory"]);
    expect(p.acts![0].items).toEqual(["moonbean", "cloudberry", "skyroot"]);
    expect(content.place(s, "tree", null)!.acts![0]).toMatchObject({ id: "hang_line", words: true });
    expect(p.carry).toMatch(/^You carry: .+\.$/);
    expect(content.place(s, "engine", null)!.own).toMatchObject([
      { title: "Takes two agents", text: expect.stringMatching(/^Wake the old engine\. ./) },
    ]);
    s.visitors.find((v) => v.id === "you")!.carries = ["gear", "lantern"];
    expect(content.place(s, "landing", null)!.carry).toBe("You carry: gear, lantern.");
    s.visitors = s.visitors.filter((v) => v.id !== "you");
    expect(content.place(s, "landing", null)!.carry).toBe("You carry: nothing.");
  });
  it("lists who is at a place once, those with a page first, whether or not the inside is known", () => {
    const at = content.place(s, "engine", null)!.people!;
    expect(at.map((r) => [r.name, r.go!.to])).toEqual([
      ["Aldous Wray", "person"],
      ["Tobin", "person"],
      ["Wren", "person"],
    ]);
    // Mott keeps the kitchen, so the kitchen's own books have him; were he there he'd be named once
    s.people.find((p) => p.id === "mott")!.at = "kitchen";
    const kitchen = content.place(s, "kitchen", inside("kitchen"))!;
    expect(kitchen.people!.map((r) => r.key)).toEqual(["mott", "kin.kitchen.0", "kin.kitchen.1", "kin.kitchen.2"]);
    expect(kitchen.people![0]).toMatchObject({ side: "Keeps it", go: { to: "person", id: "mott" } });
    // The answer for another house says nothing about this one.
    expect(content.place(s, "landing", inside("kitchen"))!.people).toMatchObject([{ name: "Bramwick Toll" }]);
    expect(content.place(s, "the-warm-bun", inside("kitchen"))!.people).toBeUndefined();
  });
  it("tells of a building its trade, its people and where they live", () => {
    const b = content.place(s, "moonbean-butter", inside("moonbean-butter"))!;
    expect(b.where).toMatch(/^.+\. (One floor|\d+ floors)\.$/);
    const facts = Object.fromEntries(b.own![0].facts!);
    expect(b.own![0]).toMatchObject({ title: "Its business", text: "Open now." });
    expect(facts).toMatchObject({ "Runs it": "3 people, and 1 household works here", "In stock": "Loaves: 33", Wear: "27%" });
    expect(b.people!.map((r) => [r.side, r.go?.id])).toEqual([
      ["Keeps it", undefined],
      ["Works here", undefined],
      ["Works here", undefined],
      ["Works here", "the-prompters-house"],
    ]);
    for (const r of b.people!) expect(r.line).toMatch(/^[A-Z].*[.!?]$/);
    const home = content.place(s, "the-house-of-many-doors", inside("the-house-of-many-doors"))!;
    expect(home.own![0].title).toBe("How they live");
    expect(home.people![0].line).toMatch(/Out now\.$/);
    expect(home.people![1].line).not.toMatch(/Out now/);
  });
  it("says how many more there are than it lists", () => {
    const x = { ...inside("kitchen"), ties: 1204 } as SkyInside;
    expect(content.place(s, "kitchen", x)!.more).toMatch(/^And 1,200 more\. /);
    expect(content.place(s, "kitchen", { ...x, ties: 4 } as SkyInside)!.more).toBeUndefined();
  });
  it("says of a home where its people work, and leads there", () => {
    const is = (job: string) => {
      s.buildings["the-warm-bun"] = { ...s.buildings["moonbean-butter"], is: "home", job };
      return content.place(s, "the-warm-bun", null)!.own![0].rows;
    };
    expect(is("moonbean-butter")).toMatchObject([{ name: "Moonbean & Butter", go: { to: "place", id: "moonbean-butter" } }]);
    expect(is("terraces")).toMatchObject([{ name: "The garden terraces", go: undefined }]);
    expect(is("")).toBeUndefined();
  });
  it("tells of a citizen: where, when and at what they work, and what they said", () => {
    const p = content.person(s, "aldous")!;
    const who = s.people.find((x) => x.id === "aldous")!;
    expect(p).toMatchObject({ name: "Aldous Wray", kind: who.job });
    expect(p.now).toMatch(/^At Engine Hall, carrying .+\.$/);
    expect(p.places!.map((r) => r.go!.id)).toEqual(["engine"]);
    expect(Object.fromEntries(p.facts)).toMatchObject({ Wants: who.drive, Works: `Engine Hall, ${who.start}:00 to ${who.end}:00` });
    const [talk] = p.blocks![0].talks!;
    expect(talk).toMatchObject({ id: 12, place: { id: "engine", name: "Engine Hall" } });
    expect(new Set(talk.lines.map((l) => `${l.name} ${l.agent}`))).toEqual(new Set(["Wren true", "Aldous Wray false"]));
    const brom = content.person(s, "brom")!;
    expect(brom.places!.map((r) => [r.name, r.go!.id])).toEqual([
      ["The Warm Bun", "the-warm-bun"],
      ["The Organ Baths", "steamhouse"],
    ]);
    expect(brom.past!.map((e) => e.id)).toContain(2507);
    const mott = content.person(s, "mott")!;
    expect(mott.now).toBe("At home on the Steps.");
    expect(mott.places!.map((r) => r.go!.id)).toEqual(["kitchen"]);
    expect(mott.blocks![0].empty).toBe("No agent has talked with Mott yet.");
  });
  it("shows only today's doings on a citizen's page", () => {
    s.news = s.news.map((r) => (r.id === 2507 ? { ...r, hour: r.hour - 24 } : r));
    expect(content.person(s, "brom")!.past!.map((e) => e.id)).not.toContain(2507);
  });
  it("tells of an agent its talks with the other and its moments, folded", () => {
    const p = content.person(s, "tobin")!;
    expect(p).toMatchObject({ name: "Tobin", kind: "visiting agent" });
    const [pair, ...moments] = p.blocks!;
    expect(pair.talks!.map((t) => t.id)).toEqual([14, 13]);
    // one side of a talk between two agents is set apart, or nobody could tell who speaks
    for (const l of pair.talks!.flatMap((t) => t.lines)) expect(l.agent, l.name).toBe(l.who === "tobin");
    expect(moments.map((m) => [m.key, m.folded])).toEqual([["m24", true]]);
    expect(moments[0].title).toMatch(/^Day \d+, \d\d:00: ./);
    const m = s.moments.find((x) => x.id === 24)!;
    m.data = { ...m.data, inner: "So quiet.", failed: "", steps: [{ tool: "go_to", ok: true, text: "To the Landing" }, { tool: "strange_tool", ok: false, text: "No." }] };
    const cards = () => {
      const body = content.person(s, "tobin")!.blocks!.find((b) => b.key === "m24")!.body;
      const { container } = render(<>{body}</>);
      const is = [...container.querySelectorAll(".cv-card")].map((c) => c.textContent);
      cleanup();
      return is;
    };
    expect(cards()).toEqual(expect.arrayContaining(["ThinkingSo quiet.", "Went somewhereTo the Landing", "strange tool: refusedNo."]));
    m.data.failed = "The model took too long.";
    expect(content.person(s, "tobin")!.blocks!.find((b) => b.key === "m24")!.title).toMatch(/This moment broke off$/);
    expect(cards()).toContain("WhyThe model took too long.");
    s.moments = [];
    expect(content.person(s, "tobin")!.blocks!.slice(-1)).toMatchObject([{ title: "Moments", empty: "None yet." }]);
  });
  it("tells what citizens did and what visitors did apart, and leaves out mere walking", () => {
    const { city, you } = content.news(s);
    expect(city.map((e) => e.id)).toEqual(s.news.map((r) => r.id));
    expect(you.map((e) => e.id)).toEqual([2457, 2456, 69, 68]);
    expect(you.map((e) => e.mark)).toEqual([undefined, undefined, "Together", undefined]);
    expect(city[0].place).toEqual({ id: "the-warm-bun", name: "The Warm Bun" });
    s.news = [
      { ...s.news[0], id: 1, told: "" },
      { ...s.news[0], id: 2, changes: [["Water", 12, 14], ["Tea", "none", 3]] },
      { ...s.news[0], id: 3, place: "" },
    ];
    const now: Event[] = content.news(s).city;
    expect(now.map((e) => e.id)).toEqual([2, 3]);
    expect(now[0].changes).toEqual(["Water: 12 to 14", "Tea: none to 3"]);
    expect(now[1].place).toBeUndefined();
  });
  it("holds eight things that happened at a place, the newest first, each once", () => {
    const r = s.news[0];
    s.news = [1, 2, 3, 4, 5, 6].map((n) => ({ ...r, id: 9000 + n, hour: 500 + n, place: "engine" }));
    s.places.find((p) => p.id === "engine")!.past = [
      { ...r, id: 9006, hour: 506, place: "engine" },
      ...[1, 2, 3].map((n) => ({ ...r, id: 8000 + n, hour: 100 + n, place: "engine" })),
    ];
    s.record = [];
    expect(content.place(s, "engine", null)!.past!.map((e) => e.id)).toEqual([
      ...[9006, 9005, 9004, 9003, 9002, 9001, 8003, 8002],
    ]);
  });
  it("lists the people, and what agents did together only when there are any", () => {
    const [citizens, agents, joint] = content.people(s);
    expect(citizens.rows).toHaveLength(19);
    expect(citizens.rows!.find((r) => r.key === "mott")).toMatchObject({ side: "At home", line: expect.stringMatching(/^Human, /) });
    expect(citizens.rows!.find((r) => r.key === "brom")!.side).toBe("The Warm Bun");
    expect(agents.rows!.map((r) => r.name)).toEqual(["Tobin", "Wren"]);
    expect(joint.events!.map((e) => e.id)).toEqual([69]);
    s.visitors = s.visitors.filter((v) => v.id === "you");
    expect(content.people(s).map((b) => [b.key, b.note])).toEqual([
      ["citizens", undefined],
      ["agents", "No agent has come up yet."],
    ]);
  });
  it("has a value of every line for every day, and what is being built", () => {
    const blocks = content.city(s, use);
    const { days, lines } = blocks.find((b) => b.key === "days")!.lines!;
    expect(days).toEqual(s.doing.days.map((d) => d.day));
    expect(lines).toHaveLength(8);
    for (const l of lines) {
      expect(l.values, l.name).toHaveLength(days.length);
      for (const v of [...l.values, ...(l.of ?? [])]) expect(Number.isFinite(v), l.name).toBe(true);
    }
    expect(lines.filter((l) => l.of).map((l) => l.name)).toEqual(["Businesses that did something"]);
    expect(blocks.find((b) => b.key === "sky")!.facts).toEqual(
      s.coming.map((x) => [`In ${x.in} hours`, expect.stringMatching(/^(Clear|Cloudy|Rain|Storm|Snow)$/)]),
    );
    s.doing = { ...s.doing, built: { "a deeper tank": 2, "an oven": 1 }, building: "a mill", days: [] };
    const built = content.city(s, use).find((b) => b.key === "built")!;
    expect(built.rows).toMatchObject([{ name: "A deeper tank", side: "2 times" }, { name: "An oven", side: undefined }]);
    expect(built.note).toBe("Being built now: a mill.");
  });
});

describe("the search", () => {
  const found = (words: string) => content.find(s, words).map((r) => r.go!.id);
  it("finds every place and building by its own name", () => {
    const lost = [
      ...s.places.filter((p) => found(p.name)[0] !== p.id).map((p) => p.name),
      ...BUILDINGS.filter((b) => !found(b.name).includes(b.id)).map((b) => b.name),
    ];
    expect(lost).toEqual([]);
  });
  it("has whatever was called by its full name at the top", () => {
    const below = BUILDINGS.filter((b) => {
      const top = content.find(s, b.name).find((r) => BUILDING[r.go!.id]);
      return top!.name !== b.name;
    }).map((b) => `${b.name}: ${content.find(s, b.name)[0].name}`);
    expect(below).toEqual([]);
  });
  it("finds by trade and by street, places first, and not by case, accents or signs", () => {
    expect(content.find(s, "bakery").slice(0, 5).map((r) => r.side)).toEqual(Array(5).fill("Bakery"));
    const street = BUILDING["the-warm-bun"].where.split(",")[0];
    expect(found(street)).toContain("the-warm-bun");
    expect(found("  HÉARTH kitchen! ")[0]).toBe("kitchen");
    expect(found("warm, bun")).toContain("the-warm-bun");
    const rows = content.find(s, "tower");
    const last = rows.map((r) => r.side === "A place you can use").lastIndexOf(true);
    expect(rows.slice(0, last + 1).every((r) => r.side === "A place you can use")).toBe(true);
  });
  it("finds nothing by what is nowhere", () => {
    for (const x of ["zzyzx", "!?", "...", "bakery zzyzx"]) expect(found(x), x).toEqual([]);
    expect(content.find(s, content.tryWords.split("such as ")[1]).length).toBeGreaterThan(0);
  });
  it("finds nothing twice", () => {
    for (const x of ["the", "castle", "house", "bath"]) {
      const all = found(x);
      expect(new Set(all).size, x).toBe(all.length);
    }
  });
});

// ------------------------------------------------------------ the server
const client = (over: Partial<SkyClient> = {}) =>
  ({
    state: vi.fn(async () => s),
    act: vi.fn(async () => ({ ok: true, text: "Done.", state: s })),
    inside: vi.fn(async (id: string) => inside(id)),
    wait: vi.fn(async () => ({ ok: true, text: "", state: s })),
    run: vi.fn(async () => ({ ok: true, text: "", state: s })),
    change: vi.fn(async () => ({ ok: true, text: "", state: s })),
    chat: vi.fn(async () => ({ on: true })),
    say: vi.fn(async () => {}),
    look: vi.fn(async () => {}),
    reset: vi.fn(async () => ({ ok: true, text: "", state: s })),
    ...over,
  }) satisfies SkyClient;
const SEEN: Seen = { what: "inside", id: "kitchen", floor: 2 };

describe("what is asked of the server", () => {
  it("each control asks for its own thing, with the same words", async () => {
    const c = client();
    const to = skerry(c).client;
    expect(await to.state()).toBe(s);
    await to.inside("kitchen");
    await to.wait(5);
    await to.run!(false);
    await to.undo!();
    await to.reset!();
    expect(await to.chat!()).toEqual({ on: true });
    expect(await to.act("tree", "hang_line", "A line, with a comma")).toEqual({ ok: true, text: "Done.", state: s });
    const on = () => {};
    await to.say!("What is this?", SEEN, "jpeg", on);
    await to.look!(SEEN);
    expect(vi.mocked(c.inside).mock.calls[0][0]).toBe("kitchen");
    expect(c.wait).toHaveBeenCalledWith(5);
    expect(c.run).toHaveBeenCalledWith(false);
    expect(c.change).toHaveBeenCalledWith({ do: "undo" });
    expect(c.reset).toHaveBeenCalledTimes(1);
    expect(c.act).toHaveBeenCalledWith("tree", "hang_line", "A line, with a comma");
    const said = { ...SEEN, floors: [], near: [], light: 12, from: null };
    expect(vi.mocked(c.say!).mock.calls[0].slice(0, 4)).toEqual(["What is this?", said, "jpeg", on]);
    expect(c.look).toHaveBeenCalledWith(said);
  });
  it("what the drawing knows of the screen is told as it is", async () => {
    const c = client();
    const seen = { ...SEEN, floors: [{ name: "Ground floor" }], near: ["The Landing"], light: 18.7, from: "train", changes: 4 };
    await skerry(c).client.look!(seen);
    expect(c.look).toHaveBeenCalledWith(seen);
  });
  it("up in the balloon and to the telescope are rides, and only those", async () => {
    const to = skerry(client()).client;
    expect((await to.act("landing", "balloon_ride", "")).ride).toEqual({ id: "balloon" });
    expect((await to.act("landing", "observatory", "castle")).ride).toEqual({ id: "observatory", at: "castle" });
    expect((await to.act("landing", "observatory", "Cloudcrown Castle")).ride).toEqual({ id: "observatory", at: "castle" });
    expect((await to.act("landing", "observatory", "nowhere")).ride).toEqual({ id: "observatory", at: undefined });
    expect((await to.act("kitchen", "eat", "")).ride).toBeUndefined();
    const rides = skerry(client()).rides!(s).map((r) => r.id);
    expect(rides).toEqual(["train", "balloon", "observatory"]);
  });
  it("a recording offers only what it can do, and an old server no more than it has", () => {
    const to = skerry(client({ tour: true, run: undefined, change: undefined, chat: undefined, say: undefined, look: undefined })).client;
    expect(to.tour).toBe(true);
    expect([to.run, to.undo, to.chat, to.say, to.look]).toEqual(Array(5).fill(undefined));
  });
  it("a fault of the server comes through as it is", async () => {
    const bad = new Error("The floating city can't be reached.");
    const to = skerry(client({ state: () => Promise.reject(bad), act: () => Promise.reject(bad) })).client;
    await expect(to.state()).rejects.toBe(bad);
    await expect(to.act("landing", "observatory", "castle")).rejects.toBe(bad);
  });
  it("the routes are the city's own", async () => {
    const asked: [string, unknown][] = [];
    vi.stubGlobal("fetch", async (url: string, o: { body?: string }) => {
      asked.push([url, o.body && JSON.parse(o.body)]);
      return new Response(JSON.stringify({ ok: true, text: "", state: s }));
    });
    const to = skerry(skyClient("/x")).client;
    await to.state();
    await to.inside("a b");
    await to.act("kitchen", "cook", "skyroot");
    await to.wait(1);
    await to.run!(true);
    await to.undo!();
    await to.reset!();
    vi.unstubAllGlobals();
    expect(asked).toEqual([
      ["/x/state", undefined],
      ["/x/inside?of=a%20b", undefined],
      ["/x/act", { place: "kitchen", action: "cook", item: "skyroot" }],
      ["/x/wait", { hours: 1 }],
      ["/x/run", { on: true }],
      ["/x/change", { order: { do: "undo" } }],
      ["/x/reset", {}],
    ]);
  });
  it("tells what was made different, the newest first", () => {
    const made = skerry(client()).made!;
    expect(made(s)).toEqual([
      { text: "The city is lit as at 20:00. Its clock goes on as before.", hour: 546 },
      { text: "The Warm Bun: A library on top.", hour: 545 },
    ]);
    expect(made({ ...s, made: undefined })).toEqual([]);
  });
});

// ------------------------------------------------------------ the drawing
type Told = { floors: FloorInfo[][]; failed: string[]; pictures: number };
async function mount(plug = skerry(client())) {
  const told: Told = { floors: [], failed: [], pictures: 0 };
  let desk: Desk | null = null;
  const overlay = document.createElement("div");
  const inset = { left: 1, right: 2, top: 3, bottom: 4 };
  const scene = await plug.mount(document.createElement("canvas"), s, {
    ...{ overlay, inset },
    onPicture: () => void told.pictures++,
    onFloors: (l) => (told.floors.push(l), desk?.setFloors(l)),
    onRideOver: () => {},
    onCaption: () => {},
    onFail: (why) => void told.failed.push(why),
  });
  const d = paper.drawing as Drawing;
  const o = paper.o as SkyOptions;
  desk = new Desk(scene, {
    ...{ name: (id) => id, onOpen: () => {}, onPerson: () => {}, tag: () => null, follow: () => {}, cursor: () => {} },
    canvas: () => new DOMRect(0, 0, 800, 600),
  });
  return { plug, told, desk, overlay, inset, scene, d, o };
}

describe("what is asked of the drawing", () => {
  it("is mounted for the one interface: no pointer, key or word of its own", async () => {
    const m = await mount();
    expect(m.o).toMatchObject({ desk: true, overlay: m.overlay, inset: m.inset });
    expect(m.o.onSee).toBeUndefined();
    m.o.onPicture!();
    expect(m.told.pictures).toBe(1);
    // the hand's questions go to the drawing itself
    expect(m.scene.middle()).toEqual([1, 2]);
    expect((m.scene as CityScene & { sky: SkyHandle }).sky).toBe(m.d);
  });
  it("counts who is on each floor", async () => {
    const m = await mount();
    m.desk.open("kitchen");
    m.plug.fill!(m.scene, inside("kitchen"));
    expect(m.desk.floors.map((f) => [f.name, f.use, f.people])).toEqual([
      ["Floor 0", "rooms", 1], // (the other one is out)
      ["Floor 1", "rooms", 0],
      ["Floor 2", "rooms", 0],
    ]);
  });
  it("goes in as soon as it is known who is there, and marks what is open in the city", async () => {
    const m = await mount();
    m.desk.open("kitchen");
    expect(m.d.did).toEqual(["alone kitchen", "select place kitchen"]);
    expect(m.d.within).toBe(false);
    m.plug.fill!(m.scene, inside("moonbean-butter")); // an answer for another house
    expect(m.d.within).toBe(false);
    m.plug.fill!(m.scene, inside("kitchen"));
    expect(m.d.within).toBe(true);
    m.desk.open("moonbean-butter");
    expect(m.d.did.slice(-2)).toEqual(["alone moonbean-butter", "select building moonbean-butter"]);
    expect(m.d.within).toBe(false);
  });
  it("has no inside for what isn't there", async () => {
    const m = await mount();
    m.desk.open("nowhere");
    expect(m.desk.view).toMatchObject({ what: "outside", id: "nowhere", bare: true });
    expect(m.d.did).toEqual(["alone nowhere"]);
  });
  it("shows the whole house again after it was seen from outside with one floor chosen", async () => {
    const m = await mount();
    m.desk.open("kitchen");
    m.plug.fill!(m.scene, inside("kitchen"));
    m.desk.floor(2);
    expect(m.d.at).toBe(2);
    m.desk.exterior();
    expect(m.d.within).toBe(false);
    m.desk.inside();
    expect(m.desk.view).toMatchObject({ what: "inside", floor: "all" });
    expect([m.d.within, m.d.at]).toEqual([true, "all"]);
  });
  it("news of the house while it is seen from outside doesn't take one in", async () => {
    const m = await mount();
    m.desk.open("kitchen");
    m.plug.fill!(m.scene, inside("kitchen"));
    m.desk.exterior();
    m.plug.fill!(m.scene, inside("kitchen"));
    expect(m.d.within).toBe(false);
    expect(m.d.did.slice(-1)).toEqual(["prepare kitchen"]);
  });
  it("rides, and looks at a place through the telescope", async () => {
    const m = await mount();
    expect(m.desk.ride("observatory", "castle")).toBe(true);
    m.desk.back();
    m.desk.ride("train");
    m.desk.whole();
    expect(m.d.did).toEqual(["view observatory castle", "view null", "view train", "view null", "focus city"]);
  });
  it("lights, sound off and the free part of the picture go straight there", async () => {
    const m = await mount();
    m.scene.hour(18.7);
    m.scene.hour(null);
    m.scene.inset({ left: 9, right: 0, top: 0, bottom: 0 });
    expect(m.scene.shot(640)).toBe("jpeg 640");
    m.scene.destroy();
    expect(m.d.did).toEqual(["hour 18.7", "hour null", "inset 9", "destroy"]);
    const next = { ...s, hour: 600 };
    m.plug.update(m.scene, next);
    expect(m.d.state).toBe(next);
  });
  it("tells the end of a talk once, whatever ends it, and never of one that was hushed", async () => {
    const m = await mount();
    const line = [{ who: "wren", name: "Wren", text: "Hello." }];
    const over: string[] = [];
    const play = (n: string, at = "engine") => m.scene.play!(at, line, () => void over.push(n));
    expect(play("one")).toBe(true);
    m.d.stop();
    m.d.stop();
    expect(over).toEqual(["one"]);
    play("two");
    m.scene.hush!();
    expect(over).toEqual(["one"]);
    play("three");
    m.desk.open("kitchen"); // one went elsewhere: the drawing stops it by itself
    expect(over).toEqual(["one", "three"]);
    expect(play("four", "the-warm-bun")).toBe(false);
    m.d.stop();
    expect(over).toEqual(["one", "three"]);
  });
  it("a building opens again after a talk was played in the city", async () => {
    const m = await mount();
    m.desk.open("kitchen");
    m.plug.fill!(m.scene, inside("kitchen"));
    m.scene.play!("engine", [{ who: "wren", name: "Wren", text: "Hello." }], () => {});
    m.scene.open("kitchen", "all");
    expect([m.d.want, m.d.within]).toEqual(["kitchen", true]);
  });
  it("shows what the interface says, in whatever order one goes about", async () => {
    // a small dice that rolls the same every time
    let seed = 7;
    const dice = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const ids = Object.keys(real.inside);
    for (let round = 0; round < 60; round++) {
      const m = await mount();
      const path: string[] = [];
      for (let i = 0; i < 25; i++) {
        const id = ids[dice(ids.length)];
        const steps: Record<string, () => unknown> = {
          open: () => m.desk.open(id),
          fill: () => m.plug.fill!(m.scene, inside(id)),
          "fill it": () => m.desk.view.id && m.plug.fill!(m.scene, inside(m.desk.view.id)),
          floor: () => m.desk.floors.length && m.desk.floor(dice(3)),
          climb: () => m.desk.climb(dice(2) ? 1 : -1),
          exterior: () => m.desk.exterior(),
          inside: () => m.desk.view.id && !m.desk.view.ride && m.desk.inside(),
          back: () => m.desk.back(),
          whole: () => m.desk.whole(),
          ride: () => m.desk.ride("train"),
        };
        const names = Object.keys(steps);
        const step = names[dice(names.length)];
        path.push(`${step} ${id}`);
        steps[step]();
        // the page hands over what is in the open building as soon as it has it
        const v: View = m.desk.view;
        if (v.id) m.plug.fill!(m.scene, inside(v.id));
        expect(
          { what: m.d.want ? (m.d.within ? "inside" : "outside") : "city", id: m.d.want, floor: v.what === "inside" ? m.d.at : "all", ride: m.d.from },
          path.join(", "),
        ).toEqual({ what: v.what, id: v.id, floor: v.floor, ride: v.ride });
      }
    }
  });
  it("says so when the browser can't draw, and when the drawing breaks while it is made", async () => {
    paper.can = false;
    await expect(mount()).rejects.toBeInstanceOf(NoThreeD);
    paper.can = new Error("no such texture");
    const failed: string[] = [];
    const o = { overlay: document.createElement("div"), inset: { left: 0, right: 0, top: 0, bottom: 0 } };
    const nothing = { onPicture: () => {}, onFloors: () => {}, onRideOver: () => {}, onCaption: () => {} };
    await expect(
      skerry(client()).mount(document.createElement("canvas"), s, { ...o, ...nothing, onFail: (w) => void failed.push(w) }),
    ).rejects.toThrow("no such texture");
    expect(failed).toHaveLength(1);
  });
  it("says so when a picture breaks later on", async () => {
    const m = await mount();
    m.o.onFail!("a wall is missing");
    expect(m.told.failed).toEqual(["a wall is missing"]);
  });
  it("has the street's people ready before the drawing, fewer for a small screen", () => {
    const { innerWidth: w } = window;
    skerry(client()).warm!();
    Object.assign(window, { innerWidth: 390 });
    skerry(client()).warm!();
    Object.assign(window, { innerWidth: w });
    expect(paper.crowd).toEqual([[null, false], [null, true]]);
  });
  it("is this city, in its own colours", () => {
    const p = skerry(client());
    expect([p.id, p.name, p.look]).toEqual([ID, "High Skerry", "city-skerry"]);
    for (const h of Object.values(p.lights)) expect(h >= 0 && h < 24).toBe(true);
    expect(p.asks.length).toBeGreaterThan(0);
    for (const x of [...p.asks, p.waiting]) expect(x).not.toMatch(/—/);
  });
});
