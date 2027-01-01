/**
 * Zionnel's canyon under the one page of all cities (src/city). It is the drawing of the city's own page (`page/real.ts`),
 * without that page: no pointer, key, name or panel is bound here. It is told how much of the canvas is covered, and it
 * answers what is drawn at a point, where a building's top is, and where the eye is.
 */
import * as THREE from "three";
import { bare, CLOSE, nearest } from "../city/names";
import { NoThreeD, type CityScene, type Floor, type FloorInfo, type Hit, type Inset, type Point, type SceneOptions, type Somebody, type Sound as Noise } from "../city/types";
import type { P3 } from "./base";
import type { ZionHouse } from "./content";
import type { HomeSpec } from "./homes";
import { nextHours, stepHour } from "./page/hours";
import { CITY, RealScene } from "./page/real";
import type { RideName } from "./page/rides";
import { Sound } from "./page/sound";
import type { ZionInside, ZionSeen, ZionState } from "./page/types";
import { floorName, HOME, houseOf, ruleOf } from "./register";
import type { View } from "./rooms/move";
import { ROOM_WORDS } from "./rooms/words";

/** how much of the free picture an open house fills */
const FILL = 0.86;
/** ... and the whole city: its last skins stand half behind its edge, as a canyon goes on */
const WHOLE = 0.92;
/** In one house one sees its floors to so high; the walls over that are gone. */
const WALL = 1.6;
/** So long a name's place holds while the view goes: to know whether a roof is to be seen, the card has to be asked. */
const HOLDS = 240;

