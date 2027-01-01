// @vitest-environment jsdom
/** Labyrinth's page with a made-up client and a pretend drawing: what it shows, what it asks the drawing, what it sends. */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test } from "vitest";
import { fakeLabyrinth } from "../dev/labyrinth-fake";
import type { LabyScene, SceneOpts } from "../src/laby/page/scene";
import { LabyView } from "../src/laby/page/LabyView";

let calls: unknown[][] = [];
let opts: SceneOpts = {};
const pretend = (_: HTMLCanvasElement, o: SceneOpts): LabyScene => {
  opts = o;
  const rec =
    (name: string, back?: unknown) =>
    (...a: unknown[]) => {
      // Like a call that is queued until the drawing is ready, each gives something back that the page must ignore.
      const n = calls.push([name, ...a]);
      return back ?? n;
    };
  return {
    ready: Promise.resolve(),
    hour: rec("hour"),
    fly: rec("fly"),
    overview: rec("overview"),
    inside: rec("inside", true) as (id: string) => boolean,
    level: rec("level"),
    exterior: rec("exterior"),
    ride: rec("ride"),
    near: () => ["The Still Heart"],
    names: () => [
      { id: "home-7", name: "Slowring Hollow", kind: "bole" },
      { id: "kitchen", name: "The Kitchen of a Hundred Hands", kind: "station" },
    ],
    floors: (id) => id === "heart" ? [{ use: "hall", y: 0 }] : [],
    closed: rec("closed"),
    ear: () => ({ district: "Song", note: 329.63, night: 0, kindle: 0, water: 0 }),
    fps: () => 60,
    dispose: rec("dispose"),
    zoom: rec("zoom"),
    turn: rec("turn"),
    back: rec("back", true) as () => boolean,
    camera: () => ({ eye: [0, 0, 1], to: [0, 0, 0], lens: 1 }),
    seen: () => ({ what: "city", id: "", floor: "all", floors: [], from: null }),
    weather: rec("weather"),
    calm: rec("calm"),
  };
};
const called = (name: string) => calls.filter((c) => c[0] === name);
const last = <T,>(list: T[]): T | undefined => list[list.length - 1];
/** a call of hour() that shows the city's whole hour `h`, or a little after it (the page's clock goes on between two) */
const atCity = (c: unknown[] | undefined, h: number) => !!c && c[0] === "hour" && (c[1] as number) >= h && (c[1] as number) < h + 0.1;

beforeEach(() => {
  calls = [];
});
afterEach(cleanup);

async function page(tab?: "here" | "glim" | "city" | "people" | "chat") {
  const client = fakeLabyrinth({ hour: 11 });
  render(<LabyView client={client} mount={pretend} initialTab={tab} />);
  await screen.findByText(/day 2/);
  return client;
}

test("it shows the city's name, clock and places, and draws the hour of the city", async () => {
  await page();
  expect(screen.getByText("Labyrinth", { selector: "strong" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "The Kitchen of a Hundred Hands" })).toBeTruthy();
  // the city's hour, gone on at the city's pace since it was told (an hour a minute: a few seconds are under 0.1 h)
  await waitFor(() => expect(atCity(last(called("hour")), 11)).toBe(true));
});

