import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import type * as THREE from "three";
import { rt } from "../runtime";
import type { Bot } from "../sim/bots";
import { bodyLength } from "../sim/growth";
import { DinoModel, newMotion } from "./DinoModel";
import { CallBubble } from "../ui/CallBubble";
import { ChatBubble } from "../ui/ChatBubble";
import { useHud } from "../store";

function MyCallBubble({ height }: { height: number }) {
  const call = useHud((s) => s.myCall);
  if (!call) return null;
  return <CallBubble key={call.id} kind={call.kind} y={height} onDone={() => useHud.getState().set({ myCall: null })} />;
}

function MyChatBubble({ height }: { height: number }) {
  const msg = useHud((s) => s.myChat);
  if (!msg) return null;
  return <ChatBubble key={msg.id} text={msg.text} y={height} admin={msg.admin} onDone={() => useHud.getState().set({ myChat: null })} />;
}

export function PlayerAvatar() {
  const r = rt();
  const ref = useRef<THREE.Group>(null);
  const motion = useMemo(() => newMotion(bodyLength(r.spec, r.vitals.growth)), [r]);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const p = r.player;
    g.position.set(p.x, p.y, p.z);
    g.rotation.y = p.heading;
    motion.length = bodyLength(r.spec, r.vitals.growth);
    motion.speed = p.speed;
    motion.sleeping = p.sleeping;
    motion.attack = p.attackAnim;
    motion.roar = p.roarAnim;
    motion.dead = !p.alive;
    motion.swimming = p.swimming;
    motion.flying = p.flying;
  });
  return (
    <group ref={ref}>
      <DinoModel spec={r.spec} motion={motion} />
      <MyCallBubble height={1 + r.spec.length * 0.45} />
      <MyChatBubble height={2.2 + r.spec.length * 0.45} />
    </group>
  );
}

function BotView({ bot }: { bot: Bot }) {
  const ref = useRef<THREE.Group>(null);
  const motion = useMemo(() => newMotion(1), []);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const p = rt().player;
    const far = Math.hypot(bot.x - p.x, bot.z - p.z) > 230;
    g.visible = !far;
    if (far) return;
    g.position.set(bot.x, bot.y, bot.z);
    g.rotation.y = bot.heading;
    motion.length = bodyLength(bot.spec, bot.growth);
    motion.speed = bot.speed;
    motion.attack = bot.attackAnim;
    motion.roar = bot.roarAnim;
    motion.dead = bot.mode === "dead";
    motion.swimming = bot.swimming;
    motion.flying = !!bot.spec.fly && bot.alt > 0.6;
    motion.sleeping = false;
  });
  return (
    <group ref={ref}>
      <DinoModel spec={bot.spec} motion={motion} />
    </group>
  );
}

export function Bots() {
  const bots = rt().bots;
  return (
    <>
      {bots.map((b) => (
        <BotView key={b.id} bot={b} />
      ))}
    </>
  );
}
