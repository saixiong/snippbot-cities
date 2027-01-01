/**
 * Labyrinth: the rules know the drawing's homes and places (FINISH 7e). core's labyrinth_homes.json and
 * labyrinth_spots.json are written by dev/labyrinth-register.mjs from homes.ts and spots.ts; when the drawing moves on
 * and nobody writes them again, See Inside shows the wrong number of levels and names belong to other homes. This
 * check fails then; it is shown to fail on a list with one home missing and one home's floors changed.
 */
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { HOMES, HOMES_GATES } from "../src/laby/homes";
import { BOUGHS } from "../src/laby/plan";
import { SPOTS } from "../src/laby/spots";

const DATA = `${__dirname}/../server/cities/data`;
type Row = [string, string, string, ...unknown[]];
const read = (name: string) => JSON.parse(readFileSync(`${DATA}/${name}`, "utf8")) as Row[];

/** Where the rules' list and the drawing differ: ids, names, kindreds and each building's levels. */
const differ = (homes: readonly Row[], spots: readonly Row[]) => {
  const out: string[] = [];
  if (homes.length !== HOMES.length) out.push(`${homes.length} homes in the rules, ${HOMES.length} drawn`);
  if (spots.length !== SPOTS.length) out.push(`${spots.length} places in the rules, ${SPOTS.length} drawn`);
  const byId = new Map(homes.map((r) => [r[0], r]));
  for (const h of HOMES) {
    const r = byId.get(h.id);
    if (!r) out.push(`${h.id} not in the rules`);
    else if (r[1] !== h.name || r[2] !== h.kindred || JSON.stringify(r[8]) !== JSON.stringify(h.floors.map((f) => f.use))) out.push(`${h.id} differs`);
  }
  const spotId = new Map(spots.map((r) => [r[0], r]));
  for (const s of SPOTS) {
    const r = spotId.get(s.id);
    if (!r) out.push(`${s.id} not in the rules`);
    else if (r[1] !== s.name || r[4] !== s.district || JSON.stringify(r[8]) !== JSON.stringify(s.floors.map((f) => f.use))) out.push(`${s.id} differs`);
  }
  return out;
};

describe("the rules know the drawing's homes and places", () => {
  test("every home and place, with its name, kindred and levels, as drawn (826 buildings)", () => {
    expect(HOMES.length + SPOTS.length).toBe(826);
    // in node, read from the baked answers, every answer worked out here agrees with them
    expect(HOMES_GATES.differ).toBe(0);
    expect(differ(read("labyrinth_homes.json"), read("labyrinth_spots.json"))).toEqual([]);
  });
  test("planted fault: a list with a home missing and another's floors changed is found", () => {
    const homes = read("labyrinth_homes.json");
    const changed = homes.slice(1).map((r, i) => (i === 3 ? ([...r.slice(0, 8), ["hall"], ...r.slice(9)] as Row) : r));
    const got = differ(changed, read("labyrinth_spots.json"));
    expect(got).toEqual(expect.arrayContaining([`${homes.length - 1} homes in the rules, ${HOMES.length} drawn`, `${homes[0][0]} not in the rules`, `${homes[4][0]} differs`]));
  });
  test("a bough's own places are listed under that bough", () => {
    const boughs = new Set(BOUGHS.map((b) => b.id));
    const own = SPOTS.filter((s) => boughs.has(s.of));
    expect(own.length).toBeGreaterThan(30);
    expect(own.filter((s) => s.district !== s.of).map((s) => s.name)).toEqual([]);
  });
});

/** Words a person reads: texts in quotes with a space in them, in the drawing's and the rules' own files. */
describe("what a person reads is in American spelling", () => {
  const BRITISH = /\b(favours?|colours?|neighbours?|rumours?|theatres?|harbours?|honours?|flavours?|centres?|grey|storeys?|jewellery|travell(ed|er|ing)|mould|cosy)\b/i;
  const files = (dir: string, end: RegExp): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${dir}/${e.name}`, end) : end.test(e.name) ? [`${dir}/${e.name}`] : []));
  const found = (text: string) =>
    [...text.matchAll(/"(?:[^"\\\n]|\\.)*"/g)].map((m) => m[0]).map((t) => t.replace(/\$?\{[^}]*\}/g, "")).filter((t) => t.includes(" ") && !t.startsWith('""') && BRITISH.test(t));
  test("none of Labyrinth's texts is not", () => {
    const all = [...files(`${__dirname}/../src/laby`, /\.tsx?$/), ...files(`${DATA}/..`, /^labyrinth.*\.(py|json)$/)];
    expect(all.length).toBeGreaterThan(60);
    const text = (f: string) => readFileSync(f, "utf8").replace(/"""[\s\S]*?"""/g, "").replace(/^\s*(\/\/|\*|\/\*|#).*$/gm, "");
    expect(all.flatMap((f) => found(text(f)).map((t) => `${f.split("/").pop()}: ${t.slice(0, 90)}`))).toEqual([]);
    expect(found('say("Take a favour somewhere first.")')).toHaveLength(1);
  });
});
