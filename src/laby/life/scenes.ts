/**
 * What happens on the Great Caps beyond the people on them: the Moonmarket's four hundred stalls, folded by day, that
 * light up at once at night under lamp-seeds (a plant that shines for a year: rose and amber, an open door); and the
 * live seedpod of skirl on the Drumcap, which is trying to float away.
 */
import { far, type V3 } from "../base";
import { STALLS } from "./market";
import { hexOf } from "./colour";
import { capTop } from "../net";
import { GREAT_CAPS } from "../plan";
import type { Sink } from "./figure";
import type { Glows } from "./draw";

/** When the Moonmarket opens and folds, by the clock: once the night-ways are out, until before the dawn. */
export const MARKET = { opens: 20.3, folds: 4.4 };
export const marketOpen = (hour: number) => {
  const h = ((hour % 24) + 24) % 24;
  return h >= MARKET.opens || h < MARKET.folds;
};
export class Scenes {
  draw(sink: Sink, glows: Glows, hour: number, t: number, eye: V3, night: number) {
    // the market's lamp-seeds are grown (market.ts); from afar, where the small ones are not drawn, their light
    if (night > 0.3 && STALLS.length && far(STALLS[0].p, eye) > 60 && far(STALLS[0].p, eye) < 700)
      for (const st of STALLS) glows.put(st.lamp, hexOf(st.col), 0.5, 0.8);
    void night;
    // the seedpod of skirl, tugging upward over the Drumcap while the game is on
    const d = GREAT_CAPS.find((x) => x.id === "drumcap");
    const h = ((hour % 24) + 24) % 24;
    if (d && h > 7.5 && h < 18.2 && far([d.x, d.y, d.z], eye) < 200) {
      const a = t * 0.37;
      const r = d.r * 0.4 * Math.sin(t * 0.21);
      const y = capTop(d, Math.abs(r), a) + 2.6 + Math.abs(Math.sin(t * 1.7)) * 2.4;
      const p: V3 = [d.x + Math.sin(a) * r, y, d.z + Math.cos(a) * r];
      sink.ball(p, [0.35, 0, 0], [0, 0.45, 0], [0, 0, 0.35], 0x9ab84a);
      // its little sail of fluff that wants the wind
      sink.ball([p[0], p[1] + 0.55, p[2]], [0.5, 0, 0], [0, 0.12, 0], [0, 0, 0.5], 0xf4f0e0);
    }
  }
  lights(hour: number) {
    return marketOpen(hour) ? STALLS.map((s) => ({ p: s.lamp, by: "lamp-seeds over a Moonmarket stall", means: "company" as const, col: hexOf(s.col) })) : [];
  }
}
