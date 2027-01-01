/**
 * Labyrinth: the Tree and the density. Each check is shown to fail on a planted fault as well as to pass on the city,
 * so that a check that can't fail is caught. The numbers come from the same sums the drawing reads.
 */
import { describe, expect, test } from "vitest";
import { crossings, emptyAir, longestBare, lonelyDoors, tooSteep, uphill, variety } from "../src/laby/checks";
import { RUNS } from "../src/laby/glim";
import { HOMES } from "../src/laby/homes";
import { bodies, doors, treeNode, trees, trunkDress } from "../src/laby/measure";
import { NODES, WAYS, type Way } from "../src/laby/net";
import { layerAt } from "../src/laby/plan";

const T = { timeout: 120_000 };
const TRUNK = { from: 20, to: 285 };
const AIR = { r: 230, from: 40, to: 290 };

describe("Anwe's trunk has no long bare stretch", () => {
  const perLine = (dress: ReturnType<typeof trunkDress>) =>
    Array.from({ length: 24 }, (_, i) => longestBare(dress.map((d) => ({ ...d, turn: d.turn - (i / 24) * Math.PI * 2 })), { ...TRUNK, lines: 1, wide: Math.PI / 24 }).gap);
  test("up every line round the trunk, homes, gardens, stations or plazas at least every 60 units, 35 on average", T, () => {
    const gaps = perLine(trunkDress());
    expect(Math.max(...gaps)).toBeLessThanOrEqual(60);
    expect(gaps.reduce((a, b) => a + b, 0) / gaps.length).toBeLessThanOrEqual(35);
  });
  test("fails on a trunk with only its boughs and stations, as it was", T, () => {
    const gaps = perLine(trunkDress({ homes: false, gardens: false }));
    expect(Math.max(...gaps)).toBeGreaterThan(60);
  });
});

describe("the air between the floor and the crown is full", () => {
  test("at most 62% of the 10-unit cubes round the Tree hold nothing", T, () => {
    expect(emptyAir(bodies(), AIR)).toBeLessThanOrEqual(0.62);
  });
  test("fails without the giants, the bridges between trees and the lianas", T, () => {
    expect(emptyAir(bodies({ without: (e) => e.h > 165, spans: false, lianas: false }), AIR)).toBeGreaterThan(0.62);
  });
});

describe("the Elders differ and interlock", () => {
  const ok = (v: ReturnType<typeof variety>) =>
    v.habits >= 9 && v.crowns >= 7 && v.kinds >= 40 && v.spread >= 0.3 && v.bands >= 6 && v.sameAsNeighbour <= 0.15 && v.interlocked >= 0.6 && v.leans >= 4;
  test("ten habits, eight crowns, heights over six bands, neighbours rarely alike, most heads in another's", T, () => {
    const v = variety(trees());
    expect(v).toMatchObject({ habits: 10, crowns: 8 });
    expect(ok(v)).toBe(true);
  });
  test("fails on one lollipop repeated", T, () => {
    expect(ok(variety(trees().map((t) => ({ ...t, habit: 0, crown: 1, h: 90, lean: 2 }))))).toBe(false);
  });
  test("fails when they stand apart", T, () => {
    expect(ok(variety(trees().map((t) => ({ ...t, x: t.x * 4, z: t.z * 4 }))))).toBe(false);
  });
});

describe("from every layer, paths cross behind each other", () => {
  const open = WAYS.filter((w) => w.hours === "always");
  const MOST = { Roots: 150, Walks: 900, Caps: 2500, Boughs: 2500, Crown: 1000 } as const;
  const ok = (c: Record<string, number>) => Object.entries(MOST).every(([k, n]) => (c[k] ?? 0) >= n);
  test("crossings, one way over another, in every layer above the water", T, () => {
    const c = crossings(open, layerAt);
    for (const [k, n] of Object.entries(MOST)) expect(c[k] ?? 0, k).toBeGreaterThanOrEqual(n);
  });
  test("fails without the bridges between trees", T, () => {
    expect(ok(crossings(open.filter((w) => w.form !== "span"), layerAt))).toBe(false);
  });
});

