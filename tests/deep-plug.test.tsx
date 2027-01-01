// @vitest-environment jsdom
/** Lavahold under the one interface of all cities: what its pages say, where every name leads, and what is asked of its server and
 * its drawing. */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDeep } from "../dev/deep-fake";
import {
  NoThreeD,
  type Block,
  type PersonPage,
  type PlacePage,
  type Ref,
  type Row,
  type Use,
} from "../src/city/types";
import { along, content, ID } from "../src/deep/content";
import type { DeepOptions, DeepRide } from "../src/deep/mount";
import { lavahold } from "../src/deep/plug";
import { BUILDING, BUILDINGS, PARTS } from "../src/deep/register";
import type { DeepClient, DeepInside, DeepState } from "../src/deep/types";
import lived from "./fixtures/lavahold-state.json";

/** A drawing that only writes down what is asked of it. */
const drawing = vi.hoisted(() => ({
  did: [] as string[],
  tells: null as unknown,
  can: true,
}));
vi.mock("../src/deep/mount", () => ({
  mountDeep: (_: unknown, __: unknown, o: DeepOptions) => {
    drawing.tells = o;
    if (!drawing.can) return null;
    return new Proxy({} as Record<string, unknown>, {
      get: (_t, name: string) =>
        name === "desk"
          ? { middle: () => [1, 2] }
          : (...a: unknown[]) => {
              drawing.did.push(
                [name, ...a.map((x) => JSON.stringify(x))].join(" "),
              );
              if (name === "alone") o.onAlone?.(a[0] as string | null);
              if (name === "stop") o.onPlayed();
              // as in the city: the ride tells where it is while it begins
              if (name === "view" && a[0] === "lava") o.onRide?.(RIDE);
              return name !== "alone" || a[0] !== "nowhere";
            },
    });
  },
}));
const RIDE: DeepRide = {
  stop: "dippers",
  nth: 0,
  many: 9,
  here: false,
  paused: false,
  done: false,
};

const real = lived as unknown as DeepState;
let fake: DeepState;
beforeAll(async () => {
  // jsdom has no media queries.
  window.matchMedia ??= (() => ({ matches: false })) as never;
  fake = await fakeDeep({ mood: "ash", still: ["hammers"] }).state();
});
beforeEach(() => {
  drawing.did.length = 0;
  drawing.can = true;
});
const last = <T,>(list: T[]) => list[list.length - 1];
const use: Use = {
  busy: false,
  drawn: true,
  send: async () => true,
  go: () => {},
  ride: () => {},
};
const blocksOf = (x: PlacePage | PersonPage | null): Block[] =>
  !x ? [] : "facts" in x ? (x.blocks ?? []) : (x.own ?? []);
/** Every name of a page that can be pressed. */
const leads = (blocks: Block[], rows: Row[] = []): Ref[] => [
  ...[...rows, ...blocks.flatMap((b) => b.rows ?? [])].flatMap((r) =>
    r.go ? [r.go] : [],
  ),
  ...blocks
    .flatMap((b) => [...(b.events ?? []), ...(b.talks ?? [])])
    .flatMap((e) =>
      e.place ? [{ to: "place", id: e.place.id } as const] : [],
    ),
];
const there = (s: DeepState, to: Ref) =>
  to.to === "place"
    ? !!content.place(s, to.id, null)
    : to.to === "person"
      ? !!content.person(s, to.id)
      : to.to === "part"
        ? !!content.part!(s, to.id)
        : true;

