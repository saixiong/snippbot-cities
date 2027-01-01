/**
 * The register of every home and place of Zionnel: what it is, who built it, where its door meets the street and how big
 * it is. The true shape (floors, walls, doors, windows) is made from one of these by the lane `rooms`
 * (`src/zion/rooms/shape.ts`, `shapeOf(spec)`), and the lead draws the fronts from that same shape, so the inside and the
 * outside can't disagree (the city's design, "What the lanes read").
 *
 * The lead's step 5 fills this with the five callings' homes (carved, hung, rookeries, kettles, bells), Leaners, Nods and
 * the named places of section 13, to about 850, each with its door on a street. Until then it holds what stands today:
 * the hollow bones lived in and the 36 great tents on their skins. Ids never change once given.
 */
import { add, cos, dice, far, mix, sin, TAU, unit, type P3 } from "./base";
import { onSkin, ROCKS, type Use } from "./plan";
import { BRIDGES, deck, STOPS, TENTS, walkable } from "./ropes";
import { at, edge, home, MIDNIGHT, NOON, place, type Family } from "./stone";
import { LIVED, topAt, type Lived } from "./strewn";
import { footing, GALLERIES, reachedAt, RIB_STREET, STAIRS } from "./ways";
import { BAKED, rocksKey } from "./bake";

export type Calling = "carver" | "rigger" | "wingfolk" | "kettler" | "fogfolk";
/** how it is built, which decides the look of its rooms (section 15) */
export type Build = "carved" | "leaner" | "nod" | "hung" | "tent" | "bone" | "kettle" | "bell" | "rookery" | "skull";
export interface HomeSpec {
  id: string;
  name: string;
  /** the calling it was built for (its outline), and the calling of who lives there now (about one in four differ) */
  calling: Calling;
  owner: Calling;
  build: Build;
  rock: string;
  /** the mass it is cut into or hangs from, by index in the rock's bodies */
  body?: number;
  /** a home in a bone: its LIVED id (strewn.ts), whose line, radius, windows and doors are the shape */
  bone?: string;
  /** a home under a tent: its skin's id */
  skin?: string;
  /** the door's sill, on a terrace or walk of ways.ts */
  sill: P3;
  /** Preserve the household and its furnishings when a cabin moves along its bridge. */
  seedSill?: P3;
  /** which way the front faces, out from the rock (radians, 0 = +z) */
  face: number;
  /** its size: across the front, into the rock (or along the bone), and how many floors */
  wide: number;
  deep: number;
  floors: number;
  wealth: 0 | 1 | 2;
  /** how far the wall stands behind the sill (a front cut beside a stair stands back from the treads); 1.4 if not given */
  back?: number;
  /** a named place of section 13, or what a great skin's tent is for */
  place?: string;
  use?: Use;
  /** a house that spans a gap: how far below its floor the far rock's crown lies at its back (the House on No Particular Side) */
  drop?: number;
}

const BONE_CALLING: Record<Lived["kind"], Calling> = { thigh: "carver", arm: "rigger", vertebra: "kettler", horn: "wingfolk" };
/**
 * The door of a home in a bone: in its side, where the ground beside it is a terrace or walk reached from the market at
 * both tides, as near the bone's underside as can be; the sill on that ground. Where no such place is beside the bone,
 * the door strewn.ts chose. bones.ts draws the door from here.
 */
const boneDoor = (l: Lived): { at: P3; out: P3 } => {
  let best: { at: P3; out: P3; cost: number } | null = null;
  l.pts.forEach((p, i) => {
    const d = unit([l.pts[Math.min(l.pts.length - 1, i + 1)][0] - l.pts[Math.max(0, i - 1)][0], 0, l.pts[Math.min(l.pts.length - 1, i + 1)][2] - l.pts[Math.max(0, i - 1)][2]]);
    for (const sd of [1, -1])
      for (const off of [1.5, 2.1]) {
        const out: P3 = [-d[2] * sd, 0, d[0] * sd];
        const q = add(p, out, l.r[i] + off);
        const f = footing(q, l.r[i] * 2 + 3, 0.5);
        if (!f || !LOW.has(f.on) || !HIGH_REACH.has(f.on)) continue;
        const cost = Math.abs(p[1] - l.r[i] * 0.85 - f.y) + off;
        // the door in the wall, 1.5 in from the sill that was found (homes put the sill 1.5 out from the door)
        if (!best || cost < best.cost) best = { at: [q[0] - out[0] * 1.5, f.y + 1.3, q[2] - out[2] * 1.5], out, cost };
      }
  });
  const b = best as { at: P3; out: P3 } | null;
  return b ?? l.doors[0];
};
const boneHome = (l: Lived, i: number): HomeSpec => {
  const d = boneDoor(l);
  const L = l.pts.slice(1).reduce((s, p, j) => s + Math.hypot(p[0] - l.pts[j][0], p[1] - l.pts[j][1], p[2] - l.pts[j][2]), 0);
  const standing = Math.abs(l.pts[l.pts.length - 1][1] - l.pts[0][1]) > L * 0.35;
  return {
    id: `bone:${l.id}`,
    name: l.id.replace(/^./, (c) => c.toUpperCase()),
    calling: BONE_CALLING[l.kind],
    owner: BONE_CALLING[l.kind],
    build: "bone",
    rock: l.rock,
    bone: l.id,
    // the door's middle is 1.3 over the ground; the sill is on the ground in front of it
    sill: ((s: P3): P3 => [s[0], s[1] - 1.3, s[2]])(add(d.at, d.out, 1.5)),
    face: Math.atan2(d.out[0], d.out[2]),
    wide: Math.max(...l.r) * 2,
    deep: L,
    floors: standing ? Math.max(1, Math.floor((L * 0.8) / 3.2)) : 1,
    wealth: (i % 3) as 0 | 1 | 2,
  };
};

