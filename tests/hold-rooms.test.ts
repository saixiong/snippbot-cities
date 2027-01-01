/**
 * Lane rooms' checks on every building of Northhold, each shown to fail on a faulty copy: every building opens on every
 * floor; people on every floor in use at three hours; nobody in furniture or walls; everything rests on something; no
 * two homes in one street with the same room; every building a name, none twice. `FEW=1` takes every tenth building.
 */
import * as THREE from "three";
import { beforeAll, describe, expect, it } from "vitest";
import { castle, keeps, spires } from "../src/hold/castle";
import { Kit, type Stuff } from "../src/hold/kit";
import { places } from "../src/hold/places";
import { BUILDINGS, type Drawn } from "../src/hold/register";
import type { Stuffs } from "../src/hold/stuff";
import { city } from "../src/hold/town";
import * as c from "../src/hold/rooms/checks";
import type { Here } from "../src/hold/rooms/folk";
import { NAMES } from "../src/hold/rooms/names";
import { peopleIn, prepare, type Prepared } from "../src/hold/rooms/open";

const plain = new Proxy({}, { get: () => new THREE.MeshBasicMaterial() }) as Stuffs;
/** The NPC guide asks for two on every floor at 8, 20 and 3; the audit counted at 12 and 22 as well (A25): every part of the day. */
const HOURS = [8, 20, 3, 12, 22, 17];
const LONG = 1_800_000;
let drawn: Drawn;
const ready: Prepared[] = [];
const broken: { id: string; error: string }[] = [];
const seen = new Map<string, ReturnType<typeof peopleIn>>();

beforeAll(() => {
  const k = new Kit();
  city(k);
  castle(k);
  keeps(k);
  spires(k);
  places(k);
  const big = k.meshes(plain);
  drawn = { pieces: k.pieces, doors: k.doors, geo: new Map(big.children.map((m) => [m.userData.stuff as Stuff, (m as THREE.Mesh).geometry])) };
  const all = process.env.FEW ? BUILDINGS.filter((_, i) => i % 10 === 0) : BUILDINGS;
  for (const b of all) {
    try {
      const p = prepare(drawn, b.id, plain);
      while (!p.inside.build());
      ready.push(p);
      for (const h of HOURS) seen.set(`${b.id}@${h}`, peopleIn(p, h));
    } catch (e) {
      broken.push({ id: b.id, error: String((e as Error).message) });
    }
  }
}, LONG);

const say = (f: c.Fault[]) => f.slice(0, 25).map((x) => `${x.id}${x.floor === undefined ? "" : ` floor ${x.floor}`}: ${x.what}`);

