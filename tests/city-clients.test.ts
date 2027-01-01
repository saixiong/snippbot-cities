// @vitest-environment jsdom
/** What the one interface asks of a city's server can be broken off: a page that is closed, or that has waited long enough,
 * leaves nobody asked. Every city's own client and plug pass that on. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CityPlug, Seen } from "../src/city/types";
import { deepClient } from "../src/deep";
import { lavahold } from "../src/deep/plug";
import { northhold } from "../src/hold/plug";
import { labyrinthClient } from "../src/labyrinth";
import { labyrinth } from "../src/laby/plug";
import { northholdClient } from "../src/northhold";
import { skyClient } from "../src/sky";
import { skerry } from "../src/sky/plug";
import { zionClient } from "../src/zion/client";
import { zionnel } from "../src/zion/plug";

/** A server that never answers: it only hears that it isn't asked any more. */
let asked: { url: string; signal: AbortSignal | undefined }[] = [];
beforeEach(() => {
  asked = [];
  vi.stubGlobal("fetch", (url: string, how: RequestInit = {}) => {
    const signal = how.signal ?? undefined;
    asked.push({ url, signal });
    return new Promise((_, no) => signal?.addEventListener("abort", () => no(signal.reason)));
  });
});
afterEach(() => void vi.unstubAllGlobals());

const CITIES: [string, CityPlug<never, never>][] = (
  [
    ["High Skerry", skerry(skyClient("/x"))],
    ["Lavahold", lavahold(deepClient("/x"))],
    ["Northhold", northhold(northholdClient("/x"))],
    ["Zionnel", zionnel(zionClient("/x"))],
    ["Labyrinth", labyrinth(labyrinthClient("/x"))],
  ] as [string, unknown][]
).map(([name, plug]) => [name, plug as CityPlug<never, never>]);
const seen = { what: "city", floors: [], near: [] } as unknown as Seen;

describe.each(CITIES)("%s", (_, { client }) => {
  it.each([
    ["how it is", "/x/state", (on: AbortSignal) => client.state(on)],
    ["who is inside", "/x/inside?of=a%20b", (on: AbortSignal) => client.inside("a b", on)],
    ["what was said", "/x/chat", (on: AbortSignal) => client.chat!(on)],
    ["a talk", "/x/chat", (on: AbortSignal) => client.say!("hello", seen, "", () => {}, on)],
  ])("%s is asked once, and no longer than the page wants to hear it", async (_what, url, ask) => {
    const page = new AbortController();
    const end = vi.fn();
    void Promise.resolve(ask(page.signal)).then(end, end);
    await new Promise((r) => setTimeout(r));
    expect(asked.map((a) => a.url)).toEqual([url]);
    expect(asked[0].signal!.aborted).toBe(false);
    expect(end).not.toHaveBeenCalled();
    page.abort();
    expect(asked[0].signal!.aborted).toBe(true);
    await vi.waitFor(() => expect(end).toHaveBeenCalledOnce());
  });
});
