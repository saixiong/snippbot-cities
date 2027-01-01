/**
 * The checks of the rooms, as pure functions over the same data the drawing uses. Each returns the faults it finds as
 * short lines; none means it holds. The tests run them on every home and on a planted fault of each kind.
 */
import { cos, sin } from "../base";
import type { HomeShape, HomeSpec } from "./kinds";
import { great, streetOf } from "./kinds";
import { CATALOG, CENTRE_FROM, cornersOf, overlap, type Plan } from "./layout";
import type { Scene } from "./people";
import { moving } from "./walk";
import { area, depth, floorY, LEAST, middle } from "./shape";

/** Every building opens on every level: each floor has room to stand, a room planned in it, and a way to the next. */
export function opens(s: HomeSpec, sh: HomeShape, plan: Plan): string[] {
  const out: string[] = [];
  if (!sh.floors.length) return [`${s.id}: no floor`];
  if (!sh.doors.length) out.push(`${s.id}: no door`);
  if (plan.rooms.length !== sh.floors.length) out.push(`${s.id}: ${sh.floors.length} floors but ${plan.rooms.length} rooms`);
  for (const f of sh.floors) {
    if (f.pts.length < 3 || area(f.pts) < 1.15) out.push(`${s.id} floor ${f.n}: too small (${area(f.pts).toFixed(2)})`);
    if (f.h < LEAST && !f.open) out.push(`${s.id} floor ${f.n}: too low (${f.h.toFixed(2)})`);
    if (![f.y, f.h, ...f.pts.flat()].every(Number.isFinite)) out.push(`${s.id} floor ${f.n}: not a number`);
  }
  for (let i = 1; i < sh.floors.length; i++) {
    const [a, b] = [sh.floors[i - 1], sh.floors[i]];
    if (b.y < a.y + a.h - 0.01) out.push(`${s.id}: floor ${i} starts inside floor ${i - 1}`);
    if (great(s) || s.build === "skull") continue;
    const up = plan.rooms[i - 1]?.stairs.find((q) => q.to === i);
    if (!up) out.push(`${s.id}: no stair from floor ${i - 1} to ${i}`);
    else if (depth(a.pts, up.x, up.z) < 0.2 || depth(b.pts, up.x, up.z) < 0.2) out.push(`${s.id}: stair ${i - 1}-${i} not inside both floors`);
  }
  for (const d of sh.doors) if (!sh.floors[d.floor]) out.push(`${s.id}: door to no floor`);
  return out;
}

/** Two or more people on every floor at every hour, each doing something with a thing that is there; a floor not in use says why. */
export function peopled(s: HomeSpec, scene: Scene, hour: number, plan?: Plan): string[] {
  const out: string[] = [];
  for (const r of scene.rooms) {
    const here = scene.placed.filter((p) => p.floor === r.floor);
    if (here.length < 2) out.push(`${s.id} floor ${r.floor} at ${hour}: ${here.length} there`);
    if (!r.use && !r.why) out.push(`${s.id} floor ${r.floor} at ${hour}: not in use with no reason`);
    // Each with a thing that is there (who sleeps on the floor has the blanket drawn under them).
    const busy = here.filter((p) => (p.item && (!plan || plan.rooms[r.floor]?.items.some((it) => it.key === p.item))) || p.act === "lie").length;
    if (busy < 2) out.push(`${s.id} floor ${r.floor} at ${hour}: only ${busy} doing something with a thing there`);
  }
  return out;
}

/** Nobody stands in furniture or in a wall: inside the outline, off every thing's foot (but the one they use), apart. */
export function standing(s: HomeSpec, sh: HomeShape, plan: Plan, scene: Scene): string[] {
  const out: string[] = [];
  for (const p of scene.placed) {
    const f = sh.floors[p.floor];
    const room = plan.rooms[p.floor];
    const d = depth(f.pts, p.x, p.z);
    if (d < 0.1) out.push(`${s.id} ${p.person.name} on floor ${p.floor}: in the wall (${d.toFixed(2)})`);
    const me: [number, number][] = [[p.x - 0.08, p.z - 0.08], [p.x + 0.08, p.z - 0.08], [p.x + 0.08, p.z + 0.08], [p.x - 0.08, p.z + 0.08]];
    for (const it of room.items) {
      if (it.key === p.item || CATALOG[it.name]?.flat || it.rest === "ceiling") continue;
      // Who sits at a table sits on the stool by it, with their knees under the table top: that is no fault.
      if ((p.seat > 0 || p.act === "lie") && /table|bench|bed|cot|tier|benches|stage/.test(it.name)) continue;
      // nor are things lower than the seat under the knees of who sits
      if (p.seat > 0 && it.y + it.h < p.y + p.seat + 0.05) continue;
      if (overlap(me, cornersOf(it))) out.push(`${s.id} ${p.person.name} on floor ${p.floor}: in ${it.key}`);
    }
    for (const o of scene.placed)
      if (o !== p && o.floor === p.floor && !(o.act === "lie" && p.act === "lie" && Math.hypot(o.x - p.x, o.z - p.z) >= 0.2) && Math.hypot(o.x - p.x, o.z - p.z) < 0.3 && Math.abs(o.y - p.y) < 0.5) out.push(`${s.id} ${p.person.name}: in ${o.person.name}`);
    for (const q of room.stairs) if (Math.hypot(p.x - q.x, p.z - q.z) < q.r) out.push(`${s.id} ${p.person.name}: on the stair well`);
  }
  return out;
}

