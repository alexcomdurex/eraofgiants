// Web Audio engine: synthesized dinosaur calls (3D positioned) + procedural ambience.
// Browser-only; everything is created lazily on first use.
import type { DinoSpec } from "../data/dinos";
import type { CallKind } from "../sim/calls";
import type { Mix } from "../sim/soundscape";
import { spatial, type Ear, type Pos } from "./spatial";
import { callShape, voiceFor, type Voice } from "./voices";

const MUTE_KEY = "eog:muted";
const MAX_VOICES = 10;

type Placed = { pos: Pos; ref: number; pan: StereoPannerNode; dist: GainNode };

class AudioEngine {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private amb!: GainNode;
  private muffle!: BiquadFilterNode;
  private white!: AudioBuffer;
  private brown!: AudioBuffer;
  private curves = new Map<number, Float32Array<ArrayBuffer>>();
  private live = 0;
  private ambience: Ambience | null = null;
  private ear: Ear = { x: 0, y: 0, z: 0, yaw: 0 };
  private placed = new Set<Placed>();
  muted = typeof localStorage !== "undefined" && localStorage.getItem(MUTE_KEY) === "1";

  private ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    if (typeof window === "undefined") return null;
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    const ctx = new Ctor();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp).connect(ctx.destination);
    this.sfx = ctx.createGain();
    this.sfx.connect(this.master);
    this.muffle = ctx.createBiquadFilter();
    this.muffle.type = "lowpass";
    this.muffle.frequency.value = 20000;
    this.muffle.connect(this.master);
    this.amb = ctx.createGain();
    this.amb.gain.value = 0.55;
    this.amb.connect(this.muffle);
    this.white = makeNoise(ctx, false);
    this.brown = makeNoise(ctx, true);
    return ctx;
  }

  /** Call from a user gesture so browsers allow playback. */
  unlock() {
    const ctx = this.ensure();
    if (ctx && ctx.state === "suspended") void ctx.resume();
  }

  setMuted(m: boolean) {
    this.muted = m;
    try { localStorage.setItem(MUTE_KEY, m ? "1" : "0"); } catch { /* private mode */ }
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.05);
    if (!m) this.unlock();
  }

  /** Moves the ear (player's head, facing the camera direction) and re-places every live call. */
  setListener(x: number, y: number, z: number, yaw: number) {
    if (![x, y, z, yaw].every(Number.isFinite)) return;
    this.ear = { x, y, z, yaw };
    if (!this.ctx) return;
    for (const p of this.placed) this.place(p, false);
  }

  private place(p: Placed, now: boolean) {
    const { pan, gain } = spatial(this.ear, p.pos, p.ref);
    if (now || !this.ctx) { p.pan.pan.value = pan; p.dist.gain.value = gain; return; }
    const t = this.ctx.currentTime;
    p.pan.pan.setTargetAtTime(pan, t, 0.06);
    p.dist.gain.setTargetAtTime(gain, t, 0.06);
  }

  /** Underwater muffling of the whole ambience bed. */
  setUnderwater(on: boolean) {
    if (!this.ctx) return;
    this.muffle.frequency.setTargetAtTime(on ? 650 : 20000, this.ctx.currentTime, 0.25);
  }

  /** Menu voice preview: unmutes if needed and waits for the audio context before playing. */
  async preview(kind: CallKind, spec: DinoSpec, len: number) {
    if (this.muted) this.setMuted(false);
    const ctx = this.ensure();
    if (!ctx) return false;
    if (ctx.state !== "running") { try { await ctx.resume(); } catch { return false; } }
    this.playCall(kind, spec, len, null);
    return true;
  }

  /** Play a dinosaur call. `pos` null = the player's own voice (not positioned). */
  playCall(kind: CallKind, spec: DinoSpec, len: number, pos: Pos | null, listenerDist = 0) {
    const ctx = this.ensure();
    if (!ctx || this.muted || ctx.state !== "running") return;
    if (pos && listenerDist > 260) return;
    if (this.live >= MAX_VOICES) return;
    const voice = voiceFor(spec, len);
    const shape = callShape(kind, len);
    const sizeLoud = Math.min(1, 0.45 + len / 18);
    const out = ctx.createGain();
    out.gain.value = shape.loud * sizeLoud * (pos ? 1 : 0.75);
    let placed: Placed | null = null;
    if (pos) {
      placed = { pos: { ...pos }, ref: 8 + len * 3, pan: ctx.createStereoPanner(), dist: ctx.createGain() };
      this.place(placed, true);
      out.connect(placed.dist).connect(placed.pan).connect(this.sfx);
      this.placed.add(placed);
    } else out.connect(this.sfx);

    const growl = Math.max(0, Math.min(1, voice.growl + shape.growlAdd));
    const curve = this.curve(Math.min(1, shape.drive + voice.drive));
    const t0 = ctx.currentTime + 0.02;
    let end = t0;
    this.live++;
    for (const s of shape.syllables) {
      const t = t0 + s.at;
      const te = t + s.dur;
      end = Math.max(end, te);
      const jitter = 1 + (Math.random() - 0.5) * 0.06;
      this.syllable(ctx, voice, out, t, te, s.p0 * jitter, s.p1 * jitter, s.gain, s.attack, shape.noiseMul, growl, curve);
    }
    setTimeout(() => {
      out.disconnect();
      if (placed) { placed.dist.disconnect(); placed.pan.disconnect(); this.placed.delete(placed); }
      this.live--;
    }, (end - ctx.currentTime + 0.4) * 1000);
  }

  private syllable(
    ctx: AudioContext, v: Voice, out: AudioNode, t: number, te: number,
    p0: number, p1: number, gain: number, attack: number, noiseMul: number, growl: number, curve: Float32Array<ArrayBuffer>,
  ) {
    const sum = ctx.createGain();
    const stops: AudioScheduledSourceNode[] = [];
    const f0 = v.f0 * p0, f1 = v.f0 * p1;

    const osc = (type: OscillatorType, mul: number, g: number, detune = 0) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f0 * mul, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * mul), te);
      o.detune.value = detune;
      const og = ctx.createGain();
      og.gain.value = g;
      o.connect(og).connect(sum);
      stops.push(o);
      return o;
    };
    const main = osc(v.wave, 1, 0.6);
    const thick = osc("sawtooth", 1.003, 0.3, 9);
    if (v.sub > 0) osc("sine", 0.5, v.sub);
    if (v.vibrato > 0) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 5 + Math.random() * 2;
      const lg = ctx.createGain();
      lg.gain.value = v.vibrato;
      lfo.connect(lg);
      lg.connect(main.detune);
      lg.connect(thick.detune);
      stops.push(lfo);
    }
    if (v.noise * noiseMul > 0.01) {
      const n = ctx.createBufferSource();
      n.buffer = this.white;
      n.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass"; bp.frequency.value = v.noiseHz; bp.Q.value = 0.8;
      const ng = ctx.createGain();
      ng.gain.value = v.noise * noiseMul * 0.9;
      n.connect(bp).connect(ng).connect(sum);
      stops.push(n);
    }

    // growl = fast amplitude modulation (rough throat rattle)
    const am = ctx.createGain();
    am.gain.value = 1 - growl * 0.5;
    if (growl > 0) {
      const lfo = ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.value = 26 + Math.random() * 14;
      const lg = ctx.createGain();
      lg.gain.value = growl * 0.5;
      lfo.connect(lg).connect(am.gain);
      stops.push(lfo);
    }
    const shaper = ctx.createWaveShaper();
    shaper.curve = curve;
    sum.connect(am).connect(shaper);

    // vocal tract: two formants + a softened direct path
    const env = ctx.createGain();
    for (const [freq, g] of [[v.f1, 1], [v.f2, 0.6]] as const) {
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass"; bp.frequency.value = freq; bp.Q.value = v.q;
      const fg = ctx.createGain();
      fg.gain.value = g * 1.6;
      shaper.connect(bp).connect(fg).connect(env);
    }
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass"; lp.frequency.value = v.f2 * 1.4;
    const lg = ctx.createGain();
    lg.gain.value = 0.35;
    shaper.connect(lp).connect(lg).connect(env);

    const peak = gain * 0.5;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(peak, t + attack);
    env.gain.setValueAtTime(peak, Math.max(t + attack, te - (te - t) * 0.35));
    env.gain.exponentialRampToValueAtTime(0.0001, te + 0.08);
    env.connect(out);

    for (const s of stops) { s.start(t); s.stop(te + 0.12); }
    main.onended = () => { sum.disconnect(); env.disconnect(); shaper.disconnect(); am.disconnect(); };
  }

  private curve(drive: number) {
    const key = Math.round(drive * 10);
    let c = this.curves.get(key);
    if (!c) {
      const k = 1 + key * 4;
      c = new Float32Array(1024);
      for (let i = 0; i < 1024; i++) {
        const x = (i / 1023) * 2 - 1;
        c[i] = Math.tanh(k * x) / Math.tanh(k);
      }
      this.curves.set(key, c);
    }
    return c;
  }

  startAmbience() {
    const ctx = this.ensure();
    if (!ctx || this.ambience) return;
    this.ambience = new Ambience(ctx, this.amb, this.white, this.brown);
  }

  stopAmbience() {
    this.ambience?.stop();
    this.ambience = null;
  }

  updateAmbience(mix: Mix, sleeping: boolean, dt: number) {
    if (!this.ctx || this.ctx.state !== "running" || this.muted) return;
    this.setUnderwater(mix.underwater > 0.5);
    this.ambience?.update(mix, sleeping, dt);
  }
}

