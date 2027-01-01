/**
 * The books' list of who is out, for the checks: the rules' own file when it is there
 * (`dev/high-skerry.day.json`, written by `server/high_skerry_day.py`), else a small stand-in of the same
 * shape made from the register, so the ways can be tested before the rules are done.
 */
import { existsSync, readFileSync } from "node:fs";
import { BUILDINGS } from "../src/sky/register";
import { SPOTS } from "../src/sky/plan";
import { ROLE_OF } from "../src/sky/folk/errands-roles";
import { peopleOf } from "../src/sky/folk/look";
import type { Day, Out } from "../src/sky/folk/errands";

const OWN = new URL("../dev/high-skerry.day.json", import.meta.url);
const FILE = OWN;
export const REAL = existsSync(FILE);
const WORDS: Day["kinds"] = {
  work: { go: "Goes from {a} to work at {b}", back: "Goes home from {b} to {a}", both: false },
  home: { go: "Goes home from {a} to {b}", back: "Goes back from {b} to {a}", both: false },
  "shop.meal": { go: "Goes from {a} to eat at {b}", back: "Comes back to {a} from {b}", both: true },
  "shop.ware": { go: "Goes from {a} to buy at {b}", back: "Comes back to {a} from {b} with it", both: true },
  "shop.care": { go: "Goes from {a} to {b}", back: "Comes back to {a} from {b}", both: true },
  "shop.fix": { go: "Takes something from {a} to be mended at {b}", back: "Brings it home to {a} from {b}", both: true },
  deliver: { go: "Takes goods from {a} to {b}", back: "Comes back to {a} from {b}", both: true },
  fetch: { go: "Fetches crates from {a} for {b}", back: "Takes them back to {a} from {b}", both: true },
  post: { go: "Carries the post from {a} to {b}", back: "Goes back to {a} from {b}", both: true },
  lamps: { go: "Sees to the lamps from {a} to {b}", back: "Goes back to {a} from {b}", both: true },
  visit: { go: "Visits {b} from {a}", back: "Comes back to {a} from {b}", both: true },
  school: { go: "Goes from {a} to school at {b}", back: "Goes home to {a} from {b}", both: true },
  water: { go: "Carries water from {a} to {b}", back: "Comes back to {a} from {b}", both: true },
};
const role = (id: string) => ROLE_OF[BUILDINGS.find((b) => b.id === id)?.kind ?? ""] ?? id;
/** A stand-in hour: somebody from most homes, to the nearest of a few trades, as the rules would send them. */
function standIn(hour: number): Day {
  const out: Out[] = [];
  const by = (r: string) => BUILDINGS.filter((b) => role(b.id) === r);
  const near = (x: number, z: number, list: { id: string; x: number; z: number }[], n: number) =>
    list
      .map((o) => ({ o, d: Math.hypot(o.x - x, o.z - z) }))
      .filter((p) => p.d > 6 && p.d < 50)
      .sort((p, q) => p.d - q.d)[n % 5]?.o;
  const codes = ["work", "shop.meal", "shop.ware", "shop.care", "shop.fix", "visit", "home"];
  const to: Record<string, { id: string; x: number; z: number }[]> = {
    work: [...by("make"), ...by("office"), ...by("learn"), ...SPOTS.filter((s) => s.room)],
    "shop.meal": by("meal"),
    "shop.ware": by("ware"),
    "shop.care": by("care"),
    "shop.fix": by("fix"),
    visit: [...by("home"), ...by("noble")],
    home: [...by("home"), ...by("bed")],
  };
  const homes = [...by("home"), ...by("noble"), ...by("bed")];
  let n = 0;
  for (let round = 0; round < 4; round++)
    for (const h of homes) {
      const code = codes[(n * 7 + round) % codes.length];
      const t = near(h.x, h.z, to[code], n + round);
      n++;
      if (!t) continue;
      const key = `${BUILDINGS.indexOf(h)}.${round}`;
      out.push([key, h.id, t.id, code, peopleOf(key)]);
    }
  for (const p of by("call").slice(0, 6))
    for (let i = 0; i < 6; i++) {
      const t = near(p.x, p.z, homes, i);
      if (t) out.push([`${BUILDINGS.indexOf(p)}.${i}`, p.id, t.id, "post", peopleOf(`${p.id}${i}`)]);
    }
  for (const m of [...by("make"), ...by("grow"), ...by("meal")].slice(0, 60)) {
    const t = near(m.x, m.z, [...by("store"), ...by("meal"), ...by("home")], 1);
    if (t) out.push([`${BUILDINGS.indexOf(m)}.0`, m.id, t.id, "deliver", peopleOf(`${m.id}d`)]);
  }
  return { hour, kinds: WORDS, out: out.slice(0, 760) };
}
/** The books for one hour. */
export function dayAt(hour: number): Day {
  if (!REAL) return standIn(hour);
  const all = JSON.parse(readFileSync(FILE, "utf8")) as { hours: Day[] };
  return all.hours.find((d) => d.hour === hour) ?? standIn(hour);
}
