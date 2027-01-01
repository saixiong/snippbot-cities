/** From the scene to the screen: the scene with its depth, the fog, a little glow, and film. */
import { compiled } from "../compiled";
import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { Fog, type Spark } from "./fog";
import type { World } from "./world";

/** so many points of a picture are asked for at once */
const ONCE = 32;

export class Picture {
  fog: Fog;
  private raw: THREE.WebGLRenderTarget;
  private done: THREE.WebGLRenderTarget;
  private bloom: UnrealBloomPass;
  private out = new OutputPass();
  private copy: FullScreenQuad | null = null;
  /** one point of the picture's depth, written out in bytes so that it can be read back */
  private point = new THREE.WebGLRenderTarget(ONCE, 1, { depthBuffer: false });
  private ask: FullScreenQuad | null = null;
  constructor(
    private r: THREE.WebGLRenderer,
    private w: World,
  ) {
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.shadowMap.autoUpdate = false;
    r.shadowMap.needsUpdate = true;
    // rock made in workers comes in after the first picture: its shadows then too
    w.ready.then(() => (r.shadowMap.needsUpdate = true));
    this.fog = new Fog(w.s, w.pile, w.small);
    const depth = new THREE.DepthTexture(4, 4, THREE.FloatType);
    this.raw = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: w.small ? 2 : 4, depthTexture: depth });
    this.done = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.2, 0.6, 1);
    this.bloom.renderToScreen = false;
    this.out.renderToScreen = true;
    // The scene's shaders compiled now, beside the page (the driver links them on its own threads), and again when the
    // workers' meshes are in: linked on first use instead, they held the city's page for about 4 s while it drew its
    // first frames (29 Dec).
    this.warmed = this.warm().then(() => w.ready.then(() => this.warm()));
  }
  /** when the shaders of everything in the scene, the workers' meshes too, are compiled */
  warmed: Promise<void>;
  /** Compiles the shaders of what is in the scene now without holding the page. */
  warm(camera: THREE.Camera = new THREE.PerspectiveCamera()): Promise<void> {
    // into the picture's own target, as draw renders: a shader for the screen (tone mapped) is another program
    const was = this.r.getRenderTarget();
    this.r.setRenderTarget(this.raw);
    const done = compiled(this.r, this.w.scene, camera);
    this.r.setRenderTarget(was);
    return done;
  }
  size(w: number, h: number) {
    this.raw.setSize(w, h);
    this.done.setSize(w, h);
    this.fog.size(w, h);
    this.bloom.setSize(w, h);
  }
  draw(camera: THREE.PerspectiveCamera) {
    const { r, w } = this;
    const l = w.light;
    this.fog.light(l);
    // The eye, for what the lanes draw near to (life's figures), and what lights the fog from within (the Burning).
    w.watch(camera);
    this.fog.sparks(w.drawn.flatMap((d) => (d as { sparks?: readonly Spark[] }).sparks ?? []));
    r.toneMappingExposure = 0.72 + 0.35 * l.night;
    r.setRenderTarget(this.raw);
    r.clear();
    r.render(w.scene, camera);
    this.fog.shade(w.sun);
    this.fog.draw(r, this.raw, this.done, camera);
    this.bloom.strength = 0.1 + 0.32 * l.night;
    this.bloom.threshold = 1.05 - 0.3 * l.night;
    this.bloom.render(r, this.done, this.done, 0, false);
    this.out.render(r, null as never, this.done, 0, false);
  }
  /**
   * How far off what the last picture shows at a point is, along the line through it: rock, cloth, people, all of it, but not
   * the fog. `x` and `y` from its top left corner, 0 to 1; null for the sky.
   */
  depthAt(x: number, y: number, camera: THREE.PerspectiveCamera): number | null {
    return this.depths([[x, y]], camera)[0];
  }
  /** The same for many points of one picture: up to `ONCE` for each wait on the card. */
  depths(at: readonly (readonly [number, number])[], camera: THREE.PerspectiveCamera): (number | null)[] {
    const { r, raw } = this;
    const ask = (this.ask ??= new FullScreenQuad(
      new THREE.ShaderMaterial({
        uniforms: { depth: { value: raw.depthTexture }, at: { value: Array.from({ length: ONCE }, () => new THREE.Vector2()) } },
        vertexShader: "void main(){ gl_Position = vec4(position.xy, 0., 1.); }",
        fragmentShader: `#include <packing>\nuniform highp sampler2D depth; uniform vec2 at[${ONCE}]; void main(){ gl_FragColor = packDepthToRGBA(texelFetch(depth, ivec2(at[int(gl_FragCoord.x)]), 0).r); }`,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    ));
    const px = (t: number, n: number) => Math.max(0, Math.min(n - 1, Math.floor(t * n)));
    const to = (ask.material as THREE.ShaderMaterial).uniforms.at.value as THREE.Vector2[];
    const was = r.getRenderTarget();
    const bytes = new Uint8Array(4 * at.length);
    for (let i = 0; i < at.length; i += ONCE) {
      const some = at.slice(i, i + ONCE);
      some.forEach(([x, y], k) => to[k].set(px(x, raw.width), px(1 - y, raw.height)));
      r.setRenderTarget(this.point);
      ask.render(r);
      r.readRenderTargetPixels(this.point, 0, 0, some.length, 1, bytes.subarray(4 * i, 4 * (i + some.length)));
    }
    r.setRenderTarget(was);
    return at.map(([x, y], i) => {
      const depth = depthOf(bytes.subarray(4 * i, 4 * i + 4));
      if (depth >= 0.999999) return null;
      const deep = (camera.near * camera.far) / (camera.far - depth * (camera.far - camera.near));
      // along the line, not straight ahead
      const line = new THREE.Vector3(x * 2 - 1, 1 - y * 2, 0.5).applyMatrix4(camera.projectionMatrixInverse).normalize();
      return deep / Math.max(1e-6, -line.z);
    });
  }
  destroy() {
    this.point.dispose();
    (this.ask?.material as THREE.Material | undefined)?.dispose();
    this.ask?.dispose();
    this.raw.depthTexture?.dispose();
    this.raw.dispose();
    this.done.dispose();
    this.fog.destroy();
    this.bloom.dispose();
    this.out.dispose();
    this.copy?.dispose();
  }
}
/** three's packDepthToRGBA, read back: four bytes, the first the coarsest */
export const depthOf = ([r, g, b, a]: ArrayLike<number> & Iterable<number>) => r / 256 + g / 65536 + b / 16777216 + a / 4294967296;
