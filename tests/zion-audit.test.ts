/**
 * The audit lane's checks of faults that could come back. Each check is a function run
 * on the city as built and on a copy with a fault planted in it, where it must fail: so none of them can pass by
 * being unable to fail.
 */
import { describe, expect, it } from "vitest";
import { add, far, mix, sub, TAU, wrap, type P3 } from "../src/zion/base";
import { FANGS, type Fang } from "../src/zion/dragon";
import { between, fromSkin, ROCKS, SKINS, toRock } from "../src/zion/plan";
import { BRIDGES, mastOf, offBody, ROPES, RUNS, STOP, TENT, tentAt, toSkull, type Bridge, type Rope, type Run, type Tie } from "../src/zion/ropes";
import { BONES } from "../src/zion/guest";
import { HANG, swingPath, SWINGS, type Swing } from "../src/zion/life/machines";
import { AWNINGS, awningAt, inFang, type Awning } from "../src/zion/skull";
import { DECK } from "../src/zion/spans";
import { offWeight, underOf } from "../src/zion/stack";
import { inSkull, SPIRE_TOP } from "../src/zion/spire";
import { gap, NOON, place } from "../src/zion/stone";
import { HOMES } from "../src/zion/homes";
import { footing, groundUnder, WALKS, type Walk } from "../src/zion/ways";
import { buried, JAW_BONE, STUCK, topAt, WING_BONE } from "../src/zion/strewn";

const rock = (id: string) => ROCKS.find((k) => k.id === id)!;

// ── the way of the egg (section 18.1: follows an egg from nest to kitchen and its shell back, fails when cut) ──
/** The stops an egg passes, in order, or where it got stuck. Runs go from rock to rock; a stop is a rock. */
const follow = (runs: Run[]) => {
  const next = new Map<string, Run[]>();
  for (const r of runs) next.set(r.from, [...(next.get(r.from) ?? []), r]);
  /** The rocks from `a` to `b` on runs carrying one of `loads`, by the fewest runs, or null. */
  const way = (a: string, b: string, loads: string[]) => {
    const came = new Map<string, Run>();
    const todo = [a];
    const seen = new Set([a]);
    while (todo.length) {
      const k = todo.shift()!;
      if (k === b) break;
      for (const r of next.get(k) ?? [])
        if (loads.includes(r.load) && !seen.has(r.to)) seen.add(r.to), came.set(r.to, r), todo.push(r.to);
    }
    if (!seen.has(b)) return null;
    const out: Run[] = [];
    for (let k = b; k !== a; k = came.get(k)!.from) out.unshift(came.get(k)!);
    return out;
  };
  const at = (id: string) => STOP[id].rock;
  const legs: [string, string, string[]][] = [
    ["ledges", "listening", ["eggs"]],
    ["listening", "kitchens", ["still"]],
    ["kitchens", "table", ["still"]],
    ["table", "shellworks", ["shell"]],
    ["shellworks", "ledges", ["dust"]],
    ["listening", "spells", ["still"]],
    ["spells", "shellworks", ["shell"]],
  ];
  const broken: string[] = [];
  const path: Run[] = [];
  for (const [a, b, loads] of legs) {
    const w = way(at(a), at(b), loads);
    if (!w) broken.push(`${a} to ${b}`);
    else path.push(...w);
  }
  return { broken, path };
};
/** Each run a rope from the mast on its first rock to the mast on its second, hanging, not straight. */
const tied = (runs: Run[]) =>
  runs.filter((r) => far(r.rope.a, mastOf(rock(r.from))) > 0.01 || far(r.rope.b, mastOf(rock(r.to))) > 0.01 || !(r.rope.sag > 0)).map((r) => r.id);
/**
 * After the Listening House nothing but still eggs, shells and dust: no quick egg passes it. Read from where the runs go,
 * not from their names (Hostile Audit, 28 Dec: a quick egg carried straight from the Ledges to the Kitchens under the
 * name "egg ledges-listening" got through): a run of quick eggs starts at no stop but the Ledges' rock or a rock on the
 * way, ends at no stop but the Listening House, and lies on a way of quick eggs from the Ledges to the House.
 */
const quickPast = (runs: Run[], all: Run[] = runs) => {
  const stops = new Set(Object.values(STOP).map((s) => s.rock));
  const [ledges, house] = [STOP.ledges.rock, STOP.listening.rock];
  const eggs = all.filter((r) => r.load === "eggs");
  const reach = (start: string, step: (r: Run) => [string, string]) => {
    const seen = new Set([start]);
    for (let grew = true; grew; ) {
      grew = false;
      for (const r of eggs) {
        const [a, b] = step(r);
        if (seen.has(a) && !seen.has(b)) seen.add(b), (grew = true);
      }
    }
    return seen;
  };
  const fromLedges = reach(ledges, (r) => [r.from, r.to]);
  const toHouse = reach(house, (r) => [r.to, r.from]);
  return runs
    .filter((r) => r.load === "eggs")
    .filter((r) => r.from === house || (stops.has(r.from) && r.from !== ledges) || (stops.has(r.to) && r.to !== house) || !fromLedges.has(r.from) || !toHouse.has(r.to))
    .map((r) => r.id);
};

