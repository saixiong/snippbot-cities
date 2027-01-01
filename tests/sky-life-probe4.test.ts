import { writeFileSync } from "node:fs";
import { it } from "vitest";
import { BODY_WIDE } from "../src/sky/folk/errands";
import { city } from "./sky-life-city";

it.runIf(process.env.SKY_LIFE_PROBE4)("net parts", () => {
  const { ways } = city();
  const net = ways.nets.get(BODY_WIDE)!;
  const many = net.at.length / 2;
  const part = new Int32Array(many).fill(-1);
  const sizes: number[] = [];
  for (let s = 0; s < many; s++) {
    if (part[s] >= 0) continue;
    const id = sizes.length;
    const list = [s];
    part[s] = id;
    for (let i = 0; i < list.length; i++)
      for (const { to } of net.links[list[i]]) if (part[to] < 0) { part[to] = id; list.push(to); }
    sizes.push(list.length);
  }
  const order = sizes.map((n, i) => [n, i]).sort((a, b) => b[0] - a[0]);
  console.log(`net: ${many} points, ${sizes.length} parts, biggest ${order.slice(0, 8).map((x) => x[0]).join(" ")}`);
  const rows = Array.from({ length: many }, (_, i) => `${net.at[i * 2].toFixed(1)},${net.at[i * 2 + 1].toFixed(1)},${order.findIndex((o) => o[1] === part[i])}`);
  writeFileSync(process.env.SKY_LIFE_PROBE4!, rows.join("\n"));
}, 600_000);
