/**
 * What the hands do in Labyrinth (page/steer.ts, page/solid.ts; docs/SPEC_CITY_CONTROLS.md), on the city's real
 * ground: the world goes with the hand, a drag never goes nearer, the wheel does, and the eye is never in the ground, a
 * trunk or the wall.
 */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { Sight } from "../dev/laby-views-sight";
import { PACE, QUARTER, TURN } from "../src/controls";
import { HOMES } from "../src/laby/homes";
import { keepOut } from "../src/laby/page/eye";
import { bed, ELDERS, elderMid, WATER } from "../src/laby/plan";
import { evenOut, wickPath, type P } from "../src/laby/page/rides";
import { behindTrunk, blockedPick, solidAlong } from "../src/laby/page/solid";
import { Steer } from "../src/laby/page/steer";
import { viewFor } from "../src/laby/page/views";
import { shapeOf } from "../src/laby/shape";
import { FIRST_VIEW, World } from "../src/laby/world";

const V = (p: readonly number[]) => new THREE.Vector3(p[0], p[1], p[2]);
const TALL = 800;
const make = (e: readonly number[] = FIRST_VIEW.eye, a: readonly number[] = FIRST_VIEW.to) => {
  const s = new Steer({ keep: keepOut, solid: solidAlong }, { fov: FIRST_VIEW.fov, tall: () => TALL });
  s.calm = true;
  s.put(V(e), V(a));
  return s;
};
const after = (s: Steer, act: () => void) => {
  const [e, a] = [s.eye.clone(), s.at.clone()];
  act();
  s.tick(0.02);
  const way = a.clone().sub(e).normalize();
  const right = way.clone().cross(new THREE.Vector3(0, 1, 0)).normalize();
  const went = s.eye.clone().sub(e);
  return { nearer: went.dot(way), right: went.dot(right), up: went.dot(right.clone().cross(way)), far: s.eye.distanceTo(s.at), was: e.distanceTo(a), way: s.at.clone().sub(s.eye).normalize().dot(way) };
};
/** out of everything by the stride the eye keeps (1.5), but for a hair between two trunks: 0.11 at most from all 764 homes */
const inOpen = (s: Steer) => V(keepOut(s.eye.toArray())).distanceTo(s.eye) < 0.2;
/** eyes at some homes round the city, near and far */
const homes = HOMES.filter((_, i) => i % 37 === 0);
const viewOf = (h: (typeof HOMES)[number]) => viewFor(h.id, h.door.p, shapeOf(h.id));

