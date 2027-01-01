/**
 * Labyrinth's rooms: every home and place opens on every level, with people on every floor in use at three hours,
 * nobody in furniture or walls, everything resting on something, and no street with the same room twice. Each check
 * also meets a planted fault, so that a check that cannot fail is caught.
 */
import * as THREE from "three";
import { beforeAll, describe, expect, test } from "vitest";
import { Rooms } from "../src/laby/rooms";
import { HOMES } from "../src/laby/homes";
import { SHAPES } from "../src/laby/shape";
import { bareFaults, EVENING, fullFaults, hallFaults, HOURS, openFaults, peopleFaults, restFaults, stairFaults, standFaults, streetFaults } from "../src/laby/rooms/checks";
import { householdOf, atHome } from "../src/laby/rooms/folk";
import { placeAt } from "../src/laby/rooms/people";
import { at, holesOf, HOUSEHOLDS, insideOf, wallAt, type Inside } from "../src/laby/rooms/plan";

const T = { timeout: 900_000 };
let all: Inside[] = [];
const some = (list: string[], n = 6) => list.slice(0, n).join("\n");
beforeAll(() => {
  all = SHAPES.map((id) => insideOf(id)!).filter(Boolean);
}, 900_000);
const copy = (s: Inside): Inside => structuredClone({ ...s, shape: { ...s.shape, floors: [] } }) as Inside;
const firstWith = (f: (s: Inside) => boolean) => all.find(f)!;

describe("every building opens on every level", () => {
  test("all homes and places have their rooms, a way up between each two floors, and every spot reachable", T, () => {
    expect(all.length).toBe(SHAPES.length);
    const bad = all.flatMap((s) => openFaults(s));
    expect(bad, some(bad)).toEqual([]);
  });
  test("fails on a building whose way up was taken away", T, () => {
    const s = copy(firstWith((x) => x.rooms.length >= 3));
    s.shape = all.find((x) => x.id === s.id)!.shape;
    s.stairs = s.stairs.filter((st) => st.from !== 1);
    expect(openFaults(s).join()).toMatch(/no way up from floor 1/);
  });
  test("fails on a floor whose spots are walled off by a thing across it", T, () => {
    const real = firstWith((x) => x.kindred === "bole" && x.rooms[0].posts.filter((p) => !p.on).length > 2);
    const s = copy(real);
    s.shape = real.shape;
    const r = s.rooms[0];
    // a great chest round the whole middle leaves nothing joined to the door
    r.things.push({ key: "0/wall/1", kind: "chest", x: r.mx, z: r.mz, y: r.y, turn: 0, r: Math.min(...r.R) - 0.3, h: 0.3, rest: "floor", s: 0 });
    expect(openFaults(s).length).toBeGreaterThan(0);
  });
});

describe("no way up crosses a window", () => {
  test("in every building, no step, rail or column stands in front of a window or the door", T, () => {
    const bad = all.flatMap((s) => stairFaults(s));
    expect(bad, some(bad)).toEqual([]);
  });
  test("fails on Stillroot's stair laid along its wall as it was, and on a stair put before a knothole", T, () => {
    const real = all.find((x) => x.id === "home-3")!;
    const s = copy(real);
    s.shape = real.shape;
    const t0 = (real.shape.door.turn ?? 0) + Math.PI * 0.8;
    s.stairs[0] = { ...s.stairs[0], kind: "wall", t0, t1: t0 + 2.2 };
    expect(stairFaults(s).join()).toMatch(/wall stair from floor 0 crosses a window/);
    const s2 = copy(real);
    s2.shape = real.shape;
    const a = s2.rooms[0];
    const h = holesOf(a).find((x) => !x.door)!;
    const [x, z] = at(a, h.t, wallAt(a, h.t) - 0.75);
    s2.stairs[0] = { ...s2.stairs[0], x, z };
    expect(stairFaults(s2).join()).toMatch(/post stair from floor 0 crosses a window/);
  });
});

