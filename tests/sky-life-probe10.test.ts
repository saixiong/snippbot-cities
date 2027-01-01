import { it } from "vitest";
import { outAt } from "../src/sky/stroll";
import { walkersAt } from "./sky-life-city";

it.runIf(process.env.SKY_LIFE_PROBE10)("one pair", () => {
  const { flyers } = walkersAt(12, "clear", [], true);
  const [a, b] = process.env.SKY_LIFE_PROBE10!.split(",").map((id) => flyers.find((w) => w.id === `out ${id}`)!);
  for (let t = 28.6; t <= 30.6; t += 0.1) {
    const [p, q] = [outAt(a, t), outAt(b, t)];
    console.log(`${t.toFixed(1)} ${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)} ${p.move} | ${q.x.toFixed(2)},${q.y.toFixed(2)},${q.z.toFixed(2)} ${q.move} d ${Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z).toFixed(2)}`);
  }
  console.log(a.round, a.phase, b.round, b.phase);
}, 600_000);
