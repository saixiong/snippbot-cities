/** How the camera moves and how one picture runs into the next, so that nothing in the city jumps. */
import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";

/** One number on its way to another. It starts and stops softly, and can be sent elsewhere on the way. */
export class Spring {
  v = 0;
  constructor(public x: number) {}
  step(to: number, pace: number, dt: number, jump = false): number {
    if (jump) {
      this.v = 0;
      return (this.x = to);
    }
    const e = Math.exp(-pace * dt);
    const off = this.x - to;
    const push = (this.v + pace * off) * dt;
    this.v = (this.v - pace * push) * e;
    return (this.x = to + (off + push) * e);
  }
}
export interface Pose {
  at: THREE.Vector3;
  far: number;
  yaw: number;
  pitch: number;
  /** how much higher over the ground than it has to be the hand holds the eye (`clear.ts`) */
  held?: number;
}
/** What the camera looks at, from how far and from where. */
export class Rig {
  readonly now: Required<Pose>;
  readonly goal: Required<Pose>;
  /** how fast it goes there: slowly on a flight, at once with a hand on it */
  pace = 4;
  private s: Spring[];
  private hump = new Spring(0);
  private over = 0;
  private left = 0;

  constructor(at: Pose) {
    this.now = { held: 0, ...at, at: at.at.clone() };
    this.goal = { held: 0, ...at, at: at.at.clone() };
    this.s = this.list(this.now).map((x) => new Spring(x));
  }
  private list({ at, far, yaw, pitch, held }: Required<Pose>) {
    return [at.x, at.y, at.z, far, yaw, pitch, held];
  }
  /** From one place in the streets to another it goes over the roofs, not through the houses. */
  hop() {
    const off = this.now.at.distanceTo(this.goal.at);
    this.over = Math.max(0, Math.min(90, off * 0.7 - this.now.far * 0.6));
    this.left = 0.55;
  }
  /** A hand takes hold of the city in the middle of a flight: from here on the view is meant to be as one sees it. False when it
   * wasn't on its way anywhere. */
  hold(): boolean {
    if (!this.going) return false;
    const { at, ...n } = this.now;
    this.goal.at.copy(at);
    Object.assign(this.goal, n);
    this.list(this.now).forEach((x, i) => Object.assign(this.s[i], { x, v: 0 }));
    Object.assign(this.hump, { x: 0, v: 0 });
    this.left = 0;
    return true;
  }
  step(dt: number, jump: boolean) {
    const [x, y, z, far, yaw, pitch, held] = this.list(this.goal).map((to, i) =>
      this.s[i].step(to, this.pace, dt, jump),
    );
    this.now.at.set(x, y, z);
    const up = this.hump.step(this.left > 0 ? this.over : 0, 4.5, dt, false);
    if (jump) this.left = this.hump.step(0, 1, 0, true);
    this.left -= dt;
    const h = jump ? 0 : up;
    Object.assign(this.now, {
      ...{ far: far + h, yaw, held },
      pitch: Math.min(1.5, Math.max(pitch, Math.min(pitch + h / 110, 0.9))),
    });
  }
  /** Whether it is still on its way, so far that one would see it. */
  get going() {
    const { at, far, yaw, pitch } = this.goal;
    const n = this.now;
    return (
      n.at.distanceTo(at) + Math.abs(n.far - far) > n.far * 0.0015 ||
      Math.abs(n.yaw - yaw) + Math.abs(n.pitch - pitch) > 0.0015
    );
  }
}
/** Goes to 0 or 1 in so many seconds. */
export const toward = (x: number, to: number, by: number) =>
  x < to ? Math.min(to, x + by) : Math.max(to, x - by);
export const soft = (x: number) => x * x * (3 - 2 * x);

/** Lays a drawn picture over what is already on the canvas. */
export class Sheet {
  private quad: FullScreenQuad;
  private mat = new THREE.ShaderMaterial({
    uniforms: {
      map: { value: null },
      alpha: { value: 1 },
    },
    vertexShader:
      "varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }",
    fragmentShader:
      "uniform sampler2D map; uniform float alpha; varying vec2 vUv; void main(){ gl_FragColor=vec4(texture2D(map,vUv).rgb, alpha); }",
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  constructor(private renderer: THREE.WebGLRenderer) {
    this.quad = new FullScreenQuad(this.mat);
  }
  lay(map: THREE.Texture, alpha: number) {
    const u = this.mat.uniforms;
    u.map.value = map;
    u.alpha.value = alpha;
    const { renderer } = this;
    const was = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(null);
    this.quad.render(renderer);
    renderer.autoClear = was;
  }
  destroy() {
    this.mat.dispose();
    this.quad.dispose();
  }
}
