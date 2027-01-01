/**
 * A city worker that fails (grow-start.ts): the page hears of it once and with its text, the other workers are ended only
 * when their work is of no use, and the page grows again only what is missing. The pretend Worker sends what browsers send:
 * an uncaught error comes as an event with `error` null and its text and place beside it.
 */
import { afterEach, expect, it, vi } from "vitest";
import { finishCity, startCity } from "../src/laby/grow-start";

const workers: FakeWorker[] = [];
/** which worker can't be made, and which can't be sent its work (-1: none) */
let unmade = -1;
let unsent = -1;
/** how many the page tried to make */
let tried = 0;
class FakeWorker {
  constructor() {
    if (tried++ === unmade) throw new Error("no more workers");
    workers.push(this);
  }
  terminate = vi.fn();
  postMessage() {
    if (workers.indexOf(this) === unsent) throw new Error("not sent");
  }
  onerror!: (error: Partial<ErrorEvent>) => void;
  onmessageerror!: () => void;
  onmessage!: (event: { data: unknown }) => void;
}
const begin = (n = 2) => {
  vi.stubGlobal("Worker", FakeWorker);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  return startCity(n)!;
};
const crash = (i: number, e: Partial<ErrorEvent> = {}) => {
  const preventDefault = vi.fn();
  workers[i].onerror({ error: null, preventDefault, ...e });
  return preventDefault;
};
const part = (i: number, p: string) => workers[i].onmessage({ data: { part: p, g: {} } });
const fine = (i: number, p: string, open = i) => workers[i].onmessage({ data: { part: p, fine: { open, chunks: [] } } });
const failed = (i: number, error = "Error: fine failed") => workers[i].onmessage({ data: { error } });
/** the page's own growing: what it grows again has `open` 9 */
const page = () => {
  const growPart = vi.fn((p: string, o: { rest?: (f: () => unknown) => void }) => {
    o.rest?.(() => ({ open: 9, chunks: [] }));
    return { part: p, g: {} };
  });
  return {
    growPart,
    grown: { growPart } as unknown as typeof import("../src/laby/grown"),
    grew: () => growPart.mock.calls.map(([p]) => p),
  };
};
afterEach(() => {
  workers.length = tried = 0;
  unmade = unsent = -1;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.resetModules();
  vi.doUnmock("../src/laby/grown");
});

it("a worker that fails before its part ends the other one, and the page grows nothing for it", async () => {
  const started = begin();
  crash(0);
  expect(workers[1].terminate).toHaveBeenCalled(); // the other one is well
  await new Promise((resolve) => setTimeout(resolve, 0)); // nobody listens yet: no unhandled rejection
  await expect(started.grown).rejects.toThrow(/worker/i);
  await expect(started.fine).rejects.toThrow(/worker/i);
  const { grown, growPart } = page();
  expect(await finishCity(started, grown)).toEqual({});
  expect(growPart).not.toHaveBeenCalled();
  expect(console.warn).toHaveBeenCalledTimes(1);
});

it("starts one worker for both parts, or two when asked", () => {
  vi.stubGlobal("Worker", FakeWorker);
  startCity();
  expect(tried).toBe(1);
  startCity(2);
  expect(tried).toBe(3);
});

it("a failure while the page waits for the parts is told once", async () => {
  const started = begin(1);
  const { grown } = page();
  const got = finishCity(started, grown);
  await vi.waitFor(() => expect(grown.growPart).toHaveBeenCalledTimes(2));
  crash(0);
  expect(await got).toEqual({});
  expect(console.warn).toHaveBeenCalledTimes(1);
});

it("a failure while the page grows its roads: the homes aren't grown for nothing", async () => {
  const started = begin();
  const { grown, growPart, grew } = page();
  growPart.mockImplementationOnce((p) => {
    setTimeout(() => crash(0), 0);
    return { part: p, g: {} };
  });
  expect(await finishCity(started, grown)).toEqual({});
  expect(grew()).toEqual(["roads"]);
});

