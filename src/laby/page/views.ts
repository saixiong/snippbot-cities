/**
 * Where the eye goes for a picked home or place. Today's rule (todayView): straight out from the Tree, r 2.6 + 22
 * away and r 0.9 + 9 up, looking at the middle of the building. Where that view isn't clear (bark, a bough, a cap, a
 * leaf or another home before it; dev/laby-views.ts asks in Node), the nearest clear one is baked in views.json and used
 * instead: nothing is worked out on the page.
 */
import BAKED from "./views.json";

type V3 = [number, number, number];
export interface View {
  e: V3;
  a: V3;
}
const VIEWS = BAKED as Record<string, number[]>;

/** what a view needs of a building's shape (shape.ts) */
export interface Seen {
  p: readonly number[];
  r: number;
  h: number;
  form?: string;
  who?: number;
}
/**
 * What is looked at: the middle of the building. A mushroom one lives in is looked at in its hat: its point `p` is up there,
 * while its height is counted from the foot of its stalk (at the middle of that height from there the eye looked into the
 * air above it). The Still Heart's point is the middle of the Tree, its round hall is in the front of her trunk.
 */
const middle = (c: readonly number[], h: number, form?: string): V3 =>
  form === "parasol" ? [c[0], c[1], c[2]] : form === "heart" ? [c[0], c[1] + 3.5, c[2] + 22] : [c[0], c[1] + h * 0.45, c[2]];
/** today's rule, from the building's named point `p` (its door, or a place's middle) and its shape */
export const todayView = (p: readonly number[], s: Seen | null): View => {
  const r = s?.r ?? 6;
  const h = s?.h ?? 6;
  const c = s?.p ?? p;
  const a = middle(c, h, s?.form);
  const l = Math.hypot(p[0], p[2]);
  const [ox, oz] = l > 1 ? [p[0] / l, p[2] / l] : [0, 1];
  const far = r * 2.6 + 22;
  return { e: [a[0] + ox * far, a[1] + r * 0.9 + 9, a[2] + oz * far], a };
};
export interface Part {
  /** as wide as what is looked at: the forest's opening is about that wide there, and about half at the eye */
  wide: number;
  /** what never parts: the number its triangles carry, -1 for none */
  who: number;
  /** how far before the middle of it the opening begins */
  from: number;
  /** its walls carry no number: nothing within `from` of its upright axis parts either (the trunk above and below a home) */
  bare: boolean;
}
/** whose walls are the city's own bark or cap (rooms/index.ts CITY_DRAWN): nothing tells the skin that they are the building's */
const BARE = new Set(["hollow", "parasol", "greatcap", "stair"]);
/**
 * How the forest parts while a building is looked at (skin.ts parted): as wide as the building, from right before it to the
 * eye, and never the building itself (`who`). It was a tube one unit wide for every building, from 3.6 before its middle:
 * the leaves and boughs before the rest of it stayed, and in a wide trunk it cut a hole through the very home one had
 * gone to. For a building whose walls are the city's own bark or cap it begins outside them; the Still Heart's hall lies behind
 * the Tree's bark, which opens before it.
 */
export const partFor = (s: Seen | null): Part => {
  const r = Math.max(1, s?.r ?? 1);
  const bare = BARE.has(s?.form ?? "");
  return { wide: r, who: s?.who || -1, from: bare ? r + 0.5 : r * 0.7, bare };
};
/** ... while the view is moved off it by so much: narrower, and gone once its own width away (null: as before anything else) */
export const partOff = (p: Part, off: number): Part | null =>
  off < p.wide && p.who > 0 ? { wide: Math.max(1, p.wide - off), who: p.who, from: p.from + off, bare: p.bare } : null;
/** the view of a building: the baked clear one where today's isn't clear, else today's */
export const viewFor = (id: string, p: readonly number[], s: Seen | null): View => {
  const b = VIEWS[id];
  return b ? { e: [b[0], b[1], b[2]], a: [b[3], b[4], b[5]] } : todayView(p, s);
};
/** the ids that have a baked view */
export const bakedViews = () => Object.keys(VIEWS);
