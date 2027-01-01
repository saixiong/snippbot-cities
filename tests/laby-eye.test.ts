/**
 * Where the eye may stand (page/eye.ts): from the whole view at the lowest tilt it stood some 370 under
 * its target, under the ground; pan had no bounds. keepOut puts it out of the ground, the water, the wall, Anwe and the
 * Elders, and leaves free air as it is. Shown to fail on no keeping at all (the eye as it was).
 */
import { describe, expect, test } from "vitest";
import { keepOut } from "../src/laby/page/eye";
import { bed, ELDERS, elderMid, elderMost, trunkAt, valleyAt, WATER } from "../src/laby/plan";

type Keep = (p: readonly number[]) => number[];
const faults = (keep: Keep) => {
  const out: string[] = [];
  const [ux, uy, uz] = keep([40, -30, 120]);
  if (uy < Math.max(WATER, bed(ux, uz))) out.push("under the water");
  const [tx, ty, tz] = keep([3, 120, 4]);
  if (Math.hypot(tx, tz) < trunkAt(Math.atan2(tx, tz), ty)) out.push("inside Anwe");
  const e = ELDERS[0];
  const m = elderMid(e, e.h * 0.3);
  const [ex, ey, ez] = keep([m[0] + 0.5, e.h * 0.3, m[2]]);
  if (Math.hypot(ex - elderMid(e, ey)[0], ez - elderMid(e, ey)[2]) < elderMost(e, ey)) out.push("inside an Elder");
  const [wx, wy, wz] = keep([0, 100, 420]);
  if (Math.hypot(wx, wz) > valleyAt(Math.atan2(wx, wz), wy)) out.push("inside the wall");
  const free = keep([0, 260, 560]);
  if (free.some((v, i) => Math.abs(v - [0, 260, 560][i]) > 1e-9)) out.push("moved from free air");
  return out;
};

describe("where the eye may stand", () => {
  test("never under ground or water, never inside the wall, Anwe or an Elder; free air left as it is", () => {
    expect(faults(keepOut)).toEqual([]);
  });
  test("planted fault: no keeping at all", () => {
    expect(faults((p) => [...p])).toEqual(expect.arrayContaining(["under the water", "inside Anwe", "inside an Elder", "inside the wall"]));
  });
});
