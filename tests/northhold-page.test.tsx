// @vitest-environment jsdom
/** Northhold's page with a made-up city and a pretend drawing: what it shows, and what it asks of each. */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { fakeHold } from "../dev/northhold-fake";
import { HoldView, whatIs, type Mount } from "../src/hold/page/HoldView";
import { BUILDINGS } from "../src/hold/register";
import type { Screen, ScreenEvents, View } from "../src/hold/page/world";

class Nothing {
  observe() {}
  disconnect() {}
}
beforeEach(() => {
  vi.stubGlobal("ResizeObserver", Nothing);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** A drawing that writes down what is asked of it, and tells the page of its views as the real one does. */
function pretend() {
  const calls: unknown[][] = [];
  let events: ScreenEvents | null = null;
  let view: View = { what: "city", id: "", floor: "all", level: null, from: null };
  const tell = (v: Partial<View>) => events?.onView((view = { ...view, ...v }));
  const s: Screen = {
    real: false,
    moving: false,
    fps: 60,
    focus: (id) => (calls.push(["focus", id]), tell({ what: "outside", id })),
    show: (id, floor) => (calls.push(["show", id, floor]), tell({ what: "inside", id, floor })),
    exterior: () => (calls.push(["exterior"]), tell({ what: "outside", floor: "all" })),
    level: (t) => (calls.push(["level", t]), tell({ what: "city", id: "", level: t })),
    hour: (h) => void calls.push(["hour", h]),
    weather: (w) => void calls.push(["weather", w]),
    trolley: (on) => void calls.push(["trolley", on]),
    ride: (k) => (calls.push(["ride", k]), tell({ from: k })),
    back: () => (calls.push(["back"]), tell({ what: "city", id: "", floor: "all", from: null }), true),
    zoomBy: (by) => void calls.push(["zoom", by]),
    turnBy: (a) => void calls.push(["turn", a]),
    tiltBy: (a) => void calls.push(["tilt", a]),
    camera: () => ({ eye: [0, 0, 0], to: [0, 0, 0], lens: 1 }),
    topAt: () => [10, 10],
    seen: () => ({ what: view.what, id: view.id, floor: view.floor, near: ["market"], light: 10, level: view.level, from: view.from, floors: [] }),
    shot: () => "",
    destroy: () => void calls.push(["destroy"]),
  };
  const mount: Mount = async (_c, on) => ((events = on), s);
  return { calls, mount, hover: (id: string | null) => events!.onHover(id, 10, 10), pick: (id: string) => (s.show(id, "all"), events!.onPick(id)), tell: (words: string | null) => events!.onTell?.(words, 10, 10) };
}

test("the clock, the weather outside and the warmth inside are shown", async () => {
  const p = pretend();
  render(<HoldView client={fakeHold()} mount={p.mount} />);
  expect(await screen.findByText(/day 2, 10:00 · snow outside · mild inside/)).toBeTruthy();
  await waitFor(() => expect(p.calls).toContainEqual(["hour", 10]));
  expect(p.calls).toContainEqual(["weather", "snow"]);
});

test("hovering names the building and offers the way in, a click opens it at once, with its card", async () => {
  const p = pretend();
  const client = fakeHold();
  render(<HoldView client={client} mount={p.mount} />);
  await screen.findByText(/day 2/);
  p.hover("market");
  expect((await screen.findByRole("tooltip")).textContent).toBe("Meltwater MarketSee Inside");
  p.pick("foot-12-m40");
  // Its inside is there without another press, and the page doesn't fly to its outside first.
  expect(await screen.findByRole("button", { name: "Exterior" })).toBeTruthy();
  expect(p.calls).not.toContainEqual(["focus", "foot-12-m40"]);
  const card = await screen.findByRole("complementary", { name: "Bakery in Northfoot" });
  await within(card).findByText(/Bera Kettle/);
  expect(client.calls).toContainEqual(["inside", "foot-12-m40"]);
});

test("See Inside opens all floors, a floor, and Exterior goes back out", async () => {
  const p = pretend();
  render(<HoldView client={fakeHold()} mount={p.mount} />);
  await screen.findByText(/day 2/);
  p.pick("foot-12-m40");
  fireEvent.click(await screen.findByRole("button", { name: "Floor 2" }));
  expect(p.calls).toContainEqual(["show", "foot-12-m40", 1]);
  fireEvent.click(screen.getByRole("button", { name: "Exterior" }));
  expect(p.calls).toContainEqual(["exterior"]);
  const shows = p.calls.filter((c) => c[0] === "show").length;
  fireEvent.click(await screen.findByRole("button", { name: "See Inside" }));
  expect(p.calls.filter((c) => c[0] === "show").length).toBe(shows + 1);
  // And back to the city: nothing is chosen any more.
  fireEvent.click(await screen.findByRole("button", { name: "Back to the city" }));
  expect(p.calls).toContainEqual(["back"]);
  await waitFor(() => expect(screen.queryByRole("complementary")).toBeNull());
});

test("the buttons for the view, and somebody in the street who is pressed says who they are", async () => {
  const p = pretend();
  render(<HoldView client={fakeHold()} mount={p.mount} />);
  await screen.findByText(/day 2/);
  for (const name of ["Zoom in", "Zoom out", "Turn left", "Turn right"]) fireEvent.click(screen.getByRole("button", { name }));
  expect(p.calls.filter((c) => c[0] === "zoom" || c[0] === "turn")).toEqual([["zoom", 1 / 1.35], ["zoom", 1.35], ["turn", -0.22], ["turn", 0.22]]);
  p.tell("Bera: carries bread");
  expect((await screen.findByRole("tooltip")).textContent).toContain("Bera: carries bread");
  // A finger leaves the picture as it is lifted: the words stay. The camera going ends them.
  p.hover(null);
  await new Promise((r) => setTimeout(r, 30));
  expect(screen.getByRole("tooltip").textContent).toContain("Bera: carries bread");
  p.tell(null);
  await waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
});

test("Escape goes back from anywhere on the page", async () => {
  const p = pretend();
  render(<HoldView client={fakeHold()} mount={p.mount} />);
  await screen.findByText(/day 2/);
  p.pick("foot-12-m40");
  fireEvent.keyDown(await screen.findByRole("button", { name: "Exterior" }), { key: "Escape" });
  expect(p.calls).toContainEqual(["back"]);
});

test("the levels and the rides move the camera", async () => {
  const p = pretend();
  render(<HoldView client={fakeHold()} mount={p.mount} />);
  await screen.findByText(/day 2/);
  fireEvent.click(screen.getByRole("button", { name: "Northbod" }));
  expect(p.calls).toContainEqual(["level", 2]);
  expect(screen.getByRole("button", { name: "Northbod" }).getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "Whole city" }));
  expect(p.calls).toContainEqual(["level", null]);
  fireEvent.change(screen.getByRole("combobox", { name: "Ride" }), { target: { value: "boat" } });
  expect(p.calls).toContainEqual(["ride", "boat"]);
});