function makeNoise(ctx: AudioContext, brown: boolean) {
  const len = ctx.sampleRate * 3;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
    else d[i] = w;
  }
  return buf;
}

class Ambience {
  private nodes: AudioNode[] = [];
  private srcs: AudioScheduledSourceNode[] = [];
  private wind: GainNode; private surf: GainNode; private insects: GainNode; private under: GainNode; private rain: GainNode;
  private out: GainNode;
  private birdT = 2; private gullT = 4; private bubbleT = 1;

  constructor(private ctx: AudioContext, dest: AudioNode, white: AudioBuffer, brown: AudioBuffer) {
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.gain.setTargetAtTime(1, ctx.currentTime, 1.5);
    this.out.connect(dest);

    const loop = (buf: AudioBuffer) => {
      const s = ctx.createBufferSource();
      s.buffer = buf; s.loop = true;
      s.start(ctx.currentTime, Math.random() * 2);
      this.srcs.push(s);
      return s;
    };
    const filter = (type: BiquadFilterType, f: number, q = 0.7) => {
      const b = ctx.createBiquadFilter();
      b.type = type; b.frequency.value = f; b.Q.value = q;
      this.nodes.push(b);
      return b;
    };
    const gain = (v: number) => { const g = ctx.createGain(); g.gain.value = v; this.nodes.push(g); return g; };
    const lfo = (hz: number, depth: number, target: AudioParam, type: OscillatorType = "sine") => {
      const o = ctx.createOscillator();
      o.type = type; o.frequency.value = hz;
      const g = gain(depth);
      o.connect(g).connect(target);
      o.start();
      this.srcs.push(o);
    };

    // wind: brown noise with slow gusts and a moving whistle band
    this.wind = gain(0);
    const gust = gain(0.6);
    const wbp = filter("bandpass", 600, 0.9);
    loop(brown).connect(filter("lowpass", 900)).connect(gust).connect(this.wind);
    loop(white).connect(wbp).connect(gain(0.05)).connect(gust);
    lfo(0.07, 0.4, gust.gain);
    lfo(0.05, 250, wbp.frequency);

    // surf: low rumble swelling like waves + foam hiss
    this.surf = gain(0);
    const swell = gain(0.55);
    loop(brown).connect(filter("lowpass", 700)).connect(swell);
    loop(white).connect(filter("highpass", 2500)).connect(gain(0.07)).connect(swell);
    swell.connect(this.surf);
    lfo(0.11, 0.45, swell.gain);

    // insects: narrow high band chopped quickly, pulsing slowly (cicadas/crickets)
    this.insects = gain(0);
    const chop = gain(0.5);
    const pulse = gain(0.5);
    loop(white).connect(filter("bandpass", 4600, 9)).connect(chop).connect(pulse).connect(this.insects);
    lfo(19, 0.5, chop.gain, "square");
    lfo(0.23, 0.5, pulse.gain);

    // underwater: deep muffled rumble
    this.under = gain(0);
    loop(brown).connect(filter("lowpass", 220)).connect(this.under);

    // rain: soft hiss with a low patter
    this.rain = gain(0);
    loop(white).connect(filter("bandpass", 1800, 0.6)).connect(gain(0.6)).connect(this.rain);
    loop(brown).connect(filter("lowpass", 400)).connect(gain(0.5)).connect(this.rain);

    for (const g of [this.wind, this.surf, this.insects, this.under, this.rain]) g.connect(this.out);
  }

