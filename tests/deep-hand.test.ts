// @vitest-environment jsdom
/**
 * The hand on Lavahold's picture: the real city (src/deep/mount.ts) under the pointer and the keys that all cities share
 * (src/controls.ts), and a card that draws nothing.
 * Where the picture goes is worked out in src/deep/camera.ts and tested in deep-steer.test.ts.
 */
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { fakeDeep } from "../dev/deep-fake";
import type { DeepHandle } from "../src/deep/mount";
import { BUILDINGS } from "../src/deep/register";
import { ground } from "../src/deep/stone";
import { cityControls, NEAR_MIDDLE, PACE } from "../src/controls";

vi.mock("three", async (real) => {
  const T = await real<typeof import("three")>();
  /** Whatever is asked of it, it says nothing and does nothing. */
  const mute = (own: object): never =>
    new Proxy(own, { get: (o, k) => (k in o ? o[k as never] : k === "then" ? undefined : () => undefined) }) as never;
  class WebGLRenderer {
    constructor() {
      return mute({ shadowMap: {}, info: { render: {}, memory: {}, programs: [], reset() {} }, compileAsync: () => Promise.resolve(), capabilities: { getMaxAnisotropy: () => 1 } });
    }
  }
  class PMREMGenerator {
    fromScene() {
      return { texture: new T.Texture(), dispose() {} };
    }
    dispose() {}
  }
  return { ...T, WebGLRenderer, PMREMGenerator };
});
vi.mock("three/examples/jsm/postprocessing/EffectComposer.js", () => ({
  EffectComposer: class {
    readBuffer = {};
    passes = [];
    addPass() {}
    render() {}
    setSize() {}
    setPixelRatio() {}
    dispose() {}
  },
}));

const SIZE = { width: 1280, height: 540 };
let city: DeepHandle;
let canvas: HTMLCanvasElement;
let loose: () => void;
/** what was pressed last */
let chosen = "";
beforeAll(async () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} });
  const page: unknown = new Proxy({}, {
    get: (_, k) => k === "measureText" ? (s: string) => ({ width: s.length * 7 }) : k === "getImageData" || k === "createImageData" ? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray((w * h || 1) * 4) }) : /Gradient|Pattern/.test(String(k)) ? () => ({ addColorStop() {} }) : () => undefined,
    set: () => true,
  });
  HTMLCanvasElement.prototype.getContext = (() => page) as never;
  canvas = document.body.appendChild(document.createElement("canvas"));
  Object.defineProperties(canvas, { clientWidth: { value: SIZE.width }, clientHeight: { value: SIZE.height } });
  const overlay = document.body.appendChild(document.createElement("div"));
  const { mountDeep } = await import("../src/deep/mount");
  city = mountDeep(canvas, await fakeDeep().state(), { overlay, inset: { left: 0, top: 0, right: 400, bottom: 60 }, onPlayed() {} })!;
  loose = cityControls(canvas, {
    ...city.desk,
    riding: () => false,
    // (the page's desk asks it in this way too: src/city/desk.ts, tried in city-desk.test.ts)
    press: (x, y, slack) => {
      const hit = city.desk.at(...(slack === NEAR_MIDDLE ? city.desk.middle() : ([x, y] as const)), slack);
      chosen = hit?.kind === "building" ? hit.id : "";
    },
    hover: () => false,
    climb: () => false,
    back: () => false,
  });
}, 120_000);
afterAll(() => {
  loose?.();
  city?.destroy();
  vi.unstubAllGlobals();
});

/** The picture as it is once everything has come to rest. */
const seen = () => {
  city.step(0);
  const { eye, to, aim } = city.inspect();
  return { eye, aim, far: Math.hypot(...eye.map((v, i) => v - aim[i])), down: (-Math.asin(to[1]) * 180) / Math.PI, yaw: Math.atan2(-to[0], -to[2]) };
};
const pointer = (type: string, [x, y]: readonly number[], button = 0) =>
  canvas.dispatchEvent(Object.assign(new MouseEvent(`pointer${type}`, { clientX: x, clientY: y, button, bubbles: true, cancelable: true }), { pointerId: 1, pointerType: "mouse" }));
/** The hand goes from place to place with the button down. After each it is told what is seen. */
const drag = (places: readonly (readonly [number, number])[], each?: (n: number) => void, button = 0) => {
  const from = [400, 300];
  pointer("down", from, button);
  places.forEach(([x, y], n) => {
    pointer("move", [from[0] + x, from[1] + y], button);
    each?.(n);
  });
  const [x, y] = places[places.length - 1];
  pointer("up", [from[0] + x, from[1] + y], button);
};
const press = (key: string) => canvas.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
const apart = (a: readonly number[], b: readonly number[]) => Math.hypot(...a.map((v, i) => v - b[i]));