test("time can be paused, passed and jumped to Kingsnight", async () => {
  const client = fakeHold();
  render(<HoldView client={client} mount={pretend().mount} />);
  await screen.findByText(/day 2/);
  fireEvent.click(screen.getByRole("button", { name: "+6 h" }));
  await screen.findByText(/day 2, 16:00/);
  fireEvent.click(screen.getByRole("button", { name: "Kingsnight" }));
  await screen.findByText(/day 7, 18:00/);
  expect(client.calls).toContainEqual(["jump"]);
  expect(screen.getByRole("button", { name: "Kingsnight now" })).toHaveProperty("disabled", true);
  fireEvent.click(screen.getByRole("button", { name: "Pause" }));
  await screen.findByRole("button", { name: "Run" });
  expect(client.calls).toContainEqual(["run", false]);
});

test("a place's actions are sent with what it asks for", async () => {
  const client = fakeHold();
  const p = pretend();
  vi.stubGlobal("prompt", () => "more soup for Northfoot");
  render(<HoldView client={client} mount={p.mount} />);
  await screen.findByText(/day 2/);
  p.pick("castle");
  fireEvent.click(await screen.findByRole("button", { name: "Petition the court" }));
  await waitFor(() => expect(client.calls).toContainEqual(["act", "castle", "petition", "more soup for Northfoot"]));
  expect(await screen.findByRole("status")).toBeTruthy();
});

