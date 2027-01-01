/**
 * Audit R28, driven as the page drives the world. A4/A5: the page sends whole hours only, so people at posts walk by
 * seconds after the hour changes: through World.hour(h) and World.move, for every post at the start and the end of its
 * hours, and with +1 h twice in 3 s, nobody jumps and nobody comes or goes away from their door. A6: the snow's fall and
 * drift are added up frame by frame, so it doesn't race while the wind eases however long the page is open.
 * The world is built for real, in Node, with a canvas that draws nothing.
 */
import { beforeAll, describe, expect, it } from "vitest";
import * as THREE from "three";
import type { World as W } from "../src/hold/world";
import type { Post } from "../src/hold/posts";
import { flakeShift, snowSpeed } from "../src/hold/sky";

const nothing: any = new Proxy(function () {}, {
  get: (_t, k) => (k === "measureText" ? () => ({ width: 1 }) : k === "getImageData" ? () => ({ data: new Uint8ClampedArray(4) }) : nothing),
  apply: () => nothing,
  set: () => true,
});
(globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => nothing, style: {} }) };

type Still = { post: Post; door: number[]; p: number[] | null };
let world: W;
let still: Still[];
const far = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
beforeAll(async () => {
  const { World } = await import("../src/hold/world");
  world = new World(false);
  // The posts' people as the world keeps them (the same field before and after the fix).
  still = (world.life as unknown as { still: Still[] }).still;
}, 300000);

/** Moves the world `seconds` in frames of `step`, and writes down every jump, and every coming or going away from a door. */
const watch = (seconds: number, wrong: string[], step = 0.2) => {
  for (let s = 0; s < seconds; s += step) {
    const was = still.map((o) => (o.p ? [...o.p] : null));
    world.move(step);
    still.forEach((o, i) => {
      const a = was[i];
      const b = o.p;
      const id = `${o.post.id} at ${world.at}h`;
      // Those on a turning machine are carried by it; they are watched for coming and going only.
      if (a && b && !o.post.on && far(a, b) > 0.35) wrong.push(`${id} jumps ${far(a, b).toFixed(1)}`);
      if (a && !b && far(a, o.door) > 0.6) wrong.push(`${id} vanishes ${far(a, o.door).toFixed(1)} from the door`);
      if (!a && b && far(b, o.door) > 0.6) wrong.push(`${id} appears ${far(b, o.door).toFixed(1)} from the door`);
    });
  }
};

describe("people at posts when the page sends whole hours", () => {
  it("every post, through a whole day an hour at a time: no jump, in and out only at the door, at the post after the walk", { timeout: 600000 }, () => {
    expect(still.length).toBeGreaterThan(150);
    const longest = Math.max(...still.map((o) => far(o.door, o.post.p)));
    const walk = longest / 1.2 + 3;
    world.hour(5);
    world.move(0.1);
    const wrong: string[] = [];
    const away: string[] = [];
    for (let h = 6; h <= 30; h++) {
      world.hour(h % 24);
      watch(walk, wrong);
      // After the walk everybody whose hours these are stands at the post, and the others are in.
      for (const o of still) {
        const on = o.post.hours[1] - o.post.hours[0] >= 24 || (h % 24 >= o.post.hours[0] && h % 24 < o.post.hours[1]) || (h % 24 + 24 >= o.post.hours[0] && h % 24 + 24 < o.post.hours[1]);
        if (on !== !!o.p) away.push(`${o.post.id} ${on ? "not out" : "still out"} at ${h % 24}h`);
        else if (o.p && !o.post.on && Math.hypot(o.p[0] - o.post.p[0], o.p[2] - o.post.p[2]) > 0.6) away.push(`${o.post.id} not at the post at ${h % 24}h`);
      }
    }
    expect(wrong.slice(0, 8)).toEqual([]);
    expect(away.slice(0, 8)).toEqual([]);
  });
  it("+1 h twice in 3 s: those who turn back halfway turn where they are", { timeout: 300000 }, () => {
    const wrong: string[] = [];
    for (const start of [6, 11, 16, 20]) {
      world.hour(start);
      world.move(0.1);
      watch(40, wrong);
      world.hour(start + 1);
      watch(1.5, wrong);
      world.hour((start + 2) % 24);
      watch(1.5, wrong);
      world.hour(start + 1);
      watch(40, wrong);
    }
    expect(wrong.slice(0, 8)).toEqual([]);
  });
  it("a picked hour further off is there at once, and so is the first picture", () => {
    world.hour(3);
    world.move(0.1);
    world.hour(12);
    world.move(0.1);
    const mid = still.find((o) => o.post.hours[0] <= 9 && o.post.hours[1] >= 15 && !o.post.on)!;
    expect(mid.p && Math.hypot(mid.p[0] - mid.post.p[0], mid.p[2] - mid.post.p[2])).toBeLessThan(0.6);
  });
});

describe("the snow doesn't race while the wind eases", () => {
  it("the shader moves flakes by the sums, not by the clock times the wind", () => {
    const m = world.snowing.points.material as THREE.ShaderMaterial;
    expect(m.vertexShader).toContain("uFall");
    expect(m.vertexShader).not.toMatch(/uTime\*[^;]*uWind/);
    expect(m.uniforms.uFall).toBe(world.snowing.fall);
  });
  const frame = 1 / 60;
  /** the farthest one flake moves in one frame while the wind goes from 0.5 to 2.6, after `t` seconds at 0.5 */
  const easing = (shift: (t: number, wind: number, sums: { fall: number; drift: number }) => { down: number; across: number }, t0: number) => {
    const sums = { fall: 0, drift: 0 };
    let t = 0;
    let wind = 0.5;
    const add = () => {
      const v = snowSpeed(wind);
      sums.fall += frame * v.fall;
      sums.drift += frame * v.drift;
      t += frame;
    };
    while (t < t0) add();
    let most = 0;
    while (wind < 2.6) {
      const a = shift(t, wind, sums);
      wind = Math.min(2.6, wind + 0.4 * frame);
      add();
      const b = shift(t, wind, sums);
      most = Math.max(most, Math.hypot(b.down - a.down, b.across - a.across));
    }
    return most;
  };
  const strong = Math.hypot(flakeShift(snowSpeed(2.6), 1).down, flakeShift(snowSpeed(2.6), 1).across) * frame;
  it("at 600 s a frame in the easing moves a flake no further than twice a frame at the stronger wind", () => {
    expect(easing((_t, _w, sums) => flakeShift(sums, 1), 600)).toBeLessThanOrEqual(2 * strong);
    // and the world adds up just that, a frame at a time
    const was = world.snowing.fall.value;
    world.move(frame);
    expect(world.snowing.fall.value - was).toBeCloseTo(frame * snowSpeed(world.snowing.wind.value).fall, 6);
  });
  it("planted: the old way, the whole time multiplied by the wind, races", () => {
    const old = (t: number, wind: number) => ({ down: t * 0.02 * (1 + wind * 0.4), across: t * 0.006 * wind });
    expect(easing(old, 600)).toBeGreaterThan(10 * strong);
  });
});
