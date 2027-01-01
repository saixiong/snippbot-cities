/**
 * The bodies of High Skerry's three peoples (PEOPLE.md 1): told apart by outline, each with its own gait, feet
 * that don't slide, no twins, and the nineteen each of their own people and look. Each check was run once against
 * a planted fault (run/high-skerry/lead/plant.txt says which and what it found).
 */
import { describe, expect, it } from "vitest";
import { buildOf, heightOf, HEEL, legOf, poseOf, STEPS, strideOf, walkOf, flyOf, hangOf, type Build } from "../src/sky/folk/body";
import { lookOf } from "../src/sky/folk/look";
import { NINETEEN } from "../src/sky/folk/look-nineteen";
import { HEIGHT, PEOPLES, type People } from "../src/sky/folk/types";

const near = (a: number, b: number, d: number) => Math.abs(a - b) <= d;

describe("three peoples by outline", () => {
  it("an elf is about a head taller than a human, a fairy less than half", () => {
    const h = Object.fromEntries(PEOPLES.map((p) => [p, heightOf(buildOf(p))])) as Record<People, number>;
    expect(h.elf / h.human).toBeGreaterThan(1.15);
    expect(h.elf / h.human).toBeLessThan(1.25);
    expect(h.fairy / h.human).toBeLessThan(0.5);
    for (const p of PEOPLES) expect(near(h[p], HEIGHT[p], 0.04), `${p} ${h[p]} vs ${HEIGHT[p]}`).toBe(true);
  });
  it("elves are slender: narrower shoulders and a smaller head for their height than humans", () => {
    const e = buildOf("elf");
    const m = buildOf("human");
    expect(e.wide / heightOf(e)).toBeLessThan(m.wide / heightOf(m));
    expect(e.head[1] / heightOf(e)).toBeLessThan(m.head[1] / heightOf(m));
    // and a fairy's head is big for its body
    const f = buildOf("fairy");
    expect(f.head[1] / heightOf(f)).toBeGreaterThan(m.head[1] / heightOf(m));
  });
});

describe("each people walks its own way", () => {
  it("elves long and slow and even, humans quick, fairies short and light", () => {
    const rate = (p: People) => STEPS[p].pace / STEPS[p].stride; // strides a second
    expect(STEPS.elf.stride / legOf(buildOf("elf"))).toBeGreaterThan(STEPS.human.stride / legOf(buildOf("human")));
    expect(rate("elf")).toBeLessThan(rate("human"));
    expect(rate("fairy")).toBeGreaterThan(rate("human"));
    expect(STEPS.elf.bob).toBeLessThan(STEPS.human.bob);
    expect(STEPS.elf.arms).toBeLessThan(STEPS.human.arms);
  });
  it("a foot on the floor doesn't slide: its point on the floor stays put while the body goes on", () => {
    for (const p of PEOPLES) {
      const b = buildOf(p);
      const stride = strideOf(b);
      let worst = 0;
      // The body goes forward `stride` a cycle; a foot's floor point, out in the world, must stand still.
      const floorPoint = (c: number, i: 0 | 1) => {
        const pose = walkOf(b, c, { stride });
        const tip = pose.tip[i];
        // The point of the foot it rolls over (toe when the heel is up, heel when the toes are), as rolled() has it.
        const out = tip > 0 ? b.foot * (1 - HEEL) : -b.foot * HEEL;
        const pivot = pose.feet[i][0] + out * Math.cos(tip) - b.ankle * Math.sin(tip);
        return { x: pivot + c * stride, toe: tip > 0, down: pose.feet[i][2] <= b.ankle * 1.6 + Math.abs(Math.sin(tip)) * b.foot };
      };
      for (let c = 0.02; c < 0.98; c += 0.01) {
        const a = floorPoint(c, 0);
        const n = floorPoint(c + 0.01, 0);
        const duty = STEPS[p].duty;
        // When the weight goes from the heel to the toe the point it rolls over changes: that is no slide.
        if (c > 0.03 && c + 0.01 < duty - 0.03 && a.down && n.down && a.toe === n.toe) worst = Math.max(worst, Math.abs(n.x - a.x));
      }
      expect(worst, `${p}: the floor point moves ${worst.toFixed(4)} in a hundredth of a cycle`).toBeLessThan(stride * 0.0003);
    }
  });
  it("legs keep their length while walking", () => {
    for (const p of PEOPLES) {
      const b: Build = buildOf(p);
      for (let c = 0; c < 1; c += 0.05) {
        const pose = walkOf(b, c);
        for (const i of [0, 1] as const) {
          const hip = [pose.hip[0], pose.hip[1] + (i ? 1 : -1) * b.hips, pose.hip[2]];
          const d = Math.hypot(pose.feet[i][0] - hip[0], pose.feet[i][1] - hip[1], pose.feet[i][2] - hip[2]);
          expect(d).toBeLessThanOrEqual(legOf(b) * 1.001);
        }
      }
    }
  });
});

