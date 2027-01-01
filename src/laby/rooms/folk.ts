/**
 * Who lives in each home, what they do, and when they are in. Pure numbers from the home's seed: the same household
 * every time, read by the rooms, by the checks and by the life lane (whoever is not in is out of doors).
 *
 * A household is big enough that every floor in use has somebody on it at every hour: families, apprentices, night
 * sleepers behind drawn petals, and the one who stays (a grandmother and her finches).
 */
import { dice } from "../base";
import type { Kindred } from "../plan";

export type Age = "child" | "adult" | "old";
/**
 * day: out from morning to evening; night: out from dusk to dawn, asleep by day; stay: works at home; kin: of the house
 * but not in the city's books, always in, two on each floor
 */
export type Shift = "day" | "night" | "stay" | "kin";
export interface Folk {
  id: string;
  name: string;
  kindred: Kindred;
  age: Age;
  craft: string;
  shift: Shift;
  /** 0 to 1: how much of the household's looks this one has */
  seed: number;
  /** relative height: Skein are small, Reed tall */
  size: number;
  /** kin keep to one floor */
  floor?: number;
  /** who they are, in a line */
  line?: string;
}
/** Kin that are not in the books: each with a line on how they came to be here. */
const KIN_LINES = [
  "A cousin who came for the Loosening and stayed three years.",
  "Lodges here since a quarrel walked the maze and never came out the other side.",
  "An aunt by marriage, by her own count. Nobody argues.",
  "Was taken somewhere by the maze, and this was where.",
  "Minds the finches, the beans and the opinions of the house.",
  "A grower's apprentice who sleeps where the work is.",
  "Came to return a favor and found the cord too long to untie.",
  "The old one's friend, who is older and says so.",
  "Keeps the floor tidy and the stories untidy.",
  "Owes the house a knot, and is working it off slowly, on purpose.",
];

const GIVEN: Record<Kindred, string[]> = {
  bole: ["Oru", "Tamba", "Ilwen", "Dorrow", "Hessa", "Marrin", "Obeli", "Umbro", "Kesh", "Lannet", "Borra", "Wenn", "Aldo", "Ghiri", "Tove", "Nalla", "Ruun", "Esko", "Fennick", "Sabe"],
  cap: ["Pip", "Mabba", "Rolo", "Tutta", "Gobb", "Lulla", "Bimm", "Saffi", "Corra", "Nubbin", "Plum", "Hobb", "Ressa", "Dumma", "Fizz", "Oola", "Brimmet", "Tansy", "Wob", "Gella"],
  reed: ["Sil", "Ethe", "Nyl", "Quen", "Isk", "Vadd", "Lirr", "Ossa", "Tem", "Rhi", "Wyn", "Ello", "Hask", "Mire", "Pell", "Ivo", "Saar", "Teal", "Ondo", "Kell"],
  skein: ["Tik", "Fee", "Zirri", "Lo", "Pim", "Sisk", "Wix", "Ari", "Tiv", "Nim", "Quill", "Rue", "Esk", "Lilt", "Fen", "Ziv", "Mott", "Ilk", "Pree", "Sona"],
};
/** Crafts by kindred, those done at home first. */
const CRAFTS: Record<Kindred, { home: string[]; out: string[]; night: string[] }> = {
  bole: { home: ["carver of fallen wood", "grower of houses", "teacher of bark"], out: ["keeper of the maze", "grower on the boughs", "teacher"], night: ["night keeper of the maze", "binder of night-ways"] },
  cap: { home: ["cook", "brewer", "healer"], out: ["cook at the Kitchen", "bath keeper", "brewer"], night: ["cook at the Moonmarket", "bath keeper of the late baths"] },
  reed: { home: ["net-mender", "boat-mender"], out: ["fisher", "ferrier", "diver"], night: ["tender of the Thirst", "gondolier of the root canals"] },
  skein: { home: ["weaver", "silk-spinner"], out: ["messenger", "companion of the darts", "rigger"], night: ["night messenger", "companion of the velamoths"] },
};
const SIZE: Record<Kindred, number> = { bole: 1.04, cap: 0.94, reed: 1.1, skein: 0.82 };

/**
 * The household of a home with `floors` floors in use. `seed` is the home's own. Always at least one who stays, and
 * as many who are in at noon and at midnight as there are floors.
 */
