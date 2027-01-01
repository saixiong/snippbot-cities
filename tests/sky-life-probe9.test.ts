import { it } from "vitest";
import { ground, railNear, RAIL } from "../src/sky/plan";
import { cellOf, BANDS } from "../src/sky/folk/errands-floor";
import { Drawn } from "./sky-life-checks";
import { city } from "./sky-life-city";

it.runIf(process.env.SKY_LIFE_PROBE9)("what is there", () => {
  const { soups, ways, air } = city();
  const d = new Drawn(soups);
  const [x, y, z] = process.env.SKY_LIFE_PROBE9!.split(",").map(Number);
  const c = cellOf(x, z);
  const bits = ways.taken.bits[c] >>> 0;
  console.log(`floor ${ways.taken.floor[c].toFixed(2)} ground ${ground(x, z).toFixed(2)} rail ${railNear(x, z).toFixed(2)} bands ${BANDS.slice(0, -1).filter((_, k) => (bits >>> k) & 1).join(" ")}`);
  for (const r of [0.2, 0.3, 0.4]) console.log(`r ${r}: drawn ${d.filled(x, y, z, r)} free ${air.free(x, z, y, r)}`);
  let best = 1e9;
  for (const p of RAIL) best = Math.min(best, Math.hypot(p.x - x, p.z - z) + Math.abs(p.y - y) * 0.001);
  const near = RAIL.reduce((a, p) => (Math.hypot(p.x - x, p.z - z) < Math.hypot(a.x - x, a.z - z) ? p : a));
  console.log(`nearest rail point ${near.x.toFixed(1)},${near.y.toFixed(1)},${near.z.toFixed(1)}`);
  // The triangles that come within half a unit of the point.
  for (const pos of soups)
    for (let i = 0; i + 8 < pos.length; i += 9) {
      const cx = (pos[i] + pos[i + 3] + pos[i + 6]) / 3;
      const cz = (pos[i + 2] + pos[i + 5] + pos[i + 8]) / 3;
      if (Math.abs(cx - x) > 3 || Math.abs(cz - z) > 3) continue;
      for (let k = 0; k < 3; k++) {
        const [px, py, pz] = [pos[i + k * 3], pos[i + k * 3 + 1], pos[i + k * 3 + 2]];
        if (Math.hypot(px - x, py - y, pz - z) < 0.6) {
          console.log(`tri ${Array.from(pos.slice(i, i + 9)).map((v) => v.toFixed(2)).join(" ")}`);
          break;
        }
      }
    }
  for (let yy = y - 1.5; yy <= y + 1.5; yy += 0.25) console.log(`y ${yy.toFixed(2)}: drawn ${d.filled(x, yy, z, 0.15)}`);
}, 600_000);
