/**
 * A view of a picked home, or of a place, that sees it: today's view wherever it is clear, else the nearest clear
 * one. Clear: the eye out in the open (not in rock, a hide or its tent, the Skull or a bone, with a little room round
 * it), and fewer than 4 of 9 lines from the eye to points round the door meeting any of those before it (in the last
 * three units of a line, at the home itself, only masts and bones count: a home stands on or in its rock). Not clear:
 * other turns and tilts round the same aim first, in small steps from today's, then nearer than what stands in the way,
 * then from above; if none is clear, the first whose eye is in the open. Worked out once per home and kept. The rig puts
 * the eye at aim + far * (sin yaw cos pitch, sin pitch, cos yaw cos pitch) (rooms/move.ts).
 */
import { cos, lerp3, sin, type P3 } from "./base";
import { toRock } from "./plan";
import { BRIDGES, deck, inSkins, TENTS, toSkull, toWire, type Bridge } from "./ropes";
import { BONE_LINES, LIVED, spursOf } from "./strewn";
import { TOWNS } from "./tents";
import { HOMES, type HomeSpec } from "./homes";
import type { HomeShape } from "./rooms/kinds";
import { gableCabins, sizeOf, viewOf, type View } from "./rooms/move";
import { shapeOf, toWorld } from "./rooms/shape";
import bakedText from "./baked-views.json?raw";

/**
 * What else is drawn and stands in the way: every other home and stall and the tent towns' tents as upright
 * cylinders of their size, every bridge's deck as a chain of segments as wide as it is, and the strewn bones as thick
 * lines (`round`), on a grid of 40, built once. A bridge's `under` and `over` are how far it reaches below and above its
 * deck: a hide tunnel, a covered bridge's roof, a stone arch's foot and a boat's hull are more than planks and rails.
 */
