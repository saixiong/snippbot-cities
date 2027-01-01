/** Northhold: what its page is given, and a client for its own small server (`server/northhold_page.py`). */
import { TownError } from "./types";
import type { HoldAnswer, HoldChatState, HoldClient, HoldPiece } from "./hold/page/types";
export type * from "./hold/page/types";

/** Talks to the city's server at `base`. A refusal is an answer; only a broken line is an error. */
export function northholdClient(base = "/api/northhold"): HoldClient {
  const send = async (path: string, body?: unknown, signal?: AbortSignal): Promise<Response> => {
    let r: Response;
    try {
      r = await fetch(
        base + path,
        body === undefined
          ? { signal }
          : { method: "POST", signal, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
      );
    } catch {
      throw new TownError("Northhold can't be reached.", "offline");
    }
    if (!r.ok) {
      const why = await r.json().then(
        (x: { error?: unknown }) => x?.error,
        () => null,
      );
      throw new TownError(
        typeof why === "string" && why ? why : `Northhold's server had a fault (${r.status}).`,
        "failed",
      );
    }
    return r;
  };
  const ask = async <T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> => (await (await send(path, body, signal)).json()) as T;
  return {
    state: (signal) => ask("/state", undefined, signal),
    act: (place, action, item) => ask<HoldAnswer>("/act", { place, action, item }),
    inside: (id, signal) => ask(`/inside?of=${encodeURIComponent(id)}`, undefined, signal),
    wait: (hours) => ask<HoldAnswer>("/wait", { hours }),
    jump: () => ask<HoldAnswer>("/jump", { to: "kingsnight" }),
    run: (on) => ask<HoldAnswer>("/run", { on }),
    change: (order) => ask<HoldAnswer>("/change", { order }),
    reset: () => ask<HoldAnswer>("/reset", {}),
    chat: (signal) => ask<HoldChatState>("/chat", undefined, signal),
    look: async (seen) => void (await ask("/seen", { seen })),
    say: async (text, seen, shot, on, signal) => {
      const r = await send("/chat", { text, seen, shot }, signal);
      const read = r.body!.pipeThrough(new TextDecoderStream()).getReader();
      let left = "";
      let ended = false;
      const piece = (line: string) => {
        if (!line.trim()) return;
        const one = JSON.parse(line) as HoldPiece;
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
