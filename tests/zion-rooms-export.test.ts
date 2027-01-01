/**
 * The households of Zionnel for the rules (server/cities/zionnel_homes.py): one JSON made
 * from the drawing's register (homes.ts), names (rooms/names.ts), floors (rooms/layout.ts) and who is on which floor at
 * every hour, doing what with which thing (rooms/people.ts). One source for each fact (NPC_GUIDE section 6).
 *
 *   ZION_ROOMS_EXPORT=1 npx vitest run tests/zion-rooms-export.test.ts    writes the JSON
 *   npx vitest run tests/zion-rooms-export.test.ts                        checks the JSON is what the drawing makes
 *
 * Each person's day is 24 groups of four characters, hour 0 to 23: the floor (base 36), the act (`ACTS` below), and
 * the thing used (its index among the floor's things, two places of base 62), or "--" for none; "----" when they are out.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HOMES } from "../src/zion/homes";
import { homesOf } from "../src/zion/rooms/index";
import { planOf, type Act } from "../src/zion/rooms/layout";
import { householdOf, kinMany, kinOf, type Person } from "../src/zion/rooms/names";
import { sceneAt } from "../src/zion/rooms/people";
import { shapeOf } from "../src/zion/rooms/shape";
import { ACT_ALONE, ACT_MORE, ACT_WORDS, ROOM_WORDS, THING_MORE, THING_VERBS, thingWord } from "../src/zion/rooms/words";

const FILE = "server/cities/data/zionnel_homes.json";
const ACTS: Record<Act, string> = {
  stand: "s", sit: "i", lie: "l", cook: "c", carve: "v", sew: "w", read: "r", tend: "t", sell: "e", play: "p", talk: "k",
  roll: "o", weigh: "g", sweep: "x", write: "y", tune: "u", drink: "d", fish: "f", ring: "n", cheer: "h", fight: "z", heal: "a",
};  // prettier-ignore
const B62 = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

function made() {
  const all = homesOf({ homes: HOMES });
  const homes = all.map((s) => {
    const hh = householdOf(s);
    const sh = shapeOf(s);
    const plan = planOf(s, all, shapeOf, householdOf);
    const people = new Map<string, { p: Person; kin: number | null; day: string[] }>();
    for (const p of hh.people) people.set(p.id, { p, kin: null, day: Array(24).fill("----") });
    for (const r of plan.rooms) for (const k of kinOf(s, r.floor, kinMany(s))) people.set(k.id, { p: k, kin: r.floor, day: Array(24).fill("----") });
    for (let hour = 0; hour < 24; hour++) {
      const sc = sceneAt(s, sh, plan, hh, hour);
      for (const q of sc.placed) {
        let e = people.get(q.person.id);
        if (!e) people.set(q.person.id, (e = { p: q.person, kin: null, day: Array(24).fill("----") }));
        const i = plan.rooms[q.floor].items.findIndex((it) => it.key === q.item);
        e.day[hour] = q.floor.toString(36) + ACTS[q.act] + (i >= 0 && i < 62 * 62 ? B62[Math.floor(i / 62)] + B62[i % 62] : "--");
      }
    }
    return {
      id: s.id,
      name: hh.name,
      calling: s.owner,
      built: s.calling,
      build: s.build,
      ...(s.place ? { place: s.place } : {}),
      ...(s.skin ? { skin: s.skin } : {}),
      trade: hh.trade,
      floors: plan.rooms.map((r) => ({ name: ROOM_WORDS[r.role][0], use: ROOM_WORDS[r.role][1], things: r.items.map((it) => thingWord(it.name)) })),
      people: [...people.values()].map(({ p, kin, day }) => ({
        ...{ id: p.id, name: p.name, age: p.age, calling: p.calling, job: p.job, shift: p.shift },
        ...(kin !== null ? { kin, who: p.who } : {}),
        ...(p.id.includes("/w") ? { visitor: true } : {}),
        day: day.join(""),
      })),
    };
  });
  return { made: "tests/zion-rooms-export.test.ts", verbs: THING_VERBS, more: THING_MORE, acts: Object.fromEntries(Object.entries(ACTS).map(([a, c]) => [c, [ACT_WORDS[a as Act], ACT_ALONE[a as Act], ACT_MORE[a as Act]]])), homes };
}

describe("the households JSON for the rules", () => {
  it.runIf(process.env.ZION_ROOMS_EXPORT)("is written", () => {
    const out = made();
    writeFileSync(FILE, JSON.stringify(out) + "\n");
    console.log("households written:", out.homes.length, "people:", out.homes.reduce((a, h) => a + h.people.length, 0));
  }, 900000);

  it.skipIf(process.env.ZION_ROOMS_EXPORT)("is what the drawing makes (rerun with ZION_ROOMS_EXPORT=1 when the register changes)", () => {
    expect(existsSync(FILE)).toBe(true);
    const was = JSON.parse(readFileSync(FILE, "utf8"));
    const now = JSON.parse(JSON.stringify(made()));
    // Planted: one name changed, one person moved to another floor at one hour.
    const bad = structuredClone(now.homes[3]);
    bad.people[0].name += "x";
    expect(was.homes[3]).not.toEqual(bad);
    const moved = structuredClone(now.homes[3]);
    moved.people[0].day = moved.people[0].day.replace(/^..../, "9s--");
    expect(was.homes[3]).not.toEqual(moved);
    expect(was.homes.map((h: { id: string }) => h.id)).toEqual(now.homes.map((h: { id: string }) => h.id));
    for (let i = 0; i < now.homes.length; i++) expect(was.homes[i], now.homes[i].id).toEqual(now.homes[i]);
    expect(was.acts).toEqual(now.acts);
  }, 900000);
});
