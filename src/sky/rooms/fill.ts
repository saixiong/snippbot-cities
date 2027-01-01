/**
 * No bare middle of a floor: where a round spot wider than six metres is empty (the great hall of a noble house for
 * fifty, a platform hall, a big bedroom), a group of what that floor is for goes into its middle, one after the
 * other, until none is left. Each group leaves a metre free all round, so every way across the floor stays open.
 * Every thing in a group has its use (`uses.ts`), so people sit at it, read at it, pack at it.
 */
import * as f from "../furniture";
import { some } from "../furniture";
import type { FloorKind } from "../floors";
import type { Kit } from "../kit";

export interface Group {
  name: string;
  /** how far it reaches from its middle */
  r: number;
  draw: (k: Kit, seed: number) => void;
}
const CLOTH = ["#7a3f52", "#2f5d73", "#3f6b4a", "#5b4585", "#8a5a3a"];
const RUGS = ["#7b2f3f", "#2c4a6b", "#4a3f6b", "#5d4a2a", "#2f5a4f"];
/** A round table with chairs round it, on a round rug. */
const SIT: Group = {
  name: "sitting",
  r: 1.55,
  draw: (k, n) => {
    f.mat(k, 1.45, some(RUGS, n));
    f.round(k, 0.42, 0.72);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      k.at(Math.sin(a) * 0.95, 0, Math.cos(a) * 0.95, a + Math.PI, () =>
        i % 2 ? f.armchair(k, some(CLOTH, n + i)) : f.chair(k, f.WOOD, some(CLOTH, n + i)),
      );
    }
  },
};
/** Two armchairs face each other over a small table, with a lamp. */
const TALK: Group = {
  name: "talk",
  r: 1.2,
  draw: (k, n) => {
    f.rug(k, 2.2, 1.5, some(RUGS, n));
    f.round(k, 0.3, 0.6);
    for (const s of [-1, 1]) k.at(s * 0.8, 0, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2, () => f.armchair(k, some(CLOTH, n + s)));
    k.at(0, 0, -0.75, 0, () => f.standing(k));
  },
};
/** A long table with chairs down both sides. */
const DINE: Group = {
  name: "table",
  r: 1.75,
  draw: (k, n) => {
    f.table(k, 2.3, 0.95, 0.8);
    for (const s of [-1, 1])
      for (const x of [-0.75, 0, 0.75]) k.at(x, 0, s * 0.82, s > 0 ? Math.PI : 0, () => f.chair(k, f.WOOD, some(CLOTH, n)));
  },
};
/** A bench between two tall plants. */
const BENCH: Group = {
  name: "bench",
  r: 1.35,
  draw: (k, n) => {
    f.bench(k, 1.8);
    for (const s of [-1, 1]) k.at(s * 1.2, 0, 0, 0, () => f.plant(k, 1.15, some(["#4f9160", "#3f7f58", "#5fa36a"], n + s)));
  },
};
/** A globe and a cabinet of curiosities, a chair to look from. */
const SHOW: Group = {
  name: "show",
  r: 1.2,
  draw: (k, n) => {
    k.at(-0.55, 0, 0, 0, () => f.globe(k, 0.42));
    k.at(0.6, 0, 0, 0, () => f.curio(k, n));
    k.at(0, 0, 0.85, Math.PI, () => f.chair(k, f.WOOD, some(CLOTH, n)));
  },
};
/** A desk with its chair and a lamp. */
const WRITE: Group = {
  name: "desk",
  r: 1.0,
  draw: (k, n) => {
    f.desk(k, n);
    k.at(0, 0, 0.62, Math.PI, () => f.chair(k, f.WOOD, some(CLOTH, n)));
    k.at(0.7, 0, -0.1, 0, () => f.standing(k));
  },
};
/** Two bookcases back to back, with a reading chair. */
const BOOKS: Group = {
  name: "books",
  r: 1.25,
  draw: (k, n) => {
    for (const s of [-1, 1]) k.at(0, 0, s * 0.22, s > 0 ? 0 : Math.PI, () => f.bookcase(k, 1.6, n + s));
    k.at(1.15, 0, 0.6, -Math.PI / 2, () => f.armchair(k, some(CLOTH, n)));
  },
};
/** Crates, sacks and a barrel, stacked to be sorted. */
const STORE: Group = {
  name: "store",
  r: 1.2,
  draw: (k, n) => {
    k.at(-0.45, 0, 0, 0, () => f.crates(k, n, 2));
    k.at(0.55, 0, 0.35, 0, () => f.sack(k));
    k.at(0.6, 0, -0.4, 0, () => f.barrel(k, "#8d6238"));
  },
};
/** A workbench and its stool. */
const WORK: Group = {
  name: "bench of work",
  r: 1.15,
  draw: (k, n) => {
    f.workbench(k, 1.7, () => {}, n);
    k.at(0, 0, 0.6, Math.PI, () => f.stool(k));
  },
};
/** A wardrobe and a chest, a chair beside. */
const DRESS: Group = {
  name: "wardrobe",
  r: 1.1,
  draw: (k, n) => {
    k.at(-0.4, 0, 0, 0, () => f.wardrobe(k));
    k.at(0.65, 0, 0.1, 0, () => f.crate(k, 0.6));
    k.at(0.3, 0, 0.8, Math.PI, () => f.chair(k, f.WOOD, some(CLOTH, n)));
  },
};
/** A wash tub behind a screen. */
const WASH: Group = {
  name: "wash",
  r: 1.2,
  draw: (k, n) => {
    f.washtub(k);
    k.at(0, 0, -0.75, 0, () => f.screen(k, 2.0, some(["#c9b79a", "#9fb1c4", "#b9a9c4"], n)));
  },
};
/** A bed for the sick with a screen at its side and a chair for who watches. */
const CARE: Group = {
  name: "care",
  r: 1.6,
  draw: (k, n) => {
    f.bed(k, some(["#e8e2d2", "#9fb1c4"], n));
    k.at(0.95, 0, 0, Math.PI / 2, () => f.screen(k, 2.0, "#e6e0d4"));
    k.at(-0.85, 0, 0.3, Math.PI / 2, () => f.chair(k));
  },
};
/** Long planters with something growing in them. */
const GROW: Group = {
  name: "planters",
  r: 1.3,
  draw: (k, n) => {
    for (const s of [-1, 1]) k.at(0, 0, s * 0.5, 0, () => f.planter(k, 2.0, 0.6, n + s));
  },
};
/** A telescope at the window and a bench to wait on. */
const LOOK: Group = {
  name: "look",
  r: 1.15,
  draw: (k) => {
    f.telescope(k, 0.9);
    k.at(0, 0, 0.9, Math.PI, () => f.bench(k, 1.3));
  },
};
/** A rack of what is kept there, and a bench. */
const RACK: Group = {
  name: "rack",
  r: 1.1,
  draw: (k) => {
    f.rack(k);
    k.at(0, 0, 0.7, Math.PI, () => f.bench(k, 1.4));
  },
};
/** A harp and chairs before it. */
const PLAY: Group = {
  name: "harp",
  r: 1.3,
  draw: (k, n) => {
    f.harp(k);
    for (const x of [-0.6, 0.6]) k.at(x, 0, 1.0, Math.PI, () => f.chair(k, f.WOOD, some(CLOTH, n)));
  },
};
/** A kneading table with a sack of flour. */
const KNEAD: Group = {
  name: "kneading",
  r: 1.1,
  draw: (k, n) => {
    f.kneading(k, n);
    k.at(0.85, 0, 0.3, 0, () => f.sack(k));
  },
};
/** Chairs in a row before a lectern. */
const LESSON: Group = {
  name: "lesson",
  r: 1.5,
  draw: (k, n) => {
    f.lectern(k);
    for (const x of [-0.9, 0, 0.9]) k.at(x, 0, 1.1, Math.PI, () => f.chair(k, f.WOOD, some(CLOTH, n)));
  },
};

