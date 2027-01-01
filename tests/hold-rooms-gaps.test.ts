/**
 * Lane rooms, review 15: no great floor stays bare. On every floor of the places and of a tenth of the houses, the
 * largest empty circle is no wider than four and a half metres. Planted fault: the same floors without their furniture.
 */
import * as THREE from "three";
import { beforeAll, describe, expect, it } from "vitest";
import { castle, keeps, spires } from "../src/hold/castle";
import { Kit, type Stuff } from "../src/hold/kit";
import { STEP } from "../src/hold/layout";
import { places } from "../src/hold/places";
import { BUILDINGS, type Drawn } from "../src/hold/register";
import type { Stuffs } from "../src/hold/stuff";
import { city } from "../src/hold/town";
import { emptiest, MOST_EMPTY } from "../src/hold/rooms/gaps";
import { prepare, type Prepared } from "../src/hold/rooms/open";
import { depth as depthOf } from "../src/hold/shape";

const plain = new Proxy({}, { get: () => new THREE.MeshBasicMaterial() }) as Stuffs;
const all: Prepared[] = [];
beforeAll(() => {
  const k = new Kit();
  city(k);
  castle(k);
  keeps(k);
  spires(k);
  places(k);
  const big = k.meshes(plain);
  const drawn: Drawn = { pieces: k.pieces, doors: k.doors, geo: new Map(big.children.map((m) => [m.userData.stuff as Stuff, (m as THREE.Mesh).geometry])) };
  for (const [i, b] of BUILDINGS.entries()) {
    if (b.kind !== "place" && i % 10) continue;
    const p = prepare(drawn, b.id, plain);
    if (!p) continue;
    while (!p.inside.ready) p.inside.build();
    all.push(p);
  }
}, 600_000);
/** Floors at least 12 m across both ways, under a roof. */
const great = (p: Prepared) =>
  p.inside.storeys.flatMap((s, i) => {
    if (s.open) return [];
    const xs = s.outline.flat().map((q) => q[0]);
    const zs = s.outline.flat().map((q) => q[1]);
    return Math.max(...xs) - Math.min(...xs) >= 12 && Math.max(...zs) - Math.min(...zs) >= 12 ? [i] : [];
  });
describe("great floors", () => {
  it("have no stretch of bare floor longer than four and a half metres", () => {
    const bad: string[] = [];
    let n = 0;
    for (const p of all)
      for (const i of great(p)) {
        n++;
        const g = p.inside.gap(i);
        if (g > MOST_EMPTY + STEP * 2) bad.push(`${p.b.id} floor ${i + 1} (${p.inside.storeys[i].kind}): ${g.toFixed(1)} m bare`);
      }
    console.log(`great floors looked at: ${n}`);
    expect(n).toBeGreaterThan(10);
    expect(bad).toEqual([]);
  });
  it("planted fault: the same floors without their furniture are caught", () => {
    let caught = 0;
    // The plain floor grids, furniture taken away.
    for (const p of all)
      for (const i of great(p)) {
        const s = p.inside.storeys[i];
        const bare = s.solid.copy();
        bare.ok.fill(0);
        s.solid.each((x, z, n) => {
          if (Math.max(...s.outline.map((pts) => depthOf(pts, x, z))) > 0.3) bare.ok[n] = 1;
        });
        if ((emptiest(bare)?.r ?? 0) * 2 > MOST_EMPTY + STEP * 2) caught++;
      }
    expect(caught).toBeGreaterThan(5);
  });
});
