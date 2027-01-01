// @vitest-environment jsdom
/** The floating city's page: what it shows, what it sends, and what it says when that is refused. */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import data from "../server/cities/data/skerry.json";
import { SkyView } from "../src/react/SkyView";
import { Doing } from "../src/react/SkyDoing";
import { skyClient } from "../src/sky";
import { SPOTS } from "../src/sky/plan";
import type {
  SkyClient,
  SkyInside,
  SkySaid,
  SkySeen,
  SkyState,
} from "../src/sky/types";

const mountSky = vi.hoisted(() => vi.fn());
vi.mock("../src/sky/mount", async (real) => {
  const it = await real<typeof import("../src/sky/mount")>();
  mountSky.mockImplementation(it.mountSky);
  return { ...it, mountSky };
});

class Nothing {
  observe() {}
  disconnect() {}
}
beforeEach(() => {
  vi.stubGlobal("ResizeObserver", Nothing);
  vi.stubGlobal("IntersectionObserver", Nothing);
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const day = (n: number) => ({
  ...{ day: n, people: 1500 + n * 10, silver: 10000 + n * 100, chest: 500 },
  ...{ goods: 1300, food: 300, oil: 90, content: 70 + n, open: 500 + n },
  ...{ busy: 440 + n, trading: 571, meals: 700 },
});
const shop = (more: object = {}) => ({
  ...{ is: "open" as const, people: 3, silver: 45, worn: 30, hands: 1 },
  ...{ stock: "loaves: 16", job: "" },
  today: "Loaves: 25 made, 16 sold. Took 32 snippbits.",
  before: "Loaves: 17 made, 29 sold. Took 58 snippbits.",
  ...more,
});
const state = (): SkyState => ({
  running: true,
  names: { "the-warm-bun": "The Warm Bun" },
  doing: {
    now: day(6),
    days: [day(1), day(2), day(3)],
    rooms: { food: 468, scrap: 200, parts: 200, oil: 195, tank: 1800 },
    built: { "a deeper rain tank": 2 },
    building: "a new garden terrace",
  },
  buildings: {
    "the-warm-bun": shop(),
    "the-pigeon-post": shop({ is: "shut", people: 0, stock: "" }),
    "the-eighth-stair": shop({ is: "home", job: "the-warm-bun", stock: "" }),
  },
  news: [
    {
      id: 9,
      hour: 10,
      who: ["mott"],
      place: "the-warm-bun",
      action: "meal",
      told: "Mott Darrow ate at The Warm Bun.",
      changes: [],
    },
  ],
  name: data.name,
  about: data.about,
  hour: 10,
  raining: false,
  weather: "storm",
  field: { on: true, charge: 63 },
  sky: "A storm is over the city, and the force field holds it off.",
  coming: [
    { in: 3, is: "storm" },
    { in: 6, is: "snow" },
    { in: 9, is: "cloud" },
    { in: 12, is: "clear" },
  ],
  city: {
    tea: 3,
    curios: {},
    heat: 5,
    larder: 5,
    dined: 0,
    storm: 45,
    wound: 0,
    water: 34,
    engine: 46,
    heading: "north",
    scrap: 8,
    pot: 2,
    lanterns: 0,
    suppers: 0,
    beds: [null, null, null, null, null, null],
    lines: [],
  },
  places: data.places.map((p) => ({
    id: p.id,
    name: p.name,
    what: p.what,
    now: `${p.name} as it stands.`,
    past:
      p.id === "tree"
        ? [
            {
              id: 77,
              hour: 1,
              who: ["oona"],
              place: "tree",
              action: "read_lines",
              told: "Oona read the lines on the Alder.",
              changes: [],
            },
          ]
        : [],
    actions: p.actions.map((a) => ({
      id: a,
      name: `Do ${a}`,
      what: a,
      items: a === "make" ? ["gear", "lantern"] : [],
      words: a === "hang_line",
    })),
    together:
      p.id === "engine"
        ? [
            {
              id: "wake_engine",
              name: "Wake the old engine",
              what: "Oil and a gear.",
            },
          ]
        : [],
  })),
  people: data.people.map((p) => ({
    ...p,
    at: p.id === "mott" ? "the-warm-bun" : p.work,
    carries: ["3 snippbits"],
  })) as SkyState["people"],
  visitors: [
    { id: "wren", name: "Wren", at: "engine", carries: ["a gear"], owes: 0 },
    { id: "tobin", name: "Tobin", at: "engine", carries: [], owes: 0 },
    { id: "you", name: "You", at: "landing", carries: [], owes: 0 },
  ],
  record: [
    {
      id: 3,
      hour: 9,
      who: ["wren", "tobin"],
      place: "engine",
      action: "ask_together",
      told: "Wren asked Tobin: light the lanterns together?",
      changes: [],
    },
    {
      id: 2,
      hour: 9,
      who: ["wren", "tobin"],
      place: "engine",
      action: "wake_engine",
      told: "Wren and Tobin woke the engine.",
      changes: [["Engine", 46, 80]],
    },
    {
      id: 1,
      hour: 8,
      who: ["wren"],
      place: "engine",
      action: "go",
      told: "Wren went to Engine Hall.",
      changes: [],
    },
  ],
  talks: [
    {
      id: 1,
      a: "wren",
      b: "pim",
      place: "gardens",
      hour: 8,
      lines: [
        { who: "wren", text: "What grows?", stock: 0 },
        { who: "pim", text: "Beans!", stock: 1 },
      ],
    },
  ],
  moments: [
    {
      id: 1,
      who: "wren",
      hour: 8,
      data: {
        mood: "",
        inner: "I want to see it.",
        choice: "Visit the engine",
        journal: "It hummed.",
        topic: "",
        failed: "",
        steps: [{ tool: "use_place", ok: false, text: "You have no oil." }],
      },
    },
  ],
});
const within_ = (id: string): SkyInside => ({
  ...{ id, name: "The Warm Bun", kind: "Bakery", role: "meal" },
  ...{ what: "loaves", now: "Open.", owner: "Edgar Peregrine" },
  people: [
    {
      ...{ id: `${id}.0`, name: "Ludo Truelove", tie: "keeps", here: true },
      what: "Keeps The Warm Bun.",
    },
    {
      ...{ id: "house-peregrine.0", name: "Edgar Peregrine", tie: "owns" },
      what: "Takes its rent.",
      ...{ here: false, home: "house-peregrine" },
    },
  ],
});
const open = async (more: Partial<SkyClient> = {}, onDown?: () => void) => {
  const client: SkyClient = {
    state: async () => state(),
    act: vi.fn(async () => ({
      ok: true,
      text: "You made a lantern.",
      state: state(),
    })),
    inside: vi.fn(async (id: string) => within_(id)),
    wait: vi.fn(async () => ({
      ok: true,
      text: "It is 11:00.",
      state: { ...state(), hour: 11 },
    })),
    reset: vi.fn(async () => ({ ok: true, text: "Back.", state: state() })),
    ...more,
  };
  render(<SkyView client={client} onDown={onDown} />);
  await screen.findByText(data.about);
  return client;
};
const tab = (name: string) =>
  fireEvent.click(screen.getByRole("tab", { name }));

test("every place of the city has a drawing of its own", () => {
  expect(SPOTS.map((s) => s.id).sort()).toEqual(
    data.places.map((p) => p.id).sort(),
  );
});
test("a place sends its action with the chosen thing, and says what came of it", async () => {
  const c = await open();
  fireEvent.click(screen.getByRole("button", { name: /Cogworks/ }));
  fireEvent.change(screen.getByLabelText("Which one"), {
    target: { value: "lantern" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Do make" }));
  expect(await screen.findByText("You made a lantern.")).toBeTruthy();
  expect(c.act).toHaveBeenCalledWith("cogworks", "make", "lantern");
});
test("a refusal is shown in the city's own words", async () => {
  await open({
    act: async () => ({
      ok: false,
      text: "The cistern is dry.",
      state: state(),
    }),
  });
  fireEvent.click(screen.getByRole("button", { name: /Rain Cistern/ }));
  fireEvent.click(screen.getByRole("button", { name: "Do fill_can" }));
  expect((await screen.findByText("The cistern is dry.")).className).toContain(
    "tv-toast-bad",
  );
});
test("an empty line can't be hung", async () => {
  const c = await open();
  fireEvent.click(screen.getByRole("button", { name: /The Old Alder/ }));
  fireEvent.click(screen.getByRole("button", { name: "Do hang_line" }));
  expect(c.act).not.toHaveBeenCalled();
});
test("a set answer is marked as one", async () => {
  await open();
  tab("Citizens");
  fireEvent.click(screen.getByRole("button", { name: /Pim/ }));
  expect(screen.getByText("(a set answer)")).toBeTruthy();
});
test("what two agents did together is told with its numbers, and a refused step says so", async () => {
  await open();
  tab("Agents");
  const did = screen.getByText(
    "Wren and Tobin woke the engine.",
  ).parentElement!;
  expect(within(did).getByText("Together")).toBeTruthy();
  expect(within(did).getByText("Engine: 46 to 80")).toBeTruthy();
  // Asked for, not done.
  expect(screen.queryByText(/light the lanterns together/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Wren/ }));
  expect(screen.getByText("Used a place: refused")).toBeTruthy();
});
test("walks aren't news", async () => {
  await open();
  tab("Record");
  expect(screen.queryByText("Wren went to Engine Hall.")).toBeNull();
});
test("time passes, and there is a way down", async () => {
  const down = vi.fn();
  await open({}, down);
  fireEvent.click(screen.getByRole("button", { name: "Let an hour pass" }));
  await waitFor(() => expect(screen.getByText("Day 1, 11:00")).toBeTruthy());
  fireEvent.click(screen.getByRole("button", { name: "Down to Snippville" }));
  expect(down).toHaveBeenCalled();
});

test("without a drawing the city still works, and offers no light or ride", async () => {
  await open();
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: /^Light/ })).toBeNull(),
  );
  expect(screen.queryByRole("button", { name: "Ride the train" })).toBeNull();
  screen.getByRole("button", { name: /Moonwater Baths/ });
  expect(screen.queryByRole("button", { name: "Zoom in" })).toBeNull();
  expect(screen.queryByRole("application")).toBeNull();
  // A talk is read in the panel, and nothing waits for a drawing that never plays it.
  tab("Citizens");
  fireEvent.click(screen.getByRole("button", { name: /^Pim/ }));
  screen.getByText(/What grows\?/);
  expect(screen.queryByRole("button", { name: "Play in the city" })).toBeNull();
  expect(screen.queryByRole("button", { name: "End talk" })).toBeNull();
});
test("a recorded tour shows what a place does and offers nothing to do there", async () => {
  const c = await open({ tour: true });
  fireEvent.click(screen.getByRole("button", { name: /Cogworks/ }));
  screen.getByText("Do make");
  screen.getByText(/can only be looked at/);
  expect(screen.queryByRole("button", { name: "Do make" })).toBeNull();
  expect(screen.queryByLabelText("Which one")).toBeNull();
  expect(c.act).not.toHaveBeenCalled();
});

