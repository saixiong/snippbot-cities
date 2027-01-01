/**
 * The browser's check of the force field (scripts/check-sky-field.mjs) is only worth something if it can fail. Here each of
 * its measures is shown a picture with the very fault it is for, and pictures of the glass as its own shaders draw it.
 */
import { describe, expect, it } from "vitest";
import { changes, judge, judgeChange, judgeRound, lightOf, measure, type Measured, type Seen } from "../scripts/sky-field-measure.mjs";
import { DESK, lit, looking, PHONE, type Page } from "./sky-glass-light";

const [W, H] = [320, 260];
type Light = (x: number, y: number) => number;
/** A soft glint down the right side, and a sky over a city. */
const glint: Light = (x, y) => {
  const dx = x - (W * 0.86 - ((y - H / 2) / H) ** 2 * 60);
  return 70 * Math.exp(-((dx / 13) ** 2)) + 20 * Math.exp(-((dx / 26) ** 2));
};
const city: Light = (x, y) => (y < H * 0.6 ? 60 + y * 0.12 : 40 + ((Math.floor(x / 9) * 7919 + Math.floor(y / 7) * 104729) % 90));
const picture = (f: Light) => {
  const d = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) d.fill(Math.round(f(x, y)), (y * W + x) * 4, (y * W + x) * 4 + 4);
  return d;
};
/** What is measured with this light on that ground. `later`: how the ground looked the second time. */
const seen = (light: Light, ground = city, later = ground) => measure(picture((x, y) => ground(x, y) + light(x, y)), picture(ground), picture(later), W, H, 5);
/** Four views from each of eight directions, the glint on the right from half of them. */
const views = (x: Measured, more: (v: Seen) => Partial<Seen> = () => ({})): Seen[] =>
  [0, 1, 2, 3].flatMap((k) =>
    Array.from({ length: 8 }, (_, turn) => {
      const v: Seen = { ...x, turn, far: k === 3 ? 340 : 470, down: [0.06, 0.4, 1, 0.15][k], left: turn < 4 ? x.left : 1 - x.left, share: k === 2 ? 8 : x.share };
      return { ...v, ...more(v) };
    }),
  );
const failed = (all: Seen[], o = {}) => judge("now", all, o).filter((x) => !x.ok).map((x) => x.name.slice(4));
const clean = seen(glint);

