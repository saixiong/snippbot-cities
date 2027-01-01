/**
 * Labyrinth: Supper bough's long table (lane rules, stage 3). Everything stands on the bough as drawn, sixty seats are
 * free and reachable, the kitchen and the music have their people's places, lamps light it at night. Each check is
 * paired with a planted fault it must catch.
 */
import { afterEach, beforeAll, describe, expect, test } from "vitest";
import type { V3 } from "../src/laby/base";
import { BLOCKS, COUNTER, FAULT, FEET, along, ribs, STEMS, SUPPER, supper, TABLE } from "../src/laby/green/supper";
import { decks } from "../src/laby/decks";
import { homes } from "../src/laby/dwell";
import { places } from "../src/laby/places";
import { hourWays } from "../src/laby/roads";
import { Leaves } from "../src/laby/leaves";
import { Grow, KIND, Lamps } from "../src/laby/mesh";
import { WAYS } from "../src/laby/net";
import { roads } from "../src/laby/roads";
import { anwe } from "../src/laby/tree";

const T = { timeout: 600_000 };
const stub = new Proxy({ tufts: [], mirror: [] }, { get: (t: Record<string, unknown>, k: string) => (k in t ? t[k] : () => {}) }) as unknown as Leaves;
/** What one stands on: bark and the worn tread of the streets (whose skin numbers carry how near its edge). */
const STANDS = new Set<number>([KIND.bark, KIND.anwe, KIND.worn]);

/** The drawn bark of Anwe and her boughs and the tread of the streets on them, read by a ray straight down. */
let barkAt: (x: number, z: number, under: number) => number | null;
beforeAll(() => {
  const g = new Grow();
  anwe(g, stub);
  // the streets' tread, each street by itself (without the worn rounds where three meet: on this falling bough they
  // lie flat at their node's height and float over the tread downhill, which is the lead's to lay down)
  const m = along((SUPPER.table.s0 + SUPPER.table.s1) / 2).p;
  for (const w of WAYS) if (w.pts.some((p) => Math.hypot(p[0] - m[0], p[2] - m[2]) < 45)) roads(g, new Grow(62), stub, [w]);
  const cells = new Map<string, number[][]>();
  const [b0, b1] = [SUPPER.table.s0 - 20, SUPPER.table.s1 + 25];
  const mid = along((b0 + b1) / 2).p;
  for (const c of g.chunks.values()) {
    const [P, I] = [c.pos.a, c.idx.a];
    for (let t = 0; t < c.idx.n; t += 3) {
      if (!STANDS.has(Math.floor(c.col.a[I[t] * 4 + 3] / 12))) continue;
      const v = [0, 1, 2].map((j) => [P[I[t + j] * 3], P[I[t + j] * 3 + 1], P[I[t + j] * 3 + 2]]);
      if (Math.hypot(v[0][0] - mid[0], v[0][2] - mid[2]) > 40) continue;
      const xs = v.map((q) => q[0]), zs = v.map((q) => q[2]);
      for (let x = Math.floor(Math.min(...xs)); x <= Math.floor(Math.max(...xs)); x++)
        for (let z = Math.floor(Math.min(...zs)); z <= Math.floor(Math.max(...zs)); z++) {
          const k = `${x}/${z}`;
          (cells.get(k) ?? cells.set(k, []).get(k)!).push(v.flat());
        }
    }
  }
  barkAt = (x, z, under) => {
    let best: number | null = null;
    for (const [ax, ay, az, bx, by, bz, cx, cy, cz] of cells.get(`${Math.floor(x)}/${Math.floor(z)}`) ?? []) {
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(d) < 1e-9) continue;
      const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d;
      const w = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
      if (u < -1e-6 || w < -1e-6 || u + w > 1 + 1e-6) continue;
      const y = u * ay + w * by + (1 - u - w) * cy;
      if (y < under && (best === null || y > best)) best = y;
    }
    return best;
  };
});
afterEach(() => {
  FAULT.lift = 0;
  FAULT.low = 0;
  FAULT.ember = false;
  FAULT.short = false;
});
const draw = () => {
  const lamps = new Lamps();
  supper(new Grow(), new Grow(62), stub, lamps);
  return lamps;
};
/** Feet that are not on the drawn bark: more than 0.12 above it or 0.35 into it. */
const floating = () => {
  draw();
  const bad: string[] = [];
  const pts: [string, V3][] = [...FEET.map((p, i): [string, V3] => [`foot ${i}`, p]), ...SUPPER.seats.map((s): [string, V3] => [s.id, s.foot]), ...SUPPER.work.filter((w) => w.what !== "play").map((w): [string, V3] => [w.id, w.p])];
  for (const [id, p] of pts) {
    const y = barkAt(p[0], p[2], p[1] + 1);
    if (y === null || p[1] - y > 0.12 || y - p[1] > 0.35) bad.push(`${id} ${y === null ? "nothing under it" : (p[1] - y).toFixed(2)}`);
  }
  return bad;
};

