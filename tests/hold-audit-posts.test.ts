// @vitest-environment jsdom
/**
 * people at posts as the page drives the city. The page hands `World.hour` whole
 * hours (`state.hour % 24`) and calls `World.move` every picture. The real `World` is built and driven that way over the
 * start and end hours of the posts, also with +1 h pressed twice within three seconds; every body at a post is followed
 * a thirtieth of a second at a time, as drawn: it may move at most a step in one picture, and it may only come into
 * sight or go out of it at its door.
 */
import * as THREE from "three";
import { beforeAll, describe, expect, it } from "vitest";
import type { World } from "../src/hold/world";

const fake = (): unknown =>
  new Proxy(function () {}, {
    get: (_t, k) =>
      k === "getImageData" || k === "createImageData"
        ? (w = 1, h = 1) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)), width: w, height: h })
        : k === "measureText"
          ? () => ({ width: 1 })
          : fake(),
    apply: () => fake(),
    set: () => true,
  });
(HTMLCanvasElement.prototype as unknown as { getContext: () => unknown }).getContext = () => fake();
THREE.CubeCamera.prototype.update = () => {};

let world: World;
beforeAll(async () => {
  const { World } = await import("../src/hold/world");
  world = new World(true);
}, 600_000);

/** What one may cover in one picture: a brisk walk and more. */
const STEP = 0.35;
/** Near enough to the door to step out of it or into it. */
const AT_DOOR = 2.5;
type Still = { post: { id: string; hours: readonly [number, number] }; id: number; door: readonly number[] };
/** The bodies at posts: which body of the street's crowd each is, and its door. */
const stills = () => (world.life as unknown as { still: Still[] }).still;
const drawn = (id: number) => {
  const mesh = world.life.crowd.mesh;
  if (!mesh.getVisibleAt(id)) return null;
  const m = new THREE.Matrix4();
  mesh.getMatrixAt(id, m);
  return new THREE.Vector3().setFromMatrixPosition(m);
};
/**
 * Drives the city as the page does through `steps` (an hour, then seconds of pictures) and gives every fault seen. The
 * first step is a jump of many hours from wherever the city was: that may go at once, and is not judged.
 */
const drive = (steps: [number, number][], what: string) => {
  const out = new Map<string, string>();
  const all = stills();
  const [h0, s0] = steps[0];
  world.hour(h0);
  for (let i = 0; i < s0 * 30; i++) world.move(1 / 30);
  let before = all.map((s) => drawn(s.id));
  for (const [hour, secs] of steps.slice(1)) {
    world.hour(hour);
    for (let i = 0; i < secs * 30; i++) {
      world.move(1 / 30);
      const now = all.map((s) => drawn(s.id));
      all.forEach((s, k) => {
        if (out.has(s.post.id)) return;
        const [a, b] = [before[k], now[k]];
        const door = new THREE.Vector3(...(s.door as [number, number, number]));
        const t = `${what}, hour ${hour}, ${(i / 30).toFixed(1)} s in`;
        if (a && b && a.distanceTo(b) > STEP) out.set(s.post.id, `${s.post.id} (${s.post.hours.join("-")}): ${a.distanceTo(b).toFixed(1)} in one picture, ${t}`);
        else if (!a && b && b.distanceTo(door) > AT_DOOR) out.set(s.post.id, `${s.post.id}: comes into sight ${b.distanceTo(door).toFixed(1)} from its door, ${t}`);
        else if (a && !b && a.distanceTo(door) > AT_DOOR) out.set(s.post.id, `${s.post.id}: goes out of sight ${a.distanceTo(door).toFixed(1)} from its door, ${t}`);
      });
      before = now;
    }
  }
  return [...out.values()];
};

describe("audit R28 A4/A5: people at posts when the page changes the hour", () => {
  it("over the posts' start and end hours, a whole hour at a time as the page sends them", () => {
    const hours = new Map<number, number>();
    for (const s of stills()) for (const h of s.post.hours) if (s.post.hours[1] - s.post.hours[0] < 24) hours.set(h % 24, (hours.get(h % 24) ?? 0) + 1);
    // The six hours most posts start or end at.
    const busy = [...hours].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([h]) => h);
    expect(busy.length).toBeGreaterThan(0);
    const out: string[] = [];
    for (const h of busy) out.push(...drive([[(h + 23) % 24, 2], [h, 25], [(h + 1) % 24, 25]], `${h}:00`));
    expect(out.slice(0, 12)).toEqual([]);
  }, 900_000);

  it("+1 h pressed twice within three seconds", () => {
    const out = drive([[5, 2], [6, 1.5], [7, 25]], "+1 h twice");
    expect(out.slice(0, 12)).toEqual([]);
  }, 600_000);
});
