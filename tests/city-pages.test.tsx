// @vitest-environment jsdom
/** What the panel is made of (src/city/pages.tsx, lines.tsx, words.ts): given as data, drawn the same for every city. */
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Lines } from "../src/city/lines";
import { Blocks, Events, Pages, Rows, TABS, type Page } from "../src/city/pages";
import type { Block, Content, PersonPage, PlacePage, Ref, Use } from "../src/city/types";
import { allFloors, clock, has, people, plain, time } from "../src/city/words";

afterEach(cleanup);
const all = (css: string, at: ParentNode = document) => [...at.querySelectorAll<HTMLElement>(css)];
const words = (e: Element) => (e.textContent ?? "").replace(/\s+/g, " ").trim();
const buttons = (at?: ParentNode) => all("button", at).map(words);
const press = (name: string) => fireEvent.click(all("button").find((b) => words(b) === name)!);
const hands = (more: Partial<Use> = {}) => {
  const gone: Ref[] = [];
  const use: Use = {
    ...{ busy: false, drawn: true, send: async () => true, go: (to: Ref) => void gone.push(to), ride: () => {} },
    ...more,
  };
  return { use, gone };
};

describe("numbers over the days", () => {
  const days = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
  const line = (values: number[], more = {}) => ({ name: "Loaves", values, ...more });
  const said = () => all("figcaption").map((e) => [...e.children].map(words));
  const points = () => all("polyline")[0].getAttribute("points")!.split(" ").map((p) => p.split(",").map(Number));
  it("one day is no line yet", () => {
    render(<Lines days={[1]} lines={[line([5])]} />);
    expect(document.body.textContent).toContain("once the city has lived two days");
    expect(all("svg")).toEqual([]);
  });
  it("say the last day's number, out of how many, with its unit", () => {
    render(<Lines days={days(3)} lines={[line([1, 2, 1234], { of: [5, 5, 2000] }), { name: "Contentment", values: [1, 2, 70], unit: "%" }]} />);
    expect(said()).toEqual([["Loaves", "1,234 of 2,000", "day 3"], ["Contentment", "70%", "day 3"]]);
  });
  it("half as high is half as much, and nothing is the ground", () => {
    render(<Lines days={days(3)} lines={[line([0, 50, 100])]} />);
    const [[x0, y0], [x1, y1], [x2, y2]] = points();
    expect(y0 - y1).toBeCloseTo((y0 - y2) / 2, 6);
    expect(x1 - x0).toBeCloseTo(x2 - x1, 6);
    expect(y0).toBeGreaterThan(y2);
    cleanup();
    render(<Lines days={days(2)} lines={[line([0, 0])]} />);
    expect(points().map((p) => p[1])).toEqual([y0, y0]);
  });
  it("the keys and the pointer go through the days, and away from it the last one is told again", () => {
    render(<Lines days={days(4)} lines={[line([1, 2, 3, 4])]} />);
    const [svg] = all("svg");
    const key = (k: string) => (fireEvent.keyDown(svg, { key: k }), svg.getAttribute("aria-valuetext"));
    expect(svg.getAttribute("aria-valuenow")).toBe("4");
    expect(key("ArrowRight")).toBe("Day 4: 4");
    expect([key("ArrowLeft"), key("ArrowLeft"), key("ArrowLeft"), key("ArrowLeft")]).toEqual(["Day 3: 3", "Day 2: 2", "Day 1: 1", "Day 1: 1"]);
    fireEvent.blur(svg);
    expect(said()[0]).toEqual(["Loaves", "4", "day 4"]);
    svg.getBoundingClientRect = () => ({ left: 100, width: 300 }) as DOMRect;
    const point = (x: number) => (fireEvent(svg, new MouseEvent("pointermove", { bubbles: true, clientX: x })), said()[0][2]);
    expect([point(0), point(210), point(999)]).toEqual(["day 1", "day 2", "day 4"]);
    expect(all(".cv-cross")).toHaveLength(1);
    fireEvent.pointerOut(svg); // React hears of leaving by this
    expect(all(".cv-cross")).toEqual([]);
  });
  it("a city put back has fewer days than there were", () => {
    const v = render(<Lines days={days(6)} lines={[line([1, 2, 3, 4, 5, 6])]} />);
    fireEvent.keyDown(all("svg")[0], { key: "ArrowLeft" });
    v.rerender(<Lines days={days(2)} lines={[line([7, 8])]} />);
    expect(said()[0]).toEqual(["Loaves", "8", "day 2"]);
  });
  it("draws the last 60 days, and the table has the same ones, the newest first", () => {
    const n = 75;
    render(<Lines days={days(n)} lines={[line(days(n).map((d) => d * 10), { of: days(n).map((d) => d * 20) })]} />);
    expect(points()).toHaveLength(60);
    const rows = all("tbody tr").map((r) => [...r.children].map(words));
    expect(rows).toHaveLength(60);
    expect(rows[0]).toEqual(["75", "750 of 1,500"]);
    expect(rows[59]).toEqual(["16", "160 of 320"]);
    expect(all("thead th").map(words)).toEqual(["Day", "Loaves"]);
  });
});

