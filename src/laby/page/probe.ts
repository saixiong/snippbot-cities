/**
 * How far off what is drawn at one point of the picture is, asked of the card itself: that point, or a small patch round it,
 * is drawn once more, with the city's own skins, and its depth is read. Only what lies along that line is drawn, so it is
 * quick enough for a click and now and then for the pointer. It knows all that one sees, leaves and people too, which no
 * rule in numbers does.
 */
import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";

/** The patch round a point is so many pixels wide: a leaf or a rope before a house doesn't hide it. */
export const PATCH = 9;

class Patch {
  readonly one: THREE.WebGLRenderTarget;
  readonly out: THREE.WebGLRenderTarget;
  readonly bytes: Uint8Array;
  constructor(readonly n: number) {
    this.one = new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(n, n, THREE.UnsignedIntType) });
    this.out = new THREE.WebGLRenderTarget(n, n, { depthBuffer: false });
    this.bytes = new Uint8Array(4 * n * n);
  }
  dispose() {
    this.one.depthTexture?.dispose();
    this.one.dispose();
    this.out.dispose();
  }
}
export class Probe {
  private point = new Patch(1);
  private patch = new Patch(PATCH);
  private quad = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: { depth: { value: null } },
      vertexShader: "void main(){ gl_Position = vec4(position.xy, 0., 1.); }",
      fragmentShader:
        "#include <packing>\nuniform highp sampler2D depth; void main(){ gl_FragColor = packDepthToRGBA(texelFetch(depth, ivec2(gl_FragCoord.xy), 0).r); }",
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  constructor(
    private renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    private camera: THREE.PerspectiveCamera,
  ) {}
  private draw(p: Patch, x: number, y: number, w: number, h: number) {
    const { renderer: r, camera: c } = this;
    const before = r.getRenderTarget();
    const shadows = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false;
    // (the picture itself may be drawn beside its middle, where a panel lies over it)
    const was = c.view?.enabled ? { ...c.view } : null;
    c.setViewOffset(w, h, x + (was?.offsetX ?? 0) - p.n / 2, y + (was?.offsetY ?? 0) - p.n / 2, p.n, p.n);
    c.updateMatrixWorld();
    try {
      r.setRenderTarget(p.one);
      r.clear();
      r.render(this.scene, c);
      r.setRenderTarget(p.out);
      (this.quad.material as THREE.ShaderMaterial).uniforms.depth.value = p.one.depthTexture;
      this.quad.render(r);
      r.readRenderTargetPixels(p.out, 0, 0, p.n, p.n, p.bytes);
    } finally {
      if (was) c.setViewOffset(was.fullWidth, was.fullHeight, was.offsetX, was.offsetY, was.width, was.height);
      else c.clearViewOffset();
      r.setRenderTarget(before);
      r.shadowMap.autoUpdate = shadows;
    }
  }
  /** straight ahead, by the four bytes at `i`; null for the sky */
  private deep({ bytes }: Patch, i: number): number | null {
    const c = this.camera;
    const depth = depthOf(bytes[i], bytes[i + 1], bytes[i + 2], bytes[i + 3]);
    return depth >= 0.999999 ? null : (c.near * c.far) / (c.far - depth * (c.far - c.near));
  }
  /** straight ahead, not along the line: by how much that is less at a point of the picture */
  private along(x: number, y: number, w: number, h: number) {
    const c = this.camera;
    const tall = Math.tan(THREE.MathUtils.degToRad(c.fov / 2)) / c.zoom;
    const [ox, oy] = c.view?.enabled ? [c.view.offsetX, c.view.offsetY] : [0, 0];
    return Math.hypot(1, (1 - (2 * (y + oy)) / h) * tall, ((2 * (x + ox)) / w - 1) * tall * c.aspect);
  }
  /** `x`, `y` in pixels of a picture `w` by `h`; null for the sky */
  at(x: number, y: number, w: number, h: number): number | null {
    this.draw(this.point, x, y, w, h);
    const deep = this.deep(this.point, 0);
    return deep === null ? null : deep * this.along(x, y, w, h);
  }
  /** What is drawn in the patch round that point, as points of the city: null for the sky. */
  points(x: number, y: number, w: number, h: number): (THREE.Vector3 | null)[] {
    const c = this.camera;
    this.draw(this.patch, x, y, w, h);
    c.updateMatrixWorld();
    return Array.from({ length: PATCH * PATCH }, (_, i) => {
      const deep = this.deep(this.patch, i * 4);
      if (deep === null) return null;
      // (the bytes come from the bottom row up)
      const [px, py] = [x - PATCH / 2 + (i % PATCH) + 0.5, y + PATCH / 2 - Math.floor(i / PATCH) - 0.5];
      const v = new THREE.Vector3((px / w) * 2 - 1, 1 - (py / h) * 2, 0.5).applyMatrix4(c.projectionMatrixInverse);
      return v.multiplyScalar(-deep / v.z).applyMatrix4(c.matrixWorld);
    });
  }
  dispose() {
    this.point.dispose();
    this.patch.dispose();
    (this.quad.material as THREE.Material).dispose();
    this.quad.dispose();
  }
}
/** The one that more than half of these show; what shows none of them counts against each. */
const most = (seen: readonly (string | null)[]): string | null => {
  const many = new Map<string, number>();
  for (const id of seen) if (id) many.set(id, (many.get(id) ?? 0) + 1);
  for (const [id, n] of many) if (n > seen.length / 2) return id;
  return null;
};
/** the nine pixels in the middle of a patch */
const MIDDLE = Array.from({ length: PATCH * PATCH }, (_, i) => i).filter(
  (i) => Math.abs((i % PATCH) - (PATCH >> 1)) <= 1 && Math.abs(Math.floor(i / PATCH) - (PATCH >> 1)) <= 1,
);
/**
 * What is meant in the middle of a patch: what most of its nine middle pixels show, so that a small house far off counts when the
 * pointer is right on it; else what most of the whole patch shows, so that a leaf or a rope before a house doesn't hide it.
 * Mostly sky, ground, a cap or leaves, there and all round: nothing.
 */
export const meant = (seen: readonly (string | null)[]): string | null => most(MIDDLE.map((i) => seen[i])) ?? most(seen);
/** three's packDepthToRGBA, read back: four bytes, the first the coarsest */
export const depthOf = (r: number, g: number, b: number, a: number) => r / 256 + g / 65536 + b / 16777216 + a / 4294967296;
