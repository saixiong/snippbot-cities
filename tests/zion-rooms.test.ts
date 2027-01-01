/**
 * The rooms of Zionnel (sections 7, 10, 13, 15, 16 and the task of the rooms lane): every building opens on every level,
 * people are on every floor in use at three hours of the day, nobody stands in furniture or walls, everything rests on
 * something, and no two homes of a street have the same room. Each check is shown to fail on a planted fault first.
 */
import { describe, expect, it } from "vitest";
import { centred, furnished, opens, peopled, resting, standing, unlike, unlikeColours, walking } from "../src/zion/rooms/check";
import { FLOOR, TONES, WALL } from "../src/zion/rooms/draw";
import { HOMES as HOMES_ } from "../src/zion/homes";
import { homesOf } from "../src/zion/rooms/index";
import { planOf, type Plan } from "../src/zion/rooms/layout";
import { householdOf } from "../src/zion/rooms/names";
import { sceneAt } from "../src/zion/rooms/people";
import { moving } from "../src/zion/rooms/walk";
import { shapeOf } from "../src/zion/rooms/shape";
import { streetOf, type HomeSpec } from "../src/zion/rooms/kinds";

/** ZION_ROOMS_FEW=n checks only every n-th home (a quick look while building); the full run checks all. */
const FEW = +(process.env.ZION_ROOMS_FEW ?? 1);
const HOMES = homesOf({ homes: HOMES_ }).filter((_, i) => i % FEW === 0);
const plan = (s: HomeSpec) => planOf(s, HOMES, shapeOf, householdOf);
const HOURS = [8, 15, 22];
/** NPC_GUIDE section 4: two or more on every floor at these hours */
const PEOPLE_HOURS = [8, 20, 3];
const clone = <T>(x: T): T => structuredClone(x);
/** The home with the most floors that has stairs, for planting faults in. */
const TALL = HOMES.filter((h) => !h.skin && h.build !== "skull").sort((a, b) => shapeOf(b).floors.length - shapeOf(a).floors.length)[0];

