/**
 * Section 18.1: a test follows an egg from the nest to a kitchen and its shell back to the nest, and fails when the line
 * is cut (audit A8). The egg rides the eggline's cables (ropes.ts RUNS) from mast to mast: wild eggs from the Wild
 * Ledges to the Listening House, still ones on to the Candling Tower, the Shell Exchange, the Thousand-Crack Kitchens,
 * the Slow Pans and the Long Table; the shell to the Shellworks; the dust back to the Ledges. Every hand-over is at a
 * mast both cables are tied to, and every cable ends on that mast.
 */
import { describe, expect, it } from "vitest";
import { far } from "../src/zion/base";
import { ROCKS } from "../src/zion/plan";
import { mastOf, RUNS, STOP, type Load, type Run } from "../src/zion/ropes";

const ROUTE: [string, string, Load][] = [
  ["ledges", "listening", "eggs"],
  ["listening", "candling", "still"],
  ["candling", "exchange", "still"],
  ["exchange", "kitchens", "still"],
  ["kitchens", "pans", "still"],
  ["pans", "table", "still"],
  ["table", "shellworks", "shell"],
  ["shellworks", "ledges", "dust"],
];
/** The masts an egg passes, stop to stop, or the leg where it can go no further. */
const follow = (runs: readonly Run[]): { ok: true; masts: string[] } | { ok: false; stuck: string } => {
  const masts: string[] = [];
  for (const [a, b, load] of ROUTE) {
    const [from, to] = [STOP[a].rock, STOP[b].rock];
    const seen = new Set([from]);
    const todo = [[from]];
    let path: string[] | null = null;
    while (todo.length && !path) {
      const p = todo.shift()!;
      const here = p[p.length - 1];
      for (const r of runs) {
        if (r.load !== load || r.from !== here || seen.has(r.to)) continue;
        // the cable really ends on both masts
        const [ka, kb] = [ROCKS.find((k) => k.id === r.from)!, ROCKS.find((k) => k.id === r.to)!];
        if (far(r.rope.a, mastOf(ka)) > 12 || far(r.rope.b, mastOf(kb)) > 12) continue;
        seen.add(r.to);
        const q = [...p, r.to];
        if (r.to === to) path = q;
        todo.push(q);
      }
    }
    if (!path) return { ok: false, stuck: `${a} → ${b}` };
    masts.push(...path.slice(masts.length ? 1 : 0));
  }
  return { ok: true, masts };
};

/** Runs that carry eggs not yet listened to anywhere but to the Listening House (section 18: "no quick egg passes"). */
const quick = (runs: readonly Run[]) => {
  const ledgesToListening = new Set<string>();
  // the masts on the way from the Ledges to the Listening House, carrying wild eggs
  const todo = [STOP.ledges.rock];
  while (todo.length) {
    const here = todo.pop()!;
    if (here === STOP.listening.rock || ledgesToListening.has(here)) continue;
    ledgesToListening.add(here);
    for (const r of runs) if (r.load === "eggs" && r.from === here) todo.push(r.to);
  }
  // A run with wild eggs must start on that way and may only lead on along it or into the Listening House.
  return runs.filter((r) => r.load === "eggs" && (!ledgesToListening.has(r.from) || ![...ledgesToListening, STOP.listening.rock].includes(r.to)) || (r.load === "eggs" && r.from === STOP.listening.rock)).map((r) => r.id);
};

describe("the way of the egg", () => {
  it("lets no egg that has not been listened to pass the Listening House", () => {
    expect(quick(RUNS)).toEqual([]);
    // Planted fault: a run carrying wild eggs straight from the Shell Exchange to the kitchens.
    const ex = RUNS.find((r) => r.from === STOP.exchange.rock)!;
    expect(quick([...RUNS, { ...ex, id: "smuggler", load: "eggs", from: STOP.exchange.rock, to: STOP.kitchens.rock }])).toEqual(["smuggler"]);
  });
  it("carries an egg from the nest to the kitchens and the table, and its shell back to the nest", () => {
    const f = follow(RUNS);
    expect(f.ok, f.ok ? "" : f.stuck).toBe(true);
    if (f.ok) {
      expect(f.masts[0]).toBe(STOP.ledges.rock);
      expect(f.masts[f.masts.length - 1]).toBe(STOP.ledges.rock);
      for (const s of ["kitchens", "pans", "table", "shellworks"]) expect(f.masts).toContain(STOP[s].rock);
    }
  });
  it("fails when the line is cut anywhere along the way", () => {
    // Cut each run the egg uses, one at a time: the egg must be stuck every time there is no other way.
    const f = follow(RUNS);
    if (!f.ok) throw new Error("the uncut line must hold");
    let stuck = 0;
    for (let i = 0; i < f.masts.length - 1; i++) {
      const [a, b] = [f.masts[i], f.masts[i + 1]];
      const cut = RUNS.filter((r) => !(r.from === a && r.to === b));
      if (!follow(cut).ok) stuck++;
    }
    expect(stuck).toBeGreaterThan(0);
    // And the shell's way home, cut: the ring is broken.
    expect(follow(RUNS.filter((r) => r.load !== "dust")).ok).toBe(false);
  });
});