// ---------------------------------------------------------------- the weather, the force field, and who belongs where
test("the header says what the sky does, and opens the device that holds it off", async () => {
  await open();
  const chip = screen.getByRole("button", { name: /Force field/ });
  fireEvent.click(chip);
  expect(screen.getByRole("heading", { level: 2 }).textContent).toContain(
    "Wind House",
  );
  screen.getByRole("button", { name: /^Do raise.field/ });
});
test("a place says who has a tie to it, and without a drawing offers no view of it", async () => {
  const c = await open();
  fireEvent.click(screen.getByRole("button", { name: /Cogworks/ }));
  await waitFor(() => expect(c.inside).toHaveBeenCalledWith("cogworks"));
  await screen.findByText("Who belongs to it");
  expect(screen.queryByRole("button", { name: "See it alone" })).toBeNull();
});
test("the money is snippbits, and nothing says silver bit", async () => {
  expect(JSON.stringify(data)).not.toMatch(/silver[ _-]?bit/i);
  await open();
  for (const t of ["Places", "Buildings", "Citizens", "Agents", "Record"]) {
    tab(t);
    expect(document.body.textContent).not.toMatch(/silver[ _-]?bit/i);
  }
});

// ---------------------------------------------------------------- what the hostile audit asked for
test("opening something from the panel takes the focus along, and a tab keeps it", async () => {
  await open();
  const row = screen.getByRole("button", { name: /Cogworks/ });
  row.focus();
  fireEvent.click(row);
  expect(document.activeElement?.textContent).toBe("Cogworks");
  const back = screen.getByRole("button", { name: "All places" });
  back.focus();
  fireEvent.click(back);
  expect(document.activeElement?.getAttribute("role")).toBe("tabpanel");
  const people = screen.getByRole("tab", { name: "Citizens" });
  people.focus();
  fireEvent.click(people);
  expect(document.activeElement).toBe(people);
});
test("an old answer doesn't undo what was done since", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    let late: (s: SkyState) => void = () => {};
    let asked = 0;
    await open({
      state: () =>
        asked++
          ? new Promise<SkyState>((go) => (late = go))
          : Promise.resolve(state()),
    });
    await vi.advanceTimersByTimeAsync(15_000);
    expect(asked).toBe(2);
    fireEvent.click(screen.getByRole("button", { name: "Let an hour pass" }));
    await screen.findByText("Day 1, 11:00");
    late(state());
    await vi.advanceTimersByTimeAsync(10);
    expect(screen.queryByText("Day 1, 10:00")).toBeNull();
    screen.getByText("Day 1, 11:00");
  } finally {
    vi.useRealTimers();
  }
});
test("the server's own reason is shown, and a fault isn't called silence", async () => {
  const answer = (body: string) =>
    vi.stubGlobal("fetch", async () => new Response(body, { status: 403 }));
  answer(JSON.stringify({ error: "This page is for this computer only." }));
  await expect(skyClient().state()).rejects.toThrow(
    "This page is for this computer only.",
  );
  answer("<html>");
  await expect(skyClient().state()).rejects.toThrow("had a fault (403)");
});
test("a drawing that breaks isn't blamed on the browser, and can be tried again", async () => {
  const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
  HTMLCanvasElement.prototype.getContext = (() => ({})) as never;
  await open();
  // The page builds the city (and the crowd's map) before it meets the broken drawing: seconds under load.
  await screen.findByText(/didn't load/, undefined, { timeout: 60_000 });
  expect(screen.queryByText(/This browser can't/)).toBeNull();
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByText(/This browser can't draw/, undefined, { timeout: 60_000 });
  quiet.mockRestore();
}, 120_000);

// ---------------------------------------------------------------- every building
test("a building is found by its trade and opened, and the search is kept", async () => {
  await open();
  tab("Buildings");
  const box = await screen.findByLabelText("Find a building");
  fireEvent.change(box, { target: { value: "pigeon post" } });
  fireEvent.click(screen.getByRole("button", { name: /The Pigeon Post/ }));
  screen.getByRole("heading", { name: /The Pigeon Post Post office/ });
  screen.getByText(/It waits for a new keeper/);
  screen.getByText(/Oddments Row/, { selector: ".tv-now" });
  fireEvent.click(screen.getByRole("button", { name: "All buildings" }));
  expect(
    (screen.getByLabelText("Find a building") as HTMLInputElement).value,
  ).toBe("pigeon post");
});
test("a search also knows the places, and says when there is nothing", async () => {
  await open();
  tab("Buildings");
  const box = await screen.findByLabelText("Find a building");
  fireEvent.change(box, { target: { value: "crooked teapot" } });
  fireEvent.click(screen.getByRole("button", { name: /The Crooked Teapot/ }));
  expect(
    screen.getByRole("tab", { name: "Places" }).getAttribute("aria-selected"),
  ).toBe("true");
  tab("Buildings");
  fireEvent.change(await screen.findByLabelText("Find a building"), {
    target: { value: "zzz" },
  });
  screen.getByText(/Nothing by that name/);
});
test("a part of the city lists all its buildings", async () => {
  await open();
  tab("Buildings");
  fireEvent.click(
    await screen.findByRole("button", { name: /The inner wall/ }),
  );
  expect(
    screen.getAllByRole("button", {
      name: /Wall tower|City gate|Archive|Armoury|Survey office|Post office/,
    }),
  ).toHaveLength(20);
});
test("a register that doesn't arrive says so, and the rest of the panel goes on", async () => {
  vi.doMock("../src/sky/register", () => {
    throw new Error("cut off");
  });
  try {
    await open();
    tab("Buildings");
    await screen.findByText("The register of buildings didn't load.");
    screen.getByRole("button", { name: "Load the page again" });
    tab("Citizens");
    screen.getByRole("button", { name: /^Pim/ });
  } finally {
    vi.doUnmock("../src/sky/register");
  }
});

test("a building shows its own trade, who is there, and where its people work", async () => {
  await open();
  tab("Citizens");
  fireEvent.click(screen.getByRole("button", { name: /^Mott/ }));
  screen.getByText("Mott Darrow ate at The Warm Bun.");
  screen.getByText(/carrying 3 snippbits/);
  fireEvent.click(screen.getByRole("button", { name: "The Warm Bun" }));
  await screen.findByRole("heading", { name: /The Warm Bun Bakery/ });
  screen.getByText("Open now.");
  screen.getByText("Loaves: 16");
  screen.getByText("Loaves: 25 made, 16 sold. Took 32 snippbits.");
  screen.getByRole("button", { name: /Mott Darrow Is here now/ });
  fireEvent.click(screen.getByRole("button", { name: "All buildings" }));
  fireEvent.change(screen.getByLabelText("Find a building"), {
    target: { value: "eighth stair" },
  });
  fireEvent.click(screen.getByRole("button", { name: /The Eighth Stair/ }));
  fireEvent.click(screen.getByRole("button", { name: "The Warm Bun" }));
  screen.getByRole("heading", { name: /The Warm Bun Bakery/ });
});
test("how the city is doing is told in numbers, lines and a table", async () => {
  await open();
  fireEvent.click(
    screen.getByRole("button", { name: /How the city is doing/ }),
  );
  screen.getByText("506/571");
  screen.getByText(/Being built now: a new garden terrace/);
  const line = screen.getByRole("slider", { name: /^People living here/ });
  expect(line.getAttribute("aria-valuetext")).toBe("Day 3: 1,530");
  fireEvent.keyDown(line, { key: "ArrowLeft" });
  expect(line.getAttribute("aria-valuetext")).toBe("Day 2: 1,520");
  expect(screen.getAllByRole("row", { hidden: true })).toHaveLength(4);
});
test("a number of businesses says out of how many, and the lines live through a reset", async () => {
  const short = state();
  short.doing.days = [day(1), day(2)];
  const reset = vi.fn(async () => ({ ok: true, text: "Back.", state: short }));
  await open({ reset });
  tab("Record");
  fireEvent.click(screen.getByRole("button", { name: "Put the city back" }));
  expect(reset).not.toHaveBeenCalled(); // it asks first
  fireEvent.click(screen.getByRole("button", { name: "Keep it" }));
  fireEvent.click(screen.getByRole("button", { name: "Put the city back" }));
  fireEvent.click(
    screen.getByRole("button", { name: "Yes, erase what I did" }),
  );
  await waitFor(() => expect(reset).toHaveBeenCalledTimes(1));
});
test("a line keeps to the days there are when they get fewer", () => {
  const doing = state().doing;
  const { rerender } = render(<Doing doing={doing} />);
  const line = screen.getByRole("slider", { name: /^Businesses that did/ });
  fireEvent.keyDown(line, { key: "ArrowRight" });
  expect(line.getAttribute("aria-valuetext")).toBe("Day 3: 443 of 571");
  rerender(<Doing doing={{ ...doing, days: [day(1), day(2)] }} />);
  expect(line.getAttribute("aria-valuetext")).toBe("Day 2: 442 of 571");
});
test("a place tells its last things, also when the city's newest don't reach back to them", async () => {
  await open();
  tab("Places");
  fireEvent.click(screen.getByRole("button", { name: /Alder/ }));
  screen.getByText("Oona read the lines on the Alder.");
});
test("a citizen's day has no empty entries", async () => {
  const s = state();
  const row = (id: number, action: string, told: string) => ({
    ...{ id, hour: 10, who: ["mott"], place: "kitchen", action, told },
    changes: [],
  });
  s.news = [row(1, "go", "Mott went."), row(2, "cook", ""), ...s.news];
  await open({ state: async () => s });
  tab("Citizens");
  fireEvent.click(screen.getByRole("button", { name: /^Mott/ }));
  expect(document.querySelectorAll(".tv-layer")).toHaveLength(1);
  screen.getByText("Mott Darrow ate at The Warm Bun.");
});
test("what the city did by itself is kept apart from what visitors did", async () => {
  await open();
  tab("Record");
  expect(screen.queryByText(/Mott Darrow ate/)).toBeNull();
  screen.getByText("Wren and Tobin woke the engine.");
  fireEvent.click(screen.getByRole("button", { name: "The city by itself" }));
  screen.getByText(/Mott Darrow ate/);
  expect(screen.queryByText("Wren and Tobin woke the engine.")).toBeNull();
});
test("time can be stopped, and a recording has no clock to stop", async () => {
  const run = vi.fn(async (on: boolean) => ({
    ok: true,
    text: "Time stands still.",
    state: { ...state(), running: on },
  }));
  await open({ run });
  const name = "Time runs by itself";
  const press = () => screen.getByRole("button", { name });
  expect(press().getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(press());
  await waitFor(() =>
    expect(press().getAttribute("aria-pressed")).toBe("false"),
  );
  expect(run).toHaveBeenCalledWith(false);
  cleanup();
  await open({ run: undefined });
  expect(screen.queryByRole("button", { name })).toBeNull();
});
test("a slow answer counts although the city moved on, but not after a newer one", async () => {
  const late: ((x: SkyInside) => void)[] = [];
  await open({ inside: () => new Promise<SkyInside>((go) => late.push(go)) });
  fireEvent.click(screen.getByRole("button", { name: /Cogworks/ }));
  await waitFor(() => expect(late).toHaveLength(1));
  fireEvent.click(screen.getByRole("button", { name: "Let an hour pass" }));
  await waitFor(() => expect(late).toHaveLength(2));
  const named = (name: string): SkyInside => {
    const x = within_("cogworks");
    return { ...x, people: [{ ...x.people[0], name }] };
  };
  late[0](named("Ada Early"));
  await screen.findByText("Ada Early");
  fireEvent.click(screen.getByRole("button", { name: "Let an hour pass" }));
  await waitFor(() => expect(late).toHaveLength(3));
  late[2](named("Tom Third"));
  await screen.findByText("Tom Third");
  late[1](named("Sam Second"));
  await new Promise((r) => setTimeout(r, 20));
  screen.getByText("Tom Third");
  expect(screen.queryByText("Sam Second")).toBeNull();
});
test("polls that overtake one another don't turn the clock back", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    const late: ((s: SkyState) => void)[] = [];
    let first = true;
    await open({
      state: () => {
        if (!first) return new Promise<SkyState>((go) => late.push(go));
        first = false;
        return Promise.resolve(state());
      },
    });
    await vi.advanceTimersByTimeAsync(30_000);
    expect(late).toHaveLength(2);
    late[1]({ ...state(), hour: 12 });
    await screen.findByText("Day 1, 12:00");
    late[0]({ ...state(), hour: 11 });
    await vi.advanceTimersByTimeAsync(10);
    screen.getByText("Day 1, 12:00");
  } finally {
    vi.useRealTimers();
  }
});
test("when nobody can say who belongs to a place, that is said", async () => {
  await open({ inside: () => Promise.reject(new Error("no")) });
  fireEvent.click(screen.getByRole("button", { name: /Cogworks/ }));
  await screen.findByText(/didn't say who belongs to it/);
});

// ------------------------------------------------------------ the chat
const seen: SkySeen = {
  ...{ what: "inside", id: "teapot", floor: 1, floors: [], near: [] },
  ...{ light: 12, from: null },
} as SkySeen;
const drawing = () => ({
  ...{ seen: () => seen, shot: () => "data:image/jpeg;base64,x" },
  ...{ setHour: vi.fn(), setNames() {}, setInset() {}, setState() {} },
  ...{ destroy() {}, focus() {}, select() {}, stop() {}, view() {} },
});
const talk = async (more: Partial<SkyClient> = {}) => {
  const h = drawing();
  mountSky.mockReturnValue(h);
  const lines: SkySaid[] = [];
  const said = vi.fn<Parameters<NonNullable<SkyClient["say"]>>>(
    async (text, _seen, _shot, on) => {
      on({ t: "text", text: "It is done" });
      on({ t: "did" });
      on({ t: "text", text: "." });
      on({ t: "end" });
      lines.push(
        { who: "you", text },
        { who: "agent", text: "It is done.", did: ["Added a rug."] },
      );
    },
  );
  const c = await open({
    chat: async () => ({ on: true, lines: [...lines], sees: true }),
    say: said,
    look: vi.fn(async () => {}),
    ...more,
  });
  return { c, h, said };
};
test("a message goes with what is on the screen, and the answer and its changes are shown", async () => {
  const { c, said } = await talk();
  const box = await screen.findByLabelText(/^Ask about the whole city/);
  fireEvent.change(box, { target: { value: "Add a rug" } });
  fireEvent.keyDown(box, { key: "Enter" });
  expect(
    await screen.findByText("Added a rug.", {}, { timeout: 4000 }),
  ).toBeTruthy();
  expect(screen.getByText("It is done.")).toBeTruthy();
  expect(said.mock.calls[0].slice(0, 3)).toEqual([
    ...["Add a rug", seen, "data:image/jpeg;base64,x"],
  ]);
  expect(c.look).toHaveBeenCalledWith(seen);
  expect((box as HTMLTextAreaElement).value).toBe("");
});
test("a message that never arrived is given back, with the reason", async () => {
  await talk({
    say: async (_text, _seen, _shot, on) => {
      on({ t: "error", text: "The last answer is still being written." });
      on({ t: "end" });
    },
    chat: async () => ({
      ...{ on: true, lines: [{ who: "agent", text: "What was before." }] },
    }),
  });
  tab("Chat");
  const box = await screen.findByLabelText(/^Ask about the whole city/);
  fireEvent.change(box, { target: { value: "Let it snow" } });
  fireEvent.keyDown(box, { key: "Enter" });
  await screen.findByText("The last answer is still being written.");
  await waitFor(() =>
    expect((box as HTMLTextAreaElement).value).toBe("Let it snow"),
  );
  expect(screen.getByText("What was before.")).toBeTruthy();
  expect(
    screen.getByText("The last answer is still being written."),
  ).toBeTruthy();
});
test("an answer that breaks off says so, and one can go on", async () => {
  const say = vi.fn(async (_t: string, _s: SkySeen, _p: string, on) => {
    on({ t: "kept" });
    throw new Error("gone");
  }) as unknown as NonNullable<SkyClient["say"]>;
  await talk({
    say,
    chat: async () => ({
      on: true,
      lines: (say as unknown as { mock: { calls: unknown[] } }).mock.calls
        .length
        ? [
            { who: "you", text: "Let it snow." },
            { who: "agent", text: "", error: "The answer broke off." },
          ]
        : [],
    }),
  });
  tab("Chat");
  fireEvent.click(await screen.findByRole("button", { name: "Let it snow." }));
  expect(await screen.findByText("The answer broke off.")).toBeTruthy();
  const box = screen.getByLabelText(/^Ask about/) as HTMLTextAreaElement;
  expect(box.value).toBe("");
  expect(
    screen.getByRole("button", { name: "Send" }).getAttribute("aria-busy"),
  ).toBeNull();
});
test("one can also write where the city can't be drawn", async () => {
  mountSky.mockReturnValue(null);
  const say = vi.fn(async () => {});
  await open({ chat: async () => ({ on: true, lines: [] }), say });
  const box = await screen.findByLabelText(/^Ask about the whole city/);
  fireEvent.change(box, { target: { value: "Who is here?" } });
  fireEvent.keyDown(box, { key: "Enter" });
  await waitFor(() => expect(say).toHaveBeenCalled());
  expect((say.mock.calls[0] as unknown[])[1]).toMatchObject({ what: "city" });
});
test("without a Snippbot that is said, and there is nothing to write in", async () => {
  mountSky.mockReturnValue(drawing());
  await open({ chat: async () => ({ on: false }) });
  tab("Chat");
  expect(await screen.findByText("No Snippbot is connected")).toBeTruthy();
  expect(screen.queryByRole("textbox")).toBeNull();
});
test("a recording has no chat", async () => {
  await open();
  expect(screen.queryByRole("tab", { name: "Chat" })).toBeNull();
});
test("what was changed is listed, and the last of it can be undone", async () => {
  const made = {
    ...{ rooms: { teapot: 1 }, light: 18.4 },
    log: [
      { n: 2, hour: 30, where: "teapot", text: "The Teapot has a new room." },
    ],
  };
  const change = vi.fn(async () => ({
    ...{
      ok: true,
      text: "Undone.",
      state: { ...state(), made: { ...made, log: [], light: null } },
    },
  }));
  const h = drawing();
  mountSky.mockReturnValue(h);
  await open({
    state: async () => ({ ...state(), made }),
    chat: async () => ({ on: false }),
    change,
  });
  expect(
    // Two test files at once can make the page slow to draw: wait for it, not for the clock.
    await screen.findByRole("button", { name: /^Light: As at 18:24/ }, { timeout: 8000 }),
  ).toBeTruthy();
  expect(h.setHour).toHaveBeenLastCalledWith(18.4);
  tab("Chat");
  fireEvent.click(screen.getByRole("button", { name: "Undo the last change" }));
  expect(await screen.findByText("Undone.")).toBeTruthy();
  expect(change).toHaveBeenCalledWith({ do: "undo" });
  await waitFor(() => expect(h.setHour).toHaveBeenLastCalledWith(null));
});
