/**
 * Life outdoors in Zionnel: the one function `world.ts` calls (the city's design, "What the lanes read").
 * `life(l)` makes everything once and gives back a group and a `tick(t, hour, eye)` that puts everybody where they are
 * at that moment: people on their errands (`errands.ts`), creatures in the air and on their perches (`beasts.ts`), and the
 * swings, skiffs and lifts with what drives them (`machines.ts`). Pure functions of time, so a moment can be drawn and
 * checked without keeping anything. Under 3 ms a picture for all of it.
 *
 * Near the eye (within `NEAR`, nearest first, at most `MOST`) a person is drawn whole: limbs, face, clothes of their
 * calling, a load. Farther off they are the calling's small solid with swinging legs.
 */
import * as THREE from "three";
import { Beasts } from "./beasts";
import { BLOOM, Burning, type FogSpark } from "./burning";
import { DROP, dropAt, DropDraw } from "./drop";
import { act } from "./acts";
import { stepWave, WAVE } from "./roads";
import { ERRANDS, errandsLoaded, errandsReady, isOut, nextShown, said, where, type Errand } from "./errands";
import { HOME } from "../homes";
import { householdOf, staffOf } from "../rooms/names";
import { Far, Folk, type Calling, type Load, type Look } from "./folk";
import type { Pose } from "./acts";
import { Machines } from "./machines";
import { Stalls } from "./stalls";
import { stairDoor } from "./gate";

/** What a lane gets from the world (the lead's `lane.ts`; the same shape, so either can be passed). */
export interface LaneIn {
  small: boolean;
  stuff: { plain: THREE.Material; glow: THREE.Material };
  lamps?: unknown[];
  /** the world's shared values: the wind (easing to the weather's) and `windT`, the wind added up over time */
  s?: Record<string, { value: unknown }>;
  /** for the checks' planted faults: who has no door is switched wherever they stand, as before Hostile Audit 4 */
  doorlessAsBefore?: boolean;
}
export interface LifeDrawn {
  group: THREE.Object3D;
  /** `look`, where the eye looks (a unit vector), if the caller knows; else life reads it off the camera it is drawn with */
  tick(t: number, hour: number, eye: THREE.Vector3 | null, look?: THREE.Vector3 | null): void;
  hour(h: number): void;
  took: Record<string, number>;
  /** what lights the fog from within this picture (the Burning, the egg): for the lead's `Fog.sparks` */
  sparks: FogSpark[];
  /** start the Burning now (the page's button jumps the hour to just before it; this starts it at once) */
  burn(): void;
  burning: Burning;
  /** somebody out of doors on that line (`d` of length 1), the nearest within `far`: who they are and what they do */
  person(o: THREE.Vector3, d: THREE.Vector3, far: number): { words: string; far: number } | null;
  /** whoever the books name and is out of doors so near: over their head (null: gone in), and what they do now */
  near(o: THREE.Vector3, far: number): { key: string; name: string; words: string; over(): [number, number, number] | null }[];
  /** resolves when the people are made (the big errand file is fetched after the start in the browser; at once in Node) */
  ready: Promise<void>;
  /** for checks and the page: how many are out and drawn, and how long the last tick took */
  last: { out: number; near: number; far: number; ms: number; parts: Record<string, number>; whole: { i: number; hip: number }[]; pops: number };
}
const NEAR = 32;
/** A change of the hour by more than this between two pictures is a jump: everybody is put where the hour says at once. */
export const HOUR_JUMP = 0.5;
/** ...unless the picture's clock went on far enough for the page to have eased it so far: hours per second, over the
 * page's own 8 (page/hours.ts: 0.4 h a step of 50 ms). */
export const HOUR_RATE = 10;
/** Nobody appears or vanishes in the open this near the eye. */
export const POP_NEAR = 40;
/** The k-th smallest of a list (0 the smallest), found in place without sorting all of it. */
const kth = (a: number[], k: number) => {
  let [lo, hi] = [0, a.length - 1];
  while (lo < hi) {
    const p = a[(lo + hi) >> 1];
    let [i, j] = [lo, hi];
    while (i <= j) {
      while (a[i] < p) i++;
      while (a[j] > p) j--;
      if (i <= j) [a[i], a[j]] = [a[j], a[i]], i++, j--;
    }
    if (k <= j) hi = j;
    else if (k >= i) lo = i;
    else break;
  }
  return a[k];
};