const USE_CALLING: Record<Use, Calling> = {
  trade: "rigger", theatre: "rigger", healing: "fogfolk", law: "carver", food: "kettler", flyers: "wingfolk", children: "kettler", work: "rigger", rest: "fogfolk",
};
/** A great tent on its skin: one floor, the hide, under the cloth; its door at the rim nearest a tower. */
const tentHome = (t: (typeof TENTS)[number]): HomeSpec => {
  const s = t.skin;
  const k = ROCKS.reduce((p, q) => (Math.hypot(q.x - s.x, q.z - s.z) - q.reach < Math.hypot(p.x - s.x, p.z - s.z) - p.reach ? q : p));
  // round the skin from its spine (plan.ts onSkin): towards the nearest tower, a little in from the rim
  const q = Math.atan2(k.z - s.z, k.x - s.x) - s.face;
  const sill = onSkin(s, q, 0.9);
  const w = Math.atan2(sill[0] - s.x, sill[2] - s.z);
  return {
    id: `tent:${s.id}`,
    name: s.name,
    calling: USE_CALLING[s.use],
    owner: USE_CALLING[s.use],
    build: "tent",
    rock: k.id,
    skin: s.id,
    sill,
    face: w,
    wide: s.b * 1.8,
    deep: s.a * 1.8,
    floors: 1,
    wealth: 1,
    use: s.use,
  };
};

// ── the five callings' homes on the terraces (section 10) ───────────────
/** The fog stands this high at most (midnight); a bell house sits near it, everything else is dry above it. */
const HIGH = MIDNIGHT;
/** Angles taken on each terrace (by `${rock}/${body}`): bridge ends, stair landings, homes. */
const taken = new Map<string, { a: number; half: number }[]>();
const free = (key: string, a: number, half: number) =>
  !(taken.get(key) ?? []).some((s) => Math.abs(((((a - s.a) % TAU) + TAU * 1.5) % TAU) - TAU / 2) < half + s.half);
const take = (key: string, a: number, half: number) => taken.set(key, [...(taken.get(key) ?? []), { a, half }]);
for (const b of BRIDGES) for (const e of [b.from, b.to]) take(`${e.rock}/${e.body}`, e.a, 0.32);
for (const s of STAIRS) {
  const k = ROCKS.find((r) => r.id === s.ends[0])!;
  const top = k.bodies[s.body];
  take(`${k.id}/${s.body}`, home(top, s.pts[s.pts.length - 1]).a, 0.3);
  // the landing at its foot, on the terrace below
  const foot = s.pts[0];
  k.bodies.forEach((o, i) => {
    if (i !== s.body && walkable(o) && Math.abs(o.top - foot[1]) < 1.5 && home(o, foot).r < edge(o, home(o, foot).a, o.top - 0.5) + 2) take(`${k.id}/${i}`, home(o, foot).a, 0.3);
  });
}
const callingOf = (fam: Family, d: number): { calling: Calling; build: Build } =>
  fam === "leaner" ? { calling: d < 0.6 ? "carver" : "kettler", build: "leaner" }
  : fam === "nod" ? { calling: "carver", build: "nod" }
  : fam === "drum" ? (d < 0.75 ? { calling: "carver", build: "carved" } : { calling: "kettler", build: "kettle" })
  : fam === "table" || fam === "broken" ? (d < 0.5 ? { calling: "kettler", build: "kettle" } : { calling: "carver", build: "carved" })
  : { calling: "carver", build: "carved" };
