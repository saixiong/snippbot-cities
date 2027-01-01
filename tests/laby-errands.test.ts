/** What a press on somebody outdoors tells in Labyrinth's new page (plug.tsx): everybody's errands of a whole day, in plain English. */
import { expect, it } from "vitest";
import { wants } from "../src/laby/life/day";
import { PEOPLE } from "../src/laby/life/folk";
import { whoIsOut } from "../src/laby/plug";

it("says it of every errand there is so that one can read it", () => {
  const whys = [...new Set(PEOPLE.flatMap((p) => wants(p).map((w) => w.why ?? `going ${w.site?.to ?? "somewhere"}`)))];
  expect(whys.length).toBeGreaterThan(200);
  const said = whys.map((w) => whoIsOut("A Cap cook", w));
  expect(said.filter((x) => !/^A Cap cook\. (Out to|On the way to|Lost)\b[^.]*\.$/.test(x))).toEqual([]);
  // never a verb where a place belongs
  const verb = "(run|dance|play|cook|serve|keep|bind|skim|fish|tend|water|sit)";
  expect(said.filter((x) => new RegExp(`\\b(at|near|way to|leaf to|work to) ${verb}\\b`).test(x))).toEqual([]);
});
it.each([
  ["to eat with everyone, bringing a dish to share", "Out to eat with everyone, bringing a dish to share."],
  ["to work to dance on Song", "Out to dance on Song."],
  ["to work to a stall on Barter", "Out to work at a stall on Barter."],
  ["to work as a cook at Late Bowl", "Out to work as a cook at Late Bowl."],
  ["to carry a sealed leaf to bind a young vine across a gap", "Out to carry a sealed leaf."],
  ["to carry a sealed leaf to The Mirror", "Out to carry a sealed leaf to The Mirror."],
  ["going to Late Bowl", "On the way to Late Bowl."],
  ["going to fish over the Underglow", "Out to fish over the Underglow."],
  ["being lost, somewhere near Barter Plaza, to wait for the light", "Lost, somewhere near Barter Plaza, to wait for the light."],
  ["being lost, somewhere near skim petals from the channel on Song", "Lost, somewhere on Song."],
  ["being lost, somewhere near fish over the Underglow", "Lost."],
  ["to play at run in the mist on Firstwater", "Out to play in the mist on Firstwater."],
])("%s", (why, says) => expect(whoIsOut("Wick", why)).toBe(`Wick. ${says}`));
it("says only who it is when it isn't known", () => expect(whoIsOut("Wick", "")).toBe("Wick."));
