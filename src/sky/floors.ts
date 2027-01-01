/**
 * What is on each floor of a building, from the lowest up. How many there are comes from its
 * drawing (`Building.floors`); what they are for comes from its trade. Nothing here draws.
 */
export type FloorKind =
  /** the room its trade or its place is known for, from `inside.ts` */
  | "main"
  | "entry"
  | "kitchen"
  | "sitting"
  | "rooms"
  | "bedrooms"
  | "nursery"
  | "study"
  | "washroom"
  | "hobby"
  | "attic"
  | "dining"
  | "pantry"
  | "casks"
  | "stock"
  | "workroom"
  | "ward"
  | "linen"
  | "drying"
  | "gallery"
  | "dressing"
  | "green"
  | "dorm"
  | "bunks"
  | "armoury"
  | "map"
  | "landing"
  | "class"
  | "library"
  | "office"
  | "tanks"
  | "music"
  | "lookout";

export const FLOOR_NAMES: Record<FloorKind, string> = {
  main: "",
  entry: "Entrance hall",
  kitchen: "Kitchen",
  sitting: "Sitting room",
  rooms: "Private rooms",
  bedrooms: "Bedrooms",
  nursery: "Playroom",
  study: "Study",
  washroom: "Washroom",
  hobby: "Hobby room",
  attic: "Attic",
  dining: "Dining room",
  pantry: "Pantry",
  casks: "Cask store",
  stock: "Stockroom",
  workroom: "Workroom",
  ward: "Ward",
  linen: "Linen room",
  drying: "Drying room",
  gallery: "Gallery",
  dressing: "Dressing room",
  green: "Growing room",
  dorm: "Lodgers' rooms",
  bunks: "Bunk room",
  armoury: "Armoury",
  map: "Map room",
  landing: "Window seat",
  class: "Classroom",
  library: "Library",
  office: "Office",
  tanks: "Tank room",
  music: "Music room",
  lookout: "Lookout",
};
/** Where somebody who lives in the house is. */
export const LIVED: ReadonlySet<FloorKind> = new Set<FloorKind>([
  ...(["kitchen", "sitting", "rooms", "bedrooms", "nursery"] as const),
  ...(["study", "washroom", "hobby", "dorm", "bunks"] as const),
]);
/** Where somebody who runs it or works in it may be, when its main room is full. */
export const WORKED: ReadonlySet<FloorKind> = new Set<FloorKind>([
  ...(["main", "dining", "pantry", "casks", "stock", "workroom"] as const),
  ...(["ward", "linen", "drying", "gallery", "dressing", "green"] as const),
  ...(["armoury", "map", "class", "library", "office", "tanks"] as const),
  ...(["music", "lookout"] as const),
]);

/** The twenty places, each by hand after how it is built. The castle's are the stages of its keep. */
export const PLACE_FLOORS: Readonly<Record<string, readonly FloorKind[]>> = {
  // The hall and its loft, the keep, the ring of the first gallery, the shaft, the second gallery, the top.
  castle: [
    ...(["main", "dining", "gallery", "library", "music", "bedrooms"] as const),
    ...(["armoury", "dressing", "study", "map", "sitting", "office"] as const),
    ...(["landing", "hobby", "lookout"] as const),
  ],
  court: ["main", "library", "office"],
  orrery: ["main"],
  // Four floors of its tower, the hall on the rails, and the room of the clock.
  station: ["entry", "stock", "bunks", "office", "main", "lookout"],
  teapot: ["pantry", "main", "sitting"],
  oddments: ["main", "stock", "attic"],
  ninefold: [
    ...(["main", "dining", "dining", "dining", "music"] as const),
    ...(["dining", "dining", "dining", "dining"] as const),
  ],
  // It hangs from the edge, and one comes in at the top.
  chandelier: [
    ...(["dining", "dining", "dining", "dining", "dining"] as const),
    ...(["main", "entry"] as const),
  ],
  baths: ["main", "linen"],
  steamhouse: ["main", "washroom", "linen"],
  landing: ["main", "office"],
  kitchen: ["main", "pantry"],
  cogworks: ["main", "workroom", "stock"],
  engine: ["main", "tanks", "workroom", "lookout"],
  steps: [
    ...(["kitchen", "main", "bedrooms"] as const),
    ...(["bedrooms", "bedrooms", "lookout"] as const),
  ],
  seedhouse: ["main", "green"],
  gardens: ["stock", "tanks", "main"],
  tree: ["entry", "main", "library", "lookout"],
  cistern: ["main"],
  windhouse: [
    ...(["entry", "stock", "landing", "workroom", "bunks", "landing"] as const),
    ...(["study", "map", "landing", "library", "main", "lookout"] as const),
  ],
};