describe.each([
  ["as it was lived", () => real],
  ["made up", () => fake],
])("the content of a city %s", (_, of) => {
  it("leads from every name to something that is there", () => {
    const s = of();
    const all = [
      ...leads(content.places(s).blocks),
      ...leads(content.people(s)),
      ...leads(content.city(s, use)),
      ...leads([
        {
          key: "n",
          title: "",
          events: [...content.news(s).city, ...content.news(s).you],
        },
      ]),
      ...s.places.flatMap((p) => {
        const x = content.place(s, p.id, null)!;
        return leads(blocksOf(x), [...(x.people ?? []), ...(x.near ?? [])]);
      }),
      ...BUILDINGS.filter((_, i) => i % 9 === 0).flatMap((b) => {
        const x = content.place(s, b.id, null)!;
        return [
          ...leads(blocksOf(x), x.near),
          { to: "part", id: x.part!.id } as const,
        ];
      }),
      ...[...s.people, ...s.visitors.filter((v) => v.id !== "you")].flatMap(
        (p) => {
          const x = content.person(s, p.id)!;
          return leads(
            [...blocksOf(x), { key: "p", title: "", events: x.past }],
            x.places,
          );
        },
      ),
    ];
    expect(all.length).toBeGreaterThan(150);
    expect(all.filter((to) => !there(s, to))).toEqual([]);
  });
  it("names every place once, and every part of the city with its buildings", () => {
    const s = of();
    const [way, other, parts] = content.places(s).blocks;
    const ids = [...way.rows!, ...other.rows!].map((r) => r.key);
    expect([...ids].sort()).toEqual(s.places.map((p) => p.id).sort());
    expect(way.rows).toHaveLength(Object.keys(s.machines).length);
    expect(parts.rows!.reduce((n, r) => n + Number(r.side), 0)).toBe(
      BUILDINGS.length,
    );
    expect(
      PARTS.reduce((n, p) => n + content.part!(s, p.id)!.rows.length, 0),
    ).toBe(BUILDINGS.length);
  });
  it("has a name for the city and every place, and no bare id on a page", () => {
    const s = of();
    expect(content.name(s, ID)).toBe(s.name);
    for (const id of content.landmarks(s))
      expect(content.name(s, id)).toBe(s.places.find((p) => p.id === id)!.name);
    for (const p of s.people)
      expect(content.person(s, p.id)!.now).not.toMatch(/At [a-z]/);
  });
});

