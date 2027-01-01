// @vitest-environment jsdom
/**
 * AUDIT-31 to 40 (page): the faults the overall lead's audit of Northhold found after its sign-off, looked for in
 * Labyrinth's page. Each open finding is a `test.fails` (it fails today, so the file stays green); the lane that mends
 * it turns `test.fails` into `test`. Uses the page test's way: a made-up client and a pretend drawing that records calls.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { fakeLabyrinth } from "../dev/labyrinth-fake";
import { cityControls } from "../src/controls";
import type { LabyScene, SceneOpts } from "../src/laby/page/scene";
import { LabyView } from "../src/laby/page/LabyView";

let calls: unknown[][] = [];
let opts: SceneOpts = {};
let canvasEl: HTMLCanvasElement | null = null;
const pretend = (c: HTMLCanvasElement, o: SceneOpts): LabyScene => {
  opts = o;
  canvasEl = c;
  const rec =
    (name: string, back?: unknown) =>
    (...a: unknown[]) => {
      const n = calls.push([name, ...a]);
      return back ?? n;
    };
  const s = {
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
    floors: () => [],
    closed: rec("closed"),
    ear: () => ({ district: "Song", note: 329.63, night: 0, kindle: 0, water: 0 }),
    fps: () => 60,
    dispose: rec("dispose"),
    // whatever the page may call to draw the weather or the calm of reduced motion is recorded too
    weather: rec("weather"),
    mood: rec("mood"),
    sky: rec("sky"),
    zoom: rec("zoom"),
    turn: rec("turn"),
    back: rec("back", true),
  };
  return s as unknown as LabyScene;
};
const called = (name: string) => calls.filter((c) => c[0] === name);

beforeEach(() => {
  calls = [];
  canvasEl = null;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function page(client = fakeLabyrinth({ hour: 11 }), tab?: "here" | "glim" | "city" | "people" | "chat") {
  render(<LabyView client={client} mount={pretend} initialTab={tab} />);
  await screen.findByText(/day 2/);
  return client;
}


/** With fake time that moves only when the test moves it: let the page come up (answers are promises, looks are timers). */
async function upOnFakeTime() {
  for (let i = 0; i < 200 && !screen.queryByText(/day 2/); i++) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
  }
  expect(screen.queryByText(/day 2/)).not.toBeNull();
}

// AUDIT-32 (rules, page): a click on the building that is open closes what one is looking at.
test("AUDIT-32: a click on the open building itself keeps its inside open", async () => {
  await page();
  fireEvent.click(screen.getByRole("button", { name: "The Kitchen of a Hundred Hands" }));
  fireEvent.click(await screen.findByRole("button", { name: "See Inside" }));
  await screen.findByRole("navigation", { name: "Levels" });
  const flown = called("fly").length;
  act(() => opts.onPick?.("kitchen", true));
  expect(called("fly").length).toBe(flown);
  expect(screen.queryByRole("navigation", { name: "Levels" })).not.toBeNull();
});

// AUDIT-39 (rules, page): picking the same building again leaves the panel without its name and words.
test("AUDIT-39: picking the picked building again keeps its name and its words in the panel", async () => {
  await page();
  act(() => opts.onPick?.("home-7", true));
  await screen.findByRole("heading", { name: "Slowring Hollow" });
  act(() => opts.onPick?.("home-7", true));
  await new Promise((r) => setTimeout(r, 50));
  expect(screen.queryByRole("heading", { name: "Slowring Hollow" })).not.toBeNull();
});

// AUDIT-33 (rules, page): the drawing can't be reached by keyboard: no focus, no keys.
// The keys are every city's now (src/controls.ts): the drawing puts them on its canvas, as it does here.
test("AUDIT-33: the drawing takes focus and its keys (+ zooms)", async () => {
  await page();
  expect(canvasEl).not.toBeNull();
  expect(canvasEl!.tabIndex).toBeGreaterThanOrEqual(0);
  const zoom = vi.fn();
  const off = cityControls(canvasEl!, { turn() {}, move() {}, riding: () => false, zoom, press() {}, hover: () => false, climb: () => false, back: () => false });
  fireEvent.keyDown(canvasEl!, { key: "+" });
  expect(zoom).toHaveBeenCalledTimes(1);
  off();
});

// AUDIT-35 (lead and rules): nothing reads prefers-reduced-motion.
test("AUDIT-35: the page asks for prefers-reduced-motion and hands the calm to the drawing", async () => {
  const asked: string[] = [];
  vi.stubGlobal("matchMedia", (q: string) => {
    asked.push(q);
    return { matches: q.includes("reduce"), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} };
  });
  await page();
  expect(asked.some((q) => q.includes("prefers-reduced-motion"))).toBe(true);
  expect((opts as Record<string, unknown>).calm ?? (opts as Record<string, unknown>).still).toBeTruthy();
});

// AUDIT-34 (rules, page): no touch-action on the canvas until the city has grown (a pinch zooms the browser page).
test("AUDIT-34: the canvas has touch-action none from the start (the page's own style)", () => {
  const css = readFileSync(`${__dirname}/../src/labyrinth.css`, "utf8");
  const rule = css.match(/\.laby-canvas\s*\{[^}]*\}/)?.[0] ?? "";
  expect(rule).toMatch(/touch-action:\s*none/);
});

