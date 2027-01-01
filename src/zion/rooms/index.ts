/**
 * The rooms lane's one function for world.ts: `rooms(l)` gives a group and `open(id, level)`. A home is made when it is
 * opened (furniture, walls, people) and dropped when it is closed; the city's rock between the eye and the home is cut
 * away (cut.ts) as its walls sink, and the camera's flight is the page's, on the springs of move.ts (`Inside`).
 */
import { homeView, opened } from "../clearview";
import * as THREE from "three";
import { lightAt, tideAt } from "../air";
import { cos, dice, sin } from "../base";
import type { Kit } from "../kit";
import { cutMaterial, cutUniforms, type Cut } from "./cut";
import { buildHome, Geo, SKIN, WALLS, type Built } from "./draw";
import { Folk, lookFor, UNIT } from "../life/folk";
import { poseOf } from "./poses";
import { moving } from "./walk";
import { going } from "../life/acts";
import { great, type HomeShape, type HomeSpec, type Opening } from "./kinds";
import { planOf, type Plan } from "./layout";
import { pickWindow, Rig, sizeOf, viewOf, windowView, type View } from "./move";
import { householdOf, type Household } from "./names";
import { sceneAt, type Scene, type Why } from "./people";
import { depth, floorY, shapeOf, THICK, toLocal, toWorld } from "./shape";
import { doing, THING_VERBS, thingWord } from "./words";
import { fogInside, MOST_FIRES, MOST_WINDOWS, roomStuff, roomUniforms, type RoomUniforms } from "./stuff";
import { STAND } from "./stand";
import { ARENA, SEAT, toWorld as skullWorld } from "../dragon";
import { ROCKS } from "../plan";

import type { Drawn, Lane } from "../lane";
export type { Drawn, Lane };

/**
 * The Skull opens too (the task, and USER_DIRECTION_DRAGON): the way in under the lowest tier, the fighting skin, the
 * tiers and the boxes in the teeth. Rooms adds it when the register hasn't got it.
 */
export const SKULL_HOME: HomeSpec = {
  id: "place:skull",
  name: "The Skull",
  calling: "carver",
  owner: "carver",
  build: "skull",
  rock: ROCKS.find((k) => k.why === "carries the Skull")?.id ?? "",
  sill: skullWorld([SEAT.x, ARENA.floor - 7, SEAT.z]),
  face: 0,
  wide: 110,
  deep: 60,
  floors: 5,
  wealth: 2,
  place: "The Skull",
};
/** The homes rooms knows: the lead's register (homes.ts), or the stand-in when a page gives none; and the Skull. */
export const homesOf = (l: { homes: readonly HomeSpec[] }) => {
  const list = l.homes.length ? [...l.homes] : [...STAND];
  if (!list.some((h) => h.build === "skull")) list.push(SKULL_HOME);
  return list;
};

