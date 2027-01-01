/**
 * Labyrinth, the audit's own checks. Each guards a fault that was found, or could come
 * back. A check for a finding that is still open is written as `test.fails`: it is green while the fault is there,
 * and turns red the moment the fault is fixed, as a reminder to flip it to `test` and close the finding.
 */
import { describe, expect, test } from "vitest";
import { type V3 } from "../src/laby/base";
import { JOINTS, RUNS, type Run } from "../src/laby/glim";
import { Grow, KIND } from "../src/laby/mesh";
import { anwe, elders } from "../src/laby/tree";
import type { Leaves } from "../src/laby/leaves";
import { NODES, WAYS, GENTLE, slopeOf, type Way } from "../src/laby/net";
import { BOUGHS, LIMBS, ELDER, ELDERS, elderMid, elderMost, elderR, type Elder } from "../src/laby/plan";
import { airFree } from "../src/laby/reach";
import { LIANAS } from "../src/laby/vines";
import { hourWays, roads } from "../src/laby/roads";

/** The kinds of what tree.ts draws as wood: bark, and Anwe's own bark. */
const WOODY = new Set([KIND.bark * 12 + 4, KIND.anwe * 12 + 4]);
const T = { timeout: 120_000 };

// ── the glim ─────────────────────────────────────────────────────────
/** Where water or glim starts without anything flowing in: the Underglow, and the rain in the pitcher plants. */
const SOURCE = (j: string) => j === "underglow" || j.startsWith("rain-") || (j.startsWith("spring-") && !j.endsWith("-foot"));
/** Joints that nothing flows into: fed from nowhere. */
export const unfed = (runs: readonly Run[], joints: Iterable<string>) => {
  const fed = new Set(runs.map((r) => r.to));
  return [...joints].filter((j) => !SOURCE(j) && !fed.has(j));
};
/** Whether a drop can go from one joint to another, following the runs. */
export const goes = (runs: readonly Run[], a: string, b: string) => {
  const next = new Map<string, string[]>();
  for (const r of runs) next.set(r.from, [...(next.get(r.from) ?? []), r.to]);
  const seen = new Set([a]);
  const todo = [a];
  while (todo.length) for (const t of next.get(todo.pop()!) ?? []) if (!seen.has(t)) (seen.add(t), todo.push(t));
  return seen.has(b);
};
/** The whole loop of the text, section 3: up, the Kindling, both arms, the Still Heart, the Giving Back. */
const loop = (runs: readonly Run[]) => ({
  thirst: goes(runs, "underglow", "cup-high"),
  kindling: goes(runs, "cup-high", "bowl"),
  dawn: goes(runs, "bowl", "dawn-0") && goes(runs, "dawn-0", "heart") && goes(runs, "dawn-0", "looms"),
  dusk: goes(runs, "bowl", "dusk-0") && goes(runs, "dusk-0", "heart") && goes(runs, "dusk-0", "seedhouse"),
  back: goes(runs, "heart", "underglow"),
});
const closed = (l: ReturnType<typeof loop>) => Object.values(l).every(Boolean);

describe("AUDIT-1: every drop of glim comes from the Tree (closed r5: forks joined by name)", () => {
  test("no joint is fed from nowhere, every joint is reached from the Underglow or the rain, and no run is laid twice", T, () => {
    expect(unfed(RUNS, JOINTS.keys())).toEqual([]);
    const starts = [...JOINTS.keys()].filter(SOURCE);
    expect([...JOINTS.keys()].filter((j) => !starts.some((s) => goes(RUNS, s, j)))).toEqual([]);
    const ids = RUNS.map((r) => r.id);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });
  test("the check sees a joint whose only run in is taken away", T, () => {
    const r = RUNS.find((x) => x.to === "laddering")!;
    expect(unfed(RUNS.filter((x) => x !== r), JOINTS.keys())).toContain("laddering");
  });
});

describe("AUDIT-2: the loop of section 3 is closed, and cutting it shows", () => {
  test("from the Underglow up to the Highest Cup, down both arms to the Still Heart, and back", T, () => {
    expect(loop(RUNS)).toEqual({ thirst: true, kindling: true, dawn: true, dusk: true, back: true });
  });
  test("fails when the Giving Back is cut", T, () => {
    expect(closed(loop(RUNS.filter((r) => r.id !== "lip>underglow")))).toBe(false);
  });
  test("fails when the dawn arm is cut at the Laddering", T, () => {
    expect(loop(RUNS.filter((r) => r.to !== "laddering")).dawn).toBe(false);
  });
  test("fails when the rise to the crown is cut", T, () => {
    expect(loop(RUNS.filter((r) => r.to !== "cup-high")).thirst).toBe(false);
  });
});

