// @vitest-environment jsdom
/**
 * Labyrinth's drawing under fingers, now with every city's controls (src/controls.ts): with three fingers
 * the third went to the drag and turned the view, the fingers' places weren't kept, and from three to two the zoom
 * jumped. Two or more never turn, every place is kept, a finger down or up starts afresh, and the one left over after
 * two does nothing until it is set down again. Shown to fail on the handlers as they were (OldFingers, a copy).
 */
import { afterEach, describe, expect, test } from "vitest";
import { cityControls } from "../src/controls";

interface Ask {
  zoom?: number;
  turn?: [number, number];
  pan?: [number, number];
  pick?: boolean;
}
/** the scene's handlers before (page/scene.ts down, move, up), as they were */
class OldFingers {
  private pinch = new Map<number, { x: number; y: number }>();
  private drag: { x: number; y: number; moved: number } | null = null;
  down(id: number, x: number, y: number): Ask {
    this.pinch.set(id, { x, y });
    this.drag = { x, y, moved: 0 };
    return {};
  }
  move(id: number, x: number, y: number): Ask {
    if (this.pinch.size === 2 && this.pinch.has(id)) {
      const [a, b] = [...this.pinch.values()];
      const before = Math.hypot(a.x - b.x, a.y - b.y);
      this.pinch.set(id, { x, y });
      const [c, d] = [...this.pinch.values()];
      const after = Math.hypot(c.x - d.x, c.y - d.y);
      return before > 0 && after > 0 ? { zoom: before / after } : {};
    }
    const d = this.drag;
    if (!d) return {};
    const [dx, dy] = [x - d.x, y - d.y];
    d.moved += Math.abs(dx) + Math.abs(dy);
    [d.x, d.y] = [x, y];
    return d.moved > 4 ? { turn: [dx, dy] } : {};
  }
  up(id: number, _x: number, _y: number): Ask {
    this.pinch.delete(id);
    this.drag = null;
    return {};
  }
}
/** every city's controls on a canvas, asked the same way: what they want of the eye after each finger's event and the pictures
 * after it (where two fingers are is looked at once a picture, for one that moves alone a picture later) */
class NewFingers {
  private due: FrameRequestCallback[] = [];
  private was = [window.requestAnimationFrame, window.cancelAnimationFrame] as const;
  private canvas = document.body.appendChild(document.createElement("canvas"));
  private said: Ask = {};
  private stop = cityControls(this.canvas, {
    turn: (x, y) => void (this.said.turn = [x, y]),
    move: (x, y) => void (this.said.pan = [x, y]),
    zoom: (k) => void (this.said.zoom = k),
    press: () => void (this.said.pick = true),
    riding: () => false,
    hover: () => false,
    climb: () => false,
    back: () => false,
  });
  constructor() {
    window.requestAnimationFrame = (f) => this.due.push(f);
    window.cancelAnimationFrame = () => void (this.due = []);
  }
  off = () => {
    this.stop();
    [window.requestAnimationFrame, window.cancelAnimationFrame] = this.was;
  };
  private send(type: string, id: number, x: number, y: number): Ask {
    this.said = {};
    const e = new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true });
    Object.defineProperties(e, { pointerId: { value: id }, pointerType: { value: "touch" } });
    this.canvas.dispatchEvent(e);
    for (let i = 0; i < 3; i++) this.due.splice(0).forEach((f) => f(0));
    return this.said;
  }
  down = (id: number, x: number, y: number) => this.send("pointerdown", id, x, y);
  move = (id: number, x: number, y: number) => this.send("pointermove", id, x, y);
  up = (id: number, x: number, y: number) => this.send("pointerup", id, x, y);
}
type Hands = Pick<OldFingers, "down" | "move" | "up">;
/** three fingers, the third moving a little, then one lifted and the two going on: what went wrong */
const faults = (f: Hands) => {
  const out: string[] = [];
  f.down(1, 100, 100);
  f.down(2, 300, 100);
  f.down(3, 200, 300);
  for (let i = 1; i <= 5; i++) {
    const a = f.move(3, 200 + i * 2, 300);
    if (a.turn) out.push("turned with three fingers down");
  }
  f.up(3, 210, 300);
  const k = f.move(1, 101, 100).zoom ?? 1;
  if (Math.abs(Math.log(k)) > 0.05) out.push(`from three to two the zoom jumped (${k.toFixed(2)})`);
  const s = f.move(2, 340, 100);
  if (s.turn) out.push("turned with two fingers down");
  if (!s.zoom || s.zoom >= 1) out.push("two spreading didn't bring the eye nearer");
  f.up(2, 340, 100);
  const one = f.move(1, 160, 100);
  if (one.turn || one.pan) out.push("the one left over moved it");
  return out;
};
const made: NewFingers[] = [];
const fingers = () => {
  made.push(new NewFingers());
  return made[made.length - 1];
};
afterEach(() => made.splice(0).forEach((f) => f.off()));

describe("fingers on the drawing", () => {
  test("two or more never turn, a finger down or up starts afresh, the one left over does nothing", () => {
    expect(faults(fingers())).toEqual([]);
  });
  test("a tap picks; a drag or a pinch doesn't", () => {
    const f = fingers();
    f.down(1, 10, 10);
    expect(f.up(1, 10, 10).pick).toBe(true);
    f.down(1, 10, 10);
    f.move(1, 40, 10);
    expect(f.up(1, 40, 10).pick).toBeFalsy();
    f.down(1, 10, 10);
    f.down(2, 60, 10);
    f.up(2, 60, 10);
    expect(f.up(1, 10, 10).pick).toBeFalsy();
  });
  test("planted fault: the handlers as they were turn with three fingers", () => {
    expect(faults(new OldFingers())).toContain("turned with three fingers down");
  });
});
