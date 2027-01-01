/** How the page moves the hour it shows towards the hour wanted (page.ts), apart so that the checks can run it. */
/**
 * The hour shown eases to the one wanted, but never by more than `HOUR_STEP` in one step of 50 ms (Hostile Audit 4: 15 %
 * of a 6-hour gap was 0.9 h, which life takes for a jump, and 2,700 people were switched on and off in the open). Under
 * life's `HOUR_JUMP` (0.5), so people come out and go in at their doors as the hours pass.
 */
export const HOUR_STEP = 0.4;
export const easeHour = (shown: number, target: number) => {
  let d = target - shown;
  if (d > 12) d -= 24;
  if (d < -12) d += 24;
  const step = Math.max(-HOUR_STEP, Math.min(HOUR_STEP, d * 0.15));
  return (((shown + step) % 24) + 24) % 24;
};
/** One step on: the hour that is drawn, and the one the city lives at. A light that somebody chose moves nobody, also on a
 * ride in the dark: that one takes the whole city to 22 o'clock and keeps it there until it ends. */
export const nextHours = (now: { lit: number; lives: number }, city: number, light: number | null, dark: boolean) => {
  const goal = dark ? 22 : city;
  return { lit: easeHour(now.lit, light ?? goal), lives: easeHour(now.lives, goal) };
};
/** Straight towards the hour wanted, by at most `HOUR_STEP` (the sweep to the Burning). */
export const stepHour = (shown: number, target: number) => {
  let d = target - shown;
  if (d > 12) d -= 24;
  if (d < -12) d += 24;
  return (((shown + Math.max(-HOUR_STEP, Math.min(HOUR_STEP, d))) % 24) + 24) % 24;
};
