/**
 * Lane rules, audit r26: the page's camera and what it says it shows, without a canvas (`src/hold/page/steer.ts`).
 * A3: a click on another building while one is open closes the open one; a click on the open one keeps it open.
 * A16: a ride that has ended, or that a drag stopped, is chosen no more. (The keys and fingers, A5, A15 and
 * A17, are the same in every city now: `city-controls.test.ts`.) Each check is also run on the old behaviour, written out here, and fails there.
 */
import { describe, expect, it } from "vitest";
import { PACE } from "../src/controls";
import { Steer, type Drawer } from "../src/hold/page/steer";
import { hitBox, MIDDLE, solidAlong, viewOf, type Box, type View } from "../src/hold/page/world";
import { ground } from "../src/hold/land";
import * as THREE from "three";
import { BUILDINGS } from "../src/hold/register";

const all: Box[] = BUILDINGS.map((b) => ({ id: b.id, kind: b.kind, tier: b.tier, x: b.x, y: b.y, z: b.z, face: b.face, w: b.w, d: b.d, high: b.high, floors: b.floors }));
const [A, B] = [all.find((b) => b.kind === "house")!.id, all.filter((b) => b.kind === "house")[5].id];
/** A drawing that only remembers what is open. */
const drawing = () => {
  const d = {
    now: null as string | null,
    opens: [] as (string | null)[],
    open(id: string | null) {
      d.now = id;
      d.opens.push(id);
    },
  };
  return d satisfies Drawer;
};
/** The page's rule for what the panel offers: an open building has Exterior, any other picked one See Inside. */
const offers = (v: View, picked: string) => (v.what === "inside" && v.id === picked ? "Exterior" : "See Inside");
/** The old focus: flew and said "outside", the open building stayed open. */
class Old extends Steer {
  override focus(id: string) {
    const v = (this as unknown as { view: View }).view;
    (this as unknown as { view: View }).view = { ...v, what: "outside", id, floor: "all", from: null };
  }
}

describe("the page's camera", () => {
  const run = (S: typeof Steer) => {
    const d = drawing();
    const views: View[] = [];
    const s = new S(all, d, (v) => views.push(v));
    s.show(A, "all");
    s.focus(B);
    // What is drawn open, and what the panel offers for the one now picked, must agree: nothing open and See Inside.
    const other = { open: d.now, offers: offers(s.view, B) };
    s.show(B, 1);
    s.focus(B);
    const same = { open: d.now, offers: offers(s.view, B), floor: s.view.floor };
    return { other, same };
  };
  it("A3: a click on another building closes the open one; a click on the open one keeps it open", () => {
    expect(run(Steer)).toEqual({ other: { open: null, offers: "See Inside" }, same: { open: B, offers: "Exterior", floor: 1 } });
    // Planted (the old focus): the first stays open with no Exterior on offer, the second shuts its panel's floors.
    const old = run(Old);
    expect(old.other.open).toBe(A);
    expect(old.same.offers).toBe("See Inside");
  });
  it("A16: a ride that ends by itself or is stopped by a drag is chosen no more, and the page is told", () => {
    const go = (dragStops: boolean, tickEnds: boolean) => {
      const views: View[] = [];
      const s = new Steer(all, drawing(), (v) => views.push(v));
      s.ride("trolley");
      if (dragStops) s.turn(30, 0);
      if (tickEnds) for (let i = 0; i < 400; i++) s.tick(0.1);
      return { from: s.view.from, told: views[views.length - 1].from, riding: !!s.riding };
    };
    expect(go(true, false)).toEqual({ from: null, told: null, riding: false });
    expect(go(false, true)).toEqual({ from: null, told: null, riding: false });
    // Planted: a steer that forgets to end the ride keeps "trolley" chosen after a drag.
    class Sticky extends Steer {
      override turn(dx: number, dy: number, zoom = 1) {
        const r = this.riding;
        const f = this.view.from;
        super.turn(dx, dy, zoom);
        this.riding = r ? null : null;
        this.view = { ...this.view, from: f };
      }
    }
    const s = new Sticky(all, drawing(), () => {});
    s.ride("boat");
    s.turn(30, 0);
    expect(s.view.from).toBe("boat");
  });
  it("A8: with reduced motion a ride goes from view to view in steps, never between", () => {
    const go = (calm: boolean) => {
      const s = new Steer(all, drawing(), () => {});
      s.calm = calm;
      s.ride("trolley");
      const path = s.riding!.path;
      let between = 0;
      for (let i = 0; i < 200 && s.riding; i++) {
        s.tick(0.1);
        if (!path.some((q) => q.eye.every((v, j) => Math.abs(v - s.want.eye[j]) < 1e-9))) between++;
      }
      return between;
    };
    expect(go(true)).toBe(0);
    // Without it (the planted case for this check), the eye flies between the views.
    expect(go(false)).toBeGreaterThan(10);
  });
});

