/**
 * What must hold inside every home and place. Pure sums over the numbers of `plan.ts` and `people.ts`, so a test can
 * hand them a planted fault and see it caught.
 *
 *   openFaults    every floor is there and can be reached: a way up between each two floors, holes where they arrive,
 *                 and every spot of use joined to the way in on the floor's walking grid
 *   peopleFaults  people on every floor in use, at the hour asked; a room empty only when it is closed, with its sign
 *   standFaults   nobody stands in furniture, in a wall, over a hole or in another person
 *   restFaults    every thing rests on the floor, against the wall, or hangs from a ceiling above the heads
 *   streetFaults  no two homes of one street have the same room
 *   stairFaults   no way up stands in front of a window or crosses a door
 *   fullFaults    no bare floor: a thing to every ten of floor, and a wide room has a group in its middle
 *   bareFaults    no bare round of floor over 3 m across
 *   hallFaults    a home's hall in the evening has its people together: one to about nine of floor, 2 to 8
 */
import { areaOf, BARE, DEFS, emptiest, depthIn, entries, floorAt, grid, hallWant, inTheWay, polarOf, stairCrosses, wallAt, WIDE, type Inside, type Room } from "./plan";
export { areaOf, BARE, emptiest, hallWant, WIDE };
import { placeAt, type Placed } from "./people";

export const HOURS = [8, 20, 3];
export const openFaults = (s: Inside): string[] => {
  const out: string[] = [];
  if (s.rooms.length !== s.shape.floors.length) out.push(`${s.id}: ${s.rooms.length} rooms for ${s.shape.floors.length} floors`);
  for (const r of s.rooms) {
    const least = Math.min(...r.R);
    if (!(least > (r.core > 0 ? r.core + 0.5 : 0.55))) out.push(`${s.id} floor ${r.i}: too narrow to stand in (${least.toFixed(2)})`);
    if (r.R.some((x) => !Number.isFinite(x))) out.push(`${s.id} floor ${r.i}: an outline that is no number`);
  }
  for (let i = 0; i + 1 < s.rooms.length; i++)
    if (!s.stairs.some((st) => st.from === i && st.to === i + 1)) out.push(`${s.id}: no way up from floor ${i} to ${i + 1}`);
  for (const st of s.stairs) {
    const [a, b] = [s.rooms[st.from], s.rooms[st.to]];
    if (!a || !b) continue;
    if (st.kind !== "wall" && depthIn(a, st.x, st.z) < -0.05 && a.core === 0) out.push(`${s.id}: the way up from ${st.from} stands outside its floor`);
    if (st.kind !== "wall" && !b.keep.some((k) => k.why === "hole" && Math.hypot(k.x - st.x, k.z - st.z) < 0.05) && b.core === 0) out.push(`${s.id}: no hole in floor ${st.to} where the way up arrives`);
  }
  // every spot of use joined to where one comes in
  for (const r of s.rooms) {
    if (r.closed) continue;
    const g = grid(r);
    const ways = entries({ stairs: s.stairs, door: s.shape.door }, r).map(([x, z]) => g.near(x, z, 0.8)).filter((p) => p >= 0);
    if (!ways.length) {
      out.push(`${s.id} floor ${r.i}: no free floor where one comes in`);
      continue;
    }
    for (const t of r.things)
      if (DEFS[t.kind]?.posts && !r.posts.some((p) => p.at === t.key)) out.push(`${s.id} floor ${r.i}: nobody can get to the ${t.kind}`);
    for (const p of r.posts) {
      if (p.on) continue;
      const k = g.near(p.x, p.z, 0.5);
      if (k < 0 || !ways.includes(k)) out.push(`${s.id} floor ${r.i}: ${p.act} at ${p.at ?? "a free spot"} cannot be reached`);
    }
  }
  return out;
};

export const peopleFaults = (s: Inside, placed: Placed[], hour: number): string[] => {
  const out: string[] = [];
  // two or more on every floor, at every hour; and at least one of them doing something with a thing that is there
  for (const r of s.rooms) {
    const here = placed.filter((p) => p.room === r.i);
    if (r.closed && !s.stairs.some((st) => st.to === r.i)) out.push(`${s.id} floor ${r.i}: closed, but no grown-over way shows it`);
    if (here.length < 2) out.push(`${s.id} floor ${r.i} (${r.use}): ${here.length ? "only one" : "nobody"} at ${hour}`);
    else if (!here.some((p) => p.at && r.things.some((t) => t.key === p.at))) out.push(`${s.id} floor ${r.i} (${r.use}): nobody uses a thing at ${hour}`);
  }
  return out;
};

