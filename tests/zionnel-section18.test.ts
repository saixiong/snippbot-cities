/**
 * Section 18 of the brief, line by line ("Automatic checks for the whole city, each proven to fail on a planted fault"),
 * in one file (rules lane, 28 Dec, from the overall lead). Where another file already checks a line in more depth it is
 * named; here each line is checked on the whole city as it stands and shown to fail on a fault planted for it.
 *
 * 1. every cable, skin and bridge has real anchors at both ends or all around
 * 2. every load can be traced to rock
 * 3. every balanced rock has its weight over its foot, and every Leaner touches its support
 * 4. every home can be reached on foot from the central market, at high tide as well as low
 * 5. every moving machine traces back to wind, weight or wings
 * 6. no flyer, swing or skiff passes through stone, cloth or cable
 * 7. footing under every walker at every hour, except those falling on purpose, who are always caught
 * 8. no quick egg passes the Listening House
 * 9. people are on every level in use, with a visible errand for everybody outdoors
 */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { add, cos, sin, sub, TAU, wrap, type P3 } from "../src/zion/base";
import { BONES } from "../src/zion/guest";
import { HOMES } from "../src/zion/homes";
import { between, fromSkin, ROCK, ROCKS, SKINS, type Rock } from "../src/zion/plan";
import { BRIDGES, mastOf, offBody, ROPES, RUNS, STOP, TENT, tentAt, type Bridge, type Rope, type Run } from "../src/zion/ropes";
import { offWeight, underOf } from "../src/zion/stack";
import { MIDNIGHT, NOON, place, type Body } from "../src/zion/stone";
import { topAt } from "../src/zion/strewn";
import { groundUnder, WALKS, footing, type Walk } from "../src/zion/ways";
import { TOWNS } from "../src/zion/tents";

/** Masses with no rock under their foot (tests/zion-rest.test.ts's rule): out of the fog, nothing below them. */
const floating = (rocks: readonly Rock[]) => {
  const out: string[] = [];
  for (const k of rocks)
    k.bodies.forEach((b: Body, i) => {
      if (b.lo < -30 || (b.aside && b.lo <= 30)) return;
      let over = 0;
      for (let j = 0; j < 9; j++) {
        const [a, f] = [(j / 8) * TAU, j === 8 ? 0 : 0.3];
        const p = place(b, [sin(a) * b.r * f, b.lo, cos(a) * b.r * f]);
        if (k.bodies.some((o, oi) => oi !== i && o.lo < b.lo - 1 && topAt(o, p[0], p[2]) >= b.lo - 2.5 && topAt(o, p[0], p[2]) <= Math.max(b.top, b.lo + 16))) over++;
      }
      if (over === 0) out.push(`${k.id}/${i}`);
    });
  return out;
};
const toSegment = (p: P3, a: P3, b: P3) => {
  const d = sub(b, a);
  const l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
  const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / l)) : 0;
  return Math.hypot(p[0] - a[0] - d[0] * t, p[1] - a[1] - d[1] * t, p[2] - a[2] - d[2] * t);
};

