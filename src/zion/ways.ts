/**
 * Where people can walk and creatures can perch, and where the air is free: what the lane `life` reads (agreed in
 * the city's design, "What the lanes read"). Numbers only, no drawing; the drawing in spans.ts and bones.ts uses
 * the same numbers (the stairs come from here).
 *
 * - TERRACES: the crown of every mass people can stand on (`walkable`), with `onTerrace` to test a point.
 * - WALKS: lines people walk along, each with its width: the stairs of each tower, the bridges, the street under the ribs,
 *   the wing bone's boardwalk and the jaw's planks. `pts` run from one end to the other at the height of the feet.
 * - PERCHES: where a phoenix or a dragon can land: the crowns of tall rocks.
 * - footing(p): the ground under a point, if any is within reach of the feet. free(p, room): no rock, skin, bone or cable
 *   within `room` of a point (for flyers, swings and skiffs).
 */
import { cos, curve, dice, far, lerp3, mix, sin, TAU, type P3 } from "./base";
import { tideAt } from "./air";
import { fromSkin, onSkin, ROCKS, SKINS } from "./plan";
import { BRIDGES, clear, deck, landings, walkable } from "./ropes";
import { edge, gap, home, MIDNIGHT, place, stairStart, type Body } from "./stone";
import { JAW_DECK, topAt, WING_BONE } from "./strewn";
import { RIBS } from "./guest";
import { BAKED, rocksKey } from "./bake";

export interface Terrace {
  id: string;
  rock: string;
  body: number;
  /** the height of the feet in its middle; the crown slopes a little, so use footing() for a point */
  y: number;
  at: P3;
  /** about how far out it reaches */
  r: number;
}
export type WalkKind = "stair" | "bridge" | "rib street" | "wing bone" | "jaw" | "gangway";
export interface Walk {
  id: string;
  kind: WalkKind;
  /** from one end to the other, at the height of the feet */
  pts: P3[];
  /** the width people walk on */
  wide: number;
  /** what it joins: rock ids (a stair joins a rock to itself) */
  ends: [string, string];
  /** the ground at its two ends where it is known: terrace ids (`rock/body`), `skin <id>` */
  on?: [string, string];
}
export interface Perch {
  id: string;
  at: P3;
  /** how much it can carry: a phoenix lands anywhere, a dragon needs room */
  size: "phoenix" | "dragon";
  rock: string;
}

export const TERRACES: Terrace[] = ROCKS.flatMap((k) =>
  k.bodies.flatMap((b, i) => (walkable(b) ? [{ id: `${k.id}/${i}`, rock: k.id, body: i, y: b.top, at: place(b, [0, b.top, 0]), r: b.r }] : [])),
);
const BODY = (t: Terrace): Body => ROCKS.find((k) => k.id === t.rock)!.bodies[t.body];

/** Is (x, z) on the crown of this terrace, and not under another mass of its tower? */
export const onTerrace = (t: Terrace, x: number, z: number) => {
  const b = BODY(t);
  const q = home(b, [x, b.top - 0.5, z]);
  if (q.r > edge(b, q.a, b.top - 0.5) * 0.92) return false;
  const k = ROCKS.find((r) => r.id === t.rock)!;
  return !k.bodies.some((m, i) => i !== t.body && m.lo > b.top - 1 && m.lo < b.top + 2.4 && home(m, [x, m.lo + 0.2, z]).r < edge(m, home(m, [x, m.lo + 0.2, z]).a, m.lo + 0.2));
};