/** For whoever works there, by what the city's rules take the building for. */
const WORK: Record<string, readonly FloorKind[]> = {
  meal: ["dining", "pantry", "stock"],
  ware: ["workroom", "stock", "office"],
  care: ["ward", "linen", "stock"],
  fun: ["gallery", "dressing", "music"],
  grow: ["green", "green", "stock"],
  make: ["workroom", "stock", "study"],
  mill: ["stock", "workroom", "stock"],
  fix: ["workroom", "stock", "study"],
  store: ["stock", "casks", "stock"],
  catch: ["stock", "map", "workroom"],
  pump: ["tanks", "workroom", "tanks"],
  guard: ["armoury", "map", "stock"],
  call: ["workroom", "stock", "office"],
  learn: ["class", "library", "gallery"],
  office: ["office", "library", "map"],
  aid: ["ward", "dining", "linen"],
  noble: ["dining", "library", "gallery", "music", "dressing"],
};
/** Some trades need another room than the rest of their kind. */
const OWN: [RegExp, readonly FloorKind[]][] = [
  [/laundry/i, ["drying", "linen", "drying"]],
  [/wine|cider|tavern/i, ["casks", "dining", "casks"]],
  // Not who only sells bath toys or bath salts.
  [
    /^barber|^hairdresser|^massage|bath$|bath house|^diving/i,
    ["washroom", "linen", "washroom"],
  ],
  [/steam/i, ["washroom", "tanks", "linen"]],
  [/library|reading|archive/i, ["library", "study", "library"]],
  [/^singing|^band |^music house|^rehearsal/i, ["music", "dressing", "music"]],
  [/armoury/i, ["armoury", "stock", "armoury"]],
  [/garden|greenhouse|conservatory|topiary/i, ["green", "green", "green"]],
  [/baker|bun|biscuit|pastry/i, ["pantry", "stock", "pantry"]],
];
const HOME: FloorKind[] = [
  ...(["bedrooms", "sitting", "study", "attic"] as const),
  ...(["washroom", "nursery", "hobby"] as const),
];
/** From the street up, in a home. */
const ORDER: FloorKind[] = [
  ...(["kitchen", "sitting", "study", "washroom"] as const),
  ...(["nursery", "bedrooms", "hobby", "attic"] as const),
];
/** What a tower is known for is right under its roof. */
const HIGH_UP =
  /bell tower|beacon|lighthouse|whistle|clock tower|bird tower|viewing|observatory/i;

/** From the lowest floor up. The same building always has the same. */
export function floorsOf(
  many: number,
  role: string,
  kind: string,
): FloorKind[] {
  const n = Math.max(1, many);
  const work = OWN.find(([re]) => re.test(kind))?.[1] ?? WORK[role];
  if (n === 1) return ["main"];
  if (HIGH_UP.test(kind)) {
    const between = n - 2;
    return [
      "entry",
      ...tall(between, work ?? WORK.call, between > 0 ? 1 : 0),
      "main",
    ];
  }
  if (!work && role !== "bed") {
    // A home: a kitchen, and what is over it by how many floors are left.
    const up = Array.from(
      { length: n - 1 },
      (_, i): FloorKind =>
        i < HOME.length ? HOME[i] : i % 2 ? "bedrooms" : "study",
    );
    return [
      "kitchen",
      ...up.sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)),
    ];
  }
  if (role === "bed")
    return [
      "main",
      ...Array.from(
        { length: n - 1 },
        (_, i): FloorKind => (i === n - 2 && n > 4 ? "attic" : "dorm"),
      ),
    ];
  if (role === "noble" && n < 6)
    return [
      "main",
      ...(["dining", "library", "sitting"] as const).slice(0, n - 2),
      "bedrooms",
    ];
  if (n > 8) return ["main", ...tall(n - 2, work!, 2), "lookout"];
  // A trade: its work under the rooms of whoever keeps it, and an attic when there is room.
  const top = n > 4 ? 1 : 0;
  const m = n - 1 - top;
  const live = Math.ceil(m / 2);
  const rooms: FloorKind[] =
    live === 1
      ? ["rooms"]
      : [
          "sitting",
          ...(["study", "washroom"] as const).slice(0, live - 2),
          "bedrooms",
        ];
  return [
    "main",
    ...Array.from({ length: m - live }, (_, i) => work![i % work!.length]),
    ...rooms,
    ...(top ? (["attic"] as const) : []),
  ];
}
/** The many floors of a tower: work and rooms in turn, with a place to rest on the stairs between. */
function tall(n: number, work: readonly FloorKind[], beds: number) {
  const live: FloorKind[] = ["sitting", "bedrooms", "study", "washroom"];
  const out: FloorKind[] = [];
  let [w, l] = [0, 0];
  for (let i = 0; i < n; i++)
    out.push(
      i % 3 === 2
        ? "landing"
        : i % 3 === 0 || l >= beds * 4
          ? work[w++ % work.length]
          : live[l++ % live.length],
    );
  // Whoever lives there has a bed, however low the tower.
  if (n && !out.some((x) => x === "bedrooms")) out[out.length - 1] = "bedrooms";
  return out;
}
/** What the known room of a place or of a home is called; a shop's is called what the shop is. */
const MAIN: Record<string, string> = {
  ...{ castle: "Great hall", court: "Salon", orrery: "Orrery" },
  ...{ station: "Platform hall", teapot: "Tea room", oddments: "Shop" },
  ...{ ninefold: "First table", chandelier: "Supper room", baths: "Moon pool" },
  ...{ steamhouse: "Organ room", landing: "Balloon deck", kitchen: "Hearth" },
  ...{ cogworks: "Gear floor", engine: "Engine room", steps: "Shared rooms" },
  ...{
    seedhouse: "Seed counter",
    gardens: "Top terrace",
    tree: "Reading tree",
  },
  ...{ cistern: "Rain basin", windhouse: "Weather room" },
  ...{ home: "Living room", noble: "Great hall", guard: "Guardroom" },
};
export const mainName = (role: string, kind: string) =>
  role === "guard" && !/tower|gate|watch/i.test(kind)
    ? kind === "Lighthouse"
      ? "Lamp room"
      : kind
    : (MAIN[role] ?? kind);
/** "Ground floor", and over it the "2nd floor". What hangs from the edge is counted down from its door. */
export const floorName = (nth: number, many: number, id = "") => {
  if (id === "chandelier")
    return nth === many - 1 ? "Way in" : `${count(many - 1 - nth)} below`;
  return nth ? `${count(nth + 1)} floor` : "Ground floor";
};
const count = (n: number) =>
  `${n}${n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
