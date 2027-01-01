/**
 * One building by itself: its own part of the city's model on a stand in the dark, with its rooms within
 * its own walls. It stands exactly where it stands in the city, and as big, so one camera goes from the
 * city to the building and into it. To look inside, the walls before the eye go down.
 */
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Crew } from "./figure";
import { Inside, THICK, type Seated, type Storey } from "./inside";
import { Life } from "./life";
import { Kit, type Piece, type Stuff } from "./kit";
import { SPOT, SPOTS } from "./stone";
import { BRASS } from "./works";
import { BUILDING, BUILDINGS, type Building } from "./register";
import { levelsOf, type Level } from "./levels";
import { bodyIn, type Models } from "./grow";
import type { Body, P2 } from "./shape";
import {
  EDGES,
  FOOT,
  MOST,
  opening,
  openable,
  shadowOf,
  shellOf,
} from "./shell";
import { stuffs, type Stuffs, type Weather } from "./stuff";
import type { DeepInside } from "./types";

/** Which run of the big meshes each building is: the piece that stands nearest to where it stands. */
export function piecesOf(pieces: readonly Piece[]): Map<string, Piece> {
  const out = new Map<string, Piece>();
  const loose = pieces.filter((p) => !p.id);
  for (const p of pieces) if (p.id) out.set(p.id, p);
  const used = new Set<Piece>();
  for (const b of BUILDINGS) {
    let best: { p: Piece; d: number } | null = null;
    for (const p of loose) {
      const d = Math.hypot(p.at[0] - b.x, p.at[2] - b.z);
      if (d < 0.6 && !used.has(p) && (!best || d < best.d)) best = { p, d };
    }
    if (!best) continue;
    used.add(best.p);
    out.set(b.id, best.p);
  }
  return out;
}

/** What the camera has to show: its middle in the world, half as wide, and as high. */
export interface Frame {
  at: THREE.Vector3;
  r: number;
  h: number;
}
interface Size {
  mid: THREE.Vector3; // at its foot
  face: number;
  r: number;
  h: number;
  /** how far its own ground is over its lowest part */
  up: number;
  low: number;
  /** without the sails of a mill, which make way for its inside */
  bare: Frame;
}
/** Which floor is looked at. "all" is the whole house, cut open. */
export type Floor = number | "all";
const UP = new THREE.Vector3(0, 1, 0);

/** How many rooms their own lava can light at once. */
const FIRES = 3;
export class Alone {
  scene = new THREE.Scene();
  id: string | null = null;
  inside: Inside | null = null;
  life: Life | null = null;
  floor: Floor = "all";
  /** its shadows have to be drawn again */
  dirty = true;
  private root = new THREE.Group();
  /** in the building's own place and direction: its walls, and the rooms in them */
  private own = new THREE.Group();
  private outside = new THREE.Group();
  private stand = new THREE.Group();
  private rooms = new THREE.Group();
  private sizes = new Map<string, Size>();
  private live: { from: THREE.Object3D[]; to: THREE.Object3D[] }[] = [];
  /** What is no part of the walls, and makes way as a whole: sails, the sign, the front door. */
  private loose: {
    it: THREE.Object3D;
    at: THREE.Vector3;
    size: THREE.Vector3;
    there: number;
    low: number;
    high: number;
  }[] = [];
  private cut = opening();
  private eye = new THREE.Vector3();
  private mats: Stuffs;
  private shade = shadowOf(this.cut);
  private body: Body | null = null;
  private levels: Level[] = [];
  private shelled = false;
  private open = 0;
  private lidTo = 0;
  private key = new THREE.DirectionalLight("#fff1dc", 2.6);
  private lamp = new THREE.PointLight("#ffc78a", 0, 30, 1.4);
  /** the lava or the fire of the room that is looked at */
  private fires = Array.from({ length: FIRES }, () => ({
    lamp: new THREE.PointLight("#ff6a24", 0, 30, 1.5),
    ...{ at: new THREE.Vector3(), much: 0, of: "" },
  }));
  /** whether the machine in it stands still, or no lava comes to it */
  cold = false;
  private sky = new THREE.HemisphereLight("#d8dcf0", "#4a3630", 0.75);
  /** what the light falls on inside, which follows from floor to floor */
  private lit = { y: 0, r: 1, h: 1, one: 0, bright: 1 };
  private back: THREE.Mesh;
  private env: THREE.WebGLRenderTarget | null = null;

