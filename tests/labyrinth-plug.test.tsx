// @vitest-environment jsdom
/** Labyrinth under the one interface of all cities: what its pages say, where every name leads, and what is asked of its server and
 * its drawing. */
import { readFileSync } from "node:fs";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeLabyrinth } from "../dev/labyrinth-fake";
import { Blocks } from "../src/city/pages";
import { NoThreeD, type Block, type PersonPage, type PlacePage, type Ref, type Row, type Use } from "../src/city/types";
import { contentFor, ID } from "../src/laby/content";
import { labyrinth, whoIsIt, type LabyCity } from "../src/laby/plug";
import { LINKS, MOODS, RIDES, type LabyClient, type LabyInside, type LabyOrder, type LabySeen, type LabyState } from "../src/laby/page/types";
import type { DeskOpts, SceneOpts } from "../src/laby/page/scene";
import { BUILDING, BUILDINGS, PARTS } from "../src/laby/register";
import { listed } from "../src/laby/page/listed";
import type { Placed } from "../src/laby/rooms/people";
import lived from "./fixtures/labyrinth-state.json";

/** A drawing that only writes down what is asked of it. */
const drawing = vi.hoisted(() => ({ did: [] as string[], opts: null as unknown, id: "", ready: Promise.resolve() }));
vi.mock("../src/laby/page/scene", () => ({
  mountLaby: (_: unknown, o: SceneOpts) => {
    drawing.opts = o;
    const note =
      (name: string, gives?: unknown) =>
      (...a: unknown[]) => (drawing.did.push([name, ...a.map((x) => JSON.stringify(x))].join(" ")), gives);
    return {
      ready: drawing.ready,
      ...Object.fromEntries(["hour", "calm", "closed", "weather", "dispose"].map((n) => [n, note(n)])),
      ear: () => ({}),
      near: () => ["Song"],
      seen: () => ({ what: drawing.id ? "inside" : "city", id: drawing.id, floor: "all", from: null }),
      desk: {
        ...Object.fromEntries(["whole", "leave", "exterior", "booked"].map((n) => [n, note(n)])),
        ride: (id: string | null) => (drawing.did.push(`ride ${id}`), id !== "nowhere"),
        open(id: string, floor: unknown) {
          drawing.did.push(`open ${id} ${floor}`);
          drawing.id = id;
          o.desk!.onFloors(id, ["hall", "kitchen", "sleep"]);
          return true;
        },
      },
    };
  },
}));

const real = lived as unknown as LabyState;
let fake: LabyState;
const content = contentFor(fakeLabyrinth());
beforeAll(async () => {
  // jsdom has no media queries.
  window.matchMedia ??= (() => ({ matches: false })) as never;
  const c = fakeLabyrinth({ hour: 20 });
  await c.change({ do: "close", what: "song" });
  fake = (await c.change({ do: "mood", mood: "rain", hours: "12" } as LabyOrder)).state;
  fake.visitors.push({ id: "agent-1", name: "Pip", at: "kitchen", carries: ["a lamp"], owes: 1 });
});
beforeEach(() => {
  drawing.did.length = 0;
  drawing.id = "";
  // a browser that draws
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ getExtension: () => null } as never);
});
afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});
const use: Use = { busy: false, drawn: true, send: async () => true, go: () => {}, ride: () => {} };
const blocksOf = (x: PlacePage | PersonPage): Block[] => ("facts" in x ? (x.blocks ?? []) : ((x as PlacePage).own ?? []));
/** Every name of a page that can be pressed. */
const leads = (blocks: Block[], rows: Row[] = []): Ref[] => [
  ...[...rows, ...blocks.flatMap((b) => b.rows ?? [])].flatMap((r) => (r.go ? [r.go] : [])),
  ...blocks.flatMap((b) => [...(b.events ?? []), ...(b.talks ?? [])]).flatMap((e) => (e.place ? [{ to: "place", id: e.place.id } as const] : [])),
  ...blocks.flatMap((b) => (b.events ?? []).flatMap((e) => (e.who ?? []).map((w) => ({ to: "person", id: w.id! }) as const))),
];
const there = (s: LabyState, to: Ref) =>
  to.to === "place" ? !!content.place(s, to.id, null) : to.to === "person" ? !!content.person(s, to.id) : to.to === "part" ? !!content.part!(s, to.id) : true;