describe("what the pages say", () => {
  it("tells at a glance how the mountain is", () => {
    expect(content.glance(real)).toMatchObject({
      hour: 600,
      weather: "Hole closed",
      weatherNote: "Lava 100%, air 97%",
      alarm: true,
      people: "1,781 people",
      light: null,
    });
    expect(content.glance(fake)).toMatchObject({
      weather: "Ash",
      people: "2,109 people, 1 visitor",
    });
    expect(content.glance({ ...real, mood: "calm" }).alarm).toBe(false);
  });
  it("finds places before buildings, and buildings by name, trade and street", () => {
    expect(content.find(real, "dented helm")[0]).toMatchObject({
      name: "The Dented Helm",
      side: "A place you can use",
    });
    const b = BUILDINGS[40];
    expect(
      content.find(real, b.name.toUpperCase()).map((r) => r.key),
    ).toContain(b.id);
    expect(content.find(real, "baker").length).toBeGreaterThan(1);
    expect(content.find(real, "soup street").length).toBeGreaterThan(3);
    expect(content.find(real, "xyzzy")).toEqual([]);
  });
  it("says what a contraption does, and what stops with one that was shut", () => {
    const of = (id: string) =>
      content.place(fake, id, null)!.own!.find((b) => b.key === "contraption")!;
    expect(of("engine").facts).toContainEqual(["Now", "Runs"]);
    expect(of("engine").note).toMatch(/If somebody shuts it/);
    expect(of("hammers").facts).toContainEqual(["Now", "Shut"]);
    expect(of("hammers").text).toBe(
      "Somebody shut it. Somebody pulled the big lever. What stops with it: Beat plates and nails for every roof.",
    );
    expect(content.place(real, "helm", null)!.own!.map((b) => b.title)).toEqual(
      ["Takes two"],
    );
  });
  it("lists who is there: those with a page once, on which floor, and who is out", () => {
    const p = real.people[0];
    const inside: DeepInside & { on: Record<string, string> } = {
      ...{
        id: p.at,
        name: "",
        kind: "",
        role: "home",
        what: "",
        now: "",
        owner: "",
      },
      people: [
        {
          id: p.id,
          name: p.name,
          folk: p.folk,
          tie: "lives",
          what: "Lives here.",
          here: true,
          citizen: true,
        },
        {
          id: "x1",
          name: "Nib",
          folk: "gnome",
          tie: "works",
          what: "Minds the fire",
          here: false,
          home: "hanging-hams",
        },
        {
          id: "x2",
          name: "Nob",
          folk: "orc",
          tie: "visits",
          what: "Is at The Dented Helm now.",
          here: false,
        },
      ],
      ties: 9,
      on: { x1: "2nd floor" },
    };
    const x = content.place(real, p.at, inside)!;
    expect(x.people!.filter((r) => r.key === p.id)).toEqual([
      expect.objectContaining({
        side: "Lives here",
        go: { to: "person", id: p.id },
      }),
    ]);
    const row = (id: string) => x.people!.find((r) => r.key === id)!;
    expect(row("x1")).toMatchObject({
      line: "Gnome. Minds the fire. Out now. 2nd floor.",
      side: "Works here",
      go: { to: "place", id: "hanging-hams" },
    });
    expect(row("x2")).toMatchObject({
      line: "Orc. Is at The Dented Helm now.",
      go: undefined,
    });
    expect(x.more).toBe(
      "And 6 more belong to it. Whoever is out now is pale in the picture.",
    );
    // of another building it says nothing
    expect(
      content
        .place(real, "engine", inside)!
        .people?.some((r) => r.key === "x1"),
    ).toBeFalsy();
  });
  it("tells of a building what the old page told", () => {
    const b = BUILDINGS.find((x) => real.buildings[x.id]?.job)!;
    const x = content.place(real, b.id, null)!;
    expect(x).toMatchObject({ name: b.name, kind: b.kind, about: b.about });
    expect(x.where).toContain(`built by ${b.folk}s.`);
    expect(x.own![0].facts!.map(([n]) => n)).toEqual(
      expect.arrayContaining(["People", "Snippbits", "Today", "Wear"]),
    );
    expect(x.own![0].rows![0]).toMatchObject({ side: "They work there" });
    expect(x.near).toHaveLength(3);
  });
  it("tells of a citizen and of a visitor", () => {
    const p = real.people[0];
    expect(content.person(real, p.id)).toMatchObject({
      name: p.name,
      kind: "Gnome, wheel captain",
    });
    expect(content.person(fake, "nate")!.now).toMatch(
      /carrying a lamp, and owes 3 snippbits\.$/,
    );
    expect(content.person(real, "you")).toBeNull();
  });
  it("has the numbers of every day, the ships and what is expected", () => {
    const blocks = content.city(real, use);
    const days = blocks.find((b) => b.key === "days")!.lines!;
    expect(days.lines).toHaveLength(10);
    for (const l of days.lines) expect(l.values).toHaveLength(days.days.length);
    expect(blocks.find((b) => b.key === "ships")!.rows).toHaveLength(6);
    expect(blocks.find((b) => b.key === "coming")!.facts![0]).toEqual([
      "In 3 hours",
      "Hole closed",
    ]);
    expect(blocks.find((b) => b.key === "mountain")!.title).toBe(
      "The mountain: hole closed",
    );
  });
  it("tells on the way along the lava which contraption it is", () => {
    const s = {
      ...real,
      machines: {
        ...real.machines,
        hammers: { ...real.machines.hammers, runs: false },
      },
    };
    expect(along(real, RIDE)).toMatchObject({
      ...{
        title: "Twin Dippers",
        count: "Next, 1 of 9",
        at: "dippers",
        first: true,
        last: false,
        still: false,
      },
      text: expect.stringMatching(/Its job: Take the lava/),
    });
    expect(
      along(s, { ...RIDE, stop: "hammers", nth: 2, here: true }),
    ).toMatchObject({
      count: "3 of 9",
      text: expect.stringMatching(
        /It stands still\. Undone: Beat metal into parts\.$/,
      ),
    });
    expect(
      along(real, { ...RIDE, stop: "bed", nth: 8, here: true, done: true }),
    ).toMatchObject({
      ...{ title: "The bed", at: undefined, last: true, still: true },
    });
  });
});

