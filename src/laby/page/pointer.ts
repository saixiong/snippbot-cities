/**
 * When the page asks again what is under the pointer. Asking the card takes a moment (probe.ts), so a pointer that moves gets
 * an answer at most every 80 ms. But an answer holds only for that very point of that very picture: one that comes to rest is
 * asked for once more, however small its last move was, and so is one that rests while the view goes on under it, as soon as
 * the view stands still. (While it goes, a name goes with its building: docs/SPEC_CITY_CONTROLS.md, rule 12.)
 */
import type * as THREE from "three";

/** What the picture shows depends on these: the eye, what it looks at, and the rest in a word (its shape, what stands open). */
export interface Look {
  eye: THREE.Vector3;
  at: THREE.Vector3;
  more: string;
}
/** What was found: something that can be pressed, and somebody who walks on, whose name doesn't hold for long. */
export interface Found {
  press: boolean;
  walks?: boolean;
}
const [SOON, STILL, WALKS] = [80, 120, 400];
/** So much of the way to what one looks at the eye may go for the picture to be the same: about half a pixel. */
const HAIR = 5e-4;

export class Pointer {
  /** where it is on the page; null when it has left the picture, or drags it */
  private at: readonly [number, number] | null = null;
  private got: Found & { t: number; x: number; y: number; look: Look };
  /** the view as it was when it last moved, and when that was */
  private last: { t: number; look: Look };
  constructor(
    private look: () => Look,
    /** asks what is at a point of the page, and shows its name */
    private ask: (x: number, y: number) => Found,
  ) {
    this.got = { press: false, t: -1e9, x: NaN, y: NaN, look: this.now() };
    this.last = { t: -1e9, look: this.now() };
  }
  private now(): Look {
    const { eye, at, more } = this.look();
    return { eye: eye.clone(), at: at.clone(), more };
  }
  private same(a: Look) {
    const b = this.look();
    return a.more === b.more && a.eye.distanceTo(b.eye) + a.at.distanceTo(b.at) < HAIR * b.eye.distanceTo(b.at);
  }
  private find(x: number, y: number, t: number) {
    this.got = { ...this.ask(x, y), t, x, y, look: this.now() };
    return this.got.press;
  }
  /** The pointer moved: whether there is something to press, by the last answer while it is too soon to ask. */
  move(at: readonly [number, number] | null, t: number): boolean {
    this.at = at;
    if (!at) {
      // its name is gone: back at the same point it is asked for anew
      this.got.x = NaN;
      return false;
    }
    return t - this.got.t < SOON ? this.got.press : this.find(at[0], at[1], t);
  }
  /** With every picture: whether there is something to press, when that had to be asked again; else null. */
  picture(t: number): boolean | null {
    if (!this.same(this.last.look)) this.last = { t, look: this.now() };
    if (!this.at || t - this.got.t < SOON) return null;
    const [x, y] = this.at;
    if (this.got.x === x && this.got.y === y) {
      const old = this.got.walks && t - this.got.t > WALKS;
      if (!old && (this.same(this.got.look) || t - this.last.t < STILL)) return null;
    }
    return this.find(x, y, t);
  }
}
