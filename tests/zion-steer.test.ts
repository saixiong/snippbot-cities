/**
 * Zionnel's eye under a hand (src/zion/page/steer.ts), on the real canyon: it never stands in rock, bone, cloth or a house,
 * never jumps, never goes nearer for a drag, and what is pressed becomes the middle. Audit r49, A1, A4, A15.
 */
import { describe, expect, it } from "vitest";
import { PACE, TURN } from "../src/controls";
import type { P3 } from "../src/zion/base";
import { homeView, opened } from "../src/zion/clearview";
import { HOMES } from "../src/zion/homes";
import { LOWEST, nearBy, open, sees } from "../src/zion/page/air";
import { eyeOf, Steer } from "../src/zion/page/steer";
import { toRock } from "../src/zion/plan";
import { homesOf } from "../src/zion/rooms/index";
import { Rig, sizeOf, viewOf, type View } from "../src/zion/rooms/move";
import { shapeOf } from "../src/zion/rooms/shape";

const screen = { fov: () => 38, tall: () => 800 };
const FREE = { open: () => true, sees: () => true };
const seenFrom = (r: Rig): P3 => eyeOf([r.ax.x, r.ay.x, r.az.x], r.far.x * (1 - r.short), r.yaw.x, r.pitch.x);
const start = (v: View, air: ConstructorParameters<typeof Steer>[1] = { open, sees }) => {
  const rig = new Rig(v);
  const steer = new Steer(rig, air, screen);
  steer.flown(true);
  return { rig, steer };
};
/** Every so many homes that show from outside, from their own view and from further off. */
const views = (every: number) =>
  HOMES.filter((h, i) => i % every === 0 && !opened(shapeOf(h))).flatMap((h) => {
    const sh = shapeOf(h);
    const v = homeView(h, sh, viewOf(sh, "exterior", 38));
    return [v, { ...v, far: v.far * 2.5 }].filter((w) => open(eyeOf(w.aim, w.far, w.yaw, w.pitch))).map((w) => ({ id: h.id, v: w }));
  });
const deg = (x: number) => (x * 180) / Math.PI;