describe("Supper bough: everything on it stands on the bough as drawn", () => {
  test("every foot of table, seat, crook, heat bowl, roof stem and dais is on the drawn bark; so is everyone who works there", T, () => {
    expect(floating()).toEqual([]);
    expect(FEET.length).toBeGreaterThan(80);
  });
  test("planted fault: everything lifted 0.4 off the bark is found", T, () => {
    FAULT.lift = 0.4;
    expect(floating().length).toBeGreaterThan(80);
  });
});

/** Places along the long table where its top is not at table height over the drawn ground under it. */
const badTop = (which = TABLE, lo = 0.36, hi = 0.56) => {
  draw();
  const bad: string[] = [];
  for (const p of which) {
    const y = barkAt(p[0], p[2], p[1] - 0.3);
    if (y === null || p[1] - y < lo || p[1] - y > hi) bad.push(`${p.map((v) => v.toFixed(1))} ${y === null ? "nothing" : (p[1] - y).toFixed(2)}`);
  }
  return bad;
};
describe("Supper bough: the long table's top", () => {
  test("lies 0.36 to 0.56 above the drawn ground (a table for folk a unit tall) over its whole length and width, and never breaks", T, () => {
    draw();
    expect(TABLE.length).toBeGreaterThan(100);
    expect(badTop()).toEqual([]);
    // no step along it: neighbours along the middle differ by less than 0.06
    const mid = TABLE.filter((_, i) => i % 3 === 1);
    const steps = mid.slice(1).map((p, i) => Math.abs(p[1] - mid[i][1])).filter((d) => d > 0.06);
    expect(steps).toEqual([]);
  });
  test("the kitchen counter's top lies 0.44 to 0.72 above the drawn ground, at a cook's waist", T, () => {
    draw();
    expect(COUNTER.length).toBeGreaterThan(30);
    expect(badTop(COUNTER, 0.44, 0.72)).toEqual([]);
  });
  test("planted fault: a top sunk 0.3 into the ground is found", T, () => {
    FAULT.low = 0.3;
    expect(badTop().length).toBeGreaterThan(100);
  });
});

