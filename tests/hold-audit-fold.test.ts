// @vitest-environment jsdom
/**
 * Audit (lane audit, r26 A1 and A2): what folds out of the way comes back exactly. The real city (`World`) is built,
 * buildings are opened and closed through the rooms' own calls (`show`, `frame`, `move`, `exterior`) in the order a
 * visitor can make them, and at the end every number of the city's meshes must be what it was before.
 * - A1: a house opened and then, within the time it takes to close, standing in the way of the next one opened: the
 *   Folder must not keep the folded-to-a-point shape of the closing house as the one to stand up to.
 * - A2: two openings that fold the same cliff or castle triangles one after the other must not leave a hole.
 * A single opening and closing comes back exactly too (the check itself can pass).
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
// No card here: the rooms' picture of the world for their windows is not taken.
THREE.CubeCamera.prototype.update = () => {};
const renderer = {} as THREE.WebGLRenderer;

let world: World;
let BUILDINGS: typeof import("../src/hold/register").BUILDINGS;
let blockers: typeof import("../src/hold/rooms/view").blockers;
beforeAll(async () => {
  ({ BUILDINGS } = await import("../src/hold/register"));
  ({ blockers } = await import("../src/hold/rooms/view"));
  const { World } = await import("../src/hold/world");
  world = new World(true);
}, 600_000);

/** Every number of the city's meshes. */
const shot = () => new Map([...world.drawn.geo].map(([s, g]) => [s, (g.getAttribute("position").array as Float32Array).slice()]));
/** How many numbers differ from a shot, and the most by which one does. */
const diff = (was: ReturnType<typeof shot>) => {
  let [n, most] = [0, 0];
  for (const [s, g] of world.drawn.geo) {
    const a = g.getAttribute("position").array as Float32Array;
    const b = was.get(s)!;
    for (let i = 0; i < a.length; i++) {
      const d = Math.abs(a[i] - b[i]);
      if (d > 1e-6) (n++, (most = Math.max(most, d)));
    }
  }
  return { n, most: +most.toFixed(3) };
};
let clock = 100;
const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 2000);
/** Seconds of the city going on, a picture every thirtieth, the camera (when given) where it is. */
const run = (s: number, eye?: THREE.Vector3, at?: THREE.Vector3) => {
  for (let i = 0; i < s * 30; i++) {
    clock += 1 / 30;
    world.rooms.move(clock, 10, 1 / 30);
    if (eye && at) {
      camera.position.copy(eye);
      camera.lookAt(at);
      camera.updateMatrixWorld(true);
      world.rooms.frame(renderer, camera);
    }
  }
};
/** Puts every number back as it was, so that one case's damage doesn't spoil the next. */
const restore = (was: ReturnType<typeof shot>) => {
  for (const [s, g] of world.drawn.geo) {
    const attr = g.getAttribute("position") as THREE.BufferAttribute;
    (attr.array as Float32Array).set(was.get(s)!);
    attr.needsUpdate = true;
  }
};
/** One case: opens, closes, and says how many numbers differ at the end (or what broke on the way). */
const trial = (steps: () => void) => {
  const was = shot();
  let broke = "";
  try {
    steps();
    world.rooms.exterior();
    run(3);
  } catch (e) {
    broke = ` (broke: ${String(e).slice(0, 80)})`;
  }
  const d = diff(was);
  restore(was);
  return d.n || broke ? `${d.n} numbers differ, up to ${d.most}${broke}` : "";
};
/** Which numbers of the city's meshes a building folds while it is open (its own triangles and whatever stands in it). */
const foldedBy = (id: string) => {
  const was = shot();
  world.rooms.show(id, "all");
  run(1);
  const out = new Set<string>();
  for (const [s, g] of world.drawn.geo) {
    const a = g.getAttribute("position").array as Float32Array;
    const b = was.get(s)!;
    for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 1e-6) out.add(`${s}:${i}`);
  }
  world.rooms.exterior();
  run(3);
  restore(was);
  return out;
};
/** Pairs of these buildings that fold some of the same numbers that aren't either one's own. */
const sharing = (ids: readonly string[], own: (id: string) => Set<string>) => {
  const sets = new Map(ids.map((id) => [id, foldedBy(id)]));
  const out: [string, string, number][] = [];
  for (let i = 0; i < ids.length; i++)
    for (let j = i + 1; j < ids.length; j++) {
      const [a, b] = [ids[i], ids[j]];
      const [oa, ob] = [own(a), own(b)];
      let n = 0;
      for (const k of sets.get(a)!) if (sets.get(b)!.has(k) && !oa.has(k) && !ob.has(k)) n++;
      if (n) out.push([a, b, n]);
    }
  return out;
};
/** A building's own numbers in the city's meshes. */
const ownOf = (id: string) => {
  const out = new Set<string>();
  for (const p of world.drawn.pieces) if (p.id === id) for (const r of p.runs) for (let i = r.from * 3; i < r.to * 3; i++) out.add(`${r.stuff}:${i}`);
  return out;
};
const centre = (id: string) => {
  const b = BUILDINGS.find((x) => x.id === id)!;
  return new THREE.Vector3(b.x, b.y + b.high * 0.5, b.z);
};
/** Houses side by side where the first stands between an eye and the second: an eye behind it, a little up. */
const pairs = () => {
  const houses = BUILDINGS.filter((b) => b.kind === "house");
  const out: { a: string; b: string; eye: THREE.Vector3 }[] = [];
  for (const b of houses) {
    const a = houses.filter((o) => o !== b && o.tier === b.tier).sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z))[0];
    if (!a || Math.hypot(a.x - b.x, a.z - b.z) > 9) continue;
    const eye = centre(b.id).add(centre(a.id).sub(centre(b.id)).multiplyScalar(3)).add(new THREE.Vector3(0, 2, 0));
    if (blockers(eye, [centre(b.id)], b.id).includes(a.id)) out.push({ a: a.id, b: b.id, eye });
    if (out.length >= 3) break;
  }
  return out;
};

