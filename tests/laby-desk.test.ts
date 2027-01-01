// @vitest-environment jsdom
/**
 * Labyrinth's drawing under the one interface of all cities (`SceneOpts.desk`), with a pretend city and card: it listens to no
 * pointer and no key itself, says what is at a point, and opens, leaves and frames what it is told to.
 */
import * as THREE from "three";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { HOMES } from "../src/laby/homes";
import { mountLaby, type DeskOpts, type LabyDesk, type LabyScene } from "../src/laby/page/scene";
import { BUILDING } from "../src/laby/register";
import type { Booked, Placed } from "../src/laby/rooms/people";

const now = vi.hoisted(() => ({ shows: null as unknown, far: 40, lanes: () => {}, warm: [] as (() => void)[], warmed: 0 }));
const home = HOMES.find((h) => h.form !== "hollow" && h.form !== "parasol" && h.kindred)!;
const [WALL, GROUND] = [new THREE.Vector3(...home.door.p), new THREE.Vector3(0, -500, 0)];
vi.mock("three", async (real) => ({
  ...(await real<typeof THREE>()),
  WebGLRenderer: class {
    setPixelRatio() {}
    setSize() {}
    dispose() {}
  },
}));
vi.mock("../src/laby/lens", () => ({
  Lens: class {
    size() {}
    draw() {}
    destroy() {}
  },
  warmUp: () => (now.warmed++ ? new Promise<void>((r) => now.warm.push(r)) : Promise.resolve()),
}));
vi.mock("../src/laby/page/probe", async (real) => ({
  ...(await real<typeof import("../src/laby/page/probe")>()),
  Probe: class {
    at = () => now.far;
    points = () => Array.from({ length: 81 }, () => now.shows);
    dispose() {}
  },
}));
vi.mock("../src/laby/city", async () => {
  const { rooms } = await import("../src/laby/rooms");
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 0, 1, 0].map((v, i) => v + WALL.getComponent(i % 3)), 3));
  g.setAttribute("tag", new THREE.Float32BufferAttribute([0, 0, 0].fill(home.n + 1), 1));
  g.setIndex([0, 1, 2]);
  const mesh = new THREE.Mesh(g);
  let inside: ReturnType<typeof rooms> | null = null;
  return {
    FIRST_VIEW: { eye: [0, 260, 560], to: [0, 200, 0], fov: 50 },
    World: class {
      scene = new THREE.Scene();
      lanes = [];
      stats = {};
      weather = { calm() {}, set() {} };
      air = { hour() {} };
      lanesReady: Promise<void> = new Promise((r) => (now.lanes = () => ((inside = rooms(this.scene, null as never)), r())));
      bringLanes = () => this.lanesReady;
      drawn = () => [mesh];
      hour = 11;
      see() {}
      move(dt: number, eye: THREE.Vector3) {
        inside?.move?.(dt, this.hour, eye);
      }
    },
  };
});

