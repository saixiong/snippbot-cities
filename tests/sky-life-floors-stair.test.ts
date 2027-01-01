/**
 * A33, the audit's last fault (29 Dec 03:05 and 04:05): in a busy house those inside a stair never got a search,
 * so they stayed hidden. Nobody may stay on a stair longer than 2.5 s a floor and 10 s (the audit's bound), in
 * the eight houses where it was seen, at their hours; the house watched for three minutes after the change, a
 * step and a picture at a time as alone.ts does. Red on 4581dae09 (Windhouse 22->23 kept eight in the stair).
 */
import { execFileSync } from "node:child_process";
import { expect, test } from "vitest";
import { Inside } from "../src/sky/inside";
import { Life } from "../src/sky/life";
import type { SkyTied } from "../src/sky/types";
import { asked, levels, mats } from "./model";
import { PYTHON } from "./python";

const CASES: [string, number][] = [
  ...[["windhouse", 22], ["windhouse", 5], ["the-office-of-misplaced-mornings", 5], ["the-steam-minaret", 5]] as [string, number][],
  ...[["the-hind-tower", 21], ["the-actors-kitchen", 21], ["the-two-pianos", 21], ["the-nightlight", 22], ["the-harbour-light", 22]] as [string, number][],
];
const HOURS = [...new Set(CASES.flatMap(([, h]) => [h, h + 1]))];
const books: Record<string, Record<string, SkyTied[]>> = JSON.parse(
  execFileSync(PYTHON, [`${import.meta.dirname}/../dev/sky-rooms-folk.py`, ...HOURS.map(String)], {
    env: { ...process.env, PYTHONPATH: `${import.meta.dirname}/../server` },
    maxBuffer: 1 << 28,
  }).toString(),
);
const DT = 0.25;

/** The longest anybody is on a stair after the change, and by how much over the bound. */
function longest(id: string, hour: number) {
  const a = { ...asked(id), what: "", now: "", owner: "" };
  Inside.hour = hour;
  const it = new Inside({ ...a, people: books[String(hour)][id] } as never, mats, levels(id));
  while (!it.ready) it.build();
  const life = new Life(it, mats);
  for (let n = 0; n < 40; n++) {
    life.move(DT);
    life.look(99);
  }
  Inside.hour = hour + 1;
  it.seat({ ...a, people: books[String(hour + 1)][id] } as never);
  life.sync();
  const since = new Map<string, number>();
  const over: string[] = [];
  let most = 0;
  for (let n = 0; n < 180 / DT; n++) {
    life.move(DT);
    life.look(99);
    for (const x of life.doing()) {
      if (!x.hidden) {
        since.delete(x.id);
        continue;
      }
      const t0 = since.get(x.id) ?? n * DT;
      since.set(x.id, t0);
      const long = n * DT - t0;
      most = Math.max(most, long);
      const bound = 2.5 * Math.max(1, Math.abs(x.to - x.floor)) + 10;
      if (long > bound && !over.some((o) => o.startsWith(x.id))) over.push(`${x.id} ${x.floor}->${x.to} ${long.toFixed(1)} s`);
    }
  }
  it.destroy();
  return { most, over };
}

test("nobody stays inside a stair longer than 2.5 s a floor and 10 s, where the audit saw it", () => {
  const out: string[] = [];
  for (const [id, hour] of CASES) {
    const { most, over } = longest(id, hour);
    console.log(`${id} ${hour}->${hour + 1}: longest on a stair ${most.toFixed(1)} s${over.length ? `; over: ${over.join(", ")}` : ""}`);
    out.push(...over.map((o) => `${id} ${hour}: ${o}`));
  }
  expect(out).toEqual([]);
}, 1_800_000);