export const standFaults = (s: Inside, placed: Placed[]): string[] => {
  const out: string[] = [];
  for (const p of placed) {
    const r = s.rooms[p.room];
    const name = `${s.id} floor ${r.i}: ${p.folk.name} (${p.act})`;
    const lying = p.act === "lie";
    const ends: [number, number][] = lying
      ? [[p.x + Math.sin(p.turn) * 0.42, p.z + Math.cos(p.turn) * 0.42], [p.x - Math.sin(p.turn) * 0.42, p.z - Math.cos(p.turn) * 0.42]]
      : [[p.x, p.z]];
    for (const [x, z] of ends) if (depthIn(r, x, z) < (lying ? 0.02 : 0.1)) out.push(`${name} stands in the wall or over the core`);
    for (const k of r.keep) if ((k.why === "hole" || k.why === "stair") && Math.hypot(k.x - p.x, k.z - p.z) < k.r * 0.8) out.push(`${name} stands on the way up or over its hole`);
    for (const t of r.things) {
      if (!inTheWay(t) || t.key === p.at) continue;
      for (const [x, z] of ends) if (Math.hypot(t.x - x, t.z - z) < t.r + (lying ? 0.05 : 0.1)) out.push(`${name} stands in ${t.kind}`);
    }
    for (const q of placed) if (q !== p && q.room === p.room && Math.hypot(q.x - p.x, q.z - p.z) < 0.28) out.push(`${name} stands in ${q.folk.name}`);
  }
  return [...new Set(out)];
};

export const restFaults = (s: Inside): string[] => {
  const out: string[] = [];
  if (!s.shape.held.length) out.push(`${s.id}: nothing holds it up`);
  for (const r of s.rooms)
    for (const t of r.things) {
      const def = DEFS[t.kind];
      const name = `${s.id} floor ${r.i}: ${t.kind}`;
      if (t.rest === "hang") {
        if (r.kind === "terrace" || r.kind === "open") out.push(`${name} hangs under the open sky from nothing`);
        if (Math.abs(t.y - (r.y + r.h - 0.05)) > 0.02) out.push(`${name} does not hang from the ceiling`);
        if (t.y - t.h < r.y + 0.95 && depthIn(r, t.x, t.z) > 0.6) out.push(`${name} hangs where heads go`);
        continue;
      }
      const ground = floorAt(r, t.x, t.z);
      if (Math.abs(t.y - ground) > 0.01) out.push(`${name} floats ${(t.y - ground).toFixed(2)} off the floor`);
      const d = depthIn(r, t.x, t.z);
      if (d < 0) out.push(`${name} stands outside the floor`);
      for (const k of r.keep) if (k.why === "hole" && Math.hypot(k.x - t.x, k.z - t.z) < k.r - 0.2) out.push(`${name} stands over a hole`);
      if (t.rest === "wall") {
        const { d: dd, t: tt } = polarOf(r, t.x, t.z);
        if (wallAt(r, tt) - dd - t.r > 0.25) out.push(`${name} should stand against the wall`);
      }
      if (!def) out.push(`${name}: no such thing`);
    }
  return out;
};

/** No way up crosses a window or a door of the floors it joins: no step hangs in front of an open hole. */
export const stairFaults = (s: Inside): string[] =>
  s.stairs.flatMap((st) =>
    stairCrosses(st, s.rooms[st.from], s.rooms[st.to]).map(
      (h) => `${s.id}: the ${st.kind} stair from floor ${st.from} crosses a ${h.door ? "door" : "window"} at ${h.y0.toFixed(1)} to ${h.y1.toFixed(1)}`,
    ),
  );