const OTHER: Calling[] = ["carver", "rigger", "wingfolk", "kettler", "fogfolk"];
/** About one home in four is lived in by somebody of another calling. */
const ownerOf = (c: Calling, seed: number): Calling => (dice(seed) < 0.25 ? OTHER.filter((o) => o !== c)[Math.floor(dice(seed + 1) * 4)] : c);
const number: Record<Calling, number> = { carver: 0, rigger: 0, wingfolk: 0, kettler: 0, fogfolk: 0 };
const WORD: Record<Build, string> = { carved: "front", leaner: "leaning house", nod: "house on the Nod", hung: "cabin", tent: "tent", bone: "bone house", kettle: "kitchen", bell: "bell house", rookery: "rookery", skull: "box" };
const named = (c: Calling, b: Build) => `${c[0].toUpperCase()}${c.slice(1)} ${WORD[b]} ${++number[c]}`;

const CALLED: HomeSpec[] = [];
ROCKS.forEach((k, ki) => {
  if (k.why.startsWith("carries")) return;
  k.bodies.forEach((T, ti) => {
    // No door under the fog at high tide (section 18: every home reached at high tide as well as low).
    if (!walkable(T) || T.top < HIGH - 0.5) return;
    const key = `${k.id}/${ti}`;
    const seed = 9100 + ki * 7.3 + ti * 1.9;
    // The mass rising from this terrace, if any: fronts are cut into its face.
    const m = k.bodies.find((o, oi) => oi !== ti && !o.aside && o.lo > T.top - 10 && o.lo < T.top + 4 && home(T, [o.x, T.top, o.z]).r < T.r * 0.75);
    if (m) {
      for (let j = 0; j < 30; j++) {
        const a = dice(seed + j * 3.1) * TAU;
        const y = Math.min(m.top - 0.5, T.top + 1.5);
        const rm = edge(m, a, y);
        const front = at(m, a, y, rm);
        const q = home(T, front);
        // room in front of it on the terrace: at least 3 of crown between the face and the rim
        if (edge(T, q.a, T.top - 0.5) - q.r < 1.8) continue;
        const { calling, build } = callingOf(k.fam, dice(seed + j * 5.7 + 0.4));
        const wealth = Math.floor(dice(seed + j + 0.8) * 3) as 0 | 1 | 2;
        const wide = mix(3.6, 6.5, dice(seed + j + 0.2)) * (build === "kettle" ? 1.4 : 1);
        const half = (wide / 2 + 1.2) / Math.max(rm, 3);
        if (!free(key, q.a, half)) continue;
        take(key, q.a, half);
        const out = unit([front[0] - place(m, [0, y, 0])[0], 0, front[2] - place(m, [0, y, 0])[2]]);
        const sill = add(front, out, 1.4);
        sill[1] = topAt(T, sill[0], sill[2]);
        if (!Number.isFinite(sill[1])) sill[1] = T.top;
        CALLED.push({
          id: `home:${k.id}/${ti}/${j}`, name: named(calling, build), calling, owner: ownerOf(calling, seed + j * 1.3), build, rock: k.id, body: k.bodies.indexOf(m),
          sill, face: Math.atan2(out[0], out[2]), wide, deep: mix(5, 9, dice(seed + j + 0.6)), floors: Math.max(1, Math.min(4, Math.floor((m.top - T.top) / 3.4))), wealth,
        });
      }
    }
    // Freestanding on the terrace: a rookery on a high crown, a bell house near the tide, a rigger's peaked tent on a
    // small high crown.
    const crown = !m;
    const kind: Build | null =
      T.top < HIGH + 16 && T.top >= HIGH - 0.5 ? "bell" : crown && k.top > 80 && T.r > 6.5 && dice(seed + 47) < 0.6 ? "rookery" : crown && T.top > 60 ? "tent" : null;
    if (!kind) return;
    // a broad crown takes several, round its rim
    for (let j = 0; j < 1 + Math.floor(T.r / (kind === "rookery" ? 9 : 6)); j++) {
      const a = dice(seed + 40 + j * 2.3) * TAU;
      const wide = kind === "rookery" ? mix(7, 10, dice(seed + 41)) : kind === "bell" ? mix(4, 6, dice(seed + 42 + j)) : mix(3, 4.5, dice(seed + 43));
      const R = edge(T, a, T.top - 0.5);
      // the door a little in from the rim, the house inward of it; it must fit on the crown
      if (wide > R * 1.5 || R < 4) continue;
      const half = (wide / 2 + 1) / Math.max(R, 3);
      if (!free(key, a, half)) continue;
      take(key, a, half);
      const sill = place(T, [sin(a) * R * 0.8, T.top, cos(a) * R * 0.8]);
      sill[1] = topAt(T, sill[0], sill[2]);
      if (!Number.isFinite(sill[1])) sill[1] = T.top;
      const calling: Calling = kind === "rookery" ? "wingfolk" : kind === "bell" ? "fogfolk" : "rigger";
      CALLED.push({
        id: `home:${k.id}/${ti}/f${j}`, name: named(calling, kind), calling, owner: ownerOf(calling, seed + 50 + j), build: kind, rock: k.id, body: ti,
        sill, face: a, wide, deep: kind === "rookery" ? wide * 0.8 : wide, floors: kind === "rookery" ? 2 : kind === "bell" ? 1 + Math.floor(dice(seed + 44) * 2) : 1, wealth: Math.floor(dice(seed + 45) * 3) as 0 | 1 | 2,
      });
    }
  });
});
// Carvers' fronts and kettlers' kitchens along each tower's stair: cut into the face the stair climbs, each door on a
// tread, one every so often, as long as there is rock above it for its floors.
for (const s of STAIRS) {
  const k = ROCKS.find((r) => r.id === s.ends[0])!;
  if (k.why.startsWith("carries")) continue;
  const b = k.bodies[s.body];
  let [gone, next] = [0, 3 + dice(s.pts[0][0] * 0.3) * 6];
  for (let i = 1; i < s.pts.length - 2; i++) {
    const [p, q] = [s.pts[i - 1], s.pts[i]];
    gone += Math.hypot(q[0] - p[0], q[2] - p[2]);
    if (gone < next || q[1] < HIGH - 0.5) continue;
    const floors = Math.min(3, Math.floor((b.top - q[1]) / 3.4));
    if (floors < 1) break;
    const seed = q[0] * 0.71 + q[2] * 0.13;
    // by its height on the tower: bell houses near the tide line (fogfolk), rookeries high up (wingfolk), else the
    // rock's own carvers and kettlers
    const { calling, build }: { calling: Calling; build: Build } =
      q[1] < HIGH + 18 ? { calling: "fogfolk", build: "bell" } : q[1] > 115 && dice(seed + 0.7) < 0.5 ? { calling: "wingfolk", build: "rookery" } : callingOf(k.fam, dice(seed));
    const wide = mix(3.4, 5.6, dice(seed + 0.2)) * (build === "kettle" ? 1.25 : 1);
    const c = place(b, [0, q[1], 0]);
    const out = unit([q[0] - c[0], 0, q[2] - c[2]]);
    CALLED.push({
      id: `home:${s.id}/${i}`, name: named(calling, build), calling, owner: ownerOf(calling, seed + 0.4), build, rock: k.id, body: s.body,
      sill: [q[0], q[1], q[2]], face: Math.atan2(out[0], out[2]), wide, deep: mix(5, 8, dice(seed + 0.6)), floors, wealth: Math.floor(dice(seed + 0.8) * 3) as 0 | 1 | 2, back: 2,
    });
    next = gone + wide * 0.9 + 0.6 + dice(seed + 1) * 1.4;
  }
}
// The Hesitation's sixty homes (section 2): cut into its great block along the gallery that winds down round it
// (ways.ts GALLERIES), a door every few strides, carvers and poise-keepers most of them, each with the block above it.
for (const g of GALLERIES) {
  const k = ROCKS.find((r) => r.id === g.ends[0])!;
  const block = k.bodies[k.crown];
  let [gone, next, made] = [0, 4, 0];
  for (let i = 1; i < g.pts.length - 1 && made < 60; i++) {
    const [p, q] = [g.pts[i - 1], g.pts[i]];
    gone += Math.hypot(q[0] - p[0], q[2] - p[2]);
    if (gone < next) continue;
    const seed = 7300 + i * 1.37;
    const { calling, build }: { calling: Calling; build: Build } = dice(seed) < 0.7 ? { calling: "carver", build: "carved" } : { calling: "kettler", build: "kettle" };
    const wide = mix(3.4, 5.2, dice(seed + 0.2)) * (build === "kettle" ? 1.2 : 1);
    const c = place(block, [0, q[1], 0]);
    const out = unit([q[0] - c[0], 0, q[2] - c[2]]);
    CALLED.push({
      id: `home:hesitation/${i}`, name: named(calling, build), calling, owner: ownerOf(calling, seed + 0.4), build, rock: k.id, body: k.crown,
      sill: [q[0], q[1], q[2]], face: Math.atan2(out[0], out[2]), wide, deep: mix(5, 8, dice(seed + 0.6)), floors: 2, wealth: Math.floor(dice(seed + 0.8) * 3) as 0 | 1 | 2, back: 2,
    });
    made++;
    next = gone + wide + 2.2 + dice(seed + 1) * 1.5;
  }
}
const STALL_CALLINGS: Record<Use, Calling[]> = {
  trade: ["kettler", "carver", "rigger", "fogfolk", "wingfolk"], theatre: ["rigger", "kettler", "carver"], healing: ["fogfolk", "kettler"],
  law: ["carver", "fogfolk"], food: ["kettler", "kettler", "fogfolk"], flyers: ["wingfolk", "wingfolk", "rigger"], children: ["kettler", "rigger", "wingfolk"],
  work: ["carver", "rigger", "kettler"], rest: ["fogfolk", "carver"],
};
// Stalls on the great skins, the city's squares (section 4): a ring of booths on each hide under its tent, two to nine
// by the hide's size (three to sixteen), kept by the calling of what the skin is for; their doors face the middle.
for (const t of TENTS) {
  const s = t.skin;
  const n = Math.max(3, Math.min(16, Math.floor((s.a * s.b) / 240)));
  for (let i = 0; i < n; i++) {
    const q = (i / n) * TAU + dice(s.seed + 0.1) * TAU;
    // on Old Vermeil out in the ring of small tents by the rim, leaving its middle to the market's things (market.ts)
    const ring = s.id === "vermeil" ? 0.8 : 0.5;
    const sill = onSkin(s, q, ring);
    const c = onSkin(s, q, ring + 0.1);
    // the callings that keep that trade, in turn: fried things and spells (kettlers), stone and law (carvers), rope and
    // cloth (riggers), feathers and saddles (wingfolk), bells and lamps (fogfolk)
    const keep = STALL_CALLINGS[s.use][i % STALL_CALLINGS[s.use].length];
    const calling = ownerOf(keep, s.seed + i * 1.7);
    CALLED.push({
      id: `stall:${s.id}/${i}`, name: `${s.name} stall ${i + 1}`, calling: keep, owner: calling, build: "tent", rock: t.skin.id, skin: s.id,
      sill, face: Math.atan2(sill[0] - c[0], sill[2] - c[2]), wide: mix(3, 4.2, dice(s.seed + i)), deep: mix(3, 4, dice(s.seed + i + 0.5)), floors: 1, wealth: Math.floor(dice(s.seed + i + 0.9) * 3) as 0 | 1 | 2, use: s.use,
    });
  }
}
// Riggers' cabins slung between towers: beside about half the bridges from 22 long, at mid-span, and on one from
// 52 long a second on the other side; the door on the deck.
// At the usual fractions these four cabins intersect a rock. Move only their
// deck attachments, retaining t for the original design and household.
const cabinPositions: Record<string, number> = {
  "bridge-266/cabin2": 0.68,
  "bridge-300/cabin": 0.6,
  "bridge-337/cabin2": 0.7,
  "bridge-433/cabin2": 0.69,
};
BRIDGES.forEach((b, i) => {
  const l = far(b.from.at, b.to.at);
  if (l < 22 || dice(b.seed + 0.77) > 0.5) return;
  const d = unit([b.to.at[0] - b.from.at[0], 0, b.to.at[2] - b.from.at[2]]);
  const first: P3 = dice(b.seed + 0.9) < 0.5 ? [-d[2], 0, d[0]] : [d[2], 0, -d[0]];
  const spots: [number, P3, string][] = l >= 52 ? [[0.36, first, "cabin"], [0.64, [-first[0], 0, -first[2]], "cabin2"]] : [[0.5, first, "cabin"]];
  for (const [t, side, name] of spots) {
    const position = cabinPositions[`${b.id}/${name}`] ?? t;
    const at = deck(b, position);
    if (at[1] < HIGH + 1) continue;
    const offset = Math.max(0, b.wide / 2 - 0.25);
    CALLED.push({
      id: `home:${b.id}/${name}`, name: named("rigger", "hung"), calling: "rigger", owner: ownerOf("rigger", b.seed + 0.3 + t), build: "hung", rock: b.from.rock,
      // the sill at the deck's edge; the cabin hangs beyond it, a step down
      ...(position === t ? {} : { seedSill: add(deck(b, t), side, offset) }),
      sill: add(at, side, offset), face: Math.atan2(-side[0], -side[2]), wide: mix(3, 4.5, dice(i + t)), deep: mix(3, 4, dice(i + 0.2 + t)), floors: 1, wealth: Math.floor(dice(i + 0.3 + t) * 3) as 0 | 1 | 2,
    });
  }
});
// Reached from the market at the lowest and at the highest tide (ways.ts), asked before a place is given a rock.
const LOW = reachedAt(NOON);
const HIGH_REACH = reachedAt(MIDNIGHT);
const reached = (on: string) => LOW.has(on) && HIGH_REACH.has(on);
// ── the places that make people stop (section 13) ───────────────────────
/** On the crown of a rock, in its middle: a place of its own with the whole crown round it. */
const onCrown = (k: (typeof ROCKS)[number], id: string, name: string, build: Build, calling: Calling, wide: number, floors: number, on = k.crown): HomeSpec => {
  const ci = on;
  const c = k.bodies[ci];
  const p = place(c, [0, c.top, 0]);
  const a0 = dice(p[0] * 0.13 + p[2]) * TAU;
  const door = (a: number, out: number): P3 => {
    const s = add(p, [sin(a), 0, cos(a)], out);
    s[1] = topAt(c, s[0], s[2]);
    if (!Number.isFinite(s[1])) s[1] = c.top;
    return s;
  };
  let a = a0;
  let sill = door(a, Math.min(edge(c, a, c.top - 0.5) - 1.5, wide / 2 + 1));
  // On a terrace below the crown (a stop house whose crown nobody reaches), the door where the ground is this terrace,
  // not the crown standing on it.
  if (ci !== k.crown)
    for (let j = 0; j < 24; j++) {
      const q = a0 + (j / 24) * TAU;
      const s = door(q, edge(c, q, c.top - 0.5) - 1.5);
      if (footing(s, 1.2, 0.8)?.on === `${k.id}/${ci}`) {
        [a, sill] = [q, s];
        break;
      }
    }
  // the place takes the crown: no home of a calling there
  // (the homes cut into a block's sides along a gallery are not on its crown)
  for (let i = CALLED.length - 1; i >= 0; i--) if (CALLED[i].rock === k.id && CALLED[i].body === ci && !CALLED[i].id.startsWith("home:hesitation/")) CALLED.splice(i, 1);
  return { id: `place:${id}`, name, calling, owner: calling, build, rock: k.id, body: ci, sill, face: a, wide, deep: wide, floors, wealth: 2, place: name };
};
const crowned = (want: (k: (typeof ROCKS)[number]) => boolean, score: (k: (typeof ROCKS)[number]) => number, not: Set<string>) =>
  // only a crown people reach at both tides (audit A22: the Nursery Chimney went to one the reach rule then let go)
  ROCKS.filter((k) => !k.why.startsWith("carries") && walkable(k.bodies[k.crown]) && reached(`${k.id}/${k.crown}`) && !not.has(k.id) && want(k)).sort((p, q) => score(q) - score(p))[0];