describe("zionnel rooms", () => {
  it("has homes of every way of building", () => {
    const builds = new Set(HOMES.map((h) => h.build));
    for (const b of ["carved", "nod", "hung", "kettle", "bell", "rookery", "tent", "bone"]) expect(builds.has(b as never), b).toBe(true);
    expect(HOMES.length * FEW).toBeGreaterThan(300);
  }, 600000);

  it("opens every building on every level", () => {
    // Planted: a floor shrunk to nothing, and a stair taken away.
    const sh = clone(shapeOf(TALL));
    sh.floors[1].pts = sh.floors[1].pts.map(([x, z]) => [x * 0.05, z * 0.05]);
    expect(opens(TALL, sh, plan(TALL)).length).toBeGreaterThan(0);
    const p: Plan = clone(plan(TALL));
    p.rooms[0].stairs = [];
    expect(opens(TALL, shapeOf(TALL), p).length).toBeGreaterThan(0);
    const faults = HOMES.flatMap((h) => opens(h, shapeOf(h), plan(h)));
    expect(faults.slice(0, 20)).toEqual([]);
  }, 600000);

  it("has two or more people on every floor at 8, 20 and 3, each with a thing that is there", () => {
    // Planted: the floor's own two (four in great places) left out; and the scene of a home whose people use nothing.
    let planted = 0;
    for (const h of HOMES.slice(0, 120)) {
      const sc = sceneAt(h, shapeOf(h), plan(h), householdOf(h), 3);
      planted += peopled(h, { ...sc, placed: sc.placed.filter((q) => !q.person.id.includes("/k")) }, 3, plan(h)).length;
    }
    expect(planted).toBeGreaterThan(0);
    const sc = sceneAt(TALL, shapeOf(TALL), plan(TALL), householdOf(TALL), 20);
    expect(peopled(TALL, { ...sc, placed: sc.placed.map((q) => ({ ...q, item: undefined, act: "stand" as const })) }, 20, plan(TALL)).length).toBeGreaterThan(0);
    const faults: string[] = [];
    for (const h of HOMES) for (const hr of PEOPLE_HOURS) faults.push(...peopled(h, sceneAt(h, shapeOf(h), plan(h), householdOf(h), hr), hr, plan(h)));
    expect(faults.slice(0, 20)).toEqual([]);
  }, 600000);

  it("has nobody standing in furniture or walls", () => {
    // Planted: somebody put down in the middle of a thing of the room.
    const sc = clone(sceneAt(TALL, shapeOf(TALL), plan(TALL), householdOf(TALL), 15));
    const who = sc.placed.find((q) => q.seat === 0 && q.act !== "lie")!;
    const it = plan(TALL).rooms[who.floor].items.find((i) => !/rug|line|lamp|plumb|feather|toys|rail|skin|crowd/.test(i.name) && i.rest !== "ceiling")!;
    Object.assign(who, { x: it.x, z: it.z, item: undefined });
    expect(standing(TALL, shapeOf(TALL), plan(TALL), sc).length).toBeGreaterThan(0);
    const faults: string[] = [];
    for (const h of HOMES) for (const hr of HOURS) faults.push(...standing(h, shapeOf(h), plan(h), sceneAt(h, shapeOf(h), plan(h), householdOf(h), hr)));
    expect(faults.slice(0, 20)).toEqual([]);
  }, 600000);

  it("has nobody walking through furniture or walls", () => {
    // Planted: a barrel put down in the middle of a way somebody is walking (the way was chosen before it stood there).
    let planted = 0;
    for (const h of HOMES.slice(0, 120)) {
      if (planted) break;
      const sc = sceneAt(h, shapeOf(h), plan(h), householdOf(h), 15);
      for (const q of sc.placed) {
        const others = sc.placed.filter((o) => o.floor === q.floor);
        const t = Array.from({ length: 60 }, (_, i) => i).find((i) => moving(q, plan(h).rooms[q.floor], others, i).stride !== null);
        if (t === undefined) continue;
        const m = moving(q, plan(h).rooms[q.floor], others, t);
        const p: Plan = clone(plan(h));
        p.rooms[q.floor].items.push({ name: "barrel", key: "planted", x: m.x, z: m.z, y: q.y, face: 0, w: 0.32, d: 0.32, h: 0.42, rest: "floor", wedge: 0 });
        planted += walking(h, shapeOf(h), p, sc).length;
        break;
      }
    }
    expect(planted).toBeGreaterThan(0);
    const faults: string[] = [];
    for (const h of HOMES) for (const hr of HOURS) faults.push(...walking(h, shapeOf(h), plan(h), sceneAt(h, shapeOf(h), plan(h), householdOf(h), hr)));
    expect(faults.slice(0, 20)).toEqual([]);
  }, 900000);

  it("has everything resting on something", () => {
    // Planted: a thing lifted off the floor, and one pushed through the wall.
    const p: Plan = clone(plan(TALL));
    const on = p.rooms.flatMap((r) => r.items).find((i) => i.rest === "floor" || i.rest === "wall")!;
    on.y += 0.3;
    expect(resting(TALL, shapeOf(TALL), p).length).toBeGreaterThan(0);
    const q: Plan = clone(plan(TALL));
    const it = q.rooms[0].items[0];
    it.x += 400;
    expect(resting(TALL, shapeOf(TALL), q).length).toBeGreaterThan(0);
    const faults = HOMES.flatMap((h) => resting(h, shapeOf(h), plan(h)));
    expect(faults.slice(0, 20)).toEqual([]);
  }, 600000);

  it("has no bare box: things on every floor by its size", () => {
    // Planted: a floor emptied of all but a lamp.
    const p: Plan = clone(plan(TALL));
    p.rooms[0].items = p.rooms[0].items.filter((i) => i.name === "lamp");
    expect(furnished(TALL, shapeOf(TALL), p).length).toBeGreaterThan(0);
    expect(HOMES.flatMap((h) => furnished(h, shapeOf(h), plan(h))).slice(0, 20)).toEqual([]);
  }, 600000);

  it("has no room of one colour and no big room empty in the middle", () => {
    // Walls and floor of every stuff told apart (rock walls are its bands); planted: a floor the colour of its walls.
    for (const k of Object.keys(FLOOR)) for (const w of k === "rock" ? TONES : [WALL[k]]) expect(unlikeColours(w, FLOOR[k]), `${k} ${w}`).toBeGreaterThan(0.3);
    expect(unlikeColours(WALL.clay, WALL.clay)).toBeLessThan(0.3);
    // Planted: every big room's middle cleared (its free-standing things and stairs taken out).
    const fault = HOMES.flatMap((h) => {
      const q: Plan = clone(plan(h));
      for (const r of q.rooms) [r.items, r.stairs] = [r.items.filter((i) => i.rest !== "floor"), []];
      return centred(h, shapeOf(h), q);
    });
    expect(fault.length).toBeGreaterThan(0);
    expect(HOMES.flatMap((h) => centred(h, shapeOf(h), plan(h))).slice(0, 20)).toEqual([]);
  }, 600000);

  it("has no two homes of a street with the same room", () => {
    // Planted: two homes of one street given the same room.
    const by = new Map<string, HomeSpec[]>();
    for (const h of HOMES) by.set(streetOf(h), [...(by.get(streetOf(h)) ?? []), h]);
    const two = [...by.values()].find((l) => l.length > 1)!.slice(0, 2);
    const [a, b] = two.map((h) => clone(plan(h)));
    b.rooms[0] = { ...a.rooms[0], floor: b.rooms[0].floor };
    expect(unlike(two, (h) => (h.id === two[0].id ? a : b)).length).toBeGreaterThan(0);
    expect(unlike(HOMES, plan).slice(0, 20)).toEqual([]);
  }, 600000);
});