export class Canyon extends RealScene {
  /** how much of the canvas the page covers */
  covered: Inset | undefined;
  /** a hand has moved the picture, so it isn't framed anew when the panel grows */
  held = true;
  /** a picture of the finished canyon was drawn */
  shown = false;
  private settled = 0;
  /** what was asked of this picture */
  private asked = new Map<string, number | null>();
  /** another number, another part of the city in the picture */
  private moves = 0;
  private was = "";
  private tops = new Map<string, { at: P3 | null; moves: number; t: number; want: number }>();
  /** where a building was pointed at: its name goes there when nothing of its roof is to be seen */
  private pointed: { id: string; at: P3 } | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    small: boolean,
    inset: Inset,
    private drew: () => void,
    private fails: (why: string) => void,
  ) {
    super(canvas, small);
    this.covered = inset;
  }

  // ── the picture ──
  /** The middle of the picture is the middle of what the page leaves free, to the side and up; on its way there in a moment. */
  protected override cover() {
    if (!this.covered) return; // (while it is made)
    const { left, right, top, bottom } = this.covered;
    const [x, y] = [(right - left) / 2, (bottom - top) / 2];
    const now = performance.now();
    const k = this.shown && !this.motion?.matches ? 1 - Math.exp((this.settled - now) / 130) : 1;
    this.settled = now;
    this.shift = Math.abs(x - this.shift) < 0.5 ? x : this.shift + (x - this.shift) * k;
    this.lift = Math.abs(y - this.lift) < 0.5 ? y : this.lift + (y - this.lift) * k;
  }
  protected override broke(why: string) {
    super.broke(why);
    this.fails(why);
  }
  protected override pictured() {
    this.asked.clear();
    this.shown ||= this.ready;
    this.camera.updateMatrixWorld();
    const is = `${this.camera.matrixWorld.elements.map((x) => x.toFixed(3)).join()} ${this.camera.projectionMatrix.elements.map((x) => x.toFixed(4)).join()}`;
    if (is !== this.was) this.moves++;
    this.was = is;
    this.drew();
  }
  /** What the page leaves free, in pixels. */
  private free() {
    const r = this.canvas.getBoundingClientRect();
    const { left, right, top, bottom } = this.covered ?? { left: 0, right: 0, top: 0, bottom: 0 };
    const [w, h] = [Math.max(1, r.width), Math.max(1, r.height)];
    return { left, top, w: Math.max(80, w - left - right), h: Math.max(80, h - top - bottom), tall: h };
  }
  /** How far to the side and up one sees in the free part, for each step ahead. */
  private lensOf() {
    const { w, h, tall } = this.free();
    const t = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2);
    return [(t * w) / tall, (t * h) / tall];
  }
  /** The whole city: from the side the canyon was always shown first, from as far off as all of it needs. */
  protected override city(): View {
    const pts = this.spots?.map((s) => s.at) ?? [];
    return pts.length ? this.framed(CITY, pts, WHOLE) : CITY;
  }
  /** A view that shows all of these points, and nothing much beside them. */
  framed(v: View, pts: P3[], fill = FILL): View {
    const [tx, ty] = this.lensOf().map((t) => t * fill);
    const [s, c, sp, cp] = [Math.sin(v.yaw), Math.cos(v.yaw), Math.sin(v.pitch), Math.cos(v.pitch)];
    // to the right, up, and back to the eye
    const [r, u, b]: P3[] = [[c, 0, -s], [-s * sp, cp, -c * sp], [s * cp, sp, c * cp]];
    const by = (p: P3, a: P3, d: P3) => (p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2];
    let aim = v.aim;
    let far = v.far;
    for (let i = 0; i < 6; i++) {
      const seen = pts.map((p) => [by(p, aim, r), by(p, aim, u), by(p, aim, b)]);
      far = Math.max(3, ...seen.map(([x, y, z]) => z + Math.max(Math.abs(x) / tx, Math.abs(y) / ty)));
      const [xs, ys] = [0, 1].map((k) => seen.map((q) => q[k] / Math.max(0.1, far - q[2])));
      const [x, y] = [xs, ys].map((q) => ((Math.min(...q) + Math.max(...q)) / 2) * far);
      aim = [aim[0] + r[0] * x + u[0] * y, aim[1] + r[1] * x + u[1] * y, aim[2] + r[2] * x + u[2] * y];
    }
    return { ...v, aim, far };
  }
  /** A house from outside as the drawing always showed it; open, all of what is shown of it fits in the free part. */
  protected override closeView(id: string, what: "city" | "exterior" | "all" | number): View | null {
    const h = this.byId.get(id);
    if (!h || !this.lib || what === "city") return null;
    const { shapeOf, viewOf, homeView, floorY, toWorld } = this.lib;
    const sh = shapeOf(h);
    if (what === "exterior" && this.inside?.what === "exterior") return homeView(h, sh, viewOf(sh, "exterior"));
    // (one that no view from outside shows stands open for its outside too)
    const level = what === "exterior" ? "all" : what;
    const pts = sh.floors
      .filter((f) => level === "all" || f.n === level)
      .flatMap((f) => f.pts.flatMap(([x, z]) => [0, Math.min(WALL, f.h)].map((up): P3 => toWorld(sh.frame, [x, floorY(f, x, z) + up, z]))));
    const v = this.framed(viewOf(sh, level, this.camera.fov), pts);
    return sh.floors[0]?.dip ? this.past(v, pts) : v;
  }
  /** The same, from the nearest side from where no rock stands before it: a great tent stands free between the towers. */
  private past(v: View, pts: P3[]): View {
    const mid = [0, 1, 2].map((i) => pts.reduce((n, p) => n + p[i], 0) / pts.length) as P3;
    const to = pts.filter((_, i) => i % Math.ceil(pts.length / 16) === 0).map((p) => [0, 1, 2].map((i) => mid[i] + (p[i] - mid[i]) * 0.7) as P3);
    let [best, most] = [v, -1];
    for (const turn of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.3, -1.3, 1.8, -1.8, 2.4, -2.4, Math.PI]) {
      const w = turn ? this.framed({ ...v, yaw: v.yaw + turn }, pts) : v;
      const c = Math.cos(w.pitch) * w.far;
      const eye: P3 = [w.aim[0] + Math.sin(w.yaw) * c, w.aim[1] + Math.sin(w.pitch) * w.far, w.aim[2] + Math.cos(w.yaw) * c];
      const n = [mid, ...to].filter((p) => this.clear(eye, p)).length;
      if (n > most) [best, most] = [w, n];
      if (n > to.length) break;
    }
    return best;
  }
  /** Nothing of rock or bone on the way from one point to another. */
  clear(a: P3, b: P3): boolean {
    const far = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    for (let t = 1; t < far - 3; ) {
      const p = [0, 1, 2].map((i) => a[i] + ((b[i] - a[i]) * t) / far) as P3;
      const d = Math.min(this.lib!.toRock(p, 12).off, this.lib!.toSkull(p));
      if (d < 0) return false;
      t += Math.max(0.8, d);
    }
    return true;
  }
  /** What is looked at fits in the free part again after the page has covered more or less of it. */
  refit() {
    const { id, what } = this.want;
    if (this.held || !this.inside || this.riding) return;
    const v = id ? this.closeView(id, what) : this.city();
    if (v) this.inside.rig[this.shown ? "go" : "jump"](v);
    this.calmly();
  }
  protected override setHomes(homes: HomeSpec[]) {
    super.setHomes(homes);
    // The Hesitation is a rock with sixty homes of their own: one of them stands open for it, and the library is the library.
    const s = this.spots.find((x) => x.id === "hesitation");
    if (!s) return;
    this.ruleOf.delete(s.home ?? "");
    s.home = houseOf(s.id);
  }

  // ── what is drawn at a point ──
  protected override drawnAt(x: number, y: number): number | null {
    const key = `${x} ${y}`;
    if (!this.asked.has(key)) this.asked.set(key, super.drawnAt(x, y));
    return this.asked.get(key)!;
  }
  /** The floor of the open house that a point lies in: its rooms, and what stands in them. */
  floorOf(p: P3): number | null {
    const h = this.byId.get(this.inside?.id ?? "");
    if (!h || !this.lib) return null;
    const { shapeOf, toLocal, floorY, depth } = this.lib;
    const sh = shapeOf(h);
    const [x, y, z] = toLocal(sh.frame, p);
    let best: { n: number; over: number } | null = null;
    for (const f of sh.floors) {
      const over = y - floorY(f, x, z);
      if (over < -0.4 || over > f.h + 0.4 || depth(f.pts, x, z) < -(f.wall + 0.4)) continue;
      // between two floors: the one that it stands on
      if (!best || Math.max(0, -over) < Math.max(0, -best.over) || (over >= -0.1 && over < best.over)) best = { n: f.n, over };
    }
    return best?.n ?? null;
  }
  /** Somebody in a room of the open house. */
  private folk(x: number, y: number): string | null {
    const { origin, direction } = this.ray(x, y);
    const who = this.roomsDrawn?.opened()?.person(origin, direction, typeof this.want.what === "number" ? this.want.what : "all");
    const drawn = this.drawnAt(x, y);
    return who && drawn !== null && Math.abs(drawn - who.far) < 0.7 ? who.words : null;
  }
  /** A building there, or `slack` beside it. The one that stands open isn't another one to go into. */
  private house(x: number, y: number, slack: number, own: string | null): string | null {
    for (const [dx, dy] of slack ? [[0, 0], [slack, 0], [-slack, 0], [0, slack], [0, -slack]] : [[0, 0]]) {
      const id = this.pick(x + dx, y + dy);
      if (id && (!own || this.homeFor(id) !== own)) return id;
    }
    return null;
  }
  /** `within`: the building that stands open. */
  hit(x: number, y: number, slack: number, within: string | null): Hit {
    const here = this.pointAt(x, y);
    const own = within && this.homeFor(within);
    const building = (house: string): Hit => {
      const id = ruleOf(house);
      if (here) this.pointed = { id, at: here };
      const t = this.tops.get(id);
      if (t && !t.at) this.tops.delete(id);
      return { kind: "building", id };
    };
    if (own) {
      const words = this.folk(x, y);
      if (words) return { kind: "person", words };
      // under the great tents stand stalls, each a house of its own
      const stall = own.startsWith("tent:") && this.house(x, y, 0, own);
      if (stall) return building(stall);
      const floor = here && this.floorOf(here);
      if (floor !== null) return { kind: "floor", floor };
    }
    const words = this.person(x, y);
    if (words) return { kind: "person", words };
    const id = this.house(x, y, slack, own);
    if (id) return building(id);
    return here && { kind: "ground" };
  }

  // ── where a building's name goes ──
  /** Over its roof; else over its front, at its door, or at the mast of a stop. */
  private roofs(id: string): P3[] {
    const s = this.spots.find((x) => x.id === id);
    if (id === "hesitation" && s) return [[s.at[0], s.at[1] / 0.8 + 2, s.at[2]], s.at];
    const h = this.byId.get(this.homeFor(id) ?? "");
    if (!h || !this.lib) return s ? [s.at] : [];
    const { shapeOf, sizeOf, toWorld } = this.lib;
    const sh = shapeOf(h);
    const z = sizeOf(sh);
    const d = sh.doors[0];
    const front = (y: number): P3[] => (d ? [toWorld(sh.frame, [d.at[0] + d.out[0], y, d.at[2] + d.out[2]])] : []);
    return [[z.mid[0], sh.frame.at[1] + z.hi + 1, z.mid[2]], ...front(z.hi + 0.4), ...front((d?.at[1] ?? 0) + 1.4), ...(s ? [s.at] : [])];
  }
  /** Where a point is in the free part of the picture; null outside it and behind the eye. */
  private inFree(p: P3): Point | null {
    const at = this.onCanvas(p);
    const { left, top, w, h } = this.free();
    return at && at[0] > left && at[0] < left + w && at[1] > top && at[1] < top + h ? at : null;
  }
  /** How far off what is drawn at each of these is: the card is asked once for all, and `drawnAt` knows it then. */
  private askAll(on: Point[]) {
    const r = this.canvas.getBoundingClientRect();
    const [w, h] = [r.width || 1, r.height || 1];
    const ask = on.filter(([x, y]) => !this.asked.has(`${x} ${y}`));
    const got = this.picture && ask.length ? this.picture.depths(ask.map(([x, y]) => [x / w, y / h]), this.camera) : [];
    got.forEach((far, i) => this.asked.set(`${ask[i][0]} ${ask[i][1]}`, far));
  }
  /** Where the names of all these can be seen now. */
  private lookFor(ids: string[]) {
    const { pointed } = this;
    const all = ids.map((id) => ({
      id,
      at: [...this.roofs(id), ...(pointed?.id === id ? [pointed.at] : [])].flatMap((p) => {
        const on = this.inFree(p);
        return on ? [{ p, on }] : [];
      }),
    }));
    this.askAll(all.flatMap(({ at }) => at.map(({ on }) => on)));
    const t = performance.now();
    for (const { id, at } of all) {
      const s = this.spots.find((x) => x.id === id);
      const house = this.byId.get(this.homeFor(id) ?? "");
      // nothing stands before that point, or only the building itself
      const seen = at.find(({ p, on }) => {
        const q = this.seenAt(...on);
        if (q.drawn > this.camera.position.distanceTo(new THREE.Vector3(...p)) - q.by) return true;
        return !!(s && this.isSpot(s, q)) || !!(house && this.isHome(house, q));
      });
      this.tops.set(id, { at: seen?.p ?? null, moves: this.moves, t, want: this.tops.get(id)?.want ?? t });
    }
  }
  top(id: string): Point | null {
    const t = performance.now();
    const old = (x: { moves: number; t: number }) => x.moves !== this.moves && t - x.t > HOLDS;
    const mine = this.tops.get(id);
    if (mine) mine.want = t;
    // all that somebody still asks for go with it
    if (!mine || old(mine)) this.lookFor([...new Set([id, ...[...this.tops].filter(([, x]) => old(x) && t - x.want < 1500).map(([k]) => k)])]);
    const at = this.tops.get(id)?.at;
    return at ? this.inFree(at) : null;
  }
  /** These will be asked for soon, and again and again: names on the picture. */
  names(ids: string[]) {
    const want = performance.now();
    for (const id of ids) if (!this.tops.has(id)) this.tops.set(id, { at: null, moves: -1, t: -1e9, want });
  }

  /** The buildings near the eye whose names can be seen, the nearest first. */
  around(): string[] {
    const eye = this.camera.position;
    const far = (h: HomeSpec) => Math.hypot(h.sill[0] - eye.x, h.sill[1] - eye.y, h.sill[2] - eye.z);
    const close = this.homes.filter((h) => far(h) < CLOSE.building);
    this.names(close.map((h) => ruleOf(h.id)));
    return nearest(close, "building", far, (h) => !!this.top(ruleOf(h.id))).map((h) => ruleOf(h.id));
  }
  /** Whose names can be seen: on these floors of the open house, or in the street (`floor` null). */
  people(floor: Floor | null): Somebody[] {
    const eye = this.camera.position;
    const all = floor === null ? this.life?.near(eye, CLOSE.person) : this.roomsDrawn?.opened()?.everybody(floor);
    const some = (all ?? []).flatMap((x) => {
      const at = x.over();
      const on = at && this.inFree(at);
      return on ? [{ x, on, far: eye.distanceTo(new THREE.Vector3(...at)) }] : [];
    });
    this.askAll(some.map(({ on }) => on));
    const seen = some.filter(({ on, far }) => bare(this.drawnAt(...on), far));
    const near = floor === null ? nearest(seen, "person", ({ far }) => far) : seen.sort((a, b) => a.far - b.far);
    return near.map(({ x: { over, ...who } }) => ({
      ...who,
      over: () => ((at) => at && this.inFree(at))(over()),
    }));
  }
  /** Where a floor of the open house is furthest to the left. */
  edge(i: number): Point | null {
    const o = this.roomsDrawn?.opened();
    const f = o?.shape.floors[i];
    if (!o || !f || !this.lib) return null;
    const { toWorld, floorY } = this.lib;
    const on = f.pts.flatMap(([x, z]) => {
      const p = this.onCanvas(toWorld(o.shape.frame, [x, floorY(f, x, z) + f.h * 0.3, z]));
      return p ? [p] : [];
    });
    return on.length ? on.reduce((a, b) => (b[0] < a[0] ? b : a)) : null;
  }

  // ── where the eye is ──
  eye(): number[] {
    const [p, d] = [this.camera.position, new THREE.Vector3()];
    this.camera.getWorldDirection(d);
    const far = this.riding ? 60 : Math.max(1, this.inside?.rig.far.x ?? 1);
    return [p.x, p.y, p.z, p.x + d.x * far, p.y + d.y * far, p.z + d.z * far];
  }
  onPicture(p: number[]): Point {
    const v = new THREE.Vector3(p[0], p[1], p[2]).project(this.camera);
    const r = this.canvas.getBoundingClientRect();
    return [((v.x + 1) / 2) * r.width, ((1 - v.y) / 2) * r.height];
  }
  /** Who is in the open house now, and what its floors are for; `as`: what the city calls them. */
  floors(as: ZionInside["floors"] | undefined): FloorInfo[] {
    const o = this.roomsDrawn?.opened();
    if (!o) return [];
    const ground = HOME[o.spec.id]?.ground ?? 0;
    return o.shape.floors.map((f, i) => {
      const name = floorName(i, ground);
      const use = (as?.length === o.shape.floors.length ? as[i].name : ROOM_WORDS[o.plan.rooms[i].role][0]).replace(/^The /, "").toLowerCase();
      return { name, use: use === name.toLowerCase() ? "barrels and stores" : use, people: o.scene?.placed.filter((p) => p.floor === f.n).length ?? 0 };
    });
  }
  /** goes up with everybody who comes or goes in the open house */
  get company() {
    return this.roomsDrawn?.opened()?.scene ?? null;
  }
}
/** The canyon as every city's page asks it, and what only Zionnel's own plug does with it. */
export interface ZionDesk extends CityScene {
  canyon: RealScene;
  update(s: ZionState): void;
  fill(x: ZionHouse): void;
  /** the light goes to dusk and past it, and an old phoenix burns; false when one has gone somewhere else meanwhile */
  burn(): Promise<boolean>;
  /** back to the city's own hour */
  rest(): void;
  noise(): Noise;
}

