/**
 * five buildings opened and closed ten times leave nothing behind on the card. What a renderer
 * would hold is counted as it does (renderer.info.memory): every geometry, material and texture the scene shows at some
 * moment, until it is disposed. After the first round (the Pit's crowd and the indoor stuffs are made once) the count
 * must not grow.
 */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { rooms } from "../src/hold/rooms";
import { makeWorld } from "./hold-rooms-world";

const world = makeWorld();
const r = rooms(world);
r.instant = true;
let time = 0;
const frames = (n: number, hour: number) => {
  for (let i = 0; i < n; i++) r.move((time += 1 / 30), hour, 1 / 30);
};
type Held = THREE.BufferGeometry | THREE.Material | THREE.Texture;
const live = new Set<Held>();
const known = new WeakSet<Held>();
const hold = (x: Held | null | undefined) => {
  if (!x || known.has(x)) return;
  known.add(x);
  live.add(x);
  x.addEventListener("dispose", () => live.delete(x));
};
const texturesOf = (m: THREE.Material) => {
  const out: THREE.Texture[] = [];
  const look = (v: unknown) => {
    if (v instanceof THREE.Texture) out.push(v);
    else if (v && typeof v === "object" && "value" in (v as object) && (v as { value: unknown }).value instanceof THREE.Texture) out.push((v as { value: THREE.Texture }).value);
  };
  for (const v of Object.values(m)) look(v);
  for (const v of Object.values(m.userData ?? {})) look(v);
  const u = (m as THREE.ShaderMaterial).uniforms;
  if (u) for (const v of Object.values(u)) look(v);
  return out;
};
/** Everything the scene shows now, as a renderer would take it onto the card. */
const draw = () =>
  world.scene.traverse((o) => {
    if (!o.visible) return;
    const m = o as THREE.Mesh;
    if (m.geometry) hold(m.geometry);
    for (const mat of [m.material, m.customDepthMaterial].flat()) {
      if (!mat) continue;
      hold(mat as THREE.Material);
      for (const t of texturesOf(mat as THREE.Material)) hold(t);
    }
    const b = o as THREE.BatchedMesh & { _matricesTexture?: THREE.Texture; _indirectTexture?: THREE.Texture; _colorsTexture?: THREE.Texture };
    if (b.isBatchedMesh) for (const t of [b._matricesTexture, b._indirectTexture, b._colorsTexture]) hold(t);
  });
const count = () => {
  const n = { geometries: 0, materials: 0, textures: 0 };
  for (const x of live) {
    if (x instanceof THREE.BufferGeometry) n.geometries++;
    else if (x instanceof THREE.Texture) n.textures++;
    else n.materials++;
  }
  return n;
};
const FIVE = ["foot-96-44", "market", "castle-king", "leg-m75-m4", "lowstation"];

describe("opening and closing leaves nothing on the card", () => {
  it("five buildings, ten times over: no more geometries, materials or textures after the first round", () => {
    world.scene.add(r.group);
    const rounds: ReturnType<typeof count>[] = [];
    for (let round = 0; round < 10; round++) {
      for (const id of FIVE) {
        r.show(id, 0);
        frames(20, 8 + round);
        draw();
        // Another floor, all floors, another hour: new crowds and floors made on the way.
        r.show(id, "all");
        frames(20, 9 + round);
        draw();
        r.exterior();
        frames(40, 9 + round);
        draw();
      }
      rounds.push(count());
    }
    console.log("rounds", JSON.stringify(rounds[0]), JSON.stringify(rounds[9]));
    expect(rounds.slice(1)).toEqual(rounds.slice(1).map(() => rounds[1]));
    expect(rounds[9]).toEqual(rounds[0]);
  }, 1_200_000);
});
