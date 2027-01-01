/**
 * The page's one door to the drawn city: every call from Labyrinth's page to the world (`src/laby/*`, the lead's) is
 * in this file. It builds one `World`, draws it through the `Lens`, moves the eye (orbit, fly, see inside, levels,
 * exterior, rides, lost mode), finds the name under the pointer, and tells the page what is on the screen.
 * The world is loaded by itself when the page asks for it, so the page and its tests can run without it.
 */
import type * as THREE_NS from "three";
import { keepOut } from "./eye";
import { partFor, partOff, viewFor } from "./views";
import { alive } from "../../alive";
import { CLOSE, nearest as closest, Sight } from "../../city/names";
import type { CityScene, Hit, Inset, Point, Somebody } from "../../city/types";
import { cityControls, PACE, TILT, TURN } from "../../controls";
import type { LifeHandle } from "../life";
import { greatCapAt } from "../caps";
import type { Booked, Placed } from "../rooms/people";
import { evenOut, laughPath, type P, type Ride, wickPath, wickTo } from "./rides";
import { Pointer } from "./pointer";
import { meant, Probe } from "./probe";
import { behindTrunk, blockedPick, solidAlong } from "./solid";
import { Steer } from "./steer";
import { seenAs } from "./whose";
import type { LabyRide, LabySeen } from "./types";

export interface Named {
  id: string;
  name: string;
  p: P;
  /** a home's kindred, or a place's sort */
  kind: string;
}
export interface SceneOpts {
  /** a building or place was pressed: it is open now, or (a sight with no rooms) looked at from outside */
  onPick?(id: string, inside: boolean): void;
  /** a building under the pointer (x, y in the drawing: over its top, where its name and "See Inside" go), or somebody */
  onHover?(hit: { id: string; name: string; x: number; y: number; person?: boolean } | null): void;
  /** somebody outdoors was pressed: who they are and what they do; null when the camera leaves them */
  onTell?(words: string | null, x: number, y: number): void;
  /** a point was pressed that becomes the middle */
  onMark?(x: number, y: number): void;
  /** a floor of the open building was chosen in the drawing, or with Page Up and Page Down */
  onLevel?(level: number | "all"): void;
  /** back in the city: by Escape, or the page asked for it */
  onBack?(): void;
  /** where the name and the button of the building under the pointer are drawn now */
  tag?(): DOMRect | null;
  onReady?(stats: Record<string, number>): void;
  onRide?(ride: LabyRide | null): void;
  onArrive?(id: string): void;
  onWantHour?(hour: number): void;
  onFail?(why: string): void;
  /** the person asks for reduced motion: wind and rain are stilled from the start (weather.ts calm) */
  calm?: boolean;
  /** the city's hour when the city is made, if the page knows it yet: a dark hour has its lamps' light in the first picture */
  hourNow?: () => number | null;
  /** For the one interface of all cities (src/city): it has the pointer, the wheel, the keys and the name over a building.
   * The drawing binds nothing itself then, and answers through `LabyScene.desk`. */
  desk?: DeskOpts;
}
export interface DeskOpts {
  inset: Inset;
  /** after every picture */
  onPicture(): void;
  /** what stands open now has these floors, the lowest first */
  onFloors(id: string, uses: string[]): void;
  /** and these people are drawn on them; told again whenever they are others or elsewhere. `booked`: they are those of `LabyDesk.booked` */
  onThere(id: string, people: Placed[], booked: boolean): void;
  /** a ride came to its end; `to`: where it led */
  onRideOver(to?: string): void;
  /** the words for somebody indoors */
  who(p: Placed): string;
  /** their name, when the panel has one for them */
  called(p: Placed): string | undefined;
  /** the words for somebody outdoors: their name and what they are out for */
  out(name: string, why: string): string;
}
/** What a city mounted with `desk` answers and does for the one interface: `CityScene` as far as the drawing alone can. */
export type LabyDesk = Required<Pick<CityScene, Hands | Answers | Ways>> & {
  /** who is in a home by the city's books: they are drawn there, on the floor the books say */
  booked(id: string, people: readonly Booked[]): void;
};
type Hands = "turn" | "move" | "zoom" | "waits";
type Answers = "grip" | "at" | "over" | "rooms" | "top" | "people" | "near" | "edge" | "middle" | "eye" | "point" | "where" | "solid" | "shot";
type Ways = "open" | "exterior" | "leave" | "whole" | "aim" | "ride" | "inset";
export interface LabyScene {
  ready: Promise<void>;
  /** The light of an hour; who is where, and which ways are open, goes by the one the city lives at. */
  hour(h: number, lives?: number): void;
  fly(id: string): void;
  overview(): void;
  inside(id: string): boolean;
  level(k: number | "all"): void;
  exterior(): void;
  ride(r: LabyRide | null): void;
  /** names nearest the middle of the picture, for the chat */
  near(): string[];
  /** every home and place the drawing has, with its name, for the page's search */
  names(): { id: string; name: string; kind: string }[];
  /** the levels of a home or place, lowest first */
  floors(id: string): { use: string; y: number }[];
  /** what the rules have closed: the world dims what hangs on it, where it can */
  closed(ids: readonly string[]): void;
  /** the district the eye is in, and its note, for the sound */
  ear(): { district: string; note: number; night: number; kindle: number; water: number };
  fps(): number;
  /** nearer (k < 1) or further (k > 1): for the buttons */
  zoom(k: number): void;
  /** round what is looked at by `yaw`, and from higher by `pitch`, in radians: for the buttons */
  turn(yaw: number, pitch: number): void;
  /** out of the building or the ride, back to the city near it; false when one is there already (Escape does the same) */
  back(): boolean;
  /** for checks: the eye, what it looks at, and what is on the screen */
  camera(): { eye: number[]; to: number[]; lens: number };
  /** for checks: what is drawn at a point of the canvas, and where on it a point of the city is now */
  point?(x: number, y: number): number[] | null;
  where?(p: readonly number[]): [number, number];
  /** for checks: as `point`, asked of the solid triangles one by one and not of the card (slow; without leaves and people) */
  solid?(x: number, y: number): number[] | null;
  /** for checks: the building a press at that point would open */
  named?(x: number, y: number): string | null;
  seen(): { what: "city" | "outside" | "inside"; id: string; floor: number | "all"; floors: number[]; from: string | null };
  /** the forest's mood as the rules say ("own" or nothing: the city's own weather) */
  weather(mood: string | null): void;
  /** reduced motion asked for or let go */
  calm(on: boolean): void;
  dispose(): void;
  /** with `SceneOpts.desk`, once it is `ready` */
  desk?: LabyDesk;
}

const LOOP_PLACES = [
  { id: "thirst", name: "The Thirst" },
  { id: "cups", name: "The Thousand Cups" },
];

