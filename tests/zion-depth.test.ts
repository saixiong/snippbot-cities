/**
 * The check of the picture's depth (dev/zion-depth-lines.mjs) can fail: on a small scene whose depth is worked out by three's
 * own ray caster it passes, and with each fault planted it doesn't. That Zionnel's own depth is right only a browser shows.
 */
import * as THREE from "three";
import { expect, it } from "vitest";
// @ts-expect-error a script without types, which runs in the page
import { linesOf, verdict } from "../dev/zion-depth-lines.mjs";

const camera = new THREE.PerspectiveCamera(38, 1.6, 1, 6500);
camera.position.set(0, 60, 200);
camera.lookAt(0, 20, 0);
camera.updateMatrixWorld(true);
const world = new THREE.Scene();
const plain = new THREE.MeshBasicMaterial();
const rock = new THREE.Mesh(new THREE.TorusKnotGeometry(40, 14, 120, 24), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
rock.position.set(-40, 20, -30);
// more than four million triangles' corners, which the check once left out without a word
const crowd = new THREE.InstancedMesh(new THREE.SphereGeometry(6, 64, 64), plain, 220);
for (let i = 0; i < crowd.count; i++) crowd.setMatrixAt(i, new THREE.Matrix4().makeTranslation(-150 + (i % 20) * 16, 6 + Math.floor(i / 20) * 9, -60 + (i % 7) * 10));
// the far land wears a shader of its own
const land = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.ShaderMaterial());
land.rotation.x = -Math.PI / 2;
// not drawn: a wall from behind, what writes no depth, what is hidden
const wall = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), plain);
wall.position.z = 150;
wall.rotation.y = Math.PI;
const mist = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshBasicMaterial({ depthWrite: false }));
mist.position.z = 140;
const gone = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), plain);
gone.position.z = 130;
gone.visible = false;
world.add(rock, crowd, land, wall, mist, gone);
world.updateMatrixWorld(true);

const cast = new THREE.Raycaster();
const ray = (x: number, y: number) => {
  cast.setFromCamera(new THREE.Vector2((x / 1280) * 2 - 1, 1 - (y / 800) * 2), camera);
  return cast.ray.clone();
};
const depth = (of: THREE.Object3D[]) => (x: number, y: number) => {
  ray(x, y);
  return cast.intersectObjects(of, false)[0]?.distance ?? null;
};
const right = depth([rock, crowd, land, wall]);
const ask = (drawnAt: (x: number, y: number) => number | null) => {
  const { rays, ...of } = linesOf({ camera, ray, drawnAt, world: { scene: world } });
  return { of, ...verdict(rays) };
};

it("the depth check passes for a right depth, with every mesh counted, and for no wrong one", () => {
  const good = ask(right);
  console.log(good.of, { lines: good.lines, right: good.right, sky: good.sky });
  expect(good).toMatchObject({ ok: true, skyButHit: 0, drawnButNothing: 0, wrong: [] });
  expect(good.right).toBe(good.lines);
  expect(good.of.meshes).toBe(4);
  expect(good.of.left).toEqual({ "writes no depth": 1 });
  const faults = {
    "nothing in the left half": ask((x, y) => (x < 400 ? null : right(x, y))),
    "nothing at all": ask(() => null),
    "3 % too far": ask((x, y) => (right(x, y) ?? 0) * 1.03 || null),
    "the crowd is missing": ask(depth([rock, land, wall])),
    "the land is missing": ask(depth([rock, crowd, wall])),
    "something that isn't there": ask((x, y) => (x > 700 ? 90 : right(x, y))),
  };
  console.log(Object.entries(faults).map(([k, o]) => `${k}: ${o.right} of ${o.lines}`));
  for (const [k, o] of Object.entries(faults)) expect(o.ok, k).toBe(false);
});
