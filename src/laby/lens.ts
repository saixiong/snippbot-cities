/** From the scene to the screen: soft light round what glows, and the colours of the hour. */
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { compiled } from "../compiled";
import { U } from "./skin";

/** Film and colours: deep greens by day, clear lamps by night, a little darker toward the corners. */
const GRADE = {
  uniforms: { tDiffuse: { value: null }, night: U.night, wet: U.wet },
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }",
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float night, wet;
    varying vec2 vUv;
    vec3 film(vec3 x) {
      // Colours keep their colour when they are bright.
      const mat3 I = mat3(.842479, .0423282, .0423756, .0784336, .878469, .0784336, .0792237, .0791661, .879143);
      const mat3 O = mat3(1.19688, -.0528969, -.0529716, -.0980209, 1.1519, -.0980435, -.0990297, -.0989612, 1.15107);
      x = I * max(x, 0.);
      x = clamp((log2(x + 1e-7) + 12.47393) / 16.5, 0., 1.);
      vec3 a = x * x, b = a * a;
      x = 15.5 * b * a - 40.14 * b * x + 31.96 * b - 6.868 * a * x + .4298 * a + .1191 * x - .00232;
      return O * x;
    }
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      vec2 q = vUv - .5;
      c *= 1. - dot(q, q) * mix(.3, .75, night);
      c = film(c * mix(1.32, 1.45, night));
      float l = dot(c, vec3(.2126, .7152, .0722));
      c = mix(vec3(l), c, mix(1.3, 1.32, night));
      c = pow(max(c, 0.), vec3(mix(1.1, 1.12, night)));
      // Shade leans to blue, light to gold.
      c += mix(vec3(-.012, .0, .02), vec3(.022, .01, -.02), smoothstep(.1, .8, l)) * (1. - night);
      gl_FragColor = vec4(clamp(c, 0., 1.), 1.);
    }`,
};
/** How bright a spot may count when its light is spread. */
const BRIGHTEST = 2.4;
/**
 * Sets the renderer up as the lens draws, and starts compiling the shaders of a scene in the card's own time (where the
 * browser can do that beside the page): call it before the city is built, with a scene that holds its materials.
 */
export const warmUp = (renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, samples = 4) => {
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // drawn into the lens's half-float target, as the picture will be, so that the programs are the same ones
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples });
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  const done = compiled(renderer, scene, camera);
  renderer.setRenderTarget(before);
  return done.finally(() => target.dispose());
};
export class Lens {
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  constructor(
    private renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    samples = 4,
  ) {
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples });
    this.composer = new EffectComposer(renderer, target);
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.3, 0.6, 0.9);
    // Light spreads close round what glows. With the pass's own mix a crowd of small lamps laid an orange veil over a
    // whole home at night: its widest rings counted as much as the nearest, and a lamp's very bright heart fed them all.
    this.bloom.compositeMaterial.uniforms.bloomFactors.value = [1, 0.8, 0.5, 0.22, 0.08];
    const pass = this.bloom.materialHighPassFilter;
    pass.fragmentShader = pass.fragmentShader.replace("float v = luminance( texel.xyz );", `float v = luminance( texel.xyz ); texel.rgb *= min( 1., ${BRIGHTEST.toFixed(1)} / max( v, 1e-4 ) );`);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new ShaderPass(GRADE));
  }
  size(w: number, h: number, ratio = 1) {
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
    // Soft light needs no sharp picture: half the points do.
    this.bloom.setSize((w * ratio) / 2, (h * ratio) / 2);
  }
  draw() {
    const n = U.night.value;
    this.bloom.strength = 0.14 + n * 0.17;
    this.bloom.threshold = 1 - n * 0.22;
    this.bloom.radius = 0;
    this.composer.render();
  }
  destroy() {
    this.bloom.dispose();
    this.composer.dispose();
    void this.renderer;
  }
}
