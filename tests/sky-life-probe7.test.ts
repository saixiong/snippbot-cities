import { it } from "vitest";
import { outAt } from "../src/sky/stroll";
import { walkersAt } from "./sky-life-city";

it.runIf(process.env.SKY_LIFE_PROBE7)("jumps", () => {
  const { all } = walkersAt(12, "clear", [], false);
  for (const id of process.env.SKY_LIFE_PROBE7!.split(",")) {
    const w = all.find((x) => x.id === `out ${id}`);
    if (!w) continue;
    console.log(id, w.kind, "lag", w.lag, "side", w.side, "long", w.long.toFixed(2), "together", w.together?.doing, "on", JSON.stringify(w.on));
    console.log(JSON.stringify(w.steps.map((s) => (s.go ? `go ${s.a.toFixed(1)}>${s.b.toFixed(1)} ${s.secs.toFixed(1)}` : `stop ${s.s.toFixed(1)} ${s.secs.toFixed(1)} ${s.act} f${s.face.toFixed(2)}`))));
    const k = w.gone.findIndex((g) => Math.abs(g - (w.steps[2] as { s: number }).s) < 1e-3);
    console.log(`point ${k}: gone ${Array.from(w.gone.slice(Math.max(0, k - 2), k + 3)).map((g) => g.toFixed(3)).join(" ")} heads ${Array.from(w.heads!.slice(Math.max(0, k - 2), k + 3)).map((g) => g.toFixed(2)).join(" ")} segs ${Array.from(w.segs!.slice(Math.max(0, k - 2), k + 3)).map((g) => g.toFixed(2)).join(" ")} turns ${JSON.stringify(w.turns![2].map((x) => +x.toFixed(2)))}`);
    let at = (1 - w.phase) * w.round;
    for (const [n, s] of w.steps.entries()) {
      at += s.secs;
      const [p, q] = [outAt(w, at - 0.003), outAt(w, at + 0.003)];
      console.log(`end ${n}: ${p.x.toFixed(2)},${p.z.toFixed(2)} f${p.face.toFixed(2)} -> ${q.x.toFixed(2)},${q.z.toFixed(2)} f${q.face.toFixed(2)}`);
    }
  }
}, 600_000);
