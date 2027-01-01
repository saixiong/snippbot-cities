import { InstancedMesh, MeshBasicMaterial } from "three";
import { expect, test, vi } from "vitest";
import { Pegs } from "../src/laby/life/draw";

test("all four distant crowd shapes merge without reconverting non-indexed parts", () => {
  const mat = new MeshBasicMaterial();
  const warn = vi.spyOn(console, "warn");
  const meshes: InstancedMesh[] = [];
  try {
    const crowd = new Pegs(mat, 1);
    crowd.group.traverse((obj) => {
      if (obj instanceof InstancedMesh) meshes.push(obj);
    });
    expect(meshes).toHaveLength(4);
    for (const mesh of meshes) {
      expect(mesh.geometry.index).toBeNull();
      expect(mesh.geometry.getAttribute("position").count).toBeGreaterThan(0);
    }
    expect(warn.mock.calls.flat().filter((msg) => String(msg).includes("already non-indexed"))).toEqual([]);
  } finally {
    warn.mockRestore();
    for (const mesh of meshes) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
    mat.dispose();
  }
});
