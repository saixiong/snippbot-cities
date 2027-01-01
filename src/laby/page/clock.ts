/**
 * The hour the city is lit at between two answers of its server, which knows whole hours only. The picture goes on at the
 * city's own pace, learnt from the hours seen, never past the next whole hour, and closes a gap at an easy walk: the people
 * outdoors stand where this hour puts them, so it may never hop. Numbers only; the time is given in milliseconds.
 */
/** the server's four minutes to an hour, until one was seen to go by */
export const PACE = 240_000;
/** how many times the city's own pace it may go while it catches up */
const CATCH_UP = 4;
/** An hour that somebody let pass goes by in so long, however many they were. */
export const GLIDE = 2200;
const day = (h: number) => ((h % 24) + 24) % 24;

export class Clock {
  private known: { hour: number; from: number; t: number; pace: number; runs: boolean } | null = null;
  private seen = { hour: NaN, t: 0 };
  private at: { hour: number; t: number } | null = null;
  private hurry: "" | "glide" | "jump" = "";
  /** on, by so much of an hour in a millisecond */
  private glide = 0;

  /** Somebody lets time pass: the light goes on to the next hour that comes in a moment, or (less motion) it is there. */
  pass(calm = false) {
    this.hurry = calm ? "jump" : "glide";
  }
  /** The city says how late it is. */
  told(hour: number, runs: boolean, t: number) {
    const was = this.known;
    if (was?.hour === hour && was.runs === runs) return;
    let pace = was?.pace ?? PACE;
    if (was?.hour !== hour) {
      const gap = this.seen.hour + 1 === hour && !this.hurry ? t - this.seen.t : 0;
      if (gap > 20_000 && gap < 600_000) pace = gap;
      this.seen = { hour, t };
    }
    // stopped, or let go again: from where it is in this hour
    const from = was?.hour === hour ? this.goal(t) : hour;
    this.known = { hour, from, t, pace, runs };
    if (this.hurry === "jump") this.at = null;
    else if (this.hurry && this.at) this.glide = day(hour - this.at.hour) / GLIDE;
    this.hurry = "";
  }
  private goal(t: number) {
    const k = this.known!;
    return Math.min(k.hour + 0.999, k.from + (k.runs ? (t - k.t) / k.pace : 0));
  }
  /** The hour of the picture now, 0 to 24. Null until the city has said how late it is. */
  hour(t: number): number | null {
    if (!this.known) return null;
    const goal = day(this.goal(t));
    const was = this.at;
    const dt = was ? Math.max(0, t - was.t) : 0;
    let hour = goal;
    if (was && this.glide) {
      // on, never back
      const left = day(goal - was.hour);
      if (left <= this.glide * dt || left > 23) this.glide = 0;
      else hour = day(was.hour + this.glide * dt);
    } else if (was) {
      const off = day(goal - was.hour + 12) - 12;
      const most = (dt / this.known.pace) * CATCH_UP;
      if (Math.abs(off) <= 2) hour = day(was.hour + Math.max(-most, Math.min(most, off)));
    }
    this.at = { hour, t };
    return hour;
  }
}
