/**
 * A plain stand-in for the drawn city, on a 2D canvas: towers in their bands, the fog at its tide, the skins with
 * their tents, the eggline with its baskets, and a camera that flies. It knows the rules' ids and where the drawing
 * puts the stops and great skins (`ropes.ts` STOPS_AT, `plan.ts` GREAT; a test compares them), and nothing else of
 * the world. It works without a 2D context (in tests): then it only keeps its camera and its places.
 */
import type { RideName, ZionScene } from "./scene";
import type { ZionState } from "./types";

type XZ = [number, number];
export const STOP_AT: Record<string, XZ> = {
  ledges: [610, -40], listening: [520, -230], candling: [340, -330], exchange: [165, -255], kitchens: [-20, -310],
  pans: [-190, -330], table: [-250, -110], kettlery: [130, 40], steps: [-10, 225], spells: [165, 380],
  shellworks: [330, 300],
};
/** id, x, z, half length, half width, height: the great skins as `plan.ts` has them */
export const GREAT_AT: [string, number, number, number, number, number][] = [
  ["vermeil", 212, 128, 80, 68, 112], ["bellyful", -318, 172, 60, 52, 104], ["cousin", 92, 300, 64, 50, 84],
  ["asa", 262, -188, 56, 50, 196], ["hush", -468, -30, 52, 45, 142], ["apron", 462, 4, 68, 54, 158],
  ["thunder", -196, 338, 36, 31, 82],
];
const PLACE_AT: Record<string, XZ> = { skull: [30, -60], hesitation: [-120, 40], vermeil: [212, 128], apron: [462, 4], hush: [-468, -30] };
const WIDE = 720, DEEP = 520;

const dice = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t));

interface Tower { x: number; z: number; r: number; top: number; hue: number; bands: number }
const TOWERS: Tower[] = (() => {
  const out: Tower[] = [];
  for (let i = 0; out.length < 340 && i < 6000; i++) {
    const a = dice(i * 3.1) * Math.PI * 2, o = Math.sqrt(dice(i * 7.7)) * 0.96;
    const [x, z] = [Math.cos(a) * o * WIDE, Math.sin(a) * o * DEEP];
    const r = 7 + dice(i * 5.3) * 18;
    if (out.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + r + 6)) continue;
    out.push({ x, z, r, top: 40 + Math.pow(dice(i * 2.9), 1.6) * 340, hue: dice(i * 9.1), bands: 3 + Math.floor(dice(i) * 5) });
  }
  return out;
})();

interface Spot { id: string; x: number; z: number; y: number; r: number; kind: "stop" | "skin" | "place" }
const SKIN_IDS: string[] = [];
function spots(state: ZionState | null): Spot[] {
  const out: Spot[] = [];
  for (const [id, [x, z]] of Object.entries(STOP_AT)) out.push({ id, x, z, y: 150, r: 14, kind: "stop" });
  const skins = state?.skins.map((s) => s.id) ?? GREAT_AT.map((g) => g[0]);
  skins.forEach((id, i) => {
    const g = GREAT_AT.find((x) => x[0] === id);
    if (g) out.push({ id, x: g[1], z: g[2], y: g[5], r: g[3] * 0.8, kind: "skin" });
    else {
      const a = i * 2.39996, o = 0.35 + 0.6 * ((i * 0.618) % 1);
      out.push({ id, x: Math.cos(a) * o * WIDE * 0.9, z: Math.sin(a) * o * DEEP * 0.9, y: 90, r: 22, kind: "skin" });
    }
  });
  for (const [id, [x, z]] of Object.entries(PLACE_AT))
    if (!out.some((s) => s.id === id)) out.push({ id, x, z, y: id === "skull" ? 206 : 120, r: id === "skull" ? 40 : 18, kind: "place" });
  if (!SKIN_IDS.length) SKIN_IDS.push(...skins);
  return out;
}

interface Cam { x: number; z: number; k: number; lift: number }
const WHOLE: Cam = { x: 0, z: 0, k: 0, lift: 0 };

