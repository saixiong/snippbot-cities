/**
 * What is on each floor of a building, from the lowest up. How many there are comes from its
 * drawing (`Building.floors`); what they are for comes from its trade. Nothing here draws.
 */

/** What the city's rules take a building for. The Python side has the same list. */
export const ROLES = [
  "home",
  // what comes out of the mountain, and what is made of it
  ...(["mine", "mill", "smelt", "forge", "arms", "gizmo", "glass"] as const),
  ...(["gem", "kiln", "craft", "cloth"] as const),
  // what one lives on
  ...(["farm", "cook", "brew", "store", "bed", "heal", "bath"] as const),
  // what keeps the machine going, and what one does after work
  ...(["pump", "port", "watch", "guild", "school", "show"] as const),
] as const;
export type Role = (typeof ROLES)[number];

export type FloorKind =
  /** the room its trade or its place is known for, from `rooms.ts` and `dens.ts` */
  | "main"
  | "hall"
  | "cookpit"
  | "den"
  | "bunks"
  | "nest"
  | "tinker"
  | "scrub"
  | "loft"
  | "mess"
  | "larder"
  | "casks"
  | "stock"
  | "bench"
  | "boiler"
  | "gears"
  | "plans"
  | "ledger"
  | "sick"
  | "drying"
  | "trophy"
  | "armoury"
  | "fungus"
  | "lodge"
  | "landing"
  | "lesson"
  | "scrolls"
  | "vault"
  | "drums"
  | "lookout";
export const FLOOR_NAMES: Record<FloorKind, string> = {
  main: "",
  hall: "Way in",
  cookpit: "Cook pit",
  den: "Den",
  bunks: "Sleeping room",
  nest: "Little ones' nest",
  tinker: "Tinkering corner",
  scrub: "Scrub room",
  loft: "Loft",
  mess: "Mess table",
  larder: "Larder",
  casks: "Cask cellar",
  stock: "Stockroom",
  bench: "Workbench room",
  boiler: "Boiler room",
  gears: "Gear room",
  plans: "Plan room",
  ledger: "Counting room",
  sick: "Sick room",
  drying: "Drying room",
  trophy: "Trophy room",
  armoury: "Armoury",
  fungus: "Mushroom beds",
  lodge: "Lodgers' hammocks",
  landing: "Window seat",
  lesson: "Lesson room",
  scrolls: "Scroll room",
  vault: "Vault",
  drums: "Drum room",
  lookout: "Lookout",
};
/** Where somebody who lives in the house is. */
export const LIVED: ReadonlySet<FloorKind> = new Set<FloorKind>([
  ...(["cookpit", "den", "bunks", "nest", "tinker", "scrub", "lodge"] as const),
]);
/** Where somebody who runs it or works in it may be, when its main room is full. */
export const WORKED: ReadonlySet<FloorKind> = new Set<FloorKind>([
  ...(["main", "mess", "larder", "casks", "stock", "bench", "boiler"] as const),
  ...(["gears", "plans", "ledger", "sick", "drying", "trophy"] as const),
  ...(["armoury", "fungus", "lesson", "scrolls", "vault", "drums"] as const),
  ...(["lookout"] as const),
]);

/** The twenty-five places, from the lowest floor up. What each floor is, by hand after how it is built. */
export const PLACE_FLOORS: Readonly<Record<string, readonly FloorKind[]>> = {
  // The room with the levers is the highest: one has to see the wheels from it.
  dippers: ["gears", "bunks", "main"],
  highpot: ["main", "boiler", "ledger", "mess", "loft"],
  hammers: ["main", "stock", "mess", "bunks"],
  crusher: ["main", "stock", "den"],
  // The higher up in a furnace, the drier the socks.
  smelter: ["main", "bench", "boiler", "drying"],
  cutter: ["main", "bench", "plans", "trophy"],
  lungs: ["main", "gears", "sick", "scrolls", "bunks", "lookout"],
  hoist: ["main", "stock", "bunks"],
  glass: ["main", "stock", "drying"],
  // The gears stand behind the face, which is on the fifth.
  clock: ["main", "stock", "bench", "bunks", "gears", "scrolls", "lookout"],
  engine: ["main", "gears", "plans", "scrolls"],
  sluice: ["main", "bunks"],
  // Who fires it, who sleeps over it, and the two rooms in its belly.
  boiler: ["stock", "bunks", "main", "drying"],
  spit: ["main", "larder"],
  lifts: [
    ...(["main", "gears", "ledger", "landing"] as const),
    ...(["bunks", "landing", "bench", "lookout"] as const),
  ],
  foundry: ["main", "bench", "trophy"],
  dock: [
    ...(["main", "ledger", "stock", "lodge", "mess"] as const),
    ...(["landing", "lodge", "plans", "landing", "gears"] as const),
    ...(["lookout"] as const),
  ],
  scales: ["main", "vault", "ledger", "scrolls", "den"],
  edges: ["main", "armoury", "bench", "trophy"],
  helm: ["main", "casks", "lodge"],
  patent: ["main", "scrolls", "plans", "ledger", "tinker", "loft"],
  bazaar: ["main", "stock", "ledger", "den"],
  mushrooms: ["main", "cookpit", "bunks"],
  ladder: ["main", "bunks", "lookout"],
  // From the bottom up: the bill is made out where nobody can run.
  dangle: ["casks", "lodge", "main", "lodge", "hall"],
};

