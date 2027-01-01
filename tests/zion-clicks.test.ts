/**
 * What a press in Zionnel means, on the real canyon with all its homes (src/zion/page/real.ts `pick`): what one sees, the
 * house itself and not the rock over it. What is drawn at a point is worked out in numbers here (rock, bones, cloth,
 * bridges, houses); in the browser the picture's own depth answers, held to the scene's triangles by dev/zion-depth.mjs.
 */
import * as THREE from "three";
import { beforeAll, describe, expect, it } from "vitest";
import type { P3 } from "../src/zion/base";
import { homeView, inThings, opened, thin } from "../src/zion/clearview";
import { HOMES } from "../src/zion/homes";
import { life, wordsOf } from "../src/zion/life/index";
import { ERRANDS, errandsReady, isOut, where } from "../src/zion/life/errands";
import { fronts } from "../src/zion/fronts";
import { Kit } from "../src/zion/kit";
import { inCloth } from "../src/zion/page/air";
import { isOwn, REACH } from "../src/zion/page/own";
import { RealScene, spotsOf } from "../src/zion/page/real";
import { depthOf } from "../src/zion/picture";
import { ROCKS, SKINS, toRock } from "../src/zion/plan";
import { inSkins, STOP, toSkull, toWire } from "../src/zion/ropes";
import { homesOf, SKULL_HOME } from "../src/zion/rooms/index";
import { Rig, sizeOf, viewOf } from "../src/zion/rooms/move";
import { shapeOf } from "../src/zion/rooms/shape";

/** How far off the first solid thing on a line is. */
const drawn = (o: THREE.Vector3, d: THREE.Vector3): number | null => {
  let next = 0;
  for (let t = 0.5; t < 1500; t += t < 300 ? 0.5 : 1) {
    const p: P3 = [o.x + d.x * t, o.y + d.y * t, o.z + d.z * t];
    if (inThings(p, -0.5) || inCloth(p, 0.3)) return t;
    if (t < next) continue;
    const off = Math.min(toRock(p, 12).off, toSkull(p), toWire(p, thin).off);
    if (off < 0) return t;
    next = t + off;
  }
  return null;
};
const homes = homesOf({ homes: HOMES });
const lib = { STOP, SKINS, SKULL_HOME, sizeOf, shapeOf, ROCKS, inSkins, toSkull, isOwn, REACH };
let scene: InstanceType<typeof RealScene>;
let rig: Rig;
const camera = new THREE.PerspectiveCamera(38, 1.6, 0.5, 6500);
let answer: (o: THREE.Vector3, d: THREE.Vector3) => number | null = drawn;
beforeAll(() => {
  const spots = spotsOf(lib as never, homes);
  scene = Object.assign(Object.create(RealScene.prototype), {
    camera, lib, homes, spots, frames: 9, shift: 0, riding: null, byId: new Map(homes.map((h) => [h.id, h])), spot: new Map(spots.map((s) => [s.id, s])),
    ruleOf: new Map(spots.filter((s) => s.home && (s.kind !== "stop" || s.home === `stop:${s.id}`)).map((s) => [s.home!, s.id])),
    canvas: { getBoundingClientRect: () => ({ width: 1280, height: 800 }) },
    picture: {
      depthAt: (x: number, y: number) => {
        const c = new THREE.Raycaster();
        c.setFromCamera(new THREE.Vector2(x * 2 - 1, 1 - y * 2), camera);
        return answer(c.ray.origin, c.ray.direction);
      },
    },
  });
});
const lookAt = (id: string, k = 1) => {
  const h = homes.find((x) => x.id === id)!;
  const v = homeView(h, shapeOf(h), viewOf(shapeOf(h), "exterior", 38));
  rig = new Rig({ ...v, far: v.far * k });
  rig.place(camera);
  camera.updateMatrixWorld();
};
const at = (p: P3): [number, number] => {
  const q = new THREE.Vector3(...p).project(camera);
  return [((q.x + 1) / 2) * 1280, ((1 - q.y) / 2) * 800];
};
const small = homes.filter((h) => /^(home|stall):/.test(h.id) && !opened(shapeOf(h)));

