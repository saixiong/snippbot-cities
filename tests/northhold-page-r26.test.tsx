// @vitest-environment jsdom
/**
 * Lane rules, audit r26: the page's own faults, each with a made-up city and a pretend drawing.
 * A5 a building can be found and flown to by keyboard; A9 the first hour is not lost when the state comes before the
 * drawing; A10 the card never shows the last building's words under the new name; A11 polls wait for each other and
 * never throw an action's answer away; A12 the light and the hour reach the drawing apart; A13 the chat reports with the
 * newest changes.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { fakeHold } from "../dev/northhold-fake";
import { HoldView, type Mount } from "../src/hold/page/HoldView";
import type { HoldClient, HoldInside, HoldState } from "../src/hold/page/types";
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
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function pretend(delay?: Promise<void>) {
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
    hour: (h, light) => void calls.push(["hour", h, light]),
    weather: (w) => void calls.push(["weather", w]),
    trolley: (on) => void calls.push(["trolley", on]),
    ride: (k) => (calls.push(["ride", k]), tell({ from: k })),
    back: () => (calls.push(["back"]), tell({ what: "city", id: "", floor: "all", from: null }), true),
    zoomBy: (by) => void calls.push(["zoom", by]),
    turnBy: (a) => void calls.push(["turn", a]),
    tiltBy: (a) => void calls.push(["tilt", a]),
    camera: () => ({ eye: [0, 0, 0], to: [0, 0, 0], lens: 1 }),
    topAt: () => [10, 10],
    seen: () => ({ what: view.what, id: view.id, floor: view.floor, near: [], light: 10, level: view.level, from: view.from, floors: [] }),
    shot: () => "",
    destroy: () => void calls.push(["destroy"]),
  };
  const mount: Mount = async (_c, on) => {
    events = on;
    if (delay) await delay;
    return s;
  };
  return { calls, mount, pick: (id: string) => (s.show(id, "all"), events!.onPick(id)) };
}
/** A promise and the hand that keeps it. */
const later = <T,>() => {
  let keep!: (v: T) => void;
  const p = new Promise<T>((r) => (keep = r));
  return { p, keep };
};

test("A9: when the state comes before the drawing, the drawing still gets the hour and the weather", async () => {
  const ready = later<void>();
  const p = pretend(ready.p);
  render(<HoldView client={fakeHold()} mount={p.mount} />);
  await screen.findByText(/day 2, 10:00/);
  await act(async () => ready.keep());
  await waitFor(() => expect(p.calls).toContainEqual(["hour", 10, 10]));
  expect(p.calls).toContainEqual(["weather", "snow"]);
  // A7, the page's part: whether the trolley runs reaches the drawing as well.
  expect(p.calls).toContainEqual(["trolley", true]);
});

test("A12: a light that was asked for reaches the drawing apart from the hour", async () => {
  const base = fakeHold();
  const client: HoldClient = { ...base, state: async () => ({ ...(await base.state()), made: { ...(await base.state()).made, light: 22 } }) };
  const p = pretend();
  render(<HoldView client={client} mount={p.mount} />);
  await screen.findByText(/day 2, 10:00/);
  await waitFor(() => expect(p.calls).toContainEqual(["hour", 10, 22]));
});

test("A10: the card shows no words of the building picked before under the new name", async () => {
  const base = fakeHold();
  const slow = later<HoldInside>();
  const client: HoldClient = {
    ...base,
    inside: async (id) => {
      const x = await base.inside(id);
      const mine = { ...x, now: `The words of ${id}.` };
      return id === "market" ? slow.p.then(() => mine) : mine;
    },
  };
  const p = pretend();
  render(<HoldView client={client} mount={p.mount} />);
  await screen.findByText(/day 2/);
  act(() => p.pick("foot-12-m40"));
  await screen.findByText("The words of foot-12-m40.");
  act(() => p.pick("market"));
  const card = await screen.findByRole("complementary", { name: "Meltwater Market" });
  expect(within(card).queryByText("The words of foot-12-m40.")).toBeNull();
  await act(async () => slow.keep({} as HoldInside));
  await within(card).findByText("The words of market.");
});