describe.each([
  ["as it was lived", () => real],
  ["made up", () => fake],
])("the content of a city %s", (_, of) => {
  it("leads from every name to something that is there", () => {
    const s = of();
    const news = content.news(s);
    const all = [
      ...leads(content.places(s).blocks),
      ...leads(content.people(s)),
      ...leads(content.city(s, use)),
      ...leads([{ key: "n", title: "", events: [...news.city, ...news.you] }]),
      ...[...s.places, ...BUILDINGS].flatMap((p) => {
        const x = content.place(s, p.id, null)!;
        return [
          ...leads([...blocksOf(x), { key: "p", title: "", events: x.past }], [...(x.people ?? []), ...(x.near ?? [])]),
          ...(x.part ? [{ to: "part", id: x.part.id } as const] : []),
        ];
      }),
      ...[...s.people, ...s.visitors.filter((v) => v.id !== "you")].flatMap((p) => {
        const x = content.person(s, p.id)!;
        return leads([...blocksOf(x), { key: "p", title: "", events: x.past }], x.places);
      }),
    ];
    expect(all.length).toBeGreaterThan(2000);
    expect(all.filter((to) => !there(s, to))).toEqual([]);
  });
  it("names every place once, and every part of the city with its buildings", () => {
    const s = of();
    const blocks = content.places(s).blocks;
    const parts = blocks.find((b) => b.key === "parts")!;
    const ids = blocks.filter((b) => b !== parts).flatMap((b) => b.rows!.map((r) => r.key));
    expect([...ids].sort()).toEqual(s.places.map((p) => p.id).sort());
    expect(parts.rows!.reduce((n, r) => n + Number(r.side), 0)).toBe(826);
    expect(PARTS.reduce((n, p) => n + content.part!(s, p.id)!.rows.length, 0)).toBe(826);
  });
  it("has a name for the city and every place, and no bare id on a page", () => {
    const s = of();
    expect(content.name(s, ID)).toBe("Labyrinth");
    for (const id of content.landmarks(s)) expect(content.name(s, id)).toMatch(/^[A-Z]/);
    for (const p of s.people) expect(content.person(s, p.id)!.now).not.toMatch(/^At [a-z-]+\d|undefined/);
  });
});

/** somebody drawn in an open building */
const body = (id: string, room: number, act: Placed["act"], { asleep = false, ...folk }: Partial<Placed["folk"]> & { asleep?: boolean } = {}) =>
  ({ room, act, asleep, folk: { id, name: id, age: "adult", craft: "keeper", shift: "stay", ...folk } }) as unknown as Placed;

