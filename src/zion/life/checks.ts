/**
 * The checks of life outdoors (section 18.4), as functions the tests, the dev page and the audit lane can call. Each
 * answers with a list of what is wrong, empty when all is well, and each is shown to fail on a planted fault in
 * `tests/zion-life.test.ts`.
 *
 * - `footless`: footing under every walker at every hour: the feet of everybody on an errand, at many moments of their
 *   loop, stand on a crown, a stair, a bridge, a skin or a walk on bone (`roads.footing`, which asks the surfaces and
 *   never the routes).
 * - `blocked`: no flyer, swing or skiff passes through stone, cloth, bone or cable (`ropes.clear` along each path).
 * - `undriven`: everything that moves traces back to wind, weight or wings (or feet), and a swing's feet are there.
 * - `errandless`: everybody outdoors has an errand: a reason in words, a beginning, an end, and something to do at each.
 * - `unknown`: named citizens have a home, a job, a shift, two friends who exist and a grudge.
 */
import { far, type P3 } from "../base";

import type { Citizen, Errand } from "./errands";
import { isOut, landed, nextShown, said, sideAt, where } from "./errands";
import { FERRIES, POSTS, postAt, type Ferry, type Post } from "./post";
import { KIND, type KindId } from "./kinds";
import { distTo, DOOR, from, groundOf, nodeOf, WALK } from "./net";
import { ROCK } from "../plan";
import { roomless } from "./room";
import { densify, type Loop , clearOf } from "./flight";
import { DRIVES, HANG, LIFTS, swingPath, SWINGS, type Lift, type Swing } from "./machines";
import { footing } from "./roads";
import { HOME } from "../homes";
import { catchTime, dropAt, type Drop } from "./drop";

export interface Fault {
  id: string;
  why: string;
}
/** Every errand at `many` moments of its loop: is there something under the feet within a step? */
export const footless = (errands: readonly Errand[], many = 24): Fault[] => {
  const out: Fault[] = [];
  for (const e of errands) {
    for (let k = 0; k < many; k++) {
      const t = (k / many) * e.period - e.offset + e.period * 3;
      const now = where(e, t);
      const y = footing(now.at, t, 0.45, 0.35);
      if (y === null) {
        out.push({ id: e.id, why: `nothing under the feet at ${now.at.map((v) => v.toFixed(1)).join(",")} (${e.reason})` });
        break;
      }
    }
  }
  return out;
};
/**
 * Every errand's ways walked point by point (Hostile Audit 2: 24 moments, even 240, step over short gaps): at every point
 * of every walk and every 0.15 between two (every 0.1 of height on a steep stretch), where the walker really is (a side step across the way, a share of the room
 * there; over a hide its surface), and every place where they stop, something under the feet within a step.
 */
