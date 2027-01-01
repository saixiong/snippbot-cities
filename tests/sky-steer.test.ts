/**
 * High Skerry's eye under a hand (src/sky/clear.ts), on its own ground: never under it, never lifted in a jump, never nearer
 * and never tilted for a drag. Audit r51, A12 to A14.
 */
import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { across, clear, flight, OVER, placed, shareOf, type View } from "../src/sky/clear";
import { Rig, soft } from "../src/sky/move";
import { PACE, SPRING } from "../src/controls";
import { Rig as DeepRig } from "../src/deep/camera";
import { from, ground, rail, RAIL_LONG } from "../src/sky/plan";

const asked = vi.hoisted(() => ({ n: 0 }));
vi.mock("../src/sky/plan", async (real) => {
  const plan = await real<typeof import("../src/sky/plan")>();
  return { ...plan, from: (x: number, z: number) => (asked.n++, plan.from(x, z)) };
});
const TURN = 0.0055;
/** Where a drag leads to from there. */
const dragged = (v: View, dx: number, dy: number): View => ({ ...v, ...across(v, dx, dy) });
/** Views near and far, low and high, with the middle all over the island and as low as it goes. */
const views: View[] = Array.from({ length: 300 }, (_, i) => {
  const [a, r] = [i * 2.399, (i * 37) % 112];
  const at = new THREE.Vector3(Math.sin(a) * r, [-45, -20, 0, 12, 40][i % 5], Math.cos(a) * r);
  return { at, held: 0, far: [20, 60, 110, 180, 300][(i >> 1) % 5], yaw: i * 1.7, pitch: [0.03, 0.1, 0.3, 0.8, 1.3][(i >> 2) % 5] };
});
const onIsland = (e: THREE.Vector3) => from(e.x, e.z).out <= 1;