interface Thing { id: string; x: number; z: number; r: number; lo: number; hi: number; a?: P3; b?: P3; round?: boolean; under?: number; over?: number; roofed?: boolean }
/** A bridge's half width, and how far it reaches under and over its deck at `t` (spans.ts, by its kind). */
export const bulk = (b: Bridge, t: number): { r: number; under: number; over: number } => {
  const w = b.wide / 2;
  if (b.kind === "hide") return { r: w + 0.6, under: 0.6, over: 0.85 + (w + 0.55) * 1.05 };
  if (b.kind === "covered") return { r: w + 0.6, under: 0.6, over: 3.6 };
  if (b.kind === "arch") return { r: w, under: 1.1 + 4.4 * (2 * t - 1) ** 2, over: 1.3 }; // its stones lean with the deck, so they reach deeper than they are long
  if (b.kind === "boat") return { r: w + 0.5, under: 1.4, over: 1.3 };
  return { r: Math.max(0.8, w), under: 0.6, over: 1.3 };
};
let grid: Map<string, Thing[]> | null = null;
/** the homes and stalls among them, by id (a place or a stop is far wider than a mast before it) */
const bodies = new Map<string, Thing>();
const CELL = 40;
const cellOf = (x: number, z: number) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
const things = () => {
  if (grid) return grid;
  const g = new Map<string, Thing[]>();
  // the eye keeps a stride of 2 from everything, so the cells a stride round a thing hold it too
  const put = (t: Thing, ax: number, az: number, bx: number, bz: number) => {
    const [x0, z0, x1, z1] = [ax - 2, az - 2, bx + 2, bz + 2];
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
      for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) g.set(`${i},${j}`, [...(g.get(`${i},${j}`) ?? []), t]);
  };
  for (const h of HOMES) {
    // a great tent is its hide and cloth, which inSkins asks; as a cylinder it would hold every stall under it
    if (h.id.startsWith("tent:")) continue;
    const sh = shapeOf(h);
    const z = sizeOf(sh);
    // lo and hi are the shape's own heights, from its frame
    // what reaches past the walls: a stall's awning and boards, a home's eaves and balcony
    const out = h.id.startsWith("stall:") ? 1.2 : 0.5;
    // A cabin is drawn from its doorstep, higher than its room: its roof runs from 0.9 to 2.3 over it (fronts.ts `cabin`).
    // Counted to a third of the way up the gable; above that it is a narrow ridge one sees past.
    const hi = h.build === "hung" && !h.place ? h.sill[1] + 1.4 : sh.frame.at[1] + z.hi + 0.8;
    const t: Thing = { id: h.id, x: z.mid[0], z: z.mid[2], r: z.r + out, lo: sh.frame.at[1] + z.lo, hi };
    if (/^(home|stall):/.test(h.id)) bodies.set(h.id, t);
    put(t, t.x - t.r, t.z - t.r, t.x + t.r, t.z + t.r);
  }
  // the small tents of the tent towns on the hides (rules' tents.ts), which aren't homes (a stall seen into one)
  for (const town of TOWNS)
    for (const x of town.tents) {
      const t: Thing = { id: x.id, x: x.x, z: x.z, r: Math.hypot(x.w, x.d) / 2, lo: x.y, hi: x.y + x.h };
      put(t, t.x - t.r, t.z - t.r, t.x + t.r, t.z + t.r);
    }
  for (const b of BRIDGES) {
    const n = 12;
    for (let i = 0; i < n; i++) {
      const [a, c] = [deck(b, i / n), deck(b, (i + 1) / n)];
      const t: Thing = { id: b.id, x: 0, z: 0, lo: 0, hi: 0, a, b: c, ...bulk(b, (i + 0.5) / n), roofed: b.kind === "hide" || b.kind === "covered" };
      put(t, Math.min(a[0], c[0]) - t.r, Math.min(a[2], c[2]) - t.r, Math.max(a[0], c[0]) + t.r, Math.max(a[2], c[2]) + t.r);
    }
  }
  // the great tents' masts, 0.55 in radius at the foot (cloth.ts): a stall's view had one in its middle
  const masts = TENTS.flatMap((t) => t.poles.map((p) => ({ id: p.id, a: p.foot, b: p.top, r: 0.55 })));
  // a great vertebra's blade and wings, each in four pieces as it tapers
  const spurs = LIVED.flatMap((l) => spursOf(l).flatMap((q) => [0, 1, 2, 3].map((i) => ({ id: `bone:${l.id}`, a: lerp3(q.a, q.b, i / 4), b: lerp3(q.a, q.b, (i + 1) / 4), r: q.r[0] + ((q.r[1] - q.r[0]) * i) / 4 }))));
  for (const l of [...BONE_LINES, ...masts, ...spurs]) {
    const t: Thing = { id: l.id, x: 0, z: 0, r: l.r, lo: 0, hi: 0, a: l.a, b: l.b, round: true };
    put(t, Math.min(l.a[0], l.b[0]) - l.r, Math.min(l.a[2], l.b[2]) - l.r, Math.max(l.a[0], l.b[0]) + l.r, Math.max(l.a[2], l.b[2]) + l.r);
  }
  return (grid = g);
};
/**
 * Is the point in another home, a stall, a bone or a bridge's deck (not the home's own, nor the deck it hangs on; a
 * tunnel or a roof over that deck does stand in the way)? `slim`: only the bones and masts, whose shape here is the
 * drawn one or a little more: the wing bone's and the lower jaw's keep a flyer's room round them (strewn.ts `BONE_LINES`).
 */
export const inThings = (p: P3, room: number, self?: string, slim = false) => {
  for (const t of things().get(cellOf(p[0], p[2])) ?? []) {
    if (slim && !t.round) continue;
    if (t.id === self || (self && t.a && !t.roofed && self.includes(`${t.id}/`))) continue;
    if (t.a && t.b) {
      const [dx, dy, dz] = [t.b[0] - t.a[0], t.b[1] - t.a[1], t.b[2] - t.a[2]];
      const l2 = dx * dx + dy * dy + dz * dz || 1;
      const k = Math.max(0, Math.min(1, ((p[0] - t.a[0]) * dx + (p[1] - t.a[1]) * dy + (p[2] - t.a[2]) * dz) / l2));
      const [qx, qy, qz] = [t.a[0] + dx * k, t.a[1] + dy * k, t.a[2] + dz * k];
      if (t.round) {
        if (Math.hypot(p[0] - qx, p[1] - qy, p[2] - qz) < t.r + room) return true;
        continue;
      }
      // the planks and the rails, or the tunnel or roof over them: as wide as the bridge, from under its deck to its top
      if (Math.hypot(p[0] - qx, p[2] - qz) < t.r + room && p[1] > qy - t.under! - room && p[1] < qy + t.over! + room) return true;
    } else if (Math.hypot(p[0] - t.x, p[2] - t.z) < t.r + room && p[1] > t.lo - room && p[1] < t.hi + room) return true;
  }
  return false;
};
/** the ropes, guys, stays and poles: a line past them still sees; only the skeleton's bones (`guest …`) stand in the way */
export const thin = (id: string) => !id.startsWith("guest");
/** in something solid, with `room` round it; `skin` is the home's own hide and `self` the home, which don't count */
const solid = (p: P3, room: number, skin?: string, self?: string) =>
  toRock(p, room + 2).off < room || inSkins(p, room, skin) !== null || toSkull(p) < room || toWire(p, thin).off < room || inThings(p, room, self);
