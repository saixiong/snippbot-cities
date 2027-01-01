/**
 * The books of the rules, as the drawing reads them: every building, how many live there, how many of them work and at
 * what. `books.data.ts` is written from the rules by `server/northhold_books.py`; a test there and one here say when
 * it is out of date. Whoever walks the streets is taken from here, one person once.
 */
import type { Folk } from "../land";
import { BOOKS } from "./books.data";

export interface House {
  id: string;
  role: string;
  tier: number;
  folk: Folk;
  /** how many live there when a city begins */
  p: number;
  /** how many of them work: at the household's job for a home, in the trade for a shop */
  hands: number;
  /** a home's job (`deeplode`, `watch`, `goods` ...), or the building's own id for a trade */
  job: string;
  names: readonly string[];
}
export const HOUSES: readonly House[] = BOOKS.map(([id, role, tier, folk, p, hands, job, names]) => ({ id, role, tier, folk: folk as Folk, p, hands, job, names }));
export const BOOK: ReadonlyMap<string, House> = new Map(HOUSES.map((h) => [h.id, h]));

/**
 * Which of a household may go on this errand, and isn't on another: with `jobs`, somebody of a household whose work it is
 * (a home's job, or a trade's role), its hands first; without, one who has no work of their own (a home's kin, those who
 * live over a shop but don't work in it). `taken` holds the ones already out, as bits.
 */
export const freeOne = (h: House, taken: ReadonlyMap<string, number>, jobs: readonly string[] | null): { house: House; n: number } | null => {
  if (jobs && !jobs.includes(h.job) && !jobs.includes(h.role)) return null;
  // With a job: its hands first, then the rest of the household, who help when there is more than the hands can carry.
  const [lo, hi] = jobs ? [0, h.p] : [h.hands, h.p];
  const used = taken.get(h.id) ?? 0;
  for (let n = lo; n < Math.min(hi, 30); n++) if (!(used & (1 << n))) return { house: h, n };
  return null;
};
const byKey = new Map<string, House[]>();
/** Homes (and, for a trade's work, the trades) of a people on a level whose work is one of `jobs`; null for any. */
export const homesOf = (folk: Folk | null, tier: number | null, jobs: readonly string[] | null): House[] => {
  const key = `${folk} ${tier} ${jobs?.join(",")}`;
  let v = byKey.get(key);
  if (!v) {
    v = HOUSES.filter((h) => (folk === null || h.folk === folk) && (tier === null || h.tier === tier) && h.p > 0 && (jobs ? jobs.includes(h.job) || jobs.includes(h.role) : h.role !== "hall"));
    byKey.set(key, v);
  }
  return v;
};
