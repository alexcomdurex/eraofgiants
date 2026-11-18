import { Send, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { hasRuntime, rt } from "../runtime";
import { CHAT_MAX, canSendChat, cleanChat } from "../sim/chat";
import { useHud, type ChatLine } from "../store";

const FEED_MS = 20_000;

/** World chat: a short fading feed while playing, a full panel with a text box when open. */
export function ChatPanel() {
  const open = useHud((s) => s.chatOpen);
  const lines = useHud((s) => s.chat);
  return open ? <ChatBox lines={lines} /> : <ChatFeed lines={lines} />;
}

function Line({ l }: { l: ChatLine }) {
  return (
    <div className="chat-line" data-mine={l.mine}>
      <span className="chat-name">{l.mine ? "Você" : l.name}:</span> {l.text}
    </div>
  );
}

function ChatFeed({ lines }: { lines: ChatLine[] }) {
  const [now, setNow] = useState(() => Date.now());
  const recent = lines.filter((l) => now - l.at < FEED_MS).slice(-4);
  const lastAt = lines[lines.length - 1]?.at ?? 0;
  const any = recent.length > 0 || Date.now() - lastAt < FEED_MS;
  useEffect(() => {
    if (!any) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [any, lines]);
  useEffect(() => setNow(Date.now()), [lines]);
  if (!recent.length) return null;
  return (
    <div className="chat-feed" aria-live="polite">
      {recent.map((l) => <Line key={l.id} l={l} />)}
    </div>
  );
}

function ChatBox({ lines }: { lines: ChatLine[] }) {
  const [text, setText] = useState("");
  const [hint, setHint] = useState("");
  const sent = useRef<number[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const close = () => useHud.getState().set({ chatOpen: false, chatUnread: 0 });

  useEffect(() => {
    input.current?.focus();
    if (hasRuntime()) rt().input.keys.clear();
  }, []);
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [lines]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = cleanChat(text);
    if (!clean) { close(); return; }
    const now = Date.now();
    if (!canSendChat(sent.current, now)) { setHint("Calma! Espere um pouco antes de mandar outra mensagem."); return; }
    const send = hasRuntime() ? rt().sendChat : null;
    if (!send) { setHint("Sem conexão com o mundo agora. Tente de novo em instantes."); return; }
    sent.current = [...sent.current.filter((t) => now - t < 10_000), now];
    send(clean);
    const hud = useHud.getState();
    hud.pushChat({ name: rt().username, text: clean, mine: true });
    hud.set({ myChat: { text: clean, id: now } });
    setText("");
    setHint("");
    close();
  };

  return (
    <div className="chat-box hud-panel" onPointerDown={(e) => e.stopPropagation()}>
      <div className="chat-head">
        <span className="font-display">Chat do mundo</span>
        <button type="button" className="chat-close" onClick={close} aria-label="Fechar chat"><X className="size-4" /></button>
      </div>
      <div className="chat-list" ref={list}>
        {lines.length === 0
          ? <div className="chat-empty">Nenhuma mensagem ainda. Diga oi para os outros jogadores!</div>
          : lines.map((l) => <Line key={l.id} l={l} />)}
      </div>
      {hint && <div className="chat-hint">{hint}</div>}
      <form className="chat-form" onSubmit={submit}>
        <input
          ref={input}
          className="chat-input"
          value={text}
          maxLength={CHAT_MAX}
          onChange={(e) => { setText(e.target.value); if (hint) setHint(""); }}
          onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); close(); } }}
          placeholder="Escreva uma mensagem…"
          aria-label="Mensagem do chat"
          enterKeyHint="send"
          autoComplete="off"
        />
        <button type="submit" className="chat-send" aria-label="Enviar mensagem"><Send className="size-4" /></button>
      </form>
    </div>
  );
}
