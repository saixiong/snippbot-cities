/**
 * Review 15: "no blank board anywhere". Every sign the lead draws goes through letters.ts (signBoard, signPlane), which
 * notes what it says and how many runs of paint its words took. Drawing every home's front and the street under the
 * Ribs, each board must say something and have it painted on. Shown to fail on a board with nothing written on it.
 */
import { describe, expect, it } from "vitest";

describe("zionnel's signs", () => {
  it("all say something, in paint", async () => {
    const { Kit } = await import("../src/zion/kit");
    const { SIGNS, signBoard } = await import("../src/zion/letters");
    const { fronts } = await import("../src/zion/fronts");
    const { ribStreet } = await import("../src/zion/spans");
    const { HOMES } = await import("../src/zion/homes");
    const k = new Kit();
    fronts(k, new Kit(), [], HOMES);
    ribStreet(k, []);
    const blank = (list: typeof SIGNS) => list.filter((s) => !s.text.trim() || s.runs < s.text.replace(/[^A-Za-z]/g, "").length);
    expect(SIGNS.length).toBeGreaterThan(40);
    expect(blank(SIGNS)).toEqual([]);
    // the stop houses and the places say their names
    for (const name of ["The Long Table", "The Knuckle", "Nothing"]) expect(SIGNS.some((s) => s.text === name), name).toBe(true);
    // Planted: a board with nothing on it.
    const before = SIGNS.length;
    signBoard(k, "", 0, 0, 0, 1, 0.5, "#c9a46a");
    expect(blank(SIGNS.slice(before)).length).toBe(1);
  }, 120_000);
});
