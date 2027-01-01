/**
 * Lane rooms: the Rime Ballroom in the evening (lead, check21): on its own floor the court dances and those on the
 * benches watch, as its card says; the other floors keep their own work.
 */
import { expect, it } from "vitest";
import { peopleIn, prepare } from "../src/hold/rooms/open";
import { indoorsForChecks, makeWorld } from "./hold-rooms-world";

it("in the ballroom at 18:00 people dance on its main floor and watch from the benches", () => {
  const world = makeWorld();
  const p = prepare(world.drawn, "ballroom", indoorsForChecks);
  while (!p.inside.ready) p.inside.build();
  const main = p.inside.storeys.findIndex((s) => s.kind === "main");
  const here = peopleIn(p, 18).here.filter((h) => h.floor === main);
  expect(here.filter((h) => h.does === "dances").length).toBeGreaterThanOrEqual(4);
  expect(here.some((h) => h.does === "watches the dance")).toBe(true);
}, 300_000);
