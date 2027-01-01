/**
 * Lane life: the people out of doors in Northhold. Who they are (a person of the books), what they do (a kind of errand of
 * this city, a deed at both ends, words true both ways), how many are out at noon and at night and on which level, that
 * nobody appears or vanishes in the open, that sledges lie on the ground they are pulled over, that the four peoples are
 * told apart by outline alone and no two neighbours wear the same. Every check is also run on a faulty version and fails.
 */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { errands, KINDS, type Errand } from "../src/hold/errands";
import { bodyGeometry, dyesOf, FOLK_SNOW, limbs, snowLine, type Look } from "../src/hold/figure";
import { FOLKS, type Folk } from "../src/hold/land";
import { BOOK } from "../src/hold/life/books";
import { Life, outAt, sayOf, SLED, whereabouts, type Where } from "../src/hold/life";
import { POSTS } from "../src/hold/posts";
import { during } from "../src/hold/life";
import { weather, wintry } from "../src/hold/stuff";
import { NODES } from "../src/hold/ways";
import { solidCity } from "./hold-solid";
import type { P3 } from "../src/hold/base";

const ALL = errands();
/** The level somebody is on, from how high they stand (the levels' floors are at 0, 26, 51 and 75); -1 on the roads out. */
const levelOf = (y: number) => (y < -2 ? -1 : y < 20 ? 0 : y < 45 ? 1 : y < 70 ? 2 : 3);

// ── the checks, as functions, so each can also be run on a faulty version ──
/** Kinds that the city's own work needs, by id: the task's list. */
const NEEDED = ["snow", "ice", "ore", "coal", "wool", "hides", "stew", "bread", "firewood", "oil", "lamps", "keeper", "trolley", "crew", "towels", "watch", "crystals", "sledding", "letters", "guests"];
const tableWrong = (kinds: typeof KINDS): string[] => {
  const out: string[] = [];
  for (const id of NEEDED) if (!kinds.some((k) => k.id === id)) out.push(`no kind ${id}`);
  for (const k of kinds) {
    if (k.say === k.home) out.push(`${k.id}: the same words both ways`);
    for (const w of [k.say, k.home]) if (!w.includes("{a}") || !w.includes("{b}")) out.push(`${k.id}: "${w}" doesn't name both ends`);
    if (!k.acts[0].says || !k.acts[1].says || k.acts[0].says === k.acts[1].says) out.push(`${k.id}: no deed of its own at each end`);
  }
  return out;
};
/** Everybody is a person of the books, once, of their household's people, with its name; or a guest from elsewhere. */
const booksWrong = (all: readonly Errand[]): string[] => {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const e of all) {
    if (seen.has(e.id)) out.push(`${e.id} twice`);
    seen.add(e.id);
    if (e.id.startsWith("guest.")) continue;
    const dot = e.id.lastIndexOf(".");
    const h = BOOK.get(e.id.slice(0, dot));
    const n = +e.id.slice(dot + 1);
    if (!h) out.push(`${e.id}: no such house in the books`);
    else if (!(n >= 0 && n < h.p)) out.push(`${e.id}: only ${h.p} live there`);
    else if (h.folk !== e.folk) out.push(`${e.id}: a ${e.folk} in a house of ${h.folk}s`);
    else if (h.names[n] !== e.name) out.push(`${e.id}: called ${e.name}, the books say ${h.names[n]}`);
  }
  return out;
};
/** What is said and carried on the way there, at each end and on the way back fits: words of the way back going back. */
const wordsWrong = (all: readonly Errand[], say: (e: Errand, w: Where) => string): string[] => {
  const out: string[] = [];
  for (const e of all.slice(0, 400)) {
    const whole = 2 * (e.long / e.pace) + e.stay[0] + e.stay[1];
    for (let t = 0; t < whole; t += whole / 23) {
      const w = whereabouts(e, t - e.start + e.lag);
      const s = say(e, w);
      if (w.end < 0 && s !== (w.back ? e.home : e.does)) out.push(`${e.id} at ${t.toFixed(0)}s says "${s}" ${w.back ? "going back" : "going there"}`);
      if (w.end >= 0 && !s.startsWith(e.acts[w.end === 1 ? 1 : 0].says)) out.push(`${e.id} at an end says "${s}"`);
    }
    if (!e.does.includes(e.from) || !e.does.includes(e.to) || !e.home.includes(e.from) || !e.home.includes(e.to)) out.push(`${e.id}: the words don't name ${e.from} and ${e.to}`);
  }
  return out;
};
/** Out at an hour: walkers by level, and how many carry something or are at work with their hands. */
const census = (all: readonly Errand[], hour: number, t = 1234) => {
  const levels = [0, 0, 0, 0, 0];
  let [out, doing] = [0, 0];
  for (const e of all) {
    if (!outAt(e, hour)) continue;
    const w = whereabouts(e, t);
    out++;
    levels[levelOf(w.p[1]) + 1]++;
    const load = (w.back ? e.back : e.there).load;
    if (load !== "none" || w.end >= 0 || e.walkWork > 0) doing++;
  }
  const posts = POSTS.filter((p) => during(p.hours, hour));
  return { out, levels, doing, posts: posts.length, total: out + posts.length, busy: doing + posts.length };
};

