// @vitest-environment jsdom
/**
 * while the wind eases from one weather to the next, the snow does not race. The real city
 * (`World`) is built, ten minutes are let pass (the page has been open a while), the weather goes from clear to a
 * blizzard, and a picture at a time (a sixtieth of a second) the flakes' places are worked out from the snow's own
 * vertex shader with the values it is handed: during the easing no flake may move further in one picture than twice
 * as far as in one picture of the blizzard once it has settled.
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
THREE.CubeCamera.prototype.update = () => {};

let world: World;
beforeAll(async () => {
  const { World } = await import("../src/hold/world");
  world = new World(true);
}, 600_000);

type Flake = (pos: THREE.Vector3, U: Record<string, number>) => THREE.Vector3;
/** Where a flake is drawn, in the snow's unit box, by the shader's own lines from `vec3 p=position;` to the box's scale. */
export const flakeOf = (src: string): Flake => {
  const from = src.indexOf("float n=");
  const to = src.indexOf("p=(p-vec3");
  if (from < 0 || to < 0) throw new Error("the snow's shader has changed its shape: no `float n=` or `p=(p-vec3`");
  const body = src
    .slice(from, to)
    .replace(/vec3 box=vec3\([^)]*\);/, "")
    .replace(/\bvec3 p=position;/, "const p={x:pos.x,y:pos.y,z:pos.z};")
    .replace(/\bfloat\s+(\w+)\s*=/g, "const $1=")
    .replace(/\bposition\./g, "pos.")
    .replace(/\bfract\(/g, "F(")
    .replace(/\b(sin|cos|abs|floor)\(/g, "Math.$1(")
    .replace(/\b(u[A-Z]\w*)/g, "U.$1");
  // eslint-disable-next-line no-new-func
  const f = new Function("pos", "U", "F", `${body}; return [p.x,p.y,p.z];`) as (p: THREE.Vector3, U: Record<string, number>, F: (x: number) => number) => number[];
  return (pos, U) => new THREE.Vector3(...f(pos, U, (x) => x - Math.floor(x)));
};
/** How far a flake moved in the unit box, the short way round where it wrapped. */
const moved = (a: THREE.Vector3, b: THREE.Vector3) => {
  const w = (d: number) => Math.abs(d - Math.round(d));
  return Math.hypot(w(b.x - a.x), w(b.y - a.y), w(b.z - a.z));
};

describe("the snow doesn't race while the wind eases", () => {
  it("at ten minutes, from clear to a blizzard, no flake moves more than twice a settled blizzard's picture", () => {
    let snow: THREE.Points | null = null;
    world.scene.traverse((o) => {
      const p = o as THREE.Points;
      if (p.isPoints && (p.material as THREE.ShaderMaterial).vertexShader?.includes("box=vec3(440.")) snow = p;
    });
    expect(snow).not.toBeNull();
    const mat = (snow as unknown as THREE.Points).material as THREE.ShaderMaterial;
    const flake = flakeOf(mat.vertexShader);
    const U = () => Object.fromEntries(Object.entries(mat.uniforms).filter(([, u]) => typeof u.value === "number").map(([k, u]) => [k, u.value as number]));
    const pos = (snow as unknown as THREE.Points).geometry.getAttribute("position");
    const some = Array.from({ length: 40 }, (_, i) => new THREE.Vector3().fromBufferAttribute(pos, (i * 997) % pos.count));
    const dt = 1 / 60;
    world.setWeather("clear");
    for (let i = 0; i < 600; i++) world.move(dt);
    world.t = 600;
    world.move(dt);
    // A settled blizzard's step, measured after the easing below.
    const step = () => {
      const a = U();
      const before = some.map((p) => flake(p, a));
      world.move(dt);
      const b = U();
      return some.map((p, i) => moved(before[i], flake(p, b)));
    };
    world.setWeather("blizzard");
    let worst = 0;
    for (let i = 0; i < 60 * 8; i++) worst = Math.max(worst, ...step());
    // Settled: the wind is the blizzard's now.
    for (let i = 0; i < 60 * 4; i++) world.move(dt);
    const settled = Math.max(...step());
    expect(settled).toBeGreaterThan(0);
    expect(+(worst / settled).toFixed(1)).toBeLessThanOrEqual(2);
  }, 600_000);

  it("planted: a flake whose fall is the whole elapsed time times the wind races (the check sees it)", () => {
    const racing = flakeOf("float n=fract(position.x*91.7+position.y*13.1); vec3 box=vec3(440.,210.,400.); vec3 p=position; p.y=fract(p.y-uTime*(.012+.008*n)*(1.+uWind*.4)); p=(p-vec3(.5,0.,.5))*box;");
    const p = new THREE.Vector3(0.3, 0.5, 0.2);
    const a = racing(p, { uTime: 600, uWind: 1 });
    const b = racing(p, { uTime: 600 + 1 / 60, uWind: 1 + 0.4 / 60 });
    const c = racing(p, { uTime: 600 + 2 / 60, uWind: 1 + 0.8 / 60 });
    const settled = moved(racing(p, { uTime: 700, uWind: 2.6 }), racing(p, { uTime: 700 + 1 / 60, uWind: 2.6 }));
    expect(Math.max(moved(a, b), moved(b, c)) / settled).toBeGreaterThan(2);
  });
});