describe("zooming in never takes the eye into the rock or a house (A45)", () => {
  const solid = (o: THREE.Vector3, d: THREE.Vector3, far: number) => solidAlong(ground, all, o, d, far);
  const inside = (s: Steer) => {
    const e = new THREE.Vector3(...s.want.eye);
    const houses = all.filter((b) => b.kind !== "place" && hitBox(e, new THREE.Vector3(0, 1, 0), b) === 0 && e.y < b.y + b.high);
    return e.y < ground(e.x, e.z) + 0.2 || houses.length > 0;
  };
  const zoomIn = (s: Steer, n: number) => {
    let bad = 0;
    for (let i = 0; i < n; i++) {
      s.turn(0, 0, Math.exp(-0.12));
      if (inside(s)) bad++;
    }
    return bad;
  };
  it("from the first view, from each level and turned round, forty notches in stay outside", () => {
    let bad = 0;
    for (const tier of [null, 0, 1, 2, 3]) {
      const s = new Steer(all, drawing(), () => {}, undefined, solid);
      s.level(tier);
      bad += zoomIn(s, 40);
      s.turn(300, -60);
      bad += zoomIn(s, 40) + (inside(s) ? 1 : 0);
    }
    expect(bad).toBe(0);
    // Planted (the old steering, without the solid world): the first view's forty notches end inside the mountain.
    const old = new Steer(all, drawing(), () => {});
    expect(zoomIn(old, 40)).toBeGreaterThan(0);
  });
});