const PLACES: HomeSpec[] = (() => {
  const used = new Set<string>(LIVED.map((l) => l.rock));
  const out: HomeSpec[] = [];
  const put = (k: (typeof ROCKS)[number] | undefined, f: (k: (typeof ROCKS)[number]) => HomeSpec) => {
    if (!k) return;
    used.add(k.id);
    out.push(f(k));
  };
  const crownR = (k: (typeof ROCKS)[number]) => k.bodies[k.crown].r;
  // The tavern under the claw's toes, with a view out between them.
  const claw = ROCKS.find((k) => k.why === "what the claw grips");
  if (claw) out.push({ ...onCrown(claw, "knuckle", "The Knuckle", "carved", "kettler", 9, 2), place: "The Knuckle" });
  // The House on No Particular Side, "built in the gap between two Leaners, taxed by both" (section 13; audit A20: it
  // was a box on one crown): of two Leaners both reached, with no bridge between them, the nearest and most level pair;
  // its door on the higher crown's rim, the house long across the gap on two beams, its back door on the other crown.
  const pairs: [(typeof ROCKS)[number], number, (typeof ROCKS)[number], number, number][] = [];
  const leaners = ROCKS.filter((k) => k.fam === "leaner" && !used.has(k.id));
  for (const a of leaners)
    for (const b of leaners) {
      if (a === b || BRIDGES.some((x) => (x.from.rock === a.id && x.to.rock === b.id) || (x.from.rock === b.id && x.to.rock === a.id))) continue;
      a.bodies.forEach((ba, i) =>
        b.bodies.forEach((bb, j) => {
          if (!walkable(ba) || !walkable(bb) || ba.top < bb.top || !reached(`${a.id}/${i}`) || !reached(`${b.id}/${j}`)) return;
          const gap = Math.hypot(ba.x - bb.x, ba.z - bb.z) - ba.r - bb.r;
          if (gap > 2 && gap < 24 && ba.top - bb.top < 9) pairs.push([a, i, b, j, gap + 2 * (ba.top - bb.top)]);
        }),
      );
    }
  const best = pairs.sort((p, q) => p[4] - q[4])[0];
  if (best) {
    const [a, ia, b, ib] = best;
    const [ca, cb] = [a.bodies[ia], b.bodies[ib]];
    const [pa, pb] = [place(ca, [0, ca.top, 0]), place(cb, [0, cb.top, 0])];
    const dir = unit([pb[0] - pa[0], 0, pb[2] - pa[2]]);
    const ang = Math.atan2(dir[0], dir[2]);
    const sill = add(pa, dir, Math.max(2, edge(ca, home(ca, add(pa, dir, 1)).a, ca.top - 0.5) - 2.5));
    sill[1] = topAt(ca, sill[0], sill[2]);
    if (!Number.isFinite(sill[1])) sill[1] = ca.top;
    // as far as the other crown's rim, and 3 onto it
    const far_ = Math.hypot(pb[0] - sill[0], pb[2] - sill[2]) - edge(cb, home(cb, sill).a, cb.top - 0.5) + 3;
    for (const [k, ci] of [[a, ia], [b, ib]] as const)
      for (let i = CALLED.length - 1; i >= 0; i--) if (CALLED[i].rock === k.id && CALLED[i].body === ci) CALLED.splice(i, 1);
    used.add(a.id);
    used.add(b.id);
    out.push({
      // a standing hall (build kettle: rooms makes standing rooms, as for the stop houses), not rooms cut into a Leaner
      id: "place:no-side", name: "The House on No Particular Side", calling: "carver", owner: "carver", build: "kettle", rock: a.id, body: ia,
      sill, face: ang + Math.PI, wide: 7, deep: Math.max(10, far_), floors: 3, wealth: 2, place: "The House on No Particular Side", back: 0.6, drop: sill[1] - cb.top,
    });
  }
  put(crowned((k) => k.fam === "table", (k) => crownR(k), used), (k) => onCrown(k, "yolk", "The Yolk", "kettle", "kettler", 14, 1));
  put(crowned((k) => k.bodies[k.crown].top < MIDNIGHT + 30 && k.bodies[k.crown].top > MIDNIGHT + 6, (k) => crownR(k), used), (k) => onCrown(k, "lost-luggage", "Madam Oriel's Lost Luggage", "bell", "fogfolk", 9, 2));
  put(crowned((k) => k.top > 120, (k) => -Math.abs(k.top - 150) + crownR(k), used), (k) => onCrown(k, "library", "The Tightrope Library", "hung", "rigger", 10, 3));
  put(crowned((k) => k.top > 60, (k) => Math.hypot(k.x / 720, k.z / 520), used), (k) => onCrown(k, "observatory", "The Observatory of Down", "carved", "fogfolk", 8, 2));
  put(crowned((k) => k.fam === "needle" && crownR(k) > 4, (k) => k.top, used), (k) => onCrown(k, "bell", "The Bell That Is Not Rung", "bell", "fogfolk", 5, 1));
  put(crowned((k) => k.top > 100, (k) => -Math.hypot(k.x - 30, k.z + 60), used), (k) => onCrown(k, "sulking", "The Sulking Perch", "rookery", "wingfolk", 12, 1));
  put(crowned((k) => k.top > 110 && crownR(k) > 7, (k) => crownR(k) + k.top * 0.05, used), (k) => onCrown(k, "nursery", "The Nursery Chimney", "rookery", "wingfolk", 9, 3));
  put(crowned((k) => k.top > 70 && k.top < 130, (k) => -Math.hypot(k.x + 300, k.z - 150), used), (k) => onCrown(k, "last-tent", "The Last Tent", "tent", "rigger", 10, 1));
  // A house for each stop of the eggline, on its rock's crown beside the mast: three floors where the stop's work is
  // done (the rules give each stop three floors; rooms opens it as `stop:<id>`).
  // The Museum of Knots by the lowest ledge, where the Long Line is let down every evening (section 12): on the lowest
  // terrace people reach at both tides (below.ts draws the line from its rim).
  const low = ROCKS.flatMap((k) => k.bodies.map((b, i) => ({ k, i, b })))
    .filter(({ k, b, i }) => !k.why.startsWith("carries") && walkable(b) && b.r > 5 && !used.has(k.id) && reached(`${k.id}/${i}`))
    .sort((p, q) => p.b.top - q.b.top)[0];
  if (low) {
    used.add(low.k.id);
    out.push({ ...onCrown(low.k, "knots", "The Museum of Knots", "carved", "fogfolk", 7, 2, low.i), place: "The Museum of Knots" });
  }
  const STOP_CALLING: Record<string, Calling> = {
    ledges: "wingfolk", listening: "fogfolk", candling: "fogfolk", exchange: "carver", kitchens: "kettler", pans: "kettler",
    table: "kettler", kettlery: "kettler", steps: "kettler", spells: "kettler", shellworks: "carver",
  };
  for (const st of STOPS) {
    const k = ROCKS.find((r) => r.id === st.rock);
    if (!k) continue;
    // The Long Table, "set on a rib bridge, where a stranger always has a seat" (section 5, audit A27): down the middle of
    // the city's own rib bridge, the street under the Ribs (dry, reached by its two stairs), over the stretch nearest the
    // stop, between the stalls. (Its stop's own bridge lies under the night's fog: no house there.)
    if (st.id === "table") {
      const n = RIB_STREET.length - 1;
      const dist = (i: number) => Math.hypot(RIB_STREET[i][0] - k.x, RIB_STREET[i][2] - k.z);
      const end = dist(0) < dist(n) ? 0 : n;
      const [i0, i1] = end === 0 ? [Math.round(n * 0.12), Math.round(n * 0.45)] : [Math.round(n * 0.88), Math.round(n * 0.55)];
      const [sill, to] = [RIB_STREET[i0], RIB_STREET[i1]];
      out.push({
        id: `stop:${st.id}`, name: st.name, calling: STOP_CALLING[st.id] ?? "kettler", owner: STOP_CALLING[st.id] ?? "kettler", build: "kettle", rock: k.id,
        sill: [sill[0], sill[1], sill[2]], face: Math.atan2(sill[0] - to[0], sill[2] - to[2]), wide: 2.6, deep: far(sill, to), floors: 1, wealth: 2, place: st.name, back: 0,
      });
      continue;
    }
    // on its crown if people reach it at both tides, else on the rock's highest terrace they do reach (audit A22: the
    // Shell Exchange and the Long Table had none)
    const on = [k.crown, ...k.bodies.map((_, i) => i).sort((p, q) => k.bodies[q].top - k.bodies[p].top)].find((i) => walkable(k.bodies[i]) && reached(`${k.id}/${i}`));
    if (on === undefined) continue;
    // a standing hall (build kettle: rooms makes standing rooms for it, not rooms carved down into the crown)
    const h = onCrown(k, `stop-${st.id}`, st.name, "kettle", STOP_CALLING[st.id] ?? "carver", 8, 3, on);
    out.push({ ...h, id: `stop:${st.id}`, place: st.name });
  }
  return out;
})();