  update(m: Mix, sleeping: boolean, dt: number) {
    const t = this.ctx.currentTime;
    const sl = sleeping ? 0.55 : 1;
    const uw = m.underwater > 0.5;
    this.wind.gain.setTargetAtTime((uw ? 0 : m.wind * 0.55) * sl, t, 1.2);
    this.surf.gain.setTargetAtTime((uw ? 0.15 : m.surf * 0.6) * sl, t, 1.2);
    this.insects.gain.setTargetAtTime((uw ? 0 : m.insects * 0.09) * sl, t, 1.2);
    this.under.gain.setTargetAtTime(uw ? 0.8 : 0, t, 0.4);
    this.rain.gain.setTargetAtTime((uw ? 0.05 : m.rain * 0.35) * sl, t, 1.5);

    if (!uw) {
      this.birdT -= dt * (0.2 + m.birds);
      if (m.birds > 0.15 && this.birdT <= 0) { this.birdT = 2 + Math.random() * 5; this.bird(m.birds * sl); }
      this.gullT -= dt;
      if (m.gulls > 0.15 && this.gullT <= 0) { this.gullT = 5 + Math.random() * 9; this.gull(m.gulls * sl); }
    } else {
      this.bubbleT -= dt;
      if (this.bubbleT <= 0) { this.bubbleT = 0.3 + Math.random() * 1.5; this.bubble(); }
    }
  }

