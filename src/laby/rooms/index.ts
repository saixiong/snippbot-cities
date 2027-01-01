/**
 * The rooms lane: what `world.ts` calls. `rooms(scene, world)` wraps the city's materials once with the cut
 * (`cut.ts`) and gives back a handle that opens one building where it stands, floor by floor or all at once, with
 * its people at work by the hour. The page asks it for names (hover), for the building under a ray (click), and for
 * where the camera should go (`goal`), so that See Inside, the floors, Exterior and back are one flight.
 */
import * as THREE from "three";
import { clamp, mix, TAU, type V3 } from "../base";
import { HOME, HOMES } from "../homes";
import { Lamps, rgb } from "../mesh";
import { PLACE_WHO } from "../places";
import { GREAT_CAPS } from "../plan";
import { U } from "../skin";
import { SPOTS } from "../spots";
import type { LaneHandle, World } from "../world";
import type { Goal } from "./camera";
import { CUT, cutSkin } from "./cut";
import { drawInside, lampsOf, lightAt, type FloorMesh } from "./draw";
import { clothOf, Crowd, type Body } from "./figure";
import { placeAt, type Booked, type Placed } from "./people";
import { Indoors } from "./walk";
import { floorAt, insideOf, type Inside } from "./plan";

export type Level = number | "all" | "out";
interface Pick { id: string; name: string; x: number; z: number; r: number; y0: number; y1: number }
const soft = (x: number) => x * x * (3 - 2 * x);
/** Whose body the city draws, and how far that goes past its round, to the side and up: a hat's rim waves and rolls. */
const CITY_DRAWN = new Map<string, readonly [number, number]>();
for (const h of HOMES) if (h.form === "hollow" || h.form === "parasol") CITY_DRAWN.set(h.id, h.form === "hollow" ? [0, 0] : [0.6, 0.6]);
for (const s of SPOTS) if (["greatcap", "heart", "stair"].includes(s.shape)) CITY_DRAWN.set(s.id, [0, 0.8]);
const SITS = new Set(["sit", "eat", "weave", "carve", "mend", "rock", "fish", "bathe"]);

