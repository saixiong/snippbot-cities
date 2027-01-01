/**
 * Lane rooms: the High Keep can be pointed at (the register gives it no ground of its own), and its towers still can.
 * Planted fault: with the register's own size the keep is never under the pointer.
 */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { boxes, pick, type Box } from "../src/hold/page/world";
import { BUILDINGS } from "../src/hold/register";

describe("pointing at the castle", () => {
  it("the High Keep between its towers, each tower on itself", async () => {
    const all = await boxes();
    const keep = all.find((b) => b.id === "castle")!;
    expect(keep.w).toBeGreaterThan(20);
    const down = new THREE.Vector3(0, -1, 0);
    expect(pick(new THREE.Vector3(keep.x, keep.y + 200, keep.z + 2), down, all)).toBe("castle");
    for (const t of all.filter((b) => b.id.startsWith("castle-"))) expect(pick(new THREE.Vector3(t.x, t.y + 200, t.z), down, all)).toBe(t.id);
  });
  it("planted fault: with the register's size of nought the keep is never picked", () => {
    const raw: Box[] = BUILDINGS.map((b) => ({ id: b.id, kind: b.kind, tier: b.tier, x: b.x, y: b.y, z: b.z, face: b.face, w: b.w, d: b.d, high: b.high, floors: b.floors }));
    const keep = raw.find((b) => b.id === "castle")!;
    expect(pick(new THREE.Vector3(keep.x, keep.y + 200, keep.z + 2), new THREE.Vector3(0, -1, 0), raw)).not.toBe("castle");
  });
});
