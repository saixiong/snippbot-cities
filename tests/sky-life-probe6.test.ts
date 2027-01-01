import { it } from "vitest";
import { outAt } from "../src/sky/stroll";
import { walkersAt } from "./sky-life-city";

it.runIf(process.env.SKY_LIFE_PROBE6)("fairies in each other", () => {
  const { flyers } = walkersAt(12, "clear", [], true);
  let n = 0;
  for (let k = 0; k < 24 && n < 12; k++) {
    const t = k * 7.3 + 0.4;
    const ps = flyers.map((w) => ({ w, p: outAt(w, t) })).filter(({ p }) => p.shown > 0);
    for (let i = 0; i < ps.length; i++)
      for (let j = i + 1; j < ps.length; j++) {
        const [a, b] = [ps[i].p, ps[j].p];
        const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
        if (d >= 0.42) continue;
        n++;
        const near = [-0.3, -0.15, 0, 0.15, 0.3].map((dt) => {
          const [p, q] = [outAt(ps[i].w, t + dt), outAt(ps[j].w, t + dt)];
          return Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z).toFixed(2);
        });
        for (const w of [ps[i].w, ps[j].w]) console.log(`  ${w.id} round ${w.round.toFixed(1)} phase ${w.phase.toFixed(4)} flies ${w.flies} together ${w.together?.doing} steps ${w.steps.map((x) => (x.go ? "go" : x.act) + ":" + x.secs.toFixed(0)).join(" ")}`);
        console.log(`${t.toFixed(1)}: ${ps[i].w.id} (${a.move} ${ps[i].w.kind}) and ${ps[j].w.id} (${b.move} ${ps[j].w.kind}) ${d.toFixed(2)} apart at ${a.x.toFixed(1)},${a.y.toFixed(1)},${a.z.toFixed(1)}; around: ${near.join(" ")}; together ${ps[i].w.together?.doing ?? "-"} ${ps[j].w.together?.doing ?? "-"}`);
      }
  }
}, 600_000);
