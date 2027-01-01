/**
 * Starts growing parts of the city in workers (grow-worker.ts, grown.ts) and imports none of the city's modules itself,
 * so that a page can call it in its first module, before it loads them: the workers load them beside it. `grown` gives
 * the parts; with `later`, `fine` gives their fine parts afterwards, in the same order.
 */
import type { FineData, Grown, Part } from "./grown-base";

/** a promise with its resolve and reject at hand */
const later = <T>() => {
  let resolve: (v: T) => void = () => {};
  let reject: (e: Error) => void = () => {};
  const promise = new Promise<T>((a, b) => ((resolve = a), (reject = b)));
  return { promise, resolve, reject };
};
/**
 * Whether the page is there: the promise it gives is settled at once while it is shown, and after it was left when it is shown
 * again. Every leaving counts: it may be left again while it grows the rest. `left`, `back`: what else is to be done then.
 */
export const shown = (left = () => {}, back = () => {}): (() => Promise<void>) => {
  let away: ReturnType<typeof later<void>> | null = null;
  if (typeof addEventListener === "function") {
    addEventListener("pagehide", () => {
      left();
      away ??= later<void>();
    });
    addEventListener("pageshow", () => {
      const was = away;
      if (!was) return; // shown for the first time
      away = null;
      back();
      was.resolve();
    });
  }
  return async () => {
    while (away) await away.promise;
  };
};
/** failures already told in the console: who meets one again says nothing more */
const told = new WeakSet<object>();
export const startParts = (
  groups: readonly (readonly Part[])[],
  o: { later?: boolean } = {},
): {
  grown: Promise<Grown[]>;
  fine: Promise<FineData[]>;
  /** one part's fine parts: a failure elsewhere leaves them be */
  fineOf: (p: Part) => Promise<FineData>;
  stop: () => void;
  /** at once while the page is shown; after it was left, when it is shown again */
  here: () => Promise<void>;
  readonly failedBeforeGrowth: boolean;
} | null => {
  if (typeof Worker === "undefined") return null;
  // one promise for each part, in the order of the groups: its part, and later its fine parts
  const all = groups.flat();
  const parts = new Map(all.map((p) => [p, later<Grown>()]));
  const fines = new Map(all.map((p) => [p, later<FineData>()]));
  const failAll = (e: Error) => all.forEach((p) => (parts.get(p)!.reject(e), fines.get(p)!.reject(e)));
  const workers: Worker[] = [];
  const pending = new Set(all);
  let failedBeforeGrowth = false;
  const end = () => workers.forEach((w) => w.terminate());
  /** ends the workers; what they still owed fails at once, so nobody waits for it */
  const stop = (why = new Error("the city's workers were stopped")) => {
    if (pending.size) failedBeforeGrowth = true;
    end();
    failAll(why);
  };
  for (const group of groups) {
    let w: Worker | undefined;
    const fail = (reason: unknown) => {
      const error = reason instanceof Error ? reason : new Error(String(reason));
      const owes = group.some((p) => pending.has(p));
      // The page imports may fail before either aggregate gets a consumer.
      console.warn(`Labyrinth worker (${group.join(", ")}) failed; ${owes ? "the page grows the whole city itself" : "its fine parts are grown on the page"}`, error);
      told.add(error);
      // without one of its parts the page grows the whole city, so the other workers' work is of no use
      if (owes) return stop(error);
      // its parts are in and only its fine parts are missing: the other workers go on
      w?.terminate();
      group.forEach((p) => fines.get(p)!.reject(error));
    };
    try {
      w = new Worker(new URL("./grow-worker.ts", import.meta.url), {
        type: "module",
      });
    } catch (e) {
      // a page that may not start workers grows the city itself (finishCity)
      fail(e);
      break;
    }
    workers.push(w);
    let left = o.later ? group.length * 2 : group.length;
    w.onmessage = (e: MessageEvent<Grown | { part: Part; fine: FineData } | { error: string }>) => {
      const m = e.data;
      if ("error" in m) return fail(new Error(m.error));
      if ("g" in m) {
        pending.delete(m.part);
        parts.get(m.part)!.resolve(m);
        if (!o.later) fines.get(m.part)!.resolve({ open: 0, chunks: [] });
      } else fines.get(m.part)!.resolve(m.fine);
      if (--left === 0) w!.terminate();
    };
    w.onerror = (e) => {
      // handled here: without this the browser reports it to the page once more, as uncaught
      e.preventDefault();
      // the page gets the text and the place, never the worker's own error; a file that didn't load has neither
      const where = e.filename ? ` at ${e.filename}:${e.lineno}:${e.colno}` : "";
      fail(new Error((e.message || "Could not load the city worker") + where));
    };
    w.onmessageerror = () => fail(new Error("Could not decode the city worker reply"));
    try {
      w.postMessage({ parts: [...group], later: !!o.later });
    } catch (e) {
      fail(e);
      break;
    }
  }
  // Leaving the page ends the workers and nothing more: what they still owed fails only when the browser shows the page
  // again, or the page would grow the whole city on its way out.
  const here = shown(end, () => stop());
  // Promise.all observes each part, but its own rejection may precede the page's imports.
  // Observe both now and return the originals so finishCity still sees failures.
  const grown = Promise.all(all.map((p) => parts.get(p)!.promise));
  const fine = Promise.all(all.map((p) => fines.get(p)!.promise));
  void grown.catch(() => {});
  void fine.catch(() => {});
  return {
    grown,
    fine,
    fineOf: (p) => fines.get(p)!.promise,
    stop,
    here,
    get failedBeforeGrowth() {
      return failedBeforeGrowth;
    },
  };
};

