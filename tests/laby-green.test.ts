/**
 * Labyrinth: plants and moss close to the eye (lane rules, stage 2). Each check is paired with a planted fault it must
 * catch, so that a check that can't fail is caught as well.
 */
import * as THREE from "three";
import { describe, expect, test } from "vitest";
import { envelope, inside, MID_STRIP, OUTLINE, rowAt, STRIP, type Outline } from "../src/laby/green/blade";
import { BACK, drawBack, FORMS, HEADS, Leaves, MID, NEAR, nearShape, PLACE, VARIANTS } from "../src/laby/leaves";
import { along, nearest, type V3 } from "../src/laby/base";
import { undergrowth, Undergrowth } from "../src/laby/green/undergrowth";
import { Grow, Lamps } from "../src/laby/mesh";
import { WAYS } from "../src/laby/net";
import { rootSection } from "../src/laby/roads";
import "../src/laby/homes";
import "../src/laby/spots";
import "../src/laby/vines";

const T = { timeout: 120_000 };
type Shape = ReturnType<typeof nearShape>;
const NAMES = Object.fromEntries(Object.entries(OUTLINE).map(([k, v]) => [v, k as Outline])) as Record<number, Outline>;
const ALL: { form: number; variant: number; s: Shape }[] = [];
for (let form = 0; form < FORMS; form++) for (let v = 0; v < VARIANTS[form]; v++) ALL.push({ form, variant: v, s: nearShape(form, v) });

/** Triangles whose front face does not look out of the leaf's upper side (the skin darkens the back as the underside). */
const upsideDown = (s: Shape) => {
  let bad = 0;
  const P = (i: number) => new THREE.Vector3(s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]);
  const N = (i: number) => new THREE.Vector3(s.nor[i * 3], s.nor[i * 3 + 1], s.nor[i * 3 + 2]);
  for (let t = 0; t < s.idx.length; t += 3) {
    const [a, b, c] = [s.idx[t], s.idx[t + 1], s.idx[t + 2]];
    const face = P(b).sub(P(a)).cross(P(c).sub(P(a)));
    if (face.lengthSq() < 1e-12) continue;
    // a sliver the skin cuts away whole is never seen, whichever way it lies
    const drawn = [a, b, c].some((i) => s.leaf[i * 4 + 2] === 0 || inside(NAMES[Math.round(s.leaf[i * 4 + 2])], s.leaf[i * 4 + 1], Math.abs(s.leaf[i * 4])) > 0);
    if (drawn && face.dot(N(a).add(N(b)).add(N(c))) <= 0) bad++;
  }
  return bad;
};

describe("near leaves are leaves of their own plants", () => {
  test("every triangle's front face is the upper side of its leaf", () => {
    for (const { s } of ALL) expect(upsideDown(s)).toBe(0);
  });
  test("fails on a leaf whose triangles were laid the wrong way round", () => {
    const s = nearShape(0);
    const flipped = { ...s, idx: s.idx.map((_, i, a) => a[i - (i % 3) + 2 - (i % 3)]) };
    expect(upsideDown(flipped)).toBeGreaterThan(0);
  });

  /** Kinds of leaf among the near shapes, each counted by its outline. */
  const kinds = (shapes: Shape[]) => {
    const seen = new Set<number>();
    for (const s of shapes) for (let i = 2; i < s.leaf.length; i += 4) seen.add(Math.round(s.leaf[i]));
    seen.delete(0);
    return seen.size;
  };
  test("at least six kinds of leaf, belonging to different plants", () => {
    expect(kinds(ALL.map((a) => a.s))).toBeGreaterThanOrEqual(6);
  });
  test("fails when every near tuft is drawn with one kind of leaf", () => {
    expect(kinds([nearShape(0, 0)])).toBeLessThan(6);
  });

  test("leaves of a tuft differ a little in size and hue", () => {
    for (const { s } of ALL) {
      const hues = new Set<number>();
      for (let i = 3; i < s.leaf.length; i += 4) hues.add(Math.round(s.leaf[i] * 100));
      expect(hues.size).toBeGreaterThan(2);
    }
  });

  test("the leaves bend: along the midrib and across it, never flat", () => {
    for (const { s } of ALL) {
      // the normals of one leaf turn: a flat sheet has one normal for all its points
      let spread = 0;
      for (let i = 3; i < s.nor.length; i += 3) spread = Math.max(spread, 1 - (s.nor[i] * s.nor[0] + s.nor[i + 1] * s.nor[1] + s.nor[i + 2] * s.nor[2]));
      expect(spread).toBeGreaterThan(0.05);
    }
  });
});

