/**
 * The street's planning beside the page, in a worker (A24): life's map worked out ahead (`errands-baked.ts`) and
 * life's `Crowd`, run here while the page builds the city, so the hour's people are out when it is shown. The
 * worker fetches the hour's books itself: the page's own thread is held by the start-up until ready, and
 * whatever it fetches is only read then. Messages: `crowd-engine.ts`.
 */
import { Crowd } from "./crowd";
import { planKey, type FromEngine, type ToEngine, type Want } from "./crowd-engine";
import { Ways, type Day } from "./errands";
import type { Now } from "./errands-kinds";
import { gunzip, unbake } from "./errands-baked";
import { BAKED, BAKED_SUM } from "./errands-baked-data";
import { Air } from "./flight";

let origin = performance.timeOrigin;
/** The page's clock, as `performance.now()` there. */
const pageNow = () => Math.round(performance.timeOrigin + performance.now() - origin);
const post = (m: FromEngine) => (self as unknown as { postMessage(m: unknown): void }).postMessage(m);
const note = (text: string) => post({ kind: "note", text: `${text} at ${pageNow()} ms` });
const breathe = () => new Promise<void>((r) => setTimeout(r, 0));

let crowd: Crowd | null = null;
/** the baked map is for another drawing; the streets come from the page's triangles */
let stale = false;
let fromSoups = false;
/** the last plan asked for, to be made again on other streets */
let last: Want | null = null;
let clear: [number, number, number][] = [];
let want: Want | null = null;
let busy = false;
const days = new Map<string, Promise<Day>>();

async function streets() {
  note("worker began");
  const b = unbake(await gunzip(BAKED));
  const ways = Ways.baked(b);
  if (stale) return;
  crowd = Crowd.on(ways, Air.baked(ways.taken, b));
  crowd.keepClear(clear);
  note("streets read");
  void go();
}
/** Asked before the page knew the hour: the hour, weather and what is coming, from the city's server (once). */
const settled = new Map<Want, Promise<Want>>();
function settle(w: Want): Promise<Want> {
  let p = settled.get(w);
  if (!p) settled.set(w, (p = settleNow(w)));
  return p;
}
async function settleNow(w: Want): Promise<Want> {
  if (w.now.hour >= 0) return w;
  const r = await fetch(`${w.base}/state`);
  if (!r.ok) throw new Error(`${r.status}`);
  const s = (await r.json()) as { hour: number; weather: Now["weather"]; coming?: Now["coming"] };
  const now: Now = { hour: Math.floor(s.hour) % 24, weather: s.weather, coming: s.coming ?? [] };
  note(`the hour (${now.hour}) came`);
  return { ...w, now, key: planKey(now.hour, now, w.small) };
}
/** The books of an hour: given by the page, or fetched here from the city's server. */
function books(w: Want): Promise<Day> {
  if (w.day) return Promise.resolve(w.day);
  const url = `${w.base}/day?hour=${w.now.hour}`;
  let p = days.get(url);
  if (!p) {
    p = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`${r.status}`);
      return r.json() as Promise<Day>;
    });
    days.set(url, p);
    p.then(() => note(`books of ${w.now.hour} came`)).catch(() => days.delete(url));
  }
  return p;
}
/** Plans what is wanted, the newest first: a newer want stops an older plan where it is. */
async function go() {
  if (busy) return;
  busy = true;
  try {
    while (crowd && want) {
      const asked = want;
      let job: Want;
      let day: Day;
      try {
        job = await settle(asked);
        day = await books(job);
      } catch (e) {
        post({ kind: "failed", key: asked.key, why: (e as Error).message });
        if (want === asked) want = null;
        continue;
      }
      if (want !== asked) continue;
      // Planned already, for the same hour and sky (the page asked what the worker had begun by itself).
      if (job.key === done && !asked.day) {
        if (want === asked) want = null;
        continue;
      }
      running = job.key;
      const c = crowd;
      (c as unknown as { small: boolean }).small = job.small;
      c.sky(job.now.hour, job.now.weather, job.now.coming);
      c.setDay(day);
      let stale = false;
      // Those planned so far, door by door, now and then: on a busy computer the page may be ready before the
      // whole hour is (each door's people are final once planned).
      let [sent, last] = [0, performance.now()];
      while (!c.work(20)) {
        if (performance.now() - last > 400 && c.walkers.length > sent) {
          post({ kind: "some", key: job.key, walkers: c.walkers.slice(sent) });
          [sent, last] = [c.walkers.length, performance.now()];
        }
        await breathe();
        // Asked for something newer, or the streets were worked out anew: begin again.
        if (want !== asked || crowd !== c) {
          stale = true;
          break;
        }
      }
      if (stale) continue;
      note(`${job.key}: ${c.walkers.length} planned`);
      post({ kind: "plan", key: job.key, day: day.hour, walkers: c.walkers, groups: c.groups, lost: c.lost });
      done = job.key;
      if (want === asked) want = null;
    }
  } finally {
    busy = false;
  }
}

/** what is being planned and what was planned last (`planKey`): asked again, they aren't begun again */
let running = "";
let done = "";
const ask = (m: Want) => {
  last = m;
  if (want && m.key === want.key) return;
  if (m.key && (m.key === running || m.key === done) && m.base === (want ?? m).base) return;
  want = m;
  // The hour and its books are asked for at once, while the map is read.
  void settle(m)
    .then((w) => books(w))
    .catch(() => {});
  void go();
};
// It begins by itself, the hour and its books from the city's server, without waiting for the page's word: the
// page's messages reach it only when the page's thread is free, and the city's start-up holds that until ready.
ask({ kind: "want", key: "", base: `${self.location.origin}/api/skerry`, now: { hour: -1, weather: "clear", coming: [] }, small: false });
void streets();

self.onmessage = (e: MessageEvent<ToEngine>) => {
  const m = e.data;
  if (m.kind === "boot") {
    origin = m.origin;
    post({ kind: "began" });
    // A map made for another drawing of the city is no use: the page works it out itself then.
    if (m.sum !== undefined && m.sum !== BAKED_SUM) {
      crowd = null;
      post({ kind: "failed", key: "", why: "drawn differently" });
    }
  } else if (m.kind === "sum") {
    // The map was made for another drawing of the city: worked out here from the page's triangles instead
    // (seconds more, but not on the page's thread), and the hour planned again on it.
    if (m.sum !== BAKED_SUM && !fromSoups) {
      stale = true;
      crowd = null;
      post({ kind: "want-soups" });
    }
  } else if (m.kind === "soups") {
    fromSoups = true;
    crowd = new Crowd(m.soups, { baked: false });
    crowd.keepClear(clear);
    note("streets worked out from the page's triangles");
    done = running = "";
    if (last) want = last;
    void go();
  } else if (m.kind === "clear") {
    // Where the nineteen stand: no fairy hovers there, from the next plan on.
    clear = m.points;
    crowd?.keepClear(clear);
  } else if (m.kind === "want") ask(m);
};
