/**
 * What the page shows for a pointer that has come to rest is what is under it (page/pointer.ts), not what was there before its
 * last small move, nor before the view went on under it; and the card isn't asked for more often than it can bear. Audit r57:
 * the rule of before (Before, a copy) left an old name on every pointer that stopped within four pixels of its last answer.
 */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { Pointer, type Found } from "../src/laby/page/pointer";

/** houses 23 pixels wide with 17 of ground between them, and a view that slides along them */
const view = { eye: new THREE.Vector3(0, 0, 100), at: new THREE.Vector3(), more: "" };
const thing = (x: number) => {
  const p = x + view.eye.x * 10;
  return ((p % 40) + 40) % 40 < 23 ? `house ${Math.floor(p / 40)}` : null;
};
/** a page's pointer: what name shows, how often it asked, and how it is told of moves and pictures */
interface Page {
  name: string | null;
  press: boolean;
  asked: number[];
  move(x: number | null, t: number): void;
  picture(t: number): void;
}
const page = (): Page => {
  const p: Page = { name: null, press: false, asked: [], move: () => {}, picture: () => {} };
  let clock = 0;
  const pointer = new Pointer(
    () => view,
    (x): Found => {
      p.asked.push(clock);
      p.name = thing(x);
      return { press: !!p.name };
    },
  );
  p.move = (x, t) => {
    clock = t;
    p.press = pointer.move(x === null ? null : [x, 0], t);
    if (x === null) p.name = null;
  };
  p.picture = (t) => {
    clock = t;
    p.press = pointer.picture(t) ?? p.press;
  };
  return p;
};
/** as it was in scene.ts: an answer held for 0.4 s within 4 pixels, and only a move that came too soon was asked for again */
const before = (): Page => {
  let glance = { t: -1e9, x: 0 };
  let later: number | null = null;
  const p: Page = {
    name: null,
    press: false,
    asked: [],
    move(x, t) {
      later = null;
      if (x === null) return void ([p.name, p.press] = [null, false]);
      if (Math.abs(glance.x - x) < 4 && t - glance.t < 400) return;
      if (t - glance.t < 80) return void (later = x);
      p.asked.push(t);
      glance = { t, x };
      p.press = !!(p.name = thing(x));
    },
    picture(t) {
      if (later !== null) p.move(later, t);
    },
  };
  return p;
};
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
/** A hand moves about and stops, 500 times: how often another name than that of what is under it is left there. */
const rests = (make: () => Page, rate: number, slides: boolean) => {
  let [left, most] = [0, 0];
  seed = 7;
  for (let n = 0; n < 500; n++) {
    const p = make();
    let [t, x, shown] = [rnd() * 100, 400, 0];
    const run = (ms: number, each: () => void) => {
      for (const end = t + ms; t < end; t += 1000 / 125) {
        each();
        if (t >= shown) (p.picture(t), (shown = t + 1000 / rate));
      }
    };
    run(100 + rnd() * 300, () => p.move((x += (rnd() - 0.5) * 12), t));
    // its last move is a small one, a moment later
    run(rnd() * 300, () => {});
    p.move((x += (rnd() - 0.5) * 7), t);
    // the view goes on under it, as after a key, and stops
    if (slides) run(400, () => (view.eye.x += 0.05) && (view.at.x += 0.05));
    run(300, () => {});
    if (p.name !== thing(x) || p.press !== !!thing(x)) left++;
    for (const from of p.asked) most = Math.max(most, p.asked.filter((q) => q >= from && q < from + 1000).length);
  }
  return { left, most };
};

describe("the name under a pointer that rests", () => {
  it.each([60, 30, 20])(
    "is that of what is there, after the hand's last small move and after the view went on (%i pictures a second)",
    (rate) => {
      for (const slides of [false, true]) {
        const [now, was] = [rests(page, rate, slides), rests(before, rate, slides)];
        console.log({ rate, slides, now, was });
        expect(now.left).toBe(0);
        // 12 or 13 times in a second, no more
        expect(now.most).toBeLessThan(14);
        expect(was.left).toBeGreaterThan(20); // planted: the rule of before fails this
      }
    },
  );
  it("is not asked for again while nothing changes, nor while the view goes on; and when the pointer left and came back, it is", () => {
    const p = page();
    p.move(10, 0);
    for (let t = 16; t < 3000; t += 16) p.picture(t);
    expect(p.asked).toEqual([0]);
    for (let t = 3000; t < 4000; t += 16) (view.eye.x++, view.at.x++, p.picture(t));
    expect(p.asked).toHaveLength(1);
    for (let t = 4000; t < 5000; t += 16) p.picture(t);
    expect(p.asked).toHaveLength(2);
    expect(p.asked[1]).toBeLessThan(4200);
    p.move(null, 5000);
    p.move(10, 5010);
    expect(p.name).toBe(thing(10));
    // and once more within the time it is too soon
    p.move(null, 5020);
    p.move(10, 5030);
    expect(p.name).toBe(null);
    for (let t = 5040; t < 5200; t += 16) p.picture(t);
    expect(p.name).toBe(thing(10));
  });
  it("somebody who walks on doesn't leave a name behind", () => {
    let there = true;
    let name: string | null = null;
    const p = new Pointer(
      () => view,
      () => ((name = there ? "Orla" : null), { press: there, walks: there }),
    );
    p.move([1, 1], 0);
    expect(name).toBe("Orla");
    there = false;
    for (let t = 16; t < 600; t += 16) p.picture(t);
    expect(name).toBe(null);
  });
});