describe("what the pages say", () => {
  it("knows the same buildings as the city itself", () => {
    for (const name of ["labyrinth_homes.json", "labyrinth_spots.json"]) {
      const at = (dir: string) => readFileSync(`${__dirname}/${dir}/${name}`, "utf8");
      expect(at("../src/data") === at("../server/cities/data"), name).toBe(true);
    }
    expect(BUILDINGS).toHaveLength(826);
  });
  it("tells at a glance how the city is", () => {
    expect(content.glance(real)).toMatchObject({ hour: 424, running: true, weather: "Mist", light: null, alarm: false });
    expect(content.glance(real).weatherNote).toMatch(/^Light of the Tree: \d+%$/);
    expect(content.glance(real).people).toMatch(/^[\d,]+ people, [\d,]+ homes$/);
    expect(content.glance({ ...fake, glim: { ...fake.glim, loop: false } })).toMatchObject({ weather: "Great rain", weatherNote: "The light's way is broken", alarm: true });
  });
  it("finds places before buildings, and buildings by name, by what they are and by part of the city", () => {
    expect(content.find(real, "still heart")[0]).toMatchObject({ key: "heart", side: "station of the light" });
    const b = BUILDINGS[40];
    expect(content.find(real, b.name.toUpperCase()).map((r) => r.key)).toContain(b.id);
    expect(content.find(real, "nest").length).toBeGreaterThan(5);
    expect(content.find(real, "barter").length).toBeGreaterThan(5);
    expect(content.find(real, "xyzzy")).toEqual([]);
    const keys = content.find(real, "kitchen").map((r) => r.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
  it("tells of a home who lives there, on which floor and how they live", () => {
    const b = BUILDINGS.find((x) => x.kindred && x.floors.length > 1)!;
    const inside = {
      ...{ id: b.id, name: b.name, what: "" },
      people: [
        { id: "tamlin", name: "Tamlin", age: "grown", does: "at home", floor: 0, out: false, citizen: true, craft: "grower" },
        { name: "Orrin", age: "grown", does: "eating together", floor: 0, out: false },
        { name: "Wenna", age: "child", does: "out on the boughs", floor: 1, out: true },
      ],
      home: { craft: "grower", shift: "night", people: 2, owes: 1, owed: 3, hungry: 0, content: 80, working: true },
    } satisfies LabyInside;
    const x = content.place(real, b.id, inside)!;
    expect(x.people).toEqual([
      expect.objectContaining({ name: "Tamlin", line: "Grower, lives here. At home.", side: "In", go: { to: "person", id: "tamlin" } }),
      expect.objectContaining({ name: "Orrin", line: "Grown-up. Eating together.", side: "In" }),
      expect.objectContaining({ name: "Wenna", line: "Child. Out on the boughs.", side: "Out now" }),
    ]);
    // once they are drawn: the floor one sees them on and what they do there, and whoever came by
    const drawn = [body(`${b.id}/b1`, 1, "eat"), body("tamlin", 0, "carve"), body(`${b.id}/g0`, 0, "talk", { name: "Pip", craft: "guest", shift: "day" })];
    expect(content.place(real, b.id, { ...inside, drawn: () => drawn })!.people).toEqual([
      expect.objectContaining({ name: "Tamlin", line: "Grower, lives here. Carving.", side: "Ground floor" }),
      expect.objectContaining({ name: "Orrin", line: "Grown-up. Eating together.", side: "2nd floor" }),
      expect.objectContaining({ name: "Pip", line: "A guest. Talking.", side: "Ground floor" }),
      expect.objectContaining({ name: "Wenna", line: "Child. Out on the boughs.", side: "Out now" }),
    ]);
    expect(x.now).toBe("They are at work at this hour.");
    expect(x.own![0].facts).toEqual([
      ["In the books", "2 people, growers"],
      ["Work", "At night"],
      ["Their cord", "Owes 1 knot, is owed 3"],
      ["Fed", "Everybody ate"],
      ["Contentment", "80%"],
    ]);
    expect(x.near!.length).toBeGreaterThan(0);
    // of another building it says nothing
    const other = content.place(real, BUILDINGS.find((y) => y.kindred && y !== b)!.id, inside)!;
    expect([other.people, other.own]).toEqual([undefined, undefined]);
  });
  it("tells of a place what is so now, what one can do there and what one carries", () => {
    const p = real.places.find((x) => x.id === "kitchen")!;
    const x = content.place(real, "kitchen", null)!;
    expect(x).toMatchObject({ name: p.name, about: p.what, now: p.now, carry: "You carry: nothing. Your cord has 0 knots in it: that is how many favors you owe." });
    expect(x.acts!.map((a) => a.id)).toEqual(p.actions.map((a) => a.id));
    expect(x.past!.length).toBeGreaterThan(0);
    expect(content.place(fake, "kitchen", null)!.people!.map((r) => r.name)).toContain("Pip");
    expect(content.place(real, "nowhere", null)).toBeNull();
  });
  it("tells of a citizen and of a visiting agent, and has no page for the visitor", () => {
    const x = content.person(fake, "mabbet")!;
    expect(x).toMatchObject({ name: "Mabbet Loud Ladle", kind: "Cap cook", now: "At The Kitchen of a Hundred Hands, stirring." });
    expect(x.facts).toEqual(
      expect.arrayContaining([
        ["Cord", "Owes 2 knots, is owed 9"],
        ["Oldest knot", "Tied with Saffron Kitchen"],
        ["Grudge", "Her brother."],
      ]),
    );
    expect(x.places!.map((r) => r.side)).toEqual(["Works here, is in", "Lives here"]);
    expect(content.person(fake, "agent-1")!.now).toBe("At The Kitchen of a Hundred Hands, carrying a lamp.");
    expect(content.person(real, "you")).toBeNull();
  });
  it("has all numbers of the old page about the city", () => {
    const blocks = content.city(real, use);
    expect(blocks.map((b) => b.key)).toEqual(["now", "light", "way-loop", "way-station", "way-bough", "way-return", "sky", "kindling", "stores", "yesterday"]);
    const of = (key: string) => blocks.find((b) => b.key === key)!;
    expect(of("light").stats).toHaveLength(9);
    expect(of("sky").facts![0]).toEqual(["In 3 hours", "Clear"]);
    expect(of("stores").facts!.map(([n]) => n)).toEqual(expect.arrayContaining(["Harvest", "Fallen wood"]));
    expect(blocks.flatMap((b) => (b.key.startsWith("way-") ? b.rows! : []))).toHaveLength(LINKS.length);
    expect(of("kindling").facts![0]).toEqual(["Last time", `Day ${real.kindling.last[0].day + 1}`]);
  });
  it("closes and opens any part of the light's way, all of it, and asks for weather", async () => {
    const orders: LabyOrder[] = [];
    const c = { change: async (o: LabyOrder) => (orders.push(o), { ok: true, text: "", state: fake }) } as unknown as LabyClient;
    const send: Use["send"] = async (order) => !!(await order());
    const { container } = render(<Blocks blocks={contentFor(c).city(fake, { ...use, send })} use={use} />);
    for (const d of container.querySelectorAll("details")) d.open = true;
    const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
    press("Close The Breathing Looms");
    press("Open Song");
    press("Open everything");
    const sky = screen.getByRole("combobox") as HTMLSelectElement;
    expect([...sky.options].map((o) => o.value)).toEqual(MOODS.map((m) => m.id));
    expect(sky.value).toBe("rain");
    fireEvent.change(sky, { target: { value: "mist" } });
    expect(orders).toEqual([
      { do: "close", what: "looms" },
      { do: "open", what: "song" },
      { do: "open", what: "all" },
      { do: "mood", mood: "mist", hours: "12" },
    ]);
    expect(container.textContent).toContain("Closed now: Song.");
  });
});

describe("the plug", () => {
  const start = async (c: LabyClient = fakeLabyrinth(), s = real) => {
    const heard = { floors: [] as unknown[], over: [] as unknown[], pictures: 0, failed: "" };
    const city = labyrinth(c);
    const mounting = city.mount(document.createElement("canvas"), s, {
      overlay: document.createElement("div"),
      inset: { left: 0, right: 0, top: 0, bottom: 0 },
      onPicture: () => void heard.pictures++,
      onFloors: (x) => void heard.floors.push(x),
      onRideOver: (to) => void heard.over.push(to),
      onCaption: () => {},
      onFail: (why) => void (heard.failed = why),
    });
    const picture = () => (drawing.opts as { desk: DeskOpts }).desk.onPicture();
    const scene = (await mounting) as LabyCity;
    picture();
    drawing.did.length = 0;
    return { city, scene, heard, picture, tells: (drawing.opts as { desk: DeskOpts }).desk };
  };
  /** the hours it was lit as, and those the city was said to live at */
  const [hours, lived] = [1, 2].map((i) => () => drawing.did.filter((x) => x.startsWith("hour")).map((x) => Number(x.split(" ")[i])));

  it("hands what one does on to the city's server", async () => {
    const asked: unknown[] = [];
    const say =
      (name: string) =>
      async (...a: unknown[]) => (asked.push([name, ...a]), { ok: true, text: "", state: real });
    const names = ["act", "wait", "run", "change", "reset", "look"] as const;
    const { client } = labyrinth(Object.fromEntries(names.map((n) => [n, say(n)])) as never);
    expect(await client.act("kitchen", "eat", "")).not.toHaveProperty("ride");
    // whoever slides down the root goes along
    expect(await client.act("laugh", "slide", "")).toMatchObject({ ride: { id: "laugh" } });
    await client.wait(6);
    await client.run!(false);
    await client.undo!();
    await client.reset!();
    await client.look!({ what: "city", id: "", floor: "all" });
    expect(asked).toEqual([
      ["act", "kitchen", "eat", ""],
      ["act", "laugh", "slide", ""],
      ["wait", 6],
      ["run", false],
      ["change", { do: "undo" }],
      ["reset"],
      ["look", { what: "city", id: "", floor: "all", floors: [], near: [], light: 12, changes: 0, from: null }],
    ]);
  });
  it("gives the guide the picture as well as the words", async () => {
    const c = fakeLabyrinth();
    const say = vi.spyOn(c, "say");
    const signal = new AbortController().signal;
    await labyrinth(c).client.say!("What do I see?", {} as never, "data:picture", () => {}, signal);
    expect(say.mock.calls[0].slice(3)).toEqual([signal, "data:picture"]);
  });
  it("shows what the guide shows: a place, and the great event of the city", async () => {
    const { client } = labyrinth(fakeLabyrinth());
    const got: unknown[] = [];
    await client.say!("Show me the Kindling.", {} as never, "", (p) => got.push(p));
    await client.say!("Take me to the kitchen", {} as never, "", (p) => got.push(p));
    expect(got.filter((p) => (p as { t: string }).t === "show")).toEqual([
      { t: "show", where: "show" },
      { t: "show", where: "kitchen" },
    ]);
  });
  it("has the rides and the event of the old page, and what was made different, the newest first", async () => {
    const c = fakeLabyrinth();
    const city = labyrinth(c);
    expect(city.rides!(real)).toEqual(RIDES);
    expect(city.show!(real)!.name).toBe("The Kindling");
    await c.change({ do: "close", what: "song" });
    const r = await c.change({ do: "close", what: "looms" });
    expect(city.made!(r.state)).toEqual([{ text: "close looms" }, { text: "close song" }]);
  });
  it("names the floors of an open building, and how many are in on each once that is known", async () => {
    const { city, scene, heard, tells } = await start();
    const last = () => heard.floors[heard.floors.length - 1];
    scene.open("home-1", "all");
    const people: LabyInside["people"] = [
      { name: "Orrin", age: "grown", does: "singing", floor: 0, out: false },
      { name: "Wenna", age: "child", does: "playing", floor: 2, out: false },
      { name: "Wick", age: "elder", does: "at the baths", floor: 2, out: true },
    ];
    const on = (...floors: number[]) => floors.map((f, i) => body(`somebody ${i}`, f, "sit"));
    city.fill!(scene, { id: "home-2", name: "", what: "", people });
    city.fill!(scene, { id: "home-1", name: "", what: "", people });
    const names = ["Ground floor", "2nd floor", "3rd floor"];
    expect(heard.floors).toHaveLength(2);
    expect(heard.floors[0]).toEqual(names.map((name) => expect.objectContaining({ name, people: 0 })));
    expect(heard.floors[1]).toEqual(names.map((name, i) => expect.objectContaining({ name, people: [1, 0, 1][i] })));
    // where the city doesn't know who is in it, they are as many as are drawn there
    const told = heard.floors.length;
    tells.onThere("spill", on(0, 0, 0, 0, 2, 2), false);
    expect(heard.floors).toHaveLength(told);
    scene.open("spill", "all");
    expect(last()).toEqual(names.map((name, i) => expect.objectContaining({ name, people: [4, 0, 2][i] })));
    tells.onThere("spill", on(0, 1), false);
    expect(last()).toEqual(names.map((name, i) => expect.objectContaining({ name, people: [1, 1, 0][i] })));
    scene.open("home-1", "all");
    expect(last()).toEqual(names.map((name, i) => expect.objectContaining({ name, people: [1, 0, 1][i] })));
    // the drawing is told of them, by names of their own that stay theirs
    expect(drawing.did.filter((x) => x.startsWith("booked"))).toEqual(
      ["home-2", "home-1"].map((id) => `booked "${id}" ${JSON.stringify(people.map((p, i) => ({ ...p, id: `${id}/b${i}` })))}`),
    );
    // also at home it is those one sees, once they are drawn, with who came by for the evening
    const seen = [body("home-1/b0", 0, "sing"), body("home-1/g0", 1, "talk", { name: "Pip", craft: "guest", shift: "day" }), body("home-1/b1", 2, "rock", { age: "child" })];
    tells.onThere("home-1", seen, true);
    expect(last()).toEqual(names.map((name) => expect.objectContaining({ name, people: 1 })));
    // the pointer and the guide say the same
    expect(seen.map((p) => tells.who(p))).toEqual(["Orrin, lives here. Singing.", "Pip, a guest. Talking.", "Wenna, child of the house. Rocking a child."]);
    expect(seen.map((p) => tells.called(p))).toEqual(["Orrin", "Pip", "Wenna"]);
    expect((scene.seen!() as LabySeen).floors.map((f) => f.people)).toEqual([
      [{ name: "Orrin", does: "singing", out: false }],
      [{ name: "Pip", does: "talking", out: false }],
      [
        { name: "Wenna", does: "rocking a child", out: false },
        { name: "Wick", does: "at the baths", out: true },
      ],
    ]);
    // the panel has them from the same place, and only while they are those of the books
    const at = async (id: string) => (await city.client.inside(id)).drawn!();
    expect(await at("home-1")).toBe(seen);
    expect(await at("home-2")).toBeNull();
    tells.onThere("home-1", seen, false);
    expect(await at("home-1")).toBeNull();
  });
  it("says who somebody in an open house is by the name the panel has for them", () => {
    const list = listed([body("a", 0, "stir"), body("b", 0, "stir", { asleep: true })], [
      { id: "a", name: "Bram", age: "grown", does: "cooking", floor: 0, out: false },
      { id: "b", name: "Old Fenn", age: "kin", does: "asleep behind drawn petals", floor: 0, out: false },
      { id: "c", name: "Orrin", age: "grown", does: "", floor: 0, out: true },
    ]);
    expect(whoIsIt(list, body("a", 0, "stir"))).toBe("Bram, lives here. Cooking.");
    expect(whoIsIt(list, body("b", 0, "lie"))).toBe("Old Fenn, kin of the house. Asleep behind drawn petals.");
    // in a place nobody is known by name
    expect(whoIsIt(null, body("v3", 0, "stir", { craft: "cook" }))).toBe("A cook. At a pot.");
    expect(whoIsIt(list, body("v4", 0, "lie", { craft: "elder", asleep: true }))).toBe("An elder. Asleep.");
  });
  it("lights the city as was chosen, by its own hour when nothing is, and the night gondola by night", async () => {
    const { scene, picture } = await start();
    scene.hour(6);
    scene.hour(null);
    expect(hours()[0]).toBe(6);
    expect(hours()[1]).toBeCloseTo(424 % 24, 1);
    // the light moves nobody: who is where goes on by the city's own hour
    for (const h of lived()) expect(h).toBeCloseTo(424 % 24, 1);
    drawing.did.length = 0;
    expect(scene.ride!("gondola")).toBe(true);
    picture();
    expect([hours(), lived()]).toEqual([[22], [22]]); // on it the ways of the night are open
    // another light on it is only that: they stay open, and nobody jumps to the day
    scene.hour(12);
    picture();
    expect([hours().slice(1), lived().slice(1)]).toEqual([[12], [22]]);
    scene.hour(null);
    drawing.did.length = 0;
    scene.ride!("gondola");
    picture();
    scene.ride!(null);
    picture();
    expect(hours()[1]).toBeCloseTo(424 % 24, 1);
    expect(scene.ride!("nowhere")).toBe(false);
  });
  it("plays the Kindling: the whole city, the light through that evening, and it ends when another light is chosen", async () => {
    const { city, scene, picture } = await start();
    // on from now: the city was told its hour by the real clock, which may stand at minutes in a long run
    let t = performance.now();
    vi.spyOn(performance, "now").mockImplementation(() => t);
    const told: number[] = [];
    const whole = vi.fn();
    void city.show!(real)!.run({ ...use, client: city.client, whole, light: (h) => (told.push(h!), scene.hour(h)) });
    expect(whole).toHaveBeenCalledTimes(1);
    const second = () => {
      for (let i = 0; i < 10; i++) {
        t += 100;
        picture();
      }
    };
    for (let i = 0; i < 20; i++) second();
    const { from, long } = real.kindling;
    expect(hours()[0]).toBeCloseTo(from - 0.3, 1);
    expect(hours()[hours().length - 1]).toBeCloseTo(from - 0.3 + 1, 1);
    expect(told).toEqual([18, 18.25, 18.5, 18.75, 19]);
    expect(lived()).toEqual(hours());
    for (let i = 0; i < 60; i++) second();
    // it stays as light as it ended, and everybody is back where the city has them
    expect(hours()[hours().length - 1]).toBeCloseTo(from + long, 5);
    expect(lived()[lived().length - 1]).toBeCloseTo(424 % 24, 0);
    void city.show!(real)!.run({ ...use, client: city.client, whole, light: (h) => scene.hour(h) });
    second();
    scene.hour(12);
    second();
    expect(hours()[hours().length - 1]).toBe(12);
  });
  it("shows what the city says of itself: what is closed, the weather and its hour", async () => {
    const { city, scene } = await start();
    city.update(scene, fake);
    expect(drawing.did).toEqual(expect.arrayContaining(['closed ["song"]', 'weather "rain"']));
  });
  it("says so when the browser can't draw", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    await expect(start()).rejects.toBeInstanceOf(NoThreeD);
  });
  it("puts away a drawing that couldn't be finished", async () => {
    drawing.ready = Promise.reject(new Error("a tree is missing"));
    try {
      await expect(start()).rejects.toThrow("a tree is missing");
      expect(drawing.did).toContain("dispose");
    } finally {
      drawing.ready = Promise.resolve();
    }
  });
  it("asks the drawing for its desk, and tells how a ride ended and that the picture is lost", async () => {
    const { tells, heard, scene } = await start();
    tells.onRideOver("laugh");
    (drawing.opts as SceneOpts).onFail!("lost");
    expect([heard.over, heard.failed]).toEqual([["laugh"], "lost"]);
    expect(heard.pictures).toBeGreaterThan(0);
    scene.destroy();
    expect(drawing.did).toContain("dispose");
    expect(BUILDING.thirst).toBeUndefined(); // a place, not a building
  });
});
