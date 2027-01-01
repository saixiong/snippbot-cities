/** Everything one sees, put together once, and moved by the hour. */
import * as THREE from "three";
import { airships } from "./airships";
import { Air } from "./air";
import { greatCaps, lesserCaps } from "./caps";
import { homes } from "./dwell";
import { decks } from "./decks";
import { hollows } from "./hollow-grown";
import { laugh } from "./laugh";
import { places } from "./places";
import { vines } from "./vines";
import { closeRuns, flow } from "./flow";
import { ground } from "./ground";
import { Leaves, type Tuft } from "./leaves";
import { geometryOf, Grow, Lamps } from "./mesh";
import { hourWays, roads } from "./roads";
import { swings } from "./swings-grown";
import { Undergrowth } from "./green/undergrowth";
import { supper } from "./green/supper";
import { market } from "./life/market";
import { detail, FOLD, FOLD_HEAD, shade, skin, U } from "./skin";
import { anwe, elders } from "./tree";
import { Weather } from "./weather";
import { type FineData, type Grown, takeParts } from "./grown";

/**
 * What the other lanes draw into the city: each gives one function, called here once the outside is built, and gets
 * back what moves with the hour. Until a lane's function is merged, its slot stays empty.
 *   rooms: src/laby/rooms/index.ts  export const rooms: Lane
 *   life:  src/laby/life/index.ts   export const life: Lane
 */
export interface LaneHandle {
  /** each picture: seconds since the last, the hour, and where the eye is */
  move?(dt: number, hour: number, eye: THREE.Vector3): void;
  /** triangles and draw calls it adds, for the speed budget */
  stats?(): Record<string, number>;
}
export type Lane = (scene: THREE.Scene, world: World) => LaneHandle;
/**
 * `skins`: what a lane adds to the city's materials (the rooms' cut). It is taught them before they are compiled, while
 * the city is grown, so that their programs are compiled once: taught later, every program of the city is made again.
 */
export const LANES: { name: string; make: Lane; skins?: (m: THREE.Material) => void }[] = [];
/** Teaches every material under `root` what the lanes add to them (LANES' `skins`). */
const teach = (root: THREE.Object3D) =>
  root.traverse((o) => {
    const x = o as THREE.Mesh;
    for (const m of [x.material].flat()) if (m) for (const l of LANES) l.skins?.(m);
  });

/** The one first view of the city: page, "Exterior", reset and the pictures all start here. */
export const FIRST_VIEW = { eye: [0, 260, 560] as [number, number, number], to: [0, 200, 0] as [number, number, number], fov: 50 };

