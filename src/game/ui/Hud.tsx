import { MessageCircle, Coins, Heart, Drumstick, Droplet, Zap, Users, LogOut, Sprout, Volume2, VolumeX, Shield } from "lucide-react";
import { useState, type ReactNode } from "react";
import { audio } from "../audio/engine";
import { stageName } from "../sim/growth";
import { useHud } from "../store";

function Bar({ icon, value, max, tone, label }: { icon: ReactNode; value: number; max: number; tone: string; label: string }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="stat-row" title={label} aria-label={`${label}: ${Math.round(pct)}%`}>
      <span className={`stat-icon stat-icon--${tone}`}>{icon}</span>
      <div className="stat-track">
        <div className={`stat-fill stat-fill--${tone}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function Hud({ dinoName, onExit }: { dinoName: string; onExit: () => void }) {
  const h = useHud();
  return (
    <>
      <div className="hud-panel hud-stats">
        <div className="hud-title">
          <span className="font-display">{dinoName}</span>
          <span className="hud-stage"><Sprout className="size-3" /> {stageName(h.growth)} · {Math.round(h.growth * 100)}%</span>
        </div>
        <Bar icon={<Heart />} value={h.health} max={h.maxHealth} tone="health" label="Vida" />
        <Bar icon={<Drumstick />} value={h.hunger} max={100} tone="hunger" label="Fome" />
        <Bar icon={<Droplet />} value={h.thirst} max={100} tone="thirst" label="Sede" />
        <Bar icon={<Zap />} value={h.energy} max={100} tone="energy" label="Energia" />
        <div className="growth-track"><div className="growth-fill" style={{ width: `${h.growth * 100}%` }} /></div>
      </div>
      <div className="hud-biome font-display">{h.biome}</div>
      <div className="hud-top-right">
        <div className="hud-chip"><Coins className="size-4" /> {h.coins}</div>
        <div className="hud-chip"><Users className="size-4" /> {h.players}</div>
        {!h.dead && (
          <button
            className="hud-chip hud-chip--button"
            onClick={() => h.set({ chatOpen: !h.chatOpen, chatUnread: 0 })}
            aria-label={h.chatUnread ? `Abrir chat (${h.chatUnread} novas)` : "Abrir chat"}
            aria-pressed={h.chatOpen}
          >
            <MessageCircle className="size-4" /> Chat
            {h.chatUnread > 0 && <span className="chat-badge">{Math.min(h.chatUnread, 9)}{h.chatUnread > 9 ? "+" : ""}</span>}
          </button>
        )}
        {h.isAdmin && !h.dead && !h.kicked && (
          <button
            className="hud-chip hud-chip--button hud-chip--admin"
            onClick={() => h.set({ adminOpen: !h.adminOpen, chatOpen: false })}
            aria-label="Abrir painel ADM"
            aria-pressed={h.adminOpen}
          >
            <Shield className="size-4" /> ADM
          </button>
        )}
        <SoundToggle />
        <button className="hud-chip hud-chip--button" onClick={onExit} aria-label="Voltar ao menu">
          <LogOut className="size-4" /> Menu
        </button>
      </div>
      <div className="hud-log">
        {h.log.map((l) => (
          <div key={l.id} className="hud-log-line">{l.text}</div>
        ))}
      </div>
    </>
  );
}

function SoundToggle() {
  const [muted, setMuted] = useState(audio.muted);
  return (
    <button
      className="hud-chip hud-chip--button"
      onClick={() => { audio.setMuted(!muted); setMuted(!muted); }}
      aria-label={muted ? "Ativar som" : "Desativar som"}
      aria-pressed={!muted}
    >
      {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />} Som
    </button>
  );
}