describe("the eye under a hand", () => {
  /** All the way round, a little further and back again, by a hand that goes up and down by a pixel; every picture is looked at.
   * The hand goes 15 steps a second, however many pictures there are meanwhile. */
  const round = (v: View, air?: ConstructorParameters<typeof Steer>[1], plant?: (rig: Rig, i: number) => void, fps = 60) => {
    const { rig, steer } = start(v, air);
    const clear = air?.open ?? open;
    const o = { pictures: 0, shut: 0, longest: 0, jump: 0, tilt: 0, rose: 0, near: 0, needless: 0, slow: 0, back: 0 };
    let [e, pitch, run] = [seenFrom(rig), rig.pitch.x, 0];
    const look = () => {
      const now = seenFrom(rig);
      o.pictures++;
      // from one picture to the next, against how far off what one looks at is: the eye, wherever it goes, and the look
      o.jump = Math.max(o.jump, Math.hypot(...now.map((x, k) => x - e[k])) / rig.far.x);
      o.tilt = Math.max(o.tilt, deg(Math.abs(rig.pitch.x - pitch)));
      o.rose = Math.max(o.rose, deg(rig.pitch.x - v.pitch));
      run = clear(now, 0.3) ? 0 : run + 1;
      if (run) o.shut++;
      o.longest = Math.max(o.longest, run);
      [e, pitch] = [now, rig.pitch.x];
    };
    let [time, drawn] = [0, 0];
    const rest = (seconds: number) => {
      for (time += seconds; drawn < Math.floor(time * fps + 1e-6); drawn++) {
        const short = rig.short;
        rig.step(1 / fps);
        steer.tick(false, 1 / fps);
        if (rig.short > 0.001) o.near++;
        // nearer only where no way of looking down is free from as far off
        if (rig.short > short + 1e-9)
          for (let q = Math.min(rig.pitch.x, rig.pitch.to); q < 1.35; q += 0.02)
            if (clear(eyeOf([rig.ax.x, rig.ay.x, rig.az.x], rig.far.x, rig.yaw.x, q))) {
              o.needless++;
              break;
            }
        look();
      }
    };
    for (let i = 0; i < 112; i++) {
      const t0 = performance.now();
      steer.turn((i < 104 ? -11.9 : 11.9) * TURN, 0, PACE.hand);
      steer.move(0, i % 2 ? 1 : -1, PACE.hand);
      o.slow = Math.max(o.slow, performance.now() - t0);
      plant?.(rig, i);
      rest(1 / 15);
    }
    rest(1);
    o.back = Math.hypot(...seenFrom(rig).map((x, k) => x - eyeOf(v.aim, v.far, v.yaw, v.pitch)[k])) / v.far;
    return o;
  };

  it("turned all the way round by a hand that trembles: out in the open, without a jump of any kind, and back where it began", () => {
    const from = views(25);
    expect(from.length).toBeGreaterThan(30);
    const all = from.map(({ v }) => round(v));
    const most = (k: keyof (typeof all)[0]) => Math.max(...all.map((o) => o[k]));
    const sum = (k: keyof (typeof all)[0]) => all.reduce((n, o) => n + o[k], 0);
    console.log({ views: from.length, pictures: sum("pictures"), shut: sum("shut"), longest: most("longest"), jump: most("jump"), tilt: most("tilt"), rose: most("rose"), near: sum("near"), back: most("back"), slow: most("slow") });
    // it does rise over rocks on the way: else nothing was tried
    expect(most("rose")).toBeGreaterThan(15);
    // The turn itself is 0.065 of the distance, the way up or down at most 0.048 a picture, coming nearer 0.06.
    expect(most("jump")).toBeLessThan(0.15);
    expect(most("tilt")).toBeLessThan(3);
    // Coming down again it may brush a branch or a deck for a moment, never to stay in it.
    expect(sum("shut") / sum("pictures")).toBeLessThan(0.003);
    expect(most("longest")).toBeLessThanOrEqual(6); // a tenth of a second
    expect(sum("needless")).toBe(0);
    expect(sum("near") / sum("pictures")).toBeLessThan(0.01);
    expect(all.filter((o) => o.back > 0.02)).toEqual([]);
  });

  it("is out of what is in the way within a tenth of a second, and back where it began, at 20, 60 and 120 pictures a second; at 10 it takes longer and doesn't leap", () => {
    const at = [[20, 25], [60, 50], [120, 50], [10, 25]].map(([fps, every]) => {
      const all = views(every).map(({ v }) => round(v, undefined, undefined, fps));
      const most = (k: keyof (typeof all)[0]) => Math.max(...all.map((o) => o[k]));
      const sum = (k: keyof (typeof all)[0]) => all.reduce((n, o) => n + o[k], 0) / fps;
      return { fps, longest: most("longest") / fps, shut: sum("shut"), near: sum("near"), tilt: most("tilt") * fps, once: most("tilt"), back: most("back"), rose: most("rose") };
    });
    console.log(at);
    // no picture tilts by more than one at 20 a second does, however long it took: 15.8 degrees before
    const slow = at.pop()!;
    expect(slow.once).toBeLessThanOrEqual(at[0].once + 0.01);
    expect(slow.once).toBeLessThan(10.8); // the browser's check: in any picture
    // (so it is out of a rock only after four pictures: slower than it should be, but never thrown about)
    expect(slow.longest).toBeLessThanOrEqual(0.4 + 1e-9);
    expect(slow.back).toBeLessThan(0.02);
    for (const o of at) {
      expect(o.longest).toBeLessThanOrEqual(0.1 + 1e-9);
      expect(o.back).toBeLessThan(0.02);
      // up or down as fast, whatever the pictures
      expect(Math.abs(o.tilt / at[1].tilt - 1)).toBeLessThan(0.02);
    }
  });

  it("under a roof of rock that no way of looking down is out of, the eye comes nearer until it is, and back again after it", () => {
    const v: View = { aim: [0, 175, 0], far: 100, yaw: 0, pitch: 0.4 };
    /** a quarter of the way round the rock comes as near as this from everywhere over one; elsewhere all is open */
    const roof = (near: number, over = -9) => ({
      open: (e: P3, room = 1) => {
        const [x, y, z] = [e[0] - v.aim[0], e[1] - v.aim[1], e[2] - v.aim[2]];
        return Math.hypot(x, y, z) < near - room || Math.atan2(x, z) < 1 || Math.atan2(x, z) > 2.5 || Math.asin(y / Math.hypot(x, y, z)) > over;
      },
      sees: () => true,
    });
    const under = round(v, roof(72, 9));
    // the same with a way out 0.3 further up: the eye takes that, and comes no nearer
    const beside = round(v, roof(72, 0.7));
    console.log({ under, beside });
    expect(under.near).toBeGreaterThan(30);
    expect(under.longest).toBeLessThanOrEqual(6);
    expect(under.needless).toBe(0);
    expect(beside.near).toBe(0);
    expect(beside.longest).toBeLessThanOrEqual(6);
    for (const o of [under, beside]) expect(o.back).toBeLessThan(0.02);
  });

  it("planted: a leap of the middle, and a turn that forgets where it began, are both found", () => {
    const { v } = views(25)[3];
    expect(round(v, undefined, (rig, i) => i === 50 && ((rig.ay.x += v.far * 0.3), (rig.ay.to += v.far * 0.3))).jump).toBeGreaterThan(0.15);
    expect(round(v, undefined, (rig, i) => i === 50 && ((rig.ay.x += v.far * 0.05), (rig.ay.to += v.far * 0.05))).back).toBeGreaterThan(0.02);
  });

  it("planted: without the rule the same turns take the eye into rock", () => {
    let shut = 0;
    for (const { v } of views(25)) {
      const { rig, steer } = start(v, FREE);
      for (let i = 0; i < 104; i++) {
        steer.turn(-11.9 * TURN, 0, PACE.hand);
        if (!open(seenFrom(rig), 0.3)) shut++;
      }
    }
    expect(shut).toBeGreaterThan(200);
  });

  /** How many pixels the picture is to the side of a view and above it, straight across the screen. */
  const across = (v: View, rig: Rig) => {
    const unit = (2 * v.far * Math.tan((38 * Math.PI) / 360)) / 800;
    const by = [rig.ax.x - v.aim[0], rig.ay.x - v.aim[1], rig.az.x - v.aim[2]];
    return [(by[0] * Math.cos(v.yaw) - by[2] * Math.sin(v.yaw)) / unit, by[1] / unit / Math.cos(v.pitch)] as const;
  };

  it("a drag moves the picture straight across: never nearer, never into anything, and back again", () => {
    let [shut, longest, looked, went, over, steepest] = [0, 0, 0, 0, 0, 0];
    for (const { v } of views(25)) {
      for (const [dx, dy] of [[0, 60], [0, -60], [120, 0], [-120, 0], [80, -80]]) {
        const { rig, steer } = start(v);
        let run = 0;
        for (let i = 0; i < 6 * 7; i++) {
          const [a, e] = [[rig.ax.x, rig.ay.x, rig.az.x] as P3, seenFrom(rig)];
          // each step of the hand, and the six pictures after it
          if (i % 7 === 0) steer.move(dx, dy, PACE.hand);
          else {
            rig.step(1 / 60);
            steer.tick();
          }
          const [a1, e1] = [[rig.ax.x, rig.ay.x, rig.az.x] as P3, seenFrom(rig)];
          const by = e1.map((x, k) => x - e[k]);
          const way = a.map((x, k) => (x - e[k]) / rig.far.x);
          // eye and middle go together, square to the way one looks
          expect(Math.abs(by[0] * way[0] + by[1] * way[1] + by[2] * way[2])).toBeLessThan(1e-6);
          expect(Math.hypot(...a1.map((x, k) => x - a[k] - by[k]))).toBeLessThan(1e-6);
          went += Math.hypot(...by);
          run = open(e1, 0.3) ? 0 : run + 1;
          looked++;
          if (run) shut++;
          longest = Math.max(longest, run);
          // over what is in the way with the pictures: never the whole height at once
          steepest = Math.max(steepest, dy ? 0 : Math.abs(by[1]) / rig.far.x);
          if (dx && !dy && by[1] > 0) over++;
        }
        expect(rig.pitch.x).toBeCloseTo(v.pitch, 9);
        expect(rig.yaw.x).toBeCloseTo(v.yaw, 9);
      }
    }
    expect(went).toBeGreaterThan(1000);
    // nothing but a cloth or the edge of a deck, which it is past in a moment (steer.ts, MOMENT: five pictures)
    expect(longest).toBeLessThanOrEqual(5);
    expect(shut / looked).toBeLessThan(0.001);
    expect(over).toBeGreaterThan(20);
    expect(steepest).toBeLessThanOrEqual(0.02 + 1e-9);
  });

  it("a pixel to the side beside a rock moves the picture up by no more than that asks for, and the way to the side is kept", () => {
    const v: View = { aim: [0, 175, 0], far: 100, yaw: 0, pitch: 0.4 };
    const e = eyeOf(v.aim, v.far, v.yaw, v.pitch);
    // a wall to the right, 40 high: 465 pixels
    const wall = (gap: number, high = 40) => ({ open: (p: P3) => p[0] < gap || p[1] > e[1] + high * Math.cos(v.pitch), sees: () => true });
    const run = (gap: number, high: number, hand: number[], rest: number, again = -1) => {
      const { rig, steer } = start(v, wall(gap, high));
      let [up, y, top] = [0, 0, 0];
      const at: number[][] = [];
      for (const [i, dx] of [...hand, ...Array(rest).fill(0)].entries()) {
        if (i === again) steer.grip();
        if (dx) steer.move(-dx, 0, PACE.hand);
        rig.step(1 / 60);
        steer.tick();
        const now = across(v, rig);
        up = Math.max(up, Math.abs(now[1] - y));
        y = now[1];
        top = Math.max(top, y);
        at.push([...now]);
      }
      return { up, top, at, end: at[at.length - 1] };
    };
    // one pixel, and nothing more
    const one = run(0.05, 40, [1], 120);
    // a pixel a picture: up by so much for each, over it, and after the hand
    const slow = run(0.3, 40, Array(400).fill(1), 0);
    // over it half way, and back
    const back = [0.3, 5].map((gap) => run(gap, 40, [...Array(20).fill(10), ...Array(20).fill(-10)], 120));
    // over it, and back
    const far = run(5, 40, [...Array(60).fill(10), ...Array(30).fill(0), ...Array(60).fill(-10)], 240);
    // what is higher than one goes over: the picture stays before it until the hand is back, as in High Skerry; who lets go and
    // takes hold of it again begins from what one sees
    const there = [...Array(20).fill(10), ...Array(20).fill(-10)];
    const high = run(0.3, 400, there, 0);
    const anew = run(0.3, 400, there, 0, 20);
    console.log({ one: [one.top, one.up], slow: [slow.up, ...slow.end], back: back.map((o) => [o.top, ...o.end]), far: [far.at[89], far.end], high: [high.top, high.end[0], anew.end[0]] });
    expect(one.top).toBeLessThanOrEqual(2.51);
    expect(slow.up).toBeLessThanOrEqual(2.51);
    expect(slow.end[0]).toBeCloseTo(400, 0);
    expect(slow.end[1]).toBeCloseTo(465, 0);
    for (const o of [...back, far]) expect(Math.hypot(...o.end)).toBeLessThan(0.01);
    expect(back[0].top).toBeGreaterThan(200);
    expect(far.at[89][0]).toBeCloseTo(600, 0);
    expect(high.top).toBe(0);
    expect(Math.abs(high.end[0])).toBeLessThan(0.01);
    expect(anew.end[0]).toBeLessThan(-190);
  });

  it("back over a rock that leans out on its other side goes the way one came, without bobbing between two steps of the hand", () => {
    const v: View = { aim: [0, 175, 0], far: 100, yaw: 0, pitch: 0.4 };
    const e = eyeOf(v.aim, v.far, v.yaw, v.pitch);
    // 20 high at 5 to the right, and from its top a slab of rock reaches out over the other side, 40 far and 15 thick; after a gap,
    // through which it could sink between two steps, a pillar as high
    const top = e[1] + 20;
    const rock = { open: ([x, y]: P3) => y > top || !(between(x, 5, 30) || (between(x, 5, 60) && y > top - 15) || between(x, 75, 80)), sees: () => true };
    const between = (x: number, a: number, b: number) => x > a && x < b;
    const { rig, steer } = start(v, rock);
    let [most, turns, was, dir] = [0, 0, 0, 0];
    const go = (dx: number, pictures: number) => {
      for (let i = 0; i < pictures; i++) {
        if (dx && !i) steer.move(-dx, 0, PACE.hand);
        rig.step(1 / 60);
        steer.tick();
        const y = across(v, rig)[1];
        most = Math.max(most, y);
        const d = Math.abs(y - was) > 1e-6 ? Math.sign(y - was) : 0;
        if (d && dir && d !== dir) turns++;
        [was, dir] = [y, d || dir];
      }
    };
    for (let i = 0; i < 90; i++) go(12, 3); // to 1080 pixels, past the pillar (80 is 929)
    go(0, 120);
    const past = across(v, rig);
    for (let i = 0; i < 90; i++) go(-12, 3);
    go(0, 240);
    const back = across(v, rig);
    console.log({ past, back, most, turns });
    expect(past[0]).toBeCloseTo(1080, 0);
    expect(past[1]).toBeCloseTo(0, 6);
    expect(most).toBeGreaterThan(200);
    expect(Math.hypot(...back)).toBeLessThan(0.01);
    // up, down, up again and down: three turns
    expect(turns).toBeLessThanOrEqual(3);
  });

  it("over the same rock with two fingers, on from a key, and at once with less motion asked for", () => {
    const v: View = { aim: [0, 175, 0], far: 100, yaw: 0, pitch: 0.4 };
    const top = eyeOf(v.aim, v.far, v.yaw, v.pitch)[1] + 20 * Math.cos(v.pitch);
    const wall = { open: (p: P3) => p[0] < 5 || p[0] > 30 || p[1] > top, sees: () => true };
    const picture = (rig: Rig, steer: Steer, calm = false) => (rig.step(1 / 60), steer.tick(calm));
    // two fingers go apart and together again by a little all the while
    const two = start(v, wall);
    for (let i = 0; i < 80; i++) {
      two.steer.zoom(i % 2 ? 1.01 : 1 / 1.01, PACE.hand);
      two.steer.move(i < 40 ? -5 : 5, 0, PACE.hand);
      picture(two.rig, two.steer);
      if (i === 39) expect(across(v, two.rig)[1]).toBeGreaterThan(100);
    }
    for (let i = 0; i < 120; i++) picture(two.rig, two.steer);
    const back = across(v, two.rig);
    console.log({ back, far: two.rig.far.x });
    expect(back[1]).toBeCloseTo(0, 6);
    // (a pixel is a little more or less of the canyon by how far off one is then)
    expect(Math.abs(back[0])).toBeLessThan(10);
    // a hand takes it from a key half way up: from where one sees it, neither up nor down
    const key = start(v, wall);
    key.steer.move(-70, 0, PACE.keys);
    for (let i = 0; i < 8; i++) picture(key.rig, key.steer);
    const half = across(v, key.rig)[1];
    expect(half).toBeGreaterThan(20);
    expect(half).toBeLessThan(200);
    key.steer.move(40, 0, PACE.hand);
    for (let i = 0; i < 120; i++) picture(key.rig, key.steer);
    expect(across(v, key.rig)[1]).toBeCloseTo(half, 6);
    const calm = start(v, wall);
    calm.steer.move(-200, 0, PACE.hand);
    picture(calm.rig, calm.steer, true);
    expect(across(v, calm.rig)[0]).toBeCloseTo(200, 6);
    const up = across(v, calm.rig)[1];
    expect(up).toBeGreaterThan(220);
    picture(calm.rig, calm.steer, true);
    expect(across(v, calm.rig)[1]).toBe(up);
    calm.steer.move(200, 0, PACE.hand);
    picture(calm.rig, calm.steer, true);
    expect(Math.hypot(...across(v, calm.rig))).toBeLessThan(1e-6);
  });

  it("where a rock or a key has lifted it the next hand begins from what one sees: up stays up, and there and back is back", () => {
    const v: View = { aim: [0, 175, 0], far: 100, yaw: 0, pitch: 0.4 };
    const top = eyeOf(v.aim, v.far, v.yaw, v.pitch)[1] + 20;
    const unit = (2 * v.far * Math.tan((38 * Math.PI) / 360)) / 800;
    const wall = { open: (p: P3) => p[0] < 5 || p[0] > 30 || p[1] > top, sees: () => true };
    /** what the last act did: so many pixels to the side, up or down, and in all */
    const make = () => {
      const { rig, steer } = start(v, wall);
      const rest = (n = 900) => {
        for (let i = 0; i < n; i++) rig.step(1 / 60), steer.tick();
        return seenFrom(rig);
      };
      const hand = (...ways: (readonly [number, number, number])[]) => {
        const a = seenFrom(rig);
        steer.grip();
        for (const [dx, dy, n] of ways) for (let i = 0; i < n; i++) steer.move(dx, dy, PACE.hand), rest(3);
        const z = rest();
        return { side: (z[0] - a[0]) / unit, up: (z[1] - a[1]) / unit / Math.cos(rig.pitch.x), all: apart(z, a) / unit };
      };
      return { steer, rest, hand };
    };
    const apart = (a: P3, b: P3) => Math.hypot(...a.map((x, i) => x - b[i]));
    const over = [-12, 0, 20] as const;
    // up from its top, by a new hand, by the same one after a rest, and by one that slips
    const a = make();
    expect(a.hand(over).up).toBeGreaterThan(200);
    const up = a.hand([0, 10, 10]);
    const down = a.hand([0, -10, 10]);
    const b = make();
    b.steer.grip();
    for (let i = 0; i < 20; i++) b.steer.move(-12, 0, PACE.hand), b.rest(3);
    const [low, z] = [b.rest(), (b.steer.move(1, 3, PACE.hand), b.steer.move(0, 97, PACE.hand), b.rest())];
    // before its top, where the hand is ahead of it: a new one doesn't take it on to the side
    const c = make();
    c.hand([-12, 0, 10]);
    const before = c.hand([0, 10, 10]);
    console.log({ up, down, same: (z[1] - low[1]) / unit / Math.cos(v.pitch), before });
    for (const o of [up, before]) {
      expect(o.up).toBeCloseTo(100, 0);
      expect(Math.abs(o.side)).toBeLessThan(1);
    }
    expect(down.up).toBeCloseTo(-100, 0);
    expect((z[1] - low[1]) / unit / Math.cos(v.pitch)).toBeCloseTo(100, 0);
    // a key lifts it, one looks from higher or goes up, and a hand goes away and back
    const back = [[12, 0, 30], [-12, 0, 30]] as const;
    const acts = { none: () => {}, higher: (s: Steer) => s.turn(0, 0.3, PACE.keys), up: (s: Steer) => s.move(0, 70, PACE.keys), hand: (s: Steer) => s.turn(0, 0.3, PACE.hand) };
    for (const [name, act] of Object.entries(acts)) {
      const k = make();
      k.steer.move(-70, 0, PACE.keys);
      k.rest();
      act(k.steer);
      k.rest();
      expect(k.hand(...back).all, name).toBeLessThan(1);
    }
    // the next key as well: it goes to the side from where the last one had put it
    const k = make();
    k.steer.move(-70, 0, PACE.keys);
    k.rest();
    k.steer.move(0, 70, PACE.keys);
    const high = k.rest()[1];
    k.steer.move(-7, 0, PACE.keys);
    expect(k.rest()[1]).toBeCloseTo(high, 3);
    // a key that is still on its way up when the hand takes hold
    for (const n of [4, 10, 20]) {
      const k = make();
      k.steer.move(-70, 0, PACE.keys);
      k.rest();
      k.steer.move(0, 70, PACE.keys);
      k.rest(n);
      expect(k.hand(...back).all, `${n}`).toBeLessThan(1);
    }
    // however the hand up begins: slantwise, by a slip right at the edge, or round a corner without a stop
    for (const [far, first] of [[240, [2, 2]], [240, [3, 2]], [240, [-5, 0]]] as const)
      for (const stop of [true, false]) {
        const c = make();
        c.steer.grip();
        for (let i = 0; i < far / 4; i++) c.steer.move(-4, 0, PACE.hand), c.rest(3);
        const from = c.rest(stop ? 300 : 3)[1];
        expect(from).toBeGreaterThan(top - 0.5);
        if (stop) c.steer.grip();
        c.steer.move(first[0], first[1], PACE.hand);
        for (let i = 0; i < 32; i++) c.steer.move(i % 5 ? 0 : 1, 3, PACE.hand), c.rest(3);
        expect((c.rest()[1] - from) / unit / Math.cos(v.pitch) - first[1], `${far} ${first} ${stop}`).toBeCloseTo(96, 0);
      }
    // before a rock with no way over it a hand that turns upwards has nothing left to make up for
    const shut = start(v, { open: (p: P3) => p[0] < 5 || p[0] > 30, sees: () => true });
    const goes = (dx: number, dy: number, n: number) => {
      for (let i = 0; i < n; i++) shut.steer.move(dx, dy, PACE.hand), shut.rig.step(1 / 60), shut.steer.tick();
      for (let i = 0; i < 300; i++) shut.rig.step(1 / 60), shut.steer.tick();
      return seenFrom(shut.rig);
    };
    shut.steer.grip();
    const x5 = goes(-10, 0, 50)[0];
    expect(x5).toBeGreaterThan(4);
    const x6 = goes(0, 3, 10);
    expect(x6[0]).toBeCloseTo(x5, 3);
    expect((x5 - goes(10, 0, 10)[0]) / unit).toBeCloseTo(100, 0);
    // a hand that goes to the side in nudges, with a rest after each, comes down behind it too
    const slow = make();
    slow.steer.grip();
    for (let i = 0; i < 150; i++) slow.steer.move(-4, 0, PACE.hand), slow.rest(30);
    expect(slow.rest()[0]).toBeGreaterThan(31);
    expect(slow.rest()[1]).toBeCloseTo(top - 20, 3);
    // a cloth across the way up: a slow hand gets through it too, and one that goes up in the middle of it gets out of it first,
    // and neither looks from higher nor comes nearer for it
    for (const thick of [0.4, 1.5, 3]) {
      const cloth = { open: (p: P3) => wall.open(p) && Math.abs(p[1] - (top - 8)) > thick, sees: () => true };
      const m = start(v, cloth);
      const inside = () => !!(m.steer as unknown as { through: unknown }).through;
      const tick = (n: number, hand = false) => {
        for (let i = 0; i < n; i++) hand && m.steer.move(-4, 0, PACE.hand), m.rig.step(1 / 240), m.steer.tick();
      };
      m.steer.grip();
      for (let i = 0; i < 60 && !inside(); i++) tick(1, true);
      expect(inside(), `${thick}`).toBe(thick > 1);
      if (inside()) {
        const y = seenFrom(m.rig)[1];
        m.steer.grip();
        m.steer.move(1, 9, PACE.hand);
        tick(1000);
        expect(inside()).toBe(false);
        expect(seenFrom(m.rig)[1]).toBeGreaterThan(y);
      } else {
        tick(1000);
        expect(seenFrom(m.rig)[1], `${thick}`).toBeGreaterThan(top - 0.1);
      }
      expect(cloth.open(seenFrom(m.rig)), `${thick}`).toBe(true);
      expect([m.rig.pitch.x, m.rig.far.x, m.rig.short]).toEqual([v.pitch, v.far, 0]);
    }
    // and still it comes down behind what it went over
    const d = make();
    d.hand(over);
    expect(d.hand([-12, 0, 40]).up).toBeLessThan(-200);
  });

  it("a move to the side is over a rock, and after the hand, by the same moment at 20, 60 and 120 pictures a second", () => {
    const v: View = { aim: [0, 175, 0], far: 100, yaw: 0, pitch: 0.4 };
    const ways = [20, 60, 120].map((fps) => {
      const { rig, steer } = start(v, { open: (p) => p[0] < 1 || p[1] > eyeOf(v.aim, v.far, v.yaw, v.pitch)[1] + 15, sees: () => true });
      const seen: number[][] = [];
      for (let i = 0; i < fps; i++) {
        if (i % (fps / 20) === 0 && i < fps / 2) steer.move(-20, 0, PACE.hand);
        rig.step(1 / fps);
        steer.tick(false, 1 / fps);
        if (i % (fps / 20) === fps / 20 - 1) seen.push([...across(v, rig)]);
      }
      return seen;
    });
    const apart = ways.map((w) => Math.max(...w.map((p, i) => Math.hypot(p[0] - ways[1][i][0], p[1] - ways[1][i][1]))));
    console.log({ apart, end: ways.map((w) => w[w.length - 1]) });
    for (const w of ways) expect(w[w.length - 1][0]).toBeCloseTo(200, 0);
    // a picture earlier or later over the edge: by no more than goes in one of the longest pictures
    expect(Math.max(...apart)).toBeLessThan((1.2 * v.far) / 20 / ((2 * v.far * Math.tan((38 * Math.PI) / 360)) / 800));
  });

  it("on a busy computer, where one picture takes 40 and the next 900 thousandths of a second, one still ends where one began", () => {
    let seed = 7;
    const luck = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const o = { ways: 0, over: 0, off: 0, leap: 0, tilt: 0 };
    for (const { v } of views(24))
      for (const dir of [1, -1]) {
        const { rig, steer } = start(v);
        let [t, hand, top, was] = [0, 0, 0, across(v, rig)];
        steer.grip();
        while (t < 16) {
          const long = luck() < 0.1 ? 0.3 + 0.6 * luck() : 0.04 + 0.16 * luck();
          t += long;
          let by = 0;
          for (; hand < 136 && hand * 0.05 <= t; hand++) {
            const dx = (hand < 40 || hand >= 108 ? 11.9 : -11.9) * dir;
            steer.move(dx, hand % 2 ? -1 : 1, PACE.hand);
            by -= dx;
          }
          // (the page makes up for a tenth of a second in one picture at most)
          rig.step(Math.min(0.1, long));
          steer.tick(false, Math.min(0.1, long));
          const now = across(v, rig);
          // what the picture does by itself: more to the side than the hand's own way, and up or down
          const side = now[0] - was[0];
          const own = Math.hypot(side - Math.sign(by) * Math.min(Math.abs(by), Math.max(0, side * Math.sign(by))), now[1] - was[1]);
          o.leap = Math.max(o.leap, own / Math.max(1, Math.min(3, long * 60)));
          o.tilt = Math.max(o.tilt, deg(Math.abs(rig.pitch.x - v.pitch)));
          top = Math.max(top, now[1]);
          was = now;
        }
        o.ways++;
        if (top > 20) o.over++;
        o.off = Math.max(o.off, Math.hypot(...was));
      }
    console.log(o);
    expect(o.over).toBeGreaterThan(5); // (else nothing was in the way and nothing was tried)
    expect(o.off).toBeLessThan(2); // (what the up and down of the hand may leave)
    expect(o.leap).toBeLessThan(30); // (the browser check's own limit)
    expect(o.tilt).toBeLessThan(0.5);
  });

  it("past the canyon's own rocks and back one is where one was, and out of them on the way but for a cloth or a deck", () => {
    const o = { ways: 0, met: 0, over: 0, longest: 0, shut: 0, pictures: 0, off: 0, still: 0, up: 0 };
    for (const { v } of views(24))
      for (const dir of [1, -1]) {
        const { rig, steer } = start(v);
        let [run, top, asked, was] = [0, 0, 0, across(v, rig)];
        const go = (dx: number) => {
          if (dx) steer.move(-dx, 0, PACE.hand);
          asked += dx;
          rig.step(1 / 60);
          steer.tick();
          run = open(seenFrom(rig), 0.3) ? 0 : run + 1;
          o.pictures++;
          if (run) o.shut++;
          o.longest = Math.max(o.longest, run);
          const now = across(v, rig);
          o.up = Math.max(o.up, Math.abs(now[1] - was[1]));
          top = Math.max(top, now[1]);
          const by = Math.hypot(now[0] - was[0], now[1] - was[1]);
          was = now;
          return by;
        };
        for (let i = 0; i < 40; i++) go(dir * 15);
        for (let i = 0; i < 240; i++) go(0);
        const behind = Math.abs(asked - was[0]);
        for (let i = 0; i < 40; i++) go(-dir * 15);
        for (let i = 0; i < 240; i++) go(0);
        o.ways++;
        if (top < 1 && behind < 5) continue;
        o.met++;
        o.off = Math.max(o.off, Math.hypot(...was));
        if (behind > 5) continue;
        o.over++;
        if (go(0) > 1e-6) o.still++;
      }
    console.log(o);
    expect(o.met).toBeGreaterThan(8);
    // nearly all of them are gone over; a roof of rock that leans far out isn't
    expect(o.over / o.met).toBeGreaterThan(0.75);
    expect(o.off).toBeLessThan(1);
    expect(o.still).toBe(0);
    expect(o.longest).toBeLessThanOrEqual(6);
    expect(o.shut / o.pictures).toBeLessThan(0.001);
    expect(o.up).toBeLessThanOrEqual(23.3);
  });

  it("no picture leaps on a way to the side, also up and to the side at once and on a computer that takes long for one", () => {
    // as the browser's check measures it: 12 pixels of the hand every 45 thousandths of a second, up and down by one on it, and
    // how far the picture goes for each sixtieth of a second that it took, three at most
    const ways = [60, 20, 14, 10].map((fps) => {
      const o = { fps, most: 0, over: 0, off: 0, tilt: 0, unrest: 0 };
      for (const { v } of views(24))
        for (const dir of [1, -1]) {
          const { rig, steer } = start(v);
          let [was, hand] = [across(v, rig), 0];
          // (until it stands still: a slow computer takes longer to get back)
          for (let i = 0, still = 0; still < fps && i < 20 * fps; i++) {
            for (; hand < 80 && hand * 0.045 <= i / fps; hand++) steer.move((hand < 40 ? -11.9 : 11.9) * dir, hand % 2 ? -1 : 1, PACE.hand);
            rig.step(1 / fps);
            steer.tick(false, 1 / fps);
            const now = across(v, rig);
            o.most = Math.max(o.most, Math.hypot(now[0] - was[0], now[1] - was[1]) / Math.max(1, Math.min(3, 60 / fps)));
            o.tilt = Math.max(o.tilt, deg(Math.abs(rig.pitch.x - v.pitch)));
            if (i === 20 * fps - 1) o.unrest++;
            if (now[1] > 20) o.over++;
            still = hand < 80 || Math.hypot(now[0] - was[0], now[1] - was[1]) > 1e-6 ? 0 : still + 1;
            was = now;
          }
          o.off = Math.max(o.off, Math.hypot(...was));
        }
      return o;
    });
    console.log(ways);
    for (const o of ways) {
      expect(o.over).toBeGreaterThan(20);
      expect(o.most).toBeLessThan(36); // (the check's limit is 40)
      expect(o.off).toBeLessThan(4); // (what the up and down of the hand may leave)
      expect(o.tilt).toBeLessThan(0.5);
      expect(o.unrest).toBe(0);
    }
  });

  it("from low between the spires, where one got by the keys: there and back is back, level, whatever stood in the way", () => {
    // as the browser's check does it (scripts/check-city-controls.mjs, `close`): so many arrow keys to the right and down, then
    // shift and down; the hand goes 476 pixels to one side, back, 333 to the other and back again
    const [px, tall, first] = [0.1443, 700, 0.2867];
    const far = (px * tall) / (2 * Math.tan((19 * Math.PI) / 180));
    const yaw = -0.489;
    const [right, up] = [[Math.cos(yaw), 0, -Math.sin(yaw)], [-Math.sin(yaw) * Math.sin(first), Math.cos(first), -Math.cos(yaw) * Math.sin(first)]];
    const e: P3 = [-112.56, 47.69, 89.82];
    const aim = e.map((x, i) => x + [0.4637, 0.1626, -0.871][i] * far + up[i] * 140 * px) as P3;
    const ways = [...Array(40).fill(11.9), ...Array(40).fill(-11.9), ...Array(28).fill(-11.9), ...Array(28).fill(11.9)];
    const try_ = (fps: number, keys: [number, number, number]) => {
      const { rig, steer } = start({ aim, far, yaw, pitch: first } as View);
      const rest = (n: number) => { for (let i = 0; i < n; i++) rig.step(1 / 60), steer.tick(); }; // prettier-ignore
      for (let i = 0; i < Math.abs(keys[0]); i++) steer.move(-70 * Math.sign(keys[0]), 0, PACE.keys), rest(4);
      for (let i = 0; i < keys[1]; i++) steer.move(0, -70, PACE.keys), rest(4);
      for (let i = 0; i < keys[2]; i++) steer.turn(0, -0.15, PACE.keys), rest(4);
      rest(400);
      const [from, pitch, u] = [seenFrom(rig), rig.pitch.x, rig.pitch.x];
      const off = () => {
        const d = seenFrom(rig).map((x, k) => (x - from[k]) / px);
        return [d[0] * right[0] + d[2] * right[2], -d[0] * Math.sin(yaw) * Math.sin(u) + d[1] * Math.cos(u) - d[2] * Math.cos(yaw) * Math.sin(u)];
      };
      const o = { keys: keys.join(" "), fps, top: 0, tilt: 0, leap: 0, off: 0 };
      let [was, hand] = [off(), 0];
      steer.grip();
      for (let i = 0; i < 12 * fps; i++) {
        let by = 0;
        for (; hand < ways.length && hand * 0.045 <= i / fps; hand++) steer.move(ways[hand], hand % 2 ? -1 : 1, PACE.hand), (by += 11.9);
        rig.step(1 / fps);
        steer.tick(false, 1 / fps);
        const now = off();
        o.top = Math.max(o.top, now[1]);
        o.tilt = Math.max(o.tilt, deg(Math.abs(rig.pitch.x - pitch)));
        // (more than the hand, for each sixtieth of a second)
        o.leap = Math.max(o.leap, (Math.hypot(Math.max(0, Math.abs(now[0] - was[0]) - by), now[1] - was[1]) * fps) / 60);
        was = now;
      }
      o.off = Math.hypot(...was);
      return o;
    };
    const all = [60, 20].flatMap((fps) => ([
      [0, 2, 3], [4, 2, 3], // it had looked from lower: a hand that trembled beside a rock tilted the view for good
      [0, 2, 4], [2, 2, 4], // up a rock that leans out, and it stayed up there
      [-3, 2, 2], // turned back in the middle of a deck, it went on from above that
      [3, 3, 2], [9, 0, 3], // back past what it only grazes it looked from higher for a moment
      [-6, 0, 4], [8, 0, 3], [8, 0, 4], [6, 1, 3], [-2, 2, 3], [6, 2, 3], [-1, 3, 4], [5, 3, 3],
    ] as [number, number, number][]).map((keys) => try_(fps, keys))); // prettier-ignore
    expect(all.filter((o) => o.top > 20).length).toBeGreaterThan(20);
    expect(all.filter((o) => o.off > 1 || o.tilt > 0.5 || o.leap > 30)).toEqual([]);
  });

  it("there and back over a rock ends where it began to the pixel, however many steps the hand took; and a thin rock isn't jumped through", () => {
    const v: View = { aim: [0, 175, 0], far: 100, yaw: 0, pitch: 0.4 };
    const e = eyeOf(v.aim, v.far, v.yaw, v.pitch);
    const high = (p: P3) => p[1] > e[1] + 30 * Math.cos(v.pitch);
    const run = (clear: (p: P3) => boolean, dx: number, steps: number, fps: number, every = 1) => {
      const { rig, steer } = start(v, { open: clear, sees: () => true });
      let [top, shut, tilt] = [0, 0, 0];
      for (let i = 0; i < 2 * steps * every + 12 * fps; i++) {
        if (i % every === 0 && i < 2 * steps * every) steer.move((i < steps * every ? -1 : 1) * dx, 0, PACE.hand);
        rig.step(1 / fps);
        steer.tick(false, 1 / fps);
        top = Math.max(top, across(v, rig)[1]);
        if (!clear(seenFrom(rig))) shut++;
        tilt = Math.max(tilt, deg(Math.abs(rig.pitch.x - v.pitch)));
      }
      return { end: Math.hypot(...across(v, rig)), top, shut, tilt };
    };
    // a wall right beside the eye, as high as 350 pixels: every way of whole pixels has to come down again at its end
    const ways: { end: number; top: number }[] = [];
    for (const gap of [0.02, 0.05, 0.3, 1]) for (let dx = 1; dx <= 20; dx++) for (const steps of [20, 33]) ways.push(run((p) => p[0] < gap || high(p), dx, steps, 60));
    const stuck = ways.filter((o) => o.end > 0.5);
    // a pillar 3 wide: over it, never through it, with a quick hand and on a slow computer
    const pillar = (p: P3) => p[0] < 4 || p[0] > 7 || high(p);
    const quick = [[60, 60, 8, 1], [60, 30, 16, 1], [20, 24, 20, 1], [14, 24, 20, 1], [10, 24, 20, 1]].map(([fps, dx, steps, every]) => ({ fps, dx, ...run(pillar, dx, steps, fps, every) }));
    console.log({ ways: ways.length, over: ways.filter((o) => o.top > 100).length, stuck: stuck.length, worst: Math.max(...ways.map((o) => o.end)), quick });
    expect(ways.filter((o) => o.top > 100).length).toBeGreaterThan(60);
    expect(stuck).toEqual([]);
    for (const o of quick) {
      expect(o.top, `${o.fps}`).toBeGreaterThan(300); // (it went over, not through)
      expect(o.shut, `${o.fps}`).toBe(0);
      expect(o.tilt, `${o.fps}`).toBeLessThan(0.01);
      expect(o.end, `${o.fps}`).toBeLessThan(0.5);
    }
  });

  it("the picture stands still for a hand that trembles right against a rock; planted: with nothing owed it goes up and down with it", () => {
    const wall = { open: (e: P3) => e[1] > 300, sees: () => true };
    const unit = (2 * 300 * Math.tan((38 * Math.PI) / 360)) / 800;
    /** how far from the rock it gets, in pixels, by a hand that goes so many down and up again */
    const trembles = (by: number, planted: boolean) => {
      const { rig, steer } = start({ aim: [0, 175, 0], far: 300, yaw: 0, pitch: Math.asin(125.05 / 300) }, wall);
      if (planted) Object.defineProperty(steer, "owed", { get: () => 0, set: () => {} });
      const y = rig.ay.x;
      let most = 0;
      for (let i = 0; i < 100; i++) {
        steer.move(0, i % 2 ? by : -by, PACE.hand);
        most = Math.max(most, Math.abs(rig.ay.x - y) / (unit * Math.cos(rig.pitch.x)));
      }
      return { rig, steer, most };
    };
    const [one, four, one0, four0] = [trembles(1, false), trembles(4, false), trembles(1, true), trembles(4, true)];
    console.log([one, four, one0, four0].map((o) => o.most));
    expect(one.most).toBeLessThan(0.25);
    expect(four.most).toBeLessThan(0.25);
    expect(one0.most).toBeGreaterThan(0.7);
    expect(four0.most).toBeGreaterThan(3);
    // who means to go up goes up, but for the few pixels owed
    const { rig, steer } = one;
    for (let i = 0; i < 30; i++) steer.move(0, -10, PACE.hand);
    const low = rig.ay.x;
    steer.move(0, 60, PACE.hand);
    const up = (rig.ay.x - low) / (unit * Math.cos(rig.pitch.x));
    expect(up).toBeGreaterThan(55.9);
    expect(up).toBeLessThan(56.5);
  });

  it("what a hand couldn't go against a rock isn't taken from the next one, once something else was pressed or the wheel turned", () => {
    const v: View = { aim: [0, 175, 0], far: 300, yaw: 0, pitch: 0.4 };
    const floor = eyeOf(v.aim, v.far, v.yaw, v.pitch)[1] - 0.1;
    const went = (["nothing", "press", "wheel"] as const).map((act) => {
      const { rig, steer } = start(v, { open: (e) => e[1] > floor, sees: () => true });
      for (let i = 0; i < 5; i++) steer.move(0, -10, PACE.hand);
      if (act === "press") steer.aim([0, 200, 0]);
      if (act === "wheel") steer.zoom(1.2, PACE.wheel);
      for (let i = 0; i < 200; i++) {
        rig.step(1 / 60);
        steer.tick();
      }
      const y = rig.ay.x;
      steer.move(0, 4, PACE.hand);
      return ((rig.ay.x - y) * 800) / (2 * rig.far.x * Math.tan((38 * Math.PI) / 360) * Math.cos(rig.pitch.x));
    });
    console.log({ went });
    // against the same rock the few pixels that are owed are made up for first
    expect(went[0]).toBeCloseTo(0, 6);
    expect(went[1]).toBeCloseTo(4, 6);
    expect(went[2]).toBeCloseTo(4, 6);
  });

  it("the picture's middle stays by the canyon", () => {
    const { rig, steer } = start({ aim: [0, 175, 0], far: 500, yaw: 0, pitch: 0.4 }, FREE);
    for (let i = 0; i < 200; i++) steer.move(300, 0, PACE.hand);
    expect(Math.abs(rig.ax.x)).toBeLessThanOrEqual(780.001);
    for (let i = 0; i < 200; i++) steer.move(0, -300, PACE.hand);
    expect(rig.ay.x).toBeGreaterThanOrEqual(19.999);
    for (let i = 0; i < 200; i++) steer.move(0, 300, PACE.hand);
    expect(rig.ay.x).toBeLessThanOrEqual(380.001);
  });

  it("the wheel stops before what is in front of it, and going back looks over what is behind", () => {
    let [shut, stopped] = [0, 0];
    for (const { v } of views(12)) {
      const { rig, steer } = start(v);
      for (const by of [...Array(14).fill(0.8), ...Array(30).fill(1.25)]) {
        steer.zoom(by, PACE.wheel);
        rig.jump({ aim: [rig.ax.to, rig.ay.to, rig.az.to], far: rig.far.to, yaw: rig.yaw.to, pitch: rig.pitch.to });
        if (!open(seenFrom(rig))) shut++;
      }
      if (rig.far.x < 500) stopped++;
      expect(rig.far.x).toBeLessThanOrEqual(1400.001);
    }
    expect(shut).toBe(0);
    expect(stopped).toBeLessThan(3);
  });

  it("nearer is nearer to what the middle shows, not to a point behind it: nothing jumps for that", () => {
    const v: View = { aim: [0, 175, 0], far: 500, yaw: 0.3, pitch: 0.4 };
    const { rig, steer } = start(v, { ...FREE, shown: () => 200 });
    steer.flown(false);
    const e = seenFrom(rig);
    steer.zoom(0.5, PACE.wheel);
    const now = seenFrom(rig);
    expect(Math.hypot(...now.map((x, k) => x - e[k]))).toBeLessThan(1e-6);
    expect(rig.far.x).toBeCloseTo(200, 6);
    expect(rig.far.to).toBeCloseTo(100, 6);
  });

  it("nearer on the way back to the whole city: the flight goes on and ends that much nearer, however fast the computer is", () => {
    // (as real.ts has it: `CITY`)
    const [eye0, to0]: [P3, P3] = [[-333, 340, 382], [-70, 175, -112]];
    const d = eye0.map((x, k) => x - to0[k]);
    const whole: View = { aim: to0, far: Math.hypot(...d), yaw: Math.atan2(d[0], d[2]), pitch: Math.asin(d[1] / Math.hypot(...d)) };
    const near_: View = { aim: [-120, 140, 110], far: 40, yaw: 0.9, pitch: 0.3 };
    let hidden = false;
    let leaf: P3 | null = null;
    const off = (a: P3, b: P3) => Math.hypot(...a.map((x, k) => x - b[k]));
    /** where the eye ends: `press` pictures after it set out, or from rest (-1), three times nearer */
    const ends = (press: number, fps: number, pace: number = PACE.wheel, first?: (s: Steer) => void) => {
      const { rig, steer } = start(near_, {
        open: (e, room) => open(e, room) && !(leaf && off(e, leaf) < 3),
        sees: (a, b) => !hidden && sees(a, b),
        // what the middle of the drawn picture shows
        shown() {
          const e = seenFrom(rig);
          const way = eyeOf([0, 0, 0], 1, rig.yaw.x, rig.pitch.x);
          for (let s = 1; s < 1500; s += 0.5) if (!open(e.map((x, k) => x - way[k] * s) as P3, 0.3)) return s;
          return null;
        },
      });
      rig.go(whole);
      steer.flown(false);
      const go = (n: number) => {
        for (let i = 0; i < n; i++) (rig.step(1 / fps), steer.tick(false, 1 / fps));
      };
      go(press < 0 ? 12 * fps : press);
      if (first) (first(steer), go(press < 0 ? 12 * fps : 2));
      for (let i = 0; i < 3; i++) (steer.zoom(0.8, pace), go(press < 0 ? 0 : 2));
      go(12 * fps);
      return seenFrom(rig);
    };
    const eye = eyeOf(whole.aim, whole.far, whole.yaw, whole.pitch);
    const rest = ends(-1, 60);
    const all = [ends(0, 60), ends(20, 60), ends(3, 10), ends(8, 10)].map((e) => off(e, rest));
    console.log({ all, fromWhole: off(rest, eye), fromNear: off(rest, seenFrom(start(near_).rig)) });
    // from the whole city it is nearer, and by the same wherever it was pressed
    expect(off(rest, eye)).toBeGreaterThan(150);
    expect(Math.max(...all)).toBeLessThan(0.1 * off(rest, eye));
    // and so it is after a turn, a step to the side or a pressed place in the same flight: whatever comes, it goes on
    const down = eyeOf([0, 0, 0], 1, whole.yaw + 0.08, whole.pitch + 0.05);
    let far = 100;
    while (open(eye.map((x, k) => x - down[k] * far) as P3, 0.05)) far += 0.2;
    const place = eye.map((x, k) => x - down[k] * far) as P3;
    const acts: Record<string, (s: Steer) => void> = {
      turned: (s) => s.turn(0.25, 0, PACE.turn),
      moved: (s) => s.move(70, 0, PACE.keys),
      aimed: (s) => s.aim(place),
      // (nothing sees it from as far off, from however high: so one looks at it from where one is, or will be)
      "aimed at what is hidden": (s) => ((hidden = true), s.aim(place), (hidden = false)),
    };
    for (const [name, act] of Object.entries(acts)) {
      const then = ends(-1, 60, PACE.wheel, act);
      const by = [ends(0, 60, PACE.wheel, act), ends(20, 60, PACE.wheel, act), ends(3, 10, PACE.wheel, act)].map((e) => off(e, then));
      console.log({ name, by, fromWhole: off(then, eye) });
      expect(off(then, eye)).toBeGreaterThan(100);
      expect(Math.max(...by)).toBeLessThan(0.1 * off(then, eye));
      expect(open(then, 0.3)).toBe(true);
    }
    // At the very end of a flight, when nothing is seen to move any more, it goes nearer to what the picture shows, as from rest.
    // (As it was, for seconds more, to what the city's air says stands there: another place where that is a leaf nobody sees.)
    const ahead = eyeOf([0, 0, 0], 1, whole.yaw, whole.pitch);
    let to = 100;
    while (open(eye.map((x, k) => x - ahead[k] * to) as P3, 0.3)) to += 0.5;
    leaf = eye.map((x, k) => x - ahead[k] * (to - 60)) as P3;
    const still = ends(-1, 60);
    const late = [180, 210, 240, 270].map((n) => off(ends(n, 60), still));
    console.log("late", late.map((x) => x.toFixed(3)).join(" "));
    expect(Math.max(...late)).toBeLessThan(0.02 * off(still, eye));
    leaf = null;
    // two fingers take hold of what one sees: there the flight ends
    expect(off(ends(20, 60, PACE.hand), rest)).toBeGreaterThan(100);
  });

  it("the wheel begins from where one sees the city, also where the eye stands nearer than it was sent", () => {
    const v: View = { aim: [0, 175, 0], far: 500, yaw: 0.3, pitch: 0.4 };
    const { rig, steer } = start(v, { ...FREE, shown: () => 200 });
    steer.flown(false);
    rig.short = 0.3;
    const e = seenFrom(rig);
    steer.zoom(0.5, PACE.wheel);
    expect(Math.hypot(...seenFrom(rig).map((x, k) => x - e[k]))).toBeLessThan(1e-6);
    expect(rig.far.x).toBeCloseTo(200, 6);
  });

  it("a press, and the wheel after it, begin from where one sees the city too, where the eye stands nearer than it was sent", () => {
    // nothing sees the point from as far off as before, so one goes on from where one saw it
    for (const act of ["press", "wheel"] as const) {
      const v: View = { aim: [0, 175, 0], far: 100, yaw: 0.3, pitch: 0.4 };
      const { rig, steer } = start(v, { open: () => true, sees: () => false });
      steer.turn(0, 0, PACE.turn);
      rig.short = 0.3;
      const e = seenFrom(rig);
      if (act === "press") steer.aim([10, 170, 5]);
      else steer.zoom(0.8, PACE.wheel);
      const off = Math.hypot(...seenFrom(rig).map((x, k) => x - e[k]));
      let [at, leap] = [e, 0];
      for (let i = 0; i < 90; i++) {
        rig.step(1 / 60);
        steer.tick();
        const now = seenFrom(rig);
        leap = Math.max(leap, Math.hypot(...now.map((x, k) => x - at[k])));
        at = now;
      }
      console.log({ act, off, leap, far: rig.far.x * (1 - rig.short) });
      expect(off).toBeLessThan(1e-6);
      expect(leap).toBeLessThan(0.04 * 100);
      // nearer by as much as the wheel was turned, from where one saw it
      if (act === "wheel") expect(rig.far.x * (1 - rig.short)).toBeCloseTo(0.8 * 70, 1);
      else expect(rig.far.x * (1 - rig.short)).toBeCloseTo(Math.hypot(e[0] - 10, e[1] - 170, e[2] - 5), 1);
    }
  });

  it("with less motion asked for the eye is out of what is in the way in the same picture", () => {
    const wall = { open: (e: P3) => Math.hypot(e[0], e[1] - 175, e[2]) < 300, sees: () => true };
    for (const calm of [true, false]) {
      const { rig, steer } = start({ aim: [0, 175, 0], far: 500, yaw: 0, pitch: 0.4 }, wall);
      steer.turn(0, 0, PACE.turn);
      steer.tick(calm);
      expect(wall.open(seenFrom(rig))).toBe(calm);
    }
  });

  it("back from any building one is near it, out in the open, and nearly always sees it", () => {
    let [seen, most] = [0, 0];
    const none: string[] = [];
    // the page's own list, with the Skull; and a phone's wider lens as well
    const all = homesOf({ homes: HOMES });
    expect(all.map((h) => h.id)).toContain("place:skull");
    for (const h of all.flatMap((h) => [{ ...h, fov: 38 }, { ...h, fov: 52 }])) {
      const sh = shapeOf(h);
      const v = homeView(h, sh, viewOf(sh, "exterior", h.fov));
      const to = nearBy(v);
      if (!to) {
        none.push(`${h.id} ${h.fov}`);
        continue;
      }
      const e = eyeOf(to.aim, to.far, to.yaw, to.pitch);
      expect(open(e, 1.9), h.id).toBe(true);
      expect(to.aim).toEqual(v.aim);
      most = Math.max(most, to.far / Math.max(24, v.far));
      if (sees(e, to.aim)) seen++;
    }
    console.log({ homes: all.length, seen, none, most });
    expect(none).toEqual([]);
    expect(most).toBeLessThanOrEqual(1.8001);
    expect(seen / (2 * all.length)).toBeGreaterThan(0.9);
  });

  it("what is pressed is the middle, from as far off as before, and one sees it", () => {
    let [tried, seen, turned] = [0, 0, 0];
    for (const { v } of views(6)) {
      const { rig, steer } = start(v);
      const e = seenFrom(rig);
      // a point of rock that one sees, off the middle
      for (const [dy, dp] of [[0.12, 0.05], [-0.15, 0.1], [0.05, -0.12]]) {
        const way = eyeOf([0, 0, 0], -1, v.yaw + dy, v.pitch + dp);
        let t = 1;
        for (let d = 1; t < 700 && (d = toRock([e[0] + way[0] * t, e[1] + way[1] * t, e[2] + way[2] * t], 30).off) > 0.05; ) t += d;
        const p: P3 = [e[0] + way[0] * t, e[1] + way[1] * t, e[2] + way[2] * t];
        if (t >= 700 || t < 8 || !sees(e, p)) continue;
        tried++;
        steer.aim(p);
        expect([rig.ax.to, rig.ay.to, rig.az.to]).toEqual(p);
        if (Math.abs(rig.yaw.to - v.yaw) < 1e-9) expect(rig.far.to).toBeCloseTo(v.far, 9);
        else turned++;
        const to = eyeOf(p, rig.far.to, rig.yaw.to, rig.pitch.to);
        expect(open(to, 0.9), `${to}`).toBe(true);
        if (sees(to, p)) seen++;
        rig.jump(v);
        steer.flown(true);
      }
    }
    console.log({ tried, seen, turned });
    expect(tried).toBeGreaterThan(60);
    expect(seen).toBe(tried);
    // the look turns only where no place to stand shows it better
    expect(turned / tried).toBeLessThan(0.1);
  });

  it("looks from as high and as low as every city lets one: 1.35 over it, 1.5 into an open house, never under the ground", () => {
    const { rig, steer } = start({ aim: [0, 40, 0], far: 300, yaw: 0, pitch: 0.2 }, { open: (e) => e[1] >= LOWEST, sees: () => true });
    for (let i = 0; i < 20; i++) steer.turn(0, 0.15, PACE.turn);
    expect(rig.pitch.to).toBeCloseTo(1.35, 6);
    for (let i = 0; i < 20; i++) steer.turn(0, -0.15, PACE.turn);
    expect(eyeOf([rig.ax.to, rig.ay.to, rig.az.to], rig.far.to, rig.yaw.to, rig.pitch.to)[1]).toBeGreaterThanOrEqual(LOWEST - 1e-6);
    steer.room = { mid: [0, 40, 0], reach: 10 };
    for (let i = 0; i < 20; i++) steer.turn(0, 0.15, PACE.turn);
    expect(rig.pitch.to).toBeCloseTo(1.5, 6);
  });

  it("by an open house the eye may be in the rock bored away for it, and the house stays in the picture", () => {
    const h = HOMES.find((x) => x.build === "carved" && toRock(sizeOf(shapeOf(x)).mid, 5).off < 0)!;
    const z = sizeOf(shapeOf(h));
    const { rig, steer } = start(viewOf(shapeOf(h), "all", 38));
    steer.room = { mid: z.mid, reach: 8 };
    const yaw = rig.yaw.x;
    for (let i = 0; i < 100; i++) steer.turn(-10 * TURN, 0, PACE.hand);
    expect(rig.yaw.x - yaw).toBeCloseTo(-1000 * TURN, 6);
    expect(rig.pitch.x).toBeCloseTo(viewOf(shapeOf(h), "all", 38).pitch, 6);
    // but not in anything further off
    const shut = start({ aim: z.mid, far: 60, yaw: 0, pitch: 0.4 }, { open: () => false, sees: () => true });
    shut.steer.room = { mid: z.mid, reach: 500 };
    shut.rig.far.x = shut.rig.far.to = 40;
    for (let i = 0; i < 60; i++) shut.steer.move(60, 0, PACE.hand);
    const off = Math.hypot(...seenFrom(shut.rig).map((x, k) => x - z.mid[k]));
    expect(off).toBeGreaterThan(41);
    expect(off).toBeLessThan(45);
    // nor under the ground: the eye 40 off is at 22 to begin with, and goes down to 8 with the picture, and by looking from lower
    for (const down of ["move", "turn", "key"] as const) {
      const low = start({ aim: [0, 12, 0], far: 40, yaw: 0, pitch: 0.25 }, { open: () => false, sees: () => true });
      low.steer.room = { mid: [0, 12, 0], reach: 500 };
      let least = Infinity;
      for (let i = 0; i < 80; i++) {
        if (down === "move") low.steer.move(0, -8, PACE.hand);
        else low.steer.turn(0, -0.02, down === "turn" ? PACE.hand : PACE.turn);
        for (let k = 0; k < 3; k++) {
          low.rig.step(1 / 60);
          low.steer.tick();
        }
        least = Math.min(least, seenFrom(low.rig)[1]);
      }
      console.log({ down, least });
      expect(least).toBeGreaterThanOrEqual(LOWEST - 1e-6);
      expect(least).toBeLessThan(LOWEST + 1.5);
    }
    for (let i = 0; i < 100; i++) steer.move(200, 0, PACE.hand);
    expect(Math.hypot(rig.ax.x - z.mid[0], rig.ay.x - z.mid[1], rig.az.x - z.mid[2])).toBeLessThanOrEqual(8.001);
  });

  it("something thin with no way over it stops a hand; an arrow key may come out behind it, past it in a fifth of a second, and no further than it goes", () => {
    const wall = { open: (e: P3) => !(e[0] > 3 && e[0] < 4), sees: () => true };
    const after = (go: (s: Steer) => void) => {
      const { rig, steer } = start({ aim: [0, 20, 0], far: 40, yaw: 0, pitch: 0.4 }, wall);
      const [rests, drawn]: number[][] = [[], []];
      for (let i = 0; i < 6; i++) {
        steer.grip();
        go(steer);
        for (let k = 0; k < 60; k++) rig.step(1 / 60), steer.tick(false, 1 / 60), drawn.push(seenFrom(rig)[0]);
        rests.push(drawn[drawn.length - 1]);
      }
      return { rests, drawn };
    };
    const hand = after((s) => void Array.from({ length: 7 }, () => s.move(-10, 0, PACE.hand)));
    expect(Math.max(...hand.drawn)).toBeLessThan(3.01);
    const { rests: keys, drawn } = after((s) => s.move(-70, 0, PACE.keys));
    const within = (x: number) => x > 3.01 && x < 3.99;
    expect(keys.filter(within)).toEqual([]);
    expect(drawn.filter(within).length).toBeLessThanOrEqual(12); // (it goes through once: there is no way over this one)
    expect(keys[5]).toBeGreaterThan(4);
    const step = keys[0];
    keys.forEach((x, i) => expect(x - (keys[i - 1] ?? 0), `${i}`).toBeLessThan(step * 1.02));
  });
  it("forgets what a turn went over once a hand or a key has moved the picture: the next turn begins from what one sees", () => {
    for (const pace of [PACE.hand, PACE.keys]) {
      // a rock to the left as high as 34; the eye is at 28, and turns to where it has to be over it
      const { rig, steer } = start({ aim: [0, 20, 0], far: 40, yaw: 0, pitch: 0.2 }, { open: (e) => !(e[0] < -10 && e[1] < 34), sees: () => true });
      const rest = () => {
        for (let i = 0; i < 120; i++) rig.step(1 / 60), steer.tick(false, 1 / 60);
        return rig.pitch.x;
      };
      steer.grip();
      for (let i = 0; i < 10; i++) steer.turn(-0.05, 0, PACE.hand), rig.step(1 / 60), steer.tick(false, 1 / 60);
      const over = rest();
      expect(over).toBeGreaterThan(0.33);
      steer.grip();
      for (let i = 0; i < 60; i++) steer.move(-10, 0, pace), rig.step(1 / 60), steer.tick(false, 1 / 60);
      expect(rest()).toBeCloseTo(over, 4);
      expect(seenFrom(rig)[0]).toBeGreaterThan(-9);
      steer.grip();
      for (let i = 0; i < 9; i++) steer.turn(-0.016, 0, PACE.hand), steer.move(0, 3, PACE.hand), rig.step(1 / 60), steer.tick(false, 1 / 60);
      expect(rest()).toBeCloseTo(over, 4);
    }
  });

  it("a hand takes over a flight from what one sees, at once", () => {
    const { rig, steer } = start({ aim: [0, 200, 0], far: 400, yaw: 0, pitch: 0.4 }, FREE);
    rig.go({ aim: [600, 100, 0], far: 80, yaw: 0.5, pitch: 0.3 });
    rig.step(0.08);
    const far = rig.far.x;
    const e = seenFrom(rig);
    steer.move(0, 60, PACE.hand);
    expect(rig.far.x).toBeGreaterThanOrEqual(far);
    expect(rig.moving()).toBe(false);
    expect(Math.hypot(...seenFrom(rig).map((x, k) => x - e[k]))).toBeGreaterThan(1);
    const yaw = rig.yaw.x;
    steer.turn(-0.66, 0, PACE.hand);
    expect(rig.yaw.x - yaw).toBeCloseTo(-0.66, 5);
    expect(rig.moving()).toBe(false);
  });
});
