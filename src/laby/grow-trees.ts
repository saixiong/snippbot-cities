/** The builders of the parts a worker grows (grow-worker.ts): the valley's ground and Anwe, and the Elders and the caps.
 * Only these and what they need are loaded there, not the homes, glim, places and the rest (grown.ts). */
import { greatCaps, lesserCaps } from "./caps";
import { ground } from "./ground";
import { hourWays } from "./roads";
import type { Build } from "./grown-base";
import { anwe, elders } from "./tree";

export const buildTrees: Build = (part, { g, hours, leaves, lamps, step }) => {
  if (part === "ground") {
    // the valley's ground and Anwe: the two come first in world.ts's order
    ground(g, leaves);
    step("ground");
    anwe(g, leaves);
    step("anwe");
  } else if (part === "trees") {
    elders(g, leaves);
    step("elders");
    // the caps come next in world.ts's order; the hours' ways have a Grow of their own and are the first to put lamps
    greatCaps(g);
    step("greatCaps");
    lesserCaps(g);
    step("lesserCaps");
    hourWays(hours, lamps);
    step("hourWays");
  } else throw new Error(`grow-trees.ts grows the ground and the trees, not ${part}`);
  return undefined;
};