describe("the check of the force field", () => {
  it("lets a soft glint on one side pass", () => {
    expect(judge("now", views(clean)).filter((x) => !x.ok)).toEqual([]);
    expect(clean.side).toBeCloseTo(0.14, 1);
    expect(clean.left).toBeLessThan(0.01);
  });
  it("finds a fault that is there from one direction only, whichever it is", () => {
    for (let turn = 0; turn < 8; turn++) {
      const from = (more: Partial<Seen>) => failed(views(clean, (v) => (v.turn === turn ? more : {})));
      expect(from({ line: 200 })).toEqual(["no line on it"]);
      expect(from({ edge: 2 })).toEqual(["no edge on it, not even a faint one 24 pixels long"]);
    }
    // and from a single one of the 32
    expect(failed(views(clean, (v) => (v.turn === 3 && v.down === 1 ? { step: 6 } : {})))).toEqual(["no step on it, in no single pixel"]);
  });
  it("finds a line, a hair on the glint, a step, and an edge so faint that no single pixel shows it", () => {
    const [flat, at] = [(x: number, y: number) => glint(x, y) + 6, Math.round(W * 0.3)];
    expect(seen(flat).line).toBeLessThan(2);
    const line = seen((x, y) => flat(x, y) + (x === at ? 9 : 0));
    expect(failed(views(line))).toContain("no line on it");
    expect(line.at.line![0]).toBe(at);
    const hair = seen((x, y) => glint(x, y) + (Math.abs(x - Math.round(W * 0.86)) < 1 && Math.abs(y - H / 2) < 40 ? 25 : 0));
    expect(failed(views(hair))).toContain("the glint itself is soft, no hair of light");
    expect(failed(views(seen((x, y) => glint(x, y) + (x < at ? 8 : 0))))).toContain("no step on it, in no single pixel");
    const faint = seen((x, y) => glint(x, y) + (x < at + y * 0.5 ? 2 : 0));
    expect(faint.step).toBeLessThan(4); // by itself it would be let pass
    expect(failed(views(faint))).toContain("no edge on it, not even a faint one 24 pixels long");
  });
  it("finds a second stripe on the same side, and not a single brighter patch", () => {
    const stripe = seen((x, y) => glint(x, y) + 30 * Math.exp(-(((x - W * 0.55) / 8) ** 2)));
    expect(failed(views(stripe))).toContain("one glint and no second stripe beside it");
    expect(stripe.left).toBeLessThan(0.05); // which side the light is on says nothing of it
    const patch = seen((x, y) => glint(x, y) + 30 * Math.exp(-(((x - W * 0.55) / 8) ** 2) - ((y - 90) / 20) ** 2));
    expect(patch.stripes).toBeLessThan(0.3);
  });
  it("says so when there was nothing to see a line on, or when something moved", () => {
    const rough: Light = (x, y) => 40 + ((x * 7919 + y * 104729) % 60);
    const blind = seen((x, y) => glint(x, y) + (x === 90 ? 40 : 0), rough);
    expect(blind.line).toBe(0);
    expect(failed(views(blind))).toContain("there was smooth ground enough to see a line on, in every view");
    // somebody walks by: that isn't the glass, and is told apart from it
    const walks = seen(glint, city, (x, y) => city(x, y) + (Math.abs(x - 100) < 4 && Math.abs(y - 60) < 12 ? 40 : 0));
    expect(walks.line).toBe(clean.line);
    expect(failed(views(walks))).toContain("nothing moved while the pictures were taken");
  });
  it("takes neither a dark peak beside the glint for its middle, nor a bird in one of the pictures for a line on it", () => {
    // (what the page does with so much light over that ground: the same light shows far more on something dark)
    const shown = (ground: number, by: number) => lightOf.findIndex((v) => v >= lightOf[Math.round(ground)] + by / 400);
    const peak: Light = (x, y) => (x > W - 8 && Math.abs(y - 100) < 14 ? 50 : 170);
    const wide: Light = (x, y) => glint(x, y) + 24;
    const all = measure(picture((x, y) => shown(peak(x, y), wide(x, y))), picture(peak), picture(peak), W, H, 5);
    expect(all.side).toBeGreaterThan(0.05);
    const bird: Light = (x, y) => (Math.abs(x - 100) < 2 && Math.abs(y - 60) < 3 ? 20 : 0);
    const flat: Light = (x, y) => glint(x, y) + 6;
    const [ground, up] = [picture(city), picture((x, y) => city(x, y) + flat(x, y) + bird(x, y))];
    expect(measure(up, ground, ground, W, H, 5).line).toBeGreaterThan(9);
    expect(measure(up, ground, ground, W, H, 5, picture((x, y) => city(x, y) + flat(x, y))).line).toBeLessThan(2);
  });
  it("finds a glint cut off at the side, broken, on both sides, too weak, or milk over the city", () => {
    expect(failed(views(seen((x, y) => glint(x - W * 0.14, y))))).toContain("and all of it is in the picture, not cut off at its side");
    expect(failed(views(seen((x, y) => (Math.abs(y - 120) < 12 ? 0 : glint(x, y)))))).toContain("in one piece");
    expect(failed(views(seen((x, y) => (y > 200 ? 0 : glint(x, y)))))).toContain("it runs down that whole side");
    expect(failed(views(seen((x, y) => glint(x, y) + 0.3 * glint(W - x, y))))).toContain("the light is on one side only");
    expect(failed(views(seen((x, y) => glint(x, y) * 0.08)))).toContain("and it is there, from every direction");
    expect(failed(views(seen((x, y) => glint(x, y) + 9)))).toContain("the city is read through it: hardly brighter");
    // no brighter on the mean, but nothing to tell apart any more
    expect(failed(views(measure(picture((x, y) => 0.7 * city(x, y) + 26 + glint(x, y)), picture(city), picture(city), W, H, 5)))).toContain("the city is read through it: nearly as much to tell apart");
    expect(failed(views(clean, () => ({ left: 0 })))).toEqual(["going round, it changes sides with the light"]);
  });
  it("all the way round it finds the one direction with both sides lit, and a side that never changes", () => {
    const all = Array.from({ length: 144 }, (_, i) => ({ at: (i / 144) * Math.PI * 2, left: i > 20 && i <= 92 ? 1 : 0, sum: 5 }));
    expect(judgeRound("now", all).every((x) => x.ok)).toBe(true);
    expect(changes(all).length).toBe(2);
    expect(judgeRound("now", all.map((x, i) => (i === 21 ? { ...x, left: 0.6 } : x)))[0].ok).toBe(false);
    expect(judgeRound("now", all.map((x) => ({ ...x, left: 1 })))[1].ok).toBe(false);
  });
  it("and it finds a change that comes at once, takes too long, or never ends", () => {
    const over = (long: number, end = 1) => Array.from({ length: 23 }, (_, i) => ({ t: i / 10, left: Math.min(end, Math.max(0, (i / 10 - 0.1) / long)), sum: 5 }));
    const ok = (all: ReturnType<typeof over>) => judgeChange("now", all)[0].ok;
    expect([over(0.9), over(0.01), over(1.9), over(0.9, 0.8), over(0.9, 0)].map(ok)).toEqual([true, false, false, false, false]);
  });
});

