/**
 * One camera for the city, a building and its floors: six critically damped springs (aim, distance, turn, tilt), so a
 * change of goal is always a flight, never a cut, and a flight can be sent elsewhere at any time. Long flights hop
 * over the roofs. The method of the finished cities (tech-motion §3), with numbers of its own.
 */
import * as THREE from "three";

export class Spring {
  v = 0;
  constructor(public x: number, public to = x) {}
  step(dt: number, pace: number) {
    const e = Math.exp(-pace * dt);
    const off = this.x - this.to;
    const push = (this.v + pace * off) * dt;
    this.v = (this.v - pace * push) * e;
    this.x = this.to + (off + push) * e;
  }
  jump() {
    this.x = this.to;
    this.v = 0;
  }
}
export interface Goal {
  aim: [number, number, number];
  far: number;
  yaw: number;
  pitch: number;
}
export class Rig {
  /** `far` holds the logarithm of the distance */
  ax: Spring; ay: Spring; az: Spring; far: Spring; yaw: Spring; pitch: Spring;
  pace = 3.7;
  private hopLeft = 0;
  private hop = new Spring(0);
  constructor(g: Goal) {
    this.ax = new Spring(g.aim[0]);
    this.ay = new Spring(g.aim[1]);
    this.az = new Spring(g.aim[2]);
    // the distance flies in proportion: its spring holds the logarithm, so a zoom from 8 to 800 is as smooth as one
    // from 80 to 8000
    this.far = new Spring(Math.log(g.far));
    this.yaw = new Spring(g.yaw);
    this.pitch = new Spring(g.pitch);
  }
  get all() {
    return [this.ax, this.ay, this.az, this.far, this.yaw, this.pitch];
  }
  /** Fly to a goal; far flights go up over what is between and come down. */
  go(g: Goal, pace = 3.7) {
    const way = Math.hypot(g.aim[0] - this.ax.x, g.aim[1] - this.ay.x, g.aim[2] - this.az.x);
    this.ax.to = g.aim[0];
    this.ay.to = g.aim[1];
    this.az.to = g.aim[2];
    this.far.to = Math.log(g.far);
    // always the short way round
    this.yaw.to = this.yaw.x + Math.atan2(Math.sin(g.yaw - this.yaw.x), Math.cos(g.yaw - this.yaw.x));
    this.pitch.to = g.pitch;
    // a long way is flown more slowly, so that no picture leaps
    this.pace = way > 120 ? Math.min(pace, pace * Math.max(0.5, 120 / way)) : pace;
    const over = Math.min(90, Math.max(0, way * 0.7 - Math.exp(this.far.x) * 0.6));
    if (over > 1) {
      this.hop.to = over;
      this.hopLeft = 0.55;
    }
  }
  /** Seconds; `jump` puts it there at once. */
  step(dt: number, jump = false) {
    for (const s of this.all) jump ? s.jump() : s.step(dt, this.pace);
    this.hopLeft -= dt;
    if (this.hopLeft <= 0) this.hop.to = 0;
    jump ? (this.hop.to = 0, this.hop.jump()) : this.hop.step(dt, Math.min(3.2, this.pace * 1.2));
  }
  /** how far the eye is from what it looks at now, the hop over the roofs included */
  get distance() {
    return Math.exp(this.far.x) + this.hop.x;
  }
  get moving() {
    return this.all.some((s) => Math.abs(s.x - s.to) > 1e-3 * Math.max(1, Math.abs(s.to)) || Math.abs(s.v) > 2e-3 * Math.max(1, Math.abs(s.to))) || this.hop.x > 0.01;
  }
  place(cam: THREE.PerspectiveCamera) {
    const far = Math.exp(this.far.x) + this.hop.x;
    const pitch = Math.min(1.45, Math.max(-0.2, this.pitch.x + Math.min(0.9, this.hop.x / 110)));
    const [cy, sy, cp, sp] = [Math.cos(this.yaw.x), Math.sin(this.yaw.x), Math.cos(pitch), Math.sin(pitch)];
    cam.position.set(this.ax.x + sy * cp * far, this.ay.x + sp * far, this.az.x + cy * cp * far);
    cam.lookAt(this.ax.x, this.ay.x, this.az.x);
    cam.near = Math.max(0.05, Math.min(1, far * 0.02));
    cam.updateProjectionMatrix();
  }
}
