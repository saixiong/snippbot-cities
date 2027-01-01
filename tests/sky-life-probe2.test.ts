import { it } from "vitest";
import { cellOf, WIDE } from "../src/sky/folk/errands-floor";
import { BODY_WIDE, walkerOf, type Out } from "../src/sky/folk/errands";
import { BUILDING, } from "../src/sky/register";
import { SPOT } from "../src/sky/plan";
import { city, NOW } from "./sky-life-city";
import { dayAt } from "./sky-life-day";

it.runIf(process.env.SKY_LIFE_PROBE2)("probes ways", () => {
  const { ways } = city();
  const day = dayAt(12);
  const reach = (from: number) => {
    const seen = new Uint8Array(WIDE * WIDE);
    const list = [from];
    seen[from] = 1;
    while (list.length) {
      const n = list.pop()!;
      for (const m of [n - 1, n + 1, n - WIDE, n + WIDE])
        if (!seen[m] && ways.room[m] >= BODY_WIDE) { seen[m] = 1; list.push(m); }
    }
    return seen;
  };
  let shown = 0;
  day.out.forEach((o: Out, n) => {
    if (o[4] === "fairy" || walkerOf(ways, o, day, NOW(12), n) || shown > 8) return;
    const fa = BUILDING[o[1]] ?? SPOT[o[1]];
    const ta = BUILDING[o[2]] ?? SPOT[o[2]];
    if (!fa || !ta) return;
    const a = ways.door(o[1], [ta.x, ta.z]);
    const b = ways.door(o[2], [fa.x, fa.z]);
    if (!a || !b) return;
    shown++;
    const seen = reach(cellOf(a.x, a.z));
    const coarse = ways.way([a.x, a.z], [b.x, b.z]);
    console.log(`${o[1]} > ${o[2]}: fine connected ${!!seen[cellOf(b.x, b.z)]}, coarse ${coarse ? coarse.length : null} seen ${ways.lastSeen}, rooms ${ways.roomAt(a.x, a.z).toFixed(2)} ${ways.roomAt(b.x, b.z).toFixed(2)} at ${a.x.toFixed(1)},${a.z.toFixed(1)} > ${b.x.toFixed(1)},${b.z.toFixed(1)}`);
  });
}, 600_000);
