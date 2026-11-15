// Per-species voice + per-call shape. Numbers only; the engine turns them into sound.
// Body size is the main driver: small animals = high, fast, chirpy calls;
// big animals = deep, slow, rumbling roars. The body plan only colours the timbre.
import type { DinoSpec, Plan } from "../data/dinos";
import type { CallKind } from "../sim/calls";

export type Voice = {
  f0: number; wave: OscillatorType; f1: number; f2: number; q: number;
  noise: number; noiseHz: number; growl: number; vibrato: number; sub: number;
  tempo: number; // > 1 = slower, longer calls (big animals)
  drive: number; // extra distortion (keeps deep voices audible on small speakers)
};

type PlanVoice = { pitch: number; wave: OscillatorType; f1: number; f2: number; q: number; noise: number; noiseHz: number; growl: number; vibrato: number };

// pitch is a small timbre tweak (0.85–1.15) so size always decides high vs. low.
const PLAN: Record<Plan, PlanVoice> = {
  raptor: { pitch: 1.12, wave: "sawtooth", f1: 1700, f2: 3200, q: 6, noise: 0.4, noiseHz: 3000, growl: 0.15, vibrato: 25 },
  theropod: { pitch: 0.92, wave: "sawtooth", f1: 380, f2: 950, q: 4, noise: 0.6, noiseHz: 700, growl: 0.55, vibrato: 10 },
  spinosaurid: { pitch: 0.97, wave: "sawtooth", f1: 520, f2: 1250, q: 5, noise: 0.5, noiseHz: 900, growl: 0.35, vibrato: 18 },
  ornithomimid: { pitch: 1.1, wave: "triangle", f1: 1200, f2: 2500, q: 7, noise: 0.12, noiseHz: 2200, growl: 0, vibrato: 30 },
  hadrosaur: { pitch: 1.0, wave: "sawtooth", f1: 420, f2: 840, q: 9, noise: 0.06, noiseHz: 600, growl: 0, vibrato: 14 },
  stegosaur: { pitch: 0.9, wave: "sawtooth", f1: 260, f2: 620, q: 4, noise: 0.45, noiseHz: 400, growl: 0.3, vibrato: 6 },
  ceratopsian: { pitch: 0.92, wave: "sawtooth", f1: 320, f2: 720, q: 5, noise: 0.35, noiseHz: 500, growl: 0.25, vibrato: 8 },
  ankylosaur: { pitch: 0.88, wave: "square", f1: 240, f2: 560, q: 4, noise: 0.5, noiseHz: 350, growl: 0.35, vibrato: 5 },
  psittacosaur: { pitch: 1.15, wave: "triangle", f1: 1500, f2: 2800, q: 7, noise: 0.12, noiseHz: 2500, growl: 0, vibrato: 35 },
  // sauropods: deep booming honks (resonant, little rasp)
  sauropod: { pitch: 0.95, wave: "triangle", f1: 300, f2: 720, q: 9, noise: 0.18, noiseHz: 320, growl: 0, vibrato: 7 },
  prosauropod: { pitch: 1.0, wave: "sawtooth", f1: 620, f2: 1400, q: 6, noise: 0.25, noiseHz: 900, growl: 0.1, vibrato: 16 },
  therizinosaur: { pitch: 0.95, wave: "sawtooth", f1: 460, f2: 1100, q: 5, noise: 0.55, noiseHz: 1300, growl: 0.25, vibrato: 12 },
  pterosaur: { pitch: 1.1, wave: "sawtooth", f1: 1400, f2: 3000, q: 5, noise: 0.5, noiseHz: 2600, growl: 0.1, vibrato: 20 },
  crocodilian: { pitch: 0.85, wave: "square", f1: 180, f2: 420, q: 3, noise: 0.75, noiseHz: 1800, growl: 0.6, vibrato: 4 },
};

/** Fundamental pitch (Hz) from body length: ~1 kHz chirp at 1 m down to ~55 Hz at 15 m. */
export function sizePitch(len: number) {
  const L = Math.max(0.5, len);
  return Math.max(45, Math.min(1400, 1150 / Math.pow(L, 1.12)));
}

/** Small per-species offset so two species of the same size still sound different. */
function speciesTweak(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return 0.94 + ((h % 1000) / 1000) * 0.12; // 0.94–1.06
}

export function voiceFor(spec: DinoSpec, len: number): Voice {
  const v = PLAN[spec.plan];
  const L = Math.max(0.5, len);
  const f0 = sizePitch(L) * v.pitch * speciesTweak(spec.id);
  // vocal tract scales with size: tiny throats resonate high, giant ones low
  const fScale = Math.max(0.4, Math.min(2.6, Math.pow(6 / L, 0.6)));
  const big = Math.max(0, Math.min(1, (L - 5) / 9)); // 0 at ≤5 m, 1 at ≥14 m
  const small = Math.max(0, Math.min(1, (4 - L) / 3)); // 1 at ≤1 m, 0 at ≥4 m
  return {
    f0,
    wave: v.wave,
    // keep formants above ~150 Hz so phones can still play the body of the roar
    f1: Math.max(150, v.f1 * fScale),
    f2: Math.max(320, v.f2 * fScale),
    q: v.q,
    noise: v.noise * (1 + big * 0.4),
    noiseHz: Math.max(180, v.noiseHz * fScale),
    growl: Math.min(1, v.growl + big * 0.35),
    vibrato: v.vibrato * (1 + small * 0.8),
    sub: big * 0.9,
    tempo: Math.max(0.6, Math.min(1.6, Math.pow(L / 6, 0.35))),
    drive: big * 0.5,
  };
}

export type Syllable = { at: number; dur: number; p0: number; p1: number; gain: number; attack: number };
export type CallShape = { syllables: Syllable[]; noiseMul: number; growlAdd: number; drive: number; loud: number };

function baseShape(kind: CallKind): CallShape {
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

/** Call shape for an animal of body length `len`: small ones call faster, big ones slower. */
export function callShape(kind: CallKind, len = 6): CallShape {
  const s = baseShape(kind);
  const tempo = Math.max(0.6, Math.min(1.6, Math.pow(Math.max(0.5, len) / 6, 0.35)));
  return {
    ...s,
    syllables: s.syllables.map((y) => ({ ...y, at: y.at * tempo, dur: y.dur * tempo, attack: y.attack * tempo })),
  };
}

/** Total length (s) of a call, used for the roar animation. */
export function callDuration(kind: CallKind, len = 6) {
  const s = callShape(kind, len).syllables;
  const last = s[s.length - 1]!;
  return last.at + last.dur;
}
