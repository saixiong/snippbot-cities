/**
 * Who the panel lists for an open home, and what the pointer calls them: exactly those the drawing shows, each on the floor where
 * one sees them and with what they do there, then those of the house who are out. The city's books say who is in, where and at
 * what, and the drawing puts them there (rooms/people.ts); neighbors who come by for the evening are the drawing's own, and
 * are listed after the people of the house. Plain data: tested alone.
 */
import type { Booked, Placed } from "../rooms/people";
import type { LabyInside } from "./types";

export type Living = Booked & {
  /** who they are, in a line */
  line?: string;
  /** one of the known citizens: they have a page */
  citizen?: boolean;
};
export interface Listed extends Living {
  /** what they are there: "lives here", "a guest" */
  is: string;
}

const DOES: Partial<Record<Placed["act"], string>> = {
  ...{ stand: "standing about", sit: "sitting", lie: "lying down", stir: "at a pot", chop: "chopping", eat: "eating", talk: "talking" },
  ...{ read: "reading", teach: "teaching", weave: "weaving", carve: "carving", mend: "mending", tend: "looking after things" },
  ...{ sort: "sorting", reach: "reaching for something", bathe: "in the bath", play: "playing", rock: "rocking a child", dance: "dancing" },
  ...{ look: "looking out", sing: "singing", fish: "fishing", pour: "pouring", walk: "on the way" },
};
/** What the city says of somebody is said when it is what one sees them do. */
const FITS: Partial<Record<Placed["act"], RegExp>> = {
  ...{ stir: /^cooking/, chop: /^cooking/, pour: /^cooking/, eat: /^eating/, talk: /^talking/, read: /^reading/, mend: /^mending/ },
  ...{ tend: /^(minding|counting|sunning|keeping)/, sort: /^(counting|sunning|keeping)/, rock: /^minding/, bathe: /^in the bath/, play: /^playing/ },
  ...{ look: /^watching/, stand: /^keeping/ },
};
const WORRY = /, and worrying about the Hush$/;
/** What somebody does as one sees it, in the city's words where those say the same. */
export function doing(p: Placed, by = ""): string {
  if (p.asleep) return /^asleep/.test(by) ? by : "asleep";
  // (one hums at whatever one does)
  if (/^humming/.test(by) || FITS[p.act]?.test(by)) return by;
  return (DOES[p.act] ?? "busy") + (WORRY.exec(by)?.[0] ?? "");
}
export const roleOf = (p: Placed) => (p.folk.shift === "kin" ? "kin of the house" : `${/^[aeiou]/.test(p.folk.craft) ? "an" : "a"} ${p.folk.craft}`);
const isOf = (x: Living) => (x.age === "kin" ? "kin of the house" : x.age === "grown" ? "lives here" : `${x.age} of the house`);
const AGE = { child: "child", adult: "grown", old: "elder" } as const;

/** The people of a home as the city tells them, each with an id that is theirs at every hour. Of a place: none. */
export const livingIn = (x: LabyInside): Living[] | null => x.people?.map((p, i) => ({ ...p, id: p.id ?? `${x.id}/b${i}` })) ?? null;

/** `drawn`: everybody on every floor of the open home, null while it isn't open; `living`: its people by the books. */
export function listed(drawn: readonly Placed[] | null, living: readonly Living[]): Listed[] {
  if (!drawn) return living.map((x) => ({ ...x, is: isOf(x) }));
  const body = new Map(drawn.map((p) => [p.folk.id, p]));
  const known = new Set(living.map((x) => x.id));
  const here = living.flatMap((x): Listed[] => {
    const p = body.get(x.id);
    return p ? [{ ...x, does: doing(p, x.does), floor: p.room, out: false, is: isOf(x) }] : [];
  });
  const others = drawn
    .filter((p) => !known.has(p.folk.id))
    .map((p): Listed => ({ id: p.folk.id, name: p.folk.name, age: p.folk.shift === "kin" ? "kin" : AGE[p.folk.age], does: doing(p), floor: p.room, out: false, is: roleOf(p) }));
  return [...here, ...others, ...living.filter((x) => !body.has(x.id)).map((x) => ({ ...x, is: isOf(x) }))];
}
