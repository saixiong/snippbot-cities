/**
 * A worker that grows parts of the city (grown.ts), one after the other, and sends each back without copying; with
 * `later`, their fine parts follow, each in a message of its own, grown after all the parts are sent.
 */
import { type FineData, fineTransfers, growPart, type Part, transfers } from "./grown";

// all the city's modules, as on the page: some fill shared state as they load (homes.ts the taken set, which the
// ground and the trees keep clear of), so a worker with fewer of them grew another city (pictures differed)

const post = (m: unknown, t: ArrayBuffer[] = []) => (self as unknown as Worker).postMessage(m, t);
self.onmessage = (e: MessageEvent<{ parts: Part[]; later: boolean }>) => {
  try {
    const rests: [Part, (ms?: number) => FineData | null][] = [];
    for (const part of e.data.parts) {
      const p = growPart(part, {
        later: e.data.later,
        rest: (f) => rests.push([part, f]),
      });
      post(p, transfers(p));
    }
    if (e.data.later)
      for (const [part, rest] of rests) {
        const fine = rest()!;
        post({ part, fine }, fineTransfers(fine));
      }
  } catch (err) {
    // Firefox and Safari leave the name and the message out of the stack
    const what = String(err);
    const stack = (err as Error)?.stack ?? "";
    post({ error: stack.includes(what) ? stack : `${what}\n${stack}`.trim() });
  }
};
