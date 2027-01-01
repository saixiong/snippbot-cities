/**
 * The city as the checks of the people outdoors need it: drawn once, its ways found, and the books' people
 * of a few hours sent out on them. Shared by the `sky-life-*` tests.
 */
import * as THREE from "three";
import { castle, houses, nobles, rock, streets, wall } from "../src/sky/city";
import { Kit } from "../src/sky/kit";
import type { Stuffs } from "../src/sky/stuff";
import { track } from "../src/sky/train";
import { around, wonders } from "../src/sky/wonders";
import { named, Ways } from "../src/sky/folk/errands";
import { Air } from "../src/sky/folk/flight";
import { Crowd } from "../src/sky/folk/crowd";
import type { Now } from "../src/sky/folk/errands-kinds";
import { dayAt } from "./sky-life-day";

const mats = new Proxy({} as Stuffs, { get: () => new THREE.MeshBasicMaterial() });
let made: { k: Kit; soups: Float32Array[]; ways: Ways; air: Air } | null = null;
/** The city drawn, and what stands in its streets. */
export function city() {
  if (made) return made;
  const k = new Kit();
  for (const draw of [rock, houses, wall, nobles, castle, streets, track]) draw(k);
  wonders(k, mats);
  around(k, mats);
  const soups = [...k.parts.values()].map((p) => Float32Array.from(p.pos));
  const ways = new Ways(soups);
  ways.work();
  const air = Air.whole(ways.taken);
  made = { k, soups, ways, air };
  return made;
}
export const NOW = (hour: number, weather: Now["weather"] = "clear"): Now => ({ hour, weather, coming: [] });
/** Everybody the books send out at an hour, on foot. */
const known = new Map<string, ReturnType<typeof send>>();
/** Everybody the books send out at an hour, on foot and in the air; the fairies spaced in time if `space`. */
export function walkersAt(hour: number, weather: Now["weather"] = "clear", coming: Now["coming"] = [], space = false) {
  const key = `${hour} ${weather} ${JSON.stringify(coming)} ${space}`;
  let v = known.get(key);
  if (!v) known.set(key, (v = send(hour, weather, coming, space)));
  return v;
}
function send(hour: number, weather: Now["weather"], coming: Now["coming"], space: boolean) {
  void space;
  const { ways, air } = city();
  // As the page has it: the crowd, door by door.
  const crowd = Crowd.on(ways, air);
  const t0 = performance.now();
  crowd.setDay(dayAt(hour));
  crowd.sky(hour, weather, coming);
  crowd.work(Infinity);
  if (process.env.SKY_LIFE_SPENT) console.log(`sent out at ${hour}: ${(performance.now() - t0).toFixed(0)} ms; ways ${JSON.stringify(ways.spent, (_, v) => (typeof v === "number" ? Math.round(v) : v))}`);
  const all = crowd.walkers.filter((w) => !w.flies);
  const flyers = crowd.walkers.filter((w) => w.flies);
  const day = dayAt(hour);
  const fairies = day.out.filter((o) => o[4] === "fairy" && !named(o)).length;
  const grounded = Math.max(0, fairies - flyers.length - all.filter((w) => w.people === "fairy").length);
  return { all, lost: crowd.lost - grounded, day, flyers, grounded, groups: crowd.groups };
}
