/**
 * What the eye sees of a building, asked in Node of the city as drawn. A view is judged by what it shows, as the
 * browser check does (scripts/check-all-seen.mjs): lines go out through a net of points over the free part of the picture,
 * and at each point the first thing on the line is asked whose it is, by the page's own rule. On the lines stand all that
 * is drawn there: the solid meshes (trunks, boughs, ways, caps, ground, homes), the thin ones (rails, ropes, nets,
 * tendrils), the ways that keep hours as if they were open, and every leaf near the eye as it is cut (laby-views-leaves.ts);
 * not what moves (people, creatures, water). What the skin parts before the building is gone (skin.ts parted).
 *
 * Until round 60 a view counted as clear when few of nine lines met something before the building, and a line that met
 * nothing at all was clear: a view past the building, or through a hole the skin cut in it, was as good as one of it.
 * Small leaves, near leaves of a tuft further off, and the thin meshes weren't asked at all.
 * Used by dev/laby-views.ts (the bake), tests/laby-views.test.ts and tests/laby-clicks.test.ts.
 */
import * as THREE from "three";
import { HOMES } from "../src/laby/homes";
import { keepOut } from "../src/laby/page/eye";
import { partFor, todayView, type View } from "../src/laby/page/views";
import { PLACE_WHO } from "../src/laby/places";
import { Rooms } from "../src/laby/rooms/index";
import { shapeOf } from "../src/laby/shape";
import { SPOTS } from "../src/laby/spots";
import { FIRST_VIEW, type World } from "../src/laby/world";
import { Grid, type V3 } from "./laby-views-grid";
import { growAll, LeafSoup } from "./laby-views-leaves";

/** Triangles, whose each is, and what a line meets among them. */
class Soup {
  private tri: Float32Array;
  private who: Int32Array;
  private grid: Grid;
  private stamp: Int32Array;
  private ray = 0;
  readonly triangles: number;
  constructor(meshes: readonly THREE.Mesh[]) {
    let total = 0;
    const near = (m: THREE.Mesh) => (m.userData.near as THREE.BufferGeometry | undefined) ?? m.geometry;
    for (const m of meshes) total += (near(m).index?.count ?? 0) / 3;
    this.triangles = total;
    this.tri = new Float32Array(total * 9);
    this.who = new Int32Array(total);
    const boxes = new Float32Array(total * 6);
    let t = 0;
    for (const m of meshes) {
      const g = near(m);
      const pos = g.getAttribute("position").array as Float32Array;
      const tag = g.getAttribute("tag").array as Float32Array;
      const idx = g.index!.array as Uint32Array;
      for (let i = 0; i < g.index!.count; i += 3, t++) {
        for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) this.tri[t * 9 + j * 3 + k] = pos[idx[i + j] * 3 + k];
        this.who[t] = Math.floor(tag[idx[i]] + 1e-4);
        for (let k = 0; k < 3; k++) {
          const [a, b, c] = [this.tri[t * 9 + k], this.tri[t * 9 + 3 + k], this.tri[t * 9 + 6 + k]];
          boxes[t * 6 + k] = Math.min(a, b, c);
          boxes[t * 6 + 3 + k] = Math.max(a, b, c);
        }
      }
    }
    this.grid = new Grid(boxes, total);
    this.stamp = new Int32Array(total);
  }
  /** the nearest hit along a line within `far`, of something that isn't `self`, and of `self` itself */
  hit(o: readonly number[], d: readonly number[], far: number, self: number, parted?: (p: V3, who: number) => boolean, from = 0.05): { other: number; own: number; by: number } {
    let [other, own, by] = [Infinity, Infinity, -1];
    const stamp = ++this.ray;
    this.grid.walk(o, d, far, (i) => {
      if (this.stamp[i] !== stamp) {
        this.stamp[i] = stamp;
        const t = this.triangle(i, o, d);
        if (t > from && t < far && t < Math.max(other, own) && !parted?.([o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t], this.who[i])) {
          if (this.who[i] === self && self >= 0) own = Math.min(own, t);
          else if (t < other) [other, by] = [t, this.who[i]];
        }
      }
      return other;
    });
    return { other, own, by };
  }
  private triangle(i: number, o: readonly number[], d: readonly number[]) {
    const T = this.tri;
    const b = i * 9;
    const [ax, ay, az] = [T[b], T[b + 1], T[b + 2]];
    const [e1x, e1y, e1z] = [T[b + 3] - ax, T[b + 4] - ay, T[b + 5] - az];
    const [e2x, e2y, e2z] = [T[b + 6] - ax, T[b + 7] - ay, T[b + 8] - az];
    const [px, py, pz] = [d[1] * e2z - d[2] * e2y, d[2] * e2x - d[0] * e2z, d[0] * e2y - d[1] * e2x];
    const det = e1x * px + e1y * py + e1z * pz;
    // the city's skin draws only the side a face turns to the eye (world.ts, FrontSide): from inside a trunk one sees
    // out through it, so only faces turned to the eye stand in the way (det > 0: counter-clockwise as the eye sees it)
    if (det < 1e-12) return -1;
    const [tx, ty, tz] = [o[0] - ax, o[1] - ay, o[2] - az];
    const u = (tx * px + ty * py + tz * pz) / det;
    if (u < 0 || u > 1) return -1;
    const [qx, qy, qz] = [ty * e1z - tz * e1y, tz * e1x - tx * e1z, tx * e1y - ty * e1x];
    const v = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
    if (v < 0 || u + v > 1) return -1;
    return (e2x * qx + e2y * qy + e2z * qz) / det;
  }
}