describe("an open house is no wall, a flight goes over the rock, three fingers to two", () => {
  const house = all.find((b) => b.kind === "house" && b.high > 5)!;
  it("A8: looking down into the open house, the line of sight meets its floor, not the roof it no longer has", () => {
    const roof = (x: number, z: number) => {
      const [c, s] = [Math.cos(-house.face), Math.sin(-house.face)];
      const [px, pz] = [x - house.x, z - house.z];
      return Math.abs(px * c + pz * s) < house.w / 2 && Math.abs(-px * s + pz * c) < house.d / 2 ? house.y + house.high : -Infinity;
    };
    const o = new THREE.Vector3(house.x, house.y + house.high + 30, house.z);
    const down = new THREE.Vector3(0, -1, 0);
    const shut = solidAlong(ground, all, o, down, 60, roof)!;
    const open = solidAlong(ground, all, o, down, 60, roof, new Set([house.id]))!;
    expect(shut).toBeLessThan(31);
    expect(open).toBeGreaterThan(shut + house.high - 1.5);
  });
  it("A8: with the house open, the wheel goes down towards its floor, nearer than a closed house allows", () => {
    const floor = new THREE.Vector3(house.x, house.y + house.high * 0.6, house.z);
    const run = (open: boolean) => {
      const d = { ...drawing(), aim: () => ({ eye: [floor.x + 3, floor.y + 4, floor.z] as [number, number, number], to: [floor.x, floor.y, floor.z] as [number, number, number] }) };
      const s = new Steer(all, d, () => {}, undefined, (o, dir, far) => solidAlong(ground, all, o, dir, far, undefined, open ? new Set([house.id]) : undefined));
      if (open) s.show(house.id, "all");
      else s.want = d.aim();
      const d0 = new THREE.Vector3(...s.want.eye).distanceTo(floor);
      for (let i = 0; i < 40; i++) s.turn(0, 0, Math.exp(-0.12));
      return new THREE.Vector3(...s.want.eye).distanceTo(floor) / d0;
    };
    expect(run(true)).toBeLessThan(0.67);
    // As it was for every view (and still is for a closed house): no nearer than six, so the eye stays where it is.
    expect(run(false)).toBeGreaterThan(0.9);
  });
  it("an eye already inside something may go only to somewhere free, or nearer to the floor of the open house", () => {
    // A block of solid round x 0..10 (as the rough world counts a tall neighbour); the eye starts in it.
    const inBlock = (p: THREE.Vector3) => p.x > 0 && p.x < 10 && p.y < 40;
    const solid = (o: THREE.Vector3, d: THREE.Vector3, far: number) => {
      for (let t = 0; t <= far; t += 0.25) if (inBlock(o.clone().addScaledVector(d, t))) return t;
      return null;
    };
    const s = new Steer(all, drawing(), () => {}, undefined, solid);
    s.want = { eye: [5, 20, 0], to: [-15, 20, 0] };
    // Turning a little, it comes out by looking down more steeply, a few degrees each time and not in a leap (r48: refused,
    // the turn did nothing where a view begins close against a neighbour).
    const steep = () => THREE.MathUtils.radToDeg(Math.atan2(s.want.eye[1] - s.want.to[1], Math.hypot(s.want.eye[0] - s.want.to[0], s.want.eye[2] - s.want.to[2])));
    let [last, n] = [steep(), 0];
    while (inBlock(new THREE.Vector3(...s.want.eye)) && n++ < 40) {
      s.turn(15, 0);
      expect(steep()).toBeGreaterThan(last);
      expect(steep() - last).toBeLessThan(14);
      last = steep();
    }
    expect(inBlock(new THREE.Vector3(...s.want.eye))).toBe(false);
    s.want = { eye: [5, 20, 0], to: [-15, 20, 0] };
    // Going out (further, past the block's top, by tilting up a lot) to free air is allowed.
    s.turn(0, 300);
    expect(inBlock(new THREE.Vector3(...s.want.eye))).toBe(false);
    // Planted (the R28 rule: the guard off for an eye inside): the small turn goes through.
    class Off extends Steer {}
    const o = new Off(all, drawing(), () => {});
    o.want = { eye: [5, 20, 0], to: [-15, 20, 0] };
    o.turn(15, 0);
    expect(o.want.eye).not.toEqual([5, 20, 0]);
  });
  it("A7: a flight from one side of the mountain to the other goes over it, never through", () => {
    const solid = (o: THREE.Vector3, d: THREE.Vector3, far: number) => solidAlong(ground, all, o, d, far);
    const fly = (useGoal: boolean) => {
      const s = new Steer(all, drawing(), () => {}, undefined, solid);
      // From low over Northfoot's west to low over its east, the castle's mountain between.
      const eye = new THREE.Vector3(-120, 40, -60);
      s.want = { eye: [120, 40, -60], to: [120, 30, -40] };
      let inside = 0;
      for (let i = 0; i < 400; i++) {
        const goal = useGoal ? s.goal(eye) : new THREE.Vector3(...s.want.eye);
        eye.lerp(goal, 1 - Math.exp(-0.05 * 3));
        if (eye.y < ground(eye.x, eye.z)) inside++;
      }
      return { inside, there: eye.distanceTo(new THREE.Vector3(120, 40, -60)) };
    };
    const over = fly(true);
    expect(over.inside).toBe(0);
    expect(over.there).toBeLessThan(1);
    // Planted (the straight flight of before): through the rock.
    expect(fly(false).inside).toBeGreaterThan(0);
  });
});