// Every door of a calling's home or a place stands on ground people walk on (ways.ts), reached from the market at the
// lowest and at the highest tide, or the home is not built (section 18.4).
const GROUNDED = (h: HomeSpec) => {
  const f = footing(h.sill, 1.2, 0.8);
  if (!f) return false;
  if (reached(f.on)) return true;
  // A front beside a stair, above the night's fog: the stair from it up to the crown stays dry, so it is reached
  // whenever the crown at the top of the stair is (a stair that starts in the fog is closed whole in the graph).
  const s = STAIRS.find((x) => x.id === f.on);
  return !!s && f.y >= MIDNIGHT - 0.5 && reached(s.on![1]);
};
// A hollow bone that no street reaches is drawn but not yet a home (27 Dec: the two upper arms; a way to them is to come).
// The register from the bake when it was made from these rocks (bake.ts; 28 Dec: 0.4 s of the start), else built here.
const HOMES_BAKED = BAKED && BAKED.key === rocksKey(ROCKS) ? BAKED.homes : undefined;
const BUILT: HomeSpec[] = HOMES_BAKED ? [] : [...LIVED.map(boneHome).filter(GROUNDED), ...TENTS.map(tentHome), ...PLACES.filter(GROUNDED), ...CALLED.filter(GROUNDED)];
// Nobody builds in a doorway: of two homes on one terrace whose sills are nearer than a third of their widths together,
// the later is let go.
export const HOMES: HomeSpec[] = HOMES_BAKED ?? BUILT.filter((h, i) =>
  h.body === undefined ||
  !BUILT.slice(0, i).some((o) => o.rock === h.rock && o.body === h.body && Math.abs(o.sill[1] - h.sill[1]) <= 2 && Math.hypot(o.sill[0] - h.sill[0], o.sill[2] - h.sill[2]) < (o.wide + h.wide) * 0.36),
);
/** For probes: every home of a calling the rules found room for, before the ground and reach rule. */
export const CANDIDATES: readonly HomeSpec[] = CALLED;
export const HOME: Record<string, HomeSpec> = Object.fromEntries(HOMES.map((h) => [h.id, h]));