/** the ways that keep hours fold away by the hour in the shader; their geometry is the whole way, open or not */
const folds = (m: THREE.Mesh) => !!m.geometry.getAttribute("fold");
const NONE = { other: Infinity, own: Infinity, by: -1 };
/** The net of check-all-seen.mjs, and one more line between each two of it: shares of the picture's width and height. */
const [ACROSS, DOWN] = [24, 20];
const NET = Array.from({ length: ACROSS * DOWN }, (_, n) => {
  const [i, j] = [n % ACROSS, Math.floor(n / ACROSS)];
  return { x: 0.04 + i * 0.027, y: 0.16 + j * 0.039, check: i % 2 === 0 && j % 2 === 0 };
});
/** the picture the check looks at */
const ASPECT = 1280 / 800;
const TALL = Math.tan(THREE.MathUtils.degToRad(FIRST_VIEW.fov / 2));
/** nearer than this nothing is drawn (page/scene.ts camera.near) */
const FROM = 0.8;

export interface Shown {
  /** at how many points of the check's net the building is what one sees, of 120 */
  points: number;
  /** and of the finer net, four times as many */
  fine: number;
  /** at how many more of them it would be, but for a leaf */
  leaf: number;
  /** a home in a trunk is told from the trunk by its windows and doors: how many are seen, and how many it takes (0: it has an
   * outline of its own). They are only counted where the view would do otherwise */
  open: number;
  need: number;
  /** the eye stands shut in, or right against something */
  shut: boolean;
}
/** A view is clear when the building is what one sees at so many points of the finer net: as much of the picture as a
 * square of 130 pixels, or four points of the check's own net. The check itself is content with one. */
const CLEAR = 16;
const enough = (s: Shown) => s.fine >= CLEAR && !s.shut && s.leaf <= s.fine;
export const clear = (s: Shown) => enough(s) && s.open >= s.need;
const IN_WOOD = new Set(["hollow", "burl"]);
/** the parting as it was before round 60, for every building the same: a tube one unit wide, through the building, too */
export const THIN = { wide: 1, who: -1, from: 1.12 + 2.5, bare: false };
const SIDES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const;

