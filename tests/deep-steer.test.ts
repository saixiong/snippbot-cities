/**
 * A drag in Lavahold (src/deep/camera.ts `across`), on its own ground: the picture goes with the hand straight across, never
 * nearer and never tilted, stops where it must, and never leaps. Audits r52 (A1 to A3, A6) and r56.
 */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { across, clearSide, HELD, over, Rig, room, steepest } from "../src/deep/camera";
import { BUILDINGS, viewOf } from "../src/deep/register";
import { BED, from, ground, on, ROOF, SPOTS } from "../src/deep/stone";

const eye = (at: THREE.Vector3, { far, yaw, pitch }: { far: number; yaw: number; pitch: number }) =>
  new THREE.Vector3(at.x + Math.sin(yaw) * Math.cos(pitch) * far, at.y + Math.sin(pitch) * far, at.z + Math.cos(yaw) * Math.cos(pitch) * far);
/** Views all over the city: from above and from low, near and far, also right at the steepest the roof allows. */
const views = Array.from({ length: 240 }, (_, i) => {
  const [a, r] = [i * 2.399, 8 + ((i * 37) % 95)];
  const at = new THREE.Vector3(Math.sin(a) * r, 0, Math.cos(a) * r);
  at.y = ground(at.x, at.z) + 2 + (i % 5) * 4;
  const [far, yaw] = [[40, 70, 120, 200][i % 4], i * 1.7];
  const most = steepest(at, far, yaw);
  return { at, pose: { far, yaw, pitch: i % 3 ? Math.min(most, 0.1 + (i % 7) * 0.17) : most } };
}).filter(({ at, pose }) => {
  const e = eye(at, pose);
  return over(e.x, e.z) <= e.y;
});
const settled = (at: THREE.Vector3, pose: { far: number; yaw: number; pitch: number }) => {
  const rig = new Rig({ at, ...pose });
  rig.step(0, true);
  return rig;
};

/** The cave's roof over the city, and higher the further out: how high the eye may be so far from the middle. */
const ceiling = (r: number) => 104 + Math.max(0, r - 110) * 1.3;
/** Looks down over the roof by so much. */
const overRoof = (at: THREE.Vector3, pose: { far: number; yaw: number; pitch: number }) => {
  const e = eye(at, pose);
  return e.y - ceiling(Math.hypot(e.x, e.z));
};
/** One pixel of the hand, in a picture 800 high. */
const pixel = ({ far }: { far: number }) => (2 * Math.tan(Math.PI / 12) * far) / 800;
/** Where the picture goes when the hand goes to the right. */
const sideways = ({ yaw }: { yaw: number }) => new THREE.Vector3(-Math.cos(yaw), 0, Math.sin(yaw));
/** And where it goes when the hand goes up. */
const upwards = ({ yaw, pitch }: { yaw: number; pitch: number }) =>
  new THREE.Vector3(-Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), -Math.cos(yaw) * Math.sin(pitch));
/**
 * Follows the hand over so many pixels, asked at every third or so: how fast the picture went at most (in pixels for one), by
 * how much it leapt, how far it went back again along `way`, and whether it stood still at the end. What is still a step however
 * near the two places of the hand come to each other is a leap; the rest is only fast.
 */
const follow = (to: (k: number) => THREE.Vector3, long: number, px: number, way: THREE.Vector3 | null = null) => {
  const D = 3.1;
  const found = { rate: 0, leaps: [] as number[], back: 0, still: false };
  let was = to(0);
  for (let k = D; k <= long; k += D) {
    const now = to(k);
    const step = now.distanceTo(was) / px;
    found.rate = Math.max(found.rate, step / D);
    found.still = step < 1e-6;
    if (way) found.back = Math.max(found.back, was.clone().sub(now).dot(way) / px);
    if (step > 1.5 * D) {
      let [a, b, A, B] = [k - D, k, was, now];
      for (let i = 0; i < 12; i++) {
        const m = (a + b) / 2, M = to(m);
        if (M.distanceTo(A) > M.distanceTo(B)) [b, B] = [m, M];
        else [a, A] = [m, M];
      }
      if (A.distanceTo(B) > 0.1 * px) found.leaps.push(Math.round(A.distanceTo(B) / px));
    }
    was = now;
  }
  return found;
};
/** The same numbers every time. */
const luck = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

