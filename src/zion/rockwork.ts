/**
 * A worker that makes rock (world.ts): it is sent parcels of bodies and sends back each parcel's arrays, their buffers
 * handed over, not copied. Several of these make the city's rock at once while the page makes everything else.
 */
import { drawBody, drawMass, Strips, type RockArrays } from "./rockmesh";
// (a worker bundle can't split, so the plan comes with it rather than when a share is asked for)
import { rockShares } from "./rockjobs";
import type { Body } from "./stone";

export interface RockJob {
  parcels: { key: string; bodies: Body[] }[];
  fine: number;
}
export interface RockDone {
  /** how long the drawing took in the worker, and when it was asked (performance.timeOrigin + now) */
  ms?: number;
  parcels: { key: string; a: RockArrays }[];
}
const me = self as unknown as { onmessage: ((e: MessageEvent<RockJob>) => void) | null; postMessage: (m: RockDone, t: Transferable[]) => void };
me.onmessage = (e) => {
  // given its share (prestart.ts) it works out its parcels from the plan itself
  const job = e.data as RockJob & { share?: number; of?: number };
  const list = job.share === undefined ? job.parcels : rockShares(job.of!)[job.share];
  const t0 = performance.now();
  const parcels = list.map(({ key, bodies }) => {
    const s = new Strips();
    for (const b of bodies) (b.street ? drawBody : drawMass)(s, b, -44, job.fine);
    return { key, a: s.arrays() };
  });
  me.postMessage({ parcels, ms: Math.round(performance.now() - t0) }, parcels.flatMap(({ a }) => [a.pos.buffer, a.nor.buffer, a.loc.buffer, a.idx.buffer]));
};
