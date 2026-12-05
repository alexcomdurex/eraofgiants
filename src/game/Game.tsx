import { Canvas } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { DinoSpec } from "./data/dinos";
import { audio } from "./audio/engine";
import { Multiplayer } from "./net/Multiplayer";
import { setRuntime, rt, type Action, type Runtime } from "./runtime";
import { Bots, PlayerAvatar } from "./scene/Actors";
import { Critters } from "./scene/Critters";
import { GameLoop } from "./scene/GameLoop";
import { Fish, Grass, Vegetation } from "./scene/Vegetation";
import { Atmosphere, Rain, Terrain, Water } from "./scene/World";
import { aquatic, createBots } from "./sim/bots";
import { createCritters } from "./sim/critters";
import { maxHealth } from "./sim/growth";
import { freshVitals } from "./sim/survival";
import { PropGrid, generateProps, heightAt, spawnPoint } from "./sim/world";
import { useHud } from "./store";
import { ChatPanel } from "./ui/Chat";
import { AdminPanel } from "./ui/AdminPanel";
import { ActionButtons, CallButtons, Joystick } from "./ui/Controls";
import { Hud } from "./ui/Hud";

let worldCache: { props: ReturnType<typeof generateProps>; grid: PropGrid } | null = null;
function world() {
  if (!worldCache) {
    const props = generateProps(7);
    worldCache = { props, grid: new PropGrid(props) };
  }
  return worldCache;
}

const KEY_ACTIONS: Record<string, Action> = {
  KeyE: "eat", KeyQ: "drink", Space: "attack", KeyF: "attack", KeyX: "sleep", KeyV: "fly",
  Digit1: "call:friendly", Digit2: "call:threat", Digit3: "call:neutral", Digit4: "call:alert",
};

