/** The few words every city says the same way. */

/** "Day 2, 14:00"; with half hours when the city has them. */
export const clock = (hour: number) => {
  const m = Math.floor(hour * 60 + 1e-6);
  const day = Math.floor(m / 1440);
  return `Day ${day + 1}, ${two(Math.floor(m / 60) - day * 24)}:${two(m % 60)}`;
};
/** "18:45", for the light of the picture. */
export const time = (hour: number) => {
  const m = Math.round((((hour % 24) + 24) % 24) * 60) % 1440;
  return `${two(Math.floor(m / 60))}:${two(m % 60)}`;
};
const two = (n: number) => String(n).padStart(2, "0");
export const people = (n: number) =>
  n === 1 ? "1 person" : `${n.toLocaleString("en-US")} people`;
/** The floors of a building as one choice. */
export const allFloors = (n: number) =>
  n === 2 ? "both floors" : `all ${n} floors`;
/** What was typed, as a search compares it: no case, accents or signs. */
export const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f'’]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
/** Whether every word that was typed is in one of the texts. Signs alone are no word: they find nothing. */
export const has = (want: string, ...texts: (string | undefined)[]) => {
  const all = plain(texts.filter(Boolean).join(" "));
  const typed = plain(want);
  return !!typed && typed.split(" ").every((w) => all.includes(w));
};