/** One stretch with its side step: the first place with nothing under it within a step (footing), each stretch once. */
const STRETCHES = new Map<string, P3 | null>();
const stretchFoot = (a: P3, b: P3, oa: [number, number], ob: [number, number]): P3 | null => {
  const r = (v: number) => Math.round(v * 100);
  const key = `${r(a[0])},${r(a[1])},${r(a[2])},${r(b[0])},${r(b[1])},${r(b[2])},${r(oa[0])},${r(oa[1])},${r(ob[0])},${r(ob[1])}`;
  const seen = STRETCHES.get(key);
  if (seen !== undefined) return seen;
  let bad: P3 | null = null;
  // every 0.15 along (at a ledge's edge a side step left the ground between two samples 0.3 apart), and every 0.1 of
  // height on a steep stretch
  const n = Math.max(1, Math.ceil(far(a, b) / 0.15), Math.ceil(Math.abs(b[1] - a[1]) / 0.1));
  for (let k = 0; k <= n && !bad; k++) {
    const f = k / n;
    const q: P3 = [a[0] + (b[0] - a[0]) * f + oa[0] + (ob[0] - oa[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f + oa[1] + (ob[1] - oa[1]) * f];
    if (footing(q, 0, 0.45, 0.35) === null) bad = q;
  }
  STRETCHES.set(key, bad);
  return bad;
};
export const footlessWays = (errands: readonly Errand[]): Fault[] => {
  const out: Fault[] = [];
  for (const e of errands) {
    let bad: P3 | null = null;
    for (const s of e.steps) {
      if (bad) break;
      if (s.kind === "do" && !s.role) {
        if (footing(s.at, 0, 0.45, 0.35) === null) bad = s.at;
        continue;
      }
      if (s.kind !== "walk") continue;
      const { pts } = s;
      for (let i = 0; i < Math.max(1, pts.length - 1) && !bad; i++) {
        const j = Math.min(i + 1, pts.length - 1);
        const [a, b] = [pts[i], pts[j]];
        if (s.skins?.[i] && s.skins?.[j]) continue;
        bad = stretchFoot(a, b, sideAt(s, i, 0), sideAt(s, i, 1));
      }
    }
    if (bad) out.push({ id: e.id, why: `nothing under the feet at ${bad.map((v) => v.toFixed(1)).join(",")} (${e.reason})` });
  }
  return out;
};
/** Paths of things that fly, swing or swim: each must keep its room from everything. */
export const blocked = (loops: readonly Loop[], swings: readonly Swing[] = SWINGS): Fault[] => {
  const out: Fault[] = [];
  for (const l of loops) if (!clearOf(densify(l.pts), l.room * 0.9, { ends: 0 })) out.push({ id: l.id, why: "passes through rock, cloth, bone or a cable" });
  for (const s of swings) {
    const path = swingPath(s, 40).map((p): P3 => [p[0], p[1] - HANG + 1.2, p[2]]);
    // Its own landings are on rock: the three points at each end may touch it.
    if (!clearOf(path, 1.4, { rocks: (k) => far([k.x, 0, k.z], [s.a[0], 0, s.a[2]]) < 60 || far([k.x, 0, k.z], [s.b[0], 0, s.b[2]]) < 60, ends: 3 }))
      out.push({ id: s.id, why: "its basket passes through something" });
  }
  return out;
};
/** Everything that moves has a drive of wind, weight or wings; a swing has a hauler at each landing. */
export const undriven = (errands: readonly Errand[], drives = DRIVES, swings: readonly Swing[] = SWINGS, lifts: readonly Lift[] = LIFTS): Fault[] => {
  const out: Fault[] = [];
  const by = new Map(drives.map((d) => [d.id, d]));
  for (const s of swings) {
    const d = by.get(s.id);
    if (!d || !["wind", "weight", "wings"].includes(d.by)) out.push({ id: s.id, why: "moves with nothing to drive it" });
    for (const end of [s.a, s.b]) {
      const hauler = errands.some((e) => e.kind === "hauler" && e.steps.some((st) => st.kind === "do" && far(st.at, end) < 2.5));
      if (!hauler) out.push({ id: s.id, why: `nobody at its landing ${end.map(Math.round).join(",")} to push it off` });
    }
  }
  for (const l of lifts) {
    if (!by.has(l.id)) out.push({ id: l.id, why: "moves with nothing to drive it" });
    if (!errands.some((e) => e.kind === "hauler" && e.steps.some((st) => st.kind === "do" && far(st.at, l.jetty[0]) < 2.5))) out.push({ id: l.id, why: "nobody on its jetty to work the sand" });
  }
  for (const d of drives) if (!["wind", "weight", "wings"].includes(d.by)) out.push({ id: d.id, why: `driven by ${d.by}` });
  return out;
};
/** Everybody outdoors has an errand one can see. */
export const errandless = (errands: readonly Errand[]): Fault[] => {
  const out: Fault[] = [];
  for (const e of errands) {
    const why = !e.reason || /undefined|NaN|null/.test(e.reason) ? "no reason in words"
      : !e.from || !e.to ? "no beginning or end"
        : !e.steps.some((s) => s.kind === "do") ? "nothing to do at either end"
          : !(e.period > 0) || e.steps.some((s) => !(s.dur > 0)) ? "a step that takes no time"
            : e.steps.some((s) => s.kind === "walk" && s.pts.length < 2) ? "a walk that goes nowhere"
              : "";
    if (why) out.push({ id: e.id, why });
  }
  return out;
};
export const unknown = (citizens: readonly Citizen[]): Fault[] => {
  const names = new Set(citizens.map((c) => c.name));
  const out: Fault[] = [];
  for (const c of citizens) {
    const why = !c.home || !c.homePlace || !HOME[c.homeId] ? "no home"
      : !c.job ? "no job"
        : !(c.shift[0] !== c.shift[1]) ? "no shift"
          : c.friends.some((f) => !names.has(f) || f === c.name) ? "a friend who isn't there"
            : !c.grudge ? "no grudge"
              : "";
    if (why) out.push({ id: c.name, why });
  }
  return out;
};
/**
 * The one who falls on purpose is always caught: at every moment of the drop-and-catch the regular has footing (on the
 * rim, walking back over the crown) or is falling with the dragon arriving under them as the fall ends, or rides it.
 */
export const uncaught = (d: Drop | null, many = 400): Fault[] => {
  if (!d) return [{ id: "drop", why: "there is no drop-and-catch" }];
  const out: Fault[] = [];
  // At the end of the fall the faller and the dragon's rider are one: no jump between just before and just after.
  const c = catchTime(d);
  const [before, after] = [dropAt(d, c - 0.001), dropAt(d, c + 0.001)];
  const gap_ = far(before.rider.at, after.rider.at);
  if (before.rider.phase !== "fall" || after.rider.phase !== "ride" || gap_ > 1) out.push({ id: "drop", why: `not caught: ${gap_.toFixed(1)} between the end of the fall and the dragon's back` });
  for (let k = 0; k < many && !out.length; k++) {
    const t = (k / many) * d.period;
    const n = dropAt(d, t);
    if ((n.rider.phase === "wait" || n.rider.phase === "walk") && footing(n.rider.at, t, 0.45, 0.35) === null) out.push({ id: "drop", why: `no footing while it is ${n.rider.phase}ing` });
  }
  return out;
};

// ── stage 2: the crowd ───────────────────────────────────────────────
/**
 * What is said is true both ways: going out the load and the words are the row's way out, coming back its way back,
 * and `said` says the way back while they walk home. A sentence names its own door and its far end.
 */
export const untrue = (errands: readonly Errand[]): Fault[] => {
  const out: Fault[] = [];
  for (const e of errands) {
    if (e.turn === undefined) continue;
    const row = KIND[e.kind as KindId];
    const go = e.steps.find((s) => s.kind === "walk") ?? e.steps[0];
    const home = e.steps[e.turn];
    if (go.kind !== "walk" || home.kind !== "walk") {
      out.push({ id: e.id, why: "its loop does not start with the way out and turn with the way back" });
      continue;
    }
    const why =
      e.back === e.reason ? "says the same going home as going out"
        : row && row.id !== "eggway" && go.load !== row.out ? `carries ${go.load} out where the table says ${row.out}`
          : row && row.id !== "eggway" && home.load !== row.back ? `carries ${home.load} home where the table says ${row.back}`
            : said(e, -e.offset + e.steps.slice(0, e.turn).reduce((s, x) => s + x.dur, 0) + home.dur / 2) !== e.back ? "on the way home it is still said to be going out"
              : said(e, -e.offset + e.steps.slice(0, e.steps.indexOf(go)).reduce((s, x) => s + x.dur, 0) + go.dur / 2) !== e.reason ? "on the way out it is said to be going home"
                : !e.reason.includes(e.to) || !e.back.includes(e.from) ? "a sentence that doesn't name both ends"
                  : "";
    if (why) out.push({ id: e.id, why });
  }
  return out;
};
/**
 * Room for the body and the load all the way, from door to door: at the height of the chest (0.5 over the feet; a
 * grown-up stands 0.85) no rock, cloth, bone or cable within 0.18 of a walker's middle, 0.25 of one carrying something.
 * These are the NPC guide's .32 and .42 (section 3) in Zionnel's units, where people are 0.57 the size of Lavahold's
 * street folk. Every `every`-th point.
 */
export const cramped = (errands: readonly Errand[], every = 3, wider = 1): Fault[] => {
  const out: Fault[] = [];
  for (const e of errands) {
    const why = roomless(e, every, wider);
    if (why) out.push({ id: e.id, why: `${why} (${e.reason})` });
  }
  return out;
};
/** Who walks in a group (children, guests with their guide) never walks through another of the group. */
export const throughCompanions = (errands: readonly Errand[], many = 240): Fault[] => {
  const groups = new Map<string, Errand[]>();
  for (const e of errands) if (e.group) (groups.get(e.group.lead) ?? groups.set(e.group.lead, []).get(e.group.lead)!).push(e);
  const out: Fault[] = [];
  for (const [lead, list] of groups) {
    if (list.length < 2) continue;
    const period = Math.max(...list.map((e) => e.period));
    let worst = Infinity;
    for (let k = 0; k < many; k++) {
      const t = (k / many) * period;
      const now = list.map((e) => where(e, t, false));
      for (let a = 0; a < list.length; a++)
        for (let b = a + 1; b < list.length; b++) {
          if (now[a].hidden || now[b].hidden) continue;
          worst = Math.min(worst, Math.hypot(now[a].at[0] - now[b].at[0], now[a].at[2] - now[b].at[2]) + (Math.abs(now[a].at[1] - now[b].at[1]) > 1.2 ? 9 : 0));
        }
    }
    if (worst < 0.35) out.push({ id: lead, why: `two of the group come within ${worst.toFixed(2)} of each other` });
  }
  return out;
};
/** Who is drawn at a moment (steady: as their hours say, and not inside), with where they are. */
export const crowdAt = (errands: readonly Errand[], hour: number, t: number) => {
  const now: { e: Errand; at: P3; load: string | null; doing: boolean }[] = [];
  for (const e of errands) {
    if (!isOut(e, hour)) continue;
    const n = where(e, t, false);
    if (n.hidden) continue;
    const s = e.steps[n.i];
    const doing = s.kind === "do" && !["stand", "wait", "talk"].includes(s.act);
    now.push({ e, at: n.at, load: n.load, doing });
  }
  return now;
};
export interface Count {
  out: number;
  /** carrying something or at work with the hands */
  busy: number;
  /** by what they stand on: a bridge's id, `stair`, `skin <id>`, a rock family's crown (`crown drum`), `rib street` … */
  on: Map<string, number>;
}
export const countAt = (errands: readonly Errand[], hour: number, t: number): Count => {
  const c: Count = { out: 0, busy: 0, on: new Map() };
  for (const p of crowdAt(errands, hour, t)) {
    c.out++;
    if (p.load || p.doing) c.busy++;
    const g = groundOf(p.at, 0.6, 0.6);
    if (!g) continue;
    const w = WALK.get(g.on);
    const key = w ? (w.kind === "bridge" ? g.on : w.kind) : g.on.includes("/") ? `crown ${ROCK[g.on.split("/")[0]]?.fam}` : g.on;
    c.on.set(key, (c.on.get(key) ?? 0) + 1);
  }
  return c;
};
/**
 * People counted at an hour (stage 2): at noon at least 600 out, four in five busy, at least eight on every well-used
 * bridge, and people on all the city's kinds of ground; in the morning and evening fewer, at three in the night a few.
 */
export const thin = (errands: readonly Errand[], wellUsed: readonly string[], ts = [600, 1300, 2100]): Fault[] => {
  const out: Fault[] = [];
  const noon = ts.map((t) => countAt(errands, 12, t));
  const n = Math.min(...noon.map((c) => c.out));
  if (n < 600) out.push({ id: "noon", why: `only ${n} out at noon` });
  for (const c of noon) if (c.busy < c.out * 0.8) out.push({ id: "noon", why: `only ${c.busy} of ${c.out} carry or do something` });
  for (const id of wellUsed) {
    const least = Math.min(...noon.map((c) => c.on.get(id) ?? 0));
    if (least < 8) out.push({ id, why: `a well-used bridge with only ${least} on it at noon` });
  }
  // The street under the Ribs counts once a walk reaches it (27 Dec it touches none: asked of the lead).
  const ribs = nodeOf("rib street@0");
  const reachable = ribs !== undefined && [...DOOR.values()].slice(0, 1).some((d) => (from(d, 1e9), distTo(ribs) < Infinity));
  const want: [string, number][] = [["stair", 20], ["crown drum", 10], ["jaw", 2], ["skin vermeil", 100], ["gangway", 10], ...(reachable ? [["rib street", 10] as [string, number]] : [])];
  for (const [k, most] of want) {
    const least = Math.min(...noon.map((c) => c.on.get(k) ?? 0));
    if (least < most) out.push({ id: k, why: `only ${least} on ${k} at noon (at least ${most})` });
  }
  const bridges = Math.min(...noon.map((c) => [...c.on.keys()].filter((k) => k.startsWith("bridge-")).length));
  if (bridges < 150) out.push({ id: "bridges", why: `people on only ${bridges} bridges at noon` });
  const at = (h: number) => Math.min(...ts.map((t) => countAt(errands, h, t).out));
  const [m, e, night] = [at(8), at(20), at(3)];
  if (m < n * 0.4) out.push({ id: "8", why: `only ${m} out at 8 (noon ${n})` });
  if (e < n * 0.2 || e > n * 0.8) out.push({ id: "20", why: `${e} out at 20 (noon ${n})` });
  if (night < 20 || night > n * 0.2) out.push({ id: "3", why: `${night} out at 3 in the night (noon ${n})` });
  return out;
};
/**
 * Nobody appears or vanishes in the open: frame by frame over the change of the hour, each change of who is drawn
 * (`shown`, as index.ts decides it) happens while they are inside their door.
 */
export const inTheOpen = (errands: readonly Errand[], shown = nextShown, from = 18.4, to = 19.6, seconds = 1800): Fault[] => {
  const out: Fault[] = [];
  for (const e of errands) {
    if (!e.steps.some((s) => s.kind === "in")) continue;
    let vis = isOut(e, from);
    for (let f = 1; f <= seconds; f++) {
      const t = f;
      const hour = from + ((to - from) * f) / seconds;
      const next = shown(e, vis, isOut(e, hour), t, false);
      if (next !== vis && !where(e, t, false).hidden) {
        out.push({ id: e.id, why: `${next ? "appears" : "vanishes"} in the open at ${where(e, t, false).at.map((v) => v.toFixed(1)).join(",")}` });
        break;
      }
      vis = next;
    }
  }
  return out;
};
/** Two people next to each other (within `near`) never look the same: calling, coat, sash, skin, hair and its knot. */
export const twins = (errands: readonly Errand[], t = 1000, near = 3): Fault[] => {
  const crowd = crowdAt(errands, 12, t);
  const out: Fault[] = [];
  const key = (e: Errand) => [e.who.calling, e.who.coat.getHexString(), e.who.sash.getHexString(), e.who.skin.getHexString(), e.who.hair.getHexString(), e.who.hairdo, e.who.child].join(" ");
  const cells = new Map<string, number[]>();
  crowd.forEach((p, i) => {
    const c = `${Math.floor(p.at[0] / near)},${Math.floor(p.at[2] / near)}`;
    (cells.get(c) ?? cells.set(c, []).get(c)!).push(i);
  });
  crowd.forEach((p, i) => {
    const [cx, cz] = [Math.floor(p.at[0] / near), Math.floor(p.at[2] / near)];
    for (let dx = -1; dx <= 1; dx++)
      for (let dz = -1; dz <= 1; dz++)
        for (const j of cells.get(`${cx + dx},${cz + dz}`) ?? []) {
          if (j <= i) continue;
          const q = crowd[j];
          if (far(p.at, q.at) < near && key(p.e) === key(q.e)) out.push({ id: `${p.e.id} ${q.e.id}`, why: "two neighbours alike" });
        }
  });
  return out;
};
/**
 * Feet don't slide: while a foot is down it stays where it is on the ground, to within a centimetre or two, for every
 * calling's gait.
 */
export const sliding = (errands: readonly Errand[], strideBy = 1): Fault[] => {
  const out: Fault[] = [];
  const byCalling = new Map<string, Errand>();
  // (on firm ground: a hide moves under the feet with the wind, and a foot goes with it)
  for (const e of errands) if (e.steps[0]?.kind === "walk" && !byCalling.has(e.who.calling) && !e.who.child && (e.steps[0] as { pts: P3[] }).pts.length > 6 && !(e.steps[0] as { skins?: unknown[] }).skins?.some(Boolean)) byCalling.set(e.who.calling, e);
  for (const [calling, e] of byCalling) {
    const w = e.steps[0] as Extract<Errand["steps"][number], { kind: "walk" }>;
    // Along a straight stretch: the foot's place on the ground, in the walk's own terms.
    const k = e.who.tall * 0.5;
    let worst = 0;
    let downAt: number | null = null;
    let faceAt: number | null = null;
    for (let f = 0; f < 600; f++) {
      const t = -e.offset + f / 60 + 0.5;
      const now = where({ ...e, steps: [{ ...w, speed: w.speed }, ...e.steps.slice(1)] }, t);
      if (now.step === null) break;
      const foot = now.pose.feet[0];
      const along = (w.speed * (t + e.offset)) / strideBy + foot[0] * k;
      // The left foot is flat on the ground from just after it lands until its heel starts to rise (the gait's own
      // phases: down for .58 of a stride, rolling on at first and off at the end).
      const phase = ((now.step % 1) + 1) % 1;
      // Only where the way runs straight: on a bend the body turns over the planted foot.
      if (phase > 0.1 && phase < 0.35 && (faceAt === null || Math.abs(now.face - faceAt) < 0.01)) {
        if (downAt === null) (downAt = along), (faceAt = now.face);
        worst = Math.max(worst, Math.abs(along - downAt));
      } else (downAt = null), (faceAt = null);
    }
    if (worst > 0.01) out.push({ id: calling, why: `a foot slides ${worst.toFixed(3)} while it is down` });
  }
  return out;
};
/**
 * Couriers and skydrays land, load and hand over: at every landing somebody is there, a step from the bird or the
 * cabin, with the hands at it (the letters held out, the baskets hauled), and every flight between is clear of
 * everything but the two places it sits on.
 */
export const unmet = (errands: readonly Errand[], posts: readonly Post[] = POSTS, ferries: readonly Ferry[] = FERRIES): Fault[] => {
  const out: Fault[] = [];
  const check = (id: string, end: "a" | "b", ferry: boolean, at: P3, t: number) => {
    const by = errands.filter((e) => e.post?.id === id && e.post.end === end && isOut(e, 12));
    const there = by.some((e) => {
      const n = where(e, t);
      const s = e.steps[n.i];
      // A handler may be at the cabin or carrying a basket to the stack beside it.
      return !n.hidden && (s.kind === "do" || ferry) && far(n.at, at) < (ferry ? 7 : 3) && landed(e.post!, t);
    });
    if (!there && !out.some((f) => f.id === `${id} ${end}`)) out.push({ id: `${id} ${end}`, why: `lands with nobody there to ${ferry ? "unload it" : "take the letters"}` });
  };
  // Five landings at each end, spread over an hour.
  for (const p of posts)
    for (const end of ["a", "b"] as const) {
      const u = end === "a" ? p.wait / 2 : p.wait * 1.5 + p.atB / p.speed;
      for (const n of [3, 17, 29, 41, 60]) check(p.id, end, false, postAt(p, n * p.period + u).at, n * p.period + u);
      const pts = densify(p.loop.pts).filter((q) => Math.min(far(q, p.a.at), far(q, p.b.at)) > 10);
      if (!clearOf(pts, p.loop.room * 0.9, { ends: 0 })) out.push({ id: p.id, why: "flies through something between its perches" });
    }
  for (const f of ferries) {
    for (const n of [1, 5, 9]) check(f.id, "b", true, f.pad, n * f.period + f.wait * 1.5 + f.atPad / f.speed);
  }
  return out;
};