describe("what a page is made of", () => {
  const draw = (b: Partial<Block>, use = hands().use) => {
    cleanup();
    render(<Blocks blocks={[{ key: "b", title: "Wares", ...b }]} use={use} />);
    return words(document.body);
  };
  it("what isn't given isn't drawn", () => {
    expect(draw({})).toBe("Wares");
    expect(all("p, ul, dl, svg, .cv-stats, .cv-cards")).toEqual([]);
  });
  it("says that there is nothing only when there is nothing", () => {
    const empty = "Nothing yet.";
    for (const b of [{}, { rows: [] }, { events: [] }, { talks: [] }, { rows: [], stats: [], facts: [] }]) expect(draw({ ...b, empty })).toBe("WaresNothing yet.");
    for (const b of [{ text: "Bread." }, { rows: [{ key: "a", name: "A" }] }, { body: <i>x</i> }, { stats: [[0, "Tea"]] as Block["stats"] }]) expect(draw({ ...b, empty })).not.toContain(empty);
    expect(draw({ empty, note: "Come later." })).toBe("WaresNothing yet.Come later.");
  });
  it("nought is a number like any other", () => {
    expect(draw({ stats: [[0, "Tea"]], facts: [["Oil", 0]] })).toBe("Wares0TeaOil0");
    draw({ rows: [{ key: "a", name: "The harbour", side: 0, line: 0 }] });
    expect(all(".cv-side").map(words)).toEqual(["0"]);
    expect(all(".tv-grow > span").map(words)).toEqual(["0"]);
  });
  it("a folded part shows its title until it is pressed", () => {
    draw({ folded: true, text: "Inside." });
    expect(all("details:not([open]) > summary").map(words)).toEqual(["Wares"]);
    expect(all("section")).toEqual([]);
  });
  it("a row that leads somewhere is a button, and one that doesn't isn't", () => {
    const { use, gone } = hands();
    const go = { to: "person", id: "ada" } as const;
    render(<Rows rows={[{ key: "a", name: "Ada", line: "a baker", side: "Works here", go, title: "since May" }, { key: "b", name: "A cat", title: "asleep" }]} use={use} />);
    expect(buttons()).toEqual(["Adaa bakerWorks here"]);
    expect(all("[title]").map((e) => e.title)).toEqual(["since May", "asleep"]);
    fireEvent.click(all("button")[0]);
    expect(gone).toEqual([go]);
  });
  it("an event says when, where and who, and only those with a page are names to press", () => {
    const { use, gone } = hands();
    render(
      <Events
        list={[
          { id: 1, hour: 26.5, text: "They met.", place: { id: "mill", name: "The Mill" }, who: [{ id: "ada", name: "Ada" }, { name: "a stranger" }], mark: "Together", changes: ["Water: 1 to 2"] },
          { id: 2, hour: 27, text: "It rained." },
        ]}
        use={use}
      />,
    );
    expect(all(".cv-card").map(words)).toEqual(["Day 2, 02:30The MillAdaa strangerThey met.TogetherWater: 1 to 2", "Day 2, 03:00It rained."]);
    expect(buttons()).toEqual(["The Mill", "Ada"]);
    press("The Mill");
    press("Ada");
    expect(gone).toEqual([{ to: "place", id: "mill" }, { to: "person", id: "ada" }]);
  });
  it("a talk can be played only where there is a drawing that can", () => {
    const talks: Block["talks"] = [{ id: 1, hour: 3, place: { id: "mill", name: "The Mill" }, lines: [{ who: "a", name: "Ada Quill", text: "Wind.", agent: true }, { who: "b", name: "Tam", text: "Aye.", note: "a set answer" }] }];
    const play = vi.fn();
    expect(draw({ talks }, hands({ play }).use)).toBe("WaresDay 1, 03:00, The MillPlay in the cityAda: Wind.Tam: Aye. (a set answer)");
    expect(all(".cv-agent").map(words)).toEqual(["Ada: Wind."]);
    press("Play in the city");
    expect(play).toHaveBeenCalledWith("mill", talks[0].lines);
    expect(draw({ talks }, hands({ play, drawn: false }).use)).not.toContain("Play in");
    expect(draw({ talks }, hands().use)).not.toContain("Play in");
  });
});

