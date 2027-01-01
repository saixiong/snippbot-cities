/**
 * Who is drawn in a home is who the city's books have there, each on the floor and, where the room has a place for it, at what
 * the books say (rooms/people.ts), over all homes. The books put everybody on a floor of their own choosing and the drawing on
 * another until 31 December 2026: the panel said "2nd floor" of somebody one saw on the ground floor.
 */
import { expect, it } from "vitest";
import { dice } from "../src/laby/base";
import { HOMES } from "../src/laby/homes";
import { listed, type Living } from "../src/laby/page/listed";
import { BUILDING } from "../src/laby/register";
import { peopleFaults, standFaults } from "../src/laby/rooms/checks";
import { placeAt, type Booked } from "../src/laby/rooms/people";
import { insideOf } from "../src/laby/rooms/plan";

const AWAKE: Record<string, string> = { nursery: "minding the little ones", deck: "watching the water", kitchen: "cooking", hall: "talking over the day", store: "counting jars", work: "mending nets", terrace: "sunning beans", study: "reading bark", bath: "in the bath" };
/** The books of a home at an hour, as `labyrinth_folk.py` writes them: some out, some eating, two kin on every floor. */
const booksOf = (id: string, uses: string[], hour: number): Living[] => {
  const seed = [...id].reduce((n, c) => n * 7 + c.charCodeAt(0), hour) % 9973;
  const night = hour >= 23 || hour <= 5;
  const kin = uses.flatMap((use, f) => [0, 1].map((j) => ({ id: `${id}/kin${f * 2 + j}`, name: `Kin ${f} ${j}`, age: "kin" as const, floor: f, out: false, does: night && ["sleep", "loft"].includes(use) ? "asleep" : (AWAKE[use] ?? "keeping the floor") })));
  const own = Array.from({ length: 2 + Math.floor(dice(seed) * 5) }, (_, i): Booked => {
    const age = i < 2 ? "grown" : dice(seed + i * 3.1) < 0.3 ? "elder" : "child";
    const floor = Math.floor(dice(seed + i * 5.7) * uses.length);
    const out = age === "grown" && dice(seed + i * 9.1) < 0.4;
    return { id: `${id}/b${i}`, name: `One ${i}`, age, floor, out, does: night ? "asleep" : hour === 19 ? "eating together" : age === "child" ? "playing" : (AWAKE[uses[floor]] ?? "at home") };
  });
  return [...own, ...kin];
};
it("draws just those who are in, on the floor the books say, and lists everybody once", { timeout: 300_000 }, () => {
  const faults: string[] = [];
  let [homes, people, asSaid, could] = [0, 0, 0, 0];
  for (let n = 0; n < HOMES.length; n += 5) {
    const { id } = HOMES[n];
    const s = insideOf(id);
    if (!s?.kindred) continue;
    homes++;
    const uses = BUILDING[id]!.floors;
    if (s.rooms.length !== uses.length) faults.push(`${id}: ${s.rooms.length} rooms, ${uses.length} floors in the register`);
    for (const hour of [[3, 12, 20], [7, 15, 22], [10, 19, 1]][n % 3]) {
      const books = booksOf(id, uses, hour);
      const drawn = placeAt(s, hour, books);
      const at = new Map(drawn.map((p) => [p.folk.id, p]));
      if (at.size !== drawn.length) faults.push(`${id} at ${hour}: somebody is drawn twice`);
      for (const b of books) {
        const p = at.get(b.id);
        if (b.out === !!p) faults.push(`${id} at ${hour}: ${b.name} is ${b.out ? "out and drawn" : "in and not drawn"}`);
        if (p && p.room !== b.floor) faults.push(`${id} at ${hour}: ${b.name} on ${p.room}, not ${b.floor}`);
      }
      // only neighbors come besides, and only in the evening
      const more = drawn.filter((p) => !books.some((b) => b.id === p.folk.id));
      if (more.length && (hour < 19 || hour > 22 || more.some((p) => !p.folk.id.startsWith(`${id}/g`)))) faults.push(`${id} at ${hour}: ${more.length} whom nobody knows`);
      // nobody in a wall or a table, two on every floor, and somebody at a thing there
      faults.push(...standFaults(s, drawn), ...peopleFaults(s, drawn, hour).map((x) => `${x} (books)`));
      const list = listed(drawn, books);
      expect(list.map((x) => x.id).sort()).toEqual([...new Set([...drawn.map((p) => p.folk.id), ...books.map((b) => b.id)])].sort());
      for (const x of list) if (!x.out && x.floor !== at.get(x.id)?.room) faults.push(`${id} at ${hour}: the list has ${x.name} on ${x.floor}`);
      people += drawn.length;
      for (const b of books) if (!b.out && !/^(at home|asleep)/.test(b.does)) [could, asSaid] = [could + 1, asSaid + Number(list.find((x) => x.id === b.id)!.does === b.does)];
    }
  }
  console.log(`${homes} homes, ${people} people; ${Math.round((100 * asSaid) / could)}% of those awake do just what the books say`);
  expect(homes).toBeGreaterThan(140);
  expect(faults.length, faults.slice(0, 12).join("\n")).toBe(0);
  // (a workshop has a loom or a carving bench more often than nets to mend: then the list says what one sees)
  expect(asSaid / could).toBeGreaterThan(0.5);
});
it("is the same one at every hour, to look at too", () => {
  const { id } = HOMES[7];
  const s = insideOf(id)!;
  const uses = BUILDING[id]!.floors;
  const who = (hour: number) => new Map(placeAt(s, hour, booksOf(id, uses, 12).map((b) => ({ ...b, out: false }))).map((p) => [p.folk.id, [p.folk.seed, p.folk.size, p.folk.age]]));
  const [day, night] = [who(12), who(3)];
  expect(day.size).toBeGreaterThan(4);
  for (const [k, look] of day) expect(night.get(k)).toEqual(look);
});