  private oneShot(build: (t: number, out: GainNode) => number, vol: number) {
    const ctx = this.ctx;
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.6 - 0.8;
    const g = ctx.createGain();
    g.gain.value = vol;
    g.connect(pan).connect(this.out);
    const dur = build(ctx.currentTime + 0.01, g);
    setTimeout(() => { g.disconnect(); pan.disconnect(); }, (dur + 0.3) * 1000);
  }

  // a short song of 3–6 whistled notes
  private bird(level: number) {
    this.oneShot((t0, out) => {
      const o = this.ctx.createOscillator();
      o.type = "sine";
      const env = this.ctx.createGain();
      env.gain.value = 0;
      o.connect(env).connect(out);
      const base = 2200 + Math.random() * 2000;
      const notes = 3 + Math.floor(Math.random() * 4);
      let t = t0;
      for (let i = 0; i < notes; i++) {
        const d = 0.06 + Math.random() * 0.1;
        const f = base * (0.8 + Math.random() * 0.5);
        o.frequency.setValueAtTime(f, t);
        o.frequency.exponentialRampToValueAtTime(f * (Math.random() < 0.5 ? 1.35 : 0.75), t + d);
        env.gain.setValueAtTime(0, t);
        env.gain.linearRampToValueAtTime(0.08, t + 0.012);
        env.gain.linearRampToValueAtTime(0, t + d);
        t += d + 0.03 + Math.random() * 0.06;
      }
      o.start(t0); o.stop(t + 0.05);
      return t - t0;
    }, Math.min(1, level));
  }

  // seagull cry: descending nasal "kyow" ×2–3
  private gull(level: number) {
    this.oneShot((t0, out) => {
      const o = this.ctx.createOscillator();
      o.type = "sawtooth";
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass"; bp.frequency.value = 1800; bp.Q.value = 3;
      const env = this.ctx.createGain();
      env.gain.value = 0;
      o.connect(bp).connect(env).connect(out);
      const n = 2 + Math.floor(Math.random() * 2);
      let t = t0;
      for (let i = 0; i < n; i++) {
        o.frequency.setValueAtTime(1350, t);
        o.frequency.exponentialRampToValueAtTime(800, t + 0.32);
        env.gain.setValueAtTime(0, t);
        env.gain.linearRampToValueAtTime(0.05, t + 0.04);
        env.gain.linearRampToValueAtTime(0, t + 0.32);
        t += 0.42;
      }
      o.start(t0); o.stop(t);
      return t - t0;
    }, Math.min(1, level) * 0.8);
  }

  private bubble() {
    this.oneShot((t0, out) => {
      const o = this.ctx.createOscillator();
      o.type = "sine";
      const f = 300 + Math.random() * 500;
      o.frequency.setValueAtTime(f, t0);
      o.frequency.exponentialRampToValueAtTime(f * 2.2, t0 + 0.08);
      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.12, t0);
      env.gain.exponentialRampToValueAtTime(0.001, t0 + 0.1);
      o.connect(env).connect(out);
      o.start(t0); o.stop(t0 + 0.12);
      return 0.12;
    }, 0.6);
  }

  stop() {
    const t = this.ctx.currentTime;
    this.out.gain.setTargetAtTime(0, t, 0.3);
    setTimeout(() => {
      for (const s of this.srcs) { try { s.stop(); } catch { /* already stopped */ } }
      for (const n of this.nodes) n.disconnect();
      this.out.disconnect();
    }, 1500);
  }
}

export const audio = new AudioEngine();
