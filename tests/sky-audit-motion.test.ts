/**
 * The audit's checks of how High Skerry's people move (PEOPLE.md 1, NPC_GUIDE 1: "a foot on the floor goes back exactly
 * as fast as the body goes on"). Findings A14 and on in high-skerry-files/lanes/AUDIT.md.
 */
import { describe, expect, it } from "vitest";
import { HEEL, lowest } from "../src/sky/folk/body";
import { streetPose, unitOf } from "../src/sky/folk/bodies";
import { lookOf } from "../src/sky/folk/look";
import { PACE, STREET, type People } from "../src/sky/folk/types";

/** Where a foot would stand flat: the ankle less what rolling over the toe or the heel moved it. */
const flatAt = (b: ReturnType<typeof lookOf>["build"], ankle: number, tip: number) => {
  const out = tip > 0 ? b.foot * (1 - HEEL) : -b.foot * HEEL;
  return ankle - out + (out * Math.cos(tip) - b.ankle * Math.sin(tip));
};

describe("feet that don't slide", () => {
  for (const folk of ["elf", "human", "fairy"] as People[])
    for (const by of [0.6, 1, 1.4])
      it(`${folk} at ${by} of the pace: a foot on the floor stays where it was put`, () => {
        const look = lookOf({ id: `walker ${folk}`, people: folk, life: "grown" });
        const u = unitOf(look, STREET);
        const pace = PACE[folk] * by;
        let worst = 0;
        for (const i of [0, 1] as const) {
          let down: number[] = [];
          const end = () => {
            if (down.length > 2) worst = Math.max(worst, Math.max(...down) - Math.min(...down));
            down = [];
          };
          for (let f = 0; f < 600; f++) {
            const walked = (f / 60) * pace;
            const p = streetPose(look, { kind: "walk", walked, pace });
            if (lowest(look.build, p, i) * u < 1e-5) down.push(walked + flatAt(look.build, p.feet[i][0], p.tip[i]) * u);
            else end();
          }
          end();
        }
        // two centimetres in the street (a world unit is two metres)
        expect(worst).toBeLessThan(0.01);
      });
});

describe("bodies on the ground", () => {
  for (const folk of ["elf", "human", "fairy"] as People[])
    it(`${folk}: walking, the lower foot touches the floor and never goes into it`, () => {
      const look = lookOf({ id: `ground ${folk}`, people: folk, life: "grown" });
      const u = unitOf(look, STREET);
      let deep = 0;
      let high = 0;
      for (let f = 0; f < 600; f++) {
        const p = streetPose(look, { kind: "walk", walked: (f / 60) * PACE[folk], pace: PACE[folk] });
        const low = Math.min(lowest(look.build, p, 0), lowest(look.build, p, 1)) * u;
        deep = Math.min(deep, low);
        high = Math.max(high, low);
      }
      expect(deep).toBeGreaterThan(-0.01);
      expect(high).toBeLessThan(0.01);
    });
});
