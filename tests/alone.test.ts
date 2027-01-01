import { readFileSync } from "node:fs";
import * as THREE from "three";
import { expect, test } from "vitest";
import { floorsOf, PLACE_FLOORS } from "../src/sky/floors";
import { grown } from "../src/sky/grow";
import { ADDED, Inside } from "../src/sky/inside";
import { levelsOf } from "../src/sky/levels";
import { way } from "../src/sky/layout";
import { Life } from "../src/sky/life";
import { Rig, Spring } from "../src/sky/move";
import { SPOTS } from "../src/sky/plan";
import { BUILDING, BUILDINGS } from "../src/sky/register";
import { Body, depth } from "../src/sky/shape";
import type { SkyInside, SkyTied } from "../src/sky/types";
import { asked, bodyOf, drawn, IDS, levels, mats, ROLE } from "./model";

const tied = (i: number, tie: SkyTied["tie"], here = true): SkyTied => ({
  id: `p${i}`,
  name: `Person ${i}`,
  tie,
  what: "",
  here,
});
const data = (x: Partial<SkyInside>): SkyInside => ({
  id: "the-left-glove",
  name: "X",
  kind: "Home",
  role: "home",
  what: "",
  now: "",
  owner: "The city",
  people: [tied(0, "lives")],
  ...x,
});

const planned = (x: Partial<SkyInside>) => {
  const d = data(x);
  return new Inside(d, mats, levels(d.id));
};
const inside = (x: Partial<SkyInside>) => {
  const it = planned(x);
  while (!it.ready) it.build();
  return it;
};
const crowd = (n: number) =>
  Array.from({ length: n }, (_, i) =>
    tied(
      i,
      i === 0 ? "keeps" : i === 1 ? "owns" : i < 4 ? "works" : "visits",
      i % 3 !== 1,
    ),
  );
test("every building and place has a part of the city's drawing that is its own", () => {
  const { own } = drawn;
  const ids = [...BUILDINGS, ...SPOTS].map((x) => x.id);
  expect(ids).toHaveLength(770);
  expect(ids.filter((id) => !own.get(id)?.runs.length)).toEqual([]);
  // No two of them the same.
  expect(new Set(ids.map((id) => own.get(id))).size).toBe(770);
});

/** How high the middle of each row of windows is on the drawing of a building. */
const windows = (id: string) => {
  const stone = drawn.k.parts.get("stone")!;
  const ys: number[] = [];
  for (const { stuff, from, to } of drawn.own.get(id)!.runs) {
    if (stuff !== "stone") continue;
    for (let i = from; i < to; i += 3) {
      if (!stone.win[i * 4 + 2]) continue;
      const at = [0, 1, 2].map((j) => ({
        y: stone.pos[(i + j) * 3 + 1],
        v: stone.win[(i + j) * 4 + 1],
      }));
      at.sort((a, b) => a.v - b.v);
      const rows = at[2].v - at[0].v;
      for (let r = 0; r < rows; r++)
        ys.push(at[0].y + ((r + 0.5) * (at[2].y - at[0].y)) / rows);
    }
  }
  return ys;
};
test("a building has as many floors inside as rows of windows are drawn on it", () => {
  const more: string[] = [];
  for (const b of BUILDINGS) {
    const h = b.house;
    // What is over the walls of a house is its turret's or its dormers'.
    const top = h ? h.walls[0] + h.walls[1] + (h.shop ? 1.6 : 0) : 999;
    const rows: number[] = [];
    for (const y of windows(b.id).sort((p, q) => p - q))
      if (y > b.y && y < b.y + top && !(y - rows[rows.length - 1] < 0.9))
        rows.push(y);
    if (b.part === "noble") {
      // The towers and wings behind its main house have rows of their own.
      expect(rows.length, b.id).toBeGreaterThan(b.floors);
      expect(rows.length, b.id).toBeLessThan(b.floors + 4);
    } else if (rows.length !== b.floors) {
      // Only where a turret, a setback or a bay window has its windows between the rows of the house.
      expect(h, b.id).toBeTruthy();
      expect([1, 2], b.id).toContain(rows.length - b.floors);
      more.push(b.id);
    }
  }
  expect(more.length).toBeLessThan(20);
});
test("inside, every building and place has all its floors, joined by stairs", () => {
  const all = [
    ...BUILDINGS.map((b) => ({
      ...{ id: b.id, name: b.name, kind: b.kind, role: ROLE[b.kind] },
      floors: b.floors,
    })),
    ...SPOTS.map((s) => ({
      ...{ id: s.id, name: s.id, kind: "place", role: s.id },
      floors: PLACE_FLOORS[s.id].length,
    })),
  ];
  for (const { floors, ...x } of all) {
    expect(x.role, x.kind).toBeTruthy();
    const it = planned(x); // its plan; the rooms are made below
    expect(it.storeys.length, x.id).toBe(floors);
    expect(
      it.storeys.filter((s) => s.kind === "main").length,
      x.id,
    ).toBeLessThan(2);
    expect(it.stairs.length, x.id).toBe(floors - 1);
    for (const [i, s] of it.storeys.entries()) {
      expect(s.use, `${x.id} ${i}`).toMatch(/^[A-Z]/);
      if (i) {
        const under = it.storeys[i - 1];
        expect(s.y - under.y - under.h, `${x.id} ${i}`).toBeGreaterThan(0);
      }
    }
  }
  const tower = inside({ id: "windhouse", role: "windhouse", kind: "place" });
  expect(tower.group.children).toHaveLength(12);
  expect(floorsOf(1, "home", "Home")).toHaveLength(1);
});