/** What fills the middle of each kind of floor, in turn. */
const BY_KIND: Partial<Record<FloorKind, Group[]>> = {
  entry: [BENCH, SIT, SHOW],
  kitchen: [KNEAD, DINE, STORE],
  sitting: [SIT, TALK, BOOKS],
  rooms: [TALK, DRESS, WRITE],
  bedrooms: [TALK, DRESS, WASH],
  nursery: [SIT, TALK],
  study: [WRITE, BOOKS, TALK],
  washroom: [WASH, BENCH],
  hobby: [WORK, SIT],
  attic: [STORE, DRESS],
  dining: [DINE, SIT],
  pantry: [STORE, KNEAD],
  casks: [STORE],
  stock: [STORE, STORE, WORK],
  workroom: [WORK, STORE],
  ward: [CARE, WASH],
  linen: [WASH, STORE],
  drying: [WASH, STORE],
  gallery: [SHOW, BENCH, SIT],
  dressing: [DRESS, TALK],
  green: [GROW, BENCH],
  dorm: [TALK, DRESS],
  bunks: [DRESS, TALK],
  armoury: [RACK, STORE],
  map: [WRITE, SHOW],
  landing: [TALK, BENCH],
  class: [LESSON, WRITE],
  library: [BOOKS, WRITE],
  office: [WRITE, BOOKS],
  tanks: [STORE, WORK],
  music: [PLAY, SIT],
  lookout: [LOOK, BENCH],
};
/** The floor a trade is known for, by its role. */
const BY_ROLE: [RegExp, Group[]][] = [
  [/noble|castle|court/, [SIT, DINE, SHOW, TALK, BENCH, PLAY]],
  [/meal|teapot|kitchen/, [SIT, DINE, STORE]],
  [/ware|oddments/, [SHOW, STORE, BENCH]],
  [/learn/, [LESSON, BOOKS, WRITE]],
  [/fun/, [SIT, PLAY, TALK]],
  [/office|call/, [WRITE, BENCH, STORE]],
  [/store|catch|mill|make|fix|engine|cogworks/, [STORE, WORK]],
  [/care|baths|steamhouse/, [WASH, BENCH]],
  [/aid/, [CARE, BENCH]],
  [/station|landing/, [BENCH, STORE, BENCH]],
  [/green|seedhouse|garden/, [GROW, BENCH]],
  [/./, [SIT, BENCH, TALK]],
];
export function groupsFor(kind: FloorKind, role: string): Group[] {
  if (kind !== "main") return BY_KIND[kind] ?? [SIT, BENCH];
  return BY_ROLE.find(([r]) => r.test(role))![1];
}
/** Wider than this round a spot is left empty no more: six metres across. */
export const MOST_EMPTY = 3;
/** The biggest of these that fits into an empty round spot of so wide, leaving a metre all round. */
export function groupFor(list: readonly Group[], r: number, nth: number): Group | null {
  for (let i = 0; i < list.length; i++) {
    const g = list[(nth + i) % list.length];
    if (g.r <= r - 1) return g;
  }
  return null;
}
