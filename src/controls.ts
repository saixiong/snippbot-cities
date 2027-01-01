/**
 * One set of controls for every city, so that whoever has learned one city can use them all: the mouse, the keys and the
 * fingers on the canvas. What a press then means is in `city/desk.ts`; both are part of the one interface (`city/`).
 * What each of them does is written down once, in docs/SPEC_CITY_INTERFACE.md, and checked in a real browser with
 * `scripts/check-city-controls.mjs`. A city binds no pointer, wheel or key of its own; a control that is missing is added
 * here, for every city.
 */
/** High Skerry's numbers: radians for each pixel, pixels, and how fast the eye follows (a share of the way each second). */
export const TURN = 0.0055;
export const TILT = 0.004;
/** A press that slipped no further than this is a click; a finger slips more than a mouse. */
export const SLIP = { mouse: 4, touch: 9 } as const;
/** How far round a finger something is still meant. */
export const NEAR_FINGER = 8;
/** And how far round the middle of the picture for Enter. */
export const NEAR_MIDDLE = 24;
/** Some browsers count the wheel in lines, not pixels. */
export const LINE = 30;
export const WHEEL = 0.0014;
export const PAD = 0.01;
/** One press of an arrow key moves the picture so many pixels, `q` and `e` turn it so far, + and - go so much nearer; shift with
 * an arrow up or down looks from so much higher or lower. */
export const STEP = 70;
export const QUARTER = 0.25;
export const LEAN = 0.15;
export const NEARER = 1.25;
/** The buttons for the same. A phone has only the two that look from higher or lower; its fingers do the rest. */
export const BUTTON = { nearer: 1.35, turn: 0.22, lean: LEAN } as const;
export const PACE = {
  hand: 16,
  wheel: 9,
  keys: 7,
  turn: 6,
  aim: 5,
  flight: 3.7,
} as const;
/** `PACE.hand` for a camera on springs, which start softly: with this pace it is as near to the hand after a seventh of a second as
 * one that goes a share of the way with every picture. */
export const SPRING = 27;
const MOVES: Record<string, [number, number]> = {
  ArrowUp: [0, STEP],
  ArrowDown: [0, -STEP],
  ArrowLeft: [STEP, 0],
  ArrowRight: [-STEP, 0],
};

/** What a city does when asked. Pixels are the canvas's; the world goes with the hand. */
export interface CityHands {
  /** a hand takes hold of the picture, or takes hold of it anew (a second finger, space in the middle of a drag) */
  grip?(): void;
  /** turns round what is looked at, by radians: `yaw` to the side, `pitch` to look from higher. On a ride: the head */
  turn(yaw: number, pitch: number, pace: number): void;
  /** the picture moves with the hand by so many pixels, straight across the screen: it never goes nearer or further */
  move(dx: number, dy: number, pace: number): void;
  /** whether one is on a ride: there a drag turns one's head, up and down too */
  riding(): boolean;
  /** `by` under 1 is nearer */
  zoom(by: number, pace: number): void;
  /** a click or a tap: a building opens, a floor is looked at, any other point becomes the middle. `made`: when the hand went down
   * (`performance.now()`); a page that is busy hears of it much later */
  press(x: number, y: number, slack: number, made?: number): void;
  /** the pointer rests on the picture with nothing held; null when it has left. True: something there can be pressed */
  hover(at: [number, number] | null): boolean;
  /** a floor up or down in an open building; false when none is open */
  climb(by: number): boolean;
  /** out of the building or the ride, back to the city; false when one is there already. (The page asks the same of it
   * for Escape pressed anywhere else on it, unless something there took the key.) */
  back(): boolean;
}
/** Where a finger stood, and when. */
interface Spot {
  x: number;
  y: number;
  t: number;
}
/** One of the two fingers that lead: how far the picture has gone along with it, what it told since, and how many of these words
 * were there at the last look already. */
interface Lead {
  id: number;
  on: Spot;
  told: Spot[];
  old: number;
}
const last = (f: Lead) => f.told[f.told.length - 1] ?? f.on;