export class Sight {
  private solid: Soup;
  private thin: Soup | null = null;
  private leaves: LeafSoup | null = null;
  private rooms = new Rooms(new THREE.Scene(), null);
  readonly triangles: number;
  /** the city's solid meshes, but not the ways that keep hours */
  constructor(private world: World) {
    this.solid = new Soup((world as unknown as { solid: THREE.Mesh[] }).solid.filter((m) => !folds(m)));
    this.triangles = this.solid.triangles;
  }
  /** where the leaves are at first: each tuft of the leaves' far cells, its place and half its width (tests/laby-clicks.test.ts) */
  get tufts(): Float32Array {
    const balls: number[] = [];
    (this.world as unknown as { scene: THREE.Scene }).scene.traverse((o) => {
      const m = o as THREE.Mesh;
      const g = m.geometry as THREE.InstancedBufferGeometry | undefined;
      if (!m.isMesh || !m.userData.farther || !g?.getAttribute("iAt")) return;
      for (const x of (g.getAttribute("iAt").array as Float32Array).subarray(0, g.instanceCount * 4)) balls.push(x);
    });
    return Float32Array.from(balls);
  }
  /** the nearest hit along a line within `far` in the solid meshes, of something that isn't `self`, and of `self` itself */
  hit(o: readonly number[], d: readonly number[], far: number, self: number, parted?: (p: V3) => boolean) {
    return this.solid.hit(o, d, far, self, parted);
  }
  /** everything else that is drawn: the thin meshes, the ways that keep hours, and the leaves; made when it is first asked for */
  private rest() {
    if (!this.thin || !this.leaves) {
      growAll(this.world);
      const w = this.world as unknown as { solid: THREE.Mesh[]; fine: THREE.Group };
      this.thin = new Soup([...w.solid.filter(folds), ...(w.fine.children as THREE.Mesh[])]);
      this.leaves = new LeafSoup(this.world);
    }
    return { thin: this.thin, leaves: this.leaves };
  }
  /** what a view shows of a building; `part`: how the skin parts the forest before it (views.ts partFor) */
  shows(id: string, view: View, part = partFor(shapeOf(id))): Shown {
    const { thin, leaves } = this.rest();
    const o = keepOut(view.e);
    const gone = partedBefore(o, view.a, part);
    const f = norm([view.a[0] - o[0], view.a[1] - o[1], view.a[2] - o[2]]);
    const right = norm([-f[2], 0, f[0]]);
    const up: V3 = [right[1] * f[2] - right[2] * f[1], right[2] * f[0] - right[0] * f[2], right[0] * f[1] - right[1] * f[0]];
    // shut in: faces turned to the eye all round it, beyond what the skin parts round the eye (1.6) and within 3
    const atEye = (w: V3) => Math.hypot(w[0] - o[0], w[1] - o[1], w[2] - o[2]) < 1.6;
    const shut = SIDES.filter((d) => this.solid.hit(o, d, 3, -1, atEye).other < 3).length >= 5;
    const out: Shown = { points: 0, fine: 0, leaf: 0, open: 0, need: IN_WOOD.has(shapeOf(id)?.form ?? "") ? 3 : 0, shut };
    for (const { x, y, check } of NET) {
      const [u, v] = [(x * 2 - 1) * TALL * ASPECT, (1 - y * 2) * TALL];
      const d = norm([f[0] + right[0] * u + up[0] * v, f[1] + right[1] * u + up[1] * v, f[2] + right[2] * u + up[2] * v]);
      const s = this.solid.hit(o, d, 400, -1, gone, FROM);
      if (!Number.isFinite(s.other)) continue;
      const own = (t: number, who: number) => (this.rooms.drew(who) ?? this.rooms.within([o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t])) === id;
      // (the thin ones are only asked where the building would be seen: they never show one that isn't)
      const t = own(s.other, s.by) ? thin.hit(o, d, Math.min(70, s.other), -1, gone, FROM) : NONE;
      const [first, by] = t.other < s.other ? [t.other, t.by] : [s.other, s.by];
      if (!own(first, by)) continue;
      const l = leaves.hit(o, d, first, gone);
      if (l < first && !own(l, 0)) {
        out.leaf++;
        continue;
      }
      out.fine++;
      if (check) out.points++;
    }
    if (out.need && enough(out)) out.open = this.openings(id, view, part);
    return out;
  }
  /**
   * How many of a building's own windows and doors one sees in a view: what tells a home in a trunk from the trunk. One
   * counts when it is turned to the eye, lies in the free part of the picture, and at least two of five points on it are bare.
   */
  openings(id: string, view: View, part = partFor(shapeOf(id))): number {
    const { thin, leaves } = this.rest();
    const o = keepOut(view.e);
    const gone = partedBefore(o, view.a, part);
    const f = norm([view.a[0] - o[0], view.a[1] - o[1], view.a[2] - o[2]]);
    const right = norm([-f[2], 0, f[0]]);
    const up: V3 = [right[1] * f[2] - right[2] * f[1], right[2] * f[0] - right[0] * f[2], right[0] * f[1] - right[1] * f[0]];
    let seen = 0;
    for (const w of shapeOf(id)?.openings ?? []) {
      if (w.kind !== "window" && w.kind !== "door") continue;
      const m: V3 = [w.p[0] + w.n[0] * 0.12, w.p[1] + (w.kind === "door" ? w.h * 0.5 : 0), w.p[2] + w.n[2] * 0.12];
      const to: V3 = [m[0] - o[0], m[1] - o[1], m[2] - o[2]];
      if (to[0] * w.n[0] + to[1] * w.n[1] + to[2] * w.n[2] > -0.15 * Math.hypot(...to)) continue;
      const deep = to[0] * f[0] + to[1] * f[1] + to[2] * f[2];
      const x = 0.5 + (to[0] * right[0] + to[1] * right[1] + to[2] * right[2]) / deep / (2 * TALL * ASPECT);
      const y = 0.5 - (to[0] * up[0] + to[1] * up[1] + to[2] * up[2]) / deep / (2 * TALL);
      if (deep < FROM || x < NET[0].x || x > NET[NET.length - 1].x || y < NET[0].y || y > NET[NET.length - 1].y) continue;
      const side = norm([w.n[2], 0, -w.n[0]]);
      let bare = 0;
      for (const [i, j] of [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.35], [0, -0.35]]) {
        const p: V3 = [m[0] + side[0] * w.w * i, m[1] + w.h * j, m[2] + side[2] * w.w * i];
        const far = Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]);
        const d: V3 = [(p[0] - o[0]) / far, (p[1] - o[1]) / far, (p[2] - o[2]) / far];
        const before = far - 0.3;
        if (this.solid.hit(o, d, before, -1, gone, FROM).other < before) continue;
        if (thin.hit(o, d, Math.min(70, before), -1, gone, FROM).other < before) continue;
        if (leaves.hit(o, d, before, gone) < before) continue;
        bare++;
      }
      if (bare > 1) seen++;
    }
    return seen;
  }
}
const norm = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
/** What the skin parts while a building is looked at (skin.ts parted, U.part 1): the forest in a tube along the line from
 * what is looked at to the eye, but not the building itself, and all that is right at the eye. */
