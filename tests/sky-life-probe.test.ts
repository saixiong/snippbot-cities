import { it } from "vitest";
import { cellOf, BANDS } from "../src/sky/folk/errands-floor";
import { city } from "./sky-life-city";

it.runIf(process.env.SKY_LIFE_PROBE)("probes", () => {
  const { ways } = city();
  const [x0, z0, x1, z1, step] = process.env.SKY_LIFE_PROBE!.split(",").map(Number);
  const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / step));
  for (let i = 0; i <= n; i++) {
    const [x, z] = [x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n];
    const c = cellOf(x, z);
    const bits = ways.taken.bits[c] >>> 0;
    const bands = BANDS.slice(0, -1).map((b, k) => ((bits >>> k) & 1 ? b : null)).filter((b) => b !== null);
    console.log(`${x.toFixed(2)} ${z.toFixed(2)} floor ${ways.taken.floor[c].toFixed(2)} room ${ways.room[c].toFixed(2)} cliff ${bits >>> 31} bands ${bands.join(" ")}`);
  }
}, 600_000);