describe("every building opens", () => {
  it("is made, from its own walls, on every floor", () => {
    expect(broken.slice(0, 20)).toEqual([]);
    expect(say(ready.flatMap(c.opens))).toEqual([]);
    expect(ready.length).toBeGreaterThan(process.env.FEW ? 60 : 700);
  });
  it("finds a floor with no stair up, and one with no walls", () => {
    const p = ready.find((q) => q.inside.storeys.length > 2)!;
    const stairs = p.inside.stairs[1];
    p.inside.stairs[1] = [];
    expect(c.opens(p).some((f) => f.what.includes("no stair"))).toBe(true);
    p.inside.stairs[1] = stairs;
    const outline = p.inside.storeys[0].outline;
    p.inside.storeys[0].outline = [];
    expect(c.opens(p).some((f) => f.what.includes("no walls"))).toBe(true);
    p.inside.storeys[0].outline = outline;
    expect(c.opens(p)).toEqual([]);
  });
});
describe("people on every floor in use", () => {
  it("at six hours of the day, two at least on each", () => {
    const f = ready.flatMap((p) => HOURS.flatMap((h) => c.peopled(p, seen.get(`${p.b.id}@${h}`)!.here, seen.get(`${p.b.id}@${h}`)!.uses, h)));
    expect(say(f)).toEqual([]);
  });
  it("finds a floor in use with nobody on it", () => {
    const p = ready.find((q) => q.inside.storeys.length > 1)!;
    const { here, uses } = seen.get(`${p.b.id}@20`)!;
    const used = uses.findIndex((u) => u.used);
    expect(c.peopled(p, here.filter((h) => h.floor !== used), uses, 20).length).toBeGreaterThan(0);
    // and one with a single person on it
    const one = here.filter((h) => h.floor === used).slice(1);
    expect(c.peopled(p, here.filter((h) => h.floor !== used || !one.includes(h)), uses, 20).length).toBeGreaterThan(0);
  });
});
describe("nobody stands in furniture or walls", () => {
  it("at three hours of the day", () => {
    expect(say(ready.flatMap((p) => HOURS.flatMap((h) => c.standing(p, seen.get(`${p.b.id}@${h}`)!.here))))).toEqual([]);
  });
  it("finds one in a wall, one on a table, one sitting on nothing and one asleep on the floor", () => {
    const p = ready.find((q) => seen.get(`${q.b.id}@8`)!.here.some((h) => h.spot.act === "work" || h.spot.act === "stand"))!;
    const here = seen.get(`${p.b.id}@8`)!.here;
    const one = here.find((h) => h.spot.act === "work" || h.spot.act === "stand")!;
    const moved = (h: Here, x: number, z: number, act = h.spot.act): Here => ({ ...h, spot: { ...h.spot, x, z, act } });
    expect(c.standing(p, [moved(one, 999, 999)]).length).toBe(1);
    const s = p.inside.storeys[one.floor];
    const table = s.things.find((t) => t.name === "table" || t.name === "counter" || t.name === "workbench" || t.name === "bed");
    if (table) expect(c.standing(p, [moved(one, (table.box[0][0] + table.box[1][0]) / 2, (table.box[0][2] + table.box[1][2]) / 2, "stand")]).length).toBe(1);
    const free = s.grid;
    let open: [number, number] | null = null;
    free.each((x, z, n) => {
      if (!open && free.ok[n] && !s.things.some((t) => x > t.box[0][0] - 0.3 && x < t.box[1][0] + 0.3 && z > t.box[0][2] - 0.3 && z < t.box[1][2] + 0.3)) open = [x, z];
    });
    expect(open).not.toBeNull();
    expect(c.standing(p, [moved(one, ...open!, "sit")]).length).toBe(1);
    expect(c.standing(p, [moved(one, ...open!, "lie")]).length).toBe(1);
  });
});
describe("everything rests on something", () => {
  it("on the floor, on another thing, or on a wall", () => {
    expect(say(ready.flatMap(c.resting))).toEqual([]);
  });
  it("finds a chest lifted off the floor", () => {
    const p = ready.find((q) => q.inside.storeys.some((s) => s.things.some((t) => t.name === "chest")))!;
    const t = p.inside.storeys.flatMap((s) => s.things).find((x) => x.name === "chest")!;
    const was = t.box.map((v) => [...v]) as typeof t.box;
    t.box[0][1] += 0.6;
    t.box[1][1] += 0.6;
    expect(c.resting(p).some((f) => f.what.includes("chest"))).toBe(true);
    t.box = was;
  });
});
describe("no two homes in one street have the same room", () => {
  const homes = () => ready.filter((p) => p.b.kind === "house").map((p) => ({ b: p.b, rooms: c.roomsOf(p) }));
  it("in every street", () => {
    expect(say(c.repeats(homes()))).toEqual([]);
  });
  it("finds a room copied next door", () => {
    const all = homes();
    const i = all.findIndex((a) => all.some((o) => o !== a && c.sameStreet(a.b, o.b)));
    const j = all.findIndex((o, n) => n !== i && c.sameStreet(all[i].b, o.b));
    const copy = all.map((x, n) => (n === j ? { ...x, rooms: [...x.rooms, all[i].rooms.find((r) => r.split(" ").length > 2)!] } : x));
    expect(c.repeats(copy).length).toBeGreaterThan(0);
  });
});
describe("the one table of names", () => {
  it("names every building and place, none twice, none from the spare list", () => {
    const names = BUILDINGS.map((b) => NAMES.get(b.id));
    expect(names.filter((n) => !n).length).toBe(0);
    const all = names.map((n) => n!.name);
    expect(all.filter((n, i) => all.indexOf(n) !== i)).toEqual([]);
    expect(BUILDINGS.filter((b) => NAMES.get(b.id)!.spare).map((b) => b.id).slice(0, 20)).toEqual([]);
  });
});
