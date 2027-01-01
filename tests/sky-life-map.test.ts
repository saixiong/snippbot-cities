/** Not a check: writes the map of what a walker can pass, for looking at (`SKY_LIFE_MAP=1`). */
import { writeFileSync } from "node:fs";
import { it } from "vitest";
import { WIDE } from "../src/sky/folk/errands-floor";
import { BODY_WIDE } from "../src/sky/folk/errands";
import { city } from "./sky-life-city";

it.runIf(process.env.SKY_LIFE_MAP)("writes the map", () => {
  const { ways } = city();
  const out = new Uint8Array(WIDE * WIDE);
  for (let n = 0; n < out.length; n++) {
    const f = ways.taken.floor[n];
    out[n] = Number.isNaN(f) ? 0 : ways.taken.blocked(n) ? 60 : ways.room[n] < BODY_WIDE ? 120 : ways.street[n] ? 255 : 200;
  }
  writeFileSync(process.env.SKY_LIFE_MAP!, out);
}, 600_000);
