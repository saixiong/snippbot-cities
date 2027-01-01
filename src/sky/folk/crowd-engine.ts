/**
 * The page's side of the street's worker (`crowd-worker.ts`): one for the page, begun as soon as the page opens
 * (`warmCrowd`, before the city's drawing is even fetched), so that the hour's people are planned while the city
 * is built (A24). Without workers (tests, old browsers) there is none and `EarlyCrowd` leaves it all to life's
 * `Crowd` as before. The worker's code, with life's map, is a file of its own (1.9 MB), fetched by the worker.
 */
import type { Day, Walker } from "./errands";
import type { Now } from "./errands-kinds";
import type { Group } from "./errands-together";

/** A plan asked for: the books (or where to fetch them), the hour, weather and what is coming, the screen. */
export interface Want {
  kind: "want";
  key: string;
  base: string;
  day?: Day;
  now: Now;
  small: boolean;
}
export type ToEngine =
  | { kind: "boot"; origin: number; sum?: number }
  | { kind: "sum"; sum: number }
  | { kind: "clear"; points: [number, number, number][] }
  | { kind: "soups"; soups: Float32Array[] }
  | Want;
export type FromEngine =
  | { kind: "began" }
  | { kind: "want-soups" }
  | { kind: "note"; text: string }
  | { kind: "failed"; key: string; why: string }
  | { kind: "some"; key: string; walkers: Walker[] }
  | { kind: "plan"; key: string; day: number; walkers: Walker[]; groups: Group[]; lost: number };
/** What a plan is for: the books' hour, the hour, weather and what is coming, and the screen. */
export const planKey = (day: number, now: Now, small: boolean) =>
  `${day}|${now.hour}|${now.weather}|${now.coming.map((c) => `${c.in}${c.is}`).join()}|${small ? 1 : 0}`;

export interface Engine {
  send(m: ToEngine, transfer?: Transferable[]): void;
  /** who hears what the worker sends: the page's one crowd; what came before it listened is given at once */
  listen(on: (m: FromEngine) => void): void;
  /** the last plan asked for, and where the books are fetched */
  asked: string;
  base: string;
  /** whether the worker can't plan here (another drawing, no books): then the page plans */
  failed: boolean;
  /** when the worker is running */
  begun: Promise<void>;
}
let engine: Engine | null | undefined;
/** For the page's own measures (`dev/high-skerry.fill.mjs` sets `skyCrowdLog`): when what happened. */
export const note = (text: string) => {
  if ((globalThis as { skyCrowdLog?: boolean }).skyCrowdLog) console.info(`crowd: ${text} (page at ${Math.round(performance.now())} ms)`);
};

/** The page's worker, if it was begun (`warmCrowd`); null where there is none. */
export function crowdEngine(): Engine | null {
  return engine ?? null;
}

/**
 * Begins the worker and asks it for the first hour's people: call it as soon as the page opens, with the hour,
 * weather and what is coming if it knows them (else the worker asks the city's server for them), whether the
 * screen is small (fewer are drawn there) and where the city's server is.
 */
export function warmCrowd(now: Now | null, small: boolean, base = "/api/skerry") {
  if (engine !== undefined) return;
  if (typeof Worker === "undefined" || typeof DecompressionStream === "undefined") {
    engine = null;
    return;
  }
  let w: Worker;
  try {
    // It begins its work by itself (`crowd-worker.ts`): messages to it wait until the page's thread is free, and
    // from about 1 s to ready the city's start-up holds that thread (measured: begun at 0.8 s, done before ready).
    const t = performance.now();
    w = new Worker(new URL("./crowd-worker.ts", import.meta.url), { type: "module" });
    note(`the worker made in ${Math.round(performance.now() - t)} ms`);
  } catch (err) {
    console.warn("the street's worker could not begin:", err);
    engine = null;
    return;
  }
  let on: ((m: FromEngine) => void) | null = null;
  const waiting: FromEngine[] = [];
  let began = () => {};
  const e: Engine = {
    begun: new Promise<void>((r) => (began = r)),
    send(m, transfer) {
      if (m.kind === "want") e.asked = m.key;
      w.postMessage(m, transfer ?? []);
    },
    listen(f) {
      on = f;
      for (const m of waiting.splice(0)) f(m);
    },
    asked: "",
    base: new URL(base, location.href).href,
    failed: false,
  };
  w.onmessage = (ev: MessageEvent<FromEngine>) => {
    const m = ev.data;
    if (m.kind === "began") return began();
    if (m.kind === "note") note(m.text);
    if (m.kind === "failed" && !m.key) e.failed = true;
    if (on) on(m);
    else waiting.push(m);
  };
  w.onerror = (ev) => {
    e.failed = true;
    console.warn("the street's worker:", ev.message);
    on?.({ kind: "failed", key: "", why: ev.message });
    began();
  };
  e.send({ kind: "boot", origin: performance.timeOrigin });
  if (now) {
    const at: Now = { ...now, hour: Math.floor(now.hour) % 24 };
    // The books' hour is the hour's: until they come it is the same number.
    e.send({ kind: "want", key: planKey(at.hour, at, small), base: e.base, now: at, small });
  } else e.send({ kind: "want", key: "", base: e.base, now: { hour: -1, weather: "clear", coming: [] }, small });
  note("warmed");
  engine = e;
}