describe("the pages", () => {
  const PLACE: PlacePage = { id: "mill", name: "The Mill" };
  const PERSON: PersonPage = { id: "ada", name: "Ada", facts: [] };
  type C = Content<null, null>;
  const show = (page: Page, c: Partial<C> = {}, more: object = {}, use = hands()) => {
    cleanup();
    const content = {
      ...{ glance: () => ({}), tryWords: "bakery", find: () => [], name: (_: null, id: string) => id, landmarks: () => [] },
      places: () => ({ about: "All of it.", blocks: [] }),
      ...{ place: () => PLACE, people: () => [{ key: "p", title: "Everybody" }], person: () => PERSON, city: () => [], news: () => ({ city: [], you: [] }) },
      ...c,
    } as C;
    const act = vi.fn(async () => true);
    render(
      <Pages {...{ content, s: null, inside: null, page, use: use.use, tour: false, hasInside: () => true, open: "", lost: false, words: "", look: () => {}, act, ...more }} />,
    );
    return { act, text: words(document.body), gone: use.gone };
  };
  it("the tabs are these five in every city", () => {
    expect(TABS.map((x) => x[1])).toEqual(["Places", "People", "City", "News", "Chat"]);
  });
  it("a place of which nothing is known but its name", () => {
    expect(show({ tab: "places", id: "mill" }).text).toBe("All placesThe Mill See Inside");
    expect(show({ tab: "places", id: "mill" }, {}, { open: "mill" }).text).toBe("All placesThe Mill");
  });
  it("nobody is there, or it wasn't said who, or it isn't known yet: three different things", () => {
    const at = { tab: "places", id: "mill" } as const;
    expect(show(at).text).not.toContain("Who is here");
    expect(show(at, { place: () => ({ ...PLACE, people: [] }) }).text).toContain("Who is hereNobody right now.");
    cleanup();
    // others are there, only nobody by name: then it doesn't say that there is nobody
    const some = show(at, { place: () => ({ ...PLACE, people: [], more: "About 40 others are at work here." }) }).text;
    expect(some).toContain("Who is hereAbout 40 others are at work here.");
    expect(some).not.toContain("Nobody right now");
    expect(show(at, {}, { lost: true }).text).toContain("Who is hereThe city didn't say who is here. Trying again.");
    expect(show(at, { place: () => ({ ...PLACE, past: [] }) }).text).toContain("What happened hereNothing yet.");
  });
  it("a place, a part or a person that is gone shows the list they were in", () => {
    expect(show({ tab: "places", id: "x" }, { place: () => null }).text).toContain("All of it.");
    expect(show({ tab: "places", id: "x", part: true }, { part: () => null }).text).toContain("All of it.");
    expect(show({ tab: "places", id: "x", part: true }).text).toContain("All of it."); // a city without parts
    expect(show({ tab: "people", id: "x" }, { person: () => null }).text).toBe("Everybody");
  });
  it("a person's page, and the way back to all", () => {
    const at = { tab: "people", id: "ada" } as const;
    expect(show(at).text).toBe("All peopleAda");
    const v = show(at, { person: () => ({ ...PERSON, kind: "baker", now: "Bakes.", facts: [["Wants", "rest"]], past: [], places: [{ key: "a", name: "The Mill", go: { to: "place", id: "mill" } }] }) });
    expect(v.text).toBe("All peopleAda bakerBakes.The MillWantsrestTodayNothing yet today.");
    press("The Mill");
    press("All people");
    expect(v.gone).toEqual([{ to: "place", id: "mill" }, { to: "tab", id: "people" }]);
  });
  it("with one thing to give there is nothing to choose, and it goes along", async () => {
    const acts = [{ id: "sell", name: "Sell", what: "It.", items: ["rope"] }, { id: "ring", name: "Ring", what: "The bell." }];
    const v = show({ tab: "places", id: "mill" }, { place: () => ({ ...PLACE, acts }) });
    expect(all("select")).toEqual([]);
    press("Sell");
    press("Ring");
    expect(v.act.mock.calls).toEqual([["mill", "sell", "rope"], ["mill", "ring", ""]]);
  });
  it("while something is on its way nothing else is sent", () => {
    const acts = [{ id: "ring", name: "Ring", what: "The bell." }];
    const v = show({ tab: "places", id: "mill" }, { place: () => ({ ...PLACE, acts }) }, {}, hands({ busy: true }));
    press("Ring");
    expect(v.act).not.toHaveBeenCalled();
    const wait = vi.fn();
    show({ tab: "city", id: null }, {}, { wait }, hands({ busy: true }));
    press("1 day");
    expect(wait).not.toHaveBeenCalled();
  });
  it("an empty city says so", () => {
    expect(show({ tab: "news", id: null }).text).toContain("Nothing has happened yet.");
    expect(show({ tab: "news", id: null }).text).not.toContain("Begin again"); // it can't be put back
    expect(show({ tab: "city", id: null }).text).toBe("");
  });
});

