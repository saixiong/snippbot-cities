/** Rooms that are added to a building: every one of the 770 can take them, and stays the house it was. */
import { describe, expect, it } from "vitest";
import { grown } from "../src/sky/grow";
import { HUTS, levelsOf } from "../src/sky/levels";
import { Body, type Soup } from "../src/sky/shape";
import { bodyOf, IDS, levels } from "./model";

const high = (soups: readonly Soup[]) =>
  soups.reduce(
    (a, { pos }) =>
      pos.reduce((m, v, i) => (i % 3 === 1 ? Math.max(m, v) : m), a),
    -Infinity,
  );
const area = (l: { loops: { area: number }[] }) =>
  l.loops.reduce((a, o) => a + o.area, 0);

describe("rooms that are added", () => {
  it("stand on every building, in its own shape and under its own roof", () => {
    const wrong: string[] = [];
    for (const id of IDS) {
      const was = levels(id);
      const { soups, to } = grown(id, bodyOf(id), 2);
      const now = levelsOf(id, new Body(soups), to);
      const bad = (why: string) => wrong.push(`${id}: ${why}`);
      if (now.length !== was.length + 2) bad("not two floors more");
      const last = was[was.length - 1];
      now.forEach((l, i) => {
        if (!l.loops.length) return bad(`floor ${i} has no walls`);
        if (i < was.length) {
          if (Math.abs(area(l) - area(was[i])) > area(was[i]) * 0.02)
            bad(
              `floor ${i} was ${area(was[i]).toFixed(1)}, is ${area(l).toFixed(1)}`,
            );
          return;
        }
        if (l.h < Math.min(...was.map((x) => x.h)) - 1e-6) bad("a low room");
        if (HUTS[id]) return;
        const by = area(l) / area(last);
        if (by < 0.6 || by > 1.35) bad(`room ${i} is ${by.toFixed(2)} as big`);
      });
      const [a, b] = [high(bodyOf(id).soups), high(soups)];
      const sticks = to.stays.size; // a tower beside it may be the highest
      if (!sticks && Math.abs(b - a - to.by) > 0.01) bad(`${a} high, now ${b}`);
      for (const { pos, nor } of soups)
        if (pos.some(Number.isNaN) || nor.some(Number.isNaN))
          bad("not a number");
    }
    expect(wrong).toEqual([]);
  }, 240_000);
});