/** Somebody's name, by the books where they are in them. */
const nameOf = (e: Errand): string | undefined => {
  const h = e.home ? HOME[e.home] : undefined;
  return e.name ?? (h && (householdOf(h).people.find((p) => p.id === e.id) ?? staffOf(h, 16).find((p) => p.id === e.id))?.name);
};
/** Who somebody is, by the books where they are in them, and what they are doing: "Rosy Featherspoon carries two baskets …". */
export const wordsOf = (e: Errand, t: number): string => {
  const known = nameOf(e);
  const does = said(e, t);
  // some sentences name them already
  const folk = e.who.calling;
  return known && does.startsWith(known) ? does : `${known ?? (folk.endsWith("folk") ? `One of the ${folk}` : `A ${folk}`)}: ${does}`;
};

export function life(l: LaneIn): LifeDrawn {
  const took: Record<string, number> = {};
  let was = performance.now();
  const mark = (what: string) => {
    took[what] = Math.round(performance.now() - was);
    was = performance.now();
  };
  const group = new THREE.Group();
  group.name = "life";
  const MOST = l.small ? 24 : 40;
  const DENSE = l.small ? 16 : 24;
  /** in a dense crowd, whole figures for everybody within 25 m, up to this many */
  const CROWD = l.small ? 20 : 32;
  const folk = new Folk(MOST, l.stuff.plain, !l.small, l.stuff.glow);
  // Each person of the crowd has a slot of their calling's far figure: made when the errands are there (in the browser
  // they come from their file a moment after the World is built; till then only the creatures and machines move).
  let slot: number[] = [];
  let far: Far = new Far({ carver: 0, rigger: 0, wingfolk: 0, kettler: 0, fogfolk: 0 }, 0, 400, l.stuff.plain, l.stuff.glow);
  folk.group.name = "life-whole";
  group.add(folk.group, far.group);
  // Where the eye looks: given to tick, else read off the camera life was drawn with (A32: from a seat in the stands most of the nearest sit
  // beside and behind the eye, and took the whole figures from those in view a metre or two off). A mesh of nothing,
  // never culled, only for its hook; in Node (no drawing) nobody looks and all is by distance as before.
  const lookNow = new THREE.Vector3();
  let cam: THREE.Camera | null = null;
  const probe = new THREE.Mesh(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(new Array(9).fill(0), 3)), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false }));
  probe.frustumCulled = false;
  probe.onBeforeRender = (_r, _s, c) => {
    if ((c as THREE.PerspectiveCamera).isPerspectiveCamera) cam = c;
  };
  group.add(probe);
  /** how far somebody counts for being drawn whole: out of view (more than about 70 degrees off where the eye looks) as three times as far */
  const OUT_OF_VIEW = 3;
  let dir: THREE.Vector3 | null = null;
  const seen = (p: readonly number[], eye: THREE.Vector3) => {
    const [x, y, z] = [p[0] - eye.x, p[1] + 0.5 - eye.y, p[2] - eye.z];
    const d = Math.hypot(x, y, z);
    if (!dir || d < 0.4) return d;
    return (x * dir.x + y * dir.y + z * dir.z) / d < 0.35 ? d * OUT_OF_VIEW : d;
  };
  let lastDir: [number, number, number] | null = null;
  let ready = false;
  const setup = () => {
    const per: Record<Calling, number> = { carver: 0, rigger: 0, wingfolk: 0, kettler: 0, fogfolk: 0 };
    slot = ERRANDS.map((e) => per[e.who.calling]++);
    group.remove(far.group);
    far = new Far(per, ERRANDS.length, 400, l.stuff.plain, l.stuff.glow);
    far.group.name = "life-far";
    group.add(far.group);
      const n = ERRANDS.length;
    dist = new Float64Array(n).fill(Infinity);
    shown = new Array<boolean>(n).fill(false);
    outNow = new Array<boolean>(n).fill(false);
    vis = new Array<boolean>(n).fill(false);
    inside = new Uint8Array(n);
    still = new Uint8Array(n);
    doorless = Uint8Array.from(ERRANDS, (e) => (e.steps.some((s) => s.kind === "in") ? 0 : 1));
    outAt = -99;
    lastT = -1e9;
    ready = true;
  };
  mark("people");
  const beasts = new Beasts(l.stuff.plain, l.stuff.glow, l.small);
  group.add(beasts.group);
  mark("creatures");
  const machines = new Machines(l.stuff.plain, l.stuff.glow);
  group.add(machines.group);
  group.add(new Stalls(l.stuff.plain, l.stuff.glow).group);
  group.add(stairDoor(l.stuff.plain, l.stuff.glow));
  mark("machines");
  const burning = new Burning(l.stuff.plain, l.stuff.glow);
  group.add(burning.group);
  mark("burning");
  const drop = DROP ? new DropDraw(l.stuff.plain) : null;
  if (drop) group.add(drop.group);
  const last = { out: 0, near: 0, far: 0, ms: 0, parts: {} as Record<string, number>, whole: [] as { i: number; hip: number }[], pops: 0 };
  let tNow = 0;
  const order: { i: number; d: number }[] = [];
  const near: number[] = [];
  let dist = new Float64Array(0);
  let shown: boolean[] = [];
  let frame = 0;
  let outAt = -99;
  let outNow: boolean[] = [];
  /** who is drawn now: changes only while they are inside their door (`nextShown`) */
  let vis: boolean[] = [];
  let inside = new Uint8Array(0);
  let still = new Uint8Array(0);
  /** who never goes in at a door */
  let doorless = new Uint8Array(0);
  let lastT = -1e9;
  let lastHour = -99;
  const peopleReady = errandsLoaded() ? (setup(), Promise.resolve()) : errandsReady.then(setup);
  let lastEye: [number, number, number] | null = null;
  let waveT: number | null = null;
  const tick = (t: number, hour: number, eye: THREE.Vector3 | null, look?: THREE.Vector3 | null) => {
    const t0 = performance.now();
    // the camera life was last drawn with, as it stands now (its eye is the world's eye: the same vector), else none
    dir = look ?? (cam && eye === cam.position ? lookNow.set(0, 0, -1).applyQuaternion(cam.quaternion) : null);
    tNow = t;
    burning.tick(t, hour);
    // The hides' wave (A37): the world's wind and windT, as the cloth and the tents read them; without a world, added up here.
    const sw = l.s as Record<string, { value: number } | undefined> | undefined;
    if (sw?.windT && sw.wind) (WAVE.windT = sw.windT.value), (WAVE.wind = sw.wind.value);
    else stepWave(waveT === null ? 0 : t - waveT, sw?.wind?.value ?? 0.35);
    waveT = t;
    // While the old bird climbs and falls the drums stop, and everybody outdoors looks up at it.
    const hush = burning.now?.hush ?? false;
    const sky = burning.now?.bird ?? (burning.now?.bloom ? BLOOM : null);
    folk.begin();
    far.begin();
    order.length = 0;
    let out = 0;
    frame++;
    if (ready) {
      // Who should be out changes with the hour only; who is drawn follows when they are at their door.
      if (Math.abs(hour - outAt) > 0.01) {
        outAt = hour;
        for (let i = 0; i < ERRANDS.length; i++) outNow[i] = isOut(ERRANDS[i], hour);
      }
      const dh = Math.abs(((hour - lastHour + 36) % 24) - 12);
      const first = lastT < -1e8;
      // An hour moved faster than the page ever eases it is a jump (two page steps of 0.4 h between two pictures
      // are 0.8 h, which by itself looked like one; the page moves at most 8 h a second of the picture's clock).
      const jump = first || t < lastT || t - lastT > 20 || (dh > HOUR_JUMP && dh > (t - lastT) * HOUR_RATE);
      last.pops = 0;
      /**
       * Who is drawn changes while they are inside their door (`nextShown`). Somebody without a door (the boxes and the
       * gap of the Skull) changes only while more than 40 units from the eye (Hostile Audit 4). Who changes in the open
       * within 40 units of the eye is counted (`last.pops`), the first picture apart.
       */
      const change = (i: number, jumped: boolean) => {
        const e = ERRANDS[i];
        let v = jumped ? outNow[i] : nextShown(e, vis[i], outNow[i], t, false);
        if (v === vis[i]) return;
        const n = eye ? where(e, t, false) : null;
        const d = n && eye ? Math.hypot(n.at[0] - eye.x, n.at[1] - eye.y, n.at[2] - eye.z) : Infinity;
        if (!jumped && doorless[i] && d < POP_NEAR && !l.doorlessAsBefore) v = vis[i];
        else if (!first && n && !n.hidden && d < POP_NEAR) last.pops++;
        vis[i] = v;
      };
      lastT = t;
      lastHour = hour;
      // Who is drawn whole this picture: the MOST nearest of those within NEAR, by where they were last seen (a dense
      // crowd, as in the Skull's stands, has hundreds within NEAR: the rest are drawn far off, on their turn).
      // After a jump in time, or when the eye has moved far since the last picture (a new view), everybody is looked at
      // again at once: who is near, who is whole, where the rest are (else the nearest could stay far figures for a
      // hundred pictures, as they are looked at only now and then).
      // a turn of the eye by more than about 30 degrees is a new view too
      const turned = !!dir && (!lastDir || dir.x * lastDir[0] + dir.y * lastDir[1] + dir.z * lastDir[2] < 0.87);
      if (dir) lastDir = [dir.x, dir.y, dir.z];
      const moved = (!!eye && (!lastEye || Math.hypot(eye.x - lastEye[0], eye.y - lastEye[1], eye.z - lastEye[2]) > 12)) || turned;
      if (eye) lastEye = [eye.x, eye.y, eye.z];
      const fresh = jump || moved;
      if (fresh)
        for (let i = 0; i < ERRANDS.length; i++) {
          const e = ERRANDS[i];
          if (vis[i] !== outNow[i]) change(i, jump);
          if (!vis[i]) {
            dist[i] = Infinity;
            continue;
          }
          const now = where(e, t, false);
          inside[i] = now.hidden ? 1 : 0;
          still[i] = now.step === null ? 1 : 0;
          dist[i] = now.hidden || !eye ? Infinity : seen(now.at, eye);
        }
      near.length = 0;
      for (let i = 0; i < ERRANDS.length; i++) if (dist[i] < NEAR) near.push(dist[i]);
      let cut = NEAR;
      // In a dense crowd (more than twice as many within NEAR as can be drawn whole) fewer are drawn whole: those
      // nearest, who fill the view anyway; the rest of the crowd costs a far figure each.
      if (near.length > MOST) {
        // everybody within 25 m (12.5 units) whole, at least DENSE and at most MOST
        let close = 0;
        for (const d of near) if (d < 12.5) close++;
        const most = near.length > MOST * 2 ? Math.max(DENSE, Math.min(CROWD, close)) : MOST;
        cut = kth(near, most - 1) + 1e-9;
      }
      for (let i = 0; i < ERRANDS.length; i++) {
        const e = ERRANDS[i];
        if (vis[i] !== outNow[i]) change(i, jump);
        if (jump) inside[i] = 0;
        if (!vis[i]) {
          if (shown[i]) far.hide(i, slot[i], e.who.calling), (shown[i] = false);
          dist[i] = Infinity;
          continue;
        }
        // Those drawn whole move every picture, the rest within 16 units every second picture; farther off by turns:
        // within 60 units a quarter of them each picture, to 150 an eighth, to 400 a sixteenth, beyond (a few pixels) a
        // thirty-second.
        const whole = dist[i] <= cut;
        // who sits or stands still is looked at a fifth as often
        const every = whole || fresh ? 1 : (dist[i] < 16 ? 2 : dist[i] < 60 ? 4 : dist[i] < 150 ? 8 : dist[i] < 400 ? 16 : 32) * (still[i] ? 5 : 1);
        if (every > 1 && (i + frame) % every && shown[i]) {
          out++;
          continue;
        }
        // Who is inside their door is looked at again only now and then (they stay in a while).
        if (inside[i] && !fresh && (i + frame) % 16) continue;
        const now = where(e, t, false);
        // Inside their door for a while: not drawn.
        inside[i] = now.hidden ? 1 : 0;
        still[i] = now.step === null ? 1 : 0;
        if (now.hidden) {
          if (shown[i]) far.hide(i, slot[i], e.who.calling), (shown[i] = false);
          dist[i] = Infinity;
          continue;
        }
        out++;
        const d = eye ? seen(now.at, eye) : Infinity;
        dist[i] = d;
        if (d <= cut && d < NEAR) {
          order.push({ i, d });
          if (shown[i]) far.hide(i, slot[i], e.who.calling), (shown[i] = false);
        } else {
          far.place(i, slot[i], e.who, now.at, now.face, now.step, !!now.seated, now.load);
          shown[i] = true;
        }
      }
      order.sort((a, b) => a.d - b.d);
      last.whole.length = 0;
      order.forEach(({ i }, k) => {
        const e = ERRANDS[i];
        const now = where(e, t, k < MOST);
        if (hush && sky && now.step === null) {
          const toSky = Math.atan2(sky[0] - now.at[0], sky[2] - now.at[2]);
          if (now.seated) {
            // who sits stays sitting and turns the head up to it, as far as a neck turns
            const d = Math.atan2(Math.sin(toSky - now.face), Math.cos(toSky - now.face));
            now.turn = Math.max(-1.1, Math.min(1.1, d));
          } else {
            now.pose = act(i % 3 ? "stand" : "point", t);
            now.face = toSky;
          }
        }
        if (k < MOST) folk.add(e.who, { at: now.at, face: now.face, pose: now.pose, t, load: now.load, one: now.one, talks: now.talks, turn: now.turn }), last.whole.push({ i, hip: now.pose.hip[2] });
        else far.add(e.who, now.at, now.face, now.step, !!now.seated, now.load);
      });
    }
    const t1 = performance.now();
    beasts.tick(t, hour, eye);
    const t2 = performance.now();
    machines.tick(t, hour, beasts.loops.wyrm, WAVE.windT);
    last.parts = { people: +(t1 - t0).toFixed(2), creatures: +(t2 - t1).toFixed(2), machines: +(performance.now() - t2).toFixed(2) };
    const riders: { who: Look; at: [number, number, number]; face: number; pose: Pose; load?: Load }[] = [...beasts.riders, ...machines.riders];
    if (DROP && drop) {
      const n = dropAt(DROP, t);
      drop.tick(DROP, n, t);
      riders.push({ who: DROP.who, at: n.rider.at, face: n.rider.face, pose: n.rider.pose, load: n.rider.load });
    }
    // Riders on creatures, swings and skiffs are people too, drawn whole near the eye.
    for (const r of riders) {
      const d = eye ? Math.hypot(r.at[0] - eye.x, r.at[1] - eye.y, r.at[2] - eye.z) : Infinity;
      if (d < NEAR && folk.many < MOST) folk.add(r.who, { at: r.at, face: r.face, pose: r.pose, t, up: true, load: r.load ?? null, one: true });
      else far.add(r.who, r.at, r.face, null, r.pose.hip[2] < 0.7, r.load ?? null);
    }
    folk.end();
    far.end();
    last.out = out;
    last.near = Math.min(order.length, MOST);
    last.far = out - last.near;
    last.ms = performance.now() - t0;
  };
  const person: LifeDrawn["person"] = (o, d, far) => {
    let [best, at, wide] = [-1, 0, Infinity];
    for (let i = 0; i < ERRANDS.length; i++) {
      // where they were last looked at (three times as far when out of view): only who is about there is worked out
      if (!vis[i] || dist[i] > far + 20) continue;
      const n = where(ERRANDS[i], lastT, false);
      if (n.hidden) continue;
      const [x, y, z] = [n.at[0] - o.x, n.at[1] + (n.seated ? 0.35 : 0.5) - o.y, n.at[2] - o.z];
      const along = x * d.x + y * d.y + z * d.z;
      if (along < 0.5 || along > far) continue;
      const off = Math.sqrt(Math.max(0, x * x + y * y + z * z - along * along));
      // a body, and a little more far off, where it is only a few pixels
      if (off > 0.45 + along * 0.004 || off + along * 0.02 > wide) continue;
      [best, at, wide] = [i, along, off + along * 0.02];
    }
    return best < 0 ? null : { words: wordsOf(ERRANDS[best], lastT), far: at };
  };
  const named: LifeDrawn["near"] = (o, far) =>
    ERRANDS.flatMap((e, i) => {
      if (!vis[i] || dist[i] > far + 20) return [];
      const over = (): [number, number, number] | null => {
        const n = where(e, lastT, false);
        return n.hidden ? null : [n.at[0], n.at[1] + (n.seated ? 0.8 : 1.15), n.at[2]];
      };
      const at = over();
      const name = at && Math.hypot(at[0] - o.x, at[1] - o.y, at[2] - o.z) < far ? nameOf(e) : undefined;
      return name ? [{ key: `out ${i}`, name, words: wordsOf(e, lastT), over }] : [];
    });
  return {
    group,
    tick,
    person,
    near: named,
    hour: (h) => void h,
    took,
    last,
    get sparks() {
      return burning.sparks;
    },
    burn: () => burning.start(tNow),
    burning,
    ready: peopleReady,
  };
}
export { ERRANDS, CITIZENS, where, isOut } from "./errands";