export const householdOf = (id: string, kindred: Kindred, seed: number, floors: number, kinPer = 2): Folk[] => {
  const out: Folk[] = [];
  const names = GIVEN[kindred];
  const c = CRAFTS[kindred];
  let k = 0;
  const add = (age: Age, shift: Shift, craft: string, kin: Kindred = kindred) => {
    const n = Math.floor(dice(seed * 1.31 + k * 7.7) * names.length);
    const name = `${GIVEN[kin][(n + k * 3) % GIVEN[kin].length]}`;
    out.push({ id: `${id}/${k}`, name, kindred: kin, age, craft, shift, seed: dice(seed + k * 3.9), size: SIZE[kin] * (age === "child" ? 0.62 : age === "old" ? 0.95 : 1) });
    k++;
  };
  const pick = (list: string[], j: number) => list[Math.floor(dice(seed * 2.3 + j) * list.length)];
  // the one who stays, the one who works at home, then those who go out by day and by night
  add("old", "stay", dice(seed + 0.4) < 0.5 ? "keeper of the house" : pick(c.home, 1));
  add("adult", "stay", pick(c.home, 2));
  add("adult", "day", pick(c.out, 3));
  add("adult", "night", pick(c.night, 4));
  // two kin on every floor, always in, outside the books (four in a great place: `kinPer`)
  for (let f = 0; f < floors; f++)
    for (let j = 0; j < kinPer; j++) {
      add(dice(seed + f * 3 + j) < 0.3 ? "old" : "adult", "kin", "kin of the house");
      out[out.length - 1].floor = f;
      out[out.length - 1].line = KIN_LINES[Math.floor(dice(seed * 1.7 + f * 5 + j) * KIN_LINES.length)];
    }
  // children, by the seed
  const kids = Math.floor(dice(seed + 0.9) * 3);
  for (let i = 0; i < kids; i++) add("child", "stay", "child");
  // enough in at every hour: by day the night workers sleep and the stayers stay; by night everybody but them is in
  const dayIn = () => out.filter((f) => f.shift !== "day").length;
  const nightIn = () => out.filter((f) => f.shift !== "night").length;
  while (dayIn() < floors || nightIn() < floors) {
    const j = out.length;
    if (dayIn() < floors && nightIn() < floors) add(dice(seed + j) < 0.5 ? "adult" : "old", "stay", j % 2 ? "apprentice" : pick(c.home, j));
    else if (dayIn() < floors) add("adult", "night", pick(c.night, j));
    else add("adult", "day", pick(c.out, j));
  }
  // About one home in four has somebody of another kindred under its roof: a guest, a lodger, a married-in aunt.
  if (dice(seed + 0.33) < 0.25) {
    const kins: Kindred[] = ["bole", "cap", "reed", "skein"];
    const other = kins.filter((x) => x !== kindred)[Math.floor(dice(seed + 0.71) * 3)];
    add("adult", dice(seed + 0.2) < 0.5 ? "day" : "stay", `lodger, a ${CRAFTS[other].home[0]}`, other);
  }
  return out;
};

/** Hours as 0 to 24, round the clock. */
const inside = (h: number, from: number, to: number) => (from <= to ? h >= from && h < to : h >= from || h < to);
/** Where somebody is at an hour, by their shift alone: in, asleep (in), or out. */
export const stateAt = (f: Folk, hour: number): "in" | "asleep" | "out" => {
  const h = ((hour % 24) + 24) % 24;
  const late = (f.seed - 0.5) * 1.2;
  if (f.age === "child") return inside(h, 20 + late, 6.8 + late) ? "asleep" : "in";
  // kin are always in; whether they sleep depends on their floor (people.ts)
  if (f.shift === "kin") return inside(h, 22.5 + late, 5.8 + late) ? "asleep" : "in";
  if (f.shift === "stay") return inside(h, 22.5 + late, 5.8 + late) ? "asleep" : "in";
  if (f.shift === "day") {
    // home before the night workers leave, so that a house is never left to the stayers alone
    if (inside(h, 7.6 + late * 0.5, 17 + late * 0.4)) return "out";
    return inside(h, 22 + late, 6 + late) ? "asleep" : "in";
  }
  // night: out from just before the Kindling to dawn, asleep behind drawn petals till early afternoon
  if (inside(h, 17.8 + late * 0.4, 5 + late)) return "out";
  return inside(h, 6.5 + late, 13.5 + late) ? "asleep" : "in";
};
export const atHome = (f: Folk, hour: number) => stateAt(f, hour) !== "out";