const eyeOf = (v: View): P3 => {
  const cp = cos(v.pitch);
  return [v.aim[0] + sin(v.yaw) * cp * v.far, v.aim[1] + sin(v.pitch) * v.far, v.aim[2] + cos(v.yaw) * cp * v.far];
};
/**
 * Does the line from a to b meet something solid before its last three units, or a mast or a bone before its last 0.7
 * (nearer than that it is part of the home's front: its own posts and poles)?
 * Walked by the distance to the nearest rock, the Skull and the bones (they are distances; open air takes a few steps).
 * The hides and the things drawn are no distances, only in or out, so they are asked every 0.8 of the way whatever the
 * step, and the masts and bones every 0.4 (a mast is 1.1 thick): a long step in open air went right over a hide tunnel
 * and a hollow bone (bridge-165's and bridge-294's cabins, called clear and not seen).
 */
const blockedLine = (a: P3, b: P3, skin?: string, self?: string, slim = false) => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const [dx, dy, dz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l];
  let open = 0;
  for (let i = 1; i * 0.4 < l - 0.7; i++) {
    const t = i * 0.4;
    const p: P3 = [a[0] + dx * t, a[1] + dy * t, a[2] + dz * t];
    // Only the slim things half way between two steps, the rest being round outlines wider than what is drawn; and only
    // they in the last three units, up to 0.7 before the door (a mast stood right before farthing's stall 2).
    if (slim || i % 2 || t >= l - 3) {
      if (inThings(p, 0.05, self, true) || toWire(p, thin).off < 0.05) return true;
      continue;
    }
    if (inSkins(p, 0.05, skin) || inThings(p, 0.05, self)) return true;
    if (t < open) continue;
    // the drawn rock stands out up to half a unit past the measured one
    const d = Math.min(toRock(p, 12).off - 0.5, toSkull(p), toWire(p, thin).off);
    if (d < 0.05) return true;
    open = t + d;
  }
  return false;
};
/** Does rock cover the aim itself, in those last three units: a home round the corner of its own rock? */
const covered = (e: P3, aim: P3, far: number) => {
  for (let q = 0.8; q < Math.min(3, far); q += 0.2) if (toRock(lerp3(aim, e, q / far), 5).off < 0) return true;
  return false;
};
/** How bad a view is: 0 clear; 4 when four of its lines are blocked or a mast stands before it; 19 when the eye is shut in. */
export function badness(v: View, wide: number, tall: number, skin?: string, self?: string): number {
  const e = eyeOf(v);
  // a stride of room round the eye (it stood within a stride of cloth)
  if (solid(e, 2, skin, self)) return 10 + 9;
  // what stands under a great tent is seen from under its cloth too: from outside, the cloth is all there is (R40's
  // stalls); a great tent itself is seen from outside, its cloth being the home
  if (skin && !self?.startsWith("tent:") && inSkins(e, -1)?.id !== skin) return 10 + 9;
  // the camera's right hand and up, for nine points across the front
  const [rx, rz] = [cos(v.yaw), -sin(v.yaw)];
  let n = 0;
  for (const i of [-1, 0, 1])
    for (const j of [-1, 0, 1]) {
      // round the door, as far as the front goes: points out to the sides of a home cut into a rock face are rock
      const [w, t] = [Math.min(wide * 0.3, 3), Math.min(tall * 0.3, 2)];
      const to: P3 = [v.aim[0] + rx * w * i, v.aim[1] + t * j, v.aim[2] + rz * w * i];
      if (blockedLine(e, to, skin, self)) n++;
      // past hope: the next lines can't make it clear
      if (n >= 4) return n;
    }
  // A mast right before a stall meets only one column of the nine, or stands beside the door before the rest of it: none
  // may meet a line to the door, or to five points across the home, nearer to each other than a mast is thick (R46:
  // farthing's stall 2).
  const own = self === undefined ? undefined : bodies.get(self);
  if (own) {
    const [y, side] = [(own.lo + own.hi) / 2, own.r * 0.25];
    const points: P3[] = [v.aim, ...[0, 1, -1, 2, -2].map((k): P3 => [own.x + rx * side * k, y, own.z + rz * side * k])];
    if (points.some((q) => blockedLine(e, q, skin, self, true))) return 4;
  }
  return 0;
}
/** The views to try, in order: today's, other turns and tilts round the aim, nearer, from above. */
function* tries(v: View): Generator<View> {
  yield v;
  const turns = [0.25, -0.25, 0.5, -0.5, 0.8, -0.8, 1.2, -1.2, 1.7, -1.7, 2.3, -2.3, Math.PI];
  for (const dp of [0, 0.2, 0.4]) for (const dy of dp ? [0, ...turns] : turns) yield { ...v, yaw: v.yaw + dy, pitch: v.pitch + dp };
  for (const k of [0.6, 0.4, 0.25])
    for (const dy of [0, 0.5, -0.5, 1.2, -1.2, Math.PI]) yield { ...v, far: Math.max(4, v.far * k), yaw: v.yaw + dy, pitch: v.pitch + 0.15 };
  for (const p of [0.9, 1.25]) for (const dy of [0, 1.6, -1.6, Math.PI]) yield { ...v, yaw: v.yaw + dy, pitch: p };
}
/** The clear view nearest to `v` (v itself when it is clear), for something `wide` across and `tall`. */
export function clearView(v: View, wide: number, tall: number, skin?: string, self?: string): View {
  let best = v;
  let worst = Infinity;
  for (const t of tries(v)) {
    const b = badness(t, wide, tall, skin, self);
    if (b === 0) return t;
    if (b < worst) [best, worst] = [t, b];
  }
  return best;
}
const kept = new Map<string, View>();
/** clearView, worked out once for each id and kept (the same view asked again is the same answer). */
export function clearViewOf(id: string, v: View, wide: number, tall: number, skin?: string): View {
  const key = `${id}|${v.aim.join(",")}|${v.far}|${v.yaw}|${v.pitch}`;
  let c = kept.get(key);
  if (!c) kept.set(key, (c = clearView(v, wide, tall, skin, id)));
  return c;
}