it("says what failed and where, and the browser doesn't report it a second time", () => {
  begin();
  const once = crash(1, {
    message: "Uncaught Error: no trees",
    filename: "http://x/grow-worker.ts",
    lineno: 7,
    colno: 3,
  });
  expect(once).toHaveBeenCalled();
  expect(console.warn).toHaveBeenCalledWith(
    expect.stringContaining("trees"),
    expect.objectContaining({
      message: "Uncaught Error: no trees at http://x/grow-worker.ts:7:3",
    }),
  );
});

it("a worker's own failure keeps its text where the stack has only frames (Firefox, Safari)", async () => {
  const posted: { error?: string }[] = [];
  const self = {
    postMessage: (m: { error?: string }) => posted.push(m),
  } as unknown as { onmessage: (e: { data: unknown }) => void };
  vi.stubGlobal("self", self);
  const cause = new TypeError("no ground");
  vi.doMock("../src/laby/grown", () => ({
    growPart: () => {
      throw cause;
    },
  }));
  await import("../src/laby/grow-worker");
  cause.stack = "growPart@http://x/grown.ts:3:1";
  self.onmessage({ data: { parts: ["ground"], later: true } });
  cause.stack = "TypeError: no ground\n    at growPart (http://x/grown.ts:3:1)";
  self.onmessage({ data: { parts: ["ground"], later: true } });
  expect(posted.map((m) => m.error)).toEqual(["TypeError: no ground\ngrowPart@http://x/grown.ts:3:1", cause.stack]);
});

it("rejects undecodable replies immediately, for the parts and for the fine parts", async () => {
  let started = begin();
  workers[0].onmessageerror();
  await expect(started.grown).rejects.toThrow(/decode/i);
  workers.length = 0;
  started = begin(1);
  part(0, "ground");
  part(0, "trees");
  workers[0].onmessageerror();
  await expect(started.grown).resolves.toHaveLength(2);
  await expect(started.fine).rejects.toThrow(/decode/i);
});

it("a second worker that can't be made, or can't be sent its work, ends the first", async () => {
  for (const how of ["made", "sent"]) {
    workers.length = tried = 0;
    if (how === "made") unmade = 1;
    else [unmade, unsent] = [-1, 1];
    const started = begin();
    expect(workers[0].terminate).toHaveBeenCalled();
    const { grown, growPart } = page();
    expect(await finishCity(started, grown)).toEqual({});
    expect(growPart).not.toHaveBeenCalled();
  }
});

it("a first worker that can't be made: no second one is started", () => {
  unmade = 0;
  begin();
  expect(tried).toBe(1);
});

it("a failure that waits its turn while the page loads is heard before the page grows anything", async () => {
  const started = begin();
  setTimeout(() => crash(0), 0);
  const { grown, growPart } = page();
  expect(await finishCity(started, grown)).toEqual({});
  expect(growPart).not.toHaveBeenCalled();
});

it("a worker that fails after its part leaves the other one growing; only its fine part is grown here", async () => {
  const started = begin();
  part(0, "ground");
  failed(0);
  expect(workers[1].terminate).not.toHaveBeenCalled();
  part(1, "trees");
  const { grown, growPart, grew } = page();
  const got = await finishCity(started, grown);
  expect(got.grown?.map((p) => p.part)).toEqual(["ground", "trees", "roads", "homes"]);
  growPart.mockClear();
  fine(1, "trees");
  expect((await got.fineLater!()).map((f) => f.open)).toEqual([9, 1, 9, 9]);
  expect(grew()).toEqual(["ground"]);
  expect(console.warn).toHaveBeenCalledTimes(1);
});

it("one worker that sends one of its fine parts and fails: the one that came is kept", async () => {
  const started = begin(1);
  part(0, "ground");
  part(0, "trees");
  const { grown, growPart, grew } = page();
  const got = await finishCity(started, grown);
  growPart.mockClear();
  fine(0, "ground", 4);
  failed(0);
  expect((await got.fineLater!()).map((f) => f.open)).toEqual([4, 9, 9, 9]);
  expect(grew()).toEqual(["trees"]);
});

