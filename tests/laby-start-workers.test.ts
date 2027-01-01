/**
 * R32 (lead 1): the page's start never waits for ever on a worker. With a pretend Worker: one that can't be made, one
 * that never answers, and one that sends its parts and then fails. In each the page grows what is missing itself:
 * finishCity gives nothing (World grows the city) or, when only the fine parts failed, grows them here, the same as
 * the workers would have sent them. Planted fault: without a time limit a silent worker holds the page.
 */
import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as grown from "../src/laby/grown";
import { finishCity, startCity } from "../src/laby/grow-start";
import type { FineData, Part } from "../src/laby/grown-base";

/** every number of the fine parts, in one: the same count of other numbers is another city */
const digest = (list: readonly FineData[]) =>
  JSON.stringify(
    list.map((f) => [
      f.open,
      f.chunks.map(([k, c]) => [
        k,
        Object.entries(c).map(([name, a]) => {
          const { buffer, byteOffset, byteLength } = a as Float32Array;
          return [
            name,
            byteLength,
            createHash("sha1")
              .update(new Uint8Array(buffer, byteOffset, byteLength))
              .digest("hex"),
          ];
        }),
      ]),
    ]),
  );
/** each part's fine parts, as a worker grows and sends them */
const fineOf = (parts: readonly Part[]) =>
  parts.map((p) => {
    let rest: ((ms?: number) => FineData | null) | null = null;
    grown.growPart(p, { later: true, rest: (f) => (rest = f) });
    return rest!()!;
  });

afterEach(() => {
  vi.unstubAllGlobals();
});
describe("the start with workers that fail", () => {
  it("a worker that can't be made: the page grows the city itself", { timeout: 600_000 }, async () => {
    vi.stubGlobal("Worker", class {
      constructor() {
        throw new Error("no workers here");
      }
    });
    const got = await finishCity(startCity(1), grown, { wait: 1000 });
    expect(got).toEqual({});
  });
  it("a worker that never answers: the page grows the city itself after the wait", { timeout: 600_000 }, async () => {
    vi.stubGlobal("Worker", class {
      onmessage: unknown = null;
      onerror: unknown = null;
      postMessage() {}
      terminate() {}
    });
    const got = await finishCity(startCity(1), grown, { wait: 300 });
    expect(got).toEqual({});
  });
  it("planted fault: without a time limit the silent worker holds the page", { timeout: 600_000 }, async () => {
    vi.stubGlobal("Worker", class {
      onmessage: unknown = null;
      onerror: unknown = null;
      postMessage() {}
      terminate() {}
    });
    // the page's own parts take no time here, so only the worker can hold it
    const quick = { growPart: (part: Part) => ({ part, g: {} }) } as unknown as typeof grown;
    const still = await Promise.race([finishCity(startCity(1), quick, { wait: Infinity }).then(() => "done"), new Promise((r) => setTimeout(() => r("still waiting"), 500))]);
    expect(still).toBe("still waiting");
  });
  it("a worker that sends its parts and fails before its fine parts: they are grown here, the same", { timeout: 600_000 }, async () => {
    vi.stubGlobal("Worker", class {
      onmessage: ((e: { data: unknown }) => void) | null = null;
      onerror: unknown = null;
      postMessage(m: { parts: Part[] }) {
        setTimeout(() => {
          for (const part of m.parts) this.onmessage?.({ data: grown.growPart(part, { later: true, rest: () => {} }) });
          this.onmessage?.({ data: { error: "failed after its parts" } });
        }, 0);
      }
      terminate() {}
    });
    const got = await finishCity(startCity(1), grown, { wait: 60_000 });
    expect(got.grown?.map((g) => g.part)).toEqual(["ground", "trees", "roads", "homes"]);
    const fine = await got.fineLater!();
    expect(fine).toHaveLength(4);
    expect(digest(fine)).toBe(digest(fineOf(["ground", "trees", "roads", "homes"])));
  });
});
