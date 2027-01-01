import * as THREE from "three";
import { expect, it } from "vitest";
import { supportHeight } from "../src/hold/rooms/inside";
import { rooms } from "../src/hold/rooms";
import { makeWorld } from "./hold-rooms-world";

it("places both Deepdraught workers at the top of the tiles while walking and standing", () => {
  const world = makeWorld();
  const r = rooms(world);
  r.instant = true;
  r.show("bod-m16-m16", "all");
  for (let i = 0; i < 50; i++) r.move(i / 30, 5, 1 / 30);
  const inside = r.prepared()!.inside;
  const n = inside.storeys.length - 1;
  const top = inside.storeys[n];
  const base = r.where()!.b.y + top.y * inside.k;
  const walkers = r.walking().filter((w) => w.floor === n);
  expect(walkers.map((w) => w.state).sort()).toEqual(["there", "walk"]);
  // Read the actual flat surface from the storey mesh, independently of the placement code.
  const heights = new Map<number, number>();
  top.group.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const pos = object.geometry.getAttribute("position");
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y > 0 && y < 0.1) heights.set(y, (heights.get(y) ?? 0) + 1);
    }
  });
  const [tile, count] = [...heights].sort((a, b) => b[1] - a[1])[0];
  expect(count).toBeGreaterThan(20);
  const feet = [];
  for (const batch of world.scene.children) {
    if (!(batch instanceof THREE.BatchedMesh)) continue;
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < batch.instanceCount; i++) {
      if (!batch.getVisibleAt(i)) continue;
      batch.getMatrixAt(i, matrix);
      if (matrix.elements[13] >= base - 0.1) feet.push(matrix.elements[13]);
    }
  }
  expect(feet).toHaveLength(2);
  for (const y of feet) expect(y).toBeCloseTo(base + tile * inside.k, 4);
}, 60000);

it("keeps open decks, seats and beds at their assigned heights", () => {
  expect(supportHeight(true)).toBe(0);
  for (const up of [0, 0.02, 0.2, 0.46, 1.04]) {
    expect(supportHeight(false, up)).toBe(up);
    expect(supportHeight(true, up)).toBe(up);
  }
});
