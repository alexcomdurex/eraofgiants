// Per-species voice + per-call shape. Numbers only; the engine turns them into sound.
import type { DinoSpec, Plan } from "../data/dinos";
import type { CallKind } from "../sim/calls";

export type Voice = {
  f0: number; wave: OscillatorType; f1: number; f2: number; q: number;
  noise: number; noiseHz: number; growl: number; vibrato: number; sub: number;
};

type PlanVoice = { pitch: number; wave: OscillatorType; f1: number; f2: number; q: number; noise: number; noiseHz: number; growl: number; vibrato: number };

const PLAN: Record<Plan, PlanVoice> = {
  raptor: { pitch: 1.7, wave: "sawtooth", f1: 1700, f2: 3200, q: 6, noise: 0.4, noiseHz: 3000, growl: 0.15, vibrato: 25 },
  theropod: { pitch: 0.85, wave: "sawtooth", f1: 380, f2: 950, q: 4, noise: 0.6, noiseHz: 700, growl: 0.55, vibrato: 10 },
  spinosaurid: { pitch: 0.95, wave: "sawtooth", f1: 520, f2: 1250, q: 5, noise: 0.5, noiseHz: 900, growl: 0.35, vibrato: 18 },
  ornithomimid: { pitch: 1.7, wave: "triangle", f1: 1200, f2: 2500, q: 7, noise: 0.12, noiseHz: 2200, growl: 0, vibrato: 30 },
  hadrosaur: { pitch: 1.05, wave: "sawtooth", f1: 420, f2: 840, q: 9, noise: 0.06, noiseHz: 600, growl: 0, vibrato: 14 },
  stegosaur: { pitch: 0.7, wave: "sawtooth", f1: 260, f2: 620, q: 4, noise: 0.45, noiseHz: 400, growl: 0.3, vibrato: 6 },
  ceratopsian: { pitch: 0.75, wave: "sawtooth", f1: 320, f2: 720, q: 5, noise: 0.35, noiseHz: 500, growl: 0.25, vibrato: 8 },
  ankylosaur: { pitch: 0.65, wave: "square", f1: 240, f2: 560, q: 4, noise: 0.5, noiseHz: 350, growl: 0.35, vibrato: 5 },
  psittacosaur: { pitch: 2, wave: "triangle", f1: 1500, f2: 2800, q: 7, noise: 0.12, noiseHz: 2500, growl: 0, vibrato: 35 },
  crocodilian: { pitch: 0.5, wave: "square", f1: 180, f2: 420, q: 3, noise: 0.75, noiseHz: 1800, growl: 0.6, vibrato: 4 },
};

export function voiceFor(spec: DinoSpec, len: number): Voice {
  const v = PLAN[spec.plan];
  const L = Math.max(0.5, len);
  const f0 = Math.max(32, Math.min(700, (520 / Math.pow(L, 0.7)) * v.pitch));
  const fScale = Math.max(0.55, Math.min(1.8, Math.pow(6 / L, 0.3)));
  return {
    f0, wave: v.wave, f1: v.f1 * fScale, f2: v.f2 * fScale, q: v.q,
    noise: v.noise, noiseHz: v.noiseHz * fScale, growl: v.growl, vibrato: v.vibrato,
    sub: L > 6 ? Math.min(0.8, (L - 6) / 10) : 0,
  };
}

export type Syllable = { at: number; dur: number; p0: number; p1: number; gain: number; attack: number };
export type CallShape = { syllables: Syllable[]; noiseMul: number; growlAdd: number; drive: number; loud: number };

export function callShape(kind: CallKind): CallShape {
  switch (kind) {
    case "friendly":
      return {
        syllables: [
          { at: 0, dur: 0.3, p0: 1, p1: 1.3, gain: 0.7, attack: 0.05 },
          { at: 0.42, dur: 0.36, p0: 1.05, p1: 1.38, gain: 0.6, attack: 0.05 },
        ],
        noiseMul: 0.35, growlAdd: -1, drive: 0.15, loud: 0.6,
      };
    case "threat":
      return {
        syllables: [{ at: 0, dur: 1.7, p0: 1, p1: 0.66, gain: 1, attack: 0.2 }],
        noiseMul: 1.5, growlAdd: 0.6, drive: 1, loud: 1,
      };
    case "neutral":
      return {
        syllables: [{ at: 0, dur: 0.85, p0: 1, p1: 0.93, gain: 0.85, attack: 0.09 }],
        noiseMul: 1, growlAdd: 0, drive: 0.4, loud: 0.75,
      };
    case "alert":
      return {
        syllables: [0, 0.27, 0.54].map((at) => ({ at, dur: 0.17, p0: 1.45, p1: 1.22, gain: 0.95, attack: 0.012 })),
        noiseMul: 0.8, growlAdd: 0, drive: 0.6, loud: 0.9,
      };
  }
}

/** Total length (s) of a call, used for the roar animation. */
export function callDuration(kind: CallKind) {
  const s = callShape(kind).syllables;
  const last = s[s.length - 1]!;
  return last.at + last.dur;
}
