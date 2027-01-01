/**
 * What the city's parts share (grown.ts): their names and order, what a part sends, and how world.ts takes them. Imports
 * no builder, so that a worker (grow-worker.ts) loads only the builders of the parts it grows (grow-trees.ts).
 */
import { Leaves, type Tuft } from "./leaves";
import { Grow, type Lamp, Lamps } from "./mesh";

/** What one part grows, in world.ts's order; the parts in this order are the whole of it. */
export const PARTS = ["ground", "trees", "roads", "homes"] as const;
export type Part = (typeof PARTS)[number];
export interface Grown {
  part: Part;
  g: ReturnType<Grow["data"]>;
  /** null when the fine parts come after (growPart `later`: `rest` grows them) */
  fine: ReturnType<Grow["data"]> | null;
  hours: ReturnType<Grow["data"]>;
  tufts: Float64Array;
  /** the tufts themselves, for a part grown where it is taken (growPart `here`): nothing to pack or copy */
  tuftList?: Tuft[];
  lamps: Lamp[];
  /** the skin's detail texture, grown with the homes */
  detail?: Uint8Array;
  /** what a part grown where it is taken adds to the scene as it is (the flow's water and falls) */
  object?: unknown;
  /** milliseconds, for the start's split: in all, and each builder's */
  ms: number;
  steps: Record<string, number>;
  /** when it began, by its own thread's clock: in a worker, how long the worker took to load the city's modules */
  began: number;
}
/** a tuft in numbers: p, r, n, col, form, seed, sway, up (and whether it has one), near */
const TUFT = 17;
const packTufts = (list: readonly Tuft[]) => {
  const a = new Float64Array(list.length * TUFT);
  list.forEach((t, i) => {
    const o = i * TUFT;
    a.set(t.p, o);
    a[o + 3] = t.r;
    a.set(t.n, o + 4);
    a.set(t.col, o + 7);
    a[o + 10] = t.form;
    a[o + 11] = t.seed;
    a[o + 12] = t.sway;
    if (t.up) (a.set(t.up, o + 13), (a[o + 16] = t.near ? 3 : 1));
    else a[o + 16] = t.near ? 2 : 0;
  });
  return a;
};
const unpackTufts = (a: Float64Array): Tuft[] => {
  const out: Tuft[] = [];
  for (let o = 0; o < a.length; o += TUFT) {
    const t: Tuft = {
      p: [a[o], a[o + 1], a[o + 2]],
      r: a[o + 3],
      n: [a[o + 4], a[o + 5], a[o + 6]],
      col: [a[o + 7], a[o + 8], a[o + 9]],
      form: a[o + 10],
      seed: a[o + 11],
      sway: a[o + 12],
    };
    const f = a[o + 16];
    if (f & 1) t.up = [a[o + 13], a[o + 14], a[o + 15]];
    if (f & 2) t.near = true;
    out.push(t);
  }
  return out;
};

export type FineData = ReturnType<Grow["data"]>;
/** What a part's builders get: its own Grows, leaves and lamps, and `step` to note each builder's time. */
export interface PartKit {
  g: Grow;
  fine: Grow;
  hours: Grow;
  leaves: Leaves;
  lamps: Lamps;
  step: (name: string) => void;
}
/** grows a part into its kit; may give the skin's detail texture, or an object for the scene (only where it is taken) */
export type Build = (part: Part, k: PartKit) => { detail?: Uint8Array; object?: unknown } | undefined;
/**
 * Grows one part by itself with `build`, as world.ts would in its turn. `later`: its fine parts (too small to be seen
 * from afar) are kept in their Grow's queue and not sent; `rest()` grows them, in the order they were asked for, and gives
 * them. `here`: taken where it is grown (views and the tufts themselves, nothing copied or packed).
 */
export const growWith =
  (build: Build) =>
  (part: Part, o: { later?: boolean; here?: boolean; rest?: (fine: (ms?: number) => FineData | null) => void } = {}): Grown => {
    const t0 = performance.now();
    const [g, fine, hours, leaves, lamps] = [new Grow(), new Grow(62), new Grow(125), new Leaves(), new Lamps()];
    if (o.later) fine.later = [];
    const steps: Record<string, number> = {};
    let ts = performance.now();
    const step = (k: string) => {
      const n = performance.now();
      steps[k] = Math.round(n - ts);
      ts = n;
    };
    const made = build(part, { g, fine, hours, leaves, lamps, step });
    // `ms`: grows at most that long and gives null while some are left (the page grows them in slices)
    o.rest?.((ms = Infinity) => {
      if (!fine.grow(ms)) return null;
      fine.later = null;
      return fine.data(!o.here);
    });
    return {
      part,
      g: g.data(!o.here),
      fine: o.later ? null : fine.data(!o.here),
      hours: hours.data(!o.here),
      tufts: o.here ? new Float64Array(0) : packTufts(leaves.tufts),
      tuftList: o.here ? leaves.tufts : undefined,
      lamps: lamps.all,
      detail: made?.detail,
      object: made?.object,
      ms: performance.now() - t0,
      steps,
      began: t0,
    };
  };
/** The buffers a part sends without copying. */
export const transfers = (p: Grown) => {
  const out: ArrayBuffer[] = [p.tufts.buffer as ArrayBuffer];
  for (const d of [p.g, p.fine, p.hours]) if (d)
    for (const [, c] of d.chunks)
      for (const a of Object.values(c))
        out.push((a as ArrayBufferView).buffer as ArrayBuffer);
  if (p.detail) out.push(p.detail.buffer as ArrayBuffer);
  return out;
};
/** Adds the parts, in PARTS order, to world.ts's own Grows, leaves and lamps. */
export const takeParts = (
  parts: readonly Grown[],
  g: Grow,
  fine: Grow,
  hours: Grow,
  leaves: Leaves,
  lamps: Lamps,
) => {
  const by = new Map(parts.map((p) => [p.part, p]));
  for (const name of PARTS) {
    const p = by.get(name);
    if (!p) throw new Error(`the city's part ${name} was not grown`);
    g.take(p.g);
    if (p.fine) fine.take(p.fine);
    hours.take(p.hours);
    for (const t of p.tuftList ?? unpackTufts(p.tufts)) leaves.put(t);
    for (const l of p.lamps) lamps.put(l);
  }
  return { detail: by.get("homes")!.detail };
};
/** The bytes of fine parts sent without copying. */
export const fineTransfers = (d: FineData) => {
  const out: ArrayBuffer[] = [];
  for (const [, c] of d.chunks) for (const a of Object.values(c)) out.push((a as ArrayBufferView).buffer as ArrayBuffer);
  return out;
};