describe("the eye over High Skerry", () => {
  it("is over the ground wherever it goes, and the height it needs changes by a slope, not by a step", () => {
    let [steepest, over] = [0, 0];
    // (further out than the table of heights goes: at its border the slope goes on)
    for (let x = -260; x <= 260; x += 1.3)
      for (let z = -260; z <= 260; z += 1.3) {
        const h = clear(x, z);
        if (from(x, z).out <= 1) {
          over++;
          expect(h).toBeGreaterThan(ground(x, z) + OVER - 0.8);
        }
        steepest = Math.max(steepest, Math.abs(clear(x + 0.5, z) - h) / 0.5, Math.abs(clear(x, z + 0.5) - h) / 0.5);
      }
    expect(over).toBeGreaterThan(10000);
    expect(steepest).toBeLessThan(1.75);
  });
  it("asks for its heights once for each place, for a phone has to work them out too", async () => {
    vi.resetModules();
    const again = await import("../src/sky/clear");
    asked.n = 0;
    again.clear(0, 0);
    expect(asked.n).toBeLessThan(75000); // it was 518,400
    asked.n = 0;
    again.clear(50, 0);
    expect(asked.n).toBe(0);
  });
  it("turned all the way round it is lifted over the island and let down again without a jump; planted: as it was, it jumped", () => {
    const before = (x: number, y: number, z: number) => (Math.hypot(x, z) > 130 ? 0 : Math.max(0, ground(x, z) + 2.5 - y));
    let [most, was, highest] = [0, 0, 0];
    for (const v of views) {
      let last = placed(v);
      let old: number | null = null;
      for (let q = TURN; q < Math.PI * 2; q += TURN) {
        const now = placed({ ...v, yaw: v.yaw + q });
        most = Math.max(most, Math.abs(now.up - last.up) / (TURN * v.far));
        highest = Math.max(highest, now.up);
        const e = now.eye;
        if (onIsland(e)) expect(e.y).toBeGreaterThan(ground(e.x, e.z) + OVER - 0.8);
        const o = before(e.x, e.y - now.up, e.z);
        if (old !== null) was = Math.max(was, Math.abs(o - old) / (TURN * v.far));
        [last, old] = [now, o];
      }
    }
    expect(highest).toBeGreaterThan(20); // it was needed
    expect(most).toBeLessThan(1.8); // for each unit of the way
    expect(was).toBeGreaterThan(10);
  });
  it("a drag goes with the hand across the picture, square to the look: never tilted, never nearer but for what the ground lets it down", () => {
    let [whole, level, lifted, went] = [0, 0, 0, 0];
    for (const [i, v] of views.entries()) {
      // the screen's own three directions, worked out here
      const [c, s, cp, sp] = [Math.cos(v.yaw), Math.sin(v.yaw), Math.cos(v.pitch), Math.sin(v.pitch)];
      const [right, up, look] = [new THREE.Vector3(c, 0, -s), new THREE.Vector3(-s * sp, cp, -c * sp), new THREE.Vector3(-s * cp, -sp, -c * cp)];
      for (const [dx, dy] of [[0, 10], [0, -10], [14, 0], [-14, 0], [9, -9]]) {
        const said = JSON.stringify({ i, v, dx, dy });
        const [a, z] = [placed(v), placed(dragged(v, dx, dy))];
        // the middle stays straight ahead, and as far off
        for (const x of [a, z]) expect(x.mid.clone().sub(x.eye).distanceTo(look.clone().multiplyScalar(v.far)), said).toBeLessThan(1e-9);
        const by = z.eye.clone().sub(a.eye);
        // Only what the ground does to it goes straight up or down. All the rest is in the picture's own plane.
        const ground_ = z.up - a.up;
        expect(Math.abs(by.dot(look) + ground_ * sp), said).toBeLessThan(1e-6);
        expect(by.dot(look), said).toBeLessThan(1e-6 + Math.max(0, -ground_) * sp);
        by.y -= ground_;
        const [x, y] = [by.dot(right), by.dot(up)];
        // the ground's part is its slope along the way, and what it holds up of a way down
        expect(Math.abs(ground_), said).toBeLessThan(Math.hypot(x, y * sp) * 1.35 + Math.max(0, -y) * cp + 1e-6);
        if (Math.abs(ground_) < 1e-9) level++;
        else lifted++;
        // as far as the hand and the same way; less at a limit or where the ground holds it up
        if (Math.hypot(x + dx, y - dy) < 1e-6) whole++;
        expect(Math.hypot(x, y), said).toBeLessThan(Math.hypot(dx, dy) + 1e-6);
        expect(-x * dx + y * dy, said).toBeGreaterThan(-1e-6);
        if (onIsland(z.eye)) expect(z.eye.y).toBeGreaterThan(ground(z.eye.x, z.eye.z) + OVER - 0.8);
        went += by.length();
      }
    }
    expect(went).toBeGreaterThan(8000);
    expect(whole).toBeGreaterThan(1100);
    expect(level).toBeGreaterThan(900);
    expect(lifted).toBeGreaterThan(150);
  });
  it("goes with the hand pixel by pixel and begins from what one sees: no leap at the start, none at a limit", () => {
    for (const v of views)
      for (const [x, y] of [[0, 1], [0, -1], [1, 0]]) {
        let was = placed(v).eye;
        for (let k = 1; k <= 60; k++) {
          const now = placed(dragged(v, x * k * 0.4, y * k * 0.4)).eye;
          expect(now.distanceTo(was), JSON.stringify({ v, x, y, k })).toBeLessThan(0.4 * 2.3);
          was = now;
        }
      }
  });
  it("nor from one pixel to the next of a drag that goes both ways, wherever it is by then: beside a ridge, at the rim, at the lowest", () => {
    let [most, where] = [0, ""];
    const hand = (v: View, line: (k: number) => [number, number]) => {
      let was: THREE.Vector3 | null = null;
      for (let k = -75; k <= 75; k++) {
        const [dx, dy] = line(k * 0.4);
        const now = placed(dragged(v, dx, dy)).eye;
        if (was && now.distanceTo(was) > most) [most, where] = [now.distanceTo(was), JSON.stringify({ v, dx, dy })];
        was = now;
      }
    };
    // at the rim too, and at every steepness
    const more = Array.from({ length: 120 }, (_, i): View => {
      const [a, r] = [i * 2.399, [115, 113, 60][i % 3]];
      return { at: new THREE.Vector3(Math.sin(a) * r, [-45, 0, 25][(i >> 1) % 3], Math.cos(a) * r), held: 0, far: [14, 40, 110][(i >> 2) % 3], yaw: a + (i % 8) * 0.8, pitch: [0.1, 0.36, 0.45, 0.55, 0.7, 1, 1.2, 1.35][(i >> 1) % 8] };
    });
    for (const v of [...views, ...more]) {
      for (const dy of [-60, -20, 20]) hand(v, (k) => [k, dy]);
      for (const dx of [-30, 14, 30]) hand(v, (k) => [dx, k]);
    }
    // for each unit of the hand; it was up to 102, where a pixel to the side decided whether the way down was open
    expect(most / 0.4, where).toBeLessThan(2.3);
  });
  it("at the rim, which the middle doesn't pass, it goes on up and down, and along the rim", () => {
    let level = 0;
    for (const v of views) {
      const out = dragged(v, -400 * Math.sign(v.at.x * Math.cos(v.yaw) - v.at.z * Math.sin(v.yaw) || 1), 0);
      const up = dragged(out, 0, 20);
      for (const x of [out, up]) expect(Math.hypot(x.at.x, x.at.z)).toBeLessThan(115.001);
      // looking along the ground, up is hardly a way over it: the rim is nothing to it, but for who looks straight out over it
      const beyond = -out.at.x * Math.sin(v.yaw) - out.at.z * Math.cos(v.yaw);
      if (v.pitch < 0.35 && beyond < 60) level++, expect(up.at.y - out.at.y).toBeGreaterThan(17);
    }
    expect(level).toBeGreaterThan(80);
  });
  it("to the side it goes the whole way and back; down it stops over the ground and the middle stays by the island", () => {
    let [whole, stopped] = [0, 0];
    for (const v of views) {
      const to = dragged(v, 12, 0);
      if (Math.hypot(v.at.x - 12 * Math.cos(v.yaw), v.at.z + 12 * Math.sin(v.yaw)) < 115) {
        whole++;
        const home = dragged(to, -12, 0);
        expect(home.at.distanceTo(v.at)).toBeLessThan(1e-6);
        expect(home.held).toBeLessThan(1e-9);
      }
      const low = dragged(v, 0, -500);
      const { eye, up } = placed(low);
      expect(eye.y).toBeGreaterThan(clear(eye.x, eye.z) - 1e-3);
      expect(eye.y).toBeLessThan(placed(v).eye.y + 1e-3);
      // looking along the ground it stops there; steeper, it goes on over it (what the ground had lifted before stays the ground's)
      if (!placed(v).up && v.pitch < 0.35) expect(up).toBeLessThan(1e-3);
      expect(Math.hypot(low.at.x, low.at.z)).toBeLessThan(115.1);
      if (Math.abs(eye.y - clear(eye.x, eye.z)) < 0.05) stopped++;
    }
    expect(whole).toBeGreaterThan(200);
    expect(stopped).toBeGreaterThan(20);
  });
  it("what the ground lifted comes down past the edge, also when the hand let go a pixel off level over the island", () => {
    let [lifted, most, low, apart] = [0, 0, 0, 0];
    for (const v of views)
      for (const off of [0.01, -0.01, 0.4, -0.4]) {
        const over = dragged(v, 12, off);
        if (placed(dragged(v, 12, 0)).up < 1 || Math.hypot(over.at.x - v.at.x, over.at.z - v.at.z) < 11.99) continue; // (or cut short at the rim)
        lifted++;
        // back to where the hand began: one is back where one was
        const home = dragged(over, -12, -off);
        const [a, z] = [placed(v), placed(home)];
        most = Math.max(most, Math.abs(home.at.y - v.at.y) - Math.abs(off));
        apart = Math.max(apart, z.mid.distanceTo(a.mid) - Math.abs(off));
        // let go over the island, and turned away from it: only what the hand did is left
        for (let q = 0; q < Math.PI * 2; q += 0.1) {
          const away = placed({ ...over, yaw: v.yaw + q });
          if (!away.up) low++, expect(Math.abs(away.mid.y - v.at.y)).toBeLessThan(Math.abs(off) + 1e-6);
        }
      }
    expect(lifted).toBeGreaterThan(200);
    expect(low).toBeGreaterThan(1000);
    // never more left than the hand's own pixel: going down it may touch the ground a hair before that. It was up to 74
    expect(most).toBeLessThan(1e-6);
    expect(apart).toBeLessThan(1e-6);
  });
  it("lifted, the picture still goes with the hand from what one sees, and turning it all the way round leads back", () => {
    let [n, left] = [0, 0];
    for (const v of views) {
      if (placed(v).up < 1) continue;
      const up = dragged(v, 0, 10);
      const [a, z] = [placed(v), placed(up)];
      if (up.at.y - v.at.y < 10 * Math.cos(v.pitch) - 1e-6) continue; // at a limit
      n++;
      expect(z.mid.y - a.mid.y).toBeGreaterThan(10 * Math.cos(v.pitch) - 1e-6);
      const down = placed(dragged(up, 0, -10));
      expect(down.mid.distanceTo(a.mid)).toBeLessThan(0.01);
      // a hand that trembles and lets go again and again, all the way round
      let w = v;
      for (let i = 0; i < 24; i++) w = dragged({ ...w, yaw: v.yaw + ((i + 1) / 24) * Math.PI * 2 }, 0, i % 2 ? -0.3 : 0.3);
      left = Math.max(left, placed(w).mid.distanceTo(a.mid));
    }
    expect(left).toBeLessThan(0.3); // a pixel's worth, after 24 of them
    expect(n).toBeGreaterThan(40);
  });
  it("on the way nearer and further it stays over the ground, and rises by the way it goes", () => {
    let [most, highest] = [0, 0];
    for (const v of views) {
      let was: { eye: THREE.Vector3; up: number } | null = null;
      for (let far = 12; far <= 620; far *= 1.01) {
        const now = placed({ ...v, far });
        if (onIsland(now.eye)) expect(now.eye.y).toBeGreaterThan(ground(now.eye.x, now.eye.z) + OVER - 0.8);
        if (was) most = Math.max(most, Math.abs(now.up - was.up) / (far - far / 1.01));
        highest = Math.max(highest, now.up);
        was = now;
      }
    }
    expect(highest).toBeGreaterThan(20); // it was needed
    expect(most).toBeLessThan(1.8 + 1); // the slope, and the height it lost itself
  });
  it("on a flight from one street to another as well, in every picture of it", () => {
    let lifted = 0;
    for (const [i, v] of views.entries()) {
      const rig = new Rig(v);
      const to = views[(i * 7 + 90) % views.length];
      Object.assign(rig.goal, { ...to, at: to.at.clone() });
      rig.hop();
      let was = placed(rig.now);
      for (let k = 0; k < 90; k++) {
        const [x, z] = [rig.now.at.x, rig.now.at.z];
        const bare = placed(rig.now, 0).eye;
        rig.step(1 / 30, false);
        const now = placed(rig.now);
        if (onIsland(now.eye)) expect(now.eye.y).toBeGreaterThan(ground(now.eye.x, now.eye.z) + OVER - 0.8);
        // what the ground does to it is no more than its slope makes of the way it went
        const went = placed(rig.now, 0).eye.distanceTo(bare);
        expect(Math.abs(now.up - was.up), JSON.stringify({ i, k, x, z })).toBeLessThan(went * 2.8 + 1e-6);
        if (now.up > 1) lifted++;
        was = now;
      }
    }
    expect(lifted).toBeGreaterThan(500);
  });
  it("from the train's roof back to the city and there again it flies over the ground; planted: straight, it went under it", () => {
    let [low, under, most] = [Infinity, 0, 0];
    for (let s = 0; s < RAIL_LONG; s += RAIL_LONG / 12) {
      const p = rail(s);
      const seat = new THREE.Vector3(p.x, p.y + 9.4, p.z); // train.ts, `seat`
      for (const v of views) {
        const city = placed(v).eye;
        for (const [a, z] of [[seat, city], [city, seat]]) {
          expect(flight(a, z, 0).distanceTo(a)).toBeLessThan(1e-9);
          expect(flight(a, z, 1).distanceTo(z)).toBeLessThan(1e-9);
          let was = a;
          for (let k = 1; k <= 57; k++) {
            const [f, e] = [soft(k / 57), soft((k - 1) / 57)];
            const now = flight(a, z, f);
            if (onIsland(now)) low = Math.min(low, now.y - ground(now.x, now.z));
            // straight on, as it was
            const bare = (x: number) => a.y + (z.y - a.y) * x;
            const turn = Math.atan2(z.x, z.z) - Math.atan2(a.x, a.z);
            const over = (x: number) => (Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) / Math.PI) * 34 * Math.sin(x * Math.PI) ** 2;
            if (onIsland(now)) under = Math.max(under, ground(now.x, now.z) - bare(f) - over(f));
            const own = Math.abs(bare(f) + over(f) - bare(e) - over(e));
            most = Math.max(most, (Math.abs(now.y - was.y) - own) / Math.max(1e-6, Math.hypot(now.x - was.x, now.z - was.z)));
            was = now;
          }
        }
      }
    }
    expect(low).toBeGreaterThan(OVER - 0.8);
    expect(most).toBeLessThan(1.8);
    expect(under).toBeGreaterThan(3);
  });
  it("and it is let go of little by little as a building comes up by itself, not at once", () => {
    expect([0, 0.25, 0.5, 0.75, 1].map(shareOf)).toEqual([1, 1, 1, 0.5, 0]);
    const v = views.find((x) => placed(x).up > 20)!;
    let was = placed(v).mid.y;
    for (let mix = 0; mix <= 1; mix += 1 / 45) {
      const now = placed(v, shareOf(mix)).mid.y; // 45 pictures: three quarters of a second
      expect(was - now).toBeLessThan((placed(v).up * 2.01) / 45);
      was = now;
    }
    expect(placed(v, shareOf(1)).mid.y).toBeCloseTo(v.at.y, 9);
  });
});

describe("the hand on High Skerry and Lavahold", () => {
  /** how much of a turn by the hand is still to come after a seventh of a second */
  const left = (rig: Rig | DeepRig, pace: number) => {
    rig.goal.yaw += 0.66;
    rig.pace = pace;
    for (let i = 0; i < 9; i++) rig.step(1 / 60, false);
    return (rig.goal.yaw - rig.now.yaw) / 0.66;
  };
  it("is followed as soon as in the cities whose eye goes a share of the way with every picture; planted: with their number, it wasn't", () => {
    const others = Math.exp((-PACE.hand * 9) / 60);
    const at = { at: new THREE.Vector3(0, 40, 0), far: 300, yaw: 0, pitch: 0.8 };
    for (const make of [() => new Rig(at), () => new DeepRig(at)]) {
      expect(left(make(), SPRING)).toBeLessThan(others * 1.05);
      expect(left(make(), PACE.hand)).toBeGreaterThan(others * 2);
    }
  });
});
