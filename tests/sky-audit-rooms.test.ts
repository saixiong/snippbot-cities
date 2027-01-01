/**
 * The audit's checks of High Skerry's rooms. `rooms/uses.ts` says "a check holds that over all 770 buildings" that every
 * thing in a room has a use; on 27 Dec no such check existed, so here it is (finding A13 in AUDIT.md).
 */
import { describe, expect, it } from "vitest";
import { Inside } from "../src/sky/inside";
import { KNOWN } from "../src/sky/rooms/uses";
import type { SkyInside } from "../src/sky/types";
import { asked, IDS, levels, mats } from "./model";

const open = (id: string) => {
  const d: SkyInside = {
    ...asked(id),
    what: "",
    now: "",
    owner: "The city",
    people: [{ id: `${id}.0`, name: "A", tie: "lives", what: "", here: true }],
  } as SkyInside;
  const it = new Inside(d, mats, levels(id));
  while (!it.ready) it.build();
  return it;
};

describe("A13: every thing that stands in a room is used by somebody", () => {
  it("each thing in the rooms of all 770 buildings and places has a row in USES, SEATS, RESTS or LIES", () => {
    const unknown = new Map<string, string>();
    for (const id of IDS) {
      const it = open(id);
      for (const s of it.storeys)
        for (const t of s.things) if (!KNOWN(t.name) && !unknown.has(t.name)) unknown.set(t.name, id);
      it.destroy();
    }
    expect([...unknown].map(([n, id]) => `${n} (${id})`)).toEqual([]);
  }, 600_000);
});
