/**
 * Labyrinth: the Supper bough's ground, baked (green/supper-ground.json). green/supper.ts asks barkAt where the drawn
 * bark and tread lie under each seat, table foot and counter; finding that grew the bough and its streets once more, a
 * second of the page's start, so the answers are baked and read. Each baked answer is the answer worked out today from
 * its question (to 1e-6: the question is kept to six places), and growing the Supper asks nothing the bake doesn't
 * have. When the bough, its streets or the Supper change, bake again with `vite-node dev/laby-supper-bake.ts`. Shown
 * to fail on a bake with one answer moved by 5 cm and on a bake with one question missing.
 */
import { describe, expect, test } from "vitest";
import GROUND from "../src/laby/green/supper-ground.json";
import { barkNow, SUPPER_GROUND, supper } from "../src/laby/green/supper";
import { Leaves } from "../src/laby/leaves";
import { Grow, Lamps } from "../src/laby/mesh";

const T = { timeout: 300_000 };
type Asked = [string, number | null][];
const ASKED = (GROUND as { asked: Asked }).asked;
/** baked answers that today's working out doesn't give */
const wrong = (asked: Asked) =>
  asked.filter(([k, y]) => {
    const [x, z, u] = k.split(",");
    const now = barkNow(+x, +z, u === "i" ? Infinity : +u);
    return (now === null) !== (y === null) || Math.abs((now ?? 0) - (y ?? 0)) > 1e-6;
  }).map(([k]) => k);

/** questions asked at import and by growing the Supper that a bake doesn't answer */
const unbaked = (asked: Asked) => {
  const has = new Set(asked.map(([q]) => q));
  return [...SUPPER_GROUND.seen].filter((q) => !has.has(q));
};

describe("the Supper bough's ground, baked", () => {
  test("every baked answer is today's (1595 questions)", T, () => {
    expect(ASKED.length).toBeGreaterThan(1000);
    expect(wrong(ASKED)).toEqual([]);
  });
  test("growing the Supper asks nothing that isn't baked", T, () => {
    supper(new Grow(), new Grow(62), new Leaves(), new Lamps());
    expect(SUPPER_GROUND.seen.size).toBeGreaterThan(1000);
    expect(unbaked(ASKED)).toEqual([]);
    expect(SUPPER_GROUND.missed).toBe(0);
  });
  test("planted faults: one answer moved by 5 cm, one question left out", T, () => {
    const k = ASKED.findIndex(([, y]) => y !== null);
    const moved: Asked = ASKED.map(([q, y], i) => [q, i === k && y !== null ? y + 0.05 : y]);
    expect(wrong(moved)).toEqual([ASKED[k][0]]);
    // a bake without one question that growing the Supper asks: it would be worked out, and the bough grown again
    const q = [...SUPPER_GROUND.seen][0];
    expect(unbaked(ASKED.filter(([x]) => x !== q))).toEqual([q]);
  });
});
