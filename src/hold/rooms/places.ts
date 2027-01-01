/**
 * The named places and the castle's towers: which room each is known for, and what its floors are, from the lowest up.
 * A place whose own rooms aren't written yet borrows the room of the trade nearest to it.
 */
import type { Building } from "../register";
import { FLOOR_NAMES, floorName, MAIN_NAMES, type FloorKind, type Role } from "./roles";

interface Said {
  /** whose room it is furnished as */
  room: Role;
  /** its floors from below; the last repeats for as many as there are */
  floors: FloorKind[];
  /** what its main room is called there */
  main?: string;
}
const PLACES: Record<string, Said> = {
  yard: { room: "harness", floors: ["main", "store", "bunks"], main: "Harness hall of Tusk Yard" },
  market: { room: "market", floors: ["main", "store"], main: "Market hall" },
  ribhall: { room: "alehouse", floors: ["main", "kitchen", "guests"], main: "Feasting hall" },
  smithy: { room: "smithy", floors: ["main", "store", "bunks"], main: "Great forge" },
  sorting: { room: "miners", floors: ["main", "store", "bunks"], main: "Sorting floor" },
  wool: { room: "weaver", floors: ["main", "store", "beds"], main: "Wool hall" },
  lowstation: { room: "grandinn", floors: ["main", "lift"], main: "Trolley station" },
  goods: { room: "junk", floors: ["main", "store"], main: "Goods station" },
  barracks: { room: "guard", floors: ["main", "bunks", "bunks", "store", "watch"], main: "Mess hall" },
  exchange: { room: "bank", floors: ["main", "study", "store", "watch"], main: "Trading floor" },
  masters: { room: "artisan", floors: ["main", "work", "library", "study"], main: "Masters' hall" },
  playhouse: { room: "music", floors: ["main", "dressing", "store"], main: "Stage and stalls" },
  cutters: { room: "gems", floors: ["main", "work", "study"], main: "Cutting room" },
  warmhouse: { room: "bathhouse", floors: ["main", "bath", "beds"], main: "Warm pools" },
  arena: { room: "arena", floors: ["main"], main: "The sand" },
  baths: { room: "bathhouse", floors: ["main", "bath", "dressing", "beds"], main: "Bath hall" },
  landing: { room: "grandinn", floors: ["main", "lift", "guests", "watch"], main: "Landing hall" },
  levers: { room: "restaurant", floors: ["main", "kitchen", "dining", "dining", "lift", "watch"], main: "Dining hall on platforms" },
  vault: { room: "bank", floors: ["main", "store", "study"], main: "Counting hall" },
  opera: { room: "music", floors: ["main", "dressing", "store", "watch"], main: "Song hall" },
  glasshouse: { room: "garden", floors: ["main", "store"], main: "Glass garden" },
  castle: { room: "throne", floors: ["main", "hall", "dining", "library", "beds", "dressing", "watch"], main: "Throne hall" },
  ballroom: { room: "ballroom", floors: ["main", "dressing", "watch"], main: "Ballroom" },
  royalbaths: { room: "bathhouse", floors: ["main", "bath", "dressing"], main: "Royal pools" },
  swords: { room: "guard", floors: ["main", "store"], main: "Sword court hall" },
  lances: { room: "guard", floors: ["main", "store"], main: "Lance court hall" },
  frostspire: { room: "magic", floors: ["main", "library", "study", "beds", "watch"], main: "Crystal room" },
  emberspire: { room: "magic", floors: ["main", "work", "library", "beds", "watch"], main: "Lens room" },
};
const KEEP: Said = { room: "manor", floors: ["main", "hall", "library", "beds", "dressing", "bunks", "watch"], main: "Tower hall" };

export const placeRoom = (b: Building): Role => (b.id.startsWith("castle-") ? KEEP : PLACES[b.id])?.room ?? "manor";

/** A place's floors and what each is called. */
export function placeFloors(b: Building, many: number): { kinds: FloorKind[]; names: string[] } {
  const said = (b.id.startsWith("castle-") ? KEEP : PLACES[b.id]) ?? { room: "manor" as Role, floors: ["main", "store"] as FloorKind[] };
  const kinds = Array.from({ length: many }, (_, i): FloorKind => said.floors[Math.min(i, said.floors.length - 1)]);
  if (many > 2 && said.floors.includes("watch")) kinds[many - 1] = "watch";
  const names = kinds.map((k, i) => `${floorName(i, many)}: ${k === "main" ? (said.main ?? MAIN_NAMES[said.room]) : FLOOR_NAMES[k]}`);
  return { kinds, names };
}