export class Rooms implements LaneHandle {
  readonly picks: Pick[] = [];
  private crowd = new Crowd(900);
  private root = new THREE.Group();
  id: string | null = null;
  inside: Inside | null = null;
  private floors: FloorMesh[] = [];
  private lamps = new Lamps();
  level: Level = "out";
  /** 0 shut to 1 open, eased */
  opened = 0;
  private placed: Placed[] = [];
  private indoors = new Indoors();
  /** pictures taken one by one, for the scripts: nobody walks off between two of them */
  still = false;
  /** a planted fault for the checks: people get no light of their own */
  dark = false;
  private placedFor = "";
  /** who is in a home by the city's books, for those that were told (a home is told again each time it is looked at) */
  private books = new Map<string, readonly Booked[]>();
  /** who was drawn in the last picture, where and in what light: for the scripts that judge a picture */
  readonly drawn: { name: string; who: Placed; act: string; x: number; y: number; z: number; light: [number, number, number]; cloth: [number, number, number] }[] = [];
  private time = 0;
  private part = 0;
  /** The city's own materials learn the cut; again at each opening, for what was grown since (the near green). */
  private teach() {
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (!m) return;
      for (const x of Array.isArray(m) ? m : [m]) cutSkin(x);
    });
  }
  constructor(private scene: THREE.Scene, private world: World | null) {
    this.teach();
    scene.add(this.root);
    this.root.add(this.crowd.group);
    for (const h of HOMES) {
      const y0 = Math.min(...h.floors.map((f) => f.y)) - 0.3;
      const cap = h.form === "shelf" || h.form === "parasol";
      const y1 = Math.max(...h.floors.map((f) => f.y + f.h), h.p[1] + (cap ? h.r * 0.5 : 1));
      if (cap) {
        // a mushroom is picked as what it is: a wide hat on a narrow stalk
        // a mushroom is picked as its three parts: a narrow stalk, the hall in its ring of panes, and the hat, a thin
        // slab, so that what hangs under its brim can still be pointed at
        const hall = h.floors[h.floors.length - 2];
        const st = Math.min(h.r, Math.max(1, hall.r(0) * 0.55));
        const brim = h.p[1] - h.r * 0.24;
        this.picks.push({ id: h.id, name: h.name, x: h.p[0], z: h.p[2], r: h.r, y0: brim, y1 });
        this.picks.push({ id: h.id, name: h.name, x: h.p[0], z: h.p[2], r: hall.r(0) + 0.35, y0: hall.y, y1: brim });
        this.picks.push({ id: h.id, name: h.name, x: h.p[0], z: h.p[2], r: st, y0, y1: hall.y });
      } else this.picks.push({ id: h.id, name: h.name, x: h.p[0], z: h.p[2], r: h.r, y0, y1 });
    }
    for (const s of SPOTS) {
      const y0 = Math.min(...s.floors.map((f) => f.y)) - 0.3;
      this.picks.push({ id: s.id, name: s.name, x: s.p[0], z: s.p[2], r: s.r, y0, y1: Math.max(...s.floors.map((f) => f.y + f.h)) + 1 });
    }
  }
  /** the home or place that drew something, by the number its triangles carry (mesh.ts who) */
  drew(who: number): string | null {
    return (who >= PLACE_WHO ? SPOTS[who - PLACE_WHO] : HOMES[who - 1])?.id ?? null;
  }
  nameOf(id: string) {
    return this.picks.find((p) => p.id === id)?.name ?? id;
  }
  /**
   * The building a point that is drawn belongs to, for those whose body the city draws among its own: a hollow's walls are the
   * trunk's bark, a mushroom one lives in stands with all the others, and so do the great caps. (What the rest drew themselves
   * is told by its triangles, page/whose.ts.) And all in the open building's round is that building.
   */
  within(p: Readonly<V3>): string | null {
    let best: Pick | null = null;
    for (const q of this.picks) {
      const slack = q.id === this.id && this.level !== "out" ? [0.8, 0.8] : CITY_DRAWN.get(q.id);
      if (!slack || Math.max(q.y0 - p[1], p[1] - q.y1) > slack[1] || Math.hypot(p[0] - q.x, p[2] - q.z) > q.r + slack[0]) continue;
      // a house on a great cap is the house and not the cap
      if (!best || q.r < best.r) best = q;
    }
    return best && best.id;
  }
  /** The nearest building a ray meets: its round from its lowest floor to its top. */
  pick(o: THREE.Vector3, d: THREE.Vector3): { id: string; name: string; at: number } | null {
    let best: { id: string; name: string; at: number } | null = null;
    const a = d.x * d.x + d.z * d.z;
    for (const p of this.picks) {
      const [ox, oz] = [o.x - p.x, o.z - p.z];
      const b = 2 * (ox * d.x + oz * d.z);
      const c = ox * ox + oz * oz - p.r * p.r;
      const disc = b * b - 4 * a * c;
      if (disc < 0 && Math.abs(d.y) < 1e-9) continue;
      // the side of its round, and its top and bottom: a ray from above comes in through the top
      const ts = [(-b - Math.sqrt(disc)) / (2 * a), (-b + Math.sqrt(disc)) / (2 * a)];
      if (Math.abs(d.y) > 1e-9) ts.push((p.y1 - o.y) / d.y, (p.y0 - o.y) / d.y);
      for (const t of ts) {
        if (!(t >= 0) || !Number.isFinite(t) || (best && t >= best.at)) continue;
        const [x, y, z] = [o.x + d.x * t - p.x, o.y + d.y * t, o.z + d.z * t - p.z];
        if (y < p.y0 - 1e-6 || y > p.y1 + 1e-6 || x * x + z * z > p.r * p.r * 1.0001) continue;
        best = { id: p.id, name: p.name, at: t };
      }
    }
    return best;
  }
  /**
   * Make a building ready and choose it; the page flies the camera with `goal`. `null` lets the last one close. With no
   * level asked, a new building stands closed and the one already open stays as it is: a click on it, or a flight to
   * it, never closes it (audit #32).
   */
  open(id: string | null, level?: Level) {
    const same = id !== null && id === this.id;
    if (id !== this.id) {
      this.close();
      if (!id) return;
      const inside = insideOf(id);
      if (!inside) return;
      this.teach();
      this.id = id;
      this.inside = inside;
      const h = HOME[id];
      const look = {
        kindred: inside.kindred,
        wealth: inside.wealth,
        age: clamp(inside.age / 4),
        col: rgb(h?.col ?? SPOTS.find((s) => s.id === id)?.col ?? "#a07a50"),
        under: rgb(h?.under ?? SPOTS.find((s) => s.id === id)?.under ?? "#e8d0a0"),
      };
      this.floors = drawInside(inside, look, this.world?.lamps ?? null);
      this.lamps = lampsOf(inside, this.world?.lamps ?? null);
      for (const f of this.floors) {
        if (f.pivot && h) f.pivot = h.root.slice() as V3;
        this.root.add(f.group);
      }
      this.placedFor = "";
    }
    this.level = level ?? (same ? this.level : "out");
  }
  close() {
    for (const f of this.floors) {
      this.root.remove(f.group);
      f.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    }
    this.floors = [];
    this.id = null;
    this.inside = null;
    this.opened = 0;
    this.level = "out";
    CUT.cutB.value.w = 0;
    CUT.cutD.value.w = 0;
    this.crowd.begin();
    this.crowd.end();
  }
  /** Where the camera should be now, looking from `yaw`. */
  goal(yaw: number): Goal | null {
    const s = this.inside;
    if (!s) return null;
    const { x, z, R, foot } = s.round;
    if (typeof this.level === "number") {
      const r = s.rooms[clamp(this.level, 0, s.rooms.length - 1)];
      const Rm = Math.max(...r.R);
      return { aim: [r.mx, r.y + 0.5, r.mz], far: Rm * 2.3 + 2.6, yaw, pitch: 0.56 };
    }
    // framed on the rooms, not on all the wood they grew in (a hollow's trunk is much wider than its rooms)
    const roomsR = Math.max(...s.rooms.map((r) => Math.max(...r.R)));
    const roomsTop = Math.max(...s.rooms.map((r) => r.y + r.h));
    const hi = Math.max(Math.min(R, roomsR + 1), (roomsTop - foot) * 0.6);
    const aim: [number, number, number] = [x, (foot + roomsTop) / 2, z];
    const far = hi * 3.4 + 4;
    const pitch = this.level === "all" ? 0.3 : 0.36;
    // from the side asked for, or the nearest side from which no other home stands in front of it
    // and if every side is hidden at that tilt, from higher up
    for (const p of [pitch, pitch + 0.3, pitch + 0.6])
      for (const off of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2.1, -2.1, 2.6, -2.6, Math.PI]) {
        const y = yaw + off;
        const eye = new THREE.Vector3(x + Math.sin(y) * Math.cos(p) * far, aim[1] + Math.sin(p) * far, z + Math.cos(y) * Math.cos(p) * far);
        const hit = this.pick(eye, new THREE.Vector3(...aim).sub(eye).normalize());
        if (!hit || hit.id === s.id) return { aim, far, yaw: y, pitch: p };
      }
    return { aim, far, yaw, pitch };
  }
  /**
   * Where a line first meets the open building: which floor, and where on it. It comes in through the cut (move, below),
   * so the storey it comes in at is the one it shows: its floor, or its wall at the back.
   */
  struck(o: THREE.Vector3, d: THREE.Vector3): { floor: number; p: THREE.Vector3 } | null {
    const s = this.inside;
    if (!s || this.level === "out") return null;
    const p = (t: number) => o.clone().addScaledVector(d, t);
    const one = typeof this.level === "number" ? s.rooms[clamp(this.level, 0, s.rooms.length - 1)] : null;
    const [x, z] = one ? [one.mx, one.mz] : [s.round.x, s.round.z];
    const R = Math.max(...(one ? [one] : s.rooms).map((r) => Math.max(...r.R)));
    const [ox, oz] = [o.x - x, o.z - z];
    const a = d.x * d.x + d.z * d.z || 1e-12;
    const b = ox * d.x + oz * d.z;
    const disc = b * b - a * (ox * ox + oz * oz - R * R);
    if (disc < 0) return null;
    let [t0, t1] = [Math.max(0, (-b - Math.sqrt(disc)) / a), (-b + Math.sqrt(disc)) / a];
    if (one) {
      const t = (one.y - o.y) / (d.y || 1e-12);
      return t >= t0 && t <= t1 ? { floor: one.i, p: p(t) } : null;
    }
    // what is before the cut is gone: it comes in where it goes through that upright plane
    const el = Math.hypot(this.eye[0] - x, this.eye[2] - z) || 1;
    const [ux, uz] = [(this.eye[0] - x) / el, (this.eye[2] - z) / el];
    const into = d.x * ux + d.z * uz;
    if (into < -1e-9) t0 = Math.max(t0, (-0.12 * s.round.R - ox * ux - oz * uz) / into);
    if (t0 >= t1) return null;
    const rooms = [...s.rooms].sort((q, r) => q.y - r.y);
    const top = Math.max(...rooms.map((r) => r.y + r.h));
    const y = (t: number) => o.y + d.y * t;
    if ((y(t0) < rooms[0].y && d.y <= 0) || (y(t0) > top && y(t1) > top)) return null;
    const room = [...rooms].reverse().find((r) => r.y <= y(t0)) ?? rooms[0];
    const down = d.y < 0 ? (room.y - o.y) / d.y : t1;
    return { floor: room.i, p: p(Math.min(t1, Math.max(t0, down))) };
  }
  /** The city's books of a home: from now on they say who is drawn in it, on which floor and at what. */
  booked(id: string, people: readonly Booked[]) {
    this.books.set(id, people);
    if (id === this.id) this.placedFor = "";
  }
  /** Whether those of the open home are who the books say, and not yet who the drawing alone would put there. */
  get byBooks() {
    return !!this.id && this.books.has(this.id) && this.placedFor !== "";
  }
  /** Who is where now, for the checks and the page. */
  people() {
    return this.placed;
  }
  /** where the eye was at the last picture */
  eye: [number, number, number] = [0, 0, 0];
  move(dt: number, hour: number, eye: THREE.Vector3) {
    this.time += dt;
    this.eye = [eye.x, eye.y, eye.z];
    const s = this.inside;
    if (!s) return;
    const want = this.level === "out" ? 0 : 1;
    this.opened = clamp(this.opened + (want ? dt / 0.95 : -dt / 0.7));
    const o = soft(this.opened);
    const { x, z, R, foot, top } = s.round;
    const [ex, ez] = [eye.x - x, eye.z - z];
    const el = Math.hypot(ex, ez) || 1;
    CUT.cutA.value.set(x, z, R, s.who || -1);
    CUT.cutB.value.set(ex / el, ez / el, mix(R + 0.6, -0.12 * R, o), this.opened > 0.001 ? 1 : 0);
    const single = typeof this.level === "number" ? s.rooms[clamp(this.level, 0, s.rooms.length - 1)] : null;
    // on the eye's side the cut goes up as high as the eye, so nothing above the room hides it
    CUT.cutC.value.set(single ? single.y + Math.max(0, ...single.drop) + 0.32 : foot + 0.05, Math.max(top + 1, eye.y), 1e6, single ? 0 : 1);
    const low = s.rooms.reduce((a, b) => (b.y < a.y ? b : a));
    CUT.cutG.value = single ? -1e6 : low.y + low.h - 0.35;
    CUT.cutH.value = !single && this.opened > 0.5 && GREAT_CAPS.some((c) => c.id === this.id) ? 1 : 0;
    // and the way from the eye to it is clear
    const look = single ? [single.mx, single.y + 0.6, single.mz] : [x, (foot + top) / 2, z];
    CUT.cutD.value.set(eye.x, eye.y, eye.z, this.opened > 0.001 ? 1 : 0);
    // inside the floor that is shown, nothing of the outside (cutE holds its middle)
    // up to the eye: a vine or leaf hanging from above would fall through the open room into the picture
    // (and down to the floor below where this one is open in its middle or at its way up: what grew there would
    // show through the hole)
    if (single) {
      const below = s.rooms[single.i - 1];
      const open = single.core > 0.2 || s.stairs.some((st) => st.to === single.i && st.kind !== "wall");
      // (from just under the floor: what lies flat on it from outside is gone too)
      CUT.cutF.value.set(Math.min(...single.R) - 0.12, open && below ? below.y + 0.05 : single.y - 0.03, Math.max(single.y + single.h, eye.y), 0);
    }
    else {
      const inner = Math.min(...s.rooms.filter((r) => r.kind !== "terrace" && r.kind !== "open").map((r) => Math.min(...r.R) - 0.12), 99);
      const core = Math.max(0, ...s.rooms.map((r) => r.core));
      CUT.cutF.value.set(inner < 99 ? inner : 0, foot + 0.05, Math.max(eye.y, ...s.rooms.filter((r) => r.kind !== "terrace").map((r) => r.y + r.h)), core);
    }
    if (this.opened <= 0.001 || single?.kind === "terrace" || single?.kind === "open") CUT.cutF.value.x = 0;
    CUT.cutE.value.set(look[0], look[1], look[2], Math.max(R * 0.95, single ? Math.max(...single.R) + 0.5 : (top - foot) * 0.55));
    // the forest parts before it while it is open
    if (this.opened > 0) {
      if (this.part === 0) this.part = U.part.value || -1;
      U.focus.value.set(x, single ? single.y + 1 : (foot + top) / 2, z, R + 1);
      U.part.value = 1;
    } else if (this.part) {
      U.part.value = this.part < 0 ? 0 : this.part;
      this.part = 0;
    }
    // which floors are there
    for (const f of this.floors) {
      const show = this.opened > 0.01 && (single ? f.room.i === single.i : true);
      f.group.visible = show;
      // what stands for the floor below in an open core is for a floor shown alone
      // (and a cap's hat over its hall is for all floors together)
      for (const m of f.group.children) if (m.userData.alone || m.userData.together) m.visible = !!single === !!m.userData.alone;
      if (f.pivot) {
        // a nest sways, and those within sway against it
        const a = 0.018 * Math.sin(this.time * 0.7 + s.shape.p[0]) * (U.wind.value ?? 1);
        const b = 0.012 * Math.sin(this.time * 0.53 + 1.3);
        f.group.matrixAutoUpdate = false;
        const P = new THREE.Vector3(...f.pivot);
        f.group.matrix.makeTranslation(P.x, P.y, P.z).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(a, 0, b))).multiply(new THREE.Matrix4().makeTranslation(-P.x, -P.y, -P.z));
        f.group.matrixWorldNeedsUpdate = true;
      }
    }
    // people by the hour
    const books = this.books.get(s.id);
    // (the books are of a whole hour)
    const key = `${s.id}/${books ? Math.floor(hour) : Math.round(hour * 12)}`;
    if (key !== this.placedFor) {
      this.placed = placeAt(s, books ? Math.floor(hour) : hour, books);
      this.placedFor = key;
      this.indoors.sync(s, this.placed, this.time);
    }
    // and they go from thing to thing (not while one jumps from picture to picture: `still`)
    if (!this.still) this.indoors.step(dt, this.time);
    this.crowd.begin();
    this.drawn.length = 0;
    if (this.opened > 0.01) {
      const lit = U.glowing.value;
      for (const w of this.indoors.list()) {
        const p = { ...w.base, x: w.x, z: w.z, y: w.y, turn: w.turn, act: w.act, on: w.on };
        const room = s.rooms[p.room];
        if (single && room.i !== single.i) continue;
        // in the cut of all floors, those on the near side are cut away with the floor they stand on; the lowest stays
        if (!single && room.y + 0.5 > CUT.cutG.value && (p.x - x) * (ex / el) + (p.z - z) * (ez / el) > mix(R + 0.6, -0.12 * R, o)) continue;
        const col = clothOf(p.folk);
        const ground = floorAt(room, p.x, p.z);
        const light = this.dark ? [0, 0, 0] as [number, number, number] : lightAt(this.lamps, p.x, ground + 0.7, p.z, U.kindle.value, lit, U.night.value);
        let [px, py, pz] = [p.x, ground, p.z];
        const fm = this.floors[p.room];
        if (fm?.pivot && fm.group.matrixAutoUpdate === false) {
          const v = new THREE.Vector3(px, py, pz).applyMatrix4(fm.group.matrix);
          [px, py, pz] = [v.x, v.y, v.z];
        }
        const body: Body = {
          ...{ x: px, y: py, z: pz, turn: p.turn, seat: p.y - ground, act: p.act, lies: p.act === "lie", kindred: p.folk.kindred },
          ...{ sits: p.act !== "walk" && ((!!p.on && p.act !== "lie") || SITS.has(p.act)), size: p.folk.size, seed: p.folk.seed, child: p.folk.age === "child", old: p.folk.age === "old" },
          ...{ cloth: col, light, mat: p.mat && p.act === "lie", walked: w.walked },
        };
        this.crowd.add(body, this.time);
        this.drawn.push({ name: p.folk.name, who: w.base, act: p.act, x: px, y: py, z: pz, light, cloth: col });
      }
    }
    this.crowd.end();
    if (this.level === "out" && this.opened === 0 && this.floors.length) {
      for (const f of this.floors) f.group.visible = false;
      CUT.cutB.value.w = 0;
    }
  }
  stats() {
    let tri = 0;
    for (const f of this.floors) if (f.group.visible) f.group.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (g?.index) tri += g.index.count / 3; });
    return { roomTriangles: tri, roomPeople: this.placed.length };
  }
}

let current: Rooms | null = null;
/** The open rooms, for the page and the checks. */
export const ROOMS = { get: () => current };
export const rooms = (scene: THREE.Scene, world: World): LaneHandle => {
  current = new Rooms(scene, world);
  // the tour of the city's page (dev/laby-rooms-citytour.mjs) reads what is open from here
  if (typeof window !== "undefined") (window as unknown as { labyRooms?: Rooms }).labyRooms = current;
  return current;
};
void TAU;