/** One home, open: everything in it, in its own frame, set where it stands. */
export class Opened {
  readonly group = new THREE.Group();
  /** what sways (a hung cabin) or breathes (a tent) */
  private inner = new THREE.Group();
  readonly shape: HomeShape;
  readonly plan: Plan;
  readonly hh: Household;
  readonly built: Built;
  scene: Scene | null = null;
  private folk: Folk;
  private sleepers: THREE.InstancedMesh[];
  private why = new THREE.Group();
  private mats: THREE.Material[] = [];
  private fogMat = fogInside();
  private hourNow = -1;
  private litNow = -1;
  constructor(readonly spec: HomeSpec, all: readonly HomeSpec[], readonly u: RoomUniforms) {
    this.shape = shapeOf(spec);
    this.hh = householdOf(spec);
    this.plan = planOf(spec, all, shapeOf, householdOf);
    this.built = buildHome(spec, this.shape, this.plan, this.hh);
    const room = roomStuff(u);
    const glow = roomStuff(u, 1);
    const panes = roomStuff(u, 2);
    this.mats.push(room, glow, panes, this.fogMat);
    for (const [g, m] of [[this.built.geo, room], [this.built.glow, glow], [this.built.panes, panes]] as const) {
      if (!g.pos.length) continue;
      const mesh = new THREE.Mesh(g.geometry(), m);
      mesh.frustumCulled = false;
      this.inner.add(mesh);
    }
    this.inner.add(this.backdrop(room));
    this.folk = new Folk(great(spec) || spec.build === "skull" ? 120 : 40, room);
    // Who sleeps is under the quilt: a mound of it, the head on the pillow.
    const mound = new THREE.SphereGeometry(1, 10, 6);
    const head = new THREE.SphereGeometry(1, 9, 6);
    for (const g of [mound, head]) g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
    this.sleepers = [new THREE.InstancedMesh(mound, room, 64), new THREE.InstancedMesh(head, room, 64)];
    for (const m of this.sleepers) {
      m.frustumCulled = false;
      m.count = 0;
      m.setColorAt(0, new THREE.Color("#fff"));
    }
    this.inner.add(this.folk.group, this.why, ...this.sleepers);
    this.group.add(this.inner);
    this.group.position.set(...this.shape.frame.at);
    this.group.rotation.y = this.shape.frame.yaw;
    this.group.updateMatrixWorld(true);
  }
  /**
   * The rock round an opened home, seen through the hole: the inside of a ball about it, banded like the beds it is
   * cut through, drawn only while the home is open and only inside the bore (stuff.ts, kind 4). A built home in the
   * open air has none.
   */
  private backdrop(room: THREE.Material) {
    const g = new Geo();
    const sh = this.shape;
    if (!["carved", "leaner", "nod"].includes(sh.build)) return new THREE.Group();
    const z = sizeOf(sh);
    const R = Math.max(2.5, z.r * 1.15) * 1.15;
    const [cx, cy, cz] = z.local;
    const n = 20;
    const m = 12;
    const P = (i: number, j: number): [number, number, number] => {
      const a = (i / n) * Math.PI * 2;
      const b = (j / m) * Math.PI - Math.PI / 2;
      return [cx + cos(a) * cos(b) * R, cy + sin(b) * R * 1.2, cz + sin(a) * cos(b) * R];
    };
    const TONE = ["#7a3622", "#8e4a2a", "#9a6a5a", "#b8a084", "#5e4a40", "#9a7450", "#8a6458", "#7c6a58"];
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const [a, b, c, d] = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)];
        const y = sh.frame.at[1] + (a[1] + c[1]) / 2;
        const col = TONE[Math.floor(dice(Math.floor(y / 2.5) * 1.7) * TONE.length)];
        g.quad(a, d, c, b, col, [0, 0, 4, 0], 0);
      }
    const mesh = new THREE.Mesh(g.geometry(), room);
    mesh.frustumCulled = false;
    return mesh;
  }
  /** Who is where, and why an empty room is empty, for an hour; and what shines, for the hour it is lit as. */
  setHour(h: number, lit = h) {
    const [band, light] = [h, lit].map((x) => Math.round(x * 4) / 4);
    if (band !== this.hourNow) {
      this.hourNow = band;
      this.scene = sceneAt(this.spec, this.shape, this.plan, this.hh, h);
      this.floorCache.clear();
      this.reasons(h);
    }
    if (light === this.litNow) return;
    this.litNow = light;
    const l = lightAt(lit);
    const day = l.mid.clone().lerp(l.top, 0.4).multiplyScalar(l.fill * 1.4 * (1 - 0.85 * l.night)).add(new THREE.Color(0.02, 0.025, 0.05));
    this.u.uDay.value.copy(day);
    this.u.uSun.value.copy(l.sun).multiplyScalar(l.power * 0.32 * (1 - l.night));
    this.u.uSunDir.value.copy(l.sunAt).normalize();
    this.u.uNight.value = l.night;
    this.u.uOutdoor.value = great(this.spec) || this.spec.build === "skull" ? 1 : 0;
    this.lights(l.night);
  }
  /** Windows and fires into the room material: the nearest and brightest first, as many as it holds. */
  private lights(night: number) {
    const f = this.shape.frame;
    const ws = this.shape.windows.concat(this.shape.doors).slice(0, MOST_WINDOWS);
    ws.forEach((w: Opening, i) => {
      const p = toWorld(f, w.at);
      const o = toWorld({ at: [0, 0, 0], yaw: f.yaw }, w.out);
      this.u.uWin.value[i].set(p[0], p[1], p[2], w.w);
      this.u.uWinO.value[i].set(o[0], o[1], o[2], w.h);
      const fl = this.shape.floors[w.floor];
      this.u.uWinF.value[i].set(f.at[1] + fl.y - 0.1, f.at[1] + fl.y + fl.h + 0.05);
    });
    this.u.uNW.value = ws.length;
    const fires = [...this.built.fires].sort((a, b) => b.power - a.power).slice(0, MOST_FIRES);
    // A lamp burns by night, and by day too in a room with hardly a window (deep in a Nod, at the back of a bone).
    const lit = (q: (typeof fires)[number]) => {
      const fl = this.shape.floors.find((x) => q.at[1] >= x.y - 0.1 && q.at[1] <= x.y + x.h + 0.1);
      const panes = fl ? this.shape.windows.filter((w) => w.floor === fl.n).reduce((a, w) => a + w.w * w.h, 0) : 0;
      return panes < 1.2 ? 1 : 0.15 + 0.85 * night;
    };
    fires.forEach((q, i) => {
      const p = toWorld(f, q.at);
      this.u.uFire.value[i].set(p[0], p[1], p[2], q.power * (q.lamp ? lit(q) : 1));
      this.u.uFireC.value[i].set(q.colour);
    });
    this.u.uNF.value = fires.length;
  }
  /** What one sees in a room nobody is in: fog to the tide in a cellar, shutters closed, work under a cloth. */
  private reasons(h: number) {
    for (const c of [...this.why.children]) {
      this.why.remove(c);
      (c as THREE.Mesh).geometry?.dispose();
    }
    if (!this.scene) return;
    const g = new Geo();
    const tide = tideAt(h);
    for (const r of this.scene.rooms) {
      if (r.use) continue;
      const fl = this.shape.floors[r.floor];
      const why = r.why as Why;
      const worldY = this.shape.frame.at[1] + fl.y;
      if (why === "flooded") {
        // The fog stands in the cellar to the tide, or to its ceiling.
        const top = Math.min(fl.h - 0.05, Math.max(0.3, tide - worldY));
        const fg = new Geo();
        const n = fl.pts.length;
        const P = (i: number, y: number): [number, number, number] => [fl.pts[i % n][0], floorY(fl, fl.pts[i % n][0], fl.pts[i % n][1]) + y, fl.pts[i % n][1]];
        for (let i = 0; i < n; i++) {
          fg.quad(P(i, 0.02), P(i + 1, 0.02), P(i + 1, top), P(i, top), "#ffffff");
          fg.tri(P(0, top), P(i, top), P(i + 1, top), "#ffffff");
        }
        const mesh = new THREE.Mesh(fg.geometry(), this.fogMat);
        mesh.renderOrder = 3;
        this.why.add(mesh);
        continue;
      }
      // Shutters closed over every window of the floor, boards across from inside (an airing room keeps them open).
      for (const w of why === "aired" ? [] : this.shape.windows.filter((q) => q.floor === r.floor)) {
        const side: [number, number, number] = [-w.out[2], 0, w.out[0]];
        const at = (u: number, v: number, o: number): [number, number, number] => [w.at[0] + side[0] * u - w.out[0] * o, w.at[1] + v, w.at[2] + side[2] * u - w.out[2] * o];
        const [a, b] = [w.w / 2 + 0.04, w.h / 2 + 0.04];
        const wall = this.shape.floors[w.floor].wall;
        g.quad(at(-a, -b, wall * 0.5), at(a, -b, wall * 0.5), at(a, b, wall * 0.5), at(-a, b, wall * 0.5), "#6a4028", [w.out[0], w.out[2], WALLS, fl.h], worldY);
        g.quad(at(-a, -b, wall * 0.5), at(-a, b, wall * 0.5), at(a, b, wall * 0.5), at(a, -b, wall * 0.5), "#6a4028", [w.out[0], w.out[2], WALLS, fl.h], worldY);
      }
      if (why === "aired") {
        // The bedding is out: quilts folded over the window sills to air, the beds bare.
        for (const w of this.shape.windows.filter((q) => q.floor === r.floor)) {
          const side: [number, number, number] = [-w.out[2], 0, w.out[0]];
          const wall = this.shape.floors[w.floor].wall;
          const sill = w.at[1] - w.h / 2;
          const at = (u: number, v: number, o: number): [number, number, number] => [w.at[0] + side[0] * u + w.out[0] * o, sill + v, w.at[2] + side[2] * u + w.out[2] * o];
          const a = w.w * 0.42;
          const col = this.hh.people[0]?.cloth[1] ?? "#c8452f";
          // They go with the wall: when it sinks to show the room, so do they.
          const aw: [number, number, number, number] = [w.out[0], w.out[2], WALLS, fl.h];
          g.quad(at(-a, 0.02, -wall - 0.05), at(a, 0.02, -wall - 0.05), at(a, 0.02, 0.05), at(-a, 0.02, 0.05), col, aw, worldY);
          g.quad(at(-a, 0.02, 0.05), at(a, 0.02, 0.05), at(a, -0.3, 0.08), at(-a, -0.3, 0.08), col, aw, worldY);
          g.quad(at(-a, 0.02, -wall - 0.05), at(-a, -0.25, -wall - 0.08), at(a, -0.25, -wall - 0.08), at(a, 0.02, -wall - 0.05), col, aw, worldY);
        }
        continue;
      }
      if (why === "covered" || why === "embers") {
        // Work under a cloth; beds stripped and quilts over the sills; cushions stacked and the lamp put out.
        const room = this.plan.rooms[r.floor];
        for (const it of room.items) {
          if (it.rest === "ceiling" || it.h < 0.15) continue;
          const col = why === "covered" ? "#d8ccb0" : "#7a5a4a";
          const [c, s] = [cos(it.face), sin(it.face)];
          const P = (u: number, v: number, y: number): [number, number, number] => [it.x + u * c + v * s, it.y + y, it.z - u * s + v * c];
          const [A, B, H] = [it.w / 2 + 0.03, it.d / 2 + 0.03, it.h + 0.03];
          g.quad(P(-A, -B, H), P(-A, B, H), P(A, B, H), P(A, -B, H), col);
          for (const [u0, v0, u1, v1] of [[-A, B, A, B], [A, B, A, -B], [A, -B, -A, -B], [-A, -B, -A, B]]) g.quad(P(u0, v0, H), P(u0, v0, H * 0.35), P(u1, v1, H * 0.35), P(u1, v1, H), col);
        }
      }
    }
    if (g.pos.length) this.why.add(new THREE.Mesh(g.geometry(), this.mats[0]));
  }
  private floorCache = new Map<number, NonNullable<Opened["scene"]>["placed"]>();
  private byFloor(n: number) {
    let l = this.floorCache.get(n);
    if (!l) this.floorCache.set(n, (l = (this.scene?.placed ?? []).filter((p) => p.floor === n)));
    return l;
  }
  /** Where somebody of a room is now: at their spot, or off on an errand across it (walk.ts). */
  private stands(q: Scene["placed"][number], t: number) {
    const mv = q.seat > 0 || q.act === "lie" ? null : moving(q, this.plan.rooms[q.floor], this.byFloor(q.floor), t);
    if (!mv) return { at: [q.x, q.y, q.z] as const, does: q.act, thing: q.item };
    const y = mv.x === q.x ? q.y : floorY(this.shape.floors[q.floor], mv.x, mv.z);
    return { at: [mv.x, y, mv.z] as const, does: mv.stride === null ? mv.act : null, thing: undefined };
  }
  /** Somebody in the rooms on that line of the canyon (`d` of length 1), the nearest: who they are, what they do, and where. */
  person(o: THREE.Vector3, d: THREE.Vector3, level: number | "all"): { words: string; far: number } | null {
    const f = this.shape.frame;
    const [from, to] = [toLocal(f, [o.x, o.y, o.z]), toLocal(f, [o.x + d.x, o.y + d.y, o.z + d.z])];
    const way = to.map((x, i) => x - from[i]);
    let best: { q: Scene["placed"][number]; is: ReturnType<Opened["stands"]>; far: number; off: number } | null = null;
    for (const q of this.scene?.placed ?? []) {
      if (level !== "all" && q.floor !== level) continue;
      const is = this.stands(q, this.now);
      // the middle of a body: a grown-up stands 0.85 high (life/folk.ts, UNIT), who sits or lies is lower
      const up = q.act === "lie" ? 0.15 : q.seat > 0 ? q.seat + 0.25 : 0.45;
      const [x, y, z] = [is.at[0] - from[0], is.at[1] + up - from[1], is.at[2] - from[2]];
      const far = x * way[0] + y * way[1] + z * way[2];
      const off = Math.sqrt(Math.max(0, x * x + y * y + z * z - far * far));
      if (far < 0.3 || off > 0.4 || (best && off + far * 0.02 > best.off)) continue;
      best = { q, is, far, off: off + far * 0.02 };
    }
    if (!best) return null;
    return { words: this.said(best.q, best.is), far: best.far };
  }
  private said(q: Scene["placed"][number], is: ReturnType<Opened["stands"]>) {
    const thing = this.plan.rooms[q.floor].items.find((x) => x.key === is.thing)?.name;
    const does = is.does === null ? "walking across the room" : thing && THING_VERBS[thing] ? `${THING_VERBS[thing]} the ${thingWord(thing)}` : doing(is.does, thing && thingWord(thing));
    return `${q.person.name}: ${does}`;
  }
  /** Everybody on these floors: what they do, and where over their head is in the canyon, null once they are gone. */
  everybody(level: number | "all") {
    const over = (id: string) => {
      const q = this.scene?.placed.find((x) => x.person.id === id);
      if (!q) return null;
      const [x, y, z] = this.stands(q, this.now).at;
      return toWorld(this.shape.frame, [x, y + (q.act === "lie" ? 0.45 : q.seat > 0 ? q.seat + 0.65 : 1.05), z]);
    };
    return (this.scene?.placed ?? [])
      .filter((q) => level === "all" || q.floor === level)
      .map((q) => ({ key: q.person.id, name: q.person.name, words: this.said(q, this.stands(q, this.now)), over: () => over(q.person.id) }));
  }
  private now = 0;
  /** Every picture: people at what they do, a cabin's sway, a tent's breath. */
  tick(t: number) {
    this.now = t;
    const sh = this.shape;
    if (sh.sway) {
      const a = sin((t / sh.sway.period) * Math.PI * 2) * sh.sway.amp;
      const p = sh.sway.pivot;
      const m = new THREE.Matrix4().makeTranslation(p[0], p[1], p[2]).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(a * 0.4, 0, a))).multiply(new THREE.Matrix4().makeTranslation(-p[0], -p[1], -p[2]));
      this.inner.matrixAutoUpdate = false;
      this.inner.matrix.copy(m);
    }
    this.folk.begin();
    const [mound, pillow] = this.sleepers;
    mound.count = pillow.count = 0;
    const mtx = new THREE.Matrix4();
    const col = new THREE.Color();
    for (const q of this.scene?.placed ?? []) {
      const look = lookFor(q.person.id, q.person.calling, q.person.age === "child");
      const seed = dice(q.x * 7.1 + q.z * 3.3) * 10;
      const k = UNIT * look.tall;
      if (q.act === "lie") {
        // Along the bed, the way `face` says, breathing slowly under the quilt.
        if (mound.count >= 64) continue;
        const [s, c] = [sin(q.face), cos(q.face)];
        const breath = 1 + 0.04 * sin(t * 1.4 + seed);
        const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), q.face);
        mtx.compose(new THREE.Vector3(q.x - s * 0.1 * k, q.y + 0.09 * k * breath, q.z - c * 0.1 * k), turn, new THREE.Vector3(0.22 * k, 0.12 * k * breath, 0.78 * k));
        mound.setMatrixAt(mound.count, mtx);
        mound.setColorAt(mound.count++, col.set(q.person.cloth[1]));
        mtx.compose(new THREE.Vector3(q.x + s * 0.78 * k, q.y + 0.14 * k, q.z + c * 0.78 * k), turn, new THREE.Vector3(0.15 * k, 0.15 * k, 0.17 * k));
        pillow.setMatrixAt(pillow.count, mtx);
        pillow.setColorAt(pillow.count++, look.skin);
        continue;
      }
      // One who stands may be off on an errand across the room (walk.ts).
      const room = this.plan.rooms[q.floor];
      const mv = q.seat > 0 ? null : moving(q, room, this.byFloor(q.floor), t);
      if (mv && mv.stride !== null) {
        const f = this.shape.floors[q.floor];
        this.folk.add(look, { at: [mv.x, floorY(f, mv.x, mv.z), mv.z], face: mv.face, pose: going(mv.stride / (1.05 * k), 1, null), t: t + seed });
        continue;
      }
      if (mv) {
        const f = this.shape.floors[q.floor];
        this.folk.add(look, { at: [mv.x, mv.x === q.x ? q.y : floorY(f, mv.x, mv.z), mv.z], face: mv.face, pose: poseOf(mv.act, t + seed, seed), t: t + seed, talks: mv.act === "talk" || mv.act === "sell" });
        continue;
      }
      let pose = poseOf(q.act, t + seed, seed);
      if (q.seat > 0) {
        // Seat height in the person's own metres: lower the hip onto the seat, chest and head with it.
        const dz = q.seat / k - pose.hip[2];
        pose = { ...pose, hip: [pose.hip[0], pose.hip[1], pose.hip[2] + dz], chest: [pose.chest[0], pose.chest[1], pose.chest[2] + dz], head: [pose.head[0], pose.head[1], pose.head[2] + dz], hands: [[pose.hands[0][0], pose.hands[0][1], pose.hands[0][2] + dz], [pose.hands[1][0], pose.hands[1][1], pose.hands[1][2] + dz]] };
      }
      this.folk.add(look, { at: [q.x, q.y, q.z], face: q.face, pose, t: t + seed, up: q.seat > 0, talks: q.act === "talk" || q.act === "sell" });
    }
    for (const m of this.sleepers) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    this.folk.end();
  }
  dispose() {
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    for (const m of this.mats) m.dispose();
  }
}

