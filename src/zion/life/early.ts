/**
 * Life's big errand file (baked-errands.json, 11 MB: the walk table, the errands, the citizens), fetched as early as a
 * page can: a page's first module (prestart.ts) imports this, so the file comes in while the rest of the page loads
 * (lead 18:35: life's chunk was asked for only when its step began, 3.8 s in). `errandsBig()` is that one fetch, the
 * same promise for every caller; life's bake.ts takes its errands from it. Outside a browser it is never fetched (Node
 * reads the file from disk, bake.ts `loadBigSync`).
 */
import bigUrl from "./baked-errands.json?url";

let big: Promise<unknown> | null = null;
const inPage = typeof window !== "undefined" && typeof fetch !== "undefined";
/** The big file, parsed; null when it can't be had (then life makes its errands afresh). */
export const errandsBig = (): Promise<unknown> =>
  (big ??= inPage
    ? fetch(bigUrl)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)
    : Promise.resolve(null));
// started at once when a page imports this
if (inPage) void errandsBig();