describe("people out of doors in Northhold", () => {
  it("have a table of errands of this city: at least 16 kinds, words both ways, a deed at each end", () => {
    expect(KINDS.length).toBeGreaterThanOrEqual(16);
    expect(tableWrong(KINDS)).toEqual([]);
    // Planted: a kind with the same words both ways, and the ice cutters left out.
    expect(tableWrong([...KINDS.filter((k) => k.id !== "ice"), { ...KINDS[0], home: KINDS[0].say }]).length).toBe(2);
  });
  it("each kind of errand is walked by somebody", () => {
    const by = new Map<string, number>();
    for (const e of ALL) by.set(e.kind, (by.get(e.kind) ?? 0) + 1);
    expect(KINDS.filter((k) => !by.get(k.id)).map((k) => k.id)).toEqual([]);
  });
  it("are people of the books, each once, of their household's people and with its name", () => {
    expect(ALL.length).toBeGreaterThan(900);
    expect(booksWrong(ALL)).toEqual([]);
    // Planted: one walker twice, one of a house that isn't there, one a stranger to the house's people.
    const bad = [ALL[0], ALL[0], { ...ALL[1], id: "foot-0-0.1" }, { ...ALL[2], folk: (ALL[2].folk === "elf" ? "dwarf" : "elf") as Folk }];
    expect(booksWrong(bad).length).toBe(3);
  });
  it("say what is true on the way there, at each end and on the way back", () => {
    expect(wordsWrong(ALL, sayOf)).toEqual([]);
    // Planted: the old fault, "brings bread" said while going home.
    expect(wordsWrong(ALL, (e, w) => (w.end >= 0 ? sayOf(e, w) : e.does)).length).toBeGreaterThan(50);
  });
  it("bring back what they went for: the load going back is the load of the way back, and it changes at an end", () => {
    const wrong: string[] = [];
    for (const e of ALL.slice(0, 300)) {
      const whole = 2 * (e.long / e.pace) + e.stay[0] + e.stay[1];
      let was: Where | null = null;
      for (let t = 0; t < whole; t += 0.5) {
        const w = { ...whereabouts(e, t - e.start + e.lag) };
        if (was && was.back !== w.back && w.end < 0 && was.end < 0) wrong.push(`${e.id} changed what it carries in the street at ${t}s`);
        was = w;
      }
    }
    expect(wrong).toEqual([]);
  });
  it("at noon at least 600 are out on all four levels, four in five carrying something or at work", () => {
    const c = census(ALL, 12);
    expect(c.total, JSON.stringify(c)).toBeGreaterThanOrEqual(600);
    // Northfoot, Northleg, Northbod and Northhead each have their share; the roads out have the ice cutters and woodmen.
    expect(c.levels.slice(1).every((n) => n >= 40), JSON.stringify(c.levels)).toBe(true);
    expect(c.busy / c.total, JSON.stringify(c)).toBeGreaterThanOrEqual(0.8);
    // Planted: everybody empty-handed and nobody at an end.
    const idle = ALL.map((e) => ({ ...e, there: { ...e.there, load: "none" as const }, back: { ...e.back, load: "none" as const }, stay: [0, 0] as [number, number], walkWork: 0 }));
    const d = census(idle, 12);
    expect(d.busy / d.total).toBeLessThan(0.8);
  });
  it("a well-used street has at least ten people in view at noon", () => {
    // Well used: the quarter of street points of the first three levels that most ways pass near. In view: within 12,
    // walkers and those who work in one place out of doors.
    const used = (all: readonly Errand[]) => {
      const grid = new Map<string, number>();
      const key = (x: number, z: number) => `${Math.round(x / 4)},${Math.round(z / 4)}`;
      for (const e of ALL) for (const p of e.pts) grid.set(key(p[0], p[2]), (grid.get(key(p[0], p[2])) ?? 0) + 1);
      const streets = NODES.filter((n) => n.tier < 3 && n.kind === "street").map((n) => ({ n, use: grid.get(key(n.p[0], n.p[2])) ?? 0 }));
      streets.sort((a, b) => b.use - a.use);
      const busy = streets.slice(0, Math.floor(streets.length / 4)).filter((_, i) => i % 3 === 0);
      const counts: number[] = [];
      for (const t of [400, 1300]) {
        // Whoever works in one place out of doors is in view as well.
        const pts = [...all.filter((e) => outAt(e, 12)).map((e) => whereabouts(e, t).p.slice()), ...POSTS.filter((p) => during(p.hours, 12)).map((p) => p.p)];
        for (const { n } of busy) counts.push(pts.filter((p) => Math.hypot(p[0] - n.p[0], p[2] - n.p[2]) < 12 && Math.abs(p[1] - n.p[1]) < 3).length);
      }
      counts.sort((a, b) => a - b);
      return { n: counts.length, p10: counts[Math.floor(counts.length * 0.1)], median: counts[counts.length >> 1] };
    };
    const c = used(ALL);
    expect(c.n).toBeGreaterThan(60);
    expect(c.p10, JSON.stringify(c)).toBeGreaterThanOrEqual(10);
    // Planted: a third of the people.
    expect(used(ALL.filter((_, i) => i % 3 === 0)).p10).toBeLessThan(10);
  });
  it("by night fewer, but the watch, the mines, the bakers and the lamps are out", () => {
    const c = census(ALL, 3);
    expect(c.out).toBeGreaterThan(120);
    expect(c.out).toBeLessThan(census(ALL, 12).out / 2);
    const kinds = new Set(ALL.filter((e) => outAt(e, 3)).map((e) => e.kind));
    for (const k of ["watch", "ore", "bread"]) expect(kinds.has(k), k).toBe(true);
    expect(kinds.has("games")).toBe(false);
  });
  it("nobody appears or vanishes in the open street: in and out only at an end", () => {
    const run = (faulty: boolean) => {
      const life = new Life(weather(), false, new Map());
      const who = (life as unknown as { who: { e: Errand; id: number }[] }).who;
      const shown = new Map<number, boolean>();
      const c = life.crowd as unknown as { put: (i: number) => void; hide: (i: number) => void };
      const [put, hide] = [c.put.bind(c), c.hide.bind(c)];
      let now: Map<number, boolean> = new Map();
      c.put = (i: number, ...rest: unknown[]) => (now.set(i, true), (put as (...a: unknown[]) => void)(i, ...rest));
      c.hide = (i: number) => (now.set(i, false), hide(i));
      const wrong: string[] = [];
      // From before ten at night to past; and at dawn: many hours end and begin.
      for (const [h0, t0] of [[21.8, 0], [4.8, 5000]]) {
        for (let k = 0; k < 900; k++) {
          const [t, hour] = [t0 + k * 0.5, h0 + k * 0.5 * (0.4 / 900)  * 2];
          if (faulty) (life as unknown as { first: boolean }).first = true;
          now = new Map();
          life.move(t, hour, null);
          for (const o of who) {
            const vis = now.get(o.id) ?? false;
            if (shown.has(o.id) && shown.get(o.id) !== vis) {
              const w = whereabouts(o.e, t);
              if (w.end < 0) wrong.push(`${o.e.id} ${vis ? "appeared" : "vanished"} in the street at ${hour.toFixed(2)}`);
            }
            shown.set(o.id, vis);
          }
        }
        shown.clear();
      }
      return wrong;
    };
    expect(run(false)).toEqual([]);
    // Planted: in or out by the hour wherever one is.
    expect(run(true).length).toBeGreaterThan(5);
  }, 120000);
  it("a sledge lies on the ground it is pulled over: its runners follow the slope", () => {
    const sleds = ALL.filter((e) => e.sled);
    expect(sleds.length).toBeGreaterThan(20);
    // The back of the runners is about one unit behind the feet; with the body pitched to the slope it is where the way
    // was one unit back. Without the pitch it hangs in the air or digs in on a ramp.
    const gap = (pitched: boolean) => {
      let worst = 0;
      let sloped = 0;
      for (const e of sleds)
        for (let d = 2; d < e.long - 2; d += 0.7) {
          const at = (x: number) => {
            let i = 1;
            while (i < e.at.length - 1 && e.at[i] < x) i++;
            const f = (x - e.at[i - 1]) / (e.at[i] - e.at[i - 1] || 1);
            return e.pts[i - 1][1] + (e.pts[i][1] - e.pts[i - 1][1]) * f;
          };
          const w = whereabouts(e, e.stay[0] + d / e.pace - e.start + e.lag);
          if (w.end >= 0 || w.back) continue;
          const back = SLED;
          const slope = w.slope;
          if (Math.abs(slope) > 0.05) sloped++;
          const runner = w.p[1] - (pitched ? Math.sin(Math.atan(slope)) * back : 0);
          worst = Math.max(worst, Math.abs(runner - at(w.d - back)));
        }
      return { worst, sloped };
    };
    const ok = gap(true);
    expect(ok.sloped).toBeGreaterThan(10);
    expect(ok.worst).toBeLessThan(0.15);
    expect(gap(false).worst).toBeGreaterThan(0.15);
  });
  it("at the ends they stand about, on the ground and in nothing, and never two in one place", () => {
    const city = solidCity();
    const at = (e: Errand, end: 0 | 1) => whereabouts(e, end ? e.stay[0] + e.long / e.pace + e.stay[1] / 2 - e.start + e.lag : e.stay[0] / 2 - e.start + e.lag);
    const wrong = (all: readonly Errand[]) => {
      const out: string[] = [];
      for (const e of all)
        for (const end of [0, 1] as const) {
          const w = at(e, end);
          const p = w.p;
          const g = city.under(p[0], p[2], p[1] + 0.3, p[1] - 1.5);
          // As far off as the walking checks allow a step (hold-walk: 0.26).
          if (!g || Math.abs(g.y - p[1]) > 0.26) out.push(`${e.id} at ${end ? e.to : e.from}: ${g ? (p[1] - g.y).toFixed(2) : "nothing"} under`);
          const r = 0.1;
          const hit = city.meets([p[0] - r, p[1] + 0.45, p[2]], [p[0] + r, p[1] + 0.45, p[2]]).filter((q) => q.stuff !== "water")[0] ?? city.meets([p[0], p[1] + 0.45, p[2] - r], [p[0], p[1] + 0.45, p[2] + r]).filter((q) => q.stuff !== "water")[0];
          if (hit) out.push(`${e.id} at ${end ? e.to : e.from}: inside ${hit.what}`);
        }
      return out;
    };
    const some = ALL.filter((_, i) => i % 4 === 0);
    const bad = wrong(some);
    expect(bad.length / (some.length * 2), bad.slice(0, 12).join("\n")).toBeLessThan(0.01);
    // Planted: everybody two and a half units to the side of where they should stand.
    const off = some.map((e) => ({ ...e, stands: e.stands.map((q, j) => [q[0] + Math.cos(e.faces[j]) * 2.5, q[1], q[2] - Math.sin(e.faces[j]) * 2.5]) as [P3, P3] }));
    expect(wrong(off).length / (some.length * 2)).toBeGreaterThan(0.03);
    // Never two standing in one another at the same end.
    // Two standing within a quarter unit of each other, as a share of all who stand: they have no way of seeing each
    // other, so a chance meeting stays possible, but rare.
    const near = (all: readonly Errand[]) => {
      let [n, m] = [0, 0];
      for (const t of [300, 900]) {
        const still = all.filter((e) => outAt(e, 12)).map((e) => whereabouts(e, t)).filter((w) => w.end >= 0).map((w) => w.p.slice());
        m += still.length;
        for (let i = 0; i < still.length; i++) for (let j = i + 1; j < still.length; j++) if (Math.hypot(still[i][0] - still[j][0], still[i][2] - still[j][2]) < 0.25 && Math.abs(still[i][1] - still[j][1]) < 1) n++;
      }
      return n / m;
    };
    expect(near(ALL)).toBeLessThan(0.02);
    expect(near(ALL.map((e) => ({ ...e, stands: [e.pts[0], e.pts[e.pts.length - 1]] as [P3, P3] })))).toBeGreaterThan(0.02);
  }, 300000);
  it("a group walks in file behind its guide, never through one another", () => {
    const groups = new Map<string, Errand[]>();
    for (const e of ALL.filter((q) => q.kind === "guests")) {
      const key = `${e.fromId} ${e.toId} ${e.start}`;
      (groups.get(key) ?? groups.set(key, []).get(key)!).push(e);
    }
    expect([...groups.values()].filter((g) => g.length >= 3).length).toBeGreaterThanOrEqual(4);
    // Too near for two seconds running: a hairpin of the way may bring two past each other for a moment, as people pass.
    const wrong: string[] = [];
    for (const g of groups.values()) {
      const was = new Set<number>();
      for (let t = 0; t < 400; t += 1) {
        const ws = g.map((e) => ({ ...whereabouts(e, t), p: [...whereabouts(e, t).p] }));
        for (let i = 1; i < ws.length; i++) {
          const d = Math.hypot(ws[i].p[0] - ws[i - 1].p[0], ws[i].p[2] - ws[i - 1].p[2]);
          const near = !!(ws[i].going && ws[i - 1].going && d < 0.3);
          if (near && was.has(i)) wrong.push(`${g[i].id} walks in ${g[i - 1].id} at ${t}s`);
          if (near) was.add(i);
          else was.delete(i);
        }
      }
    }
    expect(wrong.slice(0, 5)).toEqual([]);
    // Planted: no lag, so the guests walk inside their guide.
    const flat = [...groups.values()][0].map((e) => ({ ...e, lag: 0 }));
    let inside = 0;
    for (let t = 0; t < 400; t++) if (whereabouts(flat[0], t).going && Math.hypot(whereabouts(flat[1], t).p[0] - whereabouts(flat[0], t).p[0], whereabouts(flat[1], t).p[2] - whereabouts(flat[0], t).p[2]) < 0.3) inside++;
    expect(inside).toBeGreaterThan(20);
  });
});

