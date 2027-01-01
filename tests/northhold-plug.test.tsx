// @vitest-environment jsdom
/** Northhold under the one interface of all cities: what its pages say, where every name leads, and what is asked of its
 * server and its drawing. */
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeHold } from "../dev/northhold-fake";
import { Blocks } from "../src/city/pages";
import { NoThreeD, type Block, type PersonPage, type PlacePage, type Ref, type Row, type SceneOptions, type Use } from "../src/city/types";
import { ID, LINKS, wareOf, type Inside } from "../src/hold/content";
import type { Drawn } from "../src/hold/page/listed";
import type { HoldClient, HoldState } from "../src/hold/page/types";
import { northhold } from "../src/hold/plug";
import { BUILDINGS, TIER_NAMES } from "../src/hold/register";
import { nameOf } from "../src/hold/rooms/names";
import lived from "./fixtures/northhold-state.json";

/** A drawing that only writes down what is asked of it. */
const drawing = vi.hoisted(() => ({ did: [] as unknown[][], can: true, folk: null as unknown, heard: null as null | ((is: boolean) => void) }));
vi.mock("../src/hold/page/desk", async () => {
  const { NoThreeD } = await import("../src/city/types");
  return {
    async mountDesk() {
      if (!drawing.can) throw new NoThreeD("no");
      const wrote = (name: string) => (...a: unknown[]) => void drawing.did.push([name, ...a]);
      return {
        set: wrote("set"),
        fill: wrote("fill"),
        destroy: wrote("destroy"),
        folk: async (id: string) => (drawing.did.push(["folk", id]), drawing.folk),
        onHear: (f: (is: boolean) => void) => void (drawing.heard = f),
      };
    },
  };
});

const real = lived as unknown as HoldState;
const { content } = northhold(fakeHold());
const none = async () => true;
const use: Use = { busy: false, drawn: true, send: none, go: () => {}, ride: () => {} };
const ALL = BUILDINGS.map((b) => b.id);

const refs = (rows?: Row[]): Ref[] => (rows ?? []).flatMap((r) => r.go ?? []);
const ofBlocks = (blocks?: Block[]): Ref[] =>
  (blocks ?? []).flatMap((b) => [
    ...refs(b.rows),
    ...(b.events ?? []).flatMap((e) => (e.place ? [{ to: "place", id: e.place.id } as const] : [])),
    ...(b.talks ?? []).map((t) => ({ to: "place", id: t.place.id }) as const),
  ]);
const ofPlace = (p: PlacePage): Ref[] => [
  ...refs(p.people),
  ...refs(p.near),
  ...ofBlocks(p.own),
  ...(p.past ?? []).map((e) => ({ to: "place", id: e.place!.id }) as const),
  ...(p.part ? [{ to: "part", id: p.part.id } as const] : []),
];
const ofPerson = (p: PersonPage): Ref[] => [...refs(p.places), ...ofBlocks(p.blocks), ...(p.past ?? []).map((e) => ({ to: "place", id: e.place!.id }) as const)];
const leads = (s: HoldState, r: Ref) =>
  r.to === "place" ? !!content.place(s, r.id, null) : r.to === "person" ? !!content.person(s, r.id) : r.to === "part" ? !!content.part!(s, r.id) : true;
const lost = (s: HoldState, all: Ref[]) => all.filter((r) => !leads(s, r));

afterEach(cleanup);
beforeEach(() => {
  drawing.did.length = 0;
  Object.assign(drawing, { can: true, folk: null, heard: null });
});