// ── what roads() draws ───────────────────────────────────────────────
const noLeaves = { put() {} } as unknown as Leaves;
/** Triangles roads() grows for a list of ways: solid and fine. */
const drawn = (ways: readonly Way[]) => {
  const [g, fine] = [new Grow(), new Grow(62)];
  roads(g, fine, noLeaves, ways);
  return { solid: g.triangles, fine: fine.triangles };
};

describe("AUDIT-3: the day-ways and night-ways can be seen (closed in 549cf06bb: hourWays)", () => {
  const day = WAYS.find((w) => w.hours === "day")!;
  const night = WAYS.find((w) => w.hours === "night")!;
  /** what the world grows for a way: the ordinary roads, and those that keep hours */
  const all = (ways: readonly Way[]) => {
    const g = new Grow();
    hourWays(g, null, ways);
    return drawn(ways).solid + g.triangles;
  };
  test("a leaf bridge of the day and a night vine are grown", T, () => {
    expect(all([day])).toBeGreaterThan(0);
    expect(all([night])).toBeGreaterThan(0);
  });
  test("fails on the city as it was, with roads() only", T, () => {
    expect(drawn([day]).solid + drawn([night]).solid).toBe(0);
  });
});

describe("AUDIT-4: a way steep enough to need steps shows them (closed r6)", () => {
  const extra = (w: Way) => drawn([w]).fine - drawn([{ ...w, steps: false }]).fine;
  /** up to six steep ways of a kind, from all over the list */
  const steepMany = (kind: Way["kind"]) => {
    const all = WAYS.filter((w) => w.hours === "always" && w.kind === kind && w.form !== "ring" && slopeOf(w.pts) > GENTLE + 0.1 && w.long > 12);
    return Array.from({ length: Math.min(6, all.length) }, (_, i) => all[Math.floor((i * all.length) / 6)]);
  };
  test("steep vines, roots and branches all grow steps", T, () => {
    for (const kind of ["vine", "root", "branch"] as const) {
      const list = steepMany(kind);
      expect(list.length, kind).toBeGreaterThan(0);
      expect(list.filter((w) => extra(w) <= 0).map((w) => `${kind} ${w.id}`)).toEqual([]);
    }
  });
  test("the measure sees a way drawn without its steps", T, () => {
    expect(extra({ ...steepMany("vine")[0], steps: false })).toBe(0);
  });
});

// ── nothing goes through a trunk ─────────────────────────────────────
/** How far a point is inside an Elder's bark, at its own turn; below 0 it is outside. */
const inside = (e: Elder, p: V3) => {
  const m = elderMid(e, p[1]);
  return elderR(e, Math.atan2(p[0] - m[0], p[2] - m[2]), p[1]) - Math.hypot(p[0] - m[0], p[2] - m[2]);
};
const near = (e: Elder, p: V3) => p[1] >= 0 && p[1] <= e.h * 0.9 && Math.abs(p[0] - e.x) < 40 && Math.abs(p[2] - e.z) < 40;
/** Two Elders that have grown into each other at a height: a coil round one must pass the other's bark. */
const fused = (a: Elder, b: Elder, y: number) => {
  const [ma, mb] = [elderMid(a, y), elderMid(b, y)];
  return Math.hypot(ma[0] - mb[0], ma[2] - mb[2]) < elderMost(a, y) + elderMost(b, y);
};
/** Ways that run deeper than `most` into the bark of an Elder they don't belong to, nor that has fused with theirs. */
export const throughTrunks = (ways: readonly Way[], most: number) =>
  ways
    .filter((w) => w.hours === "always")
    .filter((w) => {
      const own = [w.on, NODES[w.a].on, NODES[w.b].on].filter((x): x is string => !!x);
      return w.pts.some((p) =>
        ELDERS.some((e) => !own.includes(e.id) && near(e, p) && inside(e, p) > most && !own.some((o) => ELDER[o] && fused(ELDER[o], e, p[1]))),
      );
    })
    .map((w) => w.id);
/** Open channels and falls that run deeper than `most` into the bark of an Elder that isn't theirs. */
export const flumesThrough = (runs: readonly Run[], most: number) =>
  runs
    .filter((r) => r.kind === "channel" || r.kind === "fall")
    .filter((r) =>
      r.pts.some((p) =>
        ELDERS.some(
          (e) =>
            r.on !== e.id &&
            r.on !== `flume-${e.id}` &&
            !r.from.startsWith(`${e.id}-`) &&
            !r.to.startsWith(`${e.id}-`) &&
            near(e, p) &&
            inside(e, p) > most &&
            // a groove round a trunk may cross the bark of one that has grown into it
            !(ELDER[r.on] && fused(ELDER[r.on], e, p[1])),
        ),
      ),
    )
    .map((r) => r.id);