it("is lit as the light that was chosen, and who is in goes by the hour the city lives at", async () => {
  const { MeshBasicMaterial } = await import("three");
  const { rooms } = await import("../src/zion/rooms/index");
  const mat = new MeshBasicMaterial();
  const drawn = rooms({ homes: HOMES, stuff: { rock: mat, bone: mat, plain: mat, glow: mat, egg: mat } } as unknown as Parameters<typeof rooms>[0]);
  const who = () => JSON.stringify(drawn.opened()!.scene!.placed.map((p) => [p.person.id, p.floor, p.x, p.z, p.act]));
  const light = () => JSON.stringify([drawn.opened()!.u.uNight.value, drawn.opened()!.u.uDay.value]);
  drawn.tick(0, 12, null);
  drawn.open(TALL.id);
  drawn.tick(0.05, 12, null);
  const [noon, bright] = [who(), light()];
  drawn.hour!(23);
  drawn.tick(0.06, 12, null);
  expect(who()).toBe(noon);
  expect(light()).not.toBe(bright);
  const dark = light();
  drawn.tick(0.07, 23, null);
  expect(who()).not.toBe(noon);
  expect(light()).toBe(dark);
  // and so it is with the next house that opens
  drawn.open(null);
  drawn.hour!(12);
  drawn.tick(0.08, 23, null);
  drawn.open(TALL.id);
  expect(light()).toBe(bright);
  expect(who()).not.toBe(noon);
  mat.dispose();
});

it("reduced motion finishes an opening in progress and closes on the next frame", async () => {
  const { MeshBasicMaterial } = await import("three");
  const { rooms } = await import("../src/zion/rooms/index");
  const mat = new MeshBasicMaterial();
  const drawn = rooms({ homes: HOMES, stuff: { rock: mat, bone: mat, plain: mat, glow: mat, egg: mat } } as unknown as Parameters<typeof rooms>[0]);
  drawn.tick(0, 12, null);
  drawn.open(TALL.id);
  drawn.tick(0.05, 12, null);
  expect(drawn.u.uOpen.value).toBeGreaterThan(0);
  expect(drawn.u.uOpen.value).toBeLessThan(1);
  drawn.reducedMotion = true;
  drawn.tick(0.06, 12, null);
  expect(drawn.u.uOpen.value).toBe(1);
  drawn.open(TALL.id, 0);
  drawn.tick(0.07, 12, null);
  const first = drawn.u.uLid.value;
  drawn.open(TALL.id, 1);
  drawn.tick(0.08, 12, null);
  const second = drawn.u.uLid.value;
  expect(second).toBeGreaterThan(first);
  drawn.tick(0.09, 12, null);
  expect(drawn.u.uLid.value).toBe(second);
  drawn.open(null);
  drawn.tick(0.10, 12, null);
  expect(drawn.u.uOpen.value).toBe(0);
  expect(drawn.opened()).toBeNull();
  mat.dispose();
});
