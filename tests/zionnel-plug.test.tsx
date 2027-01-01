// @vitest-environment jsdom
/** Zionnel under the one interface of all cities: what its pages say, where every name leads, and what is asked of its
 * server and its drawing. */
import { act, cleanup, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeZion } from "../dev/zionnel-fake";
import { Blocks } from "../src/city/pages";
import type { Block, PersonPage, PlacePage, Ref, Row, SceneOptions, Use } from "../src/city/types";
import { content, ID, type ZionHouse } from "../src/zion/content";
import { zionnel } from "../src/zion/plug";
import { floorName, HOME, HOMES, houseOf, KINDS } from "../src/zion/register";
import type { ZionClient, ZionState } from "../src/zion/page/types";
import lived from "./fixtures/zionnel-state.json";

/** A drawing that only writes down what is asked of it. */
const drawing = vi.hoisted(() => ({ did: [] as string[], burns: true }));
vi.mock("../src/zion/desk", () => ({
  mountZion: async (_: unknown, __: unknown, ___: unknown, nameOf: (id: string) => string) =>
    new Proxy({ destroy: () => void drawing.did.push("destroy") } as Record<string, unknown>, {
      get: (t, name: string) =>
        name === "then" // (it isn't a promise)
          ? undefined
          : name === "nameOf"
            ? nameOf
            : (t[name] ??= (...a: unknown[]) => {
                drawing.did.push([name, ...a.map((x) => (x as { id?: string })?.id ?? "")].join(" ").trim());
                return name === "burn" ? Promise.resolve(drawing.burns) : name === "noise" ? { start() {}, stop() {} } : true;
              }),
    }),
}));

const real = lived.state as unknown as ZionState;
const insides = lived.inside as unknown as Record<string, ZionHouse>;
/** a day on which much is wrong */
const bad: ZionState = structuredClone(real);
Object.assign(bad.chain.legs["exchange-kitchens"], { cut: true, carries: 0 });
Object.assign(bad.chain.legs["pans-table"], { wear: 80, carries: 0.5 });
bad.chain.services.riggers.cut = true;
Object.assign(bad, { mood: "gale", moulting: true, feels: ["The cable to the Kitchens was cut, and eggs pile up at the Exchange."] });
bad.made = { log: ["The cable to the Kitchens was cut.", "It blows a gale."], light: 22 };
bad.measures.hungry = 31;
bad.record = [{ id: 900, hour: real.hour - 1, who: ["you", "orra"], place: "ledges", action: "climb", told: "{who} climbed to the nests." }];

const use: Use = { busy: false, drawn: true, send: async () => true, go: () => {}, ride: () => {} };
const order = vi.fn(async () => ({ ok: true, text: "Done.", state: real }));
const c = content(order);
const blocksOf = (x: PlacePage | PersonPage | null): Block[] => (!x ? [] : "facts" in x ? (x.blocks ?? []) : (x.own ?? []));
const leads = (blocks: Block[], rows: Row[] = []): Ref[] => [
  ...rows.flatMap((r) => (r.go ? [r.go] : [])),
  ...blocks.flatMap((b) => [...(b.rows ?? []).flatMap((r) => (r.go ? [r.go] : [])), ...(b.events ?? []).flatMap((e) => (e.place ? [{ to: "place" as const, id: e.place.id }] : []))]),
];
const goes = (s: ZionState, r: Ref) =>
  r.to === "place" ? c.place(s, r.id, null) : r.to === "person" ? c.person(s, r.id) : r.to === "part" ? c.part!(s, r.id) : true;

beforeEach(() => {
  drawing.did.length = 0;
  drawing.burns = true;
  order.mockClear();
});
afterEach(cleanup);

