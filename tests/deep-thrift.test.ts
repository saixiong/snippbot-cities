/** Leaving out what can't be seen must not change what is seen, nor what an opened or grown building finds in the city. */
import { beforeAll, expect, test } from "vitest";
import * as THREE from "three";
import { piecesOf } from "../src/deep/alone";
import { RISES, rockAt } from "../src/deep/crests";
import { Models } from "../src/deep/grow";
import { Kit } from "../src/deep/kit";
import { BUILDINGS } from "../src/deep/register";
import { stuffs, weather } from "../src/deep/stuff";
import { buried, thrifty } from "../src/deep/thrift";
import { city } from "../src/deep/town";

let group: THREE.Group;
let pieces: Kit["pieces"];
beforeAll(() => {
  const k = new Kit();
  city(k, new Kit());
  pieces = k.pieces;
  group = k.meshes(stuffs(weather()));
}, 120_000);
const all = () => group.children as THREE.Mesh[];
const copy = () =>
  all().map((m) =>
    (m.geometry.getAttribute("position").array as Float32Array).slice(),
  );

test("the city keeps its corners, and only what is in the rock isn't drawn", () => {
  const was = copy();
  let [many, gone, corners, wrong, open] = [0, 0, 0, 0, 0];
  all().forEach((m, n) => {
    const g = m.geometry;
    thrifty(g);
    const p = g.getAttribute("position").array;
    expect(p).toEqual(was[n]);
    const looks = ["position", "normal", "color", "win"].flatMap(
      (x) => g.getAttribute(x) ?? [],
    );
    const ix = g.index!.array;
    corners += new Set(ix).size;
    // What is drawn are the old triangles in the old order, each corner with its old look; the others are missing.
    let to = 0;
    for (let i = 0; i < p.length / 3; i += 3) {
      many++;
      const here = [0, 1, 2].every((c) =>
        looks.every((a) => {
          for (let k = 0; k < a.itemSize; k++)
            if (a.array[ix[to + c] * a.itemSize + k] !== a.array[(i + c) * a.itemSize + k]) return false; // prettier-ignore
          return true;
        }),
      );
      if (here) {
        to += 3;
        continue;
      }
      gone++;
      // Anywhere on it there is rock over it.
      for (let q = 0; q < 12; q++) {
        const [u, v] = [(q * 0.37) % 1, (q * 0.61) % 1];
        const [f, h] = u + v > 1 ? [1 - u, 1 - v] : [u, v];
        const [x, y, z] = [0, 1, 2].map((k) => p[i * 3 + k] + (p[i * 3 + 3 + k] - p[i * 3 + k]) * f + (p[i * 3 + 6 + k] - p[i * 3 + k]) * h); // prettier-ignore
        if (rockAt(x, z) < y) open++;
      }
    }
    if (to !== ix.length) wrong++;
  });
  expect({ wrong, open }).toEqual({ wrong: 0, open: 0 });
  expect(gone).toBeGreaterThan(20_000);
  expect(corners).toBeLessThan(many * 3 * 0.8);
});
test("a triangle over a lane isn't in the rock, though its corners are", () => {
  const { b, P } = RISES.filter((r) => r.great).sort(
    (a, c) => c.P[4][3][1] - a.P[4][3][1],
  )[0];
  const next = RISES.find((r) => r.b.u0 === b.u0 && r.b.t0 === b.t1);
  expect(next).toBeTruthy();
  const deep = (P: (typeof RISES)[number]["P"]) => {
    const [x, y, z] = P[P.length >> 1][P[0].length >> 1];
    return [x, y - 6, z];
  };
  const [a, c] = [deep(P), deep(next!.P)];
  const y = Math.min(a[1], c[1]);
  const tri = [a[0], y, a[2], c[0], y, c[2], a[0], y - 0.2, a[2]];
  expect(buried(tri, 0)).toBe(false);
  expect(buried([...tri.slice(0, 3), ...tri.slice(0, 3), ...tri.slice(6)], 0)).toBe(true); // prettier-ignore
});
test("a house that grew and shrank again is as it was, and all of it is drawn in between", () => {
  const was = copy();
  const models = new Models(group, piecesOf(pieces), []);
  const ids = BUILDINGS.filter((b) => b.house && models.pieces.has(b.id))
    .filter((_, i) => i % 97 === 0)
    .map((b) => b.id);
  expect(ids.length).toBeGreaterThan(4);
  models.set(Object.fromEntries(ids.map((id) => [id, 1])));
  const own = models.group.children as THREE.Mesh[];
  expect(own.length).toBeGreaterThan(0);
  for (const m of own) expect(m.geometry.index).toBeNull();
  models.set({});
  copy().forEach((p, n) => expect(p).toEqual(was[n]));
  models.destroy();
});
