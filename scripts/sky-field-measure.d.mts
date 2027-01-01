export interface Measured {
  size: number;
  moved: number;
  share: number;
  left: number;
  sum: number;
  rows: boolean[];
  side: number;
  city: number;
  detail: number;
  line: number;
  hair: number;
  step: number;
  edge: number;
  asked: number;
  askedLit: number;
  at: Partial<Record<"line" | "hair" | "step" | "edge", [number, number]>>;
  stripes: number;
  bands: number;
}
export type Seen = Measured & { turn: number; down: number; far: number };
export interface Verdict {
  name: string;
  ok: boolean;
  more: string;
}
type Pixels = Uint8ClampedArray;
export const lightOf: number[];
export const measure: (up: Pixels, down: Pixels, again: Pixels, w: number, h: number, thin?: number, twice?: Pixels) => Measured;
export const tall: (x: Measured) => number;
export const gap: (x: Measured) => number;
export const oneSide: (x: Measured) => number;
export const sides: (up: Pixels, down: Pixels, w: number, h: number) => { sum: number; left: number };
export const judge: (when: string, seen: Seen[], o?: { phone?: boolean; night?: boolean; brighter?: number }) => Verdict[];
export const judgeRound: (when: string, all: { at: number; left: number; sum: number }[]) => Verdict[];
export const changes: (all: { at: number; left: number }[]) => number[];
export const judgeChange: (when: string, all: { t: number; left: number; sum: number }[]) => Verdict[];
