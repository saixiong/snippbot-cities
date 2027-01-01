/** What the 748 buildings underground are called: enough of them, none twice, and every trade a city needs. */
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { ROLES, type Role } from "../src/deep/floors";
import { CLIFF_HOUSES, HOUSES, TALL } from "../src/deep/names";
import {
  asData,
  BUILDINGS,
  plain,
  spotsAsData,
  STANDS,
} from "../src/deep/register";
import { SPOTS } from "../src/deep/stone";
import { BUILDINGS as SKY } from "../src/sky/register";

const lines = (text: string) => text.trim().split("\n");
const lists = new Map<string, string[]>([
  ["tall", lines(TALL)],
  ["cliffs", lines(CLIFF_HOUSES)],
  ...Object.entries(HOUSES).flatMap(([part, of]) =>
    Object.entries(of).map(([key, text]): [string, string[]] => [
      `${part} ${key}`,
      lines(text),
    ]),
  ),
]);
/** What the city can't live without: at least so many of each. */
const LEAST: Record<Role, number> = {
  ...{ home: 300, mine: 26, mill: 12, smelt: 14, forge: 26, arms: 24 },
  ...{ gizmo: 34, glass: 12, gem: 14, kiln: 10, craft: 28, cloth: 18 },
  ...{ farm: 34, cook: 40, brew: 14, store: 28, bed: 14, heal: 10, bath: 7 },
  ...{ pump: 14, port: 10, watch: 8, guild: 10, school: 6, show: 9 },
};
/** Names for the city and its places that nobody has said yes to. */
const NOT_YET = [
  ...["Lavahold", "Lodehollow", "Grumblehold", "Emberlode", "Twin Dippers"],
  ...["Highpot", "Nodders", "Big Chew", "Old Bellyfire", "Gear Mother"],
  ...["Lungs", "Long Haul", "Blowhard", "Drip Clock", "Useless Engine"],
  ...["Last Sluice", "Grumbler", "Long Spit", "Up-and-Down", "Bellmouth"],
  ...["Skyhook", "Weigh-House", "Hall of Edges", "Dented Helm"],
  ...["Patent Office", "Gizmo Bazaar", "Glowcap", "Lamplighter's Ladder"],
  "The Dangle",
];

it("has a line for every stand, and no line too many", () => {
  const want = Object.fromEntries(STANDS.map((s) => [s.key, s.stands.length]));
  const have = Object.fromEntries([...lists].map(([k, l]) => [k, l.length]));
  expect(have).toEqual(want);
  for (const l of [...lists.values()].flat())
    expect(l.split("|").every((x) => x.trim()) && l.split("|").length, l).toBe(
      4,
    );
});

it("calls no two alike, nor like a place, nor like a house up in High Skerry", () => {
  const ids = BUILDINGS.map((b) => b.id);
  expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  const taken = new Set([
    ...SPOTS.map((s) => s.id),
    ...SKY.map((b) => plain(b.name).replace(/ /g, "-")),
  ]);
  expect(ids.filter((id) => taken.has(id))).toEqual([]);
  const said = new Set(SKY.map((b) => plain(b.about)));
  expect(BUILDINGS.filter((b) => said.has(plain(b.about)))).toEqual([]);
});

it("has every trade, and enough of it", () => {
  for (const role of ROLES)
    expect(
      BUILDINGS.filter((b) => b.role === role).length,
      role,
    ).toBeGreaterThanOrEqual(LEAST[role]);
});

it("says something else about each", () => {
  expect(new Set(BUILDINGS.map((b) => plain(b.kind))).size).toBeGreaterThan(
    300,
  );
  expect(new Set(BUILDINGS.map((b) => plain(b.about))).size).toBe(
    BUILDINGS.length,
  );
  for (const b of BUILDINGS) {
    const words = b.about.split(/\s+/).length;
    expect(words >= 4 && words <= 20, `${b.name}: ${words} words`).toBe(true);
    expect(b.name.length, b.name).toBeLessThanOrEqual(28);
  }
});

it("uses no name that is still waiting for a yes", () => {
  const all = plain([...lists.values()].flat().join(" "));
  expect(NOT_YET.filter((n) => ` ${all} `.includes(` ${plain(n)}`))).toEqual(
    [],
  );
});

it("is what the city's rules were told: else run `node dev/deep-houses.mjs`", () => {
  const read = (name: string) =>
    JSON.parse(
      readFileSync(
        `${import.meta.dirname}/../server/cities/data/${name}.json`,
        "utf8",
      ),
    );
  expect(read("deep_houses")).toEqual(JSON.parse(JSON.stringify(asData())));
  expect(read("deep_spots")).toEqual(JSON.parse(JSON.stringify(spotsAsData())));
});