/** How far the outline reaches past the strip it is cut from, for a leaf of `rows` rows: above 0 shows the polygon. */
const overreach = (o: Outline, rows: number, strip = STRIP) => {
  let worst = -1;
  for (let j = 0; j < rows; j++)
    for (let k = 0; k <= 40; k++) {
      const t = k / 40;
      const [v0, v1] = [rowAt(j, rows), rowAt(j + 1, rows)];
      const v = v0 + (v1 - v0) * t;
      // the strip's edge is straight between its rows
      const room = (x: number) => envelope(o, x) * strip.k + strip.add;
      const edge = room(v0) * (1 - t) + room(v1) * t;
      let reach = 0;
      for (let a = 0; a < 1.6; a += 0.004) if (inside(o, v, a) > 0) reach = a;
      worst = Math.max(worst, reach - edge);
    }
  return worst;
};
const OUTLINES = Object.keys(OUTLINE) as Outline[];
const ROWS: Record<Outline, number> = { drip: 5, lobed: 5, lance: 8, round: 6, heart: 6, frond: 8, feather: 6, petal: 5, blade: 5, beard: 5, lens: 5 };
describe("a leaf's outline is smooth, pointed or lobed, never the strip's polygon", () => {
  test("every outline lies within its strip", () => {
    for (const o of OUTLINES) expect(overreach(o, ROWS[o]), o).toBeLessThanOrEqual(0.005);
  });
  test("so do the leaves a little farther off, with three rows in a wider strip", () => {
    for (const o of OUTLINES) expect(overreach(o, 3, MID_STRIP), o).toBeLessThanOrEqual(0.005);
    expect(Math.max(...OUTLINES.map((o) => overreach(o, 3, STRIP)))).toBeGreaterThan(0.005);
  });
  test("fails on strips cut to the outline's own width", () => {
    const was = { ...STRIP };
    Object.assign(STRIP, { k: 1, add: 0 });
    try {
      expect(Math.max(...OUTLINES.map((o) => overreach(o, ROWS[o])))).toBeGreaterThan(0.005);
    } finally {
      Object.assign(STRIP, was);
    }
  });
  /** The share of its strip a leaf fills: a plain strip fills it all. */
  const fill = (o: Outline, cut: (o: Outline, v: number, a: number) => number) => {
    let [n, k] = [0, 0];
    for (let v = 0.005; v < 1; v += 0.01)
      for (let a = 0; a < envelope(o, v) * STRIP.k + STRIP.add; a += 0.01) {
        n++;
        if (cut(o, v, a) > 0) k++;
      }
    return k / n;
  };
  test("no outline is its strip: every leaf has a shape cut out of it", () => {
    for (const o of OUTLINES) expect(fill(o, inside), o).toBeLessThan(0.9);
  });
  test("fails when the skin cuts nothing", () => {
    expect(fill("drip", () => 1)).toBeGreaterThan(0.9);
  });
  test("the frond and the feather are cut into leaflets: a line across them crosses leaf and gap many times", () => {
    const crossings = (o: Outline, cut: typeof inside) => {
      let n = 0;
      let was = cut(o, 0.2, 0.3) > 0;
      for (let v = 0.2; v < 0.8; v += 0.002) {
        const now = cut(o, v, 0.3) > 0;
        if (now !== was) n++;
        was = now;
      }
      return n;
    };
    expect(crossings("frond", inside)).toBeGreaterThanOrEqual(10);
    expect(crossings("feather", inside)).toBeGreaterThanOrEqual(10);
    expect(crossings("lance", inside)).toBeLessThan(10);
  });
});