test("one gets from every floor to the next, and to every room and the people in it", () => {
  const bad: string[] = [];
  const t = new THREE.Triangle();
  for (const id of IDS) {
    const it = inside({ ...asked(id), people: crowd(7) });
    it.storeys.forEach((s, i) => {
      const doors = [...(it.stairs[i] ?? []), ...(it.stairs[i - 1] ?? [])];
      for (const [x, z] of doors)
        if (!s.outline.some((o) => depth(o, x, z) > 1))
          bad.push(`${id} ${i}: stairs in the wall`);
      for (const f of it.folk) {
        if (f.floor !== i) continue;
        // Nobody stands in a cupboard.
        const y = f.at.y - s.y;
        const chest = new THREE.Box3(
          new THREE.Vector3(f.at.x - 0.1, y + 0.95, f.at.z - 0.1),
          new THREE.Vector3(f.at.x + 0.1, y + 1.45, f.at.z + 0.1),
        );
        for (const m of s.group.children as THREE.Mesh[]) {
          const at = m.geometry?.getAttribute("position");
          for (let j = 0; at && j < at.count; j += 3) {
            t.setFromAttributeAndIndices(at, j, j + 1, j + 2);
            if (!chest.intersectsTriangle(t)) continue;
            bad.push(`${id} ${i} ${s.kind}: ${f.id} in the furniture`);
            break;
          }
        }
        // Each home on the Steps has its own door to the street.
        if (id !== "steps" && doors.length)
          if (!doors.some((d) => way(s.grid, d, [f.at.x, f.at.z])))
            bad.push(`${id} ${i} ${s.kind}: no way to ${f.id}`);
      }
      // All of a room is within the walls.
      const box = new THREE.Box3().setFromObject(s.group);
      const at = new THREE.Box3();
      for (const [x, z] of s.outline.flat())
        at.expandByPoint(new THREE.Vector3(x, 0, z));
      if (!s.open && (box.min.x < at.min.x - 0.3 || box.max.x > at.max.x + 0.3))
        bad.push(`${id} ${i} ${s.kind}: through the wall`);
      if (!s.open && (box.min.z < at.min.z - 0.3 || box.max.z > at.max.z + 0.3))
        bad.push(`${id} ${i} ${s.kind}: through the wall`);
    });
    it.destroy();
  }
  expect(bad).toEqual([]);
}, 240_000);
test("everybody tied to a building is on a floor of it, and not in one another", () => {
  const places = SPOTS.map(({ id }) => ({ id, role: id, kind: "place" }));
  // Of every trade one house with few floors and one with many.
  const some = Object.values(
    Object.fromEntries(
      [...BUILDINGS]
        .sort((a, b) => a.floors - b.floors)
        .flatMap((b) => [
          [`${ROLE[b.kind]} most`, b],
          [`${ROLE[b.kind]} ${b.floors}`, b],
        ]),
    ),
  ).map((b) => ({ id: b.id, role: ROLE[b.kind], kind: b.kind }));
  for (const x of [
    ...places,
    ...some,
    { id: "the-left-glove", role: "something new" },
  ])
    for (const n of [1, 4, 7]) {
      const people = crowd(n);
      const r = inside({ ...x, people });
      const what = `${"id" in x ? x.id : ""} ${x.role}, ${n}`;
      expect(r.folk.map((f) => f.id).sort(), what).toEqual(
        people.map((p) => p.id),
      );
      for (const f of r.folk) {
        const s = r.storeys[f.floor];
        const walls = Math.max(
          ...s.outline.map((o) => depth(o, f.at.x, f.at.z)),
        );
        expect(walls, what).toBeGreaterThan(0.1);
        expect(f.at.y, what).toBeGreaterThan(s.y - 0.3); // in the bath, at most
        expect(f.at.y, what).toBeLessThan(s.y + s.h);
        for (const g of r.folk)
          if (f !== g)
            expect(f.at.distanceTo(g.at), what).toBeGreaterThan(0.55);
      }
      r.destroy();
    }
});
test("who lives there is upstairs, who works there is at work", () => {
  const b = BUILDINGS.find((x) => ROLE[x.kind] === "ware" && x.floors === 5)!;
  const people = [tied(0, "keeps"), tied(1, "lives"), tied(2, "lives")];
  const it = inside({ id: b.id, kind: b.kind, role: "ware", people });
  const on = (id: string) =>
    it.storeys[it.folk.find((f) => f.id === id)!.floor].kind;
  expect(on("p0")).toBe("main");
  for (const id of ["p1", "p2"])
    expect(["sitting", "bedrooms", "rooms", "study"]).toContain(on(id));
});

