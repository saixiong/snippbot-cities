/**
 * The Hostile Audit's two walking checks over every errand (28 Dec): room at the chest at every point of every way
 * (1: 553 walked through a cable or rock in 21 places), and something under the feet at every point and every 0.3 between
 * (2: 71 errands in 29 places). Long: run it in parts side by side, `PARTS=6 PART=0` to `5` (every sixth errand); without
 * PART all of it. Each is shown to fail on the audit's own places, rebuilt as a way.
 */
import { describe, expect, it } from "vitest";
import type { P3 } from "../src/zion/base";
import { ERRANDS, where, type Errand, type Walk } from "../src/zion/life/errands";
import { cramped, footlessWays } from "../src/zion/life/checks";

const part = process.env.PART === undefined ? null : +process.env.PART;
const parts = +(process.env.PARTS ?? 4);
const mine = part === null ? ERRANDS : ERRANDS.filter((_, i) => i % parts === part);
/** An errand that walks these points and goes in (for the planted faults). */
const walking = (pts: P3[]): Errand => {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
  const w: Walk = { kind: "walk", pts, cum, speed: 1, load: null, hold: null, side: 0, dur: cum[cum.length - 1] };
  return { ...ERRANDS[0], id: "planted", steps: [w, { kind: "in", at: pts[pts.length - 1], dur: 10 }], period: w.dur + 10, offset: 0, turn: undefined };
};
const line = (a: P3, b: P3, n: number): P3[] => Array.from({ length: n + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n, a[2] + ((b[2] - a[2]) * i) / n] as P3);

/**
 * How far walkers hop sideways in one picture, 30 a second, beyond 1.5 times their pace (the side step turned at
 * once at bends, up to 1.7): the most over all of `errands`, each for its first ten minutes.
 */
const hops = (errands: readonly Errand[]) => {
  const dt = 1 / 30;
  let worst = { over: 0, id: "" };
  for (const e of errands) {
    let last: ReturnType<typeof where> | null = null;
    for (let t = 0; t < Math.min(e.period, 600); t += dt) {
      const w = where(e, t, false);
      if (last && !w.hidden && !last.hidden && w.i === last.i && w.step !== null) {
        const s = e.steps[w.i] as Walk;
        const over = Math.hypot(w.at[0] - last.at[0], w.at[2] - last.at[2]) - s.speed * dt * 1.5;
        if (over > worst.over) worst = { over, id: `${e.id} at ${w.at.map((v) => v.toFixed(1))}` };
      }
      last = w;
    }
  }
  return worst;
};
describe(`every errand's ways${part === null ? "" : `, part ${part} of ${parts}`}`, () => {
  it("keep room at the chest at every point (Hostile Audit 1)", () => {
    const bad = cramped(mine, 1);
    console.log("cramped", bad.length, "of", mine.length, JSON.stringify(bad.slice(0, 3)));
    expect(bad).toEqual([]);
    // Planted: the way over table-141's lower crown under the egg line from its mast, as 440 walked it on cdfb27c0e.
    expect(cramped([walking(line([-55.6, 159.5, -229.5], [-47.6, 159.5, -235.5], 16))], 1).map((f) => f.why.replace(/ \(.*$/, ""))).toEqual([expect.stringContaining("the cable egg kitchens-pans 1")]);
  });
  it("let nobody hop sideways at a bend", () => {
    // every seventh errand of this part, as the overall lead's r30b
    const w = hops(mine.filter((_, i) => i % 7 === 0));
    console.log("hop: the most beyond the pace in one picture", w.over.toFixed(3), w.id);
    expect(w.over).toBeLessThanOrEqual(0.1);
    // Planted: a walk with a right-angled bend and a side step square to each stretch, as before.
    const bend = walking([...line([0, 50, 0], [0, 50, 4], 8), ...line([0, 50, 4], [4, 50, 4], 8).slice(1)]);
    const st = bend.steps[0] as Walk;
    st.side = 0.6;
    st.room = st.pts.map(() => 0.6);
    const squareSide = (e: Errand): Errand => ({ ...e, steps: [{ ...st }, e.steps[1]] });
    expect(hops([squareSide(bend)]).over).toBeLessThanOrEqual(0.1);
    // the old way: the side step's direction from the stretch alone
    const oldAt = (t: number) => {
      const n = where(bend, t, false);
      const j = n.i === 0 ? Math.min(Math.floor((n.f * st.dur * st.speed) / 0.5), st.pts.length - 2) : 0;
      const [a, b] = [st.pts[j], st.pts[j + 1]];
      const face = Math.atan2(b[0] - a[0], b[2] - a[2]);
      return [-Math.cos(face) * 0.36, Math.sin(face) * 0.36];
    };
    const before = Math.hypot(oldAt(3.9)[0] - oldAt(4.1)[0], oldAt(3.9)[1] - oldAt(4.1)[1]);
    expect(before).toBeGreaterThan(0.1);
  });
  it("have something under the feet at every point and between (Hostile Audit 2)", () => {
    const bad = footlessWays(mine);
    console.log("footless ways", bad.length, "of", mine.length, JSON.stringify(bad.slice(0, 3)));
    expect(bad).toEqual([]);
    // Planted: the step off the end of the Hesitation's gallery onto nod-47's crown, two units through the air, as 29 walked it.
    expect(footlessWays([walking([[178.23, 139.19, 276.49], [180.39, 139.41, 276.28], [181.42, 139.51, 278.0], [182.1, 139.57, 278.0]])]).length).toBe(1);
  });
});