describe("a tuft is drawn once: far shape beyond NEAR, near leaves within it", () => {
  test("far shapes beyond MID, mid leaves from NEAR to MID, near leaves within NEAR, by the same sums", () => {
    const [far, mid, near] = [PLACE(true, "far"), PLACE(true, "mid"), PLACE(true, "near")];
    const d = "distance(iAt.xyz, cameraPosition)";
    expect(far).toContain(`if (${d} < ${MID.toFixed(1)}) transformed = iAt.xyz;`);
    expect(mid).toContain(`if (${d} < ${NEAR.toFixed(1)} || ${d} >= ${MID.toFixed(1)}) transformed = iAt.xyz;`);
    expect(near).toContain(`if (${d} >= ${NEAR.toFixed(1)}) transformed = iAt.xyz;`);
    // the far material declares no leaf coordinates (its shader would not compile): only mid and near read them
    // every layer that reads the leaf's coordinates declares them (a shader that reads what it lacks does not compile)
    for (const as of ["far", "mid", "near"] as const) {
      const place = PLACE(true, as);
      for (const [word, decl] of [["leaf;", "attribute vec4 leaf;"], ["leafMid", "attribute vec4 leafMid;"]])
        if (place.includes(word)) expect(HEADS[as], `${as} reads ${word}`).toContain(decl);
    }
    expect(far).toContain("vLeaf = leaf;");
    // shadows and the water show every tuft once, in its far shape
    expect(PLACE(false)).not.toContain("transformed = iAt.xyz");
  });

  /** Tufts within NEAR of an eye that the near meshes don't hold: they would be missing. The eye wanders in steps. */
  const missing = () => {
    const l = new Leaves();
    const tufts: V3[] = [];
    for (let i = 0; i < 3000; i++) {
      const p: V3 = [Math.sin(i * 1.7) * 160, 40 + Math.sin(i * 0.37) * 60, Math.cos(i * 2.3) * 160];
      tufts.push(p);
      l.put({ p, r: 2, n: [0, 1, 0], col: [0.2, 0.4, 0.1], form: i % FORMS, seed: i, sway: 0.2 });
    }
    l.build(new Lamps());
    let [lost, drawn, most, lostMid] = [0, 0, 0, 0];
    const eye = new THREE.Vector3(-120, 40, -100);
    for (let e = 0; e < 120; e++) {
      eye.add(new THREE.Vector3(Math.sin(e * 0.7) * 3 + 2, Math.sin(e * 1.3) * 1.5, Math.cos(e * 0.4) * 3 + 1.6));
      most = Math.max(most, l.see(eye));
      const have = new Set(l.nearAt().map((p) => p.join(",")));
      const mid = new Set(l.midAt().map((p) => p.join(",")));
      drawn += have.size;
      for (const p of tufts) {
        const [d, k] = [eye.distanceTo(new THREE.Vector3(...p)), p.map((x) => Math.fround(x)).join(",")];
        if (d < NEAR && !have.has(k)) lost++;
        if (d >= NEAR && d < MID && !mid.has(k)) lostMid++;
      }
    }
    return { lost, drawn, most, lostMid };
  };
  test("every tuft within NEAR of a wandering eye is held by the near meshes, and to MID by the mid ones", T, () => {
    const r = missing();
    expect(r.drawn).toBeGreaterThan(1000);
    expect(r.lost).toBe(0);
    expect(r.lostMid).toBe(0);
    // one mesh for each kind of plant near, one for each form a little farther
    expect(r.most).toBeLessThanOrEqual(VARIANTS.reduce((a, b) => a + b, 0) + FORMS);
  });
  test("fails when the meshes are filled short of their reach", T, () => {
    Leaves.pad = -40;
    try {
      const r = missing();
      expect(r.lost).toBeGreaterThan(0);
      expect(r.lostMid).toBeGreaterThan(0);
    } finally {
      Leaves.pad = null;
    }
  });
});

describe("no leaf fills the picture", () => {
  /** The widest a near leaf is seen, in radians, from eyes all round and inside a large tuft. */
  const widest = (back: (d: number, reach: number) => number, r = 6) => {
    let worst = 0;
    for (const { s } of ALL) {
      // the leaves of one shape, by their middles (leafMid is the same for all points of a leaf)
      const leaves = new Map<string, number[]>();
      for (let i = 0; i < s.root.length / 4; i++) {
        const k = `${s.root[i * 4]},${s.root[i * 4 + 1]},${s.root[i * 4 + 2]}`;
        const l = leaves.get(k);
        if (l) l.push(i);
        else leaves.set(k, [i]);
      }
      for (let e = 0; e < 400; e++) {
        const eye = new THREE.Vector3(Math.sin(e * 1.3) * 1.6, Math.sin(e * 0.7) * 1.4, Math.cos(e * 2.9) * 1.6).multiplyScalar(r);
        for (const ids of leaves.values()) {
          const m = new THREE.Vector3(s.root[ids[0] * 4], s.root[ids[0] * 4 + 1], s.root[ids[0] * 4 + 2]).multiplyScalar(r);
          const k = back(m.distanceTo(eye), s.root[ids[0] * 4 + 3] * r);
          if (k <= 0) continue;
          const dirs = ids.map((i) => new THREE.Vector3(s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]).multiplyScalar(r).sub(m).multiplyScalar(k).add(m).sub(eye).normalize());
          for (let a = 0; a < dirs.length; a += 3) for (let b = a + 1; b < dirs.length; b += 3) worst = Math.max(worst, dirs[a].angleTo(dirs[b]));
        }
      }
    }
    return worst;
  };
  test(`a leaf nearer than ${BACK[1]} units draws back: none is seen wider than 70 degrees`, T, () => {
    expect(widest(drawBack)).toBeLessThan((70 / 180) * Math.PI);
  });
  test("fails on leaves that stay as they are at the eye", T, () => {
    expect(widest(() => 1)).toBeGreaterThan((70 / 180) * Math.PI);
  });
});

