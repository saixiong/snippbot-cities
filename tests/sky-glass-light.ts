/** The force field's glass seen without a graphics card: how much light its own shaders (src/sky/glass.ts) put where in the picture. */
import * as THREE from "three";
import { Glass } from "../src/sky/glass";
import { shader } from "./glsl";

export const AT = new THREE.Vector3(0, 15, -10);
export const R = new THREE.Vector3(178, 150, 165);
/** The glass under a light of its own, and its shaders run here as they are, or with a fault planted in them (`change`). */
export const lit = (small = false, sun = new THREE.Vector3(0.5, 0.5, 0.7), change = (text: string) => text) => {
  const light = { sun: { value: sun }, night: { value: 0 } };
  const glass = new Glass(AT, R, light, [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, -99)), small);
  const { uniforms: u, defines, fragmentShader, vertexShader } = glass.mesh.material;
  u.uUp.value = 1;
  const given = () => Object.fromEntries(Object.entries(u).map(([k, { value: x }]) => [k, typeof x === "number" ? x : Array.isArray(x) ? x.map((y) => y.toArray()) : x.toArray()]));
  const [frag, vert] = [shader(change(fragmentShader), defines), shader(vertexShader, defines)];
  /** how much light is on the glass there, as seen from the eye */
  const at = (dir: THREE.Vector3): number => {
    const n = dir.clone().normalize();
    frag.set({ vDir: n.toArray(), vW: n.clone().multiply(R).add(AT).toArray() });
    if (!frag.run()) return 0;
    const [r, g, b] = frag.get("gl_FragColor") as number[];
    return (r + g + b) / 3;
  };
  return { glass, light, u, frag, vert, at, given };
};

/** A page's picture: how big, and how much of its right side the panel covers. */
export interface Page { w: number; h: number; panel?: number }
export const [DESK, PHONE]: Page[] = [{ w: 1200, h: 800, panel: 420 }, { w: 390, h: 844 }];
/** The light on the glass along one row of the picture (`y` from 0 at the top to 1), every so many pixels, near and far side together. */
export const looking = (it: ReturnType<typeof lit>, { w, h, panel = 0 }: Page, { yaw, pitch, far }: { yaw: number; pitch: number; far: number }) => {
  const camera = new THREE.PerspectiveCamera(30, w / h, 1, 2400); // mount.ts, `FOV`
  const mid = new THREE.Vector3(0, 45, -8);
  camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(far).add(mid);
  camera.lookAt(mid);
  camera.setViewOffset(w, h, panel / 2, 0, w, h);
  camera.updateMatrixWorld();
  const rows = (m: THREE.Matrix4) => [0, 1, 2, 3].map((c) => m.elements.slice(c * 4, c * 4 + 4));
  const eye = camera.position;
  it.glass.side(eye, 0);
  const given = { ...it.given(), cameraPosition: eye.toArray() };
  it.vert.set({ ...given, position: [0, 0, 1], viewMatrix: rows(camera.matrixWorldInverse), projectionMatrix: rows(camera.projectionMatrix) });
  it.vert.run();
  it.frag.set({ ...given, vMost: it.vert.get("vMost"), vThin: it.vert.get("vThin"), vBack: it.vert.get("vBack") });
  const from = eye.clone().sub(AT).divide(R);
  return (y: number, every = 1): number[] => {
    const all: number[] = [];
    for (let x = every / 2; x < w - panel; x += every) {
      const d = new THREE.Vector3((x / w) * 2 - 1, 1 - 2 * y, 0.5).applyMatrix4(camera.projectionMatrixInverse).transformDirection(camera.matrixWorld).divide(R);
      const [a, b] = [d.lengthSq(), from.dot(d)];
      const root = b * b - a * (from.lengthSq() - 1);
      let g = 0;
      if (root > 0) for (const t of [-1, 1].map((s) => (-b + s * Math.sqrt(root)) / a)) if (t > 1) g += it.at(from.clone().addScaledVector(d, t));
      all.push(g);
    }
    return all;
  };
};