test("the same building is furnished the same each time", () => {
  const at = () =>
    inside({ id: "the-left-glove", role: "ware", kind: "Hatter" }).folk[0].at;
  expect(at()).toEqual(at());
  expect(BUILDING["the-left-glove"].floors).toBe(6);
});

test("the camera never jumps, also when it is sent elsewhere on the way", () => {
  const s = new Spring(0);
  let [was, speed] = [0, 0];
  for (let i = 0; i < 240; i++) {
    const x = s.step(i < 40 ? 10 : -10, 4, 1 / 60);
    const now = (x - was) * 60;
    expect(Math.abs(now - speed)).toBeLessThan(6); // it speeds up, but not at once
    [was, speed] = [x, now];
  }
  expect(was).toBeCloseTo(-10, 1);
  // The same way, however many pictures there are.
  const end = (n: number) => {
    const x = new Spring(0);
    for (let i = 0; i < n; i++) x.step(1, 4, 0.5 / n);
    return x.x;
  };
  expect(end(5)).toBeCloseTo(end(50), 6);
});
test("a flight from one street to another goes up on the way, and ends where it should", () => {
  const at = new THREE.Vector3(0, 10, 0);
  const rig = new Rig({ at, far: 20, yaw: 0, pitch: 0.3 });
  rig.goal.at.set(120, 10, 0);
  rig.hop();
  let most = 0;
  for (let i = 0; i < 400; i++) {
    rig.step(1 / 60, false);
    most = Math.max(most, rig.now.far);
  }
  expect(most).toBeGreaterThan(40);
  expect(rig.now.far).toBeCloseTo(20, 1);
  expect(rig.going).toBe(false);
  rig.goal.at.set(0, 10, 0);
  rig.hop();
  rig.step(0, true);
  expect(rig.now.at.x).toBe(0);
  expect(rig.now.far).toBe(20);
});

// ------------------------------------------------------------ what somebody asked for
const names = (it: Inside, floor: number) =>
  it.storeys[floor].things.map((t) => t.name);