describe("the words every city says the same way", () => {
  it("the hour of the city and of the light", () => {
    expect([2, 3, 14].map(allFloors)).toEqual(["both floors", "all 3 floors", "all 14 floors"]);
    expect([0, 14.5, 23.99, 24, 38].map(clock)).toEqual(["Day 1, 00:00", "Day 1, 14:30", "Day 1, 23:59", "Day 2, 00:00", "Day 2, 14:00"]);
    expect([0, 6.5, 18.75, 23.999, 24, -1].map(time)).toEqual(["00:00", "06:30", "18:45", "00:00", "00:00", "23:00"]);
    expect([0, 1, 1700].map(people)).toEqual(["0 people", "1 person", "1,700 people"]);
  });
  it("a search knows no case, accents or signs", () => {
    expect(plain("  Café O'Hara, No. 7! ")).toBe("cafe ohara no 7");
    expect(has("CAFE ohara", "Café O'Hara")).toBe(true);
    expect(has("ohara baker", "Café O'Hara", undefined, "a bakery")).toBe(true); // each word somewhere
    expect(has("ohara smith", "Café O'Hara", "a bakery")).toBe(false);
  });
  it("signs alone are no word, so they find nothing", () => {
    expect(has("?", "The Mill")).toBe(false);
    expect(has("...", "")).toBe(false);
  });
});
