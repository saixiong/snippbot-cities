/**
 * The audit's check of A33 (high-skerry-files/lanes/AUDIT.md): when people go to bed or get up, nobody's body jumps.
 * Every one of the 770 buildings is seated at one hour with the rules' people (dev/sky-rooms-folk.py, seed 5), left to
 * settle while looked at on every floor, then seated at the next hour. Then:
 *  - at the change itself, whoever is there before and after must not move more than half a unit, on the floor or to
 *    another floor;
 *  - for three minutes after it, picture by picture (a quarter second), nobody in sight may move more than one unit in
 *    one picture (the fastest walk is under half a unit), and nobody may stay hidden in a stair more than 10 seconds
 *    longer than the stair takes (life's STAIR_SECS, 2.5 s a floor).
 * None of these is allowed: every one is printed with house, person and how far, so that it can be named.
 * Known limit, not checked here: whoever comes in from the street or goes out appears or goes at once (the street's door
 * is not walked to indoors). On feat 42608cc3d the change alone found 5 to 50 %.
 */
import { execFileSync } from "node:child_process";
import { expect, test } from "vitest";
import { Inside } from "../src/sky/inside";
import { Life } from "../src/sky/life";
import type { SkyTied } from "../src/sky/types";
import { asked, IDS, levels, mats } from "./model";
import { PYTHON } from "./python";

const PAIRS = [
  [21, 22],
  [22, 23],
  [5, 6],
  [6, 7],
] as const;
const DT = 0.25;
const AFTER = 180;
const STEP = 1;
// life.ts STAIR_SECS: seconds in a stair for each floor; and what more is allowed in it.
const STAIR_SECS = 2.5;
const HIDDEN = 10;
type Person = SkyTied & { floor?: number; asleep?: boolean };
const books: Record<string, Record<string, Person[]>> = JSON.parse(
  execFileSync(PYTHON, [`${import.meta.dirname}/../dev/sky-rooms-folk.py`, ...[...new Set(PAIRS.flat())].map(String)], {
    env: { ...process.env, PYTHONPATH: `${import.meta.dirname}/../server` },
    maxBuffer: 1 << 28,
  }).toString(),
);
// For showing it fail quickly: every so many buildings only. PART=n of PARTS: one share of the houses, to run at once.
const EVERY = Number(process.env.SKY_AUDIT_EVERY ?? 1);
const PARTS = Number(process.env.PARTS ?? 1);
const PART = Number(process.env.PART ?? 1);
const MINE = IDS.filter((_, i) => i % EVERY === 0 && i % PARTS === PART - 1);

// Planted (SKY_AUDIT_OLD=1): everybody put where the hour asks at once, as before 28 Dec. It must fail.
if (process.env.SKY_AUDIT_OLD) Life.walkFloors = false;

// Life's own clock (seen() counts the last second) moves with the steps, a quarter second a picture, so that a busy PC
// can't change the result (the lead's whole run of 11:19 under load, A34).
// SKY_AUDIT_SLOW=1: working out the change of the hour takes 1.2 s by the clock, as a big house can on a slow phone
// (the Steps: 0.45 s on this PC when quiet). A slow change is still one picture: it must pass too (A34).
let clock = 0;
Life.clock = () => clock;
if (process.env.SKY_AUDIT_SLOW) {
  // The time passes inside the work of the change (life's private change(), called by sync()).
  const L = Life.prototype as unknown as { change?: (...a: unknown[]) => unknown };
  const change = L.change;
  if (!change) throw new Error("life.ts has no change() any more: SKY_AUDIT_SLOW needs a new place to be slow");
  L.change = function (this: Life, ...a: unknown[]) {
    const r = change.apply(this, a);
    clock += 1200;
    return r;
  };
}

test("A33: at bedtime and getting up nobody's body jumps, on a floor or between floors, nor stays hidden", () => {
  // A share with no houses would pass by checking nothing.
  expect(MINE.length, `PART ${PART} of ${PARTS}, every ${EVERY}`).toBeGreaterThan(0);
  const faults: string[] = [];
  const counts: string[] = [];
  for (const [h0, h1] of PAIRS) {
    let both = 0;
    let atChange = 0;
    let later = 0;
    let hid = 0;
    for (const id of MINE) {
      const a = { ...asked(id), what: "", now: "", owner: "" };
      Inside.hour = h0;
      const it = new Inside({ ...a, people: books[String(h0)][id] } as never, mats, levels(id));
      while (!it.ready) it.build();
      const life = new Life(it, mats);
      it.seat({ ...a, people: books[String(h0)][id] } as never);
      life.sync();
      // The house is looked at, as when a visitor has it open, in the page's order (alone.ts: move, then draw, every
      // picture). Unlooked, nobody sees it and they may be there at once; looked at twice with no step between, the
      // house stands still (reduced motion) and they are there at once too.
      for (let n = 0; n < 40; n++) {
        clock += DT * 1000;
        life.move(DT);
        life.look(99);
      }
      const before = new Map(life.doing().map((d) => [d.id, d] as const));
      Inside.hour = h1;
      it.seat({ ...a, people: books[String(h1)][id] } as never);
      life.sync();
      let last = new Map(life.doing().map((d) => [d.id, d] as const));
      for (const d of last.values()) {
        const b = before.get(d.id);
        if (!b) continue;
        both++;
        const far = b.at.distanceTo(d.at);
        if (far > 0.5) {
          atChange++;
          faults.push(`${h0}->${h1} at the change: ${id} ${d.id} ${far.toFixed(1)}${b.floor !== d.floor ? ` (floor ${b.floor} to ${d.floor})` : ""}`);
        }
      }
      // The pictures after the change, one by one.
      const hiddenSince = new Map<string, number>();
      const told = new Set<string>();
      for (let t = DT; t <= AFTER; t += DT) {
        clock += DT * 1000;
        life.move(DT);
        life.look(99);
        const now = new Map(life.doing().map((d) => [d.id, d] as const));
        for (const d of now.values()) {
          const p = last.get(d.id);
          if (p && !p.hidden && !d.hidden) {
            const far = p.at.distanceTo(d.at);
            if (far > STEP) {
              later++;
              faults.push(`${h0}->${h1} ${t.toFixed(2)} s after: ${id} ${d.id} ${far.toFixed(1)}${p.floor !== d.floor ? ` (floor ${p.floor} to ${d.floor})` : ""} doing ${p.does} -> ${d.does}`);
            }
          }
          if (d.hidden) {
            const since = hiddenSince.get(d.id) ?? t;
            hiddenSince.set(d.id, since);
            const may = STAIR_SECS * Math.max(1, Math.abs(d.to - d.floor)) + HIDDEN;
            if (t - since > may && !told.has(d.id)) {
              told.add(d.id);
              hid++;
              faults.push(`${h0}->${h1}: ${id} ${d.id} hidden in a stair over ${may} s from ${since.toFixed(1)} s (floor ${d.floor} to ${d.to}, stage ${d.leaving})`);
            }
          } else hiddenSince.delete(d.id);
        }
        last = now;
      }
      it.destroy();
    }
    counts.push(`${h0}->${h1}: ${both} there before and after in ${MINE.length} houses; jump at the change ${atChange}, in a picture after ${later}, hidden too long ${hid}`);
  }
  console.log(`A33 PART ${PART} of ${PARTS}:\n${counts.join("\n")}\n${faults.length} faults${faults.length ? `:\n${faults.slice(0, 40).join("\n")}` : ""}`);
  expect(faults.slice(0, 12), `${faults.length} faults`).toEqual([]);
}, 3_600_000);