describe("where every name leads", () => {
  it.each(["a real city", "a made-up one"])("somewhere that exists, on all pages of %s", async (which) => {
    const s = which === "a real city" ? real : await fakeHold().state();
    expect(lost(s, ofBlocks(content.places(s).blocks))).toEqual([]);
    expect(lost(s, ofBlocks(content.people(s)))).toEqual([]);
    expect(lost(s, ofBlocks(content.city(s, use)))).toEqual([]);
    const { city, you } = content.news(s);
    expect(lost(s, ofBlocks([{ key: "", title: "", events: [...city, ...you] }]))).toEqual([]);
    for (const p of s.people) expect(lost(s, ofPerson(content.person(s, p.id)!)), p.name).toEqual([]);
    for (const p of s.places) expect(lost(s, ofPlace(content.place(s, p.id, null)!)), p.name).toEqual([]);
    for (const id of content.landmarks(s)) expect(content.place(s, id, null), id).not.toBeNull();
  });

  it("every building of the city has a page, and is in the lists of its level and of what it is", () => {
    const parts = content.places(real).blocks.flatMap((b) => b.rows ?? []).flatMap((r) => (r.go?.to === "part" ? [r.go.id] : []));
    const [levels, kinds] = [parts.filter((x) => x.startsWith("level")), parts.filter((x) => x.startsWith("kind"))];
    const listed = (ids: string[]) => ids.flatMap((id) => content.part!(real, id)!.rows.map((r) => (r.go as { id: string }).id));
    expect(listed(levels).sort()).toEqual([...ALL].sort());
    expect(listed(kinds).sort()).toEqual(BUILDINGS.filter((b) => b.kind !== "place").map((b) => b.id).sort());
    for (const id of ALL) {
      const p = content.place(real, id, null)!;
      expect(p.name).toBe(nameOf(id)!.name);
      expect(p.about).toBe(nameOf(id)!.line);
      expect(p.near).toHaveLength(5);
      expect(p.where).toContain(TIER_NAMES[BUILDINGS.find((b) => b.id === id)!.tier]);
    }
    // the levels are listed as they stand, the highest first
    expect(levels.map((id) => content.part!(real, id)!.name)).toEqual(["Northhead", "Northbod", "Northleg", "Northfoot"]);
  });
  it("what isn't there has no page", () => {
    expect(content.place(real, "nowhere", null)).toBeNull();
    expect(content.person(real, "you")).toBeNull();
    expect(content.part!(real, "nowhere")).toBeNull();
  });
});

