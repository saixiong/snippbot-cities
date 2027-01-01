/**
 * The city grown in parts, side by side (FINISH 5, the first picture): each part is grown by itself, in a worker on the
 * page (grow-worker.ts), and sent back as plain arrays; world.ts takes the parts in the order it grows them itself, so
 * that the chunks, the leaves' tufts and the lamps come out exactly as when one thread grows it all (dev/laby-grown.ts
 * and tests/laby-grown.test.ts compare them). The builders share nothing but what they write: Grow chunks, tufts and
 * lamps; what they keep in their modules (RAILED, TALL, RAILS) is read only by the checks, which grow in one thread.
 */
import { airships } from "./airships";
import { decks } from "./decks";
import { homes } from "./dwell";
import { supper } from "./green/supper";
import { buildTrees } from "./grow-trees";
import { type Build, growWith } from "./grown-base";
import { hollows } from "./hollow-grown";
import { laugh } from "./laugh";
import { market } from "./life/market";
import { places } from "./places";
import { roads } from "./roads";
import { detail } from "./skin";
import { swings } from "./swings-grown";
import { vines } from "./vines";

export * from "./grown-base";
/** every part's builders, in world.ts's order */
const buildAll: Build = (part, k) => {
  const { g, fine, leaves, lamps, step } = k;
  if (part === "ground" || part === "trees") return buildTrees(part, k);
  if (part === "roads") {
    roads(g, fine, leaves);
    // the hollow limbs and roots some of them run through
    hollows(g, fine, leaves, lamps);
    // and where a swingvine crosses from one to another: its two shelves, its net and what it hangs from
    swings(g, fine, leaves, lamps);
    step("roads");
    return undefined;
  }

  vines(g, fine, leaves);
  step("vines");
  homes(g, fine, leaves, lamps);
  step("homes");
  decks(g, fine, leaves, lamps);
  step("decks");
  supper(g, fine, leaves, lamps);
  step("supper");
  market(g, fine, leaves, lamps);
  step("market");
  places(g, fine, leaves, lamps);
  step("places");
  laugh(g);
  step("laugh");
  airships(g, lamps);
  step("airships");
  return { detail: detail().image.data as Uint8Array };
};
/** Grows one part by itself, as world.ts would in its turn (grown-base.ts growWith). */
export const growPart = growWith(buildAll);
