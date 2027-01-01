/**
 * Every call the page makes into the drawn city goes through this file. The page knows only `ZionScene`; behind it
 * stands the real canyon (`real.ts`: the lead's world with rooms, life and the far land) wherever WebGL works, and the
 * flat stand-in map (`standin.ts`) in tests, with `?stand` in the address, or where the canyon can't be drawn. Places
 * are named by the rules' ids: eggline stops, skins, the places of `data/zionnel.json`, and the register's homes.
 */
import type { RideName } from "./rides";
import type { ZionState } from "./types";
import { RealScene } from "./real";
import { StandIn } from "./standin";

export { RIDES, type RideName } from "./rides";

export interface ZionScene {
  turn?(yaw: number, pitch: number, pace: number): void;
  move?(dx: number, dy: number, pace: number): void;
  /** a hand takes hold of the picture */
  grip?(): void;
  zoom?(by: number, pace: number): void;
  buildingId?(id: string): string | null;
  levels?(id: string): number;
  floorAt?(x: number, y: number): number | null;
  /** what is drawn there becomes the middle of the picture; the sky doesn't */
  aim?(x: number, y: number): void;
  /** the middle of the picture on the canvas: of what the panel leaves free of it */
  middle?(): [number, number];
  /** a building is pointed at there: where its name shows from now on, and moves with it (`tagAt`) */
  tag?(id: string, x: number, y: number): void;
  tagAt?(id: string): [number, number] | null;
  /** somebody out of doors under a point of the canvas: who they are and what they do */
  person?(x: number, y: number): string | null;
  /** back to the city from a building, seen from near it */
  away?(id: string): void;
  /** draws the city as the state says, lit as at `hour` (0 to 24, with fractions); who is where goes by `lives`, else by the same */
  show(state: ZionState, hour: number, lives?: number): void;
  /** the place under a point of the canvas, in CSS pixels */
  pick(x: number, y: number): string | null;
  /** names of the places on the screen, nearest first */
  near(): string[];
  /** where a place is on the canvas now, in CSS pixels, or null when it isn't drawn */
  where(id: string): [number, number] | null;
  /** flies to a place, or out to the whole city: one smooth move */
  focus(id: string | null): void;
  /** opens a place where it stands: one level or all of them */
  open(id: string, level: number | "all", levels: number): void;
  /** back to its outside, the same smooth move */
  close(): void;
  ride(name: RideName, done: () => void): void;
  stopRide(): void;
  /** the Burning, from the old phoenix's climb to the egg in the net */
  burning(): void;
  /** where a ride or the eye is now, for the chat */
  from(): RideName | null;
  /** a picture of the screen for a guide that can see, or null */
  shot(): string | null;
  /** the name of a building the rules don't name (a home of the register), or null */
  name?(id: string): string | null;
  /** the drawing is made and draws (the stand-in always; the canyon once it is built) */
  ready?: boolean;
  destroy(): void;
}

/** The drawn city on this canvas. `small`: a phone or a slow card, with cheaper fog (never none). */
export function makeScene(canvas: HTMLCanvasElement, small: boolean): ZionScene {
  const ua = globalThis.navigator?.userAgent ?? "";
  const stand = /jsdom/.test(ua) || new URLSearchParams(globalThis.location?.search ?? "").has("stand");
  if (!stand)
    try {
      return new RealScene(canvas, small);
    } catch (e) {
      // No WebGL here (the canvas got no context, so it can still take a flat one): the stand-in map.
      console.warn("The canyon can't be drawn here; the stand-in map is shown.", e);
    }
  return new StandIn(canvas, small);
}