describe("two ways out of every door, at every hour", () => {
  const ds = doors();
  test("no door depends on a single piece of road, at midnight, dawn, noon or after dusk", T, () => {
    expect(ds.length).toBeGreaterThan(800);
    for (const h of [0, 6, 12, 19.5]) expect(lonelyDoors(WAYS, NODES.length, ds, treeNode(), h), `at ${h}`).toEqual([]);
  });
  test("fails when one of a door's two twigs is cut", T, () => {
    const home = HOMES.find((h) => WAYS.filter((w) => w.form === "twig" && (w.a === h.door.node || w.b === h.door.node)).length === 2)!;
    const twig = WAYS.find((w) => w.form === "twig" && (w.a === home.door.node || w.b === home.door.node))!;
    expect(lonelyDoors(WAYS.filter((w) => w !== twig), NODES.length, ds, treeNode(), 12)).toContain(home.door.node);
  });
});

describe("every way can be walked", () => {
  test("none steeper than one in one, and every one steeper than gentle has steps", T, () => {
    expect(tooSteep(WAYS)).toEqual({ unwalkable: [], noSteps: [] });
  });
  test("fails on a way that climbs like a ladder", T, () => {
    const w = WAYS.find((x) => x.form === "span" && x.long > 20)!;
    const ladder: Way = { ...w, id: 1e6, steps: false, pts: w.pts.map((p, i) => [p[0], p[1] + i * 3, p[2]]) };
    expect(tooSteep([...WAYS, ladder]).unwalkable).toContain(1e6);
  });
});

describe("glim and water run downhill", () => {
  test("no open channel or fall climbs anywhere", T, () => {
    expect(RUNS.filter((r) => r.kind === "channel").length).toBeGreaterThan(400);
    expect(uphill(RUNS)).toEqual([]);
  });
  test("fails on a channel laid the wrong way round", T, () => {
    const r = RUNS.find((x) => x.kind === "channel" && x.pts.length > 4)!;
    expect(uphill([...RUNS, { ...r, id: "backwards", pts: [...r.pts].reverse() }])).toContain("backwards");
  });
});

describe("no limb ends in a flat cut", () => {
  test("every thick tube of trees, roads, lianas, homes and places tapers or is rounded off", T, async () => {
    const { Grow } = await import("../src/laby/mesh");
    const { Leaves } = await import("../src/laby/leaves");
    const { Lamps } = await import("../src/laby/mesh");
    const { anwe, elders } = await import("../src/laby/tree");
    const { roads } = await import("../src/laby/roads");
    const { vines } = await import("../src/laby/vines");
    const { places } = await import("../src/laby/places");
    const [g, f, l, m] = [new Grow(), new Grow(62), new Leaves(), new Lamps()];
    anwe(g, l);
    elders(g, l);
    roads(g, f, l);
    vines(g, f, l);
    places(g, f, l, m);
    expect(g.open + f.open).toBe(0);
  });
  test("fails on a great limb left open at its end", T, async () => {
    const { Grow } = await import("../src/laby/mesh");
    const g = new Grow();
    g.tube([[0, 0, 0], [0, 0, 10], [0, 0, 20]], 3, 8, { kind: "bark", col: [0.5, 0.4, 0.3] }, { round: false });
    expect(g.open).toBeGreaterThan(0);
  });
});

