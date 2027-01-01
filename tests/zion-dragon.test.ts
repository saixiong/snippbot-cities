/**
 * The skeleton is a dragon's (USER_DIRECTION_DRAGON.md, "Checks"). Each check says, in its comment, how it failed on
 * the humanoid Guest of commit 8a8956b26 (the round skull tipped back, the hand, collarbones and arms in `guest.ts`).
 */
import { describe, expect, it } from "vitest";
import { far, type P3 } from "../src/zion/base";
import { BOWL_BOX, bowl, FANGS, HORN_WINDOWS, SEAT, SKULL, toWorld, upright } from "../src/zion/dragon";
import * as guest from "../src/zion/guest";
import { ROCKS } from "../src/zion/plan";
import { hanging, JAW_BONE, JAW_DECK, LIVED, STUCK, topAt, WING_BONE } from "../src/zion/strewn";
import { WALKS } from "../src/zion/ways";

describe("the Guest is a dragon", () => {
  it("has no part called or shaped like a human hand, collarbone, arm or round skull", () => {
    // Failed before: guest.ts exported SHOULDER, ELBOW, WRIST, COLLAR, FINGERS, and rocks "carries the right shoulder".
    const names = Object.keys(guest).join(" ").toLowerCase();
    for (const word of ["shoulder", "elbow", "wrist", "collar", "finger", "tipped"]) expect(names).not.toContain(word);
    for (const k of ROCKS) expect(k.why).not.toMatch(/shoulder|elbow|hand|collar|arm\b/);
    expect(new Set(guest.BONES.map((b) => b.id))).toEqual(new Set(["spine", "rib", "claw"]));
  });
  it("has its skull upside down, longer than wide, set into the spire over a broad area and reaching into the rock", () => {
    // Failed before: the skull was right way up (crown on top), 110 long and about as wide as it was long.
    const [lo, hi] = BOWL_BOX;
    let [minX, maxX, minZ, maxZ] = [Infinity, -Infinity, Infinity, -Infinity];
    for (let x = lo[0]; x < hi[0]; x += 3)
      for (let z = -40; z < 40; z += 3)
        for (let y = -30; y < 12; y += 3)
          if (bowl(x, y, z) < 0) (minX = Math.min(minX, x)), (maxX = Math.max(maxX, x)), (minZ = Math.min(minZ, z)), (maxZ = Math.max(maxZ, z));
    expect(maxX - minX).toBeGreaterThan(110);
    expect(maxX - minX).toBeGreaterThan(1.8 * (maxZ - minZ));
    // Upside down: the crown of the head (up in life) is the lowest part of the bowl, and the bowl opens to the sky.
    // (beside the crack in the crown, which is open: the way in)
    expect(Math.min(...[-2, -1, 0, 1, 2].map((dy) => upright(SEAT.x, -SEAT.deep - 2 + dy, 12)))).toBeLessThan(0.5);
    expect(bowl(SEAT.x, 0, 0)).toBeGreaterThan(0);
    // The fangs stand up round the rim.
    for (const f of FANGS) expect(f.tip[1]).toBeGreaterThan(f.root[1]);
    // Set into the spire: under the crown, over a broad area, the spire's top is higher than the bone's lowest point.
    const spire = ROCKS.find((k) => k.why === "carries the Skull")!;
    const top = spire.bodies[spire.crown];
    let inRock = 0;
    for (let x = -20; x <= 20; x += 5)
      for (let z = -20; z <= 20; z += 5) {
        const w = toWorld([SEAT.x + x, 0, z], SKULL);
        const crown = topAt(top, w[0], w[2]);
        if (crown > SKULL.at[1] + SEAT.deep + 2) inRock++;
      }
    expect(inRock).toBeGreaterThanOrEqual(25);
  });
  it("has bone bridges each on two bearings, where people walk on at the height of the crowns at both ends", () => {
    // Failed before: the Collarbone ran from the crown under the chin to a shoulder of bone, not rock to rock. And on
    // ff352aec5 (audit A3) the boards lay 6.0 (wing) and 5.1 (jaw) over the crowns with no way up: this test measured
    // the bone's axis, not where people walk.
    const walkAt = (s: typeof WING_BONE, end: 0 | 1) => (end ? s.b : s.a)[1] + s.walk[end];
    for (const s of [WING_BONE, JAW_BONE]) {
      expect(s.rocks[0]).not.toEqual(s.rocks[1]);
      expect(Math.abs(walkAt(s, 0) - walkAt(s, 1))).toBeLessThan(2);
      for (const [i, id] of [[0, s.rocks[0]], [1, s.rocks[1]]] as const) {
        const end = i ? s.b : s.a;
        const k = ROCKS.find((r) => r.id === id)!;
        const c = k.bodies[k.crown];
        const over = walkAt(s, i) - topAt(c, end[0], end[2]);
        // One steps from the crown onto the boards: they lie a little over it.
        expect(over).toBeGreaterThan(0.2);
        expect(over).toBeLessThan(1.2);
        // The bone's end lies in a seat carved in the crown: no deeper than its own thickness.
        expect(end[1] - topAt(c, end[0], end[2])).toBeGreaterThan(-s.r * 1.4);
      }
    }
    // The walk lines of the two bridges (ways.ts) agree with the bones: their first and last points.
    const wing = WALKS.find((w) => w.kind === "wing bone")!;
    expect(Math.abs(wing.pts[0][1] - walkAt(WING_BONE, 0))).toBeLessThan(0.3);
    // The jaw's planks run on to both crowns: the first and the last end over the crown, a little above it (audit A3:
    // they ended 12 short of drum-16's crown).
    for (const [p, id] of [[JAW_DECK.planks[0].a, JAW_BONE.rocks[0]], [JAW_DECK.planks[JAW_DECK.planks.length - 1].b, JAW_BONE.rocks[1]]] as const) {
      const k = ROCKS.find((r) => r.id === id)!;
      const over = p[1] - topAt(k.bodies[k.crown], p[0], p[2]);
      expect(over, `jaw plank end at ${id}`).toBeGreaterThan(0);
      expect(over, `jaw plank end at ${id}`).toBeLessThan(1.4);
    }
    // As it was on ff352aec5: the axis r × 0.55 over the crown, the boards r × 0.97 + 0.25 over that.
    const old = WING_BONE.r * 0.55 + WING_BONE.r * 0.97 + 0.25;
    expect(old).toBeGreaterThan(1.2);
    expect(far(WING_BONE.a, WING_BONE.b)).toBeGreaterThan(80);
  });
  it("has hollow bones with at least two openings on each long side and a door", () => {
    // Failed before: no bone had a window.
    for (const l of LIVED) {
      expect(l.doors.length).toBeGreaterThanOrEqual(1);
      const mid = l.pts[Math.floor(l.pts.length / 2)];
      const d: P3 = [l.pts[l.pts.length - 1][0] - l.pts[0][0], 0, l.pts[l.pts.length - 1][2] - l.pts[0][2]];
      const side = (w: P3) => Math.sign((w[0] - mid[0]) * -d[2] + (w[2] - mid[2]) * d[0]);
      const ws = l.windows.map((w) => side(w.at));
      expect(ws.filter((s) => s > 0).length).toBeGreaterThanOrEqual(2);
      expect(ws.filter((s) => s < 0).length).toBeGreaterThanOrEqual(2);
    }
    expect(HORN_WINDOWS.length).toBeGreaterThanOrEqual(4);
  });
  it("lets nothing on the jaw bridge hang in the air: planks on beams, beams on the bones", () => {
    expect(JAW_DECK.planks.length).toBeGreaterThan(5);
    expect(hanging(JAW_DECK)).toEqual([]);
    // As it was drawn before (a4682c4c9): planks on the middle line between two thin jaw rods 17 apart, nothing under them.
    const s = JAW_BONE;
    const side: P3 = [-(s.b[2] - s.a[2]), 0, s.b[0] - s.a[0]];
    const l = Math.hypot(side[0], side[2]);
    const at = (t: number, k: number): P3 => [s.a[0] + (s.b[0] - s.a[0]) * t + (side[0] / l) * k * 17 * (1 - t) ** 1.3, s.a[1] + s.r * 1.25, s.a[2] + (s.b[2] - s.a[2]) * t + (side[2] / l) * k * 17 * (1 - t) ** 1.3];
    const before = {
      edges: [1, -1].map((k) => Array.from({ length: 17 }, (_, i) => at(i / 16, k))),
      beams: [] as [P3, P3][],
      planks: Array.from({ length: 14 }, (_, i) => ({ a: at((i + 1) / 16, 0), b: at((i + 2) / 16, 0), wide: 2.6 })),
      posts: [],
    };
    expect(hanging(before).length).toBeGreaterThan(0);
  });
  it("ends no bone in one flat face: points, rounded knobs, or open broken ends with the wall showing", () => {
    // Before (a4682c4c9) loose ribs, knuckles and tail bones ended in a flat cut, and the records had no end at all.
    for (const s of STUCK) {
      expect(["point", "knob"]).toContain(s.end);
      if (s.end === "point") expect(s.r[s.r.length - 1]).toBeLessThan(0.3 * Math.max(...s.r));
    }
    for (const l of LIVED) {
      expect(l.ends).toBe("open");
      expect(l.wall).toBeGreaterThan(0.5);
    }
    for (const s of [WING_BONE, JAW_BONE]) expect(s.ends).toBe("knob");
  });
  it("has loose bones with between a third and nine tenths of their length in rock", () => {
    // Failed before: there were none.
    expect(STUCK.length).toBeGreaterThanOrEqual(40);
    for (const s of STUCK) {
      expect(s.inRock).toBeGreaterThanOrEqual(1 / 3);
      expect(s.inRock).toBeLessThanOrEqual(0.9);
    }
  });
});