describe("what a press means", () => {
  it("a house that is seen from its own view opens when its middle is pressed", () => {
    let [seen, right] = [0, 0];
    const wrong: string[] = [];
    for (const h of small.filter((_, i) => i % 2 === 0)) {
      lookAt(h.id);
      const z = sizeOf(shapeOf(h));
      const mid = new THREE.Vector3(...z.mid);
      const way = mid.clone().sub(camera.position);
      const far = way.length();
      const d = drawn(camera.position, way.normalize());
      // what is drawn there is the house itself
      if (d === null || Math.abs(d - far) > Math.max(z.r, (z.hi - z.lo) / 2)) continue;
      seen++;
      const id = scene.pick(...at(z.mid));
      if (id === h.id) right++;
      else wrong.push(`${h.id} → ${id}`);
    }
    console.log({ seen, right, wrong: wrong.slice(0, 5) });
    expect(seen).toBeGreaterThan(140);
    expect(right / seen).toBeGreaterThan(0.97);
  }, 60000);

  it("nothing is opened through what stands before it; planted: without asking what is drawn, much is", () => {
    const hidden = () => {
      let [n, asked] = [0, 0];
      for (const h of small.filter((_, i) => i % 40 === 0)) {
        lookAt(h.id, 4);
        for (let x = 60; x < 1280; x += 150)
          for (let y = 60; y < 800; y += 120) {
            const id = scene.pick(x, y);
            const home = homes.find((q) => q.id === id);
            if (!home) continue;
            asked++;
            const z = sizeOf(shapeOf(home));
            const ray = (scene as unknown as { ray(x: number, y: number): THREE.Ray }).ray(x, y);
            const far = new THREE.Vector3(...z.mid).sub(ray.origin).dot(ray.direction);
            if ((drawn(ray.origin, ray.direction) ?? Infinity) < far - Math.max(z.r, (z.hi - z.lo) / 2) - 2.5) n++;
          }
      }
      return { n, asked };
    };
    const now = hidden();
    answer = () => null;
    const planted = hidden();
    answer = drawn;
    console.log({ now, planted });
    expect(now.asked).toBeGreaterThan(10);
    expect(now.n).toBe(0);
    expect(planted.n).toBeGreaterThan(5);
  }, 60000);

  /** What the front of a house draws: the corners of its triangles, three by three. */
  const frontOf = (h: (typeof homes)[0]) => {
    const [k, g] = [new Kit(), new Kit()];
    fronts(k, g, [], [h]);
    return [...k.parts.values(), ...g.parts.values()].flatMap((p) => p.pos);
  };
  /** One sees that very point there, whatever it is. */
  const seeing = <T>(p: P3, ask: () => T): T => {
    const far = new THREE.Vector3(...p).distanceTo(camera.position);
    answer = () => far;
    const is = ask();
    answer = drawn;
    return is;
  };

  it("the rock over a house and the ground before it are what they are, not the house", () => {
    const o: Record<string, [number, number]> = {};
    for (const h of small.filter((q, i) => i % 3 === 0 && q.id.startsWith("home:"))) {
      const z = sizeOf(shapeOf(h));
      const front = frontOf(h);
      // (a crest or a gable of its own there is the house: nothing of it is near the points that are tried)
      const tri = new THREE.Triangle();
      const near = new THREE.Vector3();
      const bare = (p: P3) => {
        const q = new THREE.Vector3(...p);
        for (let i = 0; i < front.length; i += 9) {
          tri.a.fromArray(front, i);
          tri.b.fromArray(front, i + 3);
          tri.c.fromArray(front, i + 6);
          if (tri.closestPointToPoint(q, near).distanceTo(q) < 0.6) return false;
        }
        return true;
      };
      lookAt(h.id);
      for (const up of [0.8, 1.5, 2.4, 3.5, -1.5])
        for (const [x, zz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const p: P3 = [z.mid[0] + (x * z.r) / 2, h.sill[1] + (up > 0 ? z.hi : z.lo) + up, z.mid[2] + (zz * z.r) / 2];
          if (!bare(p)) continue;
          const n = (o[up] ??= [0, 0]);
          n[0]++;
          if (seeing(p, () => scene.pick(...at(p))) === h.id) n[1]++;
        }
    }
    console.log(o);
    for (const [tried, taken] of Object.values(o)) {
      expect(tried).toBeGreaterThan(25);
      expect(taken).toBe(0);
    }
  });

  it("a house is all that its front draws, also what stands out past its rooms: a crest, a gable, an awning", () => {
    let [tried, right, past, reach] = [0, 0, 0, -9];
    const wrong: string[] = [];
    for (const h of small.filter((q) => q.build !== "bone")) {
      const z = sizeOf(shapeOf(h));
      const front = frontOf(h);
      lookAt(h.id);
      for (let i = 0; i < front.length; i += 3) {
        const far = new THREE.Vector3(front[i], front[i + 1], front[i + 2]).distanceTo(new THREE.Vector3(...z.mid));
        reach = Math.max(reach, far - Math.hypot(z.r, (z.hi - z.lo) / 2));
      }
      for (let i = 0; i < front.length; i += 9 * 29) {
        const p = [0, 1, 2].map((a) => (front[i + a] + front[i + 3 + a] + front[i + 6 + a]) / 3) as P3;
        tried++;
        if (new THREE.Vector3(...p).distanceTo(new THREE.Vector3(...z.mid)) > Math.max(z.r, (z.hi - z.lo) / 2) * 1.1) past++;
        const id = seeing(p, () => scene.pick(...at(p)));
        // (a smaller one may stand against it)
        const other = homes.find((q) => q.id === id);
        if (id === h.id || (other && isOwn(other, p, 0.5))) right++;
        else wrong.push(`${h.id} → ${id}`);
      }
    }
    console.log({ tried, past, right, reach, wrong: wrong.slice(0, 5) });
    expect(past).toBeGreaterThan(200);
    expect(right).toBe(tried);
    expect(reach).toBeLessThan(REACH[0]);
  });

  it("a name goes when a rock stands close before its building, and stays while one sees the building", () => {
    const o = { names: 0, hidden: 0, shown: 0, own: 0, over: 0 };
    for (const h of small.filter((_, i) => i % 6 === 0)) {
      lookAt(h.id);
      const z = sizeOf(shapeOf(h));
      const mid = new THREE.Vector3(...z.mid);
      const far = mid.distanceTo(camera.position);
      const r = Math.hypot(z.r, (z.hi - z.lo) / 2);
      if (far < r + 6) continue;
      o.names++;
      // a rock face two units before the nearest that any wall of it can be
      answer = () => far - r - 2;
      const own = mid.clone().sub(camera.position).normalize().multiplyScalar(far - r - 2).add(camera.position);
      if (isOwn(h, own.toArray() as P3, 0.3)) o.own++;
      else if (scene.tagAt(h.id) === null) o.hidden++;
      // the building itself: its walls, or nothing before its middle
      answer = () => far - 0.1;
      if (scene.tagAt(h.id)) o.shown++;
      answer = drawn;
      // pointed at where one sees a wall of it: the name is there, and what is pressed is what it says
      const front = frontOf(h);
      if (h.build === "bone" || !front.length) continue;
      const p = [0, 1, 2].map((a) => (front[a] + front[3 + a] + front[6 + a]) / 3) as P3;
      o.over++;
      seeing(p, () => scene.tag(h.id, ...at(p)));
      const name = seeing(p, () => scene.tagAt(h.id));
      expect(name, h.id).not.toBeNull();
      Object.assign(scene, { tagged: null });
    }
    // the audit's: a house of 3 at 600, and a rock 8 before it
    const h = homes.find((q) => q.id.startsWith("home:") && Math.max(sizeOf(shapeOf(q)).r, 3) === 3)!;
    const z = sizeOf(shapeOf(h));
    camera.position.set(z.mid[0], z.mid[1], z.mid[2] + 600);
    camera.lookAt(...z.mid);
    camera.updateMatrixWorld();
    answer = () => 592;
    const audit = scene.tagAt(h.id);
    answer = () => 599;
    expect(scene.tagAt(h.id)).not.toBeNull();
    answer = drawn;
    console.log(o, { audit });
    expect(audit).toBeNull();
    expect(o.names).toBeGreaterThan(60);
    expect(o.hidden + o.own).toBe(o.names);
    expect(o.own).toBeLessThan(o.names / 10);
    expect(o.shown).toBe(o.names);
    expect(o.over).toBeGreaterThan(60);
  });
});

describe("who somebody is", () => {
  it("is said of who one sees at that point, by an open house too; not through a wall, nor for a house a little behind them", () => {
    const o = { tried: 0, city: 0, open: 0, house: 0, rock: 0, cut: 0, behind: 0, riding: 0 };
    const [city, open] = [{ room: null }, { room: { mid: [0, 0, 0], reach: 9 } }];
    for (const h of small.filter((_, i) => i % 12 === 0)) {
      lookAt(h.id);
      const z = sizeOf(shapeOf(h));
      const far = drawn(camera.position, new THREE.Vector3(...z.mid).sub(camera.position).normalize());
      // what one sees at the house's middle is the house
      if (far === null || scene.pick(...at(z.mid)) !== h.id) continue;
      o.tried++;
      /** somebody stands so far before what is drawn there */
      const who = (before: number, steer: object, riding: object | null = null) => {
        Object.assign(scene, { life: { person: () => ({ words: "Rosy", far: far - before }) }, steer, riding });
        return scene.person(...at(z.mid)) === "Rosy" ? 1 : 0;
      };
      o.city += who(1, city);
      o.open += who(1, open);
      o.house += who(3, city); // past them one sees the house, and means it
      o.behind += who(-2, city) + who(-2, open);
      o.riding += who(1, open, {});
      // the same with bare rock behind them: close by somebody is meant too, but by an open house who stood there was cut away
      const { homes: all, spots } = scene as unknown as { homes: unknown; spots: unknown };
      Object.assign(scene, { homes: [], spots: [] });
      o.rock += who(3, city);
      o.cut += who(3, open);
      Object.assign(scene, { homes: all, spots });
    }
    Object.assign(scene, { life: null, steer: null, riding: null });
    console.log(o);
    const n = o.tried;
    expect(n).toBeGreaterThan(20);
    expect(o).toEqual({ tried: n, city: n, open: n, house: 0, rock: n, cut: 0, behind: 0, riding: 0 });
  });
  it("is said of everybody out of doors: a name or a calling, and what they do", async () => {
    await errandsReady;
    let named = 0;
    for (const e of ERRANDS) {
      const w = wordsOf(e, 40);
      expect(w.length, e.id).toBeGreaterThan(20);
      expect(w, e.id).not.toMatch(/undefined|null|NaN/);
      if (!/^(A |One of )/.test(w)) named++;
      expect(where(e, 40, false).at.every(Number.isFinite), e.id).toBe(true);
    }
    expect(ERRANDS.length).toBeGreaterThan(5000);
    // those with a home in the books have a name there; who lives in the tents' lanes isn't in them
    expect(named / ERRANDS.length).toBeGreaterThan(0.4);
  }, 60000);
  it("somebody on the line is found, the nearest; nobody beside it", async () => {
    const mat = new THREE.MeshBasicMaterial();
    const l = life({ small: false, stuff: { plain: mat, glow: mat } });
    await l.ready;
    let [found, tried] = [0, 0];
    for (const e of ERRANDS.filter((_, i) => i % 400 === 7)) {
      const n = where(e, 40, false);
      if (n.hidden) continue;
      const eye = new THREE.Vector3(n.at[0] + 12, n.at[1] + 6, n.at[2] + 9);
      l.tick(40, 13, eye);
      l.tick(40.1, 13, eye);
      const now = where(e, 40.1, false);
      if (now.hidden || !isOut(e, 13)) continue;
      tried++;
      const way = new THREE.Vector3(now.at[0], now.at[1] + (now.seated ? 0.35 : 0.5), now.at[2]).sub(eye);
      const who = l.person(eye, way.clone().normalize(), 220);
      expect(who, e.id).not.toBeNull();
      if (who!.words === wordsOf(e, 40.1)) found++;
      // another may stand nearer on the same line, never one further off
      expect(who!.far).toBeLessThan(way.length() + 0.6);
      expect(l.person(eye, new THREE.Vector3(0, 1, 0), 220)).toBeNull();
    }
    console.log({ tried, found });
    expect(tried).toBeGreaterThan(5);
    expect(found / tried).toBeGreaterThan(0.6);
    mat.dispose();
  }, 60000);
});

it("the depth's four bytes read back to what three wrote into them", () => {
  for (const depth of [0.001, 0.25, 0.5, 0.987654, 0.99999]) {
    // three's packDepthToRGBA, as the card does it: each byte holds what the one before it couldn't
    const bytes: number[] = [];
    let left = depth * 256;
    for (let i = 0; i < 4; i++) {
      bytes.push(Math.floor(left));
      left = (left - Math.floor(left)) * 256;
    }
    expect(depthOf(bytes)).toBeCloseTo(depth, 7);
  }
});
