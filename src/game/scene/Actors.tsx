import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import type * as THREE from "three";
import { rt } from "../runtime";
import type { Bot } from "../sim/bots";
import { bodyLength } from "../sim/growth";
import { DinoModel, newMotion } from "./DinoModel";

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
    motion.dead = !p.alive;
    motion.swimming = p.swimming;
  });
  return (
    <group ref={ref}>
      <DinoModel spec={r.spec} motion={motion} />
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
    motion.dead = bot.mode === "dead";
    motion.swimming = bot.swimming;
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
