/**
 * The outside view of every picked home sees it (src/zion/clearview.ts): today's view where it is clear, the same
 * to the bit; elsewhere a clear one; a home whose door is inside its rock is opened instead (rooms/index.ts). The baked
 * views are what a fresh run gives. Planted: today's rule leaves homes not clear (R37's broken-81/1/f1 and
 * broken-80/5/f0 among them; both have their door in the rock, so both are opened).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { badness, bulk, buried, freshViews, homeView, measureOf, opened } from "../src/zion/clearview";
import { HOMES } from "../src/zion/homes";
import { Kit } from "../src/zion/kit";
import { toRock } from "../src/zion/plan";
import { BRIDGES, deck } from "../src/zion/ropes";
import { sizeOf, viewOf } from "../src/zion/rooms/move";
import { shapeOf, toWorld } from "../src/zion/rooms/shape";
import { bridge } from "../src/zion/spans";

describe("the views of picked homes", () => {
  it("every home is seen, or one of the named few; the clear ones keep today's view to the bit", () => {
    let [today, left] = [0, [] as string[]];
    for (const h of HOMES) {
      const sh = shapeOf(h);
      const v = viewOf(sh, "exterior");
      const m = measureOf(h, sh);
      const was = badness(v, m.wide, m.tall, m.skin, h.id);
      if (was) today++;
      const now = homeView(h, sh, v);
      if (!was) expect(now).toEqual(v);
      // a home whose door is inside its rock, or that no view shows, is opened when picked, not looked at from outside
      if (!opened(sh) && badness(now, m.wide, m.tall, m.skin, h.id)) left.push(h.id);
    }
    // One has no view with fewer than 4 of 9 lines met by the rule's outlines, and as a stop it isn't opened: the Pans,
    // whose three great pans are seen whole on the page (against what it draws: 3 lines met).
    expect(left).toEqual(["stop:pans"]);
    // planted: today's rule
    expect(today).toBeGreaterThan(left.length);
    for (const id of ["home:broken-81/1/f1", "home:broken-80/5/f0"]) {
      const h = HOMES.find((x) => x.id === id)!;
      const sh = shapeOf(h);
      const m = measureOf(h, sh);
      expect(badness(viewOf(sh, "exterior"), m.wide, m.tall, m.skin)).toBeGreaterThan(0);
      expect(buried(sh)).toBe(true);
    }
  });
  it("R40's ten small homes, hidden behind awnings, boards, walls and planks, are seen now", () => {
    const ten = ["stall:the-twins/1", "stall:the-twins/2", "stall:hush/6", "stall:vermeil/14", "stall:old-nobody/2", "stall:sallowmere/7", "home:table-161/2/f1", "home:bridge-361/cabin2", "home:bridge-109/cabin", "home:bridge-294/cabin"];
    let hiddenToday = 0;
    for (const id of ten) {
      const h = HOMES.find((x) => x.id === id)!;
      const sh = shapeOf(h);
      const m = measureOf(h, sh);
      const v = viewOf(sh, "exterior");
      if (badness(v, m.wide, m.tall, m.skin, h.id)) hiddenToday++;
      expect(opened(sh) || badness(homeView(h, sh, v), m.wide, m.tall, m.skin, h.id) === 0).toBe(true);
    }
    // planted: today's view of most of them is not clear
    expect(hiddenToday).toBeGreaterThanOrEqual(8);
  });
  it("looks over the near crest of the Nod and Table terraces", () => {
    for (const suffix of ["nod-98/1/f1", "nod-98/1/f2", "nod-103/1/f1", "table-158/2/f0"]) {
      const h = HOMES.find((x) => x.id === "home:" + suffix)!;
      const sh = shapeOf(h);
      const v = homeView(h, sh, viewOf(sh, "exterior"));
      expect(v.pitch, h.id).toBeGreaterThanOrEqual(0.6);
      expect(Math.hypot(v.aim[0] - h.sill[0], v.aim[2] - h.sill[2]), h.id).toBeGreaterThan(h.wide / 2);
    }
    const clear = HOMES.find((h) => h.id === "home:broken-51/0/f1")!;
    expect(viewOf(shapeOf(clear), "exterior").pitch).toBe(0.22);
  });
  it("centres all great tents over their floor instead of the entrance at the rim", () => {
    const tents = HOMES.filter((h) => h.id.startsWith("tent:"));
    expect(tents).toHaveLength(36);
    for (const h of tents) {
      const sh = shapeOf(h);
      const { mid, r } = sizeOf(sh);
      const v = homeView(h, sh, viewOf(sh, "exterior"));
      expect(Math.hypot(v.aim[0] - mid[0], v.aim[2] - mid[2]), h.id).toBeLessThan(0.01);
      expect(Math.hypot(h.sill[0] - mid[0], h.sill[2] - mid[2]), h.id).toBeGreaterThan(r * 0.3);
      expect(v.aim[1], h.id).toBeGreaterThan(mid[1]);
    }
  });
  it("opens side-on rookeries and keeps a clear front view outside", () => {
    let outside = 0;
    for (const h of HOMES) {
      if (h.build !== "rookery" || !h.id.startsWith("home:")) continue;
      const sh = shapeOf(h);
      const v = viewOf(sh, "exterior");
      if (!opened(sh)) {
        const c = homeView(h, sh, v);
        expect(Math.abs(Math.cos(c.yaw - sh.frame.yaw)), h.id).toBeGreaterThanOrEqual(0.5);
        outside++;
      }
    }
    expect(outside).toBeGreaterThan(0);
    for (const id of ["home:drum-145 stair 6s/369", "home:nod-106 stair 2/145"]) {
      expect(opened(shapeOf(HOMES.find((h) => h.id === id)!)), id).toBe(true);
    }
  });
  it("shows a clear cabin gable or opens the rooms when both ends are blocked", () => {
    for (const suffix of ["146/cabin2", "244/cabin", "258/cabin2", "292/cabin2", "367/cabin", "386/cabin2", "12/cabin2", "392/cabin"]) {
      const h = HOMES.find((x) => x.id === "home:bridge-" + suffix)!;
      const sh = shapeOf(h);
      const v = homeView(h, sh, viewOf(sh, "exterior"));
      const m = measureOf(h, sh);
      const blocked = suffix === "12/cabin2" || suffix === "392/cabin";
      expect(opened(sh), h.id).toBe(blocked);
      expect(Math.abs(Math.cos(v.yaw - h.face)), h.id).toBeLessThan(0.001);
      expect(badness(v, m.wide, m.tall, m.skin, h.id) > 0, h.id).toBe(blocked);
    }
  });
  it("opens recessed stair doors hidden behind the rock even when the sill is clear", () => {
    const stairs = HOMES.filter((h) => h.id.includes(" stair "));
    expect(stairs).toHaveLength(142);
    for (const h of stairs) {
      const sh = shapeOf(h);
      if (h.build === "rookery" && !opened(sh)) {
        expect(Math.cos(homeView(h, sh, viewOf(sh, "exterior")).yaw - sh.frame.yaw), h.id).toBeGreaterThan(0);
      }
      if (!["kettle", "carved", "nod", "leaner"].includes(h.build)) continue;
      const z = -(h.back ?? 1.4) + (h.build === "kettle" ? h.wide * 0.035 : -0.75);
      if (toRock(toWorld(sh.frame, [0, 1.2, z]), 5).off < 0.5) expect(opened(sh), h.id).toBe(true);
    }
    const kitchen = shapeOf(stairs.find((h) => h.id === "home:drum-145 stair 6/127")!);
    expect(toRock(toWorld(kitchen.frame, [0, 1.2, 0]), 5).off).toBeGreaterThan(0);
    expect(buried(kitchen)).toBe(true);
  });
  it("opens the rooms when the drawn hatch or gallery facade sits behind rock", () => {
    for (const suffix of ["drum-147/0/f0", "drum-122 stair 1/70", "hesitation/197", "hesitation/128", "hesitation/192", "hesitation/202", "hesitation/99"]) {
      const h = HOMES.find((x) => x.id === "home:" + suffix)!;
      expect(buried(shapeOf(h)), h.id).toBe(true);
    }
  });
  it("leaves a home shut whose door is seen, and opens one no view shows", () => {
    const sh = (id: string) => shapeOf(HOMES.find((x) => x.id === id)!);
    // two of three bell houses stay shut, and a few on the gallery, where most are opened: these doors are before their
    // rock on the page
    const bells = HOMES.filter((h) => h.build === "bell" && h.id.startsWith("home:"));
    expect(bells.filter((h) => !opened(shapeOf(h))).length).toBeGreaterThan(bells.length * 0.6);
    for (const n of [2, 5, 10, 63, 145, 155, 251]) expect(opened(sh(`home:hesitation/${n}`)), `hesitation/${n}`).toBe(false);
    // only its roof was to be seen; the other two have their door round the corner of their rock
    for (const id of ["home:bridge-294/cabin", "home:needle-137 stair 2s/87", "home:needle-116 stair 5s/380"]) {
      expect(buried(sh(id)), id).toBe(false);
      expect(opened(sh(id)), id).toBe(true);
    }
    // a place, a stop, a bone or a great tent is never opened for want of a view; one is for its door, 0.8 deep in rock
    expect(freshViews().opened.every((id) => /^(home|stall):/.test(id))).toBe(true);
    expect(HOMES.filter((h) => !/^(home|stall):/.test(h.id) && opened(shapeOf(h))).map((h) => h.id)).toEqual(["bone:horn lofts"]);
  });
  it("opens a home whose door is in the rock at all, however little", () => {
    // each less than half a unit deep: left shut by the rule as first written
    for (const suffix of ["drum-122/5/15", "drum-166/5/18", "drum-139/5/3", "nod-90/0/7", "drum-145 stair 6/490", "hesitation/79"]) {
      const h = HOMES.find((x) => x.id === "home:" + suffix)!;
      const sh = shapeOf(h);
      const d = sh.doors[0].at;
      const { off } = toRock(toWorld(sh.frame, [d[0], d[1] + 1.2, d[2]]), 5);
      expect(off, h.id).toBeLessThan(0);
      expect(off, h.id).toBeGreaterThan(-0.5);
      expect(buried(sh), h.id).toBe(true);
    }
  });
  it("a tunnel, a roof, an arch and a hull are as big in the rule as they are drawn", () => {
    for (const b of BRIDGES.filter((x) => ["hide", "covered", "arch", "boat"].includes(x.kind))) {
      const k = new Kit();
      bridge(k, b, []);
      let [up, down, side] = [0, 0, 0];
      const n = 400;
      const decks = Array.from({ length: n + 1 }, (_, i) => deck(b, i / n));
      for (const part of k.parts.values())
        for (let i = 0; i < part.pos.length; i += 3) {
          const [x, y, z] = [part.pos[i], part.pos[i + 1], part.pos[i + 2]];
          let [best, at] = [Infinity, 0];
          decks.forEach((d, j) => {
            const q = Math.hypot(d[0] - x, d[2] - z);
            if (q < best) [best, at] = [q, j];
          });
          // the ends stand in the rock they are tied to
          if (at < n * 0.1 || at > n * 0.9) continue;
          // a leaning stone hangs under the deck beside it, so the rule's size there counts too
          const near = [-0.08, 0, 0.08].map((q) => bulk(b, at / n + q));
          const r = { over: Math.max(...near.map((q) => q.over)), under: Math.max(...near.map((q) => q.under)) };
          up = Math.max(up, y - decks[at][1] - r.over);
          down = Math.max(down, decks[at][1] - y - r.under);
          side = Math.max(side, best - bulk(b, at / n).r);
        }
      // nothing drawn stands out more than this past it (planted: the arch as first written, 2.0 too shallow)
      expect(up, `${b.kind} ${b.id} above`).toBeLessThan(0.7);
      expect(down, `${b.kind} ${b.id} below`).toBeLessThan(0.7);
      expect(side, `${b.kind} ${b.id} beside`).toBeLessThan(0.15);
    }
  });
  it("a hollow bone and its spurs, a hide tunnel, a tent's mast and a neighbour's gable stand in the way", () => {
    // each with the view it had, which the rule called clear and the page showed blocked, and the one it has now
    const had: Record<string, [number, number, number] | null> = {
      "home:bridge-294/cabin": [14.8203, 6.16709, 0.42],
      "home:bridge-165/cabin": null,
      "stall:uncle-brack/0": null,
      "stall:vermeil/14": null,
      "stall:whistling-nan/2": [10, -0.77772, 0.22],
      "home:bridge-375/cabin": null,
      "home:nod-88 stair 2/282": [20.2018, 3.68988, 0.22],
      "home:table-161/2/f1": [12.423976018612109, 5.599952261889666, 0.22],
      // a mast right before it, in the last three units of the line
      "stall:farthing/2": [10.5494, -1.39874, 0.22],
      // a mast before the door alone, one column of the nine, or before the rest of the tent
      "stall:ninefold-ida/3": [10.1281, 6.38182, 0.22],
      "stall:cousin/11": [10, -0.2114, 0.22],
      "stall:asa/1": [10, 1.52573, 0.42],
      "stall:cinnabar/2": [10.0449, 3.77303, 0.22],
      "stall:doublechin/1": [11.6353, -1.29607, 0.22],
    };
    for (const [id, f] of Object.entries(had)) {
      const h = HOMES.find((x) => x.id === id)!;
      const sh = shapeOf(h);
      const m = measureOf(h, sh);
      const v = viewOf(sh, "exterior");
      // The old tent camera aimed at its sill. Keep that obstructed view as the negative control.
      const before = f ? { ...v, far: f[0], yaw: f[1], pitch: f[2] } : v;
      if (id === "home:table-161/2/f1") before.aim = [277.77841448106403, 73.78929826702317, -70.70990400669946];
      expect(badness(before, m.wide, m.tall, m.skin, h.id), `${id} before`).toBeGreaterThan(0);
      expect(opened(sh) || badness(homeView(h, sh, v), m.wide, m.tall, m.skin, h.id) === 0, `${id} now`).toBe(true);
    }
    // nor a mast beside the door that stands before the rest of the tent
    const h = HOMES.find((x) => x.id === "stall:farthing/2")!;
    const sh = shapeOf(h);
    const m = measureOf(h, sh);
    expect(badness({ ...viewOf(sh, "exterior"), far: 10.5494, yaw: -1.89874, pitch: 0.22 }, m.wide, m.tall, m.skin, h.id)).toBeGreaterThan(0);
  });
  it("without baked views the same homes are opened, worked out", async () => {
    vi.resetModules();
    vi.doMock("../src/zion/baked-views.json?raw", () => ({ default: "" }));
    const bare = await import("../src/zion/clearview");
    vi.doUnmock("../src/zion/baked-views.json?raw");
    for (const id of ["home:bridge-294/cabin", "home:hesitation/2", "stall:farthing/2", "home:bridge-12/cabin2", "home:bridge-146/cabin2"]) {
      const sh = shapeOf(HOMES.find((x) => x.id === id)!);
      expect(bare.opened(sh), id).toBe(opened(sh));
    }
    expect(bare.opened(shapeOf(HOMES.find((x) => x.id === "home:bridge-294/cabin")!))).toBe(true);
  });
  it("the baked views are a fresh run's", () => {
    const baked = JSON.parse(readFileSync(join(__dirname, "../src/zion/baked-views.json"), "utf8"));
    expect(baked).toEqual(freshViews());
  });
});
