/** Words that the picture and the panel of Northhold say alike. No drawing in here. */
import { nameOf } from "./rooms/names";

/** The kind of a building, for what those in it are called. */
export const kindOf = (id: string): "home" | "trade" | "place" | "court" => {
  const n = nameOf(id);
  if (id.startsWith("castle")) return "court";
  if (id === n?.role || n?.role === "castle") return "place";
  return n && n.role !== "home" ? "trade" : "home";
};
const FOLK: Record<string, string> = { elf: "snow elf" };
export const folkWord = (folk: string) => FOLK[folk] ?? folk;
const first = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const told = (s: string) => `${first(s.trim()).replace(/[.!?]?$/, "")}.`;
/** Who somebody is and what they do, in the words over the picture: "Bera Kettle, human. Stirs the pot." */
export const whoSays = (name: string | undefined, folk: string, does: string) =>
  `${name ? `${name}${/, /.test(name) ? "" : `, ${folkWord(folk)}`}` : first(folkWord(folk))}. ${told(does)}`;