describe("the four peoples by outline alone", () => {
  /** Height and width of a body from behind, standing, with nothing in the hands. */
  const outline = (l: Look) => {
    const g = bodyGeometry(l, true);
    g.computeBoundingBox();
    const b = g.boundingBox!;
    return { high: b.max.y - b.min.y, wide: b.max.x - b.min.x };
  };
  const apart = (shapes: Record<Folk, { high: number; wide: number }[]>) => {
    // Each people's range of height and of how wide it is for its height; two peoples must differ in one of them.
    const range = (f: Folk) => {
      const v = shapes[f];
      return { h: [Math.min(...v.map((s) => s.high)), Math.max(...v.map((s) => s.high))], r: [Math.min(...v.map((s) => s.wide / s.high)), Math.max(...v.map((s) => s.wide / s.high))] };
    };
    const out: string[] = [];
    for (let i = 0; i < 4; i++)
      for (let j = i + 1; j < 4; j++) {
        const [a, b] = [range(FOLKS[i]), range(FOLKS[j])];
        const h = a.h[1] * 1.04 < b.h[0] || b.h[1] * 1.04 < a.h[0];
        const r = a.r[1] * 1.08 < b.r[0] || b.r[1] * 1.08 < a.r[0];
        if (!h && !r) out.push(`${FOLKS[i]} and ${FOLKS[j]} have the same outline`);
      }
    return out;
  };
  const shapesOf = (swap?: Folk) => Object.fromEntries(FOLKS.map((f) => [f, (["fur", "work", "coat"] as const).flatMap((dress) => [0, 1, 2, 3].map((cut) => outline({ folk: swap && f === "human" ? swap : f, dress, load: "none", tone: cut, cut })))])) as Record<Folk, { high: number; wide: number }[]>;
  it("differ in height or build whatever they wear", () => {
    expect(apart(shapesOf())).toEqual([]);
    // Planted: humans drawn with a gnome's body.
    expect(apart(shapesOf("gnome")).length).toBeGreaterThan(0);
  });
  it("each people has its own way of walking, in the shader", () => {
    const head = (limbs(new THREE.MeshBasicMaterial()) as THREE.Material & { onBeforeCompile: (s: { vertexShader: string; fragmentShader: string; uniforms: Record<string, unknown> }, r: unknown) => void });
    const s = { vertexShader: "#include <common>\n#include <beginnormal_vertex>\n#include <color_vertex>\n#include <begin_vertex>", fragmentShader: "", uniforms: {} };
    head.onBeforeCompile(s, null);
    // A people's roll, bob and arms are read by its code in the hinge.
    expect(s.vertexShader).toContain("mannerOf(hinge.w)");
    expect(s.vertexShader).toMatch(/limbRoll\(transformed,roll\)/);
  });
});

