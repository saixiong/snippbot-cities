/**
 * Lane rooms, review 13: the panel lists exactly whom the drawing shows, with what they do there, and the household who
 * are out are not drawn. Planted faults: the rules' list alone (as the panel was), and a body given to one who is out.
 */
import { describe, expect, it } from "vitest";
import { helperName, listed, listFaults, onFloor, type Drawn } from "../src/hold/page/listed";
import type { HoldTied } from "../src/hold/page/types";

const house: HoldTied[] = [
  { id: "h.0", name: "Durr Tinderhorn", folk: "dwarf", tie: "lives", what: "is out: wheels a handcart", here: false },
  { id: "h.1", name: "Marga Tinderhorn", folk: "dwarf", tie: "lives", what: "cooks a stew over the hearth", here: true },
  { id: "h.2", name: "Bofrin Tinderhorn", folk: "dwarf", tie: "lives", what: "spins wool by the fire", here: true },
];
const drawn: Drawn[] = [
  { id: "x:0", folk: "dwarf", does: "stirs the pot at the hearth", floor: 0 },
  { id: "x:1", folk: "gnome", does: "sits at the table with a cup", floor: 0, staff: false },
  { id: "x:2", folk: "dwarf", does: "makes the beds", floor: 1 },
];
describe("the panel's people", () => {
  it("are those drawn, with what they do in the picture, then those out; nobody out is drawn", () => {
    const l = listed(drawn, house, "home");
    expect(l.filter((p) => p.here).map((p) => [p.name, p.what])).toEqual([
      ["Marga Tinderhorn", "stirs the pot at the hearth"],
      [`${helperName("x:1", "gnome")}, a neighbour`, "sits at the table with a cup"],
      ["Bofrin Tinderhorn", "makes the beds"],
    ]);
    expect(l.filter((p) => p.out).map((p) => p.name)).toEqual(["Durr Tinderhorn"]);
    expect(listFaults(l, drawn, house)).toEqual([]);
  });
  it("one floor open: its own first, the household on other floors by floor", () => {
    const f = onFloor(listed(drawn, house, "home"), 1);
    expect(f.map((p) => `${p.name}: ${p.what}`)).toEqual(["Bofrin Tinderhorn: makes the beds", "Marga Tinderhorn: is on floor 1", "Durr Tinderhorn: is out: wheels a handcart"]);
  });
  it("planted faults: the rules' list as it was is caught, and so is a body given to one who is out", () => {
    const old = house.map((p) => ({ name: p.name, folk: p.folk, what: p.what, here: p.here, out: !p.here, id: p.id }));
    expect(listFaults(old, drawn, house)).toEqual(["3 drawn, 2 listed as here"]);
    const wrong = listed(drawn, house.map((p) => ({ ...p, here: true })), "home");
    expect(listFaults(wrong, drawn, house)).toContain("Durr Tinderhorn is out by the rules but drawn");
  });
});

import * as THREE from "three";
import { beforeAll } from "vitest";
import { castle, keeps, spires } from "../src/hold/castle";
import { Kit, type Stuff } from "../src/hold/kit";
import { places } from "../src/hold/places";
import { BUILDINGS, type Drawn as City } from "../src/hold/register";
import type { Stuffs } from "../src/hold/stuff";
import { city } from "../src/hold/town";
import { peopleIn, prepare } from "../src/hold/rooms/open";
import { roleOf } from "../src/hold/page/listed";

/** What contradicts itself, whatever the table says: a customer at the anvil, a guest called a servant, a customer asleep, a carrier playing on the floor. */
const odd = (label: string, does: string, staff: boolean) =>
  (/customer|visitor|neighbour|courtier|guest|bather/.test(label) && /anvil|loom|forge|hammer|at the bench|lever|crank|on guard|keeps the door|keeps the inn|drawing ale/.test(does)) ||
  (!staff && /maid|cook|hand|porter|page|keeper|server|clerk/.test(label) && !/apprentice/.test(label)) ||
  (staff && /customer|neighbour|courtier|visitor/.test(label)) ||
  (/customer|buyer|carrier|journeyman/.test(label) && /asleep|nods off|plays on the floor/.test(does));
describe("act and role from one row, over all 755", () => {
  const seen: { label: string; does: string; staff: boolean }[] = [];
  beforeAll(() => {
    const plain = new Proxy({}, { get: () => new THREE.MeshBasicMaterial() }) as Stuffs;
    const k = new Kit();
    city(k);
    castle(k);
    keeps(k);
    spires(k);
    places(k);
    const big = k.meshes(plain);
    const drawn: City = { pieces: k.pieces, doors: k.doors, geo: new Map(big.children.map((m) => [m.userData.stuff as Stuff, (m as THREE.Mesh).geometry])) };
    for (const b of BUILDINGS) {
      const p = prepare(drawn, b.id, plain);
      if (!p) continue;
      while (!p.inside.ready) p.inside.build();
      const kind = b.id.startsWith("castle") ? "court" : b.kind === "place" ? "place" : p.role === "home" || p.role === "manor" || p.role === "bunkhouse" ? "home" : "trade";
      for (const h of [8, 13, 20]) {
        const here = peopleIn(p, h).here;
        const l = listed(here.map((x) => ({ id: x.id, folk: x.look.folk, does: x.does, floor: x.floor, staff: x.staff })), [], kind);
        for (const [i, x] of l.entries()) if (x.here) seen.push({ label: x.name.split(", ")[1], does: x.what, staff: !!here[i]?.staff });
      }
    }
  }, 900_000);
  it("nobody's role contradicts their act", () => {
    expect(seen.length).toBeGreaterThan(5000);
    const bad = seen.filter((x) => odd(x.label, x.does, x.staff));
    expect(bad.slice(0, 5)).toEqual([]);
  });
  it("planted fault: roles taken in turn, as the panel had them, are caught", () => {
    const turn = ["a customer", "a hand", "an apprentice", "a carrier", "a buyer", "a journeyman"];
    const bad = seen.filter((x, i) => odd(turn[i % turn.length], x.does, x.staff));
    expect(bad.length).toBeGreaterThan(100);
    void roleOf;
  });
});
