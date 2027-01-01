import { writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { it } from "vitest";
import { BODY_WIDE, LOAD_WIDE } from "../src/sky/folk/errands";
import { city } from "./sky-life-city";

it.runIf(process.env.SKY_LIFE_PROBE8)("sizes", () => {
  const { ways, air } = city();
  const q8 = (a: Float32Array) => Uint8Array.from(a, (v) => (Number.isNaN(v) ? 255 : Math.min(254, Math.round(v * 60))));
  const parts: [string, Uint8Array][] = [
    ["bits", new Uint8Array(ways.taken.bits.buffer)],
    ["stand", ways.taken.stand],
    ["floor", new Uint8Array(Uint16Array.from(ways.taken.floor, (v) => (Number.isNaN(v) ? 65535 : Math.round((v + 5) * 1000))).buffer)],
    ["room", q8(ways.room)],
    ["street", ways.street],
    ...air.room.map((r, i): [string, Uint8Array] => [`air${i}`, q8(r)]),
  ];
  let sum = 0;
  for (const [name, a] of parts) {
    const z = gzipSync(a, { level: 9 }).length;
    sum += z;
    console.log(`${name}: ${a.length} raw, ${z} gzipped`);
  }
  for (const need of [BODY_WIDE, LOAD_WIDE]) {
    const n = ways.nets.get(need)!;
    const links = n.links.reduce((s, l) => s + l.length, 0);
    console.log(`net ${need}: ${n.at.length / 2} points, ${links} links`);
  }
  console.log(`total gzipped ${sum}`);
  void writeFileSync;
}, 600_000);
