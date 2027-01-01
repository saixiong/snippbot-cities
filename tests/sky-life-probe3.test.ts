import { it } from "vitest";
import { BUILDING } from "../src/sky/register";
import { SPOT } from "../src/sky/plan";
import { LAYERS } from "../src/sky/folk/flight";
import { city } from "./sky-life-city";
import { dayAt } from "./sky-life-day";

it.runIf(process.env.SKY_LIFE_PROBE3)("probes flights", () => {
  const { air } = city();
  const day = dayAt(12);
  const why: Record<string, number> = {};
  const note = (w: string) => (why[w] = (why[w] ?? 0) + 1);
  let shown = 0;
  air.clear();
  day.out.forEach((o, n) => {
    if (o[4] !== "fairy" || o[3] === "citizen") return;
    const fa = BUILDING[o[1]] ?? SPOT[o[1]];
    const ta = BUILDING[o[2]] ?? SPOT[o[2]];
    if (!fa || !ta) return note("unknown");
    const a = air.perches(o[1], [ta.x, ta.z], n, false, 3)[0];
    const b = air.perches(o[2], [fa.x, fa.z], n, false, 3)[0];
    if (!a) return note(`no perch at from (${BUILDING[o[1]]?.part ?? "place"} ${BUILDING[o[1]]?.kind ?? o[1]})`);
    if (!b) return note(`no perch at to (${BUILDING[o[2]]?.part ?? "place"} ${BUILDING[o[2]]?.kind ?? o[2]})`);
    const f = air.flight(a, b);
    if (f) { air.take(a); air.take(b); return note("flies"); }
    // Which layers fail, and how.
    const parts = LAYERS.map((_, l) => {
      const ya = air.height(l, a.x, a.z);
      const yb = air.height(l, b.x, b.z);
      const up = air.column(a.x, a.z, a.y, ya) && air.column(b.x, b.z, b.y, yb);
      const net = air.nets[l].way([a.x, a.z], [b.x, b.z]);
      return `${l}:${up ? "up" : "noup"}/${net ? "net" : "nonet"}`;
    });
    note(parts.join(" "));
    if (shown++ < 5) console.log(o[1], ">", o[2], a.x.toFixed(1), a.z.toFixed(1), a.y.toFixed(1), b.x.toFixed(1), b.z.toFixed(1), b.y.toFixed(1), parts.join(" "));
  });
  console.log(JSON.stringify(why, null, 1));
}, 600_000);
