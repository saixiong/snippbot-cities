/**
 * What is drawn at a point of the picture, asked of the picture itself: that point, or a small patch round it, is drawn
 * once more with the city's own skins and its depth is read. So whatever is cut away for the eye (a roof, a near wall, a
 * house folded down) isn't there for a press either. A press may wait for it; the pointer's own answer is worked out from
 * the triangles (`desk.ts`), which is faster.
 */
import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";

/** Four bytes back into a depth from 0 to 1; what is over it is the sky. */
export const depthOf = (r: number, g: number, b: number, a: number) => r / 255 + g / 255 / 255 + b / 255 / 65025 + a / 255 / 16581375;
/** The same the other way, as the card does it (for the tests). */
export const bytesOf = (depth: number): [number, number, number, number] => {
  const f = [1, 255, 65025, 16581375].map((k) => (depth * k) % 1);
  return [f[0] - f[1] / 255, f[1] - f[2] / 255, f[2] - f[3] / 255, f[3]].map((x) => Math.round(x * 255)) as [number, number, number, number];
};
const SKY = 0.999999;

interface Patch {
  drawn: THREE.WebGLRenderTarget;
  out: THREE.WebGLRenderTarget;
  bytes: Uint8Array;
}
/** Where on the whole canvas a patch lies: `n` pixels wide, its middle at x and y. */
export type Window = (x: number, y: number, n: number) => void;

export class Probe {
  private patches = new Map<number, Patch>();
  private quad = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: { depth: { value: null } },
      vertexShader: "void main(){ gl_Position = vec4(position.xy, 0., 1.); }",
      fragmentShader: `uniform highp sampler2D depth;
        void main(){ float d = texelFetch(depth, ivec2(gl_FragCoord.xy), 0).r; if (d >= 1.) { gl_FragColor = vec4(1.); return; }
          vec4 b = fract(d * vec4(1., 255., 65025., 16581375.)); gl_FragColor = b - vec4(b.yzw, 0.) / 255.; }`,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  constructor(
    private renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    private camera: THREE.PerspectiveCamera,
    /** the camera looks at that patch only */
    private look: Window,
    /** and at the whole canvas again */
    private back: () => void,
    /** what isn't meant by a press on the ground or a house: people, beasts */
    private without: () => THREE.Object3D[],
  ) {}
  private patch(n: number): Patch {
    const had = this.patches.get(n);
    if (had) return had;
    const drawn = new THREE.WebGLRenderTarget(n, n, { depthTexture: new THREE.DepthTexture(n, n, THREE.UnsignedIntType) });
    // Drawn just as on the canvas, so that no skin has to be made a second time for this (it would take a second).
    (drawn as { isXRRenderTarget?: boolean }).isXRRenderTarget = true;
    drawn.texture.colorSpace = this.renderer.outputColorSpace;
    const made = { drawn, out: new THREE.WebGLRenderTarget(n, n, { depthBuffer: false }), bytes: new Uint8Array(4 * n * n) };
    this.patches.set(n, made);
    return made;
  }
  /** The points of the city drawn in a patch `n` pixels wide round x and y, row by row from the top; null for the sky. */
  points(x: number, y: number, n = 1): (THREE.Vector3 | null)[] {
    const { renderer: r, camera } = this;
    const p = this.patch(n);
    const hide = this.without().filter((o) => o.visible);
    const [before, shadows] = [r.getRenderTarget(), r.shadowMap.autoUpdate];
    for (const o of hide) o.visible = false;
    r.shadowMap.autoUpdate = false;
    try {
      this.look(x, y, n);
      r.setRenderTarget(p.drawn);
      r.clear();
      r.render(this.scene, camera);
      r.setRenderTarget(p.out);
      (this.quad.material as THREE.ShaderMaterial).uniforms.depth.value = p.drawn.depthTexture;
      this.quad.render(r);
      r.readRenderTargetPixels(p.out, 0, 0, n, n, p.bytes);
      // Still through the patch's own camera, whose edges are the patch's.
      return Array.from({ length: n * n }, (_, i) => {
        const [col, row] = [i % n, Math.floor(i / n)];
        const at = ((n - 1 - row) * n + col) * 4; // (the bytes come from the bottom row up)
        const d = depthOf(p.bytes[at], p.bytes[at + 1], p.bytes[at + 2], p.bytes[at + 3]);
        if (d >= SKY) return null;
        return new THREE.Vector3(((col + 0.5) / n) * 2 - 1, 1 - ((row + 0.5) / n) * 2, d * 2 - 1).unproject(camera);
      });
    } finally {
      for (const o of hide) o.visible = true;
      this.back();
      r.setRenderTarget(before);
      r.shadowMap.autoUpdate = shadows;
    }
  }
  dispose() {
    for (const p of this.patches.values()) {
      p.drawn.depthTexture?.dispose();
      p.drawn.dispose();
      p.out.dispose();
    }
    (this.quad.material as THREE.Material).dispose();
    this.quad.dispose();
  }
}