describe("no bare floor, and a hall full in the evening", () => {
  test("a thing to every ten of floor, and every wide room has a group standing in its middle", T, () => {
    const bad = all.flatMap((s) => fullFaults(s));
    expect(bad, some(bad)).toEqual([]);
  });
  test("no floor has a bare round more than 3 m across (review 15), and one emptied of what stands in its middle has", T, () => {
    const bad = all.flatMap((s) => bareFaults(s));
    expect(bad, some(bad)).toEqual([]);
    const real = all.find((x) => x.id === "home-3")!;
    const s = copy(real);
    s.shape = real.shape;
    s.rooms[0].things = s.rooms[0].things.filter((t) => t.rest !== "floor");
    expect(bareFaults(s).join()).toMatch(/home-3 floor 0 \(hall\): a bare round/);
  });
  test(`at ${EVENING}:00 every home's hall holds one to about nine of floor (2 to 8), each at supper, music, mending, play or talk`, T, () => {
    const bad = all.flatMap((s) => hallFaults(s, placeAt(s, EVENING)));
    expect(bad, some(bad)).toEqual([]);
    const still = all.find((x) => x.id === "home-3")!;
    const n = placeAt(still, EVENING).filter((p) => p.room === 0).length;
    expect(n).toBeGreaterThanOrEqual(5);
    expect(n).toBeLessThanOrEqual(8);
  });
  test("fails on Stillroot's hall as it was: a table at the wall and nothing in the middle, three people at 8 in the evening", T, () => {
    const real = all.find((x) => x.id === "home-3")!;
    const s = copy(real);
    s.shape = real.shape;
    const r = s.rooms[0];
    r.things = r.things.filter((t) => t.rest !== "floor" || !t.key.includes("/"))
      .concat(real.rooms[0].things.filter((t) => t.rest === "wall").slice(0, 4));
    expect(fullFaults(s).join()).toMatch(/home-3 floor 0 \(hall\): \d+ things on/);
    const few = placeAt(real, EVENING).filter((p) => p.room !== 0 || p.folk.shift === "kin");
    expect(hallFaults(real, few).join()).toMatch(/home-3 floor 0 \(hall, \d+ of floor\): 2 at 20, 8 wanted/);
  });
});

describe("people are on every floor in use", () => {
  test(`at ${HOURS.join(", ")} every floor not closed has somebody, and a closed one shows why`, T, () => {
    const bad = all.flatMap((s) => HOURS.flatMap((h) => peopleFaults(s, placeAt(s, h), h)));
    expect(bad, some(bad)).toEqual([]);
  });
  test("every household has as many in at noon and midnight as it has floors", () => {
    for (const n of [1, 2, 3, 4, 5])
      for (const seed of [1, 7, 33, 101]) {
        const f = householdOf("t", "cap", seed, n);
        for (const h of [0, 3, 12, 17.7, 18, 23]) expect(f.filter((x) => atHome(x, h)).length).toBeGreaterThanOrEqual(n);
      }
  });
  test("the households the life lane reads are the people in the rooms", T, () => {
    const all2 = HOUSEHOLDS();
    for (const h of HOMES) expect(all2.get(h.id)!.map((f) => f.id + f.shift)).toEqual(all.find((x) => x.id === h.id)!.folk.map((f) => f.id + f.shift));
  });
  test("fails when a floor has only one, and when nobody there uses a thing (NPC guide, section 4)", T, () => {
    const s = firstWith((x) => x.rooms.length >= 2);
    const p = placeAt(s, 20);
    const r = s.rooms[0];
    const one = p.filter((x) => x.room !== r.i || x === p.find((y) => y.room === r.i));
    expect(peopleFaults(s, one, 20).join()).toMatch(/only one at 20/);
    const idle = p.map((x) => (x.room === r.i ? { ...x, at: undefined } : x));
    expect(peopleFaults(s, idle, 20).join()).toMatch(/nobody uses a thing at 20/);
  });
  test("fails when a floor is left empty", T, () => {
    const s = firstWith((x) => x.rooms.filter((r) => !r.closed).length >= 2);
    const p = placeAt(s, 14).filter((x) => x.room !== s.rooms.find((r) => !r.closed)!.i);
    expect(peopleFaults(s, p, 14).join()).toMatch(/nobody at 14/);
  });
});