let scene: LabyScene;
let desk: LabyDesk;
let canvas: HTMLCanvasElement;
let bound: string[];
const said: string[] = [];
const floors: { id: string; uses: string[] }[] = [];
const there: { id: string; people: Placed[]; booked: boolean }[] = [];
const pictures = (ms = 60) => new Promise((r) => setTimeout(r, ms));
const none = { left: 0, right: 0, top: 0, bottom: 0 };
/** the rooms are in, and their programs compiled */
const grown = async () => {
  now.lanes();
  await vi.waitFor(() => expect(now.warm).toHaveLength(1));
  now.warm.pop()!();
  await pictures();
};
beforeEach(async () => {
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    disconnect() {}
  });
  [now.warmed, now.warm, now.shows, now.far] = [0, [], GROUND, 40];
  said.length = floors.length = there.length = 0;
  bound = [];
  canvas = document.body.appendChild(document.createElement("canvas"));
  Object.defineProperties(canvas, { clientWidth: { value: 1280 }, clientHeight: { value: 800 } });
  canvas.getBoundingClientRect = () => new DOMRect(0, 0, 1280, 800);
  const listen = (to: EventTarget) => {
    const real = to.addEventListener.bind(to);
    vi.spyOn(to, "addEventListener").mockImplementation((...a: Parameters<EventTarget["addEventListener"]>) => (bound.push(a[0]), real(...a)));
  };
  listen(canvas);
  listen(window);
  const opts: DeskOpts = {
    inset: none,
    onPicture: () => {},
    onFloors: (id, uses) => floors.push({ id, uses }),
    onThere: (id, people, booked) => there.push({ id, people, booked }),
    onRideOver: (to) => said.push(`over ${to}`),
    who: (p) => `somebody ${p.folk.age}`,
    called: (p) => `${p.folk.id} of floor ${p.room}`,
    out: (name, why) => `${name} ${why}`,
  };
  scene = mountLaby(canvas, { calm: true, desk: opts, onPick: (id) => said.push(`opened ${id}`), onHover: (hit) => hit && said.push(`name ${hit.id}`), onMark: () => said.push("ground") });
  await scene.ready;
  desk = scene.desk!;
  await pictures();
}, 60_000);
afterEach(() => {
  scene.dispose();
  canvas.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("listens to no pointer, wheel or key, and changes no cursor", async () => {
  expect(bound.filter((x) => /pointer|mouse|wheel|key|touch|click|contextmenu|gesture/.test(x))).toEqual([]);
  now.shows = WALL;
  for (const type of ["pointermove", "pointerdown", "pointerup"]) canvas.dispatchEvent(Object.assign(new MouseEvent(type, { clientX: 640, clientY: 400 }), { pointerId: 1 }));
  await pictures();
  expect(said).toEqual([]);
  expect(canvas.style.cursor).toBe("");
});
it("while the rooms' programs are compiled it can't say what is where, and calls the last press when it can", async () => {
  now.lanes();
  await vi.waitFor(() => expect(now.warm).toHaveLength(1));
  now.shows = WALL;
  const [one, two] = [vi.fn(), vi.fn()];
  expect(desk.waits(one)).toBe(true);
  expect(desk.waits(two)).toBe(true);
  expect(desk.at(640, 400, 4)).toBeNull();
  now.warm.pop()!();
  await pictures();
  expect([one.mock.calls.length, two.mock.calls.length]).toEqual([0, 1]);
  expect(desk.waits()).toBe(false);
  expect(desk.at(640, 400, 4)).toEqual({ kind: "building", id: home.id });
  expect(desk.over(640, 400)).toEqual({ kind: "building", id: home.id });
});
it("opens a building with its floors from the ground up, shows one, goes out and in again, and ends in the city", async () => {
  await grown();
  const uses = BUILDING[home.id]!.floors;
  expect(desk.open(home.id, "all")).toBe(true);
  expect(floors).toEqual([{ id: home.id, uses }]);
  expect(scene.seen()).toMatchObject({ what: "inside", id: home.id, floor: "all" });
  desk.open(home.id, uses.length - 1);
  expect(scene.seen().floor).toBe(uses.length - 1);
  desk.exterior(home.id);
  expect(scene.seen()).toMatchObject({ what: "outside", id: home.id });
  desk.open(home.id, 0);
  expect(scene.seen()).toMatchObject({ what: "inside", floor: 0 });
  desk.leave();
  expect(scene.seen().what).toBe("city");
  desk.open(home.id, "all");
  desk.whole();
  expect(scene.seen()).toMatchObject({ what: "city", id: "" });
  // what has no inside is gone to
  expect(desk.open("thirst", "all")).toBe(false);
  expect(scene.seen().what).not.toBe("inside");
});
it("knows who is on the floor one sees, where every floor's left end is, and what is near the eye", async () => {
  await grown();
  const uses = BUILDING[home.id]!.floors;
  expect([desk.people(), desk.edge(0)]).toEqual([[], null]); // from over the whole city nobody is near
  desk.open(home.id, "all");
  await pictures();
  expect(desk.near()).toEqual([]);
  const ends = uses.map((_, i) => desk.edge(i)!);
  for (const [x, y] of ends) expect(x > 0 && x < 1280 && y > 0 && y < 800, `${x} ${y}`).toBe(true);
  expect(ends.map(([, y]) => y)).toEqual(ends.map(([, y]) => y).sort((a, b) => b - a)); // the lowest at the bottom
  expect(desk.edge(uses.length)).toBeNull();
  /** as the rooms themselves have them */
  const inRooms = () => (window as unknown as { labyRooms: { people(): Placed[] } }).labyRooms.people();
  // these, and told again at another hour (in the evening: by day they are out)
  const byDay = there.length;
  expect(there[byDay - 1]).toEqual({ id: home.id, people: inRooms(), booked: false });
  scene.hour(20);
  await pictures();
  expect(there).toHaveLength(byDay + 1);
  expect(there[byDay].people.length).toBeGreaterThan(0);
  expect(there[byDay].people).toBe(inRooms());
  // it can be lit as another hour, and nobody goes anywhere
  scene.hour(3, 20);
  await pictures();
  expect(there).toHaveLength(byDay + 1);
  await pictures();
  expect(there).toHaveLength(byDay + 1);
  // each by the name the city has for them, and only on the floor that is shown
  let some = 0;
  now.far = 1e4;
  /** as often as it is asked while one looks for a few seconds: one more of them is looked at each time */
  const people = () => Array.from({ length: 12 }, () => desk.people()).pop()!;
  for (let i = 0; i < uses.length; i++) {
    desk.open(home.id, i);
    await pictures();
    const who = people();
    some += who.length;
    expect(who.every((x) => x.name.endsWith(` of floor ${i}`) && x.words.startsWith("somebody "))).toBe(true);
    expect(new Set(who.map((x) => x.key)).size).toBe(who.length);
    for (const x of who) expect(x.over()).toHaveLength(2);
    const [one] = who;
    desk.leave();
    await pictures();
    if (one) expect(one.over()).toBeNull();
  }
  expect(some).toBeGreaterThan(0);
  now.far = 1; // something stands right before the eye
  desk.open(home.id, "all");
  await pictures();
  expect(people()).toEqual([]);
});
it("draws in a home who is in by the city's books, each on the floor the books say, also when they are told before it is open", async () => {
  await grown();
  const top = BUILDING[home.id]!.floors.length - 1;
  const one = (id: string, floor: number, more: Partial<Booked> = {}): Booked => ({ id, name: id, age: "grown", does: "talking over the day", floor, out: false, ...more });
  const books = [one("a", 0), one("b", top, { age: "child", does: "playing" }), one("c", 0, { out: true }), one("k", top, { age: "kin", does: "keeping the floor" })];
  scene.hour(12);
  desk.booked(home.id, books);
  desk.open(home.id, "all");
  await pictures();
  const last = () => there[there.length - 1];
  expect(last().booked).toBe(true);
  expect(last().people.map((p) => [p.folk.id, p.room]).sort()).toEqual([["a", 0], ["b", top], ["k", top]]);
  // an hour later: told again, and they are where they are now
  desk.booked(home.id, [one("a", top), one("c", 0)]);
  await pictures();
  expect(last().people.map((p) => [p.folk.id, p.room]).sort()).toEqual([["a", top], ["c", 0]]);
  // of another home: nothing changes in this one
  const told = there.length;
  desk.booked("home-elsewhere", [one("z", 0)]);
  await pictures();
  expect(there).toHaveLength(told);
});
it("keeps the middle of the picture in the part no panel covers, and frames the city anew for it", async () => {
  await grown();
  desk.whole();
  await pictures();
  expect(desk.middle()).toEqual([640, 400]);
  const far = () => Math.hypot(...[0, 1, 2].map((i) => desk.eye()[i] - desk.eye()[i + 3]));
  const before = far();
  desk.inset({ left: 0, right: 440, top: 0, bottom: 0 });
  await pictures();
  expect(desk.middle()).toEqual([420, 400]);
  // what is looked at is there
  const [x, y] = desk.where(desk.eye().slice(3) as [number, number, number])!;
  expect([Math.round(x), Math.round(y)]).toEqual([420, 400]);
  expect(far()).toBeGreaterThan(before * 1.05);
  desk.inset(none);
  await pictures();
  expect(far()).toBeCloseTo(before, 0);
  // but not when a hand has moved it since
  desk.zoom(0.8, 9);
  await pictures();
  const mine = far();
  desk.inset({ left: 0, right: 440, top: 0, bottom: 0 });
  await pictures();
  expect(far()).toBeCloseTo(mine, 0);
});
it("goes on a ride and ends it in the city", async () => {
  await grown();
  desk.whole();
  await pictures();
  const whole = desk.eye();
  expect(desk.ride("velamoth")).toBe(true);
  await pictures();
  expect(scene.seen().from).toBe("velamoth");
  expect(desk.at(640, 400, 4)).toBeNull();
  expect(desk.ride(null)).toBe(true);
  expect(scene.seen()).toMatchObject({ what: "city", from: null });
  // where it was there may be nothing but leaves
  await pictures();
  desk.eye().forEach((v, i) => expect(v).toBeCloseTo(whole[i], 0));
}, 30_000);
