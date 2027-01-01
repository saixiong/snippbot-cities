import { it } from "vitest";
import { pack, prepare, type Walker } from "../src/sky/folk/errands";
import { slideFaults } from "./sky-life-checks";

it.runIf(process.env.SKY_LIFE_PROBE5)("a straight walk", () => {
  const out: string[] = [];
  for (const people of ["elf", "human"] as const)
    for (const speed of [0.7, 0.85, 1.0]) {
      const pts = pack(Array.from({ length: 21 }, (_, i) => [i * 2, 0, 5]));
      const gone = Float32Array.from({ length: 21 }, (_, i) => i * 2);
      const w: Walker = prepare({
        id: `probe ${people} ${speed}`, book: `p${people}${speed}`, people, child: false, kind: "probe", code: "probe",
        say: "", home: "", ends: [{ id: "a", kind: "spot", x: 0, z: 0, look: [0, 1] }, { id: "b", kind: "spot", x: 40, z: 0, look: [40, 1] }],
        pts, gone, long: 40, steps: [{ go: false, s: 0, secs: 4, act: "wait", prop: null, face: 0 }, { go: true, a: 0, b: 40, secs: 40 / speed, prop: null }, { go: false, s: 40, secs: 4, act: "wait", prop: null, face: 0 }, { go: true, a: 40, b: 0, secs: 40 / speed, prop: null }],
        round: 8 + 80 / speed, phase: 0, lag: 0, side: 0, speed, lead: "x", flies: false,
      });
      out.push(...slideFaults([w]), `${people} ${speed}: ${slideFaults([w]).length ? "slides" : "ok"}`);
    }
  console.log(out.join("\n"));
}, 600_000);
