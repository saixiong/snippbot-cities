/**
 * Audit (lane audit): people and beasts outdoors.
 * 1. Feet don't slide: in one half step a leg sweeps 2·leg·sin(swing) under the hip; the body must go about as far.
 *    The swing is the shader's (`LIMBS_HEAD` in figure.ts), the step and the phase are what `Life` hands the crowd.
 * 2. Beasts never stand in one another: the caravans, the herds, the resting ones and the hoist thrum, all at once.
 */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { Beasts, GREAT } from "../src/hold/beasts";
import { machines, run } from "../src/hold/places";
import { BODY, LIMBS_HEAD } from "../src/hold/figure";
import type { Folk } from "../src/hold/land";
import { Life } from "../src/hold/life";
import { weather } from "../src/hold/stuff";

/** How far a leg swings either way for a step of 1, as the shader has it. */
const SWING = (() => {
  const m = /if\(l<1\.5\) return s\*([\d.]+)/.exec(LIMBS_HEAD);
  if (!m) throw new Error("the leg's swing is no longer where this test reads it (figure.ts LIMBS_HEAD)");
  return +m[1];
})();
/** How much farther the body goes than its feet, for a stretch walked against the phase that went by. */
export const slide = (walked: number, phase: number, step: number, leg: number) => (walked * Math.PI) / Math.abs(phase) / (2 * leg * Math.sin(step * SWING));

type Put = { x: number; z: number; phase: number; step: number };
const record = (life: Life, t: number, hour: number) => {
  const out = new Map<number, Put>();
  const c = life.crowd as unknown as { put: (...a: number[]) => void };
  const was = c.put;
  c.put = (i: number, _s: number, x: number, _y: number, z: number, _yaw: number, phase: number, step: number) => void out.set(i, { x, z, phase, step });
  life.move(t, hour, null);
  c.put = was;
  return out;
};

describe("audit: life outdoors", () => {
  it("the measure: a body that goes twice as far as its feet is seen", () => {
    const leg = 0.4;
    const half = 2 * leg * Math.sin(0.85 * SWING);
    expect(slide(half, Math.PI, 0.85, leg)).toBeCloseTo(1);
    expect(slide(2 * half, Math.PI, 0.85, leg)).toBeCloseTo(2);
  });
  it("walkers' feet don't slide on the ground", () => {
    const life = new Life(weather(), false, new Map());
    const who = (life as unknown as { who: { id: number; e: { folk: Folk } }[] }).who;
    const folkOf = new Map(who.map((o) => [o.id, o.e.folk]));
    const [a, b] = [record(life, 200, 12), record(life, 200.05, 12)];
    const ratios = new Map<Folk, number[]>();
    for (const [id, p] of a) {
      const q = b.get(id);
      const folk = folkOf.get(id);
      if (!q || !folk || p.step <= 0) continue;
      const walked = Math.hypot(q.x - p.x, q.z - p.z);
      const dp = q.phase - p.phase;
      if (walked < 0.005 || Math.abs(dp) < 1e-6) continue;
      (ratios.get(folk) ?? ratios.set(folk, []).get(folk)!).push(slide(walked, dp, p.step, BODY[folk].leg));
    }
    const median = (v: number[]) => [...v].sort((x, y) => x - y)[v.length >> 1];
    const said = [...ratios].map(([f, v]) => `${f}: ${median(v).toFixed(2)} (${v.length})`);
    expect(ratios.size, said.join()).toBe(4);
    const bad = [...ratios].filter(([, v]) => median(v) > 1.35 || median(v) < 0.7).map(([f, v]) => `${f} goes ${median(v).toFixed(2)}x as far as its feet`);
    expect(bad, said.join()).toEqual([]);
  });
  it("beasts never stand in one another", () => {
    const beasts = new Beasts(weather(), false);
    const bad = new Map<string, string>();
    let pairs = 0;
    for (let t = 0; t < GREAT; t += 2) {
      beasts.move(t, t * 0.3, null);
      const big = beasts.now.filter((n) => n.half > 0);
      for (let i = 0; i < big.length; i++)
        for (let j = i + 1; j < big.length; j++) {
          const [p, q] = [big[i], big[j]];
          pairs++;
          const d = Math.hypot(p.p[0] - q.p[0], p.p[2] - q.p[2]);
          const key = [p.id, q.id].sort().join(" & ");
          if (d < 0.4 * (p.half + q.half) && !bad.has(key)) bad.set(key, `${key} ${d.toFixed(2)} apart at ${t}s, ${p.p.map((v) => v.toFixed(0)).join(",")}`);
        }
    }
    expect(pairs).toBeGreaterThan(1000);
    expect([...bad.values()]).toEqual([]);
  }, 120000);
  it("the thrum that turns the yard's capstan walks at the end of a bar", () => {
    const all = machines(() => new THREE.Group());
    const yard = all.get("yard")!;
    const beasts = new Beasts(weather(), false);
    const r = yard.train.wheels.find((w) => w.id === "capstan")!.r;
    const far: number[] = [];
    for (let t = 0; t < 60; t += 1.5) {
      run(yard, t, 1.5);
      yard.group.updateMatrixWorld(true);
      const spun = yard.train.spun.get("capstan")!;
      const ends = [r, -r].map((x) => spun.localToWorld(new THREE.Vector3(x, 0, 0)));
      beasts.move(t, yard.train.at("capstan"), null);
      const p = beasts.now.find((n) => n.id === "hoist")!.p;
      far.push(Math.min(...ends.map((e) => Math.hypot(e.x - p[0], e.z - p[2]))));
    }
    // A thrum is 1.45 wide at size 1: the bar it pushes ends at its chest, within a body's half width and a little.
    expect(Math.max(...far)).toBeLessThan(1.2);
  });
  it("planted: a bar end a quarter turn from the thrum is seen as far from it", () => {
    // the same sum as above for a thrum at the angle of the bar and one a quarter turn away
    const r = 2.4;
    const d = (a: number) => Math.hypot(r * Math.cos(a) - r, r * Math.sin(a));
    expect(d(0)).toBeLessThan(1.2);
    expect(d(Math.PI / 2)).toBeGreaterThan(1.2);
  });
});