test("Enter presses the middle of what the panel leaves free, the same that a check of the page is told", () => {
  const middle = city.inspect().middle;
  expect(middle).toEqual([440, 240]);
  let other = 0;
  for (const b of BUILDINGS.filter((_, i) => i % 90 === 0)) {
    const open = (act: () => void) => {
      city.look([b.x, b.y + 4, b.z], 90, b.face + 0.4, 0.6);
      chosen = "";
      act();
      const id = chosen;
      city.focus("city");
      city.step(0);
      return id;
    };
    const click = (at: readonly number[]) => open(() => (pointer("down", at), pointer("up", at)));
    const id = open(() => press("Enter"));
    expect(id).toBe(click(middle));
    if (id && id !== click([SIZE.width / 2, SIZE.height / 2])) other++;
  }
  expect(other).toBeGreaterThan(2); // the middle of the whole picture is another one
});
/** Views from among the houses, where a roof has lifted the eye by so much and more. */
const lifted = (least: number) => {
  const all: { look: () => void; lift: number }[] = [];
  for (let i = 0; i < 90; i++) {
    const [a, r] = [i * 2.399, 36 + ((i * 37) % 64)];
    const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
    const at: [number, number, number] = [x, ground(x, z) + 1 + (i % 5), z];
    const [far, yaw, down] = [14 + ((i * 11) % 40), i * 1.7, 0.1 + (i % 7) * 0.1];
    const look = () => city.look(at, far, yaw, down);
    look();
    const lift = city.inspect().eye[1] - at[1] - Math.sin(down) * far;
    if (lift > least) all.push({ look, lift });
  }
  return all.filter((_, i) => i % Math.ceil(all.length / 10) === 0);
};
test("round a corner, to the side over a roof and then up without a stop, the picture goes up with the hand from there", () => {
  let over = 0;
  for (let i = 0; i < 160 && over < 6; i++) {
    const [a, r] = [i * 2.399, 36 + ((i * 37) % 64)];
    const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
    city.look([x, ground(x, z) + 1 + (i % 5), z], 14 + ((i * 11) % 40), i * 1.7, 0.1 + (i % 7) * 0.1);
    const { far, eye } = seen();
    const pixel = (2 * far * Math.tan((city.inspect().fov * Math.PI) / 360)) / SIZE.height;
    const hand = (...ways: (readonly [number, number, number])[]) => {
      city.desk.grip();
      const at = ways.map(([dx, dy, n]) => {
        for (let k = 0; k < n; k++) city.desk.move(dx, dy, PACE.hand);
        return seen().eye;
      });
      return at;
    };
    const [corner, end] = hand([10, 0, 12], [0, 5, 20]);
    if ((corner[1] - eye[1]) / pixel < 15) continue; // (nothing had lifted it)
    const went = apart(corner, end) / pixel;
    if (went < 95) {
      // a roof over it may stop it: then a new hand goes no further either
      hand([0, 10, 6]);
      if (apart(end, seen().eye) / pixel < 5) continue;
    }
    over++;
    expect(went, `${i}`).toBeGreaterThan(94);
    expect(went, `${i}`).toBeLessThan(101);
  }
  expect(over).toBeGreaterThan(3);
});
test("the hand moves the picture as it is drawn: also where a roof has lifted the eye it neither tilts nor comes nearer", () => {
  const views = lifted(2);
  expect(views.length).toBeGreaterThan(5);
  let went = 0;
  for (const { look } of views)
    for (const [x, y, button] of [[0, 1, 0], [0, -1, 0], [1, 0, 2], [-1, 0, 2], [1, -1, 1]]) {
      look();
      const was = seen();
      const places = Array.from({ length: 8 }, (_, i) => [x * (i + 1) * 14, y * (i + 1) * 14] as const);
      drag(places, () => {
        const now = seen();
        expect(Math.abs(now.down - was.down)).toBeLessThan(0.05);
        expect(Math.abs(now.far / was.far - 1)).toBeLessThan(0.001);
        went = Math.max(went, apart(now.aim, was.aim) / was.far);
      }, button);
      for (const key of ["ArrowUp", "ArrowLeft"]) {
        press(key);
        expect(Math.abs(seen().down - was.down)).toBeLessThan(0.05);
      }
    }
  expect(went).toBeGreaterThan(0.1);
});
test("a hand that turns the city and trembles leaves the lifting to the roofs: back where it began it is as before", () => {
  let [most, left] = [0, 0];
  for (const { look } of lifted(2)) {
    look();
    const was = seen();
    // round, let go there, taken hold of again and back
    for (const x of [12, -12]) drag(Array.from({ length: 24 }, (_, i) => [(i + 1) * x, i % 2 ? 0 : 1] as const), () => (most = Math.max(most, Math.abs(seen().down - was.down))));
    left = Math.max(left, Math.abs(seen().down - was.down), apart(seen().eye, was.eye));
  }
  expect(most).toBeGreaterThan(10); // the roofs did lift it on the way
  expect(left).toBeLessThan(0.01);
});
test("on a slant it turns and rises with the hand, a pixel at a time, and never leaps", () => {
  let [most, went] = [0, 0];
  for (const { look } of lifted(0.5))
    for (const y of [2, -2]) {
      look();
      let was = seen();
      const pixel = (2 * Math.tan(Math.PI / 12) * was.far) / SIZE.height;
      const from = was;
      drag(Array.from({ length: 120 }, (_, i) => [i + 1, y * (i + 1)] as const), (n) => {
        const now = seen();
        if (n > 4) most = Math.max(most, apart(now.aim, was.aim) / pixel);
        was = now;
      });
      went = Math.max(went, apart(was.aim, from.aim) / pixel);
    }
  expect(went).toBeGreaterThan(150);
  expect(most).toBeLessThan(6);
});