export class World {
  readonly scene = new THREE.Scene();
  readonly air: Air;
  readonly lamps = new Lamps();
  readonly stats: Record<string, number> = {};
  private fine = new THREE.Group();
  private solid: THREE.Mesh[] = [];
  private leaves: THREE.Mesh[] = [];
  private green: Leaves | null = null;
  /** ferns, orchids, mosses, small mushrooms and tendrils along the roads, grown where the eye comes (green/) */
  private undergrowth = new Undergrowth();
  private fineSkin: { mat: THREE.Material; dark: THREE.Material } | null = null;
  private mirror: THREE.Mesh[] = [];
  readonly lanes: LaneHandle[] = [];
  /** the hour the lanes are told, set by whoever turns the clock */
  hour = 11;
  /** settled when what the lanes add (people, creatures, rooms) is in the scene; at once unless `lanesLater` */
  lanesReady: Promise<void> = Promise.resolve();
  /** with `lanesLater`: the page calls this once its first picture is drawn, and the lanes build what they add */
  bringLanes: () => Promise<void> = () => this.lanesReady;
  /**
   * `grown`: the city's parts grown elsewhere (in workers on the page, grown.ts growInWorkers): they are taken in the
   * order grown here, and give the same chunks, tufts and lamps. `fineLater`: their fine parts, asked for after the first
   * picture (bringLanes) and taken in the same order. `here`: settled while the page is shown (grow-start.ts); what is grown
   * after the first picture waits for it.
   */
  constructor(o: { tiny?: boolean; lanesLater?: boolean; warm?: (scene: THREE.Scene) => void; grown?: readonly Grown[]; litFirst?: boolean; fineLater?: () => Promise<readonly FineData[]>; here?: () => Promise<void> } = {}) {
    const t0 = performance.now();
    // The skins first, so that the card can compile them while the city is still being grown (o.warm, lens.ts warmUp)
    const mat = skin({ side: THREE.FrontSide });
    const dark = shade();
    const below = skin({ side: THREE.FrontSide, mirror: true });
    const folding = skin({ side: THREE.FrontSide, head: FOLD_HEAD, vertex: FOLD });
    const foldShade = shade({ head: FOLD_HEAD, vertex: FOLD });
    // the leaves' materials too (green/leaves.ts): their four programs are the city's largest
    const leaves = new Leaves();
    if (o.warm) {
      const ws = new THREE.Scene();
      const sun = new THREE.DirectionalLight();
      sun.castShadow = true;
      ws.add(sun, sun.target, new THREE.HemisphereLight());
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
      geo.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(12), 4, true));
      geo.setAttribute("tint", new THREE.BufferAttribute(new Uint8Array(12), 4, true));
      geo.setAttribute("glow", new THREE.BufferAttribute(new Uint8Array(12), 4, true));
      geo.setAttribute("tag", new THREE.Float32BufferAttribute([0, 0, 0], 1));
      geo.setAttribute("fold", new THREE.Float32BufferAttribute(new Array(12).fill(0), 4));
      for (const [m, d] of [[mat, dark], [folding, foldShade], [below, null]] as const) {
        const x = new THREE.Mesh(geo, m);
        if (d) x.customDepthMaterial = d;
        x.castShadow = x.receiveShadow = true;
        ws.add(x);
      }
      ws.add(...leaves.warmers(geo));
      teach(ws);
      o.warm(ws);
    }
    let last = t0;
    let tri = 0;
    const lap = (k: string) => {
      const n = performance.now();
      this.stats[k] = Math.round(n - last);
      last = n;
      // and how many triangles that step added, in thousands, solid and fine together
      const now = (g?.triangles ?? 0) + (fine?.triangles ?? 0);
      this.stats[`${k}K`] = Math.round((now - tri) / 1000);
      tri = now;
    };
    let g: Grow | undefined, fine: Grow | undefined;
    [g, fine] = [new Grow(), new Grow(62)];
    const hours = new Grow(125);
    if (o.grown) {
      // grown elsewhere, in parts side by side: taken in the order they are grown below
      const taken = takeParts(o.grown, g, fine, hours, leaves, this.lamps);
      U.detail.value = detail(taken.detail);
      for (const p of o.grown) {
        this.stats[`part ${p.part}`] = Math.round(p.ms);
        this.stats[`${p.part} began`] = Math.round(p.began ?? 0);
        for (const [k, v] of Object.entries(p.steps ?? {})) this.stats[`${p.part}.${k}`] = v;
      }
      lap("parts");
    } else {
      U.detail.value = detail();
      lap("detail");
      // On the page, what is too small to be seen from afar (rails, tendrils, knots, nets: `see` shows it only within 70 of
      // the eye) is kept and grown after the first picture, in short slices (bringLanes): it was about a fifth of the build.
      if (o.lanesLater) fine.later = [];
      ground(g, leaves);
      anwe(g, leaves);
      elders(g, leaves);
      lap("trees");
      greatCaps(g);
      lesserCaps(g);
      roads(g, fine, leaves);
      hourWays(hours, this.lamps);
      hollows(g, fine, leaves, this.lamps);
      swings(g, fine, leaves, this.lamps);
      lap("roads");
      vines(g, fine, leaves);
      lap("vines");
      homes(g, fine, leaves, this.lamps);
      decks(g, fine, leaves, this.lamps);
      // Supper bough's long table, kitchen and music (green/supper.ts)
      supper(g, fine, leaves, this.lamps);
      // the Moonmarket's stalls and lamp-seeds (life/market.ts), grown with the city so that its lamps are in the light the
      // cap is drawn with; the life lane then leaves it alone (it grew it itself after the start, and lit the cap again)
      market(g, fine, leaves, this.lamps);
      places(g, fine, leaves, this.lamps);
      // the Long Laugh, nine turns round the Tree (laugh.ts)
      laugh(g);
      // the four other cities' airships, moored at the rim (airships.ts)
      airships(g, this.lamps);
      lap("homes");
    }
    // (not a part: its water's materials are made here, after the skins, so that they are drawn in the same order)
    this.scene.add(flow(g, this.lamps));
    lap("flow");
    this.stats.tufts = leaves.tufts.length;
    this.stats.triangles = g.triangles;
    this.stats.fine = fine.triangles;
    const green = leaves.build(this.lamps);
    this.leaves = green.children as THREE.Mesh[];
    this.scene.add(green);
    // the near leaves (green/blade.ts): drawn only round the eye
    this.green = leaves;
    this.scene.add(leaves.near);
    lap("leaves");
    this.fineSkin = { mat, dark };
    this.mirror = leaves.mirror;
    this.scene.add(...this.mirror);
    // On the page the lamps' light on the city's points is worked out after the first picture (mesh.ts geometryOf):
    // the page opens at eleven, when none of it shows; bringLanes does it first, in short slices.
    // A page that knows its first hour is dark asks for the light before the first picture (`litFirst`); otherwise it
    // comes up softly once worked out (U.lampsIn, raised in move): by day nothing of it shows either way.
    const dark0: (() => void)[] | undefined = o.lanesLater && !o.litFirst ? [] : undefined;
    U.lampsIn.value = dark0 ? 0 : 1;
    for (const [from, to] of [[g, this.scene], [fine, this.fine]] as const)
      // the fine parts' meshes are made after the first picture on the page (bringLanes), grown here or in parts
      for (const c of from === fine && (fine.later || (o.grown && o.lanesLater)) ? [] : from.chunks.values()) {
        const m = new THREE.Mesh(geometryOf(c, this.lamps, dark0), mat);
        m.customDepthMaterial = dark;
        m.receiveShadow = true;
        m.castShadow = from === g;
        m.userData.near = m.geometry;
        if (from === g) this.solid.push(m);
        const s = m.geometry.boundingSphere!;
        if (from === g && s.center.y - s.radius < 50) {
          // Still black water gives everything back: the same shapes once more, upside down.
          const w = new THREE.Mesh(m.geometry.userData.far as THREE.BufferGeometry, below);
          w.scale.y = -1;
          w.userData.of = s;
          w.userData.far = m.geometry.userData.far;
          w.userData.dim = m.geometry.userData.dim;
          this.mirror.push(w);
          this.scene.add(w);
        }
        to.add(m);
      }
    this.scene.add(this.fine);
    // the ways that keep hours fold in the skin, by U.hour
    for (const c of hours.chunks.values()) {
      const m = new THREE.Mesh(geometryOf(c, this.lamps, dark0), folding);
      m.customDepthMaterial = foldShade;
      m.receiveShadow = m.castShadow = true;
      m.userData.near = m.geometry;
      this.solid.push(m);
      this.scene.add(m);
    }
    this.stats.hourK = Math.round(hours.triangles / 1000);
    lap("mesh");
    this.air = new Air(this.lamps, o.tiny);
    this.scene.add(this.air.group);
    lap("air");
    // what the lanes add to the skins, before anything is compiled
    teach(this.scene);
    // Nothing of the outside moves as a whole: its matrices are worked out once, not every picture.
    this.scene.updateMatrixWorld(true);
    for (const child of this.scene.children) {
      // the sun moves with the hour, and what the lanes add moves by itself
      if (child === this.air.group) continue;
      child.traverse((o) => {
        o.matrixAutoUpdate = false;
        o.matrixWorldAutoUpdate = false;
      });
    }
    this.stats.outside = Math.round(performance.now() - t0);
    const lanes = () => {
      for (const l of LANES) {
        this.lanes.push(l.make(this.scene, this));
        lap(l.name);
      }
      this.stats.total = Math.round(performance.now() - t0);
    };
    // The city first, the life in it a moment later: with `lanesLater` the first picture is drawn before the lanes
    // build what they add, and they come in when the page asks (bringLanes, after its first picture). They waited for
    // the next turn of the page before, which came while the page was still compiling: the life lane's seconds were
    // then in front of the first picture.
    if (o.lanesLater) {
      let go: () => void = () => {};
      const pause = async () => {
        await new Promise((r) => setTimeout(r, 0));
        await o.here?.();
      };
      this.lanesReady = new Promise((done) => {
        go = async () => {
          // the lamps' light on the city first (dark0), then the fine parts, a few milliseconds at a time so that the page
          // goes on drawing, then their meshes and their light, one chunk at a time; the longest single step of each is
          // kept in stats (nothing over about 100 ms after the first picture)
          const longest = (k: string, t: number) => (this.stats[k] = Math.max(this.stats[k] ?? 0, Math.round(performance.now() - t)));
          let t0 = performance.now();
          for (const f of dark0 ?? []) {
            const t = performance.now();
            f();
            longest("longLight", t);
            if (performance.now() - t0 > 8) (await pause(), (t0 = performance.now()));
          }
          this.lampsUp = true;
          if (o.fineLater)
            try {
              // chunk by chunk: the same as taking each part whole, in the same order
              for (const d of await o.fineLater()) {
                fine.take({ open: d.open, chunks: [] });
                for (const c of d.chunks) {
                  const t = performance.now();
                  fine.take({ open: 0, chunks: [c] });
                  longest("longTake", t);
                  if (performance.now() - t0 > 8) (await pause(), (t0 = performance.now()));
                }
              }
            } catch (e) {
              // never a page that stops here: the lanes come in all the same
              console.warn("the fine parts couldn't be had", e);
            }
          while (!fine.grow(8)) await pause();
          fine.later = null;
          const fineDark: (() => void)[] = [];
          let t = performance.now();
          for (const c of fine.chunks.values()) {
            const t1 = performance.now();
            const m = new THREE.Mesh(geometryOf(c, this.lamps, fineDark), mat);
            m.customDepthMaterial = dark;
            m.receiveShadow = true;
            m.userData.near = m.geometry;
            m.visible = false;
            this.fine.add(m);
            longest("longFineMesh", t1);
            if (performance.now() - t > 8) (await pause(), (t = performance.now()));
          }
          for (const f of fineDark) {
            const t1 = performance.now();
            f();
            longest("longFineLight", t1);
            if (performance.now() - t > 8) (await pause(), (t = performance.now()));
          }
          this.stats.fine = fine.triangles;
          // the lanes one after the other, the page drawing between them
          for (const l of LANES) {
            const t1 = performance.now();
            this.lanes.push(l.make(this.scene, this));
            longest(`long_${l.name}`, t1);
            await pause();
          }
          this.stats.total = Math.round(performance.now() - t0);
          done();
        };
      });
      let asked = false;
      this.bringLanes = () => {
        if (!asked) (asked = true), go();
        return this.lanesReady;
      };
    } else lanes();
  }
  /** All that is solid as it is drawn now: near or from afar, the fine parts where they show. */
  drawn(): readonly THREE.Mesh[] {
    return [...this.solid, ...(this.fine.children as THREE.Mesh[])];
  }
  /** What is too small to be seen from afar isn't drawn from there. */
  see(eye: THREE.Vector3) {
    this.undergrowth.step([eye.x, eye.y, eye.z], (f, tufts) => this.grew(f, tufts));
    this.stats.undergrowth = this.undergrowth.grown;
    this.wet(eye);
    for (const m of this.fine.children as THREE.Mesh[]) {
      const s = m.geometry.boundingSphere!;
      m.visible = eye.distanceTo(s.center) - s.radius < 70;
    }
    for (const m of this.solid) {
      const s = m.geometry.boundingSphere!;
      const d = eye.distanceTo(s.center) - s.radius;
      const near = m.userData.near as THREE.BufferGeometry;
      m.geometry = d > 330 ? near.userData.dim : d > 35 ? near.userData.far : near;
    }
    for (const m of this.leaves) {
      const s = m.geometry.boundingSphere!;
      const d = eye.distanceTo(s.center) - s.radius;
      m.geometry = d > 220 ? m.userData.farther : d > 80 ? m.userData.far : m.userData.near;
    }
    this.stats.nearCells = this.green?.see(eye) ?? 0;
  }
  /** A region's undergrowth, grown: its small things join the fine parts, its plants the near leaves. */
  private grew(f: Grow, tufts: Tuft[]) {
    for (const c of f.chunks.values()) {
      const m = new THREE.Mesh(geometryOf(c, this.lamps), this.fineSkin!.mat);
      m.customDepthMaterial = this.fineSkin!.dark;
      m.receiveShadow = true;
      m.userData.near = m.geometry;
      m.userData.undergrowth = true; // no ground to stand on (life/ground.ts groundOf)
      m.visible = false;
      this.fine.add(m);
    }
    this.green?.addNear(tufts, this.lamps);
  }
  /** What the water shows is only drawn where one can see it. */
  private wet(eye: THREE.Vector3) {
    for (const m of this.mirror) {
      const s = m.userData.of as THREE.Sphere;
      const d = Math.hypot(eye.x - s.center.x, eye.y + s.center.y, eye.z - s.center.z) - s.radius;
      m.visible = eye.y < 260 && d < 200;
      // dark rippled water needs few triangles of what it gives back, fewer still beyond a stone's throw
      const g = d < 90 ? m.userData.far : (m.userData.dim ?? m.userData.far);
      if (g) m.geometry = g;
      else m.visible = false;
    }
  }
  /** What the rules closed: the glim downstream of it runs out (flow.ts closeRuns). Gives the runs that went dark. */
  closed(ids: ReadonlySet<string>) {
    return closeRuns(ids);
  }
  /** the forest's mood and the calm of reduced motion, as the page asks (weather.ts) */
  readonly weather = new Weather();
  /** set once the lamps' light is worked out: it comes up over about a second and a half */
  private lampsUp = false;
  move(dt: number, eye?: THREE.Vector3) {
    U.time.value += dt;
    if (this.lampsUp && U.lampsIn.value < 1) U.lampsIn.value = Math.min(1, U.lampsIn.value + dt / 1.5);
    this.weather.step(dt);
    for (const l of this.lanes) l.move?.(dt, this.hour, eye ?? new THREE.Vector3());
  }
}
