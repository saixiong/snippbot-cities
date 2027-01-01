/** A short account of the plan, the same wherever it is made: for finding out whether Node and a browser agree. */
import { ROCKS, SKINS } from "./plan";
import { BRIDGES, RUNS } from "./ropes";

export const fingerprint = () => {
  const r = (v: number) => v.toFixed(3);
  return {
    skins: SKINS.map((s) => `${s.id}@${r(s.x)},${r(s.z)}`),
    rocks: ROCKS.map((k) => `${k.id}@${r(k.x)},${r(k.z)}:${r(k.top)}:${k.bodies.length}`),
    bridges: BRIDGES.length,
    runs: RUNS.map((x) => `${x.from}>${x.to}`),
  };
};