export function mountLaby(canvas: HTMLCanvasElement, opts: SceneOpts = {}): LabyScene {
  let gone = false;
  let api: LabyScene | null = null;
  const queued: ((s: LabyScene) => void)[] = [];
  const later = (f: (s: LabyScene) => void): void => {
    if (api) f(api);
    else queued.push(f);
  };
  // Only the last navigation request survives startup. Keep weather, time and other settings in order.
  let generation = 0;
  const navigate = (f: (s: LabyScene) => void) => {
    const ticket = ++generation;
    later((s) => {
      if (ticket === generation) f(s);
    });
  };
  // (the one interface takes its canvas away when one leaves while it is made)
  const left = () => gone || (!!opts.desk && !canvas.isConnected);
  const ready = build(canvas, opts, left).then(
    (s) => {
      api = s;
      for (const f of queued.splice(0)) f(s);
    },
    (e: unknown) => {
      if (opts.desk) throw e; // the one interface says it, and tries again
      console.error(e);
      opts.onFail?.("The city couldn't be drawn here. The rest of the page still works.");
    },
  );
  return {
    ready,
    hour: (h, lives) => later((s) => s.hour(h, lives)),
    fly: (id) => navigate((s) => s.fly(id)),
    overview: () => navigate((s) => s.overview()),
    inside: (id) =>
      api
        ? api.inside(id)
        : (navigate((s) => {
            if (!s.inside(id)) opts.onPick?.(id, false);
          }),
          true),
    level: (k) => later((s) => s.level(k)),
    exterior: () => later((s) => s.exterior()),
    ride: (r) => (r ? navigate((s) => s.ride(r)) : later((s) => s.ride(r))),
    near: () => api?.near() ?? [],
    names: () => api?.names() ?? [],
    floors: (id) => api?.floors(id) ?? [],
    closed: (ids) => later((s) => s.closed(ids)),
    zoom: (k) => later((s) => s.zoom(k)),
    turn: (yaw, pitch) => later((s) => s.turn(yaw, pitch)),
    back: () => {
      if (api) return api.back();
      ++generation;
      opts.onBack?.();
      return true;
    },
    camera: () => api?.camera() ?? { eye: [0, 0, 0], to: [0, 0, 1], lens: 1 },
    point: (x, y) => api?.point?.(x, y) ?? null,
    where: (p) => api?.where?.(p) ?? [0, 0],
    solid: (x, y) => api?.solid?.(x, y) ?? null,
    named: (x, y) => api?.named?.(x, y) ?? null,
    seen: () => api?.seen() ?? { what: "city", id: "", floor: "all", floors: [], from: null },
    weather: (m) => later((s) => s.weather(m)),
    calm: (on) => later((s) => s.calm(on)),
    ear: () => api?.ear() ?? { district: "", note: 0, night: 0, kindle: 0, water: 0 },
    fps: () => api?.fps() ?? 0,
    dispose: () => {
      gone = true;
      api?.dispose();
    },
    get desk() {
      return api?.desk;
    },
  };
}

/** how many workers grow the city's parts on the page (grow-start.ts startCity); 0: the page grows it alone. One won the
 * 23:00 round alone (median of three cold runs: one worker 15.0 s, two 16.6, the page alone 17.0; dev/laby-start PARTS=cycle) */
const WORKERS = 1;
/**
 * A module of the page asked for once more, after a moment, when the first try didn't load it: one connection that a
 * busy server or the system reset failed the whole start.
 */
/**
 * Whether the city's first picture at this hour wants its lamps' light at once: once the Kindling has begun, or before
 * morning (kindling's glowing, which after noon is 1 all afternoon and says nothing there). `kindling` from air.ts.
 */
