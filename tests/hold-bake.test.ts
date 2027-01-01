/** Not a check: it holds the net of ways against what is drawn and writes down where they differ. Run it after any change to the plan. */
import { writeFileSync } from "node:fs";
import { it, vi } from "vitest";
import { LOTS } from "../src/hold/plan";
import { near, NODES, stepOf, type Node } from "../src/hold/ways";
import { bodyFree, findStep, solidCity, stepFree, stepWrong } from "./hold-solid";
import { from } from "../src/hold/land";
import type { P3 } from "../src/hold/base";

vi.hoisted(() => ((globalThis as { HOLD_RAW?: boolean }).HOLD_RAW = true));
it.runIf(process.env.BAKE)("writes the net down", () => {
  const city = solidCity();
  const settle = (p: P3): P3 | null => {
    const g = city.under(p[0], p[2], p[1] + 0.56, p[1] - 0.8);
    if (!g) return null;
    const q: P3 = [p[0], g.y, p[2]];
    return bodyFree(city, q) ? q : null;
  };
  const why2 = (p: P3) => {
    const g = city.under(p[0], p[2], p[1] + 0.56, p[1] - 0.8);
    return g ? `${g.what} ${(g.y - p[1]).toFixed(2)} body ${[0.5, 0.9].map((h) => city.meets([p[0] - 0.24, g.y + h, p[2]], [p[0] + 0.24, g.y + h, p[2]])[0]?.what)}` : "no ground";
  };
  const at = NODES.map((n) => settle(n.p));
  const up: [number, number][] = [];
  at.forEach((q, i) => q && Math.abs(q[1] - NODES[i].p[1]) > 0.02 && up.push([i, +(q[1] - NODES[i].p[1]).toFixed(3)]));
  const cut: [number, number][] = [];
  const add: [number, number][] = [];
  const step: [number, number, number][] = [];
  const ok = (a: number, b: number) => {
    // On a stair each link goes over one riser: the foot goes up it there, not up a slope that only nearly fits.
    if (NODES[a].kind === "stair" && NODES[b].kind === "stair" && Math.abs(at[a]![1] - at[b]![1]) >= 0.12) {
      const t = findStep(city, at[a]!, at[b]!);
      if (t !== null) return step.push([a, b, t]), true;
    }
    if (stepFree(city, at[a]!, at[b]!)) return true;
    const t = findStep(city, at[a]!, at[b]!);
    if (t !== null) step.push([a, b, t]);
    return t !== null;
  };
  const good = new Map<number, number[]>();
  const tie = (a: number, b: number) => (good.set(a, [...(good.get(a) ?? []), b]), good.set(b, [...(good.get(b) ?? []), a]));
  for (const a of NODES)
    for (const t of a.to) {
      if (t.id < a.id) continue;
      const [p, q] = [at[a.id], at[t.id]];
      if (p && q && ok(a.id, t.id)) tie(a.id, t.id);
      else cut.push([a.id, t.id]);
    }
  // Where the way was cut, another one near by.
  const flat = (n: Node) => n.kind !== "ramp" && n.kind !== "stair" && n.kind !== "road";
  for (const a of NODES) {
    if (!at[a.id] || !flat(a) || (good.get(a.id)?.length ?? 0) >= 4) continue;
    let n = 0;
    for (const b of near(a.p[0], a.p[2], 2.7).sort((p, q) => Math.hypot(p.p[0] - a.p[0], p.p[2] - a.p[2]) - Math.hypot(q.p[0] - a.p[0], q.p[2] - a.p[2]))) {
      if (b.id === a.id || b.tier !== a.tier || !flat(b) || !at[b.id] || good.get(a.id)?.includes(b.id) || n > 2) continue;
      if (Math.abs(at[a.id]![1] - at[b.id]![1]) > 0.6 || !ok(a.id, b.id)) continue;
      tie(a.id, b.id);
      add.push([a.id, b.id]);
      n++;
    }
  }
  const start = NODES.find((n) => n.kind === "gate" && n.tier === 0)!.id;
  const seen = new Set([start]);
  for (const id of seen) for (const o of good.get(id) ?? []) seen.add(o);
  const lost = NODES.filter((n) => at[n.id] && !seen.has(n.id));
  console.log("cut off", lost.length, lost.filter((_, i) => i % 12 === 0).map((n) => `${n.kind}${n.tier} ${from(n.p[0], n.p[2]).turn.toFixed(0)}/${from(n.p[0], n.p[2]).off.toFixed(0)}`).join(" | "));
  const why = new Map<string, number>();
  for (const [a, b] of cut) if (at[a] && at[b]) { const w = stepWrong(city, at[a]!, at[b]!)!.replace(/at .*/, "").replace(/[-\d.]+/g, "#"); why.set(w, (why.get(w) ?? 0) + 1); }
  console.log(JSON.stringify([...why]));
  for (const [a, b] of cut) if ([a, b].some((i) => ["road", "stair", "ramp", "gate"].includes(NODES[i].kind))) console.log("CUT", NODES[a].kind, NODES[b].kind, NODES[a].tier, from(NODES[a].p[0], NODES[a].p[2]).turn.toFixed(1), at[a] && at[b] ? stepWrong(city, at[a]!, at[b]!) : `blocked ${NODES[at[a] ? b : a].p.map((v) => v.toFixed(1))} ${why2(NODES[at[a] ? b : a].p)}`);
  if (process.env.NEAR) {
    const [t, u] = process.env.NEAR.split(",").map(Number);
    for (const n of NODES) { const w = from(n.p[0], n.p[2]); if (n.tier === t && Math.abs(w.turn - u) < 5) console.log("NEAR", n.kind, w.turn.toFixed(1), w.off.toFixed(1), seen.has(n.id) ? "ok" : at[n.id] ? "island" : `shut ${why2(n.p)}`); }
    for (const [a, b] of cut) if (NODES[a].tier === t && at[a] && at[b] && Math.abs(from(NODES[a].p[0], NODES[a].p[2]).turn - u) < 5) console.log("NEAR cut", from(NODES[a].p[0], NODES[a].p[2]).turn.toFixed(1), from(NODES[a].p[0], NODES[a].p[2]).off.toFixed(1), stepWrong(city, at[a]!, at[b]!));
  }
  const doors: [number, number, number, number, number][] = [];
  const shut: string[] = [];
  LOTS.forEach((l, i) => {
    const s0 = stepOf(l);
    let [p, s, off]: [P3 | null, P3, [number, number]] = [null, s0, [0, 0]];
    // What stands beside a door may be in the way: a step to the side, or further out.
    for (const o of [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.35], [0.4, 0.35], [-0.4, 0.35], [0, 0.8], [0.7, 0.8], [-0.7, 0.8]] as [number, number][]) {
      s = stepOf(l, ...o);
      p = settle(s);
      off = o;
      if (p) break;
    }
    const all = p ? near(p[0], p[2], 8).filter((n) => n.tier === l.tier && seen.has(n.id)) : [];
    all.sort((a, b) => Math.hypot(a.p[0] - s[0], a.p[2] - s[2]) - Math.hypot(b.p[0] - s[0], b.p[2] - s[2]));
    const n = all.find((o) => stepFree(city, p!, at[o.id]!));
    if (n) doors.push([i, n.id, +(p![1] - s[1]).toFixed(3), ...off]);
    else shut.push(`${l.tier} ${l.row} ${l.turn.toFixed(0)} ${l.off.toFixed(0)} ${p ? all.length : "no step"}`);
  });
  // Where a loaded thrum has room: nothing within reach of its flanks, from its knees to the top of its load.
  const roomy = (p: P3, r: number) => [0.7, 1.2, 1.7, 2.08].every((h) => [0, 1, 2, 3].every((i) => {
    const [c, s] = [Math.cos(i * 0.785) * r, Math.sin(i * 0.785) * r];
    return !city.meets([p[0] - c, p[1] + h, p[2] - s], [p[0] + c, p[1] + h, p[2] + s]).length;
  }));
  const broad = NODES.filter((n) => at[n.id] && seen.has(n.id) && n.kind !== "stair" && roomy(at[n.id]!, 0.74)).map((n) => n.id);
  const ample = broad.filter((id) => roomy(at[id]!, 1.15));
  console.log("broad", broad.length, ample.length);
  console.log(`${NODES.length} points, ${at.filter((q) => !q).length} in the way, ${seen.size} reached; ${cut.length} links cut, ${add.length} added; ${doors.length} doors of ${LOTS.length}; shut: ${shut.join(" | ")}`);
  writeFileSync(new URL("../src/hold/ways.data.ts", import.meta.url), `/** Written by \`BAKE=1 npx vitest run tests/hold-bake.test.ts\`. Don't edit. */\nexport const BAKED: { up: [number, number][]; cut: [number, number][]; add: [number, number][]; step: [number, number, number][]; doors: [number, number, number, number, number][]; broad: number[]; ample: number[] } = JSON.parse(\n  ${JSON.stringify(JSON.stringify({ up, cut, add, step, doors, broad, ample }))},\n);\n`);
}, 300000);