describe("a fairy flies", () => {
  it("in the air the toes hang over the floor under it and the wings are spread and beat", () => {
    const b = buildOf("fairy");
    const beats = new Set<number>();
    for (let t = 0; t < 1; t += 0.013) {
      const p = flyOf(b, t, { speed: 0 });
      expect(Math.min(p.feet[0][2], p.feet[1][2])).toBeGreaterThan(0);
      expect(p.hip[2]).toBeGreaterThan(hangOf(b) * 0.9);
      expect(p.spread).toBe(1);
      beats.add(Math.round(p.beat * 10));
    }
    expect(beats.size).toBeGreaterThan(8);
  });
  it("seated at a seat as high as the knee, the soles are on the floor", () => {
    for (const p of PEOPLES) {
      const b = buildOf(p);
      const pose = poseOf(b, "eat", 1, { seat: b.shin + b.ankle });
      expect(Math.min(pose.feet[0][2], pose.feet[1][2])).toBeLessThan(b.ankle * 1.3);
    }
  });
});

describe("hundreds who all differ", () => {
  it("forty of a people: forty looks", () => {
    for (const people of PEOPLES) {
      const signs = new Set(
        Array.from({ length: 40 }, (_, i) => {
          const l = lookOf({ id: `${people} ${i}`, people });
          return [l.skin.getHexString(), l.hair.getHexString(), l.coat.getHexString(), l.tall.toFixed(3), l.bits.length].join();
        }),
      );
      expect(signs.size, people).toBe(40);
    }
  });
  it("a look is the same for the same id, and changes with the people the books say", () => {
    expect(lookOf({ id: "kin.teapot.1" }).seed).toBe(lookOf({ id: "kin.teapot.1" }).seed);
    expect(lookOf({ id: "x", people: "elf" }).folk).toBe("elf");
    expect(lookOf({ id: "x", people: "fairy" }).wings).not.toBeNull();
    expect(lookOf({ id: "x", people: "human" }).wings).toBeNull();
  });
  it("what the books say of the build and the age is drawn: a stout man is wider than a slight one", () => {
    const stout = lookOf({ id: "a", people: "human", build: "stout", sex: "m", life: "grown" });
    const slight = lookOf({ id: "a", people: "human", build: "slight", sex: "m", life: "grown" });
    expect(stout.build.belly[0]).toBeGreaterThan(slight.build.belly[0] * 1.3);
    expect(lookOf({ id: "b", people: "human", life: "child" }).tall).toBeLessThan(0.8);
  });
});

describe("the nineteen", () => {
  it("each is dressed by hand, and no two of them look alike", () => {
    const ids = Object.keys(NINETEEN);
    expect(ids.length).toBe(19);
    const signs = new Set(ids.map((id) => {
      const l = lookOf({ id });
      // what one knows somebody by from the street: coat, hair and second colour
      return [l.coat.getHexString(), l.hair.getHexString(), l.bits[3]?.col.getHexString()].join();
    }));
    expect(signs.size).toBe(19);
  });
});

describe("hands that mean something (PEOPLE.md 5; audit A28, A29)", () => {
  it("nobody stands with a hand straight over the head but to catch or take something from above", () => {
    const up = new Set(["catch", "hand_up"]);
    const STANDS = ["stand", "idle", "talk", "laugh", "wave", "point", "give", "take", "peer", "admire", "hawk", "argue", "listen", "bow", "teach", "look_up", "knock", "clap", "sing"] as const;
    const over: string[] = [];
    for (const p of PEOPLES)
      for (const act of STANDS) {
        if (up.has(act)) continue;
        const b = buildOf(p);
        for (const t of [0.3, 1.1, 2.7, 4.2]) {
          const pose = poseOf(b, act, t);
          const top = pose.head[2] + b.head[1] * 0.5;
          if (pose.hands.some((h) => h[2] > top)) over.push(`${p} ${act} ${t}`);
        }
      }
    expect(over).toEqual([]);
  });
  it("one who points keeps the other hand, which holds what they carry, low before the hip", () => {
    for (const p of PEOPLES) {
      const b = buildOf(p);
      const pose = poseOf(b, "point", 1);
      // The right hand holds a letter or a scroll: below the chest, not up at the face.
      expect(pose.hands[1][2], p).toBeLessThan(pose.chest[2] - b.spine * 0.2);
      expect(pose.hands[0][2], p).toBeGreaterThan(pose.chest[2] - b.spine * 0.3);
    }
  });
});

describe("what is held keeps its colours (seen 13:00: barrows, crates and boxes drawn white)", () => {
  it("no thing in the hands is all white, and one made of parts shows more than one colour", async () => {
    const { PROP_PARTS } = await import("../src/sky/figure");
    const white: string[] = [];
    const flat: string[] = [];
    for (const [name, make] of Object.entries(PROP_PARTS)) {
      const c = make().getAttribute("color");
      const seen = new Set<string>();
      for (let i = 0; i < c.count; i++) seen.add([c.getX(i), c.getY(i), c.getZ(i)].map((x) => x.toFixed(2)).join());
      if (seen.size === 1 && seen.has("1.00,1.00,1.00")) white.push(name);
      if (["barrow", "box", "basket", "lantern", "bag", "bucket", "parcel"].includes(name) && seen.size < 2) flat.push(name);
    }
    expect(white).toEqual([]);
    expect(flat).toEqual([]);
  });
});
