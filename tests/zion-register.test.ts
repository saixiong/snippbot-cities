/**
 * The short register of Zionnel's houses that the panel has before the canyon is drawn (src/zion/register.json): what the
 * drawing's own register (homes.ts, rooms/names.ts) says, in one line each.
 *
 *   ZION_REGISTER=1 npx vitest run tests/zion-register.test.ts    writes it
 *   npx vitest run tests/zion-register.test.ts                    checks that it is what the drawing makes
 */
import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { opened } from "../src/zion/clearview";
import { HOMES } from "../src/zion/homes";
import { spotsOf } from "../src/zion/page/real";
import { ROCKS, SKINS } from "../src/zion/plan";
import { STOP } from "../src/zion/ropes";
import { homesOf, SKULL_HOME } from "../src/zion/rooms/index";
import { sizeOf } from "../src/zion/rooms/move";
import { householdOf } from "../src/zion/rooms/names";
import { shapeOf } from "../src/zion/rooms/shape";
import { HOMES as REGISTER, houseOf } from "../src/zion/register";

const FILE = "src/zion/register.json";
const all = homesOf({ homes: HOMES });
function made() {
  const [builds, callings, trades] = [[], [], [""]] as string[][];
  const at = (list: string[], x: string) => (list.includes(x) ? list.indexOf(x) : list.push(x) - 1);
  const homes = all.map((h) => {
    const hh = householdOf(h);
    const rock = /-(\d+)$/.exec(h.rock)?.[1] ?? "";
    const { length: many } = shapeOf(h).floors;
    // which floor is at the street: what lies under it is counted down from there (the Skull's way in is under its seats)
    const ground = h.build === "skull" ? 0 : Math.min(many - 1, shapeOf(h).floors.filter((f) => f.under).length);
    return [h.id, hh.name, at(builds, h.build), at(callings, h.owner), at(trades, hh.trade), many, ground, hh.people.length, rock].join("|");
  });
  return {
    made: "tests/zion-register.test.ts",
    rocks: Object.fromEntries(ROCKS.filter((k) => k.name).map((k) => [k.id.replace(/^.*-/, ""), k.name])),
    // The Hesitation is a rock with sixty homes: the one that stands open for it, of those one sees from outside
    hesitation: all.find((h) => h.id.startsWith("home:hesitation/") && shapeOf(h).floors.length > 1 && !opened(shapeOf(h)))!.id,
    builds, callings, trades, homes,
  };  // prettier-ignore
}

describe("the short register of the houses", () => {
  it("is what the drawing makes (ZION_REGISTER=1 writes it anew)", () => {
    const now = made();
    if (process.env.ZION_REGISTER) writeFileSync(FILE, JSON.stringify(now, null, 1) + "\n");
    expect(JSON.parse(readFileSync(FILE, "utf8"))).toEqual(now);
  }, 120000);

  it("knows the building that opens for each place of the rules, as the drawing does", () => {
    const ids = new Set(REGISTER.map((h) => h.id));
    const spots = spotsOf({ STOP, SKINS, SKULL_HOME, sizeOf, shapeOf, ROCKS } as never, all);
    expect(spots.length).toBe(49);
    for (const s of spots) {
      expect(ids.has(houseOf(s.id)), s.id).toBe(true);
      // (the old page opens the library on the same rock for The Hesitation)
      if (s.id !== "hesitation") expect(houseOf(s.id), s.id).toBe(s.home);
    }
  });
});