describe("nobody stands in furniture or walls", () => {
  test("at three hours, everybody stands on free floor, sits or lies on what they use", T, () => {
    const bad = all.flatMap((s) => HOURS.flatMap((h) => standFaults(s, placeAt(s, h))));
    expect(bad, some(bad)).toEqual([]);
  });
  test("fails on somebody put inside a table, and on somebody put into the wall", T, () => {
    const s = firstWith((x) => x.rooms.some((r) => r.things.some((t) => t.kind === "table")));
    const p = placeAt(s, 8);
    const r = s.rooms.find((q) => q.things.some((t) => t.kind === "table"))!;
    const t = r.things.find((q) => q.kind === "table")!;
    const one = { ...p[0], room: r.i, x: t.x, z: t.z, at: undefined };
    expect(standFaults(s, [one]).join()).toMatch(/stands in table/);
    const two = { ...p[0], room: r.i, x: r.mx + Math.max(...r.R) + 0.3, z: r.mz, at: undefined };
    expect(standFaults(s, [two]).join()).toMatch(/in the wall/);
  });
});

describe("everything rests on something", () => {
  test("things stand on the floor or at the wall, or hang from a ceiling above the heads", T, () => {
    const bad = all.flatMap((s) => restFaults(s));
    expect(bad, some(bad)).toEqual([]);
  });
  test("fails on a thing that floats, and on a thing hung from the open sky", T, () => {
    const real = firstWith((x) => x.rooms.some((r) => r.kind === "terrace") && x.rooms.some((r) => r.things.length > 2));
    const s = copy(real);
    s.shape = real.shape;
    const r = s.rooms.find((q) => q.things.some((t) => t.rest === "floor"))!;
    r.things.find((t) => t.rest === "floor")!.y += 0.5;
    expect(restFaults(s).join()).toMatch(/floats/);
    const top = s.rooms.find((q) => q.kind === "terrace")!;
    top.things.push({ key: "x", kind: "gourds", x: top.mx, z: top.mz, y: top.y + top.h - 0.05, turn: 0, r: 0, h: 0.6, rest: "hang", s: 0 });
    expect(restFaults(s).join()).toMatch(/open sky/);
  });
});

describe("no street has the same room twice", () => {
  test("all homes", T, () => {
    const bad = streetFaults(all);
    expect(bad, some(bad)).toEqual([]);
    expect(new Set(HOMES.map((h) => all.find((s) => s.id === h.id)!.street)).size).toBeGreaterThan(40);
  });
  test("fails when one home's room is copied into its neighbour's", T, () => {
    const a = all.find((s) => s.kindred && all.some((b) => b !== s && b.street === s.street && b.rooms.some((r) => r.use === s.rooms[0].use)))!;
    const b = all.find((x) => x !== a && x.street === a.street && x.rooms.some((r) => r.use === a.rooms[0].use))!;
    const c = copy(b);
    c.rooms.find((r) => r.use === a.rooms[0].use)!.plan = a.rooms[0].plan;
    expect(streetFaults([a, c]).length).toBe(1);
  });
});

describe("a click on the open building keeps it open (audit #32)", () => {
  test("choosing the building that is open, with no level asked, leaves it at its level; another one stands closed", T, () => {
    const R = new Rooms(new THREE.Scene(), null);
    R.open("home-3", 1);
    R.open("home-3");
    expect(R.level).toBe(1);
    R.open("home-0");
    expect(R.level).toBe("out");
    // the old way, a flight that asks for "out", closes it: what the check is there to catch
    R.open("home-0", "all");
    R.open("home-0", "out");
    expect(R.level).toBe("out");
    R.close();
  });
});