/** How high one tread is (0.22 units, a person is about 0.85): walkers climb it step by step. */
export const RISE = 0.22;
/** One stair from terrace `under` up the face of mass `b` of tower `t`, or null if it can't stand there. */
const stairBetween = (t: (typeof ROCKS)[number], under: Body, b: Body, tag = ""): (Walk & { body: number }) | null => {
  const y0 = Math.max(under.top - 0.5, 10);
  const y1 = b.top - 0.15;
  if (y1 - y0 < 3) return null;
  // where its foot stands on the terrace below (stone.ts stairStart; audit A18)
  const a0 = stairStart(under, b, dice(b.seed + 3.3) * TAU);
  if (a0 === null) return null;
  const turn = Math.min(1.6, (y1 - y0) / (b.r * 1.1));
  const n = Math.max(3, Math.ceil((y1 - y0) / RISE));
  const pts = Array.from({ length: n + 1 }, (_, i): P3 => {
    const f = i / n;
    const a = a0 + turn * f;
    const y = mix(y0, y1, f);
    const r = edge(b, a, Math.min(y, b.top - 0.5)) + 1.1;
    const p = place(b, [sin(a) * r, y, cos(a) * r]);
    return [p[0], y, p[2]];
  });
  const [ui, bi] = [t.bodies.indexOf(under), t.bodies.indexOf(b)];
  return { id: `${t.id} stair ${bi}${tag}`, kind: "stair" as const, pts, wide: 2.4, ends: [t.id, t.id] as [string, string], on: [`${t.id}/${ui}`, `${t.id}/${bi}`] as [string, string], body: bi };
};
// The stairs and the gangways from the bake when it was made from these rocks (bake.ts; 28 Dec: 1.3 s of the start).
const WAYS_BAKED = BAKED && BAKED.key === rocksKey(ROCKS) ? BAKED.ways : undefined;
const BASE_STAIRS: (Walk & { body: number })[] = WAYS_BAKED ? [] : ROCKS.flatMap((t) => {
  const walk = t.bodies.filter((b) => walkable(b));
  return walk.flatMap((b) => {
    const under = walk.filter((o) => o !== b && o.top <= b.lo + 2 && Math.hypot(o.x - b.x, o.z - b.z) < o.r + b.r).sort((p, q) => q.top - p.top)[0];
    const s = under ? stairBetween(t, under, b) : null;
    return s ? [s] : [];
  });
});
/**
 * A terrace beside a mass rather than under it got no stair (28 Dec: drum-11's terrace at 60 beside the mass rising to
 * 79, so the Slow Pans' table, bridged only to such terraces, was cut off): each walkable terrace no stair touches gets
 * one up the face of the lowest neighbouring mass that rises from about its height, or else one down to it from the
 * highest lower terrace beside it.
 */
const SIDE_STAIRS: (Walk & { body: number })[] = WAYS_BAKED ? [] : (() => {
  const touched = new Set(BASE_STAIRS.flatMap((s) => s.on ?? []));
  // its foot on rock: some mass of the tower within 2.7 under the first tread (audit A18)
  const footed = (t: (typeof ROCKS)[number], s: Walk) => {
    const p = s.pts[0];
    for (let dy = 0.3; dy <= 2.7; dy += 0.3) if (t.bodies.some((m) => gap(m, [p[0], p[1] - dy, p[2]]) < 0)) return true;
    return false;
  };
  return ROCKS.flatMap((t) =>
    t.bodies.flatMap((b, i) => {
      if (!walkable(b) || touched.has(`${t.id}/${i}`)) return [];
      const near = (o: Body) => o !== b && walkable(o) && Math.hypot(o.x - b.x, o.z - b.z) < o.r + b.r;
      for (const o of t.bodies.filter((o) => near(o) && o.top > b.top + 3 && o.lo <= b.top + 2).sort((p, q) => p.top - q.top)) {
        const s = stairBetween(t, b, o, "s");
        if (s && footed(t, s)) return [s];
      }
      for (const o of t.bodies.filter((o) => near(o) && o.top < b.top - 3 && b.lo <= o.top + 2).sort((p, q) => q.top - p.top)) {
        const s = stairBetween(t, o, b, "s");
        if (s && footed(t, s)) return [s];
      }
      return [];
    }),
  );
})();
/**
 * The street of each tower: from terrace to terrace, a stair cut up the face of the mass above, turning a quarter of the
 * way round it as it climbs. One tread every RISE up, the last at the crown's edge; `pts` are the treads' tops, from the
 * terrace below to the crown. (Before 27 Dec 09:50 a tread rose 1.1, five times a step, and the top one ended 1 under
 * the crown: nobody could climb it honestly.)
 */
export const STAIRS: (Walk & { body: number })[] = WAYS_BAKED?.stairs ?? [...BASE_STAIRS, ...SIDE_STAIRS];

/** The stair up a mass of a rock, tread tops from bottom to top, or null if it has none. */
export const stairWay = (rock: string, body: number): P3[] | null => STAIRS.find((s) => s.ends[0] === rock && s.body === body)?.pts ?? null;

/** The street under the Ribs (drawn by spans.ts `ribStreet`). */
export const RIB_STREET: P3[] = curve(
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
    .filter((n) => n * 2 < RIBS.length)
    .map((n) => {
      const [r, l] = [RIBS[n * 2].pts, RIBS[n * 2 + 1].pts];
      const m = lerp3(r[r.length - 1], l[l.length - 1], 0.5);
      return [m[0], 160 - n * 1.1, m[2]] as P3;
    }),
  3,
);

