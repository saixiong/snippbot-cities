/** Zionnel's drawing under the one interface: how an open house and the whole city fit into what the page leaves free, and
 * which floor a point lies in. The real shapes, without a graphics card. */
import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import type { Inset } from "../src/city/types";
import type { P3 } from "../src/zion/base";
import { Canyon } from "../src/zion/desk";
import { HOMES as OTHERS } from "../src/zion/homes";
import { nextHours } from "../src/zion/page/hours";
import { CITY } from "../src/zion/page/real";
import { SKINS, toRock } from "../src/zion/plan";
import { toSkull } from "../src/zion/ropes";
import { SKULL_HOME } from "../src/zion/rooms";
import { sizeOf, viewOf, type View } from "../src/zion/rooms/move";
import { depth, floorY, shapeOf, toLocal, toWorld } from "../src/zion/rooms/shape";

const HOMES = [...OTHERS, SKULL_HOME];
const PANEL: Inset = { left: 0, right: 405, top: 10, bottom: 10 };
const PHONE: Inset = { left: 0, right: 0, top: 10, bottom: 400 };
const bare = (w: number, h: number, covered: Inset, inside: string | null = null) => {
  const camera = new PerspectiveCamera(h > w ? 52 : 38, w / h, 0.1, 5000);
  const c: Canyon = Object.assign(Object.create(Canyon.prototype), {
    ...{ camera, covered, spots: [], homes: HOMES, byId: new Map(HOMES.map((x) => [x.id, x])), ruleOf: new Map() },
    lib: { shapeOf, viewOf, sizeOf, toLocal, toWorld, floorY, depth, toRock, toSkull },
    canvas: { getBoundingClientRect: () => ({ width: w, height: h }) },
    inside: { id: inside, what: "all" },
  });
  /** where a point is on the canvas when the eye stands as `v` says, with the free part's middle in the middle */
  const seen = (v: View, p: P3) => {
    const k = Math.cos(v.pitch) * v.far;
    camera.position.set(v.aim[0] + Math.sin(v.yaw) * k, v.aim[1] + Math.sin(v.pitch) * v.far, v.aim[2] + Math.cos(v.yaw) * k);
    camera.lookAt(...v.aim);
    camera.setViewOffset(w, h, (covered.right - covered.left) / 2, (covered.bottom - covered.top) / 2, w, h);
    camera.updateMatrixWorld();
    const q = new Vector3(...p).project(camera);
    return [((q.x + 1) / 2) * w, ((1 - q.y) / 2) * h, q.z] as const;
  };
  return { c, camera, seen };
};
/** The floors' corners of a house, at the floor. */
const corners = (id: string, level: "all" | number = "all") => {
  const sh = shapeOf(HOMES.find((h) => h.id === id)!);
  return sh.floors.filter((f) => level === "all" || f.n === level).flatMap((f) => f.pts.map(([x, z]) => toWorld(sh.frame, [x, floorY(f, x, z), z]) as P3));
};
const view = (c: Canyon, id: string, what: "all" | number) => (c as unknown as { closeView(id: string, what: "all" | number): View }).closeView(id, what);

describe.each([["a wide window", 1440, 800, PANEL], ["a phone", 390, 740, PHONE]] as const)("on %s", (_, w, h, covered) => {
  it("an open house is all in the free part, and fills most of it", () => {
    const { c, seen } = bare(w, h, covered);
    const some = HOMES.filter((_, i) => i % 23 === 0).map((x) => x.id);
    for (const id of [...some, "stop:kitchens", "place:skull", "tent:hush", "bone:horn tower"]) {
      const at = corners(id).map((p) => seen(view(c, id, "all"), p));
      const [xs, ys] = [at.map((p) => p[0]), at.map((p) => p[1])];
      expect(Math.min(...xs), id).toBeGreaterThan(covered.left);
      expect(Math.max(...xs), id).toBeLessThan(w - covered.right);
      expect(Math.min(...ys), id).toBeGreaterThan(covered.top);
      expect(Math.max(...ys), id).toBeLessThan(h - covered.bottom);
      const share = Math.max((Math.max(...xs) - Math.min(...xs)) / (w - covered.left - covered.right), (Math.max(...ys) - Math.min(...ys)) / (h - covered.top - covered.bottom));
      expect(share, id).toBeGreaterThan(0.45);
    }
  });
  it("one floor of a tall house is seen from nearer by than all of them", () => {
    const { c } = bare(w, h, covered);
    for (const n of [0, 6, 13]) expect(view(c, "bone:horn tower", n).far).toBeLessThan(view(c, "bone:horn tower", "all").far / 2);
  });
  it("the whole city shows every great skin, and the Skull", () => {
    const { c, seen } = bare(w, h, covered);
    const at = [...SKINS.map((s): P3 => [s.x, s.y, s.z]), [16, 200, -67] as P3];
    Object.assign(c, { spots: at.map((p, i) => ({ id: `${i}`, at: p })) });
    const v = (c as unknown as { city(): View }).city();
    expect([v.yaw, v.pitch]).toEqual([CITY.yaw, CITY.pitch]);
    for (const p of at) {
      const [x, y] = seen(v, p);
      expect(x).toBeGreaterThan(covered.left);
      expect(x).toBeLessThan(w - covered.right);
      expect(y).toBeGreaterThan(covered.top);
      expect(y).toBeLessThan(h - covered.bottom);
    }
  });
});