describe("how steeply one looks down in Lavahold", () => {
  it("never goes up through the roof, also where what fits falls apart in two, and leaves a view that fits as it is", () => {
    const any = luck(5);
    let [tried, held, apart] = [0, 0, 0];
    for (let i = 0; i < 40000; i++) {
      const [a, r] = [any() * 6.3, Math.sqrt(any()) * 165];
      const at = new THREE.Vector3(Math.sin(a) * r, any() * 90 - 10, Math.cos(a) * r);
      const pose = { far: 12 * 50 ** any(), yaw: any() * 6.3, pitch: 0.1 + any() * 1.25 };
      if (overRoof(at, { ...pose, pitch: 0.1 }) > 0) continue; // (nothing fits there)
      tried++;
      const { pitch } = settled(at, pose).goal;
      expect(overRoof(at, { ...pose, pitch })).toBeLessThan(0.01);
      if (overRoof(at, pose) <= 0) expect(pitch).toBe(pose.pitch);
      else held++;
      if (overRoof(at, pose) > 0 && overRoof(at, { ...pose, pitch: 1.35 }) <= 0) apart++;
    }
    expect(tried).toBeGreaterThan(30000);
    expect(held).toBeGreaterThan(3000);
    expect(apart).toBeGreaterThan(20); // beyond the wall the roof goes up again: 1.35 fits there, and less doesn't
  });
  it("changes no view of a house or a place for the worse: at most a hair steeper, and nothing nearer to the eye", () => {
    /** as it was before drags asked for more than steps of 0.03 */
    const stepped = (at: THREE.Vector3, far: number, yaw: number) => {
      for (let pitch = 1.35; pitch > 0.1; pitch -= 0.03) if (overRoof(at, { far, yaw, pitch }) <= 0) return pitch;
      return 0.1;
    };
    let [all, steeper] = [0, 0];
    const look = (at: THREE.Vector3, far: number, side: number, pitch: number) => {
      const yaw = clearSide(at, far, side, pitch);
      const [was, now] = [Math.min(pitch, stepped(at, far, yaw)), settled(at, { far, yaw, pitch }).goal.pitch];
      all++;
      expect(now).toBeGreaterThan(was - 1e-6);
      expect(now).toBeLessThan(was + 0.0301);
      if (now < was + 1e-6) return;
      steeper++;
      const [a, b] = [was, now].map((p) => room(...eye(at, { far, yaw, pitch: p }).toArray()));
      // (the mountain is cut open for whoever is outside)
      if (b.id !== "the mountain") expect(b.off).toBeGreaterThan(Math.min(a.off, 1.2) - 0.01);
    };
    for (const wide of [1, 2.1]) {
      for (const b of BUILDINGS.filter((_, i) => i % 5 === 0))
        for (const off of [1, 1.8]) {
          const { aim, side, down, far } = viewOf(b, off, off > 1 ? 0.55 : 0);
          look(new THREE.Vector3(...aim), far * wide * 1.1, b.face + side, down);
        }
      for (const s of SPOTS) {
        const [far, pitch, side = -0.3, up = 0] = s.view;
        look(new THREE.Vector3(...on(s, 0, s.tall * 0.4 + up, s.room * 0.25)), far * wide, s.face + side, pitch);
      }
    }
    expect(all).toBeGreaterThan(500);
    expect(steeper).toBeGreaterThan(20);
  });
  it("gives way to the roof without a step, down to the lowest", () => {
    let [was, most, low] = [1.35, 0, 1.35];
    for (let y = 60; y < 98.5; y += 0.005) {
      const p = steepest(new THREE.Vector3(0, y, 0), 60, 0.4);
      most = Math.max(most, was - p);
      [was, low] = [p, Math.min(low, p)];
      if (y === 60) most = 0;
    }
    expect(low).toBeLessThan(0.1001);
    expect(most).toBeLessThan(0.003);
  });
});

/** Every third of them: enough for what follows the hand all the way. */
const some = views.filter((_, i) => i % 3 === 0);