/** The glass as its own shaders draw it over a plain ground, a quarter as fine: what the check says of it. */
const drawn = (it_: ReturnType<typeof lit>, page: Page, way: { yaw: number; pitch: number; far: number }, ground: number, fine = 4) => {
  const row = looking(it_, page, way);
  const [w, h] = [Math.floor((page.w - (page.panel ?? 0)) / fine), Math.floor((page.h * 0.8) / fine)];
  const shown = (light: number) => {
    let v = 0;
    while (v < 255 && lightOf[v + 1] <= light) v++;
    return v;
  };
  const [up, down] = [new Uint8ClampedArray(w * h * 4), new Uint8ClampedArray(w * h * 4)];
  for (let y = 0; y < h; y++)
    for (const [x, g] of row(0.18 + ((y + 0.5) / h) * 0.8, fine).slice(0, w).entries()) {
      const i = (y * w + x) * 4;
      down.fill(shown(ground), i, i + 4);
      up.fill(shown(ground + g), i, i + 4);
    }
  return measure(up, down, down, w, h, 12 / fine);
};
describe("the glass, as its own shaders draw it", () => {
  it("is one soft glint on one side, whole and in the picture, by day and at night; planted: the second stripe it once had", () => {
    const old = (text: string) => {
      expect(text).toContain("bell(b,LIGHT)*.15;");
      return text.replace("bell(b,LIGHT)*.15;", "bell(b,LIGHT)*.15+bell(b+.3,HEART*.7)*.08;");
    };
    for (const [small, page, ways] of [[false, DESK, [[470, 0.06], [340, 0.15]]], [true, PHONE, [[620, 0.1], [430, 0.3]]]] as const)
      for (const [far, pitch] of ways)
        for (const [night, yaw] of [[0, 0.8], [1, 3.9]]) {
          const [now, was] = [undefined, old].map((change) => {
            const it_ = lit(small, undefined, change);
            it_.light.night.value = night;
            return drawn(it_, page, { yaw, pitch, far }, night ? 0.012 : 0.15);
          });
          const said = JSON.stringify({ small, far, night, yaw, now: { ...now, rows: 0 }, was: was.stripes });
          expect(now.stripes, said).toBeLessThan(0.2);
          if (!night) expect(was.stripes, said).toBeGreaterThan(0.3); // (at night it is too weak to be seen from near by)
          expect(Math.max(now.left, 1 - now.left), said).toBeGreaterThan(0.98);
          expect(now.rows.filter(Boolean).length / now.rows.length, said).toBeGreaterThan(0.9);
          expect(now.side, said).toBeGreaterThan(0.03);
          expect(now.city, said).toBeLessThan(8);
        }
  });
});