/** Nobody walks through a thing or a wall: who goes about the room (walk.ts) is looked at every second for a minute. */
export function walking(s: HomeSpec, sh: HomeShape, plan: Plan, scene: Scene): string[] {
  const out: string[] = [];
  for (const p of scene.placed) {
    const f = sh.floors[p.floor];
    const room = plan.rooms[p.floor];
    const others = scene.placed.filter((o) => o.floor === p.floor);
    for (let t = 0; t < 60; t += 1) {
      const m = moving(p, room, others, t);
      if (m.stride === null) continue;
      if (depth(f.pts, m.x, m.z) < 0.08) {
        out.push(`${s.id} ${p.person.name} walks through the wall of floor ${p.floor}`);
        break;
      }
      const me: [number, number][] = [[m.x - 0.06, m.z - 0.06], [m.x + 0.06, m.z - 0.06], [m.x + 0.06, m.z + 0.06], [m.x - 0.06, m.z + 0.06]];
      const hit = room.items.find((it) => !CATALOG[it.name]?.flat && it.rest !== "ceiling" && overlap(me, cornersOf(it)));
      if (hit) {
        out.push(`${s.id} ${p.person.name} walks through ${hit.key}`);
        break;
      }
    }
  }
  return out;
}

/** Everything rests on something: on the floor (wedged where it slopes), against a wall, or from the ceiling. */
export function resting(s: HomeSpec, sh: HomeShape, plan: Plan): string[] {
  const out: string[] = [];
  for (const room of plan.rooms) {
    const f = sh.floors[room.floor];
    for (const it of room.items) {
      const feet = cornersOf(it).map(([x, z]) => floorY(f, x, z));
      const hi = Math.max(...feet);
      if (cornersOf(it).some(([x, z]) => depth(f.pts, x, z) < -0.03)) out.push(`${s.id} ${it.key}: through the wall`);
      if (it.rest === "floor" || it.rest === "wall") {
        if (Math.abs(it.y - hi) > 0.02) out.push(`${s.id} ${it.key}: ${(it.y - hi).toFixed(2)} off the floor`);
        if (hi - Math.min(...feet) > 0.008 && it.wedge < hi - Math.min(...feet) - 0.005) out.push(`${s.id} ${it.key}: not wedged on a slope`);
      }
      if (it.rest === "wall") {
        // its back is against one side of the outline
        const [c, sn] = [cos(it.face), sin(it.face)];
        const bx = it.x - (it.d / 2) * sn;
        const bz = it.z - (it.d / 2) * c;
        if (depth(f.pts, bx, bz) > 0.12) out.push(`${s.id} ${it.key}: not against a wall`);
      }
      if (it.rest === "ceiling" && Math.abs(it.y + it.h - (floorY(f, it.x, it.z) + f.h)) > 0.03 && !f.open) out.push(`${s.id} ${it.key}: not hung from the ceiling`);
      if (it.rest === "ceiling" && f.open) out.push(`${s.id} ${it.key}: hung from the sky`);
      if (it.y + it.h > floorY(f, it.x, it.z) + f.h + 0.05 && !f.open) out.push(`${s.id} ${it.key}: through the ceiling`);
    }
  }
  return out;
}

/**
 * No bare box (review 10): every floor of a home or place holds three things or more, and one to every sixteen of its
 * floor (rugs, lamps and screens don't count). The great tents and the Skull are halls and squares, held to their crowds.
 */
export function furnished(s: HomeSpec, sh: HomeShape, plan: Plan): string[] {
  if (great(s) || s.build === "skull") return [];
  const out: string[] = [];
  for (const r of plan.rooms) {
    const n = r.items.filter((i) => !/^(rug|lamp|screen)$/.test(i.name)).length;
    const a = area(sh.floors[r.floor].pts);
    if (n < 3 || n < a / 16) out.push(`${s.id} floor ${r.floor} (${r.role}): ${n} things on ${a.toFixed(0)}`);
  }
  return out;
}

/** A big room's middle is never empty (review 15): something stands on the floor near the middle of it. */
export function centred(s: HomeSpec, sh: HomeShape, plan: Plan): string[] {
  if (great(s) || s.build === "skull") return [];
  const out: string[] = [];
  for (const r of plan.rooms) {
    const f = sh.floors[r.floor];
    const a = area(f.pts);
    if (a <= CENTRE_FROM || r.bays.length > 1) continue;
    const [mx, mz] = middle(f.pts);
    const near = Math.sqrt(a) * 0.3;
    const any = r.items.some((i) => i.rest === "floor" && !CATALOG[i.name]?.flat && Math.hypot(i.x - mx, i.z - mz) < near) || r.stairs.some((q) => Math.hypot(q.x - mx, q.z - mz) < near);
    if (!any) out.push(`${s.id} floor ${r.floor} (${r.role}, ${a.toFixed(0)}): nothing in the middle`);
  }
  return out;
}

/** How unlike two colours are, 0 to 3 (the sum of the red, green and blue steps). */
export const unlikeColours = (a: string, b: string) => [0, 2, 4].reduce((t, i) => t + Math.abs(parseInt(a.slice(1 + i, 3 + i), 16) - parseInt(b.slice(1 + i, 3 + i), 16)) / 255, 0);

/** No two homes of a street have the same room twice. */
export function unlike(homes: readonly HomeSpec[], planOf: (s: HomeSpec) => Plan): string[] {
  const out: string[] = [];
  const seen = new Map<string, string>();
  for (const h of homes) {
    const st = streetOf(h);
    for (const r of planOf(h).rooms) {
      if (!r.items.length) continue;
      const k = `${st}|${r.sign}`;
      const was = seen.get(k);
      if (was && was !== h.id) out.push(`${h.id} floor ${r.floor} repeats a room of ${was} on ${st}`);
      else seen.set(k, h.id);
    }
  }
  return out;
}
