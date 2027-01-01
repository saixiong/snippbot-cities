/**
 * What one can press in Labyrinth, against the city as it is drawn (dev/laby-views-sight.ts): from every building's own
 * view, with the eye where the page puts it, the buildings one sees can be pressed. Audit r47: the rough outlines of roads,
 * boughs and the Elders' heads had refused nine of ten of them, from 143 views every one, while the browser check passed.
 * Audit r57: ground beside a house, and a cap or a bough over it, were taken for the house.
 */
import * as THREE from "three";
import { expect, it } from "vitest";
import { Sight } from "../dev/laby-views-sight";
import { HOMES } from "../src/laby/homes";
import { keepOut } from "../src/laby/page/eye";
import { meant, PATCH } from "../src/laby/page/probe";
import { blockedPick, solidAlong } from "../src/laby/page/solid";
import { viewFor } from "../src/laby/page/views";
import { seenAs } from "../src/laby/page/whose";
import { Rooms } from "../src/laby/rooms/index";
import { shapeOf } from "../src/laby/shape";
import { FIRST_VIEW, World } from "../src/laby/world";

const V = (p: readonly number[]) => new THREE.Vector3(p[0], p[1], p[2]);
const eyeOf = (h: (typeof HOMES)[number]) => {
  const v = viewFor(h.id, h.door.p, shapeOf(h.id));
  return { e: V(keepOut(v.e)), a: V(v.a) };
};
const world = new World();
const sight = new Sight(world);
const rooms = new Rooms(new THREE.Scene(), null);
/** What a line from the eye meets first, and whose it is: an id, or null for nobody's. (Leaves aren't asked: Sight has none.) */
const drawnAt = (e: THREE.Vector3, d: THREE.Vector3, far = 400) => {
  const s = sight.hit(e.toArray(), d.toArray(), far, -1, (p) => V(p).distanceTo(e) < 1.6);
  return Number.isFinite(s.other) ? { p: e.clone().addScaledVector(d, s.other), id: rooms.drew(s.by) } : null;
};
/** whose each point is, as the page says it (page/scene.ts seenAround) */
const said = (pts: readonly (THREE.Vector3 | null)[], e: THREE.Vector3) => seenAs(world.drawn(), rooms, pts, e);
/** ... and by the triangles alone, without what the city draws for a house */
const drew = (pts: readonly (THREE.Vector3 | null)[], e: THREE.Vector3) =>
  seenAs(world.drawn(), { drew: (w) => rooms.drew(w), within: () => null }, pts, e);
/** The lines through the pixels of a patch (probe.ts) round this one, in a picture 800 pixels high. */
const PIXEL = (2 * Math.tan(THREE.MathUtils.degToRad(FIRST_VIEW.fov / 2))) / 800;
const patch = (d: THREE.Vector3) => {
  const r = new THREE.Vector3(-d.z, 0, d.x).normalize();
  const u = r.clone().cross(d);
  const at = (i: number) => (i - (PATCH >> 1)) * PIXEL;
  return Array.from({ length: PATCH * PATCH }, (_, i) =>
    d
      .clone()
      .addScaledVector(r, at(i % PATCH))
      .addScaledVector(u, at(Math.floor(i / PATCH)))
      .normalize(),
  );
};
/** as it was: the smallest round a point lies in, or stands out from by 0.8 and a part of its size */
const before = (p: THREE.Vector3): string | null => {
  let best: { id: string; how: number } | null = null;
  for (const q of rooms.picks) {
    const place = !q.id.startsWith("home-");
    const [side, up] = place ? [0, 0.8] : [0.8 + q.r * 0.2, 0.8 + q.r * 0.5];
    const over = Math.max(q.y0 - p.y, p.y - q.y1, 0);
    const off = Math.max(Math.hypot(p.x - q.x, p.z - q.z) - q.r, 0);
    if (over > up || off > side) continue;
    const how = (place ? 1000 : over + off > 0.8 ? 500 : 0) + q.r + (over + off > 0.8 ? over + off : 0);
    if (!best || how < best.how) best = { id: q.id, how };
  }
  return best && best.id;
};

/** and the patch as it was: whatever eight of its 81 points were named for */
const meantBefore = (ids: (string | null)[]) => {
  const many = new Map<string, number>();
  for (const id of ids) if (id) many.set(id, (many.get(id) ?? 0) + 1);
  const [best] = [...many].sort((a, b) => b[1] - a[1]);
  return best && best[1] >= 8 ? best[0] : null;
};

