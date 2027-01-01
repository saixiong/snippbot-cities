/**
 * The insides of every building and place in Northhold, opened where they stand in the city. `World` calls
 * `rooms(world)` once and adds `group` to its scene; nothing heavy is made until a building is first shown. Then its
 * copy in the city's big meshes folds away, and in its place stands the same building cut from the same triangles,
 * whose walls make way for the eye floor by floor, with its rooms and its people inside. The page calls `frame` once a
 * picture with the renderer and the camera; the city through the windows is a cube picture taken from the building.
 */
import * as THREE from "three";
import { BODY, type Look } from "../figure";
import { Crowd, keyOf as lookKey } from "../crowd";
import { BUILDING, BUILDINGS, type Building, type Drawn } from "../register";
import { nameOf } from "./names";
import { blockers, clearAim, type Aim } from "./view";
import { stuffs, type Stuffs } from "../stuff";
import type { World } from "../world";
import { Kit, type Stuff, type V3 } from "../kit";
import { peopleAt, type FloorUse, type Here } from "./folk";
import { stillThere, Walkers } from "./walk";
/** One on their feet: walking, or waiting by a stair. */
const standing = (l: Look): Look => ({ ...l, pose: "stand" });
/** How much somebody at their place moves their hands: they talk, eat or point something out, and are still again. */
const lively = (t: number, id: number) => 0.08 + 0.34 * Math.max(0, Math.sin(t * 0.7 + id * 2.1)) ** 2;
/** Whether less motion is asked for: by the page's visitor (prefers-reduced-motion), or by a check (`motion.calm`). */
export const motion: { calm: boolean | null } = { calm: null };
const calm = () => motion.calm ?? (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
import { guestsOf, type Inside, supportHeight, THICK } from "./inside";
import type { Level } from "./levels";
import type { Role } from "./roles";
import * as checks from "./checks";
import { flickerOf, lightOf, sightOf, type Sight } from "./seen";
import { prepare, type Prepared } from "./open";
import { Pit, type Watcher } from "./arena";
import { EDGES, INNER, MOST, openable, opening, shadowOf, shellOf, type Opening } from "./shell";

export type Floor = number | "all";
export interface FloorInfo {
  name: string;
  use: string;
  /** room units; the world height of its floor */
  y: number;
  used: boolean;
  why: string;
  people: number;
}
export interface Rooms {
  /** what is drawn of the open building: its shell, its floors, its people */
  group: THREE.Object3D;
  /** opens a building or place by its register id: every floor, or one (0 is the lowest) */
  show(id: string, floor: Floor): void;
  /** back to the outside: the building closes again */
  exterior(): void;
  /** For checks: the open building's people as they are drawn now (room units on their floor). */
  walking(): { id: string; look: Look; floor: number; x: number; z: number; state: string; leaving: boolean; start?: number; [k: string]: unknown }[];
  /** Fold these houses down out of the way (the page does it from the eye each picture; for checks). */
  fold(ids: readonly string[]): void;
  /** world time, hour of the day and the step, from `World.move` */
  move(t: number, hour: number, dt: number): void;
  /** once a picture, before it is drawn: where the eye is, and the city's picture for the windows */
  frame(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void;
  /** which building is open, and which floor of it */
  readonly open: { id: string; floor: Floor } | null;
  /** 0 shut, 1 all walls out of the way of the eye */
  readonly opened: number;
  /** all floors made */
  readonly ready: boolean;
  floors(): FloorInfo[];
  people(): readonly Here[];
  /** the floor a point in the world is on, of the open building */
  floorAt(p: THREE.Vector3): number;
  /** the open building's frame in the world: its foot, how it looks, its size, and each floor's world height */
  where(): { b: Building; levels: Level[]; k: number } | null;
  /** what the open building was made from, for checks */
  prepared(): Prepared | null;
  /** whether the windows show the city yet */
  readonly viewing: boolean;
  /** the houses folded down out of the eye's way */
  readonly folded: string[];
  /** corners of the city's triangles as they were drawn, whatever is folded away of them now */
  asDrawn(attr: THREE.BufferAttribute): ArrayLike<number>;
  /** who is in the Pit now: on its rows, in the royal box, on the sand */
  readonly arena: readonly Watcher[];
  /** the Pit's crowd itself, for the dev page and the checks */
  readonly pit: Pit | null;
  /**
   * Where the camera goes for a building (its id, or the open one): from the street ("out"), at all its floors, or into
   * one; from a side where nothing that stays (wall, tower, gate, rock, trolley) is in the way. Set the rig's goal to it.
   */
  aim(floor: number | "all" | "out", fov: number, aspect: number, id?: string): Aim | null;
  /**
   * For the tour in a real browser: what is seen of the open floor (or of the top one, all floors open) in the last
   * picture's camera, measured in a picture (`seen.ts`); null when nothing is open or nothing was drawn yet.
   */
  sight(keep?: boolean): Sight | null;
  /** For the tour: the open building's faults by `checks.ts` (opens, rests, nobody in furniture, people on every floor in use). */
  check(): string[];
  /** For the tour: where on the page a building can be pointed at (its middle, its top, its corners), in page pixels, in the last picture. */
  screenOf(id: string): { x: number; y: number }[];
  /** For the tour: the share of the picture that changes when the eye moves a hair (`seen.ts`): a flickering surface. */
  flicker(): number | null;
  /** For finding a flicker: where the two pictures a hair apart differ, as a PNG data address (white = changed). */
  flickerPicture(): string | null;
  /**
   * How far under a floor's top the cut goes. A surface lying exactly at the cut (a roof's base at the top of the walls)
   * would be cut pixel by pixel into dashes. The tour sets it to 0 to show that its flicker check catches that.
   */
  lidMargin: number;
  /** For the tour: every building and place, and the name the table gives it. */
  buildings(): { id: string; tier: number; kind: string; name: string }[];
  /** For the tour: walls open, floors show and houses fold at once, not over half a second. */
  instant: boolean;
  /**
   * For the tour: how light the open floor's furniture is against its floor in the last picture's camera (`seen.ts`), and
   * `dark` switches the furniture's own glow off (the planted fault: the build before it).
   */
  light(): { floor: number; things: number } | null;
  dark: boolean;
  /** For finding faults: where the eye of the last picture is. */
  eye(): [number, number, number] | null;
  /** What is seen at a point of the picture (0..1 across and down): the first things a line from the eye meets, each its
   * stuff and, of the city's drawing, the building or thing it belongs to (for finding what stands before a floor). */
  under(x: number, y: number): string[];
}

/** One building, opened. */
/** How far under a floor's top the cut goes (`Rooms.lidMargin`); `instant`: every opening and folding ends at once (the tour). */
const lid = { margin: 0.03, instant: false, dark: false };
class Opened {
  readonly group = new THREE.Group();
  readonly b: Building;
  readonly role: Role;
  readonly inside: Inside;
  readonly levels: Level[];
  readonly o: Opening;
  private mats: Stuffs;
  /** the ranges of the city's triangles it has folded to nothing (through `Folds`, which keeps them untouched) */
  private kept: { attr: THREE.BufferAttribute; from: number; to: number }[] = [];
  private crowd: Crowd | null = null;
  /** the depth material its shell's shadows are cast with, given back on closing */
  private shadow: THREE.Material | null = null;
  private crowdKey = "";
  here: Here[] = [];
  uses: FloorUse[] = [];
  /** who is where between the hours, and the body each has in the crowd */
  private walkers: Walkers | null = null;
  private members = new Map<string, number>();
  /** bodies of the crowd nobody has any more, to be given to the next who comes */
  private spare: number[] = [];
  /** the city's time at the last picture (it may be below nought: the page starts it where it likes); NaN before it */
  private lastT = NaN;
  floor: Floor = "all";
  open = 0;
  seen = 0;
  closing = false;
  private band = -1;
  private cube: THREE.CubeCamera | null = null;
  snapAt = -99;
  top = 0;
  readonly p: Prepared;

  constructor(
    private world: World,
    readonly id: string,
    /** lamplight in the rooms, which matters at night: one for all, always there, so nothing is compiled again */
    private lamp: THREE.PointLight,
    /** the city's triangles as drawn, and who folds which */
    private folds: Folds,
  ) {
    const p = (this.p = prepare(world.drawn, id, indoors(world)));
    const shape = p.shape;
    this.b = p.b;
    this.role = p.role;
    this.levels = p.levels;
    this.inside = p.inside;
    this.o = opening();
    this.mats = openable(stuffs(world.weather), this.o);
    const shadow = (this.shadow = shadowOf(this.o));
    for (const [stuff, g] of shellOf(shape.body, this.levels)) {
      const m = new THREE.Mesh(g, this.mats[stuff as Stuff]);
      m.castShadow = stuff !== "glow" && stuff !== "glass" && stuff !== "water";
      m.receiveShadow = stuff !== "glow";
      m.customDepthMaterial = shadow;
      this.group.add(m);
    }
    this.group.add(this.inside.group);
    const b = this.b;
    this.group.position.set(b.x, b.y, b.z);
    this.group.rotation.y = b.face;
    this.group.updateMatrixWorld(true);
    // Its own triangles in the city fold away while it is open.
    for (const piece of world.drawn.pieces)
      if (piece.id === id)
        for (const r of piece.runs) {
          const attr = world.drawn.geo.get(r.stuff)?.getAttribute("position") as THREE.BufferAttribute | undefined;
          if (!attr) continue;
          this.kept.push({ attr, from: r.from, to: r.to });
          folds.collapse(attr, r.from, r.to);
        }
    this.top = p.top;
    // The street's paving makes way under a house, so where the ground rises under it it doesn't come through its floor.
    // Only a house or a tall one (a landmark): a place's w and d are its whole round of ground, and a hole that big
    // leaves a void round it. Without it the street's paving shows through a landmark's ground floor.
    if (b.kind === "house" || b.kind === "landmark") {
      world.weather.hole.value.set(b.x, b.z, b.w / 2 - 0.05, b.d / 2 - 0.05);
      world.weather.holeAt.value.set(Math.cos(b.face), Math.sin(b.face), b.y + this.levels[0].y);
    } else world.weather.hole.value.set(0, 0, 0, 0);
    // A house cut into the cliff has the cliff's own stone standing in it: that folds away too while it is open.
    // So does whatever fixed stone stands within any house's walls (a gate around a gate house), and for a castle tower
    // the castle's own mass round its foot: its lowest floors stand inside the castle (final tour: seen 29 to 54 %).
    if (b.kind !== "place" || id.startsWith("castle-")) this.clearCliff(id.startsWith("castle-") ? "castle" : "", id.startsWith("castle-") ? 1.4 : 0);
    this.lay();
  }
  /** Folds away whatever of the city that belongs to no building stands within this one's walls, above its foot. */
  private clearCliff(also = "", wide = 0) {
    const b = this.b;
    const owned = new Map<string, [number, number][]>();
    for (const piece of this.world.drawn.pieces) if (piece.id && piece.id !== also) for (const r of piece.runs) (owned.get(r.stuff) ?? owned.set(r.stuff, []).get(r.stuff)!).push([r.from, r.to]);
    const [c, s] = [Math.cos(b.face), Math.sin(b.face)];
    /** Whether a triangle, by the box round it in the house's own frame, reaches into the house above its foot. */
    const into = (a: Float32Array, o: number) => {
      let [u0, u1, v0, v1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
      for (let n = 0; n < 9; n += 3) {
        const [dx, dz] = [a[o + n] - b.x, a[o + n + 2] - b.z];
        const u = c * dx - s * dz;
        const v = s * dx + c * dz;
        [u0, u1, v0, v1] = [Math.min(u0, u), Math.max(u1, u), Math.min(v0, v), Math.max(v1, v)];
        [y0, y1] = [Math.min(y0, a[o + n + 1]), Math.max(y1, a[o + n + 1])];
      }
      return u1 > -b.w / 2 - 0.3 - wide && u0 < b.w / 2 + 0.3 + wide && v1 > -b.d / 2 - 0.2 - wide && v0 < b.d / 2 + 0.6 + wide && y1 > b.y + 0.2 && y0 < b.y + (also ? Math.min(this.top, (this.levels[2]?.y ?? this.top)) : this.top + 0.5);
    };
    // How far what was folded reached, in the house's own frame: the hole it leaves in the cliff.
    const cut = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
    for (const [stuff, g] of this.world.drawn.geo) {
      const attr = g.getAttribute("position") as THREE.BufferAttribute;
      // Read as drawn, not as another opening has folded it (A2: a triangle folded to a point by the castle's King's
      // Tower, still closing, was kept so by the next tower and written back flat when that one closed).
      const a = this.folds.drawn(attr);
      const ranges = (owned.get(stuff) ?? []).sort((p, q) => p[0] - q[0]);
      let r = 0;
      for (let v = 0; v + 2 < a.length / 3; v += 3) {
        while (r < ranges.length && ranges[r][1] <= v) r++;
        if (r < ranges.length && ranges[r][0] <= v) continue;
        const o = v * 3;
        if (!into(a, o)) continue;
        for (let n = 0; n < 9; n += 3) {
          const [dx, dz] = [a[o + n] - b.x, a[o + n + 2] - b.z];
          const [u, w, y] = [c * dx - s * dz, s * dx + c * dz, a[o + n + 1] - b.y];
          [cut[0], cut[1], cut[2], cut[3], cut[4], cut[5]] = [Math.min(cut[0], u), Math.max(cut[1], u), Math.min(cut[2], w), Math.max(cut[3], w), Math.min(cut[4], y), Math.max(cut[5], y)];
        }
        this.kept.push({ attr, from: v, to: v + 3 });
        this.folds.collapse(attr, v, v + 3);
      }
    }
    // The hole reads as rock cut back, not as the sky behind the mountain (audit A23): a dark back and two sides, open
    // in front and above so that one still looks in.
    // Only a house cut into the cliff gets it: elsewhere what folds is a gate's or a lamp's piece, and a dark lining
    // there stood as a black slab before the open floor (final tour).
    if (cut[0] < cut[1] && b.house?.form === "rockface") {
      const k = new Kit();
      // No further out than the house's own front and sides: the cut columns may reach far before it, and a lining out
      // there stood round the camera (The Snowed-In on a phone: all black).
      const [u0, u1, v0, y0, y1] = [Math.max(cut[0] - 0.05, -b.w / 2 - 0.4), Math.min(cut[1] + 0.05, b.w / 2 + 0.4), cut[2] - 0.05, Math.max(0, cut[4]), cut[5] + 0.05];
      const both = (q: [V3, V3, V3, V3], col: string) => (k.quad("stone", q, col), k.quad("stone", [q[3], q[2], q[1], q[0]], col));
      both([[u0, y0, v0], [u1, y0, v0], [u1, y1, v0], [u0, y1, v0]], "#2b2f37");
      // (No sides: looked at a little from the side, as every house is, a side lining stood before the open floors.)
      this.group.add(k.meshes(this.world.stuffs));
    }
  }
  /** World height of a height in its own frame. */
  y(own: number) {
    return this.b.y + own;
  }
  private lay() {
    const { o, levels, inside, b } = this;
    const n = Math.min(MOST, levels.length);
    o.many.value = n;
    for (let i = 0; i < n; i++) o.floors.value[i] = this.y(levels[i].y);
    const last = levels[n - 1];
    o.floors.value[n] = this.y(last.y + last.h);
    o.top.value = this.y(this.top);
    o.foot.value = this.y(levels[0].y);
    o.roof.value = this.y(last.y + last.h);
    o.unit.value = inside.k;
    const rock = inside.rock;
    o.inner.value = rock ? INNER.rock : b.tier === 0 ? INNER.timber : b.tier === 1 ? INNER.paint : INNER.carved;
    o.trim.value.set(rock ? "#2a2e36" : b.tier === 0 ? "#5b4030" : b.tier === 1 ? "#3f5a86" : "#c27a4c");
    for (let i = 0; i < n; i++) o.papers.value[i].set(paperOf(b, i, rock));
  }
  /** Who is where now; asked again when the hour moves on by half of one, or a floor is made. */
  seat(hour: number, t = this.lastT) {
    const band = Math.floor(hour * 2);
    if (band === this.band || !this.inside.ready) return;
    const first = this.band === -1;
    this.band = band;
    const { here, uses } = peopleAt(
      this.id,
      this.role,
      this.b.folk,
      this.b.tier,
      this.inside.storeys.map((s) => ({ kind: s.kind, spots: s.spots })),
      guestsOf(this.b.folk, this.b.tier),
      hour,
    );
    this.here = here;
    this.uses = uses;
    // Nobody jumps: the same people walk from where they were to where the hour has them (`walk.ts`).
    const inside = this.inside;
    this.walkers ??= new Walkers(
      inside.storeys.map((s, i) => ({ grid: s.grid, up: inside.stairs[i] ?? [], down: inside.stairs[i - 1] ?? [] })),
      inside.doorsIn(),
      (f) => this.floor === "all" || f <= this.floor,
      inside.storeys.map((s) => s.spots),
    );
    this.walkers.seat(here, t, first, calm());
    // Every body the crowd may have to show: each one at their place and on their feet (walking, waiting at a stair).
    const looks = [...this.walkers.all.values()].flatMap((w) => [w.to.look, w.was.look, standing(w.to.look)]);
    const key = [...new Set(looks.map(lookKey))].sort().join() + `|${this.walkers.all.size}`;
    if (key !== this.crowdKey) {
      this.crowdKey = key;
      if (this.crowd) {
        this.crowd.mesh.removeFromParent();
        this.crowd.mesh.dispose();
      }
      this.crowd = looks.length ? new Crowd(looks, this.walkers.all.size, this.world.weather, false) : null;
      this.members.clear();
      this.spare = [];
      if (this.crowd) this.world.scene.add(this.crowd.mesh);
    }
  }
  /** Moves everybody; those over the open floor and those on a stair are hidden. */
  people(t: number, eye: THREE.Vector3 | null) {
    const dt = Number.isNaN(this.lastT) ? 0 : Math.min(0.5, Math.max(0, t - this.lastT));
    this.lastT = t;
    const c = this.crowd;
    const ws = this.walkers;
    if (!c || !ws) return;
    ws.step(t, dt);
    const k = this.inside.k;
    const v = new THREE.Vector3();
    const m = this.group.matrixWorld;
    const live = new Set<number>();
    for (const w of ws.all.values()) {
      let id = this.members.get(w.id);
      if (id === undefined) {
        id = this.spare.pop() ?? (c.size < c.many ? c.join() : undefined);
        if (id === undefined) continue;
        this.members.set(w.id, id);
      }
      live.add(id);
      const st = this.inside.storeys[w.floor];
      if (!st || w.state === "stair" || w.state === "out" || (this.floor !== "all" && w.floor > this.floor)) {
        c.hide(id);
        continue;
      }
      // At their place: the new one, or still the one before till they set off, doing what they did there.
      const before = stillThere(w);
      const at = w.state === "there" || before;
      const s = before ? w.was.spot : w.to.spot;
      const look = w.state === "there" ? w.to.look : before ? w.was.look : standing(w.to.look);
      const shape = c.look(look);
      const b = BODY[look.folk];
      const up = (st.y + supportHeight(st.open, at ? s.up : undefined)) * k;
      v.set(w.x * k, up, w.z * k).applyMatrix4(m);
      const yaw = w.face + this.b.face;
      if (w.state === "walk") c.put(id, shape, v.x, v.y, v.z, yaw, (w.gone * k * Math.PI) / (2 * b.leg * Math.sin(0.62 * 0.8)), 0.8, 0, 0, eye);
      else if (!at) c.put(id, shape, v.x, v.y, v.z, yaw, t * 1.6 + id, 0, w.errand?.use ? 0.6 : lively(t, id), 0, eye);
      else if (/^dance/.test((before ? w.was : w.to).does)) c.put(id, shape, v.x, v.y, v.z, yaw + Math.sin(t * 0.9 + (id >> 1)) * 0.7, t * 4.2 + id, 0.34, 0, 0, eye);
      else if (s.act === "lie") c.put(id, shape, v.x, v.y + b.deep, v.z, yaw, 0, 0, 0, 0, eye, 1, -Math.PI / 2);
      else if (s.act === "sit") c.put(id, shape, v.x, v.y - b.leg, v.z, yaw, t * 1.3 + id, 0, 0.04 + lively(t, id), 0.05, eye);
      else c.put(id, shape, v.x, v.y, v.z, s.act === "work" || s.use ? yaw : yaw + Math.sin(t * 0.4 + id * 1.7) * 0.2, t * 1.6 + id, 0, s.act === "work" ? 0.7 : lively(t, id), 0, eye);
    }
    // Bodies of those who have gone out of the door or up a stair for good.
    for (const [who, id] of this.members)
      if (!live.has(id)) {
        c.hide(id);
        this.members.delete(who);
        this.spare.push(id);
      }
  }
  /** For checks: everybody drawn now, where they are (room units on their floor) and what they are on. */
  walking() {
    return [...(this.walkers?.all.values() ?? [])].map((w) => ({ id: w.id, look: w.look, floor: w.floor, x: w.x, z: w.z, state: w.state, leaving: w.leaving, start: w.start - this.lastT, toFloor: w.to.floor, toAt: [w.to.spot.x, w.to.spot.z], leg: w.leg, path: w.path?.length ?? 0, then: w.then, errand: !!w.errand, to: w.to, t: this.lastT, gone: w.gone }));
  }
  /** The world picture through the windows: taken again when the hour has moved on a quarter. */
  snap(renderer: THREE.WebGLRenderer, hour: number) {
    if (Math.abs(hour - this.snapAt) < 0.25 || !this.inside.ready) return;
    this.snapAt = hour;
    if (!this.cube) {
      const target = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
      this.cube = new THREE.CubeCamera(0.4, 900, target);
    }
    const mid = this.levels[Math.floor(this.levels.length / 2)];
    this.cube.position.set(this.b.x, this.y(mid.y + mid.h * 0.55), this.b.z);
    const was = this.group.visible;
    this.group.visible = false;
    const crowd = this.crowd?.mesh.visible;
    if (this.crowd) this.crowd.mesh.visible = false;
    this.cube.update(renderer, this.world.scene);
    this.group.visible = was;
    if (this.crowd) this.crowd.mesh.visible = !!crowd;
    this.o.view.value = this.cube.renderTarget.texture;
    this.o.viewAt.value.copy(this.cube.position);
    this.o.viewOn.value = 1;
  }
  /**
   * What is drawn of a floor, or of all of them: marked by the tour's sight to see what stands before it. A floor open
   * to the sky (the Pit's sand, a court) is the place itself: all of it is marked, its stone too.
   */
  contents(floor: Floor): THREE.Object3D[] {
    const s = this.inside.storeys;
    const open = floor === "all" ? this.levels.every((l) => l.open) : !!this.levels[floor]?.open;
    if (open) return [this.group];
    return floor === "all" ? s.map((x) => x.group) : [s[floor].group];
  }
  /** Its people: hidden while the tour's sight is measured (a body is no wall, and its batch colours would spoil the mark). */
  bodies(): THREE.Object3D[] {
    return this.crowd ? [this.crowd.mesh] : [];
  }
  /** A floor's outline in the world at its height; all floors: each floor's. */
  outline(floor: Floor): THREE.Vector3[][] {
    const one = (n: number) => {
      const l = this.levels[n];
      const loop = [...l.loops].sort((p, q) => q.pts.length - p.pts.length)[0];
      return (loop?.pts ?? []).map(([x, z]) => new THREE.Vector3(x, l.y + 0.02, z).applyMatrix4(this.group.matrixWorld));
    };
    return (floor === "all" ? this.levels.map((_, i) => i) : [floor]).map(one).filter((p) => p.length > 2);
  }
  /** Where the cut goes with all floors open: a hair under the top of the highest floor with walls; a place open to the sky keeps all. */
  allLid() {
    const closed = this.levels.filter((l) => !l.open && l.loops.length);
    if (!closed.length) return this.y(this.top) + 0.6;
    const last = closed[closed.length - 1];
    return this.y(last.y + last.h) - lid.margin;
  }
  /** One floor by itself, or all of them; the lid and the outline of what is looked at. */
  look(floor: Floor) {
    // A floor it doesn't have (a page that offers more than there are) is its highest.
    if (floor !== "all") floor = Math.max(0, Math.min(this.levels.length - 1, Math.floor(floor) || 0));
    this.floor = floor;
    const { o, levels } = this;
    // All floors open: the roof and whatever stands over the highest floor is gone too, not left over the cut (review 12).
    o.lid.value = this.allLid();
    this.cutMachine(o.lid.value);
    for (const [i, s] of this.inside.storeys.entries()) s.group.visible = floor === "all" || i <= floor;
    // All floors open, the camera looks into the highest (`view.ts`): what stands before that one makes way as for it
    // alone, the floors under it are seen through their own walls as they fold.
    const top = levels.map((v, i) => (!v.open && v.loops.length ? i : -1)).reduce((a, c) => Math.max(a, c), -1);
    if (floor === "all" && top < 0) return;
    const n = floor === "all" ? top : floor;
    const l = levels[n];
    const next = levels[n + 1];
    if (floor !== "all") o.lid.value = (next ? this.y(next.y) - THICK * this.inside.k : this.y(l.y + l.h)) - lid.margin;
    this.cutMachine(o.lid.value);
    o.seen.value.x = this.y(l.y + l.h * 0.07);
    const pts = l.loops[0].pts.map(([x, z]) => new THREE.Vector3(x, 0, z).applyMatrix4(this.group.matrixWorld));
    const round = Math.min(EDGES, pts.length);
    o.round.value = round;
    for (let i = 0; i < round; i++) {
      const [a, c] = [pts[i], pts[(i + 1) % pts.length]];
      o.edges.value[i].set(a.x, a.z, c.x, c.z);
    }
    const mid = pts.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(pts.length);
    o.mid.value.set(mid.x, mid.z);
  }
  step(dt: number) {
    const ready = this.inside.ready;
    const to = this.closing ? 0 : ready ? 1 : 0;
    if (lid.instant) dt = 10;
    if (to > this.open) this.open = Math.min(to, this.open + dt / 0.95);
    else if (to < this.open) this.open = Math.max(to, this.open - dt / 0.7);
    const soft = this.open * this.open * (3 - 2 * this.open);
    this.o.open.value = soft;
    const want = this.closing || (this.floor === "all" && !this.levels.some((v) => !v.open && v.loops.length)) ? 0 : 0.97;
    this.seen += Math.max(-dt * 1.6, Math.min(dt * 1.6, want - this.seen));
    this.o.seen.value.y = this.seen;
    if (this.floor === "all" && this.seen <= 0) this.o.lid.value = this.allLid();
    // The lamps are lit when it is dark; the light hangs in the floor looked at, or in the middle of the house.
    const night = this.world.weather.night.value;
    const l = this.floor === "all" ? this.levels[Math.floor(this.levels.length / 2)] : this.levels[this.floor];
    this.lamp.position.set(0, l.y + l.h * 0.7, 0).applyMatrix4(this.group.matrixWorld);
    this.lamp.intensity = soft * (0.8 + night * 7);
    INDOOR_GLOW.value = lid.dark ? 0 : soft * (this.here.length ? 0.05 + night * 0.3 : 0.03);
  }
  /**
   * A place's own machine (The House of Levers' turning rings, a wheel) is drawn apart from its stone; what of it stands
   * over the open floor goes as a roof does (A37: the rings hung over the floor), and all of it comes back on closing.
   */
  private machineHidden: THREE.Object3D[] = [];
  cutMachine(lidY: number) {
    for (const o of this.machineHidden) o.visible = true;
    this.machineHidden = [];
    const m = this.world.machines?.get(this.id);
    if (!m) return;
    const box = new THREE.Box3();
    m.group.updateMatrixWorld(true);
    m.group.traverse((c) => {
      if (!(c as THREE.Mesh).isMesh || !c.visible) return;
      box.setFromObject(c);
      if (box.min.y > lidY - 0.05) {
        c.visible = false;
        this.machineHidden.push(c);
      }
    });
  }
  close() {
    for (const o of this.machineHidden) o.visible = true;
    this.machineHidden = [];
    // The paving closes again, unless another building has opened its own hole meanwhile.
    const h = this.world.weather.hole.value;
    if (h.x === this.b.x && h.y === this.b.z) h.set(0, 0, 0, 0);
    // What nobody else folds any more goes back as drawn (another opening still closing keeps its own folded).
    for (const { attr, from, to } of this.kept) this.folds.release(attr, from, to);
    this.kept = [];
    this.inside.destroy();
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.group.removeFromParent();
    for (const m of Object.values(this.mats)) m.dispose();
    this.shadow?.dispose();
    if (this.crowd) {
      this.crowd.mesh.removeFromParent();
      this.crowd.mesh.dispose();
    }
    this.cube?.renderTarget.dispose();
  }
}
/**
 * The city's triangles as they were drawn, kept once, and how many openings fold each corner to nothing. Whatever folds
 * the city's meshes goes through here: an opening folds its own triangles (and the cliff in it) to a point, the `Folder`
 * lowers houses in the way. What nobody folds any more goes back as drawn, so no fold can keep another's folded copy
 * (a house still closing was saved flat by the Folder and written back flat for good; A2: two openings sharing
 * cliff or castle triangles).
 */
export class Folds {
  private orig = new Map<THREE.BufferAttribute, Float32Array>();
  private held = new Map<THREE.BufferAttribute, Uint16Array>();
  constructor(geo: Drawn["geo"]) {
    for (const g of geo.values()) {
      const attr = g.getAttribute("position") as THREE.BufferAttribute;
      this.orig.set(attr, (attr.array as Float32Array).slice());
      this.held.set(attr, new Uint16Array(attr.count));
    }
  }
  /** The positions as drawn. */
  drawn(attr: THREE.BufferAttribute): Float32Array {
    return this.orig.get(attr) ?? (attr.array as Float32Array);
  }
  /** Whether a corner is folded to nothing by an opening. */
  held1(attr: THREE.BufferAttribute, v: number) {
    return (this.held.get(attr)?.[v] ?? 0) > 0;
  }
  /** One more fold of the corners `from` to `to`: all of them to the first, as drawn. */
  collapse(attr: THREE.BufferAttribute, from: number, to: number) {
    const [a, o, h] = [attr.array as Float32Array, this.drawn(attr), this.held.get(attr)];
    for (let v = from; v < to; v++) {
      if (h) h[v]++;
      for (let c = 0; c < 3; c++) a[v * 3 + c] = o[from * 3 + c];
    }
    // Only this range goes to the card: a whole upload would be lost to the ranges a fold names in the same picture.
    attr.addUpdateRange(from * 3, (to - from) * 3);
    attr.needsUpdate = true;
  }
  /** One fold less; what nobody folds any more is as drawn again (the Folder lowers it after, if it still wants to). */
  release(attr: THREE.BufferAttribute, from: number, to: number) {
    const [a, o, h] = [attr.array as Float32Array, this.drawn(attr), this.held.get(attr)];
    for (let v = from; v < to; v++) {
      if (h && h[v] > 0) h[v]--;
      if (!h || h[v] === 0) for (let c = 0; c < 3; c++) a[v * 3 + c] = o[v * 3 + c];
    }
    attr.addUpdateRange(from * 3, (to - from) * 3);
    attr.needsUpdate = true;
  }
  /** Corners not folded by an opening, lowered toward `base` (t 1: as drawn, 0: flat at `base`). */
  lower(attr: THREE.BufferAttribute, from: number, to: number, base: number, t: number) {
    const [a, o, h] = [attr.array as Float32Array, this.drawn(attr), this.held.get(attr)];
    for (let v = from; v < to; v++) if (!h || h[v] === 0) a[v * 3 + 1] = t >= 1 ? o[v * 3 + 1] : base + (o[v * 3 + 1] - base) * t;
    attr.addUpdateRange(from * 3, (to - from) * 3);
    attr.needsUpdate = true;
  }
}
/**
 * Houses that stand between the eye and the open building fold down to their feet while one looks, and stand up again
 * when it is closed or the eye has moved on: half a second each way, only their own triangles of the city's meshes.
 * Their heights come from the triangles as drawn (`Folds`), never from what is there now: a house still closing is
 * folded to a point at that moment.
 */
class Folder {
  private all = new Map<string, { runs: { attr: THREE.BufferAttribute; from: number; to: number }[]; base: number; f: number; want: number }>();
  constructor(
    private drawn: Drawn,
    private folds: Folds,
  ) {}
  want(ids: readonly string[]) {
    for (const [id, o] of this.all) o.want = ids.includes(id) ? 0.04 : 1;
    for (const id of ids) {
      if (this.all.has(id)) continue;
      const b = BUILDING.get(id);
      if (!b) continue;
      const runs: { attr: THREE.BufferAttribute; from: number; to: number }[] = [];
      for (const piece of this.drawn.pieces)
        if (piece.id === id)
          for (const r of piece.runs) {
            const attr = this.drawn.geo.get(r.stuff)?.getAttribute("position") as THREE.BufferAttribute | undefined;
            if (attr) runs.push({ attr, from: r.from, to: r.to });
          }
      this.all.set(id, { runs, base: b.y, f: 1, want: 0.04 });
    }
  }
  private put(o: { runs: { attr: THREE.BufferAttribute; from: number; to: number }[]; base: number; f: number }) {
    const t = o.f * o.f * (3 - 2 * o.f);
    for (const r of o.runs) this.folds.lower(r.attr, r.from, r.to, o.base, t);
  }
  step(dt: number) {
    if (lid.instant) dt = 10;
    for (const [id, o] of this.all) {
      if (o.f === o.want) continue;
      o.f = o.want < o.f ? Math.max(o.want, o.f - dt / 0.45) : Math.min(o.want, o.f + dt / 0.45);
      this.put(o);
      if (o.f >= 1) this.all.delete(id);
    }
  }
  /** Lowered again as far as each is now: after an opening gave back corners the Folder still holds down. */
  again() {
    for (const o of this.all.values()) this.put(o);
  }
  /** Everything up again at once, before a building's triangles are read. */
  up(id?: string) {
    for (const [k, o] of this.all) {
      if (id && k !== id) continue;
      for (const r of o.runs) this.folds.lower(r.attr, r.from, r.to, o.base, 1);
      this.all.delete(k);
    }
  }
  get folded() {
    return [...this.all].filter(([, o]) => o.want < 1).map(([id]) => id);
  }
}
/** What rooms are made of: the city's stuffs, but indoors, where no snow lies and no rime clings. Made once. */
let INDOORS: { w: World; s: Stuffs } | null = null;
const indoors = (world: World): Stuffs => {
  if (INDOORS?.w === world) return INDOORS.s;
  const s = stuffs({ ...world.weather, out: { value: 0 } });
  // A lived-in room lights its own furniture: by night and early morning every piece shows what it is, not only the
  // floor and walls under the lamp (lead, King's Tower at 06:00). One glow for all the rooms, set by the open one.
  for (const m of Object.values(s)) {
    if (!(m instanceof THREE.MeshStandardMaterial)) continue;
    const was = m.onBeforeCompile;
    const key = m.customProgramCacheKey.bind(m);
    m.onBeforeCompile = (sh, r) => {
      was.call(m, sh, r);
      sh.uniforms.uIndoorGlow = INDOOR_GLOW;
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>
uniform float uIndoorGlow;`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
totalEmissiveRadiance+=(diffuseColor.rgb*0.7+vec3(0.1,0.085,0.07))*uIndoorGlow;`);
    };
    m.customProgramCacheKey = () => `${key()} indoors`;
  }
  INDOORS = { w: world, s };
  return s;
};
/** How much the rooms' furniture glows of its own colour: more by night, none while nobody is in. */
const INDOOR_GLOW = { value: 0 };
/** The paper on a floor's walls: what that people paints with on that terrace; the rock's own colour where cut. */
function paperOf(b: Building, i: number, rock: boolean): string {
  if (rock) return "#3d4350";
  const all: Record<string, readonly string[]> = {
    human: ["#a88a64", "#c8b48c", "#e0d4bc", "#e8e0d0"],
    dwarf: ["#7a706a", "#8a7e72", "#a89c8c", "#b8aea0"],
    gnome: ["#a8784a", "#b88a58", "#c8a070", "#d8b888"],
    elf: ["#b0b8c4", "#c8d0dc", "#dce4ee", "#eef2f8"],
  };
  const tones: Record<number, readonly string[]> = {
    1: ["#c8a890", "#8fa8a0", "#c0b088", "#a8a0b8", "#b8c0a0"],
    2: ["#d8d0c0", "#c8ccd4", "#d8c8b0", "#ccd8d0"],
  };
  const base = all[b.folk][Math.min(3, b.tier)];
  const list = tones[b.tier];
  return list && i % 2 ? list[(i + b.id.length) % list.length] : base;
}

export function rooms(world: World): Rooms {
  const group = new THREE.Group();
  group.name = "rooms";
  const lamp = new THREE.PointLight("#ffc890", 0, 14, 1.3);
  group.add(lamp);
  let now: Opened | null = null;
  let going: Opened | null = null;
  let hour = 10;
  let t = 0;
  let eye: THREE.Vector3 | null = null;
  // Taken before anything is folded: the city's triangles as drawn.
  const folds = new Folds(world.drawn.geo);
  const folder = new Folder(world.drawn, folds);
  /** An opening put away; houses the Folder still holds down that it had folded away are lowered as they should be. */
  const shut = (o: Opened) => {
    o.close();
    folder.again();
  };
  const lastEye = new THREE.Vector3(1e9, 0, 0);
  /** the page's renderer and camera of the last picture, for the tour's sight */
  let drawnBy: { renderer: THREE.WebGLRenderer; camera: THREE.Camera } | null = null;
  let lastFloor: Floor | null = null;
  /** the Pit's crowd, made at the first move: it is seen from the city, open or not */
  let pit: Pit | null = null;
  /** The Pit reads its rows from the arena's own triangles: before anything is opened, while they are all there. */
  const ensurePit = () => {
    if (!pit) group.add((pit = new Pit(world.drawn, world.weather, world.stuffs)).group);
    return pit;
  };
  const show = (id: string, floor: Floor) => {
    ensurePit();
    if (now?.id === id) {
      now.closing = false;
      now.look(floor);
      return;
    }
    if (!BUILDING.get(id)) return;
    // Its triangles in the city must be back before it is read again, also if it was folded out of another's way.
    folder.up(id);
    if (going?.id === id) {
      shut(going);
      going = null;
    }
    if (now) {
      now.closing = true;
      if (going) shut(going);
      going = now;
    }
    now = new Opened(world, id, lamp, folds);
    group.add(now.group);
    now.look(floor);
  };
  const api: Rooms = {
    buildings: () => [],
    under(x, y) {
      if (!drawnBy) return [];
      const caster = new THREE.Raycaster();
      caster.setFromCamera(new THREE.Vector2(x * 2 - 1, 1 - y * 2), drawnBy.camera);
      const pieces = world.drawn.pieces;
      return caster
        .intersectObjects(world.scene.children.filter((c) => c.visible && !(c as THREE.Points).isPoints), true)
        .filter((h) => h.object.visible && (h.object as THREE.Mesh).isMesh)
        .slice(0, 4)
        .map((h) => {
          const stuff = h.object.userData?.stuff ?? h.object.name ?? "";
          const v = (h.faceIndex ?? -1) * 3;
          const of = pieces.find((p) => p.runs.some((r) => r.stuff === stuff && v >= r.from && v < r.to));
          let top: THREE.Object3D = h.object;
          while (top.parent && top.parent !== world.scene) top = top.parent;
          const what = top === world.trolley.group ? "trolley " : [...world.machines.values()].some((m) => m.group === top) ? "machine " : top === world.lift.group ? "lift " : "";
          return `${what}${stuff}${of ? `:${of.id}` : ""}@${h.distance.toFixed(1)}`;
        });
    },
    eye: () => (drawnBy ? [drawnBy.camera.position.x, drawnBy.camera.position.y, drawnBy.camera.position.z] : null),
    flickerPicture() {
      if (!now || now.closing || !drawnBy || !(drawnBy.camera instanceof THREE.PerspectiveCamera)) return null;
      let url: string | null = null;
      flickerOf(drawnBy.renderer, world.scene, drawnBy.camera, 640, (a, b, w, h) => {
        const c = document.createElement("canvas");
        [c.width, c.height] = [w, h];
        const img = new ImageData(w, h);
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) {
            const o = ((h - 1 - y) * w + x) * 4;
            const big = Math.max(Math.abs(a[o] - b[o]), Math.abs(a[o + 1] - b[o + 1]), Math.abs(a[o + 2] - b[o + 2])) > 40;
            const q = (y * w + x) * 4;
            img.data.set(big ? [255, 255, 255, 255] : [a[o] >> 2, a[o + 1] >> 2, a[o + 2] >> 2, 255], q);
          }
        c.getContext("2d")?.putImageData(img, 0, 0);
        url = c.toDataURL("image/png");
      });
      return url;
    },
    flicker() {
      if (!now || now.closing || !drawnBy || !(drawnBy.camera instanceof THREE.PerspectiveCamera)) return null;
      return flickerOf(drawnBy.renderer, world.scene, drawnBy.camera);
    },
    get instant() {
      return lid.instant;
    },
    set instant(v: boolean) {
      lid.instant = v;
    },
    light() {
      if (!now || now.closing || !drawnBy || !(drawnBy.camera instanceof THREE.PerspectiveCamera)) return null;
      const f = now.floor === "all" ? now.inside.storeys.length - 1 : now.floor;
      const g = now.inside.storeys[f]?.group;
      if (!g || !g.children.length) return null;
      const [slab, ...things] = g.children;
      const hide = [...now.bodies(), ...(pit ? [pit.group] : [])];
      const was = hide.map((o) => o.visible);
      hide.forEach((o) => (o.visible = false));
      try {
        return lightOf(drawnBy.renderer, world.scene, drawnBy.camera, [slab], things);
      } finally {
        hide.forEach((o, i) => (o.visible = was[i]));
      }
    },
    get dark() {
      return lid.dark;
    },
    set dark(v: boolean) {
      lid.dark = v;
    },
    get lidMargin() {
      return lid.margin;
    },
    set lidMargin(m: number) {
      lid.margin = m;
      if (now && !now.closing) now.look(now.floor);
    },
    group,
    show,
    fold: (ids) => folder.want(ids),
    walking: () => (now && !now.closing ? now.walking() : []),
    exterior() {
      if (now) now.closing = true;
    },
    move(time, h, dt) {
      t = time;
      hour = h;
      ensurePit().move(t, hour, eye);
      for (const o of [now, going]) {
        if (!o) continue;
        if (!o.inside.ready && !o.closing) o.inside.build();
        o.seat(hour, t);
        o.step(dt);
        o.people(t, eye);
      }
      if (going && going.open <= 0) {
        shut(going);
        going = null;
      }
      if (now?.closing && now.open <= 0) {
        shut(now);
        now = null;
      }
      if (!now) lamp.intensity = 0;
      if (!now || now.closing) folder.want([]);
      folder.step(dt);
    },
    frame(renderer, camera) {
      eye = camera.position;
      drawnBy = { renderer, camera };
      for (const o of [now, going]) {
        if (!o) continue;
        const d = new THREE.Vector2(camera.position.x - o.b.x, camera.position.z - o.b.z);
        if (d.lengthSq() > 1e-6) o.o.eye.value.copy(d.normalize());
      }
      if (now && !now.closing) {
        now.snap(renderer, hour);
        // Who stands in the way of the eye, asked again when the eye has moved or another floor is looked at.
        if (camera.position.distanceTo(lastEye) > 0.4 || lastFloor !== now.floor) {
          lastEye.copy(camera.position);
          lastFloor = now.floor;
          const o = now;
          const ls = o.floor === "all" ? o.levels : [o.levels[o.floor]];
          const [c, sn] = [Math.cos(o.b.face), Math.sin(o.b.face)];
          const pts = ls.flatMap((l) =>
            [0.1, 0.6].flatMap((f) => [-0.35, 0, 0.35].map((u) => new THREE.Vector3(o.b.x + c * u * o.b.w, o.y(l.y + l.h * f), o.b.z - sn * u * o.b.w))),
          );
          // And nine points over each floor looked into, by its own plan: a place's box is not its floor (the High Keep's
          // hall at 390x844 stood behind two of its towers that the lines above passed by).
          for (const l of ls) {
            const xs = l.loops.flatMap((q) => q.pts.map((p) => p[0]));
            const zs = l.loops.flatMap((q) => q.pts.map((p) => p[1]));
            if (!xs.length) continue;
            const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
            for (const u of [0.08, 0.5, 0.92])
              for (const v of [0.08, 0.5, 0.92]) {
                const [x, z] = [x0 + (x1 - x0) * u, z0 + (z1 - z0) * v];
                pts.push(new THREE.Vector3(o.b.x + x * c + z * sn, o.y(l.y + 0.3), o.b.z - x * sn + z * c));
              }
          }
          // And whatever covers the picture nearer than the building, even beside it: lines from the eye through a grid over
          // the whole picture, as far as the building's middle, so no neighbour's wall fills half the screen (review 11).
          const far = camera.position.distanceTo(new THREE.Vector3(o.b.x, o.y(ls[0].y), o.b.z));
          if (camera instanceof THREE.PerspectiveCamera)
            for (let i = 0; i <= 6; i++)
              for (let j = 0; j <= 4; j++) {
                const d = new THREE.Vector3(-0.95 + (i / 6) * 1.9, -0.95 + (j / 4) * 1.9, 0.5).unproject(camera).sub(camera.position).normalize();
                pts.push(camera.position.clone().addScaledVector(d, far * 0.92));
              }
          folder.want(blockers(camera.position, pts, o.id, true));
        }
      }
    },
    get open() {
      return now && !now.closing ? { id: now.id, floor: now.floor } : null;
    },
    get opened() {
      return now && !now.closing ? now.open : 0;
    },
    get ready() {
      return !!now?.inside.ready;
    },
    floors() {
      if (!now) return [];
      const o = now;
      return o.inside.storeys.map((s, i) => ({
        name: s.name,
        use: s.use,
        y: o.y(o.levels[i].y),
        used: o.uses[i]?.used ?? true,
        why: o.uses[i]?.why ?? "",
        people: o.here.filter((h) => h.floor === i).length,
      }));
    },
    people() {
      return now?.here ?? [];
    },
    floorAt(p) {
      if (!now) return 0;
      let n = 0;
      now.levels.forEach((l, i) => {
        if (p.y >= now!.y(l.y) - 0.05) n = i;
      });
      return n;
    },
    where() {
      return now ? { b: now.b, levels: now.levels, k: now.inside.k } : null;
    },
    prepared() {
      return now && !now.closing ? now.p : null;
    },
    get folded() {
      return folder.folded;
    },
    asDrawn: (attr) => folds.drawn(attr),
    get arena() {
      return pit?.here ?? [];
    },
    get pit() {
      return pit;
    },
    aim(floor, fov, aspect, id) {
      const b = BUILDING.get(id ?? now?.id ?? "");
      if (!b) return null;
      const levels = now && now.id === b.id ? now.levels : null;
      return clearAim(b, levels, floor, fov, aspect);
    },
    get viewing() {
      return !!now && now.o.viewOn.value > 0;
    },
    sight(keep = false) {
      if (!now || now.closing || !drawnBy || !(drawnBy.camera instanceof THREE.PerspectiveCamera)) return null;
      const mark = now.contents(now.floor);
      // A trolley car standing at a station's platform is in the room, no wall before it: it counts with the floor.
      // Each car by itself, those whose own box meets the place's foot only (audit A39: the group holds every car).
      const tr = world.trolley?.group;
      if (tr && now.b.kind === "place") {
        const foot = new THREE.Box3(new THREE.Vector3(now.b.x - now.b.w / 2 - 1, now.b.y - 1, now.b.z - now.b.d / 2 - 1), new THREE.Vector3(now.b.x + now.b.w / 2 + 1, now.b.y + now.top, now.b.z + now.b.d / 2 + 1));
        for (const car of tr.children) if (new THREE.Box3().setFromObject(car).intersectsBox(foot)) mark.push(car);
      }
      // (Nor the city's walkers and beasts: one passes and is gone, no wall or roof before the floor. Rooms tour at 390x844:
      // a beast with its load of logs in the street before the North Tower Post's floor 1, 45% seen at 17:00, 81% after.)
      const life = world.life ? [world.life.crowd.mesh, world.life.beasts.batch.mesh] : [];
      const hide = [...now.bodies(), ...(pit ? [pit.group] : []), ...life];
      const was = hide.map((o) => o.visible);
      hide.forEach((o) => (o.visible = false));
      try {
        return sightOf(drawnBy.renderer, world.scene, drawnBy.camera, mark, now.outline(now.floor), keep);
      } finally {
        hide.forEach((o, i) => (o.visible = was[i]));
      }
    },
    check() {
      if (!now || now.closing || !now.inside.ready) return ["not open"];
      const p = now.p;
      const say = (f: checks.Fault[]) => f.map((x) => `${x.floor === undefined ? "" : `floor ${x.floor + 1}: `}${x.what}`);
      return [...say(checks.opens(p)), ...say(checks.resting(p)), ...say(checks.standing(p, now.here)), ...say(checks.peopled(p, now.here, now.uses, hour))];
    },
    screenOf(id) {
      const b = BUILDING.get(id);
      if (!b || !drawnBy) return [];
      const r = drawnBy.renderer.domElement.getBoundingClientRect();
      const [c, s] = [Math.cos(b.face), Math.sin(b.face)];
      // A place with no ground of its own in the register (the High Keep) covers its parts round it, as the page has it.
      const parts = BUILDINGS.filter((p) => p.id.startsWith(`${b.id}-`));
      const reach = Math.max(4, ...parts.map((p) => Math.hypot(p.x - b.x, p.z - b.z) - p.w / 2));
      const [bw, bd] = b.w >= 1 && b.d >= 1 ? [b.w, b.d] : [reach * 2, reach * 2];
      const bh = b.kind === "house" ? b.high * 1.4 + 0.4 : b.high;
      const at = (u: number, v: number, h: number) => new THREE.Vector3(b.x + c * u * bw + s * v * bd, b.y + h * Math.max(1, bh), b.z - s * u * bw + c * v * bd);
      // The middle first, then a grid over the whole box: a visitor points at whatever part of it shows.
      const pts = [at(0, 0, 0.5), at(0, 0, 0.85), at(0, 0.35, 0.5)];
      for (const hh of [0.15, 0.5, 0.85, 0.99]) for (const u of [-0.4, -0.2, 0, 0.2, 0.4]) for (const v of [-0.4, 0, 0.4]) pts.push(at(u, v, hh));
      return pts
        .map((p) => p.project(drawnBy!.camera))
        .filter((v) => Math.abs(v.x) < 0.98 && Math.abs(v.y) < 0.98 && v.z < 1)
        .map((v) => ({ x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height }));
    },
  };
  api.buildings = () => BUILDINGS.map((b) => ({ id: b.id, tier: b.tier, kind: b.kind, name: nameOf(b.id)?.name ?? "" }));
  // For the tour in a real browser, beside the page's own `window.hold`.
  if (typeof window !== "undefined") (window as unknown as { holdRooms?: Rooms }).holdRooms = api;
  return api;
}