describe("a hand in the middle of a flight", () => {
  it("has the city as one sees it: the flight ends there, no nearer or further; a key goes on with where it was going", () => {
    const from = { eye: new THREE.Vector3(60, 90, 90), to: new THREE.Vector3(0, 40, 0) };
    const whole = { eye: [160, 170, 330] as [number, number, number], to: [0, 30, 0] as [number, number, number] };
    const far = (s: Steer) => new THREE.Vector3(...s.want.eye).distanceTo(new THREE.Vector3(...s.want.to));
    const act = (pace: number, how: (s: Steer) => void) => {
      const s = new Steer(all, drawing(), () => {});
      s.want = { eye: [...whole.eye], to: [...whole.to] };
      s.pace = PACE.flight;
      if (pace === PACE.hand) s.hold(from.eye, from.to);
      how(s);
      return s;
    };
    const seen = from.eye.distanceTo(from.to);
    const going = new THREE.Vector3(...whole.eye).distanceTo(new THREE.Vector3(...whole.to));
    for (const how of [(s: Steer) => s.turn(3, 0), (s: Steer) => s.move(0, 40, 800, PACE.hand), (s: Steer) => s.move(40, 0, 800, PACE.hand)]) {
      expect(far(act(PACE.hand, how))).toBeCloseTo(seen, 3);
      // Planted (without `hold`, as it was): it goes on to as far off as the whole city is.
      expect(far(act(PACE.keys, how))).toBeCloseTo(going, 3);
    }
    // the second word of the same hand changes nothing of what the first one led to
    const s = act(PACE.hand, (s) => s.turn(3, 0));
    const now = structuredClone(s.want);
    s.hold(from.eye, from.to);
    expect(s.want).toEqual(now);
    // and one who holds a view that rests has it as it was meant, not as the last picture had it to a hair
    const rests = new Steer(all, drawing(), () => {});
    rests.want = { eye: [...whole.eye], to: [...whole.to] };
    rests.pace = PACE.keys;
    rests.hold(new THREE.Vector3(...whole.eye).addScalar(0.01), new THREE.Vector3(...whole.to));
    expect(rests.want).toEqual({ eye: whole.eye, to: whole.to });
  });
});

describe("fingers on the canvas (A17)", () => {
  it("the page itself never scrolls or zooms under the fingers: the canvas takes them, the viewport doesn't scale", async () => {
    const { readFileSync } = await import("node:fs");
    const css = readFileSync(new URL("../src/city/city.css", import.meta.url), "utf8");
    const html = readFileSync(new URL("../dev/city/northhold.html", import.meta.url), "utf8");
    const rule = (name: string) => css.match(new RegExp(`^\\.${name} \\{([^}]*)\\}`, "m"))?.[1] ?? "";
    expect(rule("cv-canvas")).toMatch(/touch-action:\s*none/);
    // (the panel's own text scrolls, and hands nothing on to the page at its ends)
    expect(rule("cv-body")).toMatch(/overscroll-behavior:\s*contain/);
    // and the texts stay enlargeable: the viewport doesn't forbid zooming the page.
    expect(/maximum-scale|user-scalable/.test(html)).toBe(false);
  });
});