/** Seats that overlap each other, the table, the kitchen or the dais, or a path to a door. */
const crowded = (seats: typeof SUPPER.seats) => {
  draw();
  const bad: string[] = [];
  const near = (p: V3, a: V3, b: V3) => {
    const d = [b[0] - a[0], b[2] - a[2]];
    const L2 = d[0] ** 2 + d[1] ** 2 || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[2] - a[2]) * d[1]) / L2));
    return Math.hypot(p[0] - a[0] - d[0] * t, p[2] - a[2] - d[1] * t);
  };
  seats.forEach((s, i) => {
    for (let j = 0; j < i; j++) if (Math.hypot(s.foot[0] - seats[j].foot[0], s.foot[2] - seats[j].foot[2]) < 0.4) bad.push(`${s.id} on ${seats[j].id}`);
    for (const k of BLOCKS) if (!k.what.startsWith("supper-seat") && near(s.foot, k.a, k.b) < k.r + 0.25) bad.push(`${s.id} in the ${k.what}`);
    for (const w of WAYS)
      if (!(w.on === "supper" && w.form === "along"))
        for (const q of w.pts) if (Math.abs(q[1] - s.foot[1]) < 2 && Math.hypot(q[0] - s.foot[0], q[2] - s.foot[2]) < Math.min(w.w[0], w.w[1]) / 2 + 0.3) bad.push(`${s.id} on way ${w.id}`);
  });
  return [...new Set(bad)];
};
/** Seats nobody can walk up to from the street along the bough's middle. */
const unreachable = (extra: { a: V3; b: V3; r: number; what: string }[] = []) => {
  draw();
  const blocks = [...BLOCKS, ...extra];
  const G = 0.2;
  const s0 = SUPPER.table.s0 - 6;
  const s1 = SUPPER.table.s1 + 14;
  const cols = Math.round((s1 - s0) / G);
  const half = 7;
  const rows = Math.round((2 * half) / G);
  const pt = (i: number, j: number): V3 => {
    const a = along(s0 + i * G);
    const off = -half + j * G;
    return [a.p[0] + a.side[0] * off, a.p[1], a.p[2] + a.side[2] * off];
  };
  const dist = (p: V3, a: V3, b: V3) => {
    const d = [b[0] - a[0], b[2] - a[2]];
    const L2 = d[0] ** 2 + d[1] ** 2 || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[2] - a[2]) * d[1]) / L2));
    return Math.hypot(p[0] - a[0] - d[0] * t, p[2] - a[2] - d[1] * t);
  };
  // a cell one can stand in: on the flat of the bark (not over its rounded flank) and clear of everything by a body's half width
  const free = (i: number, j: number) => {
    const a = along(s0 + i * G);
    const off = -half + j * G;
    if (Math.abs(off) > a.half * 0.78) return null;
    const p = pt(i, j);
    const y = barkAt(p[0], p[2], p[1] + 3);
    if (y === null || y < p[1] - 1.5) return null;
    return blocks.every((k) => dist(p, k.a, k.b) > k.r + 0.18) ? y : null;
  };
  // (heights are not asked: the paths to the doors cross the bough as raised vine and the tread lies over the bark
  // at its edge; what this asks is whether the table, the seats and the rest wall anyone in)
  const ok = new Uint8Array(cols * rows);
  const seen = new Uint8Array(cols * rows);
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      const y = free(i, j);
      ok[i * rows + j] = y === null ? 0 : 1;
    }
  // from the middle of the street, at its start
  const todo: number[] = [];
  for (let j = 0; j < rows; j++) if (Math.abs(-half + j * G) < 1 && ok[j]) (seen[j] = 1), todo.push(j);
  while (todo.length) {
    const c = todo.pop()!;
    const [i, j] = [Math.floor(c / rows), c % rows];
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [a, b] = [i + di, j + dj];
      if (a < 0 || b < 0 || a >= cols || b >= rows) continue;
      const k = a * rows + b;
      if (ok[k] && !seen[k]) (seen[k] = 1), todo.push(k);
    }
  }
  const reached = (p: V3, within: number) => {
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        if (!seen[i * rows + j]) continue;
        const q = pt(i, j);
        if (Math.hypot(q[0] - p[0], q[2] - p[2]) < within) return true;
      }
    return false;
  };
  return [...SUPPER.seats.filter((s) => !reached(s.foot, 0.2 + 0.4)).map((s) => s.id), ...SUPPER.work.filter((w) => w.what !== "play" && !reached(w.p, 0.3)).map((w) => w.id)];
};

describe("Supper bough: seats for sixty, free and reachable", () => {
  test("sixty seats, each facing the table", T, () => {
    expect(SUPPER.seats.length).toBe(60);
    // facing a point of the table's middle line, within a third of a right angle
    const wrong = SUPPER.seats.filter((s) => {
      let best = Infinity;
      for (let q = SUPPER.table.s0; q <= SUPPER.table.s1; q += 0.25) {
        const a = along(q);
        const m = [a.p[0] + a.side[0] * SUPPER.table.off, a.p[2] + a.side[2] * SUPPER.table.off];
        best = Math.min(best, Math.hypot(m[0] - s.p[0], m[1] - s.p[2]));
      }
      const ahead = [s.p[0] + Math.sin(s.face) * best, s.p[2] + Math.cos(s.face) * best];
      let hit = Infinity;
      for (let q = SUPPER.table.s0; q <= SUPPER.table.s1; q += 0.25) {
        const a = along(q);
        hit = Math.min(hit, Math.hypot(a.p[0] + a.side[0] * SUPPER.table.off - ahead[0], a.p[2] + a.side[2] * SUPPER.table.off - ahead[1]));
      }
      return hit > best * 0.5;
    });
    expect(wrong.map((s) => s.id)).toEqual([]);
  });
  test("no seat overlaps another, the table, the kitchen, the dais or a path to a door", T, () => {
    expect(crowded(SUPPER.seats)).toEqual([]);
  });
  test("planted fault: a seat put on top of another is found", T, () => {
    const s = SUPPER.seats[5];
    expect(crowded([...SUPPER.seats, { ...s, id: "x", foot: [s.foot[0] + 0.2, s.foot[1], s.foot[2]] }])).toContain(`x on ${s.id}`);
  });
  test("every seat and every place of work can be walked up to from the street", T, () => {
    expect(unreachable()).toEqual([]);
  });
  test("planted fault: a seat walled in is found", T, () => {
    const s = SUPPER.seats[40];
    const ring = Array.from({ length: 16 }, (_, k) => {
      const a = (k / 16) * Math.PI * 2;
      const p: V3 = [s.foot[0] + Math.sin(a) * 1.0, s.foot[1], s.foot[2] + Math.cos(a) * 1.0];
      return { a: p, b: p, r: 0.3, what: "wall" };
    });
    expect(unreachable(ring)).toContain(s.id);
  });
});

