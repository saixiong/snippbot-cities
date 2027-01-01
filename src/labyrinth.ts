/** Labyrinth: what its page is given, and a client for its own small server (server/labyrinth_page.py). */
import { TownError } from "./types";
import type { LabyAnswer, LabyChatState, LabyClient, LabyPiece } from "./laby/page/types";
export type * from "./laby/page/types";
export { LINKS, MOODS, RIDES } from "./laby/page/types";

/** Talks to the city's server at `base`. A refusal is an answer; only a broken line is an error. */
export function labyrinthClient(base = "/api/labyrinth"): LabyClient {
  // a request has a time limit (the page goes on without its answer: AUDIT-43); the chat's model may think longer
  const limitOf = (ms: number, signal?: AbortSignal) =>
    signal
      ? { signal } // (the page has its own limit)
      : ms > 0 && typeof AbortSignal !== "undefined" && typeof (AbortSignal as { timeout?: unknown }).timeout === "function" ? { signal: AbortSignal.timeout(ms) } : {};
  const send = async (path: string, body?: unknown, ms = 30_000, signal?: AbortSignal): Promise<Response> => {
    let r: Response;
    try {
      r = await fetch(
        base + path,
        body === undefined
          ? limitOf(ms, signal)
          : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), ...limitOf(ms, signal) },
      );
    } catch {
      throw new TownError("Labyrinth can't be reached.", "offline");
    }
    if (!r.ok) {
      const why = await r.json().then(
        (x: { error?: unknown }) => x?.error,
        () => null,
      );
      throw new TownError(typeof why === "string" && why ? why : `Labyrinth's server had a fault (${r.status}).`, "failed");
    }
    return r;
  };
  const ask = async <T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> => (await (await send(path, body, undefined, signal)).json()) as T;
  return {
    state: (signal) => ask("/state", undefined, signal),
    inside: (id, signal) => ask(`/inside?of=${encodeURIComponent(id)}`, undefined, signal),
    act: (place, action, item) => ask<LabyAnswer>("/act", { place, action, item }),
    change: (order) => ask<LabyAnswer>("/change", { order }),
    wait: (hours) => ask<LabyAnswer>("/wait", { hours }),
    run: (on) => ask<LabyAnswer>("/run", { on }),
    reset: () => ask<LabyAnswer>("/reset", {}),
    chat: (signal) => ask<LabyChatState>("/chat", undefined, signal),
    look: async (seen) => void (await ask("/seen", { seen })),
    say: async (text, seen, on, signal, shot) => {
      // (no time limit: the model's answer comes in pieces for as long as it takes)
      const r = await send("/chat", { text, seen, ...(shot && { shot }) }, 0, signal);
      const read = r.body!.pipeThrough(new TextDecoderStream()).getReader();
      let left = "";
      let ended = false;
      const piece = (line: string) => {
        if (!line.trim()) return;
        const one = JSON.parse(line) as LabyPiece;
        ended ||= one.t === "end";
        on(one);
      };
      try {
        for (;;) {
          const { value, done } = await read.read();
          if (done) break;
          const lines = (left + value).split("\n");
          left = lines.pop()!;
          lines.forEach(piece);
        }
        piece(left);
      } catch {
        ended = false;
      }
      if (!ended) throw new TownError("The answer broke off on its way here.", "offline");
    },
  };
}