/** The streets that are not gangways: stairs, bridges, the street under the ribs, the wing bone, the jaw. */
export const ROADS: Walk[] = [
  ...STAIRS,
  ...BRIDGES.map((b): Walk => ({
    id: b.id,
    kind: "bridge",
    pts: ((np) => Array.from({ length: np + 1 }, (_, i) => deck(b, i / np)))(Math.max(8, Math.ceil(far(b.from.at, b.to.at) / 4))),
    wide: b.wide,
    ends: [b.from.rock, b.to.rock],
    on: [`${b.from.rock}/${b.from.body}`, `${b.to.rock}/${b.to.body}`],
  })),
  // its ends join the node its stairs come to (RIB_STAIRS' `on`), so it is one place with them
  { id: "rib street", kind: "rib street", pts: RIB_STREET, wide: 7, ends: ["", ""], on: ["rib street", "rib street"] },
  {
    id: WING_BONE.id,
    kind: "wing bone",
    // on the boardwalk on the bone's back (bones.ts spanBone `along`)
    pts: Array.from({ length: 17 }, (_, i) => {
      const t = i / 16;
      const p = lerp3(WING_BONE.a, WING_BONE.b, t);
      return [p[0], p[1] + 1.6 * sin(Math.PI * t) + WING_BONE.r * 0.97 + 0.1, p[2]] as P3;
    }),
    wide: 3.6,
    ends: [...WING_BONE.rocks],
    on: WING_BONE.rocks.map((r) => { const k = ROCKS.find((x) => x.id === r)!; return `${r}/${k.crown}`; }) as [string, string],
  },
  { id: "the lower jaw", kind: "jaw", pts: [JAW_DECK.planks[0].a, ...JAW_DECK.planks.map((p) => p.b)], wide: 2.4, ends: ["", ""] },
];
/**
 * Terraces the roads (not the gangways) reach at the night's tide from the crown of the skull's spire, using only walks
 * whose ends were recorded where they were built. Gangways prefer to land on these, so a skin is reached at high tide too
 * (27 Dec: The Widow Asa and Vesper hung from one terrace the fog cut off).
 */
const DRY: Set<string> = (() => {
  const spire = ROCKS.find((k) => k.why === "carries the Skull")!;
  const start = `${spire.id}/${spire.crown}`;
  const links = new Map<string, Set<string>>();
  const join = (a: string, b: string) => {
    for (const [p, q] of [[a, b], [b, a]]) links.set(p, (links.get(p) ?? new Set()).add(q));
  };
  for (const w of ROADS) if (w.on && w.pts.every((p) => p[1] >= MIDNIGHT - 1)) for (const e of w.on) join(w.id, e);
  const seen = new Set([start]);
  const todo = [start];
  while (todo.length) for (const x of links.get(todo.pop()!) ?? []) if (!seen.has(x)) seen.add(x), todo.push(x);
  return seen;
})();
/**
 * Onto the skins: plank gangways from a terrace to the hide's rim, up to four per skin, to the nearest terraces whose
 * crown lies within 30 of the hide's height, as stairs where they climb. The hide is the city's square; without these
 * nobody could reach it.
 */
export const GANGWAYS: Walk[] = WAYS_BAKED?.gangways ?? SKINS.flatMap((s) => {
  const out: Walk[] = [];
  const used: string[] = [];
  // First near and level; for a skin that still has fewer than two, farther and higher, as a longer stair (after the
  // towers changed on 27 Dec, Old Vermeil, the market, had none again).
  for (const [high, reach, long, climb] of [[30, 40, 50, 0.9], [60, 70, 90, 1.0], [90, 100, 120, 1.1]]) {
    if ((out.length >= 4 && high === 60) || (out.length >= 2 && high === 90)) break;
    const near_ = ROCKS.flatMap((k) =>
      k.bodies.flatMap((b, i) => {
        if (!walkable(b) || Math.abs(b.top - s.y) > high) return [];
        const f = fromSkin(s, b.x, b.z);
        const rim = onSkin(s, f.q, 0.97);
        const gap = Math.hypot(b.x - rim[0], b.z - rim[2]) - b.r;
        return gap < reach ? [{ k, i, rim, gap: gap + Math.abs(b.top - s.y) * 0.6 + (DRY.has(`${k.id}/${i}`) ? 0 : 60) }] : [];
      }),
    ).sort((p, q) => p.gap - q.gap);
    for (const c of near_) {
      if (out.length >= 7 || used.includes(c.k.id)) continue;
      for (const e of landings(c.k, c.i, c.rim)) {
        const l = Math.hypot(e.at[0] - c.rim[0], e.at[2] - c.rim[2]);
        // a gangway may climb as a stair: at most `climb` up for 1 along
        const dy = Math.abs(e.at[1] - c.rim[1]);
        if (l > long || l < 2 || dy > l * climb) continue;
        const np = Math.max(3, Math.ceil(l / 3));
        const pts = Array.from({ length: np + 1 }, (_, j) => lerp3(e.at, c.rim, j / np));
        if (!clear(pts.map((p): P3 => [p[0], p[1] + 2, p[2]]), high > 30 ? 0.8 : 1.2, { rocks: (k) => k === c.k, skin: s.id, ends: high > 30 ? 2 : 1 })) continue;
        used.push(c.k.id);
        out.push({ id: `gangway ${s.id} ${c.k.id}`, kind: "gangway", pts, wide: 2.2, ends: [c.k.id, `skin ${s.id}`], on: [`${c.k.id}/${e.body}`, `skin ${s.id}`] });
        break;
      }
    }
  }
  return out;
});
/**
 * A stair at each end of the street under the Ribs, down or up to the nearest terrace a stair can reach (life, 27 Dec:
 * nobody could get onto it): from a landing on that terrace to the street's end, at most 1 up for 1 along.
 */
