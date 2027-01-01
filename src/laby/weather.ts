/**
 * The forest's mood, as the page's weather gives it (page/types.ts LabyMood), made visible: how thick the mist lies, how
 * the leaves and vines sway, how wet the bark shines and how hard the crown's own rain falls (skin.ts U). The drawing
 * goes over to a new mood in a few seconds, never in one jump. `calm` (the visitor asks for reduced motion) stills
 * the wind and the rain at once.
 */
import { U } from "./skin";

type Air = { mist: number; wind: number; wet: number; rain: number };
/** each mood's air; "own" and anything unknown is the forest as it is drawn without a mood */
export const MOODS: Record<string, Air> = {
  own: { mist: 1, wind: 1, wet: 0, rain: 1 },
  clear: { mist: 0.75, wind: 0.8, wet: 0, rain: 0 },
  rain: { mist: 1.5, wind: 1.7, wet: 1, rain: 4 },
  mist: { mist: 2.6, wind: 0.45, wet: 0.5, rain: 0.4 },
  bloom: { mist: 0.9, wind: 0.6, wet: 0.2, rain: 0.3 },
  spores: { mist: 1.6, wind: 0.35, wet: 0.2, rain: 0 },
  moult: { mist: 1.1, wind: 2.3, wet: 0.1, rain: 0.3 },
  hush: { mist: 1.3, wind: 0.08, wet: 0.3, rain: 0 },
};
/** how fast the drawing goes over to a new mood: most of the way in about three seconds */
const RATE = 0.8;
export class Weather {
  private to: Air = MOODS.own;
  private still = false;
  /** the mood now asked for, by its id */
  mood = "own";
  set(mood?: string | null) {
    this.mood = mood && MOODS[mood] ? mood : "own";
    this.to = MOODS[this.mood];
  }
  calm(on: boolean) {
    this.still = on;
    if (on) U.wind.value = U.rain.value = 0;
  }
  /** each picture: the air goes a little of the way to what the mood asks */
  step(dt: number) {
    const k = 1 - Math.exp(-Math.max(0, dt) * RATE);
    const go = (u: { value: number }, to: number) => (u.value += (to - u.value) * k);
    go(U.mistAmount, this.to.mist);
    go(U.wet, this.to.wet);
    if (this.still) U.wind.value = U.rain.value = 0;
    else {
      go(U.wind, this.to.wind);
      go(U.rain, this.to.rain);
    }
  }
}
