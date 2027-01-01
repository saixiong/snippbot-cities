/**
 * A change of weather changes how fast cloth sways, never where it is (audit A37): the wind eases to the mood's and is
 * added up (look.ts windStep), and the sway's phase reads the time and the added-up wind (swayPhase), as cloth.ts does.
 */
import { describe, expect, it } from "vitest";
import { swayPhase, windStep } from "../src/zion/look";

const dt = 1 / 30;
/** the largest step of the phase from one picture to the next, over `secs` after a gale comes at 600 s */
const worstStep = (phase: (time: number, wind: number, windT: number) => number) => {
  let [wind, windT, time] = [0.35, 0, 0];
  let [worst, last] = [0, phase(0, wind, 0)];
  for (let i = 0; i < 30 * 620; i++) {
    const to = time >= 600 ? 1.6 : 0.35;
    ({ wind, windT } = windStep(wind, to, windT, dt));
    time += dt;
    const p = phase(time, wind, windT);
    if (time > 590) worst = Math.max(worst, Math.abs(p - last));
    last = p;
  }
  return worst;
};

describe("the wind", () => {
  it("a gale at 600 s moves the sway no faster than a gale blowing (one picture's step)", () => {
    const now = worstStep((time, _w, windT) => swayPhase(time, windT));
    // a picture's step in a steady gale: (1.1 + 1.6 * 1.6) / 30
    expect(now).toBeLessThanOrEqual(((1.1 + 1.6 * 1.6) / 30) * 1.0001);
    // planted: the old phase, time * (1.1 + wind * 1.6), leaps when the wind changes
    const old = worstStep((time, wind) => time * (1.1 + wind * 1.6));
    expect(old).toBeGreaterThan(5);
  });
  it("the wind comes round to the mood's within about ten seconds", () => {
    let [wind, windT] = [0.35, 0];
    for (let i = 0; i < 300; i++) ({ wind, windT } = windStep(wind, 1.6, windT, dt));
    expect(wind).toBeGreaterThan(1.6 - 0.1);
    expect(windT).toBeGreaterThan(0);
  });
});
