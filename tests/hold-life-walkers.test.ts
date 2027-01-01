/**
 * Lane life: the rules know who is out in the streets. `northhold_walkers.json` in core's data holds every walker of the
 * books with their errand (kind, from, to, hours, how late they go in, the words), written from `errands()`. This fails
 * when the file is out of date; `HOLD_BAKE=1` writes it anew. The rules read it in `northhold_folk.py` (`_here`).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { expect, it } from "vitest";
import { errands } from "../src/hold/errands";

const FILE = new URL("../server/cities/data/northhold_walkers.json", import.meta.url);
export const walkersJson = () => {
  const rows = errands()
    .filter((e) => !e.id.startsWith("guest."))
    .map((e) => `  ${JSON.stringify(e.id)}: ${JSON.stringify([e.kind, e.fromId, e.toId, e.hours[0], e.hours[1], +e.late.toFixed(3), e.does])}`);
  return `{\n${rows.join(",\n")}\n}\n`;
};
it("the rules' list of who is out in the streets is the drawing's", () => {
  const now = walkersJson();
  if (process.env.HOLD_BAKE) writeFileSync(FILE, now);
  expect(readFileSync(FILE, "utf8") === now, "northhold_walkers.json is out of date: run HOLD_BAKE=1 vitest tests/hold-life-walkers.test.ts").toBe(true);
});