/** Puts the controls on a canvas. Gives back what takes them off again. */
export function cityControls(
  canvas: HTMLCanvasElement,
  city: CityHands,
): () => void {
  const win = canvas.ownerDocument.defaultView ?? window;
  const at = new Map<number, Spot>();
  let drag: {
    x: number;
    y: number;
    pan: boolean;
    /** begun with another button: a move, whatever space does meanwhile */
    own: boolean;
    /** with shift: it looks from higher or lower */
    tilt: boolean;
    moved: boolean;
    /** when it was set down */
    made: number;
    button: number;
    touch: boolean;
  } | null = null;
  let pair: Lead[] | null = null;
  let spaced = false;
  let within = false;
  /** The first two fingers lead. */
  const lead = () =>
    [...at].slice(0, 2).map(([id, on]): Lead => ({ id, on, told: [], old: 0 }));
  /** Whether they went apart or together when the picture last went with them. */
  let going = false;
  /** Two fingers do both at once: apart or together is nearer or further, and the picture goes with their middle. */
  const go = (two: Lead[], to: Spot[], apart = true) => {
    const [was, now] = [two.map((f) => f.on), to].map(([a, b]) => ({
      d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
    }));
    two.forEach((f, i) => (f.on = to[i]));
    going = apart && now.d !== was.d;
    if (going) city.zoom(was.d / now.d, PACE.hand);
    if (now.x !== was.x || now.y !== was.y)
      city.move(now.x - was.x, now.y - was.y, PACE.hand);
  };
  /** The browser tells of one finger after the other. In between they stand further apart or nearer than they are, and a city that
   * went by that would run into what is in its way, there and back. So both are looked at together, once a picture. */
  let due = 0;
  /** Both told: the picture goes to where they stood at one time (a screen feels for all fingers at once). The one heard of last may
   * be ahead already; then its word that is nearest in time to the other's last one counts, and what it told after that waits for
   * the other. Gives back the one that is ahead, or that told alone. */
  const both = (two: Lead[]) => {
    const [a, b] = two;
    if (a.told.length && b.told.length) {
      const [first, ahead] = last(a).t < last(b).t ? [a, b] : [b, a];
      const off = ahead.told.map((w) => Math.abs(w.t - last(first).t));
      const n = off.lastIndexOf(Math.min(...off));
      const to = two.map((f) => (f === ahead ? f.told[n] : last(f)));
      ahead.told.splice(0, n + 1);
      ahead.old = Math.max(0, ahead.old - n - 1);
      [first.told, first.old] = [[], 0];
      go(two, to);
    }
    return two.find((f) => f.told.length);
  };
  const look = () => {
    due = 0;
    const two = pair!;
    const one = both(two);
    // The other's word may come a picture later. So the picture goes with one alone one later, too: at every picture, never by
    // half a word.
    if (one?.old && pair) {
      const [to] = one.told.splice(0, one.old).slice(-1);
      go(two, two.map((f) => (f === one ? to : f.on))); // prettier-ignore
    }
    if (one) one.old = one.told.length;
    if (one?.old && pair) due = win.requestAnimationFrame(look);
  };
  /** One of the two is lifted: what they told since the last look isn't lost. Of a single word by one alone nobody knows whether the
   * other went along: the picture does, and it goes nearer or further only if they were at that already. */
  const settle = () => {
    win.cancelAnimationFrame(due);
    due = 0;
    const two = pair;
    const one = two && both(two);
    if (one) go(two, two.map(last), going || one.told.length > 1); // prettier-ignore
  };
  const cursor = (over = false) =>
    (canvas.style.cursor = spaced
      ? "move"
      : drag?.moved
        ? "grabbing"
        : over
          ? "pointer"
          : "grab");
  const spot = (e: PointerEvent): Spot => ({
    x: e.clientX,
    y: e.clientY,
    t: e.timeStamp,
  });
  const down = (e: PointerEvent) => {
    canvas.setPointerCapture?.(e.pointerId);
    at.set(e.pointerId, spot(e));
    if (e.button === 1) e.preventDefault(); // or the browser scrolls by itself
    if (at.size > 2) return; // a third changes nothing for the two
    city.grip?.();
    if (at.size === 1) {
      const own = e.button === 1 || e.button === 2;
      drag = {
        x: e.clientX,
        y: e.clientY,
        pan: spaced || own,
        own,
        tilt: e.shiftKey,
        moved: false,
        made: e.timeStamp,
        button: e.button,
        touch: e.pointerType === "touch",
      };
    } else [drag, pair, going] = [null, lead(), false];
  };
  const move = (e: PointerEvent) => {
    within = true;
    if (!at.has(e.pointerId)) {
      if (e.pointerType !== "touch")
        cursor(!spaced && city.hover([e.clientX, e.clientY]));
      return;
    }
    at.set(e.pointerId, spot(e));
    if (pair) {
      const f = pair.find((x) => x.id === e.pointerId);
      if (f) due ||= win.requestAnimationFrame(look);
      f?.told.push(spot(e));
      return;
    }
    if (!drag) return;
    const [dx, dy] = [e.clientX - drag.x, e.clientY - drag.y];
    if (
      !drag.moved &&
      Math.abs(dx) + Math.abs(dy) <= (drag.touch ? SLIP.touch : SLIP.mouse)
    )
      return;
    if (!drag.moved) city.hover(null);
    drag.moved = true;
    [drag.x, drag.y] = [e.clientX, e.clientY];
    cursor();
    if (drag.pan) city.move(dx, dy, PACE.hand);
    else if (drag.tilt || city.riding())
      city.turn(-dx * TURN, dy * TILT, PACE.hand);
    else {
      // To the side the city turns; up and down the picture goes with the hand. The wheel alone goes nearer.
      if (dx) city.turn(-dx * TURN, 0, PACE.hand);
      if (dy) city.move(0, dy, PACE.hand);
    }
  };
  const up = (e: PointerEvent) => {
    if (pair && !pair.some((f) => f.id === e.pointerId))
      return void at.delete(e.pointerId);
    settle();
    const held = at.delete(e.pointerId);
    const was = drag;
    // A finger left over after two does nothing until it is set down again; with three, the first two that are left lead on.
    [pair, going] = [at.size > 1 ? lead() : null, false];
    if (pair) city.grip?.();
    const pressed =
      held && was && !was.moved && e.type === "pointerup" && was.button !== 2;
    drag = null;
    cursor();
    if (pressed)
      city.press(
        e.clientX,
        e.clientY,
        e.pointerType === "touch" ? NEAR_FINGER : 0,
        was.made,
      );
  };
  const leave = () => {
    within = false;
    city.hover(null);
  };
  const wheel = (e: WheelEvent) => {
    e.preventDefault();
    const lines = e.deltaMode ? LINE : 1;
    city.zoom(
      Math.exp(e.deltaY * lines * (e.ctrlKey ? PAD : WHEEL)),
      PACE.wheel,
    );
  };
  const key = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; // (caps lock)
    if (MOVES[k] && e.shiftKey) {
      const [x, y] = MOVES[k];
      city.turn(-Math.sign(x) * QUARTER, Math.sign(y) * LEAN, PACE.turn);
    } else if (MOVES[k]) city.move(...MOVES[k], PACE.keys);
    else if (k === "q" || k === "e")
      city.turn(k === "q" ? -QUARTER : QUARTER, 0, PACE.turn);
    else if (k === "+" || k === "=") city.zoom(1 / NEARER, PACE.wheel);
    else if (k === "-" || k === "_") city.zoom(NEARER, PACE.wheel);
    else if (k === "PageUp" || k === "PageDown") {
      if (!city.climb(k === "PageUp" ? 1 : -1)) return;
    } else if (k === "Escape") {
      if (!city.back()) return;
    } else if (k === "Enter" && e.repeat) {
      // held down it is still one press
    } else if (k === "Enter") {
      const r = canvas.getBoundingClientRect();
      const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
      city.press(x, y, NEAR_MIDDLE, e.timeStamp);
    } else return;
    e.preventDefault();
  };
  const hold = (on: boolean) => {
    if (on === spaced) return;
    spaced = on;
    if (on) city.hover(null);
    if (drag) {
      drag.pan = on || drag.own; // also in the middle of a drag: it goes on from here
      city.grip?.();
    }
    cursor();
  };
  /** Space moves the picture while the pointer is over it, unless the key would type or press something. */
  const bar = (e: KeyboardEvent) => {
    // A Mac never tells that a key was let go while Command was down, so Command itself has to do.
    if (e.type === "keyup" && e.key === "Meta") hold(false);
    if (e.key !== " ") return;
    const on = e.target as Element | null;
    const typed =
      !!on?.closest?.("input,textarea,select,[contenteditable]") ||
      !!on
        ?.closest?.("button,a,summary,[role=slider]")
        ?.matches(":focus-visible");
    if (
      e.type === "keydown"
        ? e.metaKey || e.ctrlKey || e.altKey || !within || typed
        : !spaced
    )
      return;
    e.preventDefault();
    hold(e.type === "keydown");
  };
  const menu = (e: Event) => e.preventDefault();
  const blur = () => hold(false);
  const mine: [string, (e: never) => void, AddEventListenerOptions?][] = [
    ["pointerdown", down], ["pointermove", move], ["pointerup", up], ["pointercancel", up], ["pointerleave", leave],
    ["contextmenu", menu], ["wheel", wheel, { passive: false }], ["keydown", key],
  ]; // prettier-ignore
  for (const [n, f, o] of mine)
    canvas.addEventListener(n, f as EventListener, o);
  win.addEventListener("keydown", bar);
  win.addEventListener("keyup", bar);
  win.addEventListener("blur", blur);
  canvas.tabIndex = 0;
  cursor();
  return () => {
    pair = null;
    win.cancelAnimationFrame(due);
    for (const [n, f] of mine)
      canvas.removeEventListener(n, f as EventListener);
    win.removeEventListener("keydown", bar);
    win.removeEventListener("keyup", bar);
    win.removeEventListener("blur", blur);
  };
}