/** What `homeView` measures a home by: its width and height, and the hide it stands on. */
export const measureOf = (spec: HomeSpec, sh: HomeShape) => {
  const z = sizeOf(sh);
  return { wide: z.r * 2, tall: z.hi - z.lo, skin: spec.skin ?? undefined };
};
/**
 * The baked views (dev/zion-views-bake.ts): every home whose outside view isn't clear, with the view found for it; a
 * home not in it is clear as it is. `opened`: the homes the view found doesn't show. tests/zion-views.test.ts holds
 * both to a fresh run.
 */
interface Baked { views: Record<string, [number, number, number]>; opened: string[] }
let baked: Baked | null | undefined;
const bakedViews = () => (baked === undefined ? (baked = bakedText ? (JSON.parse(bakedText) as Baked) : null) : baked);
/** The outside view of a picked home: today's where it is clear, else the baked one (or worked out, if not baked). */
export function homeView(spec: HomeSpec, sh: HomeShape, v: View): View {
  const b = bakedViews() ?? (gableCabins.has(spec.id) ? (fresh ??= freshViews()) : null);
  if (b) {
    const f = b.views[spec.id];
    return f ? { ...v, far: f[0], yaw: f[1], pitch: f[2] } : v;
  }
  const m = measureOf(spec, sh);
  return clearViewOf(spec.id, v, m.wide, m.tall, m.skin);
}
/**
 * Is there no view from outside worth showing: none clear, the door round the corner of its own rock, or only the roof,
 * from steeply above?
 */
