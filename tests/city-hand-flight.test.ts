// @vitest-environment jsdom
/**
 * The hand on High Skerry's, Lavahold's and Northhold's picture, for somebody who didn't ask for less motion (src/sky/mount.ts,
 * src/deep/mount.ts, src/hold/page/desk.ts): the real cities with a card that draws nothing, picture by picture, by a clock of our own. The city stays
 * with the hand however slow the computer is, and a hand that comes in the middle of a flight ends it where one sees it.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import skerry from "./fixtures/skerry-state.json";
import { fakeDeep } from "../dev/deep-fake";
import { PACE } from "../src/controls";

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
vi.mock("three/examples/jsm/postprocessing/Pass.js", async (real) => ({
  ...(await real<object>()),
  FullScreenQuad: class {
    constructor(public material: object) {}
    render() {}
    dispose() {}
  },
}));

type P3 = [number, number, number];
interface City {
  look(at: P3, far: number, yaw: number, pitch: number): void;
  focus(what: "city"): void;
  inspect(): { eye: number[]; aim: number[]; to: number[] };
  desk: { grip(): void; turn(yaw: number, pitch: number, pace: number): void; move(dx: number, dy: number, pace: number): void; zoom(by: number, pace: number): void };
  destroy(): void;
}
const SIZE = { width: 1280, height: 640 };
let now = 1000;
const waits = new Map<number, (now: number) => void>();
let n = 0;
/** The next picture, so many thousandths of a second after the last one. */
const draw = (ms = 16.7, times = 1) => {
  for (let i = 0; i < times; i++) {
    now += ms;
    const all = [...waits.values()];
    waits.clear();
    for (const f of all) f(now);
  }
};
beforeAll(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("IntersectionObserver", class { constructor(private f: (x: object[]) => void) {} observe() { this.f([{ isIntersecting: true }]); } disconnect() {} });
  vi.stubGlobal("requestAnimationFrame", (f: (now: number) => void) => (waits.set(++n, f), n));
  vi.stubGlobal("cancelAnimationFrame", (i: number) => void waits.delete(i));
  vi.spyOn(performance, "now").mockImplementation(() => now);
  const page: unknown = new Proxy({}, {
    get: (_, k) => k === "measureText" ? (s: string) => ({ width: s.length * 7 }) : k === "getImageData" || k === "createImageData" ? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray((w * h || 1) * 4) }) : /Gradient|Pattern/.test(String(k)) ? () => ({ addColorStop() {} }) : () => undefined,
    set: () => true,
  });
  HTMLCanvasElement.prototype.getContext = (() => page) as never;
});
afterAll(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const mounts: Record<string, () => Promise<City>> = {
  "High Skerry": async () => {
    const { mountSky } = await import("../src/sky/mount");
    return mountSky(...(await stage()), skerry.state as never, options()) as never;
  },
  Lavahold: async () => {
    const { mountDeep } = await import("../src/deep/mount");
    return mountDeep(...(await stage()), (await fakeDeep().state()) as never, options()) as never;
  },
  Northhold: async () => {
    const { mountDesk } = await import("../src/hold/page/desk");
    const desk = await mountDesk(...(await stage()), options());
    const inspect = () => {
      const [e, aim] = [desk.eye!().slice(0, 3), desk.eye!().slice(3, 6)];
      const far = apart(e, aim);
      return { eye: e, aim, to: aim.map((x, k) => (x - e[k]) / far) };
    };
    // (no view of its own to ask for: from the whole city so many steps nearer)
    const look = () => (desk.whole(), draw(16.7, 400), desk.zoom(0.2, PACE.wheel), draw(16.7, 200));
    return { desk: { ...desk, grip() {} }, look, focus: () => desk.whole(), inspect, destroy: () => desk.destroy() };
  },
};
const stage = async (): Promise<[HTMLCanvasElement]> => {
  const canvas = document.body.appendChild(document.createElement("canvas"));
  Object.defineProperties(canvas, { clientWidth: { value: SIZE.width }, clientHeight: { value: SIZE.height } });
  return [canvas];
};
const options = () =>
  ({ desk: true, overlay: document.body.appendChild(document.createElement("div")), inset: { left: 0, top: 0, right: 400, bottom: 60 }, onSelect() {}, onPlayed() {}, onView() {}, onPicture() {}, onSee() {}, onFloors() {}, onAlone() {} }) as never;
const apart = (a: readonly number[], b: readonly number[]) => Math.hypot(...a.map((v, i) => v - b[i]));

describe.each(Object.keys(mounts))("%s under a hand, with motion", (name) => {
  let city: City;
  beforeAll(async () => {
    city = await mounts[name]();
    await new Promise((r) => setTimeout(r, 50));
    draw(16.7, 30);
  }, 120_000);
  afterAll(() => city?.destroy());
  const near = () => (city.look([20, 45, 30], 70, 0.7, 0.5), draw(16.7, 60));
  const seen = () => {
    const { eye, aim, to } = city.inspect(); // (`aim` is where the view is going to, and with a hand on it what one sees)
    return { eye: [...eye], aim: [...aim], to: [...to], far: apart(eye, aim) };
  };
  /** the hand: a turn of the wrist sideways, or up and down, or two fingers */
  const by = {
    turned: () => city.desk.turn(0.01, 0, PACE.hand),
    moved: () => city.desk.move(0, 8, PACE.hand),
    pinched: () => city.desk.zoom(1.0001, PACE.hand),
  };

  it("goes on a flight by itself when nobody holds it", () => {
    near();
    const a = seen();
    city.focus("city");
    draw(16.7, 20);
    const mid = seen();
    draw(16.7, 400);
    const whole = seen();
    expect(whole.far).toBeGreaterThan(a.far * 3);
    expect(mid.far).toBeGreaterThan(a.far * 1.05);
    expect(mid.far).toBeLessThan(whole.far * 0.9);
  });
  for (const act of Object.keys(by) as (keyof typeof by)[])
    it(`${act} by a hand in the middle of a flight, the flight ends where one sees it: no nearer or further, no leap, and there it stays`, () => {
      city.focus("city");
      draw(16.7, 400);
      const whole = seen();
      near();
      city.focus("city");
      draw(16.7, 19);
      const before = seen();
      draw();
      const last = seen();
      city.desk.grip();
      by[act]();
      draw();
      const a = seen();
      let [change, leap, look, at] = [0, apart(a.eye, last.eye), apart(a.to, last.to), a];
      for (let i = 0; i < 40; i++) {
        by[act]();
        draw();
        const now = seen();
        change = Math.max(change, Math.abs(now.far / a.far - 1));
        leap = Math.max(leap, apart(now.eye, at.eye));
        look = Math.max(look, apart(now.to, at.to));
        at = now;
      }
      draw(16.7, 300);
      const end = seen();
      expect(change, JSON.stringify({ change, leap, look, a, end, whole })).toBeLessThan(0.02);
      expect(Math.abs(end.far / a.far - 1)).toBeLessThan(0.02);
      expect(apart(end.eye, whole.eye)).toBeGreaterThan(whole.far * 0.1);
      // no picture went further than one of the flight did, or than the hand leads
      expect(leap).toBeLessThan(apart(last.eye, before.eye) + a.far * 0.03);
      expect(look).toBeLessThan(apart(last.to, before.to) + 0.02);
      if (act === "pinched") expect(apart(end.eye, a.eye)).toBeLessThan(a.far * 0.02);
      else expect(apart(end.eye, a.eye)).toBeGreaterThan(a.far * 0.1);
    });
  it("is with the hand within 0.3 seconds, turned and moved, at sixty pictures a second and at seven", () => {
    for (const ms of [16.7, 33, 66, 140])
      for (const act of ["turned", "moved"] as const) {
        near();
        city.desk.grip();
        const a = seen();
        const all: number[] = [];
        for (let i = 0; i < 12; i++) by[act]();
        for (let t = 0; t < 3000; t += ms) draw(ms), all.push(t + ms, apart(seen().eye, a.eye));
        const end = all[all.length - 1];
        expect(end, JSON.stringify({ name, ms, act, a })).toBeGreaterThan(1);
        // and never beyond the hand, and back again
        expect(Math.max(...all.filter((_, k) => k % 2 === 1)) / end, JSON.stringify({ name, ms, act })).toBeLessThan(1.005);
        const i = all.findIndex((x, k) => k % 2 === 1 && x > 0.9 * end);
        expect(all[i - 1], JSON.stringify({ name, ms, act })).toBeLessThanOrEqual(ms < 40 ? 200 : 300);
      }
  });
  // (Lavahold: tests/deep-hand.test.ts; Northhold: tests/northhold-steer.test.ts)
  if (name === "High Skerry")
    it.each([17, 107, 120, 166])("round a corner, over the ground that lifts it and then up without a stop, goes up with the hand from there: view %i", (i) => {
      const [a, r] = [i * 2.399, 30 + ((i * 37) % 90)];
      city.look([Math.sin(a) * r, 4 + (i % 5) * 3, Math.cos(a) * r], 20 + ((i * 11) % 50), i * 1.7, 0.06 + (i % 7) * 0.07);
      draw(16.7, 60);
      const from = seen();
      const on = (dx: number, dy: number, times: number) => {
        for (let k = 0; k < times; k++) city.desk.move(dx, dy, PACE.hand), draw();
        draw(16.7, 60);
        return seen();
      };
      city.desk.grip();
      const corner = on(10, 0, 12);
      const end = on(0, 5, 20);
      // a hundred pixels, as far away as the city is (its lens takes in 30 degrees)
      const all = (100 * 2 * corner.far * Math.tan((15 * Math.PI) / 180)) / SIZE.height;
      expect(corner.eye[1] - from.eye[1]).toBeGreaterThan(all * 0.25);
      expect(apart(corner.eye, end.eye) / all).toBeGreaterThan(0.9);
      expect(apart(corner.eye, end.eye) / all).toBeLessThan(1.01);
      expect(Math.abs(end.far / corner.far - 1)).toBeLessThan(0.001);
    });
  it("lets a key change where the flight ends, and the flight goes on", () => {
    city.focus("city");
    draw(16.7, 400);
    city.desk.zoom(0.8, PACE.wheel);
    draw(16.7, 400);
    const rest = seen();
    near();
    city.focus("city");
    draw(16.7, 20);
    city.desk.zoom(0.8, PACE.wheel);
    draw(16.7, 500);
    expect(apart(seen().eye, rest.eye)).toBeLessThan(rest.far * 0.1);
  });
});
