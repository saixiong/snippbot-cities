/**
 * The rules lane's speed-ups in life's street (A24), each against the slow way it replaces, and each run once
 * with a fault planted, which it must find:
 * - fairies given their times (`Spacer.count`): runs of moments at one point added as trapezoids count the same
 *   meetings as every moment against every moment;
 * - no search between two pieces of ground or air that don't hang together (`piecesOf`, `Ways.joined`): two
 *   squares are of one piece exactly when a search square by square finds a way between them.
 */
import { describe, expect, it } from "vitest";
import { cellOf, midOf, piecesOf } from "../src/sky/folk/errands-floor";
import { BODY_WIDE } from "../src/sky/folk/errands";
import { Spacer } from "../src/sky/folk/flight";
import { outAt } from "../src/sky/stroll";
import { city, walkersAt } from "./sky-life-city";

type Inner = { seen: Map<number, number[]>; many: number; count(pts: Float32Array, len: number, bad: Uint16Array): void };
/** How near two fairies may come (flight.ts `NEAR`). */
const NEAR = 0.8;
/** The meetings of a round with those given their times, moment by moment, as before the speed-up. */
function slowCount(sp: Inner, pts: Float32Array, len: number): Uint16Array {
  const bad = new Uint16Array(len);
  const all: number[] = [];
  for (const list of sp.seen.values()) for (let q = 0; q < list.length; q += 5) for (let n = 0; n < list[q + 4]; n++) all.push(list[q], list[q + 1], list[q + 2], list[q + 3] + n);
  for (let m = 0; m < len; m++) {
    if (!pts[m * 4 + 3]) continue;
    const [x, y, z] = [pts[m * 4], pts[m * 4 + 1], pts[m * 4 + 2]];
    for (let q = 0; q < all.length; q += 4) {
      if (Math.abs(all[q + 1] - y) > NEAR || Math.abs(all[q] - x) > NEAR * 2 || Math.abs(all[q + 2] - z) > NEAR * 2) continue;
      // The same neighbourhood as the quick count: the squares of NEAR round it.
      const near = Math.abs(Math.floor(all[q] / NEAR) - Math.floor(x / NEAR)) <= 1 && Math.abs(Math.floor(all[q + 2] / NEAR) - Math.floor(z / NEAR)) <= 1;
      if (near && Math.hypot(all[q] - x, all[q + 1] - y, all[q + 2] - z) < NEAR) bad[(((m - all[q + 3]) % len) + len) % len]++;
    }
  }
  return bad;
}
const track = (w: Parameters<typeof outAt>[0], len: number) => {
  const pts = new Float32Array(len * 4);
  for (let n = 0; n < len; n++) {
    const p = outAt(w, n * 0.2);
    pts.set([p.x, p.y, p.z, p.shown > 0 ? 1 : 0], n * 4);
  }
  return pts;
};

describe("the street's speed-ups count and find what the slow ways did", () => {
  it("counts the fairies' meetings as moment by moment does", () => {
    const flyers = walkersAt(13).flyers.filter((w) => !w.together).slice(0, 70);
    const sp = new Spacer(outAt);
    const inner = sp as unknown as Inner;
    let compared = 0;
    let differ = 0;
    for (const w of flyers) {
      const len = Math.round(Math.min(w.round, 480) / 0.2);
      const pts = track(w, len);
      if (compared < 25 && inner.seen.size) {
        const quick = new Uint16Array(len);
        inner.count(pts, len, quick);
        const slow = slowCount(inner, pts, len);
        if (quick.some((v, i) => v !== slow[i])) differ++;
        compared++;
      }
      sp.add(w);
    }
    console.log(`compared ${compared} rounds, ${differ} differ`);
    expect(compared).toBeGreaterThan(10);
    expect(differ).toBe(0);
    // Planted: a run of moments kept one moment too short.
    for (const list of inner.seen.values()) for (let q = 0; q < list.length; q += 5) if (list[q + 4] > 3) list[q + 4]--;
    const w = flyers[flyers.length - 1];
    const len = Math.round(Math.min(w.round, 480) / 0.2);
    const pts = track(w, len);
    const quick = new Uint16Array(len);
    inner.count(pts, len, quick);
    for (const list of inner.seen.values()) for (let q = 0; q < list.length; q += 5) if (list[q + 4] >= 3) list[q + 4]++;
    const slow = slowCount(inner, pts, len);
    expect(quick.some((v, i) => v !== slow[i])).toBe(true);
  }, 600_000);

  it("calls two squares one piece exactly when a search finds a way between them", () => {
    const { ways } = city();
    const label = piecesOf(ways.room, BODY_WIDE);
    // Squares with room, by lot but always the same: half on the streets, half anywhere.
    const free: number[] = [];
    for (let n = 0; n < label.length; n += 97) if (label[n]) free.push(n);
    let seed = 7;
    const pick = () => free[(seed = (seed * 16807) % 2147483647) % free.length];
    const pairs: [number, number][] = Array.from({ length: 60 }, () => [pick(), pick()]);
    const wrong = (lab: Int32Array) =>
      pairs.filter(([a, b]) => {
        const one = lab[a] !== 0 && lab[a] === lab[b];
        const found = !!ways.way(midOf(a), midOf(b), { need: BODY_WIDE, most: 1e9 });
        return one !== found;
      }).length;
    const joinedPairs = pairs.filter(([a, b]) => label[a] === label[b]).length;
    console.log(`${pairs.length} pairs, ${joinedPairs} on one piece`);
    expect(joinedPairs).toBeGreaterThan(5);
    expect(joinedPairs).toBeLessThan(pairs.length);
    expect(wrong(label)).toBe(0);
    // Planted: every square with room called one piece.
    expect(wrong(label.map((v) => (v ? 1 : 0)))).toBeGreaterThan(0);
    expect(cellOf(...midOf(pairs[0][0]))).toBe(pairs[0][0]);
  }, 600_000);
});
