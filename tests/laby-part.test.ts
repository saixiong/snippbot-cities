// @vitest-environment jsdom
/**
 * How the forest parts before a building one has gone to (page/views.ts partFor, page/scene.ts, skin.ts parted): as wide as
 * the building, the building itself whole, also when it was opened by a press and is then seen from outside; and nothing
 * parts any more once one has gone back. Round 60: a tube one unit wide for every building hid 32 of 826 from their own view,
 * and one that was opened by a press and left again had no parting at all.
 */
import * as THREE from "three";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { HOMES } from "../src/laby/homes";
import { mountLaby, type LabyScene } from "../src/laby/page/scene";
import { partFor, partOff, todayView } from "../src/laby/page/views";
import { shapeOf } from "../src/laby/shape";
import { U } from "../src/laby/skin";

const moves = vi.hoisted(() => ({ step: (_dt: number, _eye: unknown) => {} }));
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
  warmUp: () => Promise.resolve(),
}));
vi.mock("../src/laby/page/probe", async (real) => ({
  ...(await real<typeof import("../src/laby/page/probe")>()),
  Probe: class {
    at = () => 40;
    points = () => Array.from({ length: 81 }, () => null);
    dispose() {}
  },
}));
vi.mock("../src/laby/city", async () => {
  const { rooms } = await import("../src/laby/rooms");
  return {
    FIRST_VIEW: { eye: [0, 260, 560], to: [0, 200, 0], fov: 50 },
    World: class {
      scene = new THREE.Scene();
      lanes = [];
      stats = {};
      weather = { calm() {}, set() {} };
      air = { hour() {} };
      lanesReady: Promise<void>;
      constructor() {
        const r = rooms(this.scene, null as never);
        // quicker than the clock, so that a building is open or shut within a few pictures
        moves.step = (_dt, eye) => r.move?.(0.3, 11, eye as THREE.Vector3);
        this.lanesReady = Promise.resolve();
      }
      bringLanes = () => this.lanesReady;
      drawn = () => [];
      see() {}
      move(dt: number, eye: THREE.Vector3) {
        moves.step(dt, eye);
      }
    },
  };
});

const nest = HOMES.find((h) => h.form === "nest")!;
const other = HOMES.filter((h) => h.form === "tent")[3];
let scene: LabyScene;
let canvas: HTMLCanvasElement;
const pictures = (ms = 250) => new Promise((r) => setTimeout(r, ms));
/** whose building stands whole, how wide the forest parts, and whether it does */
const now = () => ({ who: U.looked.value.x, wide: U.focus.value.w, part: U.part.value });
beforeAll(async () => {
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    disconnect() {}
  });
  canvas = document.body.appendChild(document.createElement("canvas"));
  Object.defineProperties(canvas, { clientWidth: { value: 1280 }, clientHeight: { value: 800 } });
  canvas.getBoundingClientRect = () => new DOMRect(0, 0, 1280, 800);
  scene = mountLaby(canvas, { calm: true });
  await scene.ready;
  await pictures();
}, 60_000);
afterAll(() => {
  scene.dispose();
  canvas.remove();
  vi.unstubAllGlobals();
});

it("the forest parts as wide as the building one goes to, and leaves the building whole", async () => {
  expect(now()).toEqual({ who: -1, wide: 1, part: 0 });
  scene.fly(nest.id);
  await pictures();
  expect(now().who).toBe(nest.n + 1);
  expect(now().wide).toBeCloseTo(nest.r, 5);
  expect(now().part).toBe(1);
});
it("one that was opened by a press is seen from outside in the same way", async () => {
  scene.overview();
  await pictures();
  expect(now()).toEqual({ who: -1, wide: 1, part: 0 });
  scene.inside(other.id);
  await pictures();
  expect(U.looked.value.x).toBe(-1); // the open rooms part it themselves
  scene.exterior();
  await pictures(400);
  expect(now().who).toBe(other.n + 1);
  expect(now().part).toBe(1);
  // and from the open one to another from the list
  scene.inside(other.id);
  await pictures();
  scene.fly(nest.id);
  await pictures();
  expect(now().who).toBe(nest.n + 1);
  expect(now().part).toBe(1);
});
it("back in the city nothing is parted", async () => {
  scene.back();
  await pictures();
  expect(now()).toEqual({ who: -1, wide: 1, part: 0 });
});
it("the parting narrows as the view is moved off the building, and is gone once its own width away", () => {
  const p = partFor({ p: [0, 0, 0], r: 4, h: 5, form: "nest", who: 7 });
  expect(partOff(p, 0)).toEqual({ wide: 4, who: 7, from: p.from, bare: false });
  expect(partOff(p, 2)).toEqual({ wide: 2, who: 7, from: p.from + 2, bare: false });
  expect(partOff(p, 4)).toBeNull();
  // a place without a shape of its own (the Thirst): as before anything else
  expect(partOff(partFor(null), 0)).toBeNull();
});
it("a home in the city's own bark or cap isn't cut open, nor the trunk over it: its walls are nearer than where the parting begins", async () => {
  for (const h of HOMES) {
    const p = partFor(shapeOf(h.id));
    expect(p.bare).toBe(h.form === "hollow" || h.form === "parasol");
    if (p.bare) expect(p.from).toBeGreaterThan(h.r);
    else expect(p.from).toBeLessThan(Math.max(1, h.r));
  }
  // and the skin is told
  const hollow = HOMES.find((h) => h.form === "hollow")!;
  for (const [h, bare] of [[hollow, 1], [nest, 0]] as const) {
    scene.fly(h.id);
    await pictures();
    expect(U.looked.value.z).toBe(bare);
  }
  scene.back();
});
it("today's view looks at the hat of a mushroom one lives in, not into the air over it", () => {
  const hats = HOMES.filter((x) => x.form === "parasol");
  let over = 0;
  for (const h of hats) {
    const [low, high] = [Math.min(...h.floors.map((f) => f.y)), h.p[1] + h.r * 0.5];
    const at = todayView(h.door.p, shapeOf(h.id)).a[1];
    expect(at).toBeGreaterThan(low);
    expect(at).toBeLessThan(high);
    // planted: the rule as it was, with the height of the whole stalk counted from up in the hat
    if (h.p[1] + h.h * 0.45 > high) over++;
  }
  expect(over / hats.length).toBeGreaterThan(0.5);
});
