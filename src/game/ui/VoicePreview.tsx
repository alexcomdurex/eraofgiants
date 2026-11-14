import { useState } from "react";
import { Volume2 } from "lucide-react";
import type { DinoSpec } from "../data/dinos";
import { CALL_KINDS, CALL_NAMES, type CallKind } from "../sim/calls";
import { bodyLength, stageName } from "../sim/growth";
import { callDuration } from "../audio/voices";
import { audio } from "../audio/engine";
import { CALL_ICONS } from "./callIcons";

/** Growth value used to preview each stage (matches stageName thresholds). */
export const PREVIEW_STAGES = [0, 0.4, 0.75, 1] as const;

export function VoicePreview({ spec, onCall }: { spec: DinoSpec; onCall: (dur: number) => void }) {
  const [stage, setStage] = useState(PREVIEW_STAGES.length - 1);
  const [playing, setPlaying] = useState<CallKind | null>(null);
  const growth = PREVIEW_STAGES[stage] ?? 1;
  const len = bodyLength(spec, growth);

  async function play(kind: CallKind) {
    const ok = await audio.preview(kind, spec, len);
    if (!ok) return;
    const dur = callDuration(kind, len);
    onCall(dur);
    setPlaying(kind);
    window.setTimeout(() => setPlaying((p) => (p === kind ? null : p)), dur * 1000 + 150);
  }

  return (
    <div className="voice-preview">
      <div className="voice-title"><Volume2 className="size-4" /> Ouça a voz</div>
      <div className="voice-stages" role="radiogroup" aria-label="Estágio de crescimento">
        {PREVIEW_STAGES.map((g, i) => (
          <button key={g} role="radio" aria-checked={i === stage} className="voice-stage" data-active={i === stage} onClick={() => setStage(i)}>
            <span>{stageName(g)}</span>
            <small>{bodyLength(spec, g).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} m</small>
          </button>
        ))}
      </div>
      <div className="voice-calls">
        {CALL_KINDS.map((k) => {
          const Icon = CALL_ICONS[k];
          return (
            <button key={k} className={`call-btn call-btn--${k} voice-call`} data-playing={playing === k} onClick={() => play(k)} aria-label={`Ouvir ${CALL_NAMES[k]} (${stageName(growth)})`}>
              <Icon />
              {CALL_NAMES[k]}
            </button>
          );
        })}
      </div>
    </div>
  );
}
