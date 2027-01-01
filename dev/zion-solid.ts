/** `node dev/zion-tell.mjs dev/zion-solid.ts`: banded sampling of `solid` against a full one, on the skull. */
import { BOWL_BOX, bowl } from "../src/zion/dragon";
import { solid } from "../src/zion/mesh";

export default () => {
  const step = 1.15;
  let t = performance.now();
  const a = solid(bowl, BOWL_BOX[0], BOWL_BOX[1], step, true, 3, false);
  console.log(`full ${Math.round(performance.now() - t)} ms, ${a.getAttribute("position").count} verts`);
  const pa = a.getAttribute("position").array;
  for (const band of [3, 1.5, 1.0, 0.75]) {
    t = performance.now();
    const b = solid(bowl, BOWL_BOX[0], BOWL_BOX[1], step, false, band, false);
    const tb = performance.now() - t;
    const pb = b.getAttribute("position").array;
    let most = pa.length === pb.length ? 0 : Infinity;
    if (pa.length === pb.length) for (let i = 0; i < pa.length; i++) most = Math.max(most, Math.abs(pa[i] - pb[i]));
    console.log(`band ${band}: ${Math.round(tb)} ms, ${pb.length / 3} verts, same ${pa.length === pb.length && most < 1e-4}, most apart ${most}`);
  }
};
