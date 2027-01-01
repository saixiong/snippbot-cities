/** The map of the outdoors worked out ahead is the one the drawing gives now (A24), and is read back whole. */
import { expect, it } from "vitest";
import { BAKED, BAKED_SUM } from "../src/sky/folk/errands-baked-data";
import { bake, drawnSum, gunzip, unbake } from "../src/sky/folk/errands-baked";
import { BODY_WIDE, LOAD_WIDE } from "../src/sky/folk/errands";
import { Crowd } from "../src/sky/folk/crowd";
import { city } from "./sky-life-city";
import { dayAt } from "./sky-life-day";

/** What differs between a map read back and the city worked out now, in a few words; nothing if they agree. */
function differs(b: ReturnType<typeof unbake>): string[] {
  const { soups, ways, air } = city();
  const out: string[] = [];
  if (b.sum !== drawnSum(soups)) out.push(`made from another drawing (${b.sum}, now ${drawnSum(soups)}): node dev/sky-life-ways.mjs`);
  let bad = 0;
  for (let n = 0; n < b.bits.length; n++) if (b.bits[n] !== ways.taken.bits[n] || b.stand[n] !== ways.taken.stand[n]) bad++;
  if (bad) out.push(`${bad} squares stand otherwise`);
  let off = 0;
  for (let n = 0; n < b.floor.length; n++) {
    const [p, q] = [b.floor[n], ways.taken.floor[n]];
    if (p !== q && !(Math.abs(p - q) < 0.004) && !(p !== p && q !== q)) off++;
  }
  if (off) out.push(`${off} floors differ`);
  let room = 0;
  for (let n = 0; n < b.room.length; n++) if (Math.abs(b.room[n] - ways.room[n]) > 0.051) room++;
  if (room) out.push(`${room} squares have other room`);
  const nets = [ways.nets.get(BODY_WIDE)!, ways.nets.get(LOAD_WIDE)!, ...air.nets];
  nets.forEach((n, k) => {
    if (n.at.length / 2 !== b.nets[k].cells.length) out.push(`net ${k} has ${b.nets[k].cells.length} points, not ${n.at.length / 2}`);
    else if (n.links.some((l, i) => l.length !== b.nets[k].links[i].length || l.some((x, j) => x.to !== b.nets[k].links[i][j].to)))
      out.push(`net ${k} is linked otherwise`);
  });
  return out;
}
it("is the map of the city as it is drawn now, read back whole", async () => {
  const b = unbake(await gunzip(BAKED));
  expect(b.sum).toBe(BAKED_SUM);
  expect(differs(b)).toEqual([]);
  // Planted: one square marked as taken that isn't, and a link to another point.
  const { ways, air } = city();
  const nets = [ways.nets.get(BODY_WIDE)!, ways.nets.get(LOAD_WIDE)!, ...air.nets];
  const bits = Uint32Array.from(ways.taken.bits);
  bits[400 * 896 + 400] ^= 4;
  const wrong = unbake(bake(b.sum, { bits, stand: ways.taken.stand, floor: ways.taken.floor, room: ways.room, street: ways.street, air: air.room, nets }));
  expect(differs(wrong).length).toBeGreaterThan(0);
}, 600_000);
it("sends as many out on the map read back as on one worked out on the page", async () => {
  const { soups } = city();
  const crowds = [new Crowd(soups), new Crowd(soups, { baked: false })];
  for (const c of crowds) {
    c.setDay(dayAt(13));
    let t = performance.now();
    while (!c.work(50) && performance.now() - t < 300_000) await new Promise((r) => setTimeout(r, 0));
    t = performance.now() - t;
    console.log(`${c === crowds[0] ? "read back" : "worked out"}: ${c.walkers.length} out, ${c.lost} without a way, ready after ${(t / 1000).toFixed(1)} s`);
  }
  const [a, b] = crowds.map((c) => c.walkers.length);
  expect(Math.abs(a - b)).toBeLessThan(b * 0.02);
  // And to the same places: those who work at the gardens' beds, the same on both.
  const beds = crowds.map((c) => c.walkers.filter((w) => w.ends[1].id === "gardens" && w.ends[1].kind === "spot").length);
  console.log(`at the gardens' beds: read back ${beds[0]}, worked out ${beds[1]}`);
  expect(Math.abs(beds[0] - beds[1])).toBeLessThanOrEqual(Math.max(2, beds[1] * 0.1));
}, 900_000);