/** Colours of an hour: sky top and low, fog lit and dim, and how much is night. */
function hourColours(h: number) {
  const keys: [number, string, string, string, number][] = [
    [0, "#070a1f", "#2a2350", "#46508c", 1], [5, "#0b1130", "#5a3f72", "#565a98", 1], [6.5, "#2c4a88", "#ffb48a", "#ffd2ae", 0.4],
    [9, "#1d62ae", "#f0cfa6", "#fff0d6", 0], [16, "#23579f", "#f7c890", "#ffe7bd", 0], [18.5, "#2b3c80", "#ff9a5e", "#ffb583", 0.35],
    [20, "#141b50", "#c2587a", "#a5688f", 0.85], [21.5, "#090c28", "#432c5e", "#4d5492", 1], [24, "#070a1f", "#2a2350", "#46508c", 1],
  ];
  const i = Math.max(0, keys.findIndex((k) => k[0] > h) - 1);
  const [a, b] = [keys[i], keys[i + 1] ?? keys[i]];
  const t = b[0] === a[0] ? 0 : (h - a[0]) / (b[0] - a[0]);
  const c = (p: string, q: string) => {
    const [x, y] = [parseInt(p.slice(1), 16), parseInt(q.slice(1), 16)];
    const ch = (s: number) => Math.round(mix((x >> s) & 255, (y >> s) & 255, t));
    return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
  };
  return { top: c(a[1], b[1]), low: c(a[2], b[2]), fog: c(a[3], b[3]), night: mix(a[4], b[4], t) };
}

export class StandIn implements ZionScene {
  private ctx: CanvasRenderingContext2D | null;
  private state: ZionState | null = null;
  private hour = 12;
  private cam: Cam = { ...WHOLE };
  private start: Cam = { ...WHOLE };
  private to: Cam = { ...WHOLE };
  private moveAt = 0;
  private moveFor = 1;
  private opened: { id: string; level: number | "all"; levels: number; t0: number; closing: boolean } | null = null;
  private riding: { name: RideName; t0: number; length: number; done: () => void } | null = null;
  private burnAt = -1;
  private seen: { id: string; sx: number; sy: number; r: number; d: number }[] = [];
  private frame = 0;
  private gone = false;
  private spots: Spot[] = spots(null);

