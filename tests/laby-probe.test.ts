/** What the card's depth says about a building (page/probe.ts): read back right, and which one most of a small patch shows. */
import * as THREE from "three";
import { expect, it } from "vitest";
import { depthOf, meant, PATCH } from "../src/laby/page/probe";
import { seenAs } from "../src/laby/page/whose";

it("the depth's four bytes read back to what three wrote into them", () => {
  for (const depth of [0.001, 0.25, 0.5, 0.987654, 0.99999]) {
    const bytes: number[] = [];
    let left = depth * 256;
    for (let i = 0; i < 4; i++) (bytes.push(Math.floor(left)), (left = (left - Math.floor(left)) * 256));
    expect(depthOf(bytes[0], bytes[1], bytes[2], bytes[3])).toBeCloseTo(depth, 7);
  }
});
/** a patch as rows of what it shows: `h` home-1, `k` home-2, a point for what is no house (sky, ground, a cap, a leaf) */
const seen = (rows: string[]) => {
  expect(rows.map((r) => r.length)).toEqual(Array(PATCH).fill(PATCH));
  return [...rows.join("")].map((c) => (c === "h" ? "home-1" : c === "k" ? "home-2" : null));
};
const all = (row: string) => Array<string>(PATCH).fill(row);
it("a leaf, a rope or a thin bough before a house doesn't hide it, not even right under the pointer", () => {
  expect(meant(seen(all("hhhhhhhhh")))).toBe("home-1");
  expect(meant(seen(all("hhh...hhh")))).toBe("home-1");
  expect(meant(seen([...all("hhhhhhhhh").slice(0, 5), ...all(".........").slice(0, 4)]))).toBe("home-1");
});
it("a small house far off is meant when the pointer is right on it, and not beside it", () => {
  const row = all(".........");
  const small = ["...hhh...", "...hhh...", "...hhh..."];
  expect(meant(seen([...row.slice(0, 3), ...small, ...row.slice(0, 3)]))).toBe("home-1");
  // as many pixels of it as before, in a corner; and eight of 81 made a house of any ground (audit r57 A1)
  expect(meant(seen([...small.map((r) => r.slice(3) + "..."), ...row.slice(0, 6)]))).toBe(null);
  expect(meant(seen(["hhhhhhhh.", ...row.slice(0, 8)]))).toBe(null);
});
it("ground, sky, a cap or leaves that fill most of it mean no house", () => {
  expect(meant(seen(all(".........")))).toBe(null);
  expect(meant(seen(all("hh.......")))).toBe(null);
  expect(meant(seen(all("hhhh.....")))).toBe(null);
  expect(meant(seen([...all(".........").slice(0, 6), ...all("hhhhhhhhh").slice(0, 3)]))).toBe(null);
});
it("of two houses the one under the pointer, else the one that most of it shows", () => {
  expect(meant(seen(all("kkkkkhhhh")))).toBe("home-2");
  expect(meant(seen(all("kkkhhhhhh")))).toBe("home-1");
  expect(
    meant(seen(["hhhhhhhhh", "hhhhhhhhh", "hhhhhhhhh", "hhhk.khhh", "hhh.k.hhh", "hhhk..hhh", "hhhhhhhhh", "hhhhhhhhh", "hhhhhhhhh"])),
  ).toBe("home-1");
});
/** a wall of 4 by 4 of that house, at `z`, that sways by so much (the part of its tag after the point) */
const wall = (who: number, z: number, sway = 0) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([-2, -2, z, 2, -2, z, 2, 2, z, -2, 2, z], 3));
  g.setAttribute("tag", new THREE.Float32BufferAttribute(Array(4).fill(who + sway), 1));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return new THREE.Mesh(g);
};
it("a neighbour's washing that may sway as far as this wall doesn't take it (audit r60 A7)", () => {
  const names = { drew: (who: number) => (who ? `home-${who}` : null), within: () => null };
  const at = (z: number, all: THREE.Mesh[]) => seenAs(all, names, [new THREE.Vector3(0.3, 0.2, z)], new THREE.Vector3(0, 0, 40))[0];
  const both = [wall(1, 0), wall(2, 0.9, 0.99)];
  expect(at(0, both)).toBe("home-1");
  expect(at(0, both.reverse())).toBe("home-1");
  // what sways is still known where it has gone to, and nothing beyond that
  expect(at(2, both)).toBe("home-2");
  expect(at(2.6, both)).toBe(null);
});