describe("the light language of the night", () => {
  test("every outdoor light belongs to something and has the colour its meaning allows", { timeout: 300_000 }, async () => {
    const { wrongLights } = await import("../src/laby/checks");
    const { glimColour } = await import("../src/laby/flow");
    const { World } = await import("../src/laby/world");
    const w = new World({ tiny: true });
    const all = w.lamps.all;
    expect(all.length).toBeGreaterThan(3000);
    expect(new Set(all.map((l) => l.means))).toEqual(new Set(["glim", "water", "company", "alone", "path"]));
    expect(wrongLights(all, glimColour)).toEqual([]);
    // fails on a lamp of company that shines blue, and on one that belongs to nobody
    expect(wrongLights([...all, { col: [0.1, 0.3, 1], means: "company", by: "x" }, { col: [1, 0.6, 0.2], means: "company", by: "" }], glimColour)).toHaveLength(2);
  });
});

describe("everything is held up", () => {
  test("every home and place rests on the living thing it says bears it", T, async () => {
    const { unheld } = await import("../src/laby/measure");
    const { SPOTS } = await import("../src/laby/spots");
    expect(unheld(HOMES)).toEqual([]);
    expect(unheld(SPOTS)).toEqual([]);
  });
  test("fails on a home moved ten units away from its support", T, async () => {
    const { unheld } = await import("../src/laby/measure");
    const h = HOMES.find((x) => x.held[0].by.startsWith("elder"))!;
    expect(unheld([{ id: h.id, held: h.held.map((x) => ({ ...x, at: [x.at[0] + 10, x.at[1] + 10, x.at[2] + 10] as [number, number, number] })) }])).toEqual([h.id]);
  });
});

describe("glim and water lie on something all the way", () => {
  test("every open channel lies on bark, a bough, a cap, a station or a hung flume", T, async () => {
    const { unsupportedRuns } = await import("../src/laby/measure");
    expect(unsupportedRuns(RUNS)).toEqual([]);
  });
  test("fails on a channel lifted into the air", T, async () => {
    const { unsupportedRuns } = await import("../src/laby/measure");
    const r = RUNS.find((x) => x.kind === "channel" && x.on === "anwe")!;
    expect(unsupportedRuns([{ ...r, pts: r.pts.map((p) => [p[0] * 1.3, p[1], p[2] * 1.3] as [number, number, number]) }]).map((x) => x.id)).toEqual([r.id]);
  });
});

describe("close a channel and what it feeds goes dark", () => {
  test("closing the dusk arm darkens its stations and the Still Heart's dusk side, and nothing of the dawn arm", T, async () => {
    const { closeRuns } = await import("../src/laby/flow");
    const off = closeRuns(new Set(["dusk"]));
    expect([...off].some((id) => id.startsWith("laugh"))).toBe(true);
    expect([...off].some((id) => id.startsWith("seedhouse-out"))).toBe(true);
    expect([...off].some((id) => id.startsWith("choir") || id.startsWith("looms"))).toBe(false);
    // and opening everything again leaves nothing dark (a planted 'nothing ever closes' would fail the first)
    expect(closeRuns(new Set()).size).toBe(0);
  });
});

describe("every road is joined to living growth at both ends", () => {
  test("no way ends in the air, none narrower than a unit", T, async () => {
    const { looseRoads } = await import("../src/laby/checks");
    expect(looseRoads(WAYS, NODES)).toEqual([]);
  });
  test("fails on a way that ends on nothing", T, async () => {
    const { looseRoads } = await import("../src/laby/checks");
    const w = WAYS[10];
    const nodes = [...NODES, { id: NODES.length, p: [0, 0, 0] as [number, number, number], on: "nothing" }];
    expect(looseRoads([...WAYS, { ...w, id: 1e6, b: NODES.length }], nodes)).toEqual([1e6]);
  });
});