  constructor(private canvas: HTMLCanvasElement, private small: boolean) {
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      // jsdom (the tests) has no picture to draw on, and says so loudly: it isn't asked.
      if (!/jsdom/.test(globalThis.navigator?.userAgent ?? "")) ctx = canvas.getContext("2d");
    } catch {
      ctx = null;
    }
    this.ctx = ctx;
    const tick = () => {
      if (this.gone) return;
      this.draw(performance.now());
      this.frame = (globalThis.requestAnimationFrame ?? ((f: () => void) => setTimeout(f, 33)))(tick) as number;
    };
    tick();
  }

  private size(): [number, number] {
    const r = this.canvas.getBoundingClientRect();
    return [r.width || this.canvas.width || 800, r.height || this.canvas.height || 600];
  }

  private wholeK() {
    const [w, h] = this.size();
    return Math.min(w / (WIDE * 2.15), h / (DEEP * 1.6));
  }

  show(state: ZionState, hour: number) {
    if (!this.state || this.state.skins.length !== state.skins.length) this.spots = spots(state);
    this.state = state;
    this.hour = ((hour % 24) + 24) % 24;
  }

  private moveTo(to: Cam, seconds = 1.6) {
    this.start = { ...this.cam };
    this.to = to;
    this.moveAt = performance.now();
    this.moveFor = seconds * 1000;
  }

  focus(id: string | null) {
    const s = id ? this.spots.find((x) => x.id === id) : null;
    this.moveTo(s ? { x: s.x, z: s.z, k: this.wholeK() * 4.2, lift: s.y * 0.5 } : { ...WHOLE });
  }

  open(id: string, level: number | "all", levels: number) {
    const was = this.opened?.id === id && !this.opened.closing;
    this.opened = { id, level, levels, t0: was ? this.opened!.t0 : performance.now(), closing: false };
    const s = this.spots.find((x) => x.id === id);
    if (s && !was) this.moveTo({ x: s.x, z: s.z, k: this.wholeK() * 6, lift: s.y * 0.5 }, 1.2);
  }

  close() {
    if (this.opened) this.opened = { ...this.opened, closing: true, t0: performance.now() };
    const s = this.opened && this.spots.find((x) => x.id === this.opened!.id);
    if (s) this.moveTo({ x: s.x, z: s.z, k: this.wholeK() * 4.2, lift: s.y * 0.5 }, 1.2);
  }

  ride(name: RideName, done: () => void) {
    this.opened = null;
    this.riding = { name, t0: performance.now(), length: name === "egg" ? 40000 : 22000, done };
  }

  stopRide() {
    const r = this.riding;
    this.riding = null;
    this.moveTo({ ...WHOLE }, 1.4);
    r?.done();
  }

  burning() {
    this.burnAt = performance.now();
    this.moveTo({ ...WHOLE }, 1.2);
  }

  from(): RideName | null {
    return this.riding?.name ?? null;
  }

  pick(x: number, y: number): string | null {
    let best: string | null = null, far = Infinity;
    for (const s of this.seen) {
      const d = Math.hypot(s.sx - x, s.sy - y);
      if (d < Math.max(12, s.r) && d < far) [best, far] = [s.id, d];
    }
    return best;
  }

  near(): string[] {
    const [w, h] = this.size();
    return this.seen
      .filter((s) => s.sx > 0 && s.sx < w && s.sy > 0 && s.sy < h)
      .sort((a, b) => Math.hypot(a.sx - w / 2, a.sy - h / 2) - Math.hypot(b.sx - w / 2, b.sy - h / 2))
      .slice(0, 24)
      .map((s) => s.id);
  }

  where(id: string): [number, number] | null {
    const s = this.seen.find((x) => x.id === id);
    return s ? [s.sx, s.sy] : null;
  }

  shot(): string | null {
    try {
      const [w, h] = [this.canvas.width, this.canvas.height];
      if (!w || !h || !this.ctx) return null;
      const out = document.createElement("canvas");
      out.width = 1000;
      out.height = Math.round((1000 * h) / w);
      out.getContext("2d")?.drawImage(this.canvas, 0, 0, out.width, out.height);
      return out.toDataURL("image/jpeg", 0.82);
    } catch {
      return null;
    }
  }

  destroy() {
    this.gone = true;
    (globalThis.cancelAnimationFrame ?? clearTimeout)(this.frame);
  }

  /** The camera now: a flight between two views, or the path of a ride. */
  private camAt(now: number): Cam {
    const whole = this.wholeK();
    const fill = (c: Cam): Cam => ({ ...c, k: c.k || whole });
    const r = this.riding;
    if (r) {
      const t = (now - r.t0) / r.length;
      if (t >= 1) {
        this.riding = null;
        this.moveTo({ ...WHOLE }, 1.4);
        r.done();
      } else return fill(this.ridePath(r.name, t, whole));
    }
    const t = ease((now - this.moveAt) / this.moveFor);
    const [a, b] = [fill(this.start), fill(this.to)];
    // Out and back in on a long flight, so the eye never loses where it is.
    const out = Math.sin(Math.PI * t) * Math.min(1, Math.hypot(a.x - b.x, a.z - b.z) / 500) * 0.45;
    return { x: mix(a.x, b.x, t), z: mix(a.z, b.z, t), k: mix(a.k, b.k, t) * (1 - out), lift: mix(a.lift, b.lift, t) };
  }

  private ridePath(name: RideName, t: number, whole: number): Cam {
    const at = (id: string) => this.spots.find((s) => s.id === id)!;
    const along = (ids: string[], t: number, k: number) => {
      const n = ids.length - 1, i = Math.min(n - 1, Math.floor(t * n)), f = ease(t * n - i);
      const [a, b] = [at(ids[i]), at(ids[i + 1])];
      return { x: mix(a.x, b.x, f), z: mix(a.z, b.z, f), k, lift: mix(a.y, b.y, f) * 0.5 + Math.sin(f * Math.PI) * 30 };
    };
    switch (name) {
      case "phoenix":
        return { x: Math.cos(t * Math.PI * 2) * 420, z: Math.sin(t * Math.PI * 2) * 280, k: whole * 2, lift: 260 };
      case "clinger": {
        const s = at("kettlery");
        return { x: s.x, z: s.z, k: whole * 7, lift: mix(-30, 260, ease(t)) };
      }
      case "swings":
        return along(["table", "pans", "kitchens", "exchange", "candling"], t, whole * 3.5);
      case "skiff":
        return { x: mix(-600, 600, t), z: Math.sin(t * 9) * 120 + 160, k: whole * 4, lift: -20 };
      case "drop": {
        const s = at("candling");
        return { x: s.x + t * 60, z: s.z, k: whole * 6, lift: mix(260, 20, ease(Math.min(1, t * 1.6))) + (t > 0.62 ? (t - 0.62) * 300 : 0) };
      }
      case "socketing": {
        const s = at("skull");
        return { x: s.x + Math.cos(t * 12) * 70, z: s.z + Math.sin(t * 12) * 40, k: whole * 5, lift: 200 };
      }
      default:
        return along(["ledges", "listening", "candling", "exchange", "kitchens", "pans", "table", "shellworks", "ledges"], t, whole * 3.2);
    }
  }

  private draw(now: number) {
    this.cam = this.camAt(now);
    const ctx = this.ctx;
    const [w, h] = this.size();
    const cam = this.cam;
    const P = (x: number, y: number, z: number): [number, number] => [
      w / 2 + (x - cam.x) * cam.k,
      h * 0.6 + (z - cam.z) * cam.k * 0.6 - (y - cam.lift) * cam.k * 0.5,
    ];
    const s = this.state;
    const fogTop = (s?.tide ?? 25) - 10;
    // Where each place stands on the screen, also without a picture, so it can be picked.
    this.seen = this.spots.map((p) => {
      const [sx, sy] = P(p.x, p.y, p.z);
      return { id: p.id, sx, sy, r: Math.max(10, p.r * cam.k), d: p.z };
    });
    if (!ctx) return;
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    if (this.canvas.width !== Math.round(w * dpr)) [this.canvas.width, this.canvas.height] = [Math.round(w * dpr), Math.round(h * dpr)];
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const col = hourColours(this.hour);
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, col.top);
    sky.addColorStop(1, col.low);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    // The Burning: a spark climbs, and a silent bloom of gold lights the fog from within.
    const bt = this.burnAt < 0 ? -1 : (now - this.burnAt) / 14000;
    const bloom = bt < 0.4 || bt > 1 ? 0 : Math.sin(((bt - 0.4) / 0.6) * Math.PI);
    if (bt > 1) this.burnAt = -1;
    if (bloom > 0) {
      const [bx, by] = P(STOP_AT.ledges[0] - 200, 420, STOP_AT.ledges[1]);
      const g = ctx.createRadialGradient(bx, by, 0, bx, by, Math.max(w, h) * (0.3 + bloom));
      g.addColorStop(0, `rgba(255,236,170,${bloom})`);
      g.addColorStop(0.35, `rgba(255,186,80,${0.8 * bloom})`);
      g.addColorStop(1, "rgba(255,140,60,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    // The far walls: a violet line.
    ctx.fillStyle = `rgba(120,80,150,${0.5 - col.night * 0.2})`;
    const [, wall] = P(0, 30, -DEEP * 1.25);
    ctx.fillRect(0, wall - 6 * cam.k * 10, w, 6 * cam.k * 10);
    const dark = Math.max(col.night * 0.6, bloom * 0.85);
    const towers = [...TOWERS].sort((a, b) => a.z - b.z);
    const t = now / 1000;
    for (const k of towers) {
      const [x0, yb] = P(k.x, fogTop - 30, k.z);
      const [, yt] = P(k.x, k.top, k.z);
      const r = k.r * cam.k;
      if (x0 + r < 0 || x0 - r > w || yb < 0) continue;
      for (let b = 0; b < k.bands; b++) {
        const y0 = mix(yb, yt, b / k.bands), y1 = mix(yb, yt, (b + 1) / k.bands);
        const hue = 8 + k.hue * 22 + (b % 2) * 8;
        ctx.fillStyle = `hsl(${hue} ${55 - dark * 40}% ${(b % 2 ? 42 : 52) * (1 - dark)}%)`;
        const lean = (b % 3 === 1 ? 0.12 : -0.06) * r;
        ctx.fillRect(x0 - r * (1 - b * 0.04) + lean, y1, 2 * r * (1 - b * 0.04), y0 - y1 + 1);
      }
      ctx.fillStyle = `hsl(${30 + k.hue * 10} 60% ${70 * (1 - dark)}%)`; // the crown in the sun
      ctx.fillRect(x0 - r * 1.15, yt - 2, 2.3 * r, 3);
      // fog piled against the foot
      ctx.fillStyle = col.fog.replace("rgb", "rgba").replace(")", ",0.55)");
      ctx.beginPath();
      ctx.ellipse(x0 + Math.sin(t * 0.3 + k.x) * 4 * cam.k, yb - 6 * cam.k, r * 2.2, 14 * cam.k, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // The fog itself, in layers that roll; a phone gets fewer.
    const layers = this.small ? 3 : 6;
    for (let l = 0; l < layers; l++) {
      const y = fogTop - l * 12;
      // lit from within by a Burning
      ctx.fillStyle = bloom > 0.05 ? `rgba(255,196,110,${0.16 + 0.3 * bloom})` : col.fog.replace("rgb", "rgba").replace(")", ",0.16)");
      for (let i = 0; i < (this.small ? 10 : 22); i++) {
        const fx = -WIDE * 1.3 + ((i * 137 + t * (6 + l * 2)) % (WIDE * 2.6));
        const fz = -DEEP + ((i * 211 + l * 97) % (DEEP * 2));
        const [sx, sy] = P(fx, y, fz);
        ctx.beginPath();
        ctx.ellipse(sx, sy, 160 * cam.k, 26 * cam.k, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // The skins and their tents; a tent glows at night like a lantern.
    for (const p of this.spots.filter((x) => x.kind === "skin")) {
      const sk = s?.skins.find((x) => x.id === p.id);
      const [sx, sy] = P(p.x, p.y, p.z);
      const sag = sk?.cut ? 10 : 0;
      ctx.fillStyle = sk?.cut ? "#7a4a3a" : "#b5825e";
      ctx.beginPath();
      ctx.ellipse(sx, sy + sag * cam.k, p.r * cam.k, p.r * 0.55 * cam.k, 0, 0, Math.PI * 2);
      ctx.fill();
      const glow = col.night > 0.5 ? `rgba(255,190,110,${0.5 * col.night})` : null;
      ctx.fillStyle = glow ?? ["#e8a33c", "#3d4f9a", "#b3324a", "#efe6d2", "#3f9a86"][(p.id.length * 7) % 5];
      ctx.beginPath();
      ctx.moveTo(sx - p.r * 0.8 * cam.k, sy);
      ctx.lineTo(sx, sy - p.r * 0.9 * cam.k);
      ctx.lineTo(sx + p.r * 0.8 * cam.k, sy);
      ctx.fill();
    }
    // The eggline: each cable hangs in its curve; a cut one ends at its masts.
    if (s) {
      ctx.lineWidth = Math.max(1, cam.k * 2);
      for (const [id, leg] of Object.entries(s.chain.legs)) {
        const [a, b] = [STOP_AT[leg.from], STOP_AT[leg.to]];
        if (!a || !b) continue;
        const [ax, ay] = P(a[0], 160, a[1]);
        const [bx, by] = P(b[0], 160, b[1]);
        const [mx, my] = [(ax + bx) / 2, (ay + by) / 2 + Math.hypot(bx - ax, by - ay) * 0.08];
        ctx.strokeStyle = leg.cut || leg.carries === 0 ? "#c0392b" : leg.wear > 60 ? "#d8a24a" : "#3b2a20";
        ctx.setLineDash(leg.cut ? [6, 6] : []);
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(mx, my, bx, by);
        ctx.stroke();
        ctx.setLineDash([]);
        if (leg.carries > 0) {
          for (let e = 0; e < 3; e++) {
            const q = (t * 0.06 + e / 3 + id.length * 0.1) % 1;
            const ex = (1 - q) * (1 - q) * ax + 2 * (1 - q) * q * mx + q * q * bx;
            const ey = (1 - q) * (1 - q) * ay + 2 * (1 - q) * q * my + q * q * by;
            ctx.fillStyle = "#ffe6b0";
            ctx.beginPath();
            ctx.arc(ex, ey + 3, Math.max(1.5, cam.k * 3), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }
    for (const p of this.spots.filter((x) => x.kind !== "skin")) {
      const [sx, sy] = P(p.x, p.y, p.z);
      const on = s?.chain.stops[p.id]?.on;
      const r = Math.max(4, p.r * cam.k * 0.5);
      if (p.id === "skull") {
        // the Guest's skull, tipped back: bone, two eye sockets for the flyers' gates, a crack patched with cloth
        ctx.fillStyle = `rgb(${Math.round(239 * (1 - dark * 0.6))},${Math.round(230 * (1 - dark * 0.6))},${Math.round(210 * (1 - dark * 0.6))})`;
        ctx.beginPath();
        ctx.ellipse(sx, sy, r * 1.3, r * 0.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#2b1a12";
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.ellipse(sx + side * r * 0.45, sy - r * 0.1, r * 0.22, r * 0.16, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = "#b3324a";
        ctx.fillRect(sx - r * 0.1, sy - r * 0.75, r * 0.2, r * 0.4);
        continue;
      }
      ctx.fillStyle = on ? "#ffd27a" : "#8a6a55";
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    if (bloom > 0 || (bt >= 0 && bt < 0.4)) this.drawBurning(ctx, P, bt);
    if (this.opened) this.drawOpen(ctx, P, now);
    if (this.riding) {
      ctx.fillStyle = "#fff4d8";
      ctx.beginPath();
      ctx.arc(w / 2, h * 0.58, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawBurning(ctx: CanvasRenderingContext2D, P: (x: number, y: number, z: number) => [number, number], bt: number) {
    const [x, z] = [STOP_AT.ledges[0] - 200, STOP_AT.ledges[1]];
    if (bt < 0.4) {
      const [sx, sy] = P(x, mix(180, 420, bt / 0.4), z);
      ctx.fillStyle = "#ffcf6a";
      ctx.beginPath();
      ctx.arc(sx, sy, 3 + (1 - bt / 0.4) * 3, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    // ash drifting down, and the glowing egg falling into a rider's net
    for (let i = 0; i < 60; i++) {
      const [sx, sy] = P(x + (dice(i) - 0.5) * 900, mix(420, 60, ((bt - 0.4) / 0.6 + dice(i * 3)) % 1), z + (dice(i * 7) - 0.5) * 500);
      ctx.fillStyle = "rgba(220,200,190,0.6)";
      ctx.fillRect(sx, sy, 2, 2);
    }
    const [ex, ey] = P(x, mix(420, 170, ease((bt - 0.4) / 0.6)), z);
    ctx.fillStyle = "#ffb43c";
    ctx.beginPath();
    ctx.ellipse(ex, ey, 5, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawOpen(ctx: CanvasRenderingContext2D, P: (x: number, y: number, z: number) => [number, number], now: number) {
    const o = this.opened!;
    const p = this.spots.find((s) => s.id === o.id);
    if (!p) return;
    let f = ease((now - o.t0) / 900);
    if (o.closing) {
      f = 1 - f;
      if (f <= 0) {
        this.opened = null;
        return;
      }
    }
    const [sx, sy] = P(p.x, p.y, p.z);
    const lw = 180 * f, lh = 34;
    for (let i = 0; i < o.levels; i++) {
      const lit = o.level === "all" || o.level === i;
      const y = sy - (i + 1) * (lh + 4) * f;
      ctx.fillStyle = lit ? "rgba(255,236,200,0.92)" : "rgba(120,90,80,0.35)";
      ctx.fillRect(sx - lw / 2, y, lw, lh * f);
      ctx.strokeStyle = "#6b3f2a";
      ctx.strokeRect(sx - lw / 2, y, lw, lh * f);
      if (lit && f > 0.8) {
        for (let k = 0; k < 4; k++) {
          ctx.fillStyle = "#5a3424";
          ctx.fillRect(sx - lw / 2 + 20 + k * 38 + Math.sin(now / 600 + k) * 4, y + lh - 16, 6, 12);
        }
      }
    }
  }
}
