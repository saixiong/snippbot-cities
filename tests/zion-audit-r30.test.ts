/**
 * The overall lead's second Hostile Audit, made into
 * expectations, each with a planted fault:
 * - A2: from Old Vermeil's lane, 6 to 12 h and 23 to 5 h, with 1, 2 and 3 page steps (50 ms) between two pictures,
 *   nobody pops near the eye (on 467a46635: 0, 486, 486 and 0, 201, 202). Planted: the hour put there at once.
 * - N1: walkers move sideways no more than 0.1 beyond their pace in one picture (30 a second), every seventh errand
 *   (on 467a46635: 225 of 1,003 people over 0.1, worst 1.72). Planted: the side step flipped across at a bend.
 * - A18: the old phoenix's fall starts where its hang ends (on 467a46635 it leapt 6 units in one picture).
 */
import { describe, expect, it } from "vitest";

describe("zionnel audit, R30", () => {
  it("A2: no frame rate brings the hour's jump back: nobody pops with 1, 2 or 3 page steps a picture", async () => {
    const THREE = await import("three");
    const { life } = await import("../src/zion/life/index");
    const { easeHour } = await import("../src/zion/page/hours");
    const stuff = { plain: new THREE.MeshStandardMaterial(), glow: new THREE.MeshBasicMaterial() };
    const eye = new THREE.Vector3(206, 114.9, 121.5);
    const run = (a: number, b: number, per: number, step: (h: number, to: number) => number) => {
      const l = life({ small: false, stuff });
      let [hour, t, pops] = [a, 100, 0];
      for (let k = 0; k < 40; k++) l.tick((t += 0.05), hour, eye);
      for (let k = 0; k < 80 && Math.abs(((hour - b + 36) % 24) - 12) > 0.01; k++) {
        for (let j = 0; j < per; j++) hour = step(hour, b);
        l.tick((t += 0.05 * per), hour, eye);
        pops += l.last.pops;
      }
      for (let k = 0; k < 40; k++) l.tick((t += 0.05), hour, eye), (pops += l.last.pops);
      return pops;
    };
    const out: Record<string, number> = {};
    for (const [a, b] of [[6, 12], [23, 5]]) for (const per of [1, 2, 3]) out[`${a}-${b} x${per}`] = run(a, b, per, easeHour);
    console.log("A2 pops", JSON.stringify(out));
    expect(Object.values(out).every((n) => n === 0)).toBe(true);
    // Planted: the hour put there in one step, from 6 to 12 (a real jump: life must put everybody where the hour says).
    expect(run(6, 12, 1, (_h, to) => to)).toBeGreaterThan(0);
  }, 900_000);

  it("N1: nobody hops sideways at a bend (no more than 0.1 beyond the pace in one picture)", async () => {
    const { ERRANDS, where } = await import("../src/zion/life/errands");
    const dt = 1 / 30;
    const hops = (side: (e: (typeof ERRANDS)[number], w: ReturnType<typeof where>) => number[]) => {
      let [over, worst] = [0, 0];
      const who = new Set<number>();
      let name = "";
      for (let i = 0; i < ERRANDS.length; i += 7) {
        const e = ERRANDS[i];
        let last: { at: number[]; i: number; hidden?: boolean; step: unknown } | null = null;
        for (let t = 0; t < Math.min(e.period, 600); t += dt) {
          const w = where(e, t, false);
          const at = side(e, w);
          if (last && !w.hidden && !last.hidden && w.i === last.i && w.step !== null) {
            const s = e.steps[w.i] as { speed?: number };
            const d = Math.hypot(at[0] - last.at[0], at[2] - last.at[2]) - (s.speed ?? 0) * dt * 1.5;
            if (d > 0.1) over++, who.add(i);
            if (d > worst) (worst = d), (name = `${e.id} near ${at.map((v) => v.toFixed(1))}`);
          }
          last = { at, i: w.i, hidden: w.hidden, step: w.step };
        }
      }
      return { over, people: who.size, worst, name };
    };
    const now = hops((_e, w) => w.at);
    console.log("N1", JSON.stringify(now), "of", Math.ceil(ERRANDS.length / 7));
    expect(now.people).toBe(0);
    // Planted: every walker thrown 0.6 to the other side whenever the stretch it is on changes (a hard flip at a bend).
    const flipped = hops((_e, w) => {
      const k = (w as { stretch?: number }).stretch ?? Math.floor(w.at[0] + w.at[2]);
      const s = k % 2 ? 0.6 : -0.6;
      return [w.at[0] + s, w.at[1], w.at[2]];
    });
    expect(flipped.people).toBeGreaterThan(10);
  }, 900_000);

  it("A18: the old phoenix's fall begins where its hang ends", async () => {
    const { BURN, burnAt } = await import("../src/zion/life/burning");
    const end = BURN.climb + BURN.hang;
    const dt = 1 / 60;
    const a = burnAt(end - dt)!.bird!;
    const b = burnAt(end + dt)!.bird!;
    const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    // its own pace just before and after, for scale
    const c = burnAt(end - 3 * dt)!.bird!;
    const pace = Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]) / 2;
    console.log("A18 step over the turn", d.toFixed(3), "against its pace", pace.toFixed(3), "per picture");
    expect(d).toBeLessThan(Math.max(pace * 4, 0.5));
  }, 120_000);
});