describe("nothing grows in the air beyond the rim", () => {
  /** Puffs of leaves beyond the rim whose lowest leaves hang more than 12 units over the ground as it is drawn. */
  const floating = async (lift: (m: [number, number, number], i: number) => number = () => 0) => {
    const { ground, outerAt, rimAt, wallAt, TALL } = await import("../src/laby/ground");
    const { Grow } = await import("../src/laby/mesh");
    const { Leaves } = await import("../src/laby/leaves");
    const TAU = Math.PI * 2;
    const node = (k: number, i: number, j: number) => {
      const t = ((k + i / 34) / 12) * TAU;
      const v = j / 12;
      const r = wallAt(t, rimAt(t)) + v * v * 1500;
      return outerAt(t, r, v);
    };
    // the drawn ground: the same quads as ground.ts lays beyond the rim (12 sectors, 34 by 12 steps)
    const drawn = (x: number, z: number) => {
      const t = ((Math.atan2(x, z) % TAU) + TAU) % TAU;
      const f = (t / TAU) * 12;
      const k = Math.floor(f);
      const fi = (f - k) * 34;
      const i = Math.floor(fi);
      const w0 = wallAt(t, rimAt(t));
      const r = Math.hypot(x, z);
      if (r < w0) return null;
      const fv = Math.sqrt((r - w0) / 1500) * 12;
      if (fv > 12) return null;
      const j = Math.min(11, Math.floor(fv));
      const [s, q] = [fi - i, fv - j];
      return (node(k, i, j) * (1 - s) + node(k, i + 1, j) * s) * (1 - q) + (node(k, i, j + 1) * (1 - s) + node(k, i + 1, j + 1) * s) * q;
    };
    const l = new Leaves();
    const out: string[] = [];
    let n = 0;
    const puff = l.puff.bind(l);
    l.puff = (m, r, ...rest) => {
      const p: [number, number, number] = [m[0], m[1] + lift([m[0], m[1], m[2]], n++), m[2]];
      const y = drawn(p[0], p[2]);
      const borne = TALL.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < r + 20);
      if (y !== null && !borne && p[1] - r * 0.7 - y > 12) out.push(`${p.map((x) => x.toFixed(0))} over ${y.toFixed(0)}`);
      return puff(p, r, ...rest);
    };
    ground(new Grow(), l);
    return out;
  };
  test("every crown beyond the rim and in the gorge stands on the ground or on a trunk", T, async () => {
    expect(await floating()).toEqual([]);
  });
  test("fails on a crown lifted 40 units", T, async () => {
    expect(await floating((_, i) => (i === 500 ? 40 : 0))).toHaveLength(1);
  });
});

describe("the wall and the land beyond it meet without a crack", () => {
  const gaps = async (land?: (t: number, r: number, v: number) => number) => {
    const { outerAt, rimAt, wallAt } = await import("../src/laby/ground");
    const at = land ?? outerAt;
    const out: number[] = [];
    // the points where the wall's top row and the land's first row are laid: 12 sectors of 34 steps
    for (let i = 0; i < 12 * 34; i++) {
      const t = (i / (12 * 34)) * Math.PI * 2;
      if (Math.abs(at(t, wallAt(t, rimAt(t)), 0) - rimAt(t)) > 0.01) out.push(i);
    }
    return out;
  };
  test("all round, the gorge too, the land's edge is the wall's top", T, async () => {
    expect(await gaps()).toEqual([]);
  });
  test("fails on land that starts a little apart from the rim in the gorge", T, async () => {
    const { outerAt, notchAt } = await import("../src/laby/ground");
    expect((await gaps((t, r, v) => outerAt(t, r, v) + notchAt(t) * 3)).length).toBeGreaterThan(10);
  });
});

describe("no rail ends in the air", () => {
  /** Rails whose ends stand more than a hand above the road's edge. */
  const loose = (line: (w: Way, s: number) => [number, number, number][]) =>
    WAYS.filter((w) => w.hours === "always" && w.kind !== "root" && w.pts.length > 2)
      .slice(0, 900)
      .filter((w) => [-1, 1].some((s) => {
        const l = line(w, s);
        return l[0][1] - w.pts[0][1] > 0.1 || l[l.length - 1][1] - w.pts[w.pts.length - 1][1] > 0.1;
      }))
      .map((w) => w.id);
  test("every rail grows out of the road's edge at both ends", T, async () => {
    const { railLine } = await import("../src/laby/roads");
    expect(loose((w, s) => railLine(w, s).line)).toEqual([]);
  });
  test("fails on rails at hand height all the way, as they were", T, async () => {
    const { railLine } = await import("../src/laby/roads");
    expect(loose((w, s) => railLine(w, s).line.map((p, i) => [p[0], w.pts[i][1] + 0.62, p[2]] as [number, number, number])).length).toBeGreaterThan(100);
  });
});