test("the chain can be cut and mended from the page", async () => {
  const client = fakeHold();
  render(<HoldView client={client} mount={pretend().mount} />);
  await screen.findByText(/day 2/);
  fireEvent.click(screen.getByRole("button", { name: "Chain" }));
  fireEvent.click(await screen.findByRole("button", { name: "Cut trolley" }));
  await screen.findByRole("button", { name: "Mend trolley" });
  expect(client.calls).toContainEqual(["change", { do: "shut", link: "trolley" }]);
});

test("the chat sends what is on the screen, and after a change the page looks again", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const client = fakeHold({ chat: true });
  render(<HoldView client={client} mount={pretend().mount} />);
  await screen.findByText(/day 2/);
  fireEvent.click(screen.getByRole("button", { name: "Chat" }));
  fireEvent.change(await screen.findByRole("textbox", { name: "Message" }), { target: { value: "shut the mines" } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  await screen.findByText("Shut: the mines are shut.");
  const sent = client.calls.find((c) => c[0] === "say")!;
  expect(sent[2]).toMatchObject({ what: "city", near: ["market"], light: 10 });
  vi.advanceTimersByTime(1000);
  await waitFor(() => expect(client.calls.some((c) => c[0] === "look")).toBe(true));
  vi.useRealTimers();
});

test("without a chat on the server the page says how to get one", async () => {
  render(<HoldView client={fakeHold()} mount={pretend().mount} />);
  await screen.findByText(/day 2/);
  fireEvent.click(screen.getByRole("button", { name: "Chat" }));
  expect(await screen.findByText(/No chat is set up/)).toBeTruthy();
});

test("the drawing is let go when the page goes", async () => {
  const p = pretend();
  const { unmount } = render(<HoldView client={fakeHold()} mount={p.mount} />);
  await screen.findByText(/day 2/);
  unmount();
  expect(p.calls).toContainEqual(["destroy"]);
});

test("the drawing is made once and kept while the city changes", async () => {
  const p = pretend();
  let made = 0;
  const once: Mount = async (c, on) => (made++, p.mount(c, on));
  const client = fakeHold();
  const { rerender } = render(<HoldView client={client} mount={once} onScreen={() => {}} />);
  await screen.findByText(/day 2/);
  for (let i = 0; i < 3; i++) rerender(<HoldView client={client} mount={once} onScreen={() => {}} />); // a parent that draws again
  for (const name of ["+1 h", "+6 h", "+1 day"]) {
    fireEvent.click(screen.getByRole("button", { name }));
    await screen.findByText(/day [23]/);
  }
  await waitFor(() => expect(p.calls.filter((c) => c[0] === "hour").length).toBeGreaterThan(2));
  expect(made).toBe(1);
  expect(p.calls).not.toContainEqual(["destroy"]);
});

/** What is wrong with the panel's first line: a building says in whole sentences what it is for. */
function whatFaults(id: string, text: string): string[] {
  const parts = text.split(". ").filter(Boolean);
  const out: string[] = [];
  if (!text.endsWith(".") && !text.endsWith("!") && !text.endsWith("?")) out.push(`${id}: no full stop: ${text}`);
  if (parts.length < 2) out.push(`${id}: says less than what it is and what it is for: ${text}`);
  for (const p of parts) if (!/^[A-Z]/.test(p) || p.split(" ").length < 2) out.push(`${id}: not a sentence: ${p}`);
  return out;
}
test("every building's panel says in whole sentences what it is and what it is for", () => {
  expect(BUILDINGS.length).toBeGreaterThan(650);
  const wrong = BUILDINGS.flatMap((b) => whatFaults(b.id, whatIs(b.id, undefined, "Northfoot")));
  expect(wrong.slice(0, 5)).toEqual([]);
  // Shown to fail on what the panel said before: the bare kind, and nothing for a building with no name.
  expect(whatFaults("x", "a hall").length).toBeGreaterThan(0);
  expect(whatFaults("x", "").length).toBeGreaterThan(0);
});
