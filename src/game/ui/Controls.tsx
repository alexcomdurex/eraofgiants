import { useRef, useState, type PointerEvent as RPE, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Beef, Bird, Droplets, Footprints, Moon, PlaneLanding, Swords } from "lucide-react";
import { rt, type Action } from "../runtime";
import { CALL_KINDS, CALL_NAMES } from "../sim/calls";
import { CALL_ICONS } from "./callIcons";
import { useHud } from "../store";

const RADIUS = 52;

export function Joystick() {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const active = useRef<number | null>(null);
  const center = useRef({ x: 0, y: 0 });

  const update = (e: RPE<HTMLDivElement>) => {
    let dx = e.clientX - center.current.x, dy = e.clientY - center.current.y;
    const d = Math.hypot(dx, dy);
    if (d > RADIUS) { dx = (dx / d) * RADIUS; dy = (dy / d) * RADIUS; }
    setKnob({ x: dx, y: dy });
    const r = rt();
    r.input.jx = dx / RADIUS;
    r.input.jy = -dy / RADIUS;
  };
  const end = () => {
    active.current = null;
    setKnob({ x: 0, y: 0 });
    const r = rt();
    r.input.jx = 0;
    r.input.jy = 0;
  };

  return (
    <div
      className="joystick touch-none"
      onPointerDown={(e) => {
        if (active.current !== null) return;
        active.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        const rect = e.currentTarget.getBoundingClientRect();
        center.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        update(e);
      }}
      onPointerMove={(e) => { if (e.pointerId === active.current) update(e); }}
      onPointerUp={(e) => { if (e.pointerId === active.current) end(); }}
      onPointerCancel={(e) => { if (e.pointerId === active.current) end(); }}
      aria-label="Joystick de movimento"
    >
      <div className="joystick-knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  );
}

function press(a: Action) {
  rt().actions.push(a);
}

function HoldButton({ label, icon, onHold }: { label: string; icon: ReactNode; onHold: (v: boolean) => void }) {
  const [held, setHeld] = useState(false);
  const set = (v: boolean) => { onHold(v); setHeld(v); };
  return (
    <button
      className="action-btn"
      data-ready={held}
      onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); set(true); }}
      onPointerUp={() => set(false)}
      onPointerCancel={() => set(false)}
      aria-label={label}
    >
      {icon} <span>{label}</span>
    </button>
  );
}

export function ActionButtons({ canFly = false }: { canFly?: boolean }) {
  const { canEat, canDrink, canAttack, sleeping, eatLabel, flying, canDive } = useHud();
  const [sprint, setSprint] = useState(false);
  const setSprintHeld = (v: boolean) => { rt().input.sprintHeld = v; setSprint(v); };
  if (flying) {
    return (
      <div className="action-cluster touch-none">
        <button className="action-btn" data-ready={canAttack} onPointerDown={(e) => { e.preventDefault(); press("attack"); }} aria-label="Atacar">
          <Swords /> <span>Atacar</span>
        </button>
        <button className="action-btn" data-ready onPointerDown={(e) => { e.preventDefault(); press("fly"); }} aria-label="Pousar">
          <PlaneLanding /> <span>Pousar</span>
        </button>
        <HoldButton label="Subir" icon={<ArrowUp />} onHold={(v) => { rt().input.flyUp = v; }} />
        <HoldButton label="Descer" icon={<ArrowDown />} onHold={(v) => { rt().input.flyDown = v; }} />
        <HoldButton label="Acelerar" icon={<Footprints />} onHold={(v) => { rt().input.sprintHeld = v; }} />
        <button className="action-btn" data-ready={canDrink} onPointerDown={(e) => { e.preventDefault(); press("drink"); }} aria-label="Beber">
          <Droplets /> <span>Beber</span>
        </button>
      </div>
    );
  }
  return (
    <div className="action-cluster touch-none">
      {canFly && (
        <button className="action-btn" onPointerDown={(e) => { e.preventDefault(); press("fly"); }} aria-label="Voar">
          <Bird /> <span>Voar</span>
        </button>
      )}
      {canDive && <HoldButton label="Mergulhar" icon={<ArrowDown />} onHold={(v) => { rt().input.flyDown = v; }} />}
      {canDive && <HoldButton label="Subir" icon={<ArrowUp />} onHold={(v) => { rt().input.flyUp = v; }} />}
      <button
        className={canFly ? "action-btn" : "action-btn action-btn--attack"}
        data-ready={canAttack}
        onPointerDown={(e) => { e.preventDefault(); press("attack"); }}
        aria-label="Atacar"
      >
        <Swords /> <span>Atacar</span>
      </button>
      <button
        className="action-btn action-btn--sprint"
        data-ready={sprint}
        onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); setSprintHeld(true); }}
        onPointerUp={() => setSprintHeld(false)}
        onPointerCancel={() => setSprintHeld(false)}
        aria-label="Correr"
      >
        <Footprints /> <span>Correr</span>
      </button>
      <button className="action-btn" data-ready={canEat} onPointerDown={(e) => { e.preventDefault(); press("eat"); }} aria-label={eatLabel}>
        <Beef /> <span>Comer</span>
      </button>
      <button className="action-btn" data-ready={canDrink} onPointerDown={(e) => { e.preventDefault(); press("drink"); }} aria-label="Beber">
        <Droplets /> <span>Beber</span>
      </button>
      <button className="action-btn" data-ready={sleeping} onPointerDown={(e) => { e.preventDefault(); press("sleep"); }} aria-label="Dormir">
        <Moon /> <span>{sleeping ? "Acordar" : "Dormir"}</span>
      </button>
    </div>
  );
}

/** Rugidos: Amizade, Ameaça, Neutro, Alerta (keys 1–4). */
export function CallButtons() {
  const ready = useHud((s) => s.callReady);
  return (
    <div className="call-row touch-none" role="group" aria-label="Rugidos">
      {CALL_KINDS.map((k) => {
        const Icon = CALL_ICONS[k];
        return (
          <button
            key={k}
            className={`call-btn call-btn--${k}`}
            data-ready={ready}
            onPointerDown={(e) => { e.preventDefault(); press(`call:${k}`); }}
            aria-label={`Rugido de ${CALL_NAMES[k]}`}
          >
            <Icon /> <span>{CALL_NAMES[k]}</span>
          </button>
        );
      })}
    </div>
  );
}
