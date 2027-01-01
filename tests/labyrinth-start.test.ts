/**
 * Labyrinth: the first picture (FINISH 5). Two things kept it waiting, both measured with dev/laby-start.mjs in the
 * browser: the lanes were built before it (with `lanesLater` they waited for the next turn of the page, which came while
 * the page compiled: the life lane's seconds), and the rooms lane taught every material of the city its cut only when
 * it was made, so each of the city's programs was compiled twice. Now the lanes come when the page asks (bringLanes),
 * and what they add to the skins is taught while the city is grown. Shown to fail with the rooms' `skins` taken away.
 */
import type * as THREE from "three";
import { describe, expect, test } from "vitest";

const T = { timeout: 600_000 };

describe("the city's first picture waits for neither the lanes nor a second compile", () => {
  test("no lane is built before the page asks; the rooms change no material of the city (planted: without skins they do)", T, async () => {
    const { World, LANES } = await import("../src/laby/city");
    const all = LANES.splice(0);
    const rooms = all.find((l) => l.name === "rooms")!;
    expect(rooms.skins).toBeDefined();
    /** materials of the city whose programs the lanes made stale when they came in */
    const stale = async (lane: (typeof all)[number]) => {
      LANES.splice(0, LANES.length, lane);
      const w = new World({ tiny: true, lanesLater: true });
      const before = new Map<THREE.Material, number>();
      w.scene.traverse((o) => {
        for (const m of [(o as THREE.Mesh).material].flat()) if (m) before.set(m as THREE.Material, (m as THREE.Material).version);
      });
      // a turn of the page goes by (the lanes came then before), and still no lane is built
      await new Promise((r) => setTimeout(r, 0));
      const early = w.lanes.length;
      await w.bringLanes();
      return { early, late: w.lanes.length, materials: before.size, stale: [...before].filter(([m, v]) => m.version !== v).length };
    };
    try {
      const got = await stale(rooms);
      expect(got.early).toBe(0);
      expect(got.late).toBe(1);
      expect(got.materials).toBeGreaterThan(10);
      expect(got.stale).toBe(0);
      // planted fault: the rooms lane without its skins makes the city's programs stale again
      const fault = await stale({ ...rooms, skins: undefined });
      expect(fault.stale).toBeGreaterThan(5);
    } finally {
      LANES.splice(0, LANES.length, ...all);
    }
  });
  test("the picture doesn't stand still for good where the browser keeps the card's answer to itself", async () => {
    const { warmUp } = await import("../src/laby/lens");
    let done: ((s: THREE.Object3D) => void) | null = null;
    const card = {
      shadowMap: {},
      getRenderTarget: () => null,
      setRenderTarget: () => {},
      compileAsync: (s: THREE.Object3D) => new Promise<THREE.Object3D>((r) => (done = () => r(s))),
      // (what Chrome did in one start of three: the answer comes only with a question it can't put off)
      getContext: () => ({ getError: () => (done?.(null as never), 0) }),
    } as unknown as THREE.WebGLRenderer;
    const { Scene, PerspectiveCamera } = await import("three");
    const over = await Promise.race([
      warmUp(card, new Scene(), new PerspectiveCamera()).then(() => "drawn on"),
      new Promise((r) => setTimeout(r, 2000, "still waiting")),
    ]);
    expect(over).toBe("drawn on");
  });
  test("what is grown after the first picture waits while the page is left (planted: without `here` it doesn't)", T, async () => {
    const { World, LANES } = await import("../src/laby/city");
    const all = LANES.splice(0);
    const lane = { name: "one", make: () => ({}) } as unknown as (typeof all)[number];
    LANES.push(lane, { ...lane, name: "two" });
    try {
      const fault = new World({ tiny: true, lanesLater: true });
      const t0 = performance.now();
      await fault.bringLanes();
      const took = performance.now() - t0;
      expect(fault.lanes.length).toBe(2);
      let shown: () => void = () => {};
      const away = new Promise<void>((r) => (shown = r));
      const w = new World({ tiny: true, lanesLater: true, here: () => away });
      const done = w.bringLanes();
      await new Promise((r) => setTimeout(r, took * 1.5 + 200));
      expect(w.lanes.length).toBe(0);
      expect(w.stats.fine).toBe(0);
      shown();
      await done;
      expect(w.lanes.length).toBe(2);
      expect(w.stats.fine).toBe(fault.stats.fine);
    } finally {
      LANES.splice(0, LANES.length, ...all);
    }
  });
});