describe("audit r26: what folds comes back exactly", () => {
  it("one house opened and closed: every number as it was (the check can pass)", () => {
    const was = shot();
    const id = BUILDINGS.find((b) => b.kind === "house")!.id;
    world.rooms.show(id, "all");
    run(1.5);
    world.rooms.exterior();
    run(2.5);
    expect(world.rooms.open).toBeNull();
    expect(diff(was)).toEqual({ n: 0, most: 0 });
  }, 120_000);

  it("A1: a house still closing that stands in the way of the next one opened stands up whole again", () => {
    const found = pairs();
    expect(found.length).toBeGreaterThan(0);
    const bad: string[] = [];
    for (const { a, b, eye } of found) {
      let folded = false;
      const r = trial(() => {
        world.rooms.show(a, "all");
        run(0.3);
        // Within the 0.7 s it takes A to close, B is opened with A between the eye and B.
        world.rooms.show(b, "all");
        run(0.2, eye, centre(b));
        folded = world.rooms.folded.includes(a);
        run(2, eye, centre(b));
      });
      if (r) bad.push(`${a} before ${b}${folded ? " (folded out of the way)" : ""}: ${r}`);
    }
    expect(bad).toEqual([]);
  }, 300_000);

  it("A2: a castle tower, then one beside it that folds some of the same castle, then outside: no hole in the castle", () => {
    const towers = BUILDINGS.filter((b) => b.id.startsWith("castle-")).map((b) => b.id);
    const pairs2 = sharing(towers, ownOf);
    expect(pairs2.length).toBeGreaterThan(0);
    const bad: string[] = [];
    for (const [a, b, n] of pairs2.slice(0, 3)) {
      const r = trial(() => {
        world.rooms.show(a, "all");
        run(0.3);
        world.rooms.show(b, "all");
        run(1.5);
      });
      if (r) bad.push(`${a} then ${b} (${n} numbers both fold): ${r}`);
    }
    expect(bad).toEqual([]);
  }, 120_000);

  it("A2: two houses cut into the cliff side by side that fold the same cliff, one after the other: no hole", () => {
    const rock = BUILDINGS.filter((b) => b.house?.form === "rockface");
    // Of the nearest pairs of them, those that fold some of the same cliff.
    const close = rock
      .flatMap((b, i) => rock.slice(i + 1).map((a) => ({ a, b, d: Math.hypot(a.x - b.x, a.z - b.z) })))
      .sort((p, q) => p.d - q.d)
      .filter((p) => p.d < 16);
    const ids = [...new Set(close.flatMap((p) => [p.a.id, p.b.id]))];
    const share = sharing(ids, ownOf);
    const near = share.slice(0, 3).map(([a, b]) => ({ a: { id: a }, b: { id: b } }));
    const bad: string[] = [];
    let tried = 0;
    for (const { a, b } of near) {
      tried++;
      const r = trial(() => {
        world.rooms.show(a.id, "all");
        run(0.3);
        world.rooms.show(b.id, "all");
        run(1.5);
      });
      if (r) bad.push(`${a.id} then ${b.id}: ${r}`);
    }
    // (On 27251557f no two of them within 16 units fold the same cliff: then there is nothing to try, and it says so.)
    if (!tried) console.log("A2 cliff: no two houses cut into the cliff fold the same triangles");
    expect(bad).toEqual([]);
  }, 300_000);
});