  constructor(
    pmrem: THREE.PMREMGenerator,
    w: Weather,
    private models: Models,
    private boards: THREE.Mesh,
    small: boolean,
  ) {
    // It stands in a dark room of its own, and not under the light of the cavern.
    this.mats = openable(stuffs({ ...w, cave: { value: 0 } }), this.cut);
    this.mirror(pmrem);
    this.scene.environmentIntensity = 0.42;
    this.back = new THREE.Mesh(
      new THREE.SphereGeometry(1, 32, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
        vertexShader:
          "varying vec4 vP; void main(){ vP=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=vP.xyww; }",
        fragmentShader:
          "varying vec4 vP; void main(){ vec2 q=vP.xy/vP.w; float d=length(q*vec2(.8,1.)-vec2(0.,-.1)); vec3 c=mix(vec3(.11,.062,.05),vec3(.012,.008,.011),smoothstep(0.,1.25,d)); gl_FragColor=vec4(c,1.); }",
      }),
    );
    this.back.frustumCulled = false;
    this.back.renderOrder = -10;
    this.key.castShadow = true;
    this.key.shadow.mapSize.setScalar(small ? 1024 : 2048);
    this.key.shadow.bias = -0.0008;
    const rim = new THREE.DirectionalLight("#ff9a5a", 0.9);
    rim.position.set(-6, 4, -8);
    rim.target.position.set(0, 0, 0);
    this.root.add(
      ...[this.key, this.key.target, rim, rim.target, this.lamp],
      this.stand,
    );
    this.scene.add(...this.fires.map((x) => x.lamp));
    this.own.add(this.rooms);
    this.scene.add(this.back, this.sky, this.outside, this.own, this.root);
  }
  /** Something of every stuff, so that the card has learnt to draw it before a building is opened. */
  samples(): THREE.Group {
    const g = new THREE.Group();
    const k = new Kit();
    for (const s of Object.keys(this.mats) as Stuff[])
      k.ball(s, 0, 0, 0, 0.01, BRASS, 4);
    k.meshes(this.mats, g);
    for (const pale of [false, true]) {
      const crew = new Crew(1, this.mats, { pale });
      g.add(...crew.group.children);
    }
    g.add(new THREE.Mesh(this.boards.geometry, this.boards.material));
    g.visible = false; // it is only there to be read
    return g;
  }
  /** What its gold and glass mirror. */
  mirror(pmrem: THREE.PMREMGenerator) {
    this.env?.dispose();
    const room = new RoomEnvironment();
    this.env = pmrem.fromScene(room, 0.04);
    room.dispose();
    this.scene.environment = this.env.texture;
    this.dirty = true;
  }
  /** What a press can meet. */
  solid(): THREE.Object3D[] {
    return [this.outside, this.own];
  }
  /** Whether something that a look goes through is there now: walls that made way are not. */
  shows({ object, face, point }: THREE.Intersection): boolean {
    const { cut } = this;
    if (point.y > cut.lid.value) return false;
    const away = (object as THREE.Mesh).geometry?.getAttribute("away");
    if (!away || !face || this.open < 0.5) return true;
    if (away.getZ(face.a) > 0.1 && this.before(point)) return false;
    const fix = (object as THREE.Mesh).geometry.getAttribute("fix");
    if (fix?.getY(face.a) > 0 && cut.seen.value.y > 0.5) {
      const stub = Math.min(cut.foot.value + cut.unit.value, cut.seen.value.x);
      // A rock is pressed down to the stub. All else that is higher is gone, its foot too.
      const top = fix.getY(face.a) - FOOT + object.matrixWorld.elements[13];
      return point.y <= stub && (fix.getX(face.a) > 0 || top <= stub);
    }
    if (away.getZ(face.a) > 0.1 && cut.seen.value.y > 0.5) {
      // The underside of what is over the floor next to it.
      const n = face.normal.clone().transformDirection(object.matrixWorld);
      const by = this.eye.clone().sub(point).dot(n);
      if (by < 0 && Math.abs(n.y) > 0.98) return false;
    }
    if (away.getZ(face.a) < 0.5) return true;
    if (point.y > cut.roof.value || point.y < cut.foot.value) return true;
    const v = new THREE.Vector3(away.getX(face.a), 0, away.getY(face.a));
    v.applyAxisAngle(UP, this.own.rotation.y);
    return v.x * cut.eye.value.x + v.z * cut.eye.value.y < 0.12;
  }
  /** Whether it stands between the eye and the one floor that is looked at: what the card does in shell.ts. */
  private before(p: THREE.Vector3): boolean {
    const { edges, round, mid, seen } = this.cut;
    const { eye } = this;
    const [low, wide] = [seen.value.x, seen.value.y];
    if (wide <= 0 || p.y < low || eye.y <= p.y) return false;
    const f = (eye.y - low) / (eye.y - p.y);
    const [x, z] = [
      mid.value.x + (eye.x + (p.x - eye.x) * f - mid.value.x) / wide,
      mid.value.y + (eye.z + (p.z - eye.z) * f - mid.value.y) / wide,
    ];
    let n = 0;
    for (const e of edges.value.slice(0, round.value)) {
      if (e.y > z === e.w > z) continue;
      if (x < e.x + ((z - e.y) * (e.z - e.x)) / (e.w - e.y))
        n += e.w > e.y ? 1 : -1;
    }
    return n !== 0;
  }
  /** What is drawn of it. Its walls are in `own` once they can open. */
  things(within: boolean): THREE.Object3D[] {
    if (within) return [this.rooms];
    return [this.outside, ...this.own.children.filter((o) => o !== this.rooms)];
  }
  /** The buildings and places with no model of their own. There should be none. */
  missing() {
    return [...BUILDINGS.map((b) => b.id), ...SPOTS.map((s) => s.id)].filter(
      (id) => !this.models.pieces.has(id),
    );
  }
  has(id: string) {
    return this.models.pieces.has(id) && !!(BUILDING[id] ?? SPOT[id]);
  }
  private measure(id: string): Size {
    const known = this.sizes.get(id);
    if (known) return known;
    const at = (BUILDING[id] ?? SPOT[id]) as Building | (typeof SPOTS)[number];
    const box = new THREE.Box3();
    const p = new THREE.Vector3();
    for (const { g, from, to } of this.models.parts(id)) {
      const a = g.getAttribute("position");
      for (let i = from; i < to; i++)
        box.expandByPoint(p.fromBufferAttribute(a, i));
    }
    const bare = box.clone(); // without its sails
    for (const m of this.models.turning(id)) {
      m.group.updateWorldMatrix(true, true);
      if (m.of === id) {
        for (const b of [box, bare]) b.expandByObject(m.group);
        continue;
      }
      // A mill's sails reach as far all the way round, wherever they are just now.
      const c = m.group.getWorldPosition(new THREE.Vector3());
      let far = 0;
      m.group.traverse((o) => {
        const a = (o as THREE.Mesh).geometry?.getAttribute("position");
        for (let i = 0; i < (a?.count ?? 0); i++) {
          p.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld);
          far = Math.max(far, p.distanceTo(c));
        }
      });
      box.expandByPoint(p.copy(c).addScalar(far));
      box.expandByPoint(p.copy(c).addScalar(-far));
    }
    // A house stands on its own ground; what hangs or stands on a rock is shown whole.
    const foot = SUNK.has(id) || at.y - box.min.y > 3.2 ? box.min.y : at.y;
    const mid = box.getCenter(new THREE.Vector3()).setY(foot);
    const size: Size = {
      ...{ mid, face: at.face, h: box.max.y - foot, up: at.y - foot },
      r: (Math.hypot(box.max.x - box.min.x, box.max.z - box.min.z) / 2) * 0.86,
      low: box.min.y - foot,
      bare: {
        at: bare.getCenter(new THREE.Vector3()),
        r:
          (Math.hypot(bare.max.x - bare.min.x, bare.max.z - bare.min.z) / 2) *
          0.86,
        h: bare.max.y - foot,
      },
    };
    size.bare.at.y = foot + size.bare.h * 0.46;
    this.sizes.set(id, size);
    return size;
  }
  private clear() {
    this.live = [];
    this.loose = [];
    this.body = null;
    this.levels = [];
    this.shelled = false;
    for (const g of [this.outside, this.stand]) {
      g.traverse(
        (o) => o.userData.mine && (o as THREE.Mesh).geometry.dispose(),
      );
      g.clear();
    }
    for (const o of [...this.own.children])
      if (o !== this.rooms) {
        (o as THREE.Mesh).geometry.dispose();
        o.removeFromParent();
      }
  }
  /** The building as one looks at it from outside. It needn't be the one that is shown yet. */
  frame(id: string): Frame {
    const { mid, r, h } = this.measure(id);
    return { at: mid.clone().setY(mid.y + h * 0.46), r, h };
  }
  /** Whether the roof is off: one floor is looked at from above. */
  lidded(floor = this.floor) {
    const all = this.inside?.storeys;
    // What has no walls has no roof either.
    if (all?.every((s) => s.open)) return false;
    return floor !== "all" || all?.length === 1;
  }
  /** Tells the card the outline of the floor that is looked at by itself. */
  private around(s: Storey) {
    const { edges, round, mid } = this.cut;
    const ends = (l: P2[]) => {
      const [x0, x1, z0, z1] = sides(l);
      return [[x0, z0], [x1, z0], [x1, z1], [x0, z1]] as P2[]; // prettier-ignore
    };
    let all: P2[][] = s.outline;
    const many = () => all.reduce((n, l) => n + l.length, 0);
    if (many() > EDGES) all = all.map(ends);
    if (many() > EDGES)
      all = [...all]
        .sort((a, b) => Math.abs(areaOf(b)) - Math.abs(areaOf(a)))
        .slice(0, EDGES / 4);
    const { y } = s;
    const out = all.map((l) =>
      (areaOf(l) < 0 ? [...l].reverse() : l).map(([x, z]) =>
        this.rooms.localToWorld(new THREE.Vector3(x, y, z)),
      ),
    );
    round.value = 0;
    for (const l of out)
      l.forEach((p, i) => {
        const q = l[(i + 1) % l.length];
        edges.value[round.value++].set(p.x, p.z, q.x, q.z);
      });
    const [x0, x1, z0, z1] = this.within(s);
    const c = this.rooms.localToWorld(
      new THREE.Vector3((x0 + x1) / 2, y, (z0 + z1) / 2),
    );
    mid.value.set(c.x, c.z);
  }
  /** Tells of a part whether it hangs over the one floor that is looked at. */
  private lone(): (at: THREE.Vector3, low: number) => boolean {
    const s = this.inside!.storeys[this.floor === "all" ? 0 : this.floor];
    const [x0, x1, z0, z1] = this.within(s);
    const from = this.own.position.y + (s.y + s.h * 0.3) * this.inside!.k;
    return (at, low) => {
      const { x, z } = this.rooms.worldToLocal(at.clone());
      return low > from && x > x0 && x < x1 && z > z0 && z < z1;
    };
  }
  /** Up to where one floor is drawn: its walls, but not the floor over them. */
  private overOne() {
    const all = this.inside!.storeys;
    const i = this.floor === "all" ? 0 : this.floor;
    const { y, h } = all[i];
    return Math.min(y + h, (all[i + 1]?.y ?? Infinity) - THICK);
  }
  /** One floor of its inside, or all of them: then it is as big as from outside. */
  frameIn(floor: Floor): Frame | null {
    if (!this.inside || !this.id) return null;
    if (!this.lidded(floor)) {
      const { at, r, h } = this.measure(this.id).bare;
      return { at: at.clone(), r, h };
    }
    const s = this.inside.storeys[floor === "all" ? 0 : floor];
    const k = this.inside.k;
    const [x0, x1, z0, z1] = this.within(s);
    const mid = new THREE.Vector3(
      (x0 + x1) / 2,
      s.y + s.h * 0.24,
      (z0 + z1) / 2,
    );
    return {
      at: this.rooms.localToWorld(mid),
      ...{ r: (Math.hypot(x1 - x0, z1 - z0) / 2) * 0.92 * k, h: s.h * k },
    };
  }
  /** From where to where a floor goes: right, and out. */
  private within(s: Storey) {
    return sides(s.outline.flat());
  }
  show(id: string): boolean {
    if (!this.has(id)) return false;
    this.close();
    this.id = id;
    this.sizes.delete(id);
    this.many = this.models.of(id).many;
    const at = (BUILDING[id] ?? SPOT[id]) as Building | (typeof SPOTS)[number];
    const { mid, face, r, h } = this.measure(id);
    this.root.position.copy(mid);
    this.root.rotation.y = face;
    this.own.position.set(at.x, at.y, at.z);
    this.own.rotation.y = face;
    this.root.updateMatrixWorld(true);
    this.own.updateMatrixWorld(true);
    this.open = 0;
    this.cut.open.value = 0;
    this.cut.lid.value = this.lidTo = mid.y + h + 1;
    this.cut.seen.value.y = 0;
    const slice = (g0: THREE.BufferGeometry, from: number, to: number) => {
      const g = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(g0.attributes)) {
        const { array, itemSize } = a as THREE.BufferAttribute;
        g.setAttribute(
          name,
          new THREE.BufferAttribute(
            array.slice(from * itemSize, to * itemSize),
            itemSize,
          ),
        );
      }
      return g;
    };
    for (const { stuff, g, from, to } of this.models.parts(id)) {
      const src = this.models.meshes.get(stuff)!;
      const mesh = new THREE.Mesh(slice(g, from, to), this.mats[stuff]);
      mesh.userData.mine = true;
      mesh.castShadow = src.castShadow;
      mesh.receiveShadow = src.receiveShadow;
      this.outside.add(mesh);
    }
    // Its sign is on the one sheet with all signs.
    const nth = (this.boards.userData.of as string[]).indexOf(id);
    if (nth >= 0) {
      const g = slice(this.boards.geometry, nth * 6, (nth + 1) * 6);
      g.computeBoundingBox();
      const c = g.boundingBox!.getCenter(new THREE.Vector3());
      g.translate(-c.x, -c.y, -c.z);
      const { cut, by } = this.models.of(id);
      if (c.y - at.y > cut) c.y += by;
      const mesh = new THREE.Mesh(g, this.boards.material);
      mesh.position.copy(c);
      mesh.userData.mine = true;
      this.outside.add(mesh);
      this.loosen(mesh);
    }
    for (const m of this.models.turning(id)) {
      // Whoever has rooms in what turns finds it standing still.
      if (FROZEN.has(id) && m.of === id) continue;
      const copy = m.group.clone();
      copy.traverse((o) => {
        const stuff = o.userData.stuff as Stuff | undefined;
        if (stuff) (o as THREE.Mesh).material = this.mats[stuff];
      });
      const [from, to]: THREE.Object3D[][] = [[], []];
      m.group.traverse((o) => void from.push(o));
      copy.traverse((o) => void to.push(o));
      this.live.push({ from, to });
      const up = new THREE.Group();
      // Its parent stands in the city already turned, and lifted when the house has grown.
      m.group.parent?.updateWorldMatrix(true, false);
      m.group.parent?.matrixWorld.decompose(
        up.position,
        up.quaternion,
        up.scale,
      );
      up.add(copy);
      this.outside.add(up);
      this.loosen(copy);
    }
    if (FROZEN.has(id)) this.enter();
    const k = new Kit();
    const half = r / 0.86;
    const wide = half * 0.98 + 0.5;
    k.lathe(
      "plain",
      0,
      0,
      0,
      [
        [wide + 0.7, -half * 0.1 - 0.5],
        [wide + 0.7, -0.24],
        [wide, -0.05],
        [0, -0.05],
      ],
      64,
      ["#2a1f1f", "#3d2e2b", "#332725"],
    );
    k.hoop(
      ...(["gold", 0, -0.2, 0, wide + 0.6, 0.02 + half * 0.008] as const),
      ...([BRASS, false, 90] as const),
    );
    k.meshes(this.mats, this.stand);
    this.stand.traverse((o) => {
      if ((o as THREE.Mesh).geometry) o.userData.mine = true;
    });
    this.lit = { y: h / 2, r, h, one: 0, bright: 1 };
    this.dirty = true;
    return true;
  }
  private loosen(it: THREE.Object3D) {
    // With what it hangs from: that was only just put there.
    it.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(it);
    this.loose.push({
      ...{
        it,
        size: it.scale.clone(),
        there: 1,
        low: box.min.y,
        high: box.max.y,
      },
      at: box.getCenter(new THREE.Vector3()),
    });
  }
  /** Its drawing in its own place and direction, of which its floors and its open walls are made. */
  private enter() {
    if (this.body || !this.id) return;
    const back = this.own.matrixWorld.clone().invert();
    const parts: Parameters<typeof bodyIn>[0][number][] = this.models.parts(
      this.id,
    );
    if (FROZEN.has(this.id))
      for (const m of this.models.turning(this.id)) {
        m.group.updateWorldMatrix(true, true);
        m.group.traverse((o) => {
          const g = (o as THREE.Mesh).geometry;
          if (!g) return;
          const to = g.getAttribute("position").count;
          const stuff = o.userData.stuff as Stuff;
          parts.push({ stuff, g, from: 0, to, at: o.matrixWorld });
        });
      }
    this.body = bodyIn(parts, back);
    if (FROZEN.has(this.id)) this.shell();
  }
  /** Puts walls that can open in the place of those that can't. Shut, they look the same. */
  private shell() {
    if (this.shelled || !this.id) return;
    this.shelled = true;
    this.levels = levelsOf(this.id, this.body!, this.models.of(this.id));
    for (const o of [...this.outside.children])
      if ((o as THREE.Mesh).geometry && !this.loose.some((x) => x.it === o)) {
        (o as THREE.Mesh).geometry.dispose();
        o.removeFromParent();
      }
    for (const [stuff, g] of shellOf(this.body!, this.levels)) {
      const mesh = new THREE.Mesh(g, this.mats[stuff]);
      const src = this.models.meshes.get(stuff);
      mesh.castShadow = src?.castShadow ?? true;
      mesh.receiveShadow = src?.receiveShadow ?? true;
      mesh.customDepthMaterial = this.shade;
      this.own.add(mesh);
    }
    this.dirty = true;
  }
  /** Who and what is in it, as soon as that is known. `work` makes its floors. */
  fill(data: DeepInside): boolean {
    if (data.id !== this.id) return false;
    const other = this.many !== this.models.of(data.id).many;
    if (this.inside && (other || this.made !== madeOf(data))) {
      // Somebody had it changed. It stays as far open as it is, and is made anew at once.
      const { open, floor, turned } = {
        ...{ open: this.open, floor: this.floor, turned: { ...this.lit } },
      };
      const lid = this.cut.lid.value;
      if (other) {
        this.show(data.id);
        this.lit = turned;
      } else {
        this.life?.destroy();
        this.inside.destroy();
        this.rooms.clear();
        this.life = this.inside = null;
      }
      this.data = data;
      this.work(true);
      this.open = open;
      this.cut.open.value = smooth(open);
      const last = this.inside!.storeys.length - 1;
      this.floor = floor !== "all" && floor > last ? "all" : floor;
      this.cut.lid.value = Math.max(lid, this.floor === "all" ? 0 : lid);
      return true;
    }
    if (this.inside) {
      const moved = this.inside.seat(data);
      if (moved) this.life?.sync();
      this.dirty ||= moved;
      return moved;
    }
    if (other) this.show(data.id); // a room was added before its floors were made
    this.data = data;
    return true;
  }
  /** Does one step more of what the inside needs, or all of them. Whether it can be shown. */
  work(all = false): boolean {
    if (!this.data) return false;
    do {
      if (!this.body) this.enter();
      else if (!this.shelled) this.shell();
      else if (!this.inside) this.furnish(this.data);
      else if (!this.inside.ready) this.inside.build();
      else if (!this.life) {
        this.life = new Life(this.inside, this.mats);
        this.life.move(0);
        this.rooms.add(this.life.group);
      } else return true;
      this.dirty = true;
    } while (all);
    return !!this.life;
  }
  private data: DeepInside | null = null;
  /** what was different in it when its rooms were made, and how many were added to its drawing */
  private made = "";
  private many = 0;
  private furnish(data: DeepInside) {
    const { cut, levels } = this;
    const { y } = this.own.position;
    this.made = madeOf(data);
    const it = (this.inside = new Inside(data, this.mats, levels));
    this.rooms.scale.setScalar(it.k);
    this.rooms.position.y = 0.008; // over what the wall stands on, which is just as high
    this.rooms.add(it.group);
    this.rooms.updateMatrixWorld(true);
    const last = levels[levels.length - 1];
    cut.foot.value = y + levels[0].y;
    cut.roof.value = y + last.y + last.h;
    const { mid, h } = this.measure(data.id);
    cut.top.value = Math.max(mid.y + h, cut.roof.value);
    cut.unit.value = it.k;
    cut.many.value = Math.min(MOST, levels.length);
    levels.forEach((l, i) => {
      if (i < MOST) cut.floors.value[i] = y + l.y;
    });
    cut.floors.value[cut.many.value] = cut.roof.value;
    this.paint();
  }
  /** The paper on its walls. */
  private paint() {
    this.inside!.storeys.forEach((s, i) => {
      if (i < MOST)
        this.cut.papers.value[i].set(s.wall).multiplyScalar(s.light);
    });
  }
  /** Where somebody in it is, in the world, and so much over their feet. */
  stands(x: Seated, over = 0) {
    const { x: a, y, z } = this.life?.where(x.id) ?? x.at;
    return this.rooms.localToWorld(new THREE.Vector3(a, y + over, z));
  }
  /** The left end of a floor on the screen's side of the camera, for its name. */
  edge(i: number, camera: THREE.Camera) {
    const s = this.inside!.storeys[i];
    const right = new THREE.Vector3()
      .setFromMatrixColumn(camera.matrixWorld, 0)
      .setY(0)
      .normalize();
    let best = new THREE.Vector3();
    let least = Infinity;
    for (const [x, z] of s.outline.flat()) {
      const p = this.rooms.localToWorld(
        new THREE.Vector3(x, s.y + s.h * 0.45, z),
      );
      const d = p.dot(right);
      if (d < least) [least, best] = [d, p];
    }
    return best;
  }
  /** Which floor a point in the world is on. */
  floorAt(p: THREE.Vector3): number {
    const y = this.rooms.worldToLocal(p.clone()).y;
    const under = this.inside!.storeys.filter((s) => s.y <= y + 0.7);
    return Math.max(0, under.length - 1);
  }
  close() {
    this.life?.destroy();
    this.inside?.destroy();
    this.life = this.inside = null;
    this.data = null;
    this.floor = "all";
    this.clear();
    this.id = null;
  }
  /** Whether the roof is on its way up or down. */
  get going() {
    return Math.abs(this.cut.lid.value - this.lidTo) > 0.02;
  }
  /** Lets what moves go on: wheels, and the walls that make way for the eye. `open` is how far they did. */
  move(
    camera: THREE.Camera,
    dt: number,
    jump: boolean,
    open: number,
    still = false,
  ) {
    const { cut } = this;
    if (this.open !== open) this.dirty = true;
    this.open = open;
    this.eye.copy(camera.position);
    cut.open.value = smooth(open);
    const eye = cut.eye.value
      .set(
        camera.position.x - this.root.position.x,
        camera.position.z - this.root.position.z,
      )
      .normalize();
    for (const { from, to } of this.live)
      from.forEach((o, i) => {
        to[i].position.copy(o.position);
        to[i].quaternion.copy(o.quaternion);
        to[i].scale.copy(o.scale);
        to[i].visible = o.visible;
      });
    const line =
      cut.top.value + (cut.foot.value - cut.top.value) * cut.open.value;
    // The floor looked at by itself: nothing hangs over it either, such as the water of the basin.
    const lone = this.inside && open > 0 && this.lidded() ? this.lone() : null;
    const near = lone
      ? this.inside!.storeys[this.floor === "all" ? 0 : this.floor].h *
        this.inside!.k *
        0.5
      : 0;
    for (const x of this.loose) {
      const [dx, dz] = [
        x.at.x - this.root.position.x,
        x.at.z - this.root.position.z,
      ];
      // Beating bellows and falling hammers: the highest they ever got.
      if (lone) x.high = Math.max(x.high, HIGH.setFromObject(x.it).max.y);
      const before = dx * eye.x + dz * eye.y > -0.1 * Math.hypot(dx, dz);
      const off =
        open > 0 &&
        !this.inside?.storeys.every((s) => s.open) &&
        ((before && x.at.y > line && x.low < cut.roof.value - 0.3) ||
          x.at.y > cut.lid.value ||
          // What reaches over that floor goes as a whole: cut through it would be hollow.
          (lone && x.high > cut.lid.value - near) ||
          lone?.(x.at, x.low));
      const was = x.there;
      x.there = jump
        ? Number(!off)
        : Math.min(1, Math.max(0, x.there + (off ? -dt : dt) * 3.4));
      if (was !== x.there) this.dirty = true;
      x.it.visible = x.there > 0;
      x.it.scale.copy(x.size).multiplyScalar(Math.max(0.001, smooth(x.there)));
    }
    if (!this.inside) return;
    if (this.life && open > 0) {
      if (!still) this.life.move(dt);
      this.life.draw(this.floor === "all" ? 99 : this.floor);
    }
    const f = jump ? 1 : 1 - Math.exp(-dt * 5);
    const { mid, h } = this.measure(this.id!);
    const over = Math.max(mid.y + h, cut.roof.value) + 0.6;
    const s = this.inside.storeys[this.floor === "all" ? 0 : this.floor];
    this.lidTo =
      this.lidded() && open > 0
        ? this.own.position.y + this.overOne() * this.inside.k
        : over;
    // The roof goes when the front does.
    if (open < 1 && this.lidTo < over)
      this.lidTo = over + (this.lidTo - over) * smooth(open);
    if (this.going) this.dirty = true;
    cut.lid.value = this.going
      ? cut.lid.value + (this.lidTo - cut.lid.value) * f
      : this.lidTo;
    const to = this.frameIn(this.floor)!;
    const y = to.at.y - this.root.position.y;
    const one = this.lidded() ? 1 : 0;
    // What stands before the one floor makes way too, from its middle out.
    const { seen } = cut;
    if (one) {
      this.around(s);
      // A step or a kerb is in nobody's way.
      seen.value.x = this.own.position.y + (s.y + s.h * 0.07) * this.inside.k;
    }
    const wide = s.open ? 0 : one * 0.97 * smooth(open);
    if (Math.abs(seen.value.y - wide) > 0.001) {
      seen.value.y += (wide - seen.value.y) * f;
      this.dirty = true;
    }
    if (Math.abs(this.lit.y - y) + Math.abs(this.lit.h - to.h) > 0.01)
      this.dirty = true;
    this.lit.y += (y - this.lit.y) * f;
    this.lit.r += (to.r - this.lit.r) * f;
    this.lit.h += (to.h - this.lit.h) * f;
    this.lit.one += (one - this.lit.one) * f;
    // How bright somebody wanted this floor.
    const bright = one ? s.light : 1;
    if (Math.abs(this.lit.bright - bright) > 0.005) this.dirty = true;
    this.lit.bright += (bright - this.lit.bright) * f;
    this.warm(f);
  }
  /** The light of its lava goes from room to room with the look. With the whole house open, the hottest rooms have one each. */
  private warm(f: number) {
    const all = this.inside!.storeys;
    const hot = (s: Storey) => s.heat?.much ?? 0;
    const want =
      this.floor === "all"
        ? all
            .filter((s) => s.heat)
            .sort((a, b) => hot(b) - hot(a))
            .slice(0, FIRES)
        : [all[this.floor]];
    for (const [i, fire] of this.fires.entries()) {
      const s = want[i];
      // Where the lava stands still, only the embers are left.
      const much = s?.heat
        ? Math.min(1, 0.3 + s.heat.much / 5) * (this.cold ? 0.12 : 1)
        : 0;
      const of = s?.heat
        ? `${this.id} ${all.indexOf(s)} ${s.heat.at.map((v) => v.toFixed(1))}`
        : "";
      if (fire.of !== of) {
        // It goes out where it was before it lights up in the next room.
        if (fire.much > 0.02 && f < 1) {
          fire.much *= 1 - f;
          this.dirty = true;
          continue;
        }
        [fire.of, fire.much] = [of, 0];
        if (s?.heat) {
          const [x, y, z] = s.heat.at;
          this.rooms.localToWorld(fire.at.set(x, s.y + y + 0.9, z));
        }
      }
      if (Math.abs(much - fire.much) > 0.005) this.dirty = true;
      fire.much += (much - fire.much) * f;
    }
  }
  /** The light, before a picture is drawn. Shut, nothing of the inside need be drawn. */
  pose() {
    const f = smooth(this.open);
    this.rooms.visible = this.open > 0;
    const { h, r } = this.measure(this.id!);
    const k = this.rooms.scale.x;
    const { lit } = this;
    const by = (a: number, b: number) => a + (b - a) * f;
    this.sky.intensity = by(0.75, (0.85 - 0.25 * lit.one) * lit.bright);
    this.key.intensity = by(2.2, (1.4 - 0.25 * lit.one) * lit.bright);
    for (const { lamp, at, much } of this.fires) {
      lamp.position.copy(at);
      lamp.intensity = 46 * k * k * much * f;
      lamp.distance = 16 * k;
    }
    // Light gets weaker by the square of how far it goes, and here everything is small.
    this.lamp.intensity = 17 * k * k * lit.one * f * lit.bright;
    this.lamp.distance = 30 * k;
    this.lamp.position.set(0, lit.y + 2.4 * k, 0);
    this.light(by(r / 0.86, lit.r), by(h, lit.h), by(0, lit.y - lit.h / 2));
  }
  private light(r: number, h: number, foot: number) {
    const s = Math.max(r * 1.2, h * 0.75) + r * 0.2;
    this.key.position.set(s * 1.1, foot + s * 1.7 + h * 0.4, s * 1.5);
    this.key.target.position.set(0, foot + h * 0.35, 0);
    Object.assign(this.key.shadow.camera, {
      left: -s * 1.25,
      right: s * 1.25,
      top: s * 1.25,
      bottom: -s * 1.25,
      near: 0.1,
      far: s * 6,
    });
    this.key.shadow.camera.updateProjectionMatrix();
    this.key.shadow.normalBias = 0.004 + s * 0.0015;
  }
  destroy() {
    this.close();
    this.env?.dispose();
    this.back.geometry.dispose();
    (this.back.material as THREE.Material).dispose();
    this.key.dispose();
    this.shade.dispose();
    for (const m of Object.values(this.mats)) m.dispose();
  }
}
/** Half of these is under the street. */
export const SUNK = new Set<string>(["dangle"]);
/** Their rooms are in the very parts that turn over the city. */
const FROZEN = new Set<string>(["dangle"]);
const HIGH = new THREE.Box3();
const madeOf = (data: DeepInside) => JSON.stringify(data.made ?? null);
const smooth = (x: number) => x * x * (3 - 2 * x);
/** From where to where something goes: right, and out. */
const sides = (all: readonly P2[]) =>
  [0, 1].flatMap((i) => [
    Math.min(...all.map((p) => p[i])),
    Math.max(...all.map((p) => p[i])),
  ]);
const areaOf = (l: readonly P2[]) =>
  l.reduce((a, [x, z], i) => {
    const [u, v] = l[(i + 1) % l.length];
    return a + (x * v - u * z) / 2;
  }, 0);
