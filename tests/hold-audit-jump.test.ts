// @vitest-environment jsdom
/**
 * Audit (lane audit, r26 A4): indoors nobody jumps when the hour changes. The real city (`World`) is built, buildings
 * with people are opened through the rooms' own calls, and the hour is moved over the half hour and the full hour a
 * picture at a time (a thirtieth of a second each). What is drawn is followed: every body the rooms' crowds show.
 * In two pictures in a row, each body must be within a step of one in the picture before (they walk), and a body may
 * only come or go within reach of a stair or a door. That is what the user asked for (in High Skerry people walk to the
 * stair or the door and go out of sight there), and it holds for any way of doing it.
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
let BUILDINGS: typeof import("../src/hold/register").BUILDINGS;
let prepare: typeof import("../src/hold/rooms/open").prepare;
beforeAll(async () => {
  ({ BUILDINGS } = await import("../src/hold/register"));
  ({ prepare } = await import("../src/hold/rooms/open"));
  const { World } = await import("../src/hold/world");
  world = new World(true);
}, 600_000);

/** A body's move in one picture that is no walk (a walker covers well under a tenth of a unit in a thirtieth). */
const STEP = 0.35;
/** Every body the rooms show now within the open building, where it stands (not the city's walkers, beasts or the Pit's crowd). */
const bodies = (id: string) => {
  const o = BUILDINGS.find((x) => x.id === id)!;
  const [c, sn] = [Math.cos(o.face), Math.sin(o.face)];
  const within = (v: THREE.Vector3) => {
    const [dx, dz] = [v.x - o.x, v.z - o.z];
    return Math.abs(c * dx - sn * dz) < o.w / 2 + 1 && Math.abs(sn * dx + c * dz) < o.d / 2 + 1 && v.y > o.y - 1 && v.y < o.y + o.high * 1.5 + 2;
  };
  const out: THREE.Vector3[] = [];
  const m = new THREE.Matrix4();
  const mine = new Set<THREE.Object3D>([world.life.crowd.mesh, world.life.beasts.batch.mesh]);
  world.scene.traverse((o) => {
    const b = o as THREE.BatchedMesh;
    if (!b.isBatchedMesh || mine.has(b) || !b.visible) return;
    for (let i = 0; i < b.maxInstanceCount; i++) {
      let shown = false;
      try {
        shown = b.getVisibleAt(i);
      } catch {
        continue;
      }
      if (!shown) continue;
      b.getMatrixAt(i, m);
      const v = new THREE.Vector3().setFromMatrixPosition(m);
      if (within(v)) out.push(v);
    }
  });
  return out;
};
/** Where one may come into sight or go out of it: within reach of a stair (from either floor it joins) or a door. */
const waysOf = (id: string) => {
  const p = prepare(world.drawn, id, world.stuffs);
  const b = p.b;
  const it = p.inside;
  const g = new THREE.Object3D();
  g.position.set(b.x, b.y, b.z);
  g.rotation.y = b.face;
  g.updateMatrixWorld(true);
  const pts = [...it.stairs.flat(), ...it.doorsIn()].map(([x, z]) => new THREE.Vector3(x * it.k, 0, z * it.k).applyMatrix4(g.matrixWorld));
  const reach = (it.sr + 1.6) * it.k;
  return (v: THREE.Vector3) => pts.some((q) => Math.hypot(q.x - v.x, q.z - v.z) < reach);
};
let clock = 1000;
/** Follows the bodies a picture at a time while the hour goes from `h0` to `h1`, and then a while longer at `h1`. */
const follow = (id: string, atWay: (v: THREE.Vector3) => boolean, h0: number, h1: number, out: string[]) => {
  const frames = 90;
  let before: THREE.Vector3[] | null = null;
  let [jumps, pops] = [0, 0];
  let first = "";
  for (let i = 0; i <= frames + 240; i++) {
    const h = i <= frames ? h0 + ((h1 - h0) * i) / frames : h1 + (i - frames) * 0.00001;
    clock += 1 / 30;
    world.rooms.move(clock, h, 1 / 30);
    const now = bodies(id);
    if (before) {
      const near = (v: THREE.Vector3, list: THREE.Vector3[]) => list.some((q) => q.distanceTo(v) < STEP);
      for (const v of now)
        if (!near(v, before)) {
          if (atWay(v)) continue;
          (jumps++, (first ||= `at ${h.toFixed(3)} a body comes into sight at ${v.x.toFixed(1)},${v.y.toFixed(1)},${v.z.toFixed(1)}, not by a stair or door`));
        }
      for (const v of before)
        if (!near(v, now) && !atWay(v)) (pops++, (first ||= `at ${h.toFixed(3)} a body goes out of sight at ${v.x.toFixed(1)},${v.y.toFixed(1)},${v.z.toFixed(1)}, not by a stair or door`));
    }
    before = now;
  }
  if (jumps || pops) out.push(`${id} ${h0}->${h1}: ${jumps} appear, ${pops} vanish in the open (${first})`);
};