export const darkFirst = (hour: number, kindling: (h: number) => { front: number; glowing: number }) => {
  const k = kindling(hour);
  return k.front > 0 || (((hour % 24) + 24) % 24 < 12 && k.glowing > 0);
};
const again = <T>(load: () => Promise<T>): Promise<T> => load().catch(() => new Promise((r) => setTimeout(r, 400)).then(load));
async function build(canvas: HTMLCanvasElement, opts: SceneOpts, gone: () => boolean): Promise<LabyScene> {
  // the city's ground and trees begin to grow in workers at once, while the page loads the city's modules; the page's
  // address may ask for ?workers=1 (one worker for both) or ?workers=0 (the city grown on the page alone)
  const { startCity, finishCity, shown } = await again(() => import("../grow-start"));
  const workers = Number(new URLSearchParams(location.search).get("workers") ?? WORKERS);
  const started = workers > 0 ? startCity(workers) : null;
  // (leaving the page stops its growing without workers too)
  const here = started?.here ?? shown();
  const [THREE, { World, FIRST_VIEW }, { ROOMS, Rooms }, { Lens, warmUp }, { U }, { KINDLING, kindling }, homes, spots, shape, glim, plan, reach] =
    await Promise.all([
      again(() => import("three")),
      again(() => import("../city")), // the outside with what the lanes draw into it: life outdoors, rooms within
      again(() => import("../rooms")),
      again(() => import("../lens")),
      again(() => import("../skin")),
      again(() => import("../air")),
      again(() => import("../homes")),
      again(() => import("../spots")),
      again(() => import("../shape")),
      again(() => import("../glim")),
      again(() => import("../plan")),
      again(() => import("../reach")),
    ]);
  const parts = await finishCity(started, await again(() => import("../grown")));
  void KINDLING;
  if (gone()) throw new Error("gone");
  const phone = Math.min(innerWidth, innerHeight) < 600;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  const ratio = Math.min(devicePixelRatio || 1, phone ? 1 : 1.5);
  renderer.setPixelRatio(1);
  // The rooms lane opens every building where it stands; the page only chooses which, and flies the eye.
  const camera = new THREE.PerspectiveCamera(FIRST_VIEW.fov, 1, 0.8, 3000);
  // the city is drawn first; the people, creatures and rooms come in after its first picture (bringLanes below). The
  // card compiles the skins while the city is grown (warm), and the rest before the first picture, for the lens's target
  // a dark first hour (the Kindling begun, or before morning) has its lamps' light at once (World litFirst, the lead's
  // R32 3); by day it comes up softly after the first picture
  const h0 = opts.hourNow?.() ?? null;
  const litFirst = h0 !== null && darkFirst(h0, kindling);
  const world = new World({
    tiny: phone,
    lanesLater: true,
    litFirst,
    warm: (s) => void warmUp(renderer, s, camera),
    here,
    ...parts,
  });
  if (opts.calm) world.weather.calm(true);
  let R = ROOMS.get();
  /** whose the drawn triangles are, also before the rooms lane is in */
  let names = R ?? new Rooms(new THREE.Scene(), null);
  /** See Inside asked for before the rooms were in: opened when they come */
  let wantInside: string | null = null;
  let wantLevel: number | "all" = "all";
  /** the city's books of a home, for rooms that aren't in yet */
  let books: { id: string; all: readonly Booked[] } | null = null;
  void world.lanesReady.then(() => {
    R = ROOMS.get();
    names = R ?? names;
    if (books) R?.booked(books.id, books.all);
    if (wantInside && !gone()) {
      const id = wantInside;
      wantInside = null;
      if (!api.inside(id)) opts.onPick?.(id, false);
      else if (wantLevel !== "all") api.level(wantLevel);
    }
  });
  const lens = new Lens(renderer, world.scene, camera);
  await warmUp(renderer, world.scene, camera);
  if (gone()) {
    lens.destroy();
    renderer.dispose();
    throw new Error("gone");
  }
  const V = (p: P) => new THREE.Vector3(p[0], p[1], p[2]);

  // ── everything with a name ──
  const named: Named[] = [
    ...homes.HOMES.map((h) => ({ id: h.id, name: h.name, p: h.door.p as P, kind: h.kindred })),
    ...spots.SPOTS.map((s) => ({ id: s.id, name: s.name, p: [s.p[0], s.p[1] + s.h * 0.5, s.p[2]] as P, kind: s.sort })),
    { ...LOOP_PLACES[0], p: (glim.JOINTS.get("underglow")?.p ?? [0, 1, 80]) as P, kind: "loop" },
    { ...LOOP_PLACES[1], p: [...glim.HIGH_CUP] as P, kind: "loop" },
  ];
  const byId = new Map(named.map((n) => [n.id, n]));

  // ── what a panel covers (the one interface of all cities) ──
  const desk = opts.desk;
  let inset: Inset = desk?.inset ?? { left: 0, right: 0, top: 0, bottom: 0 };
  /** how far the middle of the picture is drawn from the middle of the canvas, to the left and up, in pixels */
  const aside = { x: 0, y: 0 };
  const middle = (): [number, number] => [canvas.clientWidth / 2 - aside.x, canvas.clientHeight / 2 - aside.y];
  /** how wide and high the free part of the canvas is */
  const free = (): [number, number] => [
    Math.max(120, canvas.clientWidth - inset.left - inset.right),
    Math.max(120, canvas.clientHeight - inset.top - inset.bottom),
  ];
  const look = () => {
    const [w, h] = [Math.max(1, canvas.clientWidth), Math.max(1, canvas.clientHeight)];
    if (aside.x || aside.y) camera.setViewOffset(w, h, aside.x, aside.y, w, h);
    else if (camera.view) camera.clearViewOffset();
  };
  /** The middle goes where it belongs: over a moment, or at once. */
  const settle = (k: number) => {
    const to = { x: (inset.right - inset.left) / 2, y: (inset.bottom - inset.top) / 2 };
    if (aside.x === to.x && aside.y === to.y) return;
    for (const d of ["x", "y"] as const) aside[d] = Math.abs(to[d] - aside[d]) < 0.4 ? to[d] : aside[d] + (to[d] - aside[d]) * k;
    look();
  };
  /** What the picture was framed on last, by itself: done again when a panel leaves another part of it free. A hand ends it. */
  let framed: { again(long: number): void; until: number } | null = null;
  const frameOn = (long: number, go: (long: number) => void) => {
    go(long);
    framed = desk ? { again: go, until: performance.now() + long * 1000 } : null;
  };
  const reframe = () => framed?.again(Math.max(0.6, (framed.until - performance.now()) / 1000));

  // ── the eye (steer.ts) ──
  /** the lanes' programs are being compiled beside the page: the picture waits (it keeps the last) */
  let warming = false;
  /** ... and a press waits with it: the card can't say what is there now, and what is there stays the same until it can */
  let waits: (() => void) | null = null;
  const probe = new Probe(renderer, world.scene, camera);
  /** how far off what is drawn at a point of the canvas is; null for the sky, or while the lanes' programs are compiled */
  const seenAt = (x: number, y: number): number | null =>
    warming || steer.riding ? null : probe.at(x, y, Math.max(1, canvas.clientWidth), Math.max(1, canvas.clientHeight));
  const steer: Steer = new Steer(
    { keep: keepOut, solid: solidAlong, shown: () => seenAt(...middle()) },
    { fov: FIRST_VIEW.fov, tall: () => canvas.clientHeight },
  );
  /** reduced motion: the eye goes where it is sent at once, without a flight (AUDIT-35) */
  steer.calm = !!opts.calm;
  const { eye, at } = steer;
  steer.put(V(FIRST_VIEW.eye), V(FIRST_VIEW.to));
  /** The view goes off by itself: nothing is under a pointer that rests until it has come to an end (pointer.ts asks then). */
  const letGo = () => {
    waits = null;
    if (!desk && canvas.style.cursor === "pointer") canvas.style.cursor = "grab";
  };
  const flyTo = (e: THREE_NS.Vector3, a: THREE_NS.Vector3, long = 0, aimed = true) => {
    letGo();
    steer.fly(e, a, long, aimed);
  };
  const outFrom = (p: P) => {
    const l = Math.hypot(p[0], p[2]);
    return l > 1 ? new THREE.Vector3(p[0] / l, 0, p[2] / l) : new THREE.Vector3(0, 0, 1);
  };
  // today's rule where its view is clear, else the nearest clear view, baked (page/views.ts)
  const viewOf = (id: string): { e: THREE_NS.Vector3; a: THREE_NS.Vector3 } | null => {
    const n = byId.get(id);
    if (!n) return null;
    const v = viewFor(id, n.p, shape.shapeOf(id));
    return { e: V(v.e), a: V(v.a) };
  };

  /** The first view of the whole city: farther back on a tall, narrow screen, so the Tree and its crown fit. */
  const whole = (): [THREE_NS.Vector3, THREE_NS.Vector3] => {
    // The lead's picture is 16 by 9; a narrower screen, or the part of it that a panel leaves, steps back until the same
    // width of city fits.
    const [w, h] = free();
    const [aspect, more] = desk ? [w / canvas.clientHeight, canvas.clientHeight / h] : [camera.aspect, 1];
    // (no farther than the crown needs: beyond that the haze takes the colours, and the forest's edge shows)
    const back = Math.pow(1.6 / Math.max(0.3, aspect), 0.85);
    const k = Math.max(1, more, desk ? Math.min(1.8, back) : back);
    const to = V(FIRST_VIEW.to);
    const eye = V(FIRST_VIEW.eye).sub(to).multiplyScalar(k).add(to);
    // From farther back the ground's cut edge would stand in the picture: both go up, so that it lies below it.
    if (desk) for (const p of [eye, to]) p.y += 120 * (k - 1);
    return [eye, to];
  };

  // ── see inside: the rooms lane's handle says where the eye should be ──
  const toGoal = (long = 1.5): boolean => {
    const round = R?.inside?.round;
    if (!R || !round) return false;
    const g = R.goal(Math.atan2(eye.x - round.x, eye.z - round.z)); // from the side the eye is on
    if (!g) return false;
    const a = V(g.aim);
    const e = a
      .clone()
      .add(
        new THREE.Vector3(Math.cos(g.pitch) * Math.sin(g.yaw), Math.sin(g.pitch), Math.cos(g.pitch) * Math.cos(g.yaw)).multiplyScalar(
          g.far * roomy(g.far),
        ),
      );
    flyTo(e, a, long);
    return true;
  };
  /** How much further off the open rooms have to be seen from, for all of them to be in the part of the picture that is free. */
  const roomy = (far: number) => {
    const s = R?.inside;
    if (!desk || !s) return 1;
    const wide = (r: { R: ArrayLike<number> }) => Math.max(...Array.from(r.R));
    const one = typeof R!.level === "number" ? s.rooms[R!.level] : null;
    const top = Math.max(...s.rooms.map((r) => r.y + r.h));
    const most = one ? wide(one) : Math.max(Math.max(...s.rooms.map(wide)) + 1, (top - s.round.foot) * 0.6);
    const tall = 2 * Math.tan(THREE.MathUtils.degToRad(FIRST_VIEW.fov / 2)) * far;
    return Math.max(1, (canvas.clientHeight * 2.1 * most) / tall / Math.min(...free()));
  };

  // ── rides ──
  const S = glim.STATION as Record<string, { y: number; turn: number }>;
  const caps = plan.GREAT_CAPS;
  const clear = (p: P, r = 3): P => {
    let q: P = [...p];
    for (let k = 0; k < 24 && !reach.airFree(q, r); k++) q = [q[0], q[1] + 3, q[2]];
    return q;
  };
  const rides: Record<string, () => Ride> = {
    velamoth: () => {
      const elders = [...plan.ELDERS].sort((a, b) => Math.atan2(a.x, a.z) - Math.atan2(b.x, b.z));
      const step = Math.max(1, Math.floor(elders.length / 7));
      const perch = elders
        .filter((_, i) => i % step === 0)
        .slice(0, 7)
        .map((e) => clear([e.x, e.h + 14, e.z], 5));
      return { id: "velamoth", pts: evenOut([...perch, perch[0]], 2), speed: 9, ahead: 10, lift: 2 };
    },
    lift: () => {
      const c = caps[0];
      const x = c.x + c.stalk + 2.5;
      const low = plan.bed(x, c.z) + 1;
      return {
        id: "lift",
        pts: evenOut(
          [
            [x, low, c.z],
            [x, (low + c.y) / 2, c.z],
            [x, c.y - 1, c.z],
            [x + 0.5, c.y + 2, c.z],
          ],
          1,
        ),
        speed: 3,
        ahead: 0,
        lookAt: [0, c.y + 20, 0],
        lift: 1.6,
      };
    },
    creeper: () => {
      const pts: P[] = [];
      for (let y = plan.COIL.from + 2; y <= plan.COIL.to - 2; y += 3) pts.push(plan.coilAt(y) as P);
      return { id: "creeper", pts: evenOut(pts, 2), speed: 4, ahead: 8, lift: 1.8 };
    },
    runner: () => {
      const b = plan.BOUGHS.find((x) => x.id === "tumble") ?? plan.BOUGHS[0];
      const k = plan.BOUGHS.indexOf(b);
      const c = caps[k];
      const tip = b.pts[b.pts.length - 1];
      return {
        id: "runner",
        pts: evenOut(
          [
            ...b.pts.map((p) => [p[0], p[1] + 1.2, p[2]] as P),
            [(tip[0] + c.x) / 2, (tip[1] + c.y) / 2 + 3, (tip[2] + c.z) / 2],
            [c.x, c.y + 3, c.z],
          ],
          2,
        ),
        speed: 14,
        ahead: 8,
        lift: 1.4,
      };
    },
    laugh: () => {
      const top = S.laugh?.y ?? 232;
      return {
        id: "laugh",
        pts: laughPath(top, plan.HEART.y + 2, (y, turn) => plan.girth(y, turn) + 19, S.laugh?.turn ?? 0),
        speed: 12,
        ahead: 6,
        lift: 1.2,
      };
    },
    gondola: () => {
      const pts: P[] = [];
      for (let i = 0; i <= 64; i++) {
        const t = (i / 64) * Math.PI * 2;
        let r = 150;
        while (r < 240 && !reach.airFree([Math.sin(t) * r, plan.WATER + 1.6, Math.cos(t) * r], 2)) r += 6;
        pts.push([Math.sin(t) * r, plan.WATER + 1.6, Math.cos(t) * r]);
      }
      return { id: "gondola", pts: evenOut(pts, 2), speed: 4, ahead: 10, lift: 1.3, hour: 22 };
    },
    drop: () => {
      // Up inside the trunk with the Thirst, then down from the highest cup along the dawn arm and back to the water.
      const up: P[] = [];
      const top = glim.HIGH_CUP[1];
      // behind the long windows of amber, on the side of the Tree that faces the first view
      for (let y = plan.WATER + 2; y < top; y += 8) {
        const r = plan.girth(y, 0.8) - 1;
        up.push([Math.sin(0.8) * r, y, Math.cos(0.8) * r]);
      }
      const down: P[] = [];
      let j = "cup-high";
      for (let k = 0; k < 80 && j !== "underglow"; k++) {
        const next = glim.RUNS.filter((r) => r.from === j && !r.water && r.kind !== "rise").sort(
          (a, b) =>
            (a.to.startsWith("dusk") ? 1 : 0) - (b.to.startsWith("dusk") ? 1 : 0) ||
            (glim.WHEN.get(a.to) ?? 1e9) - (glim.WHEN.get(b.to) ?? 1e9),
        )[0];
        if (!next) break;
        down.push(...(next.pts as P[]));
        j = next.to;
      }
      const all = [...up, ...down].map((p) => {
        const o = outFrom(p).multiplyScalar(7);
        return [p[0] + o.x, p[1] + 2, p[2] + o.z] as P;
      });
      return { id: "drop", pts: evenOut(all, 2), speed: 11, ahead: 8, lift: 0 };
    },
  };
  let rideNow: LabyRide | null = null;
  const seenIds = new Set<string>();
  let wicks = 0;

  // ── the pointer ──
  /** the building or place last gone to: open, or seen from outside */
  let chosen: string | null = null;
  /** ... and how the forest parts before it, round what is looked at there */
  let looked: { a: THREE_NS.Vector3; part: ReturnType<typeof partFor> } | null = null;
  const goneTo = (id: string | null) => {
    chosen = id;
    const view = id ? viewOf(id) : null;
    looked = view && { a: view.a, part: partFor(shape.shapeOf(id!)) };
  };
  const v = new THREE.Vector3();
  const nearest = (x: number, y: number, most = 22) => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    let best: Named | null = null;
    let bd = most;
    // As far as the city reaches from where the eye is: farther when it stands back to see the whole.
    const reach = Math.max(700, eye.distanceTo(at) + 420);
    for (const n of named) {
      v.set(n.p[0], n.p[1], n.p[2]);
      const dist = v.distanceTo(eye);
      if (dist > reach) continue;
      v.project(camera);
      if (v.z > 1 || v.z < -1) continue;
      const sx = ((v.x + 1) / 2) * w;
      const sy = ((1 - v.y) / 2) * h;
      const d = Math.hypot(sx - x, sy - y) + dist * 0.004;
      if (d < bd) [best, bd] = [n, d];
    }
    return best;
  };
  const rayAt = (x: number, y: number) => {
    const r = canvas.getBoundingClientRect();
    const c = new THREE.Raycaster();
    c.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), camera);
    return c.ray;
  };
  /** The building that is drawn at a point of the page, or most of all round it: nothing behind a cap, a bough or leaves, and
   * nothing where only ground is seen beside it. A great cap is a place itself, all of it. The card is asked where that is (probe.ts), at once for a press and now and
   * then for the pointer (pointer.ts); the triangles that lie there say whose they are (whose.ts). */
  const seenAround = (x: number, y: number) => {
    const pts = probe.points(...local(x, y), Math.max(1, canvas.clientWidth), Math.max(1, canvas.clientHeight));
    const ids = seenAs(world.drawn(), names, pts, eye).map((id, i) => id ?? (pts[i] && greatCapAt([pts[i]!.x, pts[i]!.y, pts[i]!.z])));
    const id = meant(ids);
    const at = id === null ? null : pts[ids.indexOf(id)];
    return id !== null && at ? { id, name: names.nameOf(id), far: at.distanceTo(eye) } : null;
  };
  /** What is under a point of the page, and how far off: a building, else the loop's own points; for a finger also a little
   * way round it. */
  const under = (x: number, y: number, slack = 0): { id: string; name: string; far: number } | null => {
    // while the lanes' programs are compiled the card can't be asked, and the rough outlines let a third of the hidden houses through
    if (warming) return null;
    for (const [dx, dy] of slack ? [[0, 0], [slack, 0], [-slack, 0], [0, slack], [0, -slack]] : [[0, 0]]) {
      const seen = seenAround(x + dx, y + dy);
      if (seen) return seen;
    } // prettier-ignore
    const box = canvas.getBoundingClientRect();
    const n = nearest(x - box.left, y - box.top, 22 + slack);
    if (n?.kind !== "loop") return null;
    const way = V(n.p).sub(eye);
    const far = way.length();
    return blockedPick(eye, way.normalize(), far) ? null : { id: n.id, name: n.name, far };
  };
  const life = () => world.lanes.find((l): l is LifeHandle => "person" in l) ?? null;
  /** Somebody outdoors under a point of the page, unless anything drawn stands before them: a road, a bough, leaves. */
  const passer = (x: number, y: number, found: { far: number } | null) => {
    if (steer.room || steer.riding || warming) return null;
    const r = rayAt(x, y);
    const who = life()?.person(r.origin, r.direction, 160);
    if (!who || who.far > (found?.far ?? Infinity) + 1 || blockedPick(r.origin, r.direction, who.far, 1)) return null;
    const drawn = seenAt(...local(x, y));
    return drawn === null || drawn > who.far - 1.2 ? who : null;
  };
  /** Where in the drawing the top of a building is: its name and "See Inside" show there, held inside the picture (or inside
   * the part of it that is asked for). Null when the building isn't in the picture. */
  const topAt = (id: string, [l, t, r, b] = [0, 0, canvas.clientWidth, canvas.clientHeight], held = true, still = false): [number, number] | null => {
    const parts = R?.picks.filter((p) => p.id === id) ?? [];
    const n = byId.get(id);
    const [x, z] = parts.length ? [parts[0].x, parts[0].z] : n ? [n.p[0], n.p[2]] : [NaN, NaN];
    if (Number.isNaN(x)) return null;
    const [lo, hi] = parts.length ? [Math.min(...parts.map((p) => p.y0)), Math.max(...parts.map((p) => p.y1))] : [n!.p[1], n!.p[1] + 1];
    const line = new THREE.Vector3(x, (lo + hi) / 2, z).sub(eye);
    const distance = line.length();
    if (!still && distance && behindTrunk(eye, line.normalize(), distance)) return null;
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    const on = (y: number) => {
      v.set(x, y, z).project(camera);
      return { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h, z: v.z };
    };
    const there = (p: { x: number; y: number; z: number }) => p.z < 1 && p.x > l && p.x < r && p.y > t && p.y < b;
    if (![lo, (lo + hi) / 2, hi].some((y) => there(on(y)))) return null;
    const top = on(hi);
    if (!held) return there(top) ? [top.x, top.y] : null;
    return [Math.max(l + 80, Math.min(r - 80, top.x)), Math.max(t + 70, Math.min(b - 10, top.y))];
  };
  /** whose name shows, and where */
  let over: { id: string; name: string } | null = null;
  let overAt: [number, number] = [0, 0];
  /** when a building was opened: the second press of a double click means nothing */
  let openedAt = -1e9;
  const show = (hit: typeof over) => {
    over = hit;
    overAt = (hit && topAt(hit.id)) || [0, 0];
    opts.onHover?.(hit && { ...hit, x: overAt[0], y: overAt[1] });
  };
  /** On the way from the building up to its button nothing else is meant. */
  const onWay = (x: number, y: number) => {
    const t = over ? opts.tag?.() : null;
    return !!t && x > t.left - 14 && x < t.right + 14 && y > t.top - 14 && y < t.bottom + 26;
  };
  const enter = (id: string) => {
    openedAt = performance.now();
    untell();
    show(null);
    const inside = api.inside(id);
    if (!inside) api.fly(id);
    opts.onPick?.(id, inside);
  };
  /** The camera goes: whoever was telling something is somewhere else in the picture now. */
  const untell = () => opts.onTell?.(null, 0, 0);
  const local = (x: number, y: number): [number, number] => {
    const r = canvas.getBoundingClientRect();
    return [x - r.left, y - r.top];
  };
  const endRide = () => {
    if (!steer.leave()) return false;
    rideNow = null;
    opts.onRide?.(null);
    return true;
  };
  const turnBy = (yaw: number, pitch: number, pace: number) => {
    untell();
    framed = null;
    if (!steer.riding) return steer.turn(yaw, pitch, pace);
    // a drag turns the head with the hand; a key or a button by its own measure
    if (pace === PACE.hand) steer.look((-yaw / TURN) * steer.perPixel, (pitch / TILT) * steer.perPixel);
    else steer.look(-yaw, pitch);
  };
  const moveBy = (dx: number, dy: number, pace: number) => {
    untell();
    framed = null;
    if (steer.riding) steer.look(dx * steer.perPixel, dy * steer.perPixel);
    else steer.move(dx, dy, pace);
  };
  const zoomBy = (by: number, pace: number) => {
    untell();
    framed = null;
    if (steer.riding) steer.look(0, 0, by);
    else steer.zoom(by, pace);
  };
  const pointer = new Pointer(
    () => ({ eye, at, more: [camera.aspect, warming, !!steer.riding, R?.id, R?.level, R?.opened].join() }),
    (px, py) => {
      const free = !steer.riding;
      if (free && onWay(px, py)) return { press: true };
      const found = free ? under(px, py) : null;
      // somebody on a road before a building is named first: who they are and what they do
      const who = free ? passer(px, py, found) : null;
      if (who) {
        over = null;
        const [x, y] = local(px, py);
        opts.onHover?.({ id: "", name: who.words, x, y, person: true });
      } else show(steer.room && found?.id === R?.id ? null : found);
      return { press: !!who || !!found, walks: !!who };
    },
  );
  // The controls are the same in every city (src/controls.ts); this is what they do here.
  // (with `desk` they are the interface's own, and it asks the drawing: `LabyDesk` below)
  const off = desk ? () => {} : cityControls(canvas, {
    turn: turnBy,
    move: moveBy,
    riding: () => !!steer.riding,
    zoom: zoomBy,
    hover(p) {
      if (!p) show(null);
      return pointer.move(p, performance.now());
    },
    press(x, y, slack) {
      if (steer.riding || performance.now() - openedAt < 450) return;
      if (over && onWay(x, y) && topAt(over.id)) return enter(over.id);
      if (warming) return void (waits = () => this.press(x, y, slack));
      // Hit-test again at press time. A flight may have moved the building away.
      const r = rayAt(x, y);
      const found = under(x, y, slack);
      if (steer.room && (!found || found.id === R?.id)) {
        // in the open building a press goes to that floor, on a floor to what was pressed
        const hit = R!.struck(r.origin, r.direction);
        if (!hit) return;
        if (R!.level === "all" && R!.inside!.rooms.length > 1) return choose(hit.floor);
        opts.onMark?.(...local(x, y));
        return steer.aim(hit.p);
      }
      const who = passer(x, y, found);
      if (who) return opts.onTell?.(who.words, ...local(x, y));
      if (found) return enter(found.id);
      // (the sky is no place to go to)
      const far = seenAt(...local(x, y));
      if (far === null) return;
      untell();
      opts.onMark?.(...local(x, y));
      steer.aim(r.origin.clone().addScaledVector(r.direction, far));
    },
    climb(by) {
      const n = R?.inside?.rooms.length ?? 0;
      if (!steer.room || n < 2) return false;
      const f = R!.level;
      const to = typeof f === "number" ? f + by : by > 0 ? 0 : n - 1;
      choose(to < 0 || to >= n ? "all" : to);
      return true;
    },
    back: () => api.back(),
  });
  const choose = (k: number | "all") => {
    api.level(k);
    opts.onLevel?.(k);
  };

  // ── the answers for the one interface of all cities, which has the pointer and the keys (src/city) ──
  const lost = () => opts.onFail?.("The card lost the picture.");
  /** whom of an open building the desk was told of */
  let counted: Placed[] | null = null;
  /** the building the pointer was said to be on: its name stays by it, also where its top is outside the picture */
  let named_: string | null = null;
  /** Somebody in the open building, where one floor is looked at. */
  const indoors = (r: THREE_NS.Ray, x: number, y: number, slack: number) => {
    const wide = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / Math.max(1, canvas.clientHeight);
    const [foot, head, on] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    let best: Placed | null = null;
    let far = Infinity;
    for (const p of R!.drawn) {
      foot.set(p.x, p.y, p.z);
      head.set(p.x, p.y + (p.act === "lie" ? 0.3 : 0.9), p.z);
      const off = Math.sqrt(r.distanceSqToSegment(foot, head, on));
      const t = on.distanceTo(r.origin);
      if (t < far && off < 0.28 + t * wide * (3 + slack)) [best, far] = [p.who, t];
    }
    const drawn = best && seenAt(x, y);
    if (!best || (drawn !== null && drawn < far - 1.4)) return null;
    return best;
  };
  const answers = (d: DeskOpts): LabyDesk => {
    /** a point of the canvas, on the page */
    const page = (x: number, y: number): [number, number] => {
      const r = canvas.getBoundingClientRect();
      return [x + r.left, y + r.top];
    };
    /** `sure`: also whether there is ground at all, and not the sky */
    const what = (x: number, y: number, slack: number, sure: boolean): Hit => {
      if (warming || steer.riding) return null;
      const at = page(x, y);
      let found = under(...at, steer.room ? 0 : slack);
      if (steer.room && (!found || found.id === R?.id)) {
        const r = rayAt(...at);
        const all = R!.level === "all" && R!.inside!.rooms.length > 1;
        const one = all ? null : indoors(r, x, y, slack);
        if (one) return { kind: "person", words: d.who(one) };
        const hit = R!.struck(r.origin, r.direction);
        if (hit) return all ? { kind: "floor", floor: hit.floor } : { kind: "ground" };
        // (only beside the open house another is meant that is a little way off)
        found = slack ? under(...at, slack) : null;
        if (!found || found.id === R?.id) return null;
      }
      // somebody on a road before a building is meant before it
      const who = passer(...at, found);
      if (who) return { kind: "person", words: d.out(who.name, who.why) };
      if (found) {
        named_ = found.id;
        return { kind: "building", id: found.id };
      }
      return sure && seenAt(x, y) === null ? null : { kind: "ground" };
    };
    /** a point of the city, on the canvas */
    const drawnAt = (x: number, y: number, z: number): Point | null => {
      v.set(x, y, z).project(camera);
      return v.z < 1 ? [((v.x + 1) / 2) * canvas.clientWidth, ((1 - v.y) / 2) * canvas.clientHeight] : null;
    };
    const above = (x: number, y: number, z: number): Point | null => {
      const p = drawnAt(x, y, z);
      return p && [p[0], p[1] - 4];
    };
    /** inside the part of the picture that nothing covers */
    const area = (): [number, number, number, number] => [inset.left, inset.top, canvas.clientWidth - inset.right, canvas.clientHeight - inset.bottom];
    const topOf = (id: string, still = false) => {
      camera.updateMatrixWorld();
      return topAt(id, area(), id === named_, still);
    };
    const sight = new Sight();
    const people = (): Somebody[] => {
      if (warming || steer.riding) return [];
      if (steer.room) {
        const home = R!;
        const head = (p: (typeof home.drawn)[number]) => [p.x, p.y + (p.act === "lie" ? 0.3 : 0.9) * p.who.folk.size, p.z] as const;
        const away = (p: (typeof home.drawn)[number]) => eye.distanceTo(new THREE.Vector3(...head(p)));
        const metAt = (p: readonly [number, number, number]) => {
          const on = drawnAt(...p);
          return on && on[0] > 0 && on[0] < canvas.clientWidth && on[1] > 0 && on[1] < canvas.clientHeight ? seenAt(...on) : undefined;
        };
        const there = home.drawn.filter(({ who }) => d.called(who)).sort((a, b) => away(a) - away(b));
        return sight.of(there, eye, (p) => p.who.folk.id, head, metAt).flatMap(({ who }): Somebody[] => {
          const name = d.called(who);
          const over = () => {
            const p = steer.room && R === home && home.drawn.find((x) => x.who.folk.id === who.folk.id);
            return p ? above(p.x, p.y + (p.act === "lie" ? 0.4 : 1.1) * who.folk.size, p.z) : null;
          };
          return name ? [{ key: who.folk.id, name, words: d.who(who), over }] : [];
        });
      }
      const seen = ([x, y, z]: number[]) => {
        const way = new THREE.Vector3(x, y + 1, z).sub(eye);
        const far = way.length();
        return !blockedPick(eye, way.normalize(), far - 0.5, 1);
      };
      const far = ([x, y, z]: number[]) => Math.hypot(x - eye.x, y - eye.y, z - eye.z);
      return closest(life()?.near(eye, CLOSE.person) ?? [], "person", (p) => far(p.at()!), (p) => seen(p.at()!)).map(({ id, name, why, high, at }) => {
        const over = () => ((p) => p && above(p[0], p[1] + high + 0.15, p[2]))(at());
        return { key: `out ${id}`, name, words: d.out(name, why), over };
      });
    };
    return {
      people,
      booked: (id, all) => {
        books = { id, all };
        R?.booked(id, all);
      },
      near: () =>
        warming || steer.room || steer.riding
          ? []
          : closest(byId.values(), "building", ({ p }) => Math.hypot(p[0] - eye.x, p[1] - eye.y, p[2] - eye.z), ({ id }) => !!topOf(id)).map(({ id }) => id),
      edge(i) {
        const room = steer.room ? R!.inside?.rooms[i] : undefined;
        if (!room) return null;
        camera.updateMatrixWorld();
        // (they are round, so the left of one is the eye's left)
        const left = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(-Math.min(...room.R));
        return drawnAt(room.mx + left.x, room.y + room.h * 0.45, room.mz + left.z);
      },
      grip: () => steer.grip(),
      turn: turnBy,
      move: moveBy,
      zoom: zoomBy,
      waits(press) {
        if (warming && press) waits = press;
        return warming;
      },
      at: (x, y, slack) => what(x, y, slack, true),
      over: (x, y) => what(x, y, 0, false),
      rooms: (id) => !!shape.shapeOf(id)?.floors.length,
      top: topOf,
      middle,
      eye: () => [...eye.toArray(), ...at.toArray()],
      point: (x, y) => api.point!(x, y),
      where: (p) => api.where!(p),
      solid: (x, y) => api.solid!(x, y),
      shot(wide) {
        lens.draw();
        const k = Math.min(1, wide / Math.max(1, canvas.width));
        const c = document.createElement("canvas");
        [c.width, c.height] = [Math.round(canvas.width * k), Math.round(canvas.height * k)];
        c.getContext("2d")?.drawImage(canvas, 0, 0, c.width, c.height);
        return c.toDataURL("image/jpeg", 0.8);
      },
      open(id, floor) {
        const s = shape.shapeOf(id);
        const on = R?.id === id && R.level !== "out";
        if (!s?.floors.length || (!on && !api.inside(id))) {
          api.fly(id);
          return false;
        }
        if (on || floor !== "all") api.level(floor);
        d.onFloors(id, s.floors.map((f) => f.use));
        return true;
      },
      exterior(id) {
        if (R?.id && R.id !== id) return api.fly(id);
        api.exterior();
      },
      leave: () => void api.back(),
      whole: () => api.overview(),
      aim(x, y) {
        const r = rayAt(...page(x, y));
        const far = steer.room ? null : seenAt(x, y);
        const p = steer.room ? R!.struck(r.origin, r.direction)?.p : far === null ? null : r.origin.clone().addScaledVector(r.direction, far);
        if (!p) return false;
        framed = null;
        steer.aim(p);
        return true;
      },
      ride(id) {
        const on = !!rideNow;
        api.ride(id as LabyRide | null);
        if (!id && on) api.overview();
        return !id || rideNow === id;
      },
      inset(i) {
        const [w, h] = free();
        inset = i;
        const now = free();
        if (now[0] !== w || now[1] !== h) reframe();
      },
    };
  };

  // ── size ──
  const size = () => {
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    renderer.setSize(w, h, false);
    lens.size(w, h, ratio);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (!desk) return;
    look();
    reframe();
  };
  const watch = new ResizeObserver(size);
  watch.observe(canvas);
  size();
  {
    settle(1);
    const [e, a] = whole();
    steer.put(e, a);
    if (desk) framed = { again: (long) => flyTo(...whole(), long, false), until: 0 };
  }

  // ── each picture ──
  let hourNow = 11;
  let last = performance.now();
  let frames = 0;
  let since = last;
  let fps = 0;
  let raf = 0;
  /** the open building's rooms: their middle, and how far from it the picture may be moved */
  let roomFor: { id: string; room: Steer["room"] } | null = null;
  const roomOf = () => {
    const s = R?.inside;
    if (!s) return null;
    if (roomFor?.id === s.id) return roomFor.room;
    const [lo, hi] = [Math.min(...s.rooms.map((q) => q.y)), Math.max(...s.rooms.map((q) => q.y + q.h))];
    const wide = Math.max(...s.rooms.map((q) => Math.max(...q.R)));
    roomFor = { id: s.id, room: { mid: [s.round.x, (lo + hi) / 2, s.round.z], reach: wide * 1.5 + (hi - lo) } };
    return roomFor.room;
  };
  const frame = alive((now: number) => {
    raf = requestAnimationFrame(frame);
    if (document.hidden || warming) return;
    // what was pressed meanwhile, by the picture it was pressed on
    const waited = waits;
    waits = null;
    waited?.();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    steer.open = !!R && R.opened > 0;
    steer.room = R && R.level !== "out" ? roomOf() : null;
    const over_ = steer.tick(dt);
    if (over_) {
      rideNow = null;
      opts.onRide?.(null);
      if (over_.to) opts.onArrive?.(over_.to);
      desk?.onRideOver(over_.to);
      // (the forest closes before the eye again: from where a ride leaves one there may be nothing but leaves)
      if (desk && !over_.to) api.overview();
    }
    if (desk) settle(steer.calm ? 1 : 1 - Math.exp(-dt * 7));
    const riding = !!steer.riding;
    const fov = FIRST_VIEW.fov * steer.lens;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.position.copy(eye);
    camera.lookAt(at);
    // While a building stands open the rooms lane parts the forest before it; otherwise before what the eye looks at: before
    // the building that was gone to as wide as that is, so that all of it is seen.
    const part = looked && !riding ? partOff(looked.part, at.distanceTo(looked.a)) : null;
    if (!R || R.opened === 0) {
      U.focus.value.set(at.x, at.y, at.z, riding ? 7 : (part?.wide ?? 1));
      U.looked.value.set(part?.who ?? -1, part?.from ?? 0, part?.bare ? 1 : 0);
      // On a ride the forest parts before the eye all the way, or near leaves fill the picture.
      if (riding) U.part.value = 1;
    } else U.looked.value.x = -1;
    // the name stays over its building while the camera goes; off the screen it is gone
    if (over) {
      camera.updateMatrixWorld();
      const p = topAt(over.id);
      if (!p) show(null);
      else if (Math.abs(p[0] - overAt[0]) + Math.abs(p[1] - overAt[1]) > 0.5) show(over);
    }
    world.see(eye);
    world.move(dt, eye);
    // (the rooms lane puts the parting back as it found it once a building has closed)
    if (part && (!R || R.opened === 0)) U.part.value = 1;
    lens.draw();
    // the pointer rests where it wasn't asked for yet, or the view went on under it
    const press = desk ? null : pointer.picture(performance.now());
    if (press !== null) canvas.style.cursor = press ? "pointer" : "grab";
    if (desk && R?.inside && counted !== R.people()) {
      desk.onThere(R.inside.id, (counted = R.people()), R.byBooks);
    }
    desk?.onPicture();
    // the first picture is drawn: now the lanes, on the next turn, once it is on the screen
    // and once they are in, their programs are compiled beside the page before the next picture
    if (frames === 0 && fps === 0)
      requestAnimationFrame(() =>
        setTimeout(
          () =>
            void world.bringLanes().then(() => {
              if (gone()) return;
              warming = true;
              return warmUp(renderer, world.scene, camera).finally(() => (warming = false));
            }),
          0,
        ),
      );
    frames++;
    if (now - since > 1000) {
      fps = (frames * 1000) / (now - since);
      frames = 0;
      since = now;
    }
  }, desk && opts.onFail);
  raf = requestAnimationFrame(frame);
  world.air.hour(hourNow);
  opts.onReady?.({ ...world.stats });

  const api: LabyScene = {
    ready: Promise.resolve(),
    hour(h, lives = h) {
      hourNow = ((lives % 24) + 24) % 24;
      world.air.hour(h, hourNow);
      world.hour = hourNow;
    },
    fly(id) {
      untell();
      wantInside = null;
      seenIds.add(id);
      endRide();
      goneTo(id);
      // with no level the building that is open stays as it is, a new one stands closed (rooms dcb6e163f, audit #32)
      const again = R?.id === id;
      R?.open(id);
      // the building already open is framed on its rooms; a new one is seen from its own view (viewOf: today's, or the
      // nearest clear one baked in views.json), the same whether the rooms are in or not and wherever the eye was
      framed = null;
      if (again && toGoal(1.8)) return;
      const view = viewOf(id);
      if (!view) return;
      if (!R || R.opened === 0) U.part.value = 1; // the forest parts before what the eye wants to see
      flyTo(view.e, view.a);
    },
    overview() {
      untell();
      wantInside = null;
      endRide();
      goneTo(null);
      R?.open(null);
      U.part.value = 0;
      frameOn(0, (long) => flyTo(...whole(), long, false));
      opts.onBack?.();
    },
    inside(id) {
      if (!shape.shapeOf(id)?.floors.length) return false;
      if (!R) {
        // the rooms aren't in yet: it is seen from outside until they are
        api.fly(id);
        wantInside = id;
        wantLevel = "all";
        return true;
      }
      seenIds.add(id);
      endRide();
      R.open(id, "all");
      if (R.id !== id) return false;
      goneTo(id);
      frameOn(1.6, toGoal);
      return true;
    },
    level(k) {
      if (wantInside) wantLevel = k;
      if (!R?.id) return;
      R.level = k;
      frameOn(1.1, toGoal);
    },
    exterior() {
      wantInside = null;
      if (!R?.id) return;
      R.level = "out";
      framed = null;
      // back out to the building's clear view, or where the rooms lane says when it has none
      const v = viewOf(R.id);
      if (v) flyTo(v.e, v.a, 1.4);
      else toGoal(1.4);
    },
    ride(r) {
      endRide();
      framed = null;
      if (!r) return;
      // the ride goes through the city, not through an open building
      wantInside = null;
      goneTo(null);
      R?.open(null);
      show(null);
      letGo();
      if (r === "wick") {
        const ids = spots.SPOTS.map((s) => s.id);
        const to = wickTo(ids, seenIds, wicks++);
        const view = to ? viewOf(to) : null;
        if (!to || !view) return;
        seenIds.add(to);
        const pts = wickPath(eye.toArray() as P, view.e.toArray() as P);
        steer.start({ id: "wick", pts, speed: 30, ahead: 0, lookAt: view.a.toArray() as P, lift: 0 }, to);
      } else {
        const ride = rides[r]?.();
        if (!ride || ride.pts.length < 2) return;
        if (ride.hour !== undefined) opts.onWantHour?.(ride.hour);
        steer.start(ride);
      }
      rideNow = r;
      opts.onRide?.(r);
    },
    near() {
      const out: { name: string; d: number }[] = [];
      const [mx, my] = middle();
      const [cx, cy] = [(2 * mx) / Math.max(1, canvas.clientWidth) - 1, 1 - (2 * my) / Math.max(1, canvas.clientHeight)];
      for (const n of named) {
        v.set(n.p[0], n.p[1], n.p[2]);
        const dist = v.distanceTo(eye);
        if (dist > Math.max(500, eye.distanceTo(at) + 200)) continue;
        v.project(camera);
        if (Math.abs(v.x) > 1 || Math.abs(v.y) > 1 || v.z > 1) continue;
        out.push({ name: n.name, d: Math.hypot(v.x - cx, v.y - cy) + dist / 500 });
      }
      return out
        .sort((a, b) => a.d - b.d)
        .slice(0, 12)
        .map((x) => x.name);
    },
    names() {
      return named.map((n) => ({ id: n.id, name: n.name, kind: n.kind }));
    },
    floors(id) {
      const s = shape.shapeOf(id);
      return s ? s.floors.map((f) => ({ use: f.use, y: f.y })) : [];
    },
    closed(ids) {
      const w = world as unknown as { closed?(ids: ReadonlySet<string>): void };
      w.closed?.(new Set(ids));
    },
    zoom: (k) => zoomBy(k, PACE.wheel),
    turn: (yaw, pitch) => turnBy(yaw, pitch, PACE.turn),
    back() {
      framed = null;
      if (endRide()) return true;
      const id = chosen ?? R?.id ?? null;
      if (!id) return false;
      wantInside = null;
      goneTo(null);
      R?.open(null);
      U.part.value = 0;
      const near = viewOf(id);
      if (near) {
        // from further off than its own view, with the roads round it, as far as nothing stands before it there
        const e = near.e.clone();
        for (const k of [1.8, 1.5, 1.25]) {
          const far = near.e.clone().sub(near.a).multiplyScalar(k).add(near.a);
          const way = near.a.clone().sub(far);
          const l = way.length();
          if (V(keepOut([far.x, far.y, far.z])).distanceTo(far) > 0.01 || behindTrunk(far, way.normalize(), l)) continue;
          e.copy(far);
          break;
        }
        flyTo(e, near.a, 1.4);
      }
      opts.onBack?.();
      return true;
    },
    camera: () => ({ eye: eye.toArray(), to: at.toArray(), lens: steer.lens }),
    point(x, y) {
      const far = seenAt(x, y);
      const box = canvas.getBoundingClientRect();
      const r = rayAt(x + box.left, y + box.top);
      return far === null ? null : r.origin.clone().addScaledVector(r.direction, far).toArray();
    },
    where(p) {
      camera.updateMatrixWorld();
      const q = V(p as P).project(camera);
      return [((q.x + 1) / 2) * canvas.clientWidth, ((1 - q.y) / 2) * canvas.clientHeight];
    },
    solid(x, y) {
      const box = canvas.getBoundingClientRect();
      const r = rayAt(x + box.left, y + box.top);
      const all = new THREE.Raycaster(r.origin, r.direction, camera.near).intersectObjects(
        world.drawn().filter((m) => m.visible),
        false,
      );
      return all[0]?.point.toArray() ?? null;
    },
    named(x, y) {
      const box = canvas.getBoundingClientRect();
      return under(x + box.left, y + box.top)?.id ?? null;
    },
    seen() {
      const open = !!R?.id && R.level !== "out";
      return {
        what: steer.riding ? "city" : open ? "inside" : chosen ? "outside" : "city",
        id: (open ? R!.id : chosen) ?? "",
        floor: open && typeof R!.level === "number" ? R!.level : "all",
        floors: open ? R!.inside!.rooms.map((r) => r.y) : [],
        from: rideNow,
      };
    },
    weather(mood) {
      world.weather.set(mood && mood !== "own" ? mood : null);
    },
    calm(on) {
      steer.calm = on;
      world.weather.calm(on);
    },
    ear() {
      const d = plan.DISTRICTS.find((x) => x.id === plan.districtAt([eye.x, eye.y, eye.z]));
      const k = kindling(hourNow);
      return {
        district: d?.name ?? "",
        note: d?.note ?? 0,
        night: U.night.value,
        kindle: k.front <= 1.05 && hourNow >= 18 ? k.front : 0,
        water: Math.max(0, 1 - eye.y / 80),
      };
    },
    fps: () => fps,
    dispose() {
      cancelAnimationFrame(raf);
      watch.disconnect();
      off();
      canvas.removeEventListener("webglcontextlost", lost);
      probe.dispose();
      lens.destroy();
      renderer.dispose();
    },
  };
  if (desk) {
    canvas.addEventListener("webglcontextlost", lost);
    api.desk = answers(desk);
  }
  return api;
}

/** The ids and names the world knows, for the page's search and its checks: loaded with the world. */
export async function namesOfWorld(): Promise<{ id: string; name: string; kind: string }[]> {
  const [homes, spots] = await Promise.all([import("../homes"), import("../spots")]);
  return [
    ...homes.HOMES.map((h) => ({ id: h.id, name: h.name, kind: h.kindred as string })),
    ...spots.SPOTS.map((s) => ({ id: s.id, name: s.name, kind: s.sort as string })),
    ...LOOP_PLACES.map((p) => ({ ...p, kind: "loop" })),
  ];
}

/** What the person has on the screen, for the chat. */
export function seenOf(o: {
  what: LabySeen["what"];
  id: string;
  floor: number | "all";
  floors: LabySeen["floors"];
  near: string[];
  light: number;
  changes: number;
  from: LabyRide | null;
}): LabySeen {
  return { ...o };
}
