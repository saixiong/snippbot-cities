// @vitest-environment jsdom
/**
 * The first seconds of Labyrinth's page (page/scene.ts), with a pretend city and card: what a press and a name mean before the rooms
 * are in and while their programs are compiled, and that leaving the page stops its growing without workers too. Audit r60: the
 * rough outlines answered meanwhile, and let a third of the hidden houses through.
 */
import * as THREE from "three";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { HOMES } from "../src/laby/homes";
import { mountLaby, type LabyScene } from "../src/laby/page/scene";

/** what the pretend card shows at every pixel, how the city was asked for, and what the page waits for */
const now = vi.hoisted(() => ({ shows: null as unknown, city: {} as { here?: () => Promise<void> }, lanes: () => {}, warm: [] as (() => void)[], warmed: 0 }));
const home = HOMES.find((h) => h.form !== "hollow" && h.form !== "parasol")!;
/** a wall of that house, right before its door; and ground that is nobody's, far below everything */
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
  // the first time (the city) at once, the second (what the lanes added) when the test says so
  warmUp: () => (now.warmed++ ? new Promise<void>((r) => now.warm.push(r)) : Promise.resolve()),
}));
vi.mock("../src/laby/page/probe", async (real) => ({
  ...(await real<typeof import("../src/laby/page/probe")>()),
  Probe: class {
    at = () => 40;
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
  return {
    FIRST_VIEW: { eye: [0, 260, 560], to: [0, 200, 0], fov: 50 },
    World: class {
      scene = new THREE.Scene();
      lanes = [];
      stats = {};
      weather = { calm() {}, set() {} };
      air = { hour() {} };
      lanesReady: Promise<void>;
      constructor(o: typeof now.city) {
        now.city = o;
        this.lanesReady = new Promise((r) => (now.lanes = () => (rooms(this.scene, null as never), r())));
      }
      bringLanes = () => this.lanesReady;
      drawn = () => [mesh];
      see() {}
      move() {}
    },
  };
});

let scene: LabyScene;
let canvas: HTMLCanvasElement;
const said: string[] = [];
const pictures = (ms = 60) => new Promise((r) => setTimeout(r, ms));
const pointer = (type: string, [x, y]: readonly number[]) =>
  canvas.dispatchEvent(Object.assign(new MouseEvent(type, { clientX: x, clientY: y, bubbles: true }), { pointerId: 1, pointerType: "mouse" }));
const press = (at: readonly number[]) => (pointer("pointerdown", at), pointer("pointerup", at));
beforeEach(async () => {
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    disconnect() {}
  });
  [now.warmed, now.warm, now.shows] = [0, [], GROUND];
  said.length = 0;
  canvas = document.body.appendChild(document.createElement("canvas"));
  Object.defineProperties(canvas, { clientWidth: { value: 1280 }, clientHeight: { value: 800 } });
  canvas.getBoundingClientRect = () => new DOMRect(0, 0, 1280, 800);
  scene = mountLaby(canvas, {
    calm: true,
    onPick: (id) => said.push(`opened ${id}`),
    onMark: () => said.push("ground"),
    onHover: (hit) => hit && said.push(`name ${hit.id}`),
  });
  await scene.ready;
  // its own view: the house in the middle
  scene.fly(home.id);
  await pictures();
}, 60_000);
afterEach(() => {
  scene.dispose();
  canvas.remove();
  vi.unstubAllGlobals();
});

// (first of all: the rooms lane, once made, stays known to the next page)
it("before the rooms are in a press and a name mean what is drawn, not the nearest door", async () => {
  const door = scene.where!(home.door.p);
  press(door);
  pointer("pointermove", door);
  expect(said).toEqual(["ground"]);
  await pictures(150);
  now.shows = WALL;
  await pictures(150);
  press(door);
  expect(said[said.length - 1]).toBe(`opened ${home.id}`);
});
it.each([
  ["ground", "ground"],
  ["wall", `opened ${home.id}`],
])("while the programs are compiled nothing is named, and a press waits until the card can say what it was on: %s", async (what, means) => {
  now.lanes();
  await vi.waitFor(() => expect(now.warm).toHaveLength(1));
  if (what === "wall") now.shows = WALL;
  for (const y of [380, 400, 420]) (pointer("pointermove", [640, y]), press([640, y]));
  await pictures();
  expect(said).toEqual([]);
  now.warm.pop()!();
  await pictures();
  // the last one, once
  expect(said.filter((x) => !x.startsWith("name"))).toEqual([means]);
});
it("whoever goes somewhere else meanwhile isn't called back by it", async () => {
  now.lanes();
  await vi.waitFor(() => expect(now.warm).toHaveLength(1));
  now.shows = WALL;
  press([640, 400]);
  scene.overview();
  now.warm.pop()!();
  await pictures();
  expect(said).toEqual([]);
});
it("a page without workers grows nothing while it is left either", async () => {
  expect(typeof Worker).toBe("undefined");
  const here = async () => (await Promise.race([now.city.here!().then(() => "here"), pictures(20).then(() => "away")])) as string;
  expect(await here()).toBe("here");
  for (let i = 0; i < 2; i++) {
    dispatchEvent(new Event("pagehide"));
    expect(await here()).toBe("away");
    dispatchEvent(new Event("pageshow"));
    expect(await here()).toBe("here");
  }
});