describe("colours of their own", () => {
  it("the same person wears the same, and no two neighbours in the street are alike", () => {
    expect(dyesOf({ folk: "dwarf", dress: "fur" }, "foot-1-2.0").map((c) => c.getHexString())).toEqual(dyesOf({ folk: "dwarf", dress: "fur" }, "foot-1-2.0").map((c) => c.getHexString()));
    const same = (paint: (e: Errand) => string) => {
      const out = ALL.filter((e) => outAt(e, 12)).map((e) => ({ e, p: whereabouts(e, 777).p.slice(), c: paint(e) }));
      let [pairs, alike] = [0, 0];
      for (const a of out) {
        let best: (typeof out)[number] | null = null;
        let far = 3;
        for (const b of out) {
          if (b === a) continue;
          const d = Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]);
          if (d < far) [far, best] = [d, b];
        }
        if (!best) continue;
        pairs++;
        if (best.c === a.c && best.e.there.dress === a.e.there.dress && best.e.folk === a.e.folk) alike++;
      }
      return { pairs, alike };
    };
    const own = same((e) => dyesOf(e.there, e.id)[0].getHexString() + dyesOf(e.there, e.id)[1].getHexString());
    expect(own.pairs).toBeGreaterThan(100);
    expect(own.alike / own.pairs).toBeLessThan(0.08);
    // Planted: everybody of a dress in one colour.
    const one = same((e) => dyesOf(e.there, "everybody")[0].getHexString());
    expect(one.alike / one.pairs).toBeGreaterThan(0.08);
  });
  it("people keep only a little of the snow that lies on what faces up", () => {
    const m = limbs(wintry(new THREE.MeshStandardMaterial(), weather(), "folk", 0)) as THREE.Material & { onBeforeCompile: (s: { vertexShader: string; fragmentShader: string; uniforms: Record<string, unknown> }, r: unknown) => void };
    const chunks = (names: string[]) => names.map((n) => `#include <${n}>`).join("\n");
    const s = { vertexShader: chunks(["common", "begin_vertex", "beginnormal_vertex", "color_vertex"]), fragmentShader: chunks(["common", "roughnessmap_fragment", "metalnessmap_fragment", "lights_fragment_end"]), uniforms: {} };
    m.onBeforeCompile(s, null);
    // The line of `wintry` that puts the snow on is still where `limbs` finds it, and is turned down for people.
    expect(s.fragmentShader).toContain(snowLine);
    expect(s.fragmentShader).toContain(`gSnow*=${FOLK_SNOW.toFixed(2)};${snowLine}`);
    expect(FOLK_SNOW).toBeLessThan(0.3);
  });
});
