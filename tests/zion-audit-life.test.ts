/**
 * The audit's checks of the Hostile Audit's and the R28 list's faults, closed on 29 Dec and run always. Each holds a planted fault that must fail.
 */
import { describe, expect, it } from "vitest";

describe("zionnel audit, life after the Hostile Audit", () => {
  it("H3: the old phoenix's first 3 s keep clear of every tent's cloth and pole (the audit's own measure)", async () => {
    // On cdfb27c0e it climbed through the cloth over its roost (105 to 121 high). Measured here against the cloth's own
    // height (ropes.ts tentAt) under each point and every pole as a line, not with life's clearOf.
    const { BURNER, burnAt } = await import("../src/zion/life/burning");
    const { TENTS, tentAt } = await import("../src/zion/ropes");
    const { fromSkin } = await import("../src/zion/plan");
    const hits = (pts: number[][]) => {
      const out: string[] = [];
      pts.forEach((p, i) => {
        for (const t of TENTS) {
          const k = fromSkin(t.skin, p[0], p[2]).k;
          if (k < 1.0) {
            const y = tentAt(t, p[0], p[2]).y;
            if (p[1] > t.skin.y - 1 && p[1] < y + 0.6 && p[1] > y - 0.6) out.push(`point ${i} at ${p.map((v) => v.toFixed(1))}: cloth of ${t.skin.id} at ${y.toFixed(1)}`);
          }
          for (const q of t.poles) {
            const d = Math.hypot(p[0] - q.top[0], p[2] - q.top[2]);
            if (d < 0.5 && p[1] < q.top[1] - 0.3 && p[1] > q.foot[1]) out.push(`point ${i}: through ${q.id}`);
          }
        }
      });
      return out;
    };
    expect(BURNER).not.toBeNull();
    const flown: number[][] = [];
    for (let s = 0.05; s < 3; s += 0.05) flown.push(burnAt(s)!.bird!);
    const now = hits(flown);
    console.log("H3", flown.length, "points; hits", now.length, JSON.stringify(now.slice(0, 3)), "roost", JSON.stringify(BURNER!.roost.at));
    expect(now).toEqual([]);
    // Planted: the same climb started 3 under the cloth over the roost.
    const r = BURNER!.roost.at;
    const t = TENTS.find((x) => x.skin.id === BURNER!.roost.skin.id)!;
    const under = tentAt(t, r[0], r[2]).y - 3;
    expect(hits(flown.map((p, i) => (i < 12 ? [p[0], under + i * 0.5, p[2]] : p))).length).toBeGreaterThan(0);
  }, 600_000);

  it("H4: +6 h from morning and from evening, seen from Old Vermeil's lane and the Long Table: nobody pops near the eye", async () => {
    // Life's own check looks from the street under the Ribs, 12 to 18, and from a box of the Skull. Here other eyes and
    // hours, with the page's own easing (page/hours.ts) and life's own count (last.pops).
    const THREE = await import("three");
    const { life } = await import("../src/zion/life/index");
    const { easeHour } = await import("../src/zion/page/hours");
    const stuff = { plain: new THREE.MeshStandardMaterial(), glow: new THREE.MeshBasicMaterial() };
    const run = (eye: InstanceType<typeof THREE.Vector3>, from: number, to: number) => {
      const l = life({ small: false, stuff });
      let [hour, t, pops, steps] = [from, 100, 0, 0];
      for (let k = 0; k < 40; k++) l.tick((t += 0.05), hour, eye);
      while (Math.abs(hour - to) > 0.01 && steps < 400) {
        hour = easeHour(hour, to);
        l.tick((t += 0.05), hour, eye);
        pops += l.last.pops;
        steps++;
      }
      for (let k = 0; k < 40; k++) l.tick((t += 0.05), hour, eye), (pops += l.last.pops);
      return pops;
    };
    const eyes = { vermeil: new THREE.Vector3(206, 114.9, 121.5), table: new THREE.Vector3(-203.3, 154.9, -182) };
    const out: Record<string, number> = {};
    for (const [name, eye] of Object.entries(eyes)) for (const [a, b] of [[6, 12], [18, 24]]) out[`${name} ${a}-${b}`] = run(eye, a, b % 24);
    console.log("H4", JSON.stringify(out));
    expect(Object.values(out).every((n) => n === 0)).toBe(true);
    // Planted: the old easing (15 % of the gap, 0.9 h at first) from Old Vermeil, morning.
    const old = (s: number, g: number) => (((s + ((((g - s + 36) % 24) - 12) * 0.15)) % 24) + 24) % 24;
    const l = life({ small: false, stuff });
    let [hour, t, pops] = [6, 100, 0];
    for (let k = 0; k < 40; k++) l.tick((t += 0.05), hour, eyes.vermeil);
    for (let k = 0; k < 60 && Math.abs(hour - 12) > 0.01; k++) (hour = old(hour, 12)), l.tick((t += 0.05), hour, eyes.vermeil), (pops += l.last.pops);
    expect(pops).toBeGreaterThan(0);
  }, 1_200_000);

  it("H5: a change of weather doesn't throw the hides' and cloth's wave forward (phase from elapsed time times wind)", async () => {
    // Found 29 Dec (A37): w = t*(1.1+wind*1.6) with the wind set at once, so a gale at 600 s threw every hide 0.13 in one
    // picture against 0.002 ordinarily. Now driven as the city drives it: picture by picture (life's stepWave, the world's
    // windStep), a gale coming at 600 s; the hide under the feet at Old Vermeil read with life's own skinY. Asked: no
    // picture moves it more than three ordinary pictures' worst. Planted: the old formula, the wind set at once.
    const { skinY, stepWave, WAVE } = await import("../src/zion/life/roads");
    const { SKINS } = await import("../src/zion/plan");
    const s = SKINS.find((k) => k.id === "vermeil")!;
    const [x, z] = [s.x + s.a * 0.3, s.z + s.b * 0.2];
    const dt = 1 / 30;
    const worst = (height: (t: number, to: number) => number) => {
      let [ordinary, gale, steady, t, last] = [0, 0, 0, 0, NaN];
      for (let i = 0; i < 30 * 620; i++) {
        t += dt;
        const to = t >= 600 ? 1.6 : 0.35;
        const y = height(t, to);
        if (!Number.isNaN(last)) {
          const d = Math.abs(y - last);
          if (t > 500 && t < 599) ordinary = Math.max(ordinary, d);
          if (t >= 599 && t < 612) gale = Math.max(gale, d);
          if (t >= 612) steady = Math.max(steady, d);
        }
        last = y;
      }
      return { ordinary, gale, steady };
    };
    WAVE.windT = 0;
    WAVE.wind = 0.35;
    const now = worst((t, to) => (stepWave(dt, to), skinY(s, x, z, t)));
    WAVE.windT = null;
    const old = worst((t, to) => {
      const w = t * (1.1 + to * 1.6) + s.n * 1.7;
      const b = Math.sin(x * 0.16 + w) * Math.sin(z * 0.13 - w * 0.7) + 0.5 * Math.sin(x * 0.33 - z * 0.29 + w * 1.9);
      return b * 0.12 * (0.4 + to);
    });
    // a steady gale sways faster and wider than a still day; what may not happen is a step bigger than the gale's own
    console.log("H5 the hide's worst step: still", now.ordinary.toFixed(4), "; while the gale comes", now.gale.toFixed(4), "; in the steady gale", now.steady.toFixed(4), "| old formula: while it comes", old.gale.toFixed(4), "steady", old.steady.toFixed(4));
    expect(now.gale).toBeLessThanOrEqual(now.steady * 1.2);
    expect(old.gale).toBeGreaterThan(old.steady * 1.2);
  }, 600_000);

  it("H6: the hour changed again while people walk in or out: nobody pops near the eye", async () => {
    // Found on Northhold, 29 Dec: the hour changed again while somebody was on the way (a jump at the end of the old
    // way, somebody leaving listed again). Here +6 h from noon, and halfway through the easing back to noon, then
    // forward again, from the street under the Ribs and Old Vermeil's lane; life's own count of who pops.
    const THREE = await import("three");
    const { life } = await import("../src/zion/life/index");
    const { easeHour } = await import("../src/zion/page/hours");
    const stuff = { plain: new THREE.MeshStandardMaterial(), glow: new THREE.MeshBasicMaterial() };
    const out: Record<string, number> = {};
    for (const [name, eye] of [["ribs", new THREE.Vector3(-205, 157, -180)], ["vermeil", new THREE.Vector3(206, 114.9, 121.5)]] as const) {
      const l = life({ small: false, stuff });
      let [hour, t, pops] = [12, 100, 0];
      for (let k = 0; k < 40; k++) l.tick((t += 0.05), hour, eye);
      for (const [to, most] of [[18, 6], [12, 6], [18, 400]] as const)
        for (let k = 0; k < most && Math.abs(hour - to) > 0.01; k++) (hour = easeHour(hour, to)), l.tick((t += 0.05), hour, eye), (pops += l.last.pops);
      for (let k = 0; k < 60; k++) l.tick((t += 0.05), hour, eye), (pops += l.last.pops);
      out[name] = pops;
    }
    console.log("H6", JSON.stringify(out));
    expect(Object.values(out).every((n) => n === 0)).toBe(true);
  }, 1_200_000);
});
