/**
 * The city must be laid out the same in the tests (Node) as in the browser people see. Node's and Chromium's V8 differ
 * in the last bit of Math.sin, Math.cos and Math.tanh about one time in thirty (measured 27 Dec), and that once moved
 * rocks from the 115th on and cut an eggline leg in the browser only. So the numbers of Zionnel use base.ts's own sin
 * and cos, made of + − × ÷ only. (Shaders run on the graphics card and decide nothing about the layout.) The layouts
 * were compared with dev/zion-print.ts and dev/zion-print.html: same skins, rocks, runs and bridge count.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { cos, sin } from "../src/zion/base";

const DIR = join(__dirname, "../src/zion");
describe("zionnel is laid out the same in every engine", () => {
  it("uses no engine-dependent trigonometry in what decides the layout", () => {
    // (desk.ts is the drawing under the one interface: it decides where the eye stands, and nothing of the city)
    for (const f of readdirSync(DIR).filter((f) => f.endsWith(".ts") && f !== "desk.ts")) {
      // Code only: strings of shader code may say sin( as they like.
      const code = readFileSync(join(DIR, f), "utf8").replace(/`[^`]*`/g, "``");
      expect(code.match(/Math\.(sin|cos|tan|tanh|sinh|cosh)\(/g) ?? [], f).toEqual([]);
    }
  });
  it("has a sine and cosine as exact as the engine's", () => {
    let most = 0;
    for (let i = 0; i < 50000; i++) {
      const x = (i - 25000) * 0.0917;
      most = Math.max(most, Math.abs(sin(x) - Math.sin(x)), Math.abs(cos(x) - Math.cos(x)));
    }
    expect(most).toBeLessThan(1e-15);
  });
});