describe("what Zionnel's pages say", () => {
  it.each([["an ordinary day", real], ["a bad day", bad]])("leads somewhere with every name, on %s", (_, s) => {
    const seen = new Set<string>();
    const open: Ref[] = [
      ...leads(c.places(s).blocks),
      ...leads(c.people(s)),
      ...leads(c.city(s, use)),
      ...leads([], c.find(s, "lanterns")),
      ...c.landmarks(s).map((id) => ({ to: "place" as const, id })),
      ...[...c.news(s).city, ...c.news(s).you].flatMap((e) => (e.place ? [{ to: "place" as const, id: e.place.id }] : [])),
    ];
    while (open.length) {
      const r = open.pop()!;
      const key = `${r.to} ${r.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const page = goes(s, r);
      expect(page, key).toBeTruthy();
      if (r.to === "place") {
        const p = page as PlacePage;
        expect(p.name, key).not.toBe(r.id);
        expect(HOME[houseOf(r.id)], key).toBeDefined();
        open.push(...leads(blocksOf(p), [...(p.people ?? []), ...(p.near ?? [])]), ...(p.part ? [{ to: "part" as const, id: p.part.id }] : []));
      } else if (r.to === "person") open.push(...leads(blocksOf(page as PersonPage), (page as PersonPage).places));
      else if (r.to === "part") open.push(...leads([], (page as { rows: Row[] }).rows));
    }
    // all 853 buildings can be reached from the lists
    expect([...seen].filter((k) => k.startsWith("place ")).length).toBeGreaterThanOrEqual(HOMES.length);
  });

  it("gives every row of a list a key of its own", () => {
    const lists = [
      ...c.places(real).blocks.map((b) => b.rows),
      ...c.city(bad, use).map((b) => b.rows),
      c.find(real, "tent"),
      ...Object.values(insides).flatMap((x) => {
        const p = c.place(real, x.id, x);
        return p ? [p.people, p.near, ...(p.own ?? []).map((b) => b.rows)] : [];
      }),
    ];
    for (const rows of lists) expect(new Set(rows?.map((r) => r.key)).size).toBe(rows?.length ?? 0);
  });

  it("tells at a glance how the city stands", () => {
    expect(c.glance(real)).toEqual({
      hour: 1563, running: true, weather: "Still", weatherNote: "Burning in 16 hours", alarm: false, people: "2,694 people, 448 nesting birds", light: null,
    });
    expect(c.glance(bad)).toMatchObject({ weather: "The Gale", weatherNote: "Moulting week. Burning in 16 hours", alarm: true, light: 22 });
  });

  it("finds places, houses, trades and rocks", () => {
    const names = (words: string) => c.find(real, words).map((r) => r.name);
    expect(names("skull")[0]).toBe("The Skull");
    expect(names("tightrope")).toEqual(["The Tightrope Library"]);
    expect(names("old vermeil")[0]).toBe("Old Vermeil");
    expect(c.find(real, "lanterns").every((r) => String(r.line).includes("lanterns"))).toBe(true);
    expect(c.find(real, "lanterns").length).toBeGreaterThan(0);
    expect(names("bath")[0]).toBe("The Yolk");
    expect(names("rock 166").length).toBeGreaterThan(3);
    expect(names("no such thing")).toEqual([]);
    // each once, though it is a place and a building
    expect(names("kitchens").filter((n) => n === "The Thousand-Crack Kitchens")).toHaveLength(1);
  });

  it("shows a stop with its cables, floors and people", () => {
    const p = c.place(bad, "kitchens", insides.kitchens)!;
    expect(p.kind).toBe("egg's way");
    expect(p.where).toBe("On rock 141. 3 floors.");
    expect(p.carry).toBe("You carry: 12 shell coins.");
    expect(p.acts!.map((a) => a.id)).toEqual(["crack"]);
    const way = p.own!.find((b) => b.key === "way")!.rows!;
    expect(way.map((r) => [r.side, r.name, r.line])).toEqual([
      ["Gets from", "The Shell Exchange", "The cable is cut."],
      ["Sends to", "The Slow Pans", "The cable is 6% worn."],
    ]);
    const floors = p.own!.find((b) => b.key === "floors")!.rows!;
    expect(floors.map((r) => r.name)).toEqual(["3rd floor", "2nd floor", "Ground floor"]);
    expect(floors[2].line).toContain("The cracking hall. Long benches");
    expect(p.people!.find((r) => r.name === "Smudge")?.go).toEqual({ to: "person", id: "smudge" });
    expect(p.people!.some((r) => r.side === "Ground floor")).toBe(true);
  });

  it("counts the Skull's five floors from its way in, and says which home stands open for The Hesitation", () => {
    const skull = c.place(real, "skull", { ...insides.skull, house: insides["place:skull"] })!;
    expect(skull.own!.find((b) => b.key === "floors")!.rows!.map((r) => r.name)).toEqual(["5th floor", "4th floor", "3rd floor", "2nd floor", "Ground floor"]);
    expect(skull.people!.length).toBeGreaterThan(8);
    const rock = c.place(real, "hesitation", insides.hesitation)!;
    expect(rock.own![0].rows![0].go).toEqual({ to: "place", id: houseOf("hesitation") });
    expect(rock.where).toContain("The Hesitation");
  });

  it("puts a person's name into what was done, and leads to where", () => {
    const { you } = c.news(bad);
    expect(you[0]).toMatchObject({ text: "You and Orra Vantillow climbed to the nests.", place: { id: "ledges", name: "The Wild Ledges" } });
    expect(c.person(bad, "orra")!.past).toHaveLength(1);
    expect(c.place(bad, "ledges", null)!.past!.some((e) => e.id === 900)).toBe(true);
    expect(c.person(real, "orra")!.blocks!.map((b) => [b.title, b.rows!.map((r) => r.name)])).toEqual([
      ["Friends", ["Pell Dunnock", "Quill Amberly"]],
      ["Has a quarrel with", ["Ashwing"]],
    ]);
    expect(c.person(real, "nobody")).toBeNull();
    expect(c.place(real, "nowhere", null)).toBeNull();
  });

  it("cuts and mends cables, stops services and undoes", async () => {
    const send = vi.fn(async (work: () => Promise<unknown>) => !!(await work()));
    render(createElement(Blocks, { blocks: c.city(bad, { ...use, send } as Use), use }));
    const press = async (name: string) => act(async () => screen.getByRole("button", { name }).click());
    await press("Mend: The Shell Exchange to The Thousand-Crack Kitchens");
    await press("Cut: The Wild Ledges to The Listening House");
    await press("Back to work: The riggers");
    await press("Stop: The Tuners");
    await press("Undo the last change");
    expect(order.mock.calls.map((x) => (x as unknown[])[0])).toEqual([
      { do: "mend", where: "exchange-kitchens" },
      { do: "cut", where: "ledges-listening" },
      { do: "mend", where: "riggers" },
      { do: "cut", where: "tuners" },
      { do: "undo" },
    ]);
    expect(screen.getByText("31 homes went short today.", { exact: false })).toBeTruthy();
    expect(screen.getByText("Slower, the cable is 80% worn.")).toBeTruthy();
  });

  it("says nothing with a sign or word that visitors don't know", () => {
    const said: string[] = [];
    const text = (x: unknown): void => {
      if (typeof x === "string") said.push(x);
      else if (Array.isArray(x)) x.forEach(text);
      else if (x && typeof x === "object" && !("$$typeof" in x)) Object.entries(x).forEach(([k, v]) => !["key", "id", "to", "go"].includes(k) && text(v));
    };
    for (const s of [real, bad]) {
      text([c.places(s), c.people(s), c.city(s, use), c.news(s), KINDS.map((k) => c.part!(s, k.id))]);
      for (const x of Object.values(insides)) text(c.place(s, x.id, x));
      for (const p of s.people) text(c.person(s, p.id));
    }
    for (const t of said) expect(t).not.toMatch(/—|–|\{|undefined|NaN|_|\bnull\b/);
  });
  it("names the floors", () => {
    expect([0, 1, 2].map((i) => floorName(i, 1))).toEqual(["Cellar", "Ground floor", "2nd floor"]);
    expect([0, 1].map((i) => floorName(i, 2))).toEqual(["2 below", "1 below"]);
    expect([1, 2, 3, 10, 12].map((i) => floorName(i, 0))).toEqual(["2nd floor", "3rd floor", "4th floor", "11th floor", "13th floor"]);
  });
});

describe("what is asked of the server and the drawing", () => {
  const options = {} as SceneOptions;
  const show = async (zion: ReturnType<typeof fakeZion>, s: ZionState) => {
    const plug = zionnel(zion);
    const scene = await plug.mount(document.createElement("canvas"), s, options);
    const did: string[] = [];
    await plug.show!(s)!.run({
      ...use,
      client: plug.client as never,
      light: (h) => void did.push(`light ${h}`),
      whole: () => void did.push("whole"),
      go: (r) => void did.push(`${r.to} ${r.id}`),
      send: async (work) => (await work()).ok,
    });
    return { plug, scene, did };
  };

  it("maps every control to the server's own calls", async () => {
    const zion = fakeZion();
    const { client } = zionnel(zion);
    await client.act("vermeil", "drum_talk", "Hello");
    await client.wait(6);
    expect((await client.run!(false)).state.running).toBe(false);
    await client.undo!();
    expect((await client.reset!()).text).toBe("Back.");
    await client.look!({ what: "city", id: "", floor: "all" });
    await client.say!("Cut it.", { what: "city", id: "", floor: "all" }, "", () => {});
    expect(zion.calls.map((x) => x[0])).toEqual(["act", "wait", "change", "look", "say"]);
    expect(zion.calls).toContainEqual(["act", "vermeil", "drum_talk", "Hello"]);
    expect(zion.calls).toContainEqual(["change", { do: "undo" }]);
    expect(zion.calls).toContainEqual(["wait", 6]);
  });

  it("asks for the building too, where the place has other floors than it", async () => {
    const inside = vi.fn(async (id: string) => insides[id]);
    const { client } = zionnel({ ...fakeZion(), inside } as ZionClient);
    expect((await client.inside("skull")).house?.floors).toHaveLength(5);
    expect((await client.inside("kitchens")).house).toBeUndefined();
    expect((await client.inside("place:library")).house).toBeUndefined();
    expect(inside.mock.calls.map((x) => x[0])).toEqual(["skull", "place:skull", "kitchens", "place:library"]);
    inside.mockImplementation(async (id) => {
      if (id === "place:skull") throw new Error("gone");
      return insides[id];
    });
    expect((await client.inside("skull")).house).toBeUndefined();
  });

  it("shows the Burning: jumps, burns, lets the hour pass and tells of it", async () => {
    const zion = fakeZion({ hour: 36 });
    const { did } = await show(zion, await zion.state());
    expect(zion.calls.map((x) => x[0]).filter((x) => x !== "state")).toEqual(["jump", "wait"]);
    expect(did).toEqual(["light null", "whole", "tab news"]);
    expect(drawing.did).toEqual(["burn", "rest"]);
  });
  it("doesn't skip time when the Burning is within the hour, nor lets it pass when one went elsewhere", async () => {
    drawing.burns = false;
    const zion = fakeZion();
    const s = await zion.state();
    const { did } = await show(zion, { ...s, burning: s.hour + 1 });
    expect(zion.calls.map((x) => x[0]).filter((x) => x !== "state")).toEqual([]);
    expect(did).toEqual(["light null", "whole"]);
    expect(drawing.did).toEqual(["burn", "rest"]);
  });

  it("has its rides, the hours of its light, what was changed, and its name", async () => {
    const plug = zionnel(fakeZion());
    expect(plug.rides!(real).map((r) => r.id)).toEqual(["phoenix", "clinger", "swings", "skiff", "drop", "socketing", "egg"]);
    expect(plug.made!(bad).map((x) => x.text)).toEqual(["It blows a gale.", "The cable to the Kitchens was cut."]);
    expect(plug.show!(real)!.what).toContain("In 16 hours.");
    expect([plug.id, plug.look]).toEqual([ID, "city-zionnel"]);
    const scene = await plug.mount(document.createElement("canvas"), real, options);
    plug.update(scene, bad);
    plug.fill!(scene, insides.skull);
    plug.sound!(scene).start();
    expect(drawing.did).toEqual(["update", "fill skull", "noise"]);
    scene.destroy();
    expect(drawing.did).toContain("destroy");
  });
});