it("the buildings one sees can be pressed, and those one doesn't see can't", { timeout: 300_000 }, () => {
  let [seen, refused, refusedBefore, rough, hidden, through, throughBefore, roughly] = [0, 0, 0, 0, 0, 0, 0, 0];
  const views = HOMES.filter((_, i) => i % 14 === 0);
  const none: string[] = [];
  for (const h of views) {
    const { e, a } = eyeOf(h);
    const f = a.clone().sub(e).normalize();
    let [here, ok] = [0, 0];
    for (const q of HOMES) {
      const way = V(q.p).sub(e);
      const l = way.length();
      if (l > 220 || l < 6 || way.clone().normalize().dot(f) < 0.8) continue;
      const side = new THREE.Vector3(way.z, 0, -way.x).normalize();
      for (const [u, z] of [
        [0, 0],
        [0.6, 0.2],
        [-0.6, -0.2],
      ]) {
        const d = V(q.p)
          .addScaledVector(side, u * q.r)
          .add(new THREE.Vector3(0, z * q.h, 0))
          .sub(e)
          .normalize();
        const s = sight.hit(e.toArray(), d.toArray(), l + q.r + 2, q.n + 1, (p) => V(p).distanceTo(e) < 1.6);
        const isSeen = Number.isFinite(s.own) && s.own <= s.other + 0.3;
        // something drawn stands before it on that line, and nothing of it is seen there; well before one whose body the city
        // draws, since a trunk's bark or a hat right there may be its own
        const bark = q.form === "hollow" || q.form === "parasol";
        const isHidden = bark ? !Number.isFinite(s.own) && s.other < l - q.r - 8 : !isSeen && Number.isFinite(s.other);
        if (!isSeen && !isHidden) continue;
        const drawn = patch(d).map((w) => drawnAt(e, w));
        const points = drawn.map((x) => x && x.p);
        const named = meant(said(points, e)) === q.id;
        const was = meantBefore(points.map((x) => x && before(x))) === q.id;
        if (isHidden) {
          // (a corner of it may show in the patch: then it may be meant)
          if (drawn.some((x) => x?.id === q.id)) continue;
          hidden++;
          if (named) through++;
          if (was) throughBefore++;
          if (!blockedPick(e, d, l)) roughly++;
          continue;
        }
        here++;
        if (named) ok++;
        if (!was) refusedBefore++;
        if (blockedPick(e, d, s.own)) rough++;
      }
    }
    seen += here;
    refused += here - ok;
    if (here > 4 && ok < here / 2) none.push(`${h.id}: ${ok} of ${here}`);
  }
  console.log({ seen, refused, refusedBefore, rough, hidden, through, throughBefore, roughly });
  expect(seen).toBeGreaterThan(500);
  expect(none).toEqual([]);
  expect(refused / seen).toBeLessThan(0.02);
  expect(hidden).toBeGreaterThan(500);
  expect(through / hidden).toBeLessThan(0.001);
  expect(throughBefore / hidden).toBeGreaterThan(0.002); // planted: the rule before this one fails it
  // the rough outlines refuse as few; but they let one press through what is thin, so nobody is named by them while the card can't
  // be asked (scene.ts under, tests/laby-scene-start.test.ts)
  expect(rough / seen).toBeLessThan(0.02);
  expect(roughly / hidden).toBeGreaterThan(0.2); // planted: they alone would fail this
});

it("a press on the ground never means the eye itself, from any building's view", () => {
  const at: string[] = [];
  for (const h of HOMES) {
    const { e, a } = eyeOf(h);
    if ((solidAlong(e, a.sub(e).normalize(), 1500) ?? 9) < 0.5) at.push(h.id);
  }
  expect(at).toEqual([]);
});

