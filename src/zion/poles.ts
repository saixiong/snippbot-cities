/** Which of the plan's towers read as poles from afar (audit A10): see unpole.ts, which flares them. */
import { ROCKS, type Rock } from "./plan";
import { measure } from "./unpole";

/** Every tower measured, the most slender first. */
export const poles = (rocks: readonly Rock[] = ROCKS) => rocks.map((k) => measure(k)).sort((a, b) => b.slender - a.slender);