describe("the plug", () => {
  const start = async (c: DeepClient = fakeDeep(), s = real) => {
    const heard = {
      floors: [] as unknown[],
      captions: [] as unknown[],
      pictures: 0,
      failed: "",
    };
    const city = lavahold(c);
    const scene = await city.mount(document.createElement("canvas"), s, {
      overlay: document.createElement("div"),
      inset: { left: 0, right: 0, top: 0, bottom: 0 },
      onPicture: () => void heard.pictures++,
      onFloors: (x) => void heard.floors.push(x),
      onRideOver: () => {},
      onCaption: (x) => void heard.captions.push(x),
      onFail: (why) => void (heard.failed = why),
    });
    drawing.did.length = 0;
    return {
      city,
      scene,
      heard,
      tells: drawing.tells as Required<DeepOptions>,
    };
  };
  const inside = (id: string) => ({ id, people: [] }) as unknown as DeepInside;

  it("hands what one does on to the city's server", async () => {
    const asked: unknown[] = [];
    const say =
      (name: string) =>
      async (...a: unknown[]) => (
        asked.push([name, ...a]),
        { ok: true, text: "", state: real }
      );
    const c = {
      act: say("act"),
      wait: say("wait"),
      run: say("run"),
      change: say("change"),
      reset: say("reset"),
    } as never;
    const { client } = lavahold(c);
    await client.act("spit", "eat_slice", "ham");
    await client.wait(6);
    await client.run!(true);
    await client.undo!();
    await client.reset!();
    expect(asked).toEqual([
      ["act", "spit", "eat_slice", "ham"],
      ["wait", 6],
      ["run", true],
      ["change", { do: "undo" }],
      ["reset"],
    ]);
    expect(client.chat).toBeUndefined();
  });
  it("offers the acts of a place under the names the server knows", () => {
    const acts = content.place(real, "spit", null)!.acts!;
    expect(acts).toEqual(real.places.find((p) => p.id === "spit")!.actions);
  });
  it("opens a building with all its floors, goes to one, and comes back in from outside to all", async () => {
    const { city, scene } = await start();
    expect(scene.open("engine", "all")).toBe(true);
    city.fill!(scene, inside("engine"));
    scene.open("engine", 1);
    scene.exterior("engine");
    city.fill!(scene, inside("engine")); // asked again while it is seen from outside: it stays so
    scene.open("engine", "all");
    expect(drawing.did).toEqual([
      'alone "engine"',
      'select {"kind":"place","id":"engine"}',
      'inside {"id":"engine","people":[]}',
      "floor 1",
      'inside {"id":"engine","people":[]}',
      "inside null",
      'prepare {"id":"engine","people":[]}',
      'floor "all"',
      'inside {"id":"engine","people":[]}',
    ]);
  });
  it("goes to the floor that was asked for once the floors are there", async () => {
    const { scene, tells, heard } = await start();
    const b = BUILDINGS.find((x) => x.floors > 2)!;
    scene.open(b.id, 2);
    expect(drawing.did).not.toContain("floor 2");
    tells.onFloors([], "all");
    const floors = ["Ground floor", "1st floor", "2nd floor"].map((name) => ({
      name,
      use: "beds",
      people: ["a", "b"],
      here: 1, // (b is out)
    }));
    tells.onFloors(floors, "all");
    tells.onFloors(floors, 2);
    expect(drawing.did.filter((x) => x === "floor 2")).toHaveLength(1);
    expect(last(heard.floors)).toEqual(
      floors.map(({ name, use }) => ({ name, use, people: 1 })),
    );
  });
  it("says on which floor somebody is while the drawing knows it", async () => {
    const { city, scene, tells } = await start();
    const b = BUILDINGS.find((x) => x.floors > 1)!;
    scene.open(b.id, "all");
    const who = {
      id: "z",
      name: "Zib",
      folk: "gnome",
      tie: "lives",
      what: "Sleeps",
      here: true,
    };
    const is = { id: b.id, people: [who] } as unknown as DeepInside;
    const told = () =>
      city.content.place(real, b.id, is)!.people!.find((r) => r.key === "z")!
        .line;
    expect(told()).toBe("Gnome. Sleeps.");
    tells.onFloors(
      [
        { name: "Ground floor", use: "", people: [], here: 0 },
        { name: "Attic", use: "", people: ["z"], here: 1 },
      ],
      "all",
    );
    expect(told()).toBe("Gnome. Sleeps. Attic.");
    scene.leave();
    tells.onFloors([], "all");
    expect(told()).toBe("Gnome. Sleeps.");
  });
  it("ends in the city from wherever one was", async () => {
    const { scene } = await start();
    scene.open("engine", "all");
    scene.whole();
    scene.open("engine", "all");
    scene.leave();
    scene.ride!("cart");
    scene.ride!(null);
    expect(drawing.did.filter((x) => !/^select \{|^alone "/.test(x))).toEqual([
      ...[
        "select null",
        'focus "city"',
        "alone null",
        'view "cart"',
        "view null",
      ],
    ]);
  });
  it("doesn't let a ship fly while the hole is closed, and says why", async () => {
    const { city, scene } = await start();
    const ship = (s: DeepState) => city.rides!(s).find((r) => r.id === "ship")!;
    expect(ship(real).shut).toMatch(/hole is closed/);
    expect(scene.ride!("ship")).toBe(false);
    expect(drawing.did).toEqual([]);
    const open = { ...real, mood: "calm" as const };
    expect(ship(open).shut).toBeUndefined();
    city.update(scene, open);
    expect(scene.ride!("ship")).toBe(true);
    expect(city.rides!(open).map((r) => r.name)).toEqual([
      "Follow the lava",
      "Airship",
      "Ore wagon",
      "Lift",
    ]);
  });
  it("tells where the ride along the lava is, from the next picture on", async () => {
    const { city, scene, tells, heard } = await start();
    scene.ride!("lava");
    expect(heard.captions).toEqual([]); // the interface doesn't listen yet
    tells.onPicture();
    tells.onPicture();
    expect(heard.captions).toEqual([
      expect.objectContaining({ title: "Twin Dippers" }),
    ]);
    scene.steerRide!("next");
    expect(drawing.did).toContain('ride "next"');
    tells.onRide({ ...RIDE, stop: "hammers", nth: 2, here: true });
    tells.onPicture();
    expect(last(heard.captions)).toMatchObject({
      title: "The Nodders",
      count: "3 of 9",
    });
    const { hammers } = real.machines;
    city.update(scene, {
      ...real,
      machines: { ...real.machines, hammers: { ...hammers, runs: false } },
    });
    tells.onPicture();
    expect(last(heard.captions)).toMatchObject({
      text: expect.stringContaining("It stands still"),
    });
    // another ride has nothing to tell
    scene.ride!("lift");
    tells.onPicture();
    expect(last(heard.captions)).toBeNull();
    expect(heard.pictures).toBe(5);
  });
  it("plays a talk and hears its end once", async () => {
    const { scene, tells } = await start();
    const done = vi.fn();
    expect(
      scene.play!("helm", [{ who: "a", name: "A", text: "Hm." }], done),
    ).toBe(true);
    tells.onPlayed();
    expect(done).toHaveBeenCalledTimes(1);
    scene.play!("helm", [{ who: "a", name: "A", text: "Hm." }], done);
    scene.hush!();
    expect(done).toHaveBeenCalledTimes(1);
  });
  it("shows what was made different, the newest first", async () => {
    const c = fakeDeep();
    const r = await c.change!({ do: "add", where: "engine" });
    expect(lavahold(c).made!(r.state)).toEqual([
      { text: "engine: A room at engine", hour: 34 },
    ]);
  });
  it("says so when the browser can't draw", async () => {
    drawing.can = false;
    await expect(start()).rejects.toBeInstanceOf(NoThreeD);
  });
  it("says so when a picture breaks later on", async () => {
    const { tells, heard } = await start();
    tells.onFail("a wall is missing");
    expect(heard.failed).toBe("a wall is missing");
  });
  it("binds nothing of its own: it asks the drawing for its desk", async () => {
    const { tells, scene } = await start();
    expect(tells.desk).toBe(true);
    expect(scene.middle()).toEqual([1, 2]);
    expect(BUILDING.engine).toBeUndefined(); // a place, not a building
  });
});