export const RIB_STAIRS: Walk[] = [RIB_STREET[0], RIB_STREET[RIB_STREET.length - 1]].flatMap((end, n) => {
  let best: Walk | null = null;
  let bestL = Infinity;
  for (const k of ROCKS)
    k.bodies.forEach((b, i) => {
      if (!walkable(b) || Math.abs(b.top - end[1]) > 40 || Math.hypot(b.x - end[0], b.z - end[2]) - b.r > 60) return;
      for (const e of landings(k, i, end)) {
        const l = Math.hypot(e.at[0] - end[0], e.at[2] - end[2]);
        if (l < 2 || Math.abs(e.at[1] - end[1]) > l || l >= bestL) continue;
        const np = Math.max(3, Math.ceil(l / 3));
        const pts = Array.from({ length: np + 1 }, (_, j) => lerp3(e.at, end, j / np));
        if (!clear(pts.map((p): P3 => [p[0], p[1] + 2, p[2]]), 1, { rocks: (r) => r === k, ends: 1 })) continue;
        [best, bestL] = [{ id: `rib stair ${n}`, kind: "gangway", pts, wide: 2.4, ends: [k.id, "rib street"], on: [`${k.id}/${i}`, "rib street"] }, l];
      }
    });
  return best ? [best] : [];
});

/**
 * The Hesitation's gallery (section 2: "the largest Nod, with sixty homes on a foot four units wide"): a walk of planks
 * that winds three times down round its great block from the crown's rim to the terrace it stands over, the homes cut into
 * the block along it (homes.ts).
 */
export const GALLERIES: Walk[] = (() => {
  const k = ROCKS.find((r) => r.name === "The Hesitation");
  if (!k) return [];
  const block = k.bodies[k.crown];
  const base = k.bodies.map((b, i) => ({ b, i })).filter(({ b }) => b !== block && walkable(b) && b.top <= block.lo + 2).sort((p, q) => q.b.top - p.b.top)[0];
  const [y0, y1] = [block.top - 0.3, (base?.b.top ?? block.lo + 4) + 0.4];
  const a0 = Math.atan2(-k.x, -k.z);
  const n = 300;
  const pts = Array.from({ length: n + 1 }, (_, i): P3 => {
    const t = i / n;
    const a = a0 + t * 3 * TAU;
    const y = mix(y0, y1, t);
    const r = edge(block, a, Math.max(block.lo + 0.5, Math.min(y, block.top - 0.5))) + 1.6;
    const p = place(block, [sin(a) * r, y, cos(a) * r]);
    return [p[0], y, p[2]];
  });
  return [{ id: "the Hesitation's gallery", kind: "gangway", pts, wide: 2.2, ends: [k.id, k.id], on: [`${k.id}/${k.crown}`, base ? `${k.id}/${base.i}` : `${k.id}/${k.crown}`] }];
})();

export const WALKS: Walk[] = [...GANGWAYS, ...RIB_STAIRS, ...GALLERIES, ...ROADS];


/** Crowns of rocks over 60 high; the broad ones take a dragon. */
export const PERCHES: Perch[] = ROCKS.filter((k) => k.top > 60).map((k) => {
  const b = k.bodies.reduce((p, q) => (q.top > p.top ? q : p));
  return { id: `${k.id} perch`, at: place(b, [0, b.top, 0]), size: b.r > 9 ? "dragon" : "phoenix", rock: k.id };
});