/**
 * The page's way: the valley's ground and the trees (Anwe, the Elders, caps and hours' ways) in one worker by default or two if requested, started at
 * once; the roads and the homes grown on the page itself while the workers load the city's modules and grow theirs.
 */
export const startCity = (workers = 1) =>
  startParts(workers === 1 ? [["ground", "trees"]] : [["ground"], ["trees"]], {
    later: true,
  });
/** a promise that fails after `ms` */
const within = <T>(p: Promise<T>, ms: number, what: string) =>
  Number.isFinite(ms)
    ? Promise.race([p, new Promise<T>((_, no) => setTimeout(() => no(new Error(`${what}: no answer in ${ms} ms`)), ms))])
    : p;
/**
 * Once the page has the city's modules: grows the homes part here and waits for the workers. Gives what World takes
 * (`grown`, `fineLater`), or nothing when there were no workers or one failed or stayed silent: World then grows the
 * city itself. A worker that fails after its parts (or never sends its fine parts) has them grown here. `wait`: how
 * long the workers may take once the page's own parts are grown (never a page that grows for ever).
 */
export const finishCity = async (started: ReturnType<typeof startCity>, grown: typeof import("./grown"), o: { wait?: number } = {}) => {
  if (!started) return {};
  const wait = o.wait ?? 20_000;
  try {
    const rests: ((ms?: number) => FineData | null)[] = [];
    const mine: Grown[] = [];
    /** the page's next turn; one that was left grows nothing until it is shown again */
    const pause = async () => {
      await new Promise((r) => setTimeout(r, 0));
      await started.here();
    };
    for (const p of ["roads", "homes"] as const) {
      // a failure that came while the page was busy still waits its turn: a moment for it, or the page may grow for nothing
      await pause();
      if (started.failedBeforeGrowth) return {};
      mine.push(
        grown.growPart(p, {
          later: true,
          here: true,
          rest: (f) => rests.push(f),
        }),
      );
    }
    const theirs = await within(started.grown, wait, "the city's workers");
    const workerParts = theirs.map((t) => t.part);
    /** a rest's fine parts, a few milliseconds at a time (the page goes on drawing between them) */
    const slowly = async (f: (ms?: number) => FineData | null) => {
      for (;;) {
        await pause();
        const d = f(8);
        if (d) return d;
      }
    };
    return {
      grown: [...theirs, ...mine],
      fineLater: async () => {
        const came = await Promise.allSettled(workerParts.map((p) => within(started.fineOf(p), wait, `the fine parts of the ${p}`)));
        const lost = came.find((c) => c.status === "rejected") as PromiseRejectedResult | undefined;
        if (lost) {
          if (!told.has(lost.reason)) console.warn("some of the workers' fine parts didn't come; they are grown here", lost.reason);
          started.stop();
        }
        // in the parts' own order: what came, and what didn't grown here
        const first: FineData[] = [];
        for (const [i, c] of came.entries()) {
          if (c.status === "fulfilled") {
            first.push(c.value);
            continue;
          }
          const again: ((ms?: number) => FineData | null)[] = [];
          // the fine parts come only out of growing their part once more, in one go (about half a second); the page draws before it
          await pause();
          grown.growPart(workerParts[i], {
            later: true,
            here: true,
            rest: (f) => again.push(f),
          });
          for (const f of again) first.push(await slowly(f));
        }
        const mineFine: FineData[] = [];
        for (const f of rests) mineFine.push(await slowly(f));
        return [...first, ...mineFine];
      },
    };
  } catch (e) {
    started.stop();
    if (!told.has(e as object)) console.warn("the city's parts couldn't be grown in workers; it is grown here", e);
    await started.here(); // (World grows it as soon as it hears of this)
    return {};
  }
};
