/**
 * The rock's parcels shared out among n workers (world.ts, rockwork.ts): parcels of 370 by 340, the biggest first, each
 * to the worker with the fewest bodies so far. A rock worker given its share by prestart.ts works it out itself.
 */
import { DEPTH, ROCKS, WIDE } from "./plan";
import type { Body } from "./stone";

export function rockShares(many: number): { key: string; bodies: Body[] }[][] {
  const parcels = new Map<string, Body[]>();
  for (const k of ROCKS) {
    const key = `${Math.floor((k.x + WIDE) / 370)},${Math.floor((k.z + DEPTH) / 340)}`;
    parcels.set(key, [...(parcels.get(key) ?? []), ...k.bodies]);
  }
  const jobs: { key: string; bodies: Body[] }[][] = Array.from({ length: many }, () => []);
  const load = new Array(many).fill(0);
  for (const [key, bodies] of [...parcels].sort((p, q) => q[1].length - p[1].length)) {
    const w = load.indexOf(Math.min(...load));
    jobs[w].push({ key, bodies });
    load[w] += bodies.length;
  }
  return jobs;
}