const teapot = (made: SkyInside["made"], more = 0) => {
  const d = data({ id: "teapot", kind: "place", role: "teapot", made });
  const { soups, to } = grown("teapot", bodyOf("teapot"), more);
  const rows = more
    ? levelsOf("teapot", new Body(soups), to)
    : levels("teapot");
  const it = new Inside(d, mats, rows);
  while (!it.ready) it.build();
  return it;
};
test("what was taken away is gone, what was asked for is there, and the rest stays", () => {
  const was = teapot(undefined);
  const chair = was.storeys[1].things[0].name;
  const had = names(was, 1).filter((n) => n === chair).length;
  const now = teapot({
    rooms: [],
    floors: {
      1: {
        gone: [`${chair}:1`],
        more: [{ id: "t1.0", what: "telescope", colour: "#a8393c" }],
      },
    },
  });
  expect(names(now, 1).filter((n) => n === chair)).toHaveLength(had - 1);
  expect(names(now, 1)).toContain("telescope");
  expect(names(now, 0)).toEqual(names(was, 0));
  const bare = teapot({
    rooms: [],
    floors: { 1: { gone: ["*"], more: [{ id: "t2.0", what: "rug" }] } },
  });
  expect(names(bare, 1)).toEqual(["rug"]);
});
test("another kind of room is furnished as one, and who works there stays on that floor", () => {
  const was = teapot(undefined);
  const floor = was.folk[0].floor;
  const now = teapot({
    rooms: [],
    floors: { 1: { kind: "music", wall: "#3f8f8c", light: 0.5 } },
  });
  expect(now.storeys[1].use).toBe("Music room");
  expect(now.storeys[1].wall).toBe("#3f8f8c");
  expect(names(now, 1)).toContain("piano");
  expect(now.folk[0].floor).toBe(floor);
});
test("an added room is the highest floor, and one gets there by the stairs", () => {
  const rooms = [
    { id: "r1", name: "The Quiet Leaf", kind: "library" as const },
    { id: "r2", name: "Growing room", kind: "green" as const },
  ];
  const it = teapot({ rooms, floors: {} }, 2);
  expect(it.storeys.map((s) => s.use).slice(3)).toEqual([
    "The Quiet Leaf",
    "Growing room",
  ]);
  expect(it.stairs[2]).toHaveLength(1);
  expect(it.stairs[3]).toHaveLength(1);
  // The drawing may be a moment ahead of what is known of it.
  expect(teapot(undefined, 1).storeys).toHaveLength(4);
});
test("everything one can ask for has a drawing", () => {
  const things = readFileSync(
    `${import.meta.dirname}/../server/cities/skerry_rooms.py`,
    "utf8",
  );
  const list = /^THINGS = \(([\s\S]*?)^\)/m.exec(things)![1];
  const all = [...list.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  expect(all.length).toBeGreaterThan(20);
  expect(all.filter((x) => !ADDED[x])).toEqual([]);
});

test("whoever is left alone in a talk goes on with something else", () => {
  const house = inside({
    ...{ id: "teapot", kind: "place", role: "teapot", people: crowd(14) },
  });
  const life = new Life(house, mats);
  const minds = () =>
    [
      ...(
        life as unknown as {
          minds: Map<string, { with: unknown; until: number; t: number }>;
        }
      ).minds.values(),
    ] as { with: { who: { id: string } } | null; until: number; t: number }[];
  let left = 0;
  for (let round = 0; round < 40; round++) {
    for (let i = 0; i < 60; i++) life.move(0.1);
    const m = minds().find((x) => x.with);
    if (!m) continue;
    // The other one goes out of the house, and is back in the same moment.
    const all = house.folk;
    const gone = m.with!.who.id;
    house.folk = all.filter((x) => x.id !== gone);
    life.sync();
    expect(m.with).toBeNull();
    house.folk = all;
    life.sync();
    left++;
  }
  expect(left).toBeGreaterThan(3);
  // Nobody waits for ever.
  for (let i = 0; i < 400; i++) life.move(0.1);
  const slow = minds().filter((m) => !m.with && m.until - m.t > 30);
  expect(slow).toEqual([]);
});
