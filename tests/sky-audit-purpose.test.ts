/**
 * The audit's check that people indoors do something with a purpose (PEOPLE.md 4; finding A14 in AUDIT.md). It asks
 * the rules themselves: a city of seed 7 lived to day 3, and everybody at home in all buildings at 8, 13 and 20.
 * Needs Python 3.12 as `python` (or `PY`).
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PYTHON } from "./python";

const ROOT = join(import.meta.dirname, "..");
const SCRIPT = `
import sys, importlib, json, collections, os
sys.path.insert(0, os.path.join(sys.argv[1], "server"))
import cityrules
cityrules.load(cityrules.PACKAGE)
R = importlib.import_module("cities.skerry"); T = importlib.import_module("cities.skerry_trade")
F = importlib.import_module("cities.skerry_folk"); D = importlib.import_module("cities.skerry_days")
L = importlib.import_module("cities.skerry_life")
c = L.Skerry(os.path.join(sys.argv[2], "s.db"), 7)
out = {}
for h in (8, 13, 20):
    now = c.state()["hour"]
    c.advance((48 + h) - now if (48 + h) > now else 24 + (48 + h) - now)
    s = D.begin(c.state())
    doing = collections.Counter()
    for x in (*R.PLACE, *T.HOUSE):
        for p in F.inside(s, x)["people"]:
            if p.get("here") and not p.get("asleep"):
                doing[p["doing"]] += 1
    out[h] = {"awake": sum(doing.values()), "top": doing.most_common(5)}
# A17: a whole day, hour by hour: who is in all day and never asleep
c.advance(24 - c.state()["hour"] % 24)
seen = collections.Counter(); slept = collections.Counter(); kin = set()
for _ in range(24):
    s = D.begin(c.state())
    for x in (*R.PLACE, *T.HOUSE):
        for p in F.inside(s, x)["people"]:
            if p.get("here"):
                seen[p["id"]] += 1; slept[p["id"]] += bool(p.get("asleep"))
                if p.get("kin"): kin.add(p["id"])
    c.advance(1)
out["day"] = {"in": sum(1 for i in seen if seen[i] >= 20), "never": [i for i in seen if seen[i] >= 20 and not slept[i]]}
c.close()
print(json.dumps(out))
`;
// What says nothing of a purpose: resting, being there, eating all at once.
const IDLE = /^(Has a rest|Rests at home|At home|In the lodgings|Has the hour)/;

const dir = mkdtempSync(join(tmpdir(), "sky-audit-"));
// biome-ignore lint: the answer of the script
let got: Record<string, any> = {};
try {
  got = JSON.parse(execFileSync(PYTHON, ["-c", SCRIPT, ROOT, dir], { encoding: "utf8" }));
} finally {
  rmSync(dir, { recursive: true, force: true });
}

describe("A14: people indoors do something with a purpose", () => {
  for (const h of ["8", "13", "20"])
    it(`at ${h}:00 no one doing is said of more than a fifth of those awake, and at most a quarter do nothing`, () => {
      const { awake, top } = got[h] as { awake: number; top: [string, number][] };
      const idle = top.filter(([d]) => IDLE.test(d)).reduce((a, [, n]) => a + n, 0);
      expect(top[0][1] / awake, `"${top[0][0]}" ${top[0][1]} of ${awake}`).toBeLessThanOrEqual(0.2);
      expect(idle / awake, `idle ${idle} of ${awake}`).toBeLessThanOrEqual(0.25);
    });
});

describe("A17: everybody sleeps some time in a day", () => {
  it("of those who are in all day, at most one in twenty never sleeps (night work is done by turns)", () => {
    const day = (got as Record<string, { in: number; never: string[] }>).day;
    expect(day.never.length / day.in, `${day.never.length} of ${day.in}, e.g. ${day.never.slice(0, 3)}`).toBeLessThanOrEqual(0.05);
  });
});