export function Game({
  spec, userId, username, isAdmin, growth, coins, onExit, onCoins, onDeath,
}: {
  spec: DinoSpec; userId: string; username: string; isAdmin: boolean; growth: number; coins: number;
  onExit: () => void; onCoins: (c: number) => void; onDeath: () => void;
}) {
  // React may run this factory twice (dev double-invoke); keep one runtime so the keyboard,
  // timers and the scene all share the same live state.
  const made = useRef<Runtime | null>(null);
  const runtime = useMemo<Runtime>(() => {
    if (made.current) return made.current;
    const w = world();
    const sp = spawnPoint(Math.floor(Math.random() * 1e9), spec.diet, aquatic(spec));
    const r: Runtime = {
      spec, userId, username, isAdmin, godMode: false, mutedUntil: 0,
      player: { x: sp.x, y: heightAt(sp.x, sp.z), z: sp.z, heading: 0, speed: 0, swimming: false, sleeping: false, attackAnim: 0, roarAnim: 0, alive: true, sprinting: false, flying: false, landing: false, vy: 0, takeoff: 0, sinking: false, dive: 0 },
      vitals: freshVitals(maxHealth(spec, growth), growth),
      input: { jx: 0, jy: 0, keys: new Set(), sprintHeld: false, flyUp: false, flyDown: false, camYaw: 0, camPitch: 0.35, camZoom: 1 },
      actions: [], bots: createBots(Math.floor(Math.random() * 1e6)), critters: createCritters(sp.x, sp.z),
      props: w.props, grid: w.grid, bushes: [], remotes: new Map(), hurt: 0, actionCd: 0, sendHit: null,
      sendCall: null, callCd: 0, remoteCalls: new Map(), sendChat: null, remoteChats: new Map(),
    };
    made.current = r;
    setRuntime(r);
    if (import.meta.env.DEV) Object.assign(window, { __eog: r, __eogAudio: audio }); // dev-only debug hooks
    useHud.setState({ dead: false, deathReason: "", log: [], coins, sleeping: false, myCall: null, callReady: true, flying: false, altitude: 0, chat: [], chatOpen: false, chatUnread: 0, myChat: null, isAdmin, adminOpen: false, godMode: false, kicked: false, mutedUntil: 0 });
    return r;
    // a fresh life per mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const dead = useHud((s) => s.dead);
  const kicked = useHud((s) => s.kicked);
  const reason = useHud((s) => s.deathReason);
  const hurtRef = useRef<HTMLDivElement>(null);

  // keyboard
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      // typing in the chat must not move or act
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if ((e.code === "Enter" || e.code === "NumpadEnter") && !useHud.getState().dead && !useHud.getState().kicked) {
        e.preventDefault();
        runtime.input.keys.clear();
        useHud.getState().set({ chatOpen: true, chatUnread: 0 });
        return;
      }
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      runtime.input.keys.add(e.code);
      const a = KEY_ACTIONS[e.code];
      if (a) runtime.actions.push(a);
    };
    const up = (e: KeyboardEvent) => runtime.input.keys.delete(e.code);
    const blur = () => runtime.input.keys.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, [runtime]);

  // sound: ambience for this life; browsers need a tap/key before audio can play
  useEffect(() => {
    audio.unlock();
    audio.startAmbience();
    const unlock = () => audio.unlock();
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      audio.stopAmbience();
    };
  }, []);

  // hurt flash without re-rendering
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      if (hurtRef.current) hurtRef.current.style.opacity = String(runtime.hurt * 0.6);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [runtime]);

  // survival coins + growth save
  useEffect(() => {
    void supabase.rpc("start_survival");
    const coinTimer = setInterval(async () => {
      if (!runtime.player.alive || document.hidden) return;
      const { data } = await supabase.rpc("claim_survival_coins");
      if (data && typeof data === "object" && "coins" in data) {
        const c = (data as { coins: number }).coins;
        useHud.getState().set({ coins: c });
        onCoins(c);
        useHud.getState().push("+ moedas por sobreviver!");
      }
    }, 60_000);
    const growthTimer = setInterval(() => {
      if (runtime.player.alive) void supabase.rpc("save_growth", { p_dino: spec.id, p_growth: runtime.vitals.growth });
    }, 30_000);
    return () => {
      clearInterval(coinTimer);
      clearInterval(growthTimer);
      if (runtime.player.alive) void supabase.rpc("save_growth", { p_dino: spec.id, p_growth: runtime.vitals.growth });
    };
  }, [runtime, spec.id, onCoins]);

  useEffect(() => {
    if (dead) {
      void supabase.rpc("save_growth", { p_dino: spec.id, p_growth: 0 });
      onDeath();
    }
  }, [dead, spec.id, onDeath]);

  // camera drag (mouse / one finger on the scene)
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);

  return (
    <div id="game-root" className="game-root" data-flyer={!!spec.fly}>
      <div
        className="game-canvas touch-none"
        onPointerDown={(e) => { if (!drag.current) { drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); } }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || d.id !== e.pointerId) return;
          const r = rt();
          r.input.camYaw -= (e.clientX - d.x) * 0.006;
          r.input.camPitch = Math.max(0.05, Math.min(1.25, r.input.camPitch + (e.clientY - d.y) * 0.004));
          d.x = e.clientX; d.y = e.clientY;
        }}
        onPointerUp={(e) => { if (drag.current?.id === e.pointerId) drag.current = null; }}
        onPointerCancel={() => { drag.current = null; }}
        onWheel={(e) => { const r = rt(); r.input.camZoom = Math.max(0.5, Math.min(2.2, r.input.camZoom + e.deltaY * 0.001)); }}
      >
        <Canvas shadows dpr={[1, 1.5]} camera={{ fov: 60, near: 0.3, far: 1600, position: [0, 30, -30] }} gl={{ antialias: true }}>
          <GameLoop />
          <Atmosphere />
          <Terrain />
          <Water />
          <Rain />
          <Vegetation />
          <Grass />
          <Fish />
          <Critters />
          <PlayerAvatar />
          <Bots />
          <Multiplayer />
        </Canvas>
      </div>
      <div ref={hurtRef} className="hurt-flash" />
      <Hud dinoName={spec.name} onExit={onExit} />
      {!dead && !kicked && (
        <>
          <Joystick />
          <ActionButtons canFly={!!spec.fly} />
          <CallButtons />
          <ChatPanel />
          <AdminPanel />
          <div className="key-hints">
            WASD mover · Shift correr · Espaço atacar · E comer · Q beber · X dormir · 1–4 rugidos · Enter conversar
            {spec.fly ? " · V voar/pousar · R subir · C descer" : ""} · arraste para girar a câmera
          </div>
        </>
      )}
      {kicked && (
        <div className="death-screen">
          <h2 className="font-display death-title">Removido</h2>
          <p className="death-reason">Um ADM removeu você deste mundo.</p>
          <p className="death-sub">Você pode voltar ao menu e entrar novamente depois.</p>
          <button className="menu-cta" onClick={onExit}>Voltar ao menu</button>
        </div>
      )}
      {dead && !kicked && (
        <div className="death-screen">
          <h2 className="font-display death-title">Extinto</h2>
          <p className="death-reason">{reason}</p>
          <p className="death-sub">Seu crescimento recomeça do filhote.</p>
          <button className="menu-cta" onClick={onExit}>Voltar ao menu</button>
        </div>
      )}
    </div>
  );
}