/** The lane: one home open at a time, opened and closed with the walls sinking and the rock cut away. */
export interface RoomsDrawn extends Drawn {
  reducedMotion: boolean;
  cut: Cut;
  homes: HomeSpec[];
  u: RoomUniforms;
  opened(): Opened | null;
  /** seen from inside, out of a window: the walls stand and the rock stays */
  window(on: boolean, w?: Opening): void;
  open(id: string | null, level?: number | "all"): void;
  hour(h: number): void;
  tick(t: number, hour: number, eye: THREE.Vector3 | null): void;
  took: Record<string, number>;
}
export function rooms(l: Lane, extraCut: THREE.Material[] = []): RoomsDrawn {
  const group = new THREE.Group();
  group.name = "rooms";
  const cut = cutUniforms();
  for (const m of [l.stuff.rock, l.stuff.bone, l.stuff.plain, l.stuff.glow, l.stuff.egg, ...extraCut]) cutMaterial(m, cut);
  const u = roomUniforms();
  // The rooms and the city's cut share the bore.
  u.uCutAt = cut.uCutAt;
  u.uCutEye = cut.uCutEye;
  u.uCutR = cut.uCutR;
  const homes = homesOf(l);
  let now: Opened | null = null;
  let going: Opened | null = null;
  let want = 0;
  let level: number | "all" = "all";
  let hourNow = 12;
  /** the hour it is lit as, where somebody says it; else the same */
  let lit: number | null = null;
  let last = -1;
  let inWindow = false;
  let through: Opening | null = null;
  const set = (o: Opened) => {
    const z = sizeOf(o.shape);
    cut.uCutAt.value.set(...z.mid);
    cut.uCutR.value = Math.max(2.5, z.r * 1.15);
    cut.uCutF.value.set(o.shape.frame.at[0], o.shape.frame.at[2], o.shape.frame.yaw);
    const pts = o.shape.floors.flatMap((f) => f.pts);
    const pad = Math.max(...o.shape.floors.map((f) => f.wall)) + 0.15;
    cut.uCutLo.value.set(Math.min(...pts.map((p) => p[0])) - pad, o.shape.frame.at[1] + z.lo - 0.2, Math.min(...pts.map((p) => p[1])) - pad);
    cut.uCutHi.value.set(Math.max(...pts.map((p) => p[0])) + pad, o.shape.frame.at[1] + z.hi + 0.6, Math.max(...pts.map((p) => p[1])) + pad);
  };
  const lidFor = (o: Opened, lv: number | "all") => {
    if (lv === "all") return 1e6;
    const i = Math.max(0, Math.min(o.shape.floors.length - 1, lv));
    const f = o.shape.floors[i];
    // Under the lowest point of the floor above (floors slope with the beds), or the top of this one's walls.
    const up = o.shape.floors[i + 1];
    const under = up ? Math.min(...up.pts.map(([x, z]) => floorY(up, x + up.lean[0] * 0, z)), floorY(up, 0, 0)) - THICK - 0.01 : Infinity;
    return o.shape.frame.at[1] + Math.min(f.y + f.h - 0.02, under);
  };
  const drawn: RoomsDrawn = {
    reducedMotion: false,
    group,
    cut,
    homes,
    u,
    opened: () => now,
    window: (on: boolean, w?: Opening) => {
      // Back from a window: the bore round the home as it was.
      if (inWindow && !on && now) set(now);
      inWindow = on;
      through = w ?? null;
    },
    took: {},
    open(id: string | null, lv: number | "all" = "all") {
      if (!id) {
        want = 0;
        return;
      }
      level = lv;
      if (now?.spec.id === id) {
        want = 1;
        return;
      }
      const spec = homes.find((h) => h.id === id);
      if (!spec) return;
      const t0 = performance.now();
      if (now) {
        // One waiting to be cleared is cleared now: a second opening before the next picture left it on the card
        // (audit A35: Kettlery then Shellworks within 0.7 s kept 103 geometries).
        if (going) {
          group.remove(going.group);
          going.dispose();
        }
        going = now;
      }
      now = new Opened(spec, homes, u);
      now.setHour(hourNow, lit ?? hourNow);
      drawn.took[id] = Math.round(performance.now() - t0);
      group.add(now.group);
      want = 1;
      u.uOpen.value = 0;
      set(now);
    },
    hour(h: number) {
      lit = h;
      now?.setHour(hourNow, h);
    },
    tick(t: number, h: number, eye: THREE.Vector3 | null) {
      if (h !== hourNow) now?.setHour((hourNow = h), lit ?? h);
      u.uTime.value = t;
      if (going) {
        group.remove(going.group);
        going.dispose();
        going = null;
      }
      // Walls sink over 0.95 s and rise again as fast: a straight ramp, softened where it is used.
      const dt = last < 0 ? 0 : Math.max(0, Math.min(0.1, t - last));
      last = t;
      const step = drawn.reducedMotion ? 1 : dt / 0.95;
      u.uOpen.value += Math.max(-step, Math.min(step, want - u.uOpen.value));
      u.uOpen.value = Math.max(0, Math.min(1, u.uOpen.value));
      // The arena and a great tent are open to the sky: nothing of the city is cut to see into them (the way in under
      // the Skull's tiers is in its spire, so that level is cut).
      const open = now && (great(now.spec) || (now.spec.build === "skull" && level !== 0));
      cut.uCut.value = open ? 0 : inWindow ? (through ? 1 : 0) : u.uOpen.value;
      cut.uCutWidth.value = !inWindow && now?.spec.build === "rookery" ? 2.5 : 1;
      cut.uCutLen.value = 1e6;
      if (inWindow && through && now) {
        // Out of a window: only what stands in the window itself is bored through (another's front over the opening),
        // as deep as a front is; the city beyond stays.
        const f = now.shape.frame;
        // From where the eye stands in the room (another's front may reach into it) out through the window and a
        // front's depth beyond: the city further out stays.
        const back = now.shape.floors[through.floor].wall + 1.8;
        const p = toWorld(f, [through.at[0] - through.out[0] * back, through.at[1], through.at[2] - through.out[2] * back]);
        const o = toWorld({ at: [0, 0, 0], yaw: f.yaw }, through.out);
        cut.uCutAt.value.set(p[0], p[1], p[2]);
        cut.uCutEye.value.set(o[0], o[1], o[2]).normalize();
        cut.uCutR.value = Math.max(through.w, through.h) * 0.62;
        cut.uCutLen.value = back + 3.5;
        cut.uCutLo.value.set(1, 1, 1);
        cut.uCutHi.value.set(0, 0, 0);
      }
      // From inside, the walls stand: the room is there, made, and its windows look out.
      if (inWindow) u.uOpen.value = 0;
      if (now) {
        const lid = lidFor(now, level);
        u.uLid.value = drawn.reducedMotion || u.uLid.value > 1e5 || lid > 1e5 ? lid : u.uLid.value + (lid - u.uLid.value) * 0.12;
        if (eye && !inWindow) {
          const z = sizeOf(now.shape);
          const d = new THREE.Vector3(eye.x - z.mid[0], 0, eye.z - z.mid[2]);
          if (d.lengthSq() > 1e-6) u.uEye.value.set(d.x, d.z).normalize();
          cut.uCutEye.value.set(eye.x - z.mid[0], eye.y - z.mid[1], eye.z - z.mid[2]).normalize();
        }
        now.tick(t);
        if (want === 0 && u.uOpen.value <= 0) {
          group.remove(now.group);
          now.dispose();
          now = null;
        }
      }
    },
  };
  return drawn;
}

