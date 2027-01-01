/** To see the city with one's own eyes: from the roof of the train, a balloon, or the Far Observatory. */
import * as THREE from "three";
import { GOLD } from "./city";
import { Kit } from "./kit";
import { CASTLE, clamp, SPOT } from "./plan";
import { BUILDING } from "./register";
import type { Stuffs } from "./stuff";
import type { Train } from "./train";

export type FirstPerson = "train" | "balloon" | "observatory";
/** Of each: how wide one sees at first, and between which widths the wheel goes. */
const SEES: Record<FirstPerson, [number, number, number]> = {
  train: [52, 24, 66],
  balloon: [58, 16, 70],
  observatory: [34, 4, 60],
};
/** How high over the Far Observatory its upper mirror hangs: from the dome itself the rim hides half the city. */
const MIRROR = 78;
const ROUND = 260; // seconds of a flight round the city

export class Views {
  now: FirstPerson | null = null;
  /** where one looks, from straight ahead */
  yaw = 0;
  pitch = 0;
  fov = 50;
  private t = 0;
  private want = { yaw: 0, pitch: 0, fov: 50 };
  readonly balloon: THREE.Group;
  /** the mirror over the observatory, which its glass looks into */
  readonly mirror: THREE.Group;
  private flame: THREE.Object3D;

