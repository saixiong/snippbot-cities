/**
 * Labyrinth's small night creatures: worms that hang from the bridges like beaded rain, footprints that stay dark in
 * the dusk moss, snails that write on the walls, and the slides in the great rain.
 */
import { describe, expect, test } from "vitest";
import * as THREE from "three";
import { clamp, mix } from "../src/laby/base";
import { HOMES } from "../src/laby/homes";
import { WAYS, waysNear } from "../src/laby/net";
import { BREATH, HEAL, Small, snailAt, type Worms } from "../src/laby/life/small";
import { RUSH, SLIDE_HOURS, SLIDERS, sliderAt } from "../src/laby/life/sliders";
import { ELDER, elderMid, elderR } from "../src/laby/plan";

const T = { timeout: 120_000 };
let small: Small | null = null;
let longest = 0;
const made = () => {
  if (small) return small;
  small = new Small();
  const it = small.make();
  for (;;) {
    const t = performance.now();
    const { done } = it.next();
    longest = Math.max(longest, performance.now() - t);
    if (done) break;
  }
  return small;
};
/** Worms whose end comes lower than a head over a street under them. */
const lowOver = (w: Worms) => {
  const out: string[] = [];
  for (let i = 0; i < w.of.length / 2; i++) {
    const [x, y, z, long] = w.at.slice(i * 4, i * 4 + 4);
    const own = w.curtains[w.of[i * 2 + 1]].way;
    for (const o of waysNear(x, z, 3)) {
      if (o.id === own) continue;
      const n = o.pts.length - 1;
      for (let k = 0; k < n; k++) {
        const [a, b] = [o.pts[k], o.pts[k + 1]];
        const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
        const t = clamp(((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1));
        if (Math.hypot(x - a[0] - dx * t, z - a[2] - dz * t) > mix(o.w[0], o.w[1], k / n) / 2) continue;
        const street = mix(a[1], b[1], t);
        // a street that lies under this edge, not one over it or on it
        if (street < y - 1 && y - long < street + 2.2) out.push(`worm ${i} over way ${o.id}: ${(y - long - street).toFixed(2)}`);
      }
    }
  }
  return out;
};

describe("curtain worms", () => {
  test("hang in thousands, from most of the bridges, and in no long step of the page's start", T, () => {
    const s = made();
    expect(s.worms.of.length / 2).toBeGreaterThan(10_000);
    const bridges = WAYS.filter((w) => w.form === "span" && w.hours === "always" && w.kind !== "root" && w.long > 12 && w.pts[w.pts.length >> 1][1] > 12);
    const hung = new Set(s.worms.curtains.map((c) => c.way));
    expect(bridges.filter((w) => hung.has(w.id)).length / bridges.length).toBeGreaterThan(0.8);
    expect(longest).toBeLessThan(120);
  });
  test("none hangs lower than a head over a street, or into a home", T, () => {
    const s = made();
    expect(lowOver(s.worms).slice(0, 8)).toEqual([]);
    const inside = s.worms.curtains.filter((c) => HOMES.some((h) => Math.hypot(h.p[0] - c.at[0], h.p[2] - c.at[2]) < h.r * 0.6 && c.low < h.p[1] + h.h * 0.7 && c.at[1] - 0.3 > h.p[1]));
    expect(inside.map((c) => c.way)).toEqual([]);
    // fails on worms twice as long
    expect(lowOver({ ...s.worms, at: s.worms.at.map((v, i) => (i % 4 === 3 ? v * 2.5 : v)) }).length).toBeGreaterThan(20);
  });
  test("a curtain goes out for one breath when somebody passes below it, and only that one's neighbours", T, () => {
    const s = made();
    const px = () => (s.group.children.map((m) => ((m as THREE.Mesh).material as THREE.ShaderMaterial).uniforms?.outs?.value as THREE.DataTexture | undefined).find(Boolean)!.image.data as Uint8Array);
    const parts = { ball: () => undefined } as never;
    const glows = { put3: () => undefined } as never;
    const eye = new THREE.Vector3(1e4, 0, 0);
    const k = s.worms.curtains.findIndex((c) => c.at[1] - c.low > 1.5);
    const c = s.worms.curtains[k];
    s.draw(parts, glows, 100, eye, 1);
    expect(px().every((v) => v === 255)).toBe(true);
    s.pass(c.at[0], c.low - 3, c.at[2], 100);
    s.draw(parts, glows, 100 + BREATH.out / 2, eye, 1);
    expect(px()[k]).toBe(0);
    expect(px().filter((v) => v < 255).length).toBeLessThan(12);
    s.draw(parts, glows, 100 + BREATH.out + BREATH.back + 0.1, eye, 1);
    expect(px().every((v) => v === 255)).toBe(true);
    // who walks on the bridge itself, or far below, doesn't put it out
    s.pass(c.at[0], c.at[1] + 0.1, c.at[2], 200);
    s.pass(c.at[0], c.low - 30, c.at[2], 200);
    s.draw(parts, glows, 200.5, eye, 1);
    expect(px()[k]).toBe(255);
  });
});

describe("footprints in the dusk moss", () => {
  test("who walks leaves one each half step, left and right, and the oldest is written over", T, () => {
    const s = new Small();
    for (let i = 0; i <= 100; i++) s.tread(1, i * 0.1, 5, 0, Math.PI / 2, 1, i * 0.1);
    // ten units at 0.4 a print
    expect(s.prints).toBeGreaterThan(20);
    expect(s.prints).toBeLessThan(30);
    const at = ((s.group.children[0] as THREE.Mesh).geometry as THREE.BufferGeometry).getAttribute("iAt");
    const sides = [0, 1, 2, 3].map((i) => Math.sign(at.getZ(i)));
    expect(sides[0]).toBe(-sides[1]);
    expect(sides[1]).toBe(-sides[2]);
    // standing still leaves none, nor does stepping off a ride far away
    const n = s.prints;
    for (let i = 0; i < 50; i++) s.tread(1, 10, 5, 0, 0, 1, 20 + i);
    s.tread(1, 90, 5, 0, 0, 1, 80);
    expect(s.prints).toBe(n);
    for (let i = 0; i < 9000; i++) s.tread(2, i * 0.5, 5, 0, 0, 1, 100 + i * 0.1);
    expect(s.prints).toBe(1600);
    expect(HEAL).toBeGreaterThan(20);
  });
});

describe("script snails", () => {
  test("write on the bark beside the galleries, breast-high, and graze to and fro without a jump", T, () => {
    const s = made();
    expect(s.scripts.length).toBeGreaterThan(300);
    const elders = Object.values(ELDER);
    const off = s.scripts.filter((l) =>
      l.pts.some((p) => !elders.some((e) => {
        const m = elderMid(e, p[1]);
        const a = Math.atan2(p[0] - m[0], p[2] - m[2]);
        return Math.abs(Math.hypot(p[0] - m[0], p[2] - m[2]) - elderR(e, a, p[1])) < 0.2;
      })),
    );
    expect(off.length).toBe(0);
    for (let t = 0; t < 400; t += 0.5) expect(Math.abs(snailAt(0.37, t + 0.5) - snailAt(0.37, t))).toBeLessThan(0.02);
  });
});

describe("the slides in the great rain", () => {
  test("run three times as fast, from the same start to the same end", () => {
    const s = SLIDERS[0];
    const at = (since: number, pace?: number) => sliderAt(s, s.at + since, true, pace);
    const [fast, slow] = [at(0.01, RUSH)!.p, at(0.03)!.p];
    expect(Math.hypot(fast[0] - slow[0], fast[1] - slow[1], fast[2] - slow[2])).toBeLessThan(1e-6);
    expect(at(SLIDE_HOURS * 0.5)).not.toBeNull();
    expect(at(SLIDE_HOURS * 0.5, RUSH)).toBeNull();
  });
});