it(
  "each point is named for the house that is drawn there, never for another, and bare ground, a cap or a bough for none",
  { timeout: 300_000 },
  () => {
    const o = { house: 0, right: 0, wrong: 0, none: 0, bare: 0, false: 0 };
    const [now, was, ms] = [{ ...o }, { ...o }, [] as number[]];
    let [city, leaves, leafy] = [0, 0, 0];
    // (each tuft of leaves: its middle and half its width)
    const { tufts } = sight as unknown as { tufts: Float32Array };
    for (const h of HOMES.filter((_, i) => i % 14 === 0)) {
      const { e, a } = eyeOf(h);
      const f = a.clone().sub(e).normalize();
      const r = new THREE.Vector3(-f.z, 0, f.x).normalize();
      const u = r.clone().cross(f);
      const drawn: NonNullable<ReturnType<typeof drawnAt>>[] = [];
      for (let x = -0.5; x <= 0.5; x += 0.05)
        for (let y = -0.3; y <= 0.3; y += 0.05) {
          const d = drawnAt(e, f.clone().addScaledVector(r, x).addScaledVector(u, y).normalize());
          // what the city draws for a house, the bark of a hollow or the hat of a mushroom, isn't told apart here
          if (d && !d.id && rooms.within(d.p.toArray())) city++;
          else if (d) drawn.push(d);
        }
      const points = drawn.map((d) => d.p);
      const t = performance.now();
      const got = said(points, e);
      ms.push(performance.now() - t);
      for (const [i, { id, p }] of drawn.entries())
        for (const [n, by] of [
          [now, got[i]],
          [was, before(p)],
        ] as const) {
          if (id) (n.house++, by === id ? n.right++ : by ? n.wrong++ : n.none++);
          else (n.bare++, by && n.false++);
        }
      // a tuft of leaves before a house, with nothing before it: where it is, is no house
      const front: THREE.Vector3[] = [];
      for (let i = 0; i < tufts.length; i += 4) {
        const p = V(tufts.subarray(i, i + 3) as unknown as number[]);
        const way = p.clone().sub(e);
        const l = way.length();
        if (l > 150 || l < 6 || way.normalize().dot(f) < 0.8) continue;
        const d = drawnAt(e, way);
        if (d?.id && d.p.distanceTo(e) > l) front.push(p);
      }
      leaves += front.length;
      leafy += said(front, e).filter((id) => id).length;
    }
    console.log({ now, was, city, leaves, leafy, "ms for a picture's points": ms.sort((x, y) => x - y)[ms.length >> 1] });
    expect(now.house).toBeGreaterThan(1000);
    expect(now.bare).toBeGreaterThan(10_000);
    // (r57 looked up what these 571 are: 542 bark, hats and stalks, the other 29 steps and boughs right against them)
    expect(city / now.bare).toBeLessThan(0.05);
    expect(now.right / now.house).toBeGreaterThan(0.99);
    expect(now.wrong / now.house).toBeLessThan(0.003);
    expect(now.false / now.bare).toBeLessThan(0.005);
    expect(leaves).toBeGreaterThan(500);
    expect(leafy / leaves).toBeLessThan(0.1); // (those that grow on its very wall)
    expect(was.right / was.house).toBeLessThan(0.95); // planted: the old rule fails these
    expect(was.false / was.bare).toBeGreaterThan(0.03);
  },
);

it("a wall is the house, a hand's breadth beside or over it is not (audit r57 A2)", () => {
  let [n, steps, walls] = [0, 0, 0];
  for (const h of HOMES.filter((q, i) => i % 5 === 0 && q.form !== "hollow" && q.form !== "parasol")) {
    const beside = [new THREE.Vector3(h.p[0] + h.r + 3, h.p[1], h.p[2]), new THREE.Vector3(h.p[0], h.p[1] + h.h + 3, h.p[2])];
    const eye = beside[0].clone().add(new THREE.Vector3(20, 5, 0));
    // where these happen to lie on something of the house (a step, an awning), they are the house's
    const own = drew(beside, eye);
    for (const [i, id] of said(beside, eye).entries()) if (own[i] !== h.id) (expect(id).not.toBe(h.id), n++);
      else steps++;
    // and its wall, where one sees it from there
    const d = V(h.p).sub(eye).normalize();
    const s = sight.hit(eye.toArray(), d.toArray(), 60, h.n + 1);
    if (s.own < s.other) (expect(said([eye.clone().addScaledVector(d, s.own)], eye), h.id).toEqual([h.id]), walls++);
  }
  console.log({ beside: n, "its own there": steps, walls });
  expect(n).toBeGreaterThan(150);
  expect(steps / n).toBeLessThan(0.1);
  expect(walls).toBeGreaterThan(50);
});