  constructor(
    private mats: Stuffs,
    private train: Train,
  ) {
    const k = new Kit();
    // The basket one stands in, seen from the inside.
    for (const [x, z, w, d] of [
      [0, 0.95, 2, 0.12],
      [0, -0.95, 2, 0.12],
      [0.95, 0, 0.12, 2],
      [-0.95, 0, 0.12, 2],
    ]) {
      k.box("plain", x, -2, z, w, 1.2, d, "#a5784c");
      for (let i = 0; i < 4; i++)
        k.box(
          "plain",
          x,
          -1.9 + i * 0.28,
          z,
          w + 0.03,
          0.09,
          d + 0.03,
          "#7f5a38",
        );
      k.box("plain", x, -0.82, z, w + 0.1, 0.1, d + 0.1, "#5d3a2c");
    }
    k.box("plain", 0, -2.05, 0, 2, 0.08, 2, "#6b4a30");
    for (const x of [-1, 1])
      for (const z of [-1, 1]) {
        k.beam(
          "plain",
          [x * 0.95, -0.8, z * 0.95],
          [x * 0.7, 3.4, z * 0.7],
          0.024,
          "#d8c7a2",
          6,
        );
        k.beam(
          "plain",
          [x * 0.95, -2, z * 0.95],
          [x * 1.15, -2.1, z * 1.15],
          0.12,
          "#c9b28a",
          8,
        );
      }
    k.hoop("gold", 0, 3.4, 0, 1, 0.05, GOLD, false, 28);
    k.lathe(
      "plain",
      0,
      3.4,
      0,
      [
        [1, 0],
        [3.6, 3.4],
        [5, 7],
        [4.2, 10.4],
        [0, 12.4],
      ],
      22,
      ["#d9566f", "#f6efe2", "#d9566f", "#f6efe2"],
    );
    this.balloon = k.meshes(mats);
    const f = new Kit();
    f.lathe(
      "glow",
      0,
      2.9,
      0,
      [
        [0.12, 0],
        [0.17, 0.25],
        [0, 0.95],
      ],
      8,
      "#ffb25a",
    );
    this.flame = f.meshes(this.mats);
    this.balloon.add(this.flame);
    this.balloon.traverse((o) => (o.castShadow = false));
    this.balloon.visible = false;
    const m = new Kit();
    m.at(0, 0, 0, 0, () => {
      m.hoop("gold", 0, 0, 0, 1.9, 0.16, GOLD, true, 36);
      m.hoop("gold", 0, 0, 0, 2.5, 0.07, GOLD, false, 36);
    });
    m.lathe(
      "glass",
      0,
      -0.06,
      0,
      [
        [1.8, 0],
        [1.8, 0.12],
        [0, 0.16],
      ],
      28,
      "#cfe8ff",
    );
    for (const x of [-2.5, 2.5]) {
      m.beam("plain", [x, 0, 0], [x * 0.8, 3.4, 0], 0.03, "#d8c7a2", 5);
      m.ball("plain", x * 0.8, 4.5, 0, 1.25, x < 0 ? "#6c8fd8" : "#d9a441", 16);
    }
    this.mirror = m.meshes(mats);
    const { at, to } = this.lookout();
    this.mirror.position.copy(at);
    this.mirror.rotation.y = Math.atan2(to.x - at.x, to.z - at.z);
    this.mirror.traverse((o) => (o.castShadow = false));
  }
  start(view: FirstPerson | null) {
    this.now = view;
    if (!view) return;
    this.t = 0;
    this.want = { yaw: 0, pitch: 0, fov: SEES[view][0] };
    Object.assign(this, this.want);
  }
  /** The balloon and the mirror come and go while one is still on the way. `way` is how much is done. */
  show(way: number) {
    const mine = this.now === "balloon";
    const size = mine ? Math.min(1, way * 3) : Math.min(1, (1 - way) * 3);
    this.balloon.visible = size > 0 && (mine || this.balloon.visible);
    if (this.balloon.visible)
      this.balloon.scale.setScalar(Math.max(0.01, size));
    this.mirror.visible = this.now !== "observatory" || way < 0.75;
  }
  move(dt: number) {
    this.t += dt;
    const f = 0.8 + 0.2 * Math.sin(this.t * 13) * Math.sin(this.t * 7);
    this.flame.scale.set(1, f, 1);
  }
  look(yaw: number, pitch: number) {
    this.want.yaw = yaw;
    this.want.pitch = clamp(pitch, -1.35, 1.35);
  }
  get to() {
    return this.want;
  }
  zoom(by: number) {
    this.widen(this.want.fov * by);
  }
  /** So many degrees at once, as far as this view goes. */
  widen(fov: number) {
    if (!this.now) return;
    const [, least, most] = SEES[this.now];
    this.want.fov = clamp(fov, least, most);
  }
  /** Where the eyes are, and straight ahead. */
  private seat(): { at: THREE.Vector3; to: THREE.Vector3 } {
    if (this.now === "train") return this.train.seat();
    if (this.now === "balloon") {
      const from = Math.atan2(SPOT.landing.x, SPOT.landing.z);
      const a = from + (this.t / ROUND) * Math.PI * 2;
      const up = 1 - Math.exp(-this.t * 0.12); // it rises from the Landing
      const r = 104 + 12 * Math.sin(a * 3);
      const at = new THREE.Vector3(
        Math.sin(a) * r,
        18 + up * 34 + 7 * Math.sin(a * 2) + Math.sin(this.t * 0.6) * 0.35,
        Math.cos(a) * r - 6,
      );
      // Over the city, a little the way it flies.
      return {
        at,
        to: new THREE.Vector3(
          CASTLE[0] + Math.sin(a + 1.4) * 34,
          26,
          CASTLE[1] + Math.cos(a + 1.4) * 34,
        ),
      };
    }
    return this.lookout();
  }
  private lookout(): { at: THREE.Vector3; to: THREE.Vector3 } {
    const b = BUILDING["the-far-observatory"];
    const to = new THREE.Vector3(CASTLE[0], 46, CASTLE[1]);
    const way = new THREE.Vector3(to.x - b.x, 0, to.z - b.z).normalize();
    return {
      at: new THREE.Vector3(b.x, b.y + MIRROR, b.z).addScaledVector(way, 3.4),
      to,
    };
  }
  place(camera: THREE.PerspectiveCamera, dt: number, jump: boolean) {
    const f = jump ? 1 : 1 - Math.exp(-dt * 9);
    this.yaw += (this.want.yaw - this.yaw) * f;
    this.pitch += (this.want.pitch - this.pitch) * f;
    this.fov += (this.want.fov - this.fov) * f;
    const { at, to } = this.seat();
    const v = to.clone().sub(at);
    const yaw = Math.atan2(v.x, v.z) + this.yaw;
    const pitch = clamp(
      Math.atan2(v.y, Math.hypot(v.x, v.z)) + this.pitch,
      -1.4,
      1.4,
    );
    const c = Math.cos(pitch);
    camera.position.copy(at);
    camera.lookAt(
      at.x + Math.sin(yaw) * c,
      at.y + Math.sin(pitch),
      at.z + Math.cos(yaw) * c,
    );
    camera.fov = this.fov;
    if (this.now === "balloon") {
      this.balloon.position.copy(at).y += 0.02;
      this.balloon.rotation.y = Math.atan2(v.x, v.z);
    }
  }
  /** Turns the eyes to a point in the city, and brings it a little nearer. */
  aim(p: THREE.Vector3) {
    const { at, to } = this.seat();
    const [v, w] = [to.clone().sub(at), p.clone().sub(at)];
    const turn = Math.atan2(w.x, w.z) - Math.atan2(v.x, v.z);
    this.look(
      Math.atan2(Math.sin(turn), Math.cos(turn)),
      Math.atan2(w.y, Math.hypot(w.x, w.z)) -
        Math.atan2(v.y, Math.hypot(v.x, v.z)),
    );
    this.zoom(0.7);
  }
}