describe("moss follows the root and the path is trodden bark", () => {
  /** The sharpest turn round a root road's cross-section, in radians, from one side of it to the next. */
  const sharpest = (section: (half: number, a: number) => number, sides = 16) => {
    const pts = Array.from({ length: sides }, (_, i) => {
      const a = (i / sides) * Math.PI * 2;
      const r = section(2, a);
      return [Math.cos(a) * r, Math.sin(a) * r] as const;
    });
    let worst = 0;
    // the upper half, where feet go and moss lies: from the side over the top to the other side
    for (let i = 0; i < sides / 2 - 1; i++) {
      const [p, q, s] = [pts[i], pts[(i + 1) % sides], pts[(i + 2) % sides]];
      const [ax, ay, bx, by] = [q[0] - p[0], q[1] - p[1], s[0] - q[0], s[1] - q[1]];
      worst = Math.max(worst, Math.acos(Math.max(-1, Math.min(1, (ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by))))));
    }
    return worst;
  };
  test("a root road's top turns round into its flanks: no corner sharper than 55 degrees in 16 sides", () => {
    for (const id of [0, 7, 31]) for (const t of [0, 0.5, 1]) expect(sharpest((h, a) => rootSection(h, a, t, id))).toBeLessThan((55 / 180) * Math.PI);
  });
  test("fails on the old top, cut flat with an edge", () => {
    const old = (h: number, a: number) => {
      const r = h * (1.05 + 0.1 * Math.sin(a * 3) + 0.06 * Math.sin(a * 7));
      return Math.sin(a) > 0 ? Math.min(r, (h * 0.66) / Math.sin(a)) : r;
    };
    expect(sharpest(old)).toBeGreaterThan((55 / 180) * Math.PI);
  });

  /** The kind the skin reads back from a point's tint (skin.ts vKind, int(vKind + .5)), with its small number. */
  const readBack = (alpha: number) => {
    const v = alpha / 12 - 1 / 3;
    const kind = Math.floor(v + 0.5);
    return { kind, sub: (v - kind) * 12 + 4 };
  };
  const packed = (kind: number, sub: number) => kind * 12 - 4 + Math.max(0, Math.min(9, Math.round(sub))) + 4;
  test("the tread's edge number travels beside the kind and never changes it", () => {
    for (let kind = 0; kind < 16; kind++)
      for (let sub = 0; sub <= 9; sub++) {
        const r = readBack(packed(kind, sub));
        expect(r.kind).toBe(kind);
        expect(r.sub).toBeCloseTo(sub, 5);
      }
  });
  test("fails if the number were let run to 11", () => {
    expect(readBack(8 * 12 + 11).kind).not.toBe(8);
  });
});