/** The rooms over and under a trade, in the order one gets them. */
const WORK: Record<Exclude<Role, "home">, readonly FloorKind[]> = {
  mine: ["stock", "gears", "mess", "plans"],
  mill: ["gears", "stock", "bench"],
  smelt: ["boiler", "stock", "bench"],
  forge: ["stock", "bench", "trophy"],
  arms: ["armoury", "trophy", "bench"],
  gizmo: ["plans", "gears", "stock", "bench"],
  glass: ["stock", "trophy", "boiler"],
  gem: ["vault", "bench", "trophy"],
  kiln: ["drying", "stock", "bench"],
  craft: ["bench", "trophy", "stock"],
  cloth: ["drying", "stock", "bench"],
  farm: ["fungus", "drying", "larder"],
  cook: ["mess", "larder", "casks"],
  brew: ["casks", "larder", "mess"],
  store: ["stock", "ledger", "vault"],
  bed: ["lodge", "mess", "scrub"],
  heal: ["sick", "drying", "scrolls"],
  bath: ["boiler", "scrub", "drying"],
  pump: ["gears", "boiler", "plans"],
  port: ["stock", "ledger", "mess"],
  watch: ["armoury", "lodge", "mess"],
  guild: ["ledger", "scrolls", "vault"],
  school: ["lesson", "scrolls", "tinker"],
  show: ["drums", "mess", "trophy"],
};
/** Over the cook pit of a home, by how many floors are left. */
const HOME: readonly FloorKind[] = [
  ...(["bunks", "den", "nest", "tinker", "scrub", "loft"] as const),
];
/** What is higher than what in a home. */
const ORDER: readonly FloorKind[] = [
  ...(["den", "scrub", "tinker", "nest", "bunks", "loft"] as const),
];
/** From the lowest floor up. The same building always has the same. */
export function floorsOf(many: number, role: string): FloorKind[] {
  const n = Math.max(1, many);
  if (n === 1) return ["main"];
  const work = WORK[role as Exclude<Role, "home">] as
    | readonly FloorKind[]
    | undefined;
  if (!work) {
    if (n > 8) return ["main", ...tall(n - 2, ["tinker", "drying"], 2), "loft"];
    return [
      "main",
      ...Array.from({ length: n - 1 }, (_, i) => HOME[i % HOME.length]).sort(
        (a, b) => ORDER.indexOf(a) - ORDER.indexOf(b),
      ),
    ];
  }
  if (role === "bed")
    return [
      "main",
      ...Array.from(
        { length: n - 1 },
        (_, i): FloorKind => (i === 0 && n > 3 ? "mess" : "lodge"),
      ),
    ];
  if (n > 8) return ["main", ...tall(n - 2, work, 2), "lookout"];
  // A trade: its work under the rooms of whoever keeps it, and a loft when there is room.
  const top = n > 4 ? 1 : 0;
  const m = n - 1 - top;
  const live = Math.ceil(m / 2);
  const rooms: FloorKind[] =
    live === 1
      ? ["bunks"]
      : ["den", ...(["scrub", "nest"] as const).slice(0, live - 2), "bunks"];
  return [
    "main",
    ...Array.from({ length: m - live }, (_, i) => work[i % work.length]),
    ...rooms,
    ...(top ? (["loft"] as const) : []),
  ];
}
/** The many floors of a tall one: work and rooms in turn, with a place to rest on the stairs between. */
function tall(n: number, work: readonly FloorKind[], beds: number) {
  const live: FloorKind[] = ["den", "bunks", "scrub", "nest"];
  const out: FloorKind[] = [];
  let [w, l] = [0, 0];
  for (let i = 0; i < n; i++)
    out.push(
      i % 4 === 3
        ? "landing"
        : i % 2 === 0 || l >= beds * 4
          ? work[w++ % work.length]
          : live[l++ % live.length],
    );
  if (n && !out.some((x) => x === "bunks")) out[out.length - 1] = "bunks";
  return out;
}
/** What the known room of a place is called; a shop's is called what the shop is. */
export const MAIN: Record<string, string> = {
  home: "Hearth room",
  dippers: "Room of the two levers",
  highpot: "Sharing-out hall",
  hammers: "Tail hall",
  crusher: "Sorting floor",
  smelter: "Crucible floor",
  cutter: "Hall of teeth",
  lungs: "Bellows floor",
  hoist: "Bank of the shafts",
  glass: "Blowing ring",
  clock: "Drip chamber",
  engine: "Hall of theories",
  sluice: "Room of the seven taps",
  boiler: "Inside the boiler",
  spit: "Long kitchen",
  lifts: "Getting-on hall",
  foundry: "Casting pit",
  dock: "Harbour hall",
  scales: "Weighing hall",
  edges: "Hall of blades",
  helm: "Bar behind the visor",
  patent: "Waiting hall",
  bazaar: "Under the counter",
  mushrooms: "Dark beds",
  ladder: "Lamp room",
  dangle: "Leaning bar",
};
export const mainName = (role: string, kind: string) => MAIN[role] ?? kind;
/** "Ground floor", and over it the "2nd floor". What hangs from the edge is counted down from its door. */
export const floorName = (nth: number, many: number, id = "") => {
  if (id === "dangle")
    return nth === many - 1 ? "Way in" : `${count(many - 1 - nth)} below`;
  return nth ? `${count(nth + 1)} floor` : "Ground floor";
};
const count = (n: number) =>
  `${n}${n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