const unseen = (v: View, m: { wide: number; tall: number; skin?: string }, id: string) =>
  v.pitch > 0.85 || covered(eyeOf(v), v.aim, v.far) || badness(v, m.wide, m.tall, m.skin, id) > 0;
/**
 * What the bake writes: every home whose outside view isn't clear as it is, with the clear one found, rounded; and the
 * homes whose view found doesn't show them (`unseen`), which are opened when picked. A place, a stop, a bone or a great
 * tent keeps the view found: it is far bigger than what stands before it.
 */
export function freshViews(): Baked {
  const out: Baked = { views: {}, opened: [] };
  for (const h of HOMES) {
    const sh = shapeOf(h);
    if (buried(sh)) continue;
    // At Broken 83 the neighbouring canvas and the cliff hide the flap
    // even when the centre ray clears. Show the room on selection.
    if (h.id === "home:broken-83/3/f0" || h.id === "home:broken-83/5/f1") {
      out.opened.push(h.id);
      continue;
    }
    const v = viewOf(sh, "exterior");
    const m = measureOf(h, sh);
    // Try both gables before opening. A generic turn can put the deck
    // between the eye and the cabin again even with a clear ray to the door.
    if (gableCabins.has(h.id)) {
      if (!unseen(v, m, h.id)) continue;
      const other = { ...v, yaw: v.yaw - Math.PI };
      if (unseen(other, m, h.id)) out.opened.push(h.id);
      else out.views[h.id] = [other.far, other.yaw, other.pitch];
      continue;
    }
    const c = clearView(v, m.wide, m.tall, m.skin, h.id);
    // Rookeries have openings on opposite ends and blank sides. A clear ray can
    // still show only the side wall. Open when both ends project below half width.
    const sideOn = h.build === "rookery" && Math.abs(cos(c.yaw - sh.frame.yaw)) < 0.5;
    // On a stair the rear sliding doors face into the tower. A clear ray
    // from behind the entrance can still land on the back of the rock.
    const rear = h.build === "rookery" && h.id.includes(" stair ") && cos(c.yaw - sh.frame.yaw) < 0;
    if (/^(home|stall):/.test(h.id) && (sideOn || rear || unseen(c, m, h.id))) out.opened.push(h.id);
    else if (c !== v) out.views[h.id] = [+c.far.toFixed(4), +c.yaw.toFixed(5), +c.pitch.toFixed(5)];
  }
  return out;
}
/** Is a picked home opened at once: its door is behind rock, or the view found doesn't show it (baked, or worked out)? */
export const opened = (sh: HomeShape): boolean => buried(sh) || (bakedViews() ?? (fresh ??= freshViews())).opened.includes(sh.id);
let fresh: Baked | undefined;
/**
 * Is the home's door inside its rock (behind the drawn rock face)? No view from outside sees
 * it then, so a picked one is opened instead, its rock bored away as for any open home (broken-80/5/f0 and 92 more).
 */
export function buried(sh: HomeShape): boolean {
  const d = sh.doors[0]?.at;
  if (!d) return false;
  if (toRock(toWorld(sh.frame, [d[0], d[1] + 1.2, d[2]]), 5).off < 0) return true;
  // The walkable sill can be in air while the drawn door is behind stone.
  // Measure the hatch on bells and the recessed facades along the gallery
  // at their actual local depths (fronts.ts), without changing the room frame.
  const gallery = sh.id.startsWith("home:hesitation/");
  const stair = sh.id.includes(" stair ") && ["kettle", "carved", "nod", "leaner"].includes(sh.build);
  if (!gallery && !stair && !(sh.build === "bell" && sh.id.startsWith("home:"))) return false;
  const home = HOMES.find((h) => h.id === sh.id);
  if (!home) return false;
  const r = home.wide / 2;
  const back = home.back ?? 1.4;
  const z = sh.build === "bell" ? -(r + 0.8) + r * 0.95
    : sh.build === "kettle" ? -back - r * 0.75 + r * 0.82
    : -back - 0.75;
  // The drawn stone can project half a unit past its measured surface.
  return toRock(toWorld(sh.frame, [0, 1.2, z]), 5).off < (stair ? 0.5 : 0);
}