it("a page that is left grows nothing on its way out; shown again, it doesn't wait for the ended workers", async () => {
  const heard: Record<string, () => void> = {};
  vi.stubGlobal("addEventListener", (type: string, f: () => void) => (heard[type] = f));
  const started = begin();
  const { grown } = page();
  let got: unknown;
  void finishCity(started, grown, { wait: Infinity }).then((g) => (got = g));
  await vi.waitFor(() => expect(grown.growPart).toHaveBeenCalledTimes(2));
  heard.pagehide();
  for (const worker of workers) expect(worker.terminate).toHaveBeenCalled();
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(got).toBeUndefined();
  heard.pageshow();
  await vi.waitFor(() => expect(got).toEqual({}));
});

/** the page is left and shown again, as the browser tells it */
const leaving = () => {
  const window = new EventTarget();
  vi.stubGlobal("addEventListener", window.addEventListener.bind(window));
  vi.stubGlobal("removeEventListener", window.removeEventListener.bind(window));
  return { leave: () => window.dispatchEvent(new Event("pagehide")), back: () => window.dispatchEvent(new Event("pageshow")) };
};
const later = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms));

it("a page that is left before it grew anything grows nothing until it is shown again", async () => {
  const { leave, back } = leaving();
  const started = begin();
  const { grown, grew } = page();
  let got: unknown;
  void finishCity(started, grown).then((g) => (got = g));
  leave();
  await later();
  expect([grew(), got]).toEqual([[], undefined]);
  // the workers it ended owe their parts: World grows the city
  back();
  await vi.waitFor(() => expect(got).toEqual({}));
  expect(grew()).toEqual([]);
});

it("every leaving counts, not only the first: with the roads grown, and with the fine parts begun", async () => {
  const { leave, back } = leaving();
  const started = begin();
  for (const [i, p] of ["ground", "trees"].entries()) (part(i, p), fine(i, p));
  const { grown, growPart, grew } = page();
  // the page is left while it grows its roads, for the second time already
  leave();
  back();
  growPart.mockImplementationOnce((p) => (leave(), { part: p, g: {} }));
  let got: Awaited<ReturnType<typeof finishCity>> | undefined;
  void finishCity(started, grown).then((g) => (got = g));
  await later();
  expect([grew(), got]).toEqual([["roads"], undefined]);
  back();
  await vi.waitFor(() => expect(got?.grown).toHaveLength(4));
  expect(grew()).toEqual(["roads", "homes"]);
  // and again between two slices of the fine parts it grows itself
  let slices = 0;
  growPart.mockImplementation((p, o) => (o.rest?.(() => (++slices < 6 ? null : { open: 9, chunks: [] })), { part: p, g: {} }));
  const again = await finishCity(started, grown);
  const done = again.fineLater!();
  await vi.waitFor(() => expect(slices).toBeGreaterThan(1));
  leave();
  const then = slices;
  await later();
  expect(slices).toBeLessThanOrEqual(then + 1);
  back();
  expect(await done).toHaveLength(4);
});

it("a page that is left for longer than it waits for its workers grows nothing meanwhile either", async () => {
  const { leave, back } = leaving();
  const started = begin();
  const { grown, growPart } = page();
  let got: unknown;
  void finishCity(started, grown, { wait: 100 }).then((g) => (got = g));
  await vi.waitFor(() => expect(growPart).toHaveBeenCalledTimes(2), { interval: 1 });
  leave();
  await later(150);
  expect(got).toBeUndefined();
  back();
  await vi.waitFor(() => expect(got).toEqual({}));
});

it("keeps both result sets in group order when trees arrive first", async () => {
  const started = begin();
  for (const i of [1, 0]) {
    const p = i ? "trees" : "ground";
    part(i, p);
    fine(i, p);
  }
  expect((await started.grown).map((p) => p.part)).toEqual(["ground", "trees"]);
  expect((await started.fine).map((p) => p.open)).toEqual([0, 1]);
});