describe("drag clearance", () => {
  const solid = (o: THREE.Vector3, d: THREE.Vector3, far: number) => solidAlong(ground, all, o, d, far);
  const pitch = (s: Steer) => {
    const o = new THREE.Vector3(...s.want.eye).sub(new THREE.Vector3(...s.want.to));
    return THREE.MathUtils.radToDeg(Math.asin(o.y / o.length()));
  };
  const seen = (b: Box) => {
    const s = new Steer(all, drawing(), () => {}, undefined, solid);
    s.want = viewOf(b);
    s.view = { ...s.view, what: "outside", id: b.id };
    return s;
  };
  const some = all.filter((_, i) => i % 12 === 0);
  // Audit r48, on the city's own ground: a turn past a rock jumped by up to 27 degrees, "look from higher" went down at 20
  // of 45 places beside one, and a drag up or down did nothing where a view begins close against a neighbour.
  it("goes on round in small steps too, wherever two rocks stand over each other", () => {
    for (const b of some.filter((_, i) => i % 3 === 0)) {
      const s = seen(b);
      const side = () => Math.atan2(s.want.eye[0] - s.want.to[0], s.want.eye[2] - s.want.to[2]);
      let [last, went, stuck, most] = [side(), 0, 0, 0];
      for (let i = 0; i < 572; i++) {
        s.turn(2, 0);
        const by = Math.atan2(Math.sin(last - side()), Math.cos(last - side()));
        went += by;
        stuck = by < 1e-6 ? stuck + 1 : 0;
        most = Math.max(most, stuck);
        last = side();
      }
      expect(most, b.id).toBeLessThan(3);
      expect(went, b.id).toBeGreaterThan(Math.PI * 2 - 0.1);
    }
  }, 120_000);
  it("all the way round, with a hand that trembles: no jump, and back where it began", () => {
    let rose = 0;
    let [leaps, all_] = [0, 0];
    for (const b of some) {
      const s = seen(b);
      const first = pitch(s);
      const [e, to] = [new THREE.Vector3(...s.want.eye), new THREE.Vector3(...s.want.to)];
      // (a view that begins close against a neighbour ends as near to itself as the open allows)
      const o = e.clone().sub(to);
      let least = 0;
      for (; least < 60; least += 0.5) {
        const p = THREE.MathUtils.degToRad(first + least);
        const q = new THREE.Vector3(Math.sin(Math.atan2(o.x, o.z)) * Math.cos(p), Math.sin(p), Math.cos(Math.atan2(o.x, o.z)) * Math.cos(p)).multiplyScalar(o.length()).add(to);
        if (solid(q, to.clone().sub(q).normalize(), 0.05) !== 0) break;
      }
      const r = new THREE.Vector3(...s.want.eye).distanceTo(new THREE.Vector3(...s.want.to));
      let last = first;
      const turns = [...Array<number>(96).fill(1), ...Array<number>(12).fill(1), ...Array<number>(12).fill(-1)];
      for (const [i, way] of turns.entries()) {
        s.turn((way * Math.PI * 2) / 96 / 0.0055, 0);
        s.move(0, i % 2 ? 1 : -1, 800);
        // What the hand asks for. From under a second rock it goes down to the open place at once: seldom, counted below.
        // What one sees goes there in its own time (over.ts follow, tested in city-controls.test.ts).
        all_++;
        if (Math.abs(pitch(s) - last) > 10) leaps++;
        expect(new THREE.Vector3(...s.want.eye).distanceTo(new THREE.Vector3(...s.want.to)), b.id).toBeCloseTo(r, 4);
        last = pitch(s);
        rose = Math.max(rose, last - first);
      }
      expect(Math.abs(pitch(s) - first), b.id).toBeLessThan(least + 1.5);
    }
    expect(rose).toBeGreaterThan(10); // or it proves nothing
    expect(leaps / all_).toBeLessThan(0.002);
  });
  it("looking from higher looks from higher, also beside a rock one was lifted over", () => {
    let raised = 0;
    for (const b of some) {
      const s = seen(b);
      const first = pitch(s);
      for (let i = 0; i < 96; i++) {
        s.turn(12, 0);
        const was = pitch(s);
        if (was < first + 6 || was > 70) continue;
        raised++;
        s.turn(0, 12);
        expect(pitch(s), `${b.id} step ${i}`).toBeGreaterThan(was + 1);
        break;
      }
    }
    expect(raised).toBeGreaterThan(5);
  });
  it("a drag up works where a view begins close against a neighbour", () => {
    let close = 0;
    for (const b of all) {
      const s = seen(b);
      const [e, to] = [new THREE.Vector3(...s.want.eye), new THREE.Vector3(...s.want.to)];
      if (solid(e, to.sub(e).normalize(), 0.05) !== 0 || s.want.to[1] > 185) continue;
      close++;
      const y = s.want.to[1];
      s.move(0, 4, 800);
      expect(s.want.to[1], b.id).toBeGreaterThan(y);
    }
    expect(close).toBeGreaterThan(5);
  });
  it("what a move was lifted by comes off once: not again after the picture was taken down by hand", () => {
    const s = new Steer(all, drawing(), () => {}, undefined, (p) => (Math.abs(p.x - 20) < 4 && p.y < 60 ? 0 : null));
    s.want = { eye: [10, 30, 40], to: [10, 20, 0] };
    while (s.want.eye[0] < 18) s.move(-4, 0, 800);
    expect(s.want.eye[1]).toBeGreaterThan(55);
    while (s.want.eye[0] < 28) s.move(-4, 0, 800);
    expect(s.want.eye[1]).toBeCloseTo(30, 1); // over it and down again by itself
    while (s.want.eye[0] > 22) s.move(4, 0, 800);
    const high = s.want.to[1];
    s.move(0, 40, 800); // up, clear of it: from here on it is where the hand has it
    const own = s.want.to[1];
    expect(own).toBeGreaterThan(high + 1);
    for (let i = 0; i < 60; i++) s.move(8, 0, 800);
    expect(s.want.to[1]).toBeCloseTo(own, 5);
    s.move(0, -60, 800);
    const down = s.want.to[1];
    s.move(4, 0, 800);
    expect(s.want.to[1]).toBeCloseTo(down, 1);
  });
  it("where a rock or a key has lifted it the next hand begins from what one sees: up stays up, and there and back is back", () => {
    // from 5 to 30 to the side a rock 20 higher than the eye
    const rock = (p: THREE.Vector3) => (p.x > 5 && p.x < 30 && p.y < 80 ? 0 : null);
    const unit = (2 * 100 * Math.tan(THREE.MathUtils.degToRad(20))) / 800;
    const make = () => {
      const s = new Steer(all, drawing(), () => {}, undefined, rock);
      s.want = { eye: [0, 60, 100], to: [0, 60, 0] };
      const hand = (...ways: (readonly [number, number, number])[]) => {
        const was = [...s.want.eye];
        s.grip?.();
        for (const [dx, dy, n] of ways) for (let i = 0; i < n; i++) s.move(i % 3 || dx ? dx : 1, dy, 800), s.tick(0.05);
        for (let i = 0; i < 20; i++) s.tick(0.05);
        const [x, y] = [0, 1].map((k) => (s.want.eye[k] - was[k]) / unit);
        return { side: x, up: y, all: Math.hypot(x, y) };
      };
      return { s, hand };
    };
    const over = [-12, 0, 20] as const;
    const x = make();
    expect(x.hand(over).up).toBeGreaterThan(200);
    const [up, on] = [x.hand([0, 10, 10]), x.hand([-1, 0, 1])];
    expect(up.up).toBeCloseTo(100, 0);
    expect(Math.abs(up.side)).toBeLessThan(5);
    expect(on.all).toBeLessThan(1.5);
    // the same after a rest under one hand
    const y = make();
    y.hand(over);
    const low = y.s.want.eye[1];
    y.s.move(1, 3, 800), y.s.move(0, 97, 800), y.s.move(-1, 0, 800);
    expect((y.s.want.eye[1] - low) / unit).toBeCloseTo(100, 0);
    // a hand that goes on to the side comes down behind it
    expect(make().hand(over, [-12, 0, 20]).up).toBeCloseTo(0, 5);
    // round a corner without a stop, after a slow hand and after a quick one, and with a slip on the way
    for (const quick of [false, true]) {
      const c = make();
      c.s.grip();
      if (quick) c.s.move(-132, 0, 800);
      else for (let i = 0; i < 132; i++) c.s.move(-1, 0, 800), c.s.tick(0.01);
      const from = c.s.want.eye[1];
      expect(from).toBeGreaterThanOrEqual(80);
      for (let i = 0; i < 33; i++) c.s.move(i % 5 === 2 ? 1 : 0, 3, 800), c.s.tick(0.01);
      expect((c.s.want.eye[1] - from) / unit, `quick: ${quick}`).toBeGreaterThan(95);
      expect((c.s.want.eye[1] - from) / unit, `quick: ${quick}`).toBeLessThan(105);
    }
    // a hand that goes to the side in nudges, with a rest after each, comes down behind it too
    const slow = make();
    slow.s.grip();
    for (let i = 0; i < 100; i++) slow.s.move(-4, 0, 800), slow.s.tick(0.2);
    expect(slow.s.want.eye[0]).toBeGreaterThan(31);
    expect(slow.s.want.eye[1]).toBeCloseTo(60, 5);
    // past the city's edge, and before a rock with no way over it: there and back is back
    const high = (p: THREE.Vector3) => (p.x > 5 && p.x < 30 ? 0 : null);
    for (const [solid, x0] of [[undefined, 200], [high, 0]] as const) {
      const c = new Steer(all, drawing(), () => {}, undefined, solid);
      c.want = { eye: [x0, 60, 100], to: [x0, 60, 0] };
      c.grip();
      for (let i = 0; i < 100; i++) c.move(-12, 0, 800);
      expect(c.want.eye[0] - x0, `${x0}`).toBeLessThan(100 * 12 * unit * 0.6);
      expect(c.want.eye[0] - x0, `${x0}`).toBeGreaterThan(4);
      for (let i = 0; i < 100; i++) c.move(12, 0, 800);
      expect(c.want.eye[0], `${x0}`).toBeCloseTo(x0, 5);
    }
    // (but a new hand, a key and a hand that has turned upwards have nothing to make up for)
    const lets = { grip: (s: Steer) => s.grip(), key: (s: Steer) => s.move(0, 10, 800, PACE.keys), up: (s: Steer) => s.move(0, 30, 800) };
    for (const [name, let_] of Object.entries(lets)) {
      const c = new Steer(all, drawing(), () => {}, undefined, high);
      c.want = { eye: [0, 60, 100], to: [0, 60, 0] };
      c.grip();
      c.move(-500, 0, 800);
      const x0 = c.want.eye[0];
      let_(c);
      c.move(12, 0, 800);
      expect((x0 - c.want.eye[0]) / unit, name).toBeCloseTo(12, 5);
    }
    // a slip to the side and back, too short to tell which way it goes, leaves it where it was
    const slip = make();
    slip.s.want = { eye: [4.9, 60, 100], to: [4.9, 60, 0] };
    slip.s.grip();
    slip.s.move(-3, 0, 800);
    expect(slip.s.want.eye[1]).toBe(80);
    slip.s.move(3, 0, 800);
    expect(slip.s.want.eye[1]).toBeCloseTo(60, 5);
    // where the city's edge lies across its way there is a way up and down, and to both sides, all the same
    for (const [dx, dy, x, z] of [[0, 10, 0, 90], [0, -10, 0, 90], [10, 0, 90, 0], [-10, 0, 90, 0]] as const) {
      const c = new Steer(all, drawing(), () => {});
      const to = [MIDDLE[0] + 240, 100, MIDDLE[2]] as const;
      c.want = { eye: [to[0] + x, 150, to[2] + z], to: [...to] };
      const e = new THREE.Vector3(...c.want.eye);
      c.grip();
      for (let i = 0; i < 10; i++) c.move(dx, dy, 800);
      expect(e.distanceTo(new THREE.Vector3(...c.want.eye)) / unit / Math.hypot(1, 0.29), `${dx} ${dy}`).toBeGreaterThan(95);
    }
    // however the hand up begins: slantwise, or by a slip right at the rock's edge
    for (const [far, first] of [[132, [2, 2]], [55, [1, 1]], [55, [3, 2]], [132, [-5, 0]]] as const) {
      const c = make();
      c.s.move(-far, 0, 800);
      c.s.grip();
      const from = c.s.want.eye[1];
      expect(from).toBeGreaterThanOrEqual(80);
      c.s.move(first[0], first[1], 800);
      for (let i = 0; i < 32; i++) c.s.move(i % 5 ? 0 : 1, 3, 800);
      expect((c.s.want.eye[1] - from) / unit - first[1], `${far} ${first}`).toBeCloseTo(96, 0);
    }
    const back = [[12, 0, 30], [-12, 0, 30]] as const;
    const acts = { none: () => {}, higher: (s: Steer) => s.turn(0, 60), up: (s: Steer) => s.move(0, 70, 800, PACE.keys), side: (s: Steer) => (s.move(0, 70, 800, PACE.keys), s.move(-7, 0, 800, PACE.keys)) };
    for (const [name, act] of Object.entries(acts)) {
      const k = make();
      k.s.move(-70, 0, 800, PACE.keys);
      act(k.s);
      expect(k.s.want.eye[1], name).toBeGreaterThanOrEqual(80);
      if (name === "side") expect(k.s.want.eye[1], name).toBeGreaterThan(80 + 65 * unit);
      expect(k.hand(...back).all, name).toBeLessThan(1);
    }
  });
  it("stops a downward tilt at rock without shortening the radius", () => {
    const s = new Steer(all, drawing(), () => {}, undefined, (p) => p.y < 4 && p.z > 8 ? 0 : null);
    s.want = { eye: [0, 5, 10], to: [0, 0, 0] };
    s.turn(0, -80);
    expect(new THREE.Vector3(...s.want.eye).length()).toBeCloseTo(Math.sqrt(125), 8);
    expect(s.want.eye[1]).toBeGreaterThanOrEqual(4);
  });
  it("keeps clearance temporary across a one-pixel vertical move", () => {
    const s = new Steer(all, drawing(), () => {}, undefined, (p) => p.x < -3 && p.y < 8 ? 0 : null);
    s.want = { eye: [0, 5, 10], to: [0, 0, 0] };
    s.turn(100, 0);
    expect(s.want.eye[1]).toBeGreaterThanOrEqual(8);
    s.move(0, 1, 800);
    s.turn(-100, 0);
    expect(s.want.eye[1] - s.want.to[1]).toBeCloseTo(5, 6);
  });
  it("forgets what a turn went over once a hand or a key has moved the picture: the next turn begins from what one sees", () => {
    for (const pace of [PACE.hand, PACE.keys]) {
      const s = new Steer(all, drawing(), () => {}, undefined, (p) => (p.x < -3 && p.y < 8 ? 0 : null));
      s.want = { eye: [0, 5, 10], to: [0, 0, 0] };
      const high = () => s.want.eye[1] - s.want.to[1];
      s.grip();
      s.turn(100, 0);
      const over = high();
      expect(over).toBeGreaterThan(7.9);
      s.grip();
      for (let i = 0; i < 60; i++) s.move(-10, 0, 800, pace);
      expect(s.want.eye[0]).toBeGreaterThan(-3);
      expect(high()).toBeCloseTo(over, 6);
      s.grip();
      for (let i = 0; i < 9; i++) s.turn(3, 0), s.move(0, 3, 800);
      expect(high()).toBeCloseTo(over, 6);
    }
  });
});

it("does not dolly at the edge of an interior after turning", () => {
  const b = { ...all[0], x: 0, y: 0, z: 0, w: 8, d: 8, high: 4 };
  const s = new Steer([b], drawing(), () => {});
  s.view = { ...s.view, what: "inside", id: b.id };
  s.want = { eye: [0, 7, 10], to: [0, 2, 0] };
  s.move(0, 800, 800);
  s.turn(300, 0);
  const eye = new THREE.Vector3(...s.want.eye);
  const sight = new THREE.Vector3(...s.want.to).sub(eye).normalize();
  s.move(0, 800, 800);
  expect(new THREE.Vector3(...s.want.eye).sub(eye).dot(sight)).toBeCloseTo(0, 8);
});
