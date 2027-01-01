/** The towers round the castle: where, how high, and how thick; two of them flank the way in. Numbers only, so the register can read them without drawing. */
export interface Keep {
  id: string;
  turn: number;
  from: number;
  r: number;
  high: number;
}
export const KEEPS: readonly Keep[] = [
  { id: "herald", turn: -26, from: 14.4, r: 2.1, high: 30 },
  { id: "queen", turn: -88, from: 13.4, r: 2.3, high: 47 },
  { id: "raven", turn: -152, from: 14.6, r: 2.2, high: 38 },
  { id: "star", turn: 152, from: 14.6, r: 2.2, high: 52 },
  { id: "king", turn: 92, from: 13.4, r: 2.4, high: 41 },
  { id: "warden", turn: 26, from: 14.4, r: 2.1, high: 35 },
];