describe("audit r26 A4: indoors nobody jumps when the hour changes", () => {
  it("over the half hour and the full hour, in buildings full of people", () => {
    // Inns, shops and halls with people at that hour, all floors open: a few of each kind.
    const tried: string[] = [];
    const out: string[] = [];
    // Spread over the city: every 37th building, houses and places alike.
    for (const b of BUILDINGS.filter((_, i) => i % 37 === 5)) {
      if (tried.length >= 6) break;
      if (b.kind === "landmark") continue;
      // (Read before it opens: open, its own triangles are folded away.)
      const atWay = waysOf(b.id);
      world.rooms.show(b.id, "all");
      for (let i = 0; i < 40; i++) world.rooms.move((clock += 1 / 30), 10.3, 1 / 30);
      if (world.rooms.people().length < 4) {
        world.rooms.exterior();
        for (let i = 0; i < 40; i++) world.rooms.move((clock += 1 / 30), 10.3, 1 / 30);
        continue;
      }
      tried.push(b.id);
      follow(b.id, atWay, 10.46, 10.54, out);
      follow(b.id, atWay, 10.96, 11.04, out);
      world.rooms.exterior();
      for (let i = 0; i < 60; i++) world.rooms.move((clock += 1 / 30), 11, 1 / 30);
    }
    expect(tried.length).toBe(6);
    expect(out).toEqual([]);
  }, 600_000);

  it("the check sees a body put somewhere else in one picture (planted)", () => {
    const out: string[] = [];
    const id = BUILDINGS.find((b) => b.kind === "house")!.id;
    const atWay = waysOf(id);
    world.rooms.show(id, "all");
    for (let i = 0; i < 40; i++) world.rooms.move((clock += 1 / 30), 12.2, 1 / 30);
    // A planted jump: every body of the rooms moved two units in one picture, halfway through.
    const move = world.rooms.move.bind(world.rooms);
    let n = 0;
    world.rooms.move = (t, h, dt) => {
      move(t, h, dt);
      if (++n !== 50) return;
      const mine = new Set<THREE.Object3D>([world.life.crowd.mesh, world.life.beasts.batch.mesh]);
      const m = new THREE.Matrix4();
      world.scene.traverse((o) => {
        const b = o as THREE.BatchedMesh;
        if (!b.isBatchedMesh || mine.has(b)) return;
        for (let i = 0; i < b.maxInstanceCount; i++) {
          try {
            if (!b.getVisibleAt(i)) continue;
          } catch {
            continue;
          }
          b.getMatrixAt(i, m);
          m.elements[12] += 2;
          b.setMatrixAt(i, m);
        }
      });
    };
    follow(id, atWay, 12.2, 12.21, out);
    world.rooms.move = move;
    world.rooms.exterior();
    for (let i = 0; i < 60; i++) world.rooms.move((clock += 1 / 30), 12.3, 1 / 30);
    expect(out.length).toBe(1);
  }, 120_000);
});