describe("the hands in Labyrinth", () => {
  it("moves by as much as the hand, straight across the picture, never nearer", () => {
    let [free, all] = [0, 0];
    for (const v of [{ e: FIRST_VIEW.eye, a: FIRST_VIEW.to }, ...homes.map(viewOf)]) {
      for (const [dx, dy] of [[0, 6], [0, -6], [6, 0], [-6, 0], [30, 40]]) {
        const s = make(v.e, v.a);
        s.tick(0.02); // out in the open, if the view was not
        const unit = (2 * Math.tan(THREE.MathUtils.degToRad(FIRST_VIEW.fov / 2)) * s.eye.distanceTo(s.at)) / TALL;
        const way = s.at.clone().sub(s.eye).normalize();
        const right = way.clone().cross(new THREE.Vector3(0, 1, 0)).normalize();
        const goal = s.eye.clone().addScaledVector(right, -dx * unit).addScaledVector(right.clone().cross(way), dy * unit);
        const x = after(s, () => s.move(dx, dy, PACE.hand));
        expect(Math.abs(x.nearer)).toBeLessThan(1e-5);
        expect(x.way).toBeCloseTo(1, 9);
        all++;
        // in the open by just as much as the hand; against a trunk or the ground it glides along it
        if (s.eye.distanceTo(goal) < 1e-3) free++;
        else if (!dx || !dy) expect(V(keepOut(goal.toArray())).distanceTo(goal), `${dx},${dy}`).toBeGreaterThan(1e-6);
      }
    }
    expect(free / all).toBeGreaterThan(0.7);
  });
  // A hand on its way to the side trembles a pixel up and down: r47 found the eye up to 55 degrees too high after that.
  it.each([0, 1, 2])("turned all the way round, with trunks in the way, it is back where it was, as far off (a hand that trembles %i px)", (px) => {
    let pushed = 0;
    let [off, all] = [0, 0];
    for (const h of homes) {
      const v = viewOf(h);
      const s = make(v.e, v.a);
      s.turn(0, 0, PACE.hand);
      s.tick(0.02);
      const e = s.eye.clone();
      const r = e.distanceTo(s.at);
      // round once, and a little further and back: beside a trunk it comes down over the next few pixels, not at once
      const turns = [...Array<number>(64).fill(1), ...Array<number>(8).fill(1), ...Array<number>(8).fill(-1)];
      for (const [i, way] of turns.entries()) {
        s.turn((way * Math.PI) / 32, 0, PACE.hand);
        if (px) s.move(0, i % 2 ? px : -px, PACE.hand);
        s.tick(0.02);
        expect(inOpen(s), `${h.id} step ${i}`).toBe(true);
        // as far off as before; where two trunks stand over each other, or no place is open on that side, nudged aside:
        // seldom, and by a small share of the distance
        const nudged = Math.abs(s.eye.distanceTo(s.at) - r);
        expect(nudged, `${h.id} step ${i}`).toBeLessThan(r * 0.15);
        all++;
        if (nudged > 0.06) off++;
        const ideal = e.clone().sub(s.at).applyAxisAngle(new THREE.Vector3(0, 1, 0), (i + 1) * Math.PI / 32).add(s.at);
        if (i < 64 && ideal.distanceTo(s.eye) > 0.5) pushed++;
      }
      expect(s.eye.distanceTo(e), h.id).toBeLessThan(px ? 1 : 0.06);
    }
    expect(off / all).toBeLessThan(0.03);
    // or it proves nothing: on some of these ways round a trunk or the wall was in the way
    expect(pushed).toBeGreaterThan(20);
  });
  it("preserves radius on animated turns and repeated tilts at ground level", () => {
    for (const h of homes) {
      const v = viewOf(h);
      const s = make(v.e, v.a);
      s.tick(0.02);
      s.calm = false;
      const r = s.eye.distanceTo(s.at);
      for (let i = 0; i < 80; i++) {
        s.turn(i < 40 ? 0.12 : 0, i < 40 ? 0 : -0.06, PACE.hand);
        s.tick(0.016);
        expect(inOpen(s), h.id).toBe(true);
        // however fast the hand: at most 0.08 nearer and 0.1 % further off (r57: it was 2.4 and 19 %)
        expect(r - s.eye.distanceTo(s.at), h.id).toBeLessThan(0.3);
        expect(s.eye.distanceTo(s.at) - r, h.id).toBeLessThan(r * 0.01);
      }
    }
  });
  // The hand goes as the browser check's does, 11.9 pixels to the side and one up or down every fifteenth of a second; or a key or a
  // button turns a quarter radian three times a second. At slow pictures one of them showed two or three times as much
  // (r57: 6.6 degrees at 30 a second, 9.5 at 20), and a key's turn 10.1 at any rate. To the side it was thrown back against the
  // turn (r60: 5.7 degrees at 60 a second, up to 10.3 at 20), and came after the hand again by up to 6.6 (and 25).
  it.each([
    ["a hand", 60],
    ["a hand", 30],
    ["a hand", 20],
    ["a key", 60],
    ["a key", 30],
    ["a key", 20],
  ])("the picture doesn't jump where a trunk begins: %s, %i pictures a second", (what, rate) => {
    let [one, four, shut, rose, late, back, on, n] = [0, 0, 0, 0, 0, 0, 0, 0];
    const hand = what === "a hand";
    const [steps, often] = hand ? [112, 15] : [26, 3];
    for (const h of HOMES.filter((_, i) => i % 19 === 0))
      for (const k of [1, 2.5]) {
        const v = viewOf(h);
        const s = make(v.e, v.a);
        s.put(V(v.e).sub(V(v.a)).multiplyScalar(k).add(V(v.a)), V(v.a));
        s.tick(0.02);
        s.calm = false;
        const tilt = () => THREE.MathUtils.radToDeg(Math.asin((s.eye.y - s.at.y) / s.eye.distanceTo(s.at)));
        const all = [tilt()];
        const side = (e: THREE.Vector3, a: THREE.Vector3) => Math.atan2(e.x - a.x, e.z - a.z);
        const round = (a: number) => THREE.MathUtils.radToDeg(Math.atan2(Math.sin(a), Math.cos(a)));
        const go = (seconds: number, each: (t: number) => void) => {
          for (let i = 0; i < seconds * rate; i++) {
            each(i / rate);
            // where the hand sent it from here, and how far to that side it went in this picture
            const { want } = s as unknown as { want: { e: THREE.Vector3; a: THREE.Vector3 } };
            const was = side(s.eye, s.at);
            const way = round(side(want.e, want.a) - was);
            s.tick(1 / rate);
            const went = round(side(s.eye, s.at) - was) * Math.sign(way);
            // (looking down nearly straight a nudge of a stride is many degrees of the round: at one of these places)
            if (Math.abs(way) > 0.1 && tilt() < 80) [back, on] = [Math.max(back, -went), Math.max(on, went)];
            all.push(tilt());
            n++;
            if (!inOpen(s)) shut++;
          }
        };
        let i = 0;
        go(steps / often, (t) => {
          for (; i < steps && i / often <= t + 1e-9; i++) {
            s.turn((i < steps * 0.93 ? -1 : 1) * (hand ? 11.9 * TURN : QUARTER), 0, hand ? PACE.hand : PACE.turn);
            if (hand) s.move(0, i % 2 ? 1 : -1, PACE.hand);
          }
        });
        // where it had to wait for the climb it has caught up a second after the hand stopped
        go(1, () => {});
        const e = s.eye.clone();
        go(1, () => {});
        late = Math.max(late, s.eye.distanceTo(e) / s.eye.distanceTo(s.at));
        for (let q = 1; q < all.length; q++) one = Math.max(one, Math.abs(all[q] - all[q - 1]));
        for (let q = 4; q < all.length; q++) four = Math.max(four, Math.abs(all[q] - all[q - 4]));
        rose = Math.max(rose, Math.max(...all) - all[0]);
      }
    console.log({ what, rate, pictures: n, one, four, rose, shut, late, back, on });
    expect(rose).toBeGreaterThan(20); // or it proves nothing
    expect(shut).toBe(0);
    expect(one).toBeLessThan(3.6);
    expect(four).toBeLessThan(12);
    expect(late).toBeLessThan(0.005);
    // never thrown back against the turn: where it has to go back, a little at a time
    expect(back).toBeLessThan(2.5);
    if (rate === 60) expect(on).toBeLessThan(5.5);
  });
  it("moved to the side as far as it goes, and further, it is back where it was with the hand; an arrow key goes by its own measure", () => {
    const s = make();
    const [e, far] = [s.eye.clone(), s.eye.distanceTo(s.at)];
    const unit = (2 * Math.tan(THREE.MathUtils.degToRad(FIRST_VIEW.fov / 2)) * far) / TALL;
    s.grip();
    let most = 0;
    for (const dx of [...Array(300).fill(11.9), ...Array(300).fill(-11.9)]) {
      s.move(dx, 0, PACE.hand);
      s.tick(0.02);
      most = Math.max(most, s.eye.distanceTo(e) / unit);
    }
    // it stopped before the hand did
    expect(most).toBeGreaterThan(300);
    expect(most).toBeLessThan(0.9 * 300 * 11.9);
    expect(s.eye.distanceTo(e) / unit).toBeLessThan(0.01);
    // and with the hand gone from beyond the end, a key moves it back at once
    for (let i = 0; i < 300; i++) (s.move(11.9, 0, PACE.hand), s.tick(0.02));
    const end = s.eye.clone();
    s.move(-70, 0, PACE.keys);
    s.tick(0.02);
    expect(s.eye.distanceTo(end) / unit).toBeCloseTo(70, 0);
  });
  it("a hand that goes down or up and slips to the side is stopped by the ground as one that goes straight: it doesn't look from higher", () => {
    let stopped = 0;
    for (const near of [1, 2, 3, 4])
      for (const slip of [0, 1.5]) {
        const s = make();
        for (let i = 0; i < near; i++) (s.zoom(0.8, PACE.keys), s.tick(0.02));
        const pitch = () => THREE.MathUtils.radToDeg(Math.asin((s.eye.y - s.at.y) / s.eye.distanceTo(s.at)));
        const [p0, y0, far] = [pitch(), s.eye.y, s.eye.distanceTo(s.at)];
        s.grip();
        let [lean, low] = [0, 0];
        for (const dy of [...Array(20).fill(-11.9), ...Array(40).fill(11.9), ...Array(20).fill(-11.9)]) {
          if (slip) s.turn(-slip * Math.sign(dy) * TURN, 0, PACE.hand);
          s.move(0, dy, PACE.hand);
          s.tick(0.02);
          [lean, low] = [Math.max(lean, Math.abs(pitch() - p0)), Math.min(low, s.eye.y - y0)];
          expect(s.eye.distanceTo(s.at) / far).toBeCloseTo(1, 3);
          expect(inOpen(s)).toBe(true);
        }
        const unit = (2 * Math.tan(THREE.MathUtils.degToRad(FIRST_VIEW.fov / 2)) * far) / TALL;
        if (-low < 0.8 * 20 * 11.9 * unit * Math.cos(THREE.MathUtils.degToRad(p0))) stopped++;
        // (as it was, up to 15.5 degrees)
        expect(lean, JSON.stringify({ near, slip })).toBeLessThan(0.01);
      }
    expect(stopped).toBeGreaterThan(1); // (else the ground stopped none of them, and nothing was tried)
  });
  it.each([0, 1])("moved to the side past a trunk and back it is where it was, also where the trunk led it to the side (a hand that trembles %i px)", (px) => {
    let [over, led, off] = [0, 0, 0];
    for (const [side, near, low] of [[0, 11, 2], [0, 12, 1], [0, 12, 3], [2, 6, 3], [1, 12, 1]]) {
      const s = make();
      const key = (act: () => void) => (act(), s.tick(0.02));
      for (let i = 0; i < 2; i++) key(() => s.move(0, -70, PACE.keys));
      for (let i = 0; i < side; i++) key(() => s.move(70, 0, PACE.keys));
      for (let i = 0; i < near; i++) key(() => s.zoom(0.8, PACE.keys));
      for (let i = 0; i < low; i++) key(() => s.turn(0, -0.15, PACE.keys));
      const [e, far] = [s.eye.clone(), s.eye.distanceTo(s.at)];
      const unit = (2 * Math.tan(THREE.MathUtils.degToRad(FIRST_VIEW.fov / 2)) * far) / TALL;
      const right = s.at.clone().sub(e).cross(new THREE.Vector3(0, 1, 0)).normalize();
      s.grip();
      let hand = 0;
      for (const [i, dx] of [...Array(40).fill(11.9), ...Array(68).fill(-11.9), ...Array(28).fill(11.9)].entries()) {
        s.move(dx, i % 2 ? px : -px, PACE.hand);
        s.tick(0.02);
        hand += dx;
        over = Math.max(over, (s.eye.y - e.y) / unit);
        led = Math.max(led, Math.abs(s.eye.clone().sub(e).dot(right) / unit + hand));
        expect(inOpen(s)).toBe(true);
        expect(Math.abs(s.eye.distanceTo(s.at) / far - 1)).toBeLessThan(0.002);
      }
      off = Math.max(off, s.eye.distanceTo(e) / unit);
    }
    console.log({ px, over, led, off });
    expect(off).toBeLessThan(px ? 5 : 0.01);
    expect(over).toBeGreaterThan(100);
    expect(led).toBeGreaterThan(20); // (else none of them was led to the side, and nothing was tried)
  });
  it("two fingers that move over a trunk and back leave the picture as high as it was", () => {
    let over = 0;
    for (const h of homes)
      for (const dx of [8, -8]) {
        const v = viewOf(h);
        const s = make(v.e, v.a);
        s.tick(0.02);
        const y = s.at.y;
        let most = 0;
        for (let i = 0; i < 120; i++) {
          s.zoom(1, PACE.hand); // as the shared controls do for each event of two fingers
          s.move(i < 60 ? dx : -dx, 0, PACE.hand);
          s.tick(0.02);
          most = Math.max(most, s.at.y - y);
        }
        if (most > 5) over++;
        const one = make(v.e, v.a);
        one.tick(0.02);
        for (let i = 0; i < 120; i++) {
          one.move(i < 60 ? dx : -dx, 0, PACE.hand);
          one.tick(0.02);
        }
        expect(Math.abs(s.at.y - y), h.id).toBeLessThan(Math.abs(one.at.y - y) + 0.5);
      }
    expect(over).toBeGreaterThan(5);
  });
  it("where a trunk or a key has lifted it the next hand begins from what one sees: up stays up, and there and back is back", () => {
    const [e, a] = [new THREE.Vector3(0, 175 + 100 * Math.sin(0.4), 100 * Math.cos(0.4)), new THREE.Vector3(0, 175, 0)];
    const unit = (2 * 100 * Math.tan(THREE.MathUtils.degToRad(19))) / 800;
    // 5 to the side something 25 thick and 20 higher than the eye, that nothing leads round
    const keep = (p: P): P => (p[0] < 5 || p[0] > 30 || p[1] > e.y + 20 ? p : [p[0], p[1], p[2] + 50]);
    const make = () => {
      const s = new Steer({ keep }, { fov: 38, tall: () => 800 });
      s.put(e.clone(), a.clone());
      const rest = (n = 300) => {
        for (let i = 0; i < n; i++) s.tick(1 / 60);
        return s.eye.clone();
      };
      const hand = (...ways: (readonly [number, number, number])[]) => {
        const was = s.eye.clone();
        s.grip();
        for (const [dx, dy, n] of ways) for (let i = 0; i < n; i++) s.move(i % 3 || dx ? dx : 1, dy, PACE.hand), rest(3);
        const went = rest().sub(was);
        const off = s.at.clone().sub(s.eye).normalize();
        return { side: went.x / unit, up: went.y / unit / Math.hypot(off.x, off.z), all: went.length() / unit };
      };
      return { s, rest, hand };
    };
    const over = [-12, 0, 20] as const;
    const x = make();
    expect(x.hand(over).up).toBeGreaterThan(200);
    // (by a hand that slips to the side by a pixel now and then)
    const [up, on] = [x.hand([0, 10, 10]), x.hand([-1, 0, 1])];
    const y = make();
    y.s.grip();
    for (let i = 0; i < 20; i++) y.s.move(-12, 0, PACE.hand), y.rest(3);
    const [low, z] = [y.rest(), (y.s.move(1, 3, PACE.hand), y.s.move(0, 97, PACE.hand), y.s.move(-1, 0, PACE.hand), y.rest())];
    expect(up.up).toBeCloseTo(100, 0);
    expect(Math.abs(up.side)).toBeLessThan(5);
    expect(on.all).toBeLessThan(1.5);
    expect((z.y - low.y) / unit / Math.cos(0.4)).toBeCloseTo(100, 0);
    const back = [[12, 0, 30], [-12, 0, 30]] as const;
    const acts = { none: () => {}, higher: (s: Steer) => s.turn(0, 0.3, PACE.keys), up: (s: Steer) => s.move(0, 70, PACE.keys), hand: (s: Steer) => s.turn(0, 0.3, PACE.hand) };
    for (const [name, act] of Object.entries(acts)) {
      const k = make();
      k.s.move(-70, 0, PACE.keys);
      k.rest();
      act(k.s);
      k.rest();
      expect(k.hand(...back).all, name).toBeLessThan(1);
    }
    // the next key as well: it goes to the side from where the last one had put it
    const k = make();
    k.s.move(-70, 0, PACE.keys);
    k.rest();
    k.s.move(0, 70, PACE.keys);
    const high = k.rest().y;
    k.s.move(-7, 0, PACE.keys);
    expect(k.rest().y).toBeCloseTo(high, 3);
    // round a corner without a stop, after a slow hand and after a quick one, and with a slip on the way
    for (const quick of [false, true]) {
      const c = make();
      c.s.grip();
      if (quick) c.s.move(-240, 0, PACE.hand);
      else for (let i = 0; i < 240; i++) c.s.move(-1, 0, PACE.hand), c.s.tick(0.01);
      const from = c.rest(2).y;
      for (let i = 0; i < 33; i++) c.s.move(i % 5 === 2 ? 1 : 0, 3, PACE.hand), c.s.tick(0.01);
      const up = (c.rest().y - from) / unit / Math.cos(0.4);
      expect(up, `quick: ${quick}`).toBeGreaterThan(95);
      if (!quick) expect(up, `quick: ${quick}`).toBeLessThan(105); // (after the quick one the drawn eye was still on its way)
    }
    // a hand that goes to the side in nudges, with a rest after each, comes down behind it too
    const slow = make();
    slow.s.grip();
    for (let i = 0; i < 150; i++) slow.s.move(-4, 0, PACE.hand), slow.rest(12);
    expect(slow.rest().x).toBeGreaterThan(31);
    expect(slow.rest().y).toBeCloseTo(e.y, 3);
    // before a wall that nothing leads round or over: there and back is back
    const wall = new Steer({ keep: (p) => (p[0] < 5 ? p : [5, p[1], p[2]]) }, { fov: 38, tall: () => 800 });
    wall.put(e.clone(), a.clone());
    wall.grip();
    const hand = (by: number) => {
      for (let i = 0; i < 100; i++) wall.move(by, 0, PACE.hand), wall.tick(1 / 60);
      for (let i = 0; i < 60; i++) wall.tick(1 / 60);
      return wall.eye.clone();
    };
    const x5 = hand(-6).x;
    expect(x5).toBeGreaterThan(4);
    expect(x5).toBeLessThan(5.05);
    expect(hand(6).distanceTo(e)).toBeLessThan(0.01);
    // (but a new hand, a key and a hand that has turned upwards have nothing to make up for)
    const lets = { grip: () => wall.grip(), key: () => wall.move(0, 10, PACE.keys), up: () => wall.move(0, 30, PACE.hand) };
    for (const [name, let_] of Object.entries(lets)) {
      wall.put(e.clone(), a.clone());
      wall.grip();
      const from = hand(-6).x;
      let_();
      wall.move(12, 0, PACE.hand);
      for (let i = 0; i < 120; i++) wall.tick(1 / 60);
      expect((from - wall.eye.x) / unit, name).toBeCloseTo(12, 1);
    }
    // where the city's edge lies across its way there is a way up and down, and to both sides, all the same
    for (const [dx, dy, x, z] of [[0, 10, 0, 90], [0, -10, 0, 90], [10, 0, 90, 0], [-10, 0, 90, 0]] as const) {
      const c = new Steer({ keep: (p) => p }, { fov: 38, tall: () => 800 });
      const [e0, a0] = [new THREE.Vector3(330 + x, 150, z), new THREE.Vector3(330, 100, 0)];
      c.put(e0.clone(), a0);
      c.grip();
      for (let i = 0; i < 10; i++) c.move(dx, dy, PACE.hand);
      for (let i = 0; i < 120; i++) c.tick(1 / 60);
      expect(e0.distanceTo(c.eye) / ((2 * e0.distanceTo(a0) * Math.tan(THREE.MathUtils.degToRad(19))) / 800), `${dx} ${dy}`).toBeGreaterThan(95);
    }
    // up or down it doesn't go further to the side along a trunk than up or down
    const trunk = new Steer({ keep: (p) => (p[1] < 39 && p[0] >= 0 && p[0] < 5 ? [5, p[1], p[2]] : p) }, { fov: 38, tall: () => 800 });
    trunk.put(new THREE.Vector3(3, 40, 90), new THREE.Vector3(3, 40, 0));
    trunk.grip();
    for (let i = 0; i < 4; i++) trunk.move(0, -10, PACE.hand);
    for (let i = 0; i < 120; i++) trunk.tick(1 / 60);
    expect(trunk.eye.x).toBeCloseTo(3, 5);
    expect(trunk.eye.y).toBeLessThan(39.2);
    // however the hand up begins: slantwise, or by a slip right at the edge
    for (const [far, first] of [[240, [2, 2]], [59, [1, 1]], [59, [3, 2]], [240, [-5, 0]]] as const) {
      const c = make();
      c.s.grip();
      for (let i = 0; i < far; i++) c.s.move(-1, 0, PACE.hand);
      const from = c.rest().y;
      expect(from, `${far}`).toBeGreaterThan(e.y + 19);
      c.s.grip();
      c.s.move(first[0], first[1], PACE.hand);
      for (let i = 0; i < 32; i++) c.s.move(i % 5 ? 0 : 1, 3, PACE.hand), c.rest(1);
      expect((c.rest().y - from) / unit / Math.cos(0.4) - first[1], `${far} ${first}`).toBeCloseTo(96, 0);
    }
    // what led it round a trunk stays as well, for a hand that goes up after a rest
    const led = new Steer({ keep: (p) => (Math.hypot(p[0] - 20, p[2] - e.z) > 12 ? p : [20 + ((p[0] - 20) / Math.hypot(p[0] - 20, p[2] - e.z)) * 12, p[1] + 12 - Math.hypot(p[0] - 20, p[2] - e.z), p[2]]) }, { fov: 38, tall: () => 800 });
    led.put(e.clone(), a.clone());
    led.grip();
    for (let i = 0; i < 11; i++) led.move(-10, 0, PACE.hand), led.tick(1 / 60);
    for (let i = 0; i < 60; i++) led.tick(1 / 60);
    const [y0, by] = [led.eye.y, unit * Math.cos(0.4)];
    led.move(0, 100, PACE.hand), led.move(-1, 0, PACE.hand);
    for (let i = 0; i < 60; i++) led.tick(1 / 60);
    expect((led.eye.y - y0) / by).toBeCloseTo(100, 0);
    // and still it comes down behind what it went over
    const d = make();
    d.hand(over);
    expect(d.hand([-12, 0, 40]).up).toBeLessThan(-200);
  });

  it("looked at from lower beside a trunk and then moved away from it, the next hand doesn't tilt it back down there", () => {
    // a mound under the eye, as far as 6 to its right: from as low as it was asked for one doesn't see over it
    const make = () => {
      const s = new Steer({ keep: (p) => (p[1] < 44 && p[0] < 6 ? [p[0], 44, p[2]] : p) }, { fov: 38, tall: () => 800 });
      s.put(new THREE.Vector3(0, 60, 90), new THREE.Vector3(0, 40, 0));
      return s;
    };
    const rest = (s: Steer) => {
      for (let i = 0; i < 120; i++) s.tick(1 / 60);
      const d = s.eye.clone().sub(s.at);
      return Math.asin(d.y / d.length());
    };
    for (const away of ["hand", "key"] as const) {
      const s = make();
      s.turn(0, -0.3, PACE.turn);
      const low = rest(s);
      expect(low, "over the mound").toBeGreaterThan(0.04);
      s.grip();
      for (let i = 0; i < 40; i++) s.move(-10, 0, away === "hand" ? PACE.hand : PACE.keys);
      expect(rest(s), away).toBeCloseTo(low, 4);
      // up by the left button, which slips to the side as it begins
      s.grip();
      for (const [dx, dy] of [[3, 3], [-2, 8], ...Array(9).fill([0, 10])]) {
        if (dx) s.turn(-dx * TURN, 0, PACE.hand);
        s.move(0, dy, PACE.hand);
        s.tick(1 / 60);
      }
      expect(rest(s), away).toBeCloseTo(low, 4);
    }
    // while the same hand turns, what it went over leaves nothing behind
    const s = make();
    s.grip();
    s.turn(0, -0.3, PACE.turn);
    const low = rest(s);
    s.turn(0.4, 0, PACE.hand), s.move(0, 5, PACE.hand), s.turn(0.4, 0, PACE.hand);
    expect(rest(s)).toBeLessThan(low - 0.02);
  });

  it("drawn on its way to the side past a trunk and back it stays level, comes no nearer and never leaps, also where it has to go round a second one", () => {
    // as the browser's check does it (scripts/check-city-controls.mjs): 476 pixels to one side, back, 333 to the other and back,
    // by a hand that trembles; from homes and from places between the trunks
    const views: [THREE.Vector3, THREE.Vector3][] = HOMES.filter((_, i) => i % 46 === 23).map((h) => [V(viewOf(h).e), V(viewOf(h).a)]);
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    while (views.length < 60) {
      const [an, r, y] = [rnd() * 7, 40 + rnd() * 200, 10 + rnd() * 90];
      const e = V(keepOut([Math.sin(an) * r, y, Math.cos(an) * r]));
      const [b, p] = [rnd() * 7, 0.05 + rnd() * 0.8];
      const far = Math.min(25 + rnd() * 120, (e.y + 4) / Math.sin(p));
      views.push([e, e.clone().add(V([Math.sin(b) * Math.cos(p) * far, -Math.sin(p) * far, Math.cos(b) * Math.cos(p) * far]))]);
    }
    const ways = [...Array(40).fill(11.9), ...Array(40).fill(-11.9), ...Array(28).fill(-11.9), ...Array(28).fill(11.9)];
    let [rose, calls] = [0, 0];
    for (const [fps, rest] of [[60, 0], [20, 0.4]])
      for (const [i, [e, a]] of views.entries()) {
        const s = new Steer({ keep: (p, wood) => (calls++, keepOut(p, wood)), solid: solidAlong }, { fov: FIRST_VIEW.fov, tall: () => TALL });
        s.put(e, a);
        for (let k = 0; k < 60; k++) s.tick(1 / 60);
        const [e0, way] = [s.eye.clone(), s.at.clone().sub(s.eye)];
        const pixel = (2 * Math.tan(THREE.MathUtils.degToRad(FIRST_VIEW.fov / 2)) * way.length()) / TALL;
        way.normalize();
        const right = way.clone().cross(V([0, 1, 0])).normalize();
        const up = right.clone().cross(way);
        const o = { tilt: 0, nearer: 0, leap: 0, wood: 0 };
        let [hand, top, was] = [0, 0, s.eye.clone()];
        s.grip();
        for (let k = 0; k < 10 * fps; k++) {
          let by = 0;
          // (`rest`: the hand rests before it turns back)
          for (; hand < ways.length && hand * 0.045 + (hand < 40 ? 0 : hand < 108 ? 1 : 2) * rest <= k / fps; hand++) s.move((i % 2 ? 1 : -1) * ways[hand], hand % 2 ? -1 : 1, PACE.hand), (by += 11.9);
          calls = 0;
          s.tick(1 / fps);
          expect(calls, `${i}: looked at so many places for one picture`).toBeLessThan(5000);
          const step = s.eye.clone().sub(was).divideScalar(pixel);
          was = s.eye.clone();
          o.tilt = Math.max(o.tilt, THREE.MathUtils.radToDeg(s.at.clone().sub(s.eye).angleTo(way)));
          o.nearer = Math.max(o.nearer, Math.abs(was.clone().sub(e0).dot(way)) / pixel);
          // (more than the hand, for each sixtieth of a second)
          o.leap = Math.max(o.leap, (Math.hypot(Math.max(0, Math.abs(step.dot(right)) - by), step.dot(up)) * fps) / 60);
          o.wood = Math.max(o.wood, V(keepOut(s.eye.toArray())).distanceTo(s.eye));
          top = Math.max(top, was.clone().sub(e0).dot(up) / pixel);
        }
        if (top > 8) rose++;
        expect(was.distanceTo(e0) / pixel, `${i} at ${fps}: not where it began`).toBeLessThan(2);
        expect(o.tilt, `${i} at ${fps}: tilted`).toBeLessThan(0.3);
        expect(o.nearer, `${i} at ${fps}: nearer`).toBeLessThan(3);
        expect(o.leap, `${i} at ${fps}: leapt`).toBeLessThan(30);
        expect(o.wood, `${i} at ${fps}: in the wood`).toBeLessThan(0.06);
      }
    // or it proves nothing: something was in the way
    expect(rose).toBeGreaterThan(30);
  });
  it("before something with no way round it or over it the picture waits, and going back it goes with the hand again, also after a rest", () => {
    // a wall from 10 to 14 to the right, without an end: whoever is in it is put out on the nearer side
    for (const rest of [0, 0.5]) {
      const s = new Steer({ keep: ([x, y, z]) => [x > 10 && x < 14 ? (x < 12 ? 10 : 14) : x, y, z] }, { fov: 38, tall: () => 800 });
      s.put(new THREE.Vector3(0, 30, 50), new THREE.Vector3(0, 20, 0));
      const go = (by: number) => {
        for (let i = 0; i < 40; i++) s.move(by, 0, PACE.hand), s.tick(1 / 60), s.tick(1 / 60);
        for (let i = 0; i < rest * 60; i++) s.tick(1 / 60);
      };
      s.grip();
      go(-12);
      expect(s.eye.x, "before the wall").toBeGreaterThan(9);
      expect(s.eye.x).toBeLessThan(10.1);
      go(12);
      for (let i = 0; i < 60; i++) s.tick(1 / 60);
      expect(s.eye.distanceTo(new THREE.Vector3(0, 30, 50)), `${rest}: where it began`).toBeLessThan(0.05);
    }
  });
  it("a tilt begins from what one sees, also over a trunk", () => {
    let raised = 0;
    for (const h of homes) {
      const v = viewOf(h);
      const s = make(v.e, v.a);
      for (let i = 0; i < 64; i++) {
        s.turn(Math.PI / 32, 0, PACE.hand);
        s.tick(0.02);
        const high = s.eye.y;
        const flat = Math.hypot(s.eye.x - s.at.x, s.eye.z - s.at.z);
        const ideal = v.e[1] - v.a[1];
        if (high - s.at.y < ideal + 3 || Math.atan2(high - s.at.y, flat) > 1.2) continue;
        raised++;
        s.turn(0, 0.06, PACE.hand);
        s.tick(0.02);
        expect(s.eye.y, h.id).toBeGreaterThan(high + 0.1);
        break;
      }
    }
    expect(raised).toBeGreaterThan(5);
  });
  it("with a building open the eye is never under the ground or in the wall, however far out and low", () => {
    for (const h of homes) {
      const v = viewOf(h);
      const s = make(v.e, h.p);
      [s.room, s.open] = [{ mid: [...h.p], reach: 12 }, true];
      for (let i = 0; i < 30; i++) {
        if (i % 3) s.turn(0.3, -0.3, PACE.hand);
        else s.zoom(1.4, PACE.wheel);
        s.tick(0.02);
        const k = keepOut(s.eye.toArray(), false);
        expect(V(k).distanceTo(s.eye), `${h.id} act ${i}`).toBeLessThan(0.06);
      }
    }
  });
  it("with a building open it goes over a trunk, as far off as before, also looking down from nearly straight above", () => {
    let [pushed, most, n] = [0, 0, 0];
    for (const h of HOMES.filter((_, i) => i % 19 === 0))
      for (const pitch of [1.36, 1.38, 1.4]) {
        const s = make([h.p[0], h.p[1] + Math.sin(pitch) * 80, h.p[2] + Math.cos(pitch) * 80], h.p);
        [s.room, s.open] = [{ mid: [...h.p], reach: 12 }, true];
        s.tick(0.02);
        s.calm = false;
        const r = s.eye.distanceTo(s.at);
        for (let i = 0; i < 26 * 40; i++) {
          if (i % 40 === 0) s.turn(QUARTER, 0, PACE.turn);
          s.tick(1 / 60);
          const off = Math.abs(s.eye.distanceTo(s.at) - r);
          most = Math.max(most, off);
          if (off > 0.3) pushed++;
          n++;
        }
      }
    console.log({ pictures: n, pushed, most });
    expect(pushed).toBe(0);
  });
  it("dragged, turned and zoomed all over the city the eye is never in the ground, a trunk or the wall", () => {
    let n = 7;
    const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647;
    for (const h of homes.slice(0, 12)) {
      const v = viewOf(h);
      const s = make(v.e, v.a);
      for (let i = 0; i < 120; i++) {
        const k = rnd();
        if (k < 0.5) s.move((rnd() - 0.5) * 300, (rnd() - 0.5) * 300, PACE.hand);
        else if (k < 0.8) s.turn((rnd() - 0.5) * 1.2, (rnd() - 0.5) * 0.6, PACE.hand);
        else s.zoom(0.6 + rnd(), PACE.wheel);
        s.tick(0.02);
        expect(inOpen(s), `${h.id} act ${i}`).toBe(true);
        expect(Math.hypot(s.at.x, s.at.z), `${h.id} act ${i}: the city is left`).toBeLessThan(345);
      }
    }
  });
  it("the wheel comes nearer to what the middle of the picture shows, not to a point inside the Tree", () => {
    const s = make();
    const x = after(s, () => s.zoom(0.5, PACE.wheel));
    expect(x.nearer).toBeGreaterThan(100);
    expect(x.way).toBeCloseTo(1, 6);
    // the middle is on the bark now or before it, not at the Tree's heart
    expect(Math.hypot(s.at.x, s.at.z)).toBeGreaterThan(15);
    for (let i = 0; i < 30; i++) after(s, () => s.zoom(0.8, PACE.wheel));
    expect(inOpen(s)).toBe(true);
    const back = after(s, () => s.zoom(2, PACE.wheel));
    expect(back.nearer).toBeLessThan(-5);
  });
  it("nearer, turned or moved by a key, or a place pressed, on the way back to the whole city: the flight goes on and ends there, however fast the computer is", () => {
    const [e1, a1] = [V(FIRST_VIEW.eye), V(FIRST_VIEW.to)];
    // a place on the ground that is seen from there
    const down = a1.clone().sub(e1).normalize().add(V([0.1, -0.12, 0])).normalize();
    const place = e1.clone().addScaledVector(down, solidAlong(e1, down, 1500)!);
    const acts: Record<string, (s: Steer) => void> = {
      nearer: (s) => { for (let i = 0; i < 3; i++) s.zoom(0.8, PACE.wheel); },
      turned: (s) => s.turn(0.25, 0, PACE.turn),
      moved: (s) => s.move(70, 0, PACE.keys),
      aimed: (s) => s.aim(place),
    };
    for (const [name, act] of Object.entries(acts)) {
      /** where the eye ends: `press` pictures after it set out, or from rest (-1); and the longest way in one picture */
      const ends = (press: number, fps: number, act: (s: Steer) => void) => {
        const s = make([60, 60, 90], [0, 60, 0]);
        s.calm = false;
        s.fly(e1.clone(), a1.clone(), 0, false);
        const go = (n: number) => { for (let i = 0; i < n; i++) s.tick(1 / fps); };
        go(press < 0 ? 6 * fps : press);
        const was = s.eye.clone();
        act(s);
        s.tick(1 / fps);
        const leap = was.distanceTo(s.eye);
        go(8 * fps);
        expect(inOpen(s)).toBe(true);
        return { eye: s.eye.clone(), at: s.at.clone(), leap };
      };
      const rest = ends(-1, 60, act).eye;
      const presses = [[0, 60], [40, 60], [100, 60], [3, 10], [15, 10]] as const;
      const all = presses.map(([n, fps]) => ({ ...ends(n, fps, act), own: ends(n, fps, () => {}).leap + ends(-1, fps, act).leap }));
      console.log(name, { off: all.map((x) => +x.eye.distanceTo(rest).toFixed(2)), leap: all.map((x) => +x.leap.toFixed(2)), own: all.map((x) => +x.own.toFixed(2)), fromWhole: +rest.distanceTo(e1).toFixed(1) });
      for (const x of all) expect(x.eye.distanceTo(rest)).toBeLessThan(3);
      if (name === "aimed") for (const x of all) expect(x.at.distanceTo(place)).toBeLessThan(0.5);
      // and nothing leaps when it is pressed: that picture goes no further than the flight does, and the same press from rest
      for (const x of all) expect(x.leap).toBeLessThan(x.own + 1);
    }
  });
  it("what was pressed becomes the middle and stays in sight, from as far off, turned the same way wherever that shows it", () => {
    let [same, all] = [0, 0];
    for (const v of [{ e: FIRST_VIEW.eye, a: FIRST_VIEW.to }, ...homes.map(viewOf)])
      for (const [x, y] of [[0.12, -0.42], [-0.2, -0.3], [0.05, -0.2], [0.3, -0.5]]) {
        const s = make(v.e, v.a);
        s.tick(0.02);
        const way = s.at.clone().sub(s.eye).normalize();
        const right = way.clone().cross(new THREE.Vector3(0, 1, 0)).normalize();
        const d = way.clone().addScaledVector(right, x).addScaledVector(right.clone().cross(way), y).normalize();
        const far = solidAlong(s.eye, d, 1500);
        if (far === null || far < 8) continue;
        const p = s.eye.clone().addScaledVector(d, far);
        const yaw = Math.atan2(way.x, way.z);
        after(s, () => s.aim(p));
        expect(s.at.distanceTo(p)).toBeLessThan(1e-6);
        expect(inOpen(s)).toBe(true);
        const now = s.at.clone().sub(s.eye);
        const l = now.length();
        const first = solidAlong(s.eye, now.normalize(), l - 2.5);
        expect(first, `${first} of ${l}`).toBeNull();
        all++;
        if (Math.abs(Math.atan2(now.x, now.z) - yaw) < 1e-6) same++;
        // pressed again nothing moves
        const e = s.eye.clone();
        after(s, () => s.aim(p));
        expect(s.eye.distanceTo(e)).toBeLessThan(1e-3);
      }
    expect(all).toBeGreaterThan(35);
    expect(same / all).toBeGreaterThan(0.6);
  });
  it("in an open building it moves every way, no further than the building stays in the picture", () => {
    const s = make([0, 120, 90], [0, 112, 66]);
    s.room = { mid: [0, 112, 66], reach: 12 };
    const x = after(s, () => s.move(20, 20, PACE.hand));
    expect(Math.abs(x.nearer)).toBeLessThan(1e-6);
    for (let i = 0; i < 40; i++) after(s, () => s.move(60, -40, PACE.hand));
    expect(s.at.distanceTo(V([0, 112, 66]))).toBeLessThanOrEqual(12.001);
    expect(Math.abs(after(s, () => s.move(60, -40, PACE.hand)).nearer)).toBeLessThan(1e-6);
  });
  it("on a ride one turns one's head, looks closer, and the ride goes on", () => {
    const s = make();
    s.start({ id: "x", pts: evenOut([[0, 200, 200], [0, 200, 100]], 2), speed: 5, ahead: 8, lift: 0 });
    s.tick(0.1);
    const way = () => s.at.clone().sub(s.eye).normalize();
    expect(way().z).toBeLessThan(-0.99);
    // a drag to the right shows what is on the left
    s.look(0.5, 0);
    s.tick(0.1);
    expect(way().x).toBeCloseTo(-Math.sin(0.5), 2);
    s.look(-0.5, 0.4);
    s.tick(0.1);
    expect(way().y).toBeCloseTo(Math.sin(0.4), 2);
    s.look(0, 0, 0.5);
    expect(s.lens).toBe(0.5);
    expect(s.riding).not.toBeNull();
    expect(s.leave()).toBe(true);
    expect([s.lens, ...s.gaze]).toEqual([1, 0, 0]);
  });
  it("with motion the picture is with the hand after a third of a second", () => {
    const s = make();
    s.calm = false;
    const e = s.eye.clone();
    s.move(120, 0, PACE.hand);
    for (let i = 0; i < 20; i++) s.tick(1 / 60);
    const soon = s.eye.distanceTo(e);
    for (let i = 0; i < 120; i++) s.tick(1 / 60);
    expect(soon / s.eye.distanceTo(e)).toBeGreaterThan(0.95);
  });
  it("a pick stops at ground even when there is no trunk on the line", () => {
    const down = new THREE.Vector3(0, -1, 0);
    const eye = new THREE.Vector3(500, 500, 500);
    expect(behindTrunk(eye, down, 550)).toBe(false);
    expect(blockedPick(eye, down, 550)).toBe(true);
    expect(blockedPick(eye, down, 10)).toBe(false);
    expect(blockedPick(eye, down, 550, 1)).toBe(true); // somebody, too
  });
  it("right over the ground the ground is as near as it is, not a stride further", () => {
    let n = 0;
    for (const h of HOMES.filter((_, i) => i % 9 === 0)) {
      // beside the house, where nothing but ground is under the eye
      for (const q of [0.7, 2.3, 4.1]) {
        const [x, z] = [h.p[0] + Math.sin(q) * (h.r + 9), h.p[2] + Math.cos(q) * (h.r + 9)];
        const y = Math.max(bed(x, z), WATER) + 1.5;
        const far = solidAlong({ x, y, z }, { x: 0, y: -1, z: 0 }, 100);
        if (far === null || y > 60) continue;
        expect(far, `${h.id} ${q}`).toBeLessThan(2.2);
        n++;
      }
    }
    expect(n).toBeGreaterThan(50);
  });
  it("an Elder alone blocks a ray even when the central Tree is far away", () => {
    const e = ELDERS.find((q) => Math.hypot(q.x, q.z) > 110)!;
    const m = V(elderMid(e, e.h * 0.4));
    const d = new THREE.Vector3(m.z, 0, -m.x).normalize();
    expect(behindTrunk(m.clone().addScaledVector(d, -40), d, 80)).toBe(true);
  });
  it("lost mode flies around the Tree and clears the wood on each frame", () => {
    const from: P = [130, 100, 0];
    const to: P = [-130, 100, 0];
    const pts = wickPath(from, to);
    const s = make(from, to);
    s.start({ id: "wick", pts, speed: 30, lookAt: to, ahead: 0, lift: 0 });
    for (let i = 0; i < 2 * pts.length && s.riding; i++) {
      s.tick(1 / 30);
      expect(inOpen(s)).toBe(true);
      expect(Math.hypot(s.eye.x, s.eye.z)).toBeGreaterThan(70);
    }
    expect(s.riding).toBeNull();
  });
  it("what stands before a home is what is drawn before it: the quick test never says so of one that is seen", () => {
    const sight = new Sight(new World());
    const wrong: string[] = [];
    let said = 0;
    let behind = 0;
    let far = 0;
    const line = (e: THREE.Vector3, h: (typeof HOMES)[number]) => {
      const way = V(h.p).sub(e);
      const l = way.length() - h.r;
      return { d: way.normalize(), l };
    };
    for (const h of HOMES) {
      const e = V(keepOut(viewOf(h).e));
      const { d, l } = line(e, h);
      if (behindTrunk(e, d, l)) {
        said++;
        // the middle of some is behind a trunk though most of it is seen: then something is drawn there
        if (!(sight.hit(e.toArray(), d.toArray(), l, -2).other < l)) wrong.push(h.id);
      }
      if (Math.hypot(h.p[0], h.p[2]) < 60 && h.p[1] < 280) {
        // from the other side of the Tree
        far++;
        const o = V([-h.p[0] * 6, h.p[1], -h.p[2] * 6]);
        const w = line(o, h);
        if (behindTrunk(o, w.d, w.l)) behind++;
      }
    }
    expect(wrong).toEqual([]);
    expect(said).toBeLessThan(80);
    expect(far).toBeGreaterThan(10);
    expect(behind).toBe(far);
  });
});
