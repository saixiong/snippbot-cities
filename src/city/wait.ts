import { TownError } from "../types";

/**
 * The answer, or an error with `why` when it hasn't come in so many milliseconds. What was asked for may still be done.
 * `end`: the page has closed, and nobody waits any more.
 */
export function answered<T>(
  work: Promise<T>,
  ms: number,
  why: string,
  end?: AbortSignal,
) {
  let t: ReturnType<typeof setTimeout>;
  const stop = () => clearTimeout(t);
  const late = new Promise<never>((_, no) => {
    if (!end?.aborted) t = setTimeout(() => no(new Late(why)), ms);
  });
  end?.addEventListener("abort", stop);
  return Promise.race([work, late]).finally(() => {
    stop();
    end?.removeEventListener("abort", stop);
  });
}
/**
 * The same for what only reads: the request itself ends with the time, and with the page.
 */
export function asked<T>(
  ask: (signal: AbortSignal) => Promise<T>,
  ms: number,
  why: string,
  end?: AbortSignal,
) {
  const stop = new AbortController();
  const off = () => stop.abort();
  if (end?.aborted) off();
  end?.addEventListener("abort", off);
  return answered(ask(stop.signal), ms, why, end).finally(() => {
    off();
    end?.removeEventListener("abort", off);
  });
}
/** (A `TownError`, so its words are shown.) */
export class Late extends TownError {
  constructor(why: string) {
    super(why, "failed");
  }
}