describe("what the pages say", () => {
  it("a glance: the weather outside, the warmth inside, how many people", () => {
    expect(content.glance(real)).toMatchObject({ hour: real.hour, weather: "Clear", weatherNote: "Mild inside the walls", alarm: false, people: "3,132 people", light: null });
    expect(content.glance({ ...real, weather: "blizzard", warmth: 45 })).toMatchObject({ weather: "Blizzard", weatherNote: "Cool inside the walls", alarm: false });
    expect(content.glance({ ...real, warmth: 20 })).toMatchObject({ weatherNote: "Cold inside the walls", alarm: true });
  });
  it("a place: what one can do there, what one has, and the other name the news has for it", () => {
    const market = content.place(real, "market", null)!;
    expect(market.acts!.map((a) => a.id)).toEqual(["buy_bread", "buy_ware", "fetch_water"]);
    expect(market.acts![0].items).toBeUndefined();
    expect(market.carry).toBe("You have 20 coins and carry a loaf and 2 pots.");
    expect(content.place(real, "goods", null)!.where).toMatch(/^Northfoot, the lowest level\..* The city's news calls it the Goods Station\.$/);
    expect(content.place(real, "yard", null)!.where).not.toContain("news");
    expect(content.place(real, "castle", null)!.acts![0]).toMatchObject({ id: "petition", words: true });
    // what is sold is chosen by its name; the server has shorter ones
    const items = content.place(real, "exchange", null)!.acts![0].items!;
    expect(items).toEqual(["cut stone", "rough stone", "pot", "orange"]);
    expect(items.map(wareOf)).toEqual(["cut", "gem", "pot", "orange"]);
  });
  it("a mine has a page too, though the picture only shows its mouth", () => {
    expect(content.place(real, "deeplode", null)).toMatchObject({ name: "Deeplode", kind: "Mine", where: "Northfoot, the lowest level.", now: "Picks ring inside; the ore baskets fill." });
  });
  it("a house and a trade: what the city's books say of them", () => {
    const facts = (id: string) => Object.fromEntries(content.place(real, id, null)!.own![0].facts!);
    const of = (is: string, job = "") => Object.keys(real.buildings).find((k) => real.buildings[k].is === is && real.buildings[k].job === job && real.buildings[k].people)!;
    const trade = of("open");
    expect(content.place(real, trade, null)!.now).toBe("Open now.");
    expect(facts(trade)).toMatchObject({ Household: expect.stringMatching(/^\d+ people$/), Coins: String(real.buildings[trade].coin), Wear: `${real.buildings[trade].worn}%` });
    const works = (job: string) => content.place(real, of("home", job), null)!.own![0].rows![0];
    expect(works("Deeplode")).toMatchObject({ name: "Deeplode", go: { to: "place", id: "deeplode" } });
    expect(works("the watch at the gates")).toMatchObject({ name: "The Grey Barracks", go: { id: "barracks" } });
    expect(works("the Goods Station")).toMatchObject({ name: "Bale Stop", go: { id: "goods" } });
    expect(works("the wall crystals")).toMatchObject({ name: "The wall crystals", go: undefined });
    const shut = of("shut");
    expect(content.place(real, shut, null)!.now).toBe("Shut. It waits for somebody to run it.");
    expect(content.find(real, nameOf(shut)!.name)[0].side).toMatch(/, shut$/);
  });
  it("who is in it: just those the picture shows, on their floors, and then those who are out", () => {
    const drawn: Drawn[] = [
      { id: "a", folk: "human", does: "stirs the pot", floor: 0, staff: true },
      { id: "b", folk: "elf", does: "looks at the goods", floor: 1, staff: false },
    ];
    const inside: Inside = {
      ...{ id: "ribhall", name: "", kind: "", role: "", what: "", owner: "", tier: "", now: "Full tonight." },
      people: [
        { id: "ribhall.0", name: "Bera Kettle", folk: "human", tie: "owns", what: "works", here: true },
        { id: "hesk", name: "Hesk Tallow", folk: "human", tie: "works", what: "is out: feeds the thrums", here: false, citizen: true },
      ],
      drawn: { people: drawn, floors: ["Ground floor", "2nd floor"] },
    };
    const page = content.place(real, "ribhall", inside)!;
    expect(page.now).toBe("Full tonight.");
    expect(page.where).toContain("2 floors.");
    expect(page.people!.map(({ name, line, side, go }) => ({ name, line, side, go }))).toEqual([
      { name: "Bera Kettle", line: "Human. Stirs the pot.", side: "Ground floor", go: undefined },
      { name: expect.stringMatching(/^\w+ \w+$/), line: "Snow elf, a customer. Looks at the goods.", side: "2nd floor", go: undefined },
      { name: "Hesk Tallow", line: "Human. Is out: feeds the thrums.", side: "Out", go: { to: "person", id: "hesk" } },
    ]);
    // of another place nothing is told, and without a picture the city's books are
    expect(content.place(real, "market", inside)!.people).toBeUndefined();
    expect(content.place(real, "ribhall", { ...inside, drawn: null })!.people!.map((r) => r.side)).toEqual([undefined, "Out"]);
  });
  it("a citizen: folk, work, history, today, and the talks", () => {
    const p = content.person(real, "eira")!;
    expect(p).toMatchObject({ name: "Eira Starfrost", kind: "Snow elf, keeper of Frostspire", now: "At home now." });
    expect(Object.fromEntries(p.facts)).toMatchObject({ Folk: "Snow elf", "Lives in": "Northhead", Works: "Frostspire, 07:00 to 19:00" });
    expect(content.person(real, "fizz")!.places!.map((r) => r.side)).toEqual(["Is here now", "Works here, 10:00 to 23:00"]);
    const spoke = real.talks[0];
    const said = content.person(real, spoke.a)!.blocks![0];
    expect(said.talks![0].lines[0].text).toBe(spoke.lines[0].text);
    // All from the city's book: that is said once. With one line of a model's among them, at each line that is.
    expect([said.talks![0].lines[0].note, said.note]).toEqual([undefined, expect.stringContaining("the city's own book of talk")]);
    const mixed = { ...real, talks: [{ ...spoke, lines: spoke.lines.map((l, i) => ({ ...l, stock: i })) }] } as typeof real;
    const both = content.person(mixed, spoke.a)!.blocks![0];
    expect([both.talks![0].lines.map((l) => l.note).slice(0, 2), both.note]).toEqual([[undefined, "a set answer"], undefined]);
  });
  it("the news: the city's own and yours, the newest first, with what changed", () => {
    const { city, you } = content.news(real);
    expect(city.length).toBe(real.news.length);
    expect(city.map((e) => e.hour)).toEqual([...city.map((e) => e.hour)].sort((a, b) => b - a));
    expect(you.map((e) => [e.place!.name, e.changes])).toEqual([
      ["The Silver Exchange", ["Coins: 12 to 20", "Cut stones: 1 to 0"]],
      ["Meltwater Market", ["Coins: 0 to 12"]],
    ]);
  });
  it("the city: all numbers of its page from before, the boats, the sky to come and Kingsnight", () => {
    const blocks = content.city(real, use);
    const of = (key: string) => blocks.find((b) => b.key === key)!;
    const n = real.doing.now;
    const stats = Object.fromEntries(of("now").stats!.map(([v, k]) => [k, v]));
    expect(stats).toMatchObject({ People: "3,132", "Warmth inside the walls": "100%", "Hot springs": "100%", "Watch at the gates": "85/54", "Hungry households": "0", "Trades that are open": String(n.open) });
    expect([stats["Coins of the crown"], stats["Coins of the Exchange"], stats["Coins in the Deep Purse"]]).toEqual([n.crown, n.exchange, n.purse].map((x) => x.toLocaleString("en-US")));
    expect(of("moods").facts).toEqual([["Labourers", "97%"], ["Artisans", "88%"], ["Nobles", "92%"]]);
    expect(of("sky").facts).toHaveLength(real.coming.length);
    expect(of("kingsnight").text).toContain("It begins on day 70, 18:00.");
    expect(content.city({ ...real, kingsnight: { on: true, next: 0 } }, use).find((b) => b.key === "kingsnight")!.text).toMatch(/^It is on now/);
    expect(of("ways").rows!.map((r) => r.side)).toEqual(["Landed at 10:00, gone again", "Won't fly", "Runs"]);
    expect(of("days").lines!.days).toEqual(real.doing.days.map((d) => d.day));
    expect(of("days").lines!.lines.every((l) => l.values.every(Number.isFinite))).toBe(true);
    expect(real.links.map((l) => l.id).filter((id) => !LINKS[id])).toEqual([]);
  });
  it("nothing a visitor reads has a long dash, or an id for a name", () => {
    const told: string[] = [];
    const walk = (x: unknown, key = ""): void => {
      if (typeof x === "string" && !["id", "key", "to"].includes(key)) told.push(x);
      else if (Array.isArray(x)) x.forEach((y) => walk(y));
      else if (x && typeof x === "object" && !("$$typeof" in x)) for (const [k, v] of Object.entries(x)) walk(v, k);
    };
    walk([content.places(real), content.people(real), content.city(real, use), content.news(real), real.places.map((p) => content.place(real, p.id, null)), ALL.slice(0, 60).map((id) => content.place(real, id, null))]);
    expect(told.length).toBeGreaterThan(1000);
    expect(told.filter((t) => /[—–]|\bundefined\b|\bNaN\b|\b(foot|leg|bod|head)-m?\d/.test(t))).toEqual([]);
  });
});

describe("a search", () => {
  const ids = (words: string) => content.find(real, words).map((r) => (r.go as { id: string }).id);
  it("finds places and buildings by name, trade and level, the best first", () => {
    expect(ids("market")[0]).toBe("market");
    expect(ids("the pit")[0]).toBe("arena");
    expect(ids("deeplode")[0]).toBe("deeplode");
    expect(ids("bakery").length).toBeGreaterThan(9);
    expect(ids("bakery").every((id) => /bak|oven/i.test(`${nameOf(id)?.kind} ${nameOf(id)?.name} ${nameOf(id)?.line}`))).toBe(true);
    expect(ids("tavern northbod").every((id) => BUILDINGS.find((b) => b.id === id)!.tier === 2)).toBe(true);
    expect(ids("zzzz")).toEqual([]);
  });
  it("a building is found by its own name, among the first ones (every fourth is tried)", () => {
    const missed = ALL.filter((_, i) => i % 4 === 0).filter((id) => !ids(nameOf(id)!.name).slice(0, 3).includes(id));
    expect(missed).toEqual([]);
  });
  it("also by the name the city's news has for it", () => {
    expect(ids("low station")[0]).toBe("lowstation");
    expect(ids("clockwork playhouse")[0]).toBe("playhouse");
  });
});

describe("what is asked of the server", () => {
  const with_ = () => {
    const c = fakeHold({ chat: true });
    return { c, plug: northhold(c), did: () => c.calls.filter((x) => !["state", "inside"].includes(x[0] as string)) };
  };
  it("acts, with what goes with them", async () => {
    const { plug, did } = with_();
    await plug.client.act("exchange", "sell", "cut stone");
    await plug.client.act("castle", "petition", "More bread.");
    expect((await plug.client.act("market", "buy_bread", "")).ride).toBeUndefined();
    expect((await plug.client.act("lowstation", "ride", "")).ride).toEqual({ id: "trolley" });
    expect(did()).toEqual([
      ["act", "exchange", "sell", "cut"],
      ["act", "castle", "petition", "More bread."],
      ["act", "market", "buy_bread", ""],
      ["act", "lowstation", "ride", ""],
    ]);
  });
  it("time, run, undo and the beginning again", async () => {
    const { plug, did } = with_();
    await plug.client.wait(6);
    await plug.client.run!(false);
    await plug.client.undo!();
    await plug.client.reset!();
    expect(did()).toEqual([["wait", 6], ["run", false], ["change", { do: "undo" }], ["reset"]]);
  });
  it("Kingsnight: time passes until it is there, and it is shown in its own light; when it is on, it is only shown", async () => {
    const { plug, did, c } = with_();
    const asked: unknown[] = [];
    const run = async (s: HoldState) =>
      plug.show!(s)!.run({ ...use, client: plug.client, send: async (work) => (await work()).ok, light: (h) => asked.push(["light", h]), whole: () => asked.push("whole") });
    await run(await c.state());
    expect([did(), asked]).toEqual([[["jump"]], [["light", null], "whole"]]);
    const on = await c.state();
    expect(on.kingsnight.on).toBe(true);
    await run(on);
    expect([did().length, asked.length]).toEqual([1, 4]);
    expect(plug.show!(on)!.what).toMatch(/^It is on now/);
  });
  it("a part of the chain is stopped, and let go on again", async () => {
    const { plug, did, c } = with_();
    const page = async () => {
      cleanup();
      const s = await c.state();
      const sends: Use = { ...use, send: async (work) => (await work()).ok };
      return render(<Blocks blocks={plug.content.city(s, sends).filter((b) => b.key === "chain")} use={sends} />);
    };
    let view = await page();
    expect(view.getAllByRole("button")).toHaveLength(14);
    view.getByRole("button", { name: "Stop: The mines" }).click();
    await vi.waitFor(() => expect(did()).toEqual([["change", { do: "shut", link: "mines" }]]));
    view = await page();
    expect(view.container.textContent).toContain("Stopped: mines is cut.");
    view.getByRole("button", { name: "Let go on: The mines" }).click();
    await vi.waitFor(() => expect(did()[1]).toEqual(["change", { do: "open", link: "mines" }]));
  });
  it("the guide is told what is on the screen, also when there is no drawing", async () => {
    const { plug, did, c } = with_();
    await plug.client.state();
    await plug.client.say!("What is it?", { what: "city", id: "", floor: "all" }, "", () => {});
    expect(did()[0].slice(0, 2)).toEqual(["say", "What is it?"]);
    expect(did()[0][2]).toEqual({ what: "city", id: "", floor: "all", floors: [], near: [], light: 34 % 24, level: null, from: null, changes: (await c.state()).changes });
  });
  it("rides: the trolley doesn't go while it stands still", async () => {
    const plug = northhold(fakeHold());
    expect(plug.rides!(real).map((r) => [r.id, r.shut])).toEqual([["trolley", undefined], ["boat", undefined], ["caravan", undefined], ["walk", undefined]]);
    expect(plug.rides!({ ...real, trolley: { runs: false, worn: 0 } })[0].shut).toBe("The trolley stands still.");
    expect(plug.made!(real)).toEqual([{ text: "Snow outside for 6 hours.", hour: 1600 }]);
  });
});

describe("the drawing", () => {
  const o = { onFail: vi.fn() } as unknown as SceneOptions;
  const canvas = document.createElement("canvas");
  it("is told how the city stands and who is in the open house, and says who can be seen there", async () => {
    const c = fakeHold();
    const plug = northhold(c as HoldClient);
    expect((await plug.client.inside("ribhall")).drawn).toBeNull();
    const scene = await plug.mount(canvas, real, o);
    expect(drawing.did[0]).toEqual(["set", real]);
    drawing.folk = { people: [], floors: ["Ground floor"] };
    const is = await plug.client.inside("ribhall");
    expect(is.drawn).toBe(drawing.folk);
    plug.fill!(scene, is);
    plug.update(scene, real);
    scene.destroy();
    expect(drawing.did.slice(1).map((x) => x[0])).toEqual(["folk", "fill", "set", "destroy"]);
    // and is asked nothing more when it is gone
    expect((await plug.client.inside("ribhall")).drawn).toBeNull();
  });
  it("a browser without 3D is no fault", async () => {
    drawing.can = false;
    await expect(northhold(fakeHold()).mount(canvas, real, o)).rejects.toThrow(NoThreeD);
    expect(o.onFail).not.toHaveBeenCalled();
  });
  it("is Northhold by name and look", () => {
    const plug = northhold(fakeHold());
    expect([plug.id, plug.look, content.name(real, ID)]).toEqual(["northhold", "city-northhold", "Northhold"]);
    expect(plug.levels!.map((l) => l.name)).toEqual([...TIER_NAMES].reverse());
  });
});