/**
 * The camera for "See Inside": the city, a home's outside, all its levels, one level and back, as one flight on
 * springs. The page owns the canvas and the input; it calls `see` and `step` and draws with the camera.
 */
export class Inside {
  rig: Rig;
  what: "city" | "exterior" | "all" | number | "window" = "city";
  id: string | null = null;
  constructor(private drawn: RoomsDrawn, city: View) {
    this.rig = new Rig(city);
  }
  shapeOf(id: string) {
    const s = this.drawn.homes.find((h) => h.id === id);
    return s ? shapeOf(s) : null;
  }
  /** Go to a view of a home, or back to the city's view. */
  see(id: string | null, what: "exterior" | "all" | number | "city", city?: View) {
    this.drawn.window(false);
    if (!id || what === "city") {
      this.drawn.open(null);
      this.what = "city";
      this.id = null;
      if (city) this.rig.go(city);
      return;
    }
    const sh = this.shapeOf(id);
    if (!sh) return;
    // from outside: a view that sees the home (clearview.ts, R37: some looked into bare rock); a home whose door is
    // inside its rock, or that no view sees clear, is opened, its rock bored away
    const w = what === "exterior" && opened(sh) ? "all" : what;
    this.id = id;
    this.what = w;
    const spec = this.drawn.homes.find((h) => h.id === id);
    this.rig.go(w === "exterior" && spec ? homeView(spec, sh, viewOf(sh, w)) : viewOf(sh, w));
    if (w === "exterior") this.drawn.open(null);
    else this.drawn.open(id, w);
  }
  /** Out of a window of the home: walls whole, nothing cut, the city outside as it is now. */
  look(id: string, window = 0) {
    const sh = this.shapeOf(id);
    const v = sh && windowView(sh, window);
    if (!v) return false;
    this.id = id;
    this.what = "window";
    this.drawn.open(id, "all");
    this.drawn.window(true, pickWindow(sh, window));
    this.rig.go(v);
    return true;
  }
  /** `held`: what holds the eye back from rock between the step and the picture */
  step(dt: number, cam: THREE.PerspectiveCamera, held?: () => void) {
    this.rig.step(dt);
    held?.();
    this.rig.place(cam);
    if (this.what === "window") cam.near = 0.05;
  }
}

/** The home under a ray, by its box: for hover names and clicks. */
export function pick(homes: readonly HomeSpec[], ray: THREE.Ray, most = 900): HomeSpec | null {
  let best: HomeSpec | null = null;
  let near = most;
  const v = new THREE.Vector3();
  for (const h of homes) {
    const sh = shapeOf(h);
    const z = sizeOf(sh);
    v.set(...z.mid);
    const r = Math.max(z.r, (z.hi - z.lo) / 2) * 0.9;
    const d = ray.distanceToPoint(v);
    if (d > r) continue;
    const along = v.clone().sub(ray.origin).dot(ray.direction);
    if (along > 0 && along < near) [near, best] = [along, h];
  }
  return best;
}
export { depth, SKIN, type Kit };