/** The distance from a point to a walk's line, seen from above, and the height of the walk there. */
/** Each walk's box seen from above (x from, x to, z from, z to), widened by half its width; worked out once. */
const BOX = new WeakMap<Walk, [number, number, number, number]>();
const boxOf = (w: Walk): [number, number, number, number] => {
  const m = w.wide / 2 + 0.5;
  const b: [number, number, number, number] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const p of w.pts) (b[0] = Math.min(b[0], p[0] - m)), (b[1] = Math.max(b[1], p[0] + m)), (b[2] = Math.min(b[2], p[2] - m)), (b[3] = Math.max(b[3], p[2] + m));
  BOX.set(w, b);
  return b;
};
const alongWalk = (w: Walk, x: number, z: number): { off: number; y: number } => {
  let best = { off: Infinity, y: 0 };
  for (let i = 0; i < w.pts.length - 1; i++) {
    const [a, b] = [w.pts[i], w.pts[i + 1]];
    const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
    const l = dx * dx + dz * dz;
    const t = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / l)) : 0;
    const off = Math.hypot(a[0] + dx * t - x, a[2] + dz * t - z);
    if (off < best.off) best = { off, y: a[1] + (b[1] - a[1]) * t };
  }
  return best;
};

/**
 * The ground under a point: the highest terrace or walk whose surface lies between `drop` below and `step` above the
 * point. Null if the feet would be in the air.
 */
export const footing = (p: P3, drop = 1.5, step = 0.6, walks = true): { y: number; on: string } | null => {
  let out: { y: number; on: string } | null = null;
  const ok = (y: number) => y <= p[1] + step && y >= p[1] - drop && (!out || y > out.y);
  for (const t of TERRACES) {
    if (Math.hypot(p[0] - t.at[0], p[2] - t.at[2]) > t.r * 1.3 + 2) continue;
    const b = BODY(t);
    const y = topAt(b, p[0], p[2]);
    if (!Number.isFinite(y)) continue;
    if (ok(y) && onTerrace(t, p[0], p[2])) out = { y, on: t.id };
  }
  if (walks)
    for (const w of WALKS) {
      // seen from above, far outside the walk's box it cannot be under the point (a quick test before the exact one)
      const bx = BOX.get(w) ?? boxOf(w);
      if (p[0] < bx[0] || p[0] > bx[1] || p[2] < bx[2] || p[2] > bx[3]) continue;
      const s = alongWalk(w, p[0], p[2]);
      if (s.off <= w.wide / 2 && ok(s.y)) out = { y: s.y, on: w.id };
    }
  // The skins are the city's squares: one walks on the hide.
  for (const s of SKINS) {
    const f = fromSkin(s, p[0], p[2]);
    if (f.k <= 0.98 && ok(f.y)) out = { y: f.y, on: `skin ${s.id}` };
  }
  return out;
};

/** The terrace or skin under a point (no walks): where a walk's end comes down. */
export const groundUnder = (p: P3, drop = 1.5, step = 0.6) => footing(p, drop, step, false);

/** No rock, skin, skull or cable within `room` of a point. */
export const free = (p: P3, room: number) => clear([p], room, { ends: 0 });

export { tideAt };

/**
 * What is reached on foot from the central market (the skin Old Vermeil) at an hour's tide: terraces (`rock/body`),
 * skins (`skin <id>`) and walks. A walk is open if no point of it lies more than 1 under the fog's top. Homes are built
 * only where both the lowest and the highest tide leave a way (homes.ts; section 18.4).
 */
export const reachedAt = (tide: number): Set<string> => {
  const open = (y: number) => y >= tide - 1;
  const links = new Map<string, Set<string>>();
  const join = (a: string, b: string) => {
    for (const [p, q] of [[a, b], [b, a]]) links.set(p, (links.get(p) ?? new Set()).add(q));
  };
  for (const w of WALKS) {
    if (!w.pts.every((p) => open(p[1]))) continue;
    [w.pts[0], w.pts[w.pts.length - 1]].forEach((e, i) => {
      const n = w.on?.[i] ?? groundUnder([e[0], e[1] + 0.3, e[2]], 1.6, 0.6)?.on;
      if (n) join(w.id, n);
    });
  }
  const seen = new Set(["skin vermeil"]);
  const todo = ["skin vermeil"];
  while (todo.length) for (const n of links.get(todo.pop()!) ?? []) if (!seen.has(n)) seen.add(n), todo.push(n);
  return seen;
};