/** What counts as furniture: what stands on the floor and is more than a rug, a light or a hanging. */
const FLAT = new Set(["mat", "hanging", "beetles", "glimrun", "cords", "fishhole"]);
export const furniture = (r: Room) => r.things.filter((t) => t.rest !== "hang" && t.r > 0 && !FLAT.has(t.kind) && !t.outside);
export const fullFaults = (s: Inside): string[] => {
  const out: string[] = [];
  for (const r of s.rooms) {
    if (r.closed || r.kind === "terrace" || r.kind === "open") continue;
    const a = areaOf(r);
    const n = furniture(r).length;
    if (n < Math.max(2, a / 10)) out.push(`${s.id} floor ${r.i} (${r.use}): ${n} things on ${a.toFixed(0)} of floor`);
    if (a >= WIDE) {
      // three things or more that stand free, away from the wall, near one another: a group in the room
      // standing free: a step and more from the wall (and in a gallery from the core's rail), not set against it
      // (a mat with its cushions is a group, though a mat alone is no furniture)
      // (a gallery round an open core is a ring a few steps wide: there, not touching the wall or the rail)
      const free = r.things.filter((t) => t.rest === "floor" && t.r > 0 && !t.outside && depthIn(r, t.x, t.z) > t.r + (r.core > 0 ? 0.08 : 0.25));
      // or one great thing in its middle that is the room's purpose: a pool's basin, a stage, a long table
      const group = free.some((t) => t.r >= 0.85 || free.filter((u) => Math.hypot(u.x - t.x, u.z - t.z) < 1.6).length >= 3);
      if (!group) out.push(`${s.id} floor ${r.i} (${r.use}): ${a.toFixed(0)} of floor and nothing stands together in its middle`);
    }
  }
  return out;
};
export const bareFaults = (s: Inside): string[] => {
  const out: string[] = [];
  for (const r of s.rooms) {
    if (r.closed || r.kind === "terrace" || r.kind === "open") continue;
    const e = emptiest(r);
    if (e.r * 2 > BARE) out.push(`${s.id} floor ${r.i} (${r.use}): a bare round ${(e.r * 2).toFixed(1)} m across at ${(e.x - r.mx).toFixed(1)},${(e.z - r.mz).toFixed(1)}`);
  }
  return out;
};
/** In the evening a home's hall holds its people: at supper, at music, mending, children at play. */
export const EVENING = 20;
export const hallFaults = (s: Inside, placed: Placed[], hour = EVENING): string[] => {
  if (!s.kindred) return [];
  const out: string[] = [];
  for (const r of s.rooms) {
    if (r.use !== "hall" || r.closed) continue;
    const here = placed.filter((p) => p.room === r.i);
    const want = hallWant(r);
    if (here.length < want) out.push(`${s.id} floor ${r.i} (hall, ${areaOf(r).toFixed(0)} of floor): ${here.length} at ${hour}, ${want} wanted`);
    if (here.length > 8 + 2) out.push(`${s.id} floor ${r.i} (hall): ${here.length} at ${hour}, more than it holds`);
    // each at supper, music, mending, play or talk: one at most only standing about, and half with a thing
    const using = here.filter((p) => p.at && r.things.some((t) => t.key === p.at)).length;
    const idle = here.filter((p) => p.act === "stand").length;
    if (idle > 1 || using < here.length / 2) out.push(`${s.id} floor ${r.i} (hall): ${using} of ${here.length} with a thing, ${idle} only standing at ${hour}`);
  }
  return out;
};

/** No two homes of one street with the same room. */
export const streetFaults = (all: Inside[]): string[] => {
  const seen = new Map<string, string>();
  const out: string[] = [];
  for (const s of all) {
    if (!s.kindred) continue;
    for (const r of s.rooms) {
      const k = `${s.street}|${r.plan}`;
      const had = seen.get(k);
      if (had && had !== s.id) out.push(`${s.street}: ${had} and ${s.id} have the same ${r.use}`);
      else if (!had) seen.set(k, s.id);
    }
  }
  return out;
};

/** Everything for one building, at the three hours. */
export const faultsOf = (s: Inside): string[] => {
  const out = [...openFaults(s), ...restFaults(s), ...stairFaults(s), ...fullFaults(s), ...bareFaults(s), ...hallFaults(s, placeAt(s, EVENING))];
  for (const h of HOURS) {
    const p = placeAt(s, h);
    out.push(...peopleFaults(s, p, h), ...standFaults(s, p));
  }
  return out;
};
