/**
 * The street's crowd as the page uses it (`EarlyCrowd`, A24) when an hour passes: while the next hour is planned
 * the last hour's people stay out, nobody vanishes when its plan comes (whoever isn't sent out any more goes on
 * until a door), and the squares are as full as they will be within 2 s. The worker's plans are made here by
 * life's `Crowd` on the test city, and handed over as the worker hands them. Each check is also run on a crowd
 * with a fault planted, and must find it.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { Crowd } from "../src/sky/folk/crowd";
import { EarlyCrowd, LEAVE } from "../src/sky/folk/crowd-early";
import { planKey, type Engine, type FromEngine, type ToEngine } from "../src/sky/folk/crowd-engine";
import type { Walker } from "../src/sky/folk/errands";
import { stepAt } from "../src/sky/stroll";
import { city, NOW } from "./sky-life-city";
import { dayAt } from "./sky-life-day";

/** What the worker would send for an hour: life's plan of it, whole. */
function planOf(hour: number) {
  const { ways, air } = city();
  const c = Crowd.on(ways, air);
  c.sky(hour, "clear");
  c.setDay(dayAt(hour));
  const t = performance.now();
  let n = 0;
  while (!c.work(20)) n++;
  console.log(`plan of ${hour}: ${(performance.now() - t).toFixed(0)} ms in ${n} slices`);
  return { walkers: c.walkers, groups: c.groups, lost: c.lost };
}
/** An engine that only listens: what the crowd asks is kept, plans are handed in by the test. */
function standIn() {
  const asked: ToEngine[] = [];
  let on: ((m: FromEngine) => void) | null = null;
  const e: Engine = { send: (m) => void asked.push(m), listen: (f) => void (on = f), asked: "", base: "", failed: false, begun: Promise.resolve() };
  return { e, asked, give: (m: FromEngine) => on?.(m) };
}
/** Whether somebody stands at one of their ends or is indoors now: there they may go in. */
const atDoor = (w: Walker, t: number) => {
  const [i] = stepAt(w, t);
  const s = w.steps[i];
  if (s.go) return false;
  if (s.shown && s.shown[0] === 0 && s.shown[1] === 0) return true;
  return s.s <= 0.01 || s.s >= w.long - 0.01;
};
type Trace = { t: number; out: number; leavers: number; changed: boolean; squares: Record<string, number>; vanished: number }[];
let p13: ReturnType<typeof planOf>;
let p14: ReturnType<typeof planOf>;
/** The street through an hour that passes, a picture every 0.25 s; the next plan comes 2 s after the hour turns. */
function passHour(fault?: (c: EarlyCrowd) => void) {
  const s = standIn();
  const c = new EarlyCrowd(city().soups);
  // As on the page with a worker: no crowd of its own.
  Object.assign(c, { engine: s.e, alone: false });
  s.e.listen((m) => (c as unknown as { hear(m: FromEngine): void }).hear(m));
  let t = 1000;
  c.at(t, 13.5, "clear");
  s.give({ kind: "plan", key: planKey(13, NOW(13), false), day: 13, ...p13 });
  for (let i = 0; i < 8; i++) c.at((t += 0.25), 13.5, "clear");
  const before = c.at(t, 13.5, "clear").length;
  const trace: Trace = [];
  for (let i = 0; i < (LEAVE + 20) * 4; i++) {
    if (i > 40 * 4 && !c.leavers && trace.length && trace[trace.length - 1].leavers === 0) break;
    t += 0.25;
    if (i === 8) s.give({ kind: "plan", key: planKey(14, NOW(14), false), day: 14, ...p14 });
    const had = c.walkers;
    const changed = i >= 8;
    if (fault && changed) fault(c);
    const out = c.at(t, 14.2, "clear").length;
    const now = new Set(c.walkers);
    const gone = had === c.walkers ? [] : had.filter((w) => !now.has(w) && !atDoor(w, t));
    const vanished = gone.length;
    if (process.env.SHOW_VANISHED && gone.length && !fault)
      console.log(`gone at ${(t - 1000).toFixed(1)}: ${gone.map((w) => `${w.kind} ${stepAt(w, t)[0]}/${w.steps.length} round ${w.round.toFixed(0)}${w.flies ? " flies" : ""}${w.together ? " together" : ""}`).join("; ")}`);
    trace.push({ t, out, leavers: c.leavers, changed, squares: c.squares(), vanished });
  }
  return { before, trace, settled: trace[trace.length - 1].squares, asked: s.asked };
}
/** Fewer out at some picture than four in five of the fewer of the two hours; a square emptier 2 s after the plan than later; somebody gone on their way. */
function faults({ before, trace, settled }: ReturnType<typeof passHour>): string[] {
  const out: string[] = [];
  const after = trace[trace.length - 1].out;
  const least = Math.min(...trace.map((x) => x.out));
  if (least < 0.8 * Math.min(before, after)) out.push(`only ${least} out at one picture (${before} before, ${after} after)`);
  const first = trace.findIndex((x) => x.changed);
  const two = trace.find((x) => x.t >= trace[first].t + 2)!;
  for (const [sq, n] of Object.entries(settled))
    if (two.squares[sq] < 0.8 * n) out.push(`${sq}: ${two.squares[sq]} 2 s after the new hour, ${n} later`);
  const vanished = trace.reduce((n, x) => n + x.vanished, 0);
  if (vanished > 0) out.push(`${vanished} vanished on their way`);
  return out;
}

describe("the street when an hour passes", () => {
  let good: ReturnType<typeof passHour>;
  beforeAll(() => {
    p13 = planOf(13);
    p14 = planOf(14);
    good = passHour();
  }, 900_000);
  it("keeps everybody out until the next hour's plan, and nobody vanishes when it comes", () => {
    const first = good.trace.findIndex((x) => x.changed);
    console.log(
      `before ${good.before}; at the change ${good.trace[first].out} with ${good.trace[first].leavers} on their way in; ` +
        `after ${good.trace[good.trace.length - 1].out}; ${good.trace.reduce((n, x) => n + x.vanished, 0)} vanished; ` +
        `squares 2 s on ${JSON.stringify(good.trace.find((x) => x.t >= good.trace[first].t + 2)?.squares)}, settled ${JSON.stringify(good.settled)}`,
    );
    expect(faults(good)).toEqual([]);
    // Planted: whoever the new hour doesn't send out vanishes at once.
    const bad = passHour((c) => {
      const inner = c as unknown as { leaving: unknown[]; list: Walker[] };
      inner.leaving.length = 0;
      c.walkers = inner.list;
    });
    expect(faults(bad).length).toBeGreaterThan(0);
  }, 900_000);
  it("lets the leavers go at a door, within LEAVE seconds, and asks the worker for the new hour once", () => {
    const first = good.trace.findIndex((x) => x.changed);
    expect(good.trace[first].leavers).toBeGreaterThan(0);
    expect(good.trace.find((x) => x.t >= good.trace[first].t + LEAVE + 1)?.leavers ?? 0).toBe(0);
    const wants = good.asked.filter((m) => m.kind === "want");
    expect(wants.map((m) => (m as { key: string }).key)).toEqual([planKey(13, NOW(13), false), planKey(14, NOW(14), false)]);
  });
});
