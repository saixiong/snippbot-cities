/**
 * Sound that carries the place: the note of the district the eye is in (hummed by its wind-pods), water near the
 * Underglow, chorus frogs at night (silent in the Hush), and at the Kindling the hum of the crowd swelling as the
 * light comes down. Made in the browser with WebAudio, nothing loaded; it starts only after a click, as browsers want.
 */
export interface Ear {
  district: string;
  note: number;
  night: number;
  kindle: number;
  water: number;
}

export class Sound {
  private ctx: AudioContext | null = null;
  private pod: OscillatorNode | null = null;
  private podGain: GainNode | null = null;
  private crowd: OscillatorNode[] = [];
  private crowdGain: GainNode | null = null;
  private water: GainNode | null = null;
  private frogs: GainNode | null = null;
  private nextFrog = 0;
  on = false;

  /** Starts it, from a click. */
  start(notes: readonly number[]) {
    if (this.ctx) {
      void this.ctx.resume();
      this.on = true;
      return;
    }
    const Ctx = (globalThis as { AudioContext?: typeof AudioContext }).AudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;
    const out = ctx.createGain();
    out.gain.value = 0.5;
    out.connect(ctx.destination);
    // The district's note, hummed by wind-pods: a soft sine with a slow swell.
    this.pod = ctx.createOscillator();
    this.pod.type = "sine";
    this.podGain = ctx.createGain();
    this.podGain.gain.value = 0;
    this.pod.connect(this.podGain).connect(out);
    this.pod.start();
    // The crowd at the Kindling: every district's note at once, low.
    this.crowdGain = ctx.createGain();
    this.crowdGain.gain.value = 0;
    this.crowdGain.connect(out);
    for (const n of notes) {
      const o = ctx.createOscillator();
      o.type = "triangle";
      o.frequency.value = n / 2;
      o.connect(this.crowdGain);
      o.start();
      this.crowd.push(o);
    }
    // Water: noise through a low filter.
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const low = ctx.createBiquadFilter();
    low.type = "lowpass";
    low.frequency.value = 500;
    this.water = ctx.createGain();
    this.water.gain.value = 0;
    src.connect(low).connect(this.water).connect(out);
    src.start();
    this.frogs = ctx.createGain();
    this.frogs.gain.value = 0.25;
    this.frogs.connect(out);
    this.on = true;
  }

  stop() {
    this.on = false;
    void this.ctx?.suspend();
  }

  /** Each picture: where the eye is, and whether it is the Hush. */
  hear(ear: Ear, hush: boolean) {
    const ctx = this.ctx;
    if (!ctx || !this.on) return;
    const t = ctx.currentTime;
    if (this.pod && this.podGain && ear.note) {
      this.pod.frequency.setTargetAtTime(ear.note, t, 0.6);
      const swell = 0.03 + 0.015 * Math.sin(t * 0.7);
      this.podGain.gain.setTargetAtTime(ear.kindle > 0 ? 0.01 : swell, t, 0.5);
    }
    this.crowdGain?.gain.setTargetAtTime(ear.kindle > 0 && ear.kindle < 1.05 ? 0.035 * Math.sin(Math.PI * Math.min(1, ear.kindle)) + 0.01 : 0, t, 0.4);
    this.water?.gain.setTargetAtTime(0.02 + 0.08 * ear.water, t, 0.5);
    // Chorus frogs: one starts, and others answer in rings. Silent in the Hush.
    if (ear.night > 0.5 && !hush && t > this.nextFrog && this.frogs) {
      const rings = 3 + Math.floor(Math.random() * 4);
      for (let k = 0; k < rings; k++) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = "square";
        o.frequency.value = 600 + Math.random() * 500;
        const at = t + k * 0.16;
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(0.03 / (k + 1), at + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, at + 0.09);
        o.connect(g).connect(this.frogs);
        o.start(at);
        o.stop(at + 0.12);
      }
      this.nextFrog = t + 1.2 + Math.random() * 2.5;
    }
  }

  dispose() {
    void this.ctx?.close();
    this.ctx = null;
  }
}
