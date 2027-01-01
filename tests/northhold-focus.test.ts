import * as THREE from "three";
import { expect, it } from "vitest";
import { badness } from "../src/hold/page/clear";
import { Steer, type Drawer } from "../src/hold/page/steer";
import { boxes, pick } from "../src/hold/page/world";
import { BUILDING } from "../src/hold/register";
import { clearAim, eyeOf } from "../src/hold/rooms/view";

it.each(["house", "castle tower"])(
  "keeps a phone's focused %s under the pointer beside a tall landmark",
  async (kind) => {
    const all = await boxes();
    const aspect = 390 / 844;
    const free = { x0: 0.02, x1: 0.98, y0: 92 / 844, y1: 0.58 - 100 / 844 };
    const d: Drawer = {
      open: () => {},
      aim(id, floor, asp) {
        const a = clearAim(BUILDING.get(id)!, null, floor, 40, asp, undefined, free);
        return { eye: eyeOf(a).toArray(), to: a.at.toArray() };
      },
      judge: (id, shot, asp) => badness(id, shot.eye, shot.to, asp),
    };
    const failures = [];
    const blocked = [];
    const targets = all.filter((b) => (kind === "house" ? b.kind === "house" : b.id.startsWith("castle-")));
    if (kind === "castle tower") expect(targets).toHaveLength(6);
    for (const b of targets) {
      const s = new Steer(all, d, () => {}, { aspect: () => aspect, narrow: () => true });
      s.focus(b.id);
      const e = new THREE.Vector3(...s.want.eye);
      const mid = new THREE.Vector3(b.x, b.y + b.high / 2, b.z);
      const selected = pick(e, mid.sub(e).normalize(), all);
      if (d.judge!(b.id, s.want, aspect)) blocked.push(b.id);
      if (selected !== b.id) failures.push([b.id, selected]);
    }
    console.log("blocked", failures.length, failures.slice(0, 12), "stone", blocked.length, blocked.slice(0, 10));
    expect(failures).toEqual([]);
    expect(blocked).toEqual([]);
  },
  90000,
);

it("leaves a house by Exterior with that house before one, not its neighbour", async () => {
  const all = await boxes();
  const aspect = 1.6;
  const d: Drawer = {
    open: () => {},
    aim(id, floor, asp) {
      const a = clearAim(BUILDING.get(id)!, null, floor, 40, asp);
      return { eye: eyeOf(a).toArray(), to: a.at.toArray() };
    },
    judge: (id, shot, asp) => badness(id, shot.eye, shot.to, asp),
  };
  const houses = all.filter((b) => b.kind === "house");
  expect(houses.map((b) => b.id)).toContain("bod-m27-2"); // The Mediator's House: The Copper Knave stood before it
  const wrong = [];
  for (const b of houses) {
    const s = new Steer(all, d, () => {}, { aspect: () => aspect, narrow: () => false });
    s.show(b.id, "all");
    s.exterior();
    const e = new THREE.Vector3(...s.want.eye);
    const mid = new THREE.Vector3(b.x, b.y + b.high / 2, b.z);
    const seen = pick(e, mid.sub(e).normalize(), all);
    if (seen !== b.id || d.judge!(b.id, s.want, aspect)) wrong.push([b.id, seen, d.judge!(b.id, s.want, aspect)]);
    expect(s.view).toMatchObject({ what: "outside", id: b.id, floor: "all" });
  }
  expect(wrong).toEqual([]);
}, 90000);