describe("nobody's bridge vanishes under their feet", () => {
  /** Points of what keeps hours drawn in the leaf skin, which thins out and goes within 34 units of the eye. */
  const leafy = (g: { chunks: Map<string, { col: { done: Uint8Array } }> }, leafKind: number) => {
    let n = 0;
    for (const c of g.chunks.values()) for (let i = 3; i < c.col.done.length; i += 4) if (c.col.done[i] === leafKind * 12 + 4) n++;
    return n;
  };
  test("leaf bridges and night vines are drawn in skins that stay whole near the eye", T, async () => {
    const { Grow, KIND } = await import("../src/laby/mesh");
    const { hourWays } = await import("../src/laby/roads");
    const g = new Grow();
    hourWays(g, null);
    expect(g.chunks.size).toBeGreaterThan(0);
    expect(leafy(g, KIND.leaf)).toBe(0);
  });
  /** How many points of moss a way has to the left and to the right of its line. */
  const mossy = (pts: readonly (readonly number[])[], w: (typeof WAYS)[number]) => {
    const n = [0, 0];
    for (const p of pts) {
      let [best, side] = [Infinity, 0];
      for (let i = 1; i < w.pts.length; i++) {
        const [a, b] = [w.pts[i - 1], w.pts[i]];
        const d = Math.hypot(p[0] - (a[0] + b[0]) / 2, p[1] - (a[1] + b[1]) / 2, p[2] - (a[2] + b[2]) / 2);
        if (d < best) [best, side] = [d, (b[0] - a[0]) * (p[2] - a[2]) - (b[2] - a[2]) * (p[0] - a[0])];
      }
      n[side > 0 ? 1 : 0]++;
    }
    return n;
  };
  test("a night vine is grown with a strip of moss along either side, and with no tube of light", T, async () => {
    const { Grow, KIND } = await import("../src/laby/mesh");
    const { hourWays, MOSS } = await import("../src/laby/roads");
    const night = WAYS.filter((w) => w.hours === "night");
    expect(night.length).toBeGreaterThan(100);
    for (const w of night) {
      const g = new Grow();
      hourWays(g, null, [w]);
      expect(leafy(g, KIND.glow), `way ${w.id}`).toBe(0);
      const green: number[][] = [];
      for (const c of g.chunks.values())
        for (let i = 0; i < c.col.done.length / 4; i++) if (MOSS.every((v, k) => Math.abs(c.col.done[i * 4 + k] - Math.sqrt(v) * 255) <= 1)) green.push([...c.pos.done.slice(i * 3, i * 3 + 3)]);
      // a strip is five points wide
      const [left, right] = mossy(green, w);
      expect(Math.min(left, right), `way ${w.id}`).toBeGreaterThanOrEqual(5 * 2);
      // planted: both strips on one side
      const f = green.filter((p) => mossy([p], w)[0]);
      expect(Math.min(...mossy([...f, ...f], w)), `way ${w.id}`).toBe(0);
    }
  });
  test("fails on a leaf bridge drawn in the leaf skin, as it was", T, async () => {
    const { Grow, KIND } = await import("../src/laby/mesh");
    const g = new Grow();
    g.sheet(4, 4, (u, v) => [u * 10, 50, v * 10], { kind: "leaf", col: [0.3, 0.5, 0.2] });
    expect(leafy(g, KIND.leaf)).toBeGreaterThan(0);
  });
});