/**
 * tests/zion-reach.test.ts's own model of reaching homes on foot (copied from 60f2f992a so a walk list can be passed):
 * walks join the ground they name or stand on, in runs above the fog; a home is reached through what its sill is on.
 */
const nodeAt = (p: readonly number[]): string | null => groundUnder([p[0], p[1] + 0.3, p[2]], 1.6, 0.6)?.on ?? null;
const unreachedHomes = (walks: readonly Walk[], tide: number) => {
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

/**
 * Where one cannot step between a bone bridge's walk and the crown it rests on (AUDIT.md A3): each end of the walk at
 * most 0.6 over the crown under it (the city's own step, ways.ts `footing(p, 1.5, 0.6)`) and not more than 1.5 under it;
 * and, for the wing bone, no bone more than 0.3 over the walk, as bones.ts draws it since 603bcae30 (a tube of radius r
 * round `lerp(a, b, t) + 1.6 sin(pi t)`, and at each end a ball of 1.55 r squashed to 0.55 of its height).
 */
const boneBridgeFaults = (pts: { wing: P3[]; jaw: P3[] }) => {
  const out: string[] = [];
  for (const [s, w] of [[WING_BONE, pts.wing], [JAW_BONE, pts.jaw]] as const)
    for (const p of [w[0], w[w.length - 1]]) {
      const k = [s.rocks[0], s.rocks[1]].map((r) => ROCKS.find((x) => x.id === r)!).sort((a, b) => Math.hypot(a.x - p[0], a.z - p[2]) - Math.hypot(b.x - p[0], b.z - p[2]))[0];
      const d = p[1] - topAt(k.bodies[k.crown], p[0], p[2]);
      if (!(d <= 0.6 && d > -1.5)) out.push(`${s.id} end over ${k.id}: ${d.toFixed(2)}`);
    }
  const s = WING_BONE;
  const R = s.r * 1.55;
  pts.wing.forEach((p, i) => {
    const t = i / (pts.wing.length - 1);
    let top = s.a[1] + (s.b[1] - s.a[1]) * t + 1.6 * Math.sin(Math.PI * t) + s.r;
    for (const e of [s.a, s.b]) {
      const d = Math.hypot(p[0] - e[0], p[2] - e[2]);
      if (d < R) top = Math.max(top, e[1] + 0.55 * Math.sqrt(R * R - d * d));
    }
    if (top - p[1] > 0.3) out.push(`wing bone ${(top - p[1]).toFixed(2)} over the walk at t ${t.toFixed(2)}`);
  });
  return out;
};

/**
 * Bridges as long as the wing bone or longer that are spans, not climbs (AUDIT.md A17). The wing bone keeps the
 * Collarbone's fame as the longest single bridge (USER_DIRECTION_DRAGON); only an island's hanging stair or ladder may
 * run longer, and only while it climbs: rising at least half its run, as steep as an ordinary stair (the lead's rule
 * in ropes.ts since 164f2d31e; the audit had first asked 45 degrees, steeper than any common stair).
 */
const longSpans = (bridges: readonly Pick<Bridge, "id" | "kind" | "from" | "to">[]) => {
  const wing = far(WING_BONE.a, WING_BONE.b);
  return bridges
    .filter((b) => {
      const run = Math.hypot(b.to.at[0] - b.from.at[0], b.to.at[2] - b.from.at[2]);
      const up = Math.abs(b.to.at[1] - b.from.at[1]);
      if (Math.hypot(run, up) < wing) return false;
      return !(b.kind === "stairs" || b.kind === "ladders") || up < run / 2;
    })
    .map((b) => b.id);
};

/**
 * Gaps in the drawn deck of the pieced bridges (AUDIT.md A26): spans.ts DECK says, per kind, how far apart its pieces
 * are and how long each is along the walk (each(every) puts n = round(length / every) pieces evenly); spans.ts draws
 * the spine and ladders decks from it. A gap over 0.35 (70 cm) is a step over air.
 */
const deckGaps = (deck: Partial<Record<string, [number, number]>>) =>
  BRIDGES.flatMap((b) => {
    const p = deck[b.kind];
    if (!p) return [];
    const l = far(b.from.at, b.to.at);
    const gap = l / Math.max(1, Math.round(l / p[0])) - p[1];
    return gap > 0.35 ? [`${b.id} ${b.kind}: ${gap.toFixed(2)}`] : [];
  });

describe("zionnel audit", () => {
  it("lets nobody walk over a gap in a pieced deck (AUDIT.md A26)", () => {
    // On a772072b4 a spine deck was a vertebra slab 0.95 long every 1.5 (31 bridges, 1.1 m gaps with walkers over
    // them) and ladders had rungs 0.09 thick every 0.55; fixed in c719114bb (a hide strip along the whole spine deck,
    // rungs every 0.3).
    expect(DECK.spine?.[1]).toBeGreaterThanOrEqual(DECK.spine?.[0] ?? Infinity);
    expect(deckGaps(DECK).slice(0, 6)).toEqual([]);
    // Planted: the decks as drawn on a772072b4.
    expect(deckGaps({ spine: [1.5, 0.95], ladders: [0.55, 0.09] }).length).toBeGreaterThan(100);
  });
  it("keeps the wing bone the longest single bridge: anything as long climbs (AUDIT.md A17)", () => {
    // On ed55d72db 163 of 633 bridges were longer than the wing bone (94.8), on 603bcae30 78 of them nearly level
    // (bridge-454, a "ladder" of 112.1 rising 0.7); fixed in 164f2d31e.
    expect(longSpans(BRIDGES).slice(0, 10)).toEqual([]);
    // Planted: a level "ladder" of 112, and plank bridge as long as the wing bone that climbs steeply.
    const b = BRIDGES[0];
    const at = (x: number, y: number): Bridge["from"] => ({ ...b.from, at: [x, y, 0] });
    expect(longSpans([{ ...b, id: "flat", kind: "ladders", from: at(0, 100), to: at(112, 101) }])).toEqual(["flat"]);
    expect(longSpans([{ ...b, id: "planks", kind: "planks", from: at(0, 100), to: at(80, 160) }])).toEqual(["planks"]);
  });
  it("lets one step from the crown onto the wing bone and the jaw at both ends (AUDIT.md A3)", () => {
    // On ff352aec5 the boards lay 5.58 (wing) and about 5 (jaw) over the crowns with no stair; on 5460a1a20 the jaw's
    // first plank 1.33 over drum-15 and the wing walk inside its end knobs; fixed in 603bcae30 (ends 0.45 over).
    const walk = (id: string) => WALKS.find((w) => w.id === id)!.pts;
    const pts = { wing: walk(WING_BONE.id), jaw: walk(JAW_BONE.id) };
    expect(boneBridgeFaults(pts)).toEqual([]);
    // Planted: the jaw's first plank a unit higher (a 1.45 step), and the wing walk sunk 1 into its bone.
    expect(boneBridgeFaults({ ...pts, jaw: pts.jaw.map((p, i): P3 => (i === 0 ? [p[0], p[1] + 1, p[2]] : p)) }).length).toBe(1);
    expect(boneBridgeFaults({ ...pts, wing: pts.wing.map((p): P3 => [p[0], p[1] - 1, p[2]]) }).length).toBeGreaterThan(0);
  });
  it("starts every tower stair on rock, and reaches every home without any stair that starts in the air (AUDIT.md A18)", () => {
    // On 60f2f992a 222 of 416 stairs started more than 3 above any rock of their tower (beside an overhanging mass,
    // past the terrace's rim), and zion-reach's own model left 127 homes unreached without them; fixed in 11025b082.
    const hanging = (w: Walk) => {
      if (w.kind !== "stair" || !w.on) return false;
      const k = ROCKS.find((r) => r.id === w.on![0].split("/")[0])!;
      const p = w.pts[0];
      for (let dy = 0.3; dy <= 3; dy += 0.3) if (k.bodies.some((b) => gap(b, [p[0], p[1] - dy, p[2]]) < 0)) return false;
      return true;
    };
    const kept = WALKS.filter((w) => !hanging(w));
    expect({ stairsInTheAir: WALKS.length - kept.length, homesCutWithoutThem: unreachedHomes(kept, NOON).length }).toEqual({ stairsInTheAir: 0, homesCutWithoutThem: 0 });
    // Planted: a stair moved 60 out over the fog, away from its tower, hangs in the air. (Lifting one 10 along its own
    // tower's face is no fault: the face is still under it.)
    const s = WALKS.find((w) => w.kind === "stair")!;
    expect(hanging({ ...s, pts: s.pts.map((p): P3 => [p[0] + 60, p[1], p[2] + 60]) })).toBe(true);
  });

  it("follows an egg from the Wild Ledges past the Listening House to the kitchens, the Long Table and the spells, and its shell back as dust", () => {
    expect(follow(RUNS).broken).toEqual([]);
    expect(tied(RUNS)).toEqual([]);
    expect(quickPast(RUNS)).toEqual([]);
    // Planted: each leg of the hungry arm cut in turn breaks the way; a straight cable and a quick egg past the House
    // are refused.
    const used = follow(RUNS).path.filter((r) => r.arm !== "clever");
    for (const cut of used) expect(follow(RUNS.filter((r) => r !== cut)).broken.length, cut.id).toBeGreaterThan(0);
    expect(tied([{ ...RUNS[3], rope: { ...RUNS[3].rope, sag: 0 } }])).toHaveLength(1);
    expect(tied([{ ...RUNS[3], rope: { ...RUNS[3].rope, b: add(RUNS[3].rope.b, [0, 0, 4]) } }])).toHaveLength(1);
    expect(quickPast([{ ...RUNS.find((r) => r.load === "still")!, load: "eggs" }])).toHaveLength(1);
    // Planted (Hostile Audit): a quick egg carried straight from the Ledges to the Kitchens, named like the Ledges' run.
    const egg = RUNS.find((r) => r.load === "eggs")!;
    const straight = { ...egg, id: "egg ledges-listening planted", from: STOP.ledges.rock, to: STOP.kitchens.rock };
    expect(quickPast([straight], [...RUNS, straight])).toEqual(["egg ledges-listening planted"]);
  });

  it("ends every cable tied to rock on that mass, between its foot and its top, not in the air (AUDIT.md A1)", () => {
    // On ff352aec5: 592 of 1689 cables ended more than 1.5 off their mass (rings set below a mass's foot). A pin up to
    // 4 inside the rock is a bolt in its hole; out in the air by more than 1 is the fault.
    const bad = (ropes: typeof ROPES) =>
      ropes.filter((r) => {
        if (!("rock" in r.to)) return false;
        const t = r.to as { rock: string; body: number };
        const b = rock(t.rock).bodies[t.body];
        const g = offBody(t, r.b);
        return r.b[1] < b.lo - 0.5 || r.b[1] > b.top + 0.5 || g > 1 || g < -4;
      });
    expect(bad(ROPES).map((r) => r.id).slice(0, 10)).toEqual([]);
    // Planted: a rim cable's ring moved 5 units out from the rock, and one put under its mass's foot.
    const r = ROPES.find((x) => x.kind === "rim" && "rock" in x.to)!;
    const t = r.to as { rock: string; body: number };
    const b = rock(t.rock).bodies[t.body];
    const out = sub(r.b, [b.x, r.b[1], b.z]);
    const l = Math.hypot(out[0], out[2]);
    expect(bad([{ ...r, b: add(r.b, [(out[0] / l) * 5, 0, (out[2] / l) * 5]) }])).toHaveLength(1);
    expect(bad([{ ...r, b: [r.b[0], b.lo - 3, r.b[2]] }])).toHaveLength(1);
  });

  it("ties every cable's end to what it says it is tied to: skin, pole, mast or bone, as rock is above (Hostile Audit)", () => {
    // Each kind of anchor with its own planted fault. A skin's end lies on its hide's rim (the rim at the hide's height,
    // a guy on the cloth at its hem); a pole's on the pole's foot; a mast's on the mast; a bone's on that bone of
    // the Guest (the Skull by its own solid). On cdfb27c0e: 1211 skin ends, 349 pole ends, 66 mast ends, no bone ends.
    type End = { kind: Rope["kind"]; tie: Tie; at: P3 };
    const ends = (ropes: readonly Pick<Rope, "kind" | "from" | "to" | "a" | "b">[]): End[] =>
      ropes.flatMap((r) => [{ kind: r.kind, tie: r.from, at: r.a }, { kind: r.kind, tie: r.to, at: r.b }]);
    const wrong = (list: End[]) =>
      list.filter(({ kind, tie, at }) => {
        if ("skin" in tie) {
          const s = SKINS.find((x) => x.id === tie.skin);
          if (!s) return true;
          const k = fromSkin(s, at[0], at[2]).k;
          // a rim cable at the hide's rim and height; a guy on the tent's cloth at its hem (ropes.ts: tentAt there)
          if (kind === "rim") return k < 0.93 || k > 1.02 || Math.abs(at[1] - s.y) > 0.5;
          return k < 0.85 || k > 1.02 || Math.abs(at[1] - tentAt(TENT[s.id], at[0], at[2]).y) > 0.3;
        }
        if ("pole" in tie) {
          const p = TENT[tie.pole.split(" pole ")[0]]?.poles.find((q) => q.id === tie.pole);
          return !p || Math.min(far(at, p.foot), far(at, p.top)) > 0.05;
        }
        if ("mast" in tie) {
          const k = ROCKS.find((x) => x.id === tie.mast);
          return !k || far(at, mastOf(k)) > 0.05;
        }
        if ("bone" in tie) {
          if (tie.bone === "skull") return toSkull(at) > 0.6 || toSkull(at) < -1.5;
          const segs = BONES.filter((b) => b.id === tie.bone);
          if (!segs.length) return true;
          const off = Math.min(...segs.map((b) => {
            const d = sub(b.b, b.a);
            const t = Math.max(0, Math.min(1, ((at[0] - b.a[0]) * d[0] + (at[1] - b.a[1]) * d[1] + (at[2] - b.a[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2)));
            return far(at, add(b.a, [d[0] * t, d[1] * t, d[2] * t])) - b.r;
          }));
          return off > 0.8 || off < -1.5;
        }
        return false;
      });
    const all = [...ends(ROPES), ...ends(RUNS.map((r) => r.rope))];
    const count = (k: string) => all.filter((e) => k in e.tie).length;
    console.log("anchors", JSON.stringify({ skin: count("skin"), pole: count("pole"), mast: count("mast"), bone: count("bone") }));
    expect(wrong(all).map((e) => `${JSON.stringify(e.tie)} at ${e.at.map((v) => v.toFixed(1))}`).slice(0, 6)).toEqual([]);
    // Planted, one of each kind: a rim's end 4 out past its hide; a guy's end lifted 6 off its cloth; a stay's end 2 off
    // its pole's foot; an egg rope's end 1 off its mast; a cable tied to a rib 5 out from the bone and one to the Skull
    // 8 out in the air.
    const rim = all.find((e) => e.kind === "rim" && "skin" in e.tie)!;
    const s = SKINS.find((x) => x.id === (rim.tie as { skin: string }).skin)!;
    const out = sub(rim.at, [s.x, rim.at[1], s.z]);
    const lo = Math.hypot(out[0], out[2]);
    const guy = all.find((e) => e.kind === "guy" && "skin" in e.tie)!;
    const stay = all.find((e) => "pole" in e.tie)!;
    const mast = all.find((e) => "mast" in e.tie)!;
    const rib = BONES.find((b) => b.id === "rib")!;
    const planted: End[] = [
      { ...rim, at: add(rim.at, [(out[0] / lo) * 4, 0, (out[2] / lo) * 4]) },
      { ...guy, at: add(guy.at, [0, 6, 0]) },
      { ...stay, at: add(stay.at, [2, 0, 0]) },
      { ...mast, at: add(mast.at, [0, 1, 0]) },
      { kind: "guy", tie: { bone: "rib" }, at: add(rib.a, [0, rib.r + 5, 0]) },
      { kind: "guy", tie: { bone: "skull" }, at: [30, 206 + 140, -60] },
    ];
    expect(wrong(planted)).toHaveLength(planted.length);
    // and the same ends where they belong pass: the rib's own surface, the stay on its foot
    expect(wrong([{ kind: "guy", tie: { bone: "rib" }, at: add(rib.a, [0, rib.r, 0]) }, stay])).toEqual([]);
  });

  it("lets a Long Swing's basket touch no rock but its own two landings (Hostile Audit)", () => {
    // life/checks.ts lets off every rock within 60 of a landing; here only the two rocks the landings stand on, and
    // those only at the three points of each end (as there) and with 0.4 of room between. On cdfb27c0e all are clear.
    const sweep = (s: Swing) => swingPath(s, 40).map((p): P3 => [p[0], p[1] - HANG + 1.2, p[2]]);
    const landings = (s: Swing) => [toRock(s.a, 6).rock, toRock(s.b, 6).rock].filter(Boolean);
    const hits = (s: Swing, path = sweep(s)) => {
      const own = landings(s);
      const out: string[] = [];
      path.forEach((p, i) => {
        if (i < 3 || i > path.length - 4) return;
        const other = toRock(p, 3, (k) => own.includes(k));
        if (other.rock && other.off < 1.4) out.push(`${s.id} point ${i}: ${other.rock.id} ${other.off.toFixed(2)}`);
        const mine = toRock(p, 2);
        if (mine.rock && own.includes(mine.rock) && mine.off < 0.4) out.push(`${s.id} point ${i}: its landing ${mine.rock.id} ${mine.off.toFixed(2)}`);
      });
      return out;
    };
    expect(SWINGS.length).toBeGreaterThan(0);
    expect(SWINGS.flatMap((s) => hits(s))).toEqual([]);
    // Planted: the first swing's middle carried through the body of a rock that is not one of its landings, 40 away.
    const s = SWINGS[0];
    const own = landings(s);
    const mid: P3 = [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2, (s.a[2] + s.b[2]) / 2];
    const third = ROCKS.filter((k) => !own.includes(k)).sort((p, q) => far([p.x, 0, p.z], mid) - far([q.x, 0, q.z], mid))[0];
    const body = third.bodies[0];
    const through = sweep(s).map((p, i, a): P3 => (Math.abs(i - (a.length >> 1)) < 3 ? [body.x, (body.lo + body.top) / 2, body.z] : p));
    expect(hits(s, through).length).toBeGreaterThan(0);
  });

  it("pulls every skin from all sides: no side wider than 0.9 rad without a rim cable (AUDIT.md A2)", () => {
    // On ff352aec5: Skylark had half its rim (3.14) without a cable, The Unpaid Debt 2.51, and six more over 0.9.
    const open = (ropes: typeof ROPES) =>
      SKINS.flatMap((s) => {
        const qs = ropes.filter((r) => r.kind === "rim" && "skin" in r.from && r.from.skin === s.id).map((r) => wrap(fromSkin(s, r.a[0], r.a[2]).q)).sort((a, b) => a - b);
        let wide = qs.length ? 0 : TAU;
        qs.forEach((q, i) => (wide = Math.max(wide, (i + 1 < qs.length ? qs[i + 1] : qs[0] + TAU) - q)));
        return wide > 0.9 ? [`${s.name} ${wide.toFixed(2)}`] : [];
      });
    expect(open(ROPES)).toEqual([]);
    // Planted: Old Vermeil's rim cables on one half of it cut.
    const v = SKINS.find((s) => s.id === "vermeil")!;
    expect(open(ROPES.filter((r) => !(r.kind === "rim" && "skin" in r.from && r.from.skin === v.id && wrap(fromSkin(v, r.a[0], r.a[2]).q) > 0)))).toHaveLength(1);
  });

  it("stands every block round the skull's crown on the spire's top drum (AUDIT.md A12)", () => {
    // On ff352aec5 four of the nine stood on nothing (0 to 6 of 16 foot points over rock); fixed in 5460a1a20.
    const spire = ROCKS.find((k) => k.why === "carries the Skull")!;
    const top = spire.bodies[SPIRE_TOP];
    const over = (b: (typeof top)) => {
      let n = 0;
      for (let j = 0; j < 16; j++) {
        const a = (j / 16) * TAU;
        const p = place(b, [Math.sin(a) * b.r * 0.6, b.lo, Math.cos(a) * b.r * 0.6]);
        const t = topAt(top, p[0], p[2]);
        if (Number.isFinite(t) && t >= p[1] - 1.5) n++;
      }
      return n;
    };
    const blocks = spire.bodies.slice(SPIRE_TOP + 1, SPIRE_TOP + 10);
    expect(blocks.map((b, i) => `block ${i + SPIRE_TOP + 1}: ${over(b)}/16`).filter((s) => +s.split(": ")[1].split("/")[0] < 10)).toEqual([]);
    // Planted: a block moved out past the drum's rim by its drum's radius.
    const b = blocks[0];
    const [x, z] = [b.x, b.z];
    const d = Math.hypot(b.x - top.x, b.z - top.z) || 1;
    b.x += ((b.x - top.x) / d) * top.r;
    b.z += ((b.z - top.z) / d) * top.r;
    try {
      expect(over(b)).toBeLessThan(10);
    } finally {
      b.x = x;
      b.z = z;
    }
  });

  it("lets no awning's cloth lie inside a fang (AUDIT.md A6), measured with skull.ts's own awnings and fangs", () => {
    // On 28d7b7083 all 21 awnings had 3 to 18% of their cloth more than 0.2 inside a fang; fixed in cac976c44, which
    // exports what skull.ts draws (AWNINGS, awningAt, inFang), so this measures the drawing itself.
    const cut = (ws: readonly Awning[]) =>
      ws.filter((w) => {
        for (let a = 0; a <= 24; a++) for (let b = 0; b <= 8; b++) if (inFang(awningAt(w, a / 24, b / 8)) > 0.2) return true;
        return false;
      });
    expect(AWNINGS.length).toBeGreaterThan(15);
    expect(cut(AWNINGS).map((w) => `side ${w.side} awning ${w.i}`)).toEqual([]);
    // Planted: the awnings as tied on 28d7b7083 (at 0.72 of a straight root-to-tip line, falling 3.2 inward).
    const old: Awning[] = [];
    for (const side of [1, -1]) {
      const row = FANGS.filter((f) => Math.sign(f.root[2]) === side && !f.gap).sort((p, q) => q.root[0] - p.root[0]);
      for (let i = 0; i < row.length - 1; i++) {
        const [a, b] = [row[i], row[i + 1]];
        if (Math.abs(a.root[0] - b.root[0]) > 16) continue;
        const [ha, hb] = [mix(a.root[1], a.tip[1], 0.72), mix(b.root[1], b.tip[1], 0.72)];
        const ca: P3 = [mix(a.root[0], a.tip[0], 0.72), ha, mix(a.root[2], a.tip[2], 0.72)];
        const cb: P3 = [mix(b.root[0], b.tip[0], 0.72), hb, mix(b.root[2], b.tip[2], 0.72)];
        const rAt = (f: Fang) => (f.wide / 2) * (1 - 0.88 * Math.pow(0.72, 1.3)) + 0.5;
        const towards = (from: P3, to: P3, by: number): P3 => {
          const l = Math.hypot(to[0] - from[0], to[2] - from[2]) || 1;
          return [from[0] + ((to[0] - from[0]) / l) * by, from[1], from[2] + ((to[2] - from[2]) / l) * by];
        };
        const [pa, pb] = [towards(ca, cb, rAt(a)), towards(cb, ca, rAt(b))];
        old.push({ i, side, pa, pb, inA: [pa[0], ha - 3.2, pa[2] - side * 7], inB: [pb[0], hb - 3.2, pb[2] - side * 7], sag: 1.6 });
      }
    }
    expect(cut(old).length).toBeGreaterThan(15);
  });

  it("keeps the blocks round the skull's crown against the bone, at most half of each inside the skull (AUDIT.md A15)", () => {
    // On 5460a1a20 blocks 4 to 8 were 62 to 92% inside the bone, so none showed round the crown; fixed in cac976c44.
    // Counted as spire.ts counts it: rock inside the bone or the braincase's hollow (inSkull < 0).
    const spire = ROCKS.find((k) => k.why === "carries the Skull")!;
    const share = (b: (typeof spire.bodies)[number]) => {
      let [rock, inside] = [0, 0];
      for (let y = b.lo; y <= b.top; y += 1)
        for (let a = 0; a < 16; a++)
          for (const f of [0.2, 0.5, 0.8]) {
            const q = (a / 16) * TAU;
            const p = place(b, [Math.sin(q) * b.r * f * 1.2, y, Math.cos(q) * b.r * f * 1.2]);
            if (gap(b, p) >= 0) continue;
            rock++;
            if (inSkull(p) < 0) inside++;
          }
      return inside / Math.max(1, rock);
    };
    const blocks = spire.bodies.slice(SPIRE_TOP + 1, SPIRE_TOP + 10);
    expect(blocks.map((b, i) => [i + SPIRE_TOP + 1, Math.round(share(b) * 100)]).filter(([, s]) => s > 50)).toEqual([]);
    // Planted: a block moved to the middle of the top drum, under the skull's crown.
    const top = spire.bodies[SPIRE_TOP];
    const b = blocks[0];
    const [x, z] = [b.x, b.z];
    [b.x, b.z] = [top.x, top.z];
    try {
      expect(share(b)).toBeGreaterThan(0.5);
    } finally {
      [b.x, b.z] = [x, z];
    }
  });

  it("hangs every cable of the city in a curve under its load, none straight", () => {
    const straight = (rs: { id: string; sag: number }[]) => rs.filter((r) => !(r.sag > 0)).map((r) => r.id);
    expect(straight(ROPES)).toEqual([]);
    expect(straight([{ id: "planted", sag: 0 }])).toEqual(["planted"]);
  });

  it("keeps the weight over the contact on every one of the city's own stacked rocks", () => {
    // zion-rocks.test.ts checks 36 stacks made in the test; this checks the 340 the city stands on.
    const worst = () => Math.max(...ROCKS.flatMap((k) => offWeight(k.bodies)));
    expect(worst()).toBeLessThan(0.75);
    // Planted: a mass two storeys up pushed sideways by twice the width of the one it stands on, so the weight on that
    // one lies far beside where it touches the mass below.
    const k = ROCKS.find((r) => r.bodies.some((m) => underOf(m) && underOf(underOf(m)!)))!;
    const top = k.bodies.find((m) => underOf(m) && underOf(underOf(m)!))!;
    const x = top.x;
    top.x += underOf(top)!.r * 2;
    try {
      expect(Math.max(...offWeight(k.bodies))).toBeGreaterThanOrEqual(0.75);
    } finally {
      top.x = x;
    }
  });

  it("lets every Leaner touch what holds it", () => {
    const loose = () =>
      ROCKS.filter((k) => k.fam === "leaner").flatMap((k) => (k.on ?? []).filter((id) => between(k.bodies[0], rock(id).bodies[0]) > 0.3).map((id) => `${k.id}->${id}`));
    expect(loose()).toEqual([]);
    // Planted: the Argument's second half stands back by five units.
    const k = ROCKS.find((r) => r.fam === "leaner" && r.on?.length)!;
    const b = k.bodies[0];
    const [x, z] = [b.x, b.z];
    const o = rock(k.on![0]).bodies[0];
    const d = sub([b.x, 0, b.z], [o.x, 0, o.z]);
    const l = Math.hypot(d[0], d[2]);
    b.x += (d[0] / l) * 5;
    b.z += (d[2] / l) * 5;
    try {
      expect(loose().length).toBeGreaterThan(0);
    } finally {
      b.x = x;
      b.z = z;
    }
  });

  it("has a third to nine tenths of every loose bone in rock, measured afresh from its points", () => {
    // zion-dragon.test.ts reads back `inRock`, the number STUCK was filtered on (AUDIT.md A11); this measures it.
    const share = (pts: P3[], id: string) => buried(rock(id), pts);
    const bad = STUCK.filter((s) => {
      const m = share(s.pts, s.rock);
      return m < 1 / 3 || m > 0.9;
    });
    expect(bad.map((s) => `${s.kind} in ${s.rock}`)).toEqual([]);
    // Planted: a bone pulled out of the rock along itself by its own length.
    const s = STUCK[0];
    const d = sub(s.pts[s.pts.length - 1], s.pts[0]);
    expect(share(s.pts.map((p) => add(p, d)), s.rock)).toBeLessThan(1 / 3);
  });
});

// A25, closed on 06a2a0f81 (shots/l8/arena-seat.jpg): the crowd on the stands at the show.
describe("zionnel audit, the Skull's stands", () => {
  it("A25: people sit on the Skull's timber stands, a tenth of every row, all through the show", async () => {
    // Found on a772072b4: the stands (stands.ts) carried nobody; life's crowd stood on the bone tiers under them.
    // Measured here the audit's own way, not with life's row finder: a seat is taken when a seated person's feet point
    // lies within 0.45 across and 0.6 up or down of the seat's hip less the stand's rise, at 15:00 at three moments of
    // the show; every row (stands.ts `row`) must have a tenth of its seats taken at each moment.
    const { ERRANDS, isOut, where } = await import("../src/zion/life/errands");
    const { seats, STAND } = await import("../src/zion/stands");
    const all = seats();
    const perRow = new Map<number, number>();
    for (const s of all) perRow.set(s.row, (perRow.get(s.row) ?? 0) + 1);
    const thinAt = (people: typeof ERRANDS, t: number) => {
      const sat: { at: number[] }[] = [];
      for (const e of people) {
        if (!isOut(e, 15)) continue;
        const n = where(e, t, false);
        if (n.seated !== undefined && !n.hidden) sat.push({ at: n.at });
      }
      const taken = new Map<number, number>();
      for (const s of all) {
        const y = s.hip[1] - STAND.rise;
        if (sat.some((p) => Math.hypot(p.at[0] - s.hip[0], p.at[2] - s.hip[2]) < 0.45 && Math.abs(p.at[1] - y) < 0.6))
          taken.set(s.row, (taken.get(s.row) ?? 0) + 1);
      }
      return [...perRow.entries()].filter(([r, k]) => (taken.get(r) ?? 0) < k / 10).map(([r, k]) => `t ${t} row ${r}: ${taken.get(r) ?? 0} of ${k}`);
    };
    const thin = [600, 1800, 3000].flatMap((t) => thinAt(ERRANDS, t));
    console.log("A25", perRow.size, "rows", all.length, "seats; thin:", thin.length, JSON.stringify(thin.slice(0, 6)));
    expect(thin.slice(0, 6)).toEqual([]);
    // Planted: the crowd of the afternoon gone (only those who aren't watchers), as on a772072b4.
    expect(thinAt(ERRANDS.filter((e) => e.kind !== "spectator"), 600).length).toBeGreaterThan(perRow.size / 2);
  }, 300_000);
});

// A29, closed on 7d5ab21de (life f23b87150): the stands' top rows ended in the open with rails on no posts, and their
// sides were open where a neighbour was lower (06a2a0f81: 35 of 135 sectors more than 1 from the bone, 20 open steps).
// Read from what drawStands itself draws (a recording kit), not from a list beside it: every sector with rows ends in a
// wall at the back of its top row from the bowl's floor to the rail, the rail has a post, and every row a lower
// neighbour lacks is closed by a wall on that edge. Planted fault: the drawing of 06a2a0f81 (rails only, no walls).
describe("zionnel audit, the ends of the Skull's stands", () => {
  it("A29: every stand ends in a wall up to its rail, on a post, and is closed at the side over a lower neighbour", async () => {
    const { sectors, drawStands, rowFront, rowY, at } = await import("../src/zion/stands");
    const { ARENA } = await import("../src/zion/dragon");
    type Q = number[][];
    const record = () => {
      const quads: Q[] = [];
      const beams: Q[] = [];
      const k = new Proxy({}, { get: (_t, m) => (m === "quad" ? (_s: unknown, q: Q) => quads.push(q) : m === "beam" ? (_s: unknown, a: number[], b: number[]) => beams.push([a, b]) : () => undefined) });
      return { k, quads, beams };
    };
    const S = sectors();
    const C = at(0, 0, 0);
    const polar = (p: number[]) => ({ r: Math.hypot(p[0] - C[0], p[2] - C[2]), a: Math.atan2(p[2] - C[2], p[0] - C[0]), y: p[1] });
    const same = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < 1e-3;
    const faults = (quads: Q[], beams: Q[]) => {
      const out: string[] = [];
      const pq = quads.map((q) => q.map(polar));
      for (const [j, s] of S.entries()) {
        if (!s.rows) continue;
        const railY = rowY(s.rows - 1) + 1.0;
        const backs = [rowFront(s.front[0], s.rows), rowFront(s.front[1], s.rows)];
        const wall = pq.some((q) => q.every((p) => (same(p.a, s.a0) && Math.abs(p.r - backs[0]) < 0.05) || (same(p.a, s.a1) && Math.abs(p.r - backs[1]) < 0.05)) && Math.min(...q.map((p) => p.y)) <= ARENA.floor + 0.01 && Math.max(...q.map((p) => p.y)) >= railY - 0.1);
        if (!wall) out.push(`sector ${j}: no wall behind its top row up to the rail`);
        const post = beams.some(([a, b]) => { const [p, q] = [polar(a), polar(b)]; return Math.abs(p.r - q.r) < 0.01 && same(p.a, q.a) && Math.abs(p.r - backs[0] + 0.05) < 0.1 && Math.min(p.y, q.y) <= rowY(s.rows - 1) + 0.01 && Math.max(p.y, q.y) >= railY; });
        if (!post) out.push(`sector ${j}: its rail has no post`);
        for (const [nb, edge, e] of [[S[(j + 1) % S.length], s.a1, 1], [S[(j - 1 + S.length) % S.length], s.a0, 0]] as const)
          for (let i = nb.rows; i < s.rows; i++) {
            const [r0, r1] = [rowFront(s.front[e], i), rowFront(s.front[e], i + 1)];
            const closed = pq.some((q) => q.every((p) => same(p.a, edge)) && Math.min(...q.map((p) => p.r)) <= r0 + 0.01 && Math.max(...q.map((p) => p.r)) >= r1 - 0.01 && Math.max(...q.map((p) => p.y)) >= rowY(i) - 0.01);
            if (!closed) out.push(`sector ${j}: side ${e} open at row ${i}`);
          }
      }
      return out;
    };
    const { k, quads, beams } = record();
    drawStands(k as never, (p) => [p[0], p[1], p[2]]);
    expect(quads.length).toBeGreaterThan(1000);
    const now = faults(quads, beams);
    console.log("A29", S.filter((s) => s.rows).length, "stands", quads.length, "quads; faults", now.length, JSON.stringify(now.slice(0, 4)));
    expect(now.slice(0, 6)).toEqual([]);
    // Planted: the drawing of 06a2a0f81, no back walls, no cheeks over a lower neighbour, rails without posts: drop every
    // quad that stands on the bowl's floor behind the rows and every vertical beam behind them.
    const tall = (q: Q) => Math.min(...q.map((p) => p[1])) <= ARENA.floor + 0.01 && Math.max(...q.map((p) => p[1])) > rowY(0);
    const old = faults(quads.filter((q) => !tall(q)), beams.filter(([a, b]) => Math.abs(a[1] - b[1]) < 0.01));
    expect(old.length).toBeGreaterThan(100);
  }, 300_000);
});