test("A11: a poll starts only when the last has ended", async () => {
  vi.useFakeTimers();
  const base = fakeHold();
  let asked = 0;
  const client: HoldClient = { ...base, state: () => (asked++, new Promise<HoldState>(() => {})) };
  render(<HoldView client={client} mount={pretend().mount} />);
  await act(async () => void vi.advanceTimersByTime(61_000));
  expect(asked).toBe(1);
});

test("A11: a poll that answers while an action is on its way doesn't throw the action's answer away", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const base = fakeHold();
  const slow = later<void>();
  let polls = 0;
  const client: HoldClient = {
    ...base,
    state: async () => (polls++, base.state()),
    wait: async (h) => {
      await slow.p;
      return base.wait(h);
    },
  };
  render(<HoldView client={client} mount={pretend().mount} />);
  await screen.findByText(/day 2, 10:00/);
  // (The action goes out 12 s in, so that the poll at 15 s finds it open within its 10 s limit.)
  await act(async () => void (await vi.advanceTimersByTimeAsync(12_000)));
  fireEvent.click(screen.getByRole("button", { name: "+1 h" }));
  // The poll goes out and comes back while the hour is still being waited for, with the old hour.
  await act(async () => void vi.advanceTimersByTime(3_500));
  await waitFor(() => expect(polls).toBeGreaterThanOrEqual(2));
  await act(async () => slow.keep());
  await screen.findByText(/day 2, 11:00/);
  // And it stays: the old poll's answer doesn't come back over it.
  await act(async () => void vi.advanceTimersByTime(100));
  expect(screen.getByText(/day 2, 11:00/)).toBeTruthy();
});

test("a poll that went out while an action was open is not taken, even when it answers after the action", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const base = fakeHold();
  const action = later<void>();
  const poll = later<void>();
  let n = 0;
  const client: HoldClient = {
    ...base,
    state: async () => {
      n++;
      const s = await base.state();
      if (n === 2) await poll.p;
      return s;
    },
    wait: async (h) => {
      await action.p;
      return base.wait(h);
    },
  };
  render(<HoldView client={client} mount={pretend().mount} />);
  await screen.findByText(/day 2, 10:00/);
  // (The action goes out 12 s in, so that the poll at 15 s finds it open within its 10 s limit.)
  await act(async () => void (await vi.advanceTimersByTimeAsync(12_000)));
  fireEvent.click(screen.getByRole("button", { name: "+1 h" }));
  // The poll goes out while the action is open, with the hour before it.
  await act(async () => void vi.advanceTimersByTime(3_500));
  await waitFor(() => expect(n).toBe(2));
  await act(async () => action.keep());
  await screen.findByText(/day 2, 11:00/);
  await act(async () => poll.keep());
  await act(async () => void vi.advanceTimersByTime(50));
  expect(screen.getByText(/day 2, 11:00/)).toBeTruthy();
});

test("a poll that never answers is given up after its time, and the next goes out", async () => {
  vi.useFakeTimers();
  const base = fakeHold();
  let asked = 0;
  const signals: AbortSignal[] = [];
  const client: HoldClient = { ...base, state: (signal) => (asked++, signal && signals.push(signal), new Promise<HoldState>(() => {})) };
  render(<HoldView client={client} mount={pretend().mount} />);
  await act(async () => void (await vi.advanceTimersByTimeAsync(31_000)));
  expect(asked).toBeGreaterThanOrEqual(2);
  expect(signals[0]?.aborted).toBe(true);
});

