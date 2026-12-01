import { Coins, Crown, MapPin, Shield, Sparkles, Trash2, UserMinus, VolumeX, X } from "lucide-react";
import { useEffect, useState } from "react";
import { DINO_BY_ID } from "../data/dinos";
import { adminTargets, clearWorldChat, grantCoins, kickTarget, muteTarget, setTargetGrowth, teleportTo, toggleGodMode, type AdminTarget } from "../admin";
import { useHud } from "../store";

export function AdminPanel() {
  const open = useHud((s) => s.adminOpen);
  const godMode = useHud((s) => s.godMode);
  const [, refresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [coinAmount, setCoinAmount] = useState(100);
  const [growthPercent, setGrowthPercent] = useState(100);

  useEffect(() => {
    if (!open) return;
    const timer = window.setInterval(() => refresh((n) => n + 1), 1000);
    return () => window.clearInterval(timer);
  }, [open]);

  if (!open) return null;
  const targets = adminTargets();

  const run = async (work: () => string | Promise<string>) => {
    if (busy) return;
    setBusy(true);
    setFeedback("");
    try {
      setFeedback(await work());
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Não foi possível concluir o comando.");
    } finally {
      setBusy(false);
    }
  };

  const kick = (target: AdminTarget) => {
    if (window.confirm(`Expulsar ${target.name} do mundo?`)) void run(() => kickTarget(target));
  };

  return (
    <section className="admin-panel hud-panel" aria-label="Painel do administrador" onPointerDown={(e) => e.stopPropagation()}>
      <header className="admin-head">
        <span><Crown /> Painel ADM</span>
        <button type="button" className="chat-close" onClick={() => useHud.getState().set({ adminOpen: false })} aria-label="Fechar painel ADM"><X /></button>
      </header>

      <div className="admin-powers">
        <button type="button" className="admin-action" data-active={godMode} disabled={busy} onClick={() => void run(() => toggleGodMode())}>
          <Shield /> {godMode ? "Imortal ligado" : "Modo imortal"}
        </button>
        <button type="button" className="admin-action admin-action--danger" disabled={busy} onClick={() => void run(() => clearWorldChat())}>
          <Trash2 /> Limpar chat
        </button>
      </div>

      <div className="admin-settings">
        <label>Moedas por entrega
          <input type="number" min={1} max={100000} step={1} value={coinAmount} onChange={(e) => setCoinAmount(Number(e.target.value))} />
        </label>
        <label>Crescimento (%)
          <input type="number" min={0} max={100} step={1} value={growthPercent} onChange={(e) => setGrowthPercent(Number(e.target.value))} />
        </label>
      </div>

      <div className="admin-players">
        <h3><Sparkles /> Jogadores online</h3>
        {targets.map((target) => (
          <article className="admin-target" key={target.userId}>
            <div className="admin-target-name">
              <strong>{target.name} {target.current && <span className="admin-tag">VOCÊ</span>}</strong>
              <small>{DINO_BY_ID[target.sp]?.name ?? "Dinossauro"}</small>
            </div>
            <div className="admin-target-actions">
              {!target.current && (
                <>
                  <button type="button" className="admin-action" disabled={busy} onClick={() => void run(() => teleportTo(target))} aria-label={`Teleportar até ${target.name}`} title="Ir até o jogador"><MapPin /></button>
                  <button type="button" className="admin-action" disabled={busy} onClick={() => void run(() => muteTarget(target))} aria-label={`Silenciar ${target.name} por 5 minutos`} title="Silenciar por 5 minutos"><VolumeX /></button>
                  <button type="button" className="admin-action admin-action--danger" disabled={busy} onClick={() => kick(target)} aria-label={`Expulsar ${target.name}`} title="Expulsar do mundo"><UserMinus /></button>
                </>
              )}
              <button type="button" className="admin-action" disabled={busy} onClick={() => void run(() => grantCoins(target, coinAmount))} aria-label={`Dar ${coinAmount} moedas para ${target.name}`} title="Dar moedas"><Coins /></button>
              <button type="button" className="admin-action" disabled={busy} onClick={() => void run(() => setTargetGrowth(target, growthPercent / 100))} aria-label={`Definir crescimento de ${target.name} para ${growthPercent}%`} title="Aplicar crescimento"><Sparkles /></button>
            </div>
          </article>
        ))}
      </div>

      {feedback && <p className="admin-feedback" role="status">{feedback}</p>}
      <details className="admin-help">
        <summary>Comandos pelo chat</summary>
        <code>/tp Nome</code><code>/kick Nome</code><code>/mute Nome 5</code><code>/god</code><code>/limpar</code><code>/moedas Nome 100</code><code>/crescer Nome 100</code>
      </details>
    </section>
  );
}