describe("section 18 of the brief", () => {
  it("1. ties every cable, skin and bridge to real anchors at both ends or all around", () => {
    /** How far an end is from what it is tied to (0 or less: on it). */
    const off = (tie: Rope["from"], p: P3): number => {
      if ("rock" in tie) {
        const b = ROCK[tie.rock]?.bodies[tie.body];
        if (!b) return Infinity;
        // a pin up to 4 inside the rock is a bolt in its hole; between the mass's foot and its top
        const g = offBody(tie, p);
        return p[1] < b.lo - 0.5 || p[1] > b.top + 0.5 || g < -4 ? Infinity : g;
      }
      if ("skin" in tie) {
        const s = SKINS.find((k) => k.id === tie.skin);
        if (!s) return Infinity;
        const { k, y } = fromSkin(s, p[0], p[2]);
        // on the hide's laced rim, or (a guy) on the hem of its tent's cloth
        if (Math.abs(k - 1) < 0.12 && Math.abs(p[1] - y) < 3) return 0;
        return k < 1.15 && Math.abs(p[1] - tentAt(TENT[s.id], p[0], p[2]).y) < 3 ? 0 : Infinity;
      }
      if ("pole" in tie) {
        const pole = Object.values(TENT).flatMap((t) => t.poles).find((q) => q.id === tie.pole);
        return pole ? toSegment(p, pole.foot, pole.top) - 1 : Infinity;
      }
      if ("mast" in tie) {
        const st = Object.values(STOP).find((q) => q.rock === tie.mast || q.id === tie.mast);
        const at = st ? st.at : ROCK[tie.mast] ? mastOf(ROCK[tie.mast]) : null;
        return at ? Math.hypot(p[0] - at[0], p[1] - at[1], p[2] - at[2]) - 2 : Infinity;
      }
      if ("bone" in tie) return Math.min(...BONES.map((b) => toSegment(p, b.a, b.b) - b.r)) - 1.5;
      return Infinity;
    };
    const loose = (ropes: readonly Rope[]) => ropes.flatMap((r) => [[r.from, r.a], [r.to, r.b]].filter(([t, p]) => off(t as Rope["from"], p as P3) > 1).map(() => r.id));
    // a bridge's end lies on its rock's crown or landing: not out in the air by more than 1.5 (set into the crown is
    // a landing cut in it, up to 6)
    const bridgeLoose = (bridges: readonly Bridge[]) => bridges.filter((b) => [b.from, b.to].some((e) => !ROCK[e.rock] || offBody(e, e.at) > 1.5 || offBody(e, e.at) < -6)).map((b) => b.id);
    const open = (ropes: readonly Rope[]) =>
      SKINS.flatMap((s) => {
        const qs = ropes.filter((r) => r.kind === "rim" && "skin" in r.from && r.from.skin === s.id).map((r) => wrap(fromSkin(s, r.a[0], r.a[2]).q)).sort((a, b) => a - b);
        let wide = qs.length ? 0 : TAU;
        qs.forEach((q, i) => (wide = Math.max(wide, (i + 1 < qs.length ? qs[i + 1] : qs[0] + TAU) - q)));
        return wide > 0.9 ? [`${s.id} ${wide.toFixed(2)}`] : [];
      });
    expect(ROPES.length).toBeGreaterThan(500);
    expect(loose(ROPES).slice(0, 8)).toEqual([]);
    // (found by this check on 28 Dec: bridge-440 and bridge-552 stood 2.3 and 4.3 off table-156; ropes.ts now moves an
    // end that stands beside its rock onto the nearest landing of the same mass that lies on it)
    expect(bridgeLoose(BRIDGES).slice(0, 8)).toEqual([]);
    expect(open(ROPES)).toEqual([]);
    // the eggline's runs from mast to mast, on rocks that exist
    expect(RUNS.filter((r) => !ROCK[r.from] || !ROCK[r.to]).map((r) => r.id)).toEqual([]);
    // Planted: a cable's end moved six out from its rock into the air; a bridge's end moved six off its rock; half a skin's rim cut.
    const r = ROPES.find((x) => "rock" in x.to)!;
    const m = ROCK[(r.to as { rock: string }).rock].bodies[(r.to as { body: number }).body];
    const away = sub(r.b, [m.x, r.b[1], m.z]);
    const al = Math.hypot(away[0], away[2]) || 1;
    expect(loose([{ ...r, b: add(r.b, [(away[0] / al) * 6, 0, (away[2] / al) * 6]) }])).toEqual([r.id]);
    const b = BRIDGES[0];
    const out = sub(b.to.at, [ROCK[b.to.rock].bodies[b.to.body].x, b.to.at[1], ROCK[b.to.rock].bodies[b.to.body].z]);
    const l = Math.hypot(out[0], out[2]) || 1;
    expect(bridgeLoose([{ ...b, to: { ...b.to, at: add(b.to.at, [(out[0] / l) * 6, 0, (out[2] / l) * 6]) } }])).toEqual([b.id]);
    const v = SKINS.find((s) => s.id === "vermeil")!;
    expect(open(ROPES.filter((x) => !(x.kind === "rim" && "skin" in x.from && x.from.skin === v.id && wrap(fromSkin(v, x.a[0], x.a[2]).q) > 0)))).toHaveLength(1);
  });

  it("2. traces every load to rock: skins by their rim cables, what stands on a skin, homes, bridges, the eggline", () => {
    const trace = (ropes: readonly Rope[], homes = HOMES) => {
      const faults: string[] = [];
      // a skin is held when three or more of its rim cables end on rock
      const held = new Set(SKINS.filter((s) => ropes.filter((r) => r.kind === "rim" && "skin" in r.from && r.from.skin === s.id && "rock" in r.to && ROCK[(r.to as { rock: string }).rock]).length >= 3).map((s) => s.id));
      for (const s of SKINS) if (!held.has(s.id)) faults.push(`skin ${s.id} hangs from no rock`);
      // its tent's poles hang in ropes under the hide, and the town stands on the hide
      for (const t of TOWNS) if (!held.has(t.skin.id) && (t.tents.length || TENT[t.skin.id].poles.length)) faults.push(`the town and poles of ${t.skin.id} on a loose skin`);
      // a home on rock, on a skin that is held, on a bridge between rocks, on a bone in rock
      for (const h of homes) {
        if (h.skin) {
          if (!held.has(h.skin)) faults.push(`${h.id} on a loose skin`);
        } else if (!ROCK[h.rock]) faults.push(`${h.id} on nothing (${h.rock})`);
      }
      for (const b of BRIDGES) if (!ROCK[b.from.rock] || !ROCK[b.to.rock]) faults.push(`${b.id} between no rocks`);
      // every mass of rock on rock, down into the fog (as tests/zion-rest.test.ts)
      faults.push(...floating(ROCKS).map((m) => `${m} on nothing`));
      return faults;
    };
    expect(trace(ROPES)).toEqual([]);
    // Planted: Old Vermeil's rim cables cut (its town, its stall homes and its tent come loose); a home on nothing.
    const cut = trace(ROPES.filter((r) => !(r.kind === "rim" && "skin" in r.from && r.from.skin === "vermeil")));
    expect(cut.some((f) => f.includes("skin vermeil"))).toBe(true);
    expect(cut.some((f) => f.startsWith("stall:vermeil"))).toBe(true);
    expect(trace(ROPES, [...HOMES, { ...HOMES[0], id: "home:planted", rock: "nowhere" }])).toEqual(["home:planted on nothing (nowhere)"]);
    const k = ROCKS.find((r) => r.bodies.length > 2 && r.bodies[1].lo > -30 && !r.bodies[1].aside)!;
    expect(floating([{ ...k, bodies: k.bodies.map((m, i) => (i === 1 ? { ...m, lo: m.lo + 30, top: m.top + 30 } : m)) }])).toContain(`${k.id}/1`);
  });

  it("3. keeps every balanced rock's weight over its foot, and every Leaner on what holds it", () => {
    const worst = () => Math.max(...ROCKS.flatMap((k) => offWeight(k.bodies)));
    const loose = () => ROCKS.filter((k) => k.fam === "leaner").flatMap((k) => (k.on ?? []).filter((id) => between(k.bodies[0], ROCK[id].bodies[0]) > 0.3).map((id) => `${k.id}->${id}`));
    expect(ROCKS.filter((k) => k.fam === "nod").length).toBeGreaterThan(0);
    expect(worst()).toBeLessThan(0.75);
    expect(loose()).toEqual([]);
    // Planted: a Nod's block pushed off its foot by twice the foot's width; a Leaner stood back five from its support.
    const k = ROCKS.find((r) => r.bodies.some((m) => underOf(m)))!;
    const top = k.bodies.find((m) => underOf(m))!;
    const x = top.x;
    top.x += underOf(top)!.r * 2 + top.r;
    try {
      expect(worst()).toBeGreaterThanOrEqual(0.75);
    } finally {
      top.x = x;
    }
    const L = ROCKS.find((r) => r.fam === "leaner" && r.on?.length)!;
    const b = L.bodies[0];
    const [bx, bz] = [b.x, b.z];
    const o = ROCK[L.on![0]].bodies[0];
    const d = Math.hypot(b.x - o.x, b.z - o.z) || 1;
    b.x += ((b.x - o.x) / d) * 5;
    b.z += ((b.z - o.z) / d) * 5;
    try {
      expect(loose().length).toBeGreaterThan(0);
    } finally {
      b.x = bx;
      b.z = bz;
    }
  });

  it("4. reaches every home on foot from the central market at low and at high tide (and fails without its gangways)", () => {
    // As tests/zion-reach.test.ts: open runs of walks between terraces and skins, a home through the run its sill is on.
    const nodeAt = (p: readonly number[]): string | null => groundUnder([p[0], p[1] + 0.3, p[2]], 1.6, 0.6)?.on ?? null;
    const unreached = (walks: readonly Walk[], tide: number) => {
      const open = (y: number) => y >= tide - 1;
      const links = new Map<string, Set<string>>();
      const join = (a: string, b: string) => {
        for (const [p, q] of [[a, b], [b, a]]) links.set(p, (links.get(p) ?? new Set()).add(q));
      };
      const runOf = new Map<string, number[]>();
      for (const w of walks) {
        let run = -1;
        const runs = w.pts.map((p, i) => (open(p[1]) ? (i === 0 || !open(w.pts[i - 1][1]) ? ++run : run) : -1));
        runOf.set(w.id, runs);
        const last = w.pts.length - 1;
        [0, last].forEach((i, end) => {
          if (runs[i] < 0) return;
          const n = w.on?.[end] ?? nodeAt(w.pts[i]);
          if (n) join(`${w.id}#${runs[i]}`, n);
        });
      }
      const seen = new Set(["skin vermeil"]);
      const todo = ["skin vermeil"];
      while (todo.length) for (const n of links.get(todo.pop()!) ?? []) if (!seen.has(n)) seen.add(n), todo.push(n);
      const byId = new Map(walks.map((w) => [w.id, w]));
      return HOMES.filter((h) => {
        const f = footing(h.sill, 1.2, 0.8);
        if (!f || !open(f.y)) return true;
        const w = byId.get(f.on);
        if (!w) return !seen.has(f.on);
        let k = 0;
        w.pts.forEach((p, i) => {
          if (Math.hypot(p[0] - h.sill[0], p[2] - h.sill[2]) < Math.hypot(w.pts[k][0] - h.sill[0], w.pts[k][2] - h.sill[2])) k = i;
        });
        const r = runOf.get(w.id)![k];
        return r < 0 || !seen.has(`${w.id}#${r}`);
      }).map((h) => h.id);
    };
    expect(unreached(WALKS, NOON)).toEqual([]);
    expect(unreached(WALKS, MIDNIGHT)).toEqual([]);
    // and on the skins, from every gate a lane three bodies wide to the market ring (tests/zionnel-tents.test.ts)
    // Planted: the market's gangways taken away.
    expect(unreached(WALKS.filter((w) => !(w.kind === "gangway" && w.ends[1] === "skin vermeil")), NOON).length).toBeGreaterThan(HOMES.length / 2);
  });

  it("5, 6, 7, 9. drives every machine by wind, weight or wings; lets nothing fly through anything; keeps footing; gives everybody outdoors an errand", async () => {
    // The same checks as tests/zion-life.test.ts, on the whole city.
    const { footless, blocked, undriven, errandless, uncaught } = await import("../src/zion/life/checks");
    const { ERRANDS } = await import("../src/zion/life/errands");
    const { DRIVES, SWINGS } = await import("../src/zion/life/machines");
    const { Beasts } = await import("../src/zion/life/beasts");
    const { loopOf } = await import("../src/zion/life/flight");
    const { DROP } = await import("../src/zion/life/drop");
    // 5
    expect(DRIVES.length).toBeGreaterThan(0);
    expect(undriven(ERRANDS)).toEqual([]);
    expect(undriven(ERRANDS, [...DRIVES, { id: "planted", what: "a wheel", by: "nothing" as "wind", seen: "" }]).map((f) => f.id)).toContain("planted");
    // 6
    const beasts = new Beasts(new THREE.MeshStandardMaterial(), new THREE.MeshBasicMaterial(), false);
    const loops = [...beasts.loops.courier, ...beasts.loops.great, ...beasts.loops.dray, ...beasts.loops.cliff, ...beasts.loops.wyrm];
    expect(loops.length).toBeGreaterThan(10);
    expect(blocked(loops)).toEqual([]);
    const sunk = loopOf("planted", beasts.loops.courier[0].pts.map((p) => [p[0], p[1] - 60, p[2]]), 2.5);
    expect(blocked([sunk], []).map((f) => f.id)).toEqual(["planted"]);
    if (SWINGS.length) {
      const s = SWINGS[0];
      expect(blocked([], [{ ...s, id: "through", b: [s.a[0] + (s.a[0] - s.b[0]), s.b[1], s.a[2] + (s.a[2] - s.b[2])] as P3 }]).length).toBeGreaterThan(0);
    }
    // 7: footing at every hour; who falls on purpose is caught (when the city has its drop-and-catch)
    expect(footless(ERRANDS).slice(0, 5)).toEqual([]);
    const some = ERRANDS.filter((e) => e.kind === "porter").slice(0, 20);
    expect(footless(some.map((e) => ({ ...e, steps: e.steps.map((st) => (st.kind === "walk" ? { ...st, pts: st.pts.map((p) => [p[0], p[1] + 1.5, p[2]] as P3) } : st)) }))).length).toBeGreaterThan(some.length * 0.6);
    if (DROP) {
      expect(uncaught(DROP)).toEqual([]);
      expect(uncaught({ ...DROP, dCatch: DROP.dCatch + 20 }).length).toBe(1);
    }
    // 9 (outdoors): an errand with a reason, a beginning and an end for everybody
    expect(ERRANDS.length).toBeGreaterThan(600);
    expect(errandless(ERRANDS)).toEqual([]);
    expect(errandless([{ ...ERRANDS[0], reason: "" }]).length).toBe(1);
  }, 900_000);

  it("8. lets no quick egg pass the Listening House", () => {
    // Wild eggs (quick and still together) travel only from the Ledges to the Listening House; after it only still
    // eggs go on, the quick go back to the nests. (The rules in Python hold the same law: zionnel.py, its tests.)
    const quickPast = (runs: readonly Run[]) => {
      const toListening = new Set<string>();
      const todo = [STOP.ledges.rock];
      while (todo.length) {
        const here = todo.pop()!;
        if (here === STOP.listening.rock || toListening.has(here)) continue;
        toListening.add(here);
        for (const r of runs) if (r.load === "eggs" && r.from === here) todo.push(r.to);
      }
      return runs.filter((r) => r.load === "eggs" && (r.from === STOP.listening.rock || !toListening.has(r.from) || ![...toListening, STOP.listening.rock].includes(r.to))).map((r) => r.id);
    };
    expect(RUNS.some((r) => r.from === STOP.listening.rock && r.load === "still")).toBe(true);
    expect(quickPast(RUNS)).toEqual([]);
    // Planted: the run out of the Listening House carries every egg it got, quick ones too.
    const out = RUNS.find((r) => r.from === STOP.listening.rock && r.load === "still")!;
    expect(quickPast(RUNS.map((r) => (r === out ? { ...r, load: "eggs" as const } : r)))).toEqual([out.id]);
  });

  it("9. has people on every level in use (every eighth home of the city, at 8, 20 and 3)", async () => {
    // tests/zion-rooms.test.ts does every home; here a share of them, so that this file stays quick.
    const { peopled } = await import("../src/zion/rooms/check");
    const { homesOf } = await import("../src/zion/rooms/index");
    const { planOf } = await import("../src/zion/rooms/layout");
    const { householdOf } = await import("../src/zion/rooms/names");
    const { sceneAt } = await import("../src/zion/rooms/people");
    const { shapeOf } = await import("../src/zion/rooms/shape");
    const homes = homesOf({ homes: HOMES }).filter((_, i) => i % 8 === 0);
    const plan = (s: (typeof homes)[number]) => planOf(s, homes, shapeOf, householdOf);
    const faults: string[] = [];
    for (const h of homes) for (const hr of [8, 20, 3]) faults.push(...peopled(h, sceneAt(h, shapeOf(h), plan(h), householdOf(h), hr), hr, plan(h)));
    expect(homes.length).toBeGreaterThan(80);
    expect(faults.slice(0, 10)).toEqual([]);
    // Planted: a home whose people all stayed out.
    const h = homes.find((x) => !x.skin)!;
    const sc = sceneAt(h, shapeOf(h), plan(h), householdOf(h), 20);
    expect(peopled(h, { ...sc, placed: [] }, 20, plan(h)).length).toBeGreaterThan(0);
  }, 900_000);
});
