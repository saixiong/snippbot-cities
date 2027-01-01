/**
 * The fingers on the canvas, as the page's hands (real.ts) read them: one finger drags (turns), two or more pinch (go
 * nearer or further). With two or more down the spread is measured anew at every finger down and up, so a third finger
 * coming or going doesn't make the distance jump, and nothing turns while more than one finger is down; one finger left
 * after a pinch turns nothing until it is lifted and set down again (as Northhold's Gesture in hold/page/steer.ts).
 */
export class Fingers {
  /** `afresh: false` is the old way (the spread kept from the first two fingers), for the check to show it jumps */
  constructor(private afresh = true) {}
  private at = new Map<number, [number, number]>();
  private pinch = 0;
  /** the finger that may turn, where it was last, and whether it has moved far enough to count as a drag */
  private drag: { id: number; x: number; y: number; moved: boolean } | null = null;
  /** set by a pinch or a drag: the click that ends it opens nothing */
  dragged = false;
  private spread() {
    const [a, b] = [...this.at.values()];
    return a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0;
  }
  get count() {
    return this.at.size;
  }
  down(id: number, x: number, y: number) {
    this.at.set(id, [x, y]);
    if (this.at.size >= 2) [this.pinch, this.dragged, this.drag] = [this.afresh || this.at.size === 2 ? this.spread() : this.pinch, true, null];
    else [this.drag, this.dragged] = [{ id, x, y, moved: false }, false];
  }
  up(id: number) {
    this.at.delete(id);
    this.pinch = this.at.size < 2 ? 0 : this.afresh ? this.spread() : this.pinch;
    if (this.drag?.id === id || this.at.size === 0) this.drag = null;
  }
  /**
   * A finger moved: `zoom` is how much further the eye should be (above 1: further), `turn` how far a drag went in
   * pixels; either is null when it isn't that.
   */
  move(id: number, x: number, y: number, pressed = true): { zoom: number | null; turn: [number, number] | null } {
    if (this.at.has(id)) this.at.set(id, [x, y]);
    if (this.at.size >= 2) {
      const now = this.spread();
      const zoom = this.pinch > 0 && now > 0 ? this.pinch / now : null;
      this.pinch = now;
      return { zoom, turn: null };
    }
    const d = this.drag;
    if (!d || d.id !== id || !pressed) return { zoom: null, turn: null };
    const [dx, dy] = [x - d.x, y - d.y];
    if (!d.moved && Math.hypot(dx, dy) < 6) return { zoom: null, turn: null };
    d.moved = this.dragged = true;
    [d.x, d.y] = [x, y];
    return { zoom: null, turn: [dx, dy] };
  }
}