describe("AUDIT-5: roads and flumes pass Elders, never through them", () => {
  test("no road runs 2 units into the bark of an Elder that isn't its own (closed r6)", T, () => {
    expect(throughTrunks(WAYS, 2)).toEqual([]);
  });
  test("no cane flume or channel runs 1 unit into another Elder's bark (closed r8)", T, () => {
    expect(flumesThrough(RUNS, 1)).toEqual([]);
  });
  test("the checks see a road and a flume laid straight through a trunk", T, () => {
    const e = ELDERS.find((x) => !x.bough && x.h > 80)!;
    const y = e.h * 0.3;
    const m = elderMid(e, y);
    const line: V3[] = Array.from({ length: 9 }, (_, i) => [m[0] - 20 + i * 5, y, m[2]]);
    const w = WAYS.find((x) => x.hours === "always" && x.form === "span" && !x.on)!;
    const a = NODES.findIndex((n) => n.on === "anwe");
    expect(throughTrunks([{ ...w, a, b: a, on: null, pts: line }], 2)).toEqual([w.id]);
    expect(flumesThrough([{ id: "planted", from: "x", to: "y", kind: "channel", pts: line, w: 0.5, water: false, on: "flume-planted" }], 1)).toEqual(["planted"]);
  });
});

// ── free air, as the life lane's flyers ask for it ───────────────────
describe("AUDIT-6: airFree() sees the wood a flyer would hit", () => {
  /** the middle of a bough's or limb's wood: the tube limbBody grows sits under the street */
  const inWood = (b: { pts: V3[]; half: (t: number) => number }, t: number): V3 => {
    const j = Math.round(t * (b.pts.length - 1));
    const p = b.pts[j];
    return [p[0], p[1] - b.half(t) * 0.62, p[2]];
  };
  test("no point inside one of Anwe's boughs or limbs is free air (closed r5)", T, () => {
    const free = [...BOUGHS, ...LIMBS].flatMap((b) => [0.2, 0.4, 0.6, 0.8].filter((t) => airFree(inWood(b, t), 1)).map((t) => `${b.id}@${t}`));
    expect(free).toEqual([]);
  });
  test("no point on a liana is free air (closed r5)", T, () => {
    expect(LIANAS.flatMap((l) => l.pts.filter((_, i) => i % 3 === 0)).filter((p) => airFree(p, 0.4)).length).toBe(0);
  });
  test("it does see Anwe's trunk and a road", T, () => {
    expect(airFree([0, 100, 0], 1)).toBe(false);
    const w = WAYS.find((x) => x.form === "span" && x.hours === "always")!;
    expect(airFree(w.pts[w.pts.length >> 1], 1)).toBe(false);
  });
  /**
   * The share of the wood that tree.ts really draws, a step inside its skin, that a check calls free air. Only wood at
   * least a unit thick counts (still inside 1.0 below the skin): the lead decided tubes thinner than 0.5 are no
   * obstacle (b039d5b6b), and laby-audit-life.test.ts AUDIT-6b still flies every route against all drawn bark.
   */
  const barkFree = (free: (p: V3, r: number) => boolean) => {
    const g = new Grow();
    const stub = new Proxy({ tufts: [], mirror: [] }, { get: (t: Record<string, unknown>, k: string) => (k in t ? t[k] : () => {}) }) as unknown as Leaves;
    anwe(g, stub);
    elders(g, stub);
    let [all, out] = [0, 0];
    for (const c of g.chunks.values())
      for (let v = 0; v < c.count; v += 11) {
        if (!WOODY.has(c.col.a[v * 4 + 3])) continue;
        const n = [0, 1, 2].map((k) => c.nor.a[v * 4 + k] / 127);
        const at = (d: number) => [0, 1, 2].map((k) => c.pos.a[v * 3 + k] + n[k] * d) as V3;
        all++;
        if (free(at(-0.15), 0.1) && !free(at(-1), 0.1)) out++;
      }
    return out / all;
  };
  test("at most 2% of the drawn wood of Anwe and the Elders a unit thick or more is free air (closed r7)", T, () => {
    expect(barkFree(airFree)).toBeLessThanOrEqual(0.02);
  });
  test("the measure fails on a check that sees only a skin, no wood inside it", T, () => {
    // free just under the skin, not deeper: what a check sees when it misses the outer unit of every limb
    let k = 0;
    expect(barkFree(() => (k++ % 2 === 0))).toBeGreaterThan(0.02);
  });
});

