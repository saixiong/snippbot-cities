/** Lavahold's drawing in numbers: its rides and flights are smooth and go round the walls, and fewer are out at night. */
import * as THREE from "three";
import { expect, test } from "vitest";
import { dice } from "../src/deep/base";
import { clearSide, Rig, room } from "../src/deep/camera";
import { BUILDINGS, ends, viewOf } from "../src/deep/register";
import { LavaRide, lavaWay, STOPS } from "../src/deep/ride";
import { on, SPOTS } from "../src/deep/stone";
import { abroad } from "../src/deep/stroll";

test("an overview ray reaches the cavern before the far wall blocks it", () => {
  const pitch = 0.24;
  const distance = ends(
    [0, 73.5556, 227.02],
    [0, -Math.sin(pitch), -Math.cos(pitch)],
    900,
  );
  expect(distance).toBeGreaterThan(50);
  expect(distance).toBeLessThan(900);
  expect(ends([0, 75, 0], [1, 0, 0], 250)).toBeGreaterThan(100);
  expect(ends([0, 75, 0], [1, 0, 0], 250)).toBeLessThan(210);
});
test("the way of the lava passes every contraption, and nothing solid comes near", () => {
  const w = lavaWay();
  expect(w.stops.map((s) => s.id)).toEqual([...STOPS]);
  for (const p of w.eye) expect(room(...p).off).toBeGreaterThan(1.7);
});
test("the ride never jerks, not even when one skips", () => {
  const r = new LavaRide();
  const sight = () => {
    const { eye, look } = r.at();
    const d = look.map((v, k) => v - eye[k]);
    const far = Math.hypot(...d);
    return { eye, far, to: d.map((v) => v / far) };
  };
  let was = sight();
  let [turn, way, time] = [0, 0, 0];
  const go = () => {
    r.step(1 / 60);
    time += 1 / 60;
    const now = sight();
    const cos = now.to.reduce((n, v, k) => n + v * was.to[k], 0);
    turn = Math.max(turn, (Math.acos(Math.min(1, cos)) * 180) / Math.PI);
    way = Math.max(
      way,
      Math.hypot(...now.eye.map((v, k) => v - was.eye[k])) / now.far,
    );
    was = now;
  };
  while (!r.done && time < 200) go();
  expect(time).toBeLessThan(110);
  expect([turn < 2, way < 0.05]).toEqual([true, true]);
  for (let n = 0; n < 8; n++) {
    r.skip(-1);
    for (let i = 0; i < 150; i++) go();
  }
  expect(r.stop).toBe(0);
  expect([turn < 6, way < 0.15]).toEqual([true, true]);
});
test("two hundred flights between houses arrive, and go over and round, not through", () => {
  const all = [
    ...BUILDINGS.map((b) => {
      const { aim, side, down, far } = viewOf(b, 1, 0);
      return {
        at: new THREE.Vector3(...aim),
        far: far * 1.1,
        yaw: b.face + side,
        pitch: down,
      };
    }),
    ...SPOTS.flatMap((s) => {
      const [far, pitch, side = -0.3, up = 0] = s.view;
      const at = new THREE.Vector3(
        ...on(s, 0, s.tall * 0.4 + up, s.room * 0.25),
      );
      return Array(5).fill({ at, far, yaw: s.face + side, pitch });
    }),
  ].map((q) => ({ ...q, yaw: clearSide(q.at, q.far, q.yaw, q.pitch) }));
  const pick = (n: number) => all[Math.floor(dice(n) * all.length)];
  const rig = new Rig(pick(1));
  rig.step(0, true);
  let [through, deepest, way, turn, short, from] = [0, 0, 0, 0, 0, 0];
  const FLIGHTS = 200;
  for (let n = 2; n < FLIGHTS + 2; n++) {
    const to = pick(n * 1.7);
    const by = to.yaw - rig.goal.yaw;
    rig.pace = 3.7;
    rig.goal.at.copy(to.at);
    Object.assign(rig.goal, { far: to.far, pitch: to.pitch });
    rig.goal.yaw += Math.atan2(Math.sin(by), Math.cos(by));
    rig.hop();
    from = Math.max(from, rig.now.at.distanceTo(to.at));
    let least = 9;
    const eye = rig.eye.clone();
    const sight = () => rig.now.at.clone().sub(rig.eye).normalize();
    let was = sight();
    for (let t = 0; t < 300; t++) {
      rig.step(1 / 60, false);
      const r = room(rig.eye.x, rig.eye.y, rig.eye.z);
      // The mountain is cut open for whoever is outside.
      if (r.id !== "the mountain") least = Math.min(least, r.off);
      way = Math.max(way, eye.distanceTo(rig.eye) / rig.now.far);
      const now = sight();
      turn = Math.max(turn, (now.angleTo(was) * 180) / Math.PI);
      eye.copy(rig.eye);
      was = now;
    }
    short = Math.max(short, rig.now.at.distanceTo(to.at), Math.abs(rig.now.far - to.far));
    if (least < 0) through++;
    deepest = Math.min(deepest, least);
  }
  // Each is there after five seconds, the longest from far across the city.
  expect(from).toBeGreaterThan(100);
  expect(short).toBeLessThan(0.5);
  // What is measured is a little bigger than what is drawn: a graze of it is not seen.
  expect(through).toBeLessThanOrEqual(FLIGHTS / 100);
  expect(deepest).toBeGreaterThan(-0.7);
  expect(way).toBeLessThan(0.15);
  expect(turn).toBeLessThan(6);
}, 60000);
test("fewer are out at night", () => {
  // Who is out, where they go and that nobody jumps is in deep-people.test.ts.
  expect(abroad(3)).toBeLessThan(abroad(12) * 0.6);
});