describe("Supper bough: kitchen, music and lights", () => {
  test("three cooks, three at the heat bowls, four servers and three players have their places; lamps light it at night", T, () => {
    const n = (w: string) => SUPPER.work.filter((x) => x.what === w).length;
    expect([n("cook"), n("heat"), n("serve"), n("play")]).toEqual([3, 3, 4, 3]);
    const lamps = draw();
    expect(lamps.all.filter((l) => l.by === "supper").length).toBeGreaterThanOrEqual(9);
  });
});

describe("Supper bough: the kitchen roof is carried", () => {
  /** Stems whose last stretch is not under a rib of the roof's leaves (within 0.15). */
  const loose = () => {
    draw();
    const all = ribs().flat();
    return STEMS.filter((line) => line.slice(-3).some((p) => Math.min(...all.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]))) > 0.15)).length;
  };
  test("each of the three stems runs on under a leaf's midrib", T, () => {
    draw();
    expect(STEMS.length).toBe(3);
    expect(loose()).toBe(0);
  });
  test("planted fault: stems that stop short of the leaves are found", T, () => {
    FAULT.short = true;
    expect(loose()).toBe(3);
  });
});

describe("nothing outdoors is a flame (the user: no lamps, torches or flames outdoors; no fire outdoors)", () => {
  const FLAMEWORD = /fire|flame|ember|torch|candle|blaze|burn/i;
  /** A colour of flame (as seen, not linear): red-orange, little green, less blue; the amber of company is yellower. */
  const flame = (c: readonly number[]) => c[0] > 0.5 && c[1] < c[0] * 0.58 && c[2] < c[0] * 0.3;
  /** a lamp's colour is kept linear: back to how it is seen */
  const seen = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
  const outdoors = () => {
    const g = new Grow();
    const fine = new Grow(62);
    const lamps = new Lamps();
    const leaves = new Leaves();
    homes(g, fine, leaves, lamps);
    decks(g, fine, leaves, lamps);
    places(g, fine, leaves, lamps);
    hourWays(new Grow(125), lamps);
    supper(g, fine, stub, lamps);
    const bad: string[] = [];
    for (const l of lamps.all) {
      // (a door flower's slow red pulse, "wants to be left alone", is a living light of the city's own language)
      if (l.means !== "alone" && flame(l.col.map(seen))) bad.push(`lamp of ${l.by} coloured as a flame`);
      if (FLAMEWORD.test(l.by)) bad.push(`lamp called ${l.by}`);
    }
    for (const gr of [g, fine])
      for (const c of gr.chunks.values())
        for (let i = 0; i < c.col.n; i += 4)
          if (Math.floor(c.col.a[i + 3] / 12) === KIND.glow && flame([0, 1, 2].map((k) => c.col.a[i + k] / 255))) {
            bad.push("a glow drawn in the colours of a flame");
            break;
          }
    for (const w of SUPPER.work) if (FLAMEWORD.test(w.what) || FLAMEWORD.test(w.id)) bad.push(`work ${w.id}`);
    for (const b of BLOCKS) if (FLAMEWORD.test(b.what)) bad.push(`thing called ${b.what}`);
    return [...new Set(bad)];
  };
  test("no lamp, glow or name outdoors is a flame: homes, decks, places, the hour-ways and Supper bough", T, () => {
    expect(outdoors()).toEqual([]);
  });
  test("planted fault: a bowl of embers on Supper bough is found", T, () => {
    FAULT.ember = true;
    expect(outdoors().length).toBeGreaterThanOrEqual(2);
  });
});
