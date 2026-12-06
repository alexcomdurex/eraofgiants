import { useFrame } from "@react-three/fiber";
import { useRef, type ReactNode } from "react";
import type * as THREE from "three";
import type { DinoSpec } from "../data/dinos";
import { dinoMaterial, getRig } from "./dinoRig";

export type Motion = {
  length: number; // meters
  speed: number; // m/s
  sleeping: boolean;
  attack: number; // 1 → 0
  roar: number; // 1 → 0 while calling
  dead: boolean;
  swimming: boolean;
  flying: boolean;
};

const FLAP_RATE = 5; // wingbeats are slower for bigger flyers (divided by sqrt of length)
const FOLDED_SPAN = 0.22; // wing scale when folded into a walking front limb
const FOLDED_CHORD = 0.35; // membrane tucked in front-to-back when folded

export function newMotion(length: number): Motion {
  return { length, speed: 0, sleeping: false, attack: 0, roar: 0, dead: false, swimming: false, flying: false };
}

/** Head up + mouth open while a call plays (roar goes 1 → 0). */
function roarPose(roar: number) {
  return roar > 0 ? Math.min(1, (1 - roar) * 8, roar * 4) : 0;
}

export function DinoModel({ spec, motion }: { spec: DinoSpec; motion: Motion }) {
  const rig = getRig(spec);
  const root = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const jaw = useRef<THREE.Group>(null);
  const upperTeeth = useRef<THREE.Mesh>(null), lowerTeeth = useRef<THREE.Mesh>(null);
  const tails = useRef<(THREE.Group | null)[]>([]);
  const legs = useRef<(THREE.Group | null)[]>([]);
  const wings = useRef<(THREE.Group | null)[]>([]);
  const material = dinoMaterial();
  const phase = useRef(Math.random() * 10);
  const pose = useRef({ sleep: 0, dead: 0, fly: 0, flap: 0 });

  useFrame((state, raw) => {
    const dt = Math.min(raw, 0.05);
    const g = root.current;
    if (!g) return;
    const L = Math.max(0.1, motion.length);
    g.scale.setScalar(L);
    const unitSpeed = motion.speed / L;
    phase.current += dt * unitSpeed * (rig.quad ? 5.5 : 4.5);
    const amp = Math.min(0.8, unitSpeed * 1.1);
    const ps = pose.current;
    ps.sleep += ((motion.sleeping ? 1 : 0) - ps.sleep) * Math.min(1, dt * 3);
    ps.dead += ((motion.dead ? 1 : 0) - ps.dead) * Math.min(1, dt * 3);
    ps.fly += ((motion.flying && !motion.dead ? 1 : 0) - ps.fly) * Math.min(1, dt * 4);
    const t = state.clock.elapsedTime;

    g.position.y = -rig.hip * L * 0.55 * ps.sleep + Math.abs(Math.sin(phase.current)) * amp * 0.01 * L;
    if (motion.swimming) g.position.y -= 0;
    g.rotation.z = ps.dead * 1.45;
    g.rotation.x = ps.fly * 0.3; // level the body in flight

    if (rig.wings.length) {
      ps.flap += dt * FLAP_RATE / Math.sqrt(L);
      // flapping in the air (stronger when slow), folded down as front legs on the ground
      const beat = Math.sin(ps.flap * Math.PI * 2) * (0.25 + 0.35 * Math.max(0, 1 - unitSpeed / 4)) + 0.08;
      const walk = Math.sin(phase.current) * amp * 0.5;
      wings.current.forEach((w, i) => {
        const info = rig.wings[i];
        if (!w || !info) return;
        const ground = -1.2 + walk * info.side;
        w.rotation.z = info.side * (beat * ps.fly + ground * (1 - ps.fly));
        w.rotation.y = info.side * -0.5 * (1 - ps.fly);
        w.scale.x = FOLDED_SPAN + (1 - FOLDED_SPAN) * ps.fly;
        w.scale.z = FOLDED_CHORD + (1 - FOLDED_CHORD) * ps.fly;
      });
    }

    legs.current.forEach((leg, i) => {
      if (!leg) return;
      const info = rig.legs[i];
      if (!info) return;
      const off = rig.quad ? ((info.front ? 1 : 0) ^ (info.side > 0 ? 1 : 0) ? Math.PI : 0) : info.side > 0 ? Math.PI : 0;
      const swing = Math.sin(phase.current + off) * amp;
      const swimKick = motion.swimming ? Math.sin(t * 4 + off) * 0.5 : 0;
      leg.rotation.x = ((swing + swimKick) * (1 - ps.sleep) + -1.25 * ps.sleep * (info.front ? -0.6 : 1)) * (1 - ps.fly) + 1.2 * ps.fly;
    });
    const sway = rig.stiffTail ? 0.025 + amp * 0.035 : 0.1 + amp * 0.12;
    tails.current.forEach((tg, i) => {
      if (!tg) return;
      tg.rotation.y = Math.sin(t * 1.7 + phase.current * 0.5 - i * 0.7) * sway * (1 + i * 0.4) * (1 - ps.dead);
      if (i === 0) tg.rotation.x = -rig.tailDroop - ps.sleep * 0.25;
    });
    if (head.current) {
      const atk = motion.attack > 0 ? Math.sin(motion.attack * Math.PI) : 0;
      const ro = roarPose(motion.roar);
      head.current.rotation.x = atk * 0.45 - ro * 0.4 + ps.sleep * 0.5 + Math.sin(phase.current * 2) * 0.03 * amp + ro * Math.sin(t * 40) * 0.015;
      head.current.rotation.y = Math.sin(t * 0.4 + phase.current) * 0.08 * (1 - amp);
    }
    if (jaw.current) {
      const atk = motion.attack > 0 ? Math.sin(motion.attack * Math.PI) : 0;
      jaw.current.rotation.x = atk * 0.6 + roarPose(motion.roar) * 0.75 + (ps.dead > 0.5 ? 0.3 : 0);
    }
    const showTeeth = !rig.teeth?.covered || (jaw.current?.rotation.x ?? 0) > 0.1;
    if (upperTeeth.current) upperTeeth.current.visible = showTeeth;
    if (lowerTeeth.current) lowerTeeth.current.visible = showTeeth;
  });

  const tailChain = (i: number): ReactNode => {
    if (i >= rig.tail.length) return null;
    const seg = rig.tail[i];
    const prevLen = rig.tail[i - 1]?.len ?? 0;
    if (!seg) return null;
    return (
      <group
        ref={(el) => { tails.current[i] = el; }}
        position={i === 0 ? rig.tailPivot : [0, 0, -prevLen]}
      >
        <mesh castShadow geometry={seg.geom} material={material} />
        {tailChain(i + 1)}
      </group>
    );
  };

  return (
    <group ref={root}>
      <mesh castShadow geometry={rig.body} material={material} />
      <group ref={head} position={rig.headPivot}>
        <mesh castShadow geometry={rig.head} material={material} />
        {rig.teeth && <mesh ref={upperTeeth} geometry={rig.teeth.upper} material={material} visible={!rig.teeth.covered} />}
        <group ref={jaw} position={rig.jawPivot}>
          <mesh castShadow geometry={rig.jaw} material={material} />
          {rig.teeth && <mesh ref={lowerTeeth} geometry={rig.teeth.lower} material={material} visible={!rig.teeth.covered} />}
        </group>
      </group>
      {tailChain(0)}
      {rig.wings.map((wing, i) => (
        <group key={`w${i}`} ref={(el) => { wings.current[i] = el; }} position={wing.pivot}>
          <mesh castShadow geometry={wing.geom} material={material} />
        </group>
      ))}
      {rig.legs.map((leg, i) => (
        <group key={i} ref={(el) => { legs.current[i] = el; }} position={leg.pivot}>
          <mesh castShadow geometry={leg.geom} material={material} />
        </group>
      ))}
    </group>
  );
}
