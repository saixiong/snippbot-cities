/**
 * The people of High Skerry: who somebody is (people, trade, age), what they do now and why, and the sentence for
 * somebody in the street. The people here are what the Python rules really wrote
 * (`dev/high-skerry.day.json`, from `server/high_skerry_day.py`), not made up for the test.
 */
import { afterEach, expect, test, vi } from "vitest";
import data from "../server/cities/data/skerry.json";
import tape from "../dev/high-skerry.day.json";
import { skyDay } from "../src/sky";
import {
  errandLine,
  FOLKS,
  labelOf,
  type SkyFolkInside,
  type SkyKind,
  type SkyStreet,
  whoLine,
} from "../src/sky/page/folk";
import floorsData from "../server/cities/data/skerry_floors.json";
import houses from "../server/cities/data/skerry_houses.json";
import trades from "../server/cities/data/skerry_trades.json";
import { floorsOf, PLACE_FLOORS } from "../src/sky/floors";
import { KINDS as SEEN, PROPS } from "../src/sky/folk/errands-kinds";
import { SPOTS } from "../src/sky/plan";
import { BUILDINGS } from "../src/sky/register";

afterEach(() => void vi.unstubAllGlobals());

const hours = tape.hours as unknown as SkyStreet[];
const insides = tape.inside as unknown as Record<string, Record<string, SkyFolkInside>>;
const NAMES = new Map<string, string>([
  ...BUILDINGS.map((b) => [b.id, b.name] as [string, string]),
  ...data.places.map((p) => [p.id, p.name] as [string, string]),
]);
const nameOf = (id: string) => {
  const n = NAMES.get(id);
  if (!n) throw new Error(`no such building or place: ${id}`);
  return n;
};

test("every place of the city has a drawing of its own", () => {
  expect(SPOTS.map((s) => s.id).sort()).toEqual(
    data.places.map((p) => p.id).sort(),
  );
});

test("every person the rules wrote has a people, a trade, an age and a reason for what they do", () => {
  let seen = 0;
  for (const at of Object.values(insides))
    for (const x of Object.values(at))
      for (const p of x.people) {
        if (p.id === "you") continue;
        expect(FOLKS, p.id).toContain(p.folk);
        expect(p.trade && p.doing && p.why, p.id).toBeTruthy();
        expect(whoLine(p)).toMatch(/^(High Elf|Human|Fairy), [a-z' ]+, \d+ years$/);
        seen++;
      }
  expect(seen).toBeGreaterThan(200);
});

test("the label over somebody names them, their people and trade, and says when they are out or asleep", () => {
  const p = { name: "Aranel Lightbrook", folk: "elf" as const, trade: "glassblower" };
  expect(labelOf({ ...p, here: true })).toBe("Aranel Lightbrook, High Elf, glassblower");
  expect(labelOf({ ...p, here: false })).toBe("Aranel Lightbrook, High Elf, glassblower, out now");
  expect(labelOf({ ...p, here: true, asleep: true })).toBe("Aranel Lightbrook, High Elf, glassblower, asleep");
  expect(labelOf({ ...p, here: true }, true)).toBe("Aranel Lightbrook, High Elf");
  expect(labelOf({ name: "You" })).toBe("You");
});

test("everybody in the street is told in a sentence that is true both ways and names real places", () => {
  let n = 0;
  for (const h of hours)
    for (const row of h.out) {
      const [key, from, to, kind, folk] = row;
      expect(FOLKS).toContain(folk);
      expect(h.who[key], key).toBeTruthy();
      expect(h.kinds[kind], kind).toBeTruthy();
      const go = errandLine(h, row, nameOf);
      expect(go).not.toMatch(/[{}]/);
      expect(go).toContain(nameOf(to));
      expect(go.startsWith(`${h.who[key][0]}, ${h.who[key][4]}: `)).toBe(true);
      if (h.kinds[kind].both) {
        const back = errandLine(h, row, nameOf, true);
        expect(back).not.toBe(go);
        expect(back).toMatch(new RegExp(`${nameOf(from).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}|${nameOf(to).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
      }
      expect(from).not.toBe(to);
      n++;
    }
  expect(n).toBeGreaterThan(4000);
  // the places of the twenty are those the drawing has
  for (const p of data.places) expect(SPOTS.some((s) => s.id === p.id)).toBe(true);
});

test("the rules know what every floor is for, as the drawing has it (who may sleep there)", () => {
  const roleOf: Record<string, string> = {};
  for (const [role, line] of Object.entries(trades.roles as Record<string, string>))
    for (const entry of line.split("|")) roleOf[entry.split("=")[0]] = role;
  const known = floorsData as Record<string, string[]>;
  for (const [id, name, kind, , , , , floors] of houses as [string, string, string, string, string, number, number, number][])
    expect(known[id], id).toEqual(floorsOf(floors, roleOf[kind], `${kind} ${name}`));
  for (const [id, kinds] of Object.entries(PLACE_FLOORS)) expect(known[id], id).toEqual([...kinds]);
  expect(Object.keys(known).length).toBe(770);
});

test("every kind of errand the rules give can be seen: a code the page's table knows, and props it has", () => {
  const codes = new Set(SEEN.flatMap((k) => k.codes));
  const kinds = Object.assign({}, ...hours.map((h) => h.kinds)) as Record<string, SkyKind>;
  expect(Object.keys(kinds).length).toBeGreaterThan(40);
  for (const [code, k] of Object.entries(kinds)) {
    expect(codes.has(k.like), `${code} looks like ${k.like}`).toBe(true);
    for (const p of k.props) if (p) expect(PROPS as readonly string[], code).toContain(p);
  }
});

test("the street is full at noon with its fairies, busy at 8 and 20, thin at 3", () => {
  const noon = hours[12];
  const three = hours[3];
  expect(noon.out.length).toBeGreaterThanOrEqual(600);
  expect(noon.out.filter((r) => r[4] === "fairy").length).toBeGreaterThanOrEqual(150);
  expect(three.out.length).toBeGreaterThanOrEqual(60);
  expect(three.out.length).toBeLessThan(noon.out.length / 2);
  expect(hours[8].out.length).toBeGreaterThanOrEqual(450);
  expect(hours[20].out.length).toBeGreaterThanOrEqual(350);
});

test("an hour of the day is asked of the city's server, and a fault said in words", async () => {
  const got: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    got.push(url);
    return new Response(JSON.stringify(url.includes("of=") ? insides.kitchen["13"] : hours[12]), { status: 200 });
  });
  expect((await skyDay(12)).out.length).toBe(hours[12].out.length);
  expect((await skyDay(13, undefined, "kitchen")).id).toBe("kitchen");
  expect(got).toEqual(["/api/skerry/day?hour=12", "/api/skerry/day?hour=13&of=kitchen"]);
  vi.stubGlobal("fetch", async () => new Response("{}", { status: 500 }));
  await expect(skyDay(1)).rejects.toThrow(/fault \(500\)/);
  await vi.waitFor(() => true);
});