it("looks at every great tent past the rocks that stand round it", () => {
  const { c } = bare(1440, 800, PANEL);
  for (const h of HOMES.filter((x) => x.id.startsWith("tent:"))) {
    const v = view(c, h.id, "all");
    const k = Math.cos(v.pitch) * v.far;
    const eye: P3 = [v.aim[0] + Math.sin(v.yaw) * k, v.aim[1] + Math.sin(v.pitch) * v.far, v.aim[2] + Math.cos(v.yaw) * k];
    const pts = corners(h.id);
    const mid = [0, 1, 2].map((i) => pts.reduce((n, p) => n + p[i], 0) / pts.length) as P3;
    mid[1] += 1;
    expect(c.clear(eye, mid), h.id).toBe(true);
  }
});

it("knows the floor that a point lies in", () => {
  for (const id of ["stop:kitchens", "bone:horn tower", "home:hesitation/2"]) {
    const { c } = bare(1440, 800, PANEL, id);
    const sh = shapeOf(HOMES.find((h) => h.id === id)!);
    for (const f of sh.floors) {
      const [x, z] = [0, 1].map((i) => f.pts.reduce((n, p) => n + p[i], 0) / f.pts.length);
      for (const up of [0.02, 1]) expect(c.floorOf(toWorld(sh.frame, [x, floorY(f, x, z) + up, z]) as P3), `${id} ${f.n} ${up}`).toBe(f.n);
    }
    expect(c.floorOf([0, -500, 0])).toBeNull();
  }
});

it("names who is on the floors one sees unless something stands before them, and knows each floor's left end", () => {
  const id = "stop:kitchens";
  const { c, camera, seen } = bare(1440, 800, PANEL, id);
  const shape = shapeOf(HOMES.find((h) => h.id === id)!);
  const at = (n: number, dx = 0): P3 => {
    const f = shape.floors[n];
    const [x, z] = [0, 1].map((i) => f.pts.reduce((m, p) => m + p[i], 0) / f.pts.length);
    return toWorld(shape.frame, [x + dx, floorY(f, x, z) + 1.05, z]) as P3;
  };
  const folk = [0, 1].map((n) => ({ floor: n, key: `p${n}`, name: `Hand ${n}`, words: `Hand ${n}: at work`, at: at(n) as P3 | null }));
  const v = view(c, id, "all");
  const where = folk.map((x) => seen(v, x.at!));
  let hides = -1;
  const asked: number[] = [];
  Object.assign(c, {
    ...{ asked: new Map(), frames: 9 },
    roomsDrawn: { opened: () => ({ shape, everybody: (f: number | "all") => folk.filter((x) => f === "all" || x.floor === f).map(({ at: _, floor, ...x }) => ({ ...x, over: () => folk[floor].at })) }) },
    // a wall three before whoever is on the floor that is hidden
    picture: { depths: (all: number[][]) => (asked.push(all.length), all.map(([, y]) => (Math.abs(y * 800 - (where[hides]?.[1] ?? -99)) < 2 ? v.far - 6 : 1e4))), depthAt: () => null },
  });
  const names = (f: number | "all") => ((c as unknown as { asked: Map<string, number> }).asked.clear(), c.people(f).map((x) => x.name));
  const far = folk.map((x) => camera.position.distanceTo(new Vector3(...x.at!)));
  expect(names("all")).toEqual(far[0] < far[1] ? ["Hand 0", "Hand 1"] : ["Hand 1", "Hand 0"]); // the nearest first
  expect(asked).toEqual([2]); // the card once for both
  expect(names(1)).toEqual(["Hand 1"]);
  hides = 0;
  expect(names("all")).toEqual(["Hand 1"]);
  const [one] = c.people(1);
  expect(one.over()!.map(Math.round)).toEqual(where[1].slice(0, 2).map(Math.round));
  folk[1].at = null; // gone out
  expect(one.over()).toBeNull();
  const ends = shape.floors.map((_, i) => c.edge(i)!);
  shape.floors.forEach((f, i) => {
    const all = f.pts.map(([x, z]) => seen(v, toWorld(shape.frame, [x, floorY(f, x, z) + f.h * 0.3, z]) as P3)[0]);
    expect(ends[i][0]).toBeCloseTo(Math.min(...all), 3);
  });
  expect(c.edge(99)).toBeNull();
});

it("a chosen light changes the light alone, also on the ride in the dark, which takes the city to the night", () => {
  let now = { lit: 14, lives: 14 };
  const on = (light: number | null, dark: boolean) => {
    for (let i = 0; i < 120; i++) now = nextHours(now, 14, light, dark);
    return [now.lit, now.lives].map((h) => +h.toFixed(2));
  };
  expect(on(2, false)).toEqual([2, 14]);
  expect(on(null, false)).toEqual([14, 14]);
  expect(on(null, true)).toEqual([22, 22]);
  expect(on(12, true)).toEqual([12, 22]);
  expect(on(12, false)).toEqual([12, 14]);
});
