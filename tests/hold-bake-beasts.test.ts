/** Not a check: it plans the thrums' circuits, holds them against what is drawn, and goes round whatever is too tight. */
import { writeFileSync } from "node:fs";
import { it } from "vitest";
import { planned } from "../src/hold/beasts";
import { NODES } from "../src/hold/ways";
import type { P3 } from "../src/hold/base";
import { lineWrong, type Solid, solidCity } from "./hold-solid";

/** As the check measures, with a margin: a line that only just clears is pushed back in by the rounding when written. */
const strict = (city: Solid, pts: readonly P3[]) => {
  const r = pts.map((p) => p.map((v) => +v.toFixed(2)) as P3);
  return [...lineWrong(city, r, 0.7, 0.06), ...lineWrong(city, r, 0.78)];
};
/** Moves a line a little to the side wherever something is in its way. */
const nudge = (city: Solid, l: P3[]): P3[] => {
  let pts = l.map((p) => [...p] as P3);
  for (let pass = 0; pass < 14; pass++) {
    const bad = strict(city, pts);
    if (!bad.length) break;
    const by = new Float64Array(pts.length);
    for (const { i } of bad) {
      const [a, b] = [pts[Math.max(0, i - 1)], pts[Math.min(pts.length - 1, i + 3)]];
      const d = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
      const [nx, nz] = [(b[2] - a[2]) / d, -(b[0] - a[0]) / d];
      const part = pts.slice(Math.max(0, i - 1), i + 4);
      for (const o of [0.15, -0.15, 0.3, -0.3, 0.45, -0.45, 0.6, -0.6, 0.8, -0.8, 1, -1]) {
        if (strict(city, part.map((p): P3 => [p[0] + nx * o, p[1], p[2] + nz * o])).length) continue;
        for (let j = i - 1; j < i + 4; j++) if (j > 0 && j < pts.length - 1 && Math.abs(o) > Math.abs(by[j])) by[j] = o;
        break;
      }
    }
    // Gently in and out again.
    for (let k = 0; k < 4; k++) for (let j = 1; j < by.length - 1; j++) if (!by[j] || k > 1) by[j] = (by[j - 1] + 2 * by[j] + by[j + 1]) / 4 || 0;
    pts = pts.map((p, i): P3 => {
      const [a, b] = [pts[Math.max(0, i - 1)], pts[Math.min(pts.length - 1, i + 1)]];
      const d = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
      const [x, z] = [p[0] + ((b[2] - a[2]) / d) * by[i], p[2] - ((b[0] - a[0]) / d) * by[i]];
      const g = by[i] ? city.under(x, z, p[1] + 0.5, p[1] - 0.8) : null;
      return [x, g ? (g.y + p[1]) / 2 : p[1], z];
    });
  }
  return pts;
};
it.runIf(process.env.BAKE)("writes the circuits down", () => {
  const city = solidCity();
  const shut = new Map<number, number>();
  const plan = () => planned(shut).map((c) => ({ id: c.id, legs: c.legs && c.legs.map((l) => nudge(city, l)) }));
  let all = plan();
  let best = { left: Infinity, all };
  for (let i = 0; i < 14; i++) {
    let more = 0;
    const left: string[] = [];
    for (const c of all) {
      if (!c.legs) left.push(`${c.id}: no way`);
      for (const l of c.legs ?? [])
        for (const w of strict(city, l)) {
          left.push(`${c.id}: ${w.why}`);
          const p = l[Math.min(l.length - 1, w.i + 1)];
          for (const n of NODES) if (n.kind !== "road" && n.kind !== "gate" && Math.hypot(n.p[0] - p[0], n.p[2] - p[2]) < 0.8 && Math.abs(n.p[1] - p[1]) < 1.5 && (shut.get(n.id) ?? 1) < 60) (shut.set(n.id, (shut.get(n.id) ?? 1) * 2.5), more++);
        }
    }
    console.log("round", i, "shut", shut.size, left.length, [...new Set(left)].slice(0, 6).join(" | "));
    if (left.length < best.left) best = { left: left.length, all };
    if (!more) break;
    all = plan();
  }
  console.log("best", best.left);
  const data = best.all.filter((c) => c.legs).map((c) => ({ id: c.id, legs: c.legs!.map((l) => l.map((p) => p.map((v) => +v.toFixed(2)))) }));
  writeFileSync(new URL("../src/hold/beasts.data.ts", import.meta.url), `/** Written by \`dev/bake.sh\`. Don't edit. */\nimport type { Drawn } from "./beasts";\nexport const DRAWN: Drawn[] = JSON.parse(\n  ${JSON.stringify(JSON.stringify(data))},\n);\n`);
}, 300000);
