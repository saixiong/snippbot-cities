/**
 * The audit's checks of the crowd in the street as the page sends it out (life's `walkerOf` / `flyerOf` on the drawn
 * city, through the life lane's own test city). Finding A19 in high-skerry-files/lanes/AUDIT.md.
 */
import { describe, expect, it } from "vitest";
import { CASTLE, SPOT } from "../src/sky/plan";
import { BUILDING } from "../src/sky/register";
import { outAt } from "../src/sky/stroll";
import { walkersAt } from "./sky-life-city";

const R = 14;

describe("A19: busy at the squares (PEOPLE.md 6; measure of the overall lead's review 13, 28 Dec)", () => {
  // The six squares: PEOPLE.md's market (the Oddments), station, landing, gardens and castle, and Argent Court.
  const SIX = ["oddments", "station", "landing", "gardens", "castle", "court"];
  // The castle's square by its forecourt as people see it (life and review 17, 28 Dec 09:20; AUDIT.md decisions):
  // the court before the hall, the great stair and its foot, not a ring round its middle.
  const forecourt = (x: number, z: number) => Math.abs(x - CASTLE[0]) < 9 && z - CASTLE[1] > 11 && z - CASTLE[1] < 38;
  for (const hour of [13, 20])
    it(`at ${hour}:00 at least 40 people within 14 units of each of the six squares (the castle: its forecourt)`, () => {
      const { all, flyers } = walkersAt(hour);
      const ws = [...all, ...flyers];
      const thin: string[] = [];
      for (const id of SIX) {
        const s = SPOT[id];
        let n = 0;
        for (const t of [100, 400, 700]) {
          const pts = ws.map((w) => outAt(w, t)).filter((p) => p.shown > 0);
          n += pts.filter((p) => (id === "castle" ? forecourt(p.x, p.z) : Math.hypot(p.x - s.x, p.z - s.z) < R)).length / 3;
        }
        if (n < 40) thin.push(`${id} ${n.toFixed(0)}`);
      }
      expect(thin).toEqual([]);
    }, 600_000);
});

describe("A20: the nineteen are drawn once, and nobody jumps", () => {
  const NAMED = ["philippa", "ambrose", "isaura", "corvane", "celestine", "ysolde", "oona", "hollis", "linnet"];
  it("no named citizen walks in the crowd while the page draws them by name", () => {
    const { all, flyers, day } = walkersAt(13);
    const named = new Set([...NAMED, ...day.out.filter((o) => o[3] === "citizen").map((o) => o[0])]);
    const twice = [...all, ...flyers].filter((w) => named.has(w.book)).map((w) => w.book);
    expect(twice).toEqual([]);
  }, 600_000);
  it("nobody moves more than three times their pace in a second, nor flies further than 1.5 units", () => {
    const { all, flyers } = walkersAt(13);
    const jumps: string[] = [];
    for (const w of [...all, ...flyers]) {
      let prev = outAt(w, 0);
      for (let t = 1; t <= 300; t++) {
        const p = outAt(w, t);
        const d = Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z);
        // a jump counts where it is seen: half out of a door or more, before and after
        if (d > Math.max(3 * w.speed, 1.5) && Math.min(p.shown, prev.shown) >= 0.5) jumps.push(`${w.book} ${d.toFixed(1)} at ${t}s`);
        prev = p;
      }
    }
    expect(jumps.slice(0, 8), `${jumps.length} jumps`).toEqual([]);
  }, 600_000);
});

describe("A21: an errand followed for five minutes makes sense", () => {
  it("at 13:00 at most one in five goes the whole way and back in under two minutes", () => {
    const { all, flyers } = walkersAt(13);
    const ws = [...all, ...flyers];
    const quick = ws.filter((w) => w.round < 120).length;
    expect(quick / ws.length, `${quick} of ${ws.length}`).toBeLessThanOrEqual(0.2);
  }, 600_000);
  it("whoever is said to carry something on the way has it in hand on the way", () => {
    const { all, flyers } = walkersAt(13);
    const LOAD = /handcart|barrow|basket|crate|letter|bag|box|flask|bucket|tray|scroll|papers|ledger|sack|bundle|bolt/i;
    const empty: string[] = [];
    for (const w of [...all, ...flyers])
      for (let t = 0; t <= 300; t += 2) {
        const p = outAt(w, t);
        // the names of the two ends are not loads ("The Drip Tray")
        const said = w.ends.reduce((t, e) => t.split(BUILDING[e.id]?.name ?? "(no name)").join(""), p.say());
        if ((p.move === "walk" || p.move === "fly") && LOAD.test(said) && !p.carries) {
          empty.push(`${w.book} (${w.people}): ${p.say()}`);
          break;
        }
      }
    expect(empty.slice(0, 6), `${empty.length} empty-handed`).toEqual([]);
  }, 600_000);
});

describe("A27: a one-way errand is walked once, not over and over", () => {
  it("whoever ends indoors (home from school ...) doesn't come out at the start again within five minutes", () => {
    const { all, flyers } = walkersAt(13);
    const again = [...all, ...flyers]
      .filter((w) => {
        const last = w.steps[w.steps.length - 1] as { shown?: [number, number] };
        return last.shown?.[0] === 0 && last.shown?.[1] === 0 && w.round < 300;
      })
      .map((w) => `${w.book} ${w.code} every ${w.round.toFixed(0)} s`);
    expect(again.slice(0, 6), `${again.length} one-way errands walked again within five minutes`).toEqual([]);
  }, 600_000);
});
