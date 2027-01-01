/**
 * Everything rests on something (PARALLEL.md, section 17 "floating rocks"): every mass of every rock that does not rise
 * out of the fog has rock under its foot, at its middle or round it at 0.3 of its breadth: a mass that starts lower,
 * whose top there lies from 2.5 under the foot up into the mass (embedded)
 * (masses sink into the crown they stand on, up to 14 seen; a Nod balances
 * on a small contact and a table's cap overhangs its pedestal, so contact, not cover, is asked). Fallen stone beside
 * a foot counts too where it lies above 30, over the fog. Shown to fail on a mass lifted 30 into the air.
 */
import { describe, expect, it } from "vitest";
import { sin, cos, TAU } from "../src/zion/base";
import { ROCKS, type Rock } from "../src/zion/plan";
import { place, type Body } from "../src/zion/stone";
import { topAt } from "../src/zion/strewn";

const floating = (rocks: readonly Rock[]) => {
  const out: string[] = [];
  for (const k of rocks)
    k.bodies.forEach((b: Body, i) => {
      if (b.lo < -30 || (b.aside && b.lo <= 30)) return;
      let over = 0;
      for (let j = 0; j < 9; j++) {
        const [a, f] = [(j / 8) * TAU, j === 8 ? 0 : 0.3];
        const p = place(b, [sin(a) * b.r * f, b.lo, cos(a) * b.r * f]);
        if (k.bodies.some((o, oi) => oi !== i && o.lo < b.lo - 1 && topAt(o, p[0], p[2]) >= b.lo - 2.5 && topAt(o, p[0], p[2]) <= Math.max(b.top, b.lo + 16))) over++;
      }
      if (over === 0) out.push(`${k.id}/${i}`);
    });
  return out;
};

describe("zionnel rock rests on rock", () => {
  it("has no mass standing on nothing", () => {
    expect(floating(ROCKS)).toEqual([]);
  });
  it("fails on a mass lifted into the air", () => {
    const k = ROCKS.find((r) => r.bodies.length > 2 && r.bodies[1].lo > -30 && !r.bodies[1].aside)!;
    const lifted: Rock = { ...k, bodies: k.bodies.map((b, i) => (i === 1 ? { ...b, lo: b.lo + 30, top: b.top + 30 } : b)) };
    expect(floating([lifted])).toContain(`${k.id}/1`);
  });
});
