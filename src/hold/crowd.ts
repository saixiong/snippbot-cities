/** Many bodies in one draw: each keeps its own place, its own step, and its own clothes. */
import * as THREE from "three";
import { bodyGeometry, cutOf, dyesOf, limbs, type Dyes, type Look } from "./figure";
import { wintry, type Weather } from "./stuff";

export const keyOf = (l: Look) => `${l.folk} ${l.dress} ${l.load} ${cutOf(l)} ${l.pose ?? ""}`;
/** A body on loan from the crowd. */
export type Member = number;
/** Texels across the texture of colours: four for each body. */
const ACROSS = 1024;
/** Any bodies whose limbs hang on hinges: people here, beasts in `beasts.ts`. */
export class Batch {
  readonly mesh: THREE.BatchedMesh;
  private ids: { near: number; far: number }[] = [];
  private shown: Uint8Array;
  private which: Int32Array;
  private n = 0;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();
  private g = new THREE.Vector4();
  /** each body's four colours (`dyesOf`), in the order of its id */
  readonly dyes: THREE.DataTexture;
  constructor(shapes: readonly { near: THREE.BufferGeometry; far: THREE.BufferGeometry }[], readonly many: number, w: Weather, name: string, private radius: number) {
    const count = (g: THREE.BufferGeometry) => g.getAttribute("position").count;
    const material = limbs(wintry(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, side: THREE.DoubleSide }), w, name, 0));
    const rows = Math.max(1, Math.ceil((Math.max(1, many) * 4) / ACROSS));
    this.dyes = new THREE.DataTexture(new Float32Array(ACROSS * rows * 4).fill(1), ACROSS, rows, THREE.RGBAFormat, THREE.FloatType);
    this.dyes.minFilter = this.dyes.magFilter = THREE.NearestFilter;
    this.dyes.needsUpdate = true;
    material.userData.dye = this.dyes;
    this.mesh = new THREE.BatchedMesh(Math.max(1, many), shapes.reduce((n, s) => n + count(s.near) + count(s.far), 0) + 3, 0, material);
    for (const s of shapes) {
      this.ids.push({ near: this.mesh.addGeometry(s.near), far: this.mesh.addGeometry(s.far) });
      s.near.dispose();
      s.far.dispose();
    }
    this.shown = new Uint8Array(many);
    this.which = new Int32Array(many).fill(-1);
    this.mesh.sortObjects = false;
    this.mesh.perObjectFrustumCulled = true;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    // Its own material goes with it (a crowd made anew every hour left its material on the card).
    this.mesh.addEventListener("dispose", () => {
      this.dyes.dispose();
      material.dispose();
    });
  }
  /** Takes one more body out of the store. */
  join(): Member {
    const id = this.mesh.addInstance(this.ids[0].near);
    this.mesh.setVisibleAt(id, false);
    this.mesh.setColorAt(id, new THREE.Vector4(0, 0, 0, 0));
    this.n++;
    return id;
  }
  /** Gives a body its own colours. */
  paint(i: Member, dyes: Dyes) {
    const a = this.dyes.image.data as Float32Array;
    dyes.forEach((c, k) => a.set([c.r, c.g, c.b, 1], (i * 4 + k) * 4));
    this.dyes.needsUpdate = true;
  }
  /** The colours a body was given, for checks. */
  paintOf(i: Member): number[][] {
    const a = this.dyes.image.data as Float32Array;
    return [0, 1, 2, 3].map((k) => [...a.subarray((i * 4 + k) * 4, (i * 4 + k) * 4 + 3)]);
  }
  put(i: Member, shape: number, x: number, y: number, z: number, yaw: number, phase: number, step: number, work: number, bow: number, eye: THREE.Vector3 | null, size = 1, pitch = 0) {
    const far = eye ? eye.distanceToSquared(this.p.set(x, y, z)) > this.radius * this.radius : false;
    const g = this.ids[shape][far ? "far" : "near"];
    if (this.which[i] !== g) this.mesh.setGeometryIdAt(i, (this.which[i] = g));
    if (!this.shown[i]) this.mesh.setVisibleAt(i, !!(this.shown[i] = 1));
    this.m.compose(this.p.set(x, y, z), this.q.setFromEuler(this.e.set(pitch, yaw, 0, "YXZ")), this.s.setScalar(size));
    this.mesh.setMatrixAt(i, this.m);
    this.mesh.setColorAt(i, this.g.set(phase, step, work, bow));
  }
  hide(i: Member) {
    if (this.shown[i]) this.mesh.setVisibleAt(i, !!(this.shown[i] = 0));
  }
  get size() {
    return this.n;
  }
}
export class Crowd extends Batch {
  private at: Map<string, number>;
  private looks: Look[];
  /** which body has been given colours, and for which shape */
  private dyed: Int32Array;
  constructor(
    looks: readonly Look[],
    many: number,
    w: Weather,
    small: boolean,
    /** what a body is called when nobody named it, so that its colours stay its own */
    private name = "folk",
  ) {
    const at = new Map<string, number>();
    const shapes: { near: THREE.BufferGeometry; far: THREE.BufferGeometry }[] = [];
    const kept: Look[] = [];
    for (const l of looks) {
      if (at.has(keyOf(l))) continue;
      at.set(keyOf(l), shapes.length);
      kept.push(l);
      shapes.push({ near: bodyGeometry(l, small), far: bodyGeometry(l, true) });
    }
    super(shapes, many, w, "folk", small ? 24 : 62);
    this.at = at;
    this.looks = kept;
    this.dyed = new Int32Array(Math.max(1, many)).fill(-1);
  }
  look(l: Look) {
    return this.at.get(keyOf(l))!;
  }
  /** Colours that belong to somebody: `who` is their id, so they wear the same wherever they are drawn. */
  dress(i: Member, l: Look, who: string) {
    this.paint(i, dyesOf(l, who));
    this.dyed[i] = this.look(l);
  }
  override put(i: Member, shape: number, x: number, y: number, z: number, yaw: number, phase: number, step: number, work: number, bow: number, eye: THREE.Vector3 | null, size = 1, pitch = 0) {
    // Whoever nobody dressed gets colours of their own from where they are in the crowd, fitting what they wear.
    if (this.dyed[i] < 0) {
      this.paint(i, dyesOf(this.looks[shape], `${this.name}:${i}`));
      this.dyed[i] = shape;
    }
    super.put(i, shape, x, y, z, yaw, phase, step, work, bow, eye, size, pitch);
  }
}
