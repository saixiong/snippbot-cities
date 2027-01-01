/**
 * The audit's checks of the books' day (`dev/high-skerry.day.json`, written by server/high_skerry_day.py from the
 * rules) against PEOPLE.md and against what the street can draw (`folk/errands-kinds.ts`). Findings A8 to A11 in
 * high-skerry-files/lanes/AUDIT.md.
 */
import { describe, expect, it } from "vitest";
import day from "../dev/high-skerry.day.json";
import { KINDS } from "../src/sky/folk/errands-kinds";

type Row = [string, string, string, string, string];
interface Hour {
  hour: number;
  kinds: Record<string, { go: string; back: string; out: string; home: string }>;
  out: Row[];
  who: Record<string, [string, string, string, string, string, number]>;
}
const HOURS = (day as unknown as { hours: Hour[] }).hours;
const at = (h: number) => HOURS.find((x) => x.hour === h)!;

describe("A8: the streets are not empty in the morning and the evening", () => {
  // PEOPLE.md 6: thinner at night. 8 and 20 o'clock are not night: at least a quarter of noon's crowd.
  it("from 8 to 20 o'clock at least a quarter as many are out as at noon", () => {
    const noon = at(12).out.length;
    const thin = HOURS.filter((h) => h.hour >= 8 && h.hour <= 20 && h.out.length < noon / 4).map(
      (h) => `${h.hour}:00 ${h.out.length}`,
    );
    expect(thin, `noon ${noon}`).toEqual([]);
  });
  it("at noon at least 600 out, 150 of them fairies", () => {
    const rows = at(12).out;
    expect(rows.length).toBeGreaterThanOrEqual(600);
    expect(rows.filter((r) => r[4] === "fairy").length).toBeGreaterThanOrEqual(150);
  });
});

describe("A9: what is said of somebody is true of them", () => {
  it("only fairies fly", () => {
    const wrong = new Set<string>();
    for (const h of HOURS)
      for (const r of h.out) {
        const k = h.kinds[r[3]];
        if (r[4] !== "fairy" && /\bfl(y|ies|ew)\b/i.test(`${k.go} ${k.back}`)) wrong.add(`${r[3]} ${r[4]} ${h.who[r[0]]?.[4]}`);
      }
    expect([...wrong]).toEqual([]);
  });
});

describe("A10: every errand of the books can be drawn in the street", () => {
  const codes = new Set(KINDS.flatMap((k) => k.codes));
  it("each kind the books send somebody out on has a kind in the street's table", () => {
    const missing = new Map<string, number>();
    for (const h of HOURS)
      // the nineteen named citizens (`citizen`) are drawn by the page itself, not by the street's table
      for (const r of h.out) if (r[3] !== "citizen" && !codes.has(r[3])) missing.set(r[3], (missing.get(r[3]) ?? 0) + 1);
    expect([...missing].map(([k, n]) => `${k} ${n}`)).toEqual([]);
  });
  it("and of the street's kinds, each people's own work is among them", () => {
    for (const h of [9, 13, 16]) {
      const rows = at(h).out;
      const drawn = rows.filter((r) => KINDS.some((k) => k.codes.includes(r[3]) && k.folk.includes(r[4] as never)));
      expect(drawn.length / rows.length, `${h}:00`).toBeGreaterThan(0.95);
    }
  });
});

describe("A11: what goes out comes home", () => {
  it("whoever goes out with something comes back with something", () => {
    const lost = new Set<string>();
    for (const h of HOURS) for (const [k, v] of Object.entries(h.kinds)) if (v.out && !v.home) lost.add(`${k}: ${v.out}`);
    expect([...lost]).toEqual([]);
  });
});

describe("A18: the streets are not one errand over and over", () => {
  it("from 10 to 16 o'clock no one kind of errand is more than a quarter of those out", () => {
    const most = HOURS.filter((h) => h.hour >= 10 && h.hour <= 16).flatMap((h) => {
      const n = new Map<string, number>();
      for (const r of h.out) n.set(r[3], (n.get(r[3]) ?? 0) + 1);
      return [...n].filter(([, c]) => c > h.out.length / 4).map(([k, c]) => `${h.hour}:00 ${k} ${c} of ${h.out.length}`);
    });
    expect(most).toEqual([]);
  });
  it("nobody pulls a handcart who is less than half a human high", () => {
    const fairies = HOURS.reduce((a, h) => a + h.out.filter((r) => r[3] === "cart" && r[4] === "fairy").length, 0);
    expect(fairies).toBe(0);
  });
});