describe("plants along the roads, at arm's length", () => {
  const ways = WAYS.filter((w) => w.hours === "always" && w.form !== "ring" && w.long >= 3);
  const grown = undergrowth(new Grow(62), new Leaves(), ways);
  /** Things on the trodden middle of their road (within 70 % of its half width of its middle line). */
  const onThePath = (spots: typeof grown.spots) => {
    const byId = new Map(ways.map((w) => [w.id, w]));
    let bad = 0;
    for (const s of spots) {
      const w = byId.get(s.way)!;
      const near = nearest(w.pts, s.p);
      const t = near.d / w.long;
      const half = (w.w[0] + (w.w[1] - w.w[0]) * t) / 2;
      if (near.off < half * 0.7) bad++;
    }
    return bad;
  };
  test("ferns, orchids, hanging moss, sprigs, small mushrooms and tendrils all grow there, thousands of each", () => {
    for (const k of ["ferns", "orchids", "beards", "sprigs", "mushrooms", "tendrils"] as const) expect(grown[k], k).toBeGreaterThan(3000);
  });
  test("nothing grows on the trodden middle of a road", () => {
    expect(onThePath(grown.spots)).toBe(0);
  });
  test("fails on growth set on the middle line", () => {
    const byId = new Map(ways.map((w) => [w.id, w]));
    const moved = grown.spots.slice(0, 500).map((s) => ({ ...s, p: nearest(byId.get(s.way)!.pts, s.p).p }));
    expect(onThePath(moved)).toBeGreaterThan(400);
  });
  /** The share of a road's length that has something growing within `reach` of it. */
  const covered = (spots: typeof grown.spots, reach = 2.2) => {
    let [n, k] = [0, 0];
    const byWay = new Map<number, V3[]>();
    for (const s of spots) (byWay.get(s.way) ?? byWay.set(s.way, []).get(s.way)!).push(s.p);
    for (const w of ways.filter((x) => !x.lane).slice(0, 600)) {
      const here = byWay.get(w.id) ?? [];
      for (let d = 1; d < w.long - 1; d += 1) {
        const { p, dir } = along(w.pts, d);
        const l = Math.hypot(dir[0], dir[2]) || 1;
        const half = (w.w[0] + (w.w[1] - w.w[0]) * (d / w.long)) / 2;
        // where one walks along its edge
        for (const s of [-1, 1]) {
          const e: V3 = [p[0] + (dir[2] / l) * s * half * 0.8, p[1], p[2] - (dir[0] / l) * s * half * 0.8];
          n++;
          if (here.some((q) => Math.hypot(q[0] - e[0], q[1] - e[1], q[2] - e[2]) < reach)) k++;
        }
      }
    }
    return k / n;
  };
  test("dense at arm's length: along nine tenths of a road's edges something grows within 2.2 units", () => {
    expect(covered(grown.spots)).toBeGreaterThan(0.9);
  });
  test("fails with a fifth of the growth", () => {
    expect(covered(grown.spots.filter((_, i) => i % 5 === 0))).toBeLessThan(0.9);
  });
  test("undergrowth is only near the eye: none of it is in the far tufts", () => {
    const l = new Leaves();
    undergrowth(new Grow(62), l, ways.slice(0, 40));
    expect(l.tufts.length).toBeGreaterThan(50);
    expect(l.tufts.every((t) => t.near)).toBe(true);
  });
});

describe("the undergrowth grows where the eye comes", () => {
  /** Regions within `near` of the eye that have not grown after one step with no time to spare. */
  const bare = () => {
    const u = new Undergrowth(WAYS.slice(0, 1500));
    const eye: V3 = u.regions[3].c;
    let tufts = 0;
    u.step(eye, (_, t) => (tufts += t.length), 0);
    const left = u.regions.filter((g) => !g.done && Math.hypot(eye[0] - g.c[0], eye[1] - g.c[1], eye[2] - g.c[2]) - g.r < 80).length;
    return { left, tufts, far: u.regions.filter((g) => g.done && Math.hypot(eye[0] - g.c[0], eye[1] - g.c[1], eye[2] - g.c[2]) - g.r > Undergrowth.SOON).length };
  };
  test("one step grows every region within 80 units at once, even with no time left, and nothing far off", T, () => {
    const r = bare();
    expect(r.tufts).toBeGreaterThan(50);
    expect(r.left).toBe(0);
    expect(r.far).toBe(0);
  });
  test("fails when the near regions wait for time like the rest", T, () => {
    const was = Undergrowth.NOW;
    Undergrowth.NOW = -1;
    try {
      expect(bare().left).toBeGreaterThan(0);
    } finally {
      Undergrowth.NOW = was;
    }
  });
});

describe("far leaves are leaves too, without one more triangle", () => {
  /** How far an outline reaches past a far card's four sides (side corners at across 1, along 1/2). */
  const past = (o: Outline) => {
    let worst = -1;
    for (let v = 0; v <= 1; v += 0.005) {
      const side = v < 0.5 ? 2 * v : 2 * (1 - v);
      let reach = 0;
      for (let a = 0; a < 1.5; a += 0.002) if (inside(o, v, a) > 0) reach = a;
      worst = Math.max(worst, reach - side);
    }
    return worst;
  };
  test("a far card is cut to a pointed lens inside its four sides: no straight edge of the card is ever seen", () => {
    expect(past("lens")).toBeLessThanOrEqual(0.003);
  });
  test("fails with a near leaf's outline on the far card: its sides run into the card's", () => {
    expect(past("drip")).toBeGreaterThan(0.05);
  });
});