describe("a drag in Lavahold", () => {
  it("moves eye and middle together, square to the look: never nearer, never tilted, also as the camera then draws it", () => {
    expect(views.length).toBeGreaterThan(120);
    let went = 0;
    for (const { at, pose } of views)
      for (const [dx, dy] of [[0, 12], [0, -12], [15, 0], [-15, 0], [9, -9]]) {
        const to = across(at, pose, dx, dy);
        const by = to.clone().sub(at);
        const way = at.clone().sub(eye(at, pose)).normalize();
        expect(Math.abs(by.dot(way))).toBeLessThan(1e-9 + by.length() * 1e-9);
        went += by.length();
        const [a, z] = [settled(at, pose), settled(to, pose)];
        // what is drawn: the same way of looking, and from as far off
        expect(Math.abs(z.now.pitch - a.now.pitch)).toBeLessThan(2e-5);
        expect(Math.abs(z.eye.distanceTo(z.now.at) - a.eye.distanceTo(a.now.at))).toBeLessThan(0.02);
      }
    expect(went).toBeGreaterThan(3000);
  });
  it("does so also from where a roof has lifted the eye: taken hold of it looks the same, and then neither tilts nor comes nearer", () => {
    let [lifted, most, went, tilt, near] = [0, 0, 0, 0, 0];
    for (let i = 0; i < 400; i++) {
      const [a, r] = [i * 2.399, 36 + ((i * 37) % 64)];
      const at = new THREE.Vector3(Math.sin(a) * r, 0, Math.cos(a) * r);
      at.y = ground(at.x, at.z) + 1 + (i % 5);
      const rig = settled(at, { far: 14 + ((i * 11) % 60), yaw: i * 1.7, pitch: 0.1 + (i % 9) * 0.1 });
      const lift = rig.eye.y - eye(at, rig.goal).y;
      if (lift < 0.5) continue;
      lifted++;
      most = Math.max(most, lift);
      const was = rig.eye.clone();
      expect(rig.own()).toBe(true);
      rig.step(1 / 60, false);
      expect(rig.eye.distanceTo(was)).toBeLessThan(0.01);
      expect(rig.own()).toBe(false); // it is its own now
      for (const [dx, dy] of [[0, 0.2], [0, -0.2], [0.2, 0], [-0.2, 0], [0.15, -0.15]]) {
        const { far, yaw, pitch } = rig.goal;
        const to = across(at, rig.goal, dx * far, dy * far);
        went += to.distanceTo(at) / far;
        const z = settled(to, { far, yaw, pitch });
        const look = z.eye.clone().sub(z.now.at), before = was.clone().sub(at);
        tilt = Math.max(tilt, Math.abs(Math.asin(look.y / look.length()) - Math.asin(before.y / before.length())) * 57.3);
        near = Math.max(near, Math.abs(look.length() / before.length() - 1));
      }
    }
    expect(lifted).toBeGreaterThan(80);
    expect(most).toBeGreaterThan(10);
    expect(went / lifted).toBeGreaterThan(0.6);
    expect(tilt).toBeLessThan(0.05);
    expect(near).toBeLessThan(0.001);
  });
  it("nor on the way there: a roof that comes up doesn't lift the view before the hand has brought it", () => {
    let [tilt, near, went] = [0, 0, 0];
    for (let i = 0; i < 300; i += 4) {
      const [a, r] = [i * 2.399, 36 + ((i * 37) % 64)];
      const at = new THREE.Vector3(Math.sin(a) * r, 0, Math.cos(a) * r);
      at.y = ground(at.x, at.z) + 1 + (i % 5);
      for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const rig = settled(at, { far: 14 + ((i * 11) % 60), yaw: i * 1.7, pitch: 0.1 + (i % 9) * 0.1 });
        rig.own();
        rig.pace = HELD;
        const see = () => {
          const d = rig.eye.clone().sub(rig.now.at);
          return [Math.asin(d.y / d.length()) * 57.3, d.length()];
        };
        const [was, px] = [see(), pixel(rig.goal)];
        // 12 pixels for each of 60 pictures a second, and then it holds still
        for (let k = 1; k <= 40; k++) {
          const by = Math.min(k, 30) * 12 * px;
          rig.goal.at.copy(across(at, rig.goal, x * by, y * by));
          rig.step(1 / 60, false);
          const [down, far] = see();
          tilt = Math.max(tilt, Math.abs(down - was[0]));
          near = Math.max(near, Math.abs(far / was[1] - 1));
        }
        went += rig.now.at.distanceTo(at) / rig.goal.far;
      }
    }
    expect(went / 300).toBeGreaterThan(0.1);
    expect(tilt).toBeLessThan(1);
    expect(near).toBeLessThan(0.015);
  });
  it("goes with the hand pixel by pixel, to the side, up and down: where it stops it stays, and it never leaps", () => {
    let stops = 0;
    for (const { at, pose } of some)
      for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const px = pixel(pose);
        const { rate, leaps, back, still } = follow((k) => across(at, pose, x * k * px, y * k * px), 400, px, x ? sideways(pose).multiplyScalar(x) : null);
        expect(leaps).toEqual([]);
        // to the side it goes up over a house, or lower with the roof
        expect(rate).toBeLessThan(x ? 1.05 * Math.hypot(1, Math.max(3, 1.5 / Math.cos(pose.pitch))) : 1.001);
        expect(back).toBeLessThan(0.01);
        if (still) stops++;
      }
    expect(stops).toBeGreaterThan(50); // there are limits, and they were met
  });
  it("stays with the hand on a turn: what it has moved up or down is still moved a pixel further round", () => {
    let gave = 0;
    for (const { at, pose } of some)
      for (const [y, way] of [[150, 1], [-150, 1], [-300, -1]]) {
        const px = pixel(pose);
        const { rate, leaps } = follow((k) => across(at, { ...pose, yaw: pose.yaw + way * k * 0.0055 }, 0, y * px, way * k * 0.0055), 240, px);
        expect(leaps).toEqual([]);
        expect(rate).toBeLessThan(5);
        if (rate > 2) gave++;
      }
    expect(gave).toBeGreaterThan(8); // something was in the way, and it gave way to it
  });
  it("never leaps on a slant either; only a hand that comes by a wall or the fall at another height gets past it or not", () => {
    let [all, held, most] = [0, 0, 0];
    for (const { at, pose } of some) {
      const px = pixel(pose);
      for (const y of [20, -20]) for (const x of [1, -1]) expect(follow((k) => across(at, pose, x * k * px, y), Math.min(400, 40 / px), px).leaps).toEqual([]);
      for (const x of [150, -300]) for (const y of [1, -1]) {
        const { leaps } = follow((k) => across(at, pose, x * px, y * k * px), 300, px);
        all++;
        if (leaps.length) held++;
        most = Math.max(most, ...leaps);
      }
    }
    expect(held / all).toBeLessThan(0.02);
  });
  it("is stopped by nothing it has cleared: up and then to the side is the same as to the side from up there", () => {
    let went = 0;
    for (const { at, pose } of views)
      for (const dx of [30, -30]) {
        const high = across(at, pose, 0, 20);
        const [one, two] = [across(at, pose, dx, high.distanceTo(at)), across(high, pose, dx, 0)];
        expect(one.distanceTo(two)).toBeLessThan(0.05);
        went += one.distanceTo(high);
      }
    expect(went).toBeGreaterThan(5000);
  });
  it("stops at the edge of the city and before the fall at the height where it is: only the roof presses it down", () => {
    const edge = across(new THREE.Vector3(0, 30, 160), { far: 40, yaw: Math.PI, pitch: 1 }, 60, 0);
    expect(Math.abs(edge.y - 30)).toBeLessThan(0.01);
    expect(Math.abs(edge.x - Math.sqrt(165 ** 2 - 160 ** 2))).toBeLessThan(0.01);
    let [held, lower] = [0, 0];
    for (let i = 0; i < 200; i++) {
      // the eye goes right at the fall, or by it
      const pose = { far: 30 + (i % 5) * 25, yaw: i * 0.7, pitch: 0.1 + (i % 6) * 0.15 };
      const r = sideways(pose), start = 24 + (i % 7) * 3, by = (i % 9) * 2 - 8;
      const e = new THREE.Vector3(-r.x * start + Math.sin(pose.yaw) * by, 92, -r.z * start + Math.cos(pose.yaw) * by);
      const at = e.clone().sub(eye(new THREE.Vector3(), pose));
      const to = across(at, pose, 60, 0), z = eye(to, pose);
      expect(Math.hypot(z.x, z.z)).toBeGreaterThan(7.99);
      if (Math.hypot(z.x, z.z) < 8.01) held++;
      if (to.y < at.y - 0.01) lower++;
    }
    expect(held).toBeGreaterThan(100);
    expect(lower).toBe(0);
  });
  it("slips under the roof also when it looks down as steeply as it can", () => {
    for (const pitch of [1, 1.2, 1.3, 1.35]) {
      // the eye at the roof, 150 from the middle, and the hand draws it straight inwards
      const pose = { far: 100, yaw: Math.PI / 2, pitch };
      const at = new THREE.Vector3(0, ceiling(150), 150).sub(eye(new THREE.Vector3(), pose));
      const to = across(at, pose, -38, 0);
      expect(at.z - to.z).toBeCloseTo(38, 3);
      expect(overRoof(to, pose)).toBeLessThan(0.01);
      expect(at.y - to.y).toBeGreaterThan(5);
    }
  });
  it("keeps the middle by the city and over its ground, and the eye under the roof and over the houses", () => {
    for (const { at, pose } of views)
      for (const [dx, dy] of [[0, 400], [0, -400], [400, 0], [-400, 200]]) {
        const to = across(at, pose, dx, dy);
        const e = eye(to, pose);
        expect(Math.hypot(to.x, to.z)).toBeLessThan(165.1);
        expect(to.y).toBeGreaterThan(BED - 0.1);
        expect(to.y).toBeLessThan(ROOF + 0.1);
        const { out } = from(to.x, to.z);
        // (to the side the ground may rise past the middle of the picture; moved down it doesn't go into it)
        if (!dx && out >= 0 && out <= 1) expect(to.y).toBeGreaterThan(ground(to.x, to.z) - 0.1);
        expect(e.y).toBeGreaterThan(over(e.x, e.z) - 0.1);
        expect(Math.hypot(e.x, e.z)).toBeGreaterThan(Math.min(8, Math.hypot(eye(at, pose).x, eye(at, pose).z)) - 0.01); // the fall
        expect(overRoof(to, pose)).toBeLessThan(0.01);
      }
  });
  it("to the side it goes the whole way unless the edge, the fall or a steep wall is there: the roof never stops it", () => {
    const why = { whole: 0, edge: 0, fall: 0, wall: 0, else: 0 };
    let short = 0;
    for (const { at, pose } of views)
      for (const dx of [30, -30, 120, -120]) {
        const to = across(at, pose, dx, 0);
        const way = sideways(pose).multiplyScalar(Math.sign(dx));
        if (Math.abs(to.clone().sub(at).dot(way) - Math.abs(dx)) < 0.01) {
          why.whole++;
          continue;
        }
        if (Math.abs(dx) === 30) short++;
        // a little further: there, and as far up as it may go over a house
        const near = to.clone().addScaledVector(way, 0.25);
        const high = near.clone().addScaledVector(upwards(pose), 0.75);
        const [e, z] = [eye(near, pose), eye(high, pose)];
        if (Math.hypot(near.x, near.z) > 165) why.edge++;
        else if (Math.hypot(e.x, e.z) < 8) why.fall++;
        else if (over(e.x, e.z) > e.y && over(z.x, z.z) > z.y) why.wall++;
        else why.else++;
      }
    expect(why.else).toBe(0);
    expect(why.edge).toBeGreaterThan(50);
    expect(why.fall).toBeGreaterThan(5);
    expect(short / (views.length * 2)).toBeLessThan(0.02);
  });
  it("in the opening view it goes the whole way there and back, over the shaft and the ground that rises beside it", () => {
    const at = new THREE.Vector3(0, 18, 0);
    for (const far of [300, 440, 620])
      for (const k of [120, -120]) {
        const pose = { far, yaw: 0, pitch: 0.24 };
        const dx = k * pixel(pose);
        const to = across(at, pose, dx, 0);
        expect(to.distanceTo(at.clone().addScaledVector(sideways(pose), dx))).toBeLessThan(1e-6);
        expect(across(to, pose, -dx, 0).distanceTo(at)).toBeLessThan(1e-6);
      }
  });
  it("let go there and drawn back again it is where it was, or as much lower as the roof had pressed it", () => {
    let [same, lower] = [0, 0];
    for (const { at, pose } of views)
      for (const dx of [30, -30]) {
        const to = across(at, pose, dx, 0);
        const way = sideways(pose);
        if (Math.abs(to.clone().sub(at).dot(way) - dx) > 0.01) continue;
        const home = across(to, pose, -dx, 0);
        expect(Math.abs(home.clone().sub(at).dot(way))).toBeLessThan(0.01);
        // the hand has let go: that it was higher once is forgotten
        expect(Math.abs(home.y - to.y)).toBeLessThan(0.01);
        if (home.distanceTo(at) < 0.01) same++;
        else lower++;
      }
    expect(same).toBeGreaterThan(300);
    expect(lower).toBeGreaterThan(10);
  });
  it("right at the steepest the roof allows it still moves", () => {
    let moved = 0;
    const steep = views.filter(({ at, pose }) => pose.pitch >= steepest(at, pose.far, pose.yaw) - 1e-9);
    for (const { at, pose } of steep) if (across(at, pose, 0, -6).distanceTo(at) > 1 || across(at, pose, 0, 6).distanceTo(at) > 1) moved++;
    expect(steep.length).toBeGreaterThan(30);
    expect(moved / steep.length).toBeGreaterThan(0.95);
  });
});