test("a place is flown to, seen inside floor by floor, and left by Exterior and Back to the city", async () => {
  await page();
  fireEvent.click(screen.getByRole("button", { name: "The Kitchen of a Hundred Hands" }));
  expect(last(called("fly"))).toEqual(["fly", "kitchen"]);
  expect(await screen.findByRole("heading", { name: "The Kitchen of a Hundred Hands" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "See Inside" }));
  expect(last(called("inside"))).toEqual(["inside", "kitchen"]);
  const levels = await screen.findByRole("navigation", { name: "Levels" });
  fireEvent.click(within(levels).getByRole("button", { name: "2: kitchen" }));
  expect(last(called("level"))).toEqual(["level", 1]);
  fireEvent.click(within(levels).getByRole("button", { name: "All floors" }));
  expect(last(called("level"))).toEqual(["level", "all"]);
  fireEvent.click(screen.getByRole("button", { name: "Exterior" }));
  expect(called("exterior")).toHaveLength(1);
  expect(screen.queryByRole("navigation", { name: "Levels" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Back to the city" }));
  expect(called("back")).toHaveLength(1);
  expect(screen.queryByRole("button", { name: "Back to the city" })).toBeNull();
  expect(screen.queryByRole("heading", { name: "The Kitchen of a Hundred Hands" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Whole city" }));
  expect(called("overview")).toHaveLength(1);
});

test("hovering shows a name with See Inside, and a click on the picture is inside at once", async () => {
  await page();
  act(() => opts.onHover?.({ id: "loop", name: "Loop", x: 100, y: 80 }));
  expect(screen.getByRole("tooltip").textContent).toBe("Loop");
  act(() => opts.onHover?.({ id: "heart", name: "The Still Heart", x: 100, y: 80 }));
  expect(screen.getByRole("tooltip").textContent).toBe("The Still HeartSee Inside");
  // the drawing opened it itself: the page tells of it, flies nowhere and asks for no second press
  act(() => opts.onPick?.("heart", true));
  expect(called("fly")).toHaveLength(0);
  expect(await screen.findByRole("heading", { name: "The Still Heart" })).toBeTruthy();
  expect((screen.getByRole("button", { name: "See Inside" }) as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByRole("button", { name: "Exterior" }) as HTMLButtonElement).disabled).toBe(false);
  act(() => opts.onHover?.(null));
  expect(screen.queryByRole("tooltip")).toBeNull();
});

test("the view has every city's six buttons, and Escape goes back from anywhere on the page", async () => {
  await page();
  for (const [name, what, by] of [
    ["Zoom in", "zoom", [1 / 1.35]], ["Zoom out", "zoom", [1.35]], ["Turn left", "turn", [-0.22, 0]], ["Turn right", "turn", [0.22, 0]],
    ["Look from higher", "turn", [0, 0.15]], ["Look from lower", "turn", [0, -0.15]],
  ] as const) {
    fireEvent.click(screen.getByRole("button", { name }));
    expect(last(called(what))).toEqual([what, ...by]);
  }
  fireEvent.keyDown(screen.getByRole("button", { name: "Kindling" }), { key: "Escape" });
  expect(called("back")).toHaveLength(1);
});

test("somebody who was pressed says who they are, until the camera leaves them", async () => {
  await page();
  act(() => opts.onTell?.("A Reed weaver. Carries cloth to the Moonmarket", 200, 120));
  expect(screen.getByRole("tooltip").textContent).toBe("A Reed weaver. Carries cloth to the Moonmarket");
  act(() => opts.onTell?.(null, 0, 0));
  expect(screen.queryByRole("tooltip")).toBeNull();
});

test("the time control moves the picture, and Kindling jumps to just before it and plays", async () => {
  await page();
  fireEvent.change(screen.getByRole("slider", { name: "Hour of the picture" }), { target: { value: "21.5" } });
  await waitFor(() => expect(last(called("hour"))).toEqual(["hour", 21.5]));
  fireEvent.click(screen.getByRole("button", { name: "Kindling" }));
  await waitFor(() => {
    const h = last(called("hour"))![1] as number;
    expect(h).toBeGreaterThan(17.9);
    expect(h).toBeLessThan(18.35);
  });
  expect(screen.getByRole("button", { name: "Pause" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Now" }));
  // the city's hour, gone on at the city's pace since it was told (an hour a minute: a few seconds are under 0.1 h)
  await waitFor(() => expect(atCity(last(called("hour")), 11)).toBe(true));
});

test("rides start from the menu, and a ride can be left", async () => {
  await page();
  fireEvent.click(screen.getByRole("button", { name: "The Long Laugh", hidden: true }));
  expect(last(called("ride"))).toEqual(["ride", "laugh"]);
  act(() => opts.onRide?.("laugh"));
  fireEvent.click(screen.getByRole("button", { name: "Leave the ride: The Long Laugh" }));
  expect(last(called("ride"))).toEqual(["ride", null]);
  fireEvent.click(screen.getByRole("button", { name: "Get lost", hidden: true }));
  expect(last(called("ride"))).toEqual(["ride", "wick"]);
  act(() => opts.onArrive?.("wrong"));
  expect(last(called("fly"))).toEqual(["fly", "wrong"]);
});

test("the night gondola sets the picture to night", async () => {
  await page();
  act(() => opts.onWantHour?.(22));
  await waitFor(() => expect(last(called("hour"))).toEqual(["hour", 22]));
});

test("closing and opening a link of the loop from the Glim tab", async () => {
  const client = await page("glim");
  const row = screen.getByText("The dusk arm").closest("li")!;
  fireEvent.click(within(row).getByRole("button", { name: "Close" }));
  await waitFor(() => expect(client.closed.has("dusk")).toBe(true));
  await waitFor(() => expect(last(called("closed"))).toEqual(["closed", ["dusk"]]));
  expect(screen.getByText(/Done: close/)).toBeTruthy();
  fireEvent.click(within(screen.getByText("The dusk arm").closest("li")!).getByRole("button", { name: "Open" }));
  await waitFor(() => expect(client.closed.has("dusk")).toBe(false));
});

test("a place's actions tie and untie knots, and refusals are shown", async () => {
  const client = await page();
  fireEvent.click(screen.getByRole("button", { name: "The Kitchen of a Hundred Hands" }));
  fireEvent.click(await screen.findByRole("button", { name: "stir" }));
  expect(await screen.findByText(/Your cord is bare/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "eat" }));
  await waitFor(() => expect(client.owes).toBe(1));
});

test("the chat changes the city and takes the view somewhere", async () => {
  const client = await page("chat");
  const box = await screen.findByRole("textbox", { name: "Message to the guide" });
  fireEvent.change(box, { target: { value: "close the kitchen" } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  await waitFor(() => expect(client.closed.has("kitchen")).toBe(true));
  expect(await screen.findAllByText(/Done: close/)).toBeTruthy();
  fireEvent.change(box, { target: { value: "show me the Kindling" } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  await waitFor(() => {
    const h = last(called("hour"))![1] as number;
    expect(h).toBeGreaterThan(17.9);
  });
  fireEvent.change(box, { target: { value: "take me to the kitchen" } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  await waitFor(() => expect(last(called("fly"))).toEqual(["fly", "kitchen"]));
});

test("the people tab flies to where a citizen is", async () => {
  await page("people");
  fireEvent.click(screen.getByRole("button", { name: "Mabbet Loud Ladle" }));
  expect(last(called("fly"))).toEqual(["fly", "kitchen"]);
});

test("the drawing is let go when the page goes", async () => {
  await page();
  cleanup();
  expect(called("dispose")).toHaveLength(1);
});

test("the places are grouped by part of the city, and a search finds homes as well", async () => {
  await page();
  expect(screen.getByText("The way of the glim")).toBeTruthy();
  expect(screen.getByText("The Great Caps")).toBeTruthy();
  fireEvent.change(screen.getByRole("searchbox", { name: "Find a place or home" }), { target: { value: "slowring" } });
  fireEvent.click(await screen.findByRole("button", { name: "Slowring Hollow" }));
  expect(last(called("fly"))).toEqual(["fly", "home-7"]);
});

test("Exterior and a new beginning go back to the first view of the whole city", async () => {
  await page("city");
  fireEvent.click(screen.getByRole("button", { name: "Begin again" }));
  await waitFor(() => expect(called("overview")).toHaveLength(1));
});
