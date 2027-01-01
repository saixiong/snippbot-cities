// @vitest-environment jsdom
/**
 * Labyrinth's page. 1: after a ride on a wide screen the panel took no click and no
 * key: the ride closed the sheet and the closed sheet was inert, though over 900 px the panel stays in view. Now only a
 * narrow screen's closed sheet is inert, and only there does a ride close it. Shown to fail with the wide screen made
 * to count as narrow (the old rule, inert whenever the sheet is closed).
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { fakeLabyrinth } from "../dev/labyrinth-fake";
import type { LabyScene } from "../src/laby/page/scene";
import { LabyView } from "../src/laby/page/LabyView";

const nothing = () => {};
let calls: unknown[][] = [];
const rec = (name: string) => (...a: unknown[]) => void calls.push([name, ...a]);
const pretend = (): LabyScene =>
  ({
    ready: Promise.resolve(), hour: rec("hour"), fly: rec("fly"), overview: nothing, inside: () => true, level: nothing, exterior: nothing,
    ride: nothing, near: () => [], names: () => [{ id: "home-7", name: "Slowring Hollow", kind: "bole" }], floors: () => [], closed: nothing,
    ear: () => ({ district: "", note: 0, night: 0, kindle: 0, water: 0 }), fps: () => 60, dispose: nothing,
    zoom: nothing, turn: nothing, weather: rec("weather"), calm: nothing,
    back: () => true, camera: () => ({ eye: [0, 0, 1], to: [0, 0, 0], lens: 1 }), seen: () => ({ what: "city" as const, id: "", floor: "all" as const, floors: [], from: null }),
  }) as LabyScene;
const called = (name: string) => calls.filter((c) => c[0] === name);
const screenOf = (narrow: boolean) =>
  vi.stubGlobal("matchMedia", (q: string) => ({
    matches: q.includes("max-width") ? narrow : false,
    media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
  }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  calls = [];
});
const rideOnce = async (narrow: boolean) => {
  screenOf(narrow);
  render(<LabyView client={fakeLabyrinth({ hour: 11 })} mount={pretend} />);
  await screen.findByText(/day 2/);
  fireEvent.click(screen.getByRole("button", { name: "Velamoth" }));
  return screen.getByRole("complementary", { name: "About the city" });
};

test("after a ride on a wide screen the panel still takes clicks and keys", async () => {
  const panel = await rideOnce(false);
  expect(panel.hasAttribute("inert")).toBe(false);
});
test("on a narrow screen a ride closes the sheet, out of view and out of reach (planted: the old rule on a wide screen)", async () => {
  const panel = await rideOnce(true);
  expect(panel.hasAttribute("inert")).toBe(true);
});

// the city's own mood (state.mood) reaches the drawing, not only an ordered one
test("the city's own rain is drawn (planted: only the ordered mood)", async () => {
  const client = fakeLabyrinth({ hour: 11 });
  const real = client.state.bind(client);
  client.state = async () => ({ ...(await real()), mood: "rain" as const });
  render(<LabyView client={client} mount={pretend} />);
  await screen.findByText(/day 2/);
  await waitFor(() => expect(called("weather").some((c) => c[1] === "rain")).toBe(true));
  // the ordered mood alone, as before, is none here
  expect((await client.state()).made.mood).toBeNull();
});

// Play goes on from the hour shown; Pause stays there
test("Play goes on from the city's hour shown, not from 11 (planted: the hour Play began from before)", async () => {
  render(<LabyView client={fakeLabyrinth({ hour: 15 })} mount={pretend} />);
  await screen.findByText(/day 2/);
  // the picture shows the city's hour first (before the state comes it shows 11)
  await waitFor(() => expect(called("hour").some((c) => (c[1] as number) >= 15)).toBe(true));
  calls = [];
  fireEvent.click(screen.getByRole("button", { name: "Play" }));
  await waitFor(() => expect(called("hour").length).toBeGreaterThan(1));
  const first = called("hour")[0][1] as number;
  expect(first).toBeGreaterThan(14.9);
  expect(first).toBeLessThan(15.5);
  fireEvent.click(screen.getByRole("button", { name: "Pause" }));
  const lastHour = () => called("hour")[called("hour").length - 1][1] as number;
  const paused = lastHour();
  await new Promise((r) => setTimeout(r, 200));
  expect(Math.abs(lastHour() - paused)).toBeLessThan(0.01);
});

// wait, run and reset say why they failed; an older order's answer after a newer one's is not shown
test("a failed wait says so, and a late answer to an older order is left out", async () => {
  const client = fakeLabyrinth({ hour: 11 });
  render(<LabyView client={client} mount={pretend} initialTab="city" />);
  await screen.findByText(/day 2/);
  client.wait = () => Promise.reject(new Error("The city's clock is held."));
  fireEvent.click(await screen.findByRole("button", { name: "Wait 1 h" }));
  await screen.findByText("The city's clock is held.");
  // two orders: the first answers after the second
  let first: (v: unknown) => void = () => {};
  const real = client.change.bind(client);
  let n = 0;
  client.change = async (o) => (++n === 1 ? new Promise((r) => (first = r)).then(() => real(o)).then((a) => ({ ...a, text: "first" })) : { ...(await real(o)), text: "second" });
  fireEvent.click(screen.getByRole("tab", { name: "Glim" }));
  const mood = screen.getByRole("combobox", { name: "Mood of the forest" });
  fireEvent.change(mood, { target: { value: "rain" } });
  fireEvent.change(mood, { target: { value: "mist" } });
  await screen.findByText("second");
  await act(async () => first(undefined));
  await new Promise((r) => setTimeout(r, 50));
  expect(screen.queryByText("first")).toBeNull();
  expect(screen.queryByText("second")).not.toBeNull();
});

// who is out is not among who is here; the card says whose hour it tells of
test("who is out isn't listed as here, and the card says it tells of the city's hour when the picture shows another", async () => {
  const client = fakeLabyrinth({ hour: 11 });
  const realInside = client.inside.bind(client);
  client.inside = async (id) => {
    const x = await realInside(id);
    return { ...x, people: [...(x.people ?? []), { name: "Wend Away", age: "grown", does: "out at the market", floor: 0, out: true }] };
  };
  render(<LabyView client={client} mount={pretend} />);
  await screen.findByText(/day 2/);
  fireEvent.click(screen.getByRole("button", { name: "The Kitchen of a Hundred Hands" }));
  await screen.findByText("Who is here");
  expect(screen.queryByText("Wend Away")).toBeNull();
  fireEvent.change(screen.getByRole("slider", { name: "Hour of the picture" }), { target: { value: "21" } });
  await screen.findByText(/Told as at the city's hour, 11:00; the picture shows 21:00/);
});

// the Kindling closes the old card; the place already picked, chosen again from the panel, flies back
test("Kindling closes the card, and choosing the picked place again from the panel flies back to it", async () => {
  render(<LabyView client={fakeLabyrinth({ hour: 11 })} mount={pretend} />);
  await screen.findByText(/day 2/);
  // a person's place chosen from the People tab, then chosen again: the eye goes back to it
  fireEvent.click(screen.getByRole("tab", { name: "People" }));
  fireEvent.click(screen.getByRole("button", { name: "Mabbet Loud Ladle" }));
  await screen.findByRole("heading", { level: 2 });
  const flown = called("fly").length;
  fireEvent.click(screen.getByRole("tab", { name: "People" }));
  fireEvent.click(screen.getByRole("button", { name: "Mabbet Loud Ladle" }));
  expect(called("fly").length).toBe(flown + 1);
  fireEvent.click(screen.getByRole("button", { name: "Kindling" }));
  await waitFor(() => expect(screen.queryByRole("heading", { level: 2 })).toBeNull());
});