export async function mountZion(canvas: HTMLCanvasElement, first: ZionState, o: SceneOptions, nameOf: (id: string) => string, marks: (s: ZionState) => string[]): Promise<ZionDesk> {
  let c: Canyon;
  let made = false; // until then it is told by not being made
  try {
    c = new Canyon(canvas, Math.min(window.innerWidth, window.innerHeight) < 560, o.inset, o.onPicture, (why) => void (made && o.onFail(why)));
  } catch (e) {
    console.warn(e);
    throw new NoThreeD();
  }
  let state = first;
  let [open, outside]: (string | null)[] = [null, null];
  let floor: Floor = "all";
  let known: ZionHouse | null = null;
  let told: unknown = null;
  /** `dark`: it goes by night; `lit`: until somebody chose another light on it */
  let ride: { id: string; dark: boolean; lit: boolean } | null = null;
  // the hour that is drawn, the one asked for, and the way to a Burning
  let shown = first.hour % 24;
  /** the hour the city lives at: a light that somebody chose moves nobody */
  let lives = shown;
  let light: number | null = null;
  let held: number | null = null;
  let sound: Sound | null = null;
  let sweep: { t0: number; burnt: boolean; done(ok: boolean): void } | null = null;
  const stop = () => {
    held = null;
    sweep?.done(false);
    sweep = null;
  };
  const tellFloors = () => {
    told = c.company;
    o.onFloors(open ? c.floors(known && known.id === open ? (known.house ?? known).floors : undefined) : []);
  };
  const tick = () => {
    if (sweep) {
      const t = (performance.now() - sweep.t0) / SWEEP;
      if (t > 0.5 && !sweep.burnt) {
        sweep.burnt = c.held = true;
        c.burning();
        sound?.hush(14);
      }
      shown = stepHour(shown, DUSK[0] + (DUSK[1] - DUSK[0]) * Math.min(1, t));
      if (t >= 1) {
        held = DUSK[1];
        sweep.done(true);
        sweep = null;
      }
    } else {
      const dark = !!ride?.dark;
      ({ lit: shown, lives } = nextHours({ lit: shown, lives }, state.hour % 24, held ?? (dark && !ride!.lit ? null : light), dark));
    }
    // (on the way to a Burning, and at it, all of the city is at that hour)
    if (sweep || held !== null) lives = shown;
    c.show(state, shown, lives);
    sound?.follow(state, Math.max(0, state.skins.findIndex((s) => s.id === (open ?? outside))), lives);
    if (open && c.company !== told) tellFloors();
  };
  /** A hand moves the picture: from now on it is as they want it. */
  const hand = <A extends unknown[]>(go: (...a: A) => void) => (...a: A) => {
    c.held = true;
    go.apply(c, a);
  };
  const desk: ZionDesk = {
    canyon: c,
    turn: hand(c.turn),
    move: hand(c.move),
    zoom: hand(c.zoom),
    grip: () => c.grip(),
    at: (x, y, slack) => c.hit(x, y, slack, open),
    over: (x, y) => c.hit(x, y, 0, open),
    rooms: (id) => c.levels(id) > 0,
    top: (id) => c.top(id),
    people: () => (ride ? [] : c.people(open ? floor : null)),
    near: () => (open || ride ? [] : c.around()),
    edge: (i) => (open ? c.edge(i) : null),
    middle: () => c.middle(),
    eye: () => c.eye(),
    seen: (): ZionSeen => ({
      ...{ what: open ? "inside" : outside ? "outside" : "city", id: open ?? outside ?? "", floor },
      floors: open && known?.id === open ? (known.house ?? known).floors.map((f) => ({ name: f.name, use: f.use, people: f.people.map(({ name, does }) => ({ name, does })) })) : [],
      near: c.near().map(nameOf),
      light: Math.round(shown * 100) / 100,
      changes: state.changes,
      from: c.from(),
    }),
    shot: (wide) => c.shot(wide) ?? "",
    open(id, f) {
      stop();
      c.held = false;
      const many = c.levels(id);
      [open, outside, floor] = many ? [id, null, f] : [null, id, "all"];
      if (many) c.open(id, f, many);
      else c.focus(id);
      tellFloors();
      return !!many;
    },
    exterior(id) {
      stop();
      c.held = false;
      [open, outside, floor] = [null, id, "all"];
      c.focus(id);
    },
    leave() {
      stop();
      const from = open ?? outside;
      [open, outside, floor] = [null, null, "all"];
      c.held = !!from;
      if (from) c.away(from);
      else c.focus(null);
    },
    whole() {
      stop();
      [open, outside, floor] = [null, null, "all"];
      c.held = false;
      c.focus(null);
    },
    aim(x, y) {
      if (c.from() || !c.pointAt(x, y)) return false;
      c.held = true;
      c.aim(x, y);
      return true;
    },
    ride(id) {
      stop();
      c.held = false;
      if (id === null) {
        ride = null;
        c.stopRide();
        return true;
      }
      [open, outside, floor] = [null, null, "all"];
      const mine = (ride = { id, dark: id === "skiff", lit: false });
      let began = false;
      c.ride(id as RideName, () => {
        if (ride !== mine) return;
        ride = null;
        if (began) o.onRideOver();
      });
      began = true;
      return ride === mine;
    },
    hour(h) {
      stop();
      light = h;
      if (ride) ride.lit = true;
    },
    inset(i) {
      c.covered = i;
      c.refit();
    },
    destroy() {
      stop();
      clearInterval(timer);
      canvas.removeEventListener("webglcontextlost", lost);
      if (sound?.on) sound.toggle();
      c.destroy();
    },
    point: (x, y) => c.pointAt(x, y),
    where: (p) => c.onPicture(p),
    update(s) {
      state = s;
      c.names(marks(s));
    },
    fill(x) {
      known = x;
      if (open === x.id) tellFloors();
    },
    burn() {
      stop();
      return new Promise((done) => (sweep = { t0: performance.now(), burnt: false, done }));
    },
    rest: () => void (held = null),
    noise() {
      const s = (sound ??= new Sound());
      return { start: () => void (s.on || s.toggle()), stop: () => void (s.on && s.toggle()) };
    },
  };
  const lost = () => o.onFail("The browser took the drawing away.");
  canvas.addEventListener("webglcontextlost", lost);
  tick();
  const timer = setInterval(tick, 50);
  // the canyon takes seconds to make, and its rock a moment more
  while (!c.shown && c.failed === null) await new Promise((r) => setTimeout(r, 40));
  if (c.failed !== null) {
    desk.destroy();
    throw new Error(c.failed);
  }
  desk.update(first);
  c.held = false;
  made = true;
  return desk;
}
/** From an hour before dusk to after the bloom, slowly, and the Burning in the middle of it. */
const DUSK = [18, 19.7] as const;
const SWEEP = 18_000;
