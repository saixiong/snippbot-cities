/** The floating city: what its page is given, and a client for its own small server. */
import { TownError } from "./types";
import type { SkyAnswer, SkyChatState, SkyClient, SkyPiece } from "./sky/types";
export type * from "./sky/types";
export type * from "./sky/page/folk";
import type { SkyFolkInside, SkyStreet } from "./sky/page/folk";
// The drawing brings a 3D library along, so the page loads it by itself when it is needed.
export type { SkyHandle, SkyTarget } from "./sky/mount";

/** Talks to the city's server at `base`. A refusal is an answer; only a broken line is an error. */
export function skyClient(base = "/api/skerry"): SkyClient {
  const send = async (
    path: string,
    body?: unknown,
    signal?: AbortSignal,
  ): Promise<Response> => {
    let r: Response;
    try {
      r = await fetch(
        base + path,
        body === undefined
          ? { signal }
          : {
              method: "POST",
              signal,
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body),
            },
      );
    } catch {
      throw new TownError("The floating city can't be reached.", "offline");
    }
    if (!r.ok) {
      const why = await r.json().then(
        (x: { error?: unknown }) => x?.error,
        () => null,
      );
      throw new TownError(
        typeof why === "string" && why
          ? why
          : `The floating city's server had a fault (${r.status}).`,
        "failed",
      );
    }
    return r;
  };
  const ask = async <T>(
    path: string,
    body?: unknown,
    signal?: AbortSignal,
  ): Promise<T> => (await (await send(path, body, signal)).json()) as T;
  return {
    state: (signal) => ask("/state", undefined, signal),
    act: (place, action, item) =>
      ask<SkyAnswer>("/act", { place, action, item }),
    inside: (id, signal) =>
      ask(`/inside?of=${encodeURIComponent(id)}`, undefined, signal),
    change: (order) => ask<SkyAnswer>("/change", { order }),
    chat: (signal) => ask<SkyChatState>("/chat", undefined, signal),
    look: async (seen) => void (await ask("/seen", { seen })),
    say: async (text, seen, shot, on, signal) => {
      const r = await send("/chat", { text, seen, shot }, signal);
      const read = r.body!.pipeThrough(new TextDecoderStream()).getReader();
      let left = "";
      let ended = false;
      const piece = (line: string) => {
        if (!line.trim()) return;
        const one = JSON.parse(line) as SkyPiece;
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
      if (!ended)
        throw new TownError("The answer broke off on its way here.", "offline");
    },
    wait: (hours) => ask<SkyAnswer>("/wait", { hours }),
    run: (on) => ask<SkyAnswer>("/run", { on }),
    reset: () => ask<SkyAnswer>("/reset", {}),
  };
}

/**
 * An hour of today in the city (`GET /api/skerry/day`, Python `skerry_hours.day`): with `of`, everybody of that
 * building or place then; without, everybody who walks in the streets then.
 */
export async function skyDay(hour: number, base?: string): Promise<SkyStreet>;
export async function skyDay(hour: number, base: string | undefined, of: string): Promise<SkyFolkInside>;
export async function skyDay(
  hour: number,
  base = "/api/skerry",
  of = "",
): Promise<SkyStreet | SkyFolkInside> {
  const q = `?hour=${Math.floor(hour) % 24}${of ? `&of=${encodeURIComponent(of)}` : ""}`;
  let r: Response;
  try {
    r = await fetch(`${base}/day${q}`);
  } catch {
    throw new TownError("The floating city can't be reached.", "offline");
  }
  if (!r.ok) throw new TownError(`The floating city's server had a fault (${r.status}).`, "failed");
  return (await r.json()) as SkyStreet | SkyFolkInside;
}