test("a refresh the chat asks for while a poll runs is made up for right after it", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const base = fakeHold({ chat: true });
  const hang = later<void>();
  let asked = 0;
  const client: HoldClient & { calls: unknown[][] } = {
    ...base,
    state: async () => {
      asked++;
      if (asked === 2) await hang.p;
      return base.state();
    },
  };
  render(<HoldView client={client} mount={pretend().mount} />);
  await screen.findByText(/day 2/);
  fireEvent.click(screen.getByRole("button", { name: "Chat" }));
  const box = await screen.findByRole("textbox", { name: "Message" });
  // The second poll goes out and hangs; meanwhile the chat changes the city and asks for the state.
  await act(async () => void (await vi.advanceTimersByTimeAsync(15_500)));
  expect(asked).toBe(2);
  fireEvent.change(box, { target: { value: "shut the mines" } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  await act(async () => void (await vi.advanceTimersByTimeAsync(100)));
  await act(async () => hang.keep());
  await waitFor(() => expect(asked).toBeGreaterThanOrEqual(3), { timeout: 3000 });
});

test("an action that never answers is given up after the same time as a poll, with a word, and the page goes on", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const base = fakeHold();
  let asked = 0;
  const client: HoldClient = { ...base, state: async () => (asked++, base.state()), wait: () => new Promise(() => {}) };
  render(<HoldView client={client} mount={pretend().mount} />);
  await screen.findByText(/day 2, 10:00/);
  fireEvent.click(screen.getByRole("button", { name: "+1 h" }));
  await act(async () => void (await vi.advanceTimersByTimeAsync(10_500)));
  expect(screen.getByRole("status").textContent).toMatch(/didn't answer in time/);
  expect((screen.getByRole("button", { name: "+1 h" }) as HTMLButtonElement).disabled).toBe(false);
});

test("leaving the page ends the running poll, its time limit and any follow-up", async () => {
  vi.useFakeTimers();
  const base = fakeHold();
  let asked = 0;
  const signals: AbortSignal[] = [];
  const client: HoldClient = { ...base, state: (signal) => (asked++, signal && signals.push(signal), new Promise<HoldState>(() => {})) };
  const { unmount } = render(<HoldView client={client} mount={pretend().mount} />);
  await act(async () => void (await vi.advanceTimersByTimeAsync(100)));
  expect(asked).toBe(1);
  unmount();
  expect(signals[0].aborted).toBe(true);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(asked).toBe(1);
  expect(vi.getTimerCount()).toBe(0);
});

test("A13: after a change the chat tells the server of the screen with the newest changes", async () => {
  const client = fakeHold({ chat: true });
  render(<HoldView client={client} mount={pretend().mount} />);
  await screen.findByText(/day 2/);
  fireEvent.click(screen.getByRole("button", { name: "Chat" }));
  fireEvent.change(await screen.findByRole("textbox", { name: "Message" }), { target: { value: "shut the mines" } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  await waitFor(() => expect(client.calls.some((c) => c[0] === "look")).toBe(true), { timeout: 3000 });
  const look = client.calls.find((c) => c[0] === "look")!;
  expect((look[1] as { changes: number }).changes).toBe(2);
});

test("A5: a building is found by its name and flown to, by keyboard alone; the canvas takes the focus", async () => {
  const p = pretend();
  const { container } = render(<HoldView client={fakeHold()} mount={p.mount} />);
  await screen.findByText(/day 2/);
  const find = screen.getByRole("combobox", { name: "Find a building or place" });
  fireEvent.change(find, { target: { value: "Meltwater Market" } });
  fireEvent.submit(find.closest("form")!);
  await waitFor(() => expect(p.calls).toContainEqual(["focus", "market"]));
  expect(await screen.findByRole("complementary", { name: "Meltwater Market" })).toBeTruthy();
  // Part of a name finds it too.
  fireEvent.change(find, { target: { value: "ribhall" } });
  fireEvent.submit(find.closest("form")!);
  await waitFor(() => expect(p.calls).toContainEqual(["focus", "ribhall"]));
  expect(container.querySelector("canvas")!.getAttribute("tabindex")).toBe("0");
  // The names are offered while one types.
  expect(container.querySelectorAll("datalist option").length).toBeGreaterThan(700);
});