const partedBefore = (eye: readonly number[], at: readonly number[], { wide, who, from, bare }: ReturnType<typeof partFor>) => {
  const e: V3 = [eye[0] - at[0], eye[1] - at[1], eye[2] - at[2]];
  const L = Math.hypot(e[0], e[1], e[2]);
  const u = norm(e);
  return (w: V3, whose = 0) => {
    if (Math.hypot(w[0] - eye[0], w[1] - eye[1], w[2] - eye[2]) < 1.6) return true;
    if (whose === who) return false;
    const q: V3 = [w[0] - at[0], w[1] - at[1], w[2] - at[2]];
    const a = q[0] * u[0] + q[1] * u[1] + q[2] * u[2];
    if (a < from || (bare && Math.hypot(q[0], q[2]) < from)) return false;
    const d = Math.hypot(q[0] - u[0] * a, q[1] - u[1] * a, q[2] - u[2] * a);
    const r = wide * (1.2 - (0.55 * a) / L);
    return d < r * 1.125 + 1;
  };
};

/** every home and place the page can pick, with its named point (as page/scene.ts has them) and its `who` */
export const pickable = () => [
  ...HOMES.map((h) => ({ id: h.id, p: h.door.p as readonly number[], who: h.n + 1 })),
  ...SPOTS.map((s) => ({ id: s.id, p: [s.p[0], s.p[1] + s.h * 0.5, s.p[2]] as readonly number[], who: PLACE_WHO + s.n })),
];
/**
 * The nearest view that shows a building where today's doesn't: other turns round it first, then other tilts, then
 * nearer, then from above; if none is clear, the one that shows most. Gives the view as the page is to get it (it puts the
 * eye through keepOut itself, every picture) and what it shows there.
 */
export const nearestClear = (sight: Sight, id: string, p: readonly number[]): { view: View; shown: Shown; tried: number } => {
  const s = shapeOf(id);
  const base = todayView(p, s);
  const a = base.a;
  const r = s?.r ?? 6;
  const far = r * 2.6 + 22;
  const up = r * 0.9 + 9;
  const yaw0 = Math.atan2(base.e[0] - a[0], base.e[2] - a[2]);
  const at = (yaw: number, d: number, h: number): View => ({ e: [a[0] + Math.sin(yaw) * d, a[1] + h, a[2] + Math.cos(yaw) * d], a });
  const turns = [0, ...Array.from({ length: 12 }, (_, k) => [(k + 1) * 15, -(k + 1) * 15]).flat()].map((deg) => (deg * Math.PI) / 180);
  const tries: View[] = [];
  for (const t of turns.slice(1)) tries.push(at(yaw0 + t, far, up));
  for (const h of [up * 0.45, up * 1.8, up * 3]) for (const t of turns) tries.push(at(yaw0 + t, far, h));
  for (const k of [0.7, 0.5, 0.35, 0.25]) for (const h of [1, 0.4, 2]) for (const t of turns) tries.push(at(yaw0 + t, far * k, up * k * h));
  tries.push({ e: [a[0] + Math.sin(yaw0) * far * 0.15, a[1] + far, a[2] + Math.cos(yaw0) * far * 0.15], a });
  let best = { view: base, shown: sight.shows(id, base), tried: 0 };
  if (clear(best.shown)) return best;
  for (const [i, view] of tries.entries()) {
    const shown = sight.shows(id, view);
    if (clear(shown)) return { view, shown, tried: i + 1 };
    const [was, is] = [best.shown, shown].map((x) => Math.min(x.open, x.need) * 1000 + x.fine);
    if (is > was && !shown.shut) best = { view, shown, tried: i + 1 };
  }
  return best;
};
