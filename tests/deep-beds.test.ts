/** Who is on the upper floors: somebody on every one by day and by night, and at night most of them in bed. */
import * as THREE from "three";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { piecesOf } from "../src/deep/alone";
import { PLACE_FLOORS } from "../src/deep/floors";
import { bodyIn, Models } from "../src/deep/grow";
import { Inside } from "../src/deep/inside";
import { Kit } from "../src/deep/kit";
import { levelsOf } from "../src/deep/levels";
import { Life } from "../src/deep/life";
import { MACHINES, places } from "../src/deep/machines";
import { BUILDING, BUILDINGS } from "../src/deep/register";
import { SPOT, SPOTS } from "../src/deep/stone";
import { stuffs, weather } from "../src/deep/stuff";
import { city, NTH } from "../src/deep/town";
import type { DeepInside, DeepTied } from "../src/deep/types";

const mats = stuffs(weather());
let models: Models;
beforeAll(() => {
  const town = new Kit();
  city(town, new Kit());
  places(town);
  models = new Models(town.meshes(mats), piecesOf(town.pieces), []);
}, 120_000);
afterAll(() => {
  Inside.hour = 12;
});

/** The drawing of the one place that hangs and swings is made of its own parts. */
const hanging = (id: string) => {
  const { spot, machine } = MACHINES[id];
  const k = new Kit();
  k.folk = NTH[spot.folk];
  machine.still(k);
  for (const p of machine.parts) k.at(...p.at, p.yaw ?? 0, () => p.draw(k));
  return [...k.meshes(mats).children].map((m) => {
    const g = (m as THREE.Mesh).geometry;
    const to = g.getAttribute("position").count;
    return { stuff: m.userData.stuff, g, from: 0, to, at: new THREE.Matrix4() };
  });
};
const inside = (id: string, people: DeepTied[]) => {
  const at = BUILDING[id] ?? SPOT[id];
  const back = new THREE.Matrix4().makeRotationY(at.face);
  back.setPosition(at.x, at.y, at.z).invert();
  const body =
    id === "dangle"
      ? bodyIn(hanging(id), new THREE.Matrix4())
      : bodyIn(models.parts(id), back);
  const b = BUILDING[id];
  const data: DeepInside = {
    ...{ id, name: id, kind: b?.kind ?? "place", role: b?.role ?? id },
    ...{ what: "", now: "", owner: "", people },
  };
  const it = new Inside(data, mats, levelsOf(id, body));
  while (!it.build());
  return { it, data };
};
/** As the city's books tell it (`deep_folk.py`): its own people, half of them out, and one more for each floor. */
const household = (id: string, floors: number): DeepTied[] => {
  const folk = (BUILDING[id] ?? SPOT[id]).folk;
  const one = (key: string, tie: DeepTied["tie"], here: boolean): DeepTied => ({
    ...{ id: key, name: key, folk, tie, here, what: "" },
  });
  const homely = ["home", "bed"].includes(BUILDING[id]?.role ?? "");
  return [
    one(`${id} 0`, homely ? "lives" : "keeps", false),
    one(`${id} 1`, homely ? "lives" : "works", true),
    ...Array.from({ length: floors }, (_, i) =>
      one(`kin.${id}.${i}`, homely || i % 2 ? "lives" : "works", true),
    ),
  ];
};
const SOME = [
  ...SPOTS.map((s) => s.id),
  ...BUILDINGS.filter((_, i) => i % 12 === 5).map((b) => b.id),
];

describe("an upper floor", () => {
  it("has somebody on it at any hour, and sleepers where the beds are at night", () => {
    const told: string[] = [];
    const wrong: string[] = [];
    const all = SOME.map((id) => {
      const floors = BUILDING[id]?.floors ?? PLACE_FLOORS[id].length;
      return inside(id, household(id, floors));
    });
    for (const hour of [10, 20, 2]) {
      let [upper, filled, dark, lying, up] = [0, 0, 0, 0, 0];
      Inside.hour = hour;
      for (const { it, data } of all) {
        it.seat(data);
        const life = new Life(it, mats);
        for (let n = 0; n < 5; n++) life.move(1);
        const does = life.doing();
        // Whoever the panel counts stands on one floor, and only once.
        expect(it.folk.map((p) => p.id).sort()).toEqual(
          data.people.map((p) => p.id).sort(),
        );
        it.storeys.forEach((s, i) => {
          if (!i) return;
          upper++;
          if (it.folk.some((p) => p.floor === i && p.here)) filled++;
          else if (
            hour === 2 &&
            !s.things.some((t) =>
              /^(bunk |box |stone |cupboard )?bed$|^hammock$|^sleeping heap$/.test(
                t.name,
              ),
            )
          )
            dark++;
          else
            wrong.push(
              `${it.id} ${s.kind} at ${hour}: ${it.storeys.map((q, n) => `${q.kind} ${it.folk.filter((p) => p.floor === n).length}`)}`,
            );
        });
        for (const p of does)
          if (it.asleep.has(p.id)) {
            if (["sleep", "sway", "doze"].includes(p.does)) lying++;
            else wrong.push(`${p.id} should sleep, and does ${p.does}`);
          } else up++;
        // Nobody lies in somebody else.
        const beds = does.filter((p) => it.asleep.has(p.id)).map((p) => p.with);
        if (new Set(beds).size !== beds.length)
          wrong.push(`${it.id}: two in a bed`);
        life.destroy();
      }
      told.push(
        `${hour}:00: ${upper} upper floors in ${all.length} houses, ${filled} with somebody, ${dark} dark because nobody sleeps there; ${lying} asleep, ${up} up`,
      );
    }
    console.log(told.join("\n"));
    expect(wrong.slice(0, 12)).toEqual([]);
  }, 180_000);
  it("walks to bed and out of it again, and doesn't turn up there at one blow", () => {
    const wrong: string[] = [];
    let walked = 0;
    for (const id of SOME.filter((_, i) => i % 4 === 0)) {
      Inside.hour = 12;
      const { it, data } = inside(id, household(id, BUILDING[id]?.floors ?? PLACE_FLOORS[id].length)); // prettier-ignore
      it.seat(data);
      const life = new Life(it, mats);
      for (let n = 0; n < 90; n++) life.move(0.1);
      for (const hour of [23, 9]) {
        const at = new Map(life.doing().map((p) => [p.id, p]));
        Inside.hour = hour;
        it.seat(data);
        life.sync();
        life.move(1 / 60);
        for (const p of life.doing()) {
          const was = at.get(p.id);
          if (!was || was.floor !== p.floor) continue; // came up or down the stairs
          const far = p.at.distanceTo(was.at);
          if (far > 0.1) wrong.push(`${p.id} at ${hour}: ${far.toFixed(2)}`);
        }
        const now = new Map(life.doing().map((p) => [p.id, p]));
        for (let n = 0; n < 400; n++) life.move(0.1);
        for (const p of life.doing()) {
          const was = now.get(p.id)!;
          if (p.at.distanceTo(was.at) > 0.5) walked++;
        }
        if (hour === 23)
          for (const p of life.doing())
            if (
              it.asleep.has(p.id) &&
              !["sleep", "sway", "doze"].includes(p.does)
            )
              // prettier-ignore
              wrong.push(`${p.id} never got to bed: ${p.does}`);
      }
      life.destroy();
    }
    expect(walked).toBeGreaterThan(20);
    expect(wrong.slice(0, 12)).toEqual([]);
  }, 180_000);
});
