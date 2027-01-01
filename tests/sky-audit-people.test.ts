/**
 * The audit's checks of High Skerry's people (PEOPLE.md). Each was first run against a version that has the
 * fault; high-skerry-files/lanes/AUDIT.md says which and what it found. Findings A1 to A4.
 */
import { describe, expect, it } from "vitest";
import skerry from "../server/cities/data/skerry.json";
import { lookOf, peopleOf } from "../src/sky/folk/look";
import { folkOf } from "../src/sky/rooms/folk";
import { HEIGHT, type People } from "../src/sky/folk/types";

/** PEOPLE.md, decision 2: the nineteen keep their names; these are their peoples. */
const NAMED: Record<string, People> = {
  philippa: "elf",
  ambrose: "elf",
  isaura: "elf",
  corvane: "elf",
  celestine: "elf",
  ysolde: "elf",
  oona: "fairy",
  hollis: "fairy",
  linnet: "fairy",
};
const citizens = (skerry as { people: { id: string; people?: People; folk?: People }[] }).people;

/** Ids as the books give them to the many without a name: `<household>.<member>`, as many as the city has. */
const BOOKS = Array.from({ length: 780 }, (_, h) => [0, 1, 2].map((n) => `${h}.${n}`)).flat();

describe("A1: one person, one people, wherever they are drawn", () => {
  // The rooms lane worked the people out on its own (rooms/folk.ts folkOf); found on 27 Dec disagreeing with the
  // street's peopleOf for 1006 of 1551 ids of the books.
  it("rooms and street agree on every id of the books", () => {
    const differ = BOOKS.filter((id) => folkOf({ id }) !== peopleOf(id));
    expect(differ.slice(0, 10), `${differ.length} of ${BOOKS.length} differ`).toEqual([]);
  });
});

describe("A2: the nineteen named citizens are of their people", () => {
  it("the rules say each one's people, and it is the one PEOPLE.md gives", () => {
    const wrong = citizens
      .map((c) => [c.id, c.people ?? c.folk ?? "(none)", NAMED[c.id] ?? "human"] as const)
      .filter(([, said, want]) => said !== want);
    expect(wrong).toEqual([]);
  });
  it("the page draws each of them as that people", () => {
    const wrong = citizens
      .map((c) => [c.id, lookOf({ id: c.id, people: c.people ?? c.folk }).folk, NAMED[c.id] ?? "human"] as const)
      .filter(([, drawn, want]) => drawn !== want);
    expect(wrong).toEqual([]);
  });
});

describe("A3: no twins", () => {
  // Every random choice of a look comes from own(id), which has only 9,973 values: in a city of about 1,550,
  // a hundred pairs share all of them.
  const sign = (id: string) => {
    const l = lookOf({ id });
    return [l.folk, l.woman, l.skin.getHexString(), l.hair.getHexString(), l.coat.getHexString(), l.tall.toFixed(4), l.bits.length].join(" ");
  };
  it("no two people of the books look the same when the books say nothing else of them", () => {
    const seen = new Map<string, string>();
    const twins: string[] = [];
    for (const id of BOOKS) {
      const s = sign(id);
      if (seen.has(s)) twins.push(`${seen.get(s)} = ${id}`);
      else seen.set(s, id);
    }
    expect(twins.slice(0, 10), `${twins.length} pairs`).toEqual([]);
  });
});

describe("A4: a household is of one people, some are mixed", () => {
  it("when the id decides, at most a quarter of the households of three are mixed", () => {
    const mixed = Array.from({ length: 780 }, (_, h) => new Set([0, 1, 2].map((n) => peopleOf(`${h}.${n}`))).size > 1);
    const share = mixed.filter(Boolean).length / mixed.length;
    expect(share).toBeLessThanOrEqual(0.25);
  });
  it("and still about 40, 35 and 25 in a hundred over the whole city", () => {
    const n: Record<People, number> = { elf: 0, human: 0, fairy: 0 };
    for (const id of BOOKS) n[peopleOf(id)]++;
    expect(n.elf / BOOKS.length).toBeCloseTo(0.4, 1);
    expect(n.human / BOOKS.length).toBeCloseTo(0.35, 1);
    expect(n.fairy / BOOKS.length).toBeCloseTo(0.25, 1);
  });
});

describe("sizes the brief asks for", () => {
  it("a fairy is less than half a human, an elf about a head taller", () => {
    expect(HEIGHT.fairy / HEIGHT.human).toBeLessThan(0.5);
    // a human's head is a fifth of a human (NPC_GUIDE 1): "a head taller" is 1.85 * 1.2; allow some short of it
    expect(HEIGHT.elf / HEIGHT.human).toBeGreaterThan(1.12);
  });
});

describe("A22: no two of one household look alike", () => {
  // A3 compared whole looks to four digits and passed, while members of one household came out with the same skin,
  // hair and coat: the hash had the id last, so ids one digit apart got nearly the same numbers.
  const same = (a: string, b: string, people: People) => {
    const [x, y] = [lookOf({ id: a, people, sex: "m", life: "grown" }), lookOf({ id: b, people, sex: "m", life: "grown" })];
    return x.skin.getHexString() === y.skin.getHexString() && x.hair.getHexString() === y.hair.getHexString() && x.coat.getHexString() === y.coat.getHexString();
  };
  it("members one after the other in a household differ in skin, hair or coat", () => {
    const twins: string[] = [];
    let pairs = 0;
    for (const people of ["human", "elf", "fairy"] as People[])
      for (let h = 0; h < 300; h++)
        for (const base of [`${h}`, `kin.house-${h}`])
          for (let n = 0; n < 3; n++) {
            pairs++;
            if (same(`${base}.${n}`, `${base}.${n + 1}`, people)) twins.push(`${people} ${base}.${n} = .${n + 1}`);
          }
    expect(twins.slice(0, 6), `${twins.length} of ${pairs} pairs`).toEqual([]);
  });
});
