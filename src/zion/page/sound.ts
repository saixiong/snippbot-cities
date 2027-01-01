/**
 * The city's sound, made on the spot with Web Audio: feet drumming on the skin in view (each skin has its own note),
 * the hum of cables (a chord in the Gale), cloth flapping in the wind, and bells in the fog. During a Burning the
 * drums stop. Nothing plays until the person turns it on.
 */
import type { ZionState } from "./types";

/** A skin's own note, in hertz: the 36 skins share a pentatonic ladder over two octaves. */
export const noteOf = (i: number) => 110 * Math.pow(2, [0, 2, 4, 7, 9][i % 5] / 12 + Math.floor(i / 5) / 3.5);

export class Sound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private hum: { osc: OscillatorNode[]; gain: GainNode } | null = null;
  private wind: GainNode | null = null;
  private timer = 0;
  private skin = 0;
  private mood = "still";
  private fog = 25;
  private crowd = 0.5;
  private silent = false;
  on = false;

  toggle(): boolean {
    if (!this.on) this.start();
    else this.stop();
    return this.on;
  }

  private start() {
    const Ctx = globalThis.AudioContext ?? (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = (this.ctx ??= new Ctx());
    void ctx.resume();
    this.master = ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(ctx.destination);
    const gain = ctx.createGain();
    gain.gain.value = 0.02;
    gain.connect(this.master);
    const osc = [55, 82.4, 110].map((f) => {
      const o = ctx.createOscillator();
      o.type = "triangle";
      o.frequency.value = f;
      o.connect(gain);
      o.start();
      return o;
    });
    this.hum = { osc, gain };
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 700;
    this.wind = ctx.createGain();
    this.wind.gain.value = 0.01;
    src.connect(band).connect(this.wind).connect(this.master);
    src.start();
    this.on = true;
    this.timer = setInterval(() => this.beat(), 260) as unknown as number;
  }

  private stop() {
    clearInterval(this.timer);
    this.hum?.osc.forEach((o) => o.stop());
    this.master?.disconnect();
    this.hum = null;
    this.on = false;
  }

  /** What is heard follows the city: the skin looked at, the mood, the fog, how busy it is. */
  follow(state: ZionState, skin: number, hour: number) {
    this.skin = skin;
    this.mood = state.mood;
    this.fog = state.tide;
    this.crowd = hour > 7 && hour < 22 ? 0.8 : 0.2;
    if (!this.hum || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.hum.gain.gain.setTargetAtTime(this.mood === "gale" ? 0.09 : 0.02, t, 1.5);
    this.wind?.gain.setTargetAtTime(this.mood === "gale" ? 0.12 : 0.015, t, 1.5);
  }

  /** The drums stop for a Burning. */
  hush(seconds: number) {
    this.silent = true;
    setTimeout(() => (this.silent = false), seconds * 1000);
  }

  private beat() {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const t = ctx.currentTime;
    if (!this.silent && Math.random() < this.crowd * 0.7) this.drum(noteOf(this.skin), t, 0.25);
    if (this.fog > 35 && Math.random() < 0.03) this.bell(t);
  }

  private drum(f: number, t: number, loud: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(f * 1.6, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.08);
    g.gain.setValueAtTime(loud, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    o.connect(g).connect(this.master!);
    o.start(t);
    o.stop(t + 0.4);
  }

  private bell(t: number) {
    const ctx = this.ctx!;
    for (const [k, loud] of [[1, 0.12], [2.76, 0.05], [5.4, 0.03]] as const) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 392 * k;
      g.gain.setValueAtTime(loud, t);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 3);
      o.connect(g).connect(this.master!);
      o.start(t);
      o.stop(t + 3);
    }
  }
}