// AUDIT-36 (lead and rules): the weather of the state never reaches the drawing.
test("AUDIT-36: the forest's mood is handed to the drawing", async () => {
  const client = await page(undefined, "glim");
  fireEvent.change(screen.getByRole("combobox", { name: "Mood of the forest" }), { target: { value: "rain" } });
  await waitFor(() => expect(client.state).toBeDefined());
  await new Promise((r) => setTimeout(r, 100));
  const weather = [...called("weather"), ...called("mood"), ...called("sky")];
  expect(weather.some((c) => c.slice(1).includes("rain"))).toBe(true);
});

// AUDIT-38 (rules, page): a poll starts every 15 s whether or not the last one ended; a slow answer is always replaced.
test("AUDIT-38: a new poll starts only when the last one has ended", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const client = fakeLabyrinth({ hour: 11 });
  const real = client.state.bind(client);
  let n = 0;
  client.state = () => (++n === 1 ? real() : new Promise(() => {}));
  render(<LabyView client={client} mount={pretend} />);
  await screen.findByText(/day 2/);
  await act(async () => {
    vi.advanceTimersByTime(61_000);
  });
  expect(n).toBeLessThanOrEqual(2);
});

// AUDIT-40 (lead, life, rules): the city's hour comes as a whole number once a minute and the drawing jumps to it.
test("AUDIT-40: when the city's hour goes on, the drawing goes over to it, not in one jump", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "setInterval", "clearTimeout", "clearInterval", "requestAnimationFrame", "cancelAnimationFrame", "performance", "Date"] });
  const client = fakeLabyrinth({ hour: 11 });
  const real = client.state.bind(client);
  let n = 0;
  client.state = async () => {
    const s = await real();
    return ++n === 1 ? s : { ...s, hour: s.hour + 1, light: null };
  };
  render(<LabyView client={client} mount={pretend} />);
  await upOnFakeTime();
  // in steps of 250 ms, so that the next hour's answer (a promise) lands while the clock still runs
  for (let i = 0; i < 80; i++) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });
  }
  const hs = called("hour").map((c) => c[1] as number);
  const steps = hs.slice(1).map((h, i) => Math.abs(h - hs[i]));
  expect(hs.length).toBeGreaterThan(2);
  expect(Math.max(...steps)).toBeLessThan(0.25);
});

// AUDIT-35, the rest (rules): reduced motion stills wind and rain now, but the phone sheet still slides (0.25 s) and
// camera flights keep their 1.1-3.2 s (scene.ts flight.long ignores the calm). The sheet is checkable here.
test("AUDIT-35b: with reduced motion the page's own sheet does not slide (a prefers-reduced-motion rule in its style)", () => {
  const css = readFileSync(`${__dirname}/../src/labyrinth.css`, "utf8");
  expect(css).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)/);
});

// AUDIT-43 (rules, page; Northhold R28): since #38 the next look waits for the last to end, and a fetch has no time
// limit, so one answer that never comes stops every later look at the city.
test("AUDIT-43: one look at the city that never answers doesn't stop the later ones", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const client = fakeLabyrinth({ hour: 11 });
  const real = client.state.bind(client);
  let n = 0;
  client.state = () => (++n === 2 ? new Promise(() => {}) : real());
  render(<LabyView client={client} mount={pretend} />);
  await screen.findByText(/day 2/);
  await act(async () => {
    vi.advanceTimersByTime(180_000);
  });
  expect(n).toBeGreaterThan(2);
});

// AUDIT-44 (rules, page; Northhold R28): the city's clock steps the drawn hour 4 times a second (setInterval 250 ms)
// and closes a gap 0.2 h a step: people outdoors, placed from the hour alone, hop ~1 unit at 4 Hz and jump 40-58 units
// when catching up. The drawn hour must move every picture and by little.
test("AUDIT-44: the drawn hour goes on every picture, in small steps, also when it catches up", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "setInterval", "clearTimeout", "clearInterval", "requestAnimationFrame", "cancelAnimationFrame", "performance", "Date"] });
  const client = fakeLabyrinth({ hour: 11 });
  const real = client.state.bind(client);
  let n = 0;
  client.state = async () => {
    const s = await real();
    return ++n === 1 ? s : { ...s, hour: s.hour + 1, light: null };
  };
  render(<LabyView client={client} mount={pretend} />);
  await upOnFakeTime();
  calls = [];
  for (let i = 0; i < 120; i++) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(16);
    });
  }
  const steady = called("hour").length;
  // the next look (15 s on) brings the next hour sooner than the clock's pace: the picture catches up
  await act(async () => {
    await vi.advanceTimersByTimeAsync(15_500);
  });
  calls = [];
  for (let i = 0; i < 120; i++) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(16);
    });
  }
  const hs = called("hour").map((c) => c[1] as number);
  const steps = hs.slice(1).map((h, i) => Math.abs((((h - hs[i] + 36) % 24) - 12)));
  expect(steady).toBeGreaterThan(60);
  expect(Math.max(0, ...steps)).toBeLessThan(0.02);
});
