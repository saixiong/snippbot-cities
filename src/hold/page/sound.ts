/**
 * Northhold's sound, made in the browser: wind outside the walls (loud in a blizzard, soft when it is clear, muffled
 * inside a building), the hum of the streets by day, a bell when the watch changes at 0, 8 and 16, and drums on
 * Kingsnight. Nothing plays until the person turns it on.
 */
import type { Weather } from "./types";

export interface Heard {
  weather: Weather;
  hour: number;
  inside: boolean;
  kingsnight: boolean;
}
const WIND: Record<Weather, number> = { clear: 0.05, cloud: 0.08, snow: 0.12, frost: 0.1, blizzard: 0.32 };

/** How loud each part is for what is on the screen: a pure function, tested without a browser. */
export function loudness(h: Heard): { wind: number; hum: number; drums: number } {
  const day = h.hour % 24 >= 7 && h.hour % 24 < 21;
  return {
    wind: WIND[h.weather] * (h.inside ? 0.25 : 1),
    hum: (day ? 0.06 : 0.015) * (h.inside ? 0.5 : 1),
    drums: h.kingsnight ? 0.25 : 0,
  };
}

export class Sound {
  private ctx: AudioContext | null = null;
  private wind: GainNode | null = null;
  private hum: GainNode | null = null;
  private drums = 0;
  private lastHour = -1;
  private heard: Heard | null = null;

  get on() {
    return this.ctx !== null;
  }

  start() {
    if (this.ctx) return;
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const band = (freq: number, q: number) => {
      const src = ctx.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(f).connect(g).connect(ctx.destination);
      src.start();
      return g;
    };
    this.wind = band(500, 0.6);
    this.hum = band(180, 1.4);
    if (this.heard) this.update(this.heard);
  }

  stop() {
    void this.ctx?.close();
    this.ctx = this.wind = this.hum = null;
    clearInterval(this.drums);
    this.drums = 0;
  }

  private ring(freq: number, length: number, loud: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = freq;
    g.gain.setValueAtTime(loud, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + length);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + length);
  }

  update(h: Heard) {
    this.heard = h;
    const ctx = this.ctx;
    if (!ctx || !this.wind || !this.hum) return;
    const l = loudness(h);
    this.wind.gain.setTargetAtTime(l.wind, ctx.currentTime, 1.5);
    this.hum.gain.setTargetAtTime(l.hum, ctx.currentTime, 1.5);
    const hour = Math.floor(h.hour);
    if (hour !== this.lastHour && this.lastHour >= 0 && hour % 8 === 0) this.ring(660, 2.5, 0.12);
    this.lastHour = hour;
    if (l.drums && !this.drums) this.drums = window.setInterval(() => this.ring(70, 0.4, 0.3), 700);
    if (!l.drums && this.drums) {
      clearInterval(this.drums);
      this.drums = 0;
    }
  }
}
