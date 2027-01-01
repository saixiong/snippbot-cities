/**
 * The workers that make the rock and the bridges, fronts and skeleton (rockwork.ts, kitwork.ts), started as early as a
 * page can: a page imports this first, so the workers load their own modules while the page still loads its imports
 * (28 Dec: started from World they spent 6 to 8 s loading after the page's 16 s of imports, and the World waited for
 * them). The kit workers are given their parts here at once and draw as soon as they have loaded: a job posted later,
 * from inside World, reached them only when the page next paused, after the World was made (3.5 s lost). World takes
 * the workers and the kit workers' answers with `taken`.
 */
import { KIT_PARTS } from "./kit";
import type { KitDone } from "./kitwork";
import type { RockDone } from "./rockwork";
import kitUrl from "./kitwork.ts?worker&url";
import rockUrl from "./rockwork.ts?worker&url";

const can = typeof Worker !== "undefined" && typeof location !== "undefined" && !new URLSearchParams(location.search).has("here");
/**
 * The phone's drawing, decided as the city's page decides it (page.ts: a window under 700 wide) or asked for with
 * `?small` (the look page); World makes its own workers if it asks otherwise (29 Dec: the city's page on a phone and a
 * tablet held up asked for the small drawing, these workers drew the large one, and the World started over late).
 */
export const SMALL =
  typeof location !== "undefined" && (new URLSearchParams(location.search).has("small") || (globalThis.innerWidth ?? 1200) < 700);
/** How many rock workers a World uses: the cores spare beside the page and the kit workers, two to eight. */
export const ROCK_WORKERS = typeof navigator === "undefined" ? 1 : Math.max(2, Math.min(8, (navigator.hardwareConcurrency || 2) - KIT_PARTS.length));
/** ?rocks=N starts N rock workers here (0: none, World starts its own), to compare */
const EARLY_ROCKS = typeof location === "undefined" ? ROCK_WORKERS : Number(new URLSearchParams(location.search).get("rocks") ?? ROCK_WORKERS);
/**
 * One copy of a worker's script for all its workers. Built, each script is one file of 9 to 14 MB (three.js and the
 * bakes); fourteen workers asked for their own, six at a time, and the last began loading 3.5 s late (28 Dec). Fetched
 * once, they start from that copy. Where a page may not start a worker from it (a strict worker-src), from the file.
 */
const scriptOf = (url: string): Promise<string> =>
  url.includes("worker_file") || typeof fetch === "undefined" || typeof URL.createObjectURL !== "function"
    ? Promise.resolve(url)
    : fetch(url)
        .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
        .then((b) => URL.createObjectURL(b))
        .catch(() => url);
/** A worker from `script`, given `job`; its one answer. If the copy is refused, once more from the file. */
const work = <T>(script: Promise<string>, file: string, job: unknown): Promise<T> =>
  script.then(
    (src) =>
      new Promise<T>((done, fail) => {
        const go = (from: string, again: boolean): void => {
          let w: Worker;
          try {
            w = new Worker(from, { type: "module" });
          } catch (e) {
            return again ? go(file, false) : fail(e);
          }
          w.onmessage = (e: MessageEvent<T>) => (w.terminate(), done(e.data));
          w.onerror = (e) => (w.terminate(), again ? go(file, false) : fail(e));
          w.postMessage(job);
        };
        go(src, src !== file);
      }),
  );
/** When things happened, in the page's clock (ms from the page being asked for): World reports them in `took`. */
export const MARKS: Record<string, number> = { "workers asked": Math.round(performance.now()) };
const mark = <T>(what: string, p: Promise<T>): Promise<T> =>
  p.then((v) => ((MARKS[what] = Math.max(MARKS[what] ?? 0, Math.round(performance.now()))), v));
const rockScript = can && EARLY_ROCKS > 0 ? mark("rock script in", scriptOf(rockUrl)) : null;
const kitScript = can ? mark("kit script in", scriptOf(kitUrl)) : null;
/** the rock workers, each given its share at once (it works the share out from the plan itself) */
let rocks: Promise<RockDone>[] = rockScript
  ? Array.from({ length: EARLY_ROCKS }, (_, share) => mark("rocks back", work<RockDone>(rockScript, rockUrl, { share, of: EARLY_ROCKS, fine: SMALL ? 0.62 : 1 })))
  : [];
/** one worker for each part of kitwork.ts, each given its part at once */
let kits: Promise<KitDone>[] = kitScript ? KIT_PARTS.map((part) => mark(`kit ${part} back`, work<KitDone>(kitScript, kitUrl, { part, small: SMALL }))) : [];
// Life's errands file (11 MB) asked for now too, after the workers' scripts, which the World waits for (life's
// early.ts starts the fetch when it is loaded; life's people come when it lands).
if (typeof window !== "undefined") void import("./life/early").catch(() => undefined);
/** The started workers, once: the rock workers, and the kit workers' answers with the `small` they were asked for. */
export function taken(): { rocks: Promise<RockDone>[]; kits: Promise<KitDone>[]; small: boolean } {
  const out = { rocks, kits, small: SMALL };
  [kits, rocks] = [[], []];
  return out;
}
